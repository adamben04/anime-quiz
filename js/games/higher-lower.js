import { SHOWS_DATA } from "../data/shows-data.js";

const METRICS = [
  { key: "malScore", label: "Higher MAL Score?", fmt: (s) => `${s.malScore.toFixed(2)} ★` },
  { key: "membersM", label: "More Popular (MAL)?", fmt: (s) => `${s.membersM.toFixed(2)}M` },
  { key: "episodes", label: "More Episodes?", fmt: (s) => `${s.episodes} ep` },
  { key: "year", label: "Released Earlier?", fmt: (s) => String(s.year), lowerWins: true },
];

export function mountHigherLower(container, { saveStat, getStat, toast }) {
  let streak = 0;
  let best = getStat("hlBest", 0);
  let metric = null;
  let a = null;
  let b = null;
  let revealed = false;
  let pickedSide = null;

  function nextRound() {
    metric = METRICS[Math.floor(Math.random() * METRICS.length)];
    const pool = SHOWS_DATA.slice();
    a = pool[Math.floor(Math.random() * pool.length)];
    const candidates = pool.filter((s) => s.id !== a.id && s[metric.key] !== a[metric.key]);
    b = candidates[Math.floor(Math.random() * candidates.length)];
    revealed = false;
    pickedSide = null;
    render();
  }

  function guess(side) {
    if (revealed) return;
    revealed = true;
    pickedSide = side;
    const va = a[metric.key];
    const vb = b[metric.key];
    const aWins = metric.lowerWins ? va < vb : va > vb;
    const correct = (side === 0 && aWins) || (side === 1 && !aWins);
    if (correct) {
      streak += 1;
      if (streak > best) { best = streak; saveStat("hlBest", best); }
      toast(`Correct! Streak ${streak}`);
    } else {
      toast("Wrong! Streak reset");
      streak = 0;
    }
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Streak: <strong>${streak}</strong></span><span>Best: <strong>${best}</strong></span>`;
    wrap.appendChild(bar);

    const prompt = document.createElement("div");
    prompt.className = "g-prompt";
    prompt.innerHTML = `<div class="g-kicker">HIGHER / LOWER</div><div class="g-prompt-text">${metric.label}</div>`;
    wrap.appendChild(prompt);

    const mkCard = (s, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "g-poster-card";
      if (revealed) {
        const va = a[metric.key], vb = b[metric.key];
        const aWins = metric.lowerWins ? va < vb : va > vb;
        const isWin = (idx === 0 && aWins) || (idx === 1 && !aWins);
        btn.classList.add(isWin ? "is-correct" : (pickedSide === idx ? "is-wrong" : "is-dim"));
      }
      btn.innerHTML = `
        <img class="card-art" src="${s.img}" alt="" referrerpolicy="no-referrer">
        <div class="card-scrim"></div>
        <div class="g-poster-text">
          <span class="panel-anime"></span>
          <span class="g-val">${revealed ? metric.fmt(s) : "Tap to pick"}</span>
        </div>
      `;
      btn.querySelector(".panel-anime").textContent = s.name;
      btn.onclick = () => guess(idx);
      return btn;
    };

    wrap.appendChild(mkCard(a, 0));
    const vs = document.createElement("div");
    vs.className = "vs-divider";
    vs.innerHTML = '<span class="vs-line"></span><span class="vs-pill">VS</span><span class="vs-line"></span>';
    wrap.appendChild(vs);
    wrap.appendChild(mkCard(b, 1));

    if (revealed) {
      const next = document.createElement("button");
      next.type = "button";
      next.className = "action-btn primary";
      next.textContent = "Next →";
      next.onclick = nextRound;
      wrap.appendChild(next);
    }
    container.appendChild(wrap);
  }

  nextRound();
  return {};
}
