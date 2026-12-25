// Persistence: songs + settings + quiz stats + bracket + champions,
// in one versioned envelope. Migrates the legacy v2 bare-array key.

import { dedupeSongs, createSong } from "./songs.js";
import { deserializeBracket, rehydrateBracket } from "./bracket.js";

export const STORAGE_KEY_V3 = "anime-music-arena.v3";
export const STORAGE_KEY_V2 = "anime-music-arena.v2";

export function defaultSettings() {
  return {
    quizMode: "choice",
    workerUrl: "",
    quizStartAt: 0,
    bracketSize: 32,
    eraFilter: "all",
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
    migrated: false,
    corruptBackupKey: null,
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return undefined; }
}

export function loadState() {
  const state = emptyState();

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
      const savedBracket = deserializeBracket(parsed.bracket || null);
      state.bracket = rehydrateBracket(savedBracket, state.songs.map((s) => s.id));
      return state;
    }
    // Corrupt v3: preserve the raw blob instead of silently wiping.
    const backupKey = `${STORAGE_KEY_V3}.corrupt-${Date.now()}`;
    try { localStorage.setItem(backupKey, rawV3); } catch { /* ignore */ }
    state.corruptBackupKey = backupKey;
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

export function flushSave() {
  if (!pendingState) return true;
  clearTimeout(saveTimer);
  saveTimer = null;
  const s = pendingState;
  pendingState = null;
  try {
    localStorage.setItem(STORAGE_KEY_V3, serializeState(s));
    return true;
  } catch {
    return false;
  }
}

export function saveState(state, { debounce = false } = {}) {
  pendingState = state;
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
