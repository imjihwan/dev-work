"""Run build preflight without reading, printing or replacing the user's secrets."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    config = Path(tmp)
    shutil.copyfile(root / 'build.py', config / 'build.py')
    for value in ('SHORT123', 'ABCDEFGHI12345678', 'ABCDEFGHO12345678',
                  'ABCDEFGHQ12345678', 'abcde123456789012', 'A' * 18, '0' * 17):
        (config / 'secrets.yaml').write_text(f'vehicle_vin: "{value}"\n', encoding='utf-8')
        test = subprocess.run([sys.executable, 'build.py', 'compile'], cwd=config, capture_output=True)
        assert test.returncode == 2 and b'VIN' in test.stderr
        assert value.encode() not in test.stderr + test.stdout
print('Malformed VIN and example build rejected without echoing the value.')
