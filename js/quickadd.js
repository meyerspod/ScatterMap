// Quick add: turns a line like "Soccer every Sat 9am" or "Dentist Thu 3:30pm" into an event.
// parseQuickAdd(text, now) returns { ev, problem }. ev is null when nothing usable was typed.
(function () {
  var DAY_RE = '(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)';
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  var MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  var NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

  // First match wins. Picture names come from js/icons.js.
  var ICON_WORDS = [
    [/field trip/, 'bus'],
    [/birthday|bday|b-day|party/, 'cake'],
    [/christmas|xmas|hanukkah|present|gift/, 'gift'],
    [/trip|flight|fly|flying|vacation|airport|travel/, 'plane'],
    [/swim|pool/, 'bath'],
    [/tournament|race|championship|recital|award/, 'trophy'],
    [/soccer|baseball|basketball|football|hockey|t-?ball|tennis|karate|gym|game|practice|sports?/, 'ball'],
    [/piano|music|guitar|violin|concert|dance|singing|choir|lesson/, 'music'],
    [/library|reading|story|book/, 'book'],
    [/homework|test|tutor/, 'pencil'],
    [/\bbus\b/, 'bus'],
    [/school|class/, 'backpack'],
    [/vet|zoo|dog|cat|pet|farm/, 'paw'],
    [/dinner|lunch|breakfast|restaurant|pizza/, 'plate'],
    [/doctor|dentist|checkup|check-up|valentine/, 'heart'],
    [/haircut|hair/, 'comb'],
    [/grandma|grandpa|nana|papa|granny|cousin|aunt|uncle|family|friend|playdate|play date|visit/, 'people'],
    [/sleepover|home|house|move/, 'house'],
    [/beach|park|camp|picnic|pumpkin/, 'sun'],
    [/movie|show|toy/, 'toys']
  ];

  function dayIndex(word) {
    return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(word.slice(0, 3).toLowerCase());
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function plusDays(d, n) { var x = midnight(d); x.setDate(x.getDate() + n); return x; }

  function parseQuickAdd(text, now) {
    now = now || new Date();
    var t = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
    var today = midnight(now), date = null, time = '', repeat = 'none', days = [], yearGiven = false, guessedTime = false;

    function take(re, fn) {
      var m = t.match(re);
      if (!m) return false;
      t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length);
      fn(m);
      return true;
    }

    // How often
    take(/\b(every year|each year|yearly|annually)\b/i, function () { repeat = 'yearly'; });
    take(/\b(every day|each day|daily)\b/i, function () { repeat = 'weekly'; days = [0, 1, 2, 3, 4, 5, 6]; });
    take(/\b(every|each) weekdays?\b|\bweekdays\b/i, function () { repeat = 'weekly'; days = [1, 2, 3, 4, 5]; });
    take(/\b(every|each) weekends?\b|\bweekends\b/i, function () { repeat = 'weekly'; days = [0, 6]; });
    take(new RegExp('\\b(?:every|each)\\s+(' + DAY_RE + '(?:s)?(?:\\s*(?:,|and|&|\\+|\\/)?\\s*' + DAY_RE + '(?:s)?)*)\\b', 'i'), function (m) {
      repeat = 'weekly';
      m[1].split(/[^a-z]+/i).forEach(function (w) { var i = w ? dayIndex(w) : -1; if (i >= 0 && days.indexOf(i) < 0 && /^[a-z]{3,}$/i.test(w)) days.push(i); });
    });
    // Plural day names on their own ("Saturdays") also mean every week.
    while (take(/\b(sundays|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays)\b/i, function (m) {
      repeat = 'weekly'; var i = dayIndex(m[1]); if (days.indexOf(i) < 0) days.push(i);
    })) { /* keep going */ }
    take(/\bweekly\b/i, function () { if (repeat === 'none') repeat = 'weekly'; });

    // Which day
    take(/\bday after tomorrow\b/i, function () { date = plusDays(today, 2); }) ||
    take(/\b(today|tonight|this (morning|afternoon|evening))\b/i, function () { date = today; }) ||
    take(/\btomorrow\b/i, function () { date = plusDays(today, 1); }) ||
    take(/\bin (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten) (days?|weeks?|months?)\b/i, function (m) {
      var n = NUMS[m[1].toLowerCase()] || +m[1], u = m[2].toLowerCase();
      if (u[0] === 'd') date = plusDays(today, n);
      else if (u[0] === 'w') date = plusDays(today, n * 7);
      else { date = midnight(today); date.setMonth(date.getMonth() + n); }
    }) ||
    take(new RegExp('\\b' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b', 'i'), function (m) {
      var mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
      yearGiven = !!m[3];
      date = new Date(m[3] ? +m[3] : today.getFullYear(), mo, +m[2]);
    }) ||
    take(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONTH_RE + '(?:,?\\s+(\\d{4}))?\\b', 'i'), function (m) {
      var mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
      yearGiven = !!m[3];
      date = new Date(m[3] ? +m[3] : today.getFullYear(), mo, +m[1]);
    }) ||
    take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, function (m) {
      var y = m[3] ? (+m[3] < 100 ? 2000 + (+m[3]) : +m[3]) : today.getFullYear();
      yearGiven = !!m[3];
      date = new Date(y, +m[1] - 1, +m[2]);
    }) ||
    take(new RegExp('\\b(?:(next|this|on)\\s+)?' + DAY_RE + '\\b', 'i'), function (m) {
      var want = dayIndex(m[2]), diff = (want - today.getDay() + 7) % 7;
      if (diff === 0 && m[1] && m[1].toLowerCase() === 'next') diff = 7;
      date = plusDays(today, diff);
      if (repeat === 'weekly' && !days.length) days = [want];
    });

    // What time
    take(/\b(?:at\s+)?(noon|midday)\b/i, function () { time = '12:00'; }) ||
    take(/\b(?:at\s+)?midnight\b/i, function () { time = '00:00'; }) ||
    take(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|a|p)(?=[\s,.!]|$)/i, function (m) {
      var h = +m[1] % 12, pm = /^p/i.test(m[3]);
      time = pad(h + (pm ? 12 : 0)) + ':' + (m[2] || '00');
    }) ||
    take(/\b(?:at\s+)?(\d{1,2}):(\d{2})\b/i, function (m) {
      var h = +m[1];
      // No am or pm: 1 to 6 is afternoon, 7 to 11 is morning, 13 and up is already 24-hour.
      if (h >= 1 && h <= 6) { h += 12; guessedTime = true; } else if (h >= 7 && h <= 11) guessedTime = true;
      time = pad(h % 24) + ':' + m[2];
    }) ||
    take(/\bat\s+(\d{1,2})\b/i, function (m) {
      var h = +m[1];
      if (h >= 1 && h <= 6) h += 12;
      guessedTime = true;
      time = pad(h % 24) + ':00';
    });

    // Whatever is left is the name.
    var label = t.replace(/\s+/g, ' ')
      .replace(/^[\s,.\-:;]*(on|at|the)?\s+/i, ' ')
      .replace(/\s+(on|at|in|the|from|from the)[\s,.\-:;]*$/i, ' ')
      .replace(/\s+(on|at)\s*,/gi, ',')
      .replace(/^[\s,.\-:;]+|[\s,.\-:;]+$/g, '')
      .replace(/\s+/g, ' ');
    if (label) label = label.charAt(0).toUpperCase() + label.slice(1);

    var low = label.toLowerCase();
    if (repeat === 'none' && /birthday|bday|b-day/.test(low) && date) repeat = 'yearly';
    if (repeat === 'weekly' && !days.length) days = [(date || today).getDay()];
    if (repeat !== 'weekly' && !date && time) {
      // Only a time: today, or tomorrow if that time already went by.
      var p = time.split(':');
      date = (+p[0] * 60 + +p[1]) > now.getHours() * 60 + now.getMinutes() ? today : plusDays(today, 1);
    }
    // A date that already went by this year means next year.
    if (date && !yearGiven && repeat === 'none' && date < today) date.setFullYear(date.getFullYear() + 1);

    var pic = pickIcon(low);

    if (!String(text || '').trim()) return { ev: null, problem: '' };
    var problem = '';
    if (!label) problem = 'Add a name, like "Dentist".';
    else if (repeat !== 'weekly' && !date) problem = 'Add a day, like "Thu", "tomorrow" or "Dec 26".';
    var ev = {
      label: label, icon: pic, repeat: repeat,
      date: repeat === 'weekly' ? (date && date > today ? key(date) : '') : (date ? key(date) : ''),
      days: repeat === 'weekly' ? days.sort() : [],
      time: time,
      countdown: repeat !== 'weekly',
      remindMin: time ? 30 : 0
    };
    return { ev: problem ? null : ev, draft: ev, problem: problem, guessedTime: guessedTime };
  }

  function pickIcon(text) {
    var low = String(text || '').toLowerCase();
    for (var i = 0; i < ICON_WORDS.length; i++) if (ICON_WORDS[i][0].test(low)) return ICON_WORDS[i][1];
    return 'calendar';
  }

  window.parseQuickAdd = parseQuickAdd;
  window.pickIcon = pickIcon;
})();
