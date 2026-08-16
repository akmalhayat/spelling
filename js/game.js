// Round engine: owns the state of "the round in progress" and everything
// mode-agnostic (scoring, combo, hints, answer checking, the letter diff).
// ui.js asks this module what to render and tells it what the player did;
// it never touches localStorage or the DOM itself.
(function (root) {
  const MODES = [
    { key: "listen", name: "Listen & Type", emoji: "🎧", desc: "Hear it, then spell it" },
    { key: "flash", name: "Flash & Recall", emoji: "⚡", desc: "See it, then remember it" },
    { key: "blanks", name: "Missing Letters", emoji: "🧩", desc: "Fill in the gaps" },
    { key: "choices", name: "Spot the Right One", emoji: "🔍", desc: "Tap the correct spelling" },
    { key: "mixed", name: "Surprise Me", emoji: "🎲", desc: "All four, shuffled" },
  ];
  const PACE = {
    chill: { mult: 1.6, label: "Chill" },
    normal: { mult: 1, label: "Normal" },
    speedrun: { mult: 0.6, label: "Speedrun" },
  };
  const COMBO_STEPS = [
    { min: 0, mult: 1 },
    { min: 3, mult: 1.5 },
    { min: 6, mult: 2 },
    { min: 10, mult: 3 },
  ];

  let state = null;

  function comboMultFor(combo) {
    let m = 1;
    for (const s of COMBO_STEPS) if (combo >= s.min) m = s.mult;
    return m;
  }

  function modeForWord(roundMode, index) {
    if (roundMode !== "mixed") return roundMode;
    const cycle = ["listen", "choices", "blanks", "flash"];
    return cycle[index % cycle.length];
  }

  // words: array of word records. mode: one of MODES keys. tier: tier meta
  // object (from Words.tierByKey). pace: chill/normal/speedrun.
  function startRound(opts) {
    const words = opts.words;
    state = {
      words: words,
      mode: opts.mode,
      tier: opts.tier,
      pace: PACE[opts.pace] ? opts.pace : "normal",
      isDaily: !!opts.isDaily,
      index: 0,
      score: 0,
      correct: 0,
      wrong: 0,
      hintsUsed: 0,
      combo: 0,
      bestCombo: 0,
      wordResults: [],
      currentHintsUsed: 0,
      revealedCount: 0,
      wordStartedAt: Date.now(),
      answered: false,
      blankPatterns: words.map((w) => blankPattern(w.w, opts.tier)),
      choiceSets: words.map((w) => buildChoiceSet(w.w)),
    };
    return currentWordContext();
  }

  function currentWordContext() {
    if (!state) return null;
    const rec = state.words[state.index];
    const effMode = modeForWord(state.mode, state.index);
    state.currentHintsUsed = 0;
    state.answered = false;
    state.wordStartedAt = Date.now();
    return {
      word: rec,
      mode: effMode,
      index: state.index,
      total: state.words.length,
      tier: state.tier,
      flashMs: Math.round(state.tier.flashMs * PACE[state.pace].mult),
      parSeconds: state.tier.parSeconds * PACE[state.pace].mult,
      blanks: state.blankPatterns[state.index],
      choices: state.choiceSets[state.index],
      combo: state.combo,
      comboMult: comboMultFor(state.combo),
      score: state.score,
    };
  }

  function blankPattern(word, tier) {
    const ratio = (tier && tier.blankRatio) || 0.35;
    const n = word.length;
    const count = Math.max(1, Math.min(n - 1, Math.round(n * ratio)));
    const idxs = [];
    while (idxs.length < count) {
      const i = Math.floor(Math.random() * n);
      if (!idxs.includes(i)) idxs.push(i);
    }
    return word.split("").map((_, i) => idxs.includes(i));
  }

  // --- Spot the Right One: distractor generation --------------------------
  const CONSONANTS = "bcdfghjklmnpqrstvwxyz";
  const SILENT_PATTERNS = [
    { re: /^kn/, repl: "n" }, { re: /^wr/, repl: "r" }, { re: /^gn/, repl: "n" },
    { re: /mb$/, repl: "m" }, { re: /gh(?=t)/, repl: "" }, { re: /^h/, repl: "" },
    { re: /^ps/, repl: "s" },
  ];

  function doubleUndouble(w) {
    for (let i = 1; i < w.length - 1; i++) {
      if (w[i] === w[i - 1] && CONSONANTS.includes(w[i])) return w.slice(0, i) + w.slice(i + 1);
    }
    for (let i = 1; i < w.length - 1; i++) {
      if (CONSONANTS.includes(w[i]) && w[i] !== w[i - 1]) return w.slice(0, i + 1) + w[i] + w.slice(i + 1);
    }
    return null;
  }
  function swapIeEi(w) {
    if (w.includes("ie")) return w.replace("ie", "ei");
    if (w.includes("ei")) return w.replace("ei", "ie");
    return null;
  }
  function dropSilent(w) {
    for (const p of SILENT_PATTERNS) if (p.re.test(w)) return w.replace(p.re, p.repl);
    return null;
  }
  function phToF(w) {
    if (w.includes("ph")) return w.replace("ph", "f");
    if (w.includes("f") && !w.includes("ph")) return w.replace("f", "ph");
    return null;
  }
  function ableIble(w) {
    if (w.endsWith("able")) return w.slice(0, -4) + "ible";
    if (w.endsWith("ible")) return w.slice(0, -4) + "able";
    return null;
  }
  function anceEnce(w) {
    if (w.endsWith("ance")) return w.slice(0, -4) + "ence";
    if (w.endsWith("ence")) return w.slice(0, -4) + "ance";
    return null;
  }
  function swapAdjacent(w, seedI) {
    const i = seedI % (w.length - 1) || 1;
    if (i >= w.length - 1) return null;
    const chars = w.split("");
    [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
    return chars.join("");
  }

  function buildChoiceSet(word) {
    const candidates = [doubleUndouble(word), swapIeEi(word), dropSilent(word), phToF(word), ableIble(word), anceEnce(word)]
      .filter((c) => c && c !== word);
    let tries = 0;
    while (candidates.length < 8 && tries < 12) {
      const c = swapAdjacent(word, tries + 1);
      if (c && c !== word && !candidates.includes(c)) candidates.push(c);
      tries++;
    }
    const unique = Array.from(new Set(candidates)).filter((c) => c !== word);
    const chosen = Words.shuffled(unique, Math.random).slice(0, 3);
    while (chosen.length < 3) {
      const c = swapAdjacent(word, chosen.length + 5);
      if (c && c !== word && !chosen.includes(c)) chosen.push(c);
      else break;
    }
    const options = Words.shuffled([word].concat(chosen), Math.random);
    return options;
  }

  // --- Answering -------------------------------------------------------------

  function normalize(s) {
    return (s || "").trim().toLowerCase();
  }

  // LCS-based diff so insertions/omissions line up sensibly, not just index-by-index.
  function lcsTable(a, b) {
    const n = a.length, m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    return dp;
  }

  // Returns { attemptParts: [{ch,bad}], correctParts: [{ch,ok}] }
  function buildDiff(attempt, target) {
    const dp = lcsTable(attempt, target);
    let i = attempt.length, j = target.length;
    const matchedAttempt = new Array(attempt.length).fill(false);
    const matchedTarget = new Array(target.length).fill(false);
    while (i > 0 && j > 0) {
      if (attempt[i - 1] === target[j - 1]) {
        matchedAttempt[i - 1] = true; matchedTarget[j - 1] = true; i--; j--;
      } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
      else j--;
    }
    return {
      attemptParts: attempt.split("").map((ch, idx) => ({ ch: ch, ok: matchedAttempt[idx] })),
      correctParts: target.split("").map((ch, idx) => ({ ch: ch, ok: matchedTarget[idx] })),
    };
  }

  // Returns { status: 'correct'|'nearMiss'|'wrong', pointsEarned, diff, correctWord }
  function submitAnswer(rawAttempt) {
    if (!state || state.answered) return null;
    const rec = state.words[state.index];
    const attempt = normalize(rawAttempt);
    const target = rec.w;
    let status;
    if (attempt === target) status = "correct";
    else if (Variants.isAmericanFormOf(attempt, target)) status = "nearMiss";
    else status = "wrong";

    state.answered = true;
    const elapsed = (Date.now() - state.wordStartedAt) / 1000;
    const par = state.tier.parSeconds * PACE[state.pace].mult;
    const speedBonus = status === "wrong" ? 0 : Math.max(0, Math.round(10 * (1 - elapsed / (par * 1.6))));

    let pointsEarned = 0;
    if (status === "correct" || status === "nearMiss") {
      const base = state.tier.basePoints;
      const mult = comboMultFor(state.combo);
      let raw = Math.round((base + speedBonus) * mult);
      if (status === "nearMiss") raw = Math.round(raw / 2);
      raw = Math.max(0, raw - state.currentHintsUsed * 5);
      pointsEarned = raw;
      state.score += pointsEarned;
      state.correct += 1;
      state.combo += 1;
      if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    } else {
      state.wrong += 1;
      state.combo = 0;
    }

    const diff = status === "wrong" || status === "nearMiss" ? buildDiff(attempt, target) : null;

    state.wordResults.push({
      word: target, correct: status === "correct" || status === "nearMiss",
      status: status, attempt: attempt, pointsEarned: pointsEarned,
      mode: modeForWord(state.mode, state.index),
    });

    return {
      status: status, pointsEarned: pointsEarned, diff: diff, correctWord: target,
      meaning: rec.d, comboAfter: state.combo, comboMultAfter: comboMultFor(state.combo),
      scoreAfter: state.score,
    };
  }

  // Reveals the next un-revealed letter (left to right). Returns {index,letter} or null.
  // atIndex reveals a specific blank position instead of walking sequentially — used by
  // the "blanks" mode so a hint always targets whichever box the player still has empty,
  // even if they've already typed into earlier blanks themselves.
  function useHint(blanksOnly, atIndex) {
    if (!state || state.answered) return null;
    const rec = state.words[state.index];
    if (blanksOnly) {
      const blanks = state.blankPatterns[state.index];
      if (typeof atIndex !== "number" || !blanks[atIndex]) return null;
      state.currentHintsUsed += 1;
      state.hintsUsed += 1;
      return { index: atIndex, letter: rec.w[atIndex] };
    }
    if (state.revealedCount >= rec.w.length - 1) return null;
    const idx = state.revealedCount;
    state.revealedCount += 1;
    state.currentHintsUsed += 1;
    state.hintsUsed += 1;
    return { index: idx, letter: rec.w[idx] };
  }

  function advance() {
    if (!state) return null;
    state.index += 1;
    state.revealedCount = 0;
    if (state.index >= state.words.length) return null;
    return currentWordContext();
  }

  function isLastWord() {
    return state && state.index >= state.words.length - 1;
  }

  function finishRound() {
    if (!state) return null;
    const total = state.words.length;
    const perfect = state.wrong === 0 && state.correct === total;
    if (perfect) state.score += 50;
    const summary = {
      mode: state.mode, tier: state.tier.key, total: total, correct: state.correct,
      wrong: state.wrong, hintsUsed: state.hintsUsed, bestCombo: state.bestCombo,
      score: state.score, perfect: perfect, wordResults: state.wordResults, isDaily: state.isDaily,
    };
    return summary;
  }

  function getState() { return state; }
  function clear() { state = null; }

  root.Game = {
    MODES: MODES, PACE: PACE,
    startRound: startRound, currentWordContext: currentWordContext,
    submitAnswer: submitAnswer, useHint: useHint, advance: advance,
    isLastWord: isLastWord, finishRound: finishRound, getState: getState, clear: clear,
    buildDiff: buildDiff, comboMultFor: comboMultFor, normalize: normalize,
    choiceSetFor: buildChoiceSet,
  };
})(typeof window !== "undefined" ? window : globalThis);
