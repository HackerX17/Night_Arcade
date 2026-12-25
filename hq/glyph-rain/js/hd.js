// Glyph Rain in 3D: the letter tiles are Blender glass slabs on a glowing rim, standing in front of a rainy city at night.
// The camera is set so the board plane matches the page exactly (one unit is one screen pixel), so the tiles sit where
// your finger or mouse expects them. New tiles fall in from the sky and settle; the tiles you trace lift toward you and
// light up; gold tiles glow amber; columns near the top pulse red. Lighting stays gentle (ACES 1.0, soft bloom) so the
// letters stay easy to read. The game itself runs unchanged; the 2D layer still draws the traced line and effects.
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
  const FOV = 30, camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const add = (o, p = scene) => { p.add(o); return o; };
  const GR = S.GR, CYAN = [110, 231, 255], GOLD = [255, 210, 63], RED = [255, 90, 130], MINT = [141, 255, 194], WHITE = [235, 250, 255];

  scene.background = lin([5, 4, 14]);
  add(new THREE.HemisphereLight(0x9aa6ff, 0x140a1c, 0.7));
  const key = add(new THREE.DirectionalLight(0xdff4ff, 0.9)); key.position.set(-300, 500, 900);
  try { scene.environment = K.cityEnv(renderer, { intensity: 0.35 }); } catch (e) { /* no reflections: still fine */ }

  // ---------- the city behind the board ----------
  const winTex = (() => { let s = 17; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (R() < 0.5) { g.fillStyle = R() < 0.7 ? "#a8e8ff" : "#ffd9a0"; g.globalAlpha = 0.35 + R() * 0.6; g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 4); return t; })();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const city = add(new THREE.Group());
  const farMat = new THREE.MeshStandardMaterial({ color: 0x0b0918, roughness: 0.8, metalness: 0.2, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.12 });
  const towers = add(new THREE.InstancedMesh(box, farMat, 40), city);
  const sign = add(K.glowSprite(lin([201, 155, 255]).getHex(), 1, 0.5), city);
  // rain in the space between the city and the board
  const rain = add(K.rain(q === "low" ? 900 : 2200, { area: [2600, 1800, 1400], color: 0x9fd8ff, opacity: CALM() ? 0.12 : 0.24, speed: CALM() ? 260 : 900, len: 40, wind: [60, 0] }));
  const rainEye = { position: new THREE.Vector3() };
  // a dark wet backing behind the tiles
  const backMat = new THREE.MeshStandardMaterial({ color: 0x06050f, roughness: 0.3, metalness: 0.5, transparent: true, opacity: 0.85 });
  const back = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backMat));
  const edgeMat = new THREE.MeshBasicMaterial({ color: lin(CYAN, 0.5) });
  const edges = [0, 1, 2, 3].map(() => add(new THREE.Mesh(box, edgeMat)));

  // ---------- letters: one canvas texture per letter, drawn once ----------
  const letterTex = new Map();
  function texFor(ch) {
    if (letterTex.has(ch)) return letterTex.get(ch);
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
    g.font = `400 ${ch === "qu" ? 50 : 66}px Audiowide, system-ui, sans-serif`; g.fillText(ch === "qu" ? "Qu" : ch.toUpperCase(), 64, 66);
    g.font = "800 22px Jost, system-ui, sans-serif"; g.textAlign = "right"; g.globalAlpha = 0.8; g.fillText(String(GR.VAL[ch === "qu" ? "q" : ch]), 112, 110);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; letterTex.set(ch, t); return t;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const [ch, t] of letterTex) { letterTex.delete(ch); t.dispose(); } for (const m of pool) m.ch = null; });

  // ---------- tiles: a pool of slabs, matched to the game's tiles by id ----------
  let proto = null; const pool = [], byId = new Map(), planeG = new THREE.PlaneGeometry(1, 1);
  K.model("models/tile.glb").then((p) => { proto = p; }).catch(() => { proto = new THREE.Mesh(new K.RoundedBoxGeometry(0.94, 0.94, 0.26, 3, 0.1), new THREE.MeshStandardMaterial({ name: "body", color: 0x0d0a1c })); });
  function makeTile() {
    const g = add(new THREE.Group()); const m = proto.clone(true); g.add(m); const u = { g, body: null, rim: null, letter: null, ch: null, z: 0 };
    m.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); if (o.material.name === "rim") u.rim = o.material; else u.body = o.material; });
    if (!u.rim) { u.rim = new THREE.MeshBasicMaterial({ color: lin(CYAN) }); const r = add(new THREE.Mesh(box, u.rim), g); r.scale.set(0.98, 0.98, 0.1); r.position.z = -0.12; }
    u.body.envMapIntensity = 0.6;
    u.letter = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: true });
    const lp = add(new THREE.Mesh(planeG, u.letter), g); lp.scale.setScalar(0.84); lp.position.z = 0.135;
    pool.push(u); return u;
  }

  const post = K.post(renderer, scene, camera, { bloom: [0.4, 0.42, 0.86], vignette: 0.5, grain: 0.012 });
  let VWp = 0, VHp = 0, D = 1;
  function size() { const w = innerWidth, h = innerHeight; if (w !== VWp || h !== VHp) { VWp = w; VHp = h; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5)); renderer.setSize(w, h, false); post.setSize(w, h);
    D = (h / 2) / Math.tan(FOV * Math.PI / 360); camera.aspect = w / h; camera.position.set(0, 0, D); camera.lookAt(0, 0, 0); camera.near = D * 0.05; camera.far = D * 8; camera.updateProjectionMatrix();
    // the city: towers far behind the board, spread to fill the view
    let s = 9; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), z = -D * 2.2, sc = (D - z) / D;
    for (let k = 0; k < 40; k++) { const tw = (0.05 + R() * 0.09) * w * sc, th = (0.2 + R() * 0.45) * h * sc, x = (R() - 0.5) * w * sc * 1.1, y = -h * sc * 0.5 + th / 2 + h * sc * 0.1; M.compose(P.set(x, y, z - R() * D * 0.4), Q, Sc.set(tw, th, tw)); towers.setMatrixAt(k, M); }
    towers.instanceMatrix.needsUpdate = true; sign.position.set(w * sc * 0.25, h * sc * 0.15, z + 10); sign.scale.setScalar(w * sc * 0.3);
  } }
  addEventListener("resize", size);
  const W = (px, py) => [px - VWp / 2, VHp / 2 - py];

  let t = 0;
  function render(dt) {
    size(); t += dt; const L = S.L, G = S.G, calm = CALM();
    // the board backing and its edge (red as the street fills)
    const [bx, by] = W(L.x + L.w / 2, L.y + L.h / 2); back.position.set(bx, by, -L.s * 0.35); back.scale.set(L.w + 12, L.h + 12, 1);
    const dg = S.danger || 0; edgeMat.color.copy(lin(CYAN, 0.5)).lerp(lin(RED, 0.9 + (calm ? 0 : 0.3 * Math.sin(t * 6))), dg);
    const e = 3, hw = L.w / 2 + 6, hh = L.h / 2 + 6; edges[0].position.set(bx, by + hh, -L.s * 0.3); edges[0].scale.set(hw * 2, e, e); edges[1].position.set(bx, by - hh, -L.s * 0.3); edges[1].scale.set(hw * 2, e, e);
    edges[2].position.set(bx - hw, by, -L.s * 0.3); edges[2].scale.set(e, hh * 2, e); edges[3].position.set(bx + hw, by, -L.s * 0.3); edges[3].scale.set(e, hh * 2, e);
    farMat.emissiveIntensity = 0.1 + (S.storm || 0) * (calm ? 0.05 : 0.3);
    // the rain box sits between the board and the lens, not around the lens: streaks right in front of the camera swept
    // across the letters as long bright lines
    rainEye.position.copy(camera.position); rainEye.position.z *= 0.35; rain.userData.update(rainEye, calm ? t * 0.3 : t);
    // tiles
    for (const u of pool) u.used = false;
    if (G && proto) {
      const sel = new Set(S.path.map(([c, r]) => c * 99 + r)), hint = new Set((S.hintPath || []).map(([c, r]) => c * 99 + r));
      for (let c = 0; c < GR.COLS; c++) { const col = G.cols[c], warn = col.length >= GR.ROWS - 1 && S.state === "run";
        col.forEach((tl, r) => {
          let u = byId.get(tl.id); if (!u || u.used) { u = pool.find((p) => !p.used && !byId.has(p.id)) || makeTile(); byId.set(tl.id, u); u.id = tl.id; u.z = 0; }
          u.used = true; u.g.visible = true;
          if (u.ch !== tl.ch) { u.ch = tl.ch; u.letter.map = texFor(tl.ch); u.letter.needsUpdate = true; }
          const v = S.vis.has(tl.id) ? S.vis.get(tl.id) : r, fall = Math.max(0, v - r), on = sel.has(c * 99 + r), hi = hint.has(c * 99 + r);
          const [x, y] = W(S.cx(c), L.y + (GR.ROWS - 1 - v) * L.s + L.s / 2);
          u.z += ((on ? L.s * 0.28 : 0) - u.z) * Math.min(1, dt * 14);
          u.g.position.set(x, y, u.z - Math.min(1, fall / 3) * L.s * 1.5); u.g.scale.setScalar(L.s * 0.92);
          u.g.rotation.set(calm ? 0 : Math.min(0.5, fall * 0.08), 0, calm ? 0 : Math.sin(tl.id * 1.7) * Math.min(0.3, fall * 0.05));
          const rimC = on ? WHITE : hi ? MINT : tl.gold ? GOLD : warn ? RED : CYAN, rk = on ? 2.4 : hi ? 1.8 + (calm ? 0 : 0.5 * Math.sin(t * 5)) : warn ? 1.2 + (calm ? 0 : 0.6 * Math.sin(t * 8)) : tl.gold ? 1.5 : 0.9;
          if (u.rim.emissive) { u.rim.emissive.copy(lin(rimC)); u.rim.emissiveIntensity = rk; u.rim.color.copy(lin(rimC, 0.4)); } else u.rim.color.copy(lin(rimC, rk));
          u.body.color.copy(on ? lin([160, 220, 255], 0.9) : tl.gold ? lin([60, 44, 10]) : lin([14, 11, 30])); if (u.body.emissive) { u.body.emissive.copy(on ? lin([90, 200, 255]) : lin([0, 0, 0])); u.body.emissiveIntensity = on ? 0.5 : 0; }
          u.letter.color.copy(on ? lin([8, 6, 20]) : tl.gold ? lin(GOLD, 1.4) : lin(WHITE, 1.25)); u.letter.blending = on ? THREE.NormalBlending : THREE.NormalBlending;
        }); }
    }
    for (const u of pool) if (!u.used) { u.g.visible = false; if (byId.get(u.id) === u) byId.delete(u.id); }
    const fl = (calm ? 0.3 : 1) * (S.flash + (S.storm || 0) * 0.5);
    post.grade.uniforms.tint.value.set(1 + fl * 0.08, 1 + fl * 0.1, 1 + fl * 0.14); post.grade.uniforms.flash.value = 0; post.grade.uniforms.speed.value = 0;
    post.render(dt);
  }
  // where a tile lands on screen, for the headless check
  const proj = new THREE.Vector3();
  function screenOf(id) { const u = byId.get(id); if (!u) return null; u.g.updateMatrixWorld(); proj.setFromMatrixPosition(u.g.matrixWorld).project(camera); return [(proj.x + 1) / 2 * VWp, (1 - proj.y) / 2 * VHp]; }
  size();
  return { ok: true, render, scene, camera, screenOf, get ready() { return !!proto; } };
}
