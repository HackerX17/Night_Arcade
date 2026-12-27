// Mesa Rally in 3D: a desert race at the golden hour, through a red-rock canyon, across a flooded salt lake and over a
// cracked mud pan to the Sun Arch. One renderer serves two looks: "hq" (soft sun shadows, a real mirror on the lake,
// physical paint, the most dust) and "3d" (the same world, lighter on the GPU). It reads the race from sim.js and draws it.
//
// The realism, step by step: procedural noise turns flat orange into sand (grains, tone, wind ripples, tyre ruts);
// normal maps cut the cracks in the mud and the grain in the rock; roughness maps leave rust dull and chrome bright;
// soft directional shadows from a low sun; light through the flags; caustics dancing over the lake bed and the sunken
// rocks; a planar mirror on the lake; dust in the air and plumes behind every car; a low sun with bloom; exhaust flames.
import * as THREE from "three";
import * as K from "../../hq/kit/hq.js";
import { Reflector } from "../../hq/kit/addons/objects/Reflector.js";
import * as T from "./tex.js";
import * as C from "./cars.js";
import { HALF, SOFT, FINISH, LAKE, VMAX, stageAt, inLake, rng, rampHeight } from "./sim.js";

const CH = 120;                 // terrain is built in 120 m chunks along the course
const AHEAD = 900, BEHIND = 160;
const SUN = new THREE.Vector3(0.62, 0.24, -0.75).normalize();   // a low sun ahead and a little right: long shadows, flags lit from behind
const SUNCOL = new THREE.Color(1.0, 0.76, 0.52);
const P3 = [0, 0, 0], tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1), tmpE = new THREE.Euler();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- smooth 2D value noise for the terrain heights (course coordinates, so it never slides) ----------
function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { s += vnoise(x * f, y * f) * a; f *= 2.03; a *= 0.5; } return s / (1 - Math.pow(0.5, o)); };

// ---------- shared GLSL ----------
const GLSL_COMMON = `
uniform sampler2D tRock, tRockN, tStrata; uniform float uTime, uWaterY, uCaus; uniform vec3 uSunCol; uniform vec2 uLake; uniform vec4 uLakeBox;
varying vec3 vWP; varying vec3 vWN;
vec3 dec(vec3 c){ return c * c * (c * 0.305 + 0.682) + c * 0.0125; }   // sRGB to linear, cheaply
// water caustics: the bright web that sunlight makes through a rippled surface
float caus(vec2 p, float t){ vec2 i = p; float c = 1.0; for (int n = 0; n < 4; n++){ float tt = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
  c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); } c /= 4.0; c = 1.17 - pow(c, 1.4); return pow(abs(c), 8.0); }
vec3 triBlend(vec3 n){ vec3 b = pow(abs(n), vec3(4.0)); return b / (b.x + b.y + b.z); }
// rock: layered sandstone read by height, broken by a triplanar grain
vec3 rockColor(vec3 p, vec3 n, out float detail){
  vec3 bw = triBlend(n); detail = texture2D(tRock, p.zy / 6.0).r * bw.x + texture2D(tRock, p.xz / 6.0).r * bw.y + texture2D(tRock, p.xy / 6.0).r * bw.z;
  float big = texture2D(tRock, p.xz / 140.0 + p.y / 400.0).r;
  vec3 st = dec(texture2D(tStrata, vec2(0.5, fract(p.y / 90.0 + (detail - 0.5) * 0.025 + (big - 0.5) * 0.08))).rgb);
  return st * (0.42 + detail * 0.78) * mix(0.72, 1.08, big);
}
vec3 rockNormal(vec3 p, vec3 n, float k){   // whiteout-blended triplanar normal
  vec3 bw = triBlend(n);
  vec3 tx = texture2D(tRockN, p.zy / 5.0).xyz * 2.0 - 1.0, ty = texture2D(tRockN, p.xz / 5.0).xyz * 2.0 - 1.0, tz = texture2D(tRockN, p.xy / 5.0).xyz * 2.0 - 1.0;
  tx.xy *= k; ty.xy *= k; tz.xy *= k;
  vec3 a = vec3(tx.xy + n.zy, abs(tx.z) * n.x), b = vec3(ty.xy + n.xz, abs(ty.z) * n.y), c = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  return normalize(a.zyx * bw.x + b.xzy * bw.y + c.xyz * bw.z);
}
float underwater(vec3 p){ float inBox = step(uLakeBox.x, p.x) * step(p.x, uLakeBox.y) * step(uLakeBox.z, p.z) * step(p.z, uLakeBox.w); return uCaus * inBox * smoothstep(uWaterY + 0.02, uWaterY - 0.06, p.y); }
`;
function patchWorld(sh, extraUniforms) {
  Object.assign(sh.uniforms, extraUniforms);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
    .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
}

export function createWorld({ edition = "hq", parent = document.body, before = null, course, H: H0 = null, onReady = null } = {}) {
  const HQ = edition === "hq";
  const V = K.view({ parent, before, tier: HQ ? K.startTier() : "low", lockTier: !HQ });
  const renderer = V.renderer, Tr = () => V.tier;
  const modelReady = C.loadRustjackModel(new URL("../models/rustjack.glb", import.meta.url));   // the detailed car arrives a moment after the built-in one
  // the sun drifts with the stages: high over the canyon's shoulder, then low and dead ahead over the lake and the pan (into the glare)
  const SUN0 = SUN.clone(), avgFwd = (s0, s1) => { let x = 0, z = 0; for (let s = s0; s <= s1; s += 40) { const h = course.heading(s); x += Math.sin(h); z -= Math.cos(h); } const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const sunAhead = ([fx, fz], el, turn) => { const c = Math.cos(turn), sn = Math.sin(turn), x = fx * c - fz * sn, z = fx * sn + fz * c; return new THREE.Vector3(x * Math.cos(el), Math.sin(el), z * Math.cos(el)).normalize(); };
  const SUN_L = sunAhead(avgFwd(LAKE.from, LAKE.to), 0.24, 0.36), SUN_P = sunAhead(avgFwd(5300, 6300), 0.15, -0.1);
  const sunAt = (s) => SUN.copy(SUN0).lerp(SUN_L, sst(2550, 2900, s)).lerp(SUN_P, sst(4780, 5120, s)).normalize();
  const detail = () => (HQ ? V.tier.detail : 0), fxK = () => (HQ ? V.tier.fx : 0.4);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = HQ ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const FOG = new THREE.Color(0.86, 0.5, 0.27);
  scene.fog = new THREE.FogExp2(FOG, HQ ? 0.0009 : 0.0012);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 3200);

  // ---------- sky: a hazy golden-hour sky, the sun low and blazing, dust thick along the horizon ----------
  const skyMat = (envOnly) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, dust: { value: 0.35 } },
    vertexShader: envOnly ? "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
      : "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `uniform vec3 sun; uniform float dust; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float y = d.y, s = max(dot(d, sun), 0.0);
        vec3 zen = vec3(0.46, 0.27, 0.13), mid = vec3(0.7, 0.38, 0.17), hor = vec3(0.95, 0.5, 0.2);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.16, y)); c = mix(c, zen, smoothstep(0.12, 0.7, y));
        c += vec3(1.0, 0.46, 0.13) * pow(s, 6.0) * 0.55 * (1.0 - smoothstep(-0.1, 0.6, y));       // the glow round the sun
        c += vec3(2.2, 1.1, 0.35) * pow(s, 48.0) * 0.35 + vec3(3.0, 1.9, 0.8) * pow(s, 900.0);
        c += vec3(14.0, 10.0, 5.5) * smoothstep(0.99935, 0.99965, s);                          // the disc itself (bloom does the rest)
        c = mix(c, vec3(0.9, 0.54, 0.3), dust * (1.0 - smoothstep(-0.02, 0.22, y)) * 0.5);
        if (y < 0.0) c = mix(c, vec3(0.62, 0.38, 0.24), smoothstep(0.0, -0.15, y));
        gl_FragColor = vec4(c, 1.0); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 20), skyMat(false));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // the reflection map: the same sky and a warm ground, blurred for every roughness
  let env = null;
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat(true)));
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.3, 0.17) })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; es.add(gnd);
    const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(es, 0.02).texture; pm.dispose(); }
  scene.environment = env;

  // ---------- light: a low warm sun with soft shadows, a blue sky dome and warm bounce from the sand ----------
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.6, 0.7, 0.88), new THREE.Color(1.0, 0.58, 0.34), 1.1); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(SUNCOL, 4.0);
  sunL.castShadow = true; { const sm = HQ ? (Tr().name === "high" ? 2048 : 1536) : 1024; sunL.shadow.mapSize.set(sm, sm); const sc = sunL.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 320;
    sunL.shadow.bias = -0.0005; sunL.shadow.normalBias = 0.04; sunL.shadow.radius = HQ ? 4 : 1; }
  scene.add(sunL, sunL.target);
  const fill = new THREE.DirectionalLight(new THREE.Color(1.0, 0.78, 0.58), 1.5); scene.add(fill, fill.target);

  // ---------- materials ----------
  const sandT = T.sand(HQ ? 1024 : 512), sandN = T.sandNormal(HQ ? 512 : 256), crk = T.cracks(HQ ? 1024 : 512), rk = T.rockDetail(256), strata = T.strata();
  const shared = { tRock: { value: rk.map }, tRockN: { value: rk.normal }, tStrata: { value: strata }, uTime: { value: 0 }, uWaterY: { value: LAKE.y }, uCaus: { value: 1 }, uSunCol: { value: SUNCOL }, uLake: { value: new THREE.Vector2(LAKE.from, LAKE.to) }, uLakeBox: { value: new THREE.Vector4(-1e9, -1e9, -1e9, -1e9) } };
  // the ground: one material for sand, ruts, wet lake bed, cracked mud and cliff faces, blended by slope and place
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.5 });
  groundMat.onBeforeCompile = (sh) => {
    patchWorld(sh, { ...shared, tSand: { value: sandT }, tSandN: { value: sandN }, tCrack: { value: crk.map }, tCrackN: { value: crk.normal } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aCourse; varying vec2 vCourse;").replace("#include <project_vertex>", "#include <project_vertex>\nvCourse = aCourse;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GLSL_COMMON + "\nuniform sampler2D tSand, tSandN, tCrack, tCrackN; varying vec2 vCourse; float gW, gRock, gCrack, gTrack, gWet, gDetail; vec3 gN;")
      .replace("#include <map_fragment>", `
        vec3 Nw = normalize(vWN); float slope = 1.0 - Nw.y; vec2 xz = vWP.xz; float cs = vCourse.x, cx = vCourse.y, ax = abs(cx);
        float macro = texture2D(tRock, xz / 220.0).r, macro2 = texture2D(tRock, xz / 37.0 + 0.3).r;
        // tyre ruts along the racing line: darker, smoother, packed
        float trk = 0.0; for (int k = 0; k < 12; k++){ float fk = float(k); float lx = -9.6 + fk * 1.75 + sin(cs * 0.009 + fk * 1.9) * 0.9 + sin(cs * 0.031 + fk) * 0.25; float dk = (cx - lx) / (0.26 + 0.08 * sin(fk * 2.3)); dk *= dk; trk += exp(-dk * dk) * (0.7 + 0.3 * sin(cs * 0.023 + fk * 3.0)); }
        gTrack = clamp(trk, 0.0, 1.0) * (1.0 - smoothstep(${HALF.toFixed(1)}, ${(HALF + 3).toFixed(1)}, ax)) * (1.0 - smoothstep(0.1, 0.3, slope));
        gCrack = smoothstep(${(4880).toFixed(1)}, ${(5080).toFixed(1)}, cs) * (1.0 - smoothstep(0.18, 0.4, slope)) * (1.0 - smoothstep(60.0, 95.0, ax)) * (1.0 - gTrack * 0.45);
        gRock = smoothstep(0.3, 0.52, slope + (macro2 - 0.5) * 0.22);
        float lakeK = step(uLake.x - 40.0, cs) * step(cs, uLake.y + 40.0);
        gWet = lakeK * smoothstep(uWaterY + 0.35, uWaterY - 0.05, vWP.y);
        vec3 sandC = dec(texture2D(tSand, xz / ${T.SAND_TILE.toFixed(1)}).rgb) * mix(0.82, 1.14, macro) * mix(0.94, 1.05, macro2);
        sandC *= 1.0 - gTrack * 0.78;
        float cr = texture2D(tCrack, xz / ${T.CRACK_TILE.toFixed(1)}).r;
        vec3 mud = vec3(0.78, 0.33, 0.15) * mix(0.88, 1.08, macro) * (0.18 + 0.82 * cr) * (1.0 - gTrack * 0.25);
        vec3 rockC = rockColor(vWP, Nw, gDetail);
        vec3 col = mix(sandC, mud, gCrack);
        col = mix(col, col * vec3(0.5, 0.5, 0.52), gWet);
        col = mix(col, rockC, gRock);
        diffuseColor.rgb = col;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.96, 0.88, gCrack), 0.82, gRock) - gTrack * 0.1; roughnessFactor = mix(roughnessFactor, 0.97, gWet);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 nS = texture2D(tSandN, xz / ${T.RIPPLE_TILE.toFixed(1)}).xyz * 2.0 - 1.0; nS.xy *= 0.32 * (1.0 - gTrack * 0.65) * (1.0 - gWet * 0.6);
          vec3 nC = texture2D(tCrackN, xz / ${T.CRACK_TILE.toFixed(1)}).xyz * 2.0 - 1.0;
          vec2 g2 = mix(nS.xy, nC.xy * 0.3, gCrack);
          vec3 ng = normalize(Nw + vec3(g2.x, 0.0, -g2.y));
          vec3 nr = rockNormal(vWP, Nw, 0.9);
          vec3 nW = normalize(mix(ng, nr, gRock));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { float uw = gWet * smoothstep(uWaterY + 0.02, uWaterY - 0.08, vWP.y) * uCaus;
          if (uw > 0.001) totalEmissiveRadiance += uSunCol * caus(xz * 0.55, uTime * 0.9) * uw * 0.7 * diffuseColor.rgb * (1.0 - smoothstep(25.0, 60.0, length(vWP - cameraPosition))); }`);
  };
  groundMat.customProgramCacheKey = () => "mr-ground";
  // rock: boulders, spires, the mesas and the arch
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, envMapIntensity: 0.5 });
  rockMat.onBeforeCompile = (sh) => {
    patchWorld(sh, shared);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GLSL_COMMON + "\nfloat rD;")
      .replace("#include <map_fragment>", `vec3 Nw = normalize(vWN); diffuseColor.rgb = rockColor(vWP, Nw, rD) * (0.55 + 0.45 * smoothstep(-0.6, 0.9, Nw.y + 0.25)) * mix(1.0, 0.55, underwater(vWP));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.82, 0.3, underwater(vWP));")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(rockNormal(vWP, normalize(vWN), 1.1), 0.0)).xyz);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { float uw = underwater(vWP) * smoothstep(0.0, 0.7, normalize(vWN).y + 0.4); if (uw > 0.001) totalEmissiveRadiance += uSunCol * caus(vWP.xz * 0.55, uTime * 0.9) * uw * 3.5 * diffuseColor.rgb; }`);
  };
  rockMat.customProgramCacheKey = () => "mr-rock"; rockMat.side = THREE.DoubleSide;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.9 });
  const pennantMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x401000 });
  const darkMat = new THREE.MeshBasicMaterial({ map: T.dot(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const glowMat = (c, k, tex = T.dot()) => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(c).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  // rock shapes: a few lumpy displaced spheres, reused
  const rockGeos = [0, 1, 2, 3, 4, 5].map((k) => { const g = new THREE.IcosahedronGeometry(1, 4), P = g.attributes.position, R = rng(40 + k); const ofs = [R() * 9, R() * 9, R() * 9], cx = 0.74 + R() * 0.2, cz = 0.74 + R() * 0.2, ct = 0.45 + R() * 0.3, tilt = (R() - 0.5) * 0.4;
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const n = fbm(tmpV.x * 1.6 + ofs[0], tmpV.y * 1.6 + tmpV.z * 1.1 + ofs[1], 4); tmpV.multiplyScalar(0.8 + n * 0.45);
      // cut it with planes: flat faces like a block of split sandstone, a flat base where it sits
      tmpV.x = Math.sign(tmpV.x) * Math.min(Math.abs(tmpV.x), cx + n * 0.12); tmpV.z = Math.sign(tmpV.z) * Math.min(Math.abs(tmpV.z), cz + n * 0.12);
      tmpV.y = Math.min(tmpV.y + tmpV.x * tilt, ct + n * 0.1); tmpV.y = Math.max(tmpV.y, -0.35); tmpV.y += Math.floor((tmpV.y + 1) * 3.2) / 3.2 * 0.04;
      P.setXYZ(i, tmpV.x * 1.15, tmpV.y * 0.9, tmpV.z); }
    g.computeVertexNormals(); return g; });
  const spireGeo = (() => { const g = new THREE.CylinderGeometry(0.75, 1, 1, 18, 14, false), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const a = Math.atan2(tmpV.z, tmpV.x), y = tmpV.y + 0.5, step = Math.floor(y * 6) / 6, n = fbm(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7 + y * 3, 4);
      const k = (0.62 + n * 0.55) * (1 - Math.abs(Math.sin(y * 18.8)) * 0.06) * (1 + (step - y) * 0.6); if (Math.abs(tmpV.y) < 0.49) { tmpV.x *= k; tmpV.z *= k; } P.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); }
    g.computeVertexNormals(); return g; })();

  // ---------- terrain heights ----------
  // floorY: the course surface, a little under the water across the lake. hAt: height of the land at course (s, x).
  const lakeK = (s) => sst(LAKE.from - 30, LAKE.from + 10, s) * (1 - sst(LAKE.to - 10, LAKE.to + 30, s));
  const floorY = (s) => course.y(s) - 0.24 * lakeK(s);
  let HZ = H0;    // the hazards of the current race (ramps reshape the floor)
  // how far out the cliffs stand: close in the canyon, a wide ring round the lake, broken and far over the pan
  const canyonW = (s) => 1 - sst(LAKE.from - 520, LAKE.from - 120, s), panW = (s) => sst(LAKE.to + 80, LAKE.to + 480, s);
  function wallDist(s, side) {
    const n = fbm(s * 0.0042 + side * 31, 1.7, 3), c = canyonW(s), p = panW(s), l = Math.max(0, 1 - c - p);
    return c * (44 + n * 32) + l * (92 + n * 40) + p * (85 + n * 70);
  }
  function wallTop(s, side) {
    const k = Math.floor(s / 11 + side * 0.37), q = hash2(k, side > 0 ? 7 : 3), n = fbm(s * 0.0031 + side * 9, 4.2, 3), c = canyonW(s), p = panW(s), l = Math.max(0, 1 - c - p);
    let h = c * (30 + q * 18 + n * 40) + l * (38 + q * 18 + n * 40) + p * (30 + q * 20 + n * 40);
    if (p > 0.5 && fbm(s * 0.0022 + side * 5, 9.1, 2) < 0.24) h *= 0.25;     // the pan opens out to the mesas here and there
    return h;
  }
  function hAt(s, x) {
    const ax = Math.abs(x), side = x < 0 ? -1 : 1, st = stageAt(s).id, base = floorY(s);
    let y = base + (fbm(s * 0.05, x * 0.05, 2) - 0.5) * 0.18 * sst(2, HALF, ax);
    y += sst(HALF, SOFT + 4, ax) * 0.45;                                         // the verges rise a little: soft, piled sand
    if (HZ && ax < SOFT + 6) { const rh = rampHeight(HZ, s); if (rh > 0) y += rh * (1 - sst(SOFT - 2, SOFT + 6, ax)); }
    const wd = wallDist(s, side), lk = lakeK(s);
    // sand aprons: piled drifts and scree rising toward the cliff feet
    y += sst(SOFT + 3, wd, ax) * (5 + fbm(s * 0.02 + side * 3, ax * 0.03, 3) * 6) + (fbm(s * 0.03, x * 0.03, 3) - 0.5) * 2.2 * sst(SOFT + 6, SOFT + 30, ax);
    // the lake: the bed dips below the water out to the sides, the shore rises far away
    if (lk > 0) { const bed = LAKE.y - 0.5 - fbm(s * 0.02, x * 0.02, 2) * 0.5, out = sst(SOFT, SOFT + 30, ax) * (1 - sst(wd - 60, wd - 10, ax)); y = y * (1 - out * lk) + bed * out * lk; }
    return y;
  }

  // ---------- chunks ----------
  const XS = (() => { const a = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12, 13.5, 15, 16.5, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 39, 42, 46, 50, 55, 61, 68, 76, 85, 96, 110, 126, 145, 168, 195, 225, 260, 300]; return [...a.slice(1).reverse().map((v) => -v), ...a]; })();
  const chunks = new Map();
  function terrainChunk(ci) {
    const s0 = ci * CH, step = 3, rows = Math.round(CH / step) + 1, cols = XS.length, P = new Float32Array(rows * cols * 3), N = new Float32Array(rows * cols * 3), A = new Float32Array(rows * cols * 2), I = [];
    const pt = [0, 0, 0], pa = [0, 0, 0], pb = [0, 0, 0], pc = [0, 0, 0], pd = [0, 0, 0];
    for (let r = 0; r < rows; r++) { const s = s0 + r * step;
      for (let c = 0; c < cols; c++) { const x = XS[c], k = r * cols + c, e = 0.8 + Math.abs(x) * 0.01;
        course.point(s, x, pt); pt[1] = hAt(s, x); P[k * 3] = pt[0]; P[k * 3 + 1] = pt[1]; P[k * 3 + 2] = pt[2]; A[k * 2] = s; A[k * 2 + 1] = x;
        course.point(s + e, x, pa); pa[1] = hAt(s + e, x); course.point(s - e, x, pb); pb[1] = hAt(s - e, x); course.point(s, x + e, pc); pc[1] = hAt(s, x + e); course.point(s, x - e, pd); pd[1] = hAt(s, x - e);
        const tx = pa[0] - pb[0], ty = pa[1] - pb[1], tz = pa[2] - pb[2], bx = pc[0] - pd[0], by = pc[1] - pd[1], bz = pc[2] - pd[2];
        let nx = ty * bz - tz * by, ny = tz * bx - tx * bz, nz = tx * by - ty * bx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        N[k * 3] = nx / l; N[k * 3 + 1] = ny / l; N[k * 3 + 2] = nz / l; } }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + 1, cc = a + cols, d = cc + 1; I.push(a, b, cc, b, d, cc); }
    // winding: check one triangle faces up, flip all if not
    { const a = 0, b = 1, cc = cols; const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[cc * 3] - P[a * 3], vz = P[cc * 3 + 2] - P[a * 3 + 2]; if (uz * vx - ux * vz < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("aCourse", new THREE.BufferAttribute(A, 2));
    g.setIndex(I.length / 3 > 21000 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; m.castShadow = HQ && detail() > 0; return m;
  }
  // a merged batch of transformed geometries
  class Acc { constructor() { this.g = []; } add(geo, s, x, y, sx, sy, sz, yaw = 0, rx = 0, rz = 0) { const p = course.point(s, x); tmpE.set(rx, -course.heading(s) + yaw, rz, "YXZ"); tmpQ.setFromEuler(tmpE); tmpS.set(sx, sy, sz); tmpM.compose(tmpV.set(p[0], y, p[2]), tmpQ, tmpS); const c = geo.clone(); c.applyMatrix4(tmpM); this.g.push(c); } mesh(mat, shadow = true) { if (!this.g.length) return null; const m = new THREE.Mesh(K.merge(this.g), mat); m.castShadow = shadow; m.receiveShadow = true; return m; } }
  // the cliffs: a wall of sandstone along each side, built of blocks (columns cut by vertical joints, ledges every few
  // metres, scree at the foot) with a notched skyline and a flat cap running back from the edge
  function wallChunk(ci, side) {
    const s0 = ci * CH, ds = 1.5, rowsS = Math.round(CH / ds) + 1, HS = []; for (let y = -6; y <= 74; y += 1.6) HS.push(y); HS.push(80, 90);
    const nv = HS.length, P = new Float32Array(rowsS * nv * 3), U = new Float32Array(rowsS * nv * 2), I = [], pt = [0, 0, 0];
    let maxTop = 0;
    for (let r = 0; r < rowsS; r++) { const s = s0 + r * ds, wd = wallDist(s, side), top = wallTop(s, side), base = hAt(s, side * wd); maxTop = Math.max(maxTop, top);
      const colW = 3.5 + hash2(Math.floor(s / 23), side) * 4, col = Math.floor(s / colW);
      for (let j = 0; j < nv; j++) {
        const yRaw = HS[j], yy = Math.min(yRaw, top), cap = Math.max(0, yRaw - top);
        const rowH = 4.5 + hash2(col, 99) * 3, rowI = Math.floor((yy + 6) / rowH);
        let d = wd;
        d += -Math.max(0, 5 - yy) * 1.1;                                        // scree slopes out at the foot
        d += Math.floor(Math.max(0, yy) / (6 + hash2(col, 5) * 6)) * 0.7;      // ledges step back, at each column's own spacing
        const blk = hash2(col * 7 + rowI, side > 0 ? 11 : 5); d += (blk - 0.5) * 3.2;   // blocks stand proud or sit back
        d += (hash2(col, 31) - 0.5) * 5;                                        // whole columns too
        d += Math.abs(Math.sin(s / colW * Math.PI)) < 0.12 ? 0.9 : 0;          // vertical joints between columns
        d += (fbm(s * 0.35, yy * 0.35 + side * 4, 2) - 0.5) * 1.3;               // weathered surface
        d += cap * 5 + (yRaw >= 80 ? 60 : 0);                                   // the cap runs back from the rim
        course.point(s, side * d, pt); const k = r * nv + j;
        P[k * 3] = pt[0]; P[k * 3 + 1] = base + yy + (cap > 0 ? (hash2(col, 77) - 0.5) * 0.8 : 0); P[k * 3 + 2] = pt[2]; U[k * 2] = s; U[k * 2 + 1] = side * d;
      } }
    for (let r = 0; r < rowsS - 1; r++) for (let j = 0; j < nv - 1; j++) { const a = r * nv + j, b = a + 1, c = a + nv, d = c + 1; if (side > 0) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.Uint32BufferAttribute(I, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    // keep normals facing the course, whatever the winding came out as
    { const N = g.attributes.normal; let sx = 0, cnt = 0; const h = course.heading(s0), rx = Math.cos(h) * side, rz = Math.sin(h) * side; for (let i = 0; i < N.count; i += 37) { sx += N.getX(i) * rx + N.getZ(i) * rz; cnt++; }
      if (sx > 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(new THREE.Uint32BufferAttribute(I, 1)); g.computeVertexNormals(); } }
    const m = new THREE.Mesh(g, rockMat); m.castShadow = HQ; m.receiveShadow = true; return maxTop > 1.5 ? m : null;
  }
  const stakeGeo = (() => { const p = new THREE.CylinderGeometry(0.045, 0.06, 1.7, 6); p.translate(0, 0.85, 0); return p; })(), penGeo = (() => { const g = new THREE.PlaneGeometry(0.5, 0.3); g.translate(0.25, 1.5, 0); return g; })();
  function buildChunk(ci) {
    const s0 = ci * CH, s1 = s0 + CH, R = rng(ci * 977 + 3), G = new THREE.Group(), D = detail();
    G.add(terrainChunk(ci)); for (const sd of [-1, 1]) { const w = wallChunk(ci, sd); if (w) G.add(w); }
    const rocks = new Acc(), wood = new Acc(), pen = new Acc(), blobs = new Acc();
    // the race's rocks
    if (HZ) for (const r of HZ.rocks) if (r.s >= s0 && r.s < s1) {
      const y = hAt(r.s, r.x);
      if (r.kind === "spire") { const h = 7 + (r.seed % 7); rocks.add(spireGeo, r.s, r.x, y + h / 2 - 0.3, r.r * 1.15, h, r.r * 1.15, (r.seed % 628) / 100); rocks.add(rockGeos[r.seed % 6], r.s + 0.6, r.x + 1.1, y + 0.1, r.r * 0.7, r.r * 0.55, r.r * 0.7, 1); }
      else if (r.kind === "sunk") rocks.add(rockGeos[r.seed % 6], r.s, r.x, LAKE.y - 0.12 - r.r * 0.62, r.r * 1.05, r.r * 0.9, r.r * 1.1, (r.seed % 628) / 100);   // tops just under the water
      else rocks.add(rockGeos[r.seed % 6], r.s, r.x, y + r.r * 0.35, r.r * 1.05, r.r * 1.0, r.r * 1.1, (r.seed % 628) / 100);
      if (r.kind !== "sunk") blobs.add(PLANE_FLAT, r.s, r.x, y + 0.06, r.r * 3.4, 1, r.r * 3.4);
    }
    // scenery rocks: boulders at the cliff feet, scattered stones on the sand, a few big ones out on the flats
    const nScatter = Math.round((D >= 2 ? 46 : D >= 1 ? 32 : 18) * (1 + canyonW(s0 + CH / 2) * 0.8));
    for (let i = 0; i < nScatter; i++) {
      const s = s0 + R() * CH, sd = R() < 0.5 ? -1 : 1, far = R(), wd = wallDist(s, sd), x = sd * (far < 0.45 ? SOFT + 2 + R() * 16 : far < 0.8 ? SOFT + 18 + R() * Math.max(4, wd - SOFT - 22) : wd - 6 + R() * 8);
      const big = far >= 0.4, r = big ? 1.2 + R() * R() * 5.5 : 0.25 + R() * 0.7, y = hAt(s, x);
      if (inLake(s) && Math.abs(x) > SOFT + 4 && y < LAKE.y - 0.2 && R() < 0.5) { rocks.add(rockGeos[(R() * 6) | 0], s, x, LAKE.y - 0.1 - r * 0.6, r, r * 0.85, r, R() * 6); continue; }
      rocks.add(rockGeos[(R() * 6) | 0], s, x, y + r * 0.25, r * (0.8 + R() * 0.4), r * (0.7 + R() * 0.5), r * (0.8 + R() * 0.4), R() * 6, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3);
      if (big && R() < 0.6) rocks.add(rockGeos[(R() * 6) | 0], s + (R() - 0.5) * r * 3, x + (R() - 0.5) * r * 3, y, r * 0.4, r * 0.35, r * 0.45, R() * 6);
    }
    // stand-alone buttes and towers in front of the cliffs, and big fallen blocks on the canyon floor (the reel's canyon is broken up, not one wall)
    { const cw = canyonW(s0 + CH / 2) + panW(s0 + CH / 2) * 0.5, nT = Math.round(cw * (D >= 1 ? 3 : 2));
      for (let i = 0; i < nT; i++) { const s = s0 + R() * CH, sd = R() < 0.5 ? -1 : 1, wd = wallDist(s, sd), x = sd * Math.max(SOFT + 14, wd - 6 - R() * 16), y = hAt(s, x), rr = 3 + R() * 5, h = 10 + R() * 28;
        rocks.add(spireGeo, s, x, y + h / 2 - 1, rr * (0.9 + R() * 0.4), h, rr * (0.8 + R() * 0.4), R() * 6);
        rocks.add(rockGeos[(R() * 6) | 0], s + (R() - 0.5) * rr, x + (R() - 0.5) * rr, y + h - 0.8, rr * 1.0, rr * 0.6, rr * 0.95, R() * 6);   // a caprock
        rocks.add(rockGeos[(R() * 6) | 0], s + (R() - 0.5) * rr * 3, x - sd * rr, y, rr * 0.7, rr * 0.5, rr * 0.8, R() * 6); }
      const nB = Math.round(cw * (D >= 1 ? 6 : 3));
      for (let i = 0; i < nB; i++) { const s = s0 + R() * CH, sd = R() < 0.5 ? -1 : 1, x = sd * (SOFT + 4 + R() * 22), y = hAt(s, x), rr = 1.8 + R() * 2.8;
        rocks.add(rockGeos[(R() * 6) | 0], s, x, y + rr * 0.3, rr * (0.9 + R() * 0.3), rr * (0.8 + R() * 0.5), rr * (0.9 + R() * 0.3), R() * 6, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3); } }
    // small pebbles on the racing line, only up close in HQ
    for (let i = 0; i < (D >= 1 ? 90 : 40); i++) { const s = s0 + R() * CH, x = (R() - 0.5) * 2 * (R() < 0.5 ? HALF + 4 : 55); if (inLake(s) && Math.abs(x) < 60) continue; const r = 0.07 + R() * R() * 0.3; rocks.add(rockGeos[(R() * 6) | 0], s, x, hAt(s, x) + r * 0.2, r, r * 0.6, r, R() * 6); }
    // course stakes with pennants
    if (HZ) for (const k of HZ.stakes) if (k.s >= s0 && k.s < s1) { const y = inLake(k.s) ? LAKE.y - 0.4 : hAt(k.s, k.x) - 0.1; wood.add(stakeGeo, k.s, k.x, y, 1, 1, 1); pen.add(penGeo, k.s, k.x, y, 1, 1, 1, Math.PI / 2 + (k.x > 0 ? 0.3 : -0.3)); }
    for (const [acc, mat, sh] of [[rocks, rockMat, true], [wood, woodMat, true], [pen, pennantMat, false]]) { const m = acc.mesh(mat, sh); if (m) G.add(m); }
    const bm = blobs.mesh(darkMat, false); if (bm) { bm.receiveShadow = false; bm.renderOrder = 1; G.add(bm); }
    // the start banner and the finish under the arch
    if (150 >= s0 && 150 < s1) startGantry(G);
    return G;
  }
  const PLANE_FLAT = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
  function startGantry(G) {
    const s = 150, y = hAt(s, 0);
    const posts = new Acc(); for (const sd of [-1, 1]) posts.add(new THREE.BoxGeometry(0.6, 7, 0.6), s, sd * 13, y + 3.5, 1, 1, 1);
    posts.add(new THREE.BoxGeometry(26.6, 0.5, 0.5), s, 0, y + 7, 1, 1, 1);
    const m = posts.mesh(new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.5, metalness: 0.7 })); G.add(m);
    const tex = T.banner(["MESA RALLY", "RED CANYON · GLASS LAKE · CRACKED PAN · SUN ARCH"]);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide })); const p = course.point(s, 0); b.position.set(p[0], y + 5.4, p[2]); b.rotation.y = -course.heading(s); b.castShadow = true; G.add(b);
  }
  // the Sun Arch: a natural sandstone arch over the finish, with a chequered banner hanging under it
  function sunArch() {
    const s = FINISH, y = hAt(s, 0), g = new THREE.TorusGeometry(26, 6.5, 18, 64, Math.PI), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const n = fbm(tmpV.x * 0.08 + 7, tmpV.y * 0.08 + tmpV.z * 0.05, 4); const k = 0.8 + n * 0.5; const cx = tmpV.x, cy = tmpV.y; const a = Math.atan2(cy, cx), cR = 26;
      const ox = Math.cos(a) * cR, oy = Math.sin(a) * cR; tmpV.set(ox + (cx - ox) * k, oy + (cy - oy) * k * (1 + (1 - Math.sin(a)) * 0.6), tmpV.z * k * 1.25); P.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); }
    g.computeVertexNormals();
    const p = course.point(s, 0), m = new THREE.Mesh(g, rockMat); m.position.set(p[0], y - 3, p[2]); m.userData.arch = 1; m.rotation.y = -course.heading(s); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    for (const sd of [-1, 1]) { const f = new THREE.Mesh(rockGeos[sd > 0 ? 1 : 2], rockMat); const q = course.point(s, sd * 26); f.position.set(q[0], y - 1, q[2]); f.scale.set(11, 9, 12); f.rotation.y = sd; f.castShadow = true; f.receiveShadow = true; scene.add(f); }
    const tex = T.banner(["FINISH", "SUN ARCH"], { bg: "#f3efe6", fg: "#111", stripe: "#111" });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide })); b.position.set(p[0], y + 12, p[2]); b.rotation.y = -course.heading(s); b.castShadow = true; scene.add(b);
    for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 9, 4), woodMat); const q = course.point(s, sd * 8.6); r.position.set(q[0], y + 18.5, q[2]); scene.add(r); }
    // chequered line across the sand
    const c = document.createElement("canvas"); c.width = 256; c.height = 32; const cg = c.getContext("2d"); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? "#111" : "#eee"; cg.fillRect(i * 16, j * 16, 16, 16); }
    const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(PLANE_FLAT, new THREE.MeshStandardMaterial({ map: ct, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })); line.scale.set(22, 1, 2.8); line.position.set(p[0], y + 0.05, p[2]); line.rotation.y = -course.heading(s); line.receiveShadow = true; scene.add(line);
  }
  function updateChunks(s, budget = 1) {
    const lo = Math.floor((s - BEHIND) / CH), hi = Math.floor((s + AHEAD) / CH);
    for (const [k, g] of chunks) if (k < lo || k > hi + 1) { scene.remove(g); g.traverse((o) => { if (o.geometry && o.geometry !== PLANE_FLAT && !rockGeos.includes(o.geometry)) o.geometry.dispose(); }); chunks.delete(k); }
    let built = 0;
    for (let k = Math.max(-1, lo); k <= hi && built < budget; k++) if (!chunks.has(k) && k * CH < FINISH + 600) { const g = buildChunk(k); chunks.set(k, g); scene.add(g); built++; }
    return built;
  }

  // ---------- far away: buttes and mesas standing in the haze, built once ----------
  { const R = rng(71), acc = [];
    for (let i = 0; i < (HQ ? 46 : 30); i++) {
      const s = -400 + R() * (FINISH + 1400), side = R() < 0.5 ? -1 : 1, d = 380 + R() * 1400, p = course.point(clamp(s, 0, FINISH + 700), side * d);
      const w = 50 + R() * 160, h = 40 + R() * 140, g = new THREE.CylinderGeometry(w * (0.55 + R() * 0.3), w, h, 24, 10), P = g.attributes.position, o = R() * 50;
      for (let k = 0; k < P.count; k++) { tmpV.fromBufferAttribute(P, k); const a = Math.atan2(tmpV.z, tmpV.x), yy = tmpV.y / h + 0.5, n = fbm(Math.cos(a) * 2 + o, Math.sin(a) * 2 + yy * 2, 4);
        const terr = Math.floor(yy * 5) / 5, kk = (0.7 + n * 0.5) * (1 + (terr - yy) * 0.5); if (yy > 0.02 && yy < 0.98) { tmpV.x *= kk; tmpV.z *= kk; } else if (yy >= 0.98) { tmpV.x *= kk * 0.95; tmpV.z *= kk * 0.95; } P.setXYZ(k, tmpV.x, tmpV.y, tmpV.z); }
      g.computeVertexNormals(); g.scale(1, 1, 0.6 + R() * 0.8); g.rotateY(R() * 6); g.translate(p[0], h / 2 - 6, p[2]); acc.push(g);
    }
    const m = new THREE.Mesh(K.merge(acc), rockMat); m.receiveShadow = false; scene.add(m);
    // a desert floor out to the horizon under everything (follows the camera in whole tiles)
    const far = new THREE.Mesh(new THREE.CircleGeometry(3000, 48), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.28, 0.15), roughness: 1 })); far.rotation.x = -Math.PI / 2; far.position.y = -8; scene.add(far); var farGround = far;
  }

  // ---------- the lake: a mirror (HQ) or a glossy sheet (3D) over the flooded flat ----------
  let water = null;
  { const pts = []; for (let s = LAKE.from - 60; s <= LAKE.to + 60; s += 40) for (const x of [-420, 420]) pts.push(course.point(s, x));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0); const wn = K.normalTexture(256, { seed: 13, base: 6, strength: 1.2 });
    if (HQ) {
      const shader = { name: "MesaLake", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tNorm: { value: wn }, uTime: { value: 0 }, sunDir: { value: SUN }, sunCol: { value: SUNCOL },
          fogColor: { value: FOG }, fogDensity: { value: scene.fog.density }, tint: { value: new THREE.Color(0.2, 0.32, 0.3) } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vWP; varying float vFog;
          void main(){ vUv4 = textureMatrix * vec4(position, 1.0); vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vec4 mv = viewMatrix * wp; vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D tDiffuse, tNorm; uniform float uTime, fogDensity; uniform vec3 sunDir, sunCol, fogColor, tint; varying vec4 vUv4; varying vec3 vWP; varying float vFog;
          void main(){
            vec2 p = vWP.xz; vec3 n1 = texture2D(tNorm, p / 9.0 + vec2(uTime * 0.012, uTime * 0.007)).xyz * 2.0 - 1.0, n2 = texture2D(tNorm, p / 3.1 - vec2(uTime * 0.02, -uTime * 0.016)).xyz * 2.0 - 1.0;
            vec3 N = normalize(vec3((n1.x + n2.x * 0.6) * 0.12, 1.0, (n1.y + n2.y * 0.6) * 0.12));
            vec3 Vd = normalize(cameraPosition - vWP); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, Vd), 0.0), 5.0); fr = clamp(0.62 + fr * 0.36, 0.0, 0.97);
            vec2 uv = vUv4.xy / vUv4.w + N.xz * 0.06; vec3 refl = texture2D(tDiffuse, uv).rgb;
            vec3 h = normalize(sunDir + Vd); float spec = pow(max(dot(N, h), 0.0), 900.0) * 3.0 + pow(max(dot(N, h), 0.0), 80.0) * 0.12;
            vec3 col = refl * fr * vec3(0.74, 0.64, 0.54) + tint * (1.0 - fr) * 0.3 + sunCol * spec; float a = fr + (1.0 - fr) * 0.75;
            float f = 1.0 - exp(-fogDensity * fogDensity * vFog * vFog); col = mix(col, fogColor * a, f);
            gl_FragColor = vec4(col, a); }` };
      const scaleRT = Tr().name === "high" ? 0.5 : 0.35;
      water = new Reflector(geo, { shader, textureWidth: Math.round(innerWidth * scaleRT * Math.min(2, devicePixelRatio || 1)), textureHeight: Math.round(innerHeight * scaleRT * Math.min(2, devicePixelRatio || 1)), clipBias: 0.003, multisample: 0 });
      water.material.transparent = true; water.material.premultipliedAlpha = true; water.material.blending = THREE.CustomBlending; water.material.blendSrc = THREE.OneFactor; water.material.blendDst = THREE.OneMinusSrcAlphaFactor; water.material.depthWrite = false;
    } else {
      water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a5a56, roughness: 0.06, metalness: 0.1, normalMap: wn, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.3, transparent: true, opacity: 0.72, depthWrite: false }));
      water.material.normalMap.wrapS = water.material.normalMap.wrapT = THREE.RepeatWrapping; water.material.normalMap.repeat.set((x1 - x0) / 10, (z1 - z0) / 10);
    }
    water.rotation.x = -Math.PI / 2; water.position.set((x0 + x1) / 2, LAKE.y, (z0 + z1) / 2); water.renderOrder = 2; scene.add(water);
    shared.uLakeBox.value.set(x0, x1, z0, z1);
  }

  // ---------- particles: camera-facing quads in two batches (soft dust and spray, additive fire) ----------
  function particleSystem(max, { additive = false, tex = T.puff(), lit = false } = {}) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    const P = new Float32Array(max * 3), S = new Float32Array(max * 2), Cc = new Float32Array(max * 4);
    const aP = new THREE.InstancedBufferAttribute(P, 3), aS = new THREE.InstancedBufferAttribute(S, 2), aC = new THREE.InstancedBufferAttribute(Cc, 4);
    aP.setUsage(THREE.DynamicDrawUsage); aS.setUsage(THREE.DynamicDrawUsage); aC.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iP", aP); g.setAttribute("iS", aS); g.setAttribute("iC", aC); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex }, sunV: { value: new THREE.Vector3() }, sunCol: { value: SUNCOL } }]),
      vertexShader: `attribute vec3 iP; attribute vec2 iS; attribute vec4 iC; varying vec2 vUv; varying vec4 vC; varying float vBack; uniform vec3 sunV;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vC = iC; vec4 mvPosition = modelViewMatrix * vec4(iP, 1.0); float c = cos(iS.y), s = sin(iS.y);
          vBack = pow(clamp(dot(normalize(mvPosition.xyz), sunV), 0.0, 1.0), 6.0);
          mvPosition.xy += mat2(c, s, -s, c) * position.xy * iS.x; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sunCol; varying vec2 vUv; varying vec4 vC; varying float vBack;
        #include <fog_pars_fragment>
        void main(){ vec4 t = texture2D(map, vUv); vec3 col = vC.rgb * t.rgb ${lit ? "* (1.0 + vBack * 0.6 * sunCol)" : ""}; gl_FragColor = vec4(col, vC.a * t.a);
          #include <fog_fragment>
        }` });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = additive ? 5 : 3; scene.add(mesh);
    const L = [];
    return { mesh, L, mat,
      emit(o) { if (L.length >= max) L.shift(); L.push(o); o.age = 0; return o; },
      update(dt) {
        let n = 0;
        for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.age += dt; if (p.age >= p.life) L.splice(i, 1); }
        for (const p of L) { const t = p.age / p.life;
          p.vy -= (p.g || 0) * dt; const dr = Math.pow(p.drag || 1, dt); p.vx *= dr; p.vy *= dr; p.vz *= dr; p.vx += (p.wx || 0) * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; }
          P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; S[n * 2] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t); S[n * 2 + 1] = (p.rot || 0) + (p.spin || 0) * p.age;
          const a = p.a * (t < 0.08 ? t / 0.08 : 1) * (1 - t) ** (p.fade || 1.2); Cc[n * 4] = p.r; Cc[n * 4 + 1] = p.gc; Cc[n * 4 + 2] = p.b; Cc[n * 4 + 3] = a; n++; }
        g.instanceCount = n; for (const [at, k] of [[aP, 3], [aS, 2], [aC, 4]]) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, n * k)); at.needsUpdate = true; }
      } };
  }
  const MAXP = HQ ? (Tr().fx >= 1 ? 2600 : 1600) : 700;
  const dustP = particleSystem(MAXP, { tex: T.puff(), lit: true }), fireP = particleSystem(Math.round(MAXP * 0.25), { additive: true, tex: T.dot() });
  const R0 = rng(99), rnd = () => R0();
  const DUST = [0.36, 0.2, 0.11], SPRAY = [0.4, 0.37, 0.33];
  function puff(x, y, z, n, { size = 2, grow = 3, col = DUST, a = 0.5, up = 1.5, spread = 2, life = 2.5, vx = 0, vz = 0 } = {}) {
    n = Math.max(1, Math.round(n * fxK())); for (let i = 0; i < n; i++) dustP.emit({ x: x + (rnd() - 0.5) * spread, y: y + rnd() * 0.4, z: z + (rnd() - 0.5) * spread, vx: vx + (rnd() - 0.5) * spread, vy: up * (0.5 + rnd()), vz: vz + (rnd() - 0.5) * spread, drag: 0.45, s0: size * (0.6 + rnd() * 0.6), s1: size * grow, r: col[0] * (0.92 + rnd() * 0.12), gc: col[1] * (0.92 + rnd() * 0.12), b: col[2] * (0.92 + rnd() * 0.12), a, life: life * (0.7 + rnd() * 0.6), rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.5, wx: 0.6 });
  }
  function sparks(x, y, z, n) { n = Math.max(1, Math.round(n * fxK())); for (let i = 0; i < n; i++) fireP.emit({ x, y, z, vx: (rnd() - 0.5) * 9, vy: 2 + rnd() * 5, vz: (rnd() - 0.5) * 9, g: 14, drag: 0.6, floor: y - 0.5, s0: 0.18, s1: 0.05, r: 1, gc: 0.62, b: 0.3, a: 1.6, life: 0.4 + rnd() * 0.5, fade: 0.8 }); }

  // ---------- the machines ----------
  const CM = C.carMaterials(env, { physical: HQ });
  const machines = new Map();
  let player = null;
  function machineFor(c) {
    let m = machines.get(c); if (m) return m;
    m = c.player ? C.rustjack(CM) : C.rival(CM, c.kind, c.col, c.col * 3 + 1);
    const blob = new THREE.Mesh(PLANE_FLAT, darkMat.clone()); blob.material.opacity = 0.7; blob.scale.set(2.8, 1, 5.2); blob.renderOrder = 1; scene.add(blob); m.blob = blob;
    m.group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    scene.add(m.group); machines.set(c, m); if (c.player) player = m; return m;
  }
  const flagSun = new THREE.Vector3();

  // ---------- frame ----------
  let G_ = null, camYaw = 0, camY = 0, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0, flash = 0, kick = K.spring(80, 12), tAcc = 0;
  function setRun(G) { G_ = G; HZ = G.H; camInit = false; for (const [k, g] of chunks) scene.remove(g); chunks.clear(); dustP.L.length = 0; fireP.L.length = 0;
    for (const [c, m] of machines) { scene.remove(m.group); scene.remove(m.blob); } machines.clear(); for (const c of G.cars) machineFor(c); }
  function prebuild(G) { setRun(G); let n = 0; while (updateChunks(G.car.s, 99) > 0 && n < 20) n++; V.warm(scene, camera); }

  function pose(c, out) {
    const h = course.heading(c.s); course.point(c.s, c.x, P3);
    const ground = floorY(c.s) + (c.air ? 0 : rampHeight(HZ, c.s));
    out.x = P3[0]; out.z = P3[2]; out.y = (c.air ? floorY(c.s) : ground) + c.hop; out.yaw = -(h + c.a); out.h = h; out.ground = ground; return out;
  }
  const PP = {}, RP = {};
  function consume(G) {
    for (const e of G.events.splice(0)) {
      const isP = e.car ? e.car.player : true;
      if (e.type === "crash") { course.point(e.s, e.x || 0, P3); const y = e.splash ? LAKE.y : hAt(e.s, e.x || 0); if (e.splash) puff(P3[0], y, P3[2], 22, { col: SPRAY, size: 1.4, grow: 3.5, up: 5, spread: 3, a: 0.6, life: 1.4 }); else { puff(P3[0], y + 0.3, P3[2], 20, { size: 2, grow: 3.5, a: 0.6, spread: 3 }); sparks(P3[0], y + 0.6, P3[2], 18); }
        if (isP) { flash = Math.max(flash, e.big ? 0.3 : 0.18); shake = Math.max(shake, e.big ? 1 : 0.6); kick.kick(e.big ? -6 : -4); } }
      else if (e.type === "bump") { course.point(e.s, e.x, P3); sparks(P3[0], floorY(e.s) + 0.7, P3[2], e.hard ? 16 : 8); shake = Math.max(shake, e.hard ? 0.5 : 0.25); }
      else if (e.type === "scrape" && isP) { const c = e.car; course.point(c.s, c.x + e.side * 1.2, P3); puff(P3[0], hAt(c.s, c.x) + 0.2, P3[2], 6, { size: 1.5, grow: 3, a: 0.5 }); }
      else if (e.type === "land") { const c = e.car; course.point(c.s, c.x, P3); const lk = inLake(c.s); puff(P3[0], floorY(c.s), P3[2], Math.min(18, 4 + e.hard * 1.5), { col: lk ? SPRAY : DUST, size: 2, grow: 3.5, a: 0.55, up: lk ? 4 : 1.5, spread: 3 }); if (isP) { kick.kick(-Math.min(8, e.hard * 0.9)); shake = Math.max(shake, Math.min(0.8, e.hard / 10)); } }
      else if (e.type === "splash") { const c = e.car; course.point(c.s, c.x, P3); puff(P3[0], LAKE.y, P3[2], 14, { col: SPRAY, size: 1.5, grow: 3, up: 4, spread: 2.5, a: 0.55, life: 1.3 }); }
    }
  }
  const tmpF = new THREE.Vector3();
  function placeMachine(G, c, m, P, dt, near) {
    m.group.visible = near; m.blob.visible = near; if (!near) return;
    m.group.position.set(P.x, P.y, P.z);
    const slope = Math.atan(course.slope(c.s) + (c.air ? 0 : (rampHeight(HZ, c.s + 1) - rampHeight(HZ, c.s - 1)) / 2));
    m.group.rotation.set(0, P.yaw - c.slip * 0.6 + (c.spin > 0 ? Math.sin(tAcc * 9) * 0.25 * c.spin : 0), 0, "YXZ");
    const rough = inLake(c.s) ? 0.3 : c.soft > 0.3 ? 1.6 : 1, vk = c.v / VMAX;
    m.body.rotation.set(-slope + (c.air ? -c.vy * 0.015 : 0) + (c.player ? kick.x * 0.004 : 0) + (c.inBrake ? 0.03 : 0) - (c.boosting ? 0.03 : 0) + Math.sin(tAcc * 13 + c.s) * 0.006 * vk * rough, 0, -c.steer * 0.06 * vk + Math.sin(tAcc * 17 + c.x) * 0.007 * vk * rough, "XYZ");
    m.body.position.y = 0.04 + Math.sin(tAcc * 21 + c.s * 0.3) * 0.02 * vk * rough + (c.player ? kick.step(dt) * 0.012 : 0) - c.bump * 0.06;
    c.bump = Math.max(0, c.bump - dt * 3);
    for (const w of m.wheels) { w.spin.rotation.x -= (c.v * dt) / w.r; if (w.front) w.steer.rotation.y = -c.steer * 0.42; w.steer.position.y = w.base + (c.air ? -0.12 : Math.sin(tAcc * 25 + w.side * 2 + (w.front ? 0 : 1.7) + c.s * 0.5) * 0.03 * vk * rough); }
    m.blob.position.set(P.x, P.ground + 0.07, P.z); m.blob.rotation.y = P.yaw; m.blob.material.opacity = 0.62 / (1 + (P.y - P.ground) * 0.7);
    // dust and spray behind the rear wheels: the faster you go, the bigger the plume
    if (G.state !== "count" && c.v > 8 && !c.air) {
      const lk = inLake(c.s), rate = (c.v / VMAX) * (lk ? 2.4 : 1.6 + c.soft * 2.4) * fxK() * dt * 60 * (c.player ? 1 : 0.7);
      tmpF.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      for (let i = 0; i < rate; i++) for (const sd of [-1, 1]) {
        const rx = Math.cos(P.yaw) * sd * 1.0, rz = -Math.sin(P.yaw) * sd * 1.0, back = 1.6;
        const wx = P.x - tmpF.x * back + rx, wz = P.z - tmpF.z * back + rz;
        if (lk) dustP.emit({ x: wx, y: LAKE.y + 0.1, z: wz, vx: -tmpF.x * c.v * 0.12 + rx * 3 + (rnd() - 0.5) * 2, vy: 2.2 + rnd() * 2.5, vz: -tmpF.z * c.v * 0.12 + rz * 3 + (rnd() - 0.5) * 2, g: 9, drag: 0.5, floor: LAKE.y, s0: 0.3, s1: 1.2, r: SPRAY[0], gc: SPRAY[1], b: SPRAY[2], a: 0.13, life: 0.9 + rnd() * 0.4, wx: 0 });
        else dustP.emit({ x: wx, y: P.ground + 0.3, z: wz, vx: -tmpF.x * c.v * 0.2 + (rnd() - 0.5) * 2.5, vy: 0.6 + rnd() * 1.4, vz: -tmpF.z * c.v * 0.2 + (rnd() - 0.5) * 2.5, drag: 0.35, s0: 0.8, s1: 3.6 + c.soft * 2 + c.v * 0.03, r: DUST[0] * (0.9 + rnd() * 0.15), gc: DUST[1] * (0.9 + rnd() * 0.15), b: DUST[2] * (0.9 + rnd() * 0.15), a: 0.07 + c.soft * 0.07, life: 2.2 + rnd() * 1.6, rot: rnd() * 6, spin: (rnd() - 0.5) * 0.4, wx: 0.8 });
      }
      // nitro: flames out of the exhausts, embers behind
      if (c.boosting && rnd() < 0.8) { const ex = c.player ? [0, 0.58, 2.6] : (m.exhaust ? m.exhaust[0] : [0, 0.6, 2.3]); tmpV.set(ex[0], ex[1], ex[2]).applyEuler(m.group.rotation).add(m.group.position);
        fireP.emit({ x: tmpV.x, y: tmpV.y, z: tmpV.z, vx: -tmpF.x * 10 + (rnd() - 0.5), vy: 0.4, vz: -tmpF.z * 10 + (rnd() - 0.5), drag: 0.3, s0: c.player ? 0.9 : 0.7, s1: 0.15, r: 1, gc: 0.5, b: 0.15, a: 1.4, life: 0.25 }); }
    }
  }

  function update(G, dt) {
    const pc = G.car; tAcc += dt; shared.uTime.value = tAcc; C.flagU.time.value = tAcc; C.flagU.wind.value = clamp(pc.v / 28, 0.15, 1);
    consume(G);
    updateChunks(pc.s, 1);
    pose(pc, PP);
    for (const c of G.cars) { const m = machineFor(c), near = c.player || (c.s > pc.s - 140 && c.s < pc.s + 700); pose(c, RP); placeMachine(G, c, m, c.player ? PP : RP, dt, near); }
    // the Rustjack's own extras: tail lights flare under braking, nitro flames
    if (player) {
      CM.tail.color.setRGB(1, 0.02, 0.02).multiplyScalar(pc.inBrake ? 3.5 : 0.95);
      const on = pc.boosting ? 1 : 0; CM.flame.opacity += (on - CM.flame.opacity) * Math.min(1, dt * 14);
      for (const f of player.flames) { f.visible = CM.flame.opacity > 0.02; f.scale.set(1, 1, 0.85 + Math.random() * 0.3); }
    }
    // dust devils: a twisting column of sand
    if (HZ) for (const d of HZ.devils) { if (d.on <= 0 || d.s < pc.s - 60 || d.s > pc.s + 400) continue; course.point(d.s, d.x, P3); const y = hAt(d.s, d.x), n = Math.ceil(5 * fxK() * dt * 60 * d.on);
      for (let i = 0; i < n; i++) { const a = rnd() * 6.28, h = rnd() * rnd() * 26, r = 1 + h * 0.18; dustP.emit({ x: P3[0] + Math.cos(a) * r, y: y + h, z: P3[2] + Math.sin(a) * r, vx: -Math.sin(a) * 8, vy: 3 + rnd() * 4, vz: Math.cos(a) * 8, drag: 0.4, s0: 1.2 + h * 0.08, s1: 3.5 + h * 0.15, r: DUST[0], gc: DUST[1], b: DUST[2], a: 0.18, life: 1.6, rot: rnd() * 6, spin: 2 }); } }
    // a faint haze of drifting dust low over the course ahead
    if (rnd() < 0.5 * fxK()) { const s = pc.s + 30 + rnd() * 200, x = (rnd() - 0.5) * 60; course.point(s, x, P3); dustP.emit({ x: P3[0], y: hAt(s, x) + 0.5 + rnd() * 2, z: P3[2], vx: 1.5, vy: 0.1, vz: 0, drag: 1, s0: 8, s1: 14, r: DUST[0], gc: DUST[1], b: DUST[2], a: 0.014, life: 6, rot: rnd() * 6, spin: 0.05 }); }
    sunAt(pc.s);
    tmpV.copy(SUN).transformDirection(camera.matrixWorldInverse); C.flagU.sunV.value.copy(tmpV); dustP.mat.uniforms.sunV.value.copy(tmpV);
    dustP.update(dt); fireP.update(dt);
    // the lake mirror only works when you are near it
    const nearLake = pc.s > LAKE.from - 700 && pc.s < LAKE.to + 200; water.visible = nearLake; shared.uCaus.value = nearLake ? 1 : 0;
    if (water.material.uniforms && water.material.uniforms.uTime) water.material.uniforms.uTime.value = tAcc;
    // sun and its shadow box follow the car
    fill.position.set(PP.x + 40, PP.y + 60, PP.z); fill.target.position.set(PP.x, PP.y, PP.z); { const h = course.heading(pc.s); fill.position.set(PP.x - Math.sin(h) * 60 - Math.cos(h) * 30, PP.y + 55, PP.z + Math.cos(h) * 60 - Math.sin(h) * 30); }
    sunL.position.set(PP.x + SUN.x * 160, PP.y + SUN.y * 160, PP.z + SUN.z * 160); sunL.target.position.set(PP.x - SUN.x * 12, PP.y, PP.z - SUN.z * 12);
    farGround.position.set(Math.round(PP.x / 50) * 50, -8, Math.round(PP.z / 50) * 50);
    camera3(G, PP, dt);
  }

  function camera3(G, P, dt) {
    const c = G.car, sp = c.v / VMAX, calm = window.ARCADE_CALM ? 0.15 : 1, prefShake = window.NAHQ && window.NAHQ.prefs && window.NAHQ.prefs.calm ? 0.3 : 1;
    const yawT = P.yaw - c.slip * 0.3; if (!camInit) { camYaw = yawT; camY = P.y + 2.6; camInit = true; }
    let dy = yawT - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camYaw += dy * (1 - Math.exp(-dt * 4.5));
    const fwd = tmpV.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const dist = 9.4 + sp * 0.1 + (c.boosting ? 0.15 : 0), hgt = 3.9 + (c.air ? 0.4 : 0);
    camY += (Math.max(P.y, hAt(c.s - dist, c.x) + 0.6) + hgt - camY) * (1 - Math.exp(-dt * 6));
    camPos.set(P.x - fwd.x * dist, camY, P.z - fwd.z * dist);
    const wideK = clamp((camera.aspect - 0.5625) / 1.2, 0, 1); camLook.set(P.x + fwd.x * 30, camY - 7.6 + wideK * 3.2, P.z + fwd.z * 30);
    shake = Math.max(0, shake - dt * 1.6); flash = Math.max(0, flash - dt * 1.8);
    const rough = inLake(c.s) ? 0.4 : 1 + c.soft * 1.5, amp = (0.012 * sp * rough + shake * 0.2) * calm * prefShake;
    const n1 = Math.sin(tAcc * 37.1) * 0.6 + Math.sin(tAcc * 23.7) * 0.4, n2 = Math.sin(tAcc * 31.3 + 1) * 0.6 + Math.sin(tAcc * 19.1) * 0.4;
    camera.position.set(camPos.x + n1 * amp, camPos.y + n2 * amp, camPos.z);
    camera.lookAt(camLook.x, camLook.y + n2 * amp * 0.5, camLook.z);
    camera.rotateZ(n1 * amp * 0.03);
    const wide = clamp((camera.aspect - 0.5625) / 1.2, 0, 1), fov = 68 - wide * 22 + (sp * 1.5 + (c.boosting ? 1.5 : 0)) * (1 - wide * 0.4);;   // tall phones see more sky and road; wide screens get a normal lens
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position);
    for (const [mc, mm] of machines) if (!mc.player && mm.group.visible && mm.group.position.distanceToSquared(camera.position) < 56) { mm.group.visible = false; mm.blob.visible = false; }   // never let a rival fill the lens
    const pr = V.params; pr.speed.value = HQ ? clamp((c.v - 18) / 30, 0, 1) * (c.boosting ? 0.22 : 0.06) * calm : 0; pr.flash.value = flash * calm; pr.vig.value = 0.45; pr.exposure.value = 0.85; pr.bloomK.value = 0.34 - 0.12 * lakeK(c.s); hemi.intensity = 1.1 - 0.32 * lakeK(c.s); pr.sat.value = 1.12 + 0.12 * sst(4900, 5200, c.s) + 0.1 * lakeK(c.s); pr.exposure.value = 0.85 - 0.06 * sst(4900, 5200, c.s) - 0.05 * lakeK(c.s);
    pr.lift.value.setRGB(0.012, 0.006, 0.002);
  }

  function render(G, dt) { if (G) update(G, dt); V.render(scene, camera, dt); V.adapt(dt * 1000); }
  function resize(w, h) { V.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); if (water && water.getRenderTarget) { const k = (Tr().name === "high" ? 0.5 : 0.35) * Math.min(2, devicePixelRatio || 1); water.getRenderTarget().setSize(Math.max(64, Math.round(w * k)), Math.max(64, Math.round(h * k))); } }
  sunArch();
  if (onReady) onReady();
  return { V, scene, camera, setRun, prebuild, render, resize, modelReady, get chunks() { return chunks.size; }, update, hAt, floorY };
}
