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
export function setMediaSession({ title = "Anime Aux", artist = "", album = "", artworkUrl = "", onPlay, onPause, onNext } = {}) {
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
    navigator.mediaSession.setActionHandler("play", onPlay || null);
    navigator.mediaSession.setActionHandler("pause", onPause || null);
    navigator.mediaSession.setActionHandler("nexttrack", onNext || null);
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

// Smooth short fade-out so stopping/switching tracks doesn't click on car aux.
export function fadeOutAndPause(audio, ms = 110) {
  if (!audio || audio.paused) return;
  const startVol = audio.volume || 1;
  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / ms);
    audio.volume = Math.max(0, startVol * (1 - t));
    if (t < 1 && !audio.paused) {
      requestAnimationFrame(step);
    } else {
      audio.pause();
      audio.volume = startVol;
    }
  }
  requestAnimationFrame(step);
}
