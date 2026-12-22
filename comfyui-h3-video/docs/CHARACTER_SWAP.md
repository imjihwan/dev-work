# 캐릭터 스왑

H3 스튜디오의 **캐릭터 스왑** 탭에서 원본 영상과 교체할 인물 사진을 고른 뒤 **교체 대상 확인**을 눌러 마스크를 확인합니다. 후보가 여러 명이면 교체할 대상을 선택하세요. 대상이 늦게 등장하면 영상 미리보기를 해당 위치로 옮겨 **현재 재생 위치 사용**을 누르세요. 이 위치가 결과의 시작점이 됩니다.

참조에는 같은 인물의 사진을 최대 9장(합계 20MiB) 쓸 수 있습니다. 가장 대표적인 사진을 1번에 두고, 나머지에는 다른 각도를 넣을 수 있습니다. 사용자 지정 지시에서 각 사진을 지칭할 때는 `<Picture 1>`, `<Picture 2>`처럼 표시합니다.

처리 길이 `0`초는 시작 위치부터 영상 끝까지입니다. 서버는 등록 전에 프레임 한도와 예상 메모리를 확인하고, 한도를 넘으면 가능한 길이를 알려 줍니다. 결과에는 처리 구간의 원본 소리가 들어가며 갤러리에서도 재생할 수 있습니다. 등록 응답을 놓친 경우 같은 브라우저 탭을 새로고침하면 기존 요청을 다시 확인합니다.

- **얼굴 스왑 · 헤어 포함**은 Alissonerdx의 H3 Ref2VA Head Swap v1.0을 사용합니다. 얼굴과 머리 윤곽이 잘 보이는 사진을 넣으세요. 여러 명이면 `head of the person on the left`처럼 교체할 머리를 지정합니다. 기본 교체 지시가 자동 적용됩니다. 사용자 지정 지시에는 사진 속 얼굴이나 머리의 특징을 적을 수 있습니다. 원본 영상을 `MiniMaxH3AddGuide`에 연결하고, 참조 사진을 H3 이미지 참조로 전달합니다. Euler, beta, 8스텝, CFG 1, LoRA 강도 1.0으로 생성한 뒤 추적한 머리 영역을 원본 프레임에 합성합니다. [Head Swap 제작자 가이드](https://huggingface.co/Alissonerdx/Minimax-H3-ComfyUI/blob/main/docs/head-swap.md)
- **전신 스왑**은 참조 사진의 얼굴·헤어스타일·체형을 적용합니다. 여러 명이면 `person in a red shirt`처럼 영상 속 대상을 적으세요. 기본 지시는 원본 의상과 동작을 유지하도록 요청하며 의상도 바뀔 수 있습니다. Akatz v1.5의 `examples/H3-Character-Swap-Relay-V2.api.json`에 맞춰 `er_sde`, `normal`, 8스텝, CFG 1, LoRA 강도 1.0을 사용합니다. [Akatz 제작자 예제](https://huggingface.co/akatz-ai/MiniMax-H3-Character-Swap-LoRA/tree/96ea3407b230b6f7df71c58c70e31df96bd7e533/examples)

## 대상을 놓쳤을 때

첫 장면에서 고른 대상을 구간 전체에서 추적합니다. 후보가 한 명이면 추적이 끊긴 프레임만 다시 검출해 이어 갑니다. 후보가 여러 명이면 다른 사람을 잘못 집지 않도록 다시 검출하지 않고, 놓친 시각을 알리며 끝냅니다. 대상이 가려지거나 화면 밖으로 나가는 구간은 처리 길이와 시작 위치로 빼 주세요.

얼굴 스왑은 원본 프레임에 합성하는 단계가 있어 같은 길이의 전신 스왑보다 메모리를 더 씁니다. 여유 메모리가 적으면 가능한 길이가 더 짧게 안내됩니다.

## 선택 기능 설치

프로젝트 폴더에서 다음 명령을 실행합니다. 외부 ComfyUI를 쓰면 `--comfy`에 해당 설치 경로를 지정합니다. 모델 파일과 해시는 `models.json`에 있습니다. FFmpeg와 FFprobe를 PATH에 설치한 뒤 ComfyUI를 재시작하면 새 노드를 불러옵니다.

```powershell
& '.\ComfyUI\.venv\Scripts\python.exe' '.\scripts\install_character_swap.py' --comfy '.\ComfyUI'
```

실존 인물의 참조 사진은 본인 사진이나 동의받은 사진을 사용합니다. [전신 스왑 모델 카드와 라이선스](https://huggingface.co/akatz-ai/MiniMax-H3-Character-Swap-LoRA#license-and-attribution) · [얼굴 스왑 모델 카드](https://huggingface.co/Alissonerdx/Minimax-H3-ComfyUI)
