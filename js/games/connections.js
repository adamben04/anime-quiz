import { CONNECTIONS_BOARDS } from "../data/connections.js";

const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

export function mountConnections(container, { toast }) {
  let boardIdx = 0;
  let solved = [];
  let selected = new Set();
  let mistakes = 0;
  let tiles = [];

  function loadBoard(idx) {
    boardIdx = idx % CONNECTIONS_BOARDS.length;
    const b = CONNECTIONS_BOARDS[boardIdx];
    solved = [];
    selected = new Set();
    mistakes = 0;
    tiles = shuffle(b.groups.flatMap((g) => g.items.map((item) => ({ item, group: g.label, color: g.color }))));
    render();
  }

  function submit() {
    if (selected.size !== 4) return;
    const chosen = tiles.filter((t) => selected.has(t.item));
    const groups = new Set(chosen.map((c) => c.group));
    if (groups.size === 1) {
      const g = CONNECTIONS_BOARDS[boardIdx].groups.find((x) => x.label === chosen[0].group);
      solved.push(g);
      tiles = tiles.filter((t) => t.group !== g.label);
      selected.clear();
      toast(`Found: ${g.label}`);
    } else {
      mistakes += 1;
      const maxOverlap = Math.max(...CONNECTIONS_BOARDS[boardIdx].groups.map((g) =>
        chosen.filter((c) => c.group === g.label).length
      ));
      toast(maxOverlap === 3 ? "One away!" : "Not quite — try again");
      if (mistakes >= 4) {
        const remaining = CONNECTIONS_BOARDS[boardIdx].groups.filter((g) => !solved.some((s) => s.label === g.label));
        solved.push(...remaining);
        tiles = [];
        selected.clear();
      }
    }
    render();
  }

  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    const bar = document.createElement("div");
    bar.className = "g-stat-bar";
    bar.innerHTML = `<span>${CONNECTIONS_BOARDS[boardIdx].name}</span><span>Mistakes: <strong>${mistakes} / 4</strong></span>`;
    wrap.appendChild(bar);

    for (const g of solved) {
      const banner = document.createElement("div");
      banner.className = `conn-solved is-${g.color}`;
      banner.innerHTML = `<strong>${g.label}</strong><span>${g.items.join(" · ")}</span>`;
      wrap.appendChild(banner);
    }

    if (tiles.length) {
      const grid = document.createElement("div");
      grid.className = "conn-grid";
      for (const t of tiles) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `conn-tile${selected.has(t.item) ? " is-selected" : ""}`;
        b.setAttribute("aria-pressed", String(selected.has(t.item)));
        b.textContent = t.item;
        b.onclick = () => {
          if (selected.has(t.item)) selected.delete(t.item);
          else if (selected.size < 4) selected.add(t.item);
          else toast("Max 4 selected — tap one to deselect");
          render();
        };
        grid.appendChild(b);
      }
      wrap.appendChild(grid);

      const row = document.createElement("div");
      row.className = "btn-row";
      const shuf = document.createElement("button");
      shuf.type = "button"; shuf.className = "action-btn secondary"; shuf.textContent = "Shuffle";
      shuf.onclick = () => { tiles = shuffle(tiles); render(); };
      const sub = document.createElement("button");
      sub.type = "button"; sub.className = "action-btn primary"; sub.textContent = `Submit (${selected.size}/4)`;
      sub.disabled = selected.size !== 4;
      sub.onclick = submit;
      row.append(shuf, sub);
      wrap.appendChild(row);
    } else {
      const next = document.createElement("button");
      next.type = "button"; next.className = "action-btn primary"; next.textContent = "Next Board →";
      next.onclick = () => loadBoard(boardIdx + 1);
      wrap.appendChild(next);
    }

    container.appendChild(wrap);
  }

  loadBoard(0);
  return {};
}
