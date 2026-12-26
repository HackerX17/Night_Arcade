// Faultline Run cars, modelled in code. The player's Kestrel GT is an original mid-engine coupe: a low nose, a glass
// canopy that wraps round, wide rear haunches with intakes, a ducktail wing and a full-width tail light.
// Traffic (sedan, hatch, van) uses the same lofting with other proportions. Cars face -z, x is right, y up.
import * as THREE from "three";
import { merge } from "../../hq/kit/hq.js";

const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerpK = (keys, t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i], u = (t - t0) / (t1 - t0), s = u * u * (3 - 2 * u); return v0 + (v1 - v0) * s; } return keys[keys.length - 1][1]; };

export const SHAPES = {
  kestrel: { len: 4.55, bottom: 0.2, shoulder: 0.8, glass: [0.27, 0.8], tumble: 0.42, n: [[0, 3.4], [0.45, 2.7], [0.8, 3.2], [1, 5]], roof: 0.08, wheels: [-1.42, 1.36], track: 0.87, r: 0.35, notch: 0.62,
    hw: [[0, 0.8], [0.12, 0.95], [0.3, 0.97], [0.55, 0.94], [0.75, 1.03], [0.92, 1.0], [1, 0.93]],
    top: [[0, 0.56], [0.06, 0.66], [0.25, 0.79], [0.33, 0.86], [0.46, 1.13], [0.6, 1.15], [0.78, 1.0], [0.92, 0.97], [1, 0.9]] },
  sedan: { len: 4.7, bottom: 0.28, shoulder: 0.95, glass: [0.3, 0.74], tumble: 0.3, n: [[0, 3.6], [0.5, 3.2], [1, 4.4]], roof: 0.07, wheels: [-1.45, 1.35], track: 0.82, r: 0.33, notch: 0.68,
    hw: [[0, 0.82], [0.1, 0.9], [0.5, 0.92], [0.9, 0.9], [1, 0.84]],
    top: [[0, 0.75], [0.08, 0.86], [0.28, 0.95], [0.38, 1.42], [0.62, 1.45], [0.76, 1.08], [0.92, 1.02], [1, 0.95]] },
  hatch: { len: 4.0, bottom: 0.28, shoulder: 0.95, glass: [0.32, 0.92], tumble: 0.28, n: [[0, 3.6], [0.5, 3.2], [1, 4.6]], roof: 0.07, wheels: [-1.28, 1.22], track: 0.8, r: 0.31, notch: 0.66,
    hw: [[0, 0.8], [0.1, 0.88], [0.5, 0.9], [0.95, 0.88], [1, 0.84]],
    top: [[0, 0.75], [0.1, 0.88], [0.3, 0.98], [0.42, 1.45], [0.85, 1.42], [0.97, 1.2], [1, 0.95]] },
  van: { len: 5.1, bottom: 0.32, shoulder: 1.25, glass: [0.08, 0.3], tumble: 0.08, n: [[0, 5], [1, 6]], roof: 0.12, wheels: [-1.65, 1.6], track: 0.88, r: 0.36, notch: 0.74,
    hw: [[0, 0.9], [0.08, 0.98], [1, 0.98]],
    top: [[0, 0.95], [0.08, 1.2], [0.2, 1.95], [0.3, 2.05], [1, 2.05]] },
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
      x *= 1 - S.tumble * sst(S.shoulder, top + 0.02, y) * (inCab ? 1 : 0.35);       // the cabin narrows toward the roof
      x *= 1 - 0.16 * wheelNear * (1 - sst(S.notch - 0.08, S.notch + 0.04, y));        // wheel arches: the lower flank tucks in
      pos.push(x, y, z); uv.push(j / M, t);
    }
  }
  const W = M + 1;
  for (let i = 0; i < stations; i++) for (let j = 0; j < M; j++) {
    const a = i * W + j, b = a + 1, c = a + W, d = c + 1, t = (i + 0.5) / stations, y = (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2;
    const top = Math.min(tops[i], tops[i + 1]);
    const glass = t > S.glass[0] && t < S.glass[1] && y > S.shoulder + 0.03 && y < top - S.roof;   // a painted roof band stays above the glass
    (glass ? idx1 : idx0).push(a, c, b, b, c, d);
  }
  // end caps (nose and tail)
  const capAt = (i, flip) => { const cIdx = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < M; j++) { cx += pos[(i * W + j) * 3]; cy += pos[(i * W + j) * 3 + 1]; cz += pos[(i * W + j) * 3 + 2]; }
    pos.push(cx / M, cy / M, cz / M); uv.push(0.5, i ? 1 : 0); for (let j = 0; j < M; j++) { const a = i * W + j, b = a + 1; if (flip) idx0.push(cIdx, a, b); else idx0.push(cIdx, b, a); } };
  capAt(0, false); capAt(stations, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...idx0, ...idx1]); g.addGroup(0, idx0.length, 0); g.addGroup(idx0.length, idx1.length, 1);
  g.computeVertexNormals(); return g;
}

function wheelGeos(S, { spokes = 5, sport = false } = {}) {
  const tires = [], rims = [], calipers = [];
  for (const wz of S.wheels) for (const sd of [-1, 1]) {
    const tire = new THREE.CylinderGeometry(S.r, S.r, sport ? 0.3 : 0.24, 28, 1, false); tire.rotateZ(Math.PI / 2); tire.translate(sd * S.track, S.r, wz); tires.push(tire);
    const hub = new THREE.CylinderGeometry(S.r * 0.72, S.r * 0.72, 0.04, 24); hub.rotateZ(Math.PI / 2); hub.translate(sd * (S.track + (sport ? 0.14 : 0.11)), S.r, wz); rims.push(hub);
    for (let k = 0; k < spokes; k++) { const sp = new THREE.BoxGeometry(0.035, S.r * 1.32, sport ? 0.055 : 0.07); sp.rotateX((k / spokes) * Math.PI); sp.translate(sd * (S.track + (sport ? 0.155 : 0.125)), S.r, wz); rims.push(sp); }
    if (sport) { const cal = new THREE.BoxGeometry(0.06, 0.16, 0.22); cal.translate(sd * (S.track + 0.08), S.r + 0.13, wz - 0.08 * Math.sign(wz)); calipers.push(cal); }
  }
  return { tires: merge(tires), rims: merge(rims), calipers: calipers.length ? merge(calipers) : null };
}

// a few shared materials
export function carMaterials(env) {
  const tire = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92, metalness: 0, envMap: env, envMapIntensity: 0.4 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.25, metalness: 0.95, envMap: env, envMapIntensity: 1.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.18, metalness: 1, envMap: env, envMapIntensity: 1.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.55, metalness: 0.2, envMap: env, envMapIntensity: 0.6 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x06080b, roughness: 0.04, metalness: 0.1, envMap: env, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.02 });
  const caliper = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.4, metalness: 0.3, envMap: env });
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.9).multiplyScalar(5) });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.04, 0.03).multiplyScalar(2.2) });
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.45, 0.02).multiplyScalar(3) });
  const exhaust = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.75, 1).multiplyScalar(4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  return { tire, rim, chrome, trim, glass, caliper, head, tail, amber, exhaust };
}
export function paint(color, env, { physical = true } = {}) {
  return physical
    ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 1.25 })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2, envMap: env, envMapIntensity: 1.1 });
}

// the player's car
export function kestrel(env, M, { physical = true } = {}) {
  const S = SHAPES.kestrel, G = new THREE.Group(), body = new THREE.Group(); G.add(body);
  const paintM = paint(0xffc000, env, { physical }); paintM.envMapIntensity = 1.6;
  const shell = new THREE.Mesh(bodyGeometry(S, { stations: physical ? 64 : 40, ring: physical ? 40 : 26 }), [paintM, M.glass]); shell.castShadow = true; body.add(shell);
  const part = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; body.add(m); return m; };
  part(new THREE.BoxGeometry(1.7, 0.05, 0.42), M.trim, 0, 0.22, -2.12);                // front splitter
  part(new THREE.BoxGeometry(1.6, 0.18, 0.5), M.trim, 0, 0.3, 2.12, 0.35);             // rear diffuser
  for (const sd of [-1, 1]) {
    part(new THREE.BoxGeometry(0.08, 0.1, 2.1), M.trim, sd * 0.84, 0.27, 0.0);          // side skirts
    part(new THREE.BoxGeometry(0.5, 0.045, 0.2), M.head, sd * 0.55, 0.6, -2.17, -0.35); // headlight blades
    part(new THREE.BoxGeometry(0.16, 0.12, 0.12), M.trim, sd * 0.3, 0.38, 2.26);        // exhausts
    part(new THREE.BoxGeometry(0.06, 0.04, 0.2), M.trim, sd * 0.83, 1.0, -0.55);        // mirrors
  }
  part(new THREE.BoxGeometry(1.78, 0.06, 0.06), M.tail, 0, 0.86, 2.27);                 // full-width tail light
  const brake = part(new THREE.BoxGeometry(0.36, 0.04, 0.03), M.tail, 0, 1.03, 1.3);  // third brake light
  const wing = part(new THREE.BoxGeometry(1.72, 0.035, 0.32), M.trim, 0, 1.05, 2.02, -0.12);
  for (const sd of [-1, 1]) part(new THREE.BoxGeometry(0.04, 0.12, 0.18), M.trim, sd * 0.7, 0.98, 2.02);
  const flames = []; for (const sd of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.9, 10, 1, true), M.exhaust.clone()); f.rotation.x = Math.PI / 2; f.position.set(sd * 0.3, 0.38, 2.75); body.add(f); flames.push(f); }
  const W = wheelGeos(S, { spokes: 7, sport: true }), wheels = new THREE.Group();
  const tires = new THREE.Mesh(W.tires, M.tire), rims = new THREE.Mesh(W.rims, M.rim), cal = new THREE.Mesh(W.calipers, M.caliper);
  tires.castShadow = true; wheels.add(tires, rims, cal); G.add(wheels);
  wing.userData.base = wing.position.y;
  return { group: G, body, paint: paintM, brake, flames, S, wheels };
}

// traffic: one shared body per kind, shared paints
const TRAFFIC_COLS = [0xd9dbdc, 0x9aa1a8, 0x1b1d21, 0x1f3550, 0x7a1a1d, 0x2f4434, 0xb8ad94, 0x4d5157];
export function trafficKit(env, M, { physical = false } = {}) {
  const kinds = {}; for (const k of ["sedan", "hatch", "van"]) { const S = SHAPES[k]; kinds[k] = { S, body: bodyGeometry(S, { stations: 30, ring: 22 }), W: wheelGeos(S, { spokes: 5 }) }; }
  const paints = TRAFFIC_COLS.map((c) => paint(c, env, { physical }));
  function make(kind, col) {
    const K = kinds[kind], S = K.S, G = new THREE.Group();
    const b = new THREE.Mesh(K.body, [paints[col % paints.length], M.glass]); b.castShadow = true; G.add(b);
    G.add(new THREE.Mesh(K.W.tires, M.tire), new THREE.Mesh(K.W.rims, M.chrome));
    const tl = new THREE.Mesh(new THREE.BoxGeometry(S.track * 1.9, 0.1, 0.05), M.tail); tl.position.set(0, S.shoulder - 0.05, S.len / 2 + 0.01); G.add(tl);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(S.track * 1.7, 0.09, 0.05), M.head); hl.position.set(0, S.shoulder - 0.15, -S.len / 2 - 0.01); hl.visible = false; G.add(hl);
    const hz = []; for (const z of [-1, 1]) for (const sd of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), M.amber); a.position.set(sd * S.track * 0.98, S.shoulder - 0.1, z * (S.len / 2 + 0.02)); G.add(a); hz.push(a); }
    G.userData = { kind, col, hz, hl, S };
    return G;
  }
  return { make, paints };
}
