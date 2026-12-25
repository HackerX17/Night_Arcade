// Lumen Spire in 3D: the same tower, built floor by floor out of lit glass boxes over a real city at night. Every floor
// is one instance of a single mesh whose shader paints its windows and neon edges, so a tower hundreds of floors tall is
// one draw call. The crane is a gold lattice; the sky, stars, clouds, aurora and the edge of space follow the height as
// the Original's do, and the camera frames the tower exactly where the Original draws it, turned a little so the sides
// and the roof show.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { ShaderPass } from "../../kit/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const TAU = Math.PI * 2, DEPTH = 120, MAXF = 1600, MAXD = 16, MAXP = 260, MAXR = 48, MX = 430;
const LIME = [182, 255, 0], GOLD = [255, 210, 63], RED = [255, 60, 80];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0426);
  scene.fog = new THREE.Fog(0x2a0e4c, 3000, 20000);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 80000);
  const { FH, FGAP, ZONES, WARM, COOL, cam, crane } = S, HH = FH - FGAP;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const soft = K.softTexture();
  const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3(), E = new THREE.Euler(), V = new THREE.Vector3(), TGT = new THREE.Vector3();
  let sd = 11; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

  // ---------- the sky: drawn on the screen as the Original draws it (its colours for each landmark, twinkling stars, the
  // aurora, the curve of the world from the edge of space), and the city fades into exactly that sky with distance ----------
  const auroraTex = (() => { const c = document.createElement("canvas"); c.width = 512; c.height = 160; const g = c.getContext("2d"); g.globalCompositeOperation = "lighter";
    const K1 = Math.PI * 4 / 512; for (let x = 0; x < 512; x += 2) { const top = 30 + 22 * Math.sin(x * K1) + 14 * Math.sin(x * K1 * 2 + 1), len = 70 + 40 * Math.sin(x * K1 / 2 + 2), gr = g.createLinearGradient(0, top, 0, top + len); gr.addColorStop(0, "rgba(255,80,210,0)"); gr.addColorStop(0.25, "rgba(255,80,210,.16)"); gr.addColorStop(0.6, "rgba(60,255,170,.32)"); gr.addColorStop(1, "rgba(60,255,170,0)"); g.fillStyle = gr; g.fillRect(x, top, 2, len); }
    const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; return t; })();
  const skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uSize: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: 1 }, uSp: { value: 0 }, uAu: { value: 0 }, uSa: { value: 0 }, uT: { value: 0 }, uOff: { value: 0 }, uCell: { value: 40 }, uAurora: { value: auroraTex } };
  const SKY_GLSL = `uniform vec3 uTop, uMid, uBot; uniform vec2 uSize; uniform float uDpr, uSp, uAu, uSa, uT, uOff, uCell; uniform sampler2D uAurora;
    float skyH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec3 skyAt(vec2 fc){
      vec2 p = vec2(fc.x, uSize.y * uDpr - fc.y) / uDpr; float v = clamp(p.y / uSize.y, 0.0, 1.0);
      vec3 col = v < 0.6 ? mix(uTop, uMid, v / 0.6) : mix(uMid, uBot, (v - 0.6) / 0.4);
      vec2 q = vec2(p.x, p.y - uOff), cell = floor(q / uCell), d = q - cell * uCell - (vec2(skyH(cell + 3.1), skyH(cell + 7.7)) * (uCell - 4.0) + 2.0);
      float h = skyH(cell), r = 0.5 + pow(skyH(cell + 1.3), 3.0) * 1.5, rr = max(r, 1.0);
      if (h < 0.62 && d.x >= 0.0 && d.y >= 0.0 && d.x < rr && d.y < rr) { float k = skyH(cell + 5.5); vec3 sc = k < 0.14 ? vec3(1.0, 0.51, 0.79) : (k < 0.3 ? vec3(0.46, 0.72, 1.0) : vec3(1.0));
        col = mix(col, sc, clamp(uSa * (0.55 + 0.45 * sin(uT * 1.3 + h * 40.0)) * min(1.0, r * r), 0.0, 1.0)); }
      if (uAu > 0.0) { float w = max(uSize.x, 700.0), ay = (p.y - uSize.y * 0.04) / (uSize.y * 0.34);
        if (ay > 0.0 && ay < 1.0) { vec4 a = texture2D(uAurora, vec2(fract((p.x + mod(uT * 12.0, w)) / w), 1.0 - ay)); col += a.rgb * a.a * uAu; } }
      if (uSp > 0.0) { float R = max(uSize.x, uSize.y) * 2.4, dd = length(p - vec2(uSize.x * 0.5, uSize.y * 0.93 + R)), u = (dd - R * 0.985) / (R * 0.045);
        col = mix(col, vec3(0.0009, 0.0012, 0.0103), uSp * step(dd, R));
        col += vec3(0.061, 0.305, 1.0) * 0.32 * clamp(u < 0.45 ? u / 0.45 : (1.0 - u) / 0.55, 0.0, 1.0) * uSp;
        col += vec3(0.305, 0.716, 1.0) * 0.5 * uSp * (1.0 - smoothstep(0.25, 1.0, abs(dd - R)));
        for (int i = 0; i < 4; i++) { float fi = float(i), su = mod(uT * (0.018 + fi * 0.007) + fi * 0.29, 1.2) - 0.1; vec2 s = p - vec2(su * uSize.x, uSize.y * (0.12 + fi * 0.13) + sin(su * 3.0 + fi) * 20.0);
          if (s.x >= 0.0 && s.y >= 0.0 && s.x < 2.0 && s.y < 2.0) col = mix(col, vec3(1.0), uSp * (sin(uT * 3.0 + fi) > 0.6 ? 0.95 : 0.45)); } }
      return col; }
  `;
  const skyQuad = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: skyU, depthTest: false, depthWrite: false,
    vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: SKY_GLSL + "void main(){ gl_FragColor = vec4(skyAt(gl_FragCoord.xy), 1.0); }" })));
  skyQuad.frustumCulled = false; skyQuad.renderOrder = -100;
  // things far off fade into the sky behind them, not into one flat colour
  const skyFog = (mat) => { mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, skyU);
    sh.fragmentShader = SKY_GLSL + sh.fragmentShader.replace("#include <fog_fragment>", "#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, skyAt(gl_FragCoord.xy), smoothstep(fogNear, fogFar, vFogDepth));\n#endif"); };
    mat.customProgramCacheKey = () => "lsSkyFog"; return mat; };

  // ---------- the city: lit streets, blocks of towers behind and beside the plaza, searchlights, traffic ----------
  const city = add(new THREE.Group()); let plazaGlow;
  { const N = 1024, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    g.fillStyle = "#06031a"; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 2600; i++) { const x = R() * N, y = R() * N; if (x % 64 < 7 || y % 64 < 7) continue; g.fillStyle = R() < 0.5 ? `rgba(255,200,120,${0.2 + R() * 0.45})` : `rgba(140,160,255,${0.18 + R() * 0.35})`; g.fillRect(x, y, 1.6, 1.6); }
    for (let i = 0; i < 16; i++) { const p = i * 64, av = i % 4 === 0, col = av ? (i % 8 === 0 ? "255,60,200" : "0,200,255") : "255,160,60"; g.fillStyle = `rgba(${col},${av ? 0.55 : 0.28})`; g.fillRect(p - (av ? 2 : 1), 0, av ? 4 : 2, N); g.fillRect(0, p - (av ? 2 : 1), N, av ? 4 : 2); }
    const tex = canvasTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 14); tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    add(new THREE.Mesh(new THREE.PlaneGeometry(42000, 42000).rotateX(-Math.PI / 2), skyFog(new THREE.MeshBasicMaterial({ map: tex, color: 0xcfc6ff }))), city).position.set(94, 0, 94);
    const plaza = add(new THREE.Mesh(new THREE.PlaneGeometry(640, 520).rotateX(-Math.PI / 2), skyFog(new THREE.MeshBasicMaterial({ color: 0x0b0622 }))), city); plaza.position.y = 0.4;
    const pg = plazaGlow = add(new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: lin([150, 60, 200], 0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), city); pg.position.y = 0.8;
    const wc = document.createElement("canvas"); wc.width = 256; wc.height = 512; const wg = wc.getContext("2d"); wg.fillStyle = "#05030f"; wg.fillRect(0, 0, 256, 512);
    for (let col = 1; col < 8; col++) for (let row = 0; row < 32; row++) { const r = R(); if (r < 0.6) continue; wg.fillStyle = r < 0.8 ? `rgba(255,${190 + R() * 50 | 0},${110 + R() * 60 | 0},${0.5 + R() * 0.5})` : r < 0.93 ? `rgba(120,190,255,${0.5 + R() * 0.4})` : `rgba(255,80,210,${0.6 + R() * 0.4})`; wg.fillRect(col * 32 + 7, row * 16 + 4, 18, 8); }
    const win = canvasTex(wc); win.wrapS = win.wrapT = THREE.RepeatWrapping;
    const towerMat = skyFog(new THREE.MeshBasicMaterial({ map: win, color: 0xe8e0ff }));
    const HC = [160, 300, 480, 720, 1000], NT = q === "low" ? 60 : q === "medium" ? 110 : 160;
    HC.forEach((hc, ci) => { const geo = new THREE.BoxGeometry(1, hc, 1).translate(0, hc / 2, 0), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const face = Math.floor(i / 4); if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, uv.getX(i) * 0.45 + ci * 0.11 + 0.13, uv.getY(i) * hc / 400 + ci * 0.37); }
      const im = new THREE.InstancedMesh(geo, towerMat, NT);
      for (let i = 0; i < NT; i++) { let x, z, k = 0;
        do { const a = R() * TAU, r = 420 + Math.pow(R(), 0.8) * 9000; x = Math.cos(a) * r; z = Math.sin(a) * r; }   // keep the plaza, the mast and the view of the tower clear
        while (k++ < 50 && ((Math.abs(x) < 320 && Math.abs(z) < 300) || (Math.abs(x - MX) < 100 && Math.abs(z) < 100) || (z > -200 && Math.abs(x - z * 0.22) < 420 + z * 0.55)));
        P.set(x, 0, z); Sc.set(60 + R() * 90, 0.75 + R() * 0.5, 60 + R() * 90); M.compose(P, Qn, Sc); im.setMatrixAt(i, M); }
      add(im, city); });
  }
  const beams = [[-900, -700, 0.31, 0, [180, 140, 255]], [1200, -1000, 0.23, 2, [120, 220, 255]]].map(([x, z, sp, ph, col]) => {
    const g = add(new THREE.Group(), city); g.position.set(x, 0, z); const b = K.beam(lin(col), 6000, 300, 0.4); b.rotation.x = Math.PI; g.add(b); return { g, b, sp, ph }; });
  const NTR = 20, trP = new Float32Array(NTR * 3), trC = new Float32Array(NTR * 3);
  for (let i = 0; i < NTR; i++) trC.set(i % 2 ? [1, 0.94, 0.8] : [1, 0.24, 0.3], i * 3);
  const trG = new THREE.BufferGeometry(); trG.setAttribute("position", new THREE.BufferAttribute(trP, 3)); trG.setAttribute("color", new THREE.BufferAttribute(trC, 3));
  const traffic = add(new THREE.Points(trG, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, map: soft, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), city);

  // ---------- clouds round the cloud deck, and the wind ----------
  const cloudTex = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 96; const g = c.getContext("2d"); let s = 17; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) { const x = 40 + r() * 176, y = 40 + r() * 22, rad = 18 + r() * 26, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, "rgba(220,210,255,.5)"); gr.addColorStop(1, "rgba(220,210,255,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    return canvasTex(c); })();
  const clouds = []; for (let i = 0; i < 36; i++) { const front = i >= 32, m = skyFog(new THREE.SpriteMaterial({ map: cloudTex, color: 0xdcd2ff, transparent: true, opacity: 0, depthWrite: false })), sp = add(new THREE.Sprite(m)), w = (260 + R() * 380) * 1.7;
    sp.scale.set(w, w * 0.375, 1); clouds.push({ sp, m, x: -2600 + R() * 5200, y: 1350 + R() * 1400, z: front ? 260 + R() * 420 : -2600 + R() * 2300, a: 0.35 + R() * 0.4, v: 8 + R() * 16, front }); }
  const NS = 28, stP = new Float32Array(NS * 6), stC = new Float32Array(NS * 6), STR = []; for (let i = 0; i < NS; i++) STR.push({ x: R(), y: R(), z: 160 + R() * 420, len: 40 + R() * 90, v: 0.5 + R() * 0.9 });
  const stG = new THREE.BufferGeometry(); stG.setAttribute("position", new THREE.BufferAttribute(stP, 3)); stG.setAttribute("color", new THREE.BufferAttribute(stC, 3));
  const streaks = add(new THREE.LineSegments(stG, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));

  // ---------- the tower: one instanced box per floor; the shader paints two rows of windows and the neon edges ----------
  const floorMat = new THREE.ShaderMaterial({
    uniforms: { uWarm: { value: lin(WARM) }, uCool: { value: lin(COOL) }, uDark: { value: lin([7, 5, 26]) }, uDarkWin: { value: lin([34, 40, 84], 0.55) } },
    defines: { HD: (DEPTH / 2).toFixed(1), HHALF: (HH / 2).toFixed(1) },
    vertexShader: `attribute vec4 aInfo; varying vec3 vL; varying vec3 vN; varying vec4 vInfo; varying vec3 vCol; varying float vW;
      void main(){ float sx = length(instanceMatrix[0].xyz); vL = vec3(position.x * sx, position.y, position.z); vN = normal; vInfo = aInfo; vW = sx;
        #ifdef USE_INSTANCING_COLOR
        vCol = instanceColor;
        #else
        vCol = vec3(0.0, 0.8, 1.0);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uWarm, uCool, uDark, uDarkWin; varying vec3 vL; varying vec3 vN; varying vec4 vInfo; varying vec3 vCol; varying float vW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float seed = vInfo.x, lit = vInfo.y, br = vInfo.z, fl = vInfo.w; vec3 c = vCol, an = abs(vN), body = mix(uDark, c, 0.06);
        float hw = vW * 0.5;
        if (an.y > 0.5) { float e = min(hw - abs(vL.x), HD - abs(vL.z)); gl_FragColor = vec4(body * 0.8 + c * (1.0 - smoothstep(0.0, 3.0, e)) * (0.45 + 0.5 * br), 1.0); return; }
        float front = step(0.5, an.z), u = mix(vL.z, vL.x, front), uw = mix(HD, hw, front), side = mix(0.6, 1.0, front), y0 = vL.y + HHALF;
        float cols = max(1.0, floor((uw * 2.0 - 12.0) / 13.0)), ci = clamp(floor(u / 13.0 + (cols - 1.0) * 0.5 + 0.5), 0.0, cols - 1.0), dx = (ci - (cols - 1.0) * 0.5) * 13.0;
        float row = step(17.0, y0), wy0 = 6.0 + row * 13.0, lob = step(1.5, fl);
        float inW = step(abs(u - dx), 3.5) * step(wy0, y0) * step(y0, wy0 + 9.0) * step(abs(dx) + 3.5, uw - 3.0) * (1.0 - lob * front * step(abs(dx), 22.0));
        float face = vN.x * 3.0 + vN.z * 7.0, k = h21(vec2(ci + seed * 97.0 + face, row * 1.7 + seed * 13.0)), tone = h21(vec2(ci * 1.7 + seed * 31.0 + face, row * 3.1 + 5.0));
        vec3 wc = tone < 0.6 ? uWarm : (tone < 0.84 ? uCool : mix(c, vec3(1.0), 0.35));
        float on = step(k, lit), bw = min(1.0, 0.5 + 0.45 * br) * 1.25 * side, lod = smoothstep(1.2, 3.5, max(fwidth(y0), fwidth(u)));
        vec3 col = mix(body, uDarkWin, inW * (1.0 - on));
        col = mix(col, wc * bw, inW * on);
        col = mix(col, mix(body, mix(uDarkWin, mix(uWarm, uCool, 0.3) * bw, clamp(lit, 0.0, 1.0)), 0.27), lod);   // far off, the windows blend instead of shimmering
        if (lob * front > 0.5) { col = mix(col, vec3(0.6, 0.9, 1.0) * 1.4, step(abs(u), 12.0) * step(y0, 24.0)); col = mix(col, c * 1.2, step(abs(u), uw - 6.0) * step(28.5, y0) * step(y0, 31.0)); }
        float e = min(uw - abs(u), HHALF - abs(vL.y)), core = 1.0 - smoothstep(0.7, 1.7, e), glow = 1.0 - smoothstep(0.0, 7.0, e);
        col += c * glow * (0.18 + 0.3 * br) * side;
        col = mix(col, mix(c, vec3(1.0), br > 1.25 ? 0.7 : 0.25) * (1.1 + 0.6 * br), core * side);
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const mkInst = (max) => { const g = new THREE.BoxGeometry(1, HH, DEPTH), info = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute("aInfo", info);
    const m = add(new THREE.InstancedMesh(g, floorMat, max)); m.frustumCulled = false; const w = new THREE.Color(1, 1, 1); for (let i = 0; i < max; i++) m.setColorAt(i, w); m.count = 0; return { m, info, keys: [] }; };
  const tower = mkInst(MAXF), deb = mkInst(MAXD);
  const topGlow = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
  const spire = (() => { const g = new THREE.ConeGeometry(0.5, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const k = p.getY(i); col.push(0.6 + k, 0.6 + k, 0.6 + k); } g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }))); })();
  const tip = add(K.glowSprite(lin(RED), 40, 2.4));

  // ---------- the floor on the hook: a lime frame, see-through, with a scan line; a trail as it drops ----------
  const blockU = { uSize: { value: new THREE.Vector3(200, HH, DEPTH) }, uK: { value: 1 }, uT: { value: 0 } };
  const block = add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ uniforms: blockU, transparent: true, depthWrite: false,
    vertexShader: "uniform vec3 uSize; varying vec3 vL; varying vec3 vN; void main(){ vL = position * uSize; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uSize; uniform float uK, uT; varying vec3 vL; varying vec3 vN;
      void main(){ vec3 an = abs(vN), h = uSize * 0.5; vec2 p = an.z > 0.5 ? vL.xy : (an.x > 0.5 ? vL.zy : vL.xz), hs = an.z > 0.5 ? h.xy : (an.x > 0.5 ? h.zy : h.xz);
        float e = min(hs.x - abs(p.x), hs.y - abs(p.y)), edge = 1.0 - smoothstep(0.0, 6.0, e);
        vec3 lime = vec3(0.47, 1.0, 0.0), col = vec3(0.04, 0.09, 0.0) + lime * edge * 0.9;
        if (an.y < 0.5) col += lime * 0.4 * (1.0 - smoothstep(0.0, 1.2, abs((h.y - vL.y) - fract(uT * 0.9) * uSize.y)));
        col = mix(col, vec3(0.9, 1.0, 0.6) * 1.7, 1.0 - smoothstep(0.6, 1.6, e));
        col = mix(col, vec3(0.85, 1.0, 0.65) * 1.3, (1.0 - uK) * 0.8);
        gl_FragColor = vec4(col, (0.35 + 0.65 * uK) * (0.5 + 0.5 * edge)); }` })));
  const trail = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(182,255,0,0)"); gr.addColorStop(1, "rgba(182,255,0,.3)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    return add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); })();

  // ---------- the crane: a gold lattice mast and jib, counterweight, cab, trolley, cable and hook ----------
  const lattice = (vert) => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.strokeStyle = "#ffd678"; g.lineCap = "round";
    g.lineWidth = 5; g.beginPath(); if (vert) { g.moveTo(3, 0); g.lineTo(3, 64); g.moveTo(61, 0); g.lineTo(61, 64); } else { g.moveTo(0, 3); g.lineTo(64, 3); g.moveTo(0, 61); g.lineTo(64, 61); } g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, 64); g.lineTo(64, 0); g.stroke(); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const latMat = (vert) => new THREE.MeshBasicMaterial({ map: lattice(vert), color: lin([255, 190, 60], 1.5), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const jib = add(new THREE.Mesh(new THREE.BoxGeometry(1, 26, 14), latMat(false))), mast = add(new THREE.Mesh(new THREE.BoxGeometry(30, 1, 30), latMat(true)));
  const darkBox = (w, h, d, col) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: col }))); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: lin([255, 190, 60], 1.1) }))); return m; };
  const cw = darkBox(60, 30, 34, 0x1a1030), cab = darkBox(38, 24, 26, 0x130b28), trolley = darkBox(30, 11, 18, 0x2a1a40);
  const cabWin = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshBasicMaterial({ color: lin([120, 230, 255], 1.4) })); cabWin.position.set(0, 1, 13.2); cab.add(cabWin);
  const trStripe = new THREE.Mesh(new THREE.PlaneGeometry(30, 2), new THREE.MeshBasicMaterial({ color: lin(GOLD, 1.6) })); trStripe.position.set(0, 4.6, 9.2); trolley.add(trStripe);
  const lights = [0, 1, 2].map(() => add(K.glowSprite(lin(RED), 26, 2.2)));
  const cabG = new THREE.BufferGeometry(); cabG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(18), 3));
  const cable = add(new THREE.LineSegments(cabG, new THREE.LineBasicMaterial({ color: lin([230, 240, 255], 0.9), transparent: true, opacity: 0.85 })));
  const hook = add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), new THREE.MeshBasicMaterial({ color: lin(GOLD, 1.6) })));
  const guideG = new THREE.BufferGeometry(); guideG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
  const guides = add(new THREE.LineSegments(guideG, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 3, gapSize: 6, transparent: true, opacity: 0.35 })));
  const bestG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-5000, 0, 0), new THREE.Vector3(5000, 0, 0)]);
  const bestLine = add(new THREE.Line(bestG, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 10, gapSize: 8, transparent: true, opacity: 0.8 }))); bestLine.computeLineDistances();
  let hookLen = 34;

  // ---------- sparks, rays, landing rings and the flash where a floor is sliced ----------
  const pP = new Float32Array(MAXP * 3), pC = new Float32Array(MAXP * 3), pG = new THREE.BufferGeometry(); pG.setAttribute("position", new THREE.BufferAttribute(pP, 3)); pG.setAttribute("color", new THREE.BufferAttribute(pC, 3));
  add(new THREE.Points(pG, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, map: soft, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  const rP = new Float32Array(MAXR * 6), rC = new Float32Array(MAXR * 6), rG = new THREE.BufferGeometry(); rG.setAttribute("position", new THREE.BufferAttribute(rP, 3)); rG.setAttribute("color", new THREE.BufferAttribute(rC, 3));
  add(new THREE.LineSegments(rG, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  const circle = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * TAU), 0, Math.sin(i / 64 * TAU))));
  const ringPool = Array.from({ length: 6 }, () => add(new THREE.LineLoop(circle, new THREE.LineBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))));
  const cutPool = Array.from({ length: 3 }, () => { const core = add(new THREE.Mesh(new THREE.PlaneGeometry(3, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const glow = add(new THREE.Mesh(new THREE.PlaneGeometry(14, 1), new THREE.MeshBasicMaterial({ color: lin(LIME, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); return { core, glow }; });

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.6, 0.4, 0.8], vignette: 0.6, grain: 0.014 });
  const neonPass = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neonPass, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- the camera: the Original's framing (the same point at the same place on screen, at the same scale) ----------
  let W = 0, H = 0;
  const YAW = 0.22, PITCH = 0.14, TANH = Math.tan(THREE.MathUtils.degToRad(15));
  function fit() {
    const w = innerWidth, h = innerHeight; if (w === W && h === H) return; W = w; H = h;
    const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); camera.aspect = W / H;
  }
  function place() {
    const s = Math.max(0.01, cam.s), d = H / (2 * TANH * s), yaw = YAW + (S.state === "menu" ? Math.sin(S.t * 0.15 * (CALM() ? 0.3 : 1)) * 0.12 : 0);
    TGT.set(cam.x, cam.y, 0);
    camera.position.set(cam.x + Math.sin(yaw) * Math.cos(PITCH) * d, cam.y + Math.sin(PITCH) * d, Math.cos(yaw) * Math.cos(PITCH) * d); camera.lookAt(TGT);
    camera.near = Math.max(5, d * 0.04); camera.far = d + 70000;
    camera.setViewOffset(W, H, W / 2 - (cam.X0 + cam.ox), H / 2 - (cam.Y0 + cam.oy), W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    return d;
  }
  function toScreen(x, y) { V.set(x, y, 0).project(camera); return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H }; }
  const mixZ = (zp, k) => { const i = Math.min(ZONES.length - 1, Math.floor(zp)), j = Math.min(ZONES.length - 1, i + 1), f = zp - i, a = ZONES[i].sky[k], b = ZONES[j].sky[k]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };

  function render(dt) {
    fit();
    const t = S.t, mv = CALM() ? 0.3 : 1, state = S.state, floors = S.floors, n = Math.min(MAXF, floors.length), blk = S.blk, play = state === "play" || state === "menu";
    const d = place();
    // the sky for this height
    const m = S.altM(), zp = S.zonePos(m), sp = clamp(zp - 3.2, 0, 1);
    skyU.uTop.value.copy(lin(mixZ(zp, 0))); skyU.uMid.value.copy(lin(mixZ(zp, 1))); skyU.uBot.value.copy(lin(mixZ(zp, 2)));
    skyU.uSp.value = sp; skyU.uSa.value = 0.3 + 0.7 * smooth(m / 260); skyU.uAu.value = smooth(zp - 2.3) * (1 - smooth((zp - 3.3) / 0.7)) * (0.7 + 0.3 * Math.sin(t * 0.4));
    skyU.uT.value = t; skyU.uOff.value = cam.y * cam.s * 0.03; skyU.uSize.value.set(W, H); skyU.uDpr.value = renderer.getPixelRatio(); skyU.uCell.value = Math.sqrt(W * H * 1.3 / 180 * 0.62);
    // the higher the tower, the further the city sinks into the haze, until only the sky and the world's edge are left
    const fk = smooth((m - 120) / 240); scene.fog.near = d + 1500 - 900 * fk; scene.fog.far = d + 26000 - 22500 * fk; scene.fog.color.copy(skyU.uBot.value);
    city.visible = fk < 0.995; plazaGlow.material.opacity = traffic.material.opacity = 1 - fk;
    const lo = 1 - smooth((m - 40) / 120);
    for (const b of beams) { b.g.visible = lo > 0.01; b.g.rotation.z = Math.sin(t * b.sp * mv + b.ph) * 0.42; b.b.material.uniforms.s.value = 0.32 * lo; }
    for (let i = 0; i < NTR; i++) { const dir = i % 2 ? 1 : -1, z = i % 2 ? 330 : -420, x = ((t * (140 + i * 23) * dir + i * 331) % 6000 + 6000) % 6000 - 3000; trP.set([x, 3, z + (i % 4 < 2 ? 0 : 14)], i * 3); }
    trG.attributes.position.needsUpdate = true;
    const ld = S.lean >= 0 ? 1 : -1, over = state === "end" || state === "over";
    for (const c of clouds) { const x = ((c.x + 2600 + t * c.v * ld) % 5200 + 5200) % 5200 - 2600; c.sp.position.set(x, c.y, c.z); c.m.opacity = c.a * (c.front ? (over ? 0 : 0.35) : 0.8); }
    // the wind: streaks across the view, in front of the tower
    const wind = S.wind, sw = wind >= 0.04 && state !== "menu"; streaks.visible = sw;
    if (sw) { const vw = W / cam.s, vh = H / cam.s;
      STR.forEach((s, i) => { const u = ((s.x + t * s.v * (0.12 + wind * 0.7) * ld * mv) % 1 + 1) % 1, x = cam.x + (u - 0.5) * vw * 1.3, y = cam.y + (0.5 - s.y) * vh, L = s.len * (0.5 + wind) / cam.s, a = 0.05 + 0.16 * wind;
        stP.set([x, y, s.z, x - L * ld, y, s.z], i * 6); stC.set([0.8 * a, 0.9 * a, a, 0, 0, 0], i * 6); });
      stG.attributes.position.needsUpdate = true; stG.attributes.color.needsUpdate = true; }

    // the floors
    const info = tower.info.array; let recol = false;
    for (let i = 0; i < n; i++) {
      const f = floors[i], [br, wv] = S.bright(i);
      M.makeScale(S.floorW(i), 1, 1); M.setPosition(S.floorX(i), i * FH + FH / 2, 0); tower.m.setMatrixAt(i, M);
      info[i * 4] = (f.seed % 9973) / 9973; info[i * 4 + 1] = f.perf ? 1 : f.lit + wv * 0.7; info[i * 4 + 2] = br; info[i * 4 + 3] = f.lobby ? 2 : f.perf ? 1 : 0;
      if (tower.keys[i] !== f) { tower.keys[i] = f; tower.m.setColorAt(i, lin(f.c)); recol = true; }
    }
    tower.m.count = n; tower.m.instanceMatrix.needsUpdate = true; tower.info.needsUpdate = true; if (recol) tower.m.instanceColor.needsUpdate = true;
    const ti = n - 1, top = floors[ti], TX = S.floorX(ti), TW = S.floorW(ti), TY = n * FH - FGAP / 2;
    topGlow.visible = play; if (play) { topGlow.position.set(TX, TY + 0.6, 0); topGlow.scale.set(TW, 1, DEPTH); topGlow.material.color.copy(lin(top.c, 0.5)); }
    const sk = S.spireK; spire.visible = tip.visible = sk > 0;
    if (sk > 0) { const h = 150 * S.ease(sk), base = Math.min(TW * 0.5, 40); spire.position.set(TX, TY, 0); spire.scale.set(base, h, base); spire.material.color.copy(lin(top.c, 0.9)).addScalar(0.3);
      const tk = 0.6 + 0.4 * Math.sin(t * 6); tip.position.set(TX, TY + h, 0); tip.scale.setScalar(44 * tk); tip.material.opacity = tk; }
    // the pieces sliced off
    const dbs = S.debris, nd = Math.min(MAXD, dbs.length), dinfo = deb.info.array;
    for (let i = 0; i < nd; i++) { const d = dbs[i]; P.set(d.x, d.y, 0); Qn.setFromEuler(E.set(0, 0, d.r)); Sc.set(d.w, 1, 1); M.compose(P, Qn, Sc); deb.m.setMatrixAt(i, M);
      dinfo.set([(i * 37 % 97) / 97, 0.25, 0.7, 0], i * 4); if (deb.keys[i] !== d) { deb.keys[i] = d; deb.m.setColorAt(i, lin(d.c)); deb.m.instanceColor.needsUpdate = true; } }
    Qn.identity(); deb.m.count = nd; deb.m.instanceMatrix.needsUpdate = true; deb.info.needsUpdate = true;

    // the crane climbs with the tower
    const cy = crane.y, x0 = Math.min(-280, crane.x - 70), x1 = MX + 230, mh = cy + 50;
    jib.position.set((x0 + x1) / 2, cy + 21, 0); jib.scale.x = x1 - x0; jib.material.map.repeat.set((x1 - x0) / 26, 1);
    mast.position.set(MX, mh / 2, 0); mast.scale.y = mh; mast.material.map.repeat.set(1, mh / 30);
    cw.position.set(MX + 180, cy - 3, 0); cab.position.set(MX, cy - 6, 0); trolley.position.set(crane.x, cy + 4.5, 0);
    const blink = Math.sin(t * 5) > 0 ? 1 : 0.25; [[MX, mh], [x0 + 10, cy + 34], [x1, cy + 34]].forEach(([lx, ly], i) => { lights[i].position.set(lx, ly, 0); lights[i].material.opacity = blink; });
    const hanging = blk && (blk.mode === "swing" || blk.mode === "spawn"), hy = cy - 9, cp = cabG.attributes.position.array; cp.fill(0);
    if (hanging) {
      const k = blk.mode === "spawn" ? S.ease(blk.k) : 1, bx = blk.x, by = blk.y + HH / 2, hx = bx + Math.sin(blk.ang) * 22, hk = by + Math.cos(blk.ang) * 22, ex = crane.x + (hx - crane.x) * k, ey = hy + (hk - hy) * k, w = blk.w * 0.34;
      cp.set([crane.x, hy, 0, ex, ey, 0], 0); if (k > 0.6) cp.set([bx - w, by, 0, hx, hk, 0, hx, hk, 0, bx + w, by, 0], 6);
      hook.position.set(ex, ey, 0); hookLen = Math.hypot(ex - crane.x, ey - hy);
    } else { hookLen += (34 - hookLen) * Math.min(1, dt * 6); cp.set([crane.x, hy, 0, crane.x, hy - hookLen, 0], 0); hook.position.set(crane.x, hy - hookLen, 0); }
    cabG.attributes.position.needsUpdate = true;
    guides.visible = !!(hanging && state === "play");
    if (guides.visible) { const ga = guideG.attributes.position.array, gy0 = n * FH, gy1 = cy - 20; ga.set([TX - TW / 2, gy0, 0, TX - TW / 2, gy1, 0, TX + TW / 2, gy0, 0, TX + TW / 2, gy1, 0]); guideG.attributes.position.needsUpdate = true; guides.computeLineDistances(); guides.material.color.copy(lin(top.c, 0.6)); }
    bestLine.visible = !!S.best && state !== "menu"; if (bestLine.visible) { bestLine.position.y = (S.best + 1) * FH; bestLine.material.color.copy(lin(S.recordHit ? [61, 255, 176] : GOLD, 0.9)); }
    // the floor on the hook
    block.visible = !!(blk && blk.mode !== "wait"); trail.visible = false;
    if (block.visible) { const k = blk.mode === "spawn" ? S.ease(blk.k) : 1, sc = 0.55 + 0.45 * k; block.position.set(blk.x, blk.y, 0); block.scale.set(blk.w * sc, HH * sc, DEPTH * sc); blockU.uSize.value.set(blk.w * sc, HH * sc, DEPTH * sc); blockU.uK.value = k; blockU.uT.value = t;
      if (blk.mode === "drop") { const L = Math.min(110, 30 + blk.k * 900); trail.visible = true; trail.position.set(blk.x, blk.y + HH / 2 + L / 2, DEPTH / 2); trail.scale.set(blk.w, L, 1); } }

    // sparks, rays, rings, cuts
    let np = 0; for (const p of S.sparks) { if (np >= MAXP) break; const a = clamp(p.life / p.max, 0, 1); pP.set([p.x, p.y, DEPTH / 2 + 4], np * 3); pC.set([p.c[0] / 255 * 2 * a, p.c[1] / 255 * 2 * a, p.c[2] / 255 * 2 * a], np * 3); np++; }
    pG.setDrawRange(0, np); pG.attributes.position.needsUpdate = true; pG.attributes.color.needsUpdate = true;
    let nr = 0; for (const r of S.rays) { if (nr >= MAXR) break; const k = 1 - r.life / r.max, L = r.len * S.ease(Math.min(1, k * 1.6)), L0 = L * 0.35, a = 0.75 * (1 - k), ca = Math.cos(r.a), sa = Math.sin(r.a);
      rP.set([r.x + ca * L0, r.y + sa * L0, DEPTH / 2 + 2, r.x + ca * L, r.y + sa * L, DEPTH / 2 + 2], nr * 6); rC.set([a, a, a, a, a, a], nr * 6); nr++; }
    rG.setDrawRange(0, nr * 2); rG.attributes.position.needsUpdate = true; rG.attributes.color.needsUpdate = true;
    let ni = 0; for (const r of S.rings) { if (ni >= ringPool.length) break; const o = ringPool[ni++], k = 1 - r.life / r.max; o.visible = true; o.position.set(r.x, r.y, 0); o.scale.set(r.w / 2 + 34 * S.ease(k), 1, DEPTH / 2 + 30 * k); o.material.color.copy(lin(r.c, 1.6)); o.material.opacity = 0.7 * (1 - k); }
    for (let i = ni; i < ringPool.length; i++) ringPool[i].visible = false;
    let nc = 0; for (const c of S.cuts) { if (nc >= cutPool.length) break; const o = cutPool[nc++], k = c.life / c.max; o.core.visible = o.glow.visible = true;
      o.core.position.set(c.x, c.y + HH / 2, DEPTH / 2 + 3); o.core.scale.y = HH + 8; o.core.material.opacity = 0.9 * k; o.glow.position.set(c.x, c.y + HH / 2, DEPTH / 2 + 2); o.glow.scale.y = HH + 12; o.glow.material.opacity = 0.35 * k; }
    for (let i = nc; i < cutPool.length; i++) cutPool[i].core.visible = cutPool[i].glow.visible = false;

    post.bloom.strength = 0.6 + (S.flash || 0) * 0.8;
    post.render(dt);
  }
  return { ok: true, render, toScreen };
}
