// Curated, tier-matched anime characters for Power Scaling & MC vs Villain debates.
// Tiers: "god" (universal/reality), "top" (planetary/endgame shonen),
//        "hype" (city/street-high), "iq" (tactical/mind games).

export const FIGHTERS = [
  // GOD TIER (universal / reality warpers)
  { name: "Goku", anime: "Dragon Ball Super", tier: "god", role: "mc", form: "Ultra Instinct" },
  { name: "Vegeta", anime: "Dragon Ball Super", tier: "god", role: "rival", form: "Ultra Ego" },
  { name: "Beerus", anime: "Dragon Ball Super", tier: "god", role: "villain", form: "Full Power" },
  { name: "Jiren", anime: "Dragon Ball Super", tier: "god", role: "villain", form: "Full Power" },
  { name: "Broly", anime: "Dragon Ball Super", tier: "god", role: "rival", form: "Legendary SSJ" },
  { name: "Rimuru Tempest", anime: "Slime", tier: "god", role: "mc", form: "Demon Lord" },
  { name: "Saitama", anime: "One Punch Man", tier: "god", role: "mc", form: "Serious Series" },
  { name: "Yhwach", anime: "Bleach", tier: "god", role: "villain", form: "The Almighty" },
  { name: "Anos Voldigoad", anime: "Misfit of Demon King", tier: "god", role: "mc", form: "Unsealed" },

  // TOP SHONEN TIER (planetary / island / endgame)
  { name: "Naruto Uzumaki", anime: "Naruto", tier: "top", role: "mc", form: "Baryon Mode" },
  { name: "Sasuke Uchiha", anime: "Naruto", tier: "top", role: "rival", form: "Rinnegan" },
  { name: "Madara Uchiha", anime: "Naruto", tier: "top", role: "villain", form: "Ten-Tails" },
  { name: "Luffy", anime: "One Piece", tier: "top", role: "mc", form: "Gear 5" },
  { name: "Kaido", anime: "One Piece", tier: "top", role: "villain", form: "Hybrid Form" },
  { name: "Shanks", anime: "One Piece", tier: "top", role: "rival", form: "Prime" },
  { name: "Ichigo Kurosaki", anime: "Bleach", tier: "top", role: "mc", form: "True Bankai" },
  { name: "Sosuke Aizen", anime: "Bleach", tier: "top", role: "villain", form: "TYBW" },
  { name: "Gojo Satoru", anime: "Jujutsu Kaisen", tier: "top", role: "rival", form: "Infinity + UV" },
  { name: "Ryomen Sukuna", anime: "Jujutsu Kaisen", tier: "top", role: "villain", form: "Heian Era" },
  { name: "Sung Jinwoo", anime: "Solo Leveling", tier: "top", role: "mc", form: "Shadow Monarch" },
  { name: "Asta", anime: "Black Clover", tier: "top", role: "mc", form: "Devil Union" },
  { name: "Mob", anime: "Mob Psycho 100", tier: "top", role: "mc", form: "???%" },
  { name: "Boros", anime: "One Punch Man", tier: "top", role: "villain", form: "Meteoric Burst" },
  { name: "Jotaro Kujo", anime: "JoJo", tier: "top", role: "mc", form: "Star Platinum: TW" },
  { name: "DIO", anime: "JoJo", tier: "top", role: "villain", form: "The World" },

  // HYPE TIER (city / tactical action — peak choreography debates)
  { name: "Izuku Midoriya", anime: "My Hero Academia", tier: "hype", role: "mc", form: "Full Cowl 100%" },
  { name: "Shigaraki", anime: "My Hero Academia", tier: "hype", role: "villain", form: "Awakened" },
  { name: "Bakugo", anime: "My Hero Academia", tier: "hype", role: "rival", form: "Cluster" },
  { name: "Yuji Itadori", anime: "Jujutsu Kaisen", tier: "hype", role: "mc", form: "Shinjuku" },
  { name: "Yuta Okkotsu", anime: "Jujutsu Kaisen", tier: "hype", role: "rival", form: "Rika + Domain" },
  { name: "Toji Fushiguro", anime: "Jujutsu Kaisen", tier: "hype", role: "villain", form: "Full Arsenal" },
  { name: "Zoro", anime: "One Piece", tier: "hype", role: "rival", form: "King of Hell" },
  { name: "Sanji", anime: "One Piece", tier: "hype", role: "rival", form: "Ifrit Jambe" },
  { name: "Doflamingo", anime: "One Piece", tier: "hype", role: "villain", form: "Awakened" },
  { name: "Killua Zoldyck", anime: "Hunter x Hunter", tier: "hype", role: "rival", form: "Godspeed" },
  { name: "Gon Freecss", anime: "Hunter x Hunter", tier: "hype", role: "mc", form: "Chimera Ant" },
  { name: "Meruem", anime: "Hunter x Hunter", tier: "hype", role: "villain", form: "Post-Rose" },
  { name: "Hisoka", anime: "Hunter x Hunter", tier: "hype", role: "villain", form: "Post-Death" },
  { name: "Chrollo Lucilfer", anime: "Hunter x Hunter", tier: "hype", role: "villain", form: "Prep Time" },
  { name: "Levi Ackerman", anime: "Attack on Titan", tier: "hype", role: "rival", form: "Prime" },
  { name: "Tanjiro Kamado", anime: "Demon Slayer", tier: "hype", role: "mc", form: "Sun Breathing" },
  { name: "Muzan Kibutsuji", anime: "Demon Slayer", tier: "hype", role: "villain", form: "Final Form" },
  { name: "Akaza", anime: "Demon Slayer", tier: "hype", role: "villain", form: "Compass Needle" },
  { name: "Denji", anime: "Chainsaw Man", tier: "hype", role: "mc", form: "Hero of Hell" },
  { name: "Ken Kaneki", anime: "Tokyo Ghoul", tier: "hype", role: "mc", form: "Black Reaper" },
  { name: "Shinra Kusakabe", anime: "Fire Force", tier: "hype", role: "mc", form: "Adolla" },
  { name: "Thorfinn", anime: "Vinland Saga", tier: "hype", role: "mc", form: "Mercenary" },
  { name: "Edward Elric", anime: "FMAB", tier: "hype", role: "mc", form: "Peak" },
  { name: "Roy Mustang", anime: "FMAB", tier: "hype", role: "rival", form: "Dry Weather" },
  { name: "Esdeath", anime: "Akame ga Kill!", tier: "hype", role: "villain", form: "Time Freeze" },

  // IQ TIER (mind games / outsmarting — NEVER fistfights!)
  { name: "Light Yagami", anime: "Death Note", tier: "iq", role: "mc", form: "With Death Note" },
  { name: "L Lawliet", anime: "Death Note", tier: "iq", role: "rival", form: "Full Task Force" },
  { name: "Lelouch vi Britannia", anime: "Code Geass", tier: "iq", role: "mc", form: "Zero + Geass" },
  { name: "Ayanokoji Kiyotaka", anime: "Classroom of the Elite", tier: "iq", role: "mc", form: "White Room" },
  { name: "Shikamaru Nara", anime: "Naruto", tier: "iq", role: "rival", form: "Prep Time" },
  { name: "Kurapika", anime: "Hunter x Hunter", tier: "iq", role: "rival", form: "Chain Jail" },
  { name: "Sora", anime: "No Game No Life", tier: "iq", role: "mc", form: "No Cheating" },
  { name: "Maomao", anime: "Apothecary Diaries", tier: "iq", role: "mc", form: "Poison Mystery" },
];

export const COMBAT_MODIFIERS = [
  "Equal stats (pure skill & hax)",
  "No prep time, random encounter",
  "Both sides get 24h prep time",
  "Bloodlusted, to the KO",
  "Fight takes place in the Infinity Castle",
  "Heavy rain — lightning buffs active",
  "Winner must protect a bystander",
  "Standard gear only, no summons",
];

export const IQ_PROMPTS = [
  "Who wins a high-stakes game of cat-and-mouse in Tokyo?",
  "Who exposes the other's secret identity first?",
  "Who manipulates the entire student council to win?",
  "Who wins a 3-round psychological chess match?",
  "Who survives longer as a double agent inside the enemy base?",
];

export const MC_VILLAIN_SCENARIOS = [
  "Shibuya Incident (night, zero backup)",
  "Infinity Castle (Muzan's home turf)",
  "Chimera Ant Palace raid",
  "Marineford War (30 seconds to escape)",
  "Tournament Arena (no ring-outs)",
  "Hidden Leaf invasion (must save civilians)",
  "Aincrad Floor 100 boss room",
];
