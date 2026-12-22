(() => {
  const players = new WeakMap();
  const minRange = 0.1;

  function timestamp(seconds) {
    const ticks = Math.round(seconds * 100);
    const minutes = Math.floor(ticks / 6000);
    const whole = Math.floor(ticks / 100) % 60;
    return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ticks % 100).padStart(2, '0')}`;
  }

  function attach(video, {after = video, onLayout} = {}) {
    if (players.has(video)) return;
    const panel = video.ownerDocument.createElement('details');
    panel.className = 'video-range';
    panel.innerHTML = `<summary>구간 반복</summary>
      <div class="video-range-controls" role="group" aria-label="영상 반복 구간">
        <button type="button" data-start title="현재 재생 위치를 시작점으로 지정">시작점 찍기</button>
        <button type="button" data-end title="현재 재생 위치를 끝점으로 지정">끝점 찍기</button>
        <button type="button" data-toggle aria-pressed="false">반복 켜기</button>
        <button type="button" data-clear>초기화</button>
      </div>
      <div class="video-range-status" role="status"></div>`;
    after.after(panel);
    const summary = panel.querySelector('summary');
    const startButton = panel.querySelector('[data-start]');
    const endButton = panel.querySelector('[data-end]');
    const toggle = panel.querySelector('[data-toggle]');
    const clear = panel.querySelector('[data-clear]');
    const status = panel.querySelector('[role=status]');
    const player = {panel, start: null, active: false, wholeLoop: video.loop, reset, destroy};
    let end = null, frame = null;
    players.set(video, player);

    const ready = () => Number.isFinite(video.duration) && video.duration >= minRange;
    function render() {
      const {start, active} = player;
      summary.textContent = active ? `구간 반복 ${timestamp(start)}–${timestamp(end)}` : '구간 반복';
      panel.dataset.active = String(active);
      startButton.textContent = start === null ? '시작점 찍기' : `시작 ${timestamp(start)}`;
      endButton.textContent = end === null ? '끝점 찍기' : `끝 ${timestamp(end)}`;
      startButton.disabled = !ready();
      endButton.disabled = !ready() || start === null;
      toggle.disabled = end === null;
      toggle.setAttribute('aria-pressed', String(active));
      toggle.textContent = active ? '반복 끄기' : '반복 켜기';
      clear.disabled = start === null;
    }
    function stopWatching() {
      if (frame !== null) video.cancelVideoFrameCallback?.(frame);
      frame = null;
    }
    function watchFrames() {
      if (frame !== null || !player.active || video.paused || !video.requestVideoFrameCallback) return;
      frame = video.requestVideoFrameCallback((_, info) => {
        frame = null;
        if (player.active && !video.paused && !video.seeking && info.mediaTime >= end) video.currentTime = player.start;
        watchFrames();
      });
    }
    function checkTime() {
      if (!player.active || video.paused || video.seeking) return;
      if (video.currentTime >= end || video.currentTime < player.start - 0.02) video.currentTime = player.start;
      watchFrames();
    }
    function playFromStart() {
      video.currentTime = player.start;
      video.play()?.catch(() => { if (player.active) status.textContent = '영상의 재생 버튼을 눌러 주세요.'; });
    }
    function setActive(active) {
      player.active = active;
      video.loop = !active && player.wholeLoop;
      if (active) playFromStart();
      else stopWatching();
      render();
    }
    function reset() {
      player.start = end = null;
      status.textContent = '';
      setActive(false);
    }
    function durationChanged() {
      if (!ready() || player.start >= video.duration || end > video.duration) reset();
      else render();
    }
    function restartAtEnd() {
      if (player.active) playFromStart();
    }
    startButton.onclick = () => {
      if (!ready()) return;
      if (video.currentTime > video.duration - minRange) {
        status.textContent = '시작점을 영상 끝보다 0.1초 이상 앞에 잡아 주세요.';
        return;
      }
      status.textContent = '재생 막대를 옮겨 끝점을 찍어 주세요.';
      player.start = video.currentTime;
      end = null;
      setActive(false);
    };
    endButton.onclick = () => {
      if (!ready() || player.start === null) return;
      const time = Math.min(video.currentTime, video.duration);
      if (time - player.start < minRange - 0.000001) {
        status.textContent = '끝점은 시작점보다 0.1초 이상 뒤에 잡아 주세요.';
        return;
      }
      end = time;
      status.textContent = '';
      setActive(true);
    };
    toggle.onclick = () => { if (end !== null) { status.textContent = ''; setActive(!player.active); } };
    clear.onclick = reset;
    if (onLayout) panel.addEventListener('toggle', onLayout);
    const events = {loadedmetadata: durationChanged, durationchange: durationChanged, emptied: reset,
      play: checkTime, timeupdate: checkTime, pause: stopWatching, ended: restartAtEnd};
    for (const [event, listener] of Object.entries(events)) video.addEventListener(event, listener);
    function destroy() {
      reset();
      for (const [event, listener] of Object.entries(events)) video.removeEventListener(event, listener);
      if (onLayout) panel.removeEventListener('toggle', onLayout);
      panel.remove();
      players.delete(video);
    }
    render();
  }

  window.H3VideoRange = {
    attach,
    controlsHeight(container) {
      return Math.max(0, ...Array.from(container.querySelectorAll('.video-range'), panel => panel.offsetHeight + 4));
    },
    detach(video) { players.get(video)?.destroy(); },
    reset(video) {
      const player = players.get(video);
      if (player) { player.reset(); player.panel.open = false; }
    },
    active(video) { return players.get(video)?.active === true; },
    startTime(video) {
      const player = players.get(video);
      return player?.active ? player.start : 0;
    },
    wholeLoop(video, enabled) {
      const player = players.get(video);
      if (player) player.wholeLoop = enabled;
      video.loop = enabled && !player?.active;
    },
  };
})();
