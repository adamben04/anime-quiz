"use strict";

const STORAGE_KEY = "anime-music-arena.v2";
const DEFAULT_PLAYLIST_URL = "https://music.apple.com/us/playlist/anime/pl.u-EdAVkGeIDdvKmBm";
const AUTO_PREVIEW_RESOLVE_LIMIT = 40;
const DEFAULT_PLAYLIST_SNAPSHOT = [
  {
    title: "The Rumbling",
    artist: "SiM",
    previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/1f/9c/94/1f9c9488-e22b-37ee-0f87-11f8b8323c27/mzaf_4189924617030195397.plus.aac.p.m4a"
  },
  { title: "Duvet", artist: "bôa" },
  { title: "scaPEGoat (feat. Yosh)", artist: "SawanoHiroyuki[nZk]" },
  { title: "Deep in Abyss (Anime Intro Version)", artist: "Miyu Tomita, Mariya Ise" },
  { title: "Sincerely", artist: "TRUE" },
  { title: "more than words", artist: "Hitsujibungaku" },
  { title: "Brave Shine", artist: "Aimer" },
  {
    title: "Unravel",
    artist: "TK from Ling tosite sigure",
    previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/35/f4/2d/35f42dd9-abe9-161c-8eac-99dd348f99e6/mzaf_5386318182593403976.plus.aac.p.m4a"
  },
  { title: "Crossing Field", artist: "LiSA" },
  { title: "Spiral \"Mushoku Tensei: Jobless Reincarnation\"", artist: "Romix" },
  { title: "Sign", artist: "FLOW" },
  { title: "Colors", artist: "FLOW" },
  { title: "Silhouette", artist: "KANA-BOON" },
  { title: "Kaikai Kitan", artist: "Eve" },
  { title: "Kick Back", artist: "Kenshi Yonezu" },
  { title: "Gurenge", artist: "LiSA" }
];
const QUIZ_TIME_LIMIT_MS = 20000;
const APPLE_FETCH_TIMEOUT_MS = 10000;
const ITUNES_FETCH_TIMEOUT_MS = 9000;
const SAFE_MEDIA_HOSTS = [
  "audio-ssl.itunes.apple.com",
  "audio-ssl.itunes.apple.com.akadns.net",
  "audio.itunes.apple.com",
  "is1-ssl.mzstatic.com",
  "is2-ssl.mzstatic.com",
  "is3-ssl.mzstatic.com",
  "is4-ssl.mzstatic.com",
  "is5-ssl.mzstatic.com",
  "is1.mzstatic.com",
  "is2.mzstatic.com",
  "is3.mzstatic.com",
  "is4.mzstatic.com",
  "is5.mzstatic.com"
];

const state = {
  activeScreen: "arena-bracket",
  songs: [],
  bracket: {
    tournament: 0,
    matches: [],
    matchIndex: 0,
    nextRound: [],
    roundSlots: 0,
    byeCount: 0,
    championTimer: null,
    previewSide: null,
    resolvingSide: null
  },
  quiz: {
    phase: "idle",
    currentSong: null,
    startedAt: 0,
    timerHandle: null,
    revealHandle: null,
    round: 0,
    streak: 0,
    score: 0,
    lastSongId: null,
    userUnlocked: false,
    elapsedBeforePause: 0
  },
  library: {
    resolving: false,
    statusText: "Paste songs or import from Apple."
  }
};

const refs = {
  screens: Array.from(document.querySelectorAll(".screen")),
  navItems: Array.from(document.querySelectorAll(".nav-item")),

  bracketRoundHud: document.getElementById("bracket-round-hud"),
  bracketMatchHud: document.getElementById("bracket-match-hud"),
  leftPanel: document.getElementById("left-panel"),
  rightPanel: document.getElementById("right-panel"),
  leftPreviewToggle: document.getElementById("left-preview-toggle"),
  rightPreviewToggle: document.getElementById("right-preview-toggle"),
  leftSong: document.getElementById("song-alpha-txt"),
  rightSong: document.getElementById("song-beta-txt"),
  leftAnime: document.getElementById("anime-alpha-txt"),
  rightAnime: document.getElementById("anime-beta-txt"),

  quizStreakHud: document.getElementById("quiz-streak-hud"),
  quizTimerDigits: document.getElementById("live-quiz-digits"),
  quizStatus: document.getElementById("quiz-status"),
  btnQuizToggle: document.getElementById("btn-quiz-toggle"),
  btnQuizKnow: document.getElementById("btn-quiz-know"),
  btnQuizSkip: document.getElementById("btn-quiz-skip"),
  quizAudio: document.getElementById("quiz-audio"),
  bracketAudio: document.getElementById("bracket-audio"),

  appleUrl: document.getElementById("apple-url"),
  btnImportApple: document.getElementById("btn-import-apple"),
  importText: document.getElementById("import-text"),
  btnAppend: document.getElementById("btn-append"),
  btnResolve: document.getElementById("btn-resolve"),
  libraryStatus: document.getElementById("library-status"),
  libCount: document.getElementById("lib-count"),
  songCount: document.getElementById("song-count"),
  songList: document.getElementById("song-list"),

  splashOverlay: document.getElementById("action-splash"),
  splashTitle: document.getElementById("splash-title"),
  splashSub: document.getElementById("splash-sub")
};

bootstrap();

function bootstrap() {
  state.songs = loadSongs();
  refs.appleUrl.value = DEFAULT_PLAYLIST_URL;
  bindEvents();
  renderLibrary();
  renderQuizHud();
  updateQuizToggleButton();
  initBracketTournament();
  if (state.songs.length === 0) {
    attemptDefaultPlaylistLoad();
  } else if (getPlayableSongs().length === 0) {
    resolveMissingPreviews({ maxSongs: AUTO_PREVIEW_RESOLVE_LIMIT, silent: true }).then(() => {
      setLibraryStatus(`Playable clips: ${getPlayableSongs().length}.`);
    });
  }
}

function bindEvents() {
  refs.navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchContext(btn.dataset.screen));
  });

  refs.leftPanel.addEventListener("click", () => processBracketVote(0));
  refs.rightPanel.addEventListener("click", () => processBracketVote(1));
  refs.leftPanel.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      processBracketVote(0);
    }
  });
  refs.rightPanel.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      processBracketVote(1);
    }
  });
  document.querySelectorAll(".panel-controls").forEach((controls) => {
    controls.addEventListener("click", (event) => event.stopPropagation());
    controls.addEventListener("pointerdown", (event) => event.stopPropagation());
  });
  refs.leftPreviewToggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleBracketPreview("left");
  });
  refs.rightPreviewToggle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleBracketPreview("right");
  });

  refs.btnQuizToggle.addEventListener("click", onQuizToggle);
  refs.btnQuizKnow.addEventListener("click", onQuizKnow);
  refs.btnQuizSkip.addEventListener("click", onQuizSkip);

  refs.btnImportApple.addEventListener("click", () => importApplePlaylist());
  refs.btnAppend.addEventListener("click", () => applyImport("append"));
  refs.btnResolve.addEventListener("click", resolveMissingPreviews);

  refs.quizAudio.addEventListener("playing", onQuizAudioPlaying);
  refs.quizAudio.addEventListener("ended", () => {
    if (state.quiz.phase === "playing") {
      revealQuizRound("timeout", 0);
    }
    updateQuizToggleButton();
  });
  refs.quizAudio.addEventListener("pause", () => {
    if (state.quiz.phase === "playing") {
      state.quiz.phase = "paused";
      state.quiz.elapsedBeforePause = getElapsedMs();
      clearInterval(state.quiz.timerHandle);
    }
    updateQuizToggleButton();
  });
  refs.bracketAudio.addEventListener("ended", () => {
    state.bracket.previewSide = null;
    updateBracketPreviewButtons();
  });
  refs.bracketAudio.addEventListener("pause", () => {
    if (refs.bracketAudio.currentTime === 0 || refs.bracketAudio.ended) {
      state.bracket.previewSide = null;
    }
    updateBracketPreviewButtons();
  });
}

function switchContext(screenId) {
  state.activeScreen = screenId;
  refs.screens.forEach((screen) => {
    screen.classList.toggle("active", screen.id === screenId);
  });
  refs.navItems.forEach((btn) => {
    btn.classList.toggle("active-tab", btn.dataset.screen === screenId);
  });

  if (screenId !== "arena-quiz") {
    clearQuizTimers();
    refs.quizAudio.pause();
    state.quiz.elapsedBeforePause = 0;
    state.quiz.phase = "idle";
    updateQuizToggleButton();
  }

  if (screenId !== "arena-bracket") {
    refs.bracketAudio.pause();
    state.bracket.previewSide = null;
    state.bracket.resolvingSide = null;
    updateBracketPreviewButtons();
  }

  if (screenId === "arena-quiz" && state.quiz.userUnlocked && state.quiz.phase === "idle") {
    startNextQuizRound();
    return;
  }
}

function initBracketTournament() {
  clearTimeout(state.bracket.championTimer);
  state.bracket.previewSide = null;
  state.bracket.resolvingSide = null;
  const pool = state.songs.slice();
  if (pool.length < 2) {
    refs.bracketRoundHud.textContent = "NEEDS 2 SONGS";
    refs.bracketMatchHud.textContent = "PAIR 0/0";
    setBracketCard(refs.leftPanel, refs.leftSong, refs.leftAnime, null, "ADD SONGS", "Use LIBRARY tab");
    setBracketCard(refs.rightPanel, refs.rightSong, refs.rightAnime, null, "THEN VOTE", "Endless 1v1");
    return;
  }

  state.bracket.tournament += 1;
  startBracketRound(shuffleArray(pool.slice()));
}

function startBracketRound(roundSongs) {
  const slots = nextPowerOfTwo(roundSongs.length);
  const byeCount = slots - roundSongs.length;

  state.bracket.matches = [];
  state.bracket.matchIndex = 0;
  state.bracket.nextRound = [];
  state.bracket.roundSlots = slots;
  state.bracket.byeCount = byeCount;

  const byeSongs = roundSongs.slice(0, byeCount);
  const playInSongs = roundSongs.slice(byeCount);

  for (const song of byeSongs) {
    state.bracket.matches.push({
      left: song,
      right: null,
      isBye: true
    });
  }

  for (let i = 0; i < playInSongs.length; i += 2) {
    const left = playInSongs[i];
    const right = playInSongs[i + 1] || null;
    state.bracket.matches.push({
      left,
      right,
      isBye: !left || !right
    });
  }

  const consumed = consumeBracketByes();
  if (!consumed) {
    renderBracket();
  }
}

function consumeBracketByes() {
  while (state.bracket.matchIndex < state.bracket.matches.length) {
    const match = state.bracket.matches[state.bracket.matchIndex];
    if (!match.isBye) break;
    const winner = match.left || match.right;
    if (winner) state.bracket.nextRound.push(winner);
    state.bracket.matchIndex += 1;
  }

  if (state.bracket.matchIndex >= state.bracket.matches.length) {
    finishBracketRound();
    return true;
  }
  return false;
}

function finishBracketRound() {
  const winners = state.bracket.nextRound.filter(Boolean);

  if (winners.length === 0) {
    initBracketTournament();
    return;
  }

  if (winners.length === 1) {
    const champion = winners[0];
    triggerFlash("CHAMPION COMPILED!", champion.title);
    state.bracket.championTimer = setTimeout(() => {
      initBracketTournament();
    }, 1300);
    return;
  }

  startBracketRound(shuffleArray(winners.slice()));
}

function processBracketVote(sideIndex) {
  const match = state.bracket.matches[state.bracket.matchIndex];
  if (!match || match.isBye) return;

  const winner = sideIndex === 0 ? match.left : match.right;
  if (!winner) return;

  refs.bracketAudio.pause();
  state.bracket.previewSide = null;

  state.bracket.nextRound.push(winner);
  state.bracket.matchIndex += 1;

  if (consumeBracketByes()) return;

  triggerFlash("VOTE REGISTERED!", "LOADING NEXT MATCHUP...");
  renderBracket();
}

function renderBracket() {
  const match = state.bracket.matches[state.bracket.matchIndex];

  const roundLabel = state.bracket.byeCount > 0
    ? "PLAY-IN ROUND"
    : `ROUND OF ${state.bracket.roundSlots}`;
  refs.bracketRoundHud.textContent = roundLabel;

  const totalCompetitive = state.bracket.matches.filter((m) => !m.isBye).length;
  let currentCompetitive = 0;
  for (let i = 0; i < state.bracket.matchIndex; i += 1) {
    if (!state.bracket.matches[i].isBye) currentCompetitive += 1;
  }
  refs.bracketMatchHud.textContent = `PAIR ${Math.max(1, currentCompetitive + 1)}/${Math.max(1, totalCompetitive)}`;

  if (!match) {
    setBracketCard(refs.leftPanel, refs.leftSong, refs.leftAnime, null, "WAITING...", "");
    setBracketCard(refs.rightPanel, refs.rightSong, refs.rightAnime, null, "WAITING...", "");
    updateBracketPreviewButtons();
    return;
  }

  setBracketCard(refs.leftPanel, refs.leftSong, refs.leftAnime, match.left);
  setBracketCard(refs.rightPanel, refs.rightSong, refs.rightAnime, match.right);
  updateBracketPreviewButtons();
}

function setBracketCard(panel, songNode, animeNode, song, emptyTitle, emptySubtitle) {
  if (!song) {
    panel.classList.add("is-disabled");
    songNode.textContent = emptyTitle || "BYE";
    animeNode.textContent = emptySubtitle || "AUTO ADVANCE";
    return;
  }
  panel.classList.remove("is-disabled");
  songNode.textContent = song.title;
  animeNode.textContent = `${song.artist}${song.anime ? ` | ${song.anime}` : ""}`;
}

function getCurrentMatchSong(side) {
  const match = state.bracket.matches[state.bracket.matchIndex];
  if (!match) return null;
  return side === "left" ? match.left : match.right;
}

function updateBracketPreviewButtons() {
  const leftSong = getCurrentMatchSong("left");
  const rightSong = getCurrentMatchSong("right");
  const leftPlayable = Boolean(leftSong && isSafeMediaUrl(leftSong.previewUrl));
  const rightPlayable = Boolean(rightSong && isSafeMediaUrl(rightSong.previewUrl));
  const resolvingAny = Boolean(state.bracket.resolvingSide);
  const leftResolving = state.bracket.resolvingSide === "left";
  const rightResolving = state.bracket.resolvingSide === "right";

  refs.leftPreviewToggle.disabled = !leftSong || resolvingAny;
  refs.rightPreviewToggle.disabled = !rightSong || resolvingAny;

  if (!leftSong) {
    refs.leftPreviewToggle.textContent = "BYE";
  } else if (leftResolving) {
    refs.leftPreviewToggle.textContent = "FINDING...";
  } else if (leftPlayable && state.bracket.previewSide === "left" && !refs.bracketAudio.paused) {
    refs.leftPreviewToggle.textContent = "PAUSE";
  } else {
    refs.leftPreviewToggle.textContent = leftPlayable ? "PLAY" : "FIND CLIP";
  }

  if (!rightSong) {
    refs.rightPreviewToggle.textContent = "BYE";
  } else if (rightResolving) {
    refs.rightPreviewToggle.textContent = "FINDING...";
  } else if (rightPlayable && state.bracket.previewSide === "right" && !refs.bracketAudio.paused) {
    refs.rightPreviewToggle.textContent = "PAUSE";
  } else {
    refs.rightPreviewToggle.textContent = rightPlayable ? "PLAY" : "FIND CLIP";
  }
}

async function toggleBracketPreview(side) {
  const song = getCurrentMatchSong(side);
  if (!song) {
    return;
  }
  const initialMatchIndex = state.bracket.matchIndex;
  const initialSongId = song.id;

  const isSameSidePlaying = state.bracket.previewSide === side && !refs.bracketAudio.paused;
  if (isSameSidePlaying) {
    refs.bracketAudio.pause();
    state.bracket.previewSide = null;
    updateBracketPreviewButtons();
    return;
  }

  if (!isSafeMediaUrl(song.previewUrl)) {
    state.bracket.resolvingSide = side;
    updateBracketPreviewButtons();
    triggerFlash("MAPPING CLIP", song.title);
    const found = await fetchItunesPreview(song);
    state.bracket.resolvingSide = null;
    if (!found || !isSafeMediaUrl(song.previewUrl)) {
      updateBracketPreviewButtons();
      triggerFlash("NO CLIP", "Preview unavailable");
      return;
    }
    const currentSong = getCurrentMatchSong(side);
    if (state.bracket.matchIndex !== initialMatchIndex || !currentSong || currentSong.id !== initialSongId) {
      updateBracketPreviewButtons();
      return;
    }
    saveSongs();
    renderLibrary();
  }

  state.bracket.previewSide = side;
  refs.bracketAudio.src = song.previewUrl;
  refs.bracketAudio.currentTime = 0;
  refs.bracketAudio.play().catch(() => {
    triggerFlash("AUDIO BLOCKED", "Tap again to allow");
  });
  updateBracketPreviewButtons();
}

function onQuizToggle() {
  if (state.quiz.phase === "idle") {
    state.quiz.userUnlocked = true;
    startNextQuizRound();
    return;
  }

  if (state.quiz.phase === "loading" || state.quiz.phase === "playing") {
    state.quiz.elapsedBeforePause = getElapsedMs();
    refs.quizAudio.pause();
    state.quiz.phase = "paused";
    clearInterval(state.quiz.timerHandle);
    refs.quizStatus.textContent = "Paused";
    updateQuizToggleButton();
    return;
  }

  if (state.quiz.phase === "paused") {
    refs.quizAudio.play().then(() => {
      state.quiz.startedAt = performance.now();
      state.quiz.phase = "playing";
      refs.quizStatus.textContent = "Listening...";
      startQuizTimer();
      updateQuizToggleButton();
    }).catch(() => {
      refs.quizStatus.textContent = "Tap PLAY to resume audio";
    });
  }
}

function onQuizKnow() {
  if (state.quiz.phase !== "playing" && state.quiz.phase !== "paused") {
    refs.quizStatus.textContent = "Press PLAY first";
    return;
  }

  if (state.quiz.phase === "paused") {
    state.quiz.phase = "playing";
  }

  const points = calculateQuizPoints(getElapsedMs());
  state.quiz.score += points;
  state.quiz.streak += 1;
  revealQuizRound("correct", points);
}

function onQuizSkip() {
  if (state.quiz.phase !== "playing" && state.quiz.phase !== "paused") {
    refs.quizStatus.textContent = "Press PLAY first";
    return;
  }
  if (state.quiz.phase === "paused") {
    state.quiz.phase = "playing";
  }
  revealQuizRound("skip", 0);
}

async function startNextQuizRound() {
  clearQuizTimers();
  refs.quizAudio.pause();
  refs.quizAudio.currentTime = 0;
  state.quiz.elapsedBeforePause = 0;

  let playable = getPlayableSongs();
  if (playable.length === 0) {
    refs.quizStatus.textContent = "Mapping previews...";
    await resolveMissingPreviews({ maxSongs: 20, silent: true });
    if (getPlayableSongs().length === 0) {
      await ensureAtLeastOnePlayable(12);
    }
    playable = getPlayableSongs();
    if (playable.length === 0) {
      state.quiz.phase = "idle";
      refs.quizTimerDigits.textContent = "00.00";
      refs.quizStatus.textContent = "No playable previews yet.";
      return;
    }
  }

  state.quiz.round += 1;
  state.quiz.phase = "loading";
  state.quiz.startedAt = 0;
  refs.quizTimerDigits.textContent = "00.00";
  refs.quizStatus.textContent = "Loading clip...";
  updateQuizToggleButton();

  const song = pickNextSong(playable, state.quiz.lastSongId);
  state.quiz.currentSong = song;
  state.quiz.lastSongId = song.id;
  renderQuizHud();

  refs.quizAudio.src = song.previewUrl;
  refs.quizAudio.currentTime = 0;
  refs.quizAudio.play().then(() => {
    state.quiz.userUnlocked = true;
  }).catch(() => {
    state.quiz.phase = "idle";
    refs.quizStatus.textContent = "Tap I KNOW IT! to start audio";
    updateQuizToggleButton();
  });
}

async function ensureAtLeastOnePlayable(maxAttempts = 12) {
  const unresolved = state.songs.filter((song) => !isSafeMediaUrl(song.previewUrl));
  const attempts = Math.min(maxAttempts, unresolved.length);
  let foundAny = false;
  for (let i = 0; i < attempts; i += 1) {
    const found = await fetchItunesPreview(unresolved[i]);
    if (found) {
      foundAny = true;
      break;
    }
  }
  if (foundAny) {
    saveSongs();
    renderLibrary();
  }
}

function onQuizAudioPlaying() {
  if (state.activeScreen !== "arena-quiz") return;
  if (state.quiz.phase !== "loading" && state.quiz.phase !== "paused") return;

  if (state.quiz.phase === "loading") {
    state.quiz.elapsedBeforePause = 0;
  }
  state.quiz.phase = "playing";
  state.quiz.startedAt = performance.now();
  refs.quizStatus.textContent = "Listening...";
  startQuizTimer();
  updateQuizToggleButton();
}

function revealQuizRound(resultType, points) {
  if (!state.quiz.currentSong || state.quiz.phase === "revealed") return;

  clearQuizTimers();
  refs.quizAudio.pause();
  state.quiz.phase = "revealed";
  state.quiz.elapsedBeforePause = 0;

  if (resultType !== "correct") {
    state.quiz.streak = 0;
  }
  renderQuizHud();

  const title = state.quiz.currentSong.title;
  const headline = resultType === "correct"
    ? `CORRECT! +${points}`
    : resultType === "skip"
      ? "SKIPPED"
      : "TIME!";
  triggerFlash(headline, title);
  refs.quizStatus.textContent = `Answer: ${title} - ${state.quiz.currentSong.artist}${state.quiz.currentSong.anime ? ` | ${state.quiz.currentSong.anime}` : ""}`;
  updateQuizToggleButton();

  state.quiz.revealHandle = setTimeout(() => {
    state.quiz.phase = "idle";
    if (state.activeScreen === "arena-quiz" && state.quiz.userUnlocked) {
      startNextQuizRound();
    }
  }, 1300);
}

function renderQuizHud() {
  refs.quizStreakHud.textContent = `STREAK: ${String(state.quiz.streak).padStart(2, "0")}`;
}

function startQuizTimer() {
  clearInterval(state.quiz.timerHandle);
  state.quiz.timerHandle = setInterval(() => {
    if (state.quiz.phase !== "playing") return;
    const elapsed = getElapsedMs();
    refs.quizTimerDigits.textContent = formatTimer(elapsed);
    if (elapsed >= QUIZ_TIME_LIMIT_MS) {
      revealQuizRound("timeout", 0);
    }
  }, 40);
}

function updateQuizToggleButton() {
  if (!refs.btnQuizToggle) return;
  const shouldPause = state.quiz.phase === "playing" || state.quiz.phase === "loading";
  refs.btnQuizToggle.textContent = shouldPause ? "PAUSE" : "PLAY";
}

function clearQuizTimers() {
  clearInterval(state.quiz.timerHandle);
  clearTimeout(state.quiz.revealHandle);
  state.quiz.timerHandle = null;
  state.quiz.revealHandle = null;
}

function getElapsedMs() {
  if (state.quiz.phase === "paused") {
    return Math.max(0, state.quiz.elapsedBeforePause || 0);
  }
  if (!state.quiz.startedAt) return Math.max(0, state.quiz.elapsedBeforePause || 0);
  return Math.max(0, (performance.now() - state.quiz.startedAt) + (state.quiz.elapsedBeforePause || 0));
}

function calculateQuizPoints(elapsedMs) {
  const clamped = Math.min(QUIZ_TIME_LIMIT_MS, elapsedMs);
  const speed = Math.max(0, 1 - clamped / QUIZ_TIME_LIMIT_MS);
  const base = Math.round(20 + speed * 80);
  const streakBonus = Math.min(state.quiz.streak, 5) * 5;
  return base + streakBonus;
}

function formatTimer(ms) {
  const sec = Math.floor(ms / 1000);
  const centi = Math.floor((ms % 1000) / 10);
  return `${String(sec).padStart(2, "0")}.${String(centi).padStart(2, "0")}`;
}

async function applyImport(mode) {
  const lines = refs.importText.value.split(/\r?\n/);
  const parsed = lines.map(parseSongLine).filter(Boolean);
  if (parsed.length === 0) {
    setLibraryStatus("No valid song lines found.");
    return;
  }

  if (mode === "append") {
    state.songs = dedupeSongs(state.songs.concat(parsed));
  } else {
    state.songs = dedupeSongs(parsed);
  }

  refs.importText.value = "";
  saveSongs();
  renderLibrary();
  initBracketTournament();
  setLibraryStatus(`Added ${parsed.length} songs. Mapping previews...`);
  await resolveMissingPreviews({ maxSongs: AUTO_PREVIEW_RESOLVE_LIMIT, silent: true });
  setLibraryStatus(`Added ${parsed.length} songs. Playable clips: ${getPlayableSongs().length}.`);
}

async function attemptDefaultPlaylistLoad() {
  setLibraryStatus("Auto-loading default playlist...");
  await importApplePlaylist(DEFAULT_PLAYLIST_URL, { replaceLibrary: true, autoload: true });
}

async function importApplePlaylist(sourceUrl, options = {}) {
  const rawUrl = (typeof sourceUrl === "string" ? sourceUrl : refs.appleUrl.value).trim();
  if (!rawUrl) {
    setLibraryStatus("Paste an Apple playlist URL first.");
    return;
  }

  const playlistUrl = normalizeApplePlaylistUrl(rawUrl);
  if (!playlistUrl) {
    setLibraryStatus("Invalid Apple Music playlist URL.");
    return;
  }

  refs.btnImportApple.disabled = true;
  setLibraryStatus(options.autoload ? "Auto import: trying Apple playlist..." : "Trying Apple import...");

  const sourceUrls = [
    { url: playlistUrl, label: "Direct Apple (may be blocked)" },
    { url: `https://r.jina.ai/http://${playlistUrl.replace(/^https?:\/\//, "")}`, label: "Fallback mirror" }
  ];

  let importedSongs = [];
  for (const source of sourceUrls) {
    setLibraryStatus(`Import step: ${source.label}`);
    const text = await fetchTextWithTimeout(source.url, APPLE_FETCH_TIMEOUT_MS);
    if (!text) continue;
    importedSongs = extractSongsFromApplePage(text);
    if (importedSongs.length >= 2) break;
  }

  refs.btnImportApple.disabled = false;

  if (importedSongs.length < 2) {
    if (options.autoload && state.songs.length === 0) {
      state.songs = dedupeSongs(DEFAULT_PLAYLIST_SNAPSHOT.map((s) => createSong(s)));
      saveSongs();
      renderLibrary();
      initBracketTournament();
      setLibraryStatus("Loaded fallback snapshot. Mapping previews...");
      await resolveMissingPreviews({ maxSongs: AUTO_PREVIEW_RESOLVE_LIMIT, silent: true });
      setLibraryStatus(`Loaded fallback snapshot. Playable clips: ${getPlayableSongs().length}.`);
      return;
    }

    if (importedSongs.length > 0) {
      refs.importText.value = importedSongs.map(songToLine).join("\n");
      setLibraryStatus(options.autoload ? "Auto import partially worked. Review lines, then tap Add Songs." : "Partial import found. Review and tap Add Songs.");
      return;
    }
    setLibraryStatus(options.autoload ? "Default playlist auto-load blocked by browser. Tap Import to retry." : "Import blocked in browser. Paste song lines manually.");
    return;
  }

  if (options.replaceLibrary) {
    state.songs = dedupeSongs(importedSongs);
  } else {
    state.songs = dedupeSongs(state.songs.concat(importedSongs));
  }
  saveSongs();
  renderLibrary();
  initBracketTournament();
  setLibraryStatus((options.autoload ? `Default playlist loaded (${importedSongs.length} songs).` : `Imported ${importedSongs.length} songs from Apple.`) + " Mapping previews...");
  await resolveMissingPreviews({ maxSongs: AUTO_PREVIEW_RESOLVE_LIMIT, silent: true });
  setLibraryStatus(`Imported ${importedSongs.length} songs. Playable clips: ${getPlayableSongs().length}.`);
}

function parseSongLine(line) {
  const raw = line.trim();
  if (!raw) return null;

  const [left, animeChunk] = raw.split("|").map((s) => s.trim());
  let title = left;
  let artist = "Unknown Artist";

  const separators = [" - ", " — ", " – "];
  for (const sep of separators) {
    if (left.includes(sep)) {
      const idx = left.indexOf(sep);
      title = left.slice(0, idx).trim();
      artist = left.slice(idx + sep.length).trim() || artist;
      break;
    }
  }

  if (!title) return null;
  return createSong({ title, artist, anime: animeChunk || "" });
}

function normalizeApplePlaylistUrl(value) {
  const maybeUrl = value.startsWith("http") ? value : `https://${value}`;
  try {
    const url = new URL(maybeUrl);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "music.apple.com") return null;
    if (!url.pathname.includes("/playlist/")) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

function extractSongsFromApplePage(text) {
  const songs = [];
  const pushSong = (title, artist, anime) => {
    const cleanTitle = cleanExtractedText(title);
    const cleanArtist = cleanExtractedText(artist);
    if (!cleanTitle || !cleanArtist) return;
    if (cleanTitle.length > 160 || cleanArtist.length > 120) return;
    songs.push(createSong({ title: cleanTitle, artist: cleanArtist, anime: anime || "" }));
  };

  const jsonLdMatches = [...text.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of jsonLdMatches) {
    try {
      const data = JSON.parse(match[1]);
      collectSongsFromJson(data, pushSong);
    } catch {
      // Ignore malformed JSON-LD.
    }
  }

  const fallbackRegexes = [
    /"trackName"\s*:\s*"([^"]+)"[\s\S]{0,180}?"artistName"\s*:\s*"([^"]+)"/g,
    /"name"\s*:\s*"([^"]+)"[\s\S]{0,180}?"artistName"\s*:\s*"([^"]+)"/g
  ];
  for (const regex of fallbackRegexes) {
    for (const match of text.matchAll(regex)) {
      pushSong(match[1], match[2], "");
    }
  }

  if (songs.length < 2) {
    const mirrorSongs = extractSongsFromAppleMirrorMarkdown(text);
    for (const song of mirrorSongs) {
      pushSong(song.title, song.artist, "");
    }
  }

  return dedupeSongs(songs);
}

function extractSongsFromAppleMirrorMarkdown(text) {
  const songs = [];
  const lines = String(text || "").split(/\r?\n/);

  const songLineRegex = /^\[([^\]]+)\]\(https:\/\/music\.apple\.com\/[^)]+\/song\/[^)]+\)$/i;
  const artistLineRegex = /^\[([^\]]+)\]\(https:\/\/music\.apple\.com\/[^)]+\/artist\/[^)]+\)$/i;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i].trim();
    const songMatch = rawLine.match(songLineRegex);
    if (!songMatch) continue;

    let artist = "";
    for (let j = i + 1; j < Math.min(i + 8, lines.length); j += 1) {
      const next = lines[j].trim();
      const artistMatch = next.match(artistLineRegex);
      if (artistMatch) {
        artist = artistMatch[1];
        break;
      }
    }

    if (artist) {
      songs.push({ title: songMatch[1], artist });
    }
  }

  return songs;
}

function collectSongsFromJson(node, pushSong) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectSongsFromJson(item, pushSong);
    return;
  }

  if (typeof node.name === "string" && node.byArtist && typeof node.byArtist.name === "string") {
    pushSong(node.name, node.byArtist.name, "");
  }
  if (typeof node.trackName === "string" && typeof node.artistName === "string") {
    pushSong(node.trackName, node.artistName, "");
  }
  for (const value of Object.values(node)) {
    collectSongsFromJson(value, pushSong);
  }
}

function cleanExtractedText(value) {
  if (!value) return "";
  return String(value)
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\"/g, "\"")
    .replace(/\\'/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .trim();
}

async function resolveMissingPreviews(options = {}) {
  const maxSongs = Number.isFinite(options.maxSongs) ? Math.max(0, options.maxSongs) : Infinity;
  const silent = Boolean(options.silent);
  if (state.library.resolving) return;

  const unresolved = state.songs.filter((song) => !isSafeMediaUrl(song.previewUrl)).slice(0, maxSongs);
  if (unresolved.length === 0) {
    if (!silent) setLibraryStatus("All songs already have preview clips.");
    return;
  }

  state.library.resolving = true;
  refs.btnResolve.disabled = true;
  let resolvedCount = 0;

  for (let i = 0; i < unresolved.length; i += 1) {
    const song = unresolved[i];
    if (!silent) setLibraryStatus(`Resolving ${i + 1}/${unresolved.length}: ${song.title}`);
    const found = await fetchItunesPreview(song);
    if (found) resolvedCount += 1;
    await delay(120);
  }

  state.library.resolving = false;
  refs.btnResolve.disabled = false;

  saveSongs();
  renderLibrary();
  initBracketTournament();
  if (!silent) setLibraryStatus(`Resolved ${resolvedCount}/${unresolved.length} songs.`);
  return resolvedCount;
}

async function fetchItunesPreview(song) {
  const query = `${song.title} ${song.artist}`;
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=8`;
  try {
    const text = await fetchTextWithTimeout(url, ITUNES_FETCH_TIMEOUT_MS);
    if (!text) return false;
    const data = JSON.parse(text);
    if (!Array.isArray(data.results) || data.results.length === 0) return false;

    const titleNorm = normalizeText(song.title);
    const artistNorm = normalizeText(song.artist);
    let best = null;
    let bestScore = -1;

    for (const result of data.results) {
      const previewUrl = typeof result.previewUrl === "string" ? result.previewUrl : "";
      if (!isSafeMediaUrl(previewUrl)) continue;

      const track = normalizeText(result.trackName || "");
      const artist = normalizeText(result.artistName || "");
      let score = 0;
      if (track === titleNorm) score += 60;
      if (track.includes(titleNorm) || titleNorm.includes(track)) score += 25;
      if (artist === artistNorm) score += 30;
      if (artist.includes(artistNorm) || artistNorm.includes(artist)) score += 12;

      if (score > bestScore) {
        best = result;
        bestScore = score;
      }
    }

    if (!best || !best.previewUrl) return false;
    song.previewUrl = best.previewUrl;
    if (song.artist === "Unknown Artist" && best.artistName) {
      song.artist = String(best.artistName).trim();
    }
    return true;
  } catch {
    return false;
  }
}

function renderLibrary() {
  refs.songCount.textContent = String(state.songs.length);
  refs.libCount.textContent = `${state.songs.length} SONGS`;
  refs.libraryStatus.textContent = state.library.statusText;
  refs.songList.innerHTML = "";

  if (state.songs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "library-list-item";
    empty.textContent = "No songs yet. Import playlist or paste lines.";
    refs.songList.appendChild(empty);
    return;
  }

  for (const song of state.songs.slice(0, 150)) {
    const row = document.createElement("div");
    row.className = "library-list-item";
    row.style.display = "flex";
    row.style.alignItems = "center";
    row.style.justifyContent = "space-between";
    row.style.gap = "8px";

    const text = document.createElement("span");
    text.style.flex = "1";
    text.textContent = `${song.title} - ${song.artist}${song.anime ? ` | ${song.anime}` : ""} ${isSafeMediaUrl(song.previewUrl) ? "[CLIP READY]" : "[NO CLIP]"}`;
    row.appendChild(text);

    if (isSafeMediaUrl(song.previewUrl)) {
      const previewBtn = document.createElement("button");
      previewBtn.type = "button";
      previewBtn.textContent = "PLAY";
      previewBtn.style.border = "2px solid #09090c";
      previewBtn.style.background = "#00f0ff";
      previewBtn.style.color = "#09090c";
      previewBtn.style.fontWeight = "900";
      previewBtn.style.padding = "4px 8px";
      previewBtn.style.cursor = "pointer";
      previewBtn.addEventListener("click", () => playLibraryPreview(song));
      row.appendChild(previewBtn);
    }

    refs.songList.appendChild(row);
  }
}

function playLibraryPreview(song) {
  if (!isSafeMediaUrl(song.previewUrl)) return;
  clearQuizTimers();
  state.quiz.phase = "idle";
  refs.quizAudio.pause();
  refs.quizAudio.src = song.previewUrl;
  refs.quizAudio.currentTime = 0;
  refs.quizAudio.play().then(() => {
    setLibraryStatus(`Playing preview: ${song.title}`);
  }).catch(() => {
    setLibraryStatus("Preview blocked by browser until a tap gesture.");
  });
}

function setLibraryStatus(text) {
  state.library.statusText = text;
  refs.libraryStatus.textContent = text;
}

function getPlayableSongs() {
  return state.songs.filter((song) => isSafeMediaUrl(song.previewUrl));
}

function pickNextSong(pool, lastId) {
  if (pool.length === 1) return pool[0];
  let chosen = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (chosen.id === lastId && guard < 8) {
    chosen = pool[Math.floor(Math.random() * pool.length)];
    guard += 1;
  }
  return chosen;
}

function nextPowerOfTwo(value) {
  if (value <= 1) return 1;
  return 2 ** Math.ceil(Math.log2(value));
}

function shuffleArray(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function dedupeSongs(songs) {
  const map = new Map();
  for (const raw of songs) {
    const item = createSong(raw);
    if (!item.title) continue;
    const key = `${normalizeText(item.title)}::${normalizeText(item.artist)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }
    map.set(key, {
      ...existing,
      anime: existing.anime || item.anime,
      previewUrl: isSafeMediaUrl(existing.previewUrl) ? existing.previewUrl : item.previewUrl
    });
  }
  return ensureUniqueSongIds(Array.from(map.values()));
}

function ensureUniqueSongIds(items) {
  const seen = new Set();
  for (const song of items) {
    if (!song.id || seen.has(song.id)) {
      song.id = makeId();
    }
    seen.add(song.id);
  }
  return items;
}

function loadSongs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return dedupeSongs(parsed);
  } catch {
    return [];
  }
}

function saveSongs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.songs));
  } catch {
    setLibraryStatus("Could not save songs locally.");
  }
}

function createSong(data) {
  return {
    id: data && data.id ? String(data.id) : makeId(),
    title: data && data.title ? String(data.title).trim() : "",
    artist: data && data.artist ? String(data.artist).trim() : "Unknown Artist",
    anime: data && data.anime ? String(data.anime).trim() : "",
    previewUrl: data && data.previewUrl ? String(data.previewUrl).trim() : ""
  };
}

function songToLine(song) {
  const anime = song.anime ? ` | ${song.anime}` : "";
  return `${song.title} - ${song.artist}${anime}`;
}

function makeId() {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function triggerFlash(headline, subtext) {
  refs.splashTitle.textContent = headline;
  refs.splashSub.textContent = subtext;
  refs.splashOverlay.classList.add("trigger-flash");
  setTimeout(() => {
    refs.splashOverlay.classList.remove("trigger-flash");
  }, 650);
}

function isSafeMediaUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:") return false;
    return SAFE_MEDIA_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

async function fetchTextWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
