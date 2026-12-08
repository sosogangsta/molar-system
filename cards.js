// cards.js — dream cards. A card is something you find on the course (sometimes behind a small task). Picking one up
// adds a thing to the dream for the rest of the night: an object that follows you about, and a rule that is now true.
// Nothing here stands in the road: cards float beside the way, and what they add never blocks the marble.
export function buildCards(ctx) {
  const { THREE, scene, G, F, ball, lib, chain, pickups, A, sfx, emit, burst, announce, popup, hint, addScore, addPickup, unitOf, groundY, flatCircle, fever, menGltf, menList, manifest, C } = ctx;
  const { rand, pick, clamp, lerp, damp, V, easeOutBack } = ctx.h;
  const _a = V(), _b = V();
  const pt = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
  const FONT = '"Avenir Next Condensed", "Futura", "Arial Narrow", "Helvetica Neue", Impact, sans-serif';

  // ============================================================ small tools
  const loader = new THREE.TextureLoader(), texs = {};
  const files = {}; for (const c of (manifest && manifest.card) || []) files[c.k] = './assets/gfx/card/' + c.f;
  function tex(key) {
    if (!texs[key] && files[key]) { const t = loader.load(files[key]); t.colorSpace = THREE.SRGBColorSpace; texs[key] = t; }
    return texs[key] || null;
  }
  // one of the two hundred objects that should not exist, a unit tall, standing on its own origin
  function model(name, size) {
    let src = lib[name];
    if (!src && menGltf && menList) { const e = menList.find((q) => q.node.endsWith('_' + name)); if (e) src = menGltf.scene.getObjectByName(e.node); }
    const inner = src ? unitOf(src) : new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffb01f, roughness: 0.3, metalness: 0.6 }));
    inner.scale.setScalar(size); if (!src) inner.position.y = size * 0.5;
    const g = new THREE.Group(); g.add(inner); g.userData.inner = inner; g.userData.size = size; return g;
  }
  const glow = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48); ringGeo.rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.1, 0.42, 16, 10, 1, true); beamGeo.translate(0, 8, 0);
  const chevGeo = new THREE.BufferGeometry();
  chevGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.95, 0, -0.5, 0.95, 0, -0.5, 0, 0, 0.7], 3));
  const cardGeo = new THREE.PlaneGeometry(1, 1.49);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf3ead8, side: THREE.DoubleSide });
  function label(text, col = '#ffffff') {
    const w = 512, h = 96, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    let px = 56; g.font = 'italic 800 ' + px + 'px ' + FONT;
    while (px > 22 && g.measureText(text).width > w - 44) { px -= 4; g.font = 'italic 800 ' + px + 'px ' + FONT; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 12; g.strokeStyle = '#0d0221'; g.strokeText(text, w / 2, h / 2 + 2);
    g.fillStyle = '#ff2e97'; g.fillText(text, w / 2 + 3, h / 2 + 5); g.fillStyle = col; g.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
    sp.scale.set(7.4, 7.4 * h / w, 1); sp.renderOrder = 6; sp.userData.kill = () => { t.dispose(); sp.material.dispose(); };
    return sp;
  }
  const chord = (notes, vol = 0.13) => { if (A.ctx && !G.attract) notes.forEach((n, i) => A.tone(A.nf(n, 1), { type: 'triangle', dur: 0.7, vol, when: i * 0.07, wet: true })); };
  const speedXZ = () => Math.hypot(ball.v.x, ball.v.z);
  const rolling = () => G.mode === 'play' && G.state === 'roll' && !ball.gone;
  // a point near the marble, in the direction it is going, with floor under it
  function nearPt(ahead, lat, out) {
    let dx = ball.v.x, dz = ball.v.z; const l = Math.hypot(dx, dz);
    if (l > 2) { dx /= l; dz /= l; } else { ctx.course().pointAt(G.s + 2, pt); dx = pt.dx; dz = pt.dz; }
    const x = ball.p.x + dx * ahead - dz * lat, z = ball.p.z + dz * ahead + dx * lat, y = groundY(x, z);
    if (y < -1e8) return false; out.set(x, y, z); return true;
  }
  function follow(st, ox, oy, oz, rate, dt) {
    _a.set(ball.p.x + ox, ball.p.y + oy, ball.p.z + oz);
    if (st.snap) st.pet.position.copy(_a); else st.pet.position.lerp(_a, damp(rate, dt));
  }
  const camSide = (out, right, back) => { const y = ctx.camYaw(), s = Math.sin(y), c = Math.cos(y); out.set(c * right - s * back, 0, -s * right - c * back); return out; };

  // ============================================================ the deck
  const owned = [], has = {};          // st: { def, pet, t, pop, snap, ... }
  const levelStuff = [];               // things a card put on this course, gone with it
  const safe = []; let safeT = 0, airT = 0;
  const placed = new Set();
  const flash = (st) => { if (st.el) { st.el.classList.remove('hit'); void st.el.offsetWidth; st.el.classList.add('hit'); } };
  const say = (text, cls = 'gold', h = 3.4) => { _b.copy(ball.p).setY(ball.p.y + h); popup(text, _b, cls); };

  const DEFS = [
    {
      key: 'tooth', title: 'THE TOOTH', boon: 'EVERY FIFTH TOOTH TURNS TO GOLD', line: 'a crown of molars has decided you are royalty.',
      pet: ['crown_of_molars', 1.5],
      arrive(st) { for (let i = 0; i < 6; i++) { const k = addPickup(ball.p.x + rand(-3, 3), ball.p.z + rand(-3, 3), true, true); k.y = ball.p.y + rand(6, 10); k.vy = -2; k.life = 9; } },
      update(st, dt) { follow(st, 0, 2.5 + Math.sin(st.t * 2) * 0.15, 0, 9, dt); st.pet.rotation.y = st.t * 0.9; },
    },
    {
      key: 'hand', title: 'THE HAND', boon: 'TEETH COME WHEN THEY ARE CALLED', line: 'a magnet with teeth of its own follows you now. it is hungry on your behalf.',
      pet: ['magnet_with_teeth', 2.2],
      update(st, dt) {
        camSide(_b, -3.2, 1.5); follow(st, _b.x, 1.6 + Math.sin(st.t * 3) * 0.2, _b.z, 4, dt); st.pet.rotation.y = st.t * 1.4;
        if (!rolling()) return;
        for (const k of pickups) {
          if (k.loose) continue; const dx = ball.p.x - k.x, dz = ball.p.z - k.z, d2 = dx * dx + dz * dz;
          if (d2 < 100 && d2 > 0.01) { const d = Math.sqrt(d2), pull = 15 * dt; k.x += (dx / d) * pull; k.z += (dz / d) * pull; k.base = lerp(k.base, ball.p.y - ball.rad, damp(4, dt)); k.alt *= Math.exp(-3 * dt); }
        }
      },
    },
    {
      key: 'floaty', title: 'THE FLOATY', boon: 'HOP AGAIN IN MID-AIR', line: 'somebody has tied a balloon to you. the anchor is only for show.',
      pet: ['anchor_tied_to_a_balloon', 2.6],
      arrive() { ball.v.y = Math.max(ball.v.y, 15); },
      level(st) { st.charge = true; },
      update(st, dt) { if (ball.grounded) st.charge = true; follow(st, 0, 2.6 + (st.charge ? 0 : 1.1), 0, st.charge ? 7 : 3, dt); st.pet.rotation.y = Math.sin(st.t * 0.8) * 0.5; },
    },
    {
      key: 'moon', title: 'THE MOON', boon: 'A SMALL MOON EATS ONE HIT, NOW AND THEN', line: 'you have a moon of your own. it is small, and it bites.',
      pet: ['moon', 1.5],
      level(st) { st.cd = 0; },
      update(st, dt) {
        st.cd = Math.max(0, st.cd - dt);
        const a = st.t * 1.6, r = 3.3; follow(st, Math.cos(a) * r, 0.6 + Math.sin(st.t * 2.3) * 0.4, Math.sin(a) * r, 12, dt);
        st.pet.userData.inner.scale.setScalar(st.pet.userData.size * (st.cd > 0 ? 0.45 + 0.1 * Math.sin(st.t * 9) : 1)); st.pet.lookAt(ball.p);
      },
    },
    {
      key: 'door', title: 'THE DOOR', boon: 'YOUR NEXT FALL GOES THROUGH A DOOR', line: 'there is a door underneath everything now. it opens once.',
      pet: ['door_on_stilts', 2.4],
      level(st) { st.charge = true; },
      update(st, dt) { camSide(_b, 4.2, 2.5); follow(st, _b.x, 0.2, _b.z, 2.2, dt); st.pet.rotation.y = ctx.camYaw() + Math.sin(st.t) * 0.2; st.pet.visible = st.charge; },
    },
    {
      key: 'clock', title: 'THE CLOCK', boon: 'SLEEP DRAINS A QUARTER SLOWER', line: 'a watch the size of a house has been hung in the sky. it is running the other way.',
      pet: ['pocket_watch_oyster', 15],
      arrive() { if (A.ctx) for (let i = 0; i < 5; i++) A.tone(660 - i * 70, { type: 'square', dur: 0.08, vol: 0.06, when: i * (0.14 + i * 0.05) }); },
      update(st, dt) { F.drain *= 0.75; camSide(_b, -30, 34); follow(st, _b.x, 20, _b.z, 1.2, dt); st.pet.rotation.y = ctx.camYaw(); st.pet.rotation.z = -st.t * 0.25; },
    },
    {
      key: 'sleep', title: 'THE SLEEP', boon: 'WAKE UP ONCE AND STAY ASLEEP ANYWAY', line: 'a spare night has been put aside for you. you only get the one.',
      pet: ['stack_of_sleeping_moons', 3.2],
      arrive() { G.sleep = Math.min(100, G.sleep + 15); say('+15 SLEEP', 'teal', 5); },
      dur: 75,
      update(st, dt) { camSide(_b, 0, 6); follow(st, _b.x, 6.5 + Math.sin(st.t * 0.9) * 0.6, _b.z, 1.5, dt); st.pet.rotation.y += dt * 0.3; },
    },
    {
      key: 'rain', title: 'THE RAIN', boon: 'A CLOUD FOLLOWS YOU, RAINING TEETH', line: 'the weather has taken a personal interest. it is raining teeth, and only on you.',
      pet: ['cloud_with_legs_raining_forks', 4.5],
      arrive(st) { st.next = 0.6; },
      level(st) { st.next = 6; },
      update(st, dt) {
        follow(st, 0, 9 + Math.sin(st.t * 1.1) * 0.5, 0, 1.6, dt);
        if (!rolling() || !ball.grounded) return;
        st.next -= dt;
        if (st.next <= 0) {
          st.next = 9; let n = 0;
          for (let i = 0; i < 8; i++) if (nearPt(rand(3, 13), rand(-3, 3), _a)) { const k = addPickup(_a.x, _a.z, i === 0, true); k.y = _a.y + rand(8, 13); k.vy = -3; k.vx = k.vz = 0; k.life = 9.5; k.grace = 0.2; n++; }
          if (n) { flash(st); if (A.ctx) for (let i = 0; i < 6; i++) A.tone(rand(1400, 2600), { type: 'triangle', dur: 0.12, vol: 0.05, when: i * 0.06, wet: true }); }
        }
      },
    },
    {
      key: 'audience', title: 'THE AUDIENCE', boon: 'BIG AIR GETS APPLAUSE: +SLEEP', line: 'they have come to watch. they clap for anything that leaves the ground.',
      pet: ['pawn_with_ears', 1.5], crowd: 5,
      arrive(st) { st.hop = 1; clap(1); },
      level(st) { st.cd = 0; },
      update(st, dt) {
        st.cd = Math.max(0, st.cd - dt); st.hop = Math.max(0, (st.hop || 0) - dt * 1.6);
        camSide(_b, 0, 8.5); follow(st, _b.x, 0.4, _b.z, 3, dt); st.pet.rotation.y = ctx.camYaw();
        const kids = st.pet.userData.crowd; for (let i = 0; i < kids.length; i++) kids[i].position.y = Math.abs(Math.sin(st.t * 11 + i * 1.3)) * 1.3 * st.hop + Math.sin(st.t * 2 + i) * 0.08;
      },
      land(st, air) { if (air < 0.8 || st.cd > 0) return; st.cd = 2.5; st.hop = 1; G.sleep = Math.min(100, G.sleep + 1.5); say('APPLAUSE · +1.5 SLEEP · +' + addScore(40), 'teal'); clap(0.8); flash(st); },
    },
    {
      key: 'gaze', title: 'THE GAZE', boon: 'EVERYTHING IS WORTH HALF AS MUCH AGAIN', line: 'a lighthouse with an eye in it has found you, and it is not going to look away.',
      pet: ['lighthouse_with_an_eye_lamp', 12],
      make(st) { st.spot = new THREE.Mesh(flatCircle, glow(1.6, 1.3, 0.5, 0.16)); st.spot.scale.setScalar(4.6); scene.add(st.spot); },
      unmake(st) { if (st.spot) { scene.remove(st.spot); st.spot.material.dispose(); } },
      update(st, dt) {
        F.mult += 0.5; camSide(_b, 26, 30); follow(st, _b.x, -6, _b.z, 1.2, dt); st.pet.lookAt(ball.p.x, st.pet.position.y, ball.p.z);
        const y = groundY(ball.p.x, ball.p.z); st.spot.visible = y > -1e8 && !ball.gone; st.spot.position.set(ball.p.x, y + 0.07, ball.p.z); st.spot.material.opacity = 0.13 + 0.04 * Math.sin(st.t * 3);
      },
    },
    {
      key: 'grow', title: 'THE GROW', boon: 'THE NEXT HIT MAKES YOU HUGE INSTEAD', line: 'you have a temper now. it is much bigger than you are.',
      pet: ['fist_on_wheels', 1.8],
      arrive(st) { st.big = 4; },
      level(st) { st.charge = true; st.big = 0; },
      update(st, dt) {
        camSide(_b, 3, 2.6); follow(st, _b.x, 0, _b.z, 3.5, dt); st.pet.rotation.y += dt * (st.big > 0 ? 9 : 0.6); st.pet.visible = st.charge || st.big > 0;
        if (st.big > 0) { st.big -= dt; F.size = 1.7; F.cam = fever.CAMS.big; ball.inv = Math.max(ball.inv, 0.25); }
      },
    },
    {
      key: 'double', title: 'THE DOUBLE', boon: 'A SPARE EYE JOINS YOU', line: 'there have always been two of you. the other one was waiting to be asked.',
      level(st) { st.done = false; },
      update(st) { if (!st.done && rolling() && ball.grounded && !ball.ride && G.levelT > 2.5 && ctx.moreEyes(1)) { st.done = true; flash(st); } },
    },
    {
      key: 'orbit', title: 'THE ORBIT', boon: 'WITH THREE TEETH IN TOW, HITS COST HALF', line: 'a ring of fingers has gone into orbit around you. it counts your teeth and takes the blame.',
      pet: ['ring_of_fingers', 4.4],
      update(st, dt) { follow(st, 0, -1.0, 0, 14, dt); st.pet.rotation.y = st.t * 1.8; st.pet.userData.inner.scale.setScalar(st.pet.userData.size * (chain.length >= 3 ? 1 : 0.55)); },
    },
    {
      key: 'phone', title: 'THE PHONE', boon: 'A PHONE IS RINGING FOR YOU UP AHEAD. ANSWER IT.', dur: 60, line: 'the moon has your number. it will keep calling until you pick up.',
      level(st) { st.ph = null; st.done = false; },
      update(st, dt) {
        if (st.done) return;
        if (!st.ph) {
          if (!rolling() || G.levelT < 1) return;
          const c = ctx.course(); let s = Math.min(G.s + 55, c.length - 45);
          for (let k = 0; k < 8 && s < c.length - 30; k++, s += 7) { c.pointAt(s, pt); const y = groundY(pt.x, pt.z); if (y > -1e8) { const g = model('fever_phone', 3.2); g.position.set(pt.x, y, pt.z); scene.add(g); levelStuff.push(g); st.ph = { g, x: pt.x, y, z: pt.z, ring: 0 }; break; } }
          if (!st.ph) { st.done = true; return; }
        }
        const p = st.ph, dx = ball.p.x - p.x, dz = ball.p.z - p.z, d2 = dx * dx + dz * dz;
        p.ring -= dt; p.g.rotation.y = st.t * 0.6; p.g.userData.inner.rotation.z = Math.sin(st.t * 40) * (p.ring > 1.4 ? 0.12 : 0);
        if (p.ring <= 0) { p.ring = 2.2; if (d2 < 3600) sfx('ring', clamp(1.3 - Math.sqrt(d2) / 60, 0.15, 1)); }
        if (rolling() && d2 < 9 && Math.abs(ball.p.y - ball.rad - p.y) < 4) {
          st.done = true; flash(st); st.left = Math.min(st.left, 3); const r = Math.random(); _a.set(p.x, p.y + 1.5, p.z); burst(_a, 26, 11, C.GOLD, 0.5, 0.7); scene.remove(p.g); chord([0, 4, 7, 11]);
          if (r < 0.4) { G.sleep = Math.min(100, G.sleep + 12); say('"GO BACK TO SLEEP" · +12 SLEEP', 'teal'); }
          else if (r < 0.75) { for (let i = 0; i < 7; i++) { const k = addPickup(p.x, p.z, true, true); const a = rand(6.28), s = rand(3, 7); k.vx = Math.cos(a) * s; k.vz = Math.sin(a) * s; k.y = p.y + 1; k.life = 9; } say('"WE FOUND YOUR TEETH"'); }
          else say('WRONG NUMBER. THEY PAID ANYWAY · +' + addScore(250 * G.depth));
        }
      },
    },
    {
      key: 'soup', title: 'THE SOUP', boon: 'HOLD STILL TO SIP SOME SLEEP BACK', line: 'a cup has started following you about. what is in it is not tea, but it helps.',
      pet: ['teacup_full_of_teeth', 1.9],
      level(st) { st.sip = 18; st.rest = 0; },
      update(st, dt) {
        camSide(_b, 2.6, 1.2); follow(st, _b.x, 1.3 + Math.sin(st.t * 2.4) * 0.15, _b.z, 4, dt); st.pet.rotation.y = st.t * 0.7;
        const still = rolling() && ball.grounded && !ball.ride && speedXZ() < 1.3 && st.sip > 0 && G.sleep < 100;
        st.rest = still ? st.rest + dt : 0; st.pet.userData.inner.rotation.z = st.rest > 0.8 ? -0.9 : 0;
        if (st.rest > 0.8) {
          const d = Math.min(st.sip, 5 * dt); st.sip -= d; G.sleep = Math.min(100, G.sleep + d);
          if (Math.random() < 0.5) { _a.copy(ball.p).setY(ball.p.y + 1.5); emit(_a, rand(-1, 1), rand(1, 3), rand(-1, 1), C.TEAL, 0.3, 0.5); }
          if (!st.told) { st.told = true; say('SIPPING', 'teal'); flash(st); }
        } else st.told = false;
      },
    },
    {
      key: 'wake', title: 'THE WAKE', boon: 'NEARLY AWAKE PAYS DOUBLE', line: 'an alarm clock with ears is listening for you. the closer you are to waking, the more it pays.',
      pet: ['alarm_clock_with_ears', 1.9],
      arrive() { sfx('ring', 1); G.shake = Math.max(G.shake, 0.4); },
      update(st, dt) {
        const on = G.sleep < 40 && G.mode === 'play'; camSide(_b, -2.8, 2.2); follow(st, _b.x, 1.5, _b.z, 4, dt);
        st.pet.rotation.y = ctx.camYaw(); st.pet.userData.inner.rotation.z = on ? Math.sin(st.t * 44) * 0.16 : 0;
        if (on) F.mult += 1;
        if (on && !st.on) { sfx('ring', 0.7); say('DOUBLE PAY', 'gold'); flash(st); }
        st.on = on;
      },
    },
    {
      key: 'echo', title: 'THE ECHO', boon: 'YOUR LANDINGS RING OUT AND FETCH TEETH', line: 'everything you land on answers back. the teeth come to see what the noise was.',
      pet: ['megaphone_with_lips', 2.1],
      make(st) { st.ring = new THREE.Mesh(ringGeo, glow(0.4, 2.2, 2.0, 0)); scene.add(st.ring); st.rt = 9; },
      unmake(st) { if (st.ring) { scene.remove(st.ring); st.ring.material.dispose(); } },
      arrive(st) { st.go = true; },
      update(st, dt) {
        camSide(_b, -2.4, 3.4); follow(st, _b.x, 2.2, _b.z, 4, dt); st.pet.lookAt(ball.p);
        if (st.go) { st.go = false; this.land(st, 9); }
        st.rt += dt; const k = st.rt / 0.45; st.ring.visible = k < 1; if (k < 1) { st.ring.scale.setScalar(0.5 + k * 8); st.ring.material.opacity = 0.8 * (1 - k); }
      },
      land(st, air) {
        if (air < 0.38 || !rolling()) return;
        const y = groundY(ball.p.x, ball.p.z); st.ring.position.set(ball.p.x, (y > -1e8 ? y : ball.p.y - ball.rad) + 0.1, ball.p.z); st.rt = 0;
        const n = ctx.collectNear(8.5); if (A.ctx) A.tone(180, { type: 'triangle', dur: 0.5, vol: 0.16, slide: 240, wet: true });
        if (n) { flash(st); say('ECHO · ' + n + (n === 1 ? ' TOOTH' : ' TEETH'), 'teal'); }
      },
    },
    {
      key: 'mirror', title: 'THE MIRROR', boon: 'YOUR REFLECTION COLLECTS TEETH ACROSS THE ROAD', line: 'the other side of the road has one of you on it as well. it hands everything over.',
      pet: ['mirror_with_an_eyelid', 2.2],
      make(st) { st.twin = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 1.7), transparent: true, opacity: 0.32, depthWrite: false })); scene.add(st.twin); },
      unmake(st) { if (st.twin) { scene.remove(st.twin); st.twin.material.dispose(); st.twin.geometry.dispose(); } },
      update(st, dt) {
        camSide(_b, 3.4, 3); follow(st, _b.x, 0.4, _b.z, 3, dt); st.pet.rotation.y = ctx.camYaw();
        st.twin.visible = false; if (!rolling() || G.alt) return;
        ctx.course().pointAt(G.s, pt); const x = 2 * pt.x - ball.p.x, z = 2 * pt.z - ball.p.z, y = groundY(x, z);
        if (y < -1e8 || Math.abs(y - (ball.p.y - ball.rad)) > 3) return;
        st.twin.visible = true; st.twin.position.set(x, y + 1.2, z);
        if (ctx.collectNear(2.3, x, z)) flash(st);
      },
    },
    {
      key: 'upside', title: 'THE UPSIDE', boon: 'YOU LAND SOFT AND HOP HIGHER', line: 'a house has been hung upside down above you. gravity has agreed to go easier.',
      pet: ['upside_down_house', 9],
      update(st, dt) { F.fragile *= 0.4; F.jump *= 1.15; camSide(_b, 18, 30); follow(st, _b.x, 26, _b.z, 1.2, dt); st.pet.rotation.z = Math.PI; st.pet.rotation.y += dt * 0.1; },
    },
    {
      key: 'rope', title: 'THE ROPE', boon: 'YOUR TEETH ARE TIED ON: NOTHING SHAKES THEM LOOSE', line: 'a snake made of neckties has knotted itself through every tooth you own.',
      pet: ['necktie_snake', 2.4],
      update(st, dt) { camSide(_b, -1.5, -3.2); follow(st, _b.x, 0.1, _b.z, 3, dt); st.pet.rotation.y = st.t * 0.5; },
    },
    {
      key: 'spill', title: 'THE SPILL', boon: 'HALF OF WHAT A HIT COSTS YOU DRIPS BACK', line: 'a tap with a nose is following you, catching what you spill and pouring it back in.',
      pet: ['sink_with_a_nose_tap', 2.1],
      level(st) { st.bank = 0; },
      update(st, dt) {
        camSide(_b, -3.6, -1); follow(st, _b.x, 1.1, _b.z, 3.5, dt); st.pet.rotation.y = ctx.camYaw();
        if (st.bank > 0 && G.mode === 'play') { const d = Math.min(st.bank, 1.5 * dt); st.bank -= d; G.sleep = Math.min(100, G.sleep + d); if (Math.random() < 0.3) { _a.copy(st.pet.position).setY(st.pet.position.y + 1.5); emit(_a, rand(-0.5, 0.5), -2, rand(-0.5, 0.5), C.TEAL, 0.25, 0.5); } }
      },
    },
    {
      key: 'ice', title: 'THE ICE', boon: 'YOUR FEVER COOLS TWICE AS FAST', line: 'an iceberg with a bath plug in it has drifted into the sky. somebody keeps pulling the plug.',
      pet: ['iceberg_with_a_bath_plug', 11],
      update(st, dt) { fever.S.heat = Math.max(0, fever.S.heat - dt * 0.014); camSide(_b, -22, 36); follow(st, _b.x, 6, _b.z, 1.2, dt); st.pet.rotation.y += dt * 0.08; },
    },
    {
      key: 'shrink', title: 'THE SHRINK', boon: 'ONE HIT IN THREE MISSES YOU ALTOGETHER', line: 'a thumb in a top hat walks beside you, and sometimes things hit him by mistake.',
      pet: ['thumb_in_a_top_hat', 1.5],
      update(st, dt) { camSide(_b, 2.2, -2.4); follow(st, _b.x, 0, _b.z, 5, dt); st.pet.rotation.y = ctx.camYaw(); st.pet.userData.inner.position.y = Math.abs(Math.sin(st.t * 7)) * 0.3; },
    },
    {
      key: 'stampede', title: 'THE STAMPEDE', boon: 'ANYTHING THAT TRAMPLES YOU CARRIES YOU FORWARD INSTEAD', line: 'the herd has voted. you are one of them now, and a duck on wheels is your sponsor.',
      pet: ['duck_on_wheels', 1.8],
      update(st, dt) { camSide(_b, -2.6, -2.8); follow(st, _b.x, 0, _b.z, 4.5, dt); st.pet.rotation.y = Math.atan2(ball.v.x, ball.v.z); },
    },
    {
      key: 'nightmare', title: 'THE NIGHTMARE', boon: 'IF YOU ARE NEARLY AWAKE: SIX SECONDS NOTHING CAN TOUCH YOU', dur: 60, line: 'the horse that used to chase you has changed sides. it only comes when you are nearly gone.',
      pet: ['rocking_horse_with_teeth', 2.6],
      level(st) { st.charge = true; st.run = 0; },
      update(st, dt) {
        camSide(_b, 3.2, -1.5); follow(st, _b.x, 0, _b.z, st.run > 0 ? 12 : 3, dt); st.pet.rotation.y = Math.atan2(ball.v.x, ball.v.z); st.pet.userData.inner.rotation.x = Math.sin(st.t * (st.run > 0 ? 16 : 2)) * 0.25;
        if (st.charge && G.mode === 'play' && G.sleep < 25 && rolling()) { st.charge = false; st.run = 6; st.left = Math.min(st.left, 6.5); G.sleep += 10; flash(st); say('THE NIGHTMARE IS ON YOUR SIDE · +10 SLEEP', 'teal', 4.5); G.pulse = 1; if (A.ctx) for (let i = 0; i < 6; i++) A.noise({ dur: 0.06, vol: 0.2, freq: 300, q: 1, when: i * 0.13 }); }
        if (st.run > 0) { st.run -= dt; ball.inv = Math.max(ball.inv, 0.25); }
      },
    },
    {
      key: 'words', title: 'THE WORDS', boon: 'EVERY NEW SYMPTOM PAYS YOU 3 SLEEP', line: 'a typewriter is taking your case notes. being written down turns out to be restful.',
      pet: ['typewriter_with_fingertip_keys', 2],
      level(st) { st.seen = fever.S.count; },
      update(st, dt) {
        camSide(_b, -3.4, 1.6); follow(st, _b.x, 0.9 + Math.sin(st.t * 2) * 0.1, _b.z, 3.5, dt); st.pet.rotation.y = ctx.camYaw();
        if (st.seen === undefined || fever.S.count < st.seen) st.seen = fever.S.count;
        if (fever.S.count > st.seen) { const n = fever.S.count - st.seen; st.seen = fever.S.count; G.sleep = Math.min(100, G.sleep + 3 * n); flash(st); say('NOTED · +' + 3 * n + ' SLEEP', 'teal'); if (A.ctx) for (let i = 0; i < 5; i++) A.tone(1800, { type: 'square', dur: 0.02, vol: 0.05, when: i * 0.06 }); }
      },
    },
    {
      key: 'hands', title: 'THE HANDS', boon: 'HANDS THAT GRAB YOU GIVE YOU GOLD INSTEAD', line: 'the hands in the floor have been told about you. they are embarrassed, and generous.',
      pet: ['potted_hand', 2],
      update(st, dt) { camSide(_b, 3.6, 0.5); follow(st, _b.x, 0, _b.z, 3, dt); st.pet.rotation.y = st.t * 0.8; st.pet.userData.inner.rotation.z = Math.sin(st.t * 5) * 0.15; },
    },
    {
      key: 'moondown', title: 'THE MOONDOWN', boon: 'THE MOON LEAVES YOU A TIP', line: 'the moon has started paying in advance. it leaves the tin it came in.',
      pet: ['moon_in_a_sardine_tin', 2],
      arrive(st) { st.due = true; },
      level(st) { st.due = true; },
      update(st, dt) {
        camSide(_b, 0, -4.2); follow(st, _b.x, 0.2, _b.z, 3, dt); st.pet.rotation.y = st.t * 0.6;
        if (st.due && rolling() && ball.grounded && G.levelT > 1.2) { st.due = false; flash(st); st.left = Math.min(st.left, 8); for (let i = 0; i < 5; i++) { const k = addPickup(ball.p.x, ball.p.z, true, true); const a = i * 1.257 + st.t, s = 5; k.vx = Math.cos(a) * s; k.vz = Math.sin(a) * s; k.life = 10; } say('A TIP · +' + addScore(150 * G.depth)); }
      },
    },
    {
      key: 'giant', title: 'THE GIANT', boon: 'COME DOWN FROM BIG AIR AND NOTHING CAN TOUCH YOU FOR A MOMENT', line: 'a foot the size of a house, with a front door in it, comes down whenever you do.',
      pet: ['giant_foot_with_a_front_door', 3.4],
      update(st, dt) { st.drop = Math.max(0, (st.drop || 0) - dt * 2.5); camSide(_b, 4.4, 3.2); follow(st, _b.x, 0.2 + st.drop * 5, _b.z, 5, dt); st.pet.rotation.y = ctx.camYaw(); },
      land(st, air) { if (air < 0.7 || !rolling()) return; st.drop = 1; ball.inv = Math.max(ball.inv, 2.5); G.shake = Math.max(G.shake, 0.5); flash(st); say('STOMP', 'gold'); if (A.ctx) { A.tone(60, { type: 'sawtooth', dur: 0.5, vol: 0.3, slide: -30 }); A.noise({ dur: 0.25, vol: 0.25, freq: 200, q: 0.7, type: 'lowpass' }); } _a.copy(ball.p).setY(ball.p.y - ball.rad); burst(_a, 20, 11, C.CREAM, 0.5, 0.5); },
    },
    {
      key: 'adverts', title: 'THE ADVERTS', boon: 'YOU ARE SPONSORED: PAID EVERY TEN SECONDS', line: 'a television with a mouth has bought the rights to you. it pays on time.',
      pet: ['television_with_a_mouth', 2.2],
      level(st) { st.next = 10; },
      update(st, dt) {
        camSide(_b, -4, 2.4); follow(st, _b.x, 1.4 + Math.sin(st.t * 1.7) * 0.2, _b.z, 3, dt); st.pet.rotation.y = ctx.camYaw();
        if (!rolling()) return; st.next -= dt;
        if (st.next <= 0) { st.next = 10; flash(st); say('THIS DREAM IS SPONSORED · +' + addScore(120 * G.depth)); if (nearPt(5, 0, _a)) addPickup(_a.x, _a.z, true, false, 0.4); sfx('gold', 2); }
      },
    },
    {
      key: 'madeof', title: 'THE MADEOF', boon: 'TEETH ARE MADE OF SLEEP: EACH ONE GIVES A LITTLE BACK', line: 'a cube is eating a sphere just behind you. everything turns out to be made of rest.',
      pet: ['cube_eating_a_sphere', 1.9],
      update(st, dt) { camSide(_b, 1.2, -3.6); follow(st, _b.x, 1.6 + Math.sin(st.t * 2.6) * 0.2, _b.z, 3.5, dt); st.pet.rotation.y = st.t; st.pet.rotation.x = st.t * 0.6; },
    },
    {
      key: 'compound', title: 'THE COMPOUND', boon: 'SPARE EYES STAY OPEN HALF AS LONG AGAIN', line: 'a tree of eyeballs has taken root in the sky. your spare eyes have somewhere to look.',
      pet: ['eyeball_tree', 10],
      update(st, dt) { if (G.eyesT > 0 && rolling()) G.eyesT += dt * 0.34; camSide(_b, 24, 28); follow(st, _b.x, -4, _b.z, 1.2, dt); st.pet.rotation.y += dt * 0.15; },
    },
    {
      key: 'negative', title: 'THE NEGATIVE', boon: 'THE LESS SLEEP YOU HAVE, THE SLOWER IT GOES', line: 'a camera with an eye for a lens keeps the worst of you on film, so you do not have to carry it.',
      pet: ['camera_with_an_eye_lens', 1.9],
      update(st, dt) { F.drain *= clamp(G.sleep / 60, 0.35, 1); camSide(_b, 3.2, 2.4); follow(st, _b.x, 2 + Math.sin(st.t * 1.9) * 0.15, _b.z, 3.5, dt); st.pet.lookAt(ball.p); },
    },
    {
      key: 'melt', title: 'THE MELT', boon: 'AFTER A HIT, FIVE SECONDS NOTHING ELSE LANDS', line: 'a cube that will not stay a cube follows you. after the first blow, the rest just slide off.',
      pet: ['melting_cube', 1.8],
      update(st, dt) { camSide(_b, -2.2, 3); follow(st, _b.x, 0, _b.z, 3, dt); st.pet.userData.inner.scale.y = st.pet.userData.size * (0.75 + 0.25 * Math.sin(st.t * 1.5)); if (st.soft) { st.soft = false; ball.inv = Math.max(ball.inv, 5); } },
    },
    {
      key: 'pixel', title: 'THE PIXEL', boon: 'ONE TOOTH IN EIGHT COMES WITH A GOLD TWIN', line: 'a die with eyes for pips rolls along beside you. it keeps coming up in your favour.',
      pet: ['die_with_eyes_for_pips', 1.5],
      update(st, dt) { camSide(_b, 2.6, 2.6); follow(st, _b.x, 0.2, _b.z, 4, dt); st.pet.rotation.x += dt * speedXZ() * 0.4; st.pet.rotation.z += dt * 1.1; },
    },
    {
      key: 'swirl', title: 'THE SWIRL', boon: 'A WHIRLPOOL KEEPS DRAGGING IN EVERY TOOTH FOR MILES', line: 'a house that is also a spinning top has started a whirlpool, and you are the plughole.',
      pet: ['spinning_top_house', 2.6],
      level(st) { st.next = 4; st.on = 0; },
      update(st, dt) {
        camSide(_b, 0, 4.6); follow(st, _b.x, 3 + Math.sin(st.t * 2) * 0.3, _b.z, 3, dt); st.pet.rotation.y += dt * (st.on > 0 ? 22 : 2.5);
        if (!rolling()) return;
        st.next -= dt; if (st.next <= 0) { st.next = 12; st.on = 2.6; flash(st); if (A.ctx) A.noise({ dur: 2.2, vol: 0.12, freq: 300, slide: 1800, q: 2 }); }
        if (st.on > 0) {
          st.on -= dt;
          for (const k of pickups) { if (k.loose) continue; const dx = ball.p.x - k.x, dz = ball.p.z - k.z, d2 = dx * dx + dz * dz; if (d2 < 700 && d2 > 0.01) { const d = Math.sqrt(d2), pull = 34 * dt; k.x += (dx / d) * pull - (dz / d) * pull * 0.35; k.z += (dz / d) * pull + (dx / d) * pull * 0.35; k.base = lerp(k.base, ball.p.y - ball.rad, damp(5, dt)); k.alt *= Math.exp(-3 * dt); } }
        }
      },
    },
    {
      key: 'firstperson', title: 'THE FIRSTPERSON', boon: 'YOU REACH FURTHER: TEETH ARE YOURS FROM A STEP AWAY', line: 'a pair of spectacles on legs has gone on ahead to look at things for you.',
      pet: ['spectacles_with_legs', 1.7],
      update(st, dt) { camSide(_b, 0, -3.4); follow(st, _b.x, 0, _b.z, 5, dt); st.pet.rotation.y = ctx.camYaw(); if (rolling()) ctx.collectNear(3.4); },
    },
    {
      key: 'worm', title: 'THE WORM', boon: 'EVERY TEN TEETH IN TOW IS WORTH A QUARTER MORE', line: 'the line of teeth behind you has a worm in neckties at the end of it, keeping count.',
      pet: ['worm_wearing_neckties', 2],
      update(st, dt) { F.mult += Math.floor(chain.length / 10) * 0.25; camSide(_b, -1, -5); follow(st, _b.x, 0, _b.z, 2.5, dt); st.pet.rotation.y = Math.atan2(ball.v.x, ball.v.z) + Math.sin(st.t * 4) * 0.3; },
    },
    {
      key: 'wallpaper', title: 'THE WALLPAPER', boon: 'EVERY BED TUCKS YOU IN TWICE', line: 'a picture frame on legs carries a second bed around, in case the first one is not enough.',
      pet: ['picture_frame_on_legs', 2.2],
      level(st) { st.cx = null; },
      update(st, dt) {
        camSide(_b, -4.2, -0.6); follow(st, _b.x, 0, _b.z, 3, dt); st.pet.rotation.y = ctx.camYaw();
        if (st.cx === null || G.levelT < 1) { st.cx = G.cp.x; st.cz = G.cp.z; return; }
        if (G.cp.x !== st.cx || G.cp.z !== st.cz) { const bed = rolling() && Math.hypot(ball.p.x - G.cp.x, ball.p.z - G.cp.z) < 6; st.cx = G.cp.x; st.cz = G.cp.z; if (bed) { G.sleep = Math.min(100, G.sleep + 7); flash(st); say('AND AGAIN · +7 SLEEP', 'teal', 4.6); } }
      },
    },
    {
      key: 'jar', title: 'THE JAR', boon: 'THICKER GLASS: EVERY HIT COSTS 2 LESS', line: 'a lightbulb with a fish in it floats by your shoulder. it has lent you some of its glass.',
      pet: ['lightbulb_with_a_fish_inside', 1.8],
      update(st, dt) { camSide(_b, 2.4, 0.4); follow(st, _b.x, 2.4 + Math.sin(st.t * 2.2) * 0.2, _b.z, 4, dt); st.pet.rotation.y = st.t * 0.7; },
    },
  ];
  const BY = {}; for (const d of DEFS) BY[d.key] = d;
  function clap(v) { if (!A.ctx || G.attract) return; for (let i = 0; i < 14; i++) A.noise({ dur: 0.05, vol: 0.09 * v * rand(0.5, 1), freq: rand(1400, 3200), q: 1.2, when: i * 0.055 + rand(0.02) }); }

  // ============================================================ the hand you are holding (HUD)
  const style = document.createElement('style');
  style.textContent = `
    #card { display: none !important; }
    #hand { position: absolute; left: 22px; top: 27%; pointer-events: none; }
    #live { display: grid; grid-template-columns: repeat(2, max-content); gap: 12px 8px; }
    #live .dc { position: relative; width: clamp(46px, 4.8vw, 68px); aspect-ratio: 2 / 3; border: 2px solid #fff; border-radius: 4px; background-size: cover; background-position: center;
      box-shadow: 3px 3px 0 var(--pink), 5px 5px 0 var(--ink); transform: rotate(-4deg); animation: dcIn .5s cubic-bezier(.2, 1.5, .4, 1) both; }
    #live .dc:nth-child(even) { transform: rotate(3deg); }
    #live .dc.hit { animation: dcHit .45s ease-out; }
    #live .dc.low { animation: dcLow .5s steps(2) infinite; }
    #live .dc i { position: absolute; left: -2px; right: -2px; bottom: -9px; height: 4px; background: rgba(13, 2, 33, .8); border-radius: 2px; overflow: hidden; }
    #live .dc i b { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, var(--pink), var(--gold)); transform-origin: left center; }
    #deckLab { margin-top: 18px; font-size: 10px; letter-spacing: .3em; color: var(--teal); opacity: 0; }
    #deckLab.on { opacity: 1; }
    #deck { display: flex; flex-wrap: wrap; max-width: 170px; margin-top: 5px; padding-left: 16px; }
    #deck .dc { width: 30px; aspect-ratio: 2 / 3; border: 1px solid #fff; border-radius: 3px; background-size: cover; background-position: center; margin: 0 0 -22px -16px;
      box-shadow: 2px 2px 0 var(--ink); filter: saturate(.55) brightness(.75); animation: dcIn .5s ease-out both; }
    #title:not(.hidden) ~ #cardBig, #over:not(.hidden) ~ #cardBig, #loading:not(.hidden) ~ #cardBig { display: none; }
    #cardBig { position: fixed; left: 0; top: 0; height: 46vh; aspect-ratio: 2 / 3; border: 4px solid #fff; border-radius: 12px; background-size: cover; background-position: center; background-color: var(--ink);
      box-shadow: 7px 7px 0 var(--pink), 14px 14px 0 var(--ink), 0 0 60px rgba(255, 176, 31, .55); pointer-events: none; z-index: 30; will-change: transform, opacity; }
    #deck .dc:nth-child(even) { transform: rotate(3deg); }
    #deck .dc.hit { animation: dcHit .45s ease-out; }
    #deck .dc.spent { filter: grayscale(1) brightness(.5); }
    @keyframes dcIn { from { opacity: 0; transform: scale(1.5); } }
    @keyframes dcHit { 30% { transform: scale(1.3) rotate(0deg); box-shadow: 0 0 18px var(--gold); } }
    @keyframes dcLow { 50% { opacity: .45; } }
    @media (max-width: 640px) { #hand { top: 24%; left: 10px; } }`;
  document.head.appendChild(style);
  const hand = document.createElement('div'); hand.id = 'hand';
  const live = document.createElement('div'); live.id = 'live';
  const deckLab = document.createElement('div'); deckLab.id = 'deckLab';
  const deck = document.createElement('div'); deck.id = 'deck';
  hand.append(live, deckLab, deck);
  const hudEl = document.getElementById('hud'); if (hudEl) hudEl.appendChild(hand);
  const DUR = 22;                      // seconds of rolling a card stays in play before it goes into the deck
  const spent = [], seenRun = new Set(), leaving = [];

  // ============================================================ giving and taking away
  function give(def, from) {
    if (has[def.key]) return null;
    const st = { def, t: 0, pop: 0, snap: false, pet: null, charge: true, cd: 0, left: def.dur || DUR, dur: def.dur || DUR };
    seenRun.add(def.key);
    owned.push(st); has[def.key] = st;
    if (def.pet) {
      if (def.crowd) {
        st.pet = new THREE.Group(); st.pet.userData.crowd = [];
        for (let i = 0; i < def.crowd; i++) { const m = model(def.pet[0], def.pet[1] * rand(0.85, 1.15)); m.position.x = (i - (def.crowd - 1) / 2) * 1.5; m.rotation.y = rand(-0.4, 0.4); st.pet.add(m); st.pet.userData.crowd.push(m); }
      } else st.pet = model(def.pet[0], def.pet[1]);
      st.pet.position.copy(from || ball.p); st.pet.scale.setScalar(0.001); scene.add(st.pet);
    }
    if (def.make) def.make(st);
    if (def.level) def.level(st);
    if (def.arrive) def.arrive(st);
    st.el = document.createElement('div'); st.el.className = 'dc'; st.el.title = def.title + ' — ' + def.boon;
    if (files[def.key]) st.el.style.backgroundImage = 'url("' + files[def.key] + '")';
    st.bar = document.createElement('b'); const tr = document.createElement('i'); tr.appendChild(st.bar); st.el.appendChild(tr);
    live.appendChild(st.el);
    showBig(st);
    announce(def.title, def.boon); hint(def.line, 7, true); if (G.talk) G.talk('card', 0.6);
    G.pulse = 1; G.shake = Math.max(G.shake, 0.25); addScore(100 * G.depth); G.cardsGot = (G.cardsGot || 0) + 1;
    chord([0, 2, 4, 7, 9, 11], 0.12);
    return st;
  }
  // the card itself, held up where you can see it, then put away in your hand at the side
  let big = null;
  function showBig(st) {
    if (big) { big.remove(); big = null; }
    if (G.attract || !files[st.def.key] || !st.el.animate) return;
    const el = document.createElement('div'); el.id = 'cardBig'; el.style.backgroundImage = 'url("' + files[st.def.key] + '")'; document.body.appendChild(el); big = el;
    const W = innerWidth, H = innerHeight, bh = H * 0.46, bw = bh * 2 / 3, x0 = W * 0.27 - bw / 2, y0 = H * 0.5 - bh / 2;
    const r = st.el.getBoundingClientRect(), k = Math.max(0.05, r.width / bw), x1 = r.left + r.width / 2 - bw / 2, y1 = r.top + r.height / 2 - bh / 2;
    const T = 2600; st.el.style.animationDelay = (T - 250) + 'ms';
    const at = (x, y, s, rot, ry, o, offset, easing) => ({ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + s + ') rotate(' + rot + 'deg) rotateY(' + ry + 'deg)', opacity: o, offset, easing });
    const an = el.animate([
      at(W * 0.5 - bw / 2, H * 0.55 - bh / 2, 0.08, -30, 540, 0, 0, 'cubic-bezier(.2,.9,.3,1)'),
      at(x0, y0, 1.06, 4, 0, 1, 0.2, 'ease-out'),
      at(x0, y0, 1, -2, 0, 1, 0.28, 'ease-in-out'),
      at(x0, y0 - 8, 1.02, 2, 0, 1, 0.55, 'ease-in-out'),
      at(x0, y0, 1, -1, 0, 1, 0.78, 'cubic-bezier(.6,0,.8,.4)'),
      at(x1, y1, k, -4, 0, 1, 1),
    ], { duration: T, fill: 'forwards' });
    const done = () => { el.remove(); if (big === el) big = null; }; setTimeout(done, T + 600);      // even if the animation never reports back
    an.onfinish = done; an.oncancel = done; setTimeout(done, T + 400);
  }
  function drop(st) { if (st.pet) scene.remove(st.pet); if (st.def.unmake) st.def.unmake(st); if (st.ph && st.ph.g) scene.remove(st.ph.g); if (st.el) st.el.remove(); }
  // a card's time is up: what it added leaves the dream, and the card goes into the deck at the side
  function expire(st) {
    const i = owned.indexOf(st); if (i < 0) return; owned.splice(i, 1); if (has[st.def.key] === st) delete has[st.def.key];
    if (st.pet && st.pet.parent) { leaving.push({ g: st.pet, k: 1 }); st.pet = null; }
    drop(st);
    const el = document.createElement('div'); el.className = 'dc'; el.title = st.def.title; if (files[st.def.key]) el.style.backgroundImage = 'url("' + files[st.def.key] + '")';
    deck.appendChild(el); spent.push(st.def.key); deckLab.textContent = 'DECK · ' + spent.length; deckLab.classList.add('on');
    while (deck.children.length > 24) deck.firstChild.remove();
    if (G.mode === 'play') { say(st.def.title + ' FADES', 'bad', 4.2); if (A.ctx) A.tone(520, { type: 'triangle', dur: 0.5, vol: 0.1, slide: -260, wet: true }); }
  }
  function reset() {
    for (const st of owned) drop(st); owned.length = 0; for (const k in has) delete has[k];
    for (const l of leaving) scene.remove(l.g); leaving.length = 0;
    for (const g of levelStuff) scene.remove(g); levelStuff.length = 0; safe.length = 0; placed.clear(); G.cardsGot = 0;
    spent.length = 0; seenRun.clear(); deck.innerHTML = ''; deckLab.textContent = ''; deckLab.classList.remove('on'); if (big) { big.remove(); big = null; }
  }
  // a new course: what was left on the old one goes, charges come back, and everything that follows you catches up at once
  function level() {
    for (const g of levelStuff) scene.remove(g); levelStuff.length = 0; safe.length = 0; safeT = 0; airT = 0; placed.clear();
    for (const st of owned.slice()) expire(st);      // nothing follows you down: a new level starts clean
  }
  function nextCard() {
    let pool = DEFS.filter((d) => !has[d.key] && !placed.has(d.key) && !seenRun.has(d.key));      // ones you have not held this night come first
    if (!pool.length) pool = DEFS.filter((d) => !has[d.key] && !placed.has(d.key));
    if (!pool.length) return null; const d = pick(pool); placed.add(d.key); return d;
  }

  // ============================================================ every frame, after the fever has had its say
  function update(dt) {
    if (rolling() && ball.grounded && !ball.ride && !ball.plat) {
      safeT += dt; if (safeT > 0.3) { safeT = 0; safe.push({ x: ball.p.x, z: ball.p.z }); if (safe.length > 7) safe.shift(); }
    }
    // landings, for the cards that care about them
    if (rolling() && !ball.grounded && !ball.ride) airT += dt;
    else { if (airT > 0 && ball.grounded && rolling()) for (const st of owned) if (st.def.land) st.def.land(st, airT); airT = 0; }
    for (const st of owned.slice()) {
      st.t += dt;
      if (st.pet && st.pop < 1) { st.pop = Math.min(1, st.pop + dt * 1.6); st.pet.scale.setScalar(Math.max(0.001, easeOutBack(st.pop))); }
      if (st.def.update) st.def.update(st, dt);
      st.snap = false;
      if (rolling()) st.left -= dt;
      if (st.bar) { st.bar.style.transform = 'scaleX(' + clamp(st.left / st.dur, 0, 1).toFixed(3) + ')'; const low = st.left < 6; if (low !== st.low) { st.low = low; st.el.classList.toggle('low', low); } }
      if (st.left <= 0 || st.used) expire(st);
    }
    for (let i = leaving.length - 1; i >= 0; i--) { const l = leaving[i]; l.k -= dt * 2.5; l.g.position.y += dt * 6; l.g.scale.setScalar(Math.max(0.001, l.k)); if (l.k <= 0) { scene.remove(l.g); leaving.splice(i, 1); } }
  }

  // ============================================================ what the marble asks the deck
  function onHurt(amount, label) {
    const L = String(label || '');
    let st = has.stampede;
    if (st && L.startsWith('TRAMPLED')) { flash(st); ctx.course().pointAt(G.s + 2, pt); ball.v.x += pt.dx * 12; ball.v.z += pt.dz * 12; ball.v.y = Math.max(ball.v.y, 5); say('CARRIED ALONG · +' + addScore(60), 'gold'); return 0; }
    st = has.hands;
    if (st && L.startsWith('GRABBED')) { flash(st); for (let i = 0; i < 3; i++) { const k = addPickup(ball.p.x, ball.p.z, true, true); const a = rand(6.28); k.vx = Math.cos(a) * 4; k.vz = Math.sin(a) * 4; k.life = 9; } say('IT GAVE YOU SOMETHING', 'gold'); return 0; }
    st = has.shrink;
    if (st && Math.random() < 0.34) { flash(st); say('IT HIT THE THUMB INSTEAD', 'teal'); burst(st.pet.position, 10, 7, C.PINK, 0.4, 0.5); return 0; }
    st = has.moon;
    if (st && st.cd <= 0) { st.cd = 12; flash(st); say('THE SMALL MOON ATE IT', 'teal'); burst(st.pet.position, 16, 9, C.CREAM, 0.5, 0.6); sfx('chomp', 3); return 0; }
    st = has.grow;
    if (st && st.charge && !(st.big > 0)) { st.charge = false; st.big = 6; st.left = Math.min(st.left, 6.5); flash(st); say('YOU GOT ANGRY INSTEAD', 'gold'); G.shake = Math.max(G.shake, 0.6); if (A.ctx) A.tone(70, { type: 'sawtooth', dur: 0.8, vol: 0.3, slide: 60 }); return 0; }
    st = has.orbit; if (st && chain.length >= 3) { flash(st); amount = Math.max(1, Math.ceil(amount / 2)); }
    st = has.jar; if (st) { flash(st); amount = Math.max(1, amount - 2); }
    st = has.spill; if (st) st.bank = (st.bank || 0) + amount / 2;
    st = has.melt; if (st) { st.soft = true; flash(st); }
    return amount;
  }
  // off the edge with a door card: you come out of a door, back where you last had floor
  function onFall() {
    const st = has.door; if (!st || !st.charge || !safe.length) return false;
    for (let i = Math.max(0, safe.length - 4); i >= 0; i--) {
      const p = safe[i];
      if (ctx.teleport(p.x, p.z)) {
        st.charge = false; flash(st); st.left = Math.min(st.left, 3);
        const y = groundY(p.x, p.z), g = model('prop_door', 4.6); g.position.set(p.x, y, p.z); g.rotation.y = ctx.camYaw(); scene.add(g); levelStuff.push(g);
        _a.set(p.x, y + 2, p.z); burst(_a, 30, 12, C.TEAL, 0.6, 0.8); sfx('door'); G.pulse = Math.max(G.pulse, 0.8);
        say('YOU FELL THROUGH A DOOR', 'teal', 4.5); safe.length = 0;
        return true;
      }
    }
    return false;
  }
  function onDie() {
    const st = has.sleep; if (!st || st.used) return false;
    st.used = true; G.sleep = 35; ball.inv = Math.max(ball.inv, 2.5);
    if (st.pet) burst(st.pet.position, 40, 14, C.TEAL, 0.7, 1);
    announce('YOU FELL ASLEEP INSIDE THE DREAM', 'THE SPARE NIGHT IS SPENT'); G.pulse = 1; chord([0, 3, 7, 10], 0.15);
    return true;
  }
  function airHop() {
    const st = has.floaty; if (!st || !st.charge || ball.grounded || ball.ride || !rolling()) return false;
    st.charge = false; flash(st); _a.copy(ball.p).setY(ball.p.y - ball.rad); burst(_a, 12, 7, C.PINK, 0.4, 0.5); return true;
  }
  // a plain tooth has just been picked up: true if it should turn to gold on the way in
  function goldNext() {
    let st = has.madeof; if (st) G.sleep = Math.min(100, G.sleep + 0.4);
    st = has.pixel; if (st && Math.random() < 0.125) { flash(st); const k = addPickup(ball.p.x, ball.p.z, true, true); k.vx = k.vz = 0; k.vy = 6; k.grace = 0.35; k.life = 6; }
    st = has.tooth; if (!st) return false; st.n = (st.n || 0) + 1; if (st.n % 5) return false; flash(st); return true;
  }

  // ============================================================ on the course
  const makers = {
    // a card, turning in the air beside the way. some are sealed until you have done something for them.
    card(e, y) {
      const def = nextCard();
      if (!def) { for (let i = 0; i < 5; i++) { const a = i * 1.257; addPickup(e.x + Math.cos(a) * 1.3, e.z + Math.sin(a) * 1.3, true); } return null; }
      const task = e.task || 'free', need = e.n || 5;
      const g = new THREE.Group(); g.position.set(e.x, y + 2.7, e.z); scene.add(g);
      const mat = new THREE.MeshBasicMaterial({ map: tex(def.key), color: 0xffffff });
      const f1 = new THREE.Mesh(cardGeo, mat), f2 = new THREE.Mesh(cardGeo, mat), edge = new THREE.Mesh(cardGeo, edgeMat);
      f1.position.z = 0.012; f2.position.z = -0.012; f2.rotation.y = Math.PI; edge.scale.set(1.07, 1.05, 1); g.add(edge, f1, f2); g.scale.setScalar(2.7);
      const rmat = glow(2.2, 1.5, 0.4, 0.6), ring = new THREE.Mesh(ringGeo, rmat); ring.position.set(e.x, y + 0.08, e.z); ring.scale.setScalar(2.6);
      const bmat = glow(2.0, 0.9, 1.4, 0.13), beam = new THREE.Mesh(beamGeo, bmat); beam.position.set(e.x, y, e.z);
      scene.add(ring, beam);
      const extra = [ring, beam], mats = [mat, rmat, bmat];
      let open = task === 'free', t = rand(6), state = 0, ft = 0, cd = 0, prog = 0, lab = null, disc = null, lights = null, lt = 0;
      const text = { still: 'HOLD STILL', chain: 'BRING ' + need + ' TEETH', pay: 'COSTS 8 SLEEP', lights: 'TOUCH THE LIGHTS' }[task];
      if (!open) {
        mat.color.setScalar(0.28);
        lab = label(text, '#ffd76a'); lab.position.set(e.x, y + 5.6, e.z); scene.add(lab); extra.push(lab);
        if (task === 'still') { const m = glow(0.4, 2.2, 2.0, 0.45); disc = new THREE.Mesh(flatCircle, m); disc.position.set(e.x, y + 0.1, e.z); disc.scale.setScalar(0.01); scene.add(disc); extra.push(disc); mats.push(m); }
        if (task === 'lights') {
          lights = [];
          for (let i = 0; i < 3; i++) {
            const a = i * 2.094 + 0.5, x = e.x + Math.cos(a) * 3.1, z = e.z + Math.sin(a) * 3.1, ly = groundY(x, z); if (ly < -1e8 || Math.abs(ly - y) > 1.5) continue;
            const m = glow(2.2, 0.5, 1.2, 0.6), d = new THREE.Mesh(flatCircle, m); d.position.set(x, ly + 0.1, z); d.scale.setScalar(1.35); scene.add(d); extra.push(d); mats.push(m); lights.push({ x, z, m, lit: false });
          }
          if (lights.length < 2) { open = true; }
        }
      }
      const unseal = () => {
        open = true; mat.color.setScalar(1); _a.set(e.x, y + 2.7, e.z); burst(_a, 22, 10, C.GOLD, 0.5, 0.7); chord([4, 7, 11]);
        if (lab) { scene.remove(lab); lab.userData.kill(); lab = null; }
      };
      if (open && lab) unseal();
      const cleanup = () => { scene.remove(g); for (const o of extra) scene.remove(o); for (const m of mats) m.dispose(); if (lab) lab.userData.kill(); };
      return {
        update(dt, rdt) {
          t += rdt; cd -= rdt;
          if (state === 2) return;
          if (state === 1) {          // taken: up, round and gone
            ft += rdt; g.position.y += rdt * 8; g.rotation.y += rdt * 20; g.scale.setScalar(Math.max(0.01, 2.7 * (1 - ft / 0.8)));
            if (Math.random() < 0.8) emit(g.position, rand(-2, 2), rand(-1, 2), rand(-2, 2), C.GOLD, 0.4, 0.5);
            if (ft > 0.8) { burst(g.position, 30, 13, C.GOLD, 0.6, 0.8); cleanup(); state = 2; this.dead = true; }
            return;
          }
          g.rotation.y = t * 1.1; g.position.y = y + 2.7 + Math.sin(t * 2) * 0.25;
          ring.rotation.y = -t * 0.6; rmat.opacity = (open ? 0.5 : 0.28) + 0.25 * Math.sin(t * 4); bmat.opacity = open ? 0.15 : 0.07;
          if (!rolling() || G.attract) return;
          const dx = ball.p.x - e.x, dz = ball.p.z - e.z, d2 = dx * dx + dz * dz, lvl = Math.abs(ball.p.y - ball.rad - y) < 4.5;
          if (!open) {
            if (task === 'still') {
              prog = d2 < 10 && lvl && ball.grounded && speedXZ() < 1.8 ? prog + dt / 1.5 : Math.max(0, prog - dt * 0.8);
              disc.scale.setScalar(Math.max(0.01, prog * 3)); if (prog >= 1) unseal();
            } else if (task === 'chain') {
              if (d2 < 18 && lvl) {
                if (chain.length >= need) unseal();
                else if (!prog) {           // never a dead end: it lays out exactly what you are short of, once, in a ring round itself
                  prog = 1; cd = 6; const n = need - chain.length; say('SHORT BY ' + n + ' · IT LENDS YOU THE REST', 'gold', 4);
                  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; addPickup(e.x + Math.cos(a) * 3.4, e.z + Math.sin(a) * 3.4, false); }
                } else if (cd <= 0) { cd = 6; say(need - chain.length + ' MORE TEETH', 'bad'); }
              }
            } else if (task === 'pay') {
              if (d2 < 8 && lvl) { if (G.sleep > 22) { G.sleep -= 8; say('−8 SLEEP', 'bad'); unseal(); } else if (cd <= 0) { cd = 3; say('TOO TIRED TO PAY', 'bad'); } }
            } else if (task === 'lights') {
              let n = 0; if (lt > 0) { lt -= dt; if (lt <= 0) for (const l of lights) { l.lit = false; l.m.color.setRGB(2.2, 0.5, 1.2); } }
              for (const l of lights) {
                const lx = ball.p.x - l.x, lz = ball.p.z - l.z;
                if (!l.lit && lvl && lx * lx + lz * lz < 7.3) { l.lit = true; l.m.color.setRGB(2.4, 1.8, 0.4); if (lt <= 0) lt = 25; sfx('collect', 6); }
                if (l.lit) n++; l.m.opacity = 0.5 + 0.3 * Math.sin(t * 6 + l.x);
              }
              if (n === lights.length) { for (const l of lights) l.m.opacity = 0; unseal(); }
            }
            if (!open) return;
          }
          if (d2 < 7.5 && lvl) {
            state = 1; ft = 0; for (const o of extra) o.visible = false;
            _a.set(e.x, y + 4, e.z); give(def, _a);
          }
        },
        kill() { if (state !== 2) { cleanup(); state = 2; } },
      };
    },
    // which way is which, where the road forks: a word in the air and three arrows on the floor
    way(e, y) {
      const dx = e.dx || 0, dz = e.dz || 0;      // no words over the roads: the arrows and the painting on the floor say enough
      const mat = e.gold ? glow(2.4, 1.7, 0.3, 0.6) : glow(2.2, 0.5, 1.4, 0.6), ch = [];
      for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(chevGeo, mat.clone()); m.position.set(e.x + dx * (k - 1) * 1.7, y + 0.09, e.z + dz * (k - 1) * 1.7); m.rotation.y = Math.atan2(dx, dz); m.scale.setScalar(1.15); scene.add(m); ch.push(m); }
      let t = rand(6);
      return {
        update(dt, rdt) { t += rdt; for (let k = 0; k < 3; k++) ch[k].material.opacity = 0.25 + 0.55 * Math.max(0, Math.sin(t * 5 - k * 1.1)); },
        kill() { for (const m of ch) { scene.remove(m); m.material.dispose(); } mat.dispose(); },
      };
    },
  };

  return { makers, give: (key, from) => (BY[key] ? give(BY[key], from) : null), reset, level, update, onHurt, onFall, onDie, airHop, goldNext, owned, has, DEFS };
}
