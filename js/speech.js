// Wraps speechSynthesis: picks the best available en-GB voice (voices load
// asynchronously in most browsers, so callers must wait for Speech.ready()
// before the first round), and exposes a clean available/speak/cancel API so
// the rest of the app never touches the Web Speech API directly.
(function (root) {
  const supported = "speechSynthesis" in window;
  let voice = null;
  let readyPromise = null;

  function pickVoice() {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    return (
      voices.find((v) => v.lang === "en-GB" && /female|UK English Female/i.test(v.name)) ||
      voices.find((v) => v.lang === "en-GB") ||
      voices.find((v) => v.lang && v.lang.startsWith("en")) ||
      voices[0]
    );
  }

  function ready() {
    if (!supported) return Promise.resolve(false);
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve) => {
      const v = pickVoice();
      if (v) { voice = v; resolve(true); return; }
      let settled = false;
      window.speechSynthesis.onvoiceschanged = () => {
        if (settled) return;
        voice = pickVoice();
        if (voice) { settled = true; resolve(true); }
      };
      setTimeout(() => {
        if (settled) return;
        voice = pickVoice();
        settled = true;
        resolve(!!voice);
      }, 1200);
    });
    return readyPromise;
  }

  function speak(text, opts) {
    if (!supported) return;
    opts = opts || {};
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = (voice && voice.lang) || "en-GB";
    u.rate = opts.rate || 1;
    u.pitch = opts.pitch || 1;
    if (opts.onend) u.onend = opts.onend;
    window.speechSynthesis.speak(u);
  }

  function cancel() {
    if (supported) window.speechSynthesis.cancel();
  }

  root.Speech = {
    supported: () => supported,
    available: () => supported && !!voice,
    ready: ready,
    speak: speak,
    cancel: cancel,
  };
})(typeof window !== "undefined" ? window : globalThis);
