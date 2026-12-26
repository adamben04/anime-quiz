import { SHOWS_DATA } from "../data/shows-data.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

export function mountClueQuiz(container, { toast }) {
  let mode = "bad"; // "bad" | "emoji" | "words"
  let score = 0;
  let streak = 0;
  let target = null;
  let options = [];
  let picked = null;

  function nextRound() {
    target = SHOWS_DATA[Math.floor(Math.random() * SHOWS_DATA.length)];
    const distractors = shuffle(SHOWS_DATA.filter((s) => s.id !== target.id)).slice(0, 3);
    options = shuffle([target, ...distractors]);
    picked = null;
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Score: <strong>${score}</strong></span><span>Streak: <strong>${streak}</strong></span>`;
    wrap.appendChild(bar);

    const seg = document.createElement("div");
    seg.className = "seg-row";
    for (const [id, lbl] of [["bad", "Badly Explained"], ["emoji", "Emoji"], ["words", "3 Words"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "seg-btn"; b.textContent = lbl;
      b.setAttribute("aria-pressed", String(mode === id));
      b.onclick = () => { mode = id; nextRound(); };
      seg.appendChild(b);
    }
    wrap.appendChild(seg);

    const clueBox = document.createElement("div");
    clueBox.className = "g-prompt";
    const clue = mode === "bad" ? target.badSummary : (mode === "emoji" ? target.emoji : target.threeWords);
    clueBox.innerHTML = `<div class="g-kicker">GUESS THE ANIME</div><div class="g-clue${mode === "emoji" ? " is-emoji" : ""}"></div>`;
    clueBox.querySelector(".g-clue").textContent = clue;
    wrap.appendChild(clueBox);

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
        if (opt.id === target.id) { score += 100; streak += 1; toast("Correct!"); }
        else { streak = 0; toast(`It was ${target.name}`); }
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
