// Crosswire in 3D: the same lanes, tilted. The camera looks down the city from behind the drone, so traffic, trains and
// barges pass in front of you and the lanes ahead stretch into the haze. Lit towers line both sides of the street; cars,
// trains and barges come out of portals between them. Laser fences stand on posts and burn magenta when they're on, rail
// crossings flash red before a train, and the drone's rotors spin in its own colour. The game itself runs unchanged.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;   // soft highlights, so the glow never washes out what you play
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0322);
  scene.environment = K.cityEnv(renderer, { sky: [0.03, 0.01, 0.08], horizon: [0.4, 0.1, 0.5], intensity: 0.8, seed: 17 });
  scene.fog = new THREE.Fog(0x1a0636, 26, 58);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const LIME = [182, 255, 0], CY = [0, 229, 255], MAG = [255, 43, 214], GOLD = [255, 210, 63], RED = [255, 46, 77], VIO = [180, 107, 255], ORANGE = [255, 122, 26];
  const DCOL = [LIME, MAG, CY, RED, GOLD];
  const MID = (S.COLS - 1) / 2, X = (x) => x - MID, Z = (r) => -r;   // a column and a lane in three's units
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  S.view.ahead = 34;   // the tilted camera sees further than the flat one: ask the game for more lanes

  add(new THREE.HemisphereLight(0x6a4cff, 0x12051e, 1.1));
  const moon = add(new THREE.DirectionalLight(0xc8b8ff, 1.2)); moon.position.set(-6, 14, 6);
  const droneLight = add(new THREE.PointLight(0x00e5ff, 6, 7, 1.6));

  // ---------- the sky beyond the haze ----------
  add(new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.01, 0.004, 0.05), hor = vec3(0.1, 0.024, 0.21); gl_FragColor = vec4(mix(hor, top, smoothstep(-0.05, 0.5, h)), 1.0); }" }))).renderOrder = -10;

  // ---------- instanced pools, refilled every frame from the lanes in view ----------
  const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), EU = new THREE.Euler(), CC = new THREE.Color();
  function pool(geo, mat, max) {
    const im = add(new THREE.InstancedMesh(geo, mat, max)); im.frustumCulled = false; im.count = 0;
    im.setColorAt(0, CC.set(0xffffff)); let n = 0;
    return {
      im,
      put(x, y, z, sx, sy, sz, color, ry = 0) { if (n >= max) return; P.set(x, y, z); SC.set(sx, sy, sz); QT.setFromEuler(EU.set(0, ry, 0)); M4.compose(P, QT, SC); im.setMatrixAt(n, M4); im.setColorAt(n, color); n++; },
      begin() { n = 0; },
      end() { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; },
    };
  }
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const std = (o = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.2, envMapIntensity: 0.8, ...o });
  const glow = () => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  // window texture for the towers along the street
  const winTex = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"); g.fillStyle = "#140630"; g.fillRect(0, 0, 64, 128);
    let s = 9; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (R() < 0.33) { g.fillStyle = ["#ffd9a0", "#bfe6ff", "#ffb4e8", "#fff1d0", "#d8ff9a"][(R() * 5) | 0]; g.globalAlpha = 0.3 + R() * 0.7; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  { const uv = towerGeo.attributes.uv, pos = towerGeo.attributes.position, nrm = towerGeo.attributes.normal;   // windows sized to the face, not stretched
    for (let i = 0; i < uv.count; i++) { const ny = Math.abs(nrm.getY(i)) > 0.5; uv.setXY(i, ny ? 0 : (Math.abs(nrm.getX(i)) > 0.5 ? pos.getZ(i) : pos.getX(i)) + 0.5, ny ? 0 : pos.getY(i) + 0.5); } }
  const towerMat = new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(1.4, 1.4, 1.4) });
  towerMat.onBeforeCompile = (sh) => {   // repeat the windows by each tower's own size (taken from its instance matrix)
    sh.vertexShader = sh.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_INSTANCING\n vec3 isz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));\n vMapUv = uv * vec2(max(isz.x, isz.z) * 0.5, isz.y * 0.25);\n#endif");
  };

  const ground = pool(BOX, std({ roughness: 0.35, metalness: 0.35 }), 90);
  const water = pool(BOX, std({ roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.92 }), 40);
  const lines = pool(BOX, glow(), 1600);
  const blocks = pool(BOX, std({ roughness: 0.4 }), 120);
  const blockTrim = pool(BOX, glow(), 120);
  const towers = pool(towerGeo, towerMat, 200);
  const portals = pool(BOX, glow(), 200);
  const bodies = pool(BOX, std({ roughness: 0.3, metalness: 0.55 }), 260);
  const cabins = pool(BOX, std({ roughness: 0.05, metalness: 0.9, color: 0x9fc8ff, envMapIntensity: 1.6 }), 260);
  const neon = pool(BOX, glow(), 1800);
  const posts = pool(BOX, std({ roughness: 0.4, metalness: 0.6 }), 700);
  const coinP = pool(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 20).rotateX(Math.PI / 2), std({ color: 0xffd23f, emissive: 0xb07a00, emissiveIntensity: 1.2, metalness: 0.9, roughness: 0.25 }), 60);
  const POOLS = [ground, water, lines, blocks, blockTrim, towers, portals, bodies, cabins, neon, posts, coinP];

  // glow sprites: lamps, headlights, crossing lights, coin halos
  const soft = K.softTexture();
  const sprites = []; let sN = 0;
  function spr(x, y, z, c, size, k = 1) {
    let s = sprites[sN];
    if (!s) { s = add(K.liftGlow(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); sprites.push(s); }   // lifted, so the road can't slice the low glows
    s.visible = true; s.position.set(x, y, z); s.scale.setScalar(size); s.material.color.copy(lin(c, k)); sN++;
  }

  // ---------- the drone ----------
  const droneG = add(new THREE.Group());
  const bodyMat = std({ roughness: 0.25, metalness: 0.7, color: 0x1a1030 }), trimMat = glow(), rotorMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  let droneKey = "", rotors = [];
  function buildDrone(d) {
    while (droneG.children.length) droneG.remove(droneG.children[0]); rotors = [];
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.3), bodyMat); droneG.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 24).rotateX(Math.PI / 2), trimMat); ring.position.y = 0.07; droneG.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), glow()); eye.material.color.set(0xffffff); eye.position.set(0, 0.02, -0.16); droneG.add(eye);
    const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), std({ color: 0xff7a1a, roughness: 0.7 })); parcel.position.y = -0.14; droneG.add(parcel);
    const n = d.arms, R = 0.32;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / n + (i / n) * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(R, 0.035, 0.045), bodyMat); arm.position.set(x / 2, 0.02, z / 2); arm.rotation.y = -a; droneG.add(arm);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 8), trimMat); hub.position.set(x, 0.05, z); droneG.add(hub);
      const rot = new THREE.Mesh(new THREE.CircleGeometry(n > 4 ? 0.1 : 0.14, 18).rotateX(-Math.PI / 2), rotorMat); rot.position.set(x, 0.09, z); droneG.add(rot); rotors.push(rot);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(n > 4 ? 0.2 : 0.27, 0.008, 0.025), trimMat); blade.position.set(x, 0.092, z); droneG.add(blade); rotors.push(blade);
    }
    const c = lin(d.c, 2.2); trimMat.color.copy(c); rotorMat.color.copy(lin(d.c, 0.5)); droneLight.color.copy(lin(d.c, 1));
  }
  const droneGlow = add(K.glowSprite(0xffffff, 1.3, 1)); droneGlow.renderOrder = 3;
  const droneShadow = add(K.blob(0.8, 0.8, 0.8));

  // ---------- post: bloom and the grade ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.35, 0.9], vignette: 0.85, grain: 0.02 });
  let w = 0, h = 0;
  function size() {
    const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h);
  }
  // the camera: tilted down the lanes, set so the bottom of the screen is where the creeping signal is, as in the flat look
  const TH = 50 * Math.PI / 180;
  function placeCamera() {
    const asp = w / h, fov = asp < 1 ? 62 : 48, half = fov * Math.PI / 360, span = S.view.rows;
    const B = S.camR - 0.3, T = S.camR + span * 0.55;
    const Hc = (T - B) / (1 / Math.tan(TH) - 1 / Math.tan(TH + half));
    const sh = S.shake * S.shake * 0.25 * (CALM() ? 0.15 : 1), jx = sh ? (Math.random() - 0.5) * sh : 0, jy = sh ? (Math.random() - 0.5) * sh : 0;
    camera.aspect = asp; camera.fov = fov;
    camera.position.set(jx, Hc + jy, Z(T) + Hc / Math.tan(TH)); camera.rotation.set(-TH, 0, 0);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  // ---------- one frame ----------
  const dash = lin([255, 255, 255], 0.55), yellow = lin(GOLD, 1.4), railC = lin([200, 190, 230], 0.9), dark = new THREE.Color(0x05020c);
  function render(dt) {
    size(); placeCamera();
    const t = S.t, rows = S.rows, r0 = Math.floor(S.camR) - 3, r1 = Math.ceil(S.camR + S.view.rows * 0.55 + 30);
    for (const p of POOLS) p.begin(); sN = 0;
    for (let r = r0; r <= r1; r++) {
      const row = rows.get(r); if (!row) continue;
      const z = Z(r), dc = DCOL[S.districtOf(r)], moving = row.type !== "pad" && row.type !== "laser";
      // the ground
      if (row.type === "canal") { water.put(0, -0.2, z, 17, 0.1, 1, CC.copy(lin([10, 60, 140], 0.6))); ground.put(0, -0.3, z, 17, 0.1, 1, CC.set(0x020614)); }
      else ground.put(0, -0.05, z, 17, 0.1, 1, CC.copy(row.type === "pad" ? lin(r % 2 ? [34, 18, 64] : [40, 22, 74], 1) : row.type === "road" ? lin([22, 18, 40], 1) : row.type === "rail" ? lin([30, 18, 44], 1) : lin([34, 10, 48], 1)));
      // the towers beside the street; on moving lanes, a low portal the traffic comes out of
      for (const sd of [-1, 1]) {
        const hh = row.type === "pad" ? 2.5 + hash(r * 2 + (sd > 0 ? 1 : 0)) * 9 : 1.7, wx = 6 + hash(r * 5 + sd) * 2;
        towers.put(sd * (8.4 + wx / 2), hh / 2 - 0.05, z, wx, hh, 1.02, CC.set(0xffffff));
        if (moving) { portals.put(sd * 8.38, 0.82, z, 0.06, 0.08, 0.9, CC.copy(lin(row.type === "canal" ? CY : row.type === "rail" ? RED : GOLD, 2)));
          portals.put(sd * 8.38, 0.42, z + 0.44, 0.06, 0.8, 0.05, CC.copy(lin(dc, 1.5))); portals.put(sd * 8.38, 0.42, z - 0.44, 0.06, 0.8, 0.05, CC.copy(lin(dc, 1.5)));
          portals.put(sd * 8.36, 0.4, z, 0.02, 0.76, 0.86, dark); }
        else if (hash(r * 3 + sd) < 0.35) portals.put(sd * 8.38, hh * 0.85, z, 0.05, 0.12, 0.8, CC.copy(lin(DCOL[(r + (sd > 0 ? 2 : 0)) % 5], 2.2)));
      }
      // the edges of the drone's nine columns
      lines.put(X(-0.5), 0.005, z, 0.04, 0.02, 1, CC.copy(lin(LIME, 0.5))); lines.put(X(S.COLS - 0.5), 0.005, z, 0.04, 0.02, 1, CC.copy(lin(LIME, 0.5)));
      if (row.type === "pad") {
        const prev = rows.get(r - 1), next = rows.get(r + 1);
        if (!prev || prev.type !== "pad") lines.put(0, 0.01, z + 0.48, 17, 0.02, 0.04, CC.copy(lin(dc, 1.4)));
        if (!next || next.type !== "pad") lines.put(0, 0.01, z - 0.48, 17, 0.02, 0.04, CC.copy(lin(dc, 1.4)));
        for (const c of row.blocks) { const k = (c * 7 + r * 3) % 3, hb = k === 1 ? 0.95 : 0.6;
          blocks.put(X(c), hb / 2, z, 0.78, hb, 0.78, CC.copy(lin([40, 22, 70], 1)));
          blockTrim.put(X(c), hb + 0.01, z, 0.8, 0.03, 0.8, CC.copy(lin(k === 0 ? CY : k === 1 ? GOLD : VIO, 2)));
          if (k === 1) for (let i = 0; i < 3; i++) blockTrim.put(X(c), 0.25 + i * 0.22, z + 0.392, 0.5, 0.08, 0.01, CC.copy(lin(GOLD, 1.3))); }
        if (row.deco === 1) for (const c of [-2, S.COLS + 1]) { posts.put(X(c), 0.9, z, 0.07, 1.8, 0.07, CC.set(0x302048)); spr(X(c), 1.85, z, dc, 1.6, 1.4); spr(X(c), 0.05, z, dc, 2.6, 0.35); }
      } else if (row.type === "road") {
        const prev = rows.get(r - 1), next = rows.get(r + 1);
        if (prev && prev.type === "road") for (let x = -8; x < 8; x += 0.9) lines.put(x + 0.22, 0.01, z + 0.5, 0.42, 0.02, 0.04, dash);
        else lines.put(0, 0.01, z + 0.48, 17, 0.02, 0.04, yellow);
        if (!next || next.type !== "road") lines.put(0, 0.01, z - 0.48, 17, 0.02, 0.04, yellow);
        for (const o of row.movers) car(o, row, z);
      } else if (row.type === "rail") {
        for (let x = -8.4; x < 8.4; x += 0.5) posts.put(x, 0.02, z, 0.14, 0.04, 0.76, CC.set(0x3a2c48));
        lines.put(0, 0.06, z + 0.2, 17, 0.05, 0.05, railC); lines.put(0, 0.06, z - 0.2, 17, 0.05, 0.05, railC);
        const on = row.warn > 0 || row.train, blink = on && Math.floor(t * 6) % 2 === 0;
        for (const c of [-0.95, S.COLS - 0.05]) { posts.put(X(c), 0.6, z + 0.42, 0.08, 1.2, 0.08, CC.set(0x2a1c40));
          neon.put(X(c), 1.15, z + 0.42, 0.42, 0.06, 0.06, CC.copy(lin(RED, on ? 1.6 : 0.4)));
          if (blink) spr(X(c), 1.15, z + 0.44, RED, 2.2, 1.6); }
        if (row.warn > 0 && !row.train) lines.put(0, 0.012, z, 17, 0.01, 0.96, CC.copy(lin(RED, 0.12 + 0.1 * Math.sin(t * 20))));
        if (row.train) train(row, z);
      } else if (row.type === "canal") {
        for (let i = 0; i < 2; i++) { const zz = z + (i ? 0.25 : -0.25), off = ((t * 0.9 * row.dir * (i ? 1 : 0.6)) % 1.1 + 1.1) % 1.1;
          for (let x = -8.8; x < 8.4; x += 1.1) lines.put(x + off, -0.14, zz, 0.45, 0.01, 0.03, CC.copy(lin(CY, 0.35))); }
        for (const o of row.movers) barge(o, row, z);
        lines.put(0, 0.0, z + 0.5, 17, 0.06, 0.05, CC.copy(lin(CY, 0.8)));
      } else if (row.type === "laser") {
        for (let c = 0; c < S.COLS; c++) {
          const st = S.laserState(row, c), fl = st === 1 && Math.floor(t * 18) % 2 === 0;
          neon.put(X(c), 0.38, z, 1, st === 2 ? 0.07 : 0.03, st === 2 ? 0.07 : 0.03, CC.copy(st === 2 ? lin(MAG, 3.2) : fl ? lin(MAG, 1.6) : lin(MAG, 0.22)));
          if (st === 2) { neon.put(X(c), 0.22, z, 1, 0.02, 0.02, CC.copy(lin(MAG, 1.8))); neon.put(X(c), 0.56, z, 1, 0.02, 0.02, CC.copy(lin(MAG, 1.8))); lines.put(X(c), 0.012, z, 1, 0.01, 0.5, CC.copy(lin(MAG, 0.18))); }
          if (c === 0 || row.groups[c] !== row.groups[c - 1]) post3(c - 0.5, z);
        }
        post3(S.COLS - 0.5, z);
        for (const c of [-3, -6, S.COLS + 2, S.COLS + 5]) neon.put(X(c), 0.38, z, 1.6, 0.025, 0.025, CC.copy(lin(MAG, 0.35)));
      }
      for (const c of row.coins) { const bob = Math.sin(t * 3 + c) * 0.05; coinP.put(X(c), 0.42 + bob, z, 1, 1, 1, CC.set(0xffffff), t * 2.4 + c * 0.7); spr(X(c), 0.42 + bob, z, GOLD, 0.9, 0.5); }
    }
    // the drone
    const dr = S.droneOf(), key = dr.id + dr.arms; if (key !== droneKey) { droneKey = key; buildDrone(dr); }
    const d = S.drone, p = S.dronePose();
    droneG.visible = droneGlow.visible = d.alive; droneShadow.visible = d.alive;
    if (d.alive) {
      const y = 0.42 + p.z * 1.3;
      droneG.position.set(X(p.x), y, Z(p.r)); droneG.rotation.set(d.hopT < 1 ? -d.tilt * Math.sin(Math.PI * d.hopT) * 0.35 : 0, 0, d.hopT < 1 ? -d.face * Math.sin(Math.PI * d.hopT) * 0.35 : d.bump > 0 ? Math.sin(d.bump * 60) * 0.15 : 0);
      for (let i = 0; i < rotors.length; i += 2) rotors[i + 1].rotation.y = t * 40 + i;
      droneGlow.position.set(X(p.x), y, Z(p.r)); droneGlow.material.color.copy(lin(dr.c, 0.55));
      droneLight.position.set(X(p.x), y + 0.5, Z(p.r) + 0.3);
      droneShadow.position.set(X(p.x), 0.03, Z(p.r)); droneShadow.scale.setScalar(1 - p.z * 0.6); droneShadow.material.opacity = 0.8 - p.z * 0.6;
    }
    for (const pl of POOLS) pl.end(); for (let i = sN; i < sprites.length; i++) sprites[i].visible = false;
    post.grade.uniforms.flash.value = S.flash * 0.35 * (CALM() ? 0.15 : 1);
    post.render(dt);
  }
  function post3(cx, z) { posts.put(X(cx), 0.36, z, 0.1, 0.72, 0.1, CC.set(0x3a1650)); neon.put(X(cx), 0.74, z, 0.12, 0.04, 0.12, CC.copy(lin(MAG, 2.4))); }
  function car(o, row, z) {
    const x0 = X(o.x - 0.5), x1 = x0 + o.len; if (x1 < -8.6 || x0 > 8.6) return;
    const cx = (x0 + x1) / 2, L = o.len - 0.1, bus = o.k === "bus", hb = bus ? 0.62 : o.k === "van" ? 0.52 : 0.34, d = row.dir;
    bodies.put(cx, 0.08 + hb / 2, z, L, hb, 0.66, CC.copy(lin(o.c, 0.28)));
    if (o.k === "car") cabins.put(cx - d * L * 0.05, 0.08 + hb + 0.12, z, L * 0.5, 0.22, 0.56, CC.set(0xffffff));
    else cabins.put(cx, 0.08 + hb * 0.62, z, L * 0.96, hb * 0.34, 0.68, CC.set(0xffffff));
    neon.put(cx, 0.07, z, L * 0.92, 0.04, 0.7, CC.copy(lin(o.c, 2.2)));   // underglow
    neon.put(cx, 0.08 + hb, z + 0.335, L * 0.9, 0.03, 0.01, CC.copy(lin(o.c, 1.8)));
    const fx = d > 0 ? x1 : x0, bx = d > 0 ? x0 : x1;
    for (const s of [-0.22, 0.22]) { neon.put(fx, 0.22, z + s, 0.03, 0.06, 0.12, CC.copy(lin([255, 250, 220], 3))); neon.put(bx, 0.22, z + s, 0.03, 0.05, 0.12, CC.copy(lin(RED, 2.5))); }
    spr(fx + d * 0.25, 0.22, z, [255, 245, 210], 0.9, 0.9); spr(fx + d * 1.1, 0.03, z, [255, 245, 210], 2.2, 0.22);
  }
  function train(row, z) {
    const tr = row.train, carL = 3.6;
    for (let i = 0; i < tr.len; i += carL) {
      const x0 = X(tr.x + i - 0.5) + 0.06, x1 = Math.min(X(tr.x + tr.len - 0.5), x0 + carL) - 0.06; if (x1 < -9 || x0 > 9) continue;
      const cx = (x0 + x1) / 2, L = x1 - x0;
      bodies.put(cx, 0.55, z, L, 0.9, 0.82, CC.copy(lin([40, 30, 70], 1)));
      neon.put(cx, 0.5, z + 0.415, L * 0.98, 0.06, 0.01, CC.copy(lin(tr.c, 2.6)));
      neon.put(cx, 1.01, z, L * 0.9, 0.03, 0.5, CC.copy(lin(tr.c, 1.4)));
      for (let k = x0 + 0.3; k < x1 - 0.3; k += 0.55) neon.put(k + 0.16, 0.74, z + 0.413, 0.3, 0.18, 0.01, CC.copy(lin([255, 235, 190], 1.1)));
    }
    const head = row.dir > 0 ? X(tr.x + tr.len - 0.5) : X(tr.x - 0.5);
    if (Math.abs(head) < 10) { spr(head + row.dir * 0.3, 0.5, z, [255, 255, 230], 2.4, 1.2); spr(head + row.dir * 2.5, 0.05, z, [255, 255, 230], 5, 0.3); }
  }
  function barge(o, row, z) {
    const x0 = X(o.x - 0.5), x1 = x0 + o.len; if (x1 < -8.6 || x0 > 8.6) return;
    const cx = (x0 + x1) / 2, L = o.len - 0.12;
    bodies.put(cx, -0.08, z, L, 0.26, 0.74, CC.copy(lin([46, 30, 64], 1)));
    neon.put(cx, -0.1, z + 0.375, L, 0.04, 0.01, CC.copy(lin(CY, 1.2))); neon.put(cx, -0.1, z - 0.375, L, 0.04, 0.01, CC.copy(lin(CY, 1.2)));
    const n = Math.max(1, Math.floor(o.len / 0.9)), cw = (L - 0.2) / n;
    for (let i = 0; i < n; i++) { const xx = x0 + 0.16 + cw * (i + 0.5); bodies.put(xx, 0.13, z, cw - 0.08, 0.18, 0.5, CC.copy(lin(o.c, 0.35))); neon.put(xx, 0.225, z, cw - 0.12, 0.01, 0.46, CC.copy(lin(o.c, 0.9))); }
  }
  const P2 = new THREE.Vector3();
  function toScreen(x, r, y = 0.4) { P2.set(X(x), y, Z(r)).project(camera); return { x: (P2.x + 1) / 2 * w, y: (1 - P2.y) / 2 * h }; }
  size(); placeCamera();
  return { ok: true, render, toScreen };
}
