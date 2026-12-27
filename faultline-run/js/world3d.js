// Faultline Run in 3D: the city of Port Halvern at blue hour, shaking apart. One renderer serves two looks:
// "hq" (the full stack: shadows, rain, the most particles, physical car paint, speed blur) and "3d" (the same world,
// lighter on the GPU). It reads the game state from sim.js and draws it; it never changes the game.
import * as THREE from "three";
import * as K from "../../hq/kit/hq.js";
import * as T from "./tex.js";
import { kestrel, carMaterials, trafficKit } from "./cars.js";
import { loadCar } from "./carmodel.js";
import { createDebris } from "./debris.js";
import { HALF, FINISH, VMAX, districtAt, rng } from "./sim.js";

const CH = 120;                 // scenery is built in 120 m chunks along the road
const AHEAD = 760, BEHIND = 140;
const SUN = new THREE.Vector3(-0.45, 0.42, -0.79).normalize();   // a low afternoon sun behind thin haze, ahead and to the left
const P3 = [0, 0, 0], tmpM = new THREE.Matrix4(), tmpN = new THREE.Matrix3(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- a geometry accumulator: many transformed pieces become one mesh ----------
class Acc {
  constructor(colors = false) { this.p = []; this.n = []; this.u = []; this.c = colors ? [] : null; this.i = []; }
  add(geo, m, col = null, uvS = null) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, base = this.p.length / 3;
    tmpN.getNormalMatrix(m);
    for (let k = 0; k < P.count; k++) {
      tmpV.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(tmpV.x, tmpV.y, tmpV.z);
      tmpV.fromBufferAttribute(N, k).applyMatrix3(tmpN).normalize(); this.n.push(tmpV.x, tmpV.y, tmpV.z);
      if (U) { let uu = U.getX(k), vv = U.getY(k); if (uvS) { uu = uu * uvS[0] + (uvS[2] || 0); vv = vv * uvS[1] + (uvS[3] || 0); } this.u.push(uu, vv); } else this.u.push(0, 0);
      if (this.c) this.c.push(col ? col.r : 1, col ? col.g : 1, col ? col.b : 1);
    }
    if (geo.index) { const I = geo.index.array; for (let k = 0; k < I.length; k++) this.i.push(I[k] + base); }
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
  }
  raw(p, n, u, idx) { const base = this.p.length / 3; this.p.push(...p); this.n.push(...n); this.u.push(...u); if (this.c) for (let k = 0; k < p.length / 3; k++) this.c.push(1, 1, 1); for (const v of idx) this.i.push(v + base); }
  get empty() { return this.i.length === 0; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c) g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g;
  }
}
// a box whose faces carry uvs in "cells" (so a facade texture keeps its scale on any size of building)
function cellBox(w, h, d, cu, cv) {
  const g = new THREE.BoxGeometry(w, h, d), U = g.attributes.uv; // faces: +x, -x, +y, -y, +z, -z (4 verts each)
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; U.setXY(i, U.getX(i) * dims[f][0] / cu, U.getY(i) * dims[f][1] / cv); }
  return g;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1), PLANE = new THREE.PlaneGeometry(1, 1), SPH = new THREE.SphereGeometry(0.5, 14, 10);

// a daytime reflection map: hazy golden sky, a sun behind thin cloud, and a ring of sunlit stone and glass buildings
function dayEnv(renderer) {
  const S = new THREE.Scene(), R = rng(9);
  S.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 sun; varying vec3 vP; void main(){ float y = vP.y, s = max(dot(normalize(vP), sun), 0.0);
      vec3 c = mix(vec3(0.95, 0.84, 0.66), vec3(0.55, 0.6, 0.66), smoothstep(0.0, 0.6, y)); c += vec3(1.0, 0.85, 0.6) * (pow(s, 8.0) * 0.8 + pow(s, 120.0) * 6.0);
      c = mix(c, vec3(0.32, 0.3, 0.27), smoothstep(0.0, -0.25, y)); gl_FragColor = vec4(c, 1.0); }` })));
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + R() * 0.1, d = 30 + R() * 20, h = 10 + R() * 30, w = 6 + R() * 8, k = 0.45 + R() * 0.4;
    const col = R() < 0.5 ? new THREE.Color(0.62, 0.52, 0.42) : R() < 0.5 ? new THREE.Color(0.48, 0.32, 0.26) : new THREE.Color(0.45, 0.52, 0.6);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ color: col.multiplyScalar(k) })); m.position.set(Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d); m.lookAt(0, h / 2 - 6, 0); S.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer); const tex = pm.fromScene(S, 0.02).texture; pm.dispose();
  S.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return tex;
}

export function createWorld({ edition = "hq", parent = document.body, before = null, road, onReady = null } = {}) {
  const HQ = edition === "hq";
  const V = K.view({ parent, before, tier: HQ ? K.startTier() : "low", lockTier: !HQ });
  const renderer = V.renderer, Tr = () => V.tier;
  const detail = () => (HQ ? V.tier.detail : 0), fxK = () => (HQ ? V.tier.fx : 0.35);
  renderer.shadowMap.enabled = HQ; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const FOG = new THREE.Color(0xa59478);
  scene.fog = new THREE.FogExp2(FOG, 0.0024);
  const env = dayEnv(renderer);
  scene.environment = env;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2400);

  // ---------- sky: a hazy golden afternoon, thin overcast lit by a low sun, the quake's dust low over the city ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, time: { value: 0 }, dust: { value: 0.3 } },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `uniform vec3 sun; uniform float time, dust; varying vec3 vD;
      float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){ vec3 d = normalize(vD); float y = d.y, s = max(dot(d, sun), 0.0);
        vec3 zen = vec3(0.1, 0.14, 0.2), mid = vec3(0.2, 0.22, 0.24), hor = vec3(0.36, 0.33, 0.27);   // the reel's sky is a muted blue-grey, not white
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, y)); c = mix(c, zen, smoothstep(0.15, 0.7, y));
        vec2 cp = d.xz / max(0.06, y + 0.1) * 1.4; float cl = vn(cp) * 0.55 + vn(cp * 2.3 + 1.7) * 0.3 + vn(cp * 5.1) * 0.15;
        c = mix(c, vec3(0.32, 0.32, 0.32), smoothstep(0.35, 0.8, cl) * smoothstep(0.02, 0.2, y) * 0.75);    // thin overcast
        c += vec3(1.0, 0.8, 0.5) * pow(s, 6.0) * 0.12 + vec3(1.0, 0.9, 0.7) * pow(s, 60.0) * 0.35;   // a soft sun behind the overcast: the old glow turned the whole sky ahead white       // the sun behind the haze
        c = mix(c, vec3(0.34, 0.3, 0.23), dust * (1.0 - smoothstep(-0.05, 0.3, y)) * 0.7);              // dust from the quake
        if (y < 0.0) c = mix(hor * 0.9, vec3(0.5, 0.46, 0.4), smoothstep(0.0, -0.2, y));
        gl_FragColor = vec4(c, 1.0); }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight(0xcfc8b8, 0x4a3e32, 1.1); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffd9a4, 2.9);
  if (HQ) { sunL.castShadow = true; const sm = Tr().name === "high" ? 2048 : 1024; sunL.shadow.mapSize.set(sm, sm); const sc = sunL.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 220; sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.03; sunL.shadow.radius = 3; }
  scene.add(sunL, sunL.target);
  const head = new THREE.SpotLight(0xfff1d8, HQ ? 90 : 60, 60, 0.5, 0.55, 1.6); scene.add(head, head.target);   // the Kestrel's headlights light the road for real
  // the street lamps nearest the car light it for real (a fixed set of three lights that hop from lamp to lamp)
  const lampL = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa860, 0, 30, 1.7); scene.add(l); return l; });
  function lampSpot(s, sd) { const d = districtAt(s).id, le = d === "harbor" ? 40 : 32, h = d === "harbor" ? 10 : 8.5, px = d === "harbor" ? sd * 7.9 : sd * 8.4, base = road.y(s) + (d === "harbor" ? 1 : 0.17); return { le, x: px - sd * 2.6, y: base + h - 0.4, warm: d !== "harbor" }; }
  const lampCand = [];
  function placeLamps(cs) {
    lampCand.length = 0; const le = districtAt(cs).id === "harbor" ? 40 : 32, b = Math.floor(cs / le) * le;
    for (let k = -1; k <= 3; k++) { const s = b + k * le; if (s < 0 || s > FINISH - 10) continue; for (const sd of [-1, 1]) lampCand.push([Math.abs(s - cs - 10), s, sd]); }
    lampCand.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < 3; i++) { const L = lampL[i], c = lampCand[i]; if (!c) { L.intensity = 0; continue; } const sp = lampSpot(c[1], c[2]); road.point(c[1], sp.x, P3); L.position.set(P3[0], sp.y, P3[2]); L.color.setHex(sp.warm ? 0xffa25a : 0xd8e6ff); L.intensity = 0; }   // daytime: the street lamps are off
  }

  // ---------- materials ----------
  const puddle = T.puddles();
  const wetU = { wet: { value: 0.75 } };
  // HQ: a planar mirror of the scene about the road's height near the car, sampled by the wet road so puddles hold
  // the buildings, palms and sky like real wet asphalt does
  const mirror = HQ ? { rt: new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }), cam: new THREE.PerspectiveCamera(), mat: new THREE.Matrix4(), clip: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)] } : null;
  const mirU = { mirrorTex: { value: mirror ? mirror.rt.texture : null }, mirrorMat: { value: mirror ? mirror.mat : new THREE.Matrix4() } };
  function wetPatch(mat, { k = 1, dark = 0.55, rough = 0.035, scale = 38, mir = false } = {}) {   // puddles in world space: darker albedo, mirror-like roughness
    const useMir = mir && mirror;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.puddleMap = { value: puddle }; sh.uniforms.wetK = wetU.wet;
      if (useMir) { sh.uniforms.mirrorTex = mirU.mirrorTex; sh.uniforms.mirrorMat = mirU.mirrorMat; }
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D puddleMap; uniform float wetK; varying vec3 vWP;" + (useMir ? "\nuniform sampler2D mirrorTex; uniform mat4 mirrorMat;" : ""))
        .replace("#include <map_fragment>", `#include <map_fragment>
          float pdA = texture2D(puddleMap, vWP.xz / ${scale.toFixed(1)}).r, pdB = texture2D(puddleMap, vWP.xz / 7.3 + 0.37).r;
          float wetF = clamp(pdA * 1.15 + pdB * 0.3 - 0.1, 0.0, 1.0) * wetK * ${k.toFixed(2)};
          diffuseColor.rgb *= mix(1.0, ${dark.toFixed(2)}, wetF);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, ${rough.toFixed(3)}, wetF);`)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, wetF * 0.85));");
      if (useMir) sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `
          vec4 mp = mirrorMat * vec4(vWP, 1.0); vec2 muv = mp.xy / mp.w + normal.xz * 0.04 * (1.0 - wetF);
          vec3 mc = texture2D(mirrorTex, muv).rgb;
          float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(normalize(vViewPosition), -normal), 0.0, 1.0), 5.0);
          float mk = clamp((0.05 + wetF * wetF * 0.95) * mix(0.3, 1.0, fres) * wetK, 0.0, 0.88);
          outgoingLight = mix(outgoingLight, mc, mk);
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => "wet" + k + dark + rough + scale + (useMir ? "m" : "");
    return mat;
  }
  const roadMat = wetPatch(new THREE.MeshStandardMaterial({ color: 0x9a948c, map: T.asphalt(HQ ? 1024 : 512), normalMap: T.grainNormal(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.72, metalness: 0 }), { mir: true });
  const conc = T.concrete(12), walkTex = T.concrete(31, [134, 132, 126]);
  const walkMat = wetPatch(new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.8, color: 0xc8c4bc }), { k: 0.6, scale: 21 });
  const groundMat = wetPatch(new THREE.MeshStandardMaterial({ map: conc, color: 0x5a5a5e, roughness: 0.9 }), { k: 0.5, scale: 44 });
  const curbMat = new THREE.MeshStandardMaterial({ map: conc, color: 0xa8a49c, roughness: 0.75 });
  const barrierMat = new THREE.MeshStandardMaterial({ map: conc, color: 0xb9b5ab, roughness: 0.7 });
  const deckMat = new THREE.MeshStandardMaterial({ map: conc, color: 0x77746e, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 1 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1, map: conc });
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0xa89a84, roughness: 0.95, map: conc });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.45, metalness: 0.8 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xa9adb3, roughness: 0.35, metalness: 0.9 });
  const lampHead = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.3, emissive: 0x302820 });   // daytime: unlit glass globes
  const lampWhite = lampHead;
  const glowMat = (c, k, tex = T.streak()) => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(c).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const poolMat = glowMat(0xffa860, 0, T.dot()), streakMat = glowMat(0xffb070, 0), streakWhite = glowMat(0xcfe0ff, 0);   // night-only glows, off by day
  // roadside rubble heaps, like the reel's broken kerbs
  const rubbleGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, R = rng(11); for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const n = 0.75 + Math.sin(tmpV.x * 5.1 + tmpV.z * 3.7) * 0.12 + R() * 0.22; P.setXYZ(i, tmpV.x * n, Math.max(-0.15, tmpV.y) * n * 0.55, tmpV.z * n); } g.computeVertexNormals(); return g; })();
  const slabGeo = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1);
  const crackMat = new THREE.MeshBasicMaterial({ map: T.cracks(3), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const facades = [0, 1, 2].map((s) => { const f = T.facade(s); return new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.glow, emissive: new THREE.Color(1, 0.9, 0.8), emissiveIntensity: 0.04, roughness: s === 0 ? 0.3 : 0.85, metalness: s === 0 ? 0.35 : 0, vertexColors: true }); });
  const roofMat = new THREE.MeshStandardMaterial({ map: conc, color: 0x4a4a4e, roughness: 0.95 });
  const barkMat = new THREE.MeshStandardMaterial({ map: T.bark(), roughness: 0.95 });
  const sway = { value: 0 };
  const frondMat = new THREE.MeshStandardMaterial({ map: T.frond(), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.75, color: 0xb8c49a });
  frondMat.onBeforeCompile = (sh) => { sh.uniforms.swayT = sway; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float swayT;").replace("#include <begin_vertex>",
    "#include <begin_vertex>\nvec4 wpS = modelMatrix * vec4(position, 1.0); float wk = uv.y; transformed.x += sin(swayT * 1.7 + wpS.x * 0.11 + wpS.z * 0.07) * 0.18 * wk; transformed.z += cos(swayT * 1.3 + wpS.x * 0.09) * 0.12 * wk; transformed.y += sin(swayT * 2.3 + wpS.z * 0.2) * 0.08 * wk;"); };
  { const prev = frondMat.onBeforeCompile; frondMat.onBeforeCompile = (sh) => { prev(sh); sh.uniforms.sunDir = { value: SUN };   // backlit fronds glow green-gold, like leaves with the sun behind them
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 sunDir;").replace("#include <opaque_fragment>",
      "vec3 vdW = normalize(cameraPosition - vWorldPosF); float bl = pow(max(dot(-vdW, sunDir), 0.0), 2.5); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.92, 0.6) * bl * 1.6;\n#include <opaque_fragment>");
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWorldPosF;").replace("#include <project_vertex>", "#include <project_vertex>\nvWorldPosF = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("uniform vec3 sunDir;", "uniform vec3 sunDir; varying vec3 vWorldPosF;"); }; }
  frondMat.customProgramCacheKey = () => "frond2";
  const containerMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3, vertexColors: true, map: T.concrete(55, [170, 170, 170]) });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xb8532b, roughness: 0.55, metalness: 0.4 });
  const redBlink = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.05, 0.03).multiplyScalar(5) });
  const tileMat = new THREE.MeshStandardMaterial({ map: T.concrete(77, [200, 198, 190]), color: 0xd8d4c8, roughness: 0.35, metalness: 0 });
  const tunnelLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.45).multiplyScalar(5) });
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x6a7046, roughness: 1, map: conc });
  const fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.34, 0.06).multiplyScalar(3.2) });
  const shopMat = new THREE.MeshStandardMaterial({ map: T.shopfront(), roughness: 0.4, metalness: 0.1 });
  const awnMat = new THREE.MeshStandardMaterial({ map: T.awning(), roughness: 0.8, side: THREE.DoubleSide });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x35505a, roughness: 0.1, metalness: 0.1, normalMap: K.normalTexture(256, { seed: 13, base: 4, strength: 1.4 }), normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.3 });
  waterMat.normalMap.repeat.set(1, 1);

  // ---------- the ocean: a big plane that follows the camera in whole tiles so its pattern never slides ----------
  const OCEAN_TILE = 48, ocean = new THREE.Mesh(new THREE.PlaneGeometry(OCEAN_TILE * 80, OCEAN_TILE * 80), waterMat);
  ocean.rotation.x = -Math.PI / 2; ocean.position.y = -2.6; ocean.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 80; }); ocean.receiveShadow = false; scene.add(ocean);
  // the far shore across the bay: lights that are too far for the fog
  { const n = HQ ? 900 : 400, P = new Float32Array(n * 3), C = new Float32Array(n * 3), R = rng(5);
    for (let i = 0; i < n; i++) { const a = -0.4 + R() * 2.4, d = 1300 + R() * 300; P[i * 3] = Math.cos(a) * d; P[i * 3 + 1] = R() < 0.85 ? R() * 8 : 8 + R() * 50; P[i * 3 + 2] = -Math.sin(a) * d - 2000; const w = R() < 0.7; C[i * 3] = w ? 1 : 0.7; C[i * 3 + 1] = w ? 0.75 : 0.85; C[i * 3 + 2] = w ? 0.45 : 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: T.dot(), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; pts.visible = false; scene.add(pts); }   // night only

  // ---------- smoke columns over the burning city ----------
  const plumes = []; {
    const R = rng(17), pm = new THREE.MeshBasicMaterial({ map: T.puff(), color: 0x8a7e70, transparent: true, depthWrite: false, opacity: 0.6 });
    const fm = new THREE.MeshBasicMaterial({ map: T.dot(), color: new THREE.Color(1, 0.4, 0.1).multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 9; i++) {
      const s = 300 + i * 780 + R() * 300, side = R() < 0.5 ? -1 : 1, off = side * (220 + R() * 420), p = road.point(Math.min(s, FINISH), off), G = new THREE.Group(); G.position.set(p[0], 0, p[2]);
      const n = HQ ? 26 : 12; for (let k = 0; k < n; k++) { const m = new THREE.Mesh(PLANE, pm); const t = k / n; m.scale.setScalar(30 + t * 80); m.position.set(t * t * 120 + (R() - 0.5) * 10, 10 + t * 190, 0); m.userData.t = t; G.add(m); }
      const f = new THREE.Mesh(PLANE, fm); f.scale.set(70, 40, 1); f.position.y = 8; G.add(f); plumes.push(G); scene.add(G);
    }
  }

  // ---------- across the bay: hazy headlands and a red suspension bridge, far enough to stand in the haze ----------
  {
    const haze = (hex, k) => new THREE.Color(hex).lerp(FOG, k);
    const frame = (sAt, off) => { const p0 = road.point(sAt, 0), p1 = road.point(sAt + 1, 0), pr = road.point(sAt, 1); return { o: new THREE.Vector3(p0[0], 0, p0[2]), f: new THREE.Vector3(p1[0] - p0[0], 0, p1[2] - p0[2]).normalize(), r: new THREE.Vector3(pr[0] - p0[0], 0, pr[2] - p0[2]).normalize(), off }; };
    const R = rng(31), hills = new THREE.Group();
    for (let i = 0; i < 14; i++) {   // headlands on the far shore, and the hills the road runs toward
      const F = frame(2500 + i * 380, 0), side = i % 3 === 0 ? -1 : 1, d = side > 0 ? 900 + R() * 700 : 700 + R() * 500;
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: haze(R() < 0.5 ? 0x5c6a44 : 0x6e6a4c, 0.45 + d / 4000), fog: false }));
      m.scale.set(260 + R() * 260, 70 + R() * 120, 220 + R() * 200); m.position.copy(F.o).addScaledVector(F.r, side * d).addScaledVector(F.f, (R() - 0.5) * 300); m.position.y = -4; hills.add(m);
    }
    scene.add(hills);
    const F = frame(4200, 0), red = new THREE.MeshBasicMaterial({ color: haze(0xa8402a, 0.42), fog: false }), deckM = new THREE.MeshBasicMaterial({ color: haze(0x5a5048, 0.45), fog: false });
    const br = new THREE.Group(), span = 1100, towerH = 150;
    for (const t of [-0.25, 0.25]) for (const sd of [-1, 1]) { const tw = new THREE.Mesh(new THREE.BoxGeometry(9, towerH, 9), red); tw.position.set(t * span, towerH / 2, sd * 14); br.add(tw);
      for (const yy of [60, 110, 145]) { const b = new THREE.Mesh(new THREE.BoxGeometry(7, 6, 28), red); b.position.set(t * span, yy, 0); br.add(b); } }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span * 1.3, 6, 30), deckM); deck.position.y = 66; br.add(deck);
    for (const sd of [-1, 1]) { const pts = []; for (let k = 0; k <= 40; k++) { const x = (k / 40 - 0.5) * span * 1.3, u = Math.abs(x) / (span * 0.25); const y = Math.abs(x) <= span * 0.25 ? 72 + (towerH - 74) * u * u : towerH - (Math.abs(x) - span * 0.25) / (span * 0.4) * (towerH - 70); pts.push(new THREE.Vector3(x, y, sd * 14)); }
      br.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: red.color, fog: false })));
      for (let k = 1; k < 40; k++) { const a = pts[k]; const l = new THREE.Mesh(new THREE.BoxGeometry(0.8, a.y - 69, 0.8), red); l.position.set(a.x, (a.y + 69) / 2, sd * 14); br.add(l); } }
    br.position.copy(F.o).addScaledVector(F.r, 760).addScaledVector(F.f, 900);
    br.lookAt(br.position.clone().add(F.f.clone().multiplyScalar(-0.5).add(F.r))); br.rotateY(Math.PI / 2);
    scene.add(br);
  }

  // ---------- chunks ----------
  const chunks = new Map();
  const frameAt = (s, x, y = null, yaw = 0, out = tmpM) => { const p = road.point(s, x), h = road.heading(s); tmpQ.setFromAxisAngle(up, -h + yaw); tmpV.set(p[0], y === null ? p[1] : y, p[2]); return out.compose(tmpV, tmpQ, tmpS); };
  const place = (acc, geo, s, x, y, sx, sy, sz, yaw = 0, col = null, uvS = null, rx = 0, rz = 0) => {
    const p = road.point(s, x), h = road.heading(s); const e = new THREE.Euler(rx, -h + yaw, rz, "YXZ"); tmpQ.setFromEuler(e); tmpV.set(p[0], y + (y === null ? 0 : 0), p[2]); tmpS.set(sx, sy, sz);
    tmpM.compose(tmpV.set(p[0], y, p[2]), tmpQ, tmpS); acc.add(geo, tmpM, col, uvS); tmpS.set(1, 1, 1); };

  // a ribbon along the road: cols = [[x, y, u], ...] with y relative to the road (or absolute); v in metres / vScale
  function ribbon(acc, s0, s1, cols, { vScale = 12, absY = false, step = 2, uScale = 1 } = {}) {
    const ns = Math.max(1, Math.round((s1 - s0) / step)), P = [], N = [], U = [], I = [], nc = cols.length, pt = [0, 0, 0];
    const pos = (s, j) => { road.point(s, cols[j][0], pt); return [pt[0], absY ? cols[j][1] : pt[1] + cols[j][1], pt[2]]; };
    for (let i = 0; i <= ns; i++) { const s = s0 + (s1 - s0) * i / ns;
      for (let j = 0; j < nc; j++) {
        const a = pos(s, j), f0 = pos(s + 0.5, j), f1 = pos(s - 0.5, j), r0 = pos(s, Math.min(nc - 1, j + 1)), r1 = pos(s, Math.max(0, j - 1));
        const tx = f0[0] - f1[0], ty = f0[1] - f1[1], tz = f0[2] - f1[2], bx = r0[0] - r1[0], by = r0[1] - r1[1], bz = r0[2] - r1[2];
        let nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0 && Math.abs(ny / l) > 0.2) { nx = -nx; ny = -ny; nz = -nz; }
        P.push(...a); N.push(nx / l, ny / l, nz / l); U.push(cols[j][2] * uScale, s / vScale);
      } }
    for (let i = 0; i < ns; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; I.push(a, b, c, b, d, c); }
    acc.raw(P, N, U, I);
  }
  // a vertical wall along the road between two heights at one x (faces toward +x if face > 0)
  function wall(acc, s0, s1, x, yTop, yBot, face, { absBot = false, vScale = 4 } = {}) {
    const ns = Math.max(1, Math.round((s1 - s0) / 4)), P = [], N = [], U = [], I = [], pt = [0, 0, 0];
    for (let i = 0; i <= ns; i++) { const s = s0 + (s1 - s0) * i / ns, h = road.heading(s); road.point(s, x, pt);
      const nx = Math.cos(h) * face, nz = Math.sin(h) * face, yb = absBot ? yBot : pt[1] + yBot;
      P.push(pt[0], pt[1] + yTop, pt[2], pt[0], yb, pt[2]); N.push(nx, 0, nz, nx, 0, nz); U.push(s / vScale, (pt[1] + yTop) / vScale, s / vScale, yb / vScale); }
    for (let i = 0; i < ns; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; if (face > 0) I.push(a, b, c, c, b, d); else I.push(a, c, b, c, d, b); }
    acc.raw(P, N, U, I);
  }

  const shopNames = ["HALVERN HOTEL", "PIER 9 DINER", "KAITO RAMEN", "SOLANO BANK", "BLUE GULL", "MARROW BOOKS", "LUMEN PHARMACY", "CASA VELA", "NORTH STAR", "OTTER BAR", "DELMAR CINEMA", "GRAND CENTRAL"];
  const neonCols = ["#ff4f8b", "#4fd6ff", "#ffc24f", "#9b7bff", "#5dff9b", "#ff7a3d"];
  const fallbackCol = new THREE.Color();

  function buildChunk(ci) {
    const s0 = ci * CH, s1 = s0 + CH, R = rng(ci * 977 + 3), G = new THREE.Group();
    const A = { road: new Acc(), walk: new Acc(), ground: new Acc(), curb: new Acc(), barrier: new Acc(), deck: new Acc(), dark: new Acc(), soil: new Acc(), metal: new Acc(), rail: new Acc(), lamp: new Acc(), lampW: new Acc(), pool: new Acc(), streak: new Acc(), streakW: new Acc(), crack: new Acc(), rubble: new Acc(), roof: new Acc(), bark: new Acc(), frond: new Acc(), cont: new Acc(true), crane: new Acc(), red: new Acc(), tile: new Acc(), tlamp: new Acc(), hill: new Acc(), shop: new Acc(), awn: new Acc(), fire: new Acc(), fac: [new Acc(true), new Acc(true), new Acc(true)] };
    const dist = districtAt(s0 + CH / 2).id, inTunnel = s0 >= FINISH, D = detail();
    // the road surface, with holes where fissures cut it
    const cuts = []; for (const g of G_.H.gaps) if (g.s + g.w / 2 > s0 && g.s - g.w / 2 - 3 < s1) cuts.push([g.s - g.w / 2 - 3, g.s + g.w / 2, g]);
    const roadCols = [[-7.3, 0.0, 0], [-5.5, 0.04, 0.123], [-3.6, 0.07, 0.253], [-1.8, 0.09, 0.377], [0, 0.1, 0.5], [1.8, 0.09, 0.623], [3.6, 0.07, 0.747], [5.5, 0.04, 0.877], [7.3, 0.0, 1]];
    let a = s0; for (const [c0, c1, g] of cuts.sort((p, q) => p[0] - q[0])) { if (c0 > a) ribbon(A.road, a, Math.min(c0, s1), roadCols, { vScale: T.ROAD_TILE }); if (c0 >= s0 - 3 && c0 < s1) fissure(A, g); a = Math.max(a, c1); }
    if (a < s1) ribbon(A.road, a, s1, roadCols, { vScale: T.ROAD_TILE });
    // rubble heaps and broken slabs along the kerbs in the old town and on the seawall road
    if (dist === "old" || dist === "coast") for (let k = 0; k < (D ? 7 : 3); k++) {
      const s = s0 + R() * CH, sd = R() < 0.5 ? -1 : 1, x = sd * (HALF - 0.6 + R() * 2.6), w = 0.8 + R() * 1.9, y = road.y(s) + 0.1;
      if (cuts.some(([c0, c1]) => s > c0 - 6 && s < c1 + 6)) continue;
      place(A.rubble, rubbleGeo, s, x, y, w * 0.6, 0.35 + R() * 0.4, w * 0.7, R() * 6.28);   // a low mound of dust and grit
      for (let j = 0; j < 9; j++) { const cs = 0.18 + R() * 0.45; place(A.rubble, j % 3 ? rubbleGeo : slabGeo, s + (R() - 0.5) * w * 1.6, x + (R() - 0.5) * w * 1.2, y + cs * 0.25, cs * (1 + R()), cs * (0.7 + R() * 0.8), cs * (1 + R()), R() * 6.28, null, null, (R() - 0.5) * 0.8, (R() - 0.5) * 0.8); }   // broken chunks on and around it
    }
    // hairline cracks across the asphalt
    for (let k = 0; k < (D ? 12 : 5); k++) { const s = s0 + R() * CH, x = (R() - 0.5) * 12, sz = 4 + R() * 10; if (cuts.some(([c0, c1]) => s > c0 - 6 && s < c1 + 6)) continue; place(A.crack, PLANE, s, x, road.y(s) + 0.105, sz, sz, 1, R() * 6.28, null, null, -Math.PI / 2); }

    if (inTunnel) {   // the tunnel: tiled walls, a curved roof and two rows of lights
      for (const sd of [-1, 1]) { wall(A.tile, s0, s1, sd * 7.6, 5.2, 0, -sd); ribbon(A.walk, s0, s1, sd < 0 ? [[-8.6, 0.25, 0], [-7.3, 0.25, 0.1]] : [[7.3, 0.25, 0], [8.6, 0.25, 0.1]], { vScale: 4 }); }
      ribbon(A.tile, s0, s1, [[-7.6, 5.2, 0], [-5, 6.6, 0.3], [0, 7.2, 0.5], [5, 6.6, 0.7], [7.6, 5.2, 1]].map(([x, y, u]) => [x, y, u]), { vScale: 6 });
      for (let s = s0; s < s1; s += 6) for (const sd of [-1, 1]) place(A.tlamp, BOX, s, sd * 6.9, road.y(s) + 6.0, 0.25, 0.12, 2.4);
      const geo = (acc) => (acc.empty ? null : acc.geo()); finishChunk(G, A, geo); return G;
    }

    // ---- road edges and land, per district
    const elev = dist === "harbor" ? 1 : 0;
    if (dist === "old" || dist === "coast") {
      for (const sd of [-1, 1]) {
        const coastSide = dist === "coast" && sd > 0;
        wall(A.curb, s0, s1, sd * 7.3, 0.17, -0.05, -sd);
        ribbon(A.walk, s0, s1, sd < 0 ? [[-11.8, 0.17, 0], [-7.3, 0.17, 0.35]] : [[7.3, 0.17, 0], [11.8, 0.17, 0.35]], { vScale: 4, uScale: 3.4 });
        if (coastSide) {   // the seawall drops to the water; a railing runs along it
          wall(A.curb, s0, s1, 11.8, 0.17, -2.7, 1, { absBot: true });
          for (let s = s0; s < s1; s += 2.5) place(A.rail, BOX, s, 11.5, road.y(s) + 0.7, 0.07, 1.06, 0.07);
          ribbon(A.rail, s0, s1, [[11.46, 1.2, 0], [11.54, 1.2, 1]], { vScale: 4 }); ribbon(A.rail, s0, s1, [[11.46, 0.75, 0], [11.54, 0.75, 1]], { vScale: 4 });
        } else ribbon(A.ground, s0, s1, sd < 0 ? [[-170, -0.2, 0], [-60, 0.05, 2], [-11.8, 0.12, 4]] : [[11.8, 0.12, 0], [60, 0.05, 2], [170, -0.2, 4]], { vScale: 25, uScale: 3 });
      }
    } else {   // the harbour freeway: a raised deck with concrete barriers, pillars down to the docks
      for (const sd of [-1, 1]) {
        const bx = sd * 7.3; ribbon(A.barrier, s0, s1, sd < 0 ? [[-8.1, 1.0, 0], [-7.75, 1.0, 0.1], [-7.45, 0.3, 0.3], [-7.3, 0.0, 0.4]] : [[7.3, 0.0, 0], [7.45, 0.3, 0.1], [7.75, 1.0, 0.3], [8.1, 1.0, 0.4]], { vScale: 4 });
        wall(A.deck, s0, s1, sd * 8.1, 1.0, -1.4, sd); void bx;
      }
      ribbon(A.deck, s0, s1, [[8.1, -1.4, 0], [-8.1, -1.4, 1]], { vScale: 8 });   // underside, facing down
      ribbon(A.ground, s0, s1, [[-170, 0.0, 0], [0, 0.0, 2], [170, 0.0, 4]], { vScale: 25, absY: true, uScale: 3 });
      for (let s = Math.ceil(s0 / 36) * 36; s < s1; s += 36) { const y = road.y(s); if (y > 2.5) for (const sd of [-1, 1]) place(A.deck, BOX, s, sd * 4.5, (y - 1.4) / 2, 1.8, y - 1.4, 1.4); }
    }

    // ---- street lamps: sodium heads over the road, light pools and long wet reflections
    const lampEvery = dist === "harbor" ? 40 : 32;
    for (let s = Math.ceil(s0 / lampEvery) * lampEvery; s < s1; s += lampEvery) {
      const sides = dist === "coast" ? [1, -1] : [-1, 1], y = road.y(s);
      for (const sd of sides) {
        if (cuts.some(([c0, c1]) => s > c0 - 4 && s < c1 + 4)) continue;
        const px = dist === "harbor" ? sd * 7.9 : sd * 8.4, h = dist === "harbor" ? 10 : 8.5, base = y + (dist === "harbor" ? 1 : 0.17);
        const warm = dist !== "harbor";
        if (dist === "coast") {   // promenade lamps: a fluted pole with a crossbar and two glass globes
          place(A.metal, CYL, s, px, base + h / 2, 0.18, h, 0.18); place(A.metal, CYL, s, px, base + 0.6, 0.36, 1.2, 0.36);
          place(A.metal, BOX, s, px, base + h - 0.2, 1.7, 0.08, 0.08);
          for (const o of [-0.8, 0.8]) { place(A.metal, CYL, s, px + o, base + h - 0.05, 0.06, 0.3, 0.06); place(A.lamp, SPH, s, px + o, base + h + 0.25, 0.48, 0.55, 0.48); }
          place(A.lamp, SPH, s, px, base + h + 0.35, 0.5, 0.6, 0.5);
        } else {
          place(A.metal, CYL, s, px, base + h / 2, 0.22, h, 0.22);
          place(A.metal, BOX, s, px - sd * 1.4, base + h, 2.8, 0.12, 0.14);
          place(warm ? A.lamp : A.lampW, BOX, s, px - sd * 2.6, base + h - 0.1, 0.7, 0.12, 0.35);
        }
        place(A.pool, PLANE, s, px - sd * 2.9, y + 0.11, 11, 11, 1, 0, null, null, -Math.PI / 2);
        place(warm ? A.streak : A.streakW, PLANE, s - 7, px - sd * 2.7, y + 0.115, 1.6, 15, 1, 0, null, null, -Math.PI / 2);
      }
    }

    // ---- buildings
    if (dist === "old" || (dist === "coast")) {
      for (const sd of [-1, 1]) {
        if (dist === "coast" && sd > 0) {   // palms along the seawall
          for (let s = s0 + R() * 8; s < s1; s += 18 + R() * 8) palm(A, s, 10.2 + R() * 0.6, road.y(s) + 0.17, R);
          continue;
        }
        if (dist === "coast") for (let s = s0 + R() * 10; s < s1; s += 26 + R() * 12) palm(A, s, -10 - R() * 0.8, road.y(s) + 0.17, R);
        let s = s0 + R() * 4;
        while (s < s1) {
          const w = 12 + R() * 16, d = 14 + R() * 18, back = (dist === "coast" ? 22 : 13) + R() * (dist === "coast" ? 20 : 6), hgt = dist === "coast" ? 9 + R() * 22 : 14 + R() * (R() < 0.25 ? 70 : 34);
          const sc = Math.min(s1 - 1, s + w / 2); if (sc - w / 2 < s0 - 1) { s += w; continue; }
          const style = dist === "coast" ? (R() < 0.35 ? 2 : 1) : (() => { const q = R(); return q < 0.3 ? 0 : q < 0.62 ? 2 : 1; })(), y0 = road.y(sc) - 0.5, x = sd * (back + d / 2);
          // (style 2 is red brick with fire escapes, like the reel's old town)
          const tint = fallbackCol.setHSL(0.06 + R() * 0.08, 0.08 + R() * 0.1, 0.62 + R() * 0.3).clone();
          const offU = ((R() * 8) | 0) / 8, offV = ((R() * 4) | 0) / 4;
          place(A.fac[style], cellBox(d, hgt, w, 24, 56), sc, x, y0 + hgt / 2, 1, 1, 1, 0, tint, [1, 1, offU, offV]);
          place(A.roof, BOX, sc, x, y0 + hgt + 0.25, d + 0.6, 0.5, w + 0.6);
          if (D > 0 && R() < 0.6) place(A.roof, BOX, sc + (R() - 0.5) * w * 0.4, x + (R() - 0.5) * d * 0.4, y0 + hgt + 1.4, 3 + R() * 3, 2.2, 3 + R() * 3);   // plant room
          if (dist === "old" && back < 21) { place(A.shop, BOX, sc, sd * (back - 0.02), y0 + 1.7, 0.05, 3, w * 0.86, 0, null, [w * 0.86 / 12, 1, 0, 0]);           // shopfronts at street level
            if (R() < 0.7) place(A.awn, BOX, sc, sd * (back - 0.75), y0 + 3.15, 1.5, 0.05, w * 0.7, 0, null, [w * 0.7 / 2, 1, 0, 0], 0, sd * 0.38); }   // striped awnings
          if (dist === "old" && R() < 0.3) signOn(G, sc, sd * (back - 0.3), y0 + 5 + R() * 3, sd, R);
          s += w + 1 + R() * 5;
        }
      }
    }
    if (dist === "harbor") {   // docks: container stacks, warehouses and gantry cranes
      for (const sd of [-1, 1]) {
        let s = s0 + R() * 10;
        while (s < s1 - 6) {
          const kind = R(), x = sd * (18 + R() * 60);
          if (kind < 0.55) { const rows = 1 + ((R() * 4) | 0), cols = 2 + ((R() * 4) | 0), cc = [0xb03a2e, 0x2e6f9e, 0x2f7d4f, 0xc78c24, 0x7c7f86, 0x8a3f6a];
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) place(A.cont, BOX, s + c * 2.7, x, 1.3 + r * 2.6, 6.1, 2.55, 2.45, 0, new THREE.Color(cc[(R() * cc.length) | 0]).multiplyScalar(0.8)); s += cols * 2.7 + 6; }
          else if (kind < 0.85) { const w = 30 + R() * 30, d = 24 + R() * 20, h = 10 + R() * 8; place(A.fac[2], cellBox(d, h, w, 24, 56), s + w / 2, sd * (24 + d / 2 + R() * 30), h / 2, 1, 1, 1, 0, new THREE.Color(0.8, 0.8, 0.82), [1, 1, 0, 0.5]); place(A.roof, BOX, s + w / 2, sd * (24 + d / 2), h + 0.2, d, 0.4, w); s += w + 8; }
          else { crane(A, s, sd * (40 + R() * 30), R); s += 50; }
        }
      }
    }
    // ---- overhead guide signs and roadside signs
    for (const sg of SIGNS) if (sg.s >= s0 && sg.s < s1) gantry(G, A, sg);
    for (let s = Math.ceil(s0 / 600) * 600 + 300; s < s1; s += 600) if (s < FINISH - 100) roadsideSign(G, A, s);
    if (FINISH >= s0 && FINISH < s1 + 40) portal(G, A);

    finishChunk(G, A);
    return G;
  }
  function finishChunk(G, A) {
    const add = (acc, mat, { shadow = false, receive = true } = {}) => { if (acc.empty) return; const m = new THREE.Mesh(acc.geo(), mat); m.castShadow = shadow && HQ; m.receiveShadow = receive && HQ; G.add(m); };
    add(A.road, roadMat); add(A.walk, walkMat); add(A.ground, groundMat); add(A.curb, curbMat); add(A.barrier, barrierMat, { shadow: true }); add(A.deck, deckMat, { shadow: true });
    add(A.dark, darkMat); add(A.soil, soilMat); add(A.metal, metalMat, { shadow: true }); add(A.rail, railMat); add(A.lamp, lampHead, { receive: false }); add(A.lampW, lampWhite, { receive: false });
    add(A.pool, poolMat, { receive: false }); add(A.streak, streakMat, { receive: false }); add(A.streakW, streakWhite, { receive: false }); add(A.crack, crackMat, { receive: false }); add(A.rubble, rubbleMat, { shadow: true });
    add(A.roof, roofMat); add(A.bark, barkMat, { shadow: true }); add(A.frond, frondMat, { shadow: true }); add(A.cont, containerMat, { shadow: true }); add(A.crane, craneMat, { shadow: true }); add(A.red, redBlink, { receive: false });
    add(A.tile, tileMat); add(A.tlamp, tunnelLamp, { receive: false }); add(A.hill, hillMat); add(A.shop, shopMat, { receive: false }); add(A.awn, awnMat); add(A.fire, fireMat, { receive: false });
    A.fac.forEach((acc, i) => add(acc, facades[i], { shadow: i !== 2 }));
  }

  // a fissure across the road: the near slab lifted into a lip, a trench, broken asphalt on the far side
  function fissure(A, g) {
    const s0 = g.s - g.w / 2, R = rng(Math.round(g.s));
    const y = road.y(s0 - 1.5), lift = 0.55 * g.lip, ang = Math.atan2(lift, 3.2);
    place(A.road, BOX, s0 - 1.5, 0, y + lift / 2 - 0.08, 14.6, 0.35, 3.25, 0, null, [1, 0.25], ang);
    place(A.soil, BOX, s0 - 0.05, 0, y - 1.0 + lift * 0.5, 14.6, 2.2, 0.25, 0, null, null, 0.05);
    ribbon(A.dark, s0, g.s + g.w / 2, [[-7.3, -3.5, 0], [7.3, -3.5, 1]], { vScale: 4 });
    for (let k = 0; k < 9; k++) { const x = -6.6 + k * 1.65 + (R() - 0.5) * 0.8; place(A.fire, BOX, g.s + (R() - 0.5) * g.w * 0.6, x, road.y(g.s) - 2.4 + R() * 0.8, 0.9 + R() * 1.2, 0.35, 0.5 + R() * 1.4); }   // a ruptured gas main burning in the trench
    for (const sd of [-1, 1]) wall(A.soil, s0, g.s + g.w / 2, sd * 7.3, 0, -3.5, -sd);
    const se = g.s + g.w / 2; place(A.soil, BOX, se + 0.1, 0, road.y(se) - 1.6, 14.6, 3.2, 0.2);
    for (let k = 0; k < 7; k++) { const x = -6.5 + k * 2.1 + R() * 0.6; place(A.road, BOX, se + 0.5 + R() * 1.4, x, road.y(se) - 0.05 + R() * 0.12, 1.6 + R(), 0.3, 1.1 + R(), (R() - 0.5) * 0.6, null, [0.2, 0.2], (R() - 0.5) * 0.25, (R() - 0.5) * 0.3); }
  }
  function palm(A, s, x, y, R) {
    const h = 7 + R() * 5, lean = (R() - 0.5) * 0.25 + (x > 0 ? 0.12 : -0.12), segs = 7; let px = 0, py = 0;
    for (let k = 0; k < segs; k++) { const t = k / segs, r = 0.24 - t * 0.08, len = h / segs, bend = lean * (1 + t * 1.4);
      place(A.bark, CYL, s, x + px + Math.sin(bend) * len / 2, y + py + Math.cos(bend) * len / 2, r * 2, len * 1.04, r * 2, 0, null, [1, 1], 0, -bend);
      px += Math.sin(bend) * len; py += Math.cos(bend) * len; }
    const top = [x + px, y + py]; const n = 13;
    for (let k = 0; k < n; k++) { const yaw = (k / n) * Math.PI * 2 + R() * 0.3, droop = 0.25 + R() * 0.5, L = 3.6 + R() * 1.4;
      const g = new THREE.PlaneGeometry(1.9, L, 1, 4); g.translate(0, L / 2, 0); const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const v = P.getY(i) / L; P.setZ(i, -v * v * L * 0.55); }
      g.rotateX(-Math.PI / 2 + droop); g.rotateY(yaw); g.computeVertexNormals();
      place(A.frond, g, s, top[0], top[1], 1, 1, 1); }
  }
  function crane(A, s, x, R) {
    const h = 34 + R() * 10;
    for (const dz of [-6, 6]) for (const dx of [-5, 5]) place(A.crane, BOX, s + dz, x + dx, h / 2, 0.9, h, 0.9);
    place(A.crane, BOX, s, x, h, 12, 1.4, 14);
    place(A.crane, BOX, s, x - Math.sign(x) * 22, h + 4, 70, 1.6, 2.2);
    place(A.crane, BOX, s, x, h + 8, 3, 16, 3);
    place(A.red, BOX, s, x, h + 16.4, 0.6, 0.6, 0.6); place(A.red, BOX, s, x - Math.sign(x) * 55, h + 5, 0.5, 0.5, 0.5);
  }
  function signOn(G, s, x, y, sd, R) {
    const name = shopNames[(R() * shopNames.length) | 0], col = neonCols[(R() * neonCols.length) | 0];
    const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: T.litText(name, { color: col }), color: new THREE.Color(1, 1, 1).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })   /* neon, unlit by day */);
    const p = road.point(s, x), h = road.heading(s); m.position.set(p[0], y, p[2]); m.rotation.set(0, -h - sd * Math.PI / 2, 0); m.scale.set(8, 2, 1); G.add(m);
  }
  const SIGNS = [
    { s: 240, lines: ["HARBOR TUNNEL", "Evacuation route  7 km"] },
    { s: 2350, lines: ["SEAWALL DR", "Harbor Tunnel  4.8 km"] },
    { s: 4760, lines: ["HARBOR FWY", "Tunnel  2.4 km"] },
    { s: 6250, lines: ["HARBOR TUNNEL", "950 m  ·  keep moving"] },
  ];
  function gantry(G, A, sg) {
    const s = sg.s, y = road.y(s), el = districtAt(s).id === "harbor" ? 1 : 0.17;
    for (const sd of [-1, 1]) place(A.metal, BOX, s, sd * 8.6, y + el + 3.7, 0.4, 7.4, 0.4);
    place(A.metal, BOX, s, 0, y + el + 7.2, 17.6, 0.3, 0.3); place(A.metal, BOX, s, 0, y + el + 6.2, 17.6, 0.2, 0.2);
    const tex = T.sign(sg.lines, { arrow: "up" });
    const m = new THREE.Mesh(PLANE, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.32, 0.36, 0.34), roughness: 0.5, metalness: 0.1 }));
    const p = road.point(s, 2.4), h = road.heading(s); m.position.set(p[0], y + el + 6.6, p[2]); m.rotation.set(0, -h, 0); m.scale.set(8.4, 3.15, 1); m.translateZ(0.25); G.add(m);
    const back = new THREE.Mesh(PLANE, metalMat); back.position.copy(m.position); back.rotation.set(0, -h + Math.PI, 0); back.scale.copy(m.scale); back.translateZ(-0.04); G.add(back);
  }
  function roadsideSign(G, A, s) {
    const y = road.y(s), x = districtAt(s).id === "coast" ? -9.6 : 9.6, base = y + (districtAt(s).id === "harbor" ? 1 : 0.17);
    if (districtAt(s).id === "harbor") return;
    place(A.metal, CYL, s, x, base + 1.4, 0.1, 2.8, 0.1);
    const tex = T.sign(["EVACUATION", "ROUTE  →"], { w: 512, h: 384, bg: "#1d4f9e" });
    const m = new THREE.Mesh(PLANE, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.3, 0.3, 0.3), roughness: 0.5 }));
    const p = road.point(s, x), h = road.heading(s); m.position.set(p[0], base + 3.1, p[2]); m.rotation.set(0, -h, 0); m.scale.set(1.6, 1.2, 1); m.translateZ(0.06); G.add(m);
  }
  function portal(G, A) {
    const s = FINISH, y = road.y(s);
    place(A.barrier, BOX, s, -13, y + 6, 11.6, 12, 2);   // the portal's two wing walls and the beam over the mouth
    place(A.barrier, BOX, s, 13, y + 6, 11.6, 12, 2);
    place(A.barrier, BOX, s, 0, y + 9.6, 14.6, 4.8, 2);
    const dome = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);   // the headland the tunnel runs under
    place(A.hill, dome, s + 320, 0, y - 4, 300, 90, 230);
    for (const sd of [-1, 1]) place(A.hill, dome, s + 60, sd * 132, y - 6, 110, 48, 120);
    place(A.barrier, BOX, s + 1.2, 0, y + 15, 44, 6, 3);   // the portal's concrete face above the mouth
    for (let k = -5; k <= 5; k++) place(A.tlamp, BOX, s - 1.05, k * 1.25, y + 7.6, 0.6, 0.18, 0.1);
    const tex = T.sign(["HALVERN HARBOR TUNNEL"], { w: 1536, h: 256 });
    const m = new THREE.Mesh(PLANE, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.4, 0.4, 0.4), roughness: 0.5 }));
    const p = road.point(s - 1.1, 0), h = road.heading(s); m.position.set(p[0], y + 9.9, p[2]); m.rotation.set(0, -h, 0); m.scale.set(12, 2, 1); G.add(m);
  }

  function updateChunks(s, budget = 1) {
    const lo = Math.floor((s - BEHIND) / CH), hi = Math.floor((s + AHEAD) / CH);
    for (const [k, g] of chunks) if (k < lo || k > hi + 1) { scene.remove(g); g.traverse((o) => { if (o.geometry && o.geometry !== PLANE && o.geometry !== BOX && o.geometry !== CYL) o.geometry.dispose(); }); chunks.delete(k); }
    let built = 0;
    for (let k = Math.max(0, lo); k <= hi && built < budget; k++) if (!chunks.has(k) && k * CH < FINISH + 400) { const g = buildChunk(k); chunks.set(k, g); scene.add(g); built++; }
    return built;
  }

  // ---------- particles: camera-facing quads drawn in two batches (soft smoke, additive glow) ----------
  function particleSystem(max, { additive = false, tex = T.puff() } = {}) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    const P = new Float32Array(max * 3), S = new Float32Array(max * 2), C = new Float32Array(max * 4);
    const aP = new THREE.InstancedBufferAttribute(P, 3), aS = new THREE.InstancedBufferAttribute(S, 2), aC = new THREE.InstancedBufferAttribute(C, 4);
    aP.setUsage(THREE.DynamicDrawUsage); aS.setUsage(THREE.DynamicDrawUsage); aC.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iP", aP); g.setAttribute("iS", aS); g.setAttribute("iC", aC); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex } }]),
      vertexShader: `attribute vec3 iP; attribute vec2 iS; attribute vec4 iC; varying vec2 vUv; varying vec4 vC;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vC = iC; vec4 mvPosition = modelViewMatrix * vec4(iP, 1.0); float c = cos(iS.y), s = sin(iS.y);
          mvPosition.xy += mat2(c, s, -s, c) * position.xy * iS.x; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC;
        #include <fog_pars_fragment>
        void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a);
          #include <fog_fragment>
        }` });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = additive ? 3 : 2; scene.add(mesh);
    const L = []; // live particles
    const api = {
      mesh, L,
      emit(o) { if (L.length >= max) L.shift(); L.push(o); o.age = 0; return o; },
      update(dt) {
        let n = 0;
        for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.age += dt; if (p.age >= p.life) { L.splice(i, 1); continue; } }
        for (const p of L) { const t = p.age / p.life;
          p.vy -= (p.g || 0) * dt; const dr = Math.pow(p.drag || 1, dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; }
          P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; S[n * 2] = p.s0 + (p.s1 - p.s0) * t; S[n * 2 + 1] = (p.rot || 0) + (p.spin || 0) * p.age;
          const a = p.a * (t < 0.1 ? t / 0.1 : 1) * (1 - t) ** (p.fade || 1.2); C[n * 4] = p.r; C[n * 4 + 1] = p.gc; C[n * 4 + 2] = p.b; C[n * 4 + 3] = a; n++; }
        g.instanceCount = n; for (const [at, k] of [[aP, 3], [aS, 2], [aC, 4]]) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, n * k)); at.needsUpdate = true; }
      },
    };
    return api;
  }
  const MAXP = HQ ? (Tr().fx >= 1 ? 1800 : 1100) : 420;
  const smoke = particleSystem(MAXP, { tex: T.puff() }), glow = particleSystem(Math.round(MAXP * 0.4), { additive: true, tex: T.dot() });
  const R0 = rng(99), rnd = () => R0();
  function dust(x, y, z, n, { size = 3, grow = 3, col = [0.42, 0.38, 0.34], a = 0.55, up = 2, spread = 3, life = 3 } = {}) {
    n = Math.max(1, Math.round(n * fxK())); for (let i = 0; i < n; i++) smoke.emit({ x: x + (rnd() - 0.5) * spread, y: y + rnd() * 0.5, z: z + (rnd() - 0.5) * spread, vx: (rnd() - 0.5) * spread, vy: up * (0.5 + rnd()), vz: (rnd() - 0.5) * spread, drag: 0.5, s0: size * (0.6 + rnd() * 0.6), s1: size * grow, r: col[0], gc: col[1], b: col[2], a, life: life * (0.7 + rnd() * 0.6), rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.4 });
  }
  function sparks(x, y, z, n, { vx = 0, vz = 0 } = {}) {
    n = Math.max(1, Math.round(n * fxK())); for (let i = 0; i < n; i++) glow.emit({ x, y, z, vx: vx + (rnd() - 0.5) * 10, vy: 2 + rnd() * 6, vz: vz + (rnd() - 0.5) * 10, g: 14, drag: 0.6, floor: y - 0.4, s0: 0.22, s1: 0.06, r: 1, gc: 0.55 + rnd() * 0.3, b: 0.2, a: 1.6, life: 0.5 + rnd() * 0.6, fade: 0.8 });
  }

  // rain: thin streaks around the camera (HQ)
  let rain = null;
  if (HQ && false) { const n = Tr().fx >= 1 ? 2600 : 1400, P = new Float32Array(n * 6), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    const R = rng(3); const drops = new Float32Array(n * 3); for (let i = 0; i < n; i++) { drops[i * 3] = (R() - 0.5) * 70; drops[i * 3 + 1] = R() * 34; drops[i * 3 + 2] = (R() - 0.5) * 70; }
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.62, 0.75), transparent: true, opacity: 0.22, depthWrite: false, fog: true }));
    ls.frustumCulled = false; scene.add(ls); rain = { ls, P, drops, n }; }

  // ---------- the player's car and traffic ----------
  const CM = carMaterials(env);
  const kes = kestrel(env, CM, { physical: HQ }); scene.add(kes.group);
  // HQ: rigid-body rubble from Jolt Physics (loads in the background; without it the game looks as before)
  let phys = null, nextCollapse = 2;
  const startPhysics = () => { if (HQ && !window.FAULTLINE_NO_PHYSICS && !phys) createDebris(scene, rubbleGeo, rubbleMat).then((d) => { phys = d; window.__frPhys = d; }).catch((e) => console.warn("Faultline Run: physics failed to load", e)); };
  // HQ: swap the code-built body for the detailed model once it has loaded (the code car stays as the fallback)
  let car3d = null;
  if (HQ && !window.FAULTLINE_CODE_CAR) loadCar(env).then((m) => {
    car3d = m; const keep = new Set(kes.flames);
    for (const ch of kes.body.children) if (!keep.has(ch)) ch.visible = false;
    kes.wheels.visible = false; kes.body.add(m.root);
    kes.flames.forEach((f, i) => { f.rotation.x = Math.PI / 2 - 0.04; f.position.set((i ? 1 : -1) * 0.1, 0.5, 2.6); });
    if (V.warm) V.warm(scene, camera);
  }).catch((e) => console.warn("Faultline Run: car model failed to load, using the built-in car", e)).finally(startPhysics);   // physics loads after the car, so the car shows first
  else startPhysics();
  const shadowBlob = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: T.dot(), color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.scale.set(3.2, 6, 1); scene.add(shadowBlob);
  const beams = new THREE.Mesh(PLANE, glowMat(0xfff0d8, 0.16, T.streak())); beams.rotation.x = -Math.PI / 2; beams.scale.set(7, 30, 1); scene.add(beams);
  const TK = trafficKit(env, CM, { physical: false });
  const carPool = new Map(), freeCars = [];
  const debrisGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, R = rng(4); for (let i = 0; i < P.count; i++) { tmpV.fromBufferAttribute(P, i); const k = 0.7 + R() * 0.5; P.setXYZ(i, tmpV.x * k * 1.2, tmpV.y * k * 0.8, tmpV.z * k); } g.computeVertexNormals(); return g; })();
  const debrisMat = new THREE.MeshStandardMaterial({ map: conc, color: 0x9a948a, roughness: 0.9, flatShading: true });
  const warnMat = new THREE.MeshBasicMaterial({ map: T.dot(), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const riftMat = new THREE.MeshBasicMaterial({ color: 0x030202, polygonOffset: true, polygonOffsetFactor: -2 });
  const hz = new Map();   // hazard -> its meshes

  function vis(o, make) { let m = hz.get(o); if (!m) { m = make(); hz.set(o, m); scene.add(m); } return m; }
  function drop(o) { const m = hz.get(o); if (m) { scene.remove(m); hz.delete(o); } }

  // ---------- frame ----------
  let G_ = null, camYaw = 0, camY = 0, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camInit = false, shake = 0, flash = 0, kick = K.spring(80, 12), tAcc = 0, lastHits = 0;
  const pos = [0, 0, 0];
  function setRun(G) { G_ = G; camInit = false; if (phys) phys.clear(); for (const [o] of hz) drop(o); for (const [o, c] of carPool) { scene.remove(c); freeCars.push(c); } carPool.clear(); for (const [k, g] of chunks) scene.remove(g); chunks.clear(); smoke.L.length = 0; glow.L.length = 0; }
  function prebuild(G) { setRun(G); let n = 0; while (updateChunks(G.car.s, 99) > 0 && n < 20) n++; V.warm(scene, camera); }

  function carPose(G) {
    const c = G.car, h = road.heading(c.s); road.point(c.s, c.x, pos);
    return { x: pos[0], y: pos[1] + 0.1 + c.hop, z: pos[2], yaw: -(h + c.a), h };
  }

  function consume(G) {
    for (const e of G.events.splice(0)) {
      if (phys && (e.type === "crash" || e.type === "debrisLand")) { road.point(e.s, e.x || 0, P3); const h = road.heading(e.s); phys.burst(P3[0], P3[1] + 0.8, P3[2], e.type === "debrisLand" ? 22 : e.big ? 16 : 10, { dirX: Math.sin(h), dirZ: -Math.cos(h), speed: e.type === "debrisLand" ? 4 : 9, up: 5 }); }
      if (e.type === "crash") { road.point(e.s, e.x || 0, P3); sparks(P3[0], P3[1] + 0.6, P3[2], e.big ? 40 : 26); dust(P3[0], P3[1] + 0.3, P3[2], e.big ? 18 : 8, { size: 2, grow: 4, a: 0.5 }); flash = Math.max(flash, e.big ? 0.35 : 0.2); shake = Math.max(shake, e.big ? 1 : 0.6); kick.kick(e.big ? -6 : -4); }
      else if (e.type === "scrape") { const c = G.car; road.point(c.s, c.x + e.side * 1, P3); sparks(P3[0], P3[1] + 0.4, P3[2], 14); }
      else if (e.type === "land") { kick.kick(-Math.min(8, e.hard * 0.9)); shake = Math.max(shake, Math.min(0.8, e.hard / 10)); const c = G.car; road.point(c.s, c.x, P3); dust(P3[0], P3[1], P3[2], 10, { size: 1.6, grow: 3, a: 0.4, up: 1 }); }
      else if (e.type === "debrisLand") { road.point(e.s, e.x, P3); dust(P3[0], P3[1], P3[2], 26, { size: 3, grow: 4.5, spread: 6, a: 0.65, up: 3, life: 4 }); sparks(P3[0], P3[1] + 0.3, P3[2], 12); shake = Math.max(shake, 0.4); }
      else if (e.type === "aftershock") shake = Math.max(shake, 1.2);
      else if (e.type === "topple") { const t = G.H.topples.find((q) => q.s === e.s); if (t) t.vis = true; }
    }
  }

  function update(G, dt) {
    const c = G.car; tAcc += dt; sway.value = tAcc;
    consume(G);
    updateChunks(c.s, 1);
    placeLamps(c.s);
    const P = carPose(G);
    // --- the car: yaw, pitch on slopes, body roll and dive, a little shiver from the quake
    kes.group.position.set(P.x, P.y, P.z);
    const slope = Math.atan(road.slope(c.s)), q = G.shock * (window.ARCADE_CALM ? 0.2 : 1);   // the body only shivers in an aftershock
    kes.group.rotation.set(0, P.yaw - c.slip * 0.6, 0, "YXZ");
    kes.body.rotation.set(-slope + (c.air ? -c.vy * 0.012 : 0) + kick.x * 0.004 + (G.input.brake ? 0.025 : 0) - (c.boosting ? 0.015 : 0), 0, -c.steer * 0.045 * (c.v / VMAX) + Math.sin(tAcc * 9.3) * 0.006 * q, "XYZ");
    kes.body.position.y = Math.sin(tAcc * 11) * 0.015 * q + kick.step(dt) * 0.01;
    kes.wheels.rotation.x = -slope;
    if (car3d) car3d.update(dt, G.state === "run" ? c.v : 0, c.steer, !!G.input.brake);
    if (phys) {
      // a facade gives way beside the road ahead now and then, and its chunks tumble onto the pavement and road
      nextCollapse -= dt; const dd = districtAt(c.s + 80).id;
      if (G.state === "run" && nextCollapse <= 0 && (dd === "old" || dd === "coast")) { nextCollapse = 1.6 + rnd() * 2.2; const sd = dd === "coast" ? -1 : rnd() < 0.5 ? -1 : 1, ss = c.s + 25 + rnd() * 40;
        road.point(ss, sd * (HALF + 9 + rnd() * 4), P3); const h = road.heading(ss), tx = -Math.cos(h) * sd, tz = -Math.sin(h) * sd;
        phys.collapse(P3[0], P3[1] + 10 + rnd() * 12, P3[2], tx, tz, 10 + ((rnd() * 8) | 0));
        dust(P3[0], P3[1] + 8, P3[2], 6, { size: 5, grow: 4, a: 0.35, up: 2, spread: 5, life: 3 }); }
      road.point(c.s + 20, 0, P3); phys.step(dt, P, P3, -road.heading(c.s + 20), Math.atan(road.slope(c.s + 20)));   // the slab sits a little ahead, tilted with the road
    }
    const brakeK = G.input.brake ? 3.2 : 1; CM.tail.color.setRGB(1, 0.05, 0.04).multiplyScalar(2.3 * brakeK);
    for (const f of kes.flames) { f.material.opacity = c.boosting ? 0.75 + Math.sin(tAcc * 60) * 0.2 : 0; f.scale.set(1, 0.8 + Math.random() * 0.5, 1); }
    shadowBlob.position.set(P.x, road.y(c.s) + 0.12, P.z); shadowBlob.rotation.z = P.yaw; shadowBlob.material.opacity = 0.75 / (1 + c.hop * 0.6);
    const fx = Math.sin(-P.yaw) * -1, fz = -Math.cos(P.yaw);   // forward on the ground
    const fwd = tmpV.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    beams.position.set(P.x + fwd.x * 17, road.y(c.s + 17) + 0.13, P.z + fwd.z * 17); beams.rotation.z = P.yaw; void fx; void fz;
    head.position.set(P.x + fwd.x * 3.2, P.y + 0.5, P.z + fwd.z * 3.2); head.target.position.set(P.x + fwd.x * 30, road.y(c.s + 30) - 0.5, P.z + fwd.z * 30);
    // --- spray off the rear tyres on the wet road; dust when the road is dry
    if (G.state === "run" && c.v > 12 && !c.air) {
      const rate = (c.v / VMAX) * (2.2 + c.wet * 3) * fxK() * dt * 60;
      for (let i = 0; i < rate; i++) for (const sd of [-1, 1]) {
        const back = 1.55, wx = P.x + (-fwd.x) * back + Math.cos(P.yaw) * sd * 0.86, wz = P.z + (-fwd.z) * back - Math.sin(P.yaw) * sd * 0.86;
        const out = sd * (0.6 + rnd() * 1.6);   // rooster tails of water thrown back and out from each rear tyre
        smoke.emit({ x: wx, y: road.y(c.s) + 0.2, z: wz, vx: -fwd.x * c.v * 0.32 + Math.cos(P.yaw) * out, vy: 1.0 + rnd() * 1.8, vz: -fwd.z * c.v * 0.32 - Math.sin(P.yaw) * out, drag: 1.4, s0: 0.25, s1: 1.6 + c.wet * 0.8, r: 0.82, gc: 0.83, b: 0.84, a: 0.035 + c.wet * 0.05, life: 0.3 + rnd() * 0.3 });   // fine mist; bigger puffs read as white balls
      }
      if (c.boosting && rnd() < 0.6) glow.emit({ x: P.x - fwd.x * 2.6, y: P.y + 0.38, z: P.z - fwd.z * 2.6, vx: -fwd.x * 8, vy: 0.3, vz: -fwd.z * 8, drag: 0.3, s0: 0.5, s1: 0.1, r: 0.5, gc: 0.7, b: 1, a: 1.2, life: 0.25 });
    }
    // --- fires burning by the kerb in the old town (fixed spots, so they stay put as you pass)
    if (G.state === "run") for (let k = Math.floor((c.s - 30) / 140); k <= Math.floor((c.s + 220) / 140); k++) {
      const fs0 = k * 140 + 40 + ((k * 7919) % 60); if (fs0 < 80 || districtAt(fs0).id !== "old") continue;
      const fsd = (k * 31) % 2 ? 1 : -1; road.point(fs0, fsd * (HALF + 1.6), P3);
      for (let j = 0; j < 2; j++) if (rnd() < 0.9 * fxK() * dt * 60) glow.emit({ x: P3[0] + (rnd() - 0.5) * 3.5, y: P3[1] + 0.4, z: P3[2] + (rnd() - 0.5) * 3.5, vx: (rnd() - 0.5) * 0.8, vy: 2 + rnd() * 2.5, vz: (rnd() - 0.5) * 0.8, drag: 0.6, s0: 2.8, s1: 0.8, r: 1, gc: 0.38 + rnd() * 0.22, b: 0.08, a: 1.5, life: 0.6 + rnd() * 0.6 });
      if (rnd() < 0.45 * fxK() * dt * 60) smoke.emit({ x: P3[0], y: P3[1] + 1.5, z: P3[2], vx: (rnd() - 0.5), vy: 2.5 + rnd() * 2, vz: (rnd() - 0.5), drag: 0.7, s0: 3, s1: 13, r: 0.2, gc: 0.16, b: 0.14, a: 0.55, life: 3.5 + rnd() * 2, rot: rnd() * 6, spin: 0.2 });
    }
    // --- tall dust plumes rising from collapsing buildings beside the road ahead
    if (G.state === "run" && rnd() < 0.9 * fxK() * dt * 60) { const sd = rnd() < 0.5 ? -1 : 1; road.point(c.s + 30 + rnd() * 120, sd * (HALF + 2 + rnd() * 10), P3);
      smoke.emit({ x: P3[0], y: P3[1] + rnd() * 2, z: P3[2], vx: (rnd() - 0.5) * 1.5, vy: 1.2 + rnd() * 2.2, vz: (rnd() - 0.5) * 1.5, drag: 0.5, s0: 4, s1: 15, r: 0.42, gc: 0.33, b: 0.23, a: 0.34, life: 4 + rnd() * 2, rot: rnd() * 6, spin: 0.15 }); }
    // --- the quake front behind you: a wall of dust where the road is falling away
    const fs = G.front.s;
    if (fs > -40 && c.s - fs < 420) { const n = Math.ceil(3 * fxK() * dt * 60); for (let i = 0; i < n; i++) { road.point(fs - rnd() * 8, (rnd() - 0.5) * 30, P3); smoke.emit({ x: P3[0], y: P3[1] - 1, z: P3[2], vx: (rnd() - 0.5) * 3, vy: 3 + rnd() * 6, vz: (rnd() - 0.5) * 3, drag: 0.6, s0: 5, s1: 16, r: 0.34, gc: 0.3, b: 0.27, a: 0.6, life: 3.5, rot: rnd() * 6, spin: 0.2 }); }
      if (rnd() < 0.5) { road.point(fs, (rnd() - 0.5) * 14, P3); sparks(P3[0], P3[1], P3[2], 2); } }
    // --- hazards
    hazards(G, dt);
    // --- dust rising off the broken roadsides ahead, as the quake shakes the city
    if (G.state === "run" && rnd() < (0.25 + G.quake * 0.6) * fxK() * dt * 60) { const sd = rnd() < 0.5 ? -1 : 1; road.point(c.s + 25 + rnd() * 90, sd * (9 + rnd() * 10), P3);
      for (let i = 0; i < 3; i++) smoke.emit({ x: P3[0] + (rnd() - 0.5) * 4, y: P3[1], z: P3[2] + (rnd() - 0.5) * 4, vx: (rnd() - 0.5) * 1.5, vy: 1 + rnd() * 2.5, vz: (rnd() - 0.5) * 1.5, drag: 0.5, s0: 3, s1: 11, r: 0.62, gc: 0.54, b: 0.43, a: 0.32, life: 3 + rnd() * 2, rot: rnd() * 6, spin: 0.15 }); }
    // --- ocean follows in whole tiles; plumes billow
    ocean.position.x = Math.round(P.x / OCEAN_TILE) * OCEAN_TILE; ocean.position.z = Math.round(P.z / OCEAN_TILE) * OCEAN_TILE;
    waterMat.normalMap.offset.set(tAcc * 0.004, tAcc * 0.007);
    for (const pl of plumes) for (const m of pl.children) { if (m.userData.t === undefined) { m.material.opacity = 0.7 + Math.sin(tAcc * 9 + pl.position.x) * 0.25; continue; } m.position.y += dt * 2; if (m.position.y > 190) m.position.y = 10; m.lookAt(camera.position.x, m.getWorldPosition(tmpV).y, camera.position.z); }
    smoke.update(dt); glow.update(dt);
    // --- rain
    if (rain) { const { P: RP, drops, n } = rain, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      for (let i = 0; i < n; i++) { let y = drops[i * 3 + 1] - dt * 26; if (y < -4) y += 38; drops[i * 3 + 1] = y; const x = cx + ((drops[i * 3] - cx * 0.0) % 70), z = cz + drops[i * 3 + 2];
        RP[i * 6] = x; RP[i * 6 + 1] = cy + y - 6; RP[i * 6 + 2] = z; RP[i * 6 + 3] = x + 0.08; RP[i * 6 + 4] = cy + y - 6 + 0.9; RP[i * 6 + 5] = z + 0.1; }
      rain.ls.geometry.attributes.position.needsUpdate = true; }
    // --- sun and its shadow box follow the car
    sunL.position.set(P.x + SUN.x * 90, P.y + SUN.y * 90 + 20, P.z + SUN.z * 90); sunL.target.position.set(P.x, P.y, P.z);
    sky.material.uniforms.dust.value = 0.25 + G.quake * 0.4;
    // --- camera
    camera3(G, P, dt);
  }

  function hazards(G, dt) {
    const c = G.car, near = (s) => s > c.s - 60 && s < c.s + 600;
    // traffic
    for (const o of G.H.traffic) {
      if (!near(o.s)) { const m = carPool.get(o); if (m) { scene.remove(m); carPool.delete(o); freeCars.push(m); } continue; }
      let m = carPool.get(o);
      if (!m) { const i = freeCars.findIndex((f) => f.userData.kind === o.kind && f.userData.col === o.col); m = i >= 0 ? freeCars.splice(i, 1)[0] : TK.make(o.kind, o.col); carPool.set(o, m); scene.add(m); }
      road.point(o.s, o.x + o.dx, pos); m.position.set(pos[0], pos[1] + 0.1, pos[2]); m.rotation.set(-Math.atan(road.slope(o.s)), -road.heading(o.s) + o.yaw, 0, "YXZ");
      const blink = Math.sin(tAcc * 7) > 0; for (const a of m.userData.hz) a.visible = o.stalled && blink; m.userData.hl.visible = true;
    }
    // falling rubble
    for (const d of G.H.debris) {
      if (!near(d.s) || d.state === 0) { if (hz.has(d)) drop(d); continue; }
      const g = vis(d, () => { const gr = new THREE.Group(), R = rng(d.seed); const rock = new THREE.Mesh(debrisGeo, debrisMat); rock.scale.setScalar(d.r * 1.25); rock.castShadow = true; gr.add(rock);
        for (let k = 0; k < 4; k++) { const r2 = new THREE.Mesh(debrisGeo, debrisMat); r2.scale.setScalar(d.r * (0.3 + R() * 0.35)); r2.position.set((R() - 0.5) * d.r * 2.4, 0, (R() - 0.5) * d.r * 2.4); r2.visible = false; gr.add(r2); }
        const w = new THREE.Mesh(PLANE, warnMat.clone()); w.rotation.x = -Math.PI / 2; gr.add(w); gr.userData.w = w; return gr; });
      road.point(d.s, d.x, pos); g.position.set(pos[0], pos[1], pos[2]);
      const rock = g.children[0]; rock.position.y = d.y + d.r * 0.6; rock.rotation.set(d.t * 3, d.t * 2, 0);
      g.userData.w.position.y = 0.13 - d.y * 0; g.userData.w.scale.setScalar(d.r * 2.6 * (d.state === 1 ? 0.4 + 0.6 * (1 - d.y / 30) : 1.1)); g.userData.w.material.opacity = d.state === 1 ? 0.65 : 0.4;
      if (d.state === 1 && rnd() < 0.5) smoke.emit({ x: pos[0], y: pos[1] + d.y + d.r, z: pos[2], vx: 0, vy: 1, vz: 0, drag: 0.5, s0: d.r, s1: d.r * 3, r: 0.5, gc: 0.46, b: 0.42, a: 0.35, life: 1.6 });
      if (d.state === 2) for (let k = 1; k < g.children.length - 1; k++) g.children[k].visible = true;
    }
    // rifts: a dark split that widens, with broken slabs tipped up along it
    for (const r of G.H.rifts) {
      if (!near(r.s) || r.open <= 0) { if (hz.has(r)) drop(r); continue; }
      const g = vis(r, () => { const gr = new THREE.Group(), R = rng(r.seed), W = r.x1 - r.x0, pts = [];
        for (let k = 0; k <= 12; k++) pts.push(new THREE.Vector2(-W / 2 + (k / 12) * W, -r.len * 0.12 * (0.4 + R())));
        for (let k = 12; k >= 0; k--) pts.push(new THREE.Vector2(-W / 2 + (k / 12) * W, r.len * 0.12 * (0.4 + R())));
        const shapeG = new THREE.ShapeGeometry(new THREE.Shape(pts)), sh = new THREE.Mesh(shapeG, riftMat); sh.rotation.x = -Math.PI / 2; gr.add(sh); gr.userData.sh = sh;
        const gl = new THREE.Mesh(shapeG, fireMat); gl.rotation.x = -Math.PI / 2; gl.scale.set(0.82, 0.35, 1); gl.position.y = 0.01; sh.add(gl); gl.rotation.x = 0; gl.position.z = 0.01;
        for (let k = 0; k < 6; k++) { const sl = new THREE.Mesh(BOX, roadMat); const side = k % 2 ? 1 : -1; sl.scale.set(W / 3 * (0.7 + R() * 0.4), 0.3, 1.5 + R()); sl.position.set(-W / 2 + ((k >> 1) + 0.5) * W / 3, 0.1, side * r.len * 0.18); sl.rotation.set(side * (0.15 + R() * 0.2), (R() - 0.5) * 0.3, (R() - 0.5) * 0.2); sl.castShadow = true; gr.add(sl); }
        return gr; });
      road.point(r.s, (r.x0 + r.x1) / 2, pos); g.position.set(pos[0], pos[1] + 0.12, pos[2]); g.rotation.y = -road.heading(r.s);
      const o = r.open; g.userData.sh.scale.set(1, 1, 1); g.userData.sh.scale.y = o; for (let k = 1; k < g.children.length; k++) g.children[k].position.y = 0.1 * o;
      if (o < 1 && rnd() < 0.4) { road.point(r.s, r.x0 + rnd() * (r.x1 - r.x0), P3); dust(P3[0], P3[1], P3[2], 1, { size: 1.5, grow: 3, a: 0.4 }); }
    }
    // fire and smoke out of the fissures, so they read from far away
    for (const g of G.H.gaps) {
      const ahead = g.s - c.s; if (ahead < -30 || ahead > 320) continue;
      const n = Math.ceil(2.5 * fxK() * dt * 60);
      for (let i = 0; i < n; i++) { road.point(g.s + (rnd() - 0.5) * g.w * 0.5, (rnd() - 0.5) * 14, P3);
        glow.emit({ x: P3[0], y: P3[1] - 1.2, z: P3[2], vx: (rnd() - 0.5) * 0.8, vy: 2.5 + rnd() * 3, vz: (rnd() - 0.5) * 0.8, drag: 0.7, s0: 1.4 + rnd(), s1: 0.3, r: 1, gc: 0.42 + rnd() * 0.2, b: 0.1, a: 1.1, life: 0.9 + rnd() * 0.5, fade: 0.9 });
        if (rnd() < 0.35) smoke.emit({ x: P3[0], y: P3[1] + 1.5, z: P3[2], vx: (rnd() - 0.5), vy: 2 + rnd() * 2, vz: (rnd() - 0.5), drag: 0.6, s0: 2, s1: 7, r: 0.16, gc: 0.14, b: 0.13, a: 0.45, life: 3.2, rot: rnd() * 6, spin: 0.3 }); }
    }
    for (const r of G.H.rifts) {
      const ahead = r.s - c.s; if (ahead < -20 || ahead > 260 || r.open < 0.3) continue;
      if (rnd() < 1.2 * fxK() * dt * 60) { road.point(r.s + (rnd() - 0.5) * r.len * 0.15, r.x0 + rnd() * (r.x1 - r.x0), P3);
        glow.emit({ x: P3[0], y: P3[1], z: P3[2], vx: 0, vy: 2 + rnd() * 2, vz: 0, drag: 0.7, s0: 1 + rnd() * 0.6, s1: 0.2, r: 1, gc: 0.45, b: 0.1, a: 1, life: 0.7 + rnd() * 0.4, fade: 0.9 });
        if (rnd() < 0.4) smoke.emit({ x: P3[0], y: P3[1] + 1, z: P3[2], vx: 0, vy: 2, vz: 0, drag: 0.6, s0: 1.5, s1: 5, r: 0.18, gc: 0.16, b: 0.15, a: 0.4, life: 2.5, rot: rnd() * 6 }); }
    }
    // fallen street lamps and palms
    for (const p of G.H.posts) {
      if (!near(p.s) || p.fall <= 0) { if (hz.has(p)) drop(p); continue; }
      const g = vis(p, () => { const gr = new THREE.Group(), L = p.reach + 1.5, piv = new THREE.Group(); gr.add(piv);
        if (p.kind === "lamp") { const pole = new THREE.Mesh(CYL, metalMat); pole.scale.set(0.34, L, 0.34); pole.position.y = L / 2; pole.castShadow = true; piv.add(pole); const hd = new THREE.Mesh(BOX, lampHead); hd.scale.set(0.7, 0.14, 0.35); hd.position.y = L; piv.add(hd); }
        else { const tr = new THREE.Mesh(CYL, barkMat); tr.scale.set(0.4, L, 0.4); tr.position.y = L / 2; tr.castShadow = true; piv.add(tr);
          for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.6), frondMat); f.position.y = L; f.rotation.set(0.6, (k / 7) * 6.28, 0); f.translateY(1.6); piv.add(f); } }
        gr.userData.piv = piv; return gr; });
      const edge = p.side < 0 ? -HALF - 1.2 : HALF + 1.2; road.point(p.s, edge, pos); g.position.set(pos[0], pos[1] + 0.15, pos[2]); g.rotation.y = -road.heading(p.s);
      const f = p.fall, e = f * f * (3 - 2 * f); g.userData.piv.rotation.z = p.side < 0 ? -e * Math.PI / 2 : e * Math.PI / 2;
      if (f > 0.95 && p.kind === "lamp" && rnd() < 0.08 * dt * 60) { road.point(p.s, p.side < 0 ? p.x1 : p.x0, P3); sparks(P3[0], P3[1] + 0.3, P3[2], 6); }
      if (f > 0.95 && !p.dusted) { p.dusted = 1; road.point(p.s, (p.x0 + p.x1) / 2, P3); dust(P3[0], P3[1], P3[2], 10, { size: 2, grow: 3, spread: 6, a: 0.45 }); sparks(P3[0], P3[1] + 0.2, P3[2], 10); }
    }
    // burst water mains
    for (const w of G.H.geysers) {
      if (!near(w.s) || w.on <= 0) continue;
      road.point(w.s, w.x, P3); const n = Math.ceil(4 * fxK() * dt * 60 * w.on);
      for (let i = 0; i < n; i++) smoke.emit({ x: P3[0] + (rnd() - 0.5) * 0.6, y: P3[1] + 0.2, z: P3[2] + (rnd() - 0.5) * 0.6, vx: (rnd() - 0.5) * 3, vy: 9 + rnd() * 5, vz: (rnd() - 0.5) * 3, g: 9.8, drag: 0.9, floor: P3[1] + 0.1, s0: 0.4, s1: 2.2, r: 0.78, gc: 0.84, b: 0.92, a: 0.38, life: 1.8 });
    }
    // buildings coming down beside the road
    for (const t of G.H.topples) {
      if (!near(t.s) || t.t < 0) { if (hz.has(t)) drop(t); continue; }
      const g = vis(t, () => { const gr = new THREE.Group(), R = rng(t.seed), h = t.crane ? 40 : 30 + R() * 25, w = 14 + R() * 8;
        const m = new THREE.Mesh(t.crane ? BOX : cellBox(w, h, w, 24, 56), t.crane ? craneMat : facades[(R() * 2) | 0]); m.scale.set(t.crane ? 2 : 1, t.crane ? h : 1, t.crane ? 2 : 1); m.position.y = h / 2; m.castShadow = true;
        if (!t.crane) { const col = new Float32Array(m.geometry.attributes.position.count * 3).fill(0.85); m.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); }
        gr.add(m); gr.userData.h = h; return gr; });
      road.point(t.s, t.side * 30, pos); g.position.set(pos[0], pos[1] - Math.min(1, t.t / 5) ** 2 * g.userData.h * 0.7, pos[2]); g.rotation.set(0, -road.heading(t.s), t.side * Math.min(1, t.t / 5) ** 2 * 0.35);
      if (t.t < 6 && rnd() < 0.5) dust(pos[0] + (rnd() - 0.5) * 16, pos[1] + rnd() * 6, pos[2] + (rnd() - 0.5) * 16, 1, { size: 6, grow: 3, a: 0.3, up: 4, spread: 6, life: 4 });
    }
  }

  function camera3(G, P, dt) {
    const c = G.car, sp = c.v / VMAX, calm = window.ARCADE_CALM ? 0.15 : 1, prefShake = window.NAHQ && window.NAHQ.prefs && window.NAHQ.prefs.calm ? 0.3 : 1;
    // the camera swings round after the car (yaw lag) but never falls behind it in distance
    const yawT = P.yaw - c.slip * 0.3; if (!camInit) { camYaw = yawT; camY = P.y + 2.3; camInit = true; }
    let dy = yawT - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camYaw += dy * (1 - Math.exp(-dt * 5));
    const fwd = tmpV.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const dist = 5.4 + sp * 0.7 + (c.boosting ? 0.4 : 0), hgt = 3.0 - sp * 0.2 + (c.air ? 0.4 : 0);
    camY += (Math.max(P.y, road.y(c.s - dist)) + hgt - camY) * (1 - Math.exp(-dt * 7));
    camPos.set(P.x - fwd.x * dist, camY, P.z - fwd.z * dist);
    camLook.set(P.x + fwd.x * 7, P.y + 0.3, P.z + fwd.z * 7);
    shake = Math.max(0, shake - dt * 1.6); flash = Math.max(0, flash - dt * 1.8);
    // a smooth chase camera like the reel: only a slow sway in the steady rumble, a real shake in aftershocks and crashes
    // (the old 20-37 Hz wobble aliased at phone frame rates and made the car look like it was shaking)
    const amp = (0.004 + G.quake * 0.012 + G.shock * 0.06 + shake * 0.2) * calm * prefShake;
    const n1 = Math.sin(tAcc * 7.3) * 0.6 + Math.sin(tAcc * 4.1) * 0.4, n2 = Math.sin(tAcc * 6.1 + 1) * 0.6 + Math.sin(tAcc * 3.7) * 0.4;
    camera.position.set(camPos.x + n1 * amp, camPos.y + n2 * amp, camPos.z);
    camera.lookAt(camLook.x, camLook.y + n2 * amp * 0.5, camLook.z);
    camera.rotateZ(n1 * amp * 0.03);
    const fov = 54 + sp * 10 + (c.boosting ? 6 : 0); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position);
    const pr = V.params; pr.speed.value = HQ ? clamp((c.v - 35) / 55, 0, 1) * (c.boosting ? 1 : 0.5) * calm : 0; pr.flash.value = flash * calm; pr.vig.value = 0.5; pr.exposure.value = 0.9; pr.bloomK.value = 0.28; pr.sat.value = 1.14;
  }

  const mBias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), mT = new THREE.Vector3(), mD = new THREE.Vector3();
  function mirrorPass(G) {
    if (!mirror || !G) return;
    const r = renderer, sz = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(64, sz.x >> 1), h = Math.max(64, sz.y >> 1);
    if (mirror.rt.width !== w || mirror.rt.height !== h) mirror.rt.setSize(w, h);
    const hy = road.y(G.car.s) + 0.11, mc = mirror.cam;   // reflect the camera about the road's plane
    camera.updateMatrixWorld(); mc.copy(camera); mc.position.set(camera.position.x, 2 * hy - camera.position.y, camera.position.z);
    camera.getWorldDirection(mD); mT.copy(camera.position).add(mD); mT.y = 2 * hy - mT.y; mc.up.set(0, -1, 0); mc.lookAt(mT); mc.updateMatrixWorld(); mc.updateProjectionMatrix();
    mirror.mat.copy(mBias).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    mirror.clip[0].constant = -(hy + 0.05);
    const prevRT = r.getRenderTarget(), prevClip = r.clippingPlanes, au = r.shadowMap.autoUpdate, rv = roadVis(false);
    const oc = car3d && car3d.occ; if (oc) { oc.material.colorWrite = true; oc.material.depthWrite = true; }   // in the reflection the car's underside is a plain dark floor
    r.shadowMap.autoUpdate = false; r.clippingPlanes = mirror.clip; r.setRenderTarget(mirror.rt); r.clear(); r.render(scene, mc);
    if (oc) { oc.material.colorWrite = false; oc.material.depthWrite = false; }
    r.setRenderTarget(prevRT); r.clippingPlanes = prevClip; r.shadowMap.autoUpdate = au; roadVis(rv);
  }
  function roadVis(v) { const was = roadMat.visible; roadMat.visible = v; return was; }   // the road never reflects itself
  function render(G, dt) { if (G) update(G, dt); mirrorPass(G); V.render(scene, camera, dt); V.adapt(dt * 1000); }
  function resize(w, h) { V.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  if (onReady) onReady();
  return { V, scene, camera, setRun, prebuild, render, resize, get chunks() { return chunks.size; }, update, kes, hz };
}
