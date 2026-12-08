// fever.js — the fever itself: a thermometer, a director that prescribes symptoms, the symptoms,
// the weather inside your eye (post-fx), a voice, intrusive thoughts and a HUD that lies to you.
export function createFever(ctx) {
  const {
    THREE, R, BALL_R, scene, G, F, player, playerWorld, lib, chain, clocks, hands, hud, A, dream, liquidU, flatCircle,
    emit, burst, sfx, announce, popup, addScore, addPickup, hurt, spawnClock, spawnHand, killClock, freeTooth,
    getShadow, freeShadow, putShadow, trailPos, C,
  } = ctx;
  const { rand, pick, clamp, lerp, damp, V, anyTangent, arcDist, tangentToward, moveAlong, orient, place, easeOutBack } = ctx.h;
  const $ = (id) => document.getElementById(id);
  const _a = V(), _b = V(), _c = V();
  const Y = V(0, 1, 0), Z = V(0, 0, 1);
  const du = dream.uniforms;

  // what the dream is like when nothing is wrong with it
  const F0 = { ...F, cam: null };
  const FX0 = { flip: 1, tiles: 1, kal: 0, inv: 0, melt: 0, hue: 0, dbl: 0, pix: 0, swirl: 0, zoom: 0, scan: 0.16, post: 0, heat: 0, over: 0 };
  const T = { ...FX0 };
  const CAMS = {
    small: { H: 5.4, B: 6.6, ahead: 4, lookH: 1.1, yk: 0.3 },
    big: { H: 12.5, B: 25, ahead: 7, lookH: 4, yk: 0.3 },
    worm: { H: 2.3, B: 7.6, ahead: 9, lookH: 2.4, yk: 0.9 },
    fp: { H: 1.95, B: -1.75, ahead: 11, lookH: 2.1, yk: 1 },
    orbit: { H: 36, B: 8, ahead: 0.5, lookH: 0, yk: 0.3 },
  };

  const S = {
    temp: 37, peak: 37, t: 0, heat: 0, next: 6, auraNext: 24, active: [], recent: [], survived: 0, count: 0, seen: new Set(),
    acc: 0, thoughtT: 9, flashT: 18, lieT: 14, lie: null, dying: false, last: '', voice: true,
  };
  try { S.voice = localStorage.getItem('molar_voice') !== '0'; } catch (e) { /* private mode */ }
  const hot = () => S.temp - 37;

  // ============================================================ small tools
  function aheadPt(dist, spread = 0.6) {
    const p = player.p.clone(); _b.copy(player.h).applyAxisAngle(player.p, rand(-spread, spread)); moveAlong(p, _b, dist); return p;
  }
  const above = (h = 3) => _a.copy(playerWorld).addScaledVector(player.p, h);
  function disc(mat, radius) { const m = new THREE.Mesh(flatCircle, mat); m.scale.setScalar(radius); m.renderOrder = 1; return m; }
  function putFlat(m, dir, h = 0.09) { m.position.copy(dir).multiplyScalar(R + h); m.quaternion.setFromUnitVectors(Y, dir); }
  // any model → a group whose longest side is 1, standing on y = 0
  function unitOf(src) {
    const m = src.clone(true); m.position.set(0, 0, 0); m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m); const size = box.getSize(V()), c = box.getCenter(V());
    const k = 1 / Math.max(size.x, size.y, size.z, 1e-6);
    const inner = new THREE.Group(); inner.add(m); inner.scale.setScalar(k); inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    const g = new THREE.Group(); g.add(inner); return g;
  }
  const unit = (name) => unitOf(lib[name]);

  const warnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.2, 0.55), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const light = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const goldLight = light(1.6, 1.2, 0.4, 0.3), tealLight = light(0.3, 1.6, 1.5, 0.3), pinkLight = light(1.8, 0.3, 0.9, 0.3), coneLight = light(1.8, 0.3, 0.9, 0.1);
  const pillarGeo = new THREE.CylinderGeometry(1.15, 1.15, 60, 20, 1, true); pillarGeo.translate(0, 30, 0);
  const coneGeo = new THREE.CylinderGeometry(0.8, 5, 26, 28, 1, true); coneGeo.translate(0, 13, 0);
  const ropeGeo = new THREE.TorusGeometry(1, 0.011, 6, 128);
  const ropeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.5, 1.8) });
  const ringGeo = new THREE.RingGeometry(0.9, 1, 48); ringGeo.rotateX(-Math.PI / 2);
  const wordGeo = new THREE.PlaneGeometry(5, 2.5);
  const echoMat = new THREE.MeshBasicMaterial({ color: 0x1a0030, transparent: true, opacity: 0.62, depthWrite: false });
  const nightMat = new THREE.MeshStandardMaterial({ color: 0x06030a, roughness: 0.3, metalness: 0.7, emissive: 0x2a0016, emissiveIntensity: 0.5 });

  // things the fever can enlarge, or send migrating
  const things = [];
  function addThing(title, make, o = {}) { things.push({ title, make, herd: o.herd !== false, size: o.size || 3.4 }); }
  addThing('BATHTUB', () => unit('prop_bathtub'), { size: 4 });
  addThing('PIANO', () => unit('prop_piano'), { size: 4.2 });
  addThing('BED', () => unit('fever_bed'), { size: 4.6 });
  addThing('CHAIR', () => unit('fever_chair'), { size: 2.8 });
  addThing('DOOR', () => unit('prop_door'), { size: 4 });
  addThing('TELEPHONE', () => unit('fever_phone'), { size: 2.6 });
  addThing('ALARM CLOCK', () => unit('clock'), { herd: false });
  addThing('TOOTH', () => unit('tooth'), { herd: false });
  addThing('FLAMINGO', () => unit('prop_flamingo'), { herd: false });

  // ============================================================ sound and voice
  const loud = () => A.ctx && !G.attract;
  function thud(v = 1) { if (!loud()) return; A.tone(72, { dur: 0.35, vol: 0.4 * v, slide: -40 }); A.noise({ dur: 0.25, vol: 0.3 * v, freq: 180, type: 'lowpass' }); }
  function sting() {
    if (!loud()) return;
    A.tone(A.nf(6, -1), { type: 'sawtooth', dur: 0.5, vol: 0.12, slide: -60, wet: true });
    A.tone(A.nf(3, -1), { type: 'square', dur: 0.6, vol: 0.06, when: 0.08, wet: true });
    A.noise({ dur: 0.35, vol: 0.12, freq: 2600, slide: -2200, q: 1.2, wet: true });
  }
  function chime(deg = 4) { if (!loud()) return; A.tone(A.nf(deg, 1), { type: 'triangle', dur: 0.4, vol: 0.14, wet: true }); A.tone(A.nf(deg + 2, 1), { type: 'triangle', dur: 0.5, vol: 0.1, when: 0.07, wet: true }); }
  function whoosh(v = 1) { if (!loud()) return; A.noise({ dur: 0.45, vol: 0.2 * v, freq: 500, slide: 2400, q: 1.5 }); }
  function shatter() {
    if (!loud()) return;
    for (let i = 0; i < 7; i++) A.tone(rand(1800, 5200), { type: 'triangle', dur: rand(0.1, 0.4), vol: 0.07, when: i * 0.02, wet: true });
    A.noise({ dur: 0.3, vol: 0.3, freq: 5000, q: 0.7, type: 'highpass' });
  }
  function neigh() { if (!loud()) return; A.tone(900, { type: 'sawtooth', dur: 0.7, vol: 0.12, slide: -520, wet: true }); A.tone(1350, { type: 'square', dur: 0.5, vol: 0.05, slide: -800, when: 0.05 }); }

  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  let voice = null;
  function pickVoice() {
    if (!synth) return; const vs = synth.getVoices();
    voice = vs.find((v) => /whisper/i.test(v.name)) || vs.find((v) => /zarvox|trinoids|bad news|cellos|bahh/i.test(v.name)) || vs.find((v) => /^en/i.test(v.lang)) || null;
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice); }
  function say(text, o = {}) {
    if (!synth || !S.voice || A.muted || G.attract) return;
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text).toLowerCase());
      if (voice) u.voice = voice;
      u.rate = o.rate || 0.82; u.pitch = o.pitch || 0.5; u.volume = o.vol || 0.7;
      synth.speak(u);
    } catch (e) { /* the voice is optional */ }
  }
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyV' || e.repeat) return;
    S.voice = !S.voice; try { localStorage.setItem('molar_voice', S.voice ? '1' : '0'); } catch (err) { /* ignore */ }
    if (!S.voice && synth) synth.cancel();
    thought(S.voice ? 'the voices are back' : 'the voices have agreed to stop', 2.5);
  });

  // ============================================================ captions, flashes, lies
  const THOUGHTS = [
    'did you leave the oven on inside the moon', 'you can hear your own eyelid', 'the teeth are counting you back',
    'somebody has moved the horizon two inches to the left', 'it is always 3:07 in the bathtub', 'you were told about the flamingos',
    'the jar is the only thing you own', 'this is the part of the dream with the paperwork', "your name is on the tip of the moon's tongue",
    'the ceiling fan knows', 'do not swallow', 'the pillow is warm on both sides', 'you have been asleep for nine years or four minutes',
    'a telephone is ringing in a room you do not have', 'the palm trees are only for show', 'you can taste purple',
    'someone is holding your place in the queue', 'the grid goes all the way down', 'eyes do not have knees. good.',
    'the alligator is thinking about you', 'your temperature has its own temperature', 'that was not a bird', 'remember to blink. you cannot.',
    'the gorilla sends his regards', 'it is rude to stare. you have no choice.', 'the moon is chewing with its mouth open',
    'there is a second jar. do not ask.', "every chrome ball is somebody's uncle", 'the sunset has been going on for some time now',
    'hold still. hold still. hold still.', 'the water in the jar is not water', 'you left yourself on the bus',
    'a polar bear has your telephone', 'the checkerboard is winning', 'you are being remembered incorrectly',
    'the eagle has read your file', 'the stairs only go sideways tonight', 'one of these teeth is yours', 'it is nearly morning somewhere worse',
    'the doors are all the same door wearing hats', 'you were not always round', 'the laser grid is load bearing',
    'do not look at the big cone', 'somebody is drinking from your jar', 'the fish have filed a complaint', 'this never happened last time',
  ];
  const FLASHES = ['MOLAR', 'SWALLOW', 'TUESDAY', 'WET', "DON'T", 'BEHIND YOU', 'CHEW', '37', 'HELLO', 'LOOK', 'GUMS', 'FLOSS', 'SOON', 'TEETH', 'AWAKE?', 'NO', 'JAR', 'MOIST', 'BLINK', 'OPEN WIDE'];
  const SLEEP_LIES = ['SOUP', 'SLEEP?', 'TEETH', 'PATIENCE', 'OXYGEN', 'MONDAY', 'PEELS', 'REGRET', 'JUICE', 'DO NOT LOOK'];
  const BEST_LIES = ['BEST 999,999,999', 'BEST: SOMEONE ELSE', 'WORST 0', 'BEST BEFORE TUESDAY', 'THE MOON IS AHEAD OF YOU'];
  const TOW_LIES = ['TEETH IN TOE', 'EELS IN TOW', 'TEETH IN DEBT', 'WITNESSES', 'REGRETS IN TOW', 'TEETH (NOT YOURS)'];
  const WARN_LIES = ['YOU ARE ASLEEP', "IT'S FINE", 'LOOK BEHIND YOU', 'THIS IS NORMAL', 'DRINK WATER', 'YOU ARE BEING WATCHED KINDLY'];
  const CALLS = ["hello. it's the moon. i'm outside.", 'this is your tongue. where are you.', 'please hold. your dream is important to us.', 'we have found your legs.', 'do not hang up. do not hang up.', "it's for the flamingo."];

  let thoughtTimer = 0;
  function thought(text, secs = 4.2) { const el = $('thought'); if (!el || G.attract) return; el.textContent = text; el.classList.add('on'); thoughtTimer = secs; }
  function flash(word) {
    const el = $('flash'); if (!el || G.attract) return;
    el.textContent = word; el.style.transform = `translate(-50%,-50%) rotate(${rand(-9, 9).toFixed(1)}deg) scale(${rand(0.8, 1.35).toFixed(2)})`;
    el.classList.add('on'); setTimeout(() => el.classList.remove('on'), rand(70, 130));
  }
  const towEl = $('chain') ? $('chain').querySelector('small') : null;
  function endLie() {
    if (!S.lie) return; S.lie = null;
    $('sleepLabel').textContent = 'SLEEP'; hud.score = -1; hud.best = -1; $('sleepBar').classList.remove('lie');
    if (towEl) towEl.textContent = 'TEETH IN TOW';
    $('wakeWarn').textContent = 'YOU ARE WAKING UP'; $('wakeWarn').classList.remove('lie');
  }
  function startLie() {
    endLie();
    const kind = pick(['label', 'label', 'score', 'best', 'bar', 'tow', 'warn']);
    S.lie = { kind, t: rand(2.5, 4.5) };
    if (kind === 'label') $('sleepLabel').textContent = pick(SLEEP_LIES);
    else if (kind === 'score') hud.score = -1;
    else if (kind === 'best') $('best').textContent = pick(BEST_LIES);
    else if (kind === 'bar') $('sleepBar').classList.add('lie');
    else if (kind === 'tow' && towEl) towEl.textContent = pick(TOW_LIES);
    else if (kind === 'warn') { $('wakeWarn').textContent = pick(WARN_LIES); $('wakeWarn').classList.add('lie'); }
  }
  function roman(n) {
    if (n <= 0 || n >= 4000) return String(n);
    const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = ''; for (const [v, r] of t) while (n >= v) { s += r; n -= v; } return s;
  }
  function scoreText(n) {
    if (S.lie && S.lie.kind === 'score') return n < 4000 ? roman(n) || 'NIL' : '0x' + n.toString(16).toUpperCase();
    return n.toLocaleString();
  }

  // ============================================================ the wallpaper that comes in at the edges
  const overlayTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#12e0d0'; g.fillRect(0, 0, 512, 512);
    const cols = ['#ff2e97', '#ffe14d', '#0d0221', '#ffffff', '#7a2cff'];
    for (let i = 0; i < 46; i++) {
      const x = rand(512), y = rand(512), s = rand(14, 46); g.save(); g.translate(x, y); g.rotate(rand(6.28)); g.fillStyle = g.strokeStyle = pick(cols); g.lineWidth = 6; g.lineCap = 'round';
      const k = (Math.random() * 4) | 0;
      if (k === 0) { g.beginPath(); g.moveTo(0, -s); g.lineTo(s, s); g.lineTo(-s, s); g.closePath(); g.fill(); }
      else if (k === 1) { g.beginPath(); for (let j = 0; j < 5; j++) g.lineTo(j * s * 0.5 - s, j % 2 ? -s * 0.4 : s * 0.4); g.stroke(); }
      else if (k === 2) { g.beginPath(); g.arc(0, 0, s * 0.5, 0, 6.28); g.fill(); }
      else { g.fillRect(-s * 0.6, -4, s * 1.2, 8); }
      g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  du.tOver.value = overlayTex;

  // ============================================================ the card, the pills
  const cardArt = {};
  function showCard(s) {
    const el = $('card'); if (!el || G.attract) return;
    const art = $('cardArt'); const url = cardArt[s.id];
    art.style.backgroundImage = url ? `url("${url}")` : 'linear-gradient(160deg, #7a2cff 0%, #ff2e97 55%, #ffb01f 100%)';
    art.textContent = url ? '' : '?';
    $('cardNo').textContent = s.def.aura ? 'AURA' : 'SYMPTOM ' + (roman(S.count) || S.count);
    $('cardTitle').textContent = s.title;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  // the same card, for things that are not symptoms
  const artSeen = new Set();
  function showArt(key, no, title, once = true) {
    const el = $('card'); if (!el || G.attract || !cardArt[key] || (once && artSeen.has(key))) return;
    artSeen.add(key);
    const art = $('cardArt'); art.style.backgroundImage = `url("${cardArt[key]}")`; art.textContent = '';
    $('cardNo').textContent = no; $('cardTitle').textContent = title;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  let pillsDirty = true; const pillEls = [];
  function renderPills() {
    const box = $('symptoms'); if (!box) return;
    if (pillsDirty) {
      pillsDirty = false; box.innerHTML = ''; pillEls.length = 0;
      for (const s of S.active) {
        const d = document.createElement('div'); d.className = 'pill' + (s.def.aura ? ' aura' : ''); d.textContent = s.title;
        const bar = document.createElement('i'); d.appendChild(bar); box.appendChild(d); pillEls.push({ s, bar });
      }
    }
    for (const p of pillEls) p.bar.style.width = (p.s.dur ? clamp(1 - p.s.t / p.s.dur, 0, 1) * 100 : 100).toFixed(0) + '%';
  }

  // ============================================================ director
  const defs = {}, order = [];
  function register(id, def) { def.id = id; defs[id] = def; if (!order.includes(id)) order.push(id); }
  const active = (id) => S.active.find((s) => s.id === id);
  function canStart(def) {
    if (S.temp < (def.min || 37) || active(def.id) || S.recent.includes(def.id)) return false;
    if (def.ok && !def.ok()) return false;
    for (const s of S.active) {
      if (def.group && s.def.group === def.group) return false;
      if (def.bad && def.bad.includes(s.id)) return false;
      if (s.def.bad && s.def.bad.includes(def.id)) return false;
    }
    return true;
  }
  function start(id, force = false) {
    const def = defs[id]; if (!def || (!force && !canStart(def))) return null;
    if (active(id)) return null;
    const s = { id, def, t: 0, dur: Array.isArray(def.dur) ? rand(def.dur[0], def.dur[1]) : def.dur || 0, d: {}, title: '' };
    if (def.pre) def.pre(s);
    s.title = typeof def.title === 'function' ? def.title(s) : def.title;
    S.active.push(s); S.recent.push(id); if (S.recent.length > 6) S.recent.shift();
    S.seen.add(id); S.last = s.title; pillsDirty = true;
    if (def.start) def.start(s);
    if (def.aura) { thought(s.title.toLowerCase(), 3.2); if (Math.random() < 0.5) say(s.title, { vol: 0.5 }); whoosh(0.5); if (cardArt[id]) showCard(s); }
    else {
      S.count++;
      announce(s.title, def.sub || ''); const line = $('announce').firstChild; if (line && line.classList) line.classList.add('symptom');
      showCard(s); say(s.title); sting(); G.pulse = Math.max(G.pulse, 0.5);
    }
    return s;
  }
  function stop(s, reward = true) {
    const i = S.active.indexOf(s); if (i < 0) return;
    S.active.splice(i, 1); pillsDirty = true;
    if (s.def.end) s.def.end(s);
    if (!s.def.aura) S.next = Math.max(S.next, 2.2);
    if (reward && !s.def.aura && G.mode === 'play') {
      S.survived++; G.sleep = Math.min(100, G.sleep + 4);
      const v = addScore(50); popup('SYMPTOM PASSED +' + v, above(4), 'teal'); chime(2);
    }
  }
  function stopAll() { for (const s of S.active.slice()) stop(s, false); }
  function startRandom(aura) {
    const c = order.filter((id) => !!defs[id].aura === aura && canStart(defs[id]));
    if (!c.length) return null;
    const bag = []; for (const id of c) { bag.push(id); if (!S.seen.has(id)) bag.push(id, id); }
    return start(pick(bag));
  }

  // ============================================================ symptoms
  register('rain', {
    title: 'THE DENTIST IS EMPTYING HIS POCKETS', sub: 'MIND YOUR HEAD', min: 37, dur: [13, 17],
    start(s) { s.d.drops = []; s.d.next = 0.7; },
    update(s, dt) {
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 1.6) {
        d.next = rand(0.32, 0.78) / (1 + hot() * 0.25);
        const dir = Math.random() < 0.35 ? aheadPt(player.speed * 1.25, 0.06) : aheadPt(rand(5, 24), 0.9);
        const holder = new THREE.Group(); const m = unit('tooth'); m.scale.setScalar(rand(3.4, 5)); holder.add(m);
        const mark = disc(warnMat, 0.4); putFlat(mark, dir); scene.add(holder, mark);
        orient(holder, dir, anyTangent(dir).applyAxisAngle(dir, rand(6.28)));
        d.drops.push({ dir, t: 0, holder, m, mark, landed: false, spin: rand(-3, 3) });
      }
      for (let i = d.drops.length - 1; i >= 0; i--) {
        const o = d.drops[i]; o.t += dt;
        if (!o.landed) {
          const k = clamp(o.t / 1.25, 0, 1);
          place(o.holder, o.dir, 46 * (1 - k * k)); o.m.rotation.y += o.spin * dt; o.mark.scale.setScalar(0.4 + 2.3 * k);
          if (k >= 1) {
            o.landed = true; o.t = 0; scene.remove(o.mark);
            _a.copy(o.dir).multiplyScalar(R + 0.5); burst(_a, 16, 9, C.WHITE, 0.6, 0.6, 20);
            const dP = arcDist(o.dir, player.p);
            if (dP < 20) { G.shake = Math.max(G.shake, 0.6 * (1 - dP / 20)); thud(1 - dP / 20); }
            if (dP < 2.7 && player.y < 3.2) hurt(12, 'BONK', 0.3);
            // a broken molar is still teeth
            const n = 1 + (Math.random() < 0.5 ? 1 : 0);
            for (let j = 0; j < n; j++) { const k2 = addPickup(o.dir, false, true); anyTangent(k2.dir, k2.vdir).applyAxisAngle(k2.dir, rand(6.28)); k2.vel = rand(3, 7); k2.life = 9; }
          }
        } else {
          const k = clamp(o.t / 0.35, 0, 1); o.holder.scale.setScalar(Math.max(0.001, 1 - k)); place(o.holder, o.dir, -k * 1.5);
          if (k >= 1) { scene.remove(o.holder); d.drops.splice(i, 1); }
        }
      }
    },
    end(s) { for (const o of s.d.drops) { scene.remove(o.holder); scene.remove(o.mark); } s.d.drops.length = 0; },
  });

  register('rope', {
    title: 'THE HORIZON IS A SKIPPING ROPE', sub: 'JUMP IT', min: 37, dur: [14, 18],
    start(s) {
      const d = s.d; d.ax = player.h.clone(); d.th = 0.03; d.dirn = 1; d.wait = 1.1; d.prev = null; d.near = false;
      d.mesh = new THREE.Mesh(ropeGeo, ropeMat); d.mesh.frustumCulled = false; scene.add(d.mesh);
    },
    update(s, dt) {
      const d = s.d;
      if (d.wait > 0) d.wait -= dt;
      else {
        d.th += d.dirn * 0.62 * dt;
        if (d.th > Math.PI - 0.03) { d.th = Math.PI - 0.03; d.dirn = -1; d.wait = 0.5; }
        if (d.th < 0.03) { d.th = 0.03; d.dirn = 1; d.wait = 0.5; }
      }
      const rr = R + 0.55 + 0.2 * Math.sin(s.t * 9);
      d.mesh.position.copy(d.ax).multiplyScalar(rr * Math.cos(d.th));
      d.mesh.scale.setScalar(Math.max(0.01, rr * Math.sin(d.th)));
      d.mesh.quaternion.setFromUnitVectors(Z, d.ax);
      const side = d.th - Math.acos(clamp(player.p.dot(d.ax), -1, 1));
      if (d.prev !== null && side * d.prev < 0 && Math.abs(side) < 0.5) {
        if (player.y < 0.75) hurt(13, 'TRIPPED', 0.4);
        else { const v = addScore(30); popup('SKIPPED +' + v, above(), 'teal'); G.sleep = Math.min(100, G.sleep + 2); chime(5); }
      }
      d.prev = side;
      if (Math.abs(side) < 0.32 && !d.near) { d.near = true; whoosh(); } else if (Math.abs(side) > 0.45) d.near = false;
    },
    end(s) { scene.remove(s.d.mesh); },
  });

  register('mirror', { title: 'LEFT IS A RUMOUR', sub: '', min: 37, dur: [12, 16], group: 'flip', update() { T.flip = -1; } });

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
  register('words', {
    title: 'LANGUAGE HAS ESCAPED', sub: 'TOUCH YES · NEVER NO', min: 37, dur: [15, 19],
    start(s) { s.d.list = []; s.d.next = 0.8; },
    update(s, dt) {
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && s.t < s.dur - 3) {
        d.next = rand(0.7, 1.2);
        const r = Math.random(); const word = r < 0.45 ? 'YES' : r < 0.86 ? 'NO' : pick(['MAYBE', 'TEETH', 'LATER', 'MOIST', 'HELLO']);
        const lie = S.temp > 39.3 && Math.random() < 0.4;
        const col = word === 'YES' ? (lie ? '#ff2e58' : '#1ef2e3') : word === 'NO' ? (lie ? '#1ef2e3' : '#ff2e58') : '#ffb01f';
        const mat = new THREE.MeshBasicMaterial({ map: wordTexture(word, col), transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(1.5, 1.5, 1.5) });
        const mesh = new THREE.Mesh(wordGeo, mat); const holder = new THREE.Group(); holder.add(mesh); scene.add(holder);
        d.list.push({ dir: aheadPt(rand(12, 24), 0.75), holder, mesh, mat, word, t: 0, ph: rand(6.28) });
      }
      for (let i = d.list.length - 1; i >= 0; i--) {
        const w = d.list[i]; w.t += dt;
        const k = clamp(w.t / 0.3, 0, 1), out = clamp((7 - w.t) / 0.4, 0, 1);
        place(w.holder, w.dir, 0); orient(w.holder, w.dir, tangentToward(w.dir, player.p, _a));
        w.mesh.scale.setScalar(Math.max(0.001, easeOutBack(k) * out * (1 + 0.06 * Math.sin(s.t * 8 + w.ph))));
        w.mesh.position.y = 2.1 + Math.sin(s.t * 3 + w.ph) * 0.2;
        let gone = w.t > 7;
        if (!gone && arcDist(w.dir, player.p) < 2.0 && player.y < 3) {
          gone = true; _a.copy(w.dir).multiplyScalar(R + 2);
          if (w.word === 'YES') { const v = addScore(40); G.sleep = Math.min(100, G.sleep + 3); popup('YES +' + v, _a, 'teal'); burst(_a, 14, 8, C.TEAL, 0.5, 0.6); chime(4); }
          else if (w.word === 'NO') { hurt(9, 'NO', 0.2); burst(_a, 14, 8, C.RED, 0.5, 0.6); }
          else { const v = addScore(15); popup(w.word + '? +' + v, _a, 'gold'); burst(_a, 10, 7, C.GOLD, 0.5, 0.6); if (Math.random() < 0.5) addPickup(aheadPt(6, 0.4), true); }
        }
        if (gone) { scene.remove(w.holder); w.mat.dispose(); d.list.splice(i, 1); }
      }
    },
    end(s) { for (const w of s.d.list) { scene.remove(w.holder); w.mat.dispose(); } s.d.list.length = 0; },
  });

  register('floaty', {
    title: 'GRAVITY IS HAVING A LIE DOWN', sub: 'THE GOLD ONES FLOAT', min: 37, dur: [12, 15], group: 'grav',
    start(s) { s.d.next = 0; s.d.n = 0; },
    update(s, dt) {
      F.grav = 0.3; F.jump = 1.12; F.floatTeeth = true;
      const d = s.d; d.next -= dt;
      if (d.next <= 0 && d.n < 16 && s.t < s.dur - 3) { d.next = 0.55; d.n++; const k = addPickup(aheadPt(rand(8, 26), 0.8), true); k.alt = rand(3.5, 8); }
    },
  });

  register('hands', {
    title: 'A SHOW OF HANDS', sub: '', min: 37.3, dur: [9, 12],
    start(s) { s.d.next = 0.2; },
    update(s, dt) { s.d.next -= dt; if (s.d.next <= 0) { s.d.next = rand(0.45, 0.8); if (hands.length < 9) spawnHand(); } },
  });

  register('echo', {
    title: 'YOU, BUT EARLIER', sub: 'DO NOT MEET YOURSELF', min: 37.5, dur: [15, 19],
    start(s) {
      const n = S.temp > 39.5 ? 3 : S.temp > 38.4 ? 2 : 1; s.d.list = [];
      for (let i = 0; i < n; i++) {
        const holder = new THREE.Group(); const ball = new THREE.Mesh(ctx.jarGeo, echoMat); ball.renderOrder = 3;
        const eye = lib.eyeball.clone(true); eye.position.set(0, 0, 0); eye.scale.setScalar(1.56); holder.add(eye, ball); scene.add(holder);
        s.d.list.push({ holder, eye, dir: V(), D: 24 + 19 * i, sh: getShadow(1.4) });
      }
    },
    update(s) {
      for (const e of s.d.list) {
        trailPos(e.D, e.dir);
        const k = clamp(s.t / 1.5, 0, 1) * clamp((s.dur - s.t) / 0.6, 0, 1);
        e.holder.scale.setScalar(Math.max(0.001, k)); place(e.holder, e.dir, BALL_R); e.eye.lookAt(playerWorld); putShadow(e.sh, e.dir, k);
        if (k >= 1 && arcDist(e.dir, player.p) < 2.3 && player.y < 2.6) hurt(13, 'YOU AGAIN', 0.4);
      }
    },
    end(s) { for (const e of s.d.list) { scene.remove(e.holder); freeShadow(e.sh); } s.d.list.length = 0; },
  });

  register('shrink', {
    title: 'YOU ARE THE SIZE OF AN APOLOGY', sub: '', min: 37.5, dur: [12, 15], group: 'size', bad: ['worm', 'firstperson', 'orbit'],
    update() { F.size = 0.42; F.speed = 1.1; F.fragile = 1.5; F.cam = CAMS.small; },
  });

  register('phone', {
    title: "IT'S FOR YOU", sub: 'ANSWER IT', min: 37.5, dur: 15,
    start(s) {
      const d = s.d; d.dir = aheadPt(rand(24, 32), 1.1); d.holder = new THREE.Group();
      d.m = unit('fever_phone'); d.m.scale.setScalar(3); d.holder.add(d.m);
      d.pillar = new THREE.Mesh(pillarGeo, goldLight); d.holder.add(d.pillar);
      place(d.holder, d.dir, 0); orient(d.holder, d.dir, tangentToward(d.dir, player.p, _a)); scene.add(d.holder); d.ring = 0; d.shake = 0;
    },
    update(s, dt) {
      const d = s.d; const dP = arcDist(d.dir, player.p); d.ring -= dt;
      if (d.ring <= 0) { d.ring = 1.5; sfx('ring', clamp(1.4 - dP / 34, 0.25, 1.2)); d.shake = 0.6; }
      d.shake = Math.max(0, d.shake - dt);
      d.m.rotation.z = d.shake > 0 ? Math.sin(s.t * 70) * 0.12 : 0; d.m.position.y = d.shake > 0 ? Math.abs(Math.sin(s.t * 30)) * 0.3 : 0;
      const w = 1 + 0.15 * Math.sin(s.t * 6); d.pillar.scale.set(w, 1, w);
      orient(d.holder, d.dir, tangentToward(d.dir, player.p, _a));
      if (dP < 2.4 && player.y < 3) {
        G.sleep = Math.min(100, G.sleep + 12); const v = addScore(150);
        _a.copy(d.dir).multiplyScalar(R + 3); popup('HELLO? +' + v, _a, 'gold'); burst(_a, 26, 10, C.GOLD, 0.6, 0.8);
        const line = pick(CALLS); say(line, { rate: 0.9, pitch: 0.3 }); thought('“' + line + '”', 5); chime(6);
        stop(s, true);
      }
    },
    timeout(s) { announce('MISSED CALL', 'THE CLOCKS HEARD IT'); G.sleep -= 6; for (let i = 0; i < 3; i++) spawnClock(); return false; },
    end(s) { scene.remove(s.d.holder); },
  });

  register('ice', {
    title: 'EVERYTHING HAS BEEN POLISHED', sub: '', min: 37.5, dur: [11, 14], group: 'steer',
    update() { F.slide = 1; F.frozen = true; F.speed = 1.12; },
  });

  register('stampede', {
    title: 'THE FURNITURE IS MIGRATING', sub: 'GIVE WAY', min: 38, dur: [12, 15],
    start(s) {
      const d = s.d; d.Q = player.p.clone(); const hh = player.h.clone(); moveAlong(d.Q, hh, 26);
      d.ax = hh.clone(); if (Math.random() < 0.5) d.ax.negate();
      d.T = V().crossVectors(d.ax, d.Q).normalize(); d.th = -rand(1.05, 1.3); d.list = []; d.rumble = 0;
      const herd = things.filter((t) => t.herd);
      for (let i = 0; i < 13; i++) {
        const th = pick(herd); const holder = new THREE.Group(); const m = th.make(); m.scale.setScalar(th.size * rand(0.8, 1.2)); holder.add(m); scene.add(holder);
        d.list.push({ holder, m, off: -i * 0.07 - rand(0.05), lat: rand(-0.16, 0.16), ph: rand(6.28), dir: V(), sh: getShadow(1.6) });
      }
    },
    update(s, dt) {
      const d = s.d; d.th += 0.6 * dt; let nearest = 99;
      const vis = clamp(s.t / 0.5, 0, 1) * clamp((s.dur - s.t) / 0.6, 0, 1);
      for (const o of d.list) {
        const a = d.th + o.off, c = Math.cos(a), sn = Math.sin(a);
        o.dir.copy(d.Q).multiplyScalar(c).addScaledVector(d.T, sn).addScaledVector(d.ax, o.lat + 0.03 * Math.sin(s.t * 2 + o.ph)).normalize();
        _a.copy(d.Q).multiplyScalar(-sn).addScaledVector(d.T, c);
        const hop = Math.abs(Math.sin(s.t * 9 + o.ph));
        place(o.holder, o.dir, hop * 0.7); orient(o.holder, o.dir, _a); o.m.rotation.z = Math.sin(s.t * 9 + o.ph) * 0.15;
        o.holder.scale.setScalar(Math.max(0.001, vis)); putShadow(o.sh, o.dir, (1 - hop * 0.2) * vis);
        const dP = arcDist(o.dir, player.p); if (dP < nearest) nearest = dP;
        if (vis >= 1 && dP < 2.0 && player.y < 2.4) hurt(12, 'TRAMPLED', 0.5);
        if (Math.random() < 0.08) { _b.copy(o.dir).multiplyScalar(R + 0.3); emit(_b, rand(-1, 1), rand(-1, 1), rand(-1, 1), C.CREAM, 0.4, 0.5); }
      }
      d.rumble -= dt;
      if (d.rumble <= 0 && nearest < 22) { d.rumble = 0.16; if (loud()) A.noise({ dur: 0.1, vol: 0.2 * (1 - nearest / 22), freq: 140, type: 'lowpass' }); G.shake = Math.max(G.shake, 0.25 * (1 - nearest / 22)); }
    },
    end(s) { for (const o of s.d.list) { scene.remove(o.holder); freeShadow(o.sh); } s.d.list.length = 0; },
  });

  register('spill', {
    title: 'YOU HAVE BEEN SPILLED', sub: 'FIND A NEW JAR', min: 38, dur: 20, group: 'size', bad: ['firstperson'],
    start(s) {
      const d = s.d; burst(playerWorld, 40, 12, C.TEAL, 0.6, 0.8, 20); shatter();
      d.dir = aheadPt(rand(26, 34), 1.2); d.holder = new THREE.Group();
      d.jar = new THREE.Mesh(ctx.jarGeo, ctx.glassMat); d.jar.position.y = BALL_R + 0.5; d.jar.renderOrder = 3; d.holder.add(d.jar);
      d.pillar = new THREE.Mesh(pillarGeo, tealLight); d.holder.add(d.pillar);
      place(d.holder, d.dir, 0); d.holder.quaternion.setFromUnitVectors(Y, d.dir); scene.add(d.holder);
    },
    update(s, dt) {
      F.naked = true; F.autoJump = true; F.fragile = 1.6; F.drain = 1.7;
      const d = s.d; d.jar.rotation.y += dt * 2; d.jar.position.y = BALL_R + 0.5 + Math.sin(s.t * 3) * 0.3;
      if (Math.random() < 0.3) emit(playerWorld, rand(-1, 1), rand(-1, 1), rand(-1, 1), C.TEAL, 0.25, 0.5, 14);
      if (arcDist(d.dir, player.p) < 2.6) {
        G.sleep = Math.min(100, G.sleep + 10); const v = addScore(100); popup('REJARRED +' + v, above(), 'teal'); chime(7);
        stop(s, true);
      }
    },
    timeout() { announce('A JAR FOUND YOU', 'YOU DRIED OUT A LITTLE'); G.sleep -= 6; return false; },
    end(s) { scene.remove(s.d.holder); burst(playerWorld, 30, 9, C.TEAL, 0.6, 0.7); },
  });

  register('soup', {
    title: 'TIME HAS GONE OFF', sub: '', min: 38, dur: [12, 15], group: 'time',
    start() { spawnClock(); if (S.temp > 39) spawnClock(); },
    update(s) { const w = Math.sin(s.t * 1.6); F.time = 1 + 0.55 * w; F.detune = w * 350; T.dbl = 0.35; T.zoom = 1; },
  });

  register('gaze', {
    title: 'DO NOT BE SEEN THINKING', sub: 'STAY OUT OF THE LIGHT', min: 38, dur: [14, 17],
    start(s) {
      const d = s.d; d.dir = player.p.clone(); const b = player.h.clone().negate(); moveAlong(d.dir, b, 20);
      d.holder = new THREE.Group(); d.cone = new THREE.Mesh(coneGeo, coneLight); d.holder.add(d.cone);
      d.eye = lib.eyeball.clone(true); d.eye.position.set(0, 28.5, 0); d.eye.scale.setScalar(5); d.eye.rotation.set(Math.PI / 2, 0, 0); d.holder.add(d.eye);
      d.spot = disc(pinkLight, 5); scene.add(d.holder, d.spot); d.buzz = 0;
    },
    update(s, dt) {
      const d = s.d; const dP = arcDist(d.dir, player.p);
      tangentToward(d.dir, player.p, _a); moveAlong(d.dir, _a, Math.min(dP, player.speed * 0.84 * dt));
      place(d.holder, d.dir, 0); d.holder.quaternion.setFromUnitVectors(Y, d.dir);
      putFlat(d.spot, d.dir, 0.1); d.spot.scale.setScalar(5 * (1 + 0.04 * Math.sin(s.t * 11)));
      if (dP < 5 && !F.shield && G.mode === 'play') {
        G.sleep -= 9 * dt * F.fragile; G.hurt = Math.max(G.hurt, 0.5); d.buzz -= dt;
        if (d.buzz <= 0) { d.buzz = 0.18; if (loud()) A.tone(rand(90, 120), { type: 'sawtooth', dur: 0.16, vol: 0.14 }); _a.copy(playerWorld); burst(_a, 3, 5, C.PINK, 0.4, 0.4); }
      }
    },
    end(s) { scene.remove(s.d.holder); scene.remove(s.d.spot); },
  });

  register('nightmare', {
    title: 'A NIGHT MARE', sub: 'IT ONLY RUNS IN STRAIGHT LINES', min: 38.6, dur: [15, 18],
    start(s) {
      const d = s.d; d.dir = player.p.clone(); const b = player.h.clone().applyAxisAngle(player.p, rand(1.2, 1.9) * (Math.random() < 0.5 ? -1 : 1)); moveAlong(d.dir, b, 30);
      d.hd = anyTangent(d.dir); d.state = 'aim'; d.t = 0; d.left = 0;
      d.holder = new THREE.Group(); d.m = unit('fever_horse'); d.m.scale.setScalar(5.2);
      d.m.traverse((o) => { if (o.isMesh) o.material = nightMat; }); d.holder.add(d.m); scene.add(d.holder); d.sh = getShadow(2.2);
      d.marks = []; for (let i = 0; i < 14; i++) { const m = disc(warnMat, 0.5); m.visible = false; scene.add(m); d.marks.push(m); }
      neigh();
    },
    update(s, dt) {
      const d = s.d; d.t += dt;
      if (d.state === 'aim') {
        _b.copy(player.p); _c.copy(player.h); moveAlong(_b, _c, player.speed * 0.9);
        tangentToward(d.dir, _b, d.hd);
        _b.copy(d.dir); _c.copy(d.hd);
        for (const m of d.marks) { moveAlong(_b, _c, 3.6); putFlat(m, _b); m.visible = true; m.scale.setScalar(0.5 + 0.2 * Math.sin(s.t * 20)); }
        d.m.rotation.x = -0.4 * Math.sin(Math.min(1, d.t / 0.9) * Math.PI);
        if (d.t > 1.0) { d.state = 'run'; d.t = 0; d.left = 52; d.m.rotation.x = 0; whoosh(1.2); }
      } else if (d.state === 'run') {
        const st = 27 * dt; moveAlong(d.dir, d.hd, st); d.left -= st;
        d.m.position.y = Math.abs(Math.sin(d.t * 16)) * 0.5;
        if (arcDist(d.dir, player.p) < 2.4 && player.y < 2.7) hurt(16, 'NEIGH', 0.5);
        if (Math.random() < 0.5) { _b.copy(d.dir).multiplyScalar(R + 0.3); emit(_b, rand(-2, 2), rand(-2, 2), rand(-2, 2), C.PINK, 0.4, 0.5); }
        if (d.left <= 0) { d.state = 'rest'; d.t = 0; d.m.position.y = 0; for (const m of d.marks) m.visible = false; }
      } else if (d.t > 0.9 && s.t < s.dur - 2) { d.state = 'aim'; d.t = 0; neigh(); }
      const vis = clamp(s.t / 0.5, 0, 1) * clamp((s.dur - s.t) / 0.5, 0, 1);
      d.holder.scale.setScalar(Math.max(0.001, vis));
      place(d.holder, d.dir, 0); orient(d.holder, d.dir, d.hd); putShadow(d.sh, d.dir, vis);
    },
    end(s) { const d = s.d; scene.remove(d.holder); freeShadow(d.sh); for (const m of d.marks) scene.remove(m); },
  });

  register('grow', {
    title: 'YOU HAVE HAD TOO MUCH OF YOURSELF', sub: 'CRUSH THE CLOCKS', min: 38.6, dur: [9, 11], group: 'size', bad: ['worm', 'firstperson', 'orbit'],
    start() { for (let i = 0; i < 3; i++) spawnClock(); },
    update() {
      F.size = 2.6; F.shield = true; F.speed = 0.92; F.cam = CAMS.big;
      for (let i = clocks.length - 1; i >= 0; i--) {
        const c = clocks[i];
        if (c.state !== 'drop' && arcDist(c.dir, player.p) < 3.8 && player.y < 3.2) {
          const v = addScore(100); _a.copy(c.dir).multiplyScalar(R + 3); popup('CRUSHED +' + v, _a, 'teal');
          killClock(c, true); G.snoozed++; G.shake = Math.max(G.shake, 0.5); sfx('stomp', 2);
        }
      }
      for (const h of hands) {
        if ((h.state === 'up' || h.state === 'rise') && arcDist(h.dir, player.p) < 3.8) {
          h.state = 'sink'; h.t = 0; const v = addScore(60); _a.copy(h.dir).multiplyScalar(R + 3); popup('FLATTENED +' + v, _a, 'teal'); thud(0.6);
        }
      }
    },
  });

  register('upside', { title: 'THE SKY HAS BEEN PUT DOWN', sub: '', min: 38.6, dur: [10, 13], group: 'flip', update() { F.roll += Math.PI; } });

  register('giant', {
    title: (s) => 'A VERY LARGE ' + s.d.thing.title, sub: 'IT IS NOT LOOKING WHERE IT IS GOING', min: 38.6, dur: [13, 16],
    pre(s) { s.d.thing = pick(things); },
    start(s) {
      const d = s.d; d.size = rand(13, 17); d.m = d.thing.make(); d.m.scale.setScalar(d.size);
      d.holder = new THREE.Group(); d.holder.add(d.m); scene.add(d.holder);
      d.from = player.p.clone(); const b = player.h.clone().applyAxisAngle(player.p, rand(2.2, 4.0)); moveAlong(d.from, b, rand(30, 40));
      d.to = d.from.clone(); d.dir = d.from.clone(); d.hd = anyTangent(d.dir); d.u = 1; d.wait = 0.5; d.sq = 0; d.sh = getShadow(7);
      d.ringMat = light(1.8, 1.5, 0.9, 0); d.ring = new THREE.Mesh(ringGeo, d.ringMat); d.ring.visible = false; scene.add(d.ring); d.ringT = 9;
    },
    update(s, dt) {
      const d = s.d;
      if (d.u >= 1) {
        d.wait -= dt;
        if (d.wait <= 0 && s.t < s.dur - 1.5) {
          d.from.copy(d.to);
          _b.copy(player.p); _c.copy(player.h); moveAlong(_b, _c, player.speed * 1.2);
          tangentToward(d.from, _b, d.hd); d.hd.applyAxisAngle(d.from, rand(-0.5, 0.5));
          const step = Math.min(13, arcDist(d.from, _b) + 2);
          d.to.copy(d.from); _c.copy(d.hd); moveAlong(d.to, _c, step); d.u = 0;
        }
      } else {
        d.u = Math.min(1, d.u + dt / 1.05);
        d.dir.copy(d.from).lerp(d.to, d.u).normalize();
        if (d.u >= 1) {
          const dP = arcDist(d.to, player.p);
          G.shake = Math.max(G.shake, clamp(1.2 - dP / 30, 0, 1)); thud(clamp(1.3 - dP / 40, 0.2, 1.2));
          _a.copy(d.to).multiplyScalar(R + 0.5); burst(_a, 30, 14, C.CREAM, 0.8, 0.9, 20);
          if (dP < 3.6 && player.y < 5) hurt(18, 'SQUASHED', 0.6);
          else if (dP < 8 && player.y < 0.6) hurt(9, 'SHOCKWAVE', 0.3);
          d.sq = 1; d.wait = 0.45; d.ringT = 0; putFlat(d.ring, d.to, 0.14); d.ring.visible = true;
        }
      }
      const vis = clamp(s.t / 0.6, 0, 1) * clamp((s.dur - s.t) / 0.6, 0, 1);
      d.sq = Math.max(0, d.sq - dt * 4);
      const k = d.size * Math.max(0.001, vis);
      d.m.scale.set(k * (1 + 0.25 * d.sq), k * (1 - 0.3 * d.sq), k * (1 + 0.25 * d.sq));
      place(d.holder, d.dir, d.u < 1 ? Math.sin(d.u * Math.PI) * 9 : 0); orient(d.holder, d.dir, d.hd);
      putShadow(d.sh, d.to, (0.4 + 0.6 * d.u) * vis);
      if (d.ringT < 0.6) { d.ringT += dt; const r = d.ringT / 0.6; d.ring.scale.setScalar(1 + r * 8); d.ringMat.opacity = 0.7 * (1 - r); } else d.ring.visible = false;
    },
    end(s) { const d = s.d; scene.remove(d.holder); scene.remove(d.ring); freeShadow(d.sh); d.ringMat.dispose(); },
  });

  register('moondown', {
    title: 'THE MOON HAS COME DOWN IN PERSON', sub: 'IT WANTS THE END OF YOUR CHAIN', min: 39.4, dur: [14, 17],
    start(s) {
      const d = s.d; d.dir = player.p.clone(); const b = player.h.clone().negate().applyAxisAngle(player.p, rand(-0.6, 0.6)); moveAlong(d.dir, b, 26);
      d.holder = new THREE.Group(); d.m = lib.moon.clone(true); d.m.scale.setScalar(3.4); d.m.position.y = 3.3;
      for (const n of ['moon_eye_L', 'moon_eye_R']) { const so = d.m.getObjectByName(n); if (!so) continue; const e = lib.eyeball.clone(true); e.position.set(0, 0, 0); e.scale.setScalar(0.43); so.add(e); }
      d.holder.add(d.m); scene.add(d.holder); d.hd = anyTangent(d.dir); d.sh = getShadow(3.2); d.bite = 0;
    },
    update(s, dt) {
      const d = s.d; const tail = chain.length ? chain[chain.length - 1] : null;
      tangentToward(d.dir, tail ? tail.dir : player.p, _a);
      d.hd.lerp(_a, damp(4, dt)); d.hd.addScaledVector(d.dir, -d.hd.dot(d.dir)).normalize();
      const k = clamp(s.t / 1.2, 0, 1), out = clamp((s.dur - s.t) / 0.6, 0, 1);
      if (k >= 1) moveAlong(d.dir, d.hd, player.speed * (tail ? 1.06 : 0.9) * dt);
      d.bite = Math.max(0, d.bite - dt * 5);
      const sc = 3.4 * Math.max(0.001, out);
      d.m.scale.set(sc * (1 + 0.12 * d.bite), sc * (1 - 0.22 * d.bite), sc * (1 + 0.12 * d.bite));
      d.m.position.y = 3.3 + (1 - k) * (1 - k) * 40 + Math.abs(Math.sin(s.t * 6)) * 0.5;
      place(d.holder, d.dir, 0); orient(d.holder, d.dir, d.hd); putShadow(d.sh, d.dir, k * out);
      if (k < 1 || out < 1) return;
      if (tail && arcDist(d.dir, tail.dir) < 2.4) {
        chain.pop(); freeTooth(tail.t);
        const v = addScore(60 * (tail.gold ? 3 : 1)); G.sleep = Math.min(100, G.sleep + 3); G.fed++;
        _a.copy(d.dir).multiplyScalar(R + 5); popup('HOME DELIVERY +' + v, _a, 'gold'); sfx('chomp', chain.length); d.bite = 1;
      } else if (arcDist(d.dir, player.p) < 3.0 && player.y < 3.5 && hurt(18, 'BITTEN', 0.3)) d.bite = 1;
    },
    end(s) { scene.remove(s.d.holder); freeShadow(s.d.sh); },
  });

  // ---------- auras: nothing attacks you, you simply cannot trust your eye ----------
  register('double', { aura: true, title: 'DOUBLE VISION', min: 37.3, dur: [9, 13], update() { T.dbl = 1; } });
  register('swirl', { aura: true, title: 'THE DRAIN', min: 37.3, dur: [9, 13], update() { T.swirl = 1; } });
  register('melt', { aura: true, title: 'THE SCREEN IS SWEATING', min: 37.3, dur: [9, 13], update() { T.melt = 1; } });
  register('kal', { aura: true, title: 'KALEIDOSCOPE WEATHER', min: 37.6, dur: [9, 12], update() { T.kal = 1; } });
  register('pixel', { aura: true, title: 'A LOW RESOLUTION DREAM', min: 37.6, dur: [8, 11], group: 'res', update() { T.pix = 0.8; } });
  register('poster', { aura: true, title: 'FOUR COLOURS ONLY', min: 37.6, dur: [8, 11], group: 'res', update() { T.post = 1; } });
  register('hue', { aura: true, title: 'THE COLOURS HAVE BEEN SHUFFLED', min: 37.6, dur: [9, 12], group: 'col', update(s) { T.hue = 2.1 + Math.sin(s.t * 0.8) * 0.9; } });
  register('negative', { aura: true, title: 'A PHOTOGRAPHIC NEGATIVE', min: 38.2, dur: [6, 8], group: 'col', update() { T.inv = 1; } });
  register('wallpaper', { aura: true, title: 'THE WALLPAPER IS COMING IN', min: 38, dur: [10, 13], update() { T.over = 0.8; } });
  register('worm', { aura: true, title: "WORM'S EYE", min: 38, dur: [9, 12], group: 'cam', bad: ['shrink', 'grow'], update() { F.cam = CAMS.worm; F.fov += 14; } });
  register('orbit', { aura: true, title: 'AN OUT OF BODY EXPERIENCE', min: 38.4, dur: [8, 11], group: 'cam', bad: ['shrink', 'grow'], update() { F.cam = CAMS.orbit; } });
  register('firstperson', { aura: true, title: 'YOU ARE BEHIND YOUR OWN EYE', min: 38.8, dur: [8, 10], group: 'cam', bad: ['shrink', 'grow', 'spill'], update() { F.cam = CAMS.fp; F.fov += 12; } });
  register('compound', { aura: true, title: 'COMPOUND EYES', min: 39, dur: [6, 8], update() { T.tiles = 3; } });

  // ============================================================ per-frame
  const LIQ = [[37, 0.1, 0.85, 1.0], [38.2, 0.25, 1.0, 0.45], [39.4, 1.0, 0.85, 0.15], [40.6, 1.0, 0.35, 0.1], [42.2, 1.0, 0.1, 0.45]];
  const _col = new THREE.Color();
  function liquidColor(temp, out) {
    for (let i = 0; i < LIQ.length - 1; i++) {
      const a = LIQ[i], b = LIQ[i + 1];
      if (temp <= b[0] || i === LIQ.length - 2) { const k = clamp((temp - a[0]) / (b[0] - a[0]), 0, 1); return out.setRGB(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)); }
    }
    return out;
  }

  function update(dt) {
    if (S.dying) return;
    S.t += dt;
    S.temp = Math.min(42.2, 37 + S.t / 52 + S.heat);
    if (S.temp > S.peak) S.peak = S.temp;
    const h = hot();
    Object.assign(F, F0); Object.assign(T, FX0);
    F.mult = 1 + h * 0.4;
    F.skyWarp = h * 0.5; F.flow = h * 0.008; F.wrong = clamp((h - 1) * 0.07, 0, 0.3); F.detune = (Math.random() - 0.5) * h * 16;
    F.roll = Math.sin(S.t * 0.6) * 0.012 * h * h; F.fov = Math.sin(S.t * 0.9) * h * 0.8;
    T.heat = clamp((h - 0.4) / 3, 0, 1); T.scan = FX0.scan + h * 0.07; T.zoom = clamp((h - 0.8) / 3, 0, 0.8); T.hue = Math.sin(S.t * 0.21) * 0.12 * h;

    // the director writes prescriptions
    const lim = h < 0.9 ? 1 : h < 2.1 ? 2 : h < 3.4 ? 3 : 4;
    S.next -= dt;
    if (S.next <= 0) {
      const n = S.active.filter((s) => !s.def.aura).length;
      S.next = n < lim && startRandom(false) ? Math.max(2.5, 8.5 - h * 1.7) * rand(0.8, 1.25) : 1;
    }
    S.auraNext -= dt;
    if (S.auraNext <= 0) {
      const n = S.active.filter((s) => s.def.aura).length;
      S.auraNext = n < (h > 2.5 ? 2 : 1) && startRandom(true) ? Math.max(5, 20 - h * 4) * rand(0.8, 1.3) : 2;
    }

    for (const s of S.active.slice()) {
      if (!S.active.includes(s)) continue;
      s.t += dt;
      if (s.def.update) s.def.update(s, dt);
      if (S.dying) return;
      if (S.active.includes(s) && s.dur && s.t >= s.dur) stop(s, s.def.timeout ? s.def.timeout(s) !== false : true);
    }

    // staying asleep at all is worth something
    S.acc += dt; if (S.acc >= 1) { S.acc -= 1; G.score += Math.round(4 * F.mult); }

    S.thoughtT -= dt;
    if (S.thoughtT <= 0) { S.thoughtT = rand(9, 16) - Math.min(4, h); const line = pick(THOUGHTS); thought(line); if (Math.random() < 0.3) say(line, { vol: 0.45, rate: 0.78 }); }
    if (h > 0.8) { S.flashT -= dt; if (S.flashT <= 0) { S.flashT = rand(7, 18) - Math.min(5, h * 1.5); flash(pick(FLASHES)); } }
    if (S.lie) { S.lie.t -= dt; if (S.lie.t <= 0) endLie(); }
    else if (h > 0.9) { S.lieT -= dt; if (S.lieT <= 0) { S.lieT = rand(7, 13) - Math.min(4, h); startLie(); } }
  }

  function draw(rdt) {
    if (S.dying) { S.dying = false; stopAll(); Object.assign(F, F0); Object.assign(T, FX0); endLie(); }
    for (const k in FX0) {
      const u = du[k];
      if (k === 'tiles') u.value = T.tiles;
      else if (k === 'flip') u.value += clamp(T.flip - u.value, -3 * rdt, 3 * rdt);
      else u.value = lerp(u.value, T[k], damp(k === 'inv' ? 6 : 3, rdt));
    }
    liquidU.color.value.lerp(liquidColor(G.attract ? 37 : S.temp, _col), damp(2, rdt));
    if (thoughtTimer > 0) { thoughtTimer -= rdt; if (thoughtTimer <= 0) $('thought').classList.remove('on'); }
  }

  const last = { temp: '', sub: '', clock: '', lvl: -1 };
  const clockText = () => { const t = Math.floor(S.t); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  function hudUpdate() {
    const tt = S.temp.toFixed(1) + '°'; if (tt !== last.temp) { last.temp = tt; $('depth').textContent = tt; }
    const sub = 'DEPTH ' + G.depth + ' · ×' + F.mult.toFixed(1); if (sub !== last.sub) { last.sub = sub; $('feverSub').textContent = sub; }
    const ck = 'ASLEEP ' + clockText(); if (ck !== last.clock) { last.clock = ck; $('clockT').textContent = ck; }
    const lvl = S.temp < 38 ? 0 : S.temp < 39.2 ? 1 : S.temp < 40.4 ? 2 : 3; if (lvl !== last.lvl) { last.lvl = lvl; document.body.dataset.fever = lvl; }
    renderPills();
  }

  function reset() {
    stopAll(); endLie(); S.dying = false;
    S.temp = S.peak = 37; S.t = 0; S.heat = 0; S.next = 6; S.auraNext = 24; S.recent.length = 0; S.survived = 0; S.count = 0; S.seen.clear();
    S.acc = 0; S.thoughtT = 9; S.flashT = 18; S.lieT = 14; S.last = '';
    Object.assign(F, F0); Object.assign(T, FX0); artSeen.clear();
    pillsDirty = true; last.temp = last.sub = last.clock = ''; last.lvl = -1;
    const th = $('thought'); if (th) th.classList.remove('on'); const cd = $('card'); if (cd) cd.classList.remove('on');
    document.body.dataset.fever = 0; renderPills();
    if (synth) synth.cancel();
  }
  function onHit() { S.heat += 0.12; if (hot() > 0.6 && Math.random() < 0.35) flash(pick(FLASHES)); }
  function onDie() { S.dying = true; if (synth) synth.cancel(); say('wake up', { rate: 0.6, pitch: 0.2, vol: 0.9 }); }
  function stats() {
    const lines = [
      S.last ? 'Cause of waking: ' + S.last.toLowerCase() + '.' : 'Cause of waking: unknown. Probably teeth.',
      'You ran a temperature of ' + S.peak.toFixed(1) + '°. So did the moon.',
      S.survived + ' symptoms outlived. The doctor is a flamingo.',
      'Take two molars and call the moon in the morning.',
      'The jar has been returned to lost property.',
    ];
    return { clock: clockText(), peak: S.peak, survived: S.survived, diagnosis: pick(lines) };
  }

  return {
    S, T, defs, order, things, CAMS, cardArt, showArt, update, draw, hudUpdate, scoreText, reset, onHit, onDie, stats,
    register, start, stop, stopAll, active, addThing, unitOf, unit, say, thought, flash, aheadPt, hot,
    setOverlay(tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; du.tOver.value = tex; },
    resetOverlay() { du.tOver.value = overlayTex; },
    force(id) { return start(id, true); },
  };
}
