// Neon Swish in 3D: the same rooftop, hoop and ball, built in three.js. A glossy wet roof deck mirrors the hoop and the
// city; the court paint follows the hoop to every new spot; string lights sag across the far end; towers with lit windows
// stand beyond the glowing ledge. The glass backboard has a neon frame, the rim glows and flares when the ball hits it, the
// net swings after a basket, and the ball spins with its seams. The camera is the game's own camera, so the ball, the
// guide and the pop-up words sit in the same places as in the Original look.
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
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;   // soft highlights, so the neon never washes the hoop out
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0220);
  scene.environment = K.cityEnv(renderer, { sky: [0.03, 0.01, 0.08], horizon: [0.55, 0.14, 0.42], intensity: 0.9, seed: 7 });
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const soft = K.softTexture();
  const V = new THREE.Vector3();
  let sd = 41; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const W3 = (x, y, z) => V.set(x, y, -z);   // the game's +z (toward the hoop) is three's -z
  const glowMat = (size) => new THREE.PointsMaterial({ size, map: soft, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const pointsOf = (n, size) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = add(new THREE.Points(g, glowMat(size))); p.frustumCulled = false; return p; };
  const ORANGE = [255, 122, 26], CY = [0, 229, 255], MAG = [255, 43, 214], GOLD = [255, 210, 63], RED = [255, 46, 77], VIO = [180, 107, 255];

  // ---------- the sky, the moon, the stars ----------
  add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.012, 0.004, 0.05), mid = vec3(0.07, 0.012, 0.2), hor = vec3(0.42, 0.06, 0.3); vec3 c = h > 0.1 ? mix(mid, top, smoothstep(0.1, 0.7, h)) : mix(hor, mid, smoothstep(-0.03, 0.1, h)); gl_FragColor = vec4(c, 1.0); }" }))).renderOrder = -10;
  { const n = 500, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = R() * TAU, y = 0.12 + R() * 0.85, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 280, y * 280, Math.sin(a) * r * 280], i * 3); }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }))); }
  { const m = add(K.glowSprite(0xffd9ee, 60, 1.4)); m.position.set(90, 120, -230); const d = add(new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.93, 0.97).multiplyScalar(1.6) }))); d.position.set(90, 120, -232); d.lookAt(0, 2, 0); }

  // ---------- the city beyond the roof: towers with lit windows ----------
  { const cvw = document.createElement("canvas"); cvw.width = 64; cvw.height = 256; const g = cvw.getContext("2d"); g.fillStyle = "#120628"; g.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 16; x++) if (R() < 0.3) { g.fillStyle = ["#ffd9a0", "#bfe6ff", "#ffb4e8", "#fff1d0"][(R() * 4) | 0]; g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const wt = new THREE.CanvasTexture(cvw); wt.colorSpace = THREE.SRGBColorSpace; wt.magFilter = THREE.NearestFilter; wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    const n = 70, geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshBasicMaterial({ map: wt, color: new THREE.Color(1.05, 1.05, 1.05) });
    const im = add(new THREE.InstancedMesh(geo, mat, n)), M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3(), P = new THREE.Vector3();
    const tops = [];
    for (let i = 0; i < n; i++) { const z = 26 + R() * 70, x = (R() * 2 - 1) * (16 + z * 0.9), w = 3 + R() * 8, h = 10 + Math.pow(R(), 1.6) * 50; P.set(x, h / 2 - 30, -z); Sc.set(w, h + 30, w); M.compose(P, Qn, Sc); im.setMatrixAt(i, M); tops.push([x, h - 30, -z, w]); }
    // neon crowns on a few towers
    const crown = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    tops.forEach(([x, y, z, w], i) => { P.set(x, y + 0.2, z); Sc.set(w * 1.02, 1, w * 1.02); M.compose(P, Qn, Sc); crown.setMatrixAt(i, M); crown.setColorAt(i, lin([CY, MAG, ORANGE, VIO, GOLD][i % 5], 1.6)); });
    add(crown); }
  scene.fog = new THREE.Fog(0x2a0838, 40, 160);

  // ---------- the roof: a wet deck that mirrors the hoop, a glowing ledge, railings ----------
  const mir = q === "high" ? K.mirror(renderer, { w: 30, d: 26, x: 0, y: 0, z: -7, scale: 0.4 }) : null; if (mir) add(mir.mesh);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1a0d30, roughness: 0.5, metalness: 0.1, envMapIntensity: 0.6 });
  if (mir) K.wetStandard(deckMat, mir, { wet: 0.55, puddles: 0.45, ripple: 0.4, groundY: 0 });
  const deck = add(new THREE.Mesh(new THREE.PlaneGeometry(30, 26).rotateX(-Math.PI / 2), deckMat)); deck.position.set(0, 0, -7);
  { const ledge = add(new THREE.Mesh(new THREE.BoxGeometry(30, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x241040, roughness: 0.6 }))); ledge.position.set(0, 0.25, -16.2);
    const strip = add(new THREE.Mesh(new THREE.BoxGeometry(30, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: lin(MAG, 4) }))); strip.position.set(0, 0.52, -16.0);
    const rail = new THREE.MeshStandardMaterial({ color: 0x3a2060, roughness: 0.4, metalness: 0.6 });
    for (let x = -14; x <= 14; x += 2) { const p = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), rail)); p.position.set(x, 1, -16.1); }
    const top = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 30, 6).rotateZ(Math.PI / 2), rail)); top.position.set(0, 1.5, -16.1); }
  // string lights
  const LZ = 13.5, bulbs = [];
  { const wire = []; for (let k = 0; k < 2; k++) { const zz = LZ + k * 1.5;
      for (let i = 0; i <= 40; i++) { const x = -10 + i * 0.5, y = 4.3 + k * 0.4 - 0.5 * Math.sin((i % 10) / 10 * Math.PI); if (i) wire.push(...W3(x - 0.5, 4.3 + k * 0.4 - 0.5 * Math.sin(((i - 1) % 10) / 10 * Math.PI), zz).toArray(), ...W3(x, y, zz).toArray()); bulbs.push([x, y - 0.06, zz, [GOLD, MAG, CY, ORANGE][i % 4]]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3)); add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6a4a60 })));
    const pg = new THREE.BufferGeometry(), pp = new Float32Array(bulbs.length * 3), pc = new Float32Array(bulbs.length * 3);
    bulbs.forEach(([x, y, z, c], i) => { pp.set(W3(x, y, z).toArray(), i * 3); pc.set(lin(c, 1.6).toArray(), i * 3); });
    pg.setAttribute("position", new THREE.BufferAttribute(pp, 3)); pg.setAttribute("color", new THREE.BufferAttribute(pc, 3)); add(new THREE.Points(pg, glowMat(0.55)));
    const pm = new THREE.MeshStandardMaterial({ color: 0x3a2060, roughness: 0.5, metalness: 0.5 }); for (const x of [-10, -5, 0, 5, 10]) { const p = add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.6, 8), pm)); p.position.set(x, 2.3, -LZ); } }
  // a big neon sign on the far tower
  { const s = add(K.neonSign("SWISH", { color: "#ff7a1a", w: 9, glow: 2.4 })); s.position.set(-11, 12, -40); s.rotation.y = 0.25;
    const s2 = add(K.neonSign("ROOFTOP", { color: "#00e5ff", w: 7, glow: 2.2 })); s2.position.set(14, 9, -46); s2.rotation.y = -0.3; }
  add(new THREE.HemisphereLight(0x8a5ad0, 0x1a0820, 0.55));
  const key = add(new THREE.PointLight(0xffd0b0, 12, 14, 1.6)); key.position.set(1.5, 4.5, 1);
  const hoopLight = add(new THREE.PointLight(0xff7a1a, 5, 8, 1.8));

  // ---------- the court paint: a texture of the key, the arcs and the baseline that rides under the hoop ----------
  const courtCv = document.createElement("canvas"); courtCv.width = courtCv.height = 1024;
  { const g = courtCv.getContext("2d"), s = 1024 / 18, X = (x) => 512 + x * s, Z = (z) => 512 - z * s;   // 18 m square around the hoop's floor point
    g.clearRect(0, 0, 1024, 1024); g.lineCap = "round"; g.strokeStyle = "#ffffff"; g.lineWidth = 7;
    g.beginPath(); g.moveTo(X(-8), Z(1.2)); g.lineTo(X(8), Z(1.2)); g.stroke();
    g.strokeRect(X(-2.45), Z(1.2), 4.9 * s, 5.8 * s);
    g.beginPath(); g.arc(X(0), Z(1.2 - 5.8), 1.8 * s, 0, Math.PI); g.stroke();
    g.globalAlpha = 0.18; g.fillStyle = "#ffffff"; g.fillRect(X(-2.45), Z(1.2), 4.9 * s, 5.8 * s); g.globalAlpha = 1; }
  const arcCv = document.createElement("canvas"); arcCv.width = arcCv.height = 1024;
  { const g = arcCv.getContext("2d"), s = 1024 / 18; g.lineWidth = 7; g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(512, 512, S.THREE * s, Math.PI / 2 - 1.35, Math.PI / 2 + 1.35); g.stroke(); }
  const mkPaint = (c, col) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = add(new THREE.Mesh(new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }))); m.renderOrder = 2; return m; };
  const paint = mkPaint(courtCv, lin(ORANGE, 1.4)), arc = mkPaint(arcCv, lin(CY, 1.4));
  const rimLine = add(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.045).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })));
  { const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.4).rotateX(-Math.PI / 2), rimLine.material); rimLine.add(tick); }
  rimLine.renderOrder = 3;
  const spotRing = add(new THREE.Mesh(new THREE.RingGeometry(0.3, 0.34, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }))); spotRing.position.set(0, 0.012, 0);

  // ---------- the hoop: pole and arm, a glass board with a neon frame, a glowing rim, a net ----------
  const hoopG = add(new THREE.Group());
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c1a4a, roughness: 0.35, metalness: 0.8 });
  const BZ = S.BOARD_OFF, y0 = S.BOARD_Y0 - S.RIM_Y;   // positions relative to the rim's middle
  const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1, 12), metal), hoopG);
  const arm = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.95), metal), hoopG); arm.position.set(0, y0 + 0.5, -(BZ + 0.5));
  const glass = add(new THREE.Mesh(new THREE.BoxGeometry(S.BOARD_W, S.BOARD_H, 0.035), new THREE.MeshPhysicalMaterial({ color: 0x0b1628, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.6, envMapIntensity: 0.35, depthWrite: false })), hoopG);
  glass.position.set(0, y0 + S.BOARD_H / 2, -BZ);
  const frameMat = new THREE.MeshBasicMaterial({ color: lin(CY, 1.5) }), boxMat = new THREE.MeshBasicMaterial({ color: lin([255, 255, 255], 1.1) });
  const bar = (w, h, x, y, m) => { const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), m), hoopG); b.position.set(x, y, -BZ + 0.025); return b; };
  bar(S.BOARD_W, 0.04, 0, y0, frameMat); bar(S.BOARD_W, 0.04, 0, y0 + S.BOARD_H, frameMat); bar(0.04, S.BOARD_H, -S.BOARD_W / 2, y0 + S.BOARD_H / 2, frameMat); bar(0.04, S.BOARD_H, S.BOARD_W / 2, y0 + S.BOARD_H / 2, frameMat);
  bar(0.6, 0.03, 0, 0.47, boxMat); bar(0.03, 0.45, -0.3, 0.245, boxMat); bar(0.03, 0.45, 0.3, 0.245, boxMat); bar(0.6, 0.03, 0, 0.02, boxMat);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: lin(ORANGE, 1.1), roughness: 0.3, metalness: 0.6 });
  add(new THREE.Mesh(new THREE.TorusGeometry(S.RR, S.TUBE, 12, 56).rotateX(Math.PI / 2), rimMat), hoopG);
  const brace = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, BZ - S.RR), rimMat), hoopG); brace.position.set(0, -0.02, -(S.RR + (BZ - S.RR) / 2));
  const NS = 12, netGeo = new THREE.BufferGeometry(); netGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((NS * 2 + NS * 2) * 2 * 3), 3));
  const net = add(new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.45), transparent: true, opacity: 0.85 })), hoopG); net.frustumCulled = false;
  const shadowH = add(K.blob(1.4, 0.8, 0.5));

  // ---------- the ball: a canvas of the ball's colour and seams, wrapped round a sphere ----------
  const ballCv = document.createElement("canvas"); ballCv.width = 512; ballCv.height = 256; const ballTex = new THREE.CanvasTexture(ballCv); ballTex.colorSpace = THREE.SRGBColorSpace; ballTex.anisotropy = 4;
  let skinKey = "";
  function paintBall(c, d) {
    const g = ballCv.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, `rgb(${c.join()})`); gr.addColorStop(1, `rgb(${d.map((v, i) => (v + c[i]) / 2 | 0).join()})`);
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${(R() * 0.12).toFixed(3)})`; g.fillRect(R() * 512, R() * 256, 2, 2); }
    g.strokeStyle = "rgba(18,4,8,.85)"; g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
    for (const x of [128, 384]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (const x0 of [0, 256]) { g.beginPath(); for (let y = 0; y <= 256; y += 4) { const x = x0 + 128 + Math.cos(y / 256 * Math.PI * 2) * 60; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    ballTex.needsUpdate = true;
  }
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.62, metalness: 0, emissive: new THREE.Color(0, 0, 0), emissiveMap: ballTex, envMapIntensity: 0.7 });
  const ballM = add(new THREE.Mesh(new THREE.SphereGeometry(S.BR, 36, 24), ballMat));
  const ballGlow = add(K.liftGlow(K.glowSprite(0xff7a1a, 0.9, 1.2)));   // lifted, so the deck can't cut it off while the ball rolls ballGlow.renderOrder = 3;
  const ballShadow = add(K.blob(0.4, 0.4, 0.75));
  // a thin line from the ball down to its shadow while it flies, so you can read how deep it is
  const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
  const dropLine = add(new THREE.LineSegments(dropGeo, new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, dashSize: 0.08, gapSize: 0.08, depthWrite: false }))); dropLine.frustumCulled = false;

  // ---------- trail, sparks, the aim guide ----------
  const TRN = 22, trail = pointsOf(TRN, 0.16), sparks = pointsOf(200, 0.2), guide = pointsOf(16, 0.09);
  const setP = (pts, i, x, y, z, c, k) => { pts.geometry.attributes.position.array.set(W3(x, y, z).toArray(), i * 3); const a = pts.geometry.attributes.color.array; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; };
  const done = (pts, n) => { pts.geometry.setDrawRange(0, n); pts.geometry.attributes.position.needsUpdate = true; pts.geometry.attributes.color.needsUpdate = true; };

  // ---------- post: bloom and the grade ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.4, 0.35, 0.95], vignette: 0.85, grain: 0.02 });
  let w = 0, h = 0;
  function size() {
    const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); if (mir) mir.resize();
  }
  function placeCamera() {
    camera.aspect = w / h; camera.fov = 2 * Math.atan(h / 2 / S.cam.f) * 180 / Math.PI;
    const sh = S.shake * S.shake * 0.05 * (CALM() ? 0.15 : 1);
    camera.position.set(sh ? (Math.random() - 0.5) * sh : 0, S.CAMY + (sh ? (Math.random() - 0.5) * sh : 0), -S.CAMZ); camera.rotation.set(S.cam.pitch, 0, 0);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  const C = new THREE.Color();
  function render(dt) {
    size(); placeCamera();
    const t = S.t, hp = S.hoop, b = S.ball || { x: S.BALL0.x, y: S.BALL0.y, z: S.BALL0.z, rot: 0, gold: false }, fire = S.fire;
    // hoop
    hoopG.position.copy(W3(hp.x, hp.y, hp.z));
    pole.scale.y = hp.y + y0 + 0.55; pole.position.set(0, -hp.y + pole.scale.y / 2, -(BZ + 1));
    frameMat.color.copy(lin(fire ? RED : CY, 1.5 + S.boardGlow * 2.5)); rimMat.emissive.copy(lin(fire ? RED : ORANGE, 1.1 + S.rimGlow * 2.5));
    hoopLight.position.copy(W3(hp.x, hp.y + 0.3, hp.z - 0.4)); hoopLight.color.copy(lin(fire ? RED : ORANGE, 1)); hoopLight.intensity = 5 + S.rimGlow * 6;
    shadowH.position.set(hp.x, 0.02, -(hp.z + BZ + 0.3));
    { const a = netGeo.attributes.position.array, sw = S.net.k * Math.sin(t * 22) * 0.05, drop = 0.45 + S.net.k * 0.06; let o = 0;
      const top = (i) => [Math.cos(i / NS * TAU) * S.RR, 0, -Math.sin(i / NS * TAU) * S.RR], bot = (i) => [Math.cos(i / NS * TAU) * 0.14 + sw, -drop, -Math.sin(i / NS * TAU) * 0.14], mid = (i) => { const p = top(i), r = bot(i); return [(p[0] + r[0]) / 2, -drop / 2, (p[2] + r[2]) / 2]; };
      for (let i = 0; i < NS; i++) { a.set(top(i), o); a.set(bot((i + 1) % NS), o + 3); o += 6; a.set(top((i + 1) % NS), o); a.set(bot(i), o + 3); o += 6; }
      for (let i = 0; i < NS; i++) { a.set(mid(i), o); a.set(mid((i + 1) % NS), o + 3); o += 6; a.set(bot(i), o); a.set(bot((i + 1) % NS), o + 3); o += 6; }
      netGeo.attributes.position.needsUpdate = true; }
    // court paint under the hoop
    const fx = hp.x, fz = hp.z; paint.position.set(fx, 0.01, -fz); arc.position.set(fx, 0.011, -fz);
    paint.material.color.copy(lin(fire ? RED : ORANGE, 0.75)); arc.material.color.copy(lin(CY, 0.75));
    // the rim line on the floor under the rim, bright as the ball passes it; the shooter's ring turns blue when the shot is worth three
    rimLine.position.set(fx, 0.014, -fz); rimLine.material.color.copy(lin([255, 255, 255], 0.55 + S.passGlow * 1.4));
    const three = Math.hypot(hp.x, hp.z) >= S.THREE; spotRing.material.color.copy(three ? lin(CY, 1.4) : new THREE.Color(1, 1, 1)); spotRing.material.opacity = three ? 0.9 : 0.35;
    // ball
    const B = S.ballOf(), c = b.gold ? GOLD : B.c, d = b.gold ? [130, 70, 0] : B.d, k = b.gold ? "gold" : B.id;
    if (k !== skinKey) { skinKey = k; paintBall(c, d); ballGlow.material.color.copy(lin(c, 1.1)); }
    const appear = !S.ball ? 0 : S.state === "ready" ? clamp(S.readyT / 0.35, 0, 1) : 1;
    ballM.position.copy(W3(b.x, b.y, b.z)); ballM.rotation.set(-b.rot, 0.4, 0); ballM.scale.setScalar(Math.max(0.01, appear));
    ballMat.emissive.copy(lin(fire ? RED : c, fire ? 0.35 : 0.12));
    ballGlow.position.copy(ballM.position); ballGlow.scale.setScalar(0.9 * appear); ballGlow.material.color.copy(lin(fire ? RED : c, fire ? 1.6 : 0.9));
    { const on = !!(S.ball && S.ball.live && b.y > 0.4); dropLine.visible = on;
      if (on) { const a = dropGeo.attributes.position.array; a.set([b.x, b.y - S.BR, -b.z, b.x, 0.02, -b.z]); dropGeo.attributes.position.needsUpdate = true; dropLine.computeLineDistances(); } }
    ballShadow.position.set(b.x, 0.015, -b.z); const hk = clamp(1 - b.y / 5, 0.15, 1); ballShadow.scale.setScalar(0.7 + (1 - hk) * 1.2); ballShadow.material.opacity = 0.8 * hk;
    // trail, sparks, guide
    const tr = S.trail, nT = Math.min(TRN, tr.length / 3); C.copy(lin(fire ? RED : c, 1));
    for (let i = 0; i < nT; i++) { const j = tr.length / 3 - nT + i; setP(trail, i, tr[j * 3], tr[j * 3 + 1], tr[j * 3 + 2], C, 0.25 + 0.75 * i / Math.max(1, nT)); } done(trail, nT);
    const sp = S.sparks; let n = 0; for (const s of sp) { if (n >= 200) break; C.copy(lin(s.c, 1)); setP(sparks, n++, s.x, s.y, s.z, C, clamp(s.life / s.max * 1.6, 0, 1) * 1.6); } done(sparks, n);
    const gp = S.guidePts(); n = 0; if (gp) { C.copy(lin(c, 1)); gp.forEach(([x, y, z], i) => setP(guide, n++, x, y, z, C, 1.4 * (1 - i / gp.length) + 0.3)); } done(guide, n);
    post.grade.uniforms.flash.value = S.flash * 0.35 * (CALM() ? 0.15 : 1);
    if (mir) mir.beginFrame();
    if (deckMat.userData.timeU) deckMat.userData.timeU.value = t;
    post.render(dt);
  }
  const P2 = new THREE.Vector3();
  function toScreen(x, y, z) { P2.copy(W3(x, y, z)).project(camera); return { x: (P2.x + 1) / 2 * w, y: (1 - P2.y) / 2 * h }; }
  size(); placeCamera();
  return { ok: true, render, toScreen };
}
