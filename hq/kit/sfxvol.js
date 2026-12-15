// HQ editions: an "Effects volume" slider beside the Sound effects switch in the Music & sound panel.
// Game sound effects get one shared gain: every AudioContext the game makes sends its sound through it.
// The music player keeps the browser's own AudioContext (window.HQNativeAC), so music has its own volume as before.
// Games that play effects with <audio> elements multiply by window.HQSfxGain().
(function () {
  if (window.HQSfxGain) return;
  var KEY = 'hq.sfxv', v = 1;
  try { var s = localStorage.getItem(KEY); if (s !== null && !isNaN(+s)) v = Math.max(0, Math.min(1, +s)); } catch (e) {}
  var gain = function () { return v * v; };   // a square curve, so the low end of the slider is usable
  window.HQSfxGain = gain;
  var outs = [];
  var N = window.AudioContext;
  if (N && !window.HQNativeAC) {
    window.HQNativeAC = N;
    try {
      var C = class extends N {
        constructor(o) {
          super(o);
          try { var g = this.createGain(); g.gain.value = gain(); g.connect(super.destination); this.__hqOut = g; outs.push(g); } catch (e) {}
        }
        get destination() { return this.__hqOut || super.destination; }
      };
      window.AudioContext = C;
    } catch (e) { window.AudioContext = N; }
  }
  function set(x) {
    v = Math.max(0, Math.min(1, x)); try { localStorage.setItem(KEY, String(v)); } catch (e) {}
    for (var i = 0; i < outs.length; i++) { var g = outs[i]; try { g.gain.setTargetAtTime(gain(), g.context.currentTime, 0.02); } catch (e) { g.gain.value = gain(); } }
  }
  function ui() {
    var fx = document.querySelector('#am-root .am-fx'); if (!fx || document.getElementById('hq-sfxv')) return;
    var row = document.createElement('div'); row.className = 'am-fx hq-sfxv';
    row.innerHTML = '<label for="hq-sfxv" id="hq-sfxv-l">Effects volume</label><span class="am-vol" style="max-width:200px"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 5V4L8 9zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg><input type="range" id="hq-sfxv" min="0" max="100" step="1"></span>';
    fx.parentNode.insertBefore(row, fx.nextSibling);
    var r = row.querySelector('input'); r.value = Math.round(v * 100);
    r.setAttribute('aria-valuetext', r.value + '%');
    r.addEventListener('input', function () { set(r.value / 100); r.setAttribute('aria-valuetext', r.value + '%'); });
    var sw = document.getElementById('am-sfx');
    var sync = function () { var on = !sw || sw.getAttribute('aria-checked') !== 'false'; r.disabled = !on; row.style.opacity = on ? '' : '.55'; };
    sync(); if (sw) new MutationObserver(sync).observe(sw, { attributes: true, attributeFilter: ['aria-checked'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else setTimeout(ui, 0);
})();
