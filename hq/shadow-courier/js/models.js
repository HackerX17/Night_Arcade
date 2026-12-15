// Shadow Courier HQ: the hooded courier and the patrol drone, built in code with smoother curves than before, so no
// model file ships. The game dresses each part by its material name.
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "courier.glb": () => {
    const b = builder();
    const cloak = mat("cloak", [0.08, 0.06, 0.22]), hood = mat("hood", [0.05, 0.04, 0.15]), trim = mat("trim", [0.2, 0.95, 1.0], 4), bag = mat("bag", [0.55, 0.32, 0.12]), strap = mat("strap", [1.0, 0.82, 0.45]), boot = mat("boot", [0.02, 0.02, 0.04]);
    b.cone(cloak, { loc: [0, 0, 0.27], vertices: 28, radius1: 0.27, radius2: 0.13, depth: 0.5 });
    b.uv(hood, { loc: [0.02, 0, 0.6], segments: 28, ring_count: 16, radius: 0.14, scale: [1, 1, 1.05] });
    b.cone(hood, { loc: [-0.07, 0, 0.7], rot: [0, -1.1, 0], vertices: 20, radius1: 0.1, radius2: 0, depth: 0.22 });
    b.torus(trim, { loc: [0.035, 0, 0.6], rot: [0, Math.PI / 2, 0], major_radius: 0.12, minor_radius: 0.013, major_segments: 40, minor_segments: 8, scale: [1, 1, 0.55] });
    b.box([-0.2, 0, 0.36], [0.14, 0.3, 0.24], bag, { bevel: 0.025, seg: 2 });
    b.box([-0.2, 0, 0.36], [0.145, 0.05, 0.245], strap);
    b.cube(strap, { size: 1, loc: [-0.02, 0, 0.42], rot: [0.9, 0, 0], scale: [0.02, 0.03, 0.42] });
    for (const y of [-0.08, 0.08]) b.box([0.06, y, 0.03], [0.14, 0.07, 0.06], boot, { bevel: 0.02, seg: 2 });
    b.torus(trim, { loc: [0, 0, 0.05], major_radius: 0.265, minor_radius: 0.008, major_segments: 48, minor_segments: 6 });
    return b.finish("courier");
  },
  "drone.glb": () => {
    const b = builder();
    const body = mat("body", [0.06, 0.06, 0.1]), arm = mat("arm", [0.25, 0.27, 0.36]), rotor = mat("rotor", [0.75, 0.8, 1.0]), eye = mat("eye", [1.0, 0.23, 0.55], 6), lamp = mat("lamp", [1.0, 0.23, 0.55], 3);
    b.uv(body, { segments: 32, ring_count: 16, radius: 0.16, scale: [1.1, 1, 0.55] });
    for (const a of [45, 135]) b.cube(arm, { size: 1, rot: [0, 0, a * Math.PI / 180], scale: [0.62, 0.035, 0.03] });
    for (const a of [45, 135, 225, 315]) {
      const x = 0.22 * Math.cos(a * Math.PI / 180), y = 0.22 * Math.sin(a * Math.PI / 180);
      b.cyl(arm, { loc: [x, y, 0.03], vertices: 16, radius: 0.03, depth: 0.05 });
      b.torus(arm, { loc: [x, y, 0.04], major_radius: 0.1, minor_radius: 0.008, major_segments: 32, minor_segments: 6 });
      b.cyl(rotor, { loc: [x, y, 0.055], vertices: 24, radius: 0.09, depth: 0.004, smooth: false });
    }
    b.uv(eye, { loc: [0.16, 0, -0.01], segments: 20, ring_count: 10, radius: 0.045 });
    b.cyl(lamp, { loc: [0, 0, -0.085], vertices: 20, radius: 0.05, depth: 0.01, smooth: false });
    return b.finish("drone");
  },
});
