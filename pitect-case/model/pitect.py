"""PI-TECT 삼각대용 통합 케이스: 파라메트릭 모델 (파이썬 판, 단위 mm)

model/pitect.js와 같은 형상을 만든다. 실측값을 바꾸면 두 모델의 STL 10개가 다시 계산된다.
  좌표: x = 길이(중심 0, -x 쪽이 라파이 USB/랜), y = 폭(중심 0, +y = 뒤, 전원/HDMI 쪽), z = 높이(케이스 바깥 바닥 0)
  모델 1 = 원본 충실형: 원본 도면 구조에 꼭 필요한 수정만 반영. 뚜껑 M3 4개, 라파이 M2.5 4개
  모델 2 = 개선형: 구매 부품 규격은 그대로 두고 출력물을 개선. 뚜껑은 네 귀의 1/4 회전 바요넷 잠금(Junction Box Pro 방식)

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
    twistFit=0.10,                      # 모델 2 바요넷: 잠근 위치에서 걸쇠가 턱을 누르는 양 (클수록 뚜껑을 세게 당김)
    endExtra=3.9,                       # 모델 2 양 끝 벽을 바깥으로 더 두껍게 하는 양. 둥근 모서리 안에 바요넷 기둥을 넣는 자리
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
    D.hxo = D.hx + P.endExtra                                          # 바깥 끝 x (모델 2는 끝 벽이 두꺼움, 모델 1은 hx와 같음)
    D.outL, D.outW = 2 * D.hxo, 2 * D.hy
    D.locks = [(sx * (D.hxo - TW['rk']), sy * (D.hy - TW['rk'])) for sx in (-1, 1) for sy in (-1, 1)]   # 모델 2 바요넷: 둥근 모서리와 같은 중심
    D.shelfSnaps = [(-40, 1), (40, 1), (15, -1), (60, -1)]                            # 모델 2 선반 스냅 (x, 뒤 +1 / 앞 -1)
    D.xw = D.pcbX1 + 14                                                 # 선반 턱이 넓어지는 자리. 라파이를 오른쪽으로 비켜 내릴 길을 비움
    return D


# ---------------- 기본 도형 ----------------
def _ccw(pts):
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    return pts[::-1] if a < 0 else pts


def rrect(x0, x1, y0, y1, r, n=24):
    """모서리를 반지름 r로 둥글린 사각형의 꼭짓점 (반시계 방향)."""
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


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
    # 모델 2는 바깥을 둥근 모서리 R7 사각형으로 하고 양 끝 벽을 endExtra 만큼 두껍게 함. 안쪽 공간은 두 모델이 같음
    outer = prism_z(rrect(-D.hxo, D.hxo, -hy, hy, TW['rk']), 0, zRim) if plus else box(-hx, hx, -hy, hy, 0, zRim)
    shell = outer - box(-ix, ix, -iy, iy, P.floor, zRim + 1)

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
    lw = 3.7
    for s in (-1, 1):
        add.append(prism_y([(-ix - 0.3, rz - 0.3), (-ix + 7.2, rz + 7.2), (-ix + 7.2, zRim), (-ix - 0.3, zRim)], s * D.bossY - lw, s * D.bossY + lw))
    # 오른쪽 보스 2개 (선반 멈춤 겸용)
    bw = 3.7
    for s in (-1, 1):
        add.append(box(D.bx0, ix + 0.3, s * D.bossY - bw, s * D.bossY + bw, P.floor - 0.3, zRim))
    if plus:
        # 네 귀의 바요넷 기둥: 위쪽에 걸쇠가 들어가는 세로 홈 2개와, 90° 돌려 거는 턱(아래 45°)
        for x, y in D.locks:
            add += twist_column(P, D, x, y)
            cut += twist_socket(P, D, x, y)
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
    cut.append(box(-D.hxo - 1, -ix + 0.01, D.pcbY0 - 1, D.pcbY1 + 1, D.zWin0, D.zWin1))     # USB/랜 (왼쪽 벽)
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
            add.append(prism_x([(s * (hy - 0.3), zRim - 5.0), (s * (hy + 2.0), zRim - 2.7), (s * (hy + 2.0), zRim), (s * (hy - 0.3), zRim)], -D.hxo + TW['rk'], D.hxo - TW['rk']))

        # 선반 스냅 홈: 긴 벽 안면에 깊이 0.8, 높이 2.0. 선반 가장자리 돌기가 눌려 들어와 걸림 (윗면 0.8 mm 평평한 처마)
        for x, s in D.shelfSnaps:
            y0, y1 = _span(s * (iy - 0.01), s * (iy + 0.8))
            cut.append(box(x - 5.5, x + 5.5, y0, y1, zShelf - 0.05, zShelf + 2.0))

        # 넓은 창 2곳의 브리지를 3등분하는 떼어내는 리브 (위 0.8, 밑동 1.6, 출력 후 니퍼로 제거)
        wy0, wy1 = D.pcbY0 - 1, D.pcbY1 + 1
        for f in (1 / 3, 2 / 3):
            y = wy0 + (wy1 - wy0) * f
            x = D.bwX0 + (D.bwX1 - D.bwX0) * f
            z0, z1 = D.zWin0 - 0.2, D.zWin1 + 0.2
            tear.append(prism_x([(y - 0.8, z0), (y + 0.8, z0), (y + 0.4, z1), (y - 0.4, z1)], -D.hxo, -ix))
            z0, z1 = D.zPcbTop - 4.2, D.zPcbTop + 8.7
            tear.append(prism_y([(x - 0.8, z0), (x + 0.8, z0), (x + 0.4, z1), (x - 0.4, z1)], iy, hy))
        # 눌림 리브: 너트가 헐거워 빠지지 않도록 살짝 조이는 가는 세로 리브
        pf = (P.nutAF + 0.4) / 2
        for k in range(6):
            tear.append(rib(P.nutX, 0, pf - 0.3, pf + 0.3, 0.6, P.nutFloor, D.nutTop, 30 + 60 * k))
    return union([union([shell] + add) - union(cut)] + tear)


# ---------------- 1/4 회전 바요넷 잠금 (참고: Junction Box Pro) ----------------
# 케이스 모서리 기둥에 구멍과 세로 홈 2개를 내고, 그 아래를 둥글게 파서 턱을 남긴다.
# 뚜껑 구멍을 지나 꽂은 잠금 꼭지의 걸쇠 2개를 홈으로 내린 뒤 90° 돌리면 걸쇠가 턱 밑으로 들어가 뚜껑을 당겨 누른다.
# 걸쇠와 턱의 맞닿는 면은 45°라 어느 쪽도 서포트 없이 출력된다. 원본은 꼭지를 뚜껑과 함께 출력하지만,
# 이 뚜껑은 위에 웹캠 받침이 있어 뒤집어 뽑을 수 없으므로 꼭지를 따로 뽑는다.
TW = dict(rb=4.0, rs=3.85, rl=4.8, rc=5.0, rk=7.0, rcol=6.8, ledge=2.4, lugH=2.8, half=18, slot=20, head=5.8)   # 원본의 약 85%. rcol은 둥근 모서리(rk)보다 0.2 안쪽


def sector(x, y, prof, a0, a1, seg=96):
    """(r, z) 단면을 z축 둘레로 a0°~a1° 만큼 돌린 덩어리를 (x, y)에 놓는다."""
    return Manifold.revolve(CrossSection([_ccw(list(prof))]), seg, a1 - a0).rotate([0, 0, a0]).translate([x, y, 0])


def twist_column(P, D, x, y):
    """모서리 기둥 (반지름 6.8, 케이스의 둥근 모서리 R7과 같은 중심. 면이 겹치지 않게 0.2 안쪽). 아래는 45°보다 가파른 원뿔로 끝나 서포트가 필요 없다."""
    zc = D.zRim - TW['ledge']
    zb = zc - 3.5 - 1.2
    return [cyl(x, y, zb, D.zRim, TW['rcol'], 64), cone(x, y, zb - 7.0, zb, 0.4, TW['rcol'], 64)]


def twist_socket(P, D, x, y):
    zc, zr = D.zRim - TW['ledge'], D.zRim
    rb, rc, h, sl = TW['rb'], TW['rc'], TW['half'], TW['slot']
    # 조각끼리 면이 겹쳐 붙으면 면적 0 삼각형이 생기므로, 바닥 높이를 조금씩 다르게 하고 각도는 1° 겹친다
    cut = [cyl(x, y, zc - 3.55, zr + 1, rb, 64)]                                  # 꼭지 축 구멍
    for e in (0, 180):
        cut.append(sector(x, y, [(rb - 0.3, zc - 3.6), (rc + 0.05, zc - 3.6), (rc + 0.05, zr + 1), (rb - 0.3, zr + 1)], e - sl, e + sl))   # 걸쇠가 내려가는 세로 홈 (축에 닿지 않게 구멍 안쪽에서 시작)
        # 걸쇠가 도는 홈. 천장(턱 밑면)은 바깥쪽으로 45° 내려감
        cut.append(sector(x, y, [(rb - 0.05, zc - 3.5), (rc, zc - 3.5), (rc, zc - (rc - rb)), (rb - 0.05, zc + 0.05)], e + sl - 1, e + 90 + h + 4))
        # 턱 입구 모서리를 비스듬히 깎아 걸쇠가 타고 올라가게 함 (입구에서 0.3 높고 1.6 mm 지나면 0)
        wedge = prism_x([(-0.2, zc - 2.2), (1.6, zc - 2.2), (-0.2, zc + 0.45)], 0, rc + 0.3).rotate([0, 0, e + sl]).translate([x, y, 0])
        cut.append(wedge)
    return cut


def twist_lid_hole(P, D, x, y, top):
    """뚜껑의 꼭지 구멍과, 걸쇠가 지나가는 홈 2개 (케이스 세로 홈과 같은 방향)."""
    cut = [cyl(x, y, D.zRim - 1, top + 1, TW['rs'] + 0.15, 64)]
    for e in (0, 180):
        r0 = TW['rs'] - 0.15
        cut.append(sector(x, y, [(r0, D.zRim - 1), (TW['rc'], D.zRim - 1), (TW['rc'], top + 1), (r0, top + 1)], e - TW['slot'], e + TW['slot']))
    return cut


def build_twist_key(P, D, top):
    """잠금 꼭지 (조립 자세, 원점 기준). 머리 Ø11.6 위에 일자 홈, 머리 가장자리의 작은 홈이 걸쇠 방향을 가리킨다."""
    zc = D.zRim - TW['ledge']
    rs, rl, rb, h, t = TW['rs'], TW['rl'], TW['rb'], TW['half'], P.twistFit
    zl = zc - TW['lugH']
    parts = [cyl(0, 0, zl + 0.2, top + 0.5, rs, 64), cyl(0, 0, top, top + 2.4, TW['head'], 64)]   # 축 끝을 걸쇠 밑면보다 0.2 올려 면이 겹치지 않게 함
    for e in (0, 180):
        # 걸쇠: 아래는 평평, 위는 바깥쪽으로 45° 내려감 (턱 밑면과 같은 기울기). 잠그면 twistFit 만큼 턱을 누름
        parts.append(sector(0, 0, [(rs - 0.1, zl), (rl, zl), (rl, zc + t - (rl - rb)), (rs - 0.1, zc + t + (rb - rs + 0.1))], e - h, e + h))
    key = union(parts)
    key = key - box(-4.5, 4.5, -0.7, 0.7, top + 1.2, top + 2.5)                    # 일자 홈 (동전이나 일자 드라이버)
    key = key - box(5.0, 5.9, -0.45, 0.45, top + 1.6, top + 2.5)                   # 걸쇠 방향 표시
    return key


def build_lid(P, D, ver):
    """뚜껑, 뚜껑 판 윗면 z, 웹캠이 놓이는 면 z를 돌려준다."""
    ix, iy, hx, hy, zRim, cx0, cx1 = D.ix, D.iy, D.hx, D.hy, D.zRim, D.cx0, D.cx1
    plus = ver == '2'
    top = zRim + 3.4
    add, cut = [], []
    plate = prism_z(rrect(-D.hxo, D.hxo, -hy, hy, TW['rk']), zRim, top) if plus else box(-hx, hx, -hy, hy, zRim, top)
    if plus:
        for x, y in D.locks:
            cut += twist_lid_hole(P, D, x, y, top)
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
    out = union([plate] + add) - box(D.gpio0, D.gpio1, -hw - 1, -hw + 4.5, -1, P.shelfT + 1)
    if snaps:
        for x, y in D.locks:                                               # 바요넷 기둥을 지나 내려가도록 네 귀를 깎음
            out = out - cyl(x, y, -1, P.shelfT + 7, TW['rk'] + 0.4, 64)
    return out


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
        P = P0 if ver == '2' else SimpleNamespace(**{**vars(P0), 'piClear': P0.piClearOrig, 'ledX': P0.ledXOrig, 'endExtra': 0})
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
        chk(f'{tag}: 케이스 ↔ 뚜껑', ivol(cs, lid), ivol(cs, lid) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 뚜껑 ↔ 웹캠', ivol(lid, cam), ivol(lid, cam) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 뚜껑 ↔ 빵판 위 {jz:g} mm 공간', ivol(lid, jumper_zone), ivol(lid, jumper_zone) < 0.01, '겹침 부피 mm³')
        chk(f'{tag}: 케이스 ↔ 빵판 위 {jz:g} mm 공간', ivol(cs, jumper_zone), ivol(cs, jumper_zone) < 0.01, '겹침 부피 mm³')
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
            push('test_window', '2', '시험 조각: USB/랜 창 + 떼어내는 리브', cs ^ box(-D.hxo - 1, -D.ix + 8, -D.hy - 1, D.hy + 1, -1, D.zWin1 + 3), None, 'test', '브리지 처짐과 리브 제거 확인')
            push('test_floor', '2', '시험 조각: 라파이 바닥 + 너트 보스', cs ^ box(-D.hxo - 1, P.nutX + 13, -D.hy - 10, D.hy + 10, -1, 12), None, 'test', '스탠드오프·핀·창·너트 맞춤 확인')
            # 바요넷 잠금: 꼭지 하나를 만들어 네 귀에 놓고 검사
            key = build_twist_key(P, D, top)
            keys_at = lambda a: union([key.rotate([0, 0, a]).translate([x, y, 0]) for x, y in D.locks])
            locked, opened = keys_at(90), keys_at(0)
            chk(f'{tag}: 잠금 꼭지 ↔ 뚜껑', ivol(locked, lid), ivol(locked, lid) < 0.01, '겹침 부피 mm³')
            v = ivol(locked, cs)
            chk(f'{tag}: 잠근 꼭지의 걸쇠 ↔ 턱', v, 0.05 < v < 6, '의도한 조임 간섭 mm³ (4곳 합, 0.05~6)')
            worst = max(ivol(keys_at(a), cs) for a in range(0, 91, 10))
            chk(f'{tag}: 꼭지를 0→90° 돌리는 경로', worst, worst < 6, '경로 중 최대 겹침 mm³ (잠금 간섭 이하)')
            up = ivol(union([lid, locked]).translate([0, 0, 1.0]), cs)
            chk(f'{tag}: 잠근 채 뚜껑을 1 mm 들면 걸리는가', up, up > 0.5, '걸림 부피 mm³ (0보다 커야 고정됨)')
            free = max(ivol(union([lid, opened]).translate([0, 0, dz]), cs) for dz in (0.5, 1, 2, 3, 4, 6, 8))
            chk(f'{tag}: 푼 꼭지와 뚜껑을 들어 빼는 경로', free, free < 0.01, '경로 중 최대 겹침 mm³')
            push('M2_twist_key', '2', '잠금 꼭지 (4개 출력)', key.rotate([180, 0, 0]), None, 'pin', '머리를 베드에 (일자 홈이 아래)')
            # 시험 조각: 오른쪽 뒤 모서리 기둥 윗부분 + 뚜껑 모서리 + 꼭지 1개
            px, py = D.locks[3]
            zb = D.zRim - 9
            col = cs ^ box(px - 9, D.hxo + 1, py - 9, D.hy + 1, zb, D.zRim + 1)
            lc = (lid ^ box(px - 9, D.hxo + 1, py - 9, D.hy + 1, D.zRim - 1, top)).translate([0, -20, zb - D.zRim])
            kp = key.rotate([180, 0, 0])
            kp = kp.translate([px - 18, py - 4, zb - kp.bounding_box()[2]])
            push('test_twist', '2', '시험 조각: 바요넷 (기둥 + 뚜껑 모서리 + 꼭지)', union([col, lc, kp]), None, 'test', '꽂고 90° 돌려 조임 세기 확인')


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
