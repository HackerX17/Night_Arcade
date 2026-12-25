// Volt Rider in 3D: the same ride seen side-on through a real lens. The scaffolding is a steel deck on lattice towers that
// run down into the dark; the city stands behind it in three depths, with cranes at the yard and cooling towers at the
// plant. The bike and rider are a Blender model whose wheels spin with the physics; the finish is a lit chequered arch.
// The camera sits straight out from the track at the distance that shows exactly what the flat look shows, so nothing
// you can see in one look is hidden in the other. Lighting is soft: ACES at 1.0 and gentle bloom, and the deck's neon
// edge is the brightest thing on screen, so the line you ride always reads first.
// The game itself runs unchanged; this file only draws it.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const CALM = () => !!window.ARCADE_CALM;
const DEPTH = 1.2;   // the deck runs this far either side of the line you ride

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 400);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const SKY = [[[5, 9, 26], [58, 21, 80]], [[10, 10, 16], [74, 42, 18]], [[8, 4, 18], [74, 12, 58]]];
  const ACC = [[184, 255, 60], [255, 170, 60], [255, 79, 184]], CYAN = [79, 210, 255], GOLD = [255, 210, 63], RED = [255, 90, 90];

  const hemi = add(new THREE.HemisphereLight(0x8090c0, 0x100810, 0.55));
  const key = add(new THREE.DirectionalLight(0xdfe8ff, 1.1)); key.position.set(-6, 10, 12);
  const rim = add(new THREE.DirectionalLight(0xb8ff3c, 0.35)); rim.position.set(6, 3, -10);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.5 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- the sky: a gradient behind everything, a moon with a soft halo ----------
  const skyMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
    vertexShader: "varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 a, b; varying float vY; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(0.15, 0.85, vY)), 1.0); }" });
  const sky = add(new THREE.Mesh(new THREE.PlaneGeometry(900, 260), skyMat)); sky.position.z = -160;
  const moon = add(new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.94, 0.86).multiplyScalar(1.3), fog: false })));
  const halo = add(K.glowSprite(0xffe6c8, 22, 0.45)); halo.material.fog = false;

  // ---------- the city: three depths of towers with lit windows; cranes or cooling towers by district ----------
  const winTex = (() => { let s = 5; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (R() < 0.3) { g.fillStyle = ["#ffd9a0", "#bfe6ff", "#fff1d0", "#ffd0f0"][Math.floor(R() * 4)]; g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x0c0e16, roughness: 0.8, metalness: 0.3, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.55 });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  // ---------- the scaffolding pieces ----------
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x232a30, roughness: 0.55, metalness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.5, metalness: 0.8 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color() });
  const padMat = new THREE.MeshBasicMaterial({ color: lin(CYAN, 1.6), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  let level = null;
  function disposeLevel() { if (!level) return; scene.remove(level.g); level.g.traverse((o) => { if (o.geometry && o.geometry !== boxGeo && !o.userData.shared) o.geometry.dispose(); if (o.material && o.material.userData.own) o.material.dispose(); }); level = null; }
  function build(T, di) {
    disposeLevel(); const g = new THREE.Group(); scene.add(g); level = { T, di, g, cps: [] };
    const acc = ACC[di];
    edgeMat.color.copy(lin(acc.map((v) => Math.min(255, v + 30)), 1.7));
    skyMat.uniforms.a.value.copy(lin(SKY[di][0], 1)); skyMat.uniforms.b.value.copy(lin(SKY[di][1], 0.9));
    scene.fog = new THREE.Fog(lin(SKY[di][1], 0.55), 40, 150); scene.background = lin(SKY[di][0], 1);
    hemi.color.copy(lin(acc, 0.35).add(new THREE.Color(0.25, 0.28, 0.4))); rim.color.copy(lin(acc, 1));
    // the deck: a top, a front and a back face along each piece, and a lit edge on both sides
    for (const p of T.pieces) {
      const pos = [], idx = []; let n = 0;
      const quad = (a, b, c, d) => { pos.push(...a, ...b, ...c, ...d); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
      for (let i = 0; i + 1 < p.length; i++) {
        const [x0, y0] = p[i], [x1, y1] = p[i + 1];
        quad([x0, y0, DEPTH], [x1, y1, DEPTH], [x1, y1, -DEPTH], [x0, y0, -DEPTH]);                       // top
        quad([x0, y0 - 0.3, DEPTH], [x1, y1 - 0.3, DEPTH], [x1, y1, DEPTH], [x0, y0, DEPTH]);            // front
        quad([x1, y1 - 0.3, -DEPTH], [x0, y0 - 0.3, -DEPTH], [x0, y0, -DEPTH], [x1, y1, -DEPTH]);        // back
        quad([x0, y0 - 0.3, -DEPTH], [x1, y1 - 0.3, -DEPTH], [x1, y1 - 0.3, DEPTH], [x0, y0 - 0.3, DEPTH]);   // under
      }
      const e = p[0], f = p[p.length - 1];
      quad([e[0], e[1] - 0.3, -DEPTH], [e[0], e[1] - 0.3, DEPTH], [e[0], e[1], DEPTH], [e[0], e[1], -DEPTH]);
      quad([f[0], f[1] - 0.3, DEPTH], [f[0], f[1] - 0.3, -DEPTH], [f[0], f[1], -DEPTH], [f[0], f[1], DEPTH]);
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      add(new THREE.Mesh(geo, deckMat), g);
      for (const z of [DEPTH + 0.005, -DEPTH - 0.005]) {   // the neon edge: a thin strip just under the top corner
        const ep = [], ei = []; let m = 0;
        for (let i = 0; i + 1 < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[i + 1]; ep.push(x0, y0 - 0.06, z, x1, y1 - 0.06, z, x1, y1 + 0.005, z, x0, y0 + 0.005, z); ei.push(m, m + 1, m + 2, m, m + 2, m + 3); m += 4; }
        const eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute(ep, 3)); eg.setIndex(ei);
        const em = add(new THREE.Mesh(eg, edgeMat), g); em.material.side = THREE.DoubleSide;
      }
    }
    // lattice towers under the deck: posts every 1.6 m on both sides, braces between them
    const posts = [], braces = [];
    const bottom = T.floor - 30;
    for (const p of T.pieces) {
      const xa = p[0][0], xb = p[p.length - 1][0];
      for (let x = Math.ceil(xa / 1.6) * 1.6; x <= xb; x += 1.6) {
        const y = VRy(p, x) - 0.3; posts.push([x, (y + bottom) / 2, y - bottom]);
        if (x + 1.6 <= xb) { const y2 = VRy(p, x + 1.6) - 0.3; for (let k = 0; k < 6; k++) braces.push([x + 0.8, (y + y2) / 2 - 0.8 - k * 1.6, (k % 2 ? 1 : -1) * Math.atan2(1.6, 1.6)]); }
      }
    }
    const pm = new THREE.InstancedMesh(boxGeo, steelMat, posts.length * 2), bm = new THREE.InstancedMesh(boxGeo, steelMat, braces.length * 2), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    posts.forEach(([x, cy, h], i) => { for (const [j, z] of [[0, DEPTH - 0.08], [1, -DEPTH + 0.08]]) { M.compose(V.set(x, cy, z), Q.identity(), Sc.set(0.12, h, 0.12)); pm.setMatrixAt(i * 2 + j, M); } });
    braces.forEach(([x, y, a], i) => { for (const [j, z] of [[0, DEPTH - 0.08], [1, -DEPTH + 0.08]]) { M.compose(V.set(x, y, z), Q.setFromAxisAngle(V.clone().set(0, 0, 1), a), Sc.set(0.05, 2.26, 0.05)); bm.setMatrixAt(i * 2 + j, M); } });
    add(pm, g); add(bm, g);
    // volt pads: chevrons on the deck
    const chev = new THREE.Shape(); chev.moveTo(0, -0.5); chev.lineTo(0.35, 0); chev.lineTo(0, 0.5); chev.lineTo(0.14, 0); chev.closePath();
    const cg = new THREE.ShapeGeometry(chev); cg.rotateX(-Math.PI / 2); cg.scale(0.7, 1, 1.6);
    const pads = []; for (const pd of T.pads) for (let x = pd[0] + 0.2; x < pd[1] - 0.2; x += 0.5) pads.push(x);
    if (pads.length) { const im = new THREE.InstancedMesh(cg, padMat, pads.length); pads.forEach((x, i) => { M.compose(V.set(x, VRsurf(T, x) + 0.02, 0), Q.identity(), Sc.set(1, 1, 1)); im.setMatrixAt(i, M); }); add(im, g); }
    // checkpoints: a post at the front edge with a flag that lights when you pass
    T.cps.forEach((c, i) => { if (i === 0) return; const y = VRsurf(T, c[0]);
      const post = add(new THREE.Mesh(boxGeo, steelMat), g); post.scale.set(0.07, 2.3, 0.07); post.position.set(c[0], y + 1.15, DEPTH + 0.15);
      const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.37, 0.4), side: THREE.DoubleSide }); fm.userData.own = true;
      const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.lineTo(0.9, -0.25); fl.lineTo(0, -0.5); fl.closePath();
      const flag = add(new THREE.Mesh(new THREE.ShapeGeometry(fl), fm), g); flag.position.set(c[0], y + 2.3, DEPTH + 0.15);
      const glow = add(K.glowSprite(lin(GOLD, 1), 1.6, 0.8), g); glow.position.set(c[0] + 0.3, y + 2.05, DEPTH + 0.2); glow.visible = false;
      level.cps.push({ i, fm, glow }); });
    // the finish arch
    const fy = VRsurf(T, T.finish);
    if (gateProto) { const a = gateProto.clone(true); a.traverse((o) => { o.userData.shared = true; }); a.position.set(T.finish, fy, 0); add(a, g); }
    else { const bar = add(new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: lin(ACC[0], 1.6) })), g); bar.scale.set(0.2, 0.2, 2.8); bar.position.set(T.finish, fy + 3.6, 0); }
    // the city behind, made once per track from the district's seed
    let s = 17 + di * 31; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const x0 = -60, x1 = T.len + 80, floorY = T.floor - 12, towers = [];
    for (const [z, h0, h1, w0, w1, gap] of [[-34, 6, 26, 4, 9, 2], [-62, 14, 44, 6, 12, 3], [-100, 20, 60, 9, 18, 4]]) for (let x = x0; x < x1;) { const w = w0 + R() * (w1 - w0), h = h0 + R() * (h1 - h0); towers.push([x + w / 2, floorY + h / 2 + 8, z, w, h + 16, w * 0.8]); x += w + R() * gap; }
    const tm = new THREE.InstancedMesh(boxGeo, towerMat, towers.length);
    const tint = new THREE.Color();
    towers.forEach(([x, y, z, w, h, d], i) => { M.compose(V.set(x, y, z), Q.identity(), Sc.set(w, h, d)); tm.setMatrixAt(i, M); tm.setColorAt(i, tint.setScalar(0.5 + R() * 0.5)); });
    add(tm, g);
    if (di === 1) for (let x = x0; x < x1; x += 22 + R() * 14) {   // cranes: a mast, a jib, a red lamp
      const h = 18 + R() * 12, z = -24 - R() * 6, y0 = floorY + 8;
      const mast = add(new THREE.Mesh(boxGeo, steelMat), g); mast.scale.set(0.6, h, 0.6); mast.position.set(x, y0 + h / 2, z);
      const jib = add(new THREE.Mesh(boxGeo, steelMat), g); jib.scale.set(14, 0.5, 0.5); jib.position.set(x + 4, y0 + h, z);
      const lamp = add(K.glowSprite(lin(RED, 1), 1.4, 1.2), g); lamp.position.set(x, y0 + h + 0.6, z);
    }
    if (di === 2) for (let x = x0; x < x1; x += 30 + R() * 16) {   // cooling towers: a curved shell with a faint glow at the lip
      const h = 16 + R() * 8, pts = []; for (let k = 0; k <= 10; k++) { const v = k / 10; pts.push(new THREE.Vector2(4.2 - 2.4 * Math.sin(v * Math.PI * 0.8) + v * 0.8, v * h)); }
      const tw = add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ color: 0x1c1020, roughness: 0.9 })), g); tw.material.userData.own = true; tw.position.set(x, floorY + 8, -30 - R() * 8);
      const lip = add(K.glowSprite(lin(ACC[2], 1), 6, 0.35), g); lip.position.set(x, floorY + 8 + h, tw.position.z);
    }
  }
  const VRy = (p, x) => { for (let i = 0; i + 1 < p.length; i++) { const a = p[i], c = p[i + 1]; if (x >= a[0] && x <= c[0] && c[0] > a[0]) return a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]); } return x < p[0][0] ? p[0][1] : p[p.length - 1][1]; };
  const VRsurf = (T, x) => S.surfaceY(T, x);

  // ---------- the bike ----------
  const bike = add(new THREE.Group()), ghostG = add(new THREE.Group());
  let parts = null, gparts = null, gateProto = null;
  const ghostMat = new THREE.MeshBasicMaterial({ color: lin(CYAN, 0.9), transparent: true, opacity: 0.28, depthWrite: false });
  function rig(root, into) { const r = { body: null, wr: null, wf: null }; root.traverse((o) => { if (o.name === "body") r.body = o; else if (o.name === "wheelR") r.wr = o; else if (o.name === "wheelF") r.wf = o; }); into.add(root); return r; }
  function fallbackBike(into) {   // until the model arrives: boxes and rings in the same places
    const r = { body: new THREE.Group(), wr: new THREE.Group(), wf: new THREE.Group() };
    const m = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.6, roughness: 0.4 }); m.userData.own = true;
    const box = new THREE.Mesh(boxGeo, m); box.scale.set(0.9, 0.3, 0.25); box.position.set(0, 0.12, 0); r.body.add(box);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), m); head.position.set(-0.12, 0.86, 0); r.body.add(head);
    for (const [w, x] of [[r.wr, -0.62], [r.wf, 0.62]]) { w.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 20), m)); w.position.set(x, -0.26, 0); }
    into.add(r.body, r.wr, r.wf); return r;
  }
  parts = fallbackBike(bike);
  const ready = Promise.all([
    K.model(new URL("../models/voltbike.glb", import.meta.url).href).then((root) => {
      bike.clear(); parts = rig(root, bike);
      const gr = root.clone(true); gr.traverse((o) => { if (o.isMesh) o.material = ghostMat; }); gparts = rig(gr, ghostG);
    }).catch((e) => console.warn("Volt Rider's bike model didn't load:", e)),
    K.model(new URL("../models/gate.glb", import.meta.url).href).then((r) => { gateProto = r; if (level) level.T = null; }).catch((e) => console.warn("Volt Rider's finish arch didn't load:", e)),
  ]);
  const bikeLight = add(new THREE.PointLight(lin(ACC[0], 1), 2.2, 5, 2));

  // ---------- sparks ----------
  const MAXP = 240, spPos = new Float32Array(MAXP * 3), spCol = new Float32Array(MAXP * 3);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3)); spGeo.setAttribute("color", new THREE.BufferAttribute(spCol, 3));
  const spPts = add(new THREE.Points(spGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.4, 0.86], vignette: 0.7, grain: 0.02 });
  let w = 0, h = 0;
  function size() { const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function placeCamera() {   // straight out from the track, at the distance that frames what the flat look frames
    const s = S.cam.s, viewH = h / s, dist = viewH / 2 / Math.tan(camera.fov * Math.PI / 360);
    const cy = S.cam.y + (0.56 - 0.5) * viewH;
    let sx = 0, sy = 0; if (S.shake > 0 && !CALM()) { sx = (Math.random() - 0.5) * S.shake * 0.5; sy = (Math.random() - 0.5) * S.shake * 0.5; }
    camera.position.set(S.cam.x + sx, cy + sy, dist); camera.lookAt(S.cam.x + sx, cy + sy, 0);
    sky.position.set(S.cam.x * 0.95, cy * 0.9 + 20, -160);
    moon.position.set(S.cam.x * 0.92 + 70, cy + 40, -150); halo.position.copy(moon.position);
  }
  function pose(r, g, x, y, a, sr, sf) { g.position.set(x, y, 0); g.rotation.set(0, 0, a); if (r.wr) r.wr.rotation.z = -sr; if (r.wf) r.wf.rotation.z = -sf; }

  function render(dt) {
    size(); const T = S.T, st = S.S; if (!T || !st) return;
    const di = S.TRK[S.cur].di;
    if (!level || level.T !== T) build(T, di);
    placeCamera();
    const t = S.t, b = st.b, crashed = st.crash > 0;
    pose(parts, bike, b.x, b.y, b.a, b.sr, b.sf);
    bike.visible = !crashed || CALM() || Math.sin(t * 30) > -0.3;   // no blinking when motion is calmed
    bikeLight.position.set(b.x, b.y + 0.4, 0.8); bikeLight.color.copy(lin(crashed ? RED : ACC[di], 1));
    const gp = S.mode === "ride" && S.ghost && st.started ? S.ghostAt(st.t) : null;
    ghostG.visible = !!(gp && gparts); if (gp && gparts) pose(gparts, ghostG, gp[0], gp[1], gp[2], gp[0] / 0.36, gp[0] / 0.36);
    for (const c of level.cps) { const lit = b.ci >= c.i; c.fm.color.copy(lit ? lin(GOLD, 1.4) : new THREE.Color(0.35, 0.37, 0.4)); c.glow.visible = lit; }
    padMat.opacity = 0.6 + 0.35 * Math.sin(t * 8);
    const sp = S.sparks, n = Math.min(MAXP, sp.length);
    for (let i = 0; i < n; i++) { const p = sp[i], k = Math.max(0, Math.min(1, p.life * 1.6)); spPos[i * 3] = p.x; spPos[i * 3 + 1] = p.y; spPos[i * 3 + 2] = 0.6; const c = lin(p.c, 1.5 * k); spCol[i * 3] = c.r; spCol[i * 3 + 1] = c.g; spCol[i * 3 + 2] = c.b; }
    spGeo.setDrawRange(0, n); spGeo.attributes.position.needsUpdate = true; spGeo.attributes.color.needsUpdate = true;
    post.grade.uniforms.tint.value.set(1 + S.flash * 0.15, 1 + S.flash * 0.15, 1 + S.flash * 0.1); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene };
}
