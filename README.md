# Mouse & Aim

An aim-trainer-style web app that helps you move from a mouse to a (Keychron) trackball. Instead of shooting
range drills, the exercises are built from everyday office and web tasks.

No build step, no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Hosting on GitHub Pages

`.github/workflows/pages.yml` syntax-checks the scripts on every pull request and deploys the site when `main` changes.
One-time setup: in the repository go to Settings, Pages, and set Source to **GitHub Actions**.
The site is then served at `https://<owner>.github.io/Mouse-and-Aim/`.

## Drills

| Drill | Real-world task | Trains |
| --- | --- | --- |
| Web Buttons | Buttons, checkboxes, close icons, links | Point & click (Fitts throughput) |
| Tiny Links | Small links and checkboxes | Settling and click stability (click drift) |
| Click Types | Left, double and right click | Button mapping and chording |
| File Drag | Moving files into folders | Holding a button while rolling |
| Text Select | Selecting an exact phrase | Drag precision |
| Inbox Scroll | Finding a message in a long list | Scroll control and overshoot |
| Window Chase | Sliders, scrubbing, moving elements | Smooth tracking |
| Menu Steer | Dropdowns and slider tracks | Steering |
| Aim Flick | Multi-monitor jumps, games | Speed and aim (optional cursor capture) |

Each drill has 5 difficulty levels.

## How it works

- **Device toggle** (Mouse / Trackpad / Trackball) tags every run. Do the Day 1 baseline on your baseline device
  (mouse by default), then train on the device you are learning.
- **Compare devices** (Progress page): every other device is shown against the baseline you pick, per drill, using your
  latest 5 runs per level and only levels both devices have been played at. The baseline and the device you are
  learning are set in Settings.
- **10-day plan** with checkpoint days that repeat the same levels for a fair comparison.
- **After every run**: metrics (throughput, accuracy, click drift, overshoots...), coaching, and a
  *Tune your device* panel with suggestions based on that run (pointer speed, acceleration, button mapping,
  scroll speed) and handling tips for the drill, worded for the device you used (e.g. tap-to-click and three-finger drag
  for a trackpad, ClickLock and button remapping for a trackball).
- **Settings app link** (trackball runs): a browser page can't change device settings itself, so the panel links to a configuration
  page. The default is `https://launcher.keychron.com/`; it is editable (Settings, or in the panel) because support
  for specific trackball models there is not guaranteed.
- Data stays in your browser (`localStorage`); export/import as JSON in Settings.

## Layout

```
index.html        shell
css/style.css
js/util.js        helpers, persistent store, audio
js/engine.js      canvas arena, input, briefing/countdown/result flow
js/drills.js      the nine drills + coaching text
js/advice.js      per-run tuning advice and handling tips
js/content.js     10-day plan and Learn page content
js/views.js       pages
js/app.js         router
```
