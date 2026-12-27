// Faultline Run: the HQ edition's detailed car, loaded from models/car.glb.
// The model is "Car Concept" (Eric Chadwick / DGG for the Khronos Group, CC BY 4.0),
// based on "Concept Car 004" by Unity Fan (CC0). The Khronos logo, licence plate and
// colour variants were removed, and the paint is replaced here with the Kestrel's yellow.
import * as THREE from "three";
import { GLTFLoader } from "../../hq/kit/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../../hq/kit/addons/libs/meshopt_decoder.module.js";

export const CAR_URL = new URL("../models/car.glb", import.meta.url).href;
const LEN = 4.6;   // the game's car is 4.6 m long, nose toward -z, wheels on y = 0

export function loadCar(env, { paint = 0xf2b705, url = CAR_URL } = {}) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url).then((gltf) => build(gltf.scene, env, paint));
}

function build(src, env, paintHex) {
  const yellow = new THREE.MeshPhysicalMaterial({ color: paintHex, roughness: 0.34, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 0.75 });   // a deep solid yellow; more reflection read as milky in a real browser
  // the reel's car has a black lower tail with a diffuser under its yellow haunches: paint the rear below the tail lights gloss black
  const uCarInv = { value: new THREE.Matrix4() }, uTail = { value: 1.2 };
  yellow.onBeforeCompile = (sh) => { 
    sh.uniforms.uCarInv = uCarInv; sh.uniforms.uTail = uTail;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uCarInv; varying vec3 vCarP;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvCarP = (uCarInv * modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCarP; uniform float uTail; float tailK; float barK;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ntailK = smoothstep(1.7, 1.78, vCarP.z) * (1.0 - smoothstep(0.83, 0.845, vCarP.y));\nbarK = smoothstep(1.98, 2.06, vCarP.z) * smoothstep(0.835, 0.845, vCarP.y) * (1.0 - smoothstep(0.868, 0.878, vCarP.y)) * (1.0 - smoothstep(0.78, 0.86, abs(vCarP.x)));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), max(tailK, barK));")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - 0.85 * tailK; material.roughness = mix(material.roughness, 0.55, tailK);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.02, 0.012) * uTail * barK;");
  };
  yellow.customProgramCacheKey = () => "fr-yellow-tail";
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0d11, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.74, specularIntensity: 0.035, envMap: env, envMapIntensity: 1.6 });   // no mirror-sharp sun spark on the engine-cover glass
  let brake = null, head = null, signal = null;
  const swap = new Map();
  src.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !/^Interior/.test(o.name) && !/^Interior/.test(o.parent?.name || "");
    o.receiveShadow = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      if (swap.has(m)) return swap.get(m);
      let n = m;
      const nm = m.name || "";
      if (nm === "Paint 1 Carmine") { n = yellow; if (m.normalMap) { yellow.normalMap = m.normalMap; yellow.normalScale.set(0.12, 0.12); } if (m.aoMap) { yellow.aoMap = m.aoMap; yellow.aoMapIntensity = 0.6; } }
      else if (nm === "Glass") n = glass;
      else {
        n.envMap = env;
        n.envMapIntensity = /Paint/.test(nm) ? 1.4 : /Rim|Mirror|Disc|Hardware/.test(nm) ? 1.3 : 0.7;
        if (n.transmission) n.transmission = 0;
        if (/Paint 2/.test(nm)) { n.clearcoat = 1; n.clearcoatRoughness = 0.05; n.roughness = 0.35; }
        if (nm === "Brakelight") { brake = n; n.emissive.setRGB(1, 0.04, 0.02); n.emissiveIntensity = 2; }
        if (nm === "Headlight") { head = n; n.emissive.setRGB(1, 0.97, 0.9); n.emissiveIntensity = 7; }
        if (nm === "Signallight") { signal = n; n.emissiveIntensity = 0.6; }
        if (nm === "Dashboard") n.emissiveIntensity = 0.15;
        if (nm === "Mirror") n.roughness = 0.18;   // a perfect mirror caught the sun as a white spark   // the cabin screens glowed through the rear glass like a lamp
        if (nm === "Interior 3 Carmine") n.color.setRGB(0.04, 0.04, 0.045);   // dark cabin, so the yellow carries the colour
      }
      swap.set(m, n); return n;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });

  // turn it to face -z, scale to 4.6 m, centre it, sit it on y = 0
  const turn = new THREE.Group(); turn.add(src);
  src.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(src);
  const headPos = new THREE.Vector3(); let hp = false;
  src.traverse((o) => { if (!hp && /Headlights?$/.test(o.name)) { o.getWorldPosition(headPos); hp = true; } });
  const longZ = (box.max.z - box.min.z) >= (box.max.x - box.min.x);
  if (!longZ) turn.rotation.y = headPos.x > (box.min.x + box.max.x) / 2 ? Math.PI / 2 : -Math.PI / 2;
  else if (headPos.z > (box.min.z + box.max.z) / 2) turn.rotation.y = Math.PI;
  const root = new THREE.Group(); root.add(turn); root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(turn);
  const k = LEN / (box.max.z - box.min.z); turn.scale.set(k * 0.88, k, k);   // a touch narrower, like the reel's car root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(turn);
  turn.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  root.updateMatrixWorld(true);

  // a carbon diffuser with tall blades under the black tail, like the reel's car
  const carbon = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.45, metalness: 0.3, envMap: env, envMapIntensity: 0.8 });
  const dif = new THREE.Group(); root.add(dif);
  const blade = new THREE.BoxGeometry(0.03, 0.24, 0.5);
  for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(blade, carbon); b.position.set(i * 0.18, 0.4, 1.95); b.rotation.x = -0.3; b.castShadow = true; dif.add(b); }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.5), carbon); floor.position.set(0, 0.3, 1.93); floor.rotation.x = -0.3; dif.add(floor);
  for (const sd of [-1, 1]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.35, metalness: 1, envMap: env, side: THREE.DoubleSide })); ex.rotation.x = Math.PI / 2; ex.position.set(sd * 0.1, 0.5, 2.2); dif.add(ex);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 18), new THREE.MeshBasicMaterial({ color: 0x050505 })); hole.position.set(sd * 0.1, 0.5, 2.19); dif.add(hole); }

  // an invisible block that only casts shadow: the model's open underbody let sun spots through onto the road under the car
  const occ = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.6, 4.2), new THREE.MeshBasicMaterial({ color: 0x050505, colorWrite: false, depthWrite: false }));
  occ.position.set(0, 0.55, 0.05); occ.castShadow = true; occ.renderOrder = -1; root.add(occ);

  // wheels: spin about the axle (world X at load time), steer the fronts about the vertical
  const wheels = [];
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  src.traverse((o) => {
    const m = /^Wheel(Front|Rear)(L|R)$/.exec(o.name); if (!m) return;
    const pq = new THREE.Quaternion(); o.parent.getWorldQuaternion(pq); pq.invert();
    const axle = X.clone().applyQuaternion(pq).normalize(), up = Y.clone().applyQuaternion(pq).normalize();
    wheels.push({ o, q0: o.quaternion.clone(), axle, up, front: m[1] === "Front" });
  });
  // brake calipers stay put while the wheel turns: lift them out of the spinning wheel node
  const pads = []; src.traverse((o) => { if (/BrakePad$/.test(o.name)) pads.push(o); });
  for (const p of pads) p.parent.parent.attach(p);
  const box2 = new THREE.Box3().setFromObject(root);
  let spin = 0; const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  function update(dt, v, steer, braking) {
    root.updateWorldMatrix(true, false); uCarInv.value.copy(root.matrixWorld).invert();
    spin -= Math.min((v * dt) / (0.38 * k), 0.5);   // capped per frame: faster spokes strobe and look like the wheels judder or run backwards
    for (const w of wheels) {
      qa.setFromAxisAngle(w.axle, spin);
      if (w.front) { qb.setFromAxisAngle(w.up, -steer * 0.35); qa.premultiply(qb); }
      w.o.quaternion.copy(qa).multiply(w.q0);
    }
    if (brake) brake.emissiveIntensity = braking ? 6 : 2;
    uTail.value = braking ? 4 : 1.2;
  }
  return { root, update, occ, brake, head, signal, paint: yellow, size: box2.getSize(new THREE.Vector3()), wheels: wheels.length };
}
