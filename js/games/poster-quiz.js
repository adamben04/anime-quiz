import { SHOWS_DATA } from "../data/shows-data.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

export function mountPosterQuiz(container, { toast }) {
  let mode = "blur"; // default to Blurred (user preferred it over easy zoom)
  let score = 0;
  let stage = 0; // 0..3 -> 4 stages of clarity
  let target = null;
  let options = [];
  let picked = null;
  let origin = "50% 50%";

  // Much tighter zoom levels so Zoomed In is genuinely hard!
  const zoomLevels = [7.5, 4.5, 2.5, 1.0];
  const blurLevels = [32, 18, 8, 0];
  const stagePts = [500, 300, 150, 75];

  function nextRound() {
    target = SHOWS_DATA[Math.floor(Math.random() * SHOWS_DATA.length)];
    options = shuffle([target, ...shuffle(SHOWS_DATA.filter((s) => s.id !== target.id)).slice(0, 3)]);
    origin = `${15 + Math.floor(Math.random() * 70)}% ${15 + Math.floor(Math.random() * 70)}%`;
    stage = 0;
    picked = null;
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Score: <strong>${score}</strong></span><span>Worth: <strong>${stagePts[stage]} pts</strong></span>`;
    wrap.appendChild(bar);

    const seg = document.createElement("div");
    seg.className = "seg-row";
    for (const [id, lbl] of [["blur", "Blurred"], ["zoom", "Extreme Zoom"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "seg-btn"; b.textContent = lbl;
      b.setAttribute("aria-pressed", String(mode === id));
      b.onclick = () => { mode = id; nextRound(); };
      seg.appendChild(b);
    }
    wrap.appendChild(seg);

    const frame = document.createElement("div");
    frame.className = "poster-quiz-frame";
    const img = document.createElement("img");
    img.src = target.img;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    if (picked !== null) {
      img.style.transform = "scale(1)";
      img.style.filter = "none";
    } else if (mode === "zoom") {
      img.style.transformOrigin = origin;
      img.style.transform = `scale(${zoomLevels[stage]})`;
    } else {
      img.style.filter = `blur(${blurLevels[stage]}px)`;
    }
    frame.appendChild(img);
    wrap.appendChild(frame);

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
        if (opt.id === target.id) { score += stagePts[stage]; toast(`+${stagePts[stage]} pts!`); }
        else toast(`It was ${target.name}`);
        render();
      };
      choices.appendChild(b);
    }
    wrap.appendChild(choices);

    if (picked === null) {
      const rev = document.createElement("button");
      rev.type = "button"; rev.className = "action-btn secondary";
      rev.textContent = stage < 3 ? `Clearer Clue (${stage + 1}/4)` : "Max Clarity";
      rev.disabled = stage >= 3;
      rev.onclick = () => { if (stage < 3) { stage += 1; render(); } };
      wrap.appendChild(rev);
    } else {
      const next = document.createElement("button");
      next.type = "button"; next.className = "action-btn primary"; next.textContent = "Next →"; next.onclick = nextRound;
      wrap.appendChild(next);
    }

    container.appendChild(wrap);
  }

  nextRound();
  return {};
}
