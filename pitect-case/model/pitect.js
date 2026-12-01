// PI-TECT 삼각대용 통합 케이스: 파라메트릭 모델 (단위 mm)
// 좌표: x = 길이(중심 0, -x 쪽이 라파이 USB/랜), y = 폭(중심 0, +y = 뒤, 전원/HDMI 쪽), z = 높이(케이스 바깥 바닥 0)
// 모델 1 = 원본 충실형: 원본 도면 구조에 꼭 필요한 수정만 반영. 뚜껑 M3 4개, 라파이 M2.5 4개
// 모델 2 = 개선형: 구매 부품 규격은 그대로 두고 출력물을 개선. 뚜껑은 네 귀의 1/4 회전 바요넷 잠금(Junction Box Pro 방식)

export const DEFAULTS = {
  // ---- 실측값 ----
  camL: 105.6, camD: 63.3, camH: 55.3,   // 웹캠 (클립 접은 상태)
  bbL: 165, bbW: 56.4, bbH: 10,          // 풀사이즈 빵판
  piEnvW: 58.7, piTop: 19,               // 라파이 폭(포트 돌출 포함), PCB 밑면부터 최고 높이
  usbOver: 3.0,                          // USB 포트 끝면 → PCB 끝 거리. 실측 필요 (포트 끝면~가까운 구멍 중심 거리 - 23.5)
  nutAF: 11.1, nutT: 5.6,                // 1/4"-20 육각 너트 대변, 두께
  // ---- 설계값 ----
  wall: 2.4, floor: 2.4, standoff: 5,
  piGap: 1.0,                            // USB 포트 끝면과 왼쪽 안벽 사이
  piClear: 8,                            // 라파이 최고점과 선반 밑면 사이 (모델 2)
  piClearOrig: 3,                        // 같은 값의 원본 도면 수치 (모델 1)
  shelfT: 2.4,
  jumper: 20.2,                          // 빵판 윗면과 뚜껑 밑면 사이 (듀폰 점퍼 기준 20)
  camFit: 0.8,                           // 웹캠 받침 여유 (전체)
  nutFloor: 1.2,                         // 너트 아래 남기는 살. 삼각대 나사(돌출 4.5~5.5)가 3 mm 넘게 물리도록 얇게
  nutX: 28,                              // 너트 보스 x 위치. SD 카드를 빼는 길(약 16 mm)을 비워 둠
  ledX: -55, ledXOrig: -50, ledHole: 6.4,  // LED 구멍 위치 (모델 2 / 모델 1 = 원본 도면)
  twistFit: 0.10,                        // 모델 2 바요넷: 잠근 위치에서 걸쇠가 턱을 누르는 양 (클수록 뚜껑을 세게 당김)
  endExtra: 3.9,                         // 모델 2 양 끝 벽을 바깥으로 더 두껍게 하는 양. 둥근 모서리 안에 바요넷 기둥을 넣는 자리
  shelfSnap: 0.5,                        // 모델 2 선반 스냅 돌기가 벽 안면을 넘는 양 (클수록 빡빡함)
  camCable: 10,                          // 모델 2 받침 뒷벽의 웹캠 케이블 홈 폭
};

export function dims(P) {
  const inL = P.bbL + 16, inW = P.camD + P.camFit;
  const ix = inL / 2, iy = inW / 2, hx = ix + P.wall, hy = iy + P.wall;
  const zPcbBot = P.floor + P.standoff, zPcbTop = zPcbBot + 1.6, zPiTop = zPcbBot + P.piTop;
  const zShelf = zPiTop + P.piClear, zShelfTop = zShelf + P.shelfT, zBbTop = zShelfTop + P.bbH;
  const zRim = Math.round((zBbTop + P.jumper) * 10) / 10;
  const xFace = -ix + P.piGap, pcbX0 = xFace + P.usbOver, pcbX1 = pcbX0 + 85;
  const pcbY0 = -P.piEnvW / 2, pcbY1 = pcbY0 + 56, pcbYc = pcbY0 + 28;
  const h1 = pcbX1 - 3.5 - 58, h2 = pcbX1 - 3.5;
  const holes = [
    { x: h1, y: pcbYc - 24.5 }, { x: h1, y: pcbYc + 24.5 },
    { x: h2, y: pcbYc - 24.5 }, { x: h2, y: pcbYc + 24.5 },
  ];
  const gpioC = pcbX1 - 32.5, gpio0 = gpioC - 28, gpio1 = gpioC + 28;
  const bwX0 = pcbX1 - 54.0 - 6.5, bwX1 = pcbX1 - 11.2 + 7.5;        // 뒤벽 창: 오디오 잭 ~ USB-C
  const cx1 = hx - 10, cx0 = cx1 - (P.camL + P.camFit + 2 * P.wall);   // 웹캠 받침 바깥 x 범위
  const zWin0 = zPcbBot - 0.5, zWin1 = zPiTop + 1.6;                   // USB/랜 창 (브리지 처짐 여유 1.6)
  const bx0 = P.bbL / 2 + 0.8, bossX = (bx0 + ix) / 2, bossY = 18;     // 오른쪽 보스
  const nutTop = P.nutFloor + P.nutT + 0.8;
  return { inL, inW, ix, iy, hx, hy, zPcbBot, zPcbTop, zPiTop, zShelf, zShelfTop, zBbTop, zRim, xFace, pcbX0, pcbX1,
    pcbY0, pcbY1, pcbYc, holes, gpio0, gpio1, bwX0, bwX1, cx0, cx1, zWin0, zWin1, bx0, bossX, bossY, nutTop,
    hxo: hx + P.endExtra,                                              // 바깥 끝 x (모델 2는 끝 벽이 두꺼움, 모델 1은 hx와 같음)
    outL: 2 * (hx + P.endExtra), outW: 2 * hy,
    xw: pcbX1 + 14,                                                    // 선반 턱이 넓어지는 자리. 라파이를 오른쪽으로 비켜 내릴 길을 비움
    locks: [-1, 1].flatMap((sx) => [-1, 1].map((sy) => [sx * (hx + P.endExtra - TW.rk), sy * (hy - TW.rk)])),   // 모델 2 바요넷: 둥근 모서리와 같은 중심
    shelfSnaps: [[-40, 1], [40, 1], [15, -1], [60, -1]] };                               // 모델 2 선반 스냅 (x, 뒤 +1 / 앞 -1)
}

function kit(wasm) {
  const { Manifold } = wasm;
  const ccw = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return a < 0 ? pts.slice().reverse() : pts;
  };
  const box = (x0, x1, y0, y1, z0, z1) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
  const cyl = (x, y, z0, z1, r, seg = 48) => Manifold.cylinder(z1 - z0, r, r, seg).translate([x, y, z0]);
  const cone = (x, y, z0, z1, r0, r1, seg = 48) => Manifold.cylinder(z1 - z0, r0, r1, seg).translate([x, y, z0]);
  const hex = (x, y, z0, z1, af) => { const r = af / 2 / Math.cos(Math.PI / 6); return Manifold.cylinder(z1 - z0, r, r, 6).translate([x, y, z0]); };
  // 단면 [y, z]를 x 방향으로 밀기 / 단면 [x, z]를 y 방향으로 밀기
  const prismX = (pts, x0, x1) => Manifold.extrude([ccw(pts)], x1 - x0).rotate([90, 0, 90]).translate([x0, 0, 0]);
  const prismY = (pts, y0, y1) => Manifold.extrude([ccw(pts)], y1 - y0).rotate([90, 0, 0]).translate([0, y1, 0]);
  const prismZ = (pts, z0, z1) => Manifold.extrude([ccw(pts)], z1 - z0).translate([0, 0, z0]);
  // 중심 (cx, cy)에서 반지름 방향으로 r0~r1에 놓인 가는 리브 (deg 방향)
  const rib = (cx, cy, r0, r1, w, z0, z1, deg) => Manifold.cube([r1 - r0, w, z1 - z0]).translate([r0, -w / 2, z0]).rotate([0, 0, deg]).translate([cx, cy, 0]);
  const circle = (cx, cz, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cz + r * Math.sin((2 * Math.PI * i) / n)]);
  const U = (list) => Manifold.union(list);
  // (r, z) 단면을 z축 둘레로 a0°~a1° 만큼 돌린 덩어리를 (x, y)에 놓는다
  const sector = (x, y, prof, a0, a1, seg = 96) => Manifold.revolve([ccw(prof)], seg, a1 - a0).rotate([0, 0, a0]).translate([x, y, 0]);
  const vol = (m) => (typeof m.volume === 'function' ? m.volume() : m.getProperties().volume);
  return { Manifold, box, cyl, cone, hex, prismX, prismY, prismZ, rib, circle, U, vol, sector };
}

// ver '1' = 원본 충실형, '2' = 개선형
function buildCase(P, D, K, ver) {
  const { box, cyl, cone, hex, prismX, prismY, rib, U } = K;
  const { ix, iy, hx, hy, zRim, zShelf } = D;
  const add = [], cut = [], tear = [];
  const plus = ver === '2';
  const span = (a, b) => [Math.min(a, b), Math.max(a, b)];
  // 모델 2는 바깥을 둥근 모서리 R7 사각형으로 하고 양 끝 벽을 endExtra 만큼 두껍게 함. 안쪽 공간은 두 모델이 같음
  const outer = plus ? K.prismZ(rrect(-D.hxo, D.hxo, -hy, hy, TW.rk), 0, zRim) : box(-hx, hx, -hy, hy, 0, zRim);
  const shell = outer.subtract(box(-ix, ix, -iy, iy, P.floor, zRim + 1));

  // 라파이 스탠드오프 4개 (규격 위치). 모델 1은 원본대로 M2.5 나사 4개.
  // 모델 2는 대각선 2개(1, 2번)를 위치 핀으로 바꿔 나사를 2개로 줄임. 구멍은 셀프탭용 Ø2.2
  D.holes.forEach((h, i) => {
    add.push(cyl(h.x, h.y, P.floor - 0.3, D.zPcbBot, 3.0));
    if (plus && (i === 1 || i === 2)) {
      add.push(cyl(h.x, h.y, D.zPcbBot - 0.1, D.zPcbBot + 1.0, 1.2, 32));              // 핀 높이 1.6 = PCB 두께. 낮아야 리브 아래로 밀어 넣기 쉬움
      add.push(cone(h.x, h.y, D.zPcbBot + 1.0, D.zPcbBot + 1.6, 1.2, 0.8, 32));
    } else {
      cut.push(cyl(h.x, h.y, 1.4, D.zPcbBot + 1, 1.1, 32));
    }
  });

  // 선반 턱: 아래 45° 모따기. 라파이 구간은 폭 2, 그 밖은 3.5. 앞쪽은 GPIO 선 통과 구간을 비움
  const ledge = (s, w, x0, x1) => prismX([[s * (iy + 0.3), zShelf], [s * (iy - w), zShelf], [s * (iy - w), zShelf - 1], [s * (iy + 0.3), zShelf - 1 - w - 0.3]], x0, x1);
  add.push(ledge(1, 2.0, -ix - 0.3, D.xw), ledge(1, 3.5, D.xw, ix + 0.3));
  add.push(ledge(-1, 2.0, -ix - 0.3, D.gpio0), ledge(-1, 2.0, D.gpio1, D.xw), ledge(-1, 3.5, D.xw, ix + 0.3));

  // 왼쪽 보스 2개 (USB/랜 창 위에서 시작, 아래 45°). 원본의 왼쪽 뚜껑 기둥을 라파이 포트 위로 옮긴 것. 빵판 멈춤 겸용
  const rz = D.zWin1 + 0.5, lw = 3.7;
  for (const s of [-1, 1]) add.push(prismY([[-ix - 0.3, rz - 0.3], [-ix + 7.2, rz + 7.2], [-ix + 7.2, zRim], [-ix - 0.3, zRim]], s * D.bossY - lw, s * D.bossY + lw));
  // 오른쪽 보스 2개 (선반 멈춤 겸용)
  const bw = 3.7;
  for (const s of [-1, 1]) add.push(box(D.bx0, ix + 0.3, s * D.bossY - bw, s * D.bossY + bw, P.floor - 0.3, zRim));
  if (plus) {
    // 네 귀의 바요넷 기둥: 위쪽에 걸쇠가 들어가는 세로 홈 2개와, 90° 돌려 거는 턱(아래 45°)
    for (const [x, y] of D.locks) { add.push(...twistColumn(P, D, K, x, y)); cut.push(...twistSocket(P, D, K, x, y)); }
  } else {
    // 모델 1: 원본처럼 네 귀퉁이 M3 셀프탭 Ø2.6
    for (const x of [-D.bossX, D.bossX]) for (const s of [-1, 1]) cut.push(cyl(x, s * D.bossY, zRim - 12, zRim + 1, 1.3, 32));
  }

  // 삼각대 너트 보스: 케이스 안쪽에서 너트를 넣고, 너트 아래에 살을 남김
  add.push(cyl(P.nutX, 0, P.floor - 0.3, D.nutTop, 10, 64));
  cut.push(hex(P.nutX, 0, P.nutFloor, D.nutTop + 1, P.nutAF + 0.4));
  cut.push(cyl(P.nutX, 0, -1, P.nutFloor + 0.5, 3.4));

  // 포트 창
  cut.push(box(-D.hxo - 1, -ix + 0.01, D.pcbY0 - 1, D.pcbY1 + 1, D.zWin0, D.zWin1));    // USB/랜 (왼쪽 벽)
  cut.push(box(D.bwX0, D.bwX1, iy - 0.01, hy + 1, D.zPcbTop - 4, D.zPcbTop + 8.5));      // 전원/HDMI/오디오 (뒤벽)

  if (plus) {
    // 통풍: 바닥 슬롯 5개 + 앞벽 슬롯 7개
    for (let k = 0; k < 5; k++) { const x = D.holes[0].x + 11 + 9 * k; cut.push(box(x - 1.25, x + 1.25, D.pcbYc - 15, D.pcbYc + 15, -1, P.floor + 1)); }
    for (let k = 0; k < 7; k++) { const x = D.holes[0].x + 7 + 7 * k; cut.push(box(x - 1.25, x + 1.25, -hy - 1, -iy + 0.01, D.zPcbTop + 1, D.zPcbTop + 13)); }

    // 케이블 타이 고리 2개 (뒤벽 바깥): 아래 45° 받침 + 세로 막대 + 위 브리지.
    // 웹캠 케이블이 받침 뒷벽 홈에서 내려와 왼쪽 USB 창까지 가는 길을 따라 둠
    for (const lx0 of [47.5, -hx + 12.9]) {
      const lx1 = lx0 + 5;
      add.push(box(lx0, lx1, hy + 3.55, hy + 6.55, 30, 46));
      add.push(prismX([[hy - 0.3, 23.15], [hy + 6.55, 30], [hy + 3.55, 30], [hy - 0.3, 26.15]], lx0, lx1));
      add.push(box(lx0, lx1, hy - 0.3, hy + 6.55, 46, 48.5));
    }

    // 긴 벽 윗단 바깥쪽 보강 턱 (아래 45°): 뚜껑을 열었을 때 자유단인 윗변이 휘는 것을 줄임
    for (const s of [-1, 1]) add.push(prismX([[s * (hy - 0.3), zRim - 5.0], [s * (hy + 2.0), zRim - 2.7], [s * (hy + 2.0), zRim], [s * (hy - 0.3), zRim]], -D.hxo + TW.rk, D.hxo - TW.rk));

    // 선반 스냅 홈: 긴 벽 안면에 깊이 0.8, 높이 2.0. 선반 가장자리 돌기가 눌려 들어와 걸림 (윗면 0.8 mm 평평한 처마)
    for (const [x, s] of D.shelfSnaps) { const [y0, y1] = span(s * (iy - 0.01), s * (iy + 0.8)); cut.push(box(x - 5.5, x + 5.5, y0, y1, zShelf - 0.05, zShelf + 2.0)); }

    // 넓은 창 2곳의 브리지를 3등분하는 떼어내는 리브 (위 0.8, 밑동 1.6, 출력 후 니퍼로 제거)
    const wy0 = D.pcbY0 - 1, wy1 = D.pcbY1 + 1;
    for (const f of [1 / 3, 2 / 3]) {
      const y = wy0 + (wy1 - wy0) * f, x = D.bwX0 + (D.bwX1 - D.bwX0) * f;
      let z0 = D.zWin0 - 0.2, z1 = D.zWin1 + 0.2;
      tear.push(prismX([[y - 0.8, z0], [y + 0.8, z0], [y + 0.4, z1], [y - 0.4, z1]], -D.hxo, -ix));
      z0 = D.zPcbTop - 4.2; z1 = D.zPcbTop + 8.7;
      tear.push(prismY([[x - 0.8, z0], [x + 0.8, z0], [x + 0.4, z1], [x - 0.4, z1]], iy, hy));
    }
    // 눌림 리브: 너트가 헐거워 빠지지 않도록 살짝 조이는 가는 세로 리브
    const pf = (P.nutAF + 0.4) / 2;
    for (let k = 0; k < 6; k++) tear.push(rib(P.nutX, 0, pf - 0.3, pf + 0.3, 0.6, P.nutFloor, D.nutTop, 30 + 60 * k));
  }
  return U([U([shell, ...add]).subtract(U(cut)), ...tear]);
}

// ---------------- 1/4 회전 바요넷 잠금 (참고: Junction Box Pro) ----------------
// 케이스 모서리 기둥에 구멍과 세로 홈 2개를 내고, 그 아래를 둥글게 파서 턱을 남긴다.
// 뚜껑 구멍을 지나 꽂은 잠금 꼭지의 걸쇠 2개를 홈으로 내린 뒤 90° 돌리면 걸쇠가 턱 밑으로 들어가 뚜껑을 당겨 누른다.
// 걸쇠와 턱의 맞닿는 면은 45°라 어느 쪽도 서포트 없이 출력된다. 원본은 꼭지를 뚜껑과 함께 출력하지만,
// 이 뚜껑은 위에 웹캠 받침이 있어 뒤집어 뽑을 수 없으므로 꼭지를 따로 뽑는다.
const TW = { rb: 4.0, rs: 3.85, rl: 4.8, rc: 5.0, rk: 7.0, rcol: 6.8, ledge: 2.4, lugH: 2.8, half: 18, slot: 20, head: 5.8 };   // 원본의 약 85%. rcol은 둥근 모서리(rk)보다 0.2 안쪽

// 모서리를 반지름 r로 둥글린 사각형의 꼭짓점 (반시계 방향)
function rrect(x0, x1, y0, y1, r, n = 24) {
  const pts = [];
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) {
    for (let k = 0; k <= n; k++) { const a = ((a0 + (90 * k) / n) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  return pts;
}

// 모서리 기둥 (반지름 6.8, 케이스의 둥근 모서리 R7과 같은 중심. 면이 겹치지 않게 0.2 안쪽). 아래는 45°보다 가파른 원뿔로 끝나 서포트가 필요 없다
function twistColumn(P, D, K, x, y) {
  const { cyl, cone } = K;
  const zc = D.zRim - TW.ledge, zb = zc - 3.5 - 1.2;
  return [cyl(x, y, zb, D.zRim, TW.rcol, 64), cone(x, y, zb - 7.0, zb, 0.4, TW.rcol, 64)];
}

function twistSocket(P, D, K, x, y) {
  const { cyl, prismX, sector } = K;
  const zc = D.zRim - TW.ledge, zr = D.zRim, { rb, rc, half: h, slot: sl } = TW;
  // 조각끼리 면이 겹쳐 붙으면 면적 0 삼각형이 생기므로, 바닥 높이를 조금씩 다르게 하고 각도는 1° 겹친다
  const cut = [cyl(x, y, zc - 3.55, zr + 1, rb, 64)];                                                     // 꼭지 축 구멍
  for (const e of [0, 180]) {
    cut.push(sector(x, y, [[rb - 0.3, zc - 3.6], [rc + 0.05, zc - 3.6], [rc + 0.05, zr + 1], [rb - 0.3, zr + 1]], e - sl, e + sl));   // 걸쇠가 내려가는 세로 홈 (축에 닿지 않게 구멍 안쪽에서 시작)
    // 걸쇠가 도는 홈. 천장(턱 밑면)은 바깥쪽으로 45° 내려감
    cut.push(sector(x, y, [[rb - 0.05, zc - 3.5], [rc, zc - 3.5], [rc, zc - (rc - rb)], [rb - 0.05, zc + 0.05]], e + sl - 1, e + 90 + h + 4));
    // 턱 입구 모서리를 비스듬히 깎아 걸쇠가 타고 올라가게 함 (입구에서 0.3 높고 1.6 mm 지나면 0)
    cut.push(prismX([[-0.2, zc - 2.2], [1.6, zc - 2.2], [-0.2, zc + 0.45]], 0, rc + 0.3).rotate([0, 0, e + sl]).translate([x, y, 0]));
  }
  return cut;
}

// 뚜껑의 꼭지 구멍과, 걸쇠가 지나가는 홈 2개 (케이스 세로 홈과 같은 방향)
function twistLidHole(P, D, K, x, y, top) {
  const { cyl, sector } = K;
  const cut = [cyl(x, y, D.zRim - 1, top + 1, TW.rs + 0.15, 64)];
  const r0 = TW.rs - 0.15;
  for (const e of [0, 180]) cut.push(sector(x, y, [[r0, D.zRim - 1], [TW.rc, D.zRim - 1], [TW.rc, top + 1], [r0, top + 1]], e - TW.slot, e + TW.slot));
  return cut;
}

// 잠금 꼭지 (조립 자세, 원점 기준). 머리 Ø11.6 위에 일자 홈, 머리 가장자리의 작은 홈이 걸쇠 방향을 가리킨다
function buildTwistKey(P, D, K, top) {
  const { box, cyl, sector, U } = K;
  const zc = D.zRim - TW.ledge, { rs, rl, rb, half: h } = TW, t = P.twistFit, zl = zc - TW.lugH;
  const parts = [cyl(0, 0, zl + 0.2, top + 0.5, rs, 64), cyl(0, 0, top, top + 2.4, TW.head, 64)];   // 축 끝을 걸쇠 밑면보다 0.2 올려 면이 겹치지 않게 함
  // 걸쇠: 아래는 평평, 위는 바깥쪽으로 45° 내려감 (턱 밑면과 같은 기울기). 잠그면 twistFit 만큼 턱을 누름
  for (const e of [0, 180]) parts.push(sector(0, 0, [[rs - 0.1, zl], [rl, zl], [rl, zc + t - (rl - rb)], [rs - 0.1, zc + t + (rb - rs + 0.1)]], e - h, e + h));
  return U(parts)
    .subtract(box(-4.5, 4.5, -0.7, 0.7, top + 1.2, top + 2.5))                    // 일자 홈 (동전이나 일자 드라이버)
    .subtract(box(5.0, 5.9, -0.45, 0.45, top + 1.6, top + 2.5));                  // 걸쇠 방향 표시
}

// 뚜껑, 뚜껑 판 윗면 z(top), 웹캠이 놓이는 면 z(cf)를 돌려준다
function buildLid(P, D, K, ver) {
  const { box, cyl, cone, U } = K;
  const { hx, hy, iy, zRim, cx0, cx1 } = D;
  const plus = ver === '2', top = zRim + 3.4;
  const add = [], cut = [];
  const plate = plus ? K.prismZ(rrect(-D.hxo, D.hxo, -hy, hy, TW.rk), zRim, top) : box(-hx, hx, -hy, hy, zRim, top);
  if (plus) for (const [x, y] of D.locks) cut.push(...twistLidHole(P, D, K, x, y, top));
  else for (const x of [-D.bossX, D.bossX]) for (const s of [-1, 1]) cut.push(cyl(x, s * D.bossY, zRim - 1, top + 1, 1.7, 32));   // 원본대로 네 귀퉁이 M3 Ø3.4
  cut.push(cyl(P.ledX, 0, zRim - 1, top + 1, P.ledHole / 2), cone(P.ledX, 0, zRim - 0.01, zRim + 1, P.ledHole / 2 + 1, P.ledHole / 2));

  // 웹캠 받침. 앞쪽은 턱 4 mm만 남기고 개방.
  // 모델 1: 원본대로 뚜껑 판 위에 받침 바닥 2.4. 모델 2: 뚜껑 판이 곧 받침 바닥
  const cf = plus ? top : top + 2.4;
  add.push(box(cx0, cx1, -hy, hy, top - 0.02, cf + 14));
  cut.push(box(cx0 + P.wall, cx1 - P.wall, -iy, iy, cf, cf + 15));
  cut.push(box(cx0 + P.wall + 8, cx1 - P.wall - 8, -hy - 1, -iy + 0.01, cf + 4, cf + 15));
  if (plus) {
    // 받침 뒷벽의 웹캠 케이블 홈 (위로 열림, 아래 턱 3 mm)
    const xc = (cx0 + cx1) / 2;
    cut.push(box(xc - P.camCable / 2, xc + P.camCable / 2, iy - 0.01, hy + 1, cf + 3, cf + 15));
    // 벨크로 스트랩 걸이 2개 (받침 좌우)
    for (const x0 of [cx0 - 9, cx1 + 1.5]) {
      add.push(box(x0, x0 + 6, -11.5, -8.5, top - 0.3, top + 3.5), box(x0, x0 + 6, 8.5, 11.5, top - 0.3, top + 3.5));
      add.push(box(x0, x0 + 6, -11.5, 11.5, top + 3.5, top + 6.1));
    }
  }
  return { solid: U([plate, ...add]).subtract(U(cut)), top, cf };
}

function buildShelf(P, D, K, snaps = false) {
  const { box, prismX, U } = K;
  const hw = (D.inW - 0.8) / 2, hl = P.bbL / 2 + 0.5, r = P.bbW / 2 + 0.4;
  const plate = box(-hl, hl, -hw, hw, 0, P.shelfT);
  const add = [box(-hl + 3, hl - 3, r, r + 1.8, P.shelfT - 0.3, P.shelfT + 6), box(D.gpio1 + 4, hl - 3, -r - 1.8, -r, P.shelfT - 0.3, P.shelfT + 6)];
  if (snaps) {
    // 가장자리 스냅 돌기 4개 (길이 10): 아래 45° 유도면으로 벽을 밀고 내려가 벽 홈에 걸림. 위는 30°라 세게 당기면 빠짐
    const b = (D.iy - hw) + P.shelfSnap;                                // 선반 가장자리에서 튀어나오는 양
    for (const [x, s] of D.shelfSnaps) add.push(prismX([[s * (hw - 0.3), 0], [s * (hw + b), b + 0.3], [s * (hw + b), b + 0.7], [s * (hw - 0.3), b + 0.7 + (b + 0.3) * 0.577]], x - 5, x + 5));
  }
  let out = U([plate, ...add]).subtract(box(D.gpio0, D.gpio1, -hw - 1, -hw + 4.5, -1, P.shelfT + 1));
  if (snaps) for (const [x, y] of D.locks) out = out.subtract(K.cyl(x, y, -1, P.shelfT + 7, TW.rk + 0.4, 64));   // 바요넷 기둥을 지나 내려가도록 네 귀를 깎음
  return out;
}

function keepouts(P, D, K) {
  const { box, cyl, hex, U } = K;
  const pcb = box(D.pcbX0, D.pcbX1, D.pcbY0, D.pcbY1, D.zPcbBot, D.zPcbTop).subtract(U(D.holes.map((h) => cyl(h.x, h.y, D.zPcbBot - 1, D.zPcbTop + 1, 1.35, 32))));
  return {
    'PCB': pcb,
    'USB/랜 포트': box(D.xFace, D.xFace + 21, D.pcbY0 + 1, D.pcbY1 - 1, D.zPcbTop, D.zPiTop),
    'GPIO 헤더': box(D.pcbX1 - 57.9, D.pcbX1 - 7.1, D.pcbY0 + 1, D.pcbY0 + 6, D.zPcbTop, D.zPcbTop + 8.5),
    '전원/HDMI 돌출': box(D.bwX0 + 1, D.bwX1 - 1, D.pcbY1, P.piEnvW / 2, D.zPcbTop, D.zPcbTop + 4),
    'SD 카드': box(D.pcbX1, D.pcbX1 + 3, D.pcbYc - 6, D.pcbYc + 6, D.zPcbBot - 1.4, D.zPcbBot),
    '너트': hex(P.nutX, 0, P.nutFloor, P.nutFloor + P.nutT, P.nutAF),
  };
}

// Manifold 출력에는 한 변 위에 꼭짓점이 놓인 자리마다 면적 0 삼각형이 남는다.
// 그 삼각형을 지우고 맞은편 이웃 삼각형을 그 꼭짓점에서 둘로 나누면, 닫힌 상태를 유지한 채 깨끗한 메시가 된다.
function cleanMesh(pos, idxIn) {
  let tris = [];
  for (let i = 0; i < idxIn.length; i += 3) tris.push([idxIn[i], idxIn[i + 1], idxIn[i + 2]]);
  const pt = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  const d2 = (a, b) => { const p = pt(a), q = pt(b); return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; };
  const area2 = (t) => { const a = pt(t[0]), b = pt(t[1]), c = pt(t[2]); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); };
  const E = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  for (let pass = 0; pass < 500; pass++) {
    const k = tris.findIndex((t) => area2(t) < 1e-6);
    if (k < 0) break;
    const t = tris[k];
    const e = E.map(([i, j, m]) => ({ a: t[i], b: t[j], m: t[m], l: d2(t[i], t[j]) })).sort((x, y) => y.l - x.l)[0];
    if (d2(e.m, e.a) < 1e-12 || d2(e.m, e.b) < 1e-12) {            // 두 꼭짓점이 같은 자리: 하나로 합침
      const keep = d2(e.m, e.a) < 1e-12 ? e.a : e.b;
      tris = tris.map((u) => u.map((v) => (v === e.m ? keep : v))).filter((u) => u[0] !== u[1] && u[1] !== u[2] && u[2] !== u[0]);
      continue;
    }
    const n = tris.findIndex((u, ui) => ui !== k && E.some(([i, j]) => u[i] === e.b && u[j] === e.a));
    if (n < 0) break;
    const d = tris[n].find((v) => v !== e.a && v !== e.b);
    tris = tris.filter((_, i) => i !== k && i !== n).concat([[e.b, e.m, d], [e.m, e.a, d]]);
  }
  const edges = new Map();
  for (const t of tris) for (const [i, j] of E) edges.set(t[i] + '>' + t[j], (edges.get(t[i] + '>' + t[j]) || 0) + 1);
  let open = 0;
  for (const [key, c] of edges) { const [a, b] = key.split('>'); if (c !== 1 || edges.get(b + '>' + a) !== 1) open++; }
  return { idx: new Uint32Array(tris.flat()), degenerate: tris.filter((t) => area2(t) < 1e-6).length, openEdges: open };
}

function meshOf(m) {
  const g = m.getMesh();
  const np = g.numProp, vp = g.vertProperties, tv = g.triVerts;
  const pos = new Float32Array((vp.length / np) * 3);
  for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { pos[j] = vp[i]; pos[j + 1] = vp[i + 1]; pos[j + 2] = vp[i + 2]; }
  const c = cleanMesh(pos, tv);
  return { pos, idx: c.idx, degenerate: c.degenerate, openEdges: c.openEdges, rawDegenerate: (() => { let n = 0; for (let i = 0; i < tv.length; i += 3) { const a = [pos[3 * tv[i]], pos[3 * tv[i] + 1], pos[3 * tv[i] + 2]], b = [pos[3 * tv[i + 1]], pos[3 * tv[i + 1] + 1], pos[3 * tv[i + 1] + 2]], q = [pos[3 * tv[i + 2]], pos[3 * tv[i + 2] + 1], pos[3 * tv[i + 2] + 2]]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-6) n++; } return n; })() };
}

export function toSTL(mesh, name) {
  const { pos, idx } = mesh, n = idx.length / 3;
  const buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
  const head = 'PI-TECT ' + name;
  for (let i = 0; i < Math.min(head.length, 79); i++) dv.setUint8(i, head.charCodeAt(i) & 0x7f);
  dv.setUint32(80, n, true);
  let o = 84;
  for (let t = 0; t < n; t++) {
    const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true); o += 12;
    for (const k of [a, b, c]) { dv.setFloat32(o, pos[k], true); dv.setFloat32(o + 4, pos[k + 1], true); dv.setFloat32(o + 8, pos[k + 2], true); o += 12; }
    o += 2;
  }
  return buf;
}

// 전체 빌드: 부품, 검증 결과, 미리보기용 배치 정보를 돌려준다
export function build(wasm, userP = {}) {
  const P0 = { ...DEFAULTS, ...userP }, K = kit(wasm);
  const { box, U, vol } = K;
  const r1 = (v) => Math.round(v * 10) / 10;
  const parts = [], checks = [];
  const bb = (m) => { const b = m.boundingBox(); return [r1(b.max[0] - b.min[0]), r1(b.max[1] - b.min[1]), r1(b.max[2] - b.min[2])]; };
  const zmin = (m) => m.boundingBox().min[2];
  const push = (id, ver, label, solid, asm, color, note) => {
    const dz = zmin(solid), print = solid.translate([0, 0, -dz]);
    const status = typeof print.status === 'function' ? print.status() : 'NoError';
    const st = typeof status === 'object' && status !== null && 'value' in status ? status.value : status;
    const mesh = meshOf(print);
    parts.push({ id, ver, label, note, color, size: bb(print), volume: r1(vol(print) / 1000), tris: mesh.idx.length / 3, genus: print.genus(),
      ok: !print.isEmpty() && (st === 0 || st === 'NoError') && mesh.degenerate === 0 && mesh.openEdges === 0, asm: asm ? [asm[0], asm[1], asm[2] + dz] : null, mesh, solid });
  };
  const chk = (name, value, ok, detail) => checks.push({ name, value: typeof value === 'number' ? Math.round(value * 100) / 100 : value, ok, detail });
  const ivol = (a, b) => vol(a.intersect(b));
  const names = { 1: '원본 충실형', 2: '개선형' };
  const ghosts = {};
  let D2 = null;
  chk('너트 아래 살', P0.nutFloor, P0.nutFloor >= 0.8 && P0.nutFloor <= P0.floor, `mm (0.8 이상, 바닥 두께 ${P0.floor} 이하)`);

  for (const ver of ['1', '2']) {
    // 모델 1은 라파이 위 여유와 LED 위치를 원본 도면 수치로 둔다
    const P = ver === '2' ? P0 : { ...P0, piClear: P0.piClearOrig, ledX: P0.ledXOrig, endExtra: 0 };
    const D = dims(P), tag = `모델 ${ver}`;
    if (ver === '2') D2 = D;
    const shelf = buildShelf(P, D, K, ver === '2');    // 모델 1은 원본 선반, 모델 2는 벽 홈에 걸리는 스냅 돌기가 달림
    const shelfAsm = shelf.translate([0, 0, D.zShelf]);
    const ko = keepouts(P, D, K);
    const breadBox = [-P.bbL / 2, P.bbL / 2, -P.bbW / 2, P.bbW / 2, D.zShelfTop, D.zBbTop], bread = box(...breadBox);
    const jz = Math.min(20, P.jumper), zone = box(-P.bbL / 2, P.bbL / 2, -P.bbW / 2, P.bbW / 2, D.zBbTop, D.zBbTop + jz);   // 듀폰 점퍼는 20 mm가 필요. jumper를 줄이면 그 높이까지만 확인
    const cs = buildCase(P, D, K, ver), lid = buildLid(P, D, K, ver);
    const camBox = [D.cx0 + P.wall + P.camFit / 2, D.cx1 - P.wall - P.camFit / 2, -P.camD / 2, P.camD / 2, lid.cf, lid.cf + P.camH], cam = box(...camBox);
    push(`M${ver}_case`, ver, `케이스 (${names[ver]})`, cs, [0, 0, 0], 'case', '바닥을 베드에');
    push(`M${ver}_lid`, ver, `뚜껑 (${names[ver]})`, lid.solid, [0, 0, 0], 'lid', '판을 베드에, 받침이 위');
    push(`M${ver}_shelf`, ver, `선반 (${names[ver]})`, shelf, [0, 0, D.zShelf], 'shelf', '판을 베드에, 레일이 위');
    ghosts[ver] = { cam: camBox, bread: breadBox, zRim: D.zRim, total: r1(lid.cf + P.camH), lidTop: r1(lid.top),
      pi: [D.xFace, D.pcbX1, D.pcbY0, P.piEnvW / 2, D.zPcbBot, D.zPiTop] };

    for (const [k, s] of Object.entries(ko)) {
      const v = ivol(cs, s);
      if (k === '너트' && ver === '2') chk(`${tag}: 케이스 눌림 리브 ↔ 너트`, v, v > 0.2 && v < 4, '의도한 조임 간섭 mm³ (0.2~4)');
      else chk(`${tag}: 케이스 ↔ ${k}`, v, v < 0.01, '겹침 부피 mm³');
      if (k !== '너트') chk(`${tag}: 선반 ↔ ${k}`, ivol(shelfAsm, s), ivol(shelfAsm, s) < 0.01, '겹침 부피 mm³');
    }
    const sd = box(D.pcbX1, D.pcbX1 + 16, D.pcbYc - 6.5, D.pcbYc + 6.5, D.zPcbBot - 1.6, D.zPcbBot);
    chk(`${tag}: SD 카드를 빼는 경로`, ivol(cs, sd), ivol(cs, sd) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 케이스 ↔ 선반`, ivol(cs, shelfAsm), ivol(cs, shelfAsm) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 케이스 ↔ 빵판`, ivol(cs, bread), ivol(cs, bread) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 케이스 ↔ 뚜껑`, ivol(cs, lid.solid), ivol(cs, lid.solid) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 뚜껑 ↔ 웹캠`, ivol(lid.solid, cam), ivol(lid.solid, cam) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 뚜껑 ↔ 빵판 위 ${jz} mm 공간`, ivol(lid.solid, zone), ivol(lid.solid, zone) < 0.01, '겹침 부피 mm³');
    chk(`${tag}: 케이스 ↔ 빵판 위 ${jz} mm 공간`, ivol(cs, zone), ivol(cs, zone) < 0.01, '겹침 부피 mm³');
    // 라파이를 넣는 길: 오른쪽으로 8 mm 비켜 내리고, 핀 높이만큼 띄운 채 왼쪽으로 민 뒤 내려놓는다
    const pi = U(['PCB', 'USB/랜 포트', 'GPIO 헤더', '전원/HDMI 돌출'].map((k) => ko[k]));
    const lift = ver === '2' ? 1.7 : 0.2, path = [];
    for (let i = 0; i < 40; i++) path.push([8, 0, lift + 2.0 * i]);
    for (let i = 0; i < 17; i++) path.push([(8 * i) / 16, 0, lift]);
    for (let i = 0; i < 5; i++) path.push([0, 0, (lift * i) / 4]);
    let worst = 0;
    for (const t of path) worst = Math.max(worst, ivol(cs, pi.translate(t)));
    chk(`${tag}: 라파이를 넣는 경로`, worst, worst < 0.01, '경로 중 최대 겹침 mm³');
    if (ver === '2') {
      chk(`${tag}: 뚜껑 ↔ 선반`, ivol(lid.solid, shelfAsm), ivol(lid.solid, shelfAsm) < 0.01, '겹침 부피 mm³');
      const hold = ivol(cs, shelfAsm.translate([0, 0, 1.0]));
      chk(`${tag}: 선반을 1 mm 들면 벽 홈에 걸리는가`, hold, hold > 0.05, '걸림 부피 mm³ (0보다 커야 고정됨)');
      // 시험 조각
      push('test_window', '2', '시험 조각: USB/랜 창 + 떼어내는 리브', cs.intersect(box(-D.hxo - 1, -D.ix + 8, -D.hy - 1, D.hy + 1, -1, D.zWin1 + 3)), null, 'test', '브리지 처짐과 리브 제거 확인');
      push('test_floor', '2', '시험 조각: 라파이 바닥 + 너트 보스', cs.intersect(box(-D.hxo - 1, P.nutX + 13, -D.hy - 10, D.hy + 10, -1, 12)), null, 'test', '스탠드오프·핀·창·너트 맞춤 확인');
      // 바요넷 잠금: 꼭지 하나를 만들어 네 귀에 놓고 검사
      const key = buildTwistKey(P, D, K, lid.top);
      const keysAt = (a) => U(D.locks.map(([x, y]) => key.rotate([0, 0, a]).translate([x, y, 0])));
      const locked = keysAt(90), opened = keysAt(0);
      chk(`${tag}: 잠금 꼭지 ↔ 뚜껑`, ivol(locked, lid.solid), ivol(locked, lid.solid) < 0.01, '겹침 부피 mm³');
      let v = ivol(locked, cs);
      chk(`${tag}: 잠근 꼭지의 걸쇠 ↔ 턱`, v, v > 0.05 && v < 6, '의도한 조임 간섭 mm³ (4곳 합, 0.05~6)');
      let worstT = 0;
      for (let a = 0; a <= 90; a += 10) worstT = Math.max(worstT, ivol(keysAt(a), cs));
      chk(`${tag}: 꼭지를 0→90° 돌리는 경로`, worstT, worstT < 6, '경로 중 최대 겹침 mm³ (잠금 간섭 이하)');
      const up = ivol(U([lid.solid, locked]).translate([0, 0, 1.0]), cs);
      chk(`${tag}: 잠근 채 뚜껑을 1 mm 들면 걸리는가`, up, up > 0.5, '걸림 부피 mm³ (0보다 커야 고정됨)');
      let free = 0;
      for (const dz of [0.5, 1, 2, 3, 4, 6, 8]) free = Math.max(free, ivol(U([lid.solid, opened]).translate([0, 0, dz]), cs));
      chk(`${tag}: 푼 꼭지와 뚜껑을 들어 빼는 경로`, free, free < 0.01, '경로 중 최대 겹침 mm³');
      push('M2_twist_key', '2', '잠금 꼭지 (4개 출력)', key.rotate([180, 0, 0]), null, 'pin', '머리를 베드에 (일자 홈이 아래)');
      // 시험 조각: 오른쪽 뒤 모서리 기둥 윗부분 + 뚜껑 모서리 + 꼭지 1개
      const [px, py] = D.locks[3], zb = D.zRim - 9;
      const col = cs.intersect(box(px - 9, D.hxo + 1, py - 9, D.hy + 1, zb, D.zRim + 1));
      const lc = lid.solid.intersect(box(px - 9, D.hxo + 1, py - 9, D.hy + 1, D.zRim - 1, lid.top)).translate([0, -20, zb - D.zRim]);
      let kp = key.rotate([180, 0, 0]);
      kp = kp.translate([px - 18, py - 4, zb - kp.boundingBox().min[2]]);
      push('test_twist', '2', '시험 조각: 바요넷 (기둥 + 뚜껑 모서리 + 꼭지)', U([col, lc, kp]), null, 'test', '꽂고 90° 돌려 조임 세기 확인');
    }
  }

  for (const p of parts) chk(`메시 상태: ${p.id}`, `${p.tris} 삼각형`, p.ok, `닫힌 메시, 면적 0 삼각형 ${p.mesh.rawDegenerate}개 정리 후 ${p.mesh.degenerate}개, 열린 모서리 ${p.mesh.openEdges}개`);
  chk('전체 높이 (모델 1)', ghosts['1'].total, true, 'mm, 삼각대 플레이트 면 기준');
  chk('전체 높이 (모델 2)', ghosts['2'].total, true, 'mm, 삼각대 플레이트 면 기준');
  chk('스탠드오프 x (왼쪽 안벽 기준)', `${r1(D2.holes[0].x + D2.ix)} / ${r1(D2.holes[2].x + D2.ix)}`, true, 'mm');

  const info = { P: P0, outL: r1(D2.outL), outW: r1(D2.outW), ghosts };
  return { parts, checks, info };
}
