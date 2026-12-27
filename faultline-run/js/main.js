// Faultline Run: menus, HUD, controls, sound and the game loop. The same file runs the regular page (Original or 3D look)
// and the HQ page (body data-edition="hq").
import * as sim from "./sim.js";

const HQPAGE = document.body.dataset.edition === "hq";
const GFX = window.NAGFX || { is3D: true, mountRow() {}, fallback() {} };
let look = GFX.is3D ? (HQPAGE ? "hq" : "3d") : "orig";
const $ = (id) => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem("fault-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("fault-" + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } } };
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (TOUCH) document.body.classList.add("touch");
const SFX = (id, g = 1, r = 1) => { if (window.NASFX) window.NASFX.play(id, g, r); };
const MUSIC = () => window.ArcadeSound;
if (MUSIC()) MUSIC().style("battle");

// ---------- the page ----------
const ICON_MUSIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.5l12-2.5v12.5a3 3 0 1 1-2-2.83V7.1L9 8.8z"/></svg>';
$("ui").innerHTML = `
<div id="hud" hidden>
  <div id="hRoute"><small>Escape route</small><div class="row"><b>Harbor Tunnel</b><em id="tSub">7000 M</em></div><span id="tVal">0:00.00</span></div>
  <div id="hTrack" aria-hidden="true"><div class="line"></div><i id="fBar"></i><span id="carMark"></span><div id="ticks"></div></div>
  <div id="hFront" class="sr"><span>The quake is <b id="fVal">0 m</b> behind</span></div>
  <div id="hSpeed"><div class="rpmrow"><div id="rpm"></div><small>RPM ×1000</small></div><div class="srow"><b id="sVal">0</b><small>KM/H</small><span id="gear">1</span></div><div id="hBoost"><i id="bFill"></i></div></div>
  <div id="mapBox"><canvas id="map" width="300" height="300" aria-hidden="true"></canvas></div>
</div>
<div id="touch" hidden><div id="steerZone"></div><span id="steerHint">Drag left and right to steer</span>
  <button class="tbtn" id="brakeBtn" aria-label="Brake (hold)">Brake</button><button class="tbtn" id="boostBtn" aria-label="Boost (hold)">Boost</button></div>
<div id="toast" role="status" aria-live="polite"></div>
<div id="banner" aria-hidden="true"></div>
<div class="hbtns"><button class="iconbtn" data-am-open aria-label="Music and sound">${ICON_MUSIC}</button>
  <button class="iconbtn" id="pauseBtn" aria-label="Pause" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg></button></div>
<div class="overlay" id="menu">
  <h1 class="logo">FAULT<em>LINE</em> RUN</h1>
  <p class="tag">Port Halvern is coming apart. Drive the Kestrel GT through the old town, along the seawall and over the harbor freeway, and reach the Harbor Tunnel before the quake swallows the road behind you.</p>
  <p class="optlbl">Difficulty</p>
  <div class="opts" role="group" aria-label="Difficulty" id="lvlRow">
    <button class="pick" data-lvl="easy">Easy<small>A slower quake</small></button><button class="pick" data-lvl="normal">Normal<small>The real thing</small></button><button class="pick" data-lvl="hard">Hard<small>It never lets up</small></button>
  </div>
  <div class="opts"><button class="pick" id="helpBtn" aria-pressed="true">Steering help<small>Straightens up when you let go</small></button></div>
  <div class="ctarow"><button class="cta" id="playBtn">Start the escape</button></div>
  <p class="sub" id="bestLine"></p>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button>
  <p class="how" id="how"></p>
  ${HQPAGE ? `<p class="credit">Car model: &ldquo;Car Concept&rdquo; by Eric Chadwick (DGG) for the Khronos Group, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, based on &ldquo;Concept Car 004&rdquo; by Unity Fan (CC0). Repainted and modified.</p>` : ""}
</div>
<div class="overlay result" id="pauseMenu" hidden><h2>Paused</h2>
  <button class="cta" id="resume">Keep driving</button><button class="cta ghost" id="restart">Restart the escape</button><button class="cta ghost" id="quit">Main menu</button>
  <button class="cta ghost music" data-am-open>${ICON_MUSIC}Music &amp; sound</button></div>
<div class="overlay result" id="result" hidden>
  <h2 id="resTitle">Escaped</h2><p class="big" id="resBig">0:00.00</p><p id="resMedal"></p><p class="newbest" id="resBest" hidden>NEW BEST</p>
  <dl class="stats" id="resStats"></dl><p class="sub" id="resTip"></p>
  <div class="ctarow"><button class="cta" id="again">Run it again</button><button class="cta ghost" id="resMenu">Main menu</button></div>
</div>`;
$("how").textContent = TOUCH
  ? "Drag anywhere to steer. Hold Boost for speed and Brake to slow down. Hit a fissure at speed to jump it, steer round cracks, rubble and stalled cars."
  : "Steer with the arrow keys or A and D. Space boosts, Down or S brakes, Escape pauses. Hit a fissure at speed to jump it, steer round cracks, rubble and stalled cars. A controller works too.";
GFX.mountRow($("menu"));

// ---------- renderer ----------
const road = sim.buildRoad(7);
let R = null;
const flatCanvas = document.createElement("canvas"); flatCanvas.id = "flat"; flatCanvas.setAttribute("aria-hidden", "true"); document.body.prepend(flatCanvas);
async function makeRenderer() {
  if (look !== "orig") {
    try {
      const { createWorld } = await import("./world3d.js");
      R = createWorld({ edition: look === "hq" ? "hq" : "3d", before: flatCanvas, road }); flatCanvas.hidden = true; return;
    } catch (e) { console.info("3D unavailable here, playing the Original look:", e && e.message); GFX.fallback(e && e.message); look = "orig"; }
  }
  const { createFlat } = await import("./flat.js"); R = createFlat({ canvas: flatCanvas, road });
}

// ---------- state ----------
let level = store.get("level", "normal"), help = store.get("help", true), G = null, demo = null, mode = "menu", acc = 0, last = 0, lastDistrict = "", lastHits = 0;
const best = store.get("best", {});
function refreshMenu() {
  for (const b of document.querySelectorAll("[data-lvl]")) b.setAttribute("aria-pressed", String(b.dataset.lvl === level));
  $("helpBtn").setAttribute("aria-pressed", String(help));
  const b = best[level]; $("bestLine").textContent = b ? `Best on ${sim.LEVELS[level].name}: ${sim.fmtTime(b.t)}${b.m ? " · " + b.m + " medal" : ""}` : `Medals on ${sim.LEVELS[level].name}: gold under ${sim.fmtTime(sim.LEVELS[level].medals[2])}`;
}
for (const b of document.querySelectorAll("[data-lvl]")) b.addEventListener("click", () => { level = b.dataset.lvl; store.set("level", level); refreshMenu(); SFX("select-item", 0.6); });
$("helpBtn").addEventListener("click", () => { help = !help; store.set("help", help); refreshMenu(); SFX("click-soft-tap", 0.5); });

function newDemo() { demo = sim.newRun({ level: "easy", seed: 7, road }); demo.state = "run"; demo.count = 0; demo.front.s = -400; demo.car.v = 40; demo.bot = { target: sim.LANES[1], think: 0 }; if (R) R.prebuild(demo); }
function start() {
  G = sim.newRun({ level, seed: 7, road }); G.help = help; lastHits = 0; lastDistrict = ""; acc = 0;
  // test hook for automated screenshots: #at=3700 starts the run that far along the road
  const atM = /[#&]at=(\d+)/.exec(location.hash); if (atM) { G.car.s = +atM[1]; G.front.s = G.car.s - 260; G.state = "run"; G.count = 0; G.car.v = 55; }
  R.prebuild(G); mode = "play";
  // test hook: #warm=4 plays 4 seconds ahead without drawing, so a slow software renderer shows smoke, fires and spray as they look in play
  const wm = /[#&]warm=(\d+)/.exec(location.hash); if (wm && R.update) for (let i = 0, n = +wm[1] * 60; i < n; i++) { input(1 / 60); sim.step(G, 1 / 60); R.update(G, 1 / 60); } show(null); $("hud").hidden = false; $("pauseBtn").hidden = false; $("touch").hidden = !TOUCH;
  banner("3"); SFX("select-item", 0.8); if (MUSIC()) MUSIC().play && MUSIC().play();
  engine.set(0.001, 1); rumble.set(0.001, 1);
}
function show(id) { for (const o of ["menu", "pauseMenu", "result"]) $(o).hidden = o !== id; }
function toMenu() { mode = "menu"; G = null; show("menu"); $("hud").hidden = true; $("pauseBtn").hidden = true; $("touch").hidden = true; newDemo(); refreshMenu(); engine.set(0, 1); rumble.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
function pause() { if (mode !== "play") return; mode = "pause"; show("pauseMenu"); engine.set(0, 1); rumble.set(0, 1); if (MUSIC() && MUSIC().pause) MUSIC().pause(); }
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
function readPad() { padSteer = 0; let boost = false, brake = false; try { for (const p of navigator.getGamepads ? navigator.getGamepads() : []) { if (!p) continue; const x = p.axes[0] || 0; if (Math.abs(x) > 0.12) padSteer = x; if (p.buttons[0] && p.buttons[0].pressed) boost = true; if ((p.buttons[7] && p.buttons[7].value > 0.3) || (p.buttons[1] && p.buttons[1].pressed)) boost = boost || (p.buttons[7] && p.buttons[7].value > 0.3); if ((p.buttons[6] && p.buttons[6].value > 0.3) || (p.buttons[1] && p.buttons[1].pressed)) brake = true; } } catch (e) { /* no pads */ } return { boost, brake }; }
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
const engine = window.NASFX ? window.NASFX.loop("fr-engine") : NOP, rumble = window.NASFX ? window.NASFX.loop("fr-rumble") : NOP;
function sounds(evs) {
  for (const e of evs) {
    if (e.type === "crash") { SFX("fr-crash", e.big ? 1 : 0.75, 0.9 + Math.random() * 0.2); try { navigator.vibrate && navigator.vibrate(e.big ? 120 : 60); } catch (x) {} }
    else if (e.type === "boost") SFX("fr-boost", 0.8);
    else if (e.type === "jump") SFX("whoosh-short", 0.8, 0.8);
    else if (e.type === "land") SFX("fr-land", Math.min(1, e.hard / 8));
    else if (e.type === "debrisLand") { const d = e.s - (G ? G.car.s : 0); if (Math.abs(d) < 220) SFX("fr-debris", Math.max(0.2, 1 - Math.abs(d) / 220)); }
    else if (e.type === "aftershock") SFX("fr-shock", 1);
    else if (e.type === "near") SFX("fr-near", 0.7, 0.9 + Math.random() * 0.3);
    else if (e.type === "fissure" || e.type === "rift") SFX("fr-crack", 0.5);
    else if (e.type === "scrape") SFX("error-soft-thud", 0.4, 1.4);
  }
}

// ---------- HUD ----------
const map = $("map"), mg = map.getContext("2d"), rpmEl = $("rpm");
for (let i = 0; i < 24; i++) rpmEl.appendChild(document.createElement("i"));
{ const tk = $("ticks"); for (const [s, n] of [[0, "Old town"], [2400, "Seawall"], [4800, "Freeway"], [7200, "Tunnel"]]) { const e = document.createElement("span"); e.style.left = (s / 7200 * 100) + "%"; e.textContent = n; tk.appendChild(e); } }
let toastT = 0, toastPri = 0;
function toast(text, cls = "cyan", pri = 1, t = 2.2) { if (toastT > 0 && pri < toastPri) return; const el = $("toast"); el.textContent = text; el.className = "on " + cls; toastT = t; toastPri = pri; }
function banner(text) { const b = $("banner"); b.innerHTML = ""; const e = document.createElement("b"); e.textContent = text; b.appendChild(e); }
const P = [0, 0, 0];
function drawMap() {
  const c = G.car, W = map.width, s = W / 2, sc = W / 1100, h = sim.buildRoad && road.heading(c.s) + c.a, cs = Math.cos(h), sn = Math.sin(h);
  road.point(c.s, 0, P); const cx = P[0], cz = P[2];
  const to = (x, z) => { const dx = x - cx, dz = z - cz; return [s + (dx * cs + dz * sn) * sc, s * 1.25 + (-dx * sn + dz * cs) * sc]; };
  mg.clearRect(0, 0, W, W); mg.save(); mg.beginPath(); mg.arc(s, s, s - 2, 0, 6.28); mg.clip();
  mg.fillStyle = "rgba(12,14,18,.62)"; mg.fillRect(0, 0, W, W);
  mg.strokeStyle = "rgba(255,255,255,.12)"; mg.lineWidth = 2; const gs = 120 * sc, ox = ((-cx * cs - cz * sn) * sc) % gs, oy = ((cx * sn - cz * cs) * sc) % gs;
  for (let k = -3; k <= 3; k++) { mg.beginPath(); mg.moveTo(s + ox + k * gs, 0); mg.lineTo(s + ox + k * gs, W); mg.stroke(); mg.beginPath(); mg.moveTo(0, s * 1.25 + oy + k * gs); mg.lineTo(W, s * 1.25 + oy + k * gs); mg.stroke(); }
  // the coast: water to the right of the seawall stretch
  mg.lineCap = "round"; mg.lineJoin = "round";
  const seg = (a, b, col, w) => { mg.strokeStyle = col; mg.lineWidth = w; mg.beginPath(); for (let q = a; q <= b; q += 10) { road.point(q, 0, P); const [x, y] = to(P[0], P[2]); q === a ? mg.moveTo(x, y) : mg.lineTo(x, y); } mg.stroke(); };
  const a = Math.max(0, c.s - 300), b = Math.min(sim.FINISH, c.s + 900);
  seg(Math.max(a, 2400), Math.min(b, 4800), "rgba(40,120,220,.35)", 40);
  seg(a, b, "rgba(255,210,40,.95)", 9);
  if (G.front.s > a) seg(a, Math.min(b, G.front.s), "rgba(255,46,77,.9)", 11);
  for (const g of G.H.gaps) if (g.s > a && g.s < b) { road.point(g.s, 0, P); const [x, y] = to(P[0], P[2]); mg.fillStyle = "#ffb020"; mg.beginPath(); mg.arc(x, y, 6, 0, 6.28); mg.fill(); }
  if (sim.FINISH < b + 200) { road.point(sim.FINISH, 0, P); const [x, y] = to(P[0], P[2]); mg.fillStyle = "#b6ff00"; mg.fillRect(x - 9, y - 9, 18, 18); mg.fillStyle = "#05060f"; mg.font = "800 14px system-ui"; mg.textAlign = "center"; mg.fillText("T", x, y + 5); }
  mg.fillStyle = "#ffffff"; mg.beginPath(); mg.moveTo(s, s * 1.25 - 14); mg.lineTo(s + 9, s * 1.25 + 10); mg.lineTo(s, s * 1.25 + 5); mg.lineTo(s - 9, s * 1.25 + 10); mg.closePath(); mg.fill();
  mg.restore(); mg.strokeStyle = "rgba(255,255,255,.25)"; mg.lineWidth = 2; mg.beginPath(); mg.arc(s, s, s - 2, 0, 6.28); mg.stroke();
}
let hudT = 0;
function hud(dt, evs) {
  const c = G.car; hudT -= dt; toastT -= dt; if (toastT <= 0) $("toast").className = "";
  for (const e of evs) {
    if (e.type === "aftershock") toast("Aftershock!", "red", 2);
    else if (e.type === "debrisWarn") toast("Falling rubble ahead", "red", 2, 1.6);
    else if (e.type === "rift") toast("The road is splitting ahead", "gold", 1, 1.8);
    else if (e.type === "fissure") toast(c.v < 30 ? "Fissure ahead: speed up to jump it" : "Fissure ahead: keep your speed to jump it", "gold", 3, 2.6);
    else if (e.type === "post") toast(e.s && "Lamp post coming down", "gold", 1, 1.4);
    else if (e.type === "near") toast("Close call · boost +", "lime", 0, 1);
    else if (e.type === "jump") toast("Cleared it · boost +", "lime", 1, 1.2);
    else if (e.type === "go") { banner("GO"); toast("Head for the Harbor Tunnel", "cyan", 1, 2.4); }
  }
  const d = sim.districtAt(c.s); if (d.id !== lastDistrict && G.state === "run") { if (lastDistrict) toast(d.name, "cyan", 1, 2.4); lastDistrict = d.id; }
  if (G.state === "count") { const n = Math.ceil(G.count - 0.2); if (n !== hud.lastN && n > 0 && n < 3) { banner(String(n)); SFX("select-item", 0.7, 1 + (3 - n) * 0.1); } hud.lastN = n; }
  if (hudT > 0) return; hudT = 1 / 20;
  $("tVal").textContent = sim.fmtTime(G.t);
  $("tSub").textContent = `${Math.max(0, Math.round(sim.FINISH - c.s))} M`;
  const gap = Math.max(0, sim.gapToFront(G)); $("fVal").textContent = `${Math.round(gap)} m`;
  // the route line along the top: the quake's reach in red, the car as a yellow marker
  $("fBar").style.width = Math.max(0, Math.min(100, G.front.s / sim.FINISH * 100)) + "%"; $("carMark").style.left = Math.min(100, c.s / sim.FINISH * 100) + "%";
  $("hTrack").classList.toggle("danger", gap < 90 && G.state === "run");
  const kmh = c.v * 3.6, gears = [0, 70, 120, 165, 205, 245, 999], gi = Math.max(1, gears.findIndex((g) => kmh < g)), g0 = gears[gi - 1], g1 = Math.min(gears[gi], 300);
  const rpm = Math.max(0.12, Math.min(1, 0.3 + 0.7 * (kmh - g0) / (g1 - g0)));
  $("sVal").textContent = String(Math.round(kmh)); $("gear").textContent = String(gi);
  const segs = rpmEl.children, on = Math.round(rpm * segs.length); for (let i = 0; i < segs.length; i++) segs[i].className = i < on ? (i >= segs.length - 4 ? "on red" : "on") : "";
  $("bFill").style.width = Math.round(c.boost * 100) + "%"; $("hBoost").classList.toggle("full", c.boost > 0.98);
  drawMap();
}

function finish() {
  mode = "result"; engine.set(0, 1); rumble.set(0, 1); $("pauseBtn").hidden = true; $("touch").hidden = true;
  const c = G.car, won = G.state === "won", stats = [["Distance", `${(Math.min(c.s, sim.FINISH) / 1000).toFixed(2)} km`], ["Top speed", `${Math.round(c.top * 3.6)} km/h`], ["Fissures jumped", c.jumps], ["Close calls", c.near], ["Hits", c.hits]];
  $("resTitle").textContent = won ? "You made the tunnel" : "The quake caught you";
  $("resBig").textContent = won ? sim.fmtTime(G.t) : `${Math.round(c.s / sim.FINISH * 100)}%`;
  const m = won ? sim.medal(G, G.t) : null; $("resMedal").innerHTML = m ? `<span class="medal ${m}">${m} medal</span>` : "";
  let nb = false; if (won) { const b = best[level]; if (!b || G.t < b.t) { best[level] = { t: G.t, m }; store.set("best", best); nb = !!b || true; } }
  $("resBest").hidden = !nb;
  $("resStats").innerHTML = stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  $("resTip").textContent = won ? (m === "gold" ? "Gold. Port Halvern will tell stories about that drive." : `Gold on ${sim.LEVELS[level].name} is under ${sim.fmtTime(sim.LEVELS[level].medals[2])}. Fewer hits and more boost get you there.`)
    : "Each hit costs speed. Steer early round stalled cars and cracks, and save boost for when the quake gets close.";
  show("result"); SFX(won ? "achievement" : "error-soft-thud", 0.9); if (won && nb) setTimeout(() => SFX("level-up", 0.7), 500);
  try { navigator.vibrate && navigator.vibrate(won ? [40, 60, 40] : 300); } catch (x) {}
}

// ---------- the menu's attract run: a bot drives behind the menu ----------
function botDrive(D, dt) {
  const B = D.bot; B.think -= dt;
  if (B.think <= 0) { B.think = 0.12; let bx = B.target, bd = -1;
    for (const x of sim.LANES) { let clear = 160; const chk = (s, x0, x1) => { if (x > x0 - 1.5 && x < x1 + 1.5 && s > D.car.s) clear = Math.min(clear, s - D.car.s); };
      for (const o of D.H.traffic) chk(o.s - 3, o.x + o.dx - 1, o.x + o.dx + 1); for (const d of D.H.debris) if (d.state >= 1) chk(d.s - d.r, d.x - d.r, d.x + d.r);
      for (const r of D.H.rifts) if (r.open > 0.2) chk(r.s - r.len / 2, r.x0, r.x1); for (const p of D.H.posts) if (p.fall > 0.2) chk(p.s - 1, p.x0, p.x1);
      const sc = clear - Math.abs(x - D.car.x) * 2; if (sc > bd + 3) { bd = sc; bx = x; } }
    B.target = bx; }
  D.input.steer = Math.max(-1, Math.min(1, (B.target - D.car.x) * 0.35 - D.car.a * 2.2)); D.input.boost = D.car.boost > 0.7; D.input.brake = false;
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
    // finish the frame with a short step, so the car moves exactly as far as the time that passed: whole steps alone moved it 1, 2 or 3 steps a frame, and the world juddered
    if (n >= 12) acc = 0; else if (acc > 1e-4) { if (mode === "play") input(acc); sim.step(G, acc); acc = 0; }
    const evs = G.events.slice(); sounds(evs); if (mode === "play") hud(dt, evs);
    if (mode === "play") {
      const c = G.car; engine.set(G.state === "count" ? 0.35 : 0.55 + 0.45 * (c.boosting ? 1 : c.v / sim.VMAX), 0.55 + (c.v / sim.VMAX) * 1.25 + (c.boosting ? 0.15 : 0)); rumble.set(0.25 + G.quake * 0.8, 0.8 + G.shock * 0.3);
      if (G.state === "won" || G.state === "lost") { mode = "endwait"; setTimeout(finish, G.state === "won" ? 900 : 1300); toast(G.state === "won" ? "Into the tunnel!" : "The road gave way", G.state === "won" ? "lime" : "red", 9, 2); }
    }
    R.render(G, dt);
  } else if (mode === "endwait") { acc += dt; while (acc >= STEP) { sim.step(G, STEP); acc -= STEP; } G.events.length = 0; R.render(G, dt); }
  else if (mode === "pause") { R.render(G, 0); }
  else { // menu: the attract run
    if (!demo || demo.state !== "run" || demo.car.s > sim.FINISH - 300) newDemo();
    acc += dt; while (acc >= STEP) { botDrive(demo, STEP); sim.step(demo, STEP); demo.front.s = Math.min(demo.front.s, demo.car.s - 300); acc -= STEP; }
    demo.events.length = 0; R.render(demo, dt);
  }
}
function resize() { const w = innerWidth, h = innerHeight; if (R) R.resize(w, h); }
addEventListener("resize", resize);

await makeRenderer();
resize(); refreshMenu(); newDemo(); requestAnimationFrame(frame);
if (location.hash === "#debug") window.__FR = { sim, get G() { return G; }, get demo() { return demo; }, start, R, look };
