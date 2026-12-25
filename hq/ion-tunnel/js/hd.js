// Ion Tunnel in 3D: the same tube, built for real. A glowing grid tube runs off into the haze, the walls are solid slabs with
// lit edges, spin rings turn as you close in, boost gates are amber hoops and ions are spinning crystals. The craft is the
// Blender model in models/craft.glb, riding the tube wall with its engines lit. The camera sits exactly where the flat look's
// does (same field of view, same vanishing point), so nothing you can see in one look is hidden in the other.
// The game itself runs unchanged; this only draws it.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;   // soft highlights, so the glow never hides a gap
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x02040f);
  scene.environment = K.cityEnv(renderer, { sky: [0.01, 0.02, 0.06], horizon: [0.1, 0.25, 0.6], intensity: 0.7, seed: 23 });
  const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 60);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const ION = [60, 140, 255], CY = [95, 246, 255], AMBER = [255, 190, 40], WALL = [255, 40, 100], SPIN = [176, 102, 255];

  // world units: the tube is R across its radius; one metre of track is MZ deep (the same squeeze as the flat look)
  const R = 3, MZ = R / S.view.zs, DEPTH = S.DRAW * MZ;
  const Zd = (d) => -d * MZ;                                     // metres ahead to three's z (forward is -z)
  const world = add(new THREE.Group());                          // everything on the tube turns with the camera's roll

  add(new THREE.HemisphereLight(0x4a7cff, 0x08060f, 0.9));
  const key = add(new THREE.DirectionalLight(0xbfd8ff, 0.8)); key.position.set(0, 2, 4);
  const craftLight = add(new THREE.PointLight(0x5ff6ff, 5, 4, 1.6));

  // ---------- the tube: one cylinder, drawn from the inside by a shader with rings every 10 m and 24 rails ----------
  const tubeU = { uS: { value: 0 }, uCam: { value: 0 }, uDepth: { value: DEPTH }, uMZ: { value: MZ }, uBoost: { value: 0 }, uCol: { value: lin(ION, 1) }, uHot: { value: lin(AMBER, 1) }, uRail: { value: lin(CY, 1) } };
  const tubeGeo = new THREE.CylinderGeometry(R, R, DEPTH + 6, 96, 1, true).rotateX(Math.PI / 2).translate(0, 0, -(DEPTH + 6) / 2 + 3);
  const tube = add(new THREE.Mesh(tubeGeo, new THREE.ShaderMaterial({ uniforms: tubeU, side: THREE.BackSide, depthWrite: true,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uS, uCam, uDepth, uMZ, uBoost; uniform vec3 uCol, uHot, uRail; varying vec3 vP;
      float line(float x, float w){ float f = abs(fract(x) - 0.5); return smoothstep(0.5 - w, 0.5, f); }
      void main(){
        float d = -vP.z / uMZ;                                     // metres ahead
        float m = (d + uS) / 10.0;                                 // rings every 10 m, every 5th brighter
        float ring = line(m, 0.06 * clamp(1.0 - d / 300.0, 0.3, 1.0)), major = line(m / 5.0, 0.014);
        float th = atan(vP.x, -vP.y) + uCam;                       // the angle round the tube, fixed to the world
        float rail = line(th / 6.2831853 * 24.0, 0.05), bigRail = line(th / 6.2831853 * 4.0, 0.012);
        float fade = clamp(1.0 - d / uDepth, 0.0, 1.0); fade *= fade; float nearF = clamp(1.0 + d / 30.0, 0.0, 1.0);
        vec3 base = mix(vec3(0.006, 0.012, 0.04), vec3(0.02, 0.05, 0.14), fade);
        vec3 lc = mix(uCol, uHot, uBoost);
        vec3 c = base + lc * (ring * 0.32 + major * 0.5) * fade + uRail * (rail * 0.16 + bigRail * 0.45) * fade;
        c += lc * 0.07 * (1.0 - fade);                             // the far end glows a little: where the tube goes
        gl_FragColor = vec4(c * nearF + base * (1.0 - nearF), 1.0);
      }` })));
  tube.renderOrder = -5;
  // the glow where the tube vanishes
  const farGlow = add(K.glowSprite(lin(ION, 0.6), R * 2.4, 1.2)); farGlow.position.set(0, 0, -DEPTH - 1);

  // ---------- the craft: the Blender model, or a plain wedge while it loads (or if it can't) ----------
  const MATS = {
    hull: new THREE.MeshStandardMaterial({ color: 0x141a2e, metalness: 0.85, roughness: 0.3, envMapIntensity: 1.3 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x9aa6c0, metalness: 0.9, roughness: 0.25, envMapIntensity: 1.5 }),
    trim: new THREE.MeshBasicMaterial({ color: lin(CY, 1.6), toneMapped: false }),
    canopy: new THREE.MeshStandardMaterial({ color: 0x1d4d8f, metalness: 0.3, roughness: 0.05, envMapIntensity: 2.2 }),
    nozzle: new THREE.MeshBasicMaterial({ color: lin(CY, 2.2), toneMapped: false }),
  };
  const CRAFT = 0.3;                                             // model units to world units: about 0.6 across the wings
  const craftPivot = add(new THREE.Group()), craftBody = add(new THREE.Group(), craftPivot);
  craftBody.position.set(0, -R * 0.86, 0);
  let craftMesh = add(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 3).rotateX(-Math.PI / 2).scale(1, 0.35, 1), MATS.hull), craftBody);
  const ghostPivot = add(new THREE.Group()), ghostBody = add(new THREE.Group(), ghostPivot); ghostBody.position.set(0, -R * 0.86, 0);
  const ghostMat = new THREE.MeshBasicMaterial({ color: lin(ION, 0.9), transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
  let ghostMesh = add(new THREE.Mesh(craftMesh.geometry, ghostMat), ghostBody);
  const flame = add(K.glowSprite(lin(CY, 1), 0.7, 1.6), craftBody); flame.position.set(0, 0.02, 0.38);
  K.model(new URL("../models/craft.glb", import.meta.url).href).then((root) => {
    root.traverse((m) => { if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
      const swap = mats.map((mm) => MATS[(mm.name || "").split(".")[0]] || MATS.hull); m.material = Array.isArray(m.material) ? swap : swap[0]; });
    root.scale.setScalar(CRAFT); craftBody.remove(craftMesh); craftMesh = root; craftBody.add(root);
    const gh = root.clone(true); gh.traverse((m) => { if (m.isMesh) m.material = ghostMat; }); ghostBody.remove(ghostMesh); ghostMesh = gh; ghostBody.add(gh);
  }).catch((e) => console.warn("Ion Tunnel's craft model didn't load, using a plain wedge:", e));

  // ---------- walls: one slab per closed arc, built once per wall and kept while it is in view ----------
  const wallMat = { wall: new THREE.MeshStandardMaterial({ color: lin(WALL, 0.14), emissive: lin(WALL, 0.18), metalness: 0.5, roughness: 0.35, envMapIntensity: 0.9, transparent: true, opacity: 1 }),
    spin: new THREE.MeshStandardMaterial({ color: lin(SPIN, 0.14), emissive: lin(SPIN, 0.18), metalness: 0.5, roughness: 0.35, envMapIntensity: 0.9, transparent: true, opacity: 1 }) };
  const edgeMat = { wall: new THREE.LineBasicMaterial({ color: lin([255, 120, 160], 1.6), toneMapped: false, transparent: true }),
    spin: new THREE.LineBasicMaterial({ color: lin([210, 160, 255], 1.6), toneMapped: false, transparent: true }) };
  const THICK = 3 * MZ;                                          // 3 m deep
  function sectorShape(b0, b1, ro, ri) {   // an angle θ sits at (r sin θ, -r cos θ): the bottom of the tube is θ = 0
    const sh = new THREE.Shape(), n = Math.max(4, Math.ceil((b1 - b0) / 0.08));
    for (let i = 0; i <= n; i++) { const th = b0 + (b1 - b0) * i / n, x = ro * Math.sin(th), y = -ro * Math.cos(th); i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    for (let i = n; i >= 0; i--) { const th = b0 + (b1 - b0) * i / n; sh.lineTo(ri * Math.sin(th), -ri * Math.cos(th)); }
    sh.closePath(); return sh;
  }
  const built = new Map();   // wall object -> its group
  function buildWall(o) {
    const g = new THREE.Group(), kind = o.kind === "spin" ? "spin" : "wall", mat = wallMat[kind].clone(), em = edgeMat[kind].clone();   // its own materials, so it can fade on its own
    mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 1;   // faces pushed back a hair, so the lit edges drawn on them don't break into dashes
    g.userData.mats = [mat, em];
    // the closed arcs, measured with the spin taken out (the group turns instead)
    const segs = S.blocked({ ...o, spin: 0 }, o.s);
    for (const [b0, b1] of segs) {
      const geo = new THREE.ExtrudeGeometry(sectorShape(b0, b1, R * 0.995, R * 0.42), { depth: THICK, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -THICK);
      g.add(new THREE.Mesh(geo, mat)); g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), em));
    }
    if (kind === "spin") {   // arrows on the face show which way it turns
      const dir = Math.sign(o.spin), am = new THREE.MeshBasicMaterial({ color: lin([240, 230, 255], 1.4), toneMapped: false, side: THREE.DoubleSide }); g.userData.mats.push(am);   // freed with the wall
      for (const [b0, b1] of segs) { const n = Math.max(1, Math.floor((b1 - b0) / 0.7));
        for (let i = 0; i < n; i++) { const th = b0 + (i + 0.5) * (b1 - b0) / n, r = R * 0.71, sz = 0.16;
          const tri = new THREE.Mesh(new THREE.CircleGeometry(sz, 3), am); tri.position.set(r * Math.sin(th), -r * Math.cos(th), 0.01); tri.rotation.z = th + (dir > 0 ? 0 : Math.PI); g.add(tri); } }
    }
    add(g, world); built.set(o, g); return g;
  }
  function dropWall(o) { const g = built.get(o); if (!g) return; world.remove(g); g.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); for (const m of g.userData.mats) m.dispose(); built.delete(o); }

  // ---------- gates, ions, the finish ring, dust and sparks ----------
  const gateGeo = new THREE.TorusGeometry(R * 0.8, R * 0.025, 8, 24, 1);   // arc length set per gate by scaling round a unit arc
  const gateMat = new THREE.MeshBasicMaterial({ color: lin(AMBER, 1.5), toneMapped: false, transparent: true });
  const gatePool = []; const gateGet = (i) => gatePool[i] || (gatePool[i] = (() => { const gg = new THREE.Group(); for (const rr of [0.97, 0.64]) { const m = new THREE.Mesh(new THREE.TorusGeometry(R * rr, R * 0.018, 6, 24, 0.62), gateMat); m.rotation.z = -Math.PI / 2 - 0.31; gg.add(m); }
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 3).rotateX(-Math.PI / 2), gateMat); chev.position.set(0, -R * 0.8, 0); gg.add(chev); return add(gg, world); })());
  const ionGeo = new THREE.OctahedronGeometry(0.09), ionMat = new THREE.MeshBasicMaterial({ color: lin(CY, 1.8), toneMapped: false });
  const ions = add(new THREE.InstancedMesh(ionGeo, ionMat, 120), world); ions.frustumCulled = false;
  const finish = add(new THREE.Group(), world); { const n = 24; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(R * 0.985, R * 0.03, 6, 4, TAU / n), new THREE.MeshBasicMaterial({ color: i % 2 ? lin([255, 255, 255], 1.4) : lin([255, 210, 63], 1.4), toneMapped: false })); m.rotation.z = i * TAU / n; finish.add(m); } }
  const dustMat = new THREE.MeshBasicMaterial({ color: lin([190, 220, 255], 0.7), toneMapped: false, transparent: true, opacity: 0.6, depthWrite: false });
  const dust = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.015, 0.015, 1), dustMat, 90)); dust.frustumCulled = false;
  const dustP = Array.from({ length: 90 }, () => ({ z: Math.random() * S.DRAW, th: Math.random() * TAU, rr: 0.7 + Math.random() * 0.28 }));
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const sparks = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), sparkMat, 160)); sparks.frustumCulled = false; sparks.setColorAt(0, new THREE.Color());

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.35, 0.9], vignette: 0.75, grain: 0.02 });
  let w = 0, h = 0;
  function size() {
    const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h);
  }
  // the camera: behind the craft and towards the tube's middle, with the same focal length and vanishing point as the flat look
  function placeCamera() {
    const v = S.view, sh = S.shake * S.shake * 0.12 * (CALM() ? 0.15 : 1);
    camera.aspect = w / h; camera.fov = 2 * Math.atan((h / 2) / v.f) * 180 / Math.PI;
    camera.setViewOffset(w, h, 0, h / 2 - v.cy, w, h);   // put the tube's far end where the flat look puts it
    camera.position.set(sh ? (Math.random() - 0.5) * sh : 0, -v.yc * R + (sh ? (Math.random() - 0.5) * sh : 0), v.z0 * R);
    camera.rotation.set(0, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), EU = new THREE.Euler(), CC = new THREE.Color();
  const onRing = (th, rr) => P.set(rr * R * Math.sin(th), -rr * R * Math.cos(th), 0);
  function render(dt) {
    size(); placeCamera();
    const s = S.s, cam = S.cam, t = S.t, v = S.speed, boost = S.boost;
    tubeU.uS.value = s; tubeU.uCam.value = cam; tubeU.uBoost.value = clamp(boost / 0.25, 0, 1);
    world.rotation.z = -cam;                                       // world angles are fixed to the track: turn them by the camera's roll
    // walls
    const live = new Set();
    for (const o of S.obs) {
      const d = o.s - s; if (d < -2 || d > S.DRAW) continue; live.add(o);
      const g = built.get(o) || buildWall(o);
      g.position.z = Zd(d); g.rotation.z = o.spin * Math.max(0, o.s - s);
      const fade = clamp(1 - (d - S.DRAW * 0.6) / (S.DRAW * 0.4), 0, 1), op = (o.hit ? 0.3 : 1) * fade * (d < 0 ? clamp(1 + d / 2, 0, 1) : 1);
      g.visible = op > 0.01; g.userData.mats[0].opacity = op; g.userData.mats[0].depthWrite = op > 0.95; g.userData.mats[1].opacity = op;
    }
    for (const o of [...built.keys()]) if (!live.has(o)) dropWall(o);
    // gates
    let gi = 0;
    for (const gt of S.gates) { const d = gt.s - s; if (gt.got || d < -2 || d > S.DRAW) continue; const gg = gateGet(gi++); gg.visible = true; gg.position.z = Zd(d); gg.rotation.z = gt.a; gg.scale.setScalar(1); }
    for (let i = gi; i < gatePool.length; i++) gatePool[i].visible = false;
    // ions
    let ni = 0;
    for (const io of S.ions) { const d = io.s - s; if (io.got || d < -2 || d > S.DRAW || ni >= 120) continue;
      onRing(io.a, 0.86); P.z = Zd(d); QT.setFromEuler(EU.set(t * 3 + io.s, t * 2, 0)); SC.setScalar(1); M4.compose(P, QT, SC); ions.setMatrixAt(ni++, M4); }
    ions.count = ni; ions.instanceMatrix.needsUpdate = true;
    // the finish
    const tr = S.track; finish.visible = S.mode === "trial" && !!tr && tr.len - s < S.DRAW && tr.len - s > -3; if (finish.visible) finish.position.z = Zd(tr.len - s);
    // dust streaks, longer the faster you go
    const len = Math.min(30, v * 0.06) * (1 + boost * 2) * MZ;
    for (let i = 0; i < dustP.length; i++) { const p = dustP[i]; p.z -= v * dt; if (p.z < -20) { p.z += S.DRAW + 20; p.th = Math.random() * TAU; p.rr = 0.7 + Math.random() * 0.28; }
      onRing(p.th - cam, p.rr); P.z = Zd(p.z) - len / 2; QT.identity(); SC.set(1, 1, len); M4.compose(P, QT, SC); dust.setMatrixAt(i, M4); }
    dust.instanceMatrix.needsUpdate = true; dustMat.color.copy(boost > 0.05 ? lin([255, 220, 140], 0.8) : lin([190, 220, 255], 0.7));
    // sparks
    let si = 0;
    for (const sp of S.sparks) { if (si >= 160) break; onRing(sp.a - cam, sp.rr); P.z = Zd(sp.z); QT.identity(); SC.setScalar(clamp(sp.life * 2, 0.1, 1)); M4.compose(P, QT, SC); sparks.setMatrixAt(si, M4); sparks.setColorAt(si, CC.copy(lin(sp.c, 2))); si++; }
    sparks.count = si; sparks.instanceMatrix.needsUpdate = true; if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    // the craft: rides the wall at its angle, banks into turns, hidden once it's wrecked
    const pose = S.craftPose(), over = S.over, gone = S.state === "crash" && over && over.t > 0.15;
    craftPivot.rotation.z = pose.phi; craftBody.rotation.set(0, 0, -pose.bank * 0.55); craftPivot.visible = !gone && !(S.inv > 0 && Math.floor(t * 14) % 2);
    flame.material.color.copy(boost > 0.05 ? lin(AMBER, 1.4) : lin(CY, 1)); flame.scale.setScalar(0.5 + Math.min(1, v / 170) * 0.4 + boost);
    MATS.nozzle.color.copy(boost > 0.05 ? lin(AMBER, 2.4) : lin(CY, 2.2));
    onRing(pose.phi, 0.7); craftLight.position.set(P.x, P.y, 0.3);
    // the ghost of your best lap
    const gh = S.mode === "trial" && (S.state === "play" || S.state === "done") ? S.ghostAt(S.elapsed) : null;
    ghostPivot.visible = !!gh && !gh.done && gh.s - s > -8 && gh.s - s < S.DRAW;
    if (ghostPivot.visible) { ghostPivot.rotation.z = gh.a - cam; ghostPivot.position.z = Zd(gh.s - s); }
    // the grade: boost blurs the edges, a crash flashes red
    post.grade.uniforms.speed.value = CALM() ? 0 : clamp(boost * 1.6, 0, 0.5);
    const fl = S.flash * (CALM() ? 0.15 : 1); post.grade.uniforms.tint.value.set(1 + fl * 0.5, 1 - fl * 0.35, 1 - fl * 0.2); post.grade.uniforms.flash.value = 0;
    post.render(dt);
  }
  size(); placeCamera();
  return { ok: true, render };
}
