// core.js — the pieces both dreams share: the weather inside your eye, the sky, sparks, sound, and the jar.
// Lifted from the planet game (game.js) so the marble game can use them without the planet.
export function createCore({ THREE, scene, G, F, skyTex }) {
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  function randDir() {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return V(s * Math.cos(t), u, s * Math.sin(t));
  }
  let pointScale = 600;

  // ============================================================ the weather inside your eye
  const DreamShader = {
    uniforms: {
      tDiffuse: { value: null }, tOver: { value: null }, time: { value: 0 }, aberr: { value: 1 }, wake: { value: 0 },
      warp: { value: 1 }, pulse: { value: 0 }, hurt: { value: 0 }, aspect: { value: 1 },
      flip: { value: 1 }, tiles: { value: 1 }, kal: { value: 0 }, inv: { value: 0 }, melt: { value: 0 }, hue: { value: 0 },
      dbl: { value: 0 }, pix: { value: 0 }, swirl: { value: 0 }, zoom: { value: 0 }, scan: { value: 0.2 }, post: { value: 0 },
      heat: { value: 0 }, over: { value: 0 }, spot: { value: new THREE.Vector3(0.5, 0.5, 0) },
    },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse, tOver;
      uniform float time, aberr, wake, warp, pulse, hurt, aspect, flip, tiles, kal, inv, melt, hue, dbl, pix, swirl, zoom, scan, post, heat, over;
      uniform vec3 spot;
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
        // somebody turned the dream down: only a pool of light round the marble is left
        col *= mix(1.0, 0.05 + 0.95 * smoothstep(0.34, 0.07, length((vUv - spot.xy) * vec2(aspect, 1.0))), spot.z);
        col = mix(vec3(0.02, 0.0, 0.05), col, inside);
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  };

  // ============================================================ sky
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

  // ============================================================ particles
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
      if (pGrav[i] !== 0) pVel[j + 1] -= pGrav[i] * dt;
      pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt;
      pLife[i] -= dt;
      pSize[i] = pLife[i] > 0 ? pBase[i] * Math.min(1, (pLife[i] / pMaxL[i]) * 1.6) : 0;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.pcolor.needsUpdate = true; pGeo.attributes.psize.needsUpdate = true;
    pMat.uniforms.scale.value = pointScale;
  }
  const C_WHITE = new THREE.Color(1, 0.95, 0.85), C_GOLD = new THREE.Color(1, 0.7, 0.15), C_PINK = new THREE.Color(1, 0.3, 0.55),
    C_TEAL = new THREE.Color(0.2, 0.95, 0.85), C_RED = new THREE.Color(1, 0.15, 0.15), C_CREAM = new THREE.Color(1, 0.9, 0.6);

  // ============================================================ audio — everything is synthesised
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
      const playing = G.mode !== 'title' && G.mode !== 'over' && G.mode !== 'loading';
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

  // ============================================================ the jar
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

  return {
    DreamShader, skyMat, emit, burst, updateParticles, A, sfx, jarVert, glassU, glassMat, liquidU, liquidMat, randDir,
    setPointScale(v) { pointScale = v; },
    C: { WHITE: C_WHITE, GOLD: C_GOLD, PINK: C_PINK, TEAL: C_TEAL, RED: C_RED, CREAM: C_CREAM },
  };
}
