// Wakeglow in 3D: a chase camera over black, mirror-like water between low quay walls with neon strips. The boats are
// Blender jet boats in each racer's colour; their wakes are glowing ribbons that widen and fade. Ramps, buoys, the start
// gate and the land (lake trees and cabins, harbour sheds and containers, canal houses with lit windows) are built from the
// same course data the game uses. Lighting stays gentle (ACES 1.0, soft bloom) so the water stays dark and the boats and
// banks stay easy to read. The game itself runs unchanged; the 2D layer still draws the small map and the steering ring.
import * as THREE from "three";
import * as K from "../../shared/na3d/kit.js";

const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020409); scene.fog = new THREE.FogExp2(0x03050c, 0.0085);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.3, 900);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  add(new THREE.HemisphereLight(0x7d8cff, 0x05060c, 0.55));
  const moon = add(new THREE.DirectionalLight(0xbfd4ff, 0.7)); moon.position.set(-60, 120, -40);
  try { scene.environment = K.cityEnv(renderer, { sky: [0.01, 0.01, 0.04], horizon: [0.25, 0.1, 0.35], intensity: 0.55 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- the course: built once per water ----------
  const box = new THREE.BoxGeometry(1, 1, 1);
  const winTex = (() => { let s = 23; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (R() < 0.45) { g.fillStyle = R() < 0.6 ? "#ffd9a0" : "#a8e8ff"; g.globalAlpha = 0.3 + R() * 0.6; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  let built = null, root = null;
  function ribbon(C, o0, o1, y0, y1, flat) {   // a strip along the course between two offsets (flat) or two heights (a wall)
    const n = C.n, pos = new Float32Array((n + 1) * 6), idx = [];
    for (let i = 0; i <= n; i++) { const j = i % n, x = C.x[j], z = C.y[j], nx = C.nx[j], nz = C.ny[j];
      if (flat) { pos.set([x + nx * o0, y0, z + nz * o0, x + nx * o1, y0, z + nz * o1], i * 6); } else { pos.set([x + nx * o0, y0, z + nz * o0, x + nx * o0, y1, z + nz * o0], i * 6); }
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.BufferAttribute(pos, 3)); gm.setIndex(idx); gm.computeVertexNormals(); return gm;
  }
  function build(C) {
    if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry && o.geometry !== box) o.geometry.dispose(); }); }
    root = add(new THREE.Group()); const T = C.T, hw = T.w / 2, col = T.col;
    const [x0, y0, x1, y1] = C.box, cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, span = Math.max(x1 - x0, y1 - y0) + 300;
    const land = add(new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.MeshStandardMaterial({ color: T.venue === "Lake" ? 0x050a08 : 0x07070d, roughness: 0.95 })), root); land.rotation.x = -Math.PI / 2; land.position.set(cx, -0.02, cz);
    const water = add(new THREE.Mesh(ribbon(C, -hw - 0.3, hw + 0.3, 0, 0, true), new THREE.MeshStandardMaterial({ color: 0x010811, roughness: 0.1, metalness: 0.85, envMapIntensity: 0.9 })), root);
    // quay walls with a neon strip on top, and the strip's glow lying on the water
    const wallM = new THREE.MeshStandardMaterial({ color: 0x0b0d16, roughness: 0.7, side: THREE.DoubleSide }), neonM = new THREE.MeshBasicMaterial({ color: lin(col, 1.7) });
    const glowM = new THREE.MeshBasicMaterial({ color: lin(col, 0.22), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const s of [-1, 1]) { add(new THREE.Mesh(ribbon(C, s * hw, 0, 0, 0.9, false), wallM), root); add(new THREE.Mesh(ribbon(C, s * hw, s * (hw + 0.25), 0.92, 0, true), neonM), root);
      const gl = add(new THREE.Mesh(ribbon(C, s * hw, s * (hw - 2.2), 0.03, 0, true), glowM), root); gl.renderOrder = 2; }
    // land props, instanced
    const props = C.props, house = new THREE.MeshStandardMaterial({ color: 0x0a0916, roughness: 0.8, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.22 });
    const shed = new THREE.MeshStandardMaterial({ color: 0x14121c, roughness: 0.7, metalness: 0.3 }), tree = new THREE.MeshStandardMaterial({ color: 0x06120c, roughness: 1 });
    const kind = T.venue, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const geo = kind === "Lake" ? new THREE.ConeGeometry(0.5, 1, 7) : box, mt = kind === "Canals" ? house : kind === "Harbour" ? shed : tree;
    const inst = add(new THREE.InstancedMesh(geo, mt, Math.max(1, props.length)), root); let k = 0;
    for (const p of props) { const h = kind === "Canals" ? 6 + p.h * 12 : kind === "Harbour" ? 2.5 + p.h * 4 : 3 + p.s * 1.6; Q.setFromAxisAngle(up, -p.a);
      if (kind === "Lake") Sc.set(p.s * 1.6, h, p.s * 1.6); else Sc.set(p.s * 2, h, p.s * (kind === "Canals" ? 1.6 : 0.9));
      M.compose(P.set(p.x, h / 2, p.y), Q, Sc); inst.setMatrixAt(k++, M); }
    inst.count = k; inst.instanceMatrix.needsUpdate = true;
    if (kind === "Lake") { // a few cabin lights between the trees
      for (const p of props) if (p.h > 0.8) { const s = add(K.glowSprite(0xffc27a, 2.2, 1.2), root); s.position.set(p.x, 1.2, p.y); } }
    else if (kind === "Harbour") { for (const p of props) if (p.lit > 0.75) { const s = add(K.glowSprite(0xff4a5a, 1.6, 1.6), root); s.position.set(p.x, 4 + p.h * 4, p.y); s.userData.blink = p.h * 9; } }
    // ramps: yellow wedges with lit edges
    const rampM = new THREE.MeshStandardMaterial({ color: 0x2a2206, roughness: 0.4, emissive: 0xffd23f, emissiveIntensity: 0.35 });
    for (const r of C.ramps) { const m = add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, r.w), rampM), root); m.position.set(r.x, 0.35, r.y); m.rotation.set(0, -r.a, 0); m.rotateZ(0.16);
      const e = add(K.glowSprite(0xffd23f, 3, 0.8), root); e.position.set(r.x, 0.9, r.y); }
    // buoys
    const buoyM = new THREE.MeshStandardMaterial({ color: 0xff3048, roughness: 0.4, emissive: 0xff2040, emissiveIntensity: 0.5 }), cyl = new THREE.CylinderGeometry(0.9, 1.1, 1.4, 14);
    for (const u of C.buoys) { const m = add(new THREE.Mesh(cyl, buoyM), root); m.position.set(u.x, 0.5, u.y); const s = add(K.glowSprite(0xff4060, 5, 0.9), root); s.position.set(u.x, 1.5, u.y); }
    // start gate
    const gateM = new THREE.MeshBasicMaterial({ color: lin(col, 1.6) }), postM = new THREE.MeshStandardMaterial({ color: 0x12131c, roughness: 0.6 });
    const gate = add(new THREE.Group(), root); gate.position.set(C.x[0], 0, C.y[0]); gate.rotation.y = -C.ang[0];
    for (const s of [-1, 1]) { const p = add(new THREE.Mesh(box, postM), gate); p.scale.set(0.6, 7, 0.6); p.position.set(0, 3.5, s * (hw + 0.6)); }
    const bar = add(new THREE.Mesh(box, gateM), gate); bar.scale.set(0.5, 0.5, T.w + 2); bar.position.set(0, 7, 0);
    const chk = add(new THREE.Mesh(new THREE.PlaneGeometry(1.4, T.w), new THREE.MeshBasicMaterial({ color: 0x9aa0b8, transparent: true, opacity: 0.35, depthWrite: false })), gate); chk.rotation.x = -Math.PI / 2; chk.position.y = 0.04;
    built = C;
  }

  // ---------- boats, ghost, wakes, spray ----------
  let proto = null;
  K.model("models/jetboat.glb").then((p) => { proto = p; for (const b of boats) b.g = null; }).catch(() => { proto = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), new THREE.MeshStandardMaterial({ name: "paint", color: 0x888888 })); });
  const boats = [];
  function boatMesh(col, ghost) {
    const g = add(new THREE.Group()); const m = proto.clone(true); g.add(m); const mats = [];
    m.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); mats.push(o.material); const nm = o.material.name;
      if (nm === "paint") { o.material.color.copy(lin(col, 0.75)); o.material.envMapIntensity = 1.1; }
      if (nm === "glow") { o.material.emissive = lin(col); o.material.emissiveIntensity = 2.2; o.material.color.copy(lin(col)); }
      if (ghost) { o.material.transparent = true; o.material.opacity = 0.3; o.material.depthWrite = false; } });
    const eng = add(K.glowSprite(lin(col).getHex(), 2.4, 1.1), g); eng.position.set(-2.7, 0.45, 0);
    const pool = add(K.glowSprite(lin(col).getHex(), 7, 0.25), g); pool.position.set(0, 0.06, 0);
    return { g, eng, pool };
  }
  const MAXW = 40;
  function wakeMesh(col) {
    const pos = new Float32Array(MAXW * 2 * 3), clr = new Float32Array(MAXW * 2 * 3), idx = [];
    for (let i = 0; i < MAXW - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.BufferAttribute(pos, 3)); gm.setAttribute("color", new THREE.BufferAttribute(clr, 3)); gm.setIndex(idx);
    const m = add(new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); m.frustumCulled = false; m.renderOrder = 3;
    return { m, pos, clr, base: lin(col, 0.55).lerp(new THREE.Color(0.6, 0.7, 0.8), 0.5) };
  }
  const sprayG = new THREE.BufferGeometry(), sprayP = new Float32Array(400 * 3); sprayG.setAttribute("position", new THREE.BufferAttribute(sprayP, 3));
  const spray = add(new THREE.Points(sprayG, new THREE.PointsMaterial({ color: 0xbfe6ff, size: 0.35, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }))); spray.frustumCulled = false;
  let ghostB = null;

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.42, 0.85], vignette: 0.55, grain: 0.012 });
  let VWp = 0, VHp = 0;
  function size() { const w = innerWidth, h = innerHeight; if (w !== VWp || h !== VHp) { VWp = w; VHp = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 68 : 58; camera.updateProjectionMatrix(); } }
  addEventListener("resize", size);

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(); let camInit = false, t = 0, ca = 0;
  function render(dt) {
    size(); t += dt; const G = S.G, C = S.K, calm = CALM();
    if (C && built !== C) { build(C); camInit = false; for (const b of boats) { if (b.v) scene.remove(b.v.g); scene.remove(b.w.m); } boats.length = 0; }
    if (G && proto) {
      while (boats.length < G.boats.length) { const bd = G.boats[boats.length]; boats.push({ v: boatMesh(bd.col), w: wakeMesh(bd.col), col: bd.col }); }
      G.boats.forEach((b, k) => { const u = boats[k]; if (!u.v || u.col !== b.col) { if (u.v) scene.remove(u.v.g); u.v = boatMesh(b.col); u.col = b.col; }
        const g = u.v.g; g.visible = true; g.position.set(b.x, b.z * 0.9 + (calm ? 0 : Math.sin(t * 7 + k) * 0.04), b.y); g.rotation.set(0, -b.a, 0);
        g.rotateZ(b.air > 0 ? 0.12 : Math.min(0.08, b.spd / 400)); g.rotateX(-b.steer * Math.min(1, b.spd / 25) * 0.18);
        u.v.eng.material.color.copy(b.boosting ? new THREE.Color(1, 0.85, 0.45).multiplyScalar(2.2) : lin(b.col, 1.1)); u.v.eng.scale.setScalar(b.boosting ? 3.6 : 2.2);
        u.v.pool.visible = b.z < 0.3;
        // the wake: newest points first, a ribbon that widens and fades with age
        const W = b.wake, n = Math.min(W.length, MAXW), w = u.w; let j = 0;
        for (let i = W.length - 1; i >= W.length - n; i--) { const p = W[i], pp = W[Math.max(0, i - 1)], age = G.t - p.t, f = Math.max(0, 1 - age / 2.6);
          let dx = p.x - pp.x, dz = p.y - pp.y; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const half = (0.45 + age * 1.3) * p.w, k2 = p.air ? 0 : f * f;
          w.pos.set([p.x - dz * half, 0.06, p.y + dx * half, p.x + dz * half, 0.06, p.y - dx * half], j * 6);
          w.clr.set([w.base.r * k2, w.base.g * k2, w.base.b * k2, w.base.r * k2, w.base.g * k2, w.base.b * k2], j * 6); j++; }
        for (; j < MAXW; j++) { w.pos.fill(0, j * 6, j * 6 + 6); w.clr.fill(0, j * 6, j * 6 + 6); }
        w.m.geometry.attributes.position.needsUpdate = true; w.m.geometry.attributes.color.needsUpdate = true; });
      const gp = S.ghost; if (gp) { if (!ghostB) ghostB = boatMesh([235, 240, 255], true); ghostB.g.visible = true; ghostB.g.position.set(gp.x, 0, gp.y); ghostB.g.rotation.set(0, -gp.a, 0); } else if (ghostB) ghostB.g.visible = false;
      // spray
      const ps = S.parts; let n = 0; for (const p of ps) { if (n >= 400) break; sprayP.set([p.x, 0.3 + (1 - p.life) * 1.2, p.y], n * 3); n++; } sprayG.setDrawRange(0, n); sprayG.attributes.position.needsUpdate = true;
      // camera: behind and above the boat, or high above with north up
      const f = S.demo ? G.order[0] : G.boats[0], map = S.view === "map";
      ca += S.WG.wrapA(f.va - ca) * (camInit ? 1 - Math.exp(-dt * (calm ? 2 : 3.2)) : 1);
      const back = 11 + f.spd * 0.08, hgt = 4.6 + f.spd * 0.03;
      const want = map ? new THREE.Vector3(f.x, 34, f.y + 20) : new THREE.Vector3(f.x - Math.cos(ca) * back, hgt + f.z * 0.5, f.y - Math.sin(ca) * back);
      const look = map ? new THREE.Vector3(f.x, 0, f.y) : new THREE.Vector3(f.x + Math.cos(ca) * 9, 0.8, f.y + Math.sin(ca) * 9);
      if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true; } else { const k = 1 - Math.exp(-dt * 6); camPos.lerp(want, k); camLook.lerp(look, k); }
      camera.position.copy(camPos); camera.lookAt(camLook);
    }
    if (root) root.traverse((o) => { if (o.userData.blink !== undefined) o.material.opacity = calm ? 0.8 : 0.5 + 0.5 * Math.sin(t * 3 + o.userData.blink); });
    const fl = (calm ? 0.3 : 1) * (S.flash || 0), P = G && G.boats[0];
    post.grade.uniforms.tint.value.set(1 + fl * 0.06, 1 + fl * 0.1, 1 + fl * 0.14); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = calm || !P || !P.boosting ? 0 : 0.35;
    post.render(dt);
  }
  // where a boat sits on screen, for the headless check
  const proj = new THREE.Vector3();
  function screenOf(k) { const u = boats[k]; if (!u || !u.v) return null; u.v.g.updateMatrixWorld(); proj.setFromMatrixPosition(u.v.g.matrixWorld).project(camera); return [(proj.x + 1) / 2 * VWp, (1 - proj.y) / 2 * VHp, proj.z]; }
  size();
  return { ok: true, render, scene, camera, screenOf, get ready() { return !!proto; }, get built() { return built; } };
}
