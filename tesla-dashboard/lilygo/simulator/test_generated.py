from pathlib import Path
import os
import re
build = Path(os.environ.get("TESLA_DASH_BUILD_PATH", "C:/cyldash"))
main = (build / "src/main.cpp").read_text(encoding="utf-8")
intervals=re.findall(r'car->set_update_interval\((\d+)\)',main)
assert intervals == ['100'], f'Unexpected generated scheduler intervals: {intervals}'
print('Generated firmware scheduler regression: exactly one 100 ms initialization, no later override.')

assert 'screen->set_update_interval(100);' in main
assert 'screen->set_auto_clear(false);' in main
assert 'false, 1, 8>' in main
assert 'profile-off' not in main and 'profile-settings' not in main
print('Display scheduler/cache configuration: 100 ms, full frame buffer, no auto-clear, no temporary profiling actions.')
