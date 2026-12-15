// Beam Weaver in 3D: the same puzzle on a dark glass table, seen from above at a tilt. The mirrors, splitters, prisms,
// crystals, emitters, filters and walls are models made in Blender (models/pieces.glb); the beams are real glowing rods
// a hand's height above the glass, and the light they throw lies on the table under them. The game itself runs unchanged.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const TAU = Math.PI * 2, D2R = Math.PI / 180;
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;   // soft highlights, so the glow never washes out what you play
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x090320);
  scene.environment = K.cityEnv(renderer, { sky: [0.03, 0.01, 0.08], horizon: [0.45, 0.16, 0.6], intensity: 0.9, seed: 23 });
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  add(new THREE.HemisphereLight(0x7a5cff, 0x10041c, 0.9));
  const key = add(new THREE.DirectionalLight(0xe8dcff, 1.4)); key.position.set(-4, 10, 6);
  const rim = add(new THREE.DirectionalLight(0x00e5ff, 0.5)); rim.position.set(6, 4, -8);

  // ---------- the room: a dark floor far below and a soft violet haze behind ----------
  add(new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.012, 0.004, 0.04), hor = vec3(0.09, 0.03, 0.2); gl_FragColor = vec4(mix(hor, top, smoothstep(-0.3, 0.6, h)), 1.0); }" }))).renderOrder = -10;

  // ---------- materials for the Blender models, by the names the models carry ----------
  const MATS = {
    frame: new THREE.MeshStandardMaterial({ color: 0x2a2540, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.2 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xb48cff, metalness: 1, roughness: 0.22, emissive: 0x3a1670, envMapIntensity: 1.4 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xf2f0ff, metalness: 1, roughness: 0.04, envMapIntensity: 2.2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfe0ff, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.32, envMapIntensity: 2, depthWrite: false }),
    stone: new THREE.MeshStandardMaterial({ color: 0x120c22, metalness: 0.35, roughness: 0.45, envMapIntensity: 0.8 }),
    seam: new THREE.MeshBasicMaterial({ color: lin([180, 107, 255], 2.2), toneMapped: false }),
    lens: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    gem: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.85, envMapIntensity: 2 }),
    lockpin: new THREE.MeshStandardMaterial({ color: 0xe0b45a, metalness: 1, roughness: 0.25, emissive: 0x3a2400, envMapIntensity: 1.5 }),
  };
  let T = null;   // the model templates, by piece name
  const modelURL = new URL("../models/pieces.glb", import.meta.url).href;
  K.model(modelURL).then((root) => {
    T = {};
    for (const name of ["mirror", "splitter", "prism", "crystal", "emitter", "filter", "wall", "lock"]) {
      const o = root.getObjectByName(name); if (!o) continue;
      o.traverse((m) => { if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
        const swap = mats.map((mm) => (name === "lock" ? MATS.lockpin : MATS[mm.name] || MATS.frame)); m.material = Array.isArray(m.material) ? swap : swap[0]; });
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); T[name] = o;
    }
    builtFor = null;
  }).catch((e) => { console.warn("Beam Weaver models didn't load, using plain shapes:", e); T = plainShapes(); builtFor = null; });
  function plainShapes() {   // if the models can't load: simple stand-ins, so the 3D look still plays
    const mk = (geo, mat, y) => { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return g; };
    return { mirror: mk(new THREE.BoxGeometry(0.86, 0.46, 0.05), MATS.mirror, 0.32), splitter: mk(new THREE.BoxGeometry(0.86, 0.46, 0.035), MATS.glass, 0.32),
      prism: mk(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 3), MATS.glass, 0.34), crystal: mk(new THREE.OctahedronGeometry(0.3), MATS.gem, 0.46),
      emitter: mk(new THREE.BoxGeometry(0.62, 0.42, 0.62), MATS.stone, 0.21), filter: mk(new THREE.BoxGeometry(0.5, 0.5, 0.5), MATS.glass, 0.31),
      wall: mk(new THREE.BoxGeometry(0.94, 0.62, 0.94), MATS.stone, 0.31), lock: new THREE.Group() };
  }

  // ---------- the table ----------
  const table = add(new THREE.Group());
  let tableFor = null, bw = 0, bh = 0;
  const X = (x) => x - bw / 2, Z = (y) => y - bh / 2;   // board cells (left/top corner at 0) in three's units
  function cellTexture(w, h) {
    const px = 64, c = document.createElement("canvas"); c.width = w * px; c.height = h * px; const g = c.getContext("2d");
    g.fillStyle = "#0b0620"; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = x * px + 4, y0 = y * px + 4, s = px - 8, r = 10;
      g.beginPath(); g.moveTo(x0 + r, y0); g.arcTo(x0 + s, y0, x0 + s, y0 + s, r); g.arcTo(x0 + s, y0 + s, x0, y0 + s, r); g.arcTo(x0, y0 + s, x0, y0, r); g.arcTo(x0, y0, x0 + s, y0, r); g.closePath();
      g.fillStyle = "#140c2e"; g.fill(); g.strokeStyle = "rgba(190,150,255,.28)"; g.lineWidth = 1.5; g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function buildTable(B) {
    for (const o of [...table.children]) { table.remove(o); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }
    bw = B.w; bh = B.h; const m = 0.24;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(bw + 2 * m, 0.24, bh + 2 * m), new THREE.MeshStandardMaterial({ color: 0x1a1236, metalness: 0.5, roughness: 0.18, envMapIntensity: 1.3 }));
    slab.position.y = -0.12; table.add(slab);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: cellTexture(bw, bh), metalness: 0.3, roughness: 0.12, envMapIntensity: 1.6 }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.002; table.add(top);
    const rimM = new THREE.MeshBasicMaterial({ color: lin([180, 107, 255], 1.6), toneMapped: false });
    for (const [sx, sz, px, pz] of [[bw + 2 * m, 0.03, 0, -bh / 2 - m], [bw + 2 * m, 0.03, 0, bh / 2 + m], [0.03, bh + 2 * m, -bw / 2 - m, 0], [0.03, bh + 2 * m, bw / 2 + m, 0]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.03, sz), rimM); r.position.set(px, 0.005, pz); table.add(r);
    }
    const under = new THREE.Mesh(new THREE.PlaneGeometry(bw + 6, bh + 6), new THREE.MeshBasicMaterial({ map: K.softTexture(), color: lin([150, 80, 255], 0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    under.rotation.x = -Math.PI / 2; under.position.y = -0.3; table.add(under);
    tableFor = B;
  }

  // ---------- the pieces, rebuilt for each new puzzle ----------
  const pieces = add(new THREE.Group());
  let builtFor = null; const byCell = new Map();
  function clone(name) { const o = T[name].clone(true); return o; }
  function tintClone(o, matName, color, k = 1) {   // a copy of one material on this piece, in its own colour
    let mine = null; o.traverse((m) => { if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
      const out = mats.map((mm) => { if (mm !== MATS[matName]) return mm; if (!mine) { mine = mm.clone(); if (mine.color) mine.color.copy(lin(color, k)); } return mine; });
      m.material = Array.isArray(m.material) ? out : out[0]; });
    return mine;
  }
  function buildPieces(B) {
    for (const o of [...pieces.children]) pieces.remove(o);
    byCell.clear();
    B.cells.forEach((c, i) => {
      if (c.k === "e") return;
      const name = { w: "wall", E: "emitter", M: "mirror", S: "splitter", P: "prism", X: "crystal", F: "filter" }[c.k]; if (!T[name]) return;
      const o = clone(name), info = { o, c }; o.position.set(X(c.x + 0.5), 0, Z(c.y + 0.5));
      if (c.k === "E") { info.lens = tintClone(o, "lens", S.PAL[c.c], 3); o.rotation.y = -[-90, 0, 90, 180][c.d] * D2R; info.glow = add(K.glowSprite(lin(S.PAL[c.c], 1), 0.9, 1), pieces); info.glow.position.set(X(c.x + 0.5) + S.DX[c.d] * 0.32, 0.28, Z(c.y + 0.5) + S.DY[c.d] * 0.32); }
      if (c.k === "F") { info.glass = tintClone(o, "glass", S.PAL[c.c], 1); info.glass.opacity = 0.42; info.glass.emissive = lin(S.PAL[c.c], 0.25); }
      if (c.k === "X") { info.gem = tintClone(o, "gem", S.PAL[c.c], 1); info.gem.emissive = new THREE.Color(0); o.traverse((m) => { if (m.isMesh && m.material === info.gem) info.gemMesh = m; });
        info.glow = add(K.liftGlow(K.glowSprite(lin(S.PAL[c.c], 1), 1.6, 1), { k: 1.5 }), pieces); info.glow.position.set(X(c.x + 0.5), 0.48, Z(c.y + 0.5));
        info.ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.37, 6), new THREE.MeshBasicMaterial({ color: lin(S.PAL[c.c], 0.9), toneMapped: false, transparent: true, opacity: 0.7, depthWrite: false }));
        info.ring.rotation.x = -Math.PI / 2; info.ring.position.set(X(c.x + 0.5), 0.006, Z(c.y + 0.5)); pieces.add(info.ring); }
      if (S.N(c) && c.lock && T.lock) o.add(clone("lock"));
      pieces.add(o); byCell.set(i, info);
    });
    builtFor = B;
  }

  // ---------- the beams: a bright core and a soft sleeve, and the light they spill on the glass ----------
  const BEAM_Y = 0.3, CYL = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); CYL.rotateZ(Math.PI / 2);
  const coreMats = new Map(), sleeveMats = new Map(), spillMats = new Map();
  const spillTex = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c); })();
  const matFor = (map, c, make) => { if (!map.has(c)) map.set(c, make(c)); return map.get(c); };
  const core = (c) => matFor(coreMats, c, () => new THREE.MeshBasicMaterial({ color: lin(S.PAL[c].map((v) => v + (255 - v) * 0.5), 2.6), toneMapped: false }));
  const sleeve = (c) => matFor(sleeveMats, c, () => new THREE.MeshBasicMaterial({ color: lin(S.PAL[c], 0.9), toneMapped: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  const spill = (c) => matFor(spillMats, c, () => new THREE.MeshBasicMaterial({ map: spillTex, color: lin(S.PAL[c], 0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const beams = add(new THREE.Group()); const PLANE = new THREE.PlaneGeometry(1, 1); PLANE.rotateX(-Math.PI / 2);
  let beamsFor = null;
  function buildBeams(B, tr) {
    for (const o of [...beams.children]) beams.remove(o);
    if (!tr || !tr.segs) return;
    for (const [k, v] of tr.segs) {
      const cell = k >> 2, d = k & 3, x = cell % B.w, y = (cell / B.w) | 0, src = B.cells[cell];
      const from = src.k === "E" ? 0.32 : 0, nx = x + S.DX[d], ny = y + S.DY[d], off = nx < 0 || ny < 0 || nx >= B.w || ny >= B.h;
      const reach = off ? 0.74 : v.half ? 0.46 : 1, len = reach - from; if (len <= 0) continue;
      const mx = X(x + 0.5) + S.DX[d] * (from + len / 2), mz = Z(y + 0.5) + S.DY[d] * (from + len / 2), ry = d % 2 ? 0 : Math.PI / 2;
      const a = new THREE.Mesh(CYL, core(v.c)); a.scale.set(len, 0.022, 0.022); a.position.set(mx, BEAM_Y, mz); a.rotation.y = ry; beams.add(a);
      const b = new THREE.Mesh(CYL, sleeve(v.c)); b.scale.set(len, 0.07, 0.07); b.position.set(mx, BEAM_Y, mz); b.rotation.y = ry; b.renderOrder = 2; beams.add(b);
      const sp = new THREE.Mesh(PLANE, spill(v.c)); sp.scale.set(len, 1, 0.55); sp.position.set(mx, 0.01, mz); sp.rotation.y = ry; sp.renderOrder = 1; beams.add(sp);
    }
    beamsFor = tr;
  }

  // ---------- the hint ring, the keyboard ring and the sparks ----------
  const hintRing = add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: lin([255, 210, 63], 2.4), toneMapped: false })));
  hintRing.rotation.x = -Math.PI / 2;
  const curRing = add(new THREE.Mesh(new THREE.RingGeometry(0.47, 0.5, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: lin([0, 229, 255], 1.8), toneMapped: false, transparent: true, depthWrite: false })));
  curRing.rotation.x = -Math.PI / 2;
  const MAXP = 400, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const sparks = add(new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: K.softTexture() })));
  sparks.frustumCulled = false;

  const post = K.post(renderer, scene, camera, { bloom: [0.48, 0.35, 0.9], vignette: 0.8, grain: 0.018 });
  let w = 0, h = 0;
  function size() {
    const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h);
  }
  // the camera: tilted toward the table, pulled back until the whole table fits between the moves at the top and the
  // tool bar at the bottom, and shifted so the table sits in the middle of that space
  const TILT = 34 * D2R, C3 = new THREE.Vector3(), V = S.view;
  function placeCamera(orbit) {
    const asp = w / h; camera.fov = asp < 1 ? 46 : 38; camera.aspect = asp; camera.clearViewOffset();
    const top = V.top, bot = V.bot, availH = Math.max(80, h - top - bot), availW = w - 24, m = 0.34;
    const corners = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [0, 0.8]) corners.push(new THREE.Vector3(sx * (bw / 2 + m), yy, sz * (bh / 2 + m)));
    const yaw = orbit || 0, dir = new THREE.Vector3(Math.sin(yaw) * Math.sin(TILT), Math.cos(TILT), Math.cos(yaw) * Math.sin(TILT));
    let lo = 2, hi = 80;
    for (let it = 0; it < 26; it++) {
      const d = (lo + hi) / 2; camera.position.copy(dir).multiplyScalar(d); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of corners) { C3.copy(p).project(camera); x0 = Math.min(x0, C3.x); x1 = Math.max(x1, C3.x); y0 = Math.min(y0, C3.y); y1 = Math.max(y1, C3.y); }
      const pw = (x1 - x0) / 2 * w, ph = (y1 - y0) / 2 * h;
      if (pw <= availW && ph <= availH) hi = d; else lo = d;
    }
    camera.position.copy(dir).multiplyScalar(hi); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let y0 = Infinity, y1 = -Infinity; for (const p of corners) { C3.copy(p).project(camera); y0 = Math.min(y0, C3.y); y1 = Math.max(y1, C3.y); }
    const boardMid = (1 - (y0 + y1) / 2) / 2 * h, want = top + availH / 2;   // in pixels from the top
    camera.setViewOffset(w, h, 0, boardMid - want, w, h); camera.updateProjectionMatrix();
  }

  let t3 = 0, lastKey = "";
  function render(dt) {
    size(); t3 += dt;
    const B = S.B; if (!B) return;
    if (tableFor !== B) buildTable(B);
    if (T && builtFor !== B) buildPieces(B);
    if (beamsFor !== S.tr) buildBeams(B, S.tr);
    const menu = S.state === "menu", ck = `${w}x${h}|${V.top}|${V.bot}|${bw}x${bh}|${menu}`;
    if (menu) placeCamera(Math.sin(t3 * 0.15) * 0.35); else if (ck !== lastKey) placeCamera(0);
    lastKey = menu ? "" : ck;
    // turn the pieces as the flat game turns them
    for (const [i, info] of byCell) {
      const c = info.c;
      if (S.N(c)) { const wob = c.wob ? Math.sin(c.wob * 30) * c.wob * 8 : 0; info.o.rotation.y = -(c.vr + wob) * D2R; }
      if (c.k === "X") {
        const got = S.tr.got[i], ok = got === c.c, pulse = 0.85 + 0.15 * Math.sin(t3 * 3 + i);
        info.gem.emissive.copy(ok ? lin(S.PAL[c.c], 1.6 * pulse) : got ? lin(S.PAL[got], 0.35) : lin(S.PAL[c.c], 0.06));
        info.glow.material.opacity = ok ? 0.9 * pulse : got ? 0.25 : 0; info.glow.visible = !!got;
        if (info.gemMesh) info.gemMesh.rotation.y = ok ? t3 * 0.9 : 0;   // the gem spins on its own axis when it is lit
        info.ring.material.opacity = ok ? 1 : 0.5;
      }
      if (c.k === "E" && info.glow) info.glow.material.opacity = 0.75 + 0.25 * Math.sin(t3 * 4 + i);
    }
    beams.visible = true;
    // rings
    const hnt = S.hint; hintRing.visible = !!hnt;
    if (hnt) { const c = B.cells[hnt.i], p = 0.5 + 0.5 * Math.sin(t3 * 6); hintRing.position.set(X(c.x + 0.5), 0.02 + 0.03 * p, Z(c.y + 0.5)); hintRing.scale.setScalar(1 + 0.06 * p); }
    curRing.visible = S.kbd && S.state === "play"; if (curRing.visible) { curRing.position.set(X(S.cursor.x + 0.5), 0.015, Z(S.cursor.y + 0.5)); curRing.material.opacity = 0.6 + 0.4 * Math.sin(t3 * 5); }
    // sparks from crystals that light
    const bs = S.bursts; let n = 0;
    for (const p of bs) { if (n >= MAXP) break; const a = Math.min(1, p.life * 1.6), c = lin(p.c, 2 * a);
      pPos[n * 3] = X(p.x); pPos[n * 3 + 1] = 0.45 + (1.1 - p.life) * 0.5; pPos[n * 3 + 2] = Z(p.y); pCol[n * 3] = c.r; pCol[n * 3 + 1] = c.g; pCol[n * 3 + 2] = c.b; n++; }
    pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    post.grade.uniforms.flash.value = S.flash * 0.3 * (CALM() ? 0.15 : 1);
    post.render(dt);
  }
  // a tap: which cell is under the finger, on a plane at the height of the pieces
  const ray = new THREE.Raycaster(), NDC = new THREE.Vector2(), PL = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), HIT = new THREE.Vector3();
  function pick(px, py) {
    if (!S.B) return null; NDC.set(px / w * 2 - 1, -(py / h) * 2 + 1); ray.setFromCamera(NDC, camera);
    if (!ray.ray.intersectPlane(PL, HIT)) return null;
    const x = Math.floor(HIT.x + bw / 2), y = Math.floor(HIT.z + bh / 2);
    return x >= 0 && y >= 0 && x < S.B.w && y < S.B.h ? { x, y } : null;
  }
  // where a board point (in cells, at a height) lands on screen
  const P2 = new THREE.Vector3();
  function toScreen(x, y, yy = 0.3) { P2.set(X(x), yy, Z(y)).project(camera); return { x: (P2.x + 1) / 2 * w, y: (1 - P2.y) / 2 * h }; }
  size();
  return { ok: true, render, pick, toScreen };
}
