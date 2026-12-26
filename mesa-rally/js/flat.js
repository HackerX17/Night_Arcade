// Mesa Rally, the Original look: a top-down chase view drawn on a 2D canvas in the arcade's style. The view turns with the
// course so your Rustjack always points up the screen. It reads the same race state as the 3D looks.
import { HALF, SOFT, FINISH, LAKE, stageAt, inLake, rng, rampHeight } from "./sim.js";

const PAINT = ["#5c6266", "#b01c18", "#1a1a1e", "#cfcdc0", "#deaa1e", "#c4a276", "#a85c34"];

export function createFlat({ canvas, course }) {
  const g = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, shake = 0, t = 0;
  // scenery in course coordinates, made once: cliff blocks along the canyon, shore rocks round the lake, mesas off the pan
  const R = rng(17), blocks = [], specks = [];
  for (let s = -200; s < FINISH + 400; s += 9 + R() * 14) {
    const st = stageAt(s).id, wd = st === "canyon" ? 40 + R() * 26 : st === "lake" ? 90 + R() * 50 : 70 + R() * 60;
    for (const sd of [-1, 1]) if (st !== "pan" || R() < 0.6) blocks.push({ s, x: sd * (wd + R() * 14), w: 10 + R() * 18, d: 12 + R() * 26, k: R(), st });
  }
  for (let i = 0; i < 2600; i++) { const s = R() * (FINISH + 300), x = (R() - 0.5) * 120; specks.push({ s, x, r: 0.15 + R() * 0.35, k: R() }); }
  const P = [0, 0, 0];

  function resize(w, h) { dpr = Math.min(2, window.devicePixelRatio || 1); W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  function render(G, dt) {
    t += dt; const c = G.car, h0 = course.heading(c.s);
    for (const e of G.events.splice(0)) { if (e.type === "crash" && e.car && e.car.player) shake = Math.max(shake, e.big ? 1 : 0.6); else if (e.type === "land" && e.car && e.car.player) shake = Math.max(shake, Math.min(0.8, e.hard / 10)); }
    shake = Math.max(0, shake - dt * 1.5);
    const calm = window.ARCADE_CALM ? 0.15 : 1, q = shake * 6 * calm;
    course.point(c.s, c.x * 0.6, P); const cx = P[0], cz = P[2];
    const scale = Math.min(W, H * 0.75) / 40;                      // pixels per metre
    const ox = W / 2 + Math.sin(t * 37) * q, oy = H * 0.7 + Math.cos(t * 29) * q;
    const cs = Math.cos(h0), sn = Math.sin(h0);
    const sx = (x, z) => ox + ((x - cx) * cs + (z - cz) * sn) * scale;
    const sy = (x, z) => oy + (-(x - cx) * sn + (z - cz) * cs) * scale;
    const at = (s, x) => { course.point(s, x, P); return [sx(P[0], P[2]), sy(P[0], P[2])]; };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s0 = c.s - 30, s1 = c.s + H / scale * 1.05;
    // the desert floor
    g.fillStyle = "#3a1a10"; g.fillRect(0, 0, W, H);
    const band = (xa, xb, col, step = 4) => { g.fillStyle = col; g.beginPath(); for (let s = s0; s <= s1; s += step) { const [a, b] = at(s, xa); s === s0 ? g.moveTo(a, b) : g.lineTo(a, b); } for (let s = s1; s >= s0; s -= step) { const [a, b] = at(s, xb); g.lineTo(a, b); } g.fill(); };
    band(-SOFT - 30, SOFT + 30, "#5a2a16"); band(-SOFT, SOFT, "#7a3a1c"); band(-HALF, HALF, "#9a4c24");
    // the lake: a sheet of water over the whole flat, sky gold on it
    if (s1 > LAKE.from && s0 < LAKE.to) {
      const a0 = Math.max(s0, LAKE.from), a1 = Math.min(s1, LAKE.to); g.fillStyle = "rgba(255,170,90,.32)"; g.beginPath();
      for (let s = a0; s <= a1; s += 4) { const [a, b] = at(s, -150); s === a0 ? g.moveTo(a, b) : g.lineTo(a, b); } for (let s = a1; s >= a0; s -= 4) { const [a, b] = at(s, 150); g.lineTo(a, b); } g.fill();
      g.strokeStyle = "rgba(255,220,160,.25)"; g.lineWidth = 1; for (let k = 0; k < 10; k++) { g.beginPath(); for (let s = a0; s <= a1; s += 6) { const [a, b] = at(s, -60 + k * 13 + Math.sin(t * 0.8 + s * 0.04 + k) * 1.5); g.lineTo(a, b); } g.stroke(); }
    }
    // the cracked pan: a net of thin dark lines
    if (stageAt(s1).id === "pan") { g.strokeStyle = "rgba(40,14,6,.45)"; g.lineWidth = 1;
      for (let s = Math.max(s0, 4900) - (Math.max(s0, 4900) % 3); s < s1; s += 3) for (let x = -24; x < 24; x += 3) { const R2 = rng(((s * 131) ^ (x * 977)) >>> 0); const [a, b] = at(s + R2() * 1.5, x + R2() * 1.5), [c2, d] = at(s + 3 + R2() * 1.5, x + R2() * 1.5), [e2, f] = at(s + R2() * 1.5, x + 3 + R2() * 1.5); g.beginPath(); g.moveTo(c2, d); g.lineTo(a, b); g.lineTo(e2, f); g.stroke(); } }
    // tyre ruts along the racing line
    g.strokeStyle = "rgba(40,14,6,.35)"; g.lineWidth = Math.max(1, scale * 0.35);
    for (let k = 0; k < 9; k++) { g.beginPath(); for (let s = s0; s <= s1; s += 5) { const [a, b] = at(s, -9 + k * 2.25 + Math.sin(s * 0.009 + k * 1.9) * 1.1); s === s0 ? g.moveTo(a, b) : g.lineTo(a, b); } g.stroke(); }
    for (const p of specks) { if (p.s < s0 || p.s > s1 || (inLake(p.s) && Math.abs(p.x) < 80)) continue; const [a, b] = at(p.s, p.x); g.fillStyle = p.k < 0.5 ? "rgba(30,10,4,.5)" : "rgba(200,120,70,.35)"; g.fillRect(a, b, p.r * scale, p.r * scale); }
    // cliffs: blocky red rock with a lit edge
    for (const b of blocks) { if (b.s < s0 - 40 || b.s > s1 + 10) continue; const pts = [at(b.s, b.x - b.d / 2), at(b.s + b.w, b.x - b.d / 2), at(b.s + b.w, b.x + b.d / 2), at(b.s, b.x + b.d / 2)];
      g.fillStyle = b.k < 0.33 ? "#8a3218" : b.k < 0.66 ? "#a2401e" : "#74280f"; g.beginPath(); pts.forEach(([a, bb], i) => (i ? g.lineTo(a, bb) : g.moveTo(a, bb))); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,170,90,.35)"; g.lineWidth = 1.5; g.stroke(); }
    // ramps: chevrons across the course
    for (const r of G.H.ramps) { if (r.s < s0 || r.s > s1 + 20) continue; for (let k = 0; k < 4; k++) { const ss = r.s - 12 + k * 3; g.strokeStyle = k === 3 ? "#ffd23f" : "rgba(255,210,63,.45)"; g.lineWidth = scale * 0.5; g.beginPath(); for (let x = -HALF; x <= HALF; x += 2) { const [a, b] = at(ss - Math.abs(x) * 0.12, x); x === -HALF ? g.moveTo(a, b) : g.lineTo(a, b); } g.stroke(); } }
    // stakes, rocks, devils
    for (const k of G.H.stakes) { if (k.s < s0 || k.s > s1) continue; const [a, b] = at(k.s, k.x); g.fillStyle = "#ff5a1f"; g.fillRect(a - 2, b - 2, 4, 4); }
    for (const r of G.H.rocks) { if (r.s < s0 - 4 || r.s > s1) continue; const [a, b] = at(r.s, r.x); const sunk = r.kind === "sunk";
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(a + scale * 0.5, b + scale * 0.4, r.r * scale, r.r * scale * 0.9, 0, 0, 6.28); g.fill();
      g.fillStyle = sunk ? "rgba(90,40,20,.55)" : r.kind === "spire" ? "#c25a2a" : "#9a4a26"; g.beginPath(); g.arc(a, b, r.r * scale, 0, 6.28); g.fill();
      if (!sunk) { g.fillStyle = "rgba(255,180,110,.4)"; g.beginPath(); g.arc(a - r.r * scale * 0.3, b - r.r * scale * 0.3, r.r * scale * 0.45, 0, 6.28); g.fill(); } else { g.strokeStyle = "rgba(255,230,190,.5)"; g.lineWidth = 1.5; g.beginPath(); g.arc(a, b, r.r * scale * (1.1 + Math.sin(t * 3) * 0.1), 0, 6.28); g.stroke(); } }
    for (const d of G.H.devils) { if (d.on <= 0 || d.s < s0 || d.s > s1) continue; const [a, b] = at(d.s, d.x); for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(230,170,110,${0.35 * d.on})`; g.lineWidth = 2; g.beginPath(); g.arc(a, b, d.r * scale * (0.3 + k * 0.14), t * 6 + k, t * 6 + k + 3.5); g.stroke(); } }
    // the machines
    const machine = (car, body, w, l) => { const [a, b] = at(car.s, car.x); const lift = 1 + car.hop * 0.1;
      if (car.hop > 0.05) { g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(a, b, w * scale * 0.6, l * scale * 0.55, 0, 0, 6.28); g.fill(); }
      g.save(); g.translate(a, b - car.hop * scale * 0.5); g.rotate((car.a || 0) - (car.slip || 0) * 0.3); g.scale(lift, lift);
      if (car.boosting) { g.globalCompositeOperation = "lighter"; for (const fx of [-0.33, -0.11, 0.11, 0.33]) { const gr = g.createLinearGradient(0, l * scale * 0.5, 0, l * scale * 1.2); gr.addColorStop(0, "rgba(255,200,80,.95)"); gr.addColorStop(1, "rgba(255,80,10,0)"); g.fillStyle = gr; g.fillRect(fx * scale - scale * 0.12, l * scale * 0.5, scale * 0.24, l * scale * 0.7); } g.globalCompositeOperation = "source-over"; }
      g.fillStyle = "#151210"; for (const [wx, wz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.fillRect(wx * w * scale * 0.5 - scale * 0.25, wz * l * scale * 0.3 - scale * 0.45, scale * 0.5, scale * 0.9);
      g.fillStyle = body; g.beginPath(); (g.roundRect ? g.roundRect(-w / 2 * scale, -l / 2 * scale, w * scale, l * scale, scale * 0.5) : g.rect(-w / 2 * scale, -l / 2 * scale, w * scale, l * scale)); g.fill();
      g.fillStyle = "rgba(90,40,16,.5)"; g.fillRect(-w * 0.3 * scale, -l * 0.05 * scale, w * 0.25 * scale, l * 0.2 * scale);
      g.fillStyle = "rgba(10,10,14,.7)"; g.fillRect(-w * 0.36 * scale, -l * 0.12 * scale, w * 0.72 * scale, l * 0.3 * scale);
      g.fillStyle = "#ff2a1a"; g.fillRect(-w * 0.42 * scale, l * 0.46 * scale, w * 0.18 * scale, scale * 0.2); g.fillRect(w * 0.24 * scale, l * 0.46 * scale, w * 0.18 * scale, scale * 0.2);
      if (car.player || car.kind !== "coupe") { g.fillStyle = car.player ? "#b81418" : "#7a1a18"; g.beginPath(); g.moveTo(-w * 0.4 * scale, l * 0.35 * scale); g.lineTo(-w * 0.4 * scale - scale * 1.2, l * 0.35 * scale + scale * (0.6 + Math.sin(t * 14 + car.s) * 0.2)); g.lineTo(-w * 0.4 * scale - scale * 0.1, l * 0.35 * scale + scale * 1.1); g.fill(); }
      g.restore(); };
    for (const o of G.cars) { if (o.player || o.s < s0 - 6 || o.s > s1) continue; machine(o, PAINT[o.col % PAINT.length], o.kind === "truck" ? 2.3 : 2.05, o.kind === "truck" || o.kind === "pickup" ? 5 : 4.4); }
    machine(c, "#1e8a82", 2.1, 4.55);
    // the warm haze and a vignette
    const hz = g.createLinearGradient(0, 0, 0, H * 0.45); hz.addColorStop(0, "rgba(255,170,90,.35)"); hz.addColorStop(1, "rgba(255,170,90,0)"); g.fillStyle = hz; g.fillRect(0, 0, W, H * 0.45);
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(20,4,0,.55)"); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    void rampHeight;
  }
  return { render, resize, setRun() {}, prebuild() {} };
}
