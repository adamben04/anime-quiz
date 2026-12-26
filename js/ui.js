// Shared UI primitives: splash flash + toast. DOM only via passed elements.

export function createFlash(overlayEl, titleEl, subEl) {
  let hideTimer = null;
  let showTimer = null;
  return function flash(title, sub = "") {
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    titleEl.textContent = title;
    subEl.textContent = sub;
    overlayEl.classList.add("trigger-flash");
    hideTimer = setTimeout(() => overlayEl.classList.remove("trigger-flash"), 700);
  };
}

export function createToast(toastEl) {
  let hideTimer = null;
  return function toast(message, { sticky = false } = {}) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(hideTimer);
    if (!sticky) {
      hideTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
    }
  };
}

// Two-step confirm without dialogs: first click arms the button
// ("DELETE" -> "SURE?"), a second click within 3.5s confirms.
// Returns true when confirmed (and onConfirm already ran).
const armedTimers = new WeakMap();
export function handleTwoStep(button, armedLabel, onConfirm) {
  if (button.dataset.armed === "1") {
    clearTimeout(armedTimers.get(button));
    button.dataset.armed = "";
    button.textContent = button.dataset.origLabel || button.textContent;
    button.classList.remove("armed");
    onConfirm();
    return true;
  }
  button.dataset.origLabel = button.textContent;
  button.dataset.armed = "1";
  button.textContent = armedLabel;
  button.classList.add("armed");
  armedTimers.set(button, setTimeout(() => {
    button.dataset.armed = "";
    button.textContent = button.dataset.origLabel;
    button.classList.remove("armed");
  }, 3500));
  return false;
}

// Update iPhone lock screen / car head-unit MediaSession safely.
export function setMediaSession({ title = "Anime Aux", artist = "", album = "", artworkUrl = "", playbackState = "", onPlay, onPause, onNext, onPrev } = {}) {
  try {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (typeof MediaMetadata !== "undefined") {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: String(title || "Anime Aux"),
        artist: String(artist || ""),
        album: String(album || "Anime Aux"),
        artwork: artworkUrl ? [{ src: artworkUrl, sizes: "500x500", type: "image/jpeg" }] : [],
      });
    }
    if (playbackState) navigator.mediaSession.playbackState = playbackState;
    navigator.mediaSession.setActionHandler("play", onPlay || null);
    navigator.mediaSession.setActionHandler("pause", onPause || null);
    navigator.mediaSession.setActionHandler("nexttrack", onNext || null);
    navigator.mediaSession.setActionHandler("previoustrack", onPrev || null);
  } catch { /* unsupported browser */ }
}

export function clearMediaSession() {
  try {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (typeof MediaMetadata !== "undefined") navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    for (const action of ["play", "pause", "nexttrack", "previoustrack"]) {
      navigator.mediaSession.setActionHandler(action, null);
    }
  } catch { /* unsupported browser */ }
}

// Subtle tactile haptics where supported (silently ignored on iOS Safari).
export function haptic(pattern = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch { /* ignore */ }
}

// Cancelable per-<audio> fade-out so rapid track/screen switches never let an
// old fade loop mute or pause a newly started track.
const fadeHandles = new WeakMap();

export function cancelFade(audio) {
  if (!audio) return;
  const active = fadeHandles.get(audio);
  if (active) {
    cancelAnimationFrame(active.raf);
    audio.volume = active.baseVol;
    fadeHandles.delete(audio);
  }
}

export function fadeOutAndPause(audio, ms = 100) {
  if (!audio || audio.paused) {
    cancelFade(audio);
    return;
  }
  const existing = fadeHandles.get(audio);
  const baseVol = existing ? existing.baseVol : (audio.volume || 1);
  if (existing) cancelAnimationFrame(existing.raf);
  const startVol = audio.volume || baseVol;
  const start = performance.now();
  const state = { raf: 0, baseVol };
  fadeHandles.set(audio, state);
  function step(now) {
    if (fadeHandles.get(audio) !== state) return;
    const t = Math.min(1, (now - start) / ms);
    audio.volume = Math.max(0, startVol * (1 - t));
    if (t < 1 && !audio.paused) {
      state.raf = requestAnimationFrame(step);
    } else {
      audio.pause();
      audio.volume = baseVol;
      fadeHandles.delete(audio);
    }
  }
  state.raf = requestAnimationFrame(step);
}

// Same-document View Transitions API progressive enhancement.
export function withViewTransition(fn) {
  try {
    if (
      typeof document === "undefined" ||
      typeof document.startViewTransition !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      fn();
      return;
    }
    document.startViewTransition(fn);
  } catch {
    fn();
  }
}

// Screen Wake Lock manager: keeps iPhone dash screen awake during road trips
// and cleanly re-acquires after visibilitychange.
export function createWakeLock() {
  let sentinel = null;
  let wanted = false;
  async function request() {
    wanted = true;
    if (sentinel || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    if (document.visibilityState !== "visible") return;
    try {
      sentinel = await navigator.wakeLock.request("screen");
      sentinel.addEventListener("release", () => { sentinel = null; });
    } catch { sentinel = null; }
  }
  async function release() {
    wanted = false;
    if (!sentinel) return;
    try { await sentinel.release(); } catch { /* ignore */ }
    sentinel = null;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && wanted) request();
  });
  return { request, release };
}
