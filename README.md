# Anime Music Arena

Mobile-first web app with two continuous modes:

1. **Endless Bracket**: all songs are included, with dynamic byes/play-ins for any song count.
2. **Endless Quiz**: clip plays, timer starts, then either **I know this one** or **Skip and reveal**.

## Features

- No fixed song count (fully data-driven).
- Starts with an empty library (no hardcoded default songs).
- Apple playlist metadata import from URL (browser-only attempt with graceful fallback).
- Free preview resolver via iTunes Search API (`previewUrl`).
- Local persistence in browser storage.
- Mobile-first UI with bottom tab navigation.
- PWA manifest + service worker for install/offline shell.

## Local run

You can open `index.html` directly, but for best mobile/PWA behavior use any static server.

## Song import

### Apple URL import

In **Songs** tab:

1. Paste Apple playlist URL (`https://music.apple.com/.../playlist/...`)
2. Click **Import from Apple URL**

If browser import is blocked/unreliable, use manual lines.

### Manual line format

```text
Gurenge - LiSA | Demon Slayer
unravel - TK from Ling tosite sigure | Tokyo Ghoul
```

- `| Anime` is optional.
- Missing artist defaults to `Unknown Artist`.

### Clip mapping

Use **Resolve previews** to map songs to free iTunes preview clips.

## Deployment (no credit card)

This repo includes GitHub Actions workflows for free deploy paths.

### GitHub Pages

1. Push this project to GitHub.
2. In repo settings, set **Pages source** to **GitHub Actions**.
3. Push to `main` to trigger `.github/workflows/deploy-github-pages.yml`.

Site URL:

`https://<your-username>.github.io/<repo-name>/`

### Cloudflare Pages

1. Create a free Cloudflare Pages project named `anime-music-arena`.
2. Add repo secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. Push to `main` to trigger `.github/workflows/deploy-cloudflare-pages.yml`.

Site URL:

`https://anime-music-arena.pages.dev`

## Quick QA checklist

1. Add songs from Apple URL or manual lines.
2. Run **Resolve previews**, confirm playable count increases.
3. Bracket mode progresses 1v1 to champion, then auto-restarts.
4. Quiz mode continuously loops with timer/reveal flow.
5. Test on desktop + iPhone Safari + Android Chrome.

## Optional: Cloudflare Worker (proxy for reliable Apple playlist import)

A minimal Cloudflare Worker is included at `cloudflare-worker.js`. Deploy it to your Cloudflare account and call it like this from the app:

https://<your-worker-subdomain>.workers.dev/?url=https%3A%2F%2Fmusic.apple.com%2F...%2Fplaylist%2F...

The worker returns JSON: { "songs": [{ "title": "Gurenge", "artist": "LiSA" }, ...] } and sets CORS headers so the browser can fetch it.

Recommended flow: deploy the Worker, then in the app paste the worker URL (the app will attempt direct Apple fetch first, then fall back to the worker when CORS blocks).
