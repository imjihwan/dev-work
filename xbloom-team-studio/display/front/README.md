# CoffeeDesk Front 1.9.5

토스 프론트에서 xBloom Studio를 직접 제어하는 Android 홈 앱입니다. 기기 안에 레시피 8개를 저장하며 BLE로 머신과 통신합니다. 별도 서버나 회사 Wi-Fi가 필요 없습니다.

![원두 선택, 레시피 목록, 준비물 확인](Selection.png)

## 사용

- 대기 화면을 터치해 원두, 핫 또는 아이스, 레시피를 고릅니다. 목록은 위아래로 스크롤하거나 하단 더 보기 버튼으로 이동할 수 있습니다.
- 상단 NC AX 로고를 짧게 누르면 대기 화면으로 돌아갑니다. 대기 화면 또는 선택 화면의 로고를 3초간 누르고 떼면 관리 설정을 엽니다.
- 손가락을 댄 위치에 선택한 메뉴 색으로 표시가 나타납니다. 드래그하면 표시가 취소됩니다. 운영체제에서 동작 줄이기를 사용하는 경우 확대와 전환 효과를 생략합니다.
- 준비 완료 후 추출 시작을 한 번 누릅니다. 추출 시간은 첫 물 주입부터 계산합니다. 추출 중지는 화면 전환을 기다리지 않고 처리합니다.
- 지원 기기의 IC 또는 NFC 이벤트는 모의 결제 팝업과 음성 효과를 재생합니다. 실제 승인이나 청구는 없으며 카드 내용을 보관하지 않습니다.

[터치 애니메이션 영상](Touch-Front.mp4) · [설치와 머신 등록](사용안내.md) · [추출 과정 미리보기](Extraction.png) · [터치 및 화면 검토](UX검토.md)

## 연결 진단

관리 설정 → 연결 기록 보기 · 공유에서 최근 연결 기록을 확인하거나 휴대폰으로 TXT 파일을 전송할 수 있습니다. 공유 대상에는 선택한 파일의 읽기 권한만 부여합니다. [진단 기록 전송 방법](사용안내.md)을 참고하세요.

## 핫스팟 업데이트

1.9.0부터 관리 설정 → 업데이트에서 갤럭시 핫스팟 연결, 새 버전 확인, 다운로드 및 설치 승인을 진행할 수 있습니다. 1.8.1 이하 기기에는 처음 한 번 APK를 직접 설치하세요. [사용 절차](사용안내.md)를 참고하세요.

배포 시 AndroidManifest.xml의 versionName과 versionCode를 함께 올리고 기존 서명 키로 빌드합니다. GitHub 공개 정식 릴리스에 태그 `coffeedesk-front-v1.9.5` 형식과 파일명 `CoffeeDesk-Front.apk`를 사용합니다. 릴리스 본문 앞 280자가 표시됩니다. 개인 공유 링크, 개인 레시피, 키 파일은 게시하지 마세요. 초안 상태에서 APK를 첨부하고 서명과 SHA-256을 검증한 뒤 공개합니다.

앱은 imjihwan/dev-work의 최근 릴리스 최대 100개 중 해당 태그의 가장 높은 정식 버전을 선택합니다. 패키지 이름, 버전 이름, 증가한 버전 코드, 설치된 앱과 동일한 서명자, GitHub가 제공하는 크기와 SHA-256을 검사합니다. 별도 토큰은 필요하지 않습니다. 허용된 GitHub HTTPS 주소로만 접속하며 WebView는 네트워크에 접근할 수 없습니다.

## 빌드

Windows PowerShell 7, Node.js, JDK 17, Android SDK Platform 35와 Build Tools 35.0.0이 필요합니다. JAVA_HOME과 ANDROID_HOME을 지정한 뒤 이 폴더에서 실행합니다.

    ./build.ps1
    ./Install-Front.ps1

빌드 스크립트가 SUNMI PayLib 2.0.42를 내려받아 체크섬을 확인합니다. 로컬 사본이 있다면 `-PayLib` 인수로 해당 AAR 경로를 지정하세요. 서명 키와 설치 파일은 로컬에서 생성합니다. 기존 설치를 유지하려면 같은 키로 빌드해야 합니다. 공개 메뉴에는 추출 설정을 포함하고 계정 공유 링크는 제외했습니다.

## 검증

브라우저 검사는 Chrome과 Node.js용 Playwright가 필요합니다. 다음 명령은 실제 머신에 명령을 보내지 않습니다.

    node bundle.cjs build/assets
    node test/update.cjs build/assets
    node test/motion.cjs build/assets
    node test/card-reader.cjs
    node test/card.cjs build/assets
    node test/flows.cjs build/assets
    node test/list.cjs build/assets
    node test/packed.cjs build/assets
    node test/readouts.cjs build/assets
    ./test/RunRadio.ps1
    ./test/RunRelease.ps1

RunRelease.ps1은 빌드된 APK와 SHA256.txt를 사용하고 테스트용 JSON 라이브러리를 내려받아 해시를 검사합니다. 공개 배포 후에는 -Mode download로 실제 GitHub 파일과 로컬 빌드가 같은지 확인할 수 있습니다.

실물 머신과의 추출, 중지 및 모드 복귀는 설치 환경에서 별도 확인해야 합니다.

### 가상 머신으로 최초 등록 중 신호 손실 재현

Android 13 에뮬레이터와 netsim을 시작하고 앱을 설치합니다. Python 환경에 bumble 0.0.236과 Android netsim 전송에 필요한 grpcio, protobuf를 설치합니다. 전용 임시 폴더의 제어 파일을 사용합니다.

    python test/virtual_studio.py <제어_파일_경로>

1. 등록 정보가 없는 앱의 관리 설정에서 머신 찾기를 눌러 XBLOOM LAB을 찾습니다.
2. 제어 파일에 away를 쓰고 광고가 멈추면 3초 이내에 목록에서 가상 머신을 한 번 선택합니다.
3. 54초 후 같은 파일에 normal을 씁니다. 추가 터치 없이 연결되고 8100 요청에 대한 Studio 기종 확인이 완료되어야 합니다. 1.9.1에서는 이 시점에 재시도가 끝나 있었습니다.
4. 연결 후 drop을 쓰면 연결을 한 번 끊습니다. 앱이 저장된 머신에 자동으로 다시 연결되는지 확인합니다.
5. 등록 해제 후 wrong을 쓰고 재등록하면 다른 기종 응답으로 인해 C8이 표시되어야 합니다. stop을 쓰면 가상 머신이 종료됩니다.

가상 머신은 기기 정보 요청만 처리합니다. 실제 커피 머신과 통신하지 않습니다.

### 신호가 계속 잡히지만 연결되지 않는 경우

가상 머신을 시작하기 전에 제어 파일에 blocked를 씁니다. 빈 허용 목록을 사용해 검색은 허용하고 연결은 받아들이지 않습니다. 관리 설정에서 XBLOOM LAB을 한 번 선택합니다. 1.9.2에서는 직접 연결과 자동 연결이 반복됩니다. 1.9.5에서는 두 번의 연결 실패 후 미등록 상태로 돌아가고 추가 시도가 없어야 합니다. 등록 도중 차단을 해제하려면 away로 광고를 중지한 다음 unavailable이 출력되면 normal로 다시 시작합니다. Android의 오류 코드와 응답 시점은 장치에 따라 달라질 수 있습니다.

### 짧은 광고 구간에서 재연결 확인

가상 머신을 normal로 시작하고 목록에 나타난 뒤 제어 파일에 away를 씁니다. 4초 뒤 목록에서 선택하고 신호를 다시 검색하는 동안 window를 씁니다. 가상 머신은 45~55ms 간격으로 320ms 동안 광고합니다. 이 값은 테스트 조건이며 실제 Studio의 광고 주기를 나타내지 않습니다. 1.9.4는 스캔을 종료한 뒤 최소 350ms를 기다립니다. 1.9.5는 새 신호를 받으면 같은 기기로 즉시 직접 연결합니다. window ended 1과 VERIFIED Studio를 확인합니다. 연결을 종료하면 normal로 되돌립니다.
