// Shiftwing: menus, HUD, controls, sound and the game loop. The same file runs the regular page (Original or 3D look)
// and the HQ page (body data-edition="hq").
import * as sim from "./sim.js";

const HQPAGE = document.body.dataset.edition === "hq";
const GFX = window.NAGFX || { is3D: true, mountRow() {}, fallback() {} };
let look = GFX.is3D ? (HQPAGE ? "hq" : "3d") : "orig";
const $ = (id) => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem("shift-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("shift-" + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } } };
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (TOUCH) document.body.classList.add("touch");
const SFX = (id, g = 1, r = 1) => { if (window.NASFX) window.NASFX.play(id, g, r); };
const MUSIC = () => window.ArcadeSound;
if (MUSIC()) MUSIC().style("progressive");

// ---------- the page ----------
const ICON_MUSIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.5l12-2.5v12.5a3 3 0 1 1-2-2.83V7.1L9 8.8z"/></svg>';
const ICONS = [   // Chrome, Tide, Frost, Ember
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 21 19H3z"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C9 7 6 10.4 6 14a6 6 0 0 0 12 0c0-3.6-3-7-6-11.5z"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 2h2v5.1l2.6-1.5 1 1.7L13 9.4v1.9l1.7-1 1 1.7-1.7 1 1.7 1-1 1.7-1.7-1v1.9l3.6 2.1-1 1.7L13 18.9V22h-2v-3.1l-2.6 1.5-1-1.7L11 16.6v-1.9l-1.7 1-1-1.7 1.7-1-1.7-1 1-1.7 1.7 1V9.4L7.4 7.3l1-1.7L11 7.1z"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2c.6 3.4 4.5 5.6 4.5 10.5A5 5 0 0 1 12 18a5 5 0 0 1-5-5c0-2.3 1.2-3.7 2.3-4.8.2 1.6.9 2.6 2 3.1-.6-3.4 0-6.3 1.2-9.3zM12 22a3 3 0 0 1-3-3c0-1.4 1-2.4 2-3.2.1 1 .6 1.6 1.3 2 .2-1.2.7-2 1.4-2.8.8 1 1.3 2.3 1.3 4A3 3 0 0 1 12 22z"/></svg>',
];
const formBtns = sim.FORMS.map((f, i) => `<button class="fbtn" data-form="${i}" style="--c:${f.col}" aria-label="${f.name} form (key ${f.key})" aria-pressed="${i === 0}">${ICONS[i]}<kbd>${f.key}</kbd></button>`).join("");
$("ui").innerHTML = `
<div id="frost" aria-hidden="true"></div><div id="heat" aria-hidden="true"></div>
<div id="hud" hidden>
  <canvas id="ring" aria-hidden="true"></canvas>
  <div id="compass" aria-hidden="true"><canvas id="cmp" width="440" height="46"></canvas></div>
  <div id="hForm" class="pill"><b id="fName">Chrome</b><div class="brow"><div id="hBoost"><i id="bFill"></i></div><span id="hChain">×1</span></div><span class="lbl">Boost</span></div>
  <div id="hTime" class="pill"><b id="tVal">0:00.00</b><span id="hGate">GATE 0/${sim.NGATES}</span><span id="hScore">0</span></div>
  <div id="hSpeed"><div class="row"><span class="lbl" id="sMach">MACH 0.00</span><span class="lbl" id="sAlt">ALT 0 m</span></div><div class="pill srow"><div id="sBar"><i id="sFill"></i></div><b id="sVal">0<small>km/h</small></b></div></div>
  <div id="mapBox" class="pill"><canvas id="map" width="272" height="272" aria-hidden="true"></canvas></div>
</div>
<div id="forms" hidden role="group" aria-label="Forms">${formBtns}</div>
<div id="touch" hidden><div id="stickZone"></div><div id="knob"><i></i></div><span id="stickHint">Drag to fly: left, right, up and down</span>
  <button class="tbtn" id="boostBtn" aria-label="Boost (hold)">Boost</button></div>
<div id="toast" role="status" aria-live="polite"></div>
<div id="pop" aria-hidden="true"><b id="popB"></b><small id="popS"></small></div>
<div id="banner" aria-hidden="true"></div>
<div class="hbtns"><button class="iconbtn" data-am-open aria-label="Music and sound">${ICON_MUSIC}</button>
  <button class="iconbtn" id="pauseBtn" aria-label="Pause" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg></button></div>
<div class="overlay" id="menu">
  <h1 class="logo">SHIFT<em>WING</em></h1>
  <p class="tag">Fly a ray-winged jet low through the Four Reaches: the Glass Sea, Falls Fjord, Rime Canyon and the Cinder Rift. Shift between four forms to match each gate and to fly through what would stop anything else.</p>
  <div class="formrow">${sim.FORMS.map((f, i) => `<span style="--c:${f.col}">${ICONS[i]}<b>${f.name}</b>${f.hint}</span>`).join("")}</div>
  <p class="optlbl">Difficulty</p>
  <div class="opts" role="group" aria-label="Difficulty" id="lvlRow">
    <button class="pick" data-lvl="easy">Easy<small>Wide gates, fewer hazards</small></button><button class="pick" data-lvl="normal">Normal<small>The full course</small></button><button class="pick" data-lvl="hard">Hard<small>Faster, tighter, busier</small></button>
  </div>
  <div class="opts"><button class="pick" id="invBtn" aria-pressed="false">Invert up and down<small>Pull back to climb, like a pilot</small></button></div>
  <div class="ctarow"><button class="cta" id="playBtn">Take off</button></div>
  <p class="sub" id="bestLine"></p>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button>
  <p class="how" id="how"></p>
</div>
<div class="overlay result" id="pauseMenu" hidden><h2>Paused</h2>
  <button class="cta" id="resume">Keep flying</button><button class="cta ghost" id="restart">Restart the run</button><button class="cta ghost" id="quit">Main menu</button>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button></div>
<div class="overlay result" id="result" hidden>
  <h2 id="resTitle">Through the Four Reaches</h2><p class="big" id="resBig">0:00.00</p><p id="resMedal"></p><p class="newbest" id="resBest" hidden>NEW BEST</p>
  <dl class="stats" id="resStats"></dl><p class="sub" id="resTip"></p>
  <div class="ctarow"><button class="cta" id="again">Fly it again</button><button class="cta ghost" id="resMenu">Main menu</button></div>
</div>`;
$("how").textContent = TOUCH
  ? "Drag anywhere to fly. Tap a form button to shift, hold Boost for speed. Fly through each gate in the form of its colour to build your multiplier; a missed gate costs two seconds."
  : "Fly with the arrow keys or WASD. Shift forms with 1 to 4 (or Q and E), boost with Space, pause with Escape. Fly through each gate in the form of its colour to build your multiplier; a missed gate costs two seconds. A controller works too.";
GFX.mountRow($("menu"));

// ---------- renderer ----------
const course = sim.buildCourse();
let R = null;
const flatCanvas = document.createElement("canvas"); flatCanvas.id = "flat"; flatCanvas.setAttribute("aria-hidden", "true"); document.body.prepend(flatCanvas);
async function makeRenderer() {
  if (look !== "orig") {
    try {
      const [{ createWorld }, { loadModel }] = await Promise.all([import("./world3d.js"), import("./craft.js")]);
      const model = await loadModel();
      R = createWorld({ edition: look === "hq" ? "hq" : "3d", before: flatCanvas, course, model }); flatCanvas.hidden = true; return;
    } catch (e) { console.info("3D unavailable here, playing the Original look:", e && e.message); GFX.fallback(e && e.message); look = "orig"; }
  }
  const { createFlat } = await import("./flat.js"); R = createFlat({ canvas: flatCanvas, course });
}

// ---------- state ----------
let level = store.get("level", "normal"), invert = store.get("invert", false), G = null, demo = null, demoBot = null, mode = "menu", acc = 0, last = 0, lastReach = "";
const best = store.get("best", {});
function refreshMenu() {
  for (const b of document.querySelectorAll("[data-lvl]")) b.setAttribute("aria-pressed", String(b.dataset.lvl === level));
  $("invBtn").setAttribute("aria-pressed", String(invert));
  const b = best[level], L = sim.LEVELS[level];
  $("bestLine").textContent = b ? `Best on ${L.name}: ${sim.fmtTime(b.t)}${b.m ? " · " + b.m + " medal" : ""} · ${b.score.toLocaleString()} points` : `Medals on ${L.name}: gold under ${sim.fmtTime(L.medals[2])}`;
}
for (const b of document.querySelectorAll("[data-lvl]")) b.addEventListener("click", () => { level = b.dataset.lvl; store.set("level", level); refreshMenu(); SFX("select-item", 0.6); });
$("invBtn").addEventListener("click", () => { invert = !invert; store.set("invert", invert); refreshMenu(); SFX("click-soft-tap", 0.5); });

function newDemo() { demo = sim.newRun({ level: "easy", course }); demo.state = "run"; demo.count = 0; demo.craft.v = demo.L.cruise; demoBot = { skill: 1 }; if (R) R.prebuild(demo); }
// for testing: ?autopilot flies the run with the demo pilot; &skip=<metres> starts further along the course
const QS = new URLSearchParams(location.search), AUTO = QS.has("autopilot") ? { skill: 1 } : null, SKIP = +QS.get("skip") || 0;
function start() {
  G = sim.newRun({ level, course }); lastReach = ""; acc = 0;
  if (SKIP > 0) { G.craft.s = SKIP; G.next = G.gates.findIndex((g) => g.s > SKIP); if (G.next < 0) G.next = G.gates.length; for (const h of G.hz) if (h.s < SKIP) h.done = true; G.state = "run"; G.count = 0; G.craft.v = G.L.cruise; }
  R.prebuild(G); mode = "play"; show(null); $("hud").hidden = false; $("pauseBtn").hidden = false; $("touch").hidden = !TOUCH; $("forms").hidden = false;
  banner("3"); SFX("select-item", 0.8); if (MUSIC()) MUSIC().play && MUSIC().play();
  jet.set(0.001, 1); wind.set(0.001, 1); setForm(0);
}
function show(id) { for (const o of ["menu", "pauseMenu", "result"]) $(o).hidden = o !== id; }
function hideHud() { $("hud").hidden = true; $("pauseBtn").hidden = true; $("touch").hidden = true; $("forms").hidden = true; $("frost").style.opacity = 0; $("heat").style.opacity = 0; }
function toMenu() { mode = "menu"; G = null; show("menu"); hideHud(); newDemo(); refreshMenu(); jet.set(0, 1); wind.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
function pause() { if (mode !== "play") return; mode = "pause"; show("pauseMenu"); jet.set(0, 1); wind.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
function resume() { if (mode !== "pause") return; mode = "play"; show(null); last = performance.now(); if (MUSIC() && MUSIC().play) MUSIC().play(); }
$("playBtn").addEventListener("click", start); $("again").addEventListener("click", start); $("resMenu").addEventListener("click", toMenu);
$("resume").addEventListener("click", resume); $("restart").addEventListener("click", start); $("quit").addEventListener("click", toMenu); $("pauseBtn").addEventListener("click", pause);
addEventListener("arcademusicpanel", pause); document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

// ---------- controls ----------
function wantForm(i) { if (G && mode === "play") G.input.form = (i + 4) % 4; }
function setForm(i) { for (const b of document.querySelectorAll(".fbtn")) b.setAttribute("aria-pressed", String(+b.dataset.form === i)); const F = sim.FORMS[i]; $("fName").textContent = F.name; document.documentElement.style.setProperty("--fc", F.col); }
for (const b of document.querySelectorAll(".fbtn")) b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); wantForm(+b.dataset.form); });
const keys = new Set();
addEventListener("keydown", (e) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code) && mode === "play") e.preventDefault();
  if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) { if (mode === "play") pause(); else if (mode === "pause") resume(); return; }
  if ((e.code === "Enter" || e.code === "Space") && mode === "menu" && document.activeElement === document.body) { start(); return; }
  if (mode === "play" && !e.repeat) {
    const d = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[e.code];
    if (d !== undefined) wantForm(d); else if (e.code === "KeyQ") wantForm(G.craft.form - 1); else if (e.code === "KeyE") wantForm(G.craft.form + 1);
  }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
let tsx = 0, tsy = 0, touchId = null, tx0 = 0, ty0 = 0, boostT = false;
const zone = $("stickZone"), knob = $("knob");
zone.addEventListener("pointerdown", (e) => { touchId = e.pointerId; tx0 = e.clientX; ty0 = e.clientY; zone.setPointerCapture(e.pointerId); $("stickHint").style.opacity = 0; knob.style.display = "block"; knob.style.left = tx0 + "px"; knob.style.top = ty0 + "px"; knob.firstChild.style.transform = ""; });
zone.addEventListener("pointermove", (e) => { if (e.pointerId !== touchId) return; const r = Math.max(50, Math.min(innerWidth, innerHeight) * 0.13), dx = e.clientX - tx0, dy = e.clientY - ty0;
  tsx = Math.max(-1, Math.min(1, dx / r)); tsy = Math.max(-1, Math.min(1, -dy / r)); knob.firstChild.style.transform = `translate(${tsx * 24}px, ${-tsy * 24}px)`; });
const endT = (e) => { if (e.pointerId !== touchId) return; touchId = null; tsx = tsy = 0; knob.style.display = "none"; }; zone.addEventListener("pointerup", endT); zone.addEventListener("pointercancel", endT);
{ const b = $("boostBtn"); b.addEventListener("pointerdown", (e) => { e.preventDefault(); boostT = true; b.classList.add("on"); }); for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, () => { boostT = false; b.classList.remove("on"); }); }
let padPrev = [];
function readPad() { const o = { x: 0, y: 0, boost: false, form: -1, cyc: 0 }; try { for (const p of navigator.getGamepads ? navigator.getGamepads() : []) { if (!p) continue; const x = p.axes[0] || 0, y = p.axes[1] || 0; if (Math.abs(x) > 0.12) o.x = x; if (Math.abs(y) > 0.12) o.y = -y;
  const pr = (i) => p.buttons[i] && p.buttons[i].pressed, was = (i) => padPrev[i];
  if (pr(0) || (p.buttons[7] && p.buttons[7].value > 0.3)) o.boost = true;
  if (pr(4) && !was(4)) o.cyc = -1; if (pr(5) && !was(5)) o.cyc = 1;
  for (const [b, f] of [[12, 0], [15, 1], [13, 2], [14, 3], [2, 1], [3, 0], [1, 3]]) if (pr(b) && !was(b)) o.form = f;
  padPrev = p.buttons.map((q) => q.pressed); } } catch (e) { /* no pads */ } return o; }
let kx = 0, ky = 0;
function input(dt) {
  const pad = readPad(), L = keys.has("ArrowLeft") || keys.has("KeyA"), Rr = keys.has("ArrowRight") || keys.has("KeyD"), U = keys.has("ArrowUp") || keys.has("KeyW"), D = keys.has("ArrowDown") || keys.has("KeyS");
  const txk = (Rr ? 1 : 0) - (L ? 1 : 0), tyk = (U ? 1 : 0) - (D ? 1 : 0);
  kx += (txk - kx) * Math.min(1, dt * (txk ? 6 : 10)); ky += (tyk - ky) * Math.min(1, dt * (tyk ? 6 : 10));
  const inv = invert ? -1 : 1;
  G.input.sx = Math.max(-1, Math.min(1, kx + tsx + pad.x)); G.input.sy = Math.max(-1, Math.min(1, (ky + tsy + pad.y) * inv));
  G.input.boost = keys.has("Space") || keys.has("ShiftLeft") || keys.has("ShiftRight") || boostT || pad.boost;
  if (pad.form >= 0) wantForm(pad.form); else if (pad.cyc) wantForm(G.craft.form + pad.cyc);
}
window.ArcadePad = { menuOnly: true };

// ---------- sound ----------
const NOP = { set() {}, stop() {} };
const jet = window.NASFX ? window.NASFX.loop("sw-jet") : NOP, wind = window.NASFX ? window.NASFX.loop("sw-wind") : NOP;
function sounds(evs) {
  for (const e of evs) {
    if (e.type === "shift") SFX("sw-shift", 0.8, [1, 1.15, 1.3, 0.85][e.form]);
    else if (e.type === "gate") { SFX("sw-gate", 0.8, e.match ? 0.9 + e.chain * 0.04 : 0.8); if (e.match && e.chain === 10) SFX("achievement", 0.5); }
    else if (e.type === "miss") SFX("error-soft-thud", 0.7);
    else if (e.type === "chainLost") SFX("warning-buzz", 0.35, 0.8);
    else if (e.type === "hit") { SFX("sw-hit", e.big ? 1 : 0.75, 0.9 + Math.random() * 0.2); try { navigator.vibrate && navigator.vibrate(e.big ? 140 : 70); } catch (x) {} }
    else if (e.type === "glance") SFX("sw-glance", 0.8, 0.9 + Math.random() * 0.2);
    else if (e.type === "phase") SFX(e.kind === "curtain" ? "sw-splash" : e.kind === "wall" ? "sw-shatter" : "sw-steam", 0.9);
    else if (e.type === "shatter") { if (G && G.craft.form !== 3) SFX("sw-shatter", 0.9); }
    else if (e.type === "skim") SFX("sw-splash", 0.35, 1.3);
    else if (e.type === "scrape") SFX("sw-glance", 0.5, 0.7);
    else if (e.type === "near") SFX("whoosh-short", 0.6);
    else if (e.type === "rockfall") SFX("sw-rumble", 0.6);
    else if (e.type === "warn") SFX("select-item", 0.35, 0.7);
  }
}

// ---------- HUD ----------
const map = $("map"), mg = map.getContext("2d");
let toastT = 0, toastPri = 0;
function toast(text, cls = "cyan", pri = 1, t = 2.2) { if (toastT > 0 && pri < toastPri) return; const el = $("toast"); el.textContent = text; el.className = "on " + cls; toastT = t; toastPri = pri; }
function banner(text) { const b = $("banner"); b.innerHTML = ""; const e = document.createElement("b"); e.textContent = text; b.appendChild(e); }
function pop(big, small) { const p = $("pop"); $("popB").textContent = big; $("popS").textContent = small; p.classList.remove("on"); void p.offsetWidth; p.classList.add("on"); }
const P = [0, 0, 0];
// the speed ring: a thin circle round the craft, with dashes that stream out past it as you go faster (and burst at each gate)
const ringC = $("ring"), rg = ringC.getContext("2d"), dashes = []; let ringPulse = 0;
for (let i = 0; i < 90; i++) dashes.push({ a: Math.random() * 6.283, r: Math.random(), l: 0.5 + Math.random(), w: Math.random() });
function drawRing(dt, c, evs) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (ringC.width !== Math.round(W * dpr) || ringC.height !== Math.round(H * dpr)) { ringC.width = Math.round(W * dpr); ringC.height = Math.round(H * dpr); }
  rg.setTransform(dpr, 0, 0, dpr, 0, 0); rg.clearRect(0, 0, W, H);
  if (G.state !== "run" || ARCADE_CALM_ON()) return;
  for (const e of evs) if (e.type === "gate" && e.match) ringPulse = 1;
  ringPulse = Math.max(0, ringPulse - dt * 1.6);
  const sp = Math.min(1, Math.max(0, (c.v - 150) / 90)) * 0.7 + (c.boosting ? 0.45 : 0) + ringPulse * 0.6, cx = W / 2, cy = H * 0.55, R0 = Math.min(W, H) * 0.42;
  rg.strokeStyle = `rgba(235,250,255,${(0.3 + ringPulse * 0.5).toFixed(3)})`; rg.lineWidth = 1.5; rg.beginPath(); rg.arc(cx, cy, R0 * (1 + ringPulse * 0.08), 0, 6.283); rg.stroke();
  if (sp <= 0.02) return;
  const vmax = Math.hypot(W, H) * 0.6;
  for (const d of dashes) {
    d.r += dt * (0.7 + sp * 1.6) * (0.6 + d.w); if (d.r > 1) { d.r = 0; d.a = Math.random() * 6.283; d.w = Math.random(); }
    if (d.w > sp + 0.15) continue;
    const r = R0 * 1.06 + d.r * (vmax - R0), len = (10 + 46 * d.r * d.l) * (0.5 + sp), ca = Math.cos(d.a), sa = Math.sin(d.a), al = Math.sin(d.r * Math.PI) * 0.75 * Math.min(1, sp * 1.4);
    rg.strokeStyle = `rgba(240,252,255,${al.toFixed(3)})`; rg.lineWidth = 2 + d.l * 2.5 * d.r; rg.beginPath(); rg.moveTo(cx + ca * r, cy + sa * r * 0.85); rg.lineTo(cx + ca * (r + len), cy + sa * (r + len) * 0.85); rg.stroke();
  }
}
const ARCADE_CALM_ON = () => !!window.ARCADE_CALM;
// the compass strip along the top: the course's heading, ticks every 5 degrees, a label every 15
const cmpC = $("cmp"), cg = cmpC.getContext("2d"), CARD = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
function drawCompass(c) {
  const W = cmpC.width, H = cmpC.height, deg = ((course.heading(c.s) + Math.atan2(c.vx || 0, Math.max(40, c.v))) * 180 / Math.PI % 360 + 360) % 360, px = 4.2;
  cg.clearRect(0, 0, W, H); cg.textAlign = "center"; cg.font = "700 13px Jost, system-ui, sans-serif";
  for (let d = Math.floor((deg - 55) / 5) * 5; d <= deg + 55; d += 5) {
    const x = W / 2 + (d - deg) * px, fade = 1 - Math.abs(d - deg) / 55, dd = ((d % 360) + 360) % 360; if (fade <= 0) continue;
    const major = dd % 15 === 0; cg.globalAlpha = fade * (major ? 0.85 : 0.45); cg.fillStyle = "#eaf6ff"; cg.fillRect(x - 0.75, major ? 22 : 26, 1.5, major ? 9 : 5);
    if (CARD[dd] !== undefined) { cg.font = "800 15px Jost, system-ui, sans-serif"; cg.fillText(CARD[dd], x, 17); cg.font = "700 13px Jost, system-ui, sans-serif"; }
    else if (dd % 15 === 0) { cg.globalAlpha = fade * 0.55; cg.fillText(String(dd), x, 17); }
  }
  cg.globalAlpha = 1; cg.fillStyle = "#3ff0d0"; cg.beginPath(); cg.arc(W / 2, 40, 3.5, 0, 6.283); cg.strokeStyle = "#3ff0d0"; cg.lineWidth = 1.5; cg.stroke();
  cg.beginPath(); cg.moveTo(W / 2, 32); cg.lineTo(W / 2 - 4, 37); cg.lineTo(W / 2 + 4, 37); cg.fill();
}
function drawMap() {
  const c = G.craft, W = map.width, s = W / 2, sc = W / 1800, h = course.heading(c.s), cs = Math.cos(h), sn = Math.sin(h);
  course.point(c.s, c.x, P); const cx = P[0], cz = P[2];
  const to = (x, z) => { const dx = x - cx, dz = z - cz; return [s + (dx * cs + dz * sn) * sc, s * 1.25 + (-dx * sn + dz * cs) * sc]; };
  mg.clearRect(0, 0, W, W); mg.save(); mg.beginPath(); mg.arc(s, s, s - 2, 0, 6.28); mg.clip();
  mg.fillStyle = "rgba(4,10,22,.8)"; mg.fillRect(0, 0, W, W); mg.lineCap = "round"; mg.lineJoin = "round";
  const a = Math.max(0, c.s - 500), b = Math.min(sim.FINISH + 300, c.s + 1500);
  const band = (off, col, w) => { mg.strokeStyle = col; mg.lineWidth = w; mg.beginPath(); for (let q = a; q <= b; q += 20) { course.point(q, off(q), P); const [x, y] = to(P[0], P[2]); q === a ? mg.moveTo(x, y) : mg.lineTo(x, y); } mg.stroke(); };
  band(() => 0, "rgba(63,240,255,.2)", Math.max(6, sim.halfWidth(c.s) * 2 * sc));
  band(() => 0, "rgba(63,240,255,.55)", 2);
  for (const g of G.gates) if (g.s > a && g.s < b && !g.state) { course.point(g.s, g.x, P); const [x, y] = to(P[0], P[2]); mg.fillStyle = sim.FORMS[g.form].col; mg.beginPath(); mg.arc(x, y, g === G.gates[G.next] ? 7 : 4.5, 0, 6.28); mg.fill(); }
  mg.fillStyle = "#fff"; mg.beginPath(); mg.moveTo(s, s * 1.25 - 13); mg.lineTo(s + 9, s * 1.25 + 9); mg.lineTo(s, s * 1.25 + 4); mg.lineTo(s - 9, s * 1.25 + 9); mg.closePath(); mg.fill();
  mg.restore(); mg.strokeStyle = "rgba(63,240,255,.35)"; mg.lineWidth = 2; mg.beginPath(); mg.arc(s, s, s - 2, 0, 6.28); mg.stroke();
}
const HZNAME = { curtain: "Waterfall ahead: Tide flies through", lava: "Lava fall ahead: Frost flies through", wall: "Ice wall ahead: Ember melts it", fog: "Freezing fog ahead: Frost keeps its speed" };
const HZFORM = { curtain: 1, lava: 2, wall: 3, fog: 2 };
let hudT = 0, wantT = -1, wantUntil = 0;
function hud(dt, evs) {
  const c = G.craft; hudT -= dt; toastT -= dt; if (toastT <= 0) $("toast").className = "";
  for (const e of evs) {
    if (e.type === "go") { banner("GO"); toast("Fly through the gates", "cyan", 1, 2.4); }
    else if (e.type === "gate") { pop(`+${e.pts.toLocaleString()}`, e.match ? `GATE ×${e.chain}` : "WRONG FORM · ×1"); }
    else if (e.type === "miss") toast("Missed a gate · +2 s", "red", 2, 1.6);
    else if (e.type === "shift") setForm(e.form);
    else if (e.type === "warn") { toast(HZNAME[e.kind], "gold", 2, 2.4); wantT = HZFORM[e.kind]; wantUntil = G.t + 3; }
    else if (e.type === "phase") pop("+250", { curtain: "THROUGH THE FALLS", lava: "THROUGH THE LAVA", wall: "MELTED THROUGH" }[e.kind] || "");
    else if (e.type === "hit") toast({ stack: "Hit a sea stack", rock: "Hit by a falling rock", curtain: "The falls knocked you back", lava: "Scorched by lava", wall: "Smashed into the ice" }[e.kind] || "Hit", "red", 3, 1.6);
    else if (e.type === "glance") toast("Chrome armour: it glanced off", "lime", 1, 1.2);
    else if (e.type === "rockfall") toast(c.s > 12000 ? "Lava bombs incoming" : "Rockfall!", "red", 1, 1.4);
    else if (e.type === "near") toast("Close call", "lime", 0, 0.9);
  }
  const r = sim.reachAt(c.s); if (r.id !== lastReach && G.state === "run") { if (lastReach) toast(r.name, "cyan", 2, 2.6); lastReach = r.id; }
  if (G.state === "count") { const n = Math.ceil(G.count - 0.2); if (n !== hud.lastN && n > 0 && n < 3) { banner(String(n)); SFX("select-item", 0.7, 1 + (3 - n) * 0.1); } hud.lastN = n; }
  $("frost").style.opacity = (c.icing * 0.9).toFixed(2); $("heat").style.opacity = (c.heat * 0.8).toFixed(2);
  drawRing(dt, c, evs);
  if (hudT > 0) return; hudT = 1 / 20;
  $("tVal").textContent = sim.fmtTime(G.t + G.pen);
  $("hGate").textContent = `GATE ${c.passed}/${sim.NGATES}`; $("hScore").textContent = c.score.toLocaleString();
  $("hChain").textContent = `×${c.chain}`; $("hChain").classList.toggle("hot", c.chain >= 5);
  $("bFill").style.width = Math.round(c.boost * 100) + "%"; $("hBoost").classList.toggle("full", c.boost > 0.98);
  const kmh = c.v * 3.6; $("sVal").firstChild.nodeValue = String(Math.round(kmh)); $("sFill").style.width = Math.min(100, kmh / 9.5) + "%";
  $("sMach").textContent = `MACH ${(c.v / 340).toFixed(2)}`; $("sAlt").textContent = `ALT ${Math.round(c.y)} m`;
  // the form you'll want next pulses: the next gate's form, or the one a hazard ahead needs
  const g = G.gates[G.next]; let want = g ? g.form : -1; if (wantT >= 0 && G.t < wantUntil) want = wantT;
  for (const b of document.querySelectorAll(".fbtn")) b.classList.toggle("want", +b.dataset.form === want && want !== c.form);
  drawMap(); drawCompass(c);
}

function finish() {
  mode = "result"; jet.set(0, 1); wind.set(0, 1); $("pauseBtn").hidden = true; $("touch").hidden = true; $("forms").hidden = true;
  const c = G.craft, T = sim.totalTime(G), m = sim.medal(G, T);
  const stats = [["Flight time", sim.fmtTime(G.t)], ["Missed gates", `${c.missed} (+${G.pen} s)`], ["Gates", `${c.passed}/${sim.NGATES}`], ["Best multiplier", `×${c.best}`], ["Flown through", c.phased], ["Hits", c.hits], ["Top speed", `${Math.round(c.top * 3.6)} km/h`], ["Score", c.score.toLocaleString()]];
  $("resBig").textContent = sim.fmtTime(T);
  $("resMedal").innerHTML = m ? `<span class="medal ${m}">${m} medal</span>` : "";
  let nb = false; const b = best[level]; if (!b || T < b.t) { best[level] = { t: T, m, score: c.score }; store.set("best", best); nb = true; }
  $("resBest").hidden = !nb;
  $("resStats").innerHTML = stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  const L = sim.LEVELS[level];
  $("resTip").textContent = m === "gold" ? "Gold. The Four Reaches have never seen flying like that." : c.missed ? "Every missed gate costs two seconds. Line up early and shift before you reach the ring." : `Gold on ${L.name} is under ${sim.fmtTime(L.medals[2])}. Shift early so hazards never slow you, and save boost for the open stretches.`;
  show("result"); SFX(m ? "achievement" : "click-soft-tap", 0.9); if (nb) setTimeout(() => SFX("level-up", 0.7), 500);
  try { navigator.vibrate && navigator.vibrate([40, 60, 40]); } catch (x) {}
}

// ---------- loop ----------
const STEP = 1 / 120;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (ts - (last || ts)) / 1000)); last = ts;
  if (!R) return;
  if (mode === "play" || mode === "endwait") {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 12) { if (mode === "play") { if (AUTO) sim.botDrive(G, AUTO, STEP); else input(STEP); } sim.step(G, STEP); acc -= STEP; n++; }
    const evs = G.events.slice(); G.events.length = 0; sounds(evs); if (mode === "play") hud(dt, evs);
    if (mode === "play") {
      const c = G.craft; jet.set(G.state === "count" ? 0.35 : 0.5 + 0.5 * (c.boosting ? 1 : c.v / 240), 0.7 + c.v / 300 + (c.boosting ? 0.15 : 0)); wind.set(0.15 + (c.v / 240) * 0.6, 0.8 + c.v / 600);
      if (G.state === "won") { mode = "endwait"; setTimeout(finish, 1400); toast("Through the Four Reaches!", "lime", 9, 2); }
    }
    R.render(G, dt, evs);
  } else if (mode === "result") { acc += dt; while (acc >= STEP) { if (G.craft.s < sim.FINISH + 650) sim.step(G, STEP); acc -= STEP; } G.events.length = 0; R.render(G, dt, []); }
  else if (mode === "pause") { R.render(G, 0, []); }
  else { // menu: a bot flies the course behind the menu
    if (!demo || demo.state !== "run" || demo.craft.s > sim.FINISH - 200) newDemo();
    acc += dt; while (acc >= STEP) { sim.botDrive(demo, demoBot, STEP); sim.step(demo, STEP); acc -= STEP; }
    const evs = demo.events.slice(); demo.events.length = 0; R.render(demo, dt, evs);
  }
}
function resize() { const w = innerWidth, h = innerHeight; if (R) R.resize(w, h); }
addEventListener("resize", resize);

await makeRenderer();
resize(); refreshMenu(); newDemo(); requestAnimationFrame(frame);
if (location.hash === "#debug") window.__SW = { sim, get G() { return G; }, get demo() { return demo; }, start, R, look };
