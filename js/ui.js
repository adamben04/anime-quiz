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
