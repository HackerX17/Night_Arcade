// Night Arcade HQ page setup. Load first: <script src="../kit/hqgfx.js" data-game="<id>"></script>
// It stands in for the arcade's graphics switch (same NAGFX functions, so a game's page works unchanged), and adds:
//  - saves of its own: every saved key is kept under "hq." so HQ never overwrites the regular game's progress
//    (the first time, HQ starts from the regular game's saves, which it only reads);
//  - the 3D look by default, with the Original still one tap away;
//  - Picture and reading settings shared by every HQ game: quality, effects, calm motion, larger text, high contrast.
(function () {
  var me = document.currentScript, id = (me && me.getAttribute('data-game')) || 'game';

  // ---------- saves of its own ----------
  var LS = null; try { LS = window.localStorage; } catch (e) { LS = null; }
  if (LS && window.Storage) {
    var P = Storage.prototype, g0 = P.getItem, s0 = P.setItem, r0 = P.removeItem;
    var own = function (k) { k = String(k); return k.indexOf('na.hq') === 0 || k.indexOf('hq.') === 0 ? k : 'hq.' + k; };
    P.getItem = function (k) { if (this !== LS) return g0.call(this, k); var v = g0.call(this, own(k)); return v === null ? g0.call(this, k) : v; };
    P.setItem = function (k, v) { if (this !== LS) return s0.call(this, k, v); return s0.call(this, own(k), v); };
    P.removeItem = function (k) { if (this !== LS) return r0.call(this, k); return r0.call(this, own(k)); };
  }
  var get = function (k) { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  var put = function (k, v) { try { if (LS) LS.setItem(k, v); } catch (e) { /* storage blocked: settings last for this visit */ } };

  // ---------- Picture and reading settings (one set for every HQ game) ----------
  var prefs = { quality: 'auto', fx: 'full', calm: false, big: false, hc: false };
  try { var sp = JSON.parse(get('na.hq.prefs') || '{}'); for (var k in prefs) if (k in sp) prefs[k] = sp[k]; } catch (e) { /* defaults */ }
  var sysCalm = false; try { sysCalm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* none */ }
  var subs = [];
  var NAHQ = window.NAHQ = {
    id: id, prefs: prefs,
    on: function (fn) { subs.push(fn); },
    set: function (k, v) { prefs[k] = v; put('na.hq.prefs', JSON.stringify(prefs)); classes(); subs.forEach(function (f) { try { f(prefs, k); } catch (e) { /* a listener's problem stays its own */ } }); },
  };
  function classes() { var h = document.documentElement; h.classList.toggle('hq-big', !!prefs.big); h.classList.toggle('hq-hc', !!prefs.hc); h.classList.add('hq'); floorAll(); }

  // ---------- readable text everywhere ----------
  // Every piece of menu and HUD text is at least 11px, and at least 14px with Larger text on. The games size their own
  // labels, some as small as 8px, so this checks what the browser actually draws and lifts only what is too small.
  // Text drawn inside the game's canvas keeps its own sizes.
  var fsMarked = [], fsQueue = new Set(), fsTimer = 0, fsMin = 0;
  var SKIP = { CANVAS: 1, SCRIPT: 1, STYLE: 1, svg: 1, SVG: 1, NOSCRIPT: 1, TEMPLATE: 1, IMG: 1, VIDEO: 1, AUDIO: 1 };
  function ownText(el) { for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && /\S/.test(c.nodeValue)) return true; return false; }
  function floorEl(el) {
    if (!el || el.nodeType !== 1 || SKIP[el.tagName] || el.closest('.hq-dlg, svg')) return;
    if (el.hasAttribute('data-hq-fs')) return;
    if (!ownText(el)) return;
    var cs; try { cs = getComputedStyle(el); } catch (e) { return; }
    var px = parseFloat(cs.fontSize); if (!(px > 0) || px >= fsMin) return;
    el.setAttribute('data-hq-fs', el.style.fontSize || ''); el.style.fontSize = fsMin + 'px'; fsMarked.push(el);
  }
  function floorTree(root) { if (!root || root.nodeType !== 1) return; floorEl(root); var all = root.getElementsByTagName('*'); for (var i = 0; i < all.length; i++) floorEl(all[i]); }
  function floorAll() {
    if (!document.body) return;
    for (var i = 0; i < fsMarked.length; i++) { var el = fsMarked[i]; el.style.fontSize = el.getAttribute('data-hq-fs') || ''; el.removeAttribute('data-hq-fs'); }
    fsMarked = []; fsMin = prefs.big ? 14 : 11; floorTree(document.body);
  }
  function floorSoon() { if (fsTimer) return; fsTimer = setTimeout(function () { fsTimer = 0; var q = Array.from(fsQueue); fsQueue.clear(); q.forEach(function (n) { if (n.isConnected) floorTree(n); }); }, 300); }
  function floorWatch() {
    floorAll();
    try { new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var t = ms[i].target; fsQueue.add(t.nodeType === 1 ? t : t.parentElement); } floorSoon(); }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) { /* older browsers: the first pass still ran */ }
    var rz = 0; addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(floorAll, 400); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', floorWatch); else setTimeout(floorWatch, 0);
  // keyboard and screen-reader players land on the pause menu's Resume button when a game pauses, and focus is let go
  // (not parked on a button that Space or Enter would press mid-game) when it closes
  function shownEl(el) { if (!el || el.hidden || el.closest('[hidden]') || el.getAttribute('aria-hidden') === 'true') return false; var cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; }
  function pauseFocus() {
    ['pauseMenu', 'sPause'].forEach(function (id) {
      var el = document.getElementById(id); if (!el || el.__hqpf) return; el.__hqpf = 1; var was = shownEl(el);
      new MutationObserver(function () {
        var now = shownEl(el);
        if (now && !was) setTimeout(function () {
          if (!shownEl(el) || el.contains(document.activeElement)) return;
          var bs = [].slice.call(el.querySelectorAll('button, a[href]')).filter(function (b) { return !b.disabled && shownEl(b); });
          var b = bs.filter(function (x) { return /resume|continue|keep (playing|going)|back to (the )?(game|race|run|street)/i.test(x.textContent); })[0] || bs[0];
          if (b) try { b.focus({ preventScroll: true }); } catch (e) {}
        }, 60);
        if (!now && was && el.contains(document.activeElement)) document.activeElement.blur();
        was = now;
      }).observe(el, { attributes: true, attributeFilter: ['hidden', 'class', 'style', 'aria-hidden'] });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pauseFocus); else setTimeout(pauseFocus, 0);
  classes();
  // calm motion: the games already turn off shake, flashes and fast camera moves when ARCADE_CALM is set
  var calmV = false;
  try { Object.defineProperty(window, 'ARCADE_CALM', { configurable: true, get: function () { return calmV || !!prefs.calm || sysCalm; }, set: function (v) { calmV = !!v; } }); } catch (e) { /* older browsers */ }

  // ---------- the graphics switch ----------
  var KEY = 'na.gfx.' + id, mode = '3d';
  try { var q = new URLSearchParams(location.search).get('gfx'); if (q === '3d' || q === 'orig') { mode = q; put(KEY, q); } else mode = (LS && g0 ? g0.call(LS, 'hq.' + KEY) : null) || '3d'; } catch (e) { /* default */ }
  if (mode !== 'orig') mode = '3d';
  // On the Night Arcade site this page sits at hq/<game>/ beside the regular game at <game>/, so the switch
  // offers all three versions: Original and 3D open the regular game in that look, HQ is this page.
  var siteURL = null, siteHome = null;
  try {
    var src = new URL(me.src), hqRoot = new URL('../', src), here = new URL(location.href);
    if (/\/hq\/kit\/hqgfx\.js$/.test(src.pathname) && here.origin === hqRoot.origin && here.pathname.indexOf(hqRoot.pathname) === 0) {
      var rel = here.pathname.slice(hqRoot.pathname.length);
      if (rel && rel.split('/')[0] !== 'kit') { here.searchParams.delete('gfx'); siteHome = new URL('../', hqRoot).href; siteURL = siteHome + rel + here.search; }
    }
  } catch (e) { siteURL = null; }
  if (siteURL) mode = '3d';
  document.documentElement.setAttribute('data-gfx', mode);

  var CSS =
    '.gfx-switch{display:inline-flex;align-items:center;gap:10px;font:800 12px/1 Jost,"Avenir Next","Segoe UI",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#cfd6f5;pointer-events:auto}' +
    '.gfx-switch .gfx-pill{display:inline-flex;padding:3px;border-radius:999px;background:rgba(5,6,15,.85);border:1px solid rgba(238,242,255,.18)}' +
    '.gfx-switch button,.hq-pic{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:#b9c2e8;font:inherit;letter-spacing:.12em;padding:9px 14px;border-radius:999px;cursor:pointer;min-height:44px;min-width:48px;touch-action:manipulation}' +
    '.gfx-switch button[aria-pressed="true"]{background:linear-gradient(90deg,#3ff0ff,#9fb4ff 55%,#ff3fa4);color:#05060f}' +
    '.gfx-switch button:focus-visible,.hq-pic:focus-visible,.hq-dlg button:focus-visible{outline:2px solid #3ff0ff;outline-offset:2px}' +
    '.hq-pic{background:rgba(5,6,15,.85);border:1px solid rgba(238,242,255,.18);color:#eef2ff;font:800 12px/1 Jost,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}' +
    '.gfx-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 12px;max-width:100%}' +
    '.gfx-switch.gfx-compact .gfx-pill{padding:2px}.gfx-switch.gfx-compact button{min-height:40px;padding:7px 12px}' +
    '@media (max-width:540px){.gfx-row{gap:8px}.gfx-switch.gfx-compact .gfx-label{display:none}.gfx-switch.gfx-compact button,.hq-pic{padding:7px 9px;min-width:40px;font-size:11px;letter-spacing:.06em}}' +
    '.gfx-note{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:99999;max-width:min(92vw,520px);text-align:center;padding:10px 16px;border-radius:18px;background:rgba(5,6,15,.92);border:1px solid rgba(238,242,255,.2);color:#eef2ff;font:600 13px/1.3 Jost,system-ui,sans-serif;pointer-events:none}' +
    // the HQ badge beside each game's name
    '.hq-badge{display:inline-block;vertical-align:middle;margin:0 0 0 .4em;padding:4px 10px 3px;border-radius:999px;font:800 clamp(11px,1.9vh,14px)/1 Jost,system-ui,sans-serif;letter-spacing:.3em;text-indent:.3em;color:#05060f;background:linear-gradient(90deg,#3ff0ff,#9fb4ff 55%,#ff3fa4);box-shadow:0 0 14px rgba(63,240,255,.4);text-shadow:none;-webkit-text-fill-color:#05060f;font-style:normal}' +
    // the settings sheet
    '.hq-dlg{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,4,10,.72);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font:500 15px/1.35 Jost,"Avenir Next","Segoe UI",system-ui,sans-serif;color:#eef2ff}' +
    '.hq-dlg[hidden]{display:none}' +
    '.hq-dlg .sheet{width:min(560px,100%);max-height:calc(100% - 8px);overflow:auto;padding:18px 18px 16px;border-radius:20px;background:linear-gradient(180deg,#0d1430,#070a18);border:1px solid rgba(238,242,255,.16);box-shadow:0 20px 60px rgba(0,0,0,.6)}' +
    '.hq-dlg h2{margin:0 0 4px;font:800 18px/1.2 Jost,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}' +
    '.hq-dlg p.lead{margin:0 0 12px;color:#b9c2e8;font-size:14px}' +
    '.hq-dlg .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}' +
    '.hq-dlg .grid button{appearance:none;text-align:left;min-height:56px;padding:10px 12px;border-radius:14px;border:1px solid rgba(238,242,255,.18);background:rgba(20,26,46,.8);color:#eef2ff;font:700 14px/1.2 Jost,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}' +
    '.hq-dlg .grid button small{display:block;margin-top:3px;font-weight:500;font-size:13px;color:#9fe9ff}' +
    '.hq-dlg .grid button[aria-pressed="true"]{border-color:#3ff0ff;box-shadow:inset 0 0 0 1px #3ff0ff}' +
    '.hq-dlg .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}' +
    '.hq-dlg .row button{appearance:none;min-height:46px;padding:10px 18px;border-radius:999px;border:1px solid rgba(238,242,255,.22);background:rgba(20,26,46,.9);color:#eef2ff;font:800 13px/1 Jost,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}' +
    '.hq-dlg .row button.go{background:linear-gradient(90deg,#3ff0ff,#9fb4ff);color:#05060f;border:0}' +
    '.hq-dlg .note{margin:10px 0 0;font-size:13px;color:#ffc94a}' +
    // larger text: menu and help text one step up (the game's canvas keeps its own sizes)
    'html.hq-big :is(p,small,li,label,dd,dt,.how,.hint,.sub,.desc,.note,.tip){font-size:max(calc(1em + 2px),14px)!important;line-height:1.4!important}' +
    'html.hq-big :is(button,.cta,.mode,.pick){font-size:max(1.06em,14px)}' +
    // high contrast: solid panels, white text, clear outlines on everything you can press
    'html.hq-hc :is(.overlay,.panel,.card,.sheet,.modal,[role="dialog"]){background-color:rgba(0,0,0,.94)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
    'html.hq-hc :is(p,small,li,label,dd,dt,span,.how,.hint,.sub,.desc){color:#fff!important;text-shadow:0 1px 2px #000!important}' +
    'html.hq-hc :is(button,.cta,.mode,.pick,a){outline:2px solid rgba(255,255,255,.85);outline-offset:1px}' +
    'html.hq-hc :is(button,.cta,.mode,.pick)[aria-pressed="true"]{outline:3px solid #ffd23f}';
  function css() { if (document.getElementById('gfx-css')) return; var s = document.createElement('style'); s.id = 'gfx-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }
  var stop = function (e) { e.stopPropagation(); };
  var guard = function (el) { ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup'].forEach(function (t) { el.addEventListener(t, stop); }); };

  // ---------- the settings sheet ----------
  var dlg = null, lastFocus = null, startTier = prefs.quality;
  var QN = { auto: 'Automatic', high: 'High', medium: 'Medium', low: 'Low' };
  function paint() {
    if (!dlg) return;
    var set = function (sel, label, on) { var b = dlg.querySelector(sel); b.querySelector('small').textContent = label; b.setAttribute('aria-pressed', String(!!on)); };
    set('[data-hq="quality"]', QN[prefs.quality] || 'Automatic', prefs.quality !== 'auto');
    set('[data-hq="fx"]', prefs.fx === 'soft' ? 'Softer glow and flashes' : 'Full', prefs.fx === 'full');
    set('[data-hq="calm"]', sysCalm ? 'Calm (your device asks for less motion)' : prefs.calm ? 'Calm: no shake or flashes' : 'Full', prefs.calm || sysCalm);
    set('[data-hq="big"]', prefs.big ? 'Larger' : 'Standard', prefs.big);
    set('[data-hq="hc"]', prefs.hc ? 'High' : 'Standard', prefs.hc);
    dlg.querySelector('.note').hidden = prefs.quality === startTier || api.mode !== '3d';
    dlg.querySelector('[data-hq-restart]').hidden = dlg.querySelector('.note').hidden;
  }
  function build() {
    css(); dlg = document.createElement('div'); dlg.className = 'hq-dlg'; dlg.hidden = true;
    dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'hqDlgTitle');
    dlg.innerHTML = '<div class="sheet"><h2 id="hqDlgTitle">Picture and reading</h2><p class="lead">These settings are shared by every Night Arcade HQ game.</p>' +
      '<div class="grid">' +
      '<button type="button" data-hq="quality">Quality<small></small></button>' +
      '<button type="button" data-hq="fx">Effects<small></small></button>' +
      '<button type="button" data-hq="calm">Motion<small></small></button>' +
      '<button type="button" data-hq="big">Text size<small></small></button>' +
      '<button type="button" data-hq="hc">Contrast<small></small></button>' +
      '</div><p class="note" hidden>The new quality takes effect when the game restarts.</p>' +
      '<div class="row"><button type="button" data-hq-restart hidden>Restart now</button><button type="button" class="go" data-hq-close>Done</button></div></div>';
    guard(dlg);
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) { if (e.target === dlg) close(); return; }
      e.preventDefault(); var k = b.getAttribute('data-hq');
      if (k === 'quality') { var L = ['auto', 'high', 'medium', 'low']; NAHQ.set('quality', L[(L.indexOf(prefs.quality) + 1) % 4]); }
      else if (k === 'fx') NAHQ.set('fx', prefs.fx === 'full' ? 'soft' : 'full');
      else if (k === 'calm') NAHQ.set('calm', !prefs.calm);
      else if (k === 'big') NAHQ.set('big', !prefs.big);
      else if (k === 'hc') NAHQ.set('hc', !prefs.hc);
      else if (b.hasAttribute('data-hq-restart')) { location.reload(); return; }
      else if (b.hasAttribute('data-hq-close')) { close(); return; }
      paint();
    });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(dlg.querySelectorAll('button'), function (x) { return !x.hidden; }); if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    document.body.appendChild(dlg);
  }
  function open() { if (!dlg) build(); lastFocus = document.activeElement; dlg.hidden = false; paint(); var f = dlg.querySelector('button'); if (f) f.focus(); }
  function close() { if (!dlg) return; dlg.hidden = true; if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ } }
  NAHQ.open = open; NAHQ.close = close;

  // the HQ badge goes beside the game's name on its menu, once the page is there
  function badge() {
    var h = document.querySelector('#menu h1, .overlay h1, h1'); if (!h || h.querySelector('.hq-badge')) return;
    var b = document.createElement('span'); b.className = 'hq-badge'; b.textContent = 'HQ'; b.setAttribute('aria-label', 'H Q edition'); h.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { css(); badge(); }); else { css(); badge(); }

  function picBtn() {
    var pic = document.createElement('button'); pic.type = 'button'; pic.className = 'hq-pic'; pic.textContent = 'Picture'; pic.setAttribute('aria-label', 'Picture and reading settings'); pic.setAttribute('aria-haspopup', 'dialog');
    guard(pic); pic.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); open(); }); return pic;
  }
  var api = {
    id: id, mode: mode, is3D: mode === '3d', hq: true,
    site: !!siteURL,
    set: function (m) {
      if (siteURL) {
        if (m === 'orig' || m === '3d') location.replace(siteURL + (siteURL.indexOf('?') < 0 ? '?' : '&') + 'gfx=' + m);
        return;
      }
      if (m !== '3d') m = 'orig'; if (m === api.mode) return; put(KEY, m);
      try { var u = new URL(location.href); if (u.searchParams.has('gfx')) { u.searchParams.delete('gfx'); location.replace(u.href); return; } } catch (e) { /* plain reload */ }
      location.reload();
    },
    mount: function (where, opts) {
      css(); opts = opts || {};
      var host = typeof where === 'string' ? document.querySelector(where) : where; if (!host) return null;
      var w = document.createElement('div'); w.className = 'gfx-switch' + (opts.className ? ' ' + opts.className : '');
      var label = opts.label === undefined ? 'Graphics' : opts.label;
      w.innerHTML = (label ? '<span class="gfx-label">' + label + '</span>' : '') + '<span class="gfx-pill" role="group" aria-label="Graphics">' + (siteURL
        ? '<button type="button" data-gfx="orig">Original</button><button type="button" data-gfx="3d">3D</button><button type="button" data-gfx="hq" aria-label="H Q edition">HQ</button>'
        : '<button type="button" data-gfx="orig">Original</button><button type="button" data-gfx="3d">HQ 3D</button>') + '</span>';
      guard(w);
      Array.prototype.forEach.call(w.querySelectorAll('button'), function (b) {
        var g = b.getAttribute('data-gfx');
        b.setAttribute('aria-pressed', String(siteURL ? g === 'hq' : g === api.mode));
        b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); api.set(b.getAttribute('data-gfx')); });
      });
      // a game that puts the switch in its menu on its own (not in the Music row) still gets the Picture button beside it
      if (!opts.row) { var pb = picBtn(); pb.style.marginLeft = '8px'; w.appendChild(pb); }
      host.appendChild(w); return w;
    },
    // the switch and a Picture button share the row of the menu's Music & sound button, so the menu grows no taller
    mountRow: function (where, opts) {
      var host = typeof where === 'string' ? document.querySelector(where) : where; if (!host) return null;
      opts = opts || {}; opts.row = true;
      var w = api.mount(host, opts); if (!w) return null;
      var pic = picBtn();
      var mus = host.querySelector('.cta[data-am-open], button.music[data-am-open]') || host.querySelector('button[data-am-open]');
      var row = document.createElement('div'); row.className = 'gfx-row';
      if (mus) { mus.parentNode.insertBefore(row, mus); row.appendChild(mus); } else host.appendChild(row);
      row.appendChild(w); row.appendChild(pic); w.classList.add('gfx-compact');
      badge(); return w;
    },
    note: function (text, ms) { css(); var n = document.createElement('div'); n.className = 'gfx-note'; n.setAttribute('role', 'status'); n.textContent = text; document.body.appendChild(n); setTimeout(function () { n.remove(); }, ms || 4500); },
    // for games that are 3D at heart (no flat drawing to fall back on): when the browser offers no WebGL at all, say so
    // plainly instead of leaving a frozen title screen, and keep a way back to the arcade
    noWebGL: function (name) {
      css(); if (document.getElementById('hqNoGL')) return;
      var d = document.createElement('div'); d.id = 'hqNoGL'; d.className = 'hq-dlg'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'hqNoGLt');
      var home = siteURL ? siteHome : null;
      d.innerHTML = '<div class="sheet"><h2 id="hqNoGLt"></h2><p class="lead"></p><p class="lead"></p><div class="row">' + (home ? '<a class="go" style="display:inline-flex;align-items:center;min-height:46px;padding:10px 18px;border-radius:999px;background:linear-gradient(90deg,#3ff0ff,#9fb4ff);color:#05060f;font:800 13px/1 Jost,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;text-decoration:none">Back to Night Arcade</a>' : '') + '<button type="button">Try again</button></div></div>';
      d.querySelector('h2').textContent = name + ' needs WebGL';
      var ps = d.querySelectorAll('p'); ps[0].textContent = 'This browser has WebGL turned off or doesn\u2019t offer it, so the game can\u2019t draw its world.'; ps[1].textContent = 'Turning on hardware acceleration in the browser\u2019s settings, or opening the game in another browser, usually fixes it.';
      if (home) d.querySelector('a').href = home;
      d.querySelector('button').addEventListener('click', function () { location.reload(); });
      (document.body || document.documentElement).appendChild(d); var f = d.querySelector('a, button'); if (f) f.focus();
      var l = document.getElementById('loading'); if (l) l.hidden = true;
    },
    fallback: function (why) { api.is3D = false; api.failed = why || true; document.documentElement.setAttribute('data-gfx', 'orig'); if (api.fbNoted) return; api.fbNoted = true; var seen = false; try { seen = sessionStorage.getItem('hq.noGL2') === '1'; sessionStorage.setItem('hq.noGL2', '1'); } catch (e) {} if (!seen) api.note('HQ 3D needs WebGL 2, which this device doesn’t offer, so this is the Original look.'); },   // say it once, not again over the flippers when play starts
  };
  window.NAGFX = api;
})();
