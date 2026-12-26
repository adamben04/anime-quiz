# Anime Aux

Mobile-first PWA built for road trips and car aux sessions — **583 popular anime OPs, EDs, and OSTs** (`608` merged with starter pack) across the 2000s, 2010s, and 2020s, zero build step, zero API keys.

**Live:**
- Music app: https://adamben04.github.io/anime-quiz/
- Shows arena: https://adamben04.github.io/anime-quiz/shows.html

## Modes

1. **Bracket** — Clean power-of-two single-elimination tournaments (**`32 · 64 · 128 · 256`**, no play-ins). Includes **`PEAK`** (default ON — ranks mainstream titans + Deezer popularity first), **`BLIND`** mode (hides title, anime, artist, art & lock-screen metadata), O(1) multi-step undo, two-step confirms on destructive changes, and automatic art warming + next-match preloading.
2. **Quiz** — 30-second preview clip + **15-second** SVG countdown ring. Four choices from **distinct anime**, anime names featured prominently, no-repeat shuffle-bag cycling, streak/score tracking, and capped auto-skip/refresh for dead clips.
3. **Rank (Blind 1–10)** — Get 10 random songs one at a time and lock each into slots 1–10 without knowing what's next, with one-tap copy to share.
4. **Aux Party** — Blind rapid-fire buzzer mode for the car: reactive soundwave, `REVEAL` / `NEXT →`, and a persistent 2–6 player scoreboard (tap names to rename, two-step score reset).
5. **Songs** — Auto-seeded library (**`00s`: 134 · `10s`: 274 · `20s`: 175** plus 30 starter classics) with search, sort, ready/missing filters, lazy-rendered Discover Packs, one-tap sync, and `Import / Export / Clear` (TXT, CSV, JSON, or Apple Music playlists).
6. **Shows Arena (`shows.html`)** — Standalone **64-show** poster bracket (`32 · 64`) and Blind 1–10 ranking with embedded official AniList/Kitsu posters.

## Highlights

- **Shared Era Filter (`ALL · 00S · 10S · 20S`)** — One-tap cycling pill in Bracket, Quiz, and Aux headers.
- **Light & Dark Mode** — Tiny `☀`/`☾` toggle in the Bracket header.
- **Deezer JSONP + iTunes Fallback** — Primary 30s previews & artwork via Deezer JSONP (CORS-safe; direct Deezer `fetch()` fails CORS from browser origins), validated through `pickBestPreview`, with rate-limit backoff, expiring-URL refresh, negative cache (`24h` not-found / `15m` transient), and iTunes (`navigator.language` region → `JP`) fallback.
- **Car & Lock-Screen Controls (`MediaSession API`)** — Directional steering-wheel play/pause/next controls; cleared on stop/tab switch; hides titles during blind rounds.
- **Persistent `v4` Partitioned Storage** — `anime-music-arena.v4.songs`, `.v4.bracket`, and `.v4.meta` (plus `seeded` flag so Clear stays cleared, legacy `v3` auto-migration & cleanup, corrupt-save backup without overwriting, and `eraseAllStorage()`).

## Run Locally & Test

```bash
python -m http.server 8000
npm test        # 40+ node:test unit & regression tests
npm run check   # syntax-checks all 18 JS files
```

## Architecture

Zero dependencies, no bundler — vanilla ES modules served as-is:

```text
index.html            5-screen shell + SVG timer ring + fixed bottom nav
shows.html            standalone 64-show poster bracket + Blind 1–10
styles.css            mobile-first obsidian/light UI + landscape rules
js/main.js            state, refs, era/PEAK/BLIND toggles, bootstrap
js/store.js           v4 partitioned localStorage + migration + O(1) songById
js/bracket.js         pure tournament engine + persistent delta/round undo
js/bracket-ui.js      bracket controller (live art warming + next-match preload)
js/quiz.js            pure quiz logic (15s timer, points, distinct-anime choices)
js/quiz-ui.js         quiz controller (SVG ring + capped dead-clip skip)
js/rank-ui.js         Blind 1–10 song ranking controller
js/aux-ui.js          Aux Party + editable 2–6 player scoreboard
js/library-ui.js      library, lazy Discover Packs, sync, import/export/clear
js/catalog.js         583-song curated catalog (00s / 10s / 20s)
js/deezer-index.js    477 verified Deezer track IDs, artwork & popularity ranks
js/songs.js           song model, era-tagged starter pack, parsers, dedupe, CSV
js/api.js             Deezer JSONP + iTunes fallback + validated fast path
js/matcher.js         candidate scoring & artist/version gates
js/ui.js              toasts, two-step confirms, MediaSession, haptics, fade-out
js/util.js            unicode normalize, fuzzy match, shuffle, weighted pick
service-worker.js     1.8s-race HTML + precached app shell (versioned via CACHE_VERSION)
cloudflare-worker.js  optional Apple Music import proxy
test/                 node:test suites (engines, matcher, catalog, parsers, P0 regressions)
```

## Privacy & Third-Party Services

This app runs entirely in your browser with no backend or analytics. It requests data from:
- **Deezer (`api.deezer.com` / `cdns-images.dzcdn.net`)** — track metadata, 30s audio previews, and cover art.
- **iTunes Search (`itunes.apple.com` / `*.mzstatic.com`)** — fallback previews and cover art.
- **Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`)** — display and UI fonts.
- **AniList / Kitsu (`s4.anilist.co` / `media.kitsu.app`)** — show posters in `shows.html`.
- **`r.jina.ai`** — only used if you explicitly click Import on an Apple Music playlist URL and direct fetch fails.

*Note:* Poster art and audio previews remain the property of their respective copyright holders and are used strictly for personal/non-commercial playback.

## Deploy

- **GitHub Pages (active):** `.github/workflows/deploy-github-pages.yml` runs `npm test` + `npm run check`, then deploys on push to `main`.
- **Cloudflare Pages (optional/manual):** `.github/workflows/deploy-cloudflare-pages.yml` runs on manual `workflow_dispatch`.

When updating precached assets, bump **`CACHE_VERSION`** in `service-worker.js` only (no `?v=` query strings in `index.html`).
