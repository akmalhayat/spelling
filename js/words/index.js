// Tier metadata + word-bank helpers.
//
// The actual words live in the tier-*.js files, which each register themselves
// into WORD_TIERS. Every one of them is loaded before this file, but they all
// create the registry defensively so load order can never matter.
//
// Adding a ninth tier later = drop in one more tier-*.js and add one row to
// TIERS below. Nothing else in the app needs to know.
(function (root) {
  root.WORD_TIERS = root.WORD_TIERS || {};

  // basePoints  - points for a correct word at this tier
  // flashMs     - how long the word is shown in Flash & Recall
  // blankRatio  - fraction of letters hidden in Missing Letters
  // parSeconds  - "expected" answer time; beating it earns the speed bonus
  const TIERS = [
    { key: "starters",    num: 1, cambridge: "Pre A1 Starters",     name: "Bee Cadet",    emoji: "🐣", ageHint: "Ages 6–8",   group: "Primary",                       basePoints: 10, flashMs: 4000, blankRatio: 0.25, parSeconds: 20 },
    { key: "movers",      num: 2, cambridge: "A1 Movers",           name: "Bee Scout",    emoji: "🐝", ageHint: "Ages 8–10",  group: "Primary",                       basePoints: 14, flashMs: 3400, blankRatio: 0.30, parSeconds: 20 },
    { key: "flyers",      num: 3, cambridge: "A2 Flyers",           name: "Bee Explorer", emoji: "🦋", ageHint: "Ages 9–11",  group: "Primary",                       basePoints: 18, flashMs: 2900, blankRatio: 0.33, parSeconds: 18 },
    { key: "key",         num: 4, cambridge: "A2 Key (KET)",        name: "Bee Ranger",   emoji: "🚀", ageHint: "Ages 11–13", group: "Upper Primary & Lower Secondary", basePoints: 22, flashMs: 2500, blankRatio: 0.36, parSeconds: 18 },
    { key: "preliminary", num: 5, cambridge: "B1 Preliminary (PET)", name: "Bee Captain",  emoji: "⚡", ageHint: "Ages 12–14", group: "Upper Primary & Lower Secondary", basePoints: 27, flashMs: 2200, blankRatio: 0.40, parSeconds: 16 },
    { key: "first",       num: 6, cambridge: "B2 First (FCE)",      name: "Bee Champion", emoji: "🏆", ageHint: "Ages 14–16", group: "Secondary",                     basePoints: 32, flashMs: 1900, blankRatio: 0.44, parSeconds: 16 },
    { key: "advanced",    num: 7, cambridge: "C1 Advanced (CAE)",   name: "Bee Master",   emoji: "🧠", ageHint: "Ages 16–18", group: "Secondary",                     basePoints: 38, flashMs: 1600, blankRatio: 0.48, parSeconds: 15 },
    { key: "proficiency", num: 8, cambridge: "C2 Proficiency (CPE)", name: "Bee Legend",   emoji: "👑", ageHint: "Ages 18+",   group: "Legend",                        basePoints: 45, flashMs: 1200, blankRatio: 0.52, parSeconds: 15 },
  ];

  const TIER_GROUPS = ["Primary", "Upper Primary & Lower Secondary", "Secondary", "Legend"];

  // Special word sources that aren't Cambridge tiers. They borrow a real tier's
  // pacing numbers (see effectiveTier) so the game engine treats them uniformly.
  const CUSTOM_TIER = { key: "custom", num: 0, name: "My Words", emoji: "📝", ageHint: "Your own list", group: "Yours", basePoints: 22, flashMs: 2600, blankRatio: 0.36, parSeconds: 20 };
  const TRICKY_TIER = { key: "tricky", num: 0, name: "Tricky Words", emoji: "🎯", ageHint: "Words you got wrong", group: "Yours", basePoints: 25, flashMs: 2600, blankRatio: 0.36, parSeconds: 20 };

  const SCHOOL_YEARS = [
    { label: "Primary 1", tier: "starters" },
    { label: "Primary 2", tier: "starters" },
    { label: "Primary 3", tier: "movers" },
    { label: "Primary 4", tier: "movers" },
    { label: "Primary 5", tier: "flyers" },
    { label: "Primary 6", tier: "key" },
    { label: "Form 1", tier: "key" },
    { label: "Form 2", tier: "key" },
    { label: "Form 3", tier: "preliminary" },
    { label: "Form 4", tier: "first" },
    { label: "Form 5", tier: "first" },
    { label: "College / Uni", tier: "advanced" },
    { label: "Grown-up", tier: "proficiency" },
  ];

  function tierByKey(key) {
    if (key === "custom") return CUSTOM_TIER;
    if (key === "tricky") return TRICKY_TIER;
    return TIERS.find((t) => t.key === key) || TIERS[3];
  }

  function tierWords(key) {
    return root.WORD_TIERS[key] || [];
  }

  function allWords() {
    return TIERS.reduce((acc, t) => acc.concat(tierWords(t.key)), []);
  }

  function tierIndex(key) {
    return TIERS.findIndex((t) => t.key === key);
  }

  function nextTier(key) {
    const i = tierIndex(key);
    return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1] : null;
  }

  function prevTier(key) {
    const i = tierIndex(key);
    return i > 0 ? TIERS[i - 1] : null;
  }

  // --- Seeded randomness ----------------------------------------------------
  // Versus mode and the Daily Challenge both need "random, but identical for
  // everyone" word sets, so all shuffling goes through a seeded generator
  // rather than Math.random.

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fisher-Yates against a supplied rng; returns a new array.
  function shuffled(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Pick `count` distinct words. `seed` makes the pick reproducible; omit it
  // for an ordinary random round. If the pool is smaller than count (a short
  // custom list), the pool is cycled rather than returning too few words.
  function pickWords(pool, count, seed) {
    if (!pool.length) return [];
    const rng = mulberry32(seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed);
    let picked = shuffled(pool, rng);
    while (picked.length < count) picked = picked.concat(shuffled(pool, rng));
    return picked.slice(0, count);
  }

  root.Words = {
    TIERS: TIERS,
    TIER_GROUPS: TIER_GROUPS,
    SCHOOL_YEARS: SCHOOL_YEARS,
    CUSTOM_TIER: CUSTOM_TIER,
    TRICKY_TIER: TRICKY_TIER,
    tierByKey: tierByKey,
    tierWords: tierWords,
    allWords: allWords,
    tierIndex: tierIndex,
    nextTier: nextTier,
    prevTier: prevTier,
    hashSeed: hashSeed,
    mulberry32: mulberry32,
    shuffled: shuffled,
    pickWords: pickWords,
  };
})(typeof window !== "undefined" ? window : globalThis);
