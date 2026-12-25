<p align="center"><img src="public/logo.png" alt="AppleDHD logo: a smiling apple cut in half" width="150"></p>

<h1 align="center">AppleDHD</h1>
<p align="center"><b>One thing at a time.</b><br>
A hand-drawn planner made with ADHD in mind. Free, no account needed, and what you write stays yours.</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Windows: C# and WinUI 3" src="https://img.shields.io/badge/Windows-C%23%20%C2%B7%20WinUI%203-5360AD">
  <img alt="Android: Kotlin and Compose" src="https://img.shields.io/badge/Android-Kotlin%20%C2%B7%20Compose-4B7A42?logo=android&logoColor=white">
  <img alt="Licence: all rights reserved" src="https://img.shields.io/badge/licence-all%20rights%20reserved-C8432F">
</p>

<p align="center">
<a href="https://appledhd.vercel.app"><b>Open the app</b></a> ·
<a href="https://github.com/tonni19/AppleDHD/releases/latest">Download</a> ·
<a href="#features">Features</a> ·
<a href="#your-data">Your data</a> ·
<a href="CHANGELOG.md">What is new</a>
</p>

<p align="center"><img src="docs/hero.webp" alt="AppleDHD on a computer, a tablet and a phone"></p>

---

## Table of contents

- [Overview](#overview)
- [Where it runs](#where-it-runs)
- [Features](#features)
- [Screenshots](#screenshots)
- [Why it works this way](#why-it-works-this-way)
- [Your data](#your-data)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Credits](#credits)
- [Licence](#licence)

---

## Overview

Most planners open on everything you have not done. AppleDHD opens on **one thing you could do now**, with its first small step and a button to start. The rest of the day waits underneath. Things that slipped past are offered back, not held against you.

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

---

## Where it runs

Each system gets its own layout, and Windows and Android get an app of their own instead of a website in a frame.

| | State | How |
|---|---|---|
| **Web** | Live, for phones, tablets and computers | [appledhd.vercel.app](https://appledhd.vercel.app) |
| **Windows 10 and 11** | A native app, 64-bit | [Download](https://github.com/tonni19/AppleDHD/releases/latest) `AppleDHD-Setup-<version>.exe`. Code in [`apps/windows`](apps/windows) |
| **Android 7 and newer** | A native app for phones and tablets. New, and so far only tested on simulated devices | [Download](https://github.com/tonni19/AppleDHD/releases/latest) `AppleDHD-<version>.apk`. Code in [`apps/android`](apps/android) |
| **iPhone and iPad** | The web app in a native shell for now, unsigned | [`ios`](ios), built by [`codemagic.yaml`](codemagic.yaml) |

The Windows installer is not signed yet, so Windows may say it does not know the publisher. *More info*, then *Run anyway*, continues. On Android, the phone asks once whether your browser may install apps. New versions are then found by the app itself.

Reminders work in the installed apps, not in a browser.

---

## Features

| | |
|---|---|
| **Typing a task** | `gym friday 5-6pm` or `essay due friday, takes 3 hours` becomes a task with its day, time and length filled in. You see what was understood before you add it. |
| **Calendar** | A month to look around in, a week with every task by its full name, and a day by the hour. Drag things to move them, or pull them longer. Trips and other things that last several days run across as one bar. |
| **Planning** | Work with a deadline is spread over free time in your day, within a daily limit you set. It only suggests. |
| **Small steps** | Any task can be broken up, and the next step is what the app shows. |
| **Some day** | A place for things without a date, so they are not in the way and not lost. |
| **Closing the day** | See what you did, then move, keep or drop what is left. |
| **Goals** | Count hours towards something you are chipping away at, with a timer. |
| **Budget** | What is left today, this week or this month, and a keypad for quick sums. |
| **Cycle** | Log periods and see when the next one is likely. |
| **Notepad** | Checklists, and boards of sticky notes. |
| **A gentle streak** | A day off now and then does not end it. |
| **Your devices** | Sign in with Google, and your phone, tablet and computer share one planner. Optional. |
| **Three looks** | Peach, matcha and blueberry. A quiet background, and one strong colour for what to press next. |

Do not need one of these? Turn it off in settings. It leaves the menu, and nothing in it is deleted.

The Windows and Android apps add reminders with buttons, a copy of your planner for each of the last ten days you used it, and new versions that are found by themselves.

---

## Screenshots

**A week to read, with the day beside it**

![A week to read, with the day beside it](docs/week.webp)

**The same screen in peach, matcha and blueberry**

![The same screen in peach, matcha and blueberry](docs/looks.webp)

**Budget and notepad**

<table>
<tr>
<td width="50%"><img src="docs/budget.webp" alt="The budget page, with what is left this week and a keypad"></td>
<td width="50%"><img src="docs/notes.webp" alt="The notepad, with a list of notes beside an open checklist"></td>
</tr>
</table>

**The Windows app**

![The native Windows app, with the month and the day side by side](docs/windows.webp)

**The Android app**

![Four screens of the native Android app: today, calendar, budget and a checklist](docs/android.webp)

---

## Why it works this way

| What the app does | What it is based on |
|---|---|
| Shows time as a shape, not only as a number | Several studies found that adults with ADHD have [more trouble judging time](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9962130/). Others did not, and there are still few of them (Mette, 2023, a review) |
| Starts with a small step that can be finished now | People with ADHD [choose a small reward now over a larger one later](https://pubmed.ncbi.nlm.nih.gov/29806533/) more often than others do (Marx and others, 2021, a meta-analysis) |
| Breaks work up and gives it a place in the day | [Learning to plan and manage time in a therapy group](https://pubmed.ncbi.nlm.nih.gov/20231319/) reduced inattention in adults with ADHD more than supportive therapy did (Solanto and others, 2010, a controlled trial) |
| Suggests and never fills your day by itself, keeps the screen calm, and lets you hide what you do not use | A design choice: too much at once is its own problem |

These studies support the ideas, not this app. AppleDHD itself has not been tested in a study. It is a planner, not medical advice or treatment.

---

## Your data

- **It stays with you.** The planner is kept on your device. You do not need an account, no server of ours stores your planner, and there are no ads and no tracking.
- **On several devices, if you want.** Sign in with Google and your devices share one planner. It is kept in your own Google Drive, in a folder only AppleDHD can open, and you can delete it from Settings. The [privacy page](https://appledhd.vercel.app/privacy/) says exactly what is kept where. **Still opening up:** for now Google lets only invited test accounts sign in, in the Windows and Android apps. Everything else works without it.
- **What goes online.** The website loads itself, and after that it also works offline. The Windows and Android apps ask GitHub whether there is a newer version, and send nothing about you. You can switch that off.
- **Backups are up to you.** On the web, clearing your browser's data clears the planner too. Settings has *back up to a file* and *restore from a backup*. The same file works in every version.
- **On Android,** the phone's own backup may keep a copy of app data in your Google account, if you have that turned on.
- **The suggestions are plain rules** that run on your device. No AI is involved.

Cycle dates are estimates from what you log, and should not be used as birth control.

---

## Architecture

The rules of the planner are written once, in TypeScript, with no screen code in them. The native apps have the same rules in their own language, and have to give the same answer in 1,243 shared cases.

```mermaid
flowchart LR
  rules["The rules<br>src/lib, TypeScript"] --> web["Website<br>React"]
  rules --> cases["1,243 shared cases<br>apps/spec"]
  cases -->|checked against| win["Windows core<br>C#"]
  cases -->|checked against| droid["Android core<br>Kotlin"]
  win --> winapp["Windows app<br>WinUI 3"]
  droid --> droidapp["Android app<br>Compose"]
  web <--> file[("Backup file")]
  winapp <--> file
  droidapp <--> file
```

---

## Tech stack

| Layer | Technology |
|---|---|
| **Website** | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| **Sharing between devices** | Google sign-in and the app's own folder in the person's Google Drive. The website has four small routes for the sign-in, and no database |
| **Offline** | A service worker, and the browser's own storage |
| **Windows** | C#, .NET 10, WinUI 3, compiled ahead of time to native code, with its own installer |
| **Android** | Kotlin, Jetpack Compose, from Android 7 |
| **iPhone and iPad** | Capacitor 8 around the website, for now |
| **Drawings** | Drawn by hand by Tonni. A small brush in Python paints the icons to match |
| **Tests** | Node's test runner, JUnit and Robolectric, and the shared cases |
| **Hosting** | Vercel |

---

## Getting started

### Website

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Tests the rules: repeats, deadlines, planning, money, cycle, and reading typed tasks |
| `npm run typecheck` and `npm run lint` | Checks the code |
| `npm run build` | Builds the static site into `out` |
| `npm run vectors` | Writes the shared cases for the native apps |

### Windows app

You need the .NET 10 SDK, the C++ build tools of Visual Studio, and Python.

```bash
python apps/windows/pack.py        # the installer, in apps/windows/out
```

### Android app

You need Android Studio, or a JDK 17 and the Android SDK.

```bash
cd apps/android
./gradlew :app:installDebug        # installs beside the real app, with a planner of its own
```

### Sharing between devices

It is switched off in a copy built without a registration at Google. With one, `python tools/google-app.py` puts the downloaded files where the builds look for them, and the website takes `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from its environment. For tests, `apps/spec/google.py` is a small pretend Google that runs on your own computer.

On a computer, press `?` in the app to see the keyboard shortcuts.

---

## Project structure

```
src/
  lib/            the rules, with no screen code. Start here
  components/     the screens and everything on them
  app/            the page itself, and globals.css with every colour by name
apps/
  spec/           the shared cases, and the script that writes them
  windows/        Core (rules), AppleDHD (the app), Checks (the cases), Setup (the installer)
  android/        core (rules and cases), app (the app and its tests)
android/, ios/    the website in a native shell
design/           the art and icons the apps are made from
tools/stickers/   the brush that paints the small icons
tests/            tests of the rules
docs/             the pictures on this page
```

---

## Testing

| What | How |
|---|---|
| The rules | 76 tests with `npm test` |
| The native cores | 1,243 shared cases each: `dotnet run --project apps/windows/Checks`, and `./gradlew :core:vectors` in `apps/android` |
| The Android app | `./gradlew :app:testDebugUnitTest` uses the app the way a person would, checks that everything that can be pressed has a name and room for a finger, and takes pictures at phone and tablet sizes |

---

## Roadmap

- [x] A layout of its own for phones, tablets and computers
- [x] A native Windows app
- [x] A native Android app
- [x] First downloads for Windows and Android
- [x] One planner on several devices
- [ ] A native app for iPhone and iPad
- [ ] Calendar files (`.ics`), in and out
- [ ] A widget for the home screen

Found something wrong, or have an idea? [Open an issue](https://github.com/tonni19/AppleDHD/issues).

---

## Credits

Made and drawn by [Tonni](https://github.com/tonni19). The apple, the café and the section drawings are Tonni's own. The streak flame, the coins and the small icons were made to match them.

Fonts and libraries by others are listed in [THIRD-PARTY.md](THIRD-PARTY.md).

---

## Licence

Copyright (c) 2026 Sadia Noman Tonni. **All rights reserved.**

You may use AppleDHD for free and read its code to learn from it. You may not copy, change, publish or sell the code, the name, the drawings or the design without written permission. The [full licence](LICENSE) says exactly what is allowed and how to ask.
