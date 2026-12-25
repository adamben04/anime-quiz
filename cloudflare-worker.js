// Anime Music Arena — Apple playlist import proxy (Cloudflare Worker).
//
// Security model: this is NOT an open proxy. It only ever fetches
// music.apple.com playlist pages, constructed server-side from a
// validated country + playlist id (or a strictly validated legacy
// ?url= parameter). Deploy with: wrangler deploy (see README).
//
// Usage: GET https://<your-worker>.workers.dev/?country=us&id=pl.u-xxxx
//   -> { "songs": [{ "title": "...", "artist": "..." }, ...], "count": n }

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=300",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

function clean(value) {
  return String(value || "")
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\"/g, '"')
    .replace(/\\\//g, "/")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function collectFromJson(node, push, depth = 0) {
  if (!node || typeof node !== "object" || depth > 8) return;
  if (Array.isArray(node)) {
    for (const item of node) collectFromJson(item, push, depth + 1);
    return;
  }
  if (typeof node.trackName === "string" && typeof node.artistName === "string") {
    push(node.trackName, node.artistName);
  } else if (typeof node.name === "string" && node.byArtist && typeof node.byArtist.name === "string") {
    push(node.name, node.byArtist.name);
  }
  for (const value of Object.values(node)) collectFromJson(value, push, depth + 1);
}

function extractSongs(pageText) {
  const collected = [];
  const seen = new Set();
  const push = (title, artist) => {
    const t = clean(title);
    const a = clean(artist);
    if (!t || !a || t.length > 160 || a.length > 120) return;
    const key = `${t.toLowerCase()}::${a.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    collected.push({ title: t, artist: a });
  };

  const ldMatches = [...pageText.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of ldMatches) {
    try { collectFromJson(JSON.parse(m[1]), push); } catch { /* malformed JSON-LD */ }
  }
  if (collected.length === 0) {
    for (const m of pageText.matchAll(/"trackName"\s*:\s*"([^"]+)"[\s\S]{0,180}?"artistName"\s*:\s*"([^"]+)"/g)) {
      push(m[1], m[2]);
    }
  }
  return collected;
}

// Build the Apple URL from validated parts only.
function buildTarget(url) {
  const id = url.searchParams.get("id");
  const country = (url.searchParams.get("country") || "us").toLowerCase();
  if (id) {
    if (!/^[a-z]{2}$/.test(country)) return null;
    if (!/^[\w.\-]+$/.test(id) || id.length > 80) return null;
    return `https://music.apple.com/${country}/playlist/${id}`;
  }
  // Legacy ?url= form: host + path must be exactly an Apple playlist.
  const target = url.searchParams.get("url");
  if (!target) return null;
  try {
    const u = new URL(target);
    if (u.protocol !== "https:") return null;
    if (u.hostname.replace(/^www\./, "") !== "music.apple.com") return null;
    if (!u.pathname.includes("/playlist/")) return null;
    if (u.username || u.password) return null;
    return `${u.origin}${u.pathname}`;
  } catch {
    return null;
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);

    const target = buildTarget(url);
    if (!target) {
      return json({ error: "expected ?country=us&id=pl.xxxxx (or a music.apple.com playlist ?url=)" }, 400);
    }

    try {
      const resp = await fetch(target, {
        headers: { "User-Agent": "AnimeMusicArena/1.1" },
        redirect: "follow",
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return json({ error: "upstream fetch failed", songs: [] }, 502);
      const text = await resp.text();
      if (text.length > 2_000_000) return json({ error: "upstream response too large", songs: [] }, 502);
      const songs = extractSongs(text);
      return json({ songs, count: songs.length });
    } catch {
      return json({ error: "upstream fetch failed", songs: [] }, 502);
    }
  },
};
