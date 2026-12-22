const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element extends EventTarget {
  constructor() {
    super();
    this.dataset = {};
    this.parts = new Map();
  }
  querySelector(selector) {
    if (!this.parts.has(selector)) this.parts.set(selector, new Element());
    return this.parts.get(selector);
  }
  setAttribute(key, value) { this[key] = value; }
  remove() { this.removed = true; }
  emit(event) { this.dispatchEvent(new Event(event)); }
}

class Video extends Element {
  constructor(loop) {
    super();
    this.duration = NaN;
    this.currentTime = 0;
    this.paused = true;
    this.loop = loop;
    this.ownerDocument = {createElement: () => new Element()};
  }
  after(panel) { this.panel = panel; }
  play() { this.paused = false; this.emit('play'); return Promise.resolve(); }
  pause() { this.paused = true; this.emit('pause'); }
  requestVideoFrameCallback(callback) { this.callback = callback; return 1; }
  cancelVideoFrameCallback() { this.callback = null; }
}

const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../simple_ui/video-range.js'), 'utf8'), context);
const range = context.window.H3VideoRange;
const video = new Video(true);
range.attach(video);
const panel = video.panel;
const start = panel.querySelector('[data-start]');
const end = panel.querySelector('[data-end]');
const toggle = panel.querySelector('[data-toggle]');
assert.equal(start.disabled, true);
assert.equal(end.disabled, true);
video.duration = 8;
video.emit('loadedmetadata');
assert.equal(start.disabled, false);

video.currentTime = 1.2;
start.onclick();
video.currentTime = 1.25;
end.onclick();
assert.equal(range.active(video), false, 'Reject a range shorter than a tenth of a second');
assert.equal(toggle.disabled, true);
video.currentTime = 2.5;
end.onclick();
assert.equal(video.currentTime, 1.2);
assert.equal(range.startTime(video), 1.2);
assert.equal(video.loop, false);
assert.equal(toggle['aria-pressed'], 'true');

video.currentTime = 2.49;
video.callback(0, {mediaTime:2.51});
assert.equal(video.currentTime, 1.2, 'Presented frames can enforce the endpoint before timeupdate');
video.currentTime = 2.7;
video.emit('timeupdate');
assert.equal(video.currentTime, 1.2, 'timeupdate covers browsers without frame callbacks');
video.pause();
assert.equal(video.callback, null);
video.currentTime = 5;
video.emit('timeupdate');
assert.equal(video.currentTime, 5, 'Paused scrubbing can set new marks');
video.play();
assert.equal(video.currentTime, 1.2);

video.currentTime = 8;
video.pause();
end.onclick();
video.currentTime = 8;
video.pause();
video.emit('ended');
assert.equal(video.paused, false);
assert.equal(video.currentTime, 1.2, 'An end mark at the last frame restarts playback');
range.wholeLoop(video, false);
toggle.onclick();
assert.equal(video.loop, false, 'Turning off segment repeat restores the selected gallery play order');
assert.equal(range.startTime(video), 0);
toggle.onclick();
panel.open = true;
range.reset(video);
assert.equal(range.active(video), false);
assert.equal(panel.open, false);
assert.equal(end.disabled, true, 'A reused video has no interval from the prior clip');

range.wholeLoop(video, true);
const other = new Video(true);
other.duration = 5;
range.attach(other);
other.panel.querySelector('[data-start]').onclick();
other.currentTime = 2;
other.panel.querySelector('[data-end]').onclick();
assert.equal(range.active(video), false);
assert.equal(range.active(other), true);
range.detach(other);
assert.equal(other.loop, true);
assert.equal(other.panel.removed, true);
assert.equal(other.callback, null);
other.currentTime = 3;
other.emit('timeupdate');
assert.equal(other.currentTime, 3, 'Closing a player removes loop listeners');
