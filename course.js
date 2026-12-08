// course.js — the course: a grid of tilted tiles hanging in the sky. This file holds the recipe that
// lays a course out, the surface the marble feels, and the mesh you see.

export const CS = 4;            // one tile, in world units
export const STEP = 0.4;        // the tallest lip the marble rides up without noticing
export const RAIL_H = 1.15;
import { moodsFor } from './terrain.js';
export const KIND = { NONE: 0, ICE: 1, STICKY: 2, BOOST: 3, BOUNCE: 4, PLATE: 5, CHECK: 6, ROAD: 7, STEEL: 8, BELT: 9 };
const SKIRT = 17;               // how far the cliffs hang down before they dissolve

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ============================================================ the builder
// Pieces are written in a local frame: `a` runs along the course, `s` across it. The course only ever
// heads +x or +z, so it always comes down the screen towards the camera and never crosses itself.
class Builder {
  constructor(rng) {
    this.rng = rng; this.cells = new Map(); this.rails = []; this.ents = []; this.wps = []; this.alts = [];
    this.cur = { x: 0, z: 0, h: 0, d: 0, w: 3, n: 0 }; this.seg = 0; this.conflict = false; this.undo = null;
  }
  r(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }
  int(a, b) { return a + Math.floor(this.rng() * (b - a + 1)); }
  chance(p) { return this.rng() < p; }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
  far() { return this.cur.d === 0 ? -1 : 1; }                      // the side of the course away from the camera
  W(al, sl) { const c = this.cur; return c.d === 0 ? [c.x + al, c.z + sl] : [c.x - sl, c.z + al]; }
  L(X, Z) { const c = this.cur; return c.d === 0 ? [X - c.x, Z - c.z] : [Z - c.z, c.x - X]; }
  D(da, ds) { return this.cur.d === 0 ? [da, ds] : [-ds, da]; }
  lane(w = this.cur.w) { const s0 = -Math.floor(w / 2); return [s0, s0 + w, s0 + w / 2]; }
  ij(a, s) { const c = this.cur; return c.d === 0 ? [c.x + a, c.z + s] : [c.x - s - 1, c.z + a]; }
  put(a, s, fn, o) {
    const [i, j] = this.ij(a, s); const key = i + ',' + j; const old = this.cells.get(key);
    if (old && old.seg !== this.seg) { this.conflict = true; return null; }
    const hh = (I, J) => { const l = this.L(I, J); return fn(l[0], l[1]); };
    const cell = { i, j, h: [hh(i, j), hh(i + 1, j), hh(i, j + 1), hh(i + 1, j + 1)], k: (o && o.k) || 0, ax: 0, az: 0, seg: this.seg };
    if (o && o.dir) { const d = this.D(o.dir[0], o.dir[1]); cell.ax = d[0]; cell.az = d[1]; }
    if (!old && this.undo) this.undo.keys.push(key);
    this.cells.set(key, cell); return cell;
  }
  surf(a0, a1, s0, s1, fn, o) { for (let a = a0; a < a1; a++) for (let s = s0; s < s1; s++) this.put(a, s, fn, o); }
  flat(a0, a1, s0, s1, h, o) { this.surf(a0, a1, s0, s1, () => h, o); }
  slope(a0, a1, s0, s1, hA, hB, o) { const k = (hB - hA) / (a1 - a0); this.surf(a0, a1, s0, s1, (al) => hA + k * (al - a0), o); }
  get(a, s) { const [i, j] = this.ij(a, s); return this.cells.get(i + ',' + j); }
  hole(a, s) { const [i, j] = this.ij(a, s); const key = i + ',' + j; const c = this.cells.get(key); if (c && c.seg === this.seg) this.cells.delete(key); }
  kind(a, s, k, dir) { const c = this.get(a, s); if (!c) return; c.k = k; if (dir) { const d = this.D(dir[0], dir[1]); c.ax = d[0]; c.az = d[1]; } }
  rail(a, s, side) {
    const e = side === 'L' ? [a, s, a + 1, s] : side === 'R' ? [a, s + 1, a + 1, s + 1] : side === 'N' ? [a, s, a, s + 1] : [a + 1, s, a + 1, s + 1];
    const p = this.W(e[0], e[1]), q = this.W(e[2], e[3]); const [i, j] = this.ij(a, s);
    this.rails.push({ x1: p[0], z1: p[1], x2: q[0], z2: q[1], i, j });
  }
  railsLR(a0, a1, s0, s1) { for (let a = a0; a < a1; a++) { this.rail(a, s0, 'L'); this.rail(a, s1 - 1, 'R'); } }
  ent(type, al, sl, o) {
    const p = this.W(al, sl); const e = { type, x: p[0] * CS, z: p[1] * CS, ...(o || {}) };
    if (o && o.dir) { const d = this.D(o.dir[0], o.dir[1]); e.dx = d[0]; e.dz = d[1]; }
    this.ents.push(e); return e;
  }
  tooth(al, sl, o) { this.ent('tooth', al, sl, o); }
  line(a0, s0, a1, s1, n, o) { for (let k = 0; k < n; k++) { const t = n === 1 ? 0.5 : k / (n - 1); this.tooth(a0 + (a1 - a0) * t, s0 + (s1 - s0) * t, o); } }
  wp(al, sl, o) { const p = this.W(al, sl); this.wps.push({ x: p[0] * CS, z: p[1] * CS, hw: 4, ...(o || {}) }); }
  P(al, sl, y) { const p = this.W(al, sl); return [p[0] * CS, y, p[1] * CS]; }      // a point in the air, for things that fly
  // the course changes heading: the new lane's centre line starts at local (al, sl). al must be a half, sl a whole number.
  turnTo(al, sl) {
    const c = this.cur, w = this.W(al, sl);
    if (c.d === 0) { c.d = 1; c.x = Math.round(w[0] + 0.5); c.z = Math.round(w[1]); } else { c.d = 0; c.x = Math.round(w[0]); c.z = Math.round(w[1] - 0.5); }
  }
  // a railed steel alley two tiles wide: how you arrive at anything that is going to pick you up
  alley(len, h) { this.flat(0, len, -1, 1, h, { k: KIND.STEEL, dir: [1, 0] }); this.railsLR(0, len, -1, 1); }
  go(n, dh = 0, w) { const c = this.cur; if (c.d === 0) c.x += n; else c.z += n; c.h += dh; c.n += n; if (w) c.w = w; }
  begin() { this.seg++; this.conflict = false; this.undo = { cur: { ...this.cur }, ents: this.ents.length, wps: this.wps.length, rails: this.rails.length, keys: [] }; }
  rollback() { const u = this.undo; for (const k of u.keys) this.cells.delete(k); this.cur = u.cur; this.ents.length = u.ents; this.wps.length = u.wps; this.rails.length = u.rails; this.conflict = false; }
}

// ============================================================ the pieces
const SEG = {
  start(b) {
    const h = b.cur.h;
    b.flat(-2, 3, -2, 3, h, { k: KIND.CHECK });
    for (let s = -2; s < 3; s++) b.rail(-2, s, 'N');
    for (let a = -2; a < 3; a++) { b.rail(a, -2, 'L'); b.rail(a, 2, 'R'); }
    b.rail(2, -2, 'F'); b.rail(2, 2, 'F');
    b.ent('bed', -1, 0.5, { dir: [1, 0] }); b.ent('spawn', 1, 0.5); b.ent('check', 1, 0.5, { first: true });
    b.ent('hint', 1, 0.5, { text: 'roll with the arrow keys · the moon is waiting at the bottom', key: 'roll' });
    b.wp(1, 0.5, { hw: 8 }); b.wp(3, 0.5, { hw: 6 }); b.go(3, 0, 3);
  },

  straight(b, D, len = b.int(4, 7), w = b.pick([2, 3, 3, 3, 4]), drop = b.pick([0, 0, 1, 1, 2])) {
    const [s0, s1, c] = b.lane(w), h = b.cur.h;
    b.slope(0, len, s0, s1, h, h - drop);
    if (w <= 2 && D.rails) b.railsLR(0, len, s0, s1);
    if (b.chance(0.8)) {
      const wig = w >= 3 && b.chance(0.5) ? 0.8 : 0, n = Math.max(2, Math.round(len * 1.2));
      for (let k = 0; k < n; k++) { const a = 0.6 + (len - 1.2) * (k / (n - 1)); b.tooth(a, c + wig * Math.sin(a * 1.3)); }
    }
    if (D.jar) b.ent('eyes', len * 0.5, c);                                                     // a jar of spare eyes: multiball
    b.wp(len * 0.5, c, { hw: w * 2 }); b.wp(len, c, { hw: w * 2 }); b.go(len, -drop, w);
  },

  ramp(b, D, len = b.int(3, 5), drop = b.int(3, 6), w = b.pick([2, 3, 3])) { SEG.straight(b, D, len, w, drop); },

  steps(b, D, n = b.int(3, 5), w = 3) {
    const [s0, s1, c] = b.lane(w), h = b.cur.h;
    for (let k = 0; k < n; k++) { b.flat(k * 2, k * 2 + 2, s0, s1, h - k * 1.5); b.tooth(k * 2 + 1, c, { gold: k === n - 1 && b.chance(0.4) }); }
    b.wp(n, c, { hw: 6 }); b.wp(n * 2, c, { hw: 6 }); b.go(n * 2, -(n - 1) * 1.5, w);
  },

  // a square landing where the course changes its mind
  turn(b, D) {
    if (b.cur.w > 3) SEG.straight(b, D, 3, 3, 0);
    const c = b.cur, h = c.h, P = 4, exit = c.d === 0 ? 1 : -1;
    b.flat(0, P, -2, 2, h);
    if (D.rails || b.chance(0.55 - D.hard * 0.5)) {
      for (let s = -2; s < 2; s++) b.rail(P - 1, s, 'F');
      for (let a = 0; a < P; a++) b.rail(a, exit > 0 ? -2 : 1, exit > 0 ? 'L' : 'R');
    }
    for (let k = 0; k < 4; k++) { const t = ((k + 0.5) / 4) * Math.PI / 2; b.tooth(2 * Math.sin(t), exit * (2 - 2 * Math.cos(t))); }
    b.wp(1.7, 0, { hw: 7, spd: 8 }); b.wp(2, exit * 1.3, { hw: 7, spd: 8 });
    if (c.d === 0) { c.x += 2; c.z += 2; c.d = 1; } else { c.x += 2; c.z += 1; c.d = 0; }
    c.w = 3; c.n += P;
  },

  narrow(b, D, len = b.int(4, 7)) {
    const w = D.depth >= 4 && b.chance(0.2 + D.hard * 0.5) ? 1 : 2; const [s0, s1, c] = b.lane(w), h = b.cur.h, drop = b.pick([0, 0, 1]);
    b.slope(0, len, s0, s1, h, h - drop);
    if (D.rails) b.railsLR(0, len, s0, s1); else if (w === 1 && D.depth < 6) for (let a = 0; a < len; a++) b.rail(a, s0, 'L');
    b.line(0.7, c, len - 0.7, c, len); b.tooth(len / 2, c, { gold: true, alt: 1.7 });
    b.wp(0.4, c, { hw: w * 2, spd: 8 }); b.wp(len, c, { hw: w * 2, spd: 8 }); b.go(len, -drop, w);
  },

  zigzag(b, D, n = b.int(3, 4)) {
    const h = b.cur.h, dir = b.chance(0.5) ? 1 : -1; const seq = [];
    for (let k = 0; k < n; k++) seq.push([0, 2 * dir, 0, -2 * dir][k % 4]);
    seq.push(0);
    let prev = 0, a = 0;
    for (let k = 0; k < seq.length; k++) {
      const o = seq[k]; b.flat(a, a + 1, Math.min(o, prev) - 1, Math.max(o, prev) + 1, h);       // the row where it steps sideways
      if (D.depth <= 4) {                                                                        // the first zigzags you meet are fenced all the way round
        const lo = Math.min(o, prev) - 1, hi = Math.max(o, prev) + 1; b.rail(a, lo, 'L'); b.rail(a, hi - 1, 'R');
        for (let s = lo; s < hi; s++) { if (s < o - 1 || s >= o + 1) b.rail(a, s, 'F'); if (s < prev - 1 || s >= prev + 1) b.rail(a, s, 'N'); }
      }
      if (k < seq.length - 1) {
        b.flat(a + 1, a + 3, o - 1, o + 1, h); b.tooth(a + 0.5, (o + prev) / 2); b.tooth(a + 2, o, { gold: k === 1 });
        if (D.depth <= 4) b.railsLR(a + 1, a + 3, o - 1, o + 1);
        b.wp(a + 0.5, (o + prev) / 2, { hw: 4, spd: 8 }); b.wp(a + 2.5, o, { hw: 4, spd: 8 }); a += 3;
      } else a += 1;
      prev = o;
    }
    b.wp(a, 0, { hw: 4, spd: 8 }); b.go(a, 0, 2);
  },

  halfpipe(b, D, len = b.int(8, 12)) {
    const h = b.cur.h, drop = Math.round(len * 0.45);
    b.surf(0, len, -3, 3, (al, sl) => h - drop * clamp(al / len, 0, 1) + 2.6 * Math.pow(Math.min(1, Math.abs(sl) / 3), 2.2));
    b.kind(0, -1, KIND.BOOST, [1, 0]); b.kind(0, 0, KIND.BOOST, [1, 0]);
    for (let k = 0; ; k++) { const a = 1.2 + k / 1.3; if (a > len - 0.5) break; b.tooth(a, 2.1 * Math.sin(a * 0.8), { gold: k % 6 === 5 }); }
    b.wp(1, 0, { hw: 9 }); b.wp(len / 2, 0, { hw: 9 }); b.wp(len, 0, { hw: 4 }); b.go(len, -drop, 2);
  },

  // ---------- open ground, for a floor that moves: nothing to hold you, plenty of room to be carried about
  // a wide bare field with teeth strewn across it and gold out at the corners, where the tilt takes you
  plain(b, D, len = b.int(7, 9)) {
    const h = b.cur.h, drop = b.pick([0, 1, 1]);
    b.slope(0, len, -3, 3, h, h - drop);
    const n = b.int(3, 4);
    for (let k = 0; k < n; k++) { const a = 1.2 + (len - 2.4) * (k + 0.5) / n, sl = b.r(-1.8, 1.8); for (let q = 0; q < 5; q++) { const t = (q / 5) * 6.283; b.tooth(a + 0.8 * Math.cos(t), sl + 0.8 * Math.sin(t)); } }
    for (const [a, sl] of [[1, -2.5], [1, 2.5], [len - 1, -2.5], [len - 1, 2.5]]) if (b.chance(0.6)) b.tooth(a, sl, { gold: true });
    b.wp(len / 2, 0, { hw: 11 }); b.wp(len, 0, { hw: 8 }); b.go(len, -drop, 3);
  },
  // low rolling dunes, in both directions at once
  dunes(b, D, len = b.int(8, 10)) {
    const h = b.cur.h, drop = Math.round(len / 4);
    b.surf(0, len, -2, 2, (al, sl) => h - drop * clamp(al / len, 0, 1) + 0.7 * Math.sin(al * 1.15) * Math.cos(sl * 1.25) * clamp(Math.min(al, len - al), 0, 1));
    for (let a = 1; a < len; a += 0.9) b.tooth(a, 1.3 * Math.sin(a * 1.15));
    b.wp(len / 2, 0, { hw: 7 }); b.wp(len, 0, { hw: 6 }); b.go(len, -drop, 3);
  },
  // broad shallow terraces: three wide shelves, each a little lower
  terraces(b, D, n = 3) {
    const h = b.cur.h, L = 3;
    for (let k = 0; k < n; k++) { b.flat(k * L, k * L + L, -3, 3, h - k); b.line(k * L + 1.5, -2.2, k * L + 1.5, 2.2, 5); if (b.chance(0.5)) b.tooth(k * L + 2.4, b.r(-2, 2), { gold: true }); }
    b.wp(n * L / 2, 0, { hw: 11 }); b.wp(n * L, 0, { hw: 8 }); b.go(n * L, -(n - 1), 3);
  },

  waves(b, D, len = b.int(8, 11), w = 3) {
    const [s0, s1, c] = b.lane(w), h = b.cur.h, drop = Math.round(len / 4);
    b.surf(0, len, s0, s1, (al) => h - drop * al / len + 0.75 * Math.sin(al * Math.PI / 2) * clamp(Math.min(al, len - al), 0, 1));
    for (let a = 1; a < len; a++) b.tooth(a, c, { alt: Math.sin(a * Math.PI / 2) > 0.5 ? 1.2 : 0 });
    b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, -drop, w);
  },

  bowl(b) {
    const h = b.cur.h, dep = 2.8, R = 4;
    b.surf(0, 8, -4, 4, (al, sl) => { const r = Math.hypot(al - 4, sl); const hb = r < R ? h - dep * (1 - (r / R) * (r / R)) : h; return al >= 4 && Math.abs(sl) <= 1 ? h - dep : hb; });
    for (let k = 0; k < 10; k++) { const t = (k / 10) * 6.283; b.tooth(4 + 2.6 * Math.cos(t), 2.6 * Math.sin(t)); }
    b.tooth(4, 0, { gold: true });
    b.wp(1, 0, { hw: 9 }); b.wp(4, 0, { hw: 9 }); b.wp(8, 0, { hw: 4 }); b.go(8, -dep, 2);
  },

  // the long safe way round, or the short thin way across
  split(b, D, len = b.int(8, 10)) {
    const h = b.cur.h, drop = 2, side = b.chance(0.5) ? 1 : -1;
    b.flat(0, 2, -3, 4, h); b.flat(len - 2, len, -3, 4, h - drop);
    const f = (al) => h - drop * clamp((al - 2) / (len - 4), 0, 1);
    const safe = side > 0 ? [-3, -1] : [2, 4], risky = side > 0 ? [3, 4] : [-3, -2];
    b.surf(2, len - 2, safe[0], safe[1], f); b.surf(2, len - 2, risky[0], risky[1], f);
    const sc = (safe[0] + safe[1]) / 2, rc = (risky[0] + risky[1]) / 2;
    b.line(2.5, sc, len - 2.5, sc, len - 4);
    for (let a = 2.6; a < len - 2.5; a += 1.2) b.tooth(a, rc, { gold: true });
    if (b.chance(0.7)) b.ent('snap', len / 2, rc);
    if (D.depth <= 4) { b.railsLR(2, len - 2, risky[0], risky[1]); b.railsLR(2, len - 2, safe[0], safe[1]); for (let s = Math.min(safe[1], risky[1]); s < Math.max(safe[0], risky[0]); s++) { b.rail(1, s, 'F'); b.rail(len - 2, s, 'N'); } }      // both lanes are fenced the first times you meet one
    b.wp(1, 0.5, { hw: 10 }); b.wp(2.5, sc, { hw: 4, spd: 10 }); b.wp(len - 2.5, sc, { hw: 4, spd: 10 }); b.wp(len, 0.5, { hw: 10 }); b.go(len, -drop, 3);
  },

  slalom(b, D, len = b.int(8, 11)) {
    const h = b.cur.h, drop = 2, c = 0.5;
    b.slope(0, len, -2, 3, h, h - drop);
    let k = 0;
    for (let a = 1.5; a < len - 1; a += 2.2, k++) {
      const sd = k % 2 ? 1 : -1;
      b.ent(b.chance(0.45) ? 'flamingo' : 'pin', a, c + sd * 1.2);
      b.tooth(a, c - sd * 1.3); b.tooth(a + 1.1, c);
    }
    b.ent('stand', b.r(1.5, len - 1.5), c + b.far() * 2.1);
    if (b.chance(0.5)) b.ent('plate', len * 0.62, c - b.far() * 0.4);
    b.wp(len / 2, c, { hw: 10 }); b.wp(len, c, { hw: 10 }); b.go(len, -drop, 3);
  },

  gallery(b, D, len = b.int(6, 9)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, far = b.far();
    b.flat(0, len, s0, s1, h);
    for (let a = 1; a < len - 1; a += 3) {
      const s = far > 0 ? s1 : s0 - 1;
      b.flat(a, a + 1, s, s + 1, h + 2);
      b.ent(b.pick(['statue', 'statue', 'poster', 'stand']), a + 0.5, s + 0.5, { size: b.r(3.6, 5.4) });
    }
    b.line(0.6, c, len - 0.6, c, Math.round(len * 1.1));
    if (b.chance(0.35)) b.ent('door', len * 0.5, c + far * 0.9);
    else if (b.chance(0.5)) b.ent('plate', len * 0.5, c + far * 0.7);
    b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  gap(b, D) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, g = 1;
    b.flat(0, 3, s0, s1, h); if (D.rails) b.railsLR(0, 3, s0, s1);
    b.flat(3 + g, 7 + g, s0 - 1, s1 + 1, h - 1);
    for (let k = 0; k < 5; k++) { const t = k / 4; b.tooth(2.4 + t * (g + 1.6), c, { alt: 0.4 + 2.4 * Math.sin(t * Math.PI), gold: k === 2 }); }
    b.ent('hint', 0.5, c, { text: 'SPACE hops the gap', key: 'hop' });
    b.wp(1.5, c, { hw: 6, spd: 11 }); b.wp(2.75, c, { hw: 6, spd: 11, hop: true }); b.wp(4.5 + g, c, { hw: 8 }); b.wp(7 + g, c, { hw: 8 }); b.go(7 + g, -1, 3);
  },

  boostjump(b) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h;
    b.slope(0, 3, s0, s1, h, h - 1, { k: KIND.BOOST, dir: [1, 0] });
    b.slope(3, 4, s0, s1, h - 1, h - 0.1);
    b.flat(6, 11, s0 - 1, s1 + 1, h - 3);
    for (let k = 0; k < 6; k++) { const t = k / 5; b.tooth(3.6 + t * 3.4, c, { alt: 0.6 + 2.6 * Math.sin(t * Math.PI), gold: k % 2 === 0 }); }
    b.ent('hint', 0.3, c, { text: 'do not brake', key: 'boost' });
    b.wp(1.5, c, { hw: 6, spd: 30 }); b.wp(3.9, c, { hw: 6, spd: 30 }); b.wp(7.5, c, { hw: 8, spd: 30 }); b.wp(11, c, { hw: 8, spd: 9 }); b.go(11, -3, 3);
  },

  // a pillow that throws you at a shelf of gold
  ledge(b) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, far = b.far(), len = 6;
    b.flat(0, len, s0, s1, h);
    const s = far > 0 ? s1 : s0 - 2;
    b.flat(2, 5, s, s + 2, h + 3);
    b.kind(1, far > 0 ? s1 - 1 : s0, KIND.BOUNCE);
    for (let a = 2.5; a < 5; a += 0.9) b.tooth(a, s + 1, { gold: true });
    b.ent('snap', 3.5, s + 1.3);
    b.line(0.6, c, len - 0.6, c, 5);
    b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  icesheet(b, D, len = b.int(7, 9)) {
    const h = b.cur.h; b.flat(0, len, -3, 4, h, { k: KIND.ICE });
    const holes = 2 + Math.round(D.hard * 3);
    for (let k = 0; k < holes; k++) b.hole(b.int(1, len - 2), b.pick(D.hard > 0.5 ? [-3, -2, -1, 2, 3] : [-3, -2, 2, 3]));
    for (let k = 0; k < 10; k++) b.tooth(b.r(0.7, len - 0.7), b.r(-2.4, 3.4), { gold: k < 2 });
    b.ent('hint', 0.2, 0.5, { text: 'ice. steer early.', key: 'ice' });
    b.wp(len / 2, 0.5, { hw: 6, spd: 7 }); b.wp(len, 0.5, { hw: 6, spd: 7 }); b.go(len, 0, 3);
  },

  fishwind(b, D, len = b.int(8, 10)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h; b.flat(0, len, s0, s1, h);
    let dir = b.chance(0.5) ? 1 : -1;
    for (let a = 1.5; a < len - 1.5; a += 3.2) {
      b.ent('wind', a + 0.8, c, { dir: [0, dir], len: 1.6 * CS, power: 10 + D.hard * 6 });
      b.tooth(a + 0.8, c - dir * 0.9); b.tooth(a + 0.8, c - dir * 0.2); dir = -dir;
    }
    b.ent('hint', 0.2, c, { text: 'the fish are commuting. lean into them.', key: 'fish' });
    b.wp(len / 2, c, { hw: 6, spd: 9 }); b.wp(len, c, { hw: 6, spd: 9 }); b.go(len, 0, 3);
  },

  handgarden(b, D, len = b.int(7, 9)) {
    const h = b.cur.h, c = 0.5; b.flat(0, len, -2, 3, h);
    let k = 0;
    for (let a = 1.2; a < len - 0.8; a += 1.7, k++) {
      b.ent('handhole', a, c + [-1.5, 0.9, -0.3, 1.6, -1.0][k % 5], { phase: (k * 0.37) % 1, period: 4.8 - D.hard * 1.5 });
      b.tooth(a + 0.85, c + [1.2, -1.3, 1.4, -0.6, 0.5][k % 5]);
    }
    b.ent('hint', 0.2, c, { text: 'the holes have hands in them', key: 'hand' });
    b.wp(len / 2, c, { hw: 10, spd: 10 }); b.wp(len, c, { hw: 10 }); b.go(len, 0, 3);
  },

  clocknest(b, D) {
    const h = b.cur.h, c = 0.5, len = 6; b.flat(0, len, -2, 3, h);
    const n = 1 + Math.round(D.hard * 2);
    for (let k = 0; k < n; k++) b.ent('clock', 2.6 + k * 1.1, c + (k % 2 ? 1.6 : -1.6), { asleep: true });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.tooth(2.4 + i * 0.7, c - 0.7 + j * 0.7, { gold: i === 1 && j === 1 });
    b.ent('hint', 0.2, c, { text: 'clocks eat your teeth — hop on one to hit snooze', key: 'clock' });
    b.wp(len / 2, c, { hw: 10 }); b.wp(len, c, { hw: 10 }); b.go(len, 0, 3);
  },

  stompers(b, D, n = b.int(2, 3)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, len = n * 3 + 1; b.flat(0, len, s0, s1, h);
    for (let k = 0; k < n; k++) {
      b.ent('stomper', 2 + k * 3, c, { phase: (k * 0.41) % 1, period: 3.5 - D.hard });
      b.tooth(0.7 + k * 3, c); b.tooth(3.5 + k * 3, c, { gold: k === n - 1 });
    }
    b.ent('hint', 0.2, c, { text: 'the piano is coming down. wait for it.', key: 'piano' });
    b.wp(len / 2, c, { hw: 6, spd: 9 }); b.wp(len, c, { hw: 6, spd: 9 }); b.go(len, 0, 3);
  },

  crossing(b, D, lanes = b.int(1, 2)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h; let a = 0;
    for (let k = 0; k < lanes; k++) {
      b.flat(a, a + 2, s0, s1, h); b.tooth(a + 1, c); a += 2;
      b.flat(a, a + 2, -6, 7, h, { k: KIND.ROAD });
      b.ent('herd', a + 1, c, { dir: [0, k % 2 ? -1 : 1], span: 6.5 * CS, speed: 9 + D.hard * 5, n: 3 });
      b.tooth(a + 1, c, { gold: true }); a += 2;
    }
    b.flat(a, a + 2, s0, s1, h); a += 2;
    b.ent('hint', 0.2, c, { text: 'look both ways', key: 'herd' });
    b.wp(a / 2, c, { hw: 6, spd: 9 }); b.wp(a, c, { hw: 6, spd: 9 }); b.go(a, 0, 3);
  },

  // ============================================================ more than one way down

  // a card on a little landing of its own
  cardpad(b, D, task) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h; b.flat(0, 2, s0, s1, h);
    if (D.rails) b.railsLR(0, 2, s0, s1);
    putCard(b, D, 1, c, task);
    b.wp(1, c, { hw: 6 }); b.wp(2, c, { hw: 6 }); b.go(2, 0, 3);
  },

  // the low road ramps down; the high road stays where it is, thin and golden, and steps off its inner edge land on the low one
  highroad(b, D, len = b.int(8, 10)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, far = b.far(), drop = 3;
    const u0 = far > 0 ? s1 : s0 - 2, u1 = u0 + 2, uc = u0 + 1;
    b.flat(0, 2, s0, s1, h); b.slope(2, 5, s0, s1, h, h - drop); b.flat(5, len, s0, s1, h - drop);
    b.flat(0, len - 3, u0, u1, h); b.slope(len - 3, len - 1, u0, u1, h, h - drop); b.flat(len - 1, len, u0, u1, h - drop);
    for (let a = 2.4; a < len - 4.4; a += 1.1) b.tooth(a, uc, { gold: true });
    b.line(0.6, c, len - 0.6, c, len - 2);
    b.ent(b.chance(0.5) ? 'flamingo' : 'pin', 6.3, c - far * 0.7); if (len > 8) b.ent('pin', len - 1.6, c + far * 0.6);
    putCard(b, D, len - 3.7, uc, b.pick(['free', 'chain']));
    if (D.rails) { for (let a = 0; a < len; a++) { b.rail(a, far > 0 ? u1 - 1 : u0, far > 0 ? 'R' : 'L'); b.rail(a, far > 0 ? s0 : s1 - 1, far > 0 ? 'L' : 'R'); } }
    b.wp(1, c, { hw: 6 }); b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, -drop, 3);
  },

  // the road carries on. off to one side, over a short bridge, something is waiting on a shelf of its own
  spur(b, D) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, len = 6, side = b.chance(0.5) ? 1 : -1;
    b.flat(0, len, s0, s1, h);
    const g0 = side > 0 ? s1 : s0 - 2, p0 = side > 0 ? s1 + 2 : s0 - 5, pc = p0 + 1.5, out = side > 0 ? p0 + 2 : p0;
    b.flat(2, 4, g0, g0 + 2, h); b.flat(1, 5, p0, p0 + 3, h);
    putCard(b, D, 3, pc, b.pick(['still', 'chain', 'pay', 'lights', 'free']));
    b.tooth(3, g0 + 1, { gold: true }); b.tooth(2, pc, { gold: true }); b.tooth(4, pc, { gold: true });
    b.line(0.6, c, len - 0.6, c, 5);
    if (D.rails) {
      for (let s = g0; s < g0 + 2; s++) { b.rail(2, s, 'N'); b.rail(3, s, 'F'); }
      for (let s = p0; s < p0 + 3; s++) { b.rail(1, s, 'N'); b.rail(4, s, 'F'); }
      for (let a = 1; a < 5; a++) b.rail(a, out, side > 0 ? 'R' : 'L');
      b.rail(1, side > 0 ? p0 : p0 + 2, side > 0 ? 'L' : 'R'); b.rail(4, side > 0 ? p0 : p0 + 2, side > 0 ? 'L' : 'R');
      for (let a = 0; a < len; a++) { b.rail(a, side > 0 ? s0 : s1 - 1, side > 0 ? 'L' : 'R'); if (a < 2 || a >= 4) b.rail(a, side > 0 ? s1 - 1 : s0, side > 0 ? 'R' : 'L'); }
    }
    b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  // three lanes: a plain wide one, a boosted one with a hole in it, and a thin frozen one with the gold on it
  threeway(b, D, len = b.int(9, 11)) {
    const h = b.cur.h, drop = 2, near = -b.far(), g = Math.floor(len / 2);
    const f = (al) => h - drop * clamp((al - 2) / (len - 4), 0, 1);
    b.flat(0, 2, -4, 5, h); b.flat(len - 2, len, -4, 5, h - drop);
    const N = near > 0 ? [2, 5] : [-4, -1], M = near > 0 ? [-1, 1] : [0, 2], F = near > 0 ? [-4, -2] : [3, 5];
    const nc = (N[0] + N[1]) / 2, mc = (M[0] + M[1]) / 2, fc = (F[0] + F[1]) / 2;
    b.surf(2, len - 2, N[0], N[1], f);
    b.surf(2, g, M[0], M[1], f, { k: KIND.BOOST, dir: [1, 0] }); b.surf(g + 1, len - 2, M[0], M[1], f);
    b.surf(2, len - 2, F[0], F[1], f, { k: KIND.ICE });
    b.line(2.5, nc, len - 2.5, nc, len - 4);
    for (let k = 0; k < 5; k++) { const t = k / 4; b.tooth(g - 0.8 + t * 2.6, mc, { alt: 0.5 + 2.2 * Math.sin(t * Math.PI), gold: true }); }
    for (let a = 2.6; a < len - 2.5; a += 1.3) b.tooth(a, fc, { gold: true });
    if (D.depth <= 4) b.railsLR(2, len - 2, N[0], N[1]);                                       // the first ones you meet have a fenced plain lane
    for (let s = -4; s < 5; s++) { const inn = (r) => s >= r[0] && s < r[1]; if (!inn(N) && !inn(M) && !inn(F)) { b.rail(1, s, 'F'); b.rail(len - 2, s, 'N'); } }      // the gaps between the lanes are always fenced off at both ends
    b.wp(1, 0.5, { hw: 10 }); b.wp(2.5, nc, { hw: 5, spd: 10 }); b.wp(len - 2.5, nc, { hw: 5, spd: 10 }); b.wp(len, 0.5, { hw: 10 }); b.go(len, -drop, 3);
  },

  // ============================================================ the machine: things that take the marble off you for a moment

  // a pinball wire ramp over nothing at all
  wireramp(b, D, style = b.pick(D.depth < 2 ? ['hump', 'loop', 'snake'] : ['hump', 'loop', 'loop', 'snake', 'dive'])) {
    const h = b.cur.h, G = style === 'loop' ? 8 : b.int(7, 9), drop = b.int(3, 5), y0 = h + 1.3, y1 = h - drop + 1.3, a0 = 1.9, a1 = 2 + G + 0.45;
    b.alley(2, h);
    const pts = [b.P(a0, 0, y0)];
    if (style === 'loop') {
      const R = 4.3, la = 4.3, ly = y0 + 2.2;
      pts.push(b.P(3.1, 0, y0 + 1.2));
      for (let k = 0; k <= 8; k++) { const th = (k / 8) * 6.2832; pts.push(b.P(la + (R * Math.sin(th)) / CS, 0.9 * (k / 8), ly + R * (1 - Math.cos(th)))); }
      pts.push(b.P(la + 1.7, 0.8, ly - 0.9), b.P(2 + G - 1.3, 0.5, y1 + 1.7));
    } else {
      for (let k = 1; k <= 6; k++) {
        const t = k / 7, a = a0 + (a1 - 0.8 - a0) * t, sm = t * t * (3 - 2 * t); let y = y0 + (y1 - y0) * sm, sl = 0.5 * sm;
        if (style === 'hump') y += 3.4 * Math.sin(Math.PI * t) * (1 - 0.3 * t);
        else if (style === 'snake') { y += 1.8 * Math.sin(Math.PI * t); sl += 1.5 * Math.sin(6.2832 * t); }
        else y += 3.0 * Math.sin(Math.PI * Math.min(1, t * 2.4)) * (t < 0.42 ? 1 : 0) - 3.4 * Math.sin(Math.PI * clamp((t - 0.42) / 0.58, 0, 1));
        pts.push(b.P(a, sl, y));
      }
    }
    pts.push(b.P(a1 - 0.8, 0.5, y1 + 0.5), b.P(a1, 0.5, y1 + 0.15));
    b.ent('ride', a0, 0, { kind: 'wire', pts, frames: style === 'loop' ? 'pt' : 'up', launch: style === 'loop' ? 21 : 17, teeth: 6, skin: 'ramp', y0: h, label: style === 'loop' ? 'LOOP' : 'WIRE RAMP', score: style === 'loop' ? 100 : 50 });
    b.flat(2 + G, 5 + G, -1, 2, h - drop);
    b.ent('hint', 0.3, 0, { text: 'wire ramp. let go and enjoy it.', key: 'wire' });
    b.wp(1, 0, { hw: 4 }); b.wp(a0, 0, { hw: 4 }); b.wp(2 + G + 0.6, 0.5, { hw: 5 }); b.wp(5 + G, 0.5, { hw: 6 }); b.go(5 + G, -drop, 3);
  },

  // the course turns a corner in mid-air
  wireturn(b, D) {
    const c = b.cur, h = c.h, drop = b.int(2, 4), e = c.d === 0 ? 1 : -1, y0 = h + 1.3, y1 = h - drop + 1.3;
    b.alley(2, h);
    const pts = [b.P(1.9, 0, y0), b.P(3.1, 0, y0 + 1.5), b.P(4.1, e * 0.5, y0 + 2.3), b.P(4.5, e * 1.9, y0 + 1.9), b.P(4.5, e * 3.6, y1 + 1.9), b.P(4.5, e * 5.4, y1 + 0.15)];
    b.ent('ride', 1.9, 0, { kind: b.chance(0.5) ? 'chute' : 'wire', pts, launch: 16, teeth: 4, skin: 'ramp', y0: h, label: 'CORNER', score: 40 });
    b.wp(1, 0, { hw: 4 }); b.wp(1.9, 0, { hw: 4 }); b.wp(4.2, e * 1.2, { hw: 4 });
    b.turnTo(4.5, e * 5); c.h = h - drop; c.w = 3; c.n += 8;
    b.flat(0, 3, -1, 2, c.h); b.wp(0.5, 0.5, { hw: 6 }); b.wp(3, 0.5, { hw: 6 }); b.go(3, 0, 3);
  },

  // round and round a tall thing, a long way down
  helix(b, D) {
    const h = b.cur.h, N = b.pick(D.depth < 3 ? [1, 2] : [2, 2, 3]), drop = N * 6 + 1, R = 5.6, Rt = R / CS, e = -b.far(), a1 = 3.6;
    const y0 = h + 1.3, y1 = h - drop + 1.3, yS = y0 - 0.3;
    b.alley(2, h);
    const pts = [b.P(1.9, 0, y0), b.P(2.8, 0, y0 - 0.1)];
    for (let k = 0; k <= 8 * N; k++) { const ph = (k * Math.PI) / 4; pts.push(b.P(a1 + Rt * Math.sin(ph), e * Rt * (1 - Math.cos(ph)), yS - (drop - 1.0) * (k / (8 * N)))); }
    pts.push(b.P(a1 + 1.2, 0, y1 + 0.5), b.P(a1 + 2.1, 0, y1 + 0.15));
    b.put(3, e > 0 ? 1 : -2, () => h - drop - 3);
    const tp = b.P(a1, e * Rt, h - drop - 3);
    b.ent('ride', 1.9, 0, { kind: b.chance(0.6) ? 'chute' : 'wire', pts, launch: 13, vmax: 22, grav: 26, out: 13, teeth: 5 * N, skin: 'tower', tx: tp[0], ty: tp[1], tz: tp[2], th: drop + 9, score: 60 * N });
    b.flat(5, 8, -1, 1, h - drop); b.railsLR(5, 6, -1, 1);
    b.wp(1, 0, { hw: 4 }); b.wp(1.9, 0, { hw: 4 }); b.wp(5.7, 0, { hw: 4 }); b.wp(8, 0, { hw: 4 }); b.go(8, -drop, 2);
  },

  // swallowed by one thing, spat out of another
  pipe(b, D) {
    const h = b.cur.h, G = b.int(6, 8), drop = b.int(2, 4), y0 = h + 1.3, y1 = h - drop + 1.3, sw = b.chance(0.5) ? 1 : -1, L = 3 + G;
    b.alley(3, h);
    const pts = [b.P(2.5, 0, y0 + 1.6), b.P(3.4, 0, y0 + 3.6), b.P(4.5, sw * 1.1, y0 + 5.2), b.P(3 + G * 0.5, sw * 1.4, y0 + 3.0), b.P(L - 1.7, -sw * 0.5, (y0 + y1) / 2 + 4.2),
      b.P(L - 0.5, 0.3, y1 + 3.4), b.P(L + 0.5, 0.5, y1 + 1.5), b.P(L + 1.4, 0.5, y1 + 0.25)];
    b.flat(L, L + 4, -1, 2, h - drop);
    b.ent('ride', 2.5, 0, { kind: 'pipe', pts, mouth: b.P(1.5, 0, y0), launch: 15, vmin: 12, vmax: 20, grav: 14, out: 12, swallow: true, inT: 0.3, hide0: 3, hide1: 3.4, teeth: 4, skin: 'pipe', y0: h, y1: h - drop, score: 60 });
    b.ent('hint', 0.3, 0, { text: 'it only wants to swallow you a little', key: 'pipe' });
    b.wp(1, 0, { hw: 4 }); b.wp(1.5, 0, { hw: 4 }); b.wp(L + 1.5, 0.5, { hw: 5 }); b.wp(L + 4, 0.5, { hw: 6 }); b.go(L + 4, -drop, 3);
  },

  // a cannon with lips, and a long way to the other side
  cannon(b, D) {
    const h = b.cur.h, G = b.int(9, 12), drop = b.int(4, 8), land = 4 + G, cp = b.P(2.9, 0, h);
    b.alley(4, h);
    b.flat(land, land + 4, -2, 3, h - drop);
    b.ent('ride', 2.9, 0, { kind: 'shot', pts: [b.P(2.9, 0, h + 2.4)], mouth: b.P(1.6, 0, h + 1.3), to: b.P(land + 1.6, 0.5, h - drop + 1.6), T: 1.2 + G * 0.04, hold: 0.8, inT: 0.25,
      skin: 'cannon', teeth: 7, cx: cp[0], cy: cp[1], cz: cp[2], score: 100 });
    b.ent('hint', 0.3, 0, { text: 'get in the cannon', key: 'cannon' });
    b.wp(1, 0, { hw: 4 }); b.wp(1.6, 0, { hw: 4 }); b.wp(land + 1.6, 0.5, { hw: 8 }); b.wp(land + 4, 0.5, { hw: 8 }); b.go(land + 4, -drop, 3);
  },

  // a raft on rails, pulled by whatever was available
  ferry(b, D) {
    const h = b.cur.h, G = b.int(6, 9), drop = b.pick([0, 1, 2, 3]), id = 'ferry' + b.ents.length, hx = 3.5;
    b.alley(2, h);
    b.flat(2 + G, 4 + G, -1, 1, h - drop, { k: KIND.STEEL, dir: [1, 0] }); b.railsLR(2 + G, 4 + G, -1, 1);
    const p1 = b.W(2 + G - hx / CS, 0);
    b.ent('ferry', 2 + hx / CS, 0, { tx: p1[0] * CS, tz: p1[1] * CS, y0: h, y1: h - drop, hx, hz: 3.7, dir: [1, 0], gate: id, speed: 9 + D.hard * 4 });
    b.ent('hint', 0.3, 0, { text: 'all aboard. it leaves when you are on it.', key: 'ferry' });
    b.wp(1, 0, { hw: 4 }); b.wp(2, 0, { hw: 3, gate: id }); b.wp(2 + G + 0.5, 0, { hw: 3 }); b.wp(4 + G, 0, { hw: 4 }); b.go(4 + G, -drop, 2);
  },

  // your weight is the mechanism
  seesaw(b, D) {
    const h = b.cur.h, a0 = 0.2, a1 = 0.4, hx = 6, py = h + hx * Math.tan(a0), drop = 1.5;
    b.alley(2, h);
    b.flat(3, 4, -1, 1, py - 1.75);
    b.ent('seesaw', 3.5, 0, { py, hx, hz: 1.9, a0, a1, dir: [1, 0], fence: D.depth <= 6 });
    b.flat(5, 8, -1, 2, h - drop);
    b.tooth(1, 0); b.tooth(6, 0.5); b.tooth(7, 0.5, { gold: true });
    b.ent('hint', 0.3, 0, { text: 'a see-saw. your weight is the mechanism.', key: 'seesaw' });
    b.wp(1, 0, { hw: 4 }); b.wp(2, 0, { hw: 2, spd: 10 }); b.wp(5.3, 0, { hw: 2, spd: 10 }); b.wp(8, 0.5, { hw: 6 }); b.go(8, -drop, 3);
  },

  // floors that let go
  trapdoors(b, D, n = b.int(5, 7)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, st = 0.5;
    b.flat(0, 2, s0, s1, h);
    for (let k = 0; k < n; k++) {
      b.ent('trapdoor', 2.5 + k, c, { py: h - (k + 1) * st, hx: 2, hz: 6, dir: [1, 0], delay: 0.5 - D.hard * 0.15, alt: k % 2 });
      const p = b.P(2.5 + k, c + (k % 2 ? 0.8 : -0.8), h - (k + 1) * st); b.ent('atooth', 2.5 + k, c, { px: p[0], py: p[1], pz: p[2], gold: k === n - 1 });
    }
    b.flat(2 + n, 4 + n, s0, s1, h - (n + 1) * st);
    b.ent('hint', 0.3, c, { text: 'trapdoors. do not stop.', key: 'trap' });
    b.wp(1, c, { hw: 6 }); b.wp(2 + n / 2, c, { hw: 6, spd: 13 }); b.wp(4 + n, c, { hw: 6 }); b.go(4 + n, -(n + 1) * st, 3);
  },

  // ============================================================ pinball

  // a table of pop bumpers with things standing on them, and slingshots on the way out
  bumpers(b, D) {
    const h = b.cur.h, c = 0.5, len = 8, drop = 1;
    b.slope(0, len, -2, 3, h, h - drop, { k: KIND.STEEL, dir: [1, 0] });
    for (let a = 0; a < len; a++) { b.rail(a, -2, 'L'); b.rail(a, 2, 'R'); }
    b.rail(0, -2, 'N'); b.rail(0, 2, 'N'); b.rail(len - 1, -2, 'F'); b.rail(len - 1, 2, 'F');
    [[2, c - 1.5], [2, c + 1.5], [3.6, c], [5.2, c - 1.5], [5.2, c + 1.5]].forEach(([a, s], k) => b.ent('bumper', a, s, { alt: k % 2 }));
    b.ent('sling', 6.9, c - 1.75, { dir: [-0.35, 1], len: 4.6 }); b.ent('sling', 6.9, c + 1.75, { dir: [-0.35, -1], len: 4.6 });
    for (let k = 0; k < 6; k++) { const t = (k / 6) * 6.2832 + 0.5; b.tooth(3.6 + 0.98 * Math.cos(t), c + 0.98 * Math.sin(t), { gold: k % 3 === 0 }); }
    b.ent('eyes', 0.9, c); b.tooth(6.4, c); b.tooth(7.4, c, { gold: true });        // two spare eyes at the door: multiball
    b.ent('hint', 0.2, c, { text: 'pinball. everything here hits back.', key: 'bumper' });
    b.wp(0.5, c, { hw: 8 }); b.wp(2, c, { hw: 8 }); b.wp(3.6, c + 1.15, { hw: 8 }); b.wp(5.2, c, { hw: 8 }); b.wp(len, c, { hw: 6 }); b.go(len, -drop, 3);
  },

  // lamps in the floor, a bank of painted drop targets, and a spinner on the way out
  lanes(b, D) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, len = 9, W = (a, s) => { const p = b.W(a, s); return [p[0] * CS, p[1] * CS]; };
    b.flat(0, len, s0, s1, h, { k: KIND.STEEL, dir: [1, 0] }); b.railsLR(0, len, s0, s1);
    const ar = W(0.4, c);
    b.ent('rollover', 2, c, { list: [W(1.2, c - 0.95), W(2.1, c), W(3.0, c + 0.95)], arch: true, ax: ar[0], az: ar[1], dir: [1, 0] });
    b.ent('targets', 5, c, { list: [W(5, c - 0.92), W(5, c), W(5, c + 0.92)], dir: [1, 0] });
    b.ent('spinner', 7.3, c, { dir: [1, 0] });
    b.tooth(4, c - 0.9); b.tooth(4, c + 0.9); b.tooth(6.2, c, { gold: true }); b.tooth(8.3, c);
    b.ent('hint', 0.2, c, { text: 'light the lamps. knock the paintings down.', key: 'lanes' });
    b.wp(len / 2, c, { hw: 6 }); b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  // a steel slope full of pegs
  plinko(b, D) {
    const h = b.cur.h, c = 0.5, len = 7, drop = 5, list = [];
    b.slope(0, len, -2, 3, h, h - drop, { k: KIND.STEEL, dir: [1, 0] });
    for (let a = 0; a < len; a++) { b.rail(a, -2, 'L'); b.rail(a, 2, 'R'); }
    b.rail(len - 1, -2, 'F'); b.rail(len - 1, 2, 'F');
    for (let r = 0; r < 5; r++) {
      const a = 1.1 + r * 1.15, odd = r % 2;
      for (let k = odd ? -1.5 : -2; k <= 2; k++) { const s = c + k * 1.05, p = b.W(a, s); list.push([p[0] * CS, p[1] * CS]); if (r < 4 && k < 2) b.tooth(a + 0.57, s + 0.52, { gold: (r + k * 2) % 5 === 0 }); }
      b.wp(a, c + (odd ? 0 : 0.52), { hw: 9 });               // the line between the pegs
    }
    b.ent('pegs', len / 2, c, { list });
    if (D.depth % 2 === 0) b.ent('eyes', 0.45, c);
    b.ent('hint', 0.2, c, { text: 'pegs. you are not steering this.', key: 'pegs' });
    b.wp(len, c, { hw: 6 }); b.go(len, -drop, 3);
  },

  // two flippers, and a steel ramp that goes up
  flipramp(b, D) {
    const h = b.cur.h, G = 8, rise = b.int(3, 5), y0 = h + 1.3, y1 = h + rise + 1.3, a0 = 1.9, a1 = 2 + G + 0.45;
    b.alley(2, h);
    const pts = [b.P(a0, 0, y0), b.P(3, 0, y0 + 0.4)];
    for (let k = 1; k <= 5; k++) {
      const t = k / 6, y = t <= 0.75 ? y0 + 0.4 + (y1 + 1.9 - y0 - 0.4) * Math.sin((Math.PI / 2) * (t / 0.75)) : y1 + 0.6 + 1.3 * Math.cos((Math.PI / 2) * ((t - 0.75) / 0.25));
      pts.push(b.P(3 + (a1 - 0.8 - 3) * t, 0.5 * t * t * (3 - 2 * t), y));
    }
    pts.push(b.P(a1 - 0.8, 0.5, y1 + 0.6), b.P(a1, 0.5, y1 + 0.15));
    b.ent('ride', a0, 0, { kind: 'chute', pts, launch: 25, vmin: 13, vmax: 27, grav: 30, out: 11, teeth: 6, skin: 'flipper', y0: h, label: 'FLIPPED', score: 80 });
    b.flat(2 + G, 5 + G, -1, 2, h + rise);
    b.ent('hint', 0.3, 0, { text: 'flippers. this bit goes up.', key: 'flip' });
    b.wp(1, 0, { hw: 4 }); b.wp(a0, 0, { hw: 4 }); b.wp(2 + G + 0.6, 0.5, { hw: 5 }); b.wp(5 + G, 0.5, { hw: 6 }); b.go(5 + G, rise, 3);
  },

  // a shooter lane round the corner: a spring, a knob, a long steel alley and nothing at the end of it
  launch(b, D) {
    const c = b.cur, h = c.h, e = c.d === 0 ? 1 : -1, drop = b.int(2, 4), L = 8;
    b.alley(2, h);
    b.flat(2, 4, -1, 1, h, { k: KIND.STEEL, dir: [0, e] });                      // the pocket
    b.rail(3, -1, 'F'); b.rail(3, 0, 'F');
    for (let a = 2; a < 4; a++) { b.rail(a, e > 0 ? -1 : 0, e > 0 ? 'L' : 'R'); b.put(a, e > 0 ? -2 : 1, () => h); }      // a wall, and a shelf behind it for the spring
    b.wp(1, 0, { hw: 4 }); b.wp(3, 0, { hw: 4 });
    b.turnTo(c.d === 0 ? 2.5 : 3.5, e); c.w = 2; c.n += 4;
    b.alley(4, h); b.slope(4, 5, -1, 1, h, h + 1.1, { k: KIND.STEEL, dir: [1, 0] }); b.railsLR(4, 5, -1, 1);
    b.flat(L, L + 3, -1, 2, h - drop);
    const pts = [b.P(-1, 0, h + 1.3), b.P(1.5, 0, h + 1.3), b.P(4, 0, h + 1.3), b.P(5, 0, h + 2.45), b.P(6.3, 0.2, h + 3.2), b.P(7.6, 0.4, h - drop + 3.0), b.P(8.5, 0.5, h - drop + 1.5)];
    b.ent('ride', -1, 0, { kind: 'lane', pts, mouthR: 3.7, launch: 25, vmin: 16, vmax: 27, grav: 22, out: 12, hold: 0.75, inT: 0.25, teeth: 6, skin: 'plunger', y0: h, score: 60 });
    b.ent('hint', -2, 0, { text: 'a shooter lane. sit in the pocket.', key: 'plunger' });
    b.wp(0.5, 0, { hw: 4 }); b.wp(L + 0.7, 0.5, { hw: 5 }); b.wp(L + 3, 0.5, { hw: 6 }); b.go(L + 3, -drop, 3);
  },

  // round and round a steel funnel and out of the bottom of it
  funnel(b, D) {
    const h = b.cur.h, drop = 9, e = b.chance(0.5) ? 1 : -1, ac = 2 + 5.9 / CS, N = 2, M = 8 * N;
    b.alley(2, h);
    const pts = [b.P(1.9, 0, h + 1.3), b.P(ac - 4.7 / CS, 0, h + 1.2)];
    for (let k = 1; k <= M; k++) { const t = k / M, th = Math.PI + e * t * N * 6.2832, r = 4.06 - 3.3 * t; pts.push(b.P(ac + (r * Math.cos(th)) / CS, (r * Math.sin(th)) / CS, h + 0.9 - 3.4 * t)); }
    pts.push(b.P(ac, 0, h - 4.2), b.P(ac, 0, h - 6.4), b.P(ac + 0.08, 0, h - drop + 1.5));
    b.flat(2, 8, -2, 2, h - drop);
    const fp = b.P(ac, 0, h);
    b.ent('ride', 1.9, 0, { kind: 'lane', pts, launch: 13, vmin: 10, vmax: 21, grav: 22, out: 7, teeth: 8, skin: 'funnel', fx: fp[0], fy: fp[1], fz: fp[2], score: 80 });
    b.ent('hint', 0.3, 0, { text: 'a funnel. there is only one way this goes.', key: 'funnel' });
    b.wp(1, 0, { hw: 4 }); b.wp(1.9, 0, { hw: 4 }); b.wp(ac, 0, { hw: 6 }); b.wp(8, 0, { hw: 6 }); b.go(8, -drop, 3);
  },

  // heavy things on ropes
  pendulums(b, D, n = b.int(1, 2)) {
    const [s0, s1, c] = b.lane(3), h = b.cur.h, len = n * 4 + 2; b.flat(0, len, s0, s1, h);
    if (D.depth <= 4) b.railsLR(0, len, s0, s1);
    b.wp(0.5, c, { hw: 6 });
    for (let k = 0; k < n; k++) {
      const a = 3 + k * 4, id = 'pend' + b.ents.length;
      b.ent('pendulum', a, c, { dir: [1, 0], period: 3.8 - D.hard, phase: k * 0.37, gate: id });
      b.tooth(a - 1.2, c); b.tooth(a, c, { gold: true }); b.tooth(a + 1.2, c);
      b.wp(a - 1.4, c, { hw: 6, gate: id, spd: 12 }); b.wp(a + 1.2, c, { hw: 6, spd: 13 });
    }
    b.ent('hint', 0.2, c, { text: 'it is on a rope. wait for it.', key: 'pend' });
    b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  // a turnstile of hands
  turnstile(b, D) {
    const h = b.cur.h, c = 0.5, len = 7; b.flat(0, len, -2, 3, h);
    for (let a = 0; a < len; a++) { b.rail(a, -2, 'L'); b.rail(a, 2, 'R'); }
    b.rail(0, -2, 'N'); b.rail(0, 2, 'N'); b.rail(len - 1, -2, 'F'); b.rail(len - 1, 2, 'F');
    b.ent('turnstile', 3.5, c, { len: 7.4, w: 1.0 + D.hard * 0.6, flip: b.chance(0.5) });
    for (let k = 0; k < 8; k++) { const t = (k / 8) * 6.2832; b.tooth(3.5 + 1.35 * Math.cos(t), c + 1.35 * Math.sin(t), { gold: k % 2 === 0 }); }
    b.ent('hint', 0.2, c, { text: 'the hands do not stop for you', key: 'stile' });
    b.wp(0.5, c, { hw: 9 }); b.wp(3.5, c + 1.3, { hw: 9 }); b.wp(len, c, { hw: 6 }); b.go(len, 0, 3);
  },

  // a button, a shelf of things that set each other off, and a drawbridge at the end of them
  machine(b, D, n = b.int(3, 4)) {
    const h = b.cur.h, far = b.far(), id = 'mach' + b.ents.length, L = 2 + n * 2, gap = 2, sP = far > 0 ? 1 : -2;
    b.alley(L, h);
    b.flat(2, L, sP, sP + 1, h + 1.4);
    b.ent('button', 1.2, 0, { signal: id + 'go' });
    b.ent('machine', 2, sP + 0.5, { py: h + 1.4, n, span: 2 * CS, dir: [1, 0], start: id + 'go', signal: id });
    b.ent('bridge', L, 0, { py: h, len: gap * CS, hz: 3.4, name: id, gate: id, dir: [1, 0] });
    b.flat(L + gap, L + gap + 4, -2, 3, h);
    b.ent('cage', L + gap + 2.2, 0.5 + far * 1.6, { name: id, n: 5 });
    for (let k = 0; k < 3; k++) { const p = b.P(L + 0.5 + k * 0.5, 0, h); b.ent('atooth', L, 0, { px: p[0], py: p[1], pz: p[2], gold: true }); }
    b.line(2.6, 0, L - 1.2, 0, n * 2);
    b.ent('hint', 0.2, 0, { text: 'press the button. then watch.', key: 'machine' });
    b.wp(1, 0, { hw: 4 }); b.wp(L - 0.8, 0, { hw: 3, gate: id }); b.wp(L + gap + 0.5, 0, { hw: 4 }); b.wp(L + gap + 4, 0.5, { hw: 6 }); b.go(L + gap + 4, 0, 3);
  },

  // gates with teeth in them
  chompers(b, D, n = b.int(1, 2)) {
    const h = b.cur.h, len = n * 3 + 2;
    b.alley(len, h); b.wp(0.5, 0, { hw: 4 });
    for (let k = 0; k < n; k++) {
      const a = 2.5 + k * 3, id = 'chomp' + b.ents.length;
      b.ent('chomper', a, 0, { dir: [1, 0], period: 3.2 - D.hard * 0.8, phase: k * 0.45, gate: id });
      b.tooth(a - 0.9, 0); b.tooth(a, 0, { gold: true }); b.tooth(a + 0.9, 0);
      b.wp(a - 1.2, 0, { hw: 3, gate: id, spd: 12 }); b.wp(a + 1, 0, { hw: 3, spd: 13 });
    }
    b.ent('hint', 0.2, 0, { text: 'it bites. go when it is open.', key: 'chomp' });
    b.wp(len, 0, { hw: 4 }); b.go(len, 0, 2);
  },

  // a crane with a magnet
  crane(b, D) {
    const h = b.cur.h, far = b.far(), drop = b.int(1, 3), y0 = h + 1.3, y1 = h - drop + 1.3, ta = 3.5, ts = 1.5 * far, R = Math.hypot(1.6, 1.5);
    b.alley(2, h);
    b.put(3, far > 0 ? 1 : -2, () => h);
    const a0 = Math.atan2(-ts, 1.9 - ta), a1 = Math.atan2(-ts, 5.1 - ta), pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8, a = a0 + (a1 - a0) * t, sm = t * t * (3 - 2 * t); pts.push(b.P(ta + R * Math.cos(a), ts + R * Math.sin(a), y0 + (y1 - y0) * sm + 4.6 * Math.sin(Math.PI * t) + (k === 8 ? 0.3 : 0))); }
    const tp = b.P(ta, ts, h);
    b.flat(4, 8, -1, 2, h - drop);
    b.ent('ride', 1.9, 0, { kind: 'lane', pts, launch: 9, vmin: 8, vmax: 13, grav: 6, out: 5, hold: 0.35, inT: 0.2, teeth: 5, skin: 'crane', tx: tp[0], ty: tp[1], tz: tp[2], score: 80 });
    b.ent('hint', 0.3, 0, { text: 'the crane has you', key: 'crane' });
    b.wp(1, 0, { hw: 4 }); b.wp(1.9, 0, { hw: 4 }); b.wp(5.1, 0, { hw: 5 }); b.wp(8, 0.5, { hw: 6 }); b.go(8, -drop, 3);
  },

  // a lift wheel: this bit goes a long way up
  wheel(b, D) {
    const h = b.cur.h, ac = 3.5, RR = 6, cy = h + 8.7 + 0.9, rise = 9, yT = cy + RR, pts = [], N = 12;
    b.alley(5, h); b.rail(4, -1, 'F'); b.rail(4, 0, 'F');
    for (let k = 0; k <= N; k++) { const be = (k / N) * Math.PI; pts.push(b.P(ac - (RR * Math.sin(be)) / CS, 0, cy - RR * Math.cos(be))); }
    const wp = b.P(ac, 0, h);
    b.ent('ride', ac, 0, { kind: 'lane', pts, mouth: b.P(ac, 0, h + 1.3), mouthR: 3.7, launch: 7, vmin: 6.5, vmax: 9, grav: 0, out: 8, inT: 0.3, hold: 0.3, teeth: 6, skin: 'wheel', wx: wp[0], wy: wp[1], wz: wp[2], dir: [1, 0], score: 100 });
    b.ent('ride', ac + 0.3, 0, { kind: 'chute', pts: [b.P(ac + 0.35, 0, yT - 0.1), b.P(ac + 1.2, 0, yT - 1.0), b.P(ac + 2.2, 0.3, h + rise + 3.6), b.P(ac + 3.1, 0.5, h + rise + 1.9), b.P(ac + 3.7, 0.5, h + rise + 1.45)], launch: 9, vmin: 8, vmax: 16, out: 10, teeth: 3, label: 'AND DOWN', score: 20 });
    b.flat(6, 10, -1, 2, h + rise);
    b.ent('hint', 0.3, 0, { text: 'the big wheel. this bit goes up.', key: 'wheel' });
    b.wp(1, 0, { hw: 4 }); b.wp(ac, 0, { hw: 4 }); b.wp(ac + 3.7, 0.5, { hw: 5 }); b.wp(10, 0.5, { hw: 6 }); b.go(10, rise, 3);
  },

  // a pair of night lights across the road: roll between them and this is where you come back to
  bed(b) {
    const h = b.cur.h, c = 0.5; b.flat(0, 3, -2, 3, h);
    b.ent('check', 1.5, c, { dir: [1, 0], half: 2.5 * CS - 0.9 }); b.ent('plate', 2.3, c - b.far() * 1.3);
    b.wp(1.5, c, { hw: 10 }); b.wp(3, c, { hw: 10 }); b.go(3, 0, 3);
  },

  // the moon's dinner plate
  finale(b) {
    const h = b.cur.h, c = 0.5, far = b.far();
    for (let a = 0; a < 4; a++) { const hw = 1.5 + a * 0.7; b.slope(a, a + 1, Math.floor(c - hw), Math.ceil(c + hw), h - a * 0.5, h - (a + 1) * 0.5); }
    const ca = 7.5, R = 3.6;
    for (let a = 4; a < 11; a++) for (let s = -3; s < 4; s++) if (Math.hypot(a + 0.5 - ca, s + 0.5 - c) < R) b.put(a, s, () => h - 2, { k: KIND.PLATE });
    b.line(0.5, c, 3.5, c, 4);
    b.ent('goal', ca, c, { r: 3.0 * CS }); b.ent('moon', ca, c + far * 5.6, { dir: [0, -far] });
    b.wp(2, c, { hw: 8 }); b.wp(ca, c, { hw: 12 }); b.go(11, -2, 3);
  },
};

// a card to collect. never more than four on a course; some of them want something first
function putCard(b, D, al, sl, task) {
  if (b.ents.reduce((n, e) => n + (e.type === 'card'), 0) >= 4) return false;
  const o = { task }; if (task === 'chain') o.n = Math.min(9, 4 + D.depth);
  b.ent('card', al, sl, o); return true;
}

// name, weight, the depth it first turns up at. ROLL is road; TOYS are the machine.
const ROLL = [
  ['straight', 2, 1], ['ramp', 3, 1], ['steps', 2, 1], ['gallery', 2, 1], ['slalom', 2.5, 1], ['waves', 2, 1], ['halfpipe', 2, 1], ['highroad', 2, 1], ['spur', 1.8, 1],
  ['plain', 2.2, 1], ['dunes', 2, 2], ['terraces', 1.8, 1],
  ['gap', 2, 2], ['narrow', 2, 2], ['bowl', 1.6, 2], ['clocknest', 2, 2], ['ledge', 1.3, 2], ['threeway', 1.8, 2],
  ['zigzag', 2, 3], ['split', 1.6, 3], ['handgarden', 2, 3], ['stompers', 2, 3],
  ['crossing', 2, 4], ['icesheet', 1.6, 4], ['fishwind', 2, 4],
  ['boostjump', 1.6, 5],
];
const TOYS = [
  ['wireramp', 2.4, 1], ['bumpers', 2.4, 1], ['machine', 2.4, 1], ['lanes', 2, 1], ['pipe', 1.8, 1], ['plinko', 1.6, 1],
  ['flipramp', 2, 2], ['funnel', 1.8, 2], ['cannon', 1.8, 2], ['seesaw', 1.4, 2], ['ferry', 1.6, 2],
  ['helix', 1.8, 3], ['trapdoors', 1.4, 3], ['turnstile', 1.6, 3], ['pendulums', 1.6, 3],
  ['wheel', 2, 2], ['crane', 1.8, 2], ['chompers', 1.6, 4],
];
const MOOD_ROAD = {
  breathe: [['waves', 2], ['dunes', 2.2], ['plain', 1.5]],
  tray: [['plain', 3], ['terraces', 2], ['icesheet', 1.8], ['narrow', 0.5], ['zigzag', 0.6]],
  swell: [['plain', 2.2], ['straight', 1.6], ['dunes', 1.8], ['ramp', 1.4]],
  rise: [['gap', 1.8], ['highroad', 1.6], ['steps', 1.6], ['terraces', 1.6]],
  ribbon: [['slalom', 1.8], ['straight', 1.5], ['plain', 1.6], ['narrow', 0.6]],
  inhale: [['ramp', 2], ['steps', 2], ['halfpipe', 2], ['terraces', 2], ['waves', 1.5]],
};
const CORNERS = ['launch', 'wireturn', 'turn'];
// what the side road of a fork may be made of: pieces that go straight on and keep to themselves
const SIDE = ['straight', 'ramp', 'steps', 'gallery', 'slalom', 'waves', 'dunes', 'halfpipe', 'gap', 'narrow', 'bowl', 'clocknest', 'ledge', 'handgarden', 'stompers', 'icesheet', 'fishwind', 'boostjump', 'pendulums'];
const ROUTES = ['highroad', 'spur', 'threeway'];

const seenThrough = new Map();          // which toys you have met by the end of each depth, so the next one can show you the others first
function toysSeen(depth) { if (depth < 1) return new Set(); if (!seenThrough.has(depth)) generate(depth); return seenThrough.get(depth); }

export function generate(depth, script, swap = false) {
  const prior = script ? new Set() : toysSeen(depth - 1);
  const rng = mulberry32(0x51ee9 + depth * 7919);
  const b = new Builder(rng);
  const D = { depth, rails: depth <= 2, hard: clamp((depth - 1) / 8, 0, 1), len: Math.min(214, 100 + depth * 14) };      // a little longer than it used to be: room for open ground between the machines
  const log = [], marks = [], forks = [], sideToys = [];
  const run = (name, ...args) => { b.begin(); const w0 = b.wps.length; SEG[name](b, D, ...args); if (b.conflict) { b.rollback(); return false; } log.push(name); marks.push([name, w0]); return true; };
  b.begin(); SEG.start(b, D);
  run('straight', 4, 3, 1);
  const roll = ROLL.filter((t) => t[2] <= depth), toys = TOYS.filter((t) => t[2] <= depth);
  // the way this depth's floor moves decides what the road is mostly made of: open ground for the tray, long runs for the swell, hills for the breath
  const lean = {}; for (const m of moodsFor(depth)) for (const [n, k] of MOOD_ROAD[m] || []) lean[n] = (lean[n] || 1) * k;
  const wt = (t) => t[1] * (t[2] === depth ? 1.8 : 1) * (lean[t[0]] || 1);
  const weigh = (list, skip) => {
    let tot = 0; for (const t of list) if (t[0] !== skip) tot += wt(t);
    let r = rng() * tot; for (const t of list) { if (t[0] === skip) continue; r -= wt(t); if (r <= 0) return t[0]; }
    return list[0][0];
  };
  // toys come out of a bag, so a level shows as many different ones as it has room for; what is new at this depth comes first
  let bag = [];
  const fill = (first) => {
    const pool = toys.slice(); bag = [];
    while (pool.length) { let tot = 0; for (const t of pool) tot += t[1]; let r = rng() * tot, k = 0; for (; k < pool.length - 1; k++) { r -= pool[k][1]; if (r <= 0) break; } bag.push(pool.splice(k, 1)[0][0]); }
    if (first) bag.sort((x, y) => (TOYS.find((t) => t[0] === y)[2] === depth) - (TOYS.find((t) => t[0] === x)[2] === depth));
  };
  fill(true);
  if (depth === 1) bag = ['wireramp', 'bumpers', 'machine', 'lanes', 'plinko', 'pipe'];      // the first dream is a tour
  if (depth > 1) bag.sort((x, y) => prior.has(x) - prior.has(y));                           // toys you have not met yet come first
  const fresh = roll.filter((t) => t[2] === depth && depth > 1 && !ROUTES.includes(t[0])).map((t) => t[0]);
  // and the ground this depth's mood is about always turns up, ahead of everything else
  { const sig = []; for (const m of moodsFor(depth)) { const r = (MOOD_ROAD[m] || []).filter(([n, k]) => k > 1 && roll.some((t) => t[0] === n)); if (r[0]) sig.push(r[0][0]); if (r[1]) sig.push(r[1][0]); }
    if (depth === 1) sig.push('plain', 'terraces'); for (const n of sig.reverse()) if (!fresh.includes(n)) fresh.unshift(n); }
  // a piece with a choice in it comes early on every course
  if (!script) fresh.unshift(...(depth === 1 ? ['highroad'] : depth === 2 ? ['threeway', 'spur'] : depth === 3 ? ['spur', 'highroad'] : [ROUTES[depth % 3]]));
  let jarred = false, sinceTurn = 4, sinceBed = 4, last = '', guard = 0, wantToy = true, corner = depth === 1 ? 0 : Math.floor(rng() * 3);
  // ---- a fork: the course splits into two roads side by side, each made of different pieces, and they meet again further on.
  // Road A carries on down the lane and starts with a toy; road B is eight tiles to one side, plain road with half its teeth gold.
  const along = (c) => (c.d === 0 ? c.x : c.z), across = (c) => (c.d === 0 ? c.z : c.x);
  const sideList = SIDE.map((n) => ROLL.find((t) => t[0] === n) || TOYS.find((t) => t[0] === n)).filter((t) => t[2] <= depth);
  const mainList = roll.filter((t) => t[0] !== 'crossing' && t[0] !== 'zigzag');
  const fork = () => {
    const snap = { keys: new Set(b.cells.keys()), cur: { ...b.cur }, ents: b.ents.length, wps: b.wps.length, rails: b.rails.length, log: log.length, marks: marks.length, bag: bag.slice() };
    const pre = b.wps;
    const fail = () => {
      for (const k of [...b.cells.keys()]) if (!snap.keys.has(k)) b.cells.delete(k);
      b.wps = pre; b.cur = snap.cur; b.ents.length = snap.ents; b.wps.length = snap.wps; b.rails.length = snap.rails; log.length = snap.log; marks.length = snap.marks; bag = snap.bag; b.conflict = false;
      return false;
    };
    const side = b.cur.d === 0 ? 1 : -1, off = 8 * side, c = 0.5, bc = off + 0.5, deep = D.depth <= 2;
    const w0 = side > 0 ? 3 : off + 3, w1 = side > 0 ? off - 2 : -2;                       // the walkway between the two pads
    const plaza = (join) => {
      const h = b.cur.h;
      b.flat(0, 4, -2, 3, h); b.flat(0, 4, off - 2, off + 3, h); b.flat(1, 3, w0, w1, h);
      for (let s = off - 2; s < off + 3; s++) b.rail(join ? 3 : 0, s, join ? 'F' : 'N');
      if (deep) {
        for (let s = w0; s < w1; s++) { b.rail(1, s, 'N'); b.rail(2, s, 'F'); }
        for (let a = 0; a < 4; a++) { b.rail(a, side > 0 ? off + 2 : off - 2, side > 0 ? 'R' : 'L'); b.rail(a, side > 0 ? -2 : 2, side > 0 ? 'L' : 'R'); }
        for (const a of [0, 3]) { b.rail(a, side > 0 ? 2 : -2, side > 0 ? 'R' : 'L'); b.rail(a, side > 0 ? off - 2 : off + 2, side > 0 ? 'L' : 'R'); }
      }
    };
    // the way in
    b.begin(); plaza(false);
    b.ent('hint', 1, c, { text: 'two ways down. they meet again further on.', key: 'fork' });
    b.ent('way', 3, c, { dir: [1, 0], text: 'THE MACHINE', gold: false });
    b.ent('way', 2, c + side * 2.6, { dir: [0, side], text: 'THE GOLD ROAD', gold: true });
    b.ent('way', 2.6, bc, { dir: [1, 0], text: 'THE GOLD ROAD', gold: true });
    b.line(2, c + side * 3.4, 2, bc - side * 2.2, 3, { gold: true });
    b.wp(2, c, { hw: 8 }); const jIn = b.wps.length - 1;
    const A = { wps: [], list: [], cur: null }, B = { wps: [], list: [], cur: null };
    b.wps = B.wps; b.wp(2, bc, { hw: 6 }); b.wp(4, bc, { hw: 6 }); b.wps = A.wps; b.wp(4, c, { hw: 6 }); b.wps = pre;
    b.go(4, 0, 3);
    if (b.conflict) return fail();
    const start = { ...b.cur }, a0 = along(start);
    A.cur = { ...start }; B.cur = { ...start }; if (start.d === 0) B.cur.z += off; else B.cur.x -= off;
    // one piece on one of the two roads; it must go straight on and stay in its lane
    const piece = (R, name, ...args) => {
      b.cur = R.cur; b.wps = R.wps; b.begin(); const k = b.wps.length, d = b.cur.d, lat = across(b.cur);
      SEG[name](b, D, ...args);
      let ok = !b.conflict; if (ok && (b.cur.d !== d || across(b.cur) !== lat || along(b.cur) <= along(b.undo.cur))) ok = false;
      if (!ok) b.rollback(); else R.list.push([name, k]);
      R.cur = b.cur; b.wps = pre; return ok;
    };
    const lenOf = (R) => along(R.cur) - a0;
    const addB = () => { for (let k = 0; k < 4; k++) { const n = weigh(sideList, B.list.length ? B.list[B.list.length - 1][0] : ''); if (piece(B, n)) return true; } return false; };
    const addA = () => { for (let k = 0; k < 4; k++) { const n = weigh(mainList, A.list.length ? A.list[A.list.length - 1][0] : ''); if (!ROUTES.includes(n) && piece(A, n)) return true; } return false; };
    // road B first, so whatever road A wants has to fit beside it
    const e0 = b.ents.length, want = 11 + Math.floor(rng() * 5); let carded = false, tries = 0;
    while (lenOf(B) < want && tries++ < 8) {
      addB();
      if (!carded && lenOf(B) >= want * 0.6) carded = piece(B, 'cardpad', b.pick(['still', 'chain', 'pay', 'lights', 'free']));
    }
    if (!B.list.length) return fail();
    if (!carded) piece(B, 'cardpad', b.pick(['still', 'chain', 'pay', 'lights', 'free']));
    // road A: a toy, then road until it is about as long
    let toy = false;
    for (let k = 0; k < 6 && !toy; k++) { if (!bag.length) fill(false); const n = bag.shift(); if (piece(A, n)) { toy = true; sideToys.push(n); } else bag.push(n); }
    for (let k = 0; k < 3 && lenOf(A) < lenOf(B) - 2; k++) addA();
    if (!A.list.length && !piece(A, 'straight', 5, 3, 1)) return fail();
    // level the two up: more road on the short one, then a plain stretch to make them exactly even
    for (let k = 0; k < 6 && Math.abs(lenOf(A) - lenOf(B)) >= 6; k++) { if (!(lenOf(A) < lenOf(B) ? addA() : addB())) break; }
    const diff = lenOf(A) - lenOf(B);
    if (diff !== 0 && !piece(diff < 0 ? A : B, 'straight', Math.abs(diff), 3, 0)) return fail();
    const hT = Math.min(A.cur.h, B.cur.h) - 1, L = Math.max(3, Math.ceil((Math.max(A.cur.h, B.cur.h) - hT) / 2));
    if (!piece(A, 'straight', L, 3, A.cur.h - hT) || !piece(B, 'straight', L, 3, B.cur.h - hT)) return fail();
    for (let i = e0; i < b.ents.length; i++) { const e = b.ents[i]; if (e.type === 'tooth' && !e.gold && rng() < 0.5) e.gold = true; }      // B was built first: these are all its own
    for (let i = e0; i < b.ents.length; i++) b.ents[i].opt = true;                          // you can only take one of the two roads: nothing on either counts toward having every tooth
    // the way out
    b.cur = A.cur; b.wps = pre; b.begin(); plaza(true);
    b.wps = B.wps; b.wp(2, bc, { hw: 6 });
    const main = swap ? B : A, alt = swap ? A : B, base = pre.length;
    b.wps = pre; for (const w of main.wps) pre.push(w);
    b.wp(2, c, { hw: 8 }); const jOut = pre.length - 1; b.wp(4, c, { hw: 6 });
    b.go(4, 0, 3);
    if (b.conflict) return fail();
    log.push('fork'); for (const [n, k] of main.list) { log.push(n); marks.push([n, base + k]); }
    b.alts.push({ i0: jIn, i1: jOut, wps: alt.wps });
    forks.push({ i0: jIn, i1: jOut, a: A.list.map((x) => x[0]), b: B.list.map((x) => x[0]) });
    return true;
  };
  const again = new Set();
  const forkAt = [0.2, 0.6], forkWant = script ? 0 : depth >= 3 ? 2 : 1; let forkN = 0, forkTry = 0, forkNext = 0;
  if (depth === 1 && !script) run('cardpad', 'free');                                          // the first card is simply lying in the road
  if (script) { for (const st of script) { if (st[0] === 'fork') fork(); else run(st[0], ...st.slice(1)); } b.cur.n = 1e9; }        // a set list, for testing a piece on its own
  while (b.cur.n < D.len && guard++ < 300) {
    if (sinceBed > 30) { if (run('bed')) { sinceBed = 0; sinceTurn += 3; continue; } }
    if (sinceTurn > 12 + rng() * 12) {
      const n0 = b.cur.n, name = CORNERS[corner++ % 3];
      if (name === 'turn' || !run(name)) { run('turn'); run('straight', 3, 3, rng() < 0.5 ? 1 : 0); }
      sinceTurn = 3; sinceBed += b.cur.n - n0; last = 'turn'; continue;
    }
    if (forkN < forkWant && b.cur.n > D.len * forkAt[forkN] && b.cur.n >= forkNext) {
      if (sinceBed > 15 && run('bed')) { sinceBed = 0; sinceTurn += 3; }
      const n0 = b.cur.n;
      if (fork()) { forkN++; forkTry = 0; last = 'fork'; sinceTurn += b.cur.n - n0; sinceBed += b.cur.n - n0; continue; }
      if (++forkTry >= 4) { forkN++; forkTry = 0; } else forkNext = b.cur.n + 4;
    }
    if (!script && !jarred && depth > 1 && b.cur.n > D.len * 0.4) {                            // every dream has one jar of spare eyes somewhere past the first third
      jarred = true;
      if (!b.ents.some((e) => e.type === 'eyes')) {
        const n0 = b.cur.n; D.jar = true; const ok = run('straight', 5, 3, 0); D.jar = false;
        if (ok) { last = 'straight'; sinceTurn += b.cur.n - n0; sinceBed += b.cur.n - n0; continue; }
      }
    }
    let name;
    if (wantToy) { if (!bag.length) fill(false); name = bag.shift(); if (name === last) { bag.push(name); name = bag.shift(); } }
    else name = fresh.length ? fresh.shift() : weigh(roll, last);
    const n0 = b.cur.n, ok = run(name);
    if (!ok) { run('straight', 3, 3, 0); if (ROUTES.includes(name) && !again.has(name)) { again.add(name); fresh.unshift(name); } }      // a piece with a choice in it gets a second go further on
    last = name; sinceTurn += b.cur.n - n0; sinceBed += b.cur.n - n0;
    wantToy = wantToy ? (!ok || rng() < 0.22) : fresh.length ? rng() < 0.55 : true;      // while there is ground still owed, road follows road more often
  }
  if (!script && b.ents.reduce((n, e) => n + (e.type === 'card'), 0) < 2) run('cardpad', b.pick(['still', 'chain', 'pay', 'lights']));      // never fewer than two cards
  run('straight', 3, 3, 1);
  b.begin(); SEG.finale(b, D);
  const out = bake(b, depth); out.pieces = log;
  if (!script) { const seen = new Set(prior); for (const n of log.concat(sideToys)) if (TOYS.some((q) => q[0] === n)) seen.add(n); seenThrough.set(depth, seen); }
  out.forks = forks.map((f) => ({ s0: out.wpS[f.i0], s1: out.wpS[f.i1], a: f.a, b: f.b }));
  out.marks = marks.map(([name, k]) => ({ name, s: out.wpS[clamp(k - 1, 0, out.wpS.length - 1)] }));      // where along the course each piece starts
  return out;
}

// ============================================================ baking: the surface the marble feels
function bake(b, depth) {
  let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9, minH = 1e9, maxH = -1e9;
  for (const c of b.cells.values()) {
    if (c.i < i0) i0 = c.i; if (c.i > i1) i1 = c.i; if (c.j < j0) j0 = c.j; if (c.j > j1) j1 = c.j;
    for (const h of c.h) { if (h < minH) minH = h; if (h > maxH) maxH = h; }
  }
  i0 -= 1; j0 -= 1; i1 += 1; j1 += 1;
  const W = i1 - i0 + 1, H = j1 - j0 + 1, n = W * H;
  const solid = new Uint8Array(n), kind = new Uint8Array(n), hs = new Float32Array(n * 4), ax = new Float32Array(n), az = new Float32Array(n);
  for (const c of b.cells.values()) { const q = (c.i - i0) + (c.j - j0) * W; solid[q] = 1; kind[q] = c.k; hs.set(c.h, q * 4); ax[q] = c.ax; az[q] = c.az; }

  const rails = [], railsBy = new Map(), seen = new Set();
  for (const r of b.rails) {
    const c = b.cells.get(r.i + ',' + r.j); if (!c) continue;
    const id = r.x1 + ',' + r.z1 + ',' + r.x2 + ',' + r.z2; if (seen.has(id)) continue; seen.add(id);
    const hAt = (X, Z) => c.h[(X - c.i) + 2 * (Z - c.j)];
    const seg = { x1: r.x1 * CS, z1: r.z1 * CS, x2: r.x2 * CS, z2: r.z2 * CS, y1: hAt(r.x1, r.z1), y2: hAt(r.x2, r.z2) };
    rails.push(seg);
    const adj = r.z1 === r.z2 ? [[Math.min(r.x1, r.x2), r.z1 - 1], [Math.min(r.x1, r.x2), r.z1]] : [[r.x1 - 1, Math.min(r.z1, r.z2)], [r.x1, Math.min(r.z1, r.z2)]];
    for (const [ci, cj] of adj) { const q = (ci - i0) + (cj - j0) * W; if (!railsBy.has(q)) railsBy.set(q, []); railsBy.get(q).push(seg); }
  }

  // the line the course follows, for the camera, the compass, the bot and anything that wants to be "ahead"
  const path = [], wpS = []; let s = 0;
  for (let k = 0; k < b.wps.length - 1; k++) {
    wpS[k] = s;
    const A = b.wps[k], B = b.wps[k + 1]; const d = Math.hypot(B.x - A.x, B.z - A.z); if (d < 0.01) continue;
    const m = Math.max(1, Math.round(d / 2.5));
    for (let q = 0; q < m; q++) { const t = q / m; path.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, s: s + d * t, hw: B.hw, spd: B.spd || 0, hop: q === 0 && !!A.hop, gate: q === 0 ? A.gate : undefined }); }
    s += d;
  }
  const end = b.wps[b.wps.length - 1]; path.push({ x: end.x, z: end.z, s, hw: end.hw, spd: 0, hop: false });
  wpS[b.wps.length - 1] = s;

  // the other road of each fork, as a line of its own. Its s runs from the fork to the join in step with the main path,
  // so being on it counts as being that far down the course.
  const alts = [];
  for (const al of b.alts) {
    const poly = [b.wps[al.i0], ...al.wps, b.wps[al.i1]], sA = wpS[al.i0], sB = wpS[al.i1], raw = []; let tot = 0;
    for (let k = 0; k < poly.length - 1; k++) {
      const A = poly[k], B = poly[k + 1], d = Math.hypot(B.x - A.x, B.z - A.z); if (d < 0.01) continue;
      const m = Math.max(1, Math.round(d / 2.5));
      for (let q = 0; q < m; q++) { const t = q / m; raw.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, s: tot + d * t }); }
      tot += d;
    }
    const last = poly[poly.length - 1]; raw.push({ x: last.x, z: last.z, s: tot });
    for (const p of raw) p.s = sA + (sB - sA) * (tot > 0 ? p.s / tot : 0);
    alts.push({ pts: raw, s0: sA, s1: sB });
  }

  const wave = { amp: 0, kx: 0.19, kz: 0.15, ph: 0 };
  const C = {
    depth, i0, j0, W, H, solid, kind, hs, ax, az, rails, railsBy, path, wpS, alts, length: s, minH, maxH, ents: b.ents, wave, cells: b.cells.size,
    idx(i, j) { i -= i0; j -= j0; if (i < 0 || j < 0 || i >= W || j >= H) return -1; const q = i + j * W; return solid[q] ? q : -1; },
    // height of tile q at the point of it nearest to (x, z)
    heightIn(q, x, z) {
      const i = q % W, j = (q - i) / W, o = q * 4;
      const u = clamp(x / CS - (i + i0), 0, 1), v = clamp(z / CS - (j + j0), 0, 1);
      const a = hs[o] + (hs[o + 1] - hs[o]) * u, c = hs[o + 2] + (hs[o + 3] - hs[o + 2]) * u;
      const base = a + (c - a) * v;
      return base + (wave.amp > 0 ? wave.amp * Math.sin(wave.kx * x + wave.kz * z + wave.ph) : 0) + (C.field ? C.field(x, z, base) : 0);
    },
    ground(x, z, out) {
      const fi = x / CS, fj = z / CS, i = Math.floor(fi), j = Math.floor(fj), q = C.idx(i, j);
      if (q < 0) { out.ok = false; out.idx = -1; out.k = 0; return out; }
      const u = fi - i, v = fj - j, o = q * 4, h00 = hs[o], h10 = hs[o + 1], h01 = hs[o + 2], h11 = hs[o + 3];
      let h = (h00 + (h10 - h00) * u) * (1 - v) + (h01 + (h11 - h01) * u) * v;
      let gx = ((h10 - h00) * (1 - v) + (h11 - h01) * v) / CS, gz = ((h01 - h00) * (1 - u) + (h11 - h10) * u) / CS;
      out.h0 = h;      // where the floor is when it is holding still: things that stand on it are placed here, and lifted with it when it moves
      if (wave.amp > 0) { const ph = wave.kx * x + wave.kz * z + wave.ph; h += wave.amp * Math.sin(ph); const c = wave.amp * Math.cos(ph); gx += c * wave.kx; gz += c * wave.kz; }
      if (C.field) { const f = C.field, h0 = out.h0, d = f(x, z, h0); if (d !== 0 || f.on()) { gx += (f(x + 0.4, z, h0) - d) / 0.4; gz += (f(x, z + 0.4, h0) - d) / 0.4; h += d; } }      // the living floor: see terrain.js
      const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      out.ok = true; out.h = h; out.nx = -gx * l; out.ny = l; out.nz = -gz * l; out.k = kind[q]; out.idx = q; out.ax = ax[q]; out.az = az[q];
      return out;
    },
    // where the course is s units along, and which way it is heading there
    pointAt(sv, out) {
      const P = path; sv = clamp(sv, 0, C.length);
      let lo = 0, hi = P.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= sv) lo = m; else hi = m; }
      const A = P[lo], B = P[hi], d = B.s - A.s, t = d > 1e-6 ? (sv - A.s) / d : 0;
      out.x = A.x + (B.x - A.x) * t; out.z = A.z + (B.z - A.z) * t; out.hw = A.hw; out.i = lo;
      const l = Math.hypot(B.x - A.x, B.z - A.z) || 1; out.dx = (B.x - A.x) / l; out.dz = (B.z - A.z) / l;
      return out;
    },
  };
  return C;
}

// ============================================================ the mesh you see
export function buildCourseMeshes(THREE, C, mats) {
  const { W, H, i0, j0, hs, kind, ax, az } = C;
  const group = new THREE.Group(); group.name = 'course';
  const geos = [];
  const bil = (o, u, v) => (hs[o] + (hs[o + 1] - hs[o]) * u) * (1 - v) + (hs[o + 2] + (hs[o + 3] - hs[o + 2]) * u) * v;
  const nrm = (o, u, v, out, k) => {
    const gx = ((hs[o + 1] - hs[o]) * (1 - v) + (hs[o + 3] - hs[o + 2]) * v) / CS, gz = ((hs[o + 2] - hs[o]) * (1 - u) + (hs[o + 3] - hs[o + 1]) * u) / CS;
    const l = 1 / Math.sqrt(gx * gx + gz * gz + 1); out[k] = -gx * l; out[k + 1] = l; out[k + 2] = -gz * l;
  };
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -1 : C.solid[i + j * W] ? i + j * W : -1);

  // corner normals, shared between tiles that meet at the same height, so bowls and pipes look poured
  const cn = new Float32Array(W * H * 12), tmp = [0, 0, 0];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = at(i, j); if (q < 0) continue;
    for (let c = 0; c < 4; c++) {
      const I = i + (c & 1), J = j + (c >> 1), hc = hs[q * 4 + c]; let x = 0, y = 0, z = 0;
      for (let jj = J - 1; jj <= J; jj++) for (let ii = I - 1; ii <= I; ii++) {
        const q2 = at(ii, jj); if (q2 < 0) continue;
        const c2 = (I - ii) + 2 * (J - jj); if (Math.abs(hs[q2 * 4 + c2] - hc) > 0.03) continue;
        nrm(q2 * 4, I - ii, J - jj, tmp, 0); x += tmp[0]; y += tmp[1]; z += tmp[2];
      }
      const l = 1 / (Math.hypot(x, y, z) || 1); cn[q * 12 + c * 3] = x * l; cn[q * 12 + c * 3 + 1] = y * l; cn[q * 12 + c * 3 + 2] = z * l;
    }
  }

  // ---- tops
  {
    const P = [], N = [], UV = [], KD = [], IX = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = at(i, j); if (q < 0) continue; const o = q * 4;
      const planar = Math.abs(hs[o] + hs[o + 3] - hs[o + 1] - hs[o + 2]) < 1e-3; const n = planar ? 1 : 3; const base = P.length / 3;
      for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
        const fu = u / n, fv = v / n;
        P.push((i + i0 + fu) * CS, bil(o, fu, fv), (j + j0 + fv) * CS);
        let x = 0, y = 0, z = 0;
        for (let c = 0; c < 4; c++) { const w = ((c & 1) ? fu : 1 - fu) * ((c >> 1) ? fv : 1 - fv); x += cn[q * 12 + c * 3] * w; y += cn[q * 12 + c * 3 + 1] * w; z += cn[q * 12 + c * 3 + 2] * w; }
        const l = 1 / (Math.hypot(x, y, z) || 1); N.push(x * l, y * l, z * l);
        UV.push(fu, fv); KD.push(kind[q], ax[q], az[q]);
      }
      for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const a = base + u + v * (n + 1), bb = a + 1, c = a + n + 1, d = c + 1; IX.push(a, c, bb, bb, c, d); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('kd', new THREE.Float32BufferAttribute(KD, 3)); g.setIndex(IX);
    const m = new THREE.Mesh(g, mats.top); m.frustumCulled = false; group.add(m); geos.push(g);
  }

  // ---- cliffs and the glowing lip along every edge you can fall off
  {
    const P = [], N = [], UV = [], TB = [], TH = [], SK = [], IX = [];
    const RP = [], RIX = [];
    // corner indices for each side, walking clockwise seen from above: N, E, S, W
    const EDGE = [[0, 1, 0, -1, 2, 3], [1, 3, 1, 0, 0, 2], [3, 2, 0, 1, 1, 0], [2, 0, -1, 0, 3, 1]];
    const cx = [0, 1, 0, 1], cz = [0, 0, 1, 1];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = at(i, j); if (q < 0) continue; const o = q * 4;
      for (let e = 0; e < 4; e++) {
        const [ca, cb, nx, nz, na, nb] = EDGE[e]; const q2 = at(i + nx, j + nz);
        const hA = hs[o + ca], hB = hs[o + cb]; let bA, bB, sk = 0, open;
        if (q2 >= 0) { bA = Math.min(hA, hs[q2 * 4 + na]); bB = Math.min(hB, hs[q2 * 4 + nb]); if (hA - bA < 0.01 && hB - bB < 0.01) continue; open = (hA - bA + hB - bB) * 0.5 > 0.6; }
        else { bA = bB = Math.min(hA, hB) - SKIRT; sk = 1; open = true; }
        const xa = (i + i0 + cx[ca]) * CS, za = (j + j0 + cz[ca]) * CS, xb = (i + i0 + cx[cb]) * CS, zb = (j + j0 + cz[cb]) * CS;
        const base = P.length / 3, ua = xa + za, ub = xb + zb;
        P.push(xa, hA, za, xb, hB, zb, xa, bA, za, xb, bB, zb);
        for (let k = 0; k < 4; k++) { N.push(nx, 0, nz); SK.push(sk); }
        UV.push(ua, hA, ub, hB, ua, bA, ub, bB); TB.push(0, 0, 1, 1); TH.push(hA, hB, hA, hB);
        IX.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        if (open) {
          const rb = RP.length / 3, w = 0.17, ia = [cx[ca] - nx * w / CS, cz[ca] - nz * w / CS], ib = [cx[cb] - nx * w / CS, cz[cb] - nz * w / CS];
          RP.push(xa, hA + 0.045, za, xb, hB + 0.045, zb, (i + i0 + ia[0]) * CS, bil(o, clamp(ia[0], 0, 1), clamp(ia[1], 0, 1)) + 0.045, (j + j0 + ia[1]) * CS,
            (i + i0 + ib[0]) * CS, bil(o, clamp(ib[0], 0, 1), clamp(ib[1], 0, 1)) + 0.045, (j + j0 + ib[1]) * CS);
          RIX.push(rb, rb + 2, rb + 1, rb + 1, rb + 2, rb + 3);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('tb', new THREE.Float32BufferAttribute(TB, 1));
    g.setAttribute('toph', new THREE.Float32BufferAttribute(TH, 1)); g.setAttribute('sk', new THREE.Float32BufferAttribute(SK, 1)); g.setIndex(IX);
    const m = new THREE.Mesh(g, mats.side); m.frustumCulled = false; group.add(m); geos.push(g);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setIndex(RIX);
    const rm = new THREE.Mesh(rg, mats.rim); rm.frustumCulled = false; rm.renderOrder = 1; group.add(rm); geos.push(rg);
  }

  // ---- rails
  if (C.rails.length) {
    const box = new THREE.BoxGeometry(1, 1, 1); geos.push(box);
    const bars = new THREE.InstancedMesh(box, mats.rail, C.rails.length), posts = new THREE.InstancedMesh(box, mats.post, C.rails.length * 2);
    const d = new THREE.Object3D(), end = new THREE.Vector3();
    C.rails.forEach((r, k) => {
      d.position.set((r.x1 + r.x2) / 2, (r.y1 + r.y2) / 2 + RAIL_H, (r.z1 + r.z2) / 2); end.set(r.x2, r.y2 + RAIL_H, r.z2);
      d.rotation.set(0, 0, 0); d.lookAt(end); d.scale.set(0.2, 0.2, Math.hypot(r.x2 - r.x1, r.y2 - r.y1, r.z2 - r.z1) + 0.2); d.updateMatrix(); bars.setMatrixAt(k, d.matrix);
      d.rotation.set(0, 0, 0); d.scale.set(0.16, RAIL_H, 0.16);
      d.position.set(r.x1, r.y1 + RAIL_H / 2, r.z1); d.updateMatrix(); posts.setMatrixAt(k * 2, d.matrix);
      d.position.set(r.x2, r.y2 + RAIL_H / 2, r.z2); d.updateMatrix(); posts.setMatrixAt(k * 2 + 1, d.matrix);
    });
    bars.frustumCulled = posts.frustumCulled = false; group.add(bars, posts);
  }
  return { group, dispose() { for (const g of geos) g.dispose(); } };
}
