// The Shiftwing: a ray-winged jet built in code (no model files), with four skins it shifts between.
// Chrome: white gloss with a teal swoosh and a glass canopy. Tide: see-through water. Frost: frosted ice with icicles.
// Ember: black basalt split by glowing lava cracks. A shift dissolves the old skin into the new one along a noise front.
import * as THREE from "three";

// ---------- the sculpted model (a GLB made in Blender from the same planform; see tools/shiftwing-model.py) ----------
// Loaded once; when it can't load, the craft falls back to the shape built in code below.
export async function loadModel(base = new URL("../models/", import.meta.url).href) {
  try {
    const { GLTFLoader } = await import("../../hq/kit/addons/loaders/GLTFLoader.js");
    const [gltf, ao] = await Promise.all([new GLTFLoader().loadAsync(base + "shiftwing.glb"), new THREE.TextureLoader().loadAsync(base + "shiftwing-ao.jpg").catch(() => null)]);
    return { scene: gltf.scene, ao };
  } catch (e) { console.warn("Shiftwing model not loaded, using the built-in shape", e); return null; }
}
export async function parseModel(buf, aoImage) {   // for tools: an ArrayBuffer of the GLB
  const { GLTFLoader } = await import("../../hq/kit/addons/loaders/GLTFLoader.js");
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, "", res, rej));
  let ao = null; if (aoImage) { ao = new THREE.DataTexture(aoImage.data, aoImage.width, aoImage.height); ao.needsUpdate = true; }
  return { scene: gltf.scene, ao };
}

export const NOISE3 = `float swH3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float swN3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(swH3(i), swH3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(swH3(i + vec3(0.0, 1.0, 0.0)), swH3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(swH3(i + vec3(0.0, 0.0, 1.0)), swH3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(swH3(i + vec3(0.0, 1.0, 1.0)), swH3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- the planform: leading and trailing edges across the span, thickness, upturned tips ----------
export const SPAN = 6.4;   // half span, metres
// a manta: sharp nose, convex leading edge sweeping back to tall horn tips, a deep scooped trailing edge, a thick middle
const zLE = (a) => -5.3 + 8.1 * Math.pow(a, 1.45);
const zTE = (a) => 3.05 - 6.6 * a * Math.pow(1 - a, 1.45) + 0.05 * a;
const thick = (a) => 1.55 * Math.pow(1 - a, 2.6) + 0.045;
const tipUp = (a) => 2.9 * Math.pow(sm(0.6, 1, a), 1.5);
const foil = (v) => 1.4 * (0.2969 * Math.sqrt(v) - 0.126 * v - 0.3516 * v * v + 0.2843 * v * v * v - 0.1036 * v * v * v * v);   // a NACA-style section, 0 at both ends
// surface point for span u in [-1, 1] and w in [0, 1] (top from trailing edge to leading edge, then the bottom back again)
function surf(u, w, out) {
  const a = Math.abs(u), top = w < 0.5, vl = top ? 1 - w * 2 : w * 2 - 1, v = 0.5 - 0.5 * Math.cos(Math.PI * vl);   // cosine spacing: more rows at the nose
  const z0 = zLE(a), z1 = zTE(a), f = foil(Math.max(0, Math.min(1, v))) / 0.14, T = thick(a);
  const hump = Math.exp(-((u / 0.2) ** 2)) * Math.exp(-(((v - 0.42) / 0.36) ** 2)) * 0.55;   // the spine
  out.x = u * SPAN; out.z = z0 + (z1 - z0) * v;
  out.y = tipUp(a) + (top ? (T * 0.62 + hump) * f : -T * 0.36 * f) + 0.1 * a;
  return out;
}
export function bodyGeometry(NU = 64, NW = 56) {
  const pos = [], uv = [], idx = [], p = new THREE.Vector3();
  for (let i = 0; i <= NU; i++) { const u = -1 + 2 * i / NU, us = Math.sign(u) * Math.pow(Math.abs(u), 0.85);
    for (let j = 0; j <= NW; j++) { const w = j / NW; surf(us * 0.995, w, p); pos.push(p.x, p.y, p.z); uv.push((us + 1) / 2, w); } }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NW; j++) { const a = i * (NW + 1) + j, b = a + NW + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// the fuselage: a rounded, boxy body from the nose to a broad back that holds the two engines.
// Its uv is the wing's own planform projection, so the livery's stripes run over it from above.
const FUSE = { z0: -5.3, z1: 3.2, n: 2.6, yc: 0.1 };
function fuseSec(t) {   // half width, height above and depth below the centre line, at t along the body
  const w = 2.4 * Math.pow(Math.sin(Math.min(1, t * 1.35) * Math.PI / 2), 0.85) + 0.01;
  const ht = 0.12 + 0.92 * sm(0, 0.75, t), hb = 0.1 + 0.68 * sm(0, 0.65, t);
  return [w, ht, hb];
}
function planUV(x, y, z, up, out) {
  const a = Math.min(1, Math.abs(x) / SPAN), z0 = zLE(a), z1 = zTE(a), v = Math.min(1, Math.max(0, (z - z0) / Math.max(0.1, z1 - z0)));
  out[0] = 0.5 + x / (2 * SPAN); out[1] = up ? (1 - v) / 2 : (1 + v) / 2; return out;
}
function withFuselage(body) {
  const NT = 44, NA = 48, pos = [], uv = [], idx = [], q = [0, 0];
  const ring = (t, th) => { const [w, ht, hb] = fuseSec(t), c = Math.cos(th), sn = Math.sin(th), e = 2 / FUSE.n;
    return [w * Math.sign(c) * Math.pow(Math.abs(c), e), FUSE.yc + (sn > 0 ? ht : hb) * Math.sign(sn) * Math.pow(Math.abs(sn), e), FUSE.z0 + (FUSE.z1 - FUSE.z0) * t]; };
  for (let i = 0; i <= NT; i++) { const t = Math.pow(i / NT, 0.8);
    for (let j = 0; j <= NA; j++) { const th = j / NA * Math.PI * 2, p = ring(t, th); pos.push(...p); planUV(p[0], p[1], p[2], Math.sin(th) > -0.2, q); uv.push(q[0], q[1]); } }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // the flat back, where the engines sit
  const c0 = pos.length / 3; pos.push(0, FUSE.yc, FUSE.z1); planUV(0, 0, FUSE.z1, true, q); uv.push(q[0], q[1]);
  for (let j = 0; j <= NA; j++) { const p = ring(1, j / NA * Math.PI * 2); pos.push(...p); planUV(p[0], p[1], p[2], true, q); uv.push(q[0], q[1]); }
  for (let j = 0; j < NA; j++) idx.push(c0, c0 + 1 + j, c0 + 2 + j);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return mergeGeos([body, g], true);
}

// ---------- textures, painted in code ----------
function dataTex(w, h, fn, { srgb = true, rep = true } = {}) {
  const d = new Uint8Array(w * h * 4), c = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { c[3] = 255; fn(x / w, y / h, c); const k = (y * w + x) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3]; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Chrome's livery: white with a teal swoosh that sweeps from the spine round the canopy and out along each wing, fine panel lines
function liveryTexPlan() {
  return dataTex(512, 512, (u, w, c) => {
    const x = (u - 0.5) * 2 * SPAN, z = -(w - 0.5) * 12, a = Math.min(1, Math.abs(x) / SPAN), z0 = zLE(a), z1 = zTE(a), v = (z - z0) / Math.max(0.1, z1 - z0);
    let r = 238, g = 242, b = 245;
    const curve = 0.075 + 0.24 * Math.pow(Math.max(0, v), 1.4), d = Math.abs(a - curve) - (0.014 + 0.012 * v);
    if (d < 0 && v > 0.12 && v < 1.05) { const k = Math.min(1, -d * 120); r += (34 - r) * k; g += (196 - g) * k; b += (182 - b) * k; }
    const pl = Math.abs(((a * 7) % 1) - 0.5); if (pl > 0.496 && v > 0.2 && v < 1) { r *= 0.9; g *= 0.9; b *= 0.92; }
    c[0] = r; c[1] = g; c[2] = b;
  });
}
function liveryTex() {
  return dataTex(512, 512, (u, w, c) => {
    const a = Math.abs(u - 0.5) * 2, top = w < 0.5, v = top ? 1 - w * 2 : w * 2 - 1;
    let r = 238, g = 242, b = 245;
    if (top) {
      const curve = 0.075 + 0.24 * Math.pow(v, 1.4), d = Math.abs(a - curve) - (0.014 + 0.012 * v);
      if (d < 0 && v > 0.12) { const k = Math.min(1, -d * 120); r += (34 - r) * k; g += (196 - g) * k; b += (182 - b) * k; }
      const pl = Math.abs(((a * 7) % 1) - 0.5); if (pl > 0.496 && v > 0.2) { r *= 0.9; g *= 0.9; b *= 0.92; }
    } else { r = 200; g = 206; b = 212; if (Math.abs(((v * 5) % 1) - 0.5) > 0.493) { r *= 0.85; g *= 0.85; b *= 0.85; } }
    c[0] = r; c[1] = g; c[2] = b;
  });
}
// Ember: tileable cells (F2 - F1 Voronoi) for basalt plates split by glowing cracks; emissive in one map, rock in another
function voronoiField(n, cells, seed) {
  let s = seed; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pts = []; for (let i = 0; i < cells * cells; i++) pts.push([(i % cells + R()) / cells, (Math.floor(i / cells) + R()) / cells]);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = x / n, py = y / n; let f1 = 9, f2 = 9;
    for (const [qx, qy] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const dx = px - qx - ox, dy = py - qy - oy, d = Math.sqrt(dx * dx + dy * dy); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    out[y * n + x] = (f2 - f1) * cells;
  }
  return out;
}
function frostVeins(n = 256) {
  const A = voronoiField(n, 7, 13), B = voronoiField(n, 19, 57);
  return dataTex(n, n, (x, y, c) => { const i = Math.floor(y * n) * n + Math.floor(x * n), k = Math.max(Math.max(0, 1 - A[i] / 0.06), 0.6 * Math.max(0, 1 - B[i] / 0.045));
    c[0] = 255 * Math.min(1, k * 0.85); c[1] = 255 * Math.min(1, k * 0.95); c[2] = 255 * Math.min(1, k); });
}
function lavaTex(n = 256) {
  const A = voronoiField(n, 9, 31), B = voronoiField(n, 23, 77);
  const em = dataTex(n, n, (x, y, c) => { const i = Math.floor(y * n) * n + Math.floor(x * n), k = Math.max(Math.max(0, 1 - A[i] / 0.12), 0.6 * Math.max(0, 1 - B[i] / 0.08));
    const hot = k * k, base = 0.28 + 0.3 * Math.min(1, B[i] / 0.4); c[0] = 255 * Math.min(1, base * 0.9 + hot * 1.2); c[1] = 255 * Math.min(1, base * 0.2 + hot * 0.7); c[2] = 255 * Math.min(1, base * 0.02 + hot * 0.22); });
  const col = dataTex(n, n, (x, y, c) => { const i = Math.floor(y * n) * n + Math.floor(x * n), k = Math.min(1, A[i] / 0.35), v = 22 + 30 * k + 14 * Math.min(1, B[i] / 0.3);
    c[0] = v * 1.15; c[1] = v * 0.8; c[2] = v * 0.62; });
  return { em, col };
}
export function bumpNormal(n, freq, seed, strength) {
  // a tileable value-noise height field turned into a normal map
  let s = seed; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const G = freq, lat = []; for (let i = 0; i < G * G; i++) lat.push(R());
  const hgt = (x, y) => { const gx = x * G, gy = y * G, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const L = (a, b) => lat[((b % G + G) % G) * G + ((a % G + G) % G)]; return (L(i, j) * (1 - ux) + L(i + 1, j) * ux) * (1 - uy) + (L(i, j + 1) * (1 - ux) + L(i + 1, j + 1) * ux) * uy; };
  const H = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = hgt(x / n, y / n) * 0.6 + hgt(x / n * 2 + 0.3, y / n * 2) * 0.3 + hgt(x / n * 4, y / n * 4 + 0.7) * 0.1;
  return dataTex(n, n, (x, y, c) => { const i = Math.floor(x * n), j = Math.floor(y * n), at = (a, b) => H[((b + n) % n) * n + ((a + n) % n)];
    const dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1);
    c[0] = (-dx / l * 0.5 + 0.5) * 255; c[1] = (-dy / l * 0.5 + 0.5) * 255; c[2] = (1 / l * 0.5 + 0.5) * 255; }, { srgb: false });
}

// ---------- the dissolve between skins, and Ember's flicker ----------
const shared = { time: { value: 0 } };
function dissolvable(mat, key, { lava = false } = {}) {
  const U = { uDis: { value: 1 }, uDir: { value: 1 }, uEdge: { value: new THREE.Color(1, 1, 1) } };
  mat.userData.dis = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uTime: shared.time });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vLP; uniform float uDis, uDir, uTime; uniform vec3 uEdge;\n" + NOISE3)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        float dn = swN3(vLP * 0.9) * 0.7 + swN3(vLP * 2.7) * 0.3, dth = uDis * 1.08 - 0.04;
        if (uDir > 0.5 ? dn > dth : dn < dth) discard;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        ${lava ? "totalEmissiveRadiance *= 0.7 + 0.45 * sin(uTime * 2.6 + swN3(vLP * 1.7 + uTime * 0.25) * 9.0);" : ""}
        totalEmissiveRadiance += uEdge * smoothstep(0.07, 0.0, abs(dn - dth)) * step(0.001, uDis) * step(uDis, 0.999) * 6.0;`);
  };
  mat.customProgramCacheKey = () => "swdis-" + key;
  return mat;
}

// ---------- the craft ----------
export function makeCraft({ hq = true, glass = hq, model = null } = {}) {   // glass: see-through skins (needs WebGL 2's transmission)
  const group = new THREE.Group(), hull = new THREE.Group(); group.add(hull);
  let mHull = null; if (model) model.scene.traverse((o) => { if (o.isMesh && o.name.startsWith("Hull")) mHull = o; });
  const geo = mHull ? mHull.geometry : withFuselage(bodyGeometry(hq ? 72 : 48, hq ? 60 : 40));
  if (mHull && geo.attributes.uv1 && model.ao) { model.ao.channel = 1; model.ao.colorSpace = THREE.NoColorSpace; model.ao.flipY = false; }
  const lava = lavaTex(hq ? 256 : 192), ripple = bumpNormal(128, 8, 5, 3.2), frostN = bumpNormal(256, 32, 9, 6);
  const livery = mHull ? liveryTexPlan() : liveryTex(), veins = frostVeins(hq ? 256 : 192); veins.repeat.set(3, 3);
  const Phys = hq ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mats = [
    dissolvable(new Phys(Object.assign({ map: livery, roughness: 0.34, metalness: 0.0, envMapIntensity: 0.7 }, hq ? { clearcoat: 0.35, clearcoatRoughness: 0.2, specularIntensity: 0.6 } : {})), "chrome"),
    dissolvable(new Phys(Object.assign({ color: 0x9ff0ff, roughness: 0.04, metalness: 0, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4 },
      glass ? { color: 0xbff4fa, transmission: 0.82, thickness: 1.4, ior: 1.33, attenuationColor: new THREE.Color(0x2fb8c6), attenuationDistance: 3.2, emissive: 0x0c4a56, emissiveIntensity: 0.9, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02 }
        : { transparent: true, opacity: 0.78, color: 0x2fb4c4, emissive: 0x0a3a44, emissiveIntensity: 0.8 })), "tide"),
    dissolvable(new Phys(Object.assign({ color: 0xd4eef8, roughness: 0.28, metalness: 0, normalMap: frostN, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 1.2, emissive: 0xd8f4ff, emissiveMap: veins, emissiveIntensity: 1.7 },
      glass ? { transmission: 0.55, thickness: 2.2, ior: 1.31, attenuationColor: new THREE.Color(0x7fc8ee), attenuationDistance: 3, clearcoat: 0.8, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xd8f0ff) } : {})), "frost"),
    dissolvable(new THREE.MeshStandardMaterial({ map: lava.col, color: 0x8a5034, emissiveMap: lava.em, emissive: 0xffffff, emissiveIntensity: 5.2, roughness: 0.92, metalness: 0, envMapIntensity: 0.3 }), "ember", { lava: true }),
  ];
  for (const m of mats) { m.map && (m.map.repeat.set(1, 1)); if (mHull && model.ao && geo.attributes.uv1) { m.aoMap = model.ao; m.aoMapIntensity = 1; } }
  lava.em.repeat.set(3, 3); lava.col.repeat.set(3, 3); ripple.repeat.set(3, 3); frostN.repeat.set(4, 4);
  const bodyA = new THREE.Mesh(geo, mats[0]), bodyB = new THREE.Mesh(geo, mats[1]);
  bodyA.castShadow = bodyB.castShadow = hq; bodyB.visible = false; hull.add(bodyA, bodyB);

  // the canopy: dark glass, reflective
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1d6670, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.6, clearcoat: 1, transparent: true, opacity: 0.94 });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  canopy.scale.set(1.15, 0.55, 2.3); canopy.position.set(0, 0.66, -2.3); canopy.rotation.x = 0.05; if (!mHull) hull.add(canopy);
  // two intake scoops low on the nose, and two big engine pods at the back: rim, fan blades, the glow behind them, and a long plume
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9d2da, metalness: 0.95, roughness: 0.18, envMapIntensity: 1.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0f13, metalness: 0.7, roughness: 0.35, envMapIntensity: 0.6 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0x7fe9ff, emissiveIntensity: 0.6, roughness: 0.5, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.6, 2.2), toneMapped: false });
  const intakes = [];
  if (!mHull) {
    const scoop = new THREE.SphereGeometry(1, 24, 12); scoop.scale(0.45, 0.36, 1.05);
    for (const sx of [-1, 1]) { const m = new THREE.Mesh(scoop, darkMat); m.position.set(sx * 1.08, 0.08, -3.0); m.rotation.y = sx * 0.28; hull.add(m); }
  }
  const NZ = 0.78, NZZ = 3.22, NX = 1.24, NY = mHull ? -0.12 : 0.16;   // nozzle radius, the z of its exit, its x and y
  const rimG = new THREE.TorusGeometry(NZ, 0.1, 12, 40), backG = new THREE.CircleGeometry(NZ * 0.98, 32), hubG = new THREE.ConeGeometry(0.22, 0.5, 16);
  const bladeG = (() => { const parts = []; for (let i = 0; i < 14; i++) { const g = new THREE.BoxGeometry(0.07, NZ * 0.86, 0.05); g.translate(0, NZ * 0.48, 0); g.rotateY(0.5); g.rotateZ(i / 14 * Math.PI * 2); parts.push(g); } return mergeGeos(parts); })();
  const fans = [], parts = [], tidePart = mats[1].clone(), emberPart = mats[3].clone(); tidePart.aoMap = emberPart.aoMap = null;   // the pods have no second uv set, so no AO map   // parts: the model's pods and rims, which turn to water in Tide form
  if (mHull) model.scene.traverse((o) => {   // the model's own engine parts, canopy and fans
    if (!o.isMesh || o === mHull) return; const k = o.name.toLowerCase(), m = k.startsWith("rim") ? rimMat : k.startsWith("glow") ? glowMat : k.startsWith("canopy") ? glassMat : darkMat;
    const mesh = new THREE.Mesh(o.geometry, m); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); hull.add(mesh); if (k.startsWith("fan")) fans.push(mesh); else if (m === darkMat || m === rimMat) parts.push([mesh, m]);
  });
  else for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(rimG, rimMat); rim.position.set(sx * NX, NY, NZZ); hull.add(rim);
    const back = new THREE.Mesh(backG, glowMat); back.position.set(sx * NX, NY, NZZ + 0.005); hull.add(back);
    const fan = new THREE.Mesh(bladeG, darkMat); fan.position.set(sx * NX, NY, NZZ + 0.04); hull.add(fan); fans.push(fan);
    const hub = new THREE.Mesh(hubG, darkMat); hub.rotation.x = Math.PI / 2; hub.position.set(sx * NX, NY, NZZ + 0.1); hull.add(hub);
  }
  // the plumes: open cones of light, brightest along their core (where you look through the most glow), fading down their length
  const plumeU = { uCol: { value: new THREE.Color(0.75, 0.45, 2.2) }, uA: { value: 1 }, uTime: shared.time, uLen: { value: 1 } };
  const plumeMat = new THREE.ShaderMaterial({ uniforms: plumeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec3 vN, vV; varying float vT; varying vec3 vP; void main(){ vT = 1.0 - uv.y; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTime, uLen; varying vec3 vN, vV, vP; varying float vT;
      ${NOISE3}
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); f = pow(f, 1.6);
        float n = swN3(vec3(vP.x * 3.0, vP.y * 0.9 - uTime * 14.0, vP.z * 3.0)) * 0.55 + 0.45;
        float along = smoothstep(0.0, 0.04, vT) * pow(1.0 - vT, 1.6);
        vec3 c = mix(uCol, vec3(1.6, 1.5, 2.0), pow(1.0 - vT, 8.0) * 0.6);
        gl_FragColor = vec4(c * f * along * n * uA, 1.0); }` });
  const plumeG = new THREE.CylinderGeometry(NZ * 0.55, NZ * 0.95, 1, 24, 1, true); plumeG.translate(0, -0.5, 0); plumeG.rotateX(-Math.PI / 2);   // from z = 0 back to z = 1
  const plumes = [];
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(plumeG, plumeMat); m.position.set(sx * NX, NY, NZZ + 0.05); m.renderOrder = 8; m.frustumCulled = false; hull.add(m); plumes.push(m); }
  // Ember's flame wings: sheets of fire streaming back off each wing
  const flameU = { uTime: shared.time, uA: { value: 0 } };
  const flameMat = new THREE.ShaderMaterial({ uniforms: flameU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uA; varying vec2 vUv; ${NOISE3}
      float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * swN3(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){ vec2 q = vUv; float n = fbm(vec3(q.x * 5.0, q.y * 3.0 - uTime * 3.2, uTime * 0.6));
        float body = smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.75, q.x) * (1.0 - q.y);
        float fl = smoothstep(0.32, 0.85, n * 1.25 * body + (1.0 - q.y) * 0.25 - q.y * 0.35);
        vec3 c = mix(vec3(1.4, 0.18, 0.01), vec3(2.8, 1.0, 0.12), fl); c = mix(c, vec3(3.2, 2.0, 0.7), smoothstep(0.85, 1.0, fl));
        gl_FragColor = vec4(c * fl * uA, 1.0); }` });
  const flames = new THREE.Group(); hull.add(flames);
  for (const sx of [-1, 1]) for (let L = 0; L < 2; L++) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1); const P = g.attributes.position;
    // a quad whose front edge lies along the wing and whose back edge streams out behind and up
    const ax = sx * 1.2, bx = sx * (SPAN + 0.6), az = 1.6, bz = 2.6 + L, back = 5 + L * 3.5, up = 3.5 + L * 3;
    const corners = [[ax, 0.5, az], [bx, 2.2, bz], [ax * 1.4, 0.5 + up, az + back], [bx * 1.3, 2.2 + up * 1.25, bz + back]];
    for (let i = 0; i < 4; i++) P.setXYZ(i, ...corners[i]);
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    const m = new THREE.Mesh(g, flameMat); m.renderOrder = 9; m.frustumCulled = false; flames.add(m);
  }
  flames.visible = false;
  // Frost's icicles along the trailing edge and the tips, and crystals on the back (only seen in Frost)
  const ice = new THREE.Group(); hull.add(ice);
  const iceMat = new (hq ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(Object.assign({ color: 0xeaf8ff, roughness: 0.15, envMapIntensity: 1.3, emissive: 0x1a3a52, emissiveIntensity: 0.5 }, glass ? { transmission: 0.7, thickness: 0.6, ior: 1.31 } : {}));
  {
    const parts = [], p = new THREE.Vector3(), cone = new THREE.ConeGeometry(1, 1, 6, 1); let s = 4;
    const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let k = 0; k < 46; k++) {
      const u = -0.97 + 1.94 * (k / 45) + (R() - 0.5) * 0.02; surf(u, 0.5 + 0.49, p);   // the bottom near the trailing edge
      const L = 0.25 + R() * (0.9 - 0.5 * Math.abs(u)), r = 0.05 + R() * 0.07, g = cone.clone();
      g.scale(r, L, r); g.rotateX(Math.PI); g.translate(p.x, p.y - L / 2 + 0.02, p.z - 0.15); parts.push(g);
    }
    for (let k = 0; k < 14; k++) { const u = (R() - 0.5) * 1.1; surf(u, 0.12 + R() * 0.3, p); const L = 0.3 + R() * 0.5, g = cone.clone(); g.scale(0.09, L, 0.09); g.rotateX(-0.5 - R() * 0.6); g.rotateZ((R() - 0.5) * 0.8); g.translate(p.x, p.y + L * 0.3, p.z); parts.push(g); }
    const m = mergeGeos(parts); const icicles = new THREE.Mesh(m, iceMat); ice.add(icicles);
  }
  ice.visible = false;

  // Frost's shield: a dome of hexagonal ice cells round the craft
  const shieldU = { uTime: shared.time, uA: { value: 0 } };
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ uniforms: shieldU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: "varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform float uTime, uA; varying vec3 vN, vV, vP;
      vec2 hexD(vec2 p){ const vec2 s = vec2(1.0, 1.7320508); vec2 a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 q = abs(g); return vec2(max(q.x, dot(q, s * 0.5)), 0.0); }
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        vec2 uv = vec2(atan(vP.z, vP.x) * 3.0, vP.y * 5.2); float e = hexD(uv * 2.2).x; float line = smoothstep(0.43, 0.5, e);
        float a = (line * (0.35 + 0.65 * f) + pow(f, 3.0) * 0.8) * uA * (0.85 + 0.15 * sin(uTime * 3.0 + vP.y * 4.0));
        gl_FragColor = vec4(vec3(0.75, 0.95, 1.1) * a, 1.0); }` }));
  shield.scale.set(6.6, 3.0, 6.2); shield.position.set(0, 0.6, 0); shield.renderOrder = 10; shield.visible = false; hull.add(shield);
  const FORM_COL = [new THREE.Color(0.55, 0.3, 1.6), new THREE.Color(0.3, 1.6, 2.4), new THREE.Color(1.6, 2.1, 2.6), new THREE.Color(3.2, 1.2, 0.2)];
  const FAN_COL = [0x9a7bff, 0x4fe6ff, 0xcfefff, 0xffb020];
  const PLUME_COL = [new THREE.Color(0.9, 0.42, 2.4), new THREE.Color(0.25, 1.3, 1.8), new THREE.Color(0.9, 1.3, 2.0), new THREE.Color(2.6, 0.9, 0.15)];
  let form = 0, prev = 0;
  function setForm(f) {
    if (f === form) return; prev = form; form = f;
    bodyB.material = mats[prev]; bodyA.material = mats[form]; bodyB.visible = true;
    for (const [mesh, m] of parts) mesh.material = form === 1 ? tidePart : form === 3 ? emberPart : m; for (const fan of fans) fan.visible = form !== 1;
  }
  function update(dt, c, time) {
    shared.time.value = time;
    if (c.form !== form) setForm(c.form);
    const k = c.shift;   // 0 → 1 over a shift
    const a = mats[form].userData.dis, b = mats[prev].userData.dis;
    a.uDis.value = k; a.uDir.value = 1; a.uEdge.value.copy(FORM_COL[form]);
    if (bodyB.visible) { b.uDis.value = k; b.uDir.value = 0; b.uEdge.value.copy(FORM_COL[form]); if (k >= 1) { bodyB.visible = false; b.uDis.value = 1; b.uDir.value = 1; } }
    ice.visible = form === 2 || (prev === 2 && k < 1); ice.scale.setScalar(form === 2 ? Math.min(1, k * 1.3) : Math.max(0.001, 1 - k * 1.6));
    glowMat.color.copy(FORM_COL[form]).multiplyScalar(c.boosting ? 1.0 : 0.7);
    fanMat.emissive.setHex(FAN_COL[form]); fanMat.emissiveIntensity = form === 3 ? 2.4 : 0.8;
    ripple.offset.x = time * 0.09; ripple.offset.y = time * 0.05;
    for (const f of fans) f.rotateZ(dt * 9);
    const sk = form === 2 ? Math.min(1, k * 1.4) * (0.08 + 0.6 * Math.max(0, 1 - k) + 0.5 * (c.hitT || 0)) : prev === 2 ? Math.max(0, 0.3 - k * 0.5) : 0; shield.visible = sk > 0.01; shieldU.uA.value = sk;
    const PL = [2.3, 1.1, 0.8, 1.2][form] * (c.boosting ? 1.4 : 1), plen = (c.boosting ? 19 : 14) * [1, 0.8, 0.7, 0.9][form];
    plumeU.uCol.value.copy(PLUME_COL[form]); plumeU.uA.value = PL; for (const m of plumes) m.scale.set(1, 1, plen);
    const fk = form === 3 ? Math.min(1, k * 1.5) : prev === 3 ? Math.max(0, 1 - k * 2) : 0; flames.visible = fk > 0.01; flameU.uA.value = fk * (c.boosting ? 1.3 : 1);
  }
  return { group, hull, update, mats, get form() { return form; }, FORM_COL };
}

export function mergeGeos(geos, withUV = false) {
  let n = 0, ni = 0; for (const g of geos) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(ni); let o = 0, oi = 0;
  for (const g of geos) { if (!g.attributes.normal) g.computeVertexNormals(); P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (withUV && g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
    if (g.index) { const a = g.index.array; for (let k = 0; k < a.length; k++) I[oi++] = a[k] + o; } else for (let k = 0; k < g.attributes.position.count; k++) I[oi++] = o + k;
    o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute("position", new THREE.BufferAttribute(P, 3)); m.setAttribute("normal", new THREE.BufferAttribute(N, 3)); if (withUV) m.setAttribute("uv", new THREE.BufferAttribute(U, 2)); m.setIndex(new THREE.BufferAttribute(I, 1)); m.computeBoundingSphere(); return m;
}
