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
    return { mode: "mcv", tier, left, right, prompt: pick(MC_VILLAIN_SCENARIOS), twist: pick(COMBAT_MODIFIERS) };
  }
  const tier = tierFilter !== "all" ? tierFilter : pick(["god", "top", "hype", "iq"]);
  const pool = FIGHTERS.filter((f) => f.tier === tier);
  const left = pick(pool);
  const others = pool.filter((f) => f.name !== left.name);
  const right = pick(others);
  const prompt = tier === "iq" ? pick(IQ_PROMPTS) : pick(COMBAT_MODIFIERS);
  return { mode: "scale", tier, left, right, prompt, twist: "" };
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
    if (cur.twist) {
      const tw = document.createElement("div");
      tw.className = "g-twist";
      tw.textContent = `Twist: ${cur.twist}`;
      promptBox.appendChild(tw);
    }
    wrap.appendChild(promptBox);

    const totalVotes = votes.left + votes.right;
    const leftPct = totalVotes ? Math.round((votes.left / totalVotes) * 100) : 50;

    const card = (side, f) => {
      const leading = Boolean(totalVotes && votes[side] > votes[side === "left" ? "right" : "left"]);
      const b = document.createElement("button");
      b.type = "button";
      b.className = `fighter-card${leading ? " is-leading" : ""}`;
      b.setAttribute("aria-pressed", String(leading));

      const portrait = document.createElement("span");
      portrait.className = "fighter-portrait";
      const initials = f.name.split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();
      if (f.img) {
        const img = document.createElement("img");
        img.src = f.img;
        img.alt = f.name;
        img.loading = "eager";
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => {
          img.remove();
          portrait.classList.add("is-fallback");
          portrait.textContent = initials;
        };
        portrait.appendChild(img);
      } else {
        portrait.classList.add("is-fallback");
        portrait.textContent = initials;
      }

      const info = document.createElement("span");
      info.className = "fighter-info";

      const roleEl = document.createElement("span");
      roleEl.className = "fighter-role";
      roleEl.textContent = f.role.toUpperCase();

      const nameEl = document.createElement("span");
      nameEl.className = "fighter-name";
      nameEl.textContent = f.name;

      const metaEl = document.createElement("span");
      metaEl.className = "fighter-meta";
      metaEl.textContent = `${f.anime} · ${f.form}`;

      const votesEl = document.createElement("span");
      votesEl.className = "fighter-votes";
      votesEl.textContent = votes[side]
        ? `${votes[side]} pick${votes[side] === 1 ? "" : "s"} (${side === "left" ? leftPct : 100 - leftPct}% of group)`
        : "Tap to vote";

      info.append(roleEl, nameEl, metaEl, votesEl);
      b.append(portrait, info);
      b.onclick = () => {
        votes[side] += 1;
        toast(`${f.name} +1`);
        render();
      };
      return b;
    };

    wrap.appendChild(card("left", cur.left));

    if (totalVotes > 0) {
      const bar = document.createElement("div");
      bar.className = "ps-vote-bar";
      bar.innerHTML = `<div class="ps-vote-fill" style="width:${leftPct}%"></div>`;
      wrap.appendChild(bar);
    } else {
      const vs = document.createElement("div");
      vs.className = "vs-divider";
      vs.innerHTML = '<span class="vs-line"></span><span class="vs-pill">VS</span><span class="vs-line"></span>';
      wrap.appendChild(vs);
    }

    wrap.appendChild(card("right", cur.right));

    // Quick talking-point checklist
    const topics = document.createElement("div");
    topics.className = "ps-topics";
    for (const tp of (cur.tier === "iq" ? ["IQ", "Planning", "Resources", "Bluffing"] : ["Strength", "Speed", "Hax", "Battle IQ"])) {
      const chip = document.createElement("span");
      chip.className = "ps-topic";
      chip.textContent = tp;
      topics.appendChild(chip);
    }
    wrap.appendChild(topics);

    const actions = document.createElement("div");
    actions.className = "btn-row";
    const rollMod = document.createElement("button");
    rollMod.type = "button";
    rollMod.className = "action-btn secondary";
    rollMod.textContent = mode === "mcv" ? "New Scenario" : "New Twist";
    rollMod.onclick = () => {
      if (cur.mode === "mcv") { cur.prompt = pick(MC_VILLAIN_SCENARIOS); cur.twist = pick(COMBAT_MODIFIERS); }
      else cur.prompt = cur.tier === "iq" ? pick(IQ_PROMPTS) : pick(COMBAT_MODIFIERS);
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
