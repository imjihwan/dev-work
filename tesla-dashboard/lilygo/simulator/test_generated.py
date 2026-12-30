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
assert 'MipiSpiBuffer<uint16_t, mipi_spi::PIXEL_MODE_16' in main
assert 'profile-off' not in main and 'profile-settings' not in main
print('Display scheduler/cache configuration: 100 ms, full frame buffer, no auto-clear, no temporary profiling actions.')

# BLE units are 0.625 ms. ESPHome owns start/stop across all client states.
for setter in ('scan_interval(512)', 'scan_window(256)', 'connection_scan_window(32)', 'scan_continuous(true)'):
    assert f'car_scanner->set_{setter};' in main, setter
assert not re.search(r'car_scanner->(?:start|stop)_scan\(', main)
print('Continuous discovery: 160/320 ms, 20/320 ms with a client connection.')
