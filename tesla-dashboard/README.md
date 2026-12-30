# Tesla Model YL 계기판

LILYGO T-Display S3 Long(ESP32-S3)이 차량과 Bluetooth LE로 연결돼 속도와 배터리 잔량, 주행 가능 거리를 표시합니다. Android 휴대폰에서 네이버지도 안내도 받을 수 있습니다. 아래 화면은 시뮬레이터에서 만든 예시입니다.

![LILYGO에서 표시하는 회전 방향, 속도, 배터리와 주행 가능 거리](docs/lilygo.png)

| 보드 | 소스 | 표시 항목과 조작 |
| --- | --- | --- |
| LILYGO T-Display S3 Long · 640×180 | [lilygo](lilygo) | 기어는 중앙 상단에 고정됩니다. 좌우를 터치해 배터리, 주행거리, 외기온, 내비, 공기압, 출력·회생 중 선택합니다. 왼쪽 위 점은 휴대폰, 왼쪽 아래 점은 차량 연결 상태입니다. |

## 속도가 멈추거나 `--`가 표시될 때

속도는 마지막으로 받은 값까지만 이어서 표시합니다. 속도 필드가 한 번 빠져도 정상값의 수신 시각은 그대로 유지합니다. 2초가 지나거나 차량 연결이 끊기면 `--`로 바뀝니다. 0을 수신하면 바로 0으로 표시합니다. 보조 계기판의 값에는 지연이 있을 수 있으므로 차량의 기본 계기판을 기준으로 확인하세요.

[개선 리포트](docs/LILYGO-improvement-report.md)에 속도 표시 시험 결과와 `Drive health` 로그 판독 방법을 정리했습니다.

## Windows에서 펌웨어 준비하기

Python 가상 환경과 Windows 기본 글꼴 Bahnschrift를 사용합니다. 이 저장소의 `tesla-dashboard` 폴더에서 PowerShell을 열고 아래 순서로 실행하세요.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Set-Location lilygo
if (!(Test-Path secrets.yaml)) { Copy-Item secrets.example.yaml secrets.yaml }
..\.venv\Scripts\python.exe build.py validate
```

예시 VIN으로 설정 검사를 할 수 있습니다. 실제 빌드 전에는 `lilygo` 폴더의 로컬 파일 `secrets.yaml`에서 `vehicle_vin`을 차량의 17자리 VIN으로 바꾸세요. 따옴표 안에 대문자와 숫자로 입력하며 I, O, Q는 사용할 수 없습니다. 기존 설정이 있으면 예시 파일을 다시 복사할 필요가 없습니다.

```powershell
..\.venv\Scripts\python.exe build.py compile
# 빌드가 성공하면 COM6을 실제 보드 포트로 바꿔 실행합니다.
..\.venv\Scripts\python.exe build.py flash --port COM6
```

기본 빌드 경로는 `C:/cyldash`입니다. `TESLA_DASH_BUILD_PATH`를 지정하면 검사·생성·빌드·플래시와 시뮬레이터에 같은 경로를 사용합니다. 숫자 글꼴은 `TESLA_DASH_DIGIT_FONT`로, ESP-IDF 도구 위치는 `ESPHOME_ESP_IDF_PREFIX`로 지정할 수 있습니다. 절대 경로 사용을 권장합니다. 같은 경로를 쓰는 다른 프로젝트가 있다면 마지막으로 빌드한 펌웨어를 확인하세요. 플래시는 연결된 보드의 펌웨어를 덮어씁니다. VIN이 들어갈 수 있는 빌드 파일과 키가 포함된 기기 백업은 공유하지 마세요.

## 차량 연결

차량을 정차하고 키카드를 준비합니다. 화면 왼쪽 아래의 상태 점을 누릅니다. 차량을 찾으면 **차량 키 등록**을 선택하고 차량 화면의 안내에 따라 키카드로 승인합니다. 등록 키는 보드의 NVS에 저장됩니다. 연결 후에는 계기판의 값과 차량 화면을 대조하세요.

## 네이버지도 안내

[Android 보조 앱](naver-companion)은 네이버지도 알림에서 방향, 거리, 도착 정보를 읽어 BLE로 전달합니다. JDK 17, Gradle 8.7, Android SDK 35를 준비하고 `naver-companion`에서 `gradle assembleDebug`를 실행합니다. APK는 `app/build/outputs/apk/debug/`에 생성됩니다.

1. 휴대폰에 앱을 설치하고 **네이버지도 알림 접근 허용**을 눌러 알림 접근 권한을 켭니다.
2. **계기판 연결 시작**을 누릅니다. Android 8~11에서는 위치 권한과 위치 기능을, Android 12 이상에서는 주변 기기 권한을 확인하세요. Android 13 이상에서 보조 앱 자체 알림을 거절해도 연결을 시작할 수 있습니다.
3. 계기판의 좌우 표시 항목 중 하나를 **내비**로 선택하고 네이버지도에서 경로 안내를 시작합니다.

왼쪽 위 점이 빨간색이면 미연결, 파란색이면 안내 대기, 초록색이면 안내 수신 중입니다. 검색에 실패하면 3~60초 간격으로 재시도합니다. **계기판 연결 시작**을 다시 누르면 대기를 줄일 수 있습니다. 반복 검색은 30초에 최대 5회로 제한합니다.

계기판은 다음 안내 지점까지의 거리, 도로명, 방향 아이콘, 목적지까지 남은 거리·시간과 도착 예정 시각을 표시합니다. 남은 시간과 도착 시각이 모두 있으면 1분마다 번갈아 표시합니다. 단속카메라 위치, 제한속도, 카메라 경고음은 전송하지 않습니다.

방향 아이콘과 도착 정보는 네이버지도 알림의 추가 필드에 의존합니다. 휴대폰과 앱 버전에 따라 표시되는 항목이 달라질 수 있습니다. 내비 BLE는 현재 서비스 UUID를 기준으로 연결하며 승인한 단말만 허용하는 기능이 없습니다.

## 검증

`lilygo` 폴더에서 실행합니다. `build.py generate`는 예시 VIN으로도 화면 글꼴과 C++를 생성합니다. `test_component.py`는 전체 빌드로 내려받은 nanopb 헤더 또는 `NANOPB_DIR`이 가리키는 nanopb 0.4.9.1 소스 폴더가 필요합니다.

```powershell
..\.venv\Scripts\python.exe build.py generate
..\.venv\Scripts\python.exe simulator/run.py
Get-ChildItem simulator/test_*.py | ForEach-Object { ..\.venv\Scripts\python.exe $_.FullName }
```

`test_polling.py`는 펌웨어의 폴링 헤더를 직접 컴파일합니다. `test_generated.py`는 생성된 `src/main.cpp`를 검사합니다. `test_connection.py`와 `test_vin.py`는 BLE 등록 실패와 VIN 입력·출력 처리를 검증합니다. `simulator/run.py`는 글리프와 속도 변화, 화면과 터치 영역, 만료를 검사합니다. Android 검증은 `naver-companion`에서 `gradle assembleDebug testDebugUnitTest lintDebug`로 실행하세요. 실제 차량 통신과 물리적인 터치 동작은 별도로 확인해야 합니다.

## 출처와 라이선스

- 차량 연동은 [esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble)과 [tesla-ble 6.2.0](https://github.com/yoziru/tesla-ble)을 바탕으로 구현했습니다. [AGPL-3.0](LICENSE)과 `lilygo/protocol/tesla-ble`에 있는 LICENSE 및 NOTICE를 참고하세요.
- Pretendard와 Russo One은 `lilygo/fonts` 폴더에 해당 라이선스와 함께 포함했습니다. Windows 글꼴은 설치된 파일을 참조합니다.
- 보드 자료는 [LILYGO](https://github.com/Xinyuan-LilyGO/T-Display-S3-Long)에서 확인할 수 있습니다.
