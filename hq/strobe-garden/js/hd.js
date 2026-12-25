// Strobe Garden in 3D: the four lanes as a glowing road that runs to the hills, the seeds as spinning crystals, the long
// notes as ribbons of light, and the garden as real flowers that grow and open either side of the road as you play.
// The camera is fitted so the line where you hit sits exactly where the Original draws it (taps land on the same lanes).
// Colours: a neon tone curve keeps the lane colours as saturated as the Original's (filmic tone mapping turns them pastel).
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { mergeGeometries } from "../../kit/addons/utils/BufferGeometryUtils.js";
import { ShaderPass } from "../../kit/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;   // the neon pass below does the tone mapping
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x05001a, 0.016);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
  scene.add(new THREE.HemisphereLight(0x8a6aff, 0x0a0418, 0.5));
  const LEN = 40, MARGIN = 0.3, C = new THREE.Color(), M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), E = new THREE.Euler();
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);   // an sRGB colour from the page, in linear light
  const raw = (c, k = 1) => new THREE.Color(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k);   // as the page has it (the sky and road shaders work in sRGB, as a canvas does)
  const laneCol = S.LANE.map((c) => lin(c));
  const fogOff = (m) => { m.fog = false; return m; };
  // materials whose glow takes each instance's own colour
  const tint = (m, key) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor;\n#endif"); }; m.customProgramCacheKey = () => key; return m; };
  let LW = 1;   // world width of one lane, set by the fit

  // ---------- the sky: the Original's gradient, a glow over the end of the road, stars, a moon rising behind two lines of hills ----------
  const skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHz: { value: new THREE.Color() }, uBeat: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uTop, uMid, uHz; uniform float uBeat; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){ float y = max(vP.y, 0.0), ang = atan(vP.x, -vP.z);
        vec3 c = mix(uMid, uTop, smoothstep(0.0, 0.42, y));
        c += uHz * (exp(-y * 6.0) * exp(-ang * ang * 2.2) * (0.4 + uBeat * 0.1) + exp(-y * 20.0) * 0.07);
        vec3 q = floor(vP * 260.0); float s = step(0.996, h(q)) * smoothstep(0.02, 0.14, y); c += vec3(s) * (0.3 + 0.6 * h(q + 3.1));
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(2.2)), 1.0); }` }));
  sky.renderOrder = -3; scene.add(sky);
  const moonGlow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(0.32, 0.3, 0.38), depthWrite: false, blending: THREE.AdditiveBlending })));
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), fogOff(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.0, 1.15), depthWrite: false })));
  moonGlow.renderOrder = -2.5; moonDisc.renderOrder = -2.4; scene.add(moonGlow, moonDisc);
  const hillMat = (k) => new THREE.ShaderMaterial({ fog: false,   // they write depth, so the moon's glow stays behind them
    uniforms: { uCol: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() } },
    vertexShader: QUAD_VS,
    fragmentShader: `uniform vec3 uCol, uEdge; varying vec2 vUv;
      void main(){ float x = vUv.x * 70.0; float hgt = ${(0.6 + k * 0.05).toFixed(2)} + 0.13 * sin(x * ${(0.5 + k * 0.33).toFixed(2)} + ${k * 2}.0) + 0.07 * sin(x * 1.7 + ${k}.0) + 0.035 * sin(x * 4.1);
        if (vUv.y > hgt) discard; float px = (hgt - vUv.y) / max(fwidth(vUv.y), 1e-5); float e = smoothstep(1.4, 0.0, px);
        gl_FragColor = vec4(pow(uCol + uEdge * e, vec3(2.2)), 1.0); }` });
  // the far hills first, then the near ones over them; the near hills hide where the ground ends
  const hills = [0, 1].map((k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(700, 24), hillMat(k)); m.position.set(0, k ? 2 : 3.5, k ? -100 : -130); m.renderOrder = k ? -1.5 : -2; scene.add(m); return m; });

  // ---------- the ground and the road: floor, lane colours, edges, the beat lines and the line you hit on, all drawn in one shader ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 125), new THREE.MeshStandardMaterial({ color: 0x06021a, roughness: 0.95, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -40); scene.add(ground);
  const roadU = { uT: { value: 0 }, uBeatLen: { value: 0.5 }, uAp: { value: 1.5 }, uLen: { value: LEN }, uM: { value: MARGIN }, uCol: { value: S.LANE.map((c) => raw(c)) }, uPress: { value: [0, 0, 0, 0] }, uEdge: { value: new THREE.Color() }, uBeat: { value: 0 } };
  const road = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: roadU, transparent: true, depthWrite: false, fog: false,
    vertexShader: "varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vZ = wp.z; gl_Position = projectionMatrix * viewMatrix * wp; }",
    fragmentShader: `uniform float uT, uBeatLen, uAp, uBeat, uLen, uM; uniform vec3 uCol[4]; uniform float uPress[4]; uniform vec3 uEdge; varying vec2 vUv; varying float vZ;
      void main(){
        float lx = vUv.x * (4.0 + 2.0 * uM) - uM, pxL = max(fwidth(lx), 1e-5), ahead = -vZ / uLen, near = clamp(1.0 - ahead, 0.0, 1.0);
        float inRoad = step(0.0, lx) * step(lx, 4.0), front = step(0.0, ahead);
        int li = int(clamp(floor(lx), 0.0, 3.0)); vec3 c = uCol[li]; float p = uPress[li];
        // the floor, and each lane's colour rising toward the line (brighter while you hold it)
        vec3 base = vec3(0.012, 0.0, 0.05) + c * (0.07 + p * 0.22) * near * near * front * (1.0 + uBeat * 0.2);
        // lane edges: faint violet dividers, the song's colour on the outside with a soft glow
        float bi = floor(lx + 0.5), dpx = abs(lx - bi) / pxL, outer = 1.0 - step(0.5, bi) * step(bi, 3.5);
        vec3 add = mix(vec3(0.59, 0.51, 1.0) * (smoothstep(1.0, 0.0, dpx) * 0.35 + smoothstep(3.0, 0.0, dpx) * 0.1),
                       uEdge * (smoothstep(1.4, 0.0, dpx) * 0.95 + smoothstep(7.0, 0.0, dpx) * 0.3), outer);
        // beat lines rolling toward you, every fourth one a bar line in the song's colour
        float tr = uT + ahead * uAp, k = floor(tr / uBeatLen + 0.5), bpx = abs(tr - k * uBeatLen) / max(fwidth(tr), 1e-6), bar = 1.0 - step(0.5, mod(k, 4.0));
        add += mix(vec3(0.71, 0.67, 1.0) * 0.14, uEdge * 0.42, bar) * smoothstep(1.0 + bar * 0.6, 0.0, bpx) * (0.3 + near) * front * inRoad;
        // the line you hit on: a white core and a glow that pulses with the kick
        float hpx = abs(vZ) / max(fwidth(vZ), 1e-6), hitIn = step(-0.12, lx) * step(lx, 4.12);
        add += vec3(1.0) * (smoothstep(1.3, 0.0, hpx) * 0.95 + smoothstep(6.0, 0.0, hpx) * (0.2 + uBeat * 0.2)) * hitIn;
        float fade = 1.0 - smoothstep(0.78, 1.06, ahead);
        vec3 rgb = base * inRoad + add; float a = inRoad > 0.5 ? 0.9 : clamp(max(max(add.r, add.g), add.b), 0.0, 1.0);
        if (inRoad < 0.5) rgb /= max(a, 1e-3);   // outside the road only light: so "over" adds it
        gl_FragColor = vec4(pow(max(rgb, 0.0), vec3(2.2)), a * fade); }` }));
  road.rotation.x = -Math.PI / 2; road.renderOrder = 1; scene.add(road);
  const rings = laneCol.map((c) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 10, 48), fogOff(new THREE.MeshBasicMaterial({ color: c.clone() }))); m.renderOrder = 2; scene.add(m); return m; });
  const ringGlow = laneCol.map((c) => { const s = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: c.clone(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))); s.renderOrder = 2; scene.add(s); return s; });

  // ---------- seeds (crystals with a pool of light under each) and long notes ----------
  const MAXN = 160;
  const gemGeo = new THREE.OctahedronGeometry(1, 0); gemGeo.scale(0.4, 0.24, 0.4);
  const gems = new THREE.InstancedMesh(gemGeo, tint(new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.3, emissive: 0xffffff, emissiveIntensity: 1.25 }), "sg-gem"), MAXN);
  gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage); gems.frustumCulled = false; gems.setColorAt(0, C.set(1, 1, 1)); gems.renderOrder = 3; scene.add(gems);
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ map: K.softTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), MAXN);
  pools.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pools.frustumCulled = false; pools.setColorAt(0, C.set(1, 1, 1)); pools.renderOrder = 2; scene.add(pools);
  const holds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), fogOff(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })), 24);
  holds.frustumCulled = false; holds.setColorAt(0, C.set(1, 1, 1)); holds.renderOrder = 2; scene.add(holds);

  // ---------- the garden: stems, petals and hearts, grown into fixed spots either side of the road ----------
  const NS = 78, PET = 6;
  const petalGeo = mergeGeometries(Array.from({ length: PET }, (_, k) => { const g = new THREE.SphereGeometry(1, 10, 6); g.scale(0.15, 0.045, 0.34); g.translate(0, 0, 0.31); g.rotateX(-0.35); g.rotateY((k / PET) * Math.PI * 2); return g; }));
  const heads = new THREE.InstancedMesh(petalGeo, tint(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 1.0 }), "sg-petal"), NS);
  const hearts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.45) }), NS);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.035, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: lin([120, 230, 100]) }), NS);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5).scale(0.06, 0.015, 0.2).translate(0, 0, 0.18), new THREE.MeshBasicMaterial({ color: lin([60, 200, 90]) }), NS * 2);
  for (const m of [heads, hearts, stems, leaves]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); }
  heads.setColorAt(0, C.set(1, 1, 1));
  let spots = null;
  function makeSpots() {   // spots either side of the road, nearest the lanes first, alternating sides
    let s = 7; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; const out = [];
    for (let i = 0; out.length < NS && i < 4000; i++) {
      const side = i % 2 ? 1 : -1, z = 1.2 - Math.pow(R(), 1.3) * 26, w = 2 * LW + 0.45 + Math.pow(R(), 0.8) * (4.2 + Math.max(0, -z) * 0.18), x = side * w;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.9)) continue;
      out.push({ x, z, size: 0.55 + R() * 0.45, stem: 0.35 + R() * 0.55, lean: (R() - 0.5) * 0.5, spin: R() * Math.PI * 2, hue: Math.floor(R() * 4) });
    }
    out.sort((a, b) => Math.abs(a.x) + Math.abs(a.z) * 0.15 - (Math.abs(b.x) + Math.abs(b.z) * 0.15)); return out;
  }

  // ---------- sparks: bursts at the line on every hit ----------
  const MAXP = 500, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), parts = [];
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(pGeo, fogOff(new THREE.PointsMaterial({ size: 0.14, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })));
  pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts);
  const flashes = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), fogOff(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, life: 0 }; });
  let fi = 0;
  const laneXw = (l) => (l + 0.5 - 2) * LW;
  function burst(lane, r) {
    const n = r === "p" ? 26 : r === "g" ? 16 : 8, c = laneCol[lane];
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = (r === "p" ? 3.2 : 2.2) * (0.4 + Math.random() * 0.8);
      parts.push({ x: laneXw(lane), y: 0.3 * LW, z: 0, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v * 1.2 + 1, vz: (Math.random() - 0.5) * 1.2, life: 0.6 + Math.random() * 0.3, max: 0.9, c }); }
    if (parts.length > MAXP) parts.splice(0, parts.length - MAXP);
    const f = flashes[fi++ % flashes.length]; f.m.visible = true; f.life = 0.35; f.m.position.set(laneXw(lane), 0.3 * LW, 0.01); f.m.material.color.copy(c).multiplyScalar(1.6); f.lane = lane;
  }

  // ---------- post: bloom, then a tone curve that keeps neon colours saturated (bright cores still burn toward white) ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.44, 0.4, 0.8], vignette: 0.7, grain: 0.02 });
  const neon = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);   // just before the output pass

  // ---------- fit: the hit line where the Original puts it, the same lane width on screen ----------
  let W = 0, H = 0, lastL = "";
  function fit() {
    const w = innerWidth, h = innerHeight, L = S.L, key = [w, h, L.x0, L.lw, L.hitY].join();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (key === lastL) return; lastL = key;
    camera.aspect = W / H; camera.position.set(0, 3.1, 5.4); camera.lookAt(0, 0, -16); camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const pr = (x) => { V.set(x, 0, 0).project(camera); return [(V.x * 0.5 + 0.5) * W, (-V.y * 0.5 + 0.5) * H]; };
    const a = pr(-2), b = pr(2); LW = (4 * L.lw) / (b[0] - a[0]);
    camera.setViewOffset(W, H, 0, a[1] - L.hitY, W, H); camera.updateProjectionMatrix();
    // the road, the receptor rings and their glow for this lane width
    road.scale.set((4 + 2 * MARGIN) * LW, LEN + 6, 1); road.position.set(0, 0.004, -(LEN + 6) / 2 + 3);
    rings.forEach((r, i) => r.position.set(laneXw(i), 0.3 * LW, 0));
    ringGlow.forEach((s, i) => s.position.set(laneXw(i), 0.3 * LW, -0.05));
    // the moon where the Original puts it: right of the road, low over the hills
    const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(24)) * camera.aspect), az = hf * 0.56, D = 330, el = THREE.MathUtils.degToRad(3.8), mr = D * Math.tan(THREE.MathUtils.degToRad(2.3));
    moonDisc.position.set(D * Math.sin(az), 3.1 + D * Math.tan(el), 5.4 - D * Math.cos(az)); moonDisc.scale.setScalar(mr); moonDisc.lookAt(camera.position);
    moonGlow.position.copy(moonDisc.position).addScaledVector(V.copy(camera.position).sub(moonDisc.position).normalize(), 2); moonGlow.scale.setScalar(mr * 7);
    spots = makeSpots();
  }
  let themeKey = "";
  function theme() {
    const s = S.song; if (s.id === themeKey) return; themeKey = s.id; const T = s.T, dark = (c, k) => c.map((v) => v * k);
    skyU.uTop.value.copy(raw(T.sky[0])); skyU.uMid.value.copy(raw(T.sky[1])); skyU.uHz.value.copy(raw(T.sky[2]));
    roadU.uEdge.value.copy(raw(T.a));
    hills[0].material.uniforms.uCol.value.copy(raw(dark(T.sky[1], 0.45))); hills[0].material.uniforms.uEdge.value.copy(raw(T.a, 0.12));
    hills[1].material.uniforms.uCol.value.copy(raw(dark(T.sky[0], 0.5))); hills[1].material.uniforms.uEdge.value.copy(raw(T.a, 0.25));
    scene.fog.color.copy(lin(dark(T.sky[0], 0.5)));   // the ground fades into the near hills
  }

  // ---------- a frame ----------
  let chartRef = null, clock = 0;
  function render(dt) {
    fit(); theme(); clock += dt;
    const ch = S.chart, play = (S.state === "play" || S.state === "done") && ch, t = play ? S.t : clock * 0.7, ap = S.approach(), calm = !!window.ARCADE_CALM;
    roadU.uT.value = t; roadU.uAp.value = ap; roadU.uBeatLen.value = ch ? 60 / ch.bpm : 0.5; roadU.uBeat.value = calm ? 0 : S.beat; skyU.uBeat.value = calm ? 0 : S.beat;
    for (let i = 0; i < 4; i++) { const p = S.press[i]; roadU.uPress.value[i] = p; rings[i].scale.setScalar(0.3 * LW * (1 + p * 0.12)); rings[i].material.color.copy(laneCol[i]).multiplyScalar(0.85 + p * 1.4);
      ringGlow[i].material.opacity = 0.3 + p * 0.6; ringGlow[i].scale.setScalar(LW * (1.25 + p * 1.1)); }
    const zOf = (tt) => -((tt - t) / ap) * LEN;
    let ng = 0, nh = 0;
    const seed = (lane, z, k, scale, col) => {   // one crystal and its pool of light
      M.compose(V.set(laneXw(lane), 0.24 * LW, z), Q.setFromEuler(E.set(0, k, 0)), SC.setScalar(LW * scale)); gems.setMatrixAt(ng, M); gems.setColorAt(ng, col);
      const far = Math.min(1, Math.max(0, -z / LEN)); M.compose(V.set(laneXw(lane), 0.012, z), Q.identity(), SC.set(1.9 * LW * scale, 1, 1.5 * LW * scale)); pools.setMatrixAt(ng, M); pools.setColorAt(ng, C.copy(col).multiplyScalar(0.5 * (1 - far * 0.6))); ng++;
    };
    if (play) {
      if (ch !== chartRef) chartRef = ch;
      const from = Math.max(0, S.firstOpen - 12);
      for (let i = from; i < ch.notes.length && ng < MAXN; i++) {
        const n = ch.notes[i]; if (n.t > t + ap * 1.02) break;
        if (n.res && n.res !== "m" && !n._b3) { n._b3 = true; if (t - n.t < 0.35) burst(n.lane, n.res); }   // only fresh hits (after a long gap there is nothing to replay)
        if (n.end) { if (n.done && n.res === "m") continue; const za = n.hold ? 0 : zOf(n.t), zb = Math.max(zOf(n.end), -LEN); if (zOf(n.end) > 0.5 || (n.tail !== null && n.tail !== undefined && !n.hold)) continue;
          if (nh < 24) { M.compose(V.set(laneXw(n.lane), 0.05, (za + zb) / 2), Q.identity(), SC.set(0.42 * LW, 0.06, Math.max(0.05, za - zb))); holds.setMatrixAt(nh, M); holds.setColorAt(nh, C.copy(laneCol[n.lane]).multiplyScalar(n.hold ? 1.1 : 0.55)); nh++; }
          if (!n.hold) seed(n.lane, za, t * 2 + i, 1, laneCol[n.lane]);
          continue; }
        if (n.done && n.res !== "m") continue;
        const z = zOf(n.t); if (z > 3) continue; const miss = n.res === "m";
        seed(n.lane, z, t * 2 + i, miss ? 0.8 : 1, miss ? C.setRGB(0.12, 0.09, 0.2) : laneCol[n.lane]);
      }
    } else {   // on the menus: a few seeds drifting down the road
      for (let k = 0; k < 6; k++) { const u = (k * 0.17 + clock * 0.35) % 1, lane = (k * 7) % 4; seed(lane, -u * LEN, clock * 2 + k, 0.9, laneCol[lane]); }
    }
    for (const m of [gems, pools]) { m.count = ng; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    holds.count = nh; holds.instanceMatrix.needsUpdate = true; if (holds.instanceColor) holds.instanceColor.needsUpdate = true;
    // the garden
    const fl = S.flowers, menu = !play; let nf = 0;
    for (let k = 0; k < spots.length; k++) {
      const o = spots[k], f = menu ? { t: 1, wilt: 0, c: S.LANE[o.hue] } : fl[k]; if (!f) break;
      const b = f.t, g = b * b * (3 - 2 * b), wl = f.wilt || 0; if (g < 0.02) continue;
      const sway = Math.sin(clock * 1.3 + k) * 0.06, sh = o.stem * g * (1 - wl * 0.3), hx = o.x + Math.sin(o.lean + sway) * sh, hz = o.z, hy = sh;
      M.compose(V.set(o.x, 0, o.z), Q.setFromEuler(E.set(Math.sin(o.lean) * 0.4, 0, -Math.sin(o.lean + sway) * 0.6)), SC.set(1, Math.max(0.01, sh), 1)); stems.setMatrixAt(nf, M);
      M.compose(V.set(o.x, sh * 0.35, o.z), Q.setFromEuler(E.set(0, o.spin, 0.5)), SC.setScalar(g)); leaves.setMatrixAt(nf * 2, M);
      M.compose(V.set(o.x, sh * 0.55, o.z), Q.setFromEuler(E.set(0, o.spin + Math.PI, 0.5)), SC.setScalar(g * 0.8)); leaves.setMatrixAt(nf * 2 + 1, M);
      const open = g * o.size * (1 - wl * 0.3);
      M.compose(V.set(hx, hy, hz), Q.setFromEuler(E.set(-0.5 - wl * 0.6, o.spin + clock * 0.15, 0)), SC.setScalar(open)); heads.setMatrixAt(nf, M);
      heads.setColorAt(nf, C.setRGB(f.c[0] / 255, f.c[1] / 255, f.c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(1 - wl * 0.6));
      M.compose(V.set(hx, hy + 0.02, hz), Q.identity(), SC.setScalar(open * 0.9)); hearts.setMatrixAt(nf, M);
      nf++;
    }
    for (const m of [heads, hearts, stems]) { m.count = nf; m.instanceMatrix.needsUpdate = true; } leaves.count = nf * 2; leaves.instanceMatrix.needsUpdate = true; if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    // sparks and rings
    let np = 0;
    for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 6 * dt; p.vx *= Math.pow(0.2, dt); p.vz *= Math.pow(0.2, dt); }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
    for (const p of parts) { if (np >= MAXP) break; const k = p.life / p.max; pPos[np * 3] = p.x; pPos[np * 3 + 1] = Math.max(0.02, p.y); pPos[np * 3 + 2] = p.z; pCol[np * 3] = p.c.r * 1.6 * k; pCol[np * 3 + 1] = p.c.g * 1.6 * k; pCol[np * 3 + 2] = p.c.b * 1.6 * k; np++; }
    pGeo.setDrawRange(0, np); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    for (const f of flashes) { if (!f.m.visible) continue; f.life -= dt; if (f.life <= 0) { f.m.visible = false; continue; } const k = f.life / 0.35; f.m.scale.setScalar(0.3 * LW * (1 + (1 - k) * 1.8)); f.m.material.opacity = k; }
    // the beat: a touch more bloom on every kick
    post.bloom.strength = 0.44 + (calm ? 0 : S.beat * 0.2);
    post.render(dt);
  }
  return { ok: true, render };
}
