# Tesla Model YL 계기판 개선 리포트

**유지 대상**　LILYGO T-Display S3 Long (640 × 180) · 네이버지도 연동 Android 앱

**검토 기준**　2026-12-30 · [imjihwan/dev-work · main · d5ccb52](https://github.com/imjihwan/dev-work/tree/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard)

**다음 배포에서는 배터리 정보가 사라지는 문제와 BLE 연결 판정을 먼저 수정하는 것을 권장합니다.** 모의 시험에서 주행 응답이 500ms씩 걸리면 3분간 속도를 360회 요청하는 동안 배터리를 한 번도 다시 요청하지 않았습니다. 임시 수정안에서는 배터리 조회가 5회로 회복됐고 주행 요청의 최대 간격은 600ms였습니다.

LILYGO가 유일한 지원 보드입니다. AMOLED 지원 종료와 관련 문서 정리는 완료됐습니다. 아래 네 가지 개선안은 아직 제품 코드에 적용하지 않았습니다.

## 1. 권장 작업 순서

| 순서 | 작업 | 현재 확인한 영향 | 완료 기준 |
|---|---|---|---|
| 1 | 주행·보조 조회 순서 수정 | 속도만 갱신되고 배터리·주행 가능 거리가 사라질 수 있음 | 지연 시험 10개와 기존 폴링 테스트 통과 |
| 2 | BLE 연결 완료 조건 강화 | 쓰기 준비가 안 돼도 연결 완료로 표시됨 | 송신 준비 전 연결 완료 0건, 정상 재연결 후 데이터 수신 |
| 3 | VIN 검증과 로그 보호 | 짧은 값이 설정 검사를 통과하고 정상 길이의 값은 로그에 노출됨 | 잘못된 길이 거부, 검증 로그에 전체 VIN 미출력 |
| 4 | Android 권한 처리와 거리 표시 수정 | 기기별 검색 실패 가능성, 한글 거리 단위 누락 | 권한 허용·거절·재시도 검증, 거리 표기 4종 정상 표시 |

## 2. 주행 정보가 계속 들어오는데 배터리가 사라지는 이유

### 재현 결과

실제 `dashboard_update()`와 모의 차량을 사용했습니다. 초기 연결 조회를 제외하고 180초 동안 100ms마다 함수를 실행했습니다. 보조 응답은 100ms로 고정했고 외기온과 타이어 공기압을 모두 요청하도록 했습니다. 표의 숫자는 모의 차량의 각 조회 함수를 호출한 횟수입니다.

| 주행 응답 지연 | 주행 | 차량 상태 | 배터리·거리 | 외기온 | 공기압 | 판정 |
|---|---:|---:|---:|---:|---:|---|
| 100·300·400ms 각각 | 360 | 35 | 5 | 5 | 5 | 통과 |
| 401·450·500ms 각각 | 360 | 0 | 0 | 0 | 0 | **실패** |
| 550·600ms 각각 | 300 | 0 | 0 | 0 | 0 | **실패** |
| 601·700ms 각각 | 250 | 33 | 5 | 5 | 5 | 통과 |

[주기적 조회 함수](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/components/tesla_ble_vehicle/tesla_ble_vehicle.cpp#L227-L272)는 응답을 기다리는 동안 새 요청을 보내지 않습니다. 큐가 비었을 때 이전 주행 요청으로부터 500ms 이상 700ms 미만이 지났으면, 이미 주행을 네 번 연속 조회했더라도 주행을 다시 선택합니다. 이 조건이 반복되면 보조 조회가 멈추고 [화면은 마지막 배터리 값을 65초 후 만료 처리합니다](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard_render.h#L193-L211).

예를 들어 401ms에 응답이 와도 100ms 간격으로 실행되는 함수는 500ms에야 응답을 확인합니다. 601ms 응답은 700ms에 확인하므로 주행 우선 조건에서 벗어납니다. 실제 기기에서는 실행 간격과 통신 지연이 달라질 수 있습니다.

### 검증한 수정안

400ms 안에 보조 조회 기회가 생기면 연속 횟수를 초기화합니다. 그 기회가 네 번 연속 없었다면 갱신 시각이 지난 보조 항목 하나를 먼저 조회합니다. 기존의 700ms 조건만 삭제했을 때는 주행 요청 간격을 1,200ms 이내로 유지하는 기존 시험이 실패했습니다.

```diff
-  if (!dash_last_poll_drive || (now - dash_drive_poll_at >= 500 && (dash_drive_streak < 4 || now - dash_drive_poll_at < 700))) {
+  if (!dash_last_poll_drive || (now - dash_drive_poll_at >= 500 && dash_drive_streak < 4)) {
     if (now - dash_drive_poll_at >= 500) poll_drive();
     return;
   }
   const uint32_t drive_age = now - dash_drive_poll_at;
   if (drive_age > 400 && drive_age < 500) return;
+  if (drive_age <= 400) dash_drive_streak = 0;
```

| 주행 응답 500ms, 3분 기준 | 원본 | 임시 수정안 |
|---|---:|---:|
| 주행 요청 | 360회 | 350회 |
| 차량 상태 요청 | 0회 | 33회 |
| 배터리·외기온·공기압 요청 | 각각 0회 | 각각 5회 |
| 주행 요청 사이 최대 간격 | 500ms | 600ms |
| 전체 지연 시험 통과 | 5 / 10 | 10 / 10 |

**남은 검증**　이 시험은 요청 시점을 측정합니다. 실제 속도 표시의 유효성은 마지막 정상 응답을 받은 시각에 달려 있습니다. 주행과 보조 응답이 동시에 느려지는 상황에서 수신 간격을 측정하고, [2초 이상 지난 속도는 화면에서 숨기는 동작](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard_render.h#L275-L299)도 함께 유지해야 합니다.

## 3. BLE 연결 완료와 데이터 수신을 구분해야 합니다

**모의 이벤트에서 재현했습니다.** 읽기 특성이 있으면 알림 등록부터 요청합니다. 이후 쓰기 특성을 찾지 못해도 앞선 알림 등록의 성공 이벤트가 도착하면 `write_handle_ == 0`인 상태로 `ESTABLISHED`가 됩니다. 송신 큐는 대기하고, 차량 객체가 연결 상태인 동안 재연결 타이머도 초기화됩니다.

[연결 이벤트 처리](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/components/tesla_ble_vehicle/tesla_ble_vehicle.cpp#L934-L970) · [송신 큐](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/components/tesla_ble_vehicle/adapters.cpp#L76-L86) · [재연결 정책](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/components/tesla_ble_vehicle/connection_reset_policy.h#L41-L56)

1. 서비스 검색이 성공하고 읽기·쓰기 핸들이 모두 유효한 경우에만 알림 등록을 요청합니다.
2. 알림 등록 성공 시 현재 연결에서 요청한 등록인지, 두 핸들이 여전히 유효한지 다시 확인합니다. 실패 시 핸들을 비우고 기존 재연결 경로로 복귀합니다.
3. 연결 화면에서 BLE 준비 상태와 유효한 주행 데이터 수신 상태를 구분합니다. [현재 연결 화면](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard_render.h#L319-L329)은 속도 값이 비어 있어도 최근 응답 시각만으로 연결 문구를 표시할 수 있습니다.

**통과 조건**　쓰기 특성 누락, 알림 등록 실패, 연결 해제 뒤 늦게 도착한 성공 이벤트에서는 연결 완료 처리가 실행되지 않아야 합니다. 다음 정상 연결에서는 최초 상태·주행·배터리 요청이 한 번씩 시작되고, 응답에 따라 화면이 갱신돼야 합니다.

## 4. VIN 검증과 빌드 로그

**가상 VIN으로 재현했습니다.** `build.py validate`에서 설정 필드는 가려졌지만 BLE 검색 람다에 17자리 값 전체가 출력됐습니다. 8자리 `SHORT123`도 검사를 통과했습니다. 길이가 잘못되면 광고 이름 생성 함수가 빈 문자열을 반환해 이름이 없는 광고가 비교 조건을 통과할 수 있습니다.

- [컴포넌트 설정](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/components/tesla_ble_vehicle/__init__.py#L310-L318)에서 길이와 허용 문자를 검사합니다. 예시 VIN은 설정 검사에서 허용하고 실제 컴파일에서는 거부합니다.
- [검색 람다](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard.yaml#L64-L93)에 VIN을 직접 삽입하는 대신 컴포넌트 내부에서 검색 이름을 한 번만 계산합니다. 예상 이름이 비어 있으면 주소를 갱신하지 않습니다.
- [클라이언트 경고](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/protocol/tesla-ble/src/client.cpp#L147-L152)에서도 입력값을 제거합니다. 성공·실패 로그에 테스트 VIN이 남지 않는지 확인합니다.

**통과 조건**　16자리와 18자리 입력은 거부하고, 정상 형식의 가상 VIN은 통과시킵니다. 예시 값으로는 펌웨어를 만들 수 없어야 합니다. 로그 검사와 별도로 VIN이 포함될 수 있는 빌드 산출물은 공개 배포에서 제외합니다.

## 5. 네이버지도 연동

### Android 권한 처리

[앱 시작 코드](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/naver-companion/app/src/main/java/dev/yldash/naver/MainActivity.java#L23-L30)와 [권한 선언](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/naver-companion/app/src/main/AndroidManifest.xml#L1-L9)을 Android 공식 문서와 대조했습니다. 실제 단말 동작은 확인 전입니다.

| 대상 | 수정할 동작 | 단말에서 확인할 결과 |
|---|---|---|
| Android 8~11 | BLE 검색 전에 위치 권한을 요청합니다. [Bluetooth 권한 문서](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions) | 새 설치 후 권한을 허용하면 검색이 시작되고 거절하면 재시도 방법이 표시됨 |
| Android 12 이상 | 권한 콜백의 첫 결과만 확인하는 부분을 고쳐 검색·연결 권한을 모두 검사합니다. | 필요한 권한이 없을 때 요청창이 반복되지 않음 |
| Android 13 이상 | 앱 자체 알림 표시 권한과 네이버지도 알림 읽기 권한을 구분합니다. 포그라운드 서비스 알림은 계속 생성합니다. [알림 권한 문서](https://developer.android.com/develop/ui/compose/notifications/notification-permission) | BLE 권한이 있으면 앱 자체 알림 표시를 거절해도 연결 시작 가능 |

### 거리 단위 표시

[Android 파서](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/naver-companion/app/src/main/java/dev/yldash/naver/NaverListener.java#L19-L38)는 한글 단위와 쉼표를 허용합니다. [계기판의 거리 표시](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard_render.h#L184-L191)에 쓰는 [font_detail](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/dashboard.yaml#L315-L319)에는 해당 글자가 없습니다. 생성한 글꼴로 시험한 결과 `300 m`는 정상이고 나머지 세 입력에서 `MISSING_GLYPH`가 발생했습니다.

전송 전에 한글 단위를 `m`, `km`로 통일하고 거리 글꼴에 쉼표를 추가합니다. 아래 표기를 모두 렌더링해 글자 누락과 잘림이 없는지 검사합니다.

| 수신 예시 | 권장 표시 |
|---|---|
| `300 m` | `300 m` |
| `300미터` | `300 m` |
| `1.5킬로미터` | `1.5 km` |
| `1,200 m` | `1,200 m` |

## 6. LILYGO 단독 지원 전환 완료

[지원 종료 커밋 d5ccb52](https://github.com/imjihwan/dev-work/commit/d5ccb52ec811c544dd7cc34f045d54d6390955b0)에서 AMOLED 관련 파일 99개와 화면 이미지 1개를 삭제했습니다. [저장소 소개](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/README.md#L18-L21)와 [프로젝트 설치 안내](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/README.md#L1-L60)도 LILYGO 기준으로 정리됐습니다.

검토 당시 커밋인 [6dc9ec8](https://github.com/imjihwan/dev-work/tree/6dc9ec88bb3d761db43920f05766b6aa71c1591b/tesla-dashboard)과 비교해 LILYGO 펌웨어와 Android 앱 소스가 동일함을 확인했습니다. 다음 배포 전에는 새 체크아웃에서 LILYGO 빌드와 Android 앱 연동을 확인합니다.

## 7. 검증 기록과 재현 방법

| 구분 | 이번 검토에서 확인한 범위 |
|---|---|
| 설정과 소스 생성 | ESPHome 2026.9.1, 예시 VIN으로 설정 검사와 C++ 생성 통과 |
| 기존 자동 테스트 | 응답 기한·컴포넌트·폴링·전송 테스트 4개 통과 |
| 기존 화면 시뮬레이터 | 기본 48장면에서 텍스트 잘림·겹침 없음 |
| 추가 시험 | 지연 10조건, 쓰기 특성 누락, VIN 출력·길이, 거리 글꼴 검사 |
| 미검증 | 전체 펌웨어 컴파일과 플래시, 실차 BLE·터치, APK 빌드 및 Android 단말 동작 |

검토용 복사본에서 빌드 산출물 경로를 분리했고 프로젝트 지정 버전인 nanopb 0.4.9.1을 사용했습니다. 실차 VIN과 키는 사용하지 않았습니다.

<details>
<summary><strong>주행 지연 10조건을 기존 테스트에서 재현하는 코드</strong></summary>

[lilygo/simulator/test_polling.py](https://github.com/imjihwan/dev-work/blob/d5ccb52ec811c544dd7cc34f045d54d6390955b0/tesla-dashboard/lilygo/simulator/test_polling.py#L28-L54)의 C++ 문자열에서 `int main(){` 바로 다음에 아래 코드를 넣습니다. 기존 모의 차량을 그대로 사용합니다. D는 주행, V는 차량 상태, C는 배터리, T는 외기온, P는 공기압입니다. `maxD`는 주행 요청 사이 최대 간격을 ms로 나타냅니다.

```cpp
bool passed = true;
for (uint32_t delay : {100U, 300U, 400U, 401U, 450U, 500U, 550U, 600U, 601U, 700U}) {
  TeslaBLEVehicle car;
  car.dash_want_temperature = car.dash_want_tpms = true;
  car.dash_drive_poll_at = car.dash_status_poll_at = car.dash_charge_poll_at = 1000;
  car.dash_temp_poll_at = car.dash_tpms_poll_at = 1000;
  auto &v = *car.vehicle_;
  uint32_t ready = 0, last[5] = {1000, 1000, 1000, 1000, 1000}, gap[5] = {};
  int n[5] = {};
  for (tick = 1100; tick <= 181000; tick += 100) {
    v.pending = tick < ready;
    auto before = v.calls.size();
    car.dashboard_update();
    if (v.calls.size() == before) continue;
    assert(!v.pending && v.calls.size() == before + 1);
    auto i = std::string("DVCTP").find(v.calls.back());
    assert(i < 5);
    ++n[i];
    gap[i] = std::max(gap[i], tick - last[i]);
    last[i] = tick;
    ready = tick + (i == 0 ? delay : 100U);
  }
  for (int i = 0; i < 5; ++i) gap[i] = std::max(gap[i], 181000U - last[i]);
  bool ok = gap[0] < 2000 && n[1] > 0 && std::max({gap[2], gap[3], gap[4]}) < 65000;
  std::fprintf(stderr, "%u ms: D=%d V=%d C=%d T=%d P=%d maxD=%u %s\n",
      delay, n[0], n[1], n[2], n[3], n[4], gap[0], ok ? "PASS" : "FAIL");
  passed &= ok;
}
assert(passed);
```

프로젝트 가상 환경과 LILYGO의 생성 파일이 준비된 상태에서 `tesla-dashboard` 폴더를 기준으로 실행합니다. 기존 테스트 후반부는 `C:/cyldash/src/main.cpp`도 검사합니다.

```powershell
.\.venv\Scripts\python.exe .\lilygo\simulator\test_polling.py
```

원본에서는 401·450·500·550·600ms가 실패하고 마지막 `assert(passed)`에서 종료됩니다. 2절 수정안을 적용한 임시 복사본에서는 10조건과 뒤따르는 기존 검사까지 통과했습니다.

</details>
