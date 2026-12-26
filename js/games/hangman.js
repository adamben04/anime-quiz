import { SHOWS_DATA } from "../data/shows-data.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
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

    const display = document.createElement("div");
    display.className = "hangman-word";
    display.textContent = target.name.toUpperCase().split("").map((ch) => {
      if (!/[A-Z]/.test(ch)) return ch === " " ? "   " : ch;
      return (guessed.has(ch) || lost) ? ch : "_";
    }).join(" ");
    wrap.appendChild(display);

    if (!done) {
      const kb = document.createElement("div");
      kb.className = "hangman-kb";
      for (const ch of ALPHABET) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "kb-key";
        const used = guessed.has(ch);
        if (used) {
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
        kb.appendChild(b);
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
