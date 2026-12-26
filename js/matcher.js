// iTunes candidate scoring. Pure: takes podcast-shaped result objects
// ({trackName, artistName, previewUrl, artworkUrl, trackId}) and a song,
// returns the best acceptably-matching result or null.
//
// The old matcher accepted ANY result with a previewUrl (bestScore started
// at -1), so karaoke/live/cover versions - or outright wrong songs - got
// silently mapped. This one requires a real title match and penalizes
// wrong-version variants.

import { normalizeText, tokenize } from "./util.js";
import { coreTitle } from "./songs.js";

export const MIN_MATCH_SCORE = 55;

const PENALTIES = [
  { re: /\bkaraoke\b/i, pts: 60 },
  { re: /\binstrumental\b/i, pts: 50 },
  { re: /\b8[-\s]?bit\b/i, pts: 45 },
  { re: /\blofi\b/i, pts: 40 },
  { re: /\blive\b/i, pts: 35 },
  { re: /\bremix\b/i, pts: 30 },
  { re: /\bsped up\b|\bslowed\b/i, pts: 30 },
  { re: /\banniversary\s*ver/i, pts: 35 },
  { re: /\bpiano\b.*\bversion\b|\bacoustic\b/i, pts: 15 },
  { re: /\bcover\b|\bmetal\b|\bparody\b|\btribute\b/i, pts: 30 },
];

export function versionPenalty(result) {
  const hay = `${result?.trackName || ""} ${result?.collectionName || ""} ${result?.artistName || ""}`;
  let pts = 0;
  for (const p of PENALTIES) if (p.re.test(hay)) pts += p.pts;
  return pts;
}

function tokenOverlap(aTokens, bTokens) {
  if (!aTokens.length || !bTokens.length) return 0;
  const b = new Set(bTokens);
  const hits = aTokens.filter((t) => b.has(t)).length;
  return hits / Math.max(aTokens.length, bTokens.length);
}

export function scoreCandidate(song, result) {
  const wantTitle = normalizeText(coreTitle(song.title));
  const gotTitle = normalizeText(coreTitle(result.trackName || ""));
  const wantArtist = normalizeText(song.artist || "");
  const gotArtist = normalizeText(result.artistName || "");

  let titleScore = 0;
  if (wantTitle && gotTitle && gotTitle === wantTitle) titleScore = 55;
  else if (gotTitle && wantTitle && (gotTitle.includes(wantTitle) || wantTitle.includes(gotTitle))) titleScore = 35;
  else titleScore = Math.round(tokenOverlap(tokenize(wantTitle), tokenize(gotTitle)) * 35);

  let artistScore = 0;
  if (gotArtist && gotArtist === wantArtist) artistScore = 30;
  else if (gotArtist && wantArtist && (gotArtist.includes(wantArtist) || wantArtist.includes(gotArtist))) artistScore = 15;
  else artistScore = Math.round(tokenOverlap(tokenize(wantArtist), tokenize(gotArtist)) * 15);

  const score = titleScore + artistScore - versionPenalty(result);
  return { score, titleScore, artistScore };
}

// Returns { result, score } for the best acceptable result, else null.
export function pickBestPreview(song, results, isSafe = () => true) {
  const hasWantedArtist = Boolean(song?.artist && song.artist.toLowerCase() !== "unknown artist");
  let best = null;
  for (const result of results || []) {
    const url = result.previewUrl || "";
    if (!url || !isSafe(url)) continue;
    const { score, titleScore, artistScore } = scoreCandidate(song, result);
    if (score < MIN_MATCH_SCORE || titleScore < 30) continue;
    // Never accept a completely wrong artist (covers, music-box, unrelated tracks with same title).
    if (hasWantedArtist && artistScore < 10) continue;
    if (!best || score > best.score) best = { result, score };
  }
  return best;
}

// Queries to try, most specific first. Caller stops at the first hit.
export function previewQueries(song) {
  const title = coreTitle(song.title);
  const artist = String(song.artist || "").split(/\s+(?:feat\.?|&)\s+/i)[0].split(",")[0].trim();
  const queries = [];
  const push = (q) => { if (q && !queries.includes(q)) queries.push(q); };
  if (title && artist && artist.toLowerCase() !== "unknown artist") push(`${title} ${artist}`);
  push(title);
  if (artist && artist.toLowerCase() !== "unknown artist") push(`${artist} ${title}`);
  return queries;
}
