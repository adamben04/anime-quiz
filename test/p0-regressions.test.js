import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { dedupeSongs, createSong, STARTER_SONGS } from "../js/songs.js";
import { createBracket, vote, undo, serializeBracket, deserializeBracket } from "../js/bracket.js";
import {
  KEY_SONGS, KEY_BRACKET, KEY_META, STORAGE_KEY_V3,
  emptyState, saveState, loadState, eraseAllStorage,
} from "../js/store.js";

function makeMockStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

test("dedupeSongs backfills deezerId, era, rank, source when first copy is blank", () => {
  const blank = createSong({ title: "Gurenge", artist: "LiSA" });
  const rich = createSong({
    title: "Gurenge",
    artist: "LiSA",
    anime: "Demon Slayer",
    era: "10s",
    deezerId: "123456",
    rank: 99999,
    source: "catalog",
    previewUrl: "https://cdns-preview.dzcdn.net/stream/abc.mp3",
  });
  const [merged] = dedupeSongs([blank, rich]);
  assert.equal(merged.deezerId, "123456");
  assert.equal(merged.era, "10s");
  assert.equal(merged.rank, 99999);
  assert.equal(merged.source, "catalog");
  assert.equal(merged.anime, "Demon Slayer");
});

test("bracket undo exposes lastUndoneWinnerId across serialize/deserialize for match and round votes", () => {
  const rng = () => 0.1;
  const b = createBracket(["a", "b", "c", "d"], rng);
  const firstMatch = b.matches[0];
  const expectedFirst = firstMatch.leftId;
  vote(b, 0);
  const restored1 = deserializeBracket(serializeBracket(b));
  assert.equal(undo(restored1), true);
  assert.equal(restored1.lastUndoneWinnerId, expectedFirst);

  // Vote through to champion (round-boundary votes)
  const b2 = createBracket(["a", "b", "c", "d"], rng);
  vote(b2, 0);
  vote(b2, 0);
  const finalMatch = b2.matches[0];
  vote(b2, 1);
  assert.equal(b2.phase, "champion");
  const restored2 = deserializeBracket(serializeBracket(b2));
  assert.equal(undo(restored2), true);
  assert.equal(restored2.phase, "playing");
  assert.equal(restored2.lastUndoneWinnerId, finalMatch.rightId);
});

test("store: multi-scope save persists both songs and bracket, seeded survives empty reload, eraseAllStorage clears prefixes", () => {
  const prev = globalThis.localStorage;
  globalThis.localStorage = makeMockStorage();
  try {
    const s = emptyState();
    s.seeded = true;
    s.songs = [createSong({ id: "s1", title: "Tank!", artist: "Seatbelts", wins: 0 })];
    s.bracket = createBracket(["s1"], () => 0);
    assert.equal(saveState(s, { scope: "all" }), true);

    // Simulate bracket vote mutating winner.wins and saving ["songs", "bracket"]
    s.songs[0].wins = 3;
    assert.equal(saveState(s, { scope: ["songs", "bracket"] }), true);
    const reloaded = loadState();
    assert.equal(reloaded.songs[0].wins, 3);
    assert.equal(reloaded.seeded, true);

    // Clear persists seeded:true with empty songs
    reloaded.songs = [];
    saveState(reloaded, { scope: "all" });
    const afterClear = loadState();
    assert.equal(afterClear.songs.length, 0);
    assert.equal(afterClear.seeded, true);

    // eraseAllStorage removes app & shows keys, keeps unrelated keys
    localStorage.setItem("anime-music-arena.v4.negcache", "{}");
    localStorage.setItem("shows-bracket-v5", "{}");
    localStorage.setItem("unrelated-app-key", "keep");
    assert.equal(eraseAllStorage(), true);
    assert.equal(localStorage.getItem(KEY_SONGS), null);
    assert.equal(localStorage.getItem(KEY_BRACKET), null);
    assert.equal(localStorage.getItem(KEY_META), null);
    assert.equal(localStorage.getItem("anime-music-arena.v4.negcache"), null);
    assert.equal(localStorage.getItem("shows-bracket-v5"), null);
    assert.equal(localStorage.getItem("unrelated-app-key"), "keep");
  } finally {
    globalThis.localStorage = prev;
  }
});

test("store: corrupt v4 songs backs up raw blob without overwriting existing backup and falls back to v3", () => {
  const prev = globalThis.localStorage;
  globalThis.localStorage = makeMockStorage();
  try {
    localStorage.setItem(`${KEY_SONGS}.corrupt-latest`, "ORIGINAL_BACKUP");
    localStorage.setItem(KEY_SONGS, "{not-json");
    localStorage.setItem(STORAGE_KEY_V3, JSON.stringify({
      songs: [{ id: "v3-1", title: "Again", artist: "YUI", era: "00s" }],
      settings: {},
    }));
    const state = loadState();
    assert.equal(state.corruptBackupKey, `${KEY_SONGS}.corrupt-latest`);
    assert.equal(localStorage.getItem(`${KEY_SONGS}.corrupt-latest`), "ORIGINAL_BACKUP");
    assert.equal(state.songs.length, 1);
    assert.equal(state.songs[0].title, "Again");
    assert.equal(localStorage.getItem(STORAGE_KEY_V3), null); // deleted post-migration
  } finally {
    globalThis.localStorage = prev;
  }
});

test("service-worker APP_SHELL covers all local src/href assets in index.html and shows.html", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const sw = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
  const match = sw.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(match, "APP_SHELL array not found in service-worker.js");
  const shell = new Set([...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));

  for (const page of ["index.html", "shows.html"]) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      assert.ok(shell.has(ref), `${page} references ${ref}, which is missing from APP_SHELL`);
    }
  }
});

test("every STARTER_SONGS entry has a valid era", () => {
  const valid = new Set(["00s", "10s", "20s"]);
  for (const s of STARTER_SONGS) {
    assert.ok(valid.has(s.era), `starter song "${s.title}" missing valid era: ${s.era}`);
  }
});

test("songsToCSV neutralizes spreadsheet formula injection", async () => {
  const { songsToCSV } = await import("../js/songs.js");
  const csv = songsToCSV([createSong({ title: "=CMD|' /C calc'!A0", artist: "+1", anime: "@evil" })]);
  assert.ok(csv.includes("'=CMD"), "leading = should be prefixed with '");
  assert.ok(csv.includes("'+1"), "leading + should be prefixed with '");
  assert.ok(csv.includes("'@evil"), "leading @ should be prefixed with '");
});

test("createSong coerces numeric strings and clips oversized fields", () => {
  const s = createSong({
    title: "A".repeat(250),
    artist: "B".repeat(200),
    anime: "C".repeat(200),
    wins: "7",
    quizSeen: "12",
    quizCorrect: "9",
    rank: "500000",
    matchScore: "88",
  });
  assert.equal(s.title.length, 160);
  assert.equal(s.artist.length, 120);
  assert.equal(s.anime.length, 120);
  assert.equal(s.wins, 7);
  assert.equal(s.quizSeen, 12);
  assert.equal(s.quizCorrect, 9);
  assert.equal(s.rank, 500000);
  assert.equal(s.matchScore, 88);
});
