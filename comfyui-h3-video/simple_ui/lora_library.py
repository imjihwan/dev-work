"""Local H3 video adapter catalog. Inspect only tensor headers; never load a pickle."""
import json
import os
import re
import shutil
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlsplit


def library(models):
    try:
        data = json.loads((Path(models) / "h3-lora-library.json").read_text(encoding="utf-8-sig"))
        if isinstance(data, dict):
            return data
    except (OSError, ValueError):
        pass
    return {}


def mount_path(models, config, folder):
    raw = config.get("mounts", {}).get(folder)
    if not raw or not Path(raw).is_absolute() or not re.fullmatch(r"[\w-]+", folder):
        return None
    parent = Path(models) / "loras" / folder
    if parent.is_dir() and parent.resolve() == Path(raw).resolve():
        return parent.resolve()
    return None


def mounted_file(models, config, name):
    parts = name.replace("\\", "/").split("/")
    if len(parts) != 2 or not parts[1] or ":" in name:
        return None
    base = mount_path(models, config, parts[0])
    if base:
        file = (base / parts[1]).resolve()
        if file.parent == base and file.is_file():
            return str(file)
    return None


PAIR = re.compile(r"^(.+)\.(lora_A|lora_B|lora_down|lora_up|lora\.down|lora\.up)(?:\.default)?\.weight$")
DOWN = {"lora_A", "lora_down", "lora.down"}


def key(name):
    name = re.sub(r"^(?:model\.diffusion_model\.|diffusion_model\.|transformer\.|lora_unet_|lycoris_)", "", name)
    return re.sub(r"[._]", "", name.removesuffix(".weight"))


def shapes(header):
    return {key(k):v["shape"] for k,v in header.items() if k.endswith(".weight")
            and isinstance(v,dict) and len(v.get("shape", [])) == 2}


def inspect_video(header, name, reference):
    meta = header.get("__metadata__", {})
    if not isinstance(meta,dict):
        return False
    arch = " ".join(str(meta.get(k,"")) for k in ("modelspec.architecture","ss_base_model_version","base_model","architecture","model_type"))
    if re.search(r"flux|sdxl|stable.diffusion|moss.image|h3[-_ ]?image|image[-_ ]?h3|wan[ ._-]?[2]|qwen.image", arch, re.I):
        return False
    if re.search(r"(?:^|[\\/_. -])(?:flux\d*|sdxl|moss|images?|h3image|qwen.image)(?:$|[\\/_. -])",name,re.I):
        return False
    pairs = {}
    for k, v in header.items():
        match = PAIR.fullmatch(k)
        if not match:
            if k != "__metadata__" and not k.endswith((".alpha",".bias.diff")):
                return False
            continue
        mod, role = match.groups()
        shape = v.get("shape") if isinstance(v,dict) else None
        if not isinstance(shape,list) or len(shape)!=2 or not all(type(x) is int and x>0 for x in shape):
            return False
        pair = pairs.setdefault(mod, {})
        side = role in DOWN
        if side in pair:
            return False
        pair[side] = shape
    if not pairs or not reference:
        return False
    for mod, pair in pairs.items():
        if len(pair)!=2:
            return False
        down, up = pair[True], pair[False]
        if down[0]!=up[1] or reference.get(key(mod)) != [up[0],down[1]]:
            return False
    return True


def safe_url(value):
    if not isinstance(value,str) or len(value)>800:
        return ""
    try:
        url=urlsplit(value)
        if url.scheme=="https" and url.netloc in {"civitai.com","civitai.red","huggingface.co"}:
            return value
    except ValueError:
        pass
    return ""


def public_details(version):
    """Use public version metadata only. Do not fetch images or infer example prompts."""
    stats = {}
    raw = version.get("stats") or {}
    for name, field in (("likes","thumbsUpCount"),("dislikes","thumbsDownCount"),("downloads","downloadCount")):
        if type(raw.get(field)) is int:
            stats[name] = raw[field]
    for name, field in (("released","publishedAt"), ("updated","updatedAt")):
        date = version.get(field)
        if isinstance(date, str) and re.match(r"^\d{4}-\d{2}-\d{2}", date):
            stats[name] = date[5:10].replace("-", ".")
    for image in version.get("images") or []:
        meta = image.get("meta") if isinstance(image, dict) else None
        prompt = meta.get("prompt") if isinstance(meta, dict) else None
        if isinstance(prompt, str) and prompt.strip():
            return {"stats":stats, "example":prompt.strip()[:3000]}
    return {"stats":stats}


def describe(config, card, path):
    name = card["name"].replace("\\","/").split("/")[-1]
    item = config.get("items",{}).get(name,{})
    if item and path:
        stat = os.stat(path)
        if item.get("stamp") != [stat.st_size,stat.st_mtime_ns]:
            item = {}
    cv = card.get("civitai") or {}
    auto = card["auto"]
    title = item.get("title") or cv.get("model_name") or Path(name).stem.replace("_"," ")
    summary = (card.get("user") or {}).get("summary") or item.get("summary") or (cv.get("description") or "").strip()[:140]
    stats = {k:item[k] for k in ("batch","position","likes","dislikes","rank","downloads","updated","released") if k in item}
    if not stats:
        stats = cv.get("stats") or {}
    return dict(title=title,summary=summary or "H3 영상용 LoRA · 자세히에서 설명을 추가할 수 있습니다.",
                category=item.get("category") or ("가속" if auto.get("turbo") else "기타"),
                url=safe_url(item.get("url")) or safe_url(cv.get("url")),
                example=item.get("example") or cv.get("example") or "",stats=stats,
                profile=item.get("profile",""),modes=item.get("modes") or auto.get("modes") or [],
                words=item.get("words",[]))


def is_video(card):
    auto=card.get("auto",{})
    base=(card.get("civitai") or {}).get("base_model","")
    if base and not re.fullmatch(r"(?:minimax[ _-]?)?h3(?:[ _-]video)?",base,re.I):
        return False
    return auto.get("h3") is True and not re.search(r"(?:head|character|face)[-_ ]?swap",card["name"],re.I)


_LOCK = threading.Lock()


def install(models, config, stream, size, name, reader, reference):
    from safetensors import safe_open
    if not re.fullmatch(r"[\w ()+.-]{1,168}\.safetensors", name, re.I) or name.startswith(".") or Path(name).is_reserved():
        raise ValueError("일반 .safetensors 파일을 선택하세요. 경로나 특수 문자는 사용할 수 없습니다.")
    if not 0 < size <= 1024**3:
        raise ValueError("1GB를 넘는 파일은 PC의 LoRA 폴더에 넣고 다시 읽어 주세요.")
    if not _LOCK.acquire(blocking=False):
        raise ValueError("다른 파일을 확인하고 있습니다. 잠시 뒤 다시 시도하세요.")
    tmp=None
    try:
        base=Path(models)/"loras"
        dest=mount_path(models,config,"H3-Library") or base
        if (dest/name).exists() or (base/name).exists():
            raise ValueError("같은 이름의 파일이 있어 덮어쓰지 않았습니다.")
        if shutil.disk_usage(dest).free < size+1024**3:
            raise ValueError("설치할 디스크의 여유 공간이 부족합니다.")
        with tempfile.NamedTemporaryFile(dir=dest,prefix=".upload-",suffix=".part",delete=False) as f:
            tmp=Path(f.name)
            remaining=size
            while remaining:
                blob=stream.read(min(remaining,1024*1024))
                if not blob:
                    raise ValueError("파일 전송이 중단됐습니다.")
                f.write(blob)
                remaining-=len(blob)
        try:
            with safe_open(str(tmp),framework="numpy") as sf:
                valid=bool(sf.keys()) and inspect_video(reader(tmp), name, reference)
        except Exception:
            valid=False
        if not valid or not is_video({"auto":{"h3":True},"name":name}):
            raise ValueError("H3 영상용 LoRA 구조가 맞지 않거나 파일이 손상됐습니다.")
        os.link(tmp,dest/name)
        return name
    finally:
        try:
            if tmp:tmp.unlink(missing_ok=True)
        finally:
            _LOCK.release()


class Preferences:
    """Favorites and groups shared by every browser that opens this server."""

    def __init__(self, path):
        self.path = Path(path)
        self.lock = threading.Lock()

    def _read(self):
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {"rev": 0, "favorites": [], "groups": []}
        except (OSError, ValueError):
            raise ValueError("LoRA 즐겨찾기를 읽지 못해 기존 파일을 그대로 두었습니다.") from None
        if not isinstance(data, dict) or type(data.get("rev")) is not int:
            raise ValueError("LoRA 즐겨찾기 파일의 형식이 올바르지 않습니다.")
        return data

    def get(self):
        with self.lock:
            return self._read()

    def save(self, body):
        def name(value, limit):
            return isinstance(value, str) and 0 < len(value) <= limit
        def strength(value):
            return type(value) in (int, float) and -10 <= value <= 10
        if not isinstance(body, dict):
            raise ValueError("LoRA 즐겨찾기 형식이 올바르지 않습니다.")
        favorites, groups = body.get("favorites"), body.get("groups")
        if (not isinstance(favorites, list) or len(favorites) > 2000 or not all(name(value, 400) for value in favorites)
                or not isinstance(groups, list) or len(groups) > 200):
            raise ValueError("LoRA 즐겨찾기 형식이 올바르지 않습니다.")
        for group in groups:
            if (not isinstance(group, list) or len(group) != 2 or not name(group[0], 40)
                    or not isinstance(group[1], list) or len(group[1]) > 10
                    or not all(isinstance(item, list) and len(item) == 2 and name(item[0], 400) and strength(item[1])
                               for item in group[1])):
                raise ValueError("LoRA 그룹 형식이 올바르지 않습니다.")
        with self.lock:
            current = self._read()
            if body.get("rev") != current["rev"]:
                return {**current, "conflict": True}
            data = {"rev": current["rev"] + 1, "favorites": favorites, "groups": groups}
            temporary = self.path.with_suffix(".tmp")
            temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            os.replace(temporary, self.path)
            return data
