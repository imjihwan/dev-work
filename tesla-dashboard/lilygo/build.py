"""Windows build helper: resolve local component paths without publishing private config."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys

import yaml

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('action', choices=['validate', 'generate', 'compile', 'flash'])
parser.add_argument('--port')
args = parser.parse_args()
os.chdir(root)
build = Path(os.environ.get('TESLA_DASH_BUILD_PATH', 'C:/cyldash')).resolve()
digits = Path(os.environ.get('TESLA_DASH_DIGIT_FONT', 'C:/Windows/Fonts/bahnschrift.ttf')).resolve()
if os.name == 'nt':
    os.environ.setdefault('ESPHOME_ESP_IDF_PREFIX', 'C:/eidf')
firmware = build / 'build/firmware.factory.bin'
receipt = build / 'build/lilygo-build.json'
secrets = root / 'secrets.yaml'


def fingerprint():
    # Local stale-build check, not firmware authentication. Hash only build
    # inputs. Never store the VIN, local paths, or individual file digests.
    digest = hashlib.sha256()
    inputs = [root / 'build.py', root / 'dashboard.yaml', secrets, digits, *root.glob('*.h')]
    for directory in ('components', 'fonts', 'protocol'):
        inputs.extend(path for path in (root / directory).rglob('*')
                      if path.is_file() and '__pycache__' not in path.parts and path.suffix != '.pyc')
    for path in sorted(inputs):
        digest.update(str(path).encode('utf-8') + b'\0')
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def record(inputs):
    if not firmware.is_file() or not firmware.stat().st_size:
        parser.error('Factory firmware missing. Run build.py compile first.')
    return {'inputs': inputs, 'factory': hashlib.sha256(firmware.read_bytes()).hexdigest()}


if args.action == 'flash' and not args.port:
    parser.error('Specify the board serial port with --port COMx.')
if not secrets.is_file():
    parser.error('Copy secrets.example.yaml to secrets.yaml and set your own VIN first.')
try:
    config_values = yaml.safe_load(secrets.read_text(encoding='utf-8'))
except (yaml.YAMLError, UnicodeError):
    parser.error('Invalid secrets.yaml. Check its YAML syntax and UTF-8 encoding.')
vin = config_values.get('vehicle_vin') if isinstance(config_values, dict) else None
if not isinstance(vin, str) or not re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}', vin):
    parser.error('Use a quoted 17-character VIN with uppercase letters and digits, excluding I, O and Q.')
if args.action in ('compile', 'flash') and vin == '0' * 17:
    parser.error('Replace the example VIN in secrets.yaml with your own VIN before compiling.')
if args.action == 'flash':
    try:
        previous = json.loads(receipt.read_text(encoding='utf-8'))
        current = record(fingerprint())
    except (OSError, ValueError):
        parser.error('Missing build record or inputs. Run build.py compile first.')
    if previous != current:
        parser.error('Firmware or local inputs changed. Run build.py compile again.')
    subprocess.run([sys.executable, '-m', 'esptool', '--chip', 'esp32s3', '--port', args.port,
                    '--no-stub', 'write-flash', '--compress', '--flash-size', '16MB', '0x0', str(firmware)], check=True)
else:
    if args.action == 'compile':
        receipt.unlink(missing_ok=True)
        if not digits.is_file():
            parser.error('Numeric font missing. Set TESLA_DASH_DIGIT_FONT to a local font file.')
        inputs = fingerprint()
    source = (root / 'dashboard.yaml').read_text(encoding='utf-8')
    if source.count('build_path: C:/cyldash') != 1 or source.count('file: C:/Windows/Fonts/bahnschrift.ttf') != 3:
        parser.error('Check the build path and all three numeric font paths in dashboard.yaml.')
    source = source.replace('build_path: C:/cyldash', 'build_path: ' + json.dumps(build.as_posix()))
    source = source.replace('file: C:/Windows/Fonts/bahnschrift.ttf', 'file: ' + json.dumps(digits.as_posix()))
    old = 'path: ./protocol/tesla-ble'
    if source.count(old) != 1:
        parser.error('Expected one local protocol component path in dashboard.yaml.')
    source = source.replace(old, 'path: ' + json.dumps((root / 'protocol/tesla-ble').as_posix()))
    config = root / 'dashboard.local.yaml'
    config.write_text(source, encoding='utf-8')
    command = 'config' if args.action == 'validate' else 'compile'
    options = ['--only-generate'] if args.action == 'generate' else []
    subprocess.run([sys.executable, '-m', 'esphome', command, *options, str(config)], check=True)
    if args.action == 'compile':
        if inputs != fingerprint() or config.read_text(encoding='utf-8') != source:
            parser.error('Sources changed during the build. Run build.py compile again.')
        temp = receipt.with_suffix('.tmp')
        temp.write_text(json.dumps(record(inputs)), encoding='utf-8')
        temp.replace(receipt)
