// The Shiftwing: a ray-winged jet built in code (no model files), with four skins it shifts between.
// Chrome: white gloss with a teal swoosh and a glass canopy. Tide: see-through water. Frost: frosted ice with icicles.
// Ember: black basalt split by glowing lava cracks. A shift dissolves the old skin into the new one along a noise front.
import * as THREE from "three";

export const NOISE3 = `float swH3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float swN3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(swH3(i), swH3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(swH3(i + vec3(0.0, 1.0, 0.0)), swH3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(swH3(i + vec3(0.0, 0.0, 1.0)), swH3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(swH3(i + vec3(0.0, 1.0, 1.0)), swH3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`;
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- the planform: leading and trailing edges across the span, thickness, upturned tips ----------
export const SPAN = 6.4;   // half span, metres
const zLE = (a) => -4.3 + 5.9 * Math.pow(a, 1.6);
const zTE = (a) => 3.3 - 4.5 * Math.pow(a, 0.9) + 2.95 * a * a * a;
const thick = (a) => 1.3 * Math.pow(1 - a, 2.1) + 0.07;
const tipUp = (a) => 1.7 * Math.pow(sm(0.7, 1, a), 2);
const foil = (v) => 1.4 * (0.2969 * Math.sqrt(v) - 0.126 * v - 0.3516 * v * v + 0.2843 * v * v * v - 0.1036 * v * v * v * v);   // a NACA-style section, 0 at both ends
// surface point for span u in [-1, 1] and w in [0, 1] (top from trailing edge to leading edge, then the bottom back again)
function surf(u, w, out) {
  const a = Math.abs(u), top = w < 0.5, vl = top ? 1 - w * 2 : w * 2 - 1, v = 0.5 - 0.5 * Math.cos(Math.PI * vl);   // cosine spacing: more rows at the nose
  const z0 = zLE(a), z1 = zTE(a), f = foil(Math.max(0, Math.min(1, v))) / 0.14, T = thick(a);
  const hump = Math.exp(-((u / 0.22) ** 2)) * Math.exp(-(((v - 0.35) / 0.32) ** 2)) * 0.45;   // the spine
  out.x = u * SPAN; out.z = z0 + (z1 - z0) * v;
  out.y = tipUp(a) + (top ? (T * 0.62 + hump) * f : -T * 0.36 * f) - 0.12 * a;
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

// ---------- textures, painted in code ----------
function dataTex(w, h, fn, { srgb = true, rep = true } = {}) {
  const d = new Uint8Array(w * h * 4), c = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { c[3] = 255; fn(x / w, y / h, c); const k = (y * w + x) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3]; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Chrome's livery: white with a teal swoosh that sweeps from the spine round the canopy and out along each wing, fine panel lines
function liveryTex() {
  return dataTex(512, 512, (u, w, c) => {
    const a = Math.abs(u - 0.5) * 2, top = w < 0.5, v = top ? 1 - w * 2 : w * 2 - 1;
    let r = 238, g = 242, b = 245;
    if (top) {
      const curve = 0.22 + 0.55 * Math.pow(a, 0.8), d = Math.abs(v - curve) - (0.03 + 0.03 * (1 - a));
      if (d < 0 && a > 0.08 && a < 0.78) { const k = Math.min(1, -d * 80); r += (40 - r) * k; g += (200 - g) * k; b += (190 - b) * k; }
      if (Math.abs(v - curve - 0.07) < 0.004 && a > 0.1 && a < 0.7) { r *= 0.8; g *= 0.85; b *= 0.85; }
      const pl = Math.abs(((a * 7) % 1) - 0.5); if (pl > 0.495 && v > 0.15) { r *= 0.86; g *= 0.86; b *= 0.88; }
    } else { r = 200; g = 206; b = 212; if (Math.abs(((v * 5) % 1) - 0.5) > 0.493) { r *= 0.85; g *= 0.85; b *= 0.85; } }
    if (a > 0.9) { r += (40 - r) * 0.8; g += (200 - g) * 0.8; b += (190 - b) * 0.8; }   // teal tips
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
function lavaTex(n = 256) {
  const A = voronoiField(n, 9, 31), B = voronoiField(n, 23, 77);
  const em = dataTex(n, n, (x, y, c) => { const i = Math.floor(y * n) * n + Math.floor(x * n), k = Math.max(Math.max(0, 1 - A[i] / 0.1), 0.55 * Math.max(0, 1 - B[i] / 0.07));
    const hot = k * k; c[0] = 255 * Math.min(1, hot * 1.3); c[1] = 255 * Math.min(1, hot * 0.62); c[2] = 255 * hot * 0.12; });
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
export function makeCraft({ hq = true, glass = hq } = {}) {   // glass: see-through skins (needs WebGL 2's transmission)
  const group = new THREE.Group(), hull = new THREE.Group(); group.add(hull);
  const geo = bodyGeometry(hq ? 72 : 48, hq ? 60 : 40);
  const lava = lavaTex(hq ? 256 : 192), ripple = bumpNormal(128, 8, 5, 3.2), frostN = bumpNormal(256, 32, 9, 6);
  const livery = liveryTex();
  const Phys = hq ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const mats = [
    dissolvable(new Phys(Object.assign({ map: livery, roughness: 0.16, metalness: 0.2, envMapIntensity: 1.25 }, hq ? { clearcoat: 1, clearcoatRoughness: 0.06 } : {})), "chrome"),
    dissolvable(new Phys(Object.assign({ color: 0x9ff0ff, roughness: 0.04, metalness: 0, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4 },
      glass ? { transmission: 1, thickness: 1.6, ior: 1.33, attenuationColor: new THREE.Color(0x0a9cb8), attenuationDistance: 2.2, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02 }
        : { transparent: true, opacity: 0.62 })), "tide"),
    dissolvable(new Phys(Object.assign({ color: 0xe3f5ff, roughness: 0.42, metalness: 0, normalMap: frostN, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 1.1, emissive: 0x10283a, emissiveIntensity: 0.4 },
      glass ? { transmission: 0.55, thickness: 2.2, ior: 1.31, attenuationColor: new THREE.Color(0x7fc8ee), attenuationDistance: 3, clearcoat: 0.8, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xd8f0ff) } : {})), "frost"),
    dissolvable(new THREE.MeshStandardMaterial({ map: lava.col, emissiveMap: lava.em, emissive: 0xffffff, emissiveIntensity: 3.2, roughness: 0.92, metalness: 0, envMapIntensity: 0.5 }), "ember", { lava: true }),
  ];
  for (const m of mats) { m.map && (m.map.repeat.set(1, 1)); }
  lava.em.repeat.set(3, 3); lava.col.repeat.set(3, 3); ripple.repeat.set(3, 3); frostN.repeat.set(4, 4);
  const bodyA = new THREE.Mesh(geo, mats[0]), bodyB = new THREE.Mesh(geo, mats[1]);
  bodyA.castShadow = bodyB.castShadow = hq; bodyB.visible = false; hull.add(bodyA, bodyB);

  // the canopy: dark glass, reflective
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1b5a64, roughness: 0.04, metalness: 0.5, envMapIntensity: 2.2, clearcoat: 1, transparent: true, opacity: 0.9 });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  canopy.scale.set(0.9, 0.42, 1.9); canopy.position.set(0, 0.62, -1.75); canopy.rotation.x = 0.06; hull.add(canopy);
  // two round intakes under the nose, and two nozzles at the back
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.9, roughness: 0.25, envMapIntensity: 1.2 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x111418, emissive: 0x7fe9ff, emissiveIntensity: 0.6, roughness: 0.5, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.6, 2.2), toneMapped: false });
  const rimG = new THREE.TorusGeometry(0.38, 0.09, 10, 28), fanG = new THREE.CircleGeometry(0.36, 24), noz = new THREE.CylinderGeometry(0.34, 0.42, 0.9, 20, 1, true), nozGlow = new THREE.CircleGeometry(0.32, 20);
  const intakes = [];
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(rimG, rimMat); rim.position.set(sx * 0.8, -0.38, -3.25); hull.add(rim);
    const fan = new THREE.Mesh(fanG, fanMat); fan.position.set(sx * 0.8, -0.38, -3.19); fan.rotation.y = Math.PI; hull.add(fan); intakes.push(fan);
    const n = new THREE.Mesh(noz, rimMat); n.rotation.x = Math.PI / 2; n.position.set(sx * 0.7, 0.18, 2.95); hull.add(n);
    const gl = new THREE.Mesh(nozGlow, glowMat); gl.position.set(sx * 0.7, 0.18, 3.35); hull.add(gl);
  }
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

  const FORM_COL = [new THREE.Color(0.75, 0.55, 2.4), new THREE.Color(0.3, 1.6, 2.4), new THREE.Color(1.6, 2.1, 2.6), new THREE.Color(3.2, 1.2, 0.2)];
  const FAN_COL = [0x9a7bff, 0x4fe6ff, 0xcfefff, 0xffb020];
  let form = 0, prev = 0;
  function setForm(f) {
    if (f === form) return; prev = form; form = f;
    bodyB.material = mats[prev]; bodyA.material = mats[form]; bodyB.visible = true;
  }
  function update(dt, c, time) {
    shared.time.value = time;
    if (c.form !== form) setForm(c.form);
    const k = c.shift;   // 0 → 1 over a shift
    const a = mats[form].userData.dis, b = mats[prev].userData.dis;
    a.uDis.value = k; a.uDir.value = 1; a.uEdge.value.copy(FORM_COL[form]);
    if (bodyB.visible) { b.uDis.value = k; b.uDir.value = 0; b.uEdge.value.copy(FORM_COL[form]); if (k >= 1) { bodyB.visible = false; b.uDis.value = 1; b.uDir.value = 1; } }
    ice.visible = form === 2 || (prev === 2 && k < 1); ice.scale.setScalar(form === 2 ? Math.min(1, k * 1.3) : Math.max(0.001, 1 - k * 1.6));
    glowMat.color.copy(FORM_COL[form]).multiplyScalar(c.boosting ? 1.8 : 1);
    fanMat.emissive.setHex(FAN_COL[form]); fanMat.emissiveIntensity = form === 3 ? 2.4 : 0.8;
    ripple.offset.x = time * 0.09; ripple.offset.y = time * 0.05;
    for (const f of intakes) f.rotation.z = time * 30;
  }
  return { group, hull, update, mats, get form() { return form; }, FORM_COL };
}

export function mergeGeos(geos) {
  let n = 0, ni = 0; for (const g of geos) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint32Array(ni); let o = 0, oi = 0;
  for (const g of geos) { if (!g.attributes.normal) g.computeVertexNormals(); P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
    if (g.index) { const a = g.index.array; for (let k = 0; k < a.length; k++) I[oi++] = a[k] + o; } else for (let k = 0; k < g.attributes.position.count; k++) I[oi++] = o + k;
    o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute("position", new THREE.BufferAttribute(P, 3)); m.setAttribute("normal", new THREE.BufferAttribute(N, 3)); m.setIndex(new THREE.BufferAttribute(I, 1)); m.computeBoundingSphere(); return m;
}
