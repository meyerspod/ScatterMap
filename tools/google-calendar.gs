/*
 * ScatterMap: Google Calendar link
 *
 * Runs at script.google.com, signed in as HIS Google account. It reads his calendar and hands
 * ScatterMap the events on it through a private link. Invite his address as a guest to any event
 * and it shows on his iPad.
 *
 * Every event also gets a countdown on his Countdowns page (ScatterMap does this; it can be
 * turned off on the phone, Events tab). Tags you can put in an event:
 *   #countdown    in the title or notes: always gets a countdown, even with that turned off
 *   #nocountdown  in the title: never gets a countdown
 *
 * Setup (about 10 minutes, see README "Google Calendar"):
 *   1. Signed in as his account, paste this whole file into a new project at script.google.com.
 *   2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Deploy.
 *   3. Run the function showScatterMapLink (pick it at the top, press Run). It logs his private key.
 *   4. Deploy > Manage deployments, copy the Web app URL (it ends in /exec) and add ?key= and the key.
 *   5. In ScatterMap on your phone: Events tab > Google Calendar, paste that link.
 */

var CALENDAR_ID = 'primary';   // his main calendar
var ONLY_TAGGED = false;       // true: only events with #scattermap or #countdown in the title or notes
var DAYS_BACK = 1;      // include yesterday so multi-day events that started already still show
var DAYS_AHEAD = 365;   // how far ahead to look

// Run this once after deploying. It makes a private key and logs it, with how to build the link.
// (It does not guess the link: Google's ScriptApp.getService().getUrl() often gives the /dev test
// link, which only works signed in as him, so the phone and iPad cannot open it.)
function showScatterMapLink() {
  var key = scattermapKey_();
  Logger.log('His private key: ' + key);
  Logger.log('The link for ScatterMap: click Deploy, then Manage deployments, and copy the Web app URL ' +
    '(it ends in /exec). Add ?key=' + key + ' to the end, so it looks like\n' +
    'https://script.google.com/macros/s/.../exec?key=' + key + '\n' +
    'Paste that into ScatterMap (Events tab > Google Calendar).');
  var test = scattermapEvents_();
  Logger.log('Right now it would send ' + test.length + ' event(s)' + (test.length ? ', starting with: ' + test[0].title + ' on ' + test[0].date : '.'));
}

// Run this if the link ever gets out. The old link stops working; paste the new one into ScatterMap.
function makeNewScatterMapKey() {
  PropertiesService.getScriptProperties().deleteProperty('SCATTERMAP_KEY');
  showScatterMapLink();
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  if (p.key !== scattermapKey_()) out = { error: 'That link is not right. Run showScatterMapLink again and paste the new link into ScatterMap.' };
  else {
    try { out = { events: scattermapEvents_(), tz: Session.getScriptTimeZone(), at: new Date().toISOString() }; }
    catch (err) { out = { error: String(err && err.message || err) }; }
  }
  var json = JSON.stringify(out);
  // ScatterMap asks with ?callback=name when it needs a script tag instead of a normal request.
  if (p.callback && /^[A-Za-z_$][\w$.]{0,60}$/.test(p.callback)) {
    return ContentService.createTextOutput(p.callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function scattermapKey_() {
  var props = PropertiesService.getScriptProperties();
  var k = props.getProperty('SCATTERMAP_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, ''); props.setProperty('SCATTERMAP_KEY', k); }
  return k;
}

function scattermapEvents_() {
  var cal = CALENDAR_ID === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(CALENDAR_ID);
  if (!cal) throw new Error('Calendar not found. Check CALENDAR_ID.');
  var tz = cal.getTimeZone();
  var now = new Date(), start = new Date(now.getTime() - DAYS_BACK * 86400000), end = new Date(now.getTime() + DAYS_AHEAD * 86400000);
  var out = [];
  cal.getEvents(start, end).forEach(function (ev) {
    var title = ev.getTitle() || '', notes = (ev.getDescription() || '').replace(/<[^>]*>/g, ' ');
    var text = title + ' ' + notes;
    var countdown = /#countdown\b/i.test(text);
    if (ONLY_TAGGED && !countdown && !/#scattermap\b/i.test(text)) return;
    // Skip invitations someone declined on his account. Unanswered invitations still show.
    try { if (ev.getMyStatus() === CalendarApp.GuestStatus.NO) return; } catch (e) { /* not available on some events */ }
    var item = {
      id: ev.getId() + '_' + ev.getStartTime().getTime(),
      title: title.replace(/#(scattermap|countdown)\b/gi, '').replace(/\s+/g, ' ').trim() || 'Event',
      countdown: countdown
    };
    if (ev.isAllDayEvent()) {
      var s = ev.getAllDayStartDate(), last = new Date(ev.getAllDayEndDate().getTime() - 86400000);
      item.date = Utilities.formatDate(s, tz, 'yyyy-MM-dd');
      var lastKey = Utilities.formatDate(last, tz, 'yyyy-MM-dd');
      if (lastKey > item.date) item.end = lastKey;
      item.time = '';
    } else {
      item.date = Utilities.formatDate(ev.getStartTime(), tz, 'yyyy-MM-dd');
      item.time = Utilities.formatDate(ev.getStartTime(), tz, 'HH:mm');
      // Only events that run a full day or more show on later days (not a party that ends at 1 AM).
      if (ev.getEndTime() - ev.getStartTime() >= 86400000) {
        var endKey = Utilities.formatDate(new Date(ev.getEndTime().getTime() - 60000), tz, 'yyyy-MM-dd');
        if (endKey > item.date) item.end = endKey;
      }
    }
    out.push(item);
  });
  out.sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; });
  return out.slice(0, 300);
}
