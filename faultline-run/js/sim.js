// Faultline Run: the game itself, with no drawing. Every look (Original, 3D, HQ) reads this same state.
// The road is a centre line sampled every DS metres; everything on it lives in road coordinates: s (metres along the
// road) and x (metres right of the centre line). The world position of (s, x) comes from frame(s).
export const DS = 2;
export const HALF = 7;            // half the road's width: four 3.5 m lanes
export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const CAR = { w: 2.0, l: 4.6 };
export const FINISH = 7200;       // the tunnel mouth
export const DISTRICTS = [
  { id: "old", name: "Old Quarter", from: 0, to: 2400 },
  { id: "coast", name: "Seawall Drive", from: 2400, to: 4800 },
  { id: "harbor", name: "Harbor Freeway", from: 4800, to: FINISH + 400 },
];
export const LEVELS = {
  easy: { name: "Easy", front: 52, ramp: 1.0, traffic: 0.55, debris: 0.55, gaps: 3, rifts: 0.6, medals: [140, 125, 113] },
  normal: { name: "Normal", front: 60, ramp: 1.25, traffic: 0.8, debris: 0.8, gaps: 4, rifts: 0.85, medals: [138, 126, 117] },
  hard: { name: "Hard", front: 64, ramp: 1.5, traffic: 1.0, debris: 1.0, gaps: 5, rifts: 1.0, medals: [128, 118, 111] },
};
export const VMAX = 72, VBOOST = 93;

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const districtAt = (s) => DISTRICTS.find((d) => s < d.to) || DISTRICTS[DISTRICTS.length - 1];

// ---------- the road ----------
export function buildRoad(seed = 7) {
  const R = rng(seed), N = Math.ceil((FINISH + 600) / DS) + 1;
  const k = new Float32Array(N), px = new Float32Array(N), pz = new Float32Array(N), hd = new Float32Array(N), py = new Float32Array(N);
  // bends: each a smooth bump of curvature; radius never under 280 m so the scenery on the inside never folds
  const bends = [];
  let s = 180;
  while (s < FINISH - 150) {
    const len = 160 + R() * 260, d = districtAt(s).id;
    const maxK = d === "harbor" ? 1 / 420 : d === "coast" ? 1 / 300 : 1 / 280;
    const sign = bends.length && bends[bends.length - 1].a > 0 ? -1 : 1;   // bends alternate, so the road wanders but never loops
    bends.push({ c: s + len / 2, l: len, a: sign * maxK * (0.45 + R() * 0.55) });
    s += len + 60 + R() * 220;
  }
  for (let i = 0; i < N; i++) {
    const si = i * DS; let kk = 0;
    for (const b of bends) { const u = (si - b.c) / (b.l / 2); if (u > -1 && u < 1) kk += b.a * 0.5 * (1 + Math.cos(Math.PI * u)); }
    if (si > FINISH - 250) kk *= sstep(FINISH - 100, FINISH - 250, si);   // straight into the tunnel
    k[i] = kk;
  }
  for (let i = 1; i < N; i++) { hd[i] = hd[i - 1] + k[i] * DS; px[i] = px[i - 1] + Math.sin(hd[i]) * DS; pz[i] = pz[i - 1] - Math.cos(hd[i]) * DS; }
  // height: gentle rolls in the old town, the seawall a little up, the freeway raised on pillars, then down to the tunnel
  for (let i = 0; i < N; i++) {
    const si = i * DS; let y = Math.sin(si / 310) * 1.6 + Math.sin(si / 137 + 1) * 0.6;
    y *= 1 - sstep(2200, 2500, si) * 0.6;
    y += sstep(2300, 2600, si) * 2.2;
    y += sstep(4800, 5100, si) * 7.5 - sstep(6700, 7000, si) * 9.7;
    py[i] = y;
  }
  const at = (s, arr) => { const f = clamp(s / DS, 0, N - 1.001), i = f | 0, t = f - i; return arr[i] + (arr[i + 1] - arr[i]) * t; };
  const road = {
    N, k, px, pz, hd, py, bends, length: FINISH,
    heading: (s) => at(s, hd), curv: (s) => at(s, k), y: (s) => at(s, py),
    // world point for road coords; out = [x, y, z]; right-hand normal points to +x of the road
    point(s, x, out = [0, 0, 0]) { const h = at(s, hd); out[0] = at(s, px) + Math.cos(h) * x; out[2] = at(s, pz) + Math.sin(h) * x; out[1] = at(s, py); return out; },
    slope(s) { return (at(s + 1, py) - at(s - 1, py)) / 2; },
  };
  return road;
}

// ---------- hazards ----------
function placeHazards(road, L, seed) {
  const R = rng(seed * 31 + 5), H = { traffic: [], debris: [], gaps: [], rifts: [], posts: [], geysers: [], topples: [] };
  // full-width fissures with a buckled lip: you jump them at speed. Spread so each district gets some.
  const gapAt = [];
  for (let i = 0; i < L.gaps; i++) gapAt.push(900 + (i + 0.5) * (FINISH - 1500) / L.gaps + (R() - 0.5) * 260);
  for (const s of gapAt) H.gaps.push({ s, w: 6 + R() * 3, open: 0, lip: 0.9 + R() * 0.5 });
  const clearOfGaps = (s, m = 70) => !H.gaps.some((g) => Math.abs(g.s - s) < m);
  // traffic: cars fleeing in the same direction at city speeds, some stalled with hazard lights on
  for (let s = 260; s < FINISH - 160; s += (80 + R() * 110) / L.traffic) {
    if (!clearOfGaps(s, 55)) continue;
    const lane = (R() * 4) | 0, stalled = R() < 0.3, kind = R() < 0.18 ? "van" : R() < 0.3 ? "hatch" : "sedan";
    H.traffic.push({ s, x: LANES[lane] + (R() - 0.5) * 0.6, lane, v: stalled ? 0 : 14 + R() * 14, stalled, kind, col: (R() * 8) | 0, hit: 0, passed: false, yaw: stalled ? (R() - 0.5) * 0.5 : 0, dx: 0 });
  }
  // falling rubble: only beside buildings (old town, freeway sections near the cranes)
  for (let s = 400; s < FINISH - 200; s += (150 + R() * 200) / L.debris) {
    const d = districtAt(s).id; if (d === "coast" && R() < 0.7) continue; if (!clearOfGaps(s, 60)) continue;
    const side = R() < 0.5 ? -1 : 1;
    H.debris.push({ s, x: side * (1.5 + R() * 4.5), r: 1.2 + R() * 1.1, state: 0, t: 0, y: 30, seed: (R() * 1e6) | 0 });
  }
  // rifts: cracks that open across one or two lanes; drive round them
  for (let s = 600; s < FINISH - 250; s += (260 + R() * 260) / L.rifts) {
    if (!clearOfGaps(s, 80)) continue;
    const l0 = (R() * 3) | 0, n = R() < 0.4 ? 2 : 1, x0 = LANES[l0] - 1.75, x1 = LANES[Math.min(3, l0 + n - 1)] + 1.75;
    H.rifts.push({ s, len: 9 + R() * 10, x0, x1, open: 0, seed: (R() * 1e6) | 0 });
  }
  // a street lamp or a palm across one or two lanes
  for (let s = 700; s < FINISH - 300; s += 500 + R() * 500) {
    if (!clearOfGaps(s, 60)) continue;
    const side = R() < 0.5 ? -1 : 1, reach = 5 + R() * 4;
    H.posts.push({ s, side, reach, x0: side < 0 ? -HALF : HALF - reach, x1: side < 0 ? -HALF + reach : HALF, kind: districtAt(s).id === "coast" ? "palm" : "lamp", fall: 0 });
  }
  // burst water mains: a fountain and a wet, slippery patch
  for (let s = 500; s < FINISH - 300; s += 420 + R() * 520) H.geysers.push({ s, x: (R() - 0.5) * 10, on: 0 });
  // buildings that come down beside the road (scenery with dust; the rubble they shed is in debris)
  for (let s = 650; s < 2300; s += 380 + R() * 400) H.topples.push({ s, side: R() < 0.5 ? -1 : 1, t: -1, seed: (R() * 1e6) | 0 });
  for (let s = 5200; s < FINISH - 300; s += 600 + R() * 500) H.topples.push({ s, side: R() < 0.5 ? -1 : 1, t: -1, seed: (R() * 1e6) | 0, crane: true });
  return H;
}

// ---------- the run ----------
export function newRun({ level = "normal", seed = 7, road = null } = {}) {
  const L = LEVELS[level] || LEVELS.normal;
  road = road || buildRoad(seed);
  const H = placeHazards(road, L, seed);
  return {
    level, L, road, H, seed,
    t: 0, state: "count", count: 3.2,      // count, run, won, lost
    car: { s: 150, x: LANES[1], v: 0, a: 0, yawRate: 0, slip: 0, hop: 0, vy: 0, air: false, airT: 0, boost: 0.35, boosting: false, wet: 0, scrape: 0, stun: 0, steer: 0, hits: 0, jumps: 0, near: 0, top: 0, bump: 0 },
    front: { s: -30, v: 0 }, quake: 0.25, shock: 0, nextShock: 14,
    input: { steer: 0, brake: false, boost: false },
    events: [], best: 0, help: true,
  };
}

const ev = (G, type, o = {}) => { o.type = type; G.events.push(o); if (G.events.length > 64) G.events.shift(); };

export function step(G, dt) {
  const c = G.car, L = G.L, road = G.road, In = G.input;
  if (G.state === "count") { G.count -= dt; G.quake = 0.25 + 0.1 * Math.sin(G.t * 9); if (G.count <= 0) { G.state = "run"; ev(G, "go"); } updateWorld(G, dt, true); return; }
  if (G.state !== "run") { c.v *= Math.pow(0.35, dt); c.s += c.v * dt; updateWorld(G, dt, false); return; }
  G.t += dt;

  // --- quake strength: a steady rumble with aftershocks every 18-26 s
  G.nextShock -= dt; if (G.nextShock <= 0) { G.shock = 1; G.nextShock = 18 + ((G.t * 7919) % 8); ev(G, "aftershock"); }
  G.shock = Math.max(0, G.shock - dt * 0.33);
  G.quake = 0.32 + 0.45 * G.shock + 0.1 * Math.sin(G.t * 1.7) * Math.sin(G.t * 0.63);

  // --- throttle, brake, boost
  const wantBoost = In.boost && c.boost > 0.02 && !c.air;
  if (wantBoost && !c.boosting) ev(G, "boost"); c.boosting = wantBoost;
  if (c.boosting) c.boost = Math.max(0, c.boost - dt * 0.33); else c.boost = Math.min(1, c.boost + dt * 0.012);
  const vcap = (c.boosting ? VBOOST : VMAX) * (1 - c.wet * 0.06) * (c.scrape > 0 ? 0.9 : 1);
  if (!c.air) {
    if (In.brake) c.v = Math.max(0, c.v - 38 * dt);
    else if (c.stun > 0) c.v += 6 * dt;
    else if (c.v < vcap) c.v = Math.min(vcap, c.v + (c.boosting ? 26 : 15 - c.v * 0.12) * dt);
    else c.v = Math.max(vcap, c.v - 18 * dt);
    c.v += -road.slope(c.s) * 9.8 * 0.35 * dt;   // hills slow you a little going up
  }
  c.stun = Math.max(0, c.stun - dt);
  c.top = Math.max(c.top, c.v);

  // --- steering: the car turns relative to the road; the road bends under it
  const grip = c.air ? 0.15 : 1 - c.wet * 0.35;
  const vk = c.v / VMAX, turnMax = (0.9 - 0.45 * vk) * grip, aMax = 0.5 - 0.3 * Math.min(1, vk);   // rad/s; the faster you go, the gentler a lane change
  let target = In.steer * turnMax + (c.air ? 0 : road.curv(c.s) * c.v * (G.help ? 1 : 0.85));   // the wheel works relative to the road's bend
  if (G.help && Math.abs(In.steer) < 0.05 && !c.air) target += -c.a * 2.4;   // let go and it straightens up along the road
  c.yawRate += (target - c.yawRate) * Math.min(1, dt * (c.air ? 1 : 7));
  c.a += (c.yawRate - road.curv(c.s) * c.v) * dt;
  c.a = clamp(c.a, -aMax, aMax);
  c.slip += ((Math.abs(In.steer) * vk * (In.brake ? 1.6 : 1)) * Math.sign(In.steer) * 0.22 - c.slip) * Math.min(1, dt * 4);
  c.steer += (In.steer - c.steer) * Math.min(1, dt * 10);
  c.s += c.v * Math.cos(c.a) * dt;
  c.x += c.v * Math.sin(c.a) * dt;

  // --- walls: a scrape costs speed and turns you back in
  const lim = HALF + 1.1 - CAR.w / 2;
  if (Math.abs(c.x) > lim) { c.x = Math.sign(c.x) * lim; if (c.a * Math.sign(c.x) > 0) c.a *= -0.25; c.v *= Math.pow(0.6, dt); if (c.scrape <= 0) ev(G, "scrape", { side: Math.sign(c.x) }); c.scrape = 0.25; }
  else c.scrape = Math.max(0, c.scrape - dt);

  // --- jumps over fissures, landings
  if (c.air) {
    c.vy -= 9.8 * 1.35 * dt; c.hop += c.vy * dt; c.airT += dt;
    if (c.hop <= 0) { c.hop = 0; c.air = false; c.bump = Math.min(1, -c.vy / 9); ev(G, "land", { hard: -c.vy }); c.vy = 0; }
  }
  for (const g of G.H.gaps) {
    const d = g.s - c.s;
    if (!c.air && d < g.w * 0.5 + 0.5 && d > -g.w * 0.5) {
      if (c.v >= 26) { c.air = true; c.vy = Math.min(9, 2.5 + c.v * 0.085 * g.lip); c.hop = 0.05; c.airT = 0; c.jumps++; c.boost = Math.min(1, c.boost + 0.22); ev(G, "jump", { s: g.s }); }
      else { c.s = g.s + g.w * 0.5 + 2; c.v = 9; c.stun = 1.6; c.hits++; ev(G, "crash", { s: c.s, x: c.x, big: true, what: "gap" }); }
    }
  }

  // --- traffic, rubble, rifts, fallen posts
  if (!c.air || c.hop < 1.2) {
    for (const o of G.H.traffic) {
      const ds = o.s - c.s, dx = o.x + o.dx - c.x;
      if (Math.abs(ds) < 4.3 && Math.abs(dx) < 1.95 && o.hit <= 0) {
        o.hit = 1.2; o.v = Math.max(o.v, c.v * 0.7); o.dx += Math.sign(dx || 1) * 0.8; o.yaw += Math.sign(dx || 1) * 0.6;
        c.v *= 0.52; c.stun = 0.7; c.hits++; c.a += -Math.sign(dx || 1) * 0.12; ev(G, "crash", { s: c.s + 2, x: c.x + dx / 2, what: "car" });
      } else if (!o.passed && ds < -3 && ds > -10) {
        o.passed = true; if (Math.abs(dx) < 3.4 && c.v > 40) { c.near++; c.boost = Math.min(1, c.boost + 0.14); ev(G, "near", { s: o.s, x: o.x }); }
      }
    }
    for (const d of G.H.debris) if (d.state === 2 && Math.abs(d.s - c.s) < d.r + 2 && Math.abs(d.x - c.x) < d.r + 0.9 && !d.hitBy) {
      d.hitBy = 1; c.v *= 0.6; c.stun = 0.5; c.hits++; c.a += (c.x > d.x ? 0.08 : -0.08); ev(G, "crash", { s: d.s, x: d.x, what: "rubble" });
    }
    for (const r of G.H.rifts) if (r.open > 0.6 && c.s > r.s - r.len / 2 && c.s < r.s + r.len / 2 && c.x > r.x0 - 0.6 && c.x < r.x1 + 0.6 && !r.hitBy) {
      r.hitBy = 1; c.v *= 0.45; c.stun = 1; c.hits++; c.bump = 1; ev(G, "crash", { s: c.s, x: c.x, big: true, what: "rift" });
    }
    for (const p of G.H.posts) if (p.fall > 0.9 && Math.abs(p.s - c.s) < 1.8 && c.x > p.x0 - 0.9 && c.x < p.x1 + 0.9 && !p.hitBy) {
      p.hitBy = 1; c.v *= 0.62; c.stun = 0.5; c.hits++; ev(G, "crash", { s: p.s, x: c.x, what: "post" });
    }
  }
  c.wet = Math.max(0, c.wet - dt * 0.5);
  for (const g of G.H.geysers) if (g.on > 0 && Math.abs(g.s - c.s) < 30 && Math.abs(g.x - c.x) < 9) c.wet = 1;

  // --- the quake front: speeds up over the first half minute, and catches up harder when you are far ahead
  const f = G.front, gap = c.s - f.s;
  f.v = Math.min(L.front, 34 + L.ramp * G.t) + Math.max(0, gap - 320) * 0.12 - (gap < 60 ? 6 : 0);
  f.s += f.v * dt;
  if (f.s >= c.s - 1) { G.state = "lost"; ev(G, "caught"); }
  if (c.s >= FINISH) { G.state = "won"; ev(G, "won"); }
  updateWorld(G, dt, false);
}

// hazards wake up as you come near, so what you see coming is what you get
function updateWorld(G, dt, idle) {
  const c = G.car;
  for (const o of G.H.traffic) {
    if (Math.abs(o.s - c.s) > 700) continue;
    if (!o.stalled) { o.s += o.v * dt; for (const g of G.H.gaps) if (g.s - o.s > 0 && g.s - o.s < 14 + o.v * 0.6) { o.v = Math.max(0, o.v - 25 * dt); if (o.v < 0.5) { o.stalled = true; o.v = 0; } } }
    if (o.hit > 0) { o.hit -= dt; o.v *= Math.pow(0.4, dt); o.stalled = o.v < 1; }
  }
  for (const d of G.H.debris) {
    const ahead = d.s - c.s;
    if (d.state === 0 && ahead < 150 && ahead > 40 && !idle) { d.state = 1; d.t = 0; ev(G, "debrisWarn", { s: d.s, x: d.x }); }
    if (d.state === 1) { d.t += dt; d.y = Math.max(0, 30 - 0.5 * 16 * d.t * d.t); if (d.y <= 0) { d.state = 2; ev(G, "debrisLand", { s: d.s, x: d.x, r: d.r }); } }
  }
  for (const r of G.H.rifts) { const ahead = r.s - c.s; if (ahead < 190 && !idle) { if (r.open === 0) ev(G, "rift", { s: r.s }); r.open = Math.min(1, r.open + dt * 0.9); } }
  for (const g of G.H.gaps) { const ahead = g.s - c.s; if (ahead < 260 && !idle) { if (g.open === 0) ev(G, "fissure", { s: g.s }); g.open = Math.min(1, g.open + dt * 0.7); } }
  for (const p of G.H.posts) { const ahead = p.s - c.s; if (ahead < 120 && !idle && p.fall < 1) { if (p.fall === 0) ev(G, "post", { s: p.s }); p.fall = Math.min(1, p.fall + dt * 0.8); } }
  for (const g of G.H.geysers) { const ahead = g.s - c.s; if (ahead < 220 && !idle) g.on = Math.min(1, g.on + dt * 2); }
  for (const t of G.H.topples) { const ahead = t.s - c.s; if (t.t < 0 && ahead < 240 && !idle) { t.t = 0; ev(G, "topple", { s: t.s, side: t.side }); } if (t.t >= 0) t.t += dt; }
}

// for the HUD and the bots
export function gapToFront(G) { return G.car.s - G.front.s; }
export function medal(G, time) { const m = G.L.medals; return time <= m[2] ? "gold" : time <= m[1] ? "silver" : time <= m[0] ? "bronze" : null; }
export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2); }
