"""Synthetic adapter validation. Never accesses the installed model collection."""
import importlib.util
import io
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"simple_ui"))
import lora_library as lib


def read(path):
    with open(path,"rb") as f:
        return json.loads(f.read(struct.unpack("<Q",f.read(8))[0]))


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.reference = lib.shapes({"blocks.0.proj.weight":{"shape":[3,2]}})
        self.weights = {"blocks.0.proj.lora_A.weight":{"shape":[1,2],"dtype":"F32","data_offsets":[0,8]},
                        "blocks.0.proj.lora_B.weight":{"shape":[3,1],"dtype":"F32","data_offsets":[8,20]}}

    def test_layout(self):
        validate = lambda h,n="ok": lib.inspect_video(h,n,self.reference)
        self.assertTrue(validate(self.weights))
        self.assertFalse(validate(self.weights,"MOSS/test.safetensors"))
        self.assertFalse(validate({**self.weights,"__metadata__":{"architecture":"flux"}}))
        self.assertFalse(validate({**self.weights,"blocks.1.proj.lora_A.weight":{"shape":[1,2]}}))
        self.assertFalse(validate({**self.weights,"blocks.0.proj.lora_B.weight":{"shape":[2,1]}}))
        self.assertFalse(lib.is_video({"name":"head_swap","auto":{"h3":True}}))
        self.assertFalse(lib.is_video({"name":"adapter","auto":{"h3":True},"civitai":{"base_model":"SDXL"}}))

    def test_metadata(self):
        self.assertEqual(lib.safe_url("https://civitai.com@example.org"),"")
        m=lib.public_details({"stats":{"downloadCount":5,"thumbsUpCount":0},"images":[{"meta":None}]})
        self.assertEqual(m,{"stats":{"downloads":5,"likes":0}})
        self.assertEqual(lib.public_details({"images":[{"meta":{"prompt":"sample"}}]})["example"],"sample")
        self.assertEqual(lib.describe({},{"name":"x","auto":{},"user":{"summary":"custom"}},None)["summary"],"custom")

    def test_shared_preferences_validate_and_detect_conflicts(self):
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            store=lib.Preferences(Path(folder)/"lora-prefs.json")
            self.assertEqual(store.get()["rev"],0)
            saved=store.save({"rev":0,"favorites":["a.safetensors"],"groups":[["set",[["a.safetensors",0.6]]]]})
            self.assertEqual(saved["rev"],1)
            conflict=store.save({"rev":0,"favorites":[],"groups":[]})
            self.assertTrue(conflict["conflict"]);self.assertEqual(conflict["favorites"],["a.safetensors"])
            for bad in ({"favorites":"a"},{"groups":[["set",[["a","1"]]]]},{"groups":[["",[]]]},{"favorites":[1]}):
                with self.assertRaises(ValueError):store.save({"rev":1,"favorites":[],"groups":[],**bad})
            self.assertEqual(store.get()["groups"],[["set",[["a.safetensors",0.6]]]])

    @unittest.skipUnless(importlib.util.find_spec("safetensors"),"safetensors required")
    def test_install(self):
        header=json.dumps(self.weights).encode()
        header+=b" "*(-len(header)%8)
        data=struct.pack("<Q",len(header))+header+bytes(20)
        with tempfile.TemporaryDirectory() as root, patch("lora_library.shutil.disk_usage") as space:
            space.return_value.free=2**34
            dest=Path(root)/"loras"
            dest.mkdir()
            def add(name,blob=data):
                return lib.install(root,{},io.BytesIO(blob),len(blob),name,read,self.reference)
            for name in ("../x.safetensors","x.pt","flux.safetensors","face-swap.safetensors"):
                with self.assertRaises(ValueError):
                    add(name)
            with self.assertRaises(ValueError):
                add("bad.safetensors",data[:-1])
            add("ok.safetensors")
            with self.assertRaises(ValueError):
                add("ok.safetensors")
            self.assertEqual(list(dest.iterdir()),[dest/"ok.safetensors"])
            self.assertEqual((dest/"ok.safetensors").read_bytes(),data)


if __name__=="__main__":
    unittest.main()
