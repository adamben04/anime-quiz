import { SHOWS_DATA } from "../data/shows-data.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

// Split by grapheme cluster so ZWJ/VS16 emoji sequences stay intact.
export function splitEmoji(str) {
  const s = String(str || "");
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)]
      .map((seg) => seg.segment)
      .filter(Boolean);
  }
  return Array.from(s);
}

function clampAmount(count) {
  const n = Math.floor(Number(count));
  return Number.isFinite(n) ? Math.max(1, Math.min(3, n)) : 3;
}

export function emojiClue(str, count) {
  return splitEmoji(str).slice(0, clampAmount(count)).join("");
}

export function wordClue(str, count) {
  return String(str || "")
    .split("·")
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, clampAmount(count))
    .join(" · ");
}

export function mountClueQuiz(container, { toast, getStat, saveStat }) {
  let mode = "bad"; // "bad" | "emoji" | "words"
  let clueAmount = [1, 2, 3].includes(Number(getStat?.("clueAmount", 3)))
    ? Number(getStat("clueAmount", 3))
    : 3;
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
    for (const [id, lbl] of [["bad", "Badly Explained"], ["emoji", "Emoji"], ["words", "Words"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "seg-btn"; b.textContent = lbl;
      b.setAttribute("aria-pressed", String(mode === id));
      b.onclick = () => { mode = id; nextRound(); };
      seg.appendChild(b);
    }
    wrap.appendChild(seg);

    if (mode !== "bad") {
      const amountRow = document.createElement("div");
      amountRow.className = "seg-row";
      const amtLabel = document.createElement("span");
      amtLabel.className = "seg-label";
      amtLabel.textContent = "Show:";
      amountRow.appendChild(amtLabel);
      for (const n of [1, 2, 3]) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "seg-btn"; b.textContent = String(n);
        b.setAttribute("aria-pressed", String(clueAmount === n));
        b.setAttribute("aria-label", `Show ${n} clue${n === 1 ? "" : "s"}`);
        b.onclick = () => { clueAmount = n; saveStat?.("clueAmount", n); render(); };
        amountRow.appendChild(b);
      }
      wrap.appendChild(amountRow);
    }

    const clueBox = document.createElement("div");
    clueBox.className = "g-prompt";
    const clue = mode === "bad"
      ? target.badSummary
      : (mode === "emoji" ? emojiClue(target.emoji, clueAmount) : wordClue(target.threeWords, clueAmount));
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
