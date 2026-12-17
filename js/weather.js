// ScatterMap weather: a 7-day forecast and clothing tips that play it safe.
// Forecasts come from Open-Meteo (free, no key). Weather data by Open-Meteo.com, CC BY 4.0.
// Loaded before app.js. The functions here use app.js helpers (S, esc, icon, log...) when they run.
'use strict';

var WX_EVERY = 30 * 60000;
var WX_HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,wind_gusts_10m,uv_index,is_day';
var WX_DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,snowfall_sum,uv_index_max,wind_gusts_10m_max';

function wxEmpty() { return { key: '', at: 0, tried: 0, error: '', tz: '', units: {}, daily: null, hourly: null }; }
var WX = (function () {
  try { var w = JSON.parse(localStorage.getItem('scattermap.weather') || 'null'); if (w && typeof w.key === 'string') return w; } catch (e) { /* ignore */ }
  return wxEmpty();
})();
var wxBusy = false;

function wxCfg() { return S.weather || {}; }
function wxIsNum(v) { return v !== null && v !== undefined && v !== '' && isFinite(+v); }
// The place, rounded to about a kilometer. Empty when no place is set.
function wxKey() {
  var w = wxCfg();
  return wxIsNum(w.lat) && wxIsNum(w.lon) ? (+w.lat).toFixed(2) + ',' + (+w.lon).toFixed(2) : '';
}
function wxSave() { try { localStorage.setItem('scattermap.weather', JSON.stringify(WX)); } catch (e) { /* ignore */ } }
function wxReady() { var k = wxKey(); return !!(k && WX.key === k && WX.daily && WX.hourly && WX.daily.time && WX.hourly.time); }

function wxFetch(force) {
  var key = wxKey();
  if (!key) { if (WX.key) { WX = wxEmpty(); wxSave(); requestRender(); } return; }
  if (wxBusy || (!navigator.onLine && !force)) return;
  // Check every 30 minutes; after a failure, try again in 5.
  if (!force && WX.key === key && Date.now() - Math.max(WX.at, WX.tried - 25 * 60000) < WX_EVERY) return;
  wxBusy = true; WX.tried = Date.now();
  var p = key.split(',');
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + p[0] + '&longitude=' + p[1] +
    '&hourly=' + WX_HOURLY + '&daily=' + WX_DAILY +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&forecast_days=7';
  fetch(url).then(function (r) { return r.json(); }).then(function (d) {
    if (!d || d.error || !d.daily || !d.hourly || !d.daily.time || !d.hourly.time) throw new Error((d && d.reason) || 'The weather service sent nothing.');
    var newPlace = WX.key !== key || !WX.daily;
    WX = { key: key, at: Date.now(), tried: Date.now(), error: '', tz: d.timezone || '', units: d.hourly_units || {}, daily: d.daily, hourly: d.hourly };
    wxSave();
    if (newPlace) log('weather', 'forecast for ' + (wxCfg().place || key));
    requestRender();
  }).catch(function (err) {
    if (WX.key !== key) { WX = wxEmpty(); WX.key = key; WX.tried = Date.now(); }
    var msg = String((err && err.message) || err);
    if (/fetch|network|load failed|json/i.test(msg)) msg = 'Could not reach the weather service.';
    var first = !WX.error;
    WX.error = msg; wxSave();
    if (first) log('weather', 'weather problem: ' + msg);
    requestRender();
  }).then(function () { wxBusy = false; });
}

// ---------- reading the forecast ----------

function wxNum(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
function wxMin(a, f) { return a.length ? Math.min.apply(null, a) : f; }
function wxMax(a, f) { return a.length ? Math.max.apply(null, a) : f; }

// What the weather code means for him: a kind, an icon, a word to show and a word to say.
var WX_LOOK = {
  storm: ['storm', 'Stormy', 'stormy'], ice: ['sleet', 'Icy rain', 'icy'], snow: ['snow', 'Snowy', 'snowy'],
  rain: ['rain', 'Rainy', 'rainy'], drizzle: ['rain', 'Drizzly', 'drizzly'], fog: ['fog', 'Foggy', 'foggy'],
  cloud: ['cloud', 'Cloudy', 'cloudy'], partsun: ['partsun', 'Partly sunny', 'partly sunny'], sun: ['sun', 'Sunny', 'sunny']
};
function wxKind(c) {
  if (c === null || c === undefined) return 'cloud';
  if (c >= 95) return 'storm';
  if (c === 56 || c === 57 || c === 66 || c === 67) return 'ice';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 61 && c <= 65) || (c >= 80 && c <= 82)) return 'rain';
  if (c >= 51 && c <= 55) return 'drizzle';
  if (c === 45 || c === 48) return 'fog';
  if (c === 3) return 'cloud';
  if (c === 2) return 'partsun';
  return 'sun';
}

// The hour of the forecast that matches the device clock right now.
function wxHourIndex(d) {
  if (!wxReady()) return -1;
  d = d || new Date();
  return WX.hourly.time.indexOf(dateKey(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':00');
}
function wxNow() {
  var j = wxHourIndex();
  if (j < 0) return null;
  var H = WX.hourly, kind = wxKind(wxNum(H.weather_code[j]));
  var ic = WX_LOOK[kind][0];
  if (H.is_day && H.is_day[j] === 0 && (kind === 'sun' || kind === 'partsun')) ic = 'moon';
  return { temp: wxNum(H.temperature_2m[j]), icon: ic };
}

// One day, looked at from wake-up to 7 PM, when he is up and might be outside. Temperatures are in F.
function wxDay(k) {
  if (!wxReady()) return null;
  var D = WX.daily, H = WX.hourly, i = D.time.indexOf(k);
  if (i < 0) return null;
  var from = Math.floor(toMin(wakeHM(parseDateKey(k))) / 60), to = 19;
  if (from >= to) from = 7;
  var hrs = [];
  H.time.forEach(function (t, j) {
    var hr = +t.slice(11, 13);
    if (t.slice(0, 10) === k && hr >= from && hr < to) hrs.push(j);
  });
  function col(name) { var a = H[name] || []; return hrs.map(function (j) { return wxNum(a[j]); }).filter(function (v) { return v !== null; }); }
  function daily(name) { return D[name] ? wxNum(D[name][i]) : null; }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  var hi = daily('temperature_2m_max'), lo = daily('temperature_2m_min');
  var temps = col('temperature_2m'), feels = col('apparent_temperature');
  var dayCold = [daily('apparent_temperature_min'), lo].filter(function (v) { return v !== null; });
  var dayWarm = [daily('apparent_temperature_max'), hi].filter(function (v) { return v !== null; });
  // The coldest it feels (or is) while he is up, and the warmest.
  var cold = wxMin(temps.concat(feels), wxMin(dayCold, null));
  var warm = wxMax(temps.concat(feels), wxMax(dayWarm, null));
  // Snow on the ground comes in feet when inches are asked for (meters otherwise). Use inches.
  var sdUnit = (WX.units && WX.units.snow_depth) || 'm';
  var sdToIn = sdUnit === 'ft' ? 12 : sdUnit === 'cm' ? 1 / 2.54 : /^in/.test(sdUnit) ? 1 : 39.37;
  var codes = col('weather_code');
  if (!codes.length && daily('weather_code') !== null) codes = [daily('weather_code')];
  return {
    k: k, code: daily('weather_code'), hi: hi, lo: lo, cold: cold, warm: warm,
    first: feels.length ? feels[0] : cold, last: feels.length ? feels[feels.length - 1] : cold,
    rainP: wxMax(col('precipitation_probability'), daily('precipitation_probability_max') || 0),
    rainIn: hrs.length ? sum(col('precipitation')) : (daily('precipitation_sum') || 0),
    snowIn: hrs.length ? sum(col('snowfall')) : (daily('snowfall_sum') || 0),
    snowDepth: wxMax(col('snow_depth'), 0) * sdToIn, // inches on the ground
    uv: wxMax(col('uv_index'), daily('uv_index_max') || 0),
    gust: wxMax(col('wind_gusts_10m'), daily('wind_gusts_10m_max') || 0),
    kinds: codes.map(wxKind), from: from, to: to
  };
}

// ---------- what to wear ----------
// Plays it safe: it looks at the coldest it will feel while he is up, adds rain gear
// at a 30% chance, and adds sunscreen from a moderate UV index (3).

function wxAdvice(w) {
  var items = [], notes = [];
  if (!w || w.cold === null) return { items: items, notes: notes, wet: false, snowy: false };
  // verb: how the voice says it. 'wear' (default), 'put' (Put on ...) or 'bring' (Bring ...).
  function add(id, ic, label, says, verb) { items.push({ id: id, icon: ic, label: label, say: says, verb: verb || 'wear' }); }
  function has(k) { return w.kinds.indexOf(k) >= 0; }
  var cold = w.cold, warm = w.warm === null ? cold : w.warm;
  var snowOnGround = w.snowDepth >= 0.75;
  var snowy = w.snowIn >= 0.1 || has('snow') || snowOnGround;
  var wet = w.rainP >= 30 || w.rainIn >= 0.04 || has('rain') || has('drizzle') || has('storm') || has('ice');
  var veryWet = w.rainP >= 50 || w.rainIn >= 0.1 || has('ice');

  add('top', cold < 60 ? 'longsleeve' : 'shirt', cold < 60 ? 'Long sleeves' : 'T-shirt', cold < 60 ? 'long sleeves' : 'a t-shirt');
  add('legs', cold < 65 ? 'pants' : 'shorts', cold < 65 ? 'Long pants' : 'Shorts', cold < 65 ? 'long pants' : 'shorts');
  var hood = (wet || snowy) ? ' with a hood' : '';
  if (cold < 40) add('coat', 'coat', 'Winter coat' + hood, 'your winter coat' + hood);
  else if (cold < 50) add('coat', 'coat', 'Warm coat' + hood, 'a warm coat' + hood);
  else if (cold < 60) add('jacket', 'jacket', 'Jacket', 'a jacket');
  else if (cold < 68) add('hoodie', 'hoodie', 'Hoodie', 'a hoodie');
  if (cold < 50) add('hat', 'hat', 'Warm hat', 'a warm hat');
  if (cold < 40) add('gloves', 'gloves', 'Gloves', 'gloves');
  if (cold < 25) add('scarf', 'scarf', 'Scarf', 'a scarf');
  if (wet && cold >= 50) add('rain', 'raincoat', 'Rain jacket', 'a rain jacket');
  if (snowy) {
    add('boots', 'boots', 'Snow boots', 'snow boots');
    if (w.snowIn >= 0.5 || w.snowDepth >= 2) add('snowpants', 'pants', 'Snow pants', 'snow pants');
  } else if (veryWet) add('boots', 'boots', 'Rain boots', 'rain boots');
  if (w.uv >= 3) add('sunscreen', 'sunscreen', 'Sunscreen', 'sunscreen', 'put');
  if (w.uv >= 6 && cold >= 50) add('sunhat', 'sunhat', 'Sun hat', 'a sun hat');
  if (warm >= 80) add('water', 'drink', 'Water bottle', 'a water bottle', 'bring');

  if (has('storm')) notes.push({ icon: 'storm', text: 'Thunder? Go inside right away.' });
  if (has('ice')) notes.push({ icon: 'sleet', text: 'Icy rain. Walk slowly, it can be slippery.' });
  if (cold < 10) notes.push({ icon: 'coat', text: 'Very cold. Cover your ears, hands and face.' });
  if (warm >= 90) notes.push({ icon: 'sun', text: 'Very hot. Drink lots of water and rest in the shade.' });
  if (w.gust >= 30) notes.push({ icon: 'wind', text: 'Very windy. Zip up and hold on to your hat.' });
  if (warm - cold >= 18 && cold < 68) {
    notes.push({ icon: 'jacket', text: (w.first <= w.last ? 'Cold this morning, warmer later.' : 'Warm at first, colder later.') + ' Wear layers you can take off.' });
  }
  return { items: items, notes: notes, wet: wet, snowy: snowy };
}

// ---------- words ----------

function wxDeg(f) {
  if (f === null || f === undefined) return '--';
  return Math.round(wxCfg().unit === 'C' ? (f - 32) * 5 / 9 : f) + '&deg;';
}
function wxDegSay(f) { return Math.round(wxCfg().unit === 'C' ? (f - 32) * 5 / 9 : f) + ' degrees'; }
function wxFeel(w) {
  if (w.warm >= 85) return ' and hot';
  if (w.cold < 32) return ' and freezing cold';
  if (w.cold < 45) return ' and cold';
  if (w.cold < 60 && w.warm >= 70) return w.first <= w.last ? ', cool this morning and warm later' : ', warm at first and cooler later';
  if (w.cold < 58) return ' and chilly';
  if (w.warm >= 75) return ' and warm';
  return ' and cool';
}
function wxRainWords(w, a) {
  if (a.snowy) return w.snowIn >= 0.1 || w.kinds.indexOf('snow') >= 0 ? (w.rainP >= 60 ? 'Snow likely' : 'Maybe snow') : 'Snow on the ground';
  if (w.rainP >= 60 || w.rainIn >= 0.1) return 'Rain likely';
  if (a.wet) return 'Maybe rain';
  return '';
}
function wxDayName(k) {
  var n = daysBetween(new Date(), parseDateKey(k));
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : DAY_NAMES[parseDateKey(k).getDay()];
}
function wxList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
function wxSpeech(k) {
  var w = wxDay(k);
  if (!w) return '';
  var a = wxAdvice(w);
  var s = wxDayName(k) + ' will be ' + WX_LOOK[wxKind(w.code)][2] + wxFeel(w) + '.';
  if (w.hi !== null) s += ' The high is ' + wxDegSay(w.hi) + '.';
  [['wear', 'Wear '], ['put', 'Put on '], ['bring', 'Bring ']].forEach(function (v) {
    var says = a.items.filter(function (it) { return it.verb === v[0]; }).map(function (it) { return it.say; });
    if (says.length) s += ' ' + v[1] + wxList(says) + '.';
  });
  a.notes.forEach(function (n) { s += ' ' + n.text; });
  return s;
}
// After 5 PM the weather page and the phone look ahead to tomorrow.
function wxFeatureKey(d) { d = d || new Date(); return d.getHours() >= 17 ? dateKey(addDays(d, 1)) : dateKey(d); }
function wxDays() {
  var today = dateKey();
  return wxReady() ? WX.daily.time.filter(function (k) { return k >= today; }).slice(0, 7) : [];
}

// ---------- kid screens ----------

function wxChip() {
  var n = wxNow();
  if (!n || n.temp === null) return '';
  return '<button class="wxchip" data-action="page" data-page="weather">' + icon(n.icon) + '<b>' + wxDeg(n.temp) + '</b></button>';
}

function renderWeatherPage() {
  if (!wxKey()) return '<div class="free">' + icon('partsun', 'big') + '<h1>No weather yet</h1><p>A grown-up can add your town in settings.</p></div>';
  var todayK = dateKey(), sel = UI.wxSel || wxFeatureKey(), w = wxDay(sel);
  if (!w) { sel = todayK; w = wxDay(sel); }
  if (!w) {
    return '<div class="free">' + icon('cloud', 'big') + '<h1>' + (WX.error ? 'No weather right now' : 'Getting the weather...') + '</h1>' +
      (WX.error ? '<p>It will try again soon.</p>' : '') + '</div>';
  }
  var a = wxAdvice(w), look = WX_LOOK[wxKind(w.code)], name = wxDayName(sel), rain = wxRainWords(w, a);
  var now = sel === todayK ? wxNow() : null;
  var h = '<div class="wx"><section class="wxmain"><div class="wxsum"><span class="wxbig">' + icon(look[0]) + '</span><div class="wxtxt">' +
    '<h2>' + esc(name) + ': ' + esc(look[1]) + '</h2>' +
    '<p class="hl">High <b>' + wxDeg(w.hi) + '</b> &middot; Low <b>' + wxDeg(w.lo) + '</b>' + (now && now.temp !== null ? ' &middot; Now <b>' + wxDeg(now.temp) + '</b>' : '') + '</p>' +
    (rain ? '<p class="wxrain">' + icon(a.snowy ? 'snow' : 'wash') + esc(rain) + '</p>' : '') + '</div>' +
    '<button class="wxsay" data-action="wx-say" data-k="' + sel + '">' + icon('speaker') + '<span>Hear it</span></button></div>' +
    '<h3 class="wearhead">What to wear' + (sel === todayK ? ' today' : name === 'Tomorrow' ? ' tomorrow' : ' on ' + esc(name)) + '</h3>' +
    '<div class="wear">' + a.items.map(function (it) {
      return '<div class="wearcard">' + icon(it.icon) + '<span>' + esc(it.label) + '</span></div>';
    }).join('') + '</div>';
  a.notes.forEach(function (n) { h += '<p class="wxnote">' + icon(n.icon) + '<span>' + esc(n.text) + '</span></p>'; });
  h += '</section><div class="week">' + wxDays().map(function (k) {
    var d = wxDay(k), lk = WX_LOOK[wxKind(d.code)], ad = wxAdvice(d);
    return '<button class="wday' + (k === sel ? ' on' : '') + '" data-action="wx-day" data-k="' + k + '"><b>' +
      (k === todayK ? 'Today' : DAY_NAMES[parseDateKey(k).getDay()].slice(0, 3)) + '</b>' + icon(lk[0]) +
      '<span>' + wxDeg(d.hi) + '</span><small>' + wxDeg(d.lo) + '</small>' + (ad.wet || ad.snowy ? '<i class="wet">' + icon(ad.snowy ? 'snow' : 'wash') + '</i>' : '<i class="wet"></i>') + '</button>';
  }).join('') + '</div><p class="wxcredit"><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a></p></div>';
  return h;
}

// Small clothing pictures for a "Get dressed" card in a morning routine.
function wxDressHint(r, t) {
  if (!/dress|clothes/i.test(t.label) || toMin(r.start) >= 12 * 60) return '';
  var w = wxDay(dateKey());
  if (!w) return '';
  return '<span class="wxhint">' + wxAdvice(w).items.map(function (it) { return icon(it.icon); }).join('') + '</span>';
}

function wxWakeLine() {
  var w = wxDay(dateKey());
  if (!w) return '';
  var a = wxAdvice(w), look = WX_LOOK[wxKind(w.code)];
  return '<p class="wake-wx">' + icon(look[0]) + '<b>' + esc(look[1]) + ', high ' + wxDeg(w.hi) + '</b><span class="wearmini">' +
    a.items.map(function (it) { return icon(it.icon); }).join('') + '</span></p>';
}

// ---------- grown-up screens ----------

function wxLine(k) {
  var w = wxDay(k);
  if (!w) return '';
  var a = wxAdvice(w), look = WX_LOOK[wxKind(w.code)];
  return '<div class="wxrow">' + icon(look[0]) + '<span><b>' + esc(wxDayName(k)) + ': ' + esc(look[1]) + ', ' + wxDeg(w.hi) + ' / ' + wxDeg(w.lo) +
    (w.rainP ? (w.snowIn >= 0.1 || w.kinds.indexOf('snow') >= 0 ? ', snow ' : ', rain ') + Math.round(w.rainP) + '%' : '') + '</b><small>Feels like ' + wxDeg(w.cold) + ' to ' + wxDeg(w.warm) + ' while he is up. Wear: ' +
    esc(a.items.map(function (it) { return it.label.toLowerCase(); }).join(', ')) + '.' +
    (a.notes.length ? ' ' + esc(a.notes.map(function (n) { return n.text; }).join(' ')) : '') + '</small></span></div>';
}

// A short summary for the phone's Today tab.
function pWeatherToday() {
  if (!wxKey()) return '';
  var ks = [dateKey()];
  if (new Date().getHours() >= 15) ks.push(dateKey(addDays(new Date(), 1)));
  var rows = ks.map(wxLine).join('');
  if (!rows) rows = '<p class="note">' + (WX.error ? esc(WX.error) : 'Getting the weather...') + '</p>';
  return '<section class="box"><h3>Weather <small>' + esc(wxCfg().place || '') + '</small></h3>' + rows + '</section>';
}

function pWeather() {
  var w = wxCfg(), key = wxKey(), editing = UI.wxEdit || !key;
  var h = '<section class="box"><h3>Weather</h3><p class="note">His iPad shows the forecast and what to wear. ' +
    'The tips play it safe: when in doubt they add a layer, rain gear or sunscreen.</p>';
  if (!editing) {
    h += '<p>Location: <b>' + esc(w.place || key) + '</b> <button class="pill" data-action="p-wx-change">Change</button></p>';
  } else {
    h += '<div class="row wrap qrow"><input id="wxq" class="wide" placeholder="Town or ZIP code" autocomplete="off" value="' + esc(UI.wxq || '') + '">' +
      '<button class="pill main" data-action="p-wx-search">Search</button>' +
      ('geolocation' in navigator ? '<button class="pill" data-action="p-wx-here">Use this ' + (IS_PHONE ? 'phone' : 'iPad') + '\'s location</button>' : '') +
      (key ? '<button class="pill" data-action="p-wx-cancel">Cancel</button>' : '') + '</div>';
    if (UI.wxMsg) h += '<p class="note">' + esc(UI.wxMsg) + '</p>';
    (UI.wxResults || []).forEach(function (r, i) {
      h += '<button class="evrow wxpick" data-action="p-wx-pick" data-i="' + i + '">' + icon('house') + '<span><b>' + esc(r.name) + '</b><small>' +
        esc([r.admin1, r.country].filter(Boolean).join(', ')) + (r.postcodes && r.postcodes.length ? ' &middot; ' + esc(r.postcodes.slice(0, 3).join(', ')) : '') + '</small></span></button>';
    });
  }
  h += '<div class="row wrap">' + parentField('Temperatures in', sel('weather.unit', w.unit || 'F', [['F', 'Fahrenheit (F)'], ['C', 'Celsius (C)']])) + '</div>';
  if (key) {
    h += '<p class="note">' + (WX.error && WX.key === key ? '<span class="err">' + esc(WX.error) + '</span>' :
      wxReady() ? 'Checked at ' + fmtClock(new Date(WX.at)).hm + ' ' + fmtClock(new Date(WX.at)).ap + '. It checks again every 30 minutes.' : 'Checking...') +
      ' <button class="pill" data-action="p-wx-now">Check now</button>' +
      (editing ? ' <button class="pill danger" data-action="p-wx-off">Turn off weather</button>' : '') + '</p>';
  }
  h += '</section>';
  if (wxReady()) {
    h += '<section class="box"><h3>Next 7 days <small>what his iPad will say</small></h3>' + wxDays().map(wxLine).join('') + '</section>';
  }
  h += '<section class="box"><h3>How the tips work</h3><ul class="wxrules">' +
    '<li>They use the coldest it will feel (wind chill included) between his wake-up time and 7 PM.</li>' +
    '<li>Below 60&deg;F: long sleeves. Below 65&deg;F: long pants.</li>' +
    '<li>Below 68&deg;F: hoodie. Below 60&deg;F: jacket. Below 50&deg;F: warm coat and hat. Below 40&deg;F: winter coat and gloves. Below 25&deg;F: scarf too.</li>' +
    '<li>Rain jacket at a 30% chance of rain or more. Rain boots at 50%, or a tenth of an inch.</li>' +
    '<li>Snow boots for any snow falling, or &frac34; inch on the ground. Snow pants for half an inch of new snow, or 2 inches on the ground.</li>' +
    '<li>Sunscreen when the UV index reaches 3. Sun hat at 6. Water bottle when it feels 80&deg;F or more.</li>' +
    '<li>Warnings for thunder, icy rain, very cold (under 10&deg;F), very hot (90&deg;F and up), strong wind, and big swings in temperature.</li></ul>' +
    '<p class="note">These are cautious guesses from a forecast. You know him and his school best.</p></section>' +
    '<p class="note small"><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (CC BY 4.0)</p>';
  return h;
}

function wxSearch() {
  var el = document.getElementById('wxq'), q = ((el && el.value) || '').trim();
  UI.wxq = q; UI.wxResults = null;
  if (q.length < 2) { UI.wxMsg = 'Type a town or ZIP code first.'; render(); return; }
  UI.wxMsg = 'Searching...'; render();
  fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name=' + encodeURIComponent(q))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      UI.wxResults = (d && d.results) || [];
      UI.wxMsg = UI.wxResults.length ? 'Pick your town:' : 'Nothing found for "' + q + '". Try the town name, or "Town, State".';
      render();
    })
    .catch(function () { UI.wxMsg = 'Could not reach the weather service. Check the internet and try again.'; render(); });
}

function wxSetPlace(place, lat, lon) {
  S.weather.place = place; S.weather.lat = Math.round(lat * 100) / 100; S.weather.lon = Math.round(lon * 100) / 100;
  UI.wxEdit = false; UI.wxResults = null; UI.wxMsg = ''; UI.wxq = '';
  save(); log('weather', 'location set to ' + place);
  wxFetch(true); render();
}

var WX_ACTIONS = {
  'wx-day': function (el) { UI.wxSel = el.getAttribute('data-k'); render(); },
  'wx-say': function (el) { var s = wxSpeech(el.getAttribute('data-k')); if (s) say(s); },
  'p-wx-search': wxSearch,
  'p-wx-pick': function (el) {
    var r = (UI.wxResults || [])[+el.getAttribute('data-i')];
    if (r) wxSetPlace([r.name, r.admin1].filter(Boolean).join(', '), r.latitude, r.longitude);
  },
  'p-wx-here': function () {
    UI.wxMsg = 'Finding this ' + (IS_PHONE ? 'phone' : 'iPad') + '...'; render();
    navigator.geolocation.getCurrentPosition(function (pos) {
      wxSetPlace('Near ' + (IS_PHONE ? 'my phone' : 'the iPad'), pos.coords.latitude, pos.coords.longitude);
    }, function (err) {
      UI.wxMsg = err && err.code === 1 ? 'Location is turned off for this app. Search for your town instead.' : 'Could not find the location. Search for your town instead.';
      render();
    }, { timeout: 15000, maximumAge: 600000 });
  },
  'p-wx-change': function () { UI.wxEdit = true; UI.wxMsg = ''; UI.wxResults = null; render(); },
  'p-wx-cancel': function () { UI.wxEdit = false; UI.wxMsg = ''; UI.wxResults = null; render(); },
  'p-wx-now': function () { wxFetch(true); render(); },
  'p-wx-off': function () {
    if (!confirm('Turn off the weather?')) return;
    S.weather.place = ''; S.weather.lat = null; S.weather.lon = null;
    UI.wxEdit = false; save(); log('weather', 'turned off'); wxFetch(false); render();
  }
};
