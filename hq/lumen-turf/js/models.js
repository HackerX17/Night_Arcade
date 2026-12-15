// Lumen Turf HQ: the light bike, built in code so no model file ships. The game tints the "glow" parts per rider.
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "bike.glb": () => {
    const b = builder();
    const body = mat("body", [0.07, 0.07, 0.11], 0, 0.32, 0.65), glow = mat("glow", [1, 1, 1], 3), tyre = mat("tyre", [0.03, 0.03, 0.04], 0, 0.82), glass = mat("canopy", [0.05, 0.06, 0.1], 0, 0.08, 0.9);
    for (const x of [-0.3, 0.3]) {
      b.cyl(tyre, { loc: [x, 0, 0.15], rot: [Math.PI / 2, 0, 0], vertices: 40, radius: 0.15, depth: 0.1 });
      b.cyl(body, { loc: [x, 0, 0.15], rot: [Math.PI / 2, 0, 0], vertices: 28, radius: 0.085, depth: 0.112 });
      b.torus(glow, { loc: [x, 0, 0.15], rot: [Math.PI / 2, 0, 0], major_radius: 0.125, minor_radius: 0.018, major_segments: 48, minor_segments: 8 });
      for (const s of [-1, 1]) {
        b.limb([x, s * 0.052, 0.15], [x, s * 0.058, 0.15], 0.06, glow, 24);
        b.torus(glow, { loc: [x, s * 0.057, 0.15], rot: [Math.PI / 2, 0, 0], major_radius: 0.1, minor_radius: 0.006, major_segments: 40, minor_segments: 5 });
      }
    }
    b.ball([0, 0, 0.24], 0.36, body, [1.25, 0.32, 0.36], 40);
    b.ball([0.08, 0, 0.33], 0.2, glass, [1.3, 0.55, 0.45], 32);
    b.box([0.43, 0, 0.21], [0.08, 0.16, 0.05], body, { bevel: 0.015 });
    for (const s of [-1, 1]) b.limb([-0.38, s * 0.118, 0.24], [0.36, s * 0.118, 0.22], 0.016, glow, 10);
    b.limb([-0.2, 0, 0.36], [0.12, 0, 0.385], 0.008, glow, 8);
    b.box([-0.45, 0, 0.25], [0.04, 0.18, 0.06], glow, { bevel: 0.01 });
    b.box([0.47, 0, 0.22], [0.02, 0.12, 0.03], glow);
    b.box([-0.36, 0, 0.36], [0.12, 0.015, 0.08], body, { bevel: 0.006, rot: [0, -0.4, 0] });
    return b.finish("bike");
  },
});
