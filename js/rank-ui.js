// Blind 1–10 Ranking screen controller:
// You're given 10 random songs one at a time and must lock each into slots 1–10
// without knowing what's coming next. Respects shared era + PEAK filters.

import { shuffleArray } from "./util.js";
import { isPreviewExpired, isSafeMediaUrl, refreshPreviewUrl } from "./api.js";
import { setMediaSession, clearMediaSession, haptic, cancelFade } from "./ui.js";

const TOTAL_SLOTS = 10;

export function initRank(ctx) {
  const { refs } = ctx;
  const audio = refs.previewAudio;

  let queue = [];       // remaining songs to rank
  let slots = Array(TOTAL_SLOTS).fill(null); // index 0 = #1, index 9 = #10
  let currentSong = null;
  let token = 0;

  function stopPreview() {
    token += 1;
    cancelFade(audio);
    audio.pause();
    audio.currentTime = 0;
    clearMediaSession();
    updatePlayBtn();
  }

  function updatePlayBtn() {
    if (!refs.rankPlayBtn) return;
    const playing = !audio.paused && Boolean(currentSong) && ctx.isActiveScreen("arena-rank");
    refs.rankPlayBtn.textContent = playing ? "❚❚ PAUSE" : "▶ PLAY";
    refs.rankPlayBtn.setAttribute("aria-pressed", String(playing));
    refs.rankPlayBtn.disabled = !currentSong;
  }

  function renderCurrent() {
    if (!refs.rankCurrentCard) return;
    if (!currentSong) {
      refs.rankCurrentCard.hidden = true;
      return;
    }
    refs.rankCurrentCard.hidden = false;
    refs.rankTitle.textContent = currentSong.title;
    refs.rankAnime.textContent = currentSong.anime || currentSong.artist || "";
    refs.rankArtist.textContent = currentSong.artist || "";
    if (currentSong.artworkUrl) {
      refs.rankArt.src = currentSong.artworkUrl;
      refs.rankArt.hidden = false;
    } else {
      refs.rankArt.hidden = true;
      refs.rankArt.removeAttribute("src");
    }
    updatePlayBtn();
  }

  function renderSlots() {
    if (!refs.rankSlots) return;
    const done = slots.filter(Boolean).length;
    const finished = !currentSong && done > 0;
    if (refs.rankProgressHud) {
      refs.rankProgressHud.textContent = finished ? "DONE" : `${done + 1} / ${TOTAL_SLOTS}`;
    }
    if (refs.rankDoneActions) refs.rankDoneActions.hidden = !finished;

    const frag = document.createDocumentFragment();
    slots.forEach((song, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `rank-slot${song ? " is-filled" : ""}`;
      btn.disabled = Boolean(song) || !currentSong;

      const num = document.createElement("span");
      num.className = "rank-num";
      num.textContent = String(idx + 1);

      const text = document.createElement("span");
      text.className = "rank-slot-text";
      if (song) {
        const t = document.createElement("span");
        t.className = "rank-slot-title";
        t.textContent = song.title;
        const a = document.createElement("span");
        a.className = "rank-slot-anime";
        a.textContent = song.anime || song.artist || "";
        text.append(t, a);
      } else {
        const empty = document.createElement("span");
        empty.className = "rank-slot-empty";
        empty.textContent = "Tap to place";
        text.appendChild(empty);
      }

      btn.append(num, text);
      btn.addEventListener("click", () => placeInSlot(idx));
      frag.appendChild(btn);
    });
    refs.rankSlots.replaceChildren(frag);
  }

  async function togglePlay() {
    if (!currentSong) return;
    const myToken = ++token;
    if (!audio.paused) {
      stopPreview();
      return;
    }
    const song = currentSong;
    if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
      refs.rankPlayBtn.textContent = "…";
      const ok = await refreshPreviewUrl(song);
      if (myToken !== token || currentSong?.id !== song.id) return;
      if (!ok) {
        updatePlayBtn();
        ctx.toast(`No clip for “${song.title}”`);
        return;
      }
      ctx.save({ scope: "songs", debounce: true });
    }
    if (myToken !== token || !ctx.isActiveScreen("arena-rank")) return;
    cancelFade(audio);
    audio.src = song.previewUrl;
    audio.currentTime = 0;
    audio.play().then(() => {
      if (myToken !== token || !ctx.isActiveScreen("arena-rank")) return;
      updatePlayBtn();
      setMediaSession({
        title: song.title,
        artist: song.artist || "",
        album: song.anime || "Blind 1–10 Rank",
        artworkUrl: song.artworkUrl || "",
        playbackState: "playing",
        onPlay: () => { audio.play().catch(() => {}); updatePlayBtn(); },
        onPause: () => { audio.pause(); updatePlayBtn(); },
      });
    }).catch((err) => {
      if (err?.name === "AbortError") return;
      updatePlayBtn();
      ctx.toast("Tap PLAY again");
    });
  }

  function placeInSlot(idx) {
    if (!currentSong || slots[idx]) return;
    stopPreview();
    haptic(14);
    slots[idx] = currentSong;
    currentSong = queue.shift() || null;
    renderCurrent();
    renderSlots();
    if (!currentSong) {
      ctx.toast("Top 10 locked in! Tap COPY to share");
    }
  }

  function startNew() {
    stopPreview();
    const rawPool = ctx.playable();
    if (!rawPool.length) {
      queue = [];
      currentSong = null;
      slots = Array(TOTAL_SLOTS).fill(null);
      renderCurrent();
      renderSlots();
      ctx.toast("No playable songs in this filter");
      return;
    }
    const source = ctx.isPeakMode?.()
      ? rawPool.slice(0, Math.min(80, rawPool.length))
      : rawPool;
    const picked = shuffleArray(source.slice()).slice(0, TOTAL_SLOTS);
    slots = Array(TOTAL_SLOTS).fill(null);
    currentSong = picked.shift() || null;
    queue = picked;
    renderCurrent();
    renderSlots();
  }

  function copyList() {
    const lines = ["My Blind Anime Top 10:"];
    slots.forEach((s, i) => {
      if (!s) return;
      lines.push(`${i + 1}. ${s.title}${s.anime ? ` (${s.anime})` : ""}`);
    });
    const text = lines.join("\n");
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => ctx.toast("Copied Top 10 to clipboard!"))
        .catch(() => ctx.toast("Couldn't copy"));
    } else {
      ctx.toast("Clipboard unavailable");
    }
  }

  refs.rankPlayBtn?.addEventListener("click", togglePlay);
  refs.rankNewBtn?.addEventListener("click", startNew);
  refs.rankAgainBtn?.addEventListener("click", startNew);
  refs.rankCopyBtn?.addEventListener("click", copyList);
  audio.addEventListener("ended", () => {
    if (!ctx.isActiveScreen("arena-rank")) return;
    updatePlayBtn();
  });
  audio.addEventListener("pause", () => {
    if (!ctx.isActiveScreen("arena-rank")) return;
    updatePlayBtn();
  });

  return {
    startNew,
    stopPreview,
    get hasActive() { return Boolean(currentSong) || slots.some(Boolean); },
  };
}
