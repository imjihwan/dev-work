from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    exe = Path(tmp) / "polling.exe"
    subprocess.run([sys.executable, "-m", "ziglang", "c++", "-std=c++17",
                    "-I" + str(root / "components/tesla_ble_vehicle"),
                    str(Path(__file__).with_suffix(".cpp")), "-o", str(exe)], check=True)
    subprocess.run([str(exe)], check=True)
