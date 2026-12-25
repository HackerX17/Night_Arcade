// Neon Depths in 3D: the floor as a slab of glowing tiles hanging in a dark shaft, seen at an angle. Walls are violet
// pillars with lit edges, the stairs are a cyan well (a dashed gold ring while sealed), monsters are glowing solids in
// their own colours, and the tiles a monster will strike glow red. The game's own 2D layer draws the small marks on top
// (hit points, the resting "z", vent countdowns), placed through project(). Lighting stays gentle: ACES 1.0, soft bloom.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";

const CALM = () => !!window.ARCADE_CALM;

export function attach(S) {
  const q = K.tier(), ND = S.ND, W = ND.W, H = ND.H, MON = ND.MON;
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const c2d = document.getElementById("c"); c2d.parentNode.insertBefore(cv, c2d);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x030210); scene.fog = new THREE.Fog(0x030210, 16, 46);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 200);
  const add = (o, p = scene) => { p.add(o); return o; };
  const glowC = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
  add(new THREE.HemisphereLight(0x8a7dff, 0x05030c, 0.55));
  const key = add(new THREE.DirectionalLight(0xc8d2ff, 0.6)); key.position.set(-6, 14, 8);
  try { scene.environment = K.cityEnv(renderer, { sky: [0.01, 0.008, 0.04], horizon: [0.18, 0.1, 0.42], intensity: 0.35, windows: 0.2 }); } catch (e) { /* no reflections: still fine */ }
  const gx = (x) => x - (W - 1) / 2, gz = (y) => y - (H - 1) / 2;   // tile centre in the world

  // ---------- the shaft: rings of light falling away below the floor ----------
  const rings = [];
  for (let k = 0; k < 7; k++) { const r = add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 3 + k * 1.2, 0.01, H + 3 + k * 1.2)), new THREE.LineBasicMaterial({ color: glowC("#6ee7ff", 0.5), transparent: true, opacity: 0.5 }))); rings.push(r); }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 40, 0.08), new THREE.MeshBasicMaterial({ color: glowC("#9f8cff", 0.55) }))); p.position.set(sx * (W / 2 + 1.4), -20, sz * (H / 2 + 1.4)); }

  // ---------- the slab and its tiles ----------
  const slab = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.5, H + 0.3), new THREE.MeshStandardMaterial({ color: 0x0b0824, roughness: 0.6, metalness: 0.3 }))); slab.position.y = -0.3;
  const edge = add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 0.3, 0.5, H + 0.3)), new THREE.LineBasicMaterial({ color: glowC("#6ee7ff", 1.1) }))); edge.position.y = -0.3;
  const tileGeo = new THREE.BoxGeometry(0.94, 0.08, 0.94), tileMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.4, envMapIntensity: 0.6 });
  const tilesM = add(new THREE.InstancedMesh(tileGeo, tileMat, W * H)); const M4 = new THREE.Matrix4(), C = new THREE.Color();
  const wallGeo = new THREE.BoxGeometry(0.9, 0.85, 0.9), wallMat = new THREE.MeshStandardMaterial({ color: 0x2a1f5c, roughness: 0.5, metalness: 0.2, emissive: 0x1a1240, emissiveIntensity: 0.6 });
  const wallsM = add(new THREE.InstancedMesh(wallGeo, wallMat, W * H));
  const wallEdgeGeo = new THREE.EdgesGeometry(wallGeo), wallEdges = [];
  for (let k = 0; k < W * H; k++) { const e = add(new THREE.LineSegments(wallEdgeGeo, new THREE.LineBasicMaterial({ color: glowC("#b48cff", 1.0) }))); e.visible = false; wallEdges.push(e); }
  // grid lines between the tiles
  const gl = []; for (let x = 0; x <= W; x++) gl.push(x - W / 2, 0.06, -H / 2, x - W / 2, 0.06, H / 2); for (let y = 0; y <= H; y++) gl.push(-W / 2, 0.06, y - H / 2, W / 2, 0.06, y - H / 2);
  const gridGeo = new THREE.BufferGeometry(); gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gl, 3));
  add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: glowC("#6ee7ff", 0.35), transparent: true, opacity: 0.6 })));

  // ---------- red tiles where a blow will land, and the flash of one that just did ----------
  const plane = new THREE.PlaneGeometry(0.9, 0.9); plane.rotateX(-Math.PI / 2);
  const dangerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const dangerM = add(new THREE.InstancedMesh(plane, dangerMat, W * H)); dangerM.frustumCulled = false; dangerM.setColorAt(0, new THREE.Color(1, 1, 1));   // no recompile at the first red tile
  const strikeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const strikeM = add(new THREE.InstancedMesh(plane, strikeMat, 64)); strikeM.frustumCulled = false; strikeM.setColorAt(0, new THREE.Color(1, 1, 1));
  const frame = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.84, 0.001, 0.84)), dangerEdges = [];
  for (let k = 0; k < W * H; k++) { const e = add(new THREE.LineSegments(frame, new THREE.LineBasicMaterial({ color: glowC("#ff4f6a", 1.3) }))); e.visible = false; dangerEdges.push(e); }

  // ---------- the stairs ----------
  const stairs = add(new THREE.Group());
  const well = []; for (let k = 0; k < 3; k++) { const s = 0.7 - k * 0.2, e = add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s, 0.001, s)), new THREE.LineBasicMaterial({ color: glowC("#dffbff", 1.4) })), stairs); e.position.y = 0.05 + k * 0.004; e.material.transparent = true; e.material.opacity = 1 - k * 0.3; well.push(e); }   // all three above the tile top (0.04); depth shown by size and fade
  const wellGlow = add(K.glowSprite(0x6ee7ff, 1.6, 1.4), stairs); wellGlow.position.y = 0.15;
  const seal = add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 40, Math.PI * 2), new THREE.MeshBasicMaterial({ color: glowC("#ffd23f", 1.2) })), stairs); seal.rotation.x = -Math.PI / 2; seal.position.y = 0.12;
  const stairLight = add(new THREE.PointLight(0x6ee7ff, 3, 4, 2), stairs); stairLight.position.y = 0.6;

  // ---------- shards, hearts and vents ----------
  const shardGeo = new THREE.OctahedronGeometry(0.13), shardMat = new THREE.MeshStandardMaterial({ color: 0x8ff0ff, emissive: glowC("#6ee7ff", 1.4), roughness: 0.2 });
  const heartShape = new THREE.Shape(); heartShape.moveTo(0, -0.18); heartShape.bezierCurveTo(-0.3, 0.02, -0.18, 0.26, 0, 0.1); heartShape.bezierCurveTo(0.18, 0.26, 0.3, 0.02, 0, -0.18);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, { depth: 0.06, bevelEnabled: false }); heartGeo.center();
  const heartMat = new THREE.MeshStandardMaterial({ color: 0xff7aa8, emissive: glowC("#ff4f8c", 1.1), roughness: 0.3 });
  const items = new Map();
  const ventGeo = new THREE.BoxGeometry(0.62, 0.02, 0.08), ventMat = new THREE.MeshBasicMaterial({ color: glowC("#b48cff", 1.2) }); const vents = [];

  // ---------- monsters: one solid per kind, lit in its colour ----------
  const GEO = {
    mite: new THREE.IcosahedronGeometry(0.24, 0),
    lancer: new THREE.ConeGeometry(0.24, 0.55, 3),
    prism: (() => { const g = new THREE.OctahedronGeometry(0.26); g.scale(0.75, 1.3, 0.75); return g; })(),
    spore: new THREE.SphereGeometry(0.2, 14, 10),
    brute: new THREE.BoxGeometry(0.52, 0.48, 0.52),
  };
  const mats = {}; for (const [id, m] of Object.entries(MON)) mats[id] = new THREE.MeshStandardMaterial({ color: m.col, emissive: glowC(m.col, 0.7), roughness: 0.3, metalness: 0.2, flatShading: true });
  const sporeDot = new THREE.SphereGeometry(0.05, 6, 4);
  const keyRingGeo = new THREE.TorusGeometry(0.42, 0.022, 6, 40), keyMat = new THREE.MeshBasicMaterial({ color: glowC("#ffd23f", 1.3) });
  const mons = new Map();
  function monMesh(m) {
    const g = new THREE.Group(), body = add(new THREE.Mesh(GEO[m.type], mats[m.type].clone()), g); body.position.y = 0.32;
    if (m.type === "spore") for (let k = 0; k < 8; k++) { const d = add(new THREE.Mesh(sporeDot, mats.spore), body); const a = k * Math.PI / 4; d.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28); }
    const ring = add(new THREE.Mesh(keyRingGeo, keyMat), g); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; ring.visible = false;
    const glow = add(K.glowSprite(new THREE.Color(MON[m.type].col).getHex(), 1.1, 0.9), g); glow.position.y = 0.3;
    add(g); return { g, body, ring, seen: true };
  }

  // ---------- the hero ----------
  const hero = add(new THREE.Group());
  const core = add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe9fbff, emissive: glowC("#6ee7ff", 1.6), roughness: 0.2 })), hero); core.position.y = 0.32;
  const halo = add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 40), new THREE.MeshBasicMaterial({ color: glowC("#6ee7ff", 1.4) })), hero); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.08;
  const danger = add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 40), new THREE.MeshBasicMaterial({ color: glowC("#ff4f6a", 1.5), transparent: true })), hero); danger.rotation.x = -Math.PI / 2; danger.position.y = 0.1;
  add(K.glowSprite(0x6ee7ff, 1.4, 1.1), hero).position.y = 0.32;
  const heroLight = add(new THREE.PointLight(0x6ee7ff, 4, 4.5, 2), hero); heroLight.position.y = 0.9;

  const post = K.post(renderer, scene, camera, { bloom: [0.45, 0.42, 0.86], vignette: 0.55, grain: 0.01 });

  // ---------- camera: tilted so the whole floor fits between the score bar and the hint ----------
  let VWp = 0, VHp = 0, fitDist = 14;
  const TILT = 0.95;   // radians from the horizon
  const look = new THREE.Vector3(0, 0, 0.35);
  function place(d) { camera.position.set(0, Math.sin(TILT) * d, look.z + Math.cos(TILT) * d); camera.lookAt(look); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); }
  const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  function box() { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of corners) { const v = p.clone().project(camera), sx = (v.x + 1) / 2 * VWp, sy = (1 - v.y) / 2 * VHp; a = Math.min(a, sx); b = Math.max(b, sx); c = Math.min(c, sy); e = Math.max(e, sy); } return [a, b, c, e]; }
  let fitted = false;
  function size() {
    const w = innerWidth, h = innerHeight; if (w === VWp && h === VHp) return; VWp = w; VHp = h; fitted = false;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h;
  }
  function fit() {
    if (fitted) return; fitted = true; camera.clearViewOffset();
    const w = VWp, h = VHp, top = 76, bot = 54, aw = w - 16, ah = h - top - bot;
    // pull the camera back until the floor fits, then slide the picture so the floor sits in the middle of that space
    let lo = 4, hi = 80; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; place(mid); const [a, b, c, e] = box(); if (b - a <= aw && e - c <= ah) hi = mid; else lo = mid; }
    fitDist = hi; place(fitDist); const [, , c, e] = box(); const shift = (c + e) / 2 - (top + ah / 2);
    camera.setViewOffset(w, h, 0, shift, w, h); camera.updateProjectionMatrix();
  }
  addEventListener("resize", size);
  const v3 = new THREE.Vector3();
  function project(x, y) { fit(); v3.set(gx(x), 0.3, gz(y)).project(camera); return [(v3.x + 1) / 2 * VWp, (1 - v3.y) / 2 * VHp]; }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorP = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05), hit = new THREE.Vector3();
  function pick(cx, cy) { fit(); ndc.set(cx / VWp * 2 - 1, -(cy / VHp) * 2 + 1); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(floorP, hit)) return null; const x = Math.floor(hit.x + W / 2), y = Math.floor(hit.z + H / 2); return ND.inb(x, y) ? [x, y] : null; }

  let t = 0, lastFloor = null;
  function render(dt) {
    size(); t += dt; const calm = CALM(), R = S.R, F = R && R.F, playing = !!R && S.state !== "menu";
    for (let k = 0; k < rings.length; k++) { const f = ((k + (calm ? 0 : t * 0.25)) % rings.length) / rings.length; rings[k].position.y = -1 - f * 22; rings[k].material.opacity = 0.45 * (1 - f); }
    slab.visible = edge.visible = tilesM.visible = playing; hero.visible = stairs.visible = playing;
    if (!playing) {
      // the menu: the empty shaft turning slowly
      for (const e of wallEdges) e.visible = false; wallsM.count = 0; dangerM.count = 0; strikeM.count = 0; for (const e of dangerEdges) e.visible = false;
      for (const [, o] of mons) scene.remove(o.g); mons.clear(); for (const [, o] of items) scene.remove(o); items.clear(); for (const v of vents) scene.remove(v); vents.length = 0;
      const a = calm ? 0 : t * 0.05; camera.clearViewOffset(); camera.position.set(Math.sin(a) * 6, 10, Math.cos(a) * 6); camera.lookAt(0, -12, 0); camera.updateProjectionMatrix(); fitted = false; post.render(dt); return;
    }
    fit();
    // tiles and walls (rebuilt when the floor changes)
    if (F !== lastFloor) {
      lastFloor = F; let n = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = ND.idx(x, y);
        M4.makeTranslation(gx(x), 0, gz(y)); tilesM.setMatrixAt(k, M4); tilesM.setColorAt(k, C.set((x + y) % 2 ? 0x1a1640 : 0x141034));
        wallEdges[k].visible = false; if (F.wall[k]) { M4.makeTranslation(gx(x), 0.42, gz(y)); wallsM.setMatrixAt(n++, M4); wallEdges[k].position.set(gx(x), 0.42, gz(y)); wallEdges[k].visible = true; } }
      wallsM.count = n; wallsM.instanceMatrix.needsUpdate = true; tilesM.instanceMatrix.needsUpdate = true; tilesM.instanceColor.needsUpdate = true;
      for (const v of vents) scene.remove(v); vents.length = 0;
      for (const v of F.vents) { const g = add(new THREE.Group()); for (let i = -1; i <= 1; i++) { const b = add(new THREE.Mesh(ventGeo, ventMat), g); b.position.set(0, 0.06, i * 0.16); } g.position.set(gx(v.x), 0, gz(v.y)); vents.push(g); }
    }
    // stairs
    stairs.position.set(gx(F.ex), 0, gz(F.ey)); const pul = calm ? 1 : 0.75 + 0.25 * Math.sin(t * 4);
    for (const e of well) e.visible = F.open; wellGlow.visible = F.open; wellGlow.material.opacity = 0.7 * pul; seal.visible = !F.open; seal.rotation.z = calm ? 0 : t * 0.6; stairLight.intensity = F.open ? 3 * pul : 0.6; stairLight.color.set(F.open ? 0x6ee7ff : 0xffd23f);
    // items
    const live = new Set();
    for (const [k, it] of Object.entries(F.item)) { const key = k + it; live.add(key); let o = items.get(key);
      if (!o) { o = add(new THREE.Mesh(it === "shard" ? shardGeo : heartGeo, it === "shard" ? shardMat : heartMat)); items.set(key, o); }
      const x = +k % W, y = Math.floor(+k / W); o.position.set(gx(x), 0.3 + (calm ? 0 : Math.sin(t * 3 + +k) * 0.04), gz(y)); o.rotation.y = calm ? 0 : t * 1.5; }
    for (const [key, o] of items) if (!live.has(key)) { scene.remove(o); items.delete(key); }
    // red tiles
    const hm = new Map(); for (const m of F.mons) for (const [x, y] of ND.tiles(F, m)) { const k = ND.idx(x, y); hm.set(k, (hm.get(k) || 0) + MON[m.type].dmg); }
    let n = 0; const dp = calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 6);
    for (const e of dangerEdges) e.visible = false;
    for (const [k] of hm) { const x = k % W, y = Math.floor(k / W); M4.makeTranslation(gx(x), 0.07, gz(y)); dangerM.setMatrixAt(n, M4); dangerM.setColorAt(n, C.set(0xff4f6a).multiplyScalar(0.45 + 0.25 * dp)); n++; dangerEdges[k].position.set(gx(x), 0.075, gz(y)); dangerEdges[k].visible = true; }
    dangerM.count = n; dangerM.instanceMatrix.needsUpdate = true; if (dangerM.instanceColor) dangerM.instanceColor.needsUpdate = true;
    n = 0; for (const s of S.strikes) for (const [x, y] of s.tiles) { if (n >= 64) break; M4.makeTranslation(gx(x), 0.09, gz(y)); strikeM.setMatrixAt(n, M4); strikeM.setColorAt(n, C.set(s.col).multiplyScalar(s.life)); n++; }
    strikeM.count = n; strikeM.instanceMatrix.needsUpdate = true; if (strikeM.instanceColor) strikeM.instanceColor.needsUpdate = true;
    // monsters follow where the 2D layer is sliding them
    const alive = new Set();
    for (const m of F.mons) { const d = S.disp.get(m.id); if (!d) continue; alive.add(m.id); let o = mons.get(m.id); if (!o) { o = monMesh(m); mons.set(m.id, o); }
      const s = (0.4 + 0.6 * d.born) * (1 + d.hit * 0.2); o.g.position.set(gx(d.x), 0, gz(d.y)); o.body.scale.setScalar(s);
      o.body.rotation.y = calm ? 0 : t * (m.type === "mite" ? 1.6 : 0.6); if (!calm && m.type !== "brute") o.body.position.y = 0.32 + Math.sin(t * 2.4 + m.id) * 0.04;
      o.body.material.emissive.copy(glowC(MON[m.type].col, 0.7 + d.hit * 1.5)); o.ring.visible = m.id === F.key; o.ring.rotation.z = calm ? 0 : t * 1.2;
      // a monster about to strike leans toward it
      if (m.it && m.it.dir && (m.it.dir[0] || m.it.dir[1])) o.body.rotation.x = calm ? 0 : 0.1 * Math.sin(t * 8); }
    for (const [id, o] of mons) if (!alive.has(id)) { scene.remove(o.g); mons.delete(id); }
    // hero
    const h = S.hero, lx = h.lunge * h.lx * 0.3, ly = h.lunge * h.ly * 0.3; hero.position.set(gx(h.x + lx), 0, gz(h.y + ly));
    const inDanger = hm.has(ND.idx(F.hx, F.hy)); danger.visible = inDanger; danger.material.opacity = dp;
    if (!calm) core.position.y = 0.32 + Math.sin(t * 3) * 0.03;
    place(fitDist);
    post.grade.uniforms.tint.value.set(1, 1, 1); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  const api = { ok: true, render, project, pick, scene, camera };
  Object.defineProperty(api, "tileSize", { get() { const a = project(3, 4), b = project(4, 4); return Math.hypot(b[0] - a[0], b[1] - a[1]); } });
  return api;
}
