// Mesa Rally: menus, HUD, controls, sound and the game loop. The same file runs the regular page (Original or 3D look)
// and the HQ page (body data-edition="hq").
import * as sim from "./sim.js";

const HQPAGE = document.body.dataset.edition === "hq";
const GFX = window.NAGFX || { is3D: true, mountRow() {}, fallback() {} };
let look = GFX.is3D ? (HQPAGE ? "hq" : "3d") : "orig";
const $ = (id) => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem("mesa-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("mesa-" + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } } };
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (TOUCH) document.body.classList.add("touch");
const SFX = (id, g = 1, r = 1) => { if (window.NASFX) window.NASFX.play(id, g, r); };
const MUSIC = () => window.ArcadeSound;
if (MUSIC()) MUSIC().style("outrun");

// ---------- the page ----------
const ICON_MUSIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.5l12-2.5v12.5a3 3 0 1 1-2-2.83V7.1L9 8.8z"/></svg>';
$("ui").innerHTML = `
<div id="hud" hidden>
  <div id="hTop"><b id="tVal">0:00.00</b><span id="stVal">Red Canyon</span><div class="prog" aria-hidden="true"><i id="pBar"></i><u id="pDots"></u></div></div>
  <div id="hPlace" aria-live="off"><b id="plVal">6th</b><small>of 8</small></div>
  <div id="hSpeed"><b id="sVal">0</b> mph<div id="hNitro" aria-hidden="true"><i id="nFill"></i></div><span class="lbl" id="nLbl">Nitro</span></div>
</div>
<div id="touch" hidden><div id="steerZone"></div><span id="steerHint">Drag left and right to steer</span>
  <button class="tbtn" id="brakeBtn" aria-label="Brake (hold)">Brake</button><button class="tbtn" id="boostBtn" aria-label="Nitro (hold)">Nitro</button></div>
<div id="toast" role="status" aria-live="polite"></div>
<div id="banner" aria-hidden="true"></div>
<div class="hbtns"><button class="iconbtn" data-am-open aria-label="Music and sound">${ICON_MUSIC}</button>
  <button class="iconbtn" id="pauseBtn" aria-label="Pause" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg></button></div>
<div class="overlay" id="menu">
  <h1 class="logo">MESA <em>RALLY</em>${HQPAGE ? '<span class="hq-badge" aria-label="H Q edition">HQ</span>' : ""}</h1>
  <p class="tag">Eight rusted machines, one run across the desert at sundown: through Red Canyon, flat out over the flooded mirror of Glass Lake and across the Cracked Pan to the finish under the Sun Arch. Drive the Rustjack and take the win.</p>
  <p class="optlbl">Difficulty</p>
  <div class="opts" role="group" aria-label="Difficulty" id="lvlRow">
    <button class="pick" data-lvl="easy">Easy<small>The field takes it slow</small></button><button class="pick" data-lvl="normal">Normal<small>A real race</small></button><button class="pick" data-lvl="hard">Hard<small>They want it too</small></button>
  </div>
  <div class="opts"><button class="pick" id="helpBtn" aria-pressed="true">Steering help<small>Straightens up when you let go</small></button></div>
  <div class="ctarow"><button class="cta" id="playBtn">Start the race</button></div>
  <p class="sub" id="bestLine"></p>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button>
  <p class="how" id="how"></p>
</div>
<div class="overlay result" id="pauseMenu" hidden><h2>Paused</h2>
  <button class="cta" id="resume">Keep racing</button><button class="cta ghost" id="restart">Restart the race</button><button class="cta ghost" id="quit">Main menu</button>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button></div>
<div class="overlay result" id="result" hidden>
  <h2 id="resTitle">Finished</h2><p class="big" id="resBig">1st</p><p id="resMedal"></p><p class="newbest" id="resBest" hidden>NEW BEST</p>
  <dl class="stats" id="resStats"></dl><p class="sub" id="resTip"></p>
  <div class="ctarow"><button class="cta" id="again">Race again</button><button class="cta ghost" id="resMenu">Main menu</button></div>
</div>`;
$("how").textContent = TOUCH
  ? "Drag anywhere to steer. Hold Nitro for speed and Brake to slow down. Hit the dune ramps fast for air, steer round boulders and the rocks under the lake, and tuck in behind a rival to draft."
  : "Steer with the arrow keys or A and D. Space or Up fires the nitro, Down or S brakes, Escape pauses. Hit the dune ramps fast for air, steer round boulders and the rocks under the lake, and tuck in behind a rival to draft. A controller works too.";
GFX.mountRow($("menu"));
{ const d = $("pDots"); for (const st of sim.STAGES.slice(1)) { const e = document.createElement("b"); e.style.left = (st.from / sim.FINISH * 100) + "%"; d.appendChild(e); } }

// ---------- renderer ----------
const course = sim.buildCourse(11);
let R = null;
const flatCanvas = document.createElement("canvas"); flatCanvas.id = "flat"; flatCanvas.setAttribute("aria-hidden", "true"); document.body.prepend(flatCanvas);
async function makeRenderer() {
  if (look !== "orig") {
    try {
      const { createWorld } = await import("./world3d.js");
      R = createWorld({ edition: look === "hq" ? "hq" : "3d", before: flatCanvas, course }); flatCanvas.hidden = true; return;
    } catch (e) { console.info("3D unavailable here, playing the Original look:", e && e.message); GFX.fallback(e && e.message); look = "orig"; }
  }
  const { createFlat } = await import("./flat.js"); R = createFlat({ canvas: flatCanvas, course });
}

// ---------- state ----------
let level = store.get("level", "normal"), help = store.get("help", true), G = null, demo = null, mode = "menu", acc = 0, last = 0, lastStage = "", lastPlace = 0;
const best = store.get("best", {});
function refreshMenu() {
  for (const b of document.querySelectorAll("[data-lvl]")) b.setAttribute("aria-pressed", String(b.dataset.lvl === level));
  $("helpBtn").setAttribute("aria-pressed", String(help));
  const b = best[level]; $("bestLine").textContent = b ? `Best on ${sim.LEVELS[level].name}: ${sim.ordinal(b.p)} in ${sim.fmtTime(b.t)}` : `Finish in the top three on ${sim.LEVELS[level].name} for a medal`;
}
for (const b of document.querySelectorAll("[data-lvl]")) b.addEventListener("click", () => { level = b.dataset.lvl; store.set("level", level); refreshMenu(); SFX("select-item", 0.6); });
$("helpBtn").addEventListener("click", () => { help = !help; store.set("help", help); refreshMenu(); SFX("click-soft-tap", 0.5); });

function newDemo() { demo = sim.newRace({ level: "easy", seed: 11, course, playerSlot: 1 }); demo.state = "run"; demo.count = 0; demo.car.boost = 1; demo.bot = { target: demo.car.x, think: 0 }; if (R) R.prebuild(demo); }
function start() {
  G = sim.newRace({ level, seed: 11, course }); G.help = help; lastStage = ""; lastPlace = 0; acc = 0;
  R.prebuild(G); mode = "play"; show(null); $("hud").hidden = false; $("pauseBtn").hidden = false; $("touch").hidden = !TOUCH;
  banner("3"); SFX("select-item", 0.8); if (MUSIC()) MUSIC().play && MUSIC().play();
  engine.set(0.001, 1); wind.set(0.001, 1);
}
function show(id) { for (const o of ["menu", "pauseMenu", "result"]) $(o).hidden = o !== id; }
function toMenu() { mode = "menu"; G = null; show("menu"); $("hud").hidden = true; $("pauseBtn").hidden = true; $("touch").hidden = true; newDemo(); refreshMenu(); engine.set(0, 1); wind.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
function pause() { if (mode !== "play") return; mode = "pause"; show("pauseMenu"); engine.set(0, 1); wind.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
function resume() { if (mode !== "pause") return; mode = "play"; show(null); last = performance.now(); if (MUSIC() && MUSIC().play) MUSIC().play(); }
$("playBtn").addEventListener("click", start); $("again").addEventListener("click", start); $("resMenu").addEventListener("click", toMenu);
$("resume").addEventListener("click", resume); $("restart").addEventListener("click", start); $("quit").addEventListener("click", toMenu); $("pauseBtn").addEventListener("click", pause);
addEventListener("arcademusicpanel", pause); document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

// ---------- controls ----------
const keys = new Set();
addEventListener("keydown", (e) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code) && mode === "play") e.preventDefault();
  if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) { if (mode === "play") pause(); else if (mode === "pause") resume(); return; }
  if ((e.code === "Enter" || e.code === "Space") && mode === "menu" && document.activeElement === document.body) { start(); return; }
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
let touchSteer = 0, touchId = null, touchX0 = 0, brakeT = false, boostT = false;
const zone = $("steerZone");
zone.addEventListener("pointerdown", (e) => { touchId = e.pointerId; touchX0 = e.clientX; zone.setPointerCapture(e.pointerId); $("steerHint").style.opacity = 0; });
zone.addEventListener("pointermove", (e) => { if (e.pointerId !== touchId) return; const d = e.clientX - touchX0; touchSteer = Math.max(-1, Math.min(1, d / Math.max(60, innerWidth * 0.12))); });
const endT = (e) => { if (e.pointerId !== touchId) return; touchId = null; touchSteer = 0; }; zone.addEventListener("pointerup", endT); zone.addEventListener("pointercancel", endT);
for (const [id, set] of [["brakeBtn", (v) => (brakeT = v)], ["boostBtn", (v) => (boostT = v)]]) { const b = $(id);
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); set(true); b.classList.add("on"); }); for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, () => { set(false); b.classList.remove("on"); }); }
let padSteer = 0;
function readPad() { padSteer = 0; let boost = false, brake = false; try { for (const p of navigator.getGamepads ? navigator.getGamepads() : []) { if (!p) continue; const x = p.axes[0] || 0; if (Math.abs(x) > 0.12) padSteer = x; if ((p.buttons[0] && p.buttons[0].pressed) || (p.buttons[7] && p.buttons[7].value > 0.3)) boost = true; if ((p.buttons[6] && p.buttons[6].value > 0.3) || (p.buttons[1] && p.buttons[1].pressed)) brake = true; } } catch (e) { /* no pads */ } return { boost, brake }; }
let kSteer = 0;
function input(dt) {
  const pad = readPad(), L = keys.has("ArrowLeft") || keys.has("KeyA"), Rr = keys.has("ArrowRight") || keys.has("KeyD");
  const target = (Rr ? 1 : 0) - (L ? 1 : 0); kSteer += (target - kSteer) * Math.min(1, dt * (target ? 6 : 10));    // keys ease in, so a tap is a nudge
  G.input.steer = Math.max(-1, Math.min(1, kSteer + touchSteer + padSteer));
  G.input.boost = keys.has("Space") || keys.has("ArrowUp") || keys.has("KeyW") || boostT || pad.boost;
  G.input.brake = keys.has("ArrowDown") || keys.has("KeyS") || keys.has("KeyB") || keys.has("ShiftLeft") || brakeT || pad.brake;
}
window.ArcadePad = { menuOnly: true };

// ---------- sound ----------
const NOP = { set() {}, stop() {} };
const engine = window.NASFX ? window.NASFX.loop("mr-engine") : NOP, wind = window.NASFX ? window.NASFX.loop("mr-wind") : NOP;
function sounds(evs) {
  for (const e of evs) {
    const mine = e.car && e.car.player;
    if (e.type === "crash" && mine) { SFX("mr-crash", e.big ? 1 : 0.75, 0.9 + Math.random() * 0.2); try { navigator.vibrate && navigator.vibrate(e.big ? 120 : 60); } catch (x) {} }
    else if (e.type === "boost" && mine) SFX("mr-boost", 0.8);
    else if (e.type === "jump" && mine) SFX("whoosh-short", 0.8, 0.8);
    else if (e.type === "land" && mine) SFX("mr-land", Math.min(1, e.hard / 8));
    else if (e.type === "splash" && mine) SFX("mr-splash", 0.8);
    else if (e.type === "bump") SFX("error-soft-thud", e.hard ? 0.8 : 0.5, 0.8);
    else if (e.type === "scrape" && mine) SFX("error-soft-thud", 0.4, 1.4);
    else if (e.type === "pass") SFX("mr-pass", 0.7, 0.95 + Math.random() * 0.2);
  }
}

// ---------- HUD ----------
let toastT = 0, toastPri = 0;
function toast(text, cls = "sun", pri = 1, t = 2.2) { if (toastT > 0 && pri < toastPri) return; const el = $("toast"); el.textContent = text; el.className = "on " + cls; toastT = t; toastPri = pri; }
function banner(text) { const b = $("banner"); b.innerHTML = ""; const e = document.createElement("b"); e.textContent = text; b.appendChild(e); }
let hudT = 0, rampWarn = -1;
function hud(dt, evs) {
  const c = G.car; hudT -= dt; toastT -= dt; if (toastT <= 0) $("toast").className = "";
  for (const e of evs) {
    if (e.type === "crash" && e.car && e.car.player) toast(e.what === "sunk" ? "Hidden rock under the water" : "Rock!", "red", 2, 1.4);
    else if (e.type === "devil") toast("Dust devil", "gold", 1, 1.4);
    else if (e.type === "draft") toast("Drafting · nitro +", "lime", 0, 1.2);
    else if (e.type === "jump" && e.car && e.car.player) toast("Big air · nitro +", "lime", 1, 1.2);
    else if (e.type === "pass") toast(`Up to ${sim.ordinal(e.place)}`, "lime", 1, 1.2);
    else if (e.type === "go") { banner("GO"); toast("Race to the Sun Arch", "sun", 1, 2.4); }
  }
  const st = sim.stageAt(c.s); if (st.id !== lastStage && G.state === "run") { if (lastStage) toast(st.name, "sun", 1, 2.4); lastStage = st.id; }
  const nr = G.H.ramps.find((r) => r.s - c.s > 60 && r.s - c.s < 160); if (nr && nr !== rampWarn && G.state === "run") { rampWarn = nr; toast(c.v < 25 ? "Dune ramp ahead: speed up for air" : "Dune ramp ahead", "gold", 1, 1.8); }
  if (G.state === "count") { const n = Math.ceil(G.count - 0.2); if (n !== hud.lastN && n > 0 && n < 3) { banner(String(n)); SFX("select-item", 0.7, 1 + (3 - n) * 0.1); } hud.lastN = n; }
  if (hudT > 0) return; hudT = 1 / 20;
  $("tVal").textContent = sim.fmtTime(G.t); $("stVal").textContent = st.name;
  $("pBar").style.width = Math.min(100, c.s / sim.FINISH * 100) + "%";
  if (c.place !== lastPlace) { $("plVal").textContent = sim.ordinal(c.place); lastPlace = c.place; $("hPlace").classList.remove("bump"); void $("hPlace").offsetWidth; $("hPlace").classList.add("bump"); }
  $("sVal").textContent = String(Math.round(c.v * sim.MPH));
  $("nFill").style.width = Math.round(c.boost * 100) + "%"; $("hNitro").classList.toggle("full", c.boost > 0.98); $("hNitro").classList.toggle("on", c.boosting);
}

function finish() {
  mode = "result"; engine.set(0, 1); wind.set(0, 1); $("pauseBtn").hidden = true; $("touch").hidden = true;
  const c = G.car, p = G.place || c.place, m = sim.medal(p);
  const stats = [["Time", sim.fmtTime(c.finished || G.t)], ["Top speed", `${Math.round(c.top * sim.MPH)} mph`], ["Jumps", c.jumps], ["Rivals passed", c.passes], ["Rocks hit", c.crashes || 0]];
  $("resTitle").textContent = p === 1 ? "You won the Mesa Rally" : p <= 3 ? "On the podium" : "Across the line";
  $("resBig").textContent = sim.ordinal(p);
  $("resMedal").innerHTML = m ? `<span class="medal ${m}">${m} medal</span>` : "";
  let nb = false; const b = best[level], t = c.finished || G.t; if (!b || p < b.p || (p === b.p && t < b.t)) { best[level] = { p, t }; store.set("best", best); nb = true; }
  $("resBest").hidden = !nb;
  $("resStats").innerHTML = stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  $("resTip").textContent = p === 1 ? (level === "hard" ? "Hard, won. The Sun Arch is yours." : `Won. Hard is waiting when you want a fight.`)
    : "Save the nitro for the long straights over the lake and the pan, hit every ramp fast for more, and keep off the rocks: each one costs half your speed.";
  show("result"); SFX(p <= 3 ? "achievement" : "error-soft-thud", 0.9); if (p === 1) setTimeout(() => SFX("level-up", 0.7), 500);
  try { navigator.vibrate && navigator.vibrate(p <= 3 ? [40, 60, 40] : 200); } catch (x) {}
}

// ---------- the menu's attract run: a bot drives behind the menu ----------
function botDrive(D, dt) {
  const B = D.bot, c = D.car; B.think -= dt;
  if (B.think <= 0) { B.think = 0.2; let best = B.target, bs = -1e9;
    for (let x = -9; x <= 9; x += 1.3) { let clear = 140; for (const r of D.H.rocks) { const ds = r.s - c.s; if (ds > -2 && ds < 140 && Math.abs(r.x - x) < r.r + 1.8) clear = Math.min(clear, ds); }
      for (const o of D.cars) { if (o === c) continue; const ds = o.s - c.s; if (ds > 0 && ds < 40 && Math.abs(o.x - x) < 2.6) clear = Math.min(clear, ds + 20); }
      const sc = clear * 2 - Math.abs(x - c.x) * 1.4; if (sc > bs) { bs = sc; best = x; } }
    B.target = best; }
  D.input.steer = Math.max(-1, Math.min(1, (B.target - c.x) * 0.34 - c.a * 2.3)); D.input.boost = c.boost > 0.5 || c.boosting; D.input.brake = false;
}

// ---------- loop ----------
const STEP = 1 / 120;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (ts - (last || ts)) / 1000)); last = ts;
  if (!R) return;
  if (mode === "play" || mode === "result") {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 12) { if (mode === "play") input(STEP); sim.step(G, STEP); acc -= STEP; n++; }
    const evs = G.events.slice(); sounds(evs); if (mode === "play") hud(dt, evs);
    if (mode === "play") {
      const c = G.car, k = c.v / sim.VBOOST; engine.set(G.state === "count" ? 0.35 : 0.5 + 0.5 * (c.boosting ? 1 : k), 0.55 + k * 1.3 + (c.boosting ? 0.12 : 0) + (c.air ? 0.15 : 0)); wind.set(0.1 + k * 0.7, 0.8 + k * 0.4);
      if (G.state === "done") { mode = "endwait"; setTimeout(finish, 1400); toast(G.place === 1 ? "First under the arch!" : `Finished ${sim.ordinal(G.place)}`, G.place <= 3 ? "lime" : "sun", 9, 2.4); }
    }
    R.render(G, dt);
  } else if (mode === "endwait") { acc += dt; while (acc >= STEP) { G.input.steer = Math.max(-1, Math.min(1, -G.car.x * 0.1 - G.car.a * 2)); G.input.boost = false; G.input.brake = false; sim.step(G, STEP); acc -= STEP; } G.events.length = 0; R.render(G, dt); }
  else if (mode === "pause") { R.render(G, 0); }
  else { // menu: the attract run
    if (!demo || demo.car.s > sim.FINISH - 200) newDemo();
    acc += dt; while (acc >= STEP) { botDrive(demo, STEP); sim.step(demo, STEP); acc -= STEP; }
    demo.events.length = 0; R.render(demo, dt);
  }
}
function resize() { const w = innerWidth, h = innerHeight; if (R) R.resize(w, h); }
addEventListener("resize", resize);

await makeRenderer();
resize(); refreshMenu(); newDemo(); requestAnimationFrame(frame);
if (location.hash === "#debug") window.__MR = { sim, get G() { return G; }, get demo() { return demo; }, start, R, look };
