// Night Arcade HQ model builder: the arcade's 3D models are built here in code, from the same simple shapes the
// original models were made of (boxes, rounded boxes, cylinders, cones, spheres, tori, tubes), so HQ ships no model
// files. Shapes are placed in a Z-up space (the way the models were first laid out) and turned Y-up at the end.
// Pieces that share a material are merged into one mesh, so a model costs a few draw calls.
import * as THREE from "three";
import { mergeGeometries } from "./addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "./addons/geometries/RoundedBoxGeometry.js";

// a material from linear colour values, with optional glow (emit) strength
export function mat(name, col, emit = 0, rough = 0.5, metal = 0) {
  const c = new THREE.Color().setRGB(col[0], col[1], col[2]);
  const m = new THREE.MeshStandardMaterial({ name, color: c, roughness: rough, metalness: metal });
  if (emit) { m.emissive.copy(c); m.emissiveIntensity = emit; }
  return m;
}
export const matO = (name, col, { emit = 0, rough = 0.5, metal = 0 } = {}) => mat(name, col, emit, rough, metal);

const ZUP = new THREE.Matrix4().makeRotationX(-Math.PI / 2);   // (x, y, z) in Z-up becomes (x, z, -y)
const toZ = (g) => { g.rotateX(Math.PI / 2); return g; };       // three's round shapes stand on Y; theirs stood on Z

export class Builder {
  constructor() { this.parts = []; }
  // place a geometry: loc, rot (radians, applied X then Y then Z), scale; smooth=false gives faceted shading
  put(geo, m, { loc = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], smooth = true, quat = null } = {}) {
    const o = new THREE.Object3D(); o.position.set(...loc);
    if (quat) o.quaternion.copy(quat); else { o.rotation.order = "ZYX"; o.rotation.set(rot[0], rot[1], rot[2]); }
    o.scale.set(...(typeof scale === "number" ? [scale, scale, scale] : scale)); o.updateMatrix();
    let g = geo; if (!smooth) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute("normal"); }
    g.applyMatrix4(o.matrix); if (!smooth || !g.attributes.normal) g.computeVertexNormals();
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    this.parts.push({ g, m }); return g;
  }
  cube(m, { size = 2, bevel = 0, seg = 3, ...o } = {}) { const geo = bevel > 0 ? new RoundedBoxGeometry(size, size, size, seg, bevel) : new THREE.BoxGeometry(size, size, size); return this.put(geo, m, { smooth: bevel > 0, ...o }); }
  // a box from its centre and its full size, with an optional rounded edge (the old bevel)
  box(p, s, m, { bevel = 0, seg = 3, rot, smooth } = {}) {
    const geo = bevel > 0 ? new RoundedBoxGeometry(s[0], s[1], s[2], seg, Math.min(bevel, Math.min(...s) / 2 - 1e-4)) : new THREE.BoxGeometry(s[0], s[1], s[2]);
    return this.put(geo, m, { loc: p, rot, smooth: smooth ?? bevel > 0 });
  }
  cyl(m, { vertices = 32, radius = 1, depth = 2, ...o } = {}) { return this.put(toZ(new THREE.CylinderGeometry(radius, radius, depth, vertices)), m, o); }
  cone(m, { vertices = 32, radius1 = 1, radius2 = 0, depth = 2, ...o } = {}) { return this.put(toZ(new THREE.CylinderGeometry(radius2, radius1, depth, vertices)), m, o); }
  uv(m, { segments = 32, ring_count = 16, radius = 1, ...o } = {}) { return this.put(toZ(new THREE.SphereGeometry(radius, segments, ring_count)), m, o); }
  torus(m, { major_radius = 1, minor_radius = 0.25, major_segments = 48, minor_segments = 12, ...o } = {}) { return this.put(new THREE.TorusGeometry(major_radius, minor_radius, minor_segments, major_segments), m, o); }
  ico(m, { subdivisions = 2, radius = 1, ...o } = {}) { return this.put(new THREE.IcosahedronGeometry(radius, Math.max(0, (1 << (subdivisions - 1)) - 1)), m, o); }
  // a tube from point a to point b
  limb(a, b, r, m, verts = 10, { r2 = r, smooth = true } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
    return this.put(toZ(new THREE.CylinderGeometry(r2, r, len, verts)), m, { loc: A.add(B).multiplyScalar(0.5).toArray(), quat: q, smooth });
  }
  ball(p, r, m, scale = [1, 1, 1], seg = 16) { return this.put(toZ(new THREE.SphereGeometry(r, seg, Math.max(3, seg >> 1))), m, { loc: p, scale }); }
  // any custom geometry already laid out in Z-up space
  raw(geo, m, o) { return this.put(geo, m, o); }
  // the same, written in three's own Y-up coordinates (for shapes rebuilt from a model's measured bounds)
  raw3(geo, m, o = {}) { geo.rotateX(Math.PI / 2); return this.put(geo, m, o); }
  box3(min, max, m, { bevel = 0, seg = 3, smooth } = {}) {
    const s = [max[0] - min[0], max[1] - min[1], max[2] - min[2]], c = [(max[0] + min[0]) / 2, (max[1] + min[1]) / 2, (max[2] + min[2]) / 2];
    const geo = bevel > 0 ? new RoundedBoxGeometry(s[0], s[1], s[2], seg, Math.min(bevel, Math.min(...s) / 2 - 1e-4)) : new THREE.BoxGeometry(s[0], s[1], s[2]);
    geo.translate(c[0], c[1], c[2]); return this.raw3(geo, m, { smooth: smooth ?? bevel > 0 });
  }
  limb3(a, b, r, m, verts = 10, o) { const z = (p) => [p[0], -p[2], p[1]]; return this.limb(z(a), z(b), r, m, verts, o); }
  // everything so far as one model, turned Y-up; one mesh per material, named after the model
  finish(name = "model", { flatMats = [] } = {}) {
    const byMat = new Map();
    for (const p of this.parts) { if (!byMat.has(p.m)) byMat.set(p.m, []); byMat.get(p.m).push(p.g); }
    const root = new THREE.Group(); root.name = name; let i = 0;
    for (const [m, gs] of byMat) {
      const g = gs.length > 1 ? mergeGeometries(gs, false) : gs[0]; g.applyMatrix4(ZUP);
      if (flatMats.includes(m.name)) m.flatShading = true;
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, m); mesh.name = byMat.size === 1 ? name : `${name}_${i}`; root.add(mesh); i++;
    }
    this.parts = []; return root;
  }
}
export const builder = () => new Builder();

// smooth value noise on a direction (for rocks and moons)
export function noise3(x, y, z) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}
// a small seeded random (so every visit builds the same model)
export function seeded(s = 7) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
