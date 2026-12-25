# Anime Aux

Mobile-first PWA built for road trips and car aux sessions — **583+ popular anime OPs, EDs, and OSTs** from the 2000s, 2010s, and 2020s, zero build step, zero API keys.

**Live:** https://adamben04.github.io/anime-quiz/

## Modes

1. **Bracket** — Clean power-of-two single-elimination tournaments (**`32 · 64 · 128 · 256 · 512`**, no play-ins). Live 500×500 album art and clip previews warm automatically for the current matchup and preload the next pair. Supports O(1) multi-step undo and persists across closing the app.
2. **Quiz** — 30-second preview clip + 20-second SVG countdown ring (aqua → amber → coral). Four choices pulled from **distinct anime**, with prominent anime labels under every title, no-repeat shuffle-bag cycling, adaptive streak/score tracking, and automatic refresh/skip if a clip fails.
3. **Aux Party** — Blind rapid-fire buzzer mode for the whole car: mystery track wave with reactive glow, `REVEAL` / `NEXT →`, and a persistent 2–6 player scoreboard (tap player names to rename).
4. **Songs** — Auto-seeded full catalog (**`00s`: 134 · `10s`: 274 · `20s`: 175** plus starter classics) with search, sort, ready/missing filters, one-tap sync, and a collapsed `Import / Export / Clear` drawer for CSV, TXT, JSON, or Apple Music playlists.

## Highlights

- **Shared Era Filter (`ALL · 00S · 10S · 20S`)** — One-tap cycling pill in Bracket, Quiz, and Aux headers.
- **Deezer JSONP + iTunes Fallback** — Primary 30s MP3 previews + 500×500 artwork via Deezer JSONP (CORS-safe, iPhone Safari compatible) with automatic quota-limit backoff (`code: 4` retry), lazy refresh for expiring `hdnea=` URLs, and iTunes (`US` → `JP`) fallback.
- **Car & Lock-Screen Controls (`MediaSession API`)** — Steering-wheel play/pause/next across all modes; hides track title/artist during blind Quiz and Aux rounds until reveal.
- **Road-Trip Polish** — Smooth audio fade-out on pause/vote/skip, subtle haptics where supported, `100dvh` locked viewport with fixed bottom pill navigation, safe-area support, and offline app-shell caching.
- **Fast & Persistent** — Everything persists in a single versioned `localStorage` envelope (`anime-music-arena.v3`, flushed immediately on `visibilitychange` / `pagehide`). `songById` uses a `WeakMap`-cached `Map` index (O(1)), and bracket undo stores ~40-byte match deltas instead of full 512-song snapshots.

## Run Locally

The app uses ES modules, so serve it over HTTP:

```bash
python -m http.server 8000
# or: npx serve .
```

Then open http://localhost:8000.

## Tests

Pure logic (bracket engine, quiz engine, parsers, matcher, catalog integrity) runs under Node with zero dependencies:

```bash
npm test
```

## Import Formats

Open **`Songs` → `Import / Export / Clear`** to paste lines, import a `.csv`/`.txt`/`.json` file (such as an Exportify Spotify CSV), or pull an Apple Music playlist URL:

```text
Gurenge - LiSA | Demon Slayer
Unravel - TK from Ling tosite sigure | Tokyo Ghoul
"Silhouette",KANA-BOON,Naruto
```

## Architecture

Zero dependencies, no bundler — vanilla ES modules served as-is:

```text
index.html            4-screen shell + SVG timer ring + fixed bottom nav
styles.css            dark obsidian glass UI (Space Grotesk / Plus Jakarta Sans)
js/main.js            state, refs, era filter, tab nav, auto-seed, bootstrap
js/store.js           versioned localStorage persistence + O(1) song index cache
js/bracket.js         pure power-of-two tournament engine + delta undo
js/bracket-ui.js      bracket controller (live art warming + next-match preload)
js/quiz.js            pure quiz logic (timer, points, distinct-anime choices)
js/quiz-ui.js         quiz controller (SVG countdown ring + dead-clip auto-skip)
js/aux-ui.js          Aux Party buzzer + editable 2–6 player scoreboard
js/library-ui.js      library, Discover Packs, throttled sync, import/export
js/catalog.js         583-song curated catalog (00s / 10s / 20s)
js/songs.js           song model, starter pack, parsers, dedupe, CSV
js/api.js             Deezer JSONP + iTunes fallback + quota-safe resolve pool
js/matcher.js         candidate scoring & version penalties
js/ui.js              toasts, two-step confirms, MediaSession, haptics, fade-out
js/util.js            unicode-aware normalize, fuzzy match, shuffle, weighted pick
service-worker.js     network-first HTML + precached app shell
cloudflare-worker.js  optional hardened Apple Music import proxy
test/                 node:test suites for all pure modules
```

## Deploy

- **GitHub Pages (active):** Automatically deploys on push to `main` via `.github/workflows/deploy-github-pages.yml`.
- **Cloudflare Pages (optional/manual):** `.github/workflows/deploy-cloudflare-pages.yml` runs on manual `workflow_dispatch` only when Cloudflare secrets are configured.

When updating precached JS/CSS assets, bump `CACHE_VERSION` in `service-worker.js` and the `?v=` query parameters in `index.html`.
