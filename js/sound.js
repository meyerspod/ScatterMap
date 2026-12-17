// All sound is generated with the Web Audio API, so there are no audio files to load.
// Safari only allows sound after a tap, so unlock() must be called from a tap handler.
// Once unlocked, the context stays running as long as the page stays open.
'use strict';

var Sound = (function () {
  var ctx = null;
  var master = null;
  var noise = null;
  var alarm = null;
  var keepAlive = null;
  var playbackOn = false;
  var buffers = {};
  var onLog = function () {};

  function setLogger(fn) { onLog = fn; }

  function create() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { onLog('audio', 'Web Audio not supported'); return null; }
    setSessionType();
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
    ctx.onstatechange = function () { onLog('audio', 'state: ' + ctx.state); };
    return ctx;
  }

  // Call from inside a tap. Returns a promise that resolves to true when sound can play.
  function unlock() {
    if (!create()) return Promise.resolve(false);
    // Playing a short silent buffer inside the tap is the most reliable unlock on iOS.
    try {
      var b = ctx.createBuffer(1, 1, 22050);
      var s = ctx.createBufferSource();
      s.buffer = b; s.connect(master); s.start(0);
    } catch (e) {}
    var p = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    return p.then(function () {
      if (playbackOn) startKeepAlive();
      return ctx.state === 'running';
    }).catch(function () { return false; });
  }

  // Safari 16.4+ audio modes:
  //   "ambient"  (day): short sounds only. Follows the mute setting and never shows up on the
  //              lock screen as a media player.
  //   "playback" (overnight, only when sleep sounds or the alarm are on): keeps playing even when
  //              muted. iOS then lists ScatterMap on the lock screen like a music app, which is the cost.
  function setSessionType() {
    try { if (navigator.audioSession) navigator.audioSession.type = playbackOn ? 'playback' : 'ambient'; } catch (e) {}
  }

  function setPlayback(on) {
    on = !!on;
    if (on === playbackOn) return;
    playbackOn = on;
    setSessionType();
    if (on) startKeepAlive(); else stopKeepAlive();
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = on && window.MediaMetadata ? new MediaMetadata({
          title: 'Sleep sounds', artist: 'ScatterMap',
          artwork: [{ src: 'img/icon-512.png', sizes: '512x512', type: 'image/png' }]
        }) : null;
      }
    } catch (e) {}
    onLog('audio', on ? 'overnight mode (plays even when muted)' : 'day mode');
  }

  function stopKeepAlive() {
    if (!keepAlive) return;
    try { keepAlive.stop(); } catch (e) {}
    keepAlive = null;
  }

  // A silent looping source so the audio session never goes idle overnight.
  function startKeepAlive() {
    if (keepAlive || !running()) return;
    var b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var s = ctx.createBufferSource();
    s.buffer = b; s.loop = true; s.connect(master); s.start();
    keepAlive = s;
  }

  function running() { return !!ctx && ctx.state === 'running'; }
  function state() { return ctx ? ctx.state : 'not started'; }

  function noiseBuffer(type) {
    if (buffers[type]) return buffers[type];
    var len = ctx.sampleRate * 8;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (type === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else if (type === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else {
        d[i] = w * 0.5;
      }
    }
    // Fade the loop seam so it does not click.
    var fade = Math.floor(ctx.sampleRate * 0.05);
    for (var j = 0; j < fade; j++) {
      var k = j / fade;
      d[len - fade + j] = d[len - fade + j] * (1 - k) + d[j] * k;
    }
    buffers[type] = buf;
    return buf;
  }

  function noiseStart(type, volume, fadeSec) {
    if (!running()) return false;
    noiseStop(0.3);
    var t = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer(type || 'pink');
    src.loop = true;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + (fadeSec == null ? 6 : fadeSec));
    src.connect(g); g.connect(master);
    src.start();
    noise = { src: src, g: g };
    return true;
  }

  function noiseStop(fadeSec) {
    if (!noise) return;
    var n = noise; noise = null;
    var t = ctx.currentTime;
    var f = fadeSec == null ? 3 : fadeSec;
    n.g.gain.cancelScheduledValues(t);
    n.g.gain.setValueAtTime(n.g.gain.value, t);
    n.g.gain.linearRampToValueAtTime(0, t + f);
    n.src.stop(t + f + 0.1);
  }

  function noisePlaying() { return !!noise; }

  function tone(freq, when, dur, vol, type, dest, freqEnd) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, when);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(dest || master);
    o.start(when); o.stop(when + dur + 0.05);
  }

  function bell(freq, when, dur, vol, dest) {
    tone(freq, when, dur, vol, 'sine', dest);
    tone(freq * 2.01, when, dur * 0.6, vol * 0.3, 'sine', dest);
    tone(freq * 3.02, when, dur * 0.3, vol * 0.1, 'sine', dest);
  }

  function ding() {
    if (!running()) return;
    var t = ctx.currentTime + 0.01;
    bell(880, t, 0.6, 0.25);
    bell(1318.5, t + 0.12, 0.9, 0.25);
  }

  function fanfare() {
    if (!running()) return;
    var t = ctx.currentTime + 0.01;
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      bell(f, t + i * 0.14, i === 3 ? 1.6 : 0.5, 0.25);
    });
    bell(1318.5, t + 0.56, 1.6, 0.12);
  }

  function timesUp() {
    if (!running()) return;
    var t = ctx.currentTime + 0.01;
    for (var i = 0; i < 3; i++) bell(783.99, t + i * 0.5, 0.8, 0.3);
  }

  var PATTERNS = {
    chime: function (t, g) {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { bell(f, t + i * 0.3, 1.4, 0.5, g); });
    },
    birds: function (t, g) {
      for (var i = 0; i < 3; i++) {
        var s = t + i * 0.35 + Math.random() * 0.1;
        tone(2200, s, 0.12, 0.35, 'sine', g, 3400);
        tone(3000, s + 0.14, 0.1, 0.3, 'sine', g, 2400);
      }
    },
    gentle: function (t, g) {
      tone(392, t, 1.8, 0.4, 'triangle', g);
      tone(493.88, t + 0.6, 1.8, 0.35, 'triangle', g);
      tone(587.33, t + 1.2, 2.2, 0.35, 'triangle', g);
    }
  };

  // Starts quiet and gets louder over a minute. Stops itself after maxMinutes.
  function alarmStart(style, volume, maxMinutes) {
    if (!running()) return false;
    alarmStop();
    var g = ctx.createGain();
    var t = ctx.currentTime;
    g.gain.setValueAtTime(volume * 0.3, t);
    g.gain.linearRampToValueAtTime(volume, t + 60);
    g.connect(master);
    var play = PATTERNS[style] || PATTERNS.chime;
    var tick = function () { if (running()) play(ctx.currentTime + 0.05, g); };
    tick();
    var iv = setInterval(tick, 4000);
    var to = setTimeout(alarmStop, (maxMinutes || 15) * 60000);
    alarm = { g: g, iv: iv, to: to };
    return true;
  }

  function alarmStop() {
    if (!alarm) return;
    var a = alarm; alarm = null;
    clearInterval(a.iv); clearTimeout(a.to);
    var t = ctx.currentTime;
    a.g.gain.cancelScheduledValues(t);
    a.g.gain.setValueAtTime(a.g.gain.value, t);
    a.g.gain.linearRampToValueAtTime(0, t + 0.5);
    setTimeout(function () { try { a.g.disconnect(); } catch (e) {} }, 800);
  }

  function alarmActive() { return !!alarm; }

  return {
    setLogger: setLogger, unlock: unlock, running: running, state: state,
    noiseStart: noiseStart, noiseStop: noiseStop, noisePlaying: noisePlaying,
    ding: ding, fanfare: fanfare, timesUp: timesUp,
    alarmStart: alarmStart, alarmStop: alarmStop, alarmActive: alarmActive,
    setPlayback: setPlayback, playback: function () { return playbackOn; }
  };
})();
