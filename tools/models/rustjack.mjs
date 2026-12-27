// Builds mesa-rally/models/rustjack.glb: the detailed model of Mesa Rally's player car, the Rustjack (an original design: a
// lifted 70s-style muscle fastback gone feral). Geometry only, with named material slots; the game puts its own weathered
// paint, chrome and rust shaders on the slots when it loads the file, so the rust is still worked out in 3D on the car.
//   node --import <a loader that maps "three"> tools/models/rustjack.mjs [out.glb]
// Slots: paint, chrome, slat, bumper, cage, tire, rim, glass, tail, lamp, soot, steel, wood.
// Nodes: "body" (everything that rides on the springs) and "wheel" (one tyre and rim at the origin, axle along x).
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "../../hq/kit/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "../../hq/kit/addons/geometries/RoundedBoxGeometry.js";
import { GLTFExporter } from "./GLTFExporter.js";
import { SHAPES, bodyGeometry } from "../../mesa-rally/js/cars.js";
import * as fs from "node:fs";

const S = SHAPES.rustjack, L = S.len;
const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerpK = (keys, t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i], u = (t - t0) / (t1 - t0), s = u * u * (3 - 2 * u); return v0 + (v1 - v0) * s; } return keys[keys.length - 1][1]; };
const zt = (t) => -L / 2 + t * L, yt = (t) => lerpK(S.top, t);
// a point on the body's skin at station t and angle a (the same formula as bodyGeometry), pushed out by d along the normal
function skin(t, a, d = 0) {
  const z = zt(t), hw = lerpK(S.hw, t), top = lerpK(S.top, t), bot = S.bottom + (t < 0.05 ? (0.05 - t) * 2.4 : 0) + (t > 0.95 ? (t - 0.95) * 2.4 : 0);
  const mid = (top + bot) / 2, hh = (top - bot) / 2, n = lerpK(S.n, t), ca = Math.cos(a), sa = Math.sin(a);
  let x = hw * Math.sign(ca) * Math.abs(ca) ** (2 / n), y = mid + hh * Math.sign(sa) * Math.abs(sa) ** (2 / n);
  const inCab = t > S.glass[0] - 0.05 && t < S.glass[1] + 0.05;
  x *= 1 - S.tumble * sst(S.shoulder, top + 0.02, y) * (inCab ? 1 : 0.35);
  const wheelNear = Math.max(Math.exp(-(((z - S.wheels[0]) / (S.r * 1.25)) ** 2)), Math.exp(-(((z - S.wheels[1]) / (S.r * 1.25)) ** 2)));
  x *= 1 - 0.12 * wheelNear * (1 - sst(S.notch - 0.08, S.notch + 0.04, y));
  const p = new THREE.Vector3(x, y, z);
  if (d) { const e = 0.002, px = skin(t, a + e), pz = skin(Math.min(1, t + e), a); const nrm = new THREE.Vector3().subVectors(px, p).cross(new THREE.Vector3().subVectors(pz, p)).normalize(); if (nrm.dot(new THREE.Vector3(x, y - mid, 0)) < 0) nrm.negate(); p.addScaledVector(nrm, d); }
  return p;
}
// where the skin's top sits at station t for a given x (march the angle round until x matches)
function topAt(t, x) { let best = null, bd = 1e9; for (let i = 0; i <= 400; i++) { const a = (i / 400) * Math.PI; const p = skin(t, a); if (p.y < lerpK(S.top, t) - 0.5) continue; const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = p; } } return best; }

const parts = {}; const add = (slot, g) => { (parts[slot] = parts[slot] || []).push(g.index ? g.toNonIndexed() : g); };
const tubeAlong = (pts, r, seg = 10, closed = false, tub = 64) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, "catmullrom", 0.2), tub, r, seg, closed);
const bolt = (p, nrm, r = 0.014, h = 0.012) => { const g = new THREE.CylinderGeometry(r, r * 1.1, h, 6); g.translate(0, h / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm.clone().normalize())); g.translate(p.x, p.y, p.z); return g; };
const rbox = (w, h, d, r, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new RoundedBoxGeometry(w, h, d, 3, r); if (rx || ry || rz) g.rotateX(rx).rotateY(ry).rotateZ(rz); g.translate(x, y, z); return g; };
const cylG = (r, h, x, y, z, axis = "y", seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, h, seg); if (axis === "x") g.rotateZ(Math.PI / 2); if (axis === "z") g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
const lathe = (prof, seg = 32) => new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg);

// ---------- the body shell, smooth ----------
{ const g = bodyGeometry(S, { stations: 120, ring: 64 }); const pos = g.attributes.position, idx = g.index.array, gr = g.groups;
  const sub = (from, count) => { const o = new THREE.BufferGeometry(); const P = new Float32Array(count * 3); for (let i = 0; i < count; i++) { const k = idx[from + i]; P[i * 3] = pos.getX(k); P[i * 3 + 1] = pos.getY(k); P[i * 3 + 2] = pos.getZ(k); } o.setAttribute("position", new THREE.BufferAttribute(P, 3)); o.computeVertexNormals(); return o; };
  add("paint", sub(gr[0].start, gr[0].count)); add("glass", sub(gr[1].start, gr[1].count)); }

// ---------- panel seams: thin dark grooves where the panels meet ----------
const seam = (pts) => add("soot", tubeAlong(pts, 0.0065, 5, false, Math.max(8, pts.length * 3)));
{ // the trunk lid: an outline on the rear deck, behind the louvres
  const ta = 0.9, tb = 0.985, xw = 0.62, n = 16, ring = [];
  for (let i = 0; i <= n; i++) ring.push(topAt(ta + (tb - ta) * i / n, -xw).add(new THREE.Vector3(0, 0.004, 0)));
  for (let i = 0; i <= n; i++) ring.push(topAt(tb, -xw + 2 * xw * i / n).add(new THREE.Vector3(0, 0.004, 0)));
  for (let i = n; i >= 0; i--) ring.push(topAt(ta + (tb - ta) * i / n, xw).add(new THREE.Vector3(0, 0.004, 0)));
  for (let i = n; i >= 0; i--) ring.push(topAt(ta, -xw + 2 * xw * i / n).add(new THREE.Vector3(0, 0.004, 0)));
  seam(ring);
  // the tail panel: a seam across under the deck lip, and the plate recess between the lights
  const zR = L / 2 + 0.006, yS = S.bottom + 0.48;
  seam([new THREE.Vector3(-0.98, yS, zR - 0.02), new THREE.Vector3(-0.5, yS, zR), new THREE.Vector3(0.5, yS, zR), new THREE.Vector3(0.98, yS, zR - 0.02)]);
  for (const sx of [-0.4, 0.4]) seam([new THREE.Vector3(sx, yS - 0.02, zR), new THREE.Vector3(sx, S.bottom + 0.14, zR)]);
  // door shuts and the quarter panels
  for (const sd of [-1, 1]) for (const t of [0.37, 0.6]) { const pts = []; for (let k = 0; k <= 10; k++) { const a = sd > 0 ? -Math.PI / 2 + 0.25 + k * 0.1 : Math.PI * 1.5 - 0.25 - k * 0.1; pts.push(skin(t, a, 0.004)); } seam(pts); }
}
// the plate recess itself: a shallow darker panel (soot slot reads as shadow) and a mounting plate
add("paint", rbox(0.42, 0.2, 0.012, 0.01, 0, S.bottom + 0.26, L / 2 + 0.008));

// ---------- fender flares round the wheel arches ----------
for (const z of S.wheels) for (const sd of [-1, 1]) {
  const r = S.r + 0.08, pts = []; const t = (z + L / 2) / L;
  for (let k = 0; k <= 18; k++) { const th = Math.PI * (k / 18); const zz = z + Math.cos(th) * r, yy = S.r + Math.sin(th) * r * 0.92; const tt = (zz + L / 2) / L; const hw = lerpK(S.hw, Math.max(0, Math.min(1, tt))); pts.push(new THREE.Vector3(sd * (hw + 0.01), yy, zz)); }
  void t; add("paint", tubeAlong(pts, 0.045, 8, false, 40));
}

// ---------- the louvred fastback ----------
{ const t0 = 0.64, t1 = 0.885, ang = Math.atan2(yt(t0) - yt(t1), zt(t1) - zt(t0)), tm = (t0 + t1) / 2, len = Math.hypot(yt(t0) - yt(t1), zt(t1) - zt(t0));
  const up = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang)), along = new THREE.Vector3(0, -Math.sin(ang), Math.cos(ang)), c = new THREE.Vector3(0, yt(tm) + 0.04, zt(tm));
  const at = (x, v, h = 0) => c.clone().add(new THREE.Vector3(x, 0, 0)).addScaledVector(along, v).addScaledVector(up, h);
  const W = 1.24, H = len + 0.1, rc = 0.08, fr = [];      // the frame: a rounded rectangle tube
  for (let i = 0; i < 4; i++) { const cx = (i === 0 || i === 3 ? -1 : 1) * (W / 2 - rc), cv = (i < 2 ? -1 : 1) * (H / 2 - rc), a0 = [Math.PI, 1.5 * Math.PI, 0, 0.5 * Math.PI][i];
    for (let k = 0; k <= 6; k++) { const a = a0 + (k / 6) * Math.PI / 2; fr.push(at(cx + Math.cos(a) * rc, cv + Math.sin(a) * rc)); } }
  // order the corners round the rectangle
  const order = [...fr.slice(0, 7), ...fr.slice(7, 14), ...fr.slice(14, 21), ...fr.slice(21, 28)];
  add("slat", tubeAlong(order, 0.036, 8, true, 120));
  const plate = new THREE.BoxGeometry(W - 0.04, 0.012, H - 0.04); plate.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ang)); plate.translate(c.x, c.y - 0.01, c.z); add("soot", plate);
  for (let i = 0; i < 8; i++) { const v = -H / 2 + 0.075 + i * (H - 0.15) / 7; const g = rbox(W - 0.09, 0.026, 0.115, 0.01, 0, 0, 0); g.rotateX(ang - 0.55); g.translate(...at(0, v, 0.03).toArray()); add("slat", g); }
  for (const x of [-0.19, 0.19]) { const g = rbox(0.014, 0.03, H - 0.06, 0.005, 0, 0, 0); g.rotateX(ang); g.translate(...at(x, 0, 0.012).toArray()); add("soot", g); }
  for (const [x, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) add("steel", bolt(at(x * (W / 2 - 0.02), v * (H / 2 - 0.02), 0.03), up, 0.016, 0.014));
}

// ---------- roll cage: bent tubes from the roof down to plates on the deck, a black hoop over the roof's rear edge ----------
{ for (const sd of [-1, 1]) {
    const pts = [skin(0.39, sd > 0 ? 0.35 : Math.PI - 0.35, 0.03), new THREE.Vector3(sd * 0.61, yt(0.47) + 0.06, zt(0.47)), new THREE.Vector3(sd * 0.6, yt(0.6) + 0.06, zt(0.6)), new THREE.Vector3(sd * 0.64, yt(0.8) + 0.06, zt(0.8)), new THREE.Vector3(sd * 0.66, yt(0.93) + 0.04, zt(0.93)), new THREE.Vector3(sd * 0.665, yt(0.955) + 0.012, zt(0.955))];
    add("cage", tubeAlong(pts, 0.03, 10, false, 80));
    const foot = new THREE.Vector3(sd * 0.665, yt(0.955) + 0.002, zt(0.955)); add("steel", cylG(0.07, 0.016, foot.x, foot.y, foot.z, "y", 18));
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.78; add("steel", bolt(new THREE.Vector3(foot.x + Math.cos(a) * 0.048, foot.y + 0.008, foot.z + Math.sin(a) * 0.048), new THREE.Vector3(0, 1, 0), 0.011, 0.012)); }
  }
  const hoop = []; for (let k = 0; k <= 16; k++) { const x = -0.64 + 1.28 * k / 16; const p = topAt(0.6, x); hoop.push(new THREE.Vector3(x, p.y + 0.05, zt(0.6))); }
  add("soot", tubeAlong(hoop, 0.036, 10, false, 60));
}

// ---------- rear: tail lights in chrome bezels, the bumper on straps, four big exhausts ----------
{ const zR = L / 2;
  for (const sx of [-0.68, 0.68]) { const y = S.bottom + 0.36;
    const bez = lathe([[0.125, 0], [0.16, 0], [0.17, 0.012], [0.165, 0.03], [0.143, 0.034], [0.137, 0.02]], 32); bez.rotateX(Math.PI / 2); bez.translate(sx, y, zR - 0.005); add("chrome", bez);
    const lens = new THREE.SphereGeometry(0.14, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.32); lens.rotateX(Math.PI / 2); lens.translate(sx, y, zR - 0.1); add("tail", lens);
    const hot = new THREE.CircleGeometry(0.045, 20); hot.translate(sx, y, zR + 0.032); add("tail", hot);
  }
  // the bumper: a rounded bar that wraps round the corners, extruded along its plan shape
  const prof = new THREE.Shape(); { const w = 0.12, h = 0.105, r = 0.04; prof.moveTo(-w + r, -h); prof.lineTo(w - r, -h); prof.quadraticCurveTo(w, -h, w, -h + r); prof.lineTo(w, h - r); prof.quadraticCurveTo(w, h, w - r, h); prof.lineTo(-w + r, h); prof.quadraticCurveTo(-w, h, -w, h - r); prof.lineTo(-w, -h + r); prof.quadraticCurveTo(-w, -h, -w + r, -h); }
  const yb = S.bottom + 0.06, zb = zR + 0.13, path = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.1, yb, zb - 0.32), new THREE.Vector3(-1.07, yb, zb - 0.06), new THREE.Vector3(-0.9, yb, zb), new THREE.Vector3(0, yb, zb + 0.01), new THREE.Vector3(0.9, yb, zb), new THREE.Vector3(1.07, yb, zb - 0.06), new THREE.Vector3(1.1, yb, zb - 0.32)], false, "catmullrom", 0.3);
  const bump = new THREE.ExtrudeGeometry(prof, { steps: 90, bevelEnabled: false, extrudePath: path }); add("bumper", bump);
  for (const sx of [-0.48, 0.48]) { add("steel", rbox(0.07, 0.34, 0.035, 0.008, sx, yb - 0.02, zb + 0.115)); for (const dy of [-0.1, 0.08]) add("steel", bolt(new THREE.Vector3(sx, yb + dy, zb + 0.13), new THREE.Vector3(0, 0, 1), 0.013, 0.012)); }
  for (let i = 0; i < 9; i++) add("steel", bolt(new THREE.Vector3(-0.9 + i * 0.225, yb + 0.06, zb + 0.105), new THREE.Vector3(0, 0, 1), 0.009, 0.008));
  // exhausts: thick-lipped chrome pipes with a dark bore
  for (const x of [-0.34, -0.115, 0.115, 0.34]) { const y = S.bottom - 0.15; const p = lathe([[0.085, -0.32], [0.092, -0.32], [0.092, -0.02], [0.11, 0], [0.11, 0.022], [0.078, 0.024], [0.074, -0.3]], 28); p.rotateX(Math.PI / 2); p.translate(x, y, zR + 0.2); add("chrome", p);
    const bore = new THREE.CircleGeometry(0.076, 20); bore.translate(x, y, zR + 0.205); add("soot", bore); }
  // the tank, the skid plate and the mud flaps
  add("soot", rbox(1.5, 0.06, 3.6, 0.02, 0, S.bottom - 0.06, 0)); add("soot", rbox(1.2, 0.22, 0.4, 0.04, 0, S.bottom - 0.04, zR - 0.45));
  for (const sx of [-1.0, 1.0]) add("soot", rbox(0.4, 0.32, 0.02, 0.01, sx, S.bottom - 0.11, S.wheels[1] + 0.48));
}

// ---------- the blower through the hood ----------
{ const t = 0.2, z = zt(t), y = yt(t);
  add("chrome", rbox(0.4, 0.2, 0.46, 0.03, 0, y + 0.08, z));
  for (let k = 0; k < 6; k++) add("chrome", rbox(0.42, 0.012, 0.03, 0.005, 0, y + 0.04 + k * 0.03, z + 0.24));    // fins on its back
  add("steel", rbox(0.34, 0.05, 0.36, 0.015, 0, y + 0.205, z));
  const cap = new THREE.CapsuleGeometry(0.115, 0.3, 8, 20); cap.rotateZ(Math.PI / 2); cap.translate(0, y + 0.33, z + 0.02); add("chrome", cap);
  for (const sx of [-0.16, 0.16]) for (const sz of [-0.16, 0.16]) add("steel", bolt(new THREE.Vector3(sx, y + 0.18, z + sz), new THREE.Vector3(0, 1, 0), 0.012, 0.012));
  add("soot", rbox(0.5, 0.02, 0.6, 0.01, 0, y + 0.005, z));   // the cut in the hood
}

// ---------- front: round headlamps, a grille, a push bar ----------
{ const zF = -L / 2;
  for (const sx of [-0.62, 0.62]) { const y = S.bottom + 0.36; const b = lathe([[0, 0], [0.11, 0], [0.12, 0.02], [0.105, 0.03]], 28); b.rotateX(-Math.PI / 2); b.translate(sx, y, zF + 0.02); add("chrome", b); const l = new THREE.CircleGeometry(0.095, 24); l.rotateY(Math.PI); l.translate(sx, y, zF - 0.012); add("lamp", l); }
  for (let k = 0; k < 6; k++) add("soot", rbox(0.7, 0.025, 0.03, 0.008, 0, S.bottom + 0.22 + k * 0.045, zF - 0.01));
  add("bumper", rbox(1.98, 0.16, 0.18, 0.05, 0, S.bottom + 0.06, zF - 0.1)); for (const sx of [-0.45, 0.45]) add("steel", rbox(0.08, 0.3, 0.1, 0.01, sx, S.bottom + 0.08, zF - 0.2));
}

// ---------- the flag pole's mount ----------
add("soot", rbox(0.12, 0.08, 0.12, 0.01, -0.8, S.bottom + 0.47, 1.78));

// ---------- the wheel: a lathed carcass with chevron tread and shoulder lugs, a beadlock rim ----------
const wheelParts = {}; const addW = (slot, g) => { (wheelParts[slot] = wheelParts[slot] || []).push(g.index ? g.toNonIndexed() : g); };
{ const r = S.r, w = 0.5, rr = 0.1, prof = [[r * 0.6, -w / 2]];
  for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + (k / 10) * Math.PI / 2; prof.push([r - 0.03 - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr]); }
  for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI / 2; prof.push([r - 0.03 - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr]); }
  prof.push([r * 0.6, w / 2]);
  const car = lathe(prof, 64); car.rotateZ(Math.PI / 2); addW("tire", car);
  // sidewall ribs
  for (const sd of [-1, 1]) for (const rad of [r * 0.72, r * 0.8]) { const t = new THREE.TorusGeometry(rad, 0.008, 6, 64); t.rotateY(Math.PI / 2); t.translate(sd * (w / 2 + 0.002), 0, 0); addW("tire", t); }
  // chevron tread: two blocks per pitch, angled to meet in a V, staggered left and right
  const N = 26;
  for (let k = 0; k < N; k++) for (const sd of [-1, 1]) {
    const th = (k + (sd > 0 ? 0.5 : 0)) / N * Math.PI * 2;
    const b = new RoundedBoxGeometry(w * 0.34, 0.05, (Math.PI * 2 * r / N) * 0.48, 2, 0.012); b.rotateY(sd * 0.42); b.translate(sd * w * 0.19, r - 0.028, 0); b.rotateX(th); addW("tire", b);
    const lug = new RoundedBoxGeometry(0.05, 0.11, 0.09, 2, 0.012); lug.translate(sd * (w / 2 - 0.015), r - 0.07, 0); lug.rotateX(th + 0.12); addW("tire", lug);
  }
  // the rim: a dished wheel with a beadlock ring and its bolts, and a hub
  const rim = lathe([[0, -0.2], [0.07, -0.2], [0.1, -0.17], [0.27, -0.16], [0.29, -0.2], [0.3, -0.2], [0.3, 0.2], [0.28, 0.2]], 48); rim.rotateZ(Math.PI / 2); addW("rim", rim);
  for (const sd of [-1, 1]) { const ring = new THREE.TorusGeometry(0.3, 0.022, 8, 48); ring.rotateY(Math.PI / 2); ring.translate(sd * 0.21, 0, 0); addW("rim", ring);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; addW("steel", bolt(new THREE.Vector3(sd * 0.225, Math.sin(a) * 0.3, Math.cos(a) * 0.3), new THREE.Vector3(sd, 0, 0), 0.011, 0.014)); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; addW("steel", bolt(new THREE.Vector3(sd * 0.2, Math.sin(a) * 0.05, Math.cos(a) * 0.05), new THREE.Vector3(sd, 0, 0), 0.012, 0.03)); } }
}

// ---------- assemble and write ----------
const mat = (name) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }); m.name = name; return m; };
const root = new THREE.Group(); root.name = "rustjack";
const body = new THREE.Group(); body.name = "body"; root.add(body);
const wheel = new THREE.Group(); wheel.name = "wheel"; root.add(wheel);
let tris = 0;
const build = (P, G) => { for (const [slot, list] of Object.entries(P)) { const clean = list.map((g) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", g.attributes.position); if (g.attributes.normal) o.setAttribute("normal", g.attributes.normal); else o.computeVertexNormals(); return o; });
  const g = mergeVertices(mergeGeometries(clean, false), 1e-4); tris += g.index.count / 3; const m = new THREE.Mesh(g, mat(slot)); m.name = slot; G.add(m); } };
build(parts, body); build(wheelParts, wheel);
const out = process.argv[2] || new URL("../../mesa-rally/models/rustjack.glb", import.meta.url).pathname;
const glb = await new GLTFExporter().parseAsync(root, { binary: true });
fs.mkdirSync(new URL(".", "file://" + out).pathname, { recursive: true }); fs.writeFileSync(out, Buffer.from(glb));
console.log("wrote", out, (glb.byteLength / 1024).toFixed(0) + " KB", Math.round(tris), "triangles");
