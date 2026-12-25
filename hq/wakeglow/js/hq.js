// Wakeglow HQ: the 3D view. Everything here is built in code: the water and its reflections, the boats, the banks, the
// lake, harbour and canal scenery, the sky and every effect. The race itself (rules, boats, rivals, controls) is the same
// game code as Wakeglow; this file only draws it, from the game state the page shares as window.WGS.
//
// Look: deep blue-black water that mirrors the sky, the moon and the lights along the banks; wakes as white foam with a
// thin glowing core in each racer's colour (so stacked wakes can never wash out to white); boats with clear-coat paint.
// Lighting stays in the art direction's range: ACES tone mapping, exposure 1.0, soft bloom on what is lit.
import { THREE, view as makeView, env, PAL, TIERS, startTier, CALM, TOUCH, rng, normalTexture, noiseTexture, glowTexture, windowsTexture, stoneTexture, textTexture, spring, merge } from "../../kit/hq.js?v=e2c0b7a1";

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);

export function attach(S) {
  const sv = S.save || {}, want = TIERS[sv.quality] ? sv.quality : startTier();
  const V = makeView({ before: document.getElementById("c"), tier: want, lockTier: !!TIERS[sv.quality] || !!new URLSearchParams(location.search).get("q") });
  const renderer = V.renderer;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);
  const FOG = new THREE.Color(0x070b1c); scene.fog = new THREE.FogExp2(FOG, 0.0062);
  const add = (o, p = scene) => { p.add(o); return o; };
  const pref = { fx: sv.fx === "soft" ? "soft" : "full", shake: sv.shake !== false };
  const fxK = () => V.tier.fx * (pref.fx === "soft" ? 0.6 : 1) * (CALM() ? 0.35 : 1);

  // light: a cool sky, a moon, and the night-city reflections every shiny surface picks up
  add(new THREE.HemisphereLight(0x6f80ff, 0x07060c, 0.5));
  const moonL = add(new THREE.DirectionalLight(0xc6d6ff, 0.9)); moonL.position.set(-120, 160, -90);
  const MOON = new THREE.Vector3(-0.42, 0.34, -0.84).normalize();
  scene.environment = env(renderer, { sky: [0.004, 0.006, 0.02], horizon: [0.08, 0.045, 0.15], windows: 0.8, neon: 0.7, moon: 1 });

  const G0 = { t: 0, time: { value: 0 } };   // shared clock for shaders
  const T_NRM = normalTexture(256, { seed: 21, octaves: 5, base: 4, strength: 2.4 });
  const T_NOISE = noiseTexture(128, { seed: 9, octaves: 4, base: 4 });
  const T_GLOW = glowTexture();

  // ---------- the sky: gradient, stars, moon and its halo, all in one shader ----------
  const SKY_GLSL = `
    uniform vec3 moonDir;
    vec3 skyCol(vec3 d, float stars) {
      float y = d.y;
      vec3 ink = vec3(0.0016, 0.0022, 0.008), night = vec3(0.004, 0.009, 0.03), dusk = vec3(0.03, 0.014, 0.05);
      vec3 c = mix(dusk, night, smoothstep(0.0, 0.22, y)); c = mix(c, ink, smoothstep(0.2, 0.9, y));
      c = mix(c, vec3(0.012, 0.016, 0.04), smoothstep(0.02, -0.25, y));
      float m = max(dot(d, moonDir), 0.0);
      c += vec3(0.55, 0.62, 0.9) * (pow(m, 18.0) * 0.08 + pow(m, 160.0) * 0.25);
      c += vec3(2.6, 2.75, 3.2) * smoothstep(0.99955, 0.9997, m);
      if (stars > 0.0 && y > 0.02) {
        vec3 q = d * 210.0; vec3 i = floor(q); float h = fract(sin(dot(i, vec3(12.99, 78.23, 37.71))) * 43758.55);
        float s = smoothstep(0.986, 1.0, h) * smoothstep(0.42, 0.05, length(fract(q) - 0.5)) * smoothstep(0.02, 0.25, y);
        c += vec3(0.8, 0.86, 1.0) * s * stars * (0.6 + 0.4 * sin(h * 900.0 + time * (1.0 + h * 2.0)));
      }
      return c;
    }`;
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { moonDir: { value: MOON }, time: G0.time },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: "uniform float time; varying vec3 vD;" + SKY_GLSL + " void main(){ gl_FragColor = vec4(skyCol(normalize(vD), 1.0), 1.0); }" })));
  sky.renderOrder = -10; sky.frustumCulled = false;

  // ---------- courses (one set of scenery per water, kept so switching back is instant) ----------
  const built = new Map(); let cur = null;
  const box = new THREE.BoxGeometry(1, 1, 1);

  function ribbon(C, o0, o1, y0, y1, flat, uvK = 0.25) {   // strip along the course: two offsets (flat) or two heights (a wall)
    const n = C.n, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
    for (let i = 0; i <= n; i++) { const j = i % n, x = C.x[j], z = C.y[j], nx = C.nx[j], nz = C.ny[j], s = (i === n ? C.L : C.s[j]) * uvK;
      if (flat) pos.set([x + nx * o0, y0, z + nz * o0, x + nx * o1, y1, z + nz * o1], i * 6); else pos.set([x + nx * o0, y0, z + nz * o0, x + nx * o0, y1, z + nz * o0], i * 6);
      uv.set([s, 0, s, flat ? Math.abs(o1 - o0) * uvK : (y1 - y0) * uvK], i * 4);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  // top-down maps of the course: where the water is (the land is cut away there) and where the lights are (the water
  // shows them as long reflections)
  function topMaps(C, x0, y0, W, H, N) {
    const mk = () => { const c = document.createElement("canvas"); c.width = c.height = N; return [c, c.getContext("2d")]; };
    const [mc, mg] = mk(), [lc, lg] = mk(), sx = N / W, sy = N / H, P = (x, y) => [(x - x0) * sx, (y - y0) * sy];
    const hw = C.T.w / 2;
    mg.fillStyle = "#000"; mg.fillRect(0, 0, N, N); mg.fillStyle = "#fff"; mg.beginPath();
    for (let i = 0; i <= C.n; i++) { const j = i % C.n, [a, b] = P(C.x[j] - C.nx[j] * (hw + 0.05), C.y[j] - C.ny[j] * (hw + 0.05)); mg[i ? "lineTo" : "moveTo"](a, b); }
    for (let i = C.n; i >= 0; i--) { const j = i % C.n, [a, b] = P(C.x[j] + C.nx[j] * (hw + 0.05), C.y[j] + C.ny[j] * (hw + 0.05)); mg.lineTo(a, b); }
    mg.closePath(); mg.fill("evenodd");
    lg.fillStyle = "#000"; lg.fillRect(0, 0, N, N); lg.globalCompositeOperation = "lighter";
    const col = C.T.col, edge = (o, w, a) => { lg.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`; lg.lineWidth = w * sx; lg.beginPath();
      for (let i = 0; i <= C.n; i++) { const j = i % C.n, [p, q] = P(C.x[j] + C.nx[j] * o, C.y[j] + C.ny[j] * o); lg[i ? "lineTo" : "moveTo"](p, q); } lg.stroke(); };
    for (const s of [-1, 1]) { edge(s * hw, 9, 0.05); edge(s * hw, 4, 0.1); edge(s * hw, 1.4, 0.35); }
    const dot = (x, y, r, c, a) => { const [p, q] = P(x, y), g = lg.createRadialGradient(p, q, 0, p, q, r * sx); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); lg.fillStyle = g; lg.fillRect(p - r * sx, q - r * sx, r * 2 * sx, r * 2 * sx); };
    return { mc, lc, dot };
  }
  function canvasTex(c, srgb = false) { const t = new THREE.CanvasTexture(c); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  // the water: normal-mapped ripples, Fresnel reflection of the sky and moon, the bank lights stretched toward you
  // ripples: up to 24 points along the wakes (x, z, age, strength), shared by every water
  const WK = Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 99, 0)), WKN = { value: 24 };
  function waterMat(C, lightTex, mbox) {
    return new THREE.ShaderMaterial({ fog: false,
      uniforms: { time: G0.time, nrm: { value: T_NRM }, lights: { value: lightTex }, mbox: { value: mbox }, moonDir: { value: MOON }, fogC: { value: FOG }, fogD: { value: scene.fog.density },
        tint: { value: lin(C.T.col, 0.012) }, ripple: { value: 1 }, wk: { value: WK }, wkN: WKN, rim: { value: C.T.venue === "Canals" ? 0.3 : C.T.venue === "Harbour" ? 0.13 : 0.15 } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float time, fogD, ripple, rim; uniform vec4 wk[24]; uniform int wkN; uniform sampler2D nrm, lights; uniform vec4 mbox; uniform vec3 fogC, tint; varying vec3 vW;` + SKY_GLSL + `
        vec3 L(vec2 p){ vec3 c = texture2D(lights, (p - mbox.xy) / mbox.zw).rgb; return c * c * 3.0; }
        void main(){
          vec2 p = vW.xz;
          vec3 a = texture2D(nrm, p * 0.031 + vec2(time * 0.011, time * 0.006)).rgb * 2.0 - 1.0;
          vec3 b = texture2D(nrm, p * 0.083 - vec2(time * 0.017, -time * 0.013)).rgb * 2.0 - 1.0;
          vec2 dn = (a.xy * 0.6 + b.xy * 0.4) * 0.32 * ripple;
          vec2 rp = vec2(0.0);   // rings spreading out from each wake point
          for (int i = 0; i < 24; i++) { if (i >= wkN) break; vec4 w = wk[i]; vec2 d = p - w.xy; float r = length(d) + 1e-3;
            float x = r - (1.0 + w.z * 6.0); float band = exp(-x * x * 0.55); rp += d / r * sin(x * 2.6) * band * w.w * exp(-w.z * 1.1); }
          dn += rp * 0.3 * ripple;
          vec3 n = normalize(vec3(dn.x, 1.0, dn.y));
          vec3 toC = cameraPosition - vW; float dist = length(toC); vec3 v = toC / dist;
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
          vec3 refl = skyCol(r, 0.6);
          float edge = rim * (0.75 + 0.25 * sin(atan(r.z, r.x) * 23.0) * sin(atan(r.z, r.x) * 7.0 + 1.3));
          refl *= mix(0.06, 1.0, smoothstep(edge - 0.02, edge + 0.03, r.y));   // the banks and trees mirrored as dark shapes
          vec2 back = normalize(toC.xz + 1e-4);
          vec2 q = p + dn * 6.0;
          vec3 lt = L(q) * 0.42 + L(q + back * 1.6) * 0.28 + L(q + back * 3.4) * 0.18 + L(q + back * 5.6) * 0.12;
          vec3 col = vec3(0.0025, 0.005, 0.011) + tint;
          col = mix(col, refl, fres) + lt * (0.35 + 0.65 * fres) + vec3(0.010, 0.016, 0.024) * min(length(rp), 1.5);
          col = mix(col, fogC, 1.0 - exp(-fogD * fogD * dist * dist));
          gl_FragColor = vec4(col, 1.0);
        }` });
  }
  // land that cuts itself away where the water is (so banks never leave gaps)
  function cutAway(mat, maskTex, mbox) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.landMask = { value: maskTex }; sh.uniforms.mbox = { value: mbox };
      sh.vertexShader = "varying vec2 vWxz;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n  vWxz = (modelMatrix * vec4(transformed, 1.0)).xz;");
      sh.fragmentShader = "uniform sampler2D landMask; uniform vec4 mbox; varying vec2 vWxz;\n" + sh.fragmentShader.replace("void main() {", "void main() {\n  if (texture2D(landMask, (vWxz - mbox.xy) / mbox.zw).r > 0.5) discard;");
    };
    mat.customProgramCacheKey = () => "cutaway"; return mat;
  }

  // ---------- scenery pieces built in code ----------
  function pineGeo() {
    const parts = [new THREE.CylinderGeometry(0.08, 0.12, 0.5, 6).translate(0, 0.25, 0)];
    [[0.55, 0.55, 0.42], [0.45, 0.5, 0.66], [0.32, 0.42, 0.86]].forEach(([r, h, y]) => parts.push(new THREE.ConeGeometry(r, h, 8, 1).translate(0, y, 0)));
    return merge(parts.map((g) => g.toNonIndexed()).map((g) => { g.deleteAttribute("uv"); return g; }));
  }
  function prismGeo() { const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2); g.translate(0, 0.5, 0); g.scale(1, 1 / 1.5, 1 / 1.732); return g; }   // 1 x 1 x 1, apex up
  function cabinGeo() {
    const body = new THREE.BoxGeometry(1, 0.62, 0.8).translate(0, 0.31, 0).toNonIndexed();
    const roof = prismGeo().scale(1.08, 0.42, 0.96).translate(0, 0.62, 0).toNonIndexed();
    for (const g of [body, roof]) g.deleteAttribute("uv");
    return merge([body, roof]);
  }
  function craneGeo() {
    const p = []; const B = (w, h, d, x, y, z) => p.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed());
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.35, 9, 0.35, sx * 1.6, 4.5, sz * 1.6);
    B(3.6, 0.35, 3.6, 0, 9, 0); B(1.6, 1.4, 1.8, 0, 10, 0); B(16, 0.5, 0.7, 3, 10.9, 0); B(0.3, 3, 0.3, -1.5, 12, 0);
    p.forEach((g) => g.deleteAttribute("uv")); return merge(p);
  }
  function rampGeo(len, w, h) {   // a wedge rising toward the lip (+x), with its top face given chevron UVs
    const L = len / 2, W = w / 2, v = [
      [-L, 0, -W], [L, h, -W], [L, h, W], [-L, 0, W],   // top
      [L, 0, -W], [L, 0, W],                            // lip bottom
    ];
    const tri = [], uv = [], push = (a, b, c, ua, ub, uc) => { tri.push(...v[a], ...v[b], ...v[c]); uv.push(...ua, ...ub, ...uc); };
    push(0, 2, 1, [0, 0], [1, 1], [1, 0]); push(0, 3, 2, [0, 0], [0, 1], [1, 1]);          // top
    push(1, 2, 5, [0, 0], [0, 0], [0, 0]); push(1, 5, 4, [0, 0], [0, 0], [0, 0]);          // lip face
    push(0, 1, 4, [0, 0], [0, 0], [0, 0]); push(3, 5, 2, [0, 0], [0, 0], [0, 0]);          // sides
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  const chevronTex = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#fff";
    for (let k = 0; k < 4; k++) { const x = 20 + k * 60; g.beginPath(); g.moveTo(x, 10); g.lineTo(x + 34, 64); g.lineTo(x, 118); g.lineTo(x + 16, 118); g.lineTo(x + 50, 64); g.lineTo(x + 16, 10); g.closePath(); g.fill(); }
    g.fillRect(244, 0, 12, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const buoyGeo = (() => { const pts = [[0, -0.6], [1.05, -0.6], [1.1, -0.2], [1.0, 0.25], [0.7, 0.75], [0.45, 1.05], [0.25, 1.2], [0, 1.25]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 20), pos = g.attributes.position, c = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), white = y > 0.12 && y < 0.55; c.set(white ? [0.85, 0.86, 0.9] : [0.75, 0.06, 0.08], i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; })();

  function build(C) {
    const T = C.T, hw = T.w / 2, col = T.col, venue = T.venue, R = rng(C.n * 31 + T.w * 7), det = V.tier.detail;
    const root = new THREE.Group(); root.visible = false; scene.add(root);
    const [bx0, by0, bx1, by1] = C.box, M = 70, x0 = bx0 - M, y0 = by0 - M, W = bx1 - bx0 + M * 2, H = by1 - by0 + M * 2, N = det >= 2 ? 1024 : det ? 768 : 512;
    const mbox = new THREE.Vector4(x0, y0, W, H), maps = topMaps(C, x0, y0, W, H, N);
    const sig = lin(col);

    // where lights stand, so the water can show them; filled in as scenery is placed, then turned into a texture
    const lights = [];
    // land
    const groundTex = venue === "Lake" ? null : stoneTexture(256, { seed: 4, rows: venue === "Canals" ? 8 : 2, cols: venue === "Canals" ? 6 : 2, tint: venue === "Canals" ? [52, 50, 58] : [40, 43, 52] });
    if (groundTex) groundTex.repeat.set(W / (venue === "Canals" ? 6 : 14), H / (venue === "Canals" ? 6 : 14));
    const groundM = cutAway(new THREE.MeshStandardMaterial({ color: venue === "Lake" ? 0x0b1410 : 0xffffff, map: groundTex, roughness: venue === "Harbour" ? 0.75 : 0.9, envMapIntensity: 0.25 }), null, mbox);
    const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(W + 900, H + 900, 1, 1), groundM), root); ground.rotation.x = -Math.PI / 2; ground.position.set(x0 + W / 2, 0.9, y0 + H / 2);
    // the ground beyond the course box has no water, so its mask lookups must read land: clamp the mask to its edge
    // (the mask's border is land) and scale its UVs to the plane
    // banks: walls of stone below a stone coping, a thin neon line in the course's colour on top
    const stoneM = new THREE.MeshStandardMaterial({ map: stoneTexture(256, { seed: 13, rows: 4, cols: 3, tint: venue === "Lake" ? [40, 44, 40] : [54, 55, 66] }), roughness: 0.8, envMapIntensity: 0.35, side: THREE.DoubleSide });
    const copeM = new THREE.MeshStandardMaterial({ color: venue === "Lake" ? 0x1d221e : 0x2a2c36, roughness: 0.55, envMapIntensity: 0.6 });
    const neonM = new THREE.MeshBasicMaterial({ color: sig.clone().multiplyScalar(2.4), toneMapped: false });
    for (const s of [-1, 1]) {
      add(new THREE.Mesh(ribbon(C, s * hw, 0, -1.4, 0.9, false, 0.25), stoneM), root);
      add(new THREE.Mesh(ribbon(C, s * (hw - 0.2), s * (hw + 0.7), 0.95, 0.95, true, 0.5), copeM), root);
      add(new THREE.Mesh(ribbon(C, s * (hw - 0.22), s * (hw - 0.07), 0.97, 0.97, true, 0.5), neonM), root);
    }
    // water
    const water = add(new THREE.Mesh(ribbon(C, -hw - 0.3, hw + 0.3, 0, 0, true), null), root);

    // scenery on the land, instanced so each kind draws in one call
    const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const inst = (geo, mat, list) => { if (!list.length) return null; const m = add(new THREE.InstancedMesh(geo, mat, list.length), root);
      list.forEach((o, k) => { Q.setFromAxisAngle(UP, o.r); Mx.compose(P.set(o.x, o.y, o.z), Q, Sc.set(o.sx, o.sy, o.sz)); m.setMatrixAt(k, Mx); if (o.c && m.setColorAt) m.setColorAt(k, o.c); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false; return m; };
    const dry = (x, y, r) => { for (let i = 0; i < C.n; i += 2) { const dx = x - C.x[i], dy = y - C.y[i]; if (dx * dx + dy * dy < r * r) return false; } return true; };
    const glowPts = [];   // lamps drawn as soft sprites in one draw call
    const lamp = (x, y, z, c, s, blink = -1) => glowPts.push({ x, y, z, c, s, blink });

    if (venue === "Lake") {
      const trees = [], cabins = [];
      for (const p of C.props) {
        const k = det >= 2 ? 3 : det ? 2 : 1;
        for (let j = 0; j < k; j++) { const a = R() * TAU, d = j ? 1.5 + R() * 4 : 0, s = (p.s * 1.6 + R() * 1.2) * (0.8 + R() * 0.5);
          if (j && !dry(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, hw + 1.6)) continue;
          trees.push({ x: p.x + Math.cos(a) * d, y: 0.9, z: p.y + Math.sin(a) * d, r: R() * TAU, sx: s * 0.9, sy: s * (1.6 + R() * 0.8), sz: s * 0.9 }); }
        if (p.h > 0.8) { const s = 3.2 + p.lit * 1.5; cabins.push({ x: p.x, y: 0.9, z: p.y, r: -p.a + (R() - 0.5) * 0.6, sx: s, sy: s, sz: s }); lamp(p.x, 2.0, p.y, [255, 194, 122], 3.2); lights.push([p.x, p.y, 5, "255,190,120", 0.55]); }
      }
      inst(pineGeo(), new THREE.MeshStandardMaterial({ color: 0x0e2418, roughness: 0.92, envMapIntensity: 0.5 }), trees);
      inst(cabinGeo(), new THREE.MeshStandardMaterial({ color: 0x2a1d18, roughness: 0.85, emissive: 0xff9a4a, emissiveMap: windowsTexture(64, 64, { seed: 3, cols: 3, rows: 2, density: 0.7 }), emissiveIntensity: 0.9 }), cabins);
      // mist lying on the water and fireflies over the banks
      if (det >= 1) {
        const mistM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { time: G0.time, noise: { value: T_NOISE }, k: { value: det >= 2 ? 0.16 : 0.11 } },
          vertexShader: "varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
          fragmentShader: "uniform float time, k; uniform sampler2D noise; varying vec3 vW; varying vec2 vU; void main(){ float n = texture2D(noise, vW.xz * 0.012 + vec2(time * 0.006, time * 0.004)).r; n *= texture2D(noise, vW.xz * 0.03 - vec2(time * 0.01, 0.0)).r * 1.6; float d = length(cameraPosition - vW); float a = smoothstep(0.35, 0.8, n) * k * smoothstep(6.0, 30.0, d); gl_FragColor = vec4(vec3(0.16, 0.2, 0.34) * a, a); }",
          blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
        for (let l = 0; l < (det >= 2 ? 2 : 1); l++) { const m = add(new THREE.Mesh(ribbon(C, -hw - 6, hw + 6, 1.1 + l * 1.3, 1.1 + l * 1.3, true), mistM), root); m.renderOrder = 6; }
        const nF = det >= 2 ? 260 : 120, fp = new Float32Array(nF * 3), fs = new Float32Array(nF);
        for (let k = 0; k < nF; k++) { const i = Math.floor(R() * C.n), s = R() < 0.5 ? -1 : 1, o = s * (hw + 1 + R() * 12); fp.set([C.x[i] + C.nx[i] * o, 1.4 + R() * 3, C.y[i] + C.ny[i] * o], k * 3); fs[k] = R() * 100; }
        const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.BufferAttribute(fp, 3)); fg.setAttribute("seed", new THREE.BufferAttribute(fs, 1));
        const ff = add(new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { time: G0.time, map: { value: T_GLOW }, px: pxU },
          vertexShader: "attribute float seed; uniform float time, px; varying float vA; void main(){ vec3 p = position + vec3(sin(time * 0.31 + seed) * 1.6, sin(time * 0.7 + seed * 3.0) * 0.5, cos(time * 0.27 + seed * 1.7) * 1.6); vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = smoothstep(0.55, 1.0, sin(time * (0.8 + fract(seed) * 1.4) + seed * 7.0)); gl_PointSize = px * 0.55 / -mv.z; gl_Position = projectionMatrix * mv; }",
          fragmentShader: "uniform sampler2D map; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).r * vA; gl_FragColor = vec4(vec3(1.4, 1.6, 0.6) * a, 1.0); }" })), root);
        ff.frustumCulled = false;
      }
    } else if (venue === "Harbour") {
      const boxes = [], sheds = [], cranes = [], pal = [[150, 40, 34], [30, 88, 104], [24, 40, 82], [176, 98, 28], [70, 76, 86], [118, 30, 64]];
      for (const p of C.props) {
        if (p.h > 0.86) { cranes.push({ x: p.x, y: 0.9, z: p.y, r: -p.a + Math.PI / 2 * (R() < 0.5 ? 1 : -1), sx: 1, sy: 1 + p.lit * 0.4, sz: 1 }); lamp(p.x, 11.8 + p.lit * 4, p.y, [255, 60, 70], 2.4, p.h * 9); continue; }
        if (p.h > 0.45) { const st = 1 + Math.floor(p.lit * 3), r = -p.a + (R() < 0.3 ? Math.PI / 2 : 0); for (let s = 0; s < st; s++) { const c = pal[Math.floor(R() * pal.length)]; boxes.push({ x: p.x, y: 0.9 + 1.3 + s * 2.6, z: p.y, r, sx: 6, sy: 2.55, sz: 2.4, c: new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) }); } }
        else { const h = 4 + p.h * 6; sheds.push({ x: p.x, y: 0.9 + h / 2, z: p.y, r: -p.a, sx: p.s * 1.6, sy: h, sz: p.s }); if (p.lit > 0.6) { lamp(p.x, h + 1.2, p.y, [255, 200, 140], 2.6); lights.push([p.x, p.y, 6, "255,200,140", 0.4]); } }
      }
      inst(box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.6, map: stoneTexture(128, { seed: 31, rows: 1, cols: 10, tint: [210, 210, 210] }) }), boxes);
      inst(box, new THREE.MeshStandardMaterial({ color: 0x3a4050, roughness: 0.7, metalness: 0.2, envMapIntensity: 0.7, emissive: 0xffffff, emissiveMap: windowsTexture(128, 64, { seed: 9, cols: 10, rows: 3, density: 0.25 }), emissiveIntensity: 0.5 }), sheds);
      inst(craneGeo(), new THREE.MeshStandardMaterial({ color: 0x8a6a20, roughness: 0.6, metalness: 0.5, envMapIntensity: 0.7 }), cranes);
      for (let i = 0; i < C.n; i += 9) for (const s of [-1, 1]) { const o = s * (hw + 1.2); lights.push([C.x[i] + C.nx[i] * o, C.y[i] + C.ny[i] * o, 3, "255,170,90", 0.2]); if (i % 18 === 0) lamp(C.x[i] + C.nx[i] * o, 2.4, C.y[i] + C.ny[i] * o, [255, 170, 90], 1.6); }
    } else {   // canals: tall houses with lit windows, lanterns along both quays, and bridges across the water
      const houses = [], roofs = [];
      for (const p of C.props) { const h = 6 + p.h * 12, w = p.s * 1.9, d = p.s * 1.5, r = -p.a; houses.push({ x: p.x, y: 0.9 + h / 2, z: p.y, r, sx: w, sy: h, sz: d }); roofs.push({ x: p.x, y: 0.9 + h, z: p.y, r, sx: w * 1.02, sy: 1.6 + p.lit * 1.6, sz: d * 1.04 });
        if (p.lit > 0.5) lights.push([p.x, p.y, 7, "255,205,140", 0.18]); }
      const win = windowsTexture(128, 256, { seed: 17, cols: 4, rows: 8, density: 0.5 });
      inst(box, new THREE.MeshStandardMaterial({ color: 0x241f2c, roughness: 0.85, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.75 }), houses);
      const roofGeo = prismGeo();
      inst(roofGeo, new THREE.MeshStandardMaterial({ color: 0x15121c, roughness: 0.6, metalness: 0.2 }), roofs);
      const posts = [];
      for (let i = 0; i < C.n; i += 6) for (const s of [-1, 1]) { const o = s * (hw + 1.0), x = C.x[i] + C.nx[i] * o, z = C.y[i] + C.ny[i] * o; posts.push({ x, y: 0.9 + 1.6, z, r: 0, sx: 0.14, sy: 3.2, sz: 0.14 }); lamp(x, 4.3, z, [255, 196, 96], 1.25); lights.push([x, z, 4, "255,196,96", 0.42]); }
      inst(box, new THREE.MeshStandardMaterial({ color: 0x0d0e14, roughness: 0.4, metalness: 0.7 }), posts);
      // bridges: two arches spread around the lap, away from the start and the ramps
      const avoid = [0, ...C.ramps.map((r) => r.i)], picks = [];
      const gap = (a, b) => { const d = Math.abs(a - b) % C.n; return Math.min(d, C.n - d); };
      for (const f of [0.34, 0.71]) { let i = Math.round(f * C.n) % C.n; for (let tries = 0; tries < 30 && avoid.some((a) => gap(i, a) < 14); tries++) i = (i + 5) % C.n; picks.push(i); }
      const bm = new THREE.MeshStandardMaterial({ map: stoneTexture(256, { seed: 29, rows: 6, cols: 4, tint: [70, 66, 72] }), roughness: 0.8 });
      for (const i of picks) {
        const g = add(new THREE.Group(), root); g.position.set(C.x[i], 0, C.y[i]); g.rotation.y = -C.ang[i];
        const span = T.w + 8; const deck = add(new THREE.Mesh(new THREE.BoxGeometry(4, 1.1, span), bm), g); deck.position.y = 8.2;
        for (const s of [-1, 1]) { const rail = add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.9, 0.3), bm), g); rail.position.set(0, 9.2, s * (span / 2 - 0.15)); const pier = add(new THREE.Mesh(new THREE.BoxGeometry(4.4, 9, 2.2), bm), g); pier.position.set(0, 4, s * (T.w / 2 + 1.2)); }
        const arch = add(new THREE.Mesh(new THREE.TorusGeometry(T.w / 2, 0.45, 8, 32, Math.PI), bm), g); arch.rotation.y = Math.PI / 2; arch.position.y = 7.7 - T.w / 2 * 0.55; arch.scale.set(1, 0.55, 1);
        for (const s of [-1, 1]) lamp(C.x[i] + C.nx[i] * s * (span / 2 - 0.5), 10.4, C.y[i] + C.ny[i] * s * (span / 2 - 0.5), [255, 196, 96], 2.4);
      }
    }
    // ramps: dark wedges on pontoons, gold chevrons that point the way up, lamps on the lip
    const rampTop = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.35, metalness: 0.6, emissive: 0xffc94a, emissiveMap: chevronTex, emissiveIntensity: 1.6, envMapIntensity: 0.8 });
    for (const r of C.ramps) {
      const g = add(new THREE.Group(), root); g.position.set(r.x, 0.02, r.y); g.rotation.y = -r.a;
      add(new THREE.Mesh(rampGeo(4.4, r.w, 1.0), rampTop), g);
      for (const s of [-1, 1]) { const pt = add(new THREE.Mesh(box, copeM), g); pt.scale.set(4.6, 0.35, 0.5); pt.position.set(0, 0.1, s * (r.w / 2 + 0.25)); }
      for (const s of [-1, 1]) lamp(r.x + Math.cos(r.a) * 2.2 - Math.sin(r.a) * s * r.w / 2, 1.25, r.y + Math.sin(r.a) * 2.2 + Math.cos(r.a) * s * r.w / 2, [255, 201, 74], 1.1);
      lights.push([r.x, r.y, 6, "255,201,74", 0.55]);
    }
    // buoys: banded, with a lamp that blinks slowly (steady with reduced motion)
    const buoyM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, envMapIntensity: 0.8 });
    const buoys = [];
    C.buoys.forEach((u, k) => { const m = add(new THREE.Mesh(buoyGeo, buoyM), root); m.position.set(u.x, 0.2, u.y); m.userData.seed = k * 1.7; buoys.push(m); lamp(u.x, 1.85, u.y, [255, 70, 80], 3.2, k * 2.1); lights.push([u.x, u.y, 4.5, "255,70,90", 0.7]); });
    // the start gate
    const gate = add(new THREE.Group(), root); gate.position.set(C.x[0], 0, C.y[0]); gate.rotation.y = -C.ang[0];
    const postM = new THREE.MeshStandardMaterial({ color: 0x12141e, roughness: 0.4, metalness: 0.7, envMapIntensity: 0.9 });
    for (const s of [-1, 1]) { const p = add(new THREE.Mesh(box, postM), gate); p.scale.set(0.9, 9, 0.9); p.position.set(0, 4.5, s * (hw + 0.9)); }
    const sign = add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, T.w + 2.8), [postM, postM, postM, postM, postM, postM]), gate); sign.position.y = 8.6;
    const signTex = textTexture(T.name.toUpperCase(), { w: 1024, h: 128, color: `rgb(${col.join(",")})`, font: '400 72px Audiowide, "Arial Black", sans-serif' });
    const face = new THREE.MeshBasicMaterial({ map: signTex, color: new THREE.Color(1.6, 1.6, 1.6) });
    for (const s of [-1, 1]) { const f = add(new THREE.Mesh(new THREE.PlaneGeometry(T.w + 2.4, 1.9), face), gate); f.position.set(s * 0.31, 8.6, 0); f.rotation.y = s * Math.PI / 2; }
    if (document.fonts && document.fonts.load) document.fonts.load('400 72px Audiowide').then(() => { const t2 = textTexture(T.name.toUpperCase(), { w: 1024, h: 128, color: `rgb(${col.join(",")})`, font: '400 72px Audiowide, "Arial Black", sans-serif' }); face.map = t2; face.needsUpdate = true; signTex.dispose(); }).catch(() => {});
    const chk = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 512; const g = c.getContext("2d"); for (let y = 0; y < 32; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? "#000" : "#fff"; g.fillRect(x * 16, y * 16, 16, 16); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const line = add(new THREE.Mesh(new THREE.PlaneGeometry(2, T.w), new THREE.MeshBasicMaterial({ map: chk, color: 0x6a6e80, transparent: true, opacity: 0.45, depthWrite: false })), gate); line.rotation.x = -Math.PI / 2; line.position.y = 0.03; line.renderOrder = 2;
    lamp(C.x[0] - C.nx[0] * (hw + 0.9), 9.4, C.y[0] - C.ny[0] * (hw + 0.9), col, 2.6); lamp(C.x[0] + C.nx[0] * (hw + 0.9), 9.4, C.y[0] + C.ny[0] * (hw + 0.9), col, 2.6);

    // lamps as one cloud of soft sprites (blinkers have a phase; with reduced motion they stay on)
    const nL = glowPts.length, lp = new Float32Array(nL * 3), lc = new Float32Array(nL * 3), ls = new Float32Array(nL * 2);
    glowPts.forEach((o, k) => { lp.set([o.x, o.y, o.z], k * 3); const c = lin(o.c, 2.2); lc.set([c.r, c.g, c.b], k * 3); ls.set([o.s, o.blink], k * 2); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(lp, 3)); lg.setAttribute("color", new THREE.BufferAttribute(lc, 3)); lg.setAttribute("sb", new THREE.BufferAttribute(ls, 2));
    const lampPts = add(new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { time: G0.time, map: { value: T_GLOW }, px: pxU, calm: calmU }),
      vertexShader: "attribute vec3 color; attribute vec2 sb; uniform float time, px, calm; varying vec3 vC; varying float vA;\n#include <fog_pars_vertex>\nvoid main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vC = color; vA = sb.y < 0.0 || calm > 0.5 ? 1.0 : 0.35 + 0.65 * smoothstep(-0.2, 0.6, sin(time * 2.2 + sb.y)); gl_PointSize = clamp(px * sb.x / -mvPosition.z, 1.5, 90.0); vA *= smoothstep(4.0, 14.0, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
      fragmentShader: "uniform sampler2D map; varying vec3 vC; varying float vA;\n#include <fog_pars_fragment>\nvoid main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.r * vA, 1.0);\n#ifdef USE_FOG\n float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); gl_FragColor.rgb *= 1.0 - fogFactor;\n#endif\n}" })), root);
    lampPts.frustumCulled = false; lampPts.renderOrder = 5;

    // the far horizon for each place: a lake's tree line and hills, a harbour city with cranes, an old town's roofs
    const cx = x0 + W / 2, cz = y0 + H / 2, rad = Math.max(W, H) / 2 + 380;
    const sk = document.createElement("canvas"); sk.width = 4096; sk.height = 256; const sg = sk.getContext("2d"); sg.clearRect(0, 0, 4096, 256);
    let xx = 0; const RR = rng(T.w * 13 + C.n);
    while (xx < 4096) {
      if (venue === "Lake") { const w = 30 + RR() * 90, h = 30 + RR() * 70 + Math.sin(xx / 600) * 30; sg.fillStyle = "#03060a"; sg.beginPath(); sg.moveTo(xx, 256); sg.quadraticCurveTo(xx + w / 2, 256 - h * 2, xx + w, 256); sg.fill();
        for (let k = 0; k < 6; k++) { const tx = xx + RR() * w, th = 14 + RR() * 22; sg.beginPath(); sg.moveTo(tx - 5, 256 - h * 0.55); sg.lineTo(tx, 256 - h * 0.55 - th); sg.lineTo(tx + 5, 256 - h * 0.55); sg.fill(); }
        if (RR() < 0.18) { sg.fillStyle = "rgba(255,190,120,.9)"; sg.fillRect(xx + RR() * w, 256 - 6 - RR() * 30, 2, 2); } xx += w * 0.7; }
      else { const w = 18 + RR() * 46, h = venue === "Harbour" ? 40 + RR() * 150 : 30 + RR() * 60; sg.fillStyle = "#04050b"; sg.fillRect(xx, 256 - h, w, h);
        if (venue === "Canals" && RR() < 0.5) { sg.beginPath(); sg.moveTo(xx, 256 - h); sg.lineTo(xx + w / 2, 256 - h - 12 - RR() * 30); sg.lineTo(xx + w, 256 - h); sg.fill(); }
        if (venue === "Harbour" && RR() < 0.12) { sg.fillRect(xx + w / 2, 256 - h - 60, 3, 60); sg.fillRect(xx + w / 2 - 30, 256 - h - 60, 70, 4); }
        for (let y = 256 - h + 6; y < 250; y += 7) for (let x = xx + 3; x < xx + w - 3; x += 6) if (RR() < 0.22) { sg.fillStyle = RR() < 0.7 ? "rgba(255,206,150,.9)" : "rgba(170,220,255,.85)"; sg.fillRect(x, y, 2, 3); }
        if (venue === "Harbour" && RR() < 0.2) { sg.fillStyle = "rgba(255,60,70,1)"; sg.fillRect(xx + w / 2, 256 - h - 3, 3, 3); }
        xx += w + RR() * 6; }
    }
    const skT = new THREE.CanvasTexture(sk); skT.colorSpace = THREE.SRGBColorSpace; skT.wrapS = THREE.RepeatWrapping; skT.anisotropy = 4;
    const ring = add(new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, venue === "Lake" ? 90 : 140, 96, 1, true), new THREE.MeshBasicMaterial({ map: skT, transparent: true, alphaTest: 0.02, side: THREE.BackSide, fog: false, depthWrite: false, color: new THREE.Color(1.5, 1.5, 1.5) })), root);
    ring.position.set(cx, (venue === "Lake" ? 45 : 70) - 6, cz); ring.renderOrder = -9;

    // turn the light list into the water's reflection map
    for (const [x, y, r, c, a] of lights) maps.dot(x, y, r, c, a);
    const lightTex = canvasTex(maps.lc), maskTex = canvasTex(maps.mc);
    maskTex.minFilter = THREE.LinearFilter; maskTex.generateMipmaps = false; maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;
    lightTex.wrapS = lightTex.wrapT = THREE.ClampToEdgeWrapping;
    water.material = waterMat(C, lightTex, mbox);
    groundM.onBeforeCompile = ((f) => (sh) => { f(sh); sh.uniforms.landMask.value = maskTex; })(groundM.onBeforeCompile);
    return { C, root, buoys, water };
  }
  function course(C) {
    if (cur && cur.C === C) return cur;
    if (cur) cur.root.visible = false;
    let b = built.get(C); if (!b) { b = build(C); built.set(C, b); b.fresh = true; }
    b.root.visible = true; cur = b; camInit = false; return b;
  }

  // ---------- boats: built in code, about 3,000 triangles each ----------
  function hullGeo() {
    const S = 34, Lh = 4.4, sec = [];   // stations from stern (u=0) to bow (u=1)
    const P = (u) => { const beam = 0.92 * (u < 0.55 ? 0.86 + 0.14 * Math.sin(u / 0.55 * Math.PI / 2) : Math.cos((u - 0.55) / 0.45 * Math.PI / 2) ** 0.7);
      const keel = -0.34 + 0.48 * Math.max(0, u - 0.6) ** 2 / 0.16 * 0.9, chine = -0.12 + 0.3 * Math.max(0, u - 0.7) ** 2 / 0.09, sheer = 0.36 + 0.12 * u * u;
      return [[0, keel], [beam * 0.35, lerp(keel, chine, 0.55)], [beam * 0.8, chine], [beam * 0.92, chine + 0.03], [beam * 0.98, lerp(chine, sheer, 0.45)], [beam, sheer - 0.06], [beam * 0.96, sheer]]; };
    for (let i = 0; i <= S; i++) { const u = i / S; sec.push({ x: -Lh / 2 + u * Lh, pts: P(Math.min(u, 0.995)) }); }
    const pos = [], col = [], idx = []; const C_BOT = [0.12, 0.13, 0.16], C_TOP = [1, 1, 1], C_DECK = [0.32, 0.32, 0.36];
    const NP = 7, ring = NP * 2 - 1;
    for (const s of sec) { for (let k = NP - 1; k >= 0; k--) { const [z, y] = s.pts[k]; pos.push(s.x, y, -z); col.push(...(k < 3 ? C_BOT : C_TOP)); } for (let k = 1; k < NP; k++) { const [z, y] = s.pts[k]; pos.push(s.x, y, z); col.push(...(k < 3 ? C_BOT : C_TOP)); } }
    for (let i = 0; i < S; i++) for (let k = 0; k < ring - 1; k++) { const a = i * ring + k, b = a + ring; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    // deck: from the left gunwale across a gentle crown to the right one
    const d0 = pos.length / 3, DW = 7;
    for (const s of sec) { const [z, y] = s.pts[NP - 1]; for (let k = 0; k < DW; k++) { const f = k / (DW - 1) * 2 - 1; pos.push(s.x, y + 0.07 * (1 - f * f), z * f); col.push(...C_DECK); } }
    for (let i = 0; i < S; i++) for (let k = 0; k < DW - 1; k++) { const a = d0 + i * DW + k, b = a + DW; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    // transom
    const t0 = pos.length / 3, st = sec[0]; pos.push(st.x, 0.1, 0); col.push(...C_BOT);
    for (let k = 0; k < ring; k++) { const v = k; pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); col.push(...C_BOT); }
    for (let k = 0; k < ring - 1; k++) idx.push(t0, t0 + 1 + k + 1, t0 + 1 + k);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals(); return g;
  }
  const HULL = hullGeo();
  const GLASS = (() => { const g = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2); g.scale(0.95, 0.42, 0.55); g.translate(0.15, 0.42, 0); return g; })();
  const TRIM = (() => { const p = [];
    p.push(new THREE.CylinderGeometry(0.24, 0.3, 0.55, 20, 1, true).rotateZ(Math.PI / 2).translate(-2.38, 0.05, 0));     // jet nozzle
    p.push(new THREE.BoxGeometry(0.5, 0.42, 0.08).translate(-1.75, 0.66, -0.5)); p.push(new THREE.BoxGeometry(0.5, 0.42, 0.08).translate(-1.75, 0.66, 0.5));  // fins
    p.push(new THREE.BoxGeometry(0.16, 0.08, 1.15).translate(-1.86, 0.88, 0));                                           // wing
    p.push(new THREE.TorusGeometry(0.56, 0.035, 6, 28, Math.PI).rotateY(Math.PI / 2).scale(1, 0.75, 1).translate(0.95, 0.43, 0));   // windscreen frame
    p.push(new THREE.BoxGeometry(0.9, 0.12, 0.7).translate(-0.9, 0.5, 0));                                                // seat back
    return merge(p.map((g) => { g = g.toNonIndexed(); g.deleteAttribute("uv"); return g; })); })();
  const GLOWG = (() => { const p = [];
    for (const s of [-1, 1]) p.push(new THREE.BoxGeometry(3.0, 0.045, 0.02).translate(-0.35, 0.26, s * 0.93));             // side stripes
    p.push(new THREE.CircleGeometry(0.2, 20).rotateY(-Math.PI / 2).translate(-2.66, 0.05, 0));                           // jet glow
    p.push(new THREE.BoxGeometry(0.06, 0.06, 1.05).translate(-1.86, 0.93, 0));                                            // wing light
    return merge(p.map((g) => { g = g.toNonIndexed(); g.deleteAttribute("uv"); return g; })); })();
  const trimM = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.32, metalness: 0.75, envMapIntensity: 1.1 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x07122a, roughness: 0.04, metalness: 1, envMapIntensity: 1.8 });
  const flameGeo = new THREE.ConeGeometry(0.26, 2.4, 14, 1, true).rotateZ(Math.PI / 2).translate(-3.8, 0.05, 0);
  const flameM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: G0.time, col: { value: new THREE.Color() }, k: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float time, k; uniform vec3 col; varying vec3 vP; void main(){ float u = clamp((vP.x + 2.6) / -2.4, 0.0, 1.0); float dia = 0.78 + 0.22 * sin(u * 34.0 - time * 50.0); float f = (1.0 - u) * (1.0 - u) * (0.8 + 0.2 * sin(time * 60.0 + vP.x * 9.0)) * dia; gl_FragColor = vec4(mix(vec3(1.7, 1.3, 0.7), col, smoothstep(0.0, 0.7, u)) * f * k, 1.0); }" });
  const coreGeo = new THREE.ConeGeometry(0.13, 1.3, 12, 1, true).rotateZ(Math.PI / 2).translate(-3.25, 0.05, 0);
  const shadowM = new THREE.MeshBasicMaterial({ map: T_GLOW, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false });
  const poolM = () => new THREE.MeshBasicMaterial({ map: T_GLOW, color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function boatVis() {
    const g = add(new THREE.Group()), body = add(new THREE.Group(), g);
    const paint = (V.tier.detail >= 1 ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial());
    Object.assign(paint, { vertexColors: true, roughness: 0.34, metalness: 0.3, envMapIntensity: 1.25 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    add(new THREE.Mesh(HULL, paint), body); add(new THREE.Mesh(GLASS, glassM), body); add(new THREE.Mesh(TRIM, trimM), body); add(new THREE.Mesh(GLOWG, glowMat), body);
    const fl = add(new THREE.Mesh(flameGeo, flameM.clone()), body); fl.material.uniforms.time = G0.time; fl.visible = false;
    const flc = add(new THREE.Mesh(coreGeo, flameM.clone()), fl); flc.material.uniforms.time = G0.time; flc.material.uniforms.col.value.setRGB(2.2, 2.3, 2.6); flc.position.x = 0;
    const pool = add(new THREE.Mesh(plane, poolM())); pool.scale.set(9, 1, 6); pool.renderOrder = 3;
    const shadow = add(new THREE.Mesh(plane, shadowM.clone())); shadow.scale.set(5.5, 1, 3.2); shadow.renderOrder = 3; shadow.visible = false;
    return { g, body, paint, glowMat, fl, pool, shadow, col: null, roll: 0, pitch: 0, hop: spring(90, 13), lastAir: 0, wasAir: false };
  }
  function recolour(v, col) { v.col = col; v.paint.color.copy(lin(col, 0.62)); v.glowMat.color.copy(lin(col, 2.6)); v.fl.material.uniforms.col.value.copy(lin(col, 1.4)); v.pool.material.color.copy(lin(col, 0.5)); }
  const boats = [];
  const ghost = (() => { const g = add(new THREE.Group()); const m = new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }); add(new THREE.Mesh(HULL, m), g); add(new THREE.Mesh(GLASS, m), g); g.visible = false; return g; })();

  // ---------- wakes: white foam (capped, so stacked wakes stay foam-white, not glare) with a thin glowing core ----------
  const MAXW = 40;
  const foamTex = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 64; const g = c.getContext("2d"), R = rng(5); g.fillStyle = "#000"; g.fillRect(0, 0, 128, 64);
    for (let k = 0; k < 1100; k++) { const y = R(), edge = Math.min(y, 1 - y), keep = edge < 0.1 ? 1 : edge < 0.2 ? R() < 0.4 : R() < 0.06; if (!keep) continue; g.fillStyle = `rgba(255,255,255,${(edge < 0.1 ? 0.45 : 0.2) + R() * 0.45})`; g.beginPath(); g.ellipse(R() * 128, y * 64, 1.2 + R() * 4, 0.6 + R() * 1.2, 0, 0, TAU); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
  function wakeVis() {
    const mk = (mat, ro) => { const pos = new Float32Array(MAXW * 2 * 3), clr = new Float32Array(MAXW * 2 * 4), uv = new Float32Array(MAXW * 2 * 2), idx = [];
      for (let i = 0; i < MAXW - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.BufferAttribute(pos, 3)); gm.setAttribute("color", new THREE.BufferAttribute(clr, 4)); gm.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); gm.setIndex(idx);
      const m = add(new THREE.Mesh(gm, mat)); m.frustumCulled = false; m.renderOrder = ro; return { m, pos, clr, uv }; };
    const foam = mk(new THREE.MeshBasicMaterial({ alphaMap: foamTex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(0.78, 0.86, 0.95), fog: true }), 3);
    const core = mk(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: true }), 4);
    return { foam, core };
  }

  // ---------- pooled effects: spray, splash rings (no allocation during play) ----------
  const pxU = { value: 600 }, calmU = { value: 0 };
  const NS = 1400;
  const sp = { p: new Float32Array(NS * 3), v: new Float32Array(NS * 3), t: new Float32Array(NS * 2), c: new Float32Array(NS * 4), i: 0, dirty: false };
  sp.t.fill(-99);
  const spG = new THREE.BufferGeometry(); spG.setAttribute("position", new THREE.BufferAttribute(sp.p, 3)); spG.setAttribute("vel", new THREE.BufferAttribute(sp.v, 3)); spG.setAttribute("bt", new THREE.BufferAttribute(sp.t, 2)); spG.setAttribute("cs", new THREE.BufferAttribute(sp.c, 4));
  for (const a of ["position", "vel", "bt", "cs"]) spG.attributes[a].setUsage(THREE.DynamicDrawUsage);
  const spray = add(new THREE.Points(spG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { time: G0.time, px: pxU, map: { value: T_GLOW } },
    vertexShader: "attribute vec3 vel; attribute vec2 bt; attribute vec4 cs; uniform float time, px; varying vec4 vC; void main(){ float age = time - bt.x; if (age < 0.0 || age > bt.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; } float k = age / bt.y; vec3 p = position + vel * age * (1.0 - 0.35 * k) + vec3(0.0, -9.0 * age * age, 0.0); p.y = max(p.y, 0.05); vec4 mv = modelViewMatrix * vec4(p, 1.0); vC = vec4(cs.rgb, pow(1.0 - k, 1.4)); gl_PointSize = clamp(px * cs.a * 0.5 * (0.45 + k * 1.0) / -mv.z, 1.0, 48.0); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform sampler2D map; varying vec4 vC; void main(){ float a = texture2D(map, gl_PointCoord).r; a = a * a * vC.a * 0.8; gl_FragColor = vec4(vC.rgb * 1.15 * a, a); }" })));
  spray.frustumCulled = false; spray.renderOrder = 7;
  function emit(x, y, z, vx, vy, vz, life, size, r = 0.85, g = 0.92, b = 1.0) {
    const i = sp.i; sp.i = (i + 1) % NS;
    sp.p[i * 3] = x; sp.p[i * 3 + 1] = y; sp.p[i * 3 + 2] = z; sp.v[i * 3] = vx; sp.v[i * 3 + 1] = vy; sp.v[i * 3 + 2] = vz;
    sp.t[i * 2] = G0.t; sp.t[i * 2 + 1] = life; sp.c[i * 4] = r; sp.c[i * 4 + 1] = g; sp.c[i * 4 + 2] = b; sp.c[i * 4 + 3] = size; sp.dirty = true;
  }
  function burst(x, z, n, spd, up, col, size = 0.9) {
    n = Math.round(n * fxK()); const c = col ? lin(col) : null;
    for (let k = 0; k < n; k++) { const a = Math.random() * TAU, s = spd * (0.4 + Math.random() * 0.8), r0 = 0.5 + Math.random() * 1.6; emit(x + Math.cos(a) * r0, 0.2, z + Math.sin(a) * r0, Math.cos(a) * s, up * (0.5 + Math.random() * 0.8), Math.sin(a) * s, 0.5 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.8), c ? lerp(0.8, c.r, 0.5) : 0.85, c ? lerp(0.9, c.g, 0.5) : 0.92, c ? lerp(1, c.b, 0.5) : 1); }
  }
  const RINGS = [];
  const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
  for (let k = 0; k < 10; k++) { const m = add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0, depthWrite: false }))); m.visible = false; m.renderOrder = 3; RINGS.push({ m, t: 9, life: 1, s: 6 }); }
  let ringI = 0;
  function ring(x, z, s = 7, life = 0.9, col = null) { const r = RINGS[ringI++ % RINGS.length]; r.m.position.set(x, 0.05, z); r.t = 0; r.life = life; r.s = s; r.m.visible = true; r.m.material.color.copy(col ? lin(col, 1.4) : new THREE.Color(0.8, 0.88, 1)); }

  // ---------- the camera ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantP = new THREE.Vector3(), wantL = new THREE.Vector3(), tmp = new THREE.Vector3();
  let camInit = false, ca = 0, fov = 60; const kick = spring(70, 15);
  let VWp = 0, VHp = 0;
  function size() { const w = innerWidth, h = innerHeight; if (w !== VWp || h !== VHp) { VWp = w; VHp = h; V.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); } pxU.value = V.size[1] / (2 * Math.tan(camera.fov * Math.PI / 360)); }

  // ---------- events from the race ----------
  let pending = [];
  function event(e) { pending.push(e); }

  // ---------- each frame ----------
  let t = 0, lastG = null, rumble = 0, camAir = 0, doneT = -1;
  const smooth = (e) => e * e * (3 - 2 * e);
  // the finish: fireworks over the water around you
  const fw = [], FWC = [[255, 210, 74], [63, 240, 255], [255, 63, 164], [140, 255, 190], [190, 150, 255]];
  function firework(x, z, h, col) { const c = lin(col, 2.4), n = Math.round(70 * Math.max(0.5, fxK()));
    for (let k = 0; k < n; k++) { const u = Math.random() * 2 - 1, th = Math.random() * TAU, r = Math.sqrt(1 - u * u), sp_ = 9 + Math.random() * 4;
      emit(x, h, z, r * Math.cos(th) * sp_, u * sp_ + 3, r * Math.sin(th) * sp_, 1.1 + Math.random() * 0.6, 0.55 + Math.random() * 0.3, c.r, c.g, c.b); }
    lapGlow = Math.max(lapGlow, 0.5); }
  const ip = (a, b, k) => (a === undefined ? b : a + (b - a) * k);
  function render(dt) {
    size(); t += dt; G0.t = t; G0.time.value = t; calmU.value = CALM() ? 1 : 0;
    const G = S.G, C = S.K, calm = CALM(), al = clamp(S.alpha ?? 1, 0, 1), fx = fxK();
    if (C) { const b = course(C); if (b.fresh) { b.fresh = false; warmAll(); } }
    if (cur) for (const m of cur.buoys) { m.position.y = 0.2 + (calm ? 0 : Math.sin(t * 1.6 + m.userData.seed) * 0.08); m.rotation.z = calm ? 0 : Math.sin(t * 1.1 + m.userData.seed) * 0.05; }
    if (G !== lastG) { lastG = G; for (const u of boats) { u.v.wasAir = false; } pending.length = 0; for (const w of WK) w.set(0, 0, 99, 0); fw.length = 0; }
    WKN.value = V.tier.name === "high" ? 24 : V.tier.name === "medium" ? 16 : 8;
    let P = null;
    if (G) {
      while (boats.length < G.boats.length) boats.push({ v: boatVis(), w: wakeVis(), em: 0 });
      boats.forEach((u, k) => { const vis = k < G.boats.length; u.v.g.visible = u.v.pool.visible = vis; u.w.foam.m.visible = u.w.core.m.visible = vis; if (!vis) u.v.shadow.visible = false; });
      const me = S.demo ? G.order[0] : G.boats[0]; P = me;
      G.boats.forEach((b, k) => {
        const u = boats[k], v = u.v; if (v.col !== b.col) recolour(v, b.col);
        const x = ip(b.px, b.x, al), z = ip(b.py, b.y, al), h = ip(b.pz, b.z, al), a = b.pa === undefined ? b.a : b.pa + wrapA(b.a - b.pa) * al;
        const air = b.air > 0, sN = clamp(b.spd / S.WG.BOAT.top, 0, 1.4);
        // a landing: the hull dips and springs back, foam rings out
        if (v.wasAir && !air) { v.hop.kick(-2.4 - sN); ring(x, z, 6 + sN * 4, 0.9); burst(x, z, b === me ? 46 : 18, 7, 6, null, 1.0); if (b === me && !calm && pref.shake) kick.kick(-5); }
        v.wasAir = air;
        const hop = v.hop.step(dt);
        const acc = dt > 0 ? (b.spd - (v.lastSpd ?? b.spd)) / dt : 0; v.lastSpd = b.spd; v.acc = lerp(v.acc || 0, acc, 1 - Math.exp(-dt * 5));
        const sw = (px, pz) => calm ? 0 : Math.sin(px * 0.11 + t * 0.9) * Math.cos(pz * 0.083 - t * 0.7) * 0.09 + Math.sin((px + pz) * 0.23 + t * 1.7) * 0.03;
        const ca_ = Math.cos(a), sa_ = Math.sin(a), swF = sw(x + ca_ * 2, z + sa_ * 2), swB = sw(x - ca_ * 2, z - sa_ * 2), swL = sw(x + sa_ * 0.9, z - ca_ * 0.9), swR = sw(x - sa_ * 0.9, z + ca_ * 0.9);
        const wantPitch = air ? clamp(b.vz * 0.025, -0.22, 0.28) : 0.035 + sN * 0.045 + (b.boosting ? 0.03 : 0) + clamp(v.acc * 0.006, -0.04, 0.07) + (swF - swB) * 0.35;
        v.pitch = lerp(v.pitch, wantPitch, 1 - Math.exp(-dt * (air ? 4 : 7)));
        v.roll = lerp(v.roll, -b.steer * clamp(b.spd / 22, 0, 1) * 0.26 + (air ? 0 : (swL - swR) * 0.5), 1 - Math.exp(-dt * 6));
        const bob = calm ? 0 : Math.sin(t * 9 + k * 1.9) * 0.025 * (0.4 + sN) + Math.sin(t * 2.3 + k) * 0.03;
        v.g.position.set(x, 0.1 + h * 0.9 + hop * 0.06 + bob + (air ? 0 : (swF + swB) * 0.5), z); v.g.rotation.set(0, -a, 0);
        v.body.rotation.set(v.roll, 0, v.pitch + hop * 0.02);
        v.fl.visible = b.boosting; if (b.boosting) { const fk = 0.9 + Math.random() * 0.3; v.fl.material.uniforms.k.value = fk; v.fl.children[0].material.uniforms.k.value = fk * 0.8; v.fl.scale.set(1 + Math.random() * 0.12, 1, 1);
          if (b === me && !air && (b.draft || 0) > 0.35 && Math.random() < dt * 28 * fx) { const sd = (Math.random() - 0.5) * 5, up = 0.6 + Math.random() * 1.6, fw_ = 2 + Math.random() * 6;   // slipstream: thin air streaks rushing past
            emit(x + Math.cos(a) * fw_ - Math.sin(a) * sd, up, z + Math.sin(a) * fw_ + Math.cos(a) * sd, Math.cos(a) * b.spd * 0.3, 0, Math.sin(a) * b.spd * 0.3, 0.3, 0.12, 0.55, 0.65, 1.0); }
          if (b === me && !air && Math.random() < dt * 40 * fx) { const bx = x - Math.cos(a) * 3.2, bz = z - Math.sin(a) * 3.2, sd = (Math.random() - 0.5) * 2; const c = lin(b.col, 2.2);
            emit(bx, 0.5, bz, -Math.cos(a) * 6 - Math.sin(a) * sd + Math.cos(a) * b.spd * 0.8, 1.5 + Math.random() * 2.5, -Math.sin(a) * 6 + Math.cos(a) * sd + Math.sin(a) * b.spd * 0.8, 0.35 + Math.random() * 0.25, 0.22, lerp(1.6, c.r, 0.4), lerp(1.2, c.g, 0.4), lerp(0.7, c.b, 0.4)); } }
        v.glowMat.color.copy(lin(b.col, b.boosting ? 3.4 : 2.6));
        v.pool.position.set(x - Math.cos(a) * 1.2, 0.04, z - Math.sin(a) * 1.2); v.pool.rotation.y = -a; v.pool.material.opacity = air ? 0.1 : 0.22 + (b.boosting ? 0.12 : 0);
        v.shadow.visible = air; if (air) { const hs = 1 + h * 0.18; v.shadow.position.set(x, 0.05, z); v.shadow.rotation.y = -a; v.shadow.scale.set(5.5 * hs, 1, 3.2 * hs); v.shadow.material.opacity = clamp(0.55 - h * 0.08, 0.15, 0.55); }
        // the wake ribbon: newest first; foam widens and fades, the coloured core stays thin
        const W = b.wake, n = Math.min(W.length, MAXW - 1), F = u.w.foam, Co = u.w.core; let j = 0;
        const tail = (px, pz, pa, age, w, isAir) => {
          const f = Math.max(0, 1 - age / 2.6), ff = isAir ? 0 : f * f, half = (0.4 + age * 0.85) * w, cHalf = 0.07 * w + age * 0.035;
          const dx = Math.cos(pa), dz = Math.sin(pa), sx = -dz, sz = dx;
          F.pos.set([px - sx * half, 0.07, pz - sz * half, px + sx * half, 0.07, pz + sz * half], j * 6);
          const fa = ff * 0.4; F.clr.set([1, 1, 1, fa, 1, 1, 1, fa], j * 8);
          const ux = (G.t - age) * 1.3; F.uv.set([ux, 0, ux, 1], j * 4);
          Co.pos.set([px - sx * cHalf, 0.08, pz - sz * cHalf, px + sx * cHalf, 0.08, pz + sz * cHalf], j * 6);
          const cc = lin(b.col, (b.boosting && age < 0.8 ? 0.8 : 0.42) * ff * f * (pref.fx === "soft" ? 0.7 : 1)); Co.clr.set([cc.r, cc.g, cc.b, 1, cc.r, cc.g, cc.b, 1], j * 8); j++; };
        if (b.spd > 3) tail(x - Math.cos(a) * 2.3, z - Math.sin(a) * 2.3, a, 0, 0.8 + sN * (b.boosting ? 1.5 : 1), air);
        for (let i = W.length - 1; i >= W.length - n; i--) { const p = W[i], q = W[Math.max(0, i - 1)], pa = Math.atan2(p.y - q.y, p.x - q.x) || a; tail(p.x, p.y, i === 0 ? a : pa, G.t - p.t, p.w, p.air); }
        const nq = Math.max(0, j - 1) * 6; F.m.geometry.setDrawRange(0, nq); Co.m.geometry.setDrawRange(0, nq);   // draw only the quads in use: the one joining the last point to the zeroed slots made a wedge out to the start line
        for (; j < MAXW; j++) { F.pos.fill(0, j * 6, j * 6 + 6); F.clr.fill(0, j * 8, j * 8 + 8); Co.pos.fill(0, j * 6, j * 6 + 6); Co.clr.fill(0, j * 8, j * 8 + 8); }
        for (const R of [F, Co]) { const at = R.m.geometry.attributes; at.position.needsUpdate = at.color.needsUpdate = true; if (R === F) at.uv.needsUpdate = true; }
        // ripple points for the water: four ages along this boat's wake
        if (k < 6) { const AG = [0.12, 0.45, 0.95, 1.6], str = b.air > 0 ? 0 : clamp(b.spd / S.WG.BOAT.top, 0.15, 1.2); let jj = 0;
          for (let i = W.length - 1; i >= 0 && jj < 4; i--) { const p = W[i], age = G.t - p.t; if (age >= AG[jj]) { WK[k * 4 + jj].set(p.x, p.y, age, p.air ? 0 : str); jj++; } }
          for (; jj < 4; jj++) WK[k * 4 + jj].set(0, 0, 99, 0); }
        // spray: a rooster tail behind each boat at speed, bigger when boosting
        if (!air && b.spd > 10) {
          const near = Math.hypot(x - camPos.x, z - camPos.z) < 70, rate = (b === me ? 130 : near ? 40 : 0) * fx * (sN * sN) * (b.boosting ? 1.8 : 1);
          u.em += rate * dt; while (u.em >= 1) { u.em -= 1; const bx = x - Math.cos(a) * 2.6, bz = z - Math.sin(a) * 2.6, sd = (Math.random() - 0.5) * 3.2, back = 2 + Math.random() * 5;
            emit(bx, 0.3, bz, -Math.cos(a) * back - Math.sin(a) * sd + Math.cos(a) * b.spd * 0.55, 3.5 + Math.random() * 3.5 * sN, -Math.sin(a) * back + Math.cos(a) * sd + Math.sin(a) * b.spd * 0.55, 0.4 + Math.random() * 0.5, 0.25 + Math.random() * 0.35); }
          // bow spray in a hard turn
          if (Math.abs(b.steer) > 0.6 && sN > 0.5 && Math.random() < dt * 30 * fx) { const s = Math.sign(b.steer); emit(x + Math.cos(a) * 1.4, 0.3, z + Math.sin(a) * 1.4, Math.sin(a) * s * 5 + Math.cos(a) * b.spd * 0.7, 2.5 + Math.random() * 2, -Math.cos(a) * s * 5 + Math.sin(a) * b.spd * 0.7, 0.5, 0.9); }
        } else u.em = 0;
      });
      // the player's events: hits, buoys, soaks, laps
      for (const e of pending) {
        const p = WGme(G), x = p.x, z = p.y;
        if (e.k === "wall") { burst(x, z, 10 + e.hit * 26, 5, 4); if (!calm && pref.shake) kick.kick(-2 - e.hit * 4); }
        else if (e.k === "buoy") { burst(x, z, 18, 5, 4, [255, 120, 130], 0.8); ring(x, z, 4, 0.6, [255, 90, 110]); }
        else if (e.k === "ramp") burst(x, z, 16, 3, 7);
        else if (e.k === "soak") { const o = e.on; burst(o.x, o.y, 34, 7, 6, o.col, 0.75); ring(o.x, o.y, 5, 0.7, e.by.col); }
        else if (e.k === "lap") { lapGlow = e.final || e.last ? 1 : 0.6;
          if (e.last && !calm) { const nb = e.b && e.b.place <= 3 ? 12 : 7; for (let q = 0; q < nb; q++) fw.push({ at: t + 0.3 + q * 0.32 + Math.random() * 0.15, col: q === 0 ? (e.b ? e.b.col : FWC[0]) : FWC[(Math.random() * FWC.length) | 0] }); } }
      }
      pending.length = 0;
      for (let q = fw.length - 1; q >= 0; q--) if (t >= fw[q].at) { const f0 = fw[q]; fw.splice(q, 1); const p = WGme(G), ang = (S.WG.me(G).a || 0) + (Math.random() - 0.5) * 2.2, rr = 28 + Math.random() * 22;
        firework(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr, 16 + Math.random() * 14, f0.col); if (S.pop) S.pop(0.75 - (rr - 28) / 50, 0.85 + Math.random() * 0.3); }
      // ghost
      const gp = S.ghost; ghost.visible = !!gp; if (gp) { ghost.position.set(gp.x, 0.1, gp.y); ghost.rotation.set(0, -gp.a, 0); }

      // camera: behind and above, swinging into bends; higher and further back on tall phone screens
      const f = me, fx_ = ip(f.px, f.x, al), fz_ = ip(f.py, f.y, al), fh = ip(f.pz, f.z, al), fva = f.pva === undefined ? f.va : f.pva + wrapA(f.va - f.pva) * al;
      const sN = clamp(f.spd / S.WG.BOAT.top, 0, 1.3), port = VHp > VWp * 1.15, map = S.view === "map";
      ca += wrapA(fva - ca) * (camInit ? 1 - Math.exp(-dt * (calm ? 2.2 : 3.4)) : 1);
      // look ahead along the course so a bend opens up before you reach it
      const n = C.n, ia = ((f.i | 0) + 9 + Math.round(sN * 6)) % n, lx = C.x[ia], lz = C.y[ia];
      const back = (port ? 12.5 : 9.6) + sN * 2.6, hgt = (port ? 5.6 : 3.7) + sN * 0.9 + fh * 0.55;
      if (map) { wantP.set(fx_, 46, fz_ + 26); wantL.set(fx_, 0, fz_); }
      else {
        camAir = lerp(camAir, f.air > 0 ? clamp(0.4 + fh * 0.25, 0, 1) : 0, 1 - Math.exp(-dt * (f.air > 0 ? 5 : 2.5)));
        const open_ = !S.demo && !calm && G.t < 0 ? smooth(clamp(-G.t / 3, 0, 1)) : 0;
        if (f.done && !S.demo) { if (doneT < 0) doneT = t; } else doneT = -1;
        const fin_ = doneT >= 0 && !calm ? smooth(clamp((t - doneT) / 1.6, 0, 1)) : 0;
        const oa = ca + open_ * Math.PI * 0.82 + fin_ * (0.9 + (t - doneT) * 0.22), ob = back + camAir * 2.4 + open_ * 3.5 + fin_ * 1.2, oh = hgt + camAir * 1.4 + open_ * 0.6 - fin_ * 1.0;
        wantP.set(fx_ - Math.cos(oa) * ob, oh, fz_ - Math.sin(oa) * ob);
        const fwdX = fx_ + Math.cos(ca) * 10, fwdZ = fz_ + Math.sin(ca) * 10, lk = Math.max(open_, fin_); wantL.set(lerp(lerp(fwdX, lx, 0.3), fx_, lk), 0.9 + fh * (0.4 + camAir * 0.4), lerp(lerp(fwdZ, lz, 0.3), fz_, lk)); }
      if (!camInit) { camPos.copy(wantP); camLook.copy(wantL); camInit = true; } else { const k = 1 - Math.exp(-dt * 7); camPos.lerp(wantP, k); camLook.lerp(wantL, 1 - Math.exp(-dt * 9)); }
      const ky = kick.step(dt) * 0.08;
      let sx = 0, sy = 0; const sh = calm || !pref.shake ? 0 : (S.shake || 0);
      if (sh > 0.01) { sx = (Math.sin(t * 47) + Math.sin(t * 31.7)) * 0.18 * sh; sy = (Math.sin(t * 53.3) + Math.sin(t * 37.1)) * 0.14 * sh; }
      camera.position.set(camPos.x + sx, camPos.y + ky + sy, camPos.z); camera.lookAt(tmp.set(camLook.x, camLook.y + ky * 0.4, camLook.z));
      const wantFov = (port ? 70 : 60) + (map || calm ? 0 : sN * 9 + (f.boosting ? 4 : 0));
      fov = lerp(fov, wantFov, 1 - Math.exp(-dt * 3)); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      // engine rumble: a faint shimmer at top speed (none with reduced motion)
      rumble = !calm && pref.shake && !map && !S.demo ? sN * sN * 0.012 : 0; if (rumble) camera.position.y += Math.sin(t * 61) * rumble;
    } else if (cur) { // no race yet: drift slowly over the start
      const C0 = cur.C; camera.position.set(C0.x[0] - Math.cos(C0.ang[0]) * 30 + Math.sin(t * 0.1) * 6, 12, C0.y[0] - Math.sin(C0.ang[0]) * 30); camera.lookAt(C0.x[0], 1, C0.y[0]);
    }
    // rings and particles
    for (const r of RINGS) if (r.m.visible) { r.t += dt; const k = r.t / r.life; if (k >= 1) { r.m.visible = false; continue; } const s = 1 + r.s * (1 - (1 - k) ** 2.2); r.m.scale.set(s, 1, s); r.m.material.opacity = (1 - k) ** 1.6 * 0.55; }
    if (sp.dirty) { for (const a of ["position", "vel", "bt", "cs"]) spG.attributes[a].needsUpdate = true; sp.dirty = false; }
    // the final pass: bloom, a little speed blur when boosting, a soft colour flash when soaked or on a lap
    const pr = V.params; lapGlow = Math.max(0, lapGlow - dt * 1.6);
    pr.bloomK.value = (pref.fx === "soft" ? 0.36 : 0.48) + lapGlow * 0.25; pr.exposure.value = 1.0; pr.vig.value = 0.42; pr.grain.value = calm ? 0.006 : 0.011;
    const fl = (calm ? 0.25 : 1) * (S.flash || 0); pr.flash.value = fl * 0.22; if (fl > 0) pr.flashCol.value.setRGB(1, 0.36, 0.38);
    pr.speed.value = calm || !P || S.demo || S.view === "map" ? 0 : P.boosting ? 0.28 : clamp((P.spd / S.WG.BOAT.top - 0.85) * 0.6, 0, 0.12);
    sky.position.copy(camera.position);
    V.render(scene, camera, dt);
  }
  let lapGlow = 0;
  const WGme = (G) => S.WG.me(G);

  // where a boat sits on screen in CSS pixels (for the name tags and the checks); up lifts the point above the boat
  const proj = new THREE.Vector3();
  function screenOf(k, up = 0) { const u = boats[k]; if (!u) return null; proj.copy(u.v.g.position); proj.y += up; proj.project(camera); return [(proj.x + 1) / 2 * VWp, (1 - proj.y) / 2 * VHp, proj.z]; }
  function prefs(o) {
    if (o.fx) pref.fx = o.fx; if (o.shake !== undefined) pref.shake = !!o.shake;
    if (o.quality) { if (TIERS[o.quality]) { V.lockTier = true; V.setTier(o.quality); } else { V.lockTier = !!new URLSearchParams(location.search).get("q"); } }
  }
  V.onTier = () => { /* a lower tier keeps its scenery; effects follow V.tier.fx each frame */ };
  // build all six boats up front and compile every shader, the hidden ones included (boost flames, shadows, rings, ghost),
  // so neither the race start nor the first boost stalls
  while (boats.length < 6) { const u = { v: boatVis(), w: wakeVis(), em: 0 }; u.v.g.position.set(0, -500, 0); boats.push(u); }
  function warmAll() {
    const hid = [ghost, ...RINGS.map((r) => r.m), ...boats.flatMap((u) => [u.v.fl, u.v.shadow])].filter((o) => !o.visible);
    for (const o of hid) o.visible = true; V.warm(scene, camera); for (const o of hid) o.visible = false;
  }
  V.onRestore = () => { for (const b of built.values()) b.fresh = true; };
  size();
  if (S.K) course(S.K);
  return { ok: true, render, scene, camera, screenOf, event, prefs, adapt: (ms) => V.adapt(ms), tier: () => V.tier.name, view: V, get ready() { return true; }, get built() { return cur && cur.C; } };
}
