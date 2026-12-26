// Entry point: state, refs, screen switching, safe persistence, bootstrap.

import { loadState, saveState, flushSave, songById } from "./store.js";
import { createSong, dedupeSongs, songKey, STARTER_SONGS, DEFAULT_PLAYLIST_URL } from "./songs.js";
import { POPULAR_CATALOG } from "./catalog.js";
import { DEEZER_INDEX } from "./deezer-index.js";
import { isSafeMediaUrl } from "./api.js";
import { initBracket } from "./bracket-ui.js";
import { initQuiz } from "./quiz-ui.js";
import { initRank } from "./rank-ui.js";
import { initAux } from "./aux-ui.js";
import { initLibrary } from "./library-ui.js";
import { createFlash, createToast, withViewTransition, createWakeLock, handleTwoStep } from "./ui.js";

const state = loadState();

function $(id) { return document.getElementById(id); }

const refs = {
  // screens / nav
  screens: [...document.querySelectorAll(".screen")],
  navItems: [...document.querySelectorAll(".nav-item")],
  // shared
  previewAudio: $("preview-audio"),
  quizAudio: $("quiz-audio"),
  splashOverlay: $("action-splash"),
  splashTitle: $("splash-title"),
  splashSub: $("splash-sub"),
  toastEl: $("toast"),
  announceEl: $("sr-announce"),
  // bracket
  bracketRoundHud: $("bracket-round-hud"),
  bracketMatchHud: $("bracket-match-hud"),
  bracketEraBtn: $("bracket-era-btn"),
  bracketPeakBtn: $("bracket-peak-btn"),
  bracketBlindBtn: $("bracket-blind-btn"),
  bracketRoundBar: $("bracket-round-bar"),
  bracketSizeChips: [...document.querySelectorAll("[data-size]")],
  bracketGate: $("bracket-gate"),
  bracketActions: $("bracket-actions"),
  leftPanel: $("left-panel"),
  rightPanel: $("right-panel"),
  leftVote: $("left-vote"),
  rightVote: $("right-vote"),
  leftArt: $("left-art"),
  rightArt: $("right-art"),
  leftWins: $("left-wins"),
  rightWins: $("right-wins"),
  leftPreviewToggle: $("left-preview-toggle"),
  rightPreviewToggle: $("right-preview-toggle"),
  undoBtn: $("btn-undo-vote"),
  restartBtn: $("btn-restart-bracket"),
  themeBtn: $("btn-theme-toggle"),
  championCard: $("champion-card"),
  championTitle: $("champion-title"),
  championMeta: $("champion-meta"),
  championArt: $("champion-art"),
  championPlayBtn: $("champion-play"),
  championAgainBtn: $("champion-again"),
  // quiz
  quizScoreHud: $("quiz-score-hud"),
  quizStreakHud: $("quiz-streak-hud"),
  quizEraBtn: $("quiz-era-btn"),
  quizPeakBtn: $("quiz-peak-btn"),
  quizRoundHud: $("quiz-round-hud"),
  quizTimerWrap: $("quiz-timer-wrap"),
  quizTimerDigits: $("live-quiz-digits"),
  quizTimerBar: $("quiz-timer-bar"),
  quizTimerArc: $("quiz-timer-arc"),
  quizStatus: $("quiz-status"),
  btnQuizToggle: $("btn-quiz-toggle"),
  btnQuizSkip: $("btn-quiz-skip"),
  quizChoices: $("quiz-choices"),
  revealCard: $("quiz-reveal"),
  revealHeadline: $("reveal-headline"),
  revealTitle: $("reveal-title"),
  revealMeta: $("reveal-meta"),
  revealPoints: $("reveal-points"),
  revealArt: $("reveal-art"),
  // blind rank 1-10
  rankProgressHud: $("rank-progress-hud"),
  rankNewBtn: $("rank-new-btn"),
  rankCurrentCard: $("rank-current-card"),
  rankArt: $("rank-art"),
  rankTitle: $("rank-title"),
  rankAnime: $("rank-anime"),
  rankArtist: $("rank-artist"),
  rankPlayBtn: $("rank-play-btn"),
  rankSlots: $("rank-slots"),
  rankDoneActions: $("rank-done-actions"),
  rankCopyBtn: $("rank-copy-btn"),
  rankAgainBtn: $("rank-again-btn"),
  // aux party
  auxEraBtn: $("aux-era-btn"),
  auxPeakBtn: $("aux-peak-btn"),
  auxStage: $("aux-stage"),
  auxWave: $("aux-wave"),
  auxMystery: $("aux-mystery"),
  auxMysteryTitle: $("aux-mystery-title"),
  auxMysterySub: $("aux-mystery-sub"),
  auxAnswer: $("aux-answer"),
  auxAnswerArt: $("aux-answer-art"),
  auxAnswerTitle: $("aux-answer-title"),
  auxAnswerMeta: $("aux-answer-meta"),
  auxPlayBtn: $("aux-play-btn"),
  auxRevealBtn: $("aux-reveal-btn"),
  auxNextBtn: $("aux-next-btn"),
  auxPlayers: $("aux-players"),
  auxAddPlayer: $("aux-add-player"),
  auxRemovePlayer: $("aux-remove-player"),
  auxResetScores: $("aux-reset-scores"),
  // library / songs
  appleUrl: $("apple-url"),
  workerUrl: $("worker-url"),
  btnImportApple: $("btn-import-apple"),
  importText: $("import-text"),
  btnAppend: $("btn-append"),
  btnResolve: $("btn-resolve"),
  resolveProgress: $("resolve-progress"),
  resolveBar: $("resolve-bar"),
  resolveLabel: $("resolve-label"),
  libraryStatus: $("library-status"),
  libCount: $("lib-count"),
  playableCount: $("playable-count"),
  songCount: $("song-count"),
  songList: $("song-list"),
  listSummary: $("list-summary"),
  showMoreBtn: $("btn-show-more"),
  libSearch: $("lib-search"),
  libSort: $("lib-sort"),
  filterChips: [...document.querySelectorAll("[data-filter]")],
  fileInput: $("file-input"),
  dropZone: $("library-dropzone"),
  starterWrap: $("starter-wrap"),
  btnStarter: $("btn-starter"),
  btnExportJson: $("btn-export-json"),
  btnExportCsv: $("btn-export-csv"),
  btnClear: $("btn-clear-library"),
  // catalog
  discoverDrawer: $("discover-drawer"),
  catalogSearch: $("catalog-search"),
  catalogEra: $("catalog-era"),
  catalogList: $("catalog-list"),
  catalogSummary: $("catalog-summary"),
  btnAddCatalogVisible: $("btn-add-catalog-visible"),
};

const flash = createFlash(refs.splashOverlay, refs.splashTitle, refs.splashSub);
const toast = createToast(refs.toastEl);
const wakeLock = createWakeLock();

let bracketCtrl = null;
let quizCtrl = null;
let rankCtrl = null;
let auxCtrl = null;
let libraryCtrl = null;

const PEAK_TITANS = new Set([
  "idol", "bling bang bang born", "kick back", "kaikai kitan", "specialz", "otonoke",
  "gurenge", "unravel", "blue bird", "silhouette", "shinzou wo sasageyo", "guren no yumiya",
  "the rumbling", "a cruel angel s thesis", "again", "departure", "colors", "the world",
  "tank", "crossing field", "hikaru nara", "bloody stream", "sono chi no sadame",
  "hacking to the gate", "sorairo days", "99", "99 9", "the hero", "inferno", "peace sign",
  "the day", "black catcher", "black rover", "haruka mirai", "mixed nuts", "comedy",
  "yusha", "haru", "suzume", "zenzenzense", "sparkle", "nandemonaiya", "uchiage hanabi",
  "akuma no ko", "red swan", "ao no sumika", "lost in paradise", "kaibutsu", "shukufuku",
  "hana ni natte", "cry baby", "we are", "over the top", "bink s sake", "renai circulation",
  "fukashigi no karte", "daddy daddy do", "love dramatic", "database", "fly high",
  "imagination", "hikari are", "let me hear", "flyers", "goya no machiawase",
  "kyouran hey kids", "resonance", "papermoon", "abnormalize", "namae no nai kaibutsu",
  "my soul your beats", "connect", "only my railgun", "secret base", "aoi shiori",
  "shiki no uta", "battlecry", "mukanjyo", "paradox", "river", "sakura mitsutsuki",
  "samurai heart", "re re", "melissa", "period", "hologram", "rain", "shunkan sentimental",
  "alones", "asterisk", "after dark", "ranbu no melody", "haruka kanata", "sign",
  "zankyosanka", "homura", "level", "abyss", "on the way", "fatal", "mephisto",
  "kizuna no kiseki", "mugen", "you say run", "kawaki wo ameku", "il vento d oro",
  "roundabout", "last train home", "voracity", "redo", "styx helix", "clattanoia",
  "wind", "kimi no shiranai monogatari", "platinum disco", "you see big girl",
  "youseebiggirl t t", "ashes on the fire", "duvet", "i really want to stay at your house",
  "sora ni utaeba", "odd future", "polaris", "sadness and sorrow", "next to you",
]);

function peakScore(song) {
  const normTitle = String(song.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const isTitan = PEAK_TITANS.has(normTitle) ? 1000000 : 0;
  return isTitan + (song.rank || 0);
}

const ctx = {
  state,
  refs,
  save: (opts) => saveState(state, opts),
  byId: (id) => songById(state, id),
  eraFilter: () => state.settings.eraFilter || "all",
  playable: () => {
    const era = state.settings.eraFilter || "all";
    const list = state.songs.filter((s) =>
      (isSafeMediaUrl(s.previewUrl) || Boolean(s.deezerId)) &&
      (era === "all" || s.era === era)
    );
    if (state.settings.peakOnly) {
      // Hybrid PEAK ranking: all-time YouTube/Spotify anime titans first, real Deezer rank as tie-breaker.
      return list.slice().sort((a, b) => peakScore(b) - peakScore(a));
    }
    return list;
  },
  isPeakMode: () => Boolean(state.settings.peakOnly),
  flash,
  toast,
  announce: (text) => { if (refs.announceEl) refs.announceEl.textContent = text; },
  isActiveScreen: (id) => state.activeScreen === id,
  libraryRender: () => libraryCtrl?.render({ force: true }),
  bracketRender: () => bracketCtrl?.render(),
  stopBracketPreview: () => bracketCtrl?.stopPreview(),
  rankStop: () => rankCtrl?.stopPreview(),
  quizStop: () => quizCtrl?.stop(),
  auxStop: () => auxCtrl?.stop(),
  quizRenderHud: () => quizCtrl?.renderHud(),
  autoResolve: (opts) => libraryCtrl?.resolveAll(opts),
  onSongsChanged: ({ hardReset = false } = {}) => {
    if (hardReset) state.bracket = null;
    bracketCtrl?.syncBracket();
    bracketCtrl?.render();
    if (quizCtrl?.currentSong &&
        !state.songs.some((s) => s.id === quizCtrl.currentSong.id)) {
      quizCtrl.stop();
    }
  },
};

function switchContext(screenId) {
  if (state.activeScreen === screenId) return;
  withViewTransition(() => {
    state.activeScreen = screenId;
    refs.screens.forEach((s) => s.classList.toggle("active", s.id === screenId));
    refs.navItems.forEach((btn) => {
      const active = btn.dataset.screen === screenId;
      btn.classList.toggle("active-tab", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    if (screenId !== "arena-quiz") quizCtrl?.stop();
    if (screenId !== "arena-rank") rankCtrl?.stopPreview();
    if (screenId !== "arena-aux") auxCtrl?.stop();
    if (screenId !== "arena-bracket") bracketCtrl?.stopPreview();
    if (screenId !== "arena-library") libraryCtrl?.stopPreview();
    const deck = document.querySelector(".screen-deck");
    if (deck) deck.scrollTop = 0;
  });
  if (screenId === "arena-library") wakeLock.release();
  else wakeLock.request();
  if (screenId === "arena-quiz" && quizCtrl?.phase === "idle") {
    quizCtrl.startRound();
  }
  if (screenId === "arena-rank" && !rankCtrl?.hasActive) {
    rankCtrl?.startNew();
  }
}

function bindGlobalEvents() {
  refs.navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchContext(btn.dataset.screen));
  });

  // Always flush pending saves immediately when iPhone backgrounds/closes the app.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      flushSave();
      bracketCtrl?.stopPreview();
      rankCtrl?.stopPreview();
      quizCtrl?.pauseForVisibility();
      auxCtrl?.stop();
    }
  });
  window.addEventListener("pagehide", () => flushSave());

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch(() => { /* offline-only */ });
    });
  }
}

function bootstrap() {
  if (refs.appleUrl) refs.appleUrl.value = DEFAULT_PLAYLIST_URL;
  if (refs.workerUrl) refs.workerUrl.value = state.settings.workerUrl || "";

  bracketCtrl = initBracket(ctx);
  quizCtrl = initQuiz(ctx);
  rankCtrl = initRank(ctx);
  auxCtrl = initAux(ctx);
  libraryCtrl = initLibrary(ctx);
  bindGlobalEvents();

  if (state.corruptBackupKey) {
    toast("Recovered from damaged save (backup preserved)", { sticky: false });
  }

  if (!state.seeded && state.songs.length === 0) {
    // Auto-seed starter + full built-in catalog once on first run so brackets work immediately.
    state.seeded = true;
    state.songs = dedupeSongs([
      ...STARTER_SONGS.map((s) => createSong(s)),
      ...POPULAR_CATALOG.map((e) => createSong({
        title: e.title,
        artist: e.artist,
        anime: e.anime,
        era: e.era,
        source: "catalog",
      })),
    ]);
    saveState(state);
    bracketCtrl.syncBracket();
    bracketCtrl.render();
    libraryCtrl.render({ force: true });
  }

  // Hydrate permanent deezerId + static 500x500 album art + real Deezer rank score,
  // AND backfill missing anime/era from the curated catalog (fixes duplicate artist labels
  // like "Signal — TK from Ling tosite sigure / TK from Ling tosite sigure" on old saves).
  const catalogMeta = new Map();
  for (const e of [...STARTER_SONGS, ...POPULAR_CATALOG]) {
    catalogMeta.set(songKey(e), e);
  }
  let hydrated = 0;
  for (const s of state.songs) {
    const k = songKey(s);
    const meta = catalogMeta.get(k);
    if (meta) {
      if (!s.anime && meta.anime) { s.anime = meta.anime; hydrated += 1; }
      if (!s.era && meta.era) { s.era = meta.era; hydrated += 1; }
    }
    const entry = DEEZER_INDEX[k];
    if (!entry) continue;
    const [dzId, coverUrl, rank] = entry;
    if (!dzId) continue;
    if (s.deezerId !== dzId) {
      s.deezerId = dzId;
      s.trackId = `dz:${dzId}`;
      hydrated += 1;
    }
    if (coverUrl && s.artworkUrl !== coverUrl) {
      s.artworkUrl = coverUrl;
      hydrated += 1;
    }
    const r = Number(rank) || 0;
    if (r > 0 && s.rank !== r) {
      s.rank = r;
      hydrated += 1;
    }
  }
  if (hydrated > 0) saveState(state, { scope: "songs", debounce: false });

  // Only background-resolve songs that do NOT have a known deezerId yet (custom imports).
  if (state.songs.some((s) => !s.deezerId && !isSafeMediaUrl(s.previewUrl))) {
    libraryCtrl.resolveAll({ silent: true });
  }

  const ERA_ORDER = ["all", "00s", "10s", "20s"];
  function syncEraButtons() {
    const era = state.settings.eraFilter || "all";
    const label = era === "all" ? "ALL" : era.toUpperCase();
    for (const btn of [refs.bracketEraBtn, refs.quizEraBtn, refs.auxEraBtn]) {
      if (!btn) continue;
      btn.textContent = label;
      btn.classList.toggle("is-filtered", era !== "all");
    }
  }
  function cycleEra() {
    const cur = state.settings.eraFilter || "all";
    const next = ERA_ORDER[(ERA_ORDER.indexOf(cur) + 1) % ERA_ORDER.length];
    state.settings.eraFilter = next;
    saveState(state, { scope: "meta" });
    syncEraButtons();
    bracketCtrl?.render();
    toast(next === "all" ? "All eras" : `${next.toUpperCase()} mode`);
  }
  function syncPeakButtons() {
    const on = Boolean(state.settings.peakOnly);
    for (const btn of [refs.bracketPeakBtn, refs.quizPeakBtn, refs.auxPeakBtn]) {
      if (!btn) continue;
      btn.setAttribute("aria-pressed", String(on));
      btn.classList.toggle("is-peak-on", on);
    }
  }
  function togglePeak() {
    state.settings.peakOnly = !state.settings.peakOnly;
    saveState(state, { scope: "meta" });
    syncPeakButtons();
    toast(state.settings.peakOnly ? "PEAK mode ON (top hits)" : "PEAK mode OFF (all songs)");
  }
  refs.bracketEraBtn?.addEventListener("click", (e) => {
    if (state.bracket?.phase === "playing") {
      handleTwoStep(e.currentTarget, "Sure?", () => {
        cycleEra();
        bracketCtrl?.restart();
      });
      return;
    }
    cycleEra();
    bracketCtrl?.restart();
  });
  refs.quizEraBtn?.addEventListener("click", () => {
    cycleEra();
    if (state.activeScreen === "arena-quiz") quizCtrl?.startRound();
  });
  refs.auxEraBtn?.addEventListener("click", () => {
    cycleEra();
    if (state.activeScreen === "arena-aux") auxCtrl?.nextTrack();
  });
  refs.bracketPeakBtn?.addEventListener("click", (e) => {
    if (state.bracket?.phase === "playing") {
      handleTwoStep(e.currentTarget, "Sure?", () => {
        togglePeak();
        bracketCtrl?.restart();
      });
      return;
    }
    togglePeak();
    bracketCtrl?.restart();
  });
  refs.quizPeakBtn?.addEventListener("click", () => {
    togglePeak();
    if (state.activeScreen === "arena-quiz") quizCtrl?.startRound();
  });
  refs.auxPeakBtn?.addEventListener("click", () => {
    togglePeak();
    if (state.activeScreen === "arena-aux") auxCtrl?.nextTrack();
  });
  syncEraButtons();
  syncPeakButtons();

  function syncBlindButton() {
    const on = Boolean(state.settings.blindBracket);
    if (!refs.bracketBlindBtn) return;
    refs.bracketBlindBtn.setAttribute("aria-pressed", String(on));
    refs.bracketBlindBtn.classList.toggle("is-blind-on", on);
  }
  refs.bracketBlindBtn?.addEventListener("click", () => {
    state.settings.blindBracket = !state.settings.blindBracket;
    saveState(state, { scope: "meta" });
    syncBlindButton();
    bracketCtrl?.render();
    toast(state.settings.blindBracket ? "BLIND mode ON (titles & art hidden)" : "BLIND mode OFF");
  });
  syncBlindButton();

  function applyTheme() {
    const isLight = state.settings.theme === "light";
    document.documentElement.dataset.theme = isLight ? "light" : "dark";
    if (refs.themeBtn) refs.themeBtn.textContent = isLight ? "☾" : "☀";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isLight ? "#f4f5f9" : "#08080e");
  }
  refs.themeBtn?.addEventListener("click", () => {
    state.settings.theme = state.settings.theme === "light" ? "dark" : "light";
    saveState(state, { scope: "meta" });
    applyTheme();
  });
  applyTheme();

  bracketCtrl.render();
  quizCtrl.renderHud();
  libraryCtrl.render({ force: true });
  wakeLock.request();
}

state.activeScreen = "arena-bracket";
bootstrap();
