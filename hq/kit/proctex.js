// HQ Engine: surface textures made in code. Each set (colour, roughness, normal) comes from one tiling height field,
// so the three maps always line up. Used by na3d.tex()/pbr() in place of image files.
// sets: asphalt_02, brick_4, concrete_panels, concrete_tiles, metal_plate, rock_face, rusted_shutter
const SIZE = 512;

// ---- tiling value noise ----
function hashf(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y, p, s) {   // x, y in lattice units, p = period in lattice cells
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hashf(x0, y0, s), b = hashf(x1, y0, s), c = hashf(x0, y1, s), d = hashf(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, base, oct, s, ridged) {   // x, y in 0..1
  let f = 0, amp = 0.5, tot = 0, per = base;
  for (let o = 0; o < oct; o++) { let n = vnoise(x * per, y * per, per, s + o * 17); if (ridged) n = 1 - Math.abs(n * 2 - 1); f += n * amp; tot += amp; amp *= 0.5; per *= 2; }
  return f / tot;
}
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// each recipe fills height h (0..1), albedo rgb (0..1, sRGB) and roughness for one texel
const RECIPES = {
  asphalt_02(u, v, o) {
    const fine = fbm(u, v, 64, 3, 1), grit = hashf(Math.floor(u * 512), Math.floor(v * 512), 9), stain = fbm(u, v, 4, 3, 2);
    const stone = grit > 0.93 ? 0.35 : 0;
    o.h = fine * 0.6 + stone; const g = 0.2 + fine * 0.12 + stone * 0.25 - stain * 0.06;
    o.r = g; o.g = g * 0.98; o.b = g * 0.96; o.rough = clamp(0.92 - stone * 0.3 + stain * 0.05);
  },
  brick_4(u, v, o) {
    const rows = 8, cols = 4, ry = v * rows, row = Math.floor(ry), off = row % 2 ? 0.5 : 0, rx = u * cols + off, col = Math.floor(rx);
    const fx = rx - col, fy = ry - row, m = 0.045, edge = Math.min(fx, 1 - fx) * (1 / cols) * rows, ey = Math.min(fy, 1 - fy);
    const d = Math.min(edge * 4, ey);
    const mortar = 1 - sstep(m * 0.6, m * 1.6, d), id = hashf(((col % cols) + cols) % cols, row, 3), face = fbm(u, v, 32, 3, 4);
    o.h = (1 - mortar) * (0.75 + face * 0.25) + mortar * fbm(u, v, 64, 2, 5) * 0.2;
    const br = 0.42 + id * 0.18 + face * 0.1;
    o.r = mix(br, 0.6, mortar); o.g = mix(br * 0.7, 0.57, mortar); o.b = mix(br * 0.5, 0.52, mortar);
    o.rough = mix(0.82 + face * 0.1, 0.95, mortar);
  },
  concrete_panels(u, v, o) {
    const n = 2, fx = (u * n) % 1, fy = (v * n) % 1, d = Math.min(fx, 1 - fx, fy, 1 - fy);
    const seam = 1 - sstep(0.004, 0.012, d), pore = hashf(Math.floor(u * 512), Math.floor(v * 512), 6) > 0.975 ? 1 : 0;
    const stain = fbm(u, v, 3, 4, 7), fine = fbm(u, v, 48, 3, 8);
    const bolt = [0.12, 0.88].some((a) => [0.12, 0.88].some((b) => Math.hypot(fx - a, fy - b) < 0.018)) ? 1 : 0;
    o.h = 0.7 + fine * 0.2 - seam * 0.6 - pore * 0.3 - bolt * 0.25;
    const g = 0.5 + fine * 0.08 - stain * 0.14 - seam * 0.2 - pore * 0.15;
    o.r = g; o.g = g; o.b = g * 1.02; o.rough = clamp(0.8 + stain * 0.15 - fine * 0.05);
  },
  concrete_tiles(u, v, o) {
    const n = 4, fx = (u * n) % 1, fy = (v * n) % 1, d = Math.min(fx, 1 - fx, fy, 1 - fy), id = hashf(Math.floor(u * n), Math.floor(v * n), 11);
    const grout = 1 - sstep(0.01, 0.03, d), fine = fbm(u, v, 64, 3, 12), stain = fbm(u, v, 4, 3, 13);
    o.h = (1 - grout) * (0.8 + fine * 0.15) + grout * 0.15;
    const g = 0.46 + id * 0.08 + fine * 0.07 - stain * 0.1 - grout * 0.12;
    o.r = g; o.g = g * 0.99; o.b = g * 0.97; o.rough = clamp(0.78 + fine * 0.12 + grout * 0.1);
  },
  metal_plate(u, v, o) {
    const n = 2, fx = (u * n) % 1, fy = (v * n) % 1, d = Math.min(fx, 1 - fx, fy, 1 - fy);
    const seam = 1 - sstep(0.004, 0.01, d), brush = fbm(u * 0.05, v, 128, 2, 14), wear = fbm(u, v, 6, 4, 15);
    let rivet = 0; for (const a of [0.06, 0.5, 0.94]) for (const b of [0.06, 0.94]) { const r = Math.hypot(fx - a, fy - b), r2 = Math.hypot(fx - b, fy - a); rivet = Math.max(rivet, 1 - sstep(0.01, 0.022, Math.min(r, r2))); }
    o.h = 0.55 + brush * 0.08 - seam * 0.5 + rivet * 0.4;
    const g = 0.5 + brush * 0.12 + wear * 0.1 - seam * 0.25;
    o.r = g * 0.97; o.g = g; o.b = g * 1.04; o.rough = clamp(0.35 + wear * 0.35 - rivet * 0.1 + seam * 0.3);
  },
  rock_face(u, v, o) {
    const r = fbm(u, v, 4, 6, 16, true), crack = fbm(u, v, 8, 4, 17, true), tint = fbm(u, v, 3, 3, 18), grain = fbm(u, v, 96, 2, 22);
    o.h = r * 0.7 + crack * 0.2 + grain * 0.1;
    const g = 0.22 + r * 0.36 + grain * 0.08 - (1 - crack) * 0.06;
    o.r = g * (0.95 + tint * 0.12); o.g = g * 0.92; o.b = g * (0.88 + tint * 0.05); o.rough = clamp(0.85 + (1 - r) * 0.12);
  },
  rusted_shutter(u, v, o) {
    const slat = (v * 24) % 1, wave = Math.sin(slat * Math.PI * 2) * 0.5 + 0.5, groove = 1 - sstep(0.02, 0.08, Math.min(slat, 1 - slat));
    const rust = sstep(0.45, 0.7, fbm(u, v, 5, 5, 19)), drip = fbm(u * 0.15, v, 32, 3, 20), paint = fbm(u, v, 24, 3, 21);
    o.h = wave * 0.5 + 0.3 - groove * 0.3 + rust * drip * 0.1;
    const pr = 0.34 + paint * 0.08, rr = 0.42 + drip * 0.15;
    const sh = 0.75 + wave * 0.35 - groove * 0.3;
    o.r = mix(pr, rr, rust) * sh; o.g = mix(pr * 1.02, rr * 0.48, rust) * sh; o.b = mix(pr * 1.06, rr * 0.25, rust) * sh;
    o.rough = clamp(mix(0.55, 0.95, rust) + groove * 0.05);
  },
};
export const SETS = Object.keys(RECIPES);
// average colour and roughness each set is tuned to, so the games' material tints keep their look
const TARGET = { asphalt_02: [0.35, 0.35, 0.33, 0.77], brick_4: [0.59, 0.43, 0.31, 0.78], concrete_panels: [0.59, 0.51, 0.43, 0.95], concrete_tiles: [0.42, 0.35, 0.28, 0.81],
  metal_plate: [0.24, 0.2, 0.11, 0.59], rock_face: [0.38, 0.27, 0.19, 0.84], rusted_shutter: [0.2, 0.18, 0.18, 0.84] };

// build one set: { diff, rough, nor } as RGBA byte arrays of SIZE x SIZE
const sets = new Map();
export function build(name, size = SIZE) {
  const k = name + '@' + size; if (sets.has(k)) return sets.get(k);
  const R = RECIPES[name] || RECIPES.concrete_panels, n = size * size, H = new Float32Array(n);
  const diff = new Uint8Array(n * 4), rough = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), o = {};
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; R((x + 0.5) / size, (y + 0.5) / size, o); H[i] = o.h;
    diff[i * 4] = clamp(o.r) * 255; diff[i * 4 + 1] = clamp(o.g) * 255; diff[i * 4 + 2] = clamp(o.b) * 255; diff[i * 4 + 3] = 255;
    const rg = clamp(o.rough) * 255; rough[i * 4] = rg; rough[i * 4 + 1] = rg; rough[i * 4 + 2] = rg; rough[i * 4 + 3] = 255;
  }
  const T = TARGET[name];
  if (T) {   // scale each channel to the target average
    const sum = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { sum[0] += diff[i * 4]; sum[1] += diff[i * 4 + 1]; sum[2] += diff[i * 4 + 2]; sum[3] += rough[i * 4]; }
    const k = sum.map((v, c) => (T[c] * 255 * n) / Math.max(1, v)), kl = (k[0] * 0.3 + k[1] * 0.59 + k[2] * 0.11);
    for (let c = 0; c < 3; c++) k[c] = clamp(k[c], kl * 0.8, kl * 1.25);   // keep the hue shift gentle
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) diff[i * 4 + c] = Math.min(255, diff[i * 4 + c] * k[c]); const rg = Math.min(255, rough[i * 4] * k[3]); rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = rg; }
  }
  const s = size / 128;   // normal strength in texels
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, l = H[y * size + (x + size - 1) % size], r = H[y * size + (x + 1) % size], u = H[((y + size - 1) % size) * size + x], d = H[((y + 1) % size) * size + x];
    let nx = (l - r) * s, ny = (u - d) * s, nz = 1; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    nor[i * 4] = (nx * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  const out = { diff, rough, nor, size }; sets.set(k, out); return out;
}
