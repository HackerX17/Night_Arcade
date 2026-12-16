// Midnight Carnival in 3D: the fair itself. A turning Ferris wheel lit with bulbs, a coaster looping behind it, five
// striped booths in an arc with neon signs, strings of bulbs swinging between poles, all over wet asphalt that mirrors
// the lights. On the fair screen the camera drifts slowly round; when you step up to a booth it walks over and stands in
// front of that booth, and the game's own 2D booth and stage sit on top. Lighting stays gentle (ACES 1.0, soft bloom) so
// the bulbs read as points of light, not glare, and the stage in front stays easy to read.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";

const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05030c); scene.fog = new THREE.FogExp2(0x070312, 0.014);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 400);
  const add = (o, p = scene) => { p.add(o); return o; };
  const glowC = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
  add(new THREE.HemisphereLight(0x8a7dff, 0x0a0410, 0.5));
  const moon = add(new THREE.DirectionalLight(0xc8d2ff, 0.45)); moon.position.set(-40, 80, 30);
  try { scene.environment = K.cityEnv(renderer, { sky: [0.015, 0.008, 0.04], horizon: [0.4, 0.12, 0.38], intensity: 0.5, windows: 0.4 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- wet ground ----------
  const groundMat = K.pbr("asphalt_02", { repeat: [18, 18], color: 0x3a3048, roughness: 0.85 });
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(220, 220), groundMat)); ground.rotation.x = -Math.PI / 2;
  const mir = q !== "low" ? K.mirror(renderer, { w: 220, d: 220, scale: q === "high" ? 0.4 : 0.28, hide: [ground] }) : null;
  if (mir) { add(mir.mesh); K.wetStandard(groundMat, mir, { wet: 0.55, puddles: 0.5, ripple: 0.5, groundY: 0 }); }

  // ---------- bulbs: one instanced mesh for every bulb in the fair ----------
  const bulbs = []; const bulb = (x, y, z, col, ph = Math.random() * 6.28, blink = 1) => bulbs.push({ p: new THREE.Vector3(x, y, z), col: new THREE.Color(col), ph, blink });
  const sway = []; // string-light bulbs that hang on a swinging wire

  // ---------- the five booths, in an arc facing the middle ----------
  const BOOTHS = S.MC.BOOTHS, R = 17, boothAt = [];
  const stripe = (c1, c2) => { const c = document.createElement("canvas"); c.width = 256; c.height = 8; const g = c.getContext("2d"); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 32, 0, 32, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2216, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x150a22, roughness: 0.9 });
  BOOTHS.forEach((b, i) => {
    const a = Math.PI + (i - 2) * 0.5, px = Math.sin(a) * R, pz = Math.cos(a) * R, col = S.COL[b.id];
    const grp = add(new THREE.Group()); grp.position.set(px, 0, pz); grp.rotation.y = a + Math.PI; // faces the middle
    const W = 6.4, Hh = 4.2, D = 3;
    add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, Hh, 0.2), dark), grp).position.set(0, Hh / 2, -D / 2);
    for (const sx of [-1, 1]) { add(new THREE.Mesh(new THREE.BoxGeometry(0.22, Hh + 0.6, 0.22), wood), grp).position.set(sx * W / 2, (Hh + 0.6) / 2, D / 2); add(new THREE.Mesh(new THREE.BoxGeometry(0.2, Hh, D), dark), grp).position.set(sx * (W / 2 - 0.1), Hh / 2, 0); }
    const counter = add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 1.1, 0.7), wood), grp); counter.position.set(0, 0.55, D / 2 - 0.2);
    add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: glowC(col, 1.2) })), grp).position.set(0, 1.11, D / 2 + 0.16);
    // the striped awning, sloping out over the counter
    const aw = add(new THREE.Mesh(new THREE.PlaneGeometry(W + 0.6, 2.2), new THREE.MeshStandardMaterial({ map: stripe(col, "#f2ecff"), roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: stripe(col, "#f2ecff"), emissiveIntensity: 0.12 })), grp);
    aw.position.set(0, Hh + 0.55, D / 2 - 0.2); aw.rotation.x = -Math.PI / 2 + 0.42;
    const sign = add(K.neonSign(b.name.toUpperCase(), { color: col, w: 4.6, glow: 1.25 }), grp); sign.position.set(0, Hh + 1.75, D / 2 - 0.95);
    // a row of bulbs along the awning's edge and up the posts
    const wp = new THREE.Vector3();
    for (let k = 0; k < 13; k++) { wp.set(-W / 2 + k * W / 12, Hh + 0.12, D / 2 + 0.75).applyEuler(grp.rotation).add(grp.position); bulb(wp.x, wp.y, wp.z, k % 2 ? col : "#ffe9a8", k * 0.7); }
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) { wp.set(sx * W / 2, 0.8 + k * 0.85, D / 2 + 0.14).applyEuler(grp.rotation).add(grp.position); bulb(wp.x, wp.y, wp.z, col, k + i); }
    // prizes on the back wall: soft coloured shapes
    for (let k = 0; k < 6; k++) { const pc = ["#ff4fb8", "#6ee7ff", "#ffd23f", "#b48cff", "#8dffc2", "#ff8e5e"][(k + i) % 6]; const m = add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.6, emissive: pc, emissiveIntensity: 0.25 })), grp); m.position.set(-2.5 + k, 3.3 + (k % 2) * 0.1, -D / 2 + 0.4); }
    const look = new THREE.Vector3(px, 2.4, pz), dir = new THREE.Vector3(-px, 0, -pz).normalize();
    boothAt.push({ id: b.id, look, cam: look.clone().addScaledVector(dir, 10.5).add(new THREE.Vector3(0, 1.4, 0)) });
    // a little light on the ground in front of each booth
    const pl = add(new THREE.PointLight(new THREE.Color(col), 6, 12, 2)); pl.position.copy(look).addScaledVector(dir, 2.5).setY(3.2);
  });

  // ---------- the Ferris wheel ----------
  const wheel = add(new THREE.Group()); wheel.position.set(0, 17, -42);
  const WR = 13, rimMat = new THREE.MeshBasicMaterial({ color: glowC("#ff4fb8", 0.9) }), spokeMat = new THREE.MeshStandardMaterial({ color: 0x4a3a6a, roughness: 0.5, metalness: 0.6 });
  const spin = add(new THREE.Group(), wheel);
  for (const zz of [-0.9, 0.9]) { const rim = add(new THREE.Mesh(new THREE.TorusGeometry(WR, 0.12, 8, 120), rimMat), spin); rim.position.z = zz; const in2 = add(new THREE.Mesh(new THREE.TorusGeometry(WR * 0.55, 0.08, 6, 80), new THREE.MeshBasicMaterial({ color: glowC("#6ee7ff", 0.7) })), spin); in2.position.z = zz; }
  const NS = 16, gond = [];
  for (let k = 0; k < NS; k++) { const a = k * Math.PI * 2 / NS; const sp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, WR, 5), spokeMat), spin); sp.position.set(Math.cos(a) * WR / 2, Math.sin(a) * WR / 2, 0); sp.rotation.z = a - Math.PI / 2;
    const gd = add(new THREE.Group(), wheel); const cab = add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: ["#ff4fb8", "#6ee7ff", "#ffd23f", "#b48cff"][k % 4], roughness: 0.5, emissive: ["#ff4fb8", "#6ee7ff", "#ffd23f", "#b48cff"][k % 4], emissiveIntensity: 0.18 })), gd); cab.position.y = -0.9;
    gond.push({ g: gd, a }); }
  // the wheel's bulbs turn with it, so they get their own instanced ring
  const wheelBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial(), 96); spin.add(wheelBulbs);
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  for (let k = 0; k < 96; k++) { const a = k * Math.PI * 2 / 48, zz = k < 48 ? 0.9 : -0.9; tmpM.makeTranslation(Math.cos(a) * (WR + 0.2), Math.sin(a) * (WR + 0.2), zz); wheelBulbs.setMatrixAt(k, tmpM); wheelBulbs.setColorAt(k, tmpC.set(k % 2 ? "#ffd23f" : "#ff8fd6").multiplyScalar(1.5)); }
  for (const sx of [-1, 1]) { const leg = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 19, 8), spokeMat), wheel); leg.position.set(sx * 5, -8.5, 1.4); leg.rotation.z = sx * 0.28; const leg2 = leg.clone(); leg2.position.z = -1.4; wheel.add(leg2); }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3.2, 12), spokeMat), wheel).rotation.x = Math.PI / 2;
  add(K.glowSprite(new THREE.Color("#ff4fb8").getHex(), 34, 0.18), wheel);

  // ---------- a coaster looping behind the fair ----------
  const pts = []; for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 46 + 8, 6 + 5 * Math.sin(a * 3) + 3 * Math.sin(a * 5 + 1), Math.sin(a) * 18 - 58)); }
  const track = new THREE.CatmullRomCurve3(pts, true);
  add(new THREE.Mesh(new THREE.TubeGeometry(track, 400, 0.14, 6, true), new THREE.MeshBasicMaterial({ color: glowC("#b48cff", 1.0) })));
  for (let k = 0; k < 40; k++) { const p = track.getPoint(k / 40); const s = add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, p.y, 5), spokeMat)); s.position.set(p.x, p.y / 2, p.z); }
  const coasterCar = add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.1), new THREE.MeshStandardMaterial({ color: "#b48cff", emissive: "#b48cff", emissiveIntensity: 0.45 })));

  // ---------- tents and the far fair ----------
  const tentCols = ["#ff4fb8", "#6ee7ff", "#ffd23f", "#b48cff", "#8dffc2"];
  for (let k = 0; k < 12; k++) { const a = -1.2 + k * 0.22 + (k % 2) * 0.05, r = 30 + (k % 3) * 6, x = Math.sin(a) * r, z = -Math.cos(a) * r - 6; if (Math.abs(x) < 9 && z < -30) continue;
    const c = tentCols[k % 5], h = 3 + (k % 3), base = add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, h * 0.55, 12), dark)); base.position.set(x, h * 0.27, z);
    const roof = add(new THREE.Mesh(new THREE.ConeGeometry(3.1, h * 0.7, 12), new THREE.MeshStandardMaterial({ map: stripe(c, "#f2ecff"), roughness: 0.7, emissive: 0xffffff, emissiveMap: stripe(c, "#f2ecff"), emissiveIntensity: 0.1 }))); roof.position.set(x, h * 0.55 + h * 0.35, z);
    bulb(x, h * 0.55 + h * 0.72, z, c, k); }

  // ---------- strings of bulbs between tall poles ----------
  const poles = [];
  for (let k = 0; k < 7; k++) { const a = Math.PI + (k - 3) * 0.5, r = 23; poles.push(new THREE.Vector3(Math.sin(a) * r, 7.5, Math.cos(a) * r)); }
  poles.push(new THREE.Vector3(-9, 7.5, 6), new THREE.Vector3(9, 7.5, 6));
  for (const p of poles) { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, p.y, 6), wood)); m.position.set(p.x, p.y / 2, p.z); }
  const wires = []; const link = (a, b, n = 14, sag = 1.6) => { const w = { a, b, sag, idx: [] }; for (let k = 1; k < n; k++) { w.idx.push(bulbs.length); bulb(0, 0, 0, ["#ffd23f", "#ff4fb8", "#6ee7ff", "#fff3c4"][k % 4], k * 0.9); } wires.push(w); };
  for (let k = 0; k < 6; k++) link(poles[k], poles[k + 1]);
  link(poles[0], poles[7], 18, 2.4); link(poles[6], poles[8], 18, 2.4); link(poles[3], poles[7], 18, 2.2); link(poles[3], poles[8], 18, 2.2);
  const wireGeo = new THREE.BufferGeometry(), wireP = new Float32Array(wires.length * 20 * 2 * 3); wireGeo.setAttribute("position", new THREE.BufferAttribute(wireP, 3));
  add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x302438 })));
  const sagAt = (w, f, swing) => new THREE.Vector3().lerpVectors(w.a, w.b, f).add(new THREE.Vector3(swing * Math.sin(f * Math.PI) * 0.3, -w.sag * 4 * f * (1 - f), 0));

  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial(), bulbs.length); add(bulbMesh);
  for (const [x, y, z, c, s] of [[0, 17, -42, "#ff4fb8", 26], [-14, 5, -12, "#ffd23f", 10], [14, 5, -12, "#6ee7ff", 10]]) { const sp = add(K.glowSprite(new THREE.Color(c).getHex(), s, 0.22)); sp.position.set(x, y, z); }

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.4, 0.86], vignette: 0.55, grain: 0.012 });
  let VWp = 0, VHp = 0;
  function size() { const w = innerWidth, h = innerHeight; if (w !== VWp || h !== VHp) { VWp = w; VHp = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); if (mir) mir.resize(); camera.aspect = w / h; camera.fov = w < h ? 70 : 55; camera.updateProjectionMatrix(); } }
  addEventListener("resize", size);

  const camPos = new THREE.Vector3(0, 7, 28), camLook = new THREE.Vector3(0, 6, -14), want = new THREE.Vector3(), wantL = new THREE.Vector3();
  let t = 0;
  function render(dt) {
    size(); t += dt; const calm = CALM(), st = S.state, inBooth = S.S && st !== "menu" && st !== "intro" && st !== "prizes";
    // the wheel turns, the gondolas hang level, the coaster car runs its loop
    spin.rotation.z = -t * (calm ? 0.025 : 0.06);
    for (const gd of gond) { const a = gd.a + spin.rotation.z; gd.g.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 0); gd.g.rotation.z = calm ? 0 : Math.sin(t * 1.3 + gd.a * 3) * 0.05; }
    const cf = (t * (calm ? 0.01 : 0.03)) % 1, cp = track.getPointAt(cf), ct = track.getTangentAt(cf); coasterCar.position.copy(cp).setY(cp.y + 0.6); coasterCar.lookAt(cp.clone().add(ct)); coasterCar.rotateY(Math.PI / 2);
    // wires swing a little in the night air
    let wi = 0; for (const w of wires) { const sw = calm ? 0 : Math.sin(t * 0.7 + wi) * 0.8; for (let k = 0; k < 20; k++) { const p0 = sagAt(w, k / 20, sw), p1 = sagAt(w, (k + 1) / 20, sw); wireP.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z], (wi * 20 + k) * 6); }
      w.idx.forEach((bi, k) => bulbs[bi].p.copy(sagAt(w, (k + 1) / (w.idx.length + 1), sw)).add(new THREE.Vector3(0, -0.12, 0))); wi++; }
    wireGeo.attributes.position.needsUpdate = true;
    for (let k = 0; k < bulbs.length; k++) { const b = bulbs[k], tw = calm ? 1 : 0.7 + 0.3 * Math.sin(t * 2.2 + b.ph); tmpM.makeTranslation(b.p.x, b.p.y, b.p.z); bulbMesh.setMatrixAt(k, tmpM); bulbMesh.setColorAt(k, tmpC.copy(b.col).multiplyScalar(1.6 * tw)); }
    bulbMesh.instanceMatrix.needsUpdate = true; bulbMesh.instanceColor.needsUpdate = true;
    // camera: a slow drift round the fair, or standing at the booth you're playing
    if (inBooth) { const b = boothAt.find((x) => x.id === S.booth); want.copy(b.cam); wantL.copy(b.look); }
    else { const a = Math.sin(t * (calm ? 0.02 : 0.05)) * 0.45; want.set(Math.sin(a) * 30, 7.5, Math.cos(a) * 30 - 2); wantL.set(0, 7, -16); }
    const k = 1 - Math.exp(-dt * (inBooth ? 2.2 : 1.2)); camPos.lerp(want, k); camLook.lerp(wantL, k);
    camera.position.copy(camPos); camera.lookAt(camLook);
    if (mir) mir.beginFrame();
    post.grade.uniforms.tint.value.set(1, 1, 1); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene, camera, get bulbs() { return bulbs.length; } };
}
