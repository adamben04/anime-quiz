// Persistence: songs + settings + quiz stats + bracket + champions,
// in one versioned envelope. Migrates the legacy v2 bare-array key.

import { dedupeSongs, createSong } from "./songs.js";
import { deserializeBracket, rehydrateBracket } from "./bracket.js";

export const STORAGE_KEY_V3 = "anime-music-arena.v3";
export const STORAGE_KEY_V2 = "anime-music-arena.v2";
export const KEY_SONGS = "anime-music-arena.v4.songs";
export const KEY_BRACKET = "anime-music-arena.v4.bracket";
export const KEY_META = "anime-music-arena.v4.meta";

export function defaultSettings() {
  return {
    quizMode: "choice",
    workerUrl: "",
    quizStartAt: 0,
    bracketSize: 32,
    eraFilter: "all",
    peakOnly: true,
    blindBracket: false,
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
    const songsCorrupt = rawSongs !== null && !Array.isArray(parsedSongs);
    const metaCorrupt = rawMeta !== null && (!parsedMeta || typeof parsedMeta !== "object");

    if (songsCorrupt || metaCorrupt) {
      if (songsCorrupt) state.corruptBackupKey = backupCorrupt(KEY_SONGS, rawSongs);
      if (metaCorrupt) state.corruptBackupKey = state.corruptBackupKey || backupCorrupt(KEY_META, rawMeta);
      // Fall through to v3 if v4 songs are unparseable.
      if (!songsCorrupt && Array.isArray(parsedSongs)) {
        state.songs = dedupeSongs(parsedSongs.map((s) => createSong(s)));
        state.bracket = rehydrateBracket(deserializeBracket(parsedBracket || null), state.songs.map((s) => s.id));
        return state;
      }
    } else {
      state.songs = dedupeSongs(parsedSongs.map((s) => createSong(s)));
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

export function serializeState(state) {
  return JSON.stringify({
    version: 3,
    savedAt: Date.now(),
    songs: state.songs,
    settings: state.settings,
    quizStats: state.quizStats,
    players: state.players,
    bracket: state.bracket,
    champions: state.champions,
  });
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
        localStorage.setItem(KEY_SONGS, JSON.stringify(s.songs));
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
