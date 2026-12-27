// Mesa Rally machines, modelled in code (all original designs). Machines face -z, x is right, y up.
// The player's Rustjack is a lifted old muscle coupe gone feral: teal paint rusting through, a louvred fastback, a chrome
// blower through the hood, a roll cage, quad side-by-side exhausts, round tail lights and a tattered red flag on a whip pole.
// Rivals: Bulwark and Tumbleweed (armoured trucks), Ember (a hot rod), Night Moth and Copperhead (low coupes),
// Scrapper (a pickup with a light bar) and Sidewinder (a tube-frame sand buggy).
import * as THREE from "three";
import { merge } from "../../hq/kit/hq.js";
import * as T from "./tex.js";

const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerpK = (keys, t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i], u = (t - t0) / (t1 - t0), s = u * u * (3 - 2 * u); return v0 + (v1 - v0) * s; } return keys[keys.length - 1][1]; };

export const SHAPES = {
  rustjack: { len: 4.55, bottom: 0.56, shoulder: 1.08, glass: [0.37, 0.6], tumble: 0.24, n: [[0, 5.2], [0.5, 4.4], [0.85, 7], [1, 9]], roof: 0.07, wheels: [-1.4, 1.42], track: 1.17, r: 0.45, notch: 0.9,
    hw: [[0, 0.9], [0.1, 1.05], [0.19, 1.1], [0.3, 1.0], [0.55, 0.98], [0.7, 1.07], [0.81, 1.15], [0.93, 1.1], [1, 1.04]],
    top: [[0, 1.0], [0.05, 1.1], [0.32, 1.16], [0.38, 1.2], [0.47, 1.52], [0.58, 1.54], [0.89, 1.2], [0.94, 1.18], [1, 1.16]] },
  coupe: { len: 4.5, bottom: 0.42, shoulder: 0.86, glass: [0.36, 0.72], tumble: 0.36, n: [[0, 3.2], [0.5, 3.0], [1, 4.2]], roof: 0.07, wheels: [-1.45, 1.4], track: 0.94, r: 0.4, notch: 0.68,
    hw: [[0, 0.8], [0.15, 0.94], [0.5, 0.9], [0.8, 1.0], [1, 0.9]],
    top: [[0, 0.7], [0.1, 0.84], [0.32, 0.92], [0.46, 1.3], [0.6, 1.32], [0.8, 1.02], [0.95, 0.98], [1, 0.9]] },
  pickup: { len: 5.0, bottom: 0.6, shoulder: 1.22, glass: [0.26, 0.46], tumble: 0.22, n: [[0, 4.5], [1, 5.5]], roof: 0.1, wheels: [-1.65, 1.55], track: 0.98, r: 0.46, notch: 0.96,
    hw: [[0, 0.88], [0.1, 0.96], [1, 0.96]],
    top: [[0, 1.2], [0.1, 1.3], [0.22, 1.34], [0.3, 1.92], [0.46, 1.94], [0.49, 1.3], [1, 1.28]] },
};

// the body as one lofted surface with two groups: paint (0) and glass (1)
export function bodyGeometry(S, { stations = 46, ring = 30 } = {}) {
  const pos = [], uv = [], idx0 = [], idx1 = [], L = S.len, M = ring, tops = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations, z = -L / 2 + t * L, hw = lerpK(S.hw, t), top = lerpK(S.top, t), bot = S.bottom + (t < 0.05 ? (0.05 - t) * 2.4 : 0) + (t > 0.95 ? (t - 0.95) * 2.4 : 0);
    const mid = (top + bot) / 2, hh = (top - bot) / 2, n = lerpK(S.n, t); tops.push(top);
    const wheelNear = Math.max(Math.exp(-(((z - S.wheels[0]) / (S.r * 1.25)) ** 2)), Math.exp(-(((z - S.wheels[1]) / (S.r * 1.25)) ** 2)));
    for (let j = 0; j <= M; j++) {
      const a = -Math.PI / 2 + (j / M) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let x = hw * Math.sign(ca) * Math.abs(ca) ** (2 / n), y = mid + hh * Math.sign(sa) * Math.abs(sa) ** (2 / n);
      const inCab = t > S.glass[0] - 0.05 && t < S.glass[1] + 0.05;
      x *= 1 - S.tumble * sst(S.shoulder, top + 0.02, y) * (inCab ? 1 : 0.35);
      x *= 1 - 0.12 * wheelNear * (1 - sst(S.notch - 0.08, S.notch + 0.04, y));
      pos.push(x, y, z); uv.push(j / M, t);
    }
  }
  const W = M + 1;
  for (let i = 0; i < stations; i++) for (let j = 0; j < M; j++) {
    const a = i * W + j, b = a + 1, c = a + W, d = c + 1, t = (i + 0.5) / stations, y = (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2, top = Math.min(tops[i], tops[i + 1]);
    const glass = t > S.glass[0] && t < S.glass[1] && y > S.shoulder + 0.05 && y < top - S.roof;
    (glass ? idx1 : idx0).push(a, c, b, b, c, d);
  }
  const capAt = (i, flip) => { const cIdx = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < M; j++) { cx += pos[(i * W + j) * 3]; cy += pos[(i * W + j) * 3 + 1]; cz += pos[(i * W + j) * 3 + 2]; }
    pos.push(cx / M, cy / M, cz / M); uv.push(0.5, i ? 1 : 0); for (let j = 0; j < M; j++) { const a = i * W + j, b = a + 1; if (flip) idx0.push(cIdx, a, b); else idx0.push(cIdx, b, a); } };
  capAt(0, false); capAt(stations, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...idx0, ...idx1]); g.addGroup(0, idx0.length, 0); g.addGroup(idx0.length, idx1.length, 1);
  g.computeVertexNormals(); return g;
}

// a tube between two points (roll cages, bars, the flag pole)
function tube(a, b, r = 0.035, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g;
}
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx || ry || rz) g.rotateX(rx).rotateY(ry).rotateZ(rz); g.translate(x, y, z); return g; };
const cyl = (r, h, x, y, z, axis = "y", seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, h, seg); if (axis === "x") g.rotateZ(Math.PI / 2); if (axis === "z") g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };

// knobbly off-road tyres: a core with two staggered rows of blocks; the rim a dished steel wheel with a beadlock ring
const wheelCache = new Map();
function wheelGeo(r, w, { knobs = 30, rimR = 0.6 } = {}) {
  const key = r + ":" + w; if (wheelCache.has(key)) return wheelCache.get(key);
  // the carcass: a lathed profile with rounded shoulders, then shallow tread blocks across the crown and lugs on the shoulders
  const prof = []; const rr = 0.09; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + k / 8 * Math.PI / 2; prof.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr)); }
  for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI / 2; prof.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr)); }
  prof.unshift(new THREE.Vector2(r * 0.55, -w / 2)); prof.push(new THREE.Vector2(r * 0.55, w / 2));
  const lathe = new THREE.LatheGeometry(prof, 40); lathe.rotateZ(Math.PI / 2);
  const parts = [lathe];
  for (let k = 0; k < knobs; k++) for (const row of [-1, 1]) {
    const th = (k + (row > 0 ? 0.5 : 0)) / knobs * Math.PI * 2, kb = new THREE.BoxGeometry(w * 0.36, 0.035, (Math.PI * 2 * r / knobs) * 0.5);
    kb.translate(row * w * 0.2, r + 0.005, 0); kb.rotateX(th); parts.push(kb);
    const sk = new THREE.BoxGeometry(0.035, 0.09, 0.07); sk.translate(row * (w / 2 - 0.01), r - 0.07, 0); sk.rotateX(th + 0.1); parts.push(sk);   // shoulder lugs
  }
  const tire = merge(parts);
  const rim = [cyl(r * rimR, w * 0.82, 0, 0, 0, "x", 24), cyl(r * rimR * 0.45, w * 0.9, 0, 0, 0, "x", 12)];
  const ring = new THREE.TorusGeometry(r * rimR + 0.01, 0.025, 6, 28); ring.rotateY(Math.PI / 2); rim.push(ring.clone().translate(w * 0.42, 0, 0), ring.clone().translate(-w * 0.42, 0, 0));
  for (let k = 0; k < 10; k++) { const th = k / 10 * Math.PI * 2; for (const sd of [-1, 1]) rim.push(box(0.03, 0.035, 0.035, sd * w * 0.45, Math.sin(th) * (r * rimR + 0.01), Math.cos(th) * (r * rimR + 0.01))); }
  for (let k = 0; k < 5; k++) { const th = k / 5 * Math.PI * 2; rim.push(box(w * 0.92, 0.05, 0.05, 0, Math.sin(th) * r * 0.18, Math.cos(th) * r * 0.18)); }
  const out = { tire, rim: merge(rim) }; wheelCache.set(key, out); return out;
}
// four wheels in their own groups so they spin, steer and bob
function wheels(G, S, M, { rearScale = 1, w = 0.42, rimMat = null } = {}) {
  const list = [];
  for (const [zi, z] of S.wheels.entries()) for (const sd of [-1, 1]) {
    const r = S.r * (zi === 1 ? rearScale : 1), geo = wheelGeo(r, w * (zi === 1 ? rearScale : 1));
    const steer = new THREE.Group(), spin = new THREE.Group(); steer.position.set(sd * S.track, r, z); steer.add(spin); G.add(steer);
    const t = new THREE.Mesh(geo.tire, M.tire), rm = new THREE.Mesh(geo.rim, rimMat || M.rim); t.castShadow = true; rm.castShadow = true; spin.add(t, rm);
    list.push({ steer, spin, r, front: zi === 0, side: sd, base: r });
  }
  return list;
}

// ---------- materials ----------
export function carMaterials(env, { physical = true } = {}) {
  const Mat = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const tire = new THREE.MeshStandardMaterial({ color: 0x2c2724, roughness: 0.95, metalness: 0, envMap: env, envMapIntensity: 0.35 });   // dusty rubber
  const rim = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.6, metalness: 0.7, envMap: env, envMapIntensity: 0.8 });
  const chrome = null;
  const cage = new THREE.MeshStandardMaterial({ color: 0x8c8780, roughness: 0.42, metalness: 0.8, envMap: env, envMapIntensity: 0.9 });
  const glass = new Mat(physical ? { color: 0x07090b, roughness: 0.3, metalness: 0.1, envMap: env, envMapIntensity: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.4 } : { color: 0x07090b, roughness: 0.3, metalness: 0.2, envMap: env, envMapIntensity: 0.45 });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.02, 0.02).multiplyScalar(0.95) });
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.92, 0.75).multiplyScalar(3) });
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.12).multiplyScalar(3.2) });
  const soot = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 1, metalness: 0 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.48, metalness: 0.85, envMap: env, envMapIntensity: 1 });
  // the exhaust flames: additive, drawn after everything (bloom picks them up)
  const flame = new THREE.MeshBasicMaterial({ map: T.flame(), color: new THREE.Color(1, 0.78, 0.6).multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide });
  const out = { tire, rim, chrome, cage, glass, tail, head, amber, soot, steel, flame, env, physical };
  out.chrome = rustyPaint(out, [200, 200, 200], { seed: 31, rust: 0.5, chrome: true }); return out;
}
// paint that rusts through, worked out in 3D on the body itself (so caps, panels and parts all agree): patches of rust
// with crisp edges that start low and at the seams, runs of rust down the panels, sun-faded paint and dust caked low down.
// Chrome gets the same treatment, with pitting. Roughness and metalness follow the same masks: dull rust, glossy paint, bright chrome.
const PAINTS = [[86, 92, 96], [176, 28, 24], [22, 22, 26], [206, 204, 192], [222, 170, 30], [196, 162, 118], [168, 92, 52]];
const RUST_GLSL = `
varying vec3 vObj; varying vec3 vNM0, vNM1, vNM2;
float rh3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rh3(i), rh3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(rh3(i + vec3(0.0, 1.0, 0.0)), rh3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(rh3(i + vec3(0.0, 0.0, 1.0)), rh3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(rh3(i + vec3(0.0, 1.0, 1.0)), rh3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
float rfbm(vec3 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++){ s += rn3(p) * a; p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.97; }
uniform vec3 uPaint; uniform float uRust, uSeed, uChrome;
float gRust, gDeep, gDust;
`;
const rustCache = new Map();
export function rustyPaint(M, rgb, { seed = 1, rust = 0.5, gloss = 0.45, chrome = false, metal = 0.15, grime = 0 } = {}) {
  const key = rgb + ":" + seed + ":" + rust + ":" + chrome + ":" + metal + ":" + grime + ":" + M.physical; if (rustCache.has(key)) return rustCache.get(key);
  const lin = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  const o = { color: 0xffffff, roughness: 1, metalness: 1, envMap: M.env, envMapIntensity: chrome ? 1.1 : 0.6 };
  const m = M.physical && !chrome ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 0.2, clearcoatRoughness: 0.55 }) : new THREE.MeshStandardMaterial(o);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uPaint: { value: new THREE.Vector3(lin.r, lin.g, lin.b) }, uRust: { value: rust }, uSeed: { value: seed * 7.13 }, uChrome: { value: chrome ? 1 : 0 }, uGrime: { value: grime } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj; varying vec3 vNM0, vNM1, vNM2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position; vNM0 = normalMatrix[0]; vNM1 = normalMatrix[1]; vNM2 = normalMatrix[2];");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uGrime;\n" + RUST_GLSL)
      .replace("#include <map_fragment>", `
        vec3 rp = vObj * mix(vec3(3.6), vec3(1.4, 9.0, 4.0), uGrime) + uSeed;
        float m0 = rfbm(rp) + (1.0 - smoothstep(0.55, 1.0, vObj.y)) * 0.42 * (1.0 - uChrome) + rn3(vec3(vObj.x * 16.0, vObj.y * 0.9, vObj.z * 16.0) + uSeed) * 0.12;
        float th = 1.0 - uRust * 0.55;
        gRust = smoothstep(th, th + 0.025, m0); gDeep = smoothstep(th + 0.06, th + 0.16, m0);
        float fine = rn3(vObj * 40.0 + uSeed), fade = 0.82 + rn3(vObj * 5.0 + uSeed) * 0.3;
        vec3 paint = mix(uPaint * fade * (0.85 + rn3(vec3(vObj.x * 3.0, vObj.y * 30.0, vObj.z * 3.0) + uSeed) * 0.22), vec3(0.6, 0.57, 0.52) * (0.85 + fine * 0.25), uChrome);
        vec3 rustC = mix(vec3(0.14, 0.055, 0.022), vec3(0.055, 0.025, 0.012), gDeep) * (0.7 + fine * 0.6);
        rustC = mix(rustC, vec3(0.3, 0.12, 0.04), smoothstep(0.66, 0.94, rn3(vObj * 22.0 + uSeed)) * 0.4);
        rustC = mix(rustC, mix(vec3(0.22, 0.11, 0.05), vec3(0.36, 0.22, 0.12), fine) * (1.0 - gDeep * 0.45), uGrime);
        vec3 col = mix(paint, rustC, gRust);
        gDust = smoothstep(0.7, 0.35, vObj.y) * (0.35 + rn3(vObj * 9.0) * 0.4) * (1.0 - uChrome * 0.5);
        col = mix(col, vec3(0.5, 0.3, 0.18), gDust);
        diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(${gloss.toFixed(2)}, 0.26 + fine * 0.1, uChrome), 0.9, gRust); roughnessFactor = mix(roughnessFactor, 0.92, gDust);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        metalnessFactor = mix(mix(${metal.toFixed(2)}, 0.6, uChrome), 0.0, gRust) * (1.0 - gDust);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec2 e = vec2(0.02, 0.0); float a = rfbm(rp + e.xyy), b = rfbm(rp + e.yxy), c = rfbm(rp + e.yyx);
          vec3 g = vec3(a - m0, b - m0, c - m0) / e.x; normal = normalize(normal - mat3(vNM0, vNM1, vNM2) * g * 0.012 * (gRust + 0.15)); }`);
  };
  m.customProgramCacheKey = () => "rust" + key;
  rustCache.set(key, m); return m;
}

// ---------- the flag on a whip pole: cloth that waves with speed and glows red when the sun is behind it ----------
export const flagU = { time: { value: 0 }, wind: { value: 0.5 }, sunV: { value: new THREE.Vector3(0, 0, -1) }, sunCol: { value: new THREE.Color(1, 0.75, 0.5) } };
const flagMats = new Map();
function flagMaterial(col, seed) {
  const k = col + ":" + seed; if (flagMats.has(k)) return flagMats.get(k);
  const m = new THREE.MeshStandardMaterial({ map: T.flag(col, seed), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { fTime: flagU.time, fWind: flagU.wind, fSunV: flagU.sunV, fSunCol: flagU.sunCol });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float fTime, fWind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float fu = uv.x, ph = fTime * (6.0 + fWind * 12.0) + float(${seed}) ;
        transformed.z += (sin(fu * 7.0 - ph) * 0.16 + sin(fu * 13.0 - ph * 1.7 + uv.y * 3.0) * 0.05) * fu * (0.4 + fWind * 0.6);
        transformed.y -= (1.0 - fWind) * fu * fu * 0.55;
        transformed.x -= (1.0 - fWind) * fu * 0.2;`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        float fu0 = uv.x, ph0 = fTime * (6.0 + fWind * 12.0) + float(${seed});
        objectNormal = normalize(objectNormal + vec3(-cos(fu0 * 7.0 - ph0) * 1.1 * fu0 * (0.4 + fWind * 0.6), 0.0, 0.0));`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 fSunV, fSunCol;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // light through the cloth: when the sun is behind the flag it glows (thin cloth scatters red light forward)
        float back = pow(clamp(dot(normalize(-vViewPosition), fSunV), 0.0, 1.0), 2.5);
        totalEmissiveRadiance += diffuseColor.rgb * fSunCol * (0.04 + back * 2.4);`);
  };
  m.customProgramCacheKey = () => "flag" + seed;
  flagMats.set(k, m); return m;
}
const woodM = new Map();
function addFlag(G, M, { x, z, h = 2.8, col = [196, 26, 22], seed = 3, size = [1.45, 0.92], wood = false } = {}) {
  if (wood && !woodM.has(M)) woodM.set(M, new THREE.MeshStandardMaterial({ color: 0x6a4630, roughness: 0.85, metalness: 0.1 }));
  const pole = new THREE.Mesh(merge([tube([x, 0.95, z], [x, h, z], wood ? 0.032 : 0.018, 8), cyl(0.03, 0.06, x, h, z)]), wood ? woodM.get(M) : M.cage); pole.castShadow = true; G.add(pole);
  if (wood) { const bands = []; for (const y of [1.25, 1.75, 2.3, h - 0.2]) bands.push(cyl(0.04, 0.07, x, y, z, "y", 10)); const b = new THREE.Mesh(merge(bands), M.steel); b.castShadow = true; G.add(b); }
  const g = new THREE.PlaneGeometry(size[0], size[1], 18, 6); g.translate(size[0] / 2, 0, 0);   // the cloth waves along its own z, so the plane stays flat in the geometry
  const fm = new THREE.Mesh(g, flagMaterial(col, seed)); fm.position.set(x, h - size[1] / 2 - 0.05, z); fm.rotation.y = Math.PI + 0.35; fm.castShadow = true; G.add(fm);   // trails back and a little to the left
  return fm;
}

// ---------- the player's Rustjack ----------
// the detailed model of the Rustjack (models/rustjack.glb, built by tools/models/rustjack.mjs): loaded once by the 3D looks,
// then put onto every Rustjack built so far in place of the built-in one, with the same rust, paint and chrome shaders
let RJ = null; const rjWait = [];
export function loadRustjackModel(url) {
  if (RJ !== null) return rjReady; RJ = false;
  return (rjReady = import("../../hq/kit/addons/loaders/GLTFLoader.js").then(({ GLTFLoader }) => { const ld = new GLTFLoader(); return globalThis.__MR_GLB ? ld.parseAsync(globalThis.__MR_GLB, "") : ld.loadAsync(String(url)); })
    .then((gltf) => { RJ = gltf.scene; for (const f of rjWait.splice(0)) f(); })
    .catch((e) => { console.info("Rustjack model not loaded, keeping the built-in car:", e && e.message); }));
}
let rjReady = null;
export function rustjack(M) {
  const S = SHAPES.rustjack, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const paintM = rustyPaint(M, [30, 116, 110], { seed: 8, rust: 0.42, gloss: 0.58 });
  const shell = new THREE.Mesh(bodyGeometry(S, { stations: M.physical ? 70 : 44, ring: M.physical ? 44 : 28 }), [paintM, M.glass]); shell.castShadow = true; shell.receiveShadow = true; body.add(shell);
  const add = (geos, mat, shadow = true) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = shadow; m.receiveShadow = true; body.add(m); return m; };
  const L = S.len, zt = (t) => -L / 2 + t * L, yt = (t) => lerpK(S.top, t);
  // the louvred fastback: a frame and nine bright slats with dark gaps between
  const sl = [], fr = [], t0 = 0.64, t1 = 0.885, ang = Math.atan2(yt(t0) - yt(t1), zt(t1) - zt(t0));
  for (let i = 0; i < 7; i++) { const t = t0 + (i + 0.5) / 7 * (t1 - t0); sl.push(box(1.0, 0.03, 0.17, 0, yt(t) + 0.05, zt(t), -ang * 0.35)); }
  const tm = (t0 + t1) / 2, len = Math.hypot(yt(t0) - yt(t1), zt(t1) - zt(t0));
  fr.push(box(0.05, 0.05, len + 0.06, -0.53, yt(tm) + 0.035, zt(tm), ang), box(0.05, 0.05, len + 0.06, 0.53, yt(tm) + 0.035, zt(tm), ang), box(1.1, 0.05, 0.05, 0, yt(t0) + 0.035, zt(t0)), box(1.1, 0.05, 0.05, 0, yt(t1) + 0.035, zt(t1)));
  add([box(1.0, 0.012, len, 0, yt(tm) + 0.015, zt(tm), ang)], M.soot, false);
  const slatM = rustyPaint(M, [150, 128, 100], { seed: 12, rust: 0.45, gloss: 0.88, metal: 0 }); add(sl, slatM); for (const dx of [-0.17, 0.17]) fr.push(box(0.03, 0.05, len, dx, yt(tm) + 0.06, zt(tm), ang)); add(fr, slatM);
  // rear: round tail lights in chrome rings, a wide bumper on two brackets, four exhausts in a row underneath
  const tails = add([cyl(0.12, 0.04, -0.7, 0.9, L / 2 + 0.02, "z", 28), cyl(0.12, 0.04, 0.7, 0.9, L / 2 + 0.02, "z", 28)], M.tail, false);
  const ring = new THREE.TorusGeometry(0.13, 0.016, 8, 28);
  add([ring.clone().translate(-0.7, 0.9, L / 2 + 0.03), ring.clone().translate(0.7, 0.9, L / 2 + 0.03)], M.chrome);
  const bumpM = rustyPaint(M, [184, 160, 126], { seed: 21, rust: 0.47, gloss: 0.5, grime: 1 });
  add([box(2.12, 0.16, 0.22, 0, 0.62, L / 2 + 0.14), box(2.04, 0.05, 0.26, 0, 0.53, L / 2 + 0.13), cyl(0.08, 0.22, -1.06, 0.62, L / 2 + 0.14, "z", 12), cyl(0.08, 0.22, 1.06, 0.62, L / 2 + 0.14, "z", 12),
    box(0.07, 0.36, 0.06, -0.48, 0.59, L / 2 + 0.26), box(0.07, 0.36, 0.06, 0.48, 0.59, L / 2 + 0.26),
    box(1.96, 0.16, 0.18, 0, 0.6, -L / 2 - 0.1), box(0.08, 0.28, 0.1, -0.45, 0.62, -L / 2 - 0.2), box(0.08, 0.28, 0.1, 0.45, 0.62, -L / 2 - 0.2)], bumpM);
  const ex = [-0.34, -0.115, 0.115, 0.34];
  add(ex.map((x) => cyl(0.092, 0.3, x, 0.43, L / 2 + 0.2, "z", 18)), M.chrome);
  add(ex.map((x) => cyl(0.07, 0.02, x, 0.43, L / 2 + 0.35, "z", 14)), M.soot, false);
  // the blower: a chrome block through the hood with twin rounded scoops
  add([box(0.34, 0.2, 0.42, 0, yt(0.2) + 0.08, zt(0.2)), box(0.3, 0.06, 0.3, 0, yt(0.2) + 0.21, zt(0.2)), cyl(0.12, 0.42, 0, yt(0.2) + 0.33, zt(0.2) + 0.02, "x", 18), new THREE.SphereGeometry(0.12, 14, 10).translate(-0.21, yt(0.2) + 0.33, zt(0.2) + 0.02), new THREE.SphereGeometry(0.12, 14, 10).translate(0.21, yt(0.2) + 0.33, zt(0.2) + 0.02)], M.chrome);
  // roll cage: rails along the roof edges down to the deck, and a hoop over the rear window
  const rail = (sd) => [tube([sd * 0.66, yt(0.38) + 0.02, zt(0.38)], [sd * 0.6, yt(0.47) + 0.05, zt(0.47)], 0.028), tube([sd * 0.6, yt(0.47) + 0.05, zt(0.47)], [sd * 0.6, yt(0.6) + 0.05, zt(0.6)], 0.028), tube([sd * 0.6, yt(0.6) + 0.05, zt(0.6)], [sd * 0.64, yt(0.9) + 0.05, zt(0.9)], 0.03), tube([sd * 0.64, yt(0.9) + 0.05, zt(0.9)], [sd * 0.66, yt(0.955) + 0.01, zt(0.955)], 0.03), box(0.12, 0.02, 0.14, sd * 0.66, yt(0.955), zt(0.955))];
  const cageM = rustyPaint(M, [170, 150, 118], { seed: 27, rust: 0.5, gloss: 0.5 }); add([...rail(-1), ...rail(1)], cageM); add([tube([-0.62, yt(0.6) + 0.05, zt(0.6)], [0.62, yt(0.6) + 0.05, zt(0.6)], 0.035)], M.soot);
  // underneath: skid plate, mud flaps behind the wheels
  add([box(1.5, 0.06, 3.6, 0, 0.5, 0), box(0.38, 0.3, 0.02, -1.0, 0.45, 1.85), box(0.38, 0.3, 0.02, 1.0, 0.45, 1.85)], M.soot);
  const flames = [];
  { const gH = new THREE.PlaneGeometry(0.34, 3.1); gH.rotateX(-Math.PI / 2); const gV = gH.clone().rotateZ(Math.PI / 2);   // two crossed cards per pipe
    for (const x of ex) for (const g of [gH, gV]) { const f = new THREE.Mesh(g, M.flame); f.position.set(x, 0.41, L / 2 + 0.22 + 1.55); f.renderOrder = 4; body.add(f); flames.push(f); } }
  const flagMesh = addFlag(body, M, { x: -0.8, z: 1.78, h: 3.05, col: [150, 16, 22], seed: 3, size: [1.4, 0.95], wood: true });
  const W = wheels(G, S, M, { w: 0.5, rimMat: M.chrome });
  const keep = new Set([...flames, flagMesh]); body.children.forEach((o) => { if (o.material === M.cage || o.material === M.steel || (o.material && o.material.color && o.material.color.getHex() === 0x6a4630)) keep.add(o); });   // the flag and its pole stay
  const upgrade = () => {
    const slots = { paint: paintM, glass: M.glass, slat: slatM, cage: cageM, bumper: bumpM, chrome: M.chrome, steel: bumpM, soot: M.soot, tail: M.tail, lamp: M.head, tire: M.tire, rim: M.chrome };
    for (const o of body.children.slice()) if (!keep.has(o)) body.remove(o);
    const src = RJ.getObjectByName("body"), wsrc = RJ.getObjectByName("wheel");
    for (const m of src.children) { const o = new THREE.Mesh(m.geometry, slots[m.material.name] || M.steel); o.castShadow = m.material.name !== "tail" && m.material.name !== "lamp"; o.receiveShadow = true; body.add(o); }
    for (const w of W) { w.spin.clear(); for (const m of wsrc.children) { const o = new THREE.Mesh(m.geometry, slots[m.material.name] || M.steel); o.castShadow = true; w.spin.add(o); } }
  };
  if (RJ) upgrade(); else rjWait.push(upgrade);
  return { group: G, body, wheels: W, flames, tails, flag: flagMesh, S, paint: paintM };
}

// ---------- rivals ----------
function rivalTruck(M, col, seed) {   // an armoured six-plate truck with spikes and a ram
  const S = { wheels: [-1.55, 1.5], track: 1.02, r: 0.52, len: 5 }, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const p = rustyPaint(M, PAINTS[col], { seed: seed + 9, rust: 0.62, gloss: 0.6 });
  const add = (geos, mat) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = true; m.receiveShadow = true; body.add(m); return m; };
  add([box(2.0, 0.7, 4.8, 0, 1.08, 0), box(1.84, 0.62, 1.9, 0, 1.74, 0.2), box(1.7, 0.4, 1.1, 0, 1.6, -1.6, 0.35), box(2.06, 0.12, 1.2, 0, 1.44, -1.7), box(2.06, 0.1, 4.6, 0, 0.78, 0)], p);
  add([box(1.5, 0.08, 0.5, 0, 1.78, -0.72, -0.9), box(0.06, 0.36, 1.5, -0.93, 1.78, 0.25), box(0.06, 0.36, 1.5, 0.93, 1.78, 0.25)], M.glass);
  const sp = [];
  for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) { const g = new THREE.ConeGeometry(0.07, 0.42, 6); g.rotateZ(-sd * Math.PI / 2); g.translate(sd * 1.2, 1.06, -2 + i * 0.66); sp.push(g); }
  for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(0.08, 0.5, 6); g.rotateX(-Math.PI / 2); g.translate(-0.8 + i * 0.4, 0.95, -2.75); sp.push(g); }
  sp.push(box(2.1, 0.5, 0.18, 0, 0.95, -2.55), box(2.0, 0.08, 0.08, 0, 2.1, 0.2), cyl(0.5, 0.3, 0, 2.18, 1.3, "y", 20));
  add(sp, M.steel);
  add([cyl(0.5, 0.32, 0, 2.18, 1.3, "y", 20)], M.tire);
  add([box(0.4, 0.12, 0.03, -0.6, 1.2, -2.66), box(0.4, 0.12, 0.03, 0.6, 1.2, -2.66)], M.head);
  const tails = add([box(0.3, 0.14, 0.03, -0.8, 1.2, 2.41), box(0.3, 0.14, 0.03, 0.8, 1.2, 2.41)], M.tail);
  addFlag(body, M, { x: 0.9, z: 1.9, h: 3.4, col: col === 5 ? [210, 196, 160] : [140, 20, 20], seed: seed + 2, size: [1.1, 0.7] });
  return { group: G, body, wheels: wheels(G, S, M, { w: 0.48 }), tails, exhaust: [[-0.8, 0.6, 2.4], [0.8, 0.6, 2.4]], S };
}
function rivalRod(M, col, seed) {    // a hot rod: long nose, exposed engine with a chrome blower, fat rear wheels
  const S = { wheels: [-1.55, 1.25], track: 0.9, r: 0.4, len: 4.2 }, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const p = rustyPaint(M, PAINTS[col], { seed: seed + 4, rust: 0.38, gloss: 0.3 });
  const add = (geos, mat) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = true; m.receiveShadow = true; body.add(m); return m; };
  add([box(0.9, 0.5, 2.0, 0, 0.92, -0.85), box(1.5, 0.62, 1.9, 0, 1.05, 0.95), box(1.4, 0.5, 1.1, 0, 1.58, 0.85), box(1.62, 0.1, 0.9, -0, 1.12, 1.6), box(0.5, 0.08, 1.0, -0.78, 0.82, 0.0), box(0.5, 0.08, 1.0, 0.78, 0.82, 0.0)], p);
  add([box(1.3, 0.34, 0.06, 0, 1.55, 0.3, -0.3), box(0.06, 0.32, 0.8, -0.7, 1.6, 0.85), box(0.06, 0.32, 0.8, 0.7, 1.6, 0.85)], M.glass);
  add([box(0.7, 0.4, 0.9, 0, 1.3, -1.05), box(0.5, 0.3, 0.5, 0, 1.62, -1.05), box(0.6, 0.1, 0.3, 0, 1.8, -1.05), box(0.62, 0.5, 0.08, 0, 0.98, -1.92)], M.chrome);
  const pipes = []; for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) pipes.push(tube([sd * 0.38, 1.12, -1.4 + i * 0.22], [sd * 0.75, 0.75, -1.2 + i * 0.22], 0.035));
  for (const sd of [-1, 1]) pipes.push(tube([sd * 0.75, 0.75, -0.6], [sd * 0.75, 0.7, 1.9], 0.07));
  add(pipes, M.chrome);
  add([box(0.14, 0.14, 0.03, -0.35, 1.1, -1.96), box(0.14, 0.14, 0.03, 0.35, 1.1, -1.96)], M.head);
  const tails = add([cyl(0.08, 0.04, -0.55, 1.05, 1.92, "z", 14), cyl(0.08, 0.04, 0.55, 1.05, 1.92, "z", 14)], M.tail);
  addFlag(body, M, { x: -0.7, z: 1.6, h: 3.0, col: [170, 30, 24], seed: seed + 3, size: [1.0, 0.65] });
  return { group: G, body, wheels: wheels(G, S, M, { rearScale: 1.25, w: 0.4, rimMat: M.chrome }), tails, exhaust: [[-0.75, 0.7, 1.95], [0.75, 0.7, 1.95]], S };
}
function rivalCoupe(M, col, seed) {   // a low wide fastback on fat tyres
  const S = SHAPES.coupe, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const p = rustyPaint(M, PAINTS[col], { seed: seed + 7, rust: col === 2 ? 0.3 : 0.45, gloss: col === 2 ? 0.28 : 0.4 });
  const shell = new THREE.Mesh(bodyGeometry(S, { stations: 34, ring: 22 }), [p, M.glass]); shell.castShadow = true; shell.receiveShadow = true; body.add(shell);
  const add = (geos, mat) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = true; body.add(m); return m; };
  add([box(1.75, 0.16, 0.2, 0, 0.56, -2.22), box(1.75, 0.16, 0.2, 0, 0.58, 2.22), box(1.6, 0.05, 0.36, 0, 1.0, 2.0, -0.2), box(0.05, 0.16, 0.2, -0.7, 0.94, 2.0), box(0.05, 0.16, 0.2, 0.7, 0.94, 2.0)], M.soot);
  add([box(0.4, 0.06, 0.03, -0.55, 0.72, -2.26), box(0.4, 0.06, 0.03, 0.55, 0.72, -2.26)], M.head);
  const tails = add([box(1.5, 0.07, 0.03, 0, 0.8, 2.26)], M.tail);
  addFlag(body, M, { x: 0.78, z: 1.7, h: 2.6, col: col === 2 ? [20, 20, 22] : [150, 24, 20], seed: seed + 5, size: [1.0, 0.62] });
  return { group: G, body, wheels: wheels(G, S, M, { w: 0.46 }), tails, exhaust: [[-0.4, 0.45, 2.3], [0.4, 0.45, 2.3]], S };
}
function rivalPickup(M, col, seed) {  // a long-bed pickup with a bull bar and a roof light bar
  const S = SHAPES.pickup, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const p = rustyPaint(M, PAINTS[col], { seed: seed + 11, rust: 0.58, gloss: 0.55 });
  const shell = new THREE.Mesh(bodyGeometry(S, { stations: 34, ring: 22 }), [p, M.glass]); shell.castShadow = true; shell.receiveShadow = true; body.add(shell);
  const add = (geos, mat) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = true; body.add(m); return m; };
  add([box(1.7, 0.08, 2.1, 0, 1.32, 1.35)], M.soot);   // the bed floor
  add([tube([-0.9, 0.8, -2.65], [-0.9, 1.45, -2.65], 0.05), tube([0.9, 0.8, -2.65], [0.9, 1.45, -2.65], 0.05), tube([-0.9, 1.45, -2.65], [0.9, 1.45, -2.65], 0.05), tube([-0.9, 1.1, -2.65], [0.9, 1.1, -2.65], 0.05),
    tube([-0.85, 1.94, -0.2], [0.85, 1.94, -0.2], 0.04), tube([-0.8, 1.32, 2.2], [-0.8, 1.85, 1.0], 0.04), tube([0.8, 1.32, 2.2], [0.8, 1.85, 1.0], 0.04), tube([-0.8, 1.85, 1.0], [0.8, 1.85, 1.0], 0.04)], M.steel);
  add([box(1.4, 0.13, 0.1, 0, 2.04, -0.2)], M.soot);
  const lights = add([box(0.18, 0.1, 0.03, -0.5, 2.04, -0.26), box(0.18, 0.1, 0.03, -0.17, 2.04, -0.26), box(0.18, 0.1, 0.03, 0.17, 2.04, -0.26), box(0.18, 0.1, 0.03, 0.5, 2.04, -0.26), box(0.3, 0.08, 0.03, -0.6, 1.18, -2.52), box(0.3, 0.08, 0.03, 0.6, 1.18, -2.52)], M.head);
  void lights;
  const tails = add([box(0.14, 0.32, 0.03, -0.85, 1.12, 2.52), box(0.14, 0.32, 0.03, 0.85, 1.12, 2.52)], M.tail);
  addFlag(body, M, { x: -0.8, z: 2.2, h: 3.1, col: [160, 26, 22], seed: seed + 6, size: [1.1, 0.7] });
  return { group: G, body, wheels: wheels(G, S, M, { w: 0.46 }), tails, exhaust: [[0.6, 0.6, 2.5]], S };
}
function rivalBuggy(M, col, seed) {   // a tube-frame sand buggy: a small tub, an open cage, a rear engine
  const S = { wheels: [-1.35, 1.25], track: 0.95, r: 0.44, len: 3.6 }, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const p = rustyPaint(M, PAINTS[col], { seed: seed + 13, rust: 0.3, gloss: 0.35 });
  const add = (geos, mat) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = true; m.receiveShadow = true; body.add(m); return m; };
  add([box(1.3, 0.36, 2.4, 0, 0.82, -0.2), box(1.1, 0.24, 0.9, 0, 0.98, -1.2, 0.25), box(0.9, 0.5, 0.9, 0, 1.08, 1.25)], p);
  const t = []; const pts = [[-0.62, 1.0, -0.9], [0.62, 1.0, -0.9], [-0.55, 1.75, -0.2], [0.55, 1.75, -0.2], [-0.55, 1.75, 0.55], [0.55, 1.75, 0.55], [-0.62, 1.0, 1.4], [0.62, 1.0, 1.4]];
  const L = (a, b) => t.push(tube(pts[a], pts[b], 0.04));
  L(0, 2); L(1, 3); L(2, 3); L(2, 4); L(3, 5); L(4, 5); L(4, 6); L(5, 7); L(6, 7); L(0, 1);
  t.push(tube([-0.6, 0.85, -1.9], [0.6, 0.85, -1.9], 0.05), tube([-0.6, 0.85, -1.9], [-0.62, 1.0, -0.9], 0.04), tube([0.6, 0.85, -1.9], [0.62, 1.0, -0.9], 0.04));
  add(t, M.steel);
  add([box(0.6, 0.3, 0.5, 0, 1.38, 1.3), cyl(0.06, 0.6, -0.25, 1.4, 1.75, "z"), cyl(0.06, 0.6, 0.25, 1.4, 1.75, "z")], M.chrome);
  add([box(0.16, 0.16, 0.03, -0.42, 1.0, -1.95), box(0.16, 0.16, 0.03, 0.42, 1.0, -1.95)], M.head);
  const tails = add([box(0.12, 0.1, 0.03, -0.45, 1.2, 1.72), box(0.12, 0.1, 0.03, 0.45, 1.2, 1.72)], M.tail);
  addFlag(body, M, { x: 0.6, z: 1.4, h: 3.0, col: [180, 40, 20], seed: seed + 8, size: [0.95, 0.6] });
  return { group: G, body, wheels: wheels(G, S, M, { rearScale: 1.12, w: 0.42 }), tails, exhaust: [[-0.25, 1.4, 2.05], [0.25, 1.4, 2.05]], S };
}
export function rival(M, kind, col, seed = 1) {
  const f = kind === "truck" ? rivalTruck : kind === "rod" ? rivalRod : kind === "coupe" ? rivalCoupe : kind === "pickup" ? rivalPickup : rivalBuggy;
  return f(M, col, seed);
}
