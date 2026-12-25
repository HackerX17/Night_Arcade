// Afterglow Links in 3D: the same holes built as islands floating high over a city at night. The turf is the Original's
// floor painted onto the islands; hills rise as real domes and magnets sink as wells, shaped like the pull the ball
// feels; rails are glass walls with neon tubes along their tops, curbs are low violet ones, ramps are wedges and the
// cup is a real hole with its flag. The camera looks down from behind the tee, turned a quarter whenever the Original turns
// the hole to fit the screen, and swoops in as each hole starts.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { ShaderPass } from "../../kit/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const TAU = Math.PI * 2, GRAV = 1700;
const CY = [0, 229, 255], MAG = [255, 43, 214], LIME = [182, 255, 0], GOLD = [255, 210, 63], VIO = [180, 107, 255], ORG = [255, 138, 26], WHT = [230, 236, 255];
const CALM = () => !!window.ARCADE_CALM;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0426);
  scene.fog = new THREE.Fog(0x1a0a3c, 2500, 9000);
  scene.environment = K.cityEnv(renderer, { intensity: 0.7 });
  const camera = new THREE.PerspectiveCamera(34, 1, 10, 40000);
  const { BR, CUP_R, RAMP_H, SP_R, PAIRC } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const soft = K.softTexture();
  const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const dense = (pts, step = 8) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step)); for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); } return out; };

  // ---------- light ----------
  add(new THREE.HemisphereLight(0x8a7cff, 0x1a0630, 0.7));
  const key = add(new THREE.DirectionalLight(0xffffff, 0.8)); key.position.set(-300, 900, 500);
  const flashL = add(new THREE.PointLight(0xfff0c0, 0, 2400, 0)); flashL.position.set(0, 300, 0);

  // ---------- the city far below: lit streets, blocks of towers, a haze on the horizon ----------
  const CITY_Y = -1300;
  { const N = 1024, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "#06031a"; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 2600; i++) { const x = R() * N, y = R() * N; if (x % 64 < 7 || y % 64 < 7) continue; g.fillStyle = R() < 0.5 ? `rgba(255,200,120,${0.25 + R() * 0.5})` : `rgba(140,160,255,${0.2 + R() * 0.4})`; g.fillRect(x, y, 1.6, 1.6); }
    for (let i = 0; i < 16; i++) { const p = i * 64, av = i % 4 === 0, col = av ? (i % 8 === 0 ? "255,60,200" : "0,200,255") : "255,160,60";
      g.fillStyle = `rgba(${col},${av ? 0.6 : 0.3})`; g.fillRect(p - (av ? 2 : 1), 0, av ? 4 : 2, N); g.fillRect(0, p - (av ? 2 : 1), N, av ? 4 : 2); }
    for (let i = 0; i < 1100; i++) { const along = R() * N, s = Math.floor(R() * 16) * 64 + (R() < 0.5 ? -1 : 1), vert = R() < 0.5; g.fillStyle = R() < 0.55 ? "rgba(255,244,210,.95)" : "rgba(255,50,60,.85)"; g.fillRect((vert ? s : along) - 1, (vert ? along : s) - 1, 2.2, 2.2); }
    const tex = canvasTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12, 12); tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    add(new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d0ff }))).position.y = CITY_Y;
    // towers: a few height classes so their windows keep their size
    const wc = document.createElement("canvas"); wc.width = 256; wc.height = 512; const wg = wc.getContext("2d"); wg.fillStyle = "#04030c"; wg.fillRect(0, 0, 256, 512);
    for (let col = 0; col < 8; col++) for (let row = 0; row < 32; row++) { if (col === 0) continue; const r = R(); if (r < 0.55) continue; wg.fillStyle = r < 0.8 ? `rgba(255,${190 + R() * 50 | 0},${110 + R() * 60 | 0},${0.5 + R() * 0.5})` : r < 0.93 ? `rgba(120,190,255,${0.5 + R() * 0.4})` : `rgba(255,80,210,${0.6 + R() * 0.4})`; wg.fillRect(col * 32 + 7, row * 16 + 4, 18, 8); }
    const win = canvasTex(wc); win.wrapS = win.wrapT = THREE.RepeatWrapping;
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x0c0a22, roughness: 0.65, metalness: 0.35, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1, envMapIntensity: 0.4 });
    const HC = [150, 280, 440, 640, 880], M = new THREE.Matrix4(), P = new THREE.Vector3(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3();
    HC.forEach((hc, ci) => { const geo = new THREE.BoxGeometry(1, hc, 1).translate(0, hc / 2, 0), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const face = Math.floor(i / 4); if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, uv.getX(i) * 0.45 + ci * 0.11 + 0.13, uv.getY(i) * hc / 400 + ci * 0.37); }
      const n = 150, im = new THREE.InstancedMesh(geo, towerMat, n);
      for (let i = 0; i < n; i++) { let bx, bz; do { bx = Math.floor(R() * 80 - 40); bz = Math.floor(R() * 80 - 40); } while (Math.abs(bx) < 2 && Math.abs(bz) < 2);
        const w = 50 + R() * 60, d = 50 + R() * 60; P.set(bx * 166.7 + 83 + (R() - 0.5) * 30, CITY_Y, bz * 166.7 + 83 + (R() - 0.5) * 30); Sc.set(w, 0.7 + R() * 0.6, d); M.compose(P, Qn, Sc); im.setMatrixAt(i, M); }
      add(im); });
    // the sky: dark above, a violet glow along the horizon
    const sky = new THREE.SphereGeometry(16000, 32, 16), sp = sky.attributes.position, scol = [];
    for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) / 16000, k = clamp(1 - Math.abs(y + 0.06) * 3.2, 0, 1); scol.push(0.012 + 0.2 * k * k, 0.006 + 0.04 * k * k, 0.05 + 0.2 * k * k); }
    sky.setAttribute("color", new THREE.Float32BufferAttribute(scol, 3));
    add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  }

  // ---------- shared pieces ----------
  const chevron = (rgb, w = 64, h = 64) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 7; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(w * 0.28, h * 0.2); g.lineTo(w * 0.62, h * 0.5); g.lineTo(w * 0.28, h * 0.8); g.stroke(); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const boostTex = chevron("200,255,90"), slopeTex = chevron("210,150,255");
  const swirlTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.translate(64, 64); g.lineCap = "round";
    for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = k * TAU / 3 + i * 0.11, r = 6 + i * 1.4; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 6; g.stroke(); }
    return canvasTex(c); })();
  const rampTex = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 128; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, "#0a1830"); gr.addColorStop(1, "#6a5410"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(255,210,63,.4)"; g.lineWidth = 3; for (let x = 8; x < 128; x += 14) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, 122); g.stroke(); }
    g.strokeStyle = "rgba(255,226,120,.95)"; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 3); g.lineTo(128, 3); g.moveTo(0, 125); g.lineTo(128, 125); g.stroke(); return canvasTex(c); })();
  const stripeTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#3a1606"; g.fillRect(0, 0, 64, 64); g.strokeStyle = "rgba(255,210,63,.55)"; g.lineWidth = 9;
    for (let x = -64; x < 128; x += 22) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 64, 0); g.stroke(); } const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const ballGeo = new THREE.SphereGeometry(BR, 32, 20), ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.95, transparent: true, envMapIntensity: 0.6 });
  const ball = add(new THREE.Mesh(ballGeo, ballMat)), ballGlow = add(K.liftGlow(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), { hole: 0.28 }));
  const shadow = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), K.blobMaterial(0.6)));
  const pool = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  const TRN = 18, trP = new Float32Array(TRN * 3), trC = new Float32Array(TRN * 3), trG = new THREE.BufferGeometry();
  trG.setAttribute("position", new THREE.BufferAttribute(trP, 3).setUsage(THREE.DynamicDrawUsage)); trG.setAttribute("color", new THREE.BufferAttribute(trC, 3).setUsage(THREE.DynamicDrawUsage));
  const trail = add(new THREE.Points(trG, new THREE.PointsMaterial({ size: BR * 1.9, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); trail.frustumCulled = false;
  const MAXP = 260, pP = new Float32Array(MAXP * 3), pC = new Float32Array(MAXP * 3), pG = new THREE.BufferGeometry();
  pG.setAttribute("position", new THREE.BufferAttribute(pP, 3).setUsage(THREE.DynamicDrawUsage)); pG.setAttribute("color", new THREE.BufferAttribute(pC, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = add(new THREE.Points(pG, new THREE.PointsMaterial({ size: 7, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); sparks.frustumCulled = false;
  const ringGeo = new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2);
  const ringPool = Array.from({ length: 10 }, () => { const m = add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }))); m.visible = false; return m; });

  // ---------- the hole: built again whenever a new one starts ----------
  const holeG = add(new THREE.Group());
  let HS = null;
  function clearHole() {
    if (!HS) return;
    holeG.traverse((o) => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); });
    for (const m of HS.mats) m.dispose(); for (const t of HS.texs) t.dispose();
    holeG.clear(); HS = null;
  }
  function build(H) {
    clearHole();
    const mats = [], texs = [], own = (m) => { mats.push(m); return m; }, ownT = (t) => { texs.push(t); return t; };
    const neon = new Map(), neonMat = (c, k) => { const kk = c.join() + "/" + k; if (!neon.has(kk)) neon.set(kk, own(new THREE.MeshBasicMaterial({ color: lin(c, k) }))); return neon.get(kk); };
    const glow = (c, op) => own(new THREE.SpriteMaterial({ map: soft, color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    const bb = H.bb, cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, FW = bb.x1 - bb.x0, FH = bb.y1 - bb.y0;
    holeG.position.set(-cx, 0, -cy);
    // hills rise and magnets sink, shaped like the pull the ball feels (and half as tall again, so they read from above)
    const RELIEF = 1.5 * 2 / (GRAV * Math.PI), bumps = H.hill.map((z) => ({ x: z.x, y: z.y, r: z.r, a: RELIEF * z.k * z.r })).concat(H.mag.map((z) => ({ x: z.x, y: z.y, r: z.r, a: -RELIEF * z.k * z.r })));
    const surf = bumps.length ? (x, y) => { let h = 0; for (const z of bumps) { const d = Math.hypot(x - z.x, y - z.y); if (d < z.r) h += z.a * (1 + Math.cos(Math.PI * d / z.r)) / 2; } return h; } : () => 0;
    const deep = Math.max(0, ...bumps.map((z) => -z.a)), T = Math.max(34, deep + 20);
    const V3 = (x, y, h = 0) => new THREE.Vector3(x, surf(x, y) + h, y);
    const tube = (pts, h, r, mat, follow = true) => { const cp = new THREE.CurvePath(); const P = pts.map(([x, y]) => new THREE.Vector3(x, (follow ? surf(x, y) : 0) + h, y)); for (let i = 1; i < P.length; i++) cp.add(new THREE.LineCurve3(P[i - 1], P[i])); return new THREE.Mesh(new THREE.TubeGeometry(cp, Math.max(2, (P.length - 1) * 2), r, 6, false), mat); };
    const glass = own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    const ribbon = (pts, h, c, mat = glass) => { const pos = [], col = [], idx = [], hi = lin(c, 0.5);
      pts.forEach(([x, y], i) => { const s = surf(x, y); pos.push(x, s, y, x, s + h, y); col.push(0.012, 0.01, 0.04, hi.r, hi.g, hi.b); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return new THREE.Mesh(g, mat); };

    // the turf: the Original's floor, painted once, kept only where there's island, with the cup cut through it
    const TS = q === "high" ? 2.4 : q === "medium" ? 2 : 1.4, fc = document.createElement("canvas"); fc.width = Math.round(FW * TS); fc.height = Math.round(FH * TS);
    const paint = () => { const g = fc.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fc.width, fc.height); g.setTransform(TS, 0, 0, TS, -bb.x0 * TS, -bb.y0 * TS);
      S.paintFloor(g, true);
      g.lineWidth = 5; g.setLineDash([8, 7]); g.strokeStyle = "rgba(255,77,109,.95)";
      for (const is of H.isl) is.open.forEach((i) => { const a = is.pts[i], b = is.pts[(i + 1) % is.pts.length]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
      g.setLineDash([]);
      g.globalCompositeOperation = "destination-in"; g.beginPath(); for (const is of H.isl) { is.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); } g.fillStyle = "#000"; g.fill();
      g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(H.cup[0], H.cup[1], CUP_R, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over"; };
    paint();
    const ftex = ownT(canvasTex(fc)); ftex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const cell = bumps.length ? 5 : 40, sg = new THREE.PlaneGeometry(FW, FH, Math.max(2, Math.ceil(FW / cell)), Math.max(2, Math.ceil(FH / cell))).rotateX(-Math.PI / 2), SP = sg.attributes.position;
    for (let i = 0; i < SP.count; i++) { const x = SP.getX(i) + cx, y = SP.getZ(i) + cy; SP.setXYZ(i, x, surf(x, y), y); }
    sg.computeVertexNormals();
    add(new THREE.Mesh(sg, own(new THREE.MeshStandardMaterial({ map: ftex, emissive: 0xffffff, emissiveMap: ftex, emissiveIntensity: bumps.length ? 0.68 : 0.82, roughness: 0.55, metalness: 0.05, alphaTest: 0.5, envMapIntensity: 0.25, side: THREE.DoubleSide }))), holeG);

    // the islands' sides, a seam of light along their undersides, and the glow they cast below
    const sideMat = own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), seam = neonMat(CY, 0.55), top = lin(CY, 0.22);
    for (const is of H.isl) {
      const loop = dense([...is.pts, is.pts[0]], 10), pos = [], col = [], idx = [];
      loop.forEach(([x, y], i) => { pos.push(x, surf(x, y), y, x, -T, y); col.push(top.r, top.g, top.b, 0.004, 0.006, 0.022); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); add(new THREE.Mesh(g, sideMat), holeG);
      add(tube(loop, -T + 1.2, 1.1, seam, false), holeG); add(tube(loop, -T * 0.45, 0.6, seam, false), holeG);
      const [x0, y0, x1, y1] = is.bb, halo = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ map: soft, color: lin(CY, 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))), holeG);
      halo.position.set((x0 + x1) / 2, -T - 24, (y0 + y1) / 2); halo.scale.set((x1 - x0) * 1.7, 1, (y1 - y0) * 1.5);
    }

    // rails: glass with a cyan tube on top. Curbs: low, violet, a ball in the air sails over them
    for (const is of H.isl) for (const run of S.railRuns(is)) { const pts = dense(run, 6); add(ribbon(pts, 14, CY), holeG); add(tube(pts, 14, 2.2, neonMat(CY, 1.8)), holeG); }
    for (const w of H.walls) { const pts = dense(w.pts, 6), rail = w.k === "rail", h = rail ? 14 : 8, c = rail ? CY : VIO; add(ribbon(pts, h, c), holeG); add(tube(pts, h, rail ? 2.2 : 2.5, neonMat(c, rail ? 1.8 : 2)), holeG); }

    // posts
    const body = own(new THREE.MeshStandardMaterial({ color: 0x0b0f26, roughness: 0.35, metalness: 0.6 }));
    for (const p of H.posts) { const o = add(new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 24, 24), body), holeG); o.position.copy(V3(p.ax, p.ay, 12));
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(p.r - 1.2, 1.4, 8, 28).rotateX(Math.PI / 2), neonMat(CY, 1.9)), holeG); ring.position.copy(V3(p.ax, p.ay, 24.5));
      const gl = add(new THREE.Sprite(glow(lin(CY, 0.9), 0.35)), holeG); gl.position.copy(V3(p.ax, p.ay, 16)); gl.scale.setScalar(p.r * 5); K.liftGlow(gl); }

    // bumpers: they light up when struck
    const bumpers = H.bumps.map((b) => { const gg = add(new THREE.Group(), holeG); gg.position.copy(V3(b.ax, b.ay)); const r = b.r;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 1, r + 2.5, 12, 36), own(new THREE.MeshStandardMaterial({ color: 0x2a0630, roughness: 0.3, metalness: 0.4 }))); base.position.y = 6; gg.add(base);
      const skirtM = own(new THREE.MeshBasicMaterial({ color: lin(MAG, 2) })), skirt = new THREE.Mesh(new THREE.TorusGeometry(r - 1, 2.6, 10, 40).rotateX(Math.PI / 2), skirtM); skirt.position.y = 12; gg.add(skirt);
      const capM = own(new THREE.MeshStandardMaterial({ color: lin(MAG, 0.4), emissive: lin(MAG), emissiveIntensity: 0.8, roughness: 0.25 })), cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.62, 8, 32), capM); cap.position.y = 16; gg.add(cap);
      const gl = new THREE.Sprite(glow(lin(MAG, 1.2), 0.45)); gl.scale.setScalar(r * 5); gl.position.y = 12; gg.add(K.liftGlow(gl));
      return { b, skirtM, capM, cap, gl }; });

    // spinners
    const spinners = H.spin.map((sp) => { const gg = add(new THREE.Group(), holeG); gg.position.copy(V3(sp.x, sp.y));
      const armM = own(new THREE.MeshStandardMaterial({ color: lin(MAG, 0.5), emissive: lin(MAG), emissiveIntensity: 1.1, roughness: 0.3, metalness: 0.2 }));
      for (let k = 0; k < sp.arms; k++) { const a = new THREE.Mesh(new THREE.BoxGeometry(sp.len, 11, SP_R * 2).translate(sp.len / 2, 8, 0), armM); a.rotation.y = -k * TAU / sp.arms; gg.add(a);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(sp.len - 4, 1.6, SP_R * 2 + 1).translate(sp.len / 2 + 2, 14.2, 0), neonMat(MAG, 2.2)); edge.rotation.y = a.rotation.y; gg.add(edge); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(10, 11, 20, 24), body); hub.position.y = 10; gg.add(hub);
      const hr = new THREE.Mesh(new THREE.TorusGeometry(8.5, 1.5, 8, 24).rotateX(Math.PI / 2), neonMat(MAG, 2)); hr.position.y = 20.5; gg.add(hr);
      return { sp, gg }; });

    // sliding blocks
    const sliders = H.slide.map((sl) => { const side = own(new THREE.MeshStandardMaterial({ color: 0x2a1004, emissive: lin(ORG), emissiveIntensity: 0.55, roughness: 0.4 }));
      const tt = ownT(stripeTex.clone()); tt.needsUpdate = true; tt.repeat.set(sl.hw / 16, sl.hh / 16);
      const top = own(new THREE.MeshStandardMaterial({ map: tt, emissive: 0xffffff, emissiveMap: tt, emissiveIntensity: 0.8, roughness: 0.4 }));
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(sl.hw * 2, 16, sl.hh * 2), [side, side, top, side, side, side]), holeG);
      const rim = add(new THREE.Mesh(new THREE.BoxGeometry(sl.hw * 2 + 2, 2, sl.hh * 2 + 2), neonMat(ORG, 2)), holeG);
      return { sl, m, rim }; });

    // ramps: wedges rising to their lips
    for (const z of H.ramp) { const l = z.l / 2, w = z.w / 2, h = RAMP_H, gg = add(new THREE.Group(), holeG);
      gg.position.copy(V3(z.x, z.y)); gg.rotation.y = -Math.atan2(z.d[1], z.d[0]);
      const sg2 = new THREE.BufferGeometry(); sg2.setAttribute("position", new THREE.Float32BufferAttribute([-l, 0.3, -w, -l, 0.3, w, l, h, w, l, h, -w], 3)); sg2.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2)); sg2.setIndex([0, 1, 2, 0, 2, 3]); sg2.computeVertexNormals();
      gg.add(new THREE.Mesh(sg2, own(new THREE.MeshStandardMaterial({ map: rampTex, emissive: 0xffffff, emissiveMap: rampTex, emissiveIntensity: 0.75, roughness: 0.45, side: THREE.DoubleSide }))));
      const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute([l, 0, -w, l, 0, w, l, h, w, l, h, -w, -l, 0.3, -w, l, 0, -w, l, h, -w, -l, 0.3, w, l, 0, w, l, h, w], 3)); fg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 9, 8]); fg.computeVertexNormals();
      gg.add(new THREE.Mesh(fg, own(new THREE.MeshStandardMaterial({ color: 0x2a2208, emissive: lin(GOLD), emissiveIntensity: 0.35, roughness: 0.5, side: THREE.DoubleSide }))));
      const lip = tube([[0, -w], [0, w]], 0, 1.8, neonMat([255, 233, 160], 2.2), false); lip.position.set(l, h, 0); gg.add(lip);
      for (const s of [-w, w]) { const cp = new THREE.CurvePath(); cp.add(new THREE.LineCurve3(new THREE.Vector3(-l, 0.6, s), new THREE.Vector3(l, h + 0.4, s))); gg.add(new THREE.Mesh(new THREE.TubeGeometry(cp, 2, 1.2, 6, false), neonMat(GOLD, 1.5))); } }

    // boost pads: chevrons streaming the way they push
    const boosts = H.boost.map((z) => { const t = ownT(boostTex.clone()); t.needsUpdate = true; t.repeat.set(z.l / 22, 1);
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(z.l, z.w * 0.8).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ map: t, color: lin([200, 255, 90], 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))), holeG);
      m.position.copy(V3(z.x, z.y, 0.7)); m.rotation.y = -Math.atan2(z.d[1], z.d[0]); return t; });
    // slopes: chevrons drifting downhill
    const slopes = H.slope.map((z) => { const sh = new THREE.Shape(z.p.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv, fl = Math.hypot(z.f[0], z.f[1]) || 1, fx = z.f[0] / fl, fy = z.f[1] / fl;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) - z.cx, y = p.getY(i) - z.cy; uv.setXY(i, (x * fx + y * fy) / 34, (-x * fy + y * fx) / 30); }
      g.rotateX(Math.PI / 2); const t = ownT(slopeTex.clone()); t.needsUpdate = true;
      const m = add(new THREE.Mesh(g, own(new THREE.MeshBasicMaterial({ map: t, color: lin([210, 150, 255], 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))), holeG); m.position.y = 0.6; return t; });

    // hills and wells: rings that ride their slopes; a core of light at the bottom of each well
    const ringMat = (c) => own(new THREE.MeshBasicMaterial({ color: lin(c, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    const fields = [];
    for (const z of H.hill) fields.push({ z, hill: true, rings: [add(new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2), ringMat(GOLD)), holeG)] });
    for (const z of H.mag) { const c = z.k > 0 ? MAG : CY, big = z.k >= 1000, rings = [0, 1, 2].map(() => add(new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96).rotateX(-Math.PI / 2), ringMat(c)), holeG));
      const core = add(new THREE.Mesh(new THREE.SphereGeometry(big ? 11 : 7, 24, 16), big ? own(new THREE.MeshBasicMaterial({ color: 0x000000 })) : neonMat(c, 1.6)), holeG); core.position.copy(V3(z.x, z.y, big ? 9 : 6));
      if (big) { const disk = add(new THREE.Mesh(new THREE.TorusGeometry(17, 2.2, 10, 48).rotateX(Math.PI / 2), neonMat(c, 2.4)), holeG); disk.position.copy(V3(z.x, z.y, 9)); disk.rotation.z = 0.25; }
      const gl = add(new THREE.Sprite(glow(lin(c, 1.2), 0.55)), holeG); gl.position.copy(V3(z.x, z.y, 10)); gl.scale.setScalar(big ? 110 : 64); K.liftGlow(gl);
      fields.push({ z, hill: false, rings, core }); }

    // portals: a spinning swirl in a ring; the twins they lead to are rings with an arrow on the floor
    const portals = H.port.map((p) => { const c = PAIRC[p.c % 4], gg = add(new THREE.Group(), holeG); gg.position.copy(V3(p.x, p.y, 1.2));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(p.to >= 0 ? 15.5 : 16.5, p.to >= 0 ? 1.9 : 1.2, 10, 48).rotateX(Math.PI / 2), own(new THREE.MeshBasicMaterial({ color: lin(c, p.to >= 0 ? 1.9 : 1.2) }))); gg.add(ring);
      let swirl = null; if (p.to >= 0) { swirl = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ map: swirlTex, color: lin(c, 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); swirl.position.y = 0.2; gg.add(swirl); }
      const gl = new THREE.Sprite(glow(lin(c, 1.1), p.to >= 0 ? 0.6 : 0.35)); gl.scale.setScalar(70); gl.position.y = 6; gg.add(K.liftGlow(gl));
      return { p, ring, swirl, gl }; });

    // the cup: a real hole with a lit rim, and its flag
    const [qx, qy] = H.cup, cs = surf(qx, qy);
    const cg = new THREE.CylinderGeometry(CUP_R, CUP_R, 18, 36, 1, true), cp = cg.attributes.position, ccol = [];
    for (let i = 0; i < cp.count; i++) { const k = (cp.getY(i) + 9) / 18; ccol.push(0.02 + 0.06 * k, 0.05 + 0.12 * k, 0.03 + 0.06 * k); }
    cg.setAttribute("color", new THREE.Float32BufferAttribute(ccol, 3));
    const cupIn = add(new THREE.Mesh(cg, own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))), holeG); cupIn.position.set(qx, cs - 9, qy);
    const cupB = add(new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 36).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ color: lin(LIME, 0.08) }))), holeG); cupB.position.set(qx, cs - 17.5, qy);
    const rimM = own(new THREE.MeshBasicMaterial({ color: lin(LIME, 2) })), rim = add(new THREE.Mesh(new THREE.TorusGeometry(CUP_R + 1, 1.3, 8, 40).rotateX(Math.PI / 2), rimM), holeG); rim.position.set(qx, cs + 0.4, qy);
    const cupGlow = add(new THREE.Sprite(glow(lin(LIME, 1), 0.5)), holeG); cupGlow.position.set(qx, cs + 6, qy); cupGlow.scale.setScalar(80); K.liftGlow(cupGlow);
    const flag = add(new THREE.Group(), holeG); flag.position.set(qx, cs, qy);
    const poleM = own(new THREE.MeshBasicMaterial({ color: 0xe8f2ff, transparent: true })), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 64, 8), poleM); pole.position.y = 14; flag.add(pole);
    const fcv = document.createElement("canvas"); fcv.width = 128; fcv.height = 96;
    const drawFlag = () => { const g = fcv.getContext("2d"); g.clearRect(0, 0, 128, 96); g.beginPath(); g.moveTo(2, 4); g.lineTo(124, 34); g.lineTo(2, 64); g.closePath(); g.fillStyle = "#c6ff2e"; g.fill();
      g.fillStyle = "#14240a"; g.font = "800 30px Jost, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(H.n + 1), 40, 35); };
    drawFlag(); const flagT = ownT(canvasTex(fcv));
    const clothM = own(new THREE.MeshBasicMaterial({ map: flagT, color: lin([255, 255, 255], 1.25), transparent: true, side: THREE.DoubleSide, depthWrite: false })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(34, 25.5).translate(17, -12.75, 0), clothM);
    cloth.position.y = 46; flag.add(cloth);
    const tee = H.tee;
    HS = { H, surf, T, mats, texs, bumpers, spinners, sliders, boosts, slopes, fields, portals, rimM, cupGlow, flag, pole, poleM, cloth, clothM, flagT, drawFlag, paint, ftex, tee, cx, cy };
    key2 = "";
  }

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.48, 0.35, 0.85], vignette: 0.65, grain: 0.014 });
  const neonPass = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neonPass, post.composer.passes.indexOf(post.grade) - 1);
  // the fonts arrive after the first hole is built: the flag's number and the floor are painted again once they're in
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (HS) { HS.drawFlag(); HS.flagT.needsUpdate = true; HS.paint(); HS.ftex.needsUpdate = true; } }).catch(() => {});

  // ---------- the camera: fitted to the space the HUD leaves, looking down from behind the tee ----------
  let W = 0, H = 0, key2 = "", D0 = 1000, YAW = 0, PITCH = 1;
  const V = new THREE.Vector3(), dir = new THREE.Vector3(), O = new THREE.Vector3(), lens = { x: 0, y: 0 };
  function aim(yaw, pitch, d) { dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); camera.position.copy(dir).multiplyScalar(d); camera.lookAt(O); camera.updateMatrixWorld(); }
  function fit() {
    const w = innerWidth, h = innerHeight;
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (!HS) return;
    const L = S.LAY, k = [W, H, L.x0, L.y0, L.x1, L.y1, S.VIEW.rot, HS.H.id, S.state === "menu"].join();
    if (k === key2) return; key2 = k;
    camera.aspect = W / H; camera.clearViewOffset(); camera.updateProjectionMatrix();
    const menu = S.state === "menu", rot = menu ? 0 : S.VIEW.rot;
    YAW = rot ? Math.PI / 2 : 0; PITCH = THREE.MathUtils.degToRad(menu ? 50 : rot ? 52 : W / H < 0.75 ? 60 : 56);
    const pts = []; for (const is of HS.H.isl) for (const [x, y] of is.pts) { pts.push([x - HS.cx, HS.surf(x, y), y - HS.cy], [x - HS.cx, -HS.T, y - HS.cy]); }
    pts.push([HS.H.cup[0] - HS.cx, HS.surf(...HS.H.cup) + 58, HS.H.cup[1] - HS.cy]);
    const rw = (L.x1 - L.x0) / W * 2 * 0.95, rh = (L.y1 - L.y0) / H * 2 * 0.95;
    const ext = () => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y, z] of pts) { V.set(x, y, z).project(camera); x0 = Math.min(x0, V.x); x1 = Math.max(x1, V.x); y0 = Math.min(y0, V.y); y1 = Math.max(y1, V.y); } return { x0, x1, y0, y1 }; };
    let lo = 100, hi = 30000; for (let i = 0; i < 36; i++) { const d = (lo + hi) / 2; aim(YAW, PITCH, d); const e = ext(); if (e.x1 - e.x0 <= rw && e.y1 - e.y0 <= rh) hi = d; else lo = d; }
    // no bigger than the Original would draw it on a big screen
    aim(YAW, PITCH, hi); V.set(0, 0, 0).project(camera); const ax = V.x; V.set(10, 0, 0).project(camera); const s3 = Math.abs(V.x - ax) * W / 2 / 10 || 1, sMax = 1.9;
    D0 = s3 > sMax ? hi * s3 / sMax : hi; aim(YAW, PITCH, D0);
    if (menu) { lens.x = lens.y = 0; } else { const e = ext(), lx = (L.x0 + L.x1) / W - 1, ly = 1 - (L.y0 + L.y1) / H; lens.x = -(lx - (e.x0 + e.x1) / 2) * W / 2; lens.y = (ly - (e.y0 + e.y1) / 2) * H / 2; }
    camera.near = Math.max(10, D0 * 0.08); camera.far = D0 + 30000; camera.updateProjectionMatrix();
    scene.fog.near = D0 + 600; scene.fog.far = D0 + 7500;
  }
  function place(menu) {
    const e = menu ? 1 : S.introK(), u = 1 - e, t = S.t, mv = CALM() ? 0.3 : 1;
    if (menu) aim(t * 0.07 * mv, PITCH, D0 * 1.15);
    else aim(YAW + u * 0.55, PITCH + u * 0.18, D0 * (1 + u * 0.6));
    camera.clearViewOffset(); if (lens.x || lens.y) camera.setViewOffset(W, H, Math.round(lens.x * e), Math.round(lens.y * e), W, H); camera.updateProjectionMatrix();
  }
  function toScreen(x, y, h = 0) { if (!HS) return { x: 0, y: 0 }; V.set(x - HS.cx, HS.surf(x, y) + h, y - HS.cy).project(camera); return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H }; }
  const ray = new THREE.Vector3();
  function toWorld(sx, sy) {
    if (!HS) return [0, 0]; const b = S.ball, y0 = b ? HS.surf(b.x, b.y) : 0;
    ray.set(sx / W * 2 - 1, 1 - sy / H * 2, 0.5).unproject(camera).sub(camera.position);
    const k = Math.abs(ray.y) < 1e-6 ? 0 : (y0 - camera.position.y) / ray.y, px = camera.position.x + ray.x * Math.max(0, k), pz = camera.position.z + ray.z * Math.max(0, k);
    return [px + HS.cx, pz + HS.cy];
  }

  // ---------- a frame ----------
  let lastId = -1;
  function render(dt) {
    const hl = S.hole; if (hl && hl.id !== lastId) { lastId = hl.id; build(hl); }
    fit(); if (!HS) { post.render(dt); return; }
    const menu = S.state === "menu", t = S.t, T = S.ht, mv = CALM() ? 0.3 : 1, surf = HS.surf, cx = HS.cx, cy = HS.cy;
    place(menu);
    // moving parts
    for (const o of HS.bumpers) { const f = o.b.flash; o.skirtM.color.copy(lin(MAG, 1.8 + f * 2.6)); o.capM.emissiveIntensity = 0.8 + f * 1.8; o.cap.position.y = 16 - f * 2; o.gl.material.opacity = 0.4 + f * 0.6; }
    for (const o of HS.spinners) o.gg.rotation.y = -S.spinA(o.sp, T);
    for (const o of HS.sliders) { const [px, py] = S.slidePos(o.sl, T), s = surf(px, py); o.m.position.set(px, s + 8, py); o.rim.position.set(px, s + 15.5, py); }
    for (const t2 of HS.boosts) t2.offset.x = -((t * 70 * mv) / 22 % 1);
    for (const t2 of HS.slopes) t2.offset.x = -((t * 26 * mv) / 34 % 1);
    for (const f of HS.fields) { const z = f.z;
      if (f.hill) { const ph = (t * 0.32 * mv) % 1, r = Math.max(2, z.k > 0 ? z.r * ph : z.r * (1 - ph)), m = f.rings[0]; m.scale.set(r, 1, r); m.position.set(z.x, surf(z.x + r, z.y) + 0.8, z.y); m.material.opacity = 0.55 * Math.sin(ph * Math.PI); }
      else f.rings.forEach((m, i) => { const ph = (t * 0.55 * mv + i / 3) % 1, r = Math.max(2, z.k > 0 ? z.r * (1 - ph) : z.r * ph); m.scale.set(r, 1, r); m.position.set(z.x, surf(z.x + r, z.y) + 0.8, z.y); m.material.opacity = 0.7 * Math.sin(ph * Math.PI); }); }
    for (const o of HS.portals) { const fl = o.p.flash; if (o.swirl) o.swirl.rotation.y = -t * 3.2 * mv; o.ring.material.color.copy(lin(PAIRC[o.p.c % 4], (o.p.to >= 0 ? 1.9 : 1.2) + fl * 2)); o.gl.scale.setScalar(70 + fl * 40); }
    HS.rimM.color.copy(lin(LIME, 1.6 + 0.6 * Math.sin(t * 3 * mv)));
    // the flag faces you, waves, and is lifted out as the ball comes near
    const BL = S.ballLook(), near = BL ? Math.hypot(BL.x - HS.H.cup[0], BL.y - HS.H.cup[1]) : 999, fa = clamp((near - 30) / 70, 0.12, 1);
    HS.flag.rotation.y = camYaw() + Math.sin(t * 1.3 * mv) * 0.12; HS.cloth.rotation.y = Math.sin(t * 4 * mv) * 0.22; HS.flag.position.y = surf(...HS.H.cup) + (1 - fa) * 26;
    HS.poleM.opacity = fa; HS.clothM.opacity = fa;
    // the ball, its light on the turf, its shadow, its trail
    const col = S.cur ? S.cur.rgb : WHT;
    if (BL) { const s0 = surf(BL.x, BL.y), sinkK = BL.s < 1 && BL.h === 0 ? (1 - BL.s) / 0.65 : 0, y = s0 + BL.h + BR * BL.s - sinkK * 15;
      ball.visible = ballGlow.visible = true; ball.position.set(BL.x - cx, y, BL.y - cy); ball.scale.setScalar(BL.s); ballMat.opacity = BL.a; ballMat.emissive.copy(lin([235 + col[0] * 0.08, 235 + col[1] * 0.08, 235 + col[2] * 0.08], 0.85));
      ballGlow.position.copy(ball.position); ballGlow.scale.setScalar(BR * 6.5 * BL.s); ballGlow.material.color.copy(lin(col, 1.5)); ballGlow.material.opacity = 0.75 * BL.a;
      const air = Math.max(0, BL.h); shadow.visible = pool.visible = BL.h > -20 && sinkK < 0.6;
      shadow.position.set(BL.x - cx + air * 0.12, s0 + 0.35, BL.y - cy + air * 0.08); shadow.scale.setScalar(BR * 2.6 * (1 + air / 120)); shadow.material.opacity = 0.6 / (1 + air / 50) * BL.a;
      pool.position.set(BL.x - cx, s0 + 0.5, BL.y - cy); pool.scale.setScalar(BR * 7 / (1 + air / 80)); pool.material.color.copy(lin(col, 0.45 / (1 + air / 40))); }
    else ball.visible = ballGlow.visible = shadow.visible = pool.visible = false;
    let nt = 0; const tr = S.trail; tr.forEach(([x, y, h], j) => { if (nt >= TRN) return; const a = (j + 1) / tr.length * 0.6; trP.set([x - cx, surf(x, y) + h + BR, y - cy], nt * 3); trC.set([col[0] / 255 * a, col[1] / 255 * a, col[2] / 255 * a], nt * 3); nt++; });
    trG.setDrawRange(0, nt); trG.attributes.position.needsUpdate = true; trG.attributes.color.needsUpdate = true;
    // sparks and rings
    let np = 0; for (const p of S.fx) { if (np >= MAXP) break; const a = p.life / p.max; pP.set([p.x - cx, surf(p.x, p.y) + 6 + (1 - a) * 18, p.y - cy], np * 3); pC.set([p.c[0] / 255 * 2 * a, p.c[1] / 255 * 2 * a, p.c[2] / 255 * 2 * a], np * 3); np++; }
    pG.setDrawRange(0, np); pG.attributes.position.needsUpdate = true; pG.attributes.color.needsUpdate = true;
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], a = r.life / r.max, rad = Math.max(1, r.r1 + (r.r0 - r.r1) * a); m.visible = true; m.position.set(r.x - cx, surf(r.x, r.y) + 1.5, r.y - cy); m.scale.setScalar(rad); m.material.color.copy(lin(r.c, 2)); m.material.opacity = a; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    const fl = S.flash || 0; flashL.intensity = fl * 6; post.bloom.strength = 0.48 + fl * 0.8;
    post.render(dt);
  }
  function camYaw() { return Math.atan2(camera.position.x, camera.position.z); }
  return { ok: true, render, toScreen, toWorld };
}
