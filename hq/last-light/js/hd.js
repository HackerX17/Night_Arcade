// Last Light Arena in 3D: a tilted camera over an endless glowing hex floor. The swarm is modelled (pyramids, cubes,
// crystals, hexagonal and pentagonal prisms, spiked Wardens, the black Eclipse with its corona), lit by your light; your
// weapons are real light in the scene (bolts, orbiting blades, arcs, pulses across the floor, sweeping beams, falling comets).
// The game runs exactly as in the Original; this file only draws what it reads through the bridge.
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
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020008); scene.fog = new THREE.Fog(0x05001a, 500, 1400);
  const camera = new THREE.PerspectiveCamera(45, 1, 5, 3000);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  const add = (o) => { scene.add(o); return o; };
  const fogOff = (m) => { m.fog = false; return m; };
  // a material whose glow takes each instance's colour and burns brighter at its silhouette (neon edges)
  const neonStd = (key, rim = 2.2) => { const m = new THREE.MeshStandardMaterial({ color: 0x0a0618, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 1 });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      float rimK = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
      totalEmissiveRadiance *= (0.18 + rimK * ${rim.toFixed(2)});
      #ifdef USE_COLOR
      totalEmissiveRadiance *= vColor;
      #endif`); };
    m.customProgramCacheKey = () => key; return m; };

  // ---------- light ----------
  add(new THREE.HemisphereLight(0x8d7bff, 0x0a0420, 0.5));
  const key = add(new THREE.DirectionalLight(0xffffff, 0.9)); key.position.set(-200, 400, 260);
  const you = add(new THREE.PointLight(0x80f0ff, 2.2, 360, 0));   // your light on the swarm (no physical fall-off: the world is big)

  // ---------- the floor: an endless hex grid that follows you ----------
  const floorU = { uCol: { value: new THREE.Color(0x6a4dff) }, uP: { value: new THREE.Vector2() }, uT: { value: 0 }, uYou: { value: new THREE.Color(0x80f0ff) } };
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: floorU, depthWrite: true,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec3 uCol, uYou; uniform vec2 uP; uniform float uT; varying vec3 vW;
      float hexD(vec2 p){ p /= 34.0; vec2 r = vec2(1.0, 1.7320508); vec2 h = r * 0.5; vec2 a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 q = abs(g); return 0.5 - max(dot(q, normalize(vec2(1.0, 1.7320508))), q.x); }
      void main(){ float d = hexD(vW.xz); float lw = max(0.035, fwidth(d) * 1.2); float line = smoothstep(lw, 0.0, d) * clamp(0.035 / lw, 0.25, 1.0); float dist = length(vW.xz - uP);
        vec3 c = vec3(0.006, 0.002, 0.026) + uCol * line * 0.16 * (0.6 + 0.4 * smoothstep(900.0, 0.0, dist));
        c += uYou * smoothstep(220.0, 0.0, dist) * 0.06 + uYou * line * smoothstep(160.0, 0.0, dist) * 0.25;
        float fade = smoothstep(1300.0, 500.0, dist); gl_FragColor = vec4(c * fade, 1.0); }` })));

  // ---------- you ----------
  const youBall = add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  const youGlow = add(K.liftGlow(new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))), { hole: 0.18 }));
  const youRing = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ---------- the swarm: one instanced mesh per kind ----------
  const SHAPES = {
    tri: () => new THREE.ConeGeometry(1.15, 1.2, 3).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2),   // a pyramid lying down, nose forward (+x)
    eye: () => new THREE.ConeGeometry(1.15, 1.3, 3).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2),
    sq: () => new THREE.BoxGeometry(1.6, 1.6, 1.6),
    dia: () => new THREE.OctahedronGeometry(1, 0).scale(1.25, 0.9, 0.85),
    hex: () => new THREE.CylinderGeometry(1, 1, 1.1, 6),
    pent: () => new THREE.CylinderGeometry(1, 1, 1.3, 5),
    star: () => new THREE.IcosahedronGeometry(0.75, 0),
  };
  const kinds = {};
  for (const type in S.ENEMY) { const en = S.ENEMY[type]; if (en.shape === "eclipse") continue;
    const geo = SHAPES[en.shape](); const mesh = new THREE.InstancedMesh(geo, neonStd("ll-" + en.shape, en.shape === "star" ? 3 : 2.4), en.boss ? 8 : 400);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.setColorAt(0, C.set(1, 1, 1)); add(mesh); kinds[type] = { mesh, col: lin(en.c, 1.6), n: 0, cap: en.boss ? 8 : 400 }; }
  // the Wardens wear spikes
  const spikeMesh = add(new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.9, 4).translate(0, 0.95, 0), neonStd("ll-spike", 2.6), 8 * 12)); spikeMesh.frustumCulled = false; spikeMesh.setColorAt(0, C.set(1, 1, 1));
  const spikeDirs = Array.from({ length: 12 }, (_, i) => { const phi = Math.acos(1 - 2 * (i + 0.5) / 12), th = Math.PI * (1 + Math.sqrt(5)) * i; return new THREE.Vector3(Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi)); });   // spread evenly over the sphere
  // the Eclipse: a black sphere with a corona
  const eclipse = add(new THREE.Group()); eclipse.visible = false;
  eclipse.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: 0x000000 })));
  const corona = new THREE.Sprite(fogOff(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(1.5, 0.85, 0.32), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); corona.scale.setScalar(3.0); eclipse.add(K.liftGlow(corona, { hole: 0.3 }));
  const crown = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2) })); eclipse.add(crown);

  // ---------- light on the floor, pickups ----------
  const gemMesh = add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 400)); gemMesh.frustumCulled = false; gemMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); gemMesh.setColorAt(0, C.set(1, 1, 1));
  const pickMesh = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 16)); pickMesh.frustumCulled = false; pickMesh.setColorAt(0, C.set(1, 1, 1));
  const orbMesh = add(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 1.8) }), 120)); orbMesh.frustumCulled = false;

  // ---------- weapons ----------
  const boltMesh = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3, 3.2) }), 240)); boltMesh.frustumCulled = false; boltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const bladeGeo = new THREE.TorusGeometry(1, 0.22, 6, 18, 2.1).rotateZ(-1.05).translate(-1, 0, 0).rotateX(Math.PI / 2).scale(1, 0.35, 1);   // a crescent, centred, its curve facing you
  const bladeMesh = add(new THREE.InstancedMesh(bladeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.1) }), 16)); bladeMesh.frustumCulled = false; bladeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const beamMesh = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8)); beamMesh.frustumCulled = false; beamMesh.setColorAt(0, C.set(1, 1, 1));
  const cometMesh = add(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.5) }), 24)); cometMesh.frustumCulled = false;
  const trailMesh = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 1, 1, 8, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.9, 0.3), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }), 24)); trailMesh.frustumCulled = false;
  const arcGeo = new THREE.BufferGeometry(), arcPos = new Float32Array(60 * 8 * 2 * 3); arcGeo.setAttribute("position", new THREE.BufferAttribute(arcPos, 3).setUsage(THREE.DynamicDrawUsage));
  const arcLines = add(new THREE.LineSegments(arcGeo, fogOff(new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 2.6, 3.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })))); arcLines.frustumCulled = false;
  // rings on the floor: pulses, impacts, a Warden's end
  const ringPool = Array.from({ length: 40 }, () => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })))); m.visible = false; return m; });
  const burnPool = Array.from({ length: 30 }, () => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), fogOff(new THREE.MeshBasicMaterial({ map: K.softTexture(), color: new THREE.Color(1.1, 0.35, 0.08), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); m.visible = false; return m; });
  // sparks
  const MAXP = 600, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = add(new THREE.Points(pGeo, fogOff(new THREE.PointsMaterial({ size: 6, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })))); sparks.frustumCulled = false;

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.48, 0.42, 0.88], vignette: 0.8, grain: 0.02 });
  const neon = new ShaderPass({ name: 'HQNeon', uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area
        float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- fit: about as much of the floor as the Original shows, seen from above and behind ----------
  let W = 0, H = 0, D = 600, lastZ = 0; const PITCH = THREE.MathUtils.degToRad(56);
  function fit() {
    const w = innerWidth, h = innerHeight;
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); lastZ = 0; }
    if (S.Z !== lastZ) { lastZ = S.Z; const vh = H / S.Z; D = vh * Math.sin(PITCH) / (2 * Math.tan(THREE.MathUtils.degToRad(22.5))) * 1.05; scene.fog.near = D * 0.9; scene.fog.far = D * 2.6; }
  }

  // ---------- a frame ----------
  let rainbowT = 0;
  function render(dt, shake) {
    fit(); const t = S.t, P = S.P, CH = S.CH; if (!P) { post.render(dt); return; }
    const sx = (shake && shake.sx || 0) / S.Z, sy = (shake && shake.sy || 0) / S.Z;
    camera.position.set(P.x - sx, D * Math.sin(PITCH), P.y + D * Math.cos(PITCH) - sy); camera.lookAt(P.x - sx, 0, P.y - sy);
    floorU.uP.value.set(P.x, P.y); floorU.uT.value = t; floor.position.set(Math.round(P.x / 200) * 200, 0, Math.round(P.y / 200) * 200);
    const cc = lin(CH.c); floorU.uYou.value.copy(cc);
    // you
    const pulse = 1 + 0.06 * Math.sin(t * 5);
    youBall.position.set(P.x, 14, P.y); youBall.scale.setScalar(P.r * 0.85 * pulse); youBall.material.color.copy(lin(CH.c, 1.2)).lerp(C.setRGB(2.4, 2.4, 2.4), 0.55);
    youGlow.position.copy(youBall.position); youGlow.scale.setScalar(P.r * 9); youGlow.material.color.copy(lin(CH.c, 1.4)); youGlow.material.opacity = 0.65 + (S.light < 0.25 ? 0.25 * Math.sin(t * 8) : 0);
    youRing.position.set(P.x, 0.6, P.y); youRing.scale.setScalar(P.r * 2.6); youRing.material.color.copy(lin(CH.c, 1.5));
    you.position.set(P.x, 70, P.y); you.color.copy(cc);
    // the swarm
    for (const k in kinds) kinds[k].n = 0; let nsp = 0; eclipse.visible = false;
    for (const e of S.enemies) { if (e.dead) continue;
      if (e.E.shape === "eclipse") { eclipse.visible = true; eclipse.position.set(e.x, e.r * 0.6, e.y); eclipse.scale.setScalar(e.r); eclipse.lookAt(camera.position); corona.material.opacity = 0.75 + 0.25 * Math.sin(t * 2); continue; }
      const kd = kinds[e.type]; if (!kd || kd.n >= kd.cap) continue; const h = e.r * (e.E.shape === "star" ? 1.4 : 0.75);
      const yaw = -(e.ang || 0), tilt = e.E.shape === "sq" || e.E.shape === "star" ? t * 0.9 + e.id : 0;
      E.set(e.E.shape === "sq" ? tilt * 0.5 : 0, yaw + (e.E.shape === "star" ? t * 1.5 : 0), e.E.shape === "sq" ? tilt * 0.3 : 0); Q.setFromEuler(E);
      M.compose(V.set(e.x, h, e.y), Q, SC.setScalar(e.r)); kd.mesh.setMatrixAt(kd.n, M); kd.mesh.setColorAt(kd.n, e.flash > 0 ? C.setRGB(3, 3, 3) : kd.col); kd.n++;
      if (e.E.shape === "star") for (const d of spikeDirs) { if (nsp >= 96) break; Q.setFromUnitVectors(UP, V.copy(d).applyEuler(E).normalize()); M.compose(SC.set(e.x, h, e.y), Q, V.setScalar(e.r)); spikeMesh.setMatrixAt(nsp, M); spikeMesh.setColorAt(nsp, e.flash > 0 ? C.setRGB(3, 3, 3) : kd.col); nsp++; }
    }
    for (const k in kinds) { const m = kinds[k].mesh; m.count = kinds[k].n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    spikeMesh.count = nsp; spikeMesh.instanceMatrix.needsUpdate = true; if (spikeMesh.instanceColor) spikeMesh.instanceColor.needsUpdate = true;
    // light on the floor
    let ng = 0; for (const g of S.gems) { if (ng >= 400) break; const r = g.v >= 25 ? 7 : g.v >= 5 ? 5.5 : 4.2; Q.setFromEuler(E.set(0, t * 2 + g.x, 0)); M.compose(V.set(g.x, 5 + Math.sin(t * 3 + g.x) * 1.5, g.y), Q, SC.set(r, r * 1.3, r)); gemMesh.setMatrixAt(ng, M);
      gemMesh.setColorAt(ng, g.v >= 25 ? C.setRGB(1.6, 0.55, 2.2) : g.v >= 5 ? C.setRGB(0.45, 2.1, 1.3) : C.setRGB(0.2, 1.5, 1.9)); ng++; }
    gemMesh.count = ng; gemMesh.instanceMatrix.needsUpdate = true; if (gemMesh.instanceColor) gemMesh.instanceColor.needsUpdate = true;
    let npk = 0; for (const p of S.pickups) { if (npk >= 16) break; const bob = 10 + Math.sin(t * 4 + p.x) * 3, s = p.k === "chest" ? 16 : 9; Q.setFromEuler(E.set(0, t * 1.5, p.k === "chest" ? 0 : 0.78)); M.compose(V.set(p.x, bob, p.y), Q, SC.set(s, p.k === "chest" ? s * 0.75 : s, s)); pickMesh.setMatrixAt(npk, M);
      pickMesh.setColorAt(npk, p.k === "chest" ? C.setRGB(3, 2.3, 0.6) : p.k === "glow" ? C.setRGB(3, 2.8, 1.6) : C.setRGB(0.6, 3, 1.8)); npk++; }
    pickMesh.count = npk; pickMesh.instanceMatrix.needsUpdate = true; if (pickMesh.instanceColor) pickMesh.instanceColor.needsUpdate = true;
    let no = 0; for (const o of S.orbs) { if (no >= 120) break; M.compose(V.set(o.x, 10, o.y), Q.identity(), SC.setScalar(4)); orbMesh.setMatrixAt(no++, M); } orbMesh.count = no; orbMesh.instanceMatrix.needsUpdate = true;
    // bolts
    let nb = 0; for (const s of S.shots) { if (nb >= 240) break; const a = Math.atan2(s.vy, s.vx); Q.setFromEuler(E.set(0, -a, 0)); M.compose(V.set(s.x, 12, s.y), Q, SC.set(26, s.r * 0.9, s.r * 0.9)); boltMesh.setMatrixAt(nb++, M); }
    boltMesh.count = nb; boltMesh.instanceMatrix.needsUpdate = true;
    // blades
    let nbl = 0; const own = S.owned;
    if (own.blades && S.wstate.blades) { const s = S.ws("blades"), st = S.wstate.blades, R = s.rad * S.areaMul(), br = 13 * S.areaMul();
      const ring = (cnt, rad, dir, ph) => { for (let i = 0; i < cnt && nbl < 16; i++) { const a = dir * st.ang + ph + i / cnt * Math.PI * 2; Q.setFromEuler(E.set(0, -a, 0)); M.compose(V.set(P.x + Math.cos(a) * rad, 12, P.y + Math.sin(a) * rad), Q, SC.setScalar(br * 1.05)); bladeMesh.setMatrixAt(nbl++, M); } };
      ring(s.n, R, 1, 0); if (s.inner) ring(s.inner, R * 0.6, -1.4, 0.3); }
    bladeMesh.count = nbl; bladeMesh.instanceMatrix.needsUpdate = true;
    // beams
    let nbe = 0; rainbowT += dt;
    if (own.prism && S.wstate.prism) { const s = S.ws("prism"), st = S.wstate.prism, len = s.len * S.areaMul(), rb = [[255, 60, 120], [255, 210, 63], [61, 255, 176], [0, 229, 255], [120, 110, 255], [201, 77, 255]];
      for (let b = 0; b < s.beams && nbe < 8; b++) { const a = st.ang + b / s.beams * Math.PI * 2; Q.setFromEuler(E.set(0, -a, 0)); M.compose(V.set(P.x, 12, P.y), Q, SC.set(len, 3, 3)); beamMesh.setMatrixAt(nbe, M);
        beamMesh.setColorAt(nbe, lin(S.evolved.prism ? rb[b % 6] : S.WEAPONS.prism.c, 2.6)); nbe++; } }
    beamMesh.count = nbe; beamMesh.instanceMatrix.needsUpdate = true; if (beamMesh.instanceColor) beamMesh.instanceColor.needsUpdate = true;
    // comets falling out of the sky
    let nc = 0; for (const c of S.comets) { if (nc >= 24) break; const hgt = Math.max(0, c.fall) / 0.45 * 420; M.compose(V.set(c.x - hgt * 0.35, hgt + 8, c.y - hgt * 0.2), Q.identity(), SC.setScalar(9)); cometMesh.setMatrixAt(nc, M);
      Q.setFromUnitVectors(UP, V.set(0.35, 1, 0.2).normalize()); M.compose(SC.set(c.x - hgt * 0.35, hgt + 8, c.y - hgt * 0.2), Q, V.set(9, 140, 9)); trailMesh.setMatrixAt(nc, M); nc++; }
    cometMesh.count = nc; trailMesh.count = nc; cometMesh.instanceMatrix.needsUpdate = true; trailMesh.instanceMatrix.needsUpdate = true;
    // arcs: jagged lines from strike to strike
    let na = 0; for (const a of S.arcs) { const k2 = a.life / a.max; for (let i = 1; i < a.pts.length; i++) { const [ax, ay] = a.pts[i - 1], [bx, by] = a.pts[i]; let px = ax, py = ay;
        for (let s2 = 1; s2 <= 4; s2++) { if (na >= 60 * 8) break; const u = s2 / 4, j = s2 < 4 ? (Math.random() - 0.5) * 18 : 0, nx = ax + (bx - ax) * u + j, ny = ay + (by - ay) * u - j, o = na * 6;
          arcPos[o] = px; arcPos[o + 1] = 12 + k2 * 4; arcPos[o + 2] = py; arcPos[o + 3] = nx; arcPos[o + 4] = 12 + k2 * 4; arcPos[o + 5] = ny; px = nx; py = ny; na++; } } }
    arcGeo.setDrawRange(0, na * 2); arcGeo.attributes.position.needsUpdate = true;
    // rings and burning ground
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], k2 = r.life / r.max, rr = r.r1 + (r.r0 - r.r1) * k2; m.visible = true; m.position.set(r.x, 2, r.y); m.scale.setScalar(Math.max(1, rr)); m.material.color.copy(lin(r.c, 2.2)); m.material.opacity = k2; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    let nbu = 0; for (const b of S.burns) { if (nbu >= burnPool.length) break; const m = burnPool[nbu++]; m.visible = true; m.position.set(b.x, 1.2, b.y); m.scale.setScalar(b.r); m.material.opacity = Math.min(1, b.life) * 0.5; }
    for (let i = nbu; i < burnPool.length; i++) burnPool[i].visible = false;
    // sparks
    let np = 0; for (const p of S.fx) { if (np >= MAXP) break; const k2 = p.life / p.max; pPos[np * 3] = p.x; pPos[np * 3 + 1] = 8 + (1 - k2) * 10; pPos[np * 3 + 2] = p.y; const c = p.c; pCol[np * 3] = c[0] / 255 * 2 * k2; pCol[np * 3 + 1] = c[1] / 255 * 2 * k2; pCol[np * 3 + 2] = c[2] / 255 * 2 * k2; np++; }
    pGeo.setDrawRange(0, np); pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    post.bloom.strength = 0.48 + (S.flash || 0) * 0.8;
    post.render(dt);
  }
  return { ok: true, render };
}
