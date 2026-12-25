// Slingstar in 3D: the same field seen straight down through deep space. Planets are lit, banded spheres that turn slowly;
// suns glow and light the planets near them; moons are a cratered Blender model; black holes sit in a turning disc of
// violet light. The wormhole, the warp gates and the stardust are swirling light, and the comet carries its own glow.
// The camera looks straight down with no perspective, so every body, ring and dust mark is exactly where the flat look
// draws it, and the path, the aim and the tail (drawn on top by the game) line up with it. Lighting is soft: ACES at 1.0
// and gentle bloom, so the suns read as bright without washing out the field.
// The game itself runs unchanged; this file only draws it.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const TAU = Math.PI * 2;
const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020209);
  const camera = new THREE.OrthographicCamera(-5, 5, 8, -8, 0.1, 100); camera.up.set(0, 0, -1);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const GOLD = [255, 210, 63], MAG = [255, 79, 184], MINT = [90, 255, 190], VIOLET = [154, 107, 255], CYAN = [79, 210, 255], SUNC = [255, 150, 60];
  const PLANETC = [[80, 150, 255], [70, 220, 200], [170, 120, 255], [255, 120, 170]];

  add(new THREE.HemisphereLight(0x5a6cff, 0x0a0614, 0.35));
  const key = add(new THREE.DirectionalLight(0xe8eeff, 1.15)); key.position.set(-4, 9, -5);   // from the upper left, like the flat look's highlights

  // ---------- deep space: a nebula wash and two layers of stars ----------
  const nebTex = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d");
    g.fillStyle = "#020209"; g.fillRect(0, 0, 256, 256);
    for (const [x, y, r, col] of [[70, 60, 150, "rgba(60,40,140,.5)"], [200, 190, 130, "rgba(20,70,120,.38)"], [180, 60, 90, "rgba(120,30,100,.25)"]]) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const neb = add(new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: nebTex, color: 0x9090a0 }))); neb.rotation.x = -Math.PI / 2; neb.position.set(5, -8, 8);
  function starLayer(n, size, y, seed) {
    let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = -20 + R() * 50; pos[i * 3 + 1] = y; pos[i * 3 + 2] = -20 + R() * 56; const w = 0.5 + R() * 0.5, tint = R(); col[i * 3] = w * (tint < 0.2 ? 1 : 0.85); col[i * 3 + 1] = w * 0.9; col[i * 3 + 2] = w * (tint > 0.8 ? 0.7 : 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return add(new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })));
  }
  starLayer(1400, 1.2, -6, 11); const near = starLayer(260, 2.2, -5, 29);

  // ---------- shared pieces ----------
  const swirlMat = (c, k = 1, arms = 3, rad = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true,
    uniforms: { uT: { value: 0 }, uC: { value: lin(c, k) }, uArms: { value: arms }, uRad: { value: rad } },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uT, uArms, uRad; uniform vec3 uC; varying vec2 vP;
      void main(){ float r = length(vP) / uRad, a = atan(vP.y, vP.x);
        float rim = smoothstep(0.08, 0.0, abs(r - 0.67)) * 1.2;                               // the ring at the true edge
        float sw = pow(0.5 + 0.5 * sin(a * uArms + r * 9.0 - uT * 3.0), 3.0) * smoothstep(1.0, 0.25, r) * smoothstep(0.0, 0.2, r);
        float glow = smoothstep(1.0, 0.0, r) * 0.35;
        gl_FragColor = vec4(uC * (rim + sw * 0.8 + glow), 1.0); }` });
  const swirl = (c, rad, k, arms) => { const m = new THREE.Mesh(new THREE.CircleGeometry(rad * 1.5, 48), swirlMat(c, k, arms, rad * 1.5)); m.rotation.x = -Math.PI / 2; return m; };   // its ring sits at 0.67 of the disc: the true size
  const ringLine = (rad, c, a, dash) => { const pts = []; for (let i = 0; i <= 96; i++) { const an = i / 96 * TAU; pts.push(new THREE.Vector3(Math.cos(an) * rad, 0, Math.sin(an) * rad)); }
    const g = new THREE.BufferGeometry().setFromPoints(pts), m = dash ? new THREE.LineDashedMaterial({ color: lin(c, 1), transparent: true, opacity: a, dashSize: 0.12, gapSize: 0.12, depthWrite: false }) : new THREE.LineBasicMaterial({ color: lin(c, 1), transparent: true, opacity: a, depthWrite: false });
    const l = new THREE.Line(g, m); if (dash) l.computeLineDistances(); return l; };
  const bandTex = (c, seed) => { const cv2 = document.createElement("canvas"); cv2.width = 256; cv2.height = 128; const g = cv2.getContext("2d"); let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 128; y++) { const k = 0.72 + 0.28 * Math.sin(y * 0.19 + R() * 0.6) * (0.6 + 0.4 * Math.sin(y * 0.05)); g.fillStyle = `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`; g.fillRect(0, y, 256, 1); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + R() * 0.06})`; g.beginPath(); g.ellipse(R() * 256, 10 + R() * 108, 10 + R() * 30, 1 + R() * 3, 0, 0, TAU); g.fill(); }
    const t = new THREE.CanvasTexture(cv2); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; };

  // ---------- the models: Blender's launch cradle and moon ----------
  const MATS = { hull: new THREE.MeshStandardMaterial({ color: 0x2e2a48, roughness: 0.4, metalness: 0.6 }), dark: new THREE.MeshStandardMaterial({ color: 0x07060f, roughness: 0.7 }),
    glow: new THREE.MeshBasicMaterial({ color: lin(MINT, 1.1), toneMapped: false }), arm: new THREE.MeshStandardMaterial({ color: 0x8a86a8, roughness: 0.3, metalness: 0.8 }),
    rock: new THREE.MeshStandardMaterial({ color: 0xa8a6b4, roughness: 0.95, flatShading: true }) };
  const dress = (root) => root.traverse((m) => { if (!m.isMesh) return; m.userData.keep = true; const mats = Array.isArray(m.material) ? m.material : [m.material];
    const swap = mats.map((mm) => MATS[(mm.name || "").split(".")[0]] || MATS.hull); m.material = Array.isArray(m.material) ? swap : swap[0]; });
  let cradleProto = null, moonProto = null;
  const ready = Promise.all([
    K.model(new URL("../models/cradle.glb", import.meta.url).href).then((r) => { dress(r); cradleProto = r; }).catch((e) => console.warn("Slingstar's cradle model didn't load:", e)),
    K.model(new URL("../models/moon.glb", import.meta.url).href).then((r) => { dress(r); moonProto = r; }).catch((e) => console.warn("Slingstar's moon model didn't load:", e)),
  ]).then(() => { built = null; });   // rebuild the level with the models

  // ---------- the level ----------
  let built = null, lvl = null;
  // sun lights: a fixed pair that always stays in the scene (dark when a level has no sun), so changing levels never
  // changes the number of lights and recompiles every planet's material
  const sunHold = add(new THREE.Group()), SUNL = [0, 1].map(() => { const l = add(new THREE.PointLight(lin([255, 170, 90], 1), 0, 9, 1.6), sunHold); l.userData.keep = true; return l; });
  function build(L) {
    for (const l of SUNL) { sunHold.add(l); l.position.set(0, 0, 0); l.intensity = 0; }
    if (lvl) { scene.remove(lvl.root); lvl.root.traverse((o) => { if (o.userData.keep || o.isSprite) return; if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map !== nebTex && !o.isSprite) o.material.map.dispose(); }); }
    const root = add(new THREE.Group()), bodies = [], dust = [], gates = [], suns = [];
    L.bodies.forEach((b, i) => {
      const g = add(new THREE.Group(), root); let spin = null;
      if (b.kind === "sun") {
        add(new THREE.Mesh(new THREE.SphereGeometry(b.r, 40, 24), new THREE.MeshBasicMaterial({ color: lin([255, 196, 92], 1.25) })), g);
        add(K.glowSprite(lin(SUNC, 1), b.r * 5.4, 1.1), g);
        const cor = add(ringLine(S.hitR(b), SUNC, 0.8, true), g); cor.position.y = 0.05;
        const pl = SUNL[suns.length]; if (pl) { g.add(pl); pl.position.set(0, 1.4, 0); pl.intensity = 9; suns.push(pl); }
      } else if (b.kind === "hole") {
        add(new THREE.Mesh(new THREE.SphereGeometry(b.r, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000 })), g);
        const disc = add(new THREE.Mesh(new THREE.RingGeometry(b.r * 1.15, b.r * 3.4, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          uniforms: { uT: { value: 0 }, uR: { value: b.r } },
          vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader: `uniform float uT, uR; varying vec2 vP; void main(){ float r = length(vP) / uR, a = atan(vP.y, vP.x);
            float s = 0.55 + 0.45 * sin(a * 2.0 - uT * 1.6 + r * 3.0); float f = smoothstep(3.4, 1.3, r) * smoothstep(1.1, 1.45, r);
            vec3 c = mix(vec3(0.95, 0.35, 0.75), vec3(0.55, 0.38, 1.0), smoothstep(1.3, 3.0, r)); gl_FragColor = vec4(c * f * s * 0.9, 1.0); }` })), g);
        disc.rotation.x = -Math.PI / 2; spin = disc;
        const edge = add(ringLine(b.r, [235, 215, 255], 0.9), g); edge.position.y = 0.3;   // the true edge: cross it and you're gone
      } else if (b.kind === "moon") {
        const m = moonProto ? moonProto.clone(true) : new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), MATS.rock); m.scale.setScalar(b.r); add(m, g); spin = m;
        const p = L.bodies[b.of], orbit = add(ringLine(b.R, [200, 210, 255], 0.16, true), root); orbit.position.set(p.x, -0.2, p.y);
      } else {
        const c = PLANETC[i % PLANETC.length], mat = new THREE.MeshStandardMaterial({ map: bandTex(c, 17 + i * 31), roughness: 0.75, metalness: 0.0 });
        const sp = add(new THREE.Mesh(new THREE.SphereGeometry(b.r, 48, 28), mat), g); sp.rotation.set(Math.PI / 2 - 0.35, 0, 0.3 + i); spin = sp;
        const rim = add(K.glowSprite(lin(c, 0.5), b.r * 2.7, 1), g); rim.position.y = -0.5;   // a thin atmosphere behind it
      }
      bodies.push({ b, g, spin });
    });
    // the wormhole, the warp gates, the stardust
    const hole = add(swirl(MAG, S.HOLER, 1.1, 4), root); hole.position.set(L.hole.x, 0.1, L.hole.y);
    for (const gt of L.gates || []) for (const p of [gt.a, gt.b]) { const m = add(swirl(MINT, S.GATER, 0.9, 3), root); m.position.set(p.x, 0.1, p.y); gates.push(m); }
    L.dust.forEach((d) => { const gr = add(new THREE.Group(), root); gr.position.set(d.x, 0.3, d.y);
      add(new THREE.Mesh(new THREE.OctahedronGeometry(S.DUSTR * 0.55, 0), new THREE.MeshBasicMaterial({ color: lin([255, 240, 190], 1.3) })), gr);
      add(K.glowSprite(lin(GOLD, 0.9), S.DUSTR * 3, 1), gr); dust.push(gr); });
    // the cradle
    const cradle = cradleProto ? cradleProto.clone(true) : new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 24), MATS.hull);
    add(cradle, root); cradle.position.set(L.pad.x, 0, L.pad.y);
    lvl = { root, bodies, dust, gates, hole, cradle, suns };
  }
  // the comet: a bright head with its own light
  const comet = add(new THREE.Group());
  add(new THREE.Mesh(new THREE.SphereGeometry(S.CR, 20, 12), new THREE.MeshBasicMaterial({ color: lin([230, 250, 255], 1.6), toneMapped: false })), comet);
  add(K.liftGlow(K.glowSprite(lin(CYAN, 1), 1.3, 1.2)), comet);   // lifted, so a planet it skims can't cut a notch in it
  const cometLight = add(new THREE.PointLight(lin(CYAN, 1), 2.2, 3.2, 1.8), comet); cometLight.position.y = 0.6;

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.4, 0.86], vignette: 0.75, grain: 0.02 });
  let w = 0, h = 0;
  function size() { const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h) return; w = nw; h = nh;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); }
  function placeCamera() {   // straight down, matched to the flat look's scale and offset
    const s = S.view.s, cx = (w / 2 - S.view.ox) / s, cz = (h / 2 - S.view.oy) / s, hw = w / 2 / s, hh = h / 2 / s;
    camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh; camera.position.set(cx, 30, cz); camera.lookAt(cx, 0, cz); camera.updateProjectionMatrix();
    near.position.set((cx - 5) * 0.04, 0, (cz - 8) * 0.04);
  }

  function render(dt) {
    size(); const L = S.L; if (!L) return; if (L !== built) { build(L); built = L; }
    placeCamera();
    const t = S.t, bp = S.bp, spinK = CALM() ? 0.3 : 1;
    lvl.bodies.forEach((o, i) => { const p = bp[i]; if (p) o.g.position.set(p.x, 0, p.y);
      if (o.spin) { if (o.b.kind === "hole") o.spin.material.uniforms.uT.value = t; else if (o.b.kind === "moon") o.spin.rotation.y = t * 0.4 * spinK; else o.spin.rotation.y += dt * 0.12 * spinK; } });
    for (const pl of lvl.suns) pl.intensity = 9 * (0.94 + 0.06 * Math.sin(t * 2.3));
    lvl.hole.material.uniforms.uT.value = t; for (const m of lvl.gates) m.material.uniforms.uT.value = t * 0.8;
    const fly = S.fly, st = S.state;
    lvl.dust.forEach((d, i) => { d.visible = !(fly && fly.got[i] && (st === "fly" || st === "end")); d.rotation.y = t * 1.2 + i; d.children[0].rotation.x = t * 0.7; });
    const showComet = st !== "end", c = showComet ? (st === "fly" ? S.cometAt(S.flyT) : { x: L.pad.x, y: L.pad.y }) : null;
    comet.visible = !!c; if (c) comet.position.set(c.x, 0.4, c.y);
    cometLight.intensity = st === "fly" ? 2.2 : 1.2;
    post.grade.uniforms.tint.value.set(1 + S.flash * 0.25, 1, 1 + S.flash * 0.2); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size(); ready.then(() => {});
  return { ok: true, render };
}
