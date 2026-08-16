// Screen routing + all rendering + event wiring. This is the only file that
// touches the DOM. It talks to Storage for persistence, Game for round state,
// Words for word data, Speech/Sounds for audio, and never the other way round.
(function () {
  const $ = (id) => document.getElementById(id);
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  let setup = { tierKey: "key", mode: "listen", length: 10, pace: "normal" };
  let versus = null; // { players, mode, tierMode, fixedTierKey, seed, results, currentIndex }
  let placement = null;
  let listenAvailable = true;
  let editingPlayerId = null; // set when screen-new-profile is being used to edit, not create

  // ---------------------------------------------------------------- screens
  function go(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
    $(id).classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    Sounds.click();
  }

  function toast(msg) {
    const t = el(`<div class="toast">${msg}</div>`);
    $("toast-host").appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // ------------------------------------------------------------ tiny helpers
  function activePlayer() { return Storage.getActivePlayer(); }

  function wordRecordLookup(word) {
    const rec = Words.allWords().find((w) => w.w === word);
    if (rec) return rec;
    const p = activePlayer();
    const custom = p && p.customWords.find((w) => w.w === word);
    if (custom) return { w: custom.w, d: "One of your own words.", s: custom.s || ("Spell the word: " + custom.w) };
    return { w: word, d: "", s: "Spell the word: " + word };
  }

  function getWordPool(tierKey, player) {
    if (tierKey === "custom") return (player.customWords || []).map((w) => ({ w: w.w, d: "One of your own words.", s: w.s || ("Spell the word: " + w.w) }));
    if (tierKey === "tricky") return trickyWordsFor(player);
    return Words.tierWords(tierKey);
  }

  function trickyWordsFor(player) {
    const entries = Object.entries(player.wordHistory || {}).filter(([w, h]) => h.correct < h.seen);
    entries.sort((a, b) => (b[1].seen - b[1].correct) - (a[1].seen - a[1].correct));
    return entries.slice(0, 20).map(([w]) => wordRecordLookup(w));
  }

  function tierProgressStars(accuracy) {
    if (accuracy >= 1) return "⭐⭐⭐";
    if (accuracy >= 0.8) return "⭐⭐";
    if (accuracy >= 0.5) return "⭐";
    return "💪";
  }

  // ------------------------------------------------------------------ init
  function init() {
    Speech.ready().then((ok) => { listenAvailable = ok; refreshModeAvailability(); });
    const savedMute = localStorage.getItem("spellbee_mute") === "1";
    Sounds.setMuted(savedMute);
    $("muteBtn").textContent = savedMute ? "🔇" : "🔊";

    wireGlobalEvents();
    wireProfileScreens();
    wireHome();
    wireSetup();
    wireGame();
    wireResults();
    wireLeaderboard();
    wireProfile();
    wireVersus();
    wireMyWords();
    wirePlacement();

    const state = Storage.getState();
    if (state.players.length === 0) {
      go("screen-profiles");
      renderProfilesList();
    } else if (state.activePlayerId) {
      const p = activePlayer();
      if (!p.placed) { go("screen-placement-intro"); }
      else { renderHome(); go("screen-home"); }
    } else {
      go("screen-profiles");
      renderProfilesList();
    }
  }

  function wireGlobalEvents() {
    document.addEventListener("click", (e) => {
      const back = e.target.closest("[data-back]");
      if (back) { go(back.dataset.back); if (back.dataset.back === "screen-home") renderHome(); }
    });
    $("muteBtn").addEventListener("click", () => {
      const m = !Sounds.isMuted();
      Sounds.setMuted(m);
      localStorage.setItem("spellbee_mute", m ? "1" : "0");
      $("muteBtn").textContent = m ? "🔇" : "🔊";
      Sounds.unlock();
    });
    $("playerChip").addEventListener("click", () => { go("screen-profiles"); renderProfilesList(); });
  }

  // ============================================================ PROFILES
  function renderProfilesList() {
    const state = Storage.getState();
    const host = $("profileList");
    host.innerHTML = "";
    if (!state.players.length) {
      host.appendChild(el(`<div class="empty-state"><span class="emoji">🐝</span>No players yet — create one below!</div>`));
      return;
    }
    state.players.forEach((p) => {
      const rank = Storage.rankFor(p.xp);
      const tier = Words.tierByKey(p.tier);
      const row = el(`
        <div class="player-select-row ${p.id === state.activePlayerId ? "active" : ""}">
          <div class="avatar" style="background:${p.colour}22;color:${p.colour}">${p.emoji}</div>
          <div class="info"><div class="name">${p.name}</div><div class="meta">${rank.name} · ${tier.emoji} ${tier.name}</div></div>
        </div>`);
      row.addEventListener("click", () => {
        Storage.setActivePlayer(p.id);
        if (!p.placed) { go("screen-placement-intro"); }
        else { renderHome(); go("screen-home"); }
      });
      host.appendChild(row);
    });
  }

  function wireProfileScreens() {
    $("newProfileBtn").addEventListener("click", () => { editingPlayerId = null; openNewProfileForm(); });

    const avatarGrid = $("npAvatarGrid");
    Storage.AVATAR_EMOJI.forEach((em, i) => {
      const opt = el(`<div class="avatar-opt" data-emoji="${em}">${em}</div>`);
      opt.addEventListener("click", () => {
        avatarGrid.querySelectorAll(".avatar-opt").forEach((o) => o.classList.remove("selected"));
        opt.classList.add("selected");
      });
      avatarGrid.appendChild(opt);
      if (i === 0) opt.classList.add("selected");
    });
    const colourGrid = $("npColourGrid");
    Storage.AVATAR_COLOURS.forEach((c, i) => {
      const opt = el(`<div class="colour-opt" data-colour="${c}" style="background:${c}"></div>`);
      opt.addEventListener("click", () => {
        colourGrid.querySelectorAll(".colour-opt").forEach((o) => o.classList.remove("selected"));
        opt.classList.add("selected");
      });
      colourGrid.appendChild(opt);
      if (i === 0) opt.classList.add("selected");
    });
    Words.SCHOOL_YEARS.forEach((y) => $("npSchoolYear").appendChild(el(`<option value="${y.label}">${y.label}</option>`)));

    $("npCreateBtn").addEventListener("click", () => {
      const name = $("npName").value.trim();
      if (!name) { toast("Type a name first!"); return; }
      const emoji = avatarGrid.querySelector(".selected").dataset.emoji;
      const colour = colourGrid.querySelector(".selected").dataset.colour;
      const yearLabel = $("npSchoolYear").value;
      const yearEntry = Words.SCHOOL_YEARS.find((y) => y.label === yearLabel) || Words.SCHOOL_YEARS[6];

      if (editingPlayerId) {
        Storage.updatePlayer(editingPlayerId, (p) => { p.name = name; p.emoji = emoji; p.colour = colour; p.schoolYear = yearLabel; });
        toast("Saved!");
        renderHome();
        go("screen-home");
      } else {
        Storage.addPlayer(name, emoji, colour, yearLabel, yearEntry.tier);
        go("screen-placement-intro");
      }
    });
  }

  function openNewProfileForm() {
    $("npName").value = "";
    $("npAvatarGrid").querySelectorAll(".avatar-opt").forEach((o, i) => o.classList.toggle("selected", i === 0));
    $("npColourGrid").querySelectorAll(".colour-opt").forEach((o, i) => o.classList.toggle("selected", i === 0));
    $("npSchoolYear").value = Words.SCHOOL_YEARS[6].label;
    go("screen-new-profile");
  }

  function openEditProfileForm(p) {
    editingPlayerId = p.id;
    $("npName").value = p.name;
    $("npAvatarGrid").querySelectorAll(".avatar-opt").forEach((o) => o.classList.toggle("selected", o.dataset.emoji === p.emoji));
    $("npColourGrid").querySelectorAll(".colour-opt").forEach((o) => o.classList.toggle("selected", o.dataset.colour === p.colour));
    $("npSchoolYear").value = p.schoolYear || Words.SCHOOL_YEARS[6].label;
    go("screen-new-profile");
  }

  // ============================================================ PLACEMENT
  function wirePlacement() {
    $("placementStartBtn").addEventListener("click", startPlacement);
    $("placementSkipBtn").addEventListener("click", () => {
      Storage.updatePlayer(activePlayer().id, (p) => { p.placed = true; });
      renderHome();
      go("screen-home");
    });
  }

  function startPlacement() {
    const p = activePlayer();
    const startIdx = Words.tierIndex(p.tier) >= 0 ? Words.tierIndex(p.tier) : 3;
    placement = { idx: 0, total: 15, tierIdx: startIdx, asked: new Set(), correctRun: 0, wrongRun: 0 };
    go("screen-game");
    $("hudScore").parentElement.style.visibility = "hidden";
    $("comboLabel").classList.add("hidden");
    $("comboFill").parentElement.classList.add("hidden");
    $("gameTools").innerHTML = "";
    $("feedbackPanel").classList.add("hidden");
    $("timerBar").classList.add("hidden");
    renderPlacementQuestion();
  }

  function renderPlacementQuestion() {
    $("hudWordNum").textContent = placement.idx + 1;
    $("hudWordTotal").textContent = placement.total;
    $("hudProgressFill").style.width = Math.round((placement.idx / placement.total) * 100) + "%";

    const tierIdx = Math.max(0, Math.min(Words.TIERS.length - 1, Math.round(placement.tierIdx)));
    let pool = Words.tierWords(Words.TIERS[tierIdx].key).filter((w) => !placement.asked.has(w.w));
    if (!pool.length) pool = Words.allWords().filter((w) => !placement.asked.has(w.w));
    const rec = pool[Math.floor(Math.random() * pool.length)];
    placement.asked.add(rec.w);

    const choices = Game.choiceSetFor(rec.w);
    $("gameMeaning").textContent = rec.d;
    const stage = el(`<div class="choice-grid"></div>`);
    choices.forEach((c) => {
      const btn = el(`<button class="choice-btn">${c}</button>`);
      btn.addEventListener("click", () => answerPlacement(btn, c, rec.w, stage));
      stage.appendChild(btn);
    });
    $("gameStage").innerHTML = "";
    $("gameStage").appendChild(stage);
  }

  function answerPlacement(btn, choice, correct, stage) {
    stage.querySelectorAll(".choice-btn").forEach((b) => (b.disabled = true));
    const isCorrect = choice === correct;
    btn.classList.add(isCorrect ? "state-correct" : "state-wrong");
    if (isCorrect) { Sounds.correct(); placement.correctRun++; placement.wrongRun = 0; placement.tierIdx = Math.min(7, placement.tierIdx + 0.6); }
    else {
      Sounds.wrong(); placement.wrongRun++; placement.correctRun = 0; placement.tierIdx = Math.max(0, placement.tierIdx - 0.6);
      stage.querySelectorAll(".choice-btn").forEach((b) => { if (b.textContent === correct) b.classList.add("state-correct"); });
    }
    placement.idx++;
    setTimeout(() => {
      if (placement.idx >= placement.total) finishPlacement();
      else renderPlacementQuestion();
    }, 700);
  }

  function finishPlacement() {
    const finalIdx = Math.round(Math.max(0, Math.min(Words.TIERS.length - 1, placement.tierIdx)));
    const tier = Words.TIERS[finalIdx];
    const p = activePlayer();
    Storage.updatePlayer(p.id, (pl) => { pl.tier = tier.key; pl.placed = true; });
    $("hudScore").parentElement.style.visibility = "";
    $("comboFill").parentElement.classList.remove("hidden");
    placement = null;
    toast(`You're placed at ${tier.emoji} ${tier.name}!`);
    renderHome();
    go("screen-home");
  }

  // ================================================================ HOME
  function renderHome() {
    const p = activePlayer();
    if (!p) return;
    $("playerChip").classList.remove("hidden");
    $("playerChipAvatar").textContent = p.emoji;
    $("playerChipAvatar").style.background = p.colour + "33";
    $("playerChipName").textContent = p.name;

    $("homeAvatar").textContent = p.emoji;
    const rank = Storage.rankFor(p.xp);
    const next = Storage.nextRank(p.xp);
    $("homeRankLabel").textContent = rank.name + (next ? ` · ${p.xp - rank.minXp}/${next.minXp - rank.minXp} XP` : " · Max rank!");
    $("homeXpFill").style.width = next ? Math.round(((p.xp - rank.minXp) / (next.minXp - rank.minXp)) * 100) + "%" : "100%";

    const tier = Words.tierByKey(p.tier);
    $("homeTierLabel").textContent = `${tier.emoji} ${tier.name} — ${tier.cambridge}`;

    if (p.streak.count >= 1) {
      $("streakBanner").classList.remove("hidden");
      $("streakCount").textContent = p.streak.count + (Storage.playedToday(p) ? " day streak — nice!" : " day streak");
    } else {
      $("streakBanner").classList.add("hidden");
    }

    $("dailyDesc").textContent = Storage.dailyDoneToday(p) ? "✅ Done — come back tomorrow!" : "10 words, once a day";
    const trickyCount = trickyWordsFor(p).length;
    $("trickyDesc").textContent = trickyCount ? `${trickyCount} word${trickyCount === 1 ? "" : "s"} to revenge` : "Practise your misses";
  }

  function wireHome() {
    $("playBtn").addEventListener("click", () => { renderSetup(); go("screen-setup"); });
    $("dailyBtn").addEventListener("click", startDaily);
    $("trickyBtn").addEventListener("click", startTricky);
    $("versusBtn").addEventListener("click", () => { renderVersusSetup(); go("screen-versus-setup"); });
    $("leaderboardBtn").addEventListener("click", () => { renderLeaderboard("score"); go("screen-leaderboard"); });
    $("myWordsBtn").addEventListener("click", () => { renderMyWords(); go("screen-mywords"); });
    $("profileBtn").addEventListener("click", () => { renderProfile(); go("screen-profile"); });
  }

  function startDaily() {
    const p = activePlayer();
    if (Storage.dailyDoneToday(p)) { toast("You already did today's challenge — come back tomorrow!"); return; }
    const seed = Words.hashSeed(Storage.todayStr() + "_" + p.tier);
    const pool = getWordPool(p.tier, p);
    if (!pool.length) { toast("Your tier has no words yet — try again soon!"); return; }
    const words = Words.pickWords(pool, 10, seed);
    const tierMeta = Words.tierByKey(p.tier);
    versus = null;
    Game.startRound({ words: words, mode: "mixed", tier: tierMeta, pace: "normal", isDaily: true });
    renderGameWord(Game.currentWordContext());
    go("screen-game");
  }

  function startTricky() {
    const p = activePlayer();
    const words = trickyWordsFor(p);
    if (!words.length) { toast("No tricky words yet — play a round first!"); return; }
    versus = null;
    Game.startRound({ words: words.slice(0, 10), mode: "mixed", tier: Words.TRICKY_TIER, pace: "normal" });
    renderGameWord(Game.currentWordContext());
    go("screen-game");
  }

  // =============================================================== SETUP
  function renderSetup() {
    const p = activePlayer();
    const groupsHost = $("tierGroups");
    groupsHost.innerHTML = "";
    Words.TIER_GROUPS.forEach((g) => {
      groupsHost.appendChild(el(`<div class="tier-group-label" style="color:var(--ink-soft)">${g}</div>`));
      const list = el(`<div class="tier-list"></div>`);
      Words.TIERS.filter((t) => t.group === g).forEach((t) => {
        const card = el(`
          <button class="tier-card ${t.key === setup.tierKey ? "selected" : ""} ${t.key === p.tier ? "current" : ""}">
            <span class="emoji">${t.emoji}</span>
            <div><div class="name">${t.name}</div><div class="meta">${t.cambridge} · ${t.ageHint}</div></div>
          </button>`);
        card.addEventListener("click", () => { setup.tierKey = t.key; renderSetup(); });
        list.appendChild(card);
      });
      groupsHost.appendChild(list);
    });
    if (p.customWords && p.customWords.length) {
      groupsHost.appendChild(el(`<div class="tier-group-label">Yours</div>`));
      const list = el(`<div class="tier-list"></div>`);
      const card = el(`
        <button class="tier-card ${setup.tierKey === "custom" ? "selected" : ""}">
          <span class="emoji">📝</span>
          <div><div class="name">My Words</div><div class="meta">${p.customWords.length} words from your list</div></div>
        </button>`);
      card.addEventListener("click", () => { setup.tierKey = "custom"; renderSetup(); });
      list.appendChild(card);
      groupsHost.appendChild(list);
    }

    const modeGrid = $("modeGrid");
    modeGrid.innerHTML = "";
    Game.MODES.forEach((m) => {
      const disabled = m.key === "listen" && !listenAvailable;
      const card = el(`
        <button class="mode-card ${m.key === setup.mode ? "selected" : ""}" ${disabled ? "disabled style='opacity:.4'" : ""}>
          <span class="emoji">${m.emoji}</span>
          <div class="name">${m.name}</div>
          <div class="desc">${disabled ? "No voice on this device" : m.desc}</div>
        </button>`);
      if (!disabled) card.addEventListener("click", () => { setup.mode = m.key; renderSetup(); });
      modeGrid.appendChild(card);
    });

    $("lengthSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.len) === setup.length));
    $("paceSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.pace === setup.pace));
  }

  function refreshModeAvailability() {
    if (!$("screen-setup").classList.contains("hidden")) renderSetup();
  }

  function wireSetup() {
    $("lengthSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      setup.length = Number(b.dataset.len); renderSetup();
    });
    $("paceSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      setup.pace = b.dataset.pace; renderSetup();
    });
    $("startRoundBtn").addEventListener("click", () => {
      const p = activePlayer();
      const pool = getWordPool(setup.tierKey, p);
      if (!pool.length) { toast("That list has no words yet!"); return; }
      const words = Words.pickWords(pool, setup.length);
      const tierMeta = Words.tierByKey(setup.tierKey);
      versus = null;
      Game.startRound({ words: words, mode: setup.mode, tier: tierMeta, pace: setup.pace });
      renderGameWord(Game.currentWordContext());
      go("screen-game");
    });
  }

  // ================================================================= GAME
  let currentCtx = null;
  let submitCurrent = null;
  let flashTimer = null;

  function renderGameWord(ctx) {
    currentCtx = ctx;
    Speech.cancel();
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }

    $("hudScore").parentElement.style.visibility = "";
    $("hudScore").textContent = ctx.score;
    $("hudWordNum").textContent = ctx.index + 1;
    $("hudWordTotal").textContent = ctx.total;
    $("hudProgressFill").style.width = Math.round((ctx.index / ctx.total) * 100) + "%";

    $("comboFill").parentElement.classList.remove("hidden");
    $("comboLabel").classList.remove("hidden");
    updateComboUI(ctx.combo, ctx.comboMult);

    $("feedbackPanel").classList.add("hidden");
    $("gameCard").classList.remove("hidden");
    $("gameMeaning").textContent = ctx.word.d;

    const stage = $("gameStage");
    stage.innerHTML = "";
    const tools = $("gameTools");
    tools.innerHTML = "";
    $("timerBar").classList.add("hidden");

    if (ctx.mode === "listen") renderListenStage(ctx, stage, tools);
    else if (ctx.mode === "flash") renderFlashStage(ctx, stage, tools);
    else if (ctx.mode === "blanks") renderBlanksStage(ctx, stage, tools);
    else if (ctx.mode === "choices") renderChoicesStage(ctx, stage, tools);
  }

  function toolBtn(label, title, onClick, disabled) {
    const b = el(`<button class="tool-btn" ${disabled ? "disabled" : ""}>${label}</button>`);
    b.title = title || "";
    if (!disabled) b.addEventListener("click", onClick);
    return b;
  }

  function speakWord(ctx, slow) {
    if (!listenAvailable) return;
    Speech.speak(ctx.word.w, { rate: slow ? 0.6 : 0.92 });
  }

  function renderListenStage(ctx, stage, tools) {
    stage.appendChild(el(`
      <div>
        <div style="margin-bottom:14px;">
          <button class="btn btn-primary" id="hearBtn" style="font-size:26px;padding:18px 26px;">🔊</button>
          <div class="sub" style="margin-top:8px;">${listenAvailable ? "Tap to hear the word again" : "Speech isn't available on this device"}</div>
        </div>
        <input type="text" class="spell-input" id="spellInput" placeholder="type it here…"
          spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off">
        <div class="mask-word" id="hintLine"></div>
      </div>
    `));
    if (!listenAvailable) stage.querySelector(".sub").parentElement.style.opacity = 0.7;
    stage.querySelector("#hearBtn").addEventListener("click", () => speakWord(ctx, false));
    const input = stage.querySelector("#spellInput");
    blockPasteAndCorrect(input);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submitCurrent(); });
    setTimeout(() => { input.focus(); speakWord(ctx, false); }, 250);

    submitCurrent = () => finishAnswer(input.value);

    tools.appendChild(toolBtn("🔊 Say again", "", () => speakWord(ctx, false), !listenAvailable));
    tools.appendChild(toolBtn("🐢 Slowly", "", () => speakWord(ctx, true), !listenAvailable));
    tools.appendChild(toolBtn("💬 In a sentence", "", () => {
      if (listenAvailable) Speech.speak(ctx.word.s);
      else toast(ctx.word.s.replace(new RegExp(ctx.word.w, "ig"), "＿".repeat(ctx.word.w.length)));
    }));
    tools.appendChild(toolBtn("💡 Hint (-5)", "", () => useHintFreeText()));
    tools.appendChild(toolBtn("✅ Check", "", () => submitCurrent()));
  }

  function renderFlashStage(ctx, stage, tools) {
    stage.appendChild(el(`
      <div>
        <div class="flash-word" id="flashWord">${ctx.word.w}</div>
        <div id="flashInputWrap" class="hidden">
          <input type="text" class="spell-input" id="spellInput" placeholder="type what you remember…"
            spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off">
          <div class="mask-word" id="hintLine"></div>
        </div>
      </div>
    `));
    tools.appendChild(toolBtn("💡 Hint (-5)", "", () => useHintFreeText(), true));
    submitCurrent = () => {};
    flashTimer = setTimeout(() => {
      stage.querySelector("#flashWord").remove();
      stage.querySelector("#flashInputWrap").classList.remove("hidden");
      const input = stage.querySelector("#spellInput");
      blockPasteAndCorrect(input);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") submitCurrent(); });
      input.focus();
      submitCurrent = () => finishAnswer(input.value);
      const hintBtn = tools.querySelector(".tool-btn");
      hintBtn.disabled = false;
      hintBtn.addEventListener("click", () => useHintFreeText());
      tools.appendChild(toolBtn("✅ Check", "", () => submitCurrent()));
    }, ctx.flashMs);
  }

  function renderBlanksStage(ctx, stage, tools) {
    const row = el(`<div class="blanks-row"></div>`);
    const word = ctx.word.w;
    ctx.blanks.forEach((isBlank, i) => {
      if (isBlank) {
        const box = el(`<div class="blank-box"><input maxlength="1" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>`);
        row.appendChild(box);
      } else {
        row.appendChild(el(`<div class="letter-box">${word[i]}</div>`));
      }
    });
    stage.appendChild(row);
    const inputs = Array.from(row.querySelectorAll("input"));
    inputs.forEach((inp, idx) => {
      inp.addEventListener("input", () => {
        inp.value = inp.value.slice(-1);
        if (inp.value && inputs[idx + 1]) inputs[idx + 1].focus();
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !inp.value && inputs[idx - 1]) inputs[idx - 1].focus();
        if (e.key === "Enter") submitCurrent();
      });
    });
    if (inputs[0]) setTimeout(() => inputs[0].focus(), 200);

    submitCurrent = () => {
      let ptr = 0;
      const liveInputs = row.querySelectorAll("input");
      const built = ctx.blanks.map((isBlank, i) => (isBlank ? (liveInputs[ptr++].value || "_") : word[i])).join("");
      finishAnswer(built);
    };
    tools.appendChild(toolBtn("💡 Hint (-5)", "", () => {
      const allInputs = row.querySelectorAll("input");
      let ptr = 0;
      let targetIndex = -1;
      let targetInput = null;
      for (let i = 0; i < ctx.blanks.length; i++) {
        if (ctx.blanks[i]) {
          if (!allInputs[ptr].value) { targetIndex = i; targetInput = allInputs[ptr]; break; }
          ptr++;
        }
      }
      if (targetIndex === -1) { toast("No more hints for this word!"); return; }
      const hint = Game.useHint(true, targetIndex);
      if (!hint) { toast("No more hints for this word!"); return; }
      Sounds.reveal();
      targetInput.value = hint.letter;
      targetInput.disabled = true;
    }));
    tools.appendChild(toolBtn("✅ Check", "", () => submitCurrent()));
  }

  function renderChoicesStage(ctx, stage, tools) {
    const grid = el(`<div class="choice-grid"></div>`);
    ctx.choices.forEach((c) => {
      const btn = el(`<button class="choice-btn">${c}</button>`);
      btn.addEventListener("click", () => {
        grid.querySelectorAll(".choice-btn").forEach((b) => (b.disabled = true));
        submitCurrent(c, btn, grid);
      });
      grid.appendChild(btn);
    });
    stage.appendChild(grid);
    submitCurrent = (val, btn, grid) => finishAnswer(val, btn, grid);
  }

  function useHintFreeText() {
    if (!currentCtx) return;
    const hint = Game.useHint();
    if (!hint) { toast("No more hints for this word!"); return; }
    Sounds.reveal();
    const word = currentCtx.word.w;
    const line = document.getElementById("hintLine");
    if (line) {
      let display = "";
      for (let i = 0; i < word.length; i++) display += i <= hint.index ? word[i] : "_";
      line.textContent = display.split("").join(" ");
    }
  }

  function blockPasteAndCorrect(input) {
    input.addEventListener("paste", (e) => e.preventDefault());
    input.addEventListener("drop", (e) => e.preventDefault());
  }

  function updateComboUI(combo, mult) {
    $("comboFill").style.width = Math.min(100, (combo / 10) * 100) + "%";
    $("comboLabel").textContent = mult > 1 ? `🔥 x${mult} combo!` : "";
  }

  function finishAnswer(rawValue, choiceBtn, choiceGrid) {
    if (!currentCtx) return;
    const result = Game.submitAnswer(rawValue);
    if (!result) return;

    $("hudScore").textContent = result.scoreAfter;
    updateComboUI(result.comboAfter, result.comboMultAfter);

    if (result.status === "correct") {
      Sounds.correct();
      if (result.comboMultAfter > 1) Sounds.comboUp();
      markInputState("state-correct");
      if (choiceBtn) choiceBtn.classList.add("state-correct");
      setTimeout(() => advanceOrFinish(), 550);
    } else {
      if (result.status === "nearMiss") Sounds.nearMiss(); else Sounds.wrong();
      markInputState(result.status === "nearMiss" ? "state-near" : "state-wrong");
      if (choiceBtn) {
        choiceBtn.classList.add("state-wrong");
        if (choiceGrid) choiceGrid.querySelectorAll(".choice-btn").forEach((b) => { if (Game.normalize(b.textContent) === result.correctWord) b.classList.add("state-correct"); });
      }
      showFeedback(result);
    }
  }

  function markInputState(cls) {
    const input = document.getElementById("spellInput");
    if (input) input.classList.add(cls);
  }

  function showFeedback(result) {
    const panel = $("feedbackPanel");
    panel.classList.remove("hidden");
    let msg = "";
    let diffHtml = "";
    if (result.status === "nearMiss") {
      msg = `That's the American spelling! In Malaysia we write it the British way:`;
      diffHtml = `<span class="diff-ok">${result.correctWord}</span>`;
    } else if (result.diff) {
      diffHtml = result.diff.correctParts.map((c) => `<span class="${c.ok ? "diff-ok" : "diff-missing"}">${c.ch}</span>`).join("");
      msg = "The correct spelling is:";
    } else {
      diffHtml = result.correctWord;
    }
    $("feedbackDiff").innerHTML = diffHtml;
    $("feedbackMsg").textContent = msg;
    $("feedbackMeaning").textContent = currentCtx.word.d;
  }

  function wireGame() {
    $("nextWordBtn").addEventListener("click", () => advanceOrFinish());
  }

  function advanceOrFinish() {
    const next = Game.advance();
    if (next) renderGameWord(next);
    else finishRoundFlow();
  }

  function finishRoundFlow() {
    const summary = Game.finishRound();
    Game.clear();
    if (versus) { finishVersusPlayerRound(summary); return; }

    const p = activePlayer();
    const result = Storage.recordRound(p.id, summary);
    renderResults(summary, result);
    go("screen-results");
  }

  // ============================================================== RESULTS
  let lastRoundConfig = null;

  function renderResults(summary, result) {
    lastRoundConfig = { tierKey: summary.tier, mode: summary.mode, length: summary.total, pace: setup.pace };
    const accuracy = summary.total ? summary.correct / summary.total : 0;
    $("resultsStars").textContent = tierProgressStars(accuracy);
    $("resultsScore").textContent = summary.score;
    $("resCorrect").textContent = `${summary.correct}/${summary.total}`;
    $("resAccuracy").textContent = Math.round(accuracy * 100) + "%";
    $("resCombo").textContent = "x" + Game.comboMultFor(summary.bestCombo);

    const p = activePlayer();
    const rank = Storage.rankFor(p.xp);
    const next = Storage.nextRank(p.xp);
    $("resRankLabel").textContent = rank.name + (next ? ` · ${p.xp - rank.minXp}/${next.minXp - rank.minXp} XP` : " · Max rank!");
    $("resXpFill").style.width = next ? Math.round(((p.xp - rank.minXp) / (next.minXp - rank.minXp)) * 100) + "%" : "100%";

    const promo = $("promoBanner");
    if (result.promoted) {
      const t = Words.tierByKey(p.tier);
      promo.textContent = `🎉 Promoted! You're now ${t.emoji} ${t.name}`;
      promo.classList.remove("hidden");
    } else if (result.demoted) {
      const t = Words.tierByKey(p.tier);
      promo.textContent = `Let's practise a bit more at ${t.emoji} ${t.name} first.`;
      promo.style.background = "linear-gradient(135deg,var(--sky),#1690b3)";
      promo.classList.remove("hidden");
    } else {
      promo.classList.add("hidden");
    }

    const badgeCard = $("badgeUnlockCard");
    const badgeRow = $("badgeUnlockRow");
    badgeRow.innerHTML = "";
    if (result.newlyUnlocked.length) {
      badgeCard.classList.remove("hidden");
      result.newlyUnlocked.forEach((b) => badgeRow.appendChild(el(`<div class="badge-pill"><div class="emoji">${b.emoji}</div><div class="name">${b.name}</div></div>`)));
      Sounds.badgeUnlock();
    } else {
      badgeCard.classList.add("hidden");
    }

    if (summary.perfect) { Sounds.perfectRound(); launchConfetti(); }
    else if (result.newlyUnlocked.length || result.promoted) launchConfetti();
    if (result.rankUp) Sounds.rankUp();

    const list = $("wordReviewList");
    list.innerHTML = "";
    summary.wordResults.forEach((wr) => {
      const icon = wr.status === "correct" ? "✅" : wr.status === "nearMiss" ? "🇺🇸" : "❌";
      list.appendChild(el(`<div class="word-review-item"><span>${icon} ${wr.word}</span><span>${wr.pointsEarned ? "+" + wr.pointsEarned : "—"}</span></div>`));
    });
  }

  function wireResults() {
    $("playAgainBtn").addEventListener("click", () => {
      const p = activePlayer();
      const pool = getWordPool(lastRoundConfig.tierKey, p);
      if (!pool.length) { toast("That list has no words yet!"); return; }
      const words = Words.pickWords(pool, lastRoundConfig.length);
      const tierMeta = Words.tierByKey(lastRoundConfig.tierKey);
      Game.startRound({ words: words, mode: lastRoundConfig.mode, tier: tierMeta, pace: lastRoundConfig.pace });
      renderGameWord(Game.currentWordContext());
      go("screen-game");
    });
    $("resultsHomeBtn").addEventListener("click", () => { renderHome(); go("screen-home"); });
  }

  // =========================================================== LEADERBOARD
  function metricValue(p, metric) {
    if (metric === "xp") return p.xp;
    if (metric === "streak") return p.streak.count;
    if (metric === "accuracy") return p.stats.wordsSeen ? p.stats.wordsCorrect / p.stats.wordsSeen : 0;
    const scores = Object.values(p.bestScores || {});
    return scores.length ? Math.max(...scores) : 0;
  }
  function formatMetric(v, metric) {
    if (metric === "accuracy") return Math.round(v * 100) + "%";
    if (metric === "streak") return v + "d";
    return String(Math.round(v));
  }

  function renderLeaderboard(metric) {
    $("lbSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.lb === metric));
    const state = Storage.getState();
    const sorted = state.players.slice().sort((a, b) => metricValue(b, metric) - metricValue(a, metric));
    const host = $("lbList");
    host.innerHTML = "";
    if (!sorted.length) { host.appendChild(el(`<div class="empty-state">No players yet</div>`)); return; }
    sorted.forEach((p, i) => {
      host.appendChild(el(`
        <div class="lb-row">
          <div class="lb-rank ${i === 0 ? "top1" : ""}">${i === 0 ? "🥇" : i + 1}</div>
          <div class="lb-avatar" style="background:${p.colour}22">${p.emoji}</div>
          <div class="lb-name">${p.name}</div>
          <div class="lb-value">${formatMetric(metricValue(p, metric), metric)}</div>
        </div>`));
    });

    const h2h = $("h2hCard");
    h2h.innerHTML = "";
    if (state.players.length === 2) {
      const [a, b] = state.players;
      const rec = Storage.headToHead(a.id, b.id);
      h2h.appendChild(el(`<h2>Head to head</h2>`));
      h2h.appendChild(el(`<p class="sub" style="margin-top:6px;font-size:15px;"><b>${a.name} ${rec.a}</b> — <b>${rec.b} ${b.name}</b></p>`));
    }
  }

  function wireLeaderboard() {
    $("lbSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      renderLeaderboard(b.dataset.lb);
    });
  }

  // =============================================================== PROFILE
  function renderProfile() {
    const p = activePlayer();
    $("profAvatar").textContent = p.emoji;
    $("profName").textContent = p.name;
    const rank = Storage.rankFor(p.xp);
    const next = Storage.nextRank(p.xp);
    $("profRank").textContent = rank.name + (next ? ` · ${p.xp} XP` : " · Max rank!");
    $("profXpFill").style.width = next ? Math.round(((p.xp - rank.minXp) / (next.minXp - rank.minXp)) * 100) + "%" : "100%";

    $("profWords").textContent = p.stats.wordsCorrect;
    $("profRounds").textContent = p.stats.roundsPlayed;
    $("profStreak").textContent = p.streak.count;

    const gallery = $("badgeGallery");
    gallery.innerHTML = "";
    Badges.BADGES.forEach((b) => {
      const unlocked = p.badges.includes(b.id);
      gallery.appendChild(el(`
        <div class="badge-tile ${unlocked ? "" : "locked"}" title="${b.desc}">
          <div class="emoji">${b.emoji}</div><div class="name">${b.name}</div>
        </div>`));
    });

    const tierSelect = $("profTierSelect");
    tierSelect.innerHTML = "";
    Words.TIERS.forEach((t) => tierSelect.appendChild(el(`<option value="${t.key}" ${t.key === p.tier ? "selected" : ""}>${t.emoji} ${t.name} — ${t.cambridge}</option>`)));
  }

  function wireProfile() {
    $("profTierSelect").addEventListener("change", (e) => {
      Storage.updatePlayer(activePlayer().id, (p) => { p.tier = e.target.value; p.recentAccuracy = []; });
      toast("Tier updated!");
      renderHome();
    });
    $("editProfileBtn").addEventListener("click", () => openEditProfileForm(activePlayer()));
    $("switchPlayerBtn").addEventListener("click", () => { go("screen-profiles"); renderProfilesList(); });
    $("removePlayerBtn").addEventListener("click", () => {
      const p = activePlayer();
      if (!confirm(`Remove ${p.name} and all their scores? This can't be undone.`)) return;
      Storage.removePlayer(p.id);
      const state = Storage.getState();
      if (state.players.length) { renderHome(); go("screen-home"); }
      else { go("screen-profiles"); renderProfilesList(); }
    });
  }

  // ================================================================ VERSUS
  function renderVersusSetup() {
    const state = Storage.getState();
    const host = $("versusPlayerPicks");
    host.innerHTML = "";
    state.players.forEach((p) => {
      const row = el(`
        <label class="versus-player-pick">
          <input type="checkbox" value="${p.id}">
          <span>${p.emoji}</span><span>${p.name}</span>
        </label>`);
      host.appendChild(row);
    });
    if (state.players.length < 2) host.appendChild(el(`<div class="empty-state">Add another player first (from "Who's playing?") to go head-to-head.</div>`));

    const fixedSelect = $("versusFixedTierSelect");
    fixedSelect.innerHTML = "";
    Words.TIERS.forEach((t) => fixedSelect.appendChild(el(`<option value="${t.key}">${t.emoji} ${t.name}</option>`)));

    const modeGrid = $("versusModeGrid");
    modeGrid.innerHTML = "";
    Game.MODES.filter((m) => m.key !== "listen" || listenAvailable).forEach((m, i) => {
      const card = el(`<button class="mode-card ${i === 0 ? "selected" : ""}" data-mode="${m.key}"><span class="emoji">${m.emoji}</span><div class="name">${m.name}</div></button>`);
      card.addEventListener("click", () => { modeGrid.querySelectorAll(".mode-card").forEach((c) => c.classList.remove("selected")); card.classList.add("selected"); });
      modeGrid.appendChild(card);
    });
  }

  function wireVersus() {
    $("versusTierSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $("versusTierSeg").querySelectorAll("button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      $("versusFixedTierWrap").classList.toggle("hidden", b.dataset.vt !== "fixed");
    });

    $("versusStartBtn").addEventListener("click", () => {
      const ids = Array.from($("versusPlayerPicks").querySelectorAll("input:checked")).map((i) => i.value);
      if (ids.length < 2) { toast("Pick at least 2 players!"); return; }
      if (ids.length > 4) { toast("Max 4 players!"); return; }
      const state = Storage.getState();
      const players = ids.map((id) => state.players.find((p) => p.id === id));
      const tierMode = $("versusTierSeg").querySelector(".active").dataset.vt;
      const fixedTierKey = $("versusFixedTierSelect").value;
      const mode = $("versusModeGrid").querySelector(".selected").dataset.mode;
      const seed = Math.floor(Math.random() * 1e9);

      versus = { players: players, mode: mode, tierMode: tierMode, fixedTierKey: fixedTierKey, seed: seed, length: 10, results: [], currentIndex: 0 };
      versusNextPlayer();
    });

    $("passReadyBtn").addEventListener("click", () => {
      const p = versus.players[versus.currentIndex];
      const tierKey = versus.tierMode === "own" ? p.tier : versus.fixedTierKey;
      const tierMeta = Words.tierByKey(tierKey);
      const pool = getWordPool(tierKey, p);
      if (!pool.length) { toast(`${p.name}'s tier has no words yet — pick a different tier.`); versus = null; renderHome(); go("screen-home"); return; }
      const words = Words.pickWords(pool, versus.length, versus.seed);
      Game.startRound({ words: words, mode: versus.mode, tier: tierMeta, pace: "normal" });
      renderGameWord(Game.currentWordContext());
      go("screen-game");
    });

    $("versusHomeBtn").addEventListener("click", () => { versus = null; renderHome(); go("screen-home"); });
  }

  function versusNextPlayer() {
    if (versus.currentIndex >= versus.players.length) { versusFinish(); return; }
    const p = versus.players[versus.currentIndex];
    $("passAvatar").textContent = p.emoji;
    $("passAvatar").style.background = p.colour + "33";
    $("passTitle").textContent = `Pass the device to ${p.name}`;
    $("passSub").textContent = versus.currentIndex === 0 ? "Everyone gets exactly the same words. Good luck!" : "Same words, fresh start. You can do this!";
    go("screen-versus-pass");
  }

  function finishVersusPlayerRound(summary) {
    const p = versus.players[versus.currentIndex];
    const result = Storage.recordRound(p.id, summary);
    versus.results.push({ playerId: p.id, playerName: p.name, playerEmoji: p.emoji, playerColour: p.colour, score: summary.score, accuracy: summary.total ? summary.correct / summary.total : 0 });
    if (result.newlyUnlocked.length) toast(`${p.name} unlocked ${result.newlyUnlocked[0].emoji} ${result.newlyUnlocked[0].name}!`);
    versus.currentIndex++;
    versusNextPlayer();
  }

  function versusFinish() {
    const tierKey = versus.tierMode === "fixed" ? versus.fixedTierKey : "mixed";
    Storage.recordVersusMatch(tierKey, versus.mode, versus.results.map((r) => ({ playerId: r.playerId, score: r.score, accuracy: r.accuracy })));

    const ranked = versus.results.slice().sort((a, b) => b.score - a.score);
    if (ranked.length >= 2 && ranked[0].score > ranked[1].score) {
      Storage.updatePlayer(ranked[0].playerId, (p) => { if (!p.badges.includes("beat-sibling")) p.badges.push("beat-sibling"); });
    }

    const podium = $("podium");
    podium.innerHTML = "";
    const order = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
    const classes = ["p2", "p1", "p3"];
    order.forEach((r, i) => {
      if (!r) return;
      podium.appendChild(el(`
        <div class="podium-step ${classes[i]}">
          <div class="avatar" style="background:${r.playerColour}33">${r.playerEmoji}</div>
          <div class="bar"></div>
          <div class="pname">${r.playerName}</div>
          <div class="pscore">${r.score} pts</div>
        </div>`));
    });

    const table = $("podiumTable");
    table.innerHTML = "";
    ranked.forEach((r, i) => {
      table.appendChild(el(`
        <div class="lb-row">
          <div class="lb-rank ${i === 0 ? "top1" : ""}">${i === 0 ? "🥇" : i + 1}</div>
          <div class="lb-avatar" style="background:${r.playerColour}22">${r.playerEmoji}</div>
          <div class="lb-name">${r.playerName}</div>
          <div class="lb-value">${r.score} · ${Math.round(r.accuracy * 100)}%</div>
        </div>`));
    });

    launchConfetti();
    Sounds.perfectRound();
    versus = null;
    go("screen-versus-podium");
  }

  // =============================================================== MY WORDS
  function renderMyWords() {
    const p = activePlayer();
    $("myWordsArea").value = (p.customWords || []).map((w) => (w.s ? `${w.w} | ${w.s}` : w.w)).join("\n");
    renderMyWordsPreview(p.customWords || []);
  }

  function renderMyWordsPreview(list) {
    const card = $("myWordsPreviewCard");
    if (!list.length) { card.innerHTML = ""; card.appendChild(el(`<div class="empty-state"><span class="emoji">📝</span>No words saved yet</div>`)); return; }
    card.innerHTML = "";
    card.appendChild(el(`<h2>${list.length} word${list.length === 1 ? "" : "s"} saved</h2>`));
    const listEl = el(`<div class="word-review-list" style="margin-top:8px;"></div>`);
    list.forEach((w) => listEl.appendChild(el(`<div class="word-review-item"><span>${w.w}</span><span class="sub">${w.s ? "has sentence" : "no sentence"}</span></div>`)));
    card.appendChild(listEl);
  }

  function wireMyWords() {
    $("myWordsSaveBtn").addEventListener("click", () => {
      const lines = $("myWordsArea").value.split("\n").map((l) => l.trim()).filter(Boolean);
      const words = lines.map((line) => {
        const [w, s] = line.split("|").map((x) => x && x.trim());
        return { w: (w || "").toLowerCase().replace(/[^a-z'-]/g, ""), s: s || "" };
      }).filter((w) => w.w.length > 1);
      const seen = new Set();
      const deduped = words.filter((w) => (seen.has(w.w) ? false : (seen.add(w.w), true)));
      Storage.updatePlayer(activePlayer().id, (p) => { p.customWords = deduped; });
      renderMyWordsPreview(deduped);
      toast(`Saved ${deduped.length} words!`);
    });
  }

  // ================================================================ CONFETTI
  function launchConfetti() {
    const canvas = $("confetti-canvas");
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
    const ctx = canvas.getContext("2d");
    const colours = ["#7c5cff", "#22c55e", "#ff5d6c", "#f7b733", "#22b8e8"];
    const pieces = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height * 0.4,
      vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
      size: 5 + Math.random() * 5, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      colour: colours[Math.floor(Math.random() * colours.length)],
    }));
    let frame = 0;
    function step() {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      if (frame < 110) requestAnimationFrame(step);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(step);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
