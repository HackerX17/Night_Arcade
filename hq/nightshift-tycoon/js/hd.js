// Nightshift Tycoon in 3D: the street seen from across the road. Each venue is a tower with a Blender shopfront at its
// foot (awning and neon edges tinted in the venue's colour), a neon name sign and windows that light up as it levels.
// Locked venues stand dark with a TO LET sign. Behind them the far city lights up as the street earns more. Money rises
// off the roofs as gold sparks. Lighting stays gentle (ACES 1.0, soft bloom) so the signs read and nothing washes out.
// The game itself runs unchanged; the venue cards sit over the lower part of the screen, so the street is framed above.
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
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 300);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const NT = S.NT, V = NT.V, N = V.length, GAP = 3.1, X = (i) => (i - (N - 1) / 2) * GAP;

  scene.background = lin([6, 4, 15]);
  scene.fog = new THREE.Fog(lin([20, 10, 40]), 26, 80);
  add(new THREE.HemisphereLight(0x8c90d8, 0x1a0c18, 0.55));
  const key = add(new THREE.DirectionalLight(0xffe0c0, 0.5)); key.position.set(6, 10, 12);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.3 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- window texture ----------
  const winTex = (() => { let s = 11; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (R() < 0.62) { g.fillStyle = R() < 0.75 ? "#ffd9a0" : "#ffffff"; g.globalAlpha = 0.45 + R() * 0.55; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const box = new THREE.BoxGeometry(1, 1, 1);

  // ---------- the far city ----------
  const farMat = new THREE.MeshStandardMaterial({ color: 0x0a0914, roughness: 0.85, metalness: 0.2, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.1 });
  { let s = 5; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    const far = add(new THREE.InstancedMesh(box, farMat, 90));
    for (let k = 0; k < 90; k++) { const z = -9 - R() * 26, w = 2 + R() * 3.5, h = 6 + R() * (z < -20 ? 22 : 12), x = (R() - 0.5) * 90; M.compose(P.set(x, h / 2, z), Q, Sc.set(w, h, w)); far.setMatrixAt(k, M); } }
  const moon = K.glowSprite(0xfff0dc, 6, 0.75); moon.position.set(22, 19, -40); add(moon);
  const moonDisc = add(new THREE.Mesh(new THREE.CircleGeometry(1.3, 32), new THREE.MeshBasicMaterial({ color: lin([255, 240, 220], 0.9), fog: false }))); moonDisc.position.set(22, 19, -40.1);

  // ---------- the street ----------
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(200, 120), new THREE.MeshStandardMaterial({ color: 0x0a0812, roughness: 0.42, metalness: 0.35 }))); ground.rotation.x = -Math.PI / 2;
  const curb = add(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0x15111f, roughness: 0.8 }))); curb.scale.set(N * GAP + 8, 0.12, 2.2); curb.position.set(0, 0.06, 1.0);
  const dashMat = new THREE.MeshBasicMaterial({ color: lin([255, 180, 90], 0.35) });
  for (let k = -10; k <= 10; k++) { const d = add(new THREE.Mesh(box, dashMat)); d.scale.set(1.2, 0.01, 0.08); d.position.set(k * 2.6, 0.01, 4.2); }

  // ---------- the venues ----------
  const signTex = (txt, col, lit) => { const c = document.createElement("canvas"); c.width = 512; c.height = 128; const g = c.getContext("2d");
    g.clearRect(0, 0, 512, 128); g.font = `400 ${txt.length > 11 ? 56 : 66}px Audiowide, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    if (lit) { g.shadowColor = col; g.shadowBlur = 18; } g.fillStyle = lit ? "#ffffff" : "rgba(255,255,255,.5)"; g.fillText(txt, 256, 66, 490);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const venues = V.map((v, i) => {
    const g = add(new THREE.Group()); g.position.x = X(i);
    const H = 4.4 + (i % 3) * 1.5 + i * 0.6;
    const tex = winTex.clone(); tex.needsUpdate = true; tex.repeat.set(1, Math.max(1, Math.round(H / 2.2)));
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x120d22, roughness: 0.7, metalness: 0.25, emissive: lin(v.col, 0.25).lerp(new THREE.Color(1, 0.8, 0.55), 0.6), emissiveMap: tex, emissiveIntensity: 0 });
    const tower = add(new THREE.Mesh(box, towerMat), g); tower.scale.set(2.6, H, 2.2); tower.position.set(0, H / 2, -1.3);
    const cap = add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: lin(v.col, 0.6) })), g); cap.scale.set(2.64, 0.06, 2.24); cap.position.set(0, H + 0.03, -1.3);
    const lit = new THREE.MeshBasicMaterial({ map: signTex(v.name.toUpperCase(), `rgb(${v.col})`, true), color: lin(v.col, 1.6), transparent: true, depthWrite: false });
    const dark = new THREE.MeshBasicMaterial({ map: signTex("TO LET", "#fff", false), color: lin([200, 200, 220], 0.35), transparent: true, depthWrite: false });
    const sign = add(new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.62), dark), g); sign.position.set(0, 2.25, -0.15);
    const halo = K.glowSprite(lin(v.col).getHex(), 3.2, 1.3); halo.position.set(0, 2.25, 0); g.add(halo);
    const bar = add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: lin(v.col, 1.2) })), g); bar.scale.set(2.3, 0.05, 0.05); bar.position.set(0, 0.15, 0.7);   // above the curb top (0.12): inside it, it never showed
    const star = K.glowSprite(0xffd23f, 0.9, 1.6); star.position.set(0, H + 0.7, -1.3); g.add(star);
    return { g, H, towerMat, tower, cap, sign, lit, dark, halo, bar, star, front: null, mats: [] };
  });
  K.model("models/shopfront.glb").then((proto) => {
    venues.forEach((u, i) => { const m = proto.clone(true); m.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); const nm = o.material.name;
      if (nm === "sign" || nm === "awning") { o.material.color = lin(V[i].col, nm === "sign" ? 1 : 0.5); o.material.emissive = lin(V[i].col); u.mats.push(o.material); o.material.userData.base = nm === "sign" ? 1.6 : 0.25; }
      if (nm === "windows") { u.mats.push(o.material); o.material.userData.base = 0.9; } });
      m.position.set(0, 0, 0.1); u.g.add(m); u.front = m; });
  }).catch(() => { venues.forEach((u, i) => { const f = add(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0x0e0a18, emissive: lin(V[i].col), emissiveIntensity: 0 })), u.g); f.scale.set(2.4, 1.7, 0.5); f.position.set(0, 0.85, 0.1); f.material.userData.base = 0.4; u.mats.push(f.material); u.front = f; }); });

  // ---------- money rising off the roofs ----------
  const sparks = Array.from({ length: 24 }, () => { const s = K.glowSprite(0xffd36e, 0.55, 1.5); add(s); return s; });

  const post = K.post(renderer, scene, camera, { bloom: [0.42, 0.45, 0.86], vignette: 0.55, grain: 0.014 });
  let VWp = 0, VHp = 0, top = 0, fullH = 1;
  function size() { const w = innerWidth, h = innerHeight; if (w !== VWp || h !== VHp) { VWp = w; VHp = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h); } }
  addEventListener("resize", size);

  // frame the street in the band above the venue cards: the camera axis sits at the middle of that band
  const look = new THREE.Vector3();
  function frame(t) {
    top = Math.max(120, S.skyBase()); const c = top * 0.5; fullH = 2 * Math.max(c, VHp - c);
    camera.aspect = VWp / fullH; camera.setViewOffset(VWp, fullH, 0, fullH / 2 - c, VWp, VHp);
    const tan = Math.tan(camera.fov * Math.PI / 360), wide = (N * GAP + 1.5) / 2, tall = 14.2 / 2;
    const d = Math.max(wide * fullH / (VWp * tan), tall * fullH / (top * 0.94 * tan), 18);
    const drift = CALM() ? 0 : Math.sin(t * 0.06) * 1.2;
    look.set(drift * 0.4, 6.6, -1.2); camera.position.set(drift, 6.6 + d * 0.08, -1.2 + d); camera.lookAt(look); camera.updateProjectionMatrix();
  }
  const proj = new THREE.Vector3();
  // where a venue's roof and foot land on screen, for the headless check
  function screenOf(i) { const u = venues[i], out = []; for (const y of [u.H, 0]) { proj.set(X(i), y, -0.2).project(camera); out.push([(proj.x + 1) / 2 * VWp, (1 - proj.y) / 2 * VHp]); } return out; }

  let t = 0;
  function render(dt) {
    size(); t += dt; const G = S.G, day = S.DAY(), calm = CALM();
    const perSec = NT.perSec(G, day), litCity = Math.min(1, Math.max(0.08, Math.log10(perSec + 1) / 9));
    farMat.emissiveIntensity = 0.06 + litCity * 0.3;
    venues.forEach((u, i) => {
      const open = G.lv[i] > 0, gl = S.glow[i], rush = G.rush.i === i && (G.rush.t > 0 || G.rush.on > 0);
      const pulse = rush && !calm ? 0.75 + 0.25 * Math.sin(t * 10) : 1;
      if (u.sign.material !== (open ? u.lit : u.dark)) u.sign.material = open ? u.lit : u.dark;
      u.lit.opacity = 0.55 + 0.45 * gl * pulse;
      u.halo.material.opacity = open ? (0.12 + 0.2 * gl) * pulse * (rush ? 1.6 : 1) : 0;
      u.towerMat.emissiveIntensity = open ? 0.08 + gl * 0.55 : 0.02;
      u.cap.visible = open;
      for (const m of u.mats) m.emissiveIntensity = open ? m.userData.base * (0.35 + 0.65 * gl) * pulse : (m.name === "windows" ? 0.05 : 0);
      const run = open && G.run[i] ? Math.min(1, G.prog[i]) : 0; u.bar.visible = run > 0.001; u.bar.scale.x = Math.max(0.001, 2.3 * run); u.bar.position.x = -1.15 + 1.15 * run;
      u.star.material.opacity = day && day.i === i ? 0.5 + (calm ? 0 : 0.2 * Math.sin(t * 2)) : 0;
    });
    // gold sparks for each pay-out still rising
    const ps = S.pays; for (let k = 0; k < sparks.length; k++) { const s = sparks[k], p = ps[ps.length - 1 - k];
      if (!p) { s.material.opacity = 0; continue; } const u = venues[p.i]; s.position.set(X(p.i) + ((k * 37) % 7 - 3) * 0.12, u.H + 0.4 + (1 - p.life) * 2.2, -1.1); s.material.opacity = p.life * 0.85; }
    frame(t);
    const fl = calm ? S.flash * 0.3 : S.flash;
    post.grade.uniforms.tint.value.set(1 + fl * 0.12, 1 + fl * 0.1, 1 + fl * 0.06); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  size();
  return { ok: true, render, scene, camera, screenOf, get top() { return top; } };
}
