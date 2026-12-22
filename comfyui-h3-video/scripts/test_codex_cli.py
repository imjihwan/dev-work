"""Synthetic text-only Codex adapter tests. No provider access."""
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"simple_ui"))
import codex_cli as cli


def stream(*items):
    events=[{"type":"thread.started","thread_id":"synthetic"},{"type":"turn.started"}]
    events.extend({"type":"item.completed","item":item} for item in items)
    events.append({"type":"turn.completed","usage":{"input_tokens":200,"output_tokens":20,
                  "cached_input_tokens":90,"cache_write_input_tokens":3}})
    return b"\n".join(json.dumps(event).encode() for event in events)


ANSWER={"type":"agent_message","text":json.dumps({"reply":"ok"})}


class CodexTests(unittest.TestCase):
    def test_astra_is_separate_from_sol(self):
        client=cli.CodexCLI(cli.ASTRA_MODEL)
        args=cli.command("codex",Path("."),"medium",False,client.model)
        self.assertEqual(args[args.index("--model")+1],"gpt-6.3-astra")
        self.assertEqual(cli.CodexCLI().model,"gpt-6.2-sol")
        raw=stream(ANSWER).replace(b'"turn.started"',b'"turn.started","model":"gpt-6.3-astra"')
        self.assertEqual(cli.decode_result(raw,0,False,client.model)[0],{"reply":"ok"})
        with self.assertRaises(ValueError):cli.decode_result(raw,0,False)
        with self.assertRaisesRegex(ValueError,"Astra"):
            cli.decode_result(b"model_not_found",1,False,client.model)
        with self.assertRaises(ValueError):cli.CodexCLI("unregistered")

    def test_transport_and_metrics(self):
        proc=MagicMock()
        proc.returncode=0
        proc.communicate.side_effect=[subprocess.TimeoutExpired("fixture",1),(stream(ANSWER),None)]
        usage=MagicMock()
        with patch.dict(os.environ,{"OPENAI_API_KEY":"private","CODEX_THREAD_ID":"private"}), \
                patch.object(cli,"installed_exe",return_value=Path("synthetic.exe")), \
                patch("codex_cli.subprocess.Popen",return_value=proc) as launch:
            output=cli.CodexCLI().complete("Static",{"message":"Private fixture"},{},threading.Event(),on_usage=usage)
        command=launch.call_args.args[0]
        env=launch.call_args.kwargs["env"]
        self.assertEqual(command[command.index("--model")+1],"gpt-6.2-sol")
        for flag in ("--ephemeral","--ignore-user-config","read-only","--output-schema",'web_search="disabled"'):
            self.assertIn(flag,command)
        for feature in ("shell_tool","apps","plugins","hooks","view_image","computer_use","multi_agent"):
            self.assertEqual(command[command.index(feature)-1],"--disable")
        self.assertNotIn("OPENAI_API_KEY",env)
        self.assertNotIn("CODEX_THREAD_ID",env)
        self.assertNotIn("Private fixture",str(command))
        self.assertIn(b"Private fixture",proc.communicate.call_args_list[0].args[0])
        self.assertIsNone(proc.communicate.call_args_list[1].args[0])
        self.assertEqual(launch.call_count,1)
        self.assertEqual(output,{"reply":"ok"})
        self.assertFalse(Path(launch.call_args.kwargs["cwd"]).exists())
        stats,session=usage.call_args.args
        self.assertIsNone(session)
        self.assertEqual(stats["cached_tokens"],90)
        self.assertEqual(stats["cache_creation_tokens"],3)
        self.assertNotIn("Private",str(stats))

    def test_invalid_or_unapproved_events_not_applied(self):
        for raw in (b"bad",stream({"type":"command_execution"},ANSWER),stream({"type":"web_search"},ANSWER),
                    stream({"type":"agent_message","text":"not json"}),stream(ANSWER).split(b"\n{")[0]):
            with self.assertRaises(ValueError):cli.decode_result(raw,0,False)
        with self.assertRaises(ValueError) as error:cli.decode_result(b"model_not_found PRIVATE",1,False)
        self.assertNotIn("PRIVATE",str(error.exception))

    def test_web_search_separate_request(self):
        with patch("codex_cli.subprocess.Popen") as launch:
            with self.assertRaises(ValueError):
                cli.CodexCLI().complete("test",{"query":"synthetic","controls":[]},{},threading.Event(),web_search=True)
            launch.assert_not_called()
        with self.assertRaises(ValueError):cli.decode_result(stream(ANSWER),0,True)
        self.assertEqual(cli.decode_result(stream({"type":"web_search"},ANSWER),0,True)[0],{"reply":"ok"})

    def test_cancel_before_launch(self):
        stop=threading.Event()
        stop.set()
        with patch("codex_cli.subprocess.Popen") as launch:
            with self.assertRaises(RuntimeError):cli.CodexCLI().complete("test",{},{},stop)
            launch.assert_not_called()
