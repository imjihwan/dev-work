"""Home DeepSeek inference over SSH. Only stdin carries editor data."""
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

CONFIG = Path.home() / ".h3" / "deepseek.json"
MODEL = "deepseek-v4.1-flash-1214"
EFFORT = {"low": 0, "medium": 30, "high": 65, "xhigh": 100}
NOT_READY = "PC의 DeepSeek SSH 연결 설정과 키 파일을 확인해 주세요."
REMOTE = ("curl -sS --noproxy '*' --connect-timeout 5 --max-time 900 "
          "-H 'Content-Type: application/json' --data-binary @- -w '\\n%{http_code}' "
          "http://127.0.0.1:8008/v1/chat/completions")


def command():
    try:
        config = json.loads(CONFIG.read_text(encoding="utf-8-sig"))
        destination, identity = config["destination"], config["identity"]
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*@[A-Za-z0-9][A-Za-z0-9.-]*", destination):
            raise ValueError()
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", identity):
            raise ValueError()
        key = Path.home() / ".ssh" / identity
        ssh = shutil.which("ssh")
        if not ssh or not key.is_file():
            raise ValueError()
    except (ValueError, KeyError, TypeError, OSError):
        raise ValueError(NOT_READY) from None
    return [ssh, "-T", "-4", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
            "-o", "IdentitiesOnly=yes", "-o", "ForwardAgent=no", "-o", "ClearAllForwardings=yes",
            "-o", "ConnectTimeout=8", "-i", str(key), destination, REMOTE]


def encode(system, content, schema, effort, *, retry=False):
    strength = EFFORT[effort]
    # Some ds41 servers accept response_format without enforcing it.
    instructions = (system + "\nReturn ONLY one JSON object matching the following schema. "
                    "Include all required fields. Encode string fields as strings even when "
                    "they contain JSON. Escape quotes and line breaks inside strings. "
                    "No Markdown or commentary outside the object.\n"
                    + json.dumps(schema, ensure_ascii=False, separators=(",", ":")))
    if retry:
        instructions += ("\nThe last response was not a readable JSON object. Nothing was applied. "
                         "Answer the original request again in the same schema. Start with { and end with }. "
                         "If clarification is needed, ask in the reply field without proposing actions.")
    return json.dumps({
        "model": MODEL, "stream": False, "temperature": 0 if retry else 0.2,
        "messages": [{"role": "system", "content": instructions},
                     {"role": "user", "content": json.dumps(content, ensure_ascii=False, separators=(",", ":"))}],
        "max_tokens": 16384, "reasoning_effort": strength,
        "chat_template_kwargs": {"enable_thinking": bool(strength)},
        "response_format": {"type": "json_schema", "json_schema": {
            "name": "h3_response", "strict": True, "schema": schema}},
    }, ensure_ascii=False, separators=(",", ":")).encode()


class ResponseFormatError(ValueError):
    """Only malformed final content is retryable, never a transport error."""


def _unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError()
    return result


def _reject_constant(_):
    raise ValueError()


def _parse_content(text, *, analysis_only=False):
    # Never extract a substring from prose, an example or multiple proposals.
    # The normal plan validator still checks targets, original values and actions.
    if isinstance(text, list) and text and all(
            isinstance(part, dict) and part.get("type") in ("text", "output_text")
            and isinstance(part.get("text"), str) for part in text):
        text = "".join(part["text"] for part in text)
    if text is None or isinstance(text, str) and not text.strip():
        raise ResponseFormatError("DeepSeek가 빈 답변을 보냈습니다. 원문은 유지됩니다.")
    try:
        if not isinstance(text, str):
            raise ValueError()
        text = text.strip().removeprefix("\ufeff").strip()
        if text.startswith("\x60\x60\x60") and text.endswith("\x60\x60\x60"):
            text = re.sub(r"^json\b", "", text[3:-3].strip(), count=1, flags=re.I).strip()
        if (analysis_only and text and not re.match(r'^(?:\{|\[\s*[\[{"\]]|"\s*\{)', text)
                and not re.search(r'(?i)</?(?:think|reasoning|tool_call)\b|"(?:intent|actions|reads|reply)"\s*:|[\x00-\x08\x0b\x0c\x0e-\x1f]', text)
                and re.search(r"[가-힣a-zA-Z]", text)):
            # A prose answer is display-only. Never extract executable JSON from it.
            text.encode("utf-8")
            return {"reply":text, "intent":"explain", "actions":[], "reads":[]}
        # Some responses encode the entire object as a JSON string. Decode once
        # more in that case only, never recursively decode individual field values.
        for _ in range(2):
            if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", text):
                raise ValueError()
            obj = json.loads(text, strict=False, object_pairs_hook=_unique_object,
                             parse_constant=_reject_constant)
            if isinstance(obj, dict):
                json.dumps(obj, ensure_ascii=False, allow_nan=False).encode("utf-8")
                return obj
            if not isinstance(obj, str):
                break
            text = obj
    except (ValueError, RecursionError):
        pass
    raise ResponseFormatError("DeepSeek가 올바른 JSON 변경안을 보내지 않았습니다. 원문은 유지됩니다.")


def decode(raw, metrics, *, analysis_only=False):
    data, _, code = raw.rpartition(b"\n")
    if code in (b"400", b"413", b"422"):
        raise ValueError("DeepSeek가 요청을 받지 못했습니다. 입력 길이와 모델 설정을 확인해 주세요.")
    if code != b"200":
        raise ValueError("집의 DeepSeek 서버 상태를 확인해 주세요.")
    try:
        obj = json.loads(data)
        choice = obj["choices"][0]
        usage = obj.get("usage") or {}
        for key, field in (("input_tokens", "prompt_tokens"), ("output_tokens", "completion_tokens")):
            if type(usage.get(field)) is int:
                metrics[key] = usage[field]
        if choice.get("finish_reason") == "length":
            raise RuntimeError("DeepSeek 응답이 길이 제한으로 중단됐습니다. 요청을 나눠 주세요.")
        message = choice["message"]
        reason = choice.get("finish_reason")
        if message.get("refusal") or reason == "content_filter":
            raise RuntimeError("DeepSeek가 요청을 거절했습니다. 원문은 유지됩니다.")
        if reason not in (None, "stop") or message.get("tool_calls") or message.get("function_call"):
            raise RuntimeError("DeepSeek 응답이 정상 종료되지 않았습니다. 변경 사항은 적용되지 않았습니다.")
        text = message.get("content")
    except (AttributeError, IndexError, KeyError, ValueError, TypeError, RecursionError):
        raise ValueError("DeepSeek 서버의 응답 구조를 확인할 수 없습니다. 원문은 유지됩니다.") from None
    return _parse_content(text, analysis_only=analysis_only)


class DeepSeek:
    def ready(self):
        try:
            command()
            return True
        except ValueError:
            return False

    def complete(self, system, content, schema, cancel_event, effort="medium", on_progress=None,
                 timeout_s=None, web_search=False, *, timeout_cap_s=None, on_usage=None, analysis_only=False):
        if web_search:
            raise ValueError("집의 DeepSeek는 웹 검색을 지원하지 않습니다.")
        if effort not in EFFORT:
            raise ValueError("DeepSeek 응답 방식을 확인해 주세요.")
        limit = min(v for v in (900, timeout_s, timeout_cap_s) if v is not None)
        start = time.monotonic()

        def check():
            elapsed = time.monotonic() - start
            if cancel_event.is_set():
                raise RuntimeError("DeepSeek 요청을 취소했습니다.")
            if elapsed >= limit:
                raise RuntimeError("DeepSeek 응답 대기 시간이 초과됐습니다.")
            return elapsed

        for retry in (False, True):
            check()
            payload = encode(system, content, schema, effort, retry=retry)
            try:
                return self._request(payload, check, limit, on_progress, on_usage, retry, analysis_only)
            except ResponseFormatError as exc:
                if retry:
                    raise ValueError("형식 재요청 후에도 " + str(exc)) from None

    @staticmethod
    def _request(payload, check, limit, on_progress, on_usage, retry, analysis_only):
        check()
        metrics = {"request_bytes": len(payload)}
        try:
            proc = subprocess.Popen(command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except OSError:
            raise ValueError(NOT_READY) from None
        try:
            while True:
                elapsed = check()
                if on_progress:
                    on_progress({"cli_stage": "check" if retry else "waiting",
                                 "cli_elapsed_s": round(elapsed, 1), "cli_limit_s": limit})
                try:
                    raw, _ = proc.communicate(payload, timeout=min(1, limit - elapsed))
                    break
                except subprocess.TimeoutExpired:
                    payload = None
            check()
            if proc.returncode:
                raise ValueError("집의 DeepSeek에 연결하지 못했습니다. SSH와 추론 서버 상태를 확인해 주세요.")
            return decode(raw, metrics, analysis_only=analysis_only)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.communicate()
            if on_usage:
                on_usage(metrics, None)
