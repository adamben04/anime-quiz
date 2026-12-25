// Quiz engine: pure logic (points, choices, guess checking, round timer).
// The timer class exists because the old pause/resume math double-counted
// elapsed time: it kept the original start timestamp AND added the
// paused-at elapsed on top after resuming.

import { fuzzyEquals, normalizeText, shuffleArray, weightedPick } from "./util.js";
import { coreTitle } from "./songs.js";

export const QUIZ_TIME_LIMIT_MS = 20000;
export const HINT_COST = 5; // points deducted from the round's potential
export const ELIMINATE_COST = 10;

export class RoundTimer {
  constructor() {
    this.reset();
  }
  reset() {
    this.startedAt = 0; // performance.now() when current running segment began
    this.accumulated = 0; // ms banked from finished segments
    this.running = false;
  }
  start(now) {
    if (this.running) return;
    this.running = true;
    this.startedAt = now;
  }
  pause(now) {
    if (!this.running) return;
    this.accumulated += Math.max(0, now - this.startedAt);
    this.running = false;
    this.startedAt = 0;
  }
  elapsed(now) {
    return this.accumulated + (this.running ? Math.max(0, now - this.startedAt) : 0);
  }
  // Resume after pause: banked time is preserved, segment restarts now.
  resume(now) {
    this.start(now);
  }
}

export function calculatePoints(elapsedMs, streak, penalty = 0) {
  const clamped = Math.min(QUIZ_TIME_LIMIT_MS, Math.max(0, elapsedMs));
  const speed = 1 - clamped / QUIZ_TIME_LIMIT_MS;
  const base = Math.round(20 + speed * 80);
  const streakBonus = Math.min(Math.max(0, streak), 5) * 5;
  return Math.max(5, base + streakBonus - penalty);
}

// Adaptive deck: songs you keep missing come back more often.
export function songWeight(song) {
  const seen = song.quizSeen || 0;
  const correct = song.quizCorrect || 0;
  const misses = Math.max(0, seen - correct);
  return 1 + misses * 2 + (seen === 0 ? 1 : 0);
}

// Adaptive deck with real no-repeat variety: keeps a rolling recent-ids
// window so you hear most of your library before any song repeats.
export function pickQuizSong(pool, lastId, rng = Math.random, recentIds = []) {
  if (!pool || !pool.length) return null;
  if (pool.length === 1) return pool[0];

  const recentSet = new Set(Array.isArray(recentIds) ? recentIds : []);
  if (lastId) recentSet.add(lastId);

  // Exclude recently played songs (keep at least 1 song available).
  let eligible = pool.filter((s) => !recentSet.has(s.id));
  if (!eligible.length) {
    // Full cycle completed — only block the immediately previous song.
    eligible = pool.filter((s) => s.id !== lastId);
  }
  if (!eligible.length) eligible = pool;

  // Mild random preference for unseen songs without hammering missed ones.
  const mildWeight = (s) => (s.quizSeen ? 1 : 2);
  return weightedPick(eligible, mildWeight, lastId, rng);
}

// Does a typed guess match this song? Title (or its core form) or artist.
export function guessMatches(guess, song) {
  if (!guess || !song) return false;
  if (fuzzyEquals(guess, song.title)) return true;
  if (coreTitle(song.title) !== song.title && fuzzyEquals(guess, coreTitle(song.title))) return true;
  if (fuzzyEquals(guess, song.artist)) return true;
  return false;
}

// Build 4 multiple-choice options: correct song + up to 3 distractors.
// Prefers DISTINCT anime & titles so every round is fun and readable on mobile.
export function buildChoices(song, pool, rng = Math.random) {
  const others = pool.filter(
    (s) => s.id !== song.id && normalizeText(coreTitle(s.title)) !== normalizeText(coreTitle(song.title))
  );
  const shuffled = shuffleArray(others, rng);
  const picked = [];
  const seenTitles = new Set([normalizeText(coreTitle(song.title))]);
  const seenAnime = new Set();
  if (song.anime) seenAnime.add(normalizeText(song.anime));

  // Pass 1: distractors from distinct anime so we never show 4 songs from one show.
  for (const c of shuffled) {
    if (picked.length >= 3) break;
    const tKey = normalizeText(coreTitle(c.title));
    if (seenTitles.has(tKey)) continue;
    const aKey = c.anime ? normalizeText(c.anime) : "";
    if (aKey && seenAnime.has(aKey)) continue;
    seenTitles.add(tKey);
    if (aKey) seenAnime.add(aKey);
    picked.push(c);
  }
  // Pass 2: fallback to any remaining distinct title if the pool lacks 4 shows.
  for (const c of shuffled) {
    if (picked.length >= 3) break;
    const tKey = normalizeText(coreTitle(c.title));
    if (seenTitles.has(tKey)) continue;
    seenTitles.add(tKey);
    picked.push(c);
  }
  const options = shuffleArray([song, ...picked], rng);
  return { options, correctIndex: options.findIndex((o) => o.id === song.id) };
}

// Remove one wrong option (the paid hint in choice mode).
export function eliminateWrongOption(options, correctIndex, rng = Math.random) {
  const wrong = options.map((o, i) => i).filter((i) => i !== correctIndex);
  if (!wrong.length) return null;
  return wrong[Math.floor(rng() * wrong.length)];
}
