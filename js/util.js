// Pure helpers: no DOM access, safe to import from Node tests.

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function makeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function shuffleArray(items, rng = Math.random) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function tokenize(value) {
  const n = normalizeText(value);
  return n ? n.split(" ") : [];
}

export function levenshtein(a, b) {
  const s = String(a || ""), t = String(b || "");
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  let cur = new Array(t.length + 1);
  for (let i = 1; i <= s.length; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[t.length];
}

// Fuzzy equality for typed quiz guesses: exact normalized match, small typo
// tolerance scaled by length, or one side containing the other.
export function fuzzyEquals(guess, target) {
  const g = normalizeText(guess);
  const t = normalizeText(target);
  if (!g || !t) return false;
  if (g === t) return true;
  const shorter = Math.min(g.length, t.length);
  if (shorter >= 4 && (t.includes(g) || g.includes(t))) return true;
  const longer = Math.max(g.length, t.length);
  const maxDist = longer <= 5 ? 1 : longer <= 12 ? 2 : 3;
  if (Math.abs(g.length - t.length) <= maxDist) {
    return levenshtein(g, t) <= maxDist;
  }
  return false;
}

export function formatTimer(ms) {
  const clamped = Math.max(0, ms);
  const sec = Math.floor(clamped / 1000);
  const centi = Math.floor((clamped % 1000) / 10);
  return `${String(sec).padStart(2, "0")}.${String(centi).padStart(2, "0")}`;
}

// Weighted random pick. excludeId is skipped unless it is the only item.
export function weightedPick(items, weightFn, excludeId = null, rng = Math.random) {
  if (!items.length) return null;
  const pool = items.length > 1 && excludeId
    ? items.filter((i) => i.id !== excludeId)
    : items;
  if (pool.length === 1) return pool[0];
  const weights = pool.map((i) => Math.max(0.01, weightFn ? weightFn(i) : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function downloadFile(filename, content, mime = "application/octet-stream") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
