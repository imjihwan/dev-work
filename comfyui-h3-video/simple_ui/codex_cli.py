"""Isolated Codex text transport. The H3 host validates and applies proposals."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

from grok_cli import TIMEOUT_SECONDS, token_counts

MODEL = "gpt-6.2-sol"
ASTRA_MODEL = "gpt-6.3-astra"
MODEL_NAMES = {MODEL: "GPT-6.2 Sol", ASTRA_MODEL: "GPT-6.3 Astra"}
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
DISABLED = ("shell_tool", "unified_exec", "apps", "plugins", "hooks", "multi_agent",
            "multi_agent_v2", "browser_use", "in_app_browser", "computer_use",
            "image_generation", "view_image", "memories", "sleep_tool", "tool_suggest",
            "shell_snapshot", "remote_plugin")


def installed_exe():
    # The standalone binary may be older than the desktop app. Resolve the
    # installed package, not a .cmd or an executable relative to the project.
    system = Path(os.environ.get("SystemRoot", r"C:\Windows"))
    ps = system / "System32/WindowsPowerShell/v1.0/powershell.exe"
    try:
        found = subprocess.run([str(ps), "-NoProfile", "-NonInteractive", "-Command",
            "[Console]::OutputEncoding=[Text.Encoding]::UTF8; "
            "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL,
            timeout=8, creationflags=HIDDEN)
        path = Path(found.stdout.decode("utf-8-sig").strip()) / "app/resources/codex.exe"
        if path.is_absolute() and path.is_file():
            return path
    except (OSError, UnicodeError, subprocess.TimeoutExpired):
        pass
    return Path.home() / "AppData/Local/Programs/OpenAI/Codex/bin/codex.exe"


def environment():
    env = {k:v for k,v in os.environ.items() if not k.upper().startswith(
        ("CODEX", "OPENAI", "ANTHROPIC", "CLAUDE", "GROK", "XAI_", "AZURE_OPENAI"))}
    env["RUST_LOG"] = "off"
    return env


def command(exe, directory, effort, research, model=MODEL):
    args = [str(exe), "exec", "--model", model, "--ephemeral", "--ignore-user-config",
            "--skip-git-repo-check", "--sandbox", "read-only", "--json",
            "--output-schema", "schema.json"]
    for name in DISABLED:
        args += ["--disable", name]
    config = {"model_reasoning_effort":effort, "approval_policy":"never",
              "web_search":"live" if research else "disabled", "project_doc_max_bytes":0,
              "model_instructions_file":(directory / "instructions.md").as_posix(),
              "features.skip_host_skill_discovery":True, "suppress_unstable_features_warning":True,
              "history.persistence":"none", "analytics.enabled":False}
    for key, value in config.items():
        args += ["-c", key + "=" + json.dumps(value, ensure_ascii=False)]
    return args + ["-"]


def failure(raw, model=MODEL):
    # Never echo provider output, input text, or identifiers in the app.
    hint = raw.lower()
    if b"model_not_found" in hint or b"model is not supported" in hint:
        return ValueError(f"현재 Codex 버전 또는 계정에서 {MODEL_NAMES[model]} 사용이 지원되지 않습니다.")
    if any(x in hint for x in (b"usage_limit", b"rate_limit", b"usage limit", b"429 too many")):
        return ValueError("Codex 사용 한도에 도달했습니다. 다른 모델로 자동 전송하지 않았습니다.")
    if any(x in hint for x in (b"not logged in", b"login required", b"unauthorized", b"auth_required")):
        return ValueError("PC에서 Codex의 ChatGPT 로그인을 확인해 주세요.")
    return ValueError("Codex 요청이 실패했습니다. 다른 모델로 전환하거나 자동 재전송하지 않았습니다.")


def decode_result(raw, returncode, research, model=MODEL):
    if returncode:
        raise failure(raw, model)
    answer = usage = None
    searched = started = done = False
    invalid = "Codex 응답을 확인하지 못해 변경 사항을 적용하지 않았습니다."
    for line in raw.splitlines():
        if not line.strip():
            continue
        try:
            event = json.loads(line)
        except (ValueError, UnicodeError):
            raise ValueError(invalid) from None
        if not isinstance(event,dict) or done:
            raise ValueError(invalid)
        kind = event.get("type")
        if kind in ("turn.failed","error"):
            raise failure(line, model)
        if event.get("model", model) != model:
            raise ValueError(invalid)
        if kind == "thread.started" and not started:
            continue
        if kind == "turn.started" and not started:
            started = True
            continue
        if not started:
            raise ValueError(invalid)
        if kind == "turn.completed":
            done = True
            usage = event.get("usage")
            continue
        if kind not in ("item.started","item.updated","item.completed") or not isinstance(event.get("item"),dict):
            raise ValueError(invalid)
        item = event["item"]
        if item.get("type") == "web_search" and research:
            searched |= kind == "item.completed" and item.get("status","completed") == "completed"
        elif item.get("type") == "agent_message":
            if kind == "item.completed" and item.get("phase") != "commentary":
                answer = item.get("text")
        elif item.get("type") != "reasoning":
            raise ValueError(invalid)
    if research and not searched:
        raise ValueError("Codex의 외부 검색 실행을 확인하지 못했습니다.")
    if not done or not isinstance(answer,str):
        raise ValueError(invalid)
    try:
        obj = json.loads(answer)
    except ValueError:
        raise ValueError(invalid) from None
    if not isinstance(obj,dict):
        raise ValueError(invalid)
    usage = usage if isinstance(usage,dict) else {}
    counts = token_counts({**usage, "cached_tokens":usage.get("cached_input_tokens"),
                           "cache_creation_input_tokens":usage.get("cache_write_input_tokens")})
    return obj, counts


class CodexCLI:
    def __init__(self, model=MODEL):
        if model not in MODEL_NAMES:
            raise ValueError("지원하지 않는 Codex 모델입니다.")
        self.model = model
        self._exe = None

    @property
    def exe(self):
        if self._exe is None or not self._exe.is_file():
            self._exe = installed_exe()
        return self._exe

    def ready(self):
        return self.exe.is_file()

    def complete(self, system, content, schema, cancel_event, effort="medium", on_progress=None,
                 timeout_s=None, web_search=False, *, timeout_cap_s=None, on_usage=None):
        if effort not in TIMEOUT_SECONDS:
            raise ValueError("Codex 응답 방식을 확인해 주세요.")
        if web_search and (set(content) != {"query"} or not isinstance(content["query"],str)):
            raise ValueError("외부 검색에는 검색어만 사용할 수 있습니다.")
        limit = timeout_cap_s or TIMEOUT_SECONDS[effort]
        if timeout_s is not None:
            limit = min(limit, timeout_s)
        payload = json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode()
        metrics = {"request_bytes":len(payload)}
        start = time.monotonic()

        def check():
            elapsed = time.monotonic()-start
            if cancel_event.is_set():
                raise RuntimeError("Codex 요청을 취소했습니다.")
            if elapsed >= limit:
                raise RuntimeError("Codex 응답 대기 시간이 초과됐습니다. 자동 재요청하지 않았습니다.")
            return elapsed

        check()
        with tempfile.TemporaryDirectory(prefix="h3-codex-") as td:
            directory = Path(td)
            # Both files are static app resources. User input goes only to stdin.
            (directory / "instructions.md").write_text(system, encoding="utf-8")
            (directory / "schema.json").write_text(json.dumps(schema), encoding="utf-8")
            args = command(self.exe, directory, effort, web_search, self.model)
            check()
            try:
                proc = subprocess.Popen(args, cwd=td, env=environment(), stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=HIDDEN)
            except OSError:
                raise ValueError("PC에서 Codex를 시작하지 못했습니다. 설치 상태를 확인해 주세요.") from None
            try:
                pending = payload
                while True:
                    elapsed = check()
                    if on_progress:
                        on_progress({"cli_stage":"waiting", "cli_elapsed_s":round(elapsed,1),
                                     "cli_limit_s":limit})
                    try:
                        raw,_ = proc.communicate(pending, timeout=min(1,limit-elapsed))
                        break
                    except subprocess.TimeoutExpired:
                        pending = None
                check()
                output,counts = decode_result(raw,proc.returncode,web_search,self.model)
                metrics.update(counts)
                return output
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.communicate()
                if on_usage:
                    on_usage(metrics,None)
