"""Run firmware host checks in a disposable tree, without reading local credentials."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
build = Path(os.environ.get("TESLA_DASH_BUILD_PATH", "C:/cyldash"))
nanopb = Path(os.environ.get("NANOPB_DIR", build / "build/_deps/nanopb-src")).resolve()
if not (nanopb / "pb.h").is_file():
    sys.exit("Set NANOPB_DIR to nanopb 0.4.9.1 sources containing pb.h.")
with tempfile.TemporaryDirectory(prefix="lilygo-") as temp:
    base = Path(temp)
    board = base / "lilygo"
    tests = board / "simulator"
    tests.mkdir(parents=True)
    for name in ("components", "fonts", "protocol", "simulator/esphome"):
        shutil.copytree(root / name, board / name,
                        ignore=shutil.ignore_patterns("__pycache__", "secrets.yaml", "dashboard.local.yaml"))
    for name in ("build.py", "drive_log.py", "dashboard.yaml"):
        shutil.copyfile(root / name, board / name)
    for src in root.glob("*.h"):
        shutil.copyfile(src, board / src.name)
    for src in (root / "simulator").iterdir():
        if src.suffix in (".cpp", ".h", ".py") and src.name != "fonts.generated.h":
            shutil.copyfile(src, tests / src.name)
    vector = Path("naver-companion/app/src/test/resources/nav-v3.txt")
    (base / vector.parent).mkdir(parents=True)
    shutil.copyfile(root.parent / vector, base / vector)
    shutil.copyfile(root / "secrets.example.yaml", board / "secrets.yaml")
    env = dict(os.environ, TESLA_DASH_BUILD_PATH=str(base / "generated"),
               NANOPB_DIR=str(nanopb), PYTHONUTF8="1")
    checks = sorted(tests.glob("test_*.py"))
    for args in [("build.py", "generate"), *((str(p),) for p in checks), ("simulator/run.py",)]:
        print(f"Running {Path(args[0]).name}", flush=True)
        subprocess.run([sys.executable, *args], cwd=board, env=env, check=True)
    print(f"Passed {len(checks)} scripts and simulator with example configuration.")
