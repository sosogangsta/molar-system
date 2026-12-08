// slot.js — the moon's slot machine. Bring the moon enough teeth and, when it has finished eating, a one-armed bandit comes up
// out of its plate: three reels of things nobody should gamble on. Three of a kind and the moon sends you more than one dream
// down at once, and says so, slowly, from somewhere under the floor.
//
//   three gold teeth  down 5      three neon tears  down 4      three of anything else  down 3      any pair  down 2
//
// The more teeth you fed it (and the more of them gold), the better the odds. It is built here, out of boxes, cylinders and
// one painted strip for the reels: no model file.
export function createSlot(ctx) {
  const { THREE, scene, G, A, sfx, burst, COLS, chrome, cam, ball, fever, feedTally, addScore, groundY, h } = ctx;
  const { clamp, lerp, pick, easeOutBack } = h;
  const MIN = 10, SC = 2.3, DROP = 9 * 2.3;                                       // teeth it takes to be offered a pull
  const SYM = ['gold', 'tear', 'egg', 'clock', 'lips', 'cherry'], N = SYM.length;
  const NAME = { gold: 'THREE GOLD TEETH', tear: 'THREE NEON TEARS', egg: 'THREE FRIED EYES', clock: 'THREE LATE CLOCKS', lips: 'THREE KISSES', cherry: 'MOON CHERRIES' };
  const WORD = ['', 'one', 'two', 'three', 'four', 'five'];
  // what the moon says after the number: the bigger the win, the less it makes sense
  const TAIL = {
    2: ['Mind the teeth.', 'Keep your eye wet.', 'The stairs are sleeping too.'],
    3: ['Hold your own hand.', 'Nobody down there knows your name.', 'The floor remembers you.'],
    4: ['The tears were yours all along.', 'I cried those for you.', 'Do not drink the carpet.'],
    5: ['I have eaten the stairs.', 'Your teeth bought the whole building.', 'There is no up. I checked.'],
  };
  const STOP = [1.75, 2.45, 3.15], TELL = 3.4;
  const S = { g: null, reels: [], lever: null, bulbs: [], res: [], t: 0, done: 0, jump: 1, told: false, base: 0, out: 0, tick: 0, phi: [0, 0, 0], from: [null, null, null], to: [0, 0, 0], win: null };

  // ---------- the strip the reels are wrapped in: six icons, drawn in neon on the dark
  function strip() {
    const C = 160, cv = document.createElement('canvas'); cv.width = C * N; cv.height = C; const x = cv.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, C); bg.addColorStop(0, '#1b0a3e'); bg.addColorStop(0.5, '#2a0f5a'); bg.addColorStop(1, '#1b0a3e');
    x.fillStyle = bg; x.fillRect(0, 0, cv.width, C);
    const glow = (col, b = 18) => { x.shadowColor = col; x.shadowBlur = b; };
    const D = {
      gold() {
        const g = x.createLinearGradient(-30, -44, 30, 44); g.addColorStop(0, '#fff6c2'); g.addColorStop(0.35, '#ffcf4a'); g.addColorStop(0.7, '#e08a00'); g.addColorStop(1, '#fff0a0');
        glow('#ffb01f', 26); x.fillStyle = g; x.beginPath();
        x.moveTo(-28, -40); x.bezierCurveTo(-52, -40, -48, 0, -38, 22); x.bezierCurveTo(-34, 40, -28, 50, -20, 50); x.bezierCurveTo(-10, 50, -12, 18, 0, 18);
        x.bezierCurveTo(12, 18, 10, 50, 20, 50); x.bezierCurveTo(28, 50, 34, 40, 38, 22); x.bezierCurveTo(48, 0, 52, -40, 28, -40); x.bezierCurveTo(14, -40, 10, -30, 0, -30); x.bezierCurveTo(-10, -30, -14, -40, -28, -40);
        x.fill(); glow('#fff', 0); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(-22, -22, 7, 12, -0.5, 0, 6.3); x.fill();
        x.strokeStyle = '#fff'; x.lineWidth = 3; for (const [sx, sy] of [[34, -44], [-44, 34]]) { x.beginPath(); x.moveTo(sx - 9, sy); x.lineTo(sx + 9, sy); x.moveTo(sx, sy - 9); x.lineTo(sx, sy + 9); x.stroke(); }
      },
      tear() {
        const g = x.createLinearGradient(0, -50, 0, 50); g.addColorStop(0, '#eafffd'); g.addColorStop(0.5, '#1ef2e3'); g.addColorStop(1, '#0a8fd8');
        glow('#1ef2e3', 30); x.fillStyle = g; x.beginPath(); x.moveTo(0, -52); x.bezierCurveTo(8, -24, 36, -2, 36, 20); x.bezierCurveTo(36, 40, 20, 52, 0, 52); x.bezierCurveTo(-20, 52, -36, 40, -36, 20); x.bezierCurveTo(-36, -2, -8, -24, 0, -52); x.fill();
        x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke(); glow('#fff', 0); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(-14, 18, 6, 12, 0.5, 0, 6.3); x.fill();
        x.fillStyle = '#0d0221'; x.beginPath(); x.arc(-8, 8, 3, 0, 6.3); x.arc(12, 8, 3, 0, 6.3); x.fill(); x.strokeStyle = '#0d0221'; x.lineWidth = 3; x.beginPath(); x.arc(2, 30, 9, 3.6, 5.9); x.stroke();      // it is crying too
      },
      egg() {
        glow('#ffffff', 22); x.fillStyle = '#fffaf0'; x.beginPath(); x.moveTo(-46, -8); x.bezierCurveTo(-56, -44, -8, -52, 8, -40); x.bezierCurveTo(40, -56, 60, -16, 46, 6); x.bezierCurveTo(60, 36, 22, 54, 4, 42); x.bezierCurveTo(-24, 58, -58, 30, -46, -8); x.fill();
        glow('#ffb01f', 16); const y = x.createRadialGradient(-6, -8, 2, 0, 0, 26); y.addColorStop(0, '#fff0a0'); y.addColorStop(1, '#ff9a10'); x.fillStyle = y; x.beginPath(); x.arc(0, 0, 25, 0, 6.3); x.fill();
        glow('#000', 0); x.fillStyle = '#ff2e97'; x.beginPath(); x.arc(2, 2, 13, 0, 6.3); x.fill(); x.fillStyle = '#0d0221'; x.beginPath(); x.arc(2, 2, 6.5, 0, 6.3); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-3, -4, 3.5, 0, 6.3); x.fill();
      },
      clock() {
        glow('#ff2e97', 22); x.strokeStyle = '#ff2e97'; x.lineWidth = 6; x.lineCap = 'round';
        x.beginPath(); x.moveTo(-14, 26); x.lineTo(-22, 50); x.lineTo(-34, 50); x.moveTo(14, 26); x.lineTo(22, 50); x.lineTo(34, 50); x.stroke();      // legs. it has somewhere to be
        x.fillStyle = '#ffb01f'; x.beginPath(); x.arc(-24, -36, 13, 3.4, 6.0); x.fill(); x.beginPath(); x.arc(24, -36, 13, 3.4, 6.0); x.fill();
        x.fillStyle = '#fff6fb'; x.beginPath(); x.arc(0, -4, 34, 0, 6.3); x.fill(); x.stroke();
        glow('#000', 0); x.strokeStyle = '#0d0221'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, -4); x.lineTo(0, -26); x.moveTo(0, -4); x.lineTo(16, 6); x.stroke();
        x.fillStyle = '#0d0221'; x.beginPath(); x.arc(-13, -12, 3.5, 0, 6.3); x.arc(13, -12, 3.5, 0, 6.3); x.fill();
      },
      lips() {
        glow('#ff2e97', 28); const g = x.createLinearGradient(0, -30, 0, 34); g.addColorStop(0, '#ff7ac0'); g.addColorStop(1, '#d1006a'); x.fillStyle = g; x.beginPath();
        x.moveTo(-54, 0); x.bezierCurveTo(-36, -34, -12, -30, 0, -18); x.bezierCurveTo(12, -30, 36, -34, 54, 0); x.bezierCurveTo(30, 44, -30, 44, -54, 0); x.fill();
        glow('#000', 0); x.fillStyle = '#2a0520'; x.beginPath(); x.moveTo(-40, 0); x.bezierCurveTo(-16, -10, 16, -10, 40, 0); x.bezierCurveTo(16, 20, -16, 20, -40, 0); x.fill();
        glow('#fff', 10); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-9, -6, 18, 20, 5); x.fill();                                                    // one tooth. only one
        glow('#fff', 0); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(-26, -16, 10, 4, -0.4, 0, 6.3); x.fill();
      },
      cherry() {
        glow('#7cffcb', 14); x.strokeStyle = '#7cffcb'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(-22, 8); x.quadraticCurveTo(-10, -40, 10, -50); x.moveTo(24, 14); x.quadraticCurveTo(26, -30, 10, -50); x.stroke();
        for (const [cx, cy] of [[-24, 24], [26, 28]]) {
          glow('#ffe9a8', 22); const g = x.createRadialGradient(cx - 8, cy - 8, 3, cx, cy, 24); g.addColorStop(0, '#fffdf0'); g.addColorStop(1, '#ffd88a'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 23, 0, 6.3); x.fill();
          glow('#000', 0); x.fillStyle = 'rgba(190,140,70,.45)'; x.beginPath(); x.arc(cx + 8, cy - 6, 5, 0, 6.3); x.arc(cx - 9, cy + 9, 3.5, 0, 6.3); x.fill();
          x.fillStyle = '#0d0221'; x.beginPath(); x.arc(cx - 7, cy - 2, 2.6, 0, 6.3); x.arc(cx + 5, cy - 2, 2.6, 0, 6.3); x.fill(); x.strokeStyle = '#0d0221'; x.lineWidth = 2.5; x.beginPath(); x.arc(cx - 1, cy + 5, 6, 0.3, 2.8); x.stroke();
        }
      },
    };
    for (let i = 0; i < N; i++) {
      x.save(); x.translate(C * (i + 0.5), C / 2); x.rotate(Math.PI / 2); x.scale(1.05, 1.05); D[SYM[i]](); x.restore();      // turned a quarter: on the reel, up is along the strip
      x.shadowBlur = 0; x.fillStyle = 'rgba(30,242,227,.5)'; x.fillRect(C * i - 2, 0, 4, C);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }

  // ---------- the machine
  function build() {
    const g = new THREE.Group(); g.userData.noFloat = true; g.visible = false;
    const std = (color, metal, rough, em) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: em || 0x000000, emissiveIntensity: em ? 0.35 : 0 });
    const pink = std(0xff2e97, 0.35, 0.22, 0x5a0030), teal = std(0x1ef2e3, 0.4, 0.2, 0x054a55), ink = std(0x0d0221, 0.2, 0.6), gold = chrome;
    const add = (geo, mat, x, y, z, to = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
    add(new THREE.BoxGeometry(5.0, 0.9, 3.2), gold, 0, 0.45, 0);                                             // plinth
    add(new THREE.BoxGeometry(4.4, 3.7, 2.6), pink, 0, 2.75, 0);                                             // body
    const half = (r, len) => { const q = new THREE.CylinderGeometry(r, r, len, 40, 1, false, 0, Math.PI); q.rotateX(Math.PI / 2); q.rotateZ(Math.PI / 2); return q; };      // half a drum, lying front to back, round side up
    add(half(2.2, 2.6), teal, 0, 4.6, 0).scale.set(1, 0.62, 1);
    add(new THREE.BoxGeometry(4.5, 0.16, 2.7), gold, 0, 4.6, 0);
    add(new THREE.BoxGeometry(3.9, 1.9, 0.5), ink, 0, 3.0, 1.1);                                              // the window
    for (const [w, hh, px, py] of [[4.1, 0.16, 0, 3.98], [4.1, 0.16, 0, 2.02], [0.16, 2.1, -2.0, 3.0], [0.16, 2.1, 2.0, 3.0]]) add(new THREE.BoxGeometry(w, hh, 0.7), gold, px, py, 1.1);
    for (const px of [-2.25, 2.25]) { const p = add(new THREE.ConeGeometry(0.2, 0.5, 3), gold, px, 3.0, 1.5); p.rotation.z = px < 0 ? -Math.PI / 2 : Math.PI / 2; }      // the payline
    add(new THREE.BoxGeometry(3.2, 0.3, 0.9), gold, 0, 1.25, 1.55);                                           // the tray
    add(new THREE.BoxGeometry(2.6, 0.5, 0.2), ink, 0, 1.6, 1.32);
    // reels: three drums, each wrapped in the strip
    const tex = strip(), rgeo = new THREE.CylinderGeometry(0.92, 0.92, 1.12, 48, 1, true); rgeo.rotateZ(Math.PI / 2);
    const rmat = new THREE.MeshBasicMaterial({ map: tex });
    for (let k = 0; k < 3; k++) S.reels.push(add(rgeo, rmat, (k - 1) * 1.24, 3.0, 0.5));
    // the arm
    const lever = new THREE.Group(); lever.position.set(2.45, 2.3, 0.2); g.add(lever);
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 20), gold, 0, 0, 0, lever).rotation.z = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 12), gold, 0.3, 1.15, 0, lever);
    add(new THREE.SphereGeometry(0.42, 24, 16), std(0xff2e97, 0.1, 0.15, 0xff2e97), 0.3, 2.4, 0, lever);
    S.lever = lever;
    // lights round the top
    const bgeo = new THREE.SphereGeometry(0.17, 12, 8);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (i + 0.5) / 9, m = new THREE.MeshBasicMaterial({ color: 0xffffff });
      S.bulbs.push(add(bgeo, m, Math.cos(a) * 1.8, 4.62 + Math.sin(a) * 1.02, 1.4));
    }
    // a face plate for the lights to sit on
    add(half(2.05, 0.1), ink, 0, 4.6, 1.3).scale.set(1, 0.62, 1);
    scene.add(g); S.g = g;
  }

  const phiOf = (sym) => (2 * Math.PI * (SYM.indexOf(sym) + 0.5)) / N;
  // How much of the level's teeth you brought decides everything. An ordinary haul gets no machine at all; a very good one
  // gets a pull that mostly comes to nothing; only every single tooth lines up the gold.
  //   under 80%  no machine      80%+  a pair now and then (2)      90%+  sometimes three of a kind (3), rarely tears (4)      all of them  gold (5)
  function roll(teeth, all) {
    const q = all > 0 ? teeth / all : 0, r = Math.random();
    const force = G.slotForce;                           // tests: 'gold' | 'tear' | 'three' | 'pair' | 'none'
    if (!force && (all < MIN || q < 0.8)) return null;
    let kind = 'none', sym = null;
    if (q >= 1) { kind = 'three'; sym = 'gold'; }
    else if (q >= 0.9) { if (r < 0.07) { kind = 'three'; sym = 'tear'; } else if (r < 0.25) { kind = 'three'; sym = pick(['egg', 'clock', 'lips', 'cherry']); } else if (r < 0.6) kind = 'pair'; }
    else if (r < 0.3) kind = 'pair';
    if (force) { kind = force === 'gold' || force === 'tear' ? 'three' : force; sym = force === 'gold' || force === 'tear' ? force : pick(['egg', 'clock', 'lips', 'cherry']); }
    if (kind === 'three') return { res: [sym, sym, sym], jump: sym === 'gold' ? 5 : sym === 'tear' ? 4 : 3, sym };
    const a = pick(SYM); let b = pick(SYM); while (b === a) b = pick(SYM);
    if (kind === 'pair') { const res = [a, a, a]; res[(Math.random() * 3) | 0] = b; return { res, jump: 2, sym: a }; }
    let c = pick(SYM); while (c === a || c === b) c = pick(SYM);
    return { res: [a, b, c], jump: 1, sym: null };
  }

  function start(teeth, all) {
    const g = ctx.things.goal; if (!g) return false;
    const o = roll(teeth, all); if (!o) return false;
    if (!S.g) build(); S.res = o.res; S.jump = o.jump; S.win = o.sym;
    S.t = 0; S.done = 0; S.told = false; S.out = 0; S.tick = 0; S.from = [null, null, null];
    for (let k = 0; k < 3; k++) S.phi[k] = Math.random() * 6.28;
    // beside the plate's middle, on the side the camera can see, turned to face the camera
    let dx = g.x - ball.p.x, dz = g.z - ball.p.z; const l = Math.hypot(dx, dz); if (l < 0.5) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
    let nx = -dz, nz = dx; const yaw = cam.yawNow; if (nx * Math.cos(yaw) - nz * Math.sin(yaw) < 0) { nx = -nx; nz = -nz; }
    const off = g.r * 0.55 + 2.2, px = g.x + nx * off + dx * 2, pz = g.z + nz * off + dz * 2, gy = groundY(px, pz);
    S.base = gy > -1e8 ? gy : g.y; S.g.position.set(px, S.base - DROP, pz); S.g.rotation.set(0, yaw, 0); S.g.scale.setScalar(SC); S.g.visible = true;
    G.state = 'slot'; G.stateT = 0; G.skip = 0;
    sfx('door'); return true;
  }

  function lights(dt, flash) {
    for (let i = 0; i < S.bulbs.length; i++) {
      const on = flash ? Math.sin(S.t * 22 + i * 0.6) > 0 : ((i - Math.floor(S.t * 9)) % 3 + 3) % 3 === 0;
      const c = S.bulbs[i].material.color; if (flash) c.setRGB(on ? 2.6 : 0.5, on ? 1.9 : 0.3, on ? 0.5 : 0.1); else c.setRGB(on ? 2.2 : 0.25, on ? 0.6 : 0.08, on ? 1.6 : 0.2);
    }
  }
  function tick(dt) {
    S.t += dt; const t = S.t, m = ctx.things.moon;
    S.g.position.y = S.base - DROP * (1 - easeOutBack(clamp(t / 0.6, 0, 1)));
    S.lever.rotation.x = 1.15 * Math.sin(Math.PI * clamp((t - 0.55) / 0.7, 0, 1));
    for (let k = 0; k < 3; k++) {
      if (k < S.done) continue;
      const slow = STOP[k] - 0.4;
      if (t < 0.8) continue;
      if (t < slow) { S.phi[k] += dt * (13 + k * 1.5); }
      else {
        if (S.from[k] === null) { S.from[k] = S.phi[k]; let d = (phiOf(S.res[k]) - S.phi[k]) % 6.2832; if (d < 0) d += 6.2832; if (d < 2.2) d += 6.2832; S.to[k] = S.phi[k] + d; }
        const u = clamp((t - slow) / 0.4, 0, 1); S.phi[k] = lerp(S.from[k], S.to[k], easeOutBack(u));
        if (u >= 1) { S.phi[k] = S.to[k]; S.done = k + 1; if (A.ctx) { A.tone(150 - k * 12, { type: 'square', dur: 0.09, vol: 0.2, slide: -70 }); A.noise({ dur: 0.05, vol: 0.2, freq: 900, q: 1 }); } if (m) m.squash = Math.max(m.squash, 0.35); G.shake = Math.max(G.shake, 0.12); }
      }
      S.reels[k].rotation.x = S.phi[k];
      S.tick -= dt; if (S.tick <= 0 && t < slow) { S.tick = 0.07; if (A.ctx) A.noise({ dur: 0.015, vol: 0.05, freq: 2600 + k * 500, q: 6 }); }
    }
    lights(dt, S.told && S.jump > 1);
    if (!S.told && t >= TELL) {
      S.told = true;
      if (S.jump > 1) {
        const sleep = 8 * (S.jump - 1), sc = addScore(400 * G.depth * (S.jump - 1));
        G.sleep = Math.min(100, G.sleep + sleep); G.pulse = 1; G.shake = Math.max(G.shake, S.jump >= 4 ? 0.5 : 0.25); if (m) m.squash = 1;
        const head = S.jump === 2 ? 'A PAIR' : (S.jump === 5 ? 'JACKPOT  ·  ' : '') + NAME[S.win];
        feedTally(head + '  ·  DOWN ' + S.jump + ' LEVELS  ·  +' + sleep + ' SLEEP  ·  +' + sc.toLocaleString(), true, true);
        const p = S.g.position.clone(); p.y += 1.6 * SC; burst(p, 14 + S.jump * 8, 9, COLS.GOLD, 0.5, 0.9, 12); p.y += 2; burst(p, 10 + S.jump * 4, 7, COLS.PINK, 0.4, 0.8, 8);
        if (A.ctx) for (let i = 0; i < 4 + S.jump * 2; i++) A.tone(A.nf(i * 2, 0), { type: 'triangle', dur: 0.5, vol: 0.13, when: i * 0.06, wet: true });
        sfx('gold', 6);
        // the moon, from a long way down
        const w = WORD[S.jump], tail = pick(TAIL[S.jump] || TAIL[2]);
        fever.thought(w.toUpperCase() + ' FLOORS DOWN. ' + tail.toUpperCase(), 4.5);
        fever.say(w + '. floors. down. ' + tail.toLowerCase(), { vol: 1, pitch: 0.05, rate: S.jump >= 4 ? 0.5 : 0.6 });
      } else { feedTally('NOTHING  ·  THE MOON KEEPS YOUR TEETH ANYWAY', true); sfx('honk'); }
    }
    if (t > (S.jump > 1 ? 6.6 : 4.6)) { G.skip = S.jump - 1; G.state = 'descend'; G.stateT = 0; S.out = 0.0001; setTimeout(() => feedTally('', false), 900); }
  }
  // after the pull: it goes back into the floor, and is gone by the next dream
  function idle(dt) {
    if (!S.g || !S.g.visible || G.state === 'slot') return;
    if (G.state === 'roll') { S.g.visible = false; return; }
    S.out += dt; S.t += dt; lights(dt, S.jump > 1); S.g.position.y = S.base - DROP * clamp(S.out / 0.6, 0, 1) ** 2; if (S.out > 0.7) S.g.visible = false;
  }
  return { MIN, start, tick, idle, S };
}
