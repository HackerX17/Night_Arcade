// Night Arcade 3D kit: the shared pieces behind every game's 3D mode.
// Night Arcade HQ: a separate copy of the 3D kit (shared/na3d stays as it is). three r160, imported as 'three' through the page's import map, so a game that already uses three.js shares one copy.
// Lighting from a night HDRI, real planar reflections for wet ground, rain, bloom and a colour grade, neon signs, light cones.
import * as THREE from 'three';
import { Reflector } from './addons/objects/Reflector.js';
import { EffectComposer } from './addons/postprocessing/EffectComposer.js';
import { RenderPass } from './addons/postprocessing/RenderPass.js';
import { ShaderPass } from './addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from './addons/geometries/RoundedBoxGeometry.js';
import { build as buildTex } from './proctex.js';
export { THREE, Reflector, RoundedBoxGeometry };

export const ASSETS = new URL('./', import.meta.url).href;
export const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const Q = new URLSearchParams(location.search);

// Quality tier: phones and tablets start on medium, desktops on high; ?q=high|medium|low overrides.
export const HQ = window.NAHQ || { prefs: { quality: 'auto', fx: 'full', calm: false } };
export function tier() {
  const q = Q.get('q'); if (q === 'high' || q === 'medium' || q === 'low') return q; if (q === 'ultra') return 'high';
  const p = HQ.prefs && HQ.prefs.quality; if (p === 'high' || p === 'medium' || p === 'low') return p; if (p === 'ultra') return 'high';
  if (HQ.autoTier) return HQ.autoTier();
  return TOUCH ? 'medium' : 'high';
}
// Ultra is High plus the costliest extras (ambient occlusion, lens dirt, a sharper bloom). Games only ever see 'high',
// so no game's own choices change; the kit adds the extras on top.
export const ultra = () => Q.get('q') === 'ultra' || (!Q.get('q') && HQ.prefs && HQ.prefs.quality === 'ultra');
// the real clock: the Game speed assist slows the clock the game sees, but frame timing must use real time
export const realNow = () => (HQ.realNow ? HQ.realNow() : performance.now());
export const calm = () => !!window.ARCADE_CALM;
export const fxScale = () => (HQ.prefs && HQ.prefs.fx === 'soft' ? 0.6 : 1);
export const can3D = (renderer) => !!(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);

let seed = 7;
export const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// ---------- textures ----------
const texCache = new Map();
export const pending = { n: 0 };
// Surface textures are made in code (kit/proctex.js): 512 px on desktop, 256 px on touch devices and the Low tier.
export function tex(name, map, { srgb = map === 'diff', repeat = [1, 1] } = {}) {
  const key = `${name}/${map}/${repeat}`;
  if (texCache.has(key)) return texCache.get(key);
  const small = matchMedia('(pointer: coarse)').matches || (HQ.prefs || {}).quality === 'low';
  const set = buildTex(name, small ? 256 : 512);
  const t = new THREE.DataTexture(set[map] || set.diff, set.size, set.size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; texCache.set(key, t); return t;
}
// A made-in-code surface set as a lit material.
export function pbr(name, { repeat = [1, 1], color = 0xffffff, normal = true, roughness = 1, metalness = 0, normalScale = 1, envMapIntensity = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex(name, 'diff', { repeat }), roughnessMap: tex(name, 'rough', { repeat }), color, roughness, metalness, envMapIntensity });
  if (normal) { m.normalMap = tex(name, 'nor', { repeat }); m.normalScale.setScalar(normalScale); }
  return m;
}

// ---------- environment light ----------
// r160 has no scene.environmentIntensity/Rotation, so the HDR pixels are scaled and turned before they are filtered.
const envCache = new Map();
export async function hdri(renderer, file, { intensity = 1 } = {}) { return cityEnv(renderer, { intensity }); }

// A night-city light environment built on the spot (no download): a dusk-violet sky, a glowing horizon,
// a ring of towers with lit windows, neon strips and warm street lights. Used for reflections and soft fill.
export function cityEnv(renderer, { sky = [0.02, 0.01, 0.06], horizon = [0.5, 0.12, 0.45], windows = 1, neon = 1, intensity = 1, seed: s0 = 3 } = {}) {
  const key = JSON.stringify(['city', sky, horizon, windows, neon, intensity, s0]);
  if (envCache.has(key)) return envCache.get(key);
  let s = s0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const S = new THREE.Scene();
  S.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: new THREE.Vector3(...sky).multiplyScalar(intensity) }, b: { value: new THREE.Vector3(...horizon).multiplyScalar(intensity) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // HQ realism pass: a soft glow along the horizon, thin cloud banks lit from below by the city, and a moon, so
    // glossy paint, glass and water reflect a believable night sky rather than a flat gradient
    fragmentShader: `uniform vec3 a, b; varying vec3 vP;
      float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){ vec3 d = normalize(vP); float y = d.y; vec3 c = mix(b, a, smoothstep(-0.05, 0.5, y));
        c += b * 0.6 * exp(-abs(y) * 14.0);
        vec2 cp = d.xz / max(0.08, y + 0.12) * 1.6; float cl = vn(cp) * 0.6 + vn(cp * 2.7 + 3.1) * 0.4;
        c += (b * 0.55 + a * 0.4) * smoothstep(0.5, 0.85, cl) * smoothstep(0.02, 0.15, y) * (1.0 - smoothstep(0.35, 0.8, y));
        float m = smoothstep(0.9985, 0.9993, dot(d, normalize(vec3(-0.45, 0.62, -0.64)))); c += vec3(0.85, 0.9, 1.0) * m * 3.0;
        c = mix(c, a * 0.4 + b * 0.08, smoothstep(0.0, -0.4, y)); gl_FragColor = vec4(c, 1.0); }` })));
  // windows: one canvas of random lit cells shared by every tower
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (r() < 0.32) { g.fillStyle = ['#ffd9a0', '#bfe6ff', '#ffb4e8', '#fff1d0'][Math.floor(r() * 4)]; g.globalAlpha = 0.4 + r() * 0.6; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
  const wt = new THREE.CanvasTexture(cv); wt.colorSpace = THREE.SRGBColorSpace; wt.magFilter = THREE.NearestFilter;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + r() * 0.1, d = 30 + r() * 25, h = 8 + r() * 40, w = 5 + r() * 9;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ map: wt, color: new THREE.Color(1, 1, 1).multiplyScalar(1.6 * windows * intensity) }));
    m.position.set(Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d); m.lookAt(0, h / 2 - 6, 0); S.add(m);
  }
  const strip = (c, k, y, a, len, th) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, th), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k * neon * intensity), side: THREE.DoubleSide }));
    m.position.set(Math.cos(a) * 28, y, Math.sin(a) * 28); m.lookAt(0, y, 0); S.add(m); };
  [[0xff2bd6, 2.4], [0x00e5ff, 2.4], [0xb46bff, 1.8], [0xffd23f, 2.2], [0xff2e4d, 1.8], [0xb6ff00, 1.4]].forEach(([c, k], i) => { for (let j = 0; j < 3; j++) strip(c, k, 2 + r() * 22, r() * 6.28, 6 + r() * 14, 0.4 + r() * 0.8); });   // signs stay, but no longer drown the reflections in colour
  // a ring of street lamps at road height (sodium and white LED) and a dim wet street, the light that real night reflections are made of
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + r() * 0.12, d = 14 + r() * 12, warm = r() < 0.7; const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: (warm ? new THREE.Color(1, 0.62, 0.3) : new THREE.Color(0.85, 0.92, 1)).multiplyScalar(9 * intensity) })); l.position.set(Math.cos(a) * d, 4.5 + r() * 2, Math.sin(a) * d); S.add(l); }
  { const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(...horizon).multiplyScalar(0.04 * intensity).add(new THREE.Color(0.012, 0.011, 0.01)) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -6; S.add(fl); }
  for (let i = 0; i < 14; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(8 * intensity) })); const a = r() * 6.28; l.position.set(Math.cos(a) * 18, 3 + r() * 3, Math.sin(a) * 18); S.add(l); }
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(S, 0.035).texture; pm.dispose();
  S.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); wt.dispose();
  envCache.set(key, env); return env;
}

// ---------- models ----------
// HQ games build every model in code. A game registers its builders with provide({ 'name.glb': () => group }) and
// keeps calling model('name.glb') as before; each call gets a fresh copy.
const builders = new Map(), built = new Map();
export function provide(map) { for (const k in map) builders.set(k, map[k]); }
export async function model(file, { shadows = false } = {}) {
  const key = String(file).split('/').pop();
  const make = builders.get(key) || builders.get(file);
  if (!make) throw new Error('HQ has no built model for ' + key);
  if (!built.has(key)) built.set(key, make());
  const src0 = built.get(key), o = src0.clone(true);
  o.traverse((m) => { if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = shadows; } });
  o.userData.animations = src0.userData.animations || []; return o;
}

// ---------- post-processing: NaN guard, bloom, tone mapping, grade (vignette, violet shadows, grain, flash, speed blur) ----------
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export function post(renderer, scene, camera, { bloom = [0.6, 0.45, 0.86], grade = true, vignette = 0.8, grain = 0.025 } = {}) {
  const T = tier();
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: T === 'high' ? 4 : 0 });
  const composer = new EffectComposer(renderer, rt);
  if (renderer.toneMapping === THREE.ACESFilmicToneMapping) renderer.toneMappingExposure = Math.min(1.05, Math.max(0.95, renderer.toneMappingExposure));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(min(c.rgb, vec3(40.0)), 1.0); }' }));
  const B0 = Math.min(0.5, bloom[0]), TH = Math.max(0.82, bloom[2]);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), B0 * fxScale(), Math.min(0.5, bloom[1]), TH);
  // a game that raises the bloom for a moment (a blast, a win) is held to the same gentle ceiling
  let bStr = B0 * fxScale(); Object.defineProperty(bloomPass, 'strength', { get: () => bStr, set: (v) => { bStr = (calm() ? Math.min(B0, v) : Math.min(0.75, v)) * fxScale(); } });   // calm: no bloom pulses
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  const gradePass = makeGrade({ vignette, grain, lens: T === 'high' });
  gradePass.enabled = grade; composer.addPass(gradePass);
  // edge smoothing where there is no multisampling (medium and low draw without MSAA)
  const aaPass = edgeAA(); aaPass.enabled = T !== 'high'; composer.addPass(aaPass);
  // Ultra: ground-truth ambient occlusion in the corners and under things, loaded only when asked for
  let aoPass = null;
  if (ultra() && !TOUCH) import('./addons/postprocessing/GTAOPass.js').then(({ GTAOPass }) => {
    try {
      aoPass = new GTAOPass(scene, camera, Math.max(2, sw), Math.max(2, sh), undefined, { radius: 0.6, distanceExponent: 1.2, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1 }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
      aoPass.blendIntensity = 0.85; composer.insertPass(aoPass, 1); apply();
    } catch (e) { aoPass = null; }
  }).catch(() => {});
  // the white flash is softened with the Effects setting, and never fills the whole screen
  const fl = gradePass.uniforms.flash; let flV = 0; gradePass.uniforms.flash = { get value() { return flV; }, set value(v) { flV = Math.min(0.55, v) * fxScale() * (calm() ? 0.2 : 1); } };
  // calm motion also steadies the speed blur, so nothing streaks or smears across the screen
  let spV = 0; gradePass.uniforms.speed = { get value() { return spV; }, set value(v) { spV = Math.max(0, +v || 0) * (calm() ? 0.25 : 1) * (fxScale() < 1 ? 0.7 : 1); } };
  // automatic resolution: the game asks for a pixel ratio; HQ draws at that times a scale that drops when frames run
  // slow and climbs back when there is room, so play stays smooth on phones without losing sharpness on desktops
  const lim = { high: [0.7, 1], medium: [0.6, 1], low: [0.5, 0.9] }[T], cap = { high: 2, medium: 1.5, low: 1 }[T];
  let fpsCap = 0;   // the Frame rate setting can hold a game at 30: then 33 ms frames are on target, not slow
  let want = 1, scale = lim[1], slow = 0, fast = 0, lastNow = 0, sw = 1, sh = 1;
  // shedding, after the resolution floor: 1 = reflections at half detail, 2 = reflections off, 3 = bloom off.
  // Only what HQ itself turned off is turned back on, so a game's own choices (reflections off on low quality) stand.
  let shed = 0; const shedOff = new Set(); const SHED_MAX = 2;   // bloom stays on: switching it off and on made the picture pop
  const shedApply = () => {
    for (const m of MIRRORS) {
      if (shed >= 1 && !m.halved) { m.halved = true; m.resize(m.baseScale * 0.5); } else if (shed < 1 && m.halved) { m.halved = false; m.resize(m.baseScale); }
      if (shed >= 2 && m.on && !shedOff.has(m)) { shedOff.add(m); m.on = false; } else if (shed < 2 && shedOff.has(m)) { shedOff.delete(m); m.on = true; }
    }
    if (aoPass) aoPass.enabled = shed < 1;
    if (shed >= 3 && bloomPass.enabled && !shedOff.has(bloomPass)) { shedOff.add(bloomPass); bloomPass.enabled = false; } else if (shed < 3 && shedOff.has(bloomPass)) { shedOff.delete(bloomPass); bloomPass.enabled = true; }
  };
  const rawSetPR = renderer.setPixelRatio.bind(renderer), rawComposerPR = composer.setPixelRatio.bind(composer);
  const apply = () => { const pr = Math.max(0.5, Math.min(want, cap) * scale); rawSetPR(pr); rawComposerPR(pr); composer.setSize(sw, sh);
    aaPass.uniforms.texel.value.set(1 / Math.max(1, sw * pr), 1 / Math.max(1, sh * pr)); aaPass.uniforms.sharp.value = 0; };
  renderer.setPixelRatio = (p) => { want = p || 1; apply(); };
  composer.setPixelRatio = (p) => { want = p || 1; apply(); };
  // after stepping down, wait before stepping back up; if a step up is followed by a step down within 10 s, wait twice as
  // long next time (up to 2 minutes), so the sharpness and reflections don't keep flipping back and forth
  let holdUp = 0, holdMs = 15000, lastUp = -1e9;
  const down = () => { const now = realNow(); if (now - lastUp < 10000) holdMs = Math.min(120000, holdMs * 2); holdUp = now + holdMs; };
  const adapt = () => {
    const now = realNow(), ms = lastNow ? now - lastNow : 16.7; lastNow = now;
    if (ms > 250 || document.hidden || window.__HQ_FIXED_RES) return;          // a pause or a background tab says nothing about speed
    fpsCap = (HQ.prefs && +HQ.prefs.fps) || 0; const slowAt = fpsCap === 30 ? 38 : 20.5, fastAt = fpsCap === 30 ? 34.5 : 17.6;
    if (HQ.frame) HQ.frame(ms);
    if (ms > slowAt) { slow += ms; fast = 0; } else if (ms < fastAt) { fast += ms; slow = Math.max(0, slow - ms * 0.5); }
    if (slow > 1200 && scale > lim[0]) { scale = Math.max(lim[0], scale - 0.1); slow = 0; down(); apply(); }
    else if (slow > 2500 && shed < SHED_MAX) { shed++; slow = 0; down(); shedApply(); }            // at the lowest resolution and still slow: give up the costliest extras, one at a time
    else if (fast > 4000 && shed > 0 && now > holdUp) { shed--; fast = 0; lastUp = now; shedApply(); }            // room again: take them back in reverse order, before sharpness
    else if (fast > 4000 && scale < lim[1] && now > holdUp) { scale = Math.min(lim[1], scale + 0.05); fast = 0; lastUp = now; apply(); }
  };
  // a GPU reset (common on phones that switch apps): stop drawing until the context returns, then carry on
  let lost = false; const cv = renderer.domElement;
  if (cv && cv.addEventListener) {
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    cv.addEventListener('webglcontextrestored', () => { lost = false; apply(); });
  }
  if (HQ.on) HQ.on(() => { bStr = B0 * fxScale(); });
  // safety net: if a driver refuses one of HQ's own screen passes, drop that pass and keep drawing, so a picture
  // extra can never cost the player the game
  let checks = 0;
  const check = () => {
    checks++; const progs = (renderer.info && renderer.info.programs) || [];
    for (const p of progs) {
      if (!p || !p.diagnostics || p.diagnostics.runnable) continue;
      if (p.name === 'HQGrade' && gradePass.enabled) { gradePass.enabled = false; console.info('HQ: colour pass unavailable on this device'); }
      if (p.name === 'HQEdgeAA' && aaPass.enabled) { aaPass.enabled = false; console.info('HQ: edge smoothing unavailable on this device'); }
      // a game's own screen pass (named HQ...) that a driver refuses drops out too, so the picture never goes black
      if (p.name && p.name.indexOf('HQ') === 0) for (const ps of composer.passes) {
        if (ps && ps.enabled && ps !== gradePass && ps !== aaPass && ps.material && ps.material.name === p.name) { ps.enabled = false; console.info('HQ: ' + p.name + ' pass unavailable on this device'); }
      }
    }
  };
  const api = {
    composer, bloom: bloomPass, grade: gradePass, get scale() { return scale; }, get tier() { return T; },
    ao: () => aoPass, aa: aaPass,
    setSize(w, h) { sw = w; sh = h; composer.setSize(w, h); bloomPass.resolution.set(Math.max(1, w / 2), Math.max(1, h / 2)); gradePass.uniforms.res.value.set(w, h); if (aoPass) aoPass.setSize(w, h); apply(); },
    render(dt = 0.016) { if (lost) return; adapt(); gradePass.uniforms.time.value = (gradePass.uniforms.time.value + dt) % 100; composer.render(dt); if (checks < 4) check(); },
  };
  const sz = renderer.getSize(new THREE.Vector2()); sw = sz.x; sh = sz.y; want = renderer.getPixelRatio(); apply(); api.setSize(sz.x, sz.y);
  return api;
}

// the colour grade on its own (vignette, violet shadows, grain, flash, speed blur), for games that already have a composer.
// HQ Engine 2 adds, all built in code: a per-game colour look (lift, gamma, gain, saturation, split toning), lens edge
// fringing, procedural lens dirt that lights up around bright neon (High and Ultra), and colour-vision correction.
// Fringing, dirt and grain are off with Softer effects; fringing and dirt are off with Calm motion.
const CB = {   // daltonisation matrices (column-major), from Machado-2009 simulation and error redistribution
  deut: [1.0, 0.1628, 0.4547, 0.0, 0.7250, -0.6454, 0.0, 0.1122, 1.1907],
  prot: [1.0, 0.4789, 0.5973, 0.0, 0.4769, -0.6887, 0.0, 0.0442, 1.0914],
  trit: [0.7412, 0.0751, 0.0, -0.4072, 0.5852, 0.0, 0.6660, 0.3397, 1.0],
};
// each game's colour look: [lift rgb, gain rgb, saturation, shadow tint rgb, highlight tint rgb]
const LOOKS = {
  'redline-nights': [[0.006, 0.0, 0.016], [1.02, 0.99, 1.04], 1.08, [0.02, 0.0, 0.05], [0.04, 0.02, 0.0]],
  'wakeglow': [[0.0, 0.006, 0.016], [0.99, 1.01, 1.04], 1.06, [0.0, 0.02, 0.05], [0.02, 0.03, 0.0]],
  'iron-sector': [[0.006, 0.004, 0.0], [1.03, 1.0, 0.97], 0.96, [0.0, 0.02, 0.04], [0.05, 0.03, 0.0]],
  'night-reef': [[0.0, 0.008, 0.014], [0.98, 1.02, 1.03], 1.1, [0.0, 0.03, 0.05], [0.02, 0.0, 0.04]],
  'sandblade': [[0.01, 0.004, 0.0], [1.04, 1.0, 0.97], 1.06, [0.03, 0.0, 0.05], [0.05, 0.03, 0.0]],
  'shadow-courier': [[0.0, 0.0, 0.012], [0.98, 1.0, 1.04], 0.92, [0.0, 0.01, 0.05], [0.02, 0.02, 0.0]],
};
const LOOK0 = [[0.004, 0.0, 0.012], [1.01, 0.99, 1.03], 1.05, [0.015, 0.0, 0.04], [0.03, 0.015, 0.0]];
export function makeGrade({ vignette = 0.8, grain = 0.025, lens = false, look = null } = {}) {
  const L = look || LOOKS[HQ.id] || LOOK0;
  const pass = new ShaderPass({
    name: 'HQGrade',
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, speed: { value: 0 }, flash: { value: 0 }, vig: { value: vignette }, grain: { value: grain }, tint: { value: new THREE.Vector3(1, 1, 1) },
      lift: { value: new THREE.Vector3(...L[0]) }, gain: { value: new THREE.Vector3(...L[1]) }, sat: { value: L[2] }, sTint: { value: new THREE.Vector3(...L[3]) }, hTint: { value: new THREE.Vector3(...L[4]) },
      ca: { value: 0 }, dirt: { value: 0 }, grainK: { value: 1 }, cbOn: { value: 0 }, cbM: { value: new THREE.Matrix3() }, film: { value: 0.14 } },
    vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, speed, flash, vig, grain, sat, ca, dirt, grainK, cbOn, film; uniform vec2 res; uniform vec3 tint, lift, gain, sTint, hTint; uniform mat3 cbM; varying vec2 vUv;
      float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
      // film grain: a sin-free hash of the whole pixel, so it never turns into stripes or blocks on phone GPUs
      float gh(vec2 p){ p = mod(p, 512.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float smudge(vec2 uv){ vec2 p = uv * vec2(res.x / res.y, 1.0) * 3.0; float n = vn(p) * 0.55 + vn(p * 2.3 + 7.1) * 0.3 + vn(p * 6.1 - 3.7) * 0.15; float spots = smoothstep(0.78, 0.95, vn(p * 4.7 + 19.0)); return smoothstep(0.45, 0.9, n) * 0.7 + spots * 0.5; }
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 col;
        if (speed > 0.001) { col = vec3(0.0); for (int i = 0; i < 6; i++) { float k = float(i) / 5.0 * speed * r2 * 0.6; col += texture2D(tDiffuse, vUv - d * k).rgb; } col /= 6.0; }
        else if (ca > 0.0) { vec2 o = d * r2 * ca; col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b); }
        else col = texture2D(tDiffuse, vUv).rgb;
        if (dirt > 0.0) { vec3 g = (texture2D(tDiffuse, vUv + vec2(0.06, 0.04)).rgb + texture2D(tDiffuse, vUv - vec2(0.05, 0.06)).rgb + texture2D(tDiffuse, vUv + vec2(-0.07, 0.05)).rgb + texture2D(tDiffuse, vUv + vec2(0.05, -0.07)).rgb) * 0.25;
          float lum = dot(g, vec3(0.299, 0.587, 0.114)); col += g * smudge(vUv) * max(0.0, lum - 0.35) * dirt; }
        col *= tint;
        // colour look: lift and gain, split toning (cool shadows, warm highlights by default), saturation
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = col * gain + lift * (1.0 - col);
        col += sTint * (1.0 - smoothstep(0.0, 0.45, l)) * 0.6 + hTint * smoothstep(0.55, 1.0, l) * 0.6;
        col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, sat);
        vec3 cc = clamp(col, 0.0, 1.0); col = mix(col, cc * cc * (3.0 - 2.0 * cc), film);   // a gentle film S-curve: deeper blacks, rolled-off highlights
        col *= 1.0 - r2 * vig;
        col += (gh(floor(gl_FragCoord.xy) + floor(time * 24.0) * vec2(37.0, 17.0)) - 0.5) * grain * grainK;
        col = mix(col, vec3(1.0), flash);
        if (cbOn > 0.5) col = clamp(cbM * col, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const U = pass.uniforms;
  const sync = () => {
    const P = HQ.prefs || {}, soft = P.fx === 'soft', still = calm();
    // fringing and lens dirt made edges and bright lights look doubled; now a trace of fringing on High only, and dirt on Ultra only
    U.ca.value = lens && !soft && !still ? 0.004 : 0;
    U.dirt.value = lens && ultra() && !soft && !still ? 0.35 : 0;
    U.grainK.value = soft ? 0 : TOUCH ? 0.6 : 1;
    const m = CB[P.cb]; U.cbOn.value = m ? 1 : 0; if (m) U.cbM.value.fromArray(m);
  };
  sync(); if (HQ.on) HQ.on(sync);
  return pass;
}

// colour-vision correction on its own, for games with a composer and grade of their own; it switches itself on and off
export function visionPass() {
  const p = new ShaderPass({ name: 'HQVision', uniforms: { tDiffuse: { value: null }, cbM: { value: new THREE.Matrix3() } }, vertexShader: QUAD_VS,
    fragmentShader: 'uniform sampler2D tDiffuse; uniform mat3 cbM; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(clamp(cbM * c.rgb, 0.0, 1.0), 1.0); }' });
  const sync = () => { const m = CB[(HQ.prefs || {}).cb]; p.enabled = !!m; if (m) p.uniforms.cbM.value.fromArray(m); };
  sync(); if (HQ.on) HQ.on(sync); return p;
}

// edge smoothing for frames drawn without multisampling: finds edges by contrast and blends along them (FXAA-style,
// written for HQ). It only blends along edges; it no longer sharpens.
export function edgeAA() {
  return new ShaderPass({
    name: 'HQEdgeAA',
    uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, sharp: { value: 0 } },
    vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 texel; uniform float sharp; varying vec2 vUv;
      float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main(){
        vec3 cM = texture2D(tDiffuse, vUv).rgb;
        vec3 cN = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb, cS = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 cE = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb, cW = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
        float lM = L(cM), lN = L(cN), lS = L(cS), lE = L(cE), lW = L(cW);
        float lo = min(lM, min(min(lN, lS), min(lE, lW))), hi = max(lM, max(max(lN, lS), max(lE, lW))), range = hi - lo;
        vec3 col = cM;
        if (range > max(0.04, hi * 0.12)) {
          float gx = abs(lE - lW), gy = abs(lN - lS);
          vec2 dir = gx > gy ? vec2(0.0, texel.y) : vec2(texel.x, 0.0);   // blend along the edge, not across it
          vec3 a = texture2D(tDiffuse, vUv + dir * 0.5).rgb, b = texture2D(tDiffuse, vUv - dir * 0.5).rgb;
          vec3 c2 = texture2D(tDiffuse, vUv + dir * 1.5).rgb, d2 = texture2D(tDiffuse, vUv - dir * 1.5).rgb;
          vec3 near = (a + b) * 0.5, far = (a + b + c2 + d2) * 0.25;
          float lf = L(far); col = (lf < lo || lf > hi) ? near : far;
          col = mix(cM, col, clamp(range * 4.0, 0.0, 0.85));
        }
        // no sharpening: on top of film grain and a lowered resolution it made flat areas crawl and shimmer
        gl_FragColor = vec4(max(col, 0.0), 1.0); }`,
  });
}

// ---------- wet ground: a real planar reflection any material can sample ----------
// mirror() renders the scene upside-down into a texture (skipping the ground itself); WET_GLSL gives a shader the sampling code.
const MIRRORS = new Set();   // every live reflection, so the frame guard in post() can lighten them
export function mirror(renderer, { w, d, x = 0, y = 0, z = 0, scale = 0.5, hide = [] }) {
  const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
  const m = new Reflector(new THREE.PlaneGeometry(w, d), { textureWidth: Math.max(64, Math.round(sz.x * scale)), textureHeight: Math.max(64, Math.round(sz.y * scale)), clipBias: 0.003 });
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.material.colorWrite = false; m.material.depthWrite = false; m.renderOrder = -1000; m.frustumCulled = false;
  const rt = m.getRenderTarget(); rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const worldMat = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const uniforms = { tMirror: { value: rt.texture }, uMirrorMat: { value: worldMat }, uMirrorOn: { value: 1 } };
  const before = m.onBeforeRender; let armed = true, once = false;
  m.onBeforeRender = function (r, s, cam, ...rest) {
    if (!uniforms.uMirrorOn.value || (once && !armed)) return;
    armed = false;
    const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
    before.call(this, r, s, cam, ...rest);
    hide.forEach((o, k) => (o.visible = vis[k]));
    worldMat.copy(m.material.uniforms.textureMatrix.value).multiply(inv.copy(m.matrixWorld).invert());
  };
  const api = { mesh: m, uniforms, hide, baseScale: scale, halved: false,
    // games with several render passes per frame call this once per frame, so the reflection renders once
    beginFrame() { once = true; armed = true; },
    resize(s = scale) { if (!api.halved || s !== api.baseScale * 0.5) api.baseScale = s; if (api.halved) s = api.baseScale * 0.5; scale = s; const z2 = renderer.getDrawingBufferSize(new THREE.Vector2()); rt.setSize(Math.max(64, Math.round(z2.x * s)), Math.max(64, Math.round(z2.y * s))); },
    set on(v) { uniforms.uMirrorOn.value = v ? 1 : 0; m.visible = !!v; }, get on() { return !!uniforms.uMirrorOn.value; } };
  MIRRORS.add(api); return api;
}
export const NOISE_GLSL = `float naHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float naNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(naHash(i), naHash(i + vec2(1, 0)), u.x), mix(naHash(i + vec2(0, 1)), naHash(i + vec2(1, 1)), u.x), u.y); }
float naFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * naNoise(p); p *= 2.03; a *= 0.5; } return s; }`;
export const WET_GLSL = `uniform sampler2D tMirror; uniform mat4 uMirrorMat; uniform float uMirrorOn;
vec3 naReflect(vec3 wp, vec2 nudge, float lod){
  if (uMirrorOn < 0.5) return vec3(0.0);
  vec4 mc = uMirrorMat * vec4(wp, 1.0); mc.xy += nudge * mc.w;
  return mc.w > 1e-4 ? clamp(textureProjLod(tMirror, mc, lod).rgb, 0.0, 30.0) : vec3(0.0); }
float naPuddle(vec2 xz, float amt){ return smoothstep(1.0 - amt, 1.0 - amt + 0.07, naFbm(xz * 0.11 + 3.0)); }`;

// Make a standard material wet: darker, glossy, puddles that mirror the street.
export function wetStandard(material, mir, { wet = 0.6, puddles = 0.5, ripple = 1, groundY = null } = {}) {
  material.userData.wet = { wet, puddles };
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey ? material.customProgramCacheKey() : '';
  if (groundY !== null) material.defines = Object.assign({}, material.defines, { NA_GROUND: '' });
  material.customProgramCacheKey = () => 'naWet|' + prevKey + '|' + (groundY !== null);
  material.onBeforeCompile = (sh, rr) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(material, sh, rr);
    Object.assign(sh.uniforms, mir.uniforms, { uWet: { value: wet }, uPuddles: { value: puddles }, uRipple: { value: ripple }, uGroundY: { value: groundY || 0 }, uTimeW: material.userData.timeU || (material.userData.timeU = { value: 0 }) });
    sh.vertexShader = 'varying vec3 vWPw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWPw; uniform float uWet, uPuddles, uRipple, uTimeW, uGroundY;\n' + NOISE_GLSL + '\n' + WET_GLSL + '\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wetMask = 1.0;
        #ifdef NA_GROUND
          vec3 gNw = inverseTransformDirection(normalize(vNormal), viewMatrix);
          wetMask = smoothstep(0.8, 0.95, gNw.y) * (1.0 - smoothstep(0.12, 0.4, abs(vWPw.y - uGroundY)));
        #endif
        float puddle = naPuddle(vWPw.xz, uPuddles) * wetMask;
        roughnessFactor = mix(roughnessFactor, 0.05, max(puddle, uWet * 0.5 * wetMask));`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 1.0 - 0.4 * uWet;')
      .replace('#include <opaque_fragment>', `
        vec3 Vd = normalize(vViewPosition); float fres = pow(1.0 - clamp(dot(normalize(normal), Vd), 0.0, 1.0), 4.0);
        vec2 rip = (vec2(naNoise(vWPw.xz * 2.7 + uTimeW * 0.7), naNoise(vWPw.xz * 2.9 - uTimeW * 0.6)) - 0.5) * 0.03 * uRipple;
        vec3 refl = naReflect(vWPw, normal.xy * (puddle > 0.5 ? 0.01 : 0.04) + rip, mix(4.0, 0.3, max(puddle, uWet * 0.25)));
        float kR = clamp((puddle * 0.95 + uWet * 0.45 * wetMask) * (0.35 + 0.65 * fres), 0.0, 1.0);
        outgoingLight = outgoingLight * (1.0 - 0.6 * kR * uMirrorOn) + refl * kR;   // with the reflection off, puddles keep their colour instead of going dark
        #include <opaque_fragment>`);
  };
  material.needsUpdate = true; return material;
}

// ---------- rain that follows the camera (streaks wrap around a box centred on it) ----------
export function rain(n = 3000, { area = [70, 36, 70], color = 0x9fb4ff, opacity = 0.28, speed = 24, len = 0.8, wind = [0.6, 0.25] } = {}) {
  const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = rand() * area[0], y = rand() * area[1], z = rand() * area[2]; pos.set([x, y, z, x, y, z], i * 6); end[i * 2] = 0; end[i * 2 + 1] = 0.6 + rand() * 0.8; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uArea: { value: new THREE.Vector3(...area) }, uSpeed: { value: speed }, uLen: { value: len }, uWind: { value: new THREE.Vector2(...wind) }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: `attribute float aEnd; uniform float uTime, uSpeed, uLen; uniform vec3 uCam, uArea; uniform vec2 uWind; varying float vA;
      void main(){ vec3 o = uCam - uArea * 0.5; vec3 p = position; p.y -= uTime * uSpeed; vec3 wp = o + mod(p - o, uArea);
        wp += vec3(uWind.x, -1.0, uWind.y) * aEnd * uLen; vA = 1.0 - aEnd * 0.5;
        float dc = length(wp - uCam); vA *= smoothstep(0.5, 3.0, dc) * (1.0 - smoothstep(uArea.x * 0.35, uArea.x * 0.5, dc));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`,
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor * uOpacity * vA, 1.0); }' });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; lines.renderOrder = 5;
  lines.userData.update = (camera, t) => { mat.uniforms.uTime.value = t; mat.uniforms.uCam.value.copy(camera.position); };
  return lines;
}

// ---------- neon sign: glowing tube letters on a dark board ----------
export function neonSign(text, { color = '#ff2bd6', font = '900 120px "Arial Black", Arial, sans-serif', w = 4, h, board = true, glow = 2.6, sub } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font; const tw = g.measureText(text).width;
  c.width = Math.ceil(tw + 160); c.height = sub ? 300 : 220; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (board) { g.fillStyle = 'rgba(8,4,20,0.85)'; g.beginPath(); g.roundRect(10, 10, c.width - 20, c.height - 20, 30); g.fill(); g.lineWidth = 6; g.strokeStyle = color; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1; }
  for (const [blur, lw, a] of [[40, 14, 0.5], [18, 8, 0.8], [0, 3, 1]]) { g.shadowColor = color; g.shadowBlur = blur; g.lineWidth = lw; g.strokeStyle = a < 1 ? color : '#ffffff'; g.globalAlpha = a; g.strokeText(text, c.width / 2, sub ? 120 : c.height / 2); }
  g.globalAlpha = 1; g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.fillText(text, c.width / 2, sub ? 120 : c.height / 2);
  if (sub) { g.font = '700 54px Arial, sans-serif'; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 16; g.fillText(sub, c.width / 2, 235); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }); mat.color.setScalar(glow);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h ?? (w * c.height) / c.width), mat);
}

// ---------- soft light cone (fake volumetric beam) ----------
export function beamMaterial(color = 0xffd8a0, strength = 0.2, len = 6) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: new THREE.Color(color) }, s: { value: strength }, len: { value: len } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; uniform float len; void main(){ vY = -position.y / len; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 col; uniform float s; varying float vY; varying vec3 vN, vV; void main(){ float edge = pow(max(abs(dot(vN, vV)), 1e-4), 1.6); gl_FragColor = vec4(col * s * edge * pow(clamp(1.0 - vY, 0.0, 1.0), 1.4), 1.0); }' });
}
export function beamGeometry(len = 6, rad = 2.2) { const g = new THREE.ConeGeometry(rad, len, 24, 1, true); g.translate(0, -len / 2, 0); return g; }
export function beam(color, len = 6, rad = 2.2, strength = 0.2) { return new THREE.Mesh(beamGeometry(len, rad), beamMaterial(color, strength, len)); }

// ---------- soft round sprite (glow, smoke, steam) ----------
let softTex = null;
export function softTexture() {
  if (softTex) return softTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  softTex = new THREE.CanvasTexture(c); return softTex;
}
// A glow on something that sits on a surface (a mallet on a table, a ball on turf, a tower on a board). A sprite always
// faces the camera, so when the camera looks down at an angle its lower half dips into the surface and is cut off in a
// hard straight line. liftGlow draws it in exactly the same place on screen, at the same size, but pulled toward the
// camera by k times its radius, so the surface under it can no longer cut it. hole (a fraction of its radius) leaves the
// middle out, so the glow rings the object instead of washing over it.
export function liftGlow(sprite, { k = 2, hole = 0 } = {}) {
  const m = sprite.material, prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uLiftK = { value: k }; sh.uniforms.uHole = { value: hole };
    sh.vertexShader = 'uniform float uLiftK;\n' + sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;',
      `if (isPerspectiveMatrix(projectionMatrix)) { float zc = -mvPosition.z, nearP = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
        mvPosition.xyz *= 1.0 - clamp(uLiftK * 0.5 * max(scale.x, scale.y), 0.0, max(0.0, zc - nearP * 1.05)) / max(zc, 1e-3); }
      gl_Position = projectionMatrix * mvPosition;`);
    if (hole > 0) sh.fragmentShader = 'uniform float uHole;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n  diffuseColor.a *= smoothstep(uHole * 0.7, uHole, length(vMapUv - 0.5) * 2.0);');
  };
  m.customProgramCacheKey = () => prevKey + (hole > 0 ? '|liftH' : '|lift');
  m.needsUpdate = true; return sprite;
}
export function glowSprite(color, size = 1, k = 2) { const m = new THREE.SpriteMaterial({ map: softTexture(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const s = new THREE.Sprite(m); s.scale.setScalar(size); return s; }
export function puffs(n, { spread = [1, 2, 1], size = [1, 3], color = 0xffffff, opacity = 0.12, rise = 2.5 } = {}) {
  const grp = new THREE.Group();
  for (let i = 0; i < n; i++) { const m = new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, opacity: opacity * (0.5 + rand()), depthWrite: false });
    const s = new THREE.Sprite(m), k = i / n; s.position.set((rand() - 0.5) * spread[0] * (0.5 + k), k * rise * spread[1], (rand() - 0.5) * spread[2] * (0.5 + k)); const sz = size[0] + (size[1] - size[0]) * k; s.scale.set(sz, sz, 1); m.rotation = rand() * 6.28; grp.add(s); }
  return grp;
}

// ---------- contact shadow ----------
let blobTex = null;
export function blobMaterial(strength = 0.7) {
  if (!blobTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); blobTex = new THREE.CanvasTexture(c); }
  return new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
}
export function blob(w, d, strength = 0.7) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMaterial(strength)); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; return m; }

// Wait until every texture asked for so far has arrived (games call this behind their loading screen).
export function texturesReady(timeout = 8000) { const t0 = performance.now(); return new Promise((res) => { const go = () => (pending.n > 0 && performance.now() - t0 < timeout ? setTimeout(go, 50) : res()); go(); }); }
