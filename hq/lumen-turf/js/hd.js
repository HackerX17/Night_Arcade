// Lumen Turf in 3D: the city becomes a grid of dark street tiles seen from a chase camera above and behind the action.
// Claimed ground glows softly in its rider's colour with a brighter rim where one turf meets another; trails are low
// walls of light; riders are Blender light bikes tinted in their colours. Lighting is gentle (ACES 1.0, soft bloom) so
// your own trail and the rivals' trails read first and turf never washes out. The game itself runs unchanged.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";
import "./models.js";

const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 400);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };

  scene.background = lin([5, 4, 14]);
  scene.fog = new THREE.Fog(lin([12, 8, 30]), 30, 90);
  add(new THREE.HemisphereLight(0x9aa0e0, 0x180820, 0.7));
  const key = add(new THREE.DirectionalLight(0xdfe4ff, 0.8)); key.position.set(-8, 14, 6);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.35 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- the city: street tiles, turf glow, turf rims, a skyline round the edge ----------
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  let n = 0, tiles = null, glowT = null, rims = null, skyline = null, ownSeen = null, built = null;
  const tileMat = new THREE.MeshStandardMaterial({ color: 0x151030, roughness: 0.75, metalness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const wallMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const winTex = (() => { let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (R() < 0.4) { g.fillStyle = ["#9fe8ff", "#ffd9a0", "#e0c8ff"][Math.floor(R() * 3)]; g.globalAlpha = 0.4 + R() * 0.6; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; })();
  const cityMat = new THREE.MeshStandardMaterial({ color: 0x0b0b16, roughness: 0.8, metalness: 0.25, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.32 });
  const edgeLine = add(new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: lin([110, 255, 240], 0.5) })));
  const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color();
  const wx = (x) => x - n / 2 + 0.5, wz = (y) => y - n / 2 + 0.5;
  function build(W) {
    for (const o of [tiles, glowT, rims, skyline]) if (o) { scene.remove(o); o.dispose && o.dispose(); }
    n = W.n; const N = n * n; ownSeen = new Int8Array(N).fill(-2);
    tiles = add(new THREE.InstancedMesh(boxGeo, tileMat, N));
    for (let i = 0; i < N; i++) { const x = i % n, y = (i / n) | 0; M.compose(V.set(wx(x), -0.1, wz(y)), Qn.identity(), Sc.set(0.9, 0.2, 0.9)); tiles.setMatrixAt(i, M); }
    glowT = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), glowMat, N)); glowT.count = 0;
    rims = add(new THREE.InstancedMesh(boxGeo, rimMat, N * 2 + 4 * n)); rims.count = 0;
    let s = 3; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const list = [];
    for (let k = 0; k < 320; k++) { const side = k % 4, along = R() * (n + 24) - 12, out = 3 + R() * 16, w = 1 + R() * 2.2, h = 1.5 + R() * (out > 9 ? 12 : 6);
      const [x, z] = side === 0 ? [along - n / 2, -n / 2 - out] : side === 1 ? [along - n / 2, n / 2 + out] : side === 2 ? [-n / 2 - out, along - n / 2] : [n / 2 + out, along - n / 2]; list.push([x, z, w, h]); }
    skyline = add(new THREE.InstancedMesh(boxGeo, cityMat, list.length));
    list.forEach(([x, z, w, h], k) => { M.compose(V.set(x, h / 2 - 0.2, z), Qn.identity(), Sc.set(w, h, w)); skyline.setMatrixAt(k, M); });
    edgeLine.scale.set(n + 0.3, 0.04, n + 0.3); edgeLine.position.y = -0.22;
    built = W;
  }
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x06050c, roughness: 0.95 }))); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.24;
  const turfCol = (o, W, k) => lin(W.riders[o].col, k);
  function paintTurf(W) {
    const N = n * n; let changed = false; for (let i = 0; i < N; i++) if (W.own[i] !== ownSeen[i]) { changed = true; break; }
    if (!changed) return; ownSeen.set(W.own);
    let g = 0, r = 0; const ROT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    for (let i = 0; i < N; i++) { const o = W.own[i]; if (o < 0) continue; const x = i % n, y = (i / n) | 0;
      M.compose(V.set(wx(x), 0.012, wz(y)), Qn.identity(), Sc.set(1, 1, 1)); glowT.setMatrixAt(g, M); glowT.setColorAt(g, turfCol(o, W, 0.34)); g++;
      const c = turfCol(o, W, 1.05);
      // a rim on every side where this turf ends
      if (y === 0 || W.own[i - n] !== o) { M.compose(V.set(wx(x), 0.03, wz(y) - 0.47), Qn.identity(), Sc.set(1, 0.05, 0.07)); rims.setMatrixAt(r, M); rims.setColorAt(r++, c); }
      if (y === n - 1 || W.own[i + n] !== o) { M.compose(V.set(wx(x), 0.03, wz(y) + 0.47), Qn.identity(), Sc.set(1, 0.05, 0.07)); rims.setMatrixAt(r, M); rims.setColorAt(r++, c); }
      if (x === 0 || W.own[i - 1] !== o) { M.compose(V.set(wx(x) - 0.47, 0.03, wz(y)), ROT, Sc.set(1, 0.05, 0.07)); rims.setMatrixAt(r, M); rims.setColorAt(r++, c); }
      if (x === n - 1 || W.own[i + 1] !== o) { M.compose(V.set(wx(x) + 0.47, 0.03, wz(y)), ROT, Sc.set(1, 0.05, 0.07)); rims.setMatrixAt(r, M); rims.setColorAt(r++, c); } }
    glowT.count = g; rims.count = Math.min(r, rims.instanceMatrix.count);
    for (const o of [glowT, rims]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  }

  // ---------- trails: low walls of light, one segment per cell ----------
  const walls = add(new THREE.InstancedMesh(boxGeo, wallMat, 4000)); walls.count = 0; walls.frustumCulled = false; walls.setColorAt(0, new THREE.Color(1, 1, 1));   // colour attribute from the start: no recompile at the first trail
  function seg(k, ax, az, bx, bz, c, h) { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-3) return k;
    M.compose(V.set((ax + bx) / 2, h / 2, (az + bz) / 2), Qn.setFromAxisAngle(V2.set(0, 1, 0), -Math.atan2(dz, dx)), Sc.set(L + 0.14, h, 0.14)); walls.setMatrixAt(k, M); walls.setColorAt(k, c); return k + 1; }
  const V2 = new THREE.Vector3();

  // ---------- riders: Blender light bikes, a tinted clone each ----------
  let bikeProto = null; K.model("models/bike.glb").then((m) => { bikeProto = m; for (const r of bikes) r.rebuild = true; }).catch(() => { });
  const bikes = [];
  function bikeFor(p) {
    let b = bikes[p.i]; if (b && !b.rebuild && b.col === p.col) return b;
    if (b) scene.remove(b.g);
    const g = add(new THREE.Group()), c = lin(p.col);
    if (bikeProto) { const m = bikeProto.clone(true); m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.name === "glow") { o.material.color = c.clone(); o.material.emissive = c.clone(); o.material.emissiveIntensity = 1.6; } } }); m.scale.setScalar(1.15); g.add(m); }
    else { const m = new THREE.Mesh(new K.RoundedBoxGeometry(0.9, 0.32, 0.34, 2, 0.1), new THREE.MeshStandardMaterial({ color: 0x14121e, emissive: c, emissiveIntensity: 0.6 })); m.position.y = 0.2; g.add(m); }
    const halo = K.glowSprite(c.getHex(), 1.8, 0.55); halo.position.y = 0.2; g.add(halo);
    b = bikes[p.i] = { g, col: p.col, yaw: [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.dir], rebuild: false };
    return b;
  }

  // ---------- sparks ----------
  const sparkGeo = new THREE.BufferGeometry(), sparkPos = new Float32Array(240 * 3), sparkCol = new Float32Array(240 * 3);
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3)); sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
  const sparks = add(new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); sparks.frustumCulled = false;

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.4, 0.86], vignette: 0.6, grain: 0.016 });
  let VWp = 0, VHp = 0;
  function size() { const w = innerWidth, h = innerHeight; if (w === VWp && h === VHp) return; VWp = w; VHp = h;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener("resize", size);

  // the chase camera: above and a little behind the view centre, tilted 58 degrees, framing about as much city as the flat view
  const TILT = 58 * Math.PI / 180;
  function placeCam() {
    const cam = S.cam, rows = VHp / cam.s, dist = rows / (2 * Math.tan(camera.fov * Math.PI / 360)) * 0.92;
    const tx = cam.x - n / 2, tz = cam.y - n / 2 + 0.6;
    camera.position.set(tx, Math.sin(TILT) * dist, tz + Math.cos(TILT) * dist); camera.lookAt(tx, 0, tz);
  }
  const proj = new THREE.Vector3();
  function screen(p) { const [x, y] = S.posOf(p); proj.set(x - n / 2, 0.95, y - n / 2).project(camera); if (proj.z > 1) return null; return [(proj.x + 1) / 2 * VWp, (1 - proj.y) / 2 * VHp]; }

  let t = 0;
  function render(dt) {
    size(); t += dt; const W = S.W; if (!W) return;
    if (built !== W) { build(W); for (const b of bikes) if (b) scene.remove(b.g); bikes.length = 0; }
    paintTurf(W);
    // trails, each from where it left its turf up to the bike's interpolated position
    let k = 0; const you = S.you, dg = S.danger, pulse = dg > 0.05 ? dg * (0.5 + 0.5 * Math.sin(S.t * 16)) : 0;
    for (const p of W.riders) {
      const b = bikes[p.i]; if (!p.alive) { if (b) b.g.visible = false; continue; }
      if (p.tr.length) {
        let cc = p.col; if (p === you && pulse > 0.02 && S.mode === "run") cc = [cc[0] + (255 - cc[0]) * pulse, cc[1] + (80 - cc[1]) * pulse, cc[2] + (80 - cc[2]) * pulse];
        const c = lin(cc, 1.25), h = 0.34;
        const i0 = p.tr[0], dx0 = p.tr[1] !== undefined ? (p.tr[1] % n) - (i0 % n) : [1, 0, -1, 0][p.dir], dz0 = p.tr[1] !== undefined ? ((p.tr[1] / n) | 0) - ((i0 / n) | 0) : [0, 1, 0, -1][p.dir];
        let ax = (i0 % n) - n / 2 + 0.5 - dx0 * 0.5, az = ((i0 / n) | 0) - n / 2 + 0.5 - dz0 * 0.5;
        for (const i of p.tr) { if (k >= 3990) break; const bx = (i % n) - n / 2 + 0.5, bz = ((i / n) | 0) - n / 2 + 0.5; k = seg(k, ax, az, bx, bz, c, h); ax = bx; az = bz; }
        const [hx, hy] = S.posOf(p); k = seg(k, ax, az, hx - n / 2, hy - n / 2, c, h);
      }
      const bk = bikeFor(p); bk.g.visible = true; const [x, y] = S.posOf(p); bk.g.position.set(x - n / 2, 0, y - n / 2);
      const want = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.dir]; let d = want - bk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); bk.yaw += d * Math.min(1, dt * 18); bk.g.rotation.y = bk.yaw;
      bk.g.rotation.z = 0; bk.g.rotation.x = 0;
    }
    walls.count = k; walls.instanceMatrix.needsUpdate = true; if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
    for (let i = 0; i < bikes.length; i++) if (bikes[i] && !W.riders[i]) bikes[i].g.visible = false;
    // sparks
    const sp = S.sparks; let m = 0;
    for (const s of sp) { if (m >= 240) break; sparkPos[m * 3] = s.x - n / 2; sparkPos[m * 3 + 1] = 0.3 + (1 - s.life) * 0.5; sparkPos[m * 3 + 2] = s.y - n / 2; const c = lin(s.c, Math.min(1.4, s.life * 3)); sparkCol[m * 3] = c.r; sparkCol[m * 3 + 1] = c.g; sparkCol[m * 3 + 2] = c.b; m++; }
    sparkGeo.setDrawRange(0, m); sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;
    placeCam();
    const fl = CALM() ? S.flash * 0.3 : S.flash;
    post.grade.uniforms.tint.value.set(1 + fl * 0.1 + (S.mode === "run" ? pulse * 0.08 : 0), 1 + fl * 0.1, 1 + fl * 0.08); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene, camera, screen };
}
