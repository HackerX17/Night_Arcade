// Shiftwing, the Original look: the same flight drawn in 2D neon on a canvas, seen from behind the craft
// (a synthwave sea grid, cliffs as glowing outlines, gates as rings). Reads the game state; never changes it.
import { FINISH, FORMS, halfWidth, wallHeight, reachMix, rockPos } from "./sim.js";

const PAL = [   // per reach: sky top, sky horizon, sea, grid line, cliff fill, cliff edge
  ["#071433", "#2a6aa8", "#03101e", "#2fd8ff", "#0a1a2a", "#3ff0ff"],
  ["#0b1520", "#3f6a72", "#03130f", "#3fffc0", "#0b1b16", "#6bffb8"],
  ["#0a1430", "#7aa8d8", "#06142a", "#bfe8ff", "#13223a", "#dff4ff"],
  ["#12040a", "#b8401c", "#120404", "#ff7a1a", "#1a0806", "#ff5a2a"],
];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PALN = PAL.map((p) => p.map(hex));
const W4 = [0, 0, 0, 0];
// the craft's outline seen from behind and a little above: the planform (same curves as the 3D model), squashed in depth
const OUTLINE = (() => { const zLE = (a) => -4.3 + 5.9 * Math.pow(a, 1.6), zTE = (a) => 3.3 - 4.5 * Math.pow(a, 0.9) + 2.95 * a * a * a, up = (a) => { const t = Math.min(1, Math.max(0, (a - 0.7) / 0.3)); return 1.7 * Math.pow(t * t * (3 - 2 * t), 2); };
  const pts = [], N = 14; for (let i = -N; i <= N; i++) { const u = i / N, a = Math.abs(u); pts.push([u * 6.4, zLE(a) * 0.2 - up(a) - 0.45]); }
  for (let i = N; i >= -N; i--) { const u = i / N, a = Math.abs(u); pts.push([u * 6.4, zTE(a) * 0.2 - up(a) - 0.25]); } return pts; })();
function mixCol(s, k) { reachMix(s, W4); let r = 0, g = 0, b = 0; for (let i = 0; i < 4; i++) { const c = PALN[i][k]; r += c[0] * W4[i]; g += c[1] * W4[i]; b += c[2] * W4[i]; } return `rgb(${r | 0},${g | 0},${b | 0})`; }

export function createFlat({ canvas, course }) {
  const ctx = canvas.getContext("2d"); let w = 1, h = 1, dpr = 1, f = 1;
  const P = [0, 0, 0], Q = [0, 0, 0];
  let cam = { s: 0, x: 0, y: 14, h: 0, px: 0, pz: 0, roll: 0 }, sparks = [], time = 0, shake = 0;
  function setCam(G) {
    const c = G.craft; cam.x += (c.x - cam.x) * 0.12; cam.y += (c.y + 3 - cam.y) * 0.12; cam.s = c.s - 18; cam.h = course.heading(c.s);
    course.point(cam.s, cam.x, P); cam.px = P[0]; cam.pz = P[2]; cam.roll += (c.bank * 0.3 - cam.roll) * 0.1;
  }
  // world (from course coordinates) → screen; returns false if behind the camera
  const out = { x: 0, y: 0, z: 0, k: 0 };
  function proj(s, x, y) {
    course.point(s, x, P); const dx = P[0] - cam.px, dz = P[2] - cam.pz, ch = Math.cos(cam.h), sh = Math.sin(cam.h);
    const xr = dx * ch + dz * sh, zr = dx * sh - dz * ch, yr = y - cam.y;
    if (zr < 1) return false;
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll), X = xr * cr - yr * sr, Y = xr * sr + yr * cr;
    out.k = f / zr; out.x = w / 2 + X * out.k; out.y = h * 0.42 - Y * out.k; out.z = zr; return true;
  }
  function spark(x, y, col, n, sp = 240) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.3 + Math.random()); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, t: 0, col }); } }
  function prebuild() { sparks = []; }

  function render(G, dt, evs = []) {
    time += dt; const c = G.craft; setCam(G);
    const gw = w, gh = h; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    shake = Math.max(0, shake - dt * 2); const sh = (c.shake + shake) * (window.ARCADE_CALM ? 0.15 : 1) * 6;
    ctx.save(); ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    // sky
    const hy = h * 0.42 - (0 - cam.y) * 0 ; const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    sky.addColorStop(0, mixCol(c.s, 0)); sky.addColorStop(1, mixCol(c.s, 1)); ctx.fillStyle = sky; ctx.fillRect(-20, -20, gw + 40, gh + 40);
    // a sun or moon low on the horizon
    ctx.globalCompositeOperation = "lighter"; const sg = ctx.createRadialGradient(gw * 0.62, h * 0.34, 0, gw * 0.62, h * 0.34, h * 0.25);
    sg.addColorStop(0, "rgba(255,220,180,.55)"); sg.addColorStop(1, "rgba(255,120,80,0)"); ctx.fillStyle = sg; ctx.fillRect(0, 0, gw, h * 0.6); ctx.globalCompositeOperation = "source-over";
    // sea
    const horizon = proj(cam.s + 6000, 0, 0) ? out.y : h * 0.42;
    ctx.fillStyle = mixCol(c.s, 2); ctx.fillRect(-20, horizon, gw + 40, gh - horizon + 20);
    const gl = mixCol(c.s, 3); ctx.strokeStyle = gl; ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.5; ctx.beginPath();
    const s0 = Math.floor(cam.s / 40) * 40;
    for (let s = s0 + 40; s < cam.s + 1600; s += 40) { let first = true; for (let x = -220; x <= 220; x += 40) { if (!proj(s, x + cam.x - (cam.x % 40), 0)) continue; first ? ctx.moveTo(out.x, out.y) : ctx.lineTo(out.x, out.y); first = false; } }
    for (let x = -240; x <= 240; x += 40) { const xx = x + cam.x - (cam.x % 40); let first = true; for (let s = cam.s + 4; s < cam.s + 1600; s += 60) { if (!proj(s, xx, 0)) continue; first ? ctx.moveTo(out.x, out.y) : ctx.lineTo(out.x, out.y); first = false; } }
    ctx.stroke(); ctx.globalAlpha = 1;
    // cliffs, far to near
    const fill = mixCol(c.s, 4), edge = mixCol(c.s, 5);
    for (const side of [-1, 1]) {
      let prev = null;
      for (let s = cam.s + 1400; s > cam.s + 2; s -= 25) {
        const H = wallHeight(s); if (H < 5) { prev = null; continue; } const W = halfWidth(s) + 4, top = Math.min(H, 160);
        if (!proj(s, side * W, 0)) { prev = null; continue; } const a = { x: out.x, y: out.y }; proj(s, side * W, top); const b = { x: out.x, y: out.y }; proj(s, side * (W + 80), top); const o = { x: out.x, y: out.y };
        if (prev) { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(prev.a.x, prev.a.y); ctx.lineTo(prev.b.x, prev.b.y); ctx.lineTo(prev.o.x, prev.o.y); ctx.lineTo(o.x, o.y); ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = edge; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(prev.b.x, prev.b.y); ctx.lineTo(b.x, b.y); ctx.moveTo(prev.a.x, prev.a.y); ctx.lineTo(a.x, a.y); ctx.stroke();
          if (((s / 25) | 0) % 4 === 0) { ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } ctx.globalAlpha = 1; }
        prev = { a, b, o };
      }
    }
    // hazards and gates, far to near
    const items = [];
    for (const g of G.gates) if (g.s > cam.s + 2 && g.s < cam.s + 1800 && (g.state === 0 || g.t < 0.5)) items.push({ s: g.s, g });
    for (const z of G.hz) if (z.s > cam.s - 2 && z.s < cam.s + 1800 && z.kind !== "fog") items.push({ s: z.s, z });
    items.sort((a, b) => b.s - a.s);
    ctx.lineCap = "round";
    for (const it of items) {
      if (it.g) { const g = it.g; if (!proj(g.s, g.x, g.y)) continue; const R = G.L.gateR * out.k * (1 + (g.state === 1 ? g.t * 2 : 0)), col = g.state === 2 ? "#ff2e4d" : FORMS[g.form].col, a = g.state ? Math.max(0, 1 - g.t * 2) : g === G.gates[G.next] ? 1 : 0.55;
        ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, R * 0.18); ctx.globalCompositeOperation = "lighter"; ctx.beginPath(); ctx.ellipse(out.x, out.y, R, R, 0, 0, 6.28); ctx.stroke();
        ctx.lineWidth = Math.max(1, R * 0.06); ctx.globalAlpha = a * 0.4; ctx.beginPath(); ctx.ellipse(out.x, out.y, R * 1.15, R * 1.15, 0, 0, 6.28); ctx.stroke(); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; continue; }
      const z = it.z;
      if (z.kind === "stack") { if (!proj(z.s, z.x - z.r, 0)) continue; const x0 = out.x, y0 = out.y, k = out.k; proj(z.s, z.x + z.r, 70); ctx.fillStyle = "#141820"; ctx.strokeStyle = "#8fa0b8"; ctx.lineWidth = 1.5; ctx.fillRect(x0, out.y, out.x - x0, y0 - out.y); ctx.strokeRect(x0, out.y, out.x - x0, y0 - out.y); }
      else if (z.kind === "curtain" || z.kind === "lava") { const W = halfWidth(z.s), xa = Math.max(z.x0, -W - 4), xb = Math.min(z.x1, W + 4); if (!proj(z.s, xa, 0)) continue; const x0 = out.x, y0 = out.y; proj(z.s, xb, Math.min(wallHeight(z.s) * 0.7, 160));
        const lava = z.kind === "lava"; ctx.globalAlpha = 0.55; ctx.fillStyle = lava ? "#ff5a10" : "#bfeaff"; ctx.fillRect(x0, out.y, out.x - x0, y0 - out.y); ctx.globalAlpha = 0.9; ctx.strokeStyle = lava ? "#ffb020" : "#ffffff"; ctx.lineWidth = 1;
        ctx.beginPath(); const n = 14; for (let i = 0; i <= n; i++) { const xx = x0 + (out.x - x0) * i / n, ph = (time * (lava ? 0.6 : 2.4) + i * 0.37) % 1; ctx.moveTo(xx, out.y + (y0 - out.y) * ph * 0.6); ctx.lineTo(xx, out.y + (y0 - out.y) * (ph * 0.6 + 0.4)); } ctx.stroke(); ctx.globalAlpha = 1; }
      else if (z.kind === "wall") { if (z.broke) continue; const W = halfWidth(z.s) + 6; if (!proj(z.s, -W, 0)) continue; const x0 = out.x, y0 = out.y; proj(z.s, W, Math.min(wallHeight(z.s), 160)); ctx.globalAlpha = 0.6; ctx.fillStyle = "#9fdcff"; ctx.fillRect(x0, out.y, out.x - x0, y0 - out.y); ctx.globalAlpha = 1; ctx.strokeStyle = "#e6f8ff"; ctx.lineWidth = 2; ctx.strokeRect(x0, out.y, out.x - x0, y0 - out.y);
        ctx.beginPath(); for (let i = 1; i < 6; i++) { ctx.moveTo(x0 + (out.x - x0) * i / 6, out.y); ctx.lineTo(x0 + (out.x - x0) * (i / 6 + 0.05), y0); } ctx.stroke(); }
      else if (z.kind === "rock") { if (z.p < 0 || z.p > 1.6) continue; rockPos(G, z, Q); if (!proj(Q[0], Q[1], Q[2])) continue; const r = z.r * out.k; ctx.fillStyle = z.s > 12000 ? "#2a0c06" : "#2a2a30"; ctx.strokeStyle = z.s > 12000 ? "#ff7a1a" : "#a8b0c0"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(out.x, out.y, r, 0, 6.28); ctx.fill(); ctx.stroke(); }
    }
    // freezing fog: a pale veil
    if (c.inFog) { ctx.fillStyle = "rgba(220,240,255,.22)"; ctx.fillRect(0, 0, gw, gh); }
    // the craft
    if (proj(c.s, c.x, c.y)) {
      const k = out.k, F = FORMS[c.form], col = F.col, X = out.x, Y = out.y;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(-c.bank * 0.9 + cam.roll); ctx.scale(k * 0.68, k * 0.68);
      ctx.beginPath(); for (let i = 0; i < OUTLINE.length; i++) { const [px, py] = OUTLINE[i]; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath();
      ctx.fillStyle = c.form === 1 ? "rgba(60,200,255,.35)" : c.form === 2 ? "rgba(220,244,255,.75)" : c.form === 3 ? "#2a0c06" : "#e8eef2"; ctx.fill();
      ctx.lineWidth = 0.18; ctx.strokeStyle = col; ctx.stroke();
      if (c.form === 3) { ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 0.08; ctx.beginPath(); for (let i = -5; i <= 5; i += 1.3) { ctx.moveTo(i, -0.6 - Math.abs(i) * 0.12); ctx.lineTo(i * 0.7 + 0.3, 0.2); } ctx.stroke(); }
      if (c.form === 2) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.08; ctx.beginPath(); for (let i = -5.5; i <= 5.5; i += 0.6) { ctx.moveTo(i, 0.1 + Math.abs(i) * -0.15); ctx.lineTo(i, 0.55 + Math.abs(i) * -0.15); } ctx.stroke(); }
      ctx.fillStyle = "#0b2a30"; ctx.beginPath(); ctx.ellipse(0, -0.8, 0.8, 0.45, 0, 0, 6.28); ctx.fill();
      ctx.globalCompositeOperation = "lighter"; for (const sx of [-0.7, 0.7]) { const g = ctx.createRadialGradient(sx, 0.4, 0, sx, 0.4, c.boosting ? 1.4 : 0.9); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, 0.4, c.boosting ? 1.4 : 0.9, 0, 6.28); ctx.fill(); }
      ctx.restore();
      // a trail of sparks in the form's colour
      if (Math.random() < 0.6) sparks.push({ x: X + (Math.random() - 0.5) * k * 2, y: Y + k * 0.5, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 60, life: 0.35, t: 0, col });
      if (c.y < 8) for (let i = 0; i < 2; i++) sparks.push({ x: X + (Math.random() - 0.5) * k * 8, y: Y + k * c.y * 0.9, vx: (Math.random() - 0.5) * 160, vy: -40 - Math.random() * 80, life: 0.4, t: 0, col: "#e8f6ff" });
      for (const e of evs) {
        if (e.type === "shift") spark(X, Y, FORMS[e.form].col, 40, 260);
        else if (e.type === "gate") spark(X, Y - k * 2, FORMS[G.gates[e.i].form].col, 30, 300);
        else if (e.type === "hit") { spark(X, Y, "#ffb08a", 30, 280); shake = 0.6; }
        else if (e.type === "glance") spark(X, Y, "#ffffff", 26, 320);
        else if (e.type === "phase") spark(X, Y, e.kind === "lava" ? "#ffffff" : e.kind === "wall" ? "#ff7a1a" : "#bfeaff", 50, 300);
      }
    }
    ctx.globalCompositeOperation = "lighter";
    for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.t += dt; if (p.t > p.life) { sparks.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    if (G.craft.icing > 0.02) { const g = ctx.createRadialGradient(gw / 2, gh / 2, gh * 0.3, gw / 2, gh / 2, gh * 0.8); g.addColorStop(0, "rgba(220,240,255,0)"); g.addColorStop(1, `rgba(230,246,255,${G.craft.icing * 0.6})`); ctx.fillStyle = g; ctx.fillRect(0, 0, gw, gh); }
    ctx.restore();
  }
  function resize(W, H) { w = W; h = H; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); f = H * 0.9; }
  return { prebuild, render, resize };
}
