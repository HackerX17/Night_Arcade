// Firewall Nights in 3D: the circuit board as a real board under a tilted camera: raised glowing traces with data running
// along them, chips with their pins, the core as a big processor, towers as hexagonal turrets (a laser that turns to its
// target, a spinning freeze crystal, a pulse dome, an arc coil), viruses as glowing darts and spiked bosses.
// The camera fits the board into the same rectangle the Original uses, so the HUD stays clear; taps and the pad buttons go
// through the camera both ways (toWorld, toScreen).
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { ShaderPass } from "../../kit/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x01040b);
  const camera = new THREE.PerspectiveCamera(36, 1, 10, 8000);
  const { BW, BH, G, TOWERS, VIRUS } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const X = (x) => x - BW / 2, Z = (y) => y - BH / 2;
  const add = (o, parent = scene) => { parent.add(o); return o; };
  const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

  add(new THREE.HemisphereLight(0x9fb6ff, 0x050818, 0.7));
  const key = add(new THREE.DirectionalLight(0xffffff, 0.9)); key.position.set(-500, 900, 700);

  // ---------- the board (rebuilt when the board changes) ----------
  let boardGrp = null, boardName = "", flowMesh = null, flowPaths = [], coreTop = null, coreBar = null, coreGlow = null, padMesh = null;
  function buildBoard(B) {
    // free the old board fully: its 1920x1080 painted texture and its materials too (only geometry was freed, so browsing boards
    // on the menu piled up textures until phones lost the GPU)
    if (boardGrp) { scene.remove(boardGrp); boardGrp.traverse((o) => { if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); } }); }
    boardGrp = add(new THREE.Group()); boardName = B.name; const col = B.C;
    // the resin with its grid and fine traces, painted once
    const S2 = 1.2, cnv = document.createElement("canvas"); cnv.width = Math.round(BW * S2); cnv.height = Math.round(BH * S2); const g = cnv.getContext("2d"); g.scale(S2, S2);
    const pan = g.createLinearGradient(0, 0, BW, BH); pan.addColorStop(0, "#04121f"); pan.addColorStop(1, "#06081c"); g.fillStyle = pan; g.fillRect(0, 0, BW, BH);
    g.strokeStyle = `rgba(${col.join(",")},.06)`; g.lineWidth = 1; for (let x = 0; x <= BW; x += G) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, BH); g.stroke(); } for (let y = 0; y <= BH; y += G) { g.beginPath(); g.moveTo(0, y); g.lineTo(BW, y); g.stroke(); }
    let sd = 77 + S.BOARDS.indexOf(B) * 17; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.strokeStyle = `rgba(${col.join(",")},.09)`; g.lineWidth = 2.2; for (let i = 0; i < 40; i++) { let x = Math.round(R() * 32) * G, y = Math.round(R() * 18) * G; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (R() < 0.5) x += (R() < 0.5 ? -1 : 1) * G * (1 + (R() * 3 | 0)); else y += (R() < 0.5 ? -1 : 1) * G * (1 + (R() * 3 | 0)); g.lineTo(x, y); } g.stroke(); }
    const tex = new THREE.CanvasTexture(cnv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const slab = add(new THREE.Mesh(new THREE.BoxGeometry(BW + 40, 30, BH + 40), [0, 1, 2, 3, 4, 5].map((i) => i === 2 ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.2 }) : new THREE.MeshStandardMaterial({ color: 0x050c1a, roughness: 0.4, metalness: 0.6 }))), boardGrp);
    slab.position.y = -15;
    // chips
    const chipMat = new THREE.MeshStandardMaterial({ color: 0x0a1228, roughness: 0.35, metalness: 0.5 }), pinMat = new THREE.MeshStandardMaterial({ color: lin(col, 0.25), emissive: lin(col), emissiveIntensity: 0.25, metalness: 0.8, roughness: 0.3 });
    for (const c of S.chipsFor(B)) { const m = add(new THREE.Mesh(new THREE.BoxGeometry(c.w, 10, c.h), chipMat), boardGrp); m.position.set(X(c.x + c.w / 2), 5, Z(c.y + c.h / 2));
      const n = Math.max(1, Math.floor((c.w - 10) / 10)); const pins = add(new THREE.InstancedMesh(new THREE.BoxGeometry(4, 3, 7), pinMat, n * 2), boardGrp);
      for (let i = 0; i < n; i++) for (const sg of [-1, 1]) { M.makeTranslation(X(c.x + 8 + i * 10), 1.5, Z(c.y + c.h / 2) + sg * (c.h / 2 + 3)); pins.setMatrixAt(i * 2 + (sg > 0 ? 1 : 0), M); } }
    // the traces: raised, glowing; data runs along them toward the core
    const traceMat = new THREE.MeshBasicMaterial({ color: lin(col, 1.9) }), baseMat = new THREE.MeshStandardMaterial({ color: lin(col, 0.12), emissive: lin(col), emissiveIntensity: 0.35, roughness: 0.4 });
    flowPaths = [];
    for (const p of B.P) { for (const sg of p.seg) { const len = sg.l, cx = (sg.ax + sg.bx) / 2, cz = (sg.ay + sg.by) / 2, a = Math.atan2(sg.by - sg.ay, sg.bx - sg.ax);
        const base = add(new THREE.Mesh(new THREE.BoxGeometry(len + 18, 3, 18), baseMat), boardGrp); base.position.set(X(cx), 1.5, Z(cz)); base.rotation.y = -a;
        const core = add(new THREE.Mesh(new THREE.BoxGeometry(len + 6, 2, 6), traceMat), boardGrp); core.position.set(X(cx), 4, Z(cz)); core.rotation.y = -a; }
      for (const [x, y] of p.pts.slice(1, -1)) { const j = add(new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 5, 16), traceMat), boardGrp); j.position.set(X(x), 3, Z(y)); }
      flowPaths.push(p); }
    flowMesh = add(new THREE.InstancedMesh(new THREE.SphereGeometry(3.5, 8, 6), new THREE.MeshBasicMaterial({ color: lin(col, 2.6) }), 240), boardGrp); flowMesh.frustumCulled = false;
    // the core: a big processor
    const [cx, cy] = B.CORE, coreG = add(new THREE.Group(), boardGrp); coreG.position.set(X(cx), 0, Z(cy));
    add(new THREE.Mesh(new THREE.BoxGeometry(130, 26, 130), new THREE.MeshStandardMaterial({ color: 0x06101e, roughness: 0.3, metalness: 0.6 })), coreG).position.y = 13;
    coreTop = add(new THREE.Mesh(new THREE.BoxGeometry(104, 4, 104), new THREE.MeshStandardMaterial({ color: 0x0a1a30, emissive: lin(col), emissiveIntensity: 0.4, roughness: 0.2 })), coreG); coreTop.position.y = 27;
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(62, 2.5, 8, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4), traceMat), coreG); ring.position.y = 27; ring.scale.set(1.06, 1, 1.06);
    const pins = add(new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 4, 14), pinMat, 20), coreG); let k = 0;
    for (let i = -2; i <= 2; i++) for (const sg of [-1, 1]) { M.makeTranslation(i * 22, 4, sg * 72); pins.setMatrixAt(k++, M); M.makeTranslation(sg * 72, 4, i * 22); M.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); pins.setMatrixAt(k++, M); }
    coreBar = add(new THREE.Mesh(new THREE.BoxGeometry(80, 3, 8).translate(40, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })), coreG); coreBar.position.set(-40, 30, 34);
    coreGlow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(col, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), coreG); coreGlow.scale.setScalar(300); coreGlow.position.y = 30; K.liftGlow(coreGlow, { hole: 0.55 });
    // build pads: hex outlines (redrawn each frame, since towers take them)
    padMesh = add(new THREE.InstancedMesh(new THREE.RingGeometry(19, 23, 6, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.82, 1.0), transparent: true, opacity: 0.6 }), 24), boardGrp); padMesh.frustumCulled = false;
    fitKey = "";
  }

  // ---------- towers, viruses, shots ----------
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b1226, roughness: 0.3, metalness: 0.6 });
  const towerObjs = new Map();
  function makeTower(type) {
    const T = TOWERS[type], col = T.c, grp = add(new THREE.Group()), neon = new THREE.MeshBasicMaterial({ color: lin(col, 2.2) }), glowMat = new THREE.MeshStandardMaterial({ color: lin(col, 0.3), emissive: lin(col), emissiveIntensity: 1.1, roughness: 0.25 });
    add(new THREE.Mesh(new THREE.CylinderGeometry(25, 28, 16, 6), darkMat), grp).position.y = 8;
    const rim = add(new THREE.Mesh(new THREE.TorusGeometry(25, 2, 6, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6), neon), grp); rim.position.y = 16;
    const head = add(new THREE.Group(), grp); head.position.y = 16;
    if (type === "laser") { add(new THREE.Mesh(new THREE.CylinderGeometry(12, 14, 12, 12), darkMat), head).position.y = 6; const barrel = add(new THREE.Mesh(new THREE.BoxGeometry(30, 7, 7).translate(15, 0, 0), glowMat), head); barrel.position.y = 10; }
    else if (type === "freeze") { const cr = add(new THREE.Mesh(new THREE.OctahedronGeometry(13, 0).scale(0.8, 1.4, 0.8), glowMat), head); cr.position.y = 24; cr.name = "spin"; }
    else if (type === "pulse") { add(new THREE.Mesh(new THREE.SphereGeometry(15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glowMat), head); for (const r of [20, 14]) { const rr = add(new THREE.Mesh(new THREE.TorusGeometry(r, 1.4, 6, 32).rotateX(Math.PI / 2), neon), head); rr.position.y = 2 + (20 - r) * 0.6; } }
    else { for (let i = 0; i < 4; i++) { const c2 = add(new THREE.Mesh(new THREE.TorusGeometry(10, 2.2, 6, 20).rotateX(Math.PI / 2), i % 2 ? neon : darkMat), head); c2.position.y = 4 + i * 6; } const b2 = add(new THREE.Mesh(new THREE.SphereGeometry(7, 14, 10), glowMat), head); b2.position.y = 30; }
    const glow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(col, 1.1), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })), grp); glow.scale.setScalar(110); glow.position.y = 20; K.liftGlow(glow, { hole: 0.3 });
    const pips = [0, 1, 2].map((i) => { const p = add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), neon), grp); p.position.set(-14 + i * 14, 3, 32); return p; });
    const aura = add(new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(col, 0.6), transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })), grp); aura.position.y = 2; aura.visible = false;
    return { grp, head, rim, neon, pips, aura, type };
  }
  // viruses: darts (instanced per kind) and bosses (their own meshes)
  const dartGeo = new THREE.ConeGeometry(1, 2.2, 4).rotateZ(-Math.PI / 2);
  const kinds = {}; for (const k in VIRUS) { if (VIRUS[k].boss) continue; const m = add(new THREE.InstancedMesh(dartGeo, new THREE.MeshStandardMaterial({ color: 0x0a0418, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.3 }), 300)); m.frustumCulled = false; m.setColorAt(0, C.set(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); kinds[k] = m; }
  for (const k in kinds) kinds[k].material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor;\n#endif"); };
  for (const k in kinds) kinds[k].material.customProgramCacheKey = () => "fw-dart";
  const bossObjs = new Map();
  function makeBoss(v) { const grp = add(new THREE.Group()); const body = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x14020c, emissive: lin(v.V.c), emissiveIntensity: 0.9, roughness: 0.3 })), grp);
    const spikes = add(new THREE.Group(), grp); for (let i = 0; i < 12; i++) { const phi = Math.acos(1 - 2 * (i + 0.5) / 12), th = Math.PI * (1 + Math.sqrt(5)) * i; const d = new THREE.Vector3(Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi));
      const sp = add(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 5).translate(0, 0.95, 0), new THREE.MeshBasicMaterial({ color: lin(v.V.c, 2) })), spikes); sp.quaternion.setFromUnitVectors(UP, d); }
    const glow = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(v.V.c, 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), grp); glow.scale.setScalar(4.5); K.liftGlow(glow, { hole: 0.42 });
    const ripple = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(v.V.c, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), scene); ripple.visible = false;
    return { grp, body, spikes, ripple }; }
  // beams, arcs, rings, sparks
  const beamMesh = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40)); beamMesh.frustumCulled = false; beamMesh.setColorAt(0, C.set(1, 1, 1));
  const arcGeo = new THREE.BufferGeometry(), arcPos = new Float32Array(400 * 6); arcGeo.setAttribute("position", new THREE.BufferAttribute(arcPos, 3).setUsage(THREE.DynamicDrawUsage));
  const arcLines = add(new THREE.LineSegments(arcGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0.8, 2.6, 1.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); arcLines.frustumCulled = false;
  const ringPool = Array.from({ length: 24 }, () => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); m.visible = false; m.position.y = 6; return m; });
  const MAXP = 500, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = add(new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 8, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }))); sparks.frustumCulled = false;
  const selRing = add(new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }))); selRing.position.y = 4; selRing.visible = false;

  // ---------- post ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.44, 0.32, 0.9], vignette: 0.7, grain: 0.016 });
  const neonPass = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neonPass, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- the camera: tilted, the board filling the Original's rectangle ----------
  let W = 0, H = 0, fitKey = ""; const look = new THREE.Vector3(), cam0 = new THREE.Vector3();
  function fit() {
    const w = innerWidth, h = innerHeight, L = S.LAY, k = [w, h, L.s, L.ox, L.oy, L.upright, boardName].join();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (k === fitKey) return; fitKey = k; camera.aspect = W / H; camera.updateProjectionMatrix();
    // the rectangle the Original draws the board in, in screen pixels
    const bw = (L.upright ? BH : BW) * L.s, bh = (L.upright ? BW : BH) * L.s, rx0 = L.ox, ry0 = L.oy, rx1 = rx0 + bw, ry1 = ry0 + bh;
    const pitch = THREE.MathUtils.degToRad(L.upright ? 72 : 60), dir = L.upright ? new THREE.Vector3(-Math.cos(pitch), Math.sin(pitch), 0) : new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    camera.up.set(0, 1, 0); look.set(0, 0, 0);
    const corners = [[-BW / 2, -BH / 2], [BW / 2, -BH / 2], [BW / 2, BH / 2], [-BW / 2, BH / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const box = () => { camera.updateMatrixWorld(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const c of corners) { V.copy(c).project(camera); const sx = (V.x * 0.5 + 0.5) * W, sy = (-V.y * 0.5 + 0.5) * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); } return [x0, y0, x1, y1]; };
    let D = 2000;
    for (let it = 0; it < 4; it++) {
      let lo = 300, hi = 12000; for (let i = 0; i < 28; i++) { const d = (lo + hi) / 2; camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); const [x0, y0, x1, y1] = box(); if (x1 - x0 <= rx1 - rx0 && y1 - y0 <= ry1 - ry0) hi = d; else lo = d; }
      D = hi; camera.position.copy(look).addScaledVector(dir, D); camera.lookAt(look);
      // nudge the aim so the board's box lands centred on the rectangle
      const [x0, y0, x1, y1] = box(), ddx = (rx0 + rx1) / 2 - (x0 + x1) / 2, ddy = (ry0 + ry1) / 2 - (y0 + y1) / 2, pxPerUnit = (x1 - x0) / (L.upright ? BH : BW);
      if (L.upright) { look.z -= ddx / pxPerUnit; look.x += ddy / pxPerUnit; } else { look.x -= ddx / pxPerUnit; look.z -= ddy / pxPerUnit * 1.15; }
    }
    camera.position.copy(look).addScaledVector(dir, D); camera.lookAt(look); cam0.copy(camera.position); camera.near = D * 0.2; camera.far = D * 4; camera.updateProjectionMatrix();
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -12), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function toWorld(px, py) { fit(); ndc.set(px / W * 2 - 1, -(py / H) * 2 + 1); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return { x: BW / 2, y: BH / 2 }; return { x: hit.x + BW / 2, y: hit.z + BH / 2 }; }
  function toScreen(x, y) { fit(); camera.updateMatrixWorld(); V.set(X(x), 12, Z(y)).project(camera); return { x: (V.x * 0.5 + 0.5) * W, y: (-V.y * 0.5 + 0.5) * H }; }

  // ---------- a frame ----------
  function render(dt, shake) {
    const B = S.B; if (B.name !== boardName) buildBoard(B); fit(); const t = S.t;
    camera.position.copy(cam0); if (shake) { camera.position.x -= shake.sx * 0.8; camera.position.z -= shake.sy * 0.8; } camera.lookAt(look);
    // data on the traces
    let nf = 0; for (const p of flowPaths) for (let d = (t * 70) % 60; d < p.len && nf < 240; d += 60) { const a = S.at(p, d); M.makeTranslation(X(a.x), 6, Z(a.y)); flowMesh.setMatrixAt(nf++, M); } flowMesh.count = nf; flowMesh.instanceMatrix.needsUpdate = true;
    // pads
    let np = 0; for (const p of S.pads) { if (np >= 24) break; M.makeTranslation(X(p.x), 2.5, Z(p.y)); padMesh.setMatrixAt(np++, M); } padMesh.count = np; padMesh.instanceMatrix.needsUpdate = true;
    // the core
    const core = S.core / 100; coreBar.scale.x = Math.max(0.001, core); coreBar.material.color.copy(lin([255 * (1 - core) + 61 * core, 46 + 209 * core, 77 + 99 * core], 1.6));
    coreTop.material.emissiveIntensity = 0.4 + S.coreHit * 1.6; coreGlow.material.color.copy(S.coreHit > 0.05 ? lin([255, 46, 77], 1.3) : lin(B.C, 1.1));
    // towers
    const seen = new Set();
    for (const tw of S.towers) { let o = towerObjs.get(tw.id); if (!o || o.type !== tw.type) { if (o) scene.remove(o.grp); o = makeTower(tw.type); towerObjs.set(tw.id, o); } seen.add(tw.id);
      o.grp.position.set(X(tw.x), 0, Z(tw.y)); o.grp.scale.setScalar(0.9 + tw.lv * 0.08);
      if (tw.type === "laser") o.head.rotation.y = -tw.ang; const sp = o.head.getObjectByName("spin"); if (sp) sp.rotation.y = t * 1.6;
      o.pips.forEach((p, i) => (p.visible = i < tw.lv)); o.rim.material.color.copy(tw.off > 0 ? (Math.sin(t * 20) > 0 ? new THREE.Color(2, 1, 0.2) : new THREE.Color(0.2, 0.1, 0)) : lin(TOWERS[tw.type].c, 2.2));
      if (tw.type === "freeze") { const R = TOWERS.freeze.lv[tw.lv - 1].range; o.aura.visible = !!tw.active; o.aura.scale.setScalar(R / (0.9 + tw.lv * 0.08)); o.aura.material.opacity = 0.1 + 0.05 * Math.sin(t * 4); } }
    for (const [id, o] of towerObjs) if (!seen.has(id)) { scene.remove(o.grp); towerObjs.delete(id); }
    // the selected tower's reach
    const sel = S.sel; selRing.visible = !!(sel && sel.tw); if (selRing.visible) { const R = TOWERS[sel.tw.type].lv[sel.tw.lv - 1].range; selRing.position.set(X(sel.tw.x), 4, Z(sel.tw.y)); selRing.scale.setScalar(R); selRing.material.color.copy(lin(TOWERS[sel.tw.type].c, 1.4)); }
    // viruses
    const counts = {}; for (const k in kinds) counts[k] = 0; const bseen = new Set();
    for (const v of S.viruses) { if (v.dead) continue;
      if (v.V.boss) { let o = bossObjs.get(v.id); if (!o) { o = makeBoss(v); bossObjs.set(v.id, o); } bseen.add(v.id); const r = v.V.r;
        o.grp.visible = v.burrow <= 0; o.grp.position.set(X(v.x), r + 6 + Math.sin(t * 3) * 3, Z(v.y)); o.grp.scale.setScalar(r); o.body.rotation.set(t * 0.7, t, 0); o.spikes.rotation.set(t * 0.7, t, 0);
        o.body.material.emissive.copy(v.hitT > 0 ? new THREE.Color(1, 1, 1) : lin(v.V.c)); o.ripple.visible = v.burrow > 0; if (o.ripple.visible) { o.ripple.position.set(X(v.x), 3, Z(v.y)); o.ripple.scale.setScalar(r * (1.4 + 0.4 * Math.sin(t * 10))); } continue; }
      const m = kinds[v.type], i = counts[v.type]++; if (i >= 300) continue; const r = v.V.r;
      Q.setFromEuler(E.set(0, -v.ang, 0)); M.compose(V.set(X(v.x), r + 5, Z(v.y)), Q, SC.set(r, r * 0.6, r)); m.setMatrixAt(i, M); m.setColorAt(i, v.hitT > 0 ? C.setRGB(3, 3, 3) : v.slowT > 0 && v.slow > 0 ? C.copy(lin(v.V.c, 1.4)).lerp(new THREE.Color(1.2, 0.5, 2.2), 0.45) : lin(v.V.c, 1.5)); }
    for (const k in kinds) { const m = kinds[k]; m.count = counts[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const [id, o] of bossObjs) if (!bseen.has(id)) { scene.remove(o.grp); scene.remove(o.ripple); bossObjs.delete(id); }
    // laser beams
    let nb = 0; for (const b of S.beams) { if (nb >= 40) break; const dx = b.x1 - b.x0, dy = b.y1 - b.y0, len = Math.hypot(dx, dy); Q.setFromEuler(E.set(0, -Math.atan2(dy, dx), 0)); M.compose(V.set(X(b.x0), 26, Z(b.y0)), Q, SC.set(len, 2.2 * b.w, 2.2 * b.w)); beamMesh.setMatrixAt(nb, M); beamMesh.setColorAt(nb, lin(b.c, 2.6)); nb++; }
    beamMesh.count = nb; beamMesh.instanceMatrix.needsUpdate = true; if (beamMesh.instanceColor) beamMesh.instanceColor.needsUpdate = true;
    // arcs
    let na = 0; for (const a of S.arcs) for (let i = 1; i < a.pts.length; i++) { const [ax, ay] = a.pts[i - 1], [bx, by] = a.pts[i]; let px = ax, py = ay, ph = i === 1 ? 40 : 14;
      for (let s2 = 1; s2 <= 4; s2++) { if (na >= 400) break; const u = s2 / 4, j = s2 < 4 ? (Math.random() - 0.5) * 16 : 0, nx = ax + (bx - ax) * u + j, ny = ay + (by - ay) * u - j, nh = 14 + (ph - 14) * (1 - u), o = na * 6;
        arcPos[o] = X(px); arcPos[o + 1] = ph; arcPos[o + 2] = Z(py); arcPos[o + 3] = X(nx); arcPos[o + 4] = nh; arcPos[o + 5] = Z(ny); px = nx; py = ny; ph = nh; na++; } }
    arcGeo.setDrawRange(0, na * 2); arcGeo.attributes.position.needsUpdate = true;
    // rings and sparks
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], a = r.life / r.max; m.visible = true; m.position.set(X(r.x), 6, Z(r.y)); m.scale.setScalar(Math.max(1, r.r1 + (r.r0 - r.r1) * a)); m.material.color.copy(lin(r.c, 2)); m.material.opacity = a; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    let ns = 0; for (const p of S.fx) { if (ns >= MAXP) break; const a = p.life / p.max; pPos[ns * 3] = X(p.x); pPos[ns * 3 + 1] = 10 + (1 - a) * 14; pPos[ns * 3 + 2] = Z(p.y); pCol[ns * 3] = p.c[0] / 255 * 2 * a; pCol[ns * 3 + 1] = p.c[1] / 255 * 2 * a; pCol[ns * 3 + 2] = p.c[2] / 255 * 2 * a; ns++; }
    pGeo.setDrawRange(0, ns); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    post.bloom.strength = 0.44 + (S.flash || 0) * 0.8;
    post.render(dt);
  }
  return { ok: true, render, toWorld, toScreen };
}
