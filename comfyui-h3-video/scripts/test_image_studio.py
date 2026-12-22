"""Offline checks for the standalone still-image editor."""
import base64
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from PIL import Image, PngImagePlugin

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"simple_ui"))
import image_studio as studio


def sample(color="red"):
    img=Image.new("RGB",(240,320),color)
    return "data:image/png;base64,"+base64.b64encode(studio.png(img)).decode()


class StudioTests(unittest.TestCase):
    def setUp(self):
        self.body={"id":"a"*32,"prompt":"A glass vase","seed":42}
        self.upload=Mock(side_effect=["one.png","two.png","three.png","mask.png"])

    def test_edit(self):
        info,graph=studio.prepare({**self.body,"images":[sample(),sample("green"),sample("blue")],
                                   "mask":sample("white"),"count":4},self.upload)
        self.assertEqual(info["width"]%16,0)
        self.assertAlmostEqual(info["width"]/info["height"],.75,places=2)
        def inputs(kind):
            return [val["inputs"] for val in graph.values() if val["class_type"]==kind]
        self.assertEqual(len(inputs("ReferenceLatent")),6)
        self.assertEqual(len(inputs("ImageCompositeMasked")),4)
        self.assertEqual([x["image"] for x in inputs("LoadImage")],["one.png","two.png","three.png"])
        self.assertEqual([x["noise_seed"] for x in inputs("RandomNoise")],[42,43,44,45])
        self.assertEqual(len(inputs("SaveImage")),4)
        self.assertEqual(inputs("Flux2Scheduler")[0]["steps"],4)

    def test_input_rejection(self):
        for fields in ({"images":[sample()]*4},{"mask":sample()},{"count":5},{"id":"../unsafe"},
                       {"priority":"true"},{"seed":-1},{"images":["bad"]},{"prompt":" "}):
            with self.assertRaises(ValueError):
                studio.prepare({**self.body,**fields},self.upload)
        self.upload.assert_not_called()

    def test_receipt_and_status(self):
        with tempfile.TemporaryDirectory() as root, patch.object(studio,"missing",return_value=[]):
            def send(path, data=None, headers=None, **kw):
                if path=="/prompt":
                    obj=json.loads(data)
                    self.assertFalse(obj["front"])
                    self.assertNotIn("LoadImage",str(obj))
                    return io.BytesIO(json.dumps({"prompt_id":obj["prompt_id"]}).encode())
                self.assertTrue(path.startswith("/api/jobs/"))
                return io.BytesIO(b'{"status":"pending"}')
            comfy=Mock(side_effect=send)
            info=studio.generate(root,self.body,self.upload,comfy)
            self.assertEqual(info,studio.generate(root,self.body,self.upload,comfy))
            self.assertEqual(comfy.call_count,1)
            key=info["id"]
            self.assertNotIn("vase",studio.receipt(root,key).read_text())
            self.assertEqual(studio.status(root,key,comfy)["state"],"pending")
            path=studio.result_path(root,key,1)
            path.parent.mkdir(parents=True)
            meta=PngImagePlugin.PngInfo()
            meta.add_text("prompt","private")
            Image.new("RGB",(240,320)).save(path,pnginfo=meta)
            self.assertEqual(studio.status(root,key,comfy)["state"],"completed")
            self.assertNotIn(b"private",studio.result(root,key,1))

    def test_unanswered_submission_keeps_one_job_but_refused_connection_does_not(self):
        with tempfile.TemporaryDirectory() as root, patch.object(studio,"missing",return_value=[]):
            late=Mock(side_effect=TimeoutError())
            info=studio.generate(root,self.body,self.upload,late)
            self.assertTrue(info["uncertain"])
            self.assertEqual(studio.generate(root,self.body,self.upload,late)["job"],info["job"])
            self.assertEqual(late.call_count,1)
            refused=Mock(side_effect=studio.urllib.error.URLError(ConnectionRefusedError()))
            with self.assertRaises(ValueError):studio.generate(root,{**self.body,"id":"b"*32},self.upload,refused)
            self.assertFalse(studio.receipt(root,"b"*32).exists())

    def test_recent_and_thumbnail_reveal_no_prompt(self):
        with tempfile.TemporaryDirectory() as root:
            path=studio.receipt(root,"a"*32);path.parent.mkdir(parents=True)
            path.write_text(json.dumps({"id":"a"*32,"count":1,"job":"private-job"}))
            (path.parent/("c"*32+".json")).write_text("broken")
            self.assertEqual([(x["id"],x["ready"]) for x in studio.recent(root)],[("a"*32,False)])
            result=studio.result_path(root,"a"*32,1);result.parent.mkdir(parents=True)
            meta=PngImagePlugin.PngInfo();meta.add_text("prompt","private")
            Image.new("RGB",(960,1280)).save(result,pnginfo=meta)
            self.assertTrue(studio.recent(root)[0]["ready"])
            self.assertNotIn("private",json.dumps(studio.recent(root)))
            small=studio.result(root,"a"*32,1,True)
            self.assertNotIn(b"private",small)
            with Image.open(io.BytesIO(small)) as image:self.assertEqual((image.format,image.size),("WEBP",(240,320)))

    def test_refine_text_only(self):
        client=Mock()
        client.complete.return_value={"reply":"OK","prompt":"A silver vase"}
        body={**self.body,"count":1,"images":["SECRET"],"message":"silver","conversation":[]}
        self.assertEqual(studio.refine(body,client)["prompt"],"A silver vase")
        self.assertNotIn("SECRET",str(client.complete.call_args))
