// Slingstar HQ: the launch cradle and the cratered moon, built in code, so no model file ships. The game dresses
// each part by its material name.
import { provide } from "../../kit/na3d.js";
import { builder, mat, noise3, seeded } from "../../kit/bl.js";
import * as THREE from "three";
provide({
  "cradle.glb": () => {
    const b = builder();
    const hull = mat("hull", [0.22, 0.2, 0.32], 0, 0.35, 0.6), dark = mat("dark", [0.05, 0.04, 0.1], 0, 0.6), glow = mat("glow", [0.35, 1.0, 0.75], 3), arm = mat("arm", [0.55, 0.5, 0.7], 0, 0.3, 0.8);
    b.cyl(hull, { loc: [0, 0, -0.06], vertices: 48, radius: 0.48, depth: 0.1 });
    b.cyl(dark, { loc: [0, 0, -0.16], vertices: 48, radius: 0.36, depth: 0.12 });
    b.torus(glow, { loc: [0, 0, -0.01], major_radius: 0.47, minor_radius: 0.022, major_segments: 64, minor_segments: 8 });
    b.cyl(dark, { loc: [0, 0, 0], vertices: 40, radius: 0.22, depth: 0.04 });
    for (let k = 0; k < 3; k++) {
      const a = k * 2 * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
      b.put(new THREE.BoxGeometry(1, 1, 1), arm, { loc: [c * 0.3, s * 0.3, 0.1], rot: [0, 0, a], scale: [0.26, 0.05, 0.05] });
      b.put(new THREE.BoxGeometry(1, 1, 1), arm, { loc: [c * 0.2, s * 0.2, 0.19], rot: [0, -0.7, a], scale: [0.1, 0.04, 0.04] });
      b.uv(glow, { loc: [c * 0.44, s * 0.44, 0.06], segments: 16, ring_count: 10, radius: 0.035 });
    }
    return b.finish("cradle");
  },
  "moon.glb": () => {
    const b = builder(), rock = mat("rock", [0.62, 0.6, 0.66], 0, 0.92);
    const g = new THREE.IcosahedronGeometry(1, 15), p = g.attributes.position, v = new THREE.Vector3(), r = seeded(7);
    const craters = []; for (let i = 0; i < 9; i++) craters.push([new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(), 0.18 + r() * 0.24]);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize(); let h = 1 + 0.06 * noise3(v.x * 2.5, v.y * 2.5, v.z * 2.5) + 0.015 * noise3(v.x * 9, v.y * 9, v.z * 9);
      for (const [c, cr] of craters) { const d = v.distanceTo(c); if (d < cr) h -= 0.07 * (1 - (d / cr) ** 2); else if (d < cr * 1.25) h += 0.025 * (1 - (d - cr) / (cr * 0.25)); }
      p.setXYZ(i, v.x * h, v.y * h, v.z * h);
    }
    b.raw(g, rock, { smooth: false });
    return b.finish("moon");
  },
});
