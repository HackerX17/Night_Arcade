// Blackout Grid in 3D: the board becomes a model district seen from above at a slight tilt. Each tile is a raised paving
// slab carrying cables that glow gold when current reaches them; the power plant and the buildings are Blender models
// whose windows light up as the power arrives, and a dark city around the board lights in step. Lighting is soft: ACES
// at 1.0 and gentle bloom, so a lit cable reads first and an unlit one still reads clearly. Taps are mapped back to tiles
// through a raycast (pick), so the tilted view plays exactly like the flat one.
// The game itself runs unchanged; this file only draws it.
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
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 300);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const POWER = [255, 214, 107], CYAN = [110, 231, 255], GOLD = [255, 210, 63], DARKW = [128, 120, 168];

  scene.background = lin([6, 4, 16], 1);
  scene.fog = new THREE.Fog(lin([18, 10, 36], 1), 18, 60);
  const hemi = add(new THREE.HemisphereLight(0x9aa0e0, 0x180820, 0.75));
  const key = add(new THREE.DirectionalLight(0xdfe4ff, 0.9)); key.position.set(-5, 12, 7);
  const rim = add(new THREE.DirectionalLight(0xff7ac8, 0.25)); rim.position.set(6, 4, -8);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.4 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- the ground and the city around the board ----------
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x07060e, roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.32;
  const winTex = (() => { let s = 11; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (R() < 0.45) { g.fillStyle = ["#ffd9a0", "#ffe6c0", "#fff1d0", "#ffc890"][Math.floor(R() * 4)]; g.globalAlpha = 0.4 + R() * 0.6; g.fillRect(x * 4 + 1, y * 4 + 1, 2, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const cityMat = new THREE.MeshStandardMaterial({ color: 0x0c0c16, roughness: 0.8, metalness: 0.25, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.05 });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cityList = [];
  { let s = 5; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 260; k++) { const a = R() * Math.PI * 2, r = 7.5 + R() * 22, w = 0.7 + R() * 1.6, h = 0.6 + R() * (r > 15 ? 5 : 2.4); cityList.push([Math.cos(a) * r, Math.sin(a) * r, w, h, R()]); } }
  const city = add(new THREE.InstancedMesh(boxGeo, cityMat, cityList.length));
  function placeCity(w, h) {   // keep the city clear of the board, whatever its size
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), col = new THREE.Color(); let n = 0;
    for (const [x, z, bw, bh, k] of cityList) { if (Math.abs(x) < w / 2 + 1.6 + bw / 2 && Math.abs(z) < h / 2 + 1.6 + bw / 2) continue;
      M.compose(V.set(x, bh / 2 - 0.32, z), Q.identity(), Sc.set(bw, bh, bw * (0.7 + k * 0.5))); city.setMatrixAt(n, M); city.setColorAt(n, col.setScalar(0.4 + k * 0.6)); n++; }
    city.count = n; city.instanceMatrix.needsUpdate = true; if (city.instanceColor) city.instanceColor.needsUpdate = true;
  }

  // ---------- the board ----------
  const boardG = add(new THREE.Group());
  const plinth = add(new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0x110c22, roughness: 0.6, metalness: 0.4 })), boardG);
  const edgeMat = new THREE.MeshBasicMaterial({ color: lin(POWER, 0.3) });
  const edge = add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), edgeMat), boardG);
  const slabGeo = new K.RoundedBoxGeometry(0.92, 0.12, 0.92, 2, 0.05);
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x1b1440, roughness: 0.55, metalness: 0.2 });
  const lockMat = new THREE.MeshStandardMaterial({ color: 0x0d0a1e, roughness: 0.7, metalness: 0.3 });
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x8a84a8, roughness: 0.35, metalness: 0.9 });
  const armGeo = new THREE.BoxGeometry(0.5, 0.07, 0.13); armGeo.translate(0.25, 0, 0);
  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16);
  const boltGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8);
  const pillarGeo = new THREE.BoxGeometry(0.08, 0.16, 0.08);
  const badgeGeos = [new THREE.SphereGeometry(0.08, 14, 10), new THREE.TetrahedronGeometry(0.1), new THREE.BoxGeometry(0.13, 0.13, 0.13)];
  const LINK = S.LINKC || [[69, 224, 200], [255, 111, 181], [255, 179, 71]];
  const cursor = add(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: lin(CYAN, 1.6), transparent: true, depthWrite: false })));
  cursor.rotation.x = -Math.PI / 2; cursor.scale.set(1, 1, 1);
  const hintRing = add(new THREE.Mesh(new THREE.RingGeometry(0.6, 0.7, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: lin(GOLD, 1.8), transparent: true, depthWrite: false })));
  hintRing.rotation.x = -Math.PI / 2;
  const waveRing = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: lin(POWER, 1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  waveRing.rotation.x = -Math.PI / 2;

  // models, loaded once and cloned per tile; until they arrive, simple boxes stand in
  let plantProto = null, houseProto = null, flatsProto = null;
  K.model("models/plant.glb").then((m) => { plantProto = m; built = null; }).catch(() => { });
  K.model("models/house.glb").then((m) => { houseProto = m; built = null; }).catch(() => { });
  K.model("models/flats.glb").then((m) => { flatsProto = m; built = null; }).catch(() => { });

  let built = null, tiles = [];
  const plantGlow = K.glowSprite(0xffd66b, 1.6, 0.9); add(plantGlow);
  function clearBoard() { for (const t of tiles) { boardG.remove(t.g); t.g.traverse((m) => { if (m.userData.own) m.material.dispose(); }); } tiles = []; }
  // one material per tile for its cables and one per building for its windows, so each can glow on its own
  function build(L) {
    clearBoard(); built = L;
    const w = L.w, h = L.h, x0 = -(w - 1) / 2, z0 = -(h - 1) / 2;
    plinth.scale.set(w + 0.5, 0.3, h + 0.5); plinth.position.set(0, -0.17, 0); edge.scale.set(w + 0.56, 1, h + 0.56); edge.position.set(0, -0.035, 0);
    placeCity(w, h);
    L.cells.forEach((c, i) => {
      const g = new THREE.Group(), x = x0 + (i % w), z = z0 + ((i / w) | 0); g.position.set(x, 0, z); boardG.add(g);
      const t = { g, c, cable: null, wins: [], spin: null, lanes: null };
      tiles.push(t);
      if (c.k === "hole") { const lot = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshStandardMaterial({ color: 0x0a1a12, roughness: 1 })); lot.userData.own = true; lot.rotation.x = -Math.PI / 2; lot.position.y = -0.015; g.add(lot); return; }
      const slab = new THREE.Mesh(slabGeo, c.lock ? lockMat : slabMat); slab.position.y = 0.06; g.add(slab);
      if (c.lock && c.k !== "bridge") for (const [u, v] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) { const b = new THREE.Mesh(boltGeo, boltMat); b.position.set(u, 0.135, v); g.add(b); }
      const cable = new THREE.MeshStandardMaterial({ color: lin(DARKW, 0.75), roughness: 0.4, metalness: 0.3, emissive: lin(POWER, 1), emissiveIntensity: 0 }); cable.userData.own = true; t.cable = cable;
      if (c.k === "bridge") {
        const cable2 = cable.clone(); cable2.userData.own = true; t.lanes = [cable, cable2];
        for (const s of [-1, 1]) { const a = new THREE.Mesh(armGeo, cable); a.position.y = 0.16; a.rotation.y = s > 0 ? 0 : Math.PI; g.add(a); }
        for (const s of [-1, 1]) { const a = new THREE.Mesh(armGeo, cable2); a.position.y = 0.32; a.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(a); }
        for (const [u, v] of [[0, -0.3], [0, 0.3]]) { const p = new THREE.Mesh(pillarGeo, boltMat); p.position.set(u + 0.12, 0.2, v); g.add(p); const p2 = p.clone(); p2.position.x = -0.12; g.add(p2); }
        return;
      }
      // the cables turn on a spinner; the building on top stays put
      const spin = new THREE.Group(); spin.position.y = 0.16; g.add(spin); t.spin = spin;
      for (const [dx, dy, side] of S.BG.DIRS) if (c.m & side) { const a = new THREE.Mesh(armGeo, cable); a.rotation.y = -Math.atan2(dy, dx); spin.add(a); }
      if (c.k === "wire") { const hub = new THREE.Mesh(hubGeo, cable); spin.add(hub); }
      if (c.link >= 0) { const bm = new THREE.MeshStandardMaterial({ color: lin(LINK[c.link % 3], 0.6), emissive: lin(LINK[c.link % 3], 1), emissiveIntensity: 0.9, roughness: 0.3 }); bm.userData.own = true; const b = new THREE.Mesh(badgeGeos[c.link % 3], bm); b.position.set(0.34, 0.24, -0.34); g.add(b); t.badge = b; }
      const proto = c.k === "plant" ? plantProto : c.k === "house" ? ((i * 7 + L.seed) % 3 === 0 ? flatsProto : houseProto) : null;
      if (c.k === "plant" || c.k === "house") {
        let m;
        if (proto) { m = proto.clone(true); m.traverse((o) => { if (o.isMesh && o.material && o.material.name === "windows") { o.material = o.material.clone(); o.material.userData.own = true; o.userData.own = true; t.wins.push(o.material); } }); }
        else { m = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0x2a2040, emissive: lin([255, 200, 120], 1), emissiveIntensity: 0 })); m.material.userData.own = true; m.scale.set(0.34, 0.4, 0.34); m.position.y = 0.2; t.wins.push(m.material); }
        const k = c.k === "plant" ? 1.05 : 1.15; if (proto) m.scale.setScalar(k);
        m.position.y = 0.13; g.add(m);
      }
    });
  }

  // ---------- post: soft bloom, a light vignette ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.42, 0.4, 0.88], vignette: 0.65, grain: 0.018 });
  let w = 0, h = 0;
  function size() { const W = innerWidth, H = innerHeight; if (W === w && H === h) return; w = W; h = H;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  // the camera frames the same rectangle the flat board uses, tilted back 24 degrees
  const TILT = 24 * Math.PI / 180, tgt = new THREE.Vector3(), camPos = new THREE.Vector3();
  function frameBoard(L, snap, dt = 1 / 60) {
    const G = S.geom(), bw = G.cs * L.w, bh = G.cs * L.h, cy = G.by + bh / 2;
    const fv = camera.fov * Math.PI / 180, tanV = Math.tan(fv / 2);
    // fit: board width over its share of the screen width, its depth (foreshortened) over its share of the height
    const wantW = (L.w + 0.3) / (bw / w), wantH = (L.h + 0.3) * Math.cos(TILT) / (bh / h);
    const dist = Math.max(wantW / (2 * tanV * camera.aspect), wantH / (2 * tanV)) + 0.2;
    tgt.set(0, 0.1, 0); camPos.set(0, Math.cos(TILT) * dist, Math.sin(TILT) * dist);
    camera.position.lerp(camPos, snap ? 1 : 1 - Math.exp(-dt * 7.5));   // the same glide at 30, 60 or 144 fps camera.lookAt(tgt);
    camera.setViewOffset(w, h, 0, -Math.round(cy - h / 2), w, h);   // slide the picture so the board sits where the flat one does
  }

  // ---------- tap mapping: a ray from the camera to the board's top ----------
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.16), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  function pick(px, py) {
    const L = S.L; if (!L) return -1;
    ndc.set(px / w * 2 - 1, -(py / h) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return -1;
    const x = Math.floor(hit.x + L.w / 2), z = Math.floor(hit.z + L.h / 2);
    return x >= 0 && z >= 0 && x < L.w && z < L.h ? z * L.w + x : -1;
  }

  function render(dt) {
    size(); const L = S.L; if (!L) return;
    if (built !== L) build(L);
    frameBoard(L, false, dt);
    const t = S.t, cl = S.cityLight;
    cityMat.emissiveIntensity = 0.05 + cl * 0.75; edgeMat.color.copy(lin(POWER, 0.25 + cl * 0.9));
    hemi.intensity = 0.65 + cl * 0.25;
    const lit = S.lit, glow = S.glow, anim = S.anim;
    tiles.forEach((tl, i) => {
      const gl = glow[i] || 0, c = tl.c;
      if (tl.lanes) { const bl = lit && lit.bl; tl.lanes.forEach((m, k) => { const on = bl && bl[i * 2 + k] ? gl : 0; m.emissiveIntensity = on * 1.6; m.color.copy(lin(DARKW, 0.75)).lerp(lin(POWER, 0.8), on); }); return; }
      if (tl.cable) { tl.cable.emissiveIntensity = gl * 1.6; tl.cable.color.copy(lin(DARKW, 0.75)).lerp(lin(POWER, 0.8), gl); }
      if (tl.spin) {
        // the mask may have changed since the cables were built: rebuild this tile's arms when it does
        if (tl.mask !== c.m) { tl.mask = c.m; for (const a of [...tl.spin.children]) tl.spin.remove(a);
          for (const [dx, dy, side] of S.BG.DIRS) if (c.m & side) { const a = new THREE.Mesh(armGeo, tl.cable); a.rotation.y = -Math.atan2(dy, dx); tl.spin.add(a); }
          if (c.k === "wire") tl.spin.add(new THREE.Mesh(hubGeo, tl.cable)); }
        tl.spin.rotation.y = -(anim[i] || 0) * Math.PI / 2;
      }
      for (const m of tl.wins) m.emissiveIntensity = c.k === "plant" ? 2.2 : 0.05 + gl * 2.4;
      if (tl.badge) tl.badge.rotation.y = t * 1.5;
    });
    const pi = L.plant, px = -(L.w - 1) / 2 + (pi % L.w), pz = -(L.h - 1) / 2 + ((pi / L.w) | 0);
    plantGlow.position.set(px, 0.6, pz); plantGlow.scale.setScalar(1.4 + 0.1 * Math.sin(t * 4));
    const cur = S.cur; cursor.visible = S.mode === "run" && S.kb && S.state === "run";
    if (cursor.visible) cursor.position.set(-(L.w - 1) / 2 + cur.x, 0.14, -(L.h - 1) / 2 + cur.y);
    const hc = S.hintCell; hintRing.visible = hc >= 0; if (hc >= 0) { hintRing.position.set(-(L.w - 1) / 2 + (hc % L.w), 0.15, -(L.h - 1) / 2 + ((hc / L.w) | 0)); hintRing.scale.setScalar(1 + 0.06 * Math.sin(t * 14)); }
    const wv = S.wave, wk = t - wv; waveRing.visible = wv > 0 && wk < 1.4 && S.result && S.result.ok && !CALM();
    if (waveRing.visible) { waveRing.position.set(px, 0.2, pz); waveRing.scale.setScalar(0.3 + wk * 9); waveRing.material.opacity = Math.max(0, 0.7 - wk * 0.5); }
    const fl = CALM() ? S.flash * 0.3 : S.flash;
    post.grade.uniforms.tint.value.set(1 + fl * 0.12, 1 + fl * 0.1, 1 + fl * 0.05); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene, pick, camera };
}
