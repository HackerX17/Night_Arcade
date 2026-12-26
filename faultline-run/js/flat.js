// Faultline Run, the Original look: a top-down chase view in the arcade's neon style, drawn on a 2D canvas.
// The view turns with the road so your car always points up the screen. It reads the same game state as the 3D looks.
import { HALF, FINISH, districtAt, rng } from "./sim.js";

export function createFlat({ canvas, road }) {
  const g = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, shake = 0, flash = 0, t = 0;
  // scenery in road coordinates, made once
  const R = rng(13), blocks = [], palms = [], lamps = [];
  for (let s = 0; s < FINISH + 300; s += 14 + R() * 16) {
    const d = districtAt(s).id;
    for (const sd of [-1, 1]) {
      if (d === "coast" && sd > 0) { if (R() < 0.7) palms.push({ s: s + R() * 8, x: 10.5 }); continue; }
      const w = 10 + R() * 14, dep = 12 + R() * 22, back = (d === "coast" ? 20 : d === "harbor" ? 16 : 12) + R() * 8;
      blocks.push({ s, w, x: sd * (back + dep / 2), dep, h: d === "harbor" ? 0.4 : 0.6 + R() * 0.4, lit: R(), kind: d === "harbor" ? (R() < 0.6 ? "cont" : "ware") : "bld", hue: R() });
    }
  }
  for (let s = 0; s < FINISH; s += 32) for (const sd of [-1, 1]) lamps.push({ s, x: sd * 8.4 });
  const P = [0, 0, 0];

  function resize(w, h) { dpr = Math.min(2, window.devicePixelRatio || 1); W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  function render(G, dt) {
    t += dt; const c = G.car, h0 = road.heading(c.s) + c.a;
    for (const e of G.events.splice(0)) { if (e.type === "crash") { shake = Math.max(shake, e.big ? 1 : 0.6); flash = Math.max(flash, 0.3); } else if (e.type === "aftershock") shake = Math.max(shake, 1); else if (e.type === "land") shake = Math.max(shake, 0.4); }
    shake = Math.max(0, shake - dt * 1.5); flash = Math.max(0, flash - dt * 2);
    const calm = window.ARCADE_CALM ? 0.15 : 1, q = (G.quake * 1.5 + shake * 6) * calm;
    road.point(c.s, c.x, P); const cx = P[0], cz = P[2];
    const scale = Math.min(W, H * 0.75) / 34;                      // pixels per metre
    const ox = W / 2 + Math.sin(t * 37) * q, oy = H * 0.72 + Math.cos(t * 29) * q;
    const cs = Math.cos(h0), sn = Math.sin(h0);
    // world (x, z) to screen: rotate so the car's heading points up
    const sx = (x, z) => { const dx = x - cx, dz = z - cz; return ox + (dx * cs + dz * sn) * scale; };
    const sy = (x, z) => { const dx = x - cx, dz = z - cz; return oy + (-dx * sn + dz * cs) * scale; };
    const at = (s, x) => { road.point(s, x, P); return [sx(P[0], P[2]), sy(P[0], P[2])]; };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dist = districtAt(c.s).id;
    g.fillStyle = dist === "coast" ? "#071029" : "#05002a"; g.fillRect(0, 0, W, H);
    const s0 = c.s - 40, s1 = c.s + H / scale * 1.1;
    // the sea along the coast road, on the right
    if (dist === "coast" || districtAt(s1).id === "coast") {
      g.fillStyle = "#06163a"; g.beginPath(); let first = true;
      for (let s = s0; s <= s1; s += 6) { const [a, b] = at(s, 12); if (districtAt(s).id !== "coast") continue; first ? g.moveTo(a, b) : g.lineTo(a, b); first = false; }
      for (let s = s1; s >= s0; s -= 6) { const [a, b] = at(s, 200); if (districtAt(s).id !== "coast") continue; g.lineTo(a, b); }
      g.fill();
      g.strokeStyle = "rgba(0,229,255,.25)"; g.lineWidth = 1; for (let k = 0; k < 6; k++) { g.beginPath(); for (let s = s0; s <= s1; s += 8) { if (districtAt(s).id !== "coast") continue; const [a, b] = at(s, 18 + k * 9 + Math.sin(t + s * 0.05 + k) * 1.5); g.lineTo(a, b); } g.stroke(); }
    }
    // city blocks with lit windows
    for (const b of blocks) {
      if (b.s < s0 - 30 || b.s > s1 + 10) continue;
      const pts = [at(b.s, b.x - b.dep / 2), at(b.s + b.w, b.x - b.dep / 2), at(b.s + b.w, b.x + b.dep / 2), at(b.s, b.x + b.dep / 2)];
      g.fillStyle = b.kind === "cont" ? ["#5a1f2a", "#1d3a5a", "#2a4a2c", "#5a4a1c"][(b.hue * 4) | 0] : b.kind === "ware" ? "#1a1a2e" : `hsl(${250 + b.hue * 40},40%,${8 + b.h * 6}%)`;
      g.beginPath(); pts.forEach(([a, bb], i) => (i ? g.lineTo(a, bb) : g.moveTo(a, bb))); g.closePath(); g.fill();
      g.strokeStyle = b.kind === "bld" ? `hsla(${b.lit < 0.5 ? 300 : 190},100%,60%,.35)` : "rgba(255,255,255,.12)"; g.lineWidth = 1.5; g.stroke();
      if (b.kind === "bld") { g.fillStyle = "rgba(255,210,63,.55)"; const R2 = rng((b.s * 7) | 0); for (let i = 0; i < 6; i++) { const [a, bb] = at(b.s + 2 + R2() * (b.w - 4), b.x + (R2() - 0.5) * (b.dep - 4)); g.fillRect(a - 2, bb - 2, 4, 4); } }
    }
    // the road
    const edge = (x) => { const L = []; for (let s = s0; s <= s1; s += 3) L.push(at(s, x)); return L; };
    const Lft = edge(-HALF - 0.4), Rt = edge(HALF + 0.4);
    g.fillStyle = "#0d0a24"; g.beginPath(); Lft.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); for (let i = Rt.length - 1; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]); g.fill();
    // fissures: holes in the road with fire in them
    for (const gp of G.H.gaps) { if (gp.s < s0 || gp.s > s1) continue; const a = at(gp.s - gp.w / 2, -HALF - 1), b = at(gp.s - gp.w / 2, HALF + 1), c2 = at(gp.s + gp.w / 2, HALF + 1), d = at(gp.s + gp.w / 2, -HALF - 1);
      g.fillStyle = "#000"; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c2); g.lineTo(...d); g.fill();
      g.globalCompositeOperation = "lighter"; for (let k = 0; k < 10; k++) { const [fx, fy] = at(gp.s + Math.sin(t * 7 + k) * gp.w * 0.25, -6 + k * 1.35); const r = (3 + Math.sin(t * 11 + k * 2) * 1.2) * scale * 0.18; const gr = g.createRadialGradient(fx, fy, 0, fx, fy, r * 3); gr.addColorStop(0, "rgba(255,180,60,.9)"); gr.addColorStop(1, "rgba(255,46,77,0)"); g.fillStyle = gr; g.fillRect(fx - r * 3, fy - r * 3, r * 6, r * 6); }
      g.globalCompositeOperation = "source-over"; g.strokeStyle = "#ffd23f"; g.lineWidth = 2; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    // lane paint
    const line = (x, col, dash, w = 2) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.lineDashOffset = 0; g.beginPath(); edge(x).forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); g.setLineDash([]); };
    g.shadowBlur = 0;
    line(-HALF, "rgba(255,210,63,.8)", []); line(HALF, "rgba(243,240,255,.75)", []); line(-0.15, "rgba(255,210,63,.8)", []); line(0.15, "rgba(255,210,63,.8)", []);
    line(-3.5, "rgba(243,240,255,.55)", [3 * scale, 9 * scale]); line(3.5, "rgba(243,240,255,.55)", [3 * scale, 9 * scale]);
    // glow of the edges
    g.globalCompositeOperation = "lighter"; line(-HALF - 0.6, "rgba(255,43,214,.18)", [], 8); line(HALF + 0.6, "rgba(0,229,255,.18)", [], 8); g.globalCompositeOperation = "source-over";
    // street lamps: warm pools
    g.globalCompositeOperation = "lighter";
    for (const l of lamps) { if (l.s < s0 || l.s > s1) continue; const [a, b] = at(l.s, l.x * 0.7); const gr = g.createRadialGradient(a, b, 0, a, b, scale * 6); gr.addColorStop(0, "rgba(255,170,90,.22)"); gr.addColorStop(1, "rgba(255,170,90,0)"); g.fillStyle = gr; g.fillRect(a - scale * 6, b - scale * 6, scale * 12, scale * 12); }
    g.globalCompositeOperation = "source-over";
    for (const p of palms) { if (p.s < s0 || p.s > s1) continue; const [a, b] = at(p.s, p.x); g.strokeStyle = "#2f7d4f"; g.lineWidth = 2.5; for (let k = 0; k < 7; k++) { const an = k / 7 * 6.28 + p.s; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + Math.cos(an) * scale * 1.5, b + Math.sin(an) * scale * 1.5, a + Math.cos(an + 0.4) * scale * 2.6, b + Math.sin(an + 0.4) * scale * 2.6); g.stroke(); } }
    // rifts, posts, rubble, geysers
    for (const r of G.H.rifts) { if (r.open <= 0 || r.s < s0 || r.s > s1) continue; const R2 = rng(r.seed); g.fillStyle = "#000"; g.beginPath();
      for (let k = 0; k <= 10; k++) { const [a, b] = at(r.s - r.len * 0.15 * r.open * (0.5 + R2()), r.x0 + (r.x1 - r.x0) * k / 10); k ? g.lineTo(a, b) : g.moveTo(a, b); }
      for (let k = 10; k >= 0; k--) { const [a, b] = at(r.s + r.len * 0.15 * r.open * (0.5 + R2()), r.x0 + (r.x1 - r.x0) * k / 10); g.lineTo(a, b); }
      g.fill(); g.strokeStyle = `rgba(255,120,40,${0.6 + Math.sin(t * 9) * 0.2})`; g.lineWidth = 2; g.stroke(); }
    for (const p of G.H.posts) { if (p.fall <= 0 || p.s < s0 || p.s > s1) continue; const e = p.fall, base = p.side < 0 ? -HALF - 1 : HALF + 1, tip = base + (p.side < 0 ? 1 : -1) * (p.reach + 1.5) * e;
      const [a, b] = at(p.s, base), [c2, d] = at(p.s, tip); g.strokeStyle = p.kind === "palm" ? "#8a6a45" : "#b3aad8"; g.lineWidth = scale * 0.5; g.lineCap = "round"; g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); g.lineCap = "butt";
      g.fillStyle = p.kind === "palm" ? "#2f7d4f" : "#ffd23f"; g.beginPath(); g.arc(c2, d, scale * (p.kind === "palm" ? 1.6 : 0.5), 0, 6.28); g.fill(); }
    for (const d of G.H.debris) { if (d.state === 0 || d.s < s0 || d.s > s1) continue; const [a, b] = at(d.s, d.x);
      if (d.state === 1) { g.strokeStyle = "rgba(255,46,77,.8)"; g.lineWidth = 2; g.beginPath(); g.arc(a, b, d.r * scale * (0.6 + d.y / 30), 0, 6.28); g.stroke(); g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(a, b, d.r * scale * (1 - d.y / 40), 0, 6.28); g.fill(); }
      else { g.fillStyle = "#6f675c"; g.beginPath(); g.arc(a, b, d.r * scale, 0, 6.28); g.fill(); g.fillStyle = "#8a8276"; g.beginPath(); g.arc(a - 2, b - 2, d.r * scale * 0.6, 0, 6.28); g.fill(); }
      if (d.state === 1) { const [a2, b2] = [a, b - d.y * scale * 0.4]; g.fillStyle = "#9a948a"; g.beginPath(); g.arc(a2, b2, d.r * scale * (1 + d.y / 40), 0, 6.28); g.fill(); } }
    for (const w of G.H.geysers) { if (w.on <= 0 || w.s < s0 || w.s > s1) continue; const [a, b] = at(w.s, w.x); g.globalCompositeOperation = "lighter"; for (let k = 0; k < 8; k++) { const r = scale * (1 + k * 0.5); g.fillStyle = `rgba(120,200,255,${0.12 - k * 0.012})`; g.beginPath(); g.arc(a + Math.sin(t * 5 + k) * 3, b + Math.cos(t * 4 + k) * 3, r, 0, 6.28); g.fill(); } g.globalCompositeOperation = "source-over"; }
    // traffic
    const car = (s, x, yaw, body, tail, w, l, glow) => { const [a, b] = at(s, x), hh = road.heading(s) - h0 + yaw; g.save(); g.translate(a, b); g.rotate(hh);
      if (glow) { g.shadowColor = glow; g.shadowBlur = 18; }
      g.fillStyle = body; g.beginPath(); (g.roundRect ? g.roundRect(-w / 2 * scale, -l / 2 * scale, w * scale, l * scale, scale * 0.5) : g.rect(-w / 2 * scale, -l / 2 * scale, w * scale, l * scale)); g.fill(); g.shadowBlur = 0;
      g.fillStyle = "rgba(10,10,30,.75)"; g.fillRect(-w * 0.38 * scale, -l * 0.18 * scale, w * 0.76 * scale, l * 0.34 * scale);
      g.fillStyle = tail; g.fillRect(-w * 0.45 * scale, l * 0.42 * scale, w * 0.9 * scale, scale * 0.25); g.restore(); };
    for (const o of G.H.traffic) { if (o.s < s0 || o.s > s1) continue; const blink = o.stalled && Math.sin(t * 7) > 0; car(o.s, o.x + o.dx, o.yaw, ["#d9dbdc", "#9aa1a8", "#3a3d44", "#2b4a70", "#9a2a2d", "#3f5c46", "#b8ad94", "#5d6168"][o.col % 8], blink ? "#ffb020" : "#ff2e4d", 2, o.kind === "van" ? 5 : 4.4, null); }
    // the player: the yellow Kestrel, boost flame, brake lights
    if (c.boosting) { g.globalCompositeOperation = "lighter"; const [a, b] = at(c.s - 3.2, c.x); const gr = g.createRadialGradient(a, b, 0, a, b, scale * 2.2); gr.addColorStop(0, "rgba(120,200,255,.9)"); gr.addColorStop(1, "rgba(0,229,255,0)"); g.fillStyle = gr; g.fillRect(a - scale * 3, b - scale * 3, scale * 6, scale * 6); g.globalCompositeOperation = "source-over"; }
    const lift = 1 + c.hop * 0.08;
    if (c.hop > 0.05) { const [a, b] = at(c.s, c.x); g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse(a, b, scale, scale * 2.2, 0, 0, 6.28); g.fill(); }
    g.save(); const [pa, pb] = at(c.s, c.x); g.translate(pa, pb - c.hop * scale * 0.4); g.scale(lift, lift); g.translate(-pa, -(pb - c.hop * scale * 0.4)); car(c.s + c.hop * 0.4, c.x, c.a - road.heading(c.s) + road.heading(c.s) - c.slip * 0.5 + 0 * h0, "#ffc20a", G.input.brake ? "#ff6070" : "#ff2e4d", 2, 4.6, "rgba(255,210,63,.6)"); g.restore();
    // the quake front: a churning wall of dust behind you
    const fs = G.front.s;
    if (fs > s0 - 20) { const [fa, fb] = at(fs, 0); const top = fb; const gr = g.createLinearGradient(0, top - 60, 0, top + 40); gr.addColorStop(0, "rgba(120,90,70,0)"); gr.addColorStop(0.5, "rgba(120,90,70,.75)"); gr.addColorStop(1, "rgba(40,20,20,.95)"); g.fillStyle = gr; g.fillRect(0, top - 60, W, H - top + 60); void fa;
      g.fillStyle = "rgba(255,46,77,.8)"; for (let k = 0; k < 14; k++) { const x = (k / 14) * W + Math.sin(t * 3 + k) * 20; g.fillRect(x, top + Math.sin(t * 5 + k * 2) * 6, 22, 3); } }
    if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.6 * calm})`; g.fillRect(0, 0, W, H); }
    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.55)"); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  return { render, resize, setRun() {}, prebuild() {} };
}
