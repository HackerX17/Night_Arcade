// Mesa Rally: every surface is painted in code here (no image files): wind-rippled sand, cracked mud, red rock strata,
// rusted paint and pitted chrome, a tattered flag, dust puffs. The heavier ones are cached, so each is painted once.
import * as THREE from "three";
import { rng, noiseField } from "../../hq/kit/hq.js";

function cv(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tx(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const cache = new Map();
const once = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// a normal map (tangent space, +y up the texture) from a height function on an n x n tile
function normalsFrom(n, H, strength) {
  const [c, g] = cv(n, n), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H((x + 1) % n, y) - H((x - 1 + n) % n, y)) * strength, dy = (H(x, (y + 1) % n) - H(x, (y - 1 + n) % n)) * strength, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tx(c, { srgb: false });
}

// ---------- sand ----------
// albedo: fine grains of several colours over a slow wash of tone (one tile = 8 m)
export const SAND_TILE = 8;
export function sand(size = 512) {
  return once("sand" + size, () => {
    const n = size, [c, g] = cv(n, n), im = g.createImageData(n, n), R = rng(17);
    const f = noiseField(256, { seed: 3, octaves: 4, base: 4 }), f2 = noiseField(256, { seed: 8, octaves: 3, base: 16 });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (((y * 256 / n) | 0) << 8) | ((x * 256 / n) | 0), m = f[k], fine = f2[k];
      let r = 214, gg = 116, b = 62;                                    // warm orange sand
      const tone = (m - 0.5) * 34 + (fine - 0.5) * 18;
      r += tone; gg += tone * 0.8; b += tone * 0.55;
      const q = R();
      if (q < 0.06) { r -= 40; gg -= 30; b -= 18; } else if (q < 0.1) { r += 22; gg += 22; b += 22; } else if (q < 0.115) { r -= 70; gg -= 55; b -= 40; }   // dark grains, quartz, grit
      const i = (y * n + x) * 4; im.data[i] = clamp(r, 0, 255); im.data[i + 1] = clamp(gg, 0, 255); im.data[i + 2] = clamp(b, 0, 255); im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.globalAlpha = 0.5; for (let i = 0; i < 160; i++) { const x = R() * n, y = R() * n, r = 0.8 + R() * 2.2; g.fillStyle = R() < 0.5 ? "#5b3a26" : "#9a6a48"; g.beginPath(); g.ellipse(x, y, r, r * (0.6 + R() * 0.4), R() * 3, 0, 6.28); g.fill(); }   // pebbles
    g.globalAlpha = 1; return tx(c, { srgb: false });   // decoded to linear in the terrain shader
  });
}
// wind ripples (asymmetric: a gentle windward slope and a steep lee) bent by a slow warp, plus grain (one tile = 6 m)
export const RIPPLE_TILE = 6;
export function sandNormal(size = 512) {
  return once("sandN" + size, () => {
    const n = size, w = noiseField(n, { seed: 21, octaves: 3, base: 3 }), gr = noiseField(n, { seed: 29, octaves: 2, base: 64 }), h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, ph = (y / n) * 18 + (w[i] - 0.5) * 3.2 + (x / n) * 2;   // 18 ripples per tile, gently wandering (wraps exactly: x term is 2 per tile)
      const f = ph - Math.floor(ph), rip = f < 0.72 ? f / 0.72 : (1 - f) / 0.28;
      h[i] = rip * 0.55 + gr[i] * 0.35;
    }
    return normalsFrom(n, (x, y) => h[y * n + x], 2.4);
  });
}
// cracked mud: a tileable Voronoi of curled plates. Returns { map (albedo factor, sRGB grey), normal }. One tile = 14 m.
export const CRACK_TILE = 14;
export function cracks(size = 1024) {
  return once("cracks" + size, () => {
    const n = size, R = rng(43), P = [], cells = 11;
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) P.push([(i + 0.15 + R() * 0.7) / cells, (j + 0.15 + R() * 0.7) / cells]);
    const warp = noiseField(n, { seed: 5, octaves: 3, base: 6 }), warp2 = noiseField(n, { seed: 6, octaves: 3, base: 6 }), grain = noiseField(n, { seed: 7, octaves: 2, base: 48 });
    const h = new Float32Array(n * n), alb = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, u = x / n + (warp[i] - 0.5) * 0.04, v = y / n + (warp2[i] - 0.5) * 0.04;
      let d1 = 9, d2 = 9;
      for (const [px, py] of P) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const dx = u - (px + ox), dy = v - (py + oy), d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = (Math.sqrt(d2) - Math.sqrt(d1)) * cells;          // 0 on a crack, about 0.5 mid-plate
      const crack = 1 - sst(0.0, 0.018 + grain[i] * 0.02, e);
      const curl = sst(0.03, 0.16, e);                              // plate edges curl up a little
      h[i] = curl * 0.35 + (1 - curl) * 0.2 - crack * 0.45 + grain[i] * 0.1;
      alb[i] = 1 - crack * 0.75 + (curl < 0.6 ? 0.04 : 0) - (grain[i] - 0.5) * 0.1;
    }
    const [c, g] = cv(n, n), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const k = clamp(alb[i], 0, 1.1) / 1.1 * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = k; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    return { map: tx(c, { srgb: false }), normal: normalsFrom(n, (x, y) => h[y * n + x], 3.2) };
  });
}
// rock: a tileable grain used three ways (triplanar) for detail and bumps
export function rockDetail(size = 256) {
  return once("rock" + size, () => {
    const n = size, f = noiseField(n, { seed: 61, octaves: 5, base: 4 }), r = noiseField(n, { seed: 62, octaves: 3, base: 8 });
    const h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) h[i] = f[i] * 0.7 + (1 - Math.abs(r[i] * 2 - 1)) * 0.3;
    const [c, g] = cv(n, n), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const k = clamp(h[i], 0, 1) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = k; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    return { map: tx(c, { srgb: false }), normal: normalsFrom(n, (x, y) => h[y * n + x], 5) };
  });
}
// the canyon's layers: bands of red, rust, cream and chocolate sandstone, read by height
export function strata() {
  return once("strata", () => {
    const n = 512, [c, g] = cv(1, n), R = rng(9), cols = [[178, 76, 44], [198, 96, 56], [160, 64, 38], [212, 118, 72], [138, 54, 34], [186, 84, 50], [220, 136, 88], [168, 70, 42], [118, 46, 30]];
    for (let y = 0; y < n;) { const h = 2 + R() * 12, col = cols[(R() * cols.length) | 0], k = 0.88 + R() * 0.2; g.fillStyle = `rgb(${col[0] * k | 0},${col[1] * k | 0},${col[2] * k | 0})`; g.fillRect(0, y, 1, h + 1); y += h; }
    const t = tx(c, { aniso: 1, srgb: false }); t.wrapS = THREE.ClampToEdgeWrapping; return t;   // decoded in the shader
  });
}

// ---------- rust, paint and chrome ----------
// paint over metal, rusting through: blotches that grow from edges and seams, runs of rust down the panels, chips of bare
// steel, and dust caked low down. Returns { map, orm (G roughness, B metalness), normal } for the loft's uv (u round the body, v along it).
export function weathered(base = [38, 150, 150], { seed = 1, rust = 0.5, metal = 0.05, gloss = 0.45, w = 1024, h = 512, chrome = false } = {}) {
  return once("w" + base + seed + rust + chrome + w, () => {
    const R = rng(seed * 13 + 1), f = noiseField(256, { seed: seed + 1, octaves: 5, base: 6 }), f2 = noiseField(256, { seed: seed + 2, octaves: 3, base: 24 }), f3 = noiseField(256, { seed: seed + 3, octaves: 4, base: 3 });
    const [c, g] = cv(w, h), im = g.createImageData(w, h), [co, go] = cv(w, h), io = go.createImageData(w, h), ht = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (((y * 256 / h) | 0) << 8) | ((x * 256 / w) | 0), u = x / w;
      const low = sst(0.3, 0.48, Math.abs(u - 0.5)) * 0.0 + sst(0.33, 0.5, Math.abs(u - 0.5));   // the underside of the ring: u near 0 or 1
      const run = Math.sin(x * 0.9 + f3[k] * 9) * 0.5 + 0.5;
      const rv = f[k] * 0.85 + f2[k] * 0.25 + low * 0.35 + run * f3[k] * 0.15;
      const isRust = rv > 1 - rust * 0.62, deep = sst(1 - rust * 0.62, 1 - rust * 0.35, rv);
      const chip = !isRust && f2[k] > 0.8 && R() < 0.5;
      let r, gg, b, rough, met;
      if (isRust) { const q = 0.7 + f2[k] * 0.5 - deep * 0.25; r = (128 + f3[k] * 40) * q; gg = (58 + f3[k] * 22) * q; b = 26 * q; rough = 0.9; met = 0.0; }
      else if (chip) { r = gg = b = 120; rough = 0.55; met = 0.9; }
      else { const fade = 0.86 + f[k] * 0.22; r = base[0] * fade; gg = base[1] * fade; b = base[2] * fade; rough = chrome ? 0.1 + f2[k] * 0.1 : gloss + f2[k] * 0.15; met = chrome ? 1 : metal; }
      const dust = low * (0.5 + f2[k] * 0.4);
      r += (196 - r) * dust * 0.6; gg += (140 - gg) * dust * 0.6; b += (100 - b) * dust * 0.6; if (dust > 0.3) rough = Math.max(rough, 0.8), met *= 0.4;
      const i = (y * w + x) * 4; im.data[i] = clamp(r, 0, 255); im.data[i + 1] = clamp(gg, 0, 255); im.data[i + 2] = clamp(b, 0, 255); im.data[i + 3] = 255;
      io.data[i] = 255; io.data[i + 1] = rough * 255; io.data[i + 2] = met * 255; io.data[i + 3] = 255;
      ht[y * w + x] = isRust ? 0.4 + f2[k] * 0.5 + deep * 0.3 : chip ? 0.1 : 0.2;
    }
    g.putImageData(im, 0, 0); go.putImageData(io, 0, 0);
    // the normal map at half size is plenty
    const n2w = w >> 1, n2h = h >> 1, [cn, gn] = cv(n2w, n2h), imn = gn.createImageData(n2w, n2h), H = (x, y) => ht[(((y + n2h) % n2h) * 2) * w + (((x + n2w) % n2w) * 2)];
    for (let y = 0; y < n2h; y++) for (let x = 0; x < n2w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1), i = (y * n2w + x) * 4;
      imn.data[i] = (-dx / l * 0.5 + 0.5) * 255; imn.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; imn.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; imn.data[i + 3] = 255; }
    gn.putImageData(imn, 0, 0);
    return { map: tx(c), orm: tx(co, { srgb: false }), normal: tx(cn, { srgb: false }) };
  });
}

// ---------- the flag: red cloth, faded, torn and holed, with a ragged fly end ----------
export function flag(col = [200, 24, 22], seed = 3) {
  return once("flag" + col + seed, () => {
    const w = 256, h = 160, [c, g] = cv(w, h), im = g.createImageData(w, h), f = noiseField(128, { seed, octaves: 4, base: 4 }), R = rng(seed);
    const holes = []; holes.push([0.42 + R() * 0.1, 0.6 + R() * 0.1, 0.035]); holes.push([0.5 + R() * 0.1, 0.28 + R() * 0.1, 0.025]); holes.push([0.3 + R() * 0.1, 0.45, 0.015]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, k = (((v * 127) | 0) << 7) | ((u * 127) | 0), n = f[k];
      const tear = 0.56 + Math.pow(Math.abs(Math.sin(v * 9.5 + n * 2.5 + 0.4)), 0.6) * 0.42 + (n - 0.5) * 0.14 + Math.sin(v * 70 + n * 9) * 0.015;   // the fly end torn into long ragged tongues
      let a = u < tear ? 1 : 0; for (const [hx, hy, hr] of holes) if (Math.hypot((u - hx) * 1.6, v - hy) < hr * (0.8 + n * 0.5)) a = 0;
      const fade = 0.75 + n * 0.35 - u * 0.15, edge = u > tear - 0.06 ? 0.7 : 1;
      const i = (y * w + x) * 4; im.data[i] = clamp(col[0] * fade * edge, 0, 255); im.data[i + 1] = clamp(col[1] * fade * edge + 6, 0, 255); im.data[i + 2] = clamp(col[2] * fade * edge + 4, 0, 255); im.data[i + 3] = a * 255;
    }
    g.putImageData(im, 0, 0); const t = tx(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}

// ---------- particles and glows ----------
export function puff() {
  return once("puff", () => {
    const n = 128, f = noiseField(n, { seed: 61, octaves: 4, base: 4 }), [c, g] = cv(n, n), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = x / n - 0.5, dy = y / n - 0.5, r = Math.hypot(dx, dy) * 2, i = (y * n + x) * 4;
      const a = Math.max(0, 1 - r) ** 1.5 * (0.4 + f[y * n + x] * 0.95); im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.min(255, a * 255); }
    g.putImageData(im, 0, 0); return tx(c, { srgb: false, repeat: false });
  });
}
export function dot() {
  return once("dot", () => {
    const [c, g] = cv(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.6)"); gr.addColorStop(0.6, "rgba(255,255,255,.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tx(c, { srgb: false, repeat: false });
  });
}
// a flame: a soft teardrop that is white-hot at the root and orange at the tip
export function flame() {
  return once("flame", () => {
    // a nitro jet: a long tapering cone, orange outside, a yellow-white core, yellow at the ragged tip
    const w = 64, h = 256, [c, g] = cv(w, h), im = g.createImageData(w, h), f = noiseField(64, { seed: 71, octaves: 3, base: 6 });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.abs((x / (w - 1) - 0.5) * 2), v = y / (h - 1), n = f[((y >> 2) << 6) | (x & 63)];
      const wid = 0.06 + 0.62 * (1 - Math.pow(v, 1.6)) * (0.9 + n * 0.2), a = sst(wid, wid * 0.55, u) * sst(1.0, 0.82 - n * 0.1, v) * sst(0.0, 0.04, v);
      const core = sst(wid * 0.45, 0.0, u) * (1 - v * 0.7), tip = sst(0.55, 0.95, v);
      let r = 255, gg = 118 + core * 110 + tip * 80, b = 18 + core * 90 + tip * 20; const i = (y * w + x) * 4;
      im.data[i] = r; im.data[i + 1] = clamp(gg, 0, 255); im.data[i + 2] = clamp(b, 0, 255); im.data[i + 3] = clamp(a * 255, 0, 255); }
    g.putImageData(im, 0, 0); const t = tx(c, { repeat: false }); return t;
  });
}
// banners and signs on the course
export function banner(lines, { w = 1024, h = 256, bg = "#f2e6d0", fg = "#8a1f12", stripe = "#c2361f" } = {}) {
  return once("ban" + lines.join("|") + w + bg, () => {
    const [c, g] = cv(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = stripe; g.fillRect(0, 0, w, h * 0.08); g.fillRect(0, h * 0.92, w, h * 0.08);
    for (let x = 0; x < w; x += h * 0.24) { g.fillStyle = (x / (h * 0.24)) % 2 ? "#111" : "#eee"; g.fillRect(x, h * 0.08, h * 0.12, h * 0.12); g.fillRect(x + h * 0.12, h * 0.2, h * 0.12, h * 0.12); }
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    const big = lines.length > 1 ? h * 0.34 : h * 0.46; g.font = `900 ${big}px "Arial Black", Arial, sans-serif`; g.fillText(lines[0], w / 2, lines.length > 1 ? h * 0.5 : h * 0.6, w * 0.92);
    if (lines[1]) { g.font = `800 ${h * 0.16}px Arial, sans-serif`; g.fillText(lines[1], w / 2, h * 0.78, w * 0.9); }
    const R = rng(lines[0].length * 7); g.globalAlpha = 0.18; for (let i = 0; i < 400; i++) { g.fillStyle = R() < 0.5 ? "#6b4a2a" : "#fff"; g.fillRect(R() * w, R() * h, 2 + R() * 5, 2 + R() * 5); } g.globalAlpha = 1;   // sun and dust
    return tx(c);
  });
}
