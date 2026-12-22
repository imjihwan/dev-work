# ComfyUI H3 Video

ComfyUI와 DaSiWa MiniMax H3 워크플로 위에서 사진을 영상으로 만드는 로컬 웹 화면이다. 일반 생성, 긴 영상 이어붙이기, 결과 갤러리를 별도 탭으로 제공한다. PC에서 실행하고 같은 집 네트워크의 휴대폰·iPad로 접속할 수 있다.

이 저장소에는 코드·문서·비어 있는 워크플로 틀과 공개 모델 다운로드 명세만 둔다. 모델·LoRA 가중치, 사진·영상·오디오, 작업 이력·저장 설정·프로젝트·갤러리 상태, 로그·백업은 포함하지 않는다.

## 주요 기능

- 일반 생성: 사진 참조, 첫 장면 고정, 장면별 동작·시간, 모델·LoRA·시드·길이·화질 설정, 최종 프롬프트 확인, 설정 저장·불러오기.
- 캐릭터 스왑에서 얼굴·헤어 또는 전신을 선택해 참조 사진의 인물로 교체합니다. 얼굴 스왑은 H3 Head Swap v1.0, 전신 스왑은 Akatz v1.5를 사용합니다. [설치 및 사용 방법](docs/CHARACTER_SWAP.md)
- 대기열: 번호 표시, **1순위 우선추가**, 개별 수정, 체크한 항목 일괄수정, **전체 대기항목 일괄수정**, 사진 순서를 회전하는 순차 추가, 사진마다 하나씩 추가하는 개별 일괄 추가. 폴더·하위 폴더의 사진을 모아서 등록하거나 여러 폴더를 끌어놓을 수 있다. 우선추가는 실행 중인 작업을 유지하고 새 작업을 대기열 맨 앞에 넣으며, 반복 생성 순서도 유지한다. 개별 사진 추가에는 기존 100장 제한이 없다.
- 작업 이력: 무한 스크롤, 당시 설정 확인, 설정 불러오기, 현재 작업 재시작, 선택한 영상 최대 3개 함께 재생. 이력 삭제는 연결된 ComfyUI 대기열·이력에도 반영하며 출력 파일을 직접 지우지 않는다.
- [Grok 영상 제작 도우미](docs/PRODUCTION_ASSISTANT.md): PC에서는 작업 화면 옆 채팅, 모바일에서는 넓은 대화 화면으로 현재 입력·최종 프롬프트·필요한 대기 항목을 조회하고 웹 기능을 조작한다. 변경안과 실행 결과는 답변 아래 카드로 이어진다. 확인 후 실행/명시적 요청 자동 실행, 정확한 대기 문구 교체·상태 재확인·중복 방지를 지원한다.
- 프롬프트 도우미: [Grok CLI 계정 로그인](docs/GROK_CLI.md) / DutchIT H3 8B / 기존 2B 선택. Grok은 외부 텍스트 처리·설명 대화·미적용 초안 이어 수정, 기존 두 모델은 로컬 CPU 실행. 상세 초안 작성, 현재 문장에서 요청한 부분만 수정, 동작·시간 흐름 검토. 고정된 인물·유지 조건·장소·분위기·카메라 칸은 변경하지 않는다. DutchIT는 RAM 여유 8GB가 필요하다.
- 장면별 동작은 시간별 입력 또는 **한 칸으로 작성**을 선택할 수 있다. 한 칸에서는 시간 표기 없이 전체 흐름을 적고 내부적으로 0초 시작 구간 하나를 사용한다.
- [한국어 번역 미리보기](docs/LOCAL_TRANSLATION.md): 입력 원문을 유지한 채 로컬 CPU로 번역을 확인한다. 정밀(기본)/빠르게 선택, 긴 글 분할·진행 표시·문단 캐시·선택 부분 번역을 지원한다.
- 긴 영상 이어붙이기: 2~24편, 편마다 1~15초로 구성해 순차 생성·병합한다. 첫 편은 원본 사진으로 만들고, 후속 편은 직전 확정 영상의 끝에서 이어간다. 필요하면 후속 편에도 원본 사진 참조를 켤 수 있다.
- 갤러리: 원본 첫 사진 썸네일, 자동 갱신, 즐겨찾기·휴지통·복원, 좌우 스와이프, 선택 영상 동시 재생, 설정을 다른 영상에서 가져와 우선 재생성, 현재 작업 진행률.

사용 방법은 [UI 안내](docs/UI.md), [프롬프트 도우미](docs/PROMPT_HELPER.md), [네 편 이어 만들기](docs/STORY.md)에 정리했다. 코드 구조는 [ARCHITECTURE](docs/ARCHITECTURE.md), 최근 변경은 [CHANGELOG](CHANGELOG.md)를 참고한다.

여러 장으로 같은 인물의 얼굴을 참조하는 방법과 현재 처리 방식은 [얼굴 참조 안내](docs/FACE_REFERENCES.md)를 참고한다.

## 설치와 실행

Windows, NVIDIA GPU, Git, Python 3.12 또는 uv가 필요하다. 고정된 ComfyUI·커스텀 노드·PyTorch 버전은 `versions.json`을 사용한다. 설치 스크립트는 모델을 자동으로 받지 않는다.

프로젝트 폴더에서 실행한다.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -ComfyDir "$PWD\ComfyUI"
.\ComfyUI\.venv\Scripts\python.exe scripts\get_models.py --comfy .\ComfyUI
```

두 번째 명령은 실행에 꼭 필요한 모델 5개(약 40GB)만 받고 검증한다. 비교용 선택 모델·LoRA 까지 받으려면 끝에 `--all` 을 붙인다(자동으로 받는 것만 약 67GB 추가). `Complete-Models.ps1` 도 필수 모델만 확인하며 `-All` 을 주면 선택 모델까지 받는다.

Civitai에서 직접 받아야 하는 파일은 다운로드 안내를 따른다. 브라우저 로그인은 사용자가 진행한다. 파일 위치·검증 방법은 [모델 안내](docs/MODELS.md)와 `models.json`을 참고한다. 명세 파일의 파일명·다운로드 주소·해시는 설치 정보이며 모델 파일 자체가 아니다.

**ComfyUI 위치 규칙**: 실행·설치 스크립트(`Start`/`Stop`/`Restart-H3-UI`/`Complete-Models.ps1`, `install_*.py`, `restart_backend.py`)는 `-ComfyDir`(또는 `--comfy`)로 준 폴더를 쓰고, 없으면 이 프로젝트 안의 `ComfyUI` 폴더, 그것도 없으면 `%USERPROFILE%\ComfyUI`(setup.ps1 기본값)를 쓴다. `prepare_ui_restart.py` 는 `Restart-H3-UI.ps1` 이 넘겨주는 환경 변수 `SIMPLEUI_COMFY` 로 같은 규칙을 따른다. 설치 스크립트는 ComfyUI 가 없는 폴더를 새로 만들지 않고 멈춘다(빈 `ComfyUI` 폴더가 생기면 다른 스크립트가 그 폴더를 설치본으로 잘못 고른다). 프롬프트 도우미 파일(`local-prompt-helper`)은 **ComfyUI 폴더와 같은 위치**에 설치되고, 화면도 그 위치에서 찾는다. `simple_ui/`를 고친 뒤에는 ComfyUI 쪽 `simple_ui`로 복사(setup.ps1 이 하는 복사)한 다음 `Restart-H3-UI.ps1` 을 실행해야 반영된다.

로컬 CPU 프롬프트 도우미는 별도로 준비한다.

```powershell
.\ComfyUI\.venv\Scripts\python.exe scripts\install_prompt_helper.py            # 다른 위치면 --comfy <ComfyUI 폴더>
```

```powershell
powershell -ExecutionPolicy Bypass -File Start-H3-Video.ps1 -NoBrowser
```

PC 화면은 `http://127.0.0.1:8190/`이다. 다른 기기는 같은 네트워크에서 `http://<PC의 LAN IPv4 주소>:8190/`으로 접속한다. 필요한 경우 Windows 방화벽에서 TCP 8190을 집 네트워크 범위에 허용한다. ComfyUI 8188은 PC 내부용으로 유지한다. 현재 UI에는 별도 로그인 기능이 없으므로 인터넷 포트 포워딩 대상으로 사용하지 않는다.

다른 웹 사이트가 브라우저를 통해 이 서버로 보내는 변경 요청(POST)은 거절한다(요청의 `Origin` 이 화면을 연 주소와 다르면 403). 주소를 바꿔 전달하는 프록시 뒤에 둘 때만 화면 주소를 환경 변수 `SIMPLEUI_TRUSTED_ORIGINS`(쉼표 구분, 예: `https://video.example.test`)에 적는다. 한 요청의 본문 한도는 `SIMPLEUI_MAX_BODY_MB`(기본 1024)다. 결과가 같은 속도 노드(청크 피드포워드, [PERFORMANCE](docs/PERFORMANCE.md))를 빼고 틀 그대로 돌리려면 `SIMPLEUI_CHUNK_FF=0` 을 준다. 네 편 이어 만들기의 최종 파일을 각 편의 코덱 그대로가 아니라 항상 H.264 로 다시 인코딩해 받으려면 `SIMPLEUI_STORY_MERGE=reencode` 를 준다([STORY](docs/STORY.md)). 얼굴인식강화·폴더별 번갈아 추가가 만드는 보조 얼굴 크롭의 긴 변을 줄여 사진이 여러 장인 작업을 빠르게 하려면 `SIMPLEUI_FACE_CROP_MAX=640` 처럼 준다(기본은 줄이지 않음 — 실측과 한계는 [PERFORMANCE](docs/PERFORMANCE.md)의 '참조 사진 수와 보조 사진 크기'). 조회에는 여전히 로그인이 없으므로 신뢰하는 네트워크에서만 연다.

### 이미지 제작

**이미지** 탭은 [FLUX.2 Klein 4B Distilled](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B)와 [ComfyUI의 이미지 편집 예제](https://docs.comfy.org/tutorials/flux/flux-2-klein)를 바탕으로 만든 별도 워크플로를 사용한다. 새 PC에서는 화면 서버 설치 후 아래 명령으로 선택 모델 3개를 설치한다. 총 용량은 약 16.1GB다.

```powershell
.\ComfyUI\.venv\Scripts\python.exe scripts/get_models.py --comfy .\ComfyUI --only klein4b klein_text klein_vae
```

- 사진 없이 설명으로 만들거나, 원본 한 장과 참조 최대 두 장을 올린다. 부분 편집에서는 칠한 부분만 생성본으로 합성하고 나머지는 출력 크기에 맞춘 원본을 사용한다. 마스크는 결과를 합성할 때 사용하므로 어느 부분을 어떻게 바꿀지 설명에도 적는다.
- 다듬기 도우미는 PC에 준비된 것 중에서 고른다. DeepSeek는 집에서 처리하고, Grok·Claude·Codex는 글을 외부 서비스로 보낸다. 도우미는 사진 수, 작성 중인 설명과 이 탭의 최근 대화만 받는다. 사진은 보지 못한다. **설명 다듬기**를 거치지 않고 직접 작성해도 된다.
- **실사 표현**을 켜면 렌더링과 질감을 사진에 가깝게 요청한다. 인물의 동일성이나 실사 변환 정도는 입력에 따라 달라진다.
- 작성 중인 설명과 사진은 이 브라우저에 자동 보존된다. **만든 이미지**에는 같은 서버에서 만든 결과가 기기와 관계없이 보이며, 설명 앞부분은 요청한 브라우저에만 남는다.
- 한 번에 최대 네 장을 별도 시드로 생성한다. 공용 대기열을 사용하며 우선 생성을 켜면 현재 영상 완료 후 대기 중인 영상보다 먼저 처리할 수 있다. 대기열이 일시정지된 상태에서는 재개해야 한다.
- **다시 편집**은 결과를 새 원본으로 사용한다. **영상으로**는 개별 영상의 사진 1로 전달한다. 다른 사진과 설정은 유지한다.
- 최근 요청 번호는 같은 브라우저에서 30건까지 기억한다. 원본과 설명은 새로고침 시 복원하지 않는다. PC의 `ComfyUI/output/H3Images`에 저장한 PNG에는 ComfyUI의 생성 정보가 포함될 수 있다. 화면에서 **PNG 저장**을 누르면 해당 정보를 제거한 이미지를 받는다.

### 집의 DeepSeek 연결

제작 도우미 상단에서 **DeepSeek**를 선택하거나 프롬프트 작성 도우미에서 **DeepSeek V4.1 Flash · 집**을 선택한다. 각 선택은 브라우저에 저장된다. 선택한 편집 정보와 요청은 SSH를 통해 집의 추론 서버에서 처리되며, 웹 검색이나 다른 AI로 자동 전환은 지원하지 않는다.

화면 서버를 실행하는 Windows 계정의 `%USERPROFILE%\.h3\deepseek.json`에 아래와 같은 형식으로 접속 대상과 SSH 키 파일 이름을 지정한다. 실제 접속 설정과 키는 저장소 밖에 둔다.

```json
{"destination":"user@inference.local","identity":"id_ed25519"}
```

키는 계정의 `.ssh` 폴더에 있어야 하며, 등록된 호스트 키로 비대화형 SSH 로그인이 가능해야 한다. 집의 추론 서버는 curl과 `127.0.0.1:8008/v1/chat/completions`에서 `deepseek-v4.1-flash-1214`를 제공해야 한다. 추론 포트를 외부에 열 필요가 없다.

## 업데이트와 검증

수정 소스는 `simple_ui/`, 실제 실행 복사본은 `ComfyUI/simple_ui/`에 있다. 코드만 업데이트하며 이력·저장 설정·프로젝트 폴더를 덮어쓰지 않는다. 화면 파일만 바뀌었으면 새로고침으로 반영된다. Python 서버 변경은 UI 서버 재시작이 필요하며, 실행 중인 ComfyUI를 함께 재시작하지 않는다.

[검증 안내](docs/TESTING.md)의 테스트는 가짜 대기열·합성 데이터로 실행하며 개인 작업이나 실제 모델 생성에 접근하지 않는다. 테스트 기본 경로는 설치 복사본 대신 저장소의 `simple_ui/`를 사용한다.

저장소에 올릴 때는 [소스 배포 안내](docs/SOURCE_RELEASE.md)를 따른다. 개인 PC의 작업 데이터와 모델을 Git에 추가하거나 업데이트 검증에 사용하지 않는다.

현재 환경·개인정보 제약·Grok 설정과 검증 상태: [인수인계 문서](docs/HANDOFF.md).
