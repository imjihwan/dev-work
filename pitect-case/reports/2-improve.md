[← 요약으로](../README.md) · [이전: 리포트 1. 수정 목록](1-fix.md) · [다음: 리포트 3. 설계 방향](3-direction.md)

# 리포트 2. 개선 목록

원본대로도 동작은 하지만 **고치면 나아지는 9가지**입니다. [모델 2](../models/M2_case.stl)에는 7개를 반영했고, [모델 1](../models/M1_case.stl)은 원본을 지키기 위해 안 고치면 쓸 수 없는 2개만 반영했습니다.

<img src="../docs/img/badge_done.svg" alt="반영" height="20"> 모델에 넣음 &nbsp; <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 그대로 둠 &nbsp; <img src="../docs/img/badge_alt.svg" alt="대체" height="20"> 다른 방식으로 해결

| # | 개선할 점 | 모델 1 · 원본 충실형 | 모델 2 · 개선형 | 변수 |
|:---:|---|---|---|---|
| **1** | **발열**<br>통풍구 없음. 라파이 위 여유 3 mm | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 원본대로 통풍구 없음, 여유 3 mm. 포트 창 두 곳으로만 통풍 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 바닥 슬롯 5개, 앞벽 슬롯 7개, 라파이 위 8 mm | `piClear` `piClearOrig` |
| **2** | **웹캠 고정**<br>14 mm 벽에 올려두기만 함 | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 원본대로 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 받침 좌우에 벨크로 스트랩 걸이 2개 | `camL` `camD` |
| **3** | **포트 창 브리지**<br>윗변 58 mm, 54 mm | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 원본대로 통짜 브리지(58 mm, 57 mm). 처짐을 감수하거나 창에만 서포트 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 창마다 떼어내는 리브 2개로 브리지를 약 19 mm 구간 셋으로 나눔. 출력 후 니퍼로 제거 | |
| **4** | **라파이 나사 구멍**<br>Ø2.5 (M2.5가 헛돎) | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> Ø2.2로 줄임. 나사는 원본대로 4개 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> Ø2.2로 줄이고, 대각선 2곳은 위치 핀으로 바꿔 나사 2개 | |
| **5** | **뚜껑 기둥 굵기**<br>Ø6.5 (살 약 1.95 mm) | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 벽에 붙은 7.2 x 7.4 보스 4개 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 벽에 붙은 보스 4개 (왼쪽 7.2 x 8.4, 오른쪽 7.2 x 9). 위에 스냅 관 | `insert` |
| **6** | **남는 케이블**<br>처리 방법 없음 | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 원본대로 | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 받침 뒷벽 케이블 홈 + 뒤벽 바깥 케이블 타이 고리 2개 | |
| **7** | **웹캠 받침 바닥**<br>뚜껑 판 위에 받침 바닥이 이중 | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 원본대로 이중 바닥(3.4 + 2.4) | <img src="../docs/img/badge_done.svg" alt="반영" height="20"> 뚜껑 판이 곧 받침 바닥 | |
| **8** | **SD 카드**<br>선반과 빵판을 들어내야 교체 가능 | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 구조상 그대로. 조립 전에 이미지를 준비 | <img src="../docs/img/badge_skip.svg" alt="미반영" height="20"> 같음 | `nutX` |
| **9** | **도면 표기**<br>위치 치수 누락, 숫자 빠진 치수 2곳 | <img src="../docs/img/badge_alt.svg" alt="대체" height="20"> 모델 정의가 기준이라 도면 간 불일치가 생기지 않음 | <img src="../docs/img/badge_alt.svg" alt="대체" height="20"> 같음 | |

모델 1에서 4번과 5번을 고친 이유는, 4번은 그대로 두면 M2.5 나사가 물리지 않고, 5번은 왼쪽 기둥을 벽에 붙여야 라파이 포트 위에 세울 수 있기 때문입니다.

> [!NOTE]
> 프린터 베드는 220 mm 이상이 필요합니다. 케이스가 185.8 x 68.9 mm(모델 2는 보강 턱과 고리 포함 77.5 mm)라 180 mm급 베드에는 들어가지 않습니다.
