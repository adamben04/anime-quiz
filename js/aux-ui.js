// AUX Party screen controller: road-trip blind rapid-fire buzzer + car scoreboard.
// Designed for zero-reading, giant-button play with friends on aux.

import { pickQuizSong } from "./quiz.js";
import { isPreviewExpired, isSafeMediaUrl, refreshPreviewUrl } from "./api.js";
import { setMediaSession, clearMediaSession, handleTwoStep, haptic, fadeOutAndPause, cancelFade } from "./ui.js";

export function initAux(ctx) {
  const { state, refs } = ctx;
  const audio = refs.quizAudio;

  let currentSong = null;
  let revealed = false;
  let recentIds = [];
  let token = 0;

  function renderPlayers() {
    if (!refs.auxPlayers) return;
    const frag = document.createDocumentFragment();
    state.players.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = "aux-player";

      const name = document.createElement("button");
      name.type = "button";
      name.className = "aux-player-name aux-player-rename";
      name.textContent = p.name;
      name.title = "Tap to rename";
      name.addEventListener("click", () => {
        const next = prompt("Player name:", p.name);
        if (next && next.trim()) {
          p.name = next.trim().slice(0, 12);
          ctx.save();
          renderPlayers();
        }
      });

      const score = document.createElement("span");
      score.className = "aux-player-score";
      score.textContent = String(p.score || 0);

      const plus = document.createElement("button");
      plus.type = "button";
      plus.className = "pill-btn aux-plus";
      plus.textContent = "+1";
      plus.setAttribute("aria-label", `Add point to ${p.name}`);
      plus.addEventListener("click", () => {
        p.score = (p.score || 0) + 1;
        haptic(12);
        ctx.save();
        renderPlayers();
      });

      row.append(name, score, plus);
      frag.appendChild(row);
    });
    refs.auxPlayers.replaceChildren(frag);
    if (refs.auxRemovePlayer) refs.auxRemovePlayer.disabled = state.players.length <= 2;
    if (refs.auxAddPlayer) refs.auxAddPlayer.disabled = state.players.length >= 6;
  }

  function updateUI() {
    const hasSong = Boolean(currentSong);
    const playing = !audio.paused && hasSong && ctx.isActiveScreen("arena-aux");
    refs.auxWave?.classList.toggle("is-playing", playing);
    refs.auxStage?.classList.toggle("is-playing", playing);
    refs.auxPlayBtn.textContent = playing ? "❚❚ PAUSE" : "▶ PLAY";
    refs.auxRevealBtn.hidden = !hasSong || revealed;
    refs.auxNextBtn.hidden = !revealed;
    refs.auxAnswer.hidden = !revealed;
    refs.auxMystery.hidden = revealed;
    if (!hasSong) {
      refs.auxMysteryTitle.textContent = "AUX PARTY";
      refs.auxMysterySub.textContent = "Tap PLAY to drop a random track";
    } else if (!revealed) {
      refs.auxMysteryTitle.textContent = "SHOUT IT!";
      refs.auxMysterySub.textContent = "First to name the song or anime gets +1";
    }
  }

  async function nextTrack(attempts = 0) {
    const myToken = ++token;
    audio.pause();
    revealed = false;
    const rawPool = ctx.playable();
    const pool = ctx.isPeakMode?.() ? rawPool.slice(0, Math.min(100, rawPool.length)) : rawPool;
    if (!pool.length) {
      currentSong = null;
      refs.auxMysteryTitle.textContent = "NO CLIPS";
      refs.auxMysterySub.textContent = "Tap SONGS to add a pack";
      updateUI();
      return;
    }

    const maxRecent = Math.min(40, Math.max(2, Math.floor(pool.length * 0.65)));
    if (recentIds.length > maxRecent) recentIds = recentIds.slice(-maxRecent);
    const song = pickQuizSong(pool, currentSong?.id || null, Math.random, recentIds);
    if (!song) {
      currentSong = null;
      refs.auxMysteryTitle.textContent = "NO CLIPS";
      refs.auxMysterySub.textContent = "Tap SONGS to add a pack";
      updateUI();
      return;
    }
    currentSong = song;
    recentIds.push(song.id);
    if (recentIds.length > maxRecent) recentIds.shift();

    updateUI();
    if (!isSafeMediaUrl(song.previewUrl) || isPreviewExpired(song.previewUrl)) {
      refs.auxMysterySub.textContent = "Loading clip…";
      await refreshPreviewUrl(song);
      if (myToken !== token) return;
      ctx.save({ scope: "songs", debounce: true });
    }
    if (!isSafeMediaUrl(song.previewUrl)) {
      if (attempts < 2) {
        ctx.toast("Skipped unplayable clip");
        return nextTrack(attempts + 1);
      }
      refs.auxMysteryTitle.textContent = "OFFLINE?";
      refs.auxMysterySub.textContent = "Couldn't load clips — tap PLAY to retry";
      updateUI();
      return;
    }

    cancelFade(audio);
    audio.src = song.previewUrl;
    audio.currentTime = 0;
    setMediaSession({
      title: "Blind Track",
      artist: "Anime Aux Party",
      album: "Call out the anime!",
      artworkUrl: "",
      playbackState: "playing",
      onPlay: () => { audio.play().catch(() => {}); updateUI(); },
      onPause: () => { audio.pause(); updateUI(); },
      onNext: () => nextTrack(),
    });
    audio.play().then(updateUI).catch((err) => {
      if (err?.name === "AbortError") return;
      refs.auxMysterySub.textContent = "Tap PLAY to start audio";
      updateUI();
    });
  }

  function togglePlay() {
    if (!currentSong) {
      nextTrack();
      return;
    }
    if (!audio.paused) {
      audio.pause();
    } else {
      audio.play().catch(() => ctx.toast("Tap PLAY again"));
    }
    updateUI();
  }

  function reveal() {
    if (!currentSong) return;
    revealed = true;
    haptic([10, 28, 16]);
    refs.auxAnswerTitle.textContent = currentSong.title;
    refs.auxAnswerMeta.textContent =
      `${currentSong.anime ? `${currentSong.anime} · ` : ""}${currentSong.artist}`;
    setMediaSession({
      title: currentSong.title,
      artist: currentSong.artist || "",
      album: currentSong.anime || "Anime Aux Party",
      artworkUrl: currentSong.artworkUrl || "",
      onPlay: () => { audio.play().catch(() => {}); updateUI(); },
      onPause: () => { audio.pause(); updateUI(); },
      onNext: () => nextTrack(),
    });
    if (currentSong.artworkUrl) {
      refs.auxAnswerArt.src = currentSong.artworkUrl;
      refs.auxAnswerArt.hidden = false;
    } else {
      refs.auxAnswerArt.hidden = true;
      refs.auxAnswerArt.removeAttribute("src");
    }
    updateUI();
  }

  function stop() {
    token += 1;
    fadeOutAndPause(audio, 110);
    clearMediaSession();
    updateUI();
  }

  refs.auxPlayBtn.addEventListener("click", togglePlay);
  refs.auxRevealBtn.addEventListener("click", reveal);
  refs.auxNextBtn.addEventListener("click", nextTrack);
  refs.auxAddPlayer?.addEventListener("click", () => {
    if (state.players.length >= 6) return;
    state.players.push({ name: `P${state.players.length + 1}`, score: 0 });
    ctx.save();
    renderPlayers();
  });
  refs.auxRemovePlayer?.addEventListener("click", () => {
    if (state.players.length <= 2) return;
    state.players.pop();
    ctx.save();
    renderPlayers();
  });
  refs.auxResetScores?.addEventListener("click", (e) => {
    handleTwoStep(e.currentTarget, "Sure?", () => {
      state.players.forEach((p) => { p.score = 0; });
      ctx.save();
      renderPlayers();
      ctx.toast("Scores reset");
    });
  });

  let errorRetriedId = null;
  let errorSkipStreak = 0;

  audio.addEventListener("playing", () => {
    errorSkipStreak = 0;
    errorRetriedId = null;
    updateUI();
  });
  audio.addEventListener("pause", updateUI);
  audio.addEventListener("ended", () => {
    if (ctx.isActiveScreen("arena-aux") && currentSong && !revealed) reveal();
  });
  audio.addEventListener("error", async () => {
    if (!ctx.isActiveScreen("arena-aux") || !currentSong || revealed) return;
    const song = currentSong;
    const myToken = token;
    if (errorRetriedId !== song.id) {
      errorRetriedId = song.id;
      const ok = await refreshPreviewUrl(song);
      if (myToken !== token || currentSong?.id !== song.id) return;
      if (ok) {
        ctx.save({ scope: "songs", debounce: true });
        audio.src = song.previewUrl;
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
    }
    if (myToken !== token || currentSong?.id !== song.id) return;
    if (errorSkipStreak < 3) {
      errorSkipStreak += 1;
      ctx.toast("Skipped dead clip");
      nextTrack();
    }
  });

  renderPlayers();
  updateUI();
  return { nextTrack, stop, renderPlayers };
}
