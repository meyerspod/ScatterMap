# Buddy

A routine, reward and sleep screen for one kid, built to run full-screen on an old iPad (6th gen, iPadOS 17).
It is a plain web page with no build step and no server. All data stays on the iPad in the browser's storage.

## What it does

- **Routines:** Morning, After school and Bedtime, each with picture cards. The right one shows up on its own at the right time. Tap a card when the task is done.
- **Stars and rewards:** each task earns stars. Rewards show progress. Cashing one in needs the grown-up code.
- **Visual timer:** tasks with a timer (like "Brush teeth, 2 min") get a shrinking circle.
- **Voice:** the iPad's built-in voice announces routines, cheers when tasks are done, and reminds him 15 minutes before a routine ends.
- **Night mode:** at lights out the screen goes dark with a dim moon and a warm glow, and sleep sounds fade in. A tap shows "Still sleepy time" for a few seconds.
- **Wake-up:** at wake time the screen turns green ("You can get up now"), sleep sounds fade out, and an alarm plays that gets louder over a minute.
- **School days and weekends:** each routine can be set to every day, school days or no-school days, and school days and no-school days each get their own wake-up and lights-out times. Lights out follows the next day, so Friday night uses the weekend time. Add breaks (winter break, summer) and flip any single day for snow days or sick days.
- **Events and countdowns:** today's events show along the bottom of the screen ("Soccer 4:00 PM") with a spoken reminder beforehand. Countdowns show "5 sleeps until My birthday", on the day screen and when he taps the screen at night. Events can happen once, every week or every year.
- **Grown-up settings:** hold the top-left corner of the screen for 3 seconds, then enter the code (starts as **1234**, change it under General).

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `css/app.css` | Look and layout |
| `js/app.js` | Everything the app does |
| `js/sound.js` | Sleep sounds, alarm and chimes (generated in code, no audio files) |
| `js/icons.js` | The picture icons |
| `sw.js` | Keeps a copy on the iPad so it opens without Wi-Fi |

To try it on a computer: run `python3 -m http.server` in this folder and open http://localhost:8000.

## iPad setup

1. **Open the app in Safari** at its web address, then Share > **Add to Home Screen**. Open it from the new Buddy icon so it runs full-screen.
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

**2. Dimming works while the iPad is locked to Buddy (5 minutes).** This is the one I am least sure of.
- Turn on Settings > Accessibility > **Guided Access** and set a passcode.
- Make a temporary Shortcuts automation for 3 minutes from now: Set Brightness to 5%.
- Open Buddy, triple-click the Home button, press Start.
- Wait. If the screen dims, Shortcuts automations work under Guided Access.

**3. Overnight.** Set the real lights-out and wake times, tap the screen in the evening, and leave it plugged in. In the morning open Settings > Test & log and look for:
- `alarm playing` at wake time. Good.
- `ALARM COULD NOT PLAY` in red. Sound was lost overnight.
- `app loaded` in the middle of the night. Safari reloaded the page, which also means sound was lost until the next tap.

## Locking it down (after testing)

Once everything works, use Apple Configurator 2 on the Mac to supervise the iPad and turn on Single App Mode, so it boots straight into Buddy. Supervising **erases the iPad**, so this comes last.
