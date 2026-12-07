# 캐릭터 스왑

H3 스튜디오의 **캐릭터 스왑** 탭에서 교체 범위를 선택하고 원본 영상과 교체할 인물 사진을 고릅니다. 처리 길이 `0`초는 원본 전체입니다. 특정 길이를 입력하면 영상의 처음부터 그 길이까지만 처리합니다. 결과에는 원본 소리가 들어가며 갤러리에서도 재생할 수 있습니다.

- **얼굴 스왑 · 헤어 포함**은 Alissonerdx의 H3 Ref2VA Head Swap v1.0을 사용합니다. 얼굴과 머리 윤곽이 잘 보이는 사진을 넣으세요. 여러 명이면 `head of the person on the left`처럼 교체할 머리를 지정합니다. 기본 교체 지시가 자동 적용됩니다. 사용자 지정 지시에는 사진 속 얼굴이나 머리의 특징을 적을 수 있습니다. 원본 영상을 `MiniMaxH3AddGuide`에 연결하고, 참조 사진을 H3 이미지 참조로 전달합니다. Euler, beta, 8스텝, CFG 1, LoRA 강도 1.0으로 생성한 뒤 추적한 머리 영역을 원본 프레임에 합성합니다. [Head Swap 제작자 가이드](https://huggingface.co/Alissonerdx/Minimax-H3-ComfyUI/blob/main/docs/head-swap.md)
- **전신 스왑**은 참조 사진의 얼굴·헤어스타일·체형을 적용합니다. 여러 명이면 `person in a red shirt`처럼 영상 속 대상을 적으세요. 기본 지시는 원본 의상과 동작을 유지하도록 요청하며 의상도 바뀔 수 있습니다. Akatz v1.5의 `examples/H3-Character-Swap-Relay-V2.api.json`에 맞춰 `er_sde`, `normal`, 8스텝, CFG 1, LoRA 강도 1.0을 사용합니다. [Akatz 제작자 예제](https://huggingface.co/akatz-ai/MiniMax-H3-Character-Swap-LoRA/tree/96ea3407b230b6f7df71c58c70e31df96bd7e533/examples)

## 선택 기능 설치

프로젝트 폴더에서 다음 명령을 실행합니다. 외부 ComfyUI를 쓰면 `--comfy`에 해당 설치 경로를 지정합니다. 모델 파일과 해시는 `models.json`에 있습니다. FFmpeg와 FFprobe를 PATH에 설치한 뒤 ComfyUI를 재시작하면 새 노드를 불러옵니다.

```powershell
& '.\ComfyUI\.venv\Scripts\python.exe' '.\scripts\install_character_swap.py' --comfy '.\ComfyUI'
```

실존 인물의 참조 사진은 본인 사진이나 동의받은 사진을 사용합니다. [전신 스왑 모델 카드와 라이선스](https://huggingface.co/akatz-ai/MiniMax-H3-Character-Swap-LoRA#license-and-attribution) · [얼굴 스왑 모델 카드](https://huggingface.co/Alissonerdx/Minimax-H3-ComfyUI)
