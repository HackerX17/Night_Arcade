// Mesa Rally: the race itself, with no drawing. Every look (Original, 3D, HQ) reads this same state.
// The course is a centre line sampled every DS metres; everything on it lives in course coordinates: s (metres along the
// course) and x (metres right of the centre line). The world position of (s, x) comes from course.point(s, x).
export const DS = 2;
export const HALF = 11;           // the packed sand of the racing line: 22 m wide
export const SOFT = 17;           // beyond HALF the sand is soft and slow; at SOFT the rocks, stakes or cliffs stop you
export const CAR = { w: 2.1, l: 4.5 };
export const FINISH = 7800;       // under the Sun Arch
export const STAGES = [
  { id: "canyon", name: "Red Canyon", from: 0, to: 2700 },
  { id: "lake", name: "Glass Lake", from: 2700, to: 4900 },
  { id: "pan", name: "Cracked Pan", from: 4900, to: FINISH + 600 },
];
export const LAKE = { from: 2760, to: 4840, y: 0 };      // the flooded flat: the course is level here, under 25 cm of water
export const LEVELS = {
  easy: { name: "Easy", pace: 0.86, spread: 0.05, rocks: 0.7, medals: "Finish in the top three for a medal" },
  normal: { name: "Normal", pace: 0.925, spread: 0.04, rocks: 0.85, medals: "" },
  hard: { name: "Hard", pace: 0.975, spread: 0.03, rocks: 1.0, medals: "" },
};
export const VMAX = 48.3, VBOOST = 66;      // 108 mph flat out, 148 mph on nitro
export const MPH = 2.23694;
export const N_RIVALS = 7;

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const stageAt = (s) => STAGES.find((d) => s < d.to) || STAGES[STAGES.length - 1];
export const inLake = (s) => s > LAKE.from && s < LAKE.to;

// the field: seven rivals with their own machines (all original designs)
export const RIVALS = [
  { name: "Bulwark", kind: "truck", col: 0, skill: 1.0, agg: 0.8 },
  { name: "Ember", kind: "rod", col: 1, skill: 1.02, agg: 0.5 },
  { name: "Night Moth", kind: "coupe", col: 2, skill: 1.01, agg: 0.3 },
  { name: "Scrapper", kind: "pickup", col: 3, skill: 0.98, agg: 0.6 },
  { name: "Sidewinder", kind: "buggy", col: 4, skill: 1.03, agg: 0.4 },
  { name: "Tumbleweed", kind: "truck", col: 5, skill: 0.97, agg: 0.5 },
  { name: "Copperhead", kind: "coupe", col: 6, skill: 0.995, agg: 0.7 },
];

// ---------- the course ----------
export function buildCourse(seed = 11) {
  const R = rng(seed), N = Math.ceil((FINISH + 800) / DS) + 1;
  const k = new Float32Array(N), px = new Float32Array(N), pz = new Float32Array(N), hd = new Float32Array(N), py = new Float32Array(N);
  // bends: each a smooth bump of curvature; radius never under 480 m so the terrain on the inside never folds
  const bends = [];
  let s = 220;
  while (s < FINISH - 200) {
    const st = stageAt(s).id, len = 180 + R() * 280;
    const maxK = st === "canyon" ? 1 / 480 : st === "lake" ? 1 / 700 : 1 / 560;
    const sign = bends.length && bends[bends.length - 1].a > 0 ? -1 : 1;
    bends.push({ c: s + len / 2, l: len, a: sign * maxK * (0.5 + R() * 0.5) });
    s += len + 80 + R() * 240;
  }
  for (let i = 0; i < N; i++) {
    const si = i * DS; let kk = 0;
    for (const b of bends) { const u = (si - b.c) / (b.l / 2); if (u > -1 && u < 1) kk += b.a * 0.5 * (1 + Math.cos(Math.PI * u)); }
    if (si > FINISH - 300) kk *= sstep(FINISH - 120, FINISH - 300, si);   // straight under the arch
    k[i] = kk;
  }
  for (let i = 1; i < N; i++) { hd[i] = hd[i - 1] + k[i] * DS; px[i] = px[i - 1] + Math.sin(hd[i]) * DS; pz[i] = pz[i - 1] - Math.cos(hd[i]) * DS; }
  // height: rolling sand in the canyon, dead level across the lake, long swells over the pan
  for (let i = 0; i < N; i++) {
    const si = i * DS;
    let y = Math.sin(si / 260) * 2.4 + Math.sin(si / 97 + 2) * 0.7;
    y *= 1 - sstep(LAKE.from - 260, LAKE.from - 20, si) * (1 - sstep(LAKE.to + 20, LAKE.to + 300, si));
    if (si > LAKE.to) y = (Math.sin(si / 330 + 1) * 2.0 + Math.sin(si / 120) * 0.5) * sstep(LAKE.to + 20, LAKE.to + 300, si);
    py[i] = y;
  }
  const at = (s, arr) => { const f = clamp(s / DS, 0, N - 1.001), i = f | 0, t = f - i; return arr[i] + (arr[i + 1] - arr[i]) * t; };
  return {
    N, k, px, pz, hd, py, bends, length: FINISH,
    heading: (s) => at(s, hd), curv: (s) => at(s, k), y: (s) => at(s, py),
    point(s, x, out = [0, 0, 0]) { const h = at(s, hd); out[0] = at(s, px) + Math.cos(h) * x; out[2] = at(s, pz) + Math.sin(h) * x; out[1] = at(s, py); return out; },
    slope(s) { return (at(s + 1, py) - at(s - 1, py)) / 2; },
  };
}

// ---------- what lies on the course ----------
export function placeHazards(L, seed = 11) {
  const R = rng(seed * 31 + 7), H = { rocks: [], ramps: [], devils: [], stakes: [] };
  // dune ramps across the whole width: hit them fast for air (and nitro)
  for (const s of [900, 1850, 5450, 6150, 6900]) H.ramps.push({ s: s + (R() - 0.5) * 60, len: 9, lip: 0.9 + R() * 0.4 });
  const clearOfRamps = (s, m = 45) => !H.ramps.some((r) => Math.abs(r.s - s) < m);
  // boulders, rock spires and (in the lake) rocks just under the water; spaced so a line through always exists
  for (let s = 420; s < FINISH - 220; s += (70 + R() * 90) / L.rocks) {
    if (!clearOfRamps(s)) continue;
    const st = stageAt(s).id, n = R() < 0.35 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const kind = inLake(s) ? "sunk" : st === "canyon" && R() < 0.25 ? "spire" : "boulder";
      const r = kind === "spire" ? 1.8 + R() * 0.8 : kind === "sunk" ? 1.0 + R() * 0.7 : 1.1 + R() * 1.1;
      const x = (R() - 0.5) * (HALF * 2 - 3) + (k ? (R() < 0.5 ? -7 : 7) : 0);
      H.rocks.push({ s: s + (R() - 0.5) * 14, x: clamp(x, -HALF + 1, HALF - 1), r, kind, seed: (R() * 1e6) | 0 });
    }
  }
  // dust devils wander across the pan and the canyon floor; inside one the car gets shoved sideways
  for (let s = 1200; s < FINISH - 300; s += 700 + R() * 600) if (!inLake(s)) H.devils.push({ s, x: (R() < 0.5 ? -1 : 1) * (14 + R() * 8), vx: 0, r: 5 + R() * 2, seed: (R() * 1e6) | 0, on: 0 });
  // the course markers: stakes with pennants every 40 m on both sides (they bend when hit)
  for (let s = 40; s < FINISH; s += 40) for (const sd of [-1, 1]) H.stakes.push({ s, x: sd * (SOFT + 0.6), hit: 0 });
  return H;
}

// the shape of a dune ramp: a long rise to the lip, then a steep drop (heights in metres above the course)
export function rampHeight(H, s) {
  for (const r of H.ramps) { const d = r.s - s; if (d >= 0 && d < 14) return r.lip * 1.05 * Math.pow(1 - d / 14, 1.6); if (d < 0 && d > -5) return r.lip * 1.05 * (1 + d / 5) ** 2; }
  return 0;
}

// ---------- the race ----------
const GRID = 9;   // metres between grid rows
export function newRace({ level = "normal", seed = 11, course = null, playerSlot = 5 } = {}) {
  const L = LEVELS[level] || LEVELS.normal;
  course = course || buildCourse(seed);
  const H = placeHazards(L, seed);
  const R = rng(seed * 7 + 3), cars = [];
  const field = [...RIVALS];
  // the grid: two cars per row; the player starts sixth
  const order = []; let ri = 0; for (let i = 0; i < N_RIVALS + 1; i++) order.push(i === playerSlot ? null : field[ri++]);
  order.forEach((spec, i) => {
    const row = i >> 1, side = i % 2 ? 1 : -1;
    const c = mkCar(spec, 140 - row * GRID - (side > 0 ? 3 : 0), side * 3.2);
    if (spec) { c.skill = spec.skill * (1 + (R() - 0.5) * L.spread); c.agg = spec.agg; c.ai = { target: c.x, think: R() * 0.2, boostT: 4 + R() * 6, mood: 1 }; }
    cars.push(c);
  });
  const player = cars.find((c) => c.player);
  return {
    level, L, course, H, seed, cars, car: player,
    t: 0, state: "count", count: 3.2,     // count, run, done
    input: { steer: 0, brake: false, boost: false },
    events: [], help: true, place: 0, finishOrder: [],
  };
}
function mkCar(spec, s, x) {
  return { player: !spec, name: spec ? spec.name : "You", kind: spec ? spec.kind : "rustjack", col: spec ? spec.col : 0,
    s, x, v: 0, a: 0, yawRate: 0, slip: 0, hop: 0, vy: 0, air: false, airT: 0, boost: 0.3, boosting: false, wet: 0, soft: 0, scrape: 0, stun: 0, steer: 0,
    hits: 0, jumps: 0, drafts: 0, passes: 0, top: 0, bump: 0, draft: 0, finished: 0, place: 0, skill: 1, agg: 0.5, ai: null, spin: 0, push: 0 };
}

const ev = (G, type, o = {}) => { o.type = type; G.events.push(o); if (G.events.length > 80) G.events.shift(); };

export function step(G, dt) {
  if (G.state === "count") { G.count -= dt; for (const c of G.cars) c.v = 0; if (G.count <= 0) { G.state = "run"; ev(G, "go"); } updateWorld(G, dt); return; }
  G.t += dt;
  const sorted = G.cars.slice().sort((a, b) => b.s - a.s), lead = sorted[0].s, pl = G.car;
  for (const c of G.cars) {
    if (c.finished) { c.v *= Math.pow(0.5, dt); c.s += c.v * dt; c.x += (c.x > 0 ? -1 : 1) * Math.min(Math.abs(c.x), dt * 1.5); continue; }
    if (c.player) driveInput(G, c, G.input); else aiDrive(G, c, dt, pl, lead);
    physics(G, c, dt);
  }
  contacts(G, dt);
  // places: finished cars by finish time, then by distance
  const prevPlace = pl.place;
  const ranked = G.cars.slice().sort((a, b) => (a.finished && b.finished ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.s - a.s));
  ranked.forEach((c, i) => { c.place = i + 1; });
  if (prevPlace && pl.place !== prevPlace && G.state === "run") { if (pl.place < prevPlace) { pl.passes++; pl.boost = Math.min(1, pl.boost + 0.08); ev(G, "pass", { place: pl.place }); } else ev(G, "passed", { place: pl.place }); }
  for (const c of G.cars) if (!c.finished && c.s >= FINISH) { c.finished = G.t; G.finishOrder.push(c); if (c.player) { G.place = c.place; G.state = "done"; ev(G, "finish", { place: c.place }); } }
  updateWorld(G, dt);
}

function driveInput(G, c, In) { c.inSteer = In.steer; c.inBoost = In.boost; c.inBrake = In.brake; }

// rivals: pick the clearest line every so often, hold the pace their skill allows, draft and use nitro
function aiDrive(G, c, dt, pl, lead) {
  const A = c.ai, course = G.course; A.think -= dt; A.boostT -= dt;
  if (A.think <= 0) {
    A.think = 0.14 + (1 - c.agg) * 0.06;
    let best = A.target, bs = -1e9;
    const bendIn = -Math.sign(course.curv(c.s + 60)) * Math.min(4, Math.abs(course.curv(c.s + 60)) * 3000);   // a little toward the inside of the next bend
    for (let x = -HALF + 1.4; x <= HALF - 1.4; x += 1.3) {
      let clear = 140;
      for (const r of G.H.rocks) { const ds = r.s - c.s; if (ds > -2 && ds < 140 && Math.abs(r.x - x) < r.r + 1.7) clear = Math.min(clear, ds); }
      for (const o of G.cars) { if (o === c) continue; const ds = o.s - c.s; if (ds > 0 && ds < 22 && Math.abs(o.x - x) < 2.3) clear = Math.min(clear, ds * (o.v < c.v - 2 ? 1 : 4)); }
      for (const d of G.H.devils) { const ds = d.s - c.s; if (ds > 0 && ds < 80 && Math.abs(d.x - x) < d.r) clear = Math.min(clear, ds + 30); }
      const sc = clear * 2 - Math.abs(x - c.x) * 1.4 - Math.abs(x - bendIn) * 0.25;
      if (sc > bs) { bs = sc; best = x; }
    }
    A.target = best;
  }
  // pace: their skill, a little rubber band that only ever slows a rival who is far ahead of you
  let pace = VMAX * G.L.pace * c.skill;
  const gap = c.s - pl.s;
  if (gap > 120) pace *= 1 - Math.min(0.07, (gap - 120) / 2500);
  if (gap < -260) pace *= 1 + Math.min(0.05, (-gap - 260) / 4000);
  c.aiPace = pace;
  c.inSteer = clamp((A.target - c.x) * 0.34 - c.a * 2.3, -1, 1);
  c.inBrake = false;
  const straight = Math.abs(course.curv(c.s + 40)) < 1 / 1400;
  c.inBoost = A.boostT <= 0 && (c.boosting ? c.boost > 0.04 : c.boost > 0.3 && (straight || c.boost > 0.9));
  if (c.boosting && !c.inBoost) A.boostT = 5 + ((c.s * 13) % 7);
}

function physics(G, c, dt) {
  const course = G.course, In = { steer: c.inSteer || 0, boost: !!c.inBoost, brake: !!c.inBrake };
  if (G.state !== "run" && !c.finished) { c.v *= Math.pow(0.4, dt); c.s += c.v * dt; return; }
  const lake = inLake(c.s);
  // --- nitro
  const wantBoost = In.boost && c.boost > (c.boosting ? 0.01 : 0.12) && !c.air;   // once empty, nitro needs a little charge to light again
  if (wantBoost && !c.boosting && G.t - (c.boostAt || -9) > 0.6) ev(G, "boost", { car: c });
  if (wantBoost && !c.boosting) c.boostAt = G.t;
  c.boosting = wantBoost;
  if (c.boosting) c.boost = Math.max(0, c.boost - dt * 0.28); else c.boost = Math.min(1, c.boost + dt * 0.01);
  // --- soft sand and water slow you down
  const off = Math.abs(c.x) > HALF ? sstep(HALF, HALF + 2.5, Math.abs(c.x)) : 0;
  c.soft += (off - c.soft) * Math.min(1, dt * 6);
  const top = (c.boosting ? VBOOST : c.player ? VMAX : Math.min(VMAX * 1.02, c.aiPace || VMAX)) * (1 - c.soft * 0.24) * (lake ? 0.96 : 1) * (c.scrape > 0 ? 0.9 : 1) * (1 + c.draft * 0.06);
  if (!c.air) {
    if (In.brake) c.v = Math.max(0, c.v - 34 * dt);
    else if (c.stun > 0) c.v += 5 * dt;
    else if (c.v < top) c.v = Math.min(top, c.v + (c.boosting ? 22 : 13.5 - c.v * 0.13) * dt);
    else c.v = Math.max(top, c.v - (c.soft > 0.3 ? 26 : 9) * dt);
  }
  c.stun = Math.max(0, c.stun - dt);
  c.top = Math.max(c.top, c.v);
  if (lake) c.wet = Math.min(1, c.wet + dt * 3); else c.wet = Math.max(0, c.wet - dt * 0.4);
  // --- steering: the angle to the course, with grip that loosens on sand, in water and in the air
  const grip = c.air ? 0.12 : 1 - c.soft * 0.25 - (lake ? 0.12 : 0);
  const vk = c.v / VMAX, turnMax = (0.85 - 0.42 * Math.min(1.2, vk)) * grip, aMax = 0.48 - 0.26 * Math.min(1, vk);
  let target = In.steer * turnMax + (c.air ? 0 : course.curv(c.s) * c.v * (G.help || !c.player ? 1 : 0.85));
  if ((G.help || !c.player) && Math.abs(In.steer) < 0.05 && !c.air) target += -c.a * 2.4;
  c.yawRate += (target - c.yawRate) * Math.min(1, dt * (c.air ? 1 : 6.5));
  c.a += (c.yawRate - course.curv(c.s) * c.v) * dt;
  c.a = clamp(c.a, -aMax, aMax);
  if (c.spin > 0) { c.spin = Math.max(0, c.spin - dt); c.a += Math.sin(G.t * 9) * dt * 0.6 * c.spin; }
  c.slip += ((Math.abs(In.steer) * vk * (In.brake ? 1.6 : 1) * (1 + c.soft)) * Math.sign(In.steer) * 0.26 - c.slip) * Math.min(1, dt * 4);
  c.steer += (In.steer - c.steer) * Math.min(1, dt * 10);
  c.s += c.v * Math.cos(c.a) * dt;
  c.x += c.v * Math.sin(c.a) * dt + c.push * dt;
  c.push *= Math.pow(0.1, dt);
  // --- the rocks, stakes or cliff edge: a scrape costs speed and turns you back in
  const lim = SOFT - CAR.w / 2;
  if (Math.abs(c.x) > lim) { c.x = Math.sign(c.x) * lim; if (c.a * Math.sign(c.x) > 0) c.a *= -0.25; c.v *= Math.pow(0.55, dt); if (c.scrape <= 0) ev(G, "scrape", { car: c, side: Math.sign(c.x) }); c.scrape = 0.25; }
  else c.scrape = Math.max(0, c.scrape - dt);
  // --- jumps and landings
  if (c.air) {
    c.vy -= 9.8 * 1.3 * dt; c.hop += c.vy * dt; c.airT += dt;
    if (c.hop <= 0) { c.hop = 0; c.air = false; c.bump = Math.min(1, -c.vy / 9); ev(G, "land", { car: c, hard: -c.vy }); c.vy = 0; if (c.airT > 0.6) c.boost = Math.min(1, c.boost + 0.1); }
  }
  for (const r of G.H.ramps) {
    const d = r.s - c.s;
    if (!c.air && d < 1 && d > -1 && !c.rampDone?.has(r)) {
      (c.rampDone || (c.rampDone = new Set())).add(r);
      if (c.v >= 20) { c.air = true; c.vy = Math.min(10, 2 + c.v * 0.12 * r.lip); c.hop = r.lip * 1.05; c.airT = 0; c.jumps++; c.boost = Math.min(1, c.boost + 0.18); ev(G, "jump", { car: c, s: r.s }); }
      else { c.bump = 0.6; ev(G, "land", { car: c, hard: 3 }); }
    }
  }
  // --- rocks
  if (!c.air || c.hop < (0.6)) {
    for (const r of G.H.rocks) {
      const ds = r.s - c.s; if (ds > 6 || ds < -6) continue;
      const rr = r.r + (r.kind === "sunk" ? 0.5 : 0.85), dx = r.x - c.x;
      if (Math.abs(ds) < rr + 1.4 && Math.abs(dx) < rr + 0.5 && !(r.hitBy && r.hitBy.has(c))) {
        (r.hitBy || (r.hitBy = new Set())).add(c);
        const big = r.kind === "spire" || r.r > 1.8;
        c.v *= big ? 0.42 : 0.58; c.stun = big ? 1.0 : 0.6; c.hits++; c.crashes = (c.crashes || 0) + 1; c.a += (dx > 0 ? -0.14 : 0.14); c.spin = 0.5; c.bump = 1;
        ev(G, "crash", { car: c, s: r.s, x: r.x, big, what: r.kind, splash: r.kind === "sunk" });
      }
    }
  }
  // --- dust devils shove you sideways and blind you a little
  for (const d of G.H.devils) { if (d.on <= 0) continue; const ds = d.s - c.s, dx = c.x - d.x; if (Math.abs(ds) < d.r && Math.abs(dx) < d.r) { c.push += (dx >= 0 ? 1 : -1) * 6 * dt * 10; if (c.player && !c.inDevil) ev(G, "devil"); c.inDevil = 1; } else c.inDevil = 0; }
  // --- drafting: tucked in behind another car fills the nitro and adds a little top speed
  let dr = 0; for (const o of G.cars) { if (o === c) continue; const ds = o.s - c.s, dx = Math.abs(o.x - c.x); if (ds > 4 && ds < 26 && dx < 2.4 && o.v > 25) dr = Math.max(dr, 1 - (ds - 4) / 22); }
  if (dr > 0.05 && c.draft < 0.05 && c.player) ev(G, "draft");
  c.draft += (dr - c.draft) * Math.min(1, dt * 3);
  if (c.draft > 0.1) { c.boost = Math.min(1, c.boost + dt * 0.07 * c.draft); c.drafts += dt; }
  if (lake && !c.wasLake) ev(G, "splash", { car: c }); c.wasLake = lake;
}

// cars bump each other: pushed apart sideways, the one behind loses speed
function contacts(G, dt) {
  const C = G.cars;
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    const a = C[i], b = C[j]; if (a.finished || b.finished) continue;
    if (a.air !== b.air && Math.max(a.hop, b.hop) > 0.9) continue;
    const ds = b.s - a.s, dx = b.x - a.x;
    if (Math.abs(ds) < CAR.l * 0.95 && Math.abs(dx) < CAR.w * 0.98) {
      const back = ds > 0 ? a : b, front = ds > 0 ? b : a;
      const side = Math.abs(dx) / CAR.w > Math.abs(ds) / CAR.l;   // mostly side by side: a sideways shove
      const k = dx >= 0 ? 1 : -1, pen = CAR.w * 0.98 - Math.abs(dx);
      if (side) { a.x -= k * pen * 0.5; b.x += k * pen * 0.5; a.a -= k * 0.05; b.a += k * 0.05; }
      else { const v0 = back.v; back.v = Math.min(back.v, front.v * 0.97); front.v = Math.max(front.v, v0 * 0.85); back.s = Math.min(back.s, front.s - CAR.l * 0.95); a.x -= k * 0.08; b.x += k * 0.08; }
      const hard = Math.abs(a.v - b.v) > 6 || side;
      if ((a.player || b.player) && (a.bumpT || 0) <= 0 && (b.bumpT || 0) <= 0) { ev(G, "bump", { s: (a.s + b.s) / 2, x: (a.x + b.x) / 2, side, hard }); a.bumpT = b.bumpT = 0.5; if (a.player) a.hits += hard ? 1 : 0; if (b.player) b.hits += hard ? 1 : 0; }
    }
  }
  for (const c of C) c.bumpT = Math.max(0, (c.bumpT || 0) - dt);
}

// the dust devils drift; markers spring back after a hit
function updateWorld(G, dt) {
  const pl = G.car;
  for (const d of G.H.devils) {
    const ahead = d.s - pl.s;
    if (ahead < 260 && ahead > -40 && G.state !== "count") { d.on = Math.min(1, d.on + dt * 0.5); if (!d.vx) d.vx = (d.x > 0 ? -1 : 1) * (2.2 + (d.seed % 100) / 100 * 1.6); d.x += d.vx * dt; if (Math.abs(d.x) > SOFT + 10) d.on = Math.max(0, d.on - dt); }
  }
}

// for the HUD and the bots
export const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
export function medal(place) { return place === 1 ? "gold" : place === 2 ? "silver" : place === 3 ? "bronze" : null; }
export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2); }
