// Organized Games Hub launcher (Audio · Quick Trivia · Debates).
// Keeps game streaks in its own key (anime-music-arena.v5.games) so it can
// never affect songs, bracket, or quiz persistence.

import { mountPowerscale } from "./games/powerscale.js";
import { mountHigherLower } from "./games/higher-lower.js";
import { mountAnidle } from "./games/anidle.js";
import { mountClueQuiz } from "./games/clue-quiz.js";
import { mountImpostor } from "./games/impostor.js";
import { mountConnections } from "./games/connections.js";
import { mountPosterQuiz } from "./games/poster-quiz.js";
import { mountAkinator } from "./games/akinator.js";
import { mountHangman } from "./games/hangman.js";
import { mountAudioSteps } from "./games/audio-steps.js";

const GAMES_KEY = "anime-music-arena.v5.games";

function loadGameStats() {
  try { return JSON.parse(localStorage.getItem(GAMES_KEY) || "{}") || {}; } catch { return {}; }
}
function saveGameStats(stats) {
  try { localStorage.setItem(GAMES_KEY, JSON.stringify(stats)); } catch { /* ignore */ }
}

const SECTIONS = [
  {
    title: "Audio",
    items: [
      { id: "song-quiz", name: "Song Quiz (15s)", sub: "4 choices · PEAK & RAND 1.5×" },
      { id: "audio-steps", name: "1s → 10s Challenge", sub: "Guess earlier for more points" },
    ],
  },
  {
    title: "Quick Trivia",
    items: [
      { id: "higher-lower", name: "Higher / Lower", sub: "MAL score, pop, episodes, year" },
      { id: "anidle", name: "Anidle", sub: "6-clue anime Wordle" },
      { id: "poster-quiz", name: "Poster Reveal", sub: "Zoomed-in or blurred" },
      { id: "clue-quiz", name: "Clue Quiz", sub: "Badly explained · Emoji · Words (1–3 clues)" },
      { id: "impostor", name: "Impostor", sub: "Find the odd one out" },
      { id: "connections", name: "Connections", sub: "4×4 hidden categories" },
      { id: "akinator", name: "Reverse Akinator", sub: "5 clues, hard → easy" },
      { id: "hangman", name: "Hangman", sub: "Guess the anime title" },
    ],
  },
  {
    title: "Debates",
    items: [
      { id: "powerscale", name: "Power Scaling", sub: "Tier-matched who wins?" },
      { id: "mcv", name: "MC vs Villain", sub: "Cross-universe scenarios" },
    ],
  },
];

export function initGamesHub(ctx) {
  const { refs } = ctx;
  const hubEl = refs.gamesHub;
  const stageEl = refs.gamesStage;
  const backBtn = refs.gamesBackBtn;
  const titleEl = refs.gamesTitle;
  if (!hubEl || !stageEl) return { showHub: () => {}, stop: () => {} };

  const stats = loadGameStats();
  let activeHandle = null;

  const gameCtx = {
    toast: ctx.toast,
    playable: ctx.playable,
    audio: refs.quizAudio,
    saveSongs: () => ctx.save({ scope: "songs", debounce: true }),
    getStat: (k, fallback = 0) => (stats[k] ?? fallback),
    saveStat: (k, v) => { stats[k] = v; saveGameStats(stats); },
  };

  function stop() {
    if (activeHandle?.destroy) {
      try { activeHandle.destroy(); } catch { /* ignore */ }
    }
    activeHandle = null;
    stageEl.innerHTML = "";
    refs.quizAudio.pause();
  }

  function showHub() {
    stop();
    stageEl.hidden = true;
    stageEl.innerHTML = "";
    hubEl.hidden = false;
    if (backBtn) backBtn.hidden = true;
    if (titleEl) titleEl.textContent = "GAMES";
  }

  function launch(id, name) {
    if (id === "song-quiz") {
      stop();
      ctx.openScreen?.("arena-quiz");
      return;
    }
    stop();
    ctx.stopBracketPreview?.();
    ctx.rankStop?.();
    ctx.quizStop?.();
    ctx.auxStop?.();
    hubEl.hidden = true;
    stageEl.hidden = false;
    stageEl.innerHTML = "";
    if (backBtn) backBtn.hidden = false;
    if (titleEl) titleEl.textContent = name.toUpperCase();

    const mounts = {
      "audio-steps": () => mountAudioSteps(stageEl, gameCtx),
      "higher-lower": () => mountHigherLower(stageEl, gameCtx),
      anidle: () => mountAnidle(stageEl, gameCtx),
      "poster-quiz": () => mountPosterQuiz(stageEl, gameCtx),
      "clue-quiz": () => mountClueQuiz(stageEl, gameCtx),
      impostor: () => mountImpostor(stageEl, gameCtx),
      connections: () => mountConnections(stageEl, gameCtx),
      akinator: () => mountAkinator(stageEl, gameCtx),
      hangman: () => mountHangman(stageEl, gameCtx),
      powerscale: () => mountPowerscale(stageEl, { ...gameCtx, mode: "scale" }),
      mcv: () => mountPowerscale(stageEl, { ...gameCtx, mode: "mcv" }),
    };
    const fn = mounts[id];
    if (fn) {
      try {
        activeHandle = fn() || null;
      } catch {
        ctx.toast("Couldn't open game — try again");
        showHub();
      }
    }
  }

  function renderHub() {
    hubEl.innerHTML = "";
    for (const sec of SECTIONS) {
      const group = document.createElement("div");
      group.className = "hub-group";
      const h = document.createElement("div");
      h.className = "section-label";
      h.textContent = sec.title.toUpperCase();
      const grid = document.createElement("div");
      grid.className = "hub-grid";
      for (const item of sec.items) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "hub-card";
        b.dataset.game = item.id;
        b.innerHTML = `<span class="hub-card-name"></span><span class="hub-card-sub"></span>`;
        b.querySelector(".hub-card-name").textContent = item.name;
        b.querySelector(".hub-card-sub").textContent = item.sub;
        b.onclick = () => launch(item.id, item.name);
        grid.appendChild(b);
      }
      group.append(h, grid);
      hubEl.appendChild(group);
    }
  }

  backBtn?.addEventListener("click", showHub);
  renderHub();
  showHub();

  return { showHub, launch, stop };
}
