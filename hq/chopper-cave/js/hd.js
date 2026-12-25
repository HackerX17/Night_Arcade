// Chopper Cave in 3D: the same cave in real 3D, as loud and colourful as the Original. Rock walls with depth (Poly Haven rock,
// CC0) carved with the level's neon grid, thick glowing edges and pillar outlines that pulse with the beat, a deep cavern sky
// in the colour scheme (gradient, haze, drifting grid, stars, slow clouds), a lightning storm in the deep whose bolts light up
// the rock, electric arcs crackling between the crystals, a thunder strike at every new colour zone and a burst when you crash,
// speed streaks, floating embers, a camera that leans with the helicopter, a modelled helicopter with a turning rotor and a
// searchlight, 3D power-ups and portals, the shield bubble, sparks, bloom and a film grade. Hyperspace keeps its own look.
// Loaded only when the graphics switch is on 3D. Players who ask for reduced motion get no shake and soft, slow light.
import * as THREE from "three";
import * as K from "../../kit/na3d.js";

const U = 1 / 40;
// glowing lines (wall edges, pillar outlines, lightning, speed streaks): flat ribbons facing the camera, a hot core and a soft halo
const RIB_VS = `attribute float aSide, aHot; attribute vec3 aCol; varying float vS, vH; varying vec3 vC;
  void main(){ vS = aSide; vH = aHot; vC = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIB_FS = `varying float vS, vH; varying vec3 vC;
  void main(){ float s = abs(vS), core = 1.0 - smoothstep(0.08, 0.24, s), halo = exp(-s * s * 5.0) * (1.0 - s) * 0.5;
    gl_FragColor = vec4(vC * (core * 1.15 + halo) + vec3(dot(vC, vec3(0.3, 0.45, 0.25))) * core * vH, 1.0); }`;
// the cavern beyond the tunnel: the Original's backdrop (gradient, haze right of centre, drifting grid, twinkling stars) plus
// slow clouds in the scheme's colours that light up around a bolt
const SKY_VS = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `uniform vec3 uS0, uS1, uS2, uA, uB, uBoltCol; uniform float uT, uScroll, uGrid, uFlash, uCheap, uGain; uniform vec4 uBolt; uniform sampler2D uNeb;
  varying vec2 vP;
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec2 p = vP; float v = clamp(p.y / 7.5, -1.0, 1.0);
    vec3 col = mix(uS0, uS1, 0.5 + 0.3 * (1.0 - v * v));
    vec2 tq = vec2(p.x + uScroll * 0.12 + uT * 0.05, p.y) / vec2(40.0, 20.0);
    float n1 = texture2D(uNeb, tq).r, n2 = uCheap > 0.5 ? n1 : texture2D(uNeb, tq * 1.73 + vec2(0.31 - uT * 0.0025, 0.17)).g;
    float cl = smoothstep(0.32, 0.95, n1 * 0.62 + n2 * 0.38);
    col += uS2 * cl * 0.13 * (0.55 + 0.45 * (1.0 - abs(v))) + uB * smoothstep(0.62, 1.0, n2) * 0.07;
    vec2 hz = p - vec2(2.6, 0.0); col += uS2 * exp(-dot(hz, hz) / 70.0) * 0.14;
    vec2 gq = vec2(p.x + uScroll * 0.46, p.y + 0.75) / 1.5, gd = (0.5 - abs(fract(gq) - 0.5)) / fwidth(gq);
    col += uA * (1.0 - clamp(min(gd.x, gd.y) - 0.3, 0.0, 1.0)) * uGrid;
    vec2 sp = (p + vec2(uScroll * 0.08, 0.0)) * 1.6, si = floor(sp); float sr = hsh(si);
    vec2 so = vec2(hsh(si + 1.7), hsh(si + 9.2)) * 0.6 + 0.2; float sd = length(fract(sp) - so) / (fwidth(sp.x) * 1.3 + 1e-4);
    col += vec3(0.85, 0.9, 1.0) * step(0.92, sr) * (0.25 + 0.55 * abs(sin(uT * 1.3 + sr * 60.0))) * (1.0 - smoothstep(0.6, 1.5, sd));
    vec2 bd = p - uBolt.xy; col += uBoltCol * uBolt.z * exp(-dot(bd, bd) / (uBolt.w * uBolt.w)) * (0.15 + 0.9 * cl);
    gl_FragColor = vec4(col * uGain * (1.0 + uFlash), 1.0); }`;
// thin anti-aliased lines at whole numbers of v (about a pixel and a half wide, whatever the distance)
const LINE_GLSL = `float naLine(float v, float w){ float d = 0.5 - abs(fract(v) - 0.5); return 1.0 - clamp(d / max(fwidth(v), 1e-5) - w, 0.0, 1.0); }`;

// a seamless cloud texture (two layers of value noise), made once
function nebulaTexture() {
  const w = 256, h = 128, d = new Uint8Array(w * h * 4);
  const hash = (i, j, o) => { let x = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(o, 1442695041); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, px, py, o) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i1 = (ix + 1) % px, j1 = (iy + 1) % py, a = hash(ix % px, iy % py, o), b = hash(i1, iy % py, o), c = hash(ix % px, j1, o), e = hash(i1, j1, o);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    for (let ch = 0; ch < 2; ch++) { let s = 0, amp = 0.5, norm = 0;
      for (let o = 0; o < 5; o++) { const f = 1 << o; s += vn((x / w) * 6 * f, (y / h) * 3 * f, 6 * f, 3 * f, o + ch * 7) * amp; norm += amp; amp *= 0.5; }
      d[i + ch] = Math.max(0, Math.min(255, Math.round(((s / norm - 0.5) * 2.2 + 0.5) * 255))); }
    d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function attach(S) {
  const VW = S.VW, VH = S.VH, COL = S.COL, q = K.tier(), CALM = !!window.ARCADE_CALM;
  let seed = 90210; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };   // own random numbers, so the game's never shift
  const renderer = new THREE.WebGLRenderer({ antialias: q !== "low", powerPreference: "high-performance" });
  if (!K.can3D(renderer)) throw new Error("3D mode needs WebGL 2");
  const cv = renderer.domElement; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  S.cvs.parentNode.insertBefore(cv, S.cvs);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05010c); scene.fog = new THREE.FogExp2(0x07020f, 0.022);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 200);
  scene.environment = K.cityEnv(renderer, { sky: [0.02, 0.01, 0.06], horizon: [0.2, 0.08, 0.35], windows: 0.3 });
  const hemi = new THREE.HemisphereLight(0x8a6ad0, 0x201030, 0.45); scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xb0a0ff, 0.55); fill.position.set(-4, 3, 10); scene.add(fill);
  const X = (x) => (x - VW / 2) * U, Y = (y) => (VH / 2 - y) * U, col3 = (c, k = 1) => new THREE.Color(c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k);
  const lin = (c, o) => o.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
  // the scheme's colours in linear light, refreshed every frame as the cave melts from one scheme into the next
  const cA = new THREE.Color(), cB = new THREE.Color(), cS0 = new THREE.Color(), cS1 = new THREE.Color(), cS2 = new THREE.Color(), cC0 = new THREE.Color(), cC1 = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);

  // the cavern sky behind everything
  const skyU = { uS0: { value: cS0 }, uS1: { value: cS1 }, uS2: { value: cS2 }, uA: { value: cA }, uB: { value: cB }, uBoltCol: { value: new THREE.Color() }, uBolt: { value: new THREE.Vector4(0, 0, 0, 1) },
    uT: { value: 0 }, uScroll: { value: 0 }, uGrid: { value: 0.1 }, uFlash: { value: 0 }, uCheap: { value: 0 }, uGain: { value: 1.2 }, uNeb: { value: nebulaTexture() } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(160, 90), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, depthWrite: false }));
  sky.position.z = -7.4; sky.renderOrder = -1; scene.add(sky);

  // rock: ceiling and floor as surfaces running back into the dark (their front edge is exactly the game's wall), with the
  // Original's neon grid cut into it: lines across the rock face and a perspective grid on the rock running back
  const rock = K.pbr("rock_face", { repeat: [1, 1], color: 0x8a7f9a, roughness: 1 }); rock.side = THREE.DoubleSide;
  const gridU = { uGridCol: { value: new THREE.Color() }, uAnchor: { value: 0 } }, stripeU = { uStripeCol: { value: new THREE.Color() } };
  const withWorldPos = (sh) => { sh.vertexShader = "varying vec3 vWp;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;"); };
  rock.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, gridU); withWorldPos(sh);
    sh.fragmentShader = "varying vec3 vWp; uniform vec3 uGridCol; uniform float uAnchor;\n" + LINE_GLSL + "\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float gx = naLine((vWp.x + uAnchor) / 1.2, 0.35), gy = vWp.z > 0.02 ? naLine(vWp.y / 0.3, 0.2) : naLine(vWp.z / 0.7, 0.35);
        totalEmissiveRadiance += uGridCol * max(gx, gy * 0.75) * exp(min(vWp.z, 0.0) * 0.3); }`); };
  // HIST columns that already scrolled off the left are kept, so screens wider than the game see real rock past its edge
  const ND = 9, Z = [0.9, 0.0, -0.4, -1.0, -1.8, -2.8, -4.0, -5.4, -7.0], HIST = 12, NCOL = HIST + 80, hist = [];
  let prevFirst = null, prevCols = [];
  const surf = (top) => { const n = NCOL * 2 * ND, geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const idx = []; for (let c = 0; c < NCOL * 2 - 1; c++) for (let j = 0; j < ND - 1; j++) { const a = c * ND + j, b = (c + 1) * ND + j; top ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); }
    geo.setIndex(idx); const m = new THREE.Mesh(geo, rock); m.frustumCulled = false; scene.add(m); return m; };
  const ceil = surf(true), flo = surf(false);
  const rough = (x, z) => 0.18 * Math.sin(x * 1.7 + z * 0.9) + 0.1 * Math.sin(x * 3.1 - z * 2.3) + 0.06 * Math.sin(x * 5.3 + z * 4.1) + 0.14 * Math.sin(z * 0.8 + x * 0.3);
  // pillars: rock with the Original's glowing stripes; their outline is drawn as a neon ribbon
  const pillarMat = K.pbr("rock_face", { repeat: [0.5, 1], color: 0x6a5f7a }), pillarEdge = new THREE.LineBasicMaterial({ color: 0xffffff });
  pillarMat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, stripeU); withWorldPos(sh);
    sh.fragmentShader = "varying vec3 vWp; uniform vec3 uStripeCol;\n" + LINE_GLSL + "\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += uStripeCol * naLine(vWp.y / 0.2, 0.3);"); };
  const pillars = [];
  // neon crystals growing out of the rock, anchored to the cave as it scrolls
  const crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.12, metalness: 0.1, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.0 }), 90);
  crystals.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )\n totalEmissiveRadiance = vColor * 1.4;\n #endif"); };
  crystals.frustumCulled = false; scene.add(crystals);
  const cry = [], cvis = [], lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 9, 2); scene.add(l); return l; });
  let cryNext = 0;
  // the helicopter, built to the Original's drawing (in its pixels, y up). It is drawn after the tone mapping, in a scene of its own,
  // so it keeps the Original's exact, saturated colours (tone mapping turns bright sky blue lavender): a bright blue body shading
  // lighter on top with a cyan neon edge, a glowing cockpit, a dark-blue tail boom and bright fin, pale skids, a white rotor sweep
  const heli = new THREE.Group(); scene.add(heli);   // in the cave: the searchlight and the light the craft throws on the rock
  const hOver = new THREE.Scene(), HO = new THREE.Group(); hOver.add(HO);
  const H = new THREE.Group(); H.scale.setScalar(U); HO.add(H); const hk = U * 5;   // hk: the old model's scale, for the searchlight's placement
  const f3 = (v) => v.toFixed(3), sRGB = (hex) => { const o = new THREE.Color(hex).getRGB({}, THREE.SRGBColorSpace); return new THREE.Color().setRGB(o.r, o.g, o.b); };   // display values, for materials drawn after tone mapping
  const PAINT_VS = `varying vec3 vN, vV, vC; varying vec2 vP;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position.xy;
      #ifdef USE_COLOR
      vC = color;
      #else
      vC = vec3(1.0);
      #endif
      gl_Position = projectionMatrix * mv; }`;
  const ENC = "vec3 enc(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }\n const vec3 KEY = vec3(-0.36, 0.84, 0.41);";
  // the craft's paint: its colours (per vertex, so a part can shade from top to bottom), a soft key light from above, a glint and a neon edge
  const paint = ({ rim = 0xffffff, rimK = 0, shadeK = 0.34, spec = 0.16 } = {}) => new THREE.ShaderMaterial({ vertexColors: true, uniforms: { uRim: { value: new THREE.Color(rim) } }, vertexShader: PAINT_VS,
    fragmentShader: `uniform vec3 uRim; varying vec3 vN, vV, vC; varying vec2 vP; ${ENC}
      void main(){ vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n; vec3 L = normalize(KEY);
        vec3 c = vC * (1.0 - ${f3(shadeK)} + ${f3(shadeK * 1.2)} * (0.5 + 0.5 * dot(n, L)));
        c += vec3(0.8, 0.93, 1.0) * pow(max(dot(n, normalize(L + v)), 0.0), 40.0) * ${f3(spec)};
        c = mix(c, uRim, smoothstep(0.4, 0.58, 1.0 - abs(dot(n, v))) * ${f3(rimK)});
        gl_FragColor = vec4(enc(c), 1.0); }` });
  const C0h = new THREE.Color(), RIM = 0x9fe8ff;
  // vertex colours shading from top to bottom, blended as the Original's canvas blends them (in display colour)
  const shade = (g, topC, botC = topC) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), a = sRGB(topC), b = sRGB(botC); g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
    for (let i = 0; i < p.count; i++) { const k = (p.getY(i) - y0) / Math.max(1e-6, y1 - y0); C0h.setRGB(b.r + (a.r - b.r) * k, b.g + (a.g - b.g) * k, b.b + (a.b - b.b) * k, THREE.SRGBColorSpace); c[i * 3] = C0h.r; c[i * 3 + 1] = C0h.g; c[i * 3 + 2] = C0h.b; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; };
  // the soft glow around the whole craft, as the Original draws it: under everything, added to what is behind
  const radCv = document.createElement("canvas"); radCv.width = radCv.height = 64; { const g = radCv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "#fff"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const linTex = new THREE.CanvasTexture(radCv);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: linTex, color: new THREE.Color().setRGB(80 / 255 * 0.35, 190 / 255 * 0.35, 0.35), transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  aura.scale.setScalar(80); aura.renderOrder = -1; H.add(aura);
  // tail boom, fin and tail rotor (a blade turning edge-on to us, as the Original's flickering bar)
  const boomG = shade(new THREE.CylinderGeometry(1.7, 2.3, 22, 18), 0x2c66e0, 0x1a45b4); boomG.rotateZ(Math.PI / 2);
  const boom = new THREE.Mesh(boomG, paint({ rim: 0x5fb0ff, rimK: 0.45 })); boom.position.set(-19, 0.2, 0); H.add(boom);
  const finShape = new THREE.Shape(); finShape.moveTo(-0.5, 0); finShape.lineTo(-4.5, 8); finShape.lineTo(-1.6, 8); finShape.lineTo(3, 0); finShape.closePath();
  const finG = new THREE.ExtrudeGeometry(finShape, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 2 }); finG.translate(0, 0, -0.8);
  const fin = new THREE.Mesh(shade(finG, 0x3a97ff, 0x2580f2), paint({ rim: RIM, rimK: 0.35 })); fin.position.set(-29.5, 1.6, 0); H.add(fin);
  const trot = new THREE.Mesh(shade(new THREE.BoxGeometry(2.4, 13, 1), 0xcfe8ff), paint({ shadeK: 0.15, spec: 0 })); trot.position.set(-32.2, 0.4, 1.6); H.add(trot);
  { const d = new THREE.Mesh(new THREE.CircleGeometry(6.6, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.81 * 0.16, 0.91 * 0.16, 0.16), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); d.position.set(-32.2, 0.4, 1.5); H.add(d); }   // its blur
  // body: the Original's gradient (#5fb0ff on top to #1d4fc4 below) with its #9fe8ff edge
  const body = new THREE.Mesh(shade(new THREE.SphereGeometry(1, 44, 28).scale(16, 8, 7.5), 0x5fb0ff, 0x1d4fc4), paint({ rim: RIM, rimK: 0.95 })); body.position.set(2, 0, 0); H.add(body);
  // the glowing cockpit: the Original's ellipse, painted on a shell just outside the body (seen from the side it is exactly that
  // ellipse), pale cyan glass with a cyan glow spilling onto the paint around it
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 32).scale(16.6, 8.5, 7.9).translate(2, 0, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { uGlass: { value: new THREE.Color(0xbff4ff) }, uGlow: { value: new THREE.Color(0x00e5ff) } }, vertexShader: PAINT_VS,
    fragmentShader: `uniform vec3 uGlass, uGlow; varying vec3 vN, vV, vC; varying vec2 vP; ${ENC}
      void main(){ vec2 d = vP - vec2(9.0, 2.0); float lx = (d.x * 0.9801 - d.y * 0.1987) / 7.0, ly = (d.x * 0.1987 + d.y * 0.9801) / 5.0, r = sqrt(lx * lx + ly * ly);
        float w = fwidth(r) * 0.8 + 1e-4, inside = 1.0 - smoothstep(1.0 - w, 1.0 + w, r), halo = (1.0 - smoothstep(1.0, 1.55, r)) * 0.55;
        if (inside + halo <= 0.002) discard;
        vec3 n = normalize(vN), v = normalize(vV), L = normalize(KEY);
        vec3 glass = mix(uGlass, mix(uGlass, uGlow, 0.45), smoothstep(0.6, 1.0, r)) + vec3(1.0) * pow(max(dot(n, normalize(L + v)), 0.0), 70.0) * 0.5;
        vec3 c = mix(uGlow, glass, inside); float a = max(inside, halo);
        gl_FragColor = vec4(enc(c), a); }` }));
  canopy.renderOrder = 2; H.add(canopy);
  // skids, the rotor mast and the main rotor: two pale blades and the glowing sweep they leave
  const pale = paint({ shadeK: 0.3, spec: 0.3 });
  for (const z of [-4, 4]) { const sk = new THREE.Mesh(shade(new THREE.CylinderGeometry(1, 1, 24, 10), 0x9fb4d6), pale); sk.rotation.z = Math.PI / 2; sk.position.set(2, -11, z); H.add(sk);
    for (const x of [-5, 9]) { const st = new THREE.Mesh(shade(new THREE.CylinderGeometry(0.75, 0.75, 4, 8), 0x9fb4d6), pale); st.position.set(x, -8.6, z); H.add(st); } }
  const mast = new THREE.Mesh(shade(new THREE.CylinderGeometry(1, 1.2, 5, 12), 0xe8f6ff), paint({ shadeK: 0.25, spec: 0.3 })); mast.position.set(-0.5, 9.8, 0); H.add(mast);
  const sweep = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: linTex, color: new THREE.Color().setRGB(160 / 255 * 0.5, 230 / 255 * 0.5, 0.5), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  sweep.position.set(-0.5, 12, 0); sweep.renderOrder = 3; H.add(sweep);   // the blur the blades leave: as wide as they reach across
  const blades = new THREE.Group(); blades.position.set(-0.5, 12, 0); H.add(blades);
  const bladeMat = paint({ shadeK: 0.12, spec: 0.2 });
  for (const a of [0, Math.PI]) { const b = new THREE.Mesh(shade(new THREE.BoxGeometry(26, 2, 2.8), 0xf0faff), bladeMat); b.position.set(Math.cos(a) * 13, 0, Math.sin(a) * 13); b.rotation.y = -a; blades.add(b); }
  // the blinking tail light, with its red glow
  const navL = new THREE.Group(); navL.position.set(-33, 8, 0); H.add(navL);
  navL.add(new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), new THREE.MeshBasicMaterial({ color: sRGB(0xff2e4d) })));
  { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: linTex, color: new THREE.Color().setRGB(0.6, 0.11, 0.18), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.scale.setScalar(16); navL.add(g); }
  const search = new THREE.SpotLight(0xdff2ff, 16, 9, 0.38, 0.55, 2); search.position.set(1.6 * hk, -0.3 * hk, 0); search.target.position.set(4, -1.2, 0); heli.add(search, search.target);
  const beam = K.beam(0xdff2ff, 2.2, 0.55, 0.025); beam.position.set(1.7 * hk, -0.35 * hk, 0); beam.rotation.z = Math.PI / 2 + 0.3; heli.add(beam);
  const heliGlow = new THREE.PointLight(0x50beff, 1.2, 3, 2); heliGlow.position.set(0, 0.2, 0.6); heli.add(heliGlow);
  const shieldMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 } },
    vertexShader: "varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float uA; varying vec3 vN, vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(vec3(0.0, 0.9, 1.0) * (0.08 + f * 1.4) * uA, 1.0); }" });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), shieldMat); shield.scale.set(36 * U, 22 * U, 22 * U); scene.add(shield);
  // power-ups: a glowing hexagon with its icon; portals: a swirling gate
  const pickPool = {}, pickUsed = {}, iconTex = {};
  // glows from pickups: a fixed set of lights made at the start and never hidden (dark when unused)
  const pickL = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 2.5, 2); scene.add(l); return l; });
  const icon = (type) => iconTex[type] || (iconTex[type] = (() => { const cvx = document.createElement("canvas"); cvx.width = cvx.height = 64; const g = cvx.getContext("2d"); g.strokeStyle = g.fillStyle = "#fff"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); const x = 32, y = 32;
    if (type === "shield") { g.moveTo(x, y - 14); g.lineTo(x + 12, y - 9); g.lineTo(x + 10, y + 4); g.quadraticCurveTo(x + 6, y + 12, x, y + 16); g.quadraticCurveTo(x - 6, y + 12, x - 10, y + 4); g.lineTo(x - 12, y - 9); g.closePath(); }
    else if (type === "wide") { g.moveTo(x, y - 16); g.lineTo(x, y + 16); g.moveTo(x - 8, y - 8); g.lineTo(x, y - 16); g.lineTo(x + 8, y - 8); g.moveTo(x - 8, y + 8); g.lineTo(x, y + 16); g.lineTo(x + 8, y + 8); }
    else { g.arc(x, y, 14, 0, Math.PI * 2); g.moveTo(x, y); g.lineTo(x, y - 10); g.moveTo(x, y); g.lineTo(x + 8, y + 2); }
    g.stroke(); const t = new THREE.CanvasTexture(cvx); t.colorSpace = THREE.SRGBColorSpace; return t; })());
  const swirlMat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { uT: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uT; varying vec2 vUv; void main(){ float r = length(vUv) * 2.0, a = atan(vUv.y, vUv.x); float s = 0.5 + 0.5 * sin(a * 5.0 - r * 14.0 + uT * 4.0); vec3 c = mix(vec3(0.0, 0.9, 1.0), vec3(1.0, 0.2, 0.9), s) * (1.0 - r) * 1.7; gl_FragColor = vec4(c * step(r, 1.0), 1.0); }" });
  const takePick = (type) => { const pool = pickPool[type] || (pickPool[type] = []), u = pickUsed[type] || 0; let g = pool[u];
    if (!g) { const c = S.PICK[type].col; g = new THREE.Group();
      if (type === "portal") { g.add(new THREE.Mesh(new THREE.TorusGeometry(17 * U, 0.04, 10, 60), new THREE.MeshBasicMaterial({ color: col3(c, 2.6) }))); g.add(new THREE.Mesh(new THREE.CircleGeometry(16 * U, 48), swirlMat)); }
      else { const hex = new THREE.Mesh(new THREE.TorusGeometry(15 * U, 0.035, 8, 6), new THREE.MeshBasicMaterial({ color: col3(c, 2.6) })); hex.name = "hex"; g.add(hex);
        const core = new THREE.Mesh(new THREE.SphereGeometry(9 * U, 20, 14), new THREE.MeshPhysicalMaterial({ color: col3(c, 0.4), emissive: col3(c), emissiveIntensity: 0.5, roughness: 0.1, clearcoat: 1 })); g.add(core);
        const ic = new THREE.Sprite(new THREE.SpriteMaterial({ map: icon(type), transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) })); ic.scale.setScalar(0.42); ic.position.z = 0.25; g.add(ic); }
      g.userData.col = c; scene.add(g); pool[u] = g; }
    pickUsed[type] = u + 1; g.visible = true; return g; };
  // trail, sparks and embers: soft glowing points
  const MAXG = 900, gPos = new Float32Array(MAXG * 3), gCol = new Float32Array(MAXG * 3), gSize = new Float32Array(MAXG), gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3)); gGeo.setAttribute("color", new THREE.BufferAttribute(gCol, 3)); gGeo.setAttribute("size", new THREE.BufferAttribute(gSize, 1));
  const gMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTex: { value: K.softTexture() }, uScale: { value: 400 } },
    vertexShader: "attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform sampler2D uTex; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(uTex, gl_PointCoord).a, 1.0); }" });
  const glows = new THREE.Points(gGeo, gMat); glows.frustumCulled = false; scene.add(glows);
  // the glowing ribbons: one set drawn over the rock (edges, outlines), one that the rock can hide (lightning, streaks)
  const ribbons = (max, depthTest, into = scene) => {
    const pos = new Float32Array(max * 6), side = new Float32Array(max * 2), hot = new Float32Array(max * 2), col = new Float32Array(max * 6), idx = new Uint16Array(max * 6), geo = new THREE.BufferGeometry();
    const at = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", at(pos, 3)); geo.setAttribute("aSide", at(side, 1)); geo.setAttribute("aHot", at(hot, 1)); geo.setAttribute("aCol", at(col, 3)); geo.setIndex(at(idx, 1));
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    mesh.frustumCulled = false; mesh.renderOrder = depthTest ? 3 : 9; into.add(mesh);
    let np = 0, ni = 0;
    return {
      begin() { np = 0; ni = 0; },
      // a line through n points (x, y, z in P), half-width w, colour already scaled by brightness, h = how white the core runs;
      // closed joins the last point to the first; fade 1 brightens from the first point to the last, -1 dims toward the last;
      // pc, if given, holds a colour per point (r, g, b) instead of one for the whole line
      line(P, n, w, r, g, b, h = 0.25, closed = false, fade = 0, pc = null) {
        const m = closed ? n + 1 : n; if (n < 2 || np + m > max) return;
        for (let i = 0; i < m; i++) {
          const c = i % n, x = P[c * 3], y = P[c * 3 + 1], z = P[c * 3 + 2], hasP = closed || i > 0, hasN = closed || i < m - 1;
          let ax = 0, ay = 0, bx = 0, by = 0;
          if (hasP) { const j = closed ? (c - 1 + n) % n : i - 1; ax = x - P[j * 3]; ay = y - P[j * 3 + 1]; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; }
          if (hasN) { const j = closed ? (c + 1) % n : i + 1; bx = P[j * 3] - x; by = P[j * 3 + 1] - y; const l = Math.hypot(bx, by) || 1; bx /= l; by /= l; }
          if (!hasP) { ax = bx; ay = by; } if (!hasN) { bx = ax; by = ay; }
          let mx = -(ay + by), my = ax + bx, ml = Math.hypot(mx, my); if (ml < 1e-3) { mx = -ay; my = ax; ml = 1; }
          mx /= ml; my /= ml; const k = w / Math.max(0.4, -mx * ay + my * ax), a = fade > 0 ? i / (m - 1) : fade < 0 ? 1 - i / (m - 1) : 1, v = (np + i) * 2;
          pos[v * 3] = x + mx * k; pos[v * 3 + 1] = y + my * k; pos[v * 3 + 2] = z; pos[v * 3 + 3] = x - mx * k; pos[v * 3 + 4] = y - my * k; pos[v * 3 + 5] = z;
          side[v] = 1; side[v + 1] = -1; hot[v] = hot[v + 1] = h;
          const cr = pc ? pc[c * 3] : r, cg = pc ? pc[c * 3 + 1] : g, cb = pc ? pc[c * 3 + 2] : b;
          col[v * 3] = col[v * 3 + 3] = cr * a; col[v * 3 + 1] = col[v * 3 + 4] = cg * a; col[v * 3 + 2] = col[v * 3 + 5] = cb * a;
        }
        for (let i = 0; i < m - 1; i++) { const a = (np + i) * 2; idx[ni++] = a; idx[ni++] = a + 1; idx[ni++] = a + 2; idx[ni++] = a + 1; idx[ni++] = a + 3; idx[ni++] = a + 2; }
        np += m;
      },
      end() { geo.setDrawRange(0, ni); for (const k of ["position", "aSide", "aHot", "aCol"]) geo.attributes[k].needsUpdate = true; geo.index.needsUpdate = true; },
    };
  };
  const front = ribbons(900, false), deep = ribbons(1600, true);
  const EP = new Float32Array(200 * 3), PP = new Float32Array(12), BP = new Float32Array(20 * 3), BQ = new Float32Array(12 * 3), SP = new Float32Array(6);

  // ---------- lightning ----------
  // a bolt is a jagged line between two points (offsets across it, as a share of its length), with a few forks; sky bolts strike
  // in the cavern behind the tunnel, arcs jump between two crystals, bursts fly out from the helicopter
  const bolts = [];
  const jag = (o, rough) => { const n = o.length; o[0] = o[n - 1] = 0; for (let st = (n - 1) >> 1; st >= 1; st >>= 1) for (let i = st; i < n - 1; i += st * 2) o[i] = (o[i - st] + o[i + st]) * 0.5 + (R() - 0.5) * rough * (st / (n - 1)) * 2; return o; };
  const addBolt = (b) => { if (bolts.length > 36) return null; b.o = jag(new Float32Array(b.n), b.rough); b.age = 0; b.brs = [];
    for (let i = 0; i < (b.br || 0); i++) b.brs.push({ j: 2 + Math.floor(R() * (b.n - 5)), a: (R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.6), l: 0.22 + R() * 0.3, o: jag(new Float32Array(9), b.rough * 1.2) });
    b.re = b.kind === "arc" ? [] : [0.08 + R() * 0.05, ...(b.kind === "sky" && R() < 0.6 ? [0.19 + R() * 0.07] : [])]; b.rs = 0; bolts.push(b); return b; };
  // the light a strike throws: one soft pulse (never a flicker) on the rock, and a glow in the clouds behind
  let lightE = 0, skyE = 0, skyR = 5, surge = 0, shake = 0; const lightP = new THREE.Vector3(), lightC = new THREE.Color(), skyC = new THREE.Color(), skyP = new THREE.Vector2();
  const storm = new THREE.PointLight(0xffffff, 0, 40, 1.3); scene.add(storm);
  const flashAt = (x, y, z, c, e, sky, r = 5) => { if (e >= lightE * 0.6) { lightP.set(x, y, z); lightC.copy(c); } lightE = Math.max(lightE, e);
    if (sky) { skyP.set(x * 1.12, y * 1.12); skyC.copy(c); skyR = r; skyE = Math.max(skyE, e); } };
  const pickCol = () => { const r = R(); return new THREE.Color().copy(r < 0.4 ? cA : r < 0.7 ? cS2 : r < 0.85 ? cB : WHITE); };
  const skyBolt = (x = camX + (R() - 0.5) * 20, big = false) => { const z = big ? -4.6 : -4.2 - R() * 2.6, c = big ? new THREE.Color().copy(cA).lerp(WHITE, 0.2) : pickCol();
    if (big || R() < 0.7) { const by = -3 - R() * 5; addBolt({ kind: "sky", ax: x, ay: 8, az: z, bx: x + (R() - 0.5) * 5, by, bz: z, n: 17, rough: 0.32, w: big ? 0.1 : 0.07 + R() * 0.035, life: big ? 0.7 : 0.5, col: c, k: big ? 2.6 : 2.4, hot: 0.85, br: 2 + Math.floor(R() * 3) });
      flashAt(x, Math.max(-4, (8 + by) / 2), -1, c, big ? 0.55 : 0.45 + R() * 0.25, true, big ? 5.5 : 4.5 + R() * 1.5); }
    else { const y = (3.8 + R() * 2.4) * (R() < 0.5 ? 1 : -1), l = 2.5 + R() * 2.5; addBolt({ kind: "sky", ax: x - l, ay: y, az: z, bx: x + l, by: y + (R() - 0.5) * 1.2, bz: z, n: 17, rough: 0.22, w: 0.06, life: 0.45, col: c, k: 2, hot: 0.85, br: 2 });
      flashAt(x, y * 0.6, -1.5, c, 0.4, true, 6); } };
  const megastrike = () => { for (const dx of [-7, 0, 7]) skyBolt(camX + dx + (R() - 0.5) * 2, true); surge = 1; if (!CALM) shake = Math.max(shake, 0.35); };
  const burst = (x, y, c, nb, k) => { for (let i = 0; i < nb; i++) { const a = ((i + R() * 0.6) / nb) * Math.PI * 2, len = 1.1 + R() * 1.6;
      addBolt({ kind: "burst", ax: x, ay: y, az: 0.12, bx: x + Math.cos(a) * len, by: y + Math.sin(a) * len, bz: 0.12, n: 9, rough: 0.45, w: 0.06, life: 0.32 + R() * 0.15, col: new THREE.Color().copy(c), k: 3 * k, hot: 0.9, br: 1, fade: -1 }); }
    flashAt(x, y, 1.2, c, 0.9 * k, false); if (!CALM) shake = Math.max(shake, 0.6 * k); };
  const env = (b) => { const a = b.age, u = a / b.life;
    if (CALM) return Math.sin(Math.min(1, u) * Math.PI) * 0.6;
    if (b.kind === "arc") return (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85) * (R() < 0.75 ? 1 : 0.3);
    let e = a < 0.025 ? a / 0.025 : Math.exp(-(a - 0.025) * 9);
    for (let i = 0; i < b.re.length; i++) if (a > b.re[i]) e += (i ? 0.55 : 0.85) * Math.exp(-(a - b.re[i]) * 15);
    return Math.min(1.25, e) * Math.min(1, (1 - u) * 6); };
  const drawBolt = (b) => {
    let ax = b.ax, ay = b.ay, az = b.az, bx = b.bx, by = b.by, bz = b.bz;
    if (b.ca) { ax = b.ca.tx; ay = b.ca.ty; az = b.ca.tz; bx = b.cb.tx; by = b.cb.ty; bz = b.cb.tz; }
    while (b.rs < b.re.length && b.age > b.re[b.rs]) { b.rs++; for (let i = 1; i < b.n - 1; i++) b.o[i] += (R() - 0.5) * b.rough * 0.2; }   // a restrike jumps a little
    if (b.kind === "arc" && !CALM) jag(b.o, b.rough);                                                                                         // arcs crackle every frame
    const e = env(b); if (b.ca) { b.ca.fl = Math.max(b.ca.fl || 0, e); b.cb.fl = Math.max(b.cb.fl || 0, e); } if (e < 0.01) return;
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-3, px = -dy / len, py = dx / len, k = b.k * e;
    for (let i = 0; i < b.n; i++) { const u = i / (b.n - 1), o = b.o[i] * len; BP[i * 3] = ax + dx * u + px * o; BP[i * 3 + 1] = ay + dy * u + py * o; BP[i * 3 + 2] = az + (bz - az) * u; }
    deep.line(BP, b.n, b.w, b.col.r * k, b.col.g * k, b.col.b * k, b.hot, false, b.fade || 0);
    const ang = Math.atan2(dy, dx);
    for (const f of b.brs) { const sx = BP[f.j * 3], sy = BP[f.j * 3 + 1], sz = BP[f.j * 3 + 2], fl = len * f.l, ex = sx + Math.cos(ang + f.a) * fl, ey = sy + Math.sin(ang + f.a) * fl, qx = -(ey - sy) / fl, qy = (ex - sx) / fl;
      for (let i = 0; i < 9; i++) { const u = i / 8, o = f.o[i] * fl; BQ[i * 3] = sx + (ex - sx) * u + qx * o; BQ[i * 3 + 1] = sy + (ey - sy) * u + qy * o; BQ[i * 3 + 2] = sz; }
      const kb = k * 0.65; deep.line(BQ, 9, b.w * 0.6, b.col.r * kb, b.col.g * kb, b.col.b * kb, b.hot * 0.7, false, -1); }
  };
  // speed streaks rushing past behind the tunnel, and embers drifting in the dark
  const mkStreak = (init) => ({ x: init ? (R() - 0.5) * 34 : 17 + R() * 8, y: (R() - 0.5) * 12, z: -0.6 - R() * 4.2, l: 0.5 + R() * 1.3, v: 1.25 + R() * 1.1, k: 0.16 + R() * 0.26, c: Math.floor(R() * 3) });
  const mkMote = (init) => ({ x: init ? (R() - 0.5) * 32 : 16 + R() * 4, y: (R() - 0.5) * 11, z: -0.4 - R() * 5.5, ph: R() * 6.28, s: 0.05 + R() * 0.09, c: Math.floor(R() * 3), vy: (R() - 0.5) * 0.25 });
  const streaks = Array.from({ length: 34 }, () => mkStreak(true)), motes = Array.from({ length: 46 }, () => mkMote(true));

  // ---------- Hyperspace: the synthwave bonus world, in a scene of its own ----------
  // a violet sky with stars, a huge striped sun on the horizon, a neon grid floor and ceiling running to the horizon, the
  // weaving rainbow laser tunnel (dimmed outside), golden orbs, hoops to fly through and laser gates, all in 3D
  const HSL_GLSL = "vec3 hsl2rgb(vec3 c){ vec3 k = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return pow(c.z + c.y * (k - 0.5) * (1.0 - abs(2.0 * c.z - 1.0)), vec3(2.2)); }";
  const hscene = new THREE.Scene(); hscene.background = new THREE.Color(0x020008);
  hscene.add(new THREE.HemisphereLight(0xff80ff, 0x2a0050, 0.9)); const hfill = new THREE.DirectionalLight(0x9fe8ff, 1.1); hfill.position.set(-3, 4, 10); hscene.add(hfill);
  const hU = { uHue: { value: 300 }, uT: { value: 0 }, uScroll: { value: 0 }, uX: { value: 0 }, uBeat: { value: 0 } };
  const hsky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: hU, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: HSL_GLSL + `uniform float uHue, uT, uScroll; varying vec2 vUv; float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ float v = vUv.y; vec3 top = vec3(0.003, 0.0, 0.018), mid = hsl2rgb(vec3(fract((uHue + 280.0) / 360.0), 0.8, 0.18)), bot = vec3(0.007, 0.0, 0.027);
        vec3 c = v > 0.5 ? mix(mid, top, clamp((v - 0.5) * 2.4, 0.0, 1.0)) : mix(bot, mid, clamp(v * 2.4 - 0.2, 0.0, 1.0));
        vec2 g = vec2(vUv.x * 220.0 + uScroll * 0.4, vUv.y * 120.0), gi = floor(g); float s = hs(gi), s2 = hs(gi + 17.0);
        vec2 o = vec2(hs(gi + 3.0), hs(gi + 9.0)) * 0.6 + 0.2;   // each star somewhere in its cell, not on a lattice
        c += vec3(0.9) * step(0.955, s) * step(0.52, v) * (0.3 + 0.6 * abs(sin(uT * 2.0 + s2 * 60.0))) * (1.0 - smoothstep(0.04, 0.16, length(fract(g) - o)));
        gl_FragColor = vec4(c, 1.0); }` }));
  hsky.renderOrder = -3; hscene.add(hsky);
  const hsun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: hU, transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uX; varying vec2 vUv;
      void main(){ float r = length(vUv); if (r > 1.0) discard;
        float u = 0.5 - vUv.y * 0.5, d = -vUv.y; vec3 a = vec3(1.0, 0.79, 0.14), b = vec3(1.0, 0.11, 0.37), c = vec3(0.43, 0.025, 1.0);
        vec3 col = u < 0.55 ? mix(a, b, u / 0.55) : mix(b, c, (u - 0.55) / 0.45);
        float yy = d * 74.0 - 6.0 - mod(uX * 0.04, 10.0), k = floor(yy / 10.0), f = yy - k * 10.0; if (yy > 0.0 && f < 2.0 + 0.7 * k) discard;   // the stripes, sliding down
        float edge = smoothstep(1.0, 0.97, r); gl_FragColor = vec4(col * 1.0 * edge, edge); }` }));
  hsun.renderOrder = -2; hscene.add(hsun);
  const hhalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.softTexture(), color: new THREE.Color(1.0, 0.25, 0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 })); hhalo.renderOrder = -2; hscene.add(hhalo);
  const hgridMat = new THREE.ShaderMaterial({ uniforms: hU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: HSL_GLSL + `uniform float uHue, uScroll, uBeat; varying vec3 vW;
      float ln(float v){ float w = fwidth(v), d = 0.5 - abs(fract(v) - 0.5); return (1.0 - clamp(d / max(w, 1e-5) - 0.4, 0.0, 1.0)) * (1.0 - smoothstep(0.12, 0.4, w)); }   // lines fade out once they're finer than a few pixels
      void main(){ vec3 c = hsl2rgb(vec3(fract((uHue + 180.0) / 360.0), 1.0, 0.6));
        float zl = ln((vW.z + uScroll * 0.55) / 1.6), xl = ln((vW.x + uScroll) / 1.6), fade = exp(min(vW.z, 0.0) * 0.03);
        float k = max(zl * (0.2 + 0.8 * fade), xl * 0.4) * fade * (1.0 + uBeat * 0.7);
        gl_FragColor = vec4(c * k * 0.8, 1.0); }` });
  const hfloor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hgridMat), hceil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hgridMat);
  hfloor.rotation.x = -Math.PI / 2; hceil.rotation.x = Math.PI / 2; hfloor.renderOrder = hceil.renderOrder = -1; hscene.add(hfloor, hceil);
  const DN = 96, dimPos = new Float32Array(DN * 4 * 3), dimGeo = new THREE.BufferGeometry(); dimGeo.setAttribute("position", new THREE.BufferAttribute(dimPos, 3).setUsage(THREE.DynamicDrawUsage));
  { const di = []; for (let sd = 0; sd < 2; sd++) for (let i = 0; i < DN - 1; i++) { const a = sd * DN * 2 + i * 2; di.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } dimGeo.setIndex(di); }
  const hdim = new THREE.Mesh(dimGeo, new THREE.MeshBasicMaterial({ color: 0x060016, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide })); hdim.frustumCulled = false; hdim.renderOrder = 1; hscene.add(hdim);
  const horbs = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: new THREE.Color(1.0, 0.75, 0.3), emissiveIntensity: 2.2, roughness: 0.2, metalness: 0.3, flatShading: true }), 48);
  const hrings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.075, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8); hrings.setColorAt(0, new THREE.Color(1, 1, 1));
  const hemit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.25, 0.45) }), 24);
  for (const m of [horbs, hrings, hemit]) { m.count = 0; m.frustumCulled = false; hscene.add(m); }
  const hfront = ribbons(900, false, hscene), hdeep = ribbons(300, true, hscene);
  const HP = new Float32Array(DN * 3), HC = new Float32Array(DN * 3), GP = new Float32Array(6), GOLD = new THREE.Color(0.7, 0.52, 0.18);
  const hyStreaks = Array.from({ length: 22 }, () => ({ x: (R() - 0.5) * 34, y: (R() - 0.5) * 11, z: -0.4 - R() * 3, l: 0.8 + R() * 1.8, v: 1.3 + R() * 0.9 }));
  let inHyper = false, lastHX = 0, hspd = 300;

  const post = K.post(renderer, scene, camera, { bloom: [0.6, 0.45, 0.86], vignette: 0.7, grain: 0.02 });
  // the helicopter's own pass, after the tone mapping and before the grade (vignette, grain, flash), which it shares with the cave
  post.composer.insertPass({ enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize() {}, dispose() {},
    render(r, wb, rb) { if (this.renderToScreen) return; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rb); r.clearDepth(); r.render(hOver, camera); r.autoClear = ac; } }, post.composer.passes.indexOf(post.grade));
  let W = 0, Hh = 0, dprCap = q === "high" ? 2 : 1.5;
  const resize = (w, h, force) => { if (w === W && h === Hh && !force) return; W = w; Hh = h; const dpr = Math.min(devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); post.composer.setPixelRatio(dpr); post.setSize(W, Hh); camera.aspect = W / Hh; camera.updateProjectionMatrix(); };
  // the camera leans with the helicopter: it moves, and the lens shifts back by the same amount, so the plane of the game stays
  // exactly where the Original draws it while everything deeper slides past it
  let camX = 0, camY = 0;
  const fit = (L, sx, sy) => { const fov = THREE.MathUtils.degToRad(camera.fov), th = Math.tan(fov / 2), d = (VH * U * Hh) / (2 * th * Math.max(60, VH * L.S)), ppu = Hh / (2 * d * th);
    camera.position.set(camX + sx, camY + sy, d); camera.quaternion.identity();
    const cx = L.OX + (VW * L.S) / 2, cy = L.OY + (VH * L.S) / 2; camera.setViewOffset(W, Hh, W / 2 - cx - camX * ppu, Hh / 2 - cy + camY * ppu, W, Hh); camera.updateMatrixWorld();
    gMat.uniforms.uScale.value = Hh * 0.5 / th; };
  // frame guard: if frames keep running long, give up the costliest things one at a time (resolution, then the extras, then bloom)
  let lastNow = 0, warm = 0, slowT = 0, level = q === "low" ? 2 : 0;
  const guard = (L) => { const now = K.realNow(), fdt = lastNow ? (now - lastNow) / 1000 : 0; lastNow = now; if (warm < 90) { warm++; return; }
    if (fdt <= 0 || fdt > 0.25) return; slowT = fdt > 0.022 ? slowT + fdt : Math.max(0, slowT - fdt * 0.5);
    if (slowT < 1.5 || level >= 3) return; slowT = 0; level++;
    if (level === 1) { if (Math.min(devicePixelRatio || 1, dprCap) > 1) { dprCap = 1; resize(L.W, L.H, true); } else level++; }
    if (level === 3) post.bloom.enabled = false; };
  if (level >= 2) skyU.uCheap.value = 1;
  const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), GREY = new THREE.Color(0x8a7f9a);
  let ng = 0; const glow = (x, y, z, c, size) => { if (ng >= MAXG) return; gPos[ng * 3] = x; gPos[ng * 3 + 1] = y; gPos[ng * 3 + 2] = z; gCol[ng * 3] = c.r; gCol[ng * 3 + 1] = c.g; gCol[ng * 3 + 2] = c.b; gSize[ng] = size; ng++; };
  let lastT = -1, lastState = "", lastGrace = 0, lastStage = 0, lastDist = 0, spd = 210, nextSky = 1.2, nextArc = 0.6, frame = 0;


  // shared by the cave and Hyperspace: the helicopter (and its shield), and the trail and sparks behind it
  const placeHeli = (t, h, state, A) => {
    const showH = state !== "dead" || S.deadT < 0.05, blink = S.grace > 0 && !S.powers.shield && Math.sin(t * 30) < -0.6;
    // the helicopter's lights stay in the scene the whole time (dark when it is hidden), so blinking and crashing never
    // change the number of lights, which made every lit material recompile mid-run
    const hv = !!h && showH && !blink; heli.visible = true; HO.visible = hv;
    for (const c of heli.children) if (!c.isLight && c !== search.target) c.visible = hv;
    search.intensity = hv ? 16 : 0; heliGlow.intensity = hv ? 1.2 : 0;
    if (h) { heli.position.set(X(S.HELI_X), Y(h.y), 0.05); heli.rotation.set(0, 0, -h.tilt); HO.position.copy(heli.position); HO.rotation.copy(heli.rotation);
      blades.rotation.y = t * 38; sweep.scale.set(46 + 10 * Math.sin(t * 6), 6, 1); trot.rotation.z = t * 26; navL.visible = Math.sin(t * 9) > 0; heliGlow.color.copy(A); }
    const shOn = !!h && state === "play" && S.mode !== "hyper" && (S.powers.shield || S.grace > 0) && !(S.grace > 0 && !S.powers.shield && Math.sin(t * 30) < 0);
    shield.visible = shOn; if (shOn) { shield.position.copy(heli.position); shieldMat.uniforms.uA.value = 0.75 + 0.25 * Math.sin(t * 6); } };
  const trailAndSparks = (A, S2) => {
    for (const s of S.trail || []) { const r = 2 + (1 - s.life) * 6; if (s.hue != null) C.setHSL(s.hue / 360, 1, 0.65); else C.copy(s.up ? A : S2); C.multiplyScalar(s.life * 0.7); glow(X(s.x), Y(s.y), 0, C, r * 2.4 * U); }
    for (const s of S.sparks || []) { if (s.col) C.copy(col3(s.col)); else C.copy(s.life > 0.7 ? WHITE : s.life > 0.35 ? A : S2); C.multiplyScalar(Math.min(1, s.life * 1.6) * 1.5); glow(X(s.x), Y(s.y), 0.1, C, 7 * U); }
    gGeo.setDrawRange(0, ng); gGeo.attributes.position.needsUpdate = gGeo.attributes.color.needsUpdate = gGeo.attributes.size.needsUpdate = true; };
  // a frame of Hyperspace
  const renderHyper = (t, dt, L, h, pulse) => {
    const hy = S.hy, hh = S.hyHalf(), hue = hy.hue; hfront.begin(); hdeep.begin();
    if (dt > 0) { const v = Math.max(0, (hy.x - lastHX) / dt); hspd += (Math.min(900, v) - hspd) * (1 - Math.pow(0.9, dt * 60)); } lastHX = hy.x;
    hU.uHue.value = hue; hU.uT.value = t; hU.uScroll.value = hy.x * U; hU.uX.value = hy.x; hU.uBeat.value = pulse;
    const ez = 1 - Math.pow(0.95, dt * 60), ty = h ? Y(h.y) * (CALM ? 0.08 : 0.16) : 0, tx = CALM ? 0 : Math.sin(t * 0.19) * 0.35;   // the camera leans with the helicopter, as in the cave
    camX += (tx - camX) * ez; camY += (ty - camY) * ez; shake *= Math.pow(0.015, dt); fit(L, 0, 0);
    const d = camera.position.z, th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    { const zb = -100, vh = 2 * (d - zb) * th * 2.4; hsky.position.set(camX, camY, zb); hsky.scale.set(vh * Math.max(1, camera.aspect) * 1.6, vh, 1); }
    { const zs = -70, k = (d - zs) / d, sx = camX + (X(VW * 0.62) - camX) * k, sy = camY + (0 - camY) * k, r = 74 * U * k; hsun.position.set(sx, sy, zs); hsun.scale.set(r, r, 1); hhalo.position.set(sx, sy, zs - 1); hhalo.scale.setScalar(r * 3.8); }
    for (const [m, yy] of [[hfloor, (-VH / 2) * U], [hceil, (VH / 2) * U]]) { m.position.set(camX, yy, -60); m.scale.set(600, 200, 1); }
    // the tunnel: rainbow walls weaving through, the world outside them dimmed
    const gx0 = Math.min(-84, -L.OX / L.S - 30), gstep = Math.max(8, ((W - L.OX) / L.S + 30 - gx0) / (DN - 1));   // edge to edge, however wide the screen
    for (const side of [-1, 1]) {
      for (let i = 0; i < DN; i++) { const gx = gx0 + i * gstep, wy = S.hyCenter(hy.x + gx) + side * hh, x3 = X(gx), y3 = Y(wy);
        HP[i * 3] = x3; HP[i * 3 + 1] = y3; HP[i * 3 + 2] = 0.05; C.setHSL(((((hue + (gx / VW) * 280) % 360) + 360) % 360) / 360, 1, 0.6); HC[i * 3] = C.r * 1.15; HC[i * 3 + 1] = C.g * 1.15; HC[i * 3 + 2] = C.b * 1.15;
        const v = (side < 0 ? 0 : DN * 2) + i * 2; dimPos[v * 3] = x3; dimPos[v * 3 + 1] = y3; dimPos[v * 3 + 2] = 0.04; dimPos[v * 3 + 3] = x3; dimPos[v * 3 + 4] = y3 - side * 40; dimPos[v * 3 + 5] = 0.04; }
      hfront.line(HP, DN, 0.16, 1, 1, 1, 0.1, false, 0, HC); }
    dimGeo.attributes.position.needsUpdate = true;
    // golden orbs, hoops to fly through, laser gates
    let no = 0; for (const o of hy.orbs) { const gx = o.x - hy.x; if (gx < -20 || gx > VW + 40 || no >= 48) continue; const r = (6 + Math.sin(t * 8 + o.x) * 1.2) * U;
      M.compose(V.set(X(gx), Y(o.y), 0.05), Q.setFromEuler(E.set(0, t * 3 + o.x * 0.01, 0)), SC.set(r * 0.75, r * 1.1, r * 0.75)); horbs.setMatrixAt(no++, M); glow(X(gx), Y(o.y), 0.02, GOLD, r * 3.2); }
    horbs.count = no; horbs.instanceMatrix.needsUpdate = true;
    let nr = 0; for (const rg of hy.rings) { const gx = rg.x - hy.x; if (gx < -60 || gx > VW + 60 || nr >= 8) continue;
      M.compose(V.set(X(gx), Y(rg.y), 0.05), Q.setFromEuler(E.set(0, 1.25 + Math.sin(t * 2 + rg.x) * 0.08, 0)), SC.set(28 * U, 28 * U, 28 * U)); hrings.setMatrixAt(nr, M);
      if (rg.good) C.setRGB(0.5, 2.6, 0.25); else { C.setHSL(((hue + 120) % 360) / 360, 1, 0.6); C.multiplyScalar(2.4); } hrings.setColorAt(nr++, C); }
    hrings.count = nr; hrings.instanceMatrix.needsUpdate = true; if (hrings.instanceColor) hrings.instanceColor.needsUpdate = true;
    let ne = 0; for (const g of hy.gates) { const gx = g.x - hy.x; if (gx < -30 || gx > VW + 30) continue; const cc = S.hyCenter(g.x), top = cc - hh - 6, bot = cc + hh + 6, g0 = g.gy - g.gap / 2, g1 = g.gy + g.gap / 2, x3 = X(gx);
      for (const [a, b] of [[top, g0], [g1, bot]]) { GP[0] = x3; GP[1] = Y(a); GP[2] = 0.06; GP[3] = x3; GP[4] = Y(b); GP[5] = 0.06; hfront.line(GP, 2, 0.11, 2.4, 0.2, 0.42, 1.0); }
      for (const yy of [g0 - 1.5, g1 + 1.5]) if (ne < 24) { M.compose(V.set(x3, Y(yy), 0.06), Q.identity(), SC.set(8 * U, 3 * U, 4 * U)); hemit.setMatrixAt(ne++, M); } }
    hemit.count = ne; hemit.instanceMatrix.needsUpdate = true;
    // streaks rushing by behind the tunnel
    const vw = hspd * U; for (const st of hyStreaks) { st.x -= vw * st.v * dt; if (st.x + st.l < -18) { st.x = 17 + R() * 8; st.y = (R() - 0.5) * 11; }
      GP[0] = st.x + st.l; GP[1] = st.y; GP[2] = st.z; GP[3] = st.x; GP[4] = st.y; GP[5] = st.z; hdeep.line(GP, 2, 0.025, 0.55, 0.55, 0.6, 0.3, false, 1); }
    // the helicopter, its rainbow trail and sparks
    placeHeli(t, h, "play", C.setHSL(((hue + 180) % 360) / 360, 1, 0.6)); trailAndSparks(WHITE, WHITE);
    hfront.end(); hdeep.end();
    post.grade.uniforms.flash.value = Math.min(0.15, (S.flash || 0) * 0.15 * (CALM ? 0.15 : 1));
    post.render(1 / 60); };

  return {
    ok: true,
    project(x, y) { V.set(X(x), Y(y), 0).project(camera); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * Hh]; },
    fx: { strike: () => skyBolt(), mega: () => megastrike(), get level() { return level; }, hdim, hscene },   // test hooks
    render(t) {
      const L = S.layout; guard(L); resize(L.W, L.H);
      const gap = lastT < 0 ? 0 : t - lastT, dt = lastT < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, gap)); lastT = t; frame++;
      const P = S.P, cols = S.cols, scroll = S.scroll, dist = S.dist || 0, state = S.state, h = S.heli, extras = level < 2; ng = 0;
      front.begin(); deep.begin();
      // how fast the cave runs (from how far it moved), for the streaks and embers
      if (dt > 0) { const v = state === "play" ? Math.max(0, (dist - lastDist) / dt) : 40; spd += (Math.min(600, v) - spd) * (1 - Math.pow(0.9, dt * 60)); } lastDist = dist;
      // the scheme's colours; the beat (from the game's own soundtrack when it plays) and the surge after a thunder strike
      lin(P.a, cA); lin(P.b, cB); lin(P.s0, cS0); lin(P.s1, cS1); lin(P.s2, cS2); lin(P.c0, cC0); lin(P.c1, cC1);
      const A = col3(P.a), S2 = col3(P.s2), C0 = col3(P.c0);
      const AS = window.ArcadeSound, bt = AS && AS.playing && typeof AS.beat === "number" ? AS.beat : -1, synced = bt >= 0, bp = synced ? bt : (t * 130 / 60) % 1;
      const pulse = CALM ? 0 : Math.exp(-bp * 7) * (synced ? 1 : 0.4); surge = Math.max(0, surge - dt * 0.8); const glowK = 1 + 0.3 * pulse + 0.7 * surge;
      // Hyperspace has a scene of its own: the helicopter, its glows and its shield move across when you go through a portal
      const hyper = state === "play" && S.mode === "hyper" && !!S.hy;
      if (hyper !== inHyper) { inHyper = hyper; const to = hyper ? hscene : scene; to.add(heli); to.add(glows); to.add(shield); post.composer.passes[0].scene = to;
        if (hyper) lastHX = S.hy.x; else if (state === "play" && h) burst(X(S.HELI_X), Y(h.y), C.setRGB(1, 0.24, 0.88), 6, 0.8); }   // back from Hyperspace in a burst of light
      if (hyper) { lastState = state; lastDist = dist; renderHyper(t, dt, L, h, pulse); return; }
      // events: a crash, a shield save, back from Hyperspace, a new colour zone
      if (h) { const hx = X(S.HELI_X), hy = Y(h.y);
        if (state === "dead" && lastState === "play") burst(hx, hy, WHITE, 7, 1);
        else if (state === "play" && lastState === "play" && S.grace > lastGrace + 0.5) burst(hx, hy, C.setRGB(0, 0.8, 1), 5, 0.6); }
      const stg = Math.floor(dist / 2500); if (stg < lastStage || state === "title") lastStage = stg; if (state === "play" && stg > lastStage) { lastStage = stg; megastrike(); }
      lastState = state; lastGrace = S.grace || 0;
      // the camera: leaning with the helicopter, swaying slowly, shaken by thunder and crashes
      const ez = 1 - Math.pow(0.95, dt * 60), ty = h ? Y(h.y) * (CALM ? 0.08 : 0.16) : 0, tx = CALM ? 0 : Math.sin(t * 0.19) * 0.35;
      camX += (tx - camX) * ez; camY += (ty - camY) * ez; shake *= Math.pow(0.015, dt);
      fit(L, shake > 0.003 ? (R() - 0.5) * shake * 0.5 : 0, shake > 0.003 ? (R() - 0.5) * shake * 0.5 : 0);
      // colour everything in the scheme
      scene.background.copy(cS0); scene.fog.color.copy(cS0).lerp(cS1, 0.45);
      hemi.color.setRGB(0.54, 0.42, 0.82).lerp(cS2, 0.35); hemi.groundColor.copy(cC1); fill.color.setRGB(0.69, 0.63, 1).lerp(cA, 0.3);
      rock.color.copy(C0).multiplyScalar(1.1).lerp(GREY, 0.3); rock.emissive.copy(C0).multiplyScalar(0.25);
      gridU.uGridCol.value.copy(cB).multiplyScalar(1.0 * glowK); gridU.uAnchor.value = (VW / 2 + dist) * U; stripeU.uStripeCol.value.copy(cS2).multiplyScalar(0.4 * glowK);
      pillarEdge.color.copy(cS2).multiplyScalar(1.2);
      skyU.uT.value = t; skyU.uScroll.value = dist * U; skyU.uGrid.value = 0.08 + 0.1 * pulse + 0.15 * surge; skyU.uCheap.value = extras ? 0 : 1;
      // walls, and the glowing edge along each
      const n = Math.min(80, cols.length);
      if (cols.length && cols[0] !== prevFirst) { const i = prevCols.indexOf(cols[0]); if (i < 0) hist.length = 0; else for (let j = 0; j < i; j++) hist.push(prevCols[j]);
        while (hist.length > HIST) hist.shift(); prevFirst = cols[0]; prevCols = cols.slice(0, 8); }
      const colAt = (ci) => (ci < 0 ? hist[hist.length + ci] || cols[0] : cols[Math.min(ci, n - 1)]);
      for (const [mesh, top] of [[ceil, true], [flo, false]]) {
        const pos = mesh.geometry.attributes.position.array, uv = mesh.geometry.attributes.uv.array;
        let v = 0, ne = 0;
        for (let c = -HIST; c < 80; c++) for (let s = 0; s < 2; s++) {
          const col = colAt(c), gx = c * COL - scroll + s * COL, gy = col ? (top ? S.wallTop(col) : S.wallBot(col)) : (top ? 0 : VH);
          const x = X(gx), y0 = Y(gy), ax = (gx + dist) * U;
          for (let j = 0; j < ND; j++) { const z = Z[j], k = z > 0 ? z * 18 : 0, back = z < 0 ? -z : 0;   // the rock face rises 16 units: enough to fill an upright phone
            const y = top ? y0 + rough(ax, z) * (back > 0.2 ? 1 : back * 5) + k + back * back * 0.04 : y0 - rough(ax + 7, z) * (back > 0.2 ? 1 : back * 5) - k - back * back * 0.04;
            pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; uv[v * 2] = ax * 0.35; uv[v * 2 + 1] = (z > 0 ? k * 0.09 : z * 0.35) + (top ? 0.5 : 0); v++; }
          if (!(ne && Math.abs(EP[ne * 3 - 3] - x) < 1e-5 && Math.abs(EP[ne * 3 - 2] - y0) < 1e-5)) { EP[ne * 3] = x; EP[ne * 3 + 1] = y0; EP[ne * 3 + 2] = 0.05; ne++; }
        }
        mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.uv.needsUpdate = true; mesh.geometry.computeVertexNormals();
        const ek = 1.2 * glowK; front.line(EP, ne, 0.13, cA.r * ek, cA.g * ek, cA.b * ek, 0.12);
      }
      // pillars, outlined in neon
      const bl = S.blocks || [], pk = 1.25 * glowK;
      bl.forEach((b0, i) => { let p = pillars[i]; if (!p) { p = pillars[i] = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pillarMat); const ed = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), pillarEdge); p.add(box, ed); scene.add(p); }
        const b = S.blockBox(b0); p.visible = true; p.position.set(X(b.x + b.w / 2), Y(b.y + b.h / 2), -0.25); p.scale.set(b.w * U, b.h * U, 1.1);
        PP.set([X(b.x), Y(b.y), 0.31, X(b.x + b.w), Y(b.y), 0.31, X(b.x + b.w), Y(b.y + b.h), 0.31, X(b.x), Y(b.y + b.h), 0.31]); front.line(PP, 4, 0.11, cS2.r * pk, cS2.g * pk, cS2.b * pk, 0.12, true); });
      for (let i = bl.length; i < pillars.length; i++) pillars[i].visible = false;
      // crystals: spawn ahead as the cave scrolls, drop the ones left behind; they flare with the beat and when an arc hits them
      while (cryNext < dist + VW + 200) { cryNext += 18 + R() * 46; cry.push({ ax: cryNext, top: R() < 0.5, z: -0.2 - R() * 2.6, s: 0.12 + R() * 0.22, rot: R() * 3, tilt: (R() - 0.5) * 0.7, k: Math.floor(R() * 3), fl: 0 }); }
      while (cry.length && cry[0].ax < dist - 80) cry.shift();
      let nc = 0, li = 0; const kc = [A, S2, col3(P.b)]; cvis.length = 0;
      for (const c of cry) { c.fl = Math.max(0, (c.fl || 0) - dt * 5); if (nc >= 90) break; const gx = c.ax - dist; if (gx < -60 || gx > VW + 60) continue; const col = colAt(Math.floor((gx + scroll) / COL)); if (!col) continue;
        const gy = c.top ? S.wallTop(col) : S.wallBot(col), back = -c.z, y = Y(gy) + (c.top ? rough(c.ax * U, c.z) + back * back * 0.04 : -rough(c.ax * U + 7, c.z) - back * back * 0.04), cy = y + (c.top ? -c.s * 1.2 : c.s * 1.2);
        E.set(c.top ? Math.PI : 0, c.rot, c.tilt); M.compose(V.set(X(gx), cy, c.z), Q.setFromEuler(E), SC.set(c.s * 0.55, c.s * 2.2, c.s * 0.55)); crystals.setMatrixAt(nc, M);
        crystals.setColorAt(nc, C.copy(kc[c.k]).multiplyScalar(0.9 + 0.35 * pulse + c.fl * 2.2)); nc++;
        c.tx = X(gx); c.ty = cy + (c.top ? -1 : 1) * c.s * 1.9; c.tz = c.z; c.seen = frame; if (gx > -10 && gx < VW + 10) cvis.push(c);
        if (li < (extras ? 3 : 1) && c.z > -1.6 && gx > 40 && gx < VW - 40 && (nc % 4 === 1)) { const l = lights[li++]; l.position.set(X(gx), y + (c.top ? -0.5 : 0.5), c.z + 0.4); l.color.copy(kc[c.k]); l.intensity = 11 * (1 + 0.4 * pulse + c.fl); } }
      for (; li < 3; li++) lights[li].intensity = 0;
      crystals.count = nc; crystals.instanceMatrix.needsUpdate = true; if (crystals.instanceColor) crystals.instanceColor.needsUpdate = true;
      // lightning: storm bolts in the cavern, arcs between neighbouring crystals
      if ((nextSky -= dt) <= 0) { nextSky = CALM ? 3.5 + R() * 4 : 1.0 + R() * 2.6; skyBolt(); }
      if ((nextArc -= dt) <= 0) { nextArc = 0.18 + R() * 0.6;
        if (extras && cvis.length > 3) { const a = cvis[Math.floor(R() * cvis.length)]; let best = null, bd = 1e9;
          for (const b of cvis) { if (b === a || b.top !== a.top) continue; const dx = Math.abs(b.tx - a.tx); if (dx < 0.8 || dx > 4.2 || Math.abs(b.tz - a.tz) > 1.6) continue; const sc = Math.abs(dx - 2.2) + R(); if (sc < bd) { bd = sc; best = b; } }
          if (best) addBolt({ kind: "arc", ca: a, cb: best, n: 9, rough: 0.55, w: 0.045, life: 0.14 + R() * 0.2, col: lin(P[["a", "s2", "b"][a.k]], new THREE.Color()), k: 2.8, hot: 0.8, br: R() < 0.4 ? 1 : 0 }); } }
      for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.age += dt;
        if (b.age >= b.life || (b.ca && (b.ca.seen !== frame || b.cb.seen !== frame))) { bolts.splice(i, 1); continue; } drawBolt(b); }
      lightE *= Math.exp(-dt * 5.5); skyE *= Math.exp(-dt * 4.5);
      storm.position.copy(lightP); storm.color.copy(lightC); storm.intensity = lightE * 28 * (CALM ? 0.35 : 1); hemi.intensity = 0.45 + lightE * 0.12 * (CALM ? 0.3 : 1);
      skyU.uBolt.value.set(skyP.x, skyP.y, skyE * 0.6 * (CALM ? 0.4 : 1), skyR); skyU.uBoltCol.value.copy(skyC);
      // speed streaks and embers
      const vw = spd * U, lenK = 0.5 + spd / 240, sk = Math.min(1.1, Math.max(0.25, (spd - 120) / 260)), kcl = [cA, cS2, WHITE];
      for (let i = 0; i < streaks.length; i++) { const s = streaks[i]; s.x -= vw * s.v * dt; if (s.x + s.l * lenK < -18) Object.assign(s, mkStreak(false)); if (!extras && i % 2) continue;
        SP[0] = s.x + s.l * lenK; SP[1] = s.y; SP[2] = s.z; SP[3] = s.x; SP[4] = s.y; SP[5] = s.z; const c = kcl[s.c], k = s.k * sk; deep.line(SP, 2, 0.03, c.r * k, c.g * k, c.b * k, 0.2, false, 1); }
      for (let i = 0; i < motes.length; i++) { const m = motes[i]; m.x -= vw * dt; m.y += m.vy * dt; if (m.x < -17 || Math.abs(m.y) > 7) Object.assign(m, mkMote(false)); if (!extras && i % 2) continue;
        glow(m.x, m.y + Math.sin(t * 0.7 + m.ph) * 0.15, m.z, C.copy(kcl[m.c]).multiplyScalar(0.45 * (0.6 + 0.4 * Math.sin(t * 2.3 + m.ph * 3))), m.s); }
      // the helicopter
      placeHeli(t, h, state, A);
      // power-ups
      for (const k in pickUsed) pickUsed[k] = 0;
      for (const qp of S.pickups || []) { const g = takePick(qp.type), bob = Math.sin(qp.ph * 3) * 3; g.position.set(X(qp.x), Y(qp.y + bob), 0.1); const hx = g.getObjectByName("hex"); if (hx) hx.rotation.z = qp.ph * 0.6; }
      for (const k in pickPool) for (let i = pickUsed[k] || 0; i < pickPool[k].length; i++) pickPool[k][i].visible = false;
      { let nl = 0; for (const k in pickPool) for (let i = 0; i < (pickUsed[k] || 0) && nl < pickL.length; i++) { const g = pickPool[k][i], l = pickL[nl++]; l.color.copy(col3(g.userData.col)); l.intensity = 3; l.position.set(g.position.x, g.position.y, g.position.z + 0.5); }
        for (; nl < pickL.length; nl++) pickL[nl].intensity = 0; }
      swirlMat.uniforms.uT.value = t;
      // trail and sparks
      trailAndSparks(A, S2);
      front.end(); deep.end();
      post.grade.uniforms.flash.value = Math.min(0.15, (S.flash || 0) * 0.15 * (CALM ? 0.15 : 1));   // the page already flashes the cave white; a touch more here, so the bolts still show
      post.render(1 / 60);
    },
  };
}
