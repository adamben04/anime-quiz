// Quiz screen controller: 4-choice blind listen with REAL shuffle-bag variety,
// clean single-card answer reveal (no messy stacked overlays), and road-trip simplicity.

import {
  RoundTimer, QUIZ_TIME_LIMIT_MS,
  calculatePoints, pickQuizSong, buildChoices,
} from "./quiz.js";
import { formatTimer } from "./util.js";
import { isPreviewExpired, isSafeMediaUrl, refreshPreviewUrl } from "./api.js";
import { setMediaSession, clearMediaSession, haptic, fadeOutAndPause, cancelFade } from "./ui.js";
import { startTimer, endTimer } from "./perf.js";
import { createAudioEngine, computeRandomOffset } from "./audio-engine.js";

export function initQuiz(ctx) {
  const { state, refs } = ctx;
  const audio = refs.quizAudio;
  const stats = state.quizStats;
  if (!Array.isArray(stats.recentSongIds)) stats.recentSongIds = [];

  let phase = "idle"; // idle|loading|playing|paused|revealed|awaiting
  let currentSong = null;
  let choices = null;
  let tickHandle = null;
  let roundToken = 0;
  let preloadedSong = null;
  let preloadingId = null;
  const standbyAudio = typeof Audio !== "undefined" ? new Audio() : null;
  if (standbyAudio) standbyAudio.preload = "auto";
  const engine = createAudioEngine(audio, standbyAudio);
  const timer = new RoundTimer();

  function isFreshClip(s) {
    return s && isSafeMediaUrl(s.previewUrl) && !isPreviewExpired(s.previewUrl);
  }

  function warmAudioAndArt(song) {
    if (!song) return;
    if (song.artworkUrl && typeof Image !== "undefined") {
      const img = new Image();
      img.src = song.artworkUrl;
      img.decode?.().catch(() => {});
    }
    if (isFreshClip(song)) engine.preload(song.previewUrl);
  }

  function preloadNext(pool) {
    if (!pool?.length || preloadingId) return;
    const maxRecent = Math.min(40, Math.max(2, Math.floor(pool.length * 0.65)));
    const freshPool = pool.filter(isFreshClip);
    const pickFrom = freshPool.length >= 2 ? freshPool : pool;
    const candidate = pickQuizSong(pickFrom, stats.lastSongId, Math.random, stats.recentSongIds.slice(-maxRecent));
    if (!candidate || candidate.id === currentSong?.id) return;
    if (isFreshClip(candidate)) {
      preloadedSong = candidate;
      warmAudioAndArt(candidate);
      return;
    }
    preloadingId = candidate.id;
    refreshPreviewUrl(candidate).then((ok) => {
      if (ok && isFreshClip(candidate)) {
        preloadedSong = candidate;
        warmAudioAndArt(candidate);
        ctx.save({ scope: "songs", debounce: true });
      }
    }).catch(() => {}).finally(() => { preloadingId = null; });
  }

  function setStatus(text) {
    refs.quizStatus.textContent = text;
  }

  function renderHud() {
    refs.quizScoreHud.textContent = `${stats.score} PTS`;
    refs.quizStreakHud.textContent = `🔥 ${stats.streak}`;
    refs.quizRoundHud.textContent = stats.round ? `#${stats.round}` : "";
  }

  function updateControls() {
    const playing = phase === "playing" || phase === "loading";
    refs.btnQuizToggle.textContent = playing ? "❚❚ PAUSE" : "▶ PLAY";
    const canAnswer = phase === "playing";
    const canSkip = phase === "playing" || phase === "paused";
    const revealed = phase === "revealed";
    refs.btnQuizSkip.disabled = !canSkip && !revealed;
    refs.btnQuizSkip.textContent = revealed ? "NEXT →" : "SKIP";
    refs.quizChoices.hidden = revealed || !choices;
    refs.quizTimerWrap.hidden = revealed;
    refs.quizChoices.querySelectorAll("button").forEach((b) => { b.disabled = !canAnswer; });
  }

  function clearTicks() {
    if (tickHandle) { cancelAnimationFrame(tickHandle); tickHandle = null; }
  }

  const RING_CIRCUMFERENCE = 2 * Math.PI * 82; // matches r=82 in SVG ring
  if (refs.quizTimerArc) {
    refs.quizTimerArc.style.strokeDasharray = String(RING_CIRCUMFERENCE);
  }
  let lastDigitUpdate = 0;
  let lastColorState = "";

  function updateRingArc(remaining, remainingMs) {
    if (!refs.quizTimerArc) return;
    refs.quizTimerArc.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - remaining));
    const colorState = remainingMs < 5000 ? "danger" : (remainingMs < 10000 ? "warn" : "ok");
    if (colorState !== lastColorState) {
      lastColorState = colorState;
      refs.quizTimerArc.classList.toggle("warn", colorState === "warn");
      refs.quizTimerArc.classList.toggle("danger", colorState === "danger");
      refs.quizTimerBar.classList.toggle("danger", colorState === "danger");
    }
  }

  function startTicking() {
    clearTicks();
    const step = (now) => {
      if (phase !== "playing" || !ctx.isActiveScreen("arena-quiz")) {
        tickHandle = null;
        return;
      }
      const elapsed = timer.elapsed(now);
      const remainingMs = Math.max(0, QUIZ_TIME_LIMIT_MS - elapsed);
      const remaining = remainingMs / QUIZ_TIME_LIMIT_MS;
      refs.quizTimerBar.style.width = `${remaining * 100}%`;
      updateRingArc(remaining, remainingMs);
      if (now - lastDigitUpdate >= 100 || remainingMs === 0) {
        lastDigitUpdate = now;
        refs.quizTimerDigits.textContent = formatTimer(remainingMs);
      }
      if (elapsed >= QUIZ_TIME_LIMIT_MS) {
        tickHandle = null;
        finishStats(false, 0);
        reveal("timeout", 0);
        return;
      }
      tickHandle = requestAnimationFrame(step);
    };
    tickHandle = requestAnimationFrame(step);
  }

  function showTimerReset() {
    timer.reset();
    refs.quizTimerDigits.textContent = formatTimer(QUIZ_TIME_LIMIT_MS);
    refs.quizTimerBar.style.width = "100%";
    refs.quizTimerBar.classList.remove("danger");
    updateRingArc(1, QUIZ_TIME_LIMIT_MS);
  }

  function resetRoundChrome() {
    refs.revealCard.hidden = true;
    refs.revealCard.classList.remove("is-correct", "is-wrong");
    refs.quizChoices.innerHTML = "";
    choices = null;
  }

  function renderChoices() {
    refs.quizChoices.innerHTML = "";
    if (!choices) return;
    choices.options.forEach((opt, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice-btn";
      b.dataset.index = String(i);

      const textWrap = document.createElement("span");
      textWrap.className = "choice-text";

      const label = document.createElement("span");
      label.className = "choice-label";
      label.textContent = opt.title;
      textWrap.appendChild(label);

      if (opt.anime) {
        const anime = document.createElement("span");
        anime.className = "choice-anime";
        anime.textContent = opt.anime;
        textWrap.appendChild(anime);
      }

      b.appendChild(textWrap);
      b.addEventListener("click", () => answerChoice(i));
      refs.quizChoices.appendChild(b);
    });
  }

  async function ensurePlayable(token) {
    let pool = ctx.playable();
    if (pool.length === 0) {
      setStatus("Finding clips…");
      await ctx.autoResolve({ silent: true });
      if (token !== roundToken) return null;
      pool = ctx.playable();
    }
    if (pool.length === 0) {
      phase = "idle";
      setStatus("No clips ready — tap SONGS");
      updateControls();
      return null;
    }
    return pool;
  }

  async function startRound(attempts = 0) {
    const token = ++roundToken;
    clearTicks();
    audio.pause();
    resetRoundChrome();
    showTimerReset();
    phase = "loading";
    updateControls();

    const rawPool = await ensurePlayable(token);
    if (!rawPool || token !== roundToken) return;
    const pool = ctx.isPeakMode?.() ? rawPool.slice(0, Math.min(100, rawPool.length)) : rawPool;

    const maxRecent = Math.min(40, Math.max(2, Math.floor(pool.length * 0.65)));
    if (stats.recentSongIds.length > maxRecent) {
      stats.recentSongIds = stats.recentSongIds.slice(-maxRecent);
    }

    // Use already-warmed song when it's still in the current pool; otherwise prefer fresh clips.
    const poolIds = new Set(pool.map((s) => s.id));
    let song = null;
    if (preloadedSong && poolIds.has(preloadedSong.id) && isFreshClip(preloadedSong) && preloadedSong.id !== stats.lastSongId) {
      song = preloadedSong;
      preloadedSong = null;
    } else {
      preloadedSong = null;
      const freshPool = pool.filter(isFreshClip);
      const pickFrom = freshPool.length >= 2 ? freshPool : pool;
      song = pickQuizSong(pickFrom, stats.lastSongId, Math.random, stats.recentSongIds);
    }
    if (!song) {
      phase = "idle";
      setStatus("No clips ready — tap SONGS");
      updateControls();
      return;
    }

    // Show choices right away so the screen never sits blank while loading audio.
    choices = buildChoices(song, pool);
    if (song.artworkUrl) {
      const preloadImg = new Image();
      preloadImg.src = song.artworkUrl;
      preloadImg.decode?.().catch(() => {});
      refs.revealArt.src = song.artworkUrl;
    }
    renderChoices();

    if (!isFreshClip(song)) {
      setStatus("Loading clip…");
      await refreshPreviewUrl(song);
      if (token !== roundToken) return;
      ctx.save({ scope: "songs", debounce: true });
    }
    if (!isSafeMediaUrl(song.previewUrl)) {
      if (attempts < 2) {
        ctx.toast("Skipped unplayable clip");
        return startRound(attempts + 1);
      }
      phase = "idle";
      setStatus("Couldn't load clips — check connection");
      updateControls();
      return;
    }

    currentSong = song;
    stats.lastSongId = song.id;
    stats.recentSongIds.push(song.id);
    if (stats.recentSongIds.length > maxRecent) stats.recentSongIds.shift();
    stats.round += 1;
    song.quizSeen = (song.quizSeen || 0) + 1;
    ctx.save({ scope: ["songs", "meta"] });

    renderHud();
    setStatus("Listening…");
    updateControls();
    // Kick off prefetch for the NEXT round while this one plays.
    preloadNext(pool);

    cancelFade(audio);
    audio.src = song.previewUrl;
    const isRand = Boolean(state.settings.randomClipOffset);
    if (isRand) {
      engine.seekWhenReady(audio, computeRandomOffset(30, 15, 3));
    } else {
      audio.currentTime = 0;
    }
    setMediaSession({
      title: "Mystery Track",
      artist: "Anime Aux Quiz",
      album: "Guess the song!",
      artworkUrl: "",
      playbackState: "playing",
      onPlay: () => audio.play().catch(() => {}),
      onPause: () => audio.pause(),
      onNext: () => skipOrNext(),
    });
    const tapAt = startTimer();
    audio.play().then(() => {
      if (token !== roundToken || !ctx.isActiveScreen("arena-quiz")) return;
      endTimer("quiz_tap_to_audio_ms", tapAt);
      if (phase === "loading" || phase === "awaiting") onPlaying();
    }).catch((err) => {
      if (token !== roundToken || err?.name === "AbortError") return;
      phase = "awaiting";
      setStatus("Tap PLAY");
      updateControls();
    });
  }

  function onPlaying() {
    if (!ctx.isActiveScreen("arena-quiz")) return;
    if (phase === "playing" && tickHandle) return;
    if (phase !== "loading" && phase !== "paused" && phase !== "awaiting" && phase !== "playing") return;
    phase = "playing";
    timer.start(performance.now());
    setStatus("Name it");
    startTicking();
    updateControls();
  }

  function onPause() {
    if (!ctx.isActiveScreen("arena-quiz")) return;
    // Ignore synthetic pause events fired while switching audio.src during loading.
    if (phase === "playing" && audio.paused) {
      timer.pause(performance.now());
      phase = "paused";
      setStatus("Paused");
      clearTicks();
      updateControls();
    }
  }

  function togglePlay() {
    if (phase === "revealed") {
      startRound();
      return;
    }
    if (phase === "idle" || phase === "awaiting") {
      if (currentSong && (phase === "awaiting" || audio.src)) {
        const token = roundToken;
        phase = "loading";
        audio.play().then(() => {
          if (token === roundToken && ctx.isActiveScreen("arena-quiz")) onPlaying();
        }).catch(() => {
          phase = "awaiting";
          setStatus("Tap PLAY");
          updateControls();
        });
        updateControls();
        return;
      }
      startRound();
      return;
    }
    if (phase === "playing" || phase === "loading") {
      audio.pause();
      if (phase === "loading") {
        phase = "paused";
        setStatus("Paused");
        clearTicks();
        updateControls();
      }
      return;
    }
    if (phase === "paused") {
      const token = roundToken;
      phase = "loading";
      audio.play().then(() => {
        if (token === roundToken && ctx.isActiveScreen("arena-quiz")) onPlaying();
      }).catch(() => {
        phase = "paused";
        setStatus("Tap PLAY");
        updateControls();
      });
      updateControls();
    }
  }

  function finishStats(correct, points) {
    if (phase === "revealed") return;
    stats.total += 1;
    if (correct) {
      stats.correct += 1;
      stats.streak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      stats.score += points;
      if (currentSong) currentSong.quizCorrect = (currentSong.quizCorrect || 0) + 1;
    } else {
      stats.streak = 0;
    }
    renderHud();
    ctx.save();
  }

  function answerChoice(index) {
    if (!currentSong || !choices || (phase !== "playing" && phase !== "paused")) return;
    const elapsed = timer.elapsed(performance.now());
    const picked = choices.options[index];
    const correct = picked && picked.id === currentSong.id;
    const basePoints = correct ? calculatePoints(elapsed, stats.streak) : 0;
    const points = correct && state.settings.randomClipOffset ? Math.round(basePoints * 1.5) : basePoints;
    finishStats(correct, points);
    reveal(correct ? "correct" : "wrong", points);
  }

  function skipOrNext() {
    if (phase === "revealed") {
      startRound();
      return;
    }
    if (!currentSong || (phase !== "playing" && phase !== "paused")) return;
    finishStats(false, 0);
    reveal("skip", 0);
  }

  function reveal(kind, points) {
    if (!currentSong || phase === "revealed") return;
    phase = "revealed";
    roundToken += 1;
    clearTicks();
    timer.pause(performance.now());
    fadeOutAndPause(audio, 110);
    haptic(kind === "correct" ? [12, 35, 18] : 22);

    const song = currentSong;
    const isCorrect = kind === "correct";
    const headline = isCorrect ? `CORRECT · +${points}`
      : kind === "wrong" ? "MISSED"
      : kind === "skip" ? "SKIPPED" : "TIME'S UP";

    refs.revealCard.classList.toggle("is-correct", isCorrect);
    refs.revealCard.classList.toggle("is-wrong", !isCorrect);
    refs.revealHeadline.textContent = headline;
    refs.revealTitle.textContent = song.title;
    refs.revealMeta.textContent =
      `${song.anime ? `${song.anime} · ` : ""}${song.artist}`;
    setMediaSession({
      title: song.title,
      artist: song.artist || "",
      album: song.anime || "Anime Aux Quiz",
      artworkUrl: song.artworkUrl || "",
      playbackState: "paused",
      onNext: () => startRound(),
    });
    refs.revealPoints.textContent = isCorrect
      ? `Streak ${stats.streak} · Best ${stats.bestStreak}`
      : `Score ${stats.score}`;

    if (song.artworkUrl) {
      refs.revealArt.src = song.artworkUrl;
      refs.revealArt.hidden = false;
    } else {
      refs.revealArt.hidden = true;
      refs.revealArt.removeAttribute("src");
    }
    refs.revealCard.hidden = false;
    ctx.announce(`${headline}: ${song.title}${song.anime ? ` from ${song.anime}` : ""}`);
    refs.revealHeadline.tabIndex = -1;
    refs.revealHeadline.focus?.({ preventScroll: true });
    ctx.save({ scope: "meta" });
    updateControls();
  }

  function stop() {
    roundToken += 1;
    clearTicks();
    timer.pause(performance.now());
    fadeOutAndPause(audio, 110);
    clearMediaSession();
    if (phase === "playing" || phase === "paused" || phase === "loading") {
      phase = "idle";
    }
    updateControls();
  }

  function pauseForVisibility() {
    if (phase === "playing") audio.pause();
  }

  let errorRetriedId = null;
  let errorSkipStreak = 0;

  audio.addEventListener("playing", () => {
    errorSkipStreak = 0;
    errorRetriedId = null;
    onPlaying();
  });
  audio.addEventListener("pause", onPause);
  audio.addEventListener("ended", () => {
    if (phase === "playing" || phase === "paused") { finishStats(false, 0); reveal("timeout", 0); }
  });
  audio.addEventListener("error", async () => {
    if (!ctx.isActiveScreen("arena-quiz")) return;
    if (phase !== "loading" && phase !== "playing") return;
    const song = currentSong;
    if (!song) return;
    // Try refreshing the expiring Deezer URL once before skipping.
    if (errorRetriedId !== song.id) {
      errorRetriedId = song.id;
      const myToken = roundToken;
      setStatus("Refreshing clip…");
      const ok = await refreshPreviewUrl(song);
      if (myToken !== roundToken || currentSong?.id !== song.id) return;
      if (ok) {
        ctx.save({ debounce: true });
        audio.src = song.previewUrl;
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
    }
    // Auto-skip to a healthy track (capped so offline doesn't loop forever).
    if (errorSkipStreak < 3) {
      errorSkipStreak += 1;
      ctx.toast("Skipped dead clip");
      startRound();
      return;
    }
    phase = "idle";
    setStatus("Clip failed — tap PLAY");
    updateControls();
  });

  refs.btnQuizToggle.addEventListener("click", togglePlay);
  refs.btnQuizSkip.addEventListener("click", skipOrNext);

  renderHud();
  updateControls();
  showTimerReset();

  return {
    renderHud, startRound, stop, togglePlay, skip: skipOrNext,
    answerChoice, pauseForVisibility,
    get phase() { return phase; },
    get currentSong() { return currentSong; },
  };
}
