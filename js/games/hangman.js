import { SHOWS_DATA } from "../data/shows-data.js";

const KB_ROWS = [
  "QWERTYUIOP".split(""),
  "ASDFGHJKL".split(""),
  "ZXCVBNM".split(""),
];
const MAX_MISS = 6;

export function mountHangman(container, { toast }) {
  let target = null;
  let guessed = new Set();
  let misses = 0;

  function nextRound() {
    const clean = SHOWS_DATA.filter((s) => s.name.length <= 24 && /^[a-z0-9 :;'-]+$/i.test(s.name));
    target = clean[Math.floor(Math.random() * clean.length)];
    guessed = new Set();
    misses = 0;
    render();
  }

  function isSolved() {
    return target.name.toUpperCase().split("").every((ch) => !/[A-Z]/.test(ch) || guessed.has(ch));
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const solved = isSolved();
    const lost = misses >= MAX_MISS && !solved;
    const done = solved || lost;

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>${target.year} · ${target.genres[0]}</span><span>Misses: <strong>${misses} / ${MAX_MISS}</strong></span>`;
    wrap.appendChild(bar);

    // Clear word-by-word groups so multi-word titles ALWAYS show proper spaces!
    const display = document.createElement("div");
    display.className = "hangman-word";
    const words = target.name.toUpperCase().split(" ");
    for (const word of words) {
      const wg = document.createElement("span");
      wg.className = "hm-word-group";
      for (const ch of word.split("")) {
        const slot = document.createElement("span");
        const isLetter = /[A-Z]/.test(ch);
        slot.className = isLetter ? "hm-slot" : "hm-punct";
        slot.textContent = (!isLetter || guessed.has(ch) || lost) ? ch : "";
        wg.appendChild(slot);
      }
      display.appendChild(wg);
    }
    wrap.appendChild(display);

    if (!done) {
      const kb = document.createElement("div");
      kb.className = "hangman-kb-rows";
      for (const rowKeys of KB_ROWS) {
        const row = document.createElement("div");
        row.className = "hangman-kb-row";
        for (const ch of rowKeys) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "kb-key";
          if (guessed.has(ch)) {
            b.disabled = true;
            b.classList.add(target.name.toUpperCase().includes(ch) ? "is-hit" : "is-miss");
          }
          b.textContent = ch;
          b.onclick = () => {
            if (guessed.has(ch)) return;
            guessed.add(ch);
            if (!target.name.toUpperCase().includes(ch)) misses += 1;
            if (isSolved()) toast("Solved!");
            else if (misses >= MAX_MISS) toast(`It was ${target.name}`);
            render();
          };
          row.appendChild(b);
        }
        kb.appendChild(row);
      }
      wrap.appendChild(kb);
    } else {
      const card = document.createElement("div");
      card.className = `reveal-card ${solved ? "is-correct" : "is-wrong"}`;
      card.innerHTML = `<p class="reveal-headline">${solved ? "NICE!" : "MISSED"}</p><p class="reveal-title"></p>`;
      card.querySelector(".reveal-title").textContent = target.name;
      wrap.appendChild(card);

      const next = document.createElement("button");
      next.type = "button"; next.className = "action-btn primary"; next.textContent = "Next Title →"; next.onclick = nextRound;
      wrap.appendChild(next);
    }

    container.appendChild(wrap);
  }

  nextRound();
  return {};
}
