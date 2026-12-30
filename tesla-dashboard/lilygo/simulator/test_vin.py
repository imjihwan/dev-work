"""Run build preflight without reading, printing or replacing the user's secrets."""
from pathlib import Path
import os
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
    for name in ('components', 'protocol', 'fonts'):
        shutil.copytree(root / name, config / name, ignore=shutil.ignore_patterns('__pycache__', 'secrets.yaml'))
    for file in [root / 'dashboard.yaml', *root.glob('*.h')]:
        shutil.copyfile(file, config / file.name)
    vin = 'TESTABC1234567890'
    (config / 'secrets.yaml').write_text(f'vehicle_vin: "{vin}"\n', encoding='utf-8')
    env = dict(os.environ, TESLA_DASH_BUILD_PATH=str(config / 'build'), PYTHONUTF8='1')
    test = subprocess.run([sys.executable, 'build.py', 'validate'], cwd=config, env=env, capture_output=True)
    assert test.returncode == 0, 'ESPHome did not accept the synthetic VIN'
    assert vin.encode() not in test.stdout + test.stderr
print('VIN validation, example rejection and synthetic VIN redaction passed.')
