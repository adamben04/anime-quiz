// Shared PEAK ranking & unified pool selector so Bracket, Quiz, Rank, and Aux
// never disagree on filters, ordering, or playability.

export const PEAK_TITANS = new Set([
  "idol", "bling bang bang born", "kick back", "kaikai kitan", "specialz", "otonoke",
  "gurenge", "unravel", "blue bird", "silhouette", "shinzou wo sasageyo", "guren no yumiya",
  "the rumbling", "a cruel angel s thesis", "again", "departure", "colors", "the world",
  "tank", "crossing field", "hikaru nara", "bloody stream", "sono chi no sadame",
  "hacking to the gate", "sorairo days", "99", "99 9", "the hero", "inferno", "peace sign",
  "the day", "black catcher", "black rover", "haruka mirai", "mixed nuts", "comedy",
  "yusha", "haru", "suzume", "zenzenzense", "sparkle", "nandemonaiya", "uchiage hanabi",
  "akuma no ko", "red swan", "ao no sumika", "lost in paradise", "kaibutsu", "shukufuku",
  "hana ni natte", "cry baby", "we are", "over the top", "bink s sake", "renai circulation",
  "fukashigi no karte", "daddy daddy do", "love dramatic", "database", "fly high",
  "imagination", "hikari are", "let me hear", "flyers", "goya no machiawase",
  "kyouran hey kids", "resonance", "papermoon", "abnormalize", "namae no nai kaibutsu",
  "my soul your beats", "connect", "only my railgun", "secret base", "aoi shiori",
  "shiki no uta", "battlecry", "mukanjyo", "paradox", "river", "sakura mitsutsuki",
  "samurai heart", "re re", "melissa", "period", "hologram", "rain", "shunkan sentimental",
  "alones", "asterisk", "after dark", "ranbu no melody", "haruka kanata", "sign",
  "zankyosanka", "homura", "level", "abyss", "on the way", "fatal", "mephisto",
  "kizuna no kiseki", "mugen", "you say run", "kawaki wo ameku", "il vento d oro",
  "roundabout", "last train home", "voracity", "redo", "styx helix", "clattanoia",
  "wind", "kimi no shiranai monogatari", "platinum disco", "you see big girl",
  "youseebiggirl t t", "ashes on the fire", "duvet", "i really want to stay at your house",
  "sora ni utaeba", "odd future", "polaris", "sadness and sorrow", "next to you",
]);

export function peakScore(song) {
  const normTitle = String(song?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const isTitan = PEAK_TITANS.has(normTitle) ? 1000000 : 0;
  return isTitan + (song?.rank || 0);
}

// Stable cache key for audio preview URLs (strips expiring hdnea= query params).
export function audioCacheKey(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return String(url || "");
  }
}

export function poolFor({ songs = [], era = "all", peakOnly = false, isPlayable = null, cap = 0 } = {}) {
  let list = songs.filter((s) => {
    if (isPlayable && !isPlayable(s)) return false;
    if (era && era !== "all" && s.era !== era) return false;
    return true;
  });
  if (peakOnly) {
    list = list.slice().sort((a, b) => peakScore(b) - peakScore(a));
  }
  if (cap > 0 && list.length > cap) {
    list = list.slice(0, cap);
  }
  return list;
}
