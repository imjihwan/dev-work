"""Finds single frames in which something flashes. Usage: python art/glitch.py FRAMES [NAMES]

A frame is suspect when a patch differs from both neighbours while the neighbours agree.
"""
import sys, pathlib, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
def check(d):
    a = subprocess.run(['ffmpeg', '-v', 'error', '-start_number', '0', '-i', str(d / '%04d.png'), '-vf', 'scale=100:88:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True).stdout
    f = np.frombuffer(a, np.uint8).reshape(-1, 88, 100).astype(np.int16); bad = []
    for i in range(1, len(f) - 1):
        p, c, n = f[i - 1], f[i], f[i + 1]; m = (abs(p - n) < 12) & (np.minimum(abs(c - p), abs(c - n)) > 35)
        if m.sum() >= 12: bad.append(i)
    return d.name, len(f), bad
if __name__ == '__main__':
    root = pathlib.Path(sys.argv[1]); ds = [root / n for n in sys.argv[2:]] or sorted(p for p in root.iterdir() if p.is_dir())
    with ThreadPoolExecutor(6) as ex:
        for n, k, bad in ex.map(check, ds): print(n, k, 'frames', 'FLASH ' + ' '.join(map(str, bad)) if bad else 'ok')
