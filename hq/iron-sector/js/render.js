// Rendering: renderer, physically based sky + lighting, post-processing chain and quality settings.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { edgeAA, visionPass } from '../../kit/na3d.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { settings, clamp, STYLE } from './core.js';
import { nightSky, MOON_DIR, NIGHT, neonTick } from './neon.js';

// low golden-hour sun
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 13), THREE.MathUtils.degToRad(222)).normalize();

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.55 }, uSat: { value: 1.06 }, uContrast: { value: 1.06 },
    uDamage: { value: 0 }, uFlash: { value: 0 }, uGrain: { value: 0.035 }, uLowHP: { value: 0 }, uAberr: { value: 0 }, uSuppress: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVignette,uSat,uContrast,uDamage,uFlash,uGrain,uLowHP,uAberr,uSuppress; varying vec2 vUv;
  void main(){
    vec2 c = vUv - 0.5; float r = length(c);
    float ab = (0.0012 + uAberr * 0.006) * r;
    vec3 col = vec3(texture2D(tDiffuse, vUv + c * ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c * ab).b);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, uSat * (1.0 - 0.75 * uLowHP) * (1.0 - 0.35 * uSuppress));
    col = (col - 0.5) * uContrast + 0.5;
    col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), 0.6);                       // warm highlights
    col = mix(col, col * vec3(0.92, 0.97, 1.06), smoothstep(0.35, 0.0, l));   // cool shadows
    float vig = smoothstep(0.92, 0.22, r * (1.0 + 0.35 * uSuppress + 0.3 * uLowHP));
    col *= mix(1.0, vig, uVignette + 0.25 * uSuppress);
    float edge = smoothstep(0.25, 0.75, r);
    col = mix(col, col * vec3(0.9, 0.12, 0.08), clamp(uDamage * edge * 1.2 + uLowHP * edge * 0.55, 0.0, 0.85));
    float n = fract(sin(dot(vUv * vec2(12.9898, 78.233) + fract(uTime) * 7.31, vec2(1.0, 1.0))) * 43758.5453);
    col += (n - 0.5) * uGrain;
    col = mix(col, vec3(1.0), clamp(uFlash, 0.0, 1.0));
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }`
};
const NeonGrade = { ...GradeShader, uniforms: THREE.UniformsUtils.clone(GradeShader.uniforms),
  fragmentShader: GradeShader.fragmentShader
    .replace('col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), 0.6);                       // warm highlights', 'col *= vec3(1.02, 0.985, 1.035);                                          // a little magenta in the highlights')
    .replace('col = mix(col, col * vec3(0.92, 0.97, 1.06), smoothstep(0.35, 0.0, l));   // cool shadows', 'col = mix(col, col * vec3(0.88, 0.94, 1.14), smoothstep(0.35, 0.0, l));   // blue-violet shadows') };
NeonGrade.uniforms.uSat.value = 1.12; NeonGrade.uniforms.uVignette.value = 0.62;

export class Renderer {
  constructor(container) {
    this.dynScale = 1; this.aoShed = false; this.tickers = []; this.lightDir = SUN_DIR;
    const r = (this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.12, 1600); this.camera.rotation.order = 'YXZ';
    this.vmScene = new THREE.Scene(); this.vmCam = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.01, 20);
    this._lights();
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.composer = new EffectComposer(r, rt);
    this.worldPass = new RenderPass(this.scene, this.camera);
    this.gtao = new GTAOPass(this.scene, this.camera, 2, 2, undefined, { radius: 0.55, distanceExponent: 1.2, thickness: 1.2, scale: 1.25, samples: 12, distanceFallOff: 1 }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    this.gtao.output = GTAOPass.OUTPUT.Default; this.gtao.blendIntensity = 1;
    this.vmPass = new RenderPass(this.vmScene, this.vmCam); this.vmPass.clear = false; this.vmPass.clearDepth = true;
    this.bloom = STYLE.neon ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.84) : new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.88);
    // the HQ sheet's Effects setting: Softer glow scales the bloom down
    this.bloom0 = this.bloom.strength; if (window.NAHQ && window.NAHQ.on) window.NAHQ.on(() => this.applyQuality());
    this.output = new OutputPass();
    this.grade = new ShaderPass(STYLE.neon ? NeonGrade : GradeShader);
    this.vision = visionPass();
    this.smaa = edgeAA();   // edge smoothing written for HQ (the stock SMAA carries its lookup images as embedded data)
    for (const p of [this.worldPass, this.gtao, this.vmPass, this.bloom, this.output, this.grade, this.vision, this.smaa]) this.composer.addPass(p);
    if (STYLE.neon) { // keep glow halos, light cones and sprites out of the ambient-occlusion depth pass
      const ov = this.gtao.overrideVisibility.bind(this.gtao);
      this.gtao.overrideVisibility = () => { ov(); this.scene.traverse((o) => { if (o.userData.noAO) o.visible = false; }); };
    }
    this.applyQuality();
    addEventListener('resize', () => this.resize());
  }

  _lights() {
    if (STYLE.neon) return this._night();
    const s = this.scene;
    const sky = (this.sky = new Sky()); sky.scale.setScalar(1200);
    const u = sky.material.uniforms; u.turbidity.value = 7.5; u.rayleigh.value = 2.1; u.mieCoefficient.value = 0.0065; u.mieDirectionalG.value = 0.86; u.sunPosition.value.copy(SUN_DIR);
    s.add(sky);
    s.fog = new THREE.FogExp2(0xb79f86, 0.0105);
    this.hemi = new THREE.HemisphereLight(0xc9d4e4, 0x5a4b3a, 0.62); s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffcf9e, 3.1));
    sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 320;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.position.copy(SUN_DIR).multiplyScalar(160);
    s.add(sun); s.add(sun.target);
    // image-based lighting from the same sky
    const pm = new THREE.PMREMGenerator(this.r), es = new THREE.Scene(), sk2 = new Sky(); sk2.scale.setScalar(500);
    for (const k of Object.keys(u)) if (sk2.material.uniforms[k]) sk2.material.uniforms[k].value = u[k].value;
    es.add(sk2); const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a3f33 })); ground.position.y = -2; es.add(ground);
    this.env = pm.fromScene(es, 0.03).texture; pm.dispose();
    s.environment = this.env; this.vmScene.environment = this.env;
    this.vmScene.add(new THREE.HemisphereLight(0xd8e0ea, 0x4a3e30, 0.5));
    this.vmSun = new THREE.DirectionalLight(0xffd6a8, 2.2); this.vmScene.add(this.vmSun); this.vmScene.add(this.vmSun.target);
  }

  // Neon style: a synthwave night. Moonlight casts the shadows; lamps, signs and fires light the streets through light pools.
  _night() {
    const s = this.scene; this.lightDir = MOON_DIR;
    const sky = (this.sky = nightSky()); sky.scale.setScalar(1200); s.add(sky);
    s.fog = new THREE.FogExp2(NIGHT.fog, NIGHT.fogDensity);
    this.hemi = new THREE.HemisphereLight(NIGHT.hemiSky, NIGHT.hemiGround, NIGHT.hemiI); s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(NIGHT.moon, NIGHT.moonI));
    sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 320;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.position.copy(MOON_DIR).multiplyScalar(160);
    s.add(sun); s.add(sun.target);
    // image-based lighting from the same night sky: violet ambience, pink horizon in reflections
    const pm = new THREE.PMREMGenerator(this.r), es = new THREE.Scene(), sk2 = nightSky(); sk2.scale.setScalar(500); es.add(sk2);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: NIGHT.envGround })); ground.position.y = -2; es.add(ground);
    this.env = pm.fromScene(es, 0.03).texture; pm.dispose();
    s.environment = this.env; this.vmScene.environment = this.env;
    // the gun: moonlight plus cyan and magenta rim lights from the city
    this.vmScene.add(new THREE.HemisphereLight(0x9aa6f0, 0x3a2244, 0.85));
    this.vmSun = new THREE.DirectionalLight(NIGHT.moon, 1.5); this.vmScene.add(this.vmSun); this.vmScene.add(this.vmSun.target);
    const rimC = new THREE.DirectionalLight(0x00e5ff, 1.6); rimC.position.set(-2.5, 0.8, -2.2); this.vmScene.add(rimC);
    const rimP = new THREE.DirectionalLight(0xff3de0, 1.2); rimP.position.set(2.6, -0.4, -1.6); this.vmScene.add(rimP);
    this.tickers.push((dt) => { sky.material.uniforms.uTime.value += dt; neonTick(dt, this.camera); });
  }

  applyQuality() {
    this.pr = clamp(Math.min(devicePixelRatio || 1, 2) * settings.renderScale * (this.dynScale || 1), 0.4, 2.5);
    this.r.setPixelRatio(this.pr); this.composer.setPixelRatio(this.pr);
    this.sun.castShadow = !!settings.shadows;
    if (this.sun.shadow.mapSize.x !== settings.shadowRes) { this.sun.shadow.mapSize.set(settings.shadowRes, settings.shadowRes); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.gtao.enabled = !!settings.ao && !this.aoShed; this.bloom.enabled = !!settings.bloom; this.bloom.strength = this.bloom0 * (window.NAHQ && window.NAHQ.prefs && window.NAHQ.prefs.fx === 'soft' ? 0.6 : 1); this.smaa.enabled = !!settings.aa;
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setSize(w, h); this.composer.setSize(w, h); this.smaa.uniforms.texel.value.set(1 / (w * (this.pr || 1)), 1 / (h * (this.pr || 1)));
    this.camera.aspect = this.vmCam.aspect = w / h; this.camera.updateProjectionMatrix(); this.vmCam.updateProjectionMatrix();
  }
  // keep the sun's shadow box centred on the player, snapped to texels so shadows don't shimmer
  follow(p) {
    // snap in the light's own view (across and up the shadow map), not in world x and z: with a low sun a world step was a
    // fraction of a shadow texel, so edges still crawled
    const texel = 96 / settings.shadowRes, L = this.lightDir, A = this._sa || (this._sa = { r: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3() });
    A.r.set(0, 1, 0).cross(L).normalize(); A.u.copy(L).cross(A.r).normalize(); A.v.set(p.x, 0, p.z);
    const a = Math.round(A.v.dot(A.r) / texel) * texel, b = Math.round(A.v.dot(A.u) / texel) * texel, c = A.v.dot(L) / L.lengthSq();
    this.sun.target.position.copy(A.r).multiplyScalar(a).addScaledVector(A.u, b).addScaledVector(L, c); this.sun.position.copy(this.lightDir).multiplyScalar(160).add(this.sun.target.position);
    this.sun.target.updateMatrixWorld();
    // light the first-person gun from the same direction as the world sun
    const q = this.camera.quaternion.clone().invert(); this.vmSun.position.copy(this.lightDir).applyQuaternion(q).multiplyScalar(5);
  }
  render(dt) { this.grade.uniforms.uTime.value += dt; for (const f of this.tickers) f(dt); this.composer.render(dt); }
}
