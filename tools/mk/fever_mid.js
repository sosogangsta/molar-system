
  // ============================================================ symptoms
  register('rain', {
    title: 'THE DENTIST IS EMPTYING HIS POCKETS', sub: 'MIND YOUR HEAD', min: 37, dur: [12, 16],
    start(s) { s.d.drops = []; s.d.next = 0.7; },
    update(s, dt) {
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 1.6) {
        d.next = rand(0.4, 0.85) / (1 + hot() * 0.2);
        if (aheadPt(Math.random() < 0.4 ? rand(4, 9) : rand(-6, 26), rand(-5, 5), P)) {
          const m = unit('tooth'); const sz = rand(3.4, 5); m.scale.setScalar(sz); m.rotation.y = rand(6.28); scene.add(m);
          d.drops.push({ x: P.x, y: P.y, z: P.z, t: 0, m, sz, mark: mark(P.x, P.y, P.z, 0.4), landed: false, spin: rand(-3, 3) });
        }
      }
      for (let i = d.drops.length - 1; i >= 0; i--) {
        const o = d.drops[i]; o.t += dt;
        if (!o.landed) {
          const k = clamp(o.t / 1.25, 0, 1);
          o.m.position.set(o.x, o.y + 46 * (1 - k * k), o.z); o.m.rotation.y += o.spin * dt; o.mark.scale.setScalar(0.4 + 2.3 * k);
          if (k >= 1) {
            o.landed = true; o.t = 0; scene.remove(o.mark);
            _a.set(o.x, o.y + 0.5, o.z); burst(_a, 16, 9, C.WHITE, 0.6, 0.6, 20);
            const dP = Math.hypot(ball.p.x - o.x, ball.p.z - o.z);
            if (dP < 22) { G.shake = Math.max(G.shake, 0.6 * (1 - dP / 22)); thud(1 - dP / 22); }
            if (dP < 2.8 && ball.p.y - o.y < 4.5) hurt(10, 'BONK', 0.3, ball.p.x - o.x, ball.p.z - o.z);
            // a broken molar is still teeth
            const n = 1 + (Math.random() < 0.5 ? 1 : 0);
            for (let j = 0; j < n; j++) { const k2 = addPickup(o.x, o.z, false, true); if (k2) { const a = rand(6.28), v = rand(2, 5); k2.vx = Math.cos(a) * v; k2.vz = Math.sin(a) * v; k2.life = 9; } }
          }
        } else {
          const k = clamp(o.t / 0.35, 0, 1); o.m.scale.setScalar(Math.max(0.001, o.sz * (1 - k))); o.m.position.y = o.y - k * 1.5;
          if (k >= 1) { scene.remove(o.m); d.drops.splice(i, 1); }
        }
      }
    },
    end(s) { for (const o of s.d.drops) { scene.remove(o.m); scene.remove(o.mark); } s.d.drops.length = 0; },
  });

  register('ice', { title: 'THE FLOOR HAS BEEN WAXED', sub: 'STEER EARLY', min: 37.2, dur: [10, 13], group: 'feet', update() { F.fric = 0.07; } });

  register('floaty', {
    title: 'GRAVITY IS HAVING A LIE DOWN', sub: 'THE GOLD ONES FLOAT', min: 37, dur: [11, 14], group: 'grav',
    start(s) { s.d.next = 0; s.d.n = 0; },
    update(s, dt) {
      F.grav = 0.4; F.jump = 1.05; F.floatTeeth = true;
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && d.n < 12 && s.t < s.dur - 3) { d.next = 0.6; d.n++; if (aheadPt(rand(6, 24), rand(-3, 3), P)) addPickup(P.x, P.z, true, false, rand(2.6, 5.5)); }
    },
  });

  register('shrink', { title: 'YOU ARE THE SIZE OF A PEA', sub: '', min: 37.3, dur: [10, 13], group: 'size', update() { F.size = 0.55; F.cam = CAMS.small; } });
  register('grow', { title: 'YOU ARE TOO BIG FOR THIS DREAM', sub: 'BOWL THEM OVER', min: 37.6, dur: [9, 12], group: 'size', update() { F.size = 1.7; F.cam = CAMS.big; } });
  register('spill', { title: 'THE GLASS HAS GONE MISSING', sub: 'YOU ARE JUST AN EYE NOW', min: 38.3, dur: [9, 12], group: 'size', start() { shatter(); }, update() { F.naked = true; F.fragile = 1.6; } });

  register('stampede', {
    title: (s) => 'EVERY ' + s.d.kind.title + ' IS LATE FOR SOMETHING', sub: 'THEY ARE COMING DOWN BEHIND YOU', min: 37.5, dur: [11, 14], group: 'chase',
    pre(s) { s.d.kind = pick(things.filter((t) => t.herd)); },
    start(s) { s.d.list = []; s.d.next = 1.2; neigh(); },
    update(s, dt) {
      const d = s.d, c = ctx.course(); d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 4 && d.list.length < 9) {
        d.next = rand(0.5, 1.0);
        const m = d.kind.make(); const size = d.kind.size * rand(0.8, 1.1); m.scale.setScalar(size); scene.add(m);
        d.list.push({ m, size, s: Math.max(0, G.s - rand(30, 40)), lat: rand(-0.7, 0.7), v: rand(15, 19), ph: rand(6.28), y: ball.p.y,
          c: ctx.addCollider({ x: 0, z: 0, r: size * 0.3, top: 0, e: 0.6, hit: 0, vx: 0, vz: 0, off: true }) });
      }
      for (let i = d.list.length - 1; i >= 0; i--) {
        const o = d.list[i]; o.s += o.v * dt; c.pointAt(o.s, pt);
        const x = pt.x - pt.dz * o.lat * pt.hw, z = pt.z + pt.dx * o.lat * pt.hw, y = ctx.groundY(x, z); if (y > -1e8) o.y = y;
        const g = Math.sin(s.t * 9 + o.ph);
        o.m.position.set(x, o.y + Math.abs(g) * 0.7, z); o.m.rotation.set(g * 0.15, Math.atan2(pt.dx, pt.dz), 0);
        o.c.x = x; o.c.z = z; o.c.top = o.y + o.size * 0.8; o.c.vx = pt.dx * o.v; o.c.vz = pt.dz * o.v; o.c.off = false;
        if (o.c.hit > 0) { o.c.hit = 0; hurt(7, 'TRAMPLED', 0.3, pt.dx, pt.dz); }
        if (o.s > G.s + 46 || o.s >= c.length - 14) { scene.remove(o.m); ctx.removeCollider(o.c); d.list.splice(i, 1); }
      }
    },
    end(s) { for (const o of s.d.list) { scene.remove(o.m); ctx.removeCollider(o.c); } s.d.list.length = 0; },
  });

  register('hands', {
    title: 'YOUR HANDS HAVE FOUND YOU', sub: '', min: 37.6, dur: [11, 14],
    start(s) { s.d.next = 0.4; },
    update(s, dt) { s.d.next -= dt; if (s.d.next <= 0 && s.t < s.dur - 3) { s.d.next = rand(0.9, 1.5); if (aheadPt(rand(7, 22), rand(-4, 4), P)) ctx.spawnHand(P.x, P.z); } },
  });

  register('nightmare', {
    title: 'A NIGHT MARE', sub: 'DO NOT LET IT CATCH YOU', min: 38.2, dur: [12, 15], group: 'chase',
    start(s) {
      const d = s.d; d.m = unit('fever_horse'); d.m.scale.setScalar(6.5); d.m.traverse((o) => { if (o.isMesh) o.material = nightMat; }); scene.add(d.m);
      d.s = Math.max(0, G.s - 36); d.hit = false; d.y = ball.p.y; neigh();
    },
    update(s, dt) {
      const d = s.d, gap = G.s - d.s;
      d.s += (d.hit ? 4 : clamp(9.5 + hot() * 0.9 + (gap > 30 ? 8 : 0), 9, 17)) * dt; ctx.course().pointAt(d.s, pt);
      const y = ctx.groundY(pt.x, pt.z); if (y > -1e8) d.y = y;
      d.m.position.set(pt.x, d.y + Math.abs(Math.sin(s.t * 8)) * 0.9, pt.z); d.m.rotation.set(Math.sin(s.t * 8) * 0.12, Math.atan2(pt.dx, pt.dz), 0);
      if (Math.random() < 0.5) emit(d.m.position, rand(-1, 1), rand(1, 3), rand(-1, 1), C.PINK, 0.5, 0.6);
      if (!d.hit && near(pt.x, pt.z, 2.7) && Math.abs(ball.p.y - d.y) < 5) { d.hit = true; hurt(16, 'RIDDEN DOWN', 0.6, pt.dx, pt.dz); }
    },
    timeout(s) { if (!s.d.hit) { const v = addScore(150); popup('OUTRAN IT +' + v, above(4), 'gold'); } return true; },
    end(s) { scene.remove(s.d.m); },
  });

  const wordTex = {};
  function wordTexture(word, col) {
    const key = word + col; if (wordTex[key]) return wordTex[key];
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    let px = 176; g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = () => { g.font = `italic 900 ${px}px "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif`; };
    font(); while (g.measureText(word).width > 440 && px > 60) { px -= 10; font(); }
    g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = '#0d0221'; g.strokeText(word, 256, 134);
    g.fillStyle = col; g.fillText(word, 256, 134);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (wordTex[key] = t);
  }
  // the moon is hungry now, not later
  register('moondown', {
    title: 'THE MOON HAS COME TO COLLECT', sub: 'IT IS ROLLING DOWN BEHIND YOU', min: 38, dur: [12, 15], group: 'chase',
    start(s) {
      const d = s.d; d.m = lib.moon.clone(true); d.m.scale.setScalar(3.4); d.roll = new THREE.Group(); d.roll.add(d.m); scene.add(d.roll);
      d.s = Math.max(0, G.s - 40); d.y = ball.p.y; d.done = false; thud(1);
    },
    update(s, dt) {
      const d = s.d, gap = G.s - d.s;
      const v = d.done ? 20 : clamp(10 + hot() * 0.8 + (gap > 34 ? 9 : 0), 9, 18); d.s += v * dt; ctx.course().pointAt(d.s, pt);
      const y = ctx.groundY(pt.x, pt.z); if (y > -1e8) d.y = lerp(d.y, y, damp(8, dt));
      d.roll.position.set(pt.x, d.y + 3.4, pt.z);
      _b.set(pt.dz, 0, -pt.dx); d.roll.rotateOnWorldAxis(_b, (v * dt) / 3.4);
      if (Math.abs(gap) < 30) G.shake = Math.max(G.shake, 0.22 * (1 - Math.abs(gap) / 30));
      if (!d.done && near(pt.x, pt.z, 4.2) && Math.abs(ball.p.y - d.y - 2) < 6) {
        d.done = true; const n = ctx.eatChain();
        hurt(9, n ? 'IT ATE ' + n + ' TEETH' : 'ROLLED FLAT', 0, pt.dx, pt.dz); ball.squash = 1; thud(1);
      }
    },
    timeout(s) { if (!s.d.done) { const v = addScore(120); popup('TOO SLOW, MOON +' + v, above(4), 'gold'); } return true; },
    end(s) { scene.remove(s.d.roll); },
  });

  // A word from our sponsors: a proper commercial break. One product at a time is wheeled out BESIDE the road (far side, so it
  // never hides or blocks it) under two searchlights, and its free sample waits in a ring of light on the road in front of it.
  const adGlow = (o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.5), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const adRingGeo = new THREE.RingGeometry(1.25, 1.6, 40); adRingGeo.rotateX(-Math.PI / 2);
  const adBeamGeo = new THREE.CylinderGeometry(0.5, 0.12, 16, 10, 1, true); adBeamGeo.translate(0, 8, 0);
  const adRingMat = adGlow(0.75), adBeamMat = adGlow(0.13);
  // what each product actually does for you
  function adPerk(title, x, z) {
    const has = (...w) => w.some((k) => title.includes(k));
    const teeth = (n, gold) => { for (let i = 0; i < n; i++) { const k = addPickup(x, z, gold, true); if (k) { const a = i * 6.283 / n + rand(0.5), v = rand(2.5, 4.5); k.vx = Math.cos(a) * v; k.vz = Math.sin(a) * v; k.life = 10; } } };
    if (has('SLEEP')) { G.sleep = Math.min(100, G.sleep + 9); return '+9 SLEEP'; }
    if (has('POLISH')) { teeth(3, true); return '3 GOLD TEETH'; }
    if (has('TEETH', 'DENTURE')) { teeth(5, false); return '5 TEETH'; }
    if (has('EYE', 'INSURANCE', 'HANDS')) { ball.inv = Math.max(ball.inv, 5); return 'NOTHING CAN TOUCH YOU · 5 SECONDS'; }
    if (has('CLOCK', 'TIME')) { G.sleep = Math.min(100, G.sleep + 6); return '+6 SLEEP'; }
    return '+' + addScore(150 * G.depth).toLocaleString() + ' CASH BACK';
  }
  register('adverts', {
    title: 'A WORD FROM OUR SPONSORS', sub: 'ROLL THROUGH THE LIGHT FOR A FREE SAMPLE', min: 37.4, dur: [15, 18], ok: () => ctx.posters().length > 1,
    start(s) { s.d.list = []; s.d.next = 0.6; s.d.used = []; },
    update(s, dt) {
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 6 && !d.list.some((o) => !o.gone)) {
        d.next = 1.2;
        ctx.course().pointAt(G.s + 24, pt);
        const cx = pt.x + (G.shx || 0), cz = pt.z + (G.shz || 0), gy = ctx.groundY(cx, cz);
        if (gy > -1e8) {
          const yaw = ctx.camYaw(), sg = (-pt.dz) * -Math.sin(yaw) + pt.dx * -Math.cos(yaw) > 0 ? 1 : -1, l = (pt.hw + 5) * sg;
          const fresh = ctx.posters().filter((q) => !d.used.includes(q)), p = pick(fresh.length ? fresh : ctx.posters()); d.used.push(p);
          const h = 7.2, w = h * p.e.a;
          const g = new THREE.Group(); const back = new THREE.Mesh(ctx.standGeo, ctx.boardMat); back.scale.set(w + 0.4, h + 0.4, 1); back.position.set(0, -0.2, -0.05);
          const face = new THREE.Mesh(ctx.standGeo, p.mat); face.scale.set(w, h, 1); const tilt = new THREE.Group(); tilt.add(back, face);
          const b1 = new THREE.Mesh(adBeamGeo, adBeamMat), b2 = new THREE.Mesh(adBeamGeo, adBeamMat); b1.position.x = -w * 0.62; b2.position.x = w * 0.62;
          g.add(tilt, b1, b2); scene.add(g);
          const ring = new THREE.Mesh(adRingGeo, adRingMat), beam = new THREE.Mesh(adBeamGeo, adBeamMat); ring.position.set(cx, gy + 0.12, cz); beam.position.set(cx, gy, cz); beam.scale.set(0.5, 0.6, 0.5); scene.add(ring, beam);
          d.list.push({ x: cx - pt.dz * l, y: gy, z: cz + pt.dx * l, sx: cx, sz: cz, s0: G.s + 24, g, tilt, b1, b2, ring, beam, w, h, t: 0, out: 0, gone: false, got: false, name: p.e.t, ph: rand(6.28) });
          if (G.mode === 'play') { _a.set(cx - pt.dz * l, gy + h + 1.5, cz + pt.dx * l); popup(p.e.t, _a, 'gold'); }
          if (A.ctx && !G.attract) [0, 4, 7].forEach((n, i) => A.tone(A.nf(n, 1), { type: 'triangle', dur: 0.3, vol: 0.09, when: i * 0.09, wet: true }));
        }
      }
      for (let i = d.list.length - 1; i >= 0; i--) {
        const o = d.list[i]; o.t += dt;
        if (!o.gone && !o.got && near(o.sx, o.sz, 2.5) && Math.abs(ball.p.y - o.y) < 4) {
          o.got = true; o.gone = true; o.hop = 0.5;
          const what = adPerk(o.name, o.sx, o.sz);
          if (G.mode === 'play') popup(o.name + ' · ' + what, above(3.2), 'gold');
          _a.set(o.sx, o.y + 1, o.sz); burst(_a, 22, 10, C.GOLD, 0.6, 0.7); G.pulse = Math.max(G.pulse, 0.4);
          if (A.ctx && !G.attract) [4, 7, 11, 14].forEach((n, k) => A.tone(A.nf(n, 1), { type: 'triangle', dur: 0.4, vol: 0.1, when: k * 0.06, wet: true }));
        }
        if (!o.gone && (G.s > o.s0 + 12 || o.t > 11 || s.t > s.dur - 1.2)) o.gone = true;      // you rolled past, or the break is over
        if (o.gone) o.out += dt;
        const up = easeOut(clamp(o.t / 0.5, 0, 1)), dn = clamp((o.out - (o.got ? 0.9 : 0)) / 0.45, 0, 1), k = up * (1 - dn);
        o.hop = Math.max(0, (o.hop || 0) - dt);
        o.g.position.set(o.x, o.y + 0.1 - o.h * 1.15 * (1 - k) + Math.sin(o.hop * 12.6) * o.hop * 1.6, o.z); o.g.rotation.y = ctx.camYaw();
        o.tilt.rotation.z = Math.sin(s.t * 2.2 + o.ph) * 0.03;
        o.b1.rotation.z = 0.35 + Math.sin(s.t * 1.7 + o.ph) * 0.3; o.b2.rotation.z = -0.35 + Math.sin(s.t * 1.3 + o.ph) * 0.3; o.b1.visible = o.b2.visible = k > 0.5;
        const live = !o.gone; o.ring.visible = o.beam.visible = live; if (live) { const q = 1 + 0.12 * Math.sin(o.t * 5); o.ring.scale.set(q, 1, q); }
        if (dn >= 1) { scene.remove(o.g, o.ring, o.beam); d.list.splice(i, 1); d.next = Math.max(d.next, 0.4); }
      }
    },
    end(s) { for (const o of s.d.list) scene.remove(o.g, o.ring, o.beam); s.d.list.length = 0; },
  });

  register('breathe', {
    title: 'THE FLOOR IS BREATHING', sub: '', min: 37.3, dur: [11, 14], group: 'floor',
    update(s) { F.wave = 0.85 * clamp(s.t / 1.5, 0, 1) * clamp((s.dur - s.t) / 1.5, 0, 1); },
  });
  register('tilt', {
    title: 'SOMEONE IS CARRYING THE TABLE', sub: 'LEAN AGAINST IT', min: 37.8, dur: [10, 13], group: 'floor',
    start(s) { s.d.a0 = rand(6.28); },
    update(s) { const k = clamp(s.t / 1.5, 0, 1) * clamp((s.dur - s.t) / 1.2, 0, 1), a = s.t * 0.55 + s.d.a0; F.tiltX = Math.cos(a) * 9 * k; F.tiltZ = Math.sin(a) * 9 * k; F.roll += Math.sin(a + 0.8) * 0.03 * k; },
  });
  register('reverse', { title: 'YOUR HANDS ARE NOT YOURS', sub: 'EVERYTHING IS BACKWARDS', min: 39, dur: [7, 9], group: 'ctrl', update(s) { if (s.t > 1.8) F.ctrl = -1; } });
  register('dark', { title: 'SOMEONE TURNED THE DREAM DOWN', sub: '', min: 38, dur: [9, 12], update(s) { F.dark = clamp(s.t / 1.2, 0, 1) * clamp((s.dur - s.t) / 1.2, 0, 1); } });

  // ---------- auras: nothing attacks you, you simply cannot trust your eye ----------
  register('double', { aura: true, title: 'DOUBLE VISION', min: 37.3, dur: [9, 13], update() { T.dbl = 0.4; } });
  register('pixel', { aura: true, title: 'A LOW RESOLUTION DREAM', min: 38.2, dur: [5, 7], group: 'res', ok: () => Math.random() < 0.2, update() { T.pix = 0.5; } });      // rare, brief and milder: it reads as the picture breaking
  // (FOUR COLOURS ONLY is gone: the posterised picture was not liked.) A datamosh instead: see mosh.js
  register('mosh', { aura: true, title: 'THE DREAM FORGOT TO REDRAW', min: 37.6, dur: [5, 7], group: 'res', update() { G.moshT = 0.25; } });
  register('hue', { aura: true, title: 'THE COLOURS HAVE BEEN SHUFFLED', min: 37.6, dur: [9, 12], group: 'col', update(s) { T.hue = 2.1 + Math.sin(s.t * 0.8) * 0.9; } });
  register('negative', { aura: true, title: 'A PHOTOGRAPHIC NEGATIVE', min: 38.2, dur: [6, 8], group: 'col', update() { T.inv = 1; } });
  // the picture turns over like a playing card; the game steers by what you see, so your thumbs still work
  register('mirror', { aura: true, title: 'LEFT IS A RUMOUR', min: 38, dur: [9, 12], group: 'flip', update() { T.flip = -1; } });
  register('worm', { aura: true, title: "WORM'S EYE", min: 38, dur: [8, 11], group: 'cam', bad: ['shrink', 'grow'], update() { F.cam = CAMS.worm; } });
  register('orbit', { aura: true, title: 'AN OUT OF BODY EXPERIENCE', min: 38.4, dur: [9, 12], group: 'cam', bad: ['shrink', 'grow'], update(s) { F.cam = CAMS.orbit; F.yaw = Math.sin(s.t * 0.5) * 0.25; } });

  register('audience', {
    aura: true, title: 'YOU HAVE AN AUDIENCE', min: 37.5, dur: [12, 15], ok: () => !!ctx.M(),
    start(s) {
      const d = s.d; d.list = [];
      for (let i = 0; i < 5; i++) { const c = ctx.makeCut(ctx.draw().face(), ctx.standGeo, rand(17, 25)); c.ang = Math.PI * 1.25 + (i - 2) * 0.42 + rand(-0.1, 0.1); c.dist = rand(24, 34); c.ph = rand(6.28); c.mat.depthTest = false; c.mat.depthWrite = false; c.mesh.renderOrder = -0.5; d.list.push(c); }      // drawn behind the whole level, so they look over it and never cut through it
    },
    update(s) {
      const k = easeOut(clamp(s.t / 1.5, 0, 1)) * clamp((s.dur - s.t) / 0.9, 0, 1);
      for (const c of s.d.list) {
        if (!c.tex) continue;
        c.group.position.set(ball.p.x + Math.cos(c.ang) * c.dist, ball.p.y - 6 - c.h * 1.05 * (1 - k) + Math.sin(s.t * 1.3 + c.ph) * 0.6, ball.p.z + Math.sin(c.ang) * c.dist);
        c.group.rotation.y = ctx.camYaw(); c.mesh.rotation.z = Math.sin(s.t * 0.9 + c.ph) * 0.06;
      }
    },
    end(s) { for (const c of s.d.list) ctx.killCut(c); s.d.list.length = 0; },
  });

  register('madeof', {
    aura: true, title: (s) => 'EVERYTHING IS MADE OF ' + s.d.e.t, min: 37.6, dur: [10, 14], ok: () => !!ctx.M() && ctx.madeFree(),
    pre(s) { s.d.e = ctx.M() ? ctx.draw().swatch() : { t: 'SOUP', f: '' }; },
    start(s) {
      const d = s.d; if (!d.e.f) return;
      ctx.loadTex(ctx.url('swatch', d.e.f), { repeat: true, mirror: true, aniso: true }).then((t) => { if (!t) return; if (d.done) { t.dispose(); return; } d.tex = t; ctx.madeOf(t); });
    },
    end(s) { s.d.done = true; if (s.d.tex) ctx.unmade(s.d.tex); },
  });

  register('wallpaper', {
    aura: true, title: 'THE WALLPAPER IS COMING IN', min: 38, dur: [10, 13],
    start(s) {
      const d = s.d; if (!ctx.M()) return;
      ctx.loadTex(ctx.url('swatch', ctx.draw().swatch().f), { repeat: true }).then((t) => { if (!t) return; if (d.done) { t.dispose(); return; } d.tex = t; du.tOver.value = t; });
    },
    update() { T.over = 0.8; },
    end(s) { s.d.done = true; du.tOver.value = overlayTex; if (s.d.tex) s.d.tex.dispose(); },
  });

