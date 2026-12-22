"""MiniMax H3 body and head swaps using separate API graphs."""

import copy
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tempfile
from functools import lru_cache


VIDEO_TYPES = ("mp4", "mov", "webm", "mkv")
VIDEO_LIMIT = 256 * 1024**2
FORM_LIMIT = 28 * 1024**2
REFERENCE_LIMIT = 20 * 1024**2
MAX_REFERENCES = 9
FPS = 24
MAX_FRAMES = 3592
PIXELS = {"480": 500_000, "768": 1_000_000}
BUFFER_BYTES_PER_PIXEL = 40
# 얼굴 스왑은 합성용 원본 복사(12) + 흐린 마스크(4) + 합성 결과(12)를 float32 로 더 들고 있다.
COMPOSITE_BYTES_PER_PIXEL = 28
BUFFER_LIMIT = 24 * 1024**3
OUTPUT_FOLDER = "video/character-swap"
ADAPTER = "h3_character_swap_v1.5.safetensors"
TEMPLATES = {"body": "character_swap_api.json", "head": "head_swap_api.json"}
DEFAULT_SUBJECTS = {"body": "person", "head": "head"}
MODEL_FIELDS = {
    "model": "unet_name", "text": "clip_name", "video_vae": "vae_name",
    "audio_vae": "vae_name", "turbo": "lora_name", "adapter": "lora_name",
    "sam": "ckpt_name",
}
DEFAULT_PROMPT = (
    "Replace the selected person's face, hairstyle and body shape in <Video 1> with those shown "
    "in <Picture 1>. Make the reference person's facial features clearly recognizable throughout "
    "the shot while following the source person's expressions and head movement. "
    "Keep their original clothing, shoes and accessories from <Video 1>, "
    "including the same colors, patterns and layers, fitted naturally to the new body shape. "
    "Follow the source person's pose, movement, timing and gaze. Preserve the "
    "source camera, framing, lighting, background and other people."
)
HEAD_PROMPT = (
    "head_swap:\n\n"
    "subject_definitions: <Subject 1> is the head in <Picture 1>, including its face, hairline, "
    "hair color, hairstyle, head shape and visible facial features. <Subject 2> is the "
    "selected performer in <Video 1>.\n\n"
    "summary: Replace the head of <Subject 2> with <Subject 1>, following the original performance.\n\n"
    "retention_analysis: Preserve the source neck, body proportions, clothing, accessories, "
    "lighting and framing.\n\n"
    "detailed_description: Keep the head at the original scale and follow the source head "
    "position, turns, expressions, gaze and mouth movement throughout the shot. Preserve "
    "the reference face and hairstyle through those movements and blend naturally at the jaw and hairline."
)
DEFAULT_PROMPTS = {"body": DEFAULT_PROMPT, "head": HEAD_PROMPT}


def swap_mode(value="body"):
    if value not in ("body", "head"):
        raise ValueError("얼굴 스왑 또는 전신 스왑을 선택해 주세요.")
    return value


@lru_cache(maxsize=3)
def template(mode="body"):
    return json.loads(Path(__file__).with_name(TEMPLATES[swap_mode(mode)]).read_text(encoding="utf-8"))


def model_names(info, mode="body"):
    """Resolve exact upstream filenames to ComfyUI's listed platform paths."""
    graph = template(mode)
    missing = sorted({node["class_type"] for node in graph.values()} - info.keys())
    installed = {}
    for key, field in MODEL_FIELDS.items():
        node = graph[key]
        upstream = node["inputs"][field]
        basename = PurePosixPath(upstream).name
        names = [ADAPTER, upstream] if key == "adapter" and mode == "body" else [basename]
        options = info.get(node["class_type"], {}).get("input", {}).get("required", {}).get(field, [[]])[0]
        if options == "COMBO":
            options = info[node["class_type"]]["input"]["required"][field][1].get("options", [])
        if not isinstance(options, list):
            options = []
        for name in names:
            matches = [option for option in options if option.replace("\\", "/") == name
                       or ("/" not in name and option.replace("\\", "/").endswith("/" + name))]
            if matches:
                installed[key] = min(matches, key=lambda option: (len(option), option))
                break
        if key not in installed:
            missing.append(names[0])
    return installed, missing


def video_path(root, name):
    if not isinstance(name, str) or not re.fullmatch(r"h3swap_[a-f0-9]{24}\.(mp4|mov|webm|mkv)", name):
        raise ValueError("원본 영상을 선택해 주세요.")
    path = Path(root) / "input" / name
    if not path.is_file():
        raise ValueError("업로드한 원본 영상이 없습니다. 다시 선택해 주세요.")
    return path


def check_video(path):
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise ValueError("영상 확인에 필요한 ffprobe가 없습니다. FFmpeg를 설치해 주세요.")
    try:
        probe = subprocess.run([
            ffprobe, "-v", "error", "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm",
            "-select_streams", "V:0", "-show_entries", "stream=width,height,duration:format=duration",
            "-of", "json", str(path),
        ], capture_output=True, timeout=15, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired:
        raise ValueError("원본 영상 형식을 확인하는 데 시간이 초과됐습니다.") from None
    try:
        info = json.loads(probe.stdout) if not probe.returncode else {}
        video = info["streams"][0]
        if video["width"] <= 0 or video["height"] <= 0:
            raise ValueError()
    except (KeyError, IndexError, ValueError, TypeError):
        raise ValueError("영상 트랙이 있는 MP4, MOV, WebM 또는 MKV 파일을 올려 주세요.")
    for field in (video, info.get("format", {})):
        try:
            duration = float(field.get("duration"))
        except (ValueError, TypeError):
            continue
        if math.isfinite(duration) and duration > 0:
            return duration
    return None


def preflight(source_duration, options, free_bytes):
    start, duration = options["start"], options["duration"]
    if source_duration is not None and start >= source_duration:
        raise ValueError("시작 위치를 원본 영상 길이 안에서 골라 주세요.")
    remaining = None if source_duration is None else source_duration - start
    seconds = min(duration, remaining) if duration and remaining is not None else duration or remaining
    if seconds is None:
        raise ValueError("원본 길이를 확인할 수 없습니다. 처리 길이를 직접 입력해 주세요.")
    pixels = PIXELS[options["resolution"]]
    bytes_per_frame = pixels * (BUFFER_BYTES_PER_PIXEL
                                + (COMPOSITE_BYTES_PER_PIXEL if options["mode"] == "head" else 0))
    # 고정 한도의 프레임 수는 두 모드가 같고, 실제 여유 메모리만 모드별 사용량으로 비교한다.
    max_frames = min(MAX_FRAMES, BUFFER_LIMIT // (pixels * BUFFER_BYTES_PER_PIXEL),
                     max(0, free_bytes - 4 * 1024**3) // bytes_per_frame)
    if max_frames < FPS:
        raise ValueError("영상 처리에 사용할 메모리가 부족합니다. 잠시 뒤 다시 시도해 주세요.")
    frames = max(1, math.ceil(seconds * FPS - 1e-7))
    if frames > max_frames:
        allowed = math.floor(max_frames / FPS * 10) / 10
        estimated = frames * bytes_per_frame / 1024**3
        raise ValueError(f"선택 구간 {seconds:.1f}초가 현재 {options['resolution']}급 처리 한도를 넘습니다"
                         f"(프레임 버퍼 약 {estimated:.1f}GiB). "
                         f"처리 길이를 {allowed:.1f}초 이하로 입력하거나 해상도를 낮춰 주세요.")
    return {"seconds": round(seconds, 3), "frames": frames, "estimated_gib": round(frames * bytes_per_frame / 1024**3, 1)}


def store_video(root, stream, size, extension):
    if extension not in VIDEO_TYPES or not 0 < size <= VIDEO_LIMIT:
        raise ValueError("256MiB 이하의 MP4, MOV, WebM 또는 MKV 파일을 올려 주세요.")
    input_dir = Path(root) / "input"
    digest = hashlib.sha256()
    with tempfile.NamedTemporaryFile(dir=input_dir, prefix="h3swap-", suffix=".part", delete=False) as handle:
        temporary = Path(handle.name)
        try:
            remaining = size
            while remaining:
                data = stream.read(min(remaining, 1024**2))
                if not data:
                    raise ValueError("영상 업로드가 중간에 끊겼습니다. 다시 시도해 주세요.")
                digest.update(data)
                handle.write(data)
                remaining -= len(data)
            handle.close()
            name = f"h3swap_{digest.hexdigest()[:24]}.{extension}"
            target = input_dir / name
            if not target.is_file():
                check_video(temporary)
                try:
                    os.replace(temporary, target)
                except PermissionError:
                    if not target.is_file():
                        raise
            return name
        finally:
            handle.close()
            temporary.unlink(missing_ok=True)


def settings(body):
    if not isinstance(body, dict):
        raise ValueError("캐릭터 스왑 설정 형식이 올바르지 않습니다.")
    mode = swap_mode(body.get("mode", "body"))
    subject = str(body.get("subject") or "").strip() or DEFAULT_SUBJECTS[mode]
    custom = str(body.get("prompt") or "").strip()
    prompt = custom or DEFAULT_PROMPTS[mode]
    resolution = body.get("resolution", "480")
    if len(subject) > 160 or len(prompt) > 4000:
        raise ValueError("교체 대상은 160자, 프롬프트는 4000자 이내로 입력해 주세요.")
    if mode == "head" and not prompt.lower().startswith("head_swap:"):
        prompt = "head_swap:\n\n" + prompt
    if not isinstance(resolution, str) or resolution not in PIXELS:
        raise ValueError("해상도는 480 또는 768을 선택해 주세요.")
    try:
        duration = float(body.get("duration") or 0)
    except (TypeError, ValueError):
        raise ValueError("길이는 0(전체)부터 149초까지 입력해 주세요.") from None
    if not math.isfinite(duration) or not 0 <= duration <= 149:
        raise ValueError("길이는 0(전체)부터 149초까지 입력해 주세요.")
    try:
        start = float(body.get("start") or 0)
    except (TypeError, ValueError):
        raise ValueError("영상 시작 위치는 0초 이상의 숫자로 입력해 주세요.") from None
    if not math.isfinite(start) or start < 0:
        raise ValueError("영상 시작 위치는 0초 이상의 숫자로 입력해 주세요.")
    seed_value = body.get("seed")
    seed = "" if seed_value is None else str(seed_value).strip()
    if seed and (not re.fullmatch(r"[0-9]{1,16}", seed) or int(seed) >= 2**53):
        raise ValueError("시드는 0 이상 9007199254740991 이하의 정수로 입력해 주세요.")
    return {"mode": mode, "subject": subject, "prompt": prompt, "custom": bool(custom),
            "resolution": resolution, "start": start, "duration": duration,
            "seed": int(seed) if seed else int.from_bytes(os.urandom(6), "big")}


def set_source(graph, source, options, duration, trim_duration):
    graph["source"]["inputs"]["file"] = source
    graph["prepare"]["inputs"].update(resolution=options["resolution"], duration_seconds=duration)
    if options["start"]:
        graph["trim_source"] = {"class_type": "VideoTrim", "inputs": {"video": ["source", 0],
            "trim": {"trim": {"start_time": options["start"], "duration": trim_duration}}, "strict_duration": False}}
        graph["prepare"]["inputs"]["video"] = ["trim_source", 0]


def preview_graph(source, options, installed):
    base = template(options["mode"])
    keys = ("source", "prepare", "first_frame", "sam", "subject", "detect")
    graph = {key: copy.deepcopy(base[key]) for key in keys}
    graph["sam"]["inputs"]["ckpt_name"] = installed["sam"]
    graph["subject"]["inputs"]["text"] = options["subject"]
    set_source(graph, source, options, 0.05, 0.25)
    graph.update(
        preview_frame={"class_type": "PreviewImage", "inputs": {"images": ["first_frame", 0]}},
        mask_images={"class_type": "MaskToImage", "inputs": {"mask": ["detect", 0]}},
        preview_masks={"class_type": "PreviewImage", "inputs": {"images": ["mask_images", 0]}},
    )
    return graph


def build(source, references, options, installed, *, selected_mask=None, only_candidate=False, seconds=0):
    graph = copy.deepcopy(template(options["mode"]))
    for key, field in MODEL_FIELDS.items():
        graph[key]["inputs"][field] = installed[key]
    set_source(graph, source, options, options["duration"], seconds)
    if isinstance(references, str):
        references = [references]
    condition = graph["reference_conditioning"]["inputs"]
    graph["reference"]["inputs"]["image"] = references[0]
    for index, reference in enumerate(references[1:], start=1):
        key = f"reference_{index + 1}"
        graph[key] = {"class_type": "LoadImage", "inputs": {"image": reference}}
        condition[f"ref_images.ref_image_{index}"] = [key, 0]
    graph["subject"]["inputs"]["text"] = options["subject"]
    prompt = options["prompt"]
    if len(references) > 1 and not options["custom"]:
        tags = ", ".join(f"<Picture {number}>" for number in range(2, len(references) + 1))
        prompt += f"\n\nUse {tags} only as additional views of the same identity in <Picture 1>."
    condition["prompt"] = prompt
    if selected_mask:
        graph["selected_mask_image"] = {"class_type": "LoadImage", "inputs": {"image": selected_mask}}
        graph["selected_mask"] = {"class_type": "ImageToMask", "inputs": {"image": ["selected_mask_image", 0], "channel": "red"}}
        graph["track"]["inputs"]["initial_mask"] = ["selected_mask", 0]
        graph["track"]["inputs"].pop("conditioning", None)
        # 추적이 빈 프레임이 하나라도 있으면 expand_mask 가 작업 전체를 실패시킨다. 후보가 한 명이면 복구 노드를
        # 그대로 쓴다. 여러 명이면 복구가 고른 대상이 아닌 '가장 큰' 사람을 집을 수 있어 건너뛴다.
        if not only_candidate:
            graph["expand_mask"]["inputs"]["masks"] = ["mask", 0]
    graph["plan"]["inputs"]["seed"] = options["seed"]
    if options["mode"] == "body":
        graph["save"]["inputs"]["filename_prefix"] = f"{OUTPUT_FOLDER}/akatz-v15"
    return graph


def preview_files(entry, key):
    files = (entry.get("outputs", {}).get(key) or {}).get("images") or []
    return [{"filename": row["filename"], "subfolder": row.get("subfolder", ""), "type": "temp"}
            for row in files if row.get("type") == "temp" and re.fullmatch(r"[A-Za-z0-9_.-]+\.png", row.get("filename", ""))]


def result_video(entry):
    saved = (entry.get("outputs", {}).get("save") or {}).get("images") or []
    for item in saved:
        folder = item.get("subfolder", "").replace("\\", "/")
        if folder == OUTPUT_FOLDER and item.get("type") == "output" and item.get("filename", "").endswith(".mp4"):
            return {"filename": item["filename"], "subfolder": folder, "type": "output"}
    return None
