// mfever.js — the fever, for the marble dream: a thermometer, a director that prescribes symptoms,
// the symptoms, the weather inside your eye (post-fx), a voice, intrusive thoughts and a HUD that lies to you.
export function createFever(ctx) {
  const {
    THREE, scene, camera, G, F, ball, lib, chain, hud, A, dream, liquidU, flatCircle, unitOf,
    emit, burst, announce, popup, addScore, addPickup, hurt, C,
  } = ctx;
  const { rand, pick, clamp, lerp, damp, V, easeOut, easeOutBack } = ctx.h;
  const $ = (id) => document.getElementById(id);
  const _a = V(), _b = V(), P = V();
  const du = dream.uniforms;

  // what the dream is like when nothing is wrong with it
  const F0 = { ...F, cam: null };
  const FX0 = { flip: 1, tiles: 1, kal: 0, inv: 0, melt: 0, hue: 0, dbl: 0, pix: 0, swirl: 0, zoom: 0, scan: 0.16, post: 0, heat: 0, over: 0 };
  const T = { ...FX0 };
  const CAMS = { small: { dist: 31, pitch: 0.62 }, big: { dist: 76, pitch: 0.74 }, worm: { dist: 26, pitch: 0.33 }, orbit: { dist: 64, pitch: 1.18 } };

  const S = {
    temp: 37, peak: 37, t: 0, heat: 0, next: 6, auraNext: 24, active: [], recent: [], survived: 0, count: 0, seen: new Set(),
    acc: 0, thoughtT: 9, flashT: 18, lieT: 14, lie: null, dying: false, last: '', voice: true,
  };
  try { S.voice = localStorage.getItem('molar_voice') !== '0'; } catch (e) { /* private mode */ }
  const hot = () => S.temp - 37;
  // every idle line once, in a shuffled order, before any of them comes round again
  let lineBag = [];
  function nextLine() {
    if (!lineBag.length) { lineBag = THOUGHTS.concat(ctx.talk || []); for (let i = lineBag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0, t = lineBag[i]; lineBag[i] = lineBag[j]; lineBag[j] = t; } }
    return lineBag.pop();
  }

  // ============================================================ small tools
  const above = (h = 3) => _a.copy(ball.p).setY(ball.p.y + h);
  const near = (x, z, d) => { const dx = ball.p.x - x, dz = ball.p.z - z; return dx * dx + dz * dz < d * d; };
  const pt = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
  // a point on the course `dist` ahead of the marble and `lat` to one side. false if there is no floor there.
  function aheadPt(dist, lat, out) {
    ctx.course().pointAt(G.s + dist, pt);
    for (let k = 0; k < 2; k++) {
      const l = k ? 0 : lat, x = pt.x - pt.dz * l + (G.shx || 0), z = pt.z + pt.dx * l + (G.shz || 0), y = ctx.groundY(x, z);
      if (y > -1e8) { out.set(x, y, z); return true; }
    }
    return false;
  }
  const unit = (name) => unitOf(lib[name]);

  const warnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.2, 0.55), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const nightMat = new THREE.MeshStandardMaterial({ color: 0x06030a, roughness: 0.3, metalness: 0.7, emissive: 0x2a0016, emissiveIntensity: 0.5 });
  const wordGeo = new THREE.PlaneGeometry(5, 2.5);
  function mark(x, y, z, r) { const m = new THREE.Mesh(flatCircle, warnMat); m.position.set(x, y + 0.09, z); m.scale.setScalar(r); m.renderOrder = 1; scene.add(m); return m; }

  // things the fever can send running
  const things = [];
  function addThing(title, make, o = {}) { things.push({ title, make, herd: o.herd !== false, size: o.size || 3.4 }); }
  addThing('BATHTUB', () => unit('prop_bathtub'), { size: 4 });
  addThing('PIANO', () => unit('prop_piano'), { size: 4.2 });
  addThing('BED', () => unit('fever_bed'), { size: 4.6 });
  addThing('CHAIR', () => unit('fever_chair'), { size: 2.8 });
  addThing('DOOR', () => unit('prop_door'), { size: 4 });
  addThing('TELEPHONE', () => unit('fever_phone'), { size: 2.6 });
  addThing('HORSE', () => unit('fever_horse'), { size: 3.6 });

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
      if (synth.speaking || synth.pending) { if (o.soft || synth.pending) return; }
      const u = new SpeechSynthesisUtterance(String(text).toLowerCase());
      if (voice) u.voice = voice;
      u.rate = o.rate || 0.82; u.pitch = o.pitch || 0.5; u.volume = o.vol || 0.95;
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
    const s = { id, def, t: 0, dur: (Array.isArray(def.dur) ? rand(def.dur[0], def.dur[1]) : def.dur || 0) * 0.6, d: {}, title: '' };
    if (def.pre) def.pre(s);
    s.title = typeof def.title === 'function' ? def.title(s) : def.title;
    S.active.push(s); S.recent.push(id); if (S.recent.length > 6) S.recent.shift();
    S.seen.add(id); S.lvl = (S.lvl || 0) + 1; S.last = s.title; pillsDirty = true;
    if (def.start) def.start(s);
    if (def.aura) { thought(s.title.toLowerCase(), 3.2); if (Math.random() < 0.5) say(s.title, { vol: 0.85 }); whoosh(0.5); if (cardArt[id]) showCard(s); }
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
    S.heat = Math.max(0, S.heat - dt * 0.012);
    S.temp = Math.min(42.2, 37 + (G.depth - 1) * 0.42 + S.t / 400 + S.heat);
    if (S.temp > S.peak) S.peak = S.temp;
    const h = hot();
    Object.assign(F, F0); Object.assign(T, FX0);
    F.mult = 1 + h * 0.4;
    F.skyWarp = h * 0.5; F.flow = h * 0.008; F.wrong = clamp((h - 1) * 0.07, 0, 0.3); F.detune = (Math.random() - 0.5) * h * 16;
    F.roll = Math.sin(S.t * 0.6) * 0.004 * h * h; F.fov = Math.sin(S.t * 0.9) * h * 0.3;
    T.heat = clamp((h - 0.4) / 3, 0, 1) * 0.3; T.scan = FX0.scan + h * 0.07; T.zoom = clamp((h - 0.8) / 3, 0, 0.8) * 0.2; T.hue = Math.sin(S.t * 0.21) * 0.12 * h;

    // the director writes prescriptions
    const lim = h < 0.9 ? 1 : h < 2.1 ? 2 : h < 3.4 ? 3 : 4;
    const cL = ctx.course().length, prog = cL > 0 ? clamp(G.s / cL, 0, 1) : 1, cap = S.cap || 8;
    const room = () => (S.lvl || 0) < Math.min(cap, 1 + Math.floor(cap * prog));
    if ((S.lvl || 0) < Math.floor(5 * prog)) S.next = Math.min(S.next, 2);
    S.next -= dt;
    if (S.next <= 0) {
      const n = S.active.filter((s) => !s.def.aura).length;
      S.next = n < lim && room() && startRandom(false) ? (Math.max(2.5, 8.5 - h * 1.7) + Math.max(0, 5 - G.depth) * 1.5) * rand(0.8, 1.25) : 1;
    }
    S.auraNext -= dt;
    if (S.auraNext <= 0) {
      const n = S.active.filter((s) => s.def.aura).length;
      S.auraNext = n < (h > 2.5 ? 2 : 1) && room() && startRandom(true) ? Math.max(5, 20 - h * 4) * rand(0.8, 1.3) : 2;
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
    if (S.thoughtT <= 0) { if ((G.talkCd || 0) > 0) S.thoughtT = 2.5; else { S.thoughtT = rand(8, 14) - Math.min(4, h); const line = nextLine(); thought(line, 5); if (line.split(' ').length <= 5 && Math.random() < 0.8) say(line, { vol: 0.85, rate: 0.9, soft: true }); G.talkCd = 5; } }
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
    S.acc = 0; S.thoughtT = 9; S.flashT = 18; S.lieT = 14; S.last = ''; S.next = 13; S.auraNext = 22;
    Object.assign(F, F0); Object.assign(T, FX0); artSeen.clear();
    pillsDirty = true; last.temp = last.sub = last.clock = ''; last.lvl = -1;
    const th = $('thought'); if (th) th.classList.remove('on'); const cd = $('card'); if (cd) cd.classList.remove('on');
    document.body.dataset.fever = 0; renderPills();
    if (synth) synth.cancel();
  }
  function onHit() { S.heat += 0.07; if (hot() > 0.6 && Math.random() < 0.35) flash(pick(FLASHES)); }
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
    S, T, defs, order, things, CAMS, cardArt, showArt, update, draw, hudUpdate, scoreText, reset, onHit, onDie, stats, endLie,
    register, start, stop, stopAll, active, addThing, unitOf, unit, say, thought, flash, aheadPt, hot,
    setOverlay(tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; du.tOver.value = tex; },
    resetOverlay() { du.tOver.value = overlayTex; },
    force(id) { return start(id, true); },
  };
}
