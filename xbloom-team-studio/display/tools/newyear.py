"""Render the New Year standby art: first sunrise over snowy mountains + the existing cup.

pip install numpy opencv-python-headless
python tools/newyear.py            (from display/)
"""
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "front/assets"
rng = np.random.default_rng(2027)
W, H = 2000, 1600
SUN = (1400, 372)  # keep in step with SUN in front/winter.js


def fbm(u, v, octaves, seed, ridge=False, gain=.5):
    """Smooth value noise sampled at arbitrary coordinates."""
    table = np.random.default_rng(seed).random((256, 256), np.float32)
    total, amp, norm = np.zeros(np.broadcast(u, v).shape, np.float32), 1., 0.
    for _ in range(octaves):
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        a, b = a * a * a * (a * (6 * a - 15) + 10), b * b * b * (b * (6 * b - 15) + 10)
        t = lambda y, x: table[y & 255, x & 255]
        n = (t(j, i) * (1 - a) + t(j, i + 1) * a) * (1 - b) + (t(j + 1, i) * (1 - a) + t(j + 1, i + 1) * a) * b
        if ridge:
            n = (1 - np.abs(2 * n - 1)) ** 2
        total += amp * n
        norm += amp
        amp *= gain
        u, v = u * 1.62 + v * 1.18 + 17.3, v * 1.62 - u * 1.18 + 9.1
    return (total / norm).astype(np.float32)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b, np.float32) - a) * t[..., None]


def hexc(s):
    return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def sky():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    stops = [(-1, "0c1733"), (150, "1b2a52"), (290, "4b4a78"), (390, "a4657a"), (470, "ee9a68"), (560, "ffc98c"), (H, "ffc98c")]
    ys = [s[0] for s in stops]
    cols = np.array([hexc(s[1]) for s in stops])
    away = np.abs(x - SUN[0]) / W
    yy = y - 150 * smooth(away, .05, .75)  # cooler away from the sun
    img = np.stack([np.interp(yy, ys, cols[:, c]) for c in range(3)], -1).astype(np.float32)
    d = np.hypot((x - SUN[0]) * .72, y - SUN[1])
    # thin, wind-stretched cloud banks, lit from below
    warp = fbm(x / 420, y / 150, 4, 5) * 1.6
    c = fbm(x / 520 + warp, y / 62 + warp * .8, 6, 11)
    c = smooth(c, .5, .76) * smooth(y, 20, 170)
    lit = mix(np.broadcast_to(hexc("3a3b66"), img.shape), hexc("ff9d6e"), np.exp(-d / 430) * .95)
    lit = mix(lit, hexc("ffe0ae"), np.exp(-d / 130))
    img = mix(img, lit, c * .72)
    img += hexc("ff9a4e") * (np.exp(-d / 270) * .34)[..., None]
    img += hexc("ffdca0") * (np.exp(-d / 85) * .6)[..., None]
    disc = np.hypot(x - SUN[0], y - SUN[1])
    return mix(img, hexc("fff6dc"), 1 - smooth(disc, 45, 52))


def mountains(img):
    """March a snow-covered height field front to back, one screen column at a time."""
    steps = np.geomspace(1.6, 60, 1500).astype(np.float32)
    ang = (np.arange(W, dtype=np.float32) - W / 2) / 1500
    z = steps[:, None]
    X, Z = ang[None] * z + 31.4, np.repeat(z, W, 1) + 7.7

    def height(a, b):
        big = fbm(a / 7.5, b / 7.5, 8, 23, True, .37)
        soft = fbm(a / 13 + 4, b / 13, 3, 31)
        far = np.clip((b - 9) / 30, 0, 1)
        return (big * (1.1 + 6.4 * far) + soft * 1.5) * (.55 + .45 * far)

    h, e = height(X, Z), .02 + z * .0012
    nx, nz = (height(X + e, Z) - h) / e, (height(X, Z + e) - h) / e
    n = 1 / np.sqrt(1 + nx * nx + nz * nz)
    light = np.array([.72, .34, .6]); light /= np.linalg.norm(light)
    direct = np.clip((-nx * light[0] + light[1] - nz * light[2]) * n, 0, 1)
    cam, horizon = 5.1, 500
    row = horizon - (h - cam) / z * 1500
    top = np.minimum.accumulate(row, 0)
    snow = smooth(n + .3 * fbm(X * 3, Z * 3, 4, 41), .5, .78)
    base = mix(np.broadcast_to(hexc("1c2740"), h.shape + (3,)), hexc("6f8cbd"), snow)
    shade = base * (.42 + .5 * n)[..., None] + (hexc("ffab7a") * (.2 + .8 * snow)[..., None]) * (direct ** 1.2 * .95)[..., None]
    fog = 1 - np.exp(-np.clip(z - 5, 0, None) / 34)
    near = np.exp(-np.abs(ang - (SUN[0] - W / 2) / 1500) * 2.6)
    haze = mix(np.broadcast_to(hexc("56628f"), h.shape + (3,)), hexc("f2a27c"), np.broadcast_to(near[None], h.shape))
    shade = shade + (haze - shade) * np.broadcast_to(fog, h.shape)[..., None]
    out, rows = img.copy(), np.arange(H)
    for x in range(W):
        # first step whose skyline covers this row
        k = np.searchsorted(-top[:, x], -rows.astype(np.float32), "left")
        hit = k < len(steps)
        out[hit, x] = shade[k[hit], x]
    return out


def background():
    img = mountains(sky())
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    # A sea of cloud fills the valley: a calm, darker field behind the lettering and cup.
    for k, (base, tall, near, far) in enumerate([(610, 60, "7f86b4", "e3a08f"), (700, 80, "56669a", "a98a9f"),
                                                 (810, 100, "374a7c", "6d6c93"), (950, 130, "22355f", "40507e"),
                                                 (1130, 160, "152547", "2a3b66")]):
        s = 1 + .45 * k
        warp = fbm(x / 300 / s, y / 160 / s, 4, 60 + k)
        crest = base + tall * (1 - 2 * fbm(x / 330 / s + 3 * k, np.full_like(x, k * 5.), 5, 70 + k))
        puff = fbm(x / 230 / s + warp, y / 90 / s + warp, 5, 80 + k)
        cover = smooth(y - crest + 70 * s * (puff - .5), -34 * s, 52 * s)
        glow = np.exp(-np.abs(x - SUN[0]) / 620) * np.exp(-np.clip(y - crest, 0, None) / (90 * s))
        col = mix(np.broadcast_to(hexc(near), img.shape), hexc(far), np.clip(glow + (puff - .5) * .9, 0, 1))
        img = mix(img, col * (.78 + .44 * puff)[..., None], cover * .96)
    img = mix(img, hexc("0e1a30"), smooth(y, 700, 1400) * .6)
    d = np.hypot(x - SUN[0], y - SUN[1])
    img += hexc("ff9f57") * (np.exp(-d / 210) * .3)[..., None]
    img = cv2.GaussianBlur(np.clip(img, 0, 1), (0, 0), 1.7)
    img += rng.normal(0, .007, (H, W, 1))  # hides banding
    return np.clip(img, 0, 1)


def foreground():
    src = cv2.imread(str(ASSETS / "december.png"))
    h, w = src.shape[:2]
    # Seed a cut-out for cup, handle and saucer
    sure, maybe = np.zeros((h, w), np.uint8), np.zeros((h, w), np.uint8)
    body = np.array([[279, 330], [613, 330], [606, 430], [575, 520], [520, 590], [440, 604], [370, 588], [322, 520], [292, 430]])
    handle = np.array([[290, 362], [232, 357], [198, 385], [195, 430], [215, 475], [262, 505], [312, 518]])
    for m, g in ((maybe, 9), (sure, -9)):
        cv2.ellipse(m, (446, 327), (168 + g, 59 + g), 0, 0, 360, 1, -1)
        cv2.ellipse(m, (445, 546), (252 + g, 98 + g), 3, 0, 360, 1, -1)
        cv2.fillPoly(m, [body], 1)
        cv2.polylines(m, [handle], False, 1, 44 if g > 0 else 12)
    maybe = cv2.dilate(maybe, np.ones((9, 9)))
    mask = np.where(sure, cv2.GC_FGD, np.where(maybe, cv2.GC_PR_FGD, cv2.GC_BGD)).astype(np.uint8)
    cv2.grabCut(src, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    cup = ((mask == 1) | (mask == 3)).astype(np.uint8)
    cup = cv2.morphologyEx(cup, cv2.MORPH_OPEN, np.ones((5, 5)))
    _, lab, stat, _ = cv2.connectedComponentsWithStats(cup)
    cup = (lab == 1 + np.argmax(stat[1:, 4])).astype(np.float32)
    cup = np.clip(cv2.GaussianBlur(cup, (0, 0), 2.2) * 2.6 - 1.6, 0, 1)

    # Continue the visible sill under the space formerly hidden by the blanket.
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    slope, edge = .0954, lambda q: 515 + .0954 * (q - 700)
    sx = np.where(x < 716, 1432 - x, x)
    depth = y - edge(x)
    room = h - 3 - edge(sx)
    span = room - 62  # fold only the flat board, never the moulded edge
    f = np.mod(depth - 62, 2 * span)
    f = np.where(depth < 62, depth, 62 + np.where(f > span, 2 * span - f, f))
    wood = cv2.remap(src, sx, np.where(depth < 0, y + slope * (sx - x), edge(sx) + f).astype(np.float32), cv2.INTER_CUBIC).astype(np.float32)
    table = smooth(depth, -1.5, 1.5)
    # contact shadow + first light coming from the right
    s = ((x - 430) / 300) ** 2 + ((y - 585) / 88) ** 2
    wood *= (1 - .72 * np.exp(-s ** 2 * .8))[..., None]
    wood *= (np.array([.86, .98, 1.12]) * (1 + .32 * smooth(x, 700, 1900) * np.exp(-np.clip(depth, 0, None) / 60))[..., None])
    rgb = wood * (1 - cup[..., None]) + src * cup[..., None]
    alpha = np.maximum(table, cup)
    return np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)


if __name__ == "__main__":
    bg = (background()[..., ::-1] * 255).astype(np.uint8)
    cv2.imwrite(str(ASSETS / "sunrise.webp"), bg, [cv2.IMWRITE_WEBP_QUALITY, 90])
    cv2.imwrite(str(ASSETS / "cup.webp"), foreground(), [cv2.IMWRITE_WEBP_QUALITY, 92])
