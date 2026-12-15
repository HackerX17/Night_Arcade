// Pulse Runner HQ: the runner, built in code (no model file). A jointed android that faces +z, with three motions the
// game asks for by name: Running (loops), Jump and Death (play once). Materials are named Main, Grey and Black, which
// the game recolours (Black becomes the glowing visor and light strips).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function buildRunner() {
  const Main = new THREE.MeshStandardMaterial({ name: "Main", color: 0x6a3cd6, metalness: 0.5, roughness: 0.3 });
  const Grey = new THREE.MeshStandardMaterial({ name: "Grey", color: 0x2a2e48, metalness: 0.7, roughness: 0.35 });
  const Black = new THREE.MeshStandardMaterial({ name: "Black", color: 0x05040c, roughness: 0.2 });
  const node = (name, parent, x = 0, y = 0, z = 0) => { const n = new THREE.Group(); n.name = name; n.position.set(x, y, z); parent.add(n); return n; };
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));
  const cap = (r, len, seg = 20) => new THREE.CapsuleGeometry(r, len, 6, seg);
  const ball = (r) => new THREE.SphereGeometry(r, 24, 14);
  const root = new THREE.Group(); root.name = "runner";
  const hips = node("hips", root, 0, 0.95, 0);
  mesh(rbox(0.3, 0.14, 0.2, 0.05), Grey, hips, 0, 0.02, 0);
  mesh(rbox(0.32, 0.03, 0.21, 0.012), Black, hips, 0, 0.09, 0);
  const spine = node("spine", hips, 0, 0.1, 0);
  // torso: a tapered chest with a lit core and a small jet pack on the back
  const chest = new THREE.CylinderGeometry(0.19, 0.14, 0.4, 28, 1); chest.scale(1, 1, 0.7); mesh(chest, Main, spine, 0, 0.22, 0);
  mesh(rbox(0.36, 0.1, 0.24, 0.05), Main, spine, 0, 0.42, 0);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), Black, spine, 0, 0.28, 0.13, Math.PI / 2);
  mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 28), Grey, spine, 0, 0.28, 0.135);
  for (const s of [-1, 1]) mesh(rbox(0.012, 0.22, 0.02, 0.005), Black, spine, s * 0.12, 0.25, 0.115, 0, 0, s * 0.15);
  mesh(rbox(0.22, 0.26, 0.1, 0.03), Grey, spine, 0, 0.27, -0.15);
  for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.08, 18), Grey, spine, s * 0.06, 0.12, -0.17); mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 18), Black, spine, s * 0.06, 0.08, -0.17); }
  // head: a smooth helmet with a wide visor
  const neck = node("neck", spine, 0, 0.47, 0);
  mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 16), Grey, neck, 0, 0.03, 0);
  const head = node("head", neck, 0, 0.07, 0);
  const helm = new THREE.SphereGeometry(0.13, 32, 20); helm.scale(1, 1.12, 1.08); mesh(helm, Main, head, 0, 0.12, 0);
  const visor = new THREE.SphereGeometry(0.132, 32, 12, -0.95, 1.9, 1.15, 0.6); visor.scale(1.02, 1.12, 1.1); mesh(visor, Black, head, 0, 0.12, 0.004, 0, 0, 0);
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 18), Grey, head, s * 0.13, 0.12, 0, 0, 0, Math.PI / 2);
  mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6), Grey, head, 0.07, 0.3, -0.04, -0.3, 0, -0.2);
  mesh(ball(0.014), Black, head, 0.085, 0.36, -0.06);
  // arms
  for (const [s, L] of [[-1, "L"], [1, "R"]]) {
    const sh = node("shoulder" + L, spine, s * 0.23, 0.4, 0);
    mesh(ball(0.065), Grey, sh, 0, 0, 0);
    mesh(cap(0.05, 0.2), Main, sh, 0, -0.15, 0);
    const el = node("elbow" + L, sh, 0, -0.3, 0);
    mesh(ball(0.045), Grey, el, 0, 0, 0);
    mesh(cap(0.042, 0.18), Grey, el, 0, -0.13, 0);
    mesh(rbox(0.012, 0.14, 0.03, 0.005), Black, el, s * 0.043, -0.13, 0);
    mesh(rbox(0.07, 0.09, 0.08, 0.025), Main, el, 0, -0.29, 0.005);
  }
  // legs
  for (const [s, L] of [[-1, "L"], [1, "R"]]) {
    const th = node("thigh" + L, hips, s * 0.1, -0.02, 0);
    mesh(ball(0.07), Grey, th, 0, 0, 0);
    mesh(cap(0.07, 0.26), Main, th, 0, -0.21, 0);
    const kn = node("knee" + L, th, 0, -0.43, 0);
    mesh(ball(0.058), Grey, kn, 0, 0, 0);
    mesh(rbox(0.09, 0.1, 0.04, 0.018), Main, kn, 0, 0.01, 0.05);
    mesh(cap(0.055, 0.28), Grey, kn, 0, -0.21, 0);
    mesh(rbox(0.016, 0.2, 0.02, 0.006), Black, kn, s * 0.058, -0.2, 0);
    const an = node("ankle" + L, kn, 0, -0.43, 0);
    mesh(rbox(0.11, 0.07, 0.25, 0.03), Main, an, 0, -0.035, 0.05);
    mesh(rbox(0.115, 0.018, 0.26, 0.008), Black, an, 0, -0.07, 0.05);
  }
  root.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); } });
  return { scene: root, animations: [running(), jump(), death()] };
}
// ---------- motions ----------
const q = new THREE.Quaternion(), e = new THREE.Euler();
function rot(name, times, angles) {   // angles: [x, y, z] per key
  const v = []; for (const a of angles) { q.setFromEuler(e.set(a[0], a[1] || 0, a[2] || 0)); v.push(q.x, q.y, q.z, q.w); }
  return new THREE.QuaternionKeyframeTrack(name + ".quaternion", times, v);
}
const pos = (name, times, ps) => new THREE.VectorKeyframeTrack(name + ".position", times, ps.flat());
const X = (a) => [a, 0, 0];
function running() {
  const T = 0.72, t = [0, T * 0.25, T * 0.5, T * 0.75, T];
  // left leg forward at 0, right at T/2 (forward swing is a negative x turn for a runner facing +z)
  const thL = [-0.85, -0.1, 0.55, -0.2, -0.85], knL = [0.35, 1.3, 0.5, 1.6, 0.35], anL = [0.2, -0.3, 0.35, -0.1, 0.2];
  const half = (a) => [a[2], a[3], a[0], a[1], a[2]];
  const tracks = [
    rot("thighL", t, thL.map(X)), rot("thighR", t, half(thL).map(X)),
    rot("kneeL", t, knL.map(X)), rot("kneeR", t, half(knL).map(X)),
    rot("ankleL", t, anL.map(X)), rot("ankleR", t, half(anL).map(X)),
    rot("shoulderL", t, half(thL).map((a) => [a * 0.9, 0, -0.12])), rot("shoulderR", t, thL.map((a) => [a * 0.9, 0, 0.12])),
    rot("elbowL", t, [-1.5, -1.3, -1.5, -1.3, -1.5].map(X)), rot("elbowR", t, [-1.5, -1.3, -1.5, -1.3, -1.5].map(X)),
    rot("spine", t, [[0.2, 0.12, 0], [0.22, 0, 0], [0.2, -0.12, 0], [0.22, 0, 0], [0.2, 0.12, 0]]),
    rot("hips", t, [[0, -0.12, 0], [0, 0, 0], [0, 0.12, 0], [0, 0, 0], [0, -0.12, 0]]),
    rot("neck", t, [-0.12, -0.14, -0.12, -0.14, -0.12].map(X)),
    pos("hips", t, [[0, 0.9, 0], [0, 0.98, 0], [0, 0.9, 0], [0, 0.98, 0], [0, 0.9, 0]]),
  ];
  return new THREE.AnimationClip("Running", T, tracks);
}
function jump() {
  const t = [0, 0.3, 0.55, 0.85, 1.1];
  return new THREE.AnimationClip("Jump", 1.1, [
    pos("hips", t, [[0, 0.88, 0], [0, 0.95, 0], [0, 1.02, 0], [0, 0.98, 0], [0, 0.92, 0]]),
    rot("thighL", t, [-0.5, -1.2, -1.35, -0.9, -0.4].map(X)), rot("thighR", t, [0.3, -0.2, -0.9, -0.6, -0.2].map(X)),
    rot("kneeL", t, [0.9, 1.7, 1.9, 1.2, 0.5].map(X)), rot("kneeR", t, [1.2, 1.4, 1.8, 1.1, 0.5].map(X)),
    rot("shoulderL", t, [[0.6, 0, -0.2], [-1.6, 0, -0.5], [-2.2, 0, -0.6], [-1.2, 0, -0.5], [-0.4, 0, -0.2]]),
    rot("shoulderR", t, [[-0.8, 0, 0.2], [-1.8, 0, 0.5], [-2.2, 0, 0.6], [-1.2, 0, 0.5], [-0.4, 0, 0.2]]),
    rot("elbowL", t, [-1.4, -0.6, -0.4, -0.8, -1.2].map(X)), rot("elbowR", t, [-1.4, -0.6, -0.4, -0.8, -1.2].map(X)),
    rot("spine", t, [0.3, 0.1, 0.05, 0.15, 0.25].map(X)), rot("hips", t, [0, 0, 0, 0, 0].map(X)),
  ]);
}
function death() {
  const t = [0, 0.25, 0.6, 0.9, 1.3];
  return new THREE.AnimationClip("Death", 1.3, [
    pos("hips", t, [[0, 0.92, 0], [0, 0.95, -0.15], [0, 0.6, -0.5], [0, 0.22, -0.75], [0, 0.18, -0.78]]),
    rot("hips", t, [[0, 0, 0], [-0.3, 0, 0.1], [-0.9, 0, 0.15], [-1.45, 0, 0.12], [-1.5, 0, 0.1]]),
    rot("spine", t, [0.1, -0.2, -0.3, -0.1, 0].map(X)),
    rot("neck", t, [0, -0.4, -0.3, 0.2, 0.15].map(X)),
    rot("shoulderL", t, [[0, 0, -0.2], [-1.4, 0, -1.0], [-2.0, 0, -1.3], [-2.6, 0, -1.2], [-2.7, 0, -1.1]]),
    rot("shoulderR", t, [[0, 0, 0.2], [-1.2, 0, 1.0], [-2.1, 0, 1.3], [-2.6, 0, 1.2], [-2.7, 0, 1.1]]),
    rot("elbowL", t, [-1.4, -0.4, -0.3, -0.2, -0.2].map(X)), rot("elbowR", t, [-1.4, -0.5, -0.3, -0.2, -0.2].map(X)),
    rot("thighL", t, [0, -0.8, -1.2, -1.4, -1.45].map(X)), rot("thighR", t, [0, -0.4, -0.9, -1.3, -1.35].map(X)),
    rot("kneeL", t, [0.3, 0.9, 0.6, 0.15, 0.1].map(X)), rot("kneeR", t, [0.3, 0.6, 0.4, 0.1, 0.08].map(X)),
  ]);
}
