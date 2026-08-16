// All persistence. One localStorage key holds every player's profile plus a
// short match history. Every write goes through save(), wrapped in try/catch,
// so a full-storage error never crashes a round in progress.
(function (root) {
  const KEY = "spellbee_v1";
  const RANKS = [
    { name: "Hatchling", minXp: 0 },
    { name: "Busy Bee", minXp: 150 },
    { name: "Word Scout", minXp: 400 },
    { name: "Spell Ranger", minXp: 800 },
    { name: "Word Captain", minXp: 1400 },
    { name: "Spelling Champion", minXp: 2200 },
    { name: "Word Master", minXp: 3200 },
    { name: "Bee Legend", minXp: 4500 },
  ];
  const AVATAR_EMOJI = ["🐝", "🦋", "🐣", "🦊", "🐼", "🐯", "🐸", "🦁", "🐨", "🐧", "🦄", "🐢", "🐙", "🦉", "🐬"];
  const AVATAR_COLOURS = ["#7c5cff", "#ff6b81", "#22c55e", "#f59e0b", "#06b6d4", "#ec4899", "#eab308", "#3b82f6"];

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function daysBetween(a, b) {
    return Math.round((new Date(b) - new Date(a)) / 86400000);
  }

  function uid() {
    return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function blankState() {
    return { version: 1, activePlayerId: null, players: [], matches: [] };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return blankState();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) return blankState();
      return parsed;
    } catch (e) {
      return blankState();
    }
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function newPlayer(name, emoji, colour, schoolYear, tier) {
    return {
      id: uid(),
      name: name,
      emoji: emoji || AVATAR_EMOJI[Math.floor(Math.random() * AVATAR_EMOJI.length)],
      colour: colour || AVATAR_COLOURS[Math.floor(Math.random() * AVATAR_COLOURS.length)],
      schoolYear: schoolYear || "",
      tier: tier || "key",
      placed: false,
      xp: 0,
      coins: 0,
      bestScores: {},
      recentAccuracy: [], // last few round accuracies at current tier, for auto-levelling
      streak: { count: 0, lastPlayedDate: null },
      stats: {
        wordsSeen: 0, wordsCorrect: 0, perfectRounds: 0, bestCombo: 0,
        roundsPlayed: 0, modesPlayed: {}, dailyChallengesDone: 0, lastDailyDate: null,
      },
      badges: [],
      wordHistory: {}, // word -> { seen, correct }
      customWords: [],
      settings: { pace: "normal", sound: true },
    };
  }

  function rankFor(xp) {
    let r = RANKS[0];
    for (const cand of RANKS) if (xp >= cand.minXp) r = cand;
    return r;
  }

  function nextRank(xp) {
    return RANKS.find((r) => r.minXp > xp) || null;
  }

  // --- Player CRUD -----------------------------------------------------------

  function getState() {
    return load();
  }

  function addPlayer(name, emoji, colour, schoolYear, tier) {
    const state = load();
    const p = newPlayer(name, emoji, colour, schoolYear, tier);
    state.players.push(p);
    state.activePlayerId = p.id;
    save(state);
    return p;
  }

  function removePlayer(id) {
    const state = load();
    state.players = state.players.filter((p) => p.id !== id);
    if (state.activePlayerId === id) state.activePlayerId = state.players[0] ? state.players[0].id : null;
    save(state);
    return state;
  }

  function setActivePlayer(id) {
    const state = load();
    state.activePlayerId = id;
    save(state);
    return state;
  }

  function getActivePlayer() {
    const state = load();
    return state.players.find((p) => p.id === state.activePlayerId) || null;
  }

  function updatePlayer(id, mutateFn) {
    const state = load();
    const p = state.players.find((x) => x.id === id);
    if (!p) return null;
    mutateFn(p);
    save(state);
    return p;
  }

  // --- Streak ------------------------------------------------------------

  function touchStreak(player) {
    const today = todayStr();
    if (player.streak.lastPlayedDate === today) return player.streak;
    if (player.streak.lastPlayedDate) {
      const gap = daysBetween(player.streak.lastPlayedDate, today);
      player.streak.count = gap === 1 ? player.streak.count + 1 : 1;
    } else {
      player.streak.count = 1;
    }
    player.streak.lastPlayedDate = today;
    return player.streak;
  }

  // --- Round recording -----------------------------------------------------
  // summary: { mode, tier, total, correct, wrong, hintsUsed, bestCombo, score,
  //            perfect, wordResults: [{word, correct, isVariant}] }
  // Returns { newlyUnlocked: [badge,...], promoted, demoted, rankUp }
  function recordRound(playerId, summary) {
    const state = load();
    const p = state.players.find((x) => x.id === playerId);
    if (!p) return { newlyUnlocked: [], promoted: false, demoted: false, rankUp: false };

    touchStreak(p);

    p.stats.wordsSeen += summary.total;
    p.stats.wordsCorrect += summary.correct;
    p.stats.roundsPlayed += 1;
    if (summary.perfect) p.stats.perfectRounds += 1;
    if (summary.bestCombo > p.stats.bestCombo) p.stats.bestCombo = summary.bestCombo;
    p.stats.modesPlayed[summary.mode] = (p.stats.modesPlayed[summary.mode] || 0) + 1;

    if (summary.isDaily) {
      const today = todayStr();
      if (p.stats.lastDailyDate !== today) {
        p.stats.dailyChallengesDone = (p.stats.dailyChallengesDone || 0) + 1;
        p.stats.lastDailyDate = today;
      }
    }

    (summary.wordResults || []).forEach((wr) => {
      const h = p.wordHistory[wr.word] || { seen: 0, correct: 0 };
      h.seen += 1;
      if (wr.correct) h.correct += 1;
      p.wordHistory[wr.word] = h;
    });

    const scoreKey = summary.tier + "-" + summary.mode;
    if (!p.bestScores[scoreKey] || summary.score > p.bestScores[scoreKey]) p.bestScores[scoreKey] = summary.score;

    p.coins = (p.coins || 0) + Math.round(summary.score / 5);
    const xpBefore = p.xp;
    p.xp += Math.round(summary.score / 2);
    const rankUp = rankFor(xpBefore).name !== rankFor(p.xp).name;

    // Auto-levelling: only tracked for the player's real Cambridge tier, not
    // for custom/tricky/daily rounds.
    let promoted = false, demoted = false;
    if (Words.tierIndex(summary.tier) >= 0 && summary.tier === p.tier) {
      const accuracy = summary.total ? summary.correct / summary.total : 0;
      p.recentAccuracy.push(accuracy);
      if (p.recentAccuracy.length > 5) p.recentAccuracy.shift();

      if (p.recentAccuracy.length >= 2) {
        const lastTwo = p.recentAccuracy.slice(-2);
        if (lastTwo.every((a) => a >= 0.9)) {
          const nt = Words.nextTier(p.tier);
          if (nt) { p.tier = nt.key; p.recentAccuracy = []; promoted = true; }
        } else if (accuracy < 0.5) {
          const pt = Words.prevTier(p.tier);
          if (pt) { p.tier = pt.key; p.recentAccuracy = []; demoted = true; }
        }
      }
    }

    const badgeSummary = Object.assign({}, summary, { promoted: promoted });
    const newlyUnlocked = [];
    Badges.BADGES.forEach((b) => {
      if (p.badges.includes(b.id)) return;
      if (b.test(p, badgeSummary)) { p.badges.push(b.id); newlyUnlocked.push(b); }
    });

    state.matches.push({
      date: new Date().toISOString(), tier: summary.tier, mode: summary.mode,
      results: [{ playerId: p.id, score: summary.score, accuracy: summary.total ? summary.correct / summary.total : 0 }],
    });
    if (state.matches.length > 40) state.matches = state.matches.slice(-40);

    save(state);
    return { newlyUnlocked: newlyUnlocked, promoted: promoted, demoted: demoted, rankUp: rankUp };
  }

  function recordVersusMatch(tier, mode, results) {
    const state = load();
    state.matches.push({ date: new Date().toISOString(), tier: tier, mode: mode, results: results, versus: true });
    if (state.matches.length > 40) state.matches = state.matches.slice(-40);
    save(state);
  }

  function headToHead(playerAId, playerBId) {
    const state = load();
    let a = 0, b = 0;
    state.matches.forEach((m) => {
      if (!m.versus || m.results.length < 2) return;
      const ra = m.results.find((r) => r.playerId === playerAId);
      const rb = m.results.find((r) => r.playerId === playerBId);
      if (!ra || !rb) return;
      if (ra.score > rb.score) a += 1;
      else if (rb.score > ra.score) b += 1;
    });
    return { a: a, b: b };
  }

  function playedToday(player) {
    return player.streak.lastPlayedDate === todayStr();
  }

  function dailyDoneToday(player) {
    return player.stats.lastDailyDate === todayStr();
  }

  root.Storage = {
    KEY: KEY,
    RANKS: RANKS,
    AVATAR_EMOJI: AVATAR_EMOJI,
    AVATAR_COLOURS: AVATAR_COLOURS,
    getState: getState,
    addPlayer: addPlayer,
    removePlayer: removePlayer,
    setActivePlayer: setActivePlayer,
    getActivePlayer: getActivePlayer,
    updatePlayer: updatePlayer,
    recordRound: recordRound,
    recordVersusMatch: recordVersusMatch,
    headToHead: headToHead,
    rankFor: rankFor,
    nextRank: nextRank,
    todayStr: todayStr,
    playedToday: playedToday,
    dailyDoneToday: dailyDoneToday,
  };
})(typeof window !== "undefined" ? window : globalThis);
