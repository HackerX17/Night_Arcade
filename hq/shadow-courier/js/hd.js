// Shadow Courier in 3D: the same city, seen from a low drone's height behind the courier. Buildings stand as dark blocks
// with lit windows, trees as round crowns, and every light lies on the ground in exactly the shape the game uses to spot
// you: warm lamp pools, the white fan of each searchlight and the magenta cone of each drone, cut off where walls and
// trees throw shadow. The courier and the drones are Blender models. Lighting is kept low and soft (ACES at 1.0, gentle
// bloom) so the shadows you hide in stay dark and the gold doors stay the brightest thing on screen.
// The game itself runs unchanged; this file only draws it.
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
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x04030c);
  scene.environment = K.cityEnv(renderer, { sky: [0.02, 0.01, 0.05], horizon: [0.18, 0.08, 0.3], intensity: 0.45, seed: 23 });
  scene.fog = new THREE.Fog(0x070514, 16, 34);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const LAMPC = [255, 186, 96], SEARCHC = [200, 226, 255], DRONEC = [255, 58, 140], GOLD = [255, 210, 63], MINT = [90, 255, 190], VIOLET = [150, 110, 255], CY = [95, 246, 255];
  const hash = (x, y, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

  add(new THREE.HemisphereLight(0x3a2c8a, 0x06040c, 0.55));
  const moon = add(new THREE.DirectionalLight(0xb8a8ff, 0.45)); moon.position.set(-5, 12, -4);
  const courierLight = add(new THREE.PointLight(0x7f6bff, 1.2, 3, 2));   // a faint rim so you can always find yourself in the dark

  // ---------- shared pieces ----------
  const winTex = (() => { const c = document.createElement("canvas"); c.width = 32; c.height = 32; const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 32, 32);
    let s = 5; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (R() < 0.28) { g.fillStyle = ["#ffcf8a", "#a8c4ff", "#ffd9a0", "#c9b4ff"][(R() * 4) | 0]; g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const soft = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.55, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); return t; })();
  const poolMat = (c, a) => new THREE.MeshBasicMaterial({ map: soft, color: lin(c, a), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, fog: false });
  // a light's lit shape on the ground: a fan from its centre to the points where its rays stop; uv fades it out with distance
  function fanGeo(n) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 2) * 3), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((n + 2) * 2), 2));
    const idx = []; for (let i = 1; i <= n; i++) idx.push(0, i, i + 1); g.setIndex(idx); return g; }
  function fillFan(g, x, y, poly, r, y0 = 0.03, beam = false) {
    const P = g.attributes.position.array, U = g.attributes.uv.array, n = poly.length / 2;
    P[0] = x; P[1] = y0; P[2] = y; U[0] = U[1] = 0.5;
    for (let i = 0; i < n && i + 1 < P.length / 3; i++) { const px = poly[i * 2], py = poly[i * 2 + 1]; P[(i + 1) * 3] = px; P[(i + 1) * 3 + 1] = y0; P[(i + 1) * 3 + 2] = py;
      const k = beam ? 0.35 : 0.5; U[(i + 1) * 2] = 0.5 + (px - x) / r * k; U[(i + 1) * 2 + 1] = 0.5 + (py - y) / r * k; }
    g.setDrawRange(0, Math.max(0, (n - 1) * 3)); g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; g.computeBoundingSphere();
  }
  const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), EU = new THREE.Euler(), CC = new THREE.Color();

  // ---------- the models: Blender's courier and drone, plain shapes until they load ----------
  const MATS = {
    cloak: new THREE.MeshStandardMaterial({ color: 0x1c1640, roughness: 0.8, metalness: 0.05, envMapIntensity: 0.6 }),
    hood: new THREE.MeshStandardMaterial({ color: 0x120e2c, roughness: 0.75, metalness: 0.05, envMapIntensity: 0.6 }),
    trim: new THREE.MeshBasicMaterial({ color: lin(CY, 1.2), toneMapped: false }),
    bag: new THREE.MeshStandardMaterial({ color: 0x8a5520, roughness: 0.7 }),
    strap: new THREE.MeshStandardMaterial({ color: 0xffd28a, roughness: 0.6 }),
    boot: new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.6 }),
    body: new THREE.MeshStandardMaterial({ color: 0x14141f, roughness: 0.35, metalness: 0.7, envMapIntensity: 1 }),
    arm: new THREE.MeshStandardMaterial({ color: 0x3c4058, roughness: 0.4, metalness: 0.8 }),
    rotor: new THREE.MeshBasicMaterial({ color: 0xa0a8d0, transparent: true, opacity: 0.35, depthWrite: false }),
    eye: new THREE.MeshBasicMaterial({ color: lin(DRONEC, 1.6), toneMapped: false }),
    lamp: new THREE.MeshBasicMaterial({ color: lin(DRONEC, 1.1), toneMapped: false }),
  };
  const dress = (root) => root.traverse((m) => { if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    const swap = mats.map((mm) => MATS[(mm.name || "").split(".")[0]] || MATS.body); m.material = Array.isArray(m.material) ? swap : swap[0]; });
  const courier = add(new THREE.Group()), courierBody = add(new THREE.Group(), courier);
  let courierMesh = add(new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 12).translate(0, 0.35, 0), MATS.cloak), courierBody);
  K.model(new URL("../models/courier.glb", import.meta.url).href).then((root) => { dress(root); courierBody.remove(courierMesh); courierMesh = root; courierBody.add(root); })
    .catch((e) => console.warn("Shadow Courier's courier model didn't load, using a plain cone:", e));
  let droneProto = null; const droneProtoReady = K.model(new URL("../models/drone.glb", import.meta.url).href).then((root) => { dress(root); droneProto = root; }).catch((e) => console.warn("drone model didn't load:", e));

  // the detection meter as a ring on the ground round you, and a violet ring while you're hidden
  const ringMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uFill: { value: 0 }, uCol: { value: new THREE.Color() }, uA: { value: 1 } },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uFill; uniform vec3 uCol; uniform float uA; varying vec2 vP; void main(){ float a = atan(vP.x, vP.y); a = a < 0.0 ? a + 6.2831853 : a; if (a / 6.2831853 > uFill) discard; gl_FragColor = vec4(uCol, uA); }" });
  const ring = add(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 64), ringMat)); ring.rotation.x = -Math.PI / 2;
  const hideRing = add(new THREE.Mesh(new THREE.RingGeometry(0.4, 0.44, 48), new THREE.MeshBasicMaterial({ color: lin(VIOLET, 0.8), transparent: true, opacity: 0.5, depthWrite: false }))); hideRing.rotation.x = -Math.PI / 2;
  const sparkMesh = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 120)); sparkMesh.frustumCulled = false; sparkMesh.setColorAt(0, CC.set(0xffffff));
  const dashTrail = add(new THREE.InstancedMesh(new THREE.CircleGeometry(0.22, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(VIOLET, 1), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), 60)); dashTrail.frustumCulled = false;

  // ---------- the city, built once per map ----------
  let city = null, built = null;
  function buildCity(M) {
    // free the old city fully (its ground texture and materials too), since the menu's demo rebuilds it every loop
    if (city) { const keep = new Set(); if (droneProto) droneProto.traverse((o) => { for (const m of [].concat(o.material || [])) keep.add(m); });   // drone copies share the model's materials
      scene.remove(city.root); city.root.traverse((o) => { if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { if (keep.has(m)) continue; if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); } }); }
    const root = add(new THREE.Group()), w = M.w, h = M.h;
    // the ground: one texel per tile, streets, alleys, parks
    const gc = document.createElement("canvas"); gc.width = w * 8; gc.height = h * 8; const gg = gc.getContext("2d");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = M.kind[y * w + x], c = M.cells[y * w + x];
      gg.fillStyle = c === S.BLD ? "#05050c" : k === 3 || c === S.TREE ? "#0a1912" : k === 2 ? "#08081a" : "#121430"; gg.fillRect(x * 8, y * 8, 8, 8);
      if (k === 1 && hash(x, y, 2) < 0.2) { gg.fillStyle = "rgba(140,150,220,.12)"; gg.fillRect(x * 8 + 2, y * 8 + 3, 4, 1); } }
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; gt.magFilter = THREE.LinearFilter;
    const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.75, metalness: 0.1, envMapIntensity: 0.4 })), root);
    ground.rotation.x = -Math.PI / 2; ground.position.set(w / 2, 0, h / 2);
    const outside = add(new THREE.Mesh(new THREE.PlaneGeometry(w + 60, h + 60), new THREE.MeshBasicMaterial({ color: 0x030308 })), root); outside.rotation.x = -Math.PI / 2; outside.position.set(w / 2, -0.02, h / 2);
    // buildings: one block per cell, low so they never hide the street you're on; lit windows on the walls
    const cells = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M.cells[y * w + x] === S.BLD) cells.push([x, y]);
    const bmat = new THREE.MeshStandardMaterial({ color: 0x1a1838, roughness: 0.7, metalness: 0.15, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.55, envMapIntensity: 0.5 });
    const bld = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bmat, cells.length), root);
    cells.forEach(([x, y], i) => { const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1, ht = edge ? 0.5 : 0.55 + hash(x >> 1, y >> 1, M.seed % 97) * 0.75;
      P.set(x + 0.5, 0, y + 0.5); QT.identity(); SC.set(1.001, ht, 1.001); M4.compose(P, QT, SC); bld.setMatrixAt(i, M4); });
    bld.instanceMatrix.needsUpdate = true;
    // roof edges facing open ground, in faint violet, so streets read clearly
    const edges = []; for (const [x, y] of cells) for (const [dx, dy, rx] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && M.cells[Y * w + X] !== S.BLD) edges.push([x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, rx]); }
    const em = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, 0.03), new THREE.MeshBasicMaterial({ color: lin([150, 140, 255], 0.35) }), Math.max(1, edges.length)), root);
    edges.forEach(([x, y, rx], i) => { P.set(x, 0.02, y); QT.setFromEuler(EU.set(0, rx ? Math.PI / 2 : 0, 0)); SC.set(1, 1, 1); M4.compose(P, QT, SC); em.setMatrixAt(i, M4); });
    em.count = edges.length; em.instanceMatrix.needsUpdate = true;
    // trees
    const trees = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M.cells[y * w + x] === S.TREE) trees.push([x, y]);
    const crown = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.46, 1), new THREE.MeshStandardMaterial({ color: 0x113322, roughness: 0.9, flatShading: true }), Math.max(1, trees.length)), root);
    const trunk = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6).translate(0, 0.25, 0), new THREE.MeshStandardMaterial({ color: 0x1a120c }), Math.max(1, trees.length)), root);
    trees.forEach(([x, y], i) => { P.set(x + 0.5, 0.72, y + 0.5); QT.identity(); SC.set(1, 0.85, 1); M4.compose(P, QT, SC); crown.setMatrixAt(i, M4); P.y = 0; SC.set(1, 1, 1); M4.compose(P, QT, SC); trunk.setMatrixAt(i, M4); });
    crown.count = trunk.count = trees.length; crown.instanceMatrix.needsUpdate = trunk.instanceMatrix.needsUpdate = true;
    // lamps: a post, a warm head and the lit pool (its shape never changes)
    const posts = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6).translate(0, 0.55, 0), new THREE.MeshStandardMaterial({ color: 0x2a2838, metalness: 0.6, roughness: 0.4 }), Math.max(1, M.lamps.length)), root);
    const lamps = M.lamps.map((l, i) => { P.set(l.x, 0, l.y); QT.identity(); SC.set(1, 1, 1); M4.compose(P, QT, SC); posts.setMatrixAt(i, M4);
      const g = fanGeo(l.poly.length / 2); fillFan(g, l.x, l.y, l.poly, S.LAMP.r); const pm = poolMat(LAMPC, 0.42), pool = add(new THREE.Mesh(g, pm), root); pool.renderOrder = 2;
      const head = add(K.glowSprite(lin(LAMPC, 1), 0.55, 1.4), root); head.position.set(l.x, 1.12, l.y); return { l, pool, head }; });
    posts.count = M.lamps.length; posts.instanceMatrix.needsUpdate = true;
    // searchlights on the rooftops, and their fans
    const search = M.search.map((qq) => { const head = add(new THREE.Group(), root); head.position.set(qq.x, 1.35, qq.y);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x2a2f55, metalness: 0.7, roughness: 0.35 })), head);
      const lens = add(new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshBasicMaterial({ color: lin(SEARCHC, 1.4), toneMapped: false })), head); lens.position.set(0.17, 0.02, 0); lens.rotation.y = Math.PI / 2;
      const g = fanGeo(24), pool = add(new THREE.Mesh(g, poolMat(SEARCHC, 0.5)), root); pool.renderOrder = 3; return { q: qq, head, g, pool }; });
    // the drones and their cones
    const drones = M.drones.map((dr) => { const body = add(new THREE.Group(), root); const g = fanGeo(22), pool = add(new THREE.Mesh(g, poolMat(DRONEC, 0.42)), root); pool.renderOrder = 3;
      const gg2 = fanGeo(22), glowPool = add(new THREE.Mesh(gg2, poolMat(DRONEC, 0.3)), root); glowPool.renderOrder = 3;
      const o = { dr, body, g, pool, gg: gg2, glowPool, mesh: null };
      const put = () => { if (o.mesh || !droneProto) return; o.mesh = droneProto.clone(true); o.body.add(o.mesh); };
      put(); if (!o.mesh) { o.mesh = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8).scale(1.1, 0.55, 1), MATS.body), body); o.fallback = true; droneProtoReady.then(() => { if (!droneProto) return; body.remove(o.mesh); o.mesh = null; put(); }); }
      return o; });
    // doors: a gold slab in the wall and a parcel above the step
    const doors = M.doors.map((dr) => { const g = add(new THREE.Group(), root); const along = dr.dx ? Math.PI / 2 : 0;
      const slab = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.06).translate(0, 0.35, 0), new THREE.MeshBasicMaterial({ color: lin(GOLD, 1.2), toneMapped: false })), g);
      g.position.set(dr.bx + 0.5 + dr.dx * 0.53, 0, dr.by + 0.5 + dr.dy * 0.53); g.rotation.y = along;
      const halo = add(K.liftGlow(K.glowSprite(lin(GOLD, 0.8), 1.4, 1.2), { k: 2 }), root);   // lifted, so the wall and street can't slice the door's glow halo.position.set(dr.x, 0.45, dr.y);
      const box = add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.26), new THREE.MeshStandardMaterial({ color: 0xb8782e, roughness: 0.6, emissive: 0x3a2008 })), root);
      const tape = add(new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.205, 0.05), new THREE.MeshStandardMaterial({ color: 0xffe0a0, roughness: 0.5 })), box);
      void tape; return { dr, slab, halo, box }; });
    // the safehouse: a dashed mint square on the street
    const safe = add(new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: lin(MINT, 0.7), transparent: true, opacity: 0.6, depthWrite: false })), root);
    safe.rotation.x = -Math.PI / 2; safe.position.set(M.start.x, 0.03, M.start.y);
    city = { root, lamps, search, drones, doors }; built = M;
  }

  const post = K.post(renderer, scene, camera, { bloom: [0.4, 0.4, 0.88], vignette: 0.85, grain: 0.02 });
  let w = 0, h = 0;
  function size() { const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); }
  // the camera: above and a little behind (south of) the courier, steep enough that the low blocks never hide your street.
  // It frames about as many tiles as the flat look does.
  const PITCH = 1.08;   // radians below the horizon, about 62 degrees
  function placeCamera() {
    const tilesH = h / S.view.s, fov = camera.fov * Math.PI / 180, dist = tilesH * 0.5 / Math.tan(fov / 2) * 0.92;
    const sh = S.shake * S.shake * 0.25 * (CALM() ? 0.15 : 1), jx = sh ? (Math.random() - 0.5) * sh : 0, jz = sh ? (Math.random() - 0.5) * sh : 0;
    const tx = S.camX + jx, tz = S.camY + jz;
    camera.aspect = w / h; camera.position.set(tx, Math.sin(PITCH) * dist, tz + Math.cos(PITCH) * dist); camera.lookAt(tx, 0, tz);
    camera.updateProjectionMatrix();
  }

  function render(dt) {
    size(); const M = S.map; if (!M) return; if (M !== built) buildCity(M);
    placeCamera();
    const T = S.T, t = S.t;
    // lights that move or blink
    for (const o of city.lamps) { const on = S.lampOn(o.l, T); o.pool.visible = on; o.head.visible = on; }
    for (const o of city.search) { const an = S.searchAng(o.q, T); o.head.rotation.y = -an; fillFan(o.g, o.q.x, o.q.y, S.lightPoly(M, o.q.x, o.q.y, an - S.SEARCH.half, S.SEARCH.half * 2, o.q.range, 22), o.q.range, 0.035, true); }
    for (const o of city.drones) { const p = S.dronePose(o.dr, T); o.body.position.set(p.x, 1.0 + Math.sin(t * 2 + p.x) * 0.05, p.y); o.body.rotation.y = -p.hd;
      fillFan(o.g, p.x, p.y, S.lightPoly(M, p.x, p.y, p.hd - S.DRONE.half, S.DRONE.half * 2, S.DRONE.range, 20), S.DRONE.range, 0.036, true);
      fillFan(o.gg, p.x, p.y, S.lightPoly(M, p.x, p.y, 0, TAU, S.DRONE.glow, 20), S.DRONE.glow, 0.037); }
    for (const o of city.doors) { const done = o.dr.done, pulse = done ? 0.5 : 0.75 + 0.25 * Math.sin(t * 4 + o.dr.x);
      o.slab.material.color.copy(lin(done ? MINT : GOLD, done ? 0.8 : 1.1 * pulse + 0.2)); o.halo.material.color.copy(lin(done ? MINT : GOLD, (done ? 0.25 : 0.7) * pulse));
      o.box.visible = !done; o.box.position.set(o.dr.x, 0.5 + Math.sin(t * 3 + o.dr.y) * 0.06, o.dr.y); o.box.rotation.y = t * 0.8; }
    // the courier
    const gone = S.state === "caught" && S.over && S.over.t > 0.9 && S.lives > 0, mm = S.moveMode;
    courier.visible = !gone && !(S.inv > 0 && Math.floor(t * 12) % 2);
    courier.position.set(S.cx, 0, S.cy); courier.rotation.y = -S.face;
    const bob = mm === "walk" ? Math.abs(Math.sin(t * 9)) * 0.05 : mm === "sneak" ? Math.abs(Math.sin(t * 5)) * 0.02 : 0;
    courierBody.position.y = bob; courierBody.scale.set(1, mm === "sneak" ? 0.82 : 1, 1); courierBody.rotation.z = mm === "dash" ? -0.35 : mm === "walk" ? -0.08 : 0;
    courierLight.position.set(S.cx, 1.1, S.cy);
    const lit = S.litNow > 0, met = clamp(S.meter, 0, 1), playing = S.state === "play" || S.state === "caught";
    ring.visible = playing && met > 0.01; ring.position.set(S.cx, 0.05, S.cy); ringMat.uniforms.uFill.value = met; ringMat.uniforms.uCol.value.copy(lin(met > 0.66 ? [255, 58, 140] : [255, 210, 63], 1.3));
    hideRing.visible = !lit && S.state !== "menu"; hideRing.position.set(S.cx, 0.045, S.cy);
    MATS.trim.color.copy(lin(CY, lit ? 1.4 : 0.7));
    // dash trail and sparks
    let di = 0; for (const tr of S.trail) { if (!tr.d || di >= 60) continue; P.set(tr.x, 0.04, tr.y); QT.identity(); SC.setScalar(tr.l * 2); M4.compose(P, QT, SC); dashTrail.setMatrixAt(di++, M4); }
    dashTrail.count = di; dashTrail.instanceMatrix.needsUpdate = true;
    let si = 0; for (const sp of S.sparks) { if (si >= 120) break; P.set(sp.x, 0.3 + (1 - sp.life) * 0.4, sp.y); QT.identity(); SC.setScalar(clamp(sp.life * 2, 0.1, 1)); M4.compose(P, QT, SC); sparkMesh.setMatrixAt(si, M4); sparkMesh.setColorAt(si, CC.copy(lin(sp.c, 1.6))); si++; }
    sparkMesh.count = si; sparkMesh.instanceMatrix.needsUpdate = true; if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
    // the grade: a red wash when you're spotted, a cool tint as the meter climbs
    const fl = S.flash * (CALM() ? 0.15 : 1); post.grade.uniforms.tint.value.set(1 + fl * 0.5 + met * 0.06, 1 - fl * 0.35, 1 - fl * 0.2); post.grade.uniforms.flash.value = 0;
    post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render };
}
