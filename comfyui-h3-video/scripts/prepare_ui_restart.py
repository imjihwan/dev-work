"""Hand off UI progress and the latest reviewed story proposal without applying either."""
import json
import os
from pathlib import Path
import urllib.parse
import urllib.request
import urllib.error
import time

PROJECT = Path(__file__).resolve().parents[1]
_comfy = Path(os.environ["SIMPLEUI_COMFY"]) if os.environ.get("SIMPLEUI_COMFY") else (
    PROJECT / "ComfyUI" if (PROJECT / "ComfyUI").is_dir() else Path.home() / "ComfyUI")
HOME = _comfy / "simple_ui"


def read(path):
    with urllib.request.urlopen(path, timeout=8) as response:
        return json.load(response)


story_home = HOME / "story_data"
if story_home.is_dir():
    for state_file in story_home.glob("*/project.json"):
        if json.loads(state_file.read_text(encoding="utf-8")).get("active"):
            raise SystemExit("A UI-owned story operation is still active; no process was stopped.")
story_proposal = None
chat_file = HOME / "production-chat.json"
if chat_file.is_file():
    try:
        chat_state = json.loads(chat_file.read_text(encoding="utf-8"))
    except (OSError, ValueError, AttributeError):
        raise SystemExit("Cannot verify assistant idle state; no process was stopped.") from None
    if chat_state.get("active"):
        raise SystemExit("A UI-owned assistant operation is still active; no process was stopped.")
    messages = chat_state.get("messages", [])
    last = messages[-1] if messages else {}
    turn = chat_state.get("latest_turn")
    created = chat_file.stat().st_mtime
    if turn and time.time() - created < 900 and (last.get("plan") or {}).get("state") == "확인 대기":
        try:
            proposal = read("http://127.0.0.1:8190/api/production-assistant/status?id=" + urllib.parse.quote(turn))
        except urllib.error.URLError:
            proposal = {}
        actions = (proposal.get("production") or {}).get("actions", [])
        if (proposal.get("state") == "done" and proposal.get("chat_message_id") == last.get("id") and len(actions) == 1
                and actions[0].get("path") == "/api/story/save"):
            story_proposal = {"turn": turn, "message": last["id"], "created": created, "plan": proposal["production"]}
try:
    bulk=read("http://127.0.0.1:8190/api/queue/bulk-progress")
except urllib.error.HTTPError as exc:
    if exc.code!=404:raise SystemExit("Cannot verify queue edit state; no process was stopped.") from None
except urllib.error.URLError:
    bulk={}
else:
    if bulk.get("state")=="running":raise SystemExit("A queue bulk edit is still running; no process was stopped.")
history_file = HOME / "history.json"
history = json.loads(history_file.read_text(encoding="utf-8")) if history_file.is_file() else []
own_ids = {entry["id"] for entry in history}
try:
    live = read("http://127.0.0.1:8188/queue")
except OSError:
    live = {"queue_running": [], "queue_pending": []}  # ComfyUI 가 꺼져 있으면 넘겨줄 진행 상태가 없다
jobs = [item for item in live["queue_running"] + live["queue_pending"] if item[1] in own_ids]
running_ids = {item[1] for item in live["queue_running"]}
progress, clients = {}, []
for item in jobs:
    identity, graph, extra = item[1], item[2], item[3]
    # Pending rows already have a known state; hundreds of separate status
    # requests would repeatedly serialize the entire native queue during restart.
    status = read("http://127.0.0.1:8190/api/status?id=" + urllib.parse.quote(identity)) if identity in running_ids else {"pct":0,"label":"대기"}
    progress[identity] = {"classes": {key: node["class_type"] for key, node in graph.items()},
                          "pct": status.get("pct", 0), "label": status.get("label", "대기"),
                          **{key:status[key] for key in ("generation_started_at","elapsed_estimated") if key in status}}
    client = extra.get("client_id")
    if client and client not in clients:
        clients.append(client)
destination = HOME / "ui-restart-state.tmp"
assert destination.resolve().is_relative_to(HOME.resolve())
temporary = destination.with_suffix(".writing.tmp")
handoff = {"client_id": clients[-1] if clients else None, "client_ids": clients, "progress": progress}
if story_proposal:
    handoff["story_proposal"] = story_proposal
temporary.write_text(json.dumps(handoff), encoding="utf-8")
os.replace(temporary, destination)
print("Prepared UI restart state. No jobs or proposals were executed.")
