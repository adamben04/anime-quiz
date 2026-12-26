// Lightweight performance telemetry (zero dependencies, ring-buffered).

const MAX_SAMPLES = 50;
const samples = Object.create(null);

export function recordMetric(name, ms) {
  if (!Number.isFinite(ms) || ms < 0) return;
  let arr = samples[name];
  if (!arr) { arr = []; samples[name] = arr; }
  arr.push(Math.round(ms * 10) / 10);
  if (arr.length > MAX_SAMPLES) arr.shift();
}

export function startTimer() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function endTimer(name, startedAt) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const elapsed = Math.max(0, now - startedAt);
  recordMetric(name, elapsed);
  return elapsed;
}

export function summarize(name) {
  const arr = samples[name];
  if (!arr || !arr.length) return null;
  const sorted = arr.slice().sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return { count: sorted.length, last: arr[arr.length - 1], p50, p95, max: sorted[sorted.length - 1] };
}

export function getAllStats() {
  const out = {};
  for (const k of Object.keys(samples)) out[k] = summarize(k);
  return out;
}
