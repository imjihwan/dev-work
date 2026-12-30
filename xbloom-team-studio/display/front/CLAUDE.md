# CoffeeDesk Front 검수 가이드

대상은 토스 프론트용 Android 런처 `kr.ncax.front`다. 웹 서버와 LILYGO 펌웨어는 실행할 필요가 없다. 아래 예시는 **2.1.8 → 2.1.9**다. 다른 버전에서는 비교 태그, 버전 코드, 배포 파일명을 대상에 맞춘다.

## 2.1.13 물통과 분쇄 안내 검수

- 2.1.12와 2.1.13(버전 코드 50)을 비교한다. `guide`에서 기본 첫 단계와 물 부족 상태에 각각 물통 확인과 보충 영상이 표시되는지 확인한다.
- `Test`, `TestRadio`, `response`에서 시작 응답이 늦거나 분쇄도 조절이 길어져도 시작 명령을 반복하지 않는지 확인한다. 분쇄 시작·종료와 첫 주입을 구분하고 실제 오류와 연결 끊김 안내는 유지한다.

## 2.1.12 후속 검수

[2.1.11 대조표](검수대조-2.1.11.md)의 미수정 항목을 대상으로 한다. [변경분](https://github.com/imjihwan/dev-work/compare/coffeedesk-front-v2.1.11...coffeedesk-front-v2.1.12)과 버전 코드 49의 APK에서 아래를 확인한다. 테스트 이름은 test 폴더 기준이다.

| 항목 | 확인 방법과 기대 결과 |
|---|---|
| 2 | Test.java에서 추출 중 단절, 3초 뒤 신원 확인과 상태 16, 105초 뒤 36을 입력한다. 최초 주입 시각을 유지하고 완료한다. 30초 초과, 역행한 분쇄 상태, 오류, 중지 후에는 자동 복구하지 않는다. TestRadio.java에서 신원 확인 전 진행 신호와 이전 연결의 응답을 무시하고 새 연결에서는 8100만 보낸다. alerts.cjs로 잠긴 대기 화면에서 추출 화면 복귀와 중지 버튼을 확인한다. |
| 5·6 | packed.cjs와 flows.cjs에서 시작 직전 필터, 원두량, 컵을 확인한다. guide.cjs에서 15, 40517, 8203 후 재준비 시 드리퍼를 비우기 전에는 정보 화면으로 전환해도 준비 명령을 보낼 수 없어야 한다. |
| 7·8 | Test.java에서 상태 12 또는 빈 물통 신호 뒤 1·65와 36을 구분한다. alerts.cjs에서 결과 확인 안내를 검사한다. 시작 전 준비 취소 및 30초 경과는 실제 추출 중지와 구분한다. |
| 9·10 | flows.cjs에서 최근 추출이 있는 11가지 화면의 세로 넘침과 전체 보기의 핫·아이스 건수를 확인한다. card.cjs에서 모의 결제 안내를 확인한다. |
| P3 | packed.cjs에서 한국 시간 2027년 2월 9일 23시 59분 59초와 다음 날 0시를 비교한다. 새해 사진 3장 순환에서 커피잔으로 전환된다. gallery.cjs 기본 및 front 두 모드의 원두 선택 화면도 확인한다. |

실제 머신의 응답 순서와 물리 중지 시점, 실기기 WebView의 미디어 재생, 카드 리더는 모의 검사와 구분해 기록한다.

## 2.1.11 경로와 연속 터치 검수

- 2.1.10과 2.1.11(버전 코드 48)을 비교한다. 압축을 풀기 **전에** `./test/CheckAssets.ps1 -Apk $apk`를 실행한다. 경로에 역슬래시가 하나라도 들어가거나 필수 항목이 빠지면 실패다. Windows에서 압축을 풀면 역슬래시가 정상 경로로 변환되어 오류를 놓칠 수 있다. 기존 2.1.10에는 34개가 있고 2.1.11에는 없어야 한다.
- `test/response.cjs`는 3개 크기에서 준비 회신 40ms와 탭 간격 100·200·300ms를 모의한다. 준비 1회, 취소 0회가 기준이다. 최근 추출 좌우를 120·250ms 간격으로 다시 누르면 준비 명령 0회, 첫 단계 유지가 기준이다. 시작 후 추출 중지는 즉시 가능해야 한다.
- [2.1.9 독립 검수 의견](https://github.com/imjihwan/dev-work/blob/a2e2befb0016c585b638d58aebaf638491ce655f/xbloom-team-studio/display/front/검수의견-2.1.9.md) 중 연결이 끊긴 작업의 완료 판정은 기존 정책을 유지한다. 동일한 머신에 재연결됐다는 사실만으로 같은 추출이 계속됐다고 가정하지 않는다.

## 2.1.10 대기 화면 추가 검수

- 비교 태그는 `coffeedesk-front-v2.1.9`와 `coffeedesk-front-v2.1.10`이다. 버전 코드는 47이다. 아래 2.1.9 예제의 파일명과 태그는 대상에 맞게 교체한다. APK 자체 해시는 해당 릴리스의 값을 사용한다.
- `test/packed.cjs`는 세로·가로 사진 선택, 전환 중간과 한 바퀴 뒤의 불투명도, 로고와 시작 안내의 위치를 확인한다. 첫 사진은 항상 아래에 깔린다. 세 번째 사진이 완전히 보일 때에만 두 번째 사진이 뒤에서 사라진다.
- 실제 시간으로는 대기 화면 진입 후 2초, 14초, 26초, 38초에 눈사람 → 한옥 → 아기 양 → 눈사람을 확인한다. 전환 중 한 번 탭하면 원두 선택으로 이동하고 로고를 3초간 누른 뒤 놓으면 관리 화면이 열려야 한다. 동작 줄이기에서는 사진만 교체되고 눈과 김이 움직이지 않는다.

## Claude에 전달할 요청

> 이 파일을 따라 직전 정식 버전과 검수 대상 버전을 비교 검수해 줘. 검수만 진행하고 소스 수정, 푸시, 릴리스, 기기 접근은 하지 마. 변경된 코드와 테스트가 같은 오류를 가정하지 않았는지 확인하고, 연속 터치와 지연 응답을 직접 재현해 줘. 세로·가로 화면도 열어 봐. 발견한 문제부터 재현 절차, 기대값과 실제값, 파일과 줄 번호, 심각도를 보고해 줘. 실행할 수 없었던 검사는 이유와 함께 미검증으로 남겨 줘.

## 1. 대상 고정

저장소 루트에서 시작한다. 아래 명령은 Windows의 PowerShell 7 기준이다. 검수용 별도 체크아웃을 권장한다. 빌드와 번들 생성은 현재 폴더의 APK, 해시, 미리보기를 덮어쓴다. **연결된 토스는 다른 기기일 수 있다.** 검수 중 ADB, 설치, 실제 BLE 연결, 머신 작동, `release.cjs` 실행은 필요 없다.

```powershell
Set-Location xbloom-team-studio/display/front
git status --short
git fetch origin tag coffeedesk-front-v2.1.8 tag coffeedesk-front-v2.1.9
git rev-parse HEAD
git diff --stat coffeedesk-front-v2.1.8 coffeedesk-front-v2.1.9 -- .
git diff --check coffeedesk-front-v2.1.8 coffeedesk-front-v2.1.9 -- .
git diff coffeedesk-front-v2.1.9 -- . ':(exclude)*.md'
```

- 2.1.9 배포 커밋은 `851102a521927cb7e654c23a4c45ec2448097ef1`이다. 마지막 명령에 실행 코드 차이가 나오거나 미추적 파일이 있으면 현재 작업본과 태그를 구분한다. 정확한 재현이 필요하면 태그를 별도 폴더에 체크아웃하고 그 폴더에서 검사한다.
- [버전 차이](https://github.com/imjihwan/dev-work/compare/coffeedesk-front-v2.1.8...coffeedesk-front-v2.1.9)에서 `Studio.java`의 신호 해석 → `Front.java`의 상태 전달 → `app.js`와 `guide.js`의 화면·명령 → `front.css`의 실제 버튼 영역 순으로 추적한다. 특히 상태 변경 중 탭, 이전 연결의 늦은 응답, 재연결 후 중복 명령을 본다.
- GitHub 읽기만 가능한 환경은 [해당 커밋의 CI 결과](https://github.com/imjihwan/dev-work/actions/runs/52570817759)와 [워크플로](../../../.github/workflows/coffeedesk-front.yml)를 대조한다. 보고서에서 직접 실행과 CI 인용을 구분한다.

## 2. 기기 없이 재현하기

Node.js 22, 설치된 **Google Chrome**(`channel: 'chrome'`), Playwright 1.62.1을 기준으로 한다. 전체 검사에는 JDK 17(`JAVA_HOME`), Android SDK 35(`ANDROID_HOME`)가 추가로 필요하다. 같은 PowerShell 세션에서 순서대로 실행한다.

```powershell
$ErrorActionPreference = 'Stop'
$qaDir = (New-Item -ItemType Directory -Force build/review).FullName
npm install --prefix "$qaDir/pw" --no-audit --no-fund --ignore-scripts playwright@1.62.1
if ($LASTEXITCODE) { throw 'Playwright setup failed' }
$env:NODE_PATH = "$qaDir/pw/node_modules"
node -p "require('playwright/package.json').version"
```

### 전체 검사

```powershell
$env:FRONT_PLATFORM = "$env:ANDROID_HOME/platforms/android-35"
$env:FRONT_TOOLS = "$env:ANDROID_HOME/build-tools/35.0.0"
node test/all.cjs
if ($LASTEXITCODE) { throw 'test/all failed' }
node test/ui.cjs
if ($LASTEXITCODE) { throw 'ui failed' }
```

- 별도 SDK 경로라면 두 변수에 각각 `android.jar`, `aapt2.exe`가 들어 있는 디렉터리를 지정한다. 전체 검사 중 Maven의 org.json과 공휴일 데이터를 내려받는다. 의존성 다운로드 실패는 환경 오류로 기록한다.
- 2.1.9의 기준은 `all.cjs`에 **17개 ok와 ALL PASS**, `ui.cjs`에 **8개 해상도 PASS**다. 개별 실패·시간 초과가 있으면 해당 파일을 단독으로 재실행해 원래 결과도 남긴다. CI는 `all.cjs`, 빌드와 업데이트 검사를 실행한다. `ui.cjs`와 아래 스크린샷 검사는 별도다.

### Android SDK 없이 화면만 확인할 때도 사용 가능

```powershell
$front = (Get-Location).Path
$assets = "$qaDir/assets"
node bundle.cjs "$assets"
if ($LASTEXITCODE) { throw 'bundle failed' }
Push-Location $qaDir
try {
  node "$front/test/gallery.cjs" "$assets" front
  if ($LASTEXITCODE) { throw 'gallery failed' }
  Get-ChildItem *-Front*.png
} finally { Pop-Location }
foreach ($suite in 'guide','alerts','response','motion','flows','list','readouts','idle','update') {
  node "test/$suite.cjs" "$assets"
  if ($LASTEXITCODE) { throw "Failed ($suite)" }
}
```

`build/review`의 `*-Front.png`, `*-Front-wide.png` 18장을 열어 메뉴, 준비, 추출, 완료 화면의 잘림·대비·버튼 간격을 본다. 세로 492×788과 가로 788×492 CSS 픽셀 기준이다. 갤러리는 동작 줄이기를 켜므로 영상 재생과 터치 반응은 `guide`, `motion`, `response`로 확인한다. `bundle.cjs`를 실행하면 `ui.cjs`에 필요한 미리보기도 생성된다.

## 3. 2.1.9에서 놓치면 안 되는 시나리오

자동 검사의 단언문을 읽고 아래 기대값과 대조한다. 연속 터치는 첫 버튼 중심 좌표를 저장해 `page.touchscreen.tap(x,y)`로 다시 누른다. `locator.tap()`은 활성화될 때까지 기다리므로 빠른 두 번째 입력을 재현하기 어렵다. 명령은 테스트용 `window.Desk.act`와 `command` 양쪽에서 기록한다.

| 재현 조건 | 합격 기준 | 근거 파일 |
|---|---|---|
| 첫 단계 ‘다음’을 누른 뒤 105ms 기다려 같은 위치 탭 | 필터 단계에 머문다. 전환 중 버튼은 비활성으로 보인다. | `test/guide.cjs`, `guide.js` |
| 마지막 단계 진입 직후 같은 위치를 다시 탭 | `prep` 0회. 활성화 후 명시적으로 누르면 1회. 중지에는 준비 단계 잠금이 적용되지 않는다. | `guide`, `motion`, `response` |
| 오류 화면에서 ‘다시 준비하기’ → 45ms 뒤 상태 회신 → 115ms 뒤 같은 위치 탭 | `dismiss`만 1회. 단계 이동이나 `prep`, `start` 없음. 추가로 회신을 500ms 이상 늦춰도 잠금이 회신 후부터 적용되는지 본다. | `guide`, `app.js`의 `applyState` |
| 원두 사용 레시피에서 오류 후 재준비 | 15는 원두 부족과 레시피 총량, 40517은 원두·투입구, 8203은 분쇄기 점검, 8204는 물 주입 상세와 양을 표시한다. 81 또는 취소는 첫 단계로 돌아간다. | `test/Test.java`, `guide` |
| 12 급수 경고, 연결 끊김과 재준비 | 급수 방식 표시와 무관하게 첫 단계는 물통 확인이다. 수위 부족 신호로 보충 영상이 나오고 보충 완료 시 경고가 사라진다. 필터 이후라면 현재 단계를 유지한다. 보충만으로 추출을 시작하지 않는다. | `Studio.java`, `Front.java`, `guide` |
| 최근 아이스 레시피 또는 필터링한 목록에서 오류 → 재준비 → 뒤로 | 최근 선택은 원두 선택 화면으로, 목록에서 진입한 경우 원래 온도 필터와 목록으로 돌아간다. | `guide`, `list` |
| 360×640, `phase=10`, `fault=15`, `canAbort=true`, `stopTried=true`, 온라인이고 작동 중 | ‘다시 중지’ 전체가 보이고 활성 상태다. 안내 문구와 겹치지 않는다. | `test/alerts.cjs` |
| 분쇄 준비 → 모터 회전 → 주입 준비 → 첫 주입 | 40502·상태 34만으로 분쇄 영상을 시작하지 않는다. 주입 전 상태 30은 승인 안내만 표시한다. 40506에서 영상을 시작하고 40507에서 멈춘다. 40510 또는 주입 상태부터 시간을 표시한다. 저수위·분쇄기 오류와 중지는 각 단계에서 즉시 처리한다. | `Test.java`, `TestRadio.java`, `response`, `guide`, `alerts` |
| Auto 대기, 응답 지연, 분쇄, 첫 주입, 중지, 재연결 | Pro 자동 강제 전환 없음. 준비·시작 중복 전송 없음. 추출 시간은 첫 주입부터 표시한다. 연결 복구 시 기존 제어 명령을 재전송하지 않는다. | `Test.java`, `TestRadio.java`, `response`, `readouts` |
| 긴 이름·100개 레시피, 스크롤, 회전, 연결 상태 갱신 | 드래그로 레시피가 선택되지 않는다. 정보와 버튼이 겹치지 않는다. 재생 중인 같은 영상은 유지하고 사라진 영상은 해제한다. | `flows`, `list`, `guide` |
| 완료·경고·절전·카드 인식·업데이트 | 사용한 종이 필터만 폐기하고 드리퍼와 받침대를 정리하도록 안내한다. 원두 부족 경고는 자동으로 닫히지 않는다. 휴일 화면 일정, 추출 중 카드 팝업 및 설치 차단을 각각 확인한다. | `idle`, `Hours.java`, `TestHolidayFeed.java`, `card`, `card-reader`, `update` |

지연 회신 추가 검사에서는 임시 복사본의 재준비 회신만 45ms에서 650ms로 바꾼다. 회신 전 시간이 원래의 400ms 잠금을 소진하지 않아야 한다.

```powershell
$src = Get-Content -Raw -Encoding utf8 test/guide.cjs
$before = 'await p.clock.runFor(45);'
if (-not $src.Contains($before)) { throw 'Recheck guide fixture' }
$src.Replace($before,'await p.clock.runFor(650);') | Set-Content -Encoding utf8 "$qaDir/delayed.cjs"
node "$qaDir/delayed.cjs" "$qaDir/assets"
if ($LASTEXITCODE) { throw 'Delayed retry failed' }
```

짧은 이름은 `test/<이름>.cjs`를 뜻한다. `TestRadio`는 안드로이드 콜백을 모의로 재현한다. 에뮬레이터가 있으면 [가상 머신 재현 절차](README.md#가상-머신으로-최초-등록-중-신호-손실-재현)에서 `drop`, `lag`, `verylate`도 확인한다. 늦은 준비 응답만으로 시작 명령이 나가면 안 된다. Chrome 테스트는 실제 WebView 성능, BLE 연결 거리, 카드 리더나 물리적 추출을 입증하지 않는다.

## 4. 검수용 빌드와 APK 내용 검사

**별도 검수용 체크아웃에서만** 실행한다. Android Build Tools 35.0.0과 Windows의 tar가 필요하다. `build.ps1`은 SUNMI PayLib 2.0.42를 내려받아 해시를 검사한다. 임시 위치에 만든 검수용 키는 정식 업데이트에 사용하지 않는다. 키나 비밀번호를 출력하거나 커밋하지 않는다.

```powershell
$saveLocal = $env:LOCALAPPDATA
try {
  $env:LOCALAPPDATA = (New-Item -ItemType Directory -Path "$env:TEMP/front-review-$([guid]::NewGuid())").FullName
  ./build.ps1 -Platform $env:FRONT_PLATFORM -Tools $env:FRONT_TOOLS
} finally { $env:LOCALAPPDATA = $saveLocal }
./test/RunRelease.ps1
& "$env:FRONT_TOOLS/aapt2.exe" dump badging CoffeeDesk-Front.apk | Select-Object -First 1
& "$env:JAVA_HOME/bin/java.exe" -jar "$env:FRONT_TOOLS/lib/apksigner.jar" verify --print-certs CoffeeDesk-Front.apk
if ($LASTEXITCODE) { throw 'APK signature failed' }
```

번들 원본만 검사하면 패키징 누락을 놓친다. 실제 APK에서 자산을 추출해 다시 확인한다. `packed` 역시 네이티브 명령을 모의 처리한다.

```powershell
$unpacked = (New-Item -ItemType Directory -Path "$qaDir/apk-$([guid]::NewGuid())").FullName
./test/CheckAssets.ps1 -Apk ./CoffeeDesk-Front.apk
tar -xf CoffeeDesk-Front.apk -C $unpacked assets
if ($LASTEXITCODE) { throw 'APK extract failed' }
foreach ($suite in 'packed','guide','alerts','response') {
  node "test/$suite.cjs" "$unpacked/assets"
  if ($LASTEXITCODE) { throw "APK test failed ($suite)" }
}
```

## 5. 정식 배포본 검수

2.1.9의 [GitHub 릴리스](https://github.com/imjihwan/dev-work/releases/tag/coffeedesk-front-v2.1.9)에서 APK와 ZIP을 별도 디렉터리에 받아 크기, SHA-256, ZIP 안의 APK까지 비교한다. 이 절차에는 저장소 쓰기 권한과 배포 키가 필요 없다. 2절의 `$qaDir`과 SDK 경로 설정을 먼저 실행한다.

```powershell
$tag = 'coffeedesk-front-v2.1.9'
$rel = Invoke-RestMethod "https://api.github.com/repos/imjihwan/dev-work/releases/tags/$tag"
if ($rel.draft -or $rel.prerelease -or $rel.tag_name -ne $tag) { throw 'Wrong release' }
$prod = (New-Item -ItemType Directory -Path "$qaDir/public-$([guid]::NewGuid())").FullName
$apk = "$prod/CoffeeDesk-Front.apk"
$zip = "$prod/CoffeeDesk-Front-v2.1.9-Bluetooth.zip"
foreach ($file in $apk,$zip) {
  $name = Split-Path $file -Leaf
  $asset = @($rel.assets | Where-Object name -eq $name)
  if ($asset.Count -ne 1) { throw "Missing asset ($name)" }
  Invoke-WebRequest "https://github.com/imjihwan/dev-work/releases/download/$tag/$name" -OutFile $file
  if ("sha256:$((Get-FileHash $file).Hash)" -ne $asset[0].digest -or (Get-Item $file).Length -ne $asset[0].size) { throw "Mismatch ($name)" }
}
Expand-Archive $zip -DestinationPath "$prod/zip"
if ((Get-FileHash $apk).Hash -ne (Get-FileHash "$prod/zip/CoffeeDesk-Front-v2.1.9.apk").Hash) { throw 'ZIP mismatch' }
& "$env:FRONT_TOOLS/aapt2.exe" dump badging $apk | Select-Object -First 1
& "$env:JAVA_HOME/bin/java.exe" -jar "$env:FRONT_TOOLS/lib/apksigner.jar" verify --print-certs $apk
if ($LASTEXITCODE) { throw 'APK signature failed' }
```

- 패키지 `kr.ncax.front`, 버전 `2.1.9`, 코드 `46`, 서명 인증서 SHA-256 `e49af197df53201e148208c61555cdd109f8d9a7b9ccd519bea6263e427ae174`을 출력과 대조한다. 기준은 `AndroidManifest.xml`과 `release.cjs`의 `SIGNER`다. 2.1.9 APK 자체의 SHA-256은 `2b563959dc919332deee8fa5243a6bb6732b86d26d195f708523ea3a2986cd24`이다.
- 정식 APK 화면 검사는 4절의 경로 검사와 추출 명령에서 `CoffeeDesk-Front.apk`를 `$apk`로 바꿔 실행한다. `./test/RunRelease.ps1 -Mode download`는 로컬에 **최신 정식 APK와 그 SHA256.txt**가 있을 때만 비교한다. 임시 키로 만든 APK나 이전 버전은 최신 정식 파일과 해시가 다르다.

## 6. 검수 결과 형식

1. 대상 태그·커밋, 비교 기준, 실행 환경과 실제로 실행한 명령을 적는다.
2. 문제는 심각도 순으로 **파일과 줄 번호 → 재현 순서 → 기대값 / 실제값 → 영향 → 권장 수정 및 회귀 테스트**를 적는다. 중복 추출, 중지 불가, 다른 머신 제어, 잘못된 레시피 전송, 정식 서명 불일치는 배포 차단 사유다.
3. 각 검사에 통과·실패·미검증을 명시한다. 첫 실패와 재실행 결과를 함께 기록한다. 스크린샷, 명령 횟수, 오류 메시지를 근거로 남기되 개인 정보·기기 식별자·진단 원본은 공개하지 않는다.
4. 코드 검토, 모의 테스트, 공개 파일 확인, 실제 토스와 xBloom 사용 결과를 분리한다. 실기기에서만 확인 가능한 항목은 별도 승인을 받은 현장 검수로 남긴다.
