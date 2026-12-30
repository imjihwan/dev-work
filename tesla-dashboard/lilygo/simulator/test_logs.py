from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from drive_log import analyze, summary

state = 'Health: linked=1 pending=0 requests=10 responses=8 speed_age_ms='
health = 'Drive health: max_gap_ms=2100 request_ms=120-510 missing_speed='
s = analyze([
    'ignored personal text',
    '[I] Dashboard scheduler: 100 ticks in 11000 ms; min=95 max=151',
    state + '4294967295',
    health + '15 P=2 D=8 invalid_speed=3',
    state + '2000',
    health + '19 P=4 D=9 invalid_speed=4',
    state.replace('requests=10', 'requests=2') + '1',
    health + '1 P=0 D=1 invalid_speed=0',
    'Drive timing: probe_drives=4 latency_bins=6/3/2/1 vehicle_ms=400-700 steps=9 repeated=3 fractional=5',
    'Dashboard frames: full=19/100 max_render_ms=23',
    health + '999 P=',
])
assert (s['late'], s['missing'], s['expired'], s['health'], s['rx_long']) == (1, 1, 1, 3, 3)
assert (s['absent'], s['park'], s['drive'], s['invalid'], s['pairs']) == (4, 2, 1, 1, 1)
assert (s['fast'], s['long'], s['repeat'], s['fraction'], s['render']) == (6, 1, 3, 5, 23)
assert (s['steps'], s['step_min'], s['step_max']) == (9, 400, 700)
assert 'personal' not in '\n'.join(summary(s)) and not analyze(['unrelated'])
print('Drive log: samples, elapsed counters, restarts, incomplete lines and summary scope passed.')
