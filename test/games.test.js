import test from "node:test";
import assert from "node:assert/strict";

import { SHOWS_DATA } from "../js/data/shows-data.js";
import { FIGHTERS } from "../js/data/fighters.js";
import { CONNECTIONS_BOARDS } from "../js/data/connections.js";
import { pickPowerscaleMatch } from "../js/games/powerscale.js";
import { compareGuess } from "../js/games/anidle.js";
import { emojiClue, wordClue, splitEmoji } from "../js/games/clue-quiz.js";
import { buildImpostorRound } from "../js/games/impostor.js";

test("SHOWS_DATA has 64 unique shows with complete game metadata and https posters", () => {
  assert.equal(SHOWS_DATA.length, 64);
  const seen = new Set();
  for (const s of SHOWS_DATA) {
    assert.ok(!seen.has(s.id), `duplicate show id: ${s.id}`);
    seen.add(s.id);
    assert.ok(s.img.startsWith("https://"), `bad poster url for ${s.name}`);
    assert.ok(s.year >= 1980 && s.year <= 2026, `bad year for ${s.name}: ${s.year}`);
    assert.ok(s.malScore > 0 && s.membersM > 0 && s.episodes >= 1, `bad numeric stats for ${s.name}`);
    assert.ok(s.studio && s.source && s.status && s.emoji && s.threeWords && s.badSummary, `missing clue fields for ${s.name}`);
  }
});

test("FIGHTERS & pickPowerscaleMatch enforce strict tier matching", () => {
  assert.ok(FIGHTERS.length >= 45);
  for (const f of FIGHTERS) {
    assert.ok(f.img && f.img.startsWith("https://"), `missing/invalid portrait img for ${f.name}`);
  }
  for (let i = 0; i < 30; i += 1) {
    const m = pickPowerscaleMatch("scale", "all");
    assert.equal(m.left.tier, m.right.tier);
    assert.notEqual(m.left.name, m.right.name);
  }
  const iq = pickPowerscaleMatch("scale", "iq");
  assert.equal(iq.left.tier, "iq");
  assert.equal(iq.right.tier, "iq");
  const mcv = pickPowerscaleMatch("mcv", "all");
  assert.equal(mcv.left.role, "mc");
  assert.equal(mcv.right.role, "villain");
  assert.equal(mcv.left.tier, mcv.right.tier);
});

test("CONNECTIONS_BOARDS each have 4 groups of 4 unique items", () => {
  assert.ok(CONNECTIONS_BOARDS.length >= 3);
  for (const board of CONNECTIONS_BOARDS) {
    assert.equal(board.groups.length, 4);
    const items = board.groups.flatMap((g) => g.items);
    assert.equal(items.length, 16);
    assert.equal(new Set(items).size, 16, `duplicate item in board ${board.name}`);
  }
});

test("Anidle compareGuess computes exact, partial, up, and down correctly", () => {
  const aot = SHOWS_DATA.find((s) => s.id === "aot");
  const jjk = SHOWS_DATA.find((s) => s.id === "jjk");
  const exact = compareGuess(aot, aot);
  assert.equal(exact.exact, true);
  assert.equal(exact.year.state, "ok");
  assert.equal(exact.studio.state, "ok");

  const diff = compareGuess(aot, jjk);
  assert.equal(diff.exact, false);
  assert.equal(diff.year.state, "up");      // 2013 < 2020
  assert.equal(diff.episodes.state, "down"); // 94 > 47
  // Genre cell must show ALL of the guess's genres, not just the first —
  // partial credit comes from any shared genre (e.g. Solo Leveling's
  // Fantasy vs AoT's Action), which must be visible to the player.
  assert.equal(diff.genre.val, aot.genres.join(" / "));
  const solo = SHOWS_DATA.find((s) => s.id === "solo-leveling");
  const mushoku = SHOWS_DATA.find((s) => s.name === "Mushoku Tensei");
  const partial = compareGuess(solo, mushoku);
  assert.equal(partial.genre.state, "partial"); // shares Fantasy, not Action
  assert.equal(partial.genre.val, "Action / Fantasy");
  assert.equal(compareGuess(aot, mushoku).genre.state, "no"); // shares neither Action nor Dark
});

test("SHOWS_DATA statuses match AniList-verified airing state (Dec 2026)", () => {
  const byName = (n) => SHOWS_DATA.find((s) => s.name === n);
  // Latest seasons all FINISHED with nothing currently airing (AniList, Dec 2026):
  for (const n of ["Solo Leveling", "The Apothecary Diaries", "Bleach", "Jujutsu Kaisen", "Demon Slayer", "My Hero Academia", "Re:Zero", "Dr. Stone", "Kaiju No. 8", "Hell's Paradise", "Pokémon"]) {
    assert.equal(byName(n).status, "Finished", `${n} should be Finished (no season airing)`);
  }
  assert.equal(byName("One Piece").status, "Airing"); // weekly ongoing
});

test("clue-quiz emoji/word amounts slice 1-3 clues with grapheme-safe emoji", () => {
  // ZWJ/VS16 sequences must stay intact when slicing to 1 emoji.
  assert.deepEqual(splitEmoji("🏴‍☠️🍖👒"), ["🏴‍☠️", "🍖", "👒"]);
  assert.equal(emojiClue("🏴‍☠️🍖👒", 1), "🏴‍☠️");
  assert.equal(emojiClue("🏴‍☠️🍖👒", 2), "🏴‍☠️🍖");
  assert.equal(emojiClue("🏴‍☠️🍖👒", 3), "🏴‍☠️🍖👒");
  assert.equal(wordClue("Rubber · Pirates · Treasure", 1), "Rubber");
  assert.equal(wordClue("Rubber · Pirates · Treasure", 2), "Rubber · Pirates");
  assert.equal(wordClue("Rubber · Pirates · Treasure", 3), "Rubber · Pirates · Treasure");
  // Out-of-range counts clamp to 1..3.
  assert.equal(emojiClue("🍖👒", 99), "🍖👒");
  assert.equal(wordClue("A · B", 0), "A");
});

test("buildImpostorRound returns 4 unique shows with 1 valid impostor", () => {
  for (let i = 0; i < 15; i += 1) {
    const r = buildImpostorRound();
    assert.ok(r);
    assert.equal(r.options.length, 4);
    assert.equal(new Set(r.options.map((o) => o.id)).size, 4);
    assert.ok(r.options.some((o) => o.id === r.impostorId));
  }
});
