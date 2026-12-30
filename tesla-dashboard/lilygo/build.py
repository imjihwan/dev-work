"""Windows build helper: resolve local component paths without publishing private config."""
from pathlib import Path
import argparse
import json
import os
import re
import subprocess
import sys

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('action', choices=['validate', 'compile', 'flash'])
parser.add_argument('--port')
args = parser.parse_args()
os.chdir(root)
if os.name == 'nt':
    os.environ.setdefault('ESPHOME_ESP_IDF_PREFIX', 'C:/eidf')
if args.action == 'flash':
    if not args.port:
        parser.error('Specify the board serial port with --port COMx.')
    firmware = Path('C:/cyldash/build/firmware.factory.bin')
    if not firmware.is_file():
        parser.error('Run build.py compile first. Firmware not found.')
    subprocess.run([sys.executable, '-m', 'esptool', '--chip', 'esp32s3', '--port', args.port,
                    '--no-stub', 'write-flash', '--compress', '--flash-size', '16MB', '0x0', str(firmware)], check=True)
else:
    secrets = root / 'secrets.yaml'
    if not secrets.is_file():
        parser.error('Copy secrets.example.yaml to secrets.yaml and set your own VIN first.')
    if args.action == 'compile' and re.search(r'\b0{17}\b', secrets.read_text(encoding='utf-8')):
        parser.error('Replace the example VIN in secrets.yaml with your own VIN before compiling.')
    source = (root / 'dashboard.yaml').read_text(encoding='utf-8')
    old = 'path: ./protocol/tesla-ble'
    if source.count(old) != 1:
        parser.error('Expected one local protocol component path in dashboard.yaml.')
    source = source.replace(old, 'path: ' + json.dumps((root / 'protocol/tesla-ble').as_posix()))
    config = root / 'dashboard.local.yaml'
    config.write_text(source, encoding='utf-8')
    command = 'config' if args.action == 'validate' else 'compile'
    subprocess.run([sys.executable, '-m', 'esphome', command, str(config)], check=True)
