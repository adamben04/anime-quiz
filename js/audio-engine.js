// Two-element ping-pong AudioEngine:
// Keeps one active <audio> and one pre-buffered standby <audio> so track
// swaps avoid tearing down and re-buffering the active element.

export function computeRandomOffset(durationSec, sliceSec = 15, minSec = 3, rng = Math.random) {
  const dur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 30;
  const maxStart = Math.max(minSec, dur - sliceSec);
  if (maxStart <= minSec) return minSec;
  return Math.round((minSec + rng() * (maxStart - minSec)) * 10) / 10;
}

export function createAudioEngine(primary, standby = null) {
  let active = primary;
  let buffer = standby;
  let bufferedUrl = "";

  function preload(url) {
    if (!buffer || !url || bufferedUrl === url) return;
    try {
      bufferedUrl = url;
      buffer.preload = "auto";
      buffer.src = url;
      buffer.load?.();
    } catch {
      bufferedUrl = "";
    }
  }

  function prepare(url) {
    // If standby already buffered this URL, swap it into active (gapless!).
    if (buffer && url && bufferedUrl === url) {
      const old = active;
      active = buffer;
      buffer = old;
      bufferedUrl = "";
      try { old.pause?.(); } catch { /* ignore */ }
      return { element: active, swapped: true };
    }
    if (active && url && active.src !== url) {
      active.src = url;
    }
    return { element: active, swapped: false };
  }

  function seekWhenReady(el, offsetSec) {
    if (!el || !offsetSec || offsetSec <= 0) return;
    const apply = () => {
      try {
        const target = computeRandomOffset(el.duration || 30, 15, 3);
        el.currentTime = typeof offsetSec === "number" ? Math.min(offsetSec, Math.max(0, (el.duration || 30) - 2)) : target;
      } catch { /* ignore */ }
    };
    if (el.readyState >= 1) apply();
    else el.addEventListener("loadedmetadata", apply, { once: true });
  }

  return {
    get active() { return active; },
    preload,
    prepare,
    seekWhenReady,
  };
}
