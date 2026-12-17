// ScatterMap: a routine, reward and sleep screen for one kid.
// Everything is stored on the device in localStorage. There is no server.
'use strict';

var VERSION = '0.9.6';
var SCHEMA = 2;
var STORE_KEY = 'scattermap.v1';

// The app used to be called Buddy. Move anything saved under the old names (runs before sync.js loads).
(function () {
  try {
    [['buddy.v1', 'scattermap.v1'], ['buddy.sync', 'scattermap.sync'], ['buddy.gcal', 'scattermap.gcal']].forEach(function (p) {
      var old = localStorage.getItem(p[0]);
      if (old !== null && localStorage.getItem(p[1]) === null) localStorage.setItem(p[1], old);
      if (old !== null) localStorage.removeItem(p[0]);
    });
  } catch (e) { /* storage unavailable */ }
})();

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
  // Countdowns he makes himself: { id, icon, label, kind: 'days' | 'minutes', date | startAt + endAt }.
  countdowns: [],
  // allCountdowns: every event gets a countdown (#nocountdown in a Google event's title skips one).
  // It sits under gcal because it started as a Google Calendar setting.
  gcal: { url: '', allCountdowns: true },
  // Weather: the place (rounded to about a kilometer) and F or C.
  weather: { place: '', lat: null, lon: null, unit: 'F' },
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
  var key = 'scattermap.sync', sync = {};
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
  if (window.ScatterMapSync) window.ScatterMapSync.onLocalSave();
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

// ---------- Google Calendar ----------
// A small script in his Google account (tools/google-calendar.gs) serves the events on his
// calendar. Each device fetches it every 15 minutes and keeps a copy.

var GCAL_EVERY = 15 * 60000;
var GCAL = (function () {
  try { var g = JSON.parse(localStorage.getItem('scattermap.gcal') || 'null'); if (g && g.events) return g; } catch (e) { /* ignore */ }
  return { url: '', at: 0, tried: 0, events: [], error: '' };
})();
var gcalBusy = false;

function gcalUrl() { return String((S.gcal && S.gcal.url) || '').trim(); }
function allEvents() { return gcalUrl() && GCAL.url === gcalUrl() ? S.events.concat(GCAL.events) : S.events; }
function gcalSave() { try { localStorage.setItem('scattermap.gcal', JSON.stringify(GCAL)); } catch (e) { /* ignore */ } }

function gcalJsonp(url) {
  return new Promise(function (resolve, reject) {
    var name = 'scattermapGcal' + Date.now(), tag = document.createElement('script');
    var timer = setTimeout(function () { done(); reject(new Error('Google did not answer.')); }, 20000);
    function done() { clearTimeout(timer); delete window[name]; tag.remove(); }
    window[name] = function (data) { done(); resolve(data); };
    tag.onerror = function () { done(); reject(new Error('Google would not open that link. Open it in Safari to see what Google says.')); };
    tag.src = url + '&callback=' + name;
    document.head.appendChild(tag);
  });
}

function gcalFetch(force) {
  var url = gcalUrl();
  if (!url) { if (GCAL.events.length || GCAL.url) { GCAL = { url: '', at: 0, tried: 0, events: [], error: '' }; gcalSave(); requestRender(); } return; }
  if (gcalBusy || !navigator.onLine && !force) return;
  // Check every 15 minutes; after a failure, try again in 5.
  if (!force && GCAL.url === url && Date.now() - Math.max(GCAL.at, GCAL.tried - 10 * 60000) < GCAL_EVERY) return;
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { GCAL.url = url; GCAL.error = 'That does not look like the ScatterMap script link. It starts with https://script.google.com/'; GCAL.tried = Date.now(); requestRender(); return; }
  if (/\/dev(\?|$)/.test(url)) { GCAL.url = url; GCAL.error = 'That is the script\'s test link (it has /dev in it), which only works signed in as him. In the script, click Deploy, then Manage deployments, and copy the Web app URL (it ends in /exec). Add ?key= and his key to the end. Steps are in the README.'; GCAL.tried = Date.now(); requestRender(); return; }
  gcalBusy = true; GCAL.tried = Date.now();
  var full = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now();
  fetch(full, { redirect: 'follow' }).then(function (r) { return r.json(); })
    .catch(function () { return gcalJsonp(full); })
    .then(function (data) {
      if (!data || data.error || !data.events) throw new Error((data && data.error) || 'The link did not send any events.');
      var before = JSON.stringify(GCAL.events);
      GCAL = { url: url, at: Date.now(), tried: Date.now(), error: '', events: data.events.map(function (x) {
        var title = String(x.title || ''), nocd = /#nocountdown\b/i.test(title);
        title = title.replace(/#nocountdown\b/gi, '').replace(/\s+/g, ' ').trim() || 'Event';
        return { id: 'g-' + x.id, label: title, icon: window.pickIcon ? pickIcon(title) : 'calendar', repeat: 'none', date: x.date, end: x.end || '',
          time: x.time || '', countdown: !!x.countdown, nocd: nocd, g: true };
      }) };
      gcalSave();
      if (before !== JSON.stringify(GCAL.events)) log('calendar', 'Google Calendar: ' + GCAL.events.length + ' events');
      requestRender();
    })
    .catch(function (err) {
      var first = !GCAL.error;
      GCAL.url = url; GCAL.error = String(err && err.message || err); gcalSave();
      if (first) log('calendar', 'Google Calendar problem: ' + GCAL.error);
      requestRender();
    })
    .then(function () { gcalBusy = false; });
}

function pGoogle() {
  var url = gcalUrl(), ok = url && GCAL.url === url && !GCAL.error && GCAL.at;
  var h = '<section class="box"><h3>Google Calendar</h3>' +
    '<p class="note">Everything on his Google calendar shows on his iPad. Invite his address as a guest to add an event. ' +
    (S.gcal.allCountdowns !== false ? 'Put <b>#nocountdown</b> in a title to leave one off his Countdowns page.' :
      'Put <b>#countdown</b> in an event\'s title or notes to give it a countdown.') + '</p>' +
    parentField('ScatterMap script link', '<input class="wide" data-bind="gcal.url" data-type="text" placeholder="https://script.google.com/macros/s/.../exec?key=..." value="' + esc(url) + '">');
  if (url) {
    h += '<p class="note">' + (GCAL.error && GCAL.url === url ? '<span class="err">' + esc(GCAL.error) + '</span>' :
      ok ? 'Checked ' + esc(fmtStamp(GCAL.at)) + ': ' + GCAL.events.length + ' upcoming ' + (GCAL.events.length === 1 ? 'event' : 'events') + '. It checks again every 15 minutes.' : 'Checking...') +
      ' <button class="pill" data-action="p-gcal-now">Check now</button></p>';
    var today = dateKey(), up = GCAL.url === url ? GCAL.events.filter(function (e) { return (e.end || e.date) >= today; }).slice(0, 15) : [];
    up.forEach(function (e) {
      var tag = S.gcal.allCountdowns !== false ? (hasCountdown(e) ? '' : 'no countdown') : (hasCountdown(e) ? 'countdown' : '');
      h += '<div class="evrow ro">' + icon(e.icon) + '<span><b>' + esc(e.label) + (tag ? ' <em class="tag">' + tag + '</em>' : '') + '</b><small>' +
        esc(fmtDate(e.date)) + (e.end ? ' to ' + esc(fmtDate(e.end)) : '') + (e.time ? ' &middot; ' + fmtHM(e.time) : '') + '</small></span></div>';
    });
  } else {
    h += '<p class="note">Not connected. Setup steps are in the <a href="https://github.com/meyerspod/ScatterMap/blob/claude/gracious-euler-7kcj9t/README.md#google-calendar" target="_blank" rel="noopener">README</a>.</p>';
  }
  return h + '</section>';
}

// ---------- events and countdowns ----------

function occursOn(ev, d) {
  var k = dateKey(d);
  if (ev.end && ev.date && ev.repeat === 'none') return k >= ev.date && k <= ev.end;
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
  return allEvents().filter(function (e) { return occursOn(e, d); })
    .sort(function (a, b) { return toMin(a.time || '00:00') - toMin(b.time || '00:00'); });
}
function isTimed(c) { return c.kind === 'minutes' || c.kind === 'at'; }
function cdDateKey(c) { return c.kind === 'at' ? dateKey(new Date(c.endAt)) : c.date; }
function countdowns(d) {
  d = d || new Date();
  var own = (S.countdowns || []).filter(function (c) { return c.kind === 'days' || c.kind === 'at'; })
    .map(function (c) { return { ev: { label: c.label || 'your countdown', icon: c.icon }, n: Math.round((parseDateKey(cdDateKey(c)) - parseDateKey(dateKey(d))) / 86400000) }; });
  return eventCountdowns(d).map(function (x) { return { ev: x.e, n: x.n }; }).concat(own)
    .filter(function (x) { return x.n > 0 && x.n <= 100; })
    .sort(function (a, b) { return a.n - b.n; }).slice(0, 3);
}
// Every event gets a countdown, from his Google calendar or added here, unless "Countdown for
// every event" is off on the phone or the title has #nocountdown. With it off, only events
// with their own Countdown switch on (or #countdown on Google) get one.
function hasCountdown(e) {
  if (e.countdown) return true;
  return S.gcal.allCountdowns !== false && !e.nocd && !/#nocountdown\b/i.test(e.label || '');
}

// One countdown per event, for the next time it happens. A repeating Google event, or several
// events with the same name, count once. at: the start time in ms, for a timed event today.
// A timed event drops off an hour after it starts.
function eventCountdowns(d) {
  d = d || new Date();
  var now = d.getTime(), todayK = dateKey(d), seen = {}, list = [];
  allEvents().forEach(function (e) {
    if (!hasCountdown(e)) return;
    var n = daysUntil(e, d), at = null;
    if (n < 0) return;
    var midTrip = e.end && e.date && e.date < todayK;
    if (n === 0 && e.time && !midTrip) {
      at = atTime(d, e.time);
      if (now - at > 3600000) {
        var m = daysUntil(e, addDays(d, 1));
        if (m < 0) return;
        n = m + 1; at = null;
      }
    }
    list.push({ e: e, n: n, at: at, sort: n + (e.time && !midTrip ? toMin(e.time) / 1440 : 0) });
  });
  list.sort(function (a, b) { return a.sort - b.sort; });
  return list.filter(function (x) {
    var k1 = x.e.g ? 'g:' + String(x.e.id).replace(/_\d+$/, '') : 'e:' + x.e.id, k2 = 'l:' + String(x.e.label || '').trim().toLowerCase();
    if (seen[k1] || seen[k2]) return false;
    seen[k1] = seen[k2] = true;
    return true;
  });
}
function atTime(d, hm) { var t = new Date(d.getFullYear(), d.getMonth(), d.getDate()); t.setHours(+hm.split(':')[0], +hm.split(':')[1], 0, 0); return t.getTime(); }

function fmtDate(k) { return parseDateKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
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
  page: 'routines', wxSel: null, wxEdit: false, wxq: '', wxResults: null, wxMsg: '', calMonth: null, calSel: null, cdDraft: null, qadd: '', qaddDone: null, evOpen: null, evFlash: null, lastTouch: Date.now(), scrollToNow: true,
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
  // Keep the scroll position when redrawing the same page.
  var old = $screen.querySelector('.content, .pbody');
  var oldKey = old ? old.getAttribute('data-page') || 'parent-' + UI.parentTab : '';
  var oldTop = old ? old.scrollTop : 0;
  document.body.className = 'mode-' + m;
  if (m === 'parent') $screen.innerHTML = renderParent();
  else if (m === 'night') $screen.innerHTML = renderNight();
  else if (m === 'wake') $screen.innerHTML = renderWake();
  else $screen.innerHTML = renderDay();
  var box = $screen.querySelector('.content, .pbody');
  if (box) {
    var key = box.getAttribute('data-page') || 'parent-' + UI.parentTab;
    if (key === oldKey) box.scrollTop = oldTop;
    if (UI.scrollToNow && key === 'routines') {
      var now = box.querySelector('.rsec.now');
      box.scrollTop = now ? now.offsetTop - box.offsetTop - 6 : 0;
      UI.scrollToNow = false;
    }
  }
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
  var page = UI.page || 'routines';
  var now = new Date();
  var h = '<header class="top">' + clockHTML() + '<div class="date" data-clock="date"></div>' + wxChip() +
    '<span class="daytype ' + dayType(now) + '">' + esc(dayTypeLabel(now)) + '</span>' +
    '<button class="stars-btn" data-action="rewards">' + icon('star', 'fill') + '<b>' + S.stars + '</b></button></header>';
  var body = page === 'calendar' ? renderCalendarPage() : page === 'countdowns' ? renderCountdownsPage() : page === 'weather' ? renderWeatherPage() : renderRoutinesPage();
  h += '<div class="content" data-page="' + page + '">' + body + '</div>';
  var evN = eventsToday(now).length;
  h += '<nav class="nav">' + [['routines', 'Routines', 'check'], ['calendar', 'Calendar', 'calendar'], ['countdowns', 'Countdowns', 'hourglass'], ['weather', 'Weather', 'partsun']].map(function (p) {
    var badge = p[0] === 'calendar' && evN ? '<i class="badge">' + evN + '</i>' : '';
    return '<button class="navbtn' + (page === p[0] ? ' on' : '') + '" data-action="page" data-page="' + p[0] + '">' + icon(p[2]) + '<span>' + p[1] + '</span>' + badge + '</button>';
  }).join('') + '</nav>';
  return h + versionTag();
}

// ---------- page: routines (every routine for today, grouped by time of day) ----------

function taskCard(r, t) {
  var done = isDone(r.id, t.id);
  return '<div class="card' + (done ? ' done' : '') + '" role="button" data-action="toggle" data-rid="' + r.id + '" data-tid="' + t.id + '">' +
    '<span class="ic">' + icon(t.icon) + '</span><span class="lbl">' + esc(t.label) + '</span>' + (done ? '' : wxDressHint(r, t)) +
    (done ? '<span class="chk">' + icon('check') + '</span>' : '') +
    (t.minutes && !done ? '<button class="tmr" data-action="timer" data-rid="' + r.id + '" data-tid="' + t.id + '">' + icon('timer') + t.minutes + ' min</button>' : '') +
    '</div>';
}

function renderRoutinesPage() {
  var list = routinesFor(), act = activeRoutine();
  if (!list.length) return '<div class="free">' + icon('heart', 'big') + '<h1>No routines today</h1></div>';
  var h = '';
  if (!act) {
    var n = nextRoutine();
    h += '<div class="freebar">' + icon('heart') + '<b>Free time' + esc(greetingName()) + '!</b>' +
      (n ? '<span>Next: ' + esc(n.name) + ' at ' + fmtHM(n.start) + '</span>' : '') + '</div>';
  }
  list.forEach(function (r) {
    var dc = doneCount(r), total = r.tasks.length, isNow = act && act.id === r.id;
    h += '<section class="rsec' + (isNow ? ' now' : '') + (total && dc === total ? ' alldone' : '') + '" style="--c:' + r.color + '">' +
      '<div class="rhead">' + icon(r.icon) + '<h2>' + esc(r.name) + '</h2>' +
      (isNow ? '<span class="nowtag">Now</span>' : '<span class="when">' + fmtHM(r.start) + '</span>') +
      '<span class="count">' + (total && dc === total ? icon('check') + ' All done' : dc + ' of ' + total) + '</span></div>' +
      '<div class="bar"><i style="width:' + (total ? dc / total * 100 : 0) + '%"></i></div>' +
      '<div class="cards">' + r.tasks.map(function (t) { return taskCard(r, t); }).join('') + '</div></section>';
  });
  return h;
}

// ---------- page: calendar ----------

function daysBetween(a, b) {
  return Math.round((parseDateKey(dateKey(b)) - parseDateKey(dateKey(a))) / 86400000);
}

// Events and his own day countdowns that land on date d.
function itemsOn(d) {
  var k = dateKey(d);
  var out = allEvents().filter(function (e) { return occursOn(e, d); }).map(function (e) {
    return { icon: e.icon, label: e.label, time: e.time || '' };
  });
  (S.countdowns || []).forEach(function (c) {
    if (c.kind === 'days' && c.date === k) out.push({ icon: c.icon, label: c.label || 'Countdown', time: '' });
    if (c.kind === 'at' && cdDateKey(c) === k) { var e = new Date(c.endAt); out.push({ icon: c.icon, label: c.label || 'Countdown', time: String(e.getHours()).padStart(2, '0') + ':' + String(e.getMinutes()).padStart(2, '0') }); }
  });
  return out.sort(function (a, b) { return toMin(a.time || '00:00') - toMin(b.time || '00:00'); });
}

function relDay(n) {
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? 'In ' + sleepsText(n) : (-n) + ' days ago';
}

function renderCalendarPage() {
  var today = new Date(), todayK = dateKey(today);
  var base = UI.calMonth ? parseDateKey(UI.calMonth) : new Date(today.getFullYear(), today.getMonth(), 1);
  var sel = UI.calSel || todayK;
  var daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  var rows = Math.ceil((base.getDay() + daysInMonth) / 7);
  var start = addDays(base, -base.getDay());
  var h = '<div class="cal"><div class="calgrid"><div class="calhead">' +
    '<button class="calnav" data-action="cal-move" data-d="-1">' + icon('back') + '</button>' +
    '<h2>' + esc(base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })) + '</h2>' +
    '<button class="calnav" data-action="cal-move" data-d="1">' + icon('next') + '</button></div>' +
    '<div class="wk">' + DAY_NAMES.map(function (n) { return '<span>' + n.slice(0, 3) + '</span>'; }).join('') + '</div>' +
    '<div class="cells" style="--rows:' + rows + '">';
  for (var i = 0; i < rows * 7; i++) {
    var d = addDays(start, i), k = dateKey(d), items = itemsOn(d);
    h += '<button class="cell ' + dayType(d) + (d.getMonth() !== base.getMonth() ? ' out' : '') + (k === todayK ? ' today' : '') + (k === sel ? ' sel' : '') +
      '" data-action="cal-day" data-k="' + k + '"><span class="num">' + d.getDate() + '</span><span class="dots">' +
      items.slice(0, 3).map(function (it) { return icon(it.icon); }).join('') + (items.length > 3 ? '<small>+' + (items.length - 3) + '</small>' : '') + '</span></button>';
  }
  h += '</div></div>';
  var sd = parseDateKey(sel), list = itemsOn(sd), n = daysBetween(today, sd);
  h += '<aside class="calday"><h2>' + esc(sd.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })) + '</h2>' +
    '<p class="rel">' + esc(relDay(n)) + ' &middot; ' + esc(dayTypeLabel(sd)) + '</p>';
  if (!list.length) h += '<p class="empty">Nothing planned yet.</p>';
  list.forEach(function (it) {
    h += '<div class="item">' + icon(it.icon) + '<b>' + esc(it.label) + '</b>' + (it.time ? '<small>' + fmtHM(it.time) + '</small>' : '') + '</div>';
  });
  if (sel !== todayK) h += '<button class="pill" data-action="cal-today">Back to today</button>';
  return h + '</aside></div>';
}

// ---------- page: countdowns ----------

var CD_ICONS = ['cake', 'gift', 'plane', 'ball', 'house', 'people', 'star', 'heart', 'music', 'plate', 'book', 'toys', 'paw', 'bus', 'trophy', 'sun'];

function fmtLeft(ms) {
  var s = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0');
}

function allCountdowns() {
  var today = new Date(), now = Date.now(), out = [];
  (S.countdowns || []).forEach(function (c) {
    if (c.kind === 'minutes') out.push({ c: c, own: true, sort: -1e9 + Math.max(0, c.endAt - now) });
    else if (c.kind === 'at') out.push({ c: c, own: true, sort: Math.max(0, c.endAt - now) / 86400000 - 0.5 });
    else { var n = daysBetween(today, parseDateKey(c.date)); if (n >= 0) out.push({ c: c, own: true, n: n, sort: n }); }
  });
  eventCountdowns(today).forEach(function (x) {
    if (x.n > 365) return;
    var e = x.e, day = addDays(today, x.n), when = '';
    if (e.time && !(x.n === 0 && e.end && e.date < dateKey(today))) when = fmtWhen(new Date(atTime(day, e.time)));
    else if (x.n >= 2) when = fmtDate(dateKey(day));
    out.push({ c: { id: 'ev-' + e.id, icon: e.icon, label: e.label, kind: 'days' }, own: false, n: x.n, at: x.at, when: when,
      sort: x.at ? Math.max(0, x.at - now) / 86400000 - 0.5 : x.n });
  });
  return out.sort(function (a, b) { return a.sort - b.sort; });
}

function renderCountdownsPage() {
  var list = allCountdowns(), now = Date.now();
  var h = '<div class="cdhead"><h1>Countdowns</h1><button class="newcd" data-action="cd-new">' + icon('plus') + 'New countdown</button></div>';
  if (!list.length) return h + '<div class="free">' + icon('hourglass', 'big') + '<h1>No countdowns yet</h1><p>Tap New countdown to make one!</p></div>';
  h += '<div class="cds">';
  list.forEach(function (x) {
    var c = x.c, label = c.label || '';
    h += '<div class="cd' + (x.own ? '' : ' grown') + '">' + (x.own ? '<button class="cdx" data-action="cd-del" data-id="' + c.id + '">' + icon('x') + '</button>' : '') +
      '<span class="ic">' + icon(c.icon) + '</span>';
    if (isTimed(c)) {
      var left = c.endAt - now, frac = Math.max(0, Math.min(1, left / (c.endAt - c.startAt))), tp = timedParts(c, now);
      h += '<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="ring-bg"/><circle cx="50" cy="50" r="44" class="ring-fg" data-ring="' + c.id +
        '" stroke-dasharray="' + (frac * 276.5) + ' 276.5" transform="rotate(-90 50 50)"/></svg>' +
        '<b class="cdn" data-cd="' + c.id + '">' + tp.big + '</b><small data-cds="' + c.id + '">' + tp.small + '</small>';
    } else if (x.at) {
      var lt = x.at - now;
      h += '<b class="cdn" data-evat="' + x.at + '">' + (lt <= 0 ? 'Now!' : fmtLeft(lt)) + '</b><small>' + (lt <= 0 ? '' : 'left') + '</small>';
    } else {
      h += '<b class="cdn">' + (x.n === 0 ? 'Today!' : x.n) + '</b><small>' + (x.n === 0 ? '' : (x.n === 1 ? 'sleep' : 'sleeps')) + '</small>';
    }
    var when = c.kind === 'at' ? fmtWhen(new Date(c.endAt)) : (x.when || '');
    h += '<span class="lbl">' + esc(label) + '</span>' + (when ? '<span class="at">' + esc(when) + '</span>' : '') + '</div>';
  });
  return h + '</div>';
}

// "Saturday 4:30 PM", or "Today 4:30 PM" / "Tomorrow 9:00 AM".
function fmtWhen(d) {
  var n = daysBetween(new Date(), d), c = fmtClock(d);
  var day = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString(undefined, n < 7 ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' });
  return day + ' ' + c.hm + ' ' + c.ap;
}

// Big and small text for a countdown that ends at a set moment.
function timedParts(c, now) {
  var left = c.endAt - now;
  if (left <= 0) return { big: 'Now!', small: '' };
  if (left < 86400000) return { big: fmtLeft(left), small: 'left' };
  var d = Math.floor(left / 86400000);
  return { big: d + (d === 1 ? ' day' : ' days'), small: 'and ' + fmtLeft(left - d * 86400000) };
}

// Spoken and written length of time: "2 days and 3 hours", "1 hour and 5 minutes".
function durText(ms) {
  var mins = Math.max(1, Math.round(ms / 60000)), d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  function u(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  if (d) return u(d, 'day') + (h ? ' and ' + u(h, 'hour') : '');
  if (h) return u(h, 'hour') + (m ? ' and ' + u(m, 'minute') : '');
  return u(m, 'minute');
}

function updateCountdowns() {
  if (UI.page !== 'countdowns') return;
  var now = Date.now();
  (S.countdowns || []).forEach(function (c) {
    if (!isTimed(c)) return;
    var el = $screen.querySelector('[data-cd="' + c.id + '"]');
    if (!el) return;
    var left = c.endAt - now, tp = timedParts(c, now), sm = $screen.querySelector('[data-cds="' + c.id + '"]');
    el.textContent = tp.big;
    if (sm) sm.textContent = tp.small;
    var ring = $screen.querySelector('[data-ring="' + c.id + '"]');
    if (ring) ring.setAttribute('stroke-dasharray', (Math.max(0, left / (c.endAt - c.startAt)) * 276.5) + ' 276.5');
  });
  // Events later today count down to the minute; an hour after they start, they drop off.
  var stale = false;
  $screen.querySelectorAll('[data-evat]').forEach(function (el) {
    var at = +el.getAttribute('data-evat'), left = at - now, sm = el.nextElementSibling;
    el.textContent = left <= 0 ? 'Now!' : fmtLeft(left);
    if (sm) sm.textContent = left <= 0 ? '' : 'left';
    if (now - at > 3600000) stale = true;
  });
  if (stale) render();
}

// Finish minute countdowns, and tidy up old ones. Only the kid's screen does this.
function checkCountdowns() {
  if (IS_PHONE || !S.countdowns) return;
  var now = Date.now(), todayK = dateKey(), changed = false;
  S.countdowns.forEach(function (c) {
    if (isTimed(c) && !c.done && now >= c.endAt) {
      c.done = true; changed = true;
      log('countdown', (c.label || 'countdown') + ' finished');
      if (mode() === 'day') {
        Sound.timesUp(); confetti();
        say(c.kind === 'at' ? (c.label ? 'It is time for ' + c.label + '!' : 'It is time!') : 'Time is up!' + (c.label ? ' ' + c.label + '!' : ''));
        UI.overlay = { type: 'celebrate', title: c.label || (c.kind === 'at' ? 'It is time!' : 'Time is up!'), text: 'Countdown done!' };
        setTimeout(function () { if (UI.overlay && UI.overlay.type === 'celebrate') { UI.overlay = null; render(); } }, 8000);
      }
    }
  });
  var keep = S.countdowns.filter(function (c) {
    if (isTimed(c)) return !(c.done && now - c.endAt > 30 * 60000);
    return c.date >= todayK;
  });
  if (keep.length !== S.countdowns.length) { S.countdowns = keep; changed = true; }
  if (changed) { save(); render(); }
}

function renderNewCountdown() {
  var D = UI.cdDraft, target = addDays(new Date(), D.days);
  var h = '<div class="sheet cdnew"><div class="sheet-head"><h2>New countdown</h2><button class="x" data-action="close">Cancel</button></div>' +
    '<h3>Pick a picture</h3><div class="pickgrid">' + CD_ICONS.map(function (n) {
      return '<button class="' + (D.icon === n ? 'on' : '') + '" data-action="cd-icon" data-n="' + n + '">' + icon(n) + '</button>';
    }).join('') + '</div>' +
    '<h3>Name it</h3><input id="cdname" class="cdname" maxlength="30" autocomplete="off" placeholder="Like: Grandma comes" value="' + esc(D.label) + '">' +
    '<h3>How long?</h3><div class="seg"><button class="' + (D.kind === 'days' ? 'on' : '') + '" data-action="cd-kind" data-k="days">' + icon('moon') + 'Sleeps</button>' +
    '<button class="' + (D.kind === 'minutes' ? 'on' : '') + '" data-action="cd-kind" data-k="minutes">' + icon('timer') + 'Minutes</button>' +
    '<button class="' + (D.kind === 'at' ? 'on' : '') + '" data-action="cd-kind" data-k="at">' + icon('calendar') + 'Day &amp; time</button></div>';
  if (D.kind === 'days') {
    h += '<div class="stepper"><button data-action="cd-step" data-d="-1">' + icon('minus') + '</button><b>' + D.days + '</b><span>' + (D.days === 1 ? 'sleep' : 'sleeps') + '</span>' +
      '<button data-action="cd-step" data-d="1">' + icon('plus') + '</button><button class="sm" data-action="cd-step" data-d="7">+7</button></div>' +
      '<p class="when">That is ' + esc(target.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })) + '</p>';
  } else if (D.kind === 'at') {
    var at = atTarget(D), left = at - Date.now(), today = new Date();
    h += '<div class="atdays">';
    for (var i = 0; i < 14; i++) {
      var dd = addDays(today, i);
      h += '<button class="' + (D.atDay === i ? 'on' : '') + '" data-action="cd-atday" data-v="' + i + '">' +
        (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(dd.toLocaleDateString(undefined, { weekday: 'short' })) + ' <b>' + dd.getDate() + '</b>') + '</button>';
    }
    h += '</div><div class="timepick">' +
      '<button data-action="cd-ath" data-d="-1">' + icon('minus') + '</button><b>' + D.atH + '</b><button data-action="cd-ath" data-d="1">' + icon('plus') + '</button>' +
      '<span class="colon">:</span>' +
      '<button data-action="cd-atm" data-d="-5">' + icon('minus') + '</button><b>' + String(D.atM).padStart(2, '0') + '</b><button data-action="cd-atm" data-d="5">' + icon('plus') + '</button>' +
      '<span class="ampm"><button class="' + (D.atPM ? '' : 'on') + '" data-action="cd-atpm" data-v="0">AM</button><button class="' + (D.atPM ? 'on' : '') + '" data-action="cd-atpm" data-v="1">PM</button></span></div>' +
      '<p class="when' + (left > 30000 ? '' : ' bad') + '">' + (left > 30000 ? 'That is in ' + esc(durText(left)) : 'That time already went by. Pick a later time.') + '</p>';
  } else {
    h += '<div class="stepper"><button data-action="cd-step" data-d="-5">' + icon('minus') + '</button><b>' + D.minutes + '</b><span>' + (D.minutes === 1 ? 'minute' : 'minutes') + '</span>' +
      '<button data-action="cd-step" data-d="5">' + icon('plus') + '</button></div><div class="chips">' + [5, 10, 15, 30, 60].map(function (m) {
        return '<button class="' + (D.minutes === m ? 'on' : '') + '" data-action="cd-set" data-v="' + m + '">' + m + '</button>';
      }).join('') + '</div>';
  }
  return h + '<button class="go" data-action="cd-save">Start countdown!</button></div>';
}

function atTarget(D) {
  var b = addDays(new Date(), D.atDay);
  return new Date(b.getFullYear(), b.getMonth(), b.getDate(), (D.atH % 12) + (D.atPM ? 12 : 0), D.atM, 0, 0);
}

function versionTag() { return '<span class="ver">' + VERSION + '</span>'; }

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
    wxWakeLine() + '<button class="go" data-action="wake-ack">Let\'s go!</button>' + clockHTML() + '</div>';
}

// ---------- overlays (kid side) ----------

function renderOverlay() {
  var o = UI.overlay, h = '';
  if (o === 'rewards') h = renderRewards();
  else if (o === 'timer') h = renderTimer();
  else if (o === 'pin') h = renderPin();
  else if (o === 'cdnew') h = renderNewCountdown();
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
  page: function (el) {
    UI.page = el.getAttribute('data-page');
    if (UI.page === 'routines') UI.scrollToNow = true;
    if (UI.page === 'calendar') { UI.calMonth = null; UI.calSel = null; }
    if (UI.page === 'weather') UI.wxSel = null;
    render();
  },
  'cal-day': function (el) {
    UI.calSel = el.getAttribute('data-k');
    var d = parseDateKey(UI.calSel);
    UI.calMonth = dateKey(new Date(d.getFullYear(), d.getMonth(), 1));
    render();
  },
  'cal-move': function (el) {
    var t = new Date(), base = UI.calMonth ? parseDateKey(UI.calMonth) : new Date(t.getFullYear(), t.getMonth(), 1);
    UI.calMonth = dateKey(new Date(base.getFullYear(), base.getMonth() + (+el.getAttribute('data-d')), 1));
    render();
  },
  'cal-today': function () { UI.calMonth = null; UI.calSel = null; render(); },
  'cd-new': function () {
    // Day & time starts about an hour from now, on the next half hour.
    var t = new Date(Date.now() + 60 * 60000);
    t.setMinutes(t.getMinutes() <= 30 ? 30 : 60, 0, 0);
    var h24 = t.getHours();
    UI.cdDraft = { icon: 'star', label: '', kind: 'days', days: 1, minutes: 10,
      atDay: daysBetween(new Date(), t), atH: (h24 % 12) || 12, atM: t.getMinutes(), atPM: h24 >= 12 };
    UI.overlay = 'cdnew'; render();
  },
  'cd-icon': function (el) { UI.cdDraft.icon = el.getAttribute('data-n'); render(); },
  'cd-kind': function (el) { UI.cdDraft.kind = el.getAttribute('data-k'); render(); },
  'cd-step': function (el) {
    var D = UI.cdDraft, d = +el.getAttribute('data-d');
    if (D.kind === 'days') D.days = Math.max(1, Math.min(365, D.days + d));
    else D.minutes = Math.max(1, Math.min(240, (D.minutes === 1 && d > 0 ? 0 : D.minutes) + d));
    render();
  },
  'cd-set': function (el) { UI.cdDraft.minutes = +el.getAttribute('data-v'); render(); },
  'cd-atday': function (el) { UI.cdDraft.atDay = +el.getAttribute('data-v'); render(); },
  'cd-ath': function (el) { var D = UI.cdDraft; D.atH = ((D.atH - 1 + (+el.getAttribute('data-d')) + 12) % 12) + 1; render(); },
  'cd-atm': function (el) { var D = UI.cdDraft; D.atM = (D.atM + (+el.getAttribute('data-d')) + 60) % 60; render(); },
  'cd-atpm': function (el) { UI.cdDraft.atPM = el.getAttribute('data-v') === '1'; render(); },
  'cd-save': function () {
    var D = UI.cdDraft, nameEl = document.getElementById('cdname');
    var label = (nameEl ? nameEl.value : D.label).trim(), now = Date.now();
    var c = { id: uid(), icon: D.icon, label: label, kind: D.kind, created: now };
    if (D.kind === 'at') {
      var at = atTarget(D);
      if (at - now <= 30000) { Sound.ding(); say('That time already went by. Pick a later time.'); return; }
      c.startAt = now; c.endAt = at.getTime();
    } else if (D.kind === 'days') c.date = dateKey(addDays(new Date(), D.days));
    else { c.startAt = now; c.endAt = now + D.minutes * 60000; }
    S.countdowns = (S.countdowns || []).concat([c]);
    save();
    var amount = D.kind === 'days' ? sleepsText(D.days) : D.kind === 'at' ? fmtWhen(new Date(c.endAt)) : D.minutes + (D.minutes === 1 ? ' minute' : ' minutes');
    log('countdown', 'made "' + (label || 'countdown') + '": ' + amount);
    Sound.ding();
    if (D.kind === 'at') say((label || 'Your countdown') + ', ' + amount.replace(/ (AM|PM)$/, function (x) { return x === ' AM' ? ' in the morning' : (new Date(c.endAt).getHours() >= 17 ? ' in the evening' : ' in the afternoon'); }) + '. That is ' + durText(c.endAt - now) + ' from now!');
    else say(D.kind === 'days' ? amount + (label ? ' until ' + label : ' to go') + '!' : amount + (label ? ' until ' + label : '') + '. Starting now!');
    UI.overlay = null; UI.cdDraft = null; UI.page = 'countdowns';
    render();
  },
  'cd-del': function (el) {
    var id = el.getAttribute('data-id');
    var c = (S.countdowns || []).filter(function (x) { return x.id === id; })[0];
    if (!c || !confirm('Remove the "' + (c.label || 'countdown') + '" countdown?')) return;
    S.countdowns = S.countdowns.filter(function (x) { return x.id !== id; });
    save(); log('countdown', 'removed "' + (c.label || 'countdown') + '"'); render();
  },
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
    var wx = wxSpeech(dateKey());
    say('Good morning' + greetingName() + '!' + (wx ? ' ' + wx : '') + (evs.length ? ' Today you have ' + evs.join(', and ') + '.' : '') +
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
  var Sy = window.ScatterMapSync;
  if (IS_PHONE && !(Sy && Sy.hid)) return renderPairPhone();
  var tabs = [['today', 'Today'], ['routines', 'Routines'], ['schedule', 'School days'], ['events', 'Events'], ['weather', 'Weather'], ['sleep', 'Sleep & alarm'],
    ['rewards', 'Rewards'], ['general', 'General']];
  if (!IS_PHONE) tabs.push(['test', 'Test & log']);
  if (!tabs.some(function (t) { return t[0] === UI.parentTab; })) UI.parentTab = 'today';
  var h = '<div class="parent' + (IS_PHONE ? ' phone' : '') + '"><header><h1>' + (IS_PHONE ? 'ScatterMap' : 'Grown-up settings') + '</h1>' +
    syncBadge() + (IS_PHONE ? '' : '<button class="pill main" data-action="p-exit">Done</button>') + '</header>' +
    '<nav class="ptabs">' + tabs.map(function (t) {
      return '<button class="' + (UI.parentTab === t[0] ? 'on' : '') + '" data-action="p-tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav><div class="pbody">';
  h += ({ today: pToday, routines: pRoutines, schedule: pSchedule, events: pEvents, weather: pWeather, sleep: pSleep, rewards: pRewards, general: pGeneral, test: pTest })[UI.parentTab]();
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

// One-line quick add. Used on the phone's Today tab and on the Events tab.
function quickAddBox() {
  var r = parseQuickAdd(UI.qadd || '');
  return '<section class="box qadd"><h3>Add an event</h3><div class="qrow">' +
    '<input id="qadd" type="text" enterkeyhint="done" autocomplete="off" autocapitalize="sentences" placeholder="Dentist Thu 3:30pm" value="' + esc(UI.qadd || '') + '">' +
    '<button class="pill main" data-action="p-qadd">Add</button></div><div id="qprev" class="qprev">' + quickPreview(r) + '</div></section>';
}

function evWhen(e) {
  var t = e.time ? ' &middot; ' + fmtHM(e.time) : '';
  if (e.repeat === 'weekly') {
    var ds = (e.days || []).slice().sort();
    var names = ds.length === 7 ? 'day' : ds.join() === '1,2,3,4,5' ? 'weekday' : ds.join() === '0,6' ? 'weekend day' : ds.map(function (d) { return DAY_NAMES[d].slice(0, 3); }).join(', ');
    return 'Every ' + esc(names || '(pick days)') + t;
  }
  if (!e.date) return 'No date yet';
  var d = parseDateKey(e.date);
  if (e.repeat === 'yearly') {
    var n = daysUntil(e, new Date());
    return 'Every year on ' + esc(d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + t + (n >= 0 ? ' &middot; ' + esc(relDay(n).toLowerCase()) : '');
  }
  return esc(fmtDate(e.date)) + t + ' &middot; ' + esc(relDay(daysBetween(new Date(), d)).toLowerCase());
}

function quickPreview(r) {
  if (UI.qaddDone && !(UI.qadd || '').trim()) return '<p class="ok">Added: ' + esc(UI.qaddDone) + '</p>';
  if (!r.ev && !r.problem) return '<p class="hint">Type it the way you would say it. Examples: <i>Soccer every Sat 9am</i>, <i>Grandma visits Dec 26</i>, <i>Mia\'s birthday Mar 4</i>, <i>Haircut tomorrow 3:30pm</i>.</p>';
  if (r.problem) return '<p class="hint">' + esc(r.problem) + '</p>';
  var e = r.ev;
  return '<div class="evrow pre">' + icon(e.icon) + '<span><b>' + esc(e.label) + '</b><small>' + evWhen(e) +
    (r.guessedTime ? ' <em>(add am or pm if that is wrong)</em>' : '') + '</small></span></div>';
}

function pEvents() {
  var today = dateKey(), h = quickAddBox();
  var list = S.events.map(function (e, i) { return { e: e, i: i, n: daysUntil(e, new Date()) }; });
  var past = list.filter(function (x) { return x.e.repeat === 'none' && x.e.date && x.e.date < today; });
  var upcoming = list.filter(function (x) { return past.indexOf(x) < 0; })
    .sort(function (a, b) { return (a.n < 0 ? 999 : a.n) - (b.n < 0 ? 999 : b.n) || toMin(a.e.time || '00:00') - toMin(b.e.time || '00:00'); });
  h += '<section class="box"><h3>Coming up <small>tap one to change it</small></h3>';
  if (!upcoming.length) h += '<p class="note">No events yet.</p>';
  upcoming.forEach(function (x) { h += evItem(x.e, x.i); });
  h += '</section>';
  if (past.length) {
    h += '<section class="box"><h3>Past <small>' + past.length + '</small></h3>';
    past.forEach(function (x) { h += evItem(x.e, x.i); });
    h += '<button class="pill" data-action="p-clear-past">Remove past events</button></section>';
  }
  var own = S.countdowns || [];
  if (own.length) {
    h += '<section class="box"><h3>Countdowns ' + esc(S.childName || 'he') + ' made</h3><ul class="devices">' + own.map(function (c) {
      var when = c.kind === 'days' ? fmtDate(c.date) : c.kind === 'at' ? (c.done ? 'finished' : fmtWhen(new Date(c.endAt))) : (c.done ? 'finished' : 'ends ' + fmtClock(new Date(c.endAt)).hm + ' ' + fmtClock(new Date(c.endAt)).ap);
      return '<li><b>' + esc(c.label || 'Countdown') + '</b>, ' + esc(when) + ' <button class="danger" data-action="p-del-cd" data-id="' + c.id + '">Remove</button></li>';
    }).join('') + '</ul></section>';
  }
  var all = S.gcal.allCountdowns !== false;
  h += '<section class="box"><h3>Countdowns</h3>' + parentField('Countdown for every event', chk('gcal.allCountdowns', all)) +
    '<p class="note">' + (all ? 'Every event, added here or on his Google calendar, gets a countdown on his Countdowns page (just the next one, for repeating events).' :
      'Only events with their own Countdown switch on (tap an event) get a countdown.') + ' Events never play a sound or speak.</p></section>';
  return h + pGoogle();
}

function evItem(e, i) {
  var open = UI.evOpen === e.id, base = 'events.' + i;
  var h = '<div class="evitem' + (open ? ' open' : '') + (UI.evFlash === e.id ? ' flash' : '') + '"><button class="evrow" data-action="p-ev-open" data-id="' + e.id + '">' + icon(e.icon) +
    '<span><b>' + esc(e.label) + '</b><small>' + evWhen(e) + '</small></span>' + icon(open ? 'x' : 'next', 'chev') + '</button>';
  if (open) {
    h += '<div class="row wrap">' +
      parentField('Picture', iconSel(base + '.icon', e.icon)) +
      parentField('Name', inp(base + '.label', e.label)) +
      parentField('Repeats', sel(base + '.repeat', e.repeat, [['none', 'Just once'], ['weekly', 'Every week'], ['yearly', 'Every year']])) +
      (e.repeat === 'weekly' ? '' : parentField('Date', inp(base + '.date', e.date, 'date'))) +
      parentField('Time (optional)', inp(base + '.time', e.time, 'time')) +
      (S.gcal.allCountdowns !== false ? '' : parentField('Countdown', chk(base + '.countdown', e.countdown))) + '</div>' +
      (e.repeat === 'weekly' ? dayChips('p-ev-day', e.days || [], ' data-i="' + i + '"') : '') +
      '<div class="row wrap"><button class="pill main" data-action="p-ev-open" data-id="' + e.id + '">Done</button>' +
      '<button class="pill danger" data-action="p-del-event" data-i="' + i + '">Remove</button></div>';
  }
  return h + '</div>';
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
  var Sy = window.ScatterMapSync;
  if (!Sy || !Sy.hid) return '<span class="sync"></span>';
  var label = { connected: 'Synced', offline: 'Offline', connecting: 'Connecting', error: 'Sync problem' }[Sy.status] || Sy.status;
  return '<span class="sync ' + esc(Sy.status) + '">' + esc(label) + '</span>';
}

function renderPairPhone() {
  var Sy = window.ScatterMapSync;
  var h = '<div class="parent phone pairing"><h1>Connect to ScatterMap</h1>';
  if (!Sy) h += '<p class="note">Loading...</p>';
  else if (!Sy.available) h += '<p class="note">Sync is not set up yet. Firebase needs to be added first (see the README).</p>';
  else {
    h += '<ol class="steps"><li>On the iPad, tap the top-left corner 5 times quickly and enter the grown-up code.</li>' +
      '<li>Go to <b>General</b> and press <b>Pair a phone</b>. (Only the very first time: press <b>Start new sync</b> first.)</li><li>Type the code it shows here.</li></ol>' +
      '<p class="note">If the iPad is not connected either, type your recovery code here instead.</p>' +
      '<input id="paircode" class="paircode" maxlength="16" autocapitalize="characters" autocomplete="off" placeholder="code">' +
      '<button class="pill main" data-action="p-sync-join">Connect</button>' +
      (Sy.error ? '<p class="err">' + esc(Sy.error) + '</p>' : '');
  }
  return h + '<p class="note small">Not a phone? <a href="?ipad">Use this as the kid\'s screen</a>.</p></div>';
}

function pToday() {
  var now = new Date();
  var Sy = window.ScatterMapSync;
  var h = (IS_PHONE && Sy && Sy.hid && Sy.status === 'connected' && !Sy.recoveryCode ?
    '<section class="box"><p class="note"><b>No recovery code yet.</b> Make one under <b>General</b> and save it, so you can always get everything back.</p></section>' : '') +
    (IS_PHONE ? quickAddBox() : '') + pWeatherToday() + '<section class="box today-sum"><div class="row wrap"><span class="daytype ' + dayType(now) + '">' + esc(dayTypeLabel(now)) + '</span>' +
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
  var Sy = window.ScatterMapSync;
  var entries = IS_PHONE ? (Sy ? Sy.remoteLog : []) : S.log;
  h += '<section class="box"><h3>Recent activity' + (IS_PHONE ? ' on the iPad' : '') + '</h3><ol class="log">';
  (entries || []).slice(0, 25).forEach(function (e) {
    h += '<li class="' + (/COULD NOT|failed/.test(e.m) ? 'bad' : '') + '"><time>' + fmtStamp(e.t) + '</time><b>' + esc(e.k) + '</b> ' + esc(e.m) + '</li>';
  });
  return h + '</ol>' + (IS_PHONE ? '<p class="note">The iPad sends its activity every 15 seconds or so.</p>' : '') + '</section>';
}

function pSync() {
  var Sy = window.ScatterMapSync;
  var h = '<section class="box"><h3>Phone sync</h3>';
  if (!Sy) return h + '<p class="note">Loading...</p></section>';
  if (!Sy.available) return h + '<p class="note">Not set up yet. Firebase needs to be added first (see the README).</p></section>';
  if (!Sy.hid) {
    return h + '<p class="note"><b>Already set up on your phone?</b> Join with a code and everything comes back: his routines, rewards, stars, events and settings. ' +
      'On your phone, go to <b>General</b> and tap <b>Pair a device</b>, then type the code here. ' +
      'If your phone is not connected either, type your recovery code instead.</p>' +
      '<div class="joinrow"><input id="paircode" class="paircode" maxlength="16" autocapitalize="characters" autocomplete="off" placeholder="code">' +
      '<button class="pill main" data-action="p-sync-join">Join with a code</button></div>' +
      (Sy.error ? '<p class="err">' + esc(Sy.error) + '</p>' : '') +
      '<p class="note">Setting up for the very first time? Start sync here, then pair your phone. Do not use this if your phone is already set up.</p>' +
      '<button class="pill" data-action="p-sync-start">Start new sync</button></section>';
  }
  h += '<p>' + syncBadge() + (Sy.error ? ' <span class="err">' + esc(Sy.error) + '</span>' : '') + '</p>';
  if (Sy.pairCode) {
    var left = Math.max(0, Math.round((Sy.pairExpires - Date.now()) / 60000));
    h += '<div class="pairbox"><p>' + (IS_PHONE ? 'On the iPad, open the grown-up settings, go to <b>General</b>, and type this under <b>Join with a code</b>. ' +
      '(For another phone, open <b>' + esc(location.host + location.pathname) + '?phone</b>.)' : 'On your phone, open <b>' + esc(location.host + location.pathname) + '?phone</b> and type:') + '</p>' +
      '<div class="bigcode">' + esc(Sy.pairCode) + '</div><p class="note">Works for about ' + left + ' more minutes.</p></div>';
  } else {
    h += '<button class="pill main" data-action="p-sync-code">Pair a ' + (IS_PHONE ? 'device' : 'phone') + '</button>';
  }
  h += '<h3>Connected devices</h3><ul class="devices">';
  // Oldest first, with the time, so an old copy of a re-added iPad is easy to tell apart.
  Object.keys(Sy.members || {}).sort(function (a, b) { return (Sy.members[a].added || 0) - (Sy.members[b].added || 0); }).forEach(function (id) {
    var m = Sy.members[id], ad = m.added ? new Date(m.added) : null;
    var me = window.ScatterMapSyncUid === id;
    h += '<li><b>' + esc(m.name || 'Device') + '</b> ' + (m.role === 'parent' ? 'grown-up' : 'kid screen') +
      (ad ? ', added ' + esc(fmtDate(dateKey(ad))) + ' ' + fmtClock(ad).hm + ' ' + fmtClock(ad).ap : '') +
      (me ? ' (this one)' : ' <button class="danger" data-action="p-sync-remove" data-uid="' + esc(id) + '">Remove</button>') + '</li>';
  });
  return h + '</ul><button class="pill danger" data-action="p-sync-off">Turn off sync on this ' + (IS_PHONE ? 'phone' : 'iPad') + '</button></section>';
}

// The recovery code brings everything back on a device that is not connected, even when no
// other device is connected either (both Home Screen icons removed, for example).
function fmtRecovery(c) { return String(c || '').replace(/(.{4})(?=.)/g, '$1-'); }
function pRecovery() {
  var Sy = window.ScatterMapSync;
  if (!Sy || !Sy.hid) return '';
  var h = '<section class="box"><h3>Recovery code</h3>';
  if (Sy.recoveryCode) {
    h += '<div class="reccode">' + esc(fmtRecovery(Sy.recoveryCode)) + '</div>' +
      '<p class="note">Save this somewhere safe, like a note or a password manager. If the iPad and your phone ever both lose their connection ' +
      '(for example, both ScatterMap icons were removed), type it on either one under <b>Join with a code</b> and everything comes back. ' +
      'Anyone with it can see and change ScatterMap, so keep it private.</p>' +
      '<div class="row wrap"><button class="pill main" data-action="p-rec-copy">' + (UI.recCopied ? 'Copied' : 'Copy') + '</button>' +
      '<button class="pill" data-action="p-rec-new">Make a new code</button></div>';
  } else {
    h += '<p class="note">Make a recovery code and save it somewhere safe. If the iPad and your phone ever both lose their connection, it brings everything back.</p>' +
      '<button class="pill main" data-action="p-rec-new">Make a recovery code</button>';
  }
  if (Sy.recoveryError) h += '<p class="err">' + esc(Sy.recoveryError) + '</p>';
  return h + '</section>';
}

function pGeneral() {
  var voices = ('speechSynthesis' in window) ? speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : [];
  return pSync() + pRecovery() + '<section class="box"><div class="row wrap">' +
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
    '<p class="note">ScatterMap ' + VERSION + '.' + (IS_PHONE ? '' : ' To open these settings, hold the top-left corner for 3 seconds, or tap it 5 times quickly.') + '</p>';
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
  if (el.tagName === 'SELECT' || el.type === 'color' || el.getAttribute('data-bind') === 'gcal.allCountdowns') render();
}

var lastPreview = null;
var PARENT_ACTIONS = {
  'p-sync-start': function () {
    if (!IS_PHONE && !confirm('Start a new sync from this iPad\'s settings?\n\nIf ScatterMap is already set up on your phone, press Cancel and use Join with a code instead, so nothing is lost.')) return;
    window.ScatterMapSync.startHousehold().then(function () { render(); }, function () { render(); });
    render();
  },
  'p-sync-code': function () { window.ScatterMapSync.makePairCode().then(render, render); },
  'p-rec-new': function () {
    var Sy = window.ScatterMapSync;
    if (Sy.recoveryCode && !confirm('Make a new recovery code? The old one stops working.')) return;
    Sy.makeRecoveryCode().then(render, render);
  },
  'p-rec-copy': function () {
    var c = fmtRecovery(window.ScatterMapSync.recoveryCode);
    function done() { UI.recCopied = true; render(); setTimeout(function () { UI.recCopied = false; render(); }, 2000); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).then(done, function () { alert(c); });
    else alert(c);
  },
  'p-sync-join': function () {
    var code = document.getElementById('paircode').value;
    window.ScatterMapSync.join(code).then(function () { if (IS_PHONE) UI.parentTab = 'today'; render(); }, function () { render(); });
  },
  'p-sync-off': function () {
    if (!confirm('Turn off sync on this device? Its settings stay as they are.')) return;
    window.ScatterMapSync.disconnect().then(render);
  },
  'p-sync-remove': function (el) {
    if (!confirm('Remove that device? It will stop syncing.')) return;
    window.ScatterMapSync.removeMember(el.getAttribute('data-uid')).then(render, render);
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
  'p-del-event': function (el) {
    var i = +el.getAttribute('data-i');
    if (!confirm('Remove "' + S.events[i].label + '"?')) return;
    S.events.splice(i, 1); UI.evOpen = null; save(); render();
  },
  'p-qadd': function () {
    var box = document.getElementById('qadd');
    if (box) UI.qadd = box.value;
    var r = parseQuickAdd(UI.qadd || '');
    if (!r.ev) { var pv = document.getElementById('qprev'); if (pv) pv.innerHTML = '<p class="hint bad">' + esc(r.problem || 'Type an event first.') + '</p>'; return; }
    var ev = r.ev; ev.id = uid();
    S.events.push(ev);
    UI.qadd = ''; UI.qaddDone = ev.label + ', ' + evWhen(ev).replace(/&middot;/g, '·'); UI.evFlash = ev.id;
    save(); log('event', 'added "' + ev.label + '"');
    if (box) box.blur();
    render();
    setTimeout(function () { UI.qaddDone = null; UI.evFlash = null; }, 6000);
  },
  'p-ev-open': function (el) {
    var id = el.getAttribute('data-id');
    UI.evOpen = UI.evOpen === id ? null : id; render();
  },
  'p-gcal-now': function () { gcalFetch(true); render(); },
  'p-clear-past': function () {
    var k = dateKey(), n = S.events.filter(function (e) { return e.repeat === 'none' && e.date && e.date < k; }).length;
    if (!n || !confirm('Remove ' + n + ' past ' + (n === 1 ? 'event' : 'events') + '?')) return;
    S.events = S.events.filter(function (e) { return !(e.repeat === 'none' && e.date && e.date < k); }); save(); render();
  },
  'p-ev-day': function (el) {
    var e = S.events[+el.getAttribute('data-i')], d = +el.getAttribute('data-d');
    e.days = e.days || [];
    var i = e.days.indexOf(d);
    if (i >= 0) e.days.splice(i, 1); else e.days.push(d);
    save(); render();
  },
  'p-del-cd': function (el) {
    var id = el.getAttribute('data-id');
    S.countdowns = (S.countdowns || []).filter(function (c) { return c.id !== id; }); save(); render();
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
  var fn = ACTIONS[a] || PARENT_ACTIONS[a] || WX_ACTIONS[a];
  if (fn) { e.preventDefault(); e.stopPropagation(); fn(el); }
});

document.addEventListener('input', function (e) {
  if (e.target.id === 'cdname' && UI.cdDraft) UI.cdDraft.label = e.target.value;
  if (e.target.id === 'wxq') UI.wxq = e.target.value;
  if (e.target.id === 'qadd') {
    UI.qadd = e.target.value; UI.qaddDone = null;
    var pv = document.getElementById('qprev');
    if (pv) pv.innerHTML = quickPreview(parseQuickAdd(UI.qadd));
  }
});

document.addEventListener('keydown', function (e) {
  if (e.target.id === 'qadd' && e.key === 'Enter') { e.preventDefault(); PARENT_ACTIONS['p-qadd'](); }
  if (e.target.id === 'wxq' && e.key === 'Enter') { e.preventDefault(); wxSearch(); }
  if (e.target.id === 'paircode' && e.key === 'Enter') { e.preventDefault(); PARENT_ACTIONS['p-sync-join'](); }
});

document.addEventListener('change', function (e) {
  if (e.target.hasAttribute && e.target.hasAttribute('data-bind')) onParentChange(e.target);
});

// Every tap is a chance to unlock sound, speech and the wake lock.
// Not on the phone: it never plays sound and should be free to lock its screen.
document.addEventListener('pointerdown', function () {
  UI.lastTouch = Date.now();
  if (IS_PHONE) return;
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

// Overnight audio (plays even when muted, shows on the lock screen) only when it is needed.
function wantPlayback(m) {
  if (Sound.noisePlaying() || Sound.alarmActive()) return true;
  return (m === 'night' || m === 'wake') && !!(S.sleep.noiseOn || S.sleep.alarmOn);
}

function tick() {
  var newDay = ensureToday();
  gcalFetch(false);
  wxFetch(false);
  var m = mode();
  if (!IS_PHONE && m !== 'parent') Sound.setPlayback(wantPlayback(m));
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
        if (!UI.overlay) UI.page = 'routines';
        if (!UI.overlay) say('Time for your ' + act.name.toLowerCase() + ' routine' + greetingName() + '!');
        log('routine', act.name + ' started');
      }
      UI.lastActiveId = aid;
      UI.scrollToNow = true;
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
  checkCountdowns();
  updateCountdowns();
  // Wander back to the routines page after 3 minutes without a touch.
  if (m === 'day' && UI.page !== 'routines' && !UI.overlay && Date.now() - UI.lastTouch > 180000) {
    UI.page = 'routines'; UI.scrollToNow = true; render();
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
