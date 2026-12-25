// Nova Jar in 3D: a glass jar with neon edges floating in a nebula, and every body modelled: a gold spark with a flare,
// an icy comet trailing its tail, a cratered moon, a ringed planet, a banded giant, a sun with a turning corona and a
// swirling nova. The bodies live on the jar's middle plane, and the camera is fitted so that plane lands exactly where the
// Original draws it (the aim line and the words on the 2D layer stay on their bodies).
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
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;   // the neon pass below keeps the colours saturated
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
  const { JW, JH, RC, OVER, DROP_Y, LV, NOVA } = S, DZ = 2.75;   // the jar's half depth: room for a nova
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const raw = (c, k = 1) => new THREE.Color(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k);
  const fogOff = (m) => { m.fog = false; return m; };

  // ---------- light: a soft fill, a key from the top left, and the jar's own colour glowing up from its floor ----------
  scene.add(new THREE.HemisphereLight(0xb8a8ff, 0x1a0830, 0.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(-6, 9, 12); scene.add(key);
  const floorLight = new THREE.PointLight(0x00e5ff, 14, 12, 1.6); floorLight.position.set(JW / 2, -JH + 1, 1.5); scene.add(floorLight);

  // ---------- space: a nebula behind everything and stars at different depths that drift ----------
  const skyU = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uT: { value: 0 } };
  const neb = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthWrite: false, uniforms: skyU, vertexShader: QUAD_VS,
    fragmentShader: `uniform vec3 uA, uB, uC; uniform float uT; varying vec2 vUv;
      ${K.NOISE_GLSL}
      void main(){ vec2 p = vUv * vec2(3.0, 3.0); float n = naFbm(p + vec2(uT * 0.01, 0.0)), m = naFbm(p * 1.7 - vec2(0.0, uT * 0.008) + 4.0);
        vec3 c = mix(uA * 0.55, uA, vUv.y); c += uB * smoothstep(0.45, 0.85, n) * 0.55 + uC * smoothstep(0.55, 0.95, m) * 0.35;
        c *= 0.75 + 0.25 * vUv.y;
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(2.2)), 1.0); }` }));
  neb.renderOrder = -10; scene.add(neb);
  const NST = 900, sPos = new Float32Array(NST * 3), sCol = new Float32Array(NST * 3);
  for (let i = 0; i < NST; i++) { sPos[i * 3] = (Math.random() - 0.5) * 220; sPos[i * 3 + 1] = (Math.random() - 0.5) * 140; sPos[i * 3 + 2] = -20 - Math.random() * 60; const k = 0.4 + Math.random() * 1.1, w = Math.random(); sCol[i * 3] = k * (0.8 + w * 0.2); sCol[i * 3 + 1] = k * 0.85; sCol[i * 3 + 2] = k; }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 3));
  const stars = new THREE.Points(sGeo, fogOff(new THREE.PointsMaterial({ size: 0.45, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  stars.renderOrder = -9; scene.add(stars);

  // ---------- the jar: glass walls, front and back panes, neon edges, the rim, a glow on the floor ----------
  const path = new THREE.CurvePath(), top = 0.25;   // the inside outline, down the left wall, round the floor, up the right
  path.add(new THREE.LineCurve3(new THREE.Vector3(0, top, 0), new THREE.Vector3(0, -(JH - RC), 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -(JH - RC), 0), new THREE.Vector3(0, -JH, 0), new THREE.Vector3(RC, -JH, 0)));
  path.add(new THREE.LineCurve3(new THREE.Vector3(RC, -JH, 0), new THREE.Vector3(JW - RC, -JH, 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(JW - RC, -JH, 0), new THREE.Vector3(JW, -JH, 0), new THREE.Vector3(JW, -(JH - RC), 0)));
  path.add(new THREE.LineCurve3(new THREE.Vector3(JW, -(JH - RC), 0), new THREE.Vector3(JW, top, 0)));
  const pts = path.getSpacedPoints(120);
  const glassU = { uCol: { value: new THREE.Color(0x00e5ff) }, uFront: { value: 0 } };
  const glassMat = (front) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uCol: glassU.uCol, uFront: { value: front } },
    vertexShader: "varying vec3 vN, vV; varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec3 uCol; uniform float uFront; varying vec3 vN, vV; varying vec2 vP;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); vec3 c = mix(vec3(0.7, 0.85, 1.0), uCol, 0.55) * (0.004 + f * 0.14);
        if (uFront > 0.5) { float st = fract((vP.x * 0.8 + vP.y * 0.45) * 0.07); c += vec3(0.012) * smoothstep(0.0, 0.12, st) * (1.0 - smoothstep(0.12, 0.3, st)); }   // a faint diagonal sheen on the front pane
        gl_FragColor = vec4(c, 1.0); }` });
  { // the walls and floor: a strip along the outline, front to back
    const pos = [], nor = [], idx = [];
    for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      for (const z of [-DZ, DZ]) { pos.push(p.x, p.y, z); nor.push(ty / l, -tx / l, 0); } }
    for (let i = 0; i < pts.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, glassMat(0)); m.renderOrder = 5; scene.add(m);
  }
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
  const paneGeo = new THREE.ShapeGeometry(shape);
  for (const z of [-DZ, DZ]) { const m = new THREE.Mesh(paneGeo, glassMat(z > 0 ? 1 : 0)); m.position.z = z; m.renderOrder = z > 0 ? 6 : -1; scene.add(m); }
  const neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), neonBack = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tubeGeo = new THREE.TubeGeometry(path, 160, 0.06, 8, false);
  const front = new THREE.Mesh(tubeGeo, neonMat); front.position.z = DZ; scene.add(front);
  const back = new THREE.Mesh(tubeGeo, neonBack); back.position.z = -DZ; scene.add(back);
  for (const x of [0, JW]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, DZ * 2, 8).rotateX(Math.PI / 2), neonBack); p.position.set(x, top, 0); scene.add(p); }   // the top corners, front to back
  const rimPath = new THREE.CurvePath(); const rc = [[-0.15, -DZ - 0.15], [JW + 0.15, -DZ - 0.15], [JW + 0.15, DZ + 0.15], [-0.15, DZ + 0.15], [-0.15, -DZ - 0.15]];
  for (let i = 0; i < 4; i++) rimPath.add(new THREE.LineCurve3(new THREE.Vector3(rc[i][0], top + 0.05, rc[i][1]), new THREE.Vector3(rc[i + 1][0], top + 0.05, rc[i + 1][1])));
  const rim = new THREE.Mesh(new THREE.TubeGeometry(rimPath, 64, 0.08, 8, true), neonBack); scene.add(rim);
  const lip = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, JW + 0.9, 6, 12).rotateZ(Math.PI / 2), neonMat); lip.position.set(JW / 2, top + 0.05, DZ + 0.15); scene.add(lip);
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(JW, DZ * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: K.softTexture(), color: 0x00e5ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  floorGlow.position.set(JW / 2, -JH + 0.03, 0); scene.add(floorGlow);
  // the red line: a laser across the jar at the overflow height, and a faint sheet front to back
  const lineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.18, 0.3), transparent: true, opacity: 0.8 });
  const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), lineMat, 24); let nd = 0;
  for (let x = 0.3; x < JW - 0.2 && nd < 24; x += 0.57) { dash.setMatrixAt(nd++, new THREE.Matrix4().makeTranslation(x, -OVER, 0)); } dash.count = nd; scene.add(dash);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(JW, DZ * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  sheet.position.set(JW / 2, -OVER, 0); scene.add(sheet);
  // the dropper
  const nozzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 1.0, 6, 12).rotateZ(Math.PI / 2), neonMat); scene.add(nozzle);

  // ---------- the bodies: a sphere per body with its own painted surface, and the light around it ----------
  const tex = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const blot = (g, n, w, h, col, r0, r1) => { for (let i = 0; i < n; i++) { g.fillStyle = typeof col === "function" ? col() : col; g.beginPath(); g.ellipse(R() * w, R() * h, (r0 + R() * (r1 - r0)) * w, (r0 + R() * (r1 - r0)) * h * 2, 0, 0, Math.PI * 2); g.fill(); } };
  const SURF = [
    tex(256, 128, (g, w, h) => { g.fillStyle = "#ffcf33"; g.fillRect(0, 0, w, h); blot(g, 60, w, h, () => `rgba(255,${220 + R() * 35 | 0},${120 + R() * 120 | 0},.5)`, 0.01, 0.04); }),
    tex(256, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#c8fbff"); gr.addColorStop(0.5, "#33dcff"); gr.addColorStop(1, "#b0f6ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h); blot(g, 70, w, h, () => `rgba(255,255,255,${0.2 + R() * 0.4})`, 0.005, 0.025); }),
    tex(512, 256, (g, w, h) => { g.fillStyle = "#cfd2ea"; g.fillRect(0, 0, w, h); blot(g, 120, w, h, () => `rgba(${150 + R() * 60 | 0},${155 + R() * 60 | 0},${190 + R() * 50 | 0},.35)`, 0.01, 0.05);
      for (let i = 0; i < 46; i++) { const x = R() * w, y = h * (0.15 + R() * 0.7), r = (0.008 + R() * 0.03) * w; g.fillStyle = "rgba(110,115,160,.55)"; g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = Math.max(1, r * 0.25); g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0.3, 2); g.stroke(); } }),
    tex(512, 256, (g, w, h) => { g.fillStyle = "#9a52f0"; g.fillRect(0, 0, w, h); const B = ["#e6c8ff", "#b47cff", "#7a33d6", "#c99bff", "#5c1fb0", "#a66bff"]; let y = 0; while (y < h) { const t2 = 4 + R() * 18; g.fillStyle = B[(R() * B.length) | 0]; g.globalAlpha = 0.55; g.fillRect(0, y, w, t2); y += t2; } g.globalAlpha = 1; }),
    tex(512, 256, (g, w, h) => { const B = ["#ffd9a6", "#ff9d3a", "#e2631a", "#ffc47e", "#b9480f", "#ff9a3a", "#ffd0a0", "#d6581a"]; let y = 0, i = 0;
      while (y < h) { const t2 = 10 + R() * 22; g.fillStyle = B[i++ % B.length]; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * 18 + i) * 3); g.lineTo(w, y + t2 + 4); g.lineTo(0, y + t2 + 4); g.fill(); y += t2; }
      g.fillStyle = "#c8341c"; g.beginPath(); g.ellipse(w * 0.62, h * 0.62, w * 0.05, h * 0.06, 0, 0, Math.PI * 2); g.fill(); }),
    tex(512, 256, (g, w, h) => { g.fillStyle = "#ffd84a"; g.fillRect(0, 0, w, h); blot(g, 260, w, h, () => `rgba(255,${120 + R() * 110 | 0},${R() * 40 | 0},${0.15 + R() * 0.3})`, 0.006, 0.022); blot(g, 50, w, h, "rgba(255,255,230,.35)", 0.004, 0.012); }),
    tex(512, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#ff2bd6"); gr.addColorStop(0.5, "#c022ff"); gr.addColorStop(1, "#ff2bd6"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,220,250,.55)"; g.lineWidth = 5; for (let k = 0; k < 7; k++) { g.beginPath(); for (let x = 0; x <= w; x += 8) { const y = (k / 7) * h + Math.sin(x / w * Math.PI * 4 + k) * h * 0.08 + x / w * h * 0.25; x ? g.lineTo(x, y % h) : g.moveTo(x, y % h); } g.stroke(); }
      blot(g, 80, w, h, "rgba(255,255,255,.5)", 0.002, 0.006); }),
  ];
  const EMI = [0.9, 0.5, 0.1, 0.3, 0.3, 0.75, 1.2];
  const MATS = LV.map((L, i) => new THREE.MeshStandardMaterial({ map: SURF[i], emissive: lin(L.c), emissiveMap: i === 5 || i === 6 || i === 0 ? SURF[i] : null, emissiveIntensity: EMI[i], roughness: i === 2 ? 0.95 : i === 1 ? 0.3 : 0.6, metalness: 0, bumpMap: i === 2 ? SURF[2] : null, bumpScale: 2 }));
  MATS[2].emissive = new THREE.Color(0.55, 0.57, 0.75);
  const sphere = new THREE.SphereGeometry(1, 40, 28);
  // the light around bodies, a spark's flare, a sun's turning rays, a comet's tail, a planet's ring
  const flareTex = tex(128, 128, (g, w) => { g.translate(w / 2, w / 2); for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, "rgba(255,240,200,0)"); gr.addColorStop(0.5, "rgba(255,250,230,1)"); gr.addColorStop(1, "rgba(255,240,200,0)"); g.fillStyle = gr; g.fillRect(-w / 2, -2, w, 4); g.restore(); } });
  const raysTex = tex(256, 256, (g, w) => { g.translate(w / 2, w / 2); g.lineCap = "round"; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, l = w * (0.08 + (i % 3) * 0.035); g.strokeStyle = "rgba(255,210,90,.95)"; g.lineWidth = w * 0.016; g.beginPath(); g.moveTo(Math.cos(a) * w * 0.355, Math.sin(a) * w * 0.355); g.lineTo(Math.cos(a) * (w * 0.355 + l), Math.sin(a) * (w * 0.355 + l)); g.stroke(); } });
  const tailTex = tex(256, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "rgba(160,250,255,.9)"); gr.addColorStop(1, "rgba(0,229,255,0)"); g.fillStyle = gr; g.beginPath(); g.moveTo(0, h * 0.1); g.quadraticCurveTo(w * 0.5, h * 0.3, w, h * 0.5); g.quadraticCurveTo(w * 0.5, h * 0.7, 0, h * 0.9); g.fill(); });
  const ringMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vP; void main(){ float r = length(vP); float b = 0.55 + 0.45 * sin(r * 40.0) * sin(r * 13.0); float a = smoothstep(1.28, 1.34, r) * (1.0 - smoothstep(1.86, 1.92, r)) * (0.45 + 0.55 * b);
      gl_FragColor = vec4(vec3(0.85, 0.72, 1.0) * (0.9 + b * 0.6), a * 0.85); }` });
  const ringGeo = new THREE.RingGeometry(1.25, 1.95, 72, 1);
  const pools = new Map(), live = new Map();
  function make(lv) {
    const L = LV[lv], grp = new THREE.Group();
    const body = new THREE.Mesh(sphere, MATS[lv]); body.rotation.order = "ZYX"; grp.add(body);
    const glow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(L.c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.renderOrder = 2; grp.add(glow);
    const o = { grp, body, glow, lv, extra: null };
    if (lv === 0) { o.extra = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: flareTex, color: new THREE.Color(1.4, 1.3, 1.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); o.extra.renderOrder = 3; grp.add(o.extra); }
    if (lv === 5) { o.extra = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: raysTex, color: new THREE.Color(1.5, 1.2, 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); o.extra.renderOrder = 1; grp.add(o.extra); }
    if (lv === 1) { o.extra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ map: tailTex, color: new THREE.Color(1.2, 1.5, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); o.extra.renderOrder = 1; grp.add(o.extra); }
    if (lv === 3) { o.extra = new THREE.Mesh(ringGeo, ringMat); o.extra.rotation.order = "ZYX"; o.extra.rotation.set(-1.22, 0, -0.3); grp.add(o.extra); }
    if (lv === NOVA) { o.extra = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(1.4, 0.3, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); o.extra.renderOrder = 1; grp.add(o.extra); }
    scene.add(grp); return o;
  }
  const take = (lv) => { const p = pools.get(lv); const o = p && p.length ? p.pop() : make(lv); o.grp.visible = true; return o; };
  const give = (o) => { o.grp.visible = false; if (!pools.has(o.lv)) pools.set(o.lv, []); pools.get(o.lv).push(o); };
  function place(o, b, t, alpha = 1) {
    const r = b.r, L = LV[b.lv], warn = b.over && S.state === "play" && S.danger > 0 && Math.sin(t * 16) > 0;
    o.grp.position.set(b.x, -b.y, 0); o.body.scale.setScalar(r * (b.lv === NOVA ? 1 + 0.03 * Math.sin(t * 4 + (b.id || 0)) : 1));
    o.body.rotation.set(0, (b.lv >= 3 ? t * 0.35 : 0) + (b.id || 0), -(b.a || 0) - (b.lv === NOVA ? t * 0.9 : 0));
    const gk = b.lv === NOVA ? 2.5 : b.lv === 5 ? 2.4 : 2.0; o.glow.scale.setScalar(r * gk * 2); o.glow.material.opacity = (0.2 + (b.flash || 0) * 0.6) * alpha;
    o.glow.material.color.copy(warn ? C.setRGB(1.6, 0.1, 0.2) : lin(L.c));
    if (b.lv === 0) { o.extra.scale.setScalar(r * 3.6); o.extra.material.rotation = t * 0.7 + (b.id || 0); o.extra.material.opacity = (0.55 + 0.45 * Math.sin(t * 5 + (b.id || 0) * 2)) * alpha; }
    if (b.lv === 5) { o.extra.scale.setScalar(r * 2.95 * (1 + 0.03 * Math.sin(t * 3))); o.extra.material.rotation = t * 0.25; o.extra.material.opacity = alpha; }
    if (b.lv === 1) { const sp = Math.hypot(b.vx || 0, b.vy || 0), ang = sp > 2 ? Math.atan2(b.vy, -b.vx) : 1.0 + Math.sin(t * 0.8 + (b.id || 0)) * 0.15, len = r * (2.4 + Math.min(2, sp * 0.06));   // 3D y is up: flip the game's y
      o.extra.rotation.z = ang; o.extra.scale.set(len, r * 1.5, 1); o.extra.position.set(Math.cos(ang) * r * 0.4, Math.sin(ang) * r * 0.4, -0.2); o.extra.material.opacity = 0.75 * alpha; }
    if (b.lv === 3) { o.extra.scale.setScalar(r); }
    if (b.lv === NOVA) { const k = 0.5 + 0.5 * Math.sin(t * 2.2); o.extra.scale.setScalar(r * (3.4 + k * 0.5)); o.extra.material.opacity = (0.25 + k * 0.2) * alpha; }
    o.body.material.emissiveIntensity = EMI[b.lv];
  }
  const C = new THREE.Color();
  let heldO = null, heldLv = -1;

  // ---------- post: bloom, then a tone curve that keeps neon saturated ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.52, 0.4, 0.9], vignette: 0.65, grain: 0.018 });
  const neon = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- fit: the jar's middle plane exactly where the Original draws it ----------
  let W = 0, H = 0, lastKey = "", f = 30;
  const cam0 = new THREE.Vector3();
  function fit() {
    const w = innerWidth, h = innerHeight, L = S.L, k2 = [w, h, L.s, L.ox, L.oy].join();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (k2 === lastKey) return; lastKey = k2; f = L.s;
    const D = (H / 2) / (f * Math.tan(THREE.MathUtils.degToRad(15))), xc = (W / 2 - L.ox) / f, yc = (H / 2 - L.oy) / f;
    camera.aspect = W / H; camera.near = Math.max(1, D - 30); camera.far = D + 120; camera.position.set(xc, -yc, D); cam0.copy(camera.position); camera.lookAt(xc, -yc, 0); camera.updateProjectionMatrix();
    // the nebula fills the view behind the stars
    const dist = D + 85, hh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(15)); neb.scale.set(hh * camera.aspect * 1.1, hh * 1.1, 1); neb.position.set(xc, -yc, -85);
    stars.position.set(xc, -yc, 0);
  }
  let jarKey = "";
  function jarColours(t) {
    const J = S.jar, c = S.jarCol, ck = c.map((v) => v | 0).join() + J.name;
    if (ck !== jarKey) { jarKey = ck;
      neonMat.color.copy(lin(c, 3.2)); neonBack.color.copy(lin(c, 1.1));   // white-hot cores, coloured halos from the bloom
      glassU.uCol.value.copy(lin(c)); floorLight.color.copy(lin(c)); floorGlow.material.color.copy(lin(c));
      skyU.uA.value.copy(raw(J.S[0])); skyU.uB.value.copy(raw(J.S[1])); skyU.uC.value.copy(raw(J.S[2])); }
    skyU.uT.value = t;
  }

  // ---------- a frame ----------
  function render(dt, shake) {
    fit(); const t = S.t; jarColours(t);
    camera.position.set(cam0.x - (shake ? shake.sx : 0) / f, cam0.y + (shake ? shake.sy : 0) / f, cam0.z);
    stars.rotation.z = t * 0.004;
    const seen = new Set();
    for (const b of S.bodies) { if (b.dead) continue; let o = live.get(b.id); if (o && o.lv !== b.lv) { give(o); o = null; } if (!o) { o = take(b.lv); live.set(b.id, o); } place(o, b, t); seen.add(b.id); }
    for (const [id, o] of live) if (!seen.has(id)) { give(o); live.delete(id); }
    // the dropper and the body waiting in it
    const play = S.state === "play", lvH = S.held;
    nozzle.visible = play;
    if (play) { const lv = lvH !== null ? lvH : S.next, r = LV[lv].r; nozzle.position.set(S.aimX, -(DROP_Y - r - 0.42), 0); }
    if (play && lvH !== null) { if (heldLv !== lvH) { if (heldO) give(heldO); heldO = take(lvH); heldLv = lvH; }
      const k = Math.min(1, (0.42 - Math.max(0, S.cooldown)) / 0.12), r = LV[lvH].r * (0.7 + 0.3 * k); place(heldO, { lv: lvH, x: S.aimX, y: DROP_Y, r, a: t * 0.4, id: 0, flash: 0, vx: 0, vy: 0 }, t, 0.95); }
    else if (heldO) { give(heldO); heldO = null; heldLv = -1; }
    // the red line pulses as the jar overflows
    const d = play ? S.danger : 0, pulse = d > 0 ? 0.5 + 0.5 * Math.sin(t * (8 + d * 14)) : 0;
    lineMat.opacity = 0.45 + d * 0.55 * pulse; lineMat.color.setRGB(1.2 + d * 1.2 * pulse, 0.14, 0.24); sheet.material.opacity = 0.04 + d * 0.12 * pulse;
    floorLight.intensity = 14 * (1 + (S.flash || 0));
    post.bloom.strength = 0.52 + (S.flash || 0) * 0.6;
    post.render(dt);
  }
  return { ok: true, render };
}
