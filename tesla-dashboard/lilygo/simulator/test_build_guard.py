"""Run the build entry point against fake artifacts. Never invoke ESPHome or esptool."""
import contextlib
import io
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch

project = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    build = root / 'output'
    factory = build / 'build/firmware.factory.bin'
    receipt = factory.with_name('lilygo-build.json')
    factory.parent.mkdir(parents=True)
    font = root / 'numbers.ttf'
    font.write_bytes(b'font')
    for name in ['build.py', 'dashboard.yaml']:
        shutil.copyfile(project / name, root / name)
    header = root / 'components/mock.h'
    header.parent.mkdir()
    header.write_text('version 1')
    secrets = root / 'secrets.yaml'
    vin = 'TESTABC1234567890'
    secrets.write_text(f'vehicle_vin: "{vin}"')
    writes = []

    def fake_tool(cmd, check):
        assert check and cmd[:2] == [sys.executable, '-m']
        if cmd[2] == 'esphome':
            factory.write_bytes(b'test-image')
        else:
            assert cmd[2] == 'esptool' and cmd[-1] == str(factory)
            writes.append(cmd)

    def invoke(action, valid=True, tool=fake_tool):
        before = Path.cwd()
        capture = io.StringIO()
        try:
            with patch.dict(os.environ, TESLA_DASH_BUILD_PATH=str(build), TESLA_DASH_DIGIT_FONT=str(font)), \
                    patch.object(sys, 'argv', ['build.py', action, '--port', 'MOCK']), \
                    patch.object(subprocess, 'run', side_effect=tool) as called, \
                    contextlib.redirect_stderr(capture):
                try:
                    runpy.run_path(str(root / 'build.py'))
                except SystemExit as error:
                    assert not valid and error.code == 2 and not called.call_count
                else:
                    assert valid and called.call_count == 1
        finally:
            os.chdir(before)
        assert vin not in capture.getvalue()

    factory.write_bytes(b'old')
    invoke('flash', False)
    invoke('compile')
    assert vin not in receipt.read_text()
    invoke('flash')
    for path in [font, header, root / 'dashboard.yaml', secrets, factory, receipt]:
        data = path.read_bytes()
        path.write_bytes(b'vehicle_vin: "TESTABC1234567891"' if path == secrets else data + b'x')
        invoke('flash', False)
        path.write_bytes(data)
    try:
        invoke('compile', tool=subprocess.CalledProcessError(1, ['stub']))
    except subprocess.CalledProcessError:
        pass
    assert not receipt.exists() and factory.exists()
    invoke('flash', False)
    invoke('compile')
    font.unlink()
    invoke('compile', False)
    assert not receipt.exists()
    invoke('flash', False)
    assert len(writes) == 1
print('Build guard: matching artifact accepted, stale config/VIN/font/source/image, corrupt receipt and failed compile rejected.')
