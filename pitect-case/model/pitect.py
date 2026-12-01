"""PI-TECT 삼각대용 통합 케이스: 파라메트릭 모델 (파이썬 판, 단위 mm)

model/pitect.js와 같은 형상을 만든다. 실측값을 바꾸면 두 모델의 STL 8개가 다시 계산된다.
  좌표: x = 길이(중심 0, -x 쪽이 라파이 USB/랜), y = 폭(중심 0, +y = 뒤, 전원/HDMI 쪽), z = 높이(케이스 바깥 바닥 0)
  모델 1 = 원본 충실형: 원본 도면 구조에 꼭 필요한 수정만 반영. 뚜껑 M3 4개, 라파이 M2.5 4개
  모델 2 = 개선형: 구매 부품 규격은 그대로 두고 출력물을 개선. 뚜껑은 네 귀의 갈라진 칼라 스냅(눌러 끼움, 나사 선택)

필요한 패키지: manifold3d, numpy
  pip install manifold3d==3.5.5 numpy
명령줄에서 쓰기:
  python3 pitect.py                    # 기본값으로 검사만 실행
  python3 pitect.py --out models       # STL을 models 폴더에 저장
  python3 pitect.py usbOver=2.5 --out models
"""
import math
import os
import struct
import sys
from types import SimpleNamespace

import numpy as np
from manifold3d import CrossSection, Manifold, OpType

DEFAULTS = dict(
    # ---- 실측값 ----
    camL=105.6, camD=63.3, camH=55.3,   # 웹캠 (클립 접은 상태)
    bbL=165, bbW=56.4, bbH=10,          # 풀사이즈 빵판
    piEnvW=58.7, piTop=19,              # 라파이 폭(포트 돌출 포함), PCB 밑면부터 최고 높이
    usbOver=3.0,                        # USB 포트 끝면 → PCB 끝 거리. 실측 필요 (포트 끝면~가까운 구멍 중심 거리 - 23.5)
    nutAF=11.1, nutT=5.6,               # 1/4"-20 육각 너트 대변, 두께
    # ---- 설계값 ----
    wall=2.4, floor=2.4, standoff=5,
    piGap=1.0,                          # USB 포트 끝면과 왼쪽 안벽 사이
    piClear=8,                          # 라파이 최고점과 선반 밑면 사이 (모델 2)
    piClearOrig=3,                      # 같은 값의 원본 도면 수치 (모델 1)
    shelfT=2.4,
    jumper=20.2,                        # 빵판 윗면과 뚜껑 밑면 사이 (듀폰 점퍼 기준 20)
    camFit=0.8,                         # 웹캠 받침 여유 (전체)
    nutFloor=1.2,                       # 너트 아래 남기는 살. 삼각대 나사(돌출 4.5~5.5)가 3 mm 넘게 물리도록 얇게
    nutX=28,                            # 너트 보스 x 위치. SD 카드를 빼는 길(약 16 mm)을 비워 둠
    ledX=-55, ledXOrig=-50, ledHole=6.4,  # LED 구멍 위치 (모델 2 / 모델 1 = 원본 도면)
    snapFit=0.10,                       # 모델 2 뚜껑 스냅: 칼라 바깥과 관 안쪽의 반지름 간섭 (클수록 빡빡함)
    shelfSnap=0.5,                      # 모델 2 선반 스냅 돌기가 벽 안면을 넘는 양 (클수록 빡빡함)
    camCable=10,                        # 모델 2 받침 뒷벽의 웹캠 케이블 홈 폭
)
NAMES = {'1': '원본 충실형', '2': '개선형'}


def dims(P):
    """실측값과 설계값에서 나머지 치수를 모두 계산한다."""
    D = SimpleNamespace()
    D.inL, D.inW = P.bbL + 16, P.camD + P.camFit
    D.ix, D.iy = D.inL / 2, D.inW / 2
    D.hx, D.hy = D.ix + P.wall, D.iy + P.wall
    D.zPcbBot = P.floor + P.standoff
    D.zPcbTop = D.zPcbBot + 1.6
    D.zPiTop = D.zPcbBot + P.piTop
    D.zShelf = D.zPiTop + P.piClear
    D.zShelfTop = D.zShelf + P.shelfT
    D.zBbTop = D.zShelfTop + P.bbH
    D.zRim = math.floor((D.zBbTop + P.jumper) * 10 + 0.5) / 10
    D.xFace = -D.ix + P.piGap
    D.pcbX0 = D.xFace + P.usbOver
    D.pcbX1 = D.pcbX0 + 85
    D.pcbY0 = -P.piEnvW / 2
    D.pcbY1 = D.pcbY0 + 56
    D.pcbYc = D.pcbY0 + 28
    h1, h2 = D.pcbX1 - 3.5 - 58, D.pcbX1 - 3.5
    D.holes = [(h1, D.pcbYc - 24.5), (h1, D.pcbYc + 24.5), (h2, D.pcbYc - 24.5), (h2, D.pcbYc + 24.5)]
    gpio_c = D.pcbX1 - 32.5
    D.gpio0, D.gpio1 = gpio_c - 28, gpio_c + 28
    D.bwX0, D.bwX1 = D.pcbX1 - 54.0 - 6.5, D.pcbX1 - 11.2 + 7.5        # 뒤벽 창: 오디오 잭 ~ USB-C
    D.cx1 = D.hx - 10
    D.cx0 = D.cx1 - (P.camL + P.camFit + 2 * P.wall)                    # 웹캠 받침 바깥 x 범위
    D.zWin0, D.zWin1 = D.zPcbBot - 0.5, D.zPiTop + 1.6                  # USB/랜 창 (브리지 처짐 여유 1.6)
    D.bx0 = P.bbL / 2 + 0.8
    D.bossX, D.bossY = (D.bx0 + D.ix) / 2, 18                           # 오른쪽 보스
    D.nutTop = P.nutFloor + P.nutT + 0.8
    D.outL, D.outW = 2 * D.hx, 2 * D.hy
    D.pegs = [(sx * (D.ix - 2.4), sy * D.bossY) for sx in (-1, 1) for sy in (-1, 1)]   # 모델 2 뚜껑 스냅 네 자리
    D.shelfSnaps = [(-40, 1), (40, 1), (15, -1), (60, -1)]                            # 모델 2 선반 스냅 (x, 뒤 +1 / 앞 -1)
    D.xw = D.pcbX1 + 14                                                 # 선반 턱이 넓어지는 자리. 라파이를 오른쪽으로 비켜 내릴 길을 비움
    return D


# ---------------- 기본 도형 ----------------
def _ccw(pts):
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    return pts[::-1] if a < 0 else pts


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl(x, y, z0, z1, r, seg=48):
    return Manifold.cylinder(z1 - z0, r, r, seg).translate([x, y, z0])


def cone(x, y, z0, z1, r0, r1, seg=48):
    return Manifold.cylinder(z1 - z0, r0, r1, seg).translate([x, y, z0])


def hexp(x, y, z0, z1, af):
    r = af / 2 / math.cos(math.pi / 6)
    return Manifold.cylinder(z1 - z0, r, r, 6).translate([x, y, z0])


def _extrude(pts, h):
    return CrossSection([[tuple(p) for p in _ccw(list(pts))]]).extrude(h)


def prism_x(pts, x0, x1):
    """단면 [y, z]를 x 방향으로 민다."""
    return _extrude(pts, x1 - x0).rotate([90, 0, 90]).translate([x0, 0, 0])


def prism_y(pts, y0, y1):
    """단면 [x, z]를 y 방향으로 민다."""
    return _extrude(pts, y1 - y0).rotate([90, 0, 0]).translate([0, y1, 0])


def prism_z(pts, z0, z1):
    return _extrude(pts, z1 - z0).translate([0, 0, z0])


def rib(cx, cy, r0, r1, w, z0, z1, deg):
    """중심 (cx, cy)에서 반지름 방향으로 r0~r1에 놓인 가는 리브."""
    return Manifold.cube([r1 - r0, w, z1 - z0]).translate([r0, -w / 2, z0]).rotate([0, 0, deg]).translate([cx, cy, 0])


def circle(cx, cz, r, n=20):
    return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def union(parts):
    return Manifold.batch_boolean(list(parts), OpType.Add)


def _span(a, b):
    return (min(a, b), max(a, b))


# ---------------- 부품 ----------------
def build_case(P, D, ver):
    """ver '1' = 원본 충실형, '2' = 개선형."""
    ix, iy, hx, hy, zRim, zShelf = D.ix, D.iy, D.hx, D.hy, D.zRim, D.zShelf
    add, cut, tear = [], [], []
    plus = ver == '2'
    shell = box(-hx, hx, -hy, hy, 0, zRim) - box(-ix, ix, -iy, iy, P.floor, zRim + 1)

    # 라파이 스탠드오프 4개 (규격 위치). 모델 1은 원본대로 M2.5 나사 4개.
    # 모델 2는 대각선 2개(1, 2번)를 위치 핀으로 바꿔 나사를 2개로 줄임. 구멍은 셀프탭용 Ø2.2
    for i, (x, y) in enumerate(D.holes):
        add.append(cyl(x, y, P.floor - 0.3, D.zPcbBot, 3.0))
        if plus and i in (1, 2):
            add.append(cyl(x, y, D.zPcbBot - 0.1, D.zPcbBot + 1.0, 1.2, 32))             # 핀 높이 1.6 = PCB 두께. 낮아야 리브 아래로 밀어 넣기 쉬움
            add.append(cone(x, y, D.zPcbBot + 1.0, D.zPcbBot + 1.6, 1.2, 0.8, 32))
        else:
            cut.append(cyl(x, y, 1.4, D.zPcbBot + 1, 1.1, 32))

    # 선반 턱: 아래 45° 모따기. 라파이 구간은 폭 2, 그 밖은 3.5. 앞쪽은 GPIO 선 통과 구간을 비움
    def ledge(s, w, x0, x1):
        return prism_x([(s * (iy + 0.3), zShelf), (s * (iy - w), zShelf), (s * (iy - w), zShelf - 1), (s * (iy + 0.3), zShelf - 1 - w - 0.3)], x0, x1)
    add += [ledge(1, 2.0, -ix - 0.3, D.xw), ledge(1, 3.5, D.xw, ix + 0.3)]
    add += [ledge(-1, 2.0, -ix - 0.3, D.gpio0), ledge(-1, 2.0, D.gpio1, D.xw), ledge(-1, 3.5, D.xw, ix + 0.3)]

    # 왼쪽 보스 2개 (USB/랜 창 위에서 시작, 아래 45°). 원본의 왼쪽 뚜껑 기둥을 라파이 포트 위로 옮긴 것. 빵판 멈춤 겸용
    rz = D.zWin1 + 0.5
    lw = 4.2 if plus else 3.7
    for s in (-1, 1):
        add.append(prism_y([(-ix - 0.3, rz - 0.3), (-ix + 7.2, rz + 7.2), (-ix + 7.2, zRim), (-ix - 0.3, zRim)], s * D.bossY - lw, s * D.bossY + lw))
    # 오른쪽 보스 2개 (선반 멈춤 겸용)
    bw = 4.5 if plus else 3.7
    for s in (-1, 1):
        add.append(box(D.bx0, ix + 0.3, s * D.bossY - bw, s * D.bossY + bw, P.floor - 0.3, zRim))
    if plus:
        # 뚜껑 스냅의 관 4개: 뚜껑의 갈라진 칼라를 감싸 쥠. 가운데는 접시머리 M3를 더 박을 수 있는 Ø2.6 구멍
        add += snap_tubes(P, D)
        for x, y in D.pegs:
            cut.append(cyl(x, y, zRim - 10, zRim + 3, 1.3, 32))
    else:
        # 모델 1: 원본처럼 네 귀퉁이 M3 셀프탭 Ø2.6
        for x in (-D.bossX, D.bossX):
            for s in (-1, 1):
                cut.append(cyl(x, s * D.bossY, zRim - 12, zRim + 1, 1.3, 32))

    # 삼각대 너트 보스: 케이스 안쪽에서 너트를 넣고, 너트 아래에 살을 남김
    add.append(cyl(P.nutX, 0, P.floor - 0.3, D.nutTop, 10, 64))
    cut.append(hexp(P.nutX, 0, P.nutFloor, D.nutTop + 1, P.nutAF + 0.4))
    cut.append(cyl(P.nutX, 0, -1, P.nutFloor + 0.5, 3.4))

    # 포트 창
    cut.append(box(-hx - 1, -ix + 0.01, D.pcbY0 - 1, D.pcbY1 + 1, D.zWin0, D.zWin1))        # USB/랜 (왼쪽 벽)
    cut.append(box(D.bwX0, D.bwX1, iy - 0.01, hy + 1, D.zPcbTop - 4, D.zPcbTop + 8.5))       # 전원/HDMI/오디오 (뒤벽)

    if plus:
        # 통풍: 바닥 슬롯 5개 + 앞벽 슬롯 7개
        for k in range(5):
            x = D.holes[0][0] + 11 + 9 * k
            cut.append(box(x - 1.25, x + 1.25, D.pcbYc - 15, D.pcbYc + 15, -1, P.floor + 1))
        for k in range(7):
            x = D.holes[0][0] + 7 + 7 * k
            cut.append(box(x - 1.25, x + 1.25, -hy - 1, -iy + 0.01, D.zPcbTop + 1, D.zPcbTop + 13))

        # 케이블 타이 고리 2개 (뒤벽 바깥): 아래 45° 받침 + 세로 막대 + 위 브리지.
        # 웹캠 케이블이 받침 뒷벽 홈에서 내려와 왼쪽 USB 창까지 가는 길을 따라 둠
        for lx0 in (47.5, -hx + 12.9):
            lx1 = lx0 + 5
            add.append(box(lx0, lx1, hy + 3.55, hy + 6.55, 30, 46))
            add.append(prism_x([(hy - 0.3, 23.15), (hy + 6.55, 30), (hy + 3.55, 30), (hy - 0.3, 26.15)], lx0, lx1))
            add.append(box(lx0, lx1, hy - 0.3, hy + 6.55, 46, 48.5))

        # 긴 벽 윗단 바깥쪽 보강 턱 (아래 45°): 뚜껑을 열었을 때 자유단인 윗변이 휘는 것을 줄임
        for s in (-1, 1):
            add.append(prism_x([(s * (hy - 0.3), zRim - 5.0), (s * (hy + 2.0), zRim - 2.7), (s * (hy + 2.0), zRim), (s * (hy - 0.3), zRim)], -hx, hx))

        # 선반 스냅 홈: 긴 벽 안면에 깊이 0.8, 높이 2.0. 선반 가장자리 돌기가 눌려 들어와 걸림 (윗면 0.8 mm 평평한 처마)
        for x, s in D.shelfSnaps:
            y0, y1 = _span(s * (iy - 0.01), s * (iy + 0.8))
            cut.append(box(x - 5.5, x + 5.5, y0, y1, zShelf, zShelf + 2.0))

        # 넓은 창 2곳의 브리지를 3등분하는 떼어내는 리브 (위 0.8, 밑동 1.6, 출력 후 니퍼로 제거)
        wy0, wy1 = D.pcbY0 - 1, D.pcbY1 + 1
        for f in (1 / 3, 2 / 3):
            y = wy0 + (wy1 - wy0) * f
            x = D.bwX0 + (D.bwX1 - D.bwX0) * f
            z0, z1 = D.zWin0 - 0.2, D.zWin1 + 0.2
            tear.append(prism_x([(y - 0.8, z0), (y + 0.8, z0), (y + 0.4, z1), (y - 0.4, z1)], -hx, -ix))
            z0, z1 = D.zPcbTop - 4.2, D.zPcbTop + 8.7
            tear.append(prism_y([(x - 0.8, z0), (x + 0.8, z0), (x + 0.4, z1), (x - 0.4, z1)], iy, hy))
        # 눌림 리브: 너트가 헐거워 빠지지 않도록 살짝 조이는 가는 세로 리브
        pf = (P.nutAF + 0.4) / 2
        for k in range(6):
            tear.append(rib(P.nutX, 0, pf - 0.3, pf + 0.3, 0.6, P.nutFloor, D.nutTop, 30 + 60 * k))
    return union([union([shell] + add) - union(cut)] + tear)


def snap_tubes(P, D):
    """모델 2 케이스 쪽 스냅: 보스 윗면에서 솟은 관 (안 Ø6.0, 밖 Ø7.8, 높이 2.4, 위 바깥 모따기 0.4)."""
    z = D.zRim
    out = []
    for x, y in D.pegs:
        tube = union([cyl(x, y, z - 0.3, z + 2.0, 3.9, 48), cone(x, y, z + 2.0, z + 2.4, 3.9, 3.5, 48)]) - cyl(x, y, z - 1, z + 3, 3.0, 48)
        out.append(tube)
    return out


def snap_sockets(P, D):
    """모델 2 뚜껑 쪽 스냅 (참고: Junction Box Clip Board의 소켓).
    뚜껑 밑면에서 깊이 2.6의 고리 홈(반지름 3.0~4.0)을 파고, 가운데 남은 칼라를 십자로 갈라 안쪽으로 휘게 한다.
    칼라는 판과 같은 방향(XY)으로 휘므로 층을 가로질러 휘는 세로 스냅보다 강하다. 가운데는 접시머리 M3 구멍"""
    z, top = D.zRim, D.zRim + 3.4
    rc = 3.0 + P.snapFit                                             # 칼라 바깥 반지름: 관 안쪽보다 snapFit만큼 큼
    cut = []
    for x, y in D.pegs:
        collar = union([cone(x, y, z - 0.01, z + 0.4, rc - 0.3, rc, 48), cyl(x, y, z + 0.4, z + 2.61, rc, 48)])
        collar = collar - cyl(x, y, z - 1, top + 1, 1.7, 32)                     # 가운데 M3 통과 Ø3.4
        collar = collar - box(x - 0.4, x + 0.4, y - 5, y + 5, z - 1, z + 2.0) - box(x - 5, x + 5, y - 0.4, y + 0.4, z - 1, z + 2.0)   # 십자 홈 (뿌리 0.6 남김)
        groove = union([cyl(x, y, z - 1, z + 2.6, 4.0, 48), cone(x, y, z - 0.01, z + 0.5, 4.5, 4.0, 48)])   # 고리 홈 바깥 Ø8.0 (관과 0.1 틈) + 입구 모따기
        cut.append(groove - collar)
        cut.append(cone(x, y, top - 1.5, top + 0.01, 1.7, 3.2, 32))              # 접시머리 자리 (나사는 선택)
    return cut


def build_lid(P, D, ver):
    """뚜껑, 뚜껑 판 윗면 z, 웹캠이 놓이는 면 z를 돌려준다."""
    ix, iy, hx, hy, zRim, cx0, cx1 = D.ix, D.iy, D.hx, D.hy, D.zRim, D.cx0, D.cx1
    plus = ver == '2'
    top = zRim + 3.4
    add, cut = [], []
    plate = box(-hx, hx, -hy, hy, zRim, top)
    if plus:
        cut += snap_sockets(P, D)
    else:
        for x in (-D.bossX, D.bossX):                                                                                     # 원본대로 네 귀퉁이
            for s in (-1, 1):
                cut.append(cyl(x, s * D.bossY, zRim - 1, top + 1, 1.7, 32))                                               # M3 Ø3.4
    cut += [cyl(P.ledX, 0, zRim - 1, top + 1, P.ledHole / 2), cone(P.ledX, 0, zRim - 0.01, zRim + 1, P.ledHole / 2 + 1, P.ledHole / 2)]

    # 웹캠 받침. 앞쪽은 턱 4 mm만 남기고 개방.
    # 모델 1: 원본대로 뚜껑 판 위에 받침 바닥 2.4. 모델 2: 뚜껑 판이 곧 받침 바닥
    cf = top if plus else top + 2.4
    add.append(box(cx0, cx1, -hy, hy, top - 0.02, cf + 14))
    cut.append(box(cx0 + P.wall, cx1 - P.wall, -iy, iy, cf, cf + 15))
    cut.append(box(cx0 + P.wall + 8, cx1 - P.wall - 8, -hy - 1, -iy + 0.01, cf + 4, cf + 15))
    if plus:
        # 받침 뒷벽의 웹캠 케이블 홈 (위로 열림, 아래 턱 3 mm)
        xc = (cx0 + cx1) / 2
        cut.append(box(xc - P.camCable / 2, xc + P.camCable / 2, iy - 0.01, hy + 1, cf + 3, cf + 15))
        # 벨크로 스트랩 걸이 2개 (받침 좌우)
        for x0 in (cx0 - 9, cx1 + 1.5):
            add += [box(x0, x0 + 6, -11.5, -8.5, top - 0.3, top + 3.5), box(x0, x0 + 6, 8.5, 11.5, top - 0.3, top + 3.5)]
            add.append(box(x0, x0 + 6, -11.5, 11.5, top + 3.5, top + 6.1))
    return union([plate] + add) - union(cut), top, cf


def build_shelf(P, D, snaps=False):
    hw, hl, r = (D.inW - 0.8) / 2, P.bbL / 2 + 0.5, P.bbW / 2 + 0.4
    plate = box(-hl, hl, -hw, hw, 0, P.shelfT)
    add = [box(-hl + 3, hl - 3, r, r + 1.8, P.shelfT - 0.3, P.shelfT + 6), box(D.gpio1 + 4, hl - 3, -r - 1.8, -r, P.shelfT - 0.3, P.shelfT + 6)]
    if snaps:
        # 가장자리 스냅 돌기 4개 (길이 10): 아래 45° 유도면으로 벽을 밀고 내려가 벽 홈에 걸림. 위는 30°라 세게 당기면 빠짐
        b = (D.iy - hw) + P.shelfSnap                                    # 선반 가장자리에서 튀어나오는 양
        for x, s in D.shelfSnaps:
            add.append(prism_x([(s * (hw - 0.3), 0), (s * (hw + b), b + 0.3), (s * (hw + b), b + 0.7), (s * (hw - 0.3), b + 0.7 + (b + 0.3) * 0.577)], x - 5, x + 5))
    return union([plate] + add) - box(D.gpio0, D.gpio1, -hw - 1, -hw + 4.5, -1, P.shelfT + 1)


def keepouts(P, D):
    """케이스가 침범하면 안 되는 부품 자리."""
    pcb = box(D.pcbX0, D.pcbX1, D.pcbY0, D.pcbY1, D.zPcbBot, D.zPcbTop) - union([cyl(x, y, D.zPcbBot - 1, D.zPcbTop + 1, 1.35, 32) for x, y in D.holes])
    return {
        'PCB': pcb,
        'USB/랜 포트': box(D.xFace, D.xFace + 21, D.pcbY0 + 1, D.pcbY1 - 1, D.zPcbTop, D.zPiTop),
        'GPIO 헤더': box(D.pcbX1 - 57.9, D.pcbX1 - 7.1, D.pcbY0 + 1, D.pcbY0 + 6, D.zPcbTop, D.zPcbTop + 8.5),
        '전원/HDMI 돌출': box(D.bwX0 + 1, D.bwX1 - 1, D.pcbY1, P.piEnvW / 2, D.zPcbTop, D.zPcbTop + 4),
        'SD 카드': box(D.pcbX1, D.pcbX1 + 3, D.pcbYc - 6, D.pcbYc + 6, D.zPcbBot - 1.4, D.zPcbBot),
        '너트': hexp(P.nutX, 0, P.nutFloor, P.nutFloor + P.nutT, P.nutAF),
    }


# ---------------- 메시 정리와 STL ----------------
_E = ((0, 1, 2), (1, 2, 0), (2, 0, 1))


def _area2(pos, t):
    a, b, c = pos[t[0]], pos[t[1]], pos[t[2]]
    u, v = b - a, c - a
    return math.sqrt((u[1] * v[2] - u[2] * v[1]) ** 2 + (u[2] * v[0] - u[0] * v[2]) ** 2 + (u[0] * v[1] - u[1] * v[0]) ** 2)


def clean_mesh(pos, tris):
    """Manifold 출력에는 한 변 위에 꼭짓점이 놓인 자리마다 면적 0 삼각형이 남는다.
    그 삼각형을 지우고 맞은편 이웃 삼각형을 그 꼭짓점에서 둘로 나누면, 닫힌 상태를 유지한 채 깨끗한 메시가 된다."""
    pos = np.asarray(pos, dtype=np.float64)
    tris = [tuple(int(v) for v in t) for t in tris]
    d2 = lambda a, b: float(((pos[a] - pos[b]) ** 2).sum())
    raw = sum(1 for t in tris if _area2(pos, t) < 1e-6)
    for _ in range(500):
        k = next((i for i, t in enumerate(tris) if _area2(pos, t) < 1e-6), None)
        if k is None:
            break
        t = tris[k]
        a, b, m = max(((t[i], t[j], t[o]) for i, j, o in _E), key=lambda e: d2(e[0], e[1]))
        if d2(m, a) < 1e-12 or d2(m, b) < 1e-12:                      # 두 꼭짓점이 같은 자리: 하나로 합침
            keep = a if d2(m, a) < 1e-12 else b
            tris = [tuple(keep if v == m else v for v in u) for u in tris]
            tris = [u for u in tris if len(set(u)) == 3]
            continue
        n = next((i for i, u in enumerate(tris) if i != k and any(u[p] == b and u[q] == a for p, q, _ in _E)), None)
        if n is None:
            break
        d = next(v for v in tris[n] if v not in (a, b))
        tris = [u for i, u in enumerate(tris) if i not in (k, n)] + [(b, m, d), (m, a, d)]
    edges = {}
    for t in tris:
        for i, j, _ in _E:
            edges[(t[i], t[j])] = edges.get((t[i], t[j]), 0) + 1
    open_edges = sum(1 for (a, b), c in edges.items() if c != 1 or edges.get((b, a)) != 1)
    degenerate = sum(1 for t in tris if _area2(pos, t) < 1e-6)
    return np.array(tris, dtype=np.uint32), raw, degenerate, open_edges


def mesh_of(m):
    g = m.to_mesh()
    pos = np.asarray(g.vert_properties, dtype=np.float32)[:, :3]
    idx, raw, degenerate, open_edges = clean_mesh(pos, np.asarray(g.tri_verts))
    return dict(pos=pos, idx=idx, raw_degenerate=raw, degenerate=degenerate, open_edges=open_edges)


def to_stl(mesh, name=''):
    """바이너리 STL 바이트를 만든다."""
    pos, idx = mesh['pos'].astype(np.float32), mesh['idx']
    v = pos[idx]                                           # (n, 3, 3)
    nrm = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    ln = np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = (nrm / np.where(ln == 0, 1, ln)).astype(np.float32)
    rec = np.zeros(len(idx), dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]))
    rec['n'], rec['v'] = nrm, v
    head = ('PI-TECT ' + name).encode('ascii', 'ignore')[:79].ljust(80, b'\0')
    return head + struct.pack('<I', len(idx)) + rec.tobytes()


# ---------------- 전체 빌드와 검사 ----------------
def build(user=None):
    """부품, 검사 결과, 배치 정보를 돌려준다. user = 바꿀 값만 담은 dict."""
    P0 = SimpleNamespace(**{**DEFAULTS, **(user or {})})
    r1 = lambda v: math.floor(v * 10 + 0.5) / 10
    parts, checks = [], []

    def push(pid, ver, label, solid, asm, color, note):
        bb = solid.bounding_box()
        dz = bb[2]
        pr = solid.translate([0, 0, -dz])
        mesh = mesh_of(pr)
        ok = (not pr.is_empty()) and 'NoError' in str(pr.status()) and mesh['degenerate'] == 0 and mesh['open_edges'] == 0
        parts.append(dict(id=pid, ver=ver, label=label, note=note, color=color, size=[r1(bb[3] - bb[0]), r1(bb[4] - bb[1]), r1(bb[5] - bb[2])],
                          volume=r1(pr.volume() / 1000), tris=len(mesh['idx']), genus=pr.genus(), ok=ok,
                          asm=[asm[0], asm[1], asm[2] + dz] if asm else None, mesh=mesh, solid=solid))

    def chk(name, value, ok, detail=''):
        checks.append(dict(name=name, value=round(value, 2) if isinstance(value, float) else value, ok=bool(ok), detail=detail))

    ivol = lambda a, b: (a ^ b).volume()
    ghosts, shelf, D2 = {}, None, None
    chk('너트 아래 살', float(P0.nutFloor), 0.8 <= P0.nutFloor <= P0.floor, f'mm (0.8 이상, 바닥 두께 {P0.floor:g} 이하)')

    for ver in '12':
        # 모델 1은 라파이 위 여유와 LED 위치를 원본 도면 수치로 둔다
        P = P0 if ver == '2' else SimpleNamespace(**{**vars(P0), 'piClear': P0.piClearOrig, 'ledX': P0.ledXOrig})
        D = dims(P)
        if ver == '2':
            D2 = D
        tag = f'모델 {ver}'
        shelf = build_shelf(P, D, snaps=(ver == '2'))    # 모델 1은 원본 선반, 모델 2는 벽 홈에 걸리는 스냅 돌기가 달림
        shelf_asm = shelf.translate([0, 0, D.zShelf])
        ko = keepouts(P, D)
        bread_box = [-P.bbL / 2, P.bbL / 2, -P.bbW / 2, P.bbW / 2, D.zShelfTop, D.zBbTop]
        bread = box(*bread_box)
        jz = min(20, P.jumper)                           # 듀폰 점퍼는 20 mm가 필요. jumper를 줄이면 그 높이까지만 확인
        jumper_zone = box(-P.bbL / 2, P.bbL / 2, -P.bbW / 2, P.bbW / 2, D.zBbTop, D.zBbTop + jz)
        cs = build_case(P, D, ver)
        lid, top, cf = build_lid(P, D, ver)
        cam_box = [D.cx0 + P.wall + P.camFit / 2, D.cx1 - P.wall - P.camFit / 2, -P.camD / 2, P.camD / 2, cf, cf + P.camH]
        cam = box(*cam_box)
        push(f'M{ver}_case', ver, f'케이스 ({NAMES[ver]})', cs, [0, 0, 0], 'case', '바닥을 베드에')
        push(f'M{ver}_lid', ver, f'뚜껑 ({NAMES[ver]})', lid, [0, 0, 0], 'lid', '판을 베드에, 받침이 위')
        push(f'M{ver}_shelf', ver, f'선반 ({NAMES[ver]})', shelf, [0, 0, D.zShelf], 'shelf', '판을 베드에, 레일이 위')
        ghosts[ver] = dict(cam=cam_box, bread=bread_box, zRim=D.zRim, total=r1(cf + P.camH), lidTop=r1(top),
                           pi=[D.xFace, D.pcbX1, D.pcbY0, P.piEnvW / 2, D.zPcbBot, D.zPiTop])

        for k, s in ko.items():
            v = ivol(cs, s)
            if k == '너트' and ver == '2':
                chk(f'{tag}: 케이스 눌림 리브 ↔ 너트', v, 0.2 < v < 4, '의도한 조임 간섭 mm³ (0.2~4)')
            else:
                chk(f'{tag}: 케이스 ↔ {k}', v, v < 0.01, '겹침 부피 mm³')
            if k != '너트':
                chk(f'{tag}: 선반 ↔ {k}', ivol(shelf_asm, s), ivol(shelf_asm, s) < 0.01, '겹침 부피 mm³')
        sd = box(D.pcbX1, D.pcbX1 + 16, D.pcbYc - 6.5, D.pcbYc + 6.5, D.zPcbBot - 1.6, D.zPcbBot)
        chk(f'{tag}: SD 카드를 빼는 경로', ivol(cs, sd), ivol(cs, sd) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 케이스 ↔ 선반', ivol(cs, shelf_asm), ivol(cs, shelf_asm) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 케이스 ↔ 빵판', ivol(cs, bread), ivol(cs, bread) < 0.01, '겹침 부피 mm³')
        if ver == '2':
            tubes = union(snap_tubes(P, D))
            v = ivol(cs - tubes, lid)
            chk(f'{tag}: 케이스 ↔ 뚜껑 (스냅 관 제외)', v, v < 0.01, '겹침 부피 mm³')
            v = ivol(tubes, lid)
            chk(f'{tag}: 뚜껑 스냅 칼라 ↔ 관', v, 3 < v < 40, '의도한 끼움 간섭 mm³ (4곳 합, 3~40)')
        else:
            chk(f'{tag}: 케이스 ↔ 뚜껑', ivol(cs, lid), ivol(cs, lid) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 뚜껑 ↔ 웹캠', ivol(lid, cam), ivol(lid, cam) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 뚜껑 ↔ 빵판 위 {jz:g} mm 공간', ivol(lid, jumper_zone), ivol(lid, jumper_zone) < 0.01, '겹침 부피 mm³')
        # 라파이를 넣는 길: 오른쪽으로 8 mm 비켜 내리고, 핀 높이만큼 띄운 채 왼쪽으로 민 뒤 내려놓는다
        pi = union([ko[k] for k in ('PCB', 'USB/랜 포트', 'GPIO 헤더', '전원/HDMI 돌출')])
        lift = 1.7 if ver == '2' else 0.2
        path = [[8, 0, lift + 2.0 * i] for i in range(40)] + [[8 * i / 16, 0, lift] for i in range(17)] + [[0, 0, lift * i / 4] for i in range(5)]
        worst = max(ivol(cs, pi.translate(t)) for t in path)
        chk(f'{tag}: 라파이를 넣는 경로', worst, worst < 0.01, '경로 중 최대 겹침 mm³')
        if ver == '2':
            v = ivol(lid, shelf_asm)
            chk(f'{tag}: 뚜껑 ↔ 선반', v, v < 0.01, '겹침 부피 mm³')
            hold = ivol(cs, shelf_asm.translate([0, 0, 1.0]))
            chk(f'{tag}: 선반을 1 mm 들면 벽 홈에 걸리는가', hold, hold > 0.05, '걸림 부피 mm³ (0보다 커야 고정됨)')
            # 시험 조각
            push('test_window', '2', '시험 조각: USB/랜 창 + 떼어내는 리브', cs ^ box(-D.hx - 1, -D.ix + 8, -D.hy - 1, D.hy + 1, -1, D.zWin1 + 3), None, 'test', '브리지 처짐과 리브 제거 확인')
            push('test_floor', '2', '시험 조각: 라파이 바닥 + 너트 보스', cs ^ box(-D.hx - 1, P.nutX + 13, -D.hy - 10, D.hy + 10, -1, 12), None, 'test', '스탠드오프·핀·창·너트 맞춤 확인')
            # 스냅 시험 조각: 오른쪽 뒤 모서리 한 곳의 관(보스 윗부분)과 뚜껑 소켓
            px, py = D.pegs[3]
            push('test_snap', '2', '시험 조각: 뚜껑 스냅 (관 + 소켓)', union([cs ^ box(px - 6, D.hx + 1, py - 6, D.hy + 1, D.zRim - 4, D.zRim + 3), (lid ^ box(px - 6, D.hx + 1, py - 6, D.hy + 1, D.zRim - 1, top)).translate([0, -26, -4])]), None, 'test', '끼움 세기 확인. 두 조각을 떼어 눌러 끼워 봄')

    for p in parts:
        m = p['mesh']
        chk(f"메시 상태: {p['id']}", f"{p['tris']} 삼각형", p['ok'], f"닫힌 메시, 면적 0 삼각형 {m['raw_degenerate']}개 정리 후 {m['degenerate']}개, 열린 모서리 {m['open_edges']}개")
    chk('전체 높이 (모델 1)', ghosts['1']['total'], True, 'mm, 삼각대 플레이트 면 기준')
    chk('전체 높이 (모델 2)', ghosts['2']['total'], True, 'mm, 삼각대 플레이트 면 기준')
    chk('스탠드오프 x (왼쪽 안벽 기준)', f"{r1(D2.holes[0][0] + D2.ix)} / {r1(D2.holes[2][0] + D2.ix)}", True, 'mm')

    info = dict(P=vars(P0), outL=r1(D2.outL), outW=r1(D2.outW), ghosts=ghosts)
    return dict(parts=parts, checks=checks, info=info)


def report(res, show_all=False):
    """검사 결과와 부품 목록을 글로 출력한다."""
    fails = [c for c in res['checks'] if not c['ok']]
    print(f"검사 {len(res['checks'])}건 중 {len(res['checks']) - len(fails)}건 통과, 실패 {len(fails)}건")
    for c in (res['checks'] if show_all else fails):
        print(f"  [{'통과' if c['ok'] else '실패'}] {c['name']}: {c['value']}  ({c['detail']})")
    print(f"전체 높이: 모델 1 {res['info']['ghosts']['1']['total']} mm, 모델 2 {res['info']['ghosts']['2']['total']} mm")
    print()
    print(f"{'파일':24s} {'크기 (mm)':22s} {'부피(cm³)':>9s}  출력 방향")
    for p in res['parts']:
        print(f"{p['id'] + '.stl':24s} {' x '.join(str(v) for v in p['size']):22s} {p['volume']:>9}  {p['note']}")


def save_all(res, outdir='models'):
    """모든 부품을 STL로 저장하고 파일 경로 목록을 돌려준다."""
    os.makedirs(outdir, exist_ok=True)
    paths = []
    for p in res['parts']:
        path = os.path.join(outdir, p['id'] + '.stl')
        with open(path, 'wb') as f:
            f.write(to_stl(p['mesh'], p['id']))
        paths.append(path)
    return paths


if __name__ == '__main__':
    args, out, user = sys.argv[1:], None, {}
    while args:
        a = args.pop(0)
        if a == '--out':
            out = args.pop(0)
        elif '=' in a:
            k, v = a.split('=', 1)
            if k not in DEFAULTS:
                sys.exit(f'모르는 변수: {k}. 쓸 수 있는 변수: {", ".join(DEFAULTS)}')
            try:
                user[k] = float(v)
            except ValueError:
                sys.exit(f'{k}의 값이 숫자가 아닙니다: {v}')
        else:
            sys.exit(__doc__)
    result = build(user)
    report(result)
    if out:
        print(f"\nSTL {len(save_all(result, out))}개를 {out} 폴더에 저장했습니다.")
    sys.exit(0 if all(c['ok'] for c in result['checks']) else 1)
