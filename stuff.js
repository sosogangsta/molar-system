// stuff.js — everything that was painted or modelled for the dream and now has to be put somewhere:
// painted skies and grounds, sticker cut-outs, dinner plates, posters, irises, card art,
// and two hundred objects that should not exist.
export function buildStuff(ctx) {
  const {
    THREE, R, scene, camera, renderer, G, player, fever, scenery, skyMat, planetU, bakeEnvironment, flatCircle,
    moon, flowers, skyEyes, skyThings, clocks, A, loadGLB, burst, popup, addScore, hurt, killClock, getShadow, freeShadow, putShadow, C,
  } = ctx;
  const { rand, pick, clamp, lerp, damp, V, randDir, anyTangent, arcDist, tangentToward, moveAlong, orient, place, easeOut, easeOutBack } = ctx.h;
  const $ = (id) => document.getElementById(id);
  const _a = V(), _b = V();
  const Y = V(0, 1, 0);
  const url = (cat, f) => './assets/gfx/' + cat + '/' + f;
  const loud = () => A.ctx && !G.attract;
  const live = () => G.mode === 'play' || G.attract;

  let M = null;     // the manifest of paintings
  let men = null;   // the menagerie: [{ title, short, node }]
  const N = { stand: 12, float: 8, plate: 9, decor: 22, drift: 12 };

  // draw from a list without repeats until it runs out
  function bag(list) { let pool = []; return () => { if (!pool.length) pool = list.slice().sort(() => Math.random() - 0.5); return pool.pop(); }; }
  let draw = null;

  // ============================================================ textures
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
  function thump(v = 1) { if (!loud()) return; A.tone(96, { dur: 0.22, vol: 0.3 * v, slide: -50 }); A.noise({ dur: 0.12, vol: 0.2 * v, freq: 260, type: 'lowpass' }); }
  function ding(deg = 3) { if (!loud()) return; A.tone(A.nf(deg, 1), { type: 'triangle', dur: 0.35, vol: 0.13, wet: true }); A.tone(A.nf(deg + 4, 1), { type: 'triangle', dur: 0.45, vol: 0.09, when: 0.06, wet: true }); }
  function slap() { if (!loud()) return; A.noise({ dur: 0.09, vol: 0.22, freq: 900, q: 0.7 }); A.tone(150, { dur: 0.12, vol: 0.16, slide: -60 }); }

  // ============================================================ painted sky, painted ground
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
  const ground = fader((t) => { planetU.gtex.value = t; }, (k) => { planetU.gmix.value = k; }, 0.5);
  const newSky = () => { if (M) sky.set('sky', draw.sky(), { repeat: true, mirror: true, nomip: true }); };
  const newGround = () => { if (M) ground.set('ground', draw.ground(), { repeat: true, mirror: true, aniso: true }); };

  // ============================================================ sticker cut-outs (green screen, white outline)
  const standGeo = new THREE.PlaneGeometry(1, 1); standGeo.translate(0, 0.5, 0);
  const floatGeo = new THREE.PlaneGeometry(1, 1);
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
    const c = { e, h, w: h * e.a, tex: null, dead: false, pop: 0, group: new THREE.Group(), dir: V(0, 1, 0) };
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

  function freeDir(list, minPlayer, minOther) {
    let d = randDir();
    for (let i = 0; i < 24; i++) {
      let ok = arcDist(d, player.p) > minPlayer;
      if (ok) for (const o of list) if (arcDist(o.dir, d) < minOther) { ok = false; break; }
      if (ok) break; d = randDir();
    }
    return d;
  }

  // ---------- standees: cardboard things by the roadside. roll into one and it falls over.
  const stands = [];
  function addStand() {
    const s = makeCut(draw.stand(), standGeo, rand(4.2, 7.4));
    s.dir = freeDir(stands, 9, 6); s.state = 0; s.t = 0; s.seen = false;
    stands.push(s);
  }
  function updateStands(dt, rdt) {
    for (const s of stands) {
      if (!s.tex) continue;
      s.pop = Math.min(1, s.pop + rdt * 2.2); const k = Math.max(0.001, easeOutBack(s.pop));
      s.mesh.scale.set(s.w * k, s.h * k, 1);
      let lift = -0.05 * s.h;
      if (s.state === 0) {
        _a.copy(camera.position).sub(s.group.position); orient(s.group, s.dir, _a);
        if (live() && s.pop >= 1 && player.y < 2.6 && arcDist(s.dir, player.p) < 1.1 + s.w * 0.22) {
          s.state = 1; s.t = 0; orient(s.group, s.dir, tangentToward(s.dir, player.p, _a)); slap();
          _a.copy(s.dir).multiplyScalar(R + s.h * 0.6);
          if (!s.seen) { s.seen = true; const v = addScore(10); popup(s.e.t + ' +' + v, _a, 'gold'); }
        }
      } else {
        s.t += dt;
        if (s.state === 1) {
          const u = clamp(s.t / 0.32, 0, 1); s.mesh.rotation.x = -(Math.PI / 2 - 0.03) * u * u; lift = lerp(lift, 0.14, u);
          if (u >= 1) { s.state = 2; s.t = 0; thump(0.6); _a.copy(s.dir).multiplyScalar(R + 0.4); burst(_a, 10, 6, C.CREAM, 0.5, 0.5, 12); }
        } else if (s.state === 2) {
          lift = 0.14;
          if (s.t > 6 && arcDist(s.dir, player.p) > 7) { s.state = 3; s.t = 0; }
        } else {
          const u = clamp(s.t / 0.5, 0, 1); s.mesh.rotation.x = -(Math.PI / 2 - 0.03) * (1 - easeOutBack(u)); lift = lerp(0.14, lift, u);
          if (u >= 1) { s.state = 0; s.mesh.rotation.x = 0; }
        }
      }
      place(s.group, s.dir, lift);
    }
  }

  // ---------- floaters: stickers on the sky
  const floats = [];
  function addFloat() {
    const f = makeCut(draw.float(), floatGeo, rand(13, 27));
    f.axis = randDir(); f.speed = rand(0.015, 0.05) * (Math.random() < 0.5 ? -1 : 1); f.roll = rand(-0.3, 0.3); f.ph = rand(6.28);
    f.base = anyTangent(f.axis).applyAxisAngle(f.axis, rand(6.28)).multiplyScalar(rand(64, 118));
    floats.push(f);
  }
  function updateFloats(rdt) {
    for (const f of floats) {
      if (!f.tex) continue;
      f.pop = Math.min(1, f.pop + rdt * 0.8); const k = Math.max(0.001, easeOut(f.pop));
      f.mesh.scale.set(f.w * k, f.h * k, 1);
      f.group.position.copy(f.base).applyAxisAngle(f.axis, G.time * f.speed);
      f.group.quaternion.copy(camera.quaternion); f.group.rotateZ(f.roll + Math.sin(G.time * 0.3 + f.ph) * 0.09);
    }
  }

  // ---------- plates: things served on the ground. roll over one for a little sleep.
  const plates = [];
  function addPlate(delay = 0) {
    const e = draw.plate();
    const p = { e, dir: freeDir(plates, 7, 5), r: rand(1.9, 2.8), spin: rand(-0.5, 0.5), ang: rand(6.28), k: 0, wait: delay, state: 0, tex: null, dead: false };
    p.mat = new THREE.MeshBasicMaterial({ color: 0xd9d9d9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    p.mesh = new THREE.Mesh(flatCircle, p.mat); p.mesh.visible = false; p.mesh.renderOrder = 1; scene.add(p.mesh);
    load(url('plate', e.f), { aniso: true }).then((t) => { if (!t) return; if (p.dead) { t.dispose(); return; } p.tex = t; p.mat.map = t; p.mat.needsUpdate = true; });
    plates.push(p);
  }
  function killPlate(p) { p.dead = true; scene.remove(p.mesh); p.mat.dispose(); if (p.tex) p.tex.dispose(); }
  function updatePlates(dt, rdt) {
    for (let i = plates.length - 1; i >= 0; i--) {
      const p = plates[i];
      if (!p.tex) continue;
      if (p.wait > 0) { p.wait -= dt; continue; }
      p.mesh.visible = true;
      if (p.state === 0) {
        p.k = Math.min(1, p.k + rdt * 2);
        if (G.mode === 'play' && p.k >= 1 && player.y < 0.7 && arcDist(p.dir, player.p) < p.r * 0.85) {
          p.state = 1; p.spin = 14; G.sleep = Math.min(100, G.sleep + 3); ding(2 + ((Math.random() * 4) | 0));
          _a.copy(p.dir).multiplyScalar(R + 1.6); popup(p.e.t + ' · +3 SLEEP', _a, 'teal'); burst(_a, 10, 6, C.TEAL, 0.45, 0.5);
        }
      } else {
        p.k -= rdt * 2.2;
        if (p.k <= 0) { killPlate(p); plates.splice(i, 1); addPlate(rand(5, 11)); continue; }
      }
      p.ang += p.spin * rdt;
      p.mesh.position.copy(p.dir).multiplyScalar(R + 0.08);
      p.mesh.quaternion.setFromUnitVectors(Y, p.dir); p.mesh.rotateY(p.ang);
      p.mesh.scale.setScalar(p.r * Math.max(0.001, p.state ? p.k : easeOutBack(p.k)));
    }
  }

  // ============================================================ the menagerie: 200 objects, underfoot and overhead
  const decor = [];
  function addDecor() {
    const o = draw.odd(); const size = rand(2.1, 4.4);
    const d = { o, size, dir: freeDir(decor, 8, 4.5), hd: V(), y: 0, vy: 0, air: false, sq: 0, seen: false, pop: 0, speed: 0, axis: V(1, 0, 0), yaw: rand(6.28) };
    anyTangent(d.dir, d.hd).applyAxisAngle(d.dir, rand(6.28));
    d.m = fever.unitOf(o.node); d.spin = new THREE.Group(); d.spin.add(d.m); d.m.position.y = -0.5; d.spin.position.y = 0.5;   // spins about its middle
    d.body = new THREE.Group(); d.body.add(d.spin); d.holder = new THREE.Group(); d.holder.add(d.body);
    d.spin.rotation.y = d.yaw; d.sh = getShadow(size * 0.42);
    scene.add(d.holder); decor.push(d);
  }
  function killDecor(d) { scene.remove(d.holder); freeShadow(d.sh); }
  function updateDecor(dt, rdt) {
    for (const d of decor) {
      d.pop = Math.min(1, d.pop + rdt * 2.4); d.sq = Math.max(0, d.sq - dt * 4);
      const k = d.size * Math.max(0.001, easeOutBack(d.pop));
      if (!d.air) {
        if (live() && d.pop >= 1 && player.y < d.size * 0.7 && arcDist(d.dir, player.p) < 1.15 + d.size * 0.27) {
          // punted
          d.air = true; d.vy = rand(11, 15); d.speed = player.speed * rand(1.15, 1.6);
          d.hd.copy(player.h).applyAxisAngle(player.p, rand(-0.5, 0.5)); d.hd.addScaledVector(d.dir, -d.hd.dot(d.dir)).normalize();
          d.axis.set(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize(); thump(0.8);
          if (!d.seen) { d.seen = true; const v = addScore(5); _a.copy(d.dir).multiplyScalar(R + d.size + 1); popup(d.o.title + ' +' + v, _a, 'gold'); }
        }
      } else {
        moveAlong(d.dir, d.hd, d.speed * dt); d.vy -= 30 * dt; d.y += d.vy * dt; d.spin.rotateOnAxis(d.axis, 8 * dt);
        for (const c of clocks) {
          if (d.y < 3.5 && arcDist(c.dir, d.dir) < 1.3 + d.size * 0.3) {
            killClock(c, true); G.snoozed++; const v = addScore(40); _a.copy(c.dir).multiplyScalar(R + 3); popup('BOWLED +' + v, _a, 'teal'); ding(6); break;
          }
        }
        if (d.y <= 0) {
          d.y = 0; d.air = false; d.sq = 1; d.spin.rotation.set(0, d.yaw, 0);
          _a.copy(d.dir).multiplyScalar(R + 0.4); burst(_a, 9, 6, C.CREAM, 0.5, 0.5, 14);
          const dP = arcDist(d.dir, player.p); if (dP < 22) thump(0.5 * (1 - dP / 22));
        }
      }
      d.body.scale.set(k * (1 + 0.22 * d.sq), k * (1 - 0.28 * d.sq), k * (1 + 0.22 * d.sq));
      place(d.holder, d.dir, d.y); orient(d.holder, d.dir, d.hd);
      putShadow(d.sh, d.dir, Math.max(0.3, 1 - d.y * 0.06) * Math.min(1, d.pop));
    }
  }
  function addDrifter() {
    const o = draw.odd(); const obj = fever.unitOf(o.node); obj.scale.setScalar(rand(8, 22));
    const axis = randDir(); const base = anyTangent(axis).applyAxisAngle(axis, rand(6.28)).multiplyScalar(rand(68, 140));
    obj.rotation.set(rand(6.28), rand(6.28), rand(6.28)); scene.add(obj);
    skyThings.push({ obj, axis, base, speed: rand(0.02, 0.07) * (Math.random() < 0.5 ? -1 : 1), spin: V(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)), odd: true });
  }
  function clearDrifters(frac = 1) {
    for (let i = skyThings.length - 1; i >= 0; i--) if (skyThings[i].odd && Math.random() < frac) { scene.remove(skyThings[i].obj); skyThings.splice(i, 1); }
  }

  // ============================================================ irises
  const irisMats = [];
  function eyeIris(eye, mat) { const m = eye && eye.getObjectByName('iris'); if (m && mat) m.material = mat; }
  function applyIrises() {
    if (!irisMats.length) return;
    eyeIris(player.eye, pick(irisMats));
    const mm = pick(irisMats); for (const e of moon.eyes) eyeIris(e, mm);
    for (const f of flowers) eyeIris(f.eye, pick(irisMats));
    for (const e of skyEyes) eyeIris(e, pick(irisMats));
  }

  // ============================================================ populate / re-roll
  function fill() {
    if (M) {
      while (stands.length < N.stand) addStand();
      while (floats.length < N.float) addFloat();
      while (plates.length < N.plate) addPlate();
    }
    if (men) {
      while (decor.length < N.decor) addDecor();
      let n = 0; for (const s of skyThings) if (s.odd) n++;
      for (; n < N.drift; n++) addDrifter();
    }
  }
  function cull(list, kill, frac) { for (let i = list.length - 1; i >= 0; i--) if (Math.random() < frac) { kill(list[i]); list.splice(i, 1); } }
  function reroll(frac) {
    cull(stands, killCut, frac); cull(floats, killCut, frac); cull(plates, killPlate, frac); cull(decor, killDecor, frac); clearDrifters(frac);
    fill();
  }

  // ============================================================ symptoms that needed pictures
  // --- posters: commercial break
  const posters = [];
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xe9e4f0, side: THREE.DoubleSide });
  fever.register('adverts', {
    title: 'A WORD FROM OUR SPONSORS', sub: 'DO NOT BUY ANYTHING', min: 37.4, dur: [14, 18], ok: () => posters.length > 1,
    start(s) { s.d.list = []; s.d.next = 0.5; },
    update(s, dt) {
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 3.4) {
        d.next = rand(0.7, 1.25) / (1 + fever.hot() * 0.12);
        const p = pick(posters); const h = rand(4.4, 5.6), w = h * p.e.a;
        const holder = new THREE.Group(); const back = new THREE.Mesh(standGeo, boardMat); back.scale.set(w + 0.3, h + 0.3, 1); back.position.set(0, -0.15, -0.03);
        const face = new THREE.Mesh(standGeo, p.mat); face.scale.set(w, h, 1); const tilt = new THREE.Group(); tilt.add(back, face); holder.add(tilt); scene.add(holder);
        const dir = Math.random() < 0.3 ? fever.aheadPt(player.speed * 1.5, 0.08) : fever.aheadPt(rand(13, 26), 0.8);
        d.list.push({ dir, holder, tilt, w, h, t: 0, ph: rand(6.28), hit: false });
      }
      for (let i = d.list.length - 1; i >= 0; i--) {
        const o = d.list[i]; o.t += dt;
        const up = clamp(o.t / 0.45, 0, 1), out = clamp((6.5 - o.t) / 0.4, 0, 1);
        place(o.holder, o.dir, 0.1 - o.h * 1.1 * (1 - easeOut(up)) - o.h * 1.1 * (1 - out));
        if (!o.hit) orient(o.holder, o.dir, tangentToward(o.dir, player.p, _a));
        o.tilt.rotation.z = Math.sin(s.t * 2.2 + o.ph) * 0.03;
        if (!o.hit && up >= 1 && out >= 1 && player.y < o.h * 0.75 && arcDist(o.dir, player.p) < 0.95 + o.w * 0.3) {
          o.hit = true; o.t = Math.max(o.t, 5.9); if (hurt(10, pick(['SOLD', 'BOUGHT IT', 'ACT NOW', 'NO REFUNDS']), 0.3)) slap();
        }
        if (o.hit) o.tilt.rotation.x = Math.max(-1.45, o.tilt.rotation.x - dt * 6);
        if (o.t > 6.5) { scene.remove(o.holder); d.list.splice(i, 1); }
      }
    },
    end(s) { for (const o of s.d.list) scene.remove(o.holder); s.d.list.length = 0; },
  });

  // --- faces: you have an audience
  fever.register('audience', {
    aura: true, title: 'YOU HAVE AN AUDIENCE', min: 37.5, dur: [12, 15], ok: () => !!M,
    start(s) {
      const d = s.d; d.list = []; const n = 6;
      for (let i = 0; i < n; i++) {
        const c = makeCut(draw.face(), standGeo, rand(15, 21));
        c.ang = (i / n) * 6.283 + rand(-0.3, 0.3) + 0.4; c.dist = rand(14, 19); c.ph = rand(6.28); d.list.push(c);
      }
    },
    update(s) {
      const k = easeOut(clamp(s.t / 1.5, 0, 1)) * clamp((s.dur - s.t) / 0.9, 0, 1);
      for (const c of s.d.list) {
        if (!c.tex) continue;
        _b.copy(player.h).applyAxisAngle(player.p, c.ang); c.dir.copy(player.p); moveAlong(c.dir, _b, c.dist);
        place(c.group, c.dir, -c.h * 1.05 * (1 - k) - c.h * 0.06 + Math.sin(s.t * 1.3 + c.ph) * 0.6);
        orient(c.group, c.dir, tangentToward(c.dir, player.p, _a));
        c.mesh.rotation.z = Math.sin(s.t * 0.9 + c.ph) * 0.06;
      }
    },
    end(s) { for (const c of s.d.list) killCut(c); s.d.list.length = 0; },
  });

  // --- swatches: everything is made of something else
  const made = { on: 0, k: 0, old: null };
  const sceneryMats = () => { const m = scenery.mats; return [m.chrome, m.goldChrome, ...m.glossy, m.striped, m.checked, m.marbled]; };
  fever.register('madeof', {
    aura: true, title: (s) => 'EVERYTHING IS MADE OF ' + s.d.e.t, min: 37.8, dur: [10, 14], ok: () => !!M && !made.old,
    pre(s) { s.d.e = M ? draw.swatch() : { t: 'SOUP', f: '' }; },
    start(s) {
      const d = s.d; if (!d.e.f) return;
      load(url('swatch', d.e.f), { repeat: true, mirror: true, aniso: true }).then((t) => {
        if (!t) return; if (d.done) { t.dispose(); return; }
        d.tex = t; planetU.stex.value = t; made.on = 1;
        for (const m of sceneryMats()) { m.userData.map0 = m.map; m.userData.col0 = m.color.getHex(); m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
      });
    },
    end(s) {
      const d = s.d; d.done = true; made.on = 0; if (!d.tex) return;
      for (const m of sceneryMats()) { m.map = m.userData.map0 || null; m.color.setHex(m.userData.col0); m.needsUpdate = true; }
      made.old = d.tex;
    },
  });

  // --- the wallpaper that comes in is now a real wallpaper
  fever.register('wallpaper', {
    aura: true, title: 'THE WALLPAPER IS COMING IN', min: 38, dur: [10, 13],
    start(s) {
      if (!M) return; const d = s.d;
      load(url('swatch', draw.swatch().f), { repeat: true }).then((t) => { if (!t) return; if (d.done) { t.dispose(); return; } d.tex = t; fever.setOverlay(t); });
    },
    update() { fever.T.over = 0.8; },
    end(s) { s.d.done = true; fever.resetOverlay(); if (s.d.tex) s.d.tex.dispose(); },
  });

  // ============================================================ loading
  const ready = fetch('./assets/gfx/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => {
    if (!m) return null;
    M = m;
    const cut = (k) => m.cutout.filter((c) => c.k === k);
    draw = { ...(draw || {}), sky: bag(m.sky), ground: bag(m.ground), swatch: bag(m.swatch), plate: bag(m.plate), stand: bag(cut('stand')), float: bag(cut('float')), face: bag(cut('face')), ceiling: bag(m.ui.filter((u) => u.k === 'ceiling')) };
    for (const c of m.card) fever.cardArt[c.k] = url('card', c.f);
    if (innerWidth > 900) pin('title', 'titleCard', 'sleep', 'right:5vw;top:50%;transform:translateY(-56%) rotate(6deg);');
    // a handful of posters and irises are enough at any one time
    const pd = bag(m.poster);
    for (let i = 0; i < 7; i++) { const e = pd(); load(url('poster', e.f), { aniso: true }).then((t) => { if (t) posters.push({ e, mat: new THREE.MeshBasicMaterial({ map: t, color: 0xd6d6d6, side: THREE.DoubleSide }) }); }); }
    const base = player.eye.getObjectByName('iris');
    const id = bag(m.iris);
    if (base) Promise.all(Array.from({ length: 9 }, () => load(url('iris', id().f)))).then((list) => {
      for (const t of list) { if (!t) continue; t.flipY = false; t.needsUpdate = true; const mat = base.material.clone(); mat.map = t; irisMats.push(mat); }
      applyIrises();
    });
    newSky(); newGround(); fill();
    return m;
  });

  if (loadGLB) loadGLB('./assets/models/menagerie.glb').then((g) => Promise.all([g, fetch('./assets/models/menagerie.json').then((r) => r.json())])).then(([g, list]) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return; const m = o.material; if (m.userData.odd) return; m.userData.odd = true;
      if (/steel|gold/.test(m.name)) { m.metalness = 1; m.roughness = 0.2; } else m.roughness = Math.min(m.roughness, 0.36);
    });
    const out = [];
    for (const e of list) {
      const node = g.scene.getObjectByName(e.node); if (!node) continue;
      node.position.set(0, 0, 0);
      const short = e.title.replace(/^(A|AN|THE)\s+/, '');
      out.push({ title: e.title, short, node });
      const size = rand(3, 4.5);
      fever.addThing(short, () => fever.unitOf(node), { size });
    }
    men = out; draw = { ...(draw || {}), odd: bag(out) };
    fill();
  }).catch((err) => console.warn('the menagerie stayed in its box:', err));

  // ============================================================ hooks
  function update(dt, rdt) {
    sky.update(rdt); ground.update(rdt);
    made.k = lerp(made.k, made.on, damp(made.on ? 2.5 : 4, rdt)); planetU.gover.value = made.k < 0.004 ? 0 : made.k;
    if (made.old && !made.on && made.k < 0.01) { planetU.stex.value = planetU.marble.value; made.old.dispose(); made.old = null; }
    updateStands(dt, rdt); updateFloats(rdt); updatePlates(dt, rdt); updateDecor(dt, rdt);
  }
  function reset(attract) {
    for (const s of stands) { s.dir = freeDir([], 9, 0); s.state = 0; s.t = 0; s.mesh.rotation.x = 0; s.seen = false; s.pop = 0; }
    for (const d of decor) { d.dir = freeDir([], 8, 0); d.y = 0; d.vy = 0; d.air = false; d.seen = false; d.pop = 0; d.spin.rotation.set(0, d.yaw, 0); anyTangent(d.dir, d.hd).applyAxisAngle(d.dir, rand(6.28)); }
    for (const p of plates) { if (p.state) continue; p.dir = freeDir([], 7, 0); p.k = 0; }
    if (!attract) { reroll(0.34); newSky(); newGround(); applyIrises(); }
  }
  function onDepth() { newSky(); newGround(); reroll(0.4); }
  // a tarot card pinned to a screen
  function pin(screen, id, key, css) {
    const host = $(screen); if (!host || document.getElementById(id) || !fever.cardArt[key]) return;
    const d = document.createElement('div'); d.id = id;
    d.style.cssText = 'position:absolute;width:clamp(120px,13vw,190px);aspect-ratio:2/3;border:4px solid #fff;border-radius:10px;background:#0d0221 center/cover;box-shadow:0 14px 40px rgba(13,2,33,.7);pointer-events:none;' + css;
    d.style.backgroundImage = 'url("' + fever.cardArt[key] + '")';
    host.appendChild(d);
  }
  function onOver() {
    pin('over', 'overCard', 'wake', 'left:6vw;top:50%;transform:translateY(-50%) rotate(-7deg);');
    const el = $('over'); if (!el || !M || !draw.ceiling) return;
    const e = draw.ceiling(); if (!e) return;
    el.style.backgroundImage = 'linear-gradient(180deg, rgba(13,2,33,.74) 0%, rgba(60,12,110,.46) 44%, rgba(255,46,151,.4) 78%, rgba(255,176,31,.5) 100%), url("' + url('ui', e.f) + '")';
    el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center';
  }

  return {
    ready, url, update, reset, onDepth, onOver, reroll, newSky, newGround, applyIrises,
    get M() { return M; }, get men() { return men; },
    stands, floats, plates, decor, posters, sky, ground, made,
  };
}
