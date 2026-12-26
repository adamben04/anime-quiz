import { buildChoices, pickQuizSong } from "../quiz.js";
import { isSafeMediaUrl, isPreviewExpired, refreshPreviewUrl } from "../api.js";

const STEPS = [
  { sec: 1, pts: 1000 },
  { sec: 3, pts: 600 },
  { sec: 5, pts: 350 },
  { sec: 10, pts: 150 },
];

export function mountAudioSteps(container, { playable, toast, audio, saveSongs }) {
  let score = 0;
  let stepIdx = 0;
  let target = null;
  let choices = null;
  let picked = null;
  let clipTimer = null;
  let recent = [];
  let destroyed = false;
  let playGen = 0;

  function stopClip() {
    playGen += 1;
    clearTimeout(clipTimer);
    clipTimer = null;
    audio.pause();
    audio.currentTime = 0;
  }

  async function playCurrent(skipCount = 0) {
    if (!target || destroyed) return;
    stopClip();
    const myGen = playGen;
    if (!isSafeMediaUrl(target.previewUrl) || isPreviewExpired(target.previewUrl)) {
      await refreshPreviewUrl(target);
      if (destroyed || myGen !== playGen) return;
      saveSongs?.();
    }
    if (!isSafeMediaUrl(target.previewUrl)) {
      if (skipCount < 2) {
        toast("No clip available — skipping");
        return nextRound(skipCount + 1);
      }
      toast("Couldn't load clips — check connection");
      return;
    }
    audio.src = target.previewUrl;
    audio.currentTime = 0;
    const ms = STEPS[stepIdx].sec * 1000;
    audio.play().then(() => {
      if (destroyed || myGen !== playGen) return;
      clipTimer = setTimeout(() => {
        if (!destroyed && myGen === playGen) audio.pause();
      }, ms);
    }).catch(() => {
      if (!destroyed && myGen === playGen) toast("Tap Play again");
    });
  }

  function nextRound(skipCount = 0) {
    stopClip();
    const pool = playable();
    if (pool.length < 4) {
      container.innerHTML = `<div class="game-panel"><p class="list-summary">Need 4+ playable songs in your filter.</p></div>`;
      return;
    }
    const fresh = pool.filter((s) => isSafeMediaUrl(s.previewUrl) && !isPreviewExpired(s.previewUrl));
    const pickFrom = fresh.length >= 2 ? fresh : pool;
    target = pickQuizSong(pickFrom, target?.id || null, Math.random, recent);
    recent.push(target.id);
    if (recent.length > 20) recent.shift();
    choices = buildChoices(target, pool);
    stepIdx = 0;
    picked = null;
    render();
    playCurrent(skipCount);
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Score: <strong>${score}</strong></span><span>Worth: <strong>${STEPS[stepIdx].pts} pts</strong></span>`;
    wrap.appendChild(bar);

    const prompt = document.createElement("div");
    prompt.className = "g-prompt";
    prompt.innerHTML = `<div class="g-kicker">AUDIO CHALLENGE</div><div class="g-prompt-text">${STEPS[stepIdx].sec}s Clip</div>`;
    wrap.appendChild(prompt);

    const controls = document.createElement("div");
    controls.className = "btn-row";
    const playBtn = document.createElement("button");
    playBtn.type = "button"; playBtn.className = "action-btn secondary"; playBtn.textContent = `▶ Play ${STEPS[stepIdx].sec}s`;
    playBtn.onclick = playCurrent;
    controls.appendChild(playBtn);
    if (picked === null && stepIdx < STEPS.length - 1) {
      const moreBtn = document.createElement("button");
      moreBtn.type = "button"; moreBtn.className = "action-btn secondary";
      moreBtn.textContent = `Unlock ${STEPS[stepIdx + 1].sec}s`;
      moreBtn.onclick = () => { stepIdx += 1; render(); playCurrent(); };
      controls.appendChild(moreBtn);
    }
    wrap.appendChild(controls);

    const list = document.createElement("div");
    list.className = "quiz-choices";
    for (const opt of choices.options) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "choice-btn";
      if (picked !== null) {
        if (opt.id === target.id) b.classList.add("is-correct");
        else if (opt.id === picked) b.classList.add("is-wrong");
        b.disabled = true;
      }
      b.innerHTML = `<span class="choice-text"><span class="choice-anime"></span><span class="choice-label"></span></span>`;
      b.querySelector(".choice-anime").textContent = opt.anime || opt.artist;
      b.querySelector(".choice-label").textContent = opt.title;
      b.onclick = () => {
        stopClip();
        picked = opt.id;
        if (opt.id === target.id) { score += STEPS[stepIdx].pts; toast(`+${STEPS[stepIdx].pts} pts!`); }
        else toast(`It was ${target.title}`);
        render();
      };
      list.appendChild(b);
    }
    wrap.appendChild(list);

    if (picked !== null) {
      const next = document.createElement("button");
      next.type = "button"; next.className = "action-btn primary"; next.textContent = "Next →"; next.onclick = nextRound;
      wrap.appendChild(next);
    }

    container.appendChild(wrap);
  }

  nextRound();
  return { destroy: () => { destroyed = true; stopClip(); } };
}
