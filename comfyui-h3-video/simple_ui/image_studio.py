"""Isolated FLUX.2 Klein distilled image editor. No video graph or history access."""
import base64
import io
import json
import math
import re
import secrets
import threading
import urllib.error
import uuid
from pathlib import Path

from PIL import Image, ImageOps

MODELS = {
    "diffusion_models/flux-2-klein-4b.safetensors": 7751105712,
    "text_encoders/qwen_3_4b.safetensors": 8044982048,
    "vae/flux2-vae.safetensors": 336211292,
}
RATIOS = {"1:1": 1, "3:4": 3/4, "9:16": 9/16, "4:3": 4/3, "16:9": 16/9}
MAX_BODY = 36 * 1024 * 1024
LOCK = threading.Lock()
AI_LOCK = threading.Lock()


def missing(root):
    base = Path(root) / "models"
    return [Path(name).name for name, size in MODELS.items()
            if not (base/name).is_file() or (base/name).stat().st_size != size]


def token(value):
    if not isinstance(value, str) or not re.fullmatch("[0-9a-f]{32}", value):
        raise ValueError("이미지 요청 번호가 올바르지 않습니다.")
    return value


def picture(data):
    if not isinstance(data, str) or len(data) > 14*1024**2 or not re.match(r"^data:image/(png|jpeg|webp);base64,", data):
        raise ValueError("사진 한 장은 10MB 이하의 PNG, JPEG, WebP로 준비해 주세요.")
    try:
        raw = base64.b64decode(data.split(",", 1)[1], validate=True)
        with Image.open(io.BytesIO(raw), formats=("PNG", "JPEG", "WEBP")) as im:
            if not 64 <= min(im.size) or max(im.size) > 8192 or im.width*im.height > 20000000:
                raise ValueError()
            return ImageOps.exif_transpose(im).convert("RGB")
    except (Image.DecompressionBombError, ValueError, OSError, SyntaxError):
        raise ValueError("사진을 읽을 수 없습니다. 한 변 64~8192px, 2천만 화소 이하인지 확인하세요.") from None


def dimensions(ratio, side):
    if not 1/4 <= ratio <= 4:
        raise ValueError("너무 긴 사진입니다. 가로와 세로 비율을 1:4~4:1 사이로 조절해 주세요.")
    # Keep common camera ratios exact on the 16-pixel latent grid.
    for w,h in ((3,4),(4,3),(9,16),(16,9)):
        if math.isclose(ratio, w/h):
            factor = 16*round(side/(16*math.sqrt(w*h)))
            return w*factor, h*factor
    scale = min(side, 1536/math.sqrt(max(ratio, 1/ratio)))
    return tuple(round(scale*math.sqrt(r)/16)*16 for r in (ratio, 1/ratio))


def png(image):
    buf = io.BytesIO()
    image.info.clear()
    image.save(buf, format="PNG", compress_level=3)
    return buf.getvalue()


def prepare(body, upload):
    if not isinstance(body, dict):
        raise ValueError("이미지 요청을 확인해 주세요.")
    key = token(body.get("id"))
    text = body.get("prompt")
    refs = body.get("images", [])
    count = body.get("count", 1)
    aspect = body.get("aspect", "auto")
    side = body.get("size", 1024)
    priority = body.get("priority", False)
    seed = body.get("seed")
    if seed is None:
        seed = secrets.randbelow(2**48)
    if not isinstance(text, str) or not text.strip() or len(text) > 6000:
        raise ValueError("이미지 설명을 1~6,000자로 적어 주세요.")
    if not isinstance(refs, list) or len(refs) > 3:
        raise ValueError("원본과 참조를 합쳐 3장까지 사용할 수 있습니다.")
    if type(seed) is not int or not 0 <= seed < 2**53-4 or type(count) is not int or not 1 <= count <= 4:
        raise ValueError("시드와 생성 장수를 확인해 주세요.")
    if type(priority) is not bool or aspect not in ("auto", *RATIOS) or type(side) is not int or side not in (768, 1024):
        raise ValueError("이미지 생성 설정을 확인해 주세요.")
    mask = body.get("mask")
    if mask is not None and (not refs or aspect != "auto"):
        raise ValueError("부분 편집에는 원본 사진과 원본 비율이 필요합니다.")
    sources = []
    ratio = RATIOS.get(aspect, 1)
    for i, data in enumerate(refs):
        image = picture(data)
        source_ratio = image.width/image.height
        if not i and aspect == "auto":
            ratio = source_ratio
        shape = dimensions(source_ratio, 768 if i else side)
        sources.append(png(ImageOps.fit(image, shape, method=Image.Resampling.LANCZOS)))
        if not i and mask is not None:
            brush = picture(mask).getchannel("R")
            if brush.size != image.size or not brush.getbbox():
                raise ValueError("원본 위에 바꿀 부분을 칠해 주세요.")
            mask = png(ImageOps.fit(brush, shape, method=Image.Resampling.BILINEAR).convert("RGB"))
    width, height = dimensions(ratio, side)
    names = [upload(raw, "png") for raw in sources]
    mask_name = upload(mask, "png") if mask is not None else None
    info = dict(id=key, count=count, seed=seed, width=width, height=height, priority=priority)
    return info, graph(info, text.strip(), names, mask_name)


def graph(info, prompt, names, mask=None):
    # Comfy-Org image_flux2_klein_image_edit_4b_distilled: Euler, CFG 1, four steps.
    g = {}
    def add(kind, **inputs):
        index = str(len(g)+1)
        g[index] = {"class_type":kind, "inputs":inputs}
        return [index, 0]

    model, encoder, decoder = [Path(name).name for name in MODELS]
    net = add("UNETLoader", unet_name=model, weight_dtype="default")
    clip = add("CLIPLoader", clip_name=encoder, type="flux2", device="default")
    vae = add("VAELoader", vae_name=decoder)
    pos = add("CLIPTextEncode", clip=clip, text=prompt)
    neg = add("ConditioningZeroOut", conditioning=pos)
    originals = []
    for name in names:
        originals.append(add("LoadImage", image=name))
        latent = add("VAEEncode", pixels=originals[-1], vae=vae)
        pos = add("ReferenceLatent", conditioning=pos, latent=latent)
        neg = add("ReferenceLatent", conditioning=neg, latent=latent)
    area = add("LoadImageMask", image=mask, channel="red") if mask else None
    guider = add("CFGGuider", model=net, positive=pos, negative=neg, cfg=1.0)
    sampler = add("KSamplerSelect", sampler_name="euler")
    size = dict(width=info["width"], height=info["height"])
    sigmas = add("Flux2Scheduler", steps=4, **size)
    empty = add("EmptyFlux2LatentImage", batch_size=1, **size)
    for i in range(info["count"]):
        noise = add("RandomNoise", noise_seed=info["seed"]+i)
        samples = add("SamplerCustomAdvanced", noise=noise, guider=guider, sampler=sampler,
                      sigmas=sigmas, latent_image=empty)
        image = add("VAEDecode", samples=samples, vae=vae)
        if area:
            image = add("ImageCompositeMasked", destination=originals[0], source=image,
                        mask=area, x=0, y=0, resize_source=False)
        add("SaveImage", images=image, filename_prefix=f"H3Images/{token(info['id'])}/v{i+1}")
    return g


def receipt(root, key):
    return Path(root)/"simple_ui"/"image_jobs"/(token(key)+".json")


def generate(root, body, upload, comfy):
    if not isinstance(body, dict):
        raise ValueError("이미지 요청을 확인해 주세요.")
    path = receipt(root, body.get("id"))
    with LOCK:
        if path.exists():
            return json.loads(path.read_text("utf-8"))
        if missing(root):
            raise ValueError("FLUX.2 Klein 설치가 완료되지 않았습니다.")
        info, workflow = prepare(body, upload)
        info["job"] = str(uuid.uuid4())
        payload = {"prompt_id":info["job"], "prompt":workflow, "front":info["priority"]}
        # Keep only an opaque receipt, never editor text or image data.
        path.parent.mkdir(exist_ok=True, parents=True)
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(info), encoding="utf-8")
        temp.replace(path)
        try:
            with comfy("/prompt", json.dumps(payload).encode(), {"Content-Type":"application/json"}) as r:
                result = json.load(r)
        except urllib.error.HTTPError:
            path.unlink(missing_ok=True)
            raise ValueError("ComfyUI가 이미지 워크플로를 거부했습니다. 모델과 노드 버전을 확인해 주세요.") from None
        except OSError as error:
            if isinstance(getattr(error, "reason", error), ConnectionRefusedError):
                path.unlink(missing_ok=True)   # Never reached ComfyUI, so a new request is safe.
                raise ValueError("ComfyUI에 연결할 수 없어 등록하지 않았습니다. 실행 상태를 확인해 주세요.") from None
            # The job may have been accepted. Keep its receipt so the same job is tracked, not duplicated.
            return {**info, "uncertain": True}
        if result.get("prompt_id") != info["job"]:
            raise ValueError("이미지 접수 번호가 일치하지 않습니다.")
        return info


def result_path(root, key, index):
    if str(index) not in ("1", "2", "3", "4"):
        raise ValueError("이미지 번호를 확인해 주세요.")
    return Path(root)/"output"/"H3Images"/token(key)/f"v{index}_00001_.png"


def result(root, key, index, thumbnail=False):
    path = result_path(root, key, index)
    if not path.is_file():
        raise ValueError("이미지를 찾지 못했습니다.")
    # SaveImage embeds the generation graph in PNG metadata. Never relay it.
    with Image.open(path, formats=("PNG",)) as image:
        if not thumbnail:
            return png(image.convert("RGB"))
        small = image.convert("RGB")
    small.thumbnail((320, 320))
    small.info.clear()
    buf = io.BytesIO()
    small.save(buf, format="WEBP", quality=80)
    return buf.getvalue()


def recent(root, limit=60):
    """Latest receipts for every browser. Receipts hold no prompt or photo."""
    limit = max(1, min(200, int(limit)))
    rows = []
    for path in (Path(root)/"simple_ui"/"image_jobs").glob("*.json"):
        try:
            rows.append((path.stat().st_mtime, path))
        except OSError:
            continue
    items = []
    for stamp, path in sorted(rows, key=lambda row: row[0], reverse=True)[:limit]:
        try:
            info = json.loads(path.read_text("utf-8"))
            items.append({"id": token(info["id"]), "count": int(info["count"]), "at": round(stamp*1000),
                          "ready": result_path(root, info["id"], 1).is_file()})
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return items


def status(root, key, comfy):
    path = receipt(root, key)
    if not path.exists():
        return {"state":"unknown"}
    info = json.loads(path.read_text("utf-8"))
    state = "unknown"
    complete = all(result_path(root, key, n).is_file() for n in range(1,info["count"]+1))
    if complete:
        try:
            for n in range(1, info["count"]+1):
                with Image.open(result_path(root, key, n)) as im:
                    im.verify()
            state = "completed"
        except (OSError, SyntaxError):
            pass
    if state != "completed":
        try:
            with comfy("/api/jobs/" + info["job"], timeout=8) as response:
                state = json.load(response).get("status", "unknown")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
        if state == "completed":
            state = "missing"
    return {**info, "state":state}


GUIDE = """You edit prompts for FLUX.2 Klein. Reply briefly in Korean in reply, and provide a complete,
ready-to-use English still-image instruction in prompt. Return these two fields only. You cannot see
the photos. Never invent their contents. With photos, Image 1 is the source, Image 2 and Image 3 if
present are references only. Say what to change and preserve unspecified identity, details and
composition. With zero photos write a self-contained text-to-image prompt without references.
Respect the current prompt. Apply the latest requested change without duplicating prior instructions.
If asked for advice only, answer in reply and keep the prompt unchanged. No video, timing, or tool calls."""
SCHEMA = {"type":"object","properties":{"reply":{"type":"string"},"prompt":{"type":"string"}},
          "required":["reply","prompt"],"additionalProperties":False}


def refine(body, client):
    if not isinstance(body,dict):
        raise ValueError("수정 요청을 확인해 주세요.")
    count = body.get("count")
    current, message = body.get("prompt"), body.get("message")
    turns = body.get("conversation", [])
    if (type(count) is not int or count not in range(4) or not isinstance(current,str) or len(current)>6000
            or not isinstance(message,str) or not message.strip() or len(message)>2000
            or not isinstance(turns,list) or len(turns)>8):
        raise ValueError("현재 설명이나 수정 요청의 길이를 확인해 주세요.")
    context = []
    for turn in turns:
        if not isinstance(turn,dict) or turn.get("role") not in ("user","assistant") or not isinstance(turn.get("text"),str):
            raise ValueError("대화 내용을 확인해 주세요.")
        context.append({"role":turn["role"],"text":turn["text"][:1000]})
    if not AI_LOCK.acquire(blocking=False):
        raise ValueError("이전 이미지 수정 요청을 처리하고 있습니다.")
    try:
        output = client.complete(GUIDE, {"image_count":count,"conversation":context,"current":current,"message":message},
                                 SCHEMA, threading.Event(), effort="medium", timeout_s=120)
    finally:
        AI_LOCK.release()
    if not isinstance(output,dict) or not all(isinstance(output.get(k),str) for k in ("prompt","reply")) or len(output["prompt"])>6000:
        raise ValueError("도우미의 수정안을 읽지 못했습니다. 기존 설명은 유지됩니다.")
    return {"reply":output["reply"][:2000],"prompt":output["prompt"].strip()}
