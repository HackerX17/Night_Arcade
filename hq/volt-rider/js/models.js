// Volt Rider HQ: the electric trials bike with its rider, and the finish arch, built in code, so no model file ships.
// The bike keeps the same parts the game moves: "body", and the wheels "wheelR" and "wheelF" (which spin).
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
const WX = 0.62, WY = -0.26, WR = 0.36;
provide({
  "voltbike.glb": () => {
    const frame = mat("frame", [0.55, 0.6, 0.66], 0, 0.3, 0.85), dark = mat("dark", [0.05, 0.06, 0.07], 0, 0.55), tyre = mat("tyre", [0.03, 0.03, 0.035], 0, 0.85),
      lime = mat("lime", [0.62, 1.0, 0.2], 4), cyan = mat("cyan", [0.25, 0.8, 1.0], 3), suit = mat("suit", [0.09, 0.1, 0.12], 0, 0.6),
      helmet = mat("helmet", [0.88, 0.92, 0.95], 0, 0.25, 0.1), alloy = mat("alloy", [0.7, 0.72, 0.76], 0, 0.25, 0.9), red = mat("red", [1.0, 0.15, 0.15], 3);
    const b = builder();
    const limb = (a, c, r, m, y = 0, verts = 16) => b.limb([a[0], y, a[1]], [c[0], y, c[1]], r, m, verts);
    for (const y of [-0.07, 0.07]) { limb([-WX, WY], [-0.18, 0.12], 0.022, frame, y); limb([0.4, 0.28], [WX, WY], 0.026, frame, y); }
    limb([-0.18, 0.12], [0.38, 0.27], 0.03, frame); limb([0.38, 0.24], [0.42, 0.62], 0.028, frame);
    b.cyl(alloy, { vertices: 16, radius: 0.018, depth: 0.5, loc: [0.36, 0, 0.64], rot: [Math.PI / 2, 0, 0] });
    for (const y of [-0.24, 0.24]) b.cyl(dark, { vertices: 14, radius: 0.026, depth: 0.1, loc: [0.36, y, 0.64], rot: [Math.PI / 2, 0, 0] });   // grips
    const box = (loc, rot, s, m, bevel = 0) => b.put(bevel ? new THREE.BoxGeometry(1, 1, 1) : new THREE.BoxGeometry(1, 1, 1), m, { loc, rot, scale: s });
    box([0.02, 0, 0.13], [0, -0.2, 0], [0.52, 0.17, 0.26], dark);
    box([0.03, 0, 0.2], [0, -0.2, 0], [0.5, 0.18, 0.025], lime);
    box([-0.02, 0, 0.06], [0, -0.2, 0], [0.18, 0.176, 0.05], cyan);
    box([-0.24, 0, 0.36], [0, 0.08, 0], [0.3, 0.13, 0.05], dark);
    box([0.45, 0, 0.5], [0, 0, 0], [0.05, 0.1, 0.06], cyan);
    box([-0.42, 0, 0.36], [0, 0, 0], [0.04, 0.08, 0.035], red);
    const HIP = [-0.2, 0.4], SH = [-0.04, 0.7], HEAD = [-0.12, 0.86];
    limb(HIP, SH, 0.11, suit, 0, 20);
    for (const y of [-0.12, 0.12]) {
      limb(HIP, [0.08, 0.3], 0.06, suit, y); limb([0.08, 0.3], [0.02, 0.05], 0.05, suit, y);
      limb([-0.02, 0.03], [0.12, 0.03], 0.045, dark, y); limb(SH, [0.18, 0.5], 0.045, suit, y * 1.1); limb([0.18, 0.5], [0.36, 0.64], 0.04, suit, y * 1.6);
      b.ball([0.08, y, 0.3], 0.058, suit, [1, 1, 1], 12); b.ball([0.18, y * 1.1, 0.5], 0.044, suit, [1, 1, 1], 12);   // knees and elbows, so joints read round
    }
    limb([-0.18 - 0.075, 0.44 + 0.035], [-0.05 - 0.075, 0.68 + 0.035], 0.02, lime, 0, 10);
    b.uv(helmet, { loc: [HEAD[0], 0, HEAD[1]], segments: 36, ring_count: 20, radius: 0.18 });
    b.uv(cyan, { loc: [HEAD[0] + 0.1, 0, HEAD[1]], segments: 28, ring_count: 16, radius: 0.13, scale: [0.75, 1.15, 0.55] });
    const body = b.finish("body"); body.name = "body";
    const wheel = (name, x) => {
      const w = builder();
      w.torus(tyre, { rot: [Math.PI / 2, 0, 0], major_radius: WR - 0.055, minor_radius: 0.055, major_segments: 64, minor_segments: 14 });
      w.torus(lime, { rot: [Math.PI / 2, 0, 0], major_radius: WR - 0.12, minor_radius: 0.012, major_segments: 64, minor_segments: 8 });
      w.cyl(alloy, { rot: [Math.PI / 2, 0, 0], vertices: 24, radius: 0.05, depth: 0.12 });
      for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; w.put(new THREE.BoxGeometry(1, 1, 1), alloy, { loc: [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], rot: [0, -a, 0], scale: [0.24, 0.02, 0.025] }); }
      const g = w.finish(name); g.name = name; g.position.set(x, WY, 0); return g;
    };
    const root = new THREE.Group(); root.name = "voltbike"; root.add(body, wheel("wheelR", -WX), wheel("wheelF", WX)); return root;
  },
  "gate.glb": () => {
    const post = mat("post", [0.6, 0.64, 0.7], 0, 0.35, 0.8), white = mat("white", [0.9, 0.92, 0.95], 1.2), black = mat("black", [0.02, 0.02, 0.03], 0, 0.6), glow = mat("glow", [0.62, 1.0, 0.2], 5);
    const b = builder(), box = (loc, s, m) => b.put(new THREE.BoxGeometry(1, 1, 1), m, { loc, scale: s });
    for (const y of [-1.3, 1.3]) { box([0, y, 1.8], [0.16, 0.16, 3.6], post); box([0, y, 0.06], [0.5, 0.4, 0.12], black); box([0.085, y, 1.8], [0.02, 0.06, 3.4], glow); box([-0.085, y, 1.8], [0.02, 0.06, 3.4], glow); }
    for (let r = 0; r < 2; r++) for (let k = 0; k < 10; k++) box([0, -1.35 + k * 0.3 + 0.15, 3.45 + r * 0.25], [0.14, 0.3, 0.25], (r + k) % 2 ? white : black);
    box([0, 0, 3.92], [0.15, 3.0, 0.05], glow); box([0, 0, 3.28], [0.15, 3.0, 0.05], glow);
    return b.finish("gate");
  },
});
