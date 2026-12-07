"""Install the pinned H3 Relay nodes and optional body and head swap weights."""

import argparse
from pathlib import Path
import shutil
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[1]
REPO = "https://github.com/akatz-ai/h3-relay.git"
REVISION = "160187b67370312146795c2e383a98ec0570a074"
MODELS = ("base_ref2va_int8", "text_encoder_nvfp4", "audio_vae_fp32", "character_swap_v15",
          "character_swap_turbo", "character_swap_sam31", "character_swap_video_vae",
          "character_swap_head_v1", "character_swap_head_turbo")


def install(comfy, *, nodes_only=False):
    comfy = comfy.resolve()
    python = comfy / ".venv" / "Scripts" / "python.exe"
    if not (comfy / "main.py").is_file() or not python.is_file():
        raise SystemExit("ComfyUI가 설치된 폴더를 --comfy에 지정해 주세요.")
    uv = shutil.which("uv")
    pip = [uv, "pip", "install", "--python", str(python)] if uv else [str(python), "-m", "pip", "install"]
    target = comfy / "custom_nodes" / "h3-relay"
    if target.exists():
        subprocess.run([*pip, "-r", str(target / "requirements.txt")], check=True)
    else:
        with tempfile.TemporaryDirectory(prefix="h3-relay-", dir=comfy) as directory:
            checkout = Path(directory) / "h3-relay"
            subprocess.run(["git", "clone", "--quiet", REPO, str(checkout)], check=True)
            subprocess.run(["git", "-C", str(checkout), "checkout", "--quiet", "--detach", REVISION], check=True)
            subprocess.run([*pip, "-r", str(checkout / "requirements.txt")], check=True)
            target.parent.mkdir(exist_ok=True)
            checkout.rename(target)
    if not nodes_only:
        subprocess.run([str(python), str(ROOT / "scripts" / "get_models.py"), "--comfy", str(comfy),
                        "--only", *MODELS], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--comfy", required=True, type=Path)
    parser.add_argument("--nodes-only", action="store_true")
    args = parser.parse_args()
    install(args.comfy, nodes_only=args.nodes_only)
