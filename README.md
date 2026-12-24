<p align="center"><img src="public/logo.png" alt="appledhd logo: a smiling apple cut in half" width="150"></p>

<h1 align="center">appledhd</h1>
<p align="center"><b>One thing at a time.</b><br>
A hand-drawn planner made with ADHD in mind. Free, no account, and what you write stays on your device.</p>

<p align="center">
<a href="https://appledhd.vercel.app">Open the app</a> ·
<a href="#what-it-does">What it does</a> ·
<a href="#your-data">Your data</a> ·
<a href="#where-it-runs">Where it runs</a> ·
<a href="#working-on-it">Working on it</a>
</p>

<p align="center"><img src="docs/hero.webp" alt="appledhd on a computer, a tablet and a phone"></p>

Most planners open on everything you have not done. appledhd opens on **one thing you could do now**, with its first small step and a button to start. The rest of the day waits underneath. Things that slipped past are offered back, not held against you.

## What it does

<table>
<tr>
<td width="33%"><img src="docs/phone.webp" alt="The home screen, with one task to do now"></td>
<td width="33%"><img src="docs/focus.webp" alt="The focus screen, with a ring showing the time left"></td>
<td width="33%"><img src="docs/plan.webp" alt="A suggested plan for an essay, spread over three days"></td>
</tr>
<tr>
<td valign="top"><b>Now.</b> One task that fits the time before your next plan. Not feeling it? Ask for another, or put it off without a fuss.</td>
<td valign="top"><b>Focus.</b> The time left is a ring that shrinks, so you can see it without doing sums. Stopping early keeps the time you put in.</td>
<td valign="top"><b>Plan.</b> Say what is due and how long it takes. The app suggests free times and says why. Nothing goes on your calendar until you agree.</td>
</tr>
</table>

- **Add tasks in your own words.** `gym friday 5-6pm` or `essay due friday, takes 3 hours` becomes a task with its day, time and length filled in.
- **Calendar.** A month, or a week by the hour. Drag things to move them, or pull them longer.
- **Goals.** Count hours towards something you are chipping away at, with a timer.
- **Budget.** What is left today, this week or this month, and a keypad for quick sums.
- **Cycle.** Log periods and see when the next one is likely.
- **Notepad.** Checklists, and boards of sticky notes.
- **A gentle streak.** A day off now and then does not end it.

Do not need one of these? Turn it off in settings. It leaves the menu, and nothing in it is deleted.

![A week by the hour, with the day beside it](docs/week.webp)

### Three looks

Peach, matcha and blueberry. In each one the background stays quiet and a single strong colour marks what to press next.

![The same screen in peach, matcha and blueberry](docs/looks.webp)

## Your data

- **It stays with you.** There is no account, no server that stores your planner, no ads and no tracking. The app only goes online to load itself, and once opened it also works offline.
- **So backups are up to you.** Clearing your browser's data clears the planner too. Settings has *back up to a file* and *restore from a backup*, and that file is also how you move to another device.
- **On Android,** the phone's own backup may keep a copy of app data in your Google account, if you have that turned on.
- **The suggestions are plain rules** that run on your device. No AI is involved.

appledhd is a planner, not medical advice. Cycle dates are estimates from what you log, and should not be used as birth control.

## Where it runs

| | State | How |
|---|---|---|
| **Web** | Current. Its own layout for phones, tablets and computers | [appledhd.vercel.app](https://appledhd.vercel.app) |
| **Windows** | Works, but still has the previous design | A native app, in [`apps/windows`](apps/windows) |
| **Android** | The web app in a native shell | [`android`](android), with Capacitor |
| **iPhone and iPad** | The web app in a native shell, unsigned | [`ios`](ios), built by [`codemagic.yaml`](codemagic.yaml) |

Next come fully native apps for Android, iPhone and iPad. Reminders work in the installed apps, not in a browser.

On a computer, press `?` in the app to see the keyboard shortcuts.

## Working on it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Tests the planner's rules: repeats, deadlines, planning, money, cycle, and reading typed tasks |
| `npm run typecheck` and `npm run lint` | Checks the code |
| `npm run build` | Builds the static site into `out` |
| `npm run android` or `npm run ios` | Builds, then opens the project in Android Studio or Xcode |
| `npm run vectors` | Writes the shared cases that keep the native apps to the same rules |

| Folder | What is in it |
|---|---|
| `src/lib` | The rules, with no screen code. Start here |
| `src/components` | The screens and everything on them |
| `src/app/globals.css` | Every colour, by name, for each look |
| `apps/spec` | Cases written by the web app that the native apps must also pass |
| `apps/windows` | The Windows app (C#, WinUI 3) |
| `tools/stickers` | The brush that paints the small icons to match the drawings |

Built with Next.js, React and TypeScript.

## Credits

Made and drawn by [Tonni](https://github.com/tonni19). The apple, the café and the section drawings are Tonni's own. The streak flame, the coins and the small icons were made to match them.

There is no licence yet, so please ask before reusing the code or the drawings.
