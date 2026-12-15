// Redline Nights HQ: the hero sports car, built in code (no model file). Front faces +z, 4.5 long. The game reads
// the wheel parts by name (WheelFrontL, WheelFrontLRim, ...BrakeDisc, ...BrakePad) to spin and steer them, and the
// materials by name: "Paint 1" takes the garage colour, "Paint 2" is the dark trim, Headlight, Brakelight and
// Signallight glow.
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { toCreasedNormals } from "../../kit/addons/utils/BufferGeometryUtils.js";
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WB = 1.38, WR = 0.34, TRACK = 0.8, ARCH = 0.41, FLOOR = 0.17;
// a side profile (z forward, y up) extruded across the car's width, then shaped: tapered in plan, pulled in at the
// top (tumblehome) and swelled over the wheels
function sideBody(outline, width, shape, bevel = 0.06) {
  const sh = new THREE.Shape(); outline(sh);
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - 2 * bevel, steps: 1, curveSegments: 18, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5 });
  g.translate(0, 0, -(width - 2 * bevel) / 2); g.rotateY(-Math.PI / 2);   // the shape's x becomes the car's z (front)
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.x *= shape(v.y, v.z); p.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const out = toCreasedNormals(g, 0.7); out.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2)); return out;
}
function arch(sh, c) {   // the cut-out over one wheel, running from rear to front along the bottom edge
  const a0 = Math.asin((FLOOR - WR) / ARCH);   // angle where the arch meets the floor line
  const n = 20; for (let i = 0; i <= n; i++) { const a = Math.PI - a0 + (i / n) * (-Math.PI + 2 * a0); sh.lineTo(c + Math.cos(a) * ARCH, WR + Math.sin(a) * ARCH); }
}
const lowerOutline = (sh) => {
  sh.moveTo(-2.2, 0.24); sh.lineTo(-WB - 0.4, FLOOR); arch(sh, -WB); sh.lineTo(WB - 0.4, FLOOR); arch(sh, WB); sh.lineTo(2.12, FLOOR + 0.03);
  sh.quadraticCurveTo(2.3, 0.22, 2.29, 0.4); sh.quadraticCurveTo(2.28, 0.55, 2.12, 0.62);
  sh.quadraticCurveTo(1.6, 0.72, 1.0, 0.8); sh.lineTo(0.9, 0.83); sh.quadraticCurveTo(-0.2, 0.86, -1.3, 0.9);
  sh.quadraticCurveTo(-1.9, 0.93, -2.18, 0.9); sh.quadraticCurveTo(-2.3, 0.86, -2.3, 0.7); sh.quadraticCurveTo(-2.29, 0.34, -2.2, 0.24);
};
const lowerShape = (y, z) => {
  const az = Math.abs(z);
  let k = 1 - 0.14 * sm(1.55, 2.3, az) - 0.07 * sm(0.55, 0.92, y);
  for (const c of [-WB, WB]) k += 0.03 * Math.exp(-(((z - c) / 0.55) ** 2)) * sm(0.92, 0.6, y);
  return k;
};
const glassOutline = (sh) => {
  sh.moveTo(1.02, 0.8); sh.quadraticCurveTo(0.55, 1.05, 0.22, 1.19); sh.quadraticCurveTo(-0.3, 1.25, -0.72, 1.2);
  sh.quadraticCurveTo(-1.25, 1.06, -1.62, 0.9); sh.lineTo(-1.5, 0.82); sh.lineTo(0.95, 0.76); sh.closePath();
};
const glassShape = (y, z) => 1 - 0.2 * sm(0.85, 1.25, y) - 0.05 * sm(0.5, 1.2, Math.abs(z + 0.25));
function wheelParts(key, x, z, mats, front) {
  const side = Math.sign(x), parts = [];
  // tyre: a lathe with a rounded shoulder, turned to roll about x
  const pr = [], r0 = 0.22, w = 0.25;
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; pr.push(new THREE.Vector2(WR - 0.045 + Math.cos(a) * 0.045, Math.sin(a) * (w / 2 - 0.02) * 1.0)); }
  pr.unshift(new THREE.Vector2(r0, -w / 2 + 0.02)); pr.push(new THREE.Vector2(r0, w / 2 - 0.02));
  const tyre = new THREE.LatheGeometry(pr, 48); tyre.rotateZ(Math.PI / 2);
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, WR, z); parts.push(m); return m; };
  add(tyre, mats.tyre, "Wheel" + key);
  // rim: a lip, a dished face and five split spokes, on the outer side
  const o = side * 0.05;
  const lip = new THREE.TorusGeometry(0.225, 0.016, 8, 48); lip.rotateY(Math.PI / 2); lip.translate(o + side * 0.04, 0, 0);
  const barrel = new THREE.CylinderGeometry(0.222, 0.222, 0.2, 40, 1, true); barrel.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.06, 0.07, 0.05, 24); hub.rotateZ(Math.PI / 2); hub.translate(o + side * 0.03, 0, 0);
  const geos = [lip, barrel, hub];
  for (let k = 0; k < 5; k++) for (const d of [-0.11, 0.11]) {
    const s = new THREE.BoxGeometry(0.03, 0.17, 0.03); s.translate(0, 0.13, 0); s.rotateZ(0); s.rotateX(k * 2 * Math.PI / 5 + d); s.translate(o + side * 0.025, 0, 0); geos.push(s);
  }
  const rimGeo = mergeSimple(geos); add(rimGeo, mats.rim, "Wheel" + key + "Rim");
  const disc = new THREE.CylinderGeometry(0.18, 0.18, 0.025, 40); disc.rotateZ(Math.PI / 2); disc.translate(side * 0.0, 0, 0); add(disc, mats.disc, "Wheel" + key + "BrakeDisc");
  // caliper: a block hugging the disc at the back, which turns with steering but doesn't spin
  const cal = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 16, 1, false, Math.PI * (front ? 0.95 : 0.95), Math.PI * 0.32); cal.rotateZ(Math.PI / 2); cal.translate(side * 0.02, 0, 0);
  add(cal, mats.caliper, "Wheel" + key + "BrakePad");
  return parts;
}
function mergeSimple(geos) {   // merge non-indexed position/normal geometries (all built here, so attributes match)
  const ps = [], ns = [];
  for (let g of geos) { g = g.index ? g.toNonIndexed() : g; ps.push(g.attributes.position.array); ns.push(g.attributes.normal.array); }
  const n = ps.reduce((a, b) => a + b.length, 0), P = new Float32Array(n), N = new Float32Array(n); let o = 0;
  ps.forEach((a, i) => { P.set(a, o); N.set(ns[i], o); o += a.length; });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n / 3 * 2), 2)); return g;
}
provide({
  "car_concept.gltf": () => {
    const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial(o), { name });
    const mats = {
      paint: Object.assign(new THREE.MeshPhysicalMaterial({ color: 0xff3de0, metalness: 0.75, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.03 }), { name: "Paint 1" }),
      trim: std("Paint 2", { color: 0x121218, metalness: 0.6, roughness: 0.35 }),
      glass: std("Glass", { color: 0x06080e, metalness: 0.9, roughness: 0.04 }),
      head: std("Headlight", { color: 0xe8eeff, roughness: 0.1 }), brake: std("Brakelight", { color: 0x400008, roughness: 0.2 }), signal: std("Signallight", { color: 0x5a3000, roughness: 0.2 }),
      chrome: std("Chrome", { color: 0xd8dce6, metalness: 1, roughness: 0.12 }), tyre: std("Tyre", { color: 0x111114, roughness: 0.85 }),
      rim: std("Rim", { color: 0x9aa0ae, metalness: 1, roughness: 0.22 }), disc: std("Disc", { color: 0x55585f, metalness: 0.9, roughness: 0.45 }),
      caliper: std("Caliper", { color: 0xd0102a, metalness: 0.3, roughness: 0.4 }),
    };
    const car = new THREE.Group(); car.name = "car";
    const mesh = (geo, mat, name, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); car.add(m); return m; };
    const W = 1.9;
    mesh(sideBody(lowerOutline, W, lowerShape, 0.07), mats.paint, "Body");
    mesh(sideBody(glassOutline, 1.5, glassShape, 0.05), mats.glass, "Greenhouse");
    // roof skin and pillars in paint over the glass
    const roofOutline = (sh) => { sh.moveTo(0.28, 1.19); sh.quadraticCurveTo(-0.25, 1.275, -0.78, 1.215); sh.lineTo(-0.74, 1.175); sh.quadraticCurveTo(-0.25, 1.235, 0.24, 1.155); sh.closePath(); };
    mesh(sideBody(roofOutline, 1.36, (y, z) => 1 - 0.18 * sm(0.85, 1.25, y), 0.03), mats.paint, "Roof");
    for (const s of [-1, 1]) {
      const strut = (a, b, r) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), 12);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = mesh(g, mats.paint, "Pillar"); m.position.set(...a).addScaledVector(d, 0.5); };
      strut([s * 0.7, 0.82, 0.98], [s * 0.6, 1.18, 0.26], 0.028);
      strut([s * 0.6, 1.19, -0.74], [s * 0.71, 0.88, -1.6], 0.034);
      // mirrors
      const arm = new THREE.BoxGeometry(0.14, 0.03, 0.05); mesh(arm, mats.trim, "MirrorArm", s * 0.82, 0.88, 0.68);
      const cap = new THREE.SphereGeometry(0.075, 20, 12); cap.scale(1, 0.65, 1.3); mesh(cap, mats.paint, "Mirror", s * 0.93, 0.92, 0.66);
      // lights: slim headlight blades, amber corners, a tail-light unit each side
      const hl = new THREE.CapsuleGeometry(0.035, 0.34, 4, 12); hl.rotateZ(Math.PI / 2); hl.rotateY(s * 0.35); mesh(hl, mats.head, "Headlight", s * 0.6, 0.6, 2.13);
      const dl = new THREE.BoxGeometry(0.3, 0.015, 0.02); dl.rotateY(s * 0.35); mesh(dl, mats.head, "DRL", s * 0.6, 0.55, 2.16);
      mesh(new THREE.BoxGeometry(0.09, 0.03, 0.03), mats.signal, "Signal", s * 0.84, 0.56, 2.02);
      const tl = new THREE.BoxGeometry(0.42, 0.07, 0.03); tl.rotateY(-s * 0.2); mesh(tl, mats.brake, "Taillight", s * 0.55, 0.74, -2.27);
      // side skirt, a door cut, an intake ahead of the rear wheel
      mesh(new THREE.BoxGeometry(0.05, 0.06, 1.75), mats.trim, "Skirt", s * 0.93, 0.22, 0);
      mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), mats.trim, "DoorCut", s * 0.955, 0.6, -0.52);
      const intake = new THREE.BoxGeometry(0.03, 0.16, 0.38); intake.rotateX(0.15); mesh(intake, mats.trim, "Intake", s * 0.93, 0.5, -0.8);
      // exhaust tips
      const ex = new THREE.CylinderGeometry(0.045, 0.045, 0.12, 20, 1, true); ex.rotateX(Math.PI / 2); mesh(ex, mats.chrome, "Exhaust", s * 0.32, 0.27, -2.24);
      for (const [key, z] of [["Front", WB], ["Rear", -WB]]) for (const p of wheelParts(key + (s > 0 ? "L" : "R"), s * TRACK, z, mats, key === "Front")) car.add(p);
      // dark wheel-arch liners so the arches read as openings
      const liner = new THREE.CylinderGeometry(ARCH + 0.005, ARCH + 0.005, 0.5, 32, 1, true, 0, Math.PI); liner.rotateZ(Math.PI / 2);
      for (const z of [WB, -WB]) mesh(liner.clone(), Object.assign(mats.trim.clone(), { side: THREE.BackSide, name: "Paint 2" }), "ArchLiner", s * 0.68, WR, z);
    }
    mesh(new THREE.BoxGeometry(1.5, 0.04, 0.04), mats.brake, "TailBar", 0, 0.8, -2.28);
    mesh(new THREE.BoxGeometry(1.1, 0.12, 0.05), mats.trim, "Grille", 0, 0.32, 2.27);
    mesh(new THREE.BoxGeometry(1.3, 0.1, 0.25), mats.trim, "Diffuser", 0, 0.22, -2.18);
    mesh(new THREE.BoxGeometry(1.36, 0.02, 3.9), mats.trim, "Floor", 0, 0.18, 0);
    // a low ducktail on the deck
    const lip = new THREE.BoxGeometry(1.5, 0.035, 0.18); lip.rotateX(-0.25); mesh(lip, mats.paint, "Ducktail", 0, 0.93, -2.1);
    return car;
  },
});
