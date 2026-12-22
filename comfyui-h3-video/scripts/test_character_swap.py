import ast
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import uuid
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "simple_ui"))
import character_swap as swap


class CharacterSwapTests(unittest.TestCase):
    def test_graph_preserves_published_recipe_and_uses_comfy_model_paths(self):
        published = swap.template()
        info = {node["class_type"]: {"input": {"required": {}}} for node in published.values()}
        for key, field in swap.MODEL_FIELDS.items():
            node = published[key]
            filename = Path(node["inputs"][field]).name if key != "adapter" else swap.ADAPTER
            info[node["class_type"]]["input"]["required"].setdefault(field, [[]])[0].append("Test\\" + filename)
        models, missing = swap.model_names(info)
        self.assertEqual(missing, [])
        options = swap.settings({"duration": "5", "seed": 0, "subject": "person in blue"})
        graph = swap.build("clip.mp4", "person.jpg", options, models)
        self.assertEqual({key: node["class_type"] for key, node in graph.items()},
                         {key: node["class_type"] for key, node in published.items()})
        self.assertEqual(graph["schedule"], published["schedule"])
        self.assertEqual(graph["guide"], published["guide"])
        self.assertEqual(graph["model"]["inputs"]["unet_name"], "Test\\minimax_h3_ref2va_pruned_int8_convrot.safetensors")
        self.assertEqual(graph["source"]["inputs"]["file"], "clip.mp4")
        self.assertEqual(graph["reference"]["inputs"]["image"], "person.jpg")
        self.assertEqual(graph["subject"]["inputs"]["text"], "person in blue")
        self.assertEqual(graph["prepare"]["inputs"]["duration_seconds"], 5)
        self.assertEqual(graph["plan"]["inputs"]["seed"], 0)
        self.assertEqual(graph["save"]["inputs"]["filename_prefix"], "video/character-swap/akatz-v15")
        self.assertEqual(published["source"]["inputs"]["file"], "source.mp4")

    def test_head_mode_uses_the_aligned_source_and_composites_only_the_mask(self):
        head = swap.template("head")
        options = swap.settings({"mode": "head"})
        installed = {key: head[key]["inputs"][field] for key, field in swap.MODEL_FIELDS.items()}
        graph = swap.build("clip.mp4", "person.jpg", options, installed)
        refs = graph["reference_conditioning"]["inputs"]
        self.assertEqual(refs["ref_images.ref_image_0"], ["reference", 0])
        self.assertFalse(any(key.startswith("ref_videos.") for key in refs))
        self.assertTrue(refs["prompt"].startswith("head_swap:"))
        self.assertEqual(graph["subject"]["inputs"]["text"], "head")
        self.assertEqual(graph["guide"]["inputs"]["image"], ["window", 0])
        self.assertEqual(graph["guide"]["inputs"]["frame_idx"], 0)
        composite = graph["composite_head"]["inputs"]
        self.assertEqual(composite["destination"], ["source_exact", 0])
        self.assertEqual(graph["video"]["inputs"]["images"], ["composite_head", 0])
        self.assertEqual(graph["save"]["inputs"]["filename_prefix"], "video/character-swap/head-swap-v1")
        self.assertEqual(swap.settings({"mode": "head", "prompt": "Dark curly hair"})["prompt"],
                         "head_swap:\n\nDark curly hair")

    def test_short_upload_and_invalid_path_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "input").mkdir()
            with self.assertRaisesRegex(ValueError, "중간에 끊겼습니다"):
                swap.store_video(root, io.BytesIO(b"xyz"), 5, "mp4")
            self.assertEqual(list((root / "input").iterdir()), [])
            with mock.patch.object(swap, "check_video"):
                first = swap.store_video(root, io.BytesIO(b"xyz"), 3, "mp4")
                retry = swap.store_video(root, io.BytesIO(b"xyz"), 3, "mp4")
            self.assertEqual(first, retry)
            self.assertEqual(swap.video_path(root, first).read_bytes(), b"xyz")
            with self.assertRaises(ValueError):
                swap.video_path(root, "../secret.mp4")

    def test_result_reads_native_save_video_output_only(self):
        saved = {"filename": "akatz-v15_00001_.mp4", "subfolder": "video\\character-swap", "type": "output"}
        entry = {"outputs": {"save": {"images": [saved]}}}
        self.assertEqual(swap.result_video(entry), dict(saved, subfolder="video/character-swap"))
        self.assertIsNone(swap.result_video({"outputs": {"mask_preview": {"images": [saved]}}}))

    def test_preflight_checks_full_length_ram_and_trim_before_queue(self):
        roomy = 64 * 1024**3
        options = swap.settings({"resolution": "768"})
        with self.assertRaisesRegex(ValueError, "처리 한도"):
            swap.preflight(155, options, roomy)
        with self.assertRaisesRegex(ValueError, "처리 길이를 직접"):
            swap.preflight(None, options, roomy)
        with self.assertRaisesRegex(ValueError, "메모리가 부족"):
            swap.preflight(10, options, 3 * 1024**3)
        self.assertEqual(swap.preflight(155, {**options, "start": 151}, roomy)["frames"], 96)
        self.assertEqual(swap.preflight(155, {**options, "duration": 5}, roomy)["frames"], 120)

    def test_head_mode_needs_more_free_memory_but_keeps_the_same_ceiling(self):
        body, head = swap.settings({"duration": 20}), swap.settings({"mode": "head", "duration": 20})
        free = 16 * 1024**3
        self.assertEqual(swap.preflight(60, body, free)["frames"], 480)
        with self.assertRaisesRegex(ValueError, "처리 한도"):
            swap.preflight(60, head, free)
        self.assertEqual(swap.preflight(60, {**head, "duration": 50}, 256 * 1024**3)["frames"], 1200)

    def test_only_a_single_candidate_uses_empty_frame_recovery(self):
        for mode in ("body", "head"):
            template = swap.template(mode)
            models = {key: template[key]["inputs"][field] for key, field in swap.MODEL_FIELDS.items()}
            for only, source in ((True, "recover"), (False, "mask")):
                graph = swap.build("clip.mp4", "ref.png", swap.settings({"mode": mode}), models,
                                   selected_mask="mask.png", only_candidate=only)
                self.assertEqual(graph["expand_mask"]["inputs"]["masks"], [source, 0])
                self.assertEqual(graph["track"]["inputs"]["initial_mask"], ["selected_mask", 0])

    def test_exact_preview_mask_and_nine_reference_slots_in_both_modes(self):
        for mode in ("body", "head"):
            with self.subTest(mode=mode):
                template = swap.template(mode)
                models = {key: template[key]["inputs"][field] for key, field in swap.MODEL_FIELDS.items()}
                options = swap.settings({"mode": mode, "start": "2.5", "duration": "5"})
                preview = swap.preview_graph("clip.mp4", options, models)
                self.assertEqual(preview["trim_source"]["inputs"]["trim"]["trim"]["start_time"], 2.5)
                self.assertEqual(preview["prepare"]["inputs"]["duration_seconds"], 0.05)
                self.assertEqual(preview["preview_masks"]["inputs"]["images"], ["mask_images", 0])
                references = [f"reference-{i}.png" for i in range(1, 10)]
                graph = swap.build("clip.mp4", references, options, models, selected_mask="verified.png", seconds=5)
                condition = graph["reference_conditioning"]["inputs"]
                for i, reference in enumerate(references):
                    key = condition[f"ref_images.ref_image_{i}"][0]
                    self.assertEqual(graph[key]["inputs"]["image"], reference)
                self.assertIn("<Picture 9>", condition["prompt"])
                self.assertEqual(graph["selected_mask_image"]["inputs"]["image"], "verified.png")
                self.assertEqual(graph["track"]["inputs"]["initial_mask"], ["selected_mask", 0])
                self.assertNotIn("conditioning", graph["track"]["inputs"])
                self.assertEqual(graph["trim_source"]["inputs"]["trim"]["trim"]["duration"], 5)
                self.assertEqual(template["track"]["inputs"]["initial_mask"], ["select", 0])
                custom = swap.settings({"mode": mode, "prompt": "Use the profile in <Picture 2>."})
                graph = swap.build("clip.mp4", references[:2], custom, models)
                self.assertEqual(graph["reference_conditioning"]["inputs"]["prompt"], custom["prompt"])


class CharacterSwapRequestTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = Path(temp.name) / "requests.json"
        self.sent = []
        self.lose_response = False
        self.observed = {"state": "unknown"}
        def comfy(_path, data, _headers):
            payload = json.loads(data)
            self.sent.append(payload)
            if self.lose_response:
                raise OSError("simulated disconnect after native acceptance")
            return io.BytesIO(json.dumps({"prompt_id": payload["prompt_id"]}).encode())

        template = swap.template()
        models = {key: template[key]["inputs"][field] for key, field in swap.MODEL_FIELDS.items()}
        tree = ast.parse((Path(swap.__file__).parent / "server.py").read_text(encoding="utf-8"))
        names = {"swap_request_id", "swap_record", "swap_preview_context", "swap_ticket", "swap_request_status",
                 "queue_character_swap", "swap_preview_status"}
        functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]
        self.env = dict(character_swap=swap, uuid=uuid, re=re, json=json, hashlib=hashlib,
                        time=time, urllib=urllib, SWAP_REQUESTS=path,
                        SWAP_REQUEST_LOCK=threading.Lock(), SWAP_ACTIVE=set(), QUEUE_EDIT_LOCK=threading.Lock(),
                        PLOCK=threading.Lock(), PROGRESS={}, ROOT=temp.name, CLIENT_ID="synthetic",
                        H=type("H", (), {"_error_text": staticmethod(str)}),
                        _load_json=lambda file, default, **kw: json.loads(file.read_text()) if file.exists() else default,
                        _save_json=lambda file, value: file.write_text(json.dumps(value)),
                        _status=lambda pid: self.observed, comfy=comfy,
                        character_swap_models=lambda mode: (models, []), available_memory=lambda: 64 * 1024**3,
                        SWAP_KEEP=3,
                        swap_selected_mask=lambda body, context: ("mask.png", True), swap_references=lambda body: ["ref.png"])
        exec(compile(ast.Module(body=functions, type_ignores=[]), "<swap-test>", "exec"), self.env)
        self.submit, self.status = self.env["queue_character_swap"], self.env["swap_request_status"]
        (Path(temp.name) / "input").mkdir()
        source = "h3swap_" + "a" * 24 + ".mp4"
        (Path(temp.name) / "input" / source).touch()
        self.request = {"source": source, "request_id": str(uuid.uuid4()), "duration": 5}
        probe = mock.patch.object(swap, "check_video", return_value=155)
        probe.start()
        self.addCleanup(probe.stop)

    def test_lost_native_response_recovers_same_job_and_never_resubmits(self):
        self.lose_response = True
        self.assertEqual(self.submit(self.request)["phase"], "sending")
        self.assertEqual(self.submit(self.request)["phase"], "sending")
        self.assertEqual(self.sent[0]["prompt_id"], self.request["request_id"])
        self.assertEqual(len(self.sent), 1)
        self.observed = {"state": "queued"}
        ticket = self.status(self.request["request_id"])
        self.assertEqual(ticket["phase"], "accepted")
        self.assertEqual(self.submit(self.request), ticket)
        self.assertEqual(len(self.sent), 1)
        with self.assertRaisesRegex(ValueError, "다른 설정"):
            self.submit({**self.request, "duration": 3})

    def test_old_requests_are_pruned_but_unconfirmed_ones_stay(self):
        path = self.env["SWAP_REQUESTS"]
        old = {"phase": "accepted", "kind": "generate", "fingerprint": "x"}
        path.write_text(json.dumps({"stuck": {**old, "phase": "sending"}, "a": old, "b": old, "c": old}))
        self.submit(self.request)
        self.assertEqual(list(json.loads(path.read_text())), ["stuck", "b", "c", self.request["request_id"]])

    def test_preview_separates_no_match_from_real_failures(self):
        self.submit(self.request, "preview")
        history = io.BytesIO(json.dumps({self.request["request_id"]: {"outputs": {}}}).encode()).getvalue()
        self.env["comfy"] = lambda _path: io.BytesIO(history)
        self.observed = {"state": "error", "error": "index 0 is out of bounds for dimension 0 with size 0"}
        self.assertIn("대상 후보를 확인하지 못했습니다", self.env["swap_preview_status"](self.request["request_id"])["error"])
        self.observed = {"state": "error", "error": "CUDA out of memory"}
        self.assertIn("CUDA out of memory", self.env["swap_preview_status"](self.request["request_id"])["error"])

    def test_excess_duration_does_not_reach_native_queue(self):
        body = {**self.request, "duration": 0}
        with self.assertRaisesRegex(ValueError, "처리 한도"):
            self.submit(body)
        self.assertEqual(self.sent, [])
        self.assertEqual(self.status(body["request_id"])["phase"], "failed")


if __name__ == "__main__":
    unittest.main()
