import test from "node:test";
import assert from "node:assert/strict";

import { peakScore, poolFor, audioCacheKey } from "../js/pool.js";
import { recordMetric, summarize, getAllStats } from "../js/perf.js";

test("audioCacheKey strips expiring query strings for persistent offline audio cache", () => {
  const url1 = "https://cdns-preview-a.dzcdn.net/stream/c-12345.mp3?hdnea=exp=1799999999~acl=/stream/*";
  const url2 = "https://cdns-preview-a.dzcdn.net/stream/c-12345.mp3?hdnea=exp=1800000000~acl=/stream/*";
  assert.equal(audioCacheKey(url1), "https://cdns-preview-a.dzcdn.net/stream/c-12345.mp3");
  assert.equal(audioCacheKey(url1), audioCacheKey(url2));
});

test("peakScore ranks titans above high-rank non-titans", () => {
  const titan = { title: "Unravel", rank: 100 };
  const other = { title: "Obscure Track", rank: 900000 };
  assert.ok(peakScore(titan) > peakScore(other));
});

test("poolFor filters by era, playability, peak ordering, and cap", () => {
  const songs = [
    { id: "1", title: "Obscure", era: "10s", rank: 10, ok: true },
    { id: "2", title: "Unravel", era: "10s", rank: 500, ok: true },
    { id: "3", title: "Idol", era: "20s", rank: 900, ok: true },
    { id: "4", title: "Missing", era: "10s", rank: 999, ok: false },
  ];
  const res = poolFor({
    songs,
    era: "10s",
    peakOnly: true,
    isPlayable: (s) => s.ok,
    cap: 1,
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, "2");
});

test("perf records metrics and caps ring buffer at 50 samples", () => {
  for (let i = 1; i <= 60; i += 1) {
    recordMetric("test_metric", i);
  }
  const s = summarize("test_metric");
  assert.equal(s.count, 50);
  assert.equal(s.last, 60);
  assert.equal(s.max, 60);
  assert.ok(s.p50 >= 30 && s.p50 <= 40);
  assert.ok(getAllStats().test_metric);
});
