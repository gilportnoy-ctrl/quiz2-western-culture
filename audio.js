// מנוע סאונד פרוצדורלי (Web Audio API) — ללא קבצים חיצוניים
// צליל עולה עם הרצף בתשובה נכונה, וצליל עץ נמוך ורך בשגיאה.

window.SoundFX = (function () {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, startOffset, duration, type, peakGain, slideToFreq) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (startOffset || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain || 0.12, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // סולם פנטטוני בהיר שעולה עם כל תשובה נכונה ברצף
  const STREAK_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5, 1174.66];

  return {
    unlock: function () {
      ensureContext();
    },

    isMuted: function () {
      return muted;
    },

    toggleMute: function () {
      muted = !muted;
      if (!muted) {
        ensureContext();
        playTone(659.25, 0, 0.09, "sine", 0.08);
      }
      return muted;
    },

    flap: function () {
      playTone(185, 0, 0.065, "sine", 0.035, 255);
    },

    correct: function (streak) {
      const idx = Math.max(0, Math.min((streak || 1) - 1, STREAK_SCALE.length - 1));
      const base = STREAK_SCALE[idx];
      playTone(base, 0, 0.16, "triangle", 0.14);
      playTone(base * 1.25, 0.07, 0.22, "sine", 0.15);
      if ((streak || 1) >= 3) {
        playTone(base * 1.5, 0.13, 0.26, "sine", 0.11);
      }
    },

    milestone: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (n, i) {
        playTone(n, i * 0.075, 0.28, "triangle", 0.14);
      });
    },

    wrong: function () {
      // צליל נמוך, רך ולא מעניש
      playTone(230, 0, 0.16, "triangle", 0.11, 195);
      playTone(174.6, 0.11, 0.24, "sine", 0.11, 155);
    },

    match: function () {
      playTone(587.33, 0, 0.12, "triangle", 0.11);
      playTone(880.0, 0.065, 0.2, "sine", 0.12);
    },

    mismatch: function () {
      playTone(210, 0, 0.15, "sine", 0.09, 175);
    },

    flip: function () {
      playTone(420, 0, 0.06, "sine", 0.05, 510);
    }
  };
})();
