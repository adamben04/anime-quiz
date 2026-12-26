// Tournament engine. Pure + serializable: state holds song *ids* only,
// so it can be persisted to localStorage and restored after reload.
// Mutates the passed state object (documented, test-friendly).

import { shuffleArray } from "./util.js";

export function nextPowerOfTwo(value) {
  if (value <= 1) return 1;
  return 2 ** Math.ceil(Math.log2(value));
}

function buildMatches(ids) {
  const slots = nextPowerOfTwo(ids.length);
  const byeCount = slots - ids.length;
  const matches = [];
  // Top seeds (first `byeCount` ids) skip the play-in round.
  for (const id of ids.slice(0, byeCount)) {
    matches.push({ leftId: id, rightId: null, isBye: true });
  }
  const playIn = ids.slice(byeCount);
  for (let i = 0; i < playIn.length; i += 2) {
    const leftId = playIn[i];
    const rightId = playIn[i + 1] || null;
    matches.push({ leftId, rightId, isBye: !leftId || !rightId });
  }
  return { matches, slots, byeCount };
}

function consumeByes(state) {
  while (state.matchIndex < state.matches.length) {
    const m = state.matches[state.matchIndex];
    if (!m.isBye) break;
    const winner = m.leftId || m.rightId;
    if (winner) state.next.push(winner);
    state.matchIndex += 1;
  }
}

// Start a round from `ids` (already seeded/shuffled by caller).
function startRound(state, ids) {
  const { matches, slots, byeCount } = buildMatches(ids);
  state.matches = matches;
  state.matchIndex = 0;
  state.next = [];
  state.roundSlots = slots;
  state.byeCount = byeCount;
  state.playerCount = ids.length;
  consumeByes(state);
  if (state.matchIndex >= state.matches.length) {
    return finishRound(state);
  }
  return null; // no immediate result
}

// Advance after a round completes. Returns { championId } when the whole
// tournament is decided, otherwise null (next round already started).
function finishRound(state) {
  const winners = state.next.filter(Boolean);
  if (winners.length === 0) return { championId: null, emptied: true };
  if (winners.length === 1) {
    state.phase = "champion";
    state.championId = winners[0];
    return { championId: winners[0] };
  }
  // Winners keep their bracket order - no reshuffle between rounds.
  startRound(state, winners.slice());
  return { championId: null };
}

// Pick a clean power-of-two subset (8, 16, 32, 64...) so there are zero
// confusing play-in rounds or byes. Falls back to all songs when fewer
// than 2 are available.
export function pickTournamentIds(songIds, size = 16, rng = Math.random) {
  const unique = [...new Set((songIds || []).filter(Boolean))];
  if (unique.length <= 2) return unique;
  const shuffled = shuffleArray(unique, rng);
  if (!size || size <= 0) {
    // Largest power of two that fits
    let pow = 2;
    while (pow * 2 <= shuffled.length) pow *= 2;
    return shuffled.slice(0, pow);
  }
  const target = Math.min(size, shuffled.length);
  // Snap down to nearest power of two >= 2 so the bracket is always clean
  let pow = 2;
  while (pow * 2 <= target) pow *= 2;
  return shuffled.slice(0, pow);
}

export function createBracket(songIds, rng = Math.random) {
  const state = {
    phase: "playing", // "playing" | "champion" | "empty"
    tournament: 1,
    size: 0,
    roundIndex: 0,
    matches: [],
    matchIndex: 0,
    next: [],
    roundSlots: 0,
    byeCount: 0,
    playerCount: 0,
    championId: null,
    history: [], // stack of JSON snapshots for undo (ids only, capped at 20)
    rngSeedNote: null,
  };
  if (!songIds || songIds.length < 2) {
    state.phase = "empty";
    return state;
  }
  state.size = songIds.length;
  startRound(state, shuffleArray(songIds.slice(), rng));
  return state;
}

export function newTournament(state, songIds, rng = Math.random) {
  const fresh = createBracket(songIds, rng);
  fresh.tournament = (state?.tournament || 0) + 1;
  return fresh;
}

export function currentMatch(state) {
  if (!state || state.phase !== "playing") return null;
  return state.matches[state.matchIndex] || null;
}

export function roundLabel(state) {
  if (!state || state.phase === "empty") return "NEEDS 2 SONGS";
  if (state.phase === "champion") return "CHAMPION";
  if (state.byeCount > 0) return "PLAY-IN";
  if (state.roundSlots === 2) return "FINAL";
  if (state.roundSlots === 4) return "SEMIFINALS";
  if (state.roundSlots === 8) return "QUARTERFINALS";
  return `ROUND OF ${state.roundSlots}`;
}

export function matchProgress(state) {
  const competitive = state.matches.filter((m) => !m.isBye);
  let done = 0;
  for (let i = 0; i < state.matchIndex; i += 1) {
    if (!state.matches[i].isBye) done += 1;
  }
  return { done, total: competitive.length, current: Math.min(done + 1, Math.max(competitive.length, 1)) };
}

// Vote for side 0 (left) or 1 (right). Pushes a compact undo entry first:
// O(1) ~40-byte delta for normal votes; round snapshot only on round boundary.
// Returns { championId, emptied } or null when the vote was a no-op.
export function vote(state, side) {
  const match = currentMatch(state);
  if (!match || match.isBye) return null;
  const winnerId = side === 0 ? match.leftId : match.rightId;
  if (!winnerId) return null;

  const prevMatchIndex = state.matchIndex;
  const prevNextLen = state.next.length;

  // Peek whether this vote will finish the current round (taking byes into account).
  let nextIdx = state.matchIndex + 1;
  while (nextIdx < state.matches.length && state.matches[nextIdx].isBye) nextIdx += 1;
  const finishesRound = nextIdx >= state.matches.length;

  if (finishesRound) {
    state.history.push({ kind: "round", snapshot: snapshotBracket(state), winnerId });
  } else {
    state.history.push({ kind: "match", matchIndex: prevMatchIndex, nextLen: prevNextLen, winnerId });
  }
  if (state.history.length > 20) state.history.shift();

  state.next.push(winnerId);
  state.matchIndex += 1;
  consumeByes(state);
  if (state.matchIndex >= state.matches.length) {
    return finishRound(state);
  }
  return { championId: null };
}

export function undo(state) {
  if (!state.history.length) return false;
  const entry = state.history.pop();
  if (entry && typeof entry === "object" && entry.kind === "match") {
    state.matchIndex = entry.matchIndex;
    state.next.length = Math.min(state.next.length, entry.nextLen);
    state.phase = "playing";
    state.championId = null;
    state.lastUndoneWinnerId = entry.winnerId || null;
    return true;
  }
  const snap = entry && typeof entry === "object" && entry.kind === "round" ? entry.snapshot : entry;
  const winnerId = entry && typeof entry === "object" && entry.kind === "round" ? (entry.winnerId || null) : null;
  const prev = deserializeBracket(snap);
  if (!prev) return false;
  prev.history = state.history;
  Object.assign(state, prev);
  state.lastUndoneWinnerId = winnerId;
  return true;
}

// Snapshot WITHOUT nested history (history entries are flat snapshots).
export function snapshotBracket(state) {
  const { history, ...rest } = state;
  return JSON.stringify(rest);
}

export function canUndo(state) {
  return Boolean(state?.history?.length);
}

export function serializeBracket(state) {
  const { history, ...rest } = state;
  return JSON.stringify({ ...rest, history: history || [] });
}

export function deserializeBracket(json) {
  try {
    const parsed = typeof json === "string" ? JSON.parse(json) : json;
    if (!parsed || !Array.isArray(parsed.matches)) return null;
    return {
      phase: parsed.phase || "playing",
      tournament: parsed.tournament || 1,
      size: parsed.size || 0,
      matches: parsed.matches,
      matchIndex: parsed.matchIndex || 0,
      next: parsed.next || [],
      roundSlots: parsed.roundSlots || 0,
      byeCount: parsed.byeCount || 0,
      playerCount: parsed.playerCount || 0,
      championId: parsed.championId || null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      rngSeedNote: null,
    };
  } catch {
    return null;
  }
}

// Validate a restored bracket against the current library; returns a fresh
// tournament if any referenced song vanished (deleted from library).
export function rehydrateBracket(saved, songIds) {
  if (!saved) return createBracket(pickTournamentIds(songIds, 32));
  const ids = new Set(songIds);
  const allRefs = [
    ...saved.matches.flatMap((m) => [m.leftId, m.rightId]).filter(Boolean),
    ...(saved.next || []),
    saved.championId,
  ].filter(Boolean);
  if (songIds.length < 2) {
    return createBracket(songIds);
  }
  if (saved.phase === "champion" && saved.championId && ids.has(saved.championId)) {
    return saved;
  }
  if (saved.phase === "champion" || saved.phase === "empty" || saved.matches.length === 0) {
    return createBracket(pickTournamentIds(songIds, saved.size || 32));
  }
  if (allRefs.some((id) => !ids.has(id))) {
    return createBracket(pickTournamentIds(songIds, saved.size || 32));
  }
  return saved;
}
