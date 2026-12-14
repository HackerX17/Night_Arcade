<script>
"use strict";
// =====================================================================================================================
// Shadow Courier. Deliver parcels to glowing doors across a city at night without being seen. Street lamps, sweeping
// searchlights and patrol drones throw light on the streets; buildings and trees cast the shadows you move in. While light
// touches you a detection meter fills (slower when you sneak or dash); fill it and you're spotted, lose a life and go back to
// your last drop. Twelve districts, each a new map, plus a daily route that's the same for everyone.
// Units: the city is a grid of tiles one unit across; x runs right, y runs down; time in seconds.
// =====================================================================================================================
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const wrap = (x) => { x = (x + Math.PI) % TAU; if (x < 0) x += TAU; return x - Math.PI; };
const DEBUG = /debug/.test(location.hash);
if (DEBUG) addEventListener("error", (e) => { const d = document.createElement("pre"); d.style.cssText = "position:fixed;left:0;bottom:0;z-index:99;margin:0;padding:6px;max-width:100vw;white-space:pre-wrap;font:11px monospace;color:#fff;background:#a00"; d.textContent = `${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})`; document.body.appendChild(d); });
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const CALM = () => !!window.ARCADE_CALM;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: the game still runs */ } } };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const LAMPC = [255, 186, 96], SEARCHC = [200, 226, 255], DRONEC = [255, 58, 140], GOLD = [255, 210, 63], VIOLET = [150, 110, 255], MINT = [90, 255, 190], CREAM = [238, 240, 255];

// ---------- tuning: every number the fairness check depends on lives here ----------
const WALK = 3.2, SNEAK = 1.6;              // tiles a second
const DASHV = 8.5, DASHT = 0.26, DASHCD = 1.5; // a dash: speed, how long, how long before the next
const RAD = 0.3;                            // the courier's size
const GAIN = 1.3;                           // detection a second in full light while walking (fills in under a second)
const DECAY = 0.6, DECAY_WAIT = 0.35;       // in the dark the meter drains, after a short wait
const MOVEF = { walk: 1, sneak: 0.5, dash: 0.4, still: 0.6 };
const LAMP = { r: 1.9, k: 0.55 };           // street lamps: a pool of warm light, dim
const SEARCH = { half: 0.2, k: 1 };         // searchlights: a narrow sweeping beam
const DRONE = { half: 0.5, range: 4, glow: 1.1, k: 1.25 };   // drones: a wide cone ahead and a glow round them
const LIVES = 3, INV = 1.6;
const PLAN = { step: 1 / WALK, mlim: 0.7, kmax: 700 };          // the route planner behind the attract run and the par times
const DISTRICTS = [   // each a new map; seeds were checked by the route planner (every drop reachable with room to spare)
  { name: "Canal Row", sub: "Lamps and long shadows", seed: 1101 },
  { name: "Market Lanes", sub: "Your first searchlight", seed: 2203 },
  { name: "Lantern Quarter", sub: "More lamps, more alleys", seed: 3301 },
  { name: "Old Docks", sub: "A drone on patrol", seed: 4409 },
  { name: "Tower Park", sub: "Trees to hide behind", seed: 5501 },
  { name: "Foundry", sub: "Beams that cross", seed: 6607 },
  { name: "Glass Heights", sub: "Two drones", seed: 7703 },
  { name: "Rail Yards", sub: "Wide open avenues", seed: 8801 },
  { name: "Neon Mile", sub: "Lights everywhere", seed: 9907 },
  { name: "Harbour Gate", sub: "Fast sweeps", seed: 10103 },
  { name: "Skyline", sub: "Drones and beams", seed: 11003 },
  { name: "Citadel", sub: "The whole city is watching", seed: 12007 },
];
const DAILY_D = 0.62;
const CAUGHT = ["Spotted", "Seen", "Lit up"];

// ---------- save ----------
const save = Object.assign({ unlocked: 1, best: {}, stars: {}, daily: {}, runs: 0, drops: 0 }, (() => { try { return JSON.parse(store.get("courier-save")) || {}; } catch (e) { return {}; } })());
const persist = () => store.set("courier-save", JSON.stringify(save));

// ---------- the city: a grid of streets, blocks, alleys and parks; lamps, searchlights and drones; doors to deliver to ----------
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const ri = (a, b) => a + ((rnd() * (b - a + 1)) | 0);
const OPEN = 0, BLD = 1, TREE = 3;   // cells: open ground (street, alley, park), a building, a tree
function genMap(sd, d) {
  seed = sd; for (let i = 0; i < 5; i++) rnd();
  const w = Math.round(lerp(19, 25, d)), h = Math.round(lerp(27, 39, d));
  const cells = new Uint8Array(w * h).fill(BLD), kind = new Uint8Array(w * h);   // kind: 0 building, 1 street, 2 alley, 3 park
  const lines = (n) => { const out = []; let x = 1; for (;;) { const wd = rnd() < lerp(0.1, 0.3, d) ? 2 : 1; for (let k = 0; k < wd; k++) out.push(x + k); x += wd; const bw = ri(3, 5); if (x + bw >= n - 2) break; x += bw; }
    const last = n - 2; if (!out.includes(last)) { for (let k = out[out.length - 1] + 1; k <= last; k++) if (last - k < 1 || k === last) out.push(k); } return out; };
  const xs = lines(w), ys = lines(h);
  const sx = new Set(xs), sy = new Set(ys);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (sx.has(x) || sy.has(y)) { cells[y * w + x] = OPEN; kind[y * w + x] = 1; }
  // blocks: the runs of building between streets
  const runs = (set, n) => { const r = []; let a = -1; for (let i = 1; i < n - 1; i++) { if (!set.has(i)) { if (a < 0) a = i; } else if (a >= 0) { r.push([a, i - 1]); a = -1; } } if (a >= 0) r.push([a, n - 2]); return r; };
  const bxs = runs(sx, w), bys = runs(sy, h), blocks = [];
  for (const [x0, x1] of bxs) for (const [y0, y1] of bys) blocks.push({ x0, x1, y0, y1 });
  for (const b of blocks) {
    const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
    if (bw * bh >= 9 && rnd() < lerp(0.16, 0.08, d)) {   // a park: open ground with a few trees to hide behind
      b.park = true;
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { cells[y * w + x] = OPEN; kind[y * w + x] = 3; }
      const n = Math.max(1, Math.round(bw * bh / 6));
      for (let i = 0; i < n; i++) { const x = ri(b.x0, b.x1), y = ri(b.y0, b.y1); if ((x + y) % 2 === 0 || bw * bh < 12) cells[y * w + x] = TREE; }
    } else if (rnd() < lerp(0.45, 0.3, d) && (bw >= 3 || bh >= 3)) {   // an alley cut through: a dark shortcut
      if (bh >= 3 && (bw < 3 || rnd() < 0.5)) { const y = ri(b.y0 + 1, b.y1 - 1); for (let x = b.x0; x <= b.x1; x++) { cells[y * w + x] = OPEN; kind[y * w + x] = 2; } }
      else { const x = ri(b.x0 + 1, b.x1 - 1); for (let y = b.y0; y <= b.y1; y++) { cells[y * w + x] = OPEN; kind[y * w + x] = 2; } }
    }
  }
  const M = { w, h, cells, kind, xs, ys, blocks, d, seed: sd, lamps: [], search: [], drones: [], doors: [], start: null };
  // the safehouse: on the bottom street, near the middle
  const yb = ys[ys.length - 1]; let best = null;
  for (let x = 1; x < w - 1; x++) if (cells[yb * w + x] === OPEN && kind[yb * w + x] === 1) { const sc = Math.abs(x - w / 2); if (!best || sc < best.sc) best = { x, sc }; }
  M.start = { x: best.x + 0.5, y: yb + 0.5 };
  const nearStart = (x, y, r) => Math.hypot(x - M.start.x, y - M.start.y) < r;
  // lamps at some crossings and along the streets (never in the alleys)
  for (const y of ys) for (const x of xs) if (rnd() < lerp(0.3, 0.5, d) && !nearStart(x + 0.5, y + 0.5, 4)) M.lamps.push({ x: x + 0.5, y: y + 0.5, flick: d > 0.5 && rnd() < 0.25 ? 2 + rnd() * 2 : 0, ph: rnd() * 10 });
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (kind[i] !== 1 || (sx.has(x) && sy.has(y))) continue;
    if (rnd() < lerp(0.045, 0.08, d) && !nearStart(x + 0.5, y + 0.5, 4) && !M.lamps.some((l) => Math.hypot(l.x - x - 0.5, l.y - y - 0.5) < 3.2)) M.lamps.push({ x: x + 0.5, y: y + 0.5, flick: 0, ph: 0 });
  }
  // searchlights on rooftops at the street's edge
  const ns = Math.round(lerp(0, 6, d) + (d > 0.05 ? 0.4 : 0));
  for (let tries = 0; M.search.length < ns && tries < 400; tries++) {
    const x = ri(0, w - 1), y = ri(0, h - 1); if (cells[y * w + x] !== BLD) continue;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const X = x + dx, Y = y + dy; return X > 0 && Y > 0 && X < w - 1 && Y < h - 1 && cells[Y * w + X] === OPEN && kind[Y * w + X] === 1; });
    if (!dirs.length) continue;
    const [dx, dy] = dirs[(rnd() * dirs.length) | 0], ox = x + 0.5 + dx * 0.55, oy = y + 0.5 + dy * 0.55;
    if (M.search.some((q) => Math.hypot(q.x - ox, q.y - oy) < 5) || nearStart(ox, oy, 6)) continue;
    M.search.push({ x: ox, y: oy, base: Math.atan2(dy, dx) + (rnd() - 0.5) * 0.8, amp: lerp(0.6, 1.1, d) * (0.8 + rnd() * 0.4), per: lerp(7.5, 4.6, d) * (0.85 + rnd() * 0.3), ph: rnd() * TAU, range: lerp(7, 10, d) });
  }
  // drones patrol the ring of streets round a block
  const nd = d < 0.2 ? 0 : Math.round(lerp(0.4, 3.6, d));
  const cand = blocks.filter((b) => !b.park).sort(() => rnd() - 0.5);
  for (const b of cand) {
    if (M.drones.length >= nd) break;
    const pts = [[b.x0 - 0.5, b.y0 - 0.5], [b.x1 + 1.5, b.y0 - 0.5], [b.x1 + 1.5, b.y1 + 1.5], [b.x0 - 0.5, b.y1 + 1.5]];
    if (pts.some(([px, py]) => nearStart(px, py, 4.5))) continue;
    if (rnd() < 0.5) pts.reverse();
    let L = 0; const seg = pts.map((p, i) => { const q = pts[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = { p, q, l, s0: L }; L += l; return o; });
    M.drones.push({ seg, L, v: lerp(1.3, 2.3, d) * (0.9 + rnd() * 0.2), ph: rnd() * L });
  }
  // the doors: building walls that face open ground, far from the safehouse and from each other
  const nDoor = clamp(3 + Math.floor(d * 4), 3, 6), pool = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (cells[y * w + x] !== BLD) continue;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const X = x + dx, Y = y + dy; if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1 || cells[Y * w + X] !== OPEN) continue;
      pool.push({ bx: x, by: y, x: X + 0.5 - dx * 0.2, y: Y + 0.5 - dy * 0.2, tx: X, ty: Y, dx, dy }); }
  }
  const far = pool.filter((p) => !nearStart(p.x, p.y, 7));
  while (M.doors.length < nDoor && far.length) {
    let bestD = null, bs = -1;
    for (let k = 0; k < 40; k++) { const p = far[(rnd() * far.length) | 0]; const dm = Math.min(...M.doors.map((q) => Math.hypot(q.x - p.x, q.y - p.y)), 99); if (dm > bs) { bs = dm; bestD = p; } }
    if (bs < 5 && M.doors.length) break;
    M.doors.push(Object.assign({ done: false }, bestD)); far.splice(far.indexOf(bestD), 1);
  }
  M.doors.sort((p, q) => q.y - p.y);
  prepLight(M);
  return M;
}
const isOpen = (M, x, y) => x >= 0 && y >= 0 && x < M.w && y < M.h && M.cells[(y | 0) * M.w + (x | 0)] === OPEN;
const blocksLight = (M, X, Y) => X < 0 || Y < 0 || X >= M.w || Y >= M.h || M.cells[Y * M.w + X] !== OPEN;
// walk a ray through the grid; return how far it gets before a building or a tree (or max)
function rayLen(M, x0, y0, dx, dy, max) {
  let X = Math.floor(x0), Y = Math.floor(y0); const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const tdx = dx ? Math.abs(1 / dx) : 1e9, tdy = dy ? Math.abs(1 / dy) : 1e9;
  let tx = dx ? ((dx > 0 ? X + 1 - x0 : x0 - X) * tdx) : 1e9, ty = dy ? ((dy > 0 ? Y + 1 - y0 : y0 - Y) * tdy) : 1e9;
  for (;;) {
    let tt; if (tx < ty) { tt = tx; tx += tdx; X += sx; } else { tt = ty; ty += tdy; Y += sy; }
    if (tt >= max) return max;
    if (blocksLight(M, X, Y)) return tt;
  }
}
const los = (M, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); return L < 1e-6 || rayLen(M, x0, y0, dx / L, dy / L, L) >= L - 1e-6; };
function prepLight(M) {
  // the lit shape of each lamp never changes, so work it out once
  for (const l of M.lamps) l.poly = lightPoly(M, l.x, l.y, 0, TAU, LAMP.r, 56);
  M.lampTile = new Float32Array(M.w * M.h * 4);   // planner cache: lamp light at quarter points of every tile
}
function lightPoly(M, x, y, a0, span, r, n) { const out = []; for (let i = 0; i <= n; i++) { const an = a0 + span * i / n, dx = Math.cos(an), dy = Math.sin(an), L = rayLen(M, x, y, dx, dy, r); out.push(x + dx * L, y + dy * L); } return out; }
const searchAng = (q, T) => q.base + q.amp * Math.sin(TAU * T / q.per + q.ph);
function dronePose(dr, T) {
  let u = ((dr.ph + dr.v * T) % dr.L + dr.L) % dr.L, sg = dr.seg[0];
  for (const g2 of dr.seg) if (u >= g2.s0 && u < g2.s0 + g2.l) { sg = g2; break; }
  const k = (u - sg.s0) / sg.l, x = lerp(sg.p[0], sg.q[0], k), y = lerp(sg.p[1], sg.q[1], k);
  let hd = Math.atan2(sg.q[1] - sg.p[1], sg.q[0] - sg.p[0]);
  const into = u - sg.s0, left = sg.s0 + sg.l - u;   // turn smoothly through the corners
  if (left < 0.5) { const nx = dr.seg[(dr.seg.indexOf(sg) + 1) % dr.seg.length], h2 = Math.atan2(nx.q[1] - nx.p[1], nx.q[0] - nx.p[0]); hd += wrap(h2 - hd) * (0.5 - left); }
  else if (into < 0.5) { const pv = dr.seg[(dr.seg.indexOf(sg) + dr.seg.length - 1) % dr.seg.length], h0 = Math.atan2(pv.q[1] - pv.p[1], pv.q[0] - pv.p[0]); hd += wrap(h0 - hd) * (0.5 - into); }
  return { x, y, hd };
}
const lampOn = (l, T) => !l.flick || ((T + l.ph) % (l.flick + 1.1)) < l.flick;
// how strongly light falls on a point at time T (0 = in shadow); src says what kind, for the colour of the warning
function lightAt(M, px, py, T, out) {
  let best = 0, src = 0;
  for (const l of M.lamps) { const dx = px - l.x, dy = py - l.y; if (dx * dx + dy * dy < LAMP.r * LAMP.r && lampOn(l, T) && LAMP.k > best && los(M, l.x, l.y, px, py)) { best = LAMP.k; src = 1; } }
  for (const q of M.search) { const dx = px - q.x, dy = py - q.y, dd = Math.hypot(dx, dy); if (dd < q.range && dd > 0.05 && Math.abs(wrap(Math.atan2(dy, dx) - searchAng(q, T))) < SEARCH.half && SEARCH.k > best && los(M, q.x, q.y, px, py)) { best = SEARCH.k; src = 2; } }
  for (const dr of M.drones) { const p = dronePose(dr, T), dx = px - p.x, dy = py - p.y, dd = Math.hypot(dx, dy);
    if ((dd < DRONE.glow || (dd < DRONE.range && Math.abs(wrap(Math.atan2(dy, dx) - p.hd)) < DRONE.half)) && DRONE.k > best && los(M, p.x, p.y, px, py)) { best = DRONE.k; src = 3; } }
  if (out) out.src = src;
  return best;
}

// ---------- the route planner: a search over tiles and time that keeps the meter under PLAN.mlim. The attract run, the par
// times and the tests all use it; it proves every drop of every map can be reached without being spotted ----------
function planRoute(M, fx, fy, goals, T0, m0, opt = {}) {
  const step = PLAN.step, mlim = opt.mlim || PLAN.mlim, kmax = opt.kmax || PLAN.kmax, w = M.w;
  const goalSet = new Set(goals.map((gq) => gq.ty * w + gq.tx));
  const hx = (x, y) => Math.min(...goals.map((gq) => Math.abs(gq.tx - x) + Math.abs(gq.ty - y)));
  const best = new Map(), heap = [];
  const push = (n) => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= n.f) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].f < (m === i ? last.f : heap[m].f)) m = l; if (r < heap.length && heap[r].f < (m === i ? last.f : heap[m].f)) m = r; if (m === i) break; heap[i] = heap[m]; i = m; } heap[i] = last; } return top; };
  const lit = (x, y, T) => lightAt(M, x, y, T);
  push({ x: fx, y: fy, k: 0, m: m0, f: hx(fx, fy), prev: null });
  let pops = 0;
  while (heap.length) {
    const n = pop(); if (++pops > (opt.maxPops || 400000)) return null;
    if (goalSet.has(n.y * w + n.x)) { const path = []; for (let p = n; p; p = p.prev) path.push({ x: p.x, y: p.y, t: T0 + p.k * step }); path.reverse(); return { path, T: T0 + n.k * step, m: n.m, goal: n.y * w + n.x }; }
    if (n.k >= kmax) continue;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = n.x + dx, Y = n.y + dy; if (!isOpen(M, X, Y)) continue;
      const Ta = T0 + n.k * step, Tb = Ta + step;
      const L = Math.max(lit(n.x + 0.5 + dx * 0.5, n.y + 0.5 + dy * 0.5, Ta + step * 0.5), lit(X + 0.5, Y + 0.5, Tb), dx || dy ? lit(n.x + 0.5 + dx * 0.25, n.y + 0.5 + dy * 0.25, Ta + step * 0.25) : 0, dx || dy ? lit(n.x + 0.5 + dx * 0.75, n.y + 0.5 + dy * 0.75, Ta + step * 0.75) : 0);
      const m = L > 0 ? n.m + GAIN * L * (dx || dy ? MOVEF.walk : MOVEF.still) * step : Math.max(0, n.m - DECAY * (step - DECAY_WAIT * 0.5));
      if (m > mlim) continue;
      const key = (Y * w + X) * 1024 + n.k + 1, bm = best.get(key);
      if (bm !== undefined && bm <= m + 1e-6) continue; best.set(key, m);
      push({ x: X, y: Y, k: n.k + 1, m, f: n.k + 1 + hx(X, Y) + m * 0.5, prev: n });
    }
  }
  return null;
}
// plan a whole run: from the safehouse to each door in turn, the nearest reachable first
function planRun(M, opt = {}) {
  const left = M.doors.map((d, i) => ({ tx: d.tx, ty: d.ty, i })); let fx = Math.floor(M.start.x), fy = Math.floor(M.start.y), T = 0, m = 0; const legs = [];
  while (left.length) {
    const r = planRoute(M, fx, fy, left, T, m, opt); if (!r) return { ok: false, legs, T, left: left.length };
    const gi = left.findIndex((q) => q.ty * M.w + q.tx === r.goal); legs.push({ door: left[gi].i, path: r.path }); left.splice(gi, 1);
    fx = r.path[r.path.length - 1].x; fy = r.path[r.path.length - 1].y; T = r.T; m = r.m;
  }
  return { ok: true, legs, T };
}

// ---------- the state ----------
let state = "menu", mode = "district", dist = 0, map = null, paused = false, T = 0, frameDt = 1 / 60, t = 0;
let cx = 0, cy = 0, vx = 0, vy = 0, face = -Math.PI / 2, moveMode = "still", meter = 0, litNow = 0, litSrc = 0, sinceLit = 9, dashT = 0, dashCD = 0, inv = 0;
let lives = LIVES, spots = 0, drops = 0, elapsed = 0, check = null, over = null, flash = 0, shake = 0, par = 0, steps = 0, sparks = [], trail = [];
let camX = 0, camY = 0;
const litOut = { src: 0 };
function districtD(i) { return i / (DISTRICTS.length - 1); }
function load(m, i, sd, d) {
  mode = m; dist = i; map = genMap(sd, d); T = 0; elapsed = 0; meter = 0; lives = LIVES; spots = 0; drops = 0; dashT = 0; dashCD = 0; inv = 0; flash = 0; shake = 0; sparks = []; trail = [];
  cx = map.start.x; cy = map.start.y; vx = vy = 0; face = -Math.PI / 2; check = { x: cx, y: cy }; over = null; camX = cx; camY = cy - 2; steps = 0;
  const pr = planRun(map); par = pr.ok ? Math.ceil(pr.T * 1.4 / 5) * 5 : 0; return pr;
}
const dailySeed = () => { const dt = new Date(); return dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate(); };
const dailyKey = () => String(dailySeed());

// ---------- one physics step ----------
const DT = 1 / 120;
let ix = 0, iy = 0, im = 0, sneakKey = false, dashReq = false;   // what the player asks for: a direction, how hard, sneak, dash
function step(h) {
  T += h; t += h;
  if (state === "play") elapsed += h;
  dashCD = Math.max(0, dashCD - h); inv = Math.max(0, inv - h);
  const live = state === "play" || state === "menu";
  if (!live) { vx *= Math.max(0, 1 - h * 10); vy *= Math.max(0, 1 - h * 10); return; }
  // moving: a dash, a walk or a sneak; a short drag or Shift sneaks
  if (dashReq && dashCD <= 0 && dashT <= 0) { dashT = DASHT; dashCD = DASHCD; if (im < 0.1) { ix = Math.cos(face); iy = Math.sin(face); im = 1; } sfx.dash(); burst(cx, cy, VIOLET, 6); }
  dashReq = false;
  let sp = 0;
  if (dashT > 0) { dashT -= h; sp = DASHV; moveMode = "dash"; }
  else if (im < 0.12) { moveMode = "still"; }
  else { const sneak = sneakKey || im < 0.6; moveMode = sneak ? "sneak" : "walk"; sp = sneak ? SNEAK : WALK; }
  let tx = 0, ty = 0; if (im > 0.01) { const L = Math.hypot(ix, iy) || 1; tx = ix / L * sp; ty = iy / L * sp; }
  const acc = dashT > 0 ? 80 : 30;
  vx += clamp(tx - vx, -acc * h, acc * h); vy += clamp(ty - vy, -acc * h, acc * h);
  if (Math.hypot(vx, vy) > 0.3) face = Math.atan2(vy, vx);
  moveCirc(vx * h, vy * h);
  if (moveMode === "walk") { steps += WALK * h; if (steps > 0.9) { steps = 0; sfx.step(); } }
  // light and the meter
  litNow = lightAt(map, cx, cy, T, litOut); litSrc = litOut.src;
  if (state === "play") {
    if (litNow > 0 && inv <= 0) { meter += GAIN * litNow * MOVEF[moveMode] * h; sinceLit = 0; }
    else { sinceLit += h; if (sinceLit > DECAY_WAIT) meter = Math.max(0, meter - DECAY * h); }
    if (meter >= 1) spotted();
    for (const dr of map.doors) if (!dr.done && Math.hypot(dr.x - cx, dr.y - cy) < 0.75) deliver(dr);
  }
}
function moveCirc(dx, dy) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.15));
  for (let i = 0; i < n; i++) {
    cx += dx / n; if (hits(cx, cy)) { cx -= dx / n; vx = 0; }
    cy += dy / n; if (hits(cx, cy)) { cy -= dy / n; vy = 0; }
  }
}
function hits(x, y) {   // does a circle at x, y overlap a building or a tree?
  for (let Y = Math.floor(y - RAD); Y <= Math.floor(y + RAD); Y++) for (let X = Math.floor(x - RAD); X <= Math.floor(x + RAD); X++) {
    if (isOpen(map, X, Y)) continue; const nx = clamp(x, X, X + 1), ny = clamp(y, Y, Y + 1); if ((x - nx) ** 2 + (y - ny) ** 2 < RAD * RAD) return true; }
  return false;
}
function deliver(dr) {
  dr.done = true; drops++; save.drops++; check = { x: dr.tx + 0.5, y: dr.ty + 0.5 }; meter = Math.max(0, meter - 0.25); sfx.drop(); burst(dr.x, dr.y, GOLD, 14);
  const left = map.doors.filter((q) => !q.done).length;
  if (left) banner("Delivered", "#ffd23f", left === 1 ? "One parcel left" : `${left} parcels left`);
  else finish();
}
function spotted() {
  spots++; lives--; meter = 1; flash = 1; shake = 0.8; sfx.alarm(); if (!CALM()) try { navigator.vibrate && navigator.vibrate(lives <= 0 ? [90, 50, 180] : 80); } catch (e) { /* no vibration */ }
  state = "caught"; over = { t: 0, by: litSrc };
  banner(pick2(CAUGHT), "#ff3a8c", lives > 0 ? (lives === 1 ? "Last chance. Back to your last drop" : `Back to your last drop · ${lives} lives left`) : "");
}
function burst(x, y, c, n) { for (let i = 0; i < n; i++) { const an = Math.random() * TAU, v = 1 + Math.random() * 3; sparks.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: 0.5 + Math.random() * 0.4, c }); } }
function finish() {
  state = "done"; save.runs++; const tm = elapsed;
  const stars = 1 + (spots === 0 ? 1 : 0) + (par && tm <= par ? 1 : 0);
  let isBest = false, newStars = false;
  if (mode === "district") {
    const id = dist; isBest = !save.best[id] || tm < save.best[id]; if (isBest) save.best[id] = +tm.toFixed(2);
    newStars = stars > (save.stars[id] || 0); save.stars[id] = Math.max(save.stars[id] || 0, stars); save.unlocked = Math.max(save.unlocked, Math.min(DISTRICTS.length, id + 2));
  } else { const k = dailyKey(); isBest = !save.daily[k] || tm < save.daily[k]; if (isBest) save.daily[k] = +tm.toFixed(2); }
  persist(); sfx.finish(); setTimeout(() => showResult(true, tm, stars, isBest, newStars), 900);
}

// ---------- the attract run on the menu: the planner's route, walked for real ----------
let demo = null;
function demoStart() { const pr = load("district", 0, DISTRICTS[0].seed, 0); demo = pr.ok ? { legs: pr.legs, li: 0 } : null; }
function pathPos(path, Tq) {
  if (Tq <= path[0].t) return [path[0].x + 0.5, path[0].y + 0.5];
  for (let i = 0; i < path.length - 1; i++) { const a2 = path[i], b = path[i + 1]; if (Tq < b.t) { const k = (Tq - a2.t) / (b.t - a2.t); return [lerp(a2.x, b.x, k) + 0.5, lerp(a2.y, b.y, k) + 0.5]; } }
  const e = path[path.length - 1]; return [e.x + 0.5, e.y + 0.5];
}
// follow a planned path: aim where the plan says to be a moment from now
function follow(path, Tq) {
  const [px, py] = pathPos(path, Tq + 0.12), dx = px - cx, dy = py - cy, dd = Math.hypot(dx, dy);
  if (dd < 0.03) { ix = iy = 0; im = 0; return; }
  ix = dx / dd; iy = dy / dd; im = 1; sneakKey = false;
}
function demoTick() {
  if (!demo) return;
  const leg = demo.legs[demo.li]; if (!leg) { if (T > (demo.endT || (demo.endT = T + 2))) demoStart(); ix = iy = im = 0; return; }
  follow(leg.path, T);
  const d = map.doors[leg.door]; if (d.done || Math.hypot(d.x - cx, d.y - cy) < 0.75) { d.done = true; burst(d.x, d.y, GOLD, 10); demo.li++; }
}

// ---------- the frame update ----------
function update(dt) {
  if (paused) return;
  if (state === "menu") demoTick();
  let left = dt; while (left > 1e-6) { const hh = Math.min(DT, left); step(hh); left -= hh; }
  for (const sp of sparks) { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 1 - dt * 3; sp.vy *= 1 - dt * 3; sp.life -= dt; }
  if (sparks.length) sparks = sparks.filter((sp) => sp.life > 0);
  if (state === "play" || state === "menu") { trail.push({ x: cx, y: cy, l: 0.5, d: moveMode === "dash" }); } for (const q of trail) q.l -= dt; if (trail.length) trail = trail.filter((q) => q.l > 0);
  flash = Math.max(0, flash - dt * 2); shake = Math.max(0, shake - dt * 3);
  if (state === "caught") {
    over.t += dt;
    if (over.t > 1.4) { if (lives > 0) { cx = check.x; cy = check.y; vx = vy = 0; meter = 0; inv = INV; state = "play"; sfx.respawn(); } else { state = "over"; showResult(false, elapsed, 0, false, false); } }
  }
  // the camera: follows you, a little ahead of where you face
  const lead = state === "play" || state === "menu" ? 1.2 : 0, gx = cx + Math.cos(face) * lead, gy = cy + Math.sin(face) * lead - 0.6;
  camX += (gx - camX) * Math.min(1, dt * 4); camY += (gy - camY) * Math.min(1, dt * 4);
  bannerTick(dt); updateHud();
}

// ---------- starting, ending ----------
function startDistrict(i) {
  load("district", i, DISTRICTS[i].seed, districtD(i)); go(DISTRICTS[i].name, `District ${i + 1} · ${map.doors.length} parcels`);
}
function startDaily() { load("daily", -1, dailySeed(), DAILY_D); go("Daily route", `${map.doors.length} parcels · the same city for everyone today`); }
function go(title, sub) {
  state = "play"; paused = false; showOnly(null); $("hud").hidden = false; $("pauseBtn").hidden = false; $("dashBtn").hidden = !TOUCH; hudKey = ""; demo = null;
  banner(title, "#9a6bff", sub);
  $("hint").textContent = TOUCH ? "Drag to move · a short drag sneaks" : "Arrows or WASD · Shift sneaks · Space dashes"; $("hint").hidden = false; hintT = 4.5;
  audioInit(); if (window.ArcadeSound) { window.ArcadeSound.pause(false); window.ArcadeSound.start && window.ArcadeSound.start(); }
}
const pick2 = (arr) => arr[(Math.random() * arr.length) | 0];
function starsHtml(n) { return [0, 1, 2].map((i) => `<i class="st${i < n ? " on" : ""}"></i>`).join(""); }
function showResult(win, tm, stars, isBest, newStars) {
  if (state !== "done" && state !== "over") return;
  state = "over"; $("hud").hidden = true; $("pauseBtn").hidden = true; $("dashBtn").hidden = true; $("hint").hidden = true; held.clear(); stick = null; setInput();
  const name = mode === "district" ? DISTRICTS[dist].name : "Daily route";
  $("resTitle").textContent = win ? name : pick2(["Caught", "Out of lives", "Busted"]);
  $("resScore").innerHTML = win ? `<span class="stars big3">${starsHtml(stars)}</span>${fmt(tm)}` : `${drops} of ${map.doors.length}`;
  const best = mode === "district" ? save.best[dist] : save.daily[dailyKey()];
  $("resSub").textContent = win ? (isBest && best && tm > best ? "" : isBest ? "New best" : newStars ? "More stars" : `${(tm - best).toFixed(2)} s off your best`) : "Parcels delivered";
  $("resBest").textContent = win ? `Par ${fmt(par)} · best ${fmt(best)}` : "Wait in the shadows for the beams to pass. Sneak through lamplight, dash across beams.";
  const rows = win ? [["Delivered", `${map.doors.length}`], ["Never seen", spots ? "No" : "Yes"], [`Under par (${fmt(par)})`, tm <= par ? "Yes" : "No"], ["Times seen", spots]]
    : [["Delivered", `${drops} of ${map.doors.length}`], ["Time", fmt(tm)], ["Times seen", spots]];
  $("resStats").innerHTML = rows.map(([k, v], i) => `<li${i === 0 && win ? ' class="gold"' : ""}><span>${k}</span><b>${v}</b></li>`).join("");
  const next = win && mode === "district" && dist + 1 < DISTRICTS.length;
  $("again").textContent = win ? (next ? "Next district" : mode === "daily" ? "Run it again" : "Play again") : "Try again";
  $("again").dataset.next = next ? "1" : "";
  $("retry").hidden = !next;
  showOnly("result"); setTimeout(() => $("again").focus({ preventScroll: true }), 40); refreshMenu();
  if (!win) sfx.over();
}
function fmt(tm) { if (!tm && tm !== 0) return "–"; const m = Math.floor(tm / 60), sec = tm - m * 60; return `${m}:${sec < 10 ? "0" : ""}${sec.toFixed(1)}`; }

// ---------- input: keys, a drag (a virtual stick: a short drag sneaks), a tap or the Dash button dashes ----------
const held = new Set();
const DIRS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
let stick = null;
function setInput() {
  if (state === "menu") return;
  if (stick && stick.on) { const dx = stick.x - stick.x0, dy = stick.y - stick.y0, L = Math.hypot(dx, dy), full = stickR(); ix = dx; iy = dy; im = clamp(L / full, 0, 1); sneakKey = false; return; }
  let x = 0, y = 0; for (const k of held) if (DIRS[k]) { x += DIRS[k][0]; y += DIRS[k][1]; }
  ix = x; iy = y; im = x || y ? 1 : 0; sneakKey = held.has("ShiftLeft") || held.has("ShiftRight") || held.has("KeyB");
}
const stickR = () => clamp(Math.min(W, H) * 0.14, 44, 90);
addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("#am-root")) return;
  if ((e.code === "Escape" || e.code === "KeyP") && (state === "play" || state === "caught")) { e.preventDefault(); setPaused(!paused); return; }
  if (state !== "play" && state !== "caught") return;
  if (DIRS[e.code] || e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyB") { e.preventDefault(); held.add(e.code); audioInit(); setInput(); }
  if (e.code === "Space" || e.code === "KeyJ") { e.preventDefault(); if (!e.repeat) dashReq = true; }
});
addEventListener("keyup", (e) => { if (held.delete(e.code)) setInput(); });
addEventListener("blur", () => { held.clear(); stick = null; setInput(); });
const canvas = $("c");
addEventListener("pointerdown", (e) => {
  if (state !== "play" || paused || e.target.closest("button, .overlay, #am-root")) return;
  audioInit();
  if (stick && stick.on && e.pointerId !== stick.id) { dashReq = true; return; }   // a second finger dashes
  stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: true, t0: performance.now() }; setInput();
});
addEventListener("pointermove", (e) => { if (!stick || e.pointerId !== stick.id) return; stick.x = e.clientX; stick.y = e.clientY;
  const full = stickR(), dx = stick.x - stick.x0, dy = stick.y - stick.y0, L = Math.hypot(dx, dy); if (L > full * 1.4) { stick.x0 = stick.x - dx / L * full * 1.4; stick.y0 = stick.y - dy / L * full * 1.4; }   // the stick follows a long drag
  setInput(); });
const endStick = (e) => { if (!stick || (e && e.pointerId !== stick.id)) return;
  const quick = performance.now() - stick.t0 < 220 && Math.hypot(stick.x - stick.x0, stick.y - stick.y0) < 14; stick = null; setInput(); if (quick && state === "play") dashReq = true; };   // a quick tap dashes the way you face
addEventListener("pointerup", endStick); addEventListener("pointercancel", endStick);
$("dashBtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (state === "play" && !paused) dashReq = true; audioInit(); });

// ---------- banners, the HUD, the screens ----------
const bannerQ = []; let bannerT = 0, hintT = 0;
function banner(txt, color = "#9a6bff", subtxt = "") { bannerQ.push({ txt, color, subtxt }); if (bannerQ.length > 3) bannerQ.splice(1, 1); }
function bannerTick(dt) { bannerT -= dt; if (bannerT <= 0 && bannerQ.length) { const b = bannerQ.shift(); showBanner(b.txt, b.color, b.subtxt); bannerT = bannerQ.length ? 1.4 : 1.8; }
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) $("hint").hidden = true; } }
function showBanner(txt, color, subtxt) { const el = $("banner"); el.querySelector("b").textContent = txt; el.querySelector("span").textContent = subtxt || ""; el.style.setProperty("--bc", color); el.hidden = false; el.className = ""; void el.offsetWidth; el.className = "go"; clearTimeout(showBanner.h); showBanner.h = setTimeout(() => (el.hidden = true), 2300); }
let hudKey = "";
function updateHud() {
  if (state !== "play" && state !== "caught" && state !== "done") return;
  $("tVal").textContent = fmt(elapsed);
  $("mBar").style.width = `${clamp(meter, 0, 1) * 100}%`; $("mBar").className = meter > 0.66 ? "hot" : meter > 0.01 ? "warm" : "";
  const key = drops + "," + lives + "," + map.doors.length; if (key === hudKey) return; hudKey = key;
  $("pVal").textContent = `${drops}/${map.doors.length}`;
  $("lives").innerHTML = Array.from({ length: LIVES }, (_, i) => `<i class="${i < lives ? "" : "off"}"></i>`).join("");
}
function showOnly(id) { for (const o of ["menu", "pauseMenu", "result"]) $(o).hidden = o !== id; if (id) { $("banner").hidden = true; bannerQ.length = 0; } }
function toMenu() { paused = false; showOnly("menu"); $("hud").hidden = true; $("pauseBtn").hidden = true; $("dashBtn").hidden = true; $("hint").hidden = true; state = "menu"; demoStart(); state = "menu"; refreshMenu(); if (window.ArcadeSound) window.ArcadeSound.pause(false); }
function setPaused(on) {
  if (state !== "play" && state !== "caught") return; paused = on; $("pauseMenu").hidden = !on; stick = null; held.clear(); setInput();
  if (window.ArcadeSound) window.ArcadeSound.pause(on);
  if (on) {
    $("pauseHead").textContent = mode === "district" ? DISTRICTS[dist].name : "Daily route";
    $("pauseStats").innerHTML = [["Delivered", `${drops} of ${map.doors.length}`], ["Time", fmt(elapsed)], ["Par", fmt(par)], ["Lives", `${lives} of ${LIVES}`]].map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join("");
    setTimeout(() => $("resume").focus({ preventScroll: true }), 30);
  }
}
function refreshMenu() {
  const total = Object.values(save.stars).reduce((a2, b) => a2 + b, 0);
  $("bestLine").hidden = !save.runs; if (save.runs) $("bestLine").textContent = `${total} of ${DISTRICTS.length * 3} stars · ${save.drops} parcels delivered`;
  $("how").innerHTML = (TOUCH ? `<b>Drag</b> to move; a <b>short drag sneaks</b>. <b>Tap</b> or press <b>Dash</b> to dash.` : `<b>Arrows</b> or <b>WASD</b> move, hold <b>Shift</b> to sneak, <b>Space</b> dashes. A controller works too.`)
    + ` Deliver every parcel to its <b>gold door</b>. Light fills your <b>meter</b>: lamps slowly, <b>searchlights</b> and <b>drones</b> fast. Sneaking and dashing fill it slower. Keep to the <b>shadows</b>.`;
  $("districts").innerHTML = DISTRICTS.map((dd, i) => { const lock = i >= save.unlocked, st = save.stars[i] || 0;
    return `<button class="dst" data-dst="${i}"${lock ? " disabled" : ""} aria-label="${dd.name}, district ${i + 1}${lock ? ", locked" : `, ${st} of 3 stars`}"><em>${i + 1}</em><b>${dd.name}</b><span class="stars">${lock ? "" : starsHtml(st)}</span></button>`; }).join("");
  const db = save.daily[dailyKey()]; $("dailyBtn").textContent = db ? `Daily route · best ${fmt(db)}` : "Daily route";
  const nx = Math.min(save.unlocked - 1, DISTRICTS.length - 1); $("playBtn").textContent = save.runs ? `Play ${DISTRICTS[nx].name}` : "Play"; $("playBtn").dataset.d = nx;
}

// ---------- the view: from above, following the courier ----------
const g = canvas.getContext("2d");
let W = 0, H = 0, DPR = 1; const view = { s: 40, ox: 0, oy: 0 };
function layout() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  view.s = clamp(Math.min(W / 10.5, H / 14), 32, 64);
}
const SX = (x) => (x - camX) * view.s + W / 2, SY = (y) => (y - camY) * view.s + H / 2;
const hash = (x, y) => { let n = (x * 374761393 + y * 668265263 + (map ? map.seed : 0) * 1013) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const D3 = () => !!(window.SC3D && window.SC3D.ok);
function draw() {
  if (!map) return;
  if (D3()) { g.clearRect(0, 0, W, H); window.SC3D.render(frameDt); drawOverlay(); return; }
  g.save(); if (shake > 0 && !CALM()) g.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);
  g.fillStyle = "#04040e"; g.fillRect(-20, -20, W + 40, H + 40);
  const s = view.s, x0 = Math.max(0, Math.floor(camX - W / 2 / s) - 1), x1 = Math.min(map.w - 1, Math.ceil(camX + W / 2 / s) + 1), y0 = Math.max(0, Math.floor(camY - H / 2 / s) - 1), y1 = Math.min(map.h - 1, Math.ceil(camY + H / 2 / s) + 1);
  // the ground: streets with faint markings, darker alleys, parks
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * map.w + x, X = SX(x), Y = SY(y); if (map.cells[i] === BLD) continue;
    const k = map.kind[i]; g.fillStyle = k === 3 ? "#0a1712" : k === 2 ? "#07071a" : "#0d0e24"; g.fillRect(X, Y, s + 0.5, s + 0.5);
    if (k === 1 && hash(x, y) < 0.18) { g.fillStyle = "rgba(120,130,200,.08)"; g.fillRect(X + s * 0.3, Y + s * 0.45, s * 0.4, s * 0.08); }
    if (k === 3) { g.fillStyle = "rgba(90,255,190,.06)"; g.fillRect(X + hash(x, y) * s * 0.7, Y + hash(y, x) * s * 0.7, s * 0.12, s * 0.12); }
  }
  // the light, added on top of the ground
  g.globalCompositeOperation = "lighter";
  for (const l of map.lamps) { if (!near(l.x, l.y, LAMP.r + 1) || !lampOn(l, T)) continue; pool(l.poly, l.x, l.y, LAMP.r, LAMPC, 0.42); }
  for (const q of map.search) { if (!near(q.x, q.y, q.range + 1)) continue; const an = searchAng(q, T); pool(lightPoly(map, q.x, q.y, an - SEARCH.half, SEARCH.half * 2, q.range, 22), q.x, q.y, q.range, SEARCHC, 0.5, true); }
  for (const dr of map.drones) { const p = dronePose(dr, T); if (!near(p.x, p.y, DRONE.range + 1)) continue;
    pool(lightPoly(map, p.x, p.y, p.hd - DRONE.half, DRONE.half * 2, DRONE.range, 20), p.x, p.y, DRONE.range, DRONEC, 0.42, true); pool(lightPoly(map, p.x, p.y, 0, TAU, DRONE.glow, 20), p.x, p.y, DRONE.glow, DRONEC, 0.3); }
  g.globalCompositeOperation = "source-over";
  // buildings: dark roofs with a lit edge, a south wall for depth, a few lit windows; trees
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * map.w + x, c = map.cells[i]; if (c === OPEN) continue;
    const X = SX(x), Y = SY(y);
    if (c === TREE) { g.fillStyle = "#0a1712"; g.fillRect(X, Y, s + 0.5, s + 0.5); g.fillStyle = "#123826"; g.beginPath(); g.arc(X + s / 2, Y + s / 2, s * 0.46, 0, TAU); g.fill(); g.fillStyle = "#1b5a3a"; g.beginPath(); g.arc(X + s * 0.42, Y + s * 0.42, s * 0.28, 0, TAU); g.fill(); continue; }
    g.fillStyle = "#17163a"; g.fillRect(X, Y, s + 0.5, s + 0.5);
    const openS = isOpen(map, x, y + 1), openN = isOpen(map, x, y - 1), openE = isOpen(map, x + 1, y), openW = isOpen(map, x - 1, y);
    if (openS) { g.fillStyle = "#0d0c26"; g.fillRect(X, Y + s * 0.74, s + 0.5, s * 0.26); if (hash(x, y) < 0.5) { g.fillStyle = hash(y, x) < 0.5 ? "rgba(255,200,110,.55)" : "rgba(140,170,255,.45)"; g.fillRect(X + s * 0.22, Y + s * 0.8, s * 0.18, s * 0.12); g.fillRect(X + s * 0.6, Y + s * 0.8, s * 0.18, s * 0.12); } }
    g.strokeStyle = "rgba(150,140,255,.32)"; g.lineWidth = 1.2; g.beginPath();
    if (openN) { g.moveTo(X, Y + 0.5); g.lineTo(X + s, Y + 0.5); } if (openS) { g.moveTo(X, Y + s * 0.74); g.lineTo(X + s, Y + s * 0.74); }
    if (openW) { g.moveTo(X + 0.5, Y); g.lineTo(X + 0.5, Y + s); } if (openE) { g.moveTo(X + s - 0.5, Y); g.lineTo(X + s - 0.5, Y + s); } g.stroke();
    if (hash(x + 7, y) < 0.07) { g.fillStyle = "rgba(90,255,190,.35)"; g.fillRect(X + s * 0.3, Y + s * 0.25, s * 0.12, s * 0.12); }   // a rooftop vent light
  }
  // doors, the safehouse, the lamps' posts, searchlight heads, drones
  drawSafe();
  for (const dr of map.doors) drawDoor(dr);
  for (const l of map.lamps) if (near(l.x, l.y, 1)) { g.fillStyle = lampOn(l, T) ? "#ffe2b0" : "#554433"; g.beginPath(); g.arc(SX(l.x), SY(l.y), s * 0.09, 0, TAU); g.fill(); }
  for (const q of map.search) if (near(q.x, q.y, 1)) { const an = searchAng(q, T), X = SX(q.x), Y = SY(q.y); g.fillStyle = "#2a2f55"; g.beginPath(); g.arc(X, Y, s * 0.2, 0, TAU); g.fill(); g.fillStyle = "#e8f2ff"; g.beginPath(); g.arc(X + Math.cos(an) * s * 0.12, Y + Math.sin(an) * s * 0.12, s * 0.09, 0, TAU); g.fill(); }
  for (const t2 of trail) if (t2.d) { g.fillStyle = css(VIOLET, t2.l * 0.6); g.beginPath(); g.arc(SX(t2.x), SY(t2.y), s * RAD * 0.8, 0, TAU); g.fill(); }
  drawCourier();
  for (const dr of map.drones) drawDrone(dronePose(dr, T));
  for (const sp of sparks) { g.fillStyle = css(sp.c, clamp(sp.life * 2, 0, 1)); g.fillRect(SX(sp.x) - 1.5, SY(sp.y) - 1.5, 3, 3); }
  // the night: a vignette, deepest at the edges
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, "rgba(2,2,10,0)"); vg.addColorStop(1, "rgba(2,2,10,.7)"); g.fillStyle = vg; g.fillRect(-20, -20, W + 40, H + 40);
  g.restore();
  drawOverlay();
}
const near = (x, y, r) => Math.abs(x - camX) < W / 2 / view.s + r && Math.abs(y - camY) < H / 2 / view.s + r;
function pool(poly, x, y, r, c, a, beam) {
  const gr = g.createRadialGradient(SX(x), SY(y), 0, SX(x), SY(y), r * view.s); gr.addColorStop(0, css(c, a)); gr.addColorStop(beam ? 0.75 : 0.55, css(c, a * (beam ? 0.6 : 0.5))); gr.addColorStop(1, css(c, 0));
  g.fillStyle = gr; g.beginPath(); if (beam) g.moveTo(SX(x), SY(y)); for (let i = 0; i < poly.length; i += 2) g.lineTo(SX(poly[i]), SY(poly[i + 1])); g.closePath(); g.fill();
}
function drawSafe() { const X = SX(map.start.x), Y = SY(map.start.y), s = view.s; g.strokeStyle = css(MINT, 0.5); g.lineWidth = 2; g.setLineDash([4, 4]); g.strokeRect(X - s * 0.45, Y - s * 0.45, s * 0.9, s * 0.9); g.setLineDash([]); }
function drawDoor(dr) {
  const s = view.s, X = SX(dr.bx + 0.5 + dr.dx * 0.5), Y = SY(dr.by + 0.5 + dr.dy * 0.5), along = dr.dx ? [0, 1] : [1, 0];
  const col = dr.done ? MINT : GOLD, pulse = dr.done ? 0.5 : 0.65 + 0.35 * Math.sin(t * 4 + dr.x);
  g.globalCompositeOperation = "lighter";
  const gl = g.createRadialGradient(X, Y, 0, X, Y, s * 0.9); gl.addColorStop(0, css(col, 0.35 * pulse)); gl.addColorStop(1, css(col, 0)); g.fillStyle = gl; g.fillRect(X - s, Y - s, s * 2, s * 2);
  g.globalCompositeOperation = "source-over";
  g.fillStyle = css(col, 0.95); g.fillRect(X - along[0] * s * 0.3 - (dr.dx ? s * 0.05 : 0), Y - along[1] * s * 0.3 - (dr.dy ? s * 0.05 : 0), along[0] * s * 0.6 + (dr.dx ? s * 0.1 : 0), along[1] * s * 0.6 + (dr.dy ? s * 0.1 : 0));
  if (!dr.done) {   // a parcel bobbing above the drop point
    const px = SX(dr.x), py = SY(dr.y) - s * 0.15 + Math.sin(t * 3 + dr.y) * s * 0.05, z = s * 0.16;
    g.fillStyle = "#c98a3a"; g.fillRect(px - z, py - z, z * 2, z * 2); g.fillStyle = "#ffd98a"; g.fillRect(px - z * 0.12, py - z, z * 0.24, z * 2); g.strokeStyle = "#3a2210"; g.lineWidth = 1; g.strokeRect(px - z, py - z, z * 2, z * 2);
  } else { g.strokeStyle = css(MINT, 0.9); g.lineWidth = 2.2; g.beginPath(); g.moveTo(SX(dr.x) - s * 0.12, SY(dr.y)); g.lineTo(SX(dr.x) - s * 0.02, SY(dr.y) + s * 0.1); g.lineTo(SX(dr.x) + s * 0.16, SY(dr.y) - s * 0.12); g.stroke(); }
}
function drawCourier() {
  if (state === "caught" && over && over.t > 0.9 && lives > 0) return;
  const s = view.s, X = SX(cx), Y = SY(cy), r = s * RAD, hidden = litNow <= 0;
  if (inv > 0 && Math.floor(t * 12) % 2) g.globalAlpha = 0.5;
  // the meter as a ring round you
  if (meter > 0.01 && state !== "menu") { g.strokeStyle = meter > 0.66 ? "#ff3a8c" : "#ffd23f"; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, r * 1.9, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(meter, 0, 1)); g.stroke(); }
  if (hidden) { g.strokeStyle = "rgba(150,110,255,.35)"; g.lineWidth = 1.5; g.beginPath(); g.arc(X, Y, r * 1.45, 0, TAU); g.stroke(); }
  g.fillStyle = "rgba(0,0,0,.5)"; g.beginPath(); g.ellipse(X + r * 0.15, Y + r * 0.25, r * 1.05, r * 0.9, 0, 0, TAU); g.fill();
  g.save(); g.translate(X, Y); g.rotate(face + Math.PI / 2);
  const bob = moveMode === "walk" ? Math.sin(t * 16) * 0.06 : moveMode === "sneak" ? Math.sin(t * 8) * 0.04 : 0;
  g.fillStyle = hidden ? "#2b2160" : "#4a3aa8"; g.beginPath(); g.ellipse(0, r * 0.1, r * 0.95, r * (0.8 + bob), 0, 0, TAU); g.fill();   // the cloak
  g.fillStyle = "#c98a3a"; g.fillRect(-r * 0.55, r * 0.2, r * 1.1, r * 0.55); g.fillStyle = "#ffd98a"; g.fillRect(-r * 0.08, r * 0.2, r * 0.16, r * 0.55);   // the parcel bag
  g.fillStyle = hidden ? "#1a1440" : "#2c2370"; g.beginPath(); g.arc(0, -r * 0.2, r * 0.55, 0, TAU); g.fill();   // the hood
  g.strokeStyle = css([95, 246, 255], hidden ? 0.55 : 0.95); g.lineWidth = 1.6; g.beginPath(); g.arc(0, -r * 0.2, r * 0.55, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  g.restore(); g.globalAlpha = 1;
}
function drawDrone(p) {
  if (!near(p.x, p.y, 1)) return; const s = view.s, X = SX(p.x), Y = SY(p.y);
  g.save(); g.translate(X, Y); g.rotate(p.hd);
  g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(s * 0.1, s * 0.25, s * 0.28, 0, TAU); g.fill();
  g.strokeStyle = "#5a5f8a"; g.lineWidth = 2; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.2); g.lineTo(s * 0.2, s * 0.2); g.moveTo(-s * 0.2, s * 0.2); g.lineTo(s * 0.2, -s * 0.2); g.stroke();
  for (const [a2, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.strokeStyle = "rgba(200,210,255,.4)"; g.beginPath(); g.arc(a2 * s * 0.2, b * s * 0.2, s * 0.11, 0, TAU); g.stroke(); }
  g.fillStyle = "#1e2142"; g.beginPath(); g.arc(0, 0, s * 0.14, 0, TAU); g.fill(); g.fillStyle = "#ff3a8c"; g.beginPath(); g.arc(s * 0.08, 0, s * 0.06, 0, TAU); g.fill();
  g.restore();
}
// drawn over either look: arrows to doors off screen, the stick, the red flash
function drawOverlay() {
  if (state === "play" || state === "caught") {
    const s = view.s, m = 30;
    for (const dr of map.doors) { if (dr.done) continue; const X = SX(dr.x), Y = SY(dr.y); if (X > m && X < W - m && Y > m + 60 && Y < H - m) continue;
      const dx = X - W / 2, dy = Y - H / 2, k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m - 30) / Math.abs(dy || 1e-6)), ax = W / 2 + dx * k, ay = H / 2 + dy * k + 15, an = Math.atan2(dy, dx);
      g.save(); g.translate(ax, ay); g.rotate(an); g.fillStyle = "rgba(255,210,63,.9)"; g.beginPath(); g.moveTo(12, 0); g.lineTo(-6, -8); g.lineTo(-2, 0); g.lineTo(-6, 8); g.closePath(); g.fill(); g.restore();
      g.fillStyle = "rgba(255,226,150,.85)"; g.font = "700 11px Jost, sans-serif"; g.textAlign = "center"; g.fillText(`${Math.round(Math.hypot(dr.x - cx, dr.y - cy) * 3)} m`, ax - Math.cos(an) * 20, ay - Math.sin(an) * 20 + 4); }
    if (stick && stick.on) { const R2 = stickR(); g.strokeStyle = "rgba(200,190,255,.35)"; g.lineWidth = 2; g.beginPath(); g.arc(stick.x0, stick.y0, R2, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(200,190,255,.18)"; g.beginPath(); g.arc(stick.x0, stick.y0, R2 * 0.6, 0, TAU); g.stroke();
      const dx = stick.x - stick.x0, dy = stick.y - stick.y0, L = Math.hypot(dx, dy), k = L > R2 ? R2 / L : 1; g.fillStyle = im < 0.6 ? "rgba(150,110,255,.6)" : "rgba(220,215,255,.6)"; g.beginPath(); g.arc(stick.x0 + dx * k, stick.y0 + dy * k, 18, 0, TAU); g.fill(); }
  }
  if (flash > 0) { g.fillStyle = `rgba(255,40,110,${flash * (CALM() ? 0.15 : 0.3)})`; g.fillRect(0, 0, W, H); }
}

// ---------- sound ----------
let AC = null, bus = null, hum = null; const lastS = {};
function audioInit() { if (AC) { if (AC.state === "suspended") AC.resume().catch(() => {}); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); bus = AC.createGain(); bus.gain.value = 0.4; bus.connect(AC.destination); } catch (e) { AC = null; } }
const sfxOn = () => !window.ArcadeSound || window.ArcadeSound.sfx;
const ok = (k, gap) => { if (!AC || AC.state !== "running" || !sfxOn() || state === "menu") return false; const n = AC.currentTime; if (gap && lastS[k] && n - lastS[k] < gap) return false; lastS[k] = n; return true; };
function tone(f, d, { type = "sine", g: gn0 = 0.2, at = 0, slide = 0, a: att = 0.004 } = {}) { const t0 = AC.currentTime + at, o = AC.createOscillator(), gn = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t0 + d); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(gn0, t0 + att); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(gn); gn.connect(bus); o.start(t0); o.stop(t0 + d + 0.05); }
let noiseBuf = null;
function nbuf() { if (!noiseBuf) { const n = AC.sampleRate; noiseBuf = AC.createBuffer(1, n, n); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1; } return noiseBuf; }
function noise(d, { g: gn0 = 0.2, f0 = 2000, f1 = 200, at = 0, q = 0.8, type = "lowpass" } = {}) { const t0 = AC.currentTime + at, src = AC.createBufferSource(), bq = AC.createBiquadFilter(), gn = AC.createGain(); src.buffer = nbuf(); bq.type = type; bq.Q.value = q; bq.frequency.setValueAtTime(f0, t0); bq.frequency.exponentialRampToValueAtTime(f1, t0 + d); gn.gain.setValueAtTime(gn0, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); src.connect(bq); bq.connect(gn); gn.connect(bus); src.start(t0, Math.random() * 0.5); src.stop(t0 + d + 0.05); }
// a low tension hum that swells as the meter fills
function humTick() {
  if (!AC || AC.state !== "running") return;
  const want = state === "play" && !paused && sfxOn() && meter > 0.02 ? 0.02 + meter * 0.05 : 0;
  if (want && !hum) { const o = AC.createOscillator(), f = AC.createBiquadFilter(), gn = AC.createGain(); o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 400; gn.gain.value = 0.0001; o.connect(f); f.connect(gn); gn.connect(bus); o.start(); hum = { o, f, gn }; }
  if (hum) { const n = AC.currentTime; hum.gn.gain.setTargetAtTime(Math.max(0.0001, want), n, 0.08); hum.o.frequency.setTargetAtTime(70 + meter * 80, n, 0.1); hum.f.frequency.setTargetAtTime(300 + meter * 1400, n, 0.1);
    if (!want && hum.gn.gain.value < 0.001) { try { hum.o.stop(); } catch (e) { /* stopped */ } hum = null; } }
}
const sfx = {
  step() { if (ok("step", 0.1)) noise(0.05, { g: 0.04, f0: 1800, f1: 600, type: "bandpass", q: 2 }); },
  dash() { if (ok("dash", 0.1)) noise(0.25, { g: 0.09, f0: 600, f1: 3000, type: "bandpass", q: 1.4 }); },
  drop() { if (ok("drop", 0.1)) [0, 7, 12].forEach((n, i) => tone(659.25 * Math.pow(2, n / 12), 0.3, { type: "triangle", g: 0.06, at: i * 0.07 })); },
  alarm() { if (ok("alarm", 0.3)) { tone(880, 0.25, { type: "square", g: 0.05, slide: 0.7 }); tone(880, 0.25, { type: "square", g: 0.05, at: 0.28, slide: 0.7 }); noise(0.4, { g: 0.1, f0: 3000, f1: 400 }); } },
  respawn() { if (ok("resp", 0.2)) tone(392, 0.3, { type: "triangle", g: 0.05, slide: 1.5 }); },
  finish() { if (ok("fin", 1)) [0, 4, 7, 12].forEach((n, i) => tone(523.25 * Math.pow(2, n / 12), 0.4, { type: "triangle", g: 0.06, at: i * 0.1 })); },
  over() { if (AC && AC.state === "running" && sfxOn()) [0, 3, 7, 10].forEach((n, i) => tone(330 * Math.pow(2, -n / 12), 0.5, { type: "triangle", g: 0.06, at: i * 0.13 })); },
};

// ---------- buttons ----------
$("playBtn").addEventListener("click", () => startDistrict(+$("playBtn").dataset.d || 0));
$("dailyBtn").addEventListener("click", startDaily);
$("districts").addEventListener("click", (e) => { const b = e.target.closest("[data-dst]"); if (!b || b.disabled) return; startDistrict(+b.dataset.dst); });
$("pauseBtn").addEventListener("click", () => setPaused(true));
$("resume").addEventListener("click", () => setPaused(false));
const restart = () => (mode === "district" ? startDistrict(dist) : startDaily());
$("restart").addEventListener("click", () => { paused = false; $("pauseMenu").hidden = true; restart(); });
$("toMenu").addEventListener("click", () => { paused = false; $("pauseMenu").hidden = true; toMenu(); });
$("again").addEventListener("click", () => { if ($("again").dataset.next) startDistrict(dist + 1); else restart(); });
$("retry").addEventListener("click", restart);
$("resMenu").addEventListener("click", toMenu);
document.addEventListener("visibilitychange", () => { if (document.hidden && !paused && (state === "play" || state === "caught")) setPaused(true); });
addEventListener("arcademusicpanel", (e) => { if (e.detail.open && !paused && (state === "play" || state === "caught")) setPaused(true); });
addEventListener("resize", layout);
if (window.ArcadeSound) window.ArcadeSound.style("noir");   // this game's soundtrack: noir deep house

// ---------- the loop ----------
let last = performance.now(), simOn = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000)); last = now; frameDt = dt;
  if (!simOn) update(dt);
  humTick(); draw();
}
layout(); toMenu();
requestAnimationFrame(frame);
window.SCS = { view, DISTRICTS, LAMP, SEARCH, DRONE, RAD, lightPoly, searchAng, dronePose, lampOn, isOpen, OPEN, BLD, TREE,
  get map() { return map; }, get cx() { return cx; }, get cy() { return cy; }, get face() { return face; }, get moveMode() { return moveMode; }, get meter() { return meter; }, get litNow() { return litNow; },
  get T() { return T; }, get t() { return t; }, get state() { return state; }, get camX() { return camX; }, get camY() { return camY; }, get inv() { return inv; }, get lives() { return lives; },
  get flash() { return flash; }, get shake() { return shake; }, get sparks() { return sparks; }, get trail() { return trail; }, get over() { return over; }, get W() { return W; }, get H() { return H; } };
if (DEBUG) window.__SC = { save, genMap, planRoute, planRun, lightAt, load, startDistrict, startDaily, toMenu, setPaused, layout, draw, step, update, follow, pathPos, showResult, DISTRICTS, PLAN, LIVES,
  get state() { return state; }, set state(v) { state = v; }, get map() { return map; }, get cx() { return cx; }, set cx(v) { cx = v; }, get cy() { return cy; }, set cy(v) { cy = v; }, get T() { return T; }, set T(v) { T = v; },
  get meter() { return meter; }, set meter(v) { meter = v; }, get lives() { return lives; }, get spots() { return spots; }, get drops() { return drops; }, get elapsed() { return elapsed; }, get par() { return par; }, get demo() { return demo; },
  get moveMode() { return moveMode; }, get dashCD() { return dashCD; }, get face() { return face; }, get stick() { return stick; }, get im() { return im; }, get sneakKey() { return sneakKey; }, get mode() { return mode; }, get dist() { return dist; },
  input(x, y, m, sneak) { ix = x; iy = y; im = m; sneakKey = !!sneak; }, dash() { dashReq = true; }, sim(on) { simOn = on; }, run(sec) { for (let i = 0; i < Math.round(sec * 60); i++) update(1 / 60); } };
if (DEBUG && /debug-shot/.test(location.hash)) {   // a still for the cover: the courier waiting in an alley's shadow while a searchlight sweeps the street and a drone passes
  simOn = true; startDistrict(9); $("banner").hidden = true; bannerQ.length = 0; $("hint").hidden = true;
  updateHud();
}
</script>
