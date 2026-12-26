import { SHOWS_DATA } from "../data/shows-data.js";

const MAX_GUESSES = 7;

export function compareGuess(guess, target) {
  const yearDir = guess.year === target.year ? "ok" : (guess.year < target.year ? "up" : "down");
  const epDir = guess.episodes === target.episodes ? "ok" : (guess.episodes < target.episodes ? "up" : "down");
  const sharedGenres = guess.genres.filter((g) => target.genres.includes(g));
  const genreState = sharedGenres.length === target.genres.length && guess.genres.length === target.genres.length
    ? "ok" : (sharedGenres.length > 0 ? "partial" : "no");
  return {
    year: { val: guess.year, state: yearDir },
    studio: { val: guess.studio, state: guess.studio === target.studio ? "ok" : "no" },
    genre: { val: guess.genres[0], state: genreState },
    source: { val: guess.source, state: guess.source === target.source ? "ok" : "no" },
    episodes: { val: guess.episodes, state: epDir },
    status: { val: guess.status, state: guess.status === target.status ? "ok" : "no" },
    exact: guess.id === target.id,
  };
}

export function mountAnidle(container, { toast }) {
  let target = SHOWS_DATA[Math.floor(Math.random() * SHOWS_DATA.length)];
  let guesses = [];
  let done = false;
  let query = "";

  function reset() {
    target = SHOWS_DATA[Math.floor(Math.random() * SHOWS_DATA.length)];
    guesses = [];
    done = false;
    query = "";
    render();
  }

  function submit(show) {
    if (done || guesses.some((g) => g.show.id === show.id)) return;
    const cmp = compareGuess(show, target);
    guesses.push({ show, cmp });
    query = "";
    if (cmp.exact) { done = true; toast(`Got it in ${guesses.length}!`); }
    else if (guesses.length >= MAX_GUESSES) { done = true; toast(`Answer: ${target.name}`); }
    render();
  }

  function copyShare() {
    const emojiFor = (st) => st === "ok" ? "🟩" : (st === "partial" ? "🟨" : (st === "up" ? "⬆️" : (st === "down" ? "⬇️" : "⬛")));
    const lines = [
      `Anidle ${guesses.some((g) => g.cmp.exact) ? guesses.length : "X"}/${MAX_GUESSES}`,
      ...guesses.map((g) => [g.cmp.year, g.cmp.studio, g.cmp.genre, g.cmp.source, g.cmp.episodes, g.cmp.status].map((c) => emojiFor(c.state)).join("")),
    ];
    navigator.clipboard?.writeText(lines.join("\n"))
      .then(() => toast("Copied result!"))
      .catch(() => toast("Copy failed"));
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Guesses: <strong>${guesses.length} / ${MAX_GUESSES}</strong></span><span>6 Clues</span>`;
    wrap.appendChild(bar);

    if (!done) {
      const input = document.createElement("input");
      input.type = "search";
      input.className = "field";
      input.placeholder = "Type an anime name…";
      input.value = query;
      input.addEventListener("input", () => { query = input.value; renderList(); });
      wrap.appendChild(input);

      const listEl = document.createElement("div");
      listEl.className = "anidle-list";
      const renderList = () => {
        const q = query.trim().toLowerCase();
        const used = new Set(guesses.map((g) => g.show.id));
        const matches = SHOWS_DATA.filter((s) => !used.has(s.id) && (!q || s.name.toLowerCase().includes(q))).slice(0, 6);
        listEl.innerHTML = "";
        if (!q) return;
        for (const m of matches) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "anidle-option";
          b.textContent = `${m.name} (${m.year})`;
          b.onclick = () => submit(m);
          listEl.appendChild(b);
        }
      };
      wrap.appendChild(listEl);
    } else {
      const res = document.createElement("div");
      res.className = `reveal-card ${guesses.some((g) => g.cmp.exact) ? "is-correct" : "is-wrong"}`;
      res.innerHTML = `
        <p class="reveal-headline">${guesses.some((g) => g.cmp.exact) ? "SOLVED" : "OUT OF TRIES"}</p>
        <p class="reveal-title"></p>
        <p class="reveal-meta">${target.year} · ${target.studio} · ${target.source} · ${target.episodes} ep</p>
      `;
      res.querySelector(".reveal-title").textContent = target.name;
      wrap.appendChild(res);

      const row = document.createElement("div");
      row.className = "btn-row";
      const cp = document.createElement("button");
      cp.type = "button"; cp.className = "action-btn secondary"; cp.textContent = "Copy Grid"; cp.onclick = copyShare;
      const ng = document.createElement("button");
      ng.type = "button"; ng.className = "action-btn primary"; ng.textContent = "New Show →"; ng.onclick = reset;
      row.append(cp, ng);
      wrap.appendChild(row);
    }

    if (guesses.length) {
      const grid = document.createElement("div");
      grid.className = "anidle-grid";
      for (const g of guesses.slice().reverse()) {
        const card = document.createElement("div");
        card.className = "anidle-row";
        const name = document.createElement("div");
        name.className = "anidle-name";
        name.textContent = g.show.name;
        const cells = document.createElement("div");
        cells.className = "anidle-cells";
        const items = [
          ["YR", g.cmp.year.val, g.cmp.year.state],
          ["ST", g.cmp.studio.val.split(" ")[0], g.cmp.studio.state],
          ["GN", g.cmp.genre.val, g.cmp.genre.state],
          ["SC", g.cmp.source.val.split(" ")[0], g.cmp.source.state],
          ["EP", g.cmp.episodes.val, g.cmp.episodes.state],
          ["ST", g.cmp.status.val.slice(0, 3), g.cmp.status.state],
        ];
        for (const [k, v, st] of items) {
          const cell = document.createElement("span");
          const arrow = st === "up" ? " ↑" : (st === "down" ? " ↓" : "");
          cell.className = `anidle-cell is-${st}`;
          cell.textContent = `${k}: ${v}${arrow}`;
          cells.appendChild(cell);
        }
        card.append(name, cells);
        grid.appendChild(card);
      }
      wrap.appendChild(grid);
    }

    container.appendChild(wrap);
  }

  render();
  return {};
}
