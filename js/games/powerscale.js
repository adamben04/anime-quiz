import { FIGHTERS, COMBAT_MODIFIERS, IQ_PROMPTS, MC_VILLAIN_SCENARIOS } from "../data/fighters.js";

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function pickPowerscaleMatch(mode = "scale", tierFilter = "all") {
  if (mode === "mcv") {
    const tiers = ["top", "hype", "god"];
    const tier = tierFilter !== "all" ? tierFilter : pick(tiers);
    const mcs = FIGHTERS.filter((f) => f.role === "mc" && f.tier === tier);
    const villains = FIGHTERS.filter((f) => f.role === "villain" && f.tier === tier);
    if (!mcs.length || !villains.length) return pickPowerscaleMatch("scale", "all");
    const left = pick(mcs);
    let right = pick(villains);
    if (right.anime === left.anime && villains.length > 1) {
      right = pick(villains.filter((v) => v.anime !== left.anime));
    }
    return { mode: "mcv", tier, left, right, prompt: pick(MC_VILLAIN_SCENARIOS) };
  }
  const tier = tierFilter !== "all" ? tierFilter : pick(["god", "top", "hype", "iq"]);
  const pool = FIGHTERS.filter((f) => f.tier === tier);
  const left = pick(pool);
  const others = pool.filter((f) => f.name !== left.name);
  const right = pick(others);
  const prompt = tier === "iq" ? pick(IQ_PROMPTS) : pick(COMBAT_MODIFIERS);
  return { mode: "scale", tier, left, right, prompt };
}

export function mountPowerscale(container, { mode = "scale", toast }) {
  let tier = "all";
  let cur = pickPowerscaleMatch(mode, tier);
  let votes = { left: 0, right: 0 };

  const tierLabels = { all: "Any", god: "God", top: "Top", hype: "Hype", iq: "IQ" };
  function render() {
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "game-panel";

    if (mode === "scale") {
      const strip = document.createElement("div");
      strip.className = "seg-row";
      for (const t of ["all", "god", "top", "hype", "iq"]) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "seg-btn";
        b.textContent = tierLabels[t];
        b.setAttribute("aria-pressed", String(tier === t));
        b.onclick = () => { tier = t; cur = pickPowerscaleMatch(mode, tier); votes = { left: 0, right: 0 }; render(); };
        strip.appendChild(b);
      }
      wrap.appendChild(strip);
    }

    const promptBox = document.createElement("div");
    promptBox.className = "g-prompt";
    const kicker = document.createElement("div");
    kicker.className = "g-kicker";
    kicker.textContent = mode === "mcv" ? `MC vs VILLAIN · ${cur.tier.toUpperCase()} TIER` : `${cur.tier.toUpperCase()} TIER DEBATE`;
    const pText = document.createElement("div");
    pText.className = "g-prompt-text";
    pText.textContent = cur.prompt;
    promptBox.append(kicker, pText);
    wrap.appendChild(promptBox);

    const card = (side, f) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fighter-card";
      b.innerHTML = `
        <span class="fighter-role">${f.role.toUpperCase()}</span>
        <span class="fighter-name"></span>
        <span class="fighter-meta"></span>
        <span class="fighter-votes">${votes[side] ? `${votes[side]} vote${votes[side] === 1 ? "" : "s"}` : "Tap to vote"}</span>
      `;
      b.querySelector(".fighter-name").textContent = f.name;
      b.querySelector(".fighter-meta").textContent = `${f.anime} · ${f.form}`;
      b.onclick = () => {
        votes[side] += 1;
        toast(`${f.name} +1`);
        render();
      };
      return b;
    };

    wrap.appendChild(card("left", cur.left));
    const vs = document.createElement("div");
    vs.className = "vs-divider";
    vs.innerHTML = '<span class="vs-line"></span><span class="vs-pill">VS</span><span class="vs-line"></span>';
    wrap.appendChild(vs);
    wrap.appendChild(card("right", cur.right));

    const actions = document.createElement("div");
    actions.className = "btn-row";
    const rollMod = document.createElement("button");
    rollMod.type = "button";
    rollMod.className = "action-btn secondary";
    rollMod.textContent = mode === "mcv" ? "New Scenario" : "New Rule";
    rollMod.onclick = () => {
      cur.prompt = cur.mode === "mcv" ? pick(MC_VILLAIN_SCENARIOS) : (cur.tier === "iq" ? pick(IQ_PROMPTS) : pick(COMBAT_MODIFIERS));
      render();
    };
    const next = document.createElement("button");
    next.type = "button";
    next.className = "action-btn primary";
    next.textContent = "Next Match →";
    next.onclick = () => { cur = pickPowerscaleMatch(mode, tier); votes = { left: 0, right: 0 }; render(); };
    actions.append(rollMod, next);
    wrap.appendChild(actions);

    container.appendChild(wrap);
  }

  render();
  return {};
}
