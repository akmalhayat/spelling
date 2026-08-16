// Badge definitions. Each badge is checked after every round by
// Storage.checkBadges(player, roundSummary) — `test` gets the player object
// (already updated with this round's stats) and the summary of the round
// that just finished, and returns true if the badge should unlock.
(function (root) {
  const BADGES = [
    { id: "first-round", name: "First Flight", emoji: "🐣", desc: "Finish your very first round",
      test: (p) => p.stats.roundsPlayed >= 1 },
    { id: "first-perfect", name: "Perfect Ten", emoji: "💯", desc: "Get every word right in a round",
      test: (p, r) => r.wrong === 0 && r.total >= 10 },
    { id: "hint-free", name: "No Help Needed", emoji: "🙅", desc: "A full round with zero hints used",
      test: (p, r) => r.hintsUsed === 0 && r.wrong === 0 && r.total >= 10 },
    { id: "combo-3", name: "On Fire", emoji: "🔥", desc: "Reach a x3 combo streak",
      test: (p, r) => r.bestCombo >= 3 },
    { id: "words-100", name: "Century", emoji: "📚", desc: "Spell 100 words correctly, all up",
      test: (p) => p.stats.wordsCorrect >= 100 },
    { id: "words-500", name: "Bookworm", emoji: "🐛", desc: "Spell 500 words correctly, all up",
      test: (p) => p.stats.wordsCorrect >= 500 },
    { id: "words-1500", name: "Word Hoarder", emoji: "🗝️", desc: "Spell 1500 words correctly, all up",
      test: (p) => p.stats.wordsCorrect >= 1500 },
    { id: "streak-3", name: "Three in a Row", emoji: "📅", desc: "Play three days running",
      test: (p) => p.streak.count >= 3 },
    { id: "streak-7", name: "Full Week", emoji: "🗓️", desc: "Play seven days running",
      test: (p) => p.streak.count >= 7 },
    { id: "streak-30", name: "Unstoppable", emoji: "🏅", desc: "Play thirty days running",
      test: (p) => p.streak.count >= 30 },
    { id: "tier-cleared", name: "Level Cleared", emoji: "🎓", desc: "Get promoted to a harder tier",
      test: (p, r) => !!r.promoted },
    { id: "all-modes", name: "All-Rounder", emoji: "🎮", desc: "Play all four game modes at least once",
      test: (p) => Object.keys(p.stats.modesPlayed || {}).length >= 4 },
    { id: "beat-sibling", name: "Top Dog", emoji: "🐾", desc: "Beat someone else's best score in a Versus match",
      test: (p, r) => !!r.beatSibling },
    { id: "daily-7", name: "Daily Devotee", emoji: "☀️", desc: "Complete seven Daily Challenges",
      test: (p) => (p.stats.dailyChallengesDone || 0) >= 7 },
    { id: "legend-tier", name: "Bee Legend", emoji: "👑", desc: "Reach the top tier, Bee Legend",
      test: (p) => p.tier === "proficiency" },
  ];

  function byId(id) {
    return BADGES.find((b) => b.id === id);
  }

  root.Badges = { BADGES: BADGES, byId: byId };
})(typeof window !== "undefined" ? window : globalThis);
