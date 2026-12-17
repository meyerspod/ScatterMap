// Phone sync through Firebase (Firestore + anonymous sign-in).
// Loaded as a module after app.js. If anything here fails, the app keeps working on its own.
import * as fb from './vendor/firebase.js';
import firebaseConfig from './firebase-config.js';

var SYNC_KEY = 'scattermap.sync';
var CONFIG_KEYS = ['childName', 'pin', 'voice', 'routines', 'schedule', 'events', 'sleep', 'rewards', 'countdowns', 'gcal', 'weather'];
var CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

var params = new URLSearchParams(location.search);
var useEmulator = params.has('emulator') && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
var cfg = useEmulator ? { apiKey: 'demo-key', authDomain: 'demo-scattermap.firebaseapp.com', projectId: 'demo-scattermap', appId: 'demo' } : firebaseConfig;

var local = readLocal();
var db = null, auth = null, uid = null, unsub = null;
var ready = false, applying = false;
var lastHash = {}, dirty = {}, flushTimer = null;
var sentStars = null, lastDayJson = '', lastWakeAck = '', lastLogT = 0, logTimer = null;

var Sync = window.ScatterMapSync = {
  available: !!cfg,
  status: cfg ? 'off' : 'not set up',
  error: '',
  members: {},
  remoteLog: [],
  pairCode: '', pairExpires: 0,
  recoveryCode: '', recoveryError: '',
  get hid() { return local.hid; },
  get role() { return local.role; },
  startHousehold: startHousehold,
  makePairCode: makePairCode,
  makeRecoveryCode: makeRecoveryCode,
  join: join,
  disconnect: disconnect,
  removeMember: removeMember,
  onLocalSave: onLocalSave
};

function readLocal() {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; }
}
function writeLocal() { localStorage.setItem(SYNC_KEY, JSON.stringify(local)); }
function setStatus(s, err) {
  Sync.status = s; Sync.error = err || '';
  if (err) log('sync', s + ': ' + err);
  refresh();
}
function refresh() { if (UI.overlay === 'parent') requestRender(); }
function json(v) { return JSON.stringify(v === undefined ? null : v); }
function hhRef() { return fb.doc(db, 'households', local.hid); }

function init() {
  if (!cfg) return Promise.resolve(false);
  if (db) return Promise.resolve(true);
  var app = fb.initializeApp(cfg);
  auth = fb.getAuth(app);
  db = fb.initializeFirestore(app, {});
  if (useEmulator) {
    fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return new Promise(function (resolve, reject) {
    var off = fb.onAuthStateChanged(auth, function (user) {
      if (user) { uid = window.ScatterMapSyncUid = user.uid; off(); resolve(true); }
      else fb.signInAnonymously(auth).catch(function (e) { off(); reject(e); });
    });
  });
}

// ---------- connecting ----------

function connect() {
  setStatus('connecting');
  return init().then(function () {
    if (unsub) unsub();
    ready = false;
    unsub = fb.onSnapshot(hhRef(), { includeMetadataChanges: true }, onRemote, function (e) {
      setStatus('error', e.code || e.message);
      if (e.code === 'permission-denied') forget('This device was removed from sync.');
    });
  }).catch(function (e) { setStatus('error', e.code || e.message); });
}

function snapshotOfLocal() {
  var config = {};
  CONFIG_KEYS.forEach(function (k) { config[k] = clone(S[k]); });
  return { config: config, stars: S.stars, day: { date: S.day.date, done: S.day.done, at: S.day.at || 0 }, wakeAck: S.wakeAck || '' };
}

function deviceName() { return local.role === 'parent' ? 'Phone' : 'iPad'; }

function startHousehold() {
  return init().then(function () {
    var hid = '';
    for (var i = 0; i < 24; i++) hid += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)];
    local = { hid: hid, role: local.role || 'kid' };
    var data = snapshotOfLocal();
    data.members = {}; data.members[uid] = { name: deviceName(), role: local.role, added: Date.now() };
    data.pairCode = ''; data.pairExpires = fb.Timestamp.fromMillis(0);
    data.logTail = S.log.slice(0, 40);
    return fb.setDoc(fb.doc(db, 'households', hid), data);
  }).then(function () {
    writeLocal(); log('sync', 'sync turned on');
    return connect();
  }).catch(function (e) { setStatus('error', e.code || e.message); throw e; });
}

function randomCode(n) {
  var code = '', r = new Uint32Array(n);
  crypto.getRandomValues(r);
  for (var i = 0; i < n; i++) code += CODE_CHARS[r[i] % CODE_CHARS.length];
  return code;
}

function makePairCode() {
  var code = randomCode(6);
  var expires = fb.Timestamp.fromMillis(Date.now() + 15 * 60000);
  return fb.updateDoc(hhRef(), { pairCode: code, pairExpires: expires }).then(function () {
    return fb.setDoc(fb.doc(db, 'pairing', code), { hid: local.hid, expires: expires });
  }).then(function () {
    Sync.pairCode = code; Sync.pairExpires = expires.toMillis();
    log('sync', 'pairing code made');
    refresh();
    return code;
  }).catch(function (e) { setStatus('error', e.code || e.message); throw e; });
}

// A recovery code never expires, so it is long: 12 random characters. Typing it on a device
// that is not connected brings back everything, even when no other device is connected.
function makeRecoveryCode() {
  var code = randomCode(12), old = Sync.recoveryCode;
  Sync.recoveryError = '';
  return fb.setDoc(fb.doc(db, 'recovery', code), { hid: local.hid }).then(function () {
    return fb.updateDoc(hhRef(), { recoveryCode: code });
  }).then(function () {
    Sync.recoveryCode = code;
    log('sync', old ? 'new recovery code made' : 'recovery code made');
    if (old && old !== code) fb.deleteDoc(fb.doc(db, 'recovery', old)).catch(function () {});
    refresh();
    return code;
  }).catch(function (e) {
    Sync.recoveryError = e.code === 'permission-denied' ? 'Firebase would not save it. The Firebase rules need updating first: see "Recovery code" in the README.' : (e.message || e.code);
    refresh();
    throw e;
  });
}

function join(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var recovery = code.length >= 12;
  return init().then(function () {
    return fb.getDoc(fb.doc(db, recovery ? 'recovery' : 'pairing', code));
  }).then(function (snap) {
    if (!snap.exists()) throw new Error(recovery ? 'That recovery code did not work. Check it and try again.' : 'That code did not work. Check it, or make a new one.');
    var hid = snap.data().hid, upd = { joinCode: code };
    upd['members.' + uid] = { name: local.role === 'parent' ? 'Phone' : 'iPad', role: local.role || 'kid', added: Date.now() };
    return fb.updateDoc(fb.doc(db, 'households', hid), upd).then(function () { return hid; });
  }).then(function (hid) {
    local.hid = hid; writeLocal();
    log('sync', 'joined');
    return connect();
  }).catch(function (e) {
    var msg = e.code === 'permission-denied' ? (recovery ? 'That recovery code did not work. Check it and try again.' : 'That code did not work. It may have expired, so make a new one.') : (e.message || e.code);
    setStatus('off', msg);
    throw new Error(msg);
  });
}

function removeMember(memberUid) {
  var upd = {}; upd['members.' + memberUid] = fb.deleteField();
  return fb.updateDoc(hhRef(), upd);
}

function forget(reason) {
  if (unsub) { unsub(); unsub = null; }
  local = { role: local.role }; writeLocal();
  ready = false; lastHash = {}; sentStars = null;
  Sync.members = {}; Sync.pairCode = ''; Sync.recoveryCode = ''; Sync.recoveryError = '';
  setStatus('off', reason || '');
}

function disconnect() {
  if (!local.hid || !uid) { forget(); return Promise.resolve(); }
  return removeMember(uid).catch(function () {}).then(function () { log('sync', 'sync turned off'); forget(); });
}

// ---------- remote to local ----------

function onRemote(snap) {
  if (!snap.exists()) { forget('The shared data was deleted.'); return; }
  var d = snap.data();
  if (!d.members || !d.members[uid]) { forget('This device was removed from sync.'); return; }
  Sync.members = d.members;
  var changed = false;
  applying = true;

  CONFIG_KEYS.forEach(function (k) {
    if (!d.config || d.config[k] === undefined || dirty[k] !== undefined) return;
    var j = json(d.config[k]);
    if (j !== lastHash[k]) {
      lastHash[k] = j;
      if (json(S[k]) !== j) { S[k] = clone(d.config[k]); changed = true; }
    }
  });

  if (typeof d.stars === 'number') {
    if (S.stars !== d.stars) { S.stars = d.stars; changed = true; }
    sentStars = d.stars;
  }

  var rd = d.day || {};
  var ld = S.day;
  if (rd.date && (rd.date > ld.date || (rd.date === ld.date && (rd.at || 0) > (ld.at || 0)))) {
    S.day = { date: rd.date, done: rd.done || {}, at: rd.at || 0 };
    changed = true;
  }
  lastDayJson = json(S.day);

  if (d.wakeAck && d.wakeAck > (S.wakeAck || '')) { S.wakeAck = d.wakeAck; changed = true; }
  lastWakeAck = S.wakeAck || '';

  Sync.remoteLog = d.logTail || [];
  Sync.recoveryCode = d.recoveryCode || '';
  if (d.pairCode && d.pairExpires && d.pairExpires.toMillis() > Date.now()) {
    Sync.pairCode = d.pairCode; Sync.pairExpires = d.pairExpires.toMillis();
  } else { Sync.pairCode = ''; }

  if (changed) save();
  applying = false;

  if (!ready) {
    ready = true;
    log('sync', 'connected');
    onLocalSave(); // send anything changed here while offline
  }
  Sync.status = snap.metadata.fromCache ? 'offline' : 'connected';
  requestRender();
}

// ---------- local to remote ----------

function onLocalSave() {
  if (applying || !ready || !local.hid) return;
  CONFIG_KEYS.forEach(function (k) {
    var j = json(S[k]);
    if (j !== lastHash[k]) { dirty[k] = clone(S[k]); lastHash[k] = j; }
  });
  if (sentStars !== null && S.stars !== sentStars) {
    var delta = S.stars - sentStars;
    sentStars = S.stars;
    fb.updateDoc(hhRef(), { stars: fb.increment(delta) }).catch(pushFailed);
  }
  var dj = json(S.day);
  if (dj !== lastDayJson) { lastDayJson = dj; dirty.__day = true; }
  if ((S.wakeAck || '') !== lastWakeAck) { lastWakeAck = S.wakeAck || ''; dirty.__wake = true; }
  if (Object.keys(dirty).length) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 600); }

  // The iPad shares its recent log so the phone can check the overnight test.
  if (local.role !== 'parent' && S.log[0] && S.log[0].t !== lastLogT && !logTimer) {
    logTimer = setTimeout(function () {
      logTimer = null; lastLogT = S.log[0].t;
      fb.updateDoc(hhRef(), { logTail: S.log.slice(0, 40) }).catch(function () {});
    }, 15000);
  }
}

function flush() {
  var upd = {}, keys = Object.keys(dirty);
  if (!keys.length) return;
  keys.forEach(function (k) {
    if (k === '__day') upd.day = { date: S.day.date, done: S.day.done, at: S.day.at || 0 };
    else if (k === '__wake') upd.wakeAck = S.wakeAck || '';
    else upd['config.' + k] = dirty[k];
  });
  dirty = {};
  fb.updateDoc(hhRef(), upd).catch(pushFailed);
}

function pushFailed(e) {
  setStatus('error', e.code || e.message);
}

// ---------- start ----------

if (local.hid && cfg) connect();
refresh();
