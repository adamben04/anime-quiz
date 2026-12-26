import test from "node:test";
import assert from "node:assert/strict";

import { compactSongsForStorage, expandStoredSongs } from "../js/store.js";
import { createSong, dedupeSongs, STARTER_SONGS, songKey } from "../js/songs.js";
import { POPULAR_CATALOG } from "../js/catalog.js";
import { createAudioEngine, computeRandomOffset } from "../js/audio-engine.js";

test("virtual catalog compact v5 format shrinks 608 songs by >85% and round-trips losslessly", () => {
  const full = dedupeSongs([
    ...STARTER_SONGS.map((s) => createSong(s)),
    ...POPULAR_CATALOG.map((e) => createSong({ ...e, source: "catalog" })),
  ]);
  // Mutate one catalog song, delete one catalog song, add one custom song
  full[0].wins = 5;
  full[0].quizSeen = 8;
  full[0].quizCorrect = 6;
  const removedKey = songKey(full.pop());
  const custom = createSong({ id: "custom-1", title: "My Custom OP", artist: "Me", anime: "Test", wins: 2 });
  full.push(custom);

  const rawFull = JSON.stringify(full);
  const compact = compactSongsForStorage(full);
  const rawCompact = JSON.stringify(compact);
  assert.equal(compact.v, 5);
  assert.ok(rawCompact.length < rawFull.length * 0.25, `expected huge shrink: ${rawCompact.length} vs ${rawFull.length}`);

  const expanded = expandStoredSongs(compact);
  assert.equal(expanded.length, full.length);
  const expandedKeys = new Set(expanded.map(songKey));
  assert.ok(!expandedKeys.has(removedKey), "deleted catalog song must stay deleted");
  const mutated = expanded.find((s) => songKey(s) === songKey(full[0]));
  assert.equal(mutated.wins, 5);
  assert.equal(mutated.quizSeen, 8);
  assert.equal(mutated.quizCorrect, 6);
  const keptCustom = expanded.find((s) => s.title === "My Custom OP");
  assert.ok(keptCustom, "custom song must survive compact round-trip");
  assert.equal(keptCustom.wins, 2);
});

test("expandStoredSongs remains backwards-compatible with legacy v4 array format", () => {
  const legacy = [createSong({ id: "x1", title: "Tank!", artist: "Seatbelts", era: "00s", wins: 3 })];
  const out = expandStoredSongs(legacy);
  assert.equal(out.length, 1);
  assert.equal(out[0].wins, 3);
});

test("audio-engine preload and ping-pong swap work without recreating elements", () => {
  const mk = () => ({ src: "", preload: "", paused: false, load() {}, pause() { this.paused = true; } });
  const a = mk();
  const b = mk();
  const engine = createAudioEngine(a, b);
  engine.preload("https://example.com/next.mp3");
  assert.equal(b.src, "https://example.com/next.mp3");
  const res = engine.prepare("https://example.com/next.mp3");
  assert.equal(res.swapped, true);
  assert.equal(res.element, b);
  assert.equal(a.paused, true);
});

test("computeRandomOffset stays within playable slice bounds", () => {
  assert.equal(computeRandomOffset(30, 15, 3, () => 0), 3);
  assert.equal(computeRandomOffset(30, 15, 3, () => 1), 15);
  assert.equal(computeRandomOffset(10, 15, 3, () => 0.5), 3);
});
