<p align="center">
  <img src="docs/img/banner.svg" width="100%" alt="PI-TECT 케이스 도면 피드백 리포트. 수정 항목 10개, 개선 항목 9개, 출력용 모델 2개, 자동 검사 59/59 통과">
</p>

<p align="center">
  <a href="#검토-원본">검토 원본</a> ·
  <a href="#두-가지-모델">두 가지 모델</a> ·
  <a href="#리포트-1-꼭-고쳐야-하는-10가지">리포트 1</a> ·
  <a href="#리포트-2-고치면-나아지는-9가지">리포트 2</a> ·
  <a href="#리포트-3-설계-방향">리포트 3</a> ·
  <a href="#받은-뒤-할-일">할 일</a> ·
  <a href="#문서-목록">문서 목록</a>
</p>

<p align="center">
  <a href="https://colab.research.google.com/github/imjihwan/dev-work/blob/main/archive/pitect-case/model/pitect_colab.ipynb"><img src="https://colab.research.google.com/assets/colab-badge.svg" alt="Colab에서 열기"></a>
  <br><sub>실측값을 넣어 모델을 다시 만들고 3D로 확인하기 (설치 없이 브라우저에서 실행)</sub>
</p>

> [!IMPORTANT]
> **결론: 원본 도면은 그대로 출력할 수 없습니다.** 조립이나 기능이 안 되는 곳이 10군데 있습니다. 이를 고친 출력용 모델을 두 가지로 만들었습니다. **모델 1**은 원본 구조를 지키고 꼭 필요한 곳만 고친 것이고, **모델 2**는 같은 구매 부품으로 출력물을 최대한 개선한 것입니다.

<p align="center">
  <img src="docs/img/flow.svg" width="100%" alt="검토 원본 PDF에서 리포트 1, 2, 3을 거쳐 파라메트릭 모델과 출력용 STL로 이어지는 흐름">
</p>

## 검토 원본

**[마프_3D프린팅_도면.pdf](original/마프_3D프린팅_도면.pdf)** · 라즈베리파이 4, 풀사이즈 빵판, USB 웹캠을 한 몸체에 담아 삼각대에 올리는 케이스의 4쪽짜리 1:1 도면

<table>
<tr>
<td align="center" width="25%"><a href="original/page-1.png"><img src="original/page-1.png" width="100%" alt="원본 도면 1쪽"></a><br><sub><b>1쪽</b> 개요 · 부품표</sub></td>
<td align="center" width="25%"><a href="original/page-2.png"><img src="original/page-2.png" width="100%" alt="원본 도면 2쪽"></a><br><sub><b>2쪽</b> 케이스</sub></td>
<td align="center" width="25%"><a href="original/page-3.png"><img src="original/page-3.png" width="100%" alt="원본 도면 3쪽"></a><br><sub><b>3쪽</b> 선반 · 뚜껑</sub></td>
<td align="center" width="25%"><a href="original/page-4.png"><img src="original/page-4.png" width="100%" alt="원본 도면 4쪽"></a><br><sub><b>4쪽</b> 조립 단면</sub></td>
</tr>
</table>

## 두 가지 모델

<table>
<tr>
<td width="50%" align="center" valign="top">
<h4>모델 1 · 원본 충실형</h4>
<img src="docs/img/version_1.png" width="100%" alt="모델 1 분해도"><br>
원본 구조 그대로, 리포트 1의 10가지만 반영<br>
높이 123.1 mm · 뚜껑 M3 4개 · 라파이 M2.5 4개<br>
<a href="models/M1_case.stl">케이스</a> · <a href="models/M1_lid.stl">뚜껑</a> · <a href="models/M1_shelf.stl">선반</a>
</td>
<td width="50%" align="center" valign="top">
<h4>모델 2 · 개선형</h4>
<img src="docs/img/version_2.png" width="100%" alt="모델 2 분해도"><br>
구매 부품은 그대로, 리포트 2의 개선까지 반영<br>
높이 125.7 mm · 뚜껑 1/4 회전 바요넷 4곳 · 라파이 핀 2 + M2.5 2개<br>
<a href="models/M2_case.stl">케이스</a> · <a href="models/M2_lid.stl">뚜껑</a> · <a href="models/M2_shelf.stl">선반</a> · <a href="models/M2_twist_key.stl">잠금 꼭지</a>
</td>
</tr>
</table>

|  | 원본 도면 | 모델 1 · 원본 충실형 | 모델 2 · 개선형 |
|---|---|---|---|
| **전체 높이** | 112.1 mm | 123.1 mm | 125.7 mm |
| **케이스 길이 x 폭** | 185.8 x 68.9 | 185.8 x 68.9 | 193.6 x 68.9 (모서리 R7) |
| **뚜껑 고정** | M3 4개 (왼쪽 2개는 조립 불가) | M3 셀프탭 4개 | 네 귀의 1/4 회전 바요넷 (원본의 약 85% 크기). 꼭지를 꽂고 동전으로 90° 돌리면 잠김. 나사 없음 |
| **라파이 고정** | M2.5 4개 (위치 어긋남) | M2.5 4개 | 위치 핀 2개 + M2.5 2개 |
| **나사 수** | 8개 | 8개 | 2개 (라파이) |
| **통풍 · 스트랩 걸이 · 케이블 고리** | 없음 | 없음 | 있음 |
| **포트 창 브리지** | 58 mm | 58 mm (처짐 감수) | 떼어내는 리브로 19 mm 이하 |
| **선반 · 빵판 고정** | 올려놓기만 함 | 올려놓기만 함 | 선반 가장자리 스냅 돌기 4개가 벽 홈에 걸려 들리지 않음 |
| **웹캠 케이블** | 뚜껑 구멍 (웹캠 밑에 깔림) | 바깥으로 돌림 | 받침 뒷벽 홈 → 뒤벽 고리 2개 → USB 창 |
| **긴 벽** | 2.4 mm | 2.4 mm | 윗단 바깥에 보강 턱 (휨 감소) |
| **맞는 경우** | | 원본 설계를 그대로 살리고 싶을 때 | 실제로 오래 쓸 때 |

선반은 모델마다 따로 있습니다(모델 2는 스냅 돌기 포함). 시험 조각은 [창](models/test_window.stl), [바닥](models/test_floor.stl), [바요넷](models/test_twist.stl) 세 개입니다.

> [!TIP]
> GitHub에서 STL 파일을 누르면 3D로 돌려 볼 수 있습니다. 크기와 출력 방향은 **[모델과 STL](reports/models.md)** 에 있습니다.

## 리포트 1. 꼭 고쳐야 하는 10가지

두 모델 모두에 반영했습니다.

<table>
<tr>
<td width="33%" valign="top"><h4>조립이 안 됩니다</h4>왼쪽 뚜껑 기둥 2개가 라파이의 USB/랜 포트 자리와 겹칩니다.<br><br><sub>1번 항목</sub></td>
<td width="33%" valign="top"><h4>서포트 없이 출력이 안 됩니다</h4>받침을 베드에 놓으면 케이스 바닥이 양쪽으로 약 48 mm씩 허공에 뜹니다.<br><br><sub>8번 항목</sub></td>
<td width="33%" valign="top"><h4>구멍이 맞지 않습니다</h4>라파이 고정 구멍이 규격과 7 mm 어긋나 있습니다.<br><br><sub>2번 항목</sub></td>
</tr>
</table>

| # | 문제 | 고친 방법 | 검토 |
|:---:|---|---|:---:|
| **1** | 왼쪽 뚜껑 기둥이 라파이 USB/랜 포트 자리와 겹침 | 기둥을 포트 위에서 시작하는 보스로 옮김. 모델 2는 뚜껑을 네 귀 바요넷으로 잠금 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **2** | 라파이 고정 구멍이 규격과 7 mm 어긋남 | 규격대로 다시 배치 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **3** | 빵판 위 틈이 1.2 mm라 점퍼선을 꽂을 수 없음 | 틈을 20 mm로 늘림 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **4** | 웹캠 케이블 구멍이 웹캠 밑에 깔림 | 구멍을 없애고 케이블을 바깥으로 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **5** | 삼각대 나사를 조여도 케이스가 조여지지 않음 | 너트를 케이스 안쪽에서 넣는 구조로 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **6** | LED 구멍(Ø5.5)에 LED 테두리가 걸림 | 구멍을 Ø6.4로 | <img src="docs/img/badge_hold.svg" alt="보류" height="20"> |
| **7** | 오른쪽 뚜껑 나사가 웹캠 밑에 깔림 | 웹캠 받침을 옮겨 나사 자리 확보 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **8** | 받침 때문에 케이스 바닥이 허공에 떠 서포트 없이 출력 불가 | 받침을 없애고 바닥을 평평하게 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **9** | 선반 턱이 직각 오버행이고 라파이가 들어갈 틈이 좁음 | 턱 아래를 45°로, 라파이 구간은 좁게 | <img src="docs/img/badge_match.svg" alt="일치" height="20"> |
| **10** | 뒤벽 창의 아랫변이 높아 전원 · HDMI 플러그가 걸림 | 창을 4 mm 내림 | <img src="docs/img/badge_hold.svg" alt="보류" height="20"> |

**[리포트 1 전체 보기 →](reports/1-fix.md)** 원본 수치, 교차 검토 메모, 변수까지

## 리포트 2. 고치면 나아지는 9가지

모델 2에만 반영했습니다. 모델 1은 이 항목들을 원본대로 둡니다.

- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **발열** · 바닥과 앞벽에 통풍 슬롯 추가
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **웹캠 고정** · 벨크로 스트랩 걸이 2개 추가
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **포트 창 브리지** · 떼어내는 리브로 나눠 서포트 없이 출력
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **라파이 나사 구멍** · Ø2.5 → Ø2.2(두 모델 공통), 위치 핀 추가(모델 2)
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **뚜껑 기둥** · 벽에 붙은 굵은 보스로 변경(두 모델 공통)
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **남는 케이블** · 뒤벽에 케이블 타이 고리 추가
- <img src="docs/img/badge_done.svg" alt="반영" height="20"> **웹캠 받침** · 이중 바닥 삭제
- <img src="docs/img/badge_skip.svg" alt="미반영" height="20"> **SD 카드** · 선반을 들어내야 교체 가능 (구조상 그대로)
- <img src="docs/img/badge_alt.svg" alt="대체" height="20"> **도면 표기** · 모델 하나를 기준으로 삼아 도면 간 불일치 제거

**[리포트 2 전체 보기 →](reports/2-improve.md)**

## 리포트 3. 설계 방향

- **2층 구조는 유지** · 풀사이즈 빵판을 쓰는 한 라파이 위에 선반을 얹는 구조가 가장 효율적입니다
- **높이는 112.1 → 123.1 / 125.7 mm** · 외부 받침 8 mm를 없애고 점퍼선 공간 20 mm를 확보했습니다
- **모델 2의 뚜껑은 1/4 회전 바요넷 4곳** · Junction Box Pro의 잠금 방식을 따왔습니다. 뚜껑 구멍으로 꽂은 꼭지를 90° 돌리면 걸쇠가 케이스 모서리 기둥의 턱 밑으로 들어가 뚜껑을 당겨 누릅니다

<p align="center"><img src="docs/img/twist_lock_section.png" width="55%" alt="바요넷 잠금 단면. 분홍 꼭지의 걸쇠가 회색 케이스 기둥의 턱 밑에 걸리고, 주황 뚜껑이 꼭지 머리와 기둥 사이에 눌려 있다"></p>

**[리포트 3 전체 보기 →](reports/3-direction.md)** 층별 높이, 결합 방식을 고른 근거와 레퍼런스

## 받은 뒤 할 일

1. **모델 고르기** · 원본 설계를 그대로 살리려면 모델 1, 오래 쓸 것이면 모델 2
2. **실측 4가지** · USB 포트에서 구멍까지 거리, 삼각대 나사 길이, 플러그 몸통 크기, LED 테두리 지름
3. **값이 다르면 다시 생성** · [Colab 노트북](https://colab.research.google.com/github/imjihwan/dev-work/blob/main/archive/pitect-case/model/pitect_colab.ipynb)에 실측값을 넣고 실행하면 STL이 새로 나옵니다. 다른 방법은 [파라메트릭 적용 기능](reports/parametric.md)에 있습니다
4. **시험 조각부터 출력** · 창, 바닥 조각으로 맞춤을 확인합니다
5. **본체 출력** · PETG, 레이어 0.2, 서포트 없음

**[출력 가이드 →](reports/print-guide.md)**

## 문서 목록

| 문서 | 내용 |
|---|---|
| **[리포트 1. 수정 목록](reports/1-fix.md)** | 안 고치면 안 되는 10가지. 원본 수치, 모델별 반영 내용, 교차 검토 |
| **[리포트 2. 개선 목록](reports/2-improve.md)** | 고치면 나아지는 9가지와 모델별 반영 여부 |
| **[리포트 3. 설계 방향](reports/3-direction.md)** | 층별 높이, 모델 2의 결합 방식을 고른 근거 |
| **[모델과 STL](reports/models.md)** | 두 모델 비교, STL 10개의 크기와 출력 방향 |
| **[파라메트릭 적용 기능](reports/parametric.md)** | 실측값을 넣어 STL을 다시 만드는 방법과 변수 설명 |
| **[모델 최종 검수](reports/final-check.md)** | STL 검수 결과, 검증 범위와 한계 |
| **[출력 가이드](reports/print-guide.md)** | 출력 전에 잴 값, 시험 조각, 출력과 조립 순서 |
| **[Colab 노트북](https://colab.research.google.com/github/imjihwan/dev-work/blob/main/archive/pitect-case/model/pitect_colab.ipynb)** | 설치 없이 브라우저에서 파이썬 모델을 실행. 실측값 입력, 3D 확인, STL 내려받기 |
| **[대화형 리포트](docs/index.html)** | 내려받아 브라우저로 열면 3D 미리보기를 돌려 볼 수 있는 HTML 판 |
| **[검토 원본 PDF](original/마프_3D프린팅_도면.pdf)** | 검토한 4쪽 도면 |

<p align="center"><sub>검토와 모델링 Claude · 교차 검토 Codex · 2026-11-23, 두 모델로 정리 2026-12-01</sub></p>
