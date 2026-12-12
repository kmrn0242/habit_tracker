# Habit Tracker

A small habit tracker that runs in the browser and on phones. Add, edit and delete habits, mark them done for today, see your streak, and see a weekly summary. Data is saved on your device (localStorage) and the app works offline.

## Run it

```
python3 -m http.server 8000
```

Open http://localhost:8000. Double-clicking `index.html` will not work, because the code uses ES modules.

## Test it

```
node --test
```

Needs Node 18 or newer. No packages to install.

## On a phone

Put the project on GitHub, then go to Settings, Pages and deploy from the main branch. Open the link on your phone.
Android: Chrome menu, "Install app". iPhone: Safari Share button, "Add to Home Screen".
Each phone keeps its own habits.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Look: colors, type, glass materials, dark mode |
| `src/logic.js` | Habit rules: validation, add/edit/delete, done, streaks, weekly summary |
| `src/storage.js` | Saving and loading in localStorage |
| `src/motion.js` | Springs, momentum projection, rubber-banding |
| `src/sheet.js` | The draggable bottom sheet used for add and edit |
| `src/app.js` | Connects everything to the page |
| `manifest.json`, `sw.js`, `icon-*.png` | Install on phone and offline support |
| `tests/` | Unit tests for logic, storage and motion |

## Rules the app follows

- A goal is a whole number plus seconds, minutes or hours, for example 20 minutes. Anything else is rejected, and so is more than 24 hours a day.
- A streak stays alive until the end of today, so yesterday's streak still shows if you have not marked today yet.
- The weekly summary is the last 7 days, not Monday to Sunday.
- Deleting a habit shows an Undo button instead of a confirmation question.

## Design notes

- Buttons react the moment you press, not when you let go.
- The sheet follows your finger, keeps your swipe speed, and can be grabbed again while moving.
- Switching tabs slides in from the side the tab is on.
- Respects dark mode, reduced motion, reduced transparency and higher contrast.

If you change any file, change `CACHE_VERSION` in `sw.js` so phones pick up the update.
