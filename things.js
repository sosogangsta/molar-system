// things.js — everything that stands on the course, hangs over it or drifts underneath it: beds, flamingos,
// clocks with legs, hands in holes, falling pianos, herds, fish, the moon — and everything that was painted
// or modelled for the dream and has to be put somewhere.
export function buildThings(ctx) {
  const {
    THREE, scene, camera, renderer, G, F, U, ball, lib, fever, A, sfx, emit, burst, popup, hint, addScore, addPickup, hurt, checkpoint,
    chain, freeTooth, skyMat, bakeEnvironment, flatCircle, unitOf, manifest: M, menGltf, menList, winds, addCollider, removeCollider, groundY, C,
  } = ctx;
  const { rand, pick, clamp, lerp, damp, V, easeOut, easeOutBack } = ctx.h;
  const $ = (id) => document.getElementById(id);
  const _a = V(), _t = V();
  const url = (cat, f) => './assets/gfx/' + cat + '/' + f;
  const loud = () => A.ctx && !G.attract;
  const live = () => (G.mode === 'play' || G.attract) && G.state === 'roll' && !ball.gone && !ball.ride;
  const near = (x, z, d) => { const dx = ball.p.x - x, dz = ball.p.z - z; return dx * dx + dz * dz < d * d; };
  const dist = (x, z) => Math.hypot(ball.p.x - x, ball.p.z - z);
  const foot = () => ball.p.y - ball.rad;

  // draw from a list without repeats until it runs out
  function bag(list) { let pool = []; return () => { if (!pool.length) pool = list.slice().sort(() => Math.random() - 0.5); return pool.pop(); }; }

  // ============================================================ textures and sounds
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function load(u, o = {}) {
    return new Promise((res) => loader.load(u, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      if (o.repeat) t.wrapS = t.wrapT = o.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      if (o.aniso) t.anisotropy = maxAniso;
      if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
      res(t);
    }, undefined, () => res(null)));
  }
  const vol = (x, z, far = 34) => clamp(1 - dist(x, z) / far, 0, 1);
  // a sound that happens somewhere: quieter with distance, silent beyond `far`
  const sfxAt = (name, x, z, far = 34, k = 1) => { const v = vol(x, z, far) * k; if (v > 0.04) sfx(name, v); };
  function thump(v = 1) { if (!loud() || v <= 0) return; A.tone(96, { dur: 0.22, vol: 0.3 * v, slide: -50 }); A.noise({ dur: 0.12, vol: 0.2 * v, freq: 260, type: 'lowpass' }); }
  function thud(v = 1) { if (!loud() || v <= 0) return; A.tone(64, { dur: 0.4, vol: 0.45 * v, slide: -36 }); A.noise({ dur: 0.3, vol: 0.34 * v, freq: 170, type: 'lowpass' }); A.tone(rand(180, 420), { type: 'triangle', dur: 0.9, vol: 0.08 * v, wet: true }); }
  function ding(deg = 3) { if (!loud()) return; A.tone(A.nf(deg, 1), { type: 'triangle', dur: 0.35, vol: 0.13, wet: true }); A.tone(A.nf(deg + 4, 1), { type: 'triangle', dur: 0.45, vol: 0.09, when: 0.06, wet: true }); }
  function slap() { if (!loud()) return; A.noise({ dur: 0.09, vol: 0.22, freq: 900, q: 0.7 }); A.tone(150, { dur: 0.12, vol: 0.16, slide: -60 }); }

  // ============================================================ the paintings
  const cut = (k) => (M ? M.cutout.filter((c) => c.k === k) : []);
  const draw = M ? {
    sky: bag(M.sky), ground: bag(M.ground), swatch: bag(M.swatch), plate: bag(M.plate), poster: bag(M.poster), iris: bag(M.iris),
    stand: bag(cut('stand')), float: bag(cut('float')), face: bag(cut('face')), ceiling: bag(M.ui.filter((u) => u.k === 'ceiling')),
  } : {};

  // fade the old painting out, swap, fade the new one in
  function fader(setTex, setMix, want, onIn) {
    const f = { tex: null, next: null, mix: 0, want: 0, gen: 0, fresh: false, title: '' };
    f.set = (cat, e, opts) => {
      if (!e) return; const g = ++f.gen;
      load(url(cat, e.f), opts).then((t) => { if (!t) return; if (g !== f.gen) { t.dispose(); return; } if (f.next) f.next.dispose(); f.next = t; f.title = e.t; });
    };
    f.update = (rdt) => {
      if (f.next) {
        f.mix = Math.max(0, f.mix - rdt / 0.7);
        if (f.mix <= 0) { const old = f.tex; f.tex = f.next; f.next = null; setTex(f.tex); if (old) old.dispose(); f.want = want; f.fresh = true; }
      } else if (f.mix < f.want) {
        f.mix = Math.min(f.want, f.mix + rdt / 1.6);
        if (f.mix >= f.want && f.fresh) { f.fresh = false; setMix(f.mix); if (onIn) onIn(); }
      } else if (f.mix > f.want) f.mix = Math.max(f.want, f.mix - rdt / 1.2);
      setMix(f.mix);
    };
    return f;
  }
  const sky = fader((t) => { skyMat.uniforms.map.value = t; }, (k) => { skyMat.uniforms.texMix.value = k; }, 0.92, () => bakeEnvironment());
  const ground = fader((t) => { U.gtex.value = t; }, (k) => { U.gmix.value = k; }, 0.56);
  const wall = fader((t) => { U.wtex.value = t; }, (k) => { U.wmix.value = k; }, 0.55);

  // ---------- sticker cut-outs (green screen, white outline)
  const standGeo = new THREE.PlaneGeometry(1, 1); standGeo.translate(0, 0.5, 0);
  const floatGeo = new THREE.PlaneGeometry(1, 1);
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xe9e4f0, side: THREE.DoubleSide });
  const cutVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const cutFrag = /* glsl */`
    uniform sampler2D map; uniform vec2 texel; uniform float gain, fade; varying vec2 vUv;
    float key(vec3 c){ return c.g - 2.5 * max(c.r, c.b); }
    void main(){
      vec3 c = texture2D(map, vUv).rgb;
      float a = 1.0 - smoothstep(0.10, 0.34, key(c));
      vec2 o = texel * 2.5;
      float n = max(max(key(texture2D(map, vUv + vec2(o.x, 0.0)).rgb), key(texture2D(map, vUv - vec2(o.x, 0.0)).rgb)),
                    max(key(texture2D(map, vUv + vec2(0.0, o.y)).rgb), key(texture2D(map, vUv - vec2(0.0, o.y)).rgb)));
      c.g = mix(c.g, min(c.g, max(c.r, c.b)), smoothstep(0.05, 0.3, n));   // no green fringe
      a *= fade;
      if (a < 0.05) discard;
      gl_FragColor = vec4(c * gain, a);
    }`;
  function makeCut(e, geo, h) {
    const c = { e, h, w: h * e.a, tex: null, dead: false, pop: 0, group: new THREE.Group() };
    c.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, texel: { value: new THREE.Vector2(0.001, 0.001) }, gain: { value: 0.86 }, fade: { value: 1 } },
      vertexShader: cutVert, fragmentShader: cutFrag, side: THREE.DoubleSide, alphaToCoverage: true,
    });
    c.mesh = new THREE.Mesh(geo, c.mat); c.mesh.scale.set(c.w, c.h, 1); c.mesh.visible = false; c.mesh.frustumCulled = false;
    c.group.add(c.mesh); scene.add(c.group);
    load(url('cutout', e.f), { aniso: true }).then((t) => {
      if (!t) return; if (c.dead) { t.dispose(); return; }
      c.tex = t; c.mat.uniforms.map.value = t; c.mat.uniforms.texel.value.set(1 / t.image.width, 1 / t.image.height); c.mesh.visible = true;
    });
    return c;
  }
  function killCut(c) { c.dead = true; scene.remove(c.group); c.mat.dispose(); if (c.tex) c.tex.dispose(); }

  // ---------- posters, irises, cards
  const posters = [];
  const irisMats = [];
  function eyeIris(eye, mat) { const m = eye && eye.getObjectByName('iris'); if (m && mat) m.material = mat; }
  const skyEyes = [];
  function applyIrises() {
    if (!irisMats.length) return;
    eyeIris(ball.eye, pick(irisMats));
    if (moon) { const mm = pick(irisMats); for (const e of moon.eyes) eyeIris(e, mm); }
    for (const e of skyEyes) eyeIris(e, pick(irisMats));
  }
  function pin(screen, id, key, css) {
    const host = $(screen); if (!host || document.getElementById(id) || !fever.cardArt[key]) return;
    const d = document.createElement('div'); d.id = id;
    d.style.cssText = 'position:absolute;width:clamp(120px,13vw,190px);aspect-ratio:2/3;border:4px solid #fff;border-radius:10px;background:#0d0221 center/cover;box-shadow:0 14px 40px rgba(13,2,33,.7);pointer-events:none;' + css;
    d.style.backgroundImage = 'url("' + fever.cardArt[key] + '")';
    host.appendChild(d);
  }
  if (M) {
    for (const c of M.card) fever.cardArt[c.k] = url('card', c.f);
    // symptoms that are new to this dream borrow a card that suits them
    for (const [id, k] of [['reverse', 'echo'], ['breathe', 'giant'], ['tilt', 'rope'], ['dark', 'gaze'], ['upside', 'upside'], ['mirror', 'mirror']]) if (fever.cardArt[k]) fever.cardArt[id] = fever.cardArt[k];
    if (innerWidth > 900) pin('title', 'titleCard', 'sleep', 'right:5vw;top:50%;transform:translateY(-56%) rotate(6deg);');
    for (let i = 0; i < 7; i++) { const e = draw.poster(); load(url('poster', e.f), { aniso: true }).then((t) => { if (t) posters.push({ e, mat: new THREE.MeshBasicMaterial({ map: t, color: 0xd6d6d6, side: THREE.DoubleSide }) }); }); }
    const base = ball.eye.getObjectByName('iris');
    if (base) Promise.all(Array.from({ length: 9 }, () => load(url('iris', draw.iris().f)))).then((list) => {
      for (const t of list) { if (!t) continue; t.flipY = false; t.needsUpdate = true; const mat = base.material.clone(); mat.map = t; irisMats.push(mat); }
      applyIrises();
    });
  }

  // ---------- the menagerie: two hundred objects that should not exist
  let men = [];
  if (menGltf && menList) {
    menGltf.scene.traverse((o) => {
      if (!o.isMesh) return; const m = o.material; if (m.userData.odd) return; m.userData.odd = true;
      if (/steel|gold/.test(m.name)) { m.metalness = 1; m.roughness = 0.2; } else m.roughness = Math.min(m.roughness, 0.36);
    });
    for (const e of menList) {
      const node = menGltf.scene.getObjectByName(e.node); if (!node) continue;
      node.position.set(0, 0, 0);
      const short = e.title.replace(/^(A|AN|THE)\s+/, '');
      men.push({ title: e.title, short, node });
      fever.addThing(short, () => unitOf(node), { size: rand(3, 4.5) });
    }
  }
  if (!men.length) men = [['PIANO', 'prop_piano'], ['BATHTUB', 'prop_bathtub'], ['DOOR', 'prop_door'], ['CHAIR', 'fever_chair'], ['TELEPHONE', 'fever_phone']].map(([t, n]) => ({ title: 'A ' + t, short: t, node: lib[n] }));
  draw.odd = bag(men);

  // ---------- everything is made of something else for a while
  const made = { on: 0, k: 0, old: null };
  function madeOf(t) { U.stex.value = t; made.on = 1; }
  function unmade(t) { made.on = 0; made.old = t; }
  const madeFree = () => !made.old;

  // ============================================================ shared shapes
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48); ringGeo.rotateX(-Math.PI / 2);
  const glow = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x05010c, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const holeRingGeo = new THREE.RingGeometry(1.0, 1.2, 32); holeRingGeo.rotateX(-Math.PI / 2);
  const dangerMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.3, 0.8), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x0c021e, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const frameGeo = new THREE.PlaneGeometry(1.24, 1.5), photoGeo = new THREE.PlaneGeometry(1.04, 1.04);
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xdedad2, side: THREE.DoubleSide });
  const snapRing = glow(0.35, 2.4, 2.2, 0.7), snapBeam = glow(0.35, 2.4, 2.2, 0.16);
  const snapBeamGeo = new THREE.CylinderGeometry(0.1, 0.34, 15, 10, 1, true); snapBeamGeo.translate(0, 7.5, 0);
  const goalBeamGeo = new THREE.CylinderGeometry(1.6, 8.5, 44, 40, 1, true); goalBeamGeo.translate(0, 22, 0);
  const goalBeamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: U.time, glow: U.feedGlow },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform float time, glow; varying vec2 vUv;
      void main(){
        float y = vUv.y;
        float streak = 0.55 + 0.45 * sin(vUv.x * 75.4 + sin(y * 6.0 + time) * 2.0);
        float rise = 0.6 + 0.4 * sin(y * 26.0 - time * (3.0 + glow * 6.0));
        float a = (0.05 + 0.2 * pow(1.0 - y, 1.5)) * streak * rise * (0.7 + glow * 0.8);
        gl_FragColor = vec4(vec3(1.7, 1.45, 0.8) * clamp(a, 0.0, 0.6), 1.0);
      }`,
  });

  // ============================================================ what is on this course
  let level = new THREE.Group(); scene.add(level);
  const ents = [];        // { update(dt, rdt), kill(), dead }
  const hazards = [];     // { x, y, z, on } — things the eye keeps an eye on
  let goal = null, moon = null, spawn = null;
  const hazard = (x, y, z) => { const h = { x, y, z, on: false }; hazards.push(h); return h; };
  const pop = (text, x, y, z, cls) => { _a.set(x, y, z); popup(text, _a, cls); };

  const makers = {
    tooth(e) { addPickup(e.x, e.z, !!e.gold, false, e.alt || 0); },
    spawn(e) { spawn = { x: e.x, z: e.z }; },
    hint(e) {
      return { update() { if (G.mode === 'play' && !G.hints.has(e.key) && near(e.x, e.z, 7)) { G.hints.add(e.key); hint(e.text, 6.5); } } };
    },
    // somewhere to be tucked in
    bed(e, y) {
      const m = unitOf(lib.fever_bed); m.scale.setScalar(4.4); m.position.set(e.x, y, e.z); m.rotation.y = Math.atan2(e.dx || 0, e.dz || 1); level.add(m);
      const c = addCollider({ x: e.x, z: e.z, r: 1.5, top: y + 1.5, e: 0.5 });
      return { kill() { removeCollider(c); } };
    },
    // a checkpoint. the first one is the bed you wake in and needs no marker. every other is a pair of night lights, one each side
    // of the road and out of the way: crescent moons on short posts, dim until you roll between them, lit for good once you have
    check(e, y) {
      if (e.first) return {};
      const dx = e.dx || 1, dz = e.dz || 0, half = e.half || 8, g = new THREE.Group(); level.add(g);
      const postGeo = new THREE.CylinderGeometry(0.11, 0.16, 2.3, 8), moonGeo = new THREE.TorusGeometry(0.72, 0.2, 10, 28, Math.PI * 1.35), footGeo = new THREE.CylinderGeometry(0.42, 0.5, 0.18, 12);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x6a4cff, metalness: 0.6, roughness: 0.35 });
      const moonMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), haloMat = glow(0.4, 2.2, 2.0, 0.0);
      const lamps = [];
      for (const s of [-1, 1]) {
        const x = e.x - dz * half * s, z = e.z + dx * half * s, l = new THREE.Group(); l.position.set(x, y, z);
        const post = new THREE.Mesh(postGeo, postMat); post.position.y = 1.15;
        const ft = new THREE.Mesh(footGeo, postMat); ft.position.y = 0.09;
        const moon = new THREE.Mesh(moonGeo, moonMat); moon.position.y = 3.0; moon.rotation.z = Math.PI * 0.82; moon.rotation.y = Math.atan2(dx, dz);
        const halo = new THREE.Mesh(ringGeo, haloMat); halo.position.y = 0.07; halo.scale.setScalar(1.5);
        l.add(post, ft, moon, halo); g.add(l); lamps.push({ moon, halo });
      }
      let got = false, t = rand(6), k = 0;
      const dim = new THREE.Color(0.55, 0.42, 0.75), lit = new THREE.Color(0.5, 2.6, 2.4);
      return {
        update(dt) {
          t += dt; k = Math.min(1, k + (got ? dt * 3 : 0));
          moonMat.color.copy(dim).lerp(lit, k).multiplyScalar(got ? 1 : 0.8 + 0.2 * Math.sin(t * 3));
          haloMat.opacity = 0.55 * k;
          for (const l of lamps) { l.moon.position.y = 3.0 + 0.12 * Math.sin(t * 1.7); l.halo.scale.setScalar(1.5 + 0.1 * Math.sin(t * 2.2)); }
          if (!got && live() && Math.abs(foot() - y) < 3) {
            const rx = ball.p.x - e.x, rz = ball.p.z - e.z, along = rx * dx + rz * dz, side = -rx * dz + rz * dx;
            if (Math.abs(along) < 2.2 && Math.abs(side) < half + 1.5) {
              got = true; checkpoint(e.x, e.z, false);
              for (const s of [-1, 1]) { _a.set(e.x - dz * half * s, y + 3, e.z + dx * half * s); burst(_a, 14, 7, C.TEAL, 0.5, 0.7); }
            }
          }
        },
        kill() { postGeo.dispose(); moonGeo.dispose(); footGeo.dispose(); postMat.dispose(); moonMat.dispose(); haloMat.dispose(); },
      };
    },
    // a bumper with legs
    flamingo(e, y) {
      const holder = new THREE.Group(); const model = lib.prop_flamingo.clone(true); model.scale.setScalar(2.7); holder.add(model);
      holder.position.set(e.x, y, e.z); holder.rotation.y = rand(6.28); level.add(holder);
      const c = addCollider({ x: e.x, z: e.z, r: 0.7, top: y + 3.2, e: 0.9, kick: 9, toy: true });
      let vy = 0, hy = 0, cd = 0;
      return {
        update(dt) {
          cd -= dt;
          if (c.hit) {
            c.hit = 0;
            if (cd <= 0) { cd = 0.5; vy = rand(12, 16); sfx('honk'); _a.set(e.x, y + 1.5, e.z); burst(_a, 8, 5, C.PINK, 0.4, 0.5); if (G.mode === 'play') popup('PUNT +' + addScore(5), _a, 'gold'); }
          }
          if (hy > 0 || vy > 0) { vy -= 30 * dt; hy += vy * dt; model.rotation.y += dt * 14; if (hy <= 0) { hy = 0; vy = 0; model.rotation.y = 0; } holder.position.y = y + hy; c.off = hy > 1.2; }
        },
        kill() { removeCollider(c); },
      };
    },
    // an object that should not exist, standing where you want to go. hit it hard enough and it leaves.
    pin(e, y) {
      const o = draw.odd(), size = rand(2.6, 3.4); const g = unitOf(o.node); g.scale.setScalar(size); g.position.set(e.x, y, e.z); g.rotation.y = rand(6.28); level.add(g);
      const c = addCollider({ x: e.x, z: e.z, r: size * 0.27, top: y + size * 0.9, e: 0.35, breakV: 8.5, toy: true });
      let fly = null;
      return {
        update(dt) {
          c.hit = 0;
          if (c.broken && !fly) {
            fly = { vx: c.bvx * 1.2 + rand(-3, 3), vy: rand(11, 15), vz: c.bvz * 1.2 + rand(-3, 3), t: 0, sx: rand(-8, 8), sz: rand(-8, 8) };
            slap(); thump(0.7); _a.set(e.x, y + size * 0.6, e.z); burst(_a, 12, 8, C.GOLD, 0.5, 0.5);
            if (G.mode === 'play') popup(o.short + ' +' + addScore(15), _a, 'gold');
          }
          if (fly) {
            fly.t += dt; fly.vy -= 30 * dt; g.position.x += fly.vx * dt; g.position.y += fly.vy * dt; g.position.z += fly.vz * dt; g.rotation.x += fly.sx * dt; g.rotation.z += fly.sz * dt;
            if (fly.t > 2.8) { level.remove(g); this.dead = true; }
          }
        },
        kill() { removeCollider(c); },
      };
    },
    // exhibits
    statue(e, y) {
      const o = draw.odd(), size = e.size || 4; const g = unitOf(o.node); g.scale.setScalar(size); g.position.set(e.x, y, e.z); g.rotation.y = rand(6.28); level.add(g);
      const spin = rand(0.15, 0.4) * (Math.random() < 0.5 ? -1 : 1);
      return { update(dt) { g.rotation.y += spin * dt; } };
    },
    poster(e, y) {
      const g = new THREE.Group(); g.position.set(e.x, y, e.z); g.rotation.y = Math.PI / 4; level.add(g);
      let done = false;
      return {
        update() {
          if (done || !posters.length) return; done = true;
          const p = pick(posters), h = (e.size || 4.5) * 1.15, w = h * p.e.a;
          const back = new THREE.Mesh(standGeo, boardMat); back.scale.set(w + 0.3, h + 0.3, 1); back.position.set(0, 0, -0.05);
          const face = new THREE.Mesh(standGeo, p.mat); face.scale.set(w, h, 1); face.position.y = 0.15; g.add(back, face);
        },
      };
    },
    // cardboard things by the roadside. roll into one and it falls over.
    stand(e, y) {
      if (!draw.stand) return null;
      const s = makeCut(draw.stand(), standGeo, e.size ? e.size * 1.25 : rand(4.4, 6.6));
      s.group.position.set(e.x, y - 0.03 * s.h, e.z);
      let state = 0, t = 0;
      return {
        update(dt, rdt) {
          if (!s.tex) return;
          s.pop = Math.min(1, s.pop + rdt * 2.2); const k = Math.max(0.001, easeOutBack(s.pop)); s.mesh.scale.set(s.w * k, s.h * k, 1);
          if (state === 0) {
            s.group.rotation.y = ctx.camYaw();
            if (live() && s.pop >= 1 && near(e.x, e.z, 1.2 + s.w * 0.22) && Math.abs(foot() - y) < 2.4) {
              state = 1; t = 0; s.group.rotation.y = Math.atan2(ball.p.x - e.x, ball.p.z - e.z); slap();
              if (G.mode === 'play') pop(s.e.t + ' +' + addScore(10), e.x, y + s.h * 0.6, e.z, 'gold');
            }
          } else if (state === 1) {
            t += dt; const u = clamp(t / 0.32, 0, 1); s.mesh.rotation.x = -(Math.PI / 2 - 0.03) * u * u; s.group.position.y = y + 0.12 * u;
            if (u >= 1) { state = 2; thump(0.6); _a.set(e.x, y + 0.4, e.z); burst(_a, 10, 6, C.CREAM, 0.5, 0.5, 12); }
          }
        },
        kill() { killCut(s); },
      };
    },
    // things served on the ground. roll over one for a little sleep.
    plate(e, y) {
      if (!draw.plate) return null;
      const pe = draw.plate(), r = rand(1.9, 2.5); let tex = null, dead = false, state = 0, k = 0, ang = rand(6.28), spin = rand(-0.5, 0.5);
      const mat = new THREE.MeshBasicMaterial({ color: 0xd9d9d9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(flatCircle, mat); mesh.visible = false; mesh.position.set(e.x, y + 0.07, e.z); level.add(mesh);
      load(url('plate', pe.f), { aniso: true }).then((t) => { if (!t) return; if (dead) { t.dispose(); return; } tex = t; mat.map = t; mat.needsUpdate = true; mesh.visible = true; });
      return {
        update(dt, rdt) {
          if (!tex) return;
          if (state === 0) {
            k = Math.min(1, k + rdt * 2);
            if (G.mode === 'play' && live() && near(e.x, e.z, r * 0.85) && Math.abs(foot() - y) < 0.9) {
              state = 1; spin = 14; G.sleep = Math.min(100, G.sleep + 3); ding(2 + ((Math.random() * 4) | 0));
              pop(pe.t + ' · +3 SLEEP', e.x, y + 1.6, e.z, 'teal'); _a.set(e.x, y + 0.5, e.z); burst(_a, 10, 6, C.TEAL, 0.45, 0.5);
            }
          } else { k -= rdt * 2.2; if (k <= 0) { level.remove(mesh); this.dead = true; return; } }
          ang += spin * rdt; mesh.rotation.y = ang; mesh.scale.setScalar(r * Math.max(0.001, state ? k : easeOutBack(k)));
        },
        kill() { dead = true; mat.dispose(); if (tex) tex.dispose(); },
      };
    },
    // a memory, lying about. roll through it and the page is yours.
    snap(e, y) {
      const holder = new THREE.Group(), card = new THREE.Group(); holder.position.set(e.x, y, e.z); level.add(holder);
      const mat = new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide });
      const photo = new THREE.Mesh(photoGeo, mat); photo.position.set(0, 0.11, 0.012);
      const back = new THREE.Mesh(photoGeo, mat); back.position.set(0, 0.11, -0.012);
      card.add(new THREE.Mesh(frameGeo, frameMat), photo, back); card.scale.setScalar(1.55);
      const ring = new THREE.Mesh(ringGeo, snapRing); ring.position.y = 0.1; ring.scale.setScalar(1.3);
      const beam = new THREE.Mesh(snapBeamGeo, snapBeam); holder.add(card, ring, beam);
      let page = null, tex = null, dead = false, t = rand(6.28), told = false;
      return {
        update(dt) {
          const J = ctx.journal(); if (!J) return;
          if (!page) {
            page = J.nextPage(); if (!page) return;
            loader.load(J.thumb(page.i), (tx) => { if (dead) { tx.dispose(); return; } tx.colorSpace = THREE.SRGBColorSpace; tex = tx; mat.map = tx; mat.color.set(0xd8d8d8); mat.needsUpdate = true; });
          }
          t += dt; card.position.y = 1.75 + Math.sin(t * 2.1) * 0.22; card.rotation.y = t * 1.7; ring.scale.setScalar(1.3 * (1 + 0.12 * Math.sin(t * 4)));
          if (!told && G.mode === 'play' && near(e.x, e.z, 14) && J.owned() < 3) { told = true; hint('glowing snapshots are memories — roll through them · J opens your journal', 7); }
          if (G.mode === 'play' && live() && near(e.x, e.z, 2.3) && Math.abs(foot() - y) < 3.4) {
            J.record(undefined, page); G.sleep = Math.min(100, G.sleep + 5); G.pulse = Math.max(G.pulse, 0.5);
            _a.set(e.x, y + 2.2, e.z); burst(_a, 22, 10, C.WHITE, 0.6, 0.7); burst(_a, 10, 6, C.TEAL, 0.5, 0.6);
            popup('MEMORY +' + addScore(100) + ' · +5 SLEEP', _a, 'teal'); J.shutter();
            level.remove(holder); this.dead = true;
          }
        },
        kill() { dead = true; mat.dispose(); if (tex) tex.dispose(); },
      };
    },
    // step through one and you become magnetic
    door(e, y) {
      const holder = new THREE.Group(); const model = lib.prop_door.clone(true); model.scale.setScalar(4.2); holder.add(model);
      holder.position.set(e.x, y, e.z); holder.rotation.y = Math.PI / 4; level.add(holder);
      let used = false, t = 0;
      return {
        update(dt) {
          if (!used) {
            holder.position.y = y + 0.1 + Math.sin(G.time * 2) * 0.08;
            if (live() && near(e.x, e.z, 1.9) && Math.abs(foot() - y) < 3.5) {
              used = true; G.magnet = 10; sfx('door'); G.pulse = Math.max(G.pulse, 0.6);
              pop('MAGNETIC · 10 SECONDS', e.x, y + 4, e.z, 'teal'); _a.set(e.x, y + 2, e.z); burst(_a, 24, 10, C.TEAL, 0.5, 0.7);
            }
          } else { t += dt; holder.rotation.y += dt * 12; holder.scale.setScalar(Math.max(0.001, 1 - t / 0.7)); if (t > 0.7) { level.remove(holder); this.dead = true; } }
        },
      };
    },
    // clocks eat your teeth. hop on one to hit snooze.
    clock(e, y) {
      const holder = new THREE.Group(); const model = lib.clock.clone(true); model.scale.setScalar(1.7); holder.add(model); holder.position.set(e.x, y, e.z); level.add(holder);
      const legL = model.getObjectByName('clock_leg_L'), legR = model.getObjectByName('clock_leg_R'), body = model.getObjectByName('clock_body');
      const k = { x: e.x, z: e.z, y, state: e.asleep ? 'sleep' : 'walk', t: 0, ph: rand(6.28), bite: 0, ring: 1 };
      const c = addCollider({ x: k.x, z: k.z, r: 0.95, top: y + 2.1, e: 0.6, stomp: 0, breakV: 15 });
      const hz = hazard(k.x, y + 1.4, k.z);
      let fly = null;
      return {
        update(dt) {
          k.t += dt;
          if (fly) {
            fly.t += dt; fly.vy -= 30 * dt; holder.position.x += fly.vx * dt; holder.position.y += fly.vy * dt; holder.position.z += fly.vz * dt; holder.rotation.x += 9 * dt; holder.rotation.z += 7 * dt;
            if (fly.t > 2.5) { level.remove(holder); this.dead = true; }
            return;
          }
          if (c.stomp > 0) {
            G.snoozed++; if (G.mode === 'play') G.sleep = Math.min(100, G.sleep + 6);
            _a.set(k.x, k.y + 1.4, k.z); burst(_a, 26, 10, C.GOLD, 0.55, 0.8, 18); burst(_a, 10, 6, C.WHITE, 0.4, 0.6);
            if (G.mode === 'play') popup('SNOOZED +' + addScore(60) + ' · +6 SLEEP', _a, 'gold'); sfx('stomp', G.snoozed % 5);
            fever.showArt('clock', 'SNOOZED', 'FIVE MORE MINUTES'); hz.on = false; level.remove(holder); this.dead = true; return;
          }
          if (c.broken) {
            fly = { vx: c.bvx * 1.2, vy: 13, vz: c.bvz * 1.2, t: 0 }; hz.on = false; sfx('crunch'); _a.set(k.x, k.y + 1.4, k.z); burst(_a, 16, 9, C.GOLD, 0.5, 0.6);
            if (G.mode === 'play') popup('BOWLED +' + addScore(40), _a, 'gold'); return;
          }
          if (c.hit) { c.hit = 0; if (k.state !== 'sleep') hurt(6, 'BITTEN', 0.1, c.nx, c.nz); else { k.state = 'walk'; sfxAt('ring', k.x, k.z); } }
          const d = dist(k.x, k.z);
          if (k.state === 'sleep') {
            if (body) body.rotation.z = Math.sin(k.t * 1.6 + k.ph) * 0.06;
            if (Math.random() < dt * 1.2) { _a.set(k.x, k.y + 2.4, k.z); emit(_a, rand(-0.3, 0.3), 1.6, rand(-0.3, 0.3), C.WHITE, 0.3, 0.9); }
            if (live() && d < 10 && Math.abs(ball.p.y - k.y) < 6) { k.state = 'walk'; k.t = 0; sfxAt('ring', k.x, k.z); _a.set(k.x, k.y + 2.6, k.z); popup('!', _a, 'bad'); }
            return;
          }
          hz.on = true;
          // after the last tooth in the line, or after you
          let tx = ball.p.x, tz = ball.p.z, tail = null;
          if (chain.length) { tail = chain[chain.length - 1].t.holder.position; tx = tail.x; tz = tail.z; }
          let dx = tx - k.x, dz = tz - k.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const sp = Math.min(9.5, 6.2 + G.depth * 0.25) * (d > 45 ? 0 : 1);
          if (l > 1.0 && live()) {
            const nx = k.x + dx * sp * dt, nz = k.z + dz * sp * dt, gy = groundY(nx, nz);
            if (gy > -1e8 && Math.abs(gy - k.y) < 1.3) { k.x = nx; k.z = nz; k.y = gy; }
          }
          k.ring -= dt; if (k.ring <= 0) { k.ring = rand(1.4, 2.4); sfxAt('ring', k.x, k.z, 34, 0.6); }
          k.bite -= dt;
          if (tail && l < 1.5 && k.bite <= 0 && live()) {
            k.bite = 0.55; const t = chain.pop(); _a.copy(t.t.holder.position); freeTooth(t.t); sfx('crunch'); burst(_a, 8, 6, C.CREAM, 0.4, 0.4); _a.y += 1.5; popup('−1 TOOTH', _a, 'bad');
          }
          const w = Math.sin(k.t * 14);
          holder.position.set(k.x, k.y + Math.abs(w) * 0.18, k.z); holder.rotation.y = Math.atan2(dx, dz);
          if (legL) legL.rotation.x = w * 0.7; if (legR) legR.rotation.x = -w * 0.7; if (body) body.rotation.z = Math.sin(k.t * 40) * 0.05;
          c.x = k.x; c.z = k.z; c.top = k.y + 2.1; hz.x = k.x; hz.y = k.y + 1.4; hz.z = k.z;
        },
        kill() { removeCollider(c); },
      };
    },
    // the holes have hands in them
    handhole(e, y, once) {
      const P = e.period || 4.2; let t = once ? P - 2.4 : (e.phase || 0) * P, warned = false, risen = false, grabbed = false;
      const hole = new THREE.Mesh(flatCircle, holeMat); hole.position.set(e.x, y + 0.06, e.z); hole.scale.setScalar(1.35);
      const rm = dangerMat(); const ring = new THREE.Mesh(holeRingGeo, rm); ring.position.set(e.x, y + 0.07, e.z); ring.scale.setScalar(1.35);
      const hand = lib.hand.clone(true); hand.scale.setScalar(4.3); hand.position.set(e.x, y - 5, e.z); hand.rotation.y = rand(6.28); hand.visible = false;
      level.add(hole, ring, hand);
      const hz = hazard(e.x, y + 3, e.z);
      return {
        update(dt) {
          t += dt; let u = t % P;
          if (once && t >= P) { level.remove(hole, ring, hand); hz.on = false; this.dead = true; return; }
          const w0 = P - 2.4; let k = 0, warn = 0;
          if (u < w0) { warned = risen = grabbed = false; }
          else if (u < w0 + 0.8) { warn = (u - w0) / 0.8; if (!warned) { warned = true; sfxAt('handWarn', e.x, e.z, 26); } }
          else if (u < w0 + 1.02) { k = easeOut((u - w0 - 0.8) / 0.22); warn = 1; if (!risen) { risen = true; sfxAt('handRise', e.x, e.z, 26); _a.set(e.x, y + 0.3, e.z); burst(_a, 10, 7, C.PINK, 0.4, 0.5); } }
          else if (u < w0 + 2.02) { k = 1; warn = 1; }
          else { k = 1 - (u - w0 - 2.02) / 0.38; }
          hand.visible = k > 0.01; hand.position.y = y - 4.9 * (1 - k); hand.rotation.z = Math.sin(t * 9) * 0.07 * k;
          rm.opacity = 0.25 + 0.65 * warn * (0.6 + 0.4 * Math.sin(t * 22)); ring.scale.setScalar(1.35 * (1 + 0.12 * warn));
          hz.on = warn > 0.2;
          if (k > 0.45 && !grabbed && live() && near(e.x, e.z, 1.75) && Math.abs(ball.p.y - y - 1.6) < 3.6) {
            grabbed = true;
            if (hurt(9, 'GRABBED', 0.2, ball.p.x - e.x + 0.01, ball.p.z - e.z)) { ball.v.y = 14; fever.showArt('hand', 'CAUGHT', 'YOUR OWN HANDS'); }
          }
        },
        kill() { rm.dispose(); },
      };
    },
    // the piano is coming down
    stomper(e, y) {
      const P = Math.max(2.4, e.period || 3.4); let t = (e.phase || 0) * P, hit = false;
      const g = unitOf(lib.prop_piano); g.scale.setScalar(4.8); level.add(g);
      const sh = new THREE.Mesh(flatCircle, shadowMat); sh.position.set(e.x, y + 0.07, e.z);
      const rm = dangerMat(); const ring = new THREE.Mesh(holeRingGeo, rm); ring.position.set(e.x, y + 0.08, e.z);
      level.add(sh, ring);
      const c = addCollider({ x: e.x, z: e.z, r: 2.0, top: y + 3.2, e: 0.3, off: true });
      const hz = hazard(e.x, y + 6, e.z);
      const UP = 11;
      return {
        update(dt) {
          t += dt; const u = t % P, d0 = P - 1.5; let hgt = UP, warn = 0;
          if (u < d0) { hit = false; hgt = UP + Math.sin(t * 2.2) * 0.3; warn = clamp((u - (d0 - 0.9)) / 0.9, 0, 1); }
          else if (u < d0 + 0.17) { hgt = UP * (1 - Math.pow((u - d0) / 0.17, 2)); warn = 1; }
          else if (u < d0 + 0.95) {
            hgt = 0; warn = 1;
            if (!hit) {
              hit = true; const dd = dist(e.x, e.z); thud(clamp(1 - dd / 40, 0, 1)); if (dd < 30) G.shake = Math.max(G.shake, 0.5 * (1 - dd / 30));
              _a.set(e.x, y + 0.4, e.z); burst(_a, 18, 10, C.WHITE, 0.5, 0.6, 16);
              if (live() && dd < 2.5 && foot() < y + 2.6) { if (hurt(14, 'FLATTENED', 0.3)) ball.squash = 1; }
            }
          } else hgt = UP * easeOut((u - d0 - 0.95) / 0.55);
          g.position.set(e.x, y + hgt, e.z); g.rotation.z = hgt > 0.2 ? Math.sin(t * 1.7) * 0.05 : 0;
          c.off = hgt > 0.5; hz.on = warn > 0.1; hz.y = y + hgt + 2;
          const s = 2.3 * (0.55 + 0.45 * (1 - hgt / UP)); sh.scale.setScalar(s); ring.scale.setScalar(2.3);
          rm.opacity = 0.15 + 0.75 * warn * (0.6 + 0.4 * Math.sin(t * 24));
        },
        kill() { removeCollider(c); rm.dispose(); },
      };
    },
    // a road. something is always late for something.
    herd(e, y) {
      const list = fever.things.filter((t) => t.herd), kind = pick(list), n = e.n || 3, span = e.span, L = span * 2;
      const run = [];
      for (let i = 0; i < n; i++) {
        const size = kind.size * rand(0.8, 1.02); const m = kind.make(); m.scale.setScalar(size); m.rotation.y = Math.atan2(e.dx, e.dz); level.add(m);
        run.push({ m, size, off: (i / n) * L + rand(-3, 3), lat: rand(-1.7, 1.7), ph: rand(6.28),
          c: addCollider({ x: 0, z: 0, r: size * 0.3, top: y + size * 0.85, e: 0.7, vx: e.dx * e.speed, vz: e.dz * e.speed }), hz: hazard(0, y + 1.5, 0) });
      }
      let t = rand(10);
      return {
        update(dt) {
          t += dt;
          for (const r of run) {
            const p = (((t * e.speed + r.off) % L) + L) % L - span, k = clamp((span - Math.abs(p)) / 3.5, 0, 1);
            const x = e.x + e.dx * p - e.dz * r.lat, z = e.z + e.dz * p + e.dx * r.lat, g = Math.sin(t * 9 + r.ph);
            r.m.position.set(x, y + Math.abs(g) * 0.6, z); r.m.rotation.x = g * 0.12; r.m.scale.setScalar(Math.max(0.001, r.size * k)); r.m.visible = k > 0.02;
            r.c.x = x; r.c.z = z; r.c.off = k < 0.6; r.hz.x = x; r.hz.z = z; r.hz.on = k > 0.3;
            if (r.c.hit) { r.c.hit = 0; if (hurt(8, 'TRAMPLED', 0.2, e.dx, e.dz)) thump(1); }
          }
        },
        kill() { for (const r of run) removeCollider(r.c); },
      };
    },
    // the fish are commuting
    wind(e, y) {
      const w = { x: e.x, z: e.z, y: y + 1.3, dx: e.dx, dz: e.dz, half: e.len / 2, reach: 9.5, power: e.power }; winds.push(w);
      const fish = [];
      for (let i = 0; i < 9; i++) {
        const m = lib.prop_fish.clone(true); const s = rand(1.5, 2.3); m.scale.setScalar(s); m.rotation.y = Math.atan2(e.dx, e.dz); level.add(m);
        fish.push({ m, s, off: rand(26), lat: rand(-w.half, w.half) * 0.85, h: rand(0.8, 2.6), ph: rand(6.28), sp: rand(10, 14) });
      }
      let t = rand(10);
      return {
        update(dt) {
          t += dt;
          for (const f of fish) {
            const p = ((t * f.sp + f.off) % 26) - 13, k = clamp((13 - Math.abs(p)) / 3, 0, 1);
            f.m.position.set(e.x + e.dx * p - e.dz * f.lat, y + f.h + Math.sin(t * 2 + f.ph) * 0.25, e.z + e.dz * p + e.dx * f.lat);
            f.m.rotation.y = Math.atan2(e.dx, e.dz) + Math.sin(t * 8 + f.ph) * 0.25; f.m.scale.setScalar(Math.max(0.001, f.s * k));
          }
          if (near(e.x, e.z, 30) && Math.random() < 0.6) { const p = rand(-10, 10), lat = rand(-w.half, w.half); _a.set(e.x + e.dx * p - e.dz * lat, y + rand(0.3, 2.5), e.z + e.dz * p + e.dx * lat); emit(_a, e.dx * 12, 0, e.dz * 12, C.TEAL, 0.22, 0.5); }
        },
      };
    },
    // the moon's dinner plate
    goal(e, y) {
      goal = { x: e.x, z: e.z, r: e.r, y };
      const beam = new THREE.Mesh(goalBeamGeo, goalBeamMat); beam.position.set(e.x, y + 0.1, e.z); beam.renderOrder = 4; beam.frustumCulled = false; level.add(beam);
      return null;
    },
    moon(e) {
      const y = goal ? goal.y : 0;
      const root = lib.moon.clone(true); root.scale.setScalar(6.5); root.position.set(e.x, y + 8.5, e.z); level.add(root);
      moon = { root, eyes: [], squash: 0, mouthW: V(), mouthLocal: V(0, -0.3, 0.98), q: new THREE.Quaternion() };
      for (const n of ['moon_eye_L', 'moon_eye_R']) {
        const socket = root.getObjectByName(n); if (!socket) continue;
        const eye = lib.eyeball.clone(true); eye.position.set(0, 0, 0); eye.scale.setScalar(0.43); socket.add(eye); moon.eyes.push(eye);
      }
      const m = moon, dummy = new THREE.Object3D();
      // its mouth: the parts of the face that are mouth, each kept with where its middle is, so it can open about that
      const mouths = []; let open = 0;
      root.traverse((o) => { if (!o.isMesh) return; const nm = (o.name + ' ' + (o.material && o.material.name)).toLowerCase(); if (!/mouth|lips|tooth/.test(nm)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); mouths.push({ o, c: o.geometry.boundingBox.getCenter(V()), p: o.position.clone(), main: /mouth/.test(nm) }); });
      { const mm = mouths.find((q) => q.main); if (mm) for (const q of mouths) q.c = mm.c; }      // lips and teeth open about the middle of the mouth, so they stay together
      root.lookAt(ball.p);
      return {
        update(dt) {
          root.position.y = y + 8.5 + Math.sin(G.time * 0.8) * 0.5;
          dummy.position.copy(root.position); dummy.lookAt(ball.gone ? _a.set(goal.x, y, goal.z) : ball.p); root.quaternion.slerp(dummy.quaternion, damp(3.5, dt));
          m.squash = Math.max(0, m.squash - dt * 6); const sq = m.squash * m.squash;
          root.scale.set(6.5 * (1 + 0.1 * sq), 6.5 * (1 - 0.2 * sq), 6.5 * (1 + 0.1 * sq));
          root.updateMatrixWorld(true); m.mouthW.copy(m.mouthLocal); root.localToWorld(m.mouthW);
          for (const eye of m.eyes) eye.lookAt(ball.p);
          // the more teeth you are bringing, the wider it opens; and wider still as you get close
          const near = 1 - Math.min(1, Math.hypot(ball.p.x - root.position.x, ball.p.z - root.position.z) / 70);
          const want = Math.min(1, (G.teethInTow || 0) / 18) * (0.45 + 0.55 * near) + 0.25 * near + (G.state === 'feed' || G.state === 'slot' ? 0.5 : 0);
          open += (Math.min(1.2, want) - open) * damp(2.5, dt);
          const sy = 1 + 0.9 * open + 0.06 * open * Math.sin(G.time * 5), sx = 1 + 0.25 * open;
          for (const q of mouths) { q.o.scale.set(sx, sy, 1); q.o.position.set(q.p.x + q.c.x * (1 - sx), q.p.y + q.c.y * (1 - sy), q.p.z); }
        },
      };
    },
  };

  // ============================================================ what drifts underneath
  const drifters = [], floats = [];
  let arm = null;
  // the height of the course near (x, z): the lowest stretch of it within reach, so nothing we hang there gets in the way
  function floorNear(c, x, z, reach) {
    let low = 1e9, bestD = 1e18, bestY = c.minH;
    for (let i = 0; i < c.path.length; i += 2) {
      const p = c.path[i], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bestD) { bestD = d; bestY = p.y; }
      if (d < reach * reach && p.y < low) low = p.y;
    }
    return low < 1e8 ? low : bestY;
  }
  function scatterBelow(c) {
    const pt = () => { const p = pick(c.path); return [p.x + rand(-120, 120), p.z + rand(-120, 120)]; };
    for (let i = 0; i < 12; i++) {
      const o = draw.odd(), size = rand(8, 22), [x, z] = pt(); const g = unitOf(o.node); g.scale.setScalar(size);
      g.position.set(x, floorNear(c, x, z, 60) - 24 - size - rand(0, 55), z); g.rotation.set(rand(6.28), rand(6.28), rand(6.28)); level.add(g);
      drifters.push({ g, y: g.position.y, ph: rand(6.28), spin: V(rand(-0.25, 0.25), rand(-0.25, 0.25), rand(-0.25, 0.25)) });
    }
    if (draw.float) for (let i = 0; i < 7; i++) {
      const h = rand(13, 26), [x, z] = pt(); const f = makeCut(draw.float(), floatGeo, h);
      f.y = floorNear(c, x, z, 60) - 26 - h - rand(0, 50); f.group.position.set(x, f.y, z); f.ph = rand(6.28); floats.push(f);
    }
    for (let i = 0; i < 5; i++) {
      const e = lib.eyeball.clone(true), s = rand(12, 24), [x, z] = pt(); e.scale.setScalar(s);
      e.position.set(x, floorNear(c, x, z, 70) - 40 - s * 2 - rand(0, 60), z); level.add(e); skyEyes.push(e);
    }
    // one colossal arm reaching up from very far below
    { const p = c.path[(c.path.length * 0.55) | 0]; arm = lib.hand.clone(true); arm.scale.setScalar(44); arm.position.set(p.x - 70, c.minH - 150, p.z + 60); level.add(arm); }
  }

  // ============================================================ hooks
  function clear() {
    for (const e of ents) if (e.kill) e.kill();
    ents.length = 0; hazards.length = 0; drifters.length = 0; skyEyes.length = 0; arm = null;
    for (const f of floats) killCut(f); floats.length = 0;
    scene.remove(level); level = new THREE.Group(); scene.add(level);
    goal = null; moon = null; spawn = null;
  }
  function loadCourse(c) {
    // how high the course is along its length
    let ly = 0; for (const p of c.path) { const y = groundY(p.x, p.z); if (y > -1e8) ly = y; p.y = ly; }
    let lastY = 0;
    for (const e of c.ents) {
      const mk = makers[e.type]; if (!mk) continue;
      let y = groundY(e.x, e.z); if (y < -1e8) y = lastY; else lastY = y;
      G.optNow = !!e.opt; const ent = mk(e, y); if (ent) ents.push(ent);
    }
    G.optNow = false;
    scatterBelow(c);
    applyIrises();
  }
  function spawnHand(x, z) { const y = groundY(x, z); if (y < -1e8) return; ents.push(makers.handhole({ x, z, period: 3.0 }, y, true)); }

  function update(dt, rdt) {
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i]; if (e.update) e.update(dt, rdt);
      if (e.dead) { if (e.kill) e.kill(); ents.splice(i, 1); }
    }
  }
  // the parts of the dream that carry on whatever you are doing
  function ambient(rdt) {
    sky.update(rdt); ground.update(rdt); wall.update(rdt);
    made.k = lerp(made.k, made.on, damp(made.on ? 2.5 : 4, rdt)); U.gover.value = made.k < 0.004 ? 0 : made.k;
    if (made.old && !made.on && made.k < 0.01) { made.old.dispose(); made.old = null; }
    const t = G.time;
    for (const d of drifters) { d.g.rotation.x += d.spin.x * rdt; d.g.rotation.y += d.spin.y * rdt; d.g.rotation.z += d.spin.z * rdt; d.g.position.y = d.y + Math.sin(t * 0.3 + d.ph) * 2; }
    for (const f of floats) { if (!f.tex) continue; f.group.rotation.y = ctx.camYaw(); f.group.position.y = f.y + Math.sin(t * 0.25 + f.ph) * 2.5; f.mesh.rotation.z = Math.sin(t * 0.2 + f.ph) * 0.1; }
    for (const e of skyEyes) e.lookAt(ball.p);
    if (arm) arm.rotation.y = t * 0.08;
  }
  function threat() {
    let best = 100, h = null;
    for (const z of hazards) { if (!z.on) continue; const dx = z.x - ball.p.x, dz = z.z - ball.p.z, d = dx * dx + dz * dz; if (d < best) { best = d; h = z; } }
    return h ? _t.set(h.x, h.y, h.z) : null;
  }
  function onDepth(d, quiet) {
    if (!M) return;
    sky.set('sky', draw.sky(), { repeat: true, mirror: true, nomip: true });
    ground.set('ground', draw.ground(), { repeat: true, mirror: true, aniso: true });
    wall.set('swatch', draw.swatch(), { repeat: true, mirror: true, aniso: true });
    void quiet;
  }
  function onOver() {
    pin('over', 'overCard', 'wake', 'left:6vw;top:50%;transform:translateY(-50%) rotate(-7deg);');
    const el = $('over'); if (!el || !M || !draw.ceiling) return;
    const e = draw.ceiling(); if (!e) return;
    el.style.backgroundImage = 'linear-gradient(180deg, rgba(13,2,33,.74) 0%, rgba(60,12,110,.46) 44%, rgba(255,46,151,.4) 78%, rgba(255,176,31,.5) 100%), url("' + url('ui', e.f) + '")';
    el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center';
  }

  return {
    load: loadCourse, clear, update, ambient, threat, onDepth, onOver, spawnHand, applyIrises,
    makeCut, killCut, loadTex: load, url, madeOf, unmade, madeFree, standGeo, boardMat, posters, draw, M, men,
    ents, hazards, drifters, floats, sky, ground, wall, made,
    get goal() { return goal; }, get moon() { return moon; }, get spawn() { return spawn; }, get level() { return level; },
    addMakers(m) { Object.assign(makers, m); },
    // the same toolbox, for toys.js
    kit: { live, near, dist, foot, loud, vol, sfxAt, thump, thud, ding, slap, hazard, pop, glow, bag, load, shadowMat, dangerMat, holeRingGeo, ringGeo, get level() { return level; } },
  };
}
