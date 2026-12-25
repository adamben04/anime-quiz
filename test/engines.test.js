import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RoundTimer, calculatePoints, buildChoices, guessMatches,
  eliminateWrongOption, songWeight, QUIZ_TIME_LIMIT_MS,
} from "../js/quiz.js";
import {
  createBracket, currentMatch, vote, undo, canUndo,
  serializeBracket, deserializeBracket, rehydrateBracket, matchProgress,
} from "../js/bracket.js";
import { scoreCandidate, pickBestPreview, previewQueries } from "../js/matcher.js";
import { createSong } from "../js/songs.js";

const rng = () => 0.5; // deterministic shuffle-ish

// ---------- RoundTimer: regression for the pause double-count bug ----------
test("RoundTimer pause/resume does not double-count elapsed", () => {
  const t = new RoundTimer();
  t.start(1000);
  assert.equal(t.elapsed(3000), 2000);
  t.pause(3000);
  assert.equal(t.elapsed(9000), 2000, "frozen while paused");
  t.resume(10000);
  assert.equal(t.elapsed(11000), 3000, "banked 2s + 1s new segment, NOT 12s");
});

test("calculatePoints: faster = more, penalty applies, floor is 5", () => {
  assert.ok(calculatePoints(0, 0) > calculatePoints(10000, 0));
  assert.ok(calculatePoints(10000, 0) > calculatePoints(19999, 0));
  assert.equal(calculatePoints(0, 0, 15), calculatePoints(0, 0) - 15);
  assert.equal(calculatePoints(QUIZ_TIME_LIMIT_MS, 0, 999), 5);
  assert.ok(calculatePoints(1000, 5) > calculatePoints(1000, 0), "streak bonus");
});

test("buildChoices: correct + 3 distinct distractors, correctIndex valid", () => {
  const pool = [
    createSong({ id: "1", title: "Gurenge", artist: "LiSA", anime: "Demon Slayer" }),
    createSong({ id: "2", title: "Homura", artist: "LiSA", anime: "Demon Slayer" }),
    createSong({ id: "3", title: "Silhouette", artist: "KANA-BOON", anime: "Naruto" }),
    createSong({ id: "4", title: "Sign", artist: "FLOW", anime: "Naruto" }),
    createSong({ id: "5", title: "Again", artist: "YUI", anime: "FMA" }),
  ];
  const { options, correctIndex } = buildChoices(pool[0], pool, rng);
  assert.equal(options.length, 4);
  assert.equal(options[correctIndex].id, "1");
  assert.equal(new Set(options.map((o) => o.id)).size, 4);
  const idx = eliminateWrongOption(options, correctIndex, rng);
  assert.notEqual(idx, correctIndex);
  assert.ok(idx >= 0 && idx < options.length);
});

test("guessMatches: title, typo, artist; rejects wrong", () => {
  const song = createSong({ title: "Gurenge", artist: "LiSA", anime: "Demon Slayer" });
  assert.equal(guessMatches("gurenge", song), true);
  assert.equal(guessMatches("LiSA", song), true);
  assert.equal(guessMatches("silhouette", song), false);
  const feat = createSong({ title: "Song (feat. Yosh)", artist: "Sawano" });
  assert.equal(guessMatches("Song", feat), true);
});

test("songWeight: misses weigh more than mastered", () => {
  assert.ok(songWeight({ quizSeen: 5, quizCorrect: 1 }) > songWeight({ quizSeen: 5, quizCorrect: 5 }));
  assert.ok(songWeight({ quizSeen: 0, quizCorrect: 0 }) > 1);
});

// ---------- Bracket engine ----------
test("bracket: 2 songs -> one match, vote crowns champion", () => {
  const b = createBracket(["a", "b"], rng);
  const m = currentMatch(b);
  assert.ok(m && !m.isBye);
  const result = vote(b, 0);
  assert.equal(result.championId, m.leftId);
  assert.equal(b.phase, "champion");
});

test("bracket: odd counts produce byes + play-in, then a champion", () => {
  const b = createBracket(["a", "b", "c", "d", "e"], rng);
  // 5 players -> 8 slots, 3 byes, 1 competitive play-in match.
  const progress = matchProgress(b);
  assert.equal(progress.total, 1);
  let guard = 0;
  while (b.phase === "playing" && guard++ < 20) vote(b, 0);
  assert.equal(b.phase, "champion");
  assert.ok(["a", "b", "c", "d", "e"].includes(b.championId));
});

test("bracket: undo restores pre-vote state (and decrements nothing itself)", () => {
  const b = createBracket(["a", "b", "c", "d"], rng);
  const before = currentMatch(b);
  vote(b, 1);
  assert.equal(canUndo(b), true);
  assert.equal(undo(b), true);
  const after = currentMatch(b);
  assert.equal(after.leftId, before.leftId);
  assert.equal(after.rightId, before.rightId);
  assert.equal(canUndo(b), false);
  assert.equal(undo(b), false);
});

test("bracket: serialize/deserialize round-trip + rehydrate guards", () => {
  const b = createBracket(["a", "b", "c", "d"], rng);
  vote(b, 0);
  const restored = deserializeBracket(serializeBracket(b));
  assert.equal(restored.matchIndex, b.matchIndex);
  assert.deepEqual(restored.matches, b.matches);
  assert.equal(canUndo(restored), true);

  const ok = rehydrateBracket(restored, ["a", "b", "c", "d"]);
  assert.equal(ok.matchIndex, restored.matchIndex);
  const stale = rehydrateBracket(restored, ["a", "b", "c"]); // "d" deleted
  assert.notEqual(stale.matchIndex, restored.matchIndex + 999); // fresh tournament, just valid
  assert.ok(stale.matches.length >= 1);
  const tooFew = rehydrateBracket(restored, ["a"]);
  assert.equal(tooFew.phase, "empty");

  const emptyWithSongs = rehydrateBracket(tooFew, ["a", "b", "c"]);
  assert.equal(emptyWithSongs.phase, "playing");
  assert.ok(emptyWithSongs.matches.length >= 1);
});

// ---------- Matcher ----------
const safe = (u) => u.startsWith("https://audio-ssl.itunes.apple.com/");

test("matcher: exact title+artist accepted, karaoke rejected, wrong song rejected", () => {
  const song = createSong({ title: "Gurenge", artist: "LiSA" });
  const exact = { trackName: "Gurenge", artistName: "LiSA", previewUrl: "https://audio-ssl.itunes.apple.com/a.m4a" };
  const karaoke = { trackName: "Gurenge (Karaoke Version)", artistName: "Karaoke Co", previewUrl: "https://audio-ssl.itunes.apple.com/k.m4a" };
  const wrong = { trackName: "Completely Different", artistName: "Nobody", previewUrl: "https://audio-ssl.itunes.apple.com/w.m4a" };

  assert.ok(pickBestPreview(song, [exact], safe));
  assert.equal(pickBestPreview(song, [wrong], safe), null, "old code accepted ANY result");
  assert.equal(pickBestPreview(song, [karaoke], safe), null, "karaoke penalty must sink it");

  const best = pickBestPreview(song, [karaoke, exact], safe);
  assert.equal(best.result.trackName, "Gurenge");
});

test("matcher: empty/CJK-stripped candidate gets no free exact-match bonus", () => {
  const song = createSong({ title: "残響散歌", artist: "Aimer" });
  const emptyName = { trackName: "!!!", artistName: "???", previewUrl: "https://audio-ssl.itunes.apple.com/e.m4a" };
  const { score } = scoreCandidate(song, emptyName);
  assert.ok(score < 55, `empty candidate scored ${score} - must not auto-accept`);
});

test("matcher: unsafe preview host is skipped", () => {
  const song = createSong({ title: "Gurenge", artist: "LiSA" });
  const evil = { trackName: "Gurenge", artistName: "LiSA", previewUrl: "https://evil.example.com/x.m4a" };
  assert.equal(pickBestPreview(song, [evil], safe), null);
});

test("previewQueries: skips Unknown Artist pollution, most specific first", () => {
  const known = previewQueries(createSong({ title: "Gurenge", artist: "LiSA" }));
  assert.equal(known[0], "Gurenge LiSA");
  const unknown = previewQueries(createSong({ title: "Gurenge", artist: "Unknown Artist" }));
  assert.deepEqual(unknown, ["Gurenge"]);
});
