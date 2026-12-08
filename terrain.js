// terrain.js — the floor is alive. One displacement field, written twice (GLSL for what you see, JS for what the marble
// feels) so the two can never disagree. Everything is measured from the marble: wherever you are the ground under you stays
// honest, and the rest of the level leans, swells, sinks and thumps around you.
//
//   always on      mattress (the road dips under you), ripples (every landing sends a ring out), heartbeat (when you are waking)
//   a level's mood breathe · tray (the level tilts) · swell (a hump travels to the moon) · rise (the road ahead lifts to meet you)
//                  · ribbon (the road twists) · inhale (every slope gets steeper, then lets go)
import * as THREE from 'three';

const NR = 4;
export const MOODS = {
  breathe: { title: 'THE FLOOR IS BREATHING', line: 'the floor is breathing. roll with it.' },
  tray: { title: 'THE LEVEL IS A TRAY', line: 'somebody is carrying this level. badly.' },
  swell: { title: 'A SWELL IS COMING', line: 'something large is rolling to the moon. catch it.' },
  rise: { title: 'THE ROAD IS STILL BEING BUILT', line: 'the road arrives just before you do.' },
  ribbon: { title: 'THE ROAD IS A RIBBON', line: 'the road is twisting. lean.' },
  inhale: { title: 'THE LEVEL TAKES A BREATH', line: 'every hill gets steeper. then it lets go.' },
};
const ORDER = [null, 'breathe', 'tray', 'swell', 'rise', 'ribbon', 'inhale'];
// which moods a depth has: one at a time while you learn them, then two together
export function moodsFor(depth) {
  if (depth <= ORDER.length) return ORDER[depth - 1] ? [ORDER[depth - 1]] : [];
  const k = Object.keys(MOODS), a = k[(depth * 7) % k.length]; let b = k[(depth * 3 + 2) % k.length]; if (b === a) b = k[(k.indexOf(a) + 1) % k.length];
  return [a, b];
}

export function createTerrain() {
  const U = {
    fTilt: { value: new THREE.Vector4() },      // slope x, slope z, pivot x, pivot z (the pivot is the marble)
    fSag: { value: new THREE.Vector4() },       // centre x, centre z, depth, 1 / (2 sigma^2)
    fSwell: { value: new THREE.Vector4(1, 0, 0, 0) },     // heading x, heading z, where the hump is along that heading, height
    fMisc: { value: new THREE.Vector4() },      // stretch, the height it stretches about, how far the distance is sunk, twist
    fBeat: { value: new THREE.Vector4() },      // thump, twist phase, on, -
    fRip: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },      // x, z, age, size
  };
  // `wave` is the breathing the game already had; it stays where it was and this adds to it
  const glsl = /* glsl */`
    uniform vec4 wave, fTilt, fSag, fSwell, fMisc, fBeat; uniform vec4 fRip[${NR}];
    float waveY(vec2 p){ return wave.x * sin(wave.y * p.x + wave.z * p.y + wave.w); }
    float floorD(vec3 p){
      float d = waveY(p.xz);
      if (fBeat.z < 0.5) return d;
      vec2 r = p.xz - fTilt.zw; float r2 = dot(r, r);
      d += fTilt.x * r.x + fTilt.y * r.y;
      vec2 s = p.xz - fSag.xy; d -= fSag.z * exp(-dot(s, s) * fSag.w);
      float q = dot(p.xz, fSwell.xy), sw = (q - fSwell.z) / 7.0; d += fSwell.w * exp(-sw * sw);
      float l = clamp(r.y * fSwell.x - r.x * fSwell.y, -40.0, 40.0); d += fMisc.w * l * sin(q * 0.07 + fBeat.y);
      d += (p.y - fMisc.y) * fMisc.x;
      d -= fMisc.z * smoothstep(16.0, 42.0, sqrt(r2));
      d += fBeat.x * (1.0 - exp(-r2 * 0.004));
      for (int i = 0; i < ${NR}; i++) {
        vec4 rp = fRip[i]; if (rp.w == 0.0) continue;
        float x = length(p.xz - rp.xy) - rp.z * 16.0;
        d -= rp.w * min(1.0, rp.z * 6.0) * exp(-rp.z * 1.1) * exp(-x * x * 0.06) * cos(x * 0.9);
      }
      return d;
    }`;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const T = { on: false, surf: 0, act: 0, onRipple: null, onBeat: null };
  // the same thing, for the marble. (the breathing wave is not in here: the course adds that itself.)
  function d(x, z, y) {
    if (!T.on) return 0;
    const t = U.fTilt.value, sg = U.fSag.value, sw = U.fSwell.value, m = U.fMisc.value, bt = U.fBeat.value;
    const rx = x - t.z, rz = z - t.w, r2 = rx * rx + rz * rz;
    let o = t.x * rx + t.y * rz;
    const sx = x - sg.x, sz = z - sg.y; o -= sg.z * Math.exp(-(sx * sx + sz * sz) * sg.w);
    const q = x * sw.x + z * sw.y, u = (q - sw.z) / 7; o += sw.w * Math.exp(-u * u);
    const l = Math.min(40, Math.max(-40, rz * sw.x - rx * sw.y)); o += m.w * l * Math.sin(q * 0.07 + bt.y);
    o += (y - m.y) * m.x;
    o -= m.z * smooth(16, 42, Math.sqrt(r2));
    o += bt.x * (1 - Math.exp(-r2 * 0.004));
    for (let i = 0; i < NR; i++) {
      const rp = U.fRip.value[i]; if (rp.w === 0) continue;
      const xx = Math.hypot(x - rp.x, z - rp.y) - rp.z * 16;
      o -= rp.w * Math.min(1, rp.z * 6) * Math.exp(-rp.z * 1.1) * Math.exp(-xx * xx * 0.06) * Math.cos(xx * 0.9);
    }
    return o;
  }

  const S = { moods: [], k: 0, t: 0, sag: 0, beatPh: 0, wasGround: true, vy: 0, rip: 0, swellQ: 0, q0: 0, q1: 100, refY: 0, breathe: 0, amp: {} };
  for (const k in MOODS) S.amp[k] = 0;
  function level(moods, spawn, goal) {
    S.moods = moods || []; S.k = 0; S.t = 0; S.sag = 0; S.wasGround = true; S.breathe = 0;
    for (const k in S.amp) S.amp[k] = 0;
    for (const r of U.fRip.value) r.set(0, 0, 0, 0);
    let dx = 1, dz = 0;
    if (spawn && goal) { const L = Math.hypot(goal.x - spawn.x, goal.z - spawn.z) || 1; dx = (goal.x - spawn.x) / L; dz = (goal.z - spawn.z) / L; S.q0 = spawn.x * dx + spawn.z * dz - 24; S.q1 = goal.x * dx + goal.z * dz + 24; }
    U.fSwell.value.set(dx, dz, S.q0, 0); S.swellQ = S.q0;
    U.fTilt.value.set(0, 0, spawn ? spawn.x : 0, spawn ? spawn.z : 0); U.fSag.value.set(spawn ? spawn.x : 0, spawn ? spawn.z : 0, 0, 1 / (2 * 3.2 * 3.2));
    U.fMisc.value.set(0, 0, 0, 0); U.fBeat.value.set(0, 0, 0, 0); T.on = false;
  }
  function ripple(x, z, size) { const r = U.fRip.value[S.rip++ % NR]; r.set(x, z, 0, size); if (T.onRipple) T.onRipple(size); }
  // st: { dt, live (rolling, in play or the demo), x, y, z (the marble), ground (is it on the floor), vy, sleep (0..100), calm (0..1: hold everything still) }
  function update(st) {
    const dt = st.dt, e = (rate) => 1 - Math.exp(-rate * dt);
    S.t += dt; S.k += ((st.live ? 1 : 0) * (S.t > 3 ? 1 : 0) * (1 - (st.calm || 0)) - S.k) * e(1.2);
    const k = S.k;
    for (const m in S.amp) S.amp[m] += ((S.moods.includes(m) ? k : 0) - S.amp[m]) * e(1.5);
    const A = S.amp, t = S.t;
    // the marble is the middle of everything
    U.fTilt.value.z = st.x; U.fTilt.value.w = st.z;
    U.fTilt.value.x = 0.055 * A.tray * Math.sin(t * 0.33); U.fTilt.value.y = 0.055 * A.tray * Math.sin(t * 0.21 + 1.3);
    // the mattress: the dent lags a little behind you, so you are always rolling out of it
    S.sag += ((st.live && st.ground ? 0.42 : 0) - S.sag) * e(st.ground ? 5 : 9);
    const sg = U.fSag.value; sg.x += (st.x - sg.x) * e(7); sg.y += (st.z - sg.y) * e(7); sg.z = S.sag;
    // every landing sends a ring out
    if (st.live && st.ground && !S.wasGround && S.vy < -7) ripple(st.x, st.z, Math.min(0.85, Math.max(0.18, -S.vy / 24)));
    S.wasGround = st.ground; if (!st.ground) S.vy = st.vy;
    for (const r of U.fRip.value) if (r.w !== 0) { r.z += dt; if (r.z > 4.5) r.set(0, 0, 0, 0); }
    // the swell: one hump, start to moon, again and again
    S.swellQ += 11 * dt;      // a little slower than a marble at full roll, so it can be caught and ridden if (S.swellQ > S.q1) S.swellQ = S.q0;
    const edge = Math.min(1, (S.swellQ - S.q0) / 12, (S.q1 - S.swellQ) / 12);
    U.fSwell.value.z = S.swellQ; U.fSwell.value.w = 1.5 * A.swell * Math.max(0, edge);
    // surfing: how squarely the marble is sitting on the hump right now (0..1). the game pushes it along while this is up
    { const su = (st.x * U.fSwell.value.x + st.z * U.fSwell.value.y - S.swellQ) / 7; T.surf = st.live && st.ground ? A.swell * Math.max(0, edge) * Math.exp(-su * su) : 0; }
    // the rest
    S.refY += (st.y - S.refY) * e(2.5);
    U.fMisc.value.set(0.2 * A.inhale * (0.5 - 0.5 * Math.cos(t * 0.7)), S.refY, 2.6 * A.rise, 0.05 * A.ribbon);
    // a heart, once you are waking: two thumps and a rest, quicker the less sleep is left
    const need = st.live ? Math.min(1, Math.max(0, (42 - st.sleep) / 30)) : 0;
    { const p0 = S.beatPh; S.beatPh = (S.beatPh + dt * (1.0 + need * 1.1)) % 1; if (need > 0 && S.beatPh < p0 && T.onBeat) T.onBeat(need); }
    const th = (p) => (p >= 0 && p < 0.22 ? Math.sin((p / 0.22) * Math.PI) : 0);
    U.fBeat.value.x = need * 0.42 * (th(S.beatPh) + 0.6 * th(S.beatPh - 0.3));
    U.fBeat.value.y = t * 0.5;
    S.breathe = 0.6 * A.breathe;
    T.act = Math.max(A.breathe, A.tray, A.swell, A.rise, A.ribbon, A.inhale, need * 0.8);      // how much the floor is up to: what the hum follows
    T.on = k > 0.002 || S.sag > 0.002 || need > 0 || U.fRip.value.some((r) => r.w !== 0);
    U.fBeat.value.z = T.on ? 1 : 0;
  }
  T.uniforms = U; T.glsl = glsl; T.d = d; T.level = level; T.update = update; T.ripple = ripple; T.S = S;
  T.breathe = () => S.breathe;
  return T;
}
