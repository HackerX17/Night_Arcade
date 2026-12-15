// Ion Tunnel HQ: the racing craft, built in code so no model file ships. Nose points to -z, engines at +z.
// The game swaps in its own materials by name: hull, panel, trim, canopy, nozzle.
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "craft.glb": () => {
    const b = builder();
    const hull = mat("hull", [0.07, 0.09, 0.16], 0, 0.28, 0.85), panel = mat("panel", [0.6, 0.66, 0.78], 0, 0.22, 0.9), trim = mat("trim", [0.37, 0.96, 1], 4);
    const canopy = mat("canopy", [0.12, 0.3, 0.6], 0, 0.05, 0.2), nozzle = mat("nozzle", [0.35, 0.75, 1], 6);
    // the delta wing: a thin swept slab, seen from above
    const wingPts = [[0, -0.98], [0.3, -0.55], [1.0, 0.62], [1.05, 0.8], [0.5, 0.86], [0.32, 0.98], [-0.32, 0.98], [-0.5, 0.86], [-1.05, 0.8], [-1.0, 0.62], [-0.3, -0.55]];
    const sh = new THREE.Shape(); wingPts.forEach(([x, z], i) => sh[i ? "lineTo" : "moveTo"](x, -z)); sh.closePath();
    const wing = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 1 });
    wing.rotateX(-Math.PI / 2); wing.translate(0, -0.116, 0); b.raw3(wing, hull);
    // the fuselage: a long smooth body down the middle
    const fus = new THREE.SphereGeometry(1, 40, 20); fus.scale(0.2, 0.15, 1.0); fus.translate(0, -0.03, 0); b.raw3(fus, hull);
    // engine pods and their glowing nozzles
    for (const s of [-1, 1]) {
      const pod = new THREE.CylinderGeometry(0.085, 0.1, 0.5, 28); pod.rotateX(Math.PI / 2); pod.translate(s * 0.16, -0.05, 0.75); b.raw3(pod, hull);
      const ring = new THREE.TorusGeometry(0.088, 0.012, 8, 28); ring.translate(s * 0.16, -0.05, 1.0); b.raw3(ring, hull);
      const noz = new THREE.CylinderGeometry(0.075, 0.075, 0.03, 28); noz.rotateX(Math.PI / 2); noz.translate(s * 0.16, -0.05, 1.01); b.raw3(noz, nozzle);
      // tail fins, canted out a little
      const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.34, 0); fin.lineTo(0.38, 0.2); fin.lineTo(0.22, 0.2); fin.closePath();
      const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 });
      fg.translate(0, 0, -0.009); fg.rotateY(-Math.PI / 2); fg.rotateZ(-s * 0.2); fg.translate(s * 0.42, -0.07, 0.56); b.raw3(fg, hull);
      b.limb3([s * 0.42, -0.06, 0.6], [s * (0.42 + 0.2 * 0.2), 0.125, 0.79], 0.007, trim, 6);
      // glowing edges along the leading edge, the wingtip and the trailing edge
      b.limb3([s * 0.04, -0.09, -0.96], [s * 0.3, -0.09, -0.55], 0.008, trim, 6);
      b.limb3([s * 0.3, -0.09, -0.55], [s * 1.0, -0.09, 0.62], 0.008, trim, 6);
      b.limb3([s * 1.0, -0.09, 0.62], [s * 1.042, -0.09, 0.8], 0.008, trim, 6);
      b.limb3([s * 1.042, -0.09, 0.8], [s * 0.5, -0.09, 0.86], 0.006, trim, 6);
      // a lit strake along the body side and wingtip light pods
      b.limb3([s * 0.19, -0.02, -0.33], [s * 0.2, -0.03, 0.6], 0.006, trim, 6);
      b.ball([s * 1.03, -0.8, -0.09], 0.025, trim, [1.4, 1, 1], 12);
      // the pale wing panels on top of each wing
      b.box3([s > 0 ? 0.3 : -0.78, -0.069, -0.098], [s > 0 ? 0.78 : -0.3, -0.057, 0.522], panel, { bevel: 0.004 });
      b.box3([s > 0 ? 0.3 : -0.78, -0.066, 0.2], [s > 0 ? 0.78 : -0.3, -0.06, 0.212], trim);
    }
    b.limb3([0, 0.02, -0.98], [0, 0.11, -0.6], 0.006, trim, 6);
    b.limb3([0, 0.124, 0.12], [0, 0.124, 0.6], 0.008, trim, 6);
    // the cockpit canopy
    const cnp = new THREE.SphereGeometry(1, 36, 18); cnp.scale(0.11, 0.09, 0.36); cnp.translate(0, 0.037, -0.258); b.raw3(cnp, canopy);
    return b.finish("craft");
  },
});
