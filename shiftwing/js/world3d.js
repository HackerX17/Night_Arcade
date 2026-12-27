// Shiftwing in 3D: the Four Reaches in daylight. One renderer serves two looks: "hq" (shadows, glass and water skins,
// the densest water mesh, the most particles) and "3d" (the same world, lighter on the GPU). It reads the game state
// from sim.js and draws it; it never changes the game.
import * as THREE from "three";
import * as K from "../../hq/kit/hq.js";
import { makeCraft, NOISE3, mergeGeos, bumpNormal } from "./craft.js";
import { FINISH, FORMS, REACHES, halfWidth, wallHeight, reachMix, rockPos, clamp, curvature, CAVES, caveW } from "./sim.js";

const P3 = [0, 0, 0], Q3 = [0, 0, 0], tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpC = new THREE.Color();
const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- value noise for the terrain (JS side) ----------
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn2(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), ux), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), ux), uy); }
function fbm(x, y, o = 5) { let a = 0, f = 1, w = 0.5, t = 0; for (let k = 0; k < o; k++) { a += w * vn2(x * f, y * f); t += w; f *= 2.03; w *= 0.5; } return a / t; }
function ridge(x, y, o = 4) { let a = 0, f = 1, w = 0.5, t = 0; for (let k = 0; k < o; k++) { a += w * (1 - Math.abs(vn2(x * f, y * f) * 2 - 1)); t += w; f *= 2.1; w *= 0.5; } return a / t; }

// ---------- the look of each reach: sky, sun, sea, fog ----------
const LOOKS = [
  { zen: [0.1, 0.27, 0.62], hor: [0.62, 0.74, 0.84], sun: [-0.55, 0.68, 0.18], sunCol: [1.6, 1.45, 1.25], cloud: 0.48, cloudCol: [1.0, 1.02, 1.06], fog: 0.00026,
    deep: [0.0, 0.06, 0.07], scatter: [0.0, 0.33, 0.25], wave: 0.55, ice: 0, hemiSky: 0x9cc4ff, hemiGnd: 0x3a6a6a, sunK: 1, hemiK: 1.3 },
  { zen: [0.15, 0.18, 0.22], hor: [0.5, 0.55, 0.58], sun: [0.3, 0.5, 0.8], sunCol: [1.15, 1.12, 1.05], cloud: 0.86, cloudCol: [0.62, 0.64, 0.68], fog: 0.0011,
    deep: [0.0, 0.045, 0.05], scatter: [0.02, 0.18, 0.17], wave: 0.42, ice: 0, hemiSky: 0xb8c8d2, hemiGnd: 0x4a5a50, sunK: 0.7, hemiK: 2.3 },
  { zen: [0.14, 0.3, 0.62], hor: [0.62, 0.72, 0.84], sun: [0.55, 0.32, -0.77], sunCol: [1.5, 1.45, 1.4], cloud: 0.36, cloudCol: [1.0, 1.03, 1.08], fog: 0.0008,
    deep: [0.01, 0.04, 0.07], scatter: [0.05, 0.2, 0.3], wave: 0.22, ice: 0.75, hemiSky: 0xc4dcff, hemiGnd: 0x7c8c9c, sunK: 0.9, hemiK: 1.4 },
  { zen: [0.17, 0.13, 0.21], hor: [0.74, 0.58, 0.64], sun: [-0.2, 0.16, -0.98], sunCol: [1.35, 0.95, 0.8], cloud: 0.8, cloudCol: [0.5, 0.36, 0.4], fog: 0.0007,
    deep: [0.01, 0.03, 0.035], scatter: [0.03, 0.09, 0.09], wave: 0.45, ice: 0, hemiSky: 0x9a92b4, hemiGnd: 0x1c1618, sunK: 0.75, hemiK: 1.1 },
];
for (const L of LOOKS) { const v = new THREE.Vector3(...L.sun).normalize(); L.sun = [v.x, v.y, v.z]; }
const MIXW = [0, 0, 0, 0];
function blendLook(s, out) {
  reachMix(s, MIXW);
  for (const k of ["zen", "hor", "sun", "sunCol", "cloudCol", "deep", "scatter"]) { const o = out[k] || (out[k] = [0, 0, 0]); o[0] = o[1] = o[2] = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) o[j] += LOOKS[i][k][j] * MIXW[i]; }
  for (const k of ["cloud", "fog", "wave", "ice", "sunK", "hemiK"]) { out[k] = 0; for (let i = 0; i < 4; i++) out[k] += LOOKS[i][k] * MIXW[i]; }
  let bi = 0; for (let i = 1; i < 4; i++) if (MIXW[i] > MIXW[bi]) bi = i; out.main = bi; out.w = MIXW;
  return out;
}

const SKY_GLSL = `uniform vec3 uZen, uHor, uSunDir, uSunCol, uCloudCol; uniform float uCloud, uTime;
float skH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float skN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(skH(i), skH(i + vec2(1.0, 0.0)), f.x), mix(skH(i + vec2(0.0, 1.0)), skH(i + vec2(1.0, 1.0)), f.x), f.y); }
float skF(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 5; i++){ a += w * skN(p); p = p * 2.07 + vec2(1.7, 9.2); w *= 0.5; } return a; }
vec3 skyCol(vec3 d, float clouds){
  float y = d.y, s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uHor, uZen, pow(smoothstep(-0.02, 0.7, y), 0.55));
  c += uSunCol * (pow(s, 6.0) * 0.18 + pow(s, 48.0) * 0.35) * (1.0 - smoothstep(0.0, 0.6, y) * 0.5);
  if (clouds > 0.5 && y > 0.0) {
    vec2 p = d.xz / (y + 0.06) * 0.9 + vec2(uTime * 0.006, uTime * 0.002);
    float n = skF(p), n2 = skF(p * 1.9 + 3.1), cov = smoothstep(1.02 - uCloud, 1.32 - uCloud, n * 0.8 + n2 * 0.28);
    float lit = smoothstep(0.35, 0.9, n2) * 0.6 + pow(s, 3.0) * 0.5;
    vec3 cc = uCloudCol * (0.62 + 0.5 * lit) + uSunCol * pow(s, 8.0) * 0.35;
    c = mix(c, cc, cov * smoothstep(0.0, 0.12, y) * 0.95);
  }
  c += uSunCol * pow(s, 2200.0) * 60.0;   // the sun's disc
  if (y < 0.0) c = mix(uHor, uHor * 0.7, smoothstep(0.0, -0.3, y));
  return c;
}`;

export function createWorld({ edition = "hq", parent = document.body, before = null, course, onReady = null, model = null } = {}) {
  const HQ = edition === "hq";
  const V = K.view({ parent, before, tier: HQ ? K.startTier() : "low", lockTier: !HQ });
  const renderer = V.renderer, tierName = () => V.tier.name, fxK = () => (HQ ? V.tier.fx : 0.35);
  renderer.shadowMap.enabled = HQ; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 6000);
  scene.fog = new THREE.FogExp2(0x9fb8cc, 0.0006);
  const look = blendLook(0, {});
  const skyU = { uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() }, uCloudCol: { value: new THREE.Vector3() }, uCloud: { value: 0.5 }, uTime: { value: 0 } };
  const setSkyU = (U, L) => { U.uZen.value.fromArray(L.zen); U.uHor.value.fromArray(L.hor); U.uSunDir.value.fromArray(L.sun); U.uSunCol.value.fromArray(L.sunCol); U.uCloudCol.value.fromArray(L.cloudCol); U.uCloud.value = L.cloud; };

  // ---------- sky ----------
  const skyMat = (U) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: "varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: SKY_GLSL + "\nvarying vec3 vD; void main(){ gl_FragColor = vec4(skyCol(normalize(vD), 1.0), 1.0); }" });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), skyMat(skyU)); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // reflection maps: one per reach, from its own sky (built once)
  const pmrem = new THREE.PMREMGenerator(renderer), envs = [];
  {
    const es = new THREE.Scene(), U = THREE.UniformsUtils.clone(skyU), m = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat(U)); es.add(m);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x0a1418 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -2; es.add(ground);
    for (let i = 0; i < 4; i++) { setSkyU(U, LOOKS[i]); ground.material.color.setRGB(...LOOKS[i].deep).multiplyScalar(2.5); try { envs.push(pmrem.fromScene(es, 0.02).texture); } catch (e) { envs.push(null); } }
  }
  let envI = -1;

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight(0x9cc4ff, 0x2a4a50, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun, sun.target);
  if (HQ) { sun.castShadow = true; const n = tierName() === "high" ? 2048 : 1024; sun.shadow.mapSize.set(n, n); const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 10; sc.far = 900; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; }
  const lavaL = [0, 1].map(() => { const l = new THREE.PointLight(0xff6a20, 0, 160, 1.6); scene.add(l); return l; });
  const craftL = new THREE.PointLight(0xff8a30, 0, 26, 1.8); scene.add(craftL);

  // ---------- the sea ----------
  const waterN = bumpNormal(256, 16, 21, 5);
  const WAKE = 40, wakeArr = []; for (let i = 0; i < WAKE; i++) wakeArr.push(new THREE.Vector4(0, 0, 0, 9));
  const waterU = Object.assign(THREE.UniformsUtils.clone(skyU), {
    uDeep: { value: new THREE.Vector3() }, uScatter: { value: new THREE.Vector3() }, uWave: { value: 1 }, uIce: { value: 0 }, uFogCol: { value: new THREE.Color() }, uFogD: { value: 0.0005 },
    uNorm: { value: waterN }, uWake: { value: wakeArr }, uGlint: { value: 1 }, uReflK: { value: 1 }, uShadow: { value: new THREE.Vector4(0, 0, 0, 0) }, uLava: { value: 0 } });
  waterU.uTime = skyU.uTime;
  const WAVES = "const vec4 WV0 = vec4(0.83, 0.55, 0.031, 1.15); const vec4 WV1 = vec4(-0.4, 0.92, 0.052, 0.66); const vec4 WV2 = vec4(0.98, -0.2, 0.09, 0.42); const vec4 WV3 = vec4(-0.75, -0.66, 0.15, 0.28); const vec4 WV4 = vec4(0.3, -0.95, 0.31, 0.13); const vec4 WV5 = vec4(-0.95, 0.31, 0.6, 0.065);";
  const waterMat = new THREE.ShaderMaterial({ uniforms: waterU, fog: false, extensions: { derivatives: true },
    vertexShader: `uniform float uTime, uWave; varying vec3 vW; varying vec3 vN; varying float vH; ${WAVES}
      void wave(vec4 w, vec2 p, inout vec3 o, inout vec3 n){ float k = w.z, a = w.w * uWave, c = sqrt(9.8 / k), f = k * (dot(w.xy, p) - c * uTime);
        o.x += 0.6 * a * w.x * cos(f); o.z += 0.6 * a * w.y * cos(f); o.y += a * sin(f); n.x -= w.x * k * a * cos(f); n.z -= w.y * k * a * cos(f); }
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vec3 o = vec3(0.0), n = vec3(0.0, 1.0, 0.0);
        float fade = 1.0 - smoothstep(600.0, 1500.0, length(wp.xz - cameraPosition.xz));
        wave(WV0, wp.xz, o, n); wave(WV1, wp.xz, o, n); wave(WV2, wp.xz, o, n); wave(WV3, wp.xz, o, n); wave(WV4, wp.xz, o, n); wave(WV5, wp.xz, o, n);
        wp.xyz += o * fade; vH = o.y; vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, fade)); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: SKY_GLSL + `
      uniform vec3 uDeep, uScatter, uFogCol; uniform float uWave, uIce, uFogD, uLava; uniform sampler2D uNorm; uniform vec4 uWake[${WAKE}]; uniform vec4 uShadow; uniform float uGlint, uReflK;
      varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        vec2 uv = vW.xz;
        vec3 d1 = texture2D(uNorm, uv * 0.021 + vec2(uTime * 0.011, uTime * 0.006)).xyz * 2.0 - 1.0;
        vec3 d2 = texture2D(uNorm, uv * 0.067 - vec2(uTime * 0.017, -uTime * 0.012)).xyz * 2.0 - 1.0;
        vec3 d3 = texture2D(uNorm, uv * 0.19 + vec2(uTime * 0.03, uTime * 0.021)).xyz * 2.0 - 1.0;
        float far = smoothstep(80.0, 900.0, dist);
        vec3 dn = (d1 * 0.55 + d2 * 0.35 + d3 * 0.22 * (1.0 - far)) * mix(1.0, 0.35, far) * (0.45 + 0.55 * uWave);
        vec3 N = normalize(vN + vec3(dn.x, 0.0, dn.y) * mix(1.1, 0.4, far));
        // wake and spray: foam where the craft skimmed the sea
        float foam = 0.0, stir = 0.0;
        for (int i = 0; i < ${WAKE}; i++){ vec4 w = uWake[i]; float r = 4.5 + w.w * 12.0; vec2 q = vW.xz - w.xy; float dd = dot(q, q) / (r * r);
          float k = w.z * exp(-dd) * exp(-w.w * 0.7); stir += k; foam += k * (0.6 * exp(-dd * 0.8) + 0.5 * smoothstep(0.25, 1.0, dd + 0.4)) * (0.65 + 0.35 * sin(dd * 9.0 - w.w * 6.0)); }
        N = normalize(N + vec3(dn.y, 0.0, dn.x) * stir * 1.5);
        float ndv = max(dot(N, V), 0.0), fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01;
        vec3 refl = skyCol(normalize(R), 1.0 - far * 0.5) * uReflK;
        float sss = pow(max(dot(V, -uSunDir) * 0.5 + 0.5, 0.0), 3.0) * clamp(vH * 0.6 + 0.4, 0.0, 1.5) + 0.25;
        vec3 body = uDeep + uScatter * sss * (0.35 + 0.4 * max(uSunDir.y, 0.0));
        vec3 col = mix(body, refl * 0.9, fres);
        vec3 H = normalize(V + uSunDir); float spec = uGlint * pow(max(dot(N, H), 0.0), 1400.0) * 9.0 * (0.3 + 0.7 * far) + pow(max(dot(N, H), 0.0), 120.0) * 0.25;
        col += uSunCol * spec * (1.0 - foam);
        // crest foam on the open sea, a white churn in the wake
        float cf = smoothstep(0.55, 0.95, vH / max(0.2, uWave) * 0.5 + d2.x * 0.5) * uWave * (1.0 - far);
        float fm = clamp(foam * 1.6 + cf * 0.15, 0.0, 1.0) * smoothstep(0.35, 0.65, texture2D(uNorm, uv * 0.11 + d1.xy * 0.05).z * 0.7 + foam * 0.5);
        col = mix(col, vec3(0.9, 0.95, 0.97) * (0.6 + 0.4 * max(uSunDir.y, 0.2)) * (uSunCol.r * 0.4 + 0.6), fm);
        // Rime Canyon: floes of sea ice and slush
        if (uIce > 0.01) { float fl = skF(vW.xz * 0.018) * 0.7 + skF(vW.xz * 0.07) * 0.3; float ice = smoothstep(0.6, 0.63, fl + (uIce - 1.0) * 0.2) * min(1.0, uIce * 1.5);
          vec3 ic = vec3(0.8, 0.88, 0.95) * (0.75 + 0.25 * d3.z) + uSunCol * pow(max(dot(normalize(vec3(dn.x * 0.3, 1.0, dn.y * 0.3)), H), 0.0), 40.0) * 0.3; col = mix(col, ic, ice * 0.9); }
        // the craft's shadow: a soft dark patch under it
        vec2 sq = vW.xz - uShadow.xy; col *= 1.0 - uShadow.z * exp(-dot(sq, sq) / (uShadow.w * uShadow.w)) * 0.45;
        // lava light on the sea in the rift
        col += vec3(1.0, 0.35, 0.08) * uLava * (0.15 + 0.25 * fres);
        float fogF = 1.0 - exp(-dist * uFogD);
        col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0); }` });
  const WG = HQ ? (tierName() === "high" ? 260 : 190) : 120;
  // the sea mesh: dense near the middle, coarser toward the edge (a radial grid), follows the camera
  const water = (() => {
    const pos = [], idx = [], R = 3200, NR = WG, NA = HQ ? 160 : 96;
    for (let i = 0; i <= NR; i++) { const r = i === 0 ? 0 : Math.pow(i / NR, 2.4) * R; for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R);
    const m = new THREE.Mesh(g, waterMat); m.frustumCulled = false; scene.add(m); return m;
  })();

  // ---------- the cliffs: both walls of the corridor, built along the whole course ----------
  const rockN = bumpNormal(256, 24, 44, 9);
  // layered-rock detail made for this game (tools/shiftwing-rock.py): a seamless normal map and a colour map that multiplies the painted rock
  const texL = new THREE.TextureLoader(), rockTex = (f, srgb) => { const t = texL.load(new URL("../textures/" + f, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const rockN2 = HQ ? rockTex("rock-n.jpg", false) : rockN, rockC = HQ ? rockTex("rock-c.jpg", true) : null;
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rockC, roughness: 0.9, metalness: 0, normalMap: rockN2, normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: 0.9 });
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = skyU.uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aRG; attribute float aBas; varying vec2 vRG; varying float vBas; varying vec2 vU2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRG = aRG; vBas = aBas; vU2 = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vRG; varying float vBas; varying vec2 vU2; uniform float uTime;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n{ float cx = vU2.x * 26.0 / 3.6 + sin(vU2.y * 3.0) * 0.08; float id = floor(cx), fx = fract(cx); float hc = fract(sin(id * 12.9898) * 43758.5); float gr = smoothstep(0.0, 0.16, fx) * smoothstep(1.0, 0.84, fx); diffuseColor.rgb *= mix(1.0, (0.45 + 0.55 * gr) * (0.75 + 0.5 * hc), vBas); }")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vRG.x;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float lx = vU2.x * 26.0 / 46.0 + 0.35 * sin(vU2.y * 0.9 + floor(vU2.x * 26.0 / 46.0) * 2.1) + 0.12 * sin(vU2.y * 3.1); float id = floor(lx); float on = step(0.45, fract(sin(id * 7.31) * 4375.85)); float d = abs(fract(lx) - 0.5); float st = (smoothstep(0.045, 0.0, d) * 1.4 + smoothstep(0.12, 0.0, d) * 0.35) * on; float pool = step(1.4, vRG.y); totalEmissiveRadiance += vec3(1.0, 0.32, 0.05) * mix(min(vRG.y, 1.0) * st, max(0.0, vRG.y - 1.5) + st * 0.5, pool) * (2.4 + 0.8 * sin(uTime * 1.7 + vU2.y * 3.0)); }");
  };
  terrainMat.customProgramCacheKey = () => "sw-terrain";
  // a wall's cross-section: d metres out from the corridor's edge → height (the face, then rolling high ground and peaks behind)
  function profile(s, d, H) {
    if (H < 1) return -20;
    const face = H * 0.22 + 14, rough = fbm(s * 0.006, d * 0.01, 4);
    let y = H * Math.pow(sm(-4, face, d), 0.75) - 12 * (1 - sm(-8, 2, d));
    y += H * 0.42 * sm(face, face + 220, d) * ridge(s * 0.0022 + 11, d * 0.004, 4);
    y += H * 0.9 * sm(250, 700, d) * ridge(s * 0.0012, d * 0.002 + 3, 4);
    y += (rough - 0.5) * H * 0.25 * sm(0, face, d);
    return y;
  }
  const terrain = new THREE.Group(); scene.add(terrain);
  const COLS = {   // per reach: [rock, top cover, wet], roughness of the face and the cover
    rock: [[0.3, 0.29, 0.27], [0.13, 0.14, 0.14], [0.3, 0.52, 0.7], [0.085, 0.08, 0.085]],
    cover: [[0.2, 0.3, 0.12], [0.26, 0.38, 0.14], [0.9, 0.94, 1.0], [0.2, 0.19, 0.2]],
    rough: [[0.85, 0.9], [0.8, 0.95], [0.28, 0.7], [0.75, 0.95]],
  };
  function buildWalls() {
    const DSs = HQ ? 8 : 14, ND = HQ ? 34 : 22, CH = 320, Dmax = 900;
    const dRow = []; for (let j = 0; j <= ND; j++) dRow.push(-14 + Math.pow(j / ND, 1.9) * (Dmax + 14));
    for (let s0 = -600; s0 < FINISH + 1500; s0 += CH) for (const side of [-1, 1]) {
      const pos = [], col = [], rg = [], uv = [], idx = []; let any = false; const NS = Math.round(CH / DSs);
      for (let i = 0; i <= NS; i++) { const s = s0 + i * DSs, W = halfWidth(s), H = wallHeight(s); reachMix(s, MIXW);
        for (let j = 0; j <= ND; j++) { const d = dRow[j]; let y = profile(s + side * 997, d, H); if (H > 1) any = true;
          if (MIXW[3] > 0.01 || MIXW[2] > 0.01) { const face = H * 0.22 + 14, sp = Math.pow(ridge(s * 0.016 + side * 7, d * 0.014 + 2, 3), 5) * sm(face - 10, face + 40, d); y += sp * H * (MIXW[3] * 0.85 + MIXW[2] * 0.35); }
          // the face is never a straight wall: bays and buttresses along it, vertical grooves down it (outward only, so the corridor stays clear)
          const onFace = sm(-4, 30, d) * (1 - sm(160, 340, d));
          const bay = Math.max(0, fbm(s * 0.0045 + side * 31, 0.5, 3) - 0.42) * 120 * onFace;
          const groove = ridge(s * 0.028 + side * 5, y * 0.006 + side * 7, 4) * (6 + H * 0.07) * onFace + (fbm(s * 0.08, y * 0.05, 2) - 0.3) * 4 * onFace;
          course.point(s, side * (W + d + bay + groove), P3, y); pos.push(P3[0], y, P3[2]); uv.push(s / 26, y / 26 + d / 40);
          col.push(0, 0, 0); rg.push(0.9, 0);
        } }
      if (!any) continue;
      for (let i = 0; i < NS; i++) for (let j = 0; j < ND; j++) { const a = i * (ND + 1) + j, b = a + ND + 1; if (side < 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      // colour by slope, height and reach: grey rock faces, moss or snow or ash on the ledges, a dark wet band at the waterline, lava veins in the rift
      const N = g.attributes.normal, basA = new Float32Array(N.count);
      for (let i = 0; i <= NS; i++) { const s = s0 + i * DSs; reachMix(s, MIXW);
        for (let j = 0; j <= ND; j++) { const k = i * (ND + 1) + j, y = pos[k * 3 + 1], ny = N.getY(k), n = fbm(s * 0.02 + j * 0.7, y * 0.05, 3);
          let r = 0, gg = 0, b = 0, ro = 0, glow = 0, bas = 0;
          for (let q = 0; q < 4; q++) { const w = MIXW[q]; if (w < 0.001) continue;
            const R = COLS.rock[q], C = COLS.cover[q]; let cov = sm(q === 2 ? 0.38 : 0.55, q === 2 ? 0.62 : 0.8, ny + (n - 0.5) * 0.4) * (q === 0 || q === 1 ? sm(5, 30, y) : 1);
            if (q === 1) cov = Math.max(cov * 0.8, sm(0.72, 0.9, y / Math.max(1, wallHeight(s)) + (n - 0.5) * 0.25) * 0.92, sm(0.74, 0.82, fbm(s * 0.012 + 4, y * 0.015, 4)) * sm(8, 40, y) * 0.7);
            const strata = 0.85 + 0.15 * Math.sin(y * 0.21 + n * 5), crev = 0.6 + 0.4 * sm(0.25, 0.55, vn2(s * 0.09, y * 0.02 + j)), v = (0.7 + n * 0.55) * strata * crev; r += w * lerp(R[0] * v, C[0], cov); gg += w * lerp(R[1] * v, C[1], cov); b += w * lerp(R[2] * v, C[2], cov);
            ro += w * lerp(COLS.rough[q][0], COLS.rough[q][1], cov); if (q === 1 || q === 3 || q === 2) bas += w * (1 - cov) * sm(0.6, 0.2, Math.abs(ny)) * (q === 1 ? 1 : q === 2 ? 0.45 : 0.6);
            if (q === 3) glow += w * sm(6, 30, y) * (1 - sm(0.55, 0.8, y / Math.max(1, wallHeight(s)))) * sm(0.35, 0.55, vn2(s * 0.006 + side * 3, 0.5)) * (1 - cov);
          }
          { const cw = caveW(s); if (cw > 0) { const v = 0.75 + n * 0.5; r = lerp(r, 0.1 * v, cw); gg = lerp(gg, 0.42 * v, cw); b = lerp(b, 0.58 * v, cw); } }
          const wet = 1 - sm(0.5, 4, y); r *= 1 - wet * 0.55; gg *= 1 - wet * 0.5; b *= 1 - wet * 0.45; ro = lerp(ro, 0.25, wet);
          col[k * 3] = r; col[k * 3 + 1] = gg; col[k * 3 + 2] = b; rg[k * 2] = ro; rg[k * 2 + 1] = glow; basA[k] = bas; } }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("aRG", new THREE.Float32BufferAttribute(rg, 2)); g.setAttribute("aBas", new THREE.BufferAttribute(basA, 1));
      const m = new THREE.Mesh(g, terrainMat); m.receiveShadow = HQ; terrain.add(m);
    }
  }
  buildWalls();
  // snow-capped ranges far beyond the walls of Rime Canyon and the Cinder Rift, seen over the crests and down the open stretches
  (function buildRanges() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: false });
    for (const side of [-1, 1]) {
      const pos = [], col = [], idx = [], DS = 40, NJ = 8, s0 = 8400, s1 = FINISH + 1200, NS = Math.round((s1 - s0) / DS);
      for (let i = 0; i <= NS; i++) { const s = s0 + i * DS, base = 1050 + 260 * fbm(s * 0.0011 + side * 9, 0.3, 2);
        for (let j = 0; j <= NJ; j++) { const t = j / NJ, crest = 260 + 360 * Math.pow(ridge(s * 0.0024 + side * 4, 0.7, 4), 2.2);
          const y = crest * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.62) * 2.2) - 30;
          course.point(s, side * (base + t * 520), P3, y); pos.push(P3[0], y, P3[2]);
          const sn = sm(0.55, 0.75, y / Math.max(1, crest) + (fbm(s * 0.02, t * 6, 3) - 0.5) * 0.35), g = 0.16 + fbm(s * 0.03, t * 4, 2) * 0.08;
          col.push(lerp(g, 0.86, sn), lerp(g * 1.02, 0.9, sn), lerp(g * 1.1, 0.98, sn)); } }
      for (let i = 0; i < NS; i++) for (let j = 0; j < NJ; j++) { const a = i * (NJ + 1) + j, b = a + NJ + 1; if (side < 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); terrain.add(m);
    }
  })();

  // ---------- rock shapes: islands, sea stacks, boulders ----------
  function rockGeo(r, h, seed, det = 3) {
    const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const n = fbm(tmpV.x * 1.7 + seed, tmpV.y * 1.7 + tmpV.z * 1.3, 4); const k = 0.75 + n * 0.55; tmpV.multiplyScalar(k); tmpV.x *= r; tmpV.z *= r; tmpV.y *= h; if (tmpV.y < 0) tmpV.y *= 0.3; P.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); }
    g.computeVertexNormals(); return g;
  }
  function stackGeo(r, h, seed) {
    const g = new THREE.CylinderGeometry(r * 0.8, r * 1.15, h, HQ ? 20 : 12, HQ ? 24 : 10), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const a = Math.atan2(tmpV.z, tmpV.x), y = tmpV.y / h + 0.5, n = fbm(a * 1.3 + seed, y * 6, 4), k = 0.7 + n * 0.6 - 0.15 * Math.sin(y * 9 + seed);
      tmpV.x *= k; tmpV.z *= k; P.setXYZ(i, tmpV.x, tmpV.y + h / 2 - 4, tmpV.z); }
    g.computeVertexNormals(); const C = []; for (let i = 0; i < P.count; i++) { const y = P.getY(i), n = vn2(i * 0.37, y * 0.2); const top = sm(h - 10, h - 4, y); const v = 0.34 + n * 0.14; const wet = 1 - sm(0, 5, y);
      C.push(lerp(v * 1.08, 0.28, top) * (1 - wet * 0.5), lerp(v, 0.4, top) * (1 - wet * 0.5), lerp(v * 0.86, 0.13, top) * (1 - wet * 0.45)); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g;
  }
  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rockC, roughness: 0.88, normalMap: rockN2, envMapIntensity: 0.5 });
  // islands and headlands on the open sea: steep layered cliffs with grass on top, the tall ones snow-capped
  function plateauGeo(r, h, seed, peak) {
    const NR = HQ ? 70 : 34, NA = HQ ? 120 : 64, pos = [], uv = [], idx = [];
    // rings packed into the cliff band (t 0.9 to 1.01), so the face gets its ledges and strata
    const tAt = (u) => u < 0.4 ? 0.9 * Math.pow(u / 0.4, 0.75) : u < 0.86 ? 0.9 + 0.11 * (u - 0.4) / 0.46 : 1.01 + 0.24 * (u - 0.86) / 0.14;
    const edge = (th) => r * (0.72 + 0.4 * fbm(Math.cos(th) * 1.3 + seed, Math.sin(th) * 1.3 + seed * 0.7, 4));
    for (let i = 0; i <= NR; i++) { const t = tAt(i / NR);
      for (let j = 0; j <= NA; j++) { const th = j / NA * Math.PI * 2, e = edge(th), x = Math.cos(th) * t * e, z = Math.sin(th) * t * e;
        const cliff = 1 - sm(0.94, 1.0, t), top = (0.72 + 0.4 * fbm(x * 0.006 + seed, z * 0.006, 4)) * (1 - 0.2 * sm(0.4, 0.8, t) - 0.38 * sm(0.8, 0.975, t));   // a grassy shoulder rolling down to the cliff
        let y = h * top * cliff;
        if (peak) y += peak * Math.exp(-((t / 0.42) ** 2)) * (0.55 + 0.6 * ridge(x * 0.004 + seed, z * 0.004, 5)) * cliff;
        const step = 9 + h * 0.03; y += (Math.floor(y / step) * step - y) * 0.45 * (1 - sm(0.5, 0.85, cliff)) ;   // ledges down the cliff
        pos.push(x, Math.max(y, -4) - 2 * sm(1.0, 1.2, t), z); uv.push(x / 24, y / 24 + z / 60); } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal, C = [], snowLine = h * 0.95 + (peak || 0) * 0.35;
    for (let k = 0; k < pos.length / 3; k++) { const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], ny = N.getY(k), n = fbm(x * 0.02 + seed, z * 0.02 + y * 0.01, 4);
      const grass = Math.max(sm(0.45, 0.7, ny + (n - 0.5) * 0.35), sm(0.12, 0.32, ny + (n - 0.5) * 0.2) * sm(0.35, 0.55, y / h + (n - 0.5) * 0.2) * 0.95, sm(0.55, 0.8, ((y / (9 + h * 0.03)) % 1 + 1) % 1) * sm(0.3, 0.5, y / h) * 0.5), band = 0.78 + 0.22 * Math.sin(y * 0.5 + n * 3) * Math.sin(y * 0.13 + 1.7), moss = sm(0.55, 0.75, fbm(x * 0.05, y * 0.04 + z * 0.05, 3)) * 0.25;
      const ledge = sm(0.55, 0.8, ((y / (9 + h * 0.03)) % 1 + 1) % 1) * 0.8; let rr = 0.3 * band, gg = 0.28 * band, bb = 0.23 * band; const mz = Math.max(moss, ledge); rr = lerp(rr, 0.22, mz); gg = lerp(gg, 0.32, mz); bb = lerp(bb, 0.11, mz);
      const gc = [0.36 + n * 0.12, 0.5 + n * 0.1, 0.13 + n * 0.04]; rr = lerp(rr, gc[0], grass); gg = lerp(gg, gc[1], grass); bb = lerp(bb, gc[2], grass);
      const snow = sm(snowLine - 20, snowLine + 30, y + n * 40) * sm(0.3, 0.6, ny); rr = lerp(rr, 0.92, snow); gg = lerp(gg, 0.94, snow); bb = lerp(bb, 0.98, snow);
      const wet = 1 - sm(0, 6, y); C.push(rr * (1 - wet * 0.5), gg * (1 - wet * 0.5), bb * (1 - wet * 0.45)); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g;
  }
  const isleMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rockC, roughness: 0.92, normalMap: rockN2, normalScale: new THREE.Vector2(1.5, 1.5), envMapIntensity: 0.6 });
  {
    const islands = new THREE.Group(); scene.add(islands); let sd = 5; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    const put = (s, off, r, h, peak) => { const m = new THREE.Mesh(plateauGeo(r, h, R() * 50, peak), isleMat); course.point(s, off, P3, 0); m.position.set(P3[0], 0, P3[2]); m.rotation.y = R() * 6; m.receiveShadow = HQ; islands.add(m); };
    // a long headland down the right of the open sea, and a line of tall islands, some snow-capped, on the left and far ahead
    for (let s = -300; s < 4300; s += 420 + R() * 200) { const r = 300 + R() * 120; put(s, 135 + r * 1.02 + R() * 70, r, 170 + R() * 80, R() < 0.3 ? 110 : 0); }
    for (let k = 0; k < 9; k++) { const r = 160 + R() * 260; put(-200 + R() * 4400, -(200 + r * 1.42 + R() * 1200), r, 40 + R() * 80, R() < 0.6 ? 120 + R() * 160 : 0); }
    // past the finish of the rift, the course comes back out to open water on the way to the volcano: nothing more is needed there
  }
  // ice caves: a vault of glowing blue ice over two stretches of Rime Canyon
  {
    const caveMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { uTime: skyU.uTime },
      vertexShader: "varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float uTime; varying vec3 vW; varying vec3 vN;
        float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){ vec3 p = vW * 0.03; float n = n3(p) * 0.5 + n3(p * 2.3) * 0.3 + n3(p * 6.1) * 0.2; float streak = n3(vec3(vW.x * 0.02, vW.y * 0.2, vW.z * 0.02));
          vec3 deep = vec3(0.02, 0.12, 0.18), lit = vec3(0.35, 0.75, 0.9), wh = vec3(0.85, 0.95, 1.0);
          vec3 c = mix(deep, lit, smoothstep(0.3, 0.8, n)); c = mix(c, wh, smoothstep(0.72, 0.95, n * 0.7 + streak * 0.4) * 0.6);
          gl_FragColor = vec4(c * 1.1, 1.0); }` });
    for (const [a, b] of CAVES) {
      const pos = [], idx = [], NS = Math.round((b - a) / 6), NX = 28;
      for (let i = 0; i <= NS; i++) { const s = a + (b - a) * i / NS, W = halfWidth(s) + 12;
        for (let j = 0; j <= NX; j++) { const u = j / NX * 2 - 1, y = 50 + 16 * (1 - u * u) - 30 * Math.pow(Math.abs(u), 6) + (fbm(s * 0.02, u * 3, 3) - 0.5) * 8 - Math.max(0, ridge(s * 0.09, u * 6, 2) - 0.7) * 14; course.point(s, u * W, P3, y); pos.push(P3[0], y, P3[2]); } }
      for (let i = 0; i < NS; i++) for (let j = 0; j < NX; j++) { const q = i * (NX + 1) + j, r = q + NX + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, caveMat));
    }
  }
  // icebergs and floes in Rime Canyon and out into the rift's mouth
  {
    const bergMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, normalMap: rockN, normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 1.2, emissive: 0x0e2a3c, emissiveIntensity: 0.6 });
    const bergs = new THREE.Group(); scene.add(bergs); let sd = 31; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let k = 0; k < (HQ ? 70 : 36); k++) {
      const s = 8100 + R() * 4600, W = halfWidth(s), side = R() < 0.5 ? -1 : 1, x = side * W * (0.62 + R() * 0.5), r = 4 + R() * 14, h = r * (0.4 + R() * 0.9);
      const g = rockGeo(r, h, k * 7.7, HQ ? 3 : 2), P = g.attributes.position, C = [];
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), n = vn2(i * 0.13, y * 0.3); const top = sm(h * 0.2, h * 0.7, y); C.push(lerp(0.42, 0.92, top) * (0.85 + n * 0.2), lerp(0.7, 0.96, top) * (0.9 + n * 0.1), lerp(0.86, 1.0, top)); }
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      const m = new THREE.Mesh(g, bergMat); course.point(s, x, P3, 0); m.position.set(P3[0], -0.8, P3[2]); m.rotation.y = R() * 6; m.castShadow = HQ; bergs.add(m);
    }
  }
  // cumulus clouds: soft puffs, lit from above, in clusters high over the course
  {
    const N = 128, d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N - 0.5, v = y / N - 0.5, r = Math.hypot(u, v * 1.1) * 2;
      const n = fbm(x / N * 5, y / N * 5, 5), a = sm(1.0, 0.45, r + (n - 0.5) * 0.7), shade = 0.62 + 0.38 * sm(-0.3, 0.45, v + (n - 0.5) * 0.3);
      const k = (y * N + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255 * shade; d[k + 3] = 255 * a; }
    const tex = new THREE.DataTexture(d, N, N); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    const clouds = new THREE.Group(); scene.add(clouds); let sd = 77; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    const mats = [0, 1, 2, 3].map((q) => new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(...[[1, 1, 1.02], [0.82, 0.84, 0.88], [1, 1.01, 1.04], [0.35, 0.24, 0.24]][q]) }));
    for (let k = 0; k < (HQ ? 46 : 24); k++) {
      const s = -300 + R() * (FINISH + 1200), side = R() < 0.5 ? -1 : 1, off = side * (250 + R() * 1600), alt = 260 + R() * 420, q = s < 4000 ? 0 : s < 8000 ? 1 : s < 12000 ? 2 : 3;
      if (q === 1 && R() < 0.6) continue;
      course.point(s, off, P3, alt); const base = new THREE.Vector3(...P3), size = 90 + R() * 160;
      for (let i = 0; i < 7; i++) { const sp = new THREE.Sprite(mats[q]); const sz = size * (0.5 + R() * 0.6); sp.scale.set(sz * 1.4, sz, 1);
        sp.position.set(base.x + (R() - 0.5) * size * 1.6, base.y + (R() - 0.3) * size * 0.5, base.z + (R() - 0.5) * size * 0.8); sp.renderOrder = -1; clouds.add(sp); }
    }
  }
  // the volcano beyond the finish, smoking, with lava running down it
  const volcano = (() => {
    const g = new THREE.ConeGeometry(1300, 1000, HQ ? 96 : 48, HQ ? 40 : 18, true), P = g.attributes.position, C = [], RG = [], UVv = [];
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const a = Math.atan2(tmpV.z, tmpV.x), y = tmpV.y + 380, n = ridge(a * 3, y * 0.008, 4), k = 0.85 + n * 0.3;
      const crater = sm(880, 1000, y); tmpV.x *= k + crater * 0.25; tmpV.z *= k + crater * 0.25; P.setXYZ(i, tmpV.x, y - crater * 40, tmpV.z);
      const lava = sm(0.8, 0.86, ridge(a * 5 + 1.3, y * 0.004, 3)) * sm(80, 400, y) * (1 - crater); C.push(0.07 + n * 0.04, 0.06 + n * 0.03, 0.06 + n * 0.03); const gl = lava * 1.6 + crater * 1.2; RG.push(0.85, gl > 0.02 ? 1.5 + gl : 0); UVv.push(a * 30, y / 26); }
    g.computeVertexNormals(); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("aRG", new THREE.Float32BufferAttribute(RG, 2)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UVv, 2));
    const m = new THREE.Mesh(g, terrainMat); course.point(FINISH + 1500, 0, P3, 0); m.position.set(P3[0], -40, P3[2]); scene.add(m); return m;
  })();

  // ---------- falling water and lava: sheets with flowing streaks ----------
  const fallMat = (lava) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: skyU.uTime, uFogCol: waterU.uFogCol, uFogD: waterU.uFogD, uSunCol: skyU.uSunCol },
    vertexShader: "varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform float uTime, uFogD; uniform vec3 uFogCol, uSunCol; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){ float wx = (vW.x + vW.z) * 0.6; vec2 q = vec2(wx, vUv.y * 3.0 + uTime * ${lava ? "0.35" : "1.6"});
        float s = n(q) * 0.6 + n(q * vec2(2.3, 3.1) + 7.0) * 0.4, st = n(vec2(wx * 2.7, vUv.y * 9.0 + uTime * ${lava ? "0.8" : "3.4"}));
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x), top = smoothstep(1.0, 0.96, vUv.y);
        float a = clamp(s * 0.9 + st * 0.55 - ${lava ? "0.25" : "0.05"}, 0.0, 1.0) * edge * top;
        float base = smoothstep(0.12, 0.0, vUv.y);
        ${lava
          ? "vec3 c = mix(vec3(0.25, 0.04, 0.01), vec3(4.0, 1.3, 0.25), smoothstep(0.35, 0.9, s * 0.7 + st * 0.5)); a = clamp(a * 1.4 + 0.25, 0.0, 1.0) * edge * top;"
          : "vec3 c = mix(vec3(0.7, 0.78, 0.82), vec3(1.0, 1.04, 1.08), st) * (0.62 + uSunCol * 0.32); a = min(1.0, a * 0.95 + base * 0.7 * edge);"}
        float f = 1.0 - exp(-length(cameraPosition - vW) * uFogD); c = mix(c, uFogCol, f);
        gl_FragColor = vec4(c, a); }` });
  const waterFallMat = fallMat(false), lavaFallMat = fallMat(true);
  function sheet(s, xa, xb, ytop, mat) {   // a sheet across the corridor at s, from x = xa to xb, falling from ytop
    const NX = 8, NY = 12, pos = [], uv = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const t = j / NY, x = lerp(xa, xb, i / NX), y = ytop * (1 - t), bow = Math.sin(Math.PI * t) * 3 + t * 6; course.point(s + bow, x, P3, y); pos.push(P3[0], y, P3[2]); uv.push(i / NX, 1 - t); }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return new THREE.Mesh(g, mat);
  }
  // decorative falls down the fjord's walls
  const decorFalls = [];
  const fallMistMat = (() => { const N = 64, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N - 0.5, v = y / N - 0.5, r = Math.hypot(u, v) * 2, n = fbm(x / N * 4 + 9, y / N * 4, 4), a = Math.exp(-r * r * 3.2) * (0.6 + 0.8 * n) * sm(1, 0.7, r); const k = (y * N + x) * 4; d[k] = d[k + 1] = d[k + 2] = 245; d[k + 3] = 200 * a; }
    const t = new THREE.DataTexture(d, N, N); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.22, color: 0xeef4f6 }); })();
  {
    let sd = 9; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
    for (let s = 4150; s < 7900; s += 90 + R() * 130) { const side = R() < 0.5 ? -1 : 1, W = halfWidth(s), H = wallHeight(s), w = 14 + R() * 40;
      // follow the face down: sample the profile to find how far out the wall is at each height
      const pos = [], uv = [], idx = [], NY = 14;
      for (let j = 0; j <= NY; j++) { const t = j / NY, y = H * 0.95 * (1 - t); let d = 0; for (let dd = -8; dd < 200; dd += 2) if (profile(s + side * 997, dd, H) >= y) { d = dd; break; }
        for (let i = 0; i <= 1; i++) { course.point(s + (i - 0.5) * w, side * (W + d - 2.5), P3, y); pos.push(P3[0], y, P3[2]); uv.push(i, 1 - t); } }
      for (let j = 0; j < NY; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, waterFallMat); m.renderOrder = 2; scene.add(m); decorFalls.push({ s, side, x: side * (W + 2), w });
      for (let k = 0; k < 7; k++) { const sp = new THREE.Sprite(fallMistMat); const sz = w * (0.6 + R() * 0.6); sp.scale.set(sz * 1.5, sz, 1); course.point(s + (R() - 0.5) * w, side * (W - 4 - R() * 10), P3, sz * 0.25 + R() * 8); sp.position.set(...P3); sp.renderOrder = 4; scene.add(sp); } }
  }

  // ---------- particles: one additive pool (fire, sparks, glints) and one blended pool (spray, mist, smoke, snow) ----------
  const soft = (() => { const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, r = Math.sqrt(dx * dx + dy * dy), a = Math.max(0, 1 - r); const k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(255 * a * a * (3 - 2 * a)); }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.needsUpdate = true; t.magFilter = t.minFilter = THREE.LinearFilter; return t; })();
  function pool(n, additive) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), C = new Float32Array(n * 4), S = new Float32Array(n);
    g.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aCol", new THREE.BufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aSize", new THREE.BufferAttribute(S, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: soft }, scale: { value: 600 } },
      vertexShader: "attribute vec4 aCol; attribute float aSize; uniform float scale; varying vec4 vC; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(aSize * scale / max(0.5, -mv.z), 512.0); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb, vC.a * t.a); }" });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = additive ? 5 : 4; scene.add(pts);
    const live = []; for (let i = 0; i < n; i++) live.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), a: 1, s: 1, gs: 0, life: 0, max: 1, g: 0, drag: 0 });
    let head = 0;
    return {
      mat: m,
      add(p, v, col, a, s, life, { gs = 0, g = 0, drag = 0 } = {}) { const q = live[head]; head = (head + 1) % n; q.on = true; q.p.copy(p); q.v.copy(v); q.c.copy(col); q.a = a; q.s = s; q.gs = gs; q.life = 0; q.max = life; q.g = g; q.drag = drag; },
      update(dt) { let k = 0; for (let i = 0; i < n; i++) { const q = live[i]; if (q.on) { q.life += dt; if (q.life >= q.max) q.on = false; else { q.v.y -= q.g * dt; if (q.drag) q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt)); q.p.addScaledVector(q.v, dt); } }
        if (q.on) { const t = q.life / q.max, fade = Math.min(1, t * 8) * (1 - t) * (1 - t); P[k * 3] = q.p.x; P[k * 3 + 1] = q.p.y; P[k * 3 + 2] = q.p.z; C[k * 4] = q.c.r; C[k * 4 + 1] = q.c.g; C[k * 4 + 2] = q.c.b; C[k * 4 + 3] = q.a * fade; S[k] = q.s + q.gs * q.life; k++; } }
        g.setDrawRange(0, k); g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true; },
      clear() { for (const q of live) q.on = false; },
    };
  }
  const NP = HQ ? (tierName() === "high" ? 2600 : 1800) : 700;
  const glow = pool(NP, true), mist = pool(Math.round(NP * 0.7), false);

  // ---------- trails from the two nozzles, and speed streaks: camera-facing ribbons ----------
  function ribbon(n, additive = true) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * 2 * 3), A = new Float32Array(n * 2 * 4), idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aCol", new THREE.BufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: "attribute vec4 aCol; varying vec4 vC; void main(){ vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec4 vC; void main(){ gl_FragColor = vC; }" });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
    return { g, P, A, mesh, n };
  }
  const TRN = 18, trails = [0, 1].map(() => ({ r: ribbon(TRN), hist: [] }));
  const STRK = HQ ? 70 : 30, streakMesh = (() => {
    const g = new THREE.BufferGeometry(), P = new Float32Array(STRK * 4 * 3), A = new Float32Array(STRK * 4 * 4), idx = [];
    for (let i = 0; i < STRK; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aCol", new THREE.BufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "attribute vec4 aCol; varying vec4 vC; void main(){ vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec4 vC; void main(){ gl_FragColor = vC; }" });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 7; scene.add(mesh);
    const st = []; for (let i = 0; i < STRK; i++) st.push({ p: new THREE.Vector3(), life: 0, on: false });
    return { g, P, A, st };
  })();

  // ---------- the craft ----------
  const craft = makeCraft({ hq: HQ, glass: HQ && renderer.capabilities.isWebGL2, model }); scene.add(craft.group);
  const shadowBlob = 0;

  // ---------- gates: teal glass bubbles with a segmented rim, and the wanted form's sign inside ----------
  const ringGeo = new THREE.TorusGeometry(1, 0.045, 8, 120), discGeo = new THREE.CircleGeometry(1, 64), bubbleGeo = new THREE.SphereGeometry(1, 48, 24);
  const ringMat = (col) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(0x58f0dc) }, uA: { value: 1 }, uTime: skyU.uTime, uHot: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTime, uHot; varying vec3 vP;
      void main(){ float a = atan(vP.y, vP.x) / 6.28318 + 0.5; float seg = step(0.12, fract(a * 28.0)) * (0.55 + 0.45 * step(0.5, fract(a * 4.0 + uTime * 0.05)));
        gl_FragColor = vec4(uCol * (1.0 + uHot * 0.8) * seg, uA); }` });
  const bubbleMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    uniforms: { uCol: { value: new THREE.Color(0x48e8d0) }, uA: { value: 1 }, uTime: skyU.uTime, uHot: { value: 0 } },
    vertexShader: "varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTime, uHot; varying vec3 vN, vV, vP;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 3.0);
        vec2 h = vec2(atan(vP.z, vP.x) * 6.0, vP.y * 9.0); vec2 g = abs(fract(h + vec2(0.0, uTime * 0.2)) - 0.5); float hex = smoothstep(0.46, 0.5, max(g.x, g.y)) * 0.12;
        float band = smoothstep(0.03, 0.0, abs(vP.y - sin(uTime * 1.3) * 0.7)) * 0.25;
        gl_FragColor = vec4(uCol * (rim * 1.0 + 0.04 + hex * f + band * f + uHot * 0.12), uA); }` });
  const discMat = (col, form) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(col) }, uA: { value: 1 }, uTime: skyU.uTime, uForm: { value: form } },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uCol; uniform float uA, uTime, uForm; varying vec2 vP;
      float tri(vec2 p){ p.y += 0.05; return max(abs(p.x) * 0.866 + p.y * 0.5, -p.y) - 0.13; }
      float drop(vec2 p){ p.y += 0.04; float c = length(p) - 0.11; float t = max(abs(p.x) * 1.4 + (p.y - 0.06) * 0.9, -p.y) - 0.12; return min(c, t); }
      float flake(vec2 p){ float a = atan(p.y, p.x), r = length(p); float arm = abs(sin(a * 3.0)); return min(r * (0.3 + arm) - 0.06, max(r - 0.2, abs(r * sin(a * 3.0)) - 0.015)); }
      float flame(vec2 p){ p.y += 0.06; float c = length(p * vec2(1.0, 1.1)) - 0.1; float t = max(abs(p.x) * 1.8 + (p.y - 0.05) * 0.8, -p.y) - 0.13; return min(c, t + 0.02 * sin(p.y * 40.0 + uTime * 8.0)); }
      void main(){ vec2 q = vP * 0.55; float d = uForm < 0.5 ? tri(q) : uForm < 1.5 ? drop(q) : uForm < 2.5 ? flake(q) : flame(q);
        float icon = smoothstep(0.012, 0.0, abs(d) - 0.008) * 0.9 + smoothstep(0.0, -0.01, d) * 0.22;
        gl_FragColor = vec4(uCol * 1.4, icon * uA); }` });
  const FCOL = ["#b58cff", "#2fdcff", "#e4f4ff", "#ff7a1a"];
  let gateObjs = [], hzObjs = [], hzGroup = new THREE.Group(); scene.add(hzGroup);
  const wallMat = new THREE.MeshPhysicalMaterial({ color: 0xa8d8f0, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.82, normalMap: rockN, normalScale: new THREE.Vector2(0.6, 0.6), emissive: 0x2a6a90, emissiveIntensity: 0.35, envMapIntensity: 1.2, clearcoat: HQ ? 1 : 0 });
  const shardGeo = new THREE.TetrahedronGeometry(1, 0), shardN = HQ ? 160 : 70;
  const shards = new THREE.InstancedMesh(shardGeo, new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.15, transparent: true, opacity: 0.9, emissive: 0x204060, envMapIntensity: 1.3 }), shardN);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shards.frustumCulled = false; shards.count = 0; scene.add(shards);
  const shardSt = []; for (let i = 0; i < shardN; i++) shardSt.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1, on: false });
  const rockMeshGeo = rockGeo(1, 1, 3, 2), bombMat = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.9, emissive: 0xff4a10, emissiveIntensity: 0.9 });
  const ledgeMat = stoneMat;
  function disposeLevel() { for (const o of [...gateObjs.map((g) => g.grp), ...hzObjs.map((h) => h.obj).filter(Boolean)]) { o.parent && o.parent.remove(o); o.traverse((m) => { if (m.geometry && m.geometry !== ringGeo && m.geometry !== discGeo && m.geometry !== bubbleGeo && m.geometry !== rockMeshGeo) m.geometry.dispose(); }); } gateObjs = []; hzObjs = []; }
  function prebuild(G) {
    disposeLevel(); glow.clear(); mist.clear(); shards.count = 0; for (const t of trails) t.hist.length = 0;
    for (const g of G.gates) {
      const grp = new THREE.Group(), R = G.L.gateR, col = FCOL[g.form];
      const ring = new THREE.Mesh(ringGeo, ringMat(col)), ring2 = new THREE.Mesh(bubbleGeo, bubbleMat()), disc = new THREE.Mesh(discGeo, discMat(col, g.form));
      ring.scale.setScalar(R * 0.78); ring2.scale.setScalar(R * 0.74); disc.scale.setScalar(R * 0.5); ring2.renderOrder = 4; ring.renderOrder = 5;
      grp.add(ring2, ring, disc); course.point(g.s, g.x, P3, g.y); grp.position.set(...P3); grp.rotation.y = -course.heading(g.s); hzGroup.add(grp);
      gateObjs.push({ g, grp, ring, ring2, disc });
    }
    const H = (s) => wallHeight(s);
    for (const h of G.hz) {
      let obj = null;
      if (h.kind === "stack") { obj = new THREE.Mesh(stackGeo(h.r, 70 + h.r * 4, h.s * 0.01), stoneMat); course.point(h.s, h.x, P3, 0); obj.position.set(...P3); obj.castShadow = HQ; }
      else if (h.kind === "rock") { obj = new THREE.Mesh(rockMeshGeo, h.s > 12000 ? bombMat : stoneMat); obj.scale.setScalar(h.r); obj.visible = false; obj.castShadow = HQ; }
      else if (h.kind === "curtain" || h.kind === "lava") {
        const W = halfWidth(h.s), xa = Math.max(h.x0, -W - 40), xb = Math.min(h.x1, W + 40), top = Math.min(H(h.s) * 0.7, 170);
        obj = new THREE.Group(); const sh = sheet(h.s, xa, xb, top, h.kind === "lava" ? lavaFallMat : waterFallMat); sh.renderOrder = 3; obj.add(sh);
        // the overhang it pours from
        const span = Math.abs(xb - xa) / 2 + 26, lg = h.kind === "lava" ? (() => { const t = new THREE.TorusGeometry(span, 11, 10, 40, Math.PI); t.scale(1, (top + 10) / span, 1.4); t.translate(0, -top - 6, 0); return t; })() : new THREE.BoxGeometry(Math.abs(xb - xa) + 30, 16, 26, 8, 2, 2), LP = lg.attributes.position; for (let i = 0; i < LP.count; i++) { tmpV.fromBufferAttribute(LP, i); tmpV.y += (vn2(tmpV.x * 0.08, tmpV.z * 0.1) - 0.5) * 10; tmpV.z += (vn2(tmpV.x * 0.05 + 3, tmpV.y * 0.1) - 0.5) * 8; LP.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); }
        lg.computeVertexNormals(); const LC = []; for (let i = 0; i < LP.count; i++) { const v = 0.2 + vn2(i, 1) * 0.1; const r = h.s > 12000 ? 0.4 : 1; LC.push(v * r, v * r * 0.95, v * r * 0.9); } lg.setAttribute("color", new THREE.Float32BufferAttribute(LC, 3));
        const ledge = new THREE.Mesh(lg, ledgeMat); course.point(h.s, (xa + xb) / 2 + Math.sign(xa + xb) * 10, P3, top + 6); ledge.position.set(...P3); ledge.rotation.y = -course.heading(h.s); ledge.castShadow = HQ; obj.add(ledge);
        h.top = top; h.xa = xa; h.xb = xb;
      } else if (h.kind === "wall") {
        const W = halfWidth(h.s); obj = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 60, Math.min(H(h.s), 160), 7, 10, 10, 1), wallMat);
        const P = obj.geometry.attributes.position; for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); tmpV.z += (vn2(tmpV.x * 0.06, tmpV.y * 0.06) - 0.5) * 6; P.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); } obj.geometry.computeVertexNormals();
        course.point(h.s, 0, P3, Math.min(H(h.s), 160) / 2 - 4); obj.position.set(...P3); obj.rotation.y = -course.heading(h.s);
      } else if (h.kind === "fog") { h.puffT = 0; }
      if (obj) hzGroup.add(obj);
      hzObjs.push({ h, obj });
    }
    craft.update(0, Object.assign({}, G.craft, { shift: 1 }), 0);
  }

  // ---------- effects fired by game events ----------
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), colW = new THREE.Color(), cPos = new THREE.Vector3();
  const FORM_FX = [new THREE.Color(0.7, 0.55, 1.6), new THREE.Color(0.3, 1.1, 1.6), new THREE.Color(1.2, 1.5, 1.8), new THREE.Color(2.2, 0.9, 0.2)];
  let flash = 0, flashCol = new THREE.Color(1, 1, 1), shakeT = 0, pops = [];
  function burst(p, n, col, speed, size, life, opts = {}, pl = glow) { for (let i = 0; i < n; i++) { vA.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8)); pl.add(p, vA, col, opts.a || 1, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), opts); } }
  function shatter(h) {
    const W = halfWidth(h.s), Hh = Math.min(wallHeight(h.s), 160); let k = 0;
    for (const sd of shardSt) { if (k++ > shardN * 0.9) break; course.point(h.s, (Math.random() * 2 - 1) * (W + 20), P3, Math.random() * Hh * 0.6); sd.p.set(...P3); sd.v.set((Math.random() - 0.5) * 40, 10 + Math.random() * 30, (Math.random() - 0.5) * 40);
      tmpV.set(Math.sin(course.heading(h.s)), 0, -Math.cos(course.heading(h.s))); sd.v.addScaledVector(tmpV, 30 + Math.random() * 40); sd.w.set(Math.random() * 8, Math.random() * 8, Math.random() * 8); sd.s = 1 + Math.random() * 4.5; sd.on = true; }
    shards.count = shardN;
  }
  function onEvents(G, evs) {
    const c = G.craft;
    for (const e of evs) {
      if (e.type === "shift") { burst(cPos, Math.round(60 * fxK() + 20), FORM_FX[e.form], 22, 1.6, 0.7, { drag: 2.5 }); flash = Math.max(flash, 0.22); flashCol.copy(FORM_FX[e.form]).multiplyScalar(0.5); }
      else if (e.type === "gate") { const o = gateObjs[e.i]; if (o) { o.grp.getWorldPosition(vB); burst(vB, Math.round(70 * fxK() + 20), FORM_FX[o.g.form], 18, 1.4, 0.8, { drag: 1.5 }); } if (e.match && e.chain >= 5) flash = Math.max(flash, 0.1); }
      else if (e.type === "hit") { shakeT = e.big ? 0.8 : 0.5; flash = Math.max(flash, 0.3); flashCol.setRGB(1, 0.5, 0.4); burst(cPos, 40, new THREE.Color(1.6, 1.2, 0.9), 26, 1.1, 0.6, { g: 12 }); burst(cPos, 18, new THREE.Color(0.35, 0.33, 0.32), 8, 6, 1.4, { a: 0.5, gs: 6 }, mist); }
      else if (e.type === "glance") { shakeT = 0.35; burst(cPos, 50, new THREE.Color(1.8, 1.7, 2.2), 30, 0.9, 0.45, { g: 10 }); }
      else if (e.type === "phase") {
        if (e.kind === "curtain") { burst(cPos, Math.round(90 * fxK() + 20), new THREE.Color(0.9, 0.95, 1.0), 16, 3, 1.1, { a: 0.6, g: 9, gs: 4 }, mist); }
        else if (e.kind === "lava") { burst(cPos, Math.round(90 * fxK() + 20), new THREE.Color(0.95, 0.95, 0.95), 14, 6, 1.8, { a: 0.55, gs: 10 }, mist); burst(cPos, 30, new THREE.Color(2.5, 0.9, 0.2), 20, 1, 0.6); }
        else if (e.kind === "wall") { burst(cPos, 80, new THREE.Color(2.4, 1.0, 0.2), 30, 1.4, 0.7); burst(cPos, 60, new THREE.Color(0.95, 0.97, 1), 12, 7, 1.8, { a: 0.5, gs: 8 }, mist); }
      }
      else if (e.type === "shatter") { const o = hzObjs.find((q) => q.h.kind === "wall" && q.h.s === e.s); if (o && o.obj) { o.obj.visible = false; shatter(o.h); } }
      else if (e.type === "skim") { /* spray handled every frame */ }
    }
  }

  // ---------- the camera ----------
  const cam = { x: 0, y: 14, roll: 0, fov: 54, look: new THREE.Vector3(), init: false, s: 0 };
  let time = 0, wakeT = 0, wakeHead = 0, envT = 0;
  const qY = new THREE.Quaternion(), fwd = new THREE.Vector3();

  function render(G, dt, evs = G.events) {
    time += dt; skyU.uTime.value = time; const c = G.craft, s = c.s;
    // ---- the reach's look ----
    blendLook(s, look); setSkyU(skyU, look);
    waterU.uDeep.value.fromArray(look.deep); waterU.uScatter.value.fromArray(look.scatter); waterU.uWave.value = look.wave; waterU.uIce.value = look.ice; waterU.uReflK.value = 1 - look.w[3] * 0.3; waterU.uGlint.value = look.w[0] * 0.8 + look.w[1] * 0.12 + look.w[2] * 0.5 + look.w[3] * 0.08;
    for (const k of ["uZen", "uHor", "uSunDir", "uSunCol", "uCloudCol"]) waterU[k].value.copy(skyU[k].value); waterU.uCloud.value = skyU.uCloud.value;
    let fogD = look.fog; for (const o of hzObjs) if (o.h.kind === "fog") { const f = sm(o.h.s - 140, o.h.s + 40, s) * (1 - sm(o.h.s1 - 40, o.h.s1 + 160, s)); fogD += f * 0.006; }
    tmpC.setRGB(look.hor[0] * 0.86, look.hor[1] * 0.9, look.hor[2] * 0.95); scene.fog.color.copy(tmpC); scene.fog.density = fogD; waterU.uFogCol.value.copy(tmpC); waterU.uFogD.value = fogD;
    sun.color.setRGB(look.sunCol[0], look.sunCol[1], look.sunCol[2]).multiplyScalar(0.62); sun.intensity = 1.8 * look.sunK * Math.max(0.45, Math.min(1, look.sun[1] * 1.8));
    hemi.color.setRGB(0, 0, 0); hemi.groundColor.setRGB(0, 0, 0); for (let i = 0; i < 4; i++) { hemi.color.add(tmpC.setHex(LOOKS[i].hemiSky).multiplyScalar(look.w[i])); hemi.groundColor.add(tmpC.setHex(LOOKS[i].hemiGnd).multiplyScalar(look.w[i])); } hemi.intensity = look.hemiK; { const cw = caveW(s); sun.intensity *= 1 - cw * 0.8; hemi.intensity *= 1 - cw * 0.3; if (cw > 0) hemi.color.lerp(tmpC.setRGB(0.3, 0.7, 0.9), cw); }
    if (look.main !== envI && envs[look.main]) { envI = look.main; scene.environment = envs[envI]; }
    // ---- the craft in the world ----
    const hd = course.heading(s); course.point(s, c.x, P3, c.y); cPos.set(...P3);
    craft.group.position.copy(cPos);
    const yawOff = Math.atan2(c.vx, Math.max(40, c.v)) * 0.8, pitch = Math.atan2(c.vy, Math.max(40, c.v)) * 1.2 + Math.sin(time * 1.7) * 0.01 + 0.05;
    craft.group.rotation.set(pitch, -(hd + yawOff), c.bank + Math.sin(time * 2.3) * 0.015, "YXZ");
    craft.update(dt, c, time);
    // the light it gives off: Ember glows
    craftL.position.copy(cPos).y += 1.5; craftL.intensity = c.form === 3 ? 60 : c.boosting ? 30 : 0; craftL.color.copy(c.form === 3 ? new THREE.Color(1, 0.45, 0.1) : FORM_FX[c.form]);
    // ---- the sun follows (shadow box round the craft) ----
    sun.position.copy(cPos).addScaledVector(skyU.uSunDir.value, 400); sun.target.position.copy(cPos);
    // ---- the sea under the camera; wake; shadow ----
    sky.position.copy(camera.position); const gx = Math.round(camera.position.x / 40) * 40, gz = Math.round(camera.position.z / 40) * 40; water.position.set(gx, 0, gz);
    wakeT -= dt; for (const w of wakeArr) w.w += dt;
    if (wakeT <= 0) { wakeT = 0.03; const k = c.y < 22 ? Math.min(2.2, (1 - c.y / 22) * (0.7 + c.v / 250) * 1.9) : 0; const w = wakeArr[wakeHead]; wakeHead = (wakeHead + 1) % WAKE; w.set(cPos.x, cPos.z, k, 0); }
    waterU.uShadow.value.set(cPos.x + skyU.uSunDir.value.x * -c.y * 0.6, cPos.z + skyU.uSunDir.value.z * -c.y * 0.6, Math.max(0, 1 - c.y / 30), 4 + c.y * 0.2);
    // lava light: the two lava falls (or the volcano) nearest the craft
    let lv = 0; const lavaNear = []; for (const o of hzObjs) if (o.h.kind === "lava") { const ds = o.h.s - s; if (ds > -60 && ds < 500) lavaNear.push(o.h); }
    for (let i = 0; i < 2; i++) { const L = lavaL[i], h = lavaNear[i]; if (!h) { L.intensity = 0; continue; } course.point(h.s, (h.xa + h.xb) / 2, P3, 30); L.position.set(...P3); L.intensity = 3500 * sm(500, 200, h.s - s); lv = Math.max(lv, sm(500, 100, h.s - s) * 0.6); }
    lv = Math.max(lv, look.w[3] * 0.25); waterU.uLava.value = lv;
    // ---- gates ----
    for (const o of gateObjs) {
      const g = o.g, next = G.gates[G.next] === g, dist = g.s - s;
      o.grp.visible = dist > -60 && dist < 2600;
      if (!o.grp.visible) continue;
      let a = next ? 1 : 0.5, sc = 1, hot = next ? 0.4 + 0.3 * Math.sin(time * 6) : 0;
      if (g.state === 1) { a = Math.max(0, 1 - g.t * 2.5); sc = 1 + g.t * 1.6; hot = 1; }
      else if (g.state === 2) { a = Math.max(0, 0.6 - g.t); o.ring.material.uniforms.uCol.value.setRGB(1, 0.15, 0.15); o.ring2.material.uniforms.uCol.value.setRGB(1, 0.2, 0.15); }
      o.ring.material.uniforms.uA.value = a; o.ring.material.uniforms.uHot.value = hot; o.ring2.material.uniforms.uA.value = a; o.ring2.material.uniforms.uHot.value = hot * 0.5; o.disc.material.uniforms.uA.value = a * (next ? 1 : 0.6);
      o.ring.rotation.z = time * 0.25; o.grp.scale.setScalar(sc);
    }
    // ---- hazards ----
    for (const o of hzObjs) {
      const h = o.h, ds = h.s - s;
      if (h.kind === "rock" && o.obj) { const on = h.p >= 0 && h.p < 1.6; o.obj.visible = on; if (on) { rockPos(G, h, Q3); course.point(Q3[0], Q3[1], P3, Q3[2]); o.obj.position.set(...P3); o.obj.rotation.x += dt * 2; o.obj.rotation.z += dt * 1.3;
          if (Math.random() < dt * 30 * fxK() + 0.1) { vA.set(0, 2, 0); if (h.s > 12000) { glow.add(o.obj.position, vA, new THREE.Color(2.2, 0.8, 0.2), 1, h.r * 0.9, 0.5); mist.add(o.obj.position, vA, new THREE.Color(0.12, 0.1, 0.1), 0.5, h.r * 1.6, 1.6, { gs: 4 }); } else mist.add(o.obj.position, vA, new THREE.Color(0.55, 0.5, 0.45), 0.35, h.r * 1.4, 1.2, { gs: 3 }); }
          if (P3[1] < 1 && !h.splashed) { h.splashed = true; burst(o.obj.position, 50, new THREE.Color(0.92, 0.96, 1), 18, 4, 1.6, { a: 0.6, g: 14, gs: 3 }, mist); } } }
      else if (h.kind === "stack" && o.obj) { o.obj.visible = ds > -80 && ds < 3000; if (o.obj.visible && Math.abs(ds) < 600 && Math.random() < dt * 6 * fxK()) { course.point(h.s, h.x + (Math.random() - 0.5) * h.r * 2.4, P3, 0.5); vA.set(0, 3 + Math.random() * 3, 0); mist.add(tmpV.set(...P3), vA, colW.setRGB(0.95, 0.97, 1), 0.45, 4, 1.4, { gs: 3, g: 2 }); } }
      else if ((h.kind === "curtain" || h.kind === "lava") && o.obj) { o.obj.visible = ds > -100 && ds < 3000;
        if (o.obj.visible && ds < 700 && Math.random() < dt * 24 * fxK() + 0.05) { course.point(h.s, lerp(h.xa, h.xb, Math.random()), P3, 1); vA.set((Math.random() - 0.5) * 6, 4 + Math.random() * 5, (Math.random() - 0.5) * 6);
          if (h.kind === "lava") { mist.add(tmpV.set(...P3), vA, colW.setRGB(0.6, 0.55, 0.55), 0.4, 10, 2.5, { gs: 6 }); glow.add(tmpV, vA.multiplyScalar(2), colW.setRGB(2.0, 0.7, 0.15), 1, 0.5, 1.2, { g: 9 }); }
          else mist.add(tmpV.set(...P3), vA, colW.setRGB(0.95, 0.97, 1), 0.5, 9, 2.2, { gs: 7 }); } }
      else if (h.kind === "wall" && o.obj) { if (!h.broke) o.obj.visible = ds > -10 && ds < 3000; }
      else if (h.kind === "fog") { if (ds < 900 && s < h.s1 + 50 && Math.random() < dt * 30 * fxK() + 0.1) { const ss = Math.max(s + 40, h.s) + Math.random() * 260; if (ss < h.s1) { const W = halfWidth(ss); course.point(ss, (Math.random() * 2 - 1) * W, P3, Math.random() * 40); vA.set((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3); mist.add(tmpV.set(...P3), vA, colW.setRGB(0.88, 0.93, 1), 0.28, 24 + Math.random() * 20, 4, { gs: 4 }); } }
        if (s > h.s && s < h.s1 && Math.random() < dt * 60 * fxK()) { course.point(s + 20 + Math.random() * 60, (Math.random() * 2 - 1) * 30 + c.x, P3, c.y + (Math.random() - 0.5) * 20); vA.set(0, -2, 0); glow.add(tmpV.set(...P3), vA, colW.setRGB(0.6, 0.65, 0.7), 0.8, 0.25, 1.2); } }
    }
    // ice shards
    if (shards.count) { let any = false; for (let i = 0; i < shardN; i++) { const sd = shardSt[i]; if (!sd.on) { tmpV.set(0, -999, 0); qY.identity(); shards.setMatrixAt(i, new THREE.Matrix4().compose(tmpV, qY, tmpV2.set(0.01, 0.01, 0.01))); continue; }
        any = true; sd.v.y -= 22 * dt; sd.p.addScaledVector(sd.v, dt); sd.r.x += sd.w.x * dt; sd.r.y += sd.w.y * dt; if (sd.p.y < -3) sd.on = false;
        qY.setFromEuler(sd.r); shards.setMatrixAt(i, new THREE.Matrix4().compose(sd.p, qY, tmpV2.set(sd.s, sd.s * 1.6, sd.s))); }
      shards.instanceMatrix.needsUpdate = true; if (!any) shards.count = 0; }
    // ---- the craft's own effects ----
    if (G.state !== "count" || true) {
      // spray under the craft when it skims the sea
      if (c.y < 16 && look.ice < 0.7) { const n = Math.round((1 - c.y / 16) * (c.v / 160) * 9 * (fxK() + 0.3)); for (let i = 0; i < n; i++) { course.point(s - 4 - Math.random() * 6, c.x + (Math.random() - 0.5) * 9, P3, 0.5); vA.set((Math.random() - 0.5) * 8, 3 + Math.random() * 7, 0); fwd.set(Math.sin(hd), 0, -Math.cos(hd)); vA.addScaledVector(fwd, c.v * 0.3); mist.add(tmpV.set(...P3), vA, colW.setRGB(0.93, 0.97, 1), 0.42, 2.5, 0.9, { gs: 7, g: 6, drag: 1.2 }); } }
      // the form's own trail: Chrome ions, Tide droplets, Frost snow, Ember flames
      const fx = fxK(); fwd.set(Math.sin(hd), 0, -Math.cos(hd));
      for (const sx of [-1, 1]) {
        tmpV.set(sx * 1.32, 0.12, 3.8).applyEuler(craft.group.rotation).add(cPos);
        if (c.form === 3) { for (let i = 0; i < Math.round(2 + 3 * fx); i++) { vA.set((Math.random() - 0.5) * 5, (Math.random() - 0.2) * 5, (Math.random() - 0.5) * 5).addScaledVector(fwd, c.v * 0.75); glow.add(tmpV, vA, colW.setRGB(1.6, 0.45 + Math.random() * 0.3, 0.08), 0.7, 0.35 + Math.random() * 0.5, 0.22 + Math.random() * 0.2, { gs: 1.4 }); }
          tmpV2.set(sx * 6.0, 2.4, 2.4).applyEuler(craft.group.rotation).add(cPos); for (let i = 0; i < Math.round(2 + 3 * fx); i++) { vA.set((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4); glow.add(tmpV2, vA, colW.setRGB(1.7, 0.55, 0.08), 0.8, 0.35 + Math.random() * 0.5, 0.35, { gs: 1.4 }); }
          if (Math.random() < 0.5) mist.add(tmpV, vA.set(0, 2, 0), colW.setRGB(0.12, 0.09, 0.08), 0.35, 2, 1.3, { gs: 4 }); 
          for (let i = 0; i < Math.round(4 + 8 * fx); i++) { const u = 0.2 + Math.random() * 0.8; tmpV2.set(sx * u * 6.6, 0.6 + u * u * 1.8, 1.8 + u * 1.2).applyEuler(craft.group.rotation).add(cPos); vA.set((Math.random() - 0.5) * 3, 5 + Math.random() * 7, (Math.random() - 0.5) * 3).addScaledVector(fwd, c.v * 0.82); glow.add(tmpV2, vA, colW.setRGB(1.6, 0.32 + Math.random() * 0.4, 0.04), 0.6, 0.5 + Math.random() * 0.9, 0.22 + Math.random() * 0.18, { gs: 2.0 }); } }
        else if (c.form === 1 && Math.random() < 0.6 + fx) { vA.set((Math.random() - 0.5) * 4, -2 - Math.random() * 3, (Math.random() - 0.5) * 4); mist.add(tmpV, vA, colW.setRGB(0.7, 0.92, 1), 0.6, 0.6, 0.8, { g: 9 }); }
        else if (c.form === 2 && Math.random() < 0.7 + fx) { vA.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6); glow.add(tmpV, vA, colW.setRGB(1.3, 1.5, 1.8), 1, 0.35 + Math.random() * 0.4, 1.1, { drag: 1 }); }
      }
      // ribbon trails behind the nozzles
      const TC = [[0.55, 0.35, 1.6], [0.25, 0.9, 1.4], [0.9, 1.1, 1.4], [2.2, 0.7, 0.1]][c.form];
      for (let k = 0; k < 2; k++) { const T = trails[k], sx = k ? 1 : -1; tmpV.set(sx * 1.32, 0.12, 3.9).applyEuler(craft.group.rotation).add(cPos);
        T.hist.unshift(tmpV.clone()); if (T.hist.length > TRN) T.hist.pop();
        const R = T.r, n = T.hist.length; const toCam = tmpV2;
        for (let i = 0; i < TRN; i++) { const p = T.hist[Math.min(i, n - 1)], q = T.hist[Math.min(i + 1, n - 1)] || p; vA.subVectors(q, p); toCam.subVectors(camera.position, p); vB.crossVectors(vA, toCam).normalize(); const w = (0.16 + i * 0.03) * (c.boosting ? 1.6 : 1), a = Math.pow(1 - i / TRN, 1.8) * (c.boosting ? 0.3 : 0.12);
          for (let e = 0; e < 2; e++) { const o = (i * 2 + e); R.P[o * 3] = p.x + vB.x * w * (e ? 1 : -1); R.P[o * 3 + 1] = p.y + vB.y * w * (e ? 1 : -1); R.P[o * 3 + 2] = p.z + vB.z * w * (e ? 1 : -1); R.A[o * 4] = TC[0] * a; R.A[o * 4 + 1] = TC[1] * a; R.A[o * 4 + 2] = TC[2] * a; R.A[o * 4 + 3] = a; } }
        R.g.attributes.position.needsUpdate = R.g.attributes.aCol.needsUpdate = true; }
    }
    onEvents(G, evs);
    glow.update(dt); mist.update(dt);
    // ---- camera: behind and above, following the line round the bends ----
    const shake = (c.shake + (shakeT = Math.max(0, shakeT - dt))) * (window.ARCADE_CALM ? 0.15 : 1);
    if (!cam.init || Math.abs(cam.s - s) > 200) { cam.x = c.x; cam.y = c.y + 4; cam.roll = 0; cam.init = true; }
    cam.s = s; cam.x += (c.x - cam.x) * Math.min(1, dt * 4.5); cam.y += (c.y + 4.2 - cam.y) * Math.min(1, dt * 4);
    const back = 11.5 + (c.boosting ? 1.5 : 0) + c.v * 0.006;
    course.point(s - back, cam.x, P3, Math.max(2.2, cam.y)); camera.position.set(P3[0] + (Math.random() - 0.5) * shake * 0.8, P3[1] + (Math.random() - 0.5) * shake * 0.8, P3[2]);
    course.point(s + 45, c.x * 0.7 + cam.x * 0.3, Q3, c.y - 0.6); cam.look.set(...Q3);
    camera.up.set(0, 1, 0); camera.lookAt(cam.look);
    cam.roll += (c.bank * 0.32 - cam.roll) * Math.min(1, dt * 3); camera.rotateZ(cam.roll);
    const fovT = 70 + (c.v - 140) * 0.05 + (c.boosting ? 6 : 0); cam.fov += (fovT - cam.fov) * Math.min(1, dt * 2.5); camera.fov = cam.fov; camera.updateProjectionMatrix();
    // speed streaks round the camera at high speed
    {
      const want = c.boosting ? 1 : 0.3 + sm(120, 200, c.v) * 0.45, St = streakMesh; fwd.set(Math.sin(hd), 0, -Math.cos(hd));
      for (let i = 0; i < STRK; i++) { const q = St.st[i]; if (!q.on && Math.random() < want * dt * 25) { q.on = true; q.life = 0; course.point(s + 40 + Math.random() * 70, c.x + (Math.random() * 2 - 1) * 26, P3, c.y + (Math.random() * 2 - 1) * 14); q.p.set(...P3); }
        let a = 0; if (q.on) { q.life += dt; q.p.addScaledVector(fwd, -c.v * 0.25 * dt); if (q.life > 0.55) q.on = false; a = q.on ? Math.sin(q.life / 0.55 * Math.PI) * 0.5 : 0; }
        vA.copy(q.p).addScaledVector(fwd, -(10 + c.v * 0.05)); tmpV2.subVectors(camera.position, q.p); vB.crossVectors(fwd, tmpV2).normalize().multiplyScalar(0.075);
        const pts = [q.p.clone().add(vB), q.p.clone().sub(vB), vA.clone().add(vB), vA.clone().sub(vB)], TCc = c.form === 3 ? [1.6, 0.6, 0.2] : [0.85, 0.95, 1.1];
        for (let e = 0; e < 4; e++) { const o = i * 4 + e; St.P[o * 3] = pts[e].x; St.P[o * 3 + 1] = pts[e].y; St.P[o * 3 + 2] = pts[e].z; const aa = a * (e < 2 ? 1 : 0); St.A[o * 4] = TCc[0] * aa; St.A[o * 4 + 1] = TCc[1] * aa; St.A[o * 4 + 2] = TCc[2] * aa; St.A[o * 4 + 3] = aa; } }
      St.g.attributes.position.needsUpdate = St.g.attributes.aCol.needsUpdate = true;
    }
    // ---- post: exposure, bloom, flash, speed blur ----
    flash = Math.max(0, flash - dt * 2.2);
    const P = V.params; P.exposure.value = 0.95; P.bloomK.value = 0.28 + look.w[3] * 0.1; P.vig.value = 0.4 + c.icing * 0.5;
    P.flash.value = flash * (window.ARCADE_CALM ? 0.15 : 1); P.flashCol.value.copy(flashCol); P.speed.value = c.boosting ? 0.8 : sm(140, 220, c.v) * 0.45;
    P.lift.value.setRGB(0.004, 0.005, 0.008); P.sat.value = 1.05 - c.icing * 0.3;
    V.adapt(dt * 1000); V.render(scene, camera, dt);
  }
  function resize(w, h) { V.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); glow.mat.uniforms.scale.value = mist.mat.uniforms.scale.value = h * V.dpr * 0.6; }
  if (onReady) onReady();
  return { prebuild, render, resize, V, scene, camera, warm() { V.warm(scene, camera); } };
}
