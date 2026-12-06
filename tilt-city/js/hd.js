// Tilt City in 3D: the same table built as a model under neon. Glass walls with neon tubes along their tops, pop bumpers with
// lit skirts, slingshots, flippers, drop targets that sink, two highway ramps raised on posts with traffic, a chrome ball,
// the lamps as lit inserts in the playfield, the city's blocks lighting up on the floor district by district.
// The camera stands behind the flippers like a player: steeper on an upright phone so the tall table fits the screen.
import * as THREE from "three";
import * as K from "../../shared/na3d/kit.js";
import { ShaderPass } from "../../shared/na3d/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const TAU = Math.PI * 2;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05021c);
  scene.environment = K.cityEnv(renderer, { intensity: 0.9 });   // what the chrome ball and the metal reflect
  const camera = new THREE.PerspectiveCamera(36, 1, 10, 9000);
  const { TW, BR } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const X = (x) => x - TW / 2, Z = (y) => y - 565;   // table units: x across, the table's y runs toward you (+z), height is y
  const add = (o) => { scene.add(o); return o; };
  const fogOff = (m) => { m.fog = false; return m; };
  const glowMat = (c, op = 1) => fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  const V3 = (x, y, h = 0) => new THREE.Vector3(X(x), h, Z(y));
  const line3 = (pts, h) => { const cp = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(V3(pts[i - 1][0], pts[i - 1][1], h), V3(pts[i][0], pts[i][1], h))); return cp; };
  const tube = (pts, h, r, mat, seg) => new THREE.Mesh(new THREE.TubeGeometry(line3(pts, h), seg || Math.max(2, (pts.length - 1) * 3), r, 8, false), mat);

  // ---------- light ----------
  add(new THREE.HemisphereLight(0x9a88ff, 0x12052a, 0.55));
  const key = add(new THREE.DirectionalLight(0xffffff, 0.8)); key.position.set(-200, 900, 700);
  const flashL = add(new THREE.PointLight(0xff8cf0, 0, 1400, 0)); flashL.position.set(0, 260, Z(500));

  // ---------- the playfield: the Original's floor painted onto the table, repainted when a district lights ----------
  const TS = q === "high" ? 2 : q === "medium" ? 1.6 : 1.2, PADX = 30, PADY = 30, FW = TW + PADX * 2, FH = S.TH + PADY + 50;
  const fc = document.createElement("canvas"); fc.width = Math.round(FW * TS); fc.height = Math.round(FH * TS); const fg = fc.getContext("2d");
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let fkey = "";
  function paint() { fkey = S.fieldKey(); fg.setTransform(1, 0, 0, 1, 0, 0); fg.fillStyle = "#05021a"; fg.fillRect(0, 0, fc.width, fc.height); fg.setTransform(TS, 0, 0, TS, PADX * TS, PADY * TS); S.paintField(fg, true); ftex.needsUpdate = true; }
  paint();
  const field = add(new THREE.Mesh(new THREE.PlaneGeometry(FW, FH).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ftex, emissive: 0xffffff, emissiveMap: ftex, emissiveIntensity: 0.8, roughness: 0.42, metalness: 0.1, envMapIntensity: 0.35 })));
  field.position.set(X(-PADX + FW / 2), 0, Z(-PADY + FH / 2));
  // the cabinet: a body under the table, side rails, the lockdown bar at your end
  const body = new THREE.MeshStandardMaterial({ color: 0x0d0628, roughness: 0.35, metalness: 0.55 });
  const box = (w, h, d, x, y, z, m = body) => { const o = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(x, y, z); return o; };
  box(FW + 40, 80, FH + 30, X(TW / 2), -41, Z(S.TH / 2 + 5));
  box(30, 48, 1190, X(-12), 24, Z(560)); box(30, 48, 1190, X(TW + 12), 24, Z(560));
  box(FW + 40, 30, 26, X(TW / 2), 15, Z(1162));
  const bar = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.4, 1.8) });
  box(594, 3, 3, X(TW / 2), 31, Z(1150), bar);

  // ---------- the walls: glass lit from inside, a neon tube along the top ----------
  const HGT = { rail: 46, guide: 26, mouth: 30, lane: 16, wall: 20, gate: 10 };
  const wallMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  function ribbon(pts, h, c, h0 = 0, lo = [0.015, 0.008, 0.04]) {
    const pos = [], col = [], idx = [], hi = lin(c, 0.5);
    pts.forEach(([x, y], i) => { pos.push(X(x), h0, Z(y), X(x), h0 + h, Z(y)); col.push(...lo, hi.r, hi.g, hi.b); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return new THREE.Mesh(g, wallMat);
  }
  const neonMats = new Map(); const neonMat = (c, k) => { const kk = c.join() + k; if (!neonMats.has(kk)) neonMats.set(kk, new THREE.MeshBasicMaterial({ color: lin(c, k) })); return neonMats.get(kk); };
  for (const v of S.VIS) { const h = HGT[v.k] || 20; add(ribbon(v.pts, h, v.c)); add(tube(v.pts, h, Math.max(1.4, v.w * 0.5), neonMat(v.c, v.k === "gate" ? 1.2 : 1.9))); }
  for (const [x, y] of [[56, 785], [508, 785]]) { const p = add(new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 22, 16), body)); p.position.copy(V3(x, y, 11)); const cap = add(new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 10), neonMat([255, 255, 255], 1.4))); cap.position.copy(V3(x, y, 23)); }

  // ---------- the clubs: pop bumpers ----------
  const label = (txt, w = 256, h = 128, font = "800 56px Jost, sans-serif", col = "#fff") => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = col; g.fillText(txt, w / 2, h / 2 + 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const bumpers = S.BUMPERS.map((B) => { const g = add(new THREE.Group()); g.position.copy(V3(B.x, B.y)); const r = B.r;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 3, r + 5, 8, 40), body); base.position.y = 4; g.add(base);
    const skirt = new THREE.Mesh(new THREE.TorusGeometry(r - 2, 3.2, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(B.c, 2) })); skirt.position.y = 11; g.add(skirt);
    const capM = new THREE.MeshStandardMaterial({ color: lin(B.c, 0.35), emissive: lin(B.c), emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.2 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.8, 12, 40), capM); cap.position.y = 20; g.add(cap);
    const top = new THREE.Mesh(new THREE.CircleGeometry(r * 0.7, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: label(B.name), transparent: true, depthWrite: false })); top.position.y = 26.2; g.add(top);
    const glow = new THREE.Sprite(glowMat(lin(B.c, 1.3), 0.4)); glow.scale.setScalar(r * 5); glow.position.y = 14; g.add(K.liftGlow(glow, { hole: 0.38 }));
    return { B, skirt, cap, capM, glow }; });

  // ---------- the slingshots ----------
  const slings = S.SLINGS.map((sl) => { const [a, b, c] = sl.pts;
    const shape = new THREE.Shape([new THREE.Vector2(a[0], a[1]), new THREE.Vector2(b[0], b[1]), new THREE.Vector2(c[0], c[1])]);
    add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 18, bevelEnabled: false }).rotateX(Math.PI / 2).translate(-TW / 2, 18, -565), new THREE.MeshStandardMaterial({ color: 0x1a0830, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide })));
    add(tube([a, b, c], 18.5, 1.3, neonMat([255, 110, 70], 1.1)));
    const faceM = new THREE.MeshBasicMaterial({ color: lin([255, 77, 109], 1.8) }); add(tube([a, c], 10, 4.2, faceM, 8));
    for (const p of sl.pts) { const o = add(new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 22, 14), body)); o.position.copy(V3(p[0], p[1], 11)); }
    const glow = add(new THREE.Sprite(glowMat(lin([255, 77, 109], 1.6), 0))); glow.scale.set(150, 150, 1); glow.position.copy(V3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 14)); K.liftGlow(glow);
    return { sl, faceM, glow }; });

  // ---------- the flippers ----------
  const flippers = S.FL.map((f) => { const g = add(new THREE.Group()); g.position.copy(V3(f.px, f.py)); const L = f.len;
    const sh = new THREE.Shape(); sh.absarc(0, 0, f.r0, Math.PI / 2, Math.PI * 1.5, false); sh.lineTo(L, -f.r1); sh.absarc(L, 0, f.r1, -Math.PI / 2, Math.PI / 2, false); sh.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 12, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.5, bevelSegments: 2, curveSegments: 16 }).rotateX(Math.PI / 2).translate(0, 15, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.15, emissive: 0x9a9ad8, emissiveIntensity: 0.55, side: THREE.DoubleSide })); g.add(m);
    const rim = sh.getPoints(20).map((p) => [p.x, p.y]); rim.push(rim[0]);
    const rub = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.map(([x, y]) => new THREE.Vector3(x, 8, y)), true), 64, 2.4, 6, true), new THREE.MeshBasicMaterial({ color: lin([0, 229, 255], 1.7) })); g.add(rub);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 4, 14), new THREE.MeshStandardMaterial({ color: 0x3a3470, metalness: 0.7, roughness: 0.3 })); pin.position.y = 18; g.add(pin);
    return { f, g }; });

  // ---------- Harbour's DOCK targets ----------
  const targets = S.DOCK.map((d) => { const front = new THREE.MeshStandardMaterial({ color: 0x0c3a2c, map: label(d.letter, 128, 128, "800 84px Jost, sans-serif", "#04261c"), emissive: lin([61, 255, 176], 0.8), emissiveIntensity: 1, roughness: 0.35 });
    const side = new THREE.MeshStandardMaterial({ color: 0x0c3a2c, emissive: lin([61, 255, 176], 0.5), roughness: 0.35 });
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(28, 22, 8), [side, side, side, side, front, side])); m.position.copy(V3(d.x, d.y, 11)); return { d, m, front, side }; });

  // ---------- the plunger and the spinner ----------
  const PL = S.PL, plTip = add(new THREE.Mesh(new THREE.BoxGeometry(PL.x1 - PL.x0 - 6, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9feeff, emissive: lin([0, 229, 255]), emissiveIntensity: 0.9, roughness: 0.3 })));
  const plRod = add(new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8ccff, metalness: 0.9, roughness: 0.2 })));
  const coils = Array.from({ length: 7 }, () => add(new THREE.Mesh(new THREE.TorusGeometry(8, 1.3, 6, 18), new THREE.MeshStandardMaterial({ color: 0xa8b0ff, metalness: 0.9, roughness: 0.25 }))));
  const SP = S.SPIN, spin = add(new THREE.Group()); spin.position.copy(V3((SP.x0 + SP.x1) / 2, SP.y, 14));
  const blade = new THREE.Mesh(new THREE.BoxGeometry(SP.x1 - SP.x0 - 4, 14, 1.6), new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: lin([255, 138, 26]), emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 })); spin.add(blade);
  for (const x of [SP.x0 - 2, SP.x1 + 2]) { const o = add(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 22, 10), body)); o.position.copy(V3(x, SP.y, 11)); }

  // ---------- City Hall: the scoop, a beacon when it's the shot to make ----------
  const hole = add(new THREE.Mesh(new THREE.CircleGeometry(17, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000 }))); hole.position.copy(V3(S.HALL.x, S.HALL.y, 0.5));
  const beacon = add(K.beam(0xffd23f, 520, 46, 0.35)); beacon.rotation.x = Math.PI; beacon.position.copy(V3(S.HALL.x, S.HALL.y, 0)); beacon.visible = false;
  const subway = add(new THREE.Sprite(glowMat(lin([255, 210, 63], 2), 1))); subway.scale.setScalar(56); subway.visible = false; K.liftGlow(subway);

  // ---------- the highway ramps, raised on posts, with traffic ----------
  const ramps = S.RAMPS.map((R) => { const P = R.path, d = S.DIST[R.d], n = P.n, hh = (i) => P.h(Math.min(P.len, i * P.step));
    const pos = [], idx = []; for (let i = 0; i < n; i++) { const h = hh(i) + 1; pos.push(X(P.lx[i]), h, Z(P.ly[i]), X(P.rx[i]), h, Z(P.ry[i])); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); dg.setIndex(idx); dg.computeVertexNormals();
    add(new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x0b0628, roughness: 0.35, metalness: 0.5, transparent: true, opacity: 0.84, side: THREE.DoubleSide, depthWrite: false })));
    const edge = (ex, ey, lift) => Array.from({ length: n }, (_, i) => new THREE.Vector3(X(ex[i]), hh(i) + lift, Z(ey[i])));
    const railM = new THREE.MeshBasicMaterial({ color: lin(d.C, 1.6) });
    for (const [ex, ey] of [[P.lx, P.ly], [P.rx, P.ry]]) { add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge(ex, ey, 9)), n * 2, 2, 6, false), railM));
      const lo = edge(ex, ey, 1), hi2 = edge(ex, ey, 9), p2 = [], c2 = [], i2 = [], cl = lin(d.C, 0.35);
      for (let i = 0; i < n; i++) { p2.push(lo[i].x, lo[i].y, lo[i].z, hi2[i].x, hi2[i].y, hi2[i].z); c2.push(0.02, 0.01, 0.05, cl.r, cl.g, cl.b); if (i) { const a = (i - 1) * 2; i2.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(p2, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(c2, 3)); sg.setIndex(i2); add(new THREE.Mesh(sg, wallMat)); }
    for (let i = 10; i < n - 6; i += 16) { const h = hh(i); if (h < 14) continue; const o = add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, h, 8), body)); o.position.set(X(P.x[i]), h / 2, Z(P.y[i])); }
    const NT = 10, tp = new Float32Array(NT * 3), tcol = new Float32Array(NT * 3), tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute("color", new THREE.BufferAttribute(tcol, 3));
    for (let i = 0; i < NT; i++) { const head = i < NT / 2; tcol.set(head ? [2, 1.9, 1.5] : [2.2, 0.25, 0.35], i * 3); }
    const traffic = add(new THREE.Points(tg, fogOff(new THREE.PointsMaterial({ size: 9, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); traffic.frustumCulled = false;
    return { R, P, d, railM, tp, tg, hh }; });

  // ---------- the lamps: lit inserts in the playfield ----------
  const shapeTex = new Map();
  function lampTex(l) {
    const k = l.k === "letter" ? "L" + l.txt : l.k; if (shapeTex.has(k)) return shapeTex.get(k);
    const N = 128, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), u = N / 3;   // the lamp's radius is u pixels; the plane is three radii wide
    g.translate(N / 2, N / 2); g.fillStyle = g.strokeStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = N * 0.07; g.textAlign = "center"; g.textBaseline = "middle";
    if (l.k === "dot") { g.beginPath(); g.arc(0, 0, u, 0, TAU); g.fill(); }
    else if (l.k === "letter") { g.font = `400 ${u * 1.9}px Audiowide, "Arial Black", sans-serif`; g.fillText(l.txt, 0, u * 0.08); }
    else if (l.k === "arrow") { g.beginPath(); [[0, -1], [0.85, 0.1], [0.4, 0.1], [0.4, 0.75], [-0.4, 0.75], [-0.4, 0.1], [-0.85, 0.1]].forEach(([x, y], i) => (i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u))); g.closePath(); g.fill(); }
    else if (l.k === "ring") { g.lineWidth = u * 0.14; g.beginPath(); g.arc(0, 0, u * 0.92, 0, TAU); g.stroke(); }
    else if (l.k === "save") { g.lineWidth = u * 0.1; g.beginPath(); g.roundRect(-1.45 * u, -0.6 * u, 2.9 * u, 1.2 * u, 0.6 * u); g.stroke(); g.font = `800 ${u * 0.7}px Jost, sans-serif`; g.fillText("SAVE", 0, u * 0.05); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; shapeTex.set(k, t); return t;
  }
  const lampGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lamps = new Map(), glowPool = [];
  function lampMesh(l) { const k = l.k + ":" + l.x + ":" + l.y; let o = lamps.get(k); if (o) return o;
    const m = add(new THREE.Mesh(lampGeo, fogOff(new THREE.MeshBasicMaterial({ map: lampTex(l), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))));
    m.position.copy(V3(l.x, l.y, l.k === "ring" ? 0.9 : 0.6)); m.scale.set(l.r * 3, 1, l.r * 3); m.rotation.y = -(l.a || 0); o = { m }; lamps.set(k, o); return o; }
  // fonts arrive after the first paint: paint the floor and the letters again once they're in
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { paint(); for (const [k, t] of shapeTex) if (k[0] === "L") { t.dispose(); shapeTex.delete(k); } for (const [k, o] of lamps) if (k.startsWith("letter")) { scene.remove(o.m); lamps.delete(k); } }).catch(() => {});

  // ---------- the ball(s) ----------
  const ballGeo = new THREE.SphereGeometry(BR, 32, 22), ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.08, envMapIntensity: 1.5, emissive: 0x2a2850, emissiveIntensity: 0.6 });
  const shadowGeo = new THREE.PlaneGeometry(BR * 2.8, BR * 2.8).rotateX(-Math.PI / 2), shadowMat = K.blobMaterial(0.75);
  const balls = Array.from({ length: 6 }, () => { const m = add(new THREE.Mesh(ballGeo, ballMat)); const glow = add(new THREE.Sprite(glowMat(new THREE.Color(0.5, 0.55, 0.9), 0.5))); glow.scale.setScalar(BR * 4.5); K.liftGlow(glow, { hole: 0.42 });
    const sh = add(new THREE.Mesh(shadowGeo, shadowMat)); m.visible = glow.visible = sh.visible = false; return { m, glow, sh }; });
  const TRN = 6 * 9, trP = new Float32Array(TRN * 3), trC = new Float32Array(TRN * 3), trG = new THREE.BufferGeometry();
  trG.setAttribute("position", new THREE.BufferAttribute(trP, 3).setUsage(THREE.DynamicDrawUsage)); trG.setAttribute("color", new THREE.BufferAttribute(trC, 3).setUsage(THREE.DynamicDrawUsage));
  const trail = add(new THREE.Points(trG, fogOff(new THREE.PointsMaterial({ size: BR * 1.7, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); trail.frustumCulled = false;

  // ---------- sparks and rings ----------
  const MAXP = 300, pP = new Float32Array(MAXP * 3), pC = new Float32Array(MAXP * 3), pG = new THREE.BufferGeometry();
  pG.setAttribute("position", new THREE.BufferAttribute(pP, 3).setUsage(THREE.DynamicDrawUsage)); pG.setAttribute("color", new THREE.BufferAttribute(pC, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = add(new THREE.Points(pG, fogOff(new THREE.PointsMaterial({ size: 8, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); sparks.frustumCulled = false;
  const ringPool = Array.from({ length: 12 }, () => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); m.visible = false; return m; });

  // ---------- the stars ----------
  { const n = 500, p = new Float32Array(n * 3); let sd = 9; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { const a = r() * TAU, e = 0.08 + r() * 1.2, d = 3800; p.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d - 300, Math.sin(a) * Math.cos(e) * d - 1200], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); add(new THREE.Points(g, fogOff(new THREE.PointsMaterial({ size: 2.2, color: 0xd8d0ff, sizeAttenuation: false, transparent: true, opacity: 0.8 })))); }

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.55, 0.3, 0.9], vignette: 0.7, grain: 0.016 });
  const neon = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0); float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- the camera: behind the flippers, the whole table in view between the score and the panels ----------
  let W = 0, H = 0, key2 = ""; const look = new THREE.Vector3(), cam0 = new THREE.Vector3(), V = new THREE.Vector3();
  const NEAR = [[-24, 1175, 30], [624, 1175, 30], [-24, 1175, 0], [624, 1175, 0]], FAR = [[-24, -20, 46], [624, -20, 46], [303, 5, 46]], MIDP = [[-24, 560, 48], [624, 560, 48]];
  function fit() {
    const w = innerWidth, h = innerHeight, L = S.LAY, k = [w, h, L.panels, Math.round(L.left), Math.round(L.right), Math.round(L.top)].join();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (k === key2) return; key2 = k;
    camera.aspect = W / H; camera.clearViewOffset(); camera.updateProjectionMatrix();
    const upright = W / H < 0.9, top = 1 - 2 * (upright ? L.top + 2 : 8) / H, bot = -1 + 2 * (upright ? 4 : 6) / H;
    const pitch = THREE.MathUtils.degToRad(upright ? 64 : H < 520 ? 34 : W / H > 1.9 ? 42 : 47), dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)); look.set(0, 0, 60);
    const xl = L.panels ? L.left / W * 2 - 1 : -0.97, xr = L.panels ? L.right / W * 2 - 1 : 0.97;
    const ext = (pts) => { let y0 = 9, y1 = -9, x0 = 9, x1 = -9; for (const [x, y, hh] of pts) { V.set(X(x), hh, Z(y)).project(camera); y0 = Math.min(y0, V.y); y1 = Math.max(y1, V.y); x0 = Math.min(x0, V.x); x1 = Math.max(x1, V.x); } return { y0, y1, x0, x1 }; };
    const fits = () => { camera.updateMatrixWorld(); const a = ext([...NEAR, ...FAR, ...MIDP]), f = ext([...FAR, ...MIDP]); return a.x0 >= -0.97 && a.x1 <= 0.97 && f.x0 >= xl && f.x1 <= xr && a.y1 - a.y0 <= top - bot; };
    let lo = 200, hi = 14000; for (let i = 0; i < 34; i++) { const d = (lo + hi) / 2; camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); if (fits()) hi = d; else lo = d; }
    camera.position.copy(look).addScaledVector(dir, hi); camera.lookAt(look); cam0.copy(camera.position); camera.near = Math.max(10, hi * 0.15); camera.far = hi * 8; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const e = ext([...NEAR, ...FAR]); camera.setViewOffset(W, H, 0, Math.round(((top + bot) / 2 - (e.y0 + e.y1) / 2) * H / 2), W, H); camera.updateProjectionMatrix();   // a lens shift centres it in the band
  }
  function toScreen(x, y, h = 0) { fit(); V.set(X(x), h, Z(y)).project(camera); return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H }; }

  // ---------- a frame ----------
  function render(dt, shake) {
    fit(); const t = S.t, menu = S.state === "menu";
    if (S.fieldKey() !== fkey) paint();
    camera.position.copy(cam0); if (shake) { camera.position.x -= shake.sx * 0.9; camera.position.z -= shake.sy * 0.9; }
    // bumpers, slings, flippers, targets
    for (const o of bumpers) { const f = o.B.flash; o.skirt.material.color.copy(lin(o.B.c, 1.6 + f * 2.4)); o.capM.emissiveIntensity = 0.6 + f * 1.6; o.cap.position.y = 20 - f * 3; o.glow.material.opacity = 0.3 + f * 0.7; }
    for (const o of slings) { const f = o.sl.flash; o.faceM.color.copy(lin([255, 77, 109], 1.6 + f * 2.6)); o.glow.material.opacity = f * 0.8; }
    for (const o of flippers) o.g.rotation.y = -o.f.ang;
    for (const o of targets) { const d = o.d, k = d.drop; o.m.visible = k < 0.98; o.m.position.y = 11 - k * 24; o.front.emissiveIntensity = 1 + d.flash * 1.5; }
    // the plunger: drawn back by the pull, kicking forward at a launch
    const tipY = PL.y + S.pull * 40 - S.plungeAnim * 10 * Math.sin(S.plungeAnim * 9), cx = (PL.x0 + PL.x1) / 2;
    plTip.position.copy(V3(cx, tipY + 4, 9)); plRod.position.copy(V3(cx, (tipY + 1130) / 2, 9)); plRod.scale.z = Math.max(1, 1130 - tipY);
    coils.forEach((c, i) => c.position.copy(V3(cx, tipY + 14 + i * (1108 - tipY - 14) / 6, 9)));
    spin.rotation.x = SP.a;
    // City Hall: the beacon when it starts City Fever or pays the super jackpot; the light running up the subway while it holds a ball
    beacon.visible = !menu && (S.feverReady || S.superLit); if (beacon.visible) { beacon.material.uniforms.s.value = 0.3 + 0.18 * Math.sin(t * 6); beacon.material.uniforms.col.value.set(S.superLit ? 0xffffff : 0xffd23f); }
    let holding = null; for (const b of S.balls) if (b.mode === "hold") holding = b;
    subway.visible = !!holding && holding.holdT > 0.25;
    if (subway.visible) { const u = Math.min(1, (holding.holdT - 0.25) / (holding.holdFor - 0.25)); subway.position.copy(V3(S.HALL.x, S.HALL.y + (S.HALL.ey - S.HALL.y) * u, 6)); }
    // ramps: lit districts light their rails; traffic runs both ways
    for (const o of ramps) { const P = o.P, lit = o.d.lit; o.railM.color.copy(lin(o.d.C, lit ? 2.3 : 1.25));
      for (let i = 0; i < 10; i++) { const head = i < 5, s = head ? (t * 110 + i * P.len / 5) % P.len : P.len - ((t * 95 + (i - 5) * P.len / 5 + 40) % P.len), j = Math.min(P.n - 1, Math.round(s / P.step)), side = head ? 7 : -7;
        o.tp.set([X(P.x[j] + P.ty[j] * side), o.hh(j) + 4, Z(P.y[j] - P.tx[j] * side)], i * 3); }
      o.tg.attributes.position.needsUpdate = true; }
    // lamps
    const list = S.lampList(), seen = new Set();
    list.forEach((l, idx) => { const o = lampMesh(l); seen.add(o); const on = menu ? 0.5 + 0.5 * Math.sin(t * 5 - idx * 0.55) : l.on; o.m.visible = true; o.m.material.color.copy(lin(l.c, 0.32 + 2.3 * on)); });
    for (const o of lamps.values()) if (!seen.has(o)) o.m.visible = false;
    // balls, their shadows and trails
    let nt = 0, bi = 0;
    for (const b of S.balls) { if (bi >= balls.length) break; const o = balls[bi];
      if (b.mode === "hold") { if (b.holdT < 0.3) { const k = 1 - b.holdT / 0.3; o.m.visible = o.glow.visible = true; o.sh.visible = false; o.m.position.copy(V3(b.x, b.y, BR * k - BR * (1 - k))); o.m.scale.setScalar(Math.max(0.05, k)); o.glow.position.copy(o.m.position); bi++; } continue; }
      o.m.visible = o.glow.visible = o.sh.visible = true; o.m.scale.setScalar(1); const h = b.h || 0;
      o.m.position.copy(V3(b.x, b.y, h + BR)); o.glow.position.copy(o.m.position); o.sh.position.copy(V3(b.x + h * 0.15, b.y + h * 0.1, h > 1 ? 0.4 : h + 0.4));
      b.trail.forEach(([x, y, hh], j) => { if (nt >= TRN) return; const a = (j + 1) / b.trail.length * 0.8; trP.set([X(x), hh + BR, Z(y)], nt * 3); trC.set([0.45 * a, 0.55 * a, 1.1 * a], nt * 3); nt++; });
      bi++; }
    for (let i = bi; i < balls.length; i++) { const o = balls[i]; o.m.visible = o.glow.visible = o.sh.visible = false; }
    trG.setDrawRange(0, nt); trG.attributes.position.needsUpdate = true; trG.attributes.color.needsUpdate = true;
    // sparks and rings
    let np = 0; for (const p of S.fx) { if (np >= MAXP) break; const a = p.life / p.max; pP.set([X(p.x), 10 + (1 - a) * 16, Z(p.y)], np * 3); pC.set([p.c[0] / 255 * 2.2 * a, p.c[1] / 255 * 2.2 * a, p.c[2] / 255 * 2.2 * a], np * 3); np++; }
    pG.setDrawRange(0, np); pG.attributes.position.needsUpdate = true; pG.attributes.color.needsUpdate = true;
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], a = r.life / r.max; m.visible = true; m.position.copy(V3(r.x, r.y, 3)); m.scale.setScalar(Math.max(1, r.r1 + (r.r0 - r.r1) * a)); m.material.color.copy(lin(r.c, 2.2)); m.material.opacity = a; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    flashL.intensity = (S.flash || 0) * 5; post.bloom.strength = 0.55 + (S.flash || 0) * 0.7 + (S.fever ? 0.12 : 0);
    post.render(dt);
  }
  return { ok: true, render, toScreen };
}
