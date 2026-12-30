"""Read a local ESPHome log, emitting aggregate timing fields only."""
import argparse
from collections import Counter
import re
import sys


FIELDS = {
    'scheduler': r'Dashboard scheduler: 100 ticks in \d+ ms; min=\d+ max=(\d+)',
    'state': r'Health: linked=([01]) pending=\d+ requests=(\d+) responses=\d+ speed_age_ms=(\d+)',
    'health': r'Drive health: max_gap_ms=(\d+) request_ms=(\d+)-(\d+) missing_speed=(\d+) P=(\d+) D=(\d+) invalid_speed=(\d+)',
    'timing': r'Drive timing: probe_drives=(\d+) latency_bins=(\d+)/(\d+)/(\d+)/(\d+) vehicle_ms=(\d+)-(\d+) steps=(\d+) repeated=(\d+) fractional=(\d+)',
    'frames': r'Dashboard frames: full=(\d+)/100 max_render_ms=(\d+)',
}
PATTERNS = {k: re.compile(v.replace(r'\d+', r'[0-9]{1,10}') + r'(?![0-9])') for k, v in FIELDS.items()}


def analyze(lines):
    stats = Counter()
    prev = prev_requests = None
    for line in lines:
        for key, pattern in PATTERNS.items():
            match = pattern.search(line)
            if not match:
                continue
            values = tuple(map(int, match.groups()))
            stats[key] += 1
            if key == 'scheduler':
                stats['tick_max'] = max(stats['tick_max'], values[0])
                stats['late'] += values[0] > 140
            elif key == 'state':
                linked, requests, age = values
                if prev_requests is not None and requests < prev_requests:
                    prev = None
                prev_requests = requests
                stats['offline'] += not linked
                stats['missing'] += linked and age == 4294967295
                stats['expired'] += linked and 2000 <= age < 4294967295
            elif key == 'health':
                gap, low, high, *counters = values
                stats['rx_max'] = max(stats['rx_max'], gap)
                stats['rx_long'] += gap >= 2000
                stats['request_max'] = max(stats['request_max'], high)
                if high:
                    stats['request_min'] = min(stats.get('request_min', low), low)
                # The first row is a baseline. Do not attribute earlier trips to the log.
                if prev is not None and all(a >= b for a, b in zip(counters, prev)):
                    for name, a, b in zip(['absent', 'park', 'drive', 'invalid'], counters, prev):
                        stats[name] += a - b
                    stats['pairs'] += 1
                prev = counters
            elif key == 'timing':
                for name, value in zip(['probes', 'fast', 'mid', 'slow', 'long'], values):
                    stats[name] += value
                if values[7]:
                    stats['step_min'] = min(stats.get('step_min', values[5]), values[5])
                    stats['step_max'] = max(stats['step_max'], values[6])
                    stats['steps'] += values[7]
                stats['repeat'] += values[8]
                stats['fraction'] += values[9]
            elif key == 'frames':
                stats['full'] += values[0]
                stats['render'] = max(stats['render'], values[1])
            break
    return stats


def summary(s):
    if s['scheduler']:
        yield f"스케줄러 최대 {s['tick_max']}ms, 140ms 초과 구간 {s['late']}/{s['scheduler']}"
    if s['state']:
        yield (f"상태 표본 {s['state']}개 중 미연결 {s['offline']}, 연결 중 유효 시각 없음 {s['missing']}, "
               f"속도 만료 {s['expired']}")
    if s['health']:
        yield (f"응답 공백 최대 {s['rx_max']}ms, 2초 이상 공백이 있는 구간 {s['rx_long']}/{s['health']}, "
               f"요청 소요 {s['request_min']}~{s['request_max']}ms")
        if s['pairs']:
            yield (f"누계 차이 {s['pairs']}구간에서 속도 누락 {s['absent']}건 "
                   f"(P {s['park']}, D {s['drive']}), 비정상 {s['invalid']}건")
    if s['timing']:
        yield (f"추가 확인으로 시작한 주행 요청 {s['probes']}건, "
               f"응답 구간별 건수(<300/300~499/500~799/≥800ms) {s['fast']}/{s['mid']}/{s['slow']}/{s['long']}")
        if s['steps']:
            yield f"차량 시각 증가 {s['steps']}건, 간격 {s['step_min']}~{s['step_max']}ms"
        yield f"차량 시각 반복 {s['repeat']}건, 밀리초 단위 소수부 관측 {s['fraction']}건"
    if s['frames']:
        yield f"전체 그리기 {s['full']}/{100*s['frames']}, 화면 그리기 최대 {s['render']}ms"


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', help='Local log path, or - for stdin')
    args = parser.parse_args()
    if args.log == '-':
        counts = analyze(sys.stdin)
    else:
        with open(args.log, encoding='utf-8', errors='replace') as source:
            counts = analyze(source)
    if not counts:
        parser.error('No complete dashboard timing records found.')
    print(*summary(counts), sep='\n')
