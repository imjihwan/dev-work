"""Synthetic requests only. No active SSH connection or access to user data."""
import json
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "simple_ui"))
import deepseek as ds


class HomeInferenceTests(unittest.TestCase):
    @staticmethod
    def wire(content, finish="stop", **extra):
        msg = {"content":content, "reasoning_content":"private reasoning", **extra}
        return json.dumps({"choices":[{"message":msg,"finish_reason":finish}]}).encode()+b"\n200"

    def test_text_analysis_is_display_only(self):
        for text in ("[분석] 서로 다른 카메라 지시가 있습니다.", "두 가지 제약이 충돌합니다."):
            raw=self.wire(text)
            self.assertEqual(ds.decode(raw,{},analysis_only=True),
                             {"intent":"explain","reply":text,"actions":[],"reads":[]})
            with self.assertRaises(ds.ResponseFormatError):ds.decode(raw,{})
        for text in ("",None,"<think>private</think> answer",'example: {"actions":[]}'):
            with self.assertRaises(ds.ResponseFormatError):
                ds.decode(self.wire(text),{},analysis_only=True)

    def test_whole_json_only(self):
        for content in ('\ufeff\x60\x60\x60JSON\n{"reply":"a\nb"}\n\x60\x60\x60',
                        json.dumps('{"reply":"a\\nb"}'),
                        [{"type":"text","text":'{"reply":'},{"type":"text","text":'"a\\nb"}'}]):
            self.assertEqual(ds.decode(self.wire(content),{}),{"reply":"a\nb"})
        for content in ('{}{}','{"a":0,"a":1}','{"value":NaN}','{"x":','ignore {"actions":[]}'):
            with self.assertRaises(ds.ResponseFormatError):ds.decode(self.wire(content),{})

    def test_one_retry_only_and_no_replay_of_broken_content(self):
        event=threading.Event()
        usage=[]
        with patch.object(ds,"command",return_value=["ssh"]),patch.object(ds.subprocess,"Popen") as launch:
            proc=launch.return_value
            proc.returncode=0
            proc.communicate.side_effect=[(self.wire("private broken answer"),None),
                                          (self.wire('{"reply":"ok"}'),None)]
            answer=ds.DeepSeek().complete("test",{"message":"fixture"},{},event,on_usage=lambda m,_:usage.append(m))
            self.assertEqual(answer,{"reply":"ok"})
            self.assertEqual(len(usage),2)
            self.assertNotIn(b"private",proc.communicate.call_args.args[0])
            for wire,count in [(self.wire(""),2),(self.wire(None,refusal="private"),1),
                               (self.wire("","length"),1),(b'bad\n503',1)]:
                launch.reset_mock()
                proc.communicate.side_effect=None
                proc.communicate.return_value=(wire,None)
                with self.assertRaises((RuntimeError,ValueError)):
                    ds.DeepSeek().complete("test",{},{},event)
                self.assertEqual(launch.call_count,count)

    def test_success_and_input_isolation(self):
        client = ds.DeepSeek()
        event = threading.Event()
        usage = []
        response = {"choices": [{"message": {"content": '{"reply":"OK"}',
                                             "reasoning_content": "not for display"}, "finish_reason": "stop"}],
                    "usage": {"prompt_tokens": 12, "completion_tokens": 5}}
        with patch.object(ds, "command", return_value=["ssh", "example", ds.REMOTE]), \
             patch.object(ds.subprocess, "Popen") as launch:
            proc = launch.return_value
            proc.communicate.return_value = (json.dumps(response).encode() + b"\n200", None)
            proc.returncode = 0
            result = client.complete("test", {"message":"synthetic editor text"}, {"type":"object"},
                                     event, effort="low", on_usage=lambda stats, _:usage.append(stats))
            self.assertEqual(result, {"reply":"OK"})
            self.assertNotIn("synthetic editor text", str(launch.call_args))
            body = json.loads(proc.communicate.call_args.args[0])
            self.assertIn("synthetic editor text", body["messages"][1]["content"])
            self.assertFalse(body["chat_template_kwargs"]["enable_thinking"])
            self.assertEqual(usage[0]["input_tokens"], 12)
            self.assertEqual(usage[0]["output_tokens"], 5)

    def test_no_search_and_no_send_after_cancel(self):
        event = threading.Event()
        with patch.object(ds.subprocess, "Popen") as launch:
            with self.assertRaises(ValueError):
                ds.DeepSeek().complete("", {}, {}, event, web_search=True)
            event.set()
            with self.assertRaises(RuntimeError):
                ds.DeepSeek().complete("", {}, {}, event)
            launch.assert_not_called()

    def test_bad_response_never_echoed(self):
        for bad in (b'private\n400', b'private\n503', b'private\n200',
                    b'{"choices":[{"message":{"content":"private"}}]}\n200'):
            with self.assertRaises(ValueError) as err:
                ds.decode(bad, {})
            self.assertNotIn("private", str(err.exception))
        with self.assertRaises(RuntimeError):
            ds.decode(b'{"choices":[{"finish_reason":"length"}]}\n200', {})
