// Tetherline in 3D: the same swing seen side-on through a real lens. The roofs are the tops of real towers with lit
// windows that run down to a street of moving car lights; the city stands behind in three depths. The anchors are lit
// rings on cables, the swinger is a Blender model that hangs from the tether by both hands, and the tether itself is the
// brightest line on screen, turning gold in the window for a perfect release. Lighting is soft: ACES at 1.0 and gentle
// bloom, so the anchor a press would catch always reads first.
// The game itself runs unchanged; this file only draws it.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const CALM = () => !!window.ARCADE_CALM;
const DEPTH = 3;   // how deep each tower is, front to back

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 500);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const VIOLET = [180, 140, 255], GOLD = [255, 210, 63], AMBER = [255, 170, 60], RED = [255, 90, 90], CYAN = [110, 231, 255], MAG = [255, 79, 184];
  const SKY_TOP = [7, 5, 26], SKY_LOW = [58, 18, 80];

  scene.background = lin(SKY_TOP, 1);
  scene.fog = new THREE.Fog(lin(SKY_LOW, 0.5), 45, 190);
  const hemi = add(new THREE.HemisphereLight(0x8a90d0, 0x180820, 0.6));
  const key = add(new THREE.DirectionalLight(0xdfe8ff, 1.0)); key.position.set(-6, 14, 12);
  const rim = add(new THREE.DirectionalLight(0xff4fb8, 0.35)); rim.position.set(6, 2, -10);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.45 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- sky and moon ----------
  const skyMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { a: { value: lin(SKY_TOP, 1) }, b: { value: lin(SKY_LOW, 0.9) } },
    vertexShader: "varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 a, b; varying float vY; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(0.1, 0.8, vY)), 1.0); }" });
  const sky = add(new THREE.Mesh(new THREE.PlaneGeometry(1000, 300), skyMat));
  const moon = add(new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.94, 0.86).multiplyScalar(1.3), fog: false })));
  const halo = add(K.glowSprite(0xffe6c8, 24, 0.45)); halo.material.fog = false;

  // ---------- window texture shared by every tower ----------
  const winTex = (() => { let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (R() < 0.3) { g.fillStyle = ["#ffd9a0", "#bfe6ff", "#fff1d0", "#ffd0f0"][Math.floor(R() * 4)]; g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x0c0e16, roughness: 0.8, metalness: 0.3, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1c2030, roughness: 0.6, metalness: 0.5 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: lin(CYAN, 1.5) });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  // ---------- the far city: three depths, tiled so it never runs out ----------
  const PERIOD = 420, far = [];
  { let s = 29; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
    for (const [z, h0, h1, w0, w1, gap] of [[-30, 10, 30, 4, 9, 2], [-60, 18, 48, 6, 12, 3], [-105, 26, 70, 9, 18, 4]]) {
      const list = []; for (let x = 0; x < PERIOD;) { const w = w0 + R() * (w1 - w0), h = h0 + R() * (h1 - h0); list.push([x + w / 2, w, h, R()]); x += w + R() * gap; }
      const tm = new THREE.InstancedMesh(boxGeo, towerMat, list.length * 2);
      list.forEach(([x, w, h, k], i) => { for (const c of [0, 1]) { M.compose(V.set(x + c * PERIOD, h / 2 - 20, z), Q.identity(), Sc.set(w, h + 40, w * 0.8)); tm.setMatrixAt(i * 2 + c, M); tm.setColorAt(i * 2 + c, col.setScalar(0.45 + k * 0.5)); } });
      add(tm); far.push(tm);
    }
  }

  // ---------- the street: dark ground, a magenta haze, car lights that stream both ways ----------
  const street = add(new THREE.Mesh(new THREE.PlaneGeometry(600, 60), new THREE.MeshStandardMaterial({ color: 0x07040f, roughness: 0.4, metalness: 0.6 }))); street.rotation.x = -Math.PI / 2; street.position.y = -0.5;
  const haze = add(new THREE.Mesh(new THREE.PlaneGeometry(600, 10), new THREE.MeshBasicMaterial({ color: lin(MAG, 0.5), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  { const g = haze.geometry, col = []; const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0 ? 0 : 1; col.push(k, k, k); } g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); haze.material.vertexColors = true; }
  const CARS = 40, cars = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), CARS), carData = [];
  for (let i = 0; i < CARS; i++) { const dir = i % 2 ? 1 : -1; carData.push({ dir, lane: (i % 4) * 1.6 + 2, sp: 14 + (i % 5) * 3, off: i * 37 % 300 }); cars.setColorAt(i, dir > 0 ? lin(RED, 1.6) : lin([255, 240, 200], 1.6)); }
  add(cars);

  // ---------- the roofs you land on: one tower each, made as they come into view ----------
  const roofs = new Map();
  function makeRoof(r) {
    const g = new THREE.Group(), len = r.x1 - r.x0, H = r.top + 40;
    const geo = new THREE.BoxGeometry(len, H, DEPTH); const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 4, uv.getY(i) * H / 8);   // windows stay the same size on every tower
    const body = add(new THREE.Mesh(geo, towerMat), g); body.position.set((r.x0 + r.x1) / 2, r.top - H / 2 - 0.15, 0);
    const slab = add(new THREE.Mesh(boxGeo, roofMat), g); slab.scale.set(len + 0.3, 0.3, DEPTH + 0.3); slab.position.set((r.x0 + r.x1) / 2, r.top - 0.15, 0);
    const edge = add(new THREE.Mesh(boxGeo, edgeMat), g); edge.scale.set(len + 0.3, 0.06, 0.04); edge.position.set((r.x0 + r.x1) / 2, r.top - 0.03, DEPTH / 2 + 0.17);
    if (len > 10) { const ant = add(new THREE.Mesh(boxGeo, roofMat), g); ant.scale.set(0.08, 2.4, 0.08); ant.position.set(r.x1 - 2, r.top + 1.2, -0.6);
      const lamp = add(K.glowSprite(lin(RED, 1), 1.2, 1.1), g); lamp.position.set(r.x1 - 2, r.top + 2.5, -0.6); g.userData.lamp = lamp; }
    scene.add(g); return { g, geo };
  }

  // ---------- models: anchor ring, swinger, drone, each with a simple stand-in until the file arrives ----------
  let anchorProto = null, droneProto = null;
  const anchors = new Map(), drones = new Map();
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x3a3450 });
  function ringStandIn() { const m = new THREE.MeshStandardMaterial({ color: 0xd8d0ff, metalness: 0.8, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.4 }); return new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 32), m); }
  function makeAnchor(a) {
    const g = new THREE.Group(); g.position.set(a.x, a.y, 0);
    const ring = anchorProto ? anchorProto.clone(true) : ringStandIn(); g.add(ring); g.userData.model = !!anchorProto;
    const cable = add(new THREE.Mesh(boxGeo, cableMat), g); cable.scale.set(0.03, 40, 0.03); cable.position.y = 20.5;
    const glow = add(K.glowSprite(lin(VIOLET, 1), 2.4, 0.9), g);
    const core = add(K.glowSprite(0xffffff, 0.5, 1.2), g);
    scene.add(g); return { g, glow, core };
  }
  function makeDrone() {
    const g = new THREE.Group(); let rotors = [];
    if (droneProto) { const d = droneProto.clone(true); d.traverse((o) => { if (/^rotor/.test(o.name)) rotors.push(o); }); g.add(d); }
    else { const m = new THREE.MeshStandardMaterial({ color: 0x26203a, metalness: 0.6, roughness: 0.4 }); const b = new THREE.Mesh(boxGeo, m); b.scale.set(0.9, 0.25, 0.9); g.add(b); }
    const eye = add(K.glowSprite(lin(RED, 1), 2.2, 1), g); eye.position.z = 0.4;
    scene.add(g); return { g, rotors, eye, model: !!droneProto };
  }
  const swinger = add(new THREE.Group()); let body = null;
  { const m = new THREE.MeshStandardMaterial({ color: 0x2a2f48, roughness: 0.5, metalness: 0.3 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8), m); torso.position.y = -0.78;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), m); head.position.y = -0.4;
    body = new THREE.Group(); body.add(torso, head); swinger.add(body); }
  const SCALE = 0.85;
  swinger.scale.setScalar(SCALE);
  const playerLight = add(new THREE.PointLight(lin(CYAN, 1), 2.4, 6, 2));
  const playerGlow = add(K.glowSprite(lin(CYAN, 1), 1.8, 0.5));
  K.model(new URL("../models/anchor.glb", import.meta.url).href).then((r) => { anchorProto = r; for (const [id, o] of anchors) { scene.remove(o.g); } anchors.clear(); }).catch((e) => console.warn("Tetherline's anchor model didn't load:", e));
  K.model(new URL("../models/drone.glb", import.meta.url).href).then((r) => { droneProto = r; for (const [id, o] of drones) scene.remove(o.g); drones.clear(); }).catch((e) => console.warn("Tetherline's drone model didn't load:", e));
  K.model(new URL("../models/swinger.glb", import.meta.url).href).then((r) => { swinger.remove(body); body = r; swinger.add(r); }).catch((e) => console.warn("Tetherline's swinger model didn't load:", e));

  // ---------- shards: small spinning crystals ----------
  const MAXS = 60, shardMesh = add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ color: 0x9fefff, emissive: lin(CYAN, 1), emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }), MAXS));
  const shardGlow = []; for (let i = 0; i < MAXS; i++) { const s = add(K.glowSprite(lin(CYAN, 1), 1.0, 0.45)); s.visible = false; shardGlow.push(s); }

  // ---------- the tether, the aim line, the target ring, the crack timer ----------
  const tetherMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
  const tether = add(new THREE.Mesh(boxGeo, tetherMat));
  const tetherHalo = add(new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })));
  const aimMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.3, gapSize: 0.5, transparent: true, opacity: 0.45 });
  const aimGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]); const aim = add(new THREE.Line(aimGeo, aimMat));
  const targetRing = add(new THREE.Mesh(new THREE.RingGeometry(0.66, 0.74, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
  const crackMat = new THREE.MeshBasicMaterial({ color: lin(RED, 1.4), side: THREE.DoubleSide, transparent: true, depthWrite: false });
  const crackRing = add(new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 48, 1, 0, Math.PI * 2), crackMat));

  // ---------- the trail: a ribbon that widens toward you ----------
  const TR = 34, trPos = new Float32Array(TR * 2 * 3), trCol = new Float32Array(TR * 2 * 3), trIdx = [];
  for (let i = 0; i + 1 < TR; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trGeo = new THREE.BufferGeometry(); trGeo.setAttribute("position", new THREE.BufferAttribute(trPos, 3)); trGeo.setAttribute("color", new THREE.BufferAttribute(trCol, 3)); trGeo.setIndex(trIdx);
  const trail = add(new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  trail.frustumCulled = false;

  // ---------- sparks ----------
  const MAXP = 240, spPos = new Float32Array(MAXP * 3), spCol = new Float32Array(MAXP * 3);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3)); spGeo.setAttribute("color", new THREE.BufferAttribute(spCol, 3));
  const spPts = add(new THREE.Points(spGeo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); spPts.frustumCulled = false;

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.4, 0.86], vignette: 0.7, grain: 0.02 });
  let w = 0, h = 0;
  function size() { const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  let cy = 0;
  function placeCamera() {   // straight out from the swing, at the distance that frames what the flat look frames
    const s = S.cam.s, viewH = h / s, dist = viewH / 2 / Math.tan(camera.fov * Math.PI / 360);
    cy = S.cam.y;
    let sx = 0, sy = 0; if (S.shake > 0 && !CALM()) { sx = (Math.random() - 0.5) * S.shake * 0.04; sy = (Math.random() - 0.5) * S.shake * 0.04; }
    camera.position.set(S.cam.x + sx, cy + sy, dist); camera.lookAt(S.cam.x + sx, cy + sy, 0);
    sky.position.set(S.cam.x, cy + 40, -200);
    moon.position.set(S.cam.x * 0.98 + 60, cy + 46, -190); halo.position.copy(moon.position); halo.position.z += 0.5;
    for (const f of far) f.position.x = Math.floor((S.cam.x - PERIOD / 2) / PERIOD) * PERIOD;
    street.position.x = S.cam.x; haze.position.set(S.cam.x, 4.5, -6);
  }
  const unit = new THREE.Vector3(), V3 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sc = new THREE.Vector3(), E = new THREE.Euler();
  function beam(mesh, x0, y0, x1, y1, z, th) { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 0.001; mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); mesh.rotation.set(0, 0, Math.atan2(dy, dx)); mesh.scale.set(L, th, th); }

  function render(dt) {
    size(); const W = S.W, st = S.S; if (!W || !st) return;
    placeCamera();
    const t = S.t, TL = S.TL, c = S.tint(t), now = performance.now() / 1000;
    const vx0 = S.cam.x - w / S.cam.s * 0.7 - 6, vx1 = S.cam.x + w / S.cam.s * 0.7 + 6;
    // roofs
    const seen = new Set();
    for (const r of W.roofs) { if (r.x1 < vx0 - 10 || r.x0 > vx1 + 10) continue; seen.add(r.id); if (!roofs.has(r.id)) roofs.set(r.id, makeRoof(r)); const o = roofs.get(r.id); if (o.g.userData.lamp) o.g.userData.lamp.material.opacity = Math.sin(now * 2 + r.id) > 0 ? 1 : 0.25; }
    for (const [id, o] of roofs) if (!seen.has(id)) { scene.remove(o.g); o.geo.dispose(); roofs.delete(id); }
    edgeMat.color.copy(lin(c, 1.4));
    // anchors
    const tg = !st.att && !st.dead ? TL.target(W, st) : null; seen.clear();
    for (const a of W.anchors) {
      if (a.x < vx0 || a.x > vx1) continue; seen.add(a.id);
      if (!anchors.has(a.id)) anchors.set(a.id, makeAnchor(a));
      const o = anchors.get(a.id); o.g.visible = !a.gone;
      const on = st.att === a, cr = a.kind === 1, ac = cr ? AMBER : on ? c : VIOLET;
      o.glow.material.color.copy(lin(ac, on ? 1.2 : 0.8)); o.g.rotation.y = Math.sin(now * 0.8 + a.id) * 0.25;
      o.g.traverse((m) => { if (m.isMesh && m.material && m.material.emissive && !m.userData.tinted) { m.material = m.material.clone(); m.userData.tinted = true; } if (m.isMesh && m.material && m.material.emissive) m.material.emissive.copy(lin(ac, 0.9)); });
    }
    for (const [id, o] of anchors) if (!seen.has(id)) { scene.remove(o.g); o.g.traverse((m) => { if (m.userData.tinted) m.material.dispose(); }); anchors.delete(id); }
    targetRing.visible = !!tg; if (tg) { const p = 1 + 0.15 * Math.sin(t * 9); targetRing.position.set(tg.x, tg.y, 0.3); targetRing.scale.setScalar(p); targetRing.material.color.copy(lin(c, 1.3)); }
    aim.visible = !!(tg && S.mode === "run"); if (aim.visible) { const p = aimGeo.attributes.position; p.setXYZ(0, st.x, st.y, 0.2); p.setXYZ(1, tg.x, tg.y, 0.2); p.needsUpdate = true; aim.computeLineDistances(); aimMat.color.copy(lin(c, 1)); }
    crackRing.visible = !!(st.att && st.att.kind === 1);
    if (crackRing.visible) { const k = Math.max(0, Math.min(1, st.att.t / TL.CRACK_T)); crackRing.position.set(st.att.x, st.att.y, 0.35); crackRing.geometry.dispose(); crackRing.geometry = new THREE.RingGeometry(0.78, 0.88, 48, 1, Math.PI / 2, -Math.PI * 2 * k); }
    // shards
    let n = 0;
    for (const s of W.shards) { if (s.got || s.x < vx0 || s.x > vx1 || n >= MAXS) continue;
      M.compose(V3.set(s.x, s.y, 0), Q.setFromEuler(E.set(0, now * 2.4 + s.id, 0.3)), Sc.set(1, 1.4, 1)); shardMesh.setMatrixAt(n, M); shardGlow[n].visible = true; shardGlow[n].position.set(s.x, s.y, 0.1); n++; }
    shardMesh.count = n; shardMesh.instanceMatrix.needsUpdate = true; for (let i = n; i < MAXS; i++) shardGlow[i].visible = false;
    // drones
    seen.clear();
    for (const dr of W.drones) { const [px, py] = TL.droneAt(dr, st.t); if (px < vx0 || px > vx1) continue; seen.add(dr.id);
      if (!drones.has(dr.id)) drones.set(dr.id, makeDrone());
      const o = drones.get(dr.id); o.g.position.set(px, py, 0); o.g.rotation.set(0.25, 0, Math.sin(now * 3 + dr.ph) * 0.12);
      for (const r of o.rotors) r.rotation.y += dt * 40; o.eye.material.opacity = Math.sin(t * 8 + dr.ph) > 0 ? 1 : 0.45; o.g.visible = !dr.hit || Math.sin(now * 20) > 0; }
    for (const [id, o] of drones) if (!seen.has(id)) { scene.remove(o.g); drones.delete(id); }
    // the swinger: hangs from the tether by both hands; upright on a roof; tucked in the air
    let ang = 0, hx = st.x, hy = st.y + 0.55;
    if (st.att) { ang = Math.atan2(st.y - st.att.y, st.x - st.att.x) + Math.PI / 2; const d = Math.hypot(st.att.x - st.x, st.att.y - st.y) || 1; hx = st.x + (st.att.x - st.x) / d * 0.45; hy = st.y + (st.att.y - st.y) / d * 0.45; }
    else if (st.roof) { ang = -0.12; hx = st.x; hy = st.y - 0.35 + 1.75 * SCALE; }
    else { ang = Math.max(-0.6, Math.min(0.6, -st.vx * 0.02 + st.vy * 0.02)); }
    swinger.position.set(hx, hy, 0.15); swinger.rotation.set(0, st.roof && !st.att ? Math.sin(t * 14) * 0.15 : 0, ang);
    swinger.visible = !st.dead || st.y > -2;
    playerLight.position.set(st.x, st.y, 1.2); playerLight.color.copy(lin(c, 1)); playerGlow.position.set(st.x, st.y, 0.3); playerGlow.material.color.copy(lin(c, 0.5));
    // the tether: gold in the window for a perfect release
    tether.visible = tetherHalo.visible = !!st.att;
    if (st.att) { const a = Math.atan2(st.vy, st.vx) * 180 / Math.PI, perfect = st.x > st.att.x - 1 && st.vx > 2 && a >= TL.PERF_LO && a <= TL.PERF_HI && Math.hypot(st.vx, st.vy) > 6;
      beam(tether, st.att.x, st.att.y, hx, hy, 0.15, 0.05); beam(tetherHalo, st.att.x, st.att.y, hx, hy, 0.12, 0.22);
      tetherMat.color.copy(perfect ? lin([255, 240, 190], 2.2) : lin(c, 1.9)); tetherHalo.material.color.copy(lin(perfect ? GOLD : c, 0.8)); }
    // the trail
    const tr = S.trail, m = Math.min(TR, tr.length);
    for (let i = 0; i < TR; i++) { const j = Math.max(0, tr.length - m + Math.min(i, m - 1)), p = tr[j] || [st.x, st.y, 0], k = m > 1 ? Math.min(i, m - 1) / (m - 1) : 0, wd = 0.02 + 0.2 * k;
      const col = lin(p[2] >= 3 ? GOLD : c, 0.9 * k * k);
      trPos.set([p[0], p[1] + wd, 0.1, p[0], p[1] - wd, 0.1], i * 6); trCol.set([col.r, col.g, col.b, col.r, col.g, col.b], i * 6); }
    trGeo.attributes.position.needsUpdate = true; trGeo.attributes.color.needsUpdate = true; trail.visible = m > 1;
    // cars on the street
    for (let i = 0; i < CARS; i++) { const d = carData[i], x = S.cam.x - 150 + (((d.off + t * d.sp * d.dir) % 300) + 300) % 300; M.compose(V3.set(x, -0.3, -d.lane), Q.identity(), Sc.set(1.6, 0.12, 0.25)); cars.setMatrixAt(i, M); }
    cars.instanceMatrix.needsUpdate = true;
    // sparks
    const sp = S.sparks, np = Math.min(MAXP, sp.length);
    for (let i = 0; i < np; i++) { const p = sp[i], k = Math.max(0, Math.min(1, p.life * 1.6)); spPos[i * 3] = p.x; spPos[i * 3 + 1] = p.y; spPos[i * 3 + 2] = 0.5; const cc = lin(p.c, 1.5 * k); spCol[i * 3] = cc.r; spCol[i * 3 + 1] = cc.g; spCol[i * 3 + 2] = cc.b; }
    spGeo.setDrawRange(0, np); spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
    const fl = CALM() ? S.flash * 0.3 : S.flash;
    post.grade.uniforms.tint.value.set(1 + fl * 0.15, 1 + fl * 0.15, 1 + fl * 0.1); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene };
}
