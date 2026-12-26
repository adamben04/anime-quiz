// Bump CACHE_VERSION whenever precached assets change. The app shell is
// versioned here only (no ?v= query strings to drift out of sync).
const CACHE_VERSION = "v77";
const STATIC_CACHE = `anime-music-arena-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `anime-music-arena-runtime-${CACHE_VERSION}`;
const NAV_CACHE = `anime-music-arena-nav-${CACHE_VERSION}`;
// Persistent audio cache survives app shell version bumps so Road Trip Packs stay offline.
const AUDIO_CACHE = "ama-audio-v1";
const AUDIO_CACHE_MAX = 200;

const APP_SHELL = [
  "./",
  "./index.html",
  "./shows.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./js/main.js",
  "./js/util.js",
  "./js/perf.js",
  "./js/pool.js",
  "./js/audio-engine.js",
  "./js/songs.js",
  "./js/catalog.js",
  "./js/deezer-index.js",
  "./js/matcher.js",
  "./js/bracket.js",
  "./js/quiz.js",
  "./js/store.js",
  "./js/api.js",
  "./js/ui.js",
  "./js/bracket-ui.js",
  "./js/quiz-ui.js",
  "./js/rank-ui.js",
  "./js/aux-ui.js",
  "./js/library-ui.js",
  "./js/shows-ui.js",
  "./js/games-hub.js",
  "./js/data/shows-data.js",
  "./js/data/fighters.js",
  "./js/data/connections.js",
  "./js/games/powerscale.js",
  "./js/games/higher-lower.js",
  "./js/games/anidle.js",
  "./js/games/clue-quiz.js",
  "./js/games/impostor.js",
  "./js/games/connections.js",
  "./js/games/poster-quiz.js",
  "./js/games/akinator.js",
  "./js/games/hangman.js",
  "./js/games/audio-steps.js",
  "./icons/icon-192.svg",
  "./icons/icon-512.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    const results = await Promise.allSettled(
      APP_SHELL.map(async (url) => {
        const resp = await fetch(url, { cache: "reload" });
        if (!resp.ok) throw new Error(`Precache ${resp.status}: ${url}`);
        await cache.put(url, resp);
        return url;
      })
    );
    const failed = results.filter((r) => r.status === "rejected");
    const criticalFailed = failed.some((r) => /\/(?:$|index\.html|app-[^/]+\.(?:js|css))/.test(String(r.reason)));
    if (criticalFailed) throw new Error("Critical app shell precache failed");
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => ![STATIC_CACHE, RUNTIME_CACHE, NAV_CACHE, AUDIO_CACHE].includes(k)).map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(handleNavigate(request));
    return;
  }

  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  const isPoster = url.hostname === "s4.anilist.co" || url.hostname === "media.kitsu.app";
  const isAudio = url.hostname.endsWith(".dzcdn.net") || url.hostname.endsWith(".itunes.apple.com");
  if (isAudio) {
    event.respondWith(cacheFirstAudio(request));
    return;
  }
  if (url.origin === self.location.origin || isFont || isPoster) {
    event.respondWith(staleWhileRevalidate(event, request, (isFont || isPoster) ? RUNTIME_CACHE : STATIC_CACHE));
  }
});

// Cache-first for preview MP3/AAC using origin+pathname so expired ?hdnea=
// query strings still hit the offline cache.
async function cacheFirstAudio(request) {
  const url = new URL(request.url);
  const stableKey = `${url.origin}${url.pathname}`;
  const cache = await caches.open(AUDIO_CACHE);
  const cached = await cache.match(stableKey);
  if (cached) return cached;
  try {
    const resp = await fetch(request);
    if (resp && resp.ok && !request.headers.get("range")) {
      cache.put(stableKey, resp.clone()).then(async () => {
        const keys = await cache.keys();
        if (keys.length > AUDIO_CACHE_MAX) {
          await Promise.all(keys.slice(0, keys.length - AUDIO_CACHE_MAX).map((k) => cache.delete(k)));
        }
      }).catch(() => {});
    }
    return resp;
  } catch {
    return new Response("Offline audio", { status: 503, statusText: "Offline" });
  }
}

async function handleNavigate(request) {
  const network = fetch(request).then(async (response) => {
    if (response.ok) {
      const cache = await caches.open(NAV_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1800));
  try {
    return await Promise.race([network, timeout]);
  } catch {
    const reqUrl = new URL(request.url);
    const isRootNav = reqUrl.pathname === "/" || reqUrl.pathname.endsWith("/anime-quiz/") || reqUrl.pathname.endsWith("/index.html");
    const cached = (await caches.match(request, { ignoreSearch: true })) ||
      (isRootNav ? await caches.match("./index.html", { ignoreSearch: true }) : null);
    if (cached) return cached;
    try {
      return await network;
    } catch {
      return new Response(
        "<!doctype html><html><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Offline</title><body style='font-family:system-ui;background:#09090c;color:#f8fafc;padding:24px'><h1>Offline</h1><p>Reconnect and refresh to continue.</p></body></html>",
        { headers: { "Content-Type": "text/html; charset=UTF-8" } }
      );
    }
  }
}

async function staleWhileRevalidate(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const networkFetch = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkFetch);
    return cached;
  }
  const fresh = await networkFetch;
  if (fresh) return fresh;
  return new Response("Offline and not cached", { status: 503, statusText: "Offline" });
}
