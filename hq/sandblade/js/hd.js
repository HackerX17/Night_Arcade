// Sandblade in 3D, rebuilt: the ride over the neon dune islands as a lit, layered world built entirely in code.
// Everything the player sees is a model made here: an armoured rider on a layered gold blade-board, dunes with wind
// ripples, strata, wet sand and rock outcrops under a metal crest rail with lit pylons, crystal-cluster shards,
// caged power-up pods, beveled ramp chevrons, a beacon tower at every lip, a segmented gate to the next island, a city
// of stepped towers, mesas, cloud banks, a nebula sky and a mirror sea. Surfaces carry procedurally painted panel,
// scratch and grime textures; light comes from a generated environment map, a moon key light with soft shadows and
// two rim lights, under exponential fog and drifting haze. Every action throws particles, the board leaves tip
// trails, impacts flash, and the camera floats above and behind the line with smooth shake.
// The camera keeps the riding plane (z = 0) exactly where the 2D layer expects it, so the speed lines, the landing
// marker and the pop-ups still line up. The rules and controls live in index.html and are untouched.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { mergeGeometries } from "../../kit/addons/utils/BufferGeometryUtils.js";

const RB = K.RoundedBoxGeometry;
const U = 1 / 40;                                         // game units -> metres
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
const lin = (v) => LIN[v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v)];
const PAT = { bands: 0, dots: 1, stripes: 2, grid: 3, chevrons: 4, zigzag: 5 };
// a sine-free hash, so noise stays clean a million units out along the islands
const HASH_GLSL = `float sbH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sbN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sbH(i), sbH(i + vec2(1.0, 0.0)), u.x), mix(sbH(i + vec2(0.0, 1.0)), sbH(i + vec2(1.0, 1.0)), u.x), u.y); }
float sbF(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * sbN(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;

// ---------- procedural surfaces: panels, seams, rivets, scratches and grime, painted once into colour, roughness and bump ----------
const prng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function surface(seed, size, o) {
  const R = prng(seed), panels = [], scr = [], grime = [], specks = [];
  const split = (x, y, w, h, d) => {
    if (d >= o.depth || (d > 1 && R() < 0.3) || w < size / 9 || h < size / 9) { panels.push([x, y, w, h, R()]); return; }
    if (w > h ? R() < 0.8 : R() < 0.2) { const k = Math.round(w * (0.3 + R() * 0.4)); split(x, y, k, h, d + 1); split(x + k, y, w - k, h, d + 1); }
    else { const k = Math.round(h * (0.3 + R() * 0.4)); split(x, y, w, k, d + 1); split(x, y + k, w, h - k, d + 1); }
  };
  if (o.depth > 0) split(0, 0, size, size, 0); else panels.push([0, 0, size, size, 0.5]);
  for (let i = 0; i < (o.scratches || 0); i++) { const a = (R() - 0.5) * 0.9 + (R() < 0.5 ? 0 : Math.PI / 2) * (o.cross ? 1 : 0); scr.push([R() * size, R() * size, a, size * (0.03 + R() * 0.18), R()]); }
  for (let i = 0; i < (o.grime || 0); i++) grime.push([R() * size, R() * size, size * (0.05 + R() * 0.22), R()]);
  for (let i = 0; i < (o.specks || 0); i++) specks.push([R() * size, R() * size, 1 + R() * 2, R()]);
  const make = (mode) => {
    const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
    const b = o.base, sh = (k) => `rgb(${Math.round(Math.min(255, b[0] * k))},${Math.round(Math.min(255, b[1] * k))},${Math.round(Math.min(255, b[2] * k))})`;
    const gray = (v) => { v = Math.round(Math.max(0, Math.min(255, v))); return `rgb(${v},${v},${v})`; };
    const fill = (mode === "map") ? (r) => sh(1 + (r - 0.5) * o.vary) : mode === "rough" ? (r) => gray(o.rough + (r - 0.5) * 50) : () => gray(128);
    for (const p of panels) { g.fillStyle = fill(p[4]); g.fillRect(p[0], p[1], p[2], p[3]); }
    // fine speckle: sand blast on metal, weave on cloth
    for (const s of specks) { g.fillStyle = mode === "map" ? sh(s[3] < 0.5 ? 0.82 : 1.16) : mode === "rough" ? gray(o.rough + (s[3] - 0.5) * 90) : gray(110 + s[3] * 36); g.fillRect(s[0], s[1], s[2], s[2]); }
    if (o.weave) { g.globalAlpha = 0.35; for (let y = 0; y < size; y += 4) { g.fillStyle = mode === "map" ? sh(0.7) : mode === "rough" ? gray(o.rough + 30) : gray(96); g.fillRect(0, y, size, 1); }
      for (let x = 0; x < size; x += 4) { g.fillStyle = mode === "map" ? sh(1.25) : mode === "rough" ? gray(o.rough - 20) : gray(150); g.fillRect(x, 0, 1, size); } g.globalAlpha = 1; }
    // grime pooled in blotches
    for (const m of grime) { const gr = g.createRadialGradient(m[0], m[1], 0, m[0], m[1], m[2]);
      const col = mode === "map" ? "rgba(10,4,20," : mode === "rough" ? "rgba(255,255,255," : "rgba(90,90,90,";
      gr.addColorStop(0, col + (0.35 + m[3] * 0.3) + ")"); gr.addColorStop(1, col + "0)"); g.fillStyle = gr; g.fillRect(m[0] - m[2], m[1] - m[2], m[2] * 2, m[2] * 2); }
    // scratches
    g.lineCap = "round";
    for (const s of scr) { g.strokeStyle = mode === "map" ? `rgba(255,240,255,${0.12 + s[4] * 0.2})` : mode === "rough" ? `rgba(255,255,255,${0.2 + s[4] * 0.3})` : `rgba(70,70,70,${0.4 + s[4] * 0.4})`;
      g.lineWidth = 0.6 + s[4] * 0.8; g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[0] + Math.cos(s[2]) * s[3], s[1] + Math.sin(s[2]) * s[3]); g.stroke(); }
    // seams with worn edges and rivets
    if (o.depth > 0) for (const p of panels) {
      const sw = o.seam || 2;
      g.fillStyle = mode === "map" ? sh(0.35) : mode === "rough" ? gray(o.rough + 60) : gray(20);
      g.fillRect(p[0], p[1], p[2], sw); g.fillRect(p[0], p[1], sw, p[3]);
      g.fillStyle = mode === "map" ? sh(1.45) : mode === "rough" ? gray(o.rough - 50) : gray(176);
      g.fillRect(p[0] + sw, p[1] + sw, p[2] - sw, 1); g.fillRect(p[0] + sw, p[1] + sw, 1, p[3] - sw);
      if (o.rivets && p[2] > size / 6 && p[3] > size / 6) for (const [rx, ry] of [[5, 5], [p[2] - 6, 5], [5, p[3] - 6], [p[2] - 6, p[3] - 6]]) {
        g.fillStyle = mode === "map" ? sh(1.6) : mode === "rough" ? gray(o.rough - 70) : gray(230); g.beginPath(); g.arc(p[0] + rx, p[1] + ry, 1.6, 0, Math.PI * 2); g.fill(); }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (mode === "map") t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    return t;
  };
  return { map: make("map"), rough: make("rough"), bump: make("bump") };
}

// starburst for impact flashes and lens glints
function burstTexture() {
  const s = 128, c = document.createElement("canvas"); c.width = c.height = s; const g = c.getContext("2d");
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.18, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, s, s); g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, L = i % 2 ? s * 0.3 : s * 0.5; g.save(); g.translate(s / 2, s / 2); g.rotate(a);
    const lg = g.createLinearGradient(0, 0, L, 0); lg.addColorStop(0, "rgba(255,255,255,0.9)"); lg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = lg; g.beginPath(); g.moveTo(0, -2.2); g.lineTo(L, 0); g.lineTo(0, 2.2); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// a mesh-friendly copy of a geometry: non-indexed, with exactly position, normal and uv
const clean = (g) => { let h = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(h.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") h.deleteAttribute(k);
  if (!h.attributes.uv) h.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2)); h.clearGroups(); return h; };
// merge parts given as [geometry, x, y, z, rx, ry, rz, sx?, sy?, sz?]
const parts = (list) => mergeGeometries(list.map(([g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
  const h = clean(g); h.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return h; }));
const rbox = (w, h, d, r, seg = 2) => new RB(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
const ringY = (R, r, rs = 6, ts = 24) => new THREE.TorusGeometry(R, r, rs, ts).rotateX(Math.PI / 2);
// box-projected UVs in the model's own units, so one painted surface tiles evenly over every part
function boxUV(g, k) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ax >= ay && ax >= az) { uv[i * 2] = z * k; uv[i * 2 + 1] = y * k; } else if (ay >= az) { uv[i * 2] = x * k; uv[i * 2 + 1] = z * k; } else { uv[i * 2] = x * k; uv[i * 2 + 1] = y * k; } }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); return g;
}

export function attach(S) {
  const q = K.tier();
  let lvl = q === "high" ? 3 : q === "medium" ? 2 : 1;                 // automatic quality: 3 full, 2 lighter, 1 lightest
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) { renderer.dispose(); throw new Error("3D mode needs WebGL 2"); }
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  S.cvs.parentNode.insertBefore(cv, S.cvs);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x2b0a7a, 0.0021);
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 3200);
  const X = (x) => x * U, Y = (y) => -y * U, waterY = Y(S.WATER_Y), YB = Y(S.WATER_Y + 40);
  const attr = (arr, n) => { const a = new THREE.BufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const touch = (a, n) => { if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n)); } a.needsUpdate = true; };
  const hexCache = new Map(), hex = (h) => { let c = hexCache.get(h); if (!c) { c = S.hexRgb(h); hexCache.set(h, c); } return c; };
  const rgbStr = new Map(), rgbOf = (s) => { let c = rgbStr.get(s); if (!c) { const m = s.match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/); c = m ? [lin(+m[1]), lin(+m[2]), lin(+m[3])] : [1, 1, 1]; rgbStr.set(s, c); } return c; };
  const TX = q === "high" ? 512 : 256;
  const setLin = (c, rgb, k = 1) => c.setRGB(lin(rgb[0]) * k, lin(rgb[1]) * k, lin(rgb[2]) * k);

  // ---------- surfaces ----------
  const SURF = {
    armor: surface(11, TX, { base: [66, 52, 170], vary: 0.18, depth: 4, seam: 2, rivets: true, scratches: 70, grime: 10, specks: 900, rough: 95 }),
    metal: surface(23, TX, { base: [92, 94, 120], vary: 0.22, depth: 4, seam: 2, rivets: true, scratches: 110, grime: 16, specks: 1400, rough: 120 }),
    gold: surface(37, TX, { base: [236, 186, 92], vary: 0.1, depth: 3, seam: 2, scratches: 90, grime: 6, specks: 700, rough: 70 }),
    cloth: surface(41, TX, { base: [52, 38, 150], vary: 0.12, depth: 0, weave: true, scratches: 0, grime: 8, specks: 1600, rough: 200 }),
    rock: surface(53, TX, { base: [120, 92, 150], vary: 0.3, depth: 2, seam: 1, scratches: 140, cross: true, grime: 30, specks: 3000, rough: 215 }),
    tower: surface(61, TX, { base: [70, 60, 120], vary: 0.2, depth: 5, seam: 1, rivets: false, scratches: 30, grime: 24, specks: 800, rough: 150 }),
  };
  const BURST = burstTexture();

  // ---------- a generated environment for reflections: the island's sky, its horizon glow, neon panels and the moon ----------
  const envScene = new THREE.Scene();
  const envU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() } };
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: envU,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 uTop, uMid, uGlow; varying vec3 vP; void main(){ float y = vP.y; vec3 c = mix(uGlow * 1.6, uMid, smoothstep(0.0, 0.25, y)); c = mix(c, uTop, smoothstep(0.25, 0.8, y)); c = mix(c, uMid * 0.25, smoothstep(0.0, -0.2, y)); gl_FragColor = vec4(c, 1.0); }" })));
  const envNeon = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + 0.2, m = new THREE.Mesh(new THREE.PlaneGeometry(i % 3 ? 3 : 9, i % 3 ? 10 : 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    m.position.set(Math.cos(a) * 42, -2 + (i % 4) * 3.2, Math.sin(a) * 42); m.lookAt(0, m.position.y, 0); envScene.add(m); envNeon.push(m); }
  const envMoon = new THREE.Mesh(new THREE.CircleGeometry(5, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 1.1).multiplyScalar(9) }));
  envMoon.position.set(26, 30, -30); envMoon.lookAt(0, 0, 0); envScene.add(envMoon);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, envKey = "";
  const NEON = [0xff2bd6, 0x22e8ff, 0xffb02e, 0x8a5bff, 0x3dff8a];
  const rebuildEnv = (P) => {
    setLin(envU.uTop.value, P.sky[0]); setLin(envU.uMid.value, P.sky[1]); setLin(envU.uGlow.value, P.glow);
    envNeon.forEach((m, i) => m.material.color.set(NEON[i % NEON.length]).multiplyScalar(i % 3 ? 2.2 : 3.5));
    const rt = pmrem.fromScene(envScene, 0.03, 0.1, 200); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture;
  };

  // ---------- light: moon key with soft shadows, two rim lights, a sky fill, and lights that the action throws ----------
  const hemi = new THREE.HemisphereLight(0x8a7aff, 0x1a0830, 0.3); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xf3e4ff, 2.7); scene.add(key, key.target);
  const KD = new THREE.Vector3(-0.42, 0.78, 0.46).normalize();
  key.castShadow = lvl >= 2; key.shadow.mapSize.set(lvl >= 3 ? 2048 : 1024, lvl >= 3 ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 80 }); key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  const rimC = new THREE.DirectionalLight(0x5fe8ff, 1.6); scene.add(rimC, rimC.target);      // cold rim from behind, moon side
  const rimM = new THREE.DirectionalLight(0xff3fc8, 1.2); scene.add(rimM, rimM.target);      // warm neon rim from behind, storm side
  const boardL = new THREE.PointLight(0x66e8ff, 0, 7, 2); scene.add(boardL);
  const boltL = new THREE.PointLight(0xd29cff, 0, 90, 1.5); scene.add(boltL);
  const stormL = new THREE.PointLight(0xff3fd0, 0, 30, 1.6); scene.add(stormL);
  const flashL = new THREE.PointLight(0xffffff, 0, 14, 2); scene.add(flashL);
  const pickL = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 6, 2); scene.add(l); return l; });

  // ---------- materials shared by the models ----------
  const tx = (s) => ({ map: s.map, roughnessMap: s.rough, bumpMap: s.bump });          // models carry box-projected UVs in their own units
  const glowMat = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const MAT = {
    armor: new THREE.MeshPhysicalMaterial({ color: 0xffffff, ...tx(SURF.armor), bumpScale: 1.2, metalness: 0.55, roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.22, envMapIntensity: 1.3 }),
    suit: new THREE.MeshPhysicalMaterial({ color: 0xffffff, ...tx(SURF.cloth), bumpScale: 0.8, metalness: 0.05, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0x8f7bff), sheenRoughness: 0.5, envMapIntensity: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdcdfff, ...tx(SURF.metal), map: null, bumpScale: 0.5, metalness: 1, roughness: 0.55, envMapIntensity: 1.6 }),
    gun: new THREE.MeshStandardMaterial({ color: 0xffffff, ...tx(SURF.metal), bumpScale: 1, metalness: 0.85, roughness: 1, envMapIntensity: 1.2 }),
    gold: new THREE.MeshPhysicalMaterial({ color: 0xffffff, ...tx(SURF.gold), bumpScale: 1, metalness: 0.92, roughness: 0.9, clearcoat: 0.7, clearcoatRoughness: 0.15, emissive: 0x4a2c04, emissiveIntensity: 0.6, envMapIntensity: 1.5 }),
    visor: new THREE.MeshPhysicalMaterial({ color: 0x0b0822, metalness: 0.3, roughness: 0.06, clearcoat: 1, emissive: 0xff40d8, emissiveIntensity: 0.55, envMapIntensity: 2.4, side: THREE.DoubleSide }),
    cyan: glowMat(0x4ff0ff, 3.0), magenta: glowMat(0xff2bd6, 2.8), amber: glowMat(0xffb43a, 2.6), white: glowMat(0xf2f8ff, 3.4),
  };

  // ---------- sky: gradient, nebula with dust lanes, aurora curtains, twinkling stars and the 2D game's wind streaks ----------
  const skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uAcc: { value: new THREE.Color(0x22e8ff) }, uT: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 40, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uTop, uMid, uGlow, uAcc; uniform float uT; varying vec3 vP; ${HASH_GLSL}
      void main(){ float yr = vP.y, y = vP.y * 4.5; vec3 c = mix(uGlow, uMid, smoothstep(0.0, 0.2, y)); c = mix(c, uTop, smoothstep(0.2, 0.7, y)); c = mix(c, uMid * 0.5, smoothstep(0.0, -0.15, y));
        vec2 np = vec2(vP.x * 2.2 + vP.z * 0.7, y * 3.4);
        float n1 = sbF(np * 1.3 + vec2(uT * 0.004, 0.0)), n2 = sbF(np * 3.1 - vec2(0.0, uT * 0.003) + n1 * 1.7);
        float up = smoothstep(0.04, 0.3, y) * (1.0 - smoothstep(0.75, 0.98, y));
        float neb = smoothstep(0.42, 0.85, n2) * up;
        c = mix(c, c * 0.62, smoothstep(0.5, 0.72, n1) * up * 0.8);                                   // dust lanes
        c += mix(uAcc * 0.6, uGlow * 1.2, smoothstep(0.3, 0.7, n1)) * neb * 0.28;                    // the nebula
        float ax = vP.x * 3.0 - vP.z * 1.3, wav = sbN(vec2(ax * 1.7, uT * 0.05)) * 2.0 - 1.0;
        float curtain = exp(-pow((y - 0.36 - 0.06 * wav) / 0.07, 2.0)) * (0.35 + 0.65 * smoothstep(0.25, 0.85, sbN(vec2(ax * 9.0, uT * 0.25))));
        c += mix(uAcc, vec3(0.3, 1.0, 0.6), 0.35) * curtain * 0.16 * (1.0 - smoothstep(0.35, 0.8, n1));   // aurora curtains
        vec2 sp = vec2(vP.x * 2.0 + vP.z, yr * 1.6) * 260.0; vec2 cell = floor(sp); float h = sbH(cell);
        float star = step(0.996, h) * smoothstep(0.012, 0.05, yr) * (0.35 + 0.65 * abs(sin(uT * 1.5 + h * 70.0))) * smoothstep(0.5, 0.1, length(fract(sp) - 0.5));
        vec2 w2 = vec2(vP.x * 3.0 - vP.z, yr * 2.5) * 9.0 + vec2(uT * 0.11, uT * 0.23);
        vec2 ci = floor(w2), cf = fract(w2) - 0.5; float hs = sbH(ci + 31.7), streak = 0.0;
        if (hs > 0.76) { vec2 dir = normalize(vec2(-0.35, -1.0)), o = cf - (vec2(sbH(ci + 5.1), sbH(ci + 9.3)) - 0.5) * 0.4;
          float along = dot(o, dir), across = abs(o.x * dir.y - o.y * dir.x), L = 0.18 + 0.25 * sbH(ci + 2.2), fw = fwidth(across) * 1.2 + 0.002;
          streak = (1.0 - smoothstep(0.008, 0.008 + fw, across)) * (1.0 - smoothstep(L * 0.55, L, abs(along))) * smoothstep(0.0, 0.05, yr + 0.005); }
        gl_FragColor = vec4(c + vec3(star) * 1.6 * (1.0 - neb * 0.5) + vec3(0.5, 0.99, 1.0) * streak * 0.28, 1.0); }` }));
  sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

  // ---------- the moon: maria, craters, limb darkening and the storm's eclipse; a halo and drifting light shafts ----------
  const moonU = { uEcl: { value: 0 } };
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({ fog: false, uniforms: moonU,
    vertexShader: "varying vec3 vN; varying vec2 vL; void main(){ vN = normalize(normalMatrix * normal); vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uEcl; varying vec3 vN; varying vec2 vL; ${HASH_GLSL}
      float crater(vec2 p, vec2 c, float r){ float d = length(p - c) / r; return smoothstep(1.0, 0.75, d) * 0.5 - smoothstep(1.15, 0.95, d) * smoothstep(0.85, 1.0, d) * 0.6; }
      void main(){ vec3 c = vec3(0.92, 0.9, 1.0);
        float maria = smoothstep(0.45, 0.7, sbF(vL * 2.6 + 4.0));
        c = mix(c, vec3(0.42, 0.38, 0.72), maria * 0.55);
        float cr = crater(vL, vec2(-0.3, 0.2), 0.17) + crater(vL, vec2(0.25, -0.1), 0.22) + crater(vL, vec2(-0.1, -0.42), 0.11) + crater(vL, vec2(0.38, 0.36), 0.09) + crater(vL, vec2(0.05, 0.5), 0.06);
        c *= (0.86 - cr * 0.45) * (0.88 + 0.24 * sbF(vL * 9.0 + 3.0));
        c *= 0.62 + 0.38 * pow(max(vN.z, 0.0), 0.5);
        float sh = smoothstep(1.04, 0.99, length(vL - vec2(-2.0 + 2.0 * uEcl, 0.0)));
        gl_FragColor = vec4(mix(c * 1.25, vec3(0.03, 0.0, 0.06), 0.92 * uEcl * sh), 1.0); }` }));
  moon.frustumCulled = false; scene.add(moon);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uT: { value: 0 }, uK: { value: 1 } },
    vertexShader: "varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uT, uK; varying vec2 vU; ${HASH_GLSL}
      void main(){ float r = length(vU), a = pow(max(0.0, 1.0 - r), 2.4); vec2 d = vU / max(r, 1e-4);
        float rays = sbN(d * 3.0 + vec2(uT * 0.05, 0.0)) * 0.6 + sbN(d * 7.0 - vec2(0.0, uT * 0.04)) * 0.4; rays = pow(rays, 2.5) * smoothstep(1.0, 0.25, r) * smoothstep(0.12, 0.3, r);
        vec3 c = mix(vec3(0.25, 0.95, 1.0), vec3(1.0, 0.03, 0.7), smoothstep(0.25, 0.9, r));
        gl_FragColor = vec4((c * a * 0.34 + vec3(0.75, 0.8, 1.0) * rays * 0.22) * uK, 1.0); }` }));
  halo.frustumCulled = false; scene.add(halo);

  // ---------- mesas on the far horizon: two ridged ranges with strata and a moonlit rim ----------
  const MSPAN = 3600;
  const ridge = (n, z, base, hMax, seed, dark) => {
    const R = prng(seed), F = [1, 2, 3, 5, 8, 13].map((k) => [k, R() * 6.283, (0.5 + R()) / k]);
    const pos = new Float32Array((n + 1) * 2 * 3), aH = new Float32Array((n + 1) * 2), idx = [];
    for (let i = 0; i <= n; i++) { const x = i / n * MSPAN; let h = 0; for (const [k, ph, a] of F) h += a * (1 - Math.abs(Math.sin(Math.PI * k * x / MSPAN * 3 + ph)));
      h = Math.pow(h / 2.2, 1.7); const tp = Math.max(0, h) * hMax;
      pos.set([x, base, 0, x, base + 0.4 + (h > 0.55 ? hMax * (0.55 + (h - 0.55) * 0.15) : tp), 0], i * 6); aH[i * 2] = 0; aH[i * 2 + 1] = 1;
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aH", new THREE.BufferAttribute(aH, 1)); g.setIndex(idx);
    const u = { uC: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() }, uFog: { value: dark ? 0.35 : 0.55 } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, fog: false,
      vertexShader: "attribute float aH; varying float vH; varying vec3 vW; void main(){ vH = aH; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform vec3 uC, uRim, uFogC; uniform float uFog; varying float vH; varying vec3 vW; ${HASH_GLSL}
        void main(){ float strata = 0.75 + 0.25 * sbN(vec2(mod(vW.x, 2048.0) * 0.05, vW.y * 0.9)) + 0.12 * step(0.5, fract(vW.y * 0.35));
          float rim = smoothstep(0.93, 1.0, vH) * (0.6 + 0.4 * sbN(vec2(mod(vW.x, 2048.0) * 0.2, 0.0)));
          vec3 c = uC * strata * (0.45 + 0.55 * vH) + uRim * rim * 1.3;
          c = mix(c, uFogC, uFog * (1.0 - vH * 0.35));
          gl_FragColor = vec4(c, 1.0); }` });
    const meshes = [0, 1].map(() => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.position.z = z; scene.add(m); return m; });
    return { meshes, u };
  };
  const mesaFar = ridge(360, -900, waterY - 4, 120, 7, false), mesaNear = ridge(300, -640, waterY - 4, 62, 19, true);

  // ---------- cloud banks: lit from above by the moon, dark underneath ----------
  const cloudBank = (z, yc, h, seed, k) => {
    const u = { uT: { value: 0 }, uDark: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uSeed: { value: seed }, uK: { value: k } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: u,
      vertexShader: "varying vec3 vW; varying vec2 vU; void main(){ vU = position.xy + 0.5; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float uT, uSeed, uK; uniform vec3 uDark, uLit; varying vec3 vW; varying vec2 vU; ${HASH_GLSL}
        void main(){ vec2 p = vec2(mod(vW.x, 4096.0) * 0.012 + uT * 0.01 + uSeed, vU.y * 3.0);
          float shape = sbF(p) + sbF(p * 2.3 + 4.0) * 0.5;
          float top = 0.42 + 0.38 * sbN(vec2(p.x * 0.7, uSeed));
          float d = smoothstep(top, top - 0.32, vU.y) * smoothstep(0.0, 0.18, vU.y) * smoothstep(0.55, 0.95, shape + 0.25);
          float lit = smoothstep(top - 0.2, top, vU.y) * smoothstep(0.6, 1.1, shape);
          vec3 c = mix(uDark, uLit, lit * 0.9 + 0.1);
          gl_FragColor = vec4(c, d * uK); }` }));
    m.frustumCulled = false; m.scale.set(6000, h, 1); m.position.set(0, yc, z); scene.add(m); return { m, u };
  };
  const clouds = [cloudBank(-760, waterY + 95, 150, 3.1, 0.85), cloudBank(-430, waterY + 34, 70, 9.7, 0.7)];

  // ---------- the sea: a real planar reflection, three octaves of waves, the moon's glitter path and horizon haze ----------
  const waterU = { uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uT: { value: 0 }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0.0021 }, uMoonDir: { value: new THREE.Vector3(0.3, 0.3, -1).normalize() } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(7000, 3600).rotateX(-Math.PI / 2), null);
  const mir = q !== "low" ? K.mirror(renderer, { w: 10, d: 10, y: waterY, scale: q === "high" ? 0.5 : 0.32, hide: [water] }) : null;
  Object.assign(waterU, mir ? mir.uniforms : { tMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } });
  if (mir) scene.add(mir.mesh);
  water.material = new THREE.ShaderMaterial({ uniforms: waterU, fog: false,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec3 uDeep, uMid, uGlow, uFogC, uMoonDir; uniform float uT, uFogD; varying vec3 vW;
      ${HASH_GLSL}
      ${K.NOISE_GLSL}
      ${K.WET_GLSL}
      #define WH(q) (sbN((q) * vec2(0.32, 1.0) + vec2(uT * 0.22, 0.0)) * 0.6 + sbN((q) * vec2(0.9, 2.3) - vec2(0.0, uT * 0.35)) * 0.28 + sbN((q) * 3.4 + vec2(uT * 0.6, uT * 0.25)) * 0.12)
      void main(){ vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        vec2 p = vec2(mod(vW.x, 2048.0), vW.z);
        float e = 0.12, h0 = WH(p), hx = WH(p + vec2(e, 0.0)), hz = WH(p + vec2(0.0, e));
        float amp = 0.5 * (1.0 - smoothstep(25.0, 140.0, dist));
        vec3 n = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
        float ct = clamp(dot(V, n), 0.0, 1.0), fres = 0.04 + 0.96 * pow(1.0 - ct, 5.0);
        vec3 refl = naReflect(vW, n.xz * 0.045, 0.6);
        refl += (1.0 - uMirrorOn) * mix(uGlow * 0.45, uMid * 0.3, clamp(reflect(-V, n).y * 4.0, 0.0, 1.0));
        vec3 base = mix(uMid * 0.16, uDeep * 0.12, smoothstep(0.0, 0.5, ct)) + uGlow * 0.012;
        vec3 c = mix(base, refl * 0.85, clamp(fres * 1.1, 0.0, 0.75));
        vec3 R = reflect(-V, n); float s = max(dot(R, uMoonDir), 0.0);
        c += vec3(0.85, 0.9, 1.0) * (pow(s, 900.0) * 4.0 + pow(s, 200.0) * 0.12);                     // the moon's glitter path
        float st = smoothstep(0.8, 0.96, sbN(vec2(p.x * 0.5 - uT * 0.55, p.y * 2.8))) * (1.0 - smoothstep(25.0, 200.0, dist));
        c += vec3(0.5, 0.96, 1.0) * st * 0.08;
        float f = 1.0 - exp(-pow(uFogD * dist, 2.0));
        c = mix(c, uFogC, clamp(f * 1.1, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  water.frustumCulled = false; scene.add(water);

  // ---------- the city on the far shore: three kinds of stepped tower, beveled, with floor lines, lit windows, neon crowns and aerials ----------
  let seedC = 17; const rnd = () => { seedC = (seedC * 16807) % 2147483647; return seedC / 2147483647; };
  const tag = (g, part) => { const h = clean(g); h.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(h.attributes.position.count).fill(part), 1)); return h; };
  const at = (g, x, y, z) => g.translate(x, y, z);
  const ARCH = [
    // a spire tower: podium, shaft, setback, a neon crown and an aerial
    mergeGeometries([tag(at(rbox(1, 0.12, 1, 0.03), 0, 0.06, 0), 0), tag(at(rbox(0.8, 0.62, 0.8, 0.03), 0, 0.43, 0), 0), tag(at(rbox(0.62, 0.16, 0.62, 0.03), 0, 0.82, 0), 0),
      tag(at(rbox(0.68, 0.022, 0.68, 0.008), 0, 0.905, 0), 1), tag(at(rbox(0.5, 0.05, 0.5, 0.015), 0, 0.94, 0), 0), tag(at(rbox(0.82, 0.014, 0.82, 0.005), 0, 0.745, 0), 1),
      tag(at(new THREE.CylinderGeometry(0.012, 0.03, 0.2, 6), 0, 1.06, 0), 2)]),
    // twin slabs joined by a lit skybridge
    mergeGeometries([tag(at(rbox(1, 0.1, 1, 0.03), 0, 0.05, 0), 0), tag(at(rbox(0.42, 0.88, 0.72, 0.03), -0.27, 0.54, 0), 0), tag(at(rbox(0.38, 0.7, 0.66, 0.03), 0.27, 0.45, 0), 0),
      tag(at(rbox(0.32, 0.05, 0.3, 0.01), 0, 0.6, 0), 1), tag(at(rbox(0.44, 0.018, 0.74, 0.006), -0.27, 0.985, 0), 1), tag(at(rbox(0.4, 0.018, 0.68, 0.006), 0.27, 0.805, 0), 1),
      tag(at(new THREE.CylinderGeometry(0.01, 0.02, 0.12, 6), -0.27, 1.04, 0), 2)]),
    // a ziggurat with side fins and lit tier edges
    mergeGeometries([tag(at(rbox(1, 0.35, 1, 0.03), 0, 0.175, 0), 0), tag(at(rbox(0.78, 0.3, 0.78, 0.03), 0, 0.5, 0), 0), tag(at(rbox(0.56, 0.22, 0.56, 0.03), 0, 0.76, 0), 0),
      tag(at(rbox(0.36, 0.1, 0.36, 0.02), 0, 0.92, 0), 0), tag(at(rbox(0.05, 0.62, 0.9, 0.015), -0.42, 0.33, 0), 3), tag(at(rbox(0.05, 0.62, 0.9, 0.015), 0.42, 0.33, 0), 3),
      tag(at(rbox(1.02, 0.014, 1.02, 0.005), 0, 0.352, 0), 1), tag(at(rbox(0.8, 0.014, 0.8, 0.005), 0, 0.652, 0), 1), tag(at(rbox(0.58, 0.014, 0.58, 0.005), 0, 0.872, 0), 1),
      tag(at(new THREE.CylinderGeometry(0.01, 0.025, 0.14, 6), 0, 1.04, 0), 2)]),
  ];
  const cityU = { uT: { value: 0 }, uBase: { value: waterY } };
  const cityMat = (cell, winK) => { const u = { uCell: { value: new THREE.Vector2(cell[0], cell[1]) }, uWinK: { value: winK } };
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a0b55, roughness: 0.55, metalness: 0.45, envMapIntensity: 0.55 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, cityU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aB; attribute float aPart; varying vec3 vWS, vNS, vLoc; varying vec4 vB; varying float vPart;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n vWS = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vNS = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal); vB = aB; vLoc = position; vPart = aPart;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWS, vNS, vLoc; varying vec4 vB; varying float vPart; uniform float uBase, uWinK, uT; uniform vec2 uCell;\n${HASH_GLSL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec3 nS = normalize(vNS); float side = 1.0 - step(0.5, abs(nS.y));
          float uu = abs(nS.x) > 0.5 ? vWS.z : mod(vWS.x, 2048.0), hy = vWS.y - uBase;
          vec2 g = vec2(uu, hy) / uCell, cl = floor(g), f = fract(g);
          float floorLine = side * (1.0 - smoothstep(0.0, 0.06, abs(f.y - 0.06)));
          float mull = side * (1.0 - smoothstep(0.0, 0.05, abs(f.x - 0.5))) * step(0.5, sbH(vec2(cl.x, vB.x * 9.0)));
          diffuseColor.rgb *= (1.0 - floorLine * 0.55 - mull * 0.3) * (0.8 + 0.4 * sbH(cl * 0.37 + vB.x));
          if (vPart > 2.5) diffuseColor.rgb *= 0.55;`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.2, 0.75, step(0.5, abs(nS.y)));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float win = side * step(0.22, f.x) * step(f.x, 0.74) * step(0.26, f.y) * step(f.y, 0.78) * step(uCell.y, hy) * step(vPart, 0.5);
          float hh = sbH(cl + vB.x * 131.0), lit = step(0.52, hh) * step(hy, vB.y - uCell.y * 0.4);
          vec3 neon = vB.z < 0.5 ? vec3(0.0, 0.87, 1.0) : vB.z < 1.5 ? vec3(1.0, 0.03, 0.68) : vB.z < 2.5 ? vec3(0.2, 1.0, 0.04) : vB.z < 3.5 ? vec3(1.0, 0.75, 0.07) : vec3(0.25, 0.2, 1.0);
          vec3 wc = hh > 0.88 ? neon * 1.3 : mix(vec3(1.0, 0.82, 0.58), vec3(0.6, 0.85, 1.0), step(0.75, hh));
          // a neon sign on some fronts
          float sy0 = vB.y * 0.32, sh0 = uCell.y * 1.2, front = step(0.5, nS.z);
          vec2 sq = vec2(abs(vLoc.x) / 0.3, (hy - sy0) / sh0);
          float inSign = front * step(0.7, vB.w) * step(sq.x, 1.0) * step(0.0, sq.y) * step(sq.y, 1.0) * step(vPart, 0.5);
          float frame = inSign * step(0.84, max(abs(sq.y - 0.5) * 2.0, sq.x)), bar = inSign * step(abs(sq.y - 0.5), 0.13) * step(sq.x, 0.25 + vB.w * 0.6);
          win *= 1.0 - inSign;
          float crown = step(0.5, vPart) * step(vPart, 1.5), aer = step(1.5, vPart) * step(vPart, 2.5);
          float blink = step(0.0, sin(uT * 3.0 + vB.x * 40.0)) * smoothstep(0.7, 1.0, vLoc.y);
          totalEmissiveRadiance = wc * win * lit * uWinK + neon * (frame + bar) * 2.2 * uWinK + neon * crown * 2.4 * uWinK + vec3(1.0, 0.08, 0.2) * aer * blink * 4.0;`);
    };
    return mat;
  };
  const cityLayer = (n, z, span, w0, w1, h0, h1, cell, winK) => {
    const mat = cityMat(cell, winK), B = [], groups = [[], [], []];
    for (let i = 0; i < n; i++) { const w = w0 + rnd() * (w1 - w0), h = (h0 + rnd() * (h1 - h0)) * (rnd() < 0.14 ? 1.5 : 1), a = Math.floor(rnd() * 3);
      const b = { bx: (i + rnd() * 0.4) / n * span, w, h, d: w * (0.6 + rnd() * 0.6), s: rnd(), a, v: [rnd(), h, i % 5, rnd()] }; B.push(b); groups[a].push(b); }
    const meshes = groups.map((G, a) => { const geo = ARCH[a].clone(), aB = new Float32Array(Math.max(1, G.length) * 4);
      G.forEach((b, j) => aB.set(b.v, j * 4)); geo.setAttribute("aB", new THREE.InstancedBufferAttribute(aB, 4));
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, G.length)); m.count = G.length; m.frustumCulled = false; scene.add(m); return { m, G }; });
    return { meshes, mat, span, z };
  };
  const cityFar = cityLayer(44, -420, 1100, 9, 17, 18, 56, [2.4, 3.0], 0.42), cityMid = cityLayer(42, -200, 540, 4, 8, 6, 20, [1.1, 1.4], 0.85);
  // the far shore: a stone embankment under each skyline row so the towers stand on land, a darker sea wall, and promenade lamps along the lip
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x4a3a6e, map: SURF.tower.map, roughnessMap: SURF.tower.rough, bumpMap: SURF.tower.bump, bumpScale: 1, roughness: 1, metalness: 0.1, envMapIntensity: 0.35 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffc27a });
  lampMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vLX;").replace("#include <project_vertex>", "#include <project_vertex>\n vLX = (modelMatrix * vec4(transformed, 1.0)).x;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLX;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n float lf = abs(fract(vLX * 0.22) - 0.5); diffuseColor.rgb *= 0.12 + 2.4 * (1.0 - smoothstep(0.05, 0.14, lf));");
  };
  const quay = (L, h, d, lip) => {
    const w = L.span * 1.25, g = boxUV(parts([[rbox(w, h, d, Math.min(0.3, h * 0.2))], [rbox(w, h * 0.35, d * 0.06, 0.05), 0, h * 0.5, d * 0.47]]), 0.35);
    const m = new THREE.Mesh(g, quayMat), lamp = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.16, 0.05), lampMat);
    m.receiveShadow = true; m.frustumCulled = lamp.frustumCulled = false; scene.add(m, lamp);
    Object.assign(L, { qh: h, quay: m, lamp, qd: d, lip }); };
  quay(cityFar, 2.6, 70, 16); quay(cityMid, 1.2, 34, 9);

  // ---------- the islands: one dune strip rebuilt each frame from the game's own ground ----------
  const NC = q === "high" ? 330 : q === "medium" ? 250 : 180, CMAX = 900, R0 = 0.25;
  const zOfDrop = (dr) => dr < R0 ? Math.sqrt(R0 * dr) : R0 + (dr - R0) * 0.12;             // a rounded crest, then a steep face down to the sea
  const dropB = (a) => 0.6 * a * a / (a + 0.5) + 0.04 * a * a;                                // the long back slope
  const FD = [0.004, 0.02, 0.06, 0.13, 0.25, 0.5, 0.9, 1.5, 2.3, 3.2, 4.3, 5.6, 7.2, 9.2, 11.6, 14.5, 18, 22.5, 28, 35, 44];
  const ZB = [-34, -26, -19.5, -14.5, -10.5, -7.5, -5.2, -3.5, -2.2, -1.3, -0.65, -0.25, -0.08], NB = ZB.length, R = NB + 1 + FD.length;
  const nV = CMAX * R;
  const tPos = new Float32Array(nV * 3), tNor = new Float32Array(nV * 3), tCol = new Float32Array(nV * 3), tCre = new Float32Array(nV * 3), tPat = new Float32Array(nV), tDrop = new Float32Array(nV);
  const tIdx = new Uint32Array((CMAX - 1) * (R - 1) * 6);
  for (let i = 0, o = 0; i < CMAX - 1; i++) for (let r = 0; r < R - 1; r++) { const a = i * R + r, b = (i + 1) * R + r; tIdx[o++] = a; tIdx[o++] = a + 1; tIdx[o++] = b; tIdx[o++] = b; tIdx[o++] = a + 1; tIdx[o++] = b + 1; }
  const tGeo = new THREE.BufferGeometry();
  const aPos = attr(tPos, 3), aNor = attr(tNor, 3), aCol = attr(tCol, 3), aCre = attr(tCre, 3), aPat = attr(tPat, 1), aDrp = attr(tDrop, 1);
  tGeo.setAttribute("position", aPos); tGeo.setAttribute("normal", aNor); tGeo.setAttribute("color", aCol); tGeo.setAttribute("aCrest", aCre); tGeo.setAttribute("aPat", aPat); tGeo.setAttribute("aDrop", aDrp);
  tGeo.setIndex(new THREE.BufferAttribute(tIdx, 1));
  const terrU = { uT: { value: 0 }, uWaterY: { value: waterY }, uFoam: { value: new THREE.Color() } };
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.5 });
  terrainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, terrU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aCrest; attribute float aPat, aDrop; varying vec3 vWS, vNW, vCrest; varying float vPat, vDrop;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n vWS = (modelMatrix * vec4(transformed, 1.0)).xyz; vNW = normalize(mat3(modelMatrix) * objectNormal); vCrest = aCrest; vPat = aPat; vDrop = aDrop;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vWS, vNW, vCrest; varying float vPat, vDrop; uniform float uT, uWaterY; uniform vec3 uFoam;
        ${HASH_GLSL}
        float sbLine(float d, float hw, float fw){ return 1.0 - smoothstep(hw - fw, hw + fw, d); }
        // each island's pattern, in game units below the crest (dr) and across the world (g), exactly as the 2D game paints it
        float sbPattern(float P, vec2 g, float dr, float fw){
          if (P < 0.5) { float k = floor(dr / 34.0 + 0.5); return (k >= 1.0 && k <= 6.0) ? sbLine(abs(dr - k * 34.0), 7.0, fw) * (mod(k, 2.0) > 0.5 ? 0.95 : 0.45) : 0.0; }
          if (P < 1.5) { float sp = 34.0, row = floor(g.y / sp + 0.5), off = mod(row, 2.0) * sp * 0.5; vec2 c = vec2(floor((g.x - off) / sp + 0.5) * sp + off, row * sp); return sbLine(length(g - c), 5.0, fw); }
          if (P < 2.5) { float s = mod(g.x + g.y, 60.0); return sbLine(min(s, 60.0 - s), 7.0, fw) * 1.1; }
          if (P < 3.5) { float s = mod(g.x, 50.0), k = floor(dr / 40.0 + 0.5); return max(sbLine(min(s, 50.0 - s), 1.2, fw), (k >= 1.0 && k <= 8.0) ? sbLine(abs(dr - k * 40.0), 1.2, fw) : 0.0); }
          float per = P > 4.5 ? 24.0 : 40.0, amp = P > 4.5 ? 10.0 : 16.0, ph = mod(g.x, per) / per, z = (ph < 0.5 ? ph : 1.0 - ph) * 2.0 * amp;
          float d2 = dr - z, k = floor(d2 / 42.0 + 0.5); return (k >= 1.0 && k <= 6.0) ? sbLine(abs(d2 - k * 42.0), 2.0, fw) : 0.0;
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 nWo = normalize(vNW);
        vec2 gW = vec2(mod(vWS.x * 40.0, 81600.0), -vWS.y * 40.0);
        float fwD = fwidth(vDrop) * 0.8 + fwidth(gW.x) * 0.25 + 0.3, Pi = floor(vPat + 0.5);
        float pat = vDrop > 0.0 ? sbPattern(Pi, gW, vDrop, fwD) : 0.0;
        // a straight bevel on each stripe: lit along its upper edge, shaded along its lower edge
        float bev = 3.5 + fwD, patU = vDrop > bev ? sbPattern(Pi, gW + vec2(0.0, bev), vDrop - bev, fwD) : 0.0, patD = vDrop > 0.0 ? sbPattern(Pi, gW - vec2(0.0, bev), vDrop + bev, fwD) : 0.0;
        float bTop = clamp(pat - patU, 0.0, 1.0), bLow = clamp(pat - patD, 0.0, 1.0);
        vec2 rp = vec2(mod(vWS.x, 2040.0), vWS.y + vWS.z * 0.3);
        float gk = 1.0 - smoothstep(0.004, 0.03, fwidth(rp.x));
        float grain = mix(0.5, sbH(floor(rp * 70.0)), gk);                       // fine sand grain, too small to bend any line
        float tone = sbN(vec2(rp.x * 0.04, 3.1));                                  // slow, even shifts in sand colour along the shore
        float wet = 1.0 - smoothstep(0.05, 1.3, vWS.y - uWaterY);
        diffuseColor.rgb *= (0.93 + 0.14 * grain) * (0.92 + 0.16 * tone);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.55, 0.72), wet * 0.75);   // darker wet sand at the waterline
        float seam = clamp(pat * (1.0 - pat) * 4.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vCrest, pat * 0.4);                // the island's stripes, straight and even like the original
        diffuseColor.rgb *= (1.0 - seam * 0.1) * (1.0 + 0.3 * bTop - 0.25 * bLow);  // laid into the sand with a clean bevel`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.88 + 0.24 * grain) - wet * 0.62 - pat * 0.38, 0.12, 1.0);   // stripes and wet sand have a soft sheen`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        float rph = rp.y * 13.0 + sbN(rp * vec2(0.25, 0.6)) * 0.6;                  // low, even wind ripples on the gentle top slopes
        float rk = (1.0 - smoothstep(0.6, 2.2, fwidth(rph))) * 0.22 * smoothstep(0.3, 0.75, nWo.y) * (1.0 - wet) * (1.0 - pat);
        vec3 pert = vec3(0.0, cos(rph) * rk, 0.0);
        vec2 gc = floor(rp * 55.0); pert += vec3(sbH(gc) - 0.5, 0.0, sbH(gc + 3.7) - 0.5) * 0.16 * gk * (1.0 - pat * 0.7);
        pert -= nWo * dot(nWo, pert);
        normal = normalize(normal + (viewMatrix * vec4(pert, 0.0)).xyz);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float foam = (1.0 - smoothstep(0.0, 0.55, vWS.y - uWaterY)) * smoothstep(0.35, 0.75, sbN(vec2(rp.x * 2.6 - uT * 0.8, vWS.z * 3.0 + uT * 0.5)));
        vec2 sc = floor(rp * 34.0); float spark = step(0.9968, sbH(sc)) * (0.5 + 0.5 * sin(uT * 5.0 + sbH(sc + 7.0) * 40.0)) * gk;
        totalEmissiveRadiance = diffuseColor.rgb * 0.1 + vCrest * (pat * 0.09 + spark * 1.1) + uFoam * foam * 0.9;`);
  };
  const terrain = new THREE.Mesh(tGeo, terrainMat); terrain.frustumCulled = false; terrain.receiveShadow = true; scene.add(terrain);

  // ---------- the crest rail: a glowing core between two beveled metal guide channels ----------
  const TS = 8, PROF = (() => { const hw = 0.085, hh = 0.06, c = 0.025; return [[-hh, -hw + c], [-hh + c, -hw], [hh - c, -hw], [hh, -hw + c], [hh, hw - c], [hh - c, hw], [-hh + c, hw], [-hh, hw - c]]; })();
  const CHZ = [0.34, -0.34];
  const mkSweep = (verts) => { const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), cl = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), idx = new Uint32Array(verts * 6);
    const g = new THREE.BufferGeometry(), A = { pos: attr(pos, 3), nor: attr(nor, 3), cl: attr(cl, 3), uv: attr(uv, 2), idx: attr(idx, 1) };
    g.setAttribute("position", A.pos); g.setAttribute("normal", A.nor); g.setAttribute("color", A.cl); g.setAttribute("uv", A.uv); g.setIndex(A.idx);
    return { g, A, pos, nor, cl, uv, idx }; };
  const coreSw = mkSweep(CMAX * TS), chanSw = mkSweep(CMAX * PROF.length * 2);
  const crestCore = new THREE.Mesh(coreSw.g, new THREE.MeshBasicMaterial({ vertexColors: true })); crestCore.frustumCulled = false; scene.add(crestCore);
  const railMat = new THREE.MeshStandardMaterial({ color: 0xb4b8e0, vertexColors: true, map: SURF.metal.map, roughnessMap: SURF.metal.rough, bumpMap: SURF.metal.bump, bumpScale: 0.6, metalness: 0.92, roughness: 0.8, envMapIntensity: 1.6 });
  const crestChan = new THREE.Mesh(chanSw.g, railMat); crestChan.frustumCulled = false; crestChan.receiveShadow = true; crestChan.castShadow = true; scene.add(crestChan);
  // pylons behind the rail, every few metres: a beveled post, a collar and a lit cap in the island's crest colour
  const PYN = 48, pyPost = new THREE.InstancedMesh(boxUV(parts([[rbox(0.18, 1.3, 0.18, 0.04)], [rbox(0.28, 0.12, 0.28, 0.04), 0, 0.42], [rbox(0.26, 0.08, 0.26, 0.03), 0, -0.1], [new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), 0, 0.85]]), 3), MAT.gun, PYN);
  const pyCap = new THREE.InstancedMesh(parts([[rbox(0.22, 0.07, 0.22, 0.02), 0, 0.68], [new THREE.SphereGeometry(0.06, 10, 6), 0, 1.18]]), new THREE.MeshBasicMaterial({ color: 0xffffff }), PYN);
  for (const m of [pyPost, pyCap]) { m.frustumCulled = false; m.castShadow = m === pyPost; scene.add(m); }
  // rock outcrops on the back slopes, the faces and at the cliff feet, with glowing mineral veins
  const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.45;
      p.setXYZ(i, x * k, y * k * 0.72, z * k); }
    g.computeVertexNormals(); return boxUV(g, 0.9); })();
  const veinU = { uVein: { value: new THREE.Color() }, uT: { value: 0 } };
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: SURF.rock.map, roughnessMap: SURF.rock.rough, bumpMap: SURF.rock.bump, bumpScale: 2, roughness: 1, metalness: 0.05, flatShading: true, envMapIntensity: 0.6 });
  rockMat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, veinU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRW;").replace("#include <project_vertex>", "#include <project_vertex>\n vRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRW; uniform vec3 uVein; uniform float uT;\n${HASH_GLSL}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec2 vp = vec2(mod(vRW.x, 1024.0) * 2.2 + vRW.z * 1.3, vRW.y * 2.6);
        float vein = 1.0 - smoothstep(0.0, 0.035, abs(sbN(vp) - 0.5)); vein *= smoothstep(0.4, 0.7, sbN(vp * 0.37 + 5.0));
        totalEmissiveRadiance += uVein * vein * (1.6 + 0.6 * sin(uT * 2.0 + vRW.x));`); };
  const RK = 90, rocks = new THREE.InstancedMesh(rockGeo, rockMat, RK); rocks.frustumCulled = false; rocks.castShadow = true; rocks.receiveShadow = true; scene.add(rocks);

  const colX = new Float64Array(CMAX), colKind = new Uint8Array(CMAX), colTop = new Float64Array(CMAX), colC = new Float32Array(CMAX * 3);
  const themeInfo = new Map();
  const info = (T) => { let I = themeInfo.get(T); if (!I) { I = { pat: PAT[T.pat] ?? 0, crest: hex(T.crest || "#ffffff"), hill: T.type ? null : T.hill.map(hex) }; themeInfo.set(T, I); } return I; };
  const c0 = [0, 0, 0], c1 = [0, 0, 0], c2 = [0, 0, 0], cr = [0, 0, 0];
  const grad = (dropG, k, o) => {                                     // top -> middle -> deep colour with depth below the crest
    let a, b, t; if (dropG < 160) { a = c0; b = c1; t = dropG / 160; } else if (dropG < 520) { a = c1; b = c2; t = (dropG - 160) / 360; } else { a = c2; b = c2; t = 0; }
    tCol[o] = lin(a[0] + (b[0] - a[0]) * t) * k; tCol[o + 1] = lin(a[1] + (b[1] - a[1]) * t) * k; tCol[o + 2] = lin(a[2] + (b[2] - a[2]) * t) * k;
  };
  let nCols = 0;
  function buildIslands(xL, xR) {
    const span = xR - xL, step = Math.pow(2, Math.ceil(Math.log2(Math.max(1, span / NC)))), E = S.END;
    let n = 0, li = 0; while (li < E.length && E[li] < xL - step) li++;
    const add = (x, kind) => { colX[n] = x; colKind[n] = kind; n++; };
    for (let x = Math.floor(xL / step) * step - step; x <= xR + step && n < CMAX - 3; x += step) {
      while (li < E.length && E[li] < x && n < CMAX - 3) { const e = E[li++]; add(e, 2); add(e + 0.5, 3); }   // the cliff at the end of an island
      add(x, 0);
    }
    nCols = n;
    for (let i = 0; i < n; i++) {
      const x = colX[i], kind = colKind[i]; let top = YB, k = S.islandAt(x), land = kind !== 3;
      if (land) { let g = S.groundY(x); if (g >= S.ABYSS) { const nose = S.noseY(x, k); if (nose !== null) { g = nose; k++; } else land = false; } if (land) top = Y(g); }
      if (kind === 0 && !land) colKind[i] = 1;
      colTop[i] = top;
      const v0 = i * R, T = S.isl(k), I = info(T);
      if (kind === 3) {                                                // the foot of the cliff: straight below the lip
        const p = (i - 1) * R;
        for (let r = 0; r < R; r++) { const o = (v0 + r) * 3, po = (p + r) * 3; tPos[o] = x * U; tPos[o + 1] = YB; tPos[o + 2] = tPos[po + 2];
          tCol[o] = lin(c2[0]); tCol[o + 1] = lin(c2[1]); tCol[o + 2] = lin(c2[2]); tCre[o] = tCre[po]; tCre[o + 1] = tCre[po + 1]; tCre[o + 2] = tCre[po + 2];
          tPat[v0 + r] = tPat[p + r]; tDrop[v0 + r] = r < NB ? tDrop[p + r] : (colTop[i - 1] - YB) / U; }
        continue;
      }
      if (T.type) { const h = S.hillAt(k, x)[0]; for (let j = 0; j < 3; j++) { c0[j] = h[j]; c1[j] = h[j] * 0.7; c2[j] = h[j] * 0.2; cr[j] = h[j] + (255 - h[j]) * 0.55; } }
      else { const H3 = I.hill; for (let j = 0; j < 3; j++) { c0[j] = H3[0][j]; c1[j] = H3[1][j]; c2[j] = H3[2][j]; cr[j] = I.crest[j]; } }
      const crL0 = lin(cr[0]), crL1 = lin(cr[1]), crL2 = lin(cr[2]); colC[i * 3] = crL0; colC[i * 3 + 1] = crL1; colC[i * 3 + 2] = crL2;
      const full = Math.max(0, top - YB);
      for (let r = 0; r < R; r++) {
        let z, dr;
        if (r < NB) { z = ZB[r]; dr = Math.min(dropB(-z), full); } else if (r === NB) { z = 0; dr = 0; } else { dr = Math.min(FD[r - NB - 1], full); z = zOfDrop(dr); }
        const v = v0 + r, o = v * 3;
        tPos[o] = x * U; tPos[o + 1] = top - dr; tPos[o + 2] = z;
        grad(dr / U, r < NB ? 0.82 : 1, o);
        tCre[o] = crL0; tCre[o + 1] = crL1; tCre[o + 2] = crL2; tPat[v] = I.pat; tDrop[v] = r < NB ? -dr / U : dr / U;
      }
    }
    // normals from the grid (one-sided next to a cliff, flat out across the cliff itself)
    for (let i = 0; i < n; i++) {
      const kind = colKind[i];
      if (kind === 2 || kind === 3) { for (let r = 0; r < R; r++) { const o = (i * R + r) * 3; tNor[o] = 1; tNor[o + 1] = 0; tNor[o + 2] = 0; } continue; }
      let iL = i - 1, iR = i + 1; if (iL < 0 || colKind[iL] === 3) iL = i; if (iR >= n || colKind[iR] === 2) iR = i;
      for (let r = 0; r < R; r++) {
        const o = (i * R + r) * 3, oL = (iL * R + r) * 3, oR = (iR * R + r) * 3, oa = (i * R + Math.max(0, r - 1)) * 3, ob = (i * R + Math.min(R - 1, r + 1)) * 3;
        const dxx = tPos[oR] - tPos[oL], dxy = tPos[oR + 1] - tPos[oL + 1], dxz = tPos[oR + 2] - tPos[oL + 2];
        const drx = tPos[ob] - tPos[oa], dry = tPos[ob + 1] - tPos[oa + 1], drz = tPos[ob + 2] - tPos[oa + 2];
        let nx = dry * dxz - drz * dxy, ny = drz * dxx - drx * dxz, nz = drx * dxy - dry * dxx; const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) { nx = 0; ny = 1; nz = 0; } else { nx /= l; ny /= l; nz /= l; }
        tNor[o] = nx; tNor[o + 1] = ny; tNor[o + 2] = nz;
      }
    }
    const nv = n * R; touch(aPos, nv * 3); touch(aNor, nv * 3); touch(aCol, nv * 3); touch(aCre, nv * 3); touch(aPat, nv); touch(aDrp, nv);
    tGeo.setDrawRange(0, Math.max(0, n - 1) * (R - 1) * 6);
  }
  function buildCrest(sc) {
    const rT = Math.max(Math.max(1.15 / sc, 2.1) * U, 0.06), lift = rT * 0.55, n = nCols, P = PROF.length;
    let nv = 0, ni = 0, prevOk = false, cv = 0, ci = 0, dist = 0, px = 0, py = 0;
    const C = coreSw, H = chanSw;
    for (let i = 0; i < n; i++) {
      const ok = (colKind[i] === 0 || colKind[i] === 2) && colTop[i] > waterY - 0.5;
      if (!ok) { prevOk = false; continue; }
      let iL = Math.max(0, i - 1), iR = Math.min(n - 1, i + 1); const x = colX[i] * U, y = colTop[i] + lift;
      if (colKind[iL] === 1 || colKind[iL] === 3) iL = i; if (colKind[iR] === 1 || colKind[iR] === 3) iR = i;
      let tx = (colX[iR] - colX[iL]) * U, ty = colTop[iR] - colTop[iL]; const tl = Math.hypot(tx, ty); if (tl < 1e-7) { tx = 1; ty = 0; } else { tx /= tl; ty /= tl; }
      const nx = -ty, ny = tx;
      if (prevOk) dist += Math.hypot(x - px, y - py); else dist = x; px = x; py = y;
      const g = colKind[i] === 2 ? 2.2 : 2.6, kr = colC[i * 3], kg = colC[i * 3 + 1], kb = colC[i * 3 + 2];
      // the glowing core
      for (let j = 0; j < TS; j++) { const a = (j / TS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), o = (nv + j) * 3;
        C.pos[o] = x + nx * ca * rT; C.pos[o + 1] = y + ny * ca * rT; C.pos[o + 2] = sa * rT; C.nor[o] = nx * ca; C.nor[o + 1] = ny * ca; C.nor[o + 2] = sa;
        C.cl[o] = kr * g; C.cl[o + 1] = kg * g; C.cl[o + 2] = kb * g; }
      if (prevOk) { const a0 = nv - TS; for (let j = 0; j < TS; j++) { const j1 = (j + 1) % TS; C.idx[ni++] = a0 + j; C.idx[ni++] = nv + j; C.idx[ni++] = a0 + j1; C.idx[ni++] = a0 + j1; C.idx[ni++] = nv + j; C.idx[ni++] = nv + j1; } }
      nv += TS;
      // the two metal channels, tinted a little toward the island's crest colour
      for (let s = 0; s < 2; s++) { const zc = CHZ[s], base = cv;
        for (let j = 0; j < P; j++) { const [a, b] = PROF[j], o = (cv + j) * 3, la = Math.hypot(a, b) || 1;
          H.pos[o] = x + nx * (a - 0.02); H.pos[o + 1] = y - lift + ny * (a - 0.02) + 0.03; H.pos[o + 2] = zc + b;
          H.nor[o] = nx * a / la; H.nor[o + 1] = ny * a / la; H.nor[o + 2] = b / la;
          H.cl[o] = 0.75 + kr * 0.25; H.cl[o + 1] = 0.75 + kg * 0.25; H.cl[o + 2] = 0.75 + kb * 0.25;
          H.uv[(cv + j) * 2] = dist * 2.0; H.uv[(cv + j) * 2 + 1] = j / P * 0.5 + s * 0.5; }
        if (prevOk) { const a0 = base - P * 2; for (let j = 0; j < P; j++) { const j1 = (j + 1) % P; H.idx[ci++] = a0 + j; H.idx[ci++] = base + j; H.idx[ci++] = a0 + j1; H.idx[ci++] = a0 + j1; H.idx[ci++] = base + j; H.idx[ci++] = base + j1; } }
        cv += P; }
      prevOk = true;
    }
    touch(C.A.pos, nv * 3); touch(C.A.nor, nv * 3); touch(C.A.cl, nv * 3); touch(C.A.idx, ni); C.g.setDrawRange(0, ni);
    touch(H.A.pos, cv * 3); touch(H.A.nor, cv * 3); touch(H.A.cl, cv * 3); touch(H.A.uv, cv * 2); touch(H.A.idx, ci); H.g.setDrawRange(0, ci);
  }
  const fhash = (k) => { const h = Math.sin(k * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };
  function scatter(xL, xR, t) {
    // pylons
    let np = 0; const E = S.END, SP = 300;
    for (let k = Math.floor(xL / SP); k * SP <= xR && np < PYN; k++) { const x = k * SP, gY = S.groundY(x); if (gY >= S.ABYSS) continue;
      let nearEnd = false; for (let e = 0; e < E.length; e++) if (Math.abs(E[e] - x) < 90) { nearEnd = true; break; } if (nearEnd) continue;
      const I = info(S.isl(S.islandAt(x))), cc = I.crest;
      M.compose(V3.set(X(x), Y(gY) - 0.5, -0.62), Q.identity(), SC3.setScalar(1)); pyPost.setMatrixAt(np, M); pyCap.setMatrixAt(np, M);
      const pulse = 2.2 + 1.2 * Math.max(0, Math.sin(t * 4 - k * 0.9)); pyCap.setColorAt(np, C3.setRGB(lin(cc[0]) * pulse, lin(cc[1]) * pulse, lin(cc[2]) * pulse)); np++; }
    pyPost.count = pyCap.count = np; pyPost.instanceMatrix.needsUpdate = pyCap.instanceMatrix.needsUpdate = true; if (pyCap.instanceColor) pyCap.instanceColor.needsUpdate = true;
    // rocks
    let nr = 0; const RS = 170;
    const put = (x, y, z, s, k, tint) => { if (nr >= RK) return; E3.set(fhash(k + 4) * 6.28, fhash(k + 5) * 6.28, fhash(k + 6) * 0.6); M.compose(V3.set(x, y, z), Q.setFromEuler(E3), SC3.set(s * (0.8 + fhash(k + 7) * 0.6), s, s * (0.8 + fhash(k + 8) * 0.5)));
      rocks.setMatrixAt(nr, M); rocks.setColorAt(nr, C3.setRGB(lin(tint[0]) * 0.55 + 0.04, lin(tint[1]) * 0.55 + 0.03, lin(tint[2]) * 0.55 + 0.06)); nr++; };
    for (let k = Math.floor(xL / RS); k * RS <= xR; k++) { const x = (k + fhash(k) * 0.6) * RS, gY = S.groundY(x); if (gY >= S.ABYSS) continue;
      const top = Y(gY), full = top - YB, h1 = fhash(k + 1), h2 = fhash(k + 2), h3 = fhash(k + 3), I = info(S.isl(S.islandAt(x))), tint = I.hill ? I.hill[2] : [70, 40, 110];
      if (h1 < 0.55) { const z = -(1.8 + h2 * 12), dr = dropB(-z); if (dr < full - 0.2) put(X(x), top - dr + 0.08, z, 0.35 + h3 * (0.8 + h2 * 1.2), k, tint); }
      if (h3 > 0.7) { const z = -(4 + h1 * 9), dr = dropB(-z); if (dr < full - 0.2) put(X(x) + 0.8, top - dr + 0.06, z, 0.3 + h2 * 0.5, k + 50, tint); }
    }
    for (let e = 0; e < E.length; e++) { const x = E[e]; if (x < xL - 100 || x > xR + 100) continue; const I = info(S.isl(e)), tint = I.hill ? I.hill[2] : [70, 40, 110];
      for (let j = 0; j < 4; j++) put(X(x) - 0.2 + fhash(e * 9 + j) * 0.9, waterY + 0.2 + j * 0.15, -1.5 + j * 1.1, 0.5 + fhash(e * 7 + j) * 0.7, e * 13 + j, tint); }
    rocks.count = nr; rocks.instanceMatrix.needsUpdate = true; if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  }
  // ---------- glow points: sparks, spray, halos ----------
  const GP = 1600, gPos = new Float32Array(GP * 3), gCol = new Float32Array(GP * 3), gSize = new Float32Array(GP);
  const gGeo = new THREE.BufferGeometry(), gaPos = attr(gPos, 3), gaCol = attr(gCol, 3), gaSize = attr(gSize, 1);
  gGeo.setAttribute("position", gaPos); gGeo.setAttribute("aCol", gaCol); gGeo.setAttribute("aSize", gaSize);
  const glowU = { uPx: { value: 600 } };
  const glowPts = new THREE.Points(gGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: glowU,
    vertexShader: "attribute float aSize; attribute vec3 aCol; varying vec3 vC; uniform float uPx; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uPx / -mv.z, 1.0, 512.0); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 1.7); gl_FragColor = vec4(vC * a, 1.0); }" }));
  glowPts.frustumCulled = false; glowPts.renderOrder = 5; scene.add(glowPts);
  let ng = 0;
  const glow = (x, y, z, size, r, g, b) => { if (ng >= GP) return; const o = ng * 3; gPos[o] = x; gPos[o + 1] = y; gPos[o + 2] = z; gCol[o] = r; gCol[o + 1] = g; gCol[o + 2] = b; gSize[ng++] = size; };

  // ---------- ribbons: trail, scarf, lightning, meteors ----------
  const ribbon = (maxPts, mat, soft = false) => { const VP = soft ? 3 : 2, pos = new Float32Array(maxPts * VP * 3), cl = new Float32Array(maxPts * VP * 3), idx = new Uint16Array((maxPts - 1) * 6 * (VP - 1));
    for (let i = 0, o = 0; i < maxPts - 1; i++) for (let k = 0; k < VP - 1; k++) { const a = i * VP + k, b = a + VP; idx[o++] = a; idx[o++] = a + 1; idx[o++] = b; idx[o++] = b; idx[o++] = a + 1; idx[o++] = b + 1; }
    const g = new THREE.BufferGeometry(), ap = attr(pos, 3), ac = attr(cl, 3); g.setAttribute("position", ap); g.setAttribute("color", ac); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(maxPts * VP * 3).map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
    // pts: [x, y] in game units, width(i), colour(i) -> [r, g, b]
    return { mesh: m, set(pts, z, width, colour) {
      const n = Math.min(pts.length, maxPts);
      for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const w = width(i, n), c = colour(i, n), o = i * VP * 3;
        pos[o] = X(pts[i][0] + nx * w); pos[o + 1] = Y(pts[i][1] + ny * w); pos[o + 2] = z; const e = o + (VP - 1) * 3; pos[e] = X(pts[i][0] - nx * w); pos[e + 1] = Y(pts[i][1] - ny * w); pos[e + 2] = z;
        if (soft) { pos[o + 3] = X(pts[i][0]); pos[o + 4] = Y(pts[i][1]); pos[o + 5] = z; cl[o] = cl[o + 1] = cl[o + 2] = cl[e] = cl[e + 1] = cl[e + 2] = 0; cl[o + 3] = c[0]; cl[o + 4] = c[1]; cl[o + 5] = c[2]; }
        else { cl[o] = cl[e] = c[0]; cl[o + 1] = cl[e + 1] = c[1]; cl[o + 2] = cl[e + 2] = c[2]; } }
      touch(ap, n * VP * 3); touch(ac, n * VP * 3); g.setDrawRange(0, Math.max(0, n - 1) * 6 * (VP - 1)); m.visible = n > 1; } };
  };
  const addMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const trailGlow = ribbon(30, addMat(), true), trailCore = ribbon(30, addMat());
  const scarfR = ribbon(8, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0xff2bd6, emissiveIntensity: 0.7, side: THREE.DoubleSide }));
  const boltMat = addMat(); boltMat.depthTest = false; const bolt = ribbon(9, boltMat); bolt.mesh.renderOrder = 1001;
  // meteors: one quad each, dim at the tail
  const MET = 24, mPos = new Float32Array(MET * 4 * 3), mCl = new Float32Array(MET * 4 * 3), mIdx = new Uint16Array(MET * 6);
  for (let i = 0; i < MET; i++) { const a = i * 4, o = i * 6; mIdx[o] = a; mIdx[o + 1] = a + 1; mIdx[o + 2] = a + 2; mIdx[o + 3] = a + 2; mIdx[o + 4] = a + 1; mIdx[o + 5] = a + 3; }
  const mGeo = new THREE.BufferGeometry(), maPos = attr(mPos, 3), maCl = attr(mCl, 3); mGeo.setAttribute("position", maPos); mGeo.setAttribute("color", maCl); mGeo.setIndex(new THREE.BufferAttribute(mIdx, 1));
  const metMesh = new THREE.Mesh(mGeo, addMat()); metMesh.frustumCulled = false; scene.add(metMesh);
  // dashed lines: the flight path and the echo's beam
  const dashLine = (maxPts) => { const pos = new Float32Array(maxPts * 2 * 3), cl = new Float32Array(maxPts * 2 * 3), s = new Float32Array(maxPts * 2), idx = new Uint16Array((maxPts - 1) * 6);
    for (let i = 0, o = 0; i < maxPts - 1; i++) { const a = i * 2; idx[o++] = a; idx[o++] = a + 1; idx[o++] = a + 2; idx[o++] = a + 2; idx[o++] = a + 1; idx[o++] = a + 3; }
    const g = new THREE.BufferGeometry(), ap = attr(pos, 3), ac = attr(cl, 3), as = attr(s, 1); g.setAttribute("position", ap); g.setAttribute("aCol", ac); g.setAttribute("aS", as); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const u = { uOff: { value: 0 }, uDash: { value: 20 }, uGap: { value: 16 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
      vertexShader: "attribute vec3 aCol; attribute float aS; varying vec3 vC; varying float vS; void main(){ vC = aCol; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uOff, uDash, uGap; varying vec3 vC; varying float vS; void main(){ float f = mod(vS + uOff, uDash + uGap); if (f > uDash) discard; gl_FragColor = vec4(vC, 1.0); }" }));
    m.frustumCulled = false; scene.add(m);
    return { mesh: m, u, set(pts, z, w, colour) { const n = Math.min(pts.length, maxPts); let acc = 0;
      for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const c = colour(i, n), o = i * 6;
        pos[o] = X(pts[i][0] + nx * w); pos[o + 1] = Y(pts[i][1] + ny * w); pos[o + 2] = z; pos[o + 3] = X(pts[i][0] - nx * w); pos[o + 4] = Y(pts[i][1] - ny * w); pos[o + 5] = z;
        cl[o] = cl[o + 3] = c[0]; cl[o + 1] = cl[o + 4] = c[1]; cl[o + 2] = cl[o + 5] = c[2]; s[i * 2] = s[i * 2 + 1] = acc; }
      touch(ap, n * 6); touch(ac, n * 6); touch(as, n * 2); g.setDrawRange(0, Math.max(0, n - 1) * 6); m.visible = n > 1; } };
  };
  const arcLine = dashLine(41), echoBeam = dashLine(12);

  // ---------- rings (shock waves) ----------
  const RN = 16, ringGeo = new THREE.PlaneGeometry(2, 2), rCol = new Float32Array(RN * 3), rW = new Float32Array(RN);
  ringGeo.setAttribute("aCol", new THREE.InstancedBufferAttribute(rCol, 3)); ringGeo.setAttribute("aW", new THREE.InstancedBufferAttribute(rW, 1));
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "attribute vec3 aCol; attribute float aW; varying vec2 vL; varying vec3 vC; varying float vW; void main(){ vL = position.xy; vC = aCol; vW = aW; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vL; varying vec3 vC; varying float vW; void main(){ float r = length(vL), fw = fwidth(r) * 1.2; float a = 1.0 - smoothstep(vW - fw, vW + fw, abs(r - (1.0 - vW))); if (a <= 0.001) discard; gl_FragColor = vec4(vC * a, 1.0); }" }), RN);
  rings.frustumCulled = false; scene.add(rings);

  const tipTr = [ribbon(26, addMat(), true), ribbon(26, addMat(), true)], tipHist = [[], []];
  const M = new THREE.Matrix4(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q = new THREE.Quaternion(), SC3 = new THREE.Vector3(), E3 = new THREE.Euler(), C3 = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);

  // ---------- particles: streaking sparks (additive) and soft dust (blended), simulated here, thrown by every action ----------
  const SPN = 900, sp = new Float32Array(SPN * 14);                         // x y z vx vy vz life max size r g b grav drag
  let spHead = 0, spMul = lvl >= 3 ? 1 : lvl === 2 ? 0.7 : 0.4;
  const spPos = new Float32Array(SPN * 4 * 3), spCol = new Float32Array(SPN * 4 * 3), spUV = new Float32Array(SPN * 4 * 2), spIdx = new Uint32Array(SPN * 6);
  for (let i = 0; i < SPN; i++) { const a = i * 4, o = i * 6; spIdx[o] = a; spIdx[o + 1] = a + 1; spIdx[o + 2] = a + 2; spIdx[o + 3] = a + 2; spIdx[o + 4] = a + 1; spIdx[o + 5] = a + 3;
    spUV.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8); }
  const spGeo = new THREE.BufferGeometry(), spaPos = attr(spPos, 3), spaCol = attr(spCol, 3); spGeo.setAttribute("position", spaPos); spGeo.setAttribute("aCol", spaCol); spGeo.setAttribute("aUV", new THREE.BufferAttribute(spUV, 2)); spGeo.setIndex(new THREE.BufferAttribute(spIdx, 1));
  const sparkMesh = new THREE.Mesh(spGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "attribute vec3 aCol; attribute vec2 aUV; varying vec3 vC; varying vec2 vU; void main(){ vC = aCol; vU = aUV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vC; varying vec2 vU; void main(){ float a = (1.0 - vU.y * vU.y) * (0.35 + 0.65 * vU.x); gl_FragColor = vec4(vC * a, 1.0); }" }));
  sparkMesh.frustumCulled = false; sparkMesh.renderOrder = 6; scene.add(sparkMesh);
  const spark = (x, y, z, vx, vy, vz, life, size, r, g, b, grav = -9, drag = 0.9) => { const o = spHead * 14; spHead = (spHead + 1) % SPN;
    sp[o] = x; sp[o + 1] = y; sp[o + 2] = z; sp[o + 3] = vx; sp[o + 4] = vy; sp[o + 5] = vz; sp[o + 6] = life; sp[o + 7] = life; sp[o + 8] = size; sp[o + 9] = r; sp[o + 10] = g; sp[o + 11] = b; sp[o + 12] = grav; sp[o + 13] = drag; };
  const DPN = 500, dp = new Float32Array(DPN * 13);                        // x y z vx vy vz life max size r g b grow
  let dpHead = 0;
  const dPos = new Float32Array(DPN * 3), dCol = new Float32Array(DPN * 4), dSize = new Float32Array(DPN);
  const dGeo = new THREE.BufferGeometry(), daPos = attr(dPos, 3), daCol = attr(dCol, 4), daSize = attr(dSize, 1);
  dGeo.setAttribute("position", daPos); dGeo.setAttribute("aCol", daCol); dGeo.setAttribute("aSize", daSize);
  const dustU = { uPx: { value: 600 } };
  const dustPts = new THREE.Points(dGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: dustU,
    vertexShader: "attribute float aSize; attribute vec4 aCol; varying vec4 vC; uniform float uPx; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uPx / -mv.z, 1.0, 256.0); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; float a = smoothstep(1.0, 0.2, r) * (0.75 + 0.25 * sin(d.x * 9.0 + d.y * 7.0)); gl_FragColor = vec4(vC.rgb, vC.a * a); }" }));
  dustPts.frustumCulled = false; dustPts.renderOrder = 4; scene.add(dustPts);
  const dust = (x, y, z, vx, vy, vz, life, size, r, g, b, grow = 1.5) => { const o = dpHead * 13; dpHead = (dpHead + 1) % DPN;
    dp[o] = x; dp[o + 1] = y; dp[o + 2] = z; dp[o + 3] = vx; dp[o + 4] = vy; dp[o + 5] = vz; dp[o + 6] = life; dp[o + 7] = life; dp[o + 8] = size; dp[o + 9] = r; dp[o + 10] = g; dp[o + 11] = b; dp[o + 12] = grow; };
  const rr = (a = 1) => (Math.random() * 2 - 1) * a;
  const burst = (x, y, z, n, speed, life, size, col, opt = {}) => { n = Math.round(n * spMul);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * (opt.flat ? 0.6 : 2.2), s = speed * (0.35 + Math.random() * 0.75), c = Array.isArray(col[0]) ? col[(Math.random() * col.length) | 0] : col;
      spark(x, y, z, Math.cos(a) * s * Math.cos(e) + (opt.vx || 0), Math.sin(a) * s * Math.cos(e) + (opt.up || 0) + (opt.vy || 0), Math.sin(e) * s, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), c[0], c[1], c[2], opt.grav ?? -9, opt.drag ?? 0.9); } };
  // impact flashes: starburst sprites, a light pulse and a touch of screen flash
  const FL = 10, flashes = [];
  for (let i = 0; i < FL; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: BURST, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff })); s.visible = false; s.renderOrder = 7; scene.add(s); flashes.push({ s, life: 0, max: 1, size: 1, rot: 0 }); }
  let flashHead = 0, lightPulse = 0, screenFlash = 0, kick = 0;
  const calmK = () => (window.ARCADE_CALM ? 0.2 : 1);
  const flash = (x, y, z, size, col, life = 0.28, light = 0, scr = 0, shake = 0) => { const f = flashes[flashHead]; flashHead = (flashHead + 1) % FL;
    f.s.position.set(x, y, z); f.s.material.color.setRGB(col[0], col[1], col[2]); f.life = f.max = life; f.size = size; f.rot = Math.random() * 6.28; f.s.visible = true;
    if (light) { flashL.position.set(x, y, z + 1.2); flashL.color.setRGB(Math.min(1, col[0]), Math.min(1, col[1]), Math.min(1, col[2])); lightPulse = Math.max(lightPulse, light); }
    screenFlash = Math.max(screenFlash, scr * calmK()); kick = Math.max(kick, shake * calmK()); };

  // ---------- shards: crystal clusters with an inner light ----------
  const crystal = (r, h) => new THREE.LatheGeometry([new THREE.Vector2(0, -h * 0.55), new THREE.Vector2(r, -h * 0.28), new THREE.Vector2(r * 0.92, h * 0.3), new THREE.Vector2(0, h * 0.62)], 6);
  const shardGeo = parts([[crystal(0.42, 2.0)], [crystal(0.24, 1.15), 0.38, -0.35, 0.1, 0, 0.6, -0.55], [crystal(0.2, 0.95), -0.34, -0.42, -0.12, 0.4, 0, 0.6], [crystal(0.16, 0.7), 0.05, -0.55, 0.36, -0.7, 0, 0.1]]);
  shardGeo.computeVertexNormals();
  const SH = 200, shardM = new THREE.InstancedMesh(shardGeo, new THREE.MeshPhysicalMaterial({ color: 0xdff8ff, emissive: 0x6fc8ef, emissiveIntensity: 0.65, roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 1, iridescenceIOR: 1.6, flatShading: true, envMapIntensity: 2.2, transparent: true, opacity: 0.92 }), SH);
  const shardCore = new THREE.InstancedMesh(crystal(0.17, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbff6ff).multiplyScalar(3.2) }), SH);
  for (const m of [shardM, shardCore]) { m.frustumCulled = false; scene.add(m); } shardM.castShadow = true; shardM.renderOrder = 3;

  // ---------- power-up pods: a lit core in a glass shell, a beveled cage, caps, struts and the power's glyph ----------
  const texCache = new Map();
  const textTex = (text, font, colour, px) => { const keyT = text + "|" + font + "|" + colour; let t = texCache.get(keyT); if (t) return t;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    const draw = () => { g.font = font; const w = Math.ceil(g.measureText(text).width) + px; c.width = Math.max(8, w); c.height = Math.ceil(px * 1.5); g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = colour; g.fillText(text, c.width / 2, c.height / 2 + px * 0.04); };
    draw(); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.redraw = () => { draw(); t.dispose(); t.needsUpdate = true; t.userData.aspect = c.width / c.height; }; t.userData.aspect = c.width / c.height;
    texCache.set(keyT, t); return t; };
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("96px Audiowide"), document.fonts.load("700 96px Jost")]).then(() => { for (const t of texCache.values()) t.userData.redraw(); }).catch(() => {});
  const podCage = boxUV(parts([[new THREE.TorusGeometry(1.02, 0.075, 6, 48)], [new THREE.TorusGeometry(1.02, 0.075, 6, 48), 0, 0, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(0.3, 0.46, 0.2, 8), 0, 1.0], [new THREE.CylinderGeometry(0.46, 0.3, 0.2, 8), 0, -1.0],
    ...[0, 1, 2, 3].map((k) => [rbox(0.07, 1.7, 0.07, 0.02), Math.cos(k * Math.PI / 2 + 0.785) * 0.96, 0, Math.sin(k * Math.PI / 2 + 0.785) * 0.96])]), 2.5);
  const podBand = parts([[new THREE.CylinderGeometry(0.93, 0.93, 0.1, 48, 1, true)], [new THREE.SphereGeometry(0.11, 10, 8), 0, 1.13], [new THREE.SphereGeometry(0.11, 10, 8), 0, -1.13]]);
  const pickPool = [];
  const mkPick = () => { const g = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0xfffaf0, roughness: 0.15, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 1.3 }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.84, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.22, envMapIntensity: 2.5, depthWrite: false }));
    const cage = new THREE.Mesh(podCage, MAT.chrome), band = new THREE.Mesh(podBand, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const spin = new THREE.Group(); spin.add(cage, band);
    const glyph = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); glyph.position.z = 1.15; glyph.renderOrder = 8;
    cage.castShadow = orb.castShadow = true;
    g.add(orb, shell, spin, glyph); g.userData = { orb, band, spin, glyph }; scene.add(g); return g; };

  // ---------- the ramp: beveled metal chevrons with lit inlays, a beacon tower at the lip, the gate over the sea ----------
  const chevShape = (k) => { const s = new THREE.Shape(); s.moveTo(-18 * k, 22 * k); s.lineTo(-5 * k, 22 * k); s.lineTo(18 * k, 0); s.lineTo(-5 * k, -22 * k); s.lineTo(-18 * k, -22 * k); s.lineTo(5 * k, 0); s.closePath(); return s; };
  const chevGeo = boxUV(clean(new THREE.ExtrudeGeometry(chevShape(1), { depth: 7, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.6, bevelSegments: 2 }).translate(0, 0, -3.5)), 0.05);
  const inlayGeo = new THREE.ExtrudeGeometry(chevShape(0.62), { depth: 2, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 1 }).translate(-1, 0, 4.6);
  const chevs = new THREE.InstancedMesh(chevGeo, MAT.gun, 24), chevIn = new THREE.InstancedMesh(inlayGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 24);
  for (const m of [chevs, chevIn]) { m.frustumCulled = false; scene.add(m); } chevs.castShadow = true; chevs.receiveShadow = true;
  // the beacon: plinth, collar, ringed mast with light bands, lamp housing and lamp (game units, base at the ground)
  const beacon = new THREE.Group(); scene.add(beacon);
  const bGun = new THREE.Mesh(boxUV(parts([[rbox(34, 18, 34, 4), 0, 9], [new THREE.CylinderGeometry(4, 5, 196, 12), 0, 124], [rbox(16, 14, 16, 3.5), 0, 228], [rbox(4, 26, 4, 1.2), 0, 252]]), 0.03), MAT.gun);
  const bChrome = new THREE.Mesh(boxUV(parts([[new THREE.CylinderGeometry(9, 12, 10, 8), 0, 23], ...[0, 1, 2, 3, 4, 5].map((k) => [ringY(6.2, 1.5, 6, 16), 0, 46 + k * 30]), [rbox(20, 3, 20, 1), 0, 219], [rbox(20, 3, 20, 1), 0, 237]]), 0.03), MAT.chrome);
  const bGlow = new THREE.Mesh(parts([[new THREE.CylinderGeometry(4.7, 4.7, 6, 12, 1, true), 0, 61], [new THREE.CylinderGeometry(4.7, 4.7, 6, 12, 1, true), 0, 121], [new THREE.CylinderGeometry(4.7, 4.7, 6, 12, 1, true), 0, 181], [rbox(36, 1.4, 36, 0.6), 0, 17.4]]), MAT.cyan);
  const bLamp = new THREE.Mesh(new THREE.SphereGeometry(6.5, 20, 12), MAT.white); bLamp.position.y = 268;
  bGun.castShadow = bChrome.castShadow = true; beacon.add(bGun, bChrome, bGlow, bLamp);
  // the gate: a ring of beveled segments, neon rings, outward fins, a holo film and the next island's name
  const gate = new THREE.Group(); scene.add(gate);
  const segs = [], fins = [];
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; segs.push([rbox(30, 24, 18, 5), Math.cos(a) * 170, Math.sin(a) * 170, 0, 0, 0, a + Math.PI / 2]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; fins.push([new THREE.ConeGeometry(9, 46, 4), Math.cos(a) * 208, Math.sin(a) * 208, 0, 0, 0, a - Math.PI / 2]); }
  const gateBody = new THREE.Mesh(boxUV(parts(segs), 0.04), MAT.gun), gateFins = new THREE.Mesh(boxUV(parts(fins), 0.04), MAT.chrome);
  const gateOuter = new THREE.Mesh(new THREE.TorusGeometry(192, 3, 8, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x96faff).multiplyScalar(2.4) }));
  const gateInner = new THREE.Mesh(new THREE.TorusGeometry(152, 4, 10, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6be6).multiplyScalar(2.6) }));
  const holoU = { uT: { value: 0 }, uC: { value: new THREE.Color(0xff6be6) } };
  const gateHolo = new THREE.Mesh(new THREE.CircleGeometry(150, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: holoU,
    vertexShader: "varying vec2 vU; void main(){ vU = position.xy / 150.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vU; ${HASH_GLSL}
      void main(){ float r = length(vU); float scan = 0.5 + 0.5 * sin(vU.y * 90.0 - uT * 6.0); float rip = 0.5 + 0.5 * sin(r * 30.0 - uT * 4.0);
        float n = sbN(vU * 6.0 + uT * 0.4); float a = (0.08 + 0.1 * scan * rip + 0.12 * n * n) * smoothstep(1.0, 0.7, r) + smoothstep(0.88, 1.0, r) * 0.35;
        gl_FragColor = vec4(mix(uC, vec3(0.6, 1.0, 1.0), rip * 0.5) * a, 1.0); }` }));
  const plate = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: new THREE.Color(1.5, 1.5, 1.5) }));
  const gateTitle = plate(), gateName = plate(); gate.add(gateBody, gateFins, gateOuter, gateInner, gateHolo, gateTitle, gateName); gate.scale.setScalar(U);
  let gateFor = -1;

  // ---------- the rider: an armoured suit over a cloth under-layer, built limb by limb and driven by the game's own rig ----------
  const CAP = (r, L) => new THREE.CapsuleGeometry(r, L, 5, 12);
  const SPEC = {
    torso: { L: 20, suit: [[CAP(6.5, 20)]],
      armor: [[rbox(10, 11, 14, 2.2), 3.4, 5], [rbox(6.5, 3, 11, 1), 3.6, -1.5], [rbox(6.5, 3, 11, 1), 3.4, -5.1], [rbox(6.2, 3, 10.4, 1), 3.0, -8.4], [rbox(9, 6, 8, 2.5), 0, 11, 7.2, 0, 0, -0.2], [rbox(9, 6, 8, 2.5), 0, 11, -7.2, 0, 0, -0.2]],
      gun: [[rbox(7, 15, 11, 2), -6.6, 3], [ringY(6.9, 1.7, 6, 20), 0, -9.6]],
      chrome: [[ringY(5.4, 1.4, 6, 16), 0, 11.6], [new THREE.CylinderGeometry(1.8, 1.3, 4.5, 8), -8.5, -6, 3], [new THREE.CylinderGeometry(1.8, 1.3, 4.5, 8), -8.5, -6, -3]],
      cyan: [[rbox(0.9, 9, 1.2, 0.3), 8.6, 5], [rbox(1.6, 3, 3.6, 0.5), 7.3, -9.6], [rbox(8.4, 0.8, 0.8, 0.3), 0, 8.1, 10.9], [rbox(8.4, 0.8, 0.8, 0.3), 0, 8.1, -10.9]],
      magenta: [[rbox(0.9, 11, 1.6, 0.3), -10.2, 3, 3], [rbox(0.9, 11, 1.6, 0.3), -10.2, 3, -3], [new THREE.CylinderGeometry(1.2, 1.2, 0.4, 8), -8.5, -8.4, 3], [new THREE.CylinderGeometry(1.2, 1.2, 0.4, 8), -8.5, -8.4, -3]] },
    thigh: { L: 14, suit: [[CAP(3.25, 14)]], armor: [[rbox(5, 10, 7.4, 1.6), -1.5, 1]], chrome: [[rbox(5.2, 4.6, 6.2, 2), -2.3, -7.2]], cyan: [[rbox(0.6, 7, 1.0, 0.25), -4.1, 1]] },
    shin: { L: 14, suit: [[CAP(3.25, 14)]], armor: [[rbox(4.4, 11, 6.6, 1.5), -1.6, 0.5]], gun: [[rbox(10, 5.2, 7.6, 2), -2.8, -8.6], [rbox(4, 3, 6.6, 1), 2, -8]],
      magenta: [[rbox(0.6, 3, 1.2, 0.2), -3.9, 3.5]], cyan: [[rbox(10.4, 0.9, 7.8, 0.3), -2.8, -11.3]] },
    upper: { L: 10, suit: [[CAP(2.5, 10)]], armor: [[rbox(4.2, 6, 5.4, 1.4), 0, 1.5]], chrome: [[ringY(2.9, 0.7, 6, 14), 0, -2.5]] },
    fore: { L: 10, suit: [[CAP(2.5, 10)]], armor: [[new THREE.CylinderGeometry(3.1, 2.7, 7, 8), 0, 0]], cyan: [[ringY(3.2, 0.45, 4, 16), 0, -3.2]], gun: [[new THREE.SphereGeometry(3.1, 10, 8), 0, -6.3]] },
    head: { suit: [], armor: [[new THREE.SphereGeometry(8.5, 28, 18)], [rbox(6, 4, 9, 1.8), 5.5, -5.5]],
      visor: [[new THREE.CylinderGeometry(8.8, 8.8, 4.2, 24, 1, true, Math.PI * 0.06, Math.PI * 0.88), 0, 1.2]],
      chrome: [[(() => { const s = new THREE.Shape(); s.moveTo(-9, 5); s.lineTo(1, 11); s.lineTo(6.5, 9); s.lineTo(-3, 4.5); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4, bevelSegments: 1 }).translate(0, 0, -0.8); })()],
        [new THREE.CylinderGeometry(3, 3, 2.6, 12), 0, 0.5, 8.3, Math.PI / 2], [new THREE.CylinderGeometry(3, 3, 2.6, 12), 0, 0.5, -8.3, Math.PI / 2]],
      cyan: [[new THREE.TorusGeometry(3.1, 0.45, 4, 16), 0, 0.5, 9.7], [new THREE.TorusGeometry(3.1, 0.45, 4, 16), 0, 0.5, -9.7]],
      magenta: [[new THREE.SphereGeometry(1.6, 12, 8), 7.3, 1.2, 6.4], [new THREE.SphereGeometry(1.6, 12, 8), 7.3, 1.2, -6.4]] },
    blade: { suit: [],
      gold: [[(() => { const s = new THREE.Shape(); s.moveTo(-40, 3.5); s.lineTo(30, 3.5); s.quadraticCurveTo(46, 3.2, 53, -0.5); s.quadraticCurveTo(46, -4.2, 30, -4.5); s.lineTo(-40, -4.5); s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: 16, curveSegments: 10, bevelEnabled: true, bevelThickness: 1.6, bevelSize: 1.2, bevelSegments: 3 }).translate(0, 0, -8); })()]],
      gun: [[(() => { const s = new THREE.Shape(); s.moveTo(-36, -4.5); s.lineTo(32, -4.5); s.quadraticCurveTo(40, -5, 42, -6.5); s.lineTo(-34, -7.5); s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: 11, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.6, bevelSegments: 1 }).translate(0, 0, -5.5); })()],
        [rbox(6, 17, 22, 2.2), -41], [rbox(8, 6, 10, 2), -48.5, -0.5], [new THREE.CylinderGeometry(3.2, 2.6, 9, 10), -33, -7.5, 4.5, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(3.2, 2.6, 9, 10), -33, -7.5, -4.5, 0, 0, Math.PI / 2]],
      chrome: [[rbox(82, 1.6, 1.3, 0.5), 3, 0, 8.9], [rbox(82, 1.6, 1.3, 0.5), 3, 0, -8.9], [rbox(9, 1.6, 12, 0.7), -12, 5.6], [rbox(9, 1.6, 12, 0.7), 14, 5.6]],
      cyan: [[rbox(62, 0.7, 1.8, 0.3), -3, 5.25], [rbox(76, 0.9, 0.5, 0.2), 3, -2.2, 9.65], [rbox(76, 0.9, 0.5, 0.2), 3, -2.2, -9.65], [new THREE.SphereGeometry(2.6, 12, 8), -41, 0, 11.6], [new THREE.SphereGeometry(2.6, 12, 8), -41, 0, -11.6]],
      magenta: [...[-30, -19, -8, 3, 14, 25].flatMap((x) => [[rbox(3, 0.6, 1.2, 0.2), x, 5.25, 4.2], [rbox(3, 0.6, 1.2, 0.2), x, 5.25, -4.2]]),
        [new THREE.CylinderGeometry(2.3, 2.3, 0.6, 10), -37.6, -7.5, 4.5, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(2.3, 2.3, 0.6, 10), -37.6, -7.5, -4.5, 0, 0, Math.PI / 2], [new THREE.SphereGeometry(2.2, 10, 8), -53.2, -0.5]] },
  };
  const BAKED = {};
  for (const k in SPEC) { BAKED[k] = {}; for (const m in SPEC[k]) if (m !== "L" && SPEC[k][m].length) BAKED[k][m] = boxUV(parts(SPEC[k][m]), 1 / 26); }
  const cloakMat = new THREE.MeshPhysicalMaterial({ color: 0x8c7cff, map: SURF.cloth.map, roughnessMap: SURF.cloth.rough, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xff6be6), emissive: 0x2a1ca0, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  function makeFigure(mono) {
    const g = new THREE.Group(); scene.add(g);
    const one = mono ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }) : null;
    const build = (name) => { const grp = new THREE.Group(); for (const m in BAKED[name]) { const mesh = new THREE.Mesh(BAKED[name][m], one || MAT[m]); if (!mono) mesh.castShadow = true; grp.add(mesh); } g.add(grp); return grp; };
    const limb = (name, z) => { const grp = build(name); grp.userData = { z, L: SPEC[name].L }; return grp; };
    const P = { torso: limb("torso", 0), thB: limb("thigh", -4.5), shB: limb("shin", -4.5), thF: limb("thigh", 4.5), shF: limb("shin", 4.5),
      uaB: limb("upper", -7), laB: limb("fore", -7), uaF: limb("upper", 7), laF: limb("fore", 7) };
    const headG = build("head");
    // the cloak tail: a fan from the shoulders past the hip, flapping behind
    const clPos = new Float32Array(8 * 3), clUV = new Float32Array(8 * 2), clGeo = new THREE.BufferGeometry(), clA = attr(clPos, 3); clGeo.setAttribute("position", clA);
    for (let j = 0; j < 8; j++) { clUV[j * 2] = j / 7; clUV[j * 2 + 1] = j ? 1 : 0; } clGeo.setAttribute("uv", new THREE.BufferAttribute(clUV, 2));
    clGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(8 * 3).map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
    clGeo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
    const cloak = new THREE.Mesh(clGeo, one || cloakMat); cloak.frustumCulled = false; if (!mono) cloak.castShadow = true; g.add(cloak);
    const blade = build("blade"); let flames = null;
    if (!mono) {
      const under = new THREE.Mesh(new THREE.PlaneGeometry(116, 26), new THREE.MeshBasicMaterial({ map: K.softTexture(), color: new THREE.Color(0x78e6ff).multiplyScalar(0.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      under.position.set(4, -4, -10); blade.add(under);
      flames = [4.5, -4.5].map((z) => { const f = K.glowSprite(0x6ff0ff, 1, 2.6); f.position.set(-41, -7.5, z); blade.add(f); return f; });
    }
    const place = (m, ax, ay, bx, by) => { const z = m.userData.z, dx = bx - ax, dy = -(by - ay), len = Math.hypot(dx, dy) || 1;
      m.position.set((ax + bx) / 2, -(ay + by) / 2, z); m.rotation.set(0, 0, Math.atan2(-dx, dy)); m.scale.set(1, Math.max(0.6, len / m.userData.L), 1); };
    return { group: g, mat: one, blade,
      pose(r, t, sp) {
        const L = S.rigPoints(r);
        place(P.torso, L.hip.x, L.hip.y, L.sh.x, L.sh.y);
        place(P.thB, L.hip.x - 2, L.hip.y, L.kb.x, L.kb.y); place(P.shB, L.kb.x, L.kb.y, L.fb.x, L.fb.y);
        place(P.thF, L.hip.x + 2, L.hip.y, L.kf.x, L.kf.y); place(P.shF, L.kf.x, L.kf.y, L.ff.x, L.ff.y);
        place(P.uaB, L.sh.x, L.sh.y, L.ba[0].x, L.ba[0].y); place(P.laB, L.ba[0].x, L.ba[0].y, L.ba[1].x, L.ba[1].y);
        place(P.uaF, L.sh.x, L.sh.y, L.fa[0].x, L.fa[0].y); place(P.laF, L.fa[0].x, L.fa[0].y, L.fa[1].x, L.fa[1].y);
        headG.position.set(L.head.x, -L.head.y, 0); headG.rotation.z = -(r.torso + r.head);
        const flap = Math.sin(t * 18) * 3, x0 = L.sh.x - 2, y0 = L.sh.y, cx = L.hip.x - 14 * sp, cy = L.hip.y - 4 + flap, x1 = L.hip.x - 26 * sp, y1 = L.hip.y + 6 + flap * 1.5;
        clPos[0] = L.hip.x + 2; clPos[1] = -(L.hip.y + 2); clPos[2] = -3;
        for (let j = 0; j <= 6; j++) { const u = j / 6, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u, o = (j + 1) * 3; clPos[o] = a * x0 + b * cx + c * x1; clPos[o + 1] = -(a * y0 + b * cy + c * y1); clPos[o + 2] = -3 - u * 2; }
        clA.needsUpdate = true;
        if (flames) { const k = 0.6 + sp * 0.9 + Math.sin(t * 40) * 0.1; for (const f of flames) f.scale.set(26 * k, 12 * k, 1); }
      } };
  }
  const rider = makeFigure(false), echoFig = makeFigure(true), ghostFigs = [];
  // the ward: a hexagonal energy shell
  const shield = new THREE.Mesh(new THREE.SphereGeometry(62, 40, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(0x9ef0a6) }, uT: { value: 0 } },
    vertexShader: "varying vec3 vN, vV; varying vec2 vU; void main(){ vN = normalize(normalMatrix * normal); vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform vec3 uC; uniform float uT; varying vec3 vN, vV; varying vec2 vU;
      float hexD(vec2 p){ p = abs(p); return max(p.x * 0.866 + p.y * 0.5, p.y); }
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec2 p = vU * vec2(28.0, 14.0); vec2 a = mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866), b = mod(p + vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866);
        vec2 h = dot(a, a) < dot(b, b) ? a : b; float edge = smoothstep(0.38, 0.47, hexD(h));
        float wave = 0.5 + 0.5 * sin(vU.y * 30.0 - uT * 5.0);
        gl_FragColor = vec4(uC * (0.08 + f * 1.3 + edge * (0.25 + f) * (0.5 + wave * 0.5)), 1.0); }` }));
  shield.scale.setScalar(U); scene.add(shield);
  const aura = K.glowSprite(0xff8a3d, 1, 2.2); scene.add(aura);
  const shadow = new THREE.Group(), blobM = K.blob(1, 1, 0.55); shadow.add(blobM); scene.add(shadow);

  // ---------- the storm: three churning layers in depth, lit from inside by lightning that crawls through the clouds ----------
  const stormLayer = (z, k, front) => {
    const u = { uT: { value: 0 }, uFront: { value: 0 }, uFlash: { value: 0 }, uK: { value: k }, uSeed: { value: z * 0.37 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !front, uniforms: u, fog: false,
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float uT, uFront, uFlash, uK, uSeed; varying vec3 vW; ${HASH_GLSL}
        void main(){ float gx = vW.x * 40.0, gy = -vW.y * 40.0, u = (gx - uFront) / 520.0;
          if (u > 0.65) discard;
          vec2 q = vec2(mod(gx, 40960.0), gy) * 0.0024 + vec2(-uT * 0.18 + uSeed, uT * 0.04);
          vec2 w = vec2(sbF(q + vec2(0.0, uT * 0.07)), sbF(q + vec2(5.2, 1.3) - uT * 0.05));
          float n = sbF(q + w * 1.6);
          float e = u + (n - 0.5) * 1.1;
          float dens = 1.0 - smoothstep(-0.32, 0.2, e);
          vec3 c = mix(vec3(0.012, 0.0, 0.03), vec3(0.13, 0.045, 0.27), smoothstep(0.35, 0.85, n));
          c *= mix(1.0, 0.45, smoothstep(-0.3, -1.6, e));
          float rimG = exp(-pow((e + 0.04) / 0.075, 2.0));
          c += vec3(1.0, 0.08, 0.8) * rimG * (0.5 + 0.3 * sin(uT * 3.0 + gy * 0.01)) * 0.45;
          float ridge = 1.0 - abs(sbN(q * 3.5 + w * 2.0) * 2.0 - 1.0);
          float flick = step(0.9, sbH(vec2(floor(uT * 9.0), uSeed)));
          c += vec3(0.65, 0.45, 1.0) * pow(ridge, 14.0) * (flick + uFlash) * dens * 1.6;              // lightning crawling inside
          c += vec3(0.8, 0.5, 1.0) * uFlash * (0.3 + n) * dens * 1.4;
          gl_FragColor = vec4(c, clamp(dens * 0.985 + rimG * 0.25, 0.0, 1.0) * uK); }` }));
    m.frustumCulled = false; m.renderOrder = front ? 1000 : 2; m.position.z = z; scene.add(m); return { m, u, z };
  };
  const stormLayers = [stormLayer(-70, 0.75, false), stormLayer(-16, 0.9, false), stormLayer(0.5, 1, true)];
  // drifting haze: three sheets in depth, thick at the water and thinning upward
  const hazeLayer = (z, h, k, seed) => {
    const u = { uT: { value: 0 }, uC: { value: new THREE.Color() }, uBase: { value: waterY }, uH: { value: h }, uK: { value: k }, uSeed: { value: seed } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: u,
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float uT, uBase, uH, uK, uSeed; uniform vec3 uC; varying vec3 vW; ${HASH_GLSL}
        void main(){ float hy = (vW.y - uBase) / uH; if (hy > 1.0) discard;
          vec2 p = vec2(mod(vW.x, 4096.0) * 0.05 + uT * 0.03 + uSeed, vW.y * 0.12 - uT * 0.01);
          float n = sbF(p) * 0.7 + sbF(p * 2.7 + 3.1) * 0.3;
          float a = exp(-hy * 3.0) * smoothstep(0.3, 0.75, n) * uK * smoothstep(-0.05, 0.05, hy + 0.05);
          gl_FragColor = vec4(uC * (0.9 + n * 0.5), a); }` }));
    m.frustumCulled = false; m.scale.set(5000, 400, 1); m.position.set(0, waterY + 150, z); m.renderOrder = 1; scene.add(m); return { m, u };
  };
  const haze = [hazeLayer(-150, 60, 0.2, 1.3), hazeLayer(-45, 18, 0.22, 7.1), hazeLayer(-12, 5, 0.12, 4.4)];
  if (mir) mir.hide.push(...stormLayers.map((L) => L.m), bolt.mesh, ...haze.map((h) => h.m), sparkMesh, dustPts);

  // ---------- post and automatic quality ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.5, 0.42, 0.86], vignette: 0.6, grain: 0.02 });
  const LVL0 = lvl;
  let W = 0, H = 0, dprNow = 0, lowFx = false, qSlow = 0, qFast = 0;
  const applyLvl = () => {
    key.castShadow = lvl >= 2 && !lowFx; spMul = lowFx ? 0.35 : lvl >= 3 ? 1 : lvl === 2 ? 0.7 : 0.4;
    haze[0].m.visible = true; haze[1].m.visible = lvl >= 2; haze[2].m.visible = lvl >= 3 && !lowFx; stormLayers[0].m.visible = lvl >= 2; clouds[1].m.visible = lvl >= 2;
    mesaNear.meshes.forEach((m) => (m.visible = lvl >= 2));
  };
  const resize = (w, h, force) => { const want = lowFx ? 1 : Math.min(devicePixelRatio || 1, lvl >= 3 ? 1.75 : lvl === 2 ? 1.3 : 1);
    if (!force && w === W && h === H && want === dprNow) return; W = w; H = h; dprNow = want;
    renderer.setPixelRatio(want); renderer.setSize(W, H, false); post.composer.setPixelRatio(want); post.setSize(W, H); if (mir) mir.resize(); camera.aspect = W / H; };
  const adaptQ = (ms) => {                  // our own tier on top of the kit's resolution scaling: shadows, haze layers and particle counts
    if (ms > 250 || document.hidden || window.__HQ_FIXED_RES) return;
    if (ms > 19.5) { qSlow += ms; qFast = 0; } else if (ms < 15) { qFast += ms; qSlow = Math.max(0, qSlow - ms); }
    if (qSlow > 1800 && lvl > 1) { lvl--; qSlow = 0; applyLvl(); resize(S.W, S.H, true); }
    else if (qFast > 9000 && lvl < LVL0) { lvl++; qFast = 0; applyLvl(); resize(S.W, S.H, true); }
  };
  applyLvl();
  const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let last = performance.now(), lastT = -1, ox = 0, oy = 0, camInit = false, envAt = -1, sprayAcc = 0, emitAcc = 0;
  const prev = { grounded: true, vy: 0, state: "", island: -1, bolt: null, shards: [], picks: [] };

  const shardSeen = new Set(), pickSeen = new Map();
  const sandOf = () => { const I = info(S.isl(S.islandIdx)); const c = I.hill ? I.hill[0] : [200, 150, 120]; return [lin(c[0]) * 1.4, lin(c[1]) * 1.4, lin(c[2]) * 1.4]; };
  const rgbLin = (h, k = 1) => { const c = hex(h); return [lin(c[0]) * k, lin(c[1]) * k, lin(c[2]) * k]; };
  const CYAN = [0.5, 2.2, 2.8], PINK = [2.6, 0.25, 1.8], WHITE = [2.4, 2.4, 2.6], GOLD = [2.8, 1.6, 0.4];

  const api = {
    ok: true, debugZoom: 0, info: renderer.info,
    render(t) {
      resize(S.W, S.H);
      const now = performance.now(), ms = now - last; last = now;
      const dt = lastT < 0 ? 1 / 60 : clamp(t - lastT, 0, 0.05); lastT = t;
      adaptQ(ms);
      if (!lowFx && S.QUALITY && S.QUALITY.bloom === false) { lowFx = true; if (mir) mir.on = false; applyLvl(); resize(S.W, S.H, true); }
      const cam = S.cam, p = S.p, st = S.state, sc = S.baseScale() * cam.zoom, viewW = W / sc, viewH = H / sc, cx = cam.x + viewW / 2, cy = cam.y + viewH / 2;
      const tanH = Math.tan(THREE.MathUtils.degToRad(20)), asp = W / H, dist = (viewH * U / 2) / tanH, halfH = viewH * U / 2, halfW = halfH * asp;
      const speed = Math.hypot(p.vx, p.vy), spN = clamp((speed - 300) / 1400, 0, 1), pw = S.powers;

      // ---------- camera: the play plane stays exactly where the 2D game draws it; the eye floats above and behind for depth ----------
      const wantOx = st === "menu" ? 0.14 * dist * Math.sin(t * 0.15) : -(0.1 + 0.06 * spN) * dist, wantOy = (st === "menu" ? 0.26 : 0.24) * dist;
      if (!camInit) { ox = wantOx; oy = wantOy; camInit = true; }
      const kc = 1 - Math.exp(-dt * 2.2); ox += (wantOx - ox) * kc; oy += (wantOy - oy) * kc;
      const shk = (S.shake > 0 ? S.shake * 16 / sc * U : 0) * calmK() + kick * halfH * 0.03;
      kick = Math.max(0, kick - dt * 4);
      const shx = shk * 0.5 * (Math.sin(t * 47.0) * 0.6 + Math.sin(t * 83.0 + 1.0) * 0.4), shy = shk * 0.5 * (Math.sin(t * 53.0 + 2.0) * 0.6 + Math.sin(t * 91.0) * 0.4);
      const CX = cx * U + shx, CY = -cy * U + shy;
      if (api.debugZoom > 0) { const rx = X(p.x), ry = Y(p.y - 30); camera.updateProjectionMatrix(); camera.position.set(rx + api.debugZoom * 0.25, ry + api.debugZoom * 0.12, api.debugZoom); camera.lookAt(rx, ry, 0); }   // test hook: a close-up on the rider
      else {
        camera.position.set(CX + ox, CY + oy, dist); camera.quaternion.identity();
        const n0 = camera.near / dist;
        camera.projectionMatrix.makePerspective((-halfW - ox) * n0, (halfW - ox) * n0, (halfH - oy) * n0, (-halfH - oy) * n0, camera.near, camera.far);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      camera.updateMatrixWorld();
      const EX = camera.position.x;
      sky.position.copy(camera.position);
      glowU.uPx.value = dustU.uPx.value = (H * dprNow) / (2 * tanH);

      // ---------- the island's palette for sky, sea, fog, light and the far shore ----------
      const P = S.pal(), sk = P.sky;
      setLin(skyU.uTop.value, sk[0]); setLin(skyU.uMid.value, sk[1]); setLin(skyU.uGlow.value, P.glow, 0.95); skyU.uT.value = t;
      setLin(scene.fog.color, P.glow, 0.35); scene.fog.color.lerp(skyU.uMid.value, 0.55);
      waterU.uFogC.value.copy(scene.fog.color); waterU.uFogD.value = scene.fog.density;
      setLin(waterU.uDeep.value, sk[0]); setLin(waterU.uMid.value, sk[1]); setLin(waterU.uGlow.value, P.glow); waterU.uT.value = t;
      setLin(terrU.uFoam.value, P.glow, 1.2); terrU.uT.value = t; veinU.uT.value = t; setLin(veinU.uVein.value, P.glow, 1.4);
      setLin(hemi.color, sk[1], 1.6); hemi.color.offsetHSL(0, 0, 0.06); setLin(hemi.groundColor, sk[0], 0.6);
      for (const R of [mesaFar, mesaNear]) { setLin(R.u.uC.value, sk[1], 0.32); setLin(R.u.uRim.value, P.glow, 1.1); R.u.uFogC.value.copy(skyU.uGlow.value).lerp(skyU.uMid.value, 0.35); }
      for (const C of clouds) { C.u.uT.value = t; setLin(C.u.uDark.value, sk[0], 0.55); setLin(C.u.uLit.value, P.glow, 1.0); C.u.uLit.value.lerp(new THREE.Color(0.9, 0.85, 1.0), 0.25); C.m.position.x = CX; }
      cityFar.mat.color.set(P.city[0]).multiplyScalar(0.6); cityMid.mat.color.set(P.city[1]).multiplyScalar(0.6); cityU.uT.value = t;
      const ek = P.glow.join(",") + sk[0].join(",") + sk[1].join(",");
      if (ek !== envKey && (envAt < 0 || t - envAt > 0.4)) { envKey = ek; envAt = t; rebuildEnv(P); }
      for (const h of haze) { h.u.uT.value = t; h.u.uC.value.copy(scene.fog.color).multiplyScalar(0.9); h.m.position.x = CX; }

      // ---------- lights: the moon key follows the rider with a snapped shadow box; rims from behind ----------
      const RX = X(p.x), RY = Y(p.y), texel = 30 / key.shadow.mapSize.x;
      const tx0 = Math.round(RX / texel) * texel, ty0 = Math.round(RY / texel) * texel;
      key.target.position.set(tx0, ty0, -2); key.position.copy(key.target.position).addScaledVector(KD, 40);
      rimC.target.position.set(RX, RY, 0); rimC.position.set(RX + 18, RY + 14, -30);
      rimM.target.position.set(RX, RY, 0); rimM.position.set(RX - 24, RY + 6, -26);
      setLin(rimM.color, P.glow); rimM.color.lerp(new THREE.Color(1, 0.25, 0.8), 0.5);

      // ---------- moon pinned to the 2D game's spot (80% across, 30% down), far behind everything ----------
      const md = 900, mx = CX + 0.55 * halfW, my = CY + 0.8 * halfH, dir = V3.set(mx - EX, my - camera.position.y, -dist).normalize();
      const mr = Math.min(W, H) * 0.12, fpx = (H / 2) / tanH, mRad = md * mr / fpx;
      moon.position.copy(camera.position).addScaledVector(dir, md); moon.scale.setScalar(mRad);
      halo.position.copy(moon.position); halo.position.z -= 1; halo.scale.setScalar(mRad * 2.8); halo.material.uniforms.uT.value = t;
      moonU.uEcl.value = st === "play" ? clamp(1 - (p.x - S.storm.x - 300) / 1800, 0, 1) : 0;
      waterU.uMoonDir.value.copy(dir);
      envMoon.position.set(dir.x * 42, Math.abs(dir.y) * 42 + 8, dir.z * 42);

      // ---------- the sea, the mesas and the skyline follow the camera ----------
      water.position.set(CX, waterY, -1700);
      for (const R of [mesaFar, mesaNear]) { const base = MSPAN * Math.floor(CX / MSPAN), other = CX - base > MSPAN / 2 ? base + MSPAN : base - MSPAN; R.meshes[0].position.x = base; R.meshes[1].position.x = other; }
      for (const L of [cityFar, cityMid]) { const half = (dist - L.z) * (tanH * asp + Math.abs(ox) / dist) + 20;
        L.quay.position.set(CX, waterY - 0.4 + L.qh / 2, L.z + L.lip - L.qd / 2); L.lamp.position.set(CX, waterY - 0.4 + L.qh * 0.86, L.z + L.lip + 0.05);
        for (const { m, G } of L.meshes) { for (let j = 0; j < G.length; j++) { const b = G[j], x = b.bx + L.span * Math.floor((CX - b.bx) / L.span + 0.5), vis = Math.abs(x - CX) < half + b.w;
            M.compose(V3.set(x, waterY - 0.6 + L.qh, L.z), Q.identity(), SC3.set(vis ? b.w : 0, vis ? b.h : 0, vis ? b.d : 0)); m.setMatrixAt(j, M); }
          m.instanceMatrix.needsUpdate = true; } }

      // ---------- the islands, their rail, pylons and rocks ----------
      const halfB = (dist - ZB[0]) * (tanH * asp + Math.abs(ox) / dist) / U * 1.08;
      buildIslands(cx - halfB, cx + halfB); buildCrest(sc); scatter(cx - halfB, cx + halfB, t);
      ng = 0;

      // ---------- the ramp's chevrons, the beacon at its lip, the gate over the sea ----------
      const idx = S.islandIdx, E = S.END; let nch = 0; beacon.visible = false; gate.visible = false;
      if (idx < E.length) {
        const e = E[idx];
        for (let x = e - S.RAMP * 0.38; x < e - 60 && nch < 24; x += 140) { if (Math.abs(x - cx) > halfB) continue;
          const on = Math.sin(t * 8 - x * 0.01) > 0, a = Math.atan(S.slopeAt(x));
          M.compose(V3.set(X(x), Y(S.groundY(x) - 40), 0.05), Q.setFromAxisAngle(Z, -a), SC3.setScalar(U)); chevs.setMatrixAt(nch, M); chevIn.setMatrixAt(nch, M);
          chevIn.setColorAt(nch, on ? C3.setRGB(2.4, 2.5, 2.7) : C3.setRGB(2.4, 0.06, 1.6));
          if (on) glow(X(x), Y(S.groundY(x) - 40), 0.3, 2.4, 0.22, 0.22, 0.26); nch++; }
        const ly = S.groundY(e - 1);
        if (Math.abs(e - cx) < halfB) { beacon.visible = true; beacon.position.set(X(e), Y(ly) - 0.12, -1.1); beacon.scale.setScalar(U); beacon.rotation.y = t * 0.2;
          const pul = 0.75 + 0.25 * Math.sin(t * 6); glow(X(e), Y(ly) + 268 * U, -1.0, 4.2 * pul, 0.3, 0.95, 1.1); glow(X(e), Y(ly) + 268 * U, -1.0, 1.4, 1.6, 1.8, 2.0);
          bLamp.scale.setScalar(0.85 + 0.25 * pul); }
        const gx = e + S.GAP / 2;
        if (Math.abs(gx - cx) < halfB + 400) {
          gate.visible = true; gate.position.set(X(gx), Y(-1050), -0.4); gate.rotation.y = Math.sin(t * 0.4) * 0.18; holoU.uT.value = t;
          gateInner.material.color.setRGB(2.6, 0.42, 2.3).multiplyScalar(0.75 + 0.25 * Math.sin(t * 5)); gateOuter.rotation.z = t * 0.3;
          if (gateFor !== idx) { gateFor = idx; const Nx = S.isl(idx + 1);
            const t1 = textTex(`ISLAND ${idx + 2}`, "96px Audiowide, system-ui, sans-serif", "#ffffff", 96), t2 = textTex(Nx.name.toUpperCase(), "64px Audiowide, system-ui, sans-serif", Nx.crest || "#ffffff", 64);
            gateTitle.material.map = t1; gateTitle.material.needsUpdate = true; gateName.material.map = t2; gateName.material.needsUpdate = true; setLin(holoU.uC.value, hex(Nx.crest || "#ff6be6")); }
          const a1 = gateTitle.material.map.userData.aspect, a2 = gateName.material.map.userData.aspect;
          gateTitle.scale.set(48 * a1, 48, 1); gateTitle.position.set(0, 285, 12); gateName.scale.set(32 * a2, 32, 1); gateName.position.set(0, -285, 12);
          glow(X(gx), Y(-1050), -0.8, 340 * U * 2.2, 0.16, 0.02, 0.12);
        }
      }
      chevs.count = chevIn.count = nch; chevs.instanceMatrix.needsUpdate = true; chevIn.instanceMatrix.needsUpdate = true; if (chevIn.instanceColor) chevIn.instanceColor.needsUpdate = true;

      // ---------- shards ----------
      let ns = 0;
      for (const s of S.shards) { if (ns >= SH || Math.abs(s.x - cx) > viewW * 0.75) continue;
        const yy = s.y + Math.sin(t * 3 + s.ph) * 6, r = 13 + 3 / sc;
        E3.set(Math.sin(t * 1.3 + s.ph) * 0.25, t * 1.6 + s.ph, Math.sin(t * 2 + s.ph) * 0.2); M.compose(V3.set(X(s.x), Y(yy), 0), Q.setFromEuler(E3), SC3.setScalar(r * 1.1 * U));
        shardM.setMatrixAt(ns, M); shardCore.setMatrixAt(ns, M);
        shardM.setColorAt(ns, s.star ? C3.setRGB(1.0, 0.8, 1.6) : C3.setRGB(1, 1, 1)); shardCore.setColorAt(ns, s.star ? C3.setRGB(1.4, 0.9, 2.2) : C3.setRGB(1, 1, 1)); ns++;
        glow(X(s.x), Y(yy), -0.1, r * 4.5 * U, s.star ? 0.22 : 0.12, s.star ? 0.2 : 0.3, 0.45); }
      for (const m of [shardM, shardCore]) { m.count = ns; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

      // ---------- power-up pods ----------
      let pi = 0; const near = [];
      for (const qq of S.pickups) { if (Math.abs(qq.x - cx) > viewW * 0.8) continue; const Pw = S.POWER[qq.type]; if (!Pw) continue;
        const g = pickPool[pi] || (pickPool[pi] = mkPick()); pi++; const r = 22 + 6 / sc, yy = qq.y + Math.sin(t * 2.5 + qq.ph) * 10;
        g.visible = true; g.position.set(X(qq.x), Y(yy), 0); g.scale.setScalar(r * U); g.rotation.y = Math.sin(t * 1.3 + qq.ph) * 0.4;
        const u = g.userData; u.orb.material.emissive.set(Pw.color); u.band.material.color.set(Pw.color).multiplyScalar(2.6); u.spin.rotation.set(0.35, t * 1.6, Math.sin(t * 0.9) * 0.3);
        const txg = textTex(Pw.glyph, "700 96px Jost, system-ui, sans-serif", "#2b1c10", 96); if (u.glyph.material.map !== txg) { u.glyph.material.map = txg; u.glyph.material.needsUpdate = true; }
        u.glyph.scale.set(1.25 * txg.userData.aspect, 1.25, 1);
        const c3 = hex(Pw.color); glow(X(qq.x), Y(yy), -0.2, r * 5.2 * U, lin(c3[0]) * 0.7, lin(c3[1]) * 0.7, lin(c3[2]) * 0.7); near.push([Math.abs(qq.x - p.x), qq.x, yy, Pw.color]); }
      for (let i = pi; i < pickPool.length; i++) pickPool[i].visible = false;
      near.sort((a, b) => a[0] - b[0]);
      pickL.forEach((l, i) => { const nn = near[i]; if (!nn) { l.intensity = 0; return; } l.intensity = 14; l.color.set(nn[3]); l.position.set(X(nn[1]), Y(nn[2]), 1.2); });

      // ---------- the rider, the echo twin and the afterimages ----------
      const spd = Math.min(1.4, Math.max(0.2, speed / 1500)), rig = S.rig;
      rider.pose(rig, t, spd);
      rider.group.position.set(RX, RY, 0); rider.group.rotation.z = -p.rot; rider.group.scale.set(U * (1 + rig.sq * 0.55), U * (1 - rig.sq), U);
      boardL.intensity = 5 + 4 * spN; boardL.position.set(RX, Y(p.y + 9), 0.7);
      aura.visible = pw.comet > 0; if (aura.visible) { aura.position.set(RX, Y(p.y - 28), 0.2); aura.scale.setScalar(200 * U * (1 + 0.08 * Math.sin(t * 14))); }
      shield.visible = pw.ward > 0; if (shield.visible) { shield.position.set(RX, Y(p.y - 28), 0); shield.material.uniforms.uT.value = t; shield.rotation.y = t * 0.5; }
      const gY = S.groundY(p.x), alt = gY < S.ABYSS ? gY - p.y : 1e9;
      shadow.visible = alt < 900; if (shadow.visible) { const k = 1 / (1 + Math.max(0, alt) / 380); shadow.position.set(RX, Y(gY) + 0.015, 0); shadow.rotation.z = -Math.atan(S.slopeAt(p.x)); blobM.scale.set(95 * k * U, 30 * k * U, 1); blobM.material.opacity = 0.6 * k * (1 - alt / 900) * (key.castShadow ? 0.5 : 1); }
      const E1 = S.echo;
      echoFig.group.visible = !!E1;
      if (E1) { const fade = Math.min(1, pw.echo / 0.6); echoFig.pose(rig, t, spd); echoFig.group.position.set(X(E1.x), Y(E1.y), 0); echoFig.group.rotation.z = -E1.rot; echoFig.group.scale.setScalar(U);
        echoFig.mat.color.setRGB(0.75, 0.8, 1.0); echoFig.mat.opacity = 0.7 * fade * (0.85 + 0.15 * Math.sin(t * 9));
        const a0 = 0.35 * fade, pts = []; for (let i = 0; i <= 11; i++) { const u = i / 11; pts.push([E1.x + (p.x - E1.x) * u, E1.y - 30 + (p.y - 40 - (E1.y - 30)) * u]); }
        echoBeam.set(pts, 0.1, 1.5 + 0.5 / sc, (i, n) => { const a = a0 * (1 - i / (n - 1)); return [0.74 * a, 0.78 * a, a]; }); echoBeam.u.uOff.value = -t * 60; echoBeam.u.uDash.value = 6 + 2 / sc; echoBeam.u.uGap.value = 8 + 2 / sc;
        glow(X(E1.x), Y(E1.y - 28), 0, 140 * U, 0.2 * fade, 0.24 * fade, 0.3 * fade);
      } else echoBeam.mesh.visible = false;
      const tc = rgbOf(S.trailColor()), G = S.ghosts;
      for (let i = 0; i < Math.max(G.length, ghostFigs.length); i++) {
        const gh = G[i]; let f = ghostFigs[i];
        if (!gh) { if (f) f.group.visible = false; continue; }
        if (!f) f = ghostFigs[i] = makeFigure(true);
        f.group.visible = true; f.pose(gh.r, t, spd); f.group.position.set(X(gh.x), Y(gh.y), -0.05); f.group.rotation.z = -gh.rot; f.group.scale.setScalar(U);
        f.mat.color.setRGB(tc[0], tc[1], tc[2]); f.mat.opacity = (gh.life / 0.28) * 0.35;
      }

      // ---------- scarf, speed trail and the two blade-tip light trails ----------
      const sca = S.scarf; scarfR.set(sca.map((s2) => [s2.x, s2.y]), -0.17, () => 3.5, () => [1, 0.03, 0.68]);
      const tr = S.trail, boost = pw.gale > 0 || S.fever > 0;
      if (tr.length >= 3) { const k = Math.min(1, Math.max(0.2, (speed - 250) / 900)), pts = tr.map((q2) => [q2.x, q2.y]);
        const ga = (boost ? 0.35 : 0.25) * k * 2.2, ca2 = (boost ? 0.9 : 0.7) * k * 1.15;
        trailGlow.set(pts, 0.3, (i, n) => (i / n) * (boost ? 22 : 14), () => [tc[0] * ga, tc[1] * ga, tc[2] * ga]);
        trailCore.set(pts, 0.31, (i, n) => (i / n) * (boost ? 7 : 4), () => [tc[0] * ca2, tc[1] * ca2, tc[2] * ca2]);
      } else { trailGlow.mesh.visible = false; trailCore.mesh.visible = false; }
      const ca = Math.cos(-p.rot), sa = Math.sin(-p.rot), live = st === "play" && (speed > 450 || !p.grounded);
      for (let k = 0; k < 2; k++) { const h = tipHist[k], lx = k ? 50 : -50, wy = -7;
        if (live) h.push([p.x + (lx * ca - wy * sa), p.y - (lx * sa + wy * ca)]); else if (h.length) h.shift();
        if (h.length > 26) h.shift(); if (!live && h.length) h.shift();
        if (h.length >= 3) { const kk = 0.6 + 0.8 * spN; tipTr[k].set(h, k ? 0.22 : -0.22, (i, n) => (i / n) * (3 + 3 * spN), (i, n) => { const a = (i / n) * kk; return [tc[0] * a * 0.5 + 0.2 * a, tc[1] * a * 0.5 + 0.7 * a, tc[2] * a * 0.5 + 0.9 * a]; }); }
        else tipTr[k].mesh.visible = false; }

      // ---------- the flight path, rings and meteors ----------
      const A = S.arcPath;
      if (A) { const upto = A.T * easeOut(A.t / 0.55), pts = []; for (let i = 0; i <= 40; i++) { const tt = upto * i / 40; pts.push([A.x0 + A.vx * tt, A.y0 + A.vy * tt + 0.5 * A.g * tt * tt - 30]); }
        const c3 = hex(A.color), a = 0.85 * Math.min(1, Math.max(0, A.fade)) * 1.6; arcLine.set(pts, 0.2, 2.5 + 1 / sc, () => [lin(c3[0]) * a, lin(c3[1]) * a, lin(c3[2]) * a]);
        arcLine.u.uOff.value = -t * 80; arcLine.u.uDash.value = 16 + 4 / sc; arcLine.u.uGap.value = 12 + 4 / sc; const h = pts[pts.length - 1]; glow(X(h[0]), Y(h[1]), 0.25, (12 + 5 / sc) * U, 1.4, 1.4, 1.4);
      } else arcLine.mesh.visible = false;
      let nr = 0;
      for (const r of S.rings) { if (nr >= RN) break; const u = 1 - r.life / r.max, R1 = easeOut(u) * r.maxR, lw = Math.max(1 / sc, r.width * (1 - u) + 1 / sc), s = R1 + lw / 2; if (s <= 0) continue;
        M.compose(V3.set(X(r.x), Y(r.y), 0.2), Q.identity(), SC3.set(s * U, s * 0.55 * U, 1)); rings.setMatrixAt(nr, M); const c3 = hex(r.color), a = (1 - u) * 0.9 * 1.5;
        rCol[nr * 3] = lin(c3[0]) * a; rCol[nr * 3 + 1] = lin(c3[1]) * a; rCol[nr * 3 + 2] = lin(c3[2]) * a; rW[nr] = Math.min(0.5, (lw / 2) / s); nr++; }
      rings.count = nr; rings.instanceMatrix.needsUpdate = true; ringGeo.attributes.aCol.needsUpdate = true; ringGeo.attributes.aW.needsUpdate = true;
      let nm = 0;
      for (const m of S.meteors) { if (nm >= MET) break; const x0 = m.x - m.vx * 0.12, y0 = m.y - m.vy * 0.12; let nx = -(m.y - y0), ny = m.x - x0; const l = Math.hypot(nx, ny) || 1; const w = Math.max(1 / sc, 3.5); nx = nx / l * w; ny = ny / l * w;
        const o = nm * 12; const P4 = [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [m.x + nx, m.y + ny], [m.x - nx, m.y - ny]];
        for (let j = 0; j < 4; j++) { mPos[o + j * 3] = X(P4[j][0]); mPos[o + j * 3 + 1] = Y(P4[j][1]); mPos[o + j * 3 + 2] = 0.15; const head = j >= 2; mCl[o + j * 3] = head ? 0.6 * 1.6 : 0; mCl[o + j * 3 + 1] = head ? 0.68 * 1.6 : 0; mCl[o + j * 3 + 2] = head ? 1.6 : 0; }
        glow(X(m.x), Y(m.y), 0.2, 22 * U, 1.5, 1.6, 1.8); glow(X(m.x), Y(m.y), 0.2, 60 * U, 0.08, 0.12, 0.45);
        if (Math.random() < 0.6 * spMul) spark(X(m.x), Y(m.y), 0.15, -m.vx * U * 0.1 + rr(1.5), m.vy * U * 0.1 + rr(1.5), rr(0.5), 0.45, 0.05, 1.2, 1.5, 2.6, -2, 0.8);
        nm++; }
      touch(maPos, nm * 12); touch(maCl, nm * 12); mGeo.setDrawRange(0, nm * 6); metMesh.visible = nm > 0;
      for (const q2 of S.particles) { const a = q2.life / q2.max, c3 = rgbOf(q2.color), k = a * 0.9 * 1.3; glow(X(q2.x), Y(q2.y), 0.3, (q2.size * (0.6 + a * 0.6) + 0.5 / sc) * 3.6 * U, c3[0] * k, c3[1] * k, c3[2] * k); }
      if (pw.comet > 0) glow(RX, Y(p.y - 28), 0.2, 160 * U, 0.5, 0.2, 0.06);

      // ---------- the action throws particles, flashes and shake ----------
      if (st === "play" && dt > 0) {
        const tcL = [tc[0] * 2.4, tc[1] * 2.4, tc[2] * 2.4];
        if (p.grounded && speed > 150) {                                         // sand spray off the blade's tail and sparks off the rail
          sprayAcc += dt * (14 + speed / 40) * spMul; const sand = sandOf(), bx = X(p.x) - Math.cos(p.rot) * 1.1, by = Y(gY) + 0.06;
          while (sprayAcc > 1) { sprayAcc--; dust(bx + rr(0.2), by, rr(0.35), -p.vx * U * 0.18 + rr(0.8), 0.4 + Math.random() * 1.4 * (0.5 + spN), rr(0.9), 0.5 + Math.random() * 0.5, 0.12 + Math.random() * 0.2, sand[0] * 0.5, sand[1] * 0.5, sand[2] * 0.5, 2.4);
            if (Math.random() < 0.45) spark(bx, by + 0.05, rr(0.15), -p.vx * U * 0.25 + rr(1.5), 0.6 + Math.random() * 2.5 * spN, rr(0.6), 0.25 + Math.random() * 0.25, 0.035, CYAN[0], CYAN[1], CYAN[2], -9, 0.85); } }
        if (prev.state === "play" && !prev.grounded && p.grounded) {             // landing: dust ring, sparks, flash, light and a jolt
          const hard = clamp(prev.vy / 1400, 0.25, 1.3), sand = sandOf(), lx = RX, lyy = Y(gY) + 0.05;
          for (let i = 0, n = Math.round(34 * hard * spMul); i < n; i++) { const a = rr(1); dust(lx + rr(0.5), lyy, rr(0.6), a * 4 * hard + p.vx * U * 0.2, 0.3 + Math.random() * 1.6 * hard, rr(2.2), 0.6 + Math.random() * 0.6, 0.2 + Math.random() * 0.35, sand[0] * 0.6, sand[1] * 0.6, sand[2] * 0.6, 2.6); }
          burst(lx, lyy + 0.08, 0, 30 * hard, 8 * hard, 0.55, 0.05, [CYAN, WHITE, tcL], { flat: true, up: 2.5, vx: p.vx * U * 0.2 });
          flash(lx, lyy + 0.25, 0.35, 1.4 + hard * 1.6, [1.3, 1.5, 1.7], 0.22, 8 * hard, 0.1 * hard, 0.8 * hard); }
        if (prev.state === "play" && prev.grounded && !p.grounded && p.vy < -500) {   // take-off off the ramp
          burst(RX, Y(gY) + 0.1, 0, 34, 7, 0.6, 0.05, [CYAN, PINK, WHITE], { vx: p.vx * U * 0.35, vy: -p.vy * U * 0.1, grav: -6 });
          flash(RX, Y(gY) + 0.3, 0.4, 3, [1.4, 1.7, 2.0], 0.3, 10, 0.12, 0.6); }
        if (S.islandIdx !== prev.island && prev.island >= 0) {                     // a new island
          burst(RX, RY + 0.7, 0, 90, 10, 1.1, 0.06, [GOLD, PINK, CYAN, WHITE], { grav: -3 }); flash(RX, RY + 0.7, 0.5, 6, [2, 1.7, 1.4], 0.5, 18, 0.3, 1.2); }
        emitAcc += dt * 60 * spMul;
        while (emitAcc > 1) { emitAcc--;
          if (pw.comet > 0) spark(RX + rr(0.5), RY + 0.7 + rr(0.5), rr(0.4), -p.vx * U * 0.3 + rr(1), rr(1) + 0.5, rr(0.6), 0.5, 0.06, 2.8, 1.0, 0.25, -1, 0.85);
          if (pw.gale > 0 && Math.random() < 0.6) spark(RX + 2 + rr(2), RY + 0.7 + rr(1.6), rr(1), -p.vx * U * 0.8 - 6, rr(0.3), 0, 0.35, 0.03, 0.6, 2.2, 2.8, 0, 0.95);
          if (S.fever > 0 && Math.random() < 0.7) { const c = [GOLD, PINK, CYAN][(Math.random() * 3) | 0]; spark(RX + rr(0.6), RY + 0.7 + rr(0.7), rr(0.4), rr(2.5) - p.vx * U * 0.2, rr(2.5) + 1, rr(1.5), 0.6, 0.05, c[0], c[1], c[2], -4, 0.85); }
          if (p.dive && Math.random() < 0.7) spark(RX + rr(0.4), RY + 1.2 + rr(0.6), rr(0.3), rr(0.6), -p.vy * U * 0.25, 0, 0.3, 0.03, 2.2, 2.2, 2.6, 0, 0.9);
          if (p.spin && Math.random() < 0.5) { const a = t * 14 + Math.random(); spark(RX + Math.cos(a) * 1.3, RY + 0.7 + Math.sin(a) * 1.3, 0.2, -Math.sin(a) * 4, Math.cos(a) * 4, 0, 0.35, 0.04, tcL[0], tcL[1], tcL[2], 0, 0.8); }
          if (!p.grounded && speed > 900 && Math.random() < 0.25) spark(RX + rr(0.8), RY + 0.6 + rr(0.8), rr(0.5), -p.vx * U * 0.4, -p.vy * U * 0.4, 0, 0.25, 0.025, 1.2, 1.6, 2.2, 0, 0.95);
        }
        const nowShards = new Set(S.shards);                                        // collected crystals burst into glints
        for (const s of shardSeen) if (!nowShards.has(s)) { if (Math.abs(s.x - p.x) < 220 && Math.abs(s.y - p.y) < 260) { burst(X(s.x), Y(s.y), 0, s.star ? 40 : 18, s.star ? 7 : 4.5, 0.5, 0.045, s.star ? [PINK, WHITE, GOLD] : [CYAN, WHITE], { grav: -2 }); flash(X(s.x), Y(s.y), 0.3, s.star ? 2.6 : 1.3, s.star ? [1.8, 1.2, 2.2] : [1, 1.8, 2.2], 0.2, s.star ? 6 : 3, s.star ? 0.08 : 0.03, s.star ? 0.4 : 0.1); } shardSeen.delete(s); }
        for (const s of S.shards) if (Math.abs(s.x - cx) < viewW) shardSeen.add(s);
        const nowPicks = new Set(S.pickups);
        for (const [qq, col] of pickSeen) if (!nowPicks.has(qq)) { if (Math.abs(qq.x - p.x) < 260 && Math.abs(qq.y - p.y) < 300) { const c = rgbLin(col, 2.6); burst(X(qq.x), Y(qq.y), 0, 60, 8, 0.8, 0.06, [c, WHITE], { grav: -2 }); flash(X(qq.x), Y(qq.y), 0.4, 4.5, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], 0.4, 14, 0.2, 0.8); } pickSeen.delete(qq); }
        for (const qq of S.pickups) if (Math.abs(qq.x - cx) < viewW) { const Pw = S.POWER[qq.type]; if (Pw) pickSeen.set(qq, Pw.color); }
      } else { shardSeen.clear(); pickSeen.clear(); }
      if (st === "over" && prev.state !== "over") {                               // the wipe-out: a big burst, smoke, flash and a jolt
        const sand = sandOf(); burst(RX, RY + 0.6, 0, 140, 11, 1.2, 0.07, [PINK, CYAN, WHITE, GOLD, [tc[0] * 2.4, tc[1] * 2.4, tc[2] * 2.4]], { grav: -6 });
        for (let i = 0; i < 40 * spMul; i++) dust(RX + rr(0.8), RY + 0.4 + rr(0.6), rr(0.8), rr(3), rr(2) + 1, rr(2), 1.2 + Math.random(), 0.4 + Math.random() * 0.5, sand[0] * 0.35 + 0.05, sand[1] * 0.3 + 0.02, sand[2] * 0.4 + 0.06, 3);
        flash(RX, RY + 0.6, 0.6, 9, [2.2, 1.6, 2.2], 0.6, 30, 0.45, 2.2); }

      // ---------- the storm, its lightning and its embers ----------
      const L1 = S.lightning, stormOn = st !== "menu", sx = S.storm.x;
      for (let i = 0; i < stormLayers.length; i++) { const L = stormLayers[i]; L.m.visible = stormOn && (i > 0 || lvl >= 2); if (!L.m.visible) continue;
        const kz = (dist - L.z) / dist, front = (EX + (X(sx) - EX) * kz) / U - (i === 2 ? 0 : (2 - i) * 70);
        L.u.uFront.value = front; L.u.uT.value = t; L.u.uFlash.value = L1 ? L1.life * 0.8 : 0;
        L.m.position.set(EX + (CX - EX) * kz, camera.position.y + (CY - camera.position.y) * kz, L.z); L.m.scale.set((halfW + Math.abs(ox)) * kz * 2.6 + 8, (halfH + Math.abs(oy)) * kz * 2.6 + 8, 1); }
      const frontVis = stormOn && X(sx) > CX - halfW - 4 && X(sx) < CX + halfW + 4;
      stormL.intensity = frontVis ? 30 * (0.6 + 0.4 * Math.sin(t * 13) * Math.sin(t * 7.3)) + (L1 ? 140 * L1.life : 0) : 0; stormL.position.set(X(sx) + 1.5, CY + rr(halfH * 0.5), 2);
      if (frontVis && st === "play") { const n = dt * 40 * spMul; for (let i = 0; i < n; i++) spark(X(sx) + rr(0.6), CY + rr(halfH), rr(1.2), 2 + Math.random() * 4, rr(1) + 0.5, 0, 0.8 + Math.random() * 0.6, 0.035, 2.6, 0.4 + Math.random() * 0.6, 2.0, -1, 0.9); }
      if (L1 && stormOn) { const a = L1.life / 0.16; bolt.set(L1.pts, 0.6, () => Math.max(1.6 / sc, 2.2), () => [2.6 * a, 2.1 * a, 2.8 * a]); const b = L1.pts[L1.pts.length - 1];
        boltL.intensity = 260 * a; boltL.position.set(X(b[0]), Y(b[1]), 6);
        if (L1 !== prev.bolt) { burst(X(b[0]), Y(b[1]), 0.3, 40, 9, 0.6, 0.05, [[2, 1.6, 2.8], WHITE], { grav: -6 }); flash(X(b[0]), Y(b[1]), 0.5, 5, [1.8, 1.5, 2.4], 0.3, 0, 0.18, 1.0); } }
      else { bolt.mesh.visible = false; boltL.intensity = 0; }
      prev.bolt = L1; prev.grounded = p.grounded; prev.vy = p.vy; prev.state = st; prev.island = S.islandIdx;

      // ---------- particle simulation ----------
      let nsp = 0;
      for (let i = 0; i < SPN; i++) { const o = i * 14; if (sp[o + 6] <= 0) continue; sp[o + 6] -= dt; if (sp[o + 6] <= 0) continue;
        const f = Math.pow(sp[o + 13], dt * 10); sp[o + 3] *= f; sp[o + 4] = sp[o + 4] * f + sp[o + 12] * dt; sp[o + 5] *= f;
        sp[o] += sp[o + 3] * dt; sp[o + 1] += sp[o + 4] * dt; sp[o + 2] += sp[o + 5] * dt;
        const a = Math.pow(sp[o + 6] / sp[o + 7], 0.7), w = sp[o + 8], vx = sp[o + 3], vy = sp[o + 4], vl = Math.hypot(vx, vy);
        let lx = vx * 0.04, ly = vy * 0.04; const ll = Math.hypot(lx, ly); if (ll < w * 2) { const s = ll > 1e-5 ? (w * 2) / ll : 0; lx = ll > 1e-5 ? lx * s : w * 2; ly *= s; }
        const nx = vl > 1e-5 ? -vy / vl * w : 0, ny = vl > 1e-5 ? vx / vl * w : w;
        const P0 = nsp * 12, hx = sp[o], hy = sp[o + 1], hz = sp[o + 2];
        spPos[P0] = hx - lx + nx; spPos[P0 + 1] = hy - ly + ny; spPos[P0 + 2] = hz; spPos[P0 + 3] = hx - lx - nx; spPos[P0 + 4] = hy - ly - ny; spPos[P0 + 5] = hz;
        spPos[P0 + 6] = hx + nx; spPos[P0 + 7] = hy + ny; spPos[P0 + 8] = hz; spPos[P0 + 9] = hx - nx; spPos[P0 + 10] = hy - ny; spPos[P0 + 11] = hz;
        for (let j = 0; j < 4; j++) { spCol[P0 + j * 3] = sp[o + 9] * a; spCol[P0 + j * 3 + 1] = sp[o + 10] * a; spCol[P0 + j * 3 + 2] = sp[o + 11] * a; }
        nsp++; }
      touch(spaPos, nsp * 12); touch(spaCol, nsp * 12); spGeo.setDrawRange(0, nsp * 6); sparkMesh.visible = nsp > 0;
      let nd = 0;
      for (let i = 0; i < DPN; i++) { const o = i * 13; if (dp[o + 6] <= 0) continue; dp[o + 6] -= dt; if (dp[o + 6] <= 0) continue;
        const f = Math.pow(0.25, dt); dp[o + 3] *= f; dp[o + 4] = dp[o + 4] * f + 0.25 * dt; dp[o + 5] *= f;
        dp[o] += dp[o + 3] * dt; dp[o + 1] += dp[o + 4] * dt; dp[o + 2] += dp[o + 5] * dt;
        const u = 1 - dp[o + 6] / dp[o + 7];
        dPos[nd * 3] = dp[o]; dPos[nd * 3 + 1] = dp[o + 1]; dPos[nd * 3 + 2] = dp[o + 2];
        dCol[nd * 4] = dp[o + 9]; dCol[nd * 4 + 1] = dp[o + 10]; dCol[nd * 4 + 2] = dp[o + 11]; dCol[nd * 4 + 3] = (1 - u) * 0.75 * Math.min(1, u * 12);
        dSize[nd] = dp[o + 8] * (1 + dp[o + 12] * u); nd++; }
      touch(daPos, nd * 3); touch(daCol, nd * 4); touch(daSize, nd); dGeo.setDrawRange(0, nd); dustPts.visible = nd > 0;
      for (const f of flashes) { if (!f.s.visible) continue; f.life -= dt; if (f.life <= 0) { f.s.visible = false; continue; }
        const u = 1 - f.life / f.max; f.s.scale.setScalar(f.size * (0.45 + easeOut(u) * 0.9)); f.s.material.opacity = Math.pow(1 - u, 1.5); f.s.material.rotation = f.rot + u * 0.7; }
      flashL.intensity = lightPulse * 12; lightPulse *= Math.exp(-dt * 9);
      if (post.grade) { post.grade.uniforms.flash.value = screenFlash; post.grade.uniforms.speed.value = st === "play" ? spN * 0.1 : 0; }
      screenFlash *= Math.exp(-dt * 10);

      touch(gaPos, ng * 3); touch(gaCol, ng * 3); touch(gaSize, ng); gGeo.setDrawRange(0, ng);
      if (mir) mir.beginFrame();
      post.render(dt);
    },
  };
  return api;
}
