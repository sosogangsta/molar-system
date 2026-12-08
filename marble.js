// ============================================================
//  MOLAR SYSTEM — you are an eye in a jar and the dream runs downhill. the moon is waiting at the bottom.
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MoshPass } from './mosh.js';
import { createCore } from './core.js';
import { createFever } from './mfever.js';
import { buildThings } from './things.js';
import { buildToys } from './toys.js';
import { buildJournal } from './journal.js';
import { buildPages } from './pages.js';
import { TALK } from './talk.js';
import { createTerrain, MOODS, moodsFor } from './terrain.js';
import { createSound } from './sound.js';
import { createSlot } from './slot.js';
import { buildCards } from './cards.js';
import { CS, STEP, RAIL_H, KIND, generate, buildCourseMeshes } from './course.js';

// ---------- tiny utils ----------
const $ = (id) => document.getElementById(id);
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const easeOutBack = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// ---------- how the marble feels ----------
const BALL_R = 1.3;
const GRAV = 46, ACC = 30, VMAX = 13.5, FRICTION = 0.55;
const BOOST = 55, BOOST_MAX = 24, HOP = 15.5, BOUNCE_V = 21.5, BELT_V = 7;
const CRACK = 21.8, SHATTER = 27.5;       // landing speeds: a crack in the glass, and no glass at all
const COLLECT_R = 2.2, MAX_CHAIN = 48, GAP = 1.75, TSTEP = 0.35, TRAIL_MAX = 300;
const H = 1 / 120;                         // physics step

const _a = V(), _b = V(), _c = V();
const _q = new THREE.Quaternion();

// ============================================================
//  renderer / scene
// ============================================================
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  $('loadText').textContent = 'this dream needs WebGL.';
  throw err;
}
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 1700);

// ============================================================
//  state
// ============================================================
const G = {
  mode: 'loading', attract: true, paused: false, debugBot: false,
  time: 0, playTime: 0, overT: 0, dyingT: 0, levelT: 0,
  score: 0, best: 0, sleep: 100, depth: 1, fed: 0, longest: 0, snoozed: 0, falls: 0,
  shake: 0, hitstop: 0, pulse: 0, hurt: 0, magnet: 0, hue: 0, pal: 0, palT: 1,
  s: 0, state: 'roll', stateT: 0, combo: 0, comboTotal: 0, feedT: 0, cp: { x: 0, z: 0 }, hints: new Set(),
  eyesT: 0, fake: false, falseWoke: false, forceFalse: false, flipT: 0, far: 0, grace: 0,
};
try { G.best = parseInt(localStorage.getItem('molar_marble_best') || '0', 10) || 0; } catch (e) { /* private mode */ }

const input = { l: false, r: false, u: false, d: false, tx: 0, ty: 0, wx: 0, wz: 0, jumpBuf: 0 };

// the fever writes these; the dream obeys them
const F = {
  time: 1, grav: 1, jump: 1, size: 1, drain: 1, mult: 1, fragile: 1, fric: 1, acc: 1, speed: 1, ctrl: 1,
  shield: false, naked: false, noJump: false, floatTeeth: false,
  cam: null, roll: 0, fov: 0, yaw: 0, flow: 0, skyWarp: 0, detune: 0, wrong: 0,
  tiltX: 0, tiltZ: 0, wave: 0, dark: 0, upside: 0,
};

// ============================================================
//  load assets
// ============================================================
const texLoader = new THREE.TextureLoader();
const loadTexRaw = (url) => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));
const loadGLB = (url) => new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
const getJSON = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);

let skyTex, marbleTex, gltf, gltf2, manifest, menGltf, menList, machGltf;
try {
  [skyTex, marbleTex, gltf, gltf2, manifest, menGltf, menList, machGltf] = await Promise.all([
    loadTexRaw('./assets/tex/sky.jpg'), loadTexRaw('./assets/tex/marble.jpg'),
    loadGLB('./assets/models/molar_assets.glb'), loadGLB('./assets/models/fever_assets.glb'),
    getJSON('./assets/gfx/manifest.json'), loadGLB('./assets/models/menagerie.glb').catch(() => null), getJSON('./assets/models/menagerie.json'),
    loadGLB('./assets/models/machine.glb').catch(() => null),
  ]);
} catch (err) {
  $('loadText').textContent = 'the dream failed to load. (serve this folder over http)';
  throw err;
}

const lib = {};
for (const n of ['hand', 'clock', 'walker', 'tooth', 'moon', 'prop_fish', 'prop_door', 'prop_piano', 'prop_bathtub', 'prop_flamingo']) {
  const o = gltf.scene.getObjectByName(n);
  if (!o) throw new Error('missing asset node: ' + n);
  o.position.set(0, 0, 0); lib[n] = o;
}
for (const n of ['fever_phone', 'fever_bed', 'fever_chair', 'fever_horse']) {
  const o = gltf2.scene.getObjectByName(n);
  if (!o) throw new Error('missing asset node: ' + n);
  o.position.set(0, 0, 0); lib[n] = o;
}
lib.eyeball = lib.walker.getObjectByName('eyeball');

let enamelMat = null;
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material;
  if (m.name === 'tooth_enamel') enamelMat = m;
  if (m.name === 'moon_mouth') { m.emissive = new THREE.Color(0x3a0008); m.emissiveIntensity = 0.6; }
});
enamelMat.emissive = new THREE.Color(0xfff0d0);
enamelMat.emissiveIntensity = 0.42;
const goldMat = enamelMat.clone();
goldMat.name = 'tooth_gold';
// chrome gold: a mirror finish that reflects its own little studio — a pale sky, a hard dark horizon line and a hot floor,
// the bands every airbrushed chrome letter has — so it reads as polished metal whatever the real sky is doing
goldMat.color.set(0xffcf4a); goldMat.metalness = 1; goldMat.roughness = 0.07;
goldMat.emissive.set(0xff9a10); goldMat.emissiveIntensity = 0.12;
{
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  for (const [t, c] of [[0, '#fff8d8'], [0.2, '#ffe9a0'], [0.4, '#ffc640'], [0.485, '#fff6c8'], [0.5, '#2a0d00'], [0.54, '#7a3300'], [0.6, '#ff9a1a'], [0.78, '#ffd966'], [1, '#b85a00']]) gr.addColorStop(t, c);
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (const [x, y, r] of [[40, 26, 16], [150, 18, 11], [215, 34, 8]]) { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }      // studio lights, for the glints
  const eq = new THREE.CanvasTexture(cv); eq.mapping = THREE.EquirectangularReflectionMapping; eq.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer); goldMat.envMap = pm.fromEquirectangular(eq).texture; goldMat.envMapIntensity = 1.7; pm.dispose(); eq.dispose();
}

// any model → a group whose longest side is 1, standing on y = 0
function unitOf(src) {
  const m = src.clone(true); m.position.set(0, 0, 0); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m); const size = box.getSize(V()), c = box.getCenter(V());
  const k = 1 / Math.max(size.x, size.y, size.z, 1e-6);
  const inner = new THREE.Group(); inner.add(m); inner.scale.setScalar(k); inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  const g = new THREE.Group(); g.add(inner); return g;
}

// ============================================================
//  the shared pieces: weather in the eye, sky, sparks, sound, the jar
// ============================================================
skyTex.colorSpace = THREE.SRGBColorSpace;
skyTex.wrapS = skyTex.wrapT = THREE.MirroredRepeatWrapping;
skyTex.generateMipmaps = false; skyTex.minFilter = THREE.LinearFilter;
marbleTex.wrapS = marbleTex.wrapT = THREE.MirroredRepeatWrapping;
marbleTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const core = createCore({ THREE, scene, G, F, skyTex });
const { DreamShader, skyMat, emit, burst, updateParticles, A, glassU, glassMat, liquidU, liquidMat } = core;
const sound = createSound({ A, G });
// a sound effect: the recorded one if assets/sfx has one for this name, otherwise the synthesised one
function sfx(name, a = 0) { if (!sound.play(name, a)) core.sfx(name, a); }
const COLS = core.C;

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.75, 0.86);
composer.addPass(bloom);
const dream = new ShaderPass(DreamShader);
composer.addPass(dream);
const mosh = new MoshPass(); mosh.enabled = false;
composer.addPass(mosh);
composer.addPass(new OutputPass());

// The picture is drawn with 4x multisampling and then softened by the dream pass, so past about five million pixels the extra
// ones cost frame time and show nothing: a big window is drawn a little under the screen's own ratio rather than at all of it.
const PIXELS = 5.2e6;
let prCap = 2;
function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, prCap, Math.max(1, Math.sqrt(PIXELS / Math.max(1, w * h))));
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  core.setPointScale((h * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
}
addEventListener('resize', resize);
resize();

// the sun sits behind the course, where the camera is looking
const sky = new THREE.Mesh(new THREE.SphereGeometry(760, 48, 32), skyMat);
sky.renderOrder = -2;      // first of all, so the things that hang behind the level (murals, the audience) can be drawn straight over it
sky.frustumCulled = false; sky.rotation.y = 3.58;
scene.add(sky);

function bakeEnvironment() {
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const old = scene.environment;
  scene.environment = pmrem.fromScene(envScene, 0, 0.1, 100).texture;
  scene.environmentIntensity = 1.0;
  if (old) old.dispose();
  pmrem.dispose();
}
bakeEnvironment();

const LIGHT = V(0.25, 0.75, 0.6).normalize();
const hemi = new THREE.HemisphereLight(0xffd0ee, 0x3a1a9a, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc49a, 2.6);
scene.add(sun, sun.target);
glassU.lightDir.value.copy(LIGHT);

const flatCircle = new THREE.CircleGeometry(1, 28); flatCircle.rotateX(-Math.PI / 2);

// ============================================================
//  what the course is made of
// ============================================================
const PALETTES = [
  ['#ff2e97', '#7a2cff', '#00e5d0', '#ffb01f'],
  ['#1b3cff', '#ff2e97', '#ffd23f', '#00e5d0'],
  ['#ff5a1f', '#b300ff', '#18c8ff', '#ff2e97'],
  ['#00b3a4', '#ff7a00', '#3a1fa8', '#ffe14d'],
  ['#ffb01f', '#ff2e97', '#4b1fd1', '#1ef2e3'],
  ['#120a5c', '#ff2e97', '#7cffcb', '#ff5e3a'],
].map((p) => p.map((c) => new THREE.Color(c)));

const U = {
  time: { value: 0 }, flow: { value: 0 }, wave: { value: new THREE.Vector4(0, 0.19, 0.15, 0) },
  c0: { value: PALETTES[0][0].clone() }, c1: { value: PALETTES[0][1].clone() }, c2: { value: PALETTES[0][2].clone() }, c3: { value: PALETTES[0][3].clone() },
  lightDir: { value: LIGHT.clone() }, marble: { value: marbleTex }, gtex: { value: marbleTex }, stex: { value: marbleTex }, wtex: { value: marbleTex },
  art: { value: marbleTex }, artRect: { value: new THREE.Vector4() }, artUV: { value: new THREE.Vector4(1, 1, 0, 0) }, artK: { value: 0 },      // the picture painted into the start floor
  gmix: { value: 0 }, gover: { value: 0 }, wmix: { value: 0 },
  ball: { value: V() }, ballR: { value: BALL_R }, goal: { value: V(0, 0, 12) }, feedGlow: { value: 0 }, cs: { value: CS },
};
const terrain = createTerrain(); Object.assign(U, terrain.uniforms);      // the living floor: every material that sits on the course moves with it
const WAVE = terrain.glsl;
terrain.onRipple = sound.ripple; terrain.onBeat = sound.beat;
const RAMP = /* glsl */`
  uniform vec3 c0, c1, c2, c3;
  vec3 ramp(float t){
    t = fract(t) * 4.0; float f = smoothstep(0.15, 0.85, fract(t)); float i = floor(t);
    if (i < 0.5) return mix(c0, c1, f);
    if (i < 1.5) return mix(c1, c2, f);
    if (i < 2.5) return mix(c2, c3, f);
    return mix(c3, c0, f);
  }`;

const mats = {
  top: new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      attribute vec3 kd; ${WAVE}
      varying vec3 vW, vN, vKd; varying vec2 vUv;
      void main(){
        vec3 p = position; float ph = wave.y * p.x + wave.z * p.z + wave.w;
        p.y += floorD(position); float c = wave.x * cos(ph);
        vW = p; vN = normalize(normal - vec3(c * wave.y + fTilt.x, 0.0, c * wave.z + fTilt.y)); vKd = kd; vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D marble, gtex, stex; uniform float time, flow, gmix, gover, cs, ballR, feedGlow;
      uniform vec3 lightDir, ball, goal; uniform sampler2D art; uniform vec4 artRect, artUV; uniform float artK;
      ${RAMP}
      varying vec3 vW, vN, vKd; varying vec2 vUv;
      void main(){
        vec3 N = normalize(vN);
        vec3 Vd = normalize(cameraPosition - vW);
        vec2 ij = floor(vW.xz / cs - vUv + 0.5);
        float par = mod(ij.x + ij.y, 2.0);
        // airbrushed colour fields, slow and soft, running the whole length of the course
        vec2 q = vW.xz * 0.045;
        float f1 = sin(q.x * 1.3 + sin(q.y * 1.7 + time * 0.07) * 1.6 + flow * 6.0);
        float f2 = sin(q.y * 1.1 + sin(q.x * 1.9 - time * 0.05) * 1.4 + vW.y * 0.09);
        vec3 col = ramp(0.28 * f1 + 0.17 * f2 + vW.y * 0.013 + flow) * 0.66;
        float g = texture2D(marble, vW.xz * 0.034 + 0.02 * vec2(sin(vW.z * 0.21 + time * 0.3), sin(vW.x * 0.19 - time * 0.27))).g;
        col *= 0.82 + 0.36 * g;
        col += vec3(1.0, 0.9, 1.0) * smoothstep(0.035, 0.0, abs(g - 0.5)) * 0.2;
        if (gmix > 0.001) col = mix(col, texture2D(gtex, vW.xz * 0.028).rgb * 0.82, gmix);
        col *= 0.84 + 0.24 * par;
        if (gover > 0.001) col = mix(col, texture2D(stex, vW.xz * 0.06).rgb * 0.85, gover);

        float k = vKd.x; vec2 uv = vUv;
        if (k > 0.5 && k < 1.5) {                                   // ice
          float streak = smoothstep(0.72, 1.0, sin((vW.x + vW.z) * 1.7 + sin(vW.x * 0.6) * 2.0));
          col = mix(col, vec3(0.6, 0.9, 1.0), 0.74) + vec3(0.6, 0.7, 0.8) * streak * 0.4;
        } else if (k > 1.5 && k < 2.5) {                            // something sticky
          col = mix(col, vec3(0.75, 0.05, 0.4), 0.7) * (0.8 + 0.2 * sin(vW.x * 3.0) * sin(vW.z * 3.0));
        } else if (k > 2.5 && k < 3.5) {                            // boost: arrows that will not wait for you
          vec2 d = vKd.yz; float along = dot(uv - 0.5, d), across = dot(uv - 0.5, vec2(-d.y, d.x));
          float ch = fract((along - abs(across) * 0.9) * 2.0 - time * 2.4);
          float a = smoothstep(0.0, 0.1, ch) * smoothstep(0.6, 0.48, ch);
          col = mix(vec3(0.03, 0.0, 0.09), vec3(1.7, 1.3, 0.3), a);
        } else if (k > 3.5 && k < 4.5) {                            // a pillow that throws you
          float r = length(uv - 0.5) * 2.0; float rings = 0.5 + 0.5 * sin(r * 13.0 - time * 8.0);
          col = mix(col, mix(vec3(1.6, 0.2, 0.8), vec3(1.1, 1.0, 1.1), rings), smoothstep(1.0, 0.9, r));
        } else if (k > 4.5 && k < 5.5) {                            // the moon's dinner plate
          vec2 o = vW.xz - goal.xy; float d = length(o); float ang = atan(o.y, o.x);
          float ring = smoothstep(0.6, 0.0, abs(d - goal.z * 0.8)) * (0.55 + 0.45 * step(0.0, sin(ang * 14.0 + time * 2.5)));
          float inside = 1.0 - smoothstep(goal.z * 0.1, goal.z, d);
          col = mix(col, vec3(0.05, 0.01, 0.12), 0.6) + vec3(1.0, 0.86, 0.5) * (ring * (1.0 + feedGlow * 1.5) + inside * (0.18 + 0.3 * feedGlow));
        } else if (k > 5.5 && k < 6.5) {                            // somewhere safe: checkerboard
          float c = mod(floor(uv.x * 2.0) + floor(uv.y * 2.0), 2.0);
          col = mix(vec3(0.03, 0.0, 0.08), vec3(0.86, 0.84, 0.93), c);
        } else if (k > 6.5 && k < 7.5) {                            // a road. look both ways.
          float hz = step(0.5, fract((vW.x + vW.z) * 0.25));
          col = mix(vec3(0.04, 0.01, 0.09), vec3(1.25, 0.95, 0.12), hz * 0.85);
        } else if (k > 7.5 && k < 8.5) {                            // pinball steel: brushed, with the sky in it
          vec2 d = vKd.yz; float along = dot(vW.xz, d), across = dot(vW.xz, vec2(-d.y, d.x));
          float brush = 0.5 + 0.5 * sin(across * 40.0 + sin(along * 0.7) * 2.0) * sin(across * 13.0 + 1.7);
          vec3 R = reflect(-Vd, N); float h = R.y + 0.12 * sin(along * 0.5 + time * 0.4);
          vec3 st = mix(vec3(0.10, 0.06, 0.26), vec3(0.34, 0.78, 0.95), smoothstep(-0.1, 0.5, h));
          st = mix(st, vec3(1.0, 0.55, 0.8), smoothstep(0.45, 0.8, h)); st = mix(st, vec3(1.0, 0.97, 0.9), smoothstep(0.8, 0.98, h));
          col = mix(st, col, 0.14) * (0.86 + 0.14 * brush);
          float riv = length(fract(vec2(along, across) * 0.5) - 0.5); col += vec3(0.5) * smoothstep(0.07, 0.04, riv) * step(0.38, abs(uv.x - 0.5) + abs(uv.y - 0.5));
        } else if (k > 8.5 && k < 9.5) {                            // a belt that is going somewhere whether you are or not
          vec2 d = vKd.yz; float along = dot(vW.xz, d), across = dot(uv - 0.5, vec2(-d.y, d.x));
          float slat = fract(along * 0.5 - time * 3.5); float a = smoothstep(0.0, 0.06, slat) * smoothstep(0.5, 0.44, slat);
          col = mix(vec3(0.05, 0.02, 0.1), vec3(0.95, 0.9, 0.82), a * 0.9) * (0.75 + 0.25 * step(abs(across), 0.42));
          col = mix(col, vec3(1.5, 0.25, 0.7), step(0.44, abs(across)) * 0.8);
        }
        // seams between tiles
        vec2 e = min(uv, 1.0 - uv); float edge = min(e.x, e.y);
        col = mix(col, col * 0.4 + c2 * 0.22, smoothstep(0.035, 0.012, edge) * 0.8);

        col *= 0.6 + 0.5 * max(dot(N, lightDir), 0.0);
        col += pow(max(dot(N, normalize(lightDir + Vd)), 0.0), 60.0) * 0.16;
        // the page you woke up on: painted into the floor itself, so it can never part from it however the floor moves
        if (artK > 0.001 && k > 5.5 && k < 6.5) {
          vec2 a = vec2(0.5 - (vW.z - artRect.y) * artRect.w, 0.5 - (vW.x - artRect.x) * artRect.z);
          if (a.x > 0.0 && a.x < 1.0 && a.y > 0.0 && a.y < 1.0) col = mix(col, texture2D(art, a * artUV.xy + artUV.zw).rgb * (0.8 + 0.25 * max(dot(N, lightDir), 0.0)), artK);
        }
        // the marble's shadow
        float hgt = max(0.0, ball.y - ballR - vW.y);
        float sh = smoothstep(ballR * (1.3 + hgt * 0.05), ballR * 0.3, length(vW.xz - ball.xz)) * (0.6 / (1.0 + hgt * 0.14)) * step(vW.y, ball.y);
        col *= 1.0 - sh;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
  side: new THREE.ShaderMaterial({
    uniforms: U, alphaToCoverage: true,
    vertexShader: /* glsl */`
      attribute float toph, sk; ${WAVE}
      varying vec3 vW, vN; varying float vDepth, vSk;
      void main(){
        vec3 p = position; vDepth = toph - position.y; vSk = sk;
        p.y += floorD(position); vW = p; vN = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D wtex, stex; uniform float time, wmix, gover; uniform vec3 lightDir;
      ${RAMP}
      varying vec3 vW, vN; varying float vDepth, vSk;
      void main(){
        float d = vDepth, a = 1.0;
        // the cliffs come apart into slats as they fall away, like a striped sunset
        if (vSk > 0.5) {
          float f = clamp(d / 17.0, 0.0, 1.0);
          float slat = fract(d * 0.55 - time * 0.1), cut = f * f * 1.15 - 0.06, w = fwidth(d * 0.55) * 1.5;
          a = smoothstep(cut - w, cut + w, slat) * step(w * 2.0, 1.0 - slat + cut);
          if (a < 0.02) discard;
        }
        float u = vW.x + vW.z;
        vec3 base = ramp(u * 0.012 + vW.y * 0.02 + 0.3) * 0.42;
        vec3 col = mix(base * 1.5 + c0 * 0.1, vec3(0.03, 0.0, 0.09), smoothstep(0.0, 8.0, d));
        if (wmix > 0.001) col = mix(col, texture2D(wtex, vec2(u, vW.y) * 0.05).rgb * 0.62, wmix * (1.0 - 0.7 * smoothstep(0.0, 12.0, d)));
        if (gover > 0.001) col = mix(col, texture2D(stex, vec2(u, vW.y) * 0.06).rgb * 0.8, gover);
        // black neon laser grid
        float l = min(abs(fract(u * 0.5) - 0.5), abs(fract(vW.y * 0.5) - 0.5));
        vec3 lc = mix(c2, c0, 0.5 + 0.5 * sin(vW.y * 0.2 + time * 0.6));
        col += lc * (smoothstep(0.04, 0.012, l) * 1.3 + smoothstep(0.25, 0.0, l) * 0.1) * (1.0 - 0.75 * smoothstep(0.0, 14.0, d));
        col *= 0.5 + 0.65 * max(dot(vN, lightDir), 0.0);
        gl_FragColor = vec4(col, a);
      }`,
  }),
  rim: new THREE.ShaderMaterial({
    uniforms: U, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`${WAVE} varying vec3 vW; void main(){ vec3 p = position; p.y += floorD(position); vW = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`uniform float time; uniform vec3 c0, c2; varying vec3 vW;
      void main(){ float t = 0.5 + 0.5 * sin((vW.x + vW.z) * 0.35 - time * 2.2); gl_FragColor = vec4(mix(c2, vec3(1.0, 0.95, 1.0), 0.35 + 0.4 * t) * 1.55, 1.0); }`,
  }),
};
const chrome = (tint) => new THREE.ShaderMaterial({
  uniforms: { wave: U.wave, ...terrain.uniforms, tint: { value: new THREE.Color(tint) } },
  vertexShader: /* glsl */`${WAVE} varying vec3 vN, vW;
    void main(){
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); wp.y += floorD(wp.xyz);
      vN = normalize(mat3(instanceMatrix) * normal); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */`uniform vec3 tint; varying vec3 vN, vW;
    void main(){
      vec3 N = normalize(vN); vec3 R = reflect(-normalize(cameraPosition - vW), N); float h = R.y;
      vec3 col = mix(vec3(0.07, 0.02, 0.2), vec3(0.2, 0.85, 1.0), smoothstep(-0.25, 0.05, h));
      col = mix(col, vec3(1.0, 0.3, 0.7), smoothstep(0.02, 0.5, h)); col = mix(col, vec3(1.0, 0.96, 0.85), smoothstep(0.55, 0.95, h));
      gl_FragColor = vec4(col * tint, 1.0);
    }`,
});
mats.rail = chrome(0xffffff); mats.post = chrome(0xffc0e6);

// a laser grid a very long way down, so you can tell how high up you are
const seaU = { time: U.time, c0: U.c0, c2: U.c2, centre: { value: V() } };
const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: seaU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`uniform float time; uniform vec3 c0, c2, centre; varying vec3 vW;
    void main(){
      vec2 p = vW.xz / 16.0; vec2 g = abs(fract(p) - 0.5); float l = min(g.x, g.y);
      float w = fwidth(p.x) + fwidth(p.y);
      float line = smoothstep(0.5 - w * 1.2, 0.5 - w * 0.2, 0.5 - l) ;
      float halo = smoothstep(0.42, 0.5, 0.5 - l) * 0.12;
      float fade = 1.0 - smoothstep(180.0, 900.0, length(vW.xz - centre.xz));
      vec3 col = mix(c2, c0, 0.5 + 0.5 * sin(vW.x * 0.011 + vW.z * 0.008 + time * 0.3));
      gl_FragColor = vec4(col * (line * 0.5 + halo) * fade, 1.0);
    }`,
}));
sea.frustumCulled = false; sea.renderOrder = -1; scene.add(sea);

// ============================================================
//  the marble: an eye in a jar
// ============================================================
const ball = {
  p: V(0, 5, 0), v: V(), rad: BALL_R, size: 1, grounded: false, airT: 1, coyote: 0, gn: V(0, 1, 0), kind: 0, ax: 0, az: 0, lastY: 0,
  inv: 0, squash: 0, stun: 0, pi: 0, inWind: 0, gone: false, ride: null, plat: null, vis: 1,
  holder: new THREE.Group(), inner: new THREE.Group(), bubbles: new THREE.Group(),
  look: V(0, 5, 10), glance: 3, rollQ: new THREE.Quaternion(), slosh: V(), sloshV: V(), pv: V(),
};
const jarGeo = new THREE.SphereGeometry(BALL_R, 40, 28);
ball.glass = new THREE.Mesh(jarGeo, glassMat); ball.glass.renderOrder = 3;
ball.liquid = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 0.9, 32, 20), liquidMat); ball.liquid.renderOrder = 2;
ball.eye = lib.eyeball.clone(true); ball.eye.position.set(0, 0, 0); ball.eye.scale.setScalar(1.56);
{
  const bubMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  const bubGeo = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(bubGeo, bubMat); b.scale.setScalar(rand(0.035, 0.09)); b.renderOrder = 2;
    b.userData = { a: rand(6.28), r: rand(0.45, 0.8), h: rand(0.25, 0.75), s: rand(0.6, 1.6) };
    ball.bubbles.add(b);
  }
}
ball.inner.add(ball.eye, ball.liquid, ball.bubbles, ball.glass);
ball.holder.add(ball.inner);
// where the marble is, when something is in the way
ball.ghost = new THREE.Mesh(jarGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.5, 1.4), transparent: true, opacity: 0.4, depthFunc: THREE.GreaterDepth, depthWrite: false }));
ball.ghost.renderOrder = 6; ball.holder.add(ball.ghost);
scene.add(ball.holder);

// ============================================================
//  the course, and what the marble feels of it
// ============================================================
let course = null, courseMesh = null;
const gq = { ok: false, h: 0, nx: 0, ny: 1, nz: 0, k: 0, idx: -1, ax: 0, az: 0 };
const gq2 = { ok: false, h: 0, nx: 0, ny: 1, nz: 0, k: 0, idx: -1, ax: 0, az: 0 };
function groundY(x, z) { course.ground(x, z, gq2); return gq2.ok ? gq2.h : -1e9; }
// the floor holding still. everything that stands on the floor is placed with this, and floatOn() lifts it with the floor when it is drawn
function restY(x, z) { course.ground(x, z, gq2); return gq2.ok ? gq2.h0 : -1e9; }
// how far the floor at (x, z) has moved from where it rests
function floorLift(x, z, y) { const w = course.wave; return (w.amp > 0 ? w.amp * Math.sin(w.kx * x + w.kz * z + w.ph) : 0) + terrain.d(x, z, y); }
const fixed = new WeakSet(), floated = [], _fb = new THREE.Box3(), _fq = new THREE.Quaternion(), _fn = V(), UP = V(0, 1, 0); let fixedDone = false;
// ---- flat things lying on the floor: rings, glows, arrows, plates, shadows.
// The floor does not only rise and fall, it bends: it dips under the marble and ripples when you land. A flat ring lifted as one
// piece cannot follow that, and its edges go under. So anything flat and lying on the floor is drawn the way the floor is:
// every point of it is moved by the floor's own displacement, in its shader. Such a mesh is held at its resting place
// (whatever its parent is doing) and given a copy of its material that knows about the floor.
const rideMats = new WeakMap(), rideFix = [], _rb = new THREE.Box3(), _rq = new THREE.Quaternion(); let rideTick = 0;
function rideMat(m0) {
  let m = rideMats.get(m0); if (m !== undefined) return m;
  if (m0.isRawShaderMaterial || (m0.isShaderMaterial && /floorD|uniform vec4 wave/.test(m0.vertexShader))) { rideMats.set(m0, null); return null; }
  m = m0.clone(); if (m0.isShaderMaterial) m.uniforms = m0.uniforms;      // the same uniforms, so whatever animates the original animates this
  const prev = m0.onBeforeCompile, key = m0.customProgramCacheKey ? m0.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, terrain.uniforms, { wave: U.wave });
    sh.vertexShader = WAVE + '\n' + sh.vertexShader.replace(/void\s+main\s*\(\s*\)/, 'void rideMain()')
      + '\nvoid main(){ rideMain(); vec4 rw = modelMatrix * vec4(position, 1.0); gl_Position += projectionMatrix * viewMatrix * vec4(0.0, floorD(rw.xyz) + 0.03, 0.0, 0.0); }';
  };
  m.customProgramCacheKey = () => key + '|ride';
  m.userData = { o: m0, op: m0.opacity, cs: -1 };
  rideMats.set(m0, m); return m;
}
// which meshes under `root` are flat, lying on the floor, and the kind of thing that should bend with it
function rideScan(root) {
  const old = root.userData.rl; if (old) for (const o of old) if (o.userData.rm0 && o.material === rideMats.get(o.userData.rm0)) o.material = o.userData.rm0;
  const list = []; root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || !o.visible || o.userData.noFloat) return;
    const m0 = o.material; if (!m0 || Array.isArray(m0) || !(m0.transparent || m0.isMeshBasicMaterial)) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox || g.boundingBox.isEmpty()) return;
    _rb.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    const h = _rb.max.y - _rb.min.y, w = Math.max(_rb.max.x - _rb.min.x, _rb.max.z - _rb.min.z); if (h > 0.15 || w < 0.8 || w > 40) return;
    const fy = restY((_rb.min.x + _rb.max.x) / 2, (_rb.min.z + _rb.max.z) / 2); if (fy < -1e8 || Math.abs(_rb.min.y - fy) > 0.3) return;
    const rm = rideMat(m0); if (!rm) return;
    o.userData.rm0 = m0; o.material = rm; list.push(o);
  });
  return (root.userData.rl = list);
}
function rideSync(list) {
  for (const o of list) {
    const c = o.material, m0 = c.userData && c.userData.o; if (!m0) continue;
    if (m0.opacity !== c.userData.op) c.userData.op = c.opacity = m0.opacity;
    if (m0.color) { const cs = m0.color.r + m0.color.g * 1.7 + m0.color.b * 3.1; if (cs !== c.userData.cs) { c.userData.cs = cs; c.color.copy(m0.color); } }
    if (c.map !== m0.map && m0.map !== undefined) { c.map = m0.map; c.needsUpdate = true; }
    c.visible = m0.visible;
  }
}
// One thing standing on the floor, moved to where the floor is now. Three rules:
//  · a group that sits at the origin and holds things placed about the level (a pair of lamps, a row of pegs) is not one thing:
//    each of its children is floated on its own, or the far one would sink while the near one hovered
//  · short things (lamps, rings, plates, signs lying on the floor) also lean with the floor's slope, so a flat ring on a tilted
//    floor lies on it instead of cutting through it. tall things stay upright: their tops would swing about
//  · everything rides a hair above the floor, so nothing flat is ever level with it
function floatOne(o, deep = 0) {
  if (fixed.has(o) || o.userData.noFloat || !o.visible) return;
  let x, y, z; const own = o.position.x * o.position.x + o.position.z * o.position.z > 1e-4;
  if (own) { x = o.position.x; y = o.position.y; z = o.position.z; }
  else {
    if (deep < 2 && !o.isMesh && o.children.length > 1 && o.userData.fsplit !== false) {
      if (o.userData.fsplit === undefined) o.userData.fsplit = o.quaternion.w > 0.9999 && Math.abs(o.scale.x - 1) < 1e-3 && Math.abs(o.position.y) < 1e-3 && o.children.some((c) => c.position.x * c.position.x + c.position.z * c.position.z > 1e-4);
      if (o.userData.fsplit) { for (const c of o.children) floatOne(c, deep + 1); return; }
    }
    let a = o.userData.fa;
    if (a === undefined) { _fb.setFromObject(o); a = o.userData.fa = _fb.isEmpty() ? null : [(_fb.min.x + _fb.max.x) / 2, _fb.min.y, (_fb.min.z + _fb.max.z) / 2]; }
    if (!a) return; x = a[0]; y = a[1]; z = a[2];
  }
  let rl = o.userData.rl; if (rl === undefined || (rideTick + o.id) % 90 === 0) rl = rideScan(o);
  if (rl.length) { rideSync(rl); if (rl[0] === o) return; }      // a flat thing on its own: its shader does all of it
  const d = floorLift(x, z, y); if (d === 0 && !terrain.on) return;
  if (rl.length) { o.updateMatrixWorld(true); for (const r of rl) (r.userData.rw || (r.userData.rw = new THREE.Matrix4())).copy(r.matrixWorld); }
  o.userData.fd = d + 0.03; o.position.y += o.userData.fd; o.userData.ft = false;
  if (own && terrain.on) {
    let hgt = o.userData.fh;
    if (hgt === undefined) { o.position.y -= o.userData.fd; _fb.setFromObject(o); hgt = o.userData.fh = _fb.isEmpty() ? 99 : _fb.max.y - _fb.min.y; o.position.y += o.userData.fd; }
    if (hgt < 3.6) {
      const gx = (floorLift(x + 0.6, z, y) - floorLift(x - 0.6, z, y)) / 1.2, gz = (floorLift(x, z + 0.6, y) - floorLift(x, z - 0.6, y)) / 1.2, g2 = gx * gx + gz * gz;
      if (g2 > 1e-5) {
        const k = g2 > 0.16 ? 0.4 / Math.sqrt(g2) : 1;      // never more than about twenty degrees
        // keep the angles exactly as the game set them: putting a quaternion back rewrites all three, and anything that
        // then turns by setting rotation.y alone (flippers, spinners) ends up upside down
        if (!o.userData.fq) o.userData.fq = new THREE.Euler();
        o.userData.fq.copy(o.rotation); o.userData.ft = true;
        _fq.setFromUnitVectors(UP, _fn.set(-gx * k, 1, -gz * k).normalize()); o.quaternion.premultiply(_fq);
      }
    }
  }
  // the flat parts of it stay exactly where they rest: their shader moves them, and must not be moved twice
  if (rl.length) { o.updateMatrixWorld(true); for (const r of rl) { r.matrix.copy(r.parent.matrixWorld).invert().multiply(r.userData.rw); r.matrixAutoUpdate = false; r.matrixWorldNeedsUpdate = true; rideFix.push(r); } }
  floated.push(o);
}
function floatOn() {
  if (!course) return; rideTick++;
  const lv = things && things.kit ? things.kit.level : null;
  for (const o of scene.children) { if (o === lv) { for (const c of o.children) floatOne(c); } else floatOne(o); }
  if ((ball.ride || ball.plat) && !ball.gone) { const d = floorLift(ball.p.x, ball.p.z, ball.p.y - ball.rad); ball.holder.position.y += d; ball.holder.userData.fd = d; ball.holder.userData.ft = false; floated.push(ball.holder); }
}
function floatOff() { for (const r of rideFix) r.matrixAutoUpdate = true; rideFix.length = 0; for (const o of floated) { o.position.y -= o.userData.fd; if (o.userData.ft) o.rotation.copy(o.userData.fq); } floated.length = 0; }

const movers = [];     // round things the marble can bump into: { x, z, r, top, vx, vz, e, kick, hit, off, pass, stomp, breakV }
function addCollider(c) { c.hit = c.hit || 0; movers.push(c); return c; }
function removeCollider(c) { const i = movers.indexOf(c); if (i >= 0) movers.splice(i, 1); }
const winds = [];      // { x, z, y, dx, dz, half, reach, power }

// floors that move: rafts, see-saws, trapdoors, drawbridges. A flat slab with a heading (dx, dz), half sizes, a slope along
// its heading (sl) and whatever velocity its owner gives it. The marble stands on the highest floor underneath it.
const plats = [];
function addPlat(o) {
  const P = Object.assign({ x: 0, y: 0, z: 0, dx: 1, dz: 0, hx: 2, hz: 2, th: 0.6, sl: 0, w: 0, vx: 0, vy: 0, vz: 0, off: false, fence: false, gap: 0, kind: 0, hold: false, on: 0 }, o);
  plats.push(P); return P;
}
function removePlat(P) { const i = plats.indexOf(P); if (i >= 0) plats.splice(i, 1); if (ball.plat === P) ball.plat = null; for (const e of eyes) if (e.plat === P) e.plat = null; }
const pq = { P: null, lx: 0, h: -1e9 };
function platsPass(p, v, r) {
  pq.P = null; pq.h = -1e9;
  for (let i = 0; i < plats.length; i++) {
    const P = plats[i]; if (P.off) continue;
    const ox = p.x - P.x, oz = p.z - P.z; if (Math.abs(ox) > P.hx + P.hz + r || Math.abs(oz) > P.hx + P.hz + r) continue;
    let lx = ox * P.dx + oz * P.dz, lz = -ox * P.dz + oz * P.dx;
    if (Math.abs(lx) <= P.hx && Math.abs(lz) <= P.hz) {
      if (p.y < P.y + P.sl * lx - 0.7) continue;                           // underneath it
      if (P.fence && p.y - r < P.y + P.sl * lx + 1.6) {                    // a raft under way keeps its passenger
        // gap: which end is open — -1 the near end, 1 the far end, 2 both, 0 neither
        const mx = Math.max(0, P.hx - 0.9), mz = Math.max(0, P.hz - 0.9);
        const nlx = clamp(lx, P.gap === -1 || P.gap === 2 ? -1e9 : -mx, P.gap === 1 || P.gap === 2 ? 1e9 : mx), nlz = clamp(lz, -mz, mz);
        if (nlx !== lx || nlz !== lz) {
          let vlx = v.x * P.dx + v.z * P.dz, vlz = -v.x * P.dz + v.z * P.dx;
          if (nlx !== lx && vlx * lx > 0) vlx *= -0.3;
          if (nlz !== lz && vlz * lz > 0) vlz *= -0.3;
          v.x = vlx * P.dx - vlz * P.dz; v.z = vlx * P.dz + vlz * P.dx; lx = nlx; lz = nlz;
          p.x = P.x + lx * P.dx - lz * P.dz; p.z = P.z + lx * P.dz + lz * P.dx;
        }
      }
      const top = P.y + P.sl * lx;
      if (top > pq.h) { pq.P = P; pq.lx = lx; pq.h = top; }
    } else {
      const qx = clamp(lx, -P.hx, P.hx), qz = clamp(lz, -P.hz, P.hz), ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
      if (d2 >= r * r) continue;
      const top = P.y + P.sl * qx;
      if (p.y - r > top - STEP || p.y + r < top - P.th) continue;          // high enough to ride up onto it, or passing underneath
      const dy = p.y - top; let rr = r;
      if (dy > 0) { rr = Math.sqrt(Math.max(0, r * r - dy * dy)); if (d2 >= rr * rr) continue; }
      const d = Math.sqrt(d2) || 1e-4, nlx = ex / d, nlz = ez / d, pen = rr - d;
      const nx = nlx * P.dx - nlz * P.dz, nz = nlx * P.dz + nlz * P.dx;
      p.x += nx * pen; p.z += nz * pen;
      const vn = (v.x - P.vx) * nx + (v.z - P.vz) * nz;
      if (vn < 0) { v.x -= 1.3 * vn * nx; v.z -= 1.3 * vn * nz; }
    }
  }
}

let clinkT = 0;
function clink(v) {
  if (clinkT > 0 || !A.ctx || G.attract) return; clinkT = 0.09;
  const k = clamp(v / 18, 0.15, 1);
  A.tone(rand(1500, 2100), { type: 'triangle', dur: 0.09, vol: 0.12 * k, wet: true }); A.noise({ dur: 0.04, vol: 0.14 * k, freq: 2400, q: 1.2 });
}
function thump(v) { if (!A.ctx || G.attract) return; const k = clamp(v / 20, 0.2, 1); A.tone(88, { dur: 0.2, vol: 0.3 * k, slide: -40 }); A.noise({ dur: 0.1, vol: 0.2 * k, freq: 300, type: 'lowpass' }); }

function wallsPass(c, p, v, r, b) {
  const ci = Math.floor(p.x / CS), cj = Math.floor(p.z / CS), own = c.idx(ci, cj);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    if (i === ci && j === cj) continue;
    const q = c.idx(i, j); if (q < 0) continue;
    const qx = clamp(p.x, i * CS, (i + 1) * CS), qz = clamp(p.z, j * CS, (j + 1) * CS);
    const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    const top = c.heightIn(q, qx, qz);
    if (own >= 0 && top <= c.heightIn(own, qx, qz) + STEP) continue;       // the same floor, or a lip small enough to ride up
    if (top <= p.y - r + STEP) continue;                                   // coming off a raft or a ramp at floor height: not a wall
    const dy = p.y - top; let rr = r;
    if (dy > 0) { if (dy >= r) continue; rr = Math.sqrt(r * r - dy * dy); if (d2 >= rr * rr) continue; }
    const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d, pen = rr - d;
    p.x += nx * pen; p.z += nz * pen;
    const vn = v.x * nx + v.z * nz;
    if (vn < 0) { v.x -= 1.4 * vn * nx; v.z -= 1.4 * vn * nz; if (vn < -5) { clink(-vn); b.squash = Math.max(b.squash, Math.min(0.6, -vn / 30)); } }
  }
}
function railsPass(c, p, v, r) {
  if (!c.rails.length) return;
  const ci = Math.floor(p.x / CS) - c.i0, cj = Math.floor(p.z / CS) - c.j0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    if (i < 0 || j < 0 || i >= c.W || j >= c.H) continue;
    const list = c.railsBy.get(i + j * c.W); if (!list) continue;
    for (let n = 0; n < list.length; n++) {
      const s = list[n], ex = s.x2 - s.x1, ez = s.z2 - s.z1;
      const t = clamp(((p.x - s.x1) * ex + (p.z - s.z1) * ez) / (ex * ex + ez * ez), 0, 1);
      const dx = p.x - (s.x1 + ex * t), dz = p.z - (s.z1 + ez * t), d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      const top = s.y1 + (s.y2 - s.y1) * t + RAIL_H;
      if (p.y + r < top - RAIL_H - 0.6) continue;
      const dy = p.y - top; let rr = r;
      if (dy > 0) { if (dy >= r) continue; rr = Math.sqrt(r * r - dy * dy); if (d2 >= rr * rr) continue; }
      const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d, pen = rr - d;
      p.x += nx * pen; p.z += nz * pen;
      const vn = v.x * nx + v.z * nz;
      if (vn < 0) { v.x -= 1.45 * vn * nx; v.z -= 1.45 * vn * nz; if (vn < -4) clink(-vn); }
    }
  }
}
function moversPass(p, v, r, b) {
  const main = b === ball;
  for (let i = 0; i < movers.length; i++) {
    const c = movers[i]; if (c.off) continue;
    const dx = p.x - c.x, dz = p.z - c.z, rr0 = c.r + r, d2 = dx * dx + dz * dz;
    if (d2 >= rr0 * rr0) continue;
    if (p.y - r >= c.top || (c.bot !== undefined && p.y + r <= c.bot)) continue;
    // a spare eye only sets off the things that are there to be played with. whatever bites, bites the one you are.
    const tell = main || c.toy;
    // coming down on top of it
    if (c.stomp !== undefined && v.y < -1.5 && p.y > c.top - 0.3) { if (tell) c.stomp++; v.y = HOP * 0.85; b.coyote = 0; continue; }
    let rr = rr0;
    if (p.y > c.top) { const dy = p.y - c.top; rr = c.r + Math.sqrt(Math.max(0, r * r - dy * dy)); if (d2 >= rr * rr) continue; }
    const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d;
    const vn = (v.x - (c.vx || 0)) * nx + (v.z - (c.vz || 0)) * nz;
    if (tell) { c.nx = nx; c.nz = nz; }
    if (c.pass) { if (tell) { c.hit++; c.hitV = Math.max(c.hitV || 0, -vn); } continue; }
    if (c.breakV && tell && (-vn > c.breakV || ball.size > 1.4)) { c.broken = true; c.off = true; c.hit++; c.hitV = -vn; c.bvx = v.x; c.bvz = v.z; v.x *= 0.86; v.z *= 0.86; continue; }
    const pen = rr - d; p.x += nx * pen; p.z += nz * pen;
    if (vn < 0) { const e = c.e === undefined ? 0.4 : c.e; v.x -= (1 + e) * vn * nx; v.z -= (1 + e) * vn * nz; }
    if (c.kick) { v.x += nx * c.kick; v.z += nz * c.kick; v.y = Math.max(v.y, c.kick * 0.4); }
    if (tell) { c.hit++; c.hitV = Math.max(c.hitV || 0, -vn); }
  }
}

function physics(h, b) {
  const c = course, p = b.p, v = b.v, r = b.rad;
  const active = G.state === 'roll' && b.stun <= 0;
  const on = b.grounded, k = on ? b.kind : 0;
  const slip = on && (k === KIND.ICE || F.fric < 0.5);
  v.y -= GRAV * F.grav * h;
  if (on) {
    v.x += F.tiltX * h; v.z += F.tiltZ * h;
    if (k === KIND.BOOST && v.x * b.ax + v.z * b.az < BOOST_MAX) { v.x += b.ax * BOOST * h; v.z += b.az * BOOST * h; }
    else if (k === KIND.BELT) { p.x += b.ax * BELT_V * h; p.z += b.az * BELT_V * h; }
  }
  for (let i = 0; i < winds.length; i++) {
    const w = winds[i], ox = p.x - w.x, oz = p.z - w.z;
    if (Math.abs(-ox * w.dz + oz * w.dx) < w.half && Math.abs(ox * w.dx + oz * w.dz) < w.reach && Math.abs(p.y - w.y) < 6) { v.x += w.dx * w.power * h; v.z += w.dz * w.power * h; b.inWind = 0.15; }
  }
  // steering: a marble has no brakes, only opinions
  const ix = active ? input.wx : 0, iz = active ? input.wz : 0, il = Math.hypot(ix, iz);
  if (il > 0.01) {
    const dx = ix / il, dz = iz / il, along = v.x * dx + v.z * dz;
    let a = ACC * F.acc * Math.min(1, il) * clamp((VMAX * F.speed - along) / 4, 0, 1);
    if (along < 0) a *= 1.7;
    if (!on) a *= 0.3; else if (slip) a *= 0.22; else if (k === KIND.STICKY) a *= 0.6;
    if (on) { const n = b.gn, dn = dx * n.x + dz * n.z; v.x += (dx - n.x * dn) * a * h; v.y -= n.y * dn * a * h; v.z += (dz - n.z * dn) * a * h; }
    else { v.x += dx * a * h; v.z += dz * a * h; }
  }
  if (on) {
    const fr = G.state === 'feed' || G.state === 'slot' ? 5 : slip ? 0.03 : k === KIND.STICKY ? 4.5 : il > 0.01 ? FRICTION * 0.6 : FRICTION * 1.7;
    const f = Math.exp(-fr * h); v.x *= f; v.z *= f;
  }
  if (active && input.jumpBuf > 0 && !F.noJump && (b.coyote > 0 || (b === ball && cards.airHop()))) {
    v.y = HOP * F.jump; b.coyote = 0; b.airT = 1; b.grounded = false; b.squash = -0.5;
    if (b === ball) { input.jumpBuf = 0; sfx('jump'); }       // the spare eyes hop when you do: they go first, and you use the press up
  }
  p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;

  wallsPass(c, p, v, r, b); railsPass(c, p, v, r); moversPass(p, v, r, b); platsPass(p, v, r);

  c.ground(p.x, p.z, gq);
  // a moving floor, if there is one under the marble and it is the higher of the two
  let pl = null, pvx = 0, pvy = 0, pvz = 0;
  if (pq.P && (!gq.ok || pq.h > gq.h)) {
    pl = pq.P; const g = pl.sl, l = 1 / Math.sqrt(g * g + 1);
    gq.ok = true; gq.h = pq.h; gq.nx = -g * pl.dx * l; gq.ny = l; gq.nz = -g * pl.dz * l; gq.k = pl.kind; gq.idx = -2; gq.ax = pl.dx; gq.az = pl.dz;
    pvx = pl.vx; pvy = pl.vy + pl.w * pq.lx; pvz = pl.vz;
  }
  let touching = false;
  if (gq.ok) {
    const dist = (p.y - gq.h) * gq.ny;
    if (dist < r) {
      const pen = r - dist; p.x += gq.nx * pen; p.y += gq.ny * pen; p.z += gq.nz * pen;
      const vn = (v.x - pvx) * gq.nx + (v.y - pvy) * gq.ny + (v.z - pvz) * gq.nz;
      if (gq.k === KIND.BOUNCE) {
        if (vn < 0) { v.x -= vn * gq.nx; v.z -= vn * gq.nz; }
        v.y = BOUNCE_V; b.squash = 1; b.bounced = true;
      } else if (vn < 0) {
        const e = vn < -7 ? 0.3 : 0;
        v.x -= (1 + e) * vn * gq.nx; v.y -= (1 + e) * vn * gq.ny; v.z -= (1 + e) * vn * gq.nz;
        if (vn < -5) b.landed = Math.max(b.landed || 0, -vn);
      }
      touching = gq.k !== KIND.BOUNCE;
    } else if (dist < r + 0.08 && b.airT < 0.06) touching = true;
    else if (pl && b.plat === pl && dist < r + 0.35 && v.y - pvy < 2) { p.y -= (dist - r) * gq.ny; v.y = Math.min(v.y, pvy); touching = true; }   // a floor that sinks takes you with it
  }
  if (touching) {
    b.airT = 0; b.gn.set(gq.nx, gq.ny, gq.nz); b.kind = gq.k; b.ax = gq.ax; b.az = gq.az; b.coyote = 0.1; b.lastY = p.y;
    if (pl) { p.x += pl.vx * h; p.z += pl.vz * h; pl.on = 0.12; }
    b.plat = pl;
  } else { b.airT += h; b.coyote -= h; }
  b.grounded = b.airT < 0.06;
  if (!b.grounded) b.plat = null;
}

// ============================================================
//  teeth: lying about, in tow, and on their way into the moon
// ============================================================
const trail = []; let trailAcc = 0, toothGo = 0, toothGap = 1, toothPh = 0;
const chain = [];      // { t, gold }
const pickups = [];    // { t, x, y, z, base, alt, gold, loose, life, vx, vy, vz, grace, phase }
const flying = [];

const toothPool = { n: [], g: [] };
function getTooth(gold) {
  const pool = gold ? toothPool.g : toothPool.n;
  let t = pool.pop();
  if (!t) {
    const holder = new THREE.Group(); holder.userData.noFloat = true; const model = lib.tooth.clone(true);
    if (gold) model.traverse((o) => { if (o.isMesh && o.material.name === 'tooth_enamel') o.material = goldMat; });
    holder.add(model);
    t = { holder, model, gold };
  }
  t.model.position.set(0, 0, 0); t.model.rotation.set(0, 0, 0); t.model.scale.setScalar(1.25); t.holder.rotation.set(0, 0, 0); t.holder.visible = true;
  scene.add(t.holder);
  return t;
}
function freeTooth(t) { scene.remove(t.holder); (t.gold ? toothPool.g : toothPool.n).push(t); }

let lastBase = 0;
function addPickup(x, z, gold = false, loose = false, alt = 0) {
  let base = restY(x, z);
  if (base < -1e8) { if (loose) base = ball.p.y - ball.rad; else base = lastBase; } else lastBase = base;
  const k = { t: getTooth(gold), x, z, y: base + 0.15 + alt, base, alt, gold, loose, life: loose ? 7 : 0, vx: 0, vy: loose ? rand(5, 9) : 0, vz: 0, grace: loose ? 0.5 : 0, phase: rand(6.28) };
  if (G.optNow) k.opt = true;
  pickups.push(k); if (!loose && !k.opt) G.teethLevel = (G.teethLevel || 0) + 1;      // how many teeth this level set out
  return k;
}
function removePickup(i) { freeTooth(pickups[i].t); pickups.splice(i, 1); }
function scatter(n) {
  if (cards && cards.has.rope) return;                      // tied on
  for (let i = 0; i < n && chain.length; i++) {
    const c = chain.pop(); const hp = c.t.holder.position; freeTooth(c.t);
    const k = addPickup(hp.x, hp.z, c.gold, true); k.back = true; G.teethGot = Math.max(0, (G.teethGot || 0) - 1); const a = rand(6.28), s = rand(4, 9); k.vx = Math.cos(a) * s; k.vz = Math.sin(a) * s; k.y = hp.y;
  }
}
// the moon, or something like it, eats everything you were towing
function eatChain() { const n = chain.length; while (chain.length) { const c = chain.pop(); burst(c.t.holder.position, 5, 5, COLS.CREAM, 0.4, 0.4); freeTooth(c.t); } return n; }
function collect(i) {
  const k = pickups[i]; pickups.splice(i, 1);
  if (!k.opt && (!k.loose || k.back)) G.teethGot = Math.min(G.teethLevel, (G.teethGot || 0) + 1);      // the level's own teeth, and any of them you dropped and picked up again
  if (chain.length >= MAX_CHAIN) { freeTooth(k.t); addScore(25); return; }
  if (!k.gold && cards.goldNext()) { freeTooth(k.t); k.t = getTooth(true); k.gold = true; }      // the tooth card
  chain.push({ t: k.t, gold: k.gold });
  if (chain.length > G.longest) G.longest = chain.length;
  addScore((k.gold ? 15 : 5) * (1 + Math.floor((G.flow || 0) * 4 + 1e-6))); G.pulse = Math.max(G.pulse, k.gold ? 0.35 : 0.14);
  _a.set(k.x, k.y + 0.8, k.z); burst(_a, k.gold ? 12 : 6, 6, k.gold ? COLS.GOLD : COLS.WHITE, 0.4, 0.4);
  sfx(k.gold ? 'gold' : 'collect', chain.length);
}
function clearTeeth() {
  G.teethLevel = 0; G.teethGot = 0;
  while (pickups.length) removePickup(pickups.length - 1);
  while (chain.length) freeTooth(chain.pop().t);
  while (flying.length) freeTooth(flying.pop().t);
}

// ============================================================
//  UI helpers
// ============================================================
const elAnn = $('announce'), elPops = $('popups'), elHint = $('hint');
function announce(text, sub = '') {
  if (G.attract) return;
  elAnn.innerHTML = '';
  const d = document.createElement('div'); d.className = 'line'; d.textContent = text;
  if (sub) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = sub; d.appendChild(s); }
  elAnn.appendChild(d);
}
const _pv = V();
function popup(text, worldPos, cls = '') {
  if (G.attract) return;
  _pv.copy(worldPos).project(camera);
  if (_pv.z > 1) return;
  let sx = _pv.x, sy = _pv.y;
  if (dream.uniforms.flip.value < 0) sx = -sx;
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = ((sx * 0.5 + 0.5) * innerWidth).toFixed(0) + 'px';
  el.style.top = ((-sy * 0.5 + 0.5) * innerHeight).toFixed(0) + 'px';
  elPops.appendChild(el);
  setTimeout(() => el.remove(), 1000);
  while (elPops.children.length > 14) elPops.firstChild.remove();
}
let hintTimer = 0, hintUp = 0; const hintQ = [];
// a hint gets at least 2.5 seconds on screen before the next one may take its place
function hint(text, secs = 5, now = false) {
  if (G.attract) return;
  if (!now && hintTimer > 0 && hintTimer < 1e8 && hintUp < 2.5) { if (hintQ.length < 3) hintQ.push([text, secs]); return; }
  elHint.textContent = text; elHint.classList.add('on'); hintTimer = secs; hintUp = 0;
}
const hud = { score: -1, best: -1, chain: -1, worth: -1, sleep: -1, dist: -1, waking: null, eyes: -1, ghost: undefined };
function chainWorth() {
  let w = 0; const n = chain.length;
  for (let i = 0; i < n; i++) w += 10 * (i + 1) * (chain[n - 1 - i].gold ? 3 : 1);
  return Math.round(w * F.mult);
}
function addScore(n) {
  n = Math.round(n * F.mult * (eyes.length ? 2 : 1)); G.score += n;
  if (G.attract) return n;
  const el = $('score'); el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 120);
  return n;
}
const above = (h = 3) => _pv.copy(ball.p).setY(ball.p.y + h).clone();

const DEPTH_LINES = [
  '', 'FALL ASLEEP', 'THE CLOCKS HAVE LEGS NOW', 'YOUR HANDS MISS YOU', 'THE FISH ARE COMMUTING', 'DO NOT BRAKE',
  'DO NOT COUNT THE FLAMINGOS', 'THE PIANO IS LISTENING', 'IT IS TUESDAY INSIDE THE MOON',
];
const DEEP_LINES = ['EVERY DOOR IS THE SAME DOOR', 'THE BATH IS NEARLY FULL', 'TEETH ARE JUST OUTSIDE BONES', 'DEEPER STILL', 'THE SKY BLINKED FIRST', 'NOBODY HERE IS ASLEEP BUT YOU', 'IT ALL RUNS DOWNHILL'];
const DIAGNOSES = [
  'Diagnosis: you were the tooth all along.', 'The moon will remember this.', 'Your alarm was a clock with legs. It always was.',
  'Go back to sleep. It is safer there.', 'The flamingos send their regards.', 'Somewhere, a piano closes its lid.',
  'The hands only wanted to wave.', 'You still owe the moon several teeth.', 'You were round. It was never going to end well.',
];
const FALL_LINES = ['MIND THE EDGE', 'THAT WAS THE SKY', 'GRAVITY NOTICED', 'THE FLOOR HAD ENDED', 'OOPS', 'A LONG WAY DOWN'];
function feedLine(n) {
  if (n >= 30) return 'THE MOON WEEPS WITH JOY';
  if (n >= 20) return 'OBSCENE DENTISTRY';
  if (n >= 13) return 'MAGNIFICENT';
  if (n >= 8) return 'THE MOON IS PLEASED';
  if (n >= 4) return 'DELICIOUS';
  if (n >= 1) return 'A SNACK';
  return 'THE MOON IS STILL HUNGRY';
}

// ============================================================
//  things that happen to the marble
// ============================================================
const talkBag = {}; let talkLater = null, lowSaid = false;
// the voice, between everything else: a line for what just happened, never two on top of each other
function talk(kind, chance = 1, force = false) {
  if (G.mode !== 'play' || G.attract || !TALK[kind]) return false;
  if ((!force && (G.talkCd || 0) > 0) || Math.random() > chance) return false;
  let b = talkBag[kind];
  if (!b || !b.length) { b = talkBag[kind] = TALK[kind].slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = b[i]; b[i] = b[j]; b[j] = t; } }
  const line = b.pop(); fever.thought(line, 5); fever.say(line, { vol: 0.9, rate: 0.9, soft: true }); G.talkCd = 6; return true;
}
G.talk = talk;
function talkTick(rdt) {
  G.talkCd = Math.max(0, (G.talkCd || 0) - rdt);
  if (talkLater) { talkLater.t -= rdt; if (talkLater.t <= 0) { const k = talkLater.kind; talkLater = null; talk(k, 1, true); } }
  if (G.mode === 'play' && !G.attract) { if (G.sleep < 25 && !lowSaid) { lowSaid = true; talk('low', 1, true); } else if (G.sleep > 45) lowSaid = false; }
}
function hurt(amount, label, heat = 0, dx = 0, dz = 0) {
  if ((G.mode !== 'play' && !G.attract) || ball.inv > 0 || G.state !== 'roll' || ball.ride) return false;
  amount = Math.max(1, Math.round(amount * Math.min(1, 0.5 + 0.1 * G.depth)));      // the first few dreams hit softer
  if (!G.attract) { amount = cards.onHurt(amount, label); if (amount <= 0) { ball.inv = 1.3; return false; } }      // a card took it
  ball.inv = 1.3; G.hurt = 1; G.shake = Math.max(G.shake, 0.6); G.hitstop = 0.06; G.flow = 0; talk('hit', 0.35);
  if (!G.attract) { G.sleep -= amount; fever.S.heat += heat * 0.5; fever.onHit(); }
  const l = Math.hypot(dx, dz);
  if (l > 0.01) { ball.v.x += (dx / l) * 9; ball.v.z += (dz / l) * 9; ball.v.y = Math.max(ball.v.y, 6); }
  scatter(Math.min(chain.length, 3));
  if (label) popup(label + ' · −' + amount + ' SLEEP', above(3), 'bad');
  sfx('hit'); burst(ball.p, 14, 9, COLS.RED, 0.5, 0.5);
  return true;
}
function glassBreak() {
  burst(ball.p, 30, 14, COLS.WHITE, 0.5, 0.7, 30); burst(ball.p, 16, 9, COLS.TEAL, 0.5, 0.6, 20);
  if (A.ctx && !G.attract) { for (let i = 0; i < 7; i++) A.tone(rand(1800, 5200), { type: 'triangle', dur: rand(0.1, 0.4), vol: 0.07, when: i * 0.02, wet: true }); A.noise({ dur: 0.3, vol: 0.3, freq: 5000, q: 0.7, type: 'highpass' }); }
}
// off the edge, or in pieces: back to the last bed
function lose(why, cost) {
  if (G.state !== 'roll') return;
  if (eyes.length && swapEye()) return;
  closeEyes(false);
  G.state = 'gone'; G.stateT = 0; ball.gone = true; G.falls++;
  const n = cards.has.rope ? 0 : Math.ceil(chain.length / 2); if (n) G.teethGot = Math.floor((G.teethGot || 0) / 2); for (let i = 0; i < n; i++) freeTooth(chain.pop().t);      // a fall costs half of what you were towing
  if (!G.attract) { G.sleep -= cost; fever.S.heat += 0.1; }
  G.grace = 15;                                   // the road back to where you fell is free, for a while
  G.hurt = 0.8; G.shake = Math.max(G.shake, 0.5);
  announce(why, '−' + cost + ' SLEEP' + (n ? ' · −' + n + ' TEETH' : ''));
  sfx('hit');
}
let rode = false; const rp = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
function respawn() {
  rode = false;
  const y = groundY(G.cp.x, G.cp.z);
  ball.p.set(G.cp.x, (y > -1e8 ? y : 0) + ball.rad + 3, G.cp.z); ball.v.set(0, 0, 0);
  ball.gone = false; ball.inv = 1.8; ball.stun = 0; ball.airT = 1; ball.grounded = false; ball.lastY = ball.p.y; ball.landed = 0; ball.ride = null; ball.plat = null; ball.vis = 1;
  G.state = 'roll'; G.stateT = 0; bot.hopped = -1;
  closeEyes(false);
  resetTrail(); findProgress(true);
  burst(ball.p, 18, 8, COLS.TEAL, 0.5, 0.6);
}
function resetTrail() {
  trail.length = 0; trailAcc = 0;
  for (let i = 0; i < 40; i++) trail.push({ x: ball.p.x, y: ball.p.y - ball.rad, z: ball.p.z });
}
function checkpoint(x, z, first) {
  if (G.cp.x === x && G.cp.z === z) return false;
  G.cp.x = x; G.cp.z = z;
  if (first) return false;
  if (G.mode === 'play') { G.sleep = Math.min(100, G.sleep + 7); const v = addScore(30); _a.set(x, ball.p.y + 3, z); popup('NIGHT LIGHT · +7 SLEEP', _a, 'teal'); sfx('door'); talk('bed', 0.7); G.pulse = Math.max(G.pulse, 0.4); void v; }
  return true;
}

// where along the course the marble has got to
function findProgress(global) {
  const P = course.path; let best = 1e18, bi = ball.pi;
  const a = global ? 0 : Math.max(0, ball.pi - 4), b = global ? P.length - 1 : Math.min(P.length - 1, ball.pi + 14);
  for (let i = a; i <= b; i++) { const dx = P[i].x - ball.p.x, dz = P[i].z - ball.p.z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
  ball.pi = bi; ball.pathD = Math.sqrt(best);
  // project onto the two segments either side for a smooth number
  let s = P[bi].s;
  if (bi < P.length - 1) {
    const A0 = P[bi], B0 = P[bi + 1], ex = B0.x - A0.x, ez = B0.z - A0.z, l2 = ex * ex + ez * ez || 1;
    const t = clamp(((ball.p.x - A0.x) * ex + (ball.p.z - A0.z) * ez) / l2, 0, 1); s = A0.s + (B0.s - A0.s) * t;
  }
  // where the road forks, the other road is the course too: it carries the same numbers along a different floor
  G.alt = null; G.shx = 0; G.shz = 0;
  if (course.alts && !global) for (const al of course.alts) {
    const Q = al.pts; let ab = best - 1, ai = -1;
    for (let i = 0; i < Q.length; i++) { const dx = Q[i].x - ball.p.x, dz = Q[i].z - ball.p.z, d = dx * dx + dz * dz; if (d < ab) { ab = d; ai = i; } }
    if (ai < 0) continue;
    let bd = 1e18;
    for (let j = Math.max(0, ai - 1); j <= ai && j < Q.length - 1; j++) {
      const A0 = Q[j], B0 = Q[j + 1], ex = B0.x - A0.x, ez = B0.z - A0.z, l2 = ex * ex + ez * ez || 1;
      const t = clamp(((ball.p.x - A0.x) * ex + (ball.p.z - A0.z) * ez) / l2, 0, 1), px = A0.x + ex * t - ball.p.x, pz = A0.z + ez * t - ball.p.z, d = px * px + pz * pz;
      if (d < bd) { bd = d; s = A0.s + (B0.s - A0.s) * t; }
    }
    best = ab; ball.pathD = Math.sqrt(ab); G.alt = al;
    let i = ball.pi; while (i < P.length - 1 && P[i].s < s) i++; while (i > 0 && P[i].s > s) i--; ball.pi = i;
    course.pointAt(s, rp); G.shx = ball.p.x - rp.x; G.shz = ball.p.z - rp.z;      // how far over the other road is, for things that aim at the road ahead
  }
  G.s = s;
}

// ============================================================
//  levels
// ============================================================
function buildLevel(depth) {
  if (!fixedDone) { fixedDone = true; for (const o of scene.children) fixed.add(o); }      // what was here before any level: the sky, the sea, the marble. none of it stands on the floor
  cards.level();
  if (courseMesh) { scene.remove(courseMesh.group); courseMesh.dispose(); courseMesh = null; }
  ball.ride = null; ball.plat = null; ball.vis = 1;
  closeEyes(false);
  things.clear(); toys.clear(); clearTeeth(); winds.length = 0; plats.length = 0; hintQ.length = 0;
  course = generate(depth, G.script, !!G.swap); course.gates = {}; bot.hopped = -1; G.far = 0; G.grace = 0; rode = false;
  courseMesh = buildCourseMeshes(THREE, course, mats); courseMesh.group.userData.noFloat = true; scene.add(courseMesh.group);
  terrain.d.on = () => terrain.on; course.field = terrain.d;
  lastBase = 0;
  things.load(course);
  const sp = things.spawn || { x: 0, z: 0 };
  G.cp.x = sp.x; G.cp.z = sp.z;
  const y = groundY(sp.x, sp.z);
  ball.p.set(sp.x, (y > -1e8 ? y : 0) + ball.rad + 0.2, sp.z); ball.v.set(0, 0, 0);
  ball.gone = false; ball.inv = 0; ball.stun = 0; ball.airT = 0; ball.grounded = true; ball.lastY = ball.p.y; ball.pi = 0; ball.landed = 0;
  ball.rollQ.identity();
  G.state = 'roll'; G.stateT = 0; G.levelT = 0; G.magnet = 0; G.s = 0;
  resetTrail(); findProgress(true);
  if (things.goal) U.goal.value.set(things.goal.x, things.goal.z, things.goal.r);
  sea.position.y = course.minH - 75;
  G.pal = (depth - 1) % PALETTES.length; G.palT = 0;
  cam.snap = true;
  if (pages) pages.level();
  // the level's own way of moving: one mood a depth while you learn them, two together further down
  G.moods = G.mood ? [G.mood] : G.script ? [] : moodsFor(depth); G.moodT = G.attract ? 0 : 5;
  terrain.level(G.moods, things.spawn, things.goal);
  ghostBegin(depth);
}
function setDepth(d) {
  G.depth = d;
  fever.stopAll(); fever.S.next = Math.max(fever.S.next, 5);
  fever.S.lvl = 0; fever.S.cap = clamp(5 + Math.floor(Math.random() * 3) + Math.floor(d / 3), 5, 10);      // how many symptoms this level may have: 5 to 10, more the deeper it is
  buildLevel(d);
  things.onDepth(d);
  announce((pages && pages.title()) || DEPTH_LINES[d] || pick(DEEP_LINES), 'DEPTH ' + d + ' · ' + Math.round(course.length / 2) + ' STEPS TO THE MOON');
  sfx('depth'); talkLater = { kind: 'depth', t: 2.6 };
  if (d === 2) fever.showArt('clock', 'NEW', 'CLOCKS WITH LEGS');
  else if (d === 3) fever.showArt('hand', 'NEW', 'YOUR HANDS');
  else if (d === 4) fever.showArt('door', 'NEW', 'DOORS');
}
function resetRun(attract) {
  cards.reset(); if (pages) pages.begin();
  G.attract = attract; G.debugBot = false;
  G.playTime = 0; G.score = 0; G.sleep = 100; G.fed = 0; G.longest = 0; G.snoozed = 0; G.falls = 0;
  G.shake = 0; G.hitstop = 0; G.hurt = 0; G.magnet = 0; G.pulse = 0; G.combo = 0; G.comboTotal = 0; G.flow = 0; G.hints.clear();
  G.fake = false; G.falseWoke = false; G.flipT = 0; G.eyesT = 0;
  fever.reset(); fever.S.lvl = 0; fever.S.cap = 5 + Math.floor(Math.random() * 3); ball.size = 1; ball.slosh.set(0, 0, 0); ball.sloshV.set(0, 0, 0);
  G.depth = attract ? 1 + ((Math.random() * 4) | 0) : 1;
  buildLevel(G.depth);
  things.onDepth(G.depth, true);
  journal.reset(attract);
}
function startGame() {
  A.init();
  resetRun(false);
  G.mode = 'play'; G.paused = false;
  document.body.classList.add('playing');
  $('title').classList.add('hidden'); $('over').classList.add('hidden'); undressOver();
  elAnn.innerHTML = ''; elPops.innerHTML = '';
  announce((pages && pages.title()) || 'FALL ASLEEP', 'FALL ASLEEP · ROLL DOWNHILL · THE MOON IS AT THE BOTTOM');
  fever.showArt('jar', 'YOU ARE', 'AN EYE SUSPENDED IN YOUR OWN TEARS');
  sfx('start');
}
function die() {
  if (G.attract) { resetRun(true); return; }
  if (G.mode !== 'play') return;
  if (cards.onDie()) return;                      // a spare night
  G.mode = 'dying'; G.dyingT = 0; G.sleep = 0;
  closeEyes(false);
  sfx('over'); fever.onDie();
  document.body.classList.remove('waking');
}
function showOver() {
  G.mode = 'over'; G.overT = 0;
  G.fake = falseWakeDue();
  const isBest = G.score > G.best && !G.fake;
  if (isBest && !G.debugBot) { G.best = G.score; try { localStorage.setItem('molar_marble_best', String(G.best)); } catch (e) { /* ignore */ } }
  $('finalScore').textContent = G.score.toLocaleString();
  $('newBest').classList.toggle('on', isBest && G.score > 0);
  const fs = fever.stats();
  $('stFed').textContent = G.fed; $('stChain').textContent = G.longest; $('stSnooze').textContent = G.snoozed; $('stDepth').textContent = G.depth;
  $('stTime').textContent = fs.clock; $('stFever').textContent = fs.peak.toFixed(1) + '°'; $('stSymptoms').textContent = fs.survived;
  $('diagnosis').textContent = G.falseWoke ? 'You woke up twice. Only this one counted.' : Math.random() < 0.45 ? pick(DIAGNOSES) : fs.diagnosis;
  things.onOver(); journal.onOver(); pages.over();
  if (G.fake) dressOver(); else undressOver();
  $('over').classList.remove('hidden');
  document.body.classList.remove('playing');
  elAnn.innerHTML = ''; elHint.classList.remove('on');
}

// ---------- the false awakening: now and then the waking-up is part of the dream ----------
// Not on the first deaths, never twice in one night, and likelier the longer it has been since the last one
// (nothing until the third death since, then 7% more each time, to a ceiling of one in two).
const WAKE_KEY = 'molar_wakes';
function falseWakeDue() {
  if (G.attract || G.falseWoke) return false;
  if (G.forceFalse) return true;
  if (G.debugBot || (G.depth < 2 && G.playTime < 45)) return false;
  let n = 0; try { n = parseInt(localStorage.getItem(WAKE_KEY) || '0', 10) || 0; } catch (e) { /* private mode */ }
  n++;
  const yes = Math.random() < clamp((n - 2) * 0.07, 0, 0.5);
  try { localStorage.setItem(WAKE_KEY, String(yes ? 0 : n)); } catch (e) { /* ignore */ }
  return yes;
}
const OVER_H = 'YOU WOKE UP', OVER_GO = 'SPACE TO FALL BACK ASLEEP';
const WRONG_H = ['YOU WOKE UP UP', 'YOU W0KE UP', 'UOY WOKE UP', 'YOU WOKE'];
const WRONG_GO = ['SPACE TO GET OUT OF BED', 'SPACE TO OPEN YOUR EYES', 'SPACE TO CHECK THE TIME'];
const WRONG_DIAG = [
  'This is not your ceiling.', 'You are awake. Do not check.', 'Count your teeth. Count them again.', 'The alarm has not gone off yet.',
  'Whose bedroom is this?', 'Everything is exactly where you left it. Nearly.',
];
// somebody else's night: every number on the card is confident and none of them is yours
function dressOver() {
  const el = $('over'); el.classList.add('false');
  el.querySelector('h2').textContent = pick(WRONG_H); el.querySelector('.go').textContent = pick(WRONG_GO);
  $('stTime').textContent = pick(['00:00', '31 YRS', 'SOON']); $('stFever').textContent = pick(['12.0°', '98.6°', 'NONE']);
  $('stSymptoms').textContent = pick(['−1', 'ALL', 'YOU']); $('stFed').textContent = (40000 + ((Math.random() * 9999) | 0)).toLocaleString();
  $('stChain').textContent = pick(['YES', 'NO', '0.5']); $('stSnooze').textContent = pick(['NEVER', 'TWICE']); $('stDepth').textContent = pick(['−' + G.depth, 'HERE', 'UP']);
  $('diagnosis').textContent = pick(WRONG_DIAG);
}
function undressOver() {
  const el = $('over'); if (!el.classList.contains('false')) return;
  el.classList.remove('false'); el.querySelector('h2').textContent = OVER_H; el.querySelector('.go').textContent = OVER_GO;
}
// you got out of bed. the floor was the dream. carry on from the last bed, with everything you had.
function stillAsleep() {
  G.fake = false; G.falseWoke = true;
  $('over').classList.add('hidden'); undressOver();
  document.body.classList.add('playing');
  G.mode = 'play'; G.paused = false; G.dyingT = 0; G.sleep = 60; G.flipT = 0.45; G.pulse = 1; G.hurt = 0;
  respawn();
  elAnn.innerHTML = ''; elPops.innerHTML = '';
  announce('YOU DID NOT WAKE UP', 'A FALSE AWAKENING · THE MOON IS STILL WAITING');
  const v = addScore(500); popup('STILL ASLEEP +' + v, above(4), 'teal');
  sfx('depth');
  if (!G.debugBot) journal.record('A FALSE AWAKENING');
}

// ---------- the bottom of the hill: dinner ----------
function updateGoal(dt) {
  if (slot) slot.idle(dt);
  const g = things.goal, m = things.moon; if (!g || !m) return;
  const d = Math.hypot(ball.p.x - g.x, ball.p.z - g.z);
  if (G.state === 'roll' && !ball.gone && d < g.r * 0.72 && ball.grounded && Math.abs(ball.p.y - ball.rad - g.y) < 1.6) {
    G.state = 'feed'; G.stateT = 0; G.combo = 0; G.comboTotal = 0; G.feedT = 0.45; G.fed0 = 0; G.goldFed = 0;
    if (eyes.length) { const n = eyes.length, v = addScore(250 * n * G.depth); closeEyes(true); if (G.mode === 'play') popup('ALL EYES ON THE MOON +' + v, above(5.5), 'gold'); }
    ghostFinish();
    if (!G.attract) fever.stopAll();
    // nothing goes over the moon while it eats: the count runs along the bottom of the screen instead
    feedTally(chain.length ? 'DINNER' : 'YOU BROUGHT NOTHING', true);
  }
  U.feedGlow.value = lerp(U.feedGlow.value, G.state === 'feed' ? 0.55 : chain.length && d < 60 ? 0.35 : 0, damp(5, dt)) + G.pulse * 0.2;
  if (G.state === 'feed') {
    ball.v.x += (g.x - ball.p.x) * 10 * dt; ball.v.z += (g.z - ball.p.z) * 10 * dt;
    G.feedT -= dt;
    if (chain.length && G.feedT <= 0) {
      G.feedT = Math.max(0.05, 0.11 - chain.length * 0.0015);
      const c = chain.pop(); G.combo++;
      flying.push({ t: c.t, gold: c.gold, from: c.t.holder.position.clone(), u: 0, dur: 0.5, k: G.combo, spin: rand(-9, 9) });
    }
    if (!chain.length && !flying.length && G.stateT > 0.9) finishFeed();
  } else if (G.state === 'slot') { slot.tick(dt);
  } else if (G.state === 'descend') {
    if (G.stateT > 1.0) fever.T.flip = 0.03;
    if (G.stateT > 1.45) { if (G.attract) { G.depth = 1 + ((Math.random() * 5) | 0); buildLevel(G.depth); things.onDepth(G.depth, true); } else { const skip = G.skip || 0; G.skip = 0; setDepth(G.depth + 1 + skip); dropIn(); } }
  }
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.u += dt / f.dur;
    const u = Math.min(1, f.u), o = 1 - u, mw = m.mouthW;
    _a.copy(f.from).lerp(mw, 0.5); _a.y += 7;
    f.t.holder.position.set(o * o * f.from.x + 2 * o * u * _a.x + u * u * mw.x, o * o * f.from.y + 2 * o * u * _a.y + u * u * mw.y, o * o * f.from.z + 2 * o * u * _a.z + u * u * mw.z);
    f.t.holder.rotateX(f.spin * dt); f.t.holder.rotateZ(f.spin * 0.7 * dt);
    f.t.model.scale.setScalar(1.25 * (1 - 0.5 * u * u));
    if (Math.random() < 0.5) emit(f.t.holder.position, rand(-1, 1), rand(-1, 1), rand(-1, 1), f.gold ? COLS.GOLD : COLS.CREAM, 0.35, 0.4);
    if (f.u >= 1) {
      const val = addScore(10 * f.k * (f.gold ? 3 : 1));
      G.comboTotal += val; G.fed++; G.fed0 = (G.fed0 || 0) + 1; if (f.gold) G.goldFed = (G.goldFed || 0) + 1;
      if (!G.attract) G.sleep = Math.min(100, G.sleep + (f.gold ? 4 : 1.2));
      m.squash = 1; G.pulse = Math.min(0.4, G.pulse + 0.2);              // a flicker per tooth, not a white-out G.shake = Math.max(G.shake, 0.16);
      burst(mw, 9, 7, COLS.CREAM, 0.6, 0.5, 20);
      feedTally(G.fed0 + ' TEETH  ·  +' + G.comboTotal.toLocaleString(), true, f.gold);
      sfx('chomp', f.k);
      freeTooth(f.t); flying.splice(i, 1);
    }
  }
}
let elTally = null;
function feedTally(text, on, gold) {
  if (G.attract) return;
  if (!elTally) {
    elTally = document.createElement('div'); elTally.id = 'feedTally';
    elTally.style.cssText = 'position:fixed;left:50%;bottom:9vh;transform:translateX(-50%) skewX(-8deg);z-index:6;pointer-events:none;padding:.35em 1.1em;font-style:italic;font-weight:900;font-size:clamp(18px,2.6vw,34px);line-height:1;letter-spacing:.12em;white-space:nowrap;color:#fff;background:rgba(13,2,33,.72);border:2px solid #1ef2e3;box-shadow:4px 4px 0 #ff2e97;opacity:0;transition:opacity .25s, border-color .15s;';
    document.body.appendChild(elTally);
  }
  if (text) elTally.textContent = text;
  elTally.style.opacity = on ? 1 : 0; elTally.style.borderColor = gold ? '#ffb01f' : '#1ef2e3';
  if (on && elTally.animate) elTally.animate([{ transform: 'translateX(-50%) skewX(-8deg) scale(1.12)' }, { transform: 'translateX(-50%) skewX(-8deg) scale(1)' }], { duration: 140 });
}
// the way down is through the moon: it draws the marble up into its mouth, and the next dream starts with the marble
// falling out of the sky onto the floor it wakes on. one fall, not a cut.
function swallow(dt) {
  const m = things.moon, u = clamp((G.stateT - 0.1) / 1.1, 0, 1), e = u * u * (3 - 2 * u);
  if (!ball.sw) ball.sw = ball.p.clone();
  ball.p.lerpVectors(ball.sw, m.mouthW, e); ball.p.y += Math.sin(u * Math.PI) * 2.2; ball.v.set(0, 0, 0); ball.grounded = false;
  ball.size = lerp(ball.size, 1 - 0.75 * e, damp(12, dt));
  if (u > 0.92 && !ball.swDone) { ball.swDone = true; m.squash = 1; sfx('chomp', 3); }
}
function dropIn() {
  ball.sw = null; ball.swDone = false; ball.size = 0.5;
  ball.p.y += 4.2; ball.lastY = ball.p.y; ball.v.set(0, -3, 0); ball.grounded = false; ball.airT = 1; ball.soft = 1; cam.snap = true;
}
function finishFeed() {
  G.state = 'descend'; G.stateT = 0; setTimeout(() => feedTally('', false), 1600);
  const bonus = addScore(150 * G.depth);
  if (!G.attract) G.sleep = Math.min(100, G.sleep + 12);
  feedTally((G.combo ? G.combo + ' TEETH  ·  +' + G.comboTotal.toLocaleString() + '  ·  ' : '') + 'DEPTH ' + G.depth + ' CLEARED +' + bonus.toLocaleString(), true, true);
  sfx('feedDone', G.combo);
  // enough teeth, and the moon lets you pull the arm: three of a kind sends you more than one dream down
  const pull = G.mode === 'play' && !G.attract && slot && slot.start(G.teethGot || 0, G.teethLevel || 0);
  if (G.mode === 'play') { pages.cleared(); if (!pull) talk('feed', 0.5); }
}

// ============================================================
//  attract mode and tests: something else rolls the marble
// ============================================================
const bp = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
const bot = { hopped: -1 };
function botInput() {
  const P = course.path, sp = Math.hypot(ball.v.x, ball.v.z);
  course.pointAt(G.s + 4 + sp * 0.32, bp);
  let tx = bp.x - ball.p.x, tz = bp.z - ball.p.z; const d = Math.hypot(tx, tz) || 1; tx /= d; tz /= d;
  let want = 12.5; for (let q = ball.pi; q <= Math.min(P.length - 1, ball.pi + 3); q++) if (P[q].spd) want = P[q].spd;
  if (course.gates) for (let q = Math.max(0, ball.pi - 1); q <= Math.min(P.length - 1, ball.pi + 6); q++) {
    const g = P[q].gate, fn = g && course.gates[g];
    if (fn && !fn() && P[q].s > G.s - 0.5 && P[q].s - G.s < 2.5 + sp * 0.6) want = 0;       // shut: wait for it
  }
  const pl = ball.plat;
  if (pl && pl.hold) { tx = (pl.x - ball.p.x) * 0.6; tz = (pl.z - ball.p.z) * 0.6; want = 1; }   // on a raft: sit in the middle
  const ax = tx * want - ball.v.x, az = tz * want - ball.v.z, l = Math.hypot(ax, az) || 1, k = Math.min(1, l / 3);
  input.wx = (ax / l) * k; input.wz = (az / l) * k;
  for (let q = Math.max(0, ball.pi - 1); q <= Math.min(P.length - 1, ball.pi + 2); q++) {
    if (P[q].hop && q !== bot.hopped && G.s >= P[q].s - 0.5) { bot.hopped = q; input.jumpBuf = 0.16; }
  }
}
function readInput() {
  if (G.attract || G.debugBot) { botInput(); return; }
  let x = (input.r ? 1 : 0) - (input.l ? 1 : 0) + input.tx, y = (input.u ? 1 : 0) - (input.d ? 1 : 0) + input.ty;
  const one = cam.mode === 0 && !input.tx && !input.ty && (x !== 0) !== (y !== 0);
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  if (dream.uniforms.flip.value < 0) x = -x;
  if (F.upside > 0.5) { x = -x; y = -y; }
  x *= F.ctrl; y *= F.ctrl;
  const cy = Math.cos(cam.yawNow), sy = Math.sin(cam.yawNow);
  input.wx = x * cy - y * sy; input.wz = -x * sy - y * cy;
  // from the corner camera one arrow key points 45° off the track. Lean it most of the way onto the track, so one key
  // rolls you along with a gentle drift instead of off the edge; two keys together are exact, as before.
  if (one) {
    const m = Math.hypot(input.wx, input.wz), tx = cam.pd.dx, tz = cam.pd.dz, f = input.wx * tx + input.wz * tz;
    const ax = f * tx + (input.wx - f * tx) * 0.4, az = f * tz + (input.wz - f * tz) * 0.4, n = Math.hypot(ax, az);
    if (n > 1e-4 && m > 0) { input.wx = ax / n * m; input.wz = az / n * m; }
  }
}

// ============================================================
//  too many eyes: for a while there are several of you, and one pair of hands
// ============================================================
// Each spare eye is a whole marble: it rolls, hops, bounces off the furniture and picks up teeth, and it does whatever the
// arrow keys tell the one you are. Lose the one you are while a spare is still on the course and you turn out to have been
// the spare. Any still open when the time runs out, or when you reach the moon, become gold teeth in tow.
const eyes = [], eyePool = [];
const EYES_T = 22, EYES_MAX = 3;
const ep = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
function makeEye() {
  const e = {
    p: V(), v: V(), rad: BALL_R, grounded: false, airT: 1, coyote: 0, gn: V(0, 1, 0), kind: 0, ax: 0, az: 0, lastY: 0, squash: 0, stun: 0, inWind: 0,
    plat: null, landed: 0, bounced: false, held: false, relT: 0, rp: V(), rv: V(), age: 0, ph: 0, rollQ: new THREE.Quaternion(), holder: new THREE.Group(), inner: new THREE.Group(),
  };
  e.glass = new THREE.Mesh(jarGeo, glassMat); e.glass.renderOrder = 3;
  e.liquid = new THREE.Mesh(ball.liquid.geometry, liquidMat); e.liquid.renderOrder = 2;
  e.eye = lib.eyeball.clone(true); e.eye.position.set(0, 0, 0); e.eye.scale.setScalar(1.56);
  e.inner.add(e.eye, e.liquid, e.glass); e.holder.add(e.inner);
  e.shadow = new THREE.Mesh(flatCircle, new THREE.MeshBasicMaterial({ color: 0x0c021e, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  return e;
}
function tooManyEyes(n = 2) {
  if (G.state !== 'roll' || ball.gone || ball.ride || (G.mode !== 'play' && !G.attract)) return false;
  const first = !eyes.length; let made = 0;
  course.pointAt(G.s, ep);
  for (let k = 0; k < n && eyes.length < EYES_MAX; k++) {
    const e = eyePool.pop() || makeEye(), side = (eyes.length % 2 ? 1 : -1) * (1 + (eyes.length >> 1) * 0.6);
    e.p.copy(ball.p); e.p.x += -ep.dz * side; e.p.z += ep.dx * side; e.p.y += 0.4;
    e.v.copy(ball.v); e.v.x += -ep.dz * side * 7; e.v.z += ep.dx * side * 7; e.v.y = Math.max(e.v.y, 0) + 7;
    e.rad = ball.rad; e.grounded = false; e.airT = 0.3; e.coyote = 0; e.lastY = ball.lastY; e.squash = -0.6; e.stun = 0; e.plat = null; e.landed = 0; e.held = false; e.relT = 0;
    e.age = 0; e.ph = rand(6.28); e.kind = 0; e.gn.set(0, 1, 0); e.rollQ.copy(ball.rollQ);
    e.holder.userData.noFloat = true; e.shadow.userData.noFloat = true; scene.add(e.holder, e.shadow); eyes.push(e); made++;
    burst(e.p, 14, 9, COLS.GOLD, 0.5, 0.6);
  }
  G.eyesT = first ? EYES_T : Math.min(30, G.eyesT + 8);
  G.pulse = 1; G.shake = Math.max(G.shake, 0.3);
  announce(first ? 'TOO MANY EYES' : made ? 'ANOTHER ONE' : 'KEEP LOOKING', 'THEY ALL STEER TOGETHER · EVERYTHING PAYS DOUBLE');
  if (G.mode === 'play' && !G.hints.has('eyes')) { G.hints.add('eyes'); hint('every spare eye still open at the end becomes a gold tooth · lose yourself and you become a spare', 8); }
  if (A.ctx && !G.attract) for (let i = 0; i < 6; i++) A.tone(A.nf(i * 2, 1), { type: 'triangle', dur: 0.3, vol: 0.13, when: i * 0.05, wet: true });
  return true;
}
function dropEye(i, kept) {
  const e = eyes[i]; eyes.splice(i, 1); scene.remove(e.holder, e.shadow); eyePool.push(e);
  burst(e.p, 16, 9, kept ? COLS.GOLD : COLS.TEAL, 0.5, 0.6);
  return e;
}
// every eye shuts. kept: the ones that were still open come along as gold teeth.
function closeEyes(kept) {
  let n = 0;
  while (eyes.length) {
    const e = dropEye(eyes.length - 1, kept);
    if (kept && chain.length < MAX_CHAIN) { const t = getTooth(true); t.holder.position.copy(e.p); chain.push({ t, gold: true }); n++; }
  }
  G.eyesT = 0;
  if (n) { if (chain.length > G.longest) G.longest = chain.length; sfx('gold', chain.length); }
  return n;
}
function progressOf(x, z) {
  const P = course.path; let best = 1e18, s = 0;
  for (let i = 0; i < P.length; i++) { const dx = P[i].x - x, dz = P[i].z - z, d = dx * dx + dz * dz; if (d < best) { best = d; s = P[i].s; } }
  return s;
}
// the one you were has gone over the edge. if another is still on the course, that was you all along.
function swapEye() {
  let best = -1, bs = -1e9;
  for (let i = 0; i < eyes.length; i++) {
    const e = eyes[i]; if (e.held || e.p.y < e.lastY - 8 || groundY(e.p.x, e.p.z) < -1e8) continue;
    const s = progressOf(e.p.x, e.p.z); if (s > bs) { bs = s; best = i; }
  }
  if (best < 0) return false;
  const e = eyes[best];
  ball.p.copy(e.p); ball.v.copy(e.v); ball.grounded = e.grounded; ball.airT = e.airT; ball.coyote = e.coyote; ball.gn.copy(e.gn); ball.kind = e.kind; ball.ax = e.ax; ball.az = e.az;
  ball.lastY = e.lastY; ball.plat = e.plat; ball.landed = 0; ball.bounced = false; ball.stun = 0; ball.inv = 1.2; ball.squash = 0.6; ball.rollQ.copy(e.rollQ);
  dropEye(best, true); if (!eyes.length) G.eyesT = 0;
  resetTrail(); findProgress(true); bot.hopped = -1;
  G.pulse = 1; G.shake = Math.max(G.shake, 0.35);
  announce(pick(['YOU WERE THE OTHER ONE', 'THAT ONE WAS NEVER YOU', 'YOU ARE THIS ONE NOW']), eyes.length ? eyes.length + ' TO SPARE' : 'NO MORE SPARES');
  sfx('door');
  return true;
}
// glass on glass. the one you are is the heavy one, so the spares do most of the giving way.
function eyesCollide() {
  const n = eyes.length;
  for (let i = -1; i < n; i++) {
    const a = i < 0 ? ball : eyes[i];
    if (i < 0 ? ball.gone || !!ball.ride : a.held || a.age < 0.25) continue;
    for (let j = i + 1; j < n; j++) {
      const b = eyes[j]; if (b.held || b.age < 0.25) continue;
      const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z, rr = a.rad + b.rad, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, pen = rr - d, wa = i < 0 ? 0.2 : 0.5, wb = 1 - wa;
      a.p.x -= nx * pen * wa; a.p.y -= ny * pen * wa; a.p.z -= nz * pen * wa;
      b.p.x += nx * pen * wb; b.p.y += ny * pen * wb; b.p.z += nz * pen * wb;
      const vn = (b.v.x - a.v.x) * nx + (b.v.y - a.v.y) * ny + (b.v.z - a.v.z) * nz;
      if (vn < 0) {
        const ma = i < 0 ? 3 : 1, k = (-1.6 * vn) / (1 / ma + 1);
        a.v.x -= (k / ma) * nx; a.v.y -= (k / ma) * ny; a.v.z -= (k / ma) * nz;
        b.v.x += k * nx; b.v.y += k * ny; b.v.z += k * nz;
        if (vn < -4) clink(-vn);
      }
    }
  }
}
function updateEyes(dt) {
  if (!eyes.length) return;
  if (G.state === 'roll' && !ball.gone && !ball.ride) {
    G.eyesT -= dt;
    if (G.eyesT <= 0) { const n = closeEyes(true); if (G.mode === 'play') popup(n ? 'THE OTHER EYES CLOSE · ' + n + ' GOLD ' + (n > 1 ? 'TEETH' : 'TOOTH') : 'THE OTHER EYES CLOSE', above(3.6), 'gold'); return; }
  }
  for (let i = eyes.length - 1; i >= 0; i--) {
    const e = eyes[i]; e.age += dt; e.rad = ball.rad; e.bounced = false;
    e.stun = ball.airT > 0.5 && ball.p.y < ball.lastY - 3 ? 0.15 : Math.max(0, e.stun - dt);   // while you are falling they stop listening: steering to save yourself should not walk them off the other side
    const a = e.ph + G.time * 3;
    // on a ride they go round you like moons. when it lets go of you they come off it after you, one at a time, from the
    // same place at the same speed, so that wherever it threw you is where it throws them
    if (ball.ride) { e.held = true; e.relT = 0; }
    else if (e.held && e.relT <= 0) { e.relT = 0.17 * (i + 1); e.rp.copy(ball.p); e.rv.copy(ball.v); }
    if (e.held) {
      e.lastY = e.p.y;
      if (e.relT > 0) {
        e.relT -= dt; e.p.copy(e.rp);
        if (e.relT <= 0) { e.held = false; e.v.copy(e.rv); e.airT = 0.3; e.grounded = false; e.plat = null; e.age = 0.3; e.squash = -0.5; }
      } else { e.p.set(ball.p.x + Math.cos(a) * 2.1, ball.p.y + Math.sin(a * 2) * 0.5, ball.p.z + Math.sin(a) * 2.1); e.v.copy(ball.v); }
    } else {
      e.squash = e.squash > 0 ? Math.max(0, e.squash - dt * 5) : Math.min(0, e.squash + dt * 5);
      if (e.landed > 0) { e.squash = Math.max(e.squash, Math.min(1, e.landed / 22)); e.landed = 0; }
      if (e.p.y < e.lastY - 26 || e.p.y < course.minH - 24) {              // over the edge: that one is gone
        if (G.mode === 'play') popup('AN EYE CLOSES', e.p, 'bad');
        dropEye(i, false); if (!eyes.length) G.eyesT = 0;
        continue;
      }
      // they want to be where you are: a pull that grows with the distance, and if one is left a long way behind on the
      // course it blinks and is behind you again
      const dx = ball.p.x - e.p.x, dz = ball.p.z - e.p.z, dm = Math.hypot(dx, dz);
      if (dm > 5 && !ball.gone && ball.airT < 0.45) { const k = (Math.min(20, (dm - 5) * 2.2) * dt) / dm; e.v.x += dx * k; e.v.z += dz * k; }   // not after you into the sky
      if (dm > 30 && ball.grounded && e.airT < 0.5 && G.state === 'roll') {
        course.pointAt(Math.max(0, G.s - 3.4 * (i + 1)), ep);
        const gy = groundY(ep.x, ep.z);
        burst(e.p, 10, 7, COLS.TEAL, 0.4, 0.4);
        if (gy > -1e8 && Math.abs(gy - (ball.p.y - ball.rad)) < 6) e.p.set(ep.x, gy + e.rad + 0.4, ep.z); else e.p.set(ball.p.x, ball.p.y + 2.8 + i * 2.7, ball.p.z);
        e.v.copy(ball.v); e.lastY = e.p.y; e.airT = 0.3; e.grounded = false; e.plat = null; e.age = 0.26; e.squash = -0.5;
        burst(e.p, 10, 7, COLS.GOLD, 0.4, 0.4);
      }
    }
    const sp = Math.hypot(e.v.x, e.v.z), sz = ball.size * (e.held ? (e.relT > 0 ? 0.001 : 0.55 * ball.vis) : 1) * easeOutBack(Math.min(1, e.age * 3.5));
    if (sp > 0.05 && !e.held) { _a.set(e.v.z, 0, -e.v.x).normalize(); _q.setFromAxisAngle(_a, (sp * dt) / e.rad); e.rollQ.premultiply(_q).normalize(); }
    e.holder.position.copy(e.p); e.glass.quaternion.copy(e.rollQ); e.glass.visible = e.liquid.visible = !F.naked;
    const sq = e.squash; e.inner.scale.set(sz * (1 + sq * 0.2), sz * (1 - sq * 0.24), sz * (1 + sq * 0.2));
    e.eye.lookAt(ball.p);                               // they keep an eye on the one that is you
    e.holder.visible = sz > 0.02 && (G.eyesT > 3 || Math.sin(G.eyesT * 22) > -0.3);
    const gy = e.held ? -1e9 : groundY(e.p.x, e.p.z), hgt = e.p.y - e.rad - gy;
    e.shadow.visible = e.holder.visible && gy > -1e8 && hgt > -0.6 && hgt < 14;
    if (e.shadow.visible) { e.shadow.position.set(e.p.x, gy + 0.07, e.p.z); e.shadow.scale.setScalar(e.rad * (1.05 + hgt * 0.04)); e.shadow.material.opacity = 0.42 / (1 + hgt * 0.25); }
  }
}

// ============================================================
//  the ghost: the best you ever did at this depth, doing it again beside you
// ============================================================
// Each depth is the same course every night, so the quickest descent of it is worth keeping: where the marble was, eight
// times a second, from the top to the moon's plate. Next time it rolls along with you, and the corner of the screen says how
// far ahead of yourself or behind yourself you are. Get to the moon first and the new descent replaces the old one.
const GH_DT = 0.125, GH_KEY = 'molar_ghost_';
const GHOST_OFF = true;      // the ghost is switched off: no pale ball, no ahead/behind tag, nothing recorded or said about it
const ghost = { rec: [], t: 0, acc: 0, best: null, cur: 0, done: false, force: false, lead: null, tagT: 0, told: false, fade: 0, holder: new THREE.Group(), parts: [] };
{
  const shell = new THREE.Mesh(jarGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.25, 1.2), transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
  ghost.eye = lib.eyeball.clone(true); ghost.eye.position.set(0, 0, 0); ghost.eye.scale.setScalar(1.56);
  ghost.eye.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.transparent = true; o.material.depthWrite = false; ghost.parts.push({ m: o.material, o: 0.36 }); o.renderOrder = 4; } });
  shell.renderOrder = 4; ghost.parts.push({ m: shell.material, o: 0.2 });
  ghost.holder.add(ghost.eye, shell); ghost.holder.visible = false; scene.add(ghost.holder);
}
const ghostSig = () => Math.round(course.length * 10) + ':' + course.path.length;
function ghostBegin(depth) {
  ghost.rec.length = 0; ghost.t = 0; ghost.acc = 0; ghost.cur = 0; ghost.done = false; ghost.lead = null; ghost.told = false; ghost.fade = 0; ghost.tagT = 0;
  ghost.holder.visible = false; ghost.best = null;
  if (GHOST_OFF || G.attract || G.script) return;
  try {
    const g = JSON.parse(localStorage.getItem(GH_KEY + depth) || 'null');
    if (g && g.sig === ghostSig() && g.d > 0 && g.T > 0 && Array.isArray(g.p) && g.p.length >= 32) ghost.best = g;      // a ghost of some other course is no use
  } catch (e) { /* private mode, or not a ghost */ }
}
function ghostStep(dt) {
  if (GHOST_OFF || G.attract || G.mode !== 'play') { ghost.holder.visible = false; return; }
  const b = ghost.best, racing = !ghost.done && (G.state === 'roll' || G.state === 'gone');
  if (racing) {
    ghost.t += dt; ghost.acc += dt;
    while (ghost.acc >= GH_DT) {
      ghost.acc -= GH_DT;
      if (ghost.rec.length < 9600) ghost.rec.push(Math.round(ball.p.x * 10), Math.round(ball.p.y * 10), Math.round(ball.p.z * 10), Math.round(G.s * 10));
    }
  }
  if (!b) return;
  const P = b.p, n = P.length >> 2, f = ghost.t / b.d, i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), u = clamp(f - i, 0, 1), there = f >= n - 1;
  ghost.fade = lerp(ghost.fade, there || ghost.done ? 0 : 1, damp(there || ghost.done ? 1.2 : 3, dt));
  ghost.holder.position.set(lerp(P[i * 4], P[j * 4], u) / 10, lerp(P[i * 4 + 1], P[j * 4 + 1], u) / 10, lerp(P[i * 4 + 2], P[j * 4 + 2], u) / 10);
  const q = Math.min(n - 1, i + 4); _a.set(P[q * 4] / 10, P[q * 4 + 1] / 10, P[q * 4 + 2] / 10);
  if (_a.distanceToSquared(ghost.holder.position) > 0.05) ghost.eye.lookAt(_a);        // looking where it was going
  const o = ghost.fade * clamp((ghost.holder.position.distanceTo(ball.p) - 1.2) / 3.5, 0.15, 1);   // fainter when it is on top of you
  ghost.holder.visible = o > 0.02;
  for (const part of ghost.parts) part.m.opacity = part.o * o;
  ghost.holder.scale.setScalar(ball.size * (1 + 0.04 * Math.sin(G.time * 5)));
  if (racing && !ghost.told && ghost.t > 1.5 && !G.hints.has('ghost')) { ghost.told = true; G.hints.add('ghost'); hint('the pale one is you: the quickest you ever got down this depth. beat it to the moon.', 7); }
  // the earliest moment the ghost had got as far as you have now
  ghost.tagT -= dt;
  if (racing && ghost.tagT <= 0) {
    ghost.tagT = 0.2; const s10 = G.s * 10;
    if (ghost.cur > 0 && P[(ghost.cur - 1) * 4 + 3] >= s10) ghost.cur = 0;
    while (ghost.cur < n - 1 && P[ghost.cur * 4 + 3] < s10) ghost.cur++;
    ghost.lead = (ghost.cur >= n - 1 ? b.T : ghost.cur * b.d) - ghost.t;
  }
}
function ghostFinish() {
  if (GHOST_OFF || ghost.done || G.attract || G.mode !== 'play') return;
  ghost.done = true;
  const T = ghost.t, b = ghost.best, keep = (!G.debugBot || ghost.force) && !G.script && T < 300 && ghost.rec.length >= 32;
  if (b && T < b.T) {
    const v = addScore(200 * G.depth); G.sleep = Math.min(100, G.sleep + 10); G.pulse = 1;
    popup('FASTER THAN YOURSELF +' + v + ' · +10 SLEEP', above(4.5), 'teal');
    hint('you beat your own ghost by ' + (b.T - T).toFixed(1) + ' seconds. it will be quicker next time.', 7);
    if (!G.debugBot) journal.record('FASTER THAN YOURSELF');
  } else if (b) hint('your ghost got here ' + (T - b.T).toFixed(1) + ' seconds before you did.', 7);
  else if (keep) hint('this descent is remembered. next time you are down here it will be rolling beside you.', 7);
  if (keep && (!b || T < b.T)) {
    try { localStorage.setItem(GH_KEY + G.depth, JSON.stringify({ sig: ghostSig(), T: Math.round(T * 100) / 100, d: GH_DT, p: ghost.rec })); } catch (e) { /* full, or private */ }
  }
}

// ============================================================
//  one step of the dream
// ============================================================
let nearest = null;
function simulate(dt) {
  const rawDt = dt; dt *= F.time;
  G.playTime += rawDt; G.stateT += rawDt;
  if (G.mode === 'play' && G.state === 'roll') G.levelT += rawDt;
  readInput();
  input.jumpBuf -= rawDt; clinkT -= rawDt;

  // the fever can change your size
  ball.size = lerp(ball.size, F.size, damp(5, dt));
  ball.rad = BALL_R * ball.size * (F.naked ? 0.62 : 1);
  terrain.update({ dt, live: (G.mode === 'play' || G.attract) && G.state === 'roll' && !ball.gone, x: ball.p.x, y: ball.p.y - ball.rad, z: ball.p.z, ground: ball.grounded && !ball.ride && !ball.plat, vy: ball.v.y, sleep: G.attract ? 100 : G.sleep, calm: ball.ride || ball.plat ? 1 : 0 });
  if (G.moodT > 0 && G.mode === 'play' && G.state === 'roll') { G.moodT -= dt; if (G.moodT <= 0 && G.moods && G.moods.length) hint(G.moods.map((m) => MOODS[m].line).join(' '), 4.5); }
  {
    const spd = Math.hypot(ball.v.x, ball.v.z), rolling = G.mode === 'play' && G.state === 'roll' && !ball.gone;
    // the swell can be surfed: sit on the hump and it carries you
    if (terrain.surf > 0.01 && ball.grounded && !ball.ride && rolling) {
      const hx = U.fSwell.value.x, hz = U.fSwell.value.y;
      if (ball.v.x * hx + ball.v.z * hz < 19) { ball.v.x += hx * 11 * terrain.surf * dt; ball.v.z += hz * 11 * terrain.surf * dt; }
    }
    // flow: keep moving and it builds; dawdle and it goes. it slows the waking and sweetens every tooth. the teeth show it
    const f0 = G.flow || 0;
    if (rolling) {
      const gain = (1 + 0.6 * terrain.S.amp.rise + 1.2 * terrain.surf) / 9;      // committing to a road that is still arriving, or riding the swell, builds it faster
      G.flow = clamp(f0 + dt * (spd > 10.5 || ball.ride ? gain : spd < 5 ? -1 / 1.5 : -1 / 7), 0, 1);
      const s0 = Math.floor(f0 * 4 + 1e-6), s1 = Math.floor(G.flow * 4 + 1e-6); if (s1 > s0) sound.flowUp(s1);
    } else if (G.state !== 'feed') G.flow = Math.max(0, f0 - dt * 0.5);
    enamelMat.emissiveIntensity = 0.42 + 0.9 * G.flow; goldMat.emissiveIntensity = 0.12 + 0.55 * G.flow;
    const kd = ball.kind;
    sound.update({
      dt: rawDt, live: rolling || (G.mode === 'play' && G.state === 'feed'), speed: spd, ground: ball.grounded && !ball.ride,
      kind: kd === KIND.ICE ? 'ice' : kd === KIND.STEEL || kd === KIND.BELT ? 'steel' : kd === KIND.BOUNCE || kd === KIND.STICKY ? 'soft' : 'tile',
      tilt: Math.hypot(U.fTilt.value.x, U.fTilt.value.y), lift: terrain.d(ball.p.x, ball.p.z, ball.p.y - ball.rad), act: terrain.act,
      sleep: G.sleep, teeth: chain.length, gold: chain.reduce((n, c) => n + (c.gold ? 1 : 0), 0), flow: G.flow,
    });
  }
  course.wave.amp = Math.max(F.wave, terrain.breathe()); course.wave.ph = G.time * 1.7;
  U.wave.value.set(course.wave.amp, course.wave.kx, course.wave.kz, course.wave.ph);

  ball.landed = 0; ball.bounced = false;
  if (!ball.gone) {
    ball.pv.copy(ball.v);
    if (G.state === 'descend' && !G.attract && things.moon) swallow(dt);      // dinner is over: the moon has you
    else if (ball.ride) toys.ride(dt);                              // on a wire, in a pipe, out of a cannon: something else is driving
    else if (dt > 0) {
      // As many equal steps as keep each one at 1/120 s or under, adding up to exactly this frame. A fixed step with a
      // remainder carried over leaves the marble still on some frames and moves it twice on others whenever the screen's
      // refresh is not a clean multiple of the step (or the frame clock is a little uneven), and that reads as dropped frames.
      const n = Math.min(10, Math.max(1, Math.ceil(dt / H - 0.02))), h = dt / n;
      for (let i = 0; i < n; i++) {
        for (let q = 0; q < eyes.length; q++) if (!eyes[q].held) physics(h, eyes[q]);
        physics(h, ball);
        if (eyes.length) eyesCollide();
      }
    }
  }
  ball.inv = Math.max(0, ball.inv - dt); ball.stun = Math.max(0, ball.stun - dt); ball.inWind = Math.max(0, ball.inWind - dt);
  ball.squash = ball.squash > 0 ? Math.max(0, ball.squash - dt * 5) : Math.min(0, ball.squash + dt * 5);

  // landings
  if (ball.bounced) { thump(16); _a.copy(ball.p).setY(ball.p.y - ball.rad); burst(_a, 10, 8, COLS.PINK, 0.4, 0.5); }
  if (ball.landed > 0 && G.state === 'roll') {
    const imp = ball.soft ? 0 : ball.landed * F.fragile; ball.soft = 0;
    if (ball.landed > 9) cam.dip = Math.max(cam.dip || 0, Math.min(1, (ball.landed - 9) / 14));
    ball.squash = Math.max(ball.squash, Math.min(1, ball.landed / 22));
    if (imp > SHATTER) { glassBreak(); lose('SHATTERED', 10); }
    else if (imp > CRACK) {
      ball.stun = 0.5; G.shake = Math.max(G.shake, 0.5); G.hurt = Math.max(G.hurt, 0.6);
      if (!G.attract) { G.sleep -= 4; fever.S.heat += 0.06; }
      popup('CRACKED · −4 SLEEP', above(3), 'bad'); glassBreak();
    } else { thump(ball.landed); _a.copy(ball.p).setY(ball.p.y - ball.rad); burst(_a, 6, 5, COLS.WHITE, 0.3, 0.4); }
  }
  // off the edge
  if (G.state === 'roll' && !ball.gone && !ball.ride && (ball.p.y < ball.lastY - 26 || ball.p.y < course.minH - 24)) { if (G.attract || !cards.onFall()) { lose(pick(FALL_LINES), 8); talk('fall', 0.6); } }
  if (G.state === 'gone' && G.stateT > 0.85) respawn();

  // whatever carried you, you do not have to queue for it twice: where a ride sets you down is where a fall puts you back
  if (ball.ride) rode = true;
  else if (rode && ball.grounded && !ball.plat && G.state === 'roll') {
    rode = false; course.pointAt(G.s, rp);
    const y = groundY(rp.x, rp.z);
    if (!G.alt && y > -1e8 && Math.abs(y - (ball.p.y - ball.rad)) < 2.5 && G.s > 6 && G.s < course.length - 30) { G.cp.x = rp.x; G.cp.z = rp.z; }
  }
  if (!ball.gone) {
    findProgress(false);
    if (ball.grounded && ball.pathD > 16) findProgress(true);
    // lay the trail the teeth follow
    const sp = ball.v.length(); trailAcc += sp * dt;
    while (trailAcc >= TSTEP) { trail.unshift({ x: ball.p.x, y: ball.p.y - ball.rad, z: ball.p.z }); trailAcc -= TSTEP; }
    if (trail.length > TRAIL_MAX) trail.length = TRAIL_MAX;
  }
  updateBall(dt);
  updateEyes(dt);
  updateTeeth(dt);
  things.update(dt, rawDt); toys.tick(dt);
  updateGoal(dt);
  ghostStep(dt);

  if (G.mode === 'play') {
    fever.update(rawDt);
    if (G.state === 'descend' && G.stateT > 1.0) fever.T.flip = 0.03;
    if (G.flipT > 0) { G.flipT -= rawDt; fever.T.flip = 0.03; }             // the room turning over, back into the dream
    cards.update(rawDt);                                                      // what your cards add comes after what the fever takes
  }
  if (G.magnet > 0) G.magnet -= dt;

  // sleep drains; the moon is the only thing keeping you under
  if (G.mode === 'play') {
    if (G.state === 'roll' && ball.grounded && G.s > G.far) G.far = G.s;
    const back = G.grace > 0 && (G.state === 'gone' || G.s < G.far - 1);     // retracing ground you already covered
    if (G.grace > 0 && G.state === 'roll') { G.grace -= dt; if (!back) G.grace = 0; }
    if (G.state === 'roll' || G.state === 'gone') { if (G.levelT > 3 && !back) G.sleep -= dt * Math.min(2.3, 0.9 + 0.11 * G.depth) * F.drain * (1 - 0.4 * (G.flow || 0)); }
    if (G.sleep <= 0) die();
  }
  if (G.mode === 'dying') { G.dyingT += dt; if (G.dyingT > 1.25) showOver(); }
}

// ---- the jar: the glass rolls, the liquid lags, the eye stays more or less level
function updateBall(dt) {
  const rad = ball.rad, sz = ball.size, v = ball.v;
  ball.holder.position.copy(ball.p);
  ball.holder.visible = !ball.gone && (ball.inv <= 0 || Math.sin(G.time * 45) > -0.2);
  const sp = Math.hypot(v.x, v.z);
  if (sp > 0.05 && !ball.gone) {
    _a.set(v.z, 0, -v.x).normalize(); _q.setFromAxisAngle(_a, (sp * dt) / rad); ball.rollQ.premultiply(_q).normalize();
  }
  ball.glass.quaternion.copy(ball.rollQ);
  ball.glass.visible = ball.liquid.visible = ball.bubbles.visible = !F.naked;
  ball.ghost.visible = !F.naked && ball.vis > 0.6; ball.ghost.scale.setScalar(sz * 1.02);
  const sq = ball.squash;
  const vz = sz * ball.vis;
  ball.inner.scale.set(vz * (1 + sq * 0.2), vz * (1 - sq * 0.24), vz * (1 + sq * 0.2));
  ball.inner.position.y = -Math.max(0, sq) * 0.24 * BALL_R * sz;
  // slosh: the liquid goes where the jar just was
  const k = dt > 1e-5 ? 1 / dt : 0;
  _b.set(clamp(-(v.x - ball.pv.x) * k * 0.006, -0.25, 0.25), clamp(-v.y * 0.012, -0.2, 0.2), clamp(-(v.z - ball.pv.z) * k * 0.006, -0.25, 0.25));
  ball.sloshV.addScaledVector(_c.copy(_b).sub(ball.slosh), 60 * dt).multiplyScalar(Math.exp(-5 * dt));
  ball.slosh.addScaledVector(ball.sloshV, dt);
  if (ball.slosh.lengthSq() > 0.09) ball.slosh.setLength(0.3);
  ball.eye.position.copy(ball.slosh).multiplyScalar(BALL_R); ball.eye.position.y += Math.sin(G.time * 2.3) * 0.05;
  for (const b of ball.bubbles.children) {
    const u = b.userData, a = u.a + G.time * u.s;
    b.position.set(Math.cos(a) * u.r, u.h + Math.sin(G.time * 2 + u.a) * 0.08, Math.sin(a) * u.r).multiplyScalar(BALL_R * 0.8).addScaledVector(ball.slosh, -BALL_R * 1.5);
  }
  if (ball.grounded && sp > 2 && Math.random() < 0.3) { _a.copy(ball.p).setY(ball.p.y - rad + 0.15); emit(_a, rand(-1, 1), rand(0, 1.5), rand(-1, 1), ball.kind === KIND.ICE ? COLS.WHITE : COLS.TEAL, 0.22, 0.35); }
  if (ball.kind === KIND.BOOST && ball.grounded && Math.random() < 0.7) { _a.copy(ball.p).setY(ball.p.y - rad + 0.2); emit(_a, -v.x * 0.2 + rand(-1, 1), rand(1, 3), -v.z * 0.2 + rand(-1, 1), COLS.GOLD, 0.4, 0.4); }
  if (G.magnet > 0 && Math.random() < 0.6) { const d = core.randDir(); _a.copy(ball.p).addScaledVector(d, 2.2); emit(_a, -d.x * 3, -d.y * 3, -d.z * 3, COLS.TEAL, 0.4, 0.5); }

  // where the eye looks
  ball.glance -= dt; if (ball.glance < -1.1) ball.glance = rand(5, 10);
  const threat = things.threat();
  if (threat) _a.copy(threat);
  else if (ball.glance < 0 || G.attract) _a.copy(camera.position);
  else if (things.moon && G.s > course.length - 50) _a.copy(things.moon.root.position);
  else if (nearest) _a.set(nearest.x, nearest.y + 0.8, nearest.z);
  else _a.copy(ball.p).addScaledVector(v, 0.8).setY(ball.p.y + 0.3);
  ball.look.lerp(_a, damp(7, dt));
  if (F.naked) ball.eye.quaternion.copy(ball.rollQ);
  else {
    ball.eye.lookAt(ball.look);
    ball.eye.rotateZ(Math.sin(G.time * 1.9) * 0.07 + ball.sloshV.x * 0.5);
    ball.eye.rotateX(Math.sin(G.time * 1.3) * 0.05 + ball.sloshV.y * 0.4);
  }
}

function updateTeeth(dt) {
  // lying about
  nearest = null; let nd = 1e9;
  const cr = COLLECT_R * Math.max(1, ball.size), canTake = G.state === 'roll' && !ball.gone;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i];
    if (k.loose) {
      k.life -= dt; k.grace -= dt;
      k.vy -= 30 * dt; k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt;
      const gy = groundY(k.x, k.z);
      if (gy > -1e8 && k.y < gy + 0.15 && k.y > gy - 2) { k.y = gy + 0.15; if (k.vy < -3) k.vy = -k.vy * 0.45; else k.vy = 0; const f = Math.exp(-3 * dt); k.vx *= f; k.vz *= f; }
      if (k.life <= 0 || k.y < course.minH - 30) { removePickup(i); continue; }
      k.t.holder.visible = k.life > 1.6 || Math.sin(k.life * 30) > 0;
    } else k.y = k.base + floorLift(k.x, k.z, k.base) + 0.15 + k.alt + (F.floatTeeth ? 0.5 + 0.3 * Math.sin(G.time * 2 + k.phase) : 0);
    const dx = ball.p.x - k.x, dz = ball.p.z - k.z, dy = ball.p.y - (k.y + 0.75), d2 = dx * dx + dz * dz;
    if (canTake && G.magnet > 0 && d2 < 110 && !k.loose) { const d = Math.sqrt(d2) || 1, pull = 16 * dt; k.x += (dx / d) * pull; k.z += (dz / d) * pull; k.base = lerp(k.base, ball.p.y - ball.rad, damp(4, dt)); k.alt *= Math.exp(-3 * dt); }
    if (canTake && k.grace <= 0) {
      let got = d2 < cr * cr && Math.abs(dy) < 1.9 * Math.max(1, ball.size);
      for (let q = 0; q < eyes.length && !got; q++) { const e = eyes[q]; if (e.held) continue; const ex = e.p.x - k.x, ez = e.p.z - k.z; got = ex * ex + ez * ez < cr * cr && Math.abs(e.p.y - (k.y + 0.75)) < 1.9 * Math.max(1, ball.size); }
      if (got) { collect(i); continue; }
    }
    if (!k.loose && d2 < nd && d2 < 400) { nd = d2; nearest = k; }
    const bob = k.loose ? 0 : Math.sin(G.time * 3 + k.phase) * 0.14;
    k.t.holder.position.set(k.x, k.y + bob, k.z);
    k.t.holder.rotation.y = G.time * (k.gold ? 2.6 : 1.4) + k.phase;
  }
  // in tow: a conga line of teeth hopping after you. they hurry and chatter when you do, and bunch up behind you when you stop
  const n = chain.length; G.teethInTow = n;
  { const sp = ball.gone ? 0 : Math.hypot(ball.v.x, ball.v.z), go = Math.min(1, sp / 9); toothGo = lerp(toothGo, go, damp(4, dt)); toothGap = lerp(toothGap, 0.62 + 0.38 * go, damp(2.5, dt)); toothPh += dt * (5 + 9 * toothGo); }
  for (let i = 0; i < n; i++) {
    const c = chain[i], ti = Math.min(trail.length - 1, Math.round(((i + 1) * GAP * toothGap) / TSTEP) + 2), tp = trail[ti], tq = trail[Math.max(0, ti - 3)];
    const hop = Math.abs(Math.sin(toothPh - i * 0.75)) * (0.35 + 0.65 * toothGo + 0.35 * (G.flow || 0));
    c.t.holder.position.set(tp.x, tp.y + 0.05 + hop * 0.55, tp.z);
    c.t.holder.rotation.y = Math.atan2(tq.x - tp.x, tq.z - tp.z);
    c.t.model.rotation.z = Math.sin(toothPh - i * 0.75) * 0.12;
    const s = 1.05; c.t.model.scale.set(s * (1.1 - hop * 0.1), s * (0.9 + hop * 0.14), s * (1.1 - hop * 0.1));
    c.t.holder.visible = !ball.gone;
  }
}

// ============================================================
//  camera
// ============================================================
const ISO = { yaw: Math.PI / 4, pitch: 0.68, dist: 60 };
const cam = { mode: 0, yaw: ISO.yaw, yawNow: ISO.yaw, pitch: ISO.pitch, dist: ISO.dist, focus: V(), roll: 0, snap: true, pd: { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 } };
try { cam.mode = localStorage.getItem('molar_cam') === '1' ? 1 : 0; } catch (e) { /* private mode */ }
function updateCamera(dt) {
  const title = G.attract, fc = title ? null : F.cam;
  course.pointAt(G.s + 2, cam.pd);
  let wantYaw = ISO.yaw, wantPitch = ISO.pitch, wantDist = ISO.dist;
  if (cam.mode === 1 && !title) { wantYaw = Math.atan2(-cam.pd.dx, -cam.pd.dz); wantPitch = 0.6; wantDist = 50; }
  if (fc) { wantDist = fc.dist; wantPitch = fc.pitch; }
  if (title) { wantYaw += Math.sin(G.time * 0.17) * 0.3; wantDist = 70; }
  // the thing we are looking at: a little ahead of the marble, and never chasing it down a hole
  const ahead = cam.mode === 1 ? 9 : 6;
  _a.set(ball.p.x + cam.pd.dx * ahead, ball.gone ? cam.focus.y : Math.max(ball.p.y, ball.lastY - 8), ball.p.z + cam.pd.dz * ahead);
  const moonAt = !title && (G.state === 'feed' || G.state === 'slot' || (G.state === 'descend' && G.stateT < 0.8)) && things.moon ? things.moon.root.position : null;
  if (moonAt) { _a.x = lerp(ball.p.x, moonAt.x, 0.5); _a.z = lerp(ball.p.z, moonAt.z, 0.5); _a.y = lerp(ball.p.y, moonAt.y, 0.62); wantDist *= 1.12; }      // dinner: frame the plate and the face together
  if (cam.snap) { cam.focus.copy(_a); cam.yaw = wantYaw; cam.pitch = wantPitch; cam.dist = wantDist; cam.snap = false; }
  cam.focus.x = lerp(cam.focus.x, _a.x, damp(moonAt ? 3 : 6, dt)); cam.focus.z = lerp(cam.focus.z, _a.z, damp(moonAt ? 3 : 6, dt)); cam.focus.y = lerp(cam.focus.y, _a.y, damp(moonAt ? 3 : ball.grounded ? 5 : 2.2, dt));
  cam.yaw = angLerp(cam.yaw, wantYaw, damp(cam.mode === 1 ? 2.4 : 4, dt));
  cam.pitch = lerp(cam.pitch, wantPitch, damp(3, dt)); cam.dist = lerp(cam.dist, wantDist * (1 + Math.max(0, ball.size - 1) * 0.25), damp(3, dt));
  const yaw = (cam.yawNow = cam.yaw + (title ? 0 : F.yaw)), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  camera.position.set(cam.focus.x + Math.sin(yaw) * cp * cam.dist, cam.focus.y + sp * cam.dist, cam.focus.z + Math.cos(yaw) * cp * cam.dist);
  if (G.shake > 0) {
    const s = G.shake * G.shake * 1.3;
    camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s);
    G.shake = Math.max(0, G.shake - dt * 2.6);
  }
  // weight: the camera sinks a touch when the marble lands hard, and leans a degree or so into a turn. never more than that
  cam.dip = Math.max(0, (cam.dip || 0) - dt * 2.2 * (0.25 + (cam.dip || 0)));
  if (cam.dip > 0.001) { const dp = cam.dip * (2 - cam.dip) * 1.1; camera.position.y -= dp; cam.focus.y -= dp * 0.35; }
  camera.up.set(0, 1, 0); camera.lookAt(cam.focus);
  if (cam.dip > 0.001) cam.focus.y += cam.dip * (2 - cam.dip) * 1.1 * 0.35;
  const side = title || ball.gone || ball.ride ? 0 : clamp((ball.v.x * Math.cos(yaw) - ball.v.z * Math.sin(yaw)) / 14, -1, 1);
  cam.lean = lerp(cam.lean || 0, side * 0.022, damp(2.5, dt));
  cam.roll = lerp(cam.roll, Math.sin(G.time * 0.4) * 0.004 * Math.min(G.depth, 5) + (title ? 0 : F.roll + F.upside * Math.PI) - cam.lean, damp(4, dt));
  camera.rotateZ(cam.roll);
  const fov = 30 + Math.min(4, (G.depth - 1) * 0.4) + G.pulse * 2 + (title ? 0 : F.fov * 0.6);
  if (Math.abs(camera.fov - fov) > 0.03) { camera.fov = lerp(camera.fov, fov, damp(4, dt)); camera.updateProjectionMatrix(); }
  sun.position.copy(ball.p).addScaledVector(LIGHT, 60); sun.target.position.copy(ball.p);
  sky.position.copy(camera.position);
  sea.position.x = cam.focus.x; sea.position.z = cam.focus.z; seaU.centre.value.copy(cam.focus);
}

// ============================================================
//  HUD
// ============================================================
function updateHUD() {
  if (hud.score !== G.score) { hud.score = G.score; $('score').textContent = fever.scoreText(G.score); }
  if (hud.best !== G.best) { hud.best = G.best; $('best').textContent = 'BEST ' + G.best.toLocaleString(); }
  fever.hudUpdate();
  if (hud.chain !== chain.length) { hud.chain = chain.length; $('chain').firstChild.nodeValue = chain.length; $('compass').classList.toggle('hungry', chain.length > 0); }
  const w = chainWorth();
  if (hud.worth !== w) { hud.worth = w; $('worth').textContent = w ? 'the moon would pay +' + w.toLocaleString() : ''; }
  const s = Math.round(clamp(G.sleep, 0, 100));
  if (hud.sleep !== s) { hud.sleep = s; $('sleepFill').style.width = s + '%'; }
  const waking = G.sleep < 28 && G.mode === 'play';
  if (hud.waking !== waking) { hud.waking = waking; document.body.classList.toggle('waking', waking); }
  const et = eyes.length ? Math.ceil(Math.max(0, G.eyesT)) * 10 + eyes.length : -1;
  if (hud.eyes !== et) { hud.eyes = et; const el = $('eyesTag'); el.classList.toggle('on', et >= 0); if (et >= 0) el.textContent = (eyes.length + 1) + ' EYES · ×2 · ' + Math.floor(et / 10); }
  const gl = ghost.best && !ghost.done && ghost.lead !== null ? Math.round(ghost.lead * 10) : null;
  if (hud.ghost !== gl) {
    hud.ghost = gl; const el = $('ghostTag'); el.classList.toggle('on', gl !== null);
    if (gl !== null) { el.textContent = (gl >= 0 ? 'AHEAD OF YOURSELF +' : 'BEHIND YOURSELF −') + (Math.abs(gl) / 10).toFixed(1) + 's'; el.classList.toggle('behind', gl < 0); }
  }
  // the needle points at dinner, as you see it on the screen
  const g = things.goal;
  if (g) {
    const dx = g.x - ball.p.x, dz = g.z - ball.p.z, cy = Math.cos(cam.yawNow), sy = Math.sin(cam.yawNow);
    let sx = dx * cy - dz * sy, up = -dx * sy - dz * cy;
    if (dream.uniforms.flip.value < 0) sx = -sx;
    if (F.upside > 0.5) { sx = -sx; up = -up; }
    $('needle').style.transform = `rotate(${(Math.atan2(sx, up) * 57.2958).toFixed(1)}deg)`;
    const dist = Math.max(0, Math.round((course.length - G.s) / 2));
    if (hud.dist !== dist) { hud.dist = dist; $('moonDist').textContent = dist <= 6 ? 'THE MOON IS HERE' : 'MOON · ' + dist + ' STEPS'; }
  }
}

// ============================================================
//  input
// ============================================================
function pressAction() {
  if (journal.isOpen()) return;
  A.init();
  if (G.mode === 'title') startGame();
  else if (G.mode === 'over') { if (G.overT > 0.7) { if (G.fake) stillAsleep(); else startGame(); } }
  else if (G.mode === 'play') { if (G.paused) togglePause(); else input.jumpBuf = 0.16; }
}
function togglePause() {
  if (G.mode !== 'play') return;
  G.paused = !G.paused;
  if (G.paused) { elHint.textContent = 'paused — press P to keep dreaming'; elHint.classList.add('on'); hintTimer = 1e9; if (A.ctx) A.ctx.suspend(); }
  else { hintTimer = 0; elHint.classList.remove('on'); if (A.ctx) A.ctx.resume(); }
}
function showMute() { $('muteBtn').textContent = A.muted ? 'MUTED · M' : ''; }
function toggleCam() {
  cam.mode = cam.mode ? 0 : 1; try { localStorage.setItem('molar_cam', String(cam.mode)); } catch (e) { /* ignore */ }
  hint(cam.mode ? 'camera: over your shoulder · C to change' : 'camera: from the corner · C to change', 3, true);
}
addEventListener('keydown', (e) => {
  if (e.repeat || journal.isOpen()) return;
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': input.l = true; e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': input.r = true; e.preventDefault(); break;
    case 'ArrowUp': case 'KeyW': input.u = true; e.preventDefault(); break;
    case 'ArrowDown': case 'KeyS': input.d = true; e.preventDefault(); break;
    case 'Space': case 'Enter': e.preventDefault(); pressAction(); break;
    case 'KeyC': if (G.mode === 'play') toggleCam(); break;
    case 'KeyM': A.setMuted(!A.muted); showMute(); break;
    case 'KeyP': case 'Escape': togglePause(); break;
  }
});
addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': input.l = false; break;
    case 'ArrowRight': case 'KeyD': input.r = false; break;
    case 'ArrowUp': case 'KeyW': input.u = false; break;
    case 'ArrowDown': case 'KeyS': input.d = false; break;
  }
});
addEventListener('blur', () => { input.l = input.r = input.u = input.d = false; input.tx = input.ty = 0; });
// touch and mouse: drag anywhere to lean, tap to hop
const touches = new Map(); let stick = null;
addEventListener('pointerdown', (e) => {
  if (journal.isOpen() || (e.target && e.target.closest && e.target.closest('a'))) return;
  if (G.mode !== 'play') { pressAction(); return; }
  A.init();
  const t = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
  touches.set(e.pointerId, t);
  if (!stick) stick = e.pointerId; else input.jumpBuf = 0.16;
});
addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId); if (!t || e.pointerId !== stick) return;
  const dx = e.clientX - t.x0, dy = e.clientY - t.y0, l = Math.hypot(dx, dy);
  if (l > 12) t.moved = true;
  const k = l < 10 ? 0 : Math.min(1, (l - 10) / 60) / (l || 1);
  input.tx = dx * k; input.ty = -dy * k;
});
const endTouch = (e) => {
  const t = touches.get(e.pointerId); touches.delete(e.pointerId);
  if (e.pointerId === stick) { stick = null; input.tx = input.ty = 0; if (t && !t.moved && performance.now() - t.t0 < 260 && G.mode === 'play') input.jumpBuf = 0.16; }
};
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
addEventListener('contextmenu', (e) => e.preventDefault());

// ============================================================
//  main loop
// ============================================================
// The screen ticks evenly; the timestamps it hands us do not (they are rounded, to a whole millisecond in some browsers).
// beat is the screen's own interval, worked out from the last few frames, and a frame that landed on the beat is given
// exactly a whole number of beats to live through. Only a frame that really was late or lost gets its raw time.
const RING = 32, ring = new Float32Array(RING), sorted = new Float32Array(RING);
let last = performance.now(), ringN = 0, ringI = 0, beat = 1 / 60, paceN = 0, paceLong = 0, paceOff = false;
function frameTime(raw) {
  if (!(raw > 0.001) || raw >= 0.2) { ringN = ringI = 0; paceN = paceLong = 0; return raw > 0 ? Math.min(0.05, raw) : 0; }   // a pause, a hidden tab: start again
  ring[ringI] = raw; ringI = (ringI + 1) % RING; if (ringN < RING) ringN++;
  if (ringN < 8) return Math.min(0.05, raw);
  for (let i = 0; i < ringN; i++) { const v = ring[i]; let j = i - 1; while (j >= 0 && sorted[j] > v) { sorted[j + 1] = sorted[j]; j--; } sorted[j + 1] = v; }
  const med = sorted[ringN >> 1], quick = sorted[1];
  let sum = 0, n = 0; for (let i = 0; i < ringN; i++) if (Math.abs(sorted[i] - med) < med * 0.15) { sum += sorted[i]; n++; }
  beat = n ? sum / n : med;
  // Missing frames? A mix of short and long frames is what stutter is made of, and so is a steady crawl, so draw fewer
  // pixels until it stops. If it has not stopped by the time there are no more to give up, the pixels were never the
  // trouble (a browser saving power holds the frame rate down whatever is drawn): have the sharpness back and leave it be.
  if (!paceOff && document.hasFocus()) {
    paceN++; if (raw > quick * 1.5 || beat > 0.024) paceLong++;
    if (paceN >= 150) {
      if (paceLong > 15) { if (prCap > 1) prCap = Math.max(1, prCap - 0.25); else { prCap = 2; paceOff = true; } resize(); }
      paceN = paceLong = 0;
    }
  } else paceN = paceLong = 0;
  const k = Math.round(raw / beat);
  return Math.min(0.05, k >= 1 && Math.abs(raw - k * beat) < beat * 0.25 ? k * beat : raw);
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const rdt = frameTime(raw);
  if (G.paused) { composer.render(); return; }
  tick(rdt);
  draw(rdt);
}
function tick(rdt) {
  G.time += rdt;
  let dt = rdt;
  if (G.hitstop > 0) { G.hitstop -= rdt; dt = 0; }
  if (G.mode === 'dying') dt *= 0.45;
  if (G.mode === 'over') { G.overT += rdt; dt *= 0.25; }
  if (G.mode === 'play' || G.mode === 'dying' || G.attract) simulate(dt);
  else if (G.mode === 'over') { things.update(dt, rdt); updateBall(dt); updateTeeth(dt); }
  things.ambient(rdt); journal.update(dt, rdt); pages.update(dt, rdt); talkTick(rdt);
  updateParticles(dt || rdt * 0.2);
  updateCamera(rdt);
  if (G.mode === 'play') updateHUD();
  if (hintTimer > 0) {
    hintTimer -= rdt; hintUp += rdt;
    if (hintQ.length && hintTimer < 1e8 && (hintUp >= 2.5 || hintTimer <= 0)) { const q = hintQ.shift(); hint(q[0], q[1], true); }
    else if (hintTimer <= 0) elHint.classList.remove('on');
  }
  // palette drift between depths
  if (G.palT < 1) {
    G.palT = Math.min(1, G.palT + rdt / 2.5); const p = PALETTES[G.pal], k = G.palT >= 1 ? 1 : 0.06;
    U.c0.value.lerp(p[0], k); U.c1.value.lerp(p[1], k); U.c2.value.lerp(p[2], k); U.c3.value.lerp(p[3], k);
  }
  G.hue = lerp(G.hue, (G.depth - 1) * 0.5, damp(0.8, rdt));
  A.tick();
}

let flowAcc = 0;
function draw(rdt) {
  G.pulse = Math.max(0, G.pulse - rdt * 1.6); G.hurt = Math.max(0, G.hurt - rdt * 2.2);
  const wake = G.mode === 'dying' ? clamp(0.5 + G.dyingT, 0, 1.2) : G.mode === 'over' ? (G.fake ? Math.max(0.12, 0.55 - G.overT * 0.09) : 0.55) : G.mode === 'play' ? clamp((28 - G.sleep) / 28, 0, 1) * 0.75 : 0;
  const du = dream.uniforms;
  du.time.value = G.time; du.wake.value = wake; du.pulse.value = G.pulse * 0.6; du.hurt.value = G.hurt;
  du.aberr.value = 0.4 + Math.min(0.6, (G.depth - 1) * 0.06) + G.hurt * 1.2 + (G.magnet > 0 ? 0.4 : 0);
  du.warp.value = 0.25 + Math.min(0.5, (G.depth - 1) * 0.04) + wake * 0.4;      // kept low on purpose: the screen should not swim
  du.aspect.value = camera.aspect;
  // somebody turned the dream down: the pool of light follows the marble
  _a.copy(ball.p).project(camera);
  du.spot.value.set((du.flip.value < 0 ? -_a.x : _a.x) * 0.5 + 0.5, _a.y * 0.5 + 0.5, G.mode === 'play' ? F.dark : 0);
  flowAcc += rdt * (0.013 + F.flow);
  U.time.value = G.time; U.flow.value = flowAcc + G.depth * 0.21;
  U.ball.value.copy(ball.gone ? _b.set(0, -9999, 0) : ball.p); U.ballR.value = ball.rad;
  skyMat.uniforms.time.value = G.time; skyMat.uniforms.hue.value = G.hue; skyMat.uniforms.warp.value = 1 + Math.min(3, (G.depth - 1) * 0.25) + F.skyWarp;
  glassU.time.value = liquidU.time.value = G.time;
  fever.draw(rdt);
  if (G.fake && G.mode === 'over') { const n = G.score + Math.floor(G.overT * 3) * 7; if (hud.fake !== n) { hud.fake = n; $('finalScore').textContent = n.toLocaleString(); } }
  bloom.strength = 0.4 + G.pulse * 0.35 + wake * 0.4;
  // the datamosh: on while a symptom keeps asking for it, eased in and out
  G.moshT = Math.max(0, (G.moshT || 0) - rdt);
  mosh.amount = lerp(mosh.amount, G.moshT > 0 && G.mode === 'play' ? 1 : 0, damp(G.moshT > 0 ? 2.5 : 5, rdt)); if (mosh.amount < 0.004 && !(G.moshT > 0)) mosh.amount = 0;
  mosh.enabled = mosh.amount > 0.002; if (!mosh.enabled) mosh.seeded = false; else mosh.uniforms.spot.value.set(du.spot.value.x, du.spot.value.y);
  floatOn(); composer.render(); floatOff();
}

// ============================================================
//  the fever, the things, the journal
// ============================================================
const helpers = { rand, pick, clamp, lerp, damp, V, easeOut, easeOutBack, randDir: core.randDir };
let things = null, journal = null, toys = null, cards = null, pages = null, slot = null;
const fever = createFever({
  THREE, scene, camera, G, F, ball, lib, chain, hud, A, dream, liquidU, flatCircle, unitOf, h: helpers,
  emit, burst, announce, popup, addScore, addPickup, hurt, C: COLS, talk: TALK.idle,
  course: () => course, groundY: restY, addCollider, removeCollider, eatChain,
  spawnHand: (x, z) => things.spawnHand(x, z), posters: () => things.posters, camYaw: () => cam.yawNow,
  makeCut: (e, geo, h) => things.makeCut(e, geo, h), killCut: (c) => things.killCut(c), draw: () => things.draw, M: () => things.M,
  loadTex: (u, o) => things.loadTex(u, o), url: (cat, f) => things.url(cat, f),
  madeOf: (t) => things.madeOf(t), unmade: (t) => things.unmade(t), madeFree: () => things.madeFree(),
  get standGeo() { return things.standGeo; }, get boardMat() { return things.boardMat; },
});
things = buildThings({
  THREE, scene, camera, renderer, G, F, U, ball, lib, fever, core, A, sfx, emit, burst, announce, popup, hint, addScore, addPickup, hurt, checkpoint, scatter,
  chain, freeTooth, skyMat, bakeEnvironment, flatCircle, unitOf, manifest, menGltf, menList, movers, winds, addCollider, removeCollider, groundY: restY,
  course: () => course, camYaw: () => cam.yawNow, journal: () => journal, C: COLS, h: helpers, CS, KIND,
});
toys = buildToys({
  THREE, scene, camera, G, F, U, ball, lib, fever, core, A, sfx, emit, burst, announce, popup, hint, addScore, addPickup, hurt, checkpoint, scatter, chain,
  unitOf, machGltf, movers, winds, plats, addCollider, removeCollider, addPlat, removePlat, groundY: restY, things, mats, cam, input,
  course: () => course, camYaw: () => cam.yawNow, C: COLS, h: helpers, CS, KIND, BALL_R, moreEyes: (n) => tooManyEyes(n),
});
things.addMakers(toys.makers);
const eyeRingGeo = new THREE.RingGeometry(0.84, 1, 44); eyeRingGeo.rotateX(-Math.PI / 2);
things.addMakers({
  // two spare eyes in a jar, waiting for somebody to belong to
  eyes(e, y) {
    const g = new THREE.Group(); g.position.set(e.x, y + 2.2, e.z);
    const jar = new THREE.Mesh(jarGeo, glassMat); jar.scale.setScalar(0.9); jar.renderOrder = 3;
    const a = lib.eyeball.clone(true), b = lib.eyeball.clone(true);
    a.scale.setScalar(0.74); b.scale.setScalar(0.74); a.position.set(-0.45, 0.08, 0); b.position.set(0.45, -0.08, 0.1);
    g.add(a, b, jar);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.5), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(eyeRingGeo, mat); ring.position.set(e.x, y + 0.09, e.z);
    scene.add(g, ring);
    let t = rand(6);
    return {
      update(dt) {
        t += dt; g.position.y = y + 2.2 + Math.sin(t * 2.2) * 0.25; g.rotation.y = t * 0.9; jar.rotation.x = t * 0.7;
        a.lookAt(ball.p); b.lookAt(ball.p);
        ring.rotation.y = -t * 0.6; mat.opacity = 0.5 + 0.3 * Math.sin(t * 4); ring.scale.setScalar(2.4 + 0.2 * Math.sin(t * 4));
        const dx = ball.p.x - e.x, dz = ball.p.z - e.z;
        if (dx * dx + dz * dz < 7.3 && Math.abs(ball.p.y - ball.rad - y) < 4 && tooManyEyes(2)) { _a.set(e.x, y + 2.2, e.z); burst(_a, 24, 11, COLS.GOLD, 0.6, 0.7); this.dead = true; }
      },
      kill() { scene.remove(g, ring); mat.dispose(); },
    };
  },
});
// what the cards need from the marble
function teleport(x, z) {
  const y = groundY(x, z); if (y < -1e8) return false;
  ball.p.set(x, y + ball.rad + 2.2, z); ball.v.set(0, 0, 0); ball.inv = 1.6; ball.stun = 0; ball.airT = 1; ball.grounded = false; ball.lastY = ball.p.y; ball.landed = 0;
  resetTrail(); findProgress(true); return true;
}
function collectNear(r, x = ball.p.x, z = ball.p.z) {
  let n = 0;
  for (let i = pickups.length - 1; i >= 0; i--) { const k = pickups[i]; if (k.grace > 0) continue; const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz < r * r && Math.abs(ball.p.y - k.y) < 6) { collect(i); n++; } }
  return n;
}
cards = buildCards({
  THREE, scene, camera, G, F, ball, lib, chain, pickups, A, sfx, emit, burst, announce, popup, hint, addScore, addPickup, unitOf, groundY: restY, flatCircle, fever,
  menGltf, menList, manifest, C: COLS, h: helpers, course: () => course, camYaw: () => cam.yawNow, teleport, collectNear, moreEyes: (n) => tooManyEyes(n),
});
things.addMakers(cards.makers);
journal = buildJournal({
  THREE, scene, camera, G, F, A, burst, popup, hint, addScore, h: helpers, C: COLS, manual: true, where: 'along the course',
  stuff: { get M() { return things.M; }, url: (cat, f) => things.url(cat, f) },
  setPaused(on) { if (G.mode === 'play' && G.paused !== on) togglePause(); },
});
slot = createSlot({ THREE, scene, G, A, sfx, burst, COLS, chrome: goldMat, cam, ball, get things() { return things; }, fever, feedTally, addScore, groundY, h: { clamp, lerp, pick, easeOutBack } });
pages = buildPages({ floor: terrain, art: { tex: U.art, rect: U.artRect, uv: U.artUV, k: U.artK, blank: marbleTex }, waveU: U.wave,  THREE, scene, camera, G, journal, things, hint, groundY: restY, ball, h: helpers, course: () => course, camMode: () => cam.mode });

// ---------- boot ----------
$('titleBest').innerHTML = (G.best ? 'BEST DREAM ' + G.best.toLocaleString() + '  ·  ' : '') + 'PAINTINGS: WEAVE  ·  MODELS: BLENDER + POLY PIZZA ARTISTS (SEE CREDITS)  ·  <a href="./planet.html">THE PLANET VERSION</a>';
resetRun(true);
G.mode = 'title';
updateCamera(0.016);
$('loading').classList.add('hidden');
requestAnimationFrame((t) => { last = t; frame(t); });

// debugging / testing hook
window.__molar = { terrain,
  G, F, A, fever, things, journal, hurt, ball, chain, pickups, flying, input, cam, movers, winds, plats, get toys() { return toys; }, startGame, resetRun, setDepth, buildLevel, simulate, eyes, tooManyEyes, closeEyes, ghost, lose, die, showOver, stillAsleep, pressAction, lib, scene, camera, renderer, dream, U, mats, generate, helpers,
  get course() { return course; }, get cards() { return cards; }, get pages() { return pages; }, teleport,
  step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); draw(dt); },
  poke() { draw(0.016); },
};
