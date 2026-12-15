// Tetherline HQ: the swinger, the lit anchor ring and the patrol drone, built in code, so no model file ships.
// The drone's four rotor discs stay separate parts named "rotor..." so the game can spin them.
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "swinger.glb": () => {
    const suit = mat("suit", [0.08, 0.07, 0.16], 0, 0.6), skin = mat("skin", [0.75, 0.55, 0.45], 0, 0.7), hood = mat("hood", [0.18, 0.12, 0.35], 0, 0.55), glow = mat("glow", [0.43, 0.9, 1.0], 4), shoe = mat("shoe", [0.9, 0.92, 1.0], 0, 0.4);
    const b = builder(), L = (a, c, r, m, v = 16) => b.limb(a, c, r, m, v), B = (p, r, m, s = [1, 1, 1], seg = 24) => b.ball(p, r, m, s, seg);
    B([0, 0, 0], 0.07, skin);
    L([0, 0.12, -0.02], [0.04, 0.17, -0.3], 0.05, suit); L([0.04, 0.17, -0.3], [0.02, 0.18, -0.56], 0.055, suit); B([0.04, 0.17, -0.3], 0.05, suit, [1, 1, 1], 12);
    L([0, -0.12, -0.02], [0.04, -0.17, -0.3], 0.05, suit); L([0.04, -0.17, -0.3], [0.02, -0.18, -0.56], 0.055, suit); B([0.04, -0.17, -0.3], 0.05, suit, [1, 1, 1], 12);
    B([0, 0, -0.78], 0.2, suit, [0.8, 1.05, 1.5], 32);
    B([0.05, 0, -0.42], 0.14, hood, [1.05, 1.0, 1.1], 32); B([0.12, 0, -0.44], 0.09, skin, [0.7, 0.9, 1.0], 24);
    b.box([-0.03, 0, -0.78], [0.03, 0.3, 0.42], glow, { bevel: 0.012, seg: 2 });
    L([0, 0.1, -1.05], [0.28, 0.11, -1.25], 0.075, suit); L([0.28, 0.11, -1.25], [0.12, 0.11, -1.58], 0.065, suit); B([0.28, 0.11, -1.25], 0.072, suit, [1, 1, 1], 14); B([0.17, 0.11, -1.62], 0.07, shoe, [1.7, 0.9, 0.7]);
    L([0, -0.1, -1.05], [0.18, -0.11, -1.33], 0.075, suit); L([0.18, -0.11, -1.33], [-0.05, -0.11, -1.6], 0.065, suit); B([0.18, -0.11, -1.33], 0.072, suit, [1, 1, 1], 14); B([0, -0.11, -1.65], 0.07, shoe, [1.7, 0.9, 0.7]);
    L([0.02, 0.2, -0.56], [0.02, -0.2, -0.56], 0.04, glow, 12);
    return b.finish("swinger");
  },
  "anchor.glb": () => {
    const steel = mat("steel", [0.5, 0.52, 0.6], 0, 0.3, 0.9), ring = mat("ring", [0.7, 0.55, 1.0], 3), core = mat("core", [1.0, 0.97, 0.92], 6);
    const b = builder();
    b.torus(ring, { major_radius: 0.42, minor_radius: 0.06, major_segments: 80, minor_segments: 16, rot: [Math.PI / 2, 0, 0] });
    b.torus(steel, { major_radius: 0.5, minor_radius: 0.03, major_segments: 80, minor_segments: 10, loc: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0] });
    b.ball([0, 0, 0], 0.12, core, [1, 1, 1], 24);
    for (const [a, c] of [[[0, 0, 0.12], [0, 0, 0.42]], [[0, 0, -0.12], [0, 0, -0.42]], [[0.12, 0, 0], [0.42, 0, 0]], [[-0.12, 0, 0], [-0.42, 0, 0]]]) b.limb(a, c, 0.02, steel, 10);
    b.box([0, 0, 0.6], [0.08, 0.08, 0.14], steel, { bevel: 0.012, seg: 2 });
    return b.finish("anchor");
  },
  "drone.glb": () => {
    const body = mat("body", [0.12, 0.11, 0.17], 0, 0.45, 0.4), arm = mat("arm", [0.3, 0.3, 0.36], 0, 0.4, 0.7), eye = mat("eye", [1.0, 0.12, 0.1], 6), blade = mat("blade", [0.8, 0.82, 0.9], 0, 0.3);
    const b = builder();
    b.ball([0, 0, 0], 0.32, body, [1.2, 1.0, 0.5], 40); b.ball([0.3, 0, -0.02], 0.11, eye, [1, 1, 1], 24);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { b.limb([0, 0, 0.02], [sx * 0.55, sy * 0.55, 0.06], 0.035, arm, 12); b.cyl(arm, { vertices: 24, radius: 0.08, depth: 0.1, loc: [sx * 0.55, sy * 0.55, 0.06] }); }
    const root = new THREE.Group(); root.name = "drone"; root.add(b.finish("drone"));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const r = builder(); r.cyl(blade, { vertices: 40, radius: 0.3, depth: 0.01 });
      const g = r.finish(`rotor${"LR"[sx > 0 ? 1 : 0]}${"BF"[sy > 0 ? 1 : 0]}`); g.name = `rotor${"LR"[sx > 0 ? 1 : 0]}${"BF"[sy > 0 ? 1 : 0]}`;
      g.position.set(sx * 0.55, 0.13, -sy * 0.55); root.add(g);   // Z-up (x, y, z) sits at (x, z, -y)
    }
    return root;
  },
});
