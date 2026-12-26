// Shiftwing: the game itself (course, flight, forms, gates, hazards, scoring). No drawing here: the Original look
// (flat.js) and the 3D/HQ looks (world3d.js) read the state and draw it, so every look plays exactly the same.
//
// The course is a line through four reaches. The craft flies along it: s is the distance along the line, x the
// offset to the right of it, y the height above the sea. Turns in the line are handled by the line itself, so the
// player only steers within the corridor.

export const FINISH = 16000;
export const FORMS = [
  { id: "chrome", name: "Chrome", key: "1", col: "#c9a6ff", hint: "Armoured: rock only glances off", top: 1.07, turn: 0.86 },
  { id: "tide", name: "Tide", key: "2", col: "#35e2ff", hint: "Liquid: flies straight through waterfalls", top: 1.0, turn: 1.18 },
  { id: "frost", name: "Frost", key: "3", col: "#dff4ff", hint: "Frozen: shrugs off lava and freezing fog", top: 1.0, turn: 1.0 },
  { id: "ember", name: "Ember", key: "4", col: "#ff7a1a", hint: "Molten: melts ice walls, boost refills itself", top: 1.0, turn: 1.0 },
];
export const FORM_I = { chrome: 0, tide: 1, frost: 2, ember: 3 };
export const REACHES = [
  { id: "sea", name: "The Glass Sea", s0: 0, s1: 4000, W: 115, H: 0, form: 0 },
  { id: "fjord", name: "Falls Fjord", s0: 4000, s1: 8000, W: 62, H: 300, form: 1 },
  { id: "canyon", name: "Rime Canyon", s0: 8000, s1: 12000, W: 44, H: 190, form: 2 },
  { id: "rift", name: "Cinder Rift", s0: 12000, s1: 16000, W: 56, H: 170, form: 3 },
];
export const LEVELS = {
  easy: { name: "Easy", cruise: 140, gateR: 11.5, hazard: 0.65, medals: [138, 124, 115] },
  normal: { name: "Normal", cruise: 156, gateR: 9.5, hazard: 1, medals: [123, 111, 103] },
  hard: { name: "Hard", cruise: 172, gateR: 8, hazard: 1.3, medals: [112, 101, 94] },
};
export const BOOST_V = 72, YMIN = 2.2, YMAX = 62, GATE_PEN = 2;
// ice caves in Rime Canyon: a vault of ice overhead, so the ceiling drops while you're under it
export const CAVES = [[8900, 9650], [10700, 11250]];
const smc = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function caveW(s) { let w = 0; for (const [a, b] of CAVES) w = Math.max(w, smc(a - 60, a + 40, s) * (1 - smc(b - 40, b + 60, s))); return w; }
export const ceilAt = (s) => YMAX - (YMAX - 45) * caveW(s);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`; }

// ---------- the reaches: which one, and how far into the blend to the next ----------
export function reachAt(s) { let i = 0; while (i < 3 && s >= REACHES[i + 1].s0) i++; return REACHES[i]; }
// blended reach weights (for corridor width, colours): 350 m crossfades centred on each border
export function reachMix(s, out = [0, 0, 0, 0]) {
  out.fill(0); const B = 350;
  for (let i = 0; i < 4; i++) {
    const R = REACHES[i], a = i === 0 ? -1e9 : R.s0, b = i === 3 ? 1e9 : R.s1;
    out[i] = smooth(a - B, a + B, s) * (1 - smooth(b - B, b + B, s));
  }
  const t = out[0] + out[1] + out[2] + out[3]; for (let i = 0; i < 4; i++) out[i] /= t; return out;
}
const MIX = [0, 0, 0, 0];
export function halfWidth(s) { reachMix(s, MIX); let w = 0; for (let i = 0; i < 4; i++) w += MIX[i] * REACHES[i].W; return w + Math.sin(s * 0.0021) * 6 + Math.sin(s * 0.0057 + 1.3) * 4; }
export function wallHeight(s) { reachMix(s, MIX); let h = 0; for (let i = 0; i < 4; i++) h += MIX[i] * REACHES[i].H; return h; }

// ---------- the line: heading from a sum of smooth bends, then positions every 4 m ----------
const BENDS = [ // [start, length, curvature (1/m), positive turns right]
  [500, 900, 0.0006], [1700, 700, -0.0009], [2700, 800, 0.0007], [3500, 600, -0.0005],
  [4150, 420, 0.0024], [4700, 380, -0.0028], [5250, 500, 0.0022], [5900, 420, -0.0026], [6500, 450, 0.002], [7150, 420, -0.0024],
  [8100, 300, -0.0034], [8520, 300, 0.0036], [9000, 350, -0.003], [9600, 300, 0.0034], [10150, 320, -0.0032], [10700, 300, 0.0035], [11300, 300, -0.003],
  [12150, 450, 0.0022], [12800, 400, -0.0025], [13450, 500, 0.002], [14200, 450, -0.0022], [14900, 400, 0.0018], [15500, 300, -0.0012],
];
export function curvature(s) { let k = 0; for (const [a, l, c] of BENDS) if (s > a && s < a + l) k += c * Math.sin(Math.PI * (s - a) / l) ** 2; return k; }
export function buildCourse() {
  const DS = 4, N = Math.ceil((FINISH + 1600) / DS) + 2, X = new Float64Array(N), Z = new Float64Array(N), Hd = new Float64Array(N);
  let x = 0, z = 0, h = 0; const S0 = -800;
  for (let i = 0; i < N; i++) { const s = S0 + i * DS; X[i] = x; Z[i] = z; Hd[i] = h; const k = curvature(s); h += k * DS; x += Math.sin(h) * DS; z -= Math.cos(h) * DS; }
  const at = (s) => { const f = (s - S0) / DS, i = clamp(Math.floor(f), 0, N - 2); return [i, f - i]; };
  return {
    heading(s) { const [i, t] = at(s); return Hd[i] + (Hd[i + 1] - Hd[i]) * t; },
    // world point for course coordinates: out = [x, y, z]; forward is -z at s = 0
    point(s, off, out = [0, 0, 0], y = 0) {
      const [i, t] = at(s), px = X[i] + (X[i + 1] - X[i]) * t, pz = Z[i] + (Z[i + 1] - Z[i]) * t, h = Hd[i] + (Hd[i + 1] - Hd[i]) * t;
      out[0] = px + Math.cos(h) * off; out[1] = y; out[2] = pz + Math.sin(h) * off; return out;
    },
  };
}

// ---------- gates and hazards: built from "beats" (a gate and what follows it) ----------
// C T F E = the form a gate wants. Hazards: stacks (sea stacks: steer round, Chrome glances off), rocks (falling boulders/bombs:
// Chrome glances off), curtain (waterfall: Tide flies through), wall (ice wall across the canyon: Ember melts it), lava (lava fall:
// Frost flies through), fog (freezing fog: slows all but Frost).
const BEATS = [
  ["C", ""], ["C", "stacks"], ["C", "stacks"], ["C", ""], ["C", "stacks"], ["T", ""],
  ["T", "curtain"], ["T", "curtain2"], ["C", "rocks"], ["T", "curtain2"], ["T", "curtain"], ["F", ""],
  ["F", "fog"], ["E", "wall"], ["F", "fog"], ["E", "wall"], ["F", "fog"], ["E", "wall"],
  ["E", "rocks"], ["F", "lava"], ["E", "rocks"], ["F", "lava2"], ["C", "rocks"], ["E", ""],
];
const ELEM = { C: 0, T: 1, F: 2, E: 3 };
export const NGATES = BEATS.length;
export function buildLevel(level = "normal", seed = 11) {
  const L = LEVELS[level], R = rng(seed), gates = [], hz = [];
  let gx = 0, gy = 16;
  BEATS.forEach(([e, h], i) => {
    const s = 420 + i * 650, W = halfWidth(s) - 16;
    gx = clamp(gx + (R() - 0.5) * 70, -W, W); gy = clamp(gy + (R() - 0.5) * 18, 7, 34);
    gates.push({ i, s, x: gx, y: gy, form: ELEM[e], state: 0, t: 0 });
    const hs = s + 150 + R() * 60, Wh = halfWidth(hs);
    const side = R() < 0.5 ? -1 : 1;
    if (h === "stacks") {
      const n = Math.round(3 + 3 * L.hazard);
      for (let k = 0; k < n; k++) { const ss = s + 120 + k * (380 / n) + R() * 30; let x = (R() * 2 - 1) * (Wh - 20); if (Math.abs(x - gx) < 16 && ss - s < 160) x += 30 * Math.sign(x - gx || 1); hz.push({ kind: "stack", s: ss, x, r: 7 + R() * 7, done: false }); }
    } else if (h === "rocks") {
      const n = Math.round(2 + 3 * L.hazard);
      for (let k = 0; k < n; k++) { const ss = s + 140 + k * (420 / n) + R() * 40, sd = R() < 0.5 ? -1 : 1; hz.push({ kind: "rock", s: ss, side: sd, xl: (R() * 1.6 - 0.8) * Wh, yl: 4 + R() * 26, r: 4 + R() * 3, p: -1, done: false, hit: false }); }
    } else if (h.startsWith("curtain") || h.startsWith("lava")) {
      const two = h.endsWith("2"), kind = h.startsWith("lava") ? "lava" : "curtain";
      const span = 0.55 + 0.25 * Math.min(1, L.hazard);
      hz.push({ kind, s: hs, x0: side < 0 ? -Wh - 30 : Wh * (1 - 2 * span), x1: side < 0 ? -Wh + Wh * 2 * span : Wh + 30, done: false });
      if (two) hz.push({ kind, s: hs + 230, x0: side > 0 ? -Wh - 30 : Wh * (1 - 2 * span), x1: side > 0 ? -Wh + Wh * 2 * span : Wh + 30, done: false });
    } else if (h === "wall") {
      hz.push({ kind: "wall", s: hs + 40, done: false, broke: 0 });
    } else if (h === "fog") {
      hz.push({ kind: "fog", s: s + 90, s1: s + 90 + 380 + 120 * L.hazard, done: false });
    }
  });
  return { gates, hz };
}

// ---------- a run ----------
export function newRun({ level = "normal", course, seed = 11 } = {}) {
  const L = LEVELS[level], lv = buildLevel(level, seed);
  return {
    level, L, course, t: 0, state: "count", count: 3, events: [], gates: lv.gates, hz: lv.hz, next: 0,
    input: { sx: 0, sy: 0, boost: false, form: -1 },
    craft: { s: 0, x: 0, y: 14, v: L.cruise * 0.7, vx: 0, vy: 0, bank: 0, pitch: 0, form: 0, prevForm: 0, shift: 1, shiftCd: 0, boost: 0.35, boosting: false,
      chain: 1, best: 1, score: 0, hits: 0, passed: 0, missed: 0, phased: 0, top: 0, icing: 0, inFog: false, shake: 0, wallT: 0, splash: 0, heat: 0 },
    pen: 0, fx: [],
  };
}

function ev(G, type, o = {}) { o.type = type; G.events.push(o); }
function hit(G, kind, big, extra = {}) {
  const c = G.craft; c.v *= big ? 0.55 : 0.68; c.hits++; c.shake = big ? 1 : 0.6;
  if (c.chain > 1) ev(G, "chainLost", { n: c.chain }); c.chain = 1; ev(G, "hit", Object.assign({ kind, big }, extra));
}
function phase(G, kind, extra = {}) { const c = G.craft; c.phased++; c.score += 250; c.boost = Math.min(1, c.boost + 0.12); ev(G, "phase", Object.assign({ kind, pts: 250 }, extra)); }

export function step(G, dt) {
  const c = G.craft, I = G.input, L = G.L;
  if (G.state === "count") { G.count -= dt; if (G.count <= 0) { G.state = "run"; ev(G, "go"); } }
  const run = G.state === "run";
  if (run) G.t += dt;
  // forms
  c.shiftCd = Math.max(0, c.shiftCd - dt); c.shift = Math.min(1, c.shift + dt / 0.38);
  if (I.form >= 0 && I.form !== c.form && c.shiftCd <= 0 && G.state !== "won") { c.prevForm = c.form; c.form = I.form; c.shift = 0; c.shiftCd = 0.3; ev(G, "shift", { form: c.form }); }
  I.form = -1;
  const F = FORMS[c.form];
  // speed: back to cruise, boost on top; freezing fog slows every form but Frost
  const cruise = L.cruise * F.top * (1 - c.icing * 0.38);
  c.boosting = run && I.boost && c.boost > 0.02;
  if (c.boosting) c.boost = Math.max(0, c.boost - dt * 0.34);
  if (c.form === 3 && run) c.boost = Math.min(1, c.boost + dt * 0.045);   // Ember: boost refills by itself
  const target = (G.state === "count" ? L.cruise * 0.7 : cruise) + (c.boosting ? BOOST_V : 0);
  c.v += (target - c.v) * Math.min(1, dt * (c.v < target ? (c.form === 2 ? 0.5 : 0.36) : 1.1));
  if (G.state === "won") c.v += (L.cruise * 0.8 - c.v) * Math.min(1, dt * 0.8);
  c.top = Math.max(c.top, c.v);
  // steering: x and y velocities ease toward the stick, quicker for Tide, heavier for Chrome
  const turn = F.turn, W = halfWidth(c.s), k = G.course ? curvature(c.s) : 0;
  const tvx = (run || G.state === "won" ? I.sx : 0) * 58 * turn, tvy = (run ? I.sy : 0) * 34 * turn;
  c.vx += (tvx - c.vx) * Math.min(1, dt * 4.2 * turn); c.vy += (tvy - c.vy) * Math.min(1, dt * 4.6 * turn);
  c.vx -= c.v * c.v * k * 0.0016 * dt * 60 * 0.12;   // turns pull the craft to the outside a little
  c.s += c.v * dt; c.x += c.vx * dt; c.y += c.vy * dt;
  c.bank += (clamp(-c.vx / 50 - k * c.v * 0.9, -1.2, 1.2) - c.bank) * Math.min(1, dt * 5);
  c.pitch += (clamp(c.vy / 60, -0.5, 0.5) - c.pitch) * Math.min(1, dt * 5);
  // walls, sea and ceiling
  const lim = W - 5; c.wallT = Math.max(0, c.wallT - dt);
  if (Math.abs(c.x) > lim) { const sg = Math.sign(c.x); c.x = sg * lim; if (c.vx * sg > 0) c.vx = -c.vx * 0.4; if (wallHeight(c.s) > 30) { c.v *= 1 - 0.35 * dt; if (c.wallT <= 0) { ev(G, "scrape", { side: sg }); c.wallT = 0.5; c.shake = Math.max(c.shake, 0.35); } } }
  if (c.y < YMIN) { c.y = YMIN; if (c.vy < 0) c.vy = -c.vy * 0.3; c.v *= 1 - 0.25 * dt; if (c.splash <= 0) ev(G, "skim"); c.splash = 0.25; }
  c.splash = Math.max(0, c.splash - dt);
  { const top = ceilAt(c.s); if (c.y > top) { c.y = top; if (c.vy > 0) c.vy = 0; } }
  c.shake = Math.max(0, c.shake - dt * 1.6);
  if (!run) { stepHazardsIdle(G, dt); return; }

  // gates
  const g = G.gates[G.next];
  if (g && c.s >= g.s) {
    const R = L.gateR * (c.form === 1 ? 1.08 : 1), d = Math.hypot(c.x - g.x, c.y - g.y);
    if (d < R) {
      g.state = 1; g.t = 0; c.passed++;
      const match = g.form === c.form; if (match) c.chain = Math.min(10, c.chain + 1); else { if (c.chain > 1) ev(G, "chainLost", { n: c.chain }); c.chain = 1; }
      c.best = Math.max(c.best, c.chain); const pts = 100 * (match ? c.chain : 1); c.score += pts; if (match) c.boost = Math.min(1, c.boost + 0.22);
      ev(G, "gate", { i: g.i, match, pts, chain: c.chain, perfect: d < R * 0.35 });
    } else { g.state = 2; g.t = 0; c.missed++; G.pen += GATE_PEN; if (c.chain > 1) ev(G, "chainLost", { n: c.chain }); c.chain = 1; ev(G, "miss", { i: g.i }); }
    G.next++;
  }
  for (const q of G.gates) if (q.state) q.t += dt;
  // hazards
  c.inFog = false; let icingT = 0;
  for (const h of G.hz) {
    const ds = h.s - c.s;
    if (h.kind === "fog") { if (c.s > h.s && c.s < h.s1) { c.inFog = true; if (c.form !== 2) icingT = 1; } if (!h.done && c.s > h.s1) { h.done = true; } if (!h.warned && ds < 260 && ds > 0) { h.warned = true; ev(G, "warn", { kind: "fog" }); } continue; }
    if (h.done && h.kind !== "rock") continue;
    if (h.kind === "stack") {
      if (Math.abs(ds) < h.r + 2 && Math.abs(c.x - h.x) < h.r + 3.5) {
        h.done = true;
        if (c.form === 0) { c.v *= 0.9; c.vx = Math.sign(c.x - h.x || 1) * 30; c.shake = 0.4; ev(G, "glance", { kind: "stack" }); c.score += 100; }
        else { c.vx = Math.sign(c.x - h.x || 1) * 35; hit(G, "stack", true, { s: h.s, x: h.x }); }
      } else if (ds < -h.r - 3) { h.done = true; if (Math.abs(c.x - h.x) < h.r + 9) ev(G, "near"); }
    } else if (h.kind === "rock") {
      // a boulder (or a lava bomb) launched from the cliff top so it crosses the corridor as the craft arrives
      const tArr = ds / Math.max(60, c.v);
      if (h.p < 0 && tArr < 2.6 && ds > 0) { h.p = 0; ev(G, "rockfall", { s: h.s }); }
      if (h.p >= 0 && h.p < 1.6) {
        h.p += dt / 2.4; const P = rockPos(G, h);
        if (!h.hit && Math.abs(P[0] - c.s) < h.r + 3 && Math.abs(P[1] - c.x) < h.r + 4 && Math.abs(P[2] - c.y) < h.r + 2.5) {
          h.hit = true; if (c.form === 0) { c.v *= 0.92; c.shake = 0.45; ev(G, "glance", { kind: "rock" }); c.score += 100; } else hit(G, "rock", false);
        }
      }
    } else if (h.kind === "curtain" || h.kind === "lava") {
      if (ds < 0) { h.done = true; if (c.x > h.x0 - 3 && c.x < h.x1 + 3) {
        const ok = h.kind === "curtain" ? c.form === 1 : c.form === 2; if (ok) phase(G, h.kind); else { hit(G, h.kind, false); if (h.kind === "lava") c.heat = 1; } } }
      else if (!h.warned && ds < 300) { h.warned = true; ev(G, "warn", { kind: h.kind }); }
    } else if (h.kind === "wall") {
      if (ds < 0) { h.done = true; h.broke = 1; if (c.form === 3) phase(G, "wall"); else { hit(G, "wall", true); c.v *= 0.85; } ev(G, "shatter", { s: h.s }); }
      else if (!h.warned && ds < 340) { h.warned = true; ev(G, "warn", { kind: "wall" }); }
    }
  }
  c.icing += ((icingT ? 1 : 0) - c.icing) * Math.min(1, dt * (icingT ? 0.9 : 2.2));
  if (c.inFog && c.form === 2) c.boost = Math.min(1, c.boost + dt * 0.05);
  c.heat = Math.max(0, c.heat - dt * 0.8);
  stepHazardsIdle(G, dt, true);
  if (c.s >= FINISH) { G.state = "won"; ev(G, "finish"); }
}
function stepHazardsIdle(G, dt, skip) { if (skip) return; for (const h of G.hz) if (h.kind === "rock" && h.p >= 0 && h.p < 1.6) h.p += dt / 2.4; }
// a rock's position in course coordinates: [s, x, y]
export function rockPos(G, h, out = [0, 0, 0]) {
  const p = Math.max(0, h.p), W = halfWidth(h.s), x0 = h.side * (W + 30), y0 = wallHeight(h.s) * 0.75 + 20;
  // flies on a parabola from the cliff top through (xl, yl) at p = 1, then on into the sea
  const xl = h.xl, yl = h.yl; out[0] = h.s; out[1] = x0 + (xl - x0) * p;
  const g = 2 * (y0 - yl) - 0; out[2] = y0 + (yl - y0) * p - g * 0.35 * p * (1 - p);
  if (p > 1) out[2] = yl - (p - 1) * (p - 1) * 160 - (p - 1) * 40;
  return out;
}
export const medal = (G, t) => { const m = G.L.medals; return t <= m[2] ? "gold" : t <= m[1] ? "silver" : t <= m[0] ? "bronze" : null; };
export const totalTime = (G) => G.t + G.pen;

// ---------- a bot that flies the course (the menu's attract run and the medal tuning) ----------
export function botThink(G, B, dt) {
  const c = G.craft; B.t = (B.t || 0) - dt; const react = B.react || 0;
  if (B.t > 0) return; B.t = 0.08 + react * 0.4;
  // the next gate, and the next hazard that wants a form
  const g = G.gates[G.next]; let tx = g ? g.x : 0, ty = g ? g.y : 14, form = g ? g.form : c.form;
  let need = -1, needS = 1e9, needH = null;
  for (const h of G.hz) {
    const ds = h.s - c.s; if (ds < -5 || ds > 420 || h.done) continue;
    const f = h.kind === "curtain" ? 1 : h.kind === "lava" ? 2 : h.kind === "wall" ? 3 : h.kind === "fog" ? 2 : -1;
    if (h.kind === "fog" && c.s < h.s1 && ds < 300) { need = 2; needS = Math.max(0, ds); needH = h; }
    if (f >= 0 && ds < needS && h.kind !== "fog") { const crosses = h.kind === "wall" || (tx > h.x0 - 6 && tx < h.x1 + 6) || (c.x > h.x0 - 6 && c.x < h.x1 + 6); if (crosses) { need = f; needS = ds; needH = h; } }
  }
  const gds = g ? g.s - c.s : 1e9;
  if (need >= 0 && (needS < gds - 40 || gds > 300)) form = need;
  // a sloppy bot misses some shifts and some aims (decided once per hazard and per gate, like a person who wasn't looking)
  if (B.skill < 1 && need >= 0 && form === need) { B.miss = B.miss || new Map(); if (!B.miss.has(needH)) B.miss.set(needH, Math.random() > B.skill); if (B.miss.get(needH)) form = c.form; }
  if (B.noise && g) { B.off = B.off || {}; if (!(g.i in B.off)) B.off[g.i] = [(Math.random() - 0.5) * 2 * B.noise, (Math.random() - 0.5) * 2 * B.noise * 0.6]; tx += B.off[g.i][0]; ty += B.off[g.i][1]; }
  // steer round sea stacks and rocks in the way
  for (const h of G.hz) {
    if (h.kind === "stack" && !h.done) { const ds = h.s - c.s; if (ds > 0 && ds < 220 && Math.abs(tx - h.x) < h.r + 10) tx = h.x + Math.sign(tx - h.x || 1) * (h.r + 12); }
  }
  B.form = form; B.tx = tx; B.ty = ty;
}
export function botDrive(G, B, dt) {
  botThink(G, B, dt); const c = G.craft;
  G.input.sx = clamp((B.tx - c.x) * 0.08 - c.vx * 0.012, -1, 1); G.input.sy = clamp((B.ty - c.y) * 0.12 - c.vy * 0.02, -1, 1);
  if (B.form !== c.form) G.input.form = B.form;
  G.input.boost = c.boost > (B.save ? 0.6 : 0.3) && c.icing < 0.5;
}
