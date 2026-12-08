// ============================================================
//  MOLAR SYSTEM — the moon is hungry. you are an eye in a jar. you have a fever.
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createFever } from './fever.js';
import { buildScenery } from './scenery.js';
import { buildStuff } from './stuff.js';
import { buildJournal } from './journal.js';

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

// ---------- world constants ----------
const R = 28;                 // planet radius
const FEED_R = 6.5;           // radius of the moon's dinner plate on the ground
const MOON_ALT = R + 17;
const MOON_SCALE = 6.5;
const GAP = 1.75;             // spacing between towed teeth
const STEP = 0.35;            // trail sample spacing
const TRAIL_MAX = 420;
const COLLECT_R = 2.2;
const MAX_CHAIN = 60;

const _a = V(), _b = V(), _c = V(), _d = V(), _e = V();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const Y_AXIS = V(0, 1, 0);

function randDir() {
  const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return V(s * Math.cos(t), u, s * Math.sin(t));
}
function anyTangent(up, out = V()) {
  if (Math.abs(up.y) < 0.9) out.set(0, 1, 0); else out.set(1, 0, 0);
  return out.addScaledVector(up, -out.dot(up)).normalize();
}
function arcDist(a, b) { return Math.acos(clamp(a.dot(b), -1, 1)) * R; }
function tangentToward(from, to, out) {
  out.copy(to).addScaledVector(from, -to.dot(from));
  const l = out.length();
  if (l < 1e-5) return anyTangent(from, out);
  return out.multiplyScalar(1 / l);
}
const _mv = V();
// walk unit point p along tangent dir by a surface distance (parallel-transports dir)
function moveAlong(p, dir, dist) {
  const a = dist / R, c = Math.cos(a), s = Math.sin(a);
  _mv.copy(p);
  p.multiplyScalar(c).addScaledVector(dir, s).normalize();
  dir.multiplyScalar(c).addScaledVector(_mv, -s);
  dir.addScaledVector(p, -dir.dot(p)).normalize();
}
const _ox = V(), _oz = V();
// models face +Z, up +Y
function orient(obj, up, fwd) {
  _oz.copy(fwd).addScaledVector(up, -fwd.dot(up));
  if (_oz.lengthSq() < 1e-8) anyTangent(up, _oz); else _oz.normalize();
  _ox.crossVectors(up, _oz);
  _m.makeBasis(_ox, up, _oz);
  obj.quaternion.setFromRotationMatrix(_m);
}
function place(obj, dir, height) { obj.position.copy(dir).multiplyScalar(R + height); }

// ============================================================
//  renderer / scene / post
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
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 1500);
camera.position.set(0, R + 16, -24);

const DreamShader = {
  uniforms: {
    tDiffuse: { value: null }, tOver: { value: null }, time: { value: 0 }, aberr: { value: 1 }, wake: { value: 0 },
    warp: { value: 1 }, pulse: { value: 0 }, hurt: { value: 0 }, aspect: { value: 1 },
    flip: { value: 1 }, tiles: { value: 1 }, kal: { value: 0 }, inv: { value: 0 }, melt: { value: 0 }, hue: { value: 0 },
    dbl: { value: 0 }, pix: { value: 0 }, swirl: { value: 0 }, zoom: { value: 0 }, scan: { value: 0.2 }, post: { value: 0 },
    heat: { value: 0 }, over: { value: 0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tOver;
    uniform float time, aberr, wake, warp, pulse, hurt, aspect, flip, tiles, kal, inv, melt, hue, dbl, pix, swirl, zoom, scan, post, heat, over;
    varying vec2 vUv;
    vec3 hueShift(vec3 c, float h){ const vec3 k = vec3(0.57735); float ca = cos(h), sa = sin(h); return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca); }
    float hash(float n){ return fract(sin(n) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      // the world turns over like a playing card
      float fl = abs(flip) < 0.03 ? (flip < 0.0 ? -0.03 : 0.03) : flip;
      uv.x = 0.5 + (uv.x - 0.5) / fl;
      float inside = step(abs(uv.x - 0.5), 0.5);
      // too many eyes
      float tn = floor(tiles + 0.5);
      if (tn > 1.5) uv = fract(uv * tn);
      vec2 c = uv - 0.5; float r = length(c);
      // the drain
      if (swirl > 0.001) {
        float a = swirl * 2.4 * pow(max(0.0, 1.0 - r * 1.5), 2.0) * sin(time * 0.7);
        float sn = sin(a), cs = cos(a); vec2 p = vec2(c.x * aspect, c.y);
        p = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs); c = vec2(p.x / aspect, p.y); uv = c + 0.5;
      }
      // kaleidoscope round the edges, the middle stays honest
      if (kal > 0.001) {
        vec2 p = vec2(c.x * aspect, c.y); float a = atan(p.y, p.x), rr = length(p);
        a = abs(mod(a + time * 0.2, 2.0943951) - 1.0471976);
        vec2 kp = rr * vec2(cos(a), sin(a)); kp.x /= aspect;
        uv = mix(uv, kp + 0.5, kal * smoothstep(0.2, 0.42, rr)); c = uv - 0.5;
      }
      uv = 0.5 + c * (1.0 - zoom * 0.07 * (0.5 + 0.5 * sin(time * 2.1)));
      if (melt > 0.001) { float n = hash(floor(uv.x * 70.0)); uv.y += melt * (0.02 + 0.1 * n) * (0.5 + 0.5 * sin(time * (0.8 + n * 2.0) + n * 6.28)); }
      uv.x += heat * 0.0035 * sin(uv.y * 90.0 + time * 9.0);
      if (pix > 0.001) { vec2 g = vec2(aspect, 1.0) * mix(420.0, 64.0, pix); uv = (floor(uv * g) + 0.5) / g; }
      c = uv - 0.5; r = length(c);
      uv += c * sin(r * 11.0 - time * 1.7) * 0.0035 * warp;
      uv += 0.0015 * warp * vec2(sin(uv.y * 22.0 + time * 1.3), cos(uv.x * 19.0 - time * 1.1));
      uv.x += scan * 0.012 * step(0.992, hash(floor(uv.y * 140.0) + floor(time * 14.0)));
      float a = aberr * (0.0015 + r * r * 0.03);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * a).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * a).b;
      if (dbl > 0.001) { vec2 o = vec2(0.035 * sin(time * 1.3), 0.014 * cos(time * 1.7)) * dbl; col = mix(col, texture2D(tDiffuse, uv + o).rgb, 0.45 * dbl); }
      if (over > 0.001) {
        vec3 w = texture2D(tOver, vUv * vec2(aspect, 1.0) * 1.3 + vec2(time * 0.012, sin(time * 0.2) * 0.05)).rgb;
        col = mix(col, w, over * smoothstep(0.62 - over * 0.42, 0.78, r * 1.25));
      }
      col = hueShift(col, hue);
      col = mix(col, clamp(1.0 - col, 0.0, 1.0), inv);
      if (post > 0.001) col = mix(col, floor(col * 4.0 + 0.5) / 4.0, post);
      col *= 1.0 - scan * 0.16 * (0.5 + 0.5 * sin(vUv.y * 900.0));
      col *= mix(1.0, smoothstep(1.0, 0.28, r), 0.5);
      float w2 = wake * smoothstep(0.05, 0.75, r + 0.16 * sin(time * 7.0) * wake);
      col = mix(col, vec3(1.0, 0.97, 0.9), clamp(w2, 0.0, 1.0) * 0.9);
      col += pulse * vec3(0.22, 0.17, 0.08);
      col = mix(col, vec3(1.0, 0.1, 0.2), hurt * 0.35 * smoothstep(0.15, 0.8, r));
      col = mix(vec3(0.02, 0.0, 0.05), col, inside);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.75, 0.86);
composer.addPass(bloom);
const dream = new ShaderPass(DreamShader);
composer.addPass(dream);
composer.addPass(new OutputPass());

let pointScale = 600, prCap = 2, slowT = 0;
function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, prCap);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  pointScale = (h * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
}
addEventListener('resize', resize);
resize();

// ============================================================
//  load assets
// ============================================================
const texLoader = new THREE.TextureLoader();
const loadTex = (url) => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));
const loadGLB = (url) => new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));

let skyTex, marbleTex, gltf, gltf2;
try {
  [skyTex, marbleTex, gltf, gltf2] = await Promise.all([
    loadTex('./assets/tex/sky.jpg'), loadTex('./assets/tex/marble.jpg'), loadGLB('./assets/models/molar_assets.glb'), loadGLB('./assets/models/fever_assets.glb'),
  ]);
} catch (err) {
  $('loadText').textContent = 'the dream failed to load. (serve this folder over http)';
  throw err;
}

const lib = {};
for (const n of ['hand', 'clock', 'walker', 'tooth', 'moon', 'prop_fish', 'prop_door', 'prop_piano', 'prop_bathtub', 'prop_flamingo']) {
  const o = gltf.scene.getObjectByName(n);
  if (!o) throw new Error('missing asset node: ' + n);
  o.position.set(0, 0, 0);
  lib[n] = o;
}
for (const n of ['fever_phone', 'fever_bed', 'fever_chair', 'fever_horse']) {
  const o = gltf2.scene.getObjectByName(n);
  if (!o) throw new Error('missing asset node: ' + n);
  o.position.set(0, 0, 0);
  lib[n] = o;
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
goldMat.color.set(0xffc21a); goldMat.metalness = 1; goldMat.roughness = 0.22;
goldMat.emissive.set(0xff8a00); goldMat.emissiveIntensity = 0.55;

// ============================================================
//  sky, planet, lights
// ============================================================
skyTex.colorSpace = THREE.SRGBColorSpace;
skyTex.wrapS = THREE.MirroredRepeatWrapping;
skyTex.wrapT = THREE.MirroredRepeatWrapping;
skyTex.generateMipmaps = false;
skyTex.minFilter = THREE.LinearFilter;

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { map: { value: skyTex }, time: { value: 0 }, hue: { value: 0 }, warp: { value: 1 }, texMix: { value: 0 } },
  vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform float time, hue, warp, texMix; varying vec3 vDir;
    vec3 hueShift(vec3 c, float h){ const vec3 k = vec3(0.57735); float ca = cos(h), sa = sin(h); return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca); }
    float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      vec3 d = normalize(vDir);
      vec3 sunDir = normalize(vec3(0.33, 0.22, 0.92));
      float t = dot(d, sunDir);
      // airbrushed sunset: night violet, magenta, molten orange towards the sun
      float w = t + 0.07 * warp * sin(d.x * 5.0 + time * 0.2) * sin(d.y * 4.0 - time * 0.15);
      vec3 col = mix(vec3(0.03, 0.01, 0.12), vec3(0.22, 0.05, 0.45), smoothstep(-1.0, -0.2, w));
      col = mix(col, vec3(0.85, 0.12, 0.55), smoothstep(-0.25, 0.45, w));
      col = mix(col, vec3(1.0, 0.45, 0.12), smoothstep(0.35, 0.85, w));
      col = mix(col, vec3(1.0, 0.85, 0.35), smoothstep(0.8, 1.0, w));
      float cl = sin(d.y * 9.0 + sin(d.x * 3.0 + time * 0.05) * 2.0 + sin(d.z * 4.0) * 1.5);
      col += vec3(0.25, 0.06, 0.2) * smoothstep(0.55, 1.0, cl) * smoothstep(-0.6, 0.6, w);
      vec3 q = floor(d * 140.0);
      float st = step(0.9965, h3(q)) * (0.5 + 0.5 * sin(time * 3.0 + h3(q + 3.0) * 40.0));
      col += vec3(1.0, 0.9, 1.0) * st * smoothstep(0.2, -0.5, w) * 1.4;
      // painted skies fade in behind the sun when they arrive
      if (texMix > 0.001) {
        float u = atan(d.z, d.x) / 6.2831853 + 0.5;
        float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
        vec2 uv = vec2(u * 2.0, v);
        uv.x += 0.014 * warp * sin(v * 14.0 + time * 0.33);
        uv.y += 0.010 * warp * sin(u * 31.41593 + time * 0.27);
        vec3 tc = texture2D(map, uv).rgb;
        float pole = smoothstep(0.55, 0.9, abs(d.y));
        vec2 puv = d.xz * 0.62 + 0.5 + 0.012 * warp * vec2(sin(d.z * 9.0 + time * 0.3), cos(d.x * 8.0 - time * 0.26));
        tc = mix(tc, texture2D(map, puv).rgb, pole);
        col = mix(col, tc, texMix);
      }
      // the striped sun
      vec3 su = normalize(cross(cross(sunDir, vec3(0.0, 1.0, 0.0)), sunDir));
      vec3 rel = d - sunDir * t; float sr = length(rel) / 0.3;
      if (t > 0.0 && sr < 1.0) {
        float ly = dot(rel, su) / 0.3;
        float bars = ly < 0.1 ? step(0.38, fract(ly * 5.0 - time * 0.03)) : 1.0;
        vec3 sc = mix(vec3(1.0, 0.18, 0.55), vec3(1.0, 0.92, 0.3), smoothstep(-0.9, 0.7, ly));
        col = mix(col, sc * 1.25, bars * smoothstep(1.0, 0.96, sr));
      }
      // a ringed planet, because of course
      vec3 pd = normalize(vec3(-0.6, 0.55, -0.45));
      vec3 ex = normalize(cross(pd, vec3(0.0, 1.0, 0.0))); vec3 ey = cross(ex, pd);
      if (dot(d, pd) > 0.0) {
        vec3 pr = d - pd * dot(d, pd); vec2 pl = vec2(dot(pr, ex), dot(pr, ey)) / 0.16;
        float rr = length(pl);
        vec2 rg = vec2(pl.x * 0.95 + pl.y * 0.3, (pl.y * 0.95 - pl.x * 0.3) * 3.2);
        float ring = smoothstep(2.25, 2.15, length(rg)) * smoothstep(1.35, 1.45, length(rg));
        float behind = step(rr, 1.0) * step(0.0, rg.y);
        if (rr < 1.0) {
          vec3 n = vec3(pl, sqrt(1.0 - rr * rr));
          float li = 0.25 + 0.75 * max(dot(n, normalize(vec3(0.6, 0.5, 0.6))), 0.0);
          col = mix(vec3(0.1, 0.55, 0.9), vec3(0.95, 0.4, 0.75), 0.5 + 0.5 * sin(pl.y * 9.0 + pl.x * 2.0)) * li;
        }
        col = mix(col, vec3(1.0, 0.85, 0.6), ring * (1.0 - behind) * 0.85);
      }
      col = hueShift(col, hue);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 32), skyMat);
sky.frustumCulled = false;
scene.add(sky);

// reflections come from the same dream sky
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

marbleTex.wrapS = marbleTex.wrapT = THREE.MirroredRepeatWrapping;
marbleTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const PALETTES = [
  ['#ff2e97', '#7a2cff', '#00e5d0', '#ffb01f'],
  ['#1b3cff', '#ff2e97', '#ffd23f', '#00e5d0'],
  ['#ff5a1f', '#b300ff', '#18c8ff', '#ff2e97'],
  ['#00b3a4', '#ff7a00', '#3a1fa8', '#ffe14d'],
  ['#ffb01f', '#ff2e97', '#4b1fd1', '#1ef2e3'],
  ['#120a5c', '#ff2e97', '#7cffcb', '#ff5e3a'],
].map((p) => p.map((c) => new THREE.Color(c)));

const planetU = {
  marble: { value: marbleTex }, gtex: { value: marbleTex }, stex: { value: marbleTex }, gmix: { value: 0 }, gover: { value: 0 }, grid: { value: 1 }, time: { value: 0 }, flow: { value: 0 },
  c0: { value: PALETTES[0][0].clone() }, c1: { value: PALETTES[0][1].clone() },
  c2: { value: PALETTES[0][2].clone() }, c3: { value: PALETTES[0][3].clone() },
  lightDir: { value: V(0, 1, 0) }, moonDir: { value: V(0, 1, 0) },
  feedR: { value: FEED_R }, feedGlow: { value: 0 }, radius: { value: R },
};
const planet = new THREE.Mesh(
  new THREE.SphereGeometry(R, 128, 80),
  new THREE.ShaderMaterial({
    uniforms: planetU,
    vertexShader: /* glsl */`varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D marble, gtex, stex; uniform float time, flow, feedR, feedGlow, radius, gmix, gover, grid;
      uniform vec3 c0, c1, c2, c3, lightDir, moonDir;
      varying vec3 vPos;
      vec3 ramp(float t){
        t = fract(t) * 4.0; float f = smoothstep(0.15, 0.85, fract(t)); float i = floor(t);
        if (i < 0.5) return mix(c0, c1, f);
        if (i < 1.5) return mix(c1, c2, f);
        if (i < 2.5) return mix(c2, c3, f);
        return mix(c3, c0, f);
      }
      float tri(vec3 p, vec3 n){
        vec3 w = pow(abs(n), vec3(6.0)); w /= (w.x + w.y + w.z);
        const float s = 0.034;
        return texture2D(marble, p.yz * s).g * w.x + texture2D(marble, p.zx * s + 0.37).g * w.y + texture2D(marble, p.xy * s + 0.71).g * w.z;
      }
      vec3 tri3(sampler2D t, vec3 p, vec3 n, float s){
        vec3 w = pow(abs(n), vec3(6.0)); w /= (w.x + w.y + w.z);
        return texture2D(t, p.yz * s).rgb * w.x + texture2D(t, p.zx * s + 0.37).rgb * w.y + texture2D(t, p.xy * s + 0.71).rgb * w.z;
      }
      void main(){
        vec3 N = normalize(vPos);
        vec3 Vd = normalize(cameraPosition - vPos);
        // airbrushed colour fields, slow and soft
        vec3 q = vPos * 0.085;
        float f1 = sin(q.x * 1.3 + sin(q.y * 1.7 + time * 0.07) * 1.6 + flow * 6.0);
        float f2 = sin(q.y * 1.1 + sin(q.z * 1.9 - time * 0.05) * 1.4 + flow * 4.0);
        float f3 = sin(q.z * 1.5 + sin(q.x * 1.2 + time * 0.06) * 1.8);
        vec3 col = ramp(0.3 * f1 + 0.17 * f2 + 0.1 * f3 + flow) * 0.62;
        // a little marbling so it is not plastic
        float g = tri(vPos + 0.7 * vec3(sin(vPos.y * 0.21 + time * 0.31), sin(vPos.z * 0.19 + time * 0.27), sin(vPos.x * 0.23 - time * 0.29)), N);
        col *= 0.8 + 0.4 * g;
        col += vec3(1.0, 0.9, 1.0) * smoothstep(0.035, 0.0, abs(g - 0.5)) * 0.22;
        // painted ground, when it arrives
        if (gmix > 0.001) col = mix(col, tri3(gtex, vPos, N, 0.05) * 0.78, gmix);
        // where the binder cover changes its mind
        float m = sin(vPos.x * 0.085 + 0.7 + sin(vPos.z * 0.05) * 1.5) * sin(vPos.y * 0.09 + 1.9) + 0.6 * sin(vPos.z * 0.11 + vPos.x * 0.04 + time * 0.03 + flow * 3.0);
        // checkerboard
        vec3 cp = vPos * 0.21;
        float chk = step(0.0, sin(cp.x * 3.14159) * sin(cp.y * 3.14159) * sin(cp.z * 3.14159));
        col = mix(col, mix(vec3(0.015, 0.0, 0.05), vec3(0.8, 0.78, 0.86), chk), smoothstep(-0.72, -0.8, m) * 0.95);
        // black neon laser grid
        vec3 gd = 0.5 - abs(fract(vPos * 0.36) - 0.5);
        gd /= max(vec3(0.25), sqrt(max(vec3(0.0), 1.0 - N * N)));
        float ld = min(min(gd.x, gd.y), gd.z);
        float line = smoothstep(0.045, 0.012, ld), halo = smoothstep(0.28, 0.0, ld);
        vec3 lc = mix(c2, c0, 0.5 + 0.5 * sin(vPos.y * 0.2 + time * 0.6));
        float gm = grid * smoothstep(0.3, 0.42, m);
        col = mix(col, vec3(0.012, 0.0, 0.035) + lc * (line * 2.6 + halo * 0.2), gm);
        // everything is made of something else for a while
        if (gover > 0.001) col = mix(col, tri3(stex, vPos, N, 0.085) * 0.85, gover);
        col *= 0.62 + 0.38 * max(dot(N, lightDir), 0.0);
        vec3 H = normalize(lightDir + Vd);
        col += pow(max(dot(N, H), 0.0), 90.0) * 0.22;
        float rim = pow(1.0 - max(dot(N, Vd), 0.0), 3.0);
        col += rim * mix(c2, vec3(1.0, 0.6, 0.85), 0.5) * 0.4;
        // the moon's dinner plate
        float d = acos(clamp(dot(N, moonDir), -1.0, 1.0)) * radius;
        vec3 t1 = normalize(cross(moonDir, vec3(0.31, 0.92, 0.23))); vec3 t2 = cross(moonDir, t1);
        float ang = atan(dot(N, t2), dot(N, t1));
        float ring = smoothstep(0.55, 0.0, abs(d - feedR)) * (0.55 + 0.45 * step(0.0, sin(ang * 14.0 + time * 2.5)));
        float inside = 1.0 - smoothstep(feedR * 0.15, feedR, d);
        col += vec3(1.0, 0.86, 0.5) * (ring * (1.0 + feedGlow * 1.5) + inside * (0.14 + 0.2 * feedGlow));
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
);
scene.add(planet);

const hemi = new THREE.HemisphereLight(0xffd0ee, 0x3a1a9a, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc49a, 2.6);
scene.add(sun, sun.target);

// soft blob shadow texture
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(12,2,30,0.62)'); gr.addColorStop(0.6, 'rgba(12,2,30,0.34)'); gr.addColorStop(1, 'rgba(12,2,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const flatCircle = new THREE.CircleGeometry(1, 24); flatCircle.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const holeMat = new THREE.MeshBasicMaterial({ color: 0x05010c, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const holeRingGeo = new THREE.RingGeometry(1.0, 1.22, 32); holeRingGeo.rotateX(-Math.PI / 2);
const holeRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.35, 0.9), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const shadowPool = [];
function getShadow(radius) {
  const s = shadowPool.pop() || new THREE.Mesh(flatCircle, shadowMat);
  s.scale.setScalar(radius); s.userData.r = radius; s.renderOrder = 1; scene.add(s); return s;
}
function freeShadow(s) { if (!s) return; scene.remove(s); shadowPool.push(s); }
function putShadow(s, dir, k = 1) {
  s.position.copy(dir).multiplyScalar(R + 0.07);
  s.quaternion.setFromUnitVectors(Y_AXIS, dir);
  s.scale.setScalar(s.userData.r * k);
}

// ---------- particles ----------
const PMAX = 800;
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX);
const pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pMaxL = new Float32Array(PMAX), pBase = new Float32Array(PMAX), pGrav = new Float32Array(PMAX);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('pcolor', new THREE.BufferAttribute(pCol, 3));
pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { scale: { value: 600 } },
  vertexShader: /* glsl */`attribute float psize; attribute vec3 pcolor; varying vec3 vC; uniform float scale;
    void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = psize * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`varying vec3 vC; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a * 1.7, a); }`,
});
const points = new THREE.Points(pGeo, pMat);
points.frustumCulled = false; points.renderOrder = 5;
scene.add(points);
let pNext = 0;
function emit(pos, vx, vy, vz, col, size, life, grav = 0) {
  const i = pNext; pNext = (pNext + 1) % PMAX; const j = i * 3;
  pPos[j] = pos.x; pPos[j + 1] = pos.y; pPos[j + 2] = pos.z;
  pVel[j] = vx; pVel[j + 1] = vy; pVel[j + 2] = vz;
  pCol[j] = col.r; pCol[j + 1] = col.g; pCol[j + 2] = col.b;
  pLife[i] = pMaxL[i] = life; pBase[i] = size; pGrav[i] = grav;
}
function burst(pos, n, speed, col, size, life, grav = 0) {
  for (let i = 0; i < n; i++) {
    const d = randDir(); const s = speed * rand(0.35, 1);
    emit(pos, d.x * s, d.y * s, d.z * s, col, size * rand(0.6, 1.3), life * rand(0.6, 1.2), grav);
  }
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    if (pLife[i] <= 0) { if (pSize[i] !== 0) pSize[i] = 0; continue; }
    const j = i * 3;
    if (pGrav[i] !== 0) {
      const x = pPos[j], y = pPos[j + 1], z = pPos[j + 2]; const l = Math.hypot(x, y, z) || 1; const g = (pGrav[i] * dt) / l;
      pVel[j] -= x * g; pVel[j + 1] -= y * g; pVel[j + 2] -= z * g;
    }
    pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt;
    pLife[i] -= dt;
    pSize[i] = pLife[i] > 0 ? pBase[i] * Math.min(1, (pLife[i] / pMaxL[i]) * 1.6) : 0;
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.pcolor.needsUpdate = true; pGeo.attributes.psize.needsUpdate = true;
  pMat.uniforms.scale.value = pointScale;
}
const C_WHITE = new THREE.Color(1, 0.95, 0.85), C_GOLD = new THREE.Color(1, 0.7, 0.15), C_PINK = new THREE.Color(1, 0.3, 0.55),
  C_TEAL = new THREE.Color(0.2, 0.95, 0.85), C_RED = new THREE.Color(1, 0.15, 0.15), C_CREAM = new THREE.Color(1, 0.9, 0.6);

// ============================================================
//  audio — everything is synthesised
// ============================================================
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
const KEYS = [0, -2, 3, -4, 5, 0, 2, -5];
const PATTERNS = [
  [4, -1, 2, -1, 3, -1, 1, -1, 2, -1, 0, -1, 1, -1, -1, -1],
  [0, 2, 4, -1, 5, -1, 4, -1, 3, -1, 2, -1, 4, -1, -1, -1],
  [5, -1, 4, 2, -1, -1, 3, -1, 4, -1, 2, 0, -1, -1, 1, -1],
  [7, -1, 5, -1, 4, -1, 5, -1, 3, -1, -1, 2, -1, -1, 0, -1],
];
const A = {
  ctx: null, muted: false, step: 0, nextNote: 0, pat: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.75;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.31;
    const fb = c.createGain(); fb.gain.value = 0.4; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    const wet = c.createGain(); wet.gain.value = 0.33;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(wet); wet.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.55; this.music.connect(this.master); this.music.connect(this.echo);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.sfxWet = c.createGain(); this.sfxWet.gain.value = 0.55; this.sfxWet.connect(this.echo);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // drone
    this.drone = c.createGain(); this.drone.gain.value = 0.05; this.drone.connect(this.music);
    this.droneOsc = [];
    for (const [f, det] of [[65.4, -5], [98.1, 4], [130.8, 7]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det; o.connect(this.drone); o.start(); this.droneOsc.push(o);
    }
    this.nextNote = c.currentTime + 0.2;
  },
  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.05); },
  tone(f, o = {}) {
    const c = this.ctx; if (!c) return;
    const { type = 'sine', dur = 0.25, vol = 0.2, slide = 0, when = 0, attack = 0.004, wet = false, bus = null, detune = 0 } = o;
    const t = c.currentTime + when;
    const osc = c.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(Math.max(20, f), t); osc.detune.value = detune;
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(bus || this.sfx); if (wet) g.connect(this.sfxWet);
    osc.start(t); osc.stop(t + dur + 0.05);
  },
  noise(o = {}) {
    const c = this.ctx; if (!c) return;
    const { dur = 0.2, vol = 0.2, freq = 1000, q = 1, type = 'bandpass', when = 0, slide = 0, wet = false } = o;
    const t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); if (wet) g.connect(this.sfxWet);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  nf(deg, oct = 0) { return 261.63 * Math.pow(2, (SCALE[((deg % SCALE.length) + SCALE.length) % SCALE.length] + KEYS[(G.depth - 1) % KEYS.length]) / 12 + oct); },
  // lullaby music box, scheduled a little ahead of time
  tick() {
    const c = this.ctx; if (!c) return;
    const playing = G.mode === 'play' || G.mode === 'dying';
    this.music.gain.setTargetAtTime(playing ? 0.55 : 0.3, c.currentTime, 0.3);
    const bpm = Math.min(132, 78 + G.depth * 5);
    const sd = 60 / bpm / 2;
    if (this.nextNote < c.currentTime - 0.5) this.nextNote = c.currentTime + 0.05;
    while (this.nextNote < c.currentTime + 0.14) {
      const when = Math.max(0, this.nextNote - c.currentTime);
      const s = this.step % 16;
      if (s === 0 && this.step % 32 === 0) this.pat = (Math.random() * PATTERNS.length) | 0;
      const n = PATTERNS[this.pat][s];
      const waking = playing && G.sleep < 28;
      if (n >= 0 && Math.random() > 0.08) {
        const f = this.nf(n + 2 + (Math.random() < F.wrong ? pick([-1, 1, 5]) : 0), 0);
        const det = (waking ? rand(-45, 45) : 0) + F.detune;
        this.tone(f, { type: 'sine', dur: 0.9, vol: 0.13, when, bus: this.music, detune: det });
        this.tone(f * 3.01, { type: 'sine', dur: 0.25, vol: 0.025, when, bus: this.music, detune: det });
      }
      if (s % 8 === 0) this.tone(this.nf(s === 0 ? 0 : 3, -2), { type: 'triangle', dur: sd * 7, vol: 0.11, when, bus: this.music, attack: 0.03 });
      if (waking) this.noise({ dur: 0.03, vol: 0.12, freq: 3500, q: 3, when });
      this.nextNote += sd; this.step++;
    }
  },
};
function sfx(name, a = 0) {
  if (!A.ctx || G.attract) return;
  switch (name) {
    case 'collect': A.tone(A.nf(a % 15, 0), { type: 'triangle', dur: 0.28, vol: 0.22, wet: true }); A.tone(A.nf(a % 15, 1), { dur: 0.16, vol: 0.07 }); break;
    case 'gold': for (let i = 0; i < 4; i++) A.tone(A.nf(a + i * 2, 1), { type: 'triangle', dur: 0.25, vol: 0.14, when: i * 0.06, wet: true }); break;
    case 'jump': A.tone(240, { dur: 0.16, vol: 0.14, slide: 320 }); break;
    case 'land': A.noise({ dur: 0.07, vol: 0.12, freq: 240, q: 0.8, type: 'lowpass' }); break;
    case 'chomp': A.tone(110, { dur: 0.16, vol: 0.4, slide: -60 }); A.noise({ dur: 0.07, vol: 0.2, freq: 1200, q: 1.5 });
      A.tone(A.nf(a % 15, 0), { type: 'square', dur: 0.14, vol: 0.05, wet: true }); break;
    case 'feedDone': [0, 2, 4, 7].forEach((d, i) => A.tone(A.nf(d + Math.min(a, 6), 0), { type: 'triangle', dur: 0.9, vol: 0.13, when: i * 0.07, wet: true })); break;
    case 'hit': A.tone(190, { type: 'sawtooth', dur: 0.4, vol: 0.3, slide: -140 }); A.noise({ dur: 0.3, vol: 0.3, freq: 700, q: 0.6 }); break;
    case 'ring': for (let i = 0; i < 8; i++) A.tone(i % 2 ? 2350 : 1900, { type: 'square', dur: 0.04, vol: 0.05 * (a || 1), when: i * 0.04 }); break;
    case 'crunch': A.noise({ dur: 0.12, vol: 0.28, freq: 1800, q: 2 }); A.tone(300, { type: 'square', dur: 0.1, vol: 0.1, slide: -200 }); break;
    case 'stomp': A.tone(620, { type: 'square', dur: 0.14, vol: 0.14, slide: -470 }); A.tone(A.nf(4 + a * 2, 1), { dur: 0.6, vol: 0.2, wet: true }); A.noise({ dur: 0.1, vol: 0.2, freq: 400, type: 'lowpass' }); break;
    case 'handWarn': A.tone(46, { type: 'sawtooth', dur: 1.0, vol: 0.1 * a, slide: 40, attack: 0.3 }); break;
    case 'handRise': A.noise({ dur: 0.28, vol: 0.22 * a, freq: 300, slide: 2600, q: 1.2 }); A.tone(90, { type: 'sawtooth', dur: 0.25, vol: 0.14 * a, slide: 260 }); break;
    case 'depth': A.tone(A.nf(0, -2), { dur: 2.4, vol: 0.3, wet: true }); A.tone(A.nf(2, -1), { dur: 2.0, vol: 0.14, wet: true }); A.tone(A.nf(4, 0), { dur: 1.6, vol: 0.1, when: 0.1, wet: true }); break;
    case 'door': for (let i = 0; i < 6; i++) A.tone(A.nf(i * 2, 0), { type: 'sine', dur: 0.5, vol: 0.12, when: i * 0.05, wet: true }); break;
    case 'honk': A.tone(820, { type: 'sawtooth', dur: 0.12, vol: 0.06, slide: 500 }); break;
    case 'start': [0, 2, 4, 5, 7].forEach((d, i) => A.tone(A.nf(d, 0), { type: 'triangle', dur: 0.7, vol: 0.14, when: i * 0.08, wet: true })); break;
    case 'over': for (let i = 0; i < 24; i++) A.tone(i % 2 ? 2350 : 1900, { type: 'square', dur: 0.045, vol: 0.09, when: i * 0.045 });
      A.tone(520, { type: 'sawtooth', dur: 1.4, vol: 0.2, slide: -470, wet: true }); break;
  }
}

// ============================================================
//  game state
// ============================================================
const G = {
  mode: 'loading', attract: true, paused: false,
  time: 0, playTime: 0, overT: 0, dyingT: 0,
  score: 0, best: 0, sleep: 100, depth: 1, fed: 0, longest: 0, snoozed: 0,
  combo: 0, comboTotal: 0, comboIdle: 0,
  shake: 0, hitstop: 0, pulse: 0, hurt: 0, magnet: 0,
  handTimer: 4, clockTimer: 3, stompChain: 0, stompTimer: 0, hintStage: 0, botWant: 5,
  pal: 0, palT: 1, hue: 0,
};
try { G.best = parseInt(localStorage.getItem('molar_best') || '0', 10) || 0; } catch (e) { /* private mode */ }

const input = { left: false, right: false, steer: 0, jumpBuf: 0, touchSteer: 0 };

// the fever writes these; the dream obeys them
const F = {
  steer: 1, slide: 0, grav: 1, jump: 1, time: 1, speed: 1, size: 1, drain: 1, mult: 1, fragile: 1,
  shield: false, naked: false, frozen: false, noJump: false, autoJump: false, floatTeeth: false,
  cam: null, roll: 0, fov: 0, flow: 0, skyWarp: 0, detune: 0, wrong: 0,
};

const BALL_R = 1.3;
const player = {
  p: V(0, 1, 0), h: V(0, 0, 1), y: 0, vy: 0, speed: 12.5, inv: 0, phase: 0, squash: 0, size: 1,
  holder: new THREE.Group(), inner: new THREE.Group(), bubbles: new THREE.Group(),
  look: V(0, R + 5, 10), shadow: null, glance: 3,
  rollQ: new THREE.Quaternion(), slosh: V(), sloshV: V(),
};
const jarVert = /* glsl */`varying vec3 vN, vO, vW;
  void main(){ vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const glassU = { time: { value: 0 }, lightDir: { value: V(0, 1, 0) }, tint: { value: new THREE.Color(0.75, 0.95, 1.0) } };
const glassMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: glassU, vertexShader: jarVert,
  fragmentShader: /* glsl */`
    uniform float time; uniform vec3 lightDir, tint; varying vec3 vN, vO, vW;
    void main(){
      vec3 N = normalize(vN); vec3 Vd = normalize(cameraPosition - vW);
      float front = gl_FrontFacing ? 1.0 : 0.0; if (!gl_FrontFacing) N = -N;
      float fres = pow(1.0 - clamp(dot(N, Vd), 0.0, 1.0), 2.4);
      vec3 col = mix(tint, vec3(1.0), fres) * (0.6 + fres);
      float alpha = 0.05 + 0.6 * fres;
      float sp = pow(max(dot(N, normalize(lightDir + Vd)), 0.0), 140.0) * front;
      col += vec3(2.6) * sp; alpha += sp;
      // a checkered seam and two gold hoops, so you can see it roll
      vec3 o = normalize(vO);
      float band = smoothstep(0.085, 0.075, abs(o.y));
      float chk = step(0.0, sin(atan(o.z, o.x) * 9.0) * (o.y > 0.0 ? 1.0 : -1.0));
      float hoop = max(smoothstep(0.022, 0.012, abs(o.x)), smoothstep(0.022, 0.012, abs(o.z))) * (1.0 - band);
      col = mix(col, mix(vec3(0.03, 0.01, 0.06), vec3(1.0), chk), band * 0.92);
      alpha = mix(alpha, 0.9, band * (0.3 + 0.6 * front));
      col = mix(col, vec3(2.2, 1.5, 0.4), hoop); alpha = max(alpha, hoop * (0.35 + 0.5 * front));
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }`,
});
const liquidU = { time: { value: 0 }, color: { value: new THREE.Color(0.1, 0.85, 1.0) } };
const liquidMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: liquidU, vertexShader: jarVert,
  fragmentShader: /* glsl */`
    uniform float time; uniform vec3 color; varying vec3 vN, vO, vW;
    void main(){
      vec3 N = normalize(vN); vec3 Vd = normalize(cameraPosition - vW);
      float f = pow(1.0 - max(dot(N, Vd), 0.0), 1.6);
      float sw = 0.5 + 0.5 * sin(vO.y * 7.0 + time * 2.2 + sin(vO.x * 5.0 + time * 1.3) * 1.5);
      gl_FragColor = vec4(color * (0.55 + 0.9 * f + 0.25 * sw), 0.16 + 0.5 * f + 0.06 * sw);
    }`,
});
const jarGeo = new THREE.SphereGeometry(BALL_R, 40, 28);
player.glass = new THREE.Mesh(jarGeo, glassMat); player.glass.renderOrder = 3;
player.liquid = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 0.9, 32, 20), liquidMat); player.liquid.renderOrder = 2;
player.eye = lib.eyeball.clone(true); player.eye.position.set(0, 0, 0); player.eye.scale.setScalar(1.56);
{
  const bubMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  const bubGeo = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(bubGeo, bubMat); b.scale.setScalar(rand(0.035, 0.09)); b.renderOrder = 2;
    b.userData = { a: rand(6.28), r: rand(0.45, 0.8), h: rand(0.25, 0.75), s: rand(0.6, 1.6) };
    player.bubbles.add(b);
  }
}
player.inner.add(player.eye, player.liquid, player.bubbles, player.glass);
player.holder.add(player.inner);
scene.add(player.holder);
player.shadow = getShadow(1.5);
const playerWorld = V();

const trail = []; let trailAcc = 0;
const chain = [];      // {t, dir, gold}
const pickups = [];    // {t, dir, gold, loose, life, vel, vdir, grace, phase, shadow}
const flying = [];     // teeth on their way into the moon
const clocks = [], hands = [], doors = [], flamingos = [], flowers = [], skyThings = [], skyEyes = [], fishes = [];

// ---------- teeth ----------
const toothPool = { n: [], g: [] };
function getTooth(gold) {
  const pool = gold ? toothPool.g : toothPool.n;
  let t = pool.pop();
  if (!t) {
    const holder = new THREE.Group(); const model = lib.tooth.clone(true);
    if (gold) model.traverse((o) => { if (o.isMesh && o.material.name === 'tooth_enamel') o.material = goldMat; });
    holder.add(model);
    t = { holder, model, gold };
  }
  t.model.position.set(0, 0, 0); t.model.rotation.set(0, 0, 0); t.model.scale.setScalar(1.25); t.holder.visible = true;
  scene.add(t.holder);
  return t;
}
function freeTooth(t) { scene.remove(t.holder); (t.gold ? toothPool.g : toothPool.n).push(t); }

function addPickup(dir, gold = false, loose = false) {
  const k = { t: getTooth(gold), dir: dir.clone(), gold, loose, life: loose ? 7 : 0, vel: 0, vdir: V(), grace: loose ? 0.5 : 0, phase: rand(6.28), shadow: getShadow(0.8) };
  pickups.push(k);
  return k;
}
function removePickup(i) { const k = pickups[i]; freeTooth(k.t); freeShadow(k.shadow); pickups.splice(i, 1); }
function spawnArc(nearPlayerOk = false) {
  let dir;
  for (let i = 0; i < 20; i++) { dir = randDir(); if (nearPlayerOk || arcDist(dir, player.p) > 13) break; }
  const hd = anyTangent(dir).applyAxisAngle(dir, rand(6.28));
  const n = 3 + ((Math.random() * 3) | 0); const curve = rand(-0.12, 0.12);
  for (let i = 0; i < n; i++) {
    let ok = true;
    for (const k of pickups) if (arcDist(k.dir, dir) < 2) { ok = false; break; }
    if (ok) addPickup(dir, i === n - 1 && Math.random() < 0.3);
    hd.applyAxisAngle(dir, curve); moveAlong(dir, hd, 2.7);
  }
}
function scatter(n) {
  for (let i = 0; i < n && chain.length; i++) {
    const c = chain.pop(); freeTooth(c.t);
    const k = addPickup(c.dir, c.gold, true);
    anyTangent(k.dir, k.vdir).applyAxisAngle(k.dir, rand(6.28)); k.vel = rand(5, 11);
  }
}

// ---------- moon ----------
const moon = {
  dir: V(0, 1, 0), axis: V(1, 0, 0), root: lib.moon.clone(true), squash: 0, eyes: [], up: V(0, 1, 0), feedTimer: 0,
  mouthLocal: V(0, -0.3, 0.98), mouthW: V(), glow: 0,
};
for (const n of ['moon_eye_L', 'moon_eye_R']) {
  const socket = moon.root.getObjectByName(n);
  const e = lib.eyeball.clone(true); e.position.set(0, 0, 0); e.scale.setScalar(0.43);
  socket.add(e); moon.eyes.push(e);
}
moon.root.scale.setScalar(MOON_SCALE);
scene.add(moon.root);
const beamLen = MOON_ALT - R - 2;
const beamGeo = new THREE.CylinderGeometry(2.6, FEED_R, beamLen, 48, 1, true);
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { time: { value: 0 }, glow: { value: 0 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`uniform float time, glow; varying vec2 vUv;
    void main(){
      float y = vUv.y;
      float streak = 0.55 + 0.45 * sin(vUv.x * 75.4 + sin(y * 6.0 + time) * 2.0);
      float rise = 0.6 + 0.4 * sin(y * 26.0 - time * (3.0 + glow * 6.0));
      float a = (0.07 + 0.24 * pow(1.0 - y, 1.5)) * streak * rise * (0.85 + glow * 0.7);
      gl_FragColor = vec4(vec3(1.7, 1.45, 0.8), clamp(a, 0.0, 0.6));
    }`,
});
const beam = new THREE.Mesh(beamGeo, beamMat);
beam.renderOrder = 4; beam.frustumCulled = false;
scene.add(beam);

// ---------- decor ----------
function buildDecor() {
  // flamingos that panic
  for (let i = 0; i < 12; i++) {
    const dir = randDir(); const holder = new THREE.Group(); const model = lib.prop_flamingo.clone(true); model.scale.setScalar(2.7); holder.add(model);
    place(holder, dir, 0); orient(holder, dir, anyTangent(dir).applyAxisAngle(dir, rand(6.28)));
    scene.add(holder); flamingos.push({ dir, holder, model, y: 0, vy: 0, cd: 0 });
  }
  // eye flowers that watch
  const stalkGeo = new THREE.CylinderGeometry(0.05, 0.1, 1.6, 6); stalkGeo.translate(0, 0.8, 0);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x0b3d2e, roughness: 0.7 });
  for (let i = 0; i < 18; i++) {
    const dir = randDir(); const holder = new THREE.Group();
    holder.add(new THREE.Mesh(stalkGeo, stalkMat));
    const eye = lib.eyeball.clone(true); eye.position.set(0, 1.85, 0); eye.scale.setScalar(rand(0.7, 1.05)); holder.add(eye);
    const s = rand(0.8, 1.5); holder.scale.setScalar(s);
    place(holder, dir, 0); orient(holder, dir, anyTangent(dir));
    scene.add(holder); flowers.push({ dir, holder, eye });
  }
  // doors: step through one and you become magnetic
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group(); const model = lib.prop_door.clone(true); model.scale.setScalar(4.2); holder.add(model);
    const d = { dir: randDir(), holder, model, state: 'idle', t: 0 };
    place(holder, d.dir, 0); orient(holder, d.dir, anyTangent(d.dir).applyAxisAngle(d.dir, rand(6.28)));
    scene.add(holder); doors.push(d);
  }
  // things that drift overhead for no reason
  const kinds = [['prop_piano', 13], ['prop_bathtub', 12], ['prop_door', 16], ['prop_flamingo', 15], ['prop_piano', 9], ['prop_bathtub', 17], ['tooth', 14], ['prop_door', 11], ['clock', 12], ['prop_flamingo', 22]];
  for (const [name, sc] of kinds) {
    const obj = lib[name].clone(true); obj.scale.setScalar(sc * rand(0.8, 1.3));
    const axis = randDir(); const base = anyTangent(axis).applyAxisAngle(axis, rand(6.28)).multiplyScalar(rand(70, 135));
    obj.rotation.set(rand(6.28), rand(6.28), rand(6.28));
    scene.add(obj); skyThings.push({ obj, axis, base, speed: rand(0.02, 0.07) * (Math.random() < 0.5 ? -1 : 1), spin: V(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)) });
  }
  // one colossal arm reaching in from very far away
  {
    const obj = lib.hand.clone(true); obj.scale.setScalar(46);
    const axis = randDir(); const base = anyTangent(axis).multiplyScalar(190);
    scene.add(obj); skyThings.push({ obj, axis, base, speed: 0.012, spin: V(0, 0.08, 0), pointIn: true });
  }
  // the sky is watching
  for (let i = 0; i < 7; i++) {
    const e = lib.eyeball.clone(true); e.scale.setScalar(rand(18, 34));
    e.position.copy(randDir().multiplyScalar(rand(170, 260)));
    scene.add(e); skyEyes.push(e);
  }
  // fish schools on great circles
  const schools = [[R + 4.6, 9, 0.11], [R + 5.4, 7, -0.08], [R + 14, 10, 0.06]];
  for (const [rad, n, speed] of schools) {
    const a = randDir(); const u = anyTangent(a); const w = V().crossVectors(a, u);
    const start = rand(6.28);
    for (let i = 0; i < n; i++) {
      const obj = lib.prop_fish.clone(true); obj.scale.setScalar(rand(1.6, 2.6));
      scene.add(obj);
      fishes.push({ obj, a, u, w, rad: rad + rand(-0.6, 0.6), phase: start + i * 0.085 + rand(-0.02, 0.02), speed, bob: rand(6.28), side: rand(-1.6, 1.6) });
    }
  }
}
buildDecor();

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
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = ((_pv.x * 0.5 + 0.5) * innerWidth).toFixed(0) + 'px';
  el.style.top = ((-_pv.y * 0.5 + 0.5) * innerHeight).toFixed(0) + 'px';
  elPops.appendChild(el);
  setTimeout(() => el.remove(), 1000);
  while (elPops.children.length > 14) elPops.firstChild.remove();
}
let hintTimer = 0;
function hint(text, secs = 5) { if (G.attract) return; elHint.textContent = text; elHint.classList.add('on'); hintTimer = secs; }
const hud = { score: -1, best: -1, depth: -1, chain: -1, worth: -1, sleep: -1, dist: -1, waking: null };
function chainWorth() {
  let w = 0; const n = chain.length;
  for (let i = 0; i < n; i++) w += 10 * (i + 1) * (chain[n - 1 - i].gold ? 3 : 1);
  return Math.round(w * F.mult);
}
function updateHUD() {
  if (hud.score !== G.score) { hud.score = G.score; $('score').textContent = fever.scoreText(G.score); }
  if (hud.best !== G.best) { hud.best = G.best; $('best').textContent = 'BEST ' + G.best.toLocaleString(); }
  fever.hudUpdate();
  if (hud.chain !== chain.length) {
    hud.chain = chain.length; $('chain').firstChild.nodeValue = chain.length;
    $('compass').classList.toggle('hungry', chain.length > 0);
  }
  const w = chainWorth();
  if (hud.worth !== w) { hud.worth = w; $('worth').textContent = w ? 'the moon would pay +' + w.toLocaleString() : ''; }
  const s = Math.round(clamp(G.sleep, 0, 100));
  if (hud.sleep !== s) { hud.sleep = s; $('sleepFill').style.width = s + '%'; }
  const waking = G.sleep < 28 && G.mode === 'play';
  if (hud.waking !== waking) { hud.waking = waking; document.body.classList.toggle('waking', waking); }
  // moon compass
  tangentToward(player.p, moon.dir, _a); _b.crossVectors(player.h, player.p);
  const ang = Math.atan2(_a.dot(_b), _a.dot(player.h));
  $('needle').style.transform = `rotate(${(ang * 57.2958).toFixed(1)}deg)`;
  const dist = Math.round(arcDist(player.p, moon.dir));
  if (hud.dist !== dist) { hud.dist = dist; $('moonDist').textContent = dist <= FEED_R ? 'THE MOON IS HERE' : 'MOON · ' + dist + ' STEPS'; }
}
function addScore(n) {
  n = Math.round(n * F.mult); G.score += n;
  if (G.attract) return n;
  const el = $('score'); el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 120);
  return n;
}

const DEPTH_LINES = [
  '', '', 'THE CLOCKS HAVE LEGS NOW', 'THE FISH ARE TAKING NOTES', 'YOUR HANDS MISS YOU', 'THE MOON KNOWS YOUR NAME',
  'DO NOT COUNT THE FLAMINGOS', 'THE PIANO IS LISTENING', 'IT IS TUESDAY INSIDE THE MOON',
];
const DEEP_LINES = ['EVERY DOOR IS THE SAME DOOR', 'THE BATH IS NEARLY FULL', 'TEETH ARE JUST OUTSIDE BONES', 'DEEPER STILL', 'THE SKY BLINKED FIRST', 'NOBODY HERE IS ASLEEP BUT YOU', 'YOU HAVE ALWAYS HAD LEGS'];
const DIAGNOSES = [
  'Diagnosis: you were the tooth all along.', 'The moon will remember this.', 'Your alarm was a clock with legs. It always was.',
  'Go back to sleep. It is safer there.', 'The flamingos send their regards.', 'Somewhere, a piano closes its lid.',
  'The hands only wanted to wave.', 'You still owe the moon several teeth.',
];
function feedLine(n) {
  if (n >= 30) return 'THE MOON WEEPS WITH JOY';
  if (n >= 20) return 'OBSCENE DENTISTRY';
  if (n >= 13) return 'MAGNIFICENT';
  if (n >= 8) return 'THE MOON IS PLEASED';
  if (n >= 4) return 'DELICIOUS';
  return 'A SNACK';
}

// ============================================================
//  game flow
// ============================================================
function clearWorld() {
  while (pickups.length) removePickup(pickups.length - 1);
  while (chain.length) freeTooth(chain.pop().t);
  while (flying.length) freeTooth(flying.pop().t);
  for (const c of clocks) { scene.remove(c.holder); freeShadow(c.shadow); }
  clocks.length = 0;
  for (const h of hands) scene.remove(h.holder);
  hands.length = 0;
}
function resetWorld(attract) {
  clearWorld();
  G.attract = attract; G.debugBot = false;
  G.playTime = 0; G.score = 0; G.sleep = 100; G.depth = 1; G.fed = 0; G.longest = 0; G.snoozed = 0;
  G.combo = 0; G.comboTotal = 0; G.comboIdle = 0; G.shake = 0; G.hitstop = 0; G.hurt = 0; G.magnet = 0; G.pulse = 0;
  G.handTimer = 5; G.clockTimer = 3; G.stompChain = 0; G.hintStage = 0; G.botWant = 4 + ((Math.random() * 6) | 0);
  G.pal = 0; G.palT = 0; G.depthNext = 1; G.depthWait = 0;
  fever.reset(); player.size = 1; player.slosh.set(0, 0, 0); player.sloshV.set(0, 0, 0);
  if (!attract) {
    player.p.set(0, 1, 0).applyAxisAngle(V(1, 0, 0), rand(6.28)).normalize();
    anyTangent(player.p, player.h);
  }
  player.y = 0; player.vy = 0; player.inv = 0; player.squash = 0; player.speed = 12.5;
  // pre-lay a trail behind the player so new teeth have somewhere to queue
  trail.length = 0; trailAcc = 0;
  _a.copy(player.p); _b.copy(player.h).negate();
  for (let i = 0; i < 160; i++) { moveAlong(_a, _b, STEP); trail.push(_a.clone()); }
  // moon waits a little way ahead and to one side
  moon.dir.copy(player.p); _b.copy(player.h).applyAxisAngle(player.p, 0.45); moveAlong(moon.dir, _b, 36);
  moon.axis.crossVectors(moon.dir, _b).normalize(); moon.squash = 0; moon.feedTimer = 0;
  // a breadcrumb line of teeth straight ahead
  _a.copy(player.p); _b.copy(player.h); moveAlong(_a, _b, 6);
  for (let i = 0; i < 5; i++) { addPickup(_a); moveAlong(_a, _b, 2.7); }
  for (let i = 0; i < 4; i++) spawnArc();
  stuff.reset(attract); journal.reset(attract);
}
function startGame() {
  A.init();
  resetWorld(false);
  G.mode = 'play'; G.paused = false;
  document.body.classList.add('playing');
  $('title').classList.add('hidden'); $('over').classList.add('hidden');
  elAnn.innerHTML = ''; elPops.innerHTML = '';
  announce('FALL ASLEEP', 'YOU HAVE A TEMPERATURE');
  hint('gather the teeth', 6);
  fever.showArt('jar', 'YOU ARE', 'AN EYE IN A JAR');
  sfx('start');
}
function die() {
  if (G.attract) { resetWorld(true); return; }
  G.mode = 'dying'; G.dyingT = 0; G.sleep = 0;
  sfx('over'); fever.onDie();
  document.body.classList.remove('waking');
}
function showOver() {
  G.mode = 'over'; G.overT = 0;
  const isBest = G.score > G.best;
  if (isBest && !G.debugBot) { G.best = G.score; try { localStorage.setItem('molar_best', String(G.best)); } catch (e) { /* ignore */ } }
  $('finalScore').textContent = G.score.toLocaleString();
  $('newBest').classList.toggle('on', isBest && G.score > 0);
  const fs = fever.stats();
  $('stFed').textContent = G.fed; $('stChain').textContent = G.longest; $('stSnooze').textContent = G.snoozed; $('stDepth').textContent = G.depth;
  $('stTime').textContent = fs.clock; $('stFever').textContent = fs.peak.toFixed(1) + '°'; $('stSymptoms').textContent = fs.survived;
  $('diagnosis').textContent = Math.random() < 0.45 ? pick(DIAGNOSES) : fs.diagnosis;
  stuff.onOver(); journal.onOver();
  $('over').classList.remove('hidden');
  document.body.classList.remove('playing');
  elAnn.innerHTML = ''; elHint.classList.remove('on');
}
function setDepth(d) {
  G.depth = d; G.pal = (d - 1) % PALETTES.length; G.palT = 0;
  announce(DEPTH_LINES[d] || pick(DEEP_LINES), 'DEPTH ' + d);
  sfx('depth'); stuff.onDepth(d);
  if (d === 2) { hint('clocks eat your teeth — hop on them to hit snooze', 7); fever.showArt('clock', 'NEW', 'CLOCKS WITH LEGS'); }
}

// ---------- player actions ----------
function collect(i) {
  const k = pickups[i];
  freeShadow(k.shadow); pickups.splice(i, 1);
  if (chain.length >= MAX_CHAIN) { freeTooth(k.t); addScore(25); return; }
  chain.push({ t: k.t, dir: k.dir.clone(), gold: k.gold });
  k.t.holder.visible = true;
  if (chain.length > G.longest) G.longest = chain.length;
  _a.copy(k.dir).multiplyScalar(R + 1);
  burst(_a, k.gold ? 16 : 7, 5, k.gold ? C_GOLD : C_WHITE, 0.5, 0.5);
  sfx(k.gold ? 'gold' : 'collect', chain.length);
  if (k.gold) popup('GOLD ×3', _a, 'gold');
  if (G.hintStage === 0 && chain.length >= 3) { G.hintStage = 1; hint('now feed the moon ☾ — follow the needle', 8); }
}
function hit(kind, ent) {
  if (player.inv > 0 || G.mode !== 'play' || F.shield) return;
  G.sleep -= (kind === 'hand' ? 20 : 15) * F.fragile; fever.onHit();
  player.inv = 1.8; G.shake = 1; G.hurt = 1;
  sfx('hit');
  _a.copy(playerWorld).addScaledVector(player.p, 2.5);
  burst(_a, 24, 9, C_RED, 0.6, 0.7);
  if (kind === 'hand') { popup(pick(['GRABBED', 'RUDE', 'HANDSY']), _a, 'bad'); scatter(Math.ceil(chain.length / 2)); }
  else { popup('BRRRING', _a, 'bad'); sfx('ring', 2); killClock(ent, false); }
  if (G.sleep <= 0) die();
}

// everything the fever throws at you lands here
function hurt(amount, label, drop = 0.5) {
  if (player.inv > 0 || G.mode !== 'play' || F.shield) return false;
  G.sleep -= amount * F.fragile; player.inv = 1.8; G.shake = 1; G.hurt = 1; fever.onHit();
  sfx('hit');
  _a.copy(playerWorld).addScaledVector(player.p, 2.5);
  burst(_a, 24, 9, C_RED, 0.6, 0.7); popup(label, _a, 'bad');
  if (drop > 0) scatter(Math.ceil(chain.length * drop));
  if (G.sleep <= 0) die();
  return true;
}

// ---------- clocks ----------
function maxClocks() { return G.depth < 2 ? 0 : Math.min(7, 1 + Math.floor((G.depth - 1) / 1.5)); }
function spawnClock() {
  let dir;
  for (let i = 0; i < 20; i++) { dir = randDir(); if (arcDist(dir, player.p) > 26) break; }
  const holder = new THREE.Group(); const model = lib.clock.clone(true); model.scale.setScalar(1.7); holder.add(model);
  const c = {
    dir, hd: anyTangent(dir), holder, model, body: model.getObjectByName('clock_body'),
    legL: model.getObjectByName('clock_leg_L'), legR: model.getObjectByName('clock_leg_R'),
    state: 'drop', t: 0, phase: rand(6.28), ringT: rand(1, 2), shadow: getShadow(1.3),
  };
  model.position.y = 45; scene.add(holder); clocks.push(c);
}
function killClock(c, squashed) {
  const i = clocks.indexOf(c); if (i < 0) return;
  _a.copy(c.dir).multiplyScalar(R + 1.4);
  burst(_a, squashed ? 26 : 18, 10, C_GOLD, 0.55, 0.8, 18); burst(_a, 10, 6, C_WHITE, 0.4, 0.6);
  scene.remove(c.holder); freeShadow(c.shadow); clocks.splice(i, 1);
  G.clockTimer = Math.max(G.clockTimer, 2.5);
}
function updateClocks(dt) {
  if (clocks.length < maxClocks()) { G.clockTimer -= dt; if (G.clockTimer <= 0) { spawnClock(); G.clockTimer = Math.max(2, 7 - G.depth * 0.5); } }
  for (let ci = clocks.length - 1; ci >= 0; ci--) {
    const c = clocks[ci]; c.t += dt;
    const dP = arcDist(c.dir, player.p);
    if (c.state === 'drop') {
      const k = clamp(c.t / 0.9, 0, 1); c.model.position.y = 45 * (1 - k * k);
      if (k >= 1) { c.state = 'walk'; c.t = 0; c.model.position.y = 0; _a.copy(c.dir).multiplyScalar(R + 0.3); burst(_a, 12, 6, C_WHITE, 0.5, 0.5); if (dP < 30) sfx('land'); }
    } else if (c.state === 'walk') {
      const target = chain.length ? chain[chain.length - 1].dir : player.p;
      tangentToward(c.dir, target, _a);
      c.hd.lerp(_a, damp(3.2, dt)); c.hd.addScaledVector(c.dir, -c.hd.dot(c.dir)).normalize();
      moveAlong(c.dir, c.hd, player.speed * 0.66 * dt);
      c.phase += dt * 13;
      c.legL.rotation.x = Math.sin(c.phase) * 0.8; c.legR.rotation.x = -Math.sin(c.phase) * 0.8;
      c.model.rotation.z = Math.sin(c.phase) * 0.13; c.model.position.y = Math.abs(Math.sin(c.phase)) * 0.12;
      c.ringT -= dt;
      if (c.ringT <= 0 && dP < 16) { c.ringT = rand(1.2, 2.2); sfx('ring', clamp(1.3 - dP / 16, 0.2, 1)); c.shake = 0.3; }
      // nibble the tail
      for (let i = chain.length - 1; i >= 0; i--) {
        if (arcDist(c.dir, chain[i].dir) < 1.4) {
          const t = chain[i]; chain.splice(i, 1);
          _a.copy(t.dir).multiplyScalar(R + 1); burst(_a, 10, 6, C_WHITE, 0.45, 0.5); popup('−1', _a, 'bad');
          freeTooth(t.t); sfx('crunch'); c.state = 'chew'; c.t = 0; break;
        }
      }
      // the player
      if (G.mode === 'play' || G.attract) {
        if (dP < 2.1 && player.vy < -1 && player.y > 0.45 && player.y < 3.6) {
          c.state = 'squash'; c.t = 0; player.vy = 13.5; G.stompChain++; G.stompTimer = 2.5; G.snoozed++;
          const val = addScore(50 * G.stompChain); G.sleep = Math.min(100, G.sleep + 6); G.hitstop = 0.07; G.shake = 0.5;
          _a.copy(c.dir).multiplyScalar(R + 2.6); popup((G.stompChain > 1 ? 'SNOOZE ×' + G.stompChain : 'SNOOZED') + ' +' + val, _a, 'teal');
          sfx('stomp', G.stompChain);
        } else if (dP < 1.5 && player.y < 1.9 && player.inv <= 0) {
          if (G.attract) killClock(c, false); else hit('clock', c);
          continue;
        }
      }
    } else if (c.state === 'chew') {
      c.shake = 0.3; c.model.rotation.z = Math.sin(c.t * 60) * 0.12;
      if (c.t > 0.55) { c.state = 'walk'; c.t = 0; }
    } else if (c.state === 'squash') {
      const k = clamp(c.t / 0.09, 0, 1);
      c.model.scale.set(1.7 * (1 + 0.6 * k), 1.7 * (1 - 0.88 * k), 1.7 * (1 + 0.6 * k));
      if (c.t > 0.4) { killClock(c, true); continue; }
    }
    if (c.shake > 0) { c.shake -= dt; c.body.position.x = Math.sin(G.time * 90) * 0.03; } else c.body.position.x = 0;
    place(c.holder, c.dir, 0); orient(c.holder, c.dir, c.hd);
    putShadow(c.shadow, c.dir, clamp(1 - c.model.position.y / 30, 0.1, 1));
  }
}

// ---------- hands ----------
function spawnHand() {
  const dir = player.p.clone(); const hd = player.h.clone().applyAxisAngle(player.p, rand(-0.75, 0.75));
  moveAlong(dir, hd, rand(13, 27));
  if (arcDist(dir, moon.dir) < FEED_R + 3) return;
  for (const h of hands) if (arcDist(h.dir, dir) < 4.5) return;
  for (const d of doors) if (arcDist(d.dir, dir) < 4) return;
  fever.showArt('hand', 'NEW', 'YOUR OWN HANDS');
  const holder = new THREE.Group(); const model = lib.hand.clone(true); model.scale.setScalar(2.3); model.position.y = -5.7; holder.add(model);
  const hole = new THREE.Mesh(flatCircle, holeMat); hole.position.y = 0.1; hole.scale.setScalar(0.01); holder.add(hole);
  hole.add(new THREE.Mesh(holeRingGeo, holeRingMat));
  place(holder, dir, 0); orient(holder, dir, tangentToward(dir, player.p, _a));
  scene.add(holder);
  hands.push({ dir, holder, model, hole, state: 'warn', t: 0, upTime: rand(2.4, 4.4) });
  sfx('handWarn', clamp(1.4 - arcDist(dir, player.p) / 30, 0.3, 1));
}
function updateHands(dt) {
  G.handTimer -= dt;
  if (G.handTimer <= 0) {
    G.handTimer = Math.max(1.3, 6.2 - G.depth * 0.55) * rand(0.7, 1.3);
    if (hands.length < 2 + G.depth) spawnHand();
  }
  for (let i = hands.length - 1; i >= 0; i--) {
    const h = hands[i]; h.t += dt;
    const dP = arcDist(h.dir, player.p);
    if (h.state === 'warn') {
      const k = clamp(h.t / 1.1, 0, 1); h.hole.scale.setScalar(1.75 * easeOut(k) * (1 + 0.06 * Math.sin(h.t * 40)));
      if (k >= 1) { h.state = 'rise'; h.t = 0; sfx('handRise', clamp(1.4 - dP / 28, 0.2, 1)); _a.copy(h.dir).multiplyScalar(R + 0.5); burst(_a, 14, 8, C_PINK, 0.5, 0.5); }
    } else if (h.state === 'rise') {
      const k = clamp(h.t / 0.26, 0, 1); h.model.position.y = lerp(-5.7, 0, easeOutBack(k));
      if (k >= 1) { h.state = 'up'; h.t = 0; }
    } else if (h.state === 'up') {
      h.model.rotation.z = Math.sin(h.t * 5.5) * 0.2; h.model.rotation.x = Math.sin(h.t * 3.1) * 0.1;
      orient(h.holder, h.dir, tangentToward(h.dir, player.p, _a));
      if (h.t > h.upTime) { h.state = 'sink'; h.t = 0; }
    } else {
      const k = clamp(h.t / 0.5, 0, 1); h.model.position.y = lerp(0, -5.7, k * k); h.hole.scale.setScalar(1.75 * (1 - k * 0.99));
      if (k >= 1) { scene.remove(h.holder); hands.splice(i, 1); continue; }
    }
    if ((h.state === 'up' || (h.state === 'rise' && h.t > 0.1)) && dP < 1.55) hit('hand', h);
  }
}

// ---------- doors ----------
function updateDoors(dt) {
  for (const d of doors) {
    if (d.state === 'idle') {
      if ((G.mode === 'play' || G.attract) && arcDist(d.dir, player.p) < 1.9 && player.y < 2.5) {
        d.state = 'used'; d.t = 0; G.magnet = 8; G.pulse = 0.7;
        announce('A DOOR', 'YOU ARE NOW MAGNETIC'); sfx('door'); fever.showArt('door', 'A DOOR', 'YOU ARE NOW MAGNETIC');
        _a.copy(d.dir).multiplyScalar(R + 2); burst(_a, 30, 10, C_TEAL, 0.6, 0.8);
      }
    } else if (d.state === 'used') {
      d.t += dt; d.model.rotation.y += dt * 22; d.model.position.y = -d.t * d.t * 14;
      if (d.t > 0.8) {
        d.state = 'gone'; d.t = 0; d.model.rotation.y = 0;
        for (let i = 0; i < 20; i++) { d.dir.copy(randDir()); if (arcDist(d.dir, player.p) > 30) break; }
        place(d.holder, d.dir, 0); orient(d.holder, d.dir, anyTangent(d.dir).applyAxisAngle(d.dir, rand(6.28)));
      }
    } else {
      d.t += dt; d.model.position.y = Math.min(0, -9 + d.t * 3);
      if (d.t > 3) { d.state = 'idle'; d.model.position.y = 0; }
    }
  }
}

// ---------- the moon ----------
const _mq = new THREE.Quaternion();
function updateMoon(dt) {
  moon.dir.applyAxisAngle(moon.axis, 0.062 * dt).normalize();
  moon.axis.applyAxisAngle(moon.dir, 0.05 * dt * Math.sin(G.time * 0.13)).normalize();
  const pos = moon.root.position.copy(moon.dir).multiplyScalar(MOON_ALT + Math.sin(G.time * 0.8) * 0.5);
  _a.copy(playerWorld).sub(pos).normalize();                 // forward: stare at the player
  _b.copy(moon.dir).addScaledVector(_a, -moon.dir.dot(_a));   // up
  if (_b.lengthSq() < 0.03) { _b.copy(moon.up).addScaledVector(_a, -moon.up.dot(_a)); if (_b.lengthSq() < 1e-4) anyTangent(_a, _b); }
  _b.normalize(); moon.up.copy(_b);
  _c.crossVectors(_b, _a);
  _m.makeBasis(_c, _b, _a); _mq.setFromRotationMatrix(_m);
  moon.root.quaternion.slerp(_mq, damp(3.5, dt));
  moon.squash = Math.max(0, moon.squash - dt * 6);
  const sq = moon.squash * moon.squash;
  moon.root.scale.set(MOON_SCALE * (1 + 0.1 * sq), MOON_SCALE * (1 - 0.2 * sq), MOON_SCALE * (1 + 0.1 * sq));
  moon.root.updateMatrixWorld(true);
  moon.mouthW.copy(moon.mouthLocal); moon.root.localToWorld(moon.mouthW);
  for (const e of moon.eyes) e.lookAt(playerWorld);

  beam.position.copy(moon.dir).multiplyScalar(R + beamLen / 2);
  beam.quaternion.setFromUnitVectors(Y_AXIS, moon.dir);

  // dinner
  const d = arcDist(player.p, moon.dir);
  const inZone = d < FEED_R && (G.mode === 'play' || G.attract);
  const wantGlow = inZone && chain.length ? 1 : chain.length ? 0.35 : 0;
  moon.glow = lerp(moon.glow, wantGlow, damp(5, dt));
  if (inZone && chain.length) {
    moon.feedTimer -= dt;
    if (moon.feedTimer <= 0) {
      moon.feedTimer = Math.max(0.045, 0.1 - chain.length * 0.0015);
      const c = chain.pop(); G.combo++; G.comboIdle = 0;
      flying.push({ t: c.t, gold: c.gold, from: c.t.holder.position.clone(), u: 0, dur: 0.5, k: G.combo, spin: rand(-9, 9) });
    }
  }
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.u += dt / f.dur;
    const u = Math.min(1, f.u);
    _a.copy(f.from).lerp(moon.mouthW, 0.5).addScaledVector(_b.copy(f.from).normalize(), 7);
    const o = 1 - u;
    f.t.holder.position.set(
      o * o * f.from.x + 2 * o * u * _a.x + u * u * moon.mouthW.x,
      o * o * f.from.y + 2 * o * u * _a.y + u * u * moon.mouthW.y,
      o * o * f.from.z + 2 * o * u * _a.z + u * u * moon.mouthW.z);
    f.t.holder.rotateX(f.spin * dt); f.t.holder.rotateZ(f.spin * 0.7 * dt);
    f.t.model.scale.setScalar(1.25 * (1 - 0.5 * u * u));
    if (Math.random() < 0.5) emit(f.t.holder.position, rand(-1, 1), rand(-1, 1), rand(-1, 1), f.gold ? C_GOLD : C_CREAM, 0.35, 0.4);
    if (f.u >= 1) {
      const val = addScore(10 * f.k * (f.gold ? 3 : 1));
      G.comboTotal += val; G.fed++;
      G.sleep = Math.min(100, G.sleep + (f.gold ? 8 : 4.6));
      moon.squash = 1; G.pulse = Math.min(1, G.pulse + 0.25); G.shake = Math.max(G.shake, 0.18);
      burst(moon.mouthW, 9, 7, C_CREAM, 0.6, 0.5, 20);
      popup('+' + val, moon.mouthW, f.gold ? 'gold' : '');
      sfx('chomp', f.k);
      freeTooth(f.t); flying.splice(i, 1);
    }
  }
  if (G.combo > 0 && flying.length === 0 && (chain.length === 0 || !inZone)) {
    G.comboIdle += dt;
    if (chain.length === 0 || G.comboIdle > 0.7) finishFeed();
  }
}
// teeth the moon must have eaten before the dream sinks to depth d
const depthNeed = (d) => 12 * (d - 1) + 3 * (d - 1) * (d - 1);
function depthFor(fed) { let d = 1; while (depthNeed(d + 1) <= fed) d++; return d; }
function finishFeed() {
  announce(feedLine(G.combo), G.combo + ' TEETH · +' + G.comboTotal.toLocaleString());
  sfx('feedDone', G.combo); journal.onFeed(G.combo); fever.showArt('moon', 'FED', 'THE MOON IS PLEASED');
  if (G.hintStage < 2) { G.hintStage = 2; hint('longer chains pay far more. be greedy.', 7); }
  G.combo = 0; G.comboTotal = 0; G.comboIdle = 0;
  const d = depthFor(G.fed);
  if (d > G.depth) { G.depthNext = d; G.depthWait = 1.5; }
}

// ---------- attract-mode / test bot ----------
function botControl() {
  let target = null, best = 1e9;
  if (chain.length >= G.botWant || (chain.length > 0 && G.sleep < 45)) target = moon.dir;
  else {
    for (const k of pickups) {
      const d = arcDist(k.dir, player.p); tangentToward(player.p, k.dir, _c); const cos = _c.dot(player.h);
      if (d < 7 && cos < 0.55) continue;                      // inside the turning circle; come back for it
      const cost = d * (1.6 - 0.6 * cos);
      if (cost < best) { best = cost; target = k.dir; }
    }
    if (!target) target = moon.dir;
  }
  tangentToward(player.p, target, _a); _b.crossVectors(player.h, player.p);
  let s = clamp(_a.dot(_b) * 3, -1, 1);
  if (_a.dot(player.h) < -0.2) s = s >= 0 ? 1 : -1;
  for (const h of hands) {
    if (h.state === 'sink') continue;
    const d = arcDist(h.dir, player.p);
    if (d < 8) { tangentToward(player.p, h.dir, _c); if (_c.dot(player.h) > 0.8) s = _c.dot(_b) > 0 ? -1 : 1; }
  }
  for (const c of clocks) {
    if (c.state !== 'walk') continue;
    const d = arcDist(c.dir, player.p);
    if (d < 4.6 && d > 2 && player.y === 0) { tangentToward(player.p, c.dir, _c); if (_c.dot(player.h) > 0.75) input.jumpBuf = 0.1; }
  }
  return s;
}

// ============================================================
//  per-frame simulation
// ============================================================
const camPos = camera.position.clone(), camH = V(0, 0, 1), camLook = V();
let camRoll = 0;

function trailPos(D, out) {
  if (!trail.length) return out.copy(player.p);
  const f = (D - trailAcc) / STEP;
  if (f <= 0) return out.copy(player.p).lerp(trail[0], clamp(D / Math.max(trailAcc, 1e-4), 0, 1)).normalize();
  const j = Math.floor(f);
  if (j >= trail.length - 1) return out.copy(trail[trail.length - 1]);
  return out.copy(trail[j]).lerp(trail[j + 1], f - j).normalize();
}

function simulate(dt) {
  const active = G.mode === 'play' || G.attract;
  const rawDt = dt; dt *= F.time;
  G.playTime += dt;

  // ---- steering
  let target = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.touchSteer;
  if (G.attract || G.debugBot) target = botControl();
  if (G.mode === 'dying') target = 0;
  input.steer = lerp(input.steer, clamp(target, -1, 1) * F.steer, damp(F.slide ? 1.7 : 14, dt));
  player.speed = (12.5 + Math.min(G.depth - 1, 12) * 0.55) * F.speed;
  const spd = G.mode === 'dying' ? player.speed * Math.max(0, 1 - G.dyingT) : player.speed;
  player.h.applyAxisAngle(player.p, -input.steer * (F.slide ? 4.1 : 3.3) * dt);
  moveAlong(player.p, player.h, spd * dt);

  // ---- hop
  input.jumpBuf -= dt;
  if (F.autoJump && player.y === 0) input.jumpBuf = 0.1;
  if (input.jumpBuf > 0 && player.y === 0 && active && !F.noJump) { player.vy = 15.5 * F.jump; input.jumpBuf = 0; sfx('jump'); }
  if (player.y > 0 || player.vy > 0) {
    player.vy -= 46 * F.grav * dt; player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; player.squash = 1; sfx('land'); _a.copy(player.p).multiplyScalar(R + 0.2); burst(_a, 6, 4, C_WHITE, 0.35, 0.35); }
  }
  player.squash = Math.max(0, player.squash - dt * 5);
  player.inv = Math.max(0, player.inv - dt);
  if (G.stompTimer > 0) { G.stompTimer -= dt; if (G.stompTimer <= 0) G.stompChain = 0; }
  G.magnet = Math.max(0, G.magnet - dt);

  // ---- trail
  trailAcc += spd * dt;
  while (trailAcc >= STEP) { trail.unshift(player.p.clone()); trailAcc -= STEP; }
  if (trail.length > TRAIL_MAX) trail.length = TRAIL_MAX;

  // ---- the jar: the glass rolls, the liquid lags, the eye stays more or less level
  const sz = (player.size = lerp(player.size, F.size, damp(5, dt)));
  const rad = BALL_R * sz * (F.naked ? 0.62 : 1);
  place(player.holder, player.p, player.y + rad); orient(player.holder, player.p, player.h);
  playerWorld.copy(player.p).multiplyScalar(R + player.y + rad);
  _a.crossVectors(player.p, player.h).normalize();
  _q.setFromAxisAngle(_a, (spd * dt) / rad); player.rollQ.premultiply(_q).normalize();
  player.glass.quaternion.copy(player.holder.quaternion).invert().multiply(player.rollQ);
  player.glass.visible = player.liquid.visible = player.bubbles.visible = !F.naked;
  const sq = player.squash;
  player.inner.scale.set(sz * (1 + sq * 0.2), sz * (1 - sq * 0.24), sz * (1 + sq * 0.2));
  player.inner.position.y = -sq * 0.24 * BALL_R * sz;
  _b.set(-input.steer * 0.2, clamp(-player.vy * 0.012, -0.2, 0.2), 0);
  player.sloshV.addScaledVector(_c.copy(_b).sub(player.slosh), 60 * dt).multiplyScalar(Math.exp(-5 * dt));
  player.slosh.addScaledVector(player.sloshV, dt);
  if (player.slosh.lengthSq() > 0.09) player.slosh.setLength(0.3);
  player.eye.position.copy(player.slosh).multiplyScalar(BALL_R); player.eye.position.y += Math.sin(G.time * 2.3) * 0.05;
  for (const b of player.bubbles.children) {
    const u = b.userData, a = u.a + G.time * u.s;
    b.position.set(Math.cos(a) * u.r, u.h + Math.sin(G.time * 2 + u.a) * 0.08, Math.sin(a) * u.r).multiplyScalar(BALL_R * 0.8).addScaledVector(player.slosh, -BALL_R * 1.5);
  }
  player.holder.visible = player.inv <= 0 || Math.sin(G.time * 45) > -0.2;
  putShadow(player.shadow, player.p, clamp(1 - player.y * 0.18, 0.4, 1) * sz);
  if (player.y === 0 && spd > 1 && Math.random() < 0.3) { _a.copy(player.p).multiplyScalar(R + 0.15); emit(_a, rand(-1, 1), rand(-1, 1), rand(-1, 1), C_TEAL, 0.22, 0.35); }
  if (G.magnet > 0 && Math.random() < 0.6) {
    const d = randDir(); _a.copy(playerWorld).addScaledVector(d, 2.2);
    emit(_a, -d.x * 3, -d.y * 3, -d.z * 3, C_TEAL, 0.4, 0.5);
  }

  // ---- pickups
  let nearest = null, nd = 1e9, plain = 0;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i];
    if (k.loose) {
      k.life -= dt; k.grace -= dt;
      if (k.vel > 0) { moveAlong(k.dir, k.vdir, k.vel * dt); k.vel = Math.max(0, k.vel - 16 * dt); }
      if (k.life <= 0) { removePickup(i); continue; }
      k.t.holder.visible = k.life > 2.2 || Math.sin(G.time * 32) > 0;
    } else plain++;
    let d = arcDist(k.dir, player.p);
    const alt = k.alt || 0; if (alt > 0 && !F.floatTeeth) k.alt = Math.max(0, alt - 7 * dt);
    const pull = alt > 0.5 ? 0 : G.magnet > 0 && d < 12 ? 26 : d < 3.8 && k.grace <= 0 ? 10 : 0;   // teeth lean toward you; doors make it absurd
    if (pull && active && d > 0.2) { tangentToward(k.dir, player.p, _a); moveAlong(k.dir, _a, Math.min(d, pull * dt)); d = arcDist(k.dir, player.p); }
    if (active && d < COLLECT_R * Math.max(1, player.size) && Math.abs(player.y - alt) < 2.4 && k.grace <= 0) { collect(i); continue; }
    if (d < nd) { nd = d; nearest = k; }
    const bob = Math.sin(G.time * 3 + k.phase);
    place(k.t.holder, k.dir, 0.35 + alt + bob * 0.18);
    orient(k.t.holder, k.dir, tangentToward(k.dir, _e.copy(camera.position).normalize(), _a));
    k.t.model.rotation.z = Math.sin(G.time * 2.2 + k.phase) * 0.18;
    const near = clamp(1.35 - d / 9, 0, 0.35);
    k.t.model.scale.setScalar(1.25 + near * (0.6 + 0.4 * Math.sin(G.time * 14)));
    putShadow(k.shadow, k.dir, 0.9 - bob * 0.1);
  }
  if (plain < 15) spawnArc();

  // ---- towed chain
  _e.copy(camera.position).normalize();
  for (let i = 0; i < chain.length; i++) {
    const c = chain[i];
    trailPos((i + 1) * GAP + 0.5, _a);
    c.dir.lerp(_a, damp(16, dt)).normalize();
    const hop = Math.abs(Math.sin(G.time * 10 - i * 0.75));
    place(c.t.holder, c.dir, 0.05 + hop * 0.55);
    orient(c.t.holder, c.dir, tangentToward(c.dir, _e, _b));
    c.t.model.rotation.z = Math.sin(G.time * 10 - i * 0.75) * 0.12;
    const s = 1.05; c.t.model.scale.set(s * (1.1 - hop * 0.1), s * (0.9 + hop * 0.14), s * (1.1 - hop * 0.1));
  }

  // ---- where the eye looks
  player.glance -= dt;
  if (player.glance < -1.1) player.glance = rand(5, 10);
  let threat = null;
  for (const c of clocks) if (arcDist(c.dir, player.p) < 9) threat = c.holder.position;
  for (const h of hands) if (h.state !== 'warn' && arcDist(h.dir, player.p) < 10) threat = _d.copy(h.dir).multiplyScalar(R + 4);
  if (threat) _a.copy(threat);
  else if (player.glance < 0 || G.attract) _a.copy(camera.position);
  else if (chain.length && arcDist(player.p, moon.dir) < 30) _a.copy(moon.root.position);
  else if (nearest) _a.copy(nearest.dir).multiplyScalar(R + 0.8);
  else _a.copy(player.p).multiplyScalar(R + 1.5).addScaledVector(player.h, 8);
  player.look.lerp(_a, damp(7, dt));
  if (F.frozen || F.naked) player.eye.quaternion.copy(player.glass.quaternion);
  else {
    player.eye.lookAt(player.look);
    player.eye.rotateZ(Math.sin(G.time * 1.9) * 0.07 - input.steer * 0.22 + player.sloshV.x * 0.5);
    player.eye.rotateX(Math.sin(G.time * 1.3) * 0.05 + player.sloshV.y * 0.4);
  }

  updateMoon(dt);
  if (active) { updateClocks(dt); updateHands(dt); }
  updateDoors(dt);

  if (G.depthWait > 0) { G.depthWait -= dt; if (G.depthWait <= 0 && G.mode === 'play' && G.depthNext > G.depth) setDepth(G.depthNext); }

  if (G.mode === 'play') fever.update(rawDt);

  // ---- sleep drains; the moon is the only thing keeping you under
  if (G.mode === 'play' && G.playTime > 5) {
    G.sleep -= dt * Math.min(5.2, 1.45 + 0.3 * (G.depth - 1)) * F.drain;
    if (G.sleep <= 0) die();
  } else if (G.attract && G.playTime > 70) { resetWorld(true); }
  if (G.mode === 'dying') { G.dyingT += dt; if (G.dyingT > 1.25) showOver(); }
}

function updateAmbient(dt, rdt) {
  scenery.update(dt, rdt); stuff.update(dt, rdt); journal.update(dt, rdt);
  // flamingos
  for (const f of flamingos) {
    f.cd -= dt;
    if (f.y === 0 && f.cd <= 0 && arcDist(f.dir, player.p) < 3.4) { f.vy = rand(14, 19); f.cd = 2; sfx('honk'); _a.copy(f.dir).multiplyScalar(R + 1); burst(_a, 8, 5, C_PINK, 0.4, 0.5); }
    if (f.y > 0 || f.vy > 0) {
      f.vy -= 30 * dt; f.y += f.vy * dt; f.model.rotation.y += dt * 14;
      if (f.y <= 0) { f.y = 0; f.vy = 0; f.model.rotation.y = 0; }
      place(f.holder, f.dir, f.y);
    }
  }
  for (const fl of flowers) {
    if (fl.holder.position.distanceToSquared(camera.position) < 3600) fl.eye.lookAt(playerWorld);
  }
  for (const s of skyThings) {
    s.obj.position.copy(s.base).applyAxisAngle(s.axis, G.time * s.speed);
    if (s.pointIn) { s.obj.quaternion.setFromUnitVectors(Y_AXIS, _a.copy(s.obj.position).normalize().negate()); s.obj.rotateY(G.time * 0.2); }
    else { s.obj.rotation.x += s.spin.x * rdt; s.obj.rotation.y += s.spin.y * rdt; s.obj.rotation.z += s.spin.z * rdt; }
  }
  for (const e of skyEyes) e.lookAt(playerWorld);
  for (const f of fishes) {
    const ph = f.phase + G.time * f.speed; const cs = Math.cos(ph), sn = Math.sin(ph);
    _a.copy(f.u).multiplyScalar(cs).addScaledVector(f.w, sn);
    _b.copy(f.u).multiplyScalar(-sn).addScaledVector(f.w, cs); if (f.speed < 0) _b.negate();
    f.obj.position.copy(_a).multiplyScalar(f.rad + Math.sin(G.time * 0.9 + f.bob) * 0.5).addScaledVector(f.a, f.side + Math.sin(G.time * 0.6 + f.bob) * 0.6);
    _c.copy(f.obj.position).normalize();
    orient(f.obj, _c, _b);
    f.obj.rotateY(Math.sin(G.time * 7 + f.bob) * 0.28);
  }
  // palette drift between depths
  if (G.palT < 1) {
    G.palT = Math.min(1, G.palT + rdt / 2.5);
    const p = PALETTES[G.pal];
    planetU.c0.value.lerp(p[0], 0.05); planetU.c1.value.lerp(p[1], 0.05); planetU.c2.value.lerp(p[2], 0.05); planetU.c3.value.lerp(p[3], 0.05);
    if (G.palT >= 1) { planetU.c0.value.copy(p[0]); planetU.c1.value.copy(p[1]); planetU.c2.value.copy(p[2]); planetU.c3.value.copy(p[3]); }
  }
  G.hue = lerp(G.hue, (G.depth - 1) * 0.5, damp(0.8, rdt));
}

function updateCamera(dt) {
  const title = G.attract;
  const cm = title ? null : F.cam;
  const H = title ? 17 : (cm ? cm.H : 10.6) + player.y * (cm && cm.yk !== undefined ? cm.yk : 0.3), B = title ? 25 : cm ? cm.B : 12.2, ahead = title ? 1 : cm ? cm.ahead : 6.2;
  if (title) { _a.copy(player.h).applyAxisAngle(player.p, G.time * 0.13); camH.lerp(_a, damp(3, dt)); }
  else camH.lerp(player.h, damp(5.5, dt));
  camH.addScaledVector(player.p, -camH.dot(player.p)).normalize();
  _a.copy(player.p).multiplyScalar(R + H).addScaledVector(camH, -B);
  camPos.lerp(_a, damp(title ? 2.2 : 10, dt));
  camera.position.copy(camPos);
  if (G.shake > 0) {
    const s = G.shake * G.shake * 0.9;
    camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s);
    G.shake = Math.max(0, G.shake - dt * 2.6);
  }
  _b.copy(player.p).multiplyScalar(R + (cm && cm.lookH !== undefined ? cm.lookH : 1.9) + player.y * 0.45).addScaledVector(camH, ahead);
  camLook.lerp(_b, damp(title ? 3 : 14, dt));
  camera.up.copy(player.p);
  camera.lookAt(camLook);
  camRoll = lerp(camRoll, input.steer * 0.07 + Math.sin(G.time * 0.4) * 0.012 * G.depth + (title ? 0 : F.roll), damp(4, dt));
  camera.rotateZ(camRoll);
  const fov = (title ? 55 : 62) + Math.min(10, (G.depth - 1) * 1.1) + G.pulse * 5 + (title ? 0 : F.fov);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, damp(4, dt)); camera.updateProjectionMatrix(); }
  // light rides with the camera so the dream is always lit
  _c.copy(camera.position).normalize();
  sun.position.copy(camera.position).addScaledVector(player.p, 30).addScaledVector(_d.crossVectors(camH, player.p), 22);
  sun.target.position.copy(playerWorld);
  planetU.lightDir.value.copy(sun.position).sub(playerWorld).normalize();
  hemi.position.copy(player.p);
  sky.position.copy(camera.position);
}

// ============================================================
//  input
// ============================================================
function pressAction() {
  if (journal.isOpen()) return;
  A.init();
  if (G.mode === 'title') startGame();
  else if (G.mode === 'over') { if (G.overT > 0.7) startGame(); }
  else if (G.mode === 'play') { if (G.paused) togglePause(); else input.jumpBuf = 0.16; }
}
function togglePause() {
  if (G.mode !== 'play') return;
  G.paused = !G.paused;
  if (G.paused) { elHint.textContent = 'paused — press P to keep dreaming'; elHint.classList.add('on'); hintTimer = 1e9; if (A.ctx) A.ctx.suspend(); }
  else { hintTimer = 0; elHint.classList.remove('on'); if (A.ctx) A.ctx.resume(); }
}
function showMute() { $('muteBtn').textContent = A.muted ? 'MUTED · M' : ''; }
addEventListener('keydown', (e) => {
  if (e.repeat || journal.isOpen()) return;
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': input.left = true; e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': input.right = true; e.preventDefault(); break;
    case 'Space': case 'ArrowUp': case 'KeyW': case 'Enter': e.preventDefault(); pressAction(); break;
    case 'KeyM': A.setMuted(!A.muted); showMute(); break;
    case 'KeyP': case 'Escape': togglePause(); break;
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
});
addEventListener('blur', () => { input.left = input.right = false; input.touchSteer = 0; });
const touches = new Map();
function recomputeTouch() {
  let s = 0;
  for (const t of touches.values()) { if (t.x < innerWidth * 0.4) s -= 1; else if (t.x > innerWidth * 0.6) s += 1; }
  input.touchSteer = clamp(s, -1, 1);
}
addEventListener('pointerdown', (e) => {
  if (journal.isOpen()) return;
  if (G.mode !== 'play') { pressAction(); return; }
  A.init();
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, y0: e.clientY, t0: performance.now(), jumped: false });
  if (e.clientX >= innerWidth * 0.4 && e.clientX <= innerWidth * 0.6) input.jumpBuf = 0.16;
  if (touches.size >= 2) input.jumpBuf = 0.16;
  recomputeTouch();
});
addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId); if (!t) return;
  t.x = e.clientX; t.y = e.clientY;
  if (!t.jumped && t.y0 - t.y > 45) { t.jumped = true; input.jumpBuf = 0.16; }
  recomputeTouch();
});
const endTouch = (e) => { touches.delete(e.pointerId); recomputeTouch(); };
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
addEventListener('contextmenu', (e) => e.preventDefault());

// ============================================================
//  main loop
// ============================================================
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; const rdt = Math.min(0.05, raw); last = now;
  if (raw > 0.024 && raw < 0.2) { slowT += raw; if (slowT > 2.5 && prCap > 1) { prCap = Math.max(1, prCap - 0.25); slowT = 0; resize(); } } else slowT = Math.max(0, slowT - raw * 2);
  if (G.paused) { composer.render(); return; }
  G.time += rdt;
  let dt = rdt;
  if (G.hitstop > 0) { G.hitstop -= rdt; dt = 0; }
  if (G.mode === 'dying') dt *= 0.45;
  if (G.mode === 'over') { G.overT += rdt; dt *= 0.25; }

  if (G.mode === 'play' || G.mode === 'dying' || G.attract) simulate(dt);
  else if (G.mode === 'over') { updateMoon(dt); }
  updateAmbient(dt, rdt);
  updateParticles(dt || rdt * 0.2);
  updateCamera(rdt);
  if (G.mode === 'play') updateHUD();
  if (hintTimer > 0) { hintTimer -= rdt; if (hintTimer <= 0) elHint.classList.remove('on'); }
  A.tick();
  draw(rdt);
}

let flowAcc = 0;
function draw(rdt) {
  // shader weather
  G.pulse = Math.max(0, G.pulse - rdt * 1.6); G.hurt = Math.max(0, G.hurt - rdt * 2.2);
  const wake = G.mode === 'dying' ? clamp(0.5 + G.dyingT, 0, 1.2) : G.mode === 'over' ? 0.55 : G.mode === 'play' ? clamp((28 - G.sleep) / 28, 0, 1) * 0.75 : 0;
  const du = dream.uniforms;
  du.time.value = G.time; du.wake.value = wake; du.pulse.value = G.pulse * 0.6; du.hurt.value = G.hurt;
  du.aberr.value = 0.7 + Math.min(1.6, (G.depth - 1) * 0.16) + G.hurt * 2 + (G.magnet > 0 ? 0.8 : 0);
  du.warp.value = 0.6 + Math.min(2.2, (G.depth - 1) * 0.2) + wake * 1.5;
  flowAcc += rdt * (0.013 + F.flow);
  planetU.time.value = G.time; planetU.flow.value = flowAcc + G.depth * 0.21;
  planetU.moonDir.value.copy(moon.dir); planetU.feedGlow.value = moon.glow + G.pulse * 0.5;
  beamMat.uniforms.time.value = G.time; beamMat.uniforms.glow.value = moon.glow;
  skyMat.uniforms.time.value = G.time; skyMat.uniforms.hue.value = G.hue; skyMat.uniforms.warp.value = 1 + Math.min(3, (G.depth - 1) * 0.25) + F.skyWarp;
  glassU.time.value = liquidU.time.value = G.time; glassU.lightDir.value.copy(planetU.lightDir.value);
  du.aspect.value = camera.aspect;
  fever.draw(rdt);
  bloom.strength = 0.42 + G.pulse * 0.35 + wake * 0.4;

  composer.render();
}

// ---------- the fever, and the scenery it happens in ----------
const helpers = { rand, pick, clamp, lerp, damp, V, randDir, anyTangent, arcDist, tangentToward, moveAlong, orient, place, easeOut, easeOutBack };
const scenery = buildScenery({ THREE, R, scene, G, player, playerWorld, h: helpers });
const fever = createFever({
  THREE, R, BALL_R, scene, camera, G, F, player, playerWorld, input, lib, chain, pickups, clocks, hands, moon, hud, A,
  dream, planetU, skyMat, liquidU, glassMat, jarGeo, flatCircle, h: helpers,
  emit, burst, sfx, announce, popup, hint, addScore, addPickup, hurt, die, spawnClock, spawnHand, killClock, freeTooth,
  getShadow, freeShadow, putShadow, trailPos,
  C: { WHITE: C_WHITE, GOLD: C_GOLD, PINK: C_PINK, TEAL: C_TEAL, RED: C_RED, CREAM: C_CREAM },
});

// ---------- everything that was painted or modelled for the dream ----------
const COLS = { WHITE: C_WHITE, GOLD: C_GOLD, PINK: C_PINK, TEAL: C_TEAL, RED: C_RED, CREAM: C_CREAM };
const stuff = buildStuff({
  THREE, R, scene, camera, renderer, G, F, player, playerWorld, lib, fever, scenery, skyMat, planetU, bakeEnvironment, flatCircle, moon, flowers, skyEyes, skyThings, clocks, A,
  loadGLB, emit, burst, sfx, announce, popup, hint, addScore, addPickup, hurt, killClock, getShadow, freeShadow, putShadow, h: helpers, C: COLS,
});
const journal = buildJournal({
  THREE, R, scene, camera, G, F, player, playerWorld, fever, stuff, A, emit, burst, sfx, popup, hint, addScore, h: helpers, C: COLS,
  setPaused(on) { if (G.mode === 'play' && G.paused !== on) togglePause(); },
});

// ---------- boot ----------
$('titleBest').textContent = (G.best ? 'BEST DREAM ' + G.best.toLocaleString() + '  ·  ' : '') + 'PAINTINGS: WEAVE  ·  MODELS: BLENDER + POLY PIZZA ARTISTS (SEE CREDITS)';
resetWorld(true);
player.p.set(0, 1, 0); player.h.set(0, 0, 1);
resetWorld(true);
G.mode = 'title';
$('loading').classList.add('hidden');
requestAnimationFrame((t) => { last = t; frame(t); });

// debugging / testing hook
window.__molar = {
  G, F, fever, scenery, stuff, journal, hurt, player, chain, pickups, clocks, hands, doors, flying, moon, input, startGame, resetWorld, simulate, lib, scene, camera, renderer, arcDist, setDepth, spawnHand, spawnClock, addPickup, collect,
  skyMat, planetU, dream, bakeEnvironment, helpers,
  step(n = 1, dt = 1 / 60) {
    for (let i = 0; i < n; i++) {
      G.time += dt;
      if (G.mode === 'play' || G.mode === 'dying' || G.attract) simulate(G.mode === 'dying' ? dt * 0.45 : dt);
      updateAmbient(dt, dt); updateParticles(dt); updateCamera(dt);
    }
    if (G.mode === 'play') updateHUD();
    draw(dt);
  },
};
