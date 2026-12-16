// Buddy: a routine, reward and sleep screen for one kid.
// Everything is stored on the device in localStorage. There is no server.
'use strict';

var VERSION = '0.1.0';
var STORE_KEY = 'buddy.v1';

var DEFAULTS = {
  childName: '',
  pin: '1234',
  stars: 0,
  voice: { on: true, voiceURI: '' },
  routines: [
    { id: 'morning', name: 'Morning', icon: 'sun', color: '#f59e0b', start: '07:00', end: '08:30', tasks: [
      { id: 'm1', label: 'Get dressed', icon: 'shirt', stars: 1, minutes: 0 },
      { id: 'm2', label: 'Eat breakfast', icon: 'bowl', stars: 1, minutes: 0 },
      { id: 'm3', label: 'Brush teeth', icon: 'toothbrush', stars: 1, minutes: 2 },
      { id: 'm4', label: 'Brush hair', icon: 'comb', stars: 1, minutes: 0 },
      { id: 'm5', label: 'Shoes on', icon: 'shoes', stars: 1, minutes: 0 },
      { id: 'm6', label: 'Pack backpack', icon: 'backpack', stars: 1, minutes: 0 }
    ] },
    { id: 'afternoon', name: 'After school', icon: 'backpack', color: '#10b981', start: '15:00', end: '17:30', tasks: [
      { id: 'a1', label: 'Unpack backpack', icon: 'backpack', stars: 1, minutes: 0 },
      { id: 'a2', label: 'Wash hands', icon: 'wash', stars: 1, minutes: 0 },
      { id: 'a3', label: 'Snack', icon: 'apple', stars: 1, minutes: 0 },
      { id: 'a4', label: 'Reading', icon: 'book', stars: 1, minutes: 15 },
      { id: 'a5', label: 'Clean up toys', icon: 'toys', stars: 1, minutes: 0 }
    ] },
    { id: 'bedtime', name: 'Bedtime', icon: 'moon', color: '#6366f1', start: '19:00', end: '20:00', tasks: [
      { id: 'b1', label: 'Bath', icon: 'bath', stars: 1, minutes: 0 },
      { id: 'b2', label: 'Pajamas on', icon: 'shirt', stars: 1, minutes: 0 },
      { id: 'b3', label: 'Brush teeth', icon: 'toothbrush', stars: 1, minutes: 2 },
      { id: 'b4', label: 'Potty', icon: 'toilet', stars: 1, minutes: 0 },
      { id: 'b5', label: 'Read a book', icon: 'book', stars: 1, minutes: 15 }
    ] }
  ],
  sleep: {
    bedtime: '20:00', wake: '07:00', wakeScreenMin: 45,
    glow: 25,
    noiseOn: true, noiseType: 'pink', noiseVolume: 0.35,
    alarmOn: true, alarmStyle: 'chime', alarmVolume: 0.7, alarmMaxMin: 15
  },
  rewards: [
    { id: 'r1', label: 'Extra book at bedtime', icon: 'book', cost: 5 },
    { id: 'r2', label: 'Pick what is for dinner', icon: 'plate', cost: 10 },
    { id: 'r3', label: 'Special outing', icon: 'trophy', cost: 30 }
  ],
  // Runtime state that also needs to survive a reload.
  day: { date: '', done: {} },
  wakeAck: '',
  alarmFiredFor: '',
  test: null,
  log: []
};

// ---------- storage ----------

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function merge(def, saved) {
  if (saved === undefined || saved === null) return clone(def);
  if (Array.isArray(def) || def === null || typeof def !== 'object') return saved;
  var out = {};
  Object.keys(saved).forEach(function (k) { out[k] = saved[k]; });
  Object.keys(def).forEach(function (k) { out[k] = merge(def[k], saved[k]); });
  return out;
}

function load() {
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) return merge(DEFAULTS, JSON.parse(raw));
  } catch (e) {}
  return clone(DEFAULTS);
}

var S = load();

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
}

function log(kind, msg) {
  S.log.unshift({ t: Date.now(), k: kind, m: msg });
  if (S.log.length > 400) S.log.length = 400;
  save();
}
Sound.setLogger(log);

// ---------- helpers ----------

function uid() { return Math.random().toString(36).slice(2, 9); }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function toMin(hm) { var p = String(hm || '0:0').split(':'); return (+p[0]) * 60 + (+p[1]); }
function nowMin(d) { d = d || new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
function inWindow(m, start, end) {
  var s = toMin(start), e = toMin(end);
  return s <= e ? (m >= s && m < e) : (m >= s || m < e);
}
function dateKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function fmtClock(d) {
  var h = d.getHours(), m = d.getMinutes();
  return { hm: ((h % 12) || 12) + ':' + String(m).padStart(2, '0'), ap: h < 12 ? 'AM' : 'PM' };
}
function fmtHM(hm) {
  var p = hm.split(':'), h = +p[0];
  return ((h % 12) || 12) + ':' + p[1] + ' ' + (h < 12 ? 'AM' : 'PM');
}
function fmtStamp(t) {
  var d = new Date(t);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + fmtClock(d).hm + ':' + String(d.getSeconds()).padStart(2, '0') + ' ' + fmtClock(d).ap;
}
function greetingName() { return S.childName ? ', ' + S.childName : ''; }

function findRoutine(id) { return S.routines.filter(function (r) { return r.id === id; })[0]; }
function activeRoutine(d) {
  var m = nowMin(d);
  return S.routines.filter(function (r) { return inWindow(m, r.start, r.end); })[0] || null;
}
function nextRoutine(d) {
  var m = nowMin(d), best = null, bestGap = 1e9;
  S.routines.forEach(function (r) {
    var gap = (toMin(r.start) - m + 1440) % 1440;
    if (gap < bestGap) { bestGap = gap; best = r; }
  });
  return best;
}
function isDone(rid, tid) { return !!(S.day.done[rid] && S.day.done[rid][tid]); }
function doneCount(r) { return r.tasks.filter(function (t) { return isDone(r.id, t.id); }).length; }

function ensureToday() {
  var k = dateKey();
  if (S.day.date !== k) {
    S.day = { date: k, done: {} };
    save();
    return true;
  }
  return false;
}

// ---------- speech ----------

var speechUnlocked = false;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  var voices = speechSynthesis.getVoices();
  if (S.voice.voiceURI) {
    var v = voices.filter(function (x) { return x.voiceURI === S.voice.voiceURI; })[0];
    if (v) return v;
  }
  return voices.filter(function (x) { return /^en(-|_)US/i.test(x.lang); })[0] || null;
}
function say(text) {
  if (!S.voice.on || !('speechSynthesis' in window)) return;
  try {
    var u = new SpeechSynthesisUtterance(text);
    var v = pickVoice();
    if (v) u.voice = v;
    u.rate = 0.95; u.pitch = 1.1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch (e) {}
}
function unlockSpeech() {
  if (speechUnlocked || !('speechSynthesis' in window)) return;
  speechUnlocked = true;
  try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
}

// ---------- screen wake lock ----------

var wakeLock = null, lastWakeErr = '';
function keepAwake() {
  if (!('wakeLock' in navigator) || wakeLock || document.visibilityState !== 'visible') return;
  navigator.wakeLock.request('screen').then(function (wl) {
    wakeLock = wl; lastWakeErr = '';
    log('screen', 'wake lock on');
    wl.addEventListener('release', function () { wakeLock = null; log('screen', 'wake lock released'); });
  }).catch(function (e) {
    var msg = (e && e.name) || 'error';
    if (msg !== lastWakeErr) { lastWakeErr = msg; log('screen', 'wake lock failed: ' + msg); }
  });
}

// ---------- mode ----------

var UI = {
  lastMode: null, lastActiveId: undefined, selected: null,
  overlay: null, timer: null, parentTab: 'routines',
  pin: '', pinThen: null, pinError: false,
  peekUntil: 0, spoken: {}
};

function mode(d) {
  d = d || new Date();
  var t = d.getTime();
  if (UI.overlay === 'parent') return 'parent';
  if (S.test) return t < S.test.wakeAt ? 'night' : 'wake';
  var m = nowMin(d);
  if (inWindow(m, S.sleep.bedtime, S.sleep.wake)) return 'night';
  var w = toMin(S.sleep.wake);
  var wakeEnd = (w + (+S.sleep.wakeScreenMin || 30)) % 1440;
  if (S.wakeAck !== dateKey(d) && inWindow(m, S.sleep.wake, Math.floor(wakeEnd / 60) + ':' + (wakeEnd % 60))) return 'wake';
  return 'day';
}

function startNoiseIfWanted() {
  if (S.sleep.noiseOn && !Sound.noisePlaying()) {
    if (Sound.noiseStart(S.sleep.noiseType, +S.sleep.noiseVolume, 8)) log('night', 'sleep sounds started');
  }
}

function onModeChange(prev, next) {
  log('mode', (prev || 'start') + ' -> ' + next);
  if (next === 'night') {
    if (Sound.running()) startNoiseIfWanted();
    else log('night', 'sleep sounds waiting for a tap (audio ' + Sound.state() + ')');
    if (prev === 'day') say('Goodnight' + greetingName() + '. Sweet dreams.');
  }
  if (prev === 'night' && next !== 'night') Sound.noiseStop(20);
  if (next === 'wake') fireAlarmOnce();
  if (prev === 'wake' && next !== 'wake') Sound.alarmStop();
}

function fireAlarmOnce() {
  var key = S.test ? 'test-' + S.test.wakeAt : dateKey();
  if (S.alarmFiredFor === key) return;
  S.alarmFiredFor = key; save();
  if (!S.sleep.alarmOn) { log('alarm', 'wake time reached, alarm sound is off'); return; }
  if (Sound.alarmStart(S.sleep.alarmStyle, +S.sleep.alarmVolume, +S.sleep.alarmMaxMin)) {
    log('alarm', 'alarm playing');
  } else {
    log('alarm', 'ALARM COULD NOT PLAY (audio ' + Sound.state() + ')');
  }
}

// ---------- rendering ----------

var $screen = document.getElementById('screen');
var $overlay = document.getElementById('overlay');

function render() {
  var m = mode();
  document.body.className = 'mode-' + m;
  if (m === 'parent') $screen.innerHTML = renderParent();
  else if (m === 'night') $screen.innerHTML = renderNight();
  else if (m === 'wake') $screen.innerHTML = renderWake();
  else $screen.innerHTML = renderDay();
  renderOverlay();
  updateClocks();
}

function clockHTML() {
  return '<div class="clock"><span data-clock="hm"></span><small data-clock="ap"></small></div>';
}

function updateClocks() {
  var d = new Date(), c = fmtClock(d);
  var date = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  document.querySelectorAll('[data-clock]').forEach(function (el) {
    var k = el.getAttribute('data-clock');
    el.textContent = k === 'hm' ? c.hm : k === 'ap' ? c.ap : date;
  });
}

function renderDay() {
  var act = activeRoutine();
  var r = UI.selected ? findRoutine(UI.selected) : act;
  var h = '<header class="top">' + clockHTML() +
    '<div class="date" data-clock="date"></div>' +
    '<button class="stars-btn" data-action="rewards">' + icon('star', 'fill') + '<b>' + S.stars + '</b></button></header>';

  h += '<nav class="tabs">' + S.routines.map(function (x) {
    var all = x.tasks.length && doneCount(x) === x.tasks.length;
    return '<button class="tab' + (r && r.id === x.id ? ' on' : '') + (act && act.id === x.id ? ' now' : '') +
      '" style="--c:' + x.color + '" data-action="pick" data-rid="' + x.id + '">' + icon(x.icon) +
      '<span>' + esc(x.name) + '</span>' + (all ? icon('check', 'tick') : '') + '</button>';
  }).join('') + '</nav>';

  if (!r) {
    var n = nextRoutine();
    h += '<main class="free">' + icon('heart', 'big') + '<h1>Free time' + esc(greetingName()) + '!</h1>' +
      (n ? '<p>Next up: ' + esc(n.name) + ' at ' + fmtHM(n.start) + '</p>' : '') + '</main>';
    return h;
  }

  var dc = doneCount(r), total = r.tasks.length;
  h += '<main class="routine" style="--c:' + r.color + '">' +
    '<div class="rhead"><h1>' + esc(r.name) + '</h1><span class="count">' + dc + ' of ' + total + ' done</span></div>' +
    '<div class="bar"><i style="width:' + (total ? dc / total * 100 : 0) + '%"></i></div><div class="cards">';
  r.tasks.forEach(function (t) {
    var done = isDone(r.id, t.id);
    h += '<div class="card' + (done ? ' done' : '') + '" role="button" data-action="toggle" data-rid="' + r.id + '" data-tid="' + t.id + '">' +
      '<span class="ic">' + icon(t.icon) + '</span><span class="lbl">' + esc(t.label) + '</span>' +
      (done ? '<span class="chk">' + icon('check') + '</span>' : '') +
      (t.minutes && !done ? '<button class="tmr" data-action="timer" data-rid="' + r.id + '" data-tid="' + t.id + '">' + icon('timer') + t.minutes + ' min</button>' : '') +
      '</div>';
  });
  h += '</div></main>';
  return h;
}

function renderNight() {
  var peek = Date.now() < UI.peekUntil;
  var g = Math.max(0, Math.min(100, +S.sleep.glow)) / 100;
  var wakeLabel = S.test ? fmtClock(new Date(S.test.wakeAt)).hm : fmtHM(S.sleep.wake).replace(/ (AM|PM)$/, '');
  var needTap = S.sleep.noiseOn && !Sound.noisePlaying();
  return '<div class="night' + (peek ? ' peek' : '') + '" style="--glow:' + g + '" data-action="night-tap">' +
    '<div class="moon">' + icon('moon', 'fill') + '</div>' + clockHTML() +
    '<p class="msg">' + (peek ? 'Still sleepy time. Stay in bed until ' + esc(wakeLabel) + '.' : '') + '</p>' +
    (needTap ? '<p class="hint">Tap the moon for sleep sounds</p>' : '') +
    '</div>';
}

function renderWake() {
  return '<div class="wake" data-action="wake-tap"><div class="sun">' + icon('sun') + '</div>' +
    '<h1>Good morning' + esc(greetingName()) + '!</h1><p>You can get up now.</p>' +
    '<button class="go" data-action="wake-ack">Let\'s go!</button>' + clockHTML() + '</div>';
}

// ---------- overlays (kid side) ----------

function renderOverlay() {
  var o = UI.overlay, h = '';
  if (o === 'rewards') h = renderRewards();
  else if (o === 'timer') h = renderTimer();
  else if (o === 'pin') h = renderPin();
  else if (o && o.type === 'celebrate') h = renderCelebrate(o);
  $overlay.innerHTML = h;
  $overlay.className = h ? 'show' + ((o === 'timer' || (o && o.type === 'celebrate')) ? ' dark' : '') : '';
}

function renderRewards() {
  var h = '<div class="sheet"><div class="sheet-head"><h2>' + icon('star', 'fill') + ' ' + S.stars + ' stars</h2>' +
    '<button class="x" data-action="close">Close</button></div><div class="rewards">';
  S.rewards.forEach(function (r) {
    var p = Math.min(1, S.stars / Math.max(1, r.cost));
    var can = S.stars >= r.cost;
    h += '<div class="reward' + (can ? ' can' : '') + '"><span class="ic">' + icon(r.icon) + '</span>' +
      '<div class="rinfo"><b>' + esc(r.label) + '</b><div class="bar"><i style="width:' + p * 100 + '%"></i></div>' +
      '<small>' + Math.min(S.stars, r.cost) + ' of ' + r.cost + ' stars</small></div>' +
      (can ? '<button class="get" data-action="redeem" data-id="' + r.id + '">Get it!</button>' : '') + '</div>';
  });
  return h + '</div></div>';
}

function renderPin() {
  var dots = '';
  for (var i = 0; i < 4; i++) dots += '<i class="' + (i < UI.pin.length ? 'on' : '') + '"></i>';
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'cancel', '0', 'back'];
  return '<div class="sheet pin' + (UI.pinError ? ' shake' : '') + '"><h2>Grown-up code</h2><div class="dots">' + dots + '</div><div class="keys">' +
    keys.map(function (k) {
      if (k === 'cancel') return '<button class="k sm" data-action="close">Cancel</button>';
      if (k === 'back') return '<button class="k sm" data-action="pin-back">Delete</button>';
      return '<button class="k" data-action="pin-key" data-k="' + k + '">' + k + '</button>';
    }).join('') + '</div></div>';
}

function renderTimer() {
  var T = UI.timer;
  return '<div class="timer-view" style="--c:' + T.color + '"><h2>' + esc(T.label) + '</h2>' +
    '<svg class="pie" viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" class="pie-bg"/>' +
    '<circle cx="100" cy="100" r="48" class="pie-fg" transform="rotate(-90 100 100)"/></svg>' +
    '<div class="left"></div><div class="row">' +
    '<button class="pill" data-action="timer-pause">' + (T.pausedLeft != null ? 'Go' : 'Pause') + '</button>' +
    '<button class="pill main" data-action="timer-done">I did it!</button>' +
    '<button class="pill" data-action="timer-cancel">Stop</button></div></div>';
}

function renderCelebrate(o) {
  return '<div class="celebrate" data-action="close"><div class="burst">' + icon('trophy') + '</div>' +
    '<h1>' + esc(o.title) + '</h1><p>' + esc(o.text) + '</p></div>';
}

function updateTimer() {
  var T = UI.timer;
  if (!T || UI.overlay !== 'timer') return;
  var left = T.pausedLeft != null ? T.pausedLeft : Math.max(0, T.endAt - Date.now());
  var frac = left / T.total;
  var C = 2 * Math.PI * 48;
  var fg = $overlay.querySelector('.pie-fg');
  if (fg) fg.setAttribute('stroke-dasharray', (frac * C) + ' ' + C);
  var s = Math.ceil(left / 1000);
  var el = $overlay.querySelector('.left');
  if (el) el.textContent = left > 0 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Time is up!';
  if (left <= 0 && !T.rang) {
    T.rang = true;
    Sound.timesUp();
    say('Time is up! Great job.');
  }
}

// ---------- confetti ----------

function confetti() {
  var cv = document.getElementById('confetti');
  var cx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  var colors = ['#f59e0b', '#10b981', '#6366f1', '#ef4444', '#ec4899', '#06b6d4'];
  var ps = [];
  for (var i = 0; i < 140; i++) {
    ps.push({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 18 - 4,
      s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length] });
  }
  var start = performance.now();
  function frame(now) {
    cx.clearRect(0, 0, cv.width, cv.height);
    ps.forEach(function (p) {
      p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.99;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c;
      cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore();
    });
    if (now - start < 3500) requestAnimationFrame(frame); else cx.clearRect(0, 0, cv.width, cv.height);
  }
  requestAnimationFrame(frame);
}

// ---------- kid actions ----------

var PRAISE = ['Great job!', 'Nice work!', 'You did it!', 'Awesome!', 'Way to go!', 'Super!'];

function setDone(rid, tid, done) {
  var r = findRoutine(rid);
  var t = r && r.tasks.filter(function (x) { return x.id === tid; })[0];
  if (!t || isDone(rid, tid) === done) return;
  S.day.done[rid] = S.day.done[rid] || {};
  if (done) {
    S.day.done[rid][tid] = true;
    S.stars += (+t.stars || 0);
  } else {
    delete S.day.done[rid][tid];
    S.stars = Math.max(0, S.stars - (+t.stars || 0));
  }
  save();
  if (!done) { render(); return; }
  if (doneCount(r) === r.tasks.length) {
    Sound.fanfare(); confetti();
    say('Amazing! You finished your ' + r.name.toLowerCase() + ' routine!');
    UI.overlay = { type: 'celebrate', title: 'You did it!', text: r.name + ' routine all done.' };
    log('routine', r.name + ' complete');
    setTimeout(function () { if (UI.overlay && UI.overlay.type === 'celebrate') { UI.overlay = null; render(); } }, 6000);
  } else {
    Sound.ding();
    say(PRAISE[Math.floor(Math.random() * PRAISE.length)]);
  }
  render();
}

function startTimer(rid, tid) {
  var r = findRoutine(rid);
  var t = r.tasks.filter(function (x) { return x.id === tid; })[0];
  var total = (+t.minutes || 1) * 60000;
  UI.timer = { rid: rid, tid: tid, label: t.label, color: r.color, total: total, endAt: Date.now() + total, pausedLeft: null, rang: false };
  UI.overlay = 'timer';
  say(t.label + '. Ready, go!');
  render(); updateTimer();
}

function requestPin(then) {
  UI.pin = ''; UI.pinError = false; UI.pinThen = then; UI.overlay = 'pin';
  render();
}

var ACTIONS = {
  pick: function (el) {
    var id = el.getAttribute('data-rid');
    var act = activeRoutine();
    UI.selected = (act && act.id === id) ? null : id;
    render();
  },
  toggle: function (el) {
    var rid = el.getAttribute('data-rid'), tid = el.getAttribute('data-tid');
    setDone(rid, tid, !isDone(rid, tid));
  },
  timer: function (el) { startTimer(el.getAttribute('data-rid'), el.getAttribute('data-tid')); },
  'timer-pause': function () {
    var T = UI.timer;
    if (T.pausedLeft != null) { T.endAt = Date.now() + T.pausedLeft; T.pausedLeft = null; }
    else T.pausedLeft = Math.max(0, T.endAt - Date.now());
    render(); updateTimer();
  },
  'timer-done': function () {
    var T = UI.timer; UI.timer = null; UI.overlay = null;
    setDone(T.rid, T.tid, true);
    render();
  },
  'timer-cancel': function () { UI.timer = null; UI.overlay = null; render(); },
  rewards: function () { UI.overlay = 'rewards'; render(); },
  close: function () { UI.overlay = null; UI.timer = null; render(); },
  redeem: function (el) {
    var id = el.getAttribute('data-id');
    var r = S.rewards.filter(function (x) { return x.id === id; })[0];
    requestPin(function () {
      if (S.stars < r.cost) return;
      S.stars -= r.cost; save();
      log('reward', 'redeemed "' + r.label + '" for ' + r.cost + ' stars');
      Sound.fanfare(); confetti();
      say('Hooray! ' + r.label + '!');
      UI.overlay = { type: 'celebrate', title: 'Hooray!', text: r.label };
      render();
    });
  },
  'pin-key': function (el) {
    if (UI.pin.length >= 4) return;
    UI.pin += el.getAttribute('data-k'); UI.pinError = false;
    if (UI.pin.length === 4) {
      if (UI.pin === String(S.pin)) {
        var then = UI.pinThen; UI.pinThen = null; UI.overlay = null; UI.pin = '';
        render(); if (then) then();
        return;
      }
      UI.pin = ''; UI.pinError = true;
    }
    render();
  },
  'pin-back': function () { UI.pin = UI.pin.slice(0, -1); render(); },
  'night-tap': function () {
    UI.peekUntil = Date.now() + 8000;
    Sound.unlock().then(function (ok) {
      if (ok && mode() === 'night') startNoiseIfWanted();
      render();
    });
    render();
    setTimeout(render, 8100);
  },
  'wake-tap': function () {
    if (Sound.alarmActive()) { Sound.alarmStop(); log('alarm', 'stopped by tap'); }
  },
  'wake-ack': function () {
    Sound.alarmStop();
    if (S.test) { S.test = null; } else { S.wakeAck = dateKey(); }
    save();
    log('alarm', 'morning acknowledged');
    UI.selected = null;
    var r = activeRoutine();
    say('Good morning' + greetingName() + '!' + (r ? ' Time for your ' + r.name.toLowerCase() + ' routine.' : ''));
    render();
  }
};

// ---------- parent mode ----------

function parentField(label, inner) { return '<label class="f"><span>' + label + '</span>' + inner + '</label>'; }
function inp(path, val, type, extra) {
  return '<input data-bind="' + path + '" data-type="' + (type || 'text') + '" type="' + (type === 'num' ? 'number' : type || 'text') +
    '" value="' + esc(val) + '" ' + (extra || '') + '>';
}
function chk(path, val) { return '<input type="checkbox" data-bind="' + path + '" data-type="bool"' + (val ? ' checked' : '') + '>'; }
function sel(path, val, opts) {
  return '<select data-bind="' + path + '" data-type="text">' + opts.map(function (o) {
    return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
  }).join('') + '</select>';
}
function rng(path, val, min, max, step) {
  return '<input type="range" data-bind="' + path + '" data-type="num" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">';
}
function iconSel(path, val) {
  return '<span class="iconpick">' + icon(val) + sel(path, val, Object.keys(ICON_LABELS).map(function (k) { return [k, ICON_LABELS[k]]; })) + '</span>';
}

function renderParent() {
  var tabs = [['routines', 'Routines'], ['sleep', 'Sleep & alarm'], ['rewards', 'Rewards'], ['general', 'General'], ['test', 'Test & log']];
  var h = '<div class="parent"><header><h1>Grown-up settings</h1><button class="pill main" data-action="p-exit">Done</button></header>' +
    '<nav class="ptabs">' + tabs.map(function (t) {
      return '<button class="' + (UI.parentTab === t[0] ? 'on' : '') + '" data-action="p-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav><div class="pbody">';
  h += ({ routines: pRoutines, sleep: pSleep, rewards: pRewards, general: pGeneral, test: pTest })[UI.parentTab]();
  return h + '</div></div>';
}

function pRoutines() {
  var h = '';
  S.routines.forEach(function (r, ri) {
    var base = 'routines.' + ri;
    h += '<section class="box" style="--c:' + r.color + '"><div class="row wrap">' +
      parentField('Name', inp(base + '.name', r.name)) +
      parentField('Starts', inp(base + '.start', r.start, 'time')) +
      parentField('Ends', inp(base + '.end', r.end, 'time')) +
      parentField('Icon', iconSel(base + '.icon', r.icon)) +
      parentField('Color', inp(base + '.color', r.color, 'color')) +
      '<button class="pill danger" data-action="p-del-routine" data-ri="' + ri + '">Delete routine</button></div>' +
      '<table class="tasks"><tr><th>Picture</th><th>Task</th><th>Stars</th><th>Timer (min)</th><th></th></tr>';
    r.tasks.forEach(function (t, ti) {
      var tb = base + '.tasks.' + ti;
      h += '<tr><td>' + iconSel(tb + '.icon', t.icon) + '</td><td>' + inp(tb + '.label', t.label) + '</td>' +
        '<td>' + inp(tb + '.stars', t.stars, 'num', 'min="0" max="10" class="n"') + '</td>' +
        '<td>' + inp(tb + '.minutes', t.minutes, 'num', 'min="0" max="60" class="n"') + '</td>' +
        '<td class="btns"><button data-action="p-move" data-ri="' + ri + '" data-ti="' + ti + '" data-d="-1">Up</button>' +
        '<button data-action="p-move" data-ri="' + ri + '" data-ti="' + ti + '" data-d="1">Down</button>' +
        '<button class="danger" data-action="p-del-task" data-ri="' + ri + '" data-ti="' + ti + '">Remove</button></td></tr>';
    });
    h += '</table><button class="pill" data-action="p-add-task" data-ri="' + ri + '">Add task</button></section>';
  });
  return h + '<button class="pill" data-action="p-add-routine">Add routine</button>' +
    '<p class="note">If two routines overlap, the first one in this list wins. Bedtime (night mode) starts at the time set under Sleep & alarm.</p>';
}

function pSleep() {
  var s = S.sleep;
  return '<section class="box"><h3>Night mode</h3><div class="row wrap">' +
    parentField('Lights out', inp('sleep.bedtime', s.bedtime, 'time')) +
    parentField('OK to wake', inp('sleep.wake', s.wake, 'time')) +
    parentField('Morning screen stays up (min)', inp('sleep.wakeScreenMin', s.wakeScreenMin, 'num', 'min="5" max="180" class="n"')) +
    '</div>' + parentField('Night light glow', rng('sleep.glow', s.glow, 0, 100, 5)) +
    '<p class="note">The screen itself is dimmed by a Shortcuts automation on the iPad. See the setup guide in the README.</p></section>' +
    '<section class="box"><h3>Sleep sounds</h3><div class="row wrap">' +
    parentField('On', chk('sleep.noiseOn', s.noiseOn)) +
    parentField('Sound', sel('sleep.noiseType', s.noiseType, [['pink', 'Soft rain (pink)'], ['brown', 'Deep rumble (brown)'], ['white', 'Fan (white)']])) +
    parentField('Volume', rng('sleep.noiseVolume', s.noiseVolume, 0.05, 1, 0.05)) +
    '<button class="pill" data-action="p-preview-noise">Preview 8 seconds</button></div></section>' +
    '<section class="box"><h3>Wake-up alarm</h3><div class="row wrap">' +
    parentField('On', chk('sleep.alarmOn', s.alarmOn)) +
    parentField('Sound', sel('sleep.alarmStyle', s.alarmStyle, [['chime', 'Chimes'], ['birds', 'Birds'], ['gentle', 'Gentle']])) +
    parentField('Volume', rng('sleep.alarmVolume', s.alarmVolume, 0.1, 1, 0.05)) +
    parentField('Give up after (min)', inp('sleep.alarmMaxMin', s.alarmMaxMin, 'num', 'min="1" max="60" class="n"')) +
    '<button class="pill" data-action="p-preview-alarm">Preview 6 seconds</button></div></section>';
}

function pRewards() {
  var h = '<section class="box"><h3>Star balance</h3><div class="row">' +
    '<button class="pill" data-action="p-stars" data-d="-1">Minus 1</button><b class="big-num">' + S.stars + '</b>' +
    '<button class="pill" data-action="p-stars" data-d="1">Plus 1</button>' +
    '<button class="pill" data-action="p-stars" data-d="5">Plus 5</button></div></section><section class="box"><h3>Rewards</h3>' +
    '<table class="tasks"><tr><th>Picture</th><th>Reward</th><th>Cost (stars)</th><th></th></tr>';
  S.rewards.forEach(function (r, i) {
    var b = 'rewards.' + i;
    h += '<tr><td>' + iconSel(b + '.icon', r.icon) + '</td><td>' + inp(b + '.label', r.label) + '</td>' +
      '<td>' + inp(b + '.cost', r.cost, 'num', 'min="1" class="n"') + '</td>' +
      '<td class="btns"><button class="danger" data-action="p-del-reward" data-i="' + i + '">Remove</button></td></tr>';
  });
  return h + '</table><button class="pill" data-action="p-add-reward">Add reward</button></section>';
}

function pGeneral() {
  var voices = ('speechSynthesis' in window) ? speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : [];
  return '<section class="box"><div class="row wrap">' +
    parentField('Child\'s name', inp('childName', S.childName)) +
    parentField('Grown-up code (4 digits)', inp('pin', S.pin, 'text', 'inputmode="numeric" maxlength="4" pattern="[0-9]*" class="n"')) +
    '</div></section><section class="box"><h3>Voice</h3><div class="row wrap">' +
    parentField('Talking reminders', chk('voice.on', S.voice.on)) +
    parentField('Voice', sel('voice.voiceURI', S.voice.voiceURI, [['', 'Default']].concat(voices.map(function (v) { return [v.voiceURI, v.name + ' (' + v.lang + ')']; })))) +
    '<button class="pill" data-action="p-say">Test voice</button></div></section>' +
    '<section class="box"><h3>Backup</h3><p class="note">Copy this text somewhere safe. Paste it back and press Restore to bring everything back.</p>' +
    '<textarea id="backup" rows="5">' + esc(JSON.stringify(Object.assign({}, S, { log: [] }))) + '</textarea>' +
    '<button class="pill" data-action="p-restore">Restore from text</button>' +
    '<button class="pill danger" data-action="p-reset">Reset everything</button></section>' +
    '<p class="note">Buddy ' + VERSION + '. To open these settings, press and hold the top-left corner of the screen for 3 seconds.</p>';
}

function pTest() {
  var h = '<section class="box"><h3>Status</h3><ul class="status">' +
    '<li>Audio: <b>' + Sound.state() + '</b>' + (Sound.running() ? '' : ' (tap anywhere to start it)') + '</li>' +
    '<li>Sleep sounds playing: <b>' + (Sound.noisePlaying() ? 'yes' : 'no') + '</b></li>' +
    '<li>Screen wake lock: <b>' + (wakeLock ? 'on' : ('wakeLock' in navigator ? 'off' : 'not supported')) + '</b></li>' +
    '<li>Installed to Home Screen: <b>' + (navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'yes' : 'no') + '</b></li>' +
    '<li>Night test: <b>' + (S.test ? 'wake at ' + fmtStamp(S.test.wakeAt) : 'off') + '</b></li></ul></section>' +
    '<section class="box"><h3>Night test</h3><p class="note">Starts night mode now and wakes up after the time you pick. Use 2 minutes for a quick check, or set the real times under Sleep & alarm and leave it overnight. In the morning, look at the log below.</p>' +
    '<div class="row wrap"><button class="pill" data-action="p-test" data-min="2">Wake in 2 min</button>' +
    '<button class="pill" data-action="p-test" data-min="10">Wake in 10 min</button>' +
    '<button class="pill" data-action="p-test" data-min="60">Wake in 1 hour</button>' +
    (S.test ? '<button class="pill danger" data-action="p-test-off">End test</button>' : '') + '</div></section>' +
    '<section class="box"><h3>Log</h3><button class="pill" data-action="p-clear-log">Clear log</button><ol class="log">';
  S.log.slice(0, 150).forEach(function (e) {
    h += '<li class="' + (/COULD NOT|failed/.test(e.m) ? 'bad' : '') + '"><time>' + fmtStamp(e.t) + '</time><b>' + esc(e.k) + '</b> ' + esc(e.m) + '</li>';
  });
  return h + '</ol></section>';
}

function getPath(path) {
  var parts = path.split('.'), o = S;
  for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  return { obj: o, key: parts[parts.length - 1] };
}

function onParentChange(el) {
  var p = getPath(el.getAttribute('data-bind'));
  var type = el.getAttribute('data-type');
  var v = type === 'bool' ? el.checked : type === 'num' ? (el.value === '' ? 0 : +el.value) : el.value;
  if (p.key === 'pin' && !/^\d{4}$/.test(v)) { alert('The code needs to be exactly 4 digits.'); render(); return; }
  p.obj[p.key] = v;
  save();
  if (el.tagName === 'SELECT' || el.type === 'color') render();
}

var lastPreview = null;
var PARENT_ACTIONS = {
  'p-exit': function () { UI.overlay = null; UI.selected = null; log('parent', 'closed settings'); render(); },
  'p-tab': function (el) { UI.parentTab = el.getAttribute('data-tab'); render(); },
  'p-add-task': function (el) {
    S.routines[+el.getAttribute('data-ri')].tasks.push({ id: uid(), label: 'New task', icon: 'star', stars: 1, minutes: 0 });
    save(); render();
  },
  'p-del-task': function (el) {
    var r = S.routines[+el.getAttribute('data-ri')], ti = +el.getAttribute('data-ti');
    if (!confirm('Remove "' + r.tasks[ti].label + '"?')) return;
    r.tasks.splice(ti, 1); save(); render();
  },
  'p-move': function (el) {
    var t = S.routines[+el.getAttribute('data-ri')].tasks, i = +el.getAttribute('data-ti'), j = i + (+el.getAttribute('data-d'));
    if (j < 0 || j >= t.length) return;
    var x = t[i]; t[i] = t[j]; t[j] = x; save(); render();
  },
  'p-add-routine': function () {
    S.routines.push({ id: uid(), name: 'New routine', icon: 'star', color: '#ec4899', start: '12:00', end: '13:00', tasks: [] });
    save(); render();
  },
  'p-del-routine': function (el) {
    var i = +el.getAttribute('data-ri');
    if (!confirm('Delete the "' + S.routines[i].name + '" routine and all its tasks?')) return;
    S.routines.splice(i, 1); save(); render();
  },
  'p-add-reward': function () { S.rewards.push({ id: uid(), label: 'New reward', icon: 'gift', cost: 10 }); save(); render(); },
  'p-del-reward': function (el) { S.rewards.splice(+el.getAttribute('data-i'), 1); save(); render(); },
  'p-stars': function (el) { S.stars = Math.max(0, S.stars + (+el.getAttribute('data-d'))); save(); render(); },
  'p-preview-noise': function () {
    Sound.unlock().then(function () {
      Sound.noiseStart(S.sleep.noiseType, +S.sleep.noiseVolume, 1);
      clearTimeout(lastPreview); lastPreview = setTimeout(function () { Sound.noiseStop(1); }, 8000);
    });
  },
  'p-preview-alarm': function () {
    Sound.unlock().then(function () {
      Sound.alarmStart(S.sleep.alarmStyle, +S.sleep.alarmVolume, 1);
      clearTimeout(lastPreview); lastPreview = setTimeout(Sound.alarmStop, 6000);
    });
  },
  'p-say': function () { say('Hi' + greetingName() + '! Time to brush your teeth.'); },
  'p-test': function (el) {
    var min = +el.getAttribute('data-min');
    S.test = { wakeAt: Date.now() + min * 60000 };
    save(); log('test', 'night test started, wake in ' + min + ' min');
    UI.overlay = null; UI.lastMode = 'day';
    tick();
  },
  'p-test-off': function () { S.test = null; save(); log('test', 'night test ended'); render(); },
  'p-clear-log': function () { S.log = []; save(); render(); },
  'p-restore': function () {
    try {
      var data = JSON.parse(document.getElementById('backup').value);
      if (!data.routines) throw new Error('no routines');
      S = merge(DEFAULTS, data); save(); alert('Restored.'); render();
    } catch (e) { alert('That text could not be read as a backup.'); }
  },
  'p-reset': function () {
    if (!confirm('Erase all routines, rewards, stars and settings?')) return;
    S = clone(DEFAULTS); save(); render();
  }
};

function openParent() { UI.overlay = 'parent'; UI.parentTab = UI.parentTab || 'routines'; log('parent', 'opened settings'); render(); }

// ---------- events ----------

document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-action]');
  if (!el) return;
  var a = el.getAttribute('data-action');
  var fn = ACTIONS[a] || PARENT_ACTIONS[a];
  if (fn) { e.preventDefault(); e.stopPropagation(); fn(el); }
});

document.addEventListener('change', function (e) {
  if (e.target.hasAttribute && e.target.hasAttribute('data-bind')) onParentChange(e.target);
});

// Every tap is a chance to unlock sound, speech and the wake lock.
document.addEventListener('pointerdown', function () {
  if (!Sound.running()) Sound.unlock().then(function (ok) { if (ok) log('audio', 'unlocked by tap'); });
  unlockSpeech();
  keepAwake();
}, true);

// Hidden grown-up door: hold the top-left corner for 3 seconds.
(function () {
  var spot = document.getElementById('grownup'), t = null;
  function cancel() { clearTimeout(t); t = null; }
  spot.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    cancel();
    t = setTimeout(function () { t = null; requestPin(openParent); }, 3000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { spot.addEventListener(n, cancel); });
})();

document.addEventListener('visibilitychange', function () {
  log('page', document.visibilityState);
  if (document.visibilityState === 'visible') { keepAwake(); tick(); }
});
window.addEventListener('pagehide', function () { log('page', 'hidden (pagehide)'); });
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = function () { if (UI.overlay === 'parent') render(); };

// ---------- main loop ----------

function tick() {
  var newDay = ensureToday();
  var m = mode();
  if (m !== UI.lastMode) {
    var prev = UI.lastMode;
    UI.lastMode = m;
    if (m !== 'parent' && prev !== 'parent') onModeChange(prev, m);
    else if (prev === 'parent' && m !== 'parent') {
      // Returning from settings: catch up on anything that should have happened.
      if (m === 'night' && Sound.running()) startNoiseIfWanted();
      if (m === 'wake') fireAlarmOnce();
      if (m !== 'night') Sound.noiseStop(1);
    }
    render();
    return;
  }
  if (m === 'day') {
    var act = activeRoutine();
    var aid = act ? act.id : null;
    if (aid !== UI.lastActiveId) {
      if (UI.lastActiveId !== undefined && act) {
        UI.selected = null;
        if (!UI.overlay) say('Time for your ' + act.name.toLowerCase() + ' routine' + greetingName() + '!');
        log('routine', act.name + ' started');
      }
      UI.lastActiveId = aid;
      render();
      return;
    }
    // A reminder 15 minutes before a routine ends, if it is not finished.
    if (act && doneCount(act) < act.tasks.length) {
      var key = dateKey() + act.id;
      var left = (toMin(act.end) - nowMin() + 1440) % 1440;
      if (left <= 15 && !UI.spoken[key]) {
        UI.spoken[key] = true;
        var next = act.tasks.filter(function (t) { return !isDone(act.id, t.id); })[0];
        say('Almost done with ' + act.name.toLowerCase() + '. Next: ' + next.label + '.');
      }
    }
  }
  if (newDay) render();
  updateClocks();
  updateTimer();
}

log('app', 'loaded v' + VERSION);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
ensureToday();
tick();
setInterval(tick, 1000);
keepAwake();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(function (e) { log('app', 'offline cache failed: ' + e.message); });
}
