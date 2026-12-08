// mosh.js — a datamosh, as a pass of its own: the picture forgets to redraw itself, so the last frame is dragged along
// in blocks by whatever is moving, and colours smear into their neighbours until a fresh frame comes through.
// A clear patch is kept round the marble, so you can always see where you are and what is under you.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export class MoshPass extends Pass {
  constructor() {
    super();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt);
    this.amount = 0; this.seeded = false; this.keyT = 0;
    this.uniforms = {
      tCur: { value: null }, tPrev: { value: null }, amt: { value: 0 }, time: { value: 0 }, aspect: { value: 1 }, key: { value: 0 },
      spot: { value: new THREE.Vector2(0.5, 0.5) },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tCur, tPrev; uniform float amt, time, aspect, key; uniform vec2 spot; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float luma(vec2 uv){ return dot(texture2D(tCur, uv).rgb, vec3(0.299, 0.587, 0.114)); }
        void main(){
          vec3 cur = texture2D(tCur, vUv).rgb;
          vec2 g = vec2(aspect, 1.0) * 30.0, cell = floor(vUv * g), b = (cell + 0.5) / g;      // macroblocks
          float e = 0.6 / g.y, l0 = luma(b);
          vec2 grad = vec2(luma(b + vec2(e / aspect, 0.0)) - l0, luma(b + vec2(0.0, e)) - l0);
          float gl = length(grad);
          vec2 mv = (gl > 0.0005 ? grad / gl : vec2(0.0)) * min(gl * 9.0, 1.0) * 0.011;       // each block slides along its own edge
          float ang = hash(cell * 0.37) * 6.283 + time * 0.3;
          mv += vec2(cos(ang), sin(ang)) * 0.0035 + vec2(0.0, -0.0025);                       // and everything sags a little
          vec3 prev = texture2D(tPrev, vUv - mv * vec2(1.0 / aspect, 1.0)).rgb;
          float fresh = step(hash(cell + floor(time * 2.0) * 7.3), 0.12);                      // a few blocks get a real frame each half second
          vec2 d = (vUv - spot) * vec2(aspect, 1.0);
          float clearK = smoothstep(0.14, 0.36, length(d));                                     // the marble stays sharp
          float keep = amt * 0.82 * (1.0 - fresh) * (1.0 - key) * clearK;
          gl_FragColor = vec4(mix(cur, prev, keep), 1.0);
        }`,
    });
    this.fsq = new FullScreenQuad(this.mat);
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }`,
    }));
  }
  setSize(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); this.uniforms.aspect.value = w / Math.max(1, h); this.seeded = false; }
  render(renderer, writeBuffer, readBuffer, dt) {
    const u = this.uniforms;
    if (this.amount <= 0.002) {                 // not moshing: pass the picture straight through and forget the old one
      this.seeded = false; this.copy.material.uniforms.t.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.copy.render(renderer); return;
    }
    u.time.value += dt; this.keyT -= dt;
    u.key.value = !this.seeded || this.keyT <= 0 ? 1 : 0;                                      // a whole fresh frame to start, and every few seconds after
    if (u.key.value) { this.keyT = 2.2; this.seeded = true; }
    u.amt.value = this.amount; u.tCur.value = readBuffer.texture; u.tPrev.value = this.a.texture;
    renderer.setRenderTarget(this.b); this.fsq.render(renderer);                                // the moshed frame, kept for next time
    this.copy.material.uniforms.t.value = this.b.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.copy.render(renderer);
    const t = this.a; this.a = this.b; this.b = t;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.mat.dispose(); this.copy.material.dispose(); }
}
