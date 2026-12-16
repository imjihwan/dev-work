# NC AX CoffeeDesk · LILYGO T-Display-S3-Long

토스 프론트용 Android 런처는 [CoffeeDesk Front](front/README.md)에서 빌드하고 설치할 수 있습니다.

v4.6.13에서는 준비가 끝나면 금색 추출 시작 버튼을 한 번 누르세요. 분쇄 중에는 00:00을 표시하고 첫 주입 상태 알림부터 시간을 셉니다. [시작 화면](preview/tap-start.png)

[Team Studio 디스플레이 관리](https://xbloom-team-studio-jh.plucky-clock-3869.chatgpt.site/#display) · [설치 및 사용 안내](사용안내.md) · [화면 청소와 추출 진행](preview/CoffeeDesk-v46.png) · [메뉴 예시](preview/CoffeeDesk-v45.png) · [카운트다운과 정리 안내](preview/CoffeeDesk-v454.png) · [대기 화면 영상](preview/welcome.mp4)

이 디렉터리는 펌웨어, 기본 레시피, Android 관리 앱, 보드 전용 웹 편집기와 렌더링 도구를 포함합니다. Team Studio 웹은 상위 디렉터리에서 실행하세요. 앱과 펌웨어 빌드 결과, 서명 키, 실기기 백업 파일은 Git에 넣지 않습니다.

## 빌드

Windows PowerShell에서 이 디렉터리를 기준으로 실행합니다. Arduino CLI에 ESP32 코어 3.3.7, ArduinoJson 7.4.1, NimBLE-Arduino 2.6.0을 설치하고 아래 명령을 실행합니다.

    ./build.ps1

빌드 결과는 firmware에 생성됩니다. SHA256.txt는 v4.6.13 배포 이미지 기준입니다. 자체 빌드의 해시는 달라질 수 있으므로 빌드 설정과 대상 장치를 직접 확인한 뒤 설치하세요. 기존에 제공한 이미지를 쓰는 경우 해시를 수정하지 마세요. 설치 전에 장치 백업을 보관하세요.

갤럭시 앱은 JDK 17, Android SDK 35, Build Tools 35.0.0과 Python 3이 필요합니다. JAVA_HOME과 ANDROID_HOME을 설정한 후 실행합니다.

    ./android/build.ps1
    ./android/build.ps1 -Share

기존 앱과 동일한 서명 키가 있어야 덮어쓰기가 가능합니다. 앱 설치 없이도 Chrome에서 웹을 열어 패널 메뉴를 편집하고 시각을 동기화할 수 있습니다.

글꼴은 소스에 포함됩니다. 안내 문구 변경 후 중간 굵기 두 종류를 새로 생성하려면 Windows에 NotoSansKR-VF.ttf와 Python Pillow를 설치하고 `python tools/ui-font.py`를 실행하세요.

## 검증

C++17 환경에서 tests/packet.cpp, tests/night.cpp를 각각 실행하세요. 블루투스와 세션 테스트는 node tests/radio.cjs와 node tests/session.cjs로 생성한 C++ 파일을 각각 컴파일해 실행합니다. 모의 테스트에서는 연결을 누르기 전 접속하지 않는지, 머신 응답을 검증한 뒤 주소를 저장하는지 확인합니다. v4.6.5는 Auto에서 준비를 시작한 경우에만 Pro 전환과 추출 종료 후 Auto 복귀를 요청합니다. v4.6.6은 xBloom 이름과 J15 기종을 확인한 뒤 등록합니다. v4.6.11은 28바이트 8022 응답과 초기 전환 상태를 구분하고, 준비 중 오류가 오면 전송을 중단합니다. [자동 검증 결과와 실기기 검증 범위](QA-v4.6.11.md)를 참고하세요. tests/session.cjs는 실제 패킷 수신기와 화면 전환 코드를 함께 실행해 이 경로를 검증합니다. [가상 블루투스 연결 시험 및 결과](tests/blelab/README.md)를 참고하세요. 실물 xBloom Studio와의 연결 및 모드 전환은 아직 검증하지 못했습니다. node tests/menu.cjs로 생성한 C++ 파일은 ArduinoJson 7의 src 경로를 포함해 컴파일합니다. 기본 메뉴와 24개 메뉴, 추천 중복과 맛 설명 길이를 검증합니다. 기기 없이 브라우저에서 확인하려면 preview/S3-Long.html을 여세요. 모의 추출과 화면 전환 예시이며 실시간 시계와 블루투스는 실물 전용입니다.
