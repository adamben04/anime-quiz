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
    genre: { val: guess.genres.join(" / "), state: genreState },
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
      ...guesses.map((g) => [g.cmp.year, g.cmp.genre, g.cmp.source, g.cmp.episodes, g.cmp.status].map((c) => emojiFor(c.state)).join("")),
    ];
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(lines.join("\n"))
        .then(() => toast("Copied result!"))
        .catch(() => toast("Copy failed"));
    } else {
      toast("Copy failed");
    }
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>Guess: <strong>${guesses.length} / ${MAX_GUESSES}</strong></span><span>🟩 Match · 🟨 Shares a genre · ▲▼ Answer higher/lower</span>`;
    wrap.appendChild(bar);

    if (!done) {
      const input = document.createElement("input");
      input.type = "search";
      input.className = "field";
      input.placeholder = "Type an anime name to guess…";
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
        <p class="reveal-headline">${guesses.some((g) => g.cmp.exact) ? "SOLVED!" : "OUT OF TRIES"}</p>
        <p class="reveal-title"></p>
        <p class="reveal-meta">${target.year} · ${target.genre} · ${target.source} · ${target.episodes} eps · ${target.status}</p>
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
      const table = document.createElement("div");
      table.className = "anidle-table";

      // Clear labeled header row (zero cryptic abbreviations!)
      const head = document.createElement("div");
      head.className = "anidle-head";
      for (const h of ["Show", "Year", "Genre", "Source", "Episodes", "Status"]) {
        const s = document.createElement("span");
        s.textContent = h;
        if (h === "Status") s.title = "Airing = a season is airing right now · Finished = not airing right now";
        head.appendChild(s);
      }
      table.appendChild(head);

      for (const g of guesses.slice().reverse()) {
        const row = document.createElement("div");
        row.className = "anidle-trow";

        const titleCell = document.createElement("div");
        titleCell.className = `anidle-tcell is-title${g.cmp.exact ? " is-ok" : ""}`;
        titleCell.textContent = g.show.name;
        row.appendChild(titleCell);

        const cols = [
          [String(g.cmp.year.val), g.cmp.year.state],
          [g.cmp.genre.val, g.cmp.genre.state],
          [g.cmp.source.val, g.cmp.source.state],
          [String(g.cmp.episodes.val), g.cmp.episodes.state],
          [g.cmp.status.val, g.cmp.status.state],
        ];
        for (const [val, st] of cols) {
          const cell = document.createElement("div");
          const arrow = st === "up" ? " ▲" : (st === "down" ? " ▼" : "");
          cell.className = `anidle-tcell is-${st}`;
          cell.textContent = `${val}${arrow}`;
          row.appendChild(cell);
        }
        table.appendChild(row);
      }
      wrap.appendChild(table);
    }

    container.appendChild(wrap);
  }

  render();
  return {};
}
