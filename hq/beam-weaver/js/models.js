// Beam Weaver HQ: the eight table pieces, built in code so no model file ships. Each part's material name tells the
// game which of its own materials to use (frame, trim, stone, mirror, glass, seam, gem, lens). Sizes follow the
// pieces the original edition used, so every piece sits in its cell exactly as before.
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
const M = () => ({
  frame: mat("frame", [0.16, 0.15, 0.22], 0, 0.32, 0.9), trim: mat("trim", [0.75, 0.62, 1], 0, 0.2, 0.8), stone: mat("stone", [0.05, 0.04, 0.09], 0, 0.55, 0.3),
  mirror: mat("mirror", [0.95, 0.95, 1], 0, 0.04, 1), glass: mat("glass", [0.8, 0.9, 1], 0, 0.05), seam: mat("seam", [0.7, 0.4, 1], 2),
  gem: mat("gem", [0.85, 0.85, 1], 0, 0.08), lens: mat("lens", [1, 1, 1], 2),
});
// a flat base with an inset stone and a thin trim, shared by the mirror, the splitter and the prism
function base(b, m) {
  b.box3([-0.4, 0, -0.4], [0.4, 0.07, 0.4], m.frame, { bevel: 0.02 });
  for (const s of [-1, 1]) { b.box3([-0.41, 0.065, s * 0.4 - 0.01], [0.41, 0.08, s * 0.4 + 0.01], m.trim); b.box3([s * 0.4 - 0.01, 0.065, -0.41], [s * 0.4 + 0.01, 0.08, 0.41], m.trim); }
  b.box3([-0.33, 0.07, -0.33], [0.33, 0.09, 0.33], m.stone, { bevel: 0.008 });
}
// two posts that hold a plate upright across the cell, with glowing caps
function posts(b, m) {
  for (const s of [-1, 1]) {
    b.box3([s * 0.44 - 0.025, 0.07, -0.05], [s * 0.44 + 0.025, 0.56, 0.05], m.frame, { bevel: 0.01 });
    b.box3([s * 0.44 - 0.025, 0.56, -0.06], [s * 0.44 + 0.025, 0.59, 0.06], m.frame, { bevel: 0.01 });
    b.box3([s * 0.44 - 0.026, 0.3, -0.052], [s * 0.44 + 0.026, 0.32, 0.052], m.seam);
  }
}
function plate(b, m, mat, t) {
  b.box3([-0.42, 0.09, -t], [0.42, 0.55, t], mat, { bevel: t * 0.6 });
  for (const y of [0.09, 0.55]) b.box3([-0.42, y - 0.008, -t - 0.004], [0.42, y + 0.008, t + 0.004], m.frame);
}
function hexXZ(r, y0, y1, along = "z") { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 6); g.translate(0, (y0 + y1) / 2, 0); if (along === "x") g.rotateY(Math.PI / 6); return g; }
const piece = {
  mirror(m) { const b = builder(); base(b, m); posts(b, m); plate(b, m, m.mirror, 0.025); return b.finish("mirror"); },
  splitter(m) { const b = builder(); base(b, m); posts(b, m); plate(b, m, m.glass, 0.018);
    b.box3([-0.01, 0.1, -0.02], [0.01, 0.54, 0.02], m.seam); return b.finish("splitter"); },
  prism(m) {
    const b = builder(); base(b, m);
    const sh = new THREE.Shape(), pts = [[0.347, 0], [-0.24, 0.293], [-0.24, -0.293]]; sh.moveTo(...pts[0]); sh.lineTo(...pts[1]); sh.lineTo(...pts[2]); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 2, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, 0.11, 0); g.scale(0.96, 1, 0.96); b.raw3(g, m.glass, { smooth: false });
    b.box3([0.33, 0.59, -0.03], [0.39, 0.65, 0.03], m.seam, { bevel: 0.01 });
    for (const [x, z] of pts) b.box3([x * 0.9 - 0.025, 0.07, z * 0.9 - 0.025], [x * 0.9 + 0.025, 0.12, z * 0.9 + 0.025], m.frame, { bevel: 0.008 });
    return b.finish("prism");
  },
  crystal(m) {
    const b = builder();
    b.raw3(hexXZ(0.3, 0, 0.08), m.stone, { smooth: false });
    b.raw3(hexXZ(0.31, 0.08, 0.1), m.trim, { smooth: false });
    b.raw3(hexXZ(0.2, 0.08, 0.18), m.frame, { smooth: false });
    const body = new THREE.CylinderGeometry(0.2, 0.17, 0.42, 6); body.rotateY(Math.PI / 6); body.translate(0, 0.37, 0); b.raw3(body, m.gem, { smooth: false });
    const tip = new THREE.ConeGeometry(0.2, 0.2, 6); tip.rotateY(Math.PI / 6); tip.translate(0, 0.68, 0); b.raw3(tip, m.gem, { smooth: false });
    const foot = new THREE.ConeGeometry(0.17, 0.06, 6); foot.rotateX(Math.PI); foot.rotateY(Math.PI / 6); foot.translate(0, 0.13, 0); b.raw3(foot, m.gem, { smooth: false });
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; b.limb3([Math.cos(a) * 0.17, 0.16, Math.sin(a) * 0.17], [Math.cos(a) * 0.18, 0.11, Math.sin(a) * 0.18], 0.012, m.trim, 6); }
    return b.finish("crystal");
  },
  emitter(m) {
    const b = builder();
    b.box3([-0.39, 0, -0.31], [0.23, 0.42, 0.31], m.stone, { bevel: 0.04 });
    for (const s of [-1, 1]) b.box3([-0.37, 0.11, s > 0 ? 0.31 : -0.35], [0.15, 0.43, s > 0 ? 0.35 : -0.31], m.frame, { bevel: 0.012 });
    b.box3([-0.4, 0.345, -0.32], [0.24, 0.375, 0.32], m.seam);
    const barrel = new THREE.CylinderGeometry(0.12, 0.13, 0.08, 32); barrel.rotateZ(Math.PI / 2); barrel.translate(0.26, 0.28, 0); b.raw3(barrel, m.frame);
    const lens = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 32); lens.rotateZ(Math.PI / 2); lens.translate(0.31, 0.28, 0); b.raw3(lens, m.lens);
    for (const z of [-0.16, 0, 0.16]) b.box3([-0.395, 0.06, z - 0.03], [-0.38, 0.3, z + 0.03], m.frame);
    return b.finish("emitter");
  },
  filter(m) {
    const b = builder(), lo = -0.315, hi = 0.315, y0 = 0.005, y1 = 0.605, t = 0.022;
    for (const x of [lo + t, hi - t]) for (const z of [lo + t, hi - t]) b.box3([x - t, y0, z - t], [x + t, y1, z + t], m.frame, { bevel: 0.006 });
    for (const y of [y0 + t, y1 - t]) for (const s of [-1, 1]) {
      b.box3([lo, y - t, s * (hi - t) - t], [hi, y + t, s * (hi - t) + t], m.frame, { bevel: 0.006 });
      b.box3([s * (hi - t) - t, y - t, lo], [s * (hi - t) + t, y + t, hi], m.frame, { bevel: 0.006 });
    }
    b.box3([-0.25, 0.06, -0.25], [0.25, 0.56, 0.25], m.glass, { bevel: 0.03 });
    return b.finish("filter");
  },
  wall(m) {
    const b = builder();
    b.box3([-0.47, 0, -0.47], [0.47, 0.62, 0.47], m.stone, { bevel: 0.05, seg: 4 });
    b.box3([-0.48, 0.455, -0.48], [0.48, 0.485, 0.48], m.seam);
    for (const y of [0.15, 0.3]) b.box3([-0.475, y - 0.006, -0.475], [0.475, y + 0.006, 0.475], m.frame);
    return b.finish("wall");
  },
  lock(m) {
    const b = builder(), sh = new THREE.Shape(), ro = 0.643, ri = 0.573, n = 24;
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (i / n) * Math.PI / 2; sh[i ? "lineTo" : "moveTo"](Math.cos(a) * ro, Math.sin(a) * ro); }
    for (let i = n; i >= 0; i--) { const a = Math.PI / 2 + (i / n) * Math.PI / 2; sh.lineTo(Math.cos(a) * ri, Math.sin(a) * ri); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
    g.rotateX(Math.PI / 2); g.translate(0, 0.09, 0); b.raw3(g, m.trim);
    return b.finish("lock");
  },
};
provide({
  "pieces.glb": () => { const m = M(), root = new THREE.Group(); root.name = "pieces"; for (const k in piece) root.add(piece[k](m)); return root; },
});
