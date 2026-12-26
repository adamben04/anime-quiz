// Song model, parsing, dedupe, export. Pure (no DOM) except none.

import { makeId, normalizeText } from "./util.js";

export const DEFAULT_PLAYLIST_URL =
  "https://music.apple.com/us/playlist/anime/pl.u-EdAVkGeIDdvKmBm";

// Curated starter pack. previewUrl is only kept where it was already known
// good; everything else gets resolved via the iTunes matcher (which now
// refuses low-confidence matches instead of mapping a wrong clip).
export const STARTER_SONGS = [
  { title: "The Rumbling", artist: "SiM", anime: "Attack on Titan", era: "20s", previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/1f/9c/94/1f9c9488-e22b-37ee-0f87-11f8b8323c27/mzaf_4189924617030195397.plus.aac.p.m4a" },
  { title: "Unravel", artist: "TK from Ling tosite sigure", anime: "Tokyo Ghoul", era: "10s", previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/35/f4/2d/35f42dd9-abe9-161c-8eac-99dd348f99e6/mzaf_5386318182593403976.plus.aac.p.m4a" },
  { title: "Gurenge", artist: "LiSA", anime: "Demon Slayer", era: "10s" },
  { title: "Homura", artist: "LiSA", anime: "Demon Slayer: Mugen Train", era: "20s" },
  { title: "Zankyosanka", artist: "Aimer", anime: "Demon Slayer", era: "20s" },
  { title: "Silhouette", artist: "KANA-BOON", anime: "Naruto Shippuden", era: "10s" },
  { title: "Sign", artist: "FLOW", anime: "Naruto", era: "00s" },
  { title: "Haruka Kanata", artist: "ASIAN KUNG-FU GENERATION", anime: "Naruto", era: "00s" },
  { title: "Kaikai Kitan", artist: "Eve", anime: "Jujutsu Kaisen", era: "20s" },
  { title: "Kick Back", artist: "Kenshi Yonezu", anime: "Chainsaw Man", era: "20s" },
  { title: "Crossing Field", artist: "LiSA", anime: "Sword Art Online", era: "10s" },
  { title: "Ignite", artist: "Eir Aoi", anime: "Sword Art Online II", era: "10s" },
  { title: "Colors", artist: "FLOW", anime: "Code Geass", era: "00s" },
  { title: "Again", artist: "YUI", anime: "Fullmetal Alchemist: Brotherhood", era: "00s" },
  { title: "Ready Steady Go", artist: "L'Arc-en-Ciel", anime: "Fullmetal Alchemist", era: "00s" },
  { title: "Rewrite", artist: "ASIAN KUNG-FU GENERATION", anime: "Fullmetal Alchemist: Brotherhood", era: "00s" },
  { title: "Asterisk", artist: "ORANGE RANGE", anime: "Bleach", era: "00s" },
  { title: "Rolling Star", artist: "YUI", anime: "Bleach", era: "00s" },
  { title: "Shoujo S", artist: "SCANDAL", anime: "Bleach", era: "00s" },
  { title: "Harukaze", artist: "SCANDAL", anime: "Bleach", era: "10s" },
  { title: "A Cruel Angel's Thesis", artist: "Yoko Takahashi", anime: "Neon Genesis Evangelion", era: "00s" },
  { title: "Tank!", artist: "Seatbelts", anime: "Cowboy Bebop", era: "00s" },
  { title: "The Real Folk Blues", artist: "Seatbelts", anime: "Cowboy Bebop", era: "00s" },
  { title: "Inner Universe", artist: "Origa", anime: "Ghost in the Shell: Stand Alone Complex", era: "00s" },
  { title: "Brave Shine", artist: "Aimer", anime: "Fate/stay night: Unlimited Blade Works", era: "10s" },
  { title: "Sincerely", artist: "TRUE", anime: "Violet Evergarden", era: "10s" },
  { title: "Duvet", artist: "boa", anime: "Serial Experiments Lain", era: "00s" },
  { title: "We Are!", artist: "Hiroshi Kitadani", anime: "One Piece", era: "00s" },
  { title: "Butter-Fly", artist: "Koji Wada", anime: "Digimon Adventure", era: "00s" },
  { title: "My War", artist: "Shinsei Kamattechan", anime: "Attack on Titan", era: "20s" },
];

export function createSong(data = {}) {
  const num = (v) => {
    const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
    return Number.isFinite(n) ? n : 0;
  };
  const clip = (v, max) => String(v || "").trim().slice(0, max);
  return {
    id: data.id ? clip(data.id, 80) : makeId(),
    title: clip(data.title, 160),
    artist: clip(data.artist, 120) || "Unknown Artist",
    anime: clip(data.anime, 120),
    previewUrl: clip(data.previewUrl, 2048),
    artworkUrl: clip(data.artworkUrl, 2048),
    trackId: data.trackId != null && data.trackId !== "" ? clip(data.trackId, 80) : "",
    deezerId: data.deezerId != null && data.deezerId !== "" ? clip(data.deezerId, 80) : "",
    era: clip(data.era, 16),
    rank: num(data.rank),
    source: clip(data.source, 32),
    matchScore: (() => {
      const n = typeof data.matchScore === "string" && data.matchScore.trim() !== "" ? Number(data.matchScore) : data.matchScore;
      return Number.isFinite(n) ? n : null;
    })(),
    wins: num(data.wins),
    quizSeen: num(data.quizSeen),
    quizCorrect: num(data.quizCorrect),
    addedAt: Number.isFinite(data.addedAt) ? data.addedAt : Date.now(),
  };
}

// Title with "(feat. ...)", "[Remaster]", "- TV Size" style suffixes removed.
// Used for matching + dedupe + guess checking so variants collapse together.
export function coreTitle(title) {
  let t = String(title || "").trim();
  t = t.replace(/\s*[\(\[][^)\]]*\b(feat\.?|ft\.?|remaster\w*|tv size|short ver\.?|version)\b[^)\]]*[\)\]]/gi, "");
  t = t.replace(/\s+-\s+(TV Size|Short Version|.*Remaster.*|.*Version).*$/i, "");
  t = t.replace(/\s*\([^)]*\)\s*$/, (m) =>
    /\b(feat|remaster\w*|ver|version|tv)\b/i.test(m) ? "" : m);
  return t.trim() || String(title || "").trim();
}

function artistKey(artist) {
  const first = String(artist || "")
    .split(/\s+(?:feat\.?|ft\.?|&)\s+/i)[0]
    .split(",")[0];
  return normalizeText(first);
}

export function dedupeSongs(songs) {
  const map = new Map();
  const keyFor = (item) =>
    item.trackId
      ? `track:${item.trackId}`
      : `${normalizeText(coreTitle(item.title))}::${artistKey(item.artist)}`;
  for (const raw of songs || []) {
    const item = createSong(raw);
    if (!item.title) continue;
    // A trackId match wins over the text key (same recording, re-titled).
    let key = keyFor(item);
    if (!map.has(key) && item.trackId) {
      const textKey = `${normalizeText(coreTitle(item.title))}::${artistKey(item.artist)}`;
      if (map.has(textKey)) key = textKey;
    }
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }
    map.set(key, {
      ...existing,
      id: existing.id || item.id,
      anime: existing.anime || item.anime,
      previewUrl: existing.previewUrl || item.previewUrl,
      artworkUrl: existing.artworkUrl || item.artworkUrl,
      trackId: existing.trackId || item.trackId,
      deezerId: existing.deezerId || item.deezerId,
      era: existing.era || item.era,
      rank: Math.max(existing.rank || 0, item.rank || 0),
      source: existing.source || item.source,
      matchScore: Math.max(existing.matchScore ?? -1, item.matchScore ?? -1) >= 0
        ? Math.max(existing.matchScore ?? -1, item.matchScore ?? -1)
        : null,
      wins: Math.max(existing.wins, item.wins),
      quizSeen: Math.max(existing.quizSeen, item.quizSeen),
      quizCorrect: Math.max(existing.quizCorrect, item.quizCorrect),
      addedAt: Math.min(existing.addedAt, item.addedAt),
    });
  }
  const out = [...map.values()];
  const seen = new Set();
  for (const s of out) {
    if (!s.id || seen.has(s.id)) s.id = makeId();
    seen.add(s.id);
  }
  return out;
}

// "Gurenge - LiSA | Demon Slayer" (also — / – separators, TSV, "Title | Anime")
export function parseSongLine(line) {
  const raw = String(line || "")
    .trim()
    .replace(/^\d+[.)]\s*/, "") // numbered playlist paste: "1. Gurenge - LiSA"
    .replace(/^[-•*]\s*/, "");
  if (!raw || raw.startsWith("#")) return null;
  const parts = raw.split("|").map((s) => s.trim());
  const left = parts[0].replace(/\t/g, " - ");
  const anime = parts.slice(1).join(" | "); // keep any extra pipes in the name
  let title = left;
  let artist = "Unknown Artist";
  for (const sep of [" - ", " — ", " – "]) {
    const idx = left.indexOf(sep);
    if (idx > 0) {
      title = left.slice(0, idx).trim();
      artist = left.slice(idx + sep.length).trim() || artist;
      break;
    }
  }
  if (!title) return null;
  return createSong({ title, artist, anime });
}

// Proper CSV line splitter honoring double quotes.
export function splitCSVLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  const s = String(line || "");
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cur += '"'; i += 1; }
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

// Parse a pasted / file-imported block: line format or CSV (title,artist,anime).
export function parseLibraryText(text) {
  const songs = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    // Header row from a spreadsheet export.
    if (/^title\s*,\s*artist/i.test(trimmed)) continue;
    let song = null;
    if (trimmed.includes("|")) {
      song = parseSongLine(trimmed);
    } else if (trimmed.includes(",") || trimmed.includes(";")) {
      const fields = splitCSVLine(trimmed.replace(/;/g, ","));
      if (fields.length >= 2 && fields[0]) {
        song = createSong({
          title: fields[0],
          artist: fields[1] || "Unknown Artist",
          anime: fields[2] || "",
          previewUrl: fields[3] || "", // round-trips our own CSV export
        });
      }
    }
    if (!song) song = parseSongLine(trimmed);
    if (song) songs.push(song);
  }
  return dedupeSongs(songs);
}

export function songToLine(song) {
  return `${song.title} - ${song.artist}${song.anime ? ` | ${song.anime}` : ""}`;
}

function csvCell(v) {
  let s = String(v || "");
  if (/^\s*[=+\-@\t\r|%]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function songsToCSV(songs) {
  const rows = ["title,artist,anime,previewUrl"];
  for (const s of songs) {
    rows.push([s.title, s.artist, s.anime, s.previewUrl].map(csvCell).join(","));
  }
  return rows.join("\n") + "\n";
}

export function songKey(song) {
  return `${normalizeText(coreTitle(song.title))}::${artistKey(song.artist)}`;
}
