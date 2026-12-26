// Night Arcade HQ kit: the shared pieces behind every HQ game. This is a separate copy, so the current games and their
// 3D kit (shared/na3d) never change. three r160 comes from ./three.module.min.js through the page's import map.
//
// What it gives a game:
//   view(opts)      a renderer with its own lean post-processing: the scene is drawn into a half-float buffer, a cheap
//                   blur-chain bloom picks out only what glows, and one final pass does tone mapping (ACES), the colour
//                   grade, vignette, grain, flash and speed blur. Quality tiers change real work (resolution, bloom
//                   depth, anti-aliasing, effect counts), and the resolution adjusts itself to hold the frame rate.
//   env(renderer)   a night-city reflection map built in code (no image files).
//   textures        noise, normal maps, glow, stone, windows: all painted in code.
//   pool / spring   small helpers for effects that never allocate during play.
import * as THREE from "three";
export { THREE };

export const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
export const CALM = () => !!window.ARCADE_CALM;
const Q = new URLSearchParams(location.search);

// the HQ palette (see the art direction): darks are deep blue-black, light comes from things in the world
export const PAL = {
  ink: 0x05060f, night: 0x0a1630, dusk: 0x2a1a4a, slate: 0x141a2e,
  cyan: 0x3ff0ff, magenta: 0xff3fa4, gold: 0xffc94a, coral: 0xff5a5f, mint: 0x6bffb8, moon: 0xeef2ff,
};

// ---------- quality tiers ----------
// fx scales particle counts and optional scenery; minScale/maxScale bound the automatic resolution
export const TIERS = {
  high: { name: "high", dprMax: 2, minScale: 0.7, maxScale: 1, msaa: 4, bloomLevels: 5, fx: 1, speedBlur: true, detail: 2 },
  medium: { name: "medium", dprMax: 1.5, minScale: 0.6, maxScale: 1, msaa: 0, bloomLevels: 4, fx: 0.7, speedBlur: true, detail: 1 },
  low: { name: "low", dprMax: 1, minScale: 0.5, maxScale: 0.9, msaa: 0, bloomLevels: 3, fx: 0.4, speedBlur: false, detail: 0 },
};
const ORDER = ["low", "medium", "high"];
export function startTier() {
  const q = Q.get("q"); if (TIERS[q]) return q;
  try { const s = localStorage.getItem("na.hq.tier"); if (TIERS[s]) return s; } catch (e) { /* storage blocked */ }
  return TOUCH ? "medium" : "high";
}
export const can3D = () => { try { const c = document.createElement("canvas"); return !!c.getContext("webgl2"); } catch (e) { return false; } };

// ---------- the view: renderer + post-processing + automatic resolution ----------
const FS_VS = "varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
function fsTri() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; }

export function view({ parent = document.body, before = null, tier: t0 = startTier(), lockTier = !!Q.get("q"), lockScale = Q.get("res") === "fixed" } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, depth: true, stencil: false, powerPreference: "high-performance" });
  if (!renderer.capabilities.isWebGL2) throw new Error("HQ needs WebGL 2");
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the final pass encodes sRGB itself
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  if (before) before.parentNode.insertBefore(cv, before); else parent.appendChild(cv);

  const tri = fsTri(), ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(tri); quad.frustumCulled = false;
  const qscene = new THREE.Scene(); qscene.add(quad);
  const RT = (w, h, samples = 0, depth = false) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: false, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

  // bloom: a soft-threshold prefilter into half size, then a dual-filter blur chain down and back up (few taps per level)
  const pre = new THREE.ShaderMaterial({ vertexShader: FS_VS, depthTest: false, depthWrite: false,
    uniforms: { src: { value: null }, texel: { value: new THREE.Vector2() }, thr: { value: 1.0 }, knee: { value: 0.6 } },
    fragmentShader: `uniform sampler2D src; uniform vec2 texel; uniform float thr, knee; varying vec2 vUv;
      vec3 pick(vec3 c){ float br = max(c.r, max(c.g, c.b)); float rq = clamp(br - thr + knee, 0.0, 2.0 * knee); rq = rq * rq / (4.0 * knee + 1e-4);
        return c * max(rq, br - thr) / max(br, 1e-4); }
      void main(){ vec2 o = texel * 0.5; vec3 c = texture2D(src, vUv).rgb * 4.0;
        c += texture2D(src, vUv + vec2(-o.x, -o.y)).rgb + texture2D(src, vUv + vec2(o.x, -o.y)).rgb + texture2D(src, vUv + vec2(-o.x, o.y)).rgb + texture2D(src, vUv + vec2(o.x, o.y)).rgb;
        c /= 8.0; c = clamp(c, vec3(0.0), vec3(60.0)); gl_FragColor = vec4(pick(c), 1.0); }` });
  const down = new THREE.ShaderMaterial({ vertexShader: FS_VS, depthTest: false, depthWrite: false,
    uniforms: { src: { value: null }, texel: { value: new THREE.Vector2() } },
    fragmentShader: `uniform sampler2D src; uniform vec2 texel; varying vec2 vUv;
      void main(){ vec2 o = texel; vec3 c = texture2D(src, vUv).rgb * 4.0;
        c += texture2D(src, vUv - o).rgb + texture2D(src, vUv + o).rgb + texture2D(src, vUv + vec2(o.x, -o.y)).rgb + texture2D(src, vUv - vec2(o.x, -o.y)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0); }` });
  const up = new THREE.ShaderMaterial({ vertexShader: FS_VS, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    uniforms: { src: { value: null }, texel: { value: new THREE.Vector2() }, k: { value: 1 } },
    fragmentShader: `uniform sampler2D src; uniform vec2 texel; uniform float k; varying vec2 vUv;
      void main(){ vec2 o = texel; vec3 c = texture2D(src, vUv + vec2(-o.x * 2.0, 0.0)).rgb + texture2D(src, vUv + vec2(o.x * 2.0, 0.0)).rgb
        + texture2D(src, vUv + vec2(0.0, -o.y * 2.0)).rgb + texture2D(src, vUv + vec2(0.0, o.y * 2.0)).rgb;
        c += (texture2D(src, vUv + vec2(-o.x, o.y)).rgb + texture2D(src, vUv + vec2(o.x, o.y)).rgb + texture2D(src, vUv + vec2(-o.x, -o.y)).rgb + texture2D(src, vUv + vec2(o.x, -o.y)).rgb) * 2.0;
        gl_FragColor = vec4(c / 12.0 * k, 1.0); }` });
  // the final pass: bloom + exposure + ACES + grade, written straight to the screen in sRGB
  const fin = new THREE.ShaderMaterial({ vertexShader: FS_VS, depthTest: false, depthWrite: false,
    uniforms: { scene: { value: null }, bloom: { value: null }, bloomK: { value: 0.5 }, exposure: { value: 1.0 }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 },
      vig: { value: 0.5 }, grain: { value: 0.012 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(1, 1, 1) }, speed: { value: 0 }, lift: { value: new THREE.Color(0.006, 0.008, 0.02) },
      sat: { value: 1.0 }, ca: { value: 0 }, dirt: { value: 0 }, grainK: { value: 1 }, cbOn: { value: 0 }, cbM: { value: new THREE.Matrix3() }, film: { value: 0.12 } },
    defines: { SPEEDBLUR: 1 },
    fragmentShader: `uniform sampler2D scene, bloom; uniform float bloomK, exposure, time, vig, grain, flash, speed, sat, ca, dirt, grainK, cbOn, film; uniform mat3 cbM; uniform vec2 res; uniform vec3 flashCol, lift; varying vec2 vUv;
      float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
      float gh(vec2 p){ p = mod(p, 512.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      float smudge(vec2 uv){ vec2 p = uv * vec2(res.x / res.y, 1.0) * 3.0; float n = vn2(p) * 0.55 + vn2(p * 2.3 + 7.1) * 0.3 + vn2(p * 6.1 - 3.7) * 0.15; return smoothstep(0.45, 0.9, n) * 0.7 + smoothstep(0.78, 0.95, vn2(p * 4.7 + 19.0)) * 0.5; }
      vec3 aces(vec3 c){ // the ACES fit three.js uses (RRT + ODT)
        const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        c *= 1.0 / 0.6; c = I * c; vec3 a = c * (c + 0.0245786) - 0.000090537; vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081; c = O * (a / b); return clamp(c, 0.0, 1.0); }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 col;
        #if SPEEDBLUR
        if (speed > 0.001) { col = vec3(0.0); for (int i = 0; i < 5; i++) { float k = float(i) / 4.0 * speed * r2 * 0.5; col += texture2D(scene, vUv - d * k).rgb; } col /= 5.0; } else
        #endif
        if (ca > 0.0) { vec2 o = d * r2 * ca; col = vec3(texture2D(scene, vUv + o).r, texture2D(scene, vUv).g, texture2D(scene, vUv - o).b); }
        else col = texture2D(scene, vUv).rgb;
        vec3 bl = texture2D(bloom, vUv).rgb;
        col += bl * bloomK * (1.0 + dirt * smudge(vUv));   // lens dirt: smudges on the glass light up where the glow is
        col *= exposure; col = aces(col);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, sat);
        col += lift * (1.0 - col);                       // night-blue shadows, never grey
        col *= 1.0 - r2 * vig;
        col = mix(col, flashCol, flash);
        col = srgb(col);
        vec3 cc = clamp(col, 0.0, 1.0); col = mix(col, cc * cc * (3.0 - 2.0 * cc), film);   // a gentle film S-curve: deeper blacks, rolled-off highlights
        col += (gh(floor(gl_FragCoord.xy) + floor(time * 24.0) * vec2(37.0, 17.0)) - 0.5) * grain * grainK;      // grain after encoding, so it reads the same in shadows and lights
        if (cbOn > 0.5) col = clamp(cbM * col, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0); }` });
  // HQ Engine 2 settings: fringing, lens dirt and grain follow Effects and Motion; colour-vision correction
  const CBM = { deut: [1.0, 0.1628, 0.4547, 0.0, 0.7250, -0.6454, 0.0, 0.1122, 1.1907], prot: [1.0, 0.4789, 0.5973, 0.0, 0.4769, -0.6887, 0.0, 0.0442, 1.0914], trit: [0.7412, 0.0751, 0.0, -0.4072, 0.5852, 0.0, 0.6660, 0.3397, 1.0] };
  const syncPrefs = () => {
    const H = window.NAHQ, P = (H && H.prefs) || {}, soft = P.fx === 'soft', still = !!window.ARCADE_CALM;
    fin.uniforms.ca.value = soft || still || T.name !== 'high' ? 0 : 0.004; fin.uniforms.dirt.value = soft || still || T.name !== 'high' ? 0 : 0.35; /* gentler: strong fringing and dirt looked like a glitch */ fin.uniforms.grainK.value = soft ? 0 : 1;
    const m = CBM[P.cb]; fin.uniforms.cbOn.value = m ? 1 : 0; if (m) fin.uniforms.cbM.value.fromArray(m);
  };
  const copyM = new THREE.ShaderMaterial({ vertexShader: FS_VS, depthTest: false, depthWrite: false, uniforms: { src: { value: null } },
    fragmentShader: "uniform sampler2D src; varying vec2 vUv; void main(){ gl_FragColor = texture2D(src, vUv); }" });

  let T = TIERS[t0], cssW = 0, cssH = 0, scale = 1, sceneRT = null, chain = [], pw = 0, ph = 0, dprUsed = 1;
  const params = fin.uniforms;
  function alloc() {
    const dpr = Math.min(devicePixelRatio || 1, T.dprMax); dprUsed = dpr;
    const w = Math.max(2, Math.round(cssW * dpr * scale)), h = Math.max(2, Math.round(cssH * dpr * scale));
    if (w === pw && h === ph && sceneRT && sceneRT.samples === T.msaa && chain.length === T.bloomLevels) return;
    pw = w; ph = h;
    if (sceneRT) sceneRT.dispose(); for (const c of chain) c.dispose(); chain = [];
    sceneRT = RT(w, h, T.msaa, true);
    let cw = w, ch = h; for (let i = 0; i < T.bloomLevels; i++) { cw = Math.max(1, cw >> 1); ch = Math.max(1, ch >> 1); chain.push(RT(cw, ch)); }
    renderer.setPixelRatio(1); renderer.setSize(Math.max(1, Math.round(cssW * dpr)), Math.max(1, Math.round(cssH * dpr)), false);
    params.res.value.set(w, h);
  }
  function setSize(w, h) { if (w === cssW && h === cssH) return; cssW = w; cssH = h; alloc(); }
  function setTier(name) { if (!TIERS[name] || T.name === name) return; T = TIERS[name]; scale = Math.min(scale, T.maxScale); fin.defines.SPEEDBLUR = T.speedBlur ? 1 : 0; fin.needsUpdate = true; pw = 0; alloc(); syncPrefs(); api.onTier && api.onTier(T); try { localStorage.setItem("na.hq.tier", name); } catch (e) { /* storage blocked */ } }
  fin.defines.SPEEDBLUR = T.speedBlur ? 1 : 0;
  syncPrefs(); if (window.NAHQ && window.NAHQ.on) window.NAHQ.on(syncPrefs);

  // automatic resolution. Where the browser can time the GPU (EXT_disjoint_timer_query_webgl2) it goes by how long our own
  // drawing takes; elsewhere by missed frames: frames running well past the quickest recent frame mean the display's
  // refresh is being missed. That way a browser or phone capped at 30 Hz is not mistaken for a slow GPU. The scale steps
  // down when frames run long and back up when there is room; at the floor for long enough it drops a tier (never
  // automatically above where it started).
  const gl = renderer.getContext(); let tq = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let qObj = null, qBusy = false, qOn = false, lost = false;
  // if the graphics driver resets, wait for the context to come back; three.js uploads everything again on the next frame
  cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; qObj = null; qBusy = qOn = false; });
  cv.addEventListener("webglcontextrestored", () => { lost = false; qObj = null; qBusy = false; tq = gl.getExtension("EXT_disjoint_timer_query_webgl2"); pw = 0; alloc(); api.onRestore && api.onRestore(); });
  const auto = { ema: 16.7, gpu: -1, gpuEma: 0, min: 1e9, minPrev: 1e9, minT: 0, t: 0, slow: 0, maxTier: ORDER.indexOf(T.name), log: [], timer: !!tq };
  function pollGpu() {
    if (!tq || !qBusy) return;
    if (!gl.getQueryParameter(qObj, gl.QUERY_RESULT_AVAILABLE)) return;
    const ms = gl.getQueryParameter(qObj, gl.QUERY_RESULT) / 1e6; qBusy = false;
    if (gl.getParameter(tq.GPU_DISJOINT_EXT)) return;
    auto.gpu = ms; auto.gpuEma = auto.gpuEma ? auto.gpuEma + (ms - auto.gpuEma) * 0.15 : ms;
  }
  function adapt(dtMs) {
    if (!(dtMs > 0 && dtMs < 250)) return;
    auto.ema += (dtMs - auto.ema) * 0.08;
    auto.min = Math.min(auto.min, dtMs); auto.minT += dtMs; if (auto.minT > 2500) { auto.minPrev = auto.min; auto.min = 1e9; auto.minT = 0; }
    if (lockScale) return;
    auto.t += dtMs; if (auto.t < 1200) return; auto.t = 0;
    const fmin = Math.min(auto.min, auto.minPrev); let over, under, heavy;
    if (auto.gpu >= 0) { const g = auto.gpuEma; over = g > 13.5; under = g < 8.5; heavy = g > 20; }
    else { const base = Math.max(8, fmin); over = auto.ema > base * 1.22 || auto.ema > 40; under = auto.ema < base * 1.06 && fmin < 18.5; heavy = auto.ema > base * 1.5 || auto.ema > 45; }
    if (over && scale > T.minScale + 0.001) { scale = Math.max(T.minScale, +(scale - 0.1).toFixed(2)); alloc(); auto.log.push(["down", auto.ema | 0, scale]); }
    else if (under && scale < T.maxScale - 0.001) { scale = Math.min(T.maxScale, +(scale + 0.05).toFixed(2)); alloc(); auto.log.push(["up", auto.ema | 0, scale]); }
    if (!lockTier && heavy && scale <= T.minScale + 0.001) { if (++auto.slow >= 3) { auto.slow = 0; const i = ORDER.indexOf(T.name); if (i > 0) { setTier(ORDER[i - 1]); auto.log.push(["tier", auto.ema | 0, T.name]); } } } else auto.slow = 0;
  }

  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qscene, ocam); }
  let time = 0;
  function render(scene, camera, dt = 1 / 60) {
    if (lost || gl.isContextLost()) return;
    time = (time + dt) % 1000; params.time.value = time;
    pollGpu(); qOn = false; if (tq && !qBusy) { qObj = qObj || gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, qObj); qOn = true; }
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    // bloom chain
    pre.uniforms.src.value = sceneRT.texture; pre.uniforms.texel.value.set(1 / pw, 1 / ph); pass(pre, chain[0]);
    for (let i = 1; i < chain.length; i++) { down.uniforms.src.value = chain[i - 1].texture; down.uniforms.texel.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); pass(down, chain[i]); }
    for (let i = chain.length - 1; i > 0; i--) { up.uniforms.src.value = chain[i].texture; up.uniforms.texel.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 1.0; renderer.autoClear = false; pass(up, chain[i - 1]); renderer.autoClear = true; }
    params.scene.value = sceneRT.texture; params.bloom.value = chain[0].texture;
    pass(fin, null);
    if (qOn) { gl.endQuery(tq.TIME_ELAPSED_EXT); qBusy = true; }
  }
  const api = {
    renderer, canvas: cv, params, render, setSize, setTier, adapt, copy: copyM,
    get tier() { return T; }, get scale() { return scale; }, set scale(v) { scale = Math.max(0.3, Math.min(1, v)); alloc(); },
    get size() { return [pw, ph]; }, get dpr() { return dprUsed; }, auto, onTier: null, onRestore: null, get lost() { return lost; }, get lockTier() { return lockTier; }, set lockTier(v) { lockTier = !!v; },
    // compile every shader in a scene ahead of time (behind the countdown), so the first frames never stall
    warm(scene, camera) { try { renderer.compile(scene, camera); } catch (e) { /* older drivers: compiles on first draw instead */ } },
  };
  return api;
}

// ---------- a night-city reflection map, built in code ----------
export function env(renderer, { sky = [0.004, 0.006, 0.02], horizon = [0.09, 0.05, 0.16], windows = 0.9, neon = 0.8, seed: s0 = 5, moon = 1 } = {}) {
  let s = s0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const S = new THREE.Scene();
  S.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: new THREE.Vector3(...sky) }, b: { value: new THREE.Vector3(...horizon) } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 a, b; varying vec3 vP; void main(){ float y = vP.y; vec3 c = mix(b, a, smoothstep(-0.02, 0.45, y)); c = mix(c, a * 0.3, smoothstep(0.0, -0.35, y)); gl_FragColor = vec4(c, 1.0); }" })));
  const wt = windowsTexture(64, 128, { seed: s0, density: 0.32 });
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + r() * 0.1, d = 32 + r() * 25, h = 8 + r() * 40, w = 5 + r() * 9;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ map: wt, color: new THREE.Color(1, 1, 1).multiplyScalar(1.4 * windows) }));
    m.position.set(Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d); m.lookAt(0, h / 2 - 6, 0); S.add(m);
  }
  const strip = (c, k, y, a, len, th) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, th), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k * neon), side: THREE.DoubleSide }));
    m.position.set(Math.cos(a) * 28, y, Math.sin(a) * 28); m.lookAt(0, y, 0); S.add(m); };
  [[PAL.magenta, 3], [PAL.cyan, 3], [0xb46bff, 2.4], [PAL.gold, 2.4]].forEach(([c, k]) => { for (let j = 0; j < 3; j++) strip(c, k, 2 + r() * 22, r() * 6.28, 6 + r() * 14, 0.4 + r() * 0.8); });
  for (let i = 0; i < 12; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(6) })); const a = r() * 6.28; l.position.set(Math.cos(a) * 18, 3 + r() * 3, Math.sin(a) * 18); S.add(l); }
  if (moon) { const m = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.86, 1).multiplyScalar(6 * moon) })); m.position.set(-50, 70, -40); S.add(m); }
  const pm = new THREE.PMREMGenerator(renderer); const tex = pm.fromScene(S, 0.03).texture; pm.dispose();
  S.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); wt.dispose();
  return tex;
}

// ---------- textures painted in code ----------
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tex(c, { srgb = true, repeat = true, mips = true, nearest = false } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = mips; t.anisotropy = 4;
  if (nearest) t.magFilter = THREE.NearestFilter; return t;
}
// tileable value noise in [0,1], summed over octaves
export function noiseField(n, { seed = 1, octaves = 4, base = 4 } = {}) {
  const R = rng(seed), out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const g = base << o, grid = new Float32Array(g * g); for (let i = 0; i < g * g; i++) grid[i] = R();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / n * g, fy = y / n * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
      const a = grid[y0 * g + x0], b = grid[y0 * g + x1], c = grid[y1 * g + x0], d = grid[y1 * g + x1];
      out[y * n + x] += ((a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy) * amp;
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
export function noiseTexture(n = 128, opts = {}) {
  const f = noiseField(n, opts), [c, g] = canvas(n, n), im = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, f[i] * 255)); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return tex(c, { srgb: false });
}
// a tileable normal map from a height field (waves, stone, metal grain)
export function normalTexture(n = 256, { seed = 3, octaves = 5, base = 4, strength = 2, ridge = false } = {}) {
  const f = noiseField(n, { seed, octaves, base }); if (ridge) for (let i = 0; i < f.length; i++) f[i] = 1 - Math.abs(f[i] * 2 - 1);
  const [c, g] = canvas(n, n), im = g.createImageData(n, n), H = (x, y) => f[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength * n / 64, dy = (H(x, y + 1) - H(x, y - 1)) * strength * n / 64, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(c, { srgb: false });
}
// a soft round glow (for sprites and particles)
let glowT = null;
export function glowTexture() {
  if (glowT) return glowT; const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.2, "rgba(255,255,255,.55)"); gr.addColorStop(0.5, "rgba(255,255,255,.14)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (glowT = tex(c, { srgb: false, repeat: false }));
}
// lit windows on a dark facade, with a little variety in warm and cool light and some floors dark
export function windowsTexture(w = 128, h = 256, { seed = 7, density = 0.42, cols = 8, rows = 16, frame = true } = {}) {
  const R = rng(seed), [c, g] = canvas(w, h); g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
  const cw = w / cols, rh = h / rows;
  for (let y = 0; y < rows; y++) { const floorDark = R() < 0.18; for (let x = 0; x < cols; x++) {
    if (floorDark || R() > density) continue; const warm = R() < 0.68;
    g.fillStyle = warm ? ["#ffd49a", "#ffc27a", "#ffe6bf"][Math.floor(R() * 3)] : ["#aee4ff", "#c8d8ff"][Math.floor(R() * 2)];
    g.globalAlpha = 0.35 + R() * 0.65; g.fillRect(x * cw + cw * 0.22, y * rh + rh * 0.18, cw * 0.56, rh * 0.6);
    if (frame && R() < 0.4) { g.globalAlpha *= 0.5; g.fillRect(x * cw + cw * 0.22, y * rh + rh * 0.82, cw * 0.56, rh * 0.06); }
  } }
  g.globalAlpha = 1; return tex(c, { srgb: true });
}
// stone blocks (quays, bridges): albedo with mortar lines and grime; returns { map, rough }
export function stoneTexture(n = 256, { seed = 11, rows = 4, cols = 3, tint = [58, 60, 70] } = {}) {
  const R = rng(seed), f = noiseField(n, { seed, octaves: 5, base: 8 }), [c, g] = canvas(n, n), im = g.createImageData(n, n);
  const bh = n / rows, bw = n / cols;
  for (let y = 0; y < n; y++) { const row = Math.floor(y / bh), off = (row % 2) * bw * 0.5; for (let x = 0; x < n; x++) {
    const bx = ((x + off) % bw), by = y % bh, edge = Math.min(bx, bw - bx, by, bh - by), mortar = edge < 2.2 ? 0.45 : 1;
    const v = (0.6 + f[y * n + x] * 0.7) * mortar, i = (y * n + x) * 4;
    im.data[i] = tint[0] * v; im.data[i + 1] = tint[1] * v; im.data[i + 2] = tint[2] * v; im.data[i + 3] = 255;
  } }
  g.putImageData(im, 0, 0); return tex(c, { srgb: true });
}
// a horizontal gradient strip: 0 at u=0 to 1 at u=1 (falloffs for glows on water and light strips)
export function rampTexture(stops = [[0, 1], [1, 0]]) {
  const [c, g] = canvas(64, 4), gr = g.createLinearGradient(0, 0, 64, 0);
  for (const [p, a] of stops) gr.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
  const t = tex(c, { srgb: false, repeat: false }); t.wrapT = THREE.RepeatWrapping; return t;
}
// a text panel (start gates, signs): drawn once into a texture
export function textTexture(text, { w = 512, h = 128, color = "#3ff0ff", bg = "#05060f", font = '400 84px Audiowide, "Arial Black", sans-serif', glow = 18 } = {}) {
  const [c, g] = canvas(w, h); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = color; g.shadowBlur = glow; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 4); g.shadowBlur = 0; g.fillStyle = "#fff"; g.globalAlpha = 0.85; g.fillText(text, w / 2, h / 2 + 4);
  return tex(c, { srgb: true, repeat: false });
}

// ---------- small helpers ----------
// a critically damped spring for camera kicks and landings (no allocation)
export function spring(k = 60, d = 2 * Math.sqrt(60)) { return { x: 0, v: 0, k, d, step(dt, target = 0) { const a = -this.k * (this.x - target) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }, kick(v) { this.v += v; } }; }
// geometry merge: one geometry from many (same attributes), so a model draws in one call per material
export function merge(geos) {
  const attrs = Object.keys(geos[0].attributes), out = new THREE.BufferGeometry(); let vtot = 0, itot = 0;
  for (const g of geos) { vtot += g.attributes.position.count; itot += g.index ? g.index.count : g.attributes.position.count; }
  for (const a of attrs) { const sz = geos[0].attributes[a].itemSize, arr = new Float32Array(vtot * sz); let o = 0; for (const g of geos) { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; } out.setAttribute(a, new THREE.BufferAttribute(arr, sz)); }
  const idx = new Uint32Array(itot); let io = 0, vo = 0;
  for (const g of geos) { const n = g.attributes.position.count; if (g.index) { const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx[io++] = ia[i] + vo; } else for (let i = 0; i < n; i++) idx[io++] = i + vo; vo += n; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
