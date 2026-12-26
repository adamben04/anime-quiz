import { test } from "node:test";
import assert from "node:assert/strict";
import { POPULAR_CATALOG, CATALOG_ERAS, VISIBLE_ERAS } from "../js/catalog.js";
import { dedupeSongs, createSong, songKey, STARTER_SONGS } from "../js/songs.js";
import { normalizeText } from "../js/util.js";

test("catalog is large, well-formed, and duplicate-free", () => {
  assert.ok(POPULAR_CATALOG.length >= 40, `only ${POPULAR_CATALOG.length} entries`);
  const seen = new Set();
  for (const e of POPULAR_CATALOG) {
    assert.ok(e.title && e.artist && e.anime, `incomplete entry: ${JSON.stringify(e)}`);
    assert.ok(CATALOG_ERAS.includes(e.era), `bad era ${e.era} for ${e.title}`);
    const key = songKey(createSong(e));
    assert.ok(!seen.has(key), `duplicate catalog entry: ${e.title} - ${e.artist}`);
    seen.add(key);
  }
});

test("catalog spans multiple eras and franchises", () => {
  const eras = new Set(POPULAR_CATALOG.map((e) => e.era));
  // eras now: all, 10s, 20s (no 90s per new design)
  assert.ok(eras.has("10s"), "missing 10s era");
  assert.ok(eras.has("20s"), "missing 20s era");
  // check at least 3 distinct franchises
  const franchises = new Set(POPULAR_CATALOG.map((e) => e.anime));
  assert.ok(franchises.size >= 15, `only ${franchises.size} franchises`);
});

test("catalog entries merge cleanly into a library (dedupe-safe)", () => {
  const starter = STARTER_SONGS.map((s) => createSong(s));
  const catalog = POPULAR_CATALOG.map((e) => createSong(e));
  const merged = dedupeSongs(starter.concat(catalog));
  const keys = new Set(merged.map((s) => songKey(s)));
  assert.equal(keys.size, merged.length, "duplicate keys after merge");
  const overlap = starter.length + catalog.length - merged.length;
  assert.ok(overlap < 15, `suspiciously high overlap (${overlap}) - catalog should extend the starter pack`);
  assert.ok(normalizeText(merged[0].title).length > 0);
});

test("catalog includes current mega-hits alongside 2010s", () => {
  const titles = new Set(POPULAR_CATALOG.map((e) => normalizeText(e.title)));
  for (const t of ["idol", "yusha", "otonoke", "specialz", "guren no yumiya", "blue bird"]) {
    assert.ok(titles.has(t), `missing popular entry: ${t}`);
  }
});

test("deezer index has valid non-null numeric track IDs", async () => {
  const { DEEZER_INDEX } = await import("../js/deezer-index.js");
  const entries = Object.entries(DEEZER_INDEX);
  assert.ok(entries.length >= 400, `too few index entries: ${entries.length}`);
  for (const [key, val] of entries) {
    assert.ok(Array.isArray(val) && /^\d+$/.test(String(val[0])), `bad deezerId for ${key}: ${JSON.stringify(val)}`);
  }
  assert.equal(DEEZER_INDEX["you say run::yuki hayashi"]?.[0], "3784510672");
  assert.equal(DEEZER_INDEX["haru::yorushika"]?.[0], "2595471032");
  assert.equal(DEEZER_INDEX["hikaru nara::goose house"]?.[0], "976093942");
  assert.equal(DEEZER_INDEX["orange::7"]?.[0], "976030142");
});

test("createSong preserves era, deezerId, rank, and source across reloads", () => {
  const s = createSong({ title: "Gurenge", artist: "LiSA", anime: "Demon Slayer", era: "10s", deezerId: "12345", rank: 692192, source: "catalog" });
  assert.equal(s.era, "10s");
  assert.equal(s.deezerId, "12345");
  assert.equal(s.rank, 692192);
  assert.equal(s.source, "catalog");
});