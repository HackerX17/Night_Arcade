// Cascade Bloom in 3D: the same pond and the same sparks, seen from above at an angle in a garden at night. The water
// reflects every bloom's light; sparks float just over it with their trails, and each bloom is a flower of light that
// rises out of the water as its petals open, so a long chain fills the pond with flowers at different heights. Lanterns
// on posts ring the pond, lily pads drift, hills and stars stand behind. The camera fits the whole pond into the room
// under the HUD, and a tap lands on the water exactly where it was pressed.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";

const TAU = Math.PI * 2, MAXS = 64, MAXB = 120, PET = 8, TR = 8, MAXSH = 64, MAXL = 96, NB = 24;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;   // soft highlights, so the glow never washes out what you play
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07021f);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 40000);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const soft = K.softTexture();
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3(), E = new THREE.Euler(), V = new THREE.Vector3(), C = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
  let sd = 23; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const glowMat = (size) => new THREE.PointsMaterial({ size, map: soft, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, sizeAttenuation: true });
  const pointsOf = (n, size) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = add(new THREE.Points(g, glowMat(size))); p.frustumCulled = false; return p; };
  const linesOf = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); const l = add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); l.frustumCulled = false; return l; };

  // ---------- the sky: the garden's colours from the zenith down to the hills, with stars ----------
  const skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() } };
  add(new THREE.Mesh(new THREE.SphereGeometry(18000, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 uTop, uMid, uBot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.25 ? mix(uMid, uTop, smoothstep(0.25, 0.9, h)) : mix(uBot, uMid, smoothstep(-0.05, 0.25, h)); gl_FragColor = vec4(c, 1.0); }" }))).renderOrder = -10;
  { const n = 700, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = R() * TAU, y = 0.08 + R() * 0.9, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 16000, y * 16000, Math.sin(a) * r * 16000], i * 3); const k = 0.4 + R() * 0.9, tint = R(); c.set(tint < 0.15 ? [k, 0.6 * k, 0.9 * k] : tint < 0.3 ? [0.6 * k, 0.8 * k, k] : [k, k, k], i * 3); }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }))); }
  // hills all round, drawn as a dark band with a soft ragged top
  const hillU = { uCol: { value: new THREE.Color() } };
  add(new THREE.Mesh(new THREE.CylinderGeometry(9000, 9000, 2400, 96, 1, true).translate(0, 600, 0), new THREE.ShaderMaterial({ uniforms: hillU, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 uCol; varying vec2 vUv; void main(){ float x = vUv.x * 6.2831; float top = 0.42 + 0.12 * sin(x * 3.0 + 1.0) + 0.06 * sin(x * 11.0) + 0.03 * sin(x * 29.0); float a = 1.0 - smoothstep(top - 0.01, top + 0.01, vUv.y); gl_FragColor = vec4(uCol, a); }" }))).renderOrder = -5;
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x040110 }))); ground.position.y = -6;

  // ---------- the pond: dark water that shows every bloom's light, a stone rim with a neon edge ----------
  const waterU = { uSize: { value: new THREE.Vector2(1000, 1000) }, uDeep: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uT: { value: 0 },
    uB: { value: Array.from({ length: NB }, () => new THREE.Vector4()) }, uBC: { value: Array.from({ length: NB }, () => new THREE.Color()) } };
  const water = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: waterU, defines: { NB },
    vertexShader: "varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec2 uSize; uniform vec3 uDeep, uRim; uniform float uT; uniform vec4 uB[NB]; uniform vec3 uBC[NB]; varying vec2 vW;
      void main(){ vec2 p = vW / uSize; float r = length(p * vec2(1.0, 1.0));
        vec3 col = mix(uDeep * 1.6, uDeep * 0.55, smoothstep(0.0, 0.75, r));
        float rip = sin(length(vW) * 0.045 - uT * 1.2) * 0.5 + 0.5; col += uRim * 0.025 * rip;
        for (int i = 0; i < NB; i++) { vec4 b = uB[i]; if (b.w <= 0.0) continue; vec2 d = vW - b.xy; float dd = length(d);
          float glow = b.w * (0.55 * exp(-dd / max(b.z * 0.9, 1.0)) + 0.25 * exp(-abs(dd - b.z) / 10.0)); col += uBC[i] * glow; }
        vec2 e = abs(vW) - uSize * 0.5; float edge = max(e.x, e.y); col += uRim * 0.35 * exp(edge / 14.0);
        gl_FragColor = vec4(col, 1.0); }` })));
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x120a24 }), rimBoxes = [0, 1, 2, 3].map(() => add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), rimMat)));
  const rimLine = add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)]), new THREE.LineBasicMaterial({ color: 0xffffff })));
  // lily pads that drift a little
  const padGeo = new THREE.CircleGeometry(1, 28, 0.3, TAU - 0.6).rotateX(-Math.PI / 2), pads = new THREE.InstancedMesh(padGeo, new THREE.MeshBasicMaterial({ color: 0x0f3a2c, transparent: true, opacity: 0.85 }), 16); add(pads);
  const PADS = Array.from({ length: 16 }, () => ({ u: R(), v: R(), r: 22 + R() * 34, a: R() * TAU, w: R() * TAU }));
  // lanterns on posts round the pond
  const NLAN = 14, postMat = new THREE.MeshBasicMaterial({ color: 0x0a0618 }), posts = [], lanG = pointsOf(NLAN * 2, 1);
  for (let i = 0; i < NLAN; i++) posts.push(add(new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 1, 8).translate(0, 0.5, 0), postMat)));
  // fireflies over the garden
  const NF = 70, flies = pointsOf(NF, 10), FLY = Array.from({ length: NF }, () => ({ u: R() * 1.6 - 0.3, v: R() * 1.6 - 0.3, h: 30 + R() * 160, ph: R() * TAU, sp: 0.2 + R() * 0.5 }));

  // ---------- sparks: small bright beads over the water, a glow round each and a trail behind ----------
  const sparkM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXS); sparkM.frustumCulled = false; add(sparkM);
  sparkM.setColorAt(0, C.set(0xffffff)); const sparkKeys = [];
  const sparkGlow = pointsOf(MAXS * 2, 1), trails = linesOf(MAXS * TR), deco = linesOf(MAXS * 4);
  // ---------- blooms: petals of light that open and rise; a ring on the water and a bright heart ----------
  const petalGeo = new THREE.SphereGeometry(1, 14, 8); petalGeo.scale(0.5, 0.1, 0.22); petalGeo.translate(0.5, 0, 0);
  const petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MAXB * PET);
  petals.setColorAt(0, C.set(0xffffff)); petals.frustumCulled = false; add(petals);
  const ringGeo = new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), rings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MAXB);
  rings.setColorAt(0, C.set(0xffffff)); rings.frustumCulled = false; add(rings);
  const hearts = pointsOf(MAXB + MAXSH, 1), links = linesOf(MAXL + MAXSH);
  const ret = add(new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6ec, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));

  const post = K.post(renderer, scene, camera, { bloom: [0.5, 0.35, 0.9], vignette: 0.7, grain: 0.016 });

  // ---------- the camera: looking down at the pond at an angle, the whole pond fitted into the room under the HUD ----------
  let W = 0, H = 0, FW0 = 0, FH0 = 0, rect = null, d = 1000, offX = 0, offY = 0;
  const PITCH = THREE.MathUtils.degToRad(58), TANH = Math.tan(THREE.MathUtils.degToRad(15));
  function fit() {
    const w = innerWidth, h = innerHeight, r = S.playRect();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); camera.aspect = W / H; FW0 = 0; }
    if (S.FW === FW0 && S.FH === FH0 && rect && rect.w === r.w && rect.h === r.h && rect.y === r.y) return;
    FW0 = S.FW; FH0 = S.FH; rect = r;
    // find the distance at which the pond's four corners fit the room, then shift the view so the pond sits in its middle
    let lo = 100, hi = 60000;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; aim(m, 0, 0); const b = box(); if (b.x1 - b.x0 <= r.w * 0.97 && b.y1 - b.y0 <= r.h * 0.97) hi = m; else lo = m; }
    d = hi; aim(d, 0, 0); const b = box();
    offX = (r.x + r.w / 2) - (b.x0 + b.x1) / 2; offY = (r.y + r.h / 2) - (b.y0 + b.y1) / 2; aim(d, offX, offY);
  }
  function aim(dist, ox, oy) {
    camera.position.set(0, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist); camera.lookAt(0, 0, 0); camera.near = Math.max(5, dist * 0.05); camera.far = dist + 30000;
    camera.setViewOffset(W, H, -ox, -oy, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function box() { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const s = toScreenW(x * S.FW / 2, 0, z * S.FH / 2); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); } return { x0, x1, y0, y1 }; }
  function toScreenW(x, y, z) { V.set(x, y, z).project(camera); return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H }; }
  const toScreen = (x, y) => toScreenW(x - S.FW / 2, 30, y - S.FH / 2);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function toWorld(sx, sy) { ndc.set(sx / W * 2 - 1, 1 - sy / H * 2); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return null; return [hit.x + S.FW / 2, hit.z + S.FH / 2]; }

  let gardenKey = -1, lastLevel = -1;
  function render(dt) {
    fit();
    const t = S.t, mv = CALM() ? 0.3 : 1, FW = S.FW, FH = S.FH, hx = FW / 2, hz = FH / 2, G = S.GARDENS[S.gardenOf(S.level)];
    const beat = window.ArcadeSound ? window.ArcadeSound.beat : -1, pulse = beat >= 0 ? 1 + 0.25 * Math.pow(1 - beat, 3) : 1 + 0.1 * Math.sin(t * 4);
    if (gardenKey !== G) { gardenKey = G; skyU.uTop.value.copy(lin(G.sky[0])); skyU.uMid.value.copy(lin(G.sky[1])); skyU.uBot.value.copy(lin(G.sky[2], 0.8)); hillU.uCol.value.copy(lin(G.sky[1], 0.25)); waterU.uDeep.value.copy(lin(G.pond)); waterU.uRim.value.copy(lin(G.rim)); rimLine.material.color.copy(lin(G.rim, 2.2)); }
    if (lastLevel !== S.level || FW !== water.scale.x) {
      lastLevel = S.level; water.scale.set(FW, 1, FH); waterU.uSize.value.set(FW, FH); rimLine.scale.set(FW + 4, 1, FH + 4); rimLine.position.y = 9.05;   // on top of the rim, where it can be seen (at y 2 it sat inside the rim boxes)
      const T2 = 26; [[0, -hz - T2 / 2, FW + T2 * 2, T2], [0, hz + T2 / 2, FW + T2 * 2, T2], [-hx - T2 / 2, 0, T2, FH], [hx + T2 / 2, 0, T2, FH]].forEach(([x, z, w, dd], i) => { rimBoxes[i].position.set(x, 2, z); rimBoxes[i].scale.set(w, 14, dd); });
      for (let i = 0; i < NLAN; i++) { const k = i / NLAN, per = 2 * (FW + FH), p = k * per; let x, z; if (p < FW) { x = -hx + p; z = -hz - 46; } else if (p < FW + FH) { x = hx + 46; z = -hz + p - FW; } else if (p < 2 * FW + FH) { x = hx - (p - FW - FH); z = hz + 46; } else { x = -hx - 46; z = hz - (p - 2 * FW - FH); }
        posts[i].position.set(x, 0, z); posts[i].scale.set(1, 70, 1); posts[i].userData.p = [x, z]; }
    }
    waterU.uT.value = t * mv;
    // lily pads
    for (let i = 0; i < 16; i++) { const p = PADS[i]; P.set((p.u - 0.5) * FW + Math.sin(t * 0.1 + p.w) * 8, 0.6, (p.v - 0.5) * FH + Math.cos(t * 0.08 + p.w) * 8); Qn.setFromEuler(E.set(0, p.a + t * 0.02 * mv, 0)); Sc.set(p.r, 1, p.r); M.compose(P, Qn, Sc); pads.setMatrixAt(i, M); }
    pads.instanceMatrix.needsUpdate = true;
    // lantern lights, a little flicker
    { const pa = lanG.geometry.attributes.position.array, ca = lanG.geometry.attributes.color.array, rc = lin(G.rim, 1);
      for (let i = 0; i < NLAN; i++) { const [x, z] = posts[i].userData.p || [0, 0], f = 0.85 + 0.15 * Math.sin(t * 7 + i * 2.3); pa.set([x, 76, z, x, 1, z], i * 6); ca.set([1.6 * f, 1.25 * f, 0.8 * f, rc.r * 0.5, rc.g * 0.5, rc.b * 0.5], i * 6); }
      lanG.material.size = 70; lanG.geometry.attributes.position.needsUpdate = lanG.geometry.attributes.color.needsUpdate = true; }
    { const pa = flies.geometry.attributes.position.array, ca = flies.geometry.attributes.color.array;
      for (let i = 0; i < NF; i++) { const f = FLY[i], k = 0.5 + 0.5 * Math.sin(t * 2 * f.sp * 3 + f.ph); pa.set([(f.u - 0.5) * FW + Math.sin(t * f.sp + f.ph) * 40, f.h + Math.sin(t * f.sp * 1.7 + f.ph) * 20, (f.v - 0.5) * FH + Math.cos(t * f.sp * 0.8 + f.ph) * 40], i * 3); ca.set([1.2 * k, 1.1 * k, 0.5 * k], i * 3); }
      flies.material.size = 12; flies.geometry.attributes.position.needsUpdate = flies.geometry.attributes.color.needsUpdate = true; }

    // sparks
    const sp = S.sparks, sgp = sparkGlow.geometry.attributes.position.array, sgc = sparkGlow.geometry.attributes.color.array, tp = trails.geometry.attributes.position.array, tc = trails.geometry.attributes.color.array, dp = deco.geometry.attributes.position.array, dc = deco.geometry.attributes.color.array;
    let ns = 0, nt = 0, nd = 0, recol = false;
    for (const s of sp) {
      if (!s.alive || ns >= MAXS) continue;
      const K1 = S.KINDS[s.kind], y = 16 + Math.sin(t * 2.2 + s.ph) * 4 * mv, x = s.x - hx, z = s.y - hz, r = S.SPARK_R * (s.kind === "w" ? 1.35 : 1) * pulse;
      P.set(x, y, z); Sc.setScalar(r * 0.7); Qn.identity(); M.compose(P, Qn, Sc); sparkM.setMatrixAt(ns, M);
      if (sparkKeys[ns] !== s.kind) { sparkKeys[ns] = s.kind; sparkM.setColorAt(ns, lin(K1.c, 2.4)); recol = true; }
      const c = lin(s.c, 1); sgp.set([x, y, z, x, 1.2, z], ns * 6); sgc.set([c.r * 1.3, c.g * 1.3, c.b * 1.3, c.r * 0.45, c.g * 0.45, c.b * 0.45], ns * 6);
      const tr = s.trail; for (let i = 0; i + 3 < tr.length && nt < MAXS * TR; i += 2) { const a = (i + 2) / tr.length * 0.55; tp.set([tr[i] - hx, y, tr[i + 1] - hz, tr[i + 2] - hx, y, tr[i + 3] - hz], nt * 6); tc.set([c.r * a, c.g * a, c.b * a, c.r * a, c.g * a, c.b * a], nt * 6); nt++; }
      if (s.kind === "p" && nd < MAXS * 4 - 3) { for (let i = 0; i < 3; i++) { const a = t * 2.4 + s.ph + i * TAU / 3, a2 = a + 0.5, rr = r * 1.9; dp.set([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, x + Math.cos(a2) * rr, y, z + Math.sin(a2) * rr], nd * 6); dc.set([1.2, 1.6, 0.3, 1.2, 1.6, 0.3], nd * 6); nd++; } }
      if (s.kind === "s" && nd < MAXS * 4 - 1) { dp.set([x - r * 2.4, y, z, x + r * 2.4, y, z], nd * 6); dc.set([1.4, 1.1, 0.3, 1.4, 1.1, 0.3], nd * 6); nd++; dp.set([x, y, z - r * 2.4, x, y, z + r * 2.4], nd * 6); dc.set([1.4, 1.1, 0.3, 1.4, 1.1, 0.3], nd * 6); nd++; }
      ns++;
    }
    sparkM.count = ns; sparkM.instanceMatrix.needsUpdate = true; if (recol) sparkM.instanceColor.needsUpdate = true;
    sparkGlow.geometry.setDrawRange(0, ns * 2); sparkGlow.material.size = S.SPARK_R * 7; sparkGlow.geometry.attributes.position.needsUpdate = sparkGlow.geometry.attributes.color.needsUpdate = true;
    trails.geometry.setDrawRange(0, nt * 2); trails.geometry.attributes.position.needsUpdate = trails.geometry.attributes.color.needsUpdate = true;
    deco.geometry.setDrawRange(0, nd * 2); deco.geometry.attributes.position.needsUpdate = deco.geometry.attributes.color.needsUpdate = true;

    // blooms: each one rises out of the water as it opens; the water glows under the biggest ones
    const bl = S.blooms, hp = hearts.geometry.attributes.position.array, hc = hearts.geometry.attributes.color.array; let np = 0, nb = 0, nh = 0;
    const lit = []; const { GROW, HOLD, FADE } = S;
    for (const b of bl) {
      if (nb >= MAXB) break;
      const fade = b.k < GROW + HOLD ? 1 : 1 - smooth((b.k - GROW - HOLD) / FADE), open = S.ease(b.k / (GROW * 1.6)), r = b.r;
      if (r < 0.5 && fade <= 0) continue;
      const x = b.x - hx, z = b.y - hz, lift = 8 + (b.kind === "tap" ? 70 : 34 + (b.depth % 5) * 9) * smooth(b.k / (GROW + HOLD * 0.6)) * mv, c = lin(b.c, 1);
      const phi = THREE.MathUtils.lerp(1.25, 0.18, open), P2 = b.petals, rot = b.rot + b.k * 0.6, L = Math.max(1, b.R * 0.95 * (0.35 + 0.65 * open)), wk = P2 > 6 ? 0.75 : 1;
      for (let i = 0; i < P2 && np < MAXB * PET; i++) { const a = rot + i * TAU / P2; P.set(x, lift, z); Qn.setFromEuler(E.set(0, -a, phi, "YZX")); Sc.set(L, L * 0.8, L * wk); M.compose(P, Qn, Sc); petals.setMatrixAt(np, M); C.copy(c).lerp(WHITE, 0.15).multiplyScalar(1.5 * fade); petals.setColorAt(np, C); np++; }
      P.set(x, 1.5, z); Qn.identity(); Sc.set(Math.max(1, r), 1, Math.max(1, r)); M.compose(P, Qn, Sc); rings.setMatrixAt(nb, M); rings.setColorAt(nb, C.copy(c).multiplyScalar(1.8 * fade)); nb++;
      if (nh < MAXB) { hp.set([x, lift + 4, z], nh * 3); hc.set([2 * fade, 2 * fade, 2 * fade], nh * 3); nh++; }
      lit.push([x, z, r, fade, c]);
    }
    petals.count = np; petals.instanceMatrix.needsUpdate = true; if (np) petals.instanceColor.needsUpdate = true;
    rings.count = nb; rings.instanceMatrix.needsUpdate = true; if (nb) rings.instanceColor.needsUpdate = true;
    lit.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
    for (let i = 0; i < NB; i++) { const L2 = lit[i]; if (L2) { waterU.uB.value[i].set(L2[0], L2[1], L2[2], 0.9 * L2[3]); waterU.uBC.value[i].copy(L2[4]); } else waterU.uB.value[i].w = 0; }
    // shards and the links of the chain
    const lp = links.geometry.attributes.position.array, lc = links.geometry.attributes.color.array; let nl = 0;
    for (const p of S.shards) { if (nh >= MAXB + MAXSH) break; const a = clamp(p.life / S.SHARD_LIFE, 0, 1); hp.set([p.x - hx, 20, p.y - hz], nh * 3); hc.set([1.3 * a, 2 * a, 0.3 * a], nh * 3); nh++;
      if (nl < MAXL + MAXSH) { lp.set([p.x - hx, 20, p.y - hz, p.x - p.vx * 0.06 - hx, 20, p.y - p.vy * 0.06 - hz], nl * 6); lc.set([1.4 * a, 2 * a, 0.4 * a, 0, 0, 0], nl * 6); nl++; } }
    hearts.geometry.setDrawRange(0, nh); hearts.material.size = 34; hearts.geometry.attributes.position.needsUpdate = hearts.geometry.attributes.color.needsUpdate = true;
    for (const l of S.links) { if (nl >= MAXL + MAXSH) break; const a = l.life / l.max, c = lin(l.c, 1.2 * a); lp.set([l.x0 - hx, 24, l.y0 - hz, l.x1 - hx, 24, l.y1 - hz], nl * 6); lc.set([c.r, c.g, c.b, c.r, c.g, c.b], nl * 6); nl++; }
    links.geometry.setDrawRange(0, nl * 2); links.geometry.attributes.position.needsUpdate = links.geometry.attributes.color.needsUpdate = true;
    // the aiming ring for keys and a controller
    const rt = S.reticle; ret.visible = S.state === "aim" && rt.on && !S.paused;
    if (ret.visible) { ret.position.set(rt.x - hx, 2.5, rt.y - hz); ret.scale.setScalar(S.TAP_R); ret.material.opacity = 0.45 + 0.3 * Math.sin(t * 5); }

    post.bloom.strength = 0.9 + (S.flash || 0) * 0.9;
    post.render(dt);
  }
  return { ok: true, render, toScreen, toWorld };
}
