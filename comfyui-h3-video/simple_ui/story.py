"""User-approved continuous projects; only project-owned jobs and media are used."""
import http.client
import base64
import copy
import io
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import uuid
import zlib

import av
from PIL import Image, ImageOps
from story_workflow import (MIN_CLIPS, MAX_CLIPS, DIRECTOR, clip_seconds, compose_prompt,
                            continuation_graph, overlap_frames, uses_photo_references, visible_seconds)


def replace_file(source, target):
    """Atomic replace that survives a short Windows lock on either file.

    A scanner, indexer or another reader briefly holding the file makes os.replace
    fail with PermissionError. Without the retry a finished clip or merge is reported
    as failed, or the worker stops tracking a job that is still running.
    """
    for attempt in range(8):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            if attempt == 7:
                raise
            time.sleep(.02 * (attempt + 1))


def media_path(root, descriptor):
    if not isinstance(descriptor,dict) or descriptor.get("type")!="output":
        raise ValueError("이 프로젝트의 영상 출력을 확인하지 못했습니다.")
    name=descriptor.get("filename", "")
    if not name or Path(name).name!=name or "\\" in name or "/" in name:
        raise ValueError("올바르지 않은 영상 경로입니다.")
    path=(Path(root)/descriptor.get("subfolder", "")/name).resolve()
    if not path.is_relative_to(Path(root).resolve()): raise ValueError("영상 경로가 허용 범위를 벗어났습니다.")
    return path


# 네 편의 영상 형식이 같으면 영상 트랙은 다시 인코딩하지 않고 그대로 이어 붙인다(화질 손실 없음).
# 실측(docs/PERFORMANCE.md '이어 만들기 병합 화질'): 조각 47.1dB → 예전 방식(libx264 veryfast crf 18) 43.4dB, 그대로 복사 47.1dB.
COPY_CODECS={"av1","h264","hevc","vp9"}


def clip_format(path):
    """크기·FPS, 영상·소리 형식, 프레임 수, 실제 영상 길이를 반환한다.

    앞의 둘이 모든 편에서 같아야 다시 인코딩하지 않고 붙일 수 있다. 목록 입력은 영상도 소리도 디코더가 하나라,
    소리 형식이 다른 편이 섞이면 그 편의 소리가 깨진다."""
    with av.open(str(path)) as container:
        video=next(iter(container.streams.video),None)
        audio=next(iter(container.streams.audio),None)
        if video is None or audio is None: raise ValueError("각 편에 영상·소리 트랙이 모두 필요합니다.")
        context=video.codec_context;sound=audio.codec_context
        codec=getattr(context.codec,"canonical_name","") or context.name
        duration=float(video.duration*video.time_base) if video.duration is not None else float(container.duration or 0)/av.time_base
        return ((video.width,video.height,video.average_rate),
            (codec,context.pix_fmt,context.profile,sound.name,sound.sample_rate,sound.channels),int(video.frames or 0),duration)


def frame_checksums(path):
    """영상을 처음부터 끝까지 풀어 프레임마다 밝기 화소의 체크섬을 낸다.

    그대로 이어 붙인 파일은 각 편과 프레임이 한 화소도 달라지면 안 된다. 프레임 수만 세면, 코덱 설정이 다른 편이 섞여
    한 편 전체가 깨진 화면으로 풀리는 파일도 통과한다(프레임은 나오기 때문)."""
    with av.open(str(path)) as container:
        stream=container.streams.video[0]
        stream.thread_type="AUTO"
        return [zlib.crc32(frame.to_ndarray(format="gray").tobytes()) for frame in container.decode(stream)]


def run_ffmpeg(command,cancel):
    process=subprocess.Popen(command,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
        creationflags=(subprocess.CREATE_NO_WINDOW|subprocess.BELOW_NORMAL_PRIORITY_CLASS) if os.name=="nt" else 0)
    try:
        while process.poll() is None:
            if cancel.wait(.25):
                process.terminate()
                raise ValueError("병합을 취소했습니다.")
        return process.returncode
    finally:
        if process.poll() is None:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill();process.wait()


def merge_clips(paths, destination, cancel, bgm=None):
    """Join accepted clips, preserving verified video frames and their actual lengths."""
    if cancel.is_set(): raise ValueError("병합을 취소했습니다.")
    ffmpeg=shutil.which("ffmpeg")
    if not ffmpeg: raise ValueError("영상 병합에 필요한 FFmpeg를 찾지 못했습니다.")
    if not MIN_CLIPS<=len(paths)<=MAX_CLIPS: raise ValueError("병합할 영상은 2~24편이어야 합니다.")
    shape,formats,frames,durations=None,set(),[],[]
    for path in paths:
        current,form,count,seconds=clip_format(path)
        if shape is not None and current!=shape: raise ValueError("각 편의 영상 크기와 FPS가 서로 다릅니다.")
        if not 0<seconds<=16: raise ValueError("각 편의 실제 영상 길이를 확인하지 못했습니다.")
        shape=current;formats.add(form);frames.append(count);durations.append(seconds)
    total_seconds=sum(durations)
    final=Path(destination)
    final.parent.mkdir(parents=True,exist_ok=True)
    destination=final.with_name(final.name+".part")
    manifest=final.with_suffix(".concat")
    head=[ffmpeg,"-hide_banner","-loglevel","error","-nostdin","-y"]
    tail=["-t",str(total_seconds),"-c:a","aac","-ar","48000","-b:a","192k","-movflags","+faststart","-f","mp4",str(destination)]
    fade=max(0,total_seconds-1)
    music=f"volume=0.2,afade=t=out:st={fade:.6f}:d=1[m];[voice][m]amix=inputs=2:duration=first:normalize=0[a]"
    copy_video=head+["-f","concat","-safe","0","-i",str(manifest)]
    if bgm:
        copy_video+=["-stream_loop","-1","-i",str(bgm),"-filter_complex","[0:a]aresample=async=1:first_pts=0[voice];[1:a]"+music,"-map","0:v:0","-map","[a]"]
    else:
        copy_video+=["-map","0:v:0","-map","0:a:0","-af","aresample=async=1:first_pts=0"]
    copy_video+=["-c:v","copy"]+tail
    encode=list(head)
    segments=[]
    for i,(path,seconds) in enumerate(zip(paths,durations)):
        encode+=["-i",str(path)]
        segments.extend((f"[{i}:v:0]setpts=PTS-STARTPTS[v{i}]",f"[{i}:a:0]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,apad,atrim=duration={seconds:.9f}[a{i}]"))
    joined="".join(f"[v{i}][a{i}]" for i in range(len(paths)))
    sound="voice" if bgm else "a"
    segments.append(joined+f"concat=n={len(paths)}:v=1:a=1[v][{sound}]")
    if bgm:
        encode+=["-stream_loop","-1","-i",str(bgm)]
        segments.append(f"[{len(paths)}:a]"+music)
    encode+=["-filter_complex",";".join(segments),"-map","[v]","-map","[a]","-c:v","libx264","-preset","medium","-crf","16","-threads","2"]+tail
    try:
        if (len(formats)==1 and next(iter(formats))[0] in COPY_CODECS and all(frames)
                and os.environ.get("SIMPLEUI_STORY_MERGE","").strip().lower()!="reencode"):
            def concat_entry(path,seconds):
                name=Path(path).resolve().as_posix().replace("'", "'\\''")
                return f"file '{name}'\nduration {seconds:.9f}\n"
            manifest.write_text("".join(concat_entry(path,seconds) for path,seconds in zip(paths,durations)),encoding="utf-8")
            attempts=[(True,copy_video),(False,encode)]
        else:
            attempts=[(False,encode)]
        for copying,command in attempts:
            if run_ffmpeg(command,cancel):
                if copying: continue
                raise ValueError("영상 병합에 실패했습니다. 각 편의 영상은 유지됩니다.")
            try:
                with av.open(str(destination)) as result:
                    valid=bool(result.streams.video and result.streams.audio and
                        abs(float(result.duration or 0)/av.time_base-total_seconds)<=.2)
                if copying and valid:
                    actual=frame_checksums(destination)
                    expected=[value for path in paths for value in frame_checksums(path)]
                    valid=len(expected)==sum(frames) and actual==expected
            except (av.error.FFmpegError,OSError,ValueError,IndexError):
                valid=False
            if cancel.is_set(): raise ValueError("병합을 취소했습니다.")
            if valid:
                replace_file(destination,final)
                return final
        raise ValueError("병합 길이와 트랙을 확인하지 못했습니다. 각 편의 영상은 유지됩니다.")
    finally:
        manifest.unlink(missing_ok=True)
        destination.unlink(missing_ok=True)


class StoryProjects:
    def __init__(self,home,output,prepare,comfy,upload,status,track,merge=merge_clips,client_id="",analyze_ending=None):
        self.home=Path(home)
        self.output=Path(output).resolve()
        self.prepare,self.comfy,self.upload,self.status,self.track=prepare,comfy,upload,status,track
        self.merge=merge
        self.client_id=client_id
        self.analyze_ending=analyze_ending
        self.lock=threading.RLock()
        self.workers={}
        self.cancels={}

    def _path(self,project_id):
        if not isinstance(project_id,str) or not re.fullmatch(r"[0-9a-f]{32}",project_id):
            raise ValueError("프로젝트를 찾을 수 없습니다.")
        return self.home/project_id/"project.json"

    def _read(self,project_id):
        try:
            with self._path(project_id).open(encoding="utf-8") as handle: project=json.load(handle)
        except FileNotFoundError:
            # 지워졌거나 다른 PC 의 프로젝트 번호: 서버 경로가 담긴 원문 오류 대신 알린다
            raise ValueError("프로젝트를 찾을 수 없습니다.") from None
        project["definition"].get("common",{}).setdefault("continuity_notes","")
        for clip in project["definition"].get("clips",[]): clip.setdefault("duration",5)
        return project

    def _write(self,project):
        path=self._path(project["id"])
        path.parent.mkdir(parents=True,exist_ok=True)
        temp=path.with_suffix(".tmp")
        with temp.open("w",encoding="utf-8") as handle:
            handle.write(json.dumps(project,ensure_ascii=False));handle.flush();os.fsync(handle.fileno())
        replace_file(temp,path)

    def _public(self,project):
        result=copy.deepcopy(project)
        result.pop("bgm_path",None)
        for run in result["renders"]:
            run["has_video"]=bool(run.get("video_path"))
            note=self._observed_end(run)
            if note:run["observed_end_source"]=run["handoff"].get("source","manual")
            run.pop("handoff",None)
            if note:run["observed_end"]=note
            for key in ("video_path","job_id","checkpoint","parent_checkpoint","signature"):
                run.pop(key,None)
        if result.get("merged"): result["merged"].pop("video_path",None)
        if result.get("active"):
            operation=result["active"]
            result["active"]={"kind":operation["kind"],"index":operation.get("index"),
                              "auto":bool(operation.get("auto")),"cancelled":bool(operation.get("cancelled"))}
        return result

    def get(self,project_id):
        with self.lock:
            project=self._read(project_id)
            # Resume only an operation previously requested for this exact project.
            if project.get("active") and project_id not in self.workers:
                self._launch(project_id)
            return self._public(project)

    def draft_snapshot(self,project_id):
        with self.lock:
            project=self._read(project_id)
            return {key:project[key] for key in ("id","revision","definition")}

    def list_projects(self):
        entries=[]
        with self.lock:
            recent=[]
            for path in self.home.glob("*/project.json"):
                if re.fullmatch(r"[0-9a-f]{32}",path.parent.name):
                    try:
                        recent.append((path.stat().st_mtime,path.parent.name))
                    except OSError:
                        continue
            for _,identity in sorted(recent,reverse=True):
                try:
                    project=self._read(identity)
                except (OSError,ValueError,KeyError,TypeError):
                    continue
                entries.append({"id":identity,"title":str(project["definition"].get("title") or "")[:80]})
                if len(entries)==30:
                    break
        return {"items":entries}

    @staticmethod
    def _revision(project, revision):
        if revision is not None and revision != project["revision"]:
            raise ValueError("다른 기기에서 내용이 바뀌었습니다. 프로젝트를 다시 불러와 주세요.")

    def save(self,body):
        definition=body.get("definition")
        if not isinstance(definition,dict) or not isinstance(definition.get("clips"),list) or not MIN_CLIPS<=len(definition["clips"])<=MAX_CLIPS:
            raise ValueError("이어 만들기는 2~24편으로 구성해 주세요.")
        count=len(definition["clips"])
        if len(json.dumps(definition,ensure_ascii=False))>500000: raise ValueError("프로젝트 내용이 너무 깁니다.")
        common=definition.get("common")
        if not isinstance(common,dict): raise ValueError("공통 설정을 확인해 주세요.")
        notes_supplied="continuity_notes" in common
        notes=common.get("continuity_notes","")
        if not isinstance(notes,str) or len(notes)>5000: raise ValueError("공통 연결 메모는 5,000자 이내의 글로 입력해 주세요.")
        common=copy.deepcopy(common);common["continuity_notes"]=notes
        if common.get("continuation_reference","tail") not in ("tail","tail_and_photo"):
            raise ValueError("2편부터 사용할 화면 연결 기준을 확인해 주세요.")
        # 이어 만들기에서 검증한 속도 우선 방식은 희소 어텐션뿐이다(스텝 캐시를 함께 쓰는 방식은 이어 붙는 편에서 확인하지 않았다)
        if common.get("speed") not in (None,"","sparse"): raise ValueError("이어 만들기에서 쓸 수 없는 속도 우선 방식입니다. 기본이나 '빠르게 — 희소 어텐션'으로 바꿔 주세요.")
        for clip in definition["clips"]:
            if not isinstance(clip,dict) or not isinstance(clip.get("scenario",""),str): raise ValueError("시나리오를 확인해 주세요.")
            clip_seconds(clip)
        boundaries=definition.get("boundaries",[""]*(count+1))
        if not isinstance(boundaries,list) or len(boundaries)!=count+1 or not all(isinstance(x,str) for x in boundaries):
            raise ValueError("연결 지점의 상태를 확인해 주세요.")
        definition=copy.deepcopy(definition);definition["boundaries"]=boundaries;definition["common"]=common
        for clip in definition["clips"]: clip.setdefault("duration",5)
        with self.lock:
            project_id=body.get("id")
            if project_id:
                project=self._read(project_id)
                if body.get("revision")!=project["revision"]: raise ValueError("다른 기기에서 내용이 바뀌었습니다. 프로젝트를 다시 불러와 주세요.")
                if project.get("active"): raise ValueError("생성·병합이 끝나거나 중지된 뒤 설정을 저장해 주세요.")
                if not notes_supplied: common["continuity_notes"]=project["definition"].get("common",{}).get("continuity_notes","")
                common.setdefault("continuation_reference",project["definition"].get("common",{}).get("continuation_reference","tail"))
            else:
                project_id=uuid.uuid4().hex
                project={"id":project_id,"revision":0,"definition":{},"photos":[],"renders":[],"merged":None,"active":None}
            first_change=count
            old=project["definition"]
            count_changed=len(old.get("clips",[]))!=count
            old_common=old.get("common",{})
            if {k:v for k,v in old_common.items() if k!="continuation_reference"}!={k:v for k,v in common.items() if k!="continuation_reference"}:
                first_change=0
            if old_common.get("continuation_reference","tail")!=common.get("continuation_reference","tail"):
                first_change=min(first_change,1)
            for i,clip in enumerate(definition["clips"]):
                if i>=len(old.get("clips",[])) or old["clips"][i]!=clip: first_change=min(first_change,i)
            for i,value in enumerate(boundaries):
                if i>=len(old.get("boundaries",[])) or old["boundaries"][i]!=value: first_change=min(first_change,max(0,i-1))
            if "images" in body:
                images=body["images"]
                if not isinstance(images,list) or not 0<=len(images)<=9: raise ValueError("원본 사진은 1~9장 사용할 수 있습니다.")
                photos=[]
                for data in images:
                    if not isinstance(data,str) or not re.match(r"^data:image/[\w.+-]+;base64,",data): raise ValueError("사진 형식을 확인해 주세요.")
                    raw=base64.b64decode(data.split(",",1)[1],validate=True)
                    with Image.open(io.BytesIO(raw)) as source, ImageOps.exif_transpose(source) as image:
                        with io.BytesIO() as normalized:
                            image.save(normalized,format="PNG")
                            photos.append({"name":self.upload(normalized.getvalue(),"png"),"width":image.width,"height":image.height})
                project["photos"]=photos;first_change=0
            if "bgm" in body:
                value=body["bgm"]
                if value:
                    if not isinstance(value,str) or "," not in value: raise ValueError("배경음악 파일을 확인해 주세요.")
                    raw=base64.b64decode(value.split(",",1)[1],validate=True)
                    if len(raw)>50*1024**2: raise ValueError("배경음악은 50MB 이하로 선택해 주세요.")
                    path=self._path(project_id).parent/"background.audio"
                    path.parent.mkdir(parents=True,exist_ok=True)
                    with av.open(io.BytesIO(raw)) as audio:
                        if not audio.streams.audio: raise ValueError("오디오 트랙이 있는 파일을 선택해 주세요.")
                    path.write_bytes(raw);project["bgm_path"]=str(path)
                else: project.pop("bgm_path",None)
                project["merged"]=None
            for run in project["renders"][first_change:]:
                if run.get("video_path"): run.update(stale=True,approved=False)
            if first_change<count or count_changed: project["merged"]=None
            project["renders"]=project["renders"][:count]
            while len(project["renders"])<count:
                project["renders"].append({"state":"empty","approved":False,"stale":False})
            project.update(definition=definition,revision=project["revision"]+1)
            self._write(project)
            return self._public(project)

    def start(self,project_id,index,revision=None):
        with self.lock:
            project=self._read(project_id)
            self._revision(project,revision)
            if type(index) is not int or not 0<=index<len(project["renders"]): raise ValueError("생성할 편을 선택해 주세요.")
            if project.get("active"): raise ValueError("현재 단계가 끝난 뒤 진행해 주세요.")
            if not project["photos"]: raise ValueError("공통 원본 사진을 등록해 주세요.")
            if index and not self._accepted(project["renders"][index-1]): raise ValueError("직전 영상을 확인하고 확정한 뒤 진행해 주세요.")
            compose_prompt(project["definition"]["common"],project["definition"]["clips"][index],index,project["definition"]["boundaries"])
            project.pop("auto_error",None)
            for run in project["renders"][index:]:
                run.update(approved=False,auto_approved=False)
                if run.get("video_path"): run["stale"]=True
            project["merged"]=None
            self._next_render(project,index)
            self._write(project);self._launch(project_id)
            return self._public(project)

    @staticmethod
    def _next_render(project,index,auto=False):
        project["active"]={"kind":"render","index":index,"job_id":None,
                           "auto":auto,"operation_id":uuid.uuid4().hex}
        project["renders"][index].update(state="preparing",pct=0,error=None)

    @staticmethod
    def _next_merge(project,auto=False):
        project["active"]={"kind":"merge","auto":auto,"operation_id":uuid.uuid4().hex}
        project.pop("merge_error",None)

    def start_auto(self,project_id,revision):
        with self.lock:
            project=self._read(project_id)
            if type(revision) is not int: raise ValueError("저장한 프로젝트 버전을 확인해 주세요.")
            self._revision(project,revision)
            if project.get("active"): raise ValueError("현재 단계가 끝난 뒤 자동 생성을 시작해 주세요.")
            runs=project["renders"]
            if not self._accepted(runs[0]) or runs[0].get("auto_approved"):
                raise ValueError("첫 편을 직접 확인하고 확정한 뒤 자동 생성을 시작해 주세요.")
            if not project["photos"]: raise ValueError("공통 원본 사진을 등록해 주세요.")
            index=next((i for i,run in enumerate(runs) if not self._accepted(run)),len(runs))
            for i,run in enumerate(runs[:index]):
                if not run.get("video_path") or not Path(run["video_path"]).is_file():
                    raise ValueError(f"{i+1}번 확정 영상 파일이 없습니다. 해당 편부터 다시 생성해 주세요.")
            definition=project["definition"]
            for i in range(index,len(runs)):
                try:compose_prompt(definition["common"],definition["clips"][i],i,definition["boundaries"])
                except (ValueError,TypeError,KeyError,AttributeError,IndexError,OverflowError):
                    raise ValueError(f"{i+1}번 편의 프롬프트와 동작 시각을 확인해 주세요.") from None
            if index<len(runs):
                self._require_checkpoint(project,runs[index-1].get("checkpoint"))
                for run in runs[index:]:
                    run.update(approved=False,auto_approved=False,stale=bool(run.get("video_path")))
                project["merged"]=None
                self._next_render(project,index,auto=True)
            else:
                self._next_merge(project,auto=True)
            project.pop("auto_error",None)
            self._write(project)
            self._launch(project_id)
            return self._public(project)

    @staticmethod
    def _accepted(run):
        return run.get("state")=="done" and run.get("approved") and not run.get("stale")

    @staticmethod
    def _observed_end(run):
        note=run.get("handoff") or {}
        if isinstance(note,dict) and run.get("version") and run["version"]==note.get("version") and not run.get("stale"):
            return note.get("text","")
        return ""

    def save_handoff(self,project_id,index,revision,version,text):
        if not isinstance(text,str) or len(text)>1000:
            raise ValueError("영상 끝 상태는 1,000자 이내로 적어 주세요.")
        with self.lock:
            project=self._read(project_id)
            if type(revision) is not int:raise ValueError("프로젝트 저장 버전을 확인해 주세요.")
            self._revision(project,revision)
            if project.get("active"):raise ValueError("생성·병합이 끝난 뒤 끝 상태를 저장해 주세요.")
            if type(index) is not int or not 0<=index<len(project["renders"])-1:
                raise ValueError("다음 편이 있는 영상을 선택해 주세요.")
            run=project["renders"][index]
            if run.get("state")!="done" or run.get("stale") or not version or run.get("version")!=version:
                raise ValueError("다시 생성된 영상입니다. 최신 결과의 끝 상태를 확인해 주세요.")
            text=text.strip()
            if text!=self._observed_end(run):
                if text:run["handoff"]={"version":version,"text":text,"source":"manual"}
                else:run.pop("handoff",None)
                for later in project["renders"][index+1:]:
                    later.update(approved=False,auto_approved=False,stale=bool(later.get("video_path")))
                project["merged"]=None
                project["revision"]+=1
                self._write(project)
            return self._public(project)

    def _resolve_handoff(self,project,index,cancel):
        prior=project["renders"][index-1]
        saved=self._observed_end(prior)
        if saved or not self.analyze_ending or not prior.get("version"):
            return saved
        path=Path(prior.get("video_path","")).resolve()
        if not path.is_relative_to(self.output) or not path.is_file():
            return ""
        definition=project["definition"]
        planned=definition["boundaries"][index].strip()
        if not planned:
            shots=(definition["clips"][index-1].get("draft") or {}).get("shots") or []
            planned=next((row[1] for row in reversed(shots) if isinstance(row,list) and len(row)==2 and isinstance(row[1],str) and row[1].strip()),"")
        with self.lock:
            current=self._read(project["id"])
            if cancel.is_set() or current["active"].get("cancelled"):
                raise ValueError("작업을 중지했습니다.")
            current["renders"][index].update(state="analyzing_end",pct=0)
            self._write(current)
        text=self.analyze_ending(path,planned,cancel)
        with self.lock:
            current=self._read(project["id"])
            if cancel.is_set() or current["active"].get("cancelled"):
                raise ValueError("작업을 중지했습니다.")
            run=current["renders"][index-1]
            if text and run.get("version")==prior["version"] and not run.get("stale"):
                run["handoff"]={"version":run["version"],"text":text,"source":"auto"}
                self._write(current)
                return text
        return ""

    def approve(self,project_id,index,revision=None):
        with self.lock:
            project=self._read(project_id)
            self._revision(project,revision)
            if type(index) is not int or not 0<=index<len(project["renders"]): raise ValueError("확정할 편을 선택해 주세요.")
            run=project["renders"][index]
            if project.get("active") or run.get("state")!="done" or run.get("stale"): raise ValueError("현재 설정으로 완료된 영상만 확정할 수 있습니다.")
            if index and not self._accepted(project["renders"][index-1]): raise ValueError("앞 영상을 먼저 확정해 주세요.")
            run.update(approved=True,auto_approved=False);self._write(project)
            return self._public(project)

    def start_merge(self,project_id,revision=None):
        with self.lock:
            project=self._read(project_id)
            self._revision(project,revision)
            if project.get("active"): raise ValueError("현재 단계가 끝난 뒤 병합해 주세요.")
            if not all(self._accepted(run) for run in project["renders"]): raise ValueError("모든 편을 확인하고 확정해 주세요.")
            project.pop("auto_error",None)
            self._next_merge(project)
            self._write(project);self._launch(project_id)
            return self._public(project)

    def cancel(self,project_id):
        with self.lock:
            project=self._read(project_id)
            operation=project.get("active")
            if not operation: return {"ok":True}
            project["active"]["cancelled"]=True;self._write(project)
            job_id=operation.get("job_id")
            if project_id in self.cancels: self.cancels[project_id].set()
        if job_id:
            try:self._story_permit(job_id,False)
            except (OSError,ValueError,http.client.HTTPException):pass
            try:
                with self._post("/queue",{"delete":[job_id]}) as response: response.read()
                with self._post("/interrupt",{"prompt_id":job_id}) as response: response.read()
            except (OSError,http.client.HTTPException):
                pass
        return {"ok":True}

    def _post(self,path,body):
        return self.comfy(path,json.dumps(body,ensure_ascii=False).encode(),{"Content-Type":"application/json"})

    def _story_permit(self,job_id,enabled):
        try:
            with self._post('/h3-video/story-permit',{'prompt_id':job_id,'enabled':enabled}) as response:
                state=json.load(response)
        except urllib.error.HTTPError as error:
            if error.code==404:
                raise ValueError('이어 만들기 우선 실행 확장 업데이트가 필요합니다. 기존 대기는 그대로 보류합니다.') from None
            raise ValueError('이어 만들기 우선 실행 상태를 확인하지 못했습니다. 다시 시도해 주세요.') from None
        if not isinstance(state,dict) or state.get('story_priority') is not True or enabled and state.get('paused') is not True:
            raise ValueError('기존 대기 보류를 확인하지 못해 이어 만들기를 제출하지 않았습니다.')

    def _launch(self,project_id):
        if project_id in self.workers: return
        event=threading.Event();self.cancels[project_id]=event
        thread=threading.Thread(target=self._work,args=(project_id,event),daemon=True)
        self.workers[project_id]=thread;thread.start()

    def _reference(self,project):
        photos=project["photos"]
        items=[{"type":"image","enabled":True,"value":photo["name"],"source_width":photo["width"],"source_height":photo["height"],"slot":i,"order":i,"start":i,"duration":1,"id":f"reference-{i}"} for i,photo in enumerate(photos)]
        return {"entry":{"images":[photo["name"] for photo in photos]},"prompt":{DIRECTOR:{"inputs":{"timeline_data":json.dumps({"items":items})}}}}

    def _checkpoint(self,project,parent,path):
        directory=self.output/"df_h3_continuity"/project["id"]
        with (directory/"latest.json").open(encoding="utf-8") as handle: identifier=json.load(handle)["clip_id"]
        if not isinstance(identifier,str) or not re.fullmatch(r"[0-9a-f]{32}",identifier): raise ValueError("이어 생성 기준을 확인하지 못했습니다.")
        with (directory/identifier/"clip.json").open(encoding="utf-8") as handle: metadata=json.load(handle)
        if metadata.get("status")!="ready" or metadata.get("session")!=project["id"] or metadata.get("parent_id","")!=(parent or "") or Path(metadata.get("output_path","")).resolve()!=path:
            raise ValueError("이번 영상의 이어 생성 기준이 맞지 않습니다.")
        return identifier

    def _require_checkpoint(self,project,identifier):
        if not isinstance(identifier,str) or not re.fullmatch(r"[0-9a-f]{32}",identifier):
            raise ValueError("이어 생성 기준이 없습니다. 앞 편을 다시 생성해 주세요.")
        folder=self.output/"df_h3_continuity"/project["id"]/identifier
        try:
            metadata=json.loads((folder/"clip.json").read_bytes())
            tensor=folder/("delta.safetensors" if metadata.get("schema")==2 else "latent.safetensors")
            if metadata.get("status")=="ready" and metadata.get("session")==project["id"] and tensor.is_file():
                return metadata
        except (OSError,ValueError,AttributeError):
            pass
        raise ValueError("이어 생성 기준 파일을 확인하지 못했습니다. 앞 편을 다시 생성해 주세요.")

    def _work(self,project_id,cancel):
        index=None;operation=None;permit_id=None
        try:
            with self.lock: project=self._read(project_id)
            operation=project["active"]
            index=operation.get("index")
            auto=operation.get("auto",False)
            if operation.get("cancelled"): raise ValueError("작업을 중지했습니다.")
            if operation["kind"]=="merge":
                destination=self.output/"story"/project_id/(uuid.uuid4().hex+".mp4")
                path=self.merge([Path(run["video_path"]) for run in project["renders"]],destination,cancel,project.get("bgm_path"))
                with self.lock:
                    project=self._read(project_id)
                    if cancel.is_set() or project["active"].get("cancelled"):
                        Path(path).unlink(missing_ok=True)
                        raise ValueError("병합을 취소했습니다.")
                    project["merged"]={"state":"done","video_path":str(path),"version":uuid.uuid4().hex}
                    project["active"]=None;self._write(project)
                return
            permit_id=operation.get('job_id') or str(uuid.uuid4())
            definition=project["definition"];common=dict(definition["common"],reference_count=len(project["photos"]));clip=definition["clips"][index]
            parent=project["renders"][index-1].get("checkpoint") if index else None
            if index and not parent: raise ValueError("직전 영상의 이어 생성 기준이 없습니다. 직전 단계를 다시 생성해 주세요.")
            seconds=clip_seconds(clip)
            context_frames=None
            if index and not operation.get("job_id"):
                source=self._require_checkpoint(project,parent)
                source_frames=source.get("frames")
                if source_frames is None:
                    source_frames=sum(round(24*visible_seconds(clip_seconds(prior),i)) for i,prior in enumerate(definition["clips"][:index]))
                context_frames=overlap_frames(seconds,source_frames)
            self._story_permit(permit_id,True)
            if not operation.get("job_id"):
                ending=self._resolve_handoff(project,index,cancel) if index else ""
                prompt=compose_prompt(common,clip,index,definition["boundaries"],context_frames,observed_end=ending)
                seed=str(clip.get("seed") or random.randint(1,2**53))
                request={**common,"prompt":prompt,"mode":"REF2VA","duration":seconds,"count":1,"anchor":index==0,"seed":seed}
                prepared=self.prepare(request,self._reference(project))
                if index and (prepared["width"],prepared["height"]) != (project["renders"][0].get("width"),project["renders"][0].get("height")):
                    raise ValueError("앞 영상과 생성 크기가 다릅니다. 공통 크기 설정을 확인해 주세요.")
                # Keep resolved direction tokens from the normal preparation pipeline.
                resolved=prepared["prompt"][DIRECTOR]["inputs"].get("prompt",prompt)
                graph=continuation_graph(prepared["prompt"],project_id,index,parent,resolved,seconds,
                                         context_frames=context_frames,include_photos=uses_photo_references(common,index))
                job_id=permit_id
                with self.lock:
                    project=self._read(project_id)
                    if project["active"].get("cancelled"): raise ValueError("작업을 중지했습니다.")
                    project["active"]["job_id"]=job_id
                    project["renders"][index].update(job_id=job_id,seed=int(seed),parent_checkpoint=parent,
                        state="queued",pct=0,width=prepared["width"],height=prepared["height"])
                    self._write(project)
                    self.track(job_id,graph)
                    # The ID is persisted first; a lost response must never cause duplicate jobs.
                    try:
                        with self._post("/prompt",{"prompt_id":job_id,"prompt":graph,"client_id":self.client_id}) as response:
                            result=json.load(response)
                        if result.get("prompt_id")!=job_id: raise ValueError("생성 요청을 확인하지 못했습니다.")
                    except urllib.error.HTTPError:
                        raise ValueError("이어 생성 요청을 처리하지 못했습니다. 모델·설정을 확인해 주세요.") from None
                    except (urllib.error.URLError,TimeoutError,ConnectionError,http.client.HTTPException,json.JSONDecodeError):
                        # Acceptance is uncertain; follow the saved ID without resubmitting.
                        pass
            else: job_id=operation["job_id"]
            missing=0
            while not cancel.is_set():
                try: state=self.status(job_id)
                except (OSError,http.client.HTTPException,json.JSONDecodeError):
                    # URLError·TimeoutError·ConnectionResetError 는 모두 OSError. ComfyUI 작업은 계속 돌고 있을 수 있다
                    if cancel.wait(2): break
                    continue
                if state["state"]=="done":
                    path=media_path(self.output,state.get("video"))
                    if not path.is_file(): raise ValueError("이번 단계의 완료 출력을 확인하지 못했습니다.")
                    checkpoint=self._checkpoint(project,parent,path)
                    if auto:self._require_checkpoint(project,checkpoint)
                    with self.lock:
                        project=self._read(project_id)
                        if project["active"].get("cancelled"): raise ValueError("작업을 중지했습니다.")
                        project["renders"][index].update(state="done",approved=auto,auto_approved=auto,stale=False,pct=100,video_path=str(path),checkpoint=checkpoint,error=None,version=uuid.uuid4().hex)
                        if auto and index+1<len(project["renders"]):
                            self._next_render(project,index+1,auto=True)
                        elif auto:
                            self._next_merge(project,auto=True)
                        else:
                            project["active"]=None
                        self._write(project)
                    return
                if state["state"]=="error": raise ValueError("이번 단계의 생성이 중단됐습니다. 이전 단계는 유지됩니다.")
                missing=missing+1 if state["state"]=="unknown" else 0
                if missing>=10: raise ValueError("생성 요청을 찾지 못했습니다. 중복 요청 없이 중지했습니다.")
                with self.lock:
                    project=self._read(project_id)
                    project["renders"][index].update(state=state["state"],pct=state.get("pct",0),position=state.get("position"),label=state.get("label",""))
                    try: self._write(project)
                    except OSError: pass  # 진행 표시만 한 번 건너뛴다. 생성 작업은 계속 돌고 있으므로 실패로 끝내지 않는다
                cancel.wait(2)
            raise ValueError("작업을 중지했습니다.")
        except (OSError,ValueError,KeyError,TypeError,RuntimeError,http.client.HTTPException) as error:
            with self.lock:
                project=self._read(project_id)
                message=str(error) if isinstance(error,ValueError) else "현재 단계를 완료하지 못했습니다. 이전 단계는 유지됩니다."
                if operation and operation.get("auto"):
                    project["auto_error"]={"index":index,"message":message,
                                           "cancelled":bool(project["active"].get("cancelled"))}
                if index is not None: project["renders"][index].update(state="error",error=message,approved=False,auto_approved=False)
                else: project["merge_error"]=message
                project["active"]=None;self._write(project)
        finally:
            if permit_id:
                try:self._story_permit(permit_id,False)
                except (OSError,ValueError,http.client.HTTPException):pass
            with self.lock:
                self.workers.pop(project_id,None);self.cancels.pop(project_id,None)
                # A new action may arrive after completion was saved but before this
                # thread releases its worker slot. Hand it off instead of stranding it.
                active=self._read(project_id).get("active")
                if active and operation and active.get("operation_id")!=operation.get("operation_id"):
                    self._launch(project_id)

    def video(self,project_id,which):
        with self.lock:
            project=self._read(project_id)
            if which=="merged": run=project.get("merged") or {}
            else:
                index=int(which)
                if not 0<=index<len(project["renders"]): raise ValueError("영상을 선택해 주세요.")
                run=project["renders"][index]
            path=Path(run.get("video_path","")).resolve()
            if not run.get("video_path") or not path.is_relative_to(self.output) or not path.is_file():
                raise ValueError("선택한 단계의 영상이 아직 준비되지 않았습니다.")
            relative=path.relative_to(self.output)
            return {"filename":relative.name,"subfolder":relative.parent.as_posix(),"type":"output"}
