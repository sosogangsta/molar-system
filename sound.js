// sound.js — what the dream sounds like under you. Everything here is continuous and follows the game: the marble's own
// rumble (and what it is rolling on), a hum that bends with the floor, the music going muffled as you wake, a heart once
// you are nearly awake, and the teeth you are towing. Nothing is a recording: it is all made from the audio engine in core.js.
//
//   update(st)   st: { dt, live, speed, ground, kind ('tile' | 'steel' | 'ice' | 'soft'), tilt, lift, act, sleep, teeth, gold, flow }
//   ripple(size) a landing sent a ring out
//   beat(k)      the heart thumped (k: how awake you are, 0..1)
import { applyFx } from './sfxfx.js';
export function createSound({ A, G }) {
  let n = null;      // the nodes, made the first time there is an audio context
  const S = { roll: 0, hum: 0, chat: 0, ring: 0, open: 1 };
  const SURF = { tile: [420, 0.7, 1], steel: [1500, 2.6, 0.8], ice: [2900, 1.2, 0.55], soft: [240, 0.6, 0.7] };
  function build() {
    const c = A.ctx; if (!c || n) return;
    n = {};
    // the marble rolling: noise through a filter that the surface chooses
    const src = c.createBufferSource(); src.buffer = A.noiseBuf; src.loop = true;
    n.rollF = c.createBiquadFilter(); n.rollF.type = 'bandpass'; n.rollF.frequency.value = 400; n.rollF.Q.value = 0.7;
    n.rollG = c.createGain(); n.rollG.gain.value = 0;
    src.connect(n.rollF); n.rollF.connect(n.rollG); n.rollG.connect(A.sfx); src.start();
    // the floor: a low note and its fifth, bent by how far the floor is leaning and lifting under you
    n.humG = c.createGain(); n.humG.gain.value = 0; n.humG.connect(A.sfx); n.humG.connect(A.sfxWet);
    n.hum = [];
    for (const [f, type, v] of [[55, 'sine', 1], [82.5, 'sine', 0.55], [110.3, 'triangle', 0.22]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f; const g = c.createGain(); g.gain.value = v; o.connect(g); g.connect(n.humG); o.start(); n.hum.push({ o, f });
    }
    // the music goes through a filter that closes as you wake: the bright parts go first, the low notes stay
    n.musF = c.createBiquadFilter(); n.musF.type = 'lowpass'; n.musF.frequency.value = 9000; n.musF.Q.value = 0.4;
    try { A.music.disconnect(); A.music.connect(n.musF); n.musF.connect(A.master); n.musF.connect(A.echo); } catch (e) { /* leave the music as it was */ }
  }
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  function update(st) {
    if (!A.ctx) return; build(); if (!n) return;
    const c = A.ctx, t = c.currentTime, dt = st.dt, on = st.live && !G.attract && !G.paused ? 1 : 0;
    // rolling
    const sf = SURF[st.kind] || SURF.tile, sp = Math.min(1, st.speed / 22);
    S.roll += ((on && st.ground ? sp : 0) - S.roll) * ease(st.ground ? 9 : 16, dt);
    n.rollG.gain.setTargetAtTime(0.16 * S.roll * sf[2], t, 0.04);
    n.rollF.frequency.setTargetAtTime(sf[0] * (0.7 + 0.9 * sp), t, 0.06); n.rollF.Q.setTargetAtTime(sf[1], t, 0.1);
    // the floor's hum
    S.hum += (on * Math.min(1, st.act) - S.hum) * ease(1.6, dt);
    n.humG.gain.setTargetAtTime(0.085 * S.hum, t, 0.1);
    const bend = Math.max(-1, Math.min(1, st.lift * 0.45)) * 3 + Math.min(1, st.tilt * 14) * 4;      // semitones
    for (const h of n.hum) h.o.frequency.setTargetAtTime(h.f * Math.pow(2, bend / 12), t, 0.12);
    // the music closes as sleep runs out, and opens again the moment you get some back
    const want = on ? Math.min(1, Math.max(0, (st.sleep - 14) / 46)) : 1;
    S.open += (want - S.open) * ease(want > S.open ? 2.5 : 0.8, dt);
    n.musF.frequency.setTargetAtTime(380 * Math.pow(9000 / 380, S.open * S.open), t, 0.15);
    // teeth: they chatter when you go fast, and the gold ones ring off each other
    if (on && st.teeth > 0 && st.speed > 6) {
      S.chat -= dt * (2 + st.teeth * 0.5) * (st.speed / 12);
      if (S.chat <= 0) { S.chat = 0.6 + Math.random() * 0.8; A.noise({ dur: 0.018, vol: Math.min(0.07, 0.022 + st.teeth * 0.003), freq: 3200 + Math.random() * 2600, q: 5 }); }
      if (st.gold > 1) {
        S.ring -= dt * (0.25 + st.gold * 0.1) * (st.speed / 12);
        if (S.ring <= 0) { S.ring = 0.7 + Math.random() * 1.2; A.tone(2093 * (Math.random() < 0.5 ? 1 : 1.498), { type: 'sine', dur: 0.5, vol: 0.022, wet: true }); }
      }
    }
  }
  function ripple(size) { if (!A.ctx || G.attract) return; A.tone(74, { dur: 0.32, vol: 0.2 * Math.min(1, size + 0.3), slide: -38 }); A.noise({ dur: 0.16, vol: 0.1 * size, freq: 160, type: 'lowpass' }); }
  function beat(k) {
    if (!A.ctx || G.attract) return;
    A.tone(58, { dur: 0.17, vol: 0.16 + 0.22 * k, slide: -22 }); A.tone(50, { dur: 0.2, vol: 0.11 + 0.16 * k, slide: -18, when: 0.3 / (1 + k * 1.1) });
  }
  // a streak of flow: one soft rising note each time it steps up
  function flowUp(step) { if (!A.ctx || G.attract) return; A.tone(A.nf(step * 2, 1), { type: 'triangle', dur: 0.5, vol: 0.07, wet: true }); }
  // ---------- recorded effects. assets/sfx/manifest.json says which files stand in for which effect:
  //   { "collect": { "files": ["tooth_1.wav", "tooth_2.wav"], "vol": 0.6, "rate": [0.95, 1.06], "step": 0.03, "wet": true, "also": false } }
  //   files  one is picked at random each time        vol    0..1
  //   rate   playback speed, picked between the two   step   added to the speed for each step of the number the game passes (a longer chain rings higher)
  //   wet    send it to the echo as well              also   play the synthesised effect underneath too
  //   fx     effects run over the recording once as it loads, in order: "tape", "chorus" (see sfxfx.js)
  // No manifest, or no entry for a name, and the game plays its synthesised effect exactly as before.
  const bank = {}; let manifest = null, decoded = false;
  fetch('./assets/sfx/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => { manifest = m; }).catch(() => {});
  function decode() {
    if (decoded || !manifest || !A.ctx) return; decoded = true;
    for (const name in manifest) {
      const e = manifest[name], b = (bank[name] = { e, bufs: [] });
      (e.files || []).forEach((f, i) => fetch('./assets/sfx/' + f).then((r) => r.arrayBuffer()).then((ab) => A.ctx.decodeAudioData(ab)).then((buf) => b.bufs.push(applyFx(A.ctx, buf, e.fx, i))).catch(() => {}));
    }
  }
  function play(name, a = 0) {
    if (!A.ctx || G.attract) return false; decode();
    const b = bank[name]; if (!b || !b.bufs.length) return false;
    const c = A.ctx, e = b.e, src = c.createBufferSource(), g = c.createGain(), r = e.rate || [1, 1];
    src.buffer = b.bufs[(Math.random() * b.bufs.length) | 0];
    src.playbackRate.value = Math.min(3, (r[0] + Math.random() * (r[1] - r[0])) * (1 + (e.step || 0) * Math.min(24, a)));
    g.gain.value = e.vol === undefined ? 0.6 : e.vol; src.connect(g); g.connect(A.sfx); if (e.wet) g.connect(A.sfxWet); src.start();
    return !e.also;
  }
  return { update, ripple, beat, flowUp, play, S };
}
