# Anime Music Arena

Mobile-first PWA with two endless game modes built around *your* anime
opening/ending library:

1. **Bracket** — every song enters a single-elimination tournament (dynamic
   byes / play-ins for any count). Vote 1v1, undo mistakes, crown a champion,
   run it back. Progress survives reloads.
2. **Quiz ("Sudden Attack")** — a 30-second preview clip plays and the clock
   runs: name the song in **4-choice** or **type-the-title** mode before
   20 seconds. Faster answers score more, hints cost points, missed songs
   come back more often (adaptive deck), and your score/streaks persist.

## Features

- **Your library, auto-clipped.** Import an Apple Music playlist URL, paste
  `Title - Artist | Anime` lines, CSV, or drop a `.txt`/`.csv`/`.json` file.
  Previews are matched via the free iTunes Search API with confidence
  scoring — karaoke/live/remix versions are rejected, never silently mapped.
  Album artwork, per-song wins, and quiz history are stored per song.
- **Library management.** Search, filter (all / clip ready / no clip), sort
  (title, artist, wins, quiz record, newest), play or re-match any clip,
  delete songs, export JSON/CSV, clear all. Bulk resolve runs 4-at-a-time
  with a progress bar, cancel button, and incremental saves.
- **Starter pack.** First run seeds 30 essential OPs and maps their clips in
  the background — no account, no API key.
- **Persistent everything.** Songs, bracket state, champions history, quiz
  score/best streak, and settings live in one versioned localStorage
  envelope (`anime-music-arena.v3`, auto-migrated from v2).
- **PWA.** Installable (PNG icons incl. maskable + apple-touch), offline
  app-shell service worker, safe-area aware, reduced-motion support.
- **Accessible.** Semantic landmarks, real buttons (no button-in-button),
  labelled inputs, live-region status announcements, visible focus rings,
  full keyboard play (below), pinch-zoom left alone.

## Run it locally

The app uses ES modules, so serve it over HTTP (opening `index.html` as a
`file://` URL will be blocked by the browser):

```bash
python -m http.server 8000
# or: npx serve .
```

Then open <http://localhost:8000>.

## Keyboard shortcuts

| Key | Context | Action |
|---|---|---|
| `←` / `→` | Bracket | Vote left / right |
| `U` | Bracket | Undo vote |
| `Space` | Quiz | Play / pause |
| `1`–`4` | Quiz | Pick choice answer |
| `H` | Quiz | Use hint |
| `S` | Quiz | Skip & reveal |

## Import formats

```text
Gurenge - LiSA | Demon Slayer
Unravel - TK from Ling tosite sigure | Tokyo Ghoul
"Silhouette",KANA-BOON,Naruto            <- CSV also accepted
1. Kick Back - Kenshi Yonezu             <- numbered pastes cleaned up
```

Apple playlist URLs (`https://music.apple.com/.../playlist/...`) are tried
in order: your Cloudflare Worker (if configured in LIBRARY → Advanced),
direct fetch, then a reader mirror. Whichever strategy returns the most
songs wins; page-scraping formats change over time, so manual paste is
always the reliable fallback.

## Optional: Cloudflare Worker for reliable Apple imports

`cloudflare-worker.js` is a hardened import proxy: it only ever fetches
`music.apple.com` playlist pages constructed from a validated
country + playlist id (no open-proxy/SSRF surface).

```bash
npx wrangler deploy -c wrangler.toml   # or paste the file in the CF dashboard
```

(Paste-in-dashboard works without a `wrangler.toml`.) Then in the app's
LIBRARY tab, expand *Advanced* and paste your worker URL — imports will go
through it first: `GET /?country=us&id=pl.u-xxxx` → `{ songs: [...] }`.

## Deploy (free, no credit card)

The repo ships GitHub Actions workflows for both free tiers; the site is
plain static files (zero build).

- **GitHub Pages:** Settings → Pages → Source: *GitHub Actions*, then push
  to `main`. URL: `https://<username>.github.io/<repo>/`
- **Cloudflare Pages:** create a project named `anime-music-arena`, add
  `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` repo secrets, push to
  `main`. URL: `https://anime-music-arena.pages.dev`
  (`.assetsignore` keeps tests/docs/source out of the deployed site.)

## Architecture

Zero dependencies, no bundler — ES modules served as-is:

```
index.html          semantic shell (3 screens, live regions)
styles.css          the one manga design system (Bebas Neue / Montserrat)
js/main.js          entry: state, nav, keyboard, bootstrap
js/store.js         versioned persistence + v2 migration
js/bracket.js       pure tournament engine (ids only, serializable, undo)
js/bracket-ui.js    bracket screen controller
js/quiz.js          pure quiz logic (timer, points, choices, fuzzy guesses)
js/quiz-ui.js       quiz screen controller (token-guarded state machine)
js/library-ui.js    import / resolve / search / export controller
js/api.js           iTunes search+matching, Apple importers, resolve pool
js/matcher.js       candidate scoring (threshold + version penalties)
js/songs.js         song model, parsers, dedupe, CSV
js/util.js          unicode-aware normalize, fuzzy match, weighted pick
js/ui.js            splash flash, toasts, two-step confirms
service-worker.js   precache + offline shell (bump CACHE_VERSION on change)
cloudflare-worker.js  optional Apple-import proxy (allowlisted)
test/               node:test suites for all pure modules
```

Pure logic (engines, parsers, matcher) has no DOM access, so it runs under
Node:

```bash
npm test
```

## Quick QA checklist

1. First load: starter pack appears, clips resolve in the background
   (LIBRARY shows progress; "CLIP ✓" chips replace "NO CLIP").
2. Bracket: vote with taps and `←`/`→`, undo with `U`, reload mid-tournament
   — the bracket resumes where it left off.
3. Quiz: PLAY starts the clock; answer by tap/`1-4` or typing; pause freezes
   the timer fairly; SKIP reveals; score/streak HUD updates and persists.
4. Import: paste lines (watch the added-count), drop a `.txt`, import an
   Apple playlist URL; export JSON → clear → re-import the JSON file.
5. Offline: load once, enable airplane mode, reload — the shell still opens.
6. Mobile + desktop: no sideways scroll, 44px+ tap targets, iOS inputs
   don't zoom (16px), reduced-motion respected.
