import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeApplePlaylistUrl, extractSongsFromApplePage,
  isSafeMediaUrl, upscaleArtwork, cleanExtractedText,
  extractSongsFromAppleMirrorMarkdown,
} from "../js/api.js";

test("normalizeApplePlaylistUrl", () => {
  assert.equal(
    normalizeApplePlaylistUrl("https://music.apple.com/us/playlist/anime/pl.u-abc123?ls=1"),
    "https://music.apple.com/us/playlist/anime/pl.u-abc123"
  );
  assert.equal(normalizeApplePlaylistUrl("music.apple.com/jp/playlist/x/pl.1"), "https://music.apple.com/jp/playlist/x/pl.1");
  assert.equal(normalizeApplePlaylistUrl("https://example.com/playlist/x"), null);
  assert.equal(normalizeApplePlaylistUrl("https://music.apple.com/us/album/x"), null);
  assert.equal(normalizeApplePlaylistUrl(""), null);
});

test("isSafeMediaUrl allowlist", () => {
  assert.equal(isSafeMediaUrl("https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a"), true);
  assert.equal(isSafeMediaUrl("https://is1-ssl.mzstatic.com/image/thumb/x.jpg"), true);
  assert.equal(isSafeMediaUrl("https://cdnt-preview.dzcdn.net/api/1/1/x.mp3"), true);
  assert.equal(isSafeMediaUrl("https://cdn-images.dzcdn.net/images/cover/x/500x500.jpg"), true);
  assert.equal(isSafeMediaUrl("http://audio-ssl.itunes.apple.com/x.m4a"), false);
  assert.equal(isSafeMediaUrl("https://evil-itunes.apple.com.evil.com/x.m4a"), false);
  assert.equal(isSafeMediaUrl("not a url"), false);
  assert.equal(isSafeMediaUrl(""), false);
});

test("upscaleArtwork rewrites 100x100 to 600x600", () => {
  assert.equal(
    upscaleArtwork("https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg"),
    "https://is1-ssl.mzstatic.com/image/thumb/Music/600x600bb.jpg"
  );
  assert.equal(upscaleArtwork(""), "");
});

test("cleanExtractedText unescapes", () => {
  assert.equal(cleanExtractedText('Gurenge \\"live\\"'), 'Gurenge "live"');
  assert.equal(cleanExtractedText("Tom &amp; Jerry"), "Tom & Jerry");
});

test("extractSongsFromApplePage: JSON-LD preferred, no junk union", () => {
  const page = `<html><body>
    <script type="application/ld+json">{"@type":"ItemList","itemListElement":[
      {"@type":"MusicRecording","trackName":"Gurenge","artistName":"LiSA"},
      {"@type":"MusicRecording","trackName":"Unravel","artistName":"TK from Ling tosite sigure"}
    ]}</script>
    <script>var related = {"trackName":"SHOULD NOT APPEAR","artistName":"Junk"};</script>
  </body></html>`;
  const songs = extractSongsFromApplePage(page);
  assert.equal(songs.length, 2);
  assert.equal(songs[0].title, "Gurenge");
  assert.ok(!songs.some((s) => s.title.includes("SHOULD NOT")));
});

test("extractSongsFromApplePage: trackName regex fallback", () => {
  const page = `<div>{"trackName":"Silhouette","artistName":"KANA-BOON","kind":"song"}</div>`;
  const songs = extractSongsFromApplePage(page);
  assert.deepEqual(songs.map((s) => s.title), ["Silhouette"]);
});

test("extractSongsFromAppleMirrorMarkdown pairs song+artist links", () => {
  const md = [
    "[Gurenge](https://music.apple.com/us/song/gurenge/1)",
    "[LiSA](https://music.apple.com/us/artist/lisa/2)",
    "[Unravel](https://music.apple.com/us/song/unravel/3)",
    "[TK from Ling tosite sigure](https://music.apple.com/us/artist/tk/4)",
  ].join("\n");
  const songs = extractSongsFromAppleMirrorMarkdown(md);
  assert.equal(songs.length, 2);
  assert.equal(songs[1].artist, "TK from Ling tosite sigure");
});

test("extractSongsFromApplePage: mirror used when no JSON-LD/regex", () => {
  const md = "[Kick Back](https://music.apple.com/us/song/kick-back/9)\n[Kenshi Yonezu](https://music.apple.com/us/artist/kenshi/9)";
  const songs = extractSongsFromApplePage(md);
  assert.equal(songs.length, 1);
  assert.equal(songs[0].title, "Kick Back");
});
