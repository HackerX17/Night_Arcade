// Faultline Run: every surface is painted in code here (no image files): asphalt with its lane paint, facades with
// lit and dark windows, concrete, palm bark and fronds, road signs, smoke.
import * as THREE from "three";
import { rng, noiseField } from "../../hq/kit/hq.js";

function cv(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tx(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const cache = new Map();
const once = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));

// asphalt: u runs across the road (0 = left edge, 1 = right edge, 14.6 m), v along it (one tile = 12 m)
export const ROAD_W = 14.6, ROAD_TILE = 12;
export function asphalt(size = 1024) {
  return once("asphalt" + size, () => {
    const W = size, H = size, [c, g] = cv(W, H), im = g.createImageData(W, H), R = rng(41);
    const f = noiseField(256, { seed: 9, octaves: 5, base: 8 }), f2 = noiseField(256, { seed: 23, octaves: 3, base: 3 });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = f[((y & 255) << 8) | (x & 255)], m = f2[(((y >> 2) & 255) << 8) | ((x >> 2) & 255)];
      const u = x / W, lane = Math.abs(((u * ROAD_W) % 3.65) - 1.82) / 1.82;           // tyre tracks: a little darker and smoother
      let v = 0.13 + n * 0.07 + (m - 0.5) * 0.05 - (lane > 0.25 && lane < 0.6 ? 0.012 : 0);
      if (R() < 0.04) v += (R() - 0.3) * 0.12;                                             // stone in the mix
      const i = (y * W + x) * 4, k = Math.max(0, Math.min(1, v)) * 255; im.data[i] = k * 0.98; im.data[i + 1] = k; im.data[i + 2] = k * 1.04; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const px = (m) => (m / ROAD_W) * W, py = (m) => (m / ROAD_TILE) * H;
    const paint = (x0, y0, w, h, col, a = 0.92) => {   // worn paint: dense in the middle, breaking up at the edges
      g.fillStyle = col; for (let i = 0; i < w * h / 6; i++) { const x = x0 + R() * w, y = y0 + R() * h; g.globalAlpha = a * (0.55 + R() * 0.45); g.fillRect(x, y, 2 + R() * 2, 2 + R() * 2); }
      g.globalAlpha = a * 0.8; g.fillRect(x0 + 1, y0, w - 2, h); g.globalAlpha = 1; };
    paint(px(0.25), 0, px(0.15), H, "#e8d27a");                       // solid edge lines
    paint(px(ROAD_W - 0.4), 0, px(0.15), H, "#ecebe4");
    for (const m of [3.85, 10.75]) paint(px(m), py(1), px(0.13), py(3), "#ecebe4");   // dashed lane lines
    paint(px(7.25), 0, px(0.12), H, "#e8d27a"); paint(px(7.5 - 0.12), 0, px(0.12), H, "#e8d27a");   // double centre line
    // seams and old patches
    g.globalAlpha = 0.35; g.strokeStyle = "#111"; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); let x = R() * W, y = R() * H; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (R() - 0.5) * 60; y += 20 + R() * 40; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 0.18; g.fillStyle = "#000"; for (let i = 0; i < 3; i++) g.fillRect(R() * W, R() * H, 60 + R() * 140, 40 + R() * 90);
    g.globalAlpha = 1;
    return tx(c);
  });
}
// a big soft field for puddles and wet patches, sampled in world space
export function puddles() {
  return once("puddles", () => {
    const n = 256, f = noiseField(n, { seed: 77, octaves: 4, base: 4 }), [c, g] = cv(n, n), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(1, (f[i] - 0.42) * 4)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v * 255; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return tx(c, { srgb: false });
  });
}
// a tileable height bump for the asphalt grain, as a normal map
export function grainNormal(n = 256, { seed = 5, base = 32, strength = 2.2 } = {}) {
  return once("gn" + seed + base, () => {
    const f = noiseField(n, { seed, octaves: 3, base }), [c, g] = cv(n, n), im = g.createImageData(n, n), H = (x, y) => f[((y + n) % n) * n + ((x + n) % n)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return tx(c, { srgb: false });
  });
}
// facades: one albedo and one matching glow map on the same grid (8 bays by 16 floors); style 0 is glass and steel,
// style 1 plaster with deep windows, style 2 brick warehouses
export function facade(style = 0) {
  return once("fac" + style, () => {
    const W = 512, H = 1024, cols = 8, rows = 16, cw = W / cols, rh = H / rows, R = rng(101 + style * 17);
    const [c, g] = cv(W, H), [e, ge] = cv(W, H); ge.fillStyle = "#000"; ge.fillRect(0, 0, W, H);
    const base = [["#59606b", "#3b4250"], ["#8a8276", "#6f675c"], ["#6b4436", "#52342a"]][style];
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, base[0]); gr.addColorStop(1, base[1]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const f = noiseField(128, { seed: 3 + style, octaves: 4, base: 4 });
    const im = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = f[((y >> 3) & 127) * 128 + ((x >> 2) & 127)], i = (y * W + x) * 4, k = 0.82 + n * 0.32; im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k; }
    g.putImageData(im, 0, 0);
    for (let y = 0; y < rows; y++) {
      const dark = R() < 0.22;
      for (let x = 0; x < cols; x++) {
        const gx = x * cw, gy = y * rh, ww = style === 0 ? cw * 0.86 : cw * 0.5, wh = style === 0 ? rh * 0.72 : rh * 0.55, ox = (cw - ww) / 2, oy = style === 0 ? rh * 0.12 : rh * 0.22;
        // glass: dark with a faint sky reflection toward the top
        const gg = g.createLinearGradient(0, gy + oy, 0, gy + oy + wh); gg.addColorStop(0, style === 0 ? "#3a4c66" : "#2b3342"); gg.addColorStop(1, "#0d1118");
        g.fillStyle = gg; g.fillRect(gx + ox, gy + oy, ww, wh);
        if (style !== 0) { g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(gx + ox - 2, gy + oy + wh, ww + 4, 3); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(gx + ox, gy + oy, ww, 3); }
        else { g.fillStyle = "rgba(170,180,195,.35)"; g.fillRect(gx + ox + ww * 0.5 - 1, gy + oy, 2, wh); }
        if (!dark && R() < (style === 2 ? 0.25 : 0.5)) {
          const warm = R() < 0.72, col = warm ? ["#ffcf8f", "#ffbe73", "#ffe2b8"][(R() * 3) | 0] : ["#bfe1ff", "#d6dcff"][(R() * 2) | 0];
          ge.globalAlpha = 0.18 + R() * R() * 0.82; ge.fillStyle = col; ge.fillRect(gx + ox, gy + oy, ww, wh);
          if (R() < 0.5) { ge.globalAlpha *= 0.55; ge.fillStyle = "#000"; ge.fillRect(gx + ox + (R() < 0.5 ? 0 : ww * 0.5), gy + oy, ww * 0.5, wh); }   // curtains
          g.fillStyle = col; g.globalAlpha = 0.5; g.fillRect(gx + ox, gy + oy, ww, wh); g.globalAlpha = 1;
        }
      }
      if (style === 0) { g.fillStyle = "rgba(20,24,30,.7)"; g.fillRect(0, y * rh + rh * 0.86, W, rh * 0.1); }
    }
    ge.globalAlpha = 1;
    return { map: tx(c), glow: tx(e) };
  });
}
export function concrete(seed = 12, tint = [118, 116, 110]) {
  return once("conc" + seed, () => {
    const n = 256, f = noiseField(n, { seed, octaves: 5, base: 6 }), [c, g] = cv(n, n), im = g.createImageData(n, n), R = rng(seed);
    for (let i = 0; i < n * n; i++) { const v = 0.7 + f[i] * 0.45 + (R() - 0.5) * 0.06; im.data[i * 4] = tint[0] * v; im.data[i * 4 + 1] = tint[1] * v; im.data[i * 4 + 2] = tint[2] * v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1.5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(n, i * 64); g.stroke(); g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, n); g.stroke(); }
    return tx(c);
  });
}
export function bark() {
  return once("bark", () => {
    const [c, g] = cv(64, 256), R = rng(8); g.fillStyle = "#6b5a45"; g.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 9 + R() * 5) { g.fillStyle = `rgba(30,22,14,${0.35 + R() * 0.3})`; g.fillRect(0, y, 64, 3 + R() * 2); g.fillStyle = "rgba(160,140,110,.2)"; g.fillRect(0, y + 4, 64, 2); }
    return tx(c);
  });
}
// one palm frond: a stem with leaflets, on transparent ground (alpha-tested)
export function frond() {
  return once("frond", () => {
    const W = 128, H = 512, [c, g] = cv(W, H), R = rng(19);
    g.clearRect(0, 0, W, H); g.strokeStyle = "#3e4a22"; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 4); g.stroke();
    for (let y = H - 20; y > 10; y -= 7) {
      const t = 1 - y / H, len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) * (0.85 + R() * 0.15);
      for (const sd of [-1, 1]) {
        const col = `rgb(${40 + R() * 25 | 0},${70 + R() * 30 | 0},${28 + R() * 14 | 0})`; g.strokeStyle = col; g.lineWidth = 3.2;
        g.beginPath(); g.moveTo(W / 2, y); g.quadraticCurveTo(W / 2 + sd * len * 0.6, y - 6, W / 2 + sd * len, y + 14 + R() * 8); g.stroke();
      }
    }
    const t = tx(c, { repeat: false }); return t;
  });
}
// a road sign panel: green with a white border, any lines of text, optional arrow
export function sign(lines, { w = 1024, h = 384, bg = "#0f6b3c", fg = "#f2f5f2", arrow = null } = {}) {
  return once("sign" + lines.join("|") + w + h + bg + arrow, () => {
    const [c, g] = cv(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 10; const r = 26; g.beginPath(); g.roundRect ? g.roundRect(14, 14, w - 28, h - 28, r) : g.rect(14, 14, w - 28, h - 28); g.stroke();
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    const big = Math.min(150, (h - 80) / lines.length * 0.82);
    const room = w - 80 - (arrow ? 160 : 0);
    lines.forEach((l, i) => { let fs = i === 0 ? big : big * 0.72; g.font = `700 ${fs}px "Helvetica Neue", Helvetica, Arial, sans-serif`; const mw = g.measureText(l).width; if (mw > room) { fs *= room / mw; g.font = `700 ${fs}px "Helvetica Neue", Helvetica, Arial, sans-serif`; }
      g.fillText(l, arrow ? w / 2 - 70 : w / 2, h / 2 + (i - (lines.length - 1) / 2) * big * 1.05); });
    if (arrow) { g.save(); g.translate(w - 130, h / 2); if (arrow === "right") g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -95); g.lineTo(60, -20); g.lineTo(22, -20); g.lineTo(22, 90); g.lineTo(-22, 90); g.lineTo(-22, -20); g.lineTo(-60, -20); g.closePath(); g.fill(); g.restore(); }
    // a little road grime
    const im = g.getImageData(0, 0, w, h), R = rng(5); for (let i = 0; i < im.data.length; i += 4) { const k = 0.9 + R() * 0.1; im.data[i] *= k; im.data[i + 1] *= k; im.data[i + 2] *= k; } g.putImageData(im, 0, 0);
    const t = tx(c, { repeat: false }); return t;
  });
}
// neon or lit letters on a black board (shop and hotel signs)
export function litText(text, { w = 1024, h = 256, color = "#ff4fa0", font = '800 150px "Helvetica Neue", Arial, sans-serif' } = {}) {
  return once("lit" + text + color, () => {
    const [c, g] = cv(w, h); g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 6); g.shadowBlur = 0; g.fillStyle = "#fff"; g.globalAlpha = 0.65; g.fillText(text, w / 2, h / 2 + 6);
    return tx(c, { repeat: false });
  });
}
// a soft lumpy puff for dust, smoke and spray
export function puff() {
  return once("puff", () => {
    const n = 128, f = noiseField(n, { seed: 61, octaves: 4, base: 4 }), [c, g] = cv(n, n), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = x / n - 0.5, dy = y / n - 0.5, r = Math.hypot(dx, dy) * 2, i = (y * n + x) * 4;
      const a = Math.max(0, 1 - r) ** 1.6 * (0.45 + f[y * n + x] * 0.9); im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.min(255, a * 255); }
    g.putImageData(im, 0, 0); return tx(c, { srgb: false, repeat: false });
  });
}
export function dot() {
  return once("dot", () => {
    const [c, g] = cv(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.6)"); gr.addColorStop(0.6, "rgba(255,255,255,.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tx(c, { srgb: false, repeat: false });
  });
}
// a long soft streak (reflections of lamps in the wet road, light pools)
export function streak() {
  return once("streak", () => {
    const [c, g] = cv(64, 256), im = g.createImageData(64, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const u = (x / 63 - 0.5) * 2, v = (y / 255 - 0.5) * 2, a = Math.exp(-u * u * 5) * Math.exp(-v * v * 2.2) * (0.85 + 0.15 * Math.sin(y * 0.9 + x * 0.2)), i = (y * 64 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; }
    g.putImageData(im, 0, 0); return tx(c, { srgb: false, repeat: false });
  });
}
// crack lines for the road (alpha only, dark): a branching jagged network
export function cracks(seed = 3) {
  return once("cr" + seed, () => {
    const n = 512, [c, g] = cv(n, n), R = rng(seed); g.clearRect(0, 0, n, n); g.strokeStyle = "rgba(0,0,0,1)"; g.lineCap = "round";
    const branch = (x, y, a, len, w) => { if (w < 0.6 || len < 6) return; g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 6; i++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * len / 6; y += Math.sin(a) * len / 6; g.lineTo(x, y); if (R() < 0.3) branch(x, y, a + (R() < 0.5 ? 1 : -1) * (0.6 + R()), len * 0.5, w * 0.6); } g.stroke(); };
    for (let i = 0; i < 4; i++) branch(R() * n * 0.2, n * 0.2 + R() * n * 0.6, (R() - 0.5) * 0.6, n * 1.1, 4 + R() * 3);
    return tx(c, { srgb: false, repeat: false });
  });
}
