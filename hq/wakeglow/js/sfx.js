// Wakeglow HQ sound effects: only the sounds this game plays. The hq-* sounds were rendered offline for Wakeglow HQ;
// the rest come from the SoundWeaver library (MIT). 22 kHz mono WAV files in the sfx folder beside this file.
// window.NASFX.play(id, gain, rate) plays one through a small pool of <audio> elements. It follows the arcade's sound settings
// (window.ArcadeSound.sfx) and stays quiet until the player has touched a key or the screen.
(function () {
  "use strict";
  const LIB = {"achievement":0.5,"click-deep":0.4,"click-soft-tap":0.35,"coin-collect":0.42,"level-up":0.5,"notification-ding":0.42,"select-item":0.35,"success-subtle-ping":0.38,"swipe":0.32,"switch-hard-on":0.42,"transition-glide":0.32,"warning-buzz":0.42,"whoosh-short":0.32,"hq-engine":0.5,"hq-water":0.45,"hq-splash":0.6,"hq-hit":0.6,"hq-clang":0.4,"hq-boost":0.5,"hq-pass":0.45,"hq-pop":0.35,"hq-amb-lake":0.3,"hq-amb-harbour":0.3,"hq-amb-canals":0.3};
  const BASE = (function () { try { const c = document.currentScript || [...document.scripts].reverse().find(x => /sfx\.js/.test(x.src)); return new URL("sfx/", c.src).href; } catch (e) { return "sfx/"; } })();
  const url = id => BASE + id + ".wav";
  const pools = {}, MASTER = 0.55; let armed = false;
  const arm = () => { armed = true; }; ["pointerdown", "keydown", "touchstart"].forEach((e) => addEventListener(e, arm, { once: true, capture: true }));
  function pool(id) { if (pools[id]) return pools[id]; const src = url(id); const p = { i: 0, a: [] }; for (let k = 0; k < 3; k++) { const a = new Audio(src); a.preload = "auto"; p.a.push(a); } return (pools[id] = p); }
  window.NASFX = {
    ids: Object.keys(LIB),
    play(id, gain = 1, rate = 1) {   // rate above 1 plays it higher and shorter (a rising pitch for a run of pickups)
      if (!LIB[id] || !armed) return; const S = window.ArcadeSound; if (S && S.sfx === false) return;
      try { const p = pool(id), a = p.a[p.i++ % p.a.length]; a.volume = Math.max(0, Math.min(1, LIB[id] * gain * MASTER * (window.HQSfxGain ? window.HQSfxGain() : 1))); a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = false; a.playbackRate = rate; a.currentTime = 0; const r = a.play(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* no audio here */ }
    },
    loop(id) {   // a looping sound (an engine): returns { set(gain, rate), stop() }; silent until the player has touched a key or the screen
      const ctl = { a: null, set(gain, rate) { if (!LIB[id] || !armed) return; const S = window.ArcadeSound, on = !(S && S.sfx === false) && gain > 0.001;
          try { if (!this.a) { this.a = new Audio(url(id)); this.a.loop = true; this.a.preservesPitch = this.a.mozPreservesPitch = this.a.webkitPreservesPitch = false; }
            this.a.volume = Math.max(0, Math.min(1, LIB[id] * gain * MASTER * (window.HQSfxGain ? window.HQSfxGain() : 1))); this.a.playbackRate = Math.max(0.5, Math.min(3, rate));
            if (on && this.a.paused) { const r = this.a.play(); if (r && r.catch) r.catch(() => {}); } else if (!on && !this.a.paused) this.a.pause(); } catch (e) { /* no audio here */ } },
        stop() { if (this.a && !this.a.paused) this.a.pause(); } };
      return ctl;
    },
  };
})();
