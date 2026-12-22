"""One isolated Claude Code invocation per request. Never resume a PC session."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

from grok_cli import TIMEOUT_SECONDS, token_counts

MODEL = "claude-opus-4-8"


def environment():
    env = {k: v for k, v in os.environ.items()
           if not k.upper().startswith(("ANTHROPIC", "CLAUDE", "GROK", "AWS_", "XAI_"))}
    env.update(CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1", DISABLE_AUTOUPDATER="1",
               CLAUDE_CODE_DISABLE_AUTO_MEMORY="1")
    return env


def decode_result(raw, returncode, research):
    try:
        result = json.loads(raw)
    except (ValueError, UnicodeError):
        result = None
    if not isinstance(result, dict):
        raise ValueError("Claude Code 응답을 받지 못했습니다. PC에서 로그인과 버전을 확인해 주세요.")
    if returncode or result.get("is_error") or result.get("subtype") != "success":
        status = result.get("api_error_status")
        hint = str(result.get("result", "")).lower()
        if status == 429 or "rate limit" in hint or "usage limit" in hint or "hit your limit" in hint:
            raise ValueError("Claude 사용 한도에 도달했습니다. 자동으로 다른 모델을 호출하지 않았습니다.")
        if "oauth session expired" in hint or "oauth token has expired" in hint:
            raise ValueError("Claude Code 로그인이 만료됐습니다. PC의 PowerShell에서 "
                             "claude auth login --claudeai 로 다시 로그인한 뒤 요청을 다시 보내 주세요.")
        if status in (401, 403) or "login" in hint or "log in" in hint:
            raise ValueError("PC에서 Claude Code 로그인과 Opus 4.8 권한을 확인해 주세요.")
        raise ValueError("Claude Opus 4.8 요청에 실패했습니다. 자동으로 다시 요청하지 않았습니다.")
    if set(result.get("modelUsage") or {}) != {MODEL}:
        raise ValueError("Opus 4.8 사용을 확인하지 못해 응답을 적용하지 않았습니다.")
    usage = result.get("usage") or {}
    if research and not (usage.get("server_tool_use") or {}).get("web_search_requests"):
        raise ValueError("Claude 웹 검색 실행을 확인하지 못했습니다.")
    output = result.get("structured_output")
    if not isinstance(output, dict) or result.get("permission_denials"):
        raise ValueError("Claude의 구조화 응답을 확인하지 못했습니다. 입력은 그대로입니다.")
    return output, token_counts(usage)


class ClaudeCLI:
    def __init__(self):
        self.exe = Path.home() / ".local" / "bin" / "claude.exe"

    def ready(self):
        return self.exe.is_file()

    def complete(self, system, content, schema, cancel_event, effort="medium", on_progress=None,
                 timeout_s=None, web_search=False, *, timeout_cap_s=None, on_usage=None):
        if not self.ready():
            raise ValueError("PC에 Claude Code가 설치되어 있지 않습니다.")
        if effort not in TIMEOUT_SECONDS:
            raise ValueError("Claude 응답 방식을 확인해 주세요.")
        if web_search and (set(content) != {"query"} or not isinstance(content["query"], str)):
            raise ValueError("외부 검색에는 검색어만 사용할 수 있습니다.")
        limit = timeout_cap_s or TIMEOUT_SECONDS[effort]
        if timeout_s is not None:
            limit = min(limit, timeout_s)
        args = [str(self.exe), "-p", "--model", MODEL, "--effort", effort,
                "--safe-mode", "--no-chrome", "--no-session-persistence",
                "--system-prompt-snapshot", "off", "--disable-slash-commands",
                "--strict-mcp-config", "--setting-sources", "", "--permission-mode", "dontAsk",
                "--tools", "WebSearch" if web_search else ""]
        if web_search:
            args.extend(["--allowedTools", "WebSearch"])
        args.extend(["--output-format", "json", "--system-prompt", system,
                     "--json-schema", json.dumps(schema, ensure_ascii=False, separators=(",", ":"))])
        payload = json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode()
        metrics = {"request_bytes": len(payload)}
        started = time.monotonic()

        def check():
            if cancel_event.is_set():
                raise RuntimeError("Claude 요청을 취소했습니다.")
            elapsed = time.monotonic() - started
            if elapsed >= limit:
                raise RuntimeError("Claude 응답 대기 시간이 초과됐습니다. 자동으로 재요청하지 않았습니다.")
            return elapsed

        check()
        with tempfile.TemporaryDirectory(prefix="h3-text-") as directory:
            try:
                proc = subprocess.Popen(args, cwd=directory, env=environment(), stdin=subprocess.PIPE,
                                        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            except OSError:
                raise ValueError("Claude Code를 시작할 수 없습니다. PC 설치 상태를 확인해 주세요.") from None
            try:
                pending = payload
                while True:
                    elapsed = check()
                    if on_progress:
                        on_progress({"cli_stage": "waiting", "cli_elapsed_s": round(elapsed, 1),
                                     "cli_limit_s": limit})
                    try:
                        raw, _ = proc.communicate(pending, timeout=min(1, limit - elapsed))
                        break
                    except subprocess.TimeoutExpired:
                        pending = None
                check()
                output, counts = decode_result(raw, proc.returncode, web_search)
                metrics.update(counts)
                return output
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.communicate()
                if on_usage:
                    on_usage(metrics, None)
