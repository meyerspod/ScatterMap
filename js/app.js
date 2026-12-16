// Buddy: a routine, reward and sleep screen for one kid.
// Everything is stored on the device in localStorage. There is no server.
'use strict';

var VERSION = '0.3.3';
var SCHEMA = 2;
var STORE_KEY = 'buddy.v1';

var DEFAULTS = {
  childName: '',
  pin: '1234',
  stars: 0,
  voice: { on: true, voiceURI: '' },
  routines: [
    { id: 'morning', name: 'Morning', when: 'school', icon: 'sun', color: '#f59e0b', start: '07:00', end: '08:30', tasks: [
      { id: 'm1', label: 'Get dressed', icon: 'shirt', stars: 1, minutes: 0 },
      { id: 'm2', label: 'Eat breakfast', icon: 'bowl', stars: 1, minutes: 0 },
      { id: 'm3', label: 'Brush teeth', icon: 'toothbrush', stars: 1, minutes: 2 },
      { id: 'm4', label: 'Brush hair', icon: 'comb', stars: 1, minutes: 0 },
      { id: 'm5', label: 'Shoes on', icon: 'shoes', stars: 1, minutes: 0 },
      { id: 'm6', label: 'Pack backpack', icon: 'backpack', stars: 1, minutes: 0 }
    ] },
    { id: 'weekend', name: 'Morning', when: 'off', icon: 'sun', color: '#f59e0b', start: '08:00', end: '10:00', tasks: [
      { id: 'w1', label: 'Get dressed', icon: 'shirt', stars: 1, minutes: 0 },
      { id: 'w2', label: 'Eat breakfast', icon: 'bowl', stars: 1, minutes: 0 },
      { id: 'w3', label: 'Brush teeth', icon: 'toothbrush', stars: 1, minutes: 2 },
      { id: 'w4', label: 'Make bed', icon: 'bed', stars: 1, minutes: 0 }
    ] },
    { id: 'afternoon', name: 'After school', when: 'school', icon: 'backpack', color: '#10b981', start: '15:00', end: '17:30', tasks: [
      { id: 'a1', label: 'Unpack backpack', icon: 'backpack', stars: 1, minutes: 0 },
      { id: 'a2', label: 'Wash hands', icon: 'wash', stars: 1, minutes: 0 },
      { id: 'a3', label: 'Snack', icon: 'apple', stars: 1, minutes: 0 },
      { id: 'a4', label: 'Reading', icon: 'book', stars: 1, minutes: 15 },
      { id: 'a5', label: 'Clean up toys', icon: 'toys', stars: 1, minutes: 0 }
    ] },
    { id: 'bedtime', name: 'Bedtime', when: 'every', icon: 'moon', color: '#6366f1', start: '19:00', end: '20:00', tasks: [
      { id: 'b1', label: 'Bath', icon: 'bath', stars: 1, minutes: 0 },
      { id: 'b2', label: 'Pajamas on', icon: 'shirt', stars: 1, minutes: 0 },
      { id: 'b3', label: 'Brush teeth', icon: 'toothbrush', stars: 1, minutes: 2 },
      { id: 'b4', label: 'Potty', icon: 'toilet', stars: 1, minutes: 0 },
      { id: 'b5', label: 'Read a book', icon: 'book', stars: 1, minutes: 15 }
    ] }
  ],
  // School days by weekday (0 = Sunday). Breaks and one-day changes override it.
  schedule: {
    schoolDays: [1, 2, 3, 4, 5],
    breaks: [],
    overrides: {}
  },
  events: [],
  sleep: {
    school: { wake: '07:00', bedtime: '20:00' },
    off: { wake: '08:00', bedtime: '20:30' },
    wakeScreenMin: 45,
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
  schema: SCHEMA,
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
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) {}
  return clone(DEFAULTS);
}

function addMinutesHM(hm, add) {
  var m = (toMin(hm) + add + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

// Brings data saved by an older version up to date.
function migrate(saved) {
  var old = saved.schema || 1;
  var oldSleep = saved.sleep || {};
  var out = merge(DEFAULTS, saved);
  if (old < 2) {
    if (oldSleep.wake && oldSleep.bedtime) {
      out.sleep.school = { wake: oldSleep.wake, bedtime: oldSleep.bedtime };
      out.sleep.off = { wake: addMinutesHM(oldSleep.wake, 60), bedtime: addMinutesHM(oldSleep.bedtime, 30) };
    }
    delete out.sleep.wake; delete out.sleep.bedtime;
    out.routines.forEach(function (r) {
      if (!r.when) r.when = (r.id === 'morning' || r.id === 'afternoon') ? 'school' : 'every';
    });
    if (!out.routines.some(function (r) { return r.id === 'weekend'; })) {
      var wk = clone(DEFAULTS.routines.filter(function (r) { return r.id === 'weekend'; })[0]);
      out.routines.splice(1, 0, wk);
    }
    out.schema = 2;
  }
  return out;
}

var S = load();

// This device is either the kid's screen (the iPad) or a grown-up's phone.
// Phone-sized screens are grown-up phones automatically. ?phone and ?ipad override.
// (A Home Screen icon has its own storage, separate from Safari, so the size check matters there.)
var DEVICE = (function () {
  var key = 'buddy.sync', sync = {};
  try { sync = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) {}
  var q = new URLSearchParams(location.search);
  var role = sync.role;
  if (q.has('phone')) role = 'parent';
  else if (q.has('ipad')) role = 'kid';
  else if (!role && Math.min(screen.width, screen.height) < 600) role = 'parent';
  if (role && role !== sync.role) { sync.role = role; localStorage.setItem(key, JSON.stringify(sync)); }
  return role === 'parent' ? 'phone' : 'kid';
})();
var IS_PHONE = DEVICE === 'phone';

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
  if (window.BuddySync) window.BuddySync.onLocalSave();
}

// Redraw, but not while a grown-up is typing in a settings field.
var renderWaiting = false;
function requestRender() {
  var a = document.activeElement;
  if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { renderWaiting = true; return; }
  render();
}
document.addEventListener('focusout', function () {
  setTimeout(function () { if (renderWaiting) { renderWaiting = false; requestRender(); } }, 50);
});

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
// ---------- school days, breaks and sleep times ----------

var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function parseDateKey(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

// 'school' or 'off' for a given date.
function dayType(d) {
  var k = dateKey(d), sc = S.schedule;
  if (sc.overrides[k]) return sc.overrides[k];
  var onBreak = sc.breaks.some(function (b) { return b.from && k >= b.from && k <= (b.to || b.from); });
  if (onBreak) return 'off';
  return sc.schoolDays.indexOf(d.getDay()) >= 0 ? 'school' : 'off';
}
function dayTypeLabel(d) {
  if (dayType(d) === 'school') return 'School day';
  var k = dateKey(d);
  var br = S.schedule.breaks.filter(function (b) { return b.from && k >= b.from && k <= (b.to || b.from); })[0];
  if (br && br.label && !S.schedule.overrides[k]) return br.label;
  return (d.getDay() === 0 || d.getDay() === 6) ? 'Weekend' : 'No school';
}
// Wake time for the morning of date d. Lights out for the evening of d depends on tomorrow.
function wakeHM(d) { return S.sleep[dayType(d)].wake; }
function bedHM(d) { return S.sleep[dayType(addDays(d, 1))].bedtime; }
function nextWakeHM(d) {
  d = d || new Date();
  return nowMin(d) >= toMin(bedHM(d)) ? wakeHM(addDays(d, 1)) : wakeHM(d);
}

function routinesFor(d) {
  var t = dayType(d || new Date());
  return S.routines.filter(function (r) { return !r.when || r.when === 'every' || r.when === t; });
}
function activeRoutine(d) {
  var m = nowMin(d);
  return routinesFor(d).filter(function (r) { return inWindow(m, r.start, r.end); })[0] || null;
}
function nextRoutine(d) {
  var m = nowMin(d);
  return routinesFor(d).filter(function (r) { return toMin(r.start) > m; })
    .sort(function (a, b) { return toMin(a.start) - toMin(b.start); })[0] || null;
}

// ---------- events and countdowns ----------

function occursOn(ev, d) {
  var k = dateKey(d);
  if (ev.repeat === 'weekly') return (ev.days || []).indexOf(d.getDay()) >= 0 && (!ev.date || k >= ev.date);
  if (!ev.date) return false;
  if (ev.repeat === 'yearly') return ev.date.slice(5) === k.slice(5);
  return ev.date === k;
}
function daysUntil(ev, d) {
  for (var i = 0; i <= 370; i++) if (occursOn(ev, addDays(d, i))) return i;
  return -1;
}
function eventsToday(d) {
  d = d || new Date();
  return S.events.filter(function (e) { return occursOn(e, d); })
    .sort(function (a, b) { return toMin(a.time || '00:00') - toMin(b.time || '00:00'); });
}
function countdowns(d) {
  d = d || new Date();
  return S.events.filter(function (e) { return e.countdown; })
    .map(function (e) { return { ev: e, n: daysUntil(e, d) }; })
    .filter(function (x) { return x.n > 0 && x.n <= 100; })
    .sort(function (a, b) { return a.n - b.n; }).slice(0, 3);
}
function sleepsText(n) { return n + (n === 1 ? ' sleep' : ' sleeps'); }
function isDone(rid, tid) { return !!(S.day.done[rid] && S.day.done[rid][tid]); }
function doneCount(r) { return r.tasks.filter(function (t) { return isDone(r.id, t.id); }).length; }

function ensureToday() {
  var k = dateKey();
  if (S.day.date !== k) {
    S.day = { date: k, done: {}, at: 0 };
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
  if (IS_PHONE) return;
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
  overlay: IS_PHONE ? 'parent' : null, timer: null, parentTab: 'today',
  pin: '', pinThen: null, pinError: false,
  peekUntil: 0, spoken: {}
};

function mode(d) {
  d = d || new Date();
  var t = d.getTime();
  if (IS_PHONE || UI.overlay === 'parent') return 'parent';
  if (S.test) return t < S.test.wakeAt ? 'night' : 'wake';
  // Assumes lights out is after noon and wake-up is before noon.
  var m = nowMin(d);
  var w = toMin(wakeHM(d));
  if (m >= toMin(bedHM(d)) || m < w) return 'night';
  if (S.wakeAck !== dateKey(d) && m < w + (+S.sleep.wakeScreenMin || 30)) return 'wake';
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
    '<span class="daytype ' + dayType(new Date()) + '">' + esc(dayTypeLabel(new Date())) + '</span>' +
    '<button class="stars-btn" data-action="rewards">' + icon('star', 'fill') + '<b>' + S.stars + '</b></button></header>';

  h += '<nav class="tabs">' + routinesFor().map(function (x) {
    var all = x.tasks.length && doneCount(x) === x.tasks.length;
    return '<button class="tab' + (r && r.id === x.id ? ' on' : '') + (act && act.id === x.id ? ' now' : '') +
      '" style="--c:' + x.color + '" data-action="pick" data-rid="' + x.id + '">' + icon(x.icon) +
      '<span>' + esc(x.name) + '</span>' + (all ? icon('check', 'tick') : '') + '</button>';
  }).join('') + '</nav>';

  if (!r) {
    var n = nextRoutine();
    h += '<main class="free">' + icon('heart', 'big') + '<h1>Free time' + esc(greetingName()) + '!</h1>' +
      (n ? '<p>Next up: ' + esc(n.name) + ' at ' + fmtHM(n.start) + '</p>' : '') + '</main>';
    return h + todayStrip() + versionTag();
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
  return h + todayStrip() + versionTag();
}

function versionTag() { return '<span class="ver">' + VERSION + '</span>'; }

// Today's events and upcoming countdowns, along the bottom of the day screen.
function todayStrip() {
  var d = new Date(), m = nowMin(d);
  var evs = eventsToday(d), cds = countdowns(d);
  if (!evs.length && !cds.length) return '';
  var h = '<footer class="today">';
  if (evs.length) h += '<span class="tlabel">Today</span>';
  evs.forEach(function (e) {
    var past = e.time && toMin(e.time) + 60 < m;
    h += '<span class="chip' + (past ? ' past' : '') + '">' + icon(e.icon) + '<b>' + esc(e.label) + '</b>' +
      (e.time ? '<small>' + fmtHM(e.time) + '</small>' : '') + '</span>';
  });
  cds.forEach(function (x) {
    h += '<span class="chip count">' + icon(x.ev.icon) + '<b>' + x.n + '</b><small>' + (x.n === 1 ? 'sleep' : 'sleeps') +
      ' until ' + esc(x.ev.label) + '</small></span>';
  });
  return h + '</footer>';
}

function renderNight() {
  var peek = Date.now() < UI.peekUntil;
  var g = Math.max(0, Math.min(100, +S.sleep.glow)) / 100;
  var wakeLabel = S.test ? fmtClock(new Date(S.test.wakeAt)).hm : fmtHM(nextWakeHM()).replace(/ (AM|PM)$/, '');
  var cd = countdowns()[0];
  var needTap = S.sleep.noiseOn && !Sound.noisePlaying();
  return '<div class="night' + (peek ? ' peek' : '') + '" style="--glow:' + g + '" data-action="night-tap">' +
    '<div class="moon">' + icon('moon', 'fill') + '</div>' + clockHTML() +
    '<p class="msg">' + (peek ? 'Still sleepy time. Stay in bed until ' + esc(wakeLabel) + '.' +
      (cd ? '<br><small>' + sleepsText(cd.n) + ' until ' + esc(cd.ev.label) + '</small>' : '') : '') + '</p>' +
    (needTap ? '<p class="hint">Tap the moon for sleep sounds</p>' : '') +
    '</div>';
}

function renderWake() {
  return '<div class="wake" data-action="wake-tap"><div class="sun">' + icon('sun') + '</div>' +
    '<h1>Good morning' + esc(greetingName()) + '!</h1><p>You can get up now.</p>' +
    (eventsToday().length ? '<p class="wake-today">Today: ' + eventsToday().map(function (e) { return esc(e.label); }).join(', ') + '</p>' : '') +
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
  S.day.at = Date.now();
  if (UI.overlay === 'parent') log('parent', (done ? 'checked ' : 'unchecked ') + t.label);
  save();
  if (!done || UI.overlay === 'parent') { render(); return; }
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
    var evs = eventsToday().map(function (e) { return e.label + (e.time ? ' at ' + fmtHM(e.time) : ''); });
    say('Good morning' + greetingName() + '!' + (evs.length ? ' Today you have ' + evs.join(', and ') + '.' : '') +
      (r ? ' Time for your ' + r.name.toLowerCase() + ' routine.' : ''));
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
  var Sy = window.BuddySync;
  if (IS_PHONE && !(Sy && Sy.hid)) return renderPairPhone();
  var tabs = [['today', 'Today'], ['routines', 'Routines'], ['schedule', 'School days'], ['events', 'Events'], ['sleep', 'Sleep & alarm'],
    ['rewards', 'Rewards'], ['general', 'General']];
  if (!IS_PHONE) tabs.push(['test', 'Test & log']);
  if (!tabs.some(function (t) { return t[0] === UI.parentTab; })) UI.parentTab = 'today';
  var h = '<div class="parent' + (IS_PHONE ? ' phone' : '') + '"><header><h1>' + (IS_PHONE ? 'Buddy' : 'Grown-up settings') + '</h1>' +
    syncBadge() + (IS_PHONE ? '' : '<button class="pill main" data-action="p-exit">Done</button>') + '</header>' +
    '<nav class="ptabs">' + tabs.map(function (t) {
      return '<button class="' + (UI.parentTab === t[0] ? 'on' : '') + '" data-action="p-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav><div class="pbody">';
  h += ({ today: pToday, routines: pRoutines, schedule: pSchedule, events: pEvents, sleep: pSleep, rewards: pRewards, general: pGeneral, test: pTest })[UI.parentTab]();
  return h + '</div></div>';
}

function pRoutines() {
  var h = '';
  S.routines.forEach(function (r, ri) {
    var base = 'routines.' + ri;
    h += '<section class="box" style="--c:' + r.color + '"><div class="row wrap">' +
      parentField('Name', inp(base + '.name', r.name)) +
      parentField('Days', sel(base + '.when', r.when || 'every', [['every', 'Every day'], ['school', 'School days'], ['off', 'No-school days']])) +
      parentField('Starts', inp(base + '.start', r.start, 'time')) +
      parentField('Ends', inp(base + '.end', r.end, 'time')) +
      parentField('Icon', iconSel(base + '.icon', r.icon)) +
      parentField('Color', inp(base + '.color', r.color, 'color')) +
      '<button class="pill danger" data-action="p-del-routine" data-ri="' + ri + '">Delete routine</button></div>' +
      '<table class="tasks"><tr><th>Picture</th><th>Task</th><th>Stars</th><th>Timer (min)</th><th></th></tr>';
    r.tasks.forEach(function (t, ti) {
      var tb = base + '.tasks.' + ti;
      h += '<tr><td>' + iconSel(tb + '.icon', t.icon) + '</td><td>' + inp(tb + '.label', t.label) + '</td>' +
        '<td data-l="Stars">' + inp(tb + '.stars', t.stars, 'num', 'min="0" max="10" class="n"') + '</td>' +
        '<td data-l="Timer (min)">' + inp(tb + '.minutes', t.minutes, 'num', 'min="0" max="60" class="n"') + '</td>' +
        '<td class="btns"><button data-action="p-move" data-ri="' + ri + '" data-ti="' + ti + '" data-d="-1">Up</button>' +
        '<button data-action="p-move" data-ri="' + ri + '" data-ti="' + ti + '" data-d="1">Down</button>' +
        '<button class="danger" data-action="p-del-task" data-ri="' + ri + '" data-ti="' + ti + '">Remove</button></td></tr>';
    });
    h += '</table><button class="pill" data-action="p-add-task" data-ri="' + ri + '">Add task</button></section>';
  });
  return h + '<button class="pill" data-action="p-add-routine">Add routine</button>' +
    '<p class="note">If two routines overlap on the same day, the first one in this list wins. Night mode starts at the lights-out time under Sleep & alarm.</p>';
}

function pSleep() {
  var s = S.sleep;
  var now = new Date();
  var tonightBed = bedHM(now), tomorrowWake = wakeHM(addDays(now, 1));
  return '<section class="box"><h3>Night mode</h3>' +
    '<table class="tasks times"><tr><th></th><th>OK to wake</th><th>Lights out the night before</th></tr>' +
    '<tr><td><b>School days</b></td><td>' + inp('sleep.school.wake', s.school.wake, 'time') + '</td><td>' + inp('sleep.school.bedtime', s.school.bedtime, 'time') + '</td></tr>' +
    '<tr><td><b>No-school days</b></td><td>' + inp('sleep.off.wake', s.off.wake, 'time') + '</td><td>' + inp('sleep.off.bedtime', s.off.bedtime, 'time') + '</td></tr></table>' +
    '<p class="note">Tonight: lights out at <b>' + fmtHM(tonightBed) + '</b>, wake at <b>' + fmtHM(tomorrowWake) + '</b> (' +
    esc(dayTypeLabel(addDays(now, 1)).toLowerCase()) + ' tomorrow). Lights out should be after noon and wake-up before noon.</p>' +
    '<div class="row wrap">' + parentField('Morning screen stays up (min)', inp('sleep.wakeScreenMin', s.wakeScreenMin, 'num', 'min="5" max="180" class="n"')) +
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

function dayChips(action, selected, extra) {
  return '<div class="daychips">' + DAY_NAMES.map(function (n, i) {
    return '<button class="' + (selected.indexOf(i) >= 0 ? 'on' : '') + '" data-action="' + action + '" data-d="' + i + '"' + (extra || '') + '>' + n.slice(0, 3) + '</button>';
  }).join('') + '</div>';
}

function pSchedule() {
  var now = new Date();
  var h = '<section class="box"><h3>Today and tomorrow</h3>';
  [now, addDays(now, 1)].forEach(function (d, i) {
    var k = dateKey(d), t = dayType(d), over = S.schedule.overrides[k];
    h += '<div class="row wrap dayrow"><span class="dname">' + (i ? 'Tomorrow' : 'Today') + ', ' + DAY_NAMES[d.getDay()] + '</span>' +
      '<span class="daytype ' + t + '">' + esc(dayTypeLabel(d)) + '</span>' +
      (over ? '<button class="pill" data-action="p-override" data-date="' + k + '" data-v="">Undo change</button>'
        : '<button class="pill" data-action="p-override" data-date="' + k + '" data-v="' + (t === 'school' ? 'off' : 'school') + '">' +
          (t === 'school' ? 'Make it a no-school day' : 'Make it a school day') + '</button>') + '</div>';
  });
  h += '<p class="note">Use this for snow days, sick days and one-off days off.</p></section>' +
    '<section class="box"><h3>Regular school days</h3>' + dayChips('p-schoolday', S.schedule.schoolDays) + '</section>' +
    '<section class="box"><h3>Breaks and holidays</h3><table class="tasks"><tr><th>Name</th><th>First day off</th><th>Last day off</th><th></th></tr>';
  S.schedule.breaks.forEach(function (b, i) {
    var base = 'schedule.breaks.' + i;
    h += '<tr><td>' + inp(base + '.label', b.label) + '</td><td data-l="First day off">' + inp(base + '.from', b.from, 'date') + '</td><td data-l="Last day off">' + inp(base + '.to', b.to, 'date') + '</td>' +
      '<td class="btns"><button class="danger" data-action="p-del-break" data-i="' + i + '">Remove</button></td></tr>';
  });
  return h + '</table><button class="pill" data-action="p-add-break">Add break</button></section>';
}

function pEvents() {
  var h = '<p class="note">Events show along the bottom of his screen on the day, and the voice reminds him beforehand. ' +
    'Countdowns show "5 sleeps until..." for up to 100 days ahead.</p>';
  S.events.forEach(function (e, i) {
    var base = 'events.' + i;
    h += '<section class="box"><div class="row wrap">' +
      parentField('Picture', iconSel(base + '.icon', e.icon)) +
      parentField('Name', inp(base + '.label', e.label)) +
      parentField('Repeats', sel(base + '.repeat', e.repeat, [['none', 'Just once'], ['weekly', 'Every week'], ['yearly', 'Every year']])) +
      (e.repeat === 'weekly' ? '' : parentField('Date', inp(base + '.date', e.date, 'date'))) +
      parentField('Time (optional)', inp(base + '.time', e.time, 'time')) +
      parentField('Remind (min before)', inp(base + '.remindMin', e.remindMin, 'num', 'min="0" max="240" class="n"')) +
      parentField('Countdown', chk(base + '.countdown', e.countdown)) +
      '<button class="pill danger" data-action="p-del-event" data-i="' + i + '">Remove</button></div>' +
      (e.repeat === 'weekly' ? dayChips('p-ev-day', e.days || [], ' data-i="' + i + '"') : '') + '</section>';
  });
  return h + '<div class="row wrap"><button class="pill" data-action="p-add-event" data-kind="once">Add event</button>' +
    '<button class="pill" data-action="p-add-event" data-kind="weekly">Add weekly activity</button>' +
    '<button class="pill" data-action="p-add-event" data-kind="birthday">Add birthday</button></div>';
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
      '<td data-l="Cost (stars)">' + inp(b + '.cost', r.cost, 'num', 'min="1" class="n"') + '</td>' +
      '<td class="btns">' + (S.stars >= r.cost ? '<button class="give" data-action="p-redeem" data-i="' + i + '">Give it</button>' : '') +
      '<button class="danger" data-action="p-del-reward" data-i="' + i + '">Remove</button></td></tr>';
  });
  return h + '</table><button class="pill" data-action="p-add-reward">Add reward</button></section>';
}

function syncBadge() {
  var Sy = window.BuddySync;
  if (!Sy || !Sy.hid) return '<span class="sync"></span>';
  var label = { connected: 'Synced', offline: 'Offline', connecting: 'Connecting', error: 'Sync problem' }[Sy.status] || Sy.status;
  return '<span class="sync ' + esc(Sy.status) + '">' + esc(label) + '</span>';
}

function renderPairPhone() {
  var Sy = window.BuddySync;
  var h = '<div class="parent phone pairing"><h1>Connect to Buddy</h1>';
  if (!Sy) h += '<p class="note">Loading...</p>';
  else if (!Sy.available) h += '<p class="note">Sync is not set up yet. Firebase needs to be added first (see the README).</p>';
  else {
    h += '<ol class="steps"><li>On the iPad, tap the top-left corner 5 times quickly and enter the grown-up code.</li>' +
      '<li>Go to <b>General</b>. Press <b>Turn on sync</b> if you see it, then <b>Pair a phone</b>.</li><li>Type the code it shows here.</li></ol>' +
      '<input id="paircode" class="paircode" maxlength="7" autocapitalize="characters" autocomplete="off" placeholder="code">' +
      '<button class="pill main" data-action="p-sync-join">Connect</button>' +
      (Sy.error ? '<p class="err">' + esc(Sy.error) + '</p>' : '');
  }
  return h + '<p class="note small">Not a phone? <a href="?ipad">Use this as the kid\'s screen</a>.</p></div>';
}

function pToday() {
  var now = new Date();
  var h = '<section class="box today-sum"><div class="row wrap"><span class="daytype ' + dayType(now) + '">' + esc(dayTypeLabel(now)) + '</span>' +
    '<span class="starsum">' + icon('star', 'fill') + ' <b>' + S.stars + '</b> stars</span></div>' +
    '<p class="note">Tonight: lights out at <b>' + fmtHM(bedHM(now)) + '</b>, wake at <b>' + fmtHM(wakeHM(addDays(now, 1))) + '</b>.</p>';
  var evs = eventsToday(now), cds = countdowns(now);
  if (evs.length) h += '<p class="note">Today: ' + evs.map(function (e) { return esc(e.label) + (e.time ? ' at ' + fmtHM(e.time) : ''); }).join(', ') + '</p>';
  if (cds.length) h += '<p class="note">' + cds.map(function (x) { return sleepsText(x.n) + ' until ' + esc(x.ev.label); }).join(' &middot; ') + '</p>';
  h += '</section>';
  routinesFor(now).forEach(function (r) {
    var dc = doneCount(r);
    h += '<section class="box" style="--c:' + r.color + '"><h3>' + esc(r.name) + ' <small>' + fmtHM(r.start) + ' to ' + fmtHM(r.end) + ', ' + dc + ' of ' + r.tasks.length + ' done</small></h3><div class="checks">';
    r.tasks.forEach(function (t) {
      var d = isDone(r.id, t.id);
      h += '<button class="check' + (d ? ' on' : '') + '" data-action="toggle" data-rid="' + r.id + '" data-tid="' + t.id + '">' +
        icon(d ? 'check' : t.icon) + '<span>' + esc(t.label) + '</span></button>';
    });
    h += '</div></section>';
  });
  var Sy = window.BuddySync;
  var entries = IS_PHONE ? (Sy ? Sy.remoteLog : []) : S.log;
  h += '<section class="box"><h3>Recent activity' + (IS_PHONE ? ' on the iPad' : '') + '</h3><ol class="log">';
  (entries || []).slice(0, 25).forEach(function (e) {
    h += '<li class="' + (/COULD NOT|failed/.test(e.m) ? 'bad' : '') + '"><time>' + fmtStamp(e.t) + '</time><b>' + esc(e.k) + '</b> ' + esc(e.m) + '</li>';
  });
  return h + '</ol>' + (IS_PHONE ? '<p class="note">The iPad sends its activity every 15 seconds or so.</p>' : '') + '</section>';
}

function pSync() {
  var Sy = window.BuddySync;
  var h = '<section class="box"><h3>Phone sync</h3>';
  if (!Sy) return h + '<p class="note">Loading...</p></section>';
  if (!Sy.available) return h + '<p class="note">Not set up yet. Firebase needs to be added first (see the README).</p></section>';
  if (!Sy.hid) {
    return h + '<p class="note">Turn this on to change settings and check his day from your phone.</p>' +
      '<button class="pill main" data-action="p-sync-start">Turn on sync</button>' +
      (Sy.error ? '<p class="err">' + esc(Sy.error) + '</p>' : '') + '</section>';
  }
  h += '<p>' + syncBadge() + (Sy.error ? ' <span class="err">' + esc(Sy.error) + '</span>' : '') + '</p>';
  if (Sy.pairCode) {
    var left = Math.max(0, Math.round((Sy.pairExpires - Date.now()) / 60000));
    h += '<div class="pairbox"><p>On your phone, open <b>' + esc(location.host + location.pathname) + '?phone</b> and type:</p>' +
      '<div class="bigcode">' + esc(Sy.pairCode) + '</div><p class="note">Works for about ' + left + ' more minutes.</p></div>';
  } else {
    h += '<button class="pill main" data-action="p-sync-code">Pair a ' + (IS_PHONE ? 'device' : 'phone') + '</button>';
  }
  h += '<h3>Connected devices</h3><ul class="devices">';
  Object.keys(Sy.members || {}).forEach(function (id) {
    var m = Sy.members[id];
    var me = window.BuddySyncUid === id;
    h += '<li><b>' + esc(m.name || 'Device') + '</b> ' + (m.role === 'parent' ? 'grown-up' : 'kid screen') +
      (m.added ? ', added ' + new Date(m.added).toLocaleDateString() : '') +
      (me ? ' (this one)' : ' <button class="danger" data-action="p-sync-remove" data-uid="' + esc(id) + '">Remove</button>') + '</li>';
  });
  return h + '</ul><button class="pill danger" data-action="p-sync-off">Turn off sync on this ' + (IS_PHONE ? 'phone' : 'iPad') + '</button></section>';
}

function pGeneral() {
  var voices = ('speechSynthesis' in window) ? speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : [];
  return pSync() + '<section class="box"><div class="row wrap">' +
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
    '<p class="note">Buddy ' + VERSION + '.' + (IS_PHONE ? '' : ' To open these settings, hold the top-left corner for 3 seconds, or tap it 5 times quickly.') + '</p>';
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
  'p-sync-start': function () { window.BuddySync.startHousehold().then(function () { render(); }, function () { render(); }); render(); },
  'p-sync-code': function () { window.BuddySync.makePairCode().then(render, render); },
  'p-sync-join': function () {
    var code = document.getElementById('paircode').value;
    window.BuddySync.join(code).then(function () { UI.parentTab = 'today'; render(); }, function () { render(); });
  },
  'p-sync-off': function () {
    if (!confirm('Turn off sync on this device? Its settings stay as they are.')) return;
    window.BuddySync.disconnect().then(render);
  },
  'p-sync-remove': function (el) {
    if (!confirm('Remove that device? It will stop syncing.')) return;
    window.BuddySync.removeMember(el.getAttribute('data-uid')).then(render, render);
  },
  'p-redeem': function (el) {
    var r = S.rewards[+el.getAttribute('data-i')];
    if (S.stars < r.cost || !confirm('Give "' + r.label + '" for ' + r.cost + ' stars?')) return;
    S.stars -= r.cost; save();
    log('reward', 'redeemed "' + r.label + '" for ' + r.cost + ' stars');
    render();
  },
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
  'p-override': function (el) {
    var k = el.getAttribute('data-date'), v = el.getAttribute('data-v');
    if (v) S.schedule.overrides[k] = v; else delete S.schedule.overrides[k];
    // Drop old one-day changes so the list does not grow forever.
    var today = dateKey();
    Object.keys(S.schedule.overrides).forEach(function (x) { if (x < today) delete S.schedule.overrides[x]; });
    save(); log('schedule', k + ' set to ' + (v || 'normal')); render();
  },
  'p-schoolday': function (el) {
    var d = +el.getAttribute('data-d'), a = S.schedule.schoolDays, i = a.indexOf(d);
    if (i >= 0) a.splice(i, 1); else a.push(d);
    a.sort(); save(); render();
  },
  'p-add-break': function () {
    var k = dateKey();
    S.schedule.breaks.push({ id: uid(), label: 'Break', from: k, to: k }); save(); render();
  },
  'p-del-break': function (el) { S.schedule.breaks.splice(+el.getAttribute('data-i'), 1); save(); render(); },
  'p-add-event': function (el) {
    var kind = el.getAttribute('data-kind'), k = dateKey(addDays(new Date(), 7));
    var ev = { id: uid(), label: 'New event', icon: 'calendar', repeat: 'none', date: k, time: '', days: [], countdown: true, remindMin: 30 };
    if (kind === 'weekly') { ev.label = 'Practice'; ev.icon = 'ball'; ev.repeat = 'weekly'; ev.days = [new Date().getDay()]; ev.time = '16:00'; ev.countdown = false; ev.date = ''; }
    if (kind === 'birthday') { ev.label = 'My birthday'; ev.icon = 'cake'; ev.repeat = 'yearly'; ev.remindMin = 0; }
    S.events.push(ev); save(); render();
  },
  'p-del-event': function (el) {
    var i = +el.getAttribute('data-i');
    if (!confirm('Remove "' + S.events[i].label + '"?')) return;
    S.events.splice(i, 1); save(); render();
  },
  'p-ev-day': function (el) {
    var e = S.events[+el.getAttribute('data-i')], d = +el.getAttribute('data-d');
    e.days = e.days || [];
    var i = e.days.indexOf(d);
    if (i >= 0) e.days.splice(i, 1); else e.days.push(d);
    save(); render();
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

function openParent() { UI.overlay = 'parent'; UI.parentTab = UI.parentTab || 'today'; log('parent', 'opened settings'); render(); }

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

// Hidden grown-up door: hold the top-left corner for 3 seconds, or tap it 5 times quickly.
// Uses touch events directly: on iPad a long press can make Safari cancel pointer events.
(function () {
  var spot = document.getElementById('grownup'), t = null, taps = [];
  function open() { cancel(); taps = []; if (UI.overlay !== 'pin' && UI.overlay !== 'parent') requestPin(openParent); }
  function cancel() { clearTimeout(t); t = null; }
  function down(e) {
    if (e.cancelable) e.preventDefault();
    cancel();
    t = setTimeout(open, 3000);
    var now = Date.now();
    taps = taps.filter(function (x) { return now - x < 2000; });
    taps.push(now);
    if (taps.length >= 5) open();
  }
  spot.addEventListener('touchstart', down, { passive: false });
  spot.addEventListener('mousedown', down);
  ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach(function (n) { spot.addEventListener(n, cancel); });
  spot.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();

document.addEventListener('visibilitychange', function () {
  log('page', document.visibilityState);
  if (document.visibilityState === 'visible') { keepAwake(); tick(); }
});
window.addEventListener('pagehide', function () { log('page', 'hidden (pagehide)'); });
document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = function () { if (UI.overlay === 'parent') render(); };

// ---------- main loop ----------

function eventReminders() {
  var now = nowMin(), k = dateKey();
  eventsToday().forEach(function (e) {
    if (!e.time) return;
    var until = toMin(e.time) - now;
    var rm = +e.remindMin || 0;
    if (rm > 0 && until > 0 && until <= rm && !UI.spoken[k + e.id + 'soon']) {
      UI.spoken[k + e.id + 'soon'] = true;
      var mins = Math.round(until);
      say(e.label + ' is in ' + mins + (mins === 1 ? ' minute.' : ' minutes.'));
      log('event', e.label + ' reminder');
    }
    if (until <= 0 && until > -1 && !UI.spoken[k + e.id + 'now']) {
      UI.spoken[k + e.id + 'now'] = true;
      say('Time for ' + e.label + '!');
      render();
    }
  });
}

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
  if (m === 'day') eventReminders();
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

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1')) {
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    // Look for a new version every hour, and whenever the app comes back to the front.
    setInterval(function () { reg.update().catch(function () {}); }, 3600000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
  }).catch(function (e) { log('app', 'offline cache failed: ' + e.message); });
  // When a new version arrives, reload into it, but only while nothing is going on.
  var updateWaiting = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) { hadController = true; return; }
    updateWaiting = true;
    log('app', 'new version downloaded');
  });
  setInterval(function () {
    if (updateWaiting && mode() === 'day' && !UI.overlay) { log('app', 'reloading into new version'); location.reload(); }
  }, 5000);
}
