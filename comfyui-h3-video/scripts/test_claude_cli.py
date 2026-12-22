"""Claude adapter tests. No account, external traffic, or session files."""
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "simple_ui"))
from claude_cli import ClaudeCLI, MODEL, decode_result


class ClaudeTests(unittest.TestCase):
    def response(self, **extra):
        result = dict(subtype="success", modelUsage={MODEL:{}}, usage={"input_tokens":10,"output_tokens":5},
                      structured_output={"reply":"ok"})
        result.update(extra)
        return json.dumps(result).encode()

    def test_isolated_cli_no_session_or_tools(self):
        proc=MagicMock()
        proc.returncode=0
        proc.communicate.side_effect=[subprocess.TimeoutExpired("synthetic",1),(self.response(),None)]
        usage=MagicMock()
        with patch.dict(os.environ,{"ANTHROPIC_API_KEY":"fixture","CLAUDE_CODE_OAUTH_TOKEN":"fixture"}), \
                patch.object(ClaudeCLI,"ready",return_value=True), \
                patch("claude_cli.subprocess.Popen",return_value=proc) as launch:
            answer=ClaudeCLI().complete("test",{"message":"private fixture"},{},threading.Event(),on_usage=usage)
        command=launch.call_args.args[0]
        self.assertEqual(command[command.index("--model")+1],"claude-opus-4-8")
        self.assertEqual(command[command.index("--tools")+1],"")
        for flag in ("--no-session-persistence","--safe-mode","--strict-mcp-config","--disable-slash-commands"):
            self.assertIn(flag,command)
        for name in ("ANTHROPIC_API_KEY","CLAUDE_CODE_OAUTH_TOKEN"):
            self.assertNotIn(name,launch.call_args.kwargs["env"])
        self.assertNotIn("private fixture",str(command))
        self.assertIn(b"private fixture",proc.communicate.call_args_list[0].args[0])
        self.assertIsNone(proc.communicate.call_args_list[1].args[0])
        self.assertEqual(launch.call_count,1)
        self.assertEqual(answer,{"reply":"ok"})
        self.assertIsNone(usage.call_args.args[1])
        self.assertEqual(usage.call_args.args[0]["input_tokens"],10)

    def test_mismatch_limit_or_unstructured_reply_never_applied(self):
        for values in ({"modelUsage":{"other":{}}},{"structured_output":None},
                       {"is_error":True,"api_error_status":429,"result":"sensitive fixture"}):
            with self.assertRaises(ValueError) as e:
                decode_result(self.response(**values),0,False)
            self.assertNotIn("sensitive fixture",str(e.exception))

    def test_expired_login_with_success_subtype(self):
        raw = self.response(is_error=True, modelUsage={}, structured_output=None,
                            result="Failed to authenticate: OAuth session expired and could not be refreshed (private fixture)")
        with self.assertRaisesRegex(ValueError, "claude auth login --claudeai") as error:
            decode_result(raw, 1, False)
        self.assertNotIn("private fixture", str(error.exception))

    def test_research_requires_isolated_query_and_recorded_search(self):
        with patch.object(ClaudeCLI,"ready",return_value=True),patch("claude_cli.subprocess.Popen") as launch:
            with self.assertRaises(ValueError):
                ClaudeCLI().complete("test",{"query":"fake","controls":[]},{},threading.Event(),web_search=True)
            launch.assert_not_called()
        with self.assertRaises(ValueError):decode_result(self.response(),0,True)

    def test_cancel_before_launch(self):
        stop=threading.Event()
        stop.set()
        with patch.object(ClaudeCLI,"ready",return_value=True),patch("claude_cli.subprocess.Popen") as launch:
            with self.assertRaises(RuntimeError):ClaudeCLI().complete("test",{},{},stop)
            launch.assert_not_called()
