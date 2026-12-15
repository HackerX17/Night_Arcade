// Blackout Grid HQ: the power plant, the terraced house and the apartment block, built in code, so no model file
// ships. The game lights each building through its material named "windows".
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
const bx = (b, p, s, m, bevel = 0) => b.box(p, s, m, bevel ? { bevel, seg: 2 } : {});
provide({
  "plant.glb": () => {
    const wall = mat("wall", [0.12, 0.11, 0.18], 0, 0.7), roof = mat("roof", [0.2, 0.19, 0.26], 0, 0.6, 0.3), conc = mat("concrete", [0.32, 0.3, 0.36], 0, 0.85), core = mat("core", [1.0, 0.72, 0.25], 5), red = mat("beacon", [1.0, 0.15, 0.1], 6), metal = mat("metal", [0.5, 0.52, 0.6], 0, 0.35, 0.8), steam = mat("steam", [0.9, 0.85, 0.8], 0.6, 1.0);
    const b = builder();
    bx(b, [0, 0, 0.03], [0.86, 0.86, 0.06], conc, 0.01);
    bx(b, [-0.1, 0.12, 0.17], [0.48, 0.34, 0.22], wall); bx(b, [-0.1, 0.12, 0.29], [0.5, 0.36, 0.03], roof, 0.008);
    for (let i = 0; i < 5; i++) bx(b, [-0.3 + i * 0.1, -0.052, 0.17], [0.05, 0.01, 0.12], core);
    // the cooling tower: a lathed waist, so it reads as a real hyperboloid, with a lip at the top
    const prof = [[0.2, 0.06], [0.175, 0.13], [0.16, 0.2], [0.145, 0.27], [0.135, 0.34], [0.14, 0.41], [0.15, 0.48], [0.17, 0.56], [0.165, 0.565]].map(([r, z]) => new THREE.Vector2(r, z));
    const lathe = new THREE.LatheGeometry(prof, 48); lathe.rotateX(Math.PI / 2);
    b.raw(lathe, conc, { loc: [0.22, -0.2, 0] });
    b.limb([0.22, -0.2, 0.5], [0.22, -0.2, 0.62], 0.12, steam, 32);
    for (const x of [-0.3, -0.18]) { b.limb([x, 0.3, 0.06], [x, 0.3, 0.72], 0.035, metal, 16, { r2: 0.028 }); b.ball([x, 0.3, 0.74], 0.03, red, [1, 1, 1], 12); }
    return b.finish("plant");
  },
  "house.glb": () => {
    const brick = mat("brick", [0.2, 0.12, 0.14], 0, 0.8), tile = mat("rooftile", [0.1, 0.09, 0.16], 0, 0.6), win = mat("windows", [1.0, 0.78, 0.45], 0.05), trim = mat("trim", [0.55, 0.52, 0.62], 0, 0.5);
    const b = builder();
    bx(b, [0, 0, 0.17], [0.34, 0.3, 0.34], brick);
    b.cone(tile, { vertices: 4, radius1: 0.27, depth: 0.14, loc: [0, 0, 0.41], rot: [0, 0, Math.PI / 4], scale: [1.0, 0.85, 1], smooth: false });
    for (const x of [-0.08, 0.08]) for (const z of [0.1, 0.24]) { bx(b, [x, -0.152, z], [0.07, 0.01, 0.07], win); bx(b, [x, 0.152, z], [0.07, 0.01, 0.07], win); bx(b, [x, -0.156, z - 0.04], [0.085, 0.012, 0.012], trim); bx(b, [x, 0.156, z - 0.04], [0.085, 0.012, 0.012], trim); }
    bx(b, [-0.172, 0, 0.24], [0.01, 0.07, 0.07], win); bx(b, [0.172, 0, 0.24], [0.01, 0.07, 0.07], win);
    bx(b, [0.12, 0.08, 0.46], [0.05, 0.05, 0.12], brick); bx(b, [0, 0, 0.005], [0.4, 0.36, 0.01], trim);
    return b.finish("house");
  },
  "flats.glb": () => {
    const conc = mat("block", [0.14, 0.15, 0.22], 0, 0.75), win = mat("windows", [1.0, 0.8, 0.5], 0.05), trim = mat("trim", [0.45, 0.46, 0.55], 0, 0.5), tank = mat("tank", [0.3, 0.26, 0.24], 0, 0.7);
    const b = builder();
    bx(b, [0, 0, 0.3], [0.32, 0.32, 0.6], conc); bx(b, [0, 0, 0.605], [0.34, 0.34, 0.02], trim, 0.005);
    for (let f = 0; f < 4; f++) for (const x of [-0.08, 0.08]) { const z = 0.1 + f * 0.13;
      bx(b, [x, -0.162, z], [0.07, 0.01, 0.07], win); bx(b, [x, 0.162, z], [0.07, 0.01, 0.07], win); bx(b, [-0.162, x, z], [0.01, 0.07, 0.07], win); bx(b, [0.162, x, z], [0.01, 0.07, 0.07], win); }
    for (let f = 0; f < 4; f++) bx(b, [0, 0, 0.05 + f * 0.13], [0.33, 0.33, 0.008], trim);   // floor lines
    b.limb([0.07, 0.06, 0.62], [0.07, 0.06, 0.72], 0.05, tank, 24); b.cyl(tank, { vertices: 24, radius: 0.052, depth: 0.012, loc: [0.07, 0.06, 0.725] });
    bx(b, [-0.07, -0.06, 0.65], [0.1, 0.08, 0.06], trim, 0.006);
    return b.finish("flats");
  },
});
