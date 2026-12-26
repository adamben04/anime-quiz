// Network layer: iTunes search/matching, Apple playlist import,
// concurrent preview resolution. Browser-only (fetch), but the pure
// extractors are exported for tests.

import { pickBestPreview, previewQueries } from "./matcher.js";
import { coreTitle, createSong, dedupeSongs, songKey } from "./songs.js";
import { DEEZER_INDEX } from "./deezer-index.js";
import { delay } from "./util.js";

export const APPLE_FETCH_TIMEOUT_MS = 12000;
export const ITUNES_FETCH_TIMEOUT_MS = 9000;

const SAFE_SUFFIXES = [".itunes.apple.com", ".mzstatic.com", ".dzcdn.net"];
const SAFE_EXACT = new Set([
  "audio-ssl.itunes.apple.com.akadns.net",
  "audio.itunes.apple.com",
]);

export function isSafeMediaUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return SAFE_EXACT.has(host) || SAFE_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

export async function fetchTextWithTimeout(url, timeoutMs, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener?.("abort", onAbort, { once: true });
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", onAbort);
  }
}

export function isPreviewExpired(url, nowSec = Math.floor(Date.now() / 1000)) {
  if (!url) return false;
  const m = String(url).match(/hdnea=exp=(\d+)/i);
  if (!m) return false;
  // Refresh 90s before actual expiry so playback never cuts out mid-round.
  return Number(m[1]) <= nowSec + 90;
}

function loadJsonp(url, timeoutMs = ITUNES_FETCH_TIMEOUT_MS, callbackParam = "callback") {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const cbName = `__amaJsonp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const script = document.createElement("script");
    let done = false;

    const cleanup = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      script.remove();
      try { delete window[cbName]; } catch { window[cbName] = undefined; }
    };

    const timer = setTimeout(() => { cleanup(); resolve(null); }, timeoutMs);

    window[cbName] = (data) => { cleanup(); resolve(data); };
    script.onerror = () => { cleanup(); resolve(null); };
    const sep = url.includes("?") ? "&" : "?";
    script.src = `${url}${sep}${callbackParam}=${cbName}`;
    document.head.appendChild(script);
  });
}

async function searchDeezer(query, limit = 10, attempt = 0) {
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}&output=jsonp`;
  const data = await loadJsonp(url, ITUNES_FETCH_TIMEOUT_MS);
  if (data?.error?.code === 4 && attempt < 2) {
    // Deezer rate limit (50 req / 5s): back off and retry cleanly instead of failing.
    await delay(1800 * (attempt + 1));
    return searchDeezer(query, limit, attempt + 1);
  }
  if (!data || !Array.isArray(data.data)) return [];
  // Map Deezer track shape to matcher's {trackName, artistName, collectionName, previewUrl, artworkUrl100, trackId, deezerId}
  return data.data.map((t) => ({
    trackName: t.title || "",
    artistName: t.artist?.name || "",
    collectionName: t.album?.title || "",
    previewUrl: t.preview || "",
    artworkUrl100: t.album?.cover_big || t.album?.cover_medium || "",
    trackId: t.id != null ? `dz:${t.id}` : "",
    deezerId: t.id != null ? String(t.id) : "",
  }));
}

const inFlightRefreshes = new Map();

export async function refreshPreviewUrl(song) {
  if (!song) return false;
  const key = song.id || `${song.title}::${song.artist}`;
  if (inFlightRefreshes.has(key)) return inFlightRefreshes.get(key);
  const promise = (async () => {
    const dzId = song.deezerId || (String(song.trackId || "").startsWith("dz:") ? String(song.trackId).slice(3) : "");
    let transient = false;
    if (dzId) {
      const data = await loadJsonp(`https://api.deezer.com/track/${encodeURIComponent(dzId)}?output=jsonp`, ITUNES_FETCH_TIMEOUT_MS);
      if (data === null || data?.error?.code === 4) transient = true;
      if (data?.preview && isSafeMediaUrl(data.preview)) {
        const idxEntry = DEEZER_INDEX[songKey(song)];
        const isPinned = Boolean(idxEntry && String(idxEntry[0]) === String(dzId));
        if (isPinned) {
          song.previewUrl = data.preview;
          if (data.album?.cover_big) song.artworkUrl = data.album.cover_big;
          return true;
        }
        const candidate = {
          trackName: data.title || "",
          artistName: data.artist?.name || "",
          collectionName: data.album?.title || "",
          previewUrl: data.preview,
          artworkUrl100: data.album?.cover_big || data.album?.cover_medium || "",
          trackId: `dz:${dzId}`,
          deezerId: String(dzId),
        };
        const verified = pickBestPreview(song, [candidate], isSafeMediaUrl);
        if (verified) {
          song.previewUrl = data.preview;
          if (data.album?.cover_big) song.artworkUrl = data.album.cover_big;
          return true;
        }
      }
    }
    const match = await findItunesMatch(song, { skipFastPath: true });
    if (match && applyMatch(song, match)) return true;
    if (transient || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      markNegCached(song, NEG_CACHE_TRANSIENT_TTL_MS);
    } else {
      markNegCached(song);
    }
    return false;
  })().finally(() => { inFlightRefreshes.delete(key); });
  inFlightRefreshes.set(key, promise);
  return promise;
}

function searchItunesJsonp(query, limit, country, timeoutMs = ITUNES_FETCH_TIMEOUT_MS) {
  const url =
    `https://itunes.apple.com/search?term=${encodeURIComponent(query)}` +
    `&entity=song&limit=${limit}&country=${country}`;
  return loadJsonp(url, timeoutMs).then((data) => (Array.isArray(data?.results) ? data.results : []));
}

export function upscaleArtwork(url) {
  return String(url || "").replace(/\/\d+x\d+bb\.jpg$/, "/600x600bb.jpg");
}

async function searchItunesInCountry(query, limit, country) {
  // In browsers, iTunes Search API does not send CORS headers for fetch() on
  // static origins — go straight to JSONP to avoid a wasted round-trip & error.
  if (typeof document !== "undefined") {
    return searchItunesJsonp(query, limit, country);
  }
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=${limit}&country=${country}`;
  const text = await fetchTextWithTimeout(url, ITUNES_FETCH_TIMEOUT_MS);
  if (text) {
    try {
      const data = JSON.parse(text);
      if (Array.isArray(data.results)) return data.results;
    } catch { /* fall through to JSONP */ }
  }
  return searchItunesJsonp(query, limit, country);
}

async function searchItunes(query, limit = 10) {
  const lang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
  const primary = (lang.split("-")[1] || "US").toUpperCase();
  const results = await searchItunesInCountry(query, limit, primary);
  if (results.length > 0 || primary === "JP") return results;
  return searchItunesInCountry(query, limit, "JP");
}

// Find a confident preview for one song. Uses direct /track/:id (~60ms) when a
// permanent deezerId is already indexed, then Deezer JSONP search, then iTunes.
export async function findItunesMatch(song, { skipFastPath = false } = {}) {
  // 0) Fast path: direct Deezer track lookup when permanent deezerId is known.
  // Always validate the returned title/artist with pickBestPreview so a wrong
  // index ID can never silently play the wrong clip.
  const dzId = song?.deezerId || (String(song?.trackId || "").startsWith("dz:") ? String(song.trackId).slice(3) : "");
  if (!skipFastPath && typeof document !== "undefined" && dzId) {
    const data = await loadJsonp(`https://api.deezer.com/track/${encodeURIComponent(dzId)}?output=jsonp`, ITUNES_FETCH_TIMEOUT_MS);
    if (data?.preview && isSafeMediaUrl(data.preview)) {
      const idxEntry = DEEZER_INDEX[songKey(song)];
      const isPinned = Boolean(idxEntry && String(idxEntry[0]) === String(dzId));
      if (isPinned) {
        return {
          previewUrl: data.preview,
          artworkUrl: data.album?.cover_big || song.artworkUrl || "",
          trackId: `dz:${dzId}`,
          deezerId: String(dzId),
          artistName: data.artist?.name || "",
          trackName: data.title || "",
          score: 100,
        };
      }
      const candidate = {
        trackName: data.title || "",
        artistName: data.artist?.name || "",
        collectionName: data.album?.title || "",
        previewUrl: data.preview,
        artworkUrl100: data.album?.cover_big || data.album?.cover_medium || "",
        trackId: `dz:${dzId}`,
        deezerId: String(dzId),
      };
      const best = pickBestPreview(song, [candidate], isSafeMediaUrl);
      if (best) {
        return {
          previewUrl: best.result.previewUrl,
          artworkUrl: best.result.artworkUrl100 || song.artworkUrl || "",
          trackId: `dz:${dzId}`,
          deezerId: String(dzId),
          artistName: best.result.artistName || "",
          trackName: best.result.trackName || "",
          score: best.score,
        };
      }
    }
  }

  const queries = previewQueries(song);

  // 1) Deezer JSONP (browser only — Node tests don't have document).
  // Race the top 2 queries in parallel so the first confident hit wins without serial waits.
  if (typeof document !== "undefined" && queries.length) {
    const raceBatch = queries.slice(0, 2);
    const raceResults = await Promise.all(raceBatch.map(async (query) => {
      const results = await searchDeezer(query, 10);
      return pickBestPreview(song, results, isSafeMediaUrl);
    }));
    const winner = raceResults.find(Boolean);
    if (winner) {
      return {
        previewUrl: winner.result.previewUrl,
        artworkUrl: winner.result.artworkUrl100 || "",
        trackId: winner.result.trackId || "",
        deezerId: winner.result.deezerId || "",
        artistName: winner.result.artistName || "",
        trackName: winner.result.trackName || "",
        score: winner.score,
      };
    }
    for (const query of queries.slice(2)) {
      const results = await searchDeezer(query, 10);
      const best = pickBestPreview(song, results, isSafeMediaUrl);
      if (best) {
        return {
          previewUrl: best.result.previewUrl,
          artworkUrl: best.result.artworkUrl100 || "",
          trackId: best.result.trackId || "",
          deezerId: best.result.deezerId || "",
          artistName: best.result.artistName || "",
          trackName: best.result.trackName || "",
          score: best.score,
        };
      }
      await delay(60);
    }
  }

  // 2) iTunes Search API fallback (US -> JP)
  const lang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
  const primary = (lang.split("-")[1] || "US").toUpperCase();
  const countries = primary === "JP" ? ["JP"] : [primary, "JP"];

  for (const country of countries) {
    for (const query of queries) {
      const results = await searchItunesInCountry(query, 10, country);
      const best = pickBestPreview(song, results, isSafeMediaUrl);
      if (best) {
        return {
          previewUrl: best.result.previewUrl,
          artworkUrl: upscaleArtwork(best.result.artworkUrl100 || best.result.artworkUrl),
          trackId: best.result.trackId != null ? String(best.result.trackId) : "",
          deezerId: "",
          artistName: best.result.artistName || "",
          trackName: best.result.trackName || "",
          score: best.score,
        };
      }
      await delay(80);
    }
  }
  return null;
}

// Apply a match to a song in place. Canonical names are only used
// to backfill an "Unknown Artist" - user-entered names are never overwritten.
export function applyMatch(song, match) {
  if (!match) return false;
  song.previewUrl = match.previewUrl;
  song.artworkUrl = match.artworkUrl || song.artworkUrl || "";
  song.trackId = match.trackId || song.trackId || "";
  if (match.deezerId) song.deezerId = match.deezerId;
  song.matchScore = match.score;
  if (song.artist === "Unknown Artist" && match.artistName) {
    song.artist = String(match.artistName).trim();
  }
  return true;
}

// Negative cache with separate TTLs: 24h for genuine not-found, 15m for transient/offline.
const NEG_CACHE_KEY = "anime-music-arena.v4.negcache";
const NEG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NEG_CACHE_TRANSIENT_TTL_MS = 15 * 60 * 1000;
let negCacheMem = null;

function loadNegCache() {
  if (negCacheMem) return negCacheMem;
  try {
    negCacheMem = JSON.parse(localStorage.getItem(NEG_CACHE_KEY) || "{}") || {};
  } catch {
    negCacheMem = {};
  }
  return negCacheMem;
}

function isNegCached(song) {
  if (typeof localStorage === "undefined") return false;
  const cache = loadNegCache();
  const entry = cache[songKey(song)];
  if (!entry) return false;
  const exp = typeof entry === "number" ? entry + NEG_CACHE_TTL_MS : entry.exp;
  if (!exp || Date.now() > exp) {
    delete cache[songKey(song)];
    return false;
  }
  return true;
}

function markNegCached(song, ttlMs = NEG_CACHE_TTL_MS) {
  if (typeof localStorage === "undefined") return;
  const cache = loadNegCache();
  cache[songKey(song)] = { exp: Date.now() + ttlMs };
  try { localStorage.setItem(NEG_CACHE_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
}

// Resolve previews for all unresolved (or expired) songs with a quota-safe worker pool.
// Skips songs that failed within the last 24h (negative cache). Respects AbortSignal.
export async function resolvePreviews(songs, { concurrency = 2, signal, onProgress, onEach } = {}) {
  const queue = songs.filter((s) =>
    (!isSafeMediaUrl(s.previewUrl) || isPreviewExpired(s.previewUrl)) && !isNegCached(s)
  );
  let cursor = 0;
  let resolved = 0;
  const total = queue.length;

  async function worker() {
    while (!signal?.aborted) {
      const idx = cursor;
      cursor += 1;
      if (idx >= total) return;
      const song = queue[idx];
      const match = await findItunesMatch(song);
      if (match && applyMatch(song, match)) {
        resolved += 1;
        onEach?.(song);
      } else {
        markNegCached(song);
      }
      onProgress?.(Math.min(cursor, total), total, resolved);
      await delay(240);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, total)) }, worker));
  return { resolved, total, aborted: Boolean(signal?.aborted) };
}

// ---- Apple playlist import ---------------------------------------------

export function normalizeApplePlaylistUrl(value) {
  const maybe = String(value || "").trim();
  if (!maybe) return null;
  const withScheme = /^https?:\/\//i.test(maybe) ? maybe : `https://${maybe}`;
  try {
    const url = new URL(withScheme);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "music.apple.com") return null;
    if (!url.pathname.includes("/playlist/")) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

export function cleanExtractedText(value) {
  if (!value) return "";
  return String(value)
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\\//g, "/")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function collectSongsFromJson(node, pushSong, depth = 0) {
  if (!node || typeof node !== "object" || depth > 8) return;
  if (Array.isArray(node)) {
    for (const item of node) collectSongsFromJson(item, pushSong, depth + 1);
    return;
  }
  if (typeof node.trackName === "string" && typeof node.artistName === "string") {
    pushSong(node.trackName, node.artistName);
  } else if (typeof node.name === "string" && node.byArtist && typeof node.byArtist.name === "string") {
    pushSong(node.name, node.byArtist.name);
  }
  for (const value of Object.values(node)) collectSongsFromJson(value, pushSong, depth + 1);
}

export function extractSongsFromAppleMirrorMarkdown(text) {
  const songs = [];
  const lines = String(text || "").split(/\r?\n/);
  const songRe = /^\[([^\]]+)\]\(https:\/\/music\.apple\.com\/[^)]+\/song\/[^)]+\)/i;
  const artistRe = /^\[([^\]]+)\]\(https:\/\/music\.apple\.com\/[^)]+\/artist\/[^)]+\)/i;
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].trim().match(songRe);
    if (!m) continue;
    const artists = [];
    for (let j = i + 1; j < Math.min(i + 10, lines.length); j += 1) {
      const am = lines[j].trim().match(artistRe);
      if (am) artists.push(am[1]);
    }
    if (artists.length) songs.push({ title: m[1], artist: [...new Set(artists)].join(", ") });
  }
  return songs;
}

// Extract raw {title, artist} pairs from an Apple playlist page (or its
// markdown mirror). Single-strategy: JSON-LD first, then the track regex,
// then mirror markdown - never unioned (unioning paired titles with the
// next track's artist and leaked "related" tracks into the library).
export function extractSongsFromApplePage(text) {
  const raw = String(text || "");
  const collected = [];
  const pushSong = (title, artist) => {
    const t = cleanExtractedText(title);
    const a = cleanExtractedText(artist);
    if (!t || !a || t.length > 160 || a.length > 120) return;
    collected.push({ title: t, artist: a });
  };

  const jsonLd = [...raw.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of jsonLd) {
    try { collectSongsFromJson(JSON.parse(match[1]), pushSong); } catch { /* malformed */ }
  }
  if (collected.length === 0) {
    for (const match of raw.matchAll(/"trackName"\s*:\s*"([^"]+)"[\s\S]{0,180}?"artistName"\s*:\s*"([^"]+)"/g)) {
      pushSong(match[1], match[2]);
    }
  }
  if (collected.length === 0) {
    for (const s of extractSongsFromAppleMirrorMarkdown(raw)) pushSong(s.title, s.artist);
  }
  return dedupeSongs(collected.map((s) => createSong(s)));
}

// Try, in order: configured Cloudflare worker, direct fetch, jina mirror.
// Returns { songs, source } - songs may be empty (caller decides fallback).
export async function importApplePlaylist(rawUrl, { workerUrl = "", signal } = {}) {
  const playlistUrl = normalizeApplePlaylistUrl(rawUrl);
  if (!playlistUrl) return { songs: [], source: null, invalid: true };

  const tries = [];
  const workerBase = String(workerUrl || "").trim().replace(/\/$/, "");
  if (workerBase) {
    const u = new URL(playlistUrl);
    const parts = u.pathname.split("/").filter(Boolean); // [country, "playlist", id]
    const country = parts[0] || "us";
    const id = parts[2] || "";
    tries.push({
      label: "your Cloudflare worker",
      run: async () => {
        const text = await fetchTextWithTimeout(`${workerBase}/?country=${encodeURIComponent(country)}&id=${encodeURIComponent(id)}`, APPLE_FETCH_TIMEOUT_MS, signal);
        if (!text) return [];
        try {
          const data = JSON.parse(text);
          const list = Array.isArray(data.songs) ? data.songs : [];
          return dedupeSongs(list.map((s) => createSong({ title: s.title, artist: s.artist, anime: s.anime || "" })));
        } catch { return []; }
      },
    });
  }
  tries.push({
    label: "direct Apple fetch",
    run: async () => {
      const text = await fetchTextWithTimeout(playlistUrl, APPLE_FETCH_TIMEOUT_MS, signal);
      return text ? extractSongsFromApplePage(text) : [];
    },
  });
  tries.push({
    label: "reader mirror",
    run: async () => {
      const mirror = `https://r.jina.ai/${playlistUrl}`;
      const text = await fetchTextWithTimeout(mirror, APPLE_FETCH_TIMEOUT_MS, signal);
      return text ? extractSongsFromApplePage(text) : [];
    },
  });

  let best = [];
  let bestSource = null;
  for (const t of tries) {
    if (signal?.aborted) break;
    const songs = await t.run();
    if (songs.length > best.length) { best = songs; bestSource = t.label; }
    if (best.length >= 2) break;
  }
  return { songs: best, source: bestSource };
}

// Re-exported for controllers that only need the core title helper.
export { coreTitle };
