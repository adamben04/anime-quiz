import { SHOWS_DATA } from "../data/shows-data.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

export function buildImpostorRound() {
  const rules = [
    { label: "Studio", fn: (s) => s.studio },
    { label: "Source material", fn: (s) => s.source },
    { label: "Primary genre", fn: (s) => s.genres[0] },
    { label: "Release status", fn: (s) => s.status },
  ];
  for (let tries = 0; tries < 30; tries += 1) {
    const rule = rules[Math.floor(Math.random() * rules.length)];
    const byVal = new Map();
    for (const s of SHOWS_DATA) {
      const v = rule.fn(s);
      if (!byVal.has(v)) byVal.set(v, []);
      byVal.get(v).push(s);
    }
    const valid = [...byVal.entries()].filter(([, list]) => list.length >= 4);
    if (!valid.length) continue;
    const [val, group] = valid[Math.floor(Math.random() * valid.length)];
    const crew = shuffle(group).slice(0, 3);
    const outsiders = SHOWS_DATA.filter((s) => rule.fn(s) !== val);
    const imp = outsiders[Math.floor(Math.random() * outsiders.length)];
    return {
      ruleLabel: `3 share the same ${rule.label}: ${val}`,
      impostorId: imp.id,
      impostorReason: `${imp.name} is ${rule.fn(imp)}`,
      options: shuffle([...crew, imp]),
    };
  }
  return null;
}

export function mountImpostor(container, { toast }) {
  let score = 0;
  let round = null;
  let picked = null;

  function next() { round = buildImpostorRound(); picked = null; render(); }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Score: <strong>${score}</strong></span><span>Odd One Out</span>`;
    wrap.appendChild(bar);

    const prompt = document.createElement("div");
    prompt.className = "g-prompt";
    prompt.innerHTML = `<div class="g-kicker">FIND THE IMPOSTOR</div><div class="g-prompt-text">${picked ? round.ruleLabel : "3 shows share a hidden rule. Tap the 1 impostor."}</div>`;
    wrap.appendChild(prompt);

    const grid = document.createElement("div");
    grid.className = "impostor-grid";
    for (const s of round.options) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "g-poster-card is-compact";
      if (picked !== null) {
        if (s.id === round.impostorId) b.classList.add("is-correct");
        else if (s.id === picked) b.classList.add("is-wrong");
        else b.classList.add("is-dim");
        b.disabled = true;
      }
      b.innerHTML = `<img class="card-art" src="${s.img}" alt="" referrerpolicy="no-referrer"><div class="card-scrim"></div><div class="g-poster-text"><span class="panel-anime"></span></div>`;
      b.querySelector(".panel-anime").textContent = s.name;
      b.onclick = () => {
        picked = s.id;
        if (s.id === round.impostorId) { score += 1; toast("Found the impostor!"); }
        else toast(`Nope — ${round.impostorReason}`);
        render();
      };
      grid.appendChild(b);
    }
    wrap.appendChild(grid);

    if (picked !== null) {
      const note = document.createElement("p");
      note.className = "list-summary";
      note.textContent = round.impostorReason;
      wrap.appendChild(note);
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "action-btn primary"; btn.textContent = "Next →"; btn.onclick = next;
      wrap.appendChild(btn);
    }

    container.appendChild(wrap);
  }

  next();
  return {};
}
