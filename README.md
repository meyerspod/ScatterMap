# ScatterMap

<img src="img/wordmark.png" alt="ScatterMap" width="420">

A routine, reward and sleep screen for one kid, built to run full-screen on an old iPad (6th gen, iPadOS 17).
It is a plain web page with no build step and no server. All data stays on the iPad in the browser's storage.

## What it does

- **Four pages:** buttons along the bottom switch between Routines, Calendar, Countdowns and Weather. After 3 minutes without a tap it goes back to Routines.
- **Routines:** every routine for today on one page, grouped by time of day (Morning, After school, Bedtime), each with picture cards. The one happening now is marked and scrolled into view. Tap a card when the task is done.
- **Stars and rewards:** each task earns stars. Rewards show progress. Cashing one in needs the grown-up code.
- **Visual timer:** tasks with a timer (like "Brush teeth, 2 min") get a shrinking circle.
- **Voice:** the iPad's built-in voice announces routines, cheers when tasks are done, and reminds him 15 minutes before a routine ends.
- **Night mode:** at lights out the screen goes dark with a dim moon and a warm glow, and sleep sounds fade in. A tap shows "Still sleepy time" for a few seconds.
- **Wake-up:** at wake time the screen turns green ("You can get up now"), sleep sounds fade out, and an alarm plays that gets louder over a minute.
- **School days and weekends:** each routine can be set to every day, school days or no-school days, and school days and no-school days each get their own wake-up and lights-out times. Lights out follows the next day, so Friday night uses the weekend time. Add breaks (winter break, summer) and flip any single day for snow days or sick days.
- **Calendar:** a month view. School days and days off are coloured differently, and events show as small pictures. Tap a day to see what is on it and how many sleeps away it is.
- **Countdowns:** he can make his own, for big things ("10 sleeps until Trip to Grandma") small ones ("15 minutes until the park"), or a set day and time ("Saturday 4:30 PM"), which shows a live countdown like "2 days and 10:09:57". Minute countdowns tick down live and celebrate when they finish. Every grown-up event also shows here as a countdown he can see but not remove. Events can happen once, every week or every year. They never play a sound or speak.
- **Quick add for events:** on the phone, type an event the way you would say it ("Soccer every Sat 9am", "Dentist Thu 3:30pm", "Mia's birthday Mar 4") and tap Add. A preview shows how it was read before you add it, and it picks a picture from the words. Tap any event in the list to change it.
- **Google Calendar:** everything on his own Google calendar shows on his iPad. Invite his Gmail address to an event to add it, and it gets a countdown on his Countdowns page too. See below.
- **Weather and what to wear:** today's forecast and the next 6 days, with picture cards for what to wear that play it safe (an extra layer, rain gear or sunscreen when in doubt). The temperature sits at the top of every page, "Get dressed" shows small clothing pictures, the wake-up screen shows the day's weather, and the voice reads it out when he taps Let's go or Hear it. After 5 PM the Weather page shows tomorrow, for laying out clothes. See below.
- **Phone sync:** change settings, check off tasks, give rewards and see the iPad's activity log from your phone. Uses Firebase (free) once it is set up, see below.
- **Grown-up settings:** hold the top-left corner of the screen for 3 seconds (or tap it 5 times quickly), then enter the code (starts as **1234**, change it under General).

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `css/app.css` | Look and layout |
| `js/app.js` | Everything the app does |
| `js/sound.js` | Sleep sounds, alarm and chimes (generated in code, no audio files) |
| `js/icons.js` | The picture icons |
| `js/quickadd.js` | Reads typed events like "Soccer every Sat 9am" |
| `js/weather.js` | Forecast from Open-Meteo and the what-to-wear rules |
| `img/` | App icons and the ScatterMap logo (`logo.svg` is the original drawing) |
| `sw.js` | Keeps a copy on the iPad so it opens without Wi-Fi |
| `js/sync.js` | Phone sync through Firebase |
| `js/firebase-config.js` | Your Firebase project's web config (empty until set up) |
| `js/vendor/firebase.js` | The Firebase library, bundled (generated, do not edit) |
| `firestore.rules` | Security rules: only paired devices can read or change your data |
| `tools/google-calendar.gs` | The Google Calendar script you paste into script.google.com |
| `tools/` | Rebuilds the Firebase bundle and runs the sync tests locally |

To try it on a computer: run `python3 -m http.server` in this folder and open http://localhost:8000.

## iPad setup

1. **Open the app in Safari** at its web address, then Share > **Add to Home Screen**. Open it from the new ScatterMap icon so it runs full-screen.
2. **Settings > Display & Brightness > Auto-Lock > Never** so the screen never turns off.
3. **Settings > Accessibility > Display & Text Size > Auto-Brightness: off.** Otherwise the iPad may undo the night dimming.
4. **Make sure the iPad is not muted** (Control Center) and the volume is up.
5. **Night Shift** for the warm color: Settings > Display & Brightness > Night Shift > Scheduled, custom times matching lights out and wake.
6. **Dimming with Shortcuts.** In the Shortcuts app, go to Automation > New Automation > Time of Day:
   - Lights-out time, Daily, **Run Immediately**, **Notify When Run off**. Action: **Set Brightness** to 5%.
   - Wake time, same settings. Action: **Set Brightness** to 60%.
7. **Tap the screen once each evening** before lights out (for example, the last bedtime task). Safari only allows sound after a tap, and that tap keeps sound unlocked for the night.

## Test plan

Each step answers one open question. Do them in order.

**1. Sound works at all (2 minutes).** Open Settings > Test & log, press **Wake in 2 min**. The screen should go to night mode and sleep sounds should fade in. Two minutes later the green morning screen and alarm should appear. Press "Let's go!" to finish.

**2. Dimming works while the iPad is locked to ScatterMap (5 minutes).** This is the one I am least sure of.
- Turn on Settings > Accessibility > **Guided Access** and set a passcode.
- Make a temporary Shortcuts automation for 3 minutes from now: Set Brightness to 5%.
- Open ScatterMap, triple-click the Home button, press Start.
- Wait. If the screen dims, Shortcuts automations work under Guided Access.

**3. Overnight.** Set the real lights-out and wake times, tap the screen in the evening, and leave it plugged in. In the morning open Settings > Test & log and look for:
- `alarm playing` at wake time. Good.
- `ALARM COULD NOT PLAY` in red. Sound was lost overnight.
- `app loaded` in the middle of the night. Safari reloaded the page, which also means sound was lost until the next tap.

## Phone sync setup (one time)

Everything stays on the iPad until this is done. It takes about 10 minutes, on the free Firebase plan.

1. Go to https://console.firebase.google.com, sign in with your Google account, and **Create a project** (any name, like "scattermap"). You can turn Google Analytics off.
2. **Build > Authentication > Get started > Sign-in method:** turn on **Anonymous** and save.
3. **Build > Firestore Database > Create database.** Pick a location near you and **production mode**.
4. In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules` from this repo, and **Publish**.
5. **Project settings** (gear icon) > **Your apps** > the web icon `</>`. Give it a nickname, skip Hosting, and register it. Copy the `firebaseConfig` block it shows into `js/firebase-config.js` in place of `null` (or send it to Claude to do).
6. **Authentication > Settings > Authorized domains:** add `meyerspod.github.io`.

Then pair:

1. On the iPad: settings > **General** > **Start new sync** (only this very first time), then **Pair a phone**. A 6-letter code appears for 15 minutes.
2. On your phone, open `https://meyerspod.github.io/ScatterMap/` and Add to Home Screen. Phone-sized screens open in grown-up mode on their own. Open it from the new icon and type the code there (the icon keeps its own storage, separate from Safari).

The phone opens straight to the grown-up screens and never plays sounds or alarms. Settings changes go both ways within a few seconds. Stars add up correctly even if both devices change them at the same moment. To unpair a lost phone, remove it under General on the iPad.

What is stored in Firebase: his name, routines, rewards, schedule, events, countdowns, sleep and alarm settings, voice, weather place, the Google Calendar link, stars, today's checkmarks, the grown-up code, the recovery code, and the iPad's last 40 log lines. Nothing else, and only paired devices can read it.

### Adding the app again (a new icon, a reset, or a new iPad or phone)

Removing ScatterMap from a Home Screen most likely erases that copy's saved data, including its sync connection. Everything is also kept in Firebase, so nothing is lost **as long as one device stays connected, or you have the recovery code** (below). Do one device at a time, and finish it before starting the other.

For extra safety first, on your phone go to **General**, **Backup**, and copy the text into a note.

- **Phone:** remove the icon, add it again from Safari, open it from the new icon, and type a code from the iPad (**General**, **Pair a phone**).
- **iPad:**
  1. End Guided Access (triple-click the Home button and enter its passcode).
  2. Remove the ScatterMap icon, open the app in Safari, Share > **Add to Home Screen**, and open it from the new icon.
  3. Open the grown-up settings (tap the top-left corner 5 times). Until it rejoins, the code is **1234**.
  4. On your phone, go to **General** and tap **Pair a device**. On the iPad, go to **General** and type that code under **Join with a code**. His routines, rewards, stars, events and settings come back within a few seconds, and the grown-up code goes back to yours.
  5. Do **not** press **Start new sync** on the iPad: that starts a separate, new sync from the iPad's blank settings, and your phone stays on the old one.

Afterwards, the phone's **General** tab lists the old copy too, oldest first. Remove the older one of the two (check the "added" date and time).

### Recovery code

Make one once, on your phone: **General**, **Make a recovery code**, then **Copy**, and save it somewhere safe (a note or a password manager). If the iPad and your phone ever both lose their connection, type it on either one (the iPad's **Join with a code** box, or the phone's connect screen) and everything comes back. Then pair the other device the usual way. The code does not expire. **Make a new code** replaces it, and the old one stops working. Anyone with the code can see and change ScatterMap, so keep it private.

The recovery code needs the Firebase rules from version 0.9.6 or later. If you set up Firebase before that, update them once: in the [Firebase console](https://console.firebase.google.com), open the project, go to **Firestore Database**, then the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules), and **Publish**. Until then, making a code says the rules need updating.

### Testing sync locally

```bash
cd tools && npm install
npm run emulators          # local Firebase, in one terminal
npm run test:rules         # security rule checks, in another
```

Then open `http://127.0.0.1:8000/?emulator` (iPad) and `http://127.0.0.1:8000/?emulator&phone` (phone) with the app served from the repo root.

## Google Calendar

ScatterMap shows everything on **his own Google calendar**. To put something on his iPad, add his Gmail address as a guest on the event, from your own calendar like any other invite. Changes you make to the event show up on his iPad too.

- Every event gets a countdown card on his Countdowns page: "3 sleeps" for days ahead, and a live "2:14:05 left" on the day of a timed event, which drops off an hour after it starts. A repeating event (weekly soccer) only shows the next one, and so do separate events with the same name.
- Put **#nocountdown** in an event's title to leave it off the Countdowns page. To turn countdowns off for all of them, untick **Countdown for every event** on the phone (Events tab, Countdowns); then only Google events with **#countdown** in the title or notes get one, and events added in ScatterMap get one only if you tap the event and switch its Countdown on. Tags are removed from the name he sees.
- Events never play a sound or get a spoken reminder, whether they come from Google or were added in ScatterMap.
- Invitations show whether or not anyone answers them. If one is declined on his account, it disappears.
- ScatterMap checks for changes every 15 minutes (or tap Check now on the phone's Events tab).

How it works: a small script runs inside his Google account and hands his upcoming events to ScatterMap through a private link. The link is stored in your ScatterMap household (Firebase), not in this repo.

**His Google account.** Google only allows Gmail accounts for kids under 13 as supervised (Family Link) accounts, and it is not certain the script below is allowed to run on one. The simpler route is a regular account that you own, named for him, used only for his calendar. In that account's Google Calendar settings, under **Event settings, Add invitations to my calendar**, pick **Only if the sender is known**, then add your family's email addresses to his Google Contacts (contacts.google.com, signed in as him). Invitations from his contacts land on his calendar without anyone accepting them. Invitations from anyone else wait in his Gmail inbox and never reach his iPad unless someone accepts them. **From everyone** also works, but then any invitation sent to his address, spam included, shows up on his iPad.

Setup, once, on your Mac (use a private window or a separate browser profile signed in as **his** account, so the script runs as him):

1. **Make the script.** Go to [script.google.com](https://script.google.com), click **New project**, and name it "ScatterMap calendar". Delete what is in the editor and paste in everything from [tools/google-calendar.gs](tools/google-calendar.gs) (open it on GitHub and click the copy button). Click the save icon.
2. **Deploy it.** Click **Deploy**, then **New deployment**. Click the gear next to "Select type" and pick **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy**.
3. **Allow it.** Google asks you to authorize. Pick his account. You will see "Google hasn't verified this app": that is normal for a script you wrote yourself. Click **Advanced**, then **Go to ScatterMap calendar**, then **Allow**. Google's wording says it can manage calendars because that is how it describes calendar access; this script only reads.
4. **Get his key.** Back in the editor, pick **showScatterMapLink** in the function menu at the top and click **Run**. The log at the bottom shows his private key and how many events it found.
5. **Build the link.** Click **Deploy**, then **Manage deployments**, and copy the **Web app** URL. It ends in `/exec`. Add `?key=` and the key to the end, so it looks like `https://script.google.com/macros/s/AKfy.../exec?key=1a2b3c...`. Do not use a link that ends in `/dev`: that is the script's test link, and it only works in a browser signed in as him.
6. **Paste it into ScatterMap.** In ScatterMap on your phone: Events tab, Google Calendar, paste the link. It should say "Checked ...: N upcoming events" within a few seconds. The iPad picks up the link through sync. (Copying on the Mac and pasting on the iPhone works if both use the same Apple Account with Handoff on.)

If it says Google would not open the link, open the same link in Safari. Text that starts with `{"events"` means the link works. A Google sign-in page or "Sorry, unable to open the file at this time" means it is the wrong link (see step 5) or **Who has access** is not set to **Anyone** (Deploy, Manage deployments, the pencil).

If the link ever gets out, run **makeNewScatterMapKey** in the script and paste the new link into ScatterMap; the old one stops working. If you change the script later, use **Deploy, Manage deployments**, the pencil, Version: **New version**, so the link keeps working with the new code.

## Weather

Set it up on the phone (or in the iPad's grown-up settings): **Weather** tab, type your town or ZIP code, tap **Search**, and pick the right one. Or tap **Use this phone's location** while you are at home. The place syncs to the iPad. The location is rounded to about a kilometer before it is saved.

The forecast comes from [Open-Meteo](https://open-meteo.com/), which is free for personal use and needs no account or key. Each device checks every 30 minutes and keeps the last forecast for when the Wi-Fi drops.

**How the clothing tips work.** They look at the coldest it will feel (wind chill included) between his wake-up time and 7 PM, so a cold morning counts even if the afternoon is warm.

| When | He is told |
|---|---|
| Feels below 68°F | Hoodie |
| Below 65°F | Long pants (otherwise shorts) |
| Below 60°F | Long sleeves and a jacket |
| Below 50°F | Warm coat and warm hat |
| Below 40°F | Winter coat and gloves |
| Below 25°F | Scarf too |
| 30% chance of rain or more | Rain jacket (or "coat with a hood" when it is coat weather) |
| 50% chance, or a tenth of an inch | Rain boots |
| Any snow falling, or ¾ inch on the ground | Snow boots; snow pants from half an inch of new snow or 2 inches on the ground |
| UV index 3 or more | Sunscreen; sun hat at 6 |
| Feels 80°F or more | Water bottle |

He also gets a short warning for thunder, icy rain, very cold (under 10°F), very hot (90°F and up), strong wind (gusts of 30 mph), and days that swing 18°F or more ("wear layers you can take off"). The phone's Weather tab lists the same rules and shows what his iPad will say for each of the next 7 days. Temperatures can be shown in Celsius instead (the rules stay the same).

Weather data by [Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Locking it down (after testing)

Once everything works, use Apple Configurator 2 on the Mac to supervise the iPad and turn on Single App Mode, so it boots straight into ScatterMap. Supervising **erases the iPad**, so this comes last.
