"""Configurable continuous-story policy. Never modifies the single-video template."""
import copy
import json
import math
import re

CLIP_COUNT = 4
CLIP_SECONDS = 5
MIN_CLIPS, MAX_CLIPS = 2, 24
OVERLAP_FRAMES = 39
DIRECTOR, GUIDE, GUIDER, SAVE = "2730", "1512:2701", "1512:2592", "2568"
CONTINUATION_MAX_CHARS = 50_000
CONTINUATION_SECTION_MAX_CHARS = 12_000
CONTINUATION_FIELDS = {
    "subject_definitions": "인물·대상",
    "summary": "요약",
    "retention_analysis": "유지 조건·공통 연결 메모",
    "detailed_description": "장면별 동작·카메라·연결 상태",
    "soundscape": "소리",
    "music": "음악",
}
CONTINUATION_HEADINGS = re.compile(
    r"^[ \t]*(subject_definitions|summary|retention_analysis|detailed_description|(?:overall_)?soundscape|(?:non_diegetic_)?music)[ \t]*:[ \t]*",
    re.IGNORECASE | re.MULTILINE,
)


def validate_continuation_prompt(prompt, index=None):
    label = f"{index + 1}편 이어 만들기" if index is not None else "이어 만들기"
    text = prompt.strip()
    if len(text) > CONTINUATION_MAX_CHARS:
        raise ValueError(f"{label} 프롬프트가 {len(text):,}자입니다. 전체 {CONTINUATION_MAX_CHARS:,}자 이내로 줄여 주세요.")
    headings = list(CONTINUATION_HEADINGS.finditer(text))
    keys = [heading[1].lower().removeprefix("overall_").removeprefix("non_diegetic_") for heading in headings]
    if len(keys) != 6 or len(set(keys)) != 6 or text[:headings[0].start()].strip():
        return
    for i, (key, heading) in enumerate(zip(keys, headings)):
        end = headings[i + 1].start() if i + 1 < len(headings) else len(text)
        count = len(text[heading.end():end].strip())
        if count > CONTINUATION_SECTION_MAX_CHARS:
            raise ValueError(f"{label}의 ‘{CONTINUATION_FIELDS[key]}’가 {count:,}자입니다. "
                             f"{CONTINUATION_SECTION_MAX_CHARS:,}자 이내로 줄여 주세요.")


def clip_seconds(clip):
    value = clip.get("duration", CLIP_SECONDS)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 1 <= value <= 15:
        raise ValueError("각 편의 길이는 1~15초로 정해 주세요.")
    return value


def overlap_frames(seconds, source_frames=None):
    # Match the installed Director's frame grid and window/source limits.
    extension = max(17, math.floor(seconds * 24 / 17 + .5) * 17)
    available=min(OVERLAP_FRAMES,362-extension,source_frames if source_frames is not None else OVERLAP_FRAMES)
    if available<5:raise ValueError("이어 붙일 영상의 끝에 최소 5프레임이 필요합니다.")
    return next(frames for frames in (39,22,5) if frames<=available)


def uses_photo_references(common,index):
    return index==0 or common.get("continuation_reference")=="tail_and_photo"


def visible_seconds(seconds, index):
    """Match Director's first-clip ceiling and Continuity's extension rounding."""
    seconds = clip_seconds({"duration": seconds})
    frames = (max(17, math.floor(seconds * 24 / 17 + .5) * 17) if index
              else 5 + max(0, math.ceil((math.floor(seconds * 24 + .5) - 5) / 17)) * 17)
    return frames / 24


def compose_prompt(common, clip, index, boundaries, context_frames=None, *, observed_end=""):
    seconds = clip_seconds(clip)
    draft = clip.get("draft") or {}
    if not isinstance(draft, dict): raise ValueError("프롬프트 형식을 확인해 주세요.")
    fields, shots = draft.get("f") or {}, draft.get("shots") or []
    if not isinstance(fields, dict) or not isinstance(shots, list): raise ValueError("장면 설명을 확인해 주세요.")
    if not str(fields.get("summary", "")).strip() or not shots:
        raise ValueError("각 편의 프롬프트를 작성하고 적용해 주세요.")
    detail = []
    previous = -1
    include_photos=uses_photo_references(common,index)
    context_seconds=(context_frames if context_frames is not None else overlap_frames(seconds))/24 if index else 0
    limit = min(seconds, visible_seconds(seconds, index))
    for position, shot in enumerate(shots):
        if not isinstance(shot,list) or len(shot)!=2 or not isinstance(shot[1],str):
            raise ValueError("장면 설명을 확인해 주세요.")
        try: when = float(shot[0] or 0)
        except (TypeError, ValueError): raise ValueError("장면 시각은 숫자로 입력해 주세요.") from None
        if not math.isfinite(when) or not 0 <= when < limit:
            raise ValueError(f"장면 시각은 이 편의 유효 길이({limit:g}초)보다 앞이어야 합니다.")
        if shot[1].strip():
            if when < previous: raise ValueError("장면 시작 시각을 빠른 순서대로 정리해 주세요.")
            previous = when
            window_time=when+context_seconds
            detail.append(f"At {window_time:.3f} seconds, "+shot[1])
    if not detail: raise ValueError("장면별 동작을 작성해 주세요.")
    identity = ("<Picture 1> is the original appearance reference for the entire story. "
        "Preserve the subject's identity, face, hairstyle, body, outfit and existing accessories from it. "
        "It is not a request to reset the opening pose or repeat a previous action.")
    if index and include_photos:
        identity=("Keep the same subjects already established in the preceding video. Use <Picture 1> "
                  "only to corroborate identity. The preceding video determines current appearance, outfit, "
                  "pose, proportions, framing and environment.")
    elif index:
        identity=("Keep the subjects as they appear in the preceding video. Retain recognizable face structure, "
                  "skin tone, body proportions, hairstyle, outfit and existing accessories throughout this segment.")
    if include_photos and common.get("reference_count",1)>1:
        identity += " Other reference pictures supply facial identity only. Do not copy their clothing, pose, background, lighting, text or logos."
    seam = ("Begin from the preceding video's actual ending: preserve positions, pose, "
        "motion direction, camera, lighting, environment and sound at the seam. "
        "Continue forward without restarting or repeating the preceding action. "
        "The actual tail defines the starting state; boundary descriptions are plans, not a reason to reset it. "
        "Carry the subject's face, silhouette, proportions, clothing and colors smoothly through the first visible frames "
        "while continuing the current movement. Preserve the motion direction, eyeline, points of contact, "
        "framing and camera movement at the join. If a later camera move is requested, carry it out smoothly "
        "from this view as part of the timed action.") if index else "Begin from the original reference picture."
    notes = common.get("continuity_notes", "")
    if not isinstance(notes,str): raise ValueError("공통 연결 메모는 글로 입력해 주세요.")
    description=["[Shot 1]"]
    if index:
        description.append("Continue the motion already in progress through the join. Each new beat begins from the resulting physical state.")
        if observed_end:
            description.append("The observed ending of the preceding clip: "+" ".join(observed_end.split())+
                               " Use this state at the join where any planned staging differs.")
        if common.get("style"):
            description.append("Keep the established view through the join. Shared look for the continuation: "+common["style"])
    else:
        description.insert(0,common.get("style",""))
        if boundaries[index].strip():description.append("Opening state: "+boundaries[index])
    description.extend(detail)
    if boundaries[index+1].strip():description.append("At this clip's end only, arrive at: "+boundaries[index+1])
    text="\n\n".join([
        "subject_definitions: " + identity + " " + common.get("subject", ""),
        "summary: " + ("[video continuation + reference generation] " if index else "[keyframe completion + reference generation] ") + fields["summary"],
        "retention_analysis: " + common.get("keep", "") + " " + seam + ("\nShared continuity notes: " + notes.strip() if notes.strip() else ""),
        "detailed_description: " + " ".join(description),
        "overall_soundscape: " + fields.get("sound", ""),
        "non_diegetic_music: " + fields.get("music", "N/A")])
    if not include_photos:
        text=re.sub(r"(?:\bthe\s+)?<\s*Picture\s*\d+\s*>","the preceding video",text,flags=re.I)
        text=re.sub(r"(?:the\s+)?\{\{face_side\}\}\s+side","the side established in the preceding video",text,flags=re.I)
        text=text.replace("{{face_side}}","the direction already established on screen")
    if index:
        validate_continuation_prompt(text, index)
    return text


def continuation_graph(prepared, session, index, parent, prompt, seconds=CLIP_SECONDS, *,
                       context_frames=None, include_photos=False):
    seconds = clip_seconds({"duration": seconds})
    if index:
        validate_continuation_prompt(prompt, index)
    graph = copy.deepcopy(prepared)
    required = {"DaSiWaH3ContinuitySegmentPrepare", "DaSiWaH3ContinuitySegmentDecode", "DaSiWaH3ContinuityPublish"}
    if not required.issubset({node["class_type"] for node in graph.values()}):
        raise ValueError("이 환경의 별도 이어 생성 워크플로 구성을 확인해야 합니다.")
    # 업스케일 화질은 이어 붙는 편에서 검증하지 않았다(각 편의 크기와 이어받는 잠재의 크기가 달라진다)
    if any(node["class_type"] == "DaSiWaH3TiledUpscale" for node in graph.values()):
        raise ValueError("이어 만들기에서는 업스케일 화질을 쓸 수 없습니다. 화질을 바꿔 주세요.")
    director = graph[DIRECTOR]["inputs"]
    timeline = json.loads(director["timeline_data"])
    # Preserve original reference images; only the AV tail sets later opening states.
    timeline["continuity"] = {"version":3,"capture":True,"session":session,
        "source_kind":"checkpoint","source_id":parent or "","source_video_id":"",
        "use_references":index==0 or include_photos,"output_mode":"segment",
        "overlap_frames":context_frames if context_frames is not None else overlap_frames(seconds),
        "duration_seconds":seconds,"continuation_prompt":prompt if index else "","idea":""}
    timeline["refmods"] = []
    timeline["prompt_blocks"] = []
    director.update(mode="REF2VA", duration=seconds, frame_rate=24,
        prompt=prompt,external_prompt_overwrite=prompt,timeline_data=json.dumps(timeline,ensure_ascii=False))
    exporter=graph[SAVE]["inputs"]
    exporter.update(frame_rate=24,pingpong=False,crop_to_audio=False,save_metadata=False,save_output=True,
        save_first_frame=False,save_last_frame=False,filename_prefix=f"story/{session}/part-{index+1}")
    if index and graph[GUIDER]["inputs"].get("conditioning") != [GUIDE,0]:
        raise ValueError("후속 영상에는 원본 사진의 첫 장면 고정을 중복 적용할 수 없습니다.")
    return graph
