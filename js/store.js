// Persistence: songs + settings + quiz stats + bracket + champions,
// in one versioned envelope. Migrates the legacy v2 bare-array key.

import { dedupeSongs, createSong, songKey, STARTER_SONGS } from "./songs.js";
import { POPULAR_CATALOG } from "./catalog.js";
import { DEEZER_INDEX } from "./deezer-index.js";
import { deserializeBracket, rehydrateBracket } from "./bracket.js";

export const STORAGE_KEY_V3 = "anime-music-arena.v3";
export const STORAGE_KEY_V2 = "anime-music-arena.v2";
export const KEY_SONGS = "anime-music-arena.v4.songs";
export const KEY_BRACKET = "anime-music-arena.v4.bracket";
export const KEY_META = "anime-music-arena.v4.meta";

// Build read-only base catalog lookup once for compact delta storage (v5 format).
let baseCatalogCache = null;
function getBaseCatalog() {
  if (baseCatalogCache) return baseCatalogCache;
  const merged = dedupeSongs([
    ...STARTER_SONGS.map((s) => createSong(s)),
    ...POPULAR_CATALOG.map((e) => createSong({
      title: e.title, artist: e.artist, anime: e.anime, era: e.era, source: "catalog",
    })),
  ]);
  const byKey = new Map();
  for (const s of merged) {
    const k = songKey(s);
    const entry = DEEZER_INDEX[k];
    if (entry && entry[0]) {
      s.deezerId = entry[0];
      s.trackId = `dz:${entry[0]}`;
      if (entry[1]) s.artworkUrl = entry[1];
      s.rank = Number(entry[2]) || 0;
    }
    byKey.set(k, s);
  }
  baseCatalogCache = { list: merged, byKey };
  return baseCatalogCache;
}

export function compactSongsForStorage(songs) {
  if (!Array.isArray(songs) || songs.length === 0) return [];
  const { byKey } = getBaseCatalog();
  const presentKeys = new Set();
  const custom = [];
  const deltas = {};
  for (const s of songs) {
    const k = songKey(s);
    const base = byKey.get(k);
    if (!base) {
      custom.push(s);
      continue;
    }
    presentKeys.add(k);
    const d = {};
    if (s.id && s.id !== base.id) d.id = s.id;
    if (s.wins) d.w = s.wins;
    if (s.quizSeen) d.qs = s.quizSeen;
    if (s.quizCorrect) d.qc = s.quizCorrect;
    if (s.previewUrl && s.previewUrl !== base.previewUrl) d.p = s.previewUrl;
    if (s.artworkUrl && s.artworkUrl !== base.artworkUrl) d.a = s.artworkUrl;
    if (s.trackId && s.trackId !== base.trackId) d.t = s.trackId;
    if (s.deezerId && s.deezerId !== base.deezerId) d.d = s.deezerId;
    if (s.rank && s.rank !== base.rank) d.r = s.rank;
    if (s.matchScore != null && s.matchScore !== base.matchScore) d.ms = s.matchScore;
    if (Object.keys(d).length > 0) deltas[k] = d;
  }
  const deleted = [];
  for (const k of byKey.keys()) {
    if (!presentKeys.has(k)) deleted.push(k);
  }
  return { v: 5, custom, deltas, deleted };
}

export function expandStoredSongs(parsed) {
  if (Array.isArray(parsed)) {
    return dedupeSongs(parsed.map((s) => createSong(s)));
  }
  if (parsed && parsed.v === 5 && typeof parsed === "object") {
    const { list, byKey } = getBaseCatalog();
    const deleted = new Set(Array.isArray(parsed.deleted) ? parsed.deleted : []);
    const deltas = parsed.deltas && typeof parsed.deltas === "object" ? parsed.deltas : {};
    const out = [];
    for (const base of list) {
      const k = songKey(base);
      if (deleted.has(k)) continue;
      const d = deltas[k];
      if (!d) {
        out.push({ ...base });
        continue;
      }
      out.push(createSong({
        ...base,
        id: d.id || base.id,
        wins: d.w ?? base.wins,
        quizSeen: d.qs ?? base.quizSeen,
        quizCorrect: d.qc ?? base.quizCorrect,
        previewUrl: d.p ?? base.previewUrl,
        artworkUrl: d.a ?? base.artworkUrl,
        trackId: d.t ?? base.trackId,
        deezerId: d.d ?? base.deezerId,
        rank: d.r ?? base.rank,
        matchScore: d.ms ?? base.matchScore,
      }));
    }
    if (Array.isArray(parsed.custom)) {
      for (const c of parsed.custom) out.push(createSong(c));
    }
    return dedupeSongs(out);
  }
  return null;
}

export function defaultSettings() {
  return {
    workerUrl: "",
    bracketSize: 32,
    eraFilter: "all",
    peakOnly: true,
    blindBracket: false,
    randomClipOffset: false,
    theme: "dark",
  };
}

export function defaultQuizStats() {
  return {
    score: 0,
    streak: 0,
    bestStreak: 0,
    correct: 0,
    total: 0,
    round: 0,
    lastSongId: null,
    recentSongIds: [],
  };
}

export function defaultPlayers() {
  return [
    { name: "P1", score: 0 },
    { name: "P2", score: 0 },
  ];
}

export function emptyState() {
  return {
    songs: [],
    settings: defaultSettings(),
    quizStats: defaultQuizStats(),
    players: defaultPlayers(),
    bracket: null,
    champions: [],
    seeded: false,
    migrated: false,
    corruptBackupKey: null,
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return undefined; }
}

function backupCorrupt(key, raw) {
  if (!raw) return null;
  const backupKey = `${key}.corrupt-latest`;
  try {
    if (localStorage.getItem(backupKey) === null) {
      localStorage.setItem(backupKey, raw);
    }
  } catch { /* ignore */ }
  return backupKey;
}

export function eraseAllStorage() {
  try {
    const toDelete = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("anime-music-arena") || k.startsWith("shows-"))) {
        toDelete.push(k);
      }
    }
    for (const k of toDelete) localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function loadState() {
  const state = emptyState();

  // Preferred v4 partitioned keys (fast per-vote bracket writes, zero song re-serialization).
  let rawSongs = null;
  let rawBracket = null;
  let rawMeta = null;
  try {
    rawSongs = localStorage.getItem(KEY_SONGS);
    rawBracket = localStorage.getItem(KEY_BRACKET);
    rawMeta = localStorage.getItem(KEY_META);
  } catch { /* private mode */ }

  if (rawSongs !== null || rawMeta !== null) {
    const parsedSongs = rawSongs !== null ? safeParse(rawSongs) : [];
    const parsedMeta = rawMeta !== null ? safeParse(rawMeta) : {};
    const parsedBracket = rawBracket !== null ? safeParse(rawBracket) : null;
    const expanded = rawSongs !== null ? expandStoredSongs(parsedSongs) : [];
    const songsCorrupt = rawSongs !== null && expanded === null;
    const metaCorrupt = rawMeta !== null && (!parsedMeta || typeof parsedMeta !== "object");

    if (songsCorrupt || metaCorrupt) {
      if (songsCorrupt) state.corruptBackupKey = backupCorrupt(KEY_SONGS, rawSongs);
      if (metaCorrupt) state.corruptBackupKey = state.corruptBackupKey || backupCorrupt(KEY_META, rawMeta);
      // Fall through to v3 if v4 songs are unparseable.
      if (!songsCorrupt && Array.isArray(expanded)) {
        state.songs = expanded;
        state.bracket = rehydrateBracket(deserializeBracket(parsedBracket || null), state.songs.map((s) => s.id));
        return state;
      }
    } else {
      state.songs = expanded || [];
      state.settings = { ...defaultSettings(), ...(parsedMeta.settings || {}) };
      if (state.settings.bracketSize > 256) state.settings.bracketSize = 256;
      state.quizStats = { ...defaultQuizStats(), ...(parsedMeta.quizStats || {}) };
      state.players = Array.isArray(parsedMeta.players) && parsedMeta.players.length
        ? parsedMeta.players.map((p) => ({ name: String(p.name || "P").slice(0, 12), score: Number(p.score) || 0 }))
        : defaultPlayers();
      state.champions = Array.isArray(parsedMeta.champions) ? parsedMeta.champions : [];
      state.seeded = Boolean(parsedMeta.seeded || state.songs.length > 0);
      const savedBracket = deserializeBracket(parsedBracket || null);
      state.bracket = rehydrateBracket(savedBracket, state.songs.map((s) => s.id));
      return state;
    }
  }

  let rawV3 = null;
  try { rawV3 = localStorage.getItem(STORAGE_KEY_V3); } catch { /* private mode */ }
  if (rawV3) {
    const parsed = safeParse(rawV3);
    if (parsed && Array.isArray(parsed.songs)) {
      state.songs = dedupeSongs(parsed.songs.map((s) => createSong(s)));
      state.settings = { ...defaultSettings(), ...(parsed.settings || {}) };
      state.quizStats = { ...defaultQuizStats(), ...(parsed.quizStats || {}) };
      state.players = Array.isArray(parsed.players) && parsed.players.length
        ? parsed.players.map((p) => ({ name: String(p.name || "P").slice(0, 12), score: Number(p.score) || 0 }))
        : defaultPlayers();
      state.champions = Array.isArray(parsed.champions) ? parsed.champions : [];
      state.seeded = Boolean(parsed.seeded || state.songs.length > 0);
      const savedBracket = deserializeBracket(parsed.bracket || null);
      state.bracket = rehydrateBracket(savedBracket, state.songs.map((s) => s.id));
      if (saveState(state, { scope: "all" })) {
        try { localStorage.removeItem(STORAGE_KEY_V3); } catch { /* ignore */ }
      }
      return state;
    }
    // Corrupt v3: preserve the raw blob under a single fixed backup key.
    state.corruptBackupKey = backupCorrupt(STORAGE_KEY_V3, rawV3);
  }

  // Legacy v2 migration: bare song array, no stats fields.
  let rawV2 = null;
  try { rawV2 = localStorage.getItem(STORAGE_KEY_V2); } catch { /* ignore */ }
  if (rawV2) {
    const parsed = safeParse(rawV2);
    if (Array.isArray(parsed)) {
      state.songs = dedupeSongs(parsed.map((s) => createSong(s)));
      state.migrated = true;
      try { localStorage.setItem(`${STORAGE_KEY_V2}.bak`, rawV2); } catch { /* ignore */ }
    }
  }

  state.bracket = rehydrateBracket(null, state.songs.map((s) => s.id));
  return state;
}

let saveTimer = null;
let pendingState = null;
const dirtyScopes = new Set();

export function flushSave() {
  if (!pendingState || !dirtyScopes.size) return true;
  clearTimeout(saveTimer);
  saveTimer = null;
  const s = pendingState;
  const writeAll = dirtyScopes.has("all");
  const targets = writeAll ? ["songs", "bracket", "meta"] : [...dirtyScopes];
  let allOk = true;
  for (const t of targets) {
    try {
      if (t === "songs") {
        localStorage.setItem(KEY_SONGS, JSON.stringify(compactSongsForStorage(s.songs)));
      } else if (t === "bracket") {
        localStorage.setItem(KEY_BRACKET, JSON.stringify(s.bracket));
      } else if (t === "meta") {
        localStorage.setItem(KEY_META, JSON.stringify({
          version: 4,
          savedAt: Date.now(),
          seeded: Boolean(s.seeded),
          settings: s.settings,
          quizStats: s.quizStats,
          players: s.players,
          champions: s.champions,
        }));
      }
      dirtyScopes.delete(t);
    } catch {
      allOk = false;
    }
  }
  if (allOk) {
    dirtyScopes.delete("all");
    if (!dirtyScopes.size) pendingState = null;
  }
  return allOk;
}

export function saveState(state, { debounce = false, scope = "all" } = {}) {
  pendingState = state;
  if (Array.isArray(scope)) {
    for (const sc of scope) dirtyScopes.add(sc);
  } else {
    dirtyScopes.add(scope);
  }
  if (debounce) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 150);
    return true;
  }
  return flushSave();
}

const songIndexCache = new WeakMap();

export function songById(state, id) {
  if (!id || !state?.songs?.length) return null;
  let cached = songIndexCache.get(state);
  if (!cached || cached.ref !== state.songs || cached.len !== state.songs.length) {
    const map = new Map();
    for (let i = 0; i < state.songs.length; i += 1) {
      map.set(state.songs[i].id, state.songs[i]);
    }
    cached = { ref: state.songs, len: state.songs.length, map };
    songIndexCache.set(state, cached);
  }
  return cached.map.get(id) || null;
}
