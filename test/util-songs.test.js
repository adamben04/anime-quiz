import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeText, fuzzyEquals, formatTimer, weightedPick, levenshtein,
} from "../js/util.js";
import {
  parseSongLine, parseLibraryText, dedupeSongs, createSong,
  coreTitle, songsToCSV, splitCSVLine,
} from "../js/songs.js";

test("normalizeText preserves CJK letters (old regex erased them)", () => {
  assert.equal(normalizeText("残響散歌"), "残響散歌");
  assert.equal(normalizeText("Böhse Onkelz"), "bohse onkelz");
  assert.equal(normalizeText("  Gurenge!! "), "gurenge");
});

test("fuzzyEquals: exact, typo, containment, mismatch", () => {
  assert.equal(fuzzyEquals("gurenge", "Gurenge"), true);
  assert.equal(fuzzyEquals("gurenje", "Gurenge"), true); // 1 typo
  assert.equal(fuzzyEquals("the rumbling", "Rumbling"), true); // containment
  assert.equal(fuzzyEquals("unravel", "Silhouette"), false);
  assert.equal(fuzzyEquals("", "Gurenge"), false);
  assert.equal(fuzzyEquals("sgin", "Sign"), false); // transposition at short length = 2 edits > 1
});

test("levenshtein basics", () => {
  assert.equal(levenshtein("", "abc"), 3);
  assert.equal(levenshtein("kitten", "sitting"), 3);
  assert.equal(levenshtein("same", "same"), 0);
});

test("formatTimer", () => {
  assert.equal(formatTimer(0), "00.00");
  assert.equal(formatTimer(7420), "07.42");
  assert.equal(formatTimer(20000), "20.00");
});

test("weightedPick excludes last id unless singleton", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.notEqual(weightedPick(items, null, "a", () => 0).id, "a");
  assert.equal(weightedPick([{ id: "a" }], null, "a").id, "a");
  assert.equal(weightedPick([], null), null);
});

test("parseSongLine formats", () => {
  const a = parseSongLine("Gurenge - LiSA | Demon Slayer");
  assert.deepEqual([a.title, a.artist, a.anime], ["Gurenge", "LiSA", "Demon Slayer"]);
  const b = parseSongLine("1. Unravel — TK from Ling tosite sigure");
  assert.deepEqual([b.title, b.artist], ["Unravel", "TK from Ling tosite sigure"]);
  const c = parseSongLine("Just A Title");
  assert.equal(c.artist, "Unknown Artist");
  assert.equal(parseSongLine(""), null);
  assert.equal(parseSongLine("# comment"), null);
  const d = parseSongLine("Song - Artist | Anime | Extra");
  assert.equal(d.anime, "Anime | Extra");
});

test("splitCSVLine honors quotes", () => {
  assert.deepEqual(splitCSVLine('"Sign, Pt. 2",FLOW,Naruto'), ["Sign, Pt. 2", "FLOW", "Naruto"]);
  assert.deepEqual(splitCSVLine('a,"b""c",d'), ["a", 'b"c', "d"]);
});

test("parseLibraryText: lines, CSV, headers, skipping", () => {
  const songs = parseLibraryText([
    "title,artist,anime,previewUrl",
    "Gurenge - LiSA | Demon Slayer",
    '"Silhouette",KANA-BOON,Naruto',
    "",
    "# comment",
    "3. Kick Back - Kenshi Yonezu | Chainsaw Man",
    "not a song line with - dashes - everywhere | X",
  ].join("\n"));
  assert.equal(songs.length, 4);
  assert.equal(songs[1].title, "Silhouette");
  assert.equal(songs[1].anime, "Naruto");
});

test("coreTitle strips feat/remaster suffixes", () => {
  assert.equal(coreTitle("Song (feat. Yosh)"), "Song");
  assert.equal(coreTitle("Song (Remastered 2020)"), "Song");
  assert.equal(coreTitle("Song - TV Size"), "Song");
  assert.equal(coreTitle("Brave Shine"), "Brave Shine");
});

test("dedupe: feat variants merge, trackId wins, CJK titles stay distinct", () => {
  const merged = dedupeSongs([
    createSong({ title: "Song (feat. X)", artist: "Artist" }),
    createSong({ title: "Song", artist: "Artist" }),
  ]);
  assert.equal(merged.length, 1);

  const byTrack = dedupeSongs([
    createSong({ title: "Old Title", artist: "Artist", trackId: "42" }),
    createSong({ title: "New Title", artist: "Someone Else", trackId: "42" }),
  ]);
  assert.equal(byTrack.length, 1);

  const cjk = dedupeSongs([
    createSong({ title: "残響散歌", artist: "Aimer" }),
    createSong({ title: "群青", artist: "Aimer" }),
  ]);
  assert.equal(cjk.length, 2, "distinct CJK titles must not collapse");
});

test("CSV export round-trips through parseLibraryText", () => {
  const original = [
    createSong({ title: "Sign, Pt. 2", artist: "FLOW", anime: "Naruto", previewUrl: "https://audio-ssl.itunes.apple.com/x.m4a" }),
    createSong({ title: "Again", artist: "YUI", anime: "FMA" }),
  ];
  const csv = songsToCSV(original);
  const parsed = parseLibraryText(csv);
  assert.equal(parsed.length, 2);
  const sign = parsed.find((s) => s.title.includes("Sign"));
  assert.equal(sign.previewUrl, "https://audio-ssl.itunes.apple.com/x.m4a");
});
