"""Hold the next dequeue without touching running work or queued payloads."""
import json
import copy
import heapq
import os
from pathlib import Path
import time
import uuid


class QueuePauseGate:
    def __init__(self, queue, state_path):
        self.queue=queue;self.condition=queue.not_empty;self.original_get=queue.get
        self.path=Path(state_path);self.storage_error=False
        self.story_ids=set();self.story_started=set()
        try:
            value=json.loads(self.path.read_text(encoding='utf-8'))
            if type(value.get('paused')) is not bool:raise ValueError('Invalid pause state')
            permitted=value.get('story_ids',[])
            if not isinstance(permitted,list) or not all(self.valid_id(pid) for pid in permitted):raise ValueError('Invalid story permits')
            self.story_ids=set(permitted)
            self.paused=value['paused']
        except FileNotFoundError:self.paused=False
        except (OSError,ValueError,AttributeError):self.paused=True;self.storage_error=True

    def install(self):
        self.queue.get=self.get
        return self

    def snapshot(self):
        with self.condition:
            running=len(self.queue.currently_running)
            running_ids={item[1] for item in self.queue.currently_running.values()}
            self.story_started.intersection_update(running_ids)
            return dict(supported=True,paused=self.paused,
                        state=('finishing' if running else 'paused') if self.paused else 'running',
                        running=running,pending=len(self.queue.queue),storage_error=self.storage_error,
                        story_priority=True,story_running=len(self.story_started),
                        story_pending=sum(item[1] in self.story_ids for item in self.queue.queue))

    @staticmethod
    def valid_id(value):
        try:return isinstance(value,str) and str(uuid.UUID(value))==value
        except (ValueError,AttributeError):return False

    def _save(self, paused, story_ids):
        temporary=self.path.with_name(self.path.name+'.writing')
        with temporary.open('w',encoding='utf-8') as handle:
            json.dump({'paused':paused,'story_ids':sorted(story_ids)},handle)
            handle.flush();os.fsync(handle.fileno())
        os.replace(temporary,self.path)
        self.paused=paused;self.story_ids=set(story_ids);self.storage_error=False

    def set_paused(self, paused):
        if type(paused) is not bool:raise ValueError('Pause state must be boolean')
        with self.condition:
            self._save(paused,self.story_ids)
            self.condition.notify_all()
            return self.snapshot()

    def story_permit(self, prompt_id, enabled):
        if not self.valid_id(prompt_id) or type(enabled) is not bool:raise ValueError('Invalid story permit')
        with self.condition:
            permitted=set(self.story_ids)
            if enabled:permitted.add(prompt_id)
            else:permitted.discard(prompt_id)
            # A story request holds ordinary work until the user explicitly resumes.
            self._save(True if enabled else self.paused,permitted)
            if enabled and any(item[1]==prompt_id for item in self.queue.currently_running.values()):
                self.story_started.add(prompt_id)
            self.condition.notify_all()
            return self.snapshot()

    def _take_story(self, index):
        item=self.queue.queue[index]
        # Native PromptQueue bookkeeping, preserving the ORIGINAL tuple/priority.
        # No graph, seed, extra data or unrelated queue item is rewritten.
        running=copy.deepcopy(item)
        self._save(self.paused,self.story_ids-{item[1]})
        self.queue.queue.pop(index);heapq.heapify(self.queue.queue)
        task_id=self.queue.task_counter
        self.queue.currently_running[task_id]=running
        self.queue.task_counter+=1
        self.story_started.add(item[1])
        self.queue.server.queue_updated()
        return item,task_id

    def get(self, timeout=None):
        deadline=None if timeout is None else time.monotonic()+timeout
        with self.condition:
            while True:
                candidates=[i for i,item in enumerate(self.queue.queue) if item[1] in self.story_ids]
                if candidates and not self.storage_error:
                    index=min(candidates,key=lambda i:self.queue.queue[i][0])
                    try:return self._take_story(index)
                    except OSError:
                        # Failed permit consumption cannot release ordinary work.
                        self.paused=True;self.storage_error=True
                if not self.paused and self.queue.queue:
                    return self.original_get(timeout=0)
                remaining=None if deadline is None else deadline-time.monotonic()
                if remaining is not None and remaining<=0:return None
                self.condition.wait(timeout=remaining)
