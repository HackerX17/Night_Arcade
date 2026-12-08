// Polarity Run in 3D: the corridor seen from just behind the runner, rushing at you. The floor and the ceiling are thick
// slabs with neon running edges in their own colours (magenta below, cyan above), lit by the runner, and arches in the
// zone's colour pulse with the music. The course is the Original's own (spikes, gaps, pylons, gates, flip pads, sparks,
// power-ups), rebuilt from its list every frame; outside, the corridor crosses a city at night. Everything is placed
// relative to the runner (a floating origin), so a run of any length stays exact.
import * as THREE from "three";
import * as K from "../../../shared/na3d/kit.js";

const WD = 150, HW = WD / 2, RIB = 160, LAT = 7, FOGN = 650, FOGF = 2900, PERIOD = 1920, SB = 170;
const MAXSPK = 1400, MAXSEG = 40, MAXPY = 16, MAXSP = 160, MAXPT = 1000, MAXLN = 220, MAXB = 120, MAXRIB = 140;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const sm = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const hot = (c, k = 0.5) => mixc(c, [255, 255, 255], k);
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05020f); scene.fog = new THREE.Fog(0x05020f, FOGN, FOGF);
  const camera = new THREE.PerspectiveCamera(50, 1, 4, 12000);
  scene.add(new THREE.HemisphereLight(0xd0c4ff, 0x220a40, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(0.5, 0.9, 1); scene.add(key);
  const { CH, SLAB, SPK, PAD_W, POL, HAZ, AMB, LIME, GOLD, MINT, PWC } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const setLin = (col, c, k = 1) => col.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const L8 = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; L8[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const lr = (c) => L8[clamp(c[0] | 0, 0, 255)], lg = (c) => L8[clamp(c[1] | 0, 0, 255)], lb = (c) => L8[clamp(c[2] | 0, 0, 255)];
  const add = (o, p = scene) => { p.add(o); return o; };
  const soft = K.softTexture();
  const canvasTex = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

  // ---------- shaders: the shared uniforms (fog, the zone's colour, the beat, the runner's light) ----------
  const U = { uFog: { value: new THREE.Color() }, uFogN: { value: FOGN }, uFogF: { value: FOGF }, uO: { value: 0 }, uT: { value: 0 }, uPulse: { value: 0 },
    uAcc: { value: new THREE.Color() }, uRun: { value: new THREE.Vector3() }, uRunC: { value: new THREE.Color() } };
  const HEAD = "uniform vec3 uFog, uAcc, uRun, uRunC; uniform float uFogN, uFogF, uO, uT, uPulse;\nvec3 fogIt(vec3 c, float d){ return mix(c, uFog, smoothstep(uFogN, uFogF, d)); }\n";
  const mat = (vs, fs, uni = {}, opt = {}) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({}, U, uni), vertexShader: HEAD + vs, fragmentShader: HEAD + fs }, opt));
  const IVS = (decl = "", body = "") => `${decl}
    varying vec3 vW, vObj, vN, vSize; varying float vD;
    void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vObj = position;
      vN = normalize(mat3(instanceMatrix) * normal); vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; ${body} }`;
  const IFS = "varying vec3 vW, vObj, vN, vSize; varying float vD;\n";
  const inst = (geo, m, n) => { const o = add(new THREE.InstancedMesh(geo, m, n)); o.count = 0; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const iattr = (o, name, size) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * size), size); at.setUsage(THREE.DynamicDrawUsage); o.geometry.setAttribute(name, at); return at; };
  const put = (o, i, sx, sy, sz, x, y, z, flip = false) => { const a = o.instanceMatrix.array, k = i * 16;   // scale, then (flip: half a turn about x), then move
    a[k] = sx; a[k + 1] = 0; a[k + 2] = 0; a[k + 3] = 0; a[k + 4] = 0; a[k + 5] = flip ? -sy : sy; a[k + 6] = 0; a[k + 7] = 0;
    a[k + 8] = 0; a[k + 9] = 0; a[k + 10] = flip ? -sz : sz; a[k + 11] = 0; a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; a[k + 15] = 1; };
  const putY = (o, i, sx, sy, sz, x, y, z, r) => { const a = o.instanceMatrix.array, k = i * 16, c = Math.cos(r), s = Math.sin(r);   // turned about y
    a[k] = c * sx; a[k + 1] = 0; a[k + 2] = -s * sx; a[k + 3] = 0; a[k + 4] = 0; a[k + 5] = sy; a[k + 6] = 0; a[k + 7] = 0;
    a[k + 8] = s * sz; a[k + 9] = 0; a[k + 10] = c * sz; a[k + 11] = 0; a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; a[k + 15] = 1; };
  const done = (o, n, ...attrs) => { o.count = n; o.instanceMatrix.needsUpdate = true; for (const a of attrs) a.needsUpdate = true; };
  const BOX = new THREE.BoxGeometry(1, 1, 1);

  // ---------- the sky: stars, and the glow at the far end of the corridor ----------
  const stars = (() => { const n = 700, p = new Float32Array(n * 3); let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { const u = r() * TAU, v = Math.acos(1 - r() * 1.4), R0 = 9000; p.set([Math.sin(v) * Math.cos(u) * R0, Math.cos(v) * R0, Math.sin(v) * Math.sin(u) * R0], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const o = add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd7deff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false })));
    o.frustumCulled = false; o.renderOrder = -10; return o; })();
  const horizon = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false })));
  horizon.scale.set(3600, 2400, 1); horizon.renderOrder = -5;

  // ---------- the city below and beside the corridor: towers with lit windows and neon roof lines ----------
  const bld = inst(BOX, mat(IVS("attribute float aSeed; varying float vSeed;", "vSeed = aSeed;"), IFS + `uniform vec3 uWin1, uWin2; varying float vSeed;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 n = abs(vN), base = vec3(0.010, 0.007, 0.026);
      if (n.y > 0.5) { gl_FragColor = vec4(fogIt(base + uAcc * 0.03, vD), 1.0); return; }
      vec2 fp = vec2(n.x > 0.5 ? vObj.z * vSize.z : vObj.x * vSize.x, vW.y), qq = fp / vec2(16.0, 22.0), cell = floor(qq), f = fract(qq);
      float h = h21(cell + vSeed * 31.7), h2 = fract(h * 91.7 + vSeed * 3.1);
      float lit = step(h, 0.3 + 0.25 * vSeed), win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.76);
      vec3 wc = h2 < 0.62 ? uWin1 : (h2 < 0.9 ? uWin2 : uAcc);
      float lod = clamp(max(fwidth(qq.x), fwidth(qq.y)) * 1.6 - 0.35, 0.0, 1.0);
      vec3 c = base + wc * mix(lit * win * (0.45 + 0.8 * fract(h * 17.0)), (0.3 + 0.25 * vSeed) * 0.3, lod);
      float dt = (0.5 - vObj.y) * vSize.y; c += uAcc * 1.3 * (1.0 - smoothstep(1.5, 3.5, dt));
      gl_FragColor = vec4(fogIt(c, vD), 1.0); }`, { uWin1: { value: lin([255, 168, 90], 0.9) }, uWin2: { value: lin([150, 190, 255], 0.8) } }), MAXB);
  const bSeed = iattr(bld, "aSeed", 1);

  // ---------- the corridor: arches, and the floor and ceiling slabs (cut where there are gaps) ----------
  const ribM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const ribs = inst(BOX, ribM, MAXRIB);
  const slabU = { uBase: { value: new THREE.Color() }, uP0: { value: lin(POL[0]) }, uP1: { value: lin(POL[1]) }, uOn0: { value: 1 }, uOn1: { value: 0.5 }, uAmb: { value: lin(AMB) } };
  const slabs = inst(BOX, mat(IVS("attribute vec2 aGap; varying vec2 vGap;", "vGap = aGap;"), IFS + `uniform vec3 uBase, uP0, uP1, uAmb; uniform float uOn0, uOn1; varying vec2 vGap;
    void main(){
      bool top = vW.y > ${CH / 2}.0; vec3 pc = top ? uP1 : uP0; float on = top ? uOn1 : uOn0, gx = uO - vW.z;
      vec3 c = uBase * 0.3;
      if (top ? vN.y < -0.5 : vN.y > 0.5) {   // the running surface
        float lat = vW.x, e = ${HW}.0 - abs(lat), ax = fwidth(gx) + 1e-3, al = fwidth(lat) + 1e-3;
        c = uBase * (0.75 + 0.45 * (1.0 - abs(lat) / ${HW}.0));
        float pu = abs(fract(gx / 64.0) - 0.5) * 64.0;
        c += uAcc * 0.22 * smoothstep(31.0 - 2.0 * ax, 31.6, pu);
        c += uAcc * 0.1 * (1.0 - smoothstep(0.5, 0.5 + 2.0 * al, abs(abs(lat) - 28.0)));
        c += uAcc * 0.35 * step(mod(gx, 60.0), 22.0) * (1.0 - smoothstep(0.8, 0.8 + 2.0 * al, abs(lat)));
        float lu = abs(mod(gx, 64.0) - 32.0);
        c += uAcc * (0.6 + 1.4 * uPulse) * (1.0 - smoothstep(3.5, 3.5 + 2.0 * ax, lu)) * (1.0 - smoothstep(1.6, 1.6 + 2.0 * al, abs(e - 11.0)));
        c += pc * on * (2.2 * (1.0 - smoothstep(1.8, 1.8 + 2.0 * al, e)) + 0.28 * exp(-e / 8.0));
        float ds = (0.5 - vObj.z) * vSize.z, de = (0.5 + vObj.z) * vSize.z, dg = min(vGap.x > 0.5 ? ds : 1e4, vGap.y > 0.5 ? de : 1e4);
        if (dg < 32.0) { float st = step(0.5, fract((dg + abs(lat) * 0.6) / 12.0)); c = mix(c, uAmb * 0.7, 0.85 * st * (1.0 - smoothstep(26.0, 32.0, dg))); c += uAmb * 1.6 * exp(-dg / 2.5); }
        float rd = length(vW - uRun); c += uRunC * (0.35 * exp(-rd / 30.0) + 0.05 * exp(-rd / 110.0));
      } else if (vN.z > 0.5 && vGap.x > 0.5) {   // the far side of a gap, lit amber
        float h = top ? vW.y - ${CH}.0 : -vW.y;   // depth below the running surface: a hot lip, then a dark red drop
        c = uAmb * 1.8 * exp(-h / 2.0) + vec3(0.55, 0.06, 0.02) * 0.45 * exp(-h / 12.0) + vec3(0.03, 0.004, 0.01);
      }
      gl_FragColor = vec4(fogIt(c, vD), 1.0); }`, slabU), MAXSEG);
  const sGap = iattr(slabs, "aGap", 2);
  const gapPool = Array.from({ length: 8 }, () => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: lin(HAZ, 1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); m.visible = false; return m; });

  // ---------- the hazards: rows of spikes, pylons ----------
  const spG = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).toNonIndexed(); spG.rotateY(Math.PI / 4); spG.translate(0, 0.5, 0); spG.computeVertexNormals();
  const spikes = inst(spG, mat(IVS("varying float vH;", "vH = position.y;"), IFS + `uniform vec3 uHaz; varying float vH;
    void main(){ float k = clamp(vH, 0.0, 1.0), l = 0.32 + 0.68 * max(dot(normalize(vN), normalize(vec3(0.35, 0.5, 1.0))), 0.0);
      vec3 c = mix(vec3(0.1, 0.006, 0.012), uHaz * 0.85, k * k) * l + uHaz * 1.3 * smoothstep(0.76, 1.0, k) + vec3(1.0, 0.92, 0.85) * 1.2 * smoothstep(0.94, 1.0, k) + uHaz * 0.8 * (1.0 - smoothstep(0.0, 0.1, k));
      gl_FragColor = vec4(fogIt(c, vD), 1.0); }`, { uHaz: { value: lin(HAZ) } }), MAXSPK);
  const pylons = inst(BOX, mat(IVS("attribute float aTip; varying float vTip;", "vTip = aTip;"), IFS + `uniform vec3 uHaz, uAmb; varying float vTip;
    void main(){ vec3 n = abs(vN); vec2 fp, fs;
      if (n.x > 0.5) { fp = vObj.zy; fs = vSize.zy; } else if (n.y > 0.5) { fp = vObj.xz; fs = vSize.xz; } else { fp = vObj.xy; fs = vSize.xy; }
      vec2 de = (0.5 - abs(fp)) * fs, wp = fp * fs; float e = min(de.x, de.y), dt = (0.5 - vObj.y * vTip) * vSize.y, st = step(0.55, fract((wp.x + wp.y) / 13.0));
      vec3 c = vec3(0.07, 0.008, 0.024) * (n.z > 0.5 ? 1.0 : 0.6) + uAmb * 0.18 * st;
      c += uHaz * (1.6 * (1.0 - smoothstep(1.2, 2.6, e)) + 0.2 * exp(-e / 6.0));
      c += uHaz * (1.0 + 0.4 * sin(uT * 9.0)) * (1.0 - smoothstep(2.0, 5.0, dt)) + vec3(1.0, 0.9, 0.8) * 0.6 * (1.0 - smoothstep(0.0, 1.5, dt));
      gl_FragColor = vec4(fogIt(c, vD), 1.0); }`, { uHaz: { value: lin(HAZ) }, uAmb: { value: lin(AMB) } }), MAXPY);
  const pTip = iattr(pylons, "aTip", 1);

  // ---------- gates: a curtain of light in its colour, chevrons pointing to the side that colour falls to ----------
  const gateVS = "varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }";
  const gateFS = `uniform vec3 uC; uniform float uDir, uX; varying vec2 vUv; varying float vD;
    void main(){ float y = vUv.y, cx = abs(vUv.x - 0.5), a = 0.07 + 0.06 * (1.0 - cx * 2.0);
      float sy = fract(uT * 1.4 + uX * 0.0031), scan = uDir < 0.0 ? 1.0 - sy : sy;
      a += 0.3 * exp(-abs(y - scan) * 30.0) + 0.05 * step(0.5, fract(y * 30.0 - uT * 3.0 * uDir));
      for (int k = 0; k < 3; k++) { float ph = fract(uT * 1.4 + float(k) / 3.0), yc = 0.5 - uDir * 0.18 + uDir * ph * 0.36, ly = yc - uDir * cx * 0.95;
        a += 1.1 * sin(ph * 3.14159) * (1.0 - smoothstep(0.007, 0.016, abs(y - ly))) * (1.0 - smoothstep(0.13, 0.15, cx)); }
      a += 0.9 * (1.0 - smoothstep(0.0, 0.012, 0.5 - cx));
      gl_FragColor = vec4(uC * a * (1.0 - smoothstep(uFogN, uFogF, vD)), 1.0); }`;
  const fieldG = new THREE.PlaneGeometry(WD, CH), barG = new THREE.BoxGeometry(WD + 4, 4, 12), postG = new THREE.BoxGeometry(4, CH, 12);
  const gatePool = Array.from({ length: 8 }, () => {
    const g = add(new THREE.Group()), fm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const field = add(new THREE.Mesh(fieldG, mat(gateVS, gateFS, { uC: { value: new THREE.Color() }, uDir: { value: 1 }, uX: { value: 0 } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), g);
    field.position.y = CH / 2;
    [[0, 2, barG], [0, CH - 2, barG], [-HW - 2, CH / 2, postG], [HW + 2, CH / 2, postG]].forEach(([x, y, geo]) => add(new THREE.Mesh(geo, fm), g).position.set(x, y, 0));
    g.visible = false; return { g, field, fm };
  });

  // ---------- flip pads: a lime plate, a column of light, chevrons rising off it ----------
  const chevTex = canvasTex(128, 48, (g) => { g.strokeStyle = "#fff"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(14, 40); g.lineTo(64, 10); g.lineTo(114, 40); g.stroke(); });
  const gradTex = canvasTex(4, 128, (g) => { const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); });
  const plateG = new THREE.BoxGeometry(WD, 2.5, PAD_W), colG = new THREE.PlaneGeometry(WD, 54), chevG = new THREE.PlaneGeometry(40, 15);
  const addMat = (map) => new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const padPool = Array.from({ length: 6 }, () => {
    const g = add(new THREE.Group()), pm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const plate = add(new THREE.Mesh(plateG, pm), g), col = add(new THREE.Mesh(colG, addMat(gradTex)), g), chev = [0, 1, 2].map(() => add(new THREE.Mesh(chevG, addMat(chevTex)), g));
    g.visible = false; return { g, plate, col, chev, pm };
  });

  // ---------- sparks and power-ups ----------
  const sparks = inst(new THREE.OctahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: lin(GOLD), emissive: lin(GOLD, 0.35), flatShading: true }), MAXSP);
  const icon = (k) => canvasTex(128, 128, (g) => {
    const c = PWC[k], X = 64, Y = 64, r = 50, u = r / 12;
    g.fillStyle = "rgba(8,4,28,.94)"; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); g.strokeStyle = css(hot(c, 0.3)); g.lineWidth = 7; g.stroke();
    g.strokeStyle = g.fillStyle = css(hot(c, 0.55)); g.lineWidth = 7; g.lineJoin = g.lineCap = "round"; g.beginPath();
    if (k === "shield") { g.moveTo(X, Y - 7 * u); g.lineTo(X + 6 * u, Y - 4 * u); g.lineTo(X + 5 * u, Y + 2 * u); g.lineTo(X, Y + 7 * u); g.lineTo(X - 5 * u, Y + 2 * u); g.lineTo(X - 6 * u, Y - 4 * u); g.closePath(); g.stroke(); }
    else if (k === "magnet") { g.lineWidth = 3 * u; g.arc(X, Y + u, 4.5 * u, 0, Math.PI); g.moveTo(X - 4.5 * u, Y + u); g.lineTo(X - 4.5 * u, Y - 6 * u); g.moveTo(X + 4.5 * u, Y + u); g.lineTo(X + 4.5 * u, Y - 6 * u); g.stroke(); }
    else { g.moveTo(X, Y - 7 * u); g.lineTo(X + 7 * u, Y + 5 * u); g.lineTo(X - 7 * u, Y + 5 * u); g.closePath(); g.stroke(); g.globalAlpha = 0.5; g.fill(); }
  });
  const pwMat = {}; for (const k of ["shield", "magnet", "prism"]) pwMat[k] = new THREE.SpriteMaterial({ map: icon(k), transparent: true, depthWrite: false });
  const pwPool = Array.from({ length: 5 }, () => { const s = add(new THREE.Sprite(pwMat.shield)); s.visible = false; return s; });

  // ---------- the runner: neon limbs posed like the Original's, rolling over as gravity flips ----------
  const runner = add(new THREE.Group()), roll = add(new THREE.Group(), runner), body = add(new THREE.Group(), roll);
  const mFront = new THREE.MeshLambertMaterial({ color: 0xffffff }), mBack = new THREE.MeshLambertMaterial({ color: 0xffffff });
  runner.scale.setScalar(1.3); body.position.y = 0.3 * 15 / 1.3;   // a little larger than the Original's, feet still on the surface
  const limb = (r, len, m) => add(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m), body);
  const thR = limb(1.8, 8, mFront), shR = limb(1.55, 8, mFront), thL = limb(1.8, 8, mBack), shL = limb(1.55, 8, mBack);
  const uaR = limb(1.35, 6, mFront), faR = limb(1.2, 5.5, mFront), uaL = limb(1.35, 6, mBack), faL = limb(1.2, 5.5, mBack), torso = limb(2.7, 7.4, mFront);
  const head = add(new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), mFront), body);
  const UP = new THREE.Vector3(0, 1, 0), Va = new THREE.Vector3(), Vb = new THREE.Vector3(), Vd = new THREE.Vector3();
  const segTo = (m, a, b, l) => { Va.set(l, a[1], -a[0]); Vb.set(l, b[1], -b[0]); m.position.copy(Va).add(Vb).multiplyScalar(0.5); Vd.copy(Vb).sub(Va).normalize(); m.quaternion.setFromUnitVectors(UP, Vd); };
  function poseFigure(ph, tk) {   // the Original's figure (drawFigure), with the legs and arms set apart sideways
    const sw = Math.sin(ph), cw = Math.cos(ph), hip = [0, -1], neck = [2.6 - tk * 1.5, 8.6 - tk * 1.6], hd = [3.6 - tk * 2.2, 12.6 - tk * 2.4], sh = [2.2 - tk * 1.3, 7.3 - tk * 1.4];
    const leg = (a, b) => { const th = 0.85 * a * (1 - tk) + 1.15 * tk, kb = (0.3 + Math.max(0, -b)) * (1 - tk) + 1.9 * tk, kn = [hip[0] + Math.sin(th) * 8, hip[1] - Math.cos(th) * 8]; return [hip, kn, [kn[0] + Math.sin(th - kb) * 8, kn[1] - Math.cos(th - kb) * 8]]; };
    const arm = (a) => { const th = -0.9 * a * (1 - tk) + 1.5 * tk, el = [sh[0] + Math.sin(th) * 6, sh[1] - Math.cos(th) * 6]; return [sh, el, [el[0] + Math.sin(th + 1.4) * 5.5, el[1] - Math.cos(th + 1.4) * 5.5]]; };
    const L1 = leg(sw, cw), L2 = leg(-sw, -cw), A1 = arm(sw), A2 = arm(-sw);
    segTo(thR, L1[0], L1[1], 2.7); segTo(shR, L1[1], L1[2], 2.7); segTo(thL, L2[0], L2[1], -2.7); segTo(shL, L2[1], L2[2], -2.7);
    segTo(uaR, A1[0], A1[1], 4.6); segTo(faR, A1[1], A1[2], 4.6); segTo(uaL, A2[0], A2[1], -4.6); segTo(faL, A2[1], A2[2], -4.6);
    segTo(torso, hip, neck, 0); head.position.set(0, hd[1], -hd[0]);
  }
  const shield = add(new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.ShaderMaterial({ uniforms: { uC: { value: lin(MINT) }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform vec3 uC; uniform float uA; varying vec3 vN, vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * (0.06 + 1.3 * pow(f, 2.5)) * uA, 1.0); }" })));
  shield.visible = false;

  // ---------- effects: soft glows (one draw for all of them), lines with width (trail, streaks, shards), rings ----------
  const pP = new Float32Array(MAXPT * 3), pS = new Float32Array(MAXPT), pC = new Float32Array(MAXPT * 3), ptG = new THREE.BufferGeometry();
  ptG.setAttribute("position", new THREE.BufferAttribute(pP, 3).setUsage(THREE.DynamicDrawUsage)); ptG.setAttribute("aSize", new THREE.BufferAttribute(pS, 1).setUsage(THREE.DynamicDrawUsage)); ptG.setAttribute("aCol", new THREE.BufferAttribute(pC, 3).setUsage(THREE.DynamicDrawUsage));
  const PT = mat(`attribute float aSize; attribute vec3 aCol; uniform float uScale; varying vec3 vC;
    void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); float d = -mv.z; gl_Position = projectionMatrix * mv; gl_PointSize = d > 2.0 ? min(aSize * uScale / d, 480.0) : 0.0; vC = aCol * (1.0 - smoothstep(uFogN, uFogF, d)); }`,
    "varying vec3 vC; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r) + 0.45 * exp(-r * 24.0); gl_FragColor = vec4(vC * a, 1.0); }",
    { uScale: { value: 1 } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = add(new THREE.Points(ptG, PT)); points.frustumCulled = false;
  let np = 0;
  const pt = (x, y, z, s, c, k) => { if (np >= MAXPT || k <= 0.003) return; const i = np * 3; pP[i] = x; pP[i + 1] = y; pP[i + 2] = z; pS[np] = s; pC[i] = lr(c) * k; pC[i + 1] = lg(c) * k; pC[i + 2] = lb(c) * k; np++; };

  const LNV = MAXLN * 4, lA = new Float32Array(LNV * 3), lB = new Float32Array(LNV * 3), lW = new Float32Array(LNV), lC = new Float32Array(LNV * 3), lS = new Float32Array(LNV), lE = new Float32Array(LNV), lI = new Uint16Array(MAXLN * 6);
  for (let i = 0; i < MAXLN; i++) { const v = i * 4; lS.set([-1, 1, -1, 1], v); lE.set([0, 0, 1, 1], v); lI.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); }
  const lnG = new THREE.BufferGeometry();
  for (const [n, a, s] of [["position", lA, 3], ["aB", lB, 3], ["aW", lW, 1], ["aCol", lC, 3]]) lnG.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  lnG.setAttribute("aSide", new THREE.BufferAttribute(lS, 1)); lnG.setAttribute("aEnd", new THREE.BufferAttribute(lE, 1)); lnG.setIndex(new THREE.BufferAttribute(lI, 1));
  const LN = mat(`attribute vec3 aB, aCol; attribute float aSide, aEnd, aW; uniform float uAsp, uMinW; varying vec3 vC; varying float vS;
    void main(){ mat4 pv = projectionMatrix * viewMatrix; vec4 ca = pv * vec4(position, 1.0), cb = pv * vec4(aB, 1.0); vS = aSide; vC = vec3(0.0);
      if (ca.w < 2.0 || cb.w < 2.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * vec2(uAsp, 1.0); float L = length(d); d = L > 1e-6 ? d / L : vec2(1.0, 0.0);
      vec2 n = vec2(-d.y, d.x) / vec2(uAsp, 1.0); vec4 c = aEnd < 0.5 ? ca : cb;
      c.xy += n * aSide * max(aW * projectionMatrix[1][1], uMinW * c.w); gl_Position = c; vC = aCol * (1.0 - smoothstep(uFogN, uFogF, c.w)); }`,
    "varying vec3 vC; varying float vS; void main(){ gl_FragColor = vec4(vC * (1.0 - smoothstep(0.3, 1.0, abs(vS))), 1.0); }",
    { uAsp: { value: 1 }, uMinW: { value: 0.002 } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const lines = add(new THREE.Mesh(lnG, LN)); lines.frustumCulled = false;
  let nl = 0;
  const seg = (ax, ay, az, bx, by, bz, wa, wb, c, k, c2 = c, k2 = k) => { if (nl >= MAXLN) return; const v = nl * 4;   // w: half-widths in world units at each end
    for (let j = 0; j < 4; j++) { const o = (v + j) * 3, e = j >= 2, cc = e ? c2 : c, kk = e ? k2 : k;
      lA[o] = ax; lA[o + 1] = ay; lA[o + 2] = az; lB[o] = bx; lB[o + 1] = by; lB[o + 2] = bz; lC[o] = lr(cc) * kk; lC[o + 1] = lg(cc) * kk; lC[o + 2] = lb(cc) * kk; lW[v + j] = e ? wb : wa; }
    nl++; };
  const ringG = new THREE.RingGeometry(0.9, 1, 48);
  const ringPool = Array.from({ length: 10 }, () => { const m = add(new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); m.visible = false; return m; });

  // ---------- post: bloom, the grade ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.6, 0.45, 0.82], vignette: 0.75, grain: 0.02 });

  // ---------- the camera: just behind the runner, the corridor's floor to ceiling filling the space under the HUD ----------
  let W = 0, H = 0, DIST = 300, FPX = 500, CY = 0, camY = CH / 2, O = 0, rollA = 0, rollFrom = 0, rollTo = 0, lastPol = 0;
  function fit() {
    const w = innerWidth, h = innerHeight; if (w === W && h === H) return; W = w; H = h;
    const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H);
    const port = H > W * 1.05, top = ((S.V && S.V.hudTop) || 70) + 4, bot = 12, free = Math.max(140, H - top - bot), half = CH / 2 + 14;
    DIST = port ? 390 : 300; FPX = Math.min((free / 2) * DIST / half, (W / 2) * DIST / (HW + 8)); CY = (top + H - bot) / 2;
    camera.aspect = W / H; LN.uniforms.uAsp.value = W / H; LN.uniforms.uMinW.value = 1.3 / H;
  }
  const sink = (z) => (z > 15 ? 1 - sm((z - 15) / 90) : 1);   // what the runner has passed sinks into its surface
  const V3 = new THREE.Vector3();
  function toScreen(x, y) { V3.set(0, y, O - x).project(camera); return { x: (V3.x + 1) / 2 * W, y: (1 - V3.y) / 2 * H }; }

  function render(dt) {
    fit();
    const R = S.R, P = S.pal, t = S.t, calm = CALM(), obs = S.obs, items = S.items;
    O = S.camX; const xa = O - DIST - 30, xb = O + FOGF - DIST + 60, Z = (x) => O - x;
    // this zone's colours
    setLin(U.uFog.value, mixc(P.out, P.bg1, 0.32)); scene.background.copy(U.uFog.value); scene.fog.color.copy(U.uFog.value);
    setLin(U.uAcc.value, P.acc); U.uT.value = t; U.uPulse.value = S.pulse; U.uO.value = ((O % PERIOD) + PERIOD) % PERIOD;
    setLin(slabU.uBase.value, mixc(P.bg1, [8, 4, 26], 0.4), 0.95);
    const pf = S.polFlash || 0; slabU.uOn0.value = R.pol === 0 ? 1 + 0.8 * pf : 0.5; slabU.uOn1.value = R.pol === 1 ? 1 + 0.8 * pf : 0.5;
    const rc = S.runnerColor(); U.uRun.value.set(0, R.y, Z(R.x)); setLin(U.uRunC.value, rc, R.dead ? 0 : 1);
    horizon.material.color.copy(U.uAcc.value).multiplyScalar(0.25); ribM.color.copy(U.uAcc.value).multiplyScalar(0.3 + 0.7 * S.pulse);

    // the camera
    const sk = clamp((R.v - 330) / 380, 0, 1), pose = S.runnerPose(), flying = R.flying && !R.grounded;
    camera.fov = 2 * Math.atan((H / 2) / (FPX / (1 + 0.08 * sk * (calm ? 0.3 : 1)))) * 180 / Math.PI;
    camera.setViewOffset(W, H, 0, H / 2 - CY, W, H);
    camY += (CH / 2 + (R.y - CH / 2) * 0.14 - camY) * (1 - Math.exp(-dt * 7));
    const sh = S.shake * S.shake * 6 * (calm ? 0.15 : 1), jx = sh ? (Math.random() - 0.5) * 2 * sh : 0, jy = sh ? (Math.random() - 0.5) * 2 * sh : 0;
    camera.position.set(jx, camY + jy, DIST); camera.rotation.set(0, 0, (R.pol === 1 ? 1 : -1) * (flying ? Math.sin(Math.PI * pose.k) : 0) * (calm ? 0.012 : 0.045));
    camera.updateMatrixWorld();
    PT.uniforms.uScale.value = camera.projectionMatrix.elements[5] * H * renderer.getPixelRatio() / 2;
    stars.position.copy(camera.position); horizon.position.set(0, CH / 2, DIST - 3400);
    np = 0; nl = 0;

    // the city
    let n = 0;
    for (let j = Math.floor((O - DIST - 500) / SB), j1 = Math.ceil((O + FOGF) / SB); j <= j1; j++) for (let sd = -1; sd <= 1; sd += 2) {
      if (n >= MAXB) break;
      const h1 = hash(j * 1.731 + sd * 0.5), h2 = hash(j * 3.17 + sd * 1.3), h3 = hash(j * 5.93 + sd * 2.1), h4 = hash(j * 7.77 + sd * 3.3); if (h4 < 0.12) continue;
      const w = 90 + h2 * 160, d = 90 + h3 * 70, lat = sd * (190 + h1 * 900 + w / 2), top = h4 < 0.42 ? 260 + hash(j * 9.1 + sd) * 900 : -520 + hash(j * 11.3 + sd) * 660, bot = -1700;
      put(bld, n, w, top - bot, d, lat, (top + bot) / 2, Z(j * SB + hash(j * 2.3 + sd) * 40)); bSeed.array[n] = hash(j * 13.7 + sd * 5.1); n++;
    }
    done(bld, n, bSeed);
    // the arches
    n = 0;
    for (let j = Math.ceil(xa / RIB), j1 = Math.floor(xb / RIB); j <= j1 && n < MAXRIB - 4; j++) { const z = Z(j * RIB);
      put(ribs, n++, 4, CH + 2 * SLAB + 10, 4, -HW - 5, CH / 2, z); put(ribs, n++, 4, CH + 2 * SLAB + 10, 4, HW + 5, CH / 2, z);
      put(ribs, n++, WD + 16, 5, 5, 0, -SLAB - 2.5, z); put(ribs, n++, WD + 16, 5, 5, 0, CH + SLAB + 2.5, z); }
    done(ribs, n);
    // floor and ceiling, cut at the gaps; the glow down in each gap
    n = 0; let ng = 0;
    for (let s = 0; s <= 1; s++) {
      let x = xa, gl = 0; const yc = s ? CH + SLAB / 2 : -SLAB / 2;
      const slab = (a, b, g0, g1) => { if (b - a < 0.5 || n >= MAXSEG) return; put(slabs, n, WD, SLAB, b - a, 0, yc, Z((a + b) / 2)); sGap.array[n * 2] = g0; sGap.array[n * 2 + 1] = g1; n++; };
      for (const o of obs) {
        if (o.a >= xb) break; if (o.k !== "gap" || o.s !== s || o.b <= xa) continue;
        if (o.a > x) slab(x, o.a, gl, 1); x = Math.max(x, o.b); gl = 1;
        if (ng < gapPool.length) { const m = gapPool[ng++]; m.visible = true; m.position.set(0, s ? CH + SLAB - 3 : -SLAB + 3, Z((o.a + o.b) / 2)); m.scale.set(WD * 1.15, 1, (o.b - o.a) * 1.3); }
      }
      if (x < xb) slab(x, xb, gl, 0);
    }
    done(slabs, n, sGap); for (let i = ng; i < gapPool.length; i++) gapPool[i].visible = false;
    // spikes, pylons, gates, pads
    let ns = 0, npy = 0, ngt = 0, npd = 0; const sw = WD / LAT, sz = Math.min(SPK, sw) * 0.96;
    for (const o of obs) {
      if (o.a > xb) break; if (o.b < xa) continue;
      if (o.k === "spike") {
        const cnt = Math.round((o.b - o.a) / SPK), ys = o.s ? CH : 0;
        for (let kk = 0; kk < cnt; kk++) { const z = Z(o.a + kk * SPK + SPK / 2), rk = sink(z); if (rk <= 0) continue;
          for (let j = 0; j < LAT && ns < MAXSPK; j++) put(spikes, ns++, sz, o.h * rk, sz, -HW + (j + 0.5) * sw, ys, z, o.s === 1);
          if (z < 0) for (let j = 0; j < LAT; j += 2) pt(-HW + (j + 0.5) * sw, o.s ? CH - o.h : o.h, z, 15, HAZ, 0.55);
        }
      } else if (o.k === "pylon" && npy < MAXPY) {
        const z = Z((o.a + o.b) / 2), h = o.h * sink(Z(o.b)); if (h < 0.5) continue;
        put(pylons, npy, WD + 2, h, o.b - o.a, 0, o.s ? CH - h / 2 : h / 2, z); pTip.array[npy] = o.s ? -1 : 1; npy++;
        if (z < 0) for (let j = -1; j <= 1; j++) pt(j * 52, o.s ? CH - h : h, z, 76, HAZ, 0.35);
      } else if (o.k === "gate" && !(o.done && o.ok) && ngt < gatePool.length) {
        const z = Z(o.a), gk = clamp(1 - (z + 5) / 35, 0, 1); if (gk <= 0) continue;
        const G = gatePool[ngt++], c = POL[o.pol]; G.g.visible = true; G.g.position.z = z; G.g.scale.set(1, 0.4 + 0.6 * gk, 1); G.g.position.y = o.pol === 0 ? 0 : CH * 0.6 * (1 - gk);
        const u = G.field.material.uniforms; setLin(u.uC.value, c, gk); u.uDir.value = o.pol === 0 ? -1 : 1; u.uX.value = o.a % 1000; setLin(G.fm.color, hot(c, 0.2), 1.1 * gk);
      } else if (o.k === "pad" && npd < padPool.length) {
        if (Z(o.b) > 60) continue;
        const D = padPool[npd++], dim = o.used ? 0.35 : 1, sg = o.s ? -1 : 1, ys = o.s ? CH : 0; D.g.visible = true; D.g.position.z = Z((o.a + o.b) / 2);
        D.plate.position.y = ys + sg * 1.25; setLin(D.pm.color, hot(LIME, 0.25), 1.3 * dim);
        D.col.position.y = ys + sg * 27; D.col.scale.y = sg; setLin(D.col.material.color, LIME, 0.35 * dim);
        D.chev.forEach((m, k) => { const ph = (t * 1.7 + k / 3) % 1; m.position.set(0, ys + sg * (9 + ph * 38), 2); m.scale.y = sg; setLin(m.material.color, LIME, 1.4 * (1 - ph) * dim); });
        pt(0, ys + sg * 6, Z((o.a + o.b) / 2), 130, LIME, 0.22 * dim);
      }
    }
    done(spikes, ns); done(pylons, npy, pTip);
    for (let i = ngt; i < gatePool.length; i++) gatePool[i].g.visible = false;
    for (let i = npd; i < padPool.length; i++) padPool[i].g.visible = false;
    // sparks and power-ups
    let nsp = 0, npw = 0;
    for (const it of items) {
      if (it.x > xb) break; if (it.got || it.x < xa) continue;
      const z = Z(it.x); if (z > 30) continue;   // missed ones would loom in front of the camera
      if (it.k === "spark") { if (nsp < MAXSP) putY(sparks, nsp++, 5, 7, 5, 0, it.y, z, t * 5 + it.x * 0.05); pt(0, it.y, z, 30, GOLD, 0.3); }
      else if (npw < pwPool.length) { const s = pwPool[npw++], y = it.y + Math.sin(t * 4 + it.x) * 2.5; s.visible = true; s.material = pwMat[it.k]; s.position.set(0, y, z); s.scale.set(28, 28, 1); pt(0, y, z, 96, PWC[it.k], 0.6); }
    }
    done(sparks, nsp); for (let i = npw; i < pwPool.length; i++) pwPool[i].visible = false;

    // the runner
    runner.visible = !R.dead;
    if (!R.dead) {
      if (R.pol !== lastPol) { rollFrom = rollA; rollTo += Math.PI; lastPol = R.pol; }
      if (flying) rollA = rollFrom + (rollTo - rollFrom) * ease(pose.k); else { rollA += (rollTo - rollA) * (1 - Math.exp(-dt * 25)); if (Math.abs(rollTo - rollA) < 1e-3 && rollTo > 40) { rollTo %= TAU; rollA = rollTo; } }
      runner.position.set(0, R.y, Z(R.x)); roll.rotation.z = rollA;
      body.rotation.x = -0.22 * pose.air; body.scale.set(1 + 0.1 * R.landK, 1 - 0.16 * R.landK, 1 + 0.1 * R.landK);
      poseFigure(R.run / 120 * TAU, pose.air);
      const dimK = R.inv > 0 && Math.floor(t * 18) % 2 === 0 ? 0.3 : 1;
      setLin(mFront.color, rc, 0.55 * dimK); setLin(mFront.emissive, hot(rc, 0.15), 0.75 * dimK); setLin(mBack.color, rc, 0.3 * dimK); setLin(mBack.emissive, mixc(rc, [40, 12, 70], 0.3), 0.45 * dimK);
      pt(0, R.y, Z(R.x) + 4, 56, rc, 0.28 * dimK);
      const tr = R.trail;
      for (let k = 1; k < tr.length; k++) { const a = tr[k - 1], b = tr[k], f0 = (k - 1) / tr.length, f1 = k / tr.length; seg(0, a.y, Z(a.x), 0, b.y, Z(b.x), 0.5 + 2.5 * f0, 0.5 + 2.5 * f1, POL[a.pol], 0.45 * f0, POL[b.pol], 0.45 * f1); }
    }
    shield.visible = !!S.shield && !R.dead;
    if (shield.visible) { shield.position.set(0, R.y, Z(R.x)); const k = 1 + 0.03 * Math.sin(t * 6); shield.scale.set(23 * k, 29 * k, 23 * k); shield.material.uniforms.uA.value = 0.6 + 0.25 * Math.sin(t * 6); }

    // speed streaks, faster than the walls
    const sa = clamp((R.v - 430) / 240, 0, 1) * (calm ? 0.4 : 1);
    if (sa > 0) for (let k = 0; k < 30; k++) { const span = 2400, d = ((hash(k * 3.3) * span - O * 1.7) % span + span) % span, z = DIST - 40 - d, len = 80 + hash(k * 5.7) * 120, x = (k % 2 ? 1 : -1) * (26 + hash(k * 9.1) * 44), y = 12 + hash(k * 7.7) * (CH - 24), a = sa * sm(d / 320);
      seg(x, y, z, x, y, z + len, 0.35, 0.6, [230, 235, 255], 0.0, [230, 235, 255], 0.5 * a); }
    // particles, shards, rings
    for (const p of S.parts) { if (p._l === undefined) p._l = (Math.random() - 0.5) * 2 * (Math.hypot(p.vx, p.vy) * 0.6 + 30); const a = clamp(p.life / p.max, 0, 1); pt(p._l * (p.max - p.life), p.y, Z(p.x), p.r * 5, p.c, a * 1.6); }
    for (const p of S.shards) { if (p._l === undefined) { p._l = (Math.random() - 0.5) * 2 * (Math.hypot(p.vx, p.vy) * 0.7 + 40); p._t = (Math.random() - 0.5) * 2; }
      const a = clamp(p.life / p.max * 1.4, 0, 1), x = p._l * (p.max - p.life), z = Z(p.x), dx = Math.cos(p.r) * p.len, dy = Math.sin(p.r) * p.len, dl = p._t * p.len * 0.6;
      seg(x - dl, p.y - dy, z + dx, x + dl, p.y + dy, z - dx, 1.3, 1.3, p.c, a * 2); }
    let nr = 0;
    for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], k = 1 - r.life / r.max, rad = r.r0 + (r.r1 - r.r0) * ease(k); m.visible = true; m.position.set(0, r.y, Z(r.x)); m.scale.set(rad, rad, 1); setLin(m.material.color, r.c, (1 - k) * 1.6); }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    ptG.setDrawRange(0, np); for (const k of ["position", "aSize", "aCol"]) ptG.attributes[k].needsUpdate = true;
    lnG.setDrawRange(0, nl * 6); for (const k of ["position", "aB", "aW", "aCol"]) lnG.attributes[k].needsUpdate = true;

    post.bloom.strength = 0.85 + (S.flash || 0) * 0.6;
    post.grade.uniforms.speed.value = calm ? 0 : sk * 0.2;
    post.render(dt);
  }
  return { ok: true, render, toScreen };
}
