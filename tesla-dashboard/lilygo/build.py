"""Windows build helper: resolve local component paths without publishing private config."""
from pathlib import Path
import argparse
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
if args.action == 'flash':
    if not args.port:
        parser.error('Specify the board serial port with --port COMx.')
    firmware = build / 'build/firmware.factory.bin'
    if not firmware.is_file():
        parser.error('Run build.py compile first. Firmware not found.')
    subprocess.run([sys.executable, '-m', 'esptool', '--chip', 'esp32s3', '--port', args.port,
                    '--no-stub', 'write-flash', '--compress', '--flash-size', '16MB', '0x0', str(firmware)], check=True)
else:
    secrets = root / 'secrets.yaml'
    if not secrets.is_file():
        parser.error('Copy secrets.example.yaml to secrets.yaml and set your own VIN first.')
    try:
        config_values = yaml.safe_load(secrets.read_text(encoding='utf-8'))
    except (yaml.YAMLError, UnicodeError):
        parser.error('Invalid secrets.yaml. Check its YAML syntax and UTF-8 encoding.')
    vin = config_values.get('vehicle_vin') if isinstance(config_values, dict) else None
    if not isinstance(vin, str) or not re.fullmatch(r'[A-HJ-NPR-Z0-9]{17}', vin):
        parser.error('Use a quoted 17-character VIN with uppercase letters and digits, excluding I, O and Q.')
    if args.action == 'compile' and vin == '0' * 17:
        parser.error('Replace the example VIN in secrets.yaml with your own VIN before compiling.')
    source = (root / 'dashboard.yaml').read_text(encoding='utf-8')
    if source.count('build_path: C:/cyldash') != 1 or source.count('file: C:/Windows/Fonts/bahnschrift.ttf') != 2:
        parser.error('Check the build path and both numeric font paths in dashboard.yaml.')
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
