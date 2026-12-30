# Tesla Model YL 계기판

ESP32-S3 보드가 차량과 Bluetooth LE로 연결돼 속도와 배터리 잔량, 주행 가능 거리를 표시합니다. LILYGO 모델은 Android 휴대폰에서 네이버지도 안내도 받을 수 있습니다. 아래 화면은 시뮬레이터에서 만든 예시입니다.

![LILYGO에서 표시하는 회전 방향, 속도, 배터리와 주행 가능 거리](docs/lilygo.png)

| 보드 | 소스 | 표시 항목과 조작 |
| --- | --- | --- |
| LILYGO T-Display S3 Long · 640×180 | [lilygo](lilygo) | 좌우를 터치해 기어, 배터리, 주행거리, 외기온, 내비, 공기압, 출력·회생 중 선택합니다. 왼쪽 위 점은 휴대폰, 왼쪽 아래 점은 차량 연결 상태입니다. |
| Waveshare ESP32-S3-Touch-AMOLED-2.16 · 480×480 | [amoled](amoled) | 상단에는 기기 배터리, 하단에는 차량 배터리와 주행 가능 거리를 표시합니다. 오른쪽 아래 점을 누르면 차량 연결 화면이 열립니다. |

<img src="docs/amoled.png" alt="AMOLED 속도와 두 배터리 표시" width="300">

## Windows에서 펌웨어 준비하기

Python 가상 환경과 Windows 기본 글꼴 Bahnschrift를 사용합니다. 이 저장소의 `tesla-dashboard` 폴더에서 PowerShell을 열고 보드에 맞게 폴더를 선택하세요. 두 보드는 펌웨어를 서로 바꿔 쓸 수 없습니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Set-Location lilygo   # Waveshare ESP32-S3 보드는 amoled 선택
if (!(Test-Path secrets.yaml)) { Copy-Item secrets.example.yaml secrets.yaml }
..\.venv\Scripts\python.exe build.py validate
```

예시 VIN으로 설정 검사를 할 수 있습니다. 실제 빌드 전에는 해당 보드의 로컬 파일 `secrets.yaml`에서 `vehicle_vin`을 차량의 17자리 VIN으로 바꾸세요. 기존 설정이 있으면 예시 파일을 다시 복사할 필요가 없습니다.

```powershell
..\.venv\Scripts\python.exe build.py compile
# 빌드가 성공하면 COM6을 실제 보드 포트로 바꿔 실행합니다.
..\.venv\Scripts\python.exe build.py flash --port COM6
```

빌드 경로는 LILYGO가 `C:/cyldash`, Waveshare가 `C:/cylamo`입니다. 같은 경로를 쓰는 다른 프로젝트가 있다면 마지막으로 빌드한 펌웨어를 확인하세요. 플래시는 연결된 보드의 펌웨어를 덮어씁니다. VIN이 들어갈 수 있는 빌드 파일과 키가 포함된 기기 백업은 공유하지 마세요.

## 차량 연결

차량을 정차하고 키카드를 준비합니다. LILYGO는 왼쪽 아래, AMOLED는 오른쪽 아래의 상태 점을 누릅니다. 차량을 찾으면 **차량 키 등록**을 선택하고 차량 화면의 안내에 따라 키카드로 승인합니다. 등록 키는 보드의 NVS에 저장됩니다. 연결 후에는 계기판의 값과 차량 화면을 대조하세요.

## 네이버지도 안내 · LILYGO 전용

[Android 보조 앱](naver-companion)은 네이버지도 알림에서 방향, 거리, 도착 정보를 읽어 BLE로 전달합니다. JDK 17, Gradle 8.7, Android SDK 35를 준비하고 `naver-companion`에서 `gradle assembleDebug`를 실행합니다. APK는 `app/build/outputs/apk/debug/`에 생성됩니다.

1. 휴대폰에 앱을 설치하고 **네이버지도 알림 접근 허용**을 눌러 알림 접근 권한을 켭니다.
2. **계기판 연결 시작**을 누르고 주변 기기 권한을 허용합니다.
3. 계기판의 좌우 표시 항목 중 하나를 **내비**로 선택하고 네이버지도에서 경로 안내를 시작합니다.

왼쪽 위 점이 빨간색이면 미연결, 파란색이면 안내 대기, 초록색이면 안내 수신 중입니다. 네이버지도 알림 내용이 바뀌면 표시되는 항목이 달라질 수 있습니다.

## 검증

각 보드의 펌웨어를 빌드한 뒤 해당 보드 폴더에서 실행합니다. 시뮬레이터는 빌드가 생성한 글꼴 데이터와 계기판 렌더러를 사용합니다.

```powershell
..\.venv\Scripts\python.exe simulator/run.py
# LILYGO에서만 추가 실행
Get-ChildItem simulator/test_*.py | ForEach-Object { ..\.venv\Scripts\python.exe $_.FullName }
```

시뮬레이션은 화면과 터치 영역, 데이터 만료 등을 검사합니다. 실제 차량 통신과 물리적인 터치 동작은 별도로 확인해야 합니다.

## 출처와 라이선스

- 차량 연동은 [esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble)과 [tesla-ble 6.2.0](https://github.com/yoziru/tesla-ble)을 바탕으로 구현했습니다. [AGPL-3.0](LICENSE)과 각 보드의 `protocol/tesla-ble`에 있는 LICENSE 및 NOTICE를 참고하세요.
- Pretendard와 Russo One은 각 보드의 `fonts` 폴더에 해당 라이선스와 함께 포함했습니다. Windows 글꼴은 설치된 파일을 참조합니다.
- 보드 자료는 [LILYGO](https://github.com/Xinyuan-LilyGO/T-Display-S3-Long)와 [Waveshare](https://docs.waveshare.com/ESP32-S3-Touch-AMOLED-2.16)에서 확인할 수 있습니다.
