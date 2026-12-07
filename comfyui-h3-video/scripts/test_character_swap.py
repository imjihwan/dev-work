import io
from pathlib import Path
import sys
import tempfile
import unittest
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


if __name__ == "__main__":
    unittest.main()
