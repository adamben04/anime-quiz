// Embedded Shows Bracket (32 / 64) + Blind 1-10 Rank using SHOWS_DATA.
// Uses slug IDs so data updates never corrupt saved brackets.

import { SHOWS_DATA } from "./data/shows-data.js";
import { shuffleArray } from "./util.js";

const SHOW_BRACKET_KEY = "shows-bracket-v7";
const bySlug = new Map(SHOWS_DATA.map((s) => [s.id, s]));

function labelRound(n) {
  if (n === 2) return "FINAL";
  if (n === 4) return "SEMIFINALS";
  if (n === 8) return "QUARTERFINALS";
  return `ROUND OF ${n}`;
}

export function initShowsBracket(container, { toast }) {
  if (!container) return { render: () => {} };
  let state = null;
  let voteLockUntil = 0;

  function save() {
    try { localStorage.setItem(SHOW_BRACKET_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }

  function start(size = 32) {
    const pool = shuffleArray(SHOWS_DATA.slice()).slice(0, Math.min(size, SHOWS_DATA.length));
    state = { size: pool.length, round: pool.map((x) => x.id), next: [], idx: 0, champ: null, hist: [] };
    save();
    render();
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(SHOW_BRACKET_KEY) || "null");
      if (saved && Array.isArray(saved.round) && saved.round.every((id) => bySlug.has(id))) {
        state = saved;
        return;
      }
    } catch { /* ignore */ }
    start(32);
  }

  function vote(side) {
    if (!state || state.champ !== null || Date.now() < voteLockUntil) return;
    voteLockUntil = Date.now() + 280;
    state.hist.push(JSON.stringify({ round: state.round, next: state.next, idx: state.idx, champ: state.champ }));
    if (state.hist.length > 20) state.hist.shift();
    state.next.push(state.round[state.idx * 2 + side]);
    state.idx += 1;
    if (state.idx >= state.round.length / 2) {
      if (state.next.length === 1) state.champ = state.next[0];
      else { state.round = state.next; state.next = []; state.idx = 0; }
    }
    save();
    render();
  }

  function undo() {
    if (!state?.hist?.length) return;
    Object.assign(state, JSON.parse(state.hist.pop()));
    save();
    render();
  }

  function render() {
    if (!state) restore();
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "shows-embed";

    const bar = document.createElement("div");
    bar.className = "shows-embed-bar";
    const done = state.champ !== null;
    const totalMatches = Math.max(1, state.size - 1);
    const doneMatches = (state.size - state.round.length) + state.idx;
    const pct = done ? 100 : Math.round((doneMatches / totalMatches) * 100);

    const status = document.createElement("span");
    status.className = "top-pill";
    status.textContent = done ? `WINNER · ${state.size}` : `${labelRound(state.round.length)} · ${state.idx + 1}/${state.round.length / 2}`;
    const actions = document.createElement("div");
    actions.className = "shows-embed-actions";
    const undoBtn = document.createElement("button");
    undoBtn.type = "button"; undoBtn.className = "icon-pill"; undoBtn.textContent = "↩";
    undoBtn.disabled = !state.hist.length; undoBtn.setAttribute("aria-label", "Undo");
    undoBtn.onclick = undo;
    const newBtn = document.createElement("button");
    newBtn.type = "button"; newBtn.className = "icon-pill"; newBtn.textContent = "New";
    newBtn.onclick = () => start(state.size);
    actions.append(undoBtn, newBtn);
    bar.append(status, actions);
    wrap.appendChild(bar);

    const prog = document.createElement("div");
    prog.className = "bracket-progress";
    prog.innerHTML = `<div class="bracket-progress-fill" style="width:${pct}%"></div>`;
    wrap.appendChild(prog);

    const sizes = document.createElement("div");
    sizes.className = "size-strip";
    for (const sz of [32, 64]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "size-chip"; b.textContent = String(sz);
      b.setAttribute("aria-pressed", String(state.size === sz));
      b.onclick = () => { if (sz !== state.size || state.champ !== null) start(sz); };
      sizes.appendChild(b);
    }
    wrap.appendChild(sizes);

    if (done) {
      const c = bySlug.get(state.champ);
      const champ = document.createElement("div");
      champ.className = "champion-card";
      champ.innerHTML = `
        <img class="champion-art" src="${c.img}" alt="" referrerpolicy="no-referrer" style="aspect-ratio:2/3">
        <p class="champion-kicker">WINNER</p>
        <h2 class="champion-title"></h2>
        <p class="champion-meta">${c.genre} · ${c.year}</p>
        <button type="button" class="action-btn primary">New Bracket</button>
      `;
      champ.querySelector(".champion-title").textContent = c.name;
      champ.querySelector("button").onclick = () => start(state.size);
      wrap.appendChild(champ);
      container.appendChild(wrap);
      return;
    }

    const l = bySlug.get(state.round[state.idx * 2]);
    const r = bySlug.get(state.round[state.idx * 2 + 1]);
    const gate = document.createElement("div");
    gate.className = "shows-gate";
    const mkCard = (s, side) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "g-poster-card shows-card";
      b.innerHTML = `
        <img class="card-art" src="${s.img}" alt="" referrerpolicy="no-referrer" style="opacity:1;object-position:center 22%">
        <div class="card-scrim"></div>
        <div class="g-poster-text">
          <span class="shows-card-name"></span>
          <span class="shows-card-meta">${s.genre} · ${s.year}</span>
        </div>
      `;
      b.querySelector(".shows-card-name").textContent = s.name;
      b.onclick = () => vote(side);
      return b;
    };
    const vs = document.createElement("div");
    vs.className = "vs-divider";
    vs.innerHTML = '<span class="vs-line"></span><span class="vs-pill">VS</span><span class="vs-line"></span>';
    gate.append(mkCard(l, 0), vs, mkCard(r, 1));
    wrap.appendChild(gate);
    container.appendChild(wrap);
  }

  restore();
  return { render };
}

export function initShowsRank(container, { toast }) {
  if (!container) return { render: () => {}, startNew: () => {} };
  let queue = [];
  let slots = Array(10).fill(null);
  let cur = null;

  function startNew() {
    const picked = shuffleArray(SHOWS_DATA.slice()).slice(0, 10);
    slots = Array(10).fill(null);
    cur = picked.shift() || null;
    queue = picked;
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "shows-embed";

    const done = slots.filter(Boolean).length;
    const bar = document.createElement("div");
    bar.className = "shows-embed-bar";
    bar.innerHTML = `<span class="top-pill accent">${done >= 10 ? "DONE" : `${done + 1} / 10`}</span>`;
    const newBtn = document.createElement("button");
    newBtn.type = "button"; newBtn.className = "icon-pill"; newBtn.textContent = "New";
    newBtn.onclick = startNew;
    bar.appendChild(newBtn);
    wrap.appendChild(bar);

    if (cur) {
      const card = document.createElement("div");
      card.className = "shows-rank-cur";
      card.innerHTML = `
        <img class="shows-rank-poster" src="${cur.img}" alt="" referrerpolicy="no-referrer">
        <div class="shows-rank-info">
          <div class="shows-rank-name"></div>
          <div class="shows-rank-meta">${cur.genre} · ${cur.year}</div>
        </div>
      `;
      card.querySelector(".shows-rank-name").textContent = cur.name;
      wrap.appendChild(card);
    }

    const grid = document.createElement("div");
    grid.className = "rank-slots";
    slots.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `rank-slot${s ? " is-filled" : ""}`;
      b.disabled = Boolean(s) || !cur;
      b.innerHTML = `<span class="rank-num">${i + 1}</span>`;
      if (s) {
        const th = document.createElement("img");
        th.className = "shows-slot-thumb"; th.src = s.img; th.alt = ""; th.referrerPolicy = "no-referrer";
        b.appendChild(th);
      }
      const txt = document.createElement("span");
      txt.className = "rank-slot-text";
      if (s) {
        const t = document.createElement("span"); t.className = "rank-slot-title"; t.textContent = s.name;
        const y = document.createElement("span"); y.className = "rank-slot-empty"; y.textContent = String(s.year);
        txt.append(t, y);
      } else {
        const e = document.createElement("span"); e.className = "rank-slot-empty"; e.textContent = "Tap to place";
        txt.appendChild(e);
      }
      b.appendChild(txt);
      b.onclick = () => {
        if (!cur || slots[i]) return;
        slots[i] = cur;
        cur = queue.shift() || null;
        render();
        if (!cur) toast("Top 10 locked in!");
      };
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    if (done >= 10) {
      const row = document.createElement("div");
      row.className = "rank-done-actions";
      const cp = document.createElement("button");
      cp.type = "button"; cp.className = "action-btn secondary"; cp.textContent = "COPY LIST";
      cp.onclick = () => {
        const text = ["My Blind Anime Top 10:", ...slots.map((s, i) => `${i + 1}. ${s.name}`)].join("\n");
        navigator.clipboard?.writeText(text).then(() => toast("Copied Top 10!")).catch(() => toast("Couldn't copy"));
      };
      const ag = document.createElement("button");
      ag.type = "button"; ag.className = "action-btn primary"; ag.textContent = "NEW 10"; ag.onclick = startNew;
      row.append(cp, ag);
      wrap.appendChild(row);
    }

    container.appendChild(wrap);
  }

  startNew();
  return { render, startNew };
}
