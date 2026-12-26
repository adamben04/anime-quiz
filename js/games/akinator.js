import { SHOWS_DATA } from "../data/shows-data.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

function broadEra(y) {
  if (y < 2010) return "Classic era (pre-2010)";
  if (y < 2020) return "2010s era";
  return "Modern era (2020+)";
}
function lenLabel(ep) {
  if (ep <= 13) return "Short series or movie";
  if (ep <= 50) return "Medium length (1–2 seasons)";
  return "Long-running series (50+ eps)";
}

export function mountAkinator(container, { toast }) {
  let score = 0;
  let target = null;
  let clues = [];
  let shown = 1;
  let options = [];
  let picked = null;

  function nextRound() {
    target = SHOWS_DATA[Math.floor(Math.random() * SHOWS_DATA.length)];
    // Hard -> Easy (no exact year leak on clue 1!)
    clues = [
      `${broadEra(target.year)} · ${lenLabel(target.episodes)}`,
      `Genre: ${target.genre} · Source: ${target.source}`,
      `Status: ${target.status} · MAL ${target.malScore.toFixed(1)}★ range`,
      `3-word clue: ${target.threeWords}`,
      `Summary: ${target.badSummary}`,
    ];
    shown = 1;
    picked = null;
    options = shuffle([target, ...shuffle(SHOWS_DATA.filter((s) => s.id !== target.id)).slice(0, 3)]);
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const pts = Math.max(1, 6 - shown);
    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Points: <strong>${score}</strong></span><span>Worth: <strong>${pts} pt${pts === 1 ? "" : "s"}</strong></span>`;
    wrap.appendChild(bar);

    const clueList = document.createElement("div");
    clueList.className = "aki-clues";
    for (let i = 0; i < shown; i += 1) {
      const c = document.createElement("div");
      c.className = "aki-clue";
      c.innerHTML = `<span class="aki-num">${i + 1}</span><span></span>`;
      c.querySelectorAll("span")[1].textContent = clues[i];
      clueList.appendChild(c);
    }
    wrap.appendChild(clueList);

    if (picked === null && shown < clues.length) {
      const more = document.createElement("button");
      more.type = "button"; more.className = "action-btn secondary";
      more.textContent = `Next Clue (${shown}/${clues.length})`;
      more.onclick = () => { shown += 1; render(); };
      wrap.appendChild(more);
    }

    const choices = document.createElement("div");
    choices.className = "quiz-choices";
    for (const opt of options) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "choice-btn";
      if (picked !== null) {
        if (opt.id === target.id) b.classList.add("is-correct");
        else if (opt.id === picked) b.classList.add("is-wrong");
        b.disabled = true;
      }
      b.innerHTML = `<span class="choice-anime"></span>`;
      b.querySelector(".choice-anime").textContent = opt.name;
      b.onclick = () => {
        picked = opt.id;
        if (opt.id === target.id) { score += pts; toast(`+${pts} pts!`); }
        else toast(`It was ${target.name}`);
        render();
      };
      choices.appendChild(b);
    }
    wrap.appendChild(choices);

    if (picked !== null) {
      const next = document.createElement("button");
      next.type = "button"; next.className = "action-btn primary"; next.textContent = "Next →"; next.onclick = nextRound;
      wrap.appendChild(next);
    }

    container.appendChild(wrap);
  }

  nextRound();
  return {};
}
