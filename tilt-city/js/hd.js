// Tilt City in 3D: the Original's table built for real. The playfield is the Original's floor under a gloss coat, so
// the neon above it shines in it; walls of smoked glass with neon tubes along their tops; pop bumpers with lit bodies,
// chrome kicker rings and candy caps; slingshots; glossy white flippers with neon rubbers; drop targets; the plunger on
// its spring; two highway ramps of smoked glass on chrome posts, with traffic; the lamps as lit inserts; a chrome ball.
// The soft shadows of what stands on the table and the neon's light on the floor are painted into the playfield.
// The camera looks almost straight down on an upright phone, so the table fills the screen as in the Original, and from
// lower down, like a player at the flippers, on a wide screen.
import * as THREE from "three";
import * as K from "../../shared/na3d/kit.js";
import { ShaderPass } from "../../shared/na3d/addons/postprocessing/ShaderPass.js";
import { mergeGeometries } from "../../shared/na3d/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "../../shared/na3d/addons/geometries/RoundedBoxGeometry.js";

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const TAU = Math.PI * 2, OFF = 20000;
const SHX = 0.2, SHY = -0.42;   // where shadows fall: table units across and up the table for each unit of height (the light is above you, a little to the left)
const CY = [0, 229, 255], ORG = [255, 138, 26], RED = [255, 77, 109], MINT = [61, 255, 176], GOLD = [255, 210, 63], SLG = [255, 110, 70];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const hot = (c, k) => c.map((v) => v + (255 - v) * k);
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function attach(S) {
  const q = K.tier();
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  document.getElementById("c").parentNode.insertBefore(cv, document.getElementById("c"));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.environment = K.cityEnv(renderer, { intensity: 0.9 });   // what the chrome, the caps and the ball reflect
  const camera = new THREE.PerspectiveCamera(20, 1, 10, 20000);
  const { TW, BR } = S;
  const lin = (c, k = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k);
  const nk = (c) => { const l = lin(c); return 1 / Math.max(0.2, 0.2126 * l.r + 0.7152 * l.g + 0.0722 * l.b); };   // what brings a colour to the same brightness as white
  const neonC = (c, k = 1) => lin(c, Math.min(3.4, nk(c) * k));
  const X = (x) => x - TW / 2, Z = (y) => y - 565;   // table units: x across, the table's y runs toward you (+z), height is y
  const V3 = (x, y, h = 0) => new THREE.Vector3(X(x), h, Z(y));
  const add = (o, to = scene) => { to.add(o); return o; };
  const mesh = (g, m) => new THREE.Mesh(g, m);
  const flat = add(new THREE.Group());   // what lies on the floor or only glows (lamps, light pools, shadows, sparks): kept out of the floor's reflection
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const canvasTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const softMat = (c, op = 1) => new THREE.MeshBasicMaterial({ map: K.softTexture(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowMat = (c, op = 1) => new THREE.SpriteMaterial({ map: K.softTexture(), color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pool = (c, size, x, y, op) => { const m = add(mesh(poolGeo, softMat(c, op)), flat); m.scale.set(size, 1, size); m.position.copy(V3(x, y, 0.4)); return m; };

  // ---------- materials and light ----------
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e8ff, metalness: 1, roughness: 0.16, envMapIntensity: 1.25 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffcf6a, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x0d0626, metalness: 0.25, roughness: 0.3, envMapIntensity: 0.25 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xf0eeff, roughness: 0.5, emissive: 0x50507a, emissiveIntensity: 0.5 });
  add(new THREE.HemisphereLight(0xb4a4ff, 0x140828, 0.4));
  const key = add(new THREE.DirectionalLight(0xfff2ff, 0.95)); key.position.set(-200, 1000, 450);   // from your side, so its glare goes up the table, not into your eyes
  const fillL = add(new THREE.DirectionalLight(0x86d8ff, 0.45)); fillL.position.set(320, 420, 900);
  const flashL = add(new THREE.PointLight(0xff8cf0, 0, 1400, 0)); flashL.position.set(0, 260, Z(500));

  // ---------- the night behind the table: the Original's, star for star ----------
  let skyT = null;
  function paintSky(w, h) {
    const k = Math.min(devicePixelRatio || 1, 2), c = canvas(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))), g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0);
    const gr = g.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, Math.max(w, h) * 0.8); gr.addColorStop(0, "#1a0a40"); gr.addColorStop(1, "#04021a"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    let sd = 77; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(220,210,255,${0.15 + R() * 0.5})`; g.beginPath(); g.arc(R() * w, R() * h, R() * 1.3 + 0.3, 0, TAU); g.fill(); }
    if (skyT) skyT.dispose(); skyT = canvasTex(c); scene.background = skyT;
  }

  // ---------- the playfield: the Original's floor, with the shadows and the neon's light painted in, under a gloss coat ----------
  const TS = q === "high" ? 2.2 : q === "medium" ? 1.7 : 1.25, PADX = 30, PADY = 30, FW = TW + PADX * 2, FH = S.TH + PADY + 50;
  const fc = canvas(Math.round(FW * TS), Math.round(FH * TS)), fg = fc.getContext("2d"), ftex = canvasTex(fc);
  const BK = TS * 0.5, bakeD = canvas(Math.round(FW * BK), Math.round(FH * BK)), bakeL = canvas(bakeD.width, bakeD.height);
  function roundRectPts(x0, y0, w, h, r, n = 8) { const out = [], corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    corner(x0 + w - r, y0 + r, -Math.PI / 2); corner(x0 + w - r, y0 + h - r, 0); corner(x0 + r, y0 + h - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI); return out; }
  const SLAB = roundRectPts(-24, -20, TW + 48, S.TH + 50, 30);   // the Original's table top
  const slabShape = new THREE.Shape(SLAB.map(([x, y]) => new THREE.Vector2(X(x), -Z(y))));
  const RLS = S.REELS, winPath = (m, r) => new THREE.Path(roundRectPts(RLS.x - RLS.w / 2 - m, RLS.y - RLS.h / 2 - m, RLS.w + 2 * m, RLS.h + 2 * m, r, 3).map(([x, y]) => new THREE.Vector2(X(x), -Z(y))));
  slabShape.holes.push(winPath(3, 6));   // the window the reels of Lucky Slots turn under
  const fieldGeo = new THREE.ShapeGeometry(slabShape, 1).rotateX(-Math.PI / 2);
  { const p = fieldGeo.attributes.position, uv = fieldGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + TW / 2 + PADX) / FW, 1 - (p.getZ(i) + 565 + PADY) / FH); }
  const fieldMat = new THREE.MeshBasicMaterial({ map: ftex });
  const field = add(mesh(fieldGeo, fieldMat));
  // the table's reflection in the gloss: everything that stands on it (the sky isn't in it)
  let mir = null;
  if (q !== "low") {
    mir = K.mirror(renderer, { w: FW, d: FH, x: X(TW / 2), z: Z(FH / 2 - PADY), scale: q === "high" ? 0.45 : 0.3, hide: [field, flat] }); scene.add(mir.mesh);
    const night = new THREE.Color(0x020010), ob = mir.mesh.onBeforeRender;
    mir.mesh.onBeforeRender = function (...a) { const bg = scene.background; scene.background = night; ob.apply(this, a); scene.background = bg; };
    fieldMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, mir.uniforms, { uRefl: { value: q === "high" ? 0.24 : 0.2 } });
      sh.vertexShader = "varying vec3 vWPw;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWPw = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vWPw; uniform float uRefl;\n" + K.NOISE_GLSL + "\n" + K.WET_GLSL + "\n" + sh.fragmentShader.replace("#include <opaque_fragment>",
        "float grz = pow(1.0 - clamp(normalize(cameraPosition - vWPw).y, 0.0, 1.0), 2.0);\n outgoingLight += naReflect(vWPw, vec2(0.0), 1.2) * uRefl * (0.55 + 0.45 * grz);\n#include <opaque_fragment>");
    };
    fieldMat.customProgramCacheKey = () => "tcGloss";
  }
  // the cabinet under the table top, its chrome trim, the side armour and the lockdown bar
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x120a30, metalness: 0.6, roughness: 0.32, envMapIntensity: 0.9 });
  const cabShape = new THREE.Shape(SLAB.map(([x, y]) => new THREE.Vector2(X(x), -Z(y)))); cabShape.holes.push(winPath(6, 8));
  add(mesh(new THREE.ExtrudeGeometry(cabShape, { depth: 46, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 2, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, -49.5, 0), bodyMat));
  add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(SLAB.map(([x, y]) => V3(x, y, 1)), true), 420, 2, 6, true), chrome));
  const armour = new THREE.MeshStandardMaterial({ color: 0x1a1238, metalness: 0.8, roughness: 0.3, envMapIntensity: 0.7 });
  for (const x of [-15, TW + 15]) add(mesh(new RoundedBoxGeometry(16, 22, 1090, 3, 5), armour)).position.set(X(x), 9, Z(560));
  add(mesh(new RoundedBoxGeometry(TW + 46, 14, 18, 3, 6), armour)).position.set(X(TW / 2), 5, Z(1128));

  // ---------- the walls: smoked glass lit from the neon tube along the top ----------
  const HGT = { rail: 24, guide: 15, mouth: 17, lane: 12, wall: 14, gate: 8 };
  const UP = new THREE.Vector3(0, 1, 0), QT = new THREE.Quaternion();
  const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
  function rod(A, B, r, seg = 8) { const d = B.clone().sub(A), len = d.length(); const g = new THREE.CylinderGeometry(r, r, Math.max(0.01, len), seg, 1, true); g.applyQuaternion(QT.setFromUnitVectors(UP, d.normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); }
  function neonLine(pts, h, r, col, out) { pts.forEach(([x, y], i) => { if (i) out.push(tint(rod(V3(pts[i - 1][0], pts[i - 1][1], h), V3(x, y, h), r), col)); out.push(tint(new THREE.SphereGeometry(r, 8, 6).translate(X(x), h, Z(y)), col)); }); }
  function ribbon(pts, h, c, h0 = 0) {   // a wall: dark at the floor, glowing in its colour toward the tube
    const pos = [], col = [], idx = [], mid = lin(c, 0.08), hi = lin(c, 0.4), lo = [0.012, 0.006, 0.03];
    pts.forEach(([x, y], i) => { pos.push(X(x), h0, Z(y), X(x), h0 + h * 0.55, Z(y), X(x), h0 + h, Z(y)); col.push(...lo, mid.r, mid.g, mid.b, hi.r, hi.g, hi.b);
      if (i) { const a = (i - 1) * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }
  const wallMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), tubeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const walls = [], tubes = [];
  for (const v of S.VIS) { const h = HGT[v.k] || 14; walls.push(ribbon(v.pts, h, v.c)); neonLine(v.pts, h, Math.max(1.5, v.w * 0.42), neonC(v.c, v.k === "gate" ? 0.8 : v.k === "lane" ? 1.05 : 1.3), tubes); }
  // posts: chrome with a white rubber ring
  const posts = S.segs.filter((s) => s.k === "post").map((s) => [s.ax, s.ay, s.th]).concat([[S.SPIN.x0 - 2, S.SPIN.y, 3], [S.SPIN.x1 + 2, S.SPIN.y, 3]]);
  const postG = [], ringG = [];
  for (const [x, y, r] of posts) { postG.push(new THREE.CylinderGeometry(r * 0.55, r * 0.62, 18, 14).translate(X(x), 9, Z(y)), new THREE.SphereGeometry(r * 0.6, 12, 6, 0, TAU, 0, Math.PI / 2).translate(X(x), 18, Z(y)));
    if (r > 3) ringG.push(new THREE.TorusGeometry(r * 0.95, 1.8, 8, 22).rotateX(Math.PI / 2).translate(X(x), 9, Z(y))); }

  // ---------- the clubs: pop bumpers ----------
  const fontsIn = [];   // canvases drawn before the fonts arrived, to draw again once they're in
  function bumperLabel(txt) { const c = canvas(256, 256), draw = () => { const g = c.getContext("2d"); g.clearRect(0, 0, 256, 256); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 54px Jost, sans-serif";
    g.lineWidth = 9; g.strokeStyle = "rgba(16,2,34,.8)"; g.strokeText(txt, 128, 131); g.fillStyle = "#fff"; g.fillText(txt, 128, 131); }; draw(); const t = canvasTex(c); fontsIn.push(() => { draw(); t.needsUpdate = true; }); return t; }
  const bumpers = S.BUMPERS.map((B) => { const g = add(new THREE.Group()), r = B.r, base = lin(B.c); g.position.copy(V3(B.x, B.y));
    g.add(mesh(new THREE.CylinderGeometry(r + 2, r + 3, 6, 48).translate(0, 3, 0), plastic));   // the black skirt
    const ringM = new THREE.MeshBasicMaterial({ color: neonC(B.c, 1.2) }); g.add(mesh(new THREE.TorusGeometry(r - 3, 2.3, 10, 56).rotateX(Math.PI / 2).translate(0, 6.6, 0), ringM));
    const bodyM = new THREE.MeshStandardMaterial({ color: lin(B.c, 0.18), emissive: base, emissiveIntensity: 0.75, roughness: 0.35 });
    g.add(mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.8, 10, 40, 1, true).translate(0, 11, 0), bodyM));   // the lit body under the cap
    const kick = add(mesh(new THREE.TorusGeometry(r * 0.8, 1.7, 8, 48).rotateX(Math.PI / 2), chrome), g); kick.position.y = 14;   // the chrome ring that kicks
    const capM = new THREE.MeshPhysicalMaterial({ color: lin(B.c, 0.22), emissive: base, emissiveIntensity: 0.4, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 });
    const cap = add(mesh(new THREE.LatheGeometry([[r * 0.74, 0], [r * 0.74, 6.5], [r * 0.7, 9.2], [r * 0.6, 10.6], [r * 0.3, 11.2], [0.01, 11.3]].map(([a, b]) => new THREE.Vector2(a, b)), 40), capM), g); cap.position.y = 16;
    const labelM = new THREE.MeshBasicMaterial({ map: bumperLabel(B.name), transparent: true, depthWrite: false });
    add(mesh(new THREE.CircleGeometry(r * 0.66, 40).rotateX(-Math.PI / 2).translate(0, 11.45, 0), labelM), cap);
    return { B, base, nbase: neonC(B.c, 1), ringM, bodyM, kick, cap, capM, labelM, pool: pool(lin(B.c, 0.9), r * 5.4, B.x, B.y, 0.35) }; });

  // ---------- the slingshots ----------
  const slingMat = new THREE.MeshStandardMaterial({ color: 0x1c0834, emissive: 0x18061e, roughness: 0.26, metalness: 0.15 });
  const slings = S.SLINGS.map((sl) => { const [a, , c] = sl.pts;
    add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape(sl.pts.map(([x, y]) => new THREE.Vector2(X(x), -Z(y)))), { depth: 14, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 1.2, 0), slingMat));
    neonLine([...sl.pts, sl.pts[0]], 16.6, 1.2, neonC(SLG, 0.75), tubes);
    const faceM = new THREE.MeshBasicMaterial({ color: neonC(RED, 1.1) }); add(mesh(rod(V3(a[0], a[1], 8.5), V3(c[0], c[1], 8.5), 3.6, 10), faceM));
    return { sl, faceM, base: neonC(RED, 1), pool: pool(lin(RED, 1.4), 150, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0) }; });

  // ---------- the flippers: glossy white with a neon rubber ----------
  const flipMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xb8c0ff, emissiveIntensity: 0.32, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.55 });
  const rubberN = new THREE.MeshBasicMaterial({ color: neonC(CY, 1.15) });
  const flippers = S.FL.map((f) => { const g = add(new THREE.Group()); g.position.copy(V3(f.px, f.py)); const L = f.len;
    const sh = new THREE.Shape(); sh.absarc(0, 0, f.r0, Math.PI / 2, Math.PI * 1.5, false); sh.lineTo(L, -f.r1); sh.absarc(L, 0, f.r1, -Math.PI / 2, Math.PI / 2, false); sh.closePath();
    g.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: 11, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.4, bevelSegments: 3, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, 3, 0), flipMat));
    const rim = sh.getPoints(24).map((p) => new THREE.Vector3(p.x, 8.5, -p.y));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 96, 2.5, 8, true), rubberN));
    g.add(mesh(new THREE.CylinderGeometry(5, 5, 3, 20).translate(0, 17.5, 0), chrome));
    // its shadow, a soft copy of its shape that turns with it
    const M = 12, PX = 4, w = L + f.r0 + f.r1 + 2 * M, h = 2 * (f.r0 + M), c = canvas(Math.round(w * PX), Math.round(h * PX)), sg = c.getContext("2d");
    sg.setTransform(PX, 0, 0, PX, (M + f.r0) * PX - OFF, (M + f.r0) * PX); sg.shadowColor = "rgba(0,0,6,.62)"; sg.shadowBlur = 4 * PX; sg.shadowOffsetX = OFF;
    sg.beginPath(); sg.arc(0, 0, f.r0 + 1, Math.PI / 2, Math.PI * 1.5); sg.lineTo(L, -f.r1 - 1); sg.arc(L, 0, f.r1 + 1, -Math.PI / 2, Math.PI / 2); sg.closePath(); sg.fill();
    const t = new THREE.CanvasTexture(c), shadow = add(mesh(new THREE.PlaneGeometry(w, h).translate(w / 2 - M - f.r0, 0, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })), flat);
    return { f, g, shadow }; });

  // ---------- Harbour's DOCK targets: mint blocks with their letter on top, that sink when hit ----------
  function dockTex(letter) { const c = canvas(128, 64), draw = () => { const g = c.getContext("2d"); g.clearRect(0, 0, 128, 64); g.fillStyle = css(mixc(MINT, [4, 20, 20], 0.15)); g.beginPath(); g.roundRect(0, 0, 128, 64, 12); g.fill();
    g.fillStyle = "#04261c"; g.font = "800 44px Jost, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(letter, 64, 35); }; draw(); const t = canvasTex(c); fontsIn.push(() => { draw(); t.needsUpdate = true; }); return t; }
  const dockSide = new THREE.MeshStandardMaterial({ color: 0x0f5a42, emissive: lin(MINT, 0.5), roughness: 0.35 });
  const targets = S.DOCK.map((d) => { const tx = dockTex(d.letter), top = new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.9, color: 0x404040, roughness: 0.35 });
    const m = add(mesh(new THREE.BoxGeometry(32, 14, 13), [dockSide, dockSide, top, dockSide, dockSide, dockSide])); m.position.copy(V3(d.x, d.y, 7)); return { d, m, top }; });

  // ---------- the plunger on its spring, and the spinner ----------
  const PL = S.PL, pcx = (PL.x0 + PL.x1) / 2;
  const plTipM = new THREE.MeshBasicMaterial({ color: neonC(CY, 0.8) }), plTip = add(mesh(new RoundedBoxGeometry(PL.x1 - PL.x0 - 6, 9, 8, 2, 3), plTipM));
  const plRod = add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 1, 12).rotateX(Math.PI / 2), armour));
  const SPL = 34;   // the spring's length at rest: it is built that long, so squeezing it barely changes the wire
  class Helix extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { const a = t * 7 * TAU; return v.set(Math.cos(a) * 8.5, Math.sin(a) * 8.5, t * SPL); } }
  const spring = add(mesh(new THREE.TubeGeometry(new Helix(), 200, 1.2, 6, false), new THREE.MeshStandardMaterial({ color: 0x9aa2ff, emissive: 0x4a4ab0, emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.3, envMapIntensity: 0.6 })));
  const SP = S.SPIN, spin = add(new THREE.Group()); spin.position.copy(V3((SP.x0 + SP.x1) / 2, SP.y, 16));
  spin.add(mesh(new THREE.BoxGeometry(SP.x1 - SP.x0 - 4, 15, 1.6).translate(0, -7.5, 0), new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: lin(ORG), emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.25 })));
  postG.push(rod(V3(SP.x0 - 2, SP.y, 16), V3(SP.x1 + 2, SP.y, 16), 0.9));

  // ---------- City Hall: the scoop with a gold rim, a beacon when it's the shot to make ----------
  const holeC = canvas(128, 128); { const g = holeC.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "#000"); gr.addColorStop(0.72, "#06021a"); gr.addColorStop(0.9, "#1e1236"); gr.addColorStop(1, "#000"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const holeMat = new THREE.MeshBasicMaterial({ map: canvasTex(holeC) });
  add(mesh(new THREE.CircleGeometry(17, 40).rotateX(-Math.PI / 2), holeMat), flat).position.copy(V3(S.HALL.x, S.HALL.y, 0.3));
  add(mesh(new THREE.TorusGeometry(18, 1.7, 8, 44).rotateX(Math.PI / 2), gold)).position.copy(V3(S.HALL.x, S.HALL.y, 0.9));
  const beacon = add(K.beam(0xffd23f, 520, 46, 0.35), flat); beacon.rotation.x = Math.PI; beacon.position.copy(V3(S.HALL.x, S.HALL.y, 0)); beacon.visible = false;
  const subway = add(new THREE.Sprite(glowMat(lin(GOLD, 2), 1)), flat); subway.scale.setScalar(56); subway.visible = false; K.liftGlow(subway);

  // ---------- the saucers: Lucky Slots, and the Parking lot under an iris lid that opens when the lock is lit ----------
  const pTex = (() => { const c = canvas(128, 128), draw = () => { const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "#4a4480"); gr.addColorStop(1, "#16123a"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(0,229,255,.55)"; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.stroke(); g.fillStyle = "#7ff2ff"; g.font = "800 76px Jost, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("P", 64, 68); };
    draw(); const t = canvasTex(c); fontsIn.push(() => { draw(); t.needsUpdate = true; }); return t; })();
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x2a2458, metalness: 0.8, roughness: 0.3, envMapIntensity: 0.8 });
  const saucers = S.SAUCERS.map((H) => {
    add(mesh(new THREE.CircleGeometry(17, 40).rotateX(-Math.PI / 2), holeMat), flat).position.copy(V3(H.x, H.y, 0.3));
    postG.push(new THREE.TorusGeometry(18, 1.6, 8, 44).rotateX(Math.PI / 2).translate(X(H.x), 0.9, Z(H.y)));
    let lid = null; if (H.id === "park") { lid = add(new THREE.Group()); lid.position.copy(V3(H.x, H.y, 0));
      lid.add(mesh(new THREE.CylinderGeometry(16, 16, 1.6, 36).translate(0, 0.8, 0), lidMat)); lid.add(mesh(new THREE.CircleGeometry(15.4, 36).rotateX(-Math.PI / 2).translate(0, 1.66, 0), new THREE.MeshBasicMaterial({ map: pTex }))); }
    return { H, lid, k: 1 }; });

  // ---------- C A B: three standups in taxi yellow with a checker band, on chrome posts; they rock back when hit ----------
  function cabTex(letter) { const c = canvas(128, 104), draw = () => { const g = c.getContext("2d"); g.fillStyle = "#ffd63c"; g.fillRect(0, 0, 128, 104);
      for (let i = 0; i < 8; i++) for (let r = 0; r < 2; r++) { g.fillStyle = (i + r) % 2 ? "#141020" : "#f8f4ff"; g.fillRect(i * 16, r * 13, 16, 13); }
      g.fillStyle = "#2a1800"; g.font = "800 78px Jost, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(letter, 64, 68); };
    draw(); const t = canvasTex(c); fontsIn.push(() => { draw(); t.needsUpdate = true; }); return t; }
  const cabs = S.CAB.map((T) => { const g = add(new THREE.Group()); g.position.copy(V3(T.x, T.y)); g.rotation.y = -Math.atan2(S.CAB_U[1], S.CAB_U[0]);
    const tx = cabTex(T.letter), face = new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.35, color: 0x9a9a9a });
    const bg2 = new THREE.BoxGeometry(21, 17, 8).translate(0, 9.5, 0), uv = bg2.attributes.uv, nz = bg2.attributes.normal; bg2.clearGroups();
    for (let i = 0; i < uv.count; i++) if (nz.getZ(i) < 0.5) uv.setXY(i, 0.03, 0.03);   // only the front shows the letter
    const body = add(new THREE.Group(), g); body.add(mesh(bg2, face));
    const q = V3(T.x - S.CAB_N[0] * 7, T.y - S.CAB_N[1] * 7); postG.push(new THREE.CylinderGeometry(1.6, 1.9, 17, 10).translate(q.x, 8.5, q.z));
    return { T, body, face }; });

  // ---------- Lucky Slots' reels: three drums of ivory turning under glass in a window in the playfield ----------
  const RN = S.STRIP[0].length, RR = 24, reelX = (i) => RLS.x + (i - 1) * (S.REEL_W + S.REEL_GAP);
  function reelTex(i) { const W2 = 1024, H2 = 244, c = canvas(W2, H2), draw = () => { const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0);
      const gr = g.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, "#cfc6b4"); gr.addColorStop(0.5, "#f6f1e6"); gr.addColorStop(1, "#cfc6b4"); g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
      for (let j = 0; j < RN; j++) { g.save(); g.translate((j + 0.5) * W2 / RN, H2 / 2); g.rotate(Math.PI / 2); g.drawImage(S.symImg(S.STRIP[i][j], 112), -56, -56, 112, 112); g.restore(); } };
    draw(); const t = canvasTex(c); fontsIn.push(() => { draw(); t.needsUpdate = true; }); return t; }
  const under = add(new THREE.Group());   // below the floor: nothing in it can show in the floor's reflection
  const drums = [0, 1, 2].map((i) => { const tx = reelTex(i), side = new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.45, color: 0xd0d0d0 });
    const dg = new THREE.CylinderGeometry(RR, RR, S.REEL_W - 2, 48, 1, false).rotateZ(Math.PI / 2); dg.clearGroups();
    const m = add(mesh(dg, side), under); m.position.set(X(reelX(i)), -RR - 1.2, Z(RLS.y)); return m; });
  add(mesh(new THREE.PlaneGeometry(RLS.w + 14, RLS.h + 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x030110 })), under).position.set(X(RLS.x), -50, Z(RLS.y));
  if (mir) mir.hide.push(under);
  add(mesh(new THREE.PlaneGeometry(RLS.w + 6, RLS.h + 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x140a30, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.5, depthWrite: false })), flat).position.set(X(RLS.x), 0.25, Z(RLS.y));
  add(mesh(new THREE.BoxGeometry(RLS.w + 4, 0.4, 1.1), new THREE.MeshBasicMaterial({ color: neonC(RED, 0.9) })), flat).position.set(X(RLS.x), 0.5, Z(RLS.y));
  const bezel = new THREE.Shape(roundRectPts(RLS.x - RLS.w / 2 - 9, RLS.y - RLS.h / 2 - 9, RLS.w + 18, RLS.h + 18, 11, 4).map(([x, y]) => new THREE.Vector2(X(x), -Z(y)))); bezel.holes.push(winPath(3, 6));
  add(mesh(new THREE.ExtrudeGeometry(bezel, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelSegments: 2, curveSegments: 3 }).rotateX(-Math.PI / 2).translate(0, 0.2, 0), chrome));
  const frameM = new THREE.MeshBasicMaterial({ color: neonC(GOLD, 1) });
  add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(roundRectPts(RLS.x - RLS.w / 2 - 6, RLS.y - RLS.h / 2 - 6, RLS.w + 12, RLS.h + 12, 8, 4).map(([x, y]) => V3(x, y, 2.9)), true), 160, 1.1, 6, true), frameM));

  // ---------- the flasher domes: on chrome bases in the top corners and on the aprons ----------
  const flashers = S.FLASHERS.map((f) => { const g = add(new THREE.Group()), h = f.y > 1000 ? 10.5 : 0; g.position.copy(V3(f.x, f.y, h));
    postG.push(new THREE.CylinderGeometry(9.5, 10.5, 3, 24).translate(X(f.x), h + 1.5, Z(f.y)));
    const dm = new THREE.MeshStandardMaterial({ color: lin(f.c, 0.45), emissive: lin(f.c), emissiveIntensity: 0.25, roughness: 0.16, metalness: 0.1 });
    g.add(mesh(new THREE.SphereGeometry(8, 24, 12, 0, TAU, 0, Math.PI / 2).translate(0, 3, 0), dm));
    const glow = add(new THREE.Sprite(glowMat(new THREE.Color(1, 1, 1), 0)), flat); glow.position.copy(V3(f.x, f.y, h + 8)); K.liftGlow(glow);
    return { f, dm, glow, h }; });
  const flashF = add(new THREE.PointLight(0xffffff, 0, 900, 1.2));

  // ---------- the skyline in the top corners: towers with lit windows, a mast with a red light on each tallest ----------
  const winTex = (() => { const c = canvas(64, 128), g = c.getContext("2d"); let sd = 4242; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "#0b0722"; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) { const r = R(); if (r < 0.42) continue; g.fillStyle = r < 0.72 ? "#ffd890" : r < 0.9 ? "#8ff0ff" : "#ff9be8"; g.fillRect(x, y, 4, 4); }
    g.fillStyle = "#06031a"; g.fillRect(0, 0, 4, 4); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const towers = [], masts = [];
  for (const [bx, by, bw, bd, bh] of S.SKYLINE) for (const m of [0, 1]) { const x = m ? 600 - bx - bw : bx;
    const g = new THREE.BoxGeometry(bw, bh, bd), uv = g.attributes.uv, nrm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) { const nx = Math.abs(nrm.getX(i)), ny = nrm.getY(i); if (ny > 0.5) uv.setXY(i, 0.03, 0.985); else uv.setXY(i, uv.getX(i) * (nx > 0.5 ? bd : bw) / 32, uv.getY(i) * bh / 64); }
    towers.push(g.translate(X(x + bw / 2), bh / 2, Z(by + bd / 2)));
    if (bh === 64) masts.push(V3(x + bw / 2, by + bd / 2, bh)); }
  add(mesh(mergeGeometries(towers), new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: 1, color: 0x2a2850, metalness: 0.4, roughness: 0.5, envMapIntensity: 0.5 })));
  const mastLights = masts.map((p) => { postG.push(new THREE.CylinderGeometry(0.7, 1.1, 28, 6).translate(p.x, p.y + 14, p.z)); const sp = add(new THREE.Sprite(glowMat(neonC(RED, 1.6), 1)), flat); sp.position.set(p.x, p.y + 29, p.z); sp.scale.setScalar(16); return sp; });

  // ---------- the aprons below the inlanes, raised ----------
  const aprons = [S.LGUIDE, S.RGUIDE].map((G) => [[G[0][0], 1130], G[1], G[2], [G[2][0] < S.MID ? 196 : 368, 1130]]);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x0a0624, emissive: 0x04021a, metalness: 0, roughness: 0.32, envMapIntensity: 0 });
  for (const A of aprons) add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape(A.map(([x, y]) => new THREE.Vector2(X(x), -Z(y)))), { depth: 9, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 1, 0), apronMat));

  // ---------- the highway ramps: smoked glass on chrome posts, rails in the district's colour, traffic both ways ----------
  const deckFS = `uniform vec3 uC; uniform float uT, uLit; varying vec2 vUv;
    void main(){ float x = abs(vUv.x - 0.5) * 2.0;
      float dash = step(fract((vUv.y - uT * 50.0) / 22.0), 0.41) * (1.0 - smoothstep(0.035, 0.075, x));
      vec3 col = vec3(0.010, 0.006, 0.03) + uC * (0.035 + 0.22 * smoothstep(0.55, 1.0, x)) * (0.7 + 0.5 * uLit) + uC * dash * mix(0.5, 1.1, uLit);
      gl_FragColor = vec4(col, 0.72 + 0.2 * smoothstep(0.6, 1.0, x)); }`;
  const rampWalls = [], rampPosts = [], rampPostMat = new THREE.MeshStandardMaterial({ color: 0x1a1236, metalness: 0.7, roughness: 0.35, envMapIntensity: 0.6 });
  const rampStations = (P, hh) => { const out = []; for (let i = 18; i < P.n - 10; i += 44) if (hh(i) >= 20) out.push(i); return out; };   // a few supports under each ramp
  const ramps = S.RAMPS.map((R) => { const P = R.path, d = S.DIST[R.d], n = P.n, hh = (i) => P.h(Math.min(P.len, i * P.step));
    const pos = [], uv = [], idx = []; for (let i = 0; i < n; i++) { const h = hh(i) + 1; pos.push(X(P.lx[i]), h, Z(P.ly[i]), X(P.rx[i]), h, Z(P.ry[i])); uv.push(0, i * P.step, 1, i * P.step); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); dg.setIndex(idx);
    const deckM = new THREE.ShaderMaterial({ uniforms: { uC: { value: lin(d.C) }, uT: { value: 0 }, uLit: { value: 0 } }, vertexShader: QUAD_VS, fragmentShader: deckFS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    add(mesh(dg, deckM));
    const edge = (ex, ey, lift) => Array.from({ length: n }, (_, i) => new THREE.Vector3(X(ex[i]), hh(i) + lift, Z(ey[i])));
    const railM = new THREE.MeshBasicMaterial({ color: neonC(d.C, 1) });
    for (const [ex, ey] of [[P.lx, P.ly], [P.rx, P.ry]]) { add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge(ex, ey, 9)), n * 2, 2, 6, false), railM));
      const lo = edge(ex, ey, 1), hi2 = edge(ex, ey, 9), p2 = [], c2 = [], i2 = [], cl = lin(d.C, 0.32);
      for (let i = 0; i < n; i++) { p2.push(lo[i].x, lo[i].y, lo[i].z, hi2[i].x, hi2[i].y, hi2[i].z); c2.push(0.02, 0.01, 0.05, cl.r, cl.g, cl.b); if (i) { const a = (i - 1) * 2; i2.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(p2, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(c2, 3)); sg.setIndex(i2); rampWalls.push(sg); }
    for (const i of rampStations(P, hh)) { const h = hh(i); for (const [ex, ey] of [[P.lx, P.ly], [P.rx, P.ry]]) rampPosts.push(new THREE.CylinderGeometry(1.6, 2, h, 8).translate(X(ex[i]), h / 2, Z(ey[i]))); }
    const NT = 10, tp = new Float32Array(NT * 3), tcol = new Float32Array(NT * 3), tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute("color", new THREE.BufferAttribute(tcol, 3));
    for (let i = 0; i < NT; i++) tcol.set(i < NT / 2 ? [2, 1.9, 1.5] : [2.2, 0.25, 0.35], i * 3);
    const traffic = add(new THREE.Points(tg, new THREE.PointsMaterial({ size: 9, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); traffic.frustumCulled = false;
    return { P, d, railM, deckM, base: neonC(d.C, 1), tp, tg, hh }; });

  // everything that never moves, merged so it draws in a few calls
  add(mesh(mergeGeometries([...walls, ...rampWalls]), wallMat)); add(mesh(mergeGeometries(tubes), tubeMat));
  add(mesh(mergeGeometries(postG), chrome)); add(mesh(mergeGeometries(rampPosts), rampPostMat)); if (ringG.length) add(mesh(mergeGeometries(ringG), rubber));

  // ---------- the lamps: lit inserts in the playfield ----------
  const shapeTex = new Map();
  function lampTex(l) {
    const k = l.k === "letter" ? "L" + l.txt : l.k; if (shapeTex.has(k)) return shapeTex.get(k);
    const N = 128, c = canvas(N, N), g = c.getContext("2d"), u = N / 3;   // the lamp's radius is u pixels; the plane is three radii wide
    g.translate(N / 2, N / 2); g.fillStyle = g.strokeStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = N * 0.07; g.textAlign = "center"; g.textBaseline = "middle";
    if (l.k === "dot") { g.beginPath(); g.arc(0, 0, u, 0, TAU); g.fill(); }
    else if (l.k === "letter") { g.font = `400 ${l.txt.length > 1 ? u * 1.05 : u * 1.9}px Audiowide, "Arial Black", sans-serif`; g.fillText(l.txt, 0, u * 0.08); }
    else if (l.k === "arrow") { g.beginPath(); [[0, -1], [0.85, 0.1], [0.4, 0.1], [0.4, 0.75], [-0.4, 0.75], [-0.4, 0.1], [-0.85, 0.1]].forEach(([x, y], i) => (i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u))); g.closePath(); g.fill(); }
    else if (l.k === "ring") { g.lineWidth = u * 0.14; g.beginPath(); g.arc(0, 0, u * 0.92, 0, TAU); g.stroke(); }
    else if (l.k === "save") { g.lineWidth = u * 0.1; g.beginPath(); g.roundRect(-1.45 * u, -0.6 * u, 2.9 * u, 1.2 * u, 0.6 * u); g.stroke(); g.font = `800 ${u * 0.7}px Jost, sans-serif`; g.fillText("SAVE", 0, u * 0.05); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; shapeTex.set(k, t); return t;
  }
  const lampGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lamps = new Map();
  function lampMesh(l) { const k = l.k + ":" + l.x + ":" + l.y; let o = lamps.get(k); if (o) return o;
    const m = add(mesh(lampGeo, new THREE.MeshBasicMaterial({ map: lampTex(l), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), flat);
    m.position.copy(V3(l.x, l.y, l.k === "ring" ? 0.9 : 0.6)); m.scale.set(l.r * 3, 1, l.r * 3); m.rotation.y = -(l.a || 0); o = { m }; lamps.set(k, o); return o; }
  // the chase lights under the arch: one cloud of points
  const chaseL = S.lampList().filter((l) => l.k === "chase"), NCH = chaseL.length, chP = new Float32Array(NCH * 3), chC = new Float32Array(NCH * 3), chG = new THREE.BufferGeometry();
  chaseL.forEach((l, i) => chP.set([X(l.x), 0.8, Z(l.y)], i * 3));
  chG.setAttribute("position", new THREE.BufferAttribute(chP, 3)); chG.setAttribute("color", new THREE.BufferAttribute(chC, 3).setUsage(THREE.DynamicDrawUsage));
  const chM = new THREE.PointsMaterial({ size: 10, map: lampTex({ k: "dot" }), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  add(new THREE.Points(chG, chM), flat).frustumCulled = false;

  // ---------- the ball(s) ----------
  const ballGeo = new THREE.SphereGeometry(BR, 36, 24), ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, envMapIntensity: 2, emissive: 0x6a68b0, emissiveIntensity: 0.45 });
  const shadowGeo = new THREE.PlaneGeometry(BR * 2.8, BR * 2.8).rotateX(-Math.PI / 2), shadowMat = K.blobMaterial(0.7);
  const balls = Array.from({ length: 6 }, () => { const m = add(mesh(ballGeo, ballMat)); const glow = add(new THREE.Sprite(glowMat(new THREE.Color(0.5, 0.55, 0.9), 0.35)), flat); glow.scale.setScalar(BR * 4.2); K.liftGlow(glow, { hole: 0.42 });
    const sh = add(mesh(shadowGeo, shadowMat), flat); m.visible = glow.visible = sh.visible = false; return { m, glow, sh }; });
  const TRN = 6 * 9, trP = new Float32Array(TRN * 3), trC = new Float32Array(TRN * 3), trG = new THREE.BufferGeometry();
  trG.setAttribute("position", new THREE.BufferAttribute(trP, 3).setUsage(THREE.DynamicDrawUsage)); trG.setAttribute("color", new THREE.BufferAttribute(trC, 3).setUsage(THREE.DynamicDrawUsage));
  add(new THREE.Points(trG, new THREE.PointsMaterial({ size: BR * 1.7, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), flat).frustumCulled = false;
  const sink = (b) => (b.y > 1060 && b.x < 550 ? Math.min(70, (b.y - 1060) * 0.9) : 0);   // past the flippers the ball drops into the trough

  // ---------- sparks and rings ----------
  const MAXP = 300, pP = new Float32Array(MAXP * 3), pC = new Float32Array(MAXP * 3), pG = new THREE.BufferGeometry();
  pG.setAttribute("position", new THREE.BufferAttribute(pP, 3).setUsage(THREE.DynamicDrawUsage)); pG.setAttribute("color", new THREE.BufferAttribute(pC, 3).setUsage(THREE.DynamicDrawUsage));
  add(new THREE.Points(pG, new THREE.PointsMaterial({ size: 8, map: K.softTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), flat).frustumCulled = false;
  const ringPool = Array.from({ length: 12 }, () => { const m = add(mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), flat); m.visible = false; return m; });

  // ---------- painted into the playfield once: the neon's light on the floor, the soft shadows, the trough ----------
  function bake() {
    const d = bakeD.getContext("2d"), l = bakeL.getContext("2d");
    for (const g of [d, l]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bakeD.width, bakeD.height); g.setTransform(BK, 0, 0, BK, PADX * BK, PADY * BK); g.lineCap = g.lineJoin = "round"; }
    const glowLine = (pts, c, w, k = 1) => { const path = () => { l.beginPath(); pts.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y))); };
      path(); l.strokeStyle = css(c, 0.09 * k); l.lineWidth = w * 5; l.stroke(); path(); l.strokeStyle = css(c, 0.24 * k); l.lineWidth = w * 2.2; l.stroke(); };
    for (const v of S.VIS) glowLine(v.pts, v.c, v.w, v.k === "gate" ? 0.6 : 1);
    for (const sl of S.SLINGS) glowLine([...sl.pts, sl.pts[0]], SLG, 2.5, 0.5);
    for (const R of S.RAMPS) { const P = R.path, C = S.DIST[R.d].C; for (const [ex, ey] of [[P.lx, P.ly], [P.rx, P.ry]]) { l.beginPath(); for (let i = 0; i < P.n; i++) (i ? l.lineTo(ex[i], ey[i]) : l.moveTo(ex[i], ey[i])); l.strokeStyle = css(C, 0.05); l.lineWidth = 26; l.stroke(); } }
    // a shape drawn far off the canvas so only its blurred shadow lands, where the light throws it
    const shadow = (alpha, blur, draw) => { d.save(); d.shadowColor = `rgba(0,0,6,${alpha})`; d.shadowBlur = blur * BK; d.shadowOffsetX = OFF; d.translate(-OFF / BK, 0); d.fillStyle = d.strokeStyle = "#000"; d.beginPath(); draw(); d.restore(); };
    const cast = (x, y, h) => [x + h * SHX, y + h * SHY];
    for (const R of S.RAMPS) { const P = R.path, hh = (i) => P.h(Math.min(P.len, i * P.step));
      shadow(0.42, 7, () => { for (let i = 0; i < P.n; i++) { const [x, y] = cast(P.x[i], P.y[i], hh(i) + 5); i ? d.lineTo(x, y) : d.moveTo(x, y); } d.lineWidth = 36; d.stroke(); });
      shadow(0.5, 2.5, () => { for (const i of rampStations(P, hh)) { const h = hh(i); for (const [ex, ey] of [[P.lx, P.ly], [P.rx, P.ry]]) { d.moveTo(ex[i], ey[i]); d.lineTo(...cast(ex[i], ey[i], h)); } } d.lineWidth = 3.6; d.stroke(); }); }
    shadow(0.55, 6, () => { for (const B of S.BUMPERS) { d.moveTo(B.x, B.y); d.lineTo(...cast(B.x, B.y, 27)); } d.lineWidth = 2 * (S.BUMPERS[0].r + 2); d.stroke(); });
    shadow(0.5, 4, () => { for (const sl of S.SLINGS) for (const k of [0, 0.25, 0.5, 0.75, 1]) sl.pts.forEach(([x, y], i) => { const [a, b] = cast(x, y, 16 * k); i ? d.lineTo(a, b) : d.moveTo(a, b); }); d.fill(); });
    shadow(0.5, 2.5, () => { for (const [x, y, r] of posts) { d.beginPath(); d.moveTo(x, y); d.lineTo(...cast(x, y, 18)); d.lineWidth = 2 * Math.max(2.5, r * 0.75); d.stroke(); } });
    shadow(0.45, 3.5, () => { for (const A of aprons) for (const k of [0, 0.5, 1]) A.forEach(([x, y], i) => { const [a, b] = cast(x, y, 10 * k); i ? d.lineTo(a, b) : d.moveTo(a, b); }); d.fill(); });
    shadow(0.5, 3, () => { const [a, b] = [S.CAB[0], S.CAB[2]], u = S.CAB_U; for (const k of [0, 0.5, 1]) { d.moveTo(...cast(a.x - u[0] * 10, a.y - u[1] * 10, 16 * k)); d.lineTo(...cast(b.x + u[0] * 10, b.y + u[1] * 10, 16 * k)); } d.lineWidth = 8; d.stroke(); });
    shadow(0.45, 4, () => { for (const f of S.FLASHERS) if (f.y < 1000) { d.moveTo(f.x, f.y); d.arc(...cast(f.x, f.y, 6), 10, 0, TAU); } d.fill(); });
    const tr = d.createLinearGradient(0, 1048, 0, 1112); tr.addColorStop(0, "rgba(0,0,6,0)"); tr.addColorStop(1, "rgba(0,0,6,.9)"); d.fillStyle = tr; d.fillRect(14, 1048, 538, 90);
  }
  bake();
  let fkey = "";
  function paint() {
    fkey = S.fieldKey(); fg.setTransform(1, 0, 0, 1, 0, 0); fg.globalCompositeOperation = "source-over"; fg.fillStyle = "#05021a"; fg.fillRect(0, 0, fc.width, fc.height);
    fg.setTransform(TS, 0, 0, TS, PADX * TS, PADY * TS); S.paintField(fg, true);
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.drawImage(bakeD, 0, 0, fc.width, fc.height); fg.globalCompositeOperation = "lighter"; fg.drawImage(bakeL, 0, 0, fc.width, fc.height); fg.globalCompositeOperation = "source-over";
    ftex.needsUpdate = true;
  }
  paint();
  // fonts arrive after the first paint: paint the floor, the labels and the letters again once they're in
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { paint(); fontsIn.forEach((f) => f()); for (const [k, t] of shapeTex) if (k[0] === "L" || k === "save") { t.dispose(); shapeTex.delete(k); } for (const [k, o] of lamps) if (k.startsWith("letter") || k.startsWith("save")) { flat.remove(o.m); lamps.delete(k); } }).catch(() => {});

  // ---------- post: bloom, then the neon tone curve ----------
  const post = K.post(renderer, scene, camera, { bloom: [0.44, 0.3, 0.8], vignette: 0.45, grain: 0.012 });
  const neon = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0) * 0.82;   // a touch less exposure, so bright pieces never wash out the play area float m = max(max(c.r, c.g), c.b);
        float mm = m <= 0.7 ? m : 0.7 + 0.3 * (1.0 - exp(-(m - 0.7) / 0.3));
        vec3 o = c * (mm / max(m, 1e-4)); o = mix(o, vec3(mm), clamp((m - 1.2) * 0.22, 0.0, 0.5));
        gl_FragColor = vec4(o, 1.0); }` });
  post.composer.insertPass(neon, post.composer.passes.indexOf(post.grade) - 1);

  // ---------- the camera: the whole table in view between the score and the screen's edges (or the panels) ----------
  let W = 0, H = 0, fitKey = ""; const look = new THREE.Vector3(), cam0 = new THREE.Vector3(), V = new THREE.Vector3(), dir = new THREE.Vector3();
  const UPR = { side: [[4, 1130, 24], [602, 1130, 24], [4, 1130, 0], [602, 1130, 0], [4, 300, 24], [602, 300, 24]], ends: [[303, 9, 24], [303, 1137, 0], [303, 1137, 12]] };
  const WIDE = { near: [[-26, 1137, 22], [626, 1137, 22], [-26, 1130, 0], [626, 1130, 0]], far: [[-26, -20, 22], [626, -20, 22], [303, -20, 0]], edge: [] };
  for (let y = -20; y <= 1140; y += 58) for (const x of [-26, 626]) WIDE.edge.push([x, y, 22], [x, y, 0]);   // down both sides of the cabinet
  function fit() {
    const w = innerWidth, h = innerHeight, L = S.LAY;
    if (w !== W || h !== H) { W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, q === "high" ? 2 : 1.5); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.composer.setPixelRatio(dpr); post.setSize(W, H); if (mir) mir.resize(); paintSky(W, H); }
    const k = [W, H, L.panels, Math.round(L.left), Math.round(L.right), Math.round(L.top)].join(); if (k === fitKey) return; fitKey = k;
    const upright = W / H < 0.9, pitch = THREE.MathUtils.degToRad(upright ? 72 : H < 520 ? 40 : W / H > 1.9 ? 47 : 52);
    camera.fov = upright ? 18 : 30; camera.aspect = W / H; camera.clearViewOffset(); camera.updateProjectionMatrix();
    dir.set(0, Math.sin(pitch), Math.cos(pitch)); look.set(X(303), 0, Z(600));
    const top = 1 - 2 * (upright ? L.top + 4 : 8) / H, bot = -1 + 2 * 6 / H;
    // the side panels (districts, score) as boxes in screen pixels: no part of the cabinet may sit under them
    const boxes = L.panels ? ["dists", "scoreBox"].map((id) => { const el = document.getElementById(id); if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return r.width > 0 ? r : null; }).filter(Boolean) : [];
    const ext = (pts) => { let y0 = 9, y1 = -9, x0 = 9, x1 = -9; for (const [x, y, hh] of pts) { V.set(X(x), hh, Z(y)).project(camera); y0 = Math.min(y0, V.y); y1 = Math.max(y1, V.y); x0 = Math.min(x0, V.x); x1 = Math.max(x1, V.x); } return { y0, y1, x0, x1 }; };
    const all = upright ? [...UPR.side, ...UPR.ends] : [...WIDE.near, ...WIDE.far, ...WIDE.edge];
    const clear = (dy) => { for (const [x, y, hh] of WIDE.edge) { V.set(X(x), hh, Z(y)).project(camera); const px = (V.x + 1) / 2 * W, py = (1 - V.y - dy) / 2 * H;
      for (const r of boxes) if (py > r.top - 10 && py < r.bottom + 10 && px > r.left - 12 && px < r.right + 12) return false; } return true; };
    const fits = () => { camera.updateMatrixWorld(); const a = ext(all);
      if (upright) return a.x0 >= -0.985 && a.x1 <= 0.985 && a.y1 - a.y0 <= top - bot;
      return a.x0 >= -0.97 && a.x1 <= 0.97 && a.y1 - a.y0 <= top - bot && clear((top + bot) / 2 - (a.y0 + a.y1) / 2); };
    let lo = 200, hi = 40000; for (let i = 0; i < 40; i++) { const d = (lo + hi) / 2; camera.position.copy(look).addScaledVector(dir, d); camera.lookAt(look); if (fits()) hi = d; else lo = d; }
    camera.position.copy(look).addScaledVector(dir, hi); camera.lookAt(look); cam0.copy(camera.position); camera.near = Math.max(10, hi * 0.3); camera.far = hi * 3; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const e = ext(all); camera.setViewOffset(W, H, 0, Math.round(((top + bot) / 2 - (e.y0 + e.y1) / 2) * H / 2), W, H); camera.updateProjectionMatrix();   // a lens shift centres it in the band
  }
  function toScreen(x, y, h = 0) { fit(); V.set(X(x), h, Z(y)).project(camera); return { x: (V.x + 1) / 2 * W, y: (1 - V.y) / 2 * H }; }

  // ---------- a frame ----------
  function render(dt, shake) {
    fit(); const t = S.t, menu = S.state === "menu";
    if (S.fieldKey() !== fkey) paint();
    camera.position.copy(cam0); if (shake) { camera.position.x -= shake.sx * 0.9; camera.position.z -= shake.sy * 0.9; }
    // bumpers, slings, flippers, targets
    for (const o of bumpers) { const f = o.B.flash; o.ringM.color.copy(o.nbase).multiplyScalar(1.2 + f * 1.8); o.bodyM.emissiveIntensity = 0.75 + f * 1.6; o.capM.emissiveIntensity = 0.4 + f * 1.8;
      o.kick.position.y = 14 - f * 6; o.cap.position.y = 16 - f * 2.5; o.labelM.color.setScalar(f > 0.3 ? 0.14 : 1); o.pool.material.opacity = 0.35 + f * 0.65; }
    for (const o of slings) { const f = o.sl.flash; o.faceM.color.copy(o.base).multiplyScalar(1.1 + f * 1.6); o.pool.material.opacity = f * 0.8; }
    for (const o of flippers) { o.g.rotation.y = -o.f.ang; o.shadow.rotation.y = -o.f.ang; o.shadow.position.copy(V3(o.f.px + 10 * SHX, o.f.py + 10 * SHY, 0.35)); }
    for (const o of targets) { const d = o.d, k = d.drop; o.m.visible = k < 0.98; o.m.position.y = 7 - k * 15; o.top.emissiveIntensity = 0.9 + d.flash * 1.3; }
    // the plunger: drawn back by the pull, kicking forward at a launch
    const tipY = PL.y + S.pull * 40 - S.plungeAnim * 10 * Math.sin(S.plungeAnim * 9);
    const rdy = S.state === "play" && S.ready; plTipM.color.copy(neonC(CY, rdy ? 0.75 + 0.35 * Math.sin(t * 6) : 0.75));
    plTip.position.copy(V3(pcx, tipY + 4, 9)); plRod.position.copy(V3(pcx, (tipY + 1130) / 2, 9)); plRod.scale.z = Math.max(1, 1130 - tipY);
    spring.position.copy(V3(pcx, tipY + 12, 9)); spring.scale.z = Math.max(4, 1108 - tipY - 12) / SPL;
    spin.rotation.x = SP.a;
    // the saucers, the standups, the reels, the flashers, the skyline
    for (const o of saucers) if (o.lid) { const open = S.lockLit || !!o.H.ball || o.H.kick > 0; o.k += ((open ? 0 : 1) - o.k) * Math.min(1, dt * 9); o.lid.visible = o.k > 0.03; o.lid.scale.set(o.k, 1, o.k); }
    for (const o of cabs) { const T = o.T; o.body.rotation.x = -T.wob * Math.sin(t * 55) * 0.24; o.face.emissiveIntensity = (T.lit ? 1.2 : 0.4) + T.flash * 1.2; }
    for (let i = 0; i < 3; i++) drums[i].rotation.x = TAU * (S.slot.pos[i] + 0.5) / RN - Math.PI / 2;
    { const w = S.slot.win, k = w > 0 ? (Math.sin(t * 20) > 0 ? 1 : 0.4) * Math.min(1, w * 2) : 0; frameM.color.copy(neonC(k > 0 ? S.slot.wc : GOLD, 0.9 + 1.4 * k)); }
    let fmax = 0, fbest = null;
    for (const o of flashers) { const f = o.f, v = f.v, c = f.cc || f.c; o.dm.emissiveIntensity = 0.25 + v * 3.2; o.glow.material.color.copy(neonC(c, 1.2)); o.glow.material.opacity = Math.min(1, v * 0.95); o.glow.scale.setScalar(30 + 110 * v); o.glow.visible = v > 0.02; if (v > fmax) { fmax = v; fbest = o; } }
    flashF.intensity = fmax * 5; if (fbest) { flashF.color.copy(lin(fbest.f.cc || fbest.f.c)); flashF.position.copy(V3(fbest.f.x, fbest.f.y, fbest.h + 40)); }
    mastLights.forEach((sp, i) => { sp.material.opacity = Math.sin(t * TAU * 0.8 + i * 1.7) > 0.2 ? 1 : 0.12; });
    // City Hall: the beacon when it starts City Fever or pays the super jackpot; the light running up the subway while it holds a ball
    beacon.visible = !menu && (S.feverReady || S.superLit); if (beacon.visible) { beacon.material.uniforms.s.value = 0.3 + 0.18 * Math.sin(t * 6); beacon.material.uniforms.col.value.set(S.superLit ? 0xffffff : 0xffd23f); }
    let holding = null; for (const b of S.balls) if (b.mode === "hold" && b.hole === "hall") holding = b;
    subway.visible = !!holding && holding.holdT > 0.25;
    if (subway.visible) { const u = Math.min(1, (holding.holdT - 0.25) / (holding.holdFor - 0.25)); subway.position.copy(V3(S.HALL.x, S.HALL.y + (S.HALL.ey - S.HALL.y) * u, 6)); }
    // ramps: lit districts light their rails and lane marks; traffic runs both ways
    for (const o of ramps) { const P = o.P, lit = o.d.lit; o.railM.color.copy(o.base).multiplyScalar(lit ? 1.45 : 0.85); o.deckM.uniforms.uT.value = t; o.deckM.uniforms.uLit.value = lit ? 1 : 0;
      for (let i = 0; i < 10; i++) { const head = i < 5, s = head ? (t * 110 + i * P.len / 5) % P.len : P.len - ((t * 95 + (i - 5) * P.len / 5 + 40) % P.len), j = Math.min(P.n - 1, Math.round(s / P.step)), side = head ? 7 : -7;
        o.tp.set([X(P.x[j] + P.ty[j] * side), o.hh(j) + 4, Z(P.y[j] - P.tx[j] * side)], i * 3); }
      o.tg.attributes.position.needsUpdate = true; }
    // lamps
    const list = S.lampList(), seen = new Set();
    let ci = 0; const cc = new THREE.Color();
    list.forEach((l, idx) => { const on = menu ? 0.5 + 0.5 * Math.sin(t * 5 - idx * 0.55) : l.on;
      if (l.k === "chase") { if (ci < NCH) { cc.copy(neonC(l.c, 0.14 + 1.35 * on)); chC.set([cc.r, cc.g, cc.b], ci * 3); ci++; } return; }
      const o = lampMesh(l); seen.add(o); o.m.visible = true; o.m.material.color.copy(neonC(l.c, 0.14 + 1.35 * on)); });
    chG.attributes.color.needsUpdate = true; chM.size = 11 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));   // in table units, whatever the lens
    for (const o of lamps.values()) if (!seen.has(o)) o.m.visible = false;
    // balls, their shadows and trails
    let nt = 0, bi = 0;
    for (const b of S.balls) { if (bi >= balls.length) break; const o = balls[bi];
      if (b.mode === "hold" && b.hole !== "hall") { const k = b.parked ? Math.min(1, Math.max(0, (b.holdT - 0.5) / 0.6)) : 0; o.m.visible = true; o.glow.visible = o.sh.visible = false; o.m.scale.setScalar(1); o.m.position.copy(V3(b.x, b.y, BR - 7 - 24 * k)); bi++; continue; }
      if (b.mode === "hold") { if (b.holdT < 0.3) { const k = 1 - b.holdT / 0.3; o.m.visible = o.glow.visible = true; o.sh.visible = false; o.m.position.copy(V3(b.x, b.y, BR * k - BR * (1 - k))); o.m.scale.setScalar(Math.max(0.05, k)); o.glow.position.copy(o.m.position); bi++; } continue; }
      const h = b.h || 0, dn = sink(b); o.m.visible = true; o.m.scale.setScalar(1); o.glow.visible = o.sh.visible = dn < 4;
      o.m.position.copy(V3(b.x, b.y, h + BR - dn)); o.glow.position.copy(o.m.position); o.sh.position.copy(V3(b.x + (h + 8) * SHX, b.y + (h + 8) * SHY, 0.4));
      b.trail.forEach(([x, y, hh], j) => { if (nt >= TRN || dn > 0) return; const a = (j + 1) / b.trail.length * 0.8; trP.set([X(x), hh + BR, Z(y)], nt * 3); trC.set([0.45 * a, 0.55 * a, 1.1 * a], nt * 3); nt++; });
      bi++; }
    for (let i = bi; i < balls.length; i++) { const o = balls[i]; o.m.visible = o.glow.visible = o.sh.visible = false; }
    trG.setDrawRange(0, nt); trG.attributes.position.needsUpdate = true; trG.attributes.color.needsUpdate = true;
    // sparks and rings
    let np = 0; for (const p of S.fx) { if (np >= MAXP) break; const a = p.life / p.max; pP.set([X(p.x), 10 + (1 - a) * 16, Z(p.y)], np * 3); pC.set([p.c[0] / 255 * 2.2 * a, p.c[1] / 255 * 2.2 * a, p.c[2] / 255 * 2.2 * a], np * 3); np++; }
    pG.setDrawRange(0, np); pG.attributes.position.needsUpdate = true; pG.attributes.color.needsUpdate = true;
    let nr = 0; for (const r of S.rings) { if (nr >= ringPool.length) break; const m = ringPool[nr++], a = r.life / r.max; m.visible = true; m.position.copy(V3(r.x, r.y, 3)); m.scale.setScalar(Math.max(1, r.r1 + (r.r0 - r.r1) * a)); m.material.color.copy(neonC(r.c, 1.3)); m.material.opacity = a; }
    for (let i = nr; i < ringPool.length; i++) ringPool[i].visible = false;
    flashL.intensity = (S.flash || 0) * 5; post.bloom.strength = 0.44 + (S.flash || 0) * 0.6 + (S.fever ? 0.1 : 0);
    post.render(dt);
  }
  return { ok: true, render, toScreen, info: renderer.info };
}
