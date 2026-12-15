// Glyph Rain HQ: the letter tile, built in code (a bevelled glass slab on a thin glowing rim), so no model file ships.
import * as THREE from "three";
import { provide } from "../../kit/na3d.js";
import { builder, mat } from "../../kit/bl.js";
provide({
  "tile.glb": () => {
    const b = builder();
    const body = new THREE.MeshPhysicalMaterial({ name: "body", color: new THREE.Color().setRGB(0.05, 0.04, 0.11), roughness: 0.22, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.12 });
    const rim = mat("rim", [0.43, 0.9, 1.0], 2.0);
    b.box([0, 0, 0], [0.88, 0.22, 0.88], body, { bevel: 0.1, seg: 5 });
    b.box([0, 0.07, 0], [0.94, 0.1, 0.94], rim, { bevel: 0.05, seg: 3 });
    return b.finish("tile");
  },
});
