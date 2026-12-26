import { SHOWS_DATA } from "../data/shows-data.js";

const METRICS = [
  { id: "malScore", short: "Score", key: "malScore", label: "Higher MAL Score?", fmt: (s) => `${s.malScore.toFixed(2)} ★` },
  { id: "membersM", short: "Popular", key: "membersM", label: "More Popular (MAL)?", fmt: (s) => `${s.membersM.toFixed(2)}M` },
  { id: "episodes", short: "Episodes", key: "episodes", label: "More Episodes?", fmt: (s) => `${s.episodes} ep` },
  { id: "year", short: "Older", key: "year", label: "Released Earlier?", fmt: (s) => String(s.year), lowerWins: true },
];

export function mountHigherLower(container, { saveStat, getStat, toast }) {
  let filter = "all"; // "all" | "malScore" | "membersM" | "episodes" | "year"
  let streak = 0;
  let best = getStat("hlBest", 0);
  let metric = null;
  let a = null;
  let b = null;
  let revealed = false;
  let pickedSide = null;

  function pickMetric() {
    if (filter !== "all") return METRICS.find((m) => m.id === filter) || METRICS[0];
    return METRICS[Math.floor(Math.random() * METRICS.length)];
  }

  function nextRound() {
    metric = pickMetric();
    const pool = SHOWS_DATA.slice();
    a = pool[Math.floor(Math.random() * pool.length)];
    const candidates = pool.filter((s) => s.id !== a.id && s[metric.key] !== a[metric.key]);
    b = candidates[Math.floor(Math.random() * candidates.length)];
    revealed = false;
    pickedSide = null;
    render();
  }

  function winnerSide() {
    const va = a[metric.key];
    const vb = b[metric.key];
    const aWins = metric.lowerWins ? va < vb : va > vb;
    return aWins ? 0 : 1;
  }

  function guess(side) {
    if (revealed) return;
    revealed = true;
    pickedSide = side;
    const correct = side === winnerSide();
    if (correct) {
      streak += 1;
      if (streak > best) { best = streak; saveStat("hlBest", best); }
      toast(`✓ Correct! Streak ${streak}`);
    } else {
      toast("✗ Wrong! Streak reset");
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

    // Metric selector row
    const seg = document.createElement("div");
    seg.className = "seg-row";
    for (const [id, lbl] of [["all", "All"], ...METRICS.map((m) => [m.id, m.short])]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg-btn";
      btn.textContent = lbl;
      btn.setAttribute("aria-pressed", String(filter === id));
      btn.onclick = () => { filter = id; nextRound(); };
      seg.appendChild(btn);
    }
    wrap.appendChild(seg);

    const prompt = document.createElement("div");
    prompt.className = "g-prompt";
    prompt.innerHTML = `<div class="g-kicker">HIGHER / LOWER</div><div class="g-prompt-text">${metric.label}</div>`;
    wrap.appendChild(prompt);

    const winIdx = winnerSide();
    const mkCard = (s, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "g-poster-card";
      let badge = "";
      if (revealed) {
        const isWin = idx === winIdx;
        const isPickedWrong = pickedSide === idx && !isWin;
        btn.disabled = true;
        btn.classList.add(isWin ? "is-winner" : (isPickedWrong ? "is-loser" : "is-dim"));
        const loseText = metric.lowerWins ? "NEWER" : "LOWER";
        badge = isWin
          ? `<span class="g-result-badge is-win">✓ WINNER</span>`
          : `<span class="g-result-badge is-lose">${isPickedWrong ? "✗ YOUR PICK" : loseText}</span>`;
      }
      btn.innerHTML = `
        <img class="card-art" src="${s.img}" alt="" referrerpolicy="no-referrer">
        <div class="card-scrim"></div>
        ${badge}
        <div class="g-poster-text">
          <span class="panel-anime"></span>
          <span class="g-val${revealed ? " is-big" : ""}">${revealed ? metric.fmt(s) : "Tap to pick"}</span>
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
      next.textContent = "Next Round →";
      next.onclick = nextRound;
      wrap.appendChild(next);
    }
    container.appendChild(wrap);
  }

  nextRound();
  return {};
}
