// Puck Nova in 3D: a real air hockey table under neon: a glowing rail, markings that light the surface, goals that flare
// when they're scored in, mallets with handles, a puck with its trail. Playing the AI, the camera sits behind your end of the
// table; with a friend it looks straight down so neither side is favoured. Fingers and the mouse land on the table through
// the camera (toWorld), so you hit what you touch.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import { ShaderPass } from "../../kit/addons/postprocessing/ShaderPass.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x030010); scene.fog = new THREE.Fog(0x05001a, 1600, 4200);
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 6000);
  const { L, WT, CR, MR, PR, CC, CREASE, C1, C2 } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const X = (v) => v - WT / 2, Z = (u) => L / 2 - u;   // the table's world: across is x, along is z (your end nearest, +z)
  const add = (o) => { scene.add(o); return o; };
  const fogOff = (m) => { m.fog = false; return m; };

  // ---------- the room and light ----------
  add(new THREE.HemisphereLight(0xa090ff, 0x100420, 0.35));
  const key = add(new THREE.DirectionalLight(0xffffff, 0.7)); key.position.set(-300, 900, 600);
  const gl1 = add(new THREE.PointLight(0x00e5ff, 0, 700, 0)), gl2 = add(new THREE.PointLight(0xff2bd6, 0, 700, 0)); gl1.position.set(0, 90, Z(-30)); gl2.position.set(0, 90, Z(L + 30));
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x07021a, roughness: 0.9 }))); floor.position.y = -160;

  // ---------- the table: a slab, a surface painted with the markings, a neon rail, goals ----------
  const rr = (w, h, r) => { const s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2; s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s; };
  const slab = add(new THREE.Mesh(new THREE.ExtrudeGeometry(rr(WT + 70, L + 70, CR + 35), { depth: 150, bevelEnabled: true, bevelSize: 8, bevelThickness: 8, bevelSegments: 3 }).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c0628, roughness: 0.35, metalness: 0.4 })));
  slab.position.y = -16;   // its top (with the bevel) sits just under the playing surface
  // the surface texture: the markings and air holes, drawn like the Original
  const TS = 1.6, tc = document.createElement("canvas"); tc.width = Math.round(WT * TS); tc.height = Math.round(L * TS); const tg = tc.getContext("2d");
  const lc = document.createElement("canvas"); lc.width = tc.width; lc.height = tc.height; const lg = lc.getContext("2d");
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  { // u runs down the canvas from the far goal (top) to yours (bottom); v across
    const P = (u, v) => [v * TS, (L - u) * TS];
    tg.fillStyle = "#060820"; tg.fillRect(0, 0, tc.width, tc.height);
    const g1 = tg.createRadialGradient(...P(0, WT / 2), 0, ...P(0, WT / 2), 400 * TS); g1.addColorStop(0, "rgba(0,229,255,.16)"); g1.addColorStop(1, "rgba(0,229,255,0)"); tg.fillStyle = g1; tg.fillRect(0, 0, tc.width, tc.height);
    const g2 = tg.createRadialGradient(...P(L, WT / 2), 0, ...P(L, WT / 2), 400 * TS); g2.addColorStop(0, "rgba(255,43,214,.16)"); g2.addColorStop(1, "rgba(255,43,214,0)"); tg.fillStyle = g2; tg.fillRect(0, 0, tc.width, tc.height);
    tg.fillStyle = "rgba(255,255,255,.08)"; for (let u = 20; u < L; u += 40) for (let v = 20; v < WT; v += 40) { const [x, y] = P(u, v); tg.beginPath(); tg.arc(x, y, 1.8 * TS, 0, Math.PI * 2); tg.fill(); }
    lg.fillStyle = "#000"; lg.fillRect(0, 0, lc.width, lc.height); lg.lineCap = "round";
    const line = (c, w, fn) => { lg.strokeStyle = css(c, 0.35); lg.lineWidth = w * 3 * TS; fn(); lg.stroke(); lg.strokeStyle = css(c, 1); lg.lineWidth = w * TS; fn(); lg.stroke(); };
    line([200, 80, 255], 3, () => { lg.beginPath(); lg.moveTo(...P(L / 2, 0)); lg.lineTo(...P(L / 2, WT)); });
    line([200, 80, 255], 3, () => { lg.beginPath(); lg.arc(...P(L / 2, WT / 2), CC * TS, 0, Math.PI * 2); });
    line(C1, 3, () => { lg.beginPath(); lg.arc(...P(0, WT / 2), CREASE * TS, Math.PI, Math.PI * 2); });
    line(C2, 3, () => { lg.beginPath(); lg.arc(...P(L, WT / 2), CREASE * TS, 0, Math.PI); });
    lg.fillStyle = "#e6d0ff"; lg.beginPath(); lg.arc(...P(L / 2, WT / 2), 7 * TS, 0, Math.PI * 2); lg.fill();
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const surfGeo = new THREE.PlaneGeometry(WT, L).rotateX(-Math.PI / 2);
  add(new THREE.Mesh(surfGeo, new THREE.MeshStandardMaterial({ map: tex(tc), roughness: 0.75, metalness: 0 })));
  const lines = add(new THREE.Mesh(surfGeo, new THREE.MeshBasicMaterial({ map: tex(lc), color: new THREE.Color(2.4, 2.4, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); lines.position.y = 0.6;
  // the rail: a neon tube round the playing surface (straight sides, rounded corners), on a dark bumper
  const railPath = (y) => { const P3 = (u, v) => new THREE.Vector3(X(v), y, Z(u)), cp = new THREE.CurvePath(), r = CR;
    const seg = (a, b) => cp.add(new THREE.LineCurve3(a, b)), corner = (a, c, b) => cp.add(new THREE.QuadraticBezierCurve3(a, c, b));
    seg(P3(0, r), P3(0, WT - r)); corner(P3(0, WT - r), P3(0, WT), P3(r, WT)); seg(P3(r, WT), P3(L - r, WT)); corner(P3(L - r, WT), P3(L, WT), P3(L, WT - r));
    seg(P3(L, WT - r), P3(L, r)); corner(P3(L, r), P3(L, 0), P3(L - r, 0)); seg(P3(L - r, 0), P3(r, 0)); corner(P3(r, 0), P3(0, 0), P3(0, r)); return cp; };
  const railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 1.25, 1.9) });
  add(new THREE.Mesh(new THREE.TubeGeometry(railPath(10), 320, 7, 10, true), railMat));
  add(new THREE.Mesh(new THREE.TubeGeometry(railPath(2), 320, 14, 10, true), new THREE.MeshStandardMaterial({ color: 0x1a0d40, roughness: 0.3, metalness: 0.6 })));
  // goals: a dark mouth with a bar of the player's colour that narrows when the goal shrinks
  const goals = [0, 1].map((side) => { const c = side ? C2 : C1, grp = add(new THREE.Group()); grp.position.set(0, 0, Z(side ? L : 0));
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(1, 30, 40), new THREE.MeshBasicMaterial({ color: 0x000000 })); mouth.position.set(0, 4, side ? -14 : 14); grp.add(mouth);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8, 8), new THREE.MeshBasicMaterial({ color: lin(c, 3) })); bar.position.set(0, 16, side ? -2 : 2); grp.add(bar);
    const glow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(c, 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.set(360, 160, 1); glow.position.set(0, 30, side ? -30 : 30); grp.add(K.liftGlow(glow));
    return { grp, mouth, bar, glow }; });

  // ---------- mallets, pucks, power-ups ----------
  const mallet = (c) => { const g = add(new THREE.Group()), dark = new THREE.MeshStandardMaterial({ color: 0x0b0620, roughness: 0.3, metalness: 0.5 }), neon = new THREE.MeshBasicMaterial({ color: lin(c, 2.6) });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(MR, MR * 1.02, 16, 48), dark); base.position.y = 8; g.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(MR - 3, 3.2, 10, 56).rotateX(Math.PI / 2), neon); rim.position.y = 16.5; g.add(rim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(MR * 0.45, 2.6, 8, 40).rotateX(Math.PI / 2), neon); inner.position.y = 16.5; g.add(inner);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 26, 24), dark); stem.position.y = 29; g.add(stem);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(15, 24, 16), new THREE.MeshStandardMaterial({ color: lin(c, 0.5), emissive: lin(c), emissiveIntensity: 0.8, roughness: 0.25 })); knob.position.y = 46; g.add(knob);
    const glow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: lin(c, 1.2), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.setScalar(MR * 4.4); glow.position.y = 10; g.add(K.liftGlow(glow, { hole: 0.42 }));
    return { g, neon, knob, glow }; };
  const mals = [mallet(C1), mallet(C2)];
  const puckGeo = new THREE.CylinderGeometry(PR, PR, 9, 40), puckMat = new THREE.MeshStandardMaterial({ color: 0xe9e6ff, roughness: 0.3, metalness: 0.1, emissive: 0x7068c0, emissiveIntensity: 0.35 });
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 2.2) });
  const puckPool = Array.from({ length: 4 }, () => { const g = add(new THREE.Group()); const body = new THREE.Mesh(puckGeo, puckMat); body.position.y = 4.5; g.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(PR * 0.62, 1.6, 8, 36).rotateX(Math.PI / 2), ringMat); ring.position.y = 9.2; g.add(ring);
    const glow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(0.9, 1.1, 1.5), transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.setScalar(PR * 4); glow.position.y = 6; g.add(K.liftGlow(glow, { hole: 0.46 }));
    g.visible = false; return { g, glow }; });
  const TR = 14 * 4, trPos = new Float32Array(TR * 3), trCol = new Float32Array(TR * 3), trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute("position", new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage)); trGeo.setAttribute("color", new THREE.BufferAttribute(trCol, 3).setUsage(THREE.DynamicDrawUsage));
  const trail = add(new THREE.Points(trGeo, fogOff(new THREE.PointsMaterial({ size: PR * 1.6, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })))); trail.frustumCulled = false;
  const powerPool = Array.from({ length: 3 }, () => { const g = add(new THREE.Group()); const hex = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 10, 6), new THREE.MeshStandardMaterial({ color: 0x2a1a00, emissive: new THREE.Color(1, 0.75, 0.15), emissiveIntensity: 1.6, roughness: 0.3 }));
    hex.position.y = 16; g.add(hex); const glow = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(1.6, 1.2, 0.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); glow.scale.setScalar(130); glow.position.y = 14; g.add(K.liftGlow(glow, { hole: 0.38 })); g.visible = false; return { g, hex }; });
  const magnet = add(new THREE.Mesh(new THREE.RingGeometry(254, 260, 96).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); magnet.position.y = 1.5;
  // sparks and rings
  const MAXP = 400, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = add(new THREE.Points(pGeo, fogOff(new THREE.PointsMaterial({ size: 9, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })))); sparks.frustumCulled = false;
  const ringPool = Array.from({ length: 12 }, () => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); m.visible = false; m.position.y = 2; return m; });

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.4, 0.26, 0.92], vignette: 0.75, grain: 0.018 });
  const neon = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- the camera: behind your end against the AI, straight down with a friend; the whole table always in view ----------
  let W = 0, H = 0, key2 = ""; const cam0 = new THREE.Vector3(), look = new THREE.Vector3(), V = new THREE.Vector3();
  const corners = [[-WT / 2 - 40, -L / 2 - 40], [WT / 2 + 40, -L / 2 - 40], [WT / 2 + 40, L / 2 + 40], [-WT / 2 - 40, L / 2 + 40]];
  function fits(top, bot) { camera.updateMatrixWorld(); for (const [x, z] of corners) { V.set(x, 0, z).project(camera); if (Math.abs(V.x) > 0.94 || V.y > top || V.y < bot) return false; } return true; }
  function fit() {
    const w = innerWidth, h = innerHeight, upright = w / h < 1, two = S.two, k = [w, h, two].join();
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); }
    if (k === key2) return; key2 = k; camera.aspect = W / H; camera.updateProjectionMatrix();
    const topPx = upright ? 72 : H < 500 ? 62 : 96, botPx = upright ? 72 : 52, top = 1 - 2 * topPx / H, bot = -1 + 2 * botPx / H;   // room for the scores
    let dir, up;
    if (two) { dir = new THREE.Vector3(0, 1, 0.0001); up = upright ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-1, 0, 0); look.set(0, 0, 0); }
    else if (upright) { const pitch = THREE.MathUtils.degToRad(58); dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)); up = new THREE.Vector3(0, 1, 0); look.set(0, 0, -40); }   // behind your end
    else { const pitch = THREE.MathUtils.degToRad(57); dir = new THREE.Vector3(Math.cos(pitch), Math.sin(pitch), 0); up = new THREE.Vector3(0, 1, 0); look.set(-30, 0, 0); }   // from the side, you on the left
    camera.up.copy(up);
    let lo = 300, hi = 8000; for (let i = 0; i < 30; i++) { const d = (lo + hi) / 2; camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); if (fits(top, bot)) hi = d; else lo = d; }
    camera.position.copy(look).addScaledVector(dir, hi); camera.lookAt(look); cam0.copy(camera.position); camera.near = Math.max(10, hi * 0.2); camera.far = hi * 4; camera.updateProjectionMatrix();
    scene.fog.near = hi * 1.6; scene.fog.far = hi * 4;   // the room fades into the dark well behind the table
  }
  // a point on the screen to the table under it (for fingers and the mouse)
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -10), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function toWorld(x, y) { fit(); ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return { u: L / 2, v: WT / 2 }; return { u: L / 2 - hit.z, v: hit.x + WT / 2 }; }

  // ---------- a frame ----------
  function render(dt, shake) {
    fit(); const t = S.t;
    camera.position.copy(cam0); if (shake) { camera.position.x -= shake.sx * 0.8; camera.position.z -= shake.sy * 0.8; } camera.lookAt(look);
    // mallets
    S.mal.forEach((m, i) => { const o = mals[i]; o.g.position.set(X(m.v), 0, Z(m.u)); if (i === 1) { const c = S.oppCol; o.neon.color.copy(lin(c, 2.6)); o.knob.material.emissive.copy(lin(c)); o.glow.material.color.copy(lin(c, 1.2)); } });
    // pucks and their trails
    let nt = 0; puckPool.forEach((o, i) => { const p = S.pucks[i]; o.g.visible = !!p; if (!p) return; o.g.position.set(X(p.v), 0, Z(p.u)); o.g.rotation.y = -p.spin;
      const blink = p.life !== Infinity && p.life < 1.5 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 11)) : 1; o.glow.material.opacity = 0.45 * blink;
      p.trail.forEach((q, j) => { if (nt >= TR) return; const a = j / p.trail.length; trPos[nt * 3] = X(q.v); trPos[nt * 3 + 1] = 6; trPos[nt * 3 + 2] = Z(q.u); trCol[nt * 3] = 0.5 * a; trCol[nt * 3 + 1] = 0.7 * a; trCol[nt * 3 + 2] = 1.1 * a; nt++; }); });
    trGeo.setDrawRange(0, nt); trGeo.attributes.position.needsUpdate = true; trGeo.attributes.color.needsUpdate = true;
    // power-ups and the magnet's reach
    powerPool.forEach((o, i) => { const pw = S.powers[i]; o.g.visible = !!pw; if (!pw) return; o.g.position.set(X(pw.v), Math.sin(t * 3 + i) * 4, Z(pw.u)); o.hex.rotation.y = t * 1.5; o.g.scale.setScalar(Math.min(1, pw.t * 3)); });
    const act = S.active; magnet.visible = !!(act && act.k === "magnet");
    if (magnet.visible) { const m = S.mal[act.who]; magnet.position.set(X(m.v), 1.5, Z(m.u)); magnet.material.color.copy(lin(act.who ? C2 : C1, 1.2 + 0.6 * Math.sin(t * 8))); }
    // goals: their width (a shrinking goal narrows) and their flare when scored in
    goals.forEach((gl, side) => { const gw = S.goalHalf(side) * 2; gl.mouth.scale.x = gw; gl.bar.scale.x = gw; const f = S.goalFlash[side]; gl.glow.material.opacity = 0.35 + f * 0.65; gl.glow.scale.set(360 + f * 500, 160 + f * 200, 1); });
    gl1.intensity = S.goalFlash[0] * 6; gl2.intensity = S.goalFlash[1] * 6;
    // sparks and rings
    let np = 0; for (const p of S.fx) { if (np >= MAXP) break; const a = p.life / p.max; pPos[np * 3] = X(p.v); pPos[np * 3 + 1] = 8 + (1 - a) * 12; pPos[np * 3 + 2] = Z(p.u); pCol[np * 3] = p.c[0] / 255 * 2 * a; pCol[np * 3 + 1] = p.c[1] / 255 * 2 * a; pCol[np * 3 + 2] = p.c[2] / 255 * 2 * a; np++; }
    pGeo.setDrawRange(0, np); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], a = r.life / r.max; m.visible = true; m.position.set(X(r.v), 2, Z(r.u)); m.scale.setScalar(Math.max(1, r.r1 + (r.r0 - r.r1) * a)); m.material.color.copy(lin(r.c, 2)); m.material.opacity = a; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    post.bloom.strength = 0.4 + (S.flash || 0) * 0.8;
    post.render(dt);
  }
  return { ok: true, render, toWorld };
}
