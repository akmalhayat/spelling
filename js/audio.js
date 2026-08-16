// Every sound is a generated tone, not a file — works offline, nothing to
// download, and the whole thing is a few dozen lines. One shared AudioContext
// is created lazily on the first user gesture (browsers block autoplay
// before that).
(function (root) {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, startOffset, duration, opts) {
    const c = ensureCtx();
    if (!c || muted) return;
    opts = opts || {};
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.value = freq;
    const t0 = c.currentTime + (startOffset || 0);
    const peak = opts.volume === undefined ? 0.18 : opts.volume;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  const Sounds = {
    setMuted: (m) => { muted = m; },
    isMuted: () => muted,
    unlock: () => ensureCtx(),

    correct: () => { tone(523.25, 0, 0.11); tone(783.99, 0.09, 0.16); },
    wrong: () => { tone(180, 0, 0.22, { type: "sawtooth", volume: 0.12 }); },
    nearMiss: () => { tone(440, 0, 0.1); tone(392, 0.08, 0.14); },

    comboUp: () => { tone(660, 0, 0.08, { volume: 0.14 }); tone(880, 0.06, 0.08, { volume: 0.14 }); tone(1108, 0.12, 0.14, { volume: 0.14 }); },
    comboReset: () => { tone(300, 0, 0.15, { type: "triangle", volume: 0.1 }); },

    click: () => { tone(700, 0, 0.05, { volume: 0.08 }); },
    reveal: () => { tone(500, 0, 0.06, { volume: 0.1 }); },

    perfectRound: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, 0.22, { volume: 0.15 }));
    },
    rankUp: () => {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.08, 0.3, { volume: 0.14 }));
    },
    badgeUnlock: () => { tone(880, 0, 0.1, { volume: 0.14 }); tone(1174.66, 0.09, 0.18, { volume: 0.14 }); },
    countdown: () => { tone(300, 0, 0.08, { volume: 0.1 }); },
  };

  root.Sounds = Sounds;
})(typeof window !== "undefined" ? window : globalThis);
