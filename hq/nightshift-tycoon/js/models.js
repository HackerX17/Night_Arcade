// Nightshift Tycoon HQ: the shopfront, built in code so no model file ships. The game tints "sign" and "awning"
// per venue and brightens "windows" as the shop earns.
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "shopfront.glb": () => {
    const b = builder();
    const wall = mat("wall", [0.06, 0.05, 0.09], 0, 0.72, 0.1), door = mat("door", [0.03, 0.03, 0.05], 0, 0.15, 0.8), win = mat("windows", [1, 0.78, 0.5], 1.2, 0.3);
    const sign = mat("sign", [1, 1, 1], 2.5), awn = mat("awning", [1, 1, 1], 0.35, 0.6), lamp = mat("lamp", [1, 0.85, 0.6], 3);
    b.box([0, 0.12, 0.85], [2.4, 0.45, 1.7], wall, { bevel: 0.02 });
    b.box([0, 0.12, 1.72], [2.5, 0.5, 0.06], wall, { bevel: 0.012 });
    b.box([0, -0.11, 0.06], [2.44, 0.06, 0.12], wall, { bevel: 0.01 });
    for (const x of [-0.72, 0.72]) {
      b.box([x, -0.11, 0.68], [0.72, 0.02, 0.78], win);
      b.box([x, -0.115, 0.68], [0.012, 0.022, 0.78], door);
      for (const z of [0.28, 1.08]) b.limb([x - 0.38, -0.13, z], [x + 0.38, -0.13, z], 0.018, sign, 10);
      for (const xx of [x - 0.38, x + 0.38]) b.limb([xx, -0.13, 0.28], [xx, -0.13, 1.08], 0.018, sign, 10);
      b.box([x, -0.15, 0.24], [0.8, 0.1, 0.03], wall, { bevel: 0.01 });
    }
    b.box([0, -0.11, 0.55], [0.46, 0.04, 1.06], door, { bevel: 0.01 });
    b.box([0.15, -0.14, 0.55], [0.02, 0.03, 0.2], lamp);
    for (const xx of [-0.25, 0.25]) b.limb([xx, -0.14, 0], [xx, -0.14, 1.1], 0.02, sign, 10);
    b.limb([-0.25, -0.14, 1.1], [0.25, -0.14, 1.1], 0.02, sign, 10);
    for (let i = 0; i < 6; i++) b.box([-0.96 + i * 0.384, -0.32, 1.3], [0.374, 0.5, 0.04], awn, { rot: [-0.35, 0, 0] });
    b.limb([-1.15, -0.56, 1.21], [1.15, -0.56, 1.21], 0.025, sign, 10);
    b.box([0, -0.12, 1.56], [1.9, 0.06, 0.2], sign, { bevel: 0.02 });
    b.box([0, -0.1, 1.56], [1.98, 0.04, 0.26], wall, { bevel: 0.01 });
    for (const x of [-1.3, 1.3]) {
      b.limb([x, -0.5, 0], [x, -0.5, 1.05], 0.025, wall, 12);
      b.cyl(wall, { loc: [x, -0.5, 0.03], vertices: 16, radius: 0.06, depth: 0.06 });
      b.ball([x, -0.5, 1.1], 0.07, lamp, [1, 1, 1], 20);
      b.cone(wall, { loc: [x, -0.5, 1.19], vertices: 16, radius1: 0.1, radius2: 0.02, depth: 0.06 });
    }
    return b.finish("shopfront");
  },
});
