// playtest.js — plays MOLAR SYSTEM through the real keyboard path and writes down what goes wrong.
// In the page's console:
//   const { makePlayer } = await import('/tools/playtest.js');
//   const pt = makePlayer(window.__molar, { lag: 0.2, aim: 0.18 }); pt.begin(); pt.go(600); pt.report();
// The "hands" see the course ahead like a person does, but they answer late, aim a little off, press whole keys
// (eight directions, relative to the camera), mistime jumps, and take a moment to notice their controls were swapped.
import * as THREE from 'three';

export function makePlayer(m, opt = {}) {
  const { G, F, ball, input, cam, dream, fever } = m;
  const P = Object.assign({ lag: 0.2, aim: 0.18, want: 12.5, jit: 0.07, adapt: 0.8, seed: 1, bot: false, look: true, dodge: true }, opt);
  let seed = P.seed >>> 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const randn = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) / 0.7071; };
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------ the hands
  const bp = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 };
  const hist = []; const hopAt = new Map();
  let aimErr = 0, ctrlSign = 1, ctrlSeen = 1, ctrlT = 0, hopped = -1, T = 0;
  function forget() { hopped = -1; hopAt.clear(); hist.length = 0; }
  // the things a person would steer round: red words, billboards, holes with hands in them. Each is noticed a moment after it appears.
  const noticed = new WeakMap(), hp = { x: 0, z: 0, dx: 1, dz: 0, hw: 4, i: 0 }, gq = {};
  function threats() {
    const out = [];
    for (const s of fever.S.active) {
      if (s.id === 'words') for (const w of s.d.list) if (w.word === 'NO') out.push([w, w.x, w.z, 2.2]);
    }
    for (const h of m.things.hazards) if (h.on) out.push([h, h.x, h.z, 2.0]);
    return out;
  }
  const floorAt = (x, z) => { m.course.ground(x, z, gq); return gq.ok && Math.abs(gq.h - (ball.p.y - ball.rad)) < 4; };
  let braking = false;
  function dodge(bpt) {
    braking = false;
    let best = null, bestAlong = 1e9; const fx = bpt.dx, fz = bpt.dz;
    for (const th of threats()) {
      if (!noticed.has(th[0])) noticed.set(th[0], T);
      if (T - noticed.get(th[0]) < P.lag + 0.2) continue;
      const rx = th[1] - ball.p.x, rz = th[2] - ball.p.z, along = rx * fx + rz * fz, side = rx * -fz + rz * fx;
      if (along < 0.5 || along > 20 || Math.abs(side) > th[3] + 0.8 || along >= bestAlong) continue;
      best = th; bestAlong = along;
    }
    if (!best) return 0;
    m.course.pointAt(G.s + bestAlong, hp);
    const lx = -hp.dz, lz = hp.dx, latH = (best[1] - hp.x) * lx + (best[2] - hp.z) * lz, r = best[3] + 0.9;
    const cands = latH >= 0 ? [latH - r, latH + r] : [latH + r, latH - r];       // the roomier side first
    for (const lat of cands) if (floorAt(hp.x + lx * lat, hp.z + lz * lat) && floorAt(hp.x + lx * (lat + Math.sign(lat - latH) * 0.5), hp.z + lz * (lat + Math.sign(lat - latH) * 0.5))) return lat;
    braking = true; return 0;                                                 // no way round: slow down and hope it goes away
  }
  function hands(dt) {
    const course = m.course, Pth = course.path, sp = Math.hypot(ball.v.x, ball.v.z);
    course.pointAt(G.s + 4 + sp * 0.32, bp);
    const lat = P.dodge ? dodge(bp) : 0;
    let tx = bp.x - bp.dz * lat - ball.p.x, tz = bp.z + bp.dx * lat - ball.p.z; const d = Math.hypot(tx, tz) || 1; tx /= d; tz /= d;
    aimErr += (-aimErr / 0.6) * dt + P.aim * Math.sqrt((2 * dt) / 0.6) * randn();
    const ca = Math.cos(aimErr), sa = Math.sin(aimErr), t0 = tx; tx = t0 * ca - tz * sa; tz = t0 * sa + tz * ca;
    let want = P.want; for (let q = ball.pi; q <= Math.min(Pth.length - 1, ball.pi + 3); q++) if (Pth[q].spd) want = Pth[q].spd;
    if (course.gates) for (let q = Math.max(0, ball.pi - 1); q <= Math.min(Pth.length - 1, ball.pi + 6); q++) {
      const g = Pth[q].gate, fn = g && course.gates[g];
      if (fn && !fn() && Pth[q].s > G.s - 0.5 && Pth[q].s - G.s < 2.5 + sp * 0.6) want = 0;
    }
    if (braking) want = Math.min(want, 2.5);
    const pl = ball.plat;
    if (pl && pl.hold) { tx = (pl.x - ball.p.x) * 0.6; tz = (pl.z - ball.p.z) * 0.6; want = 1; }
    const ax = tx * want - ball.v.x, az = tz * want - ball.v.z, l = Math.hypot(ax, az) || 1, k = Math.min(1, l / 3);
    const wx = (ax / l) * k, wz = (az / l) * k;
    // what that looks like on the keys, from where the camera is
    const cy = Math.cos(cam.yawNow), sy = Math.sin(cam.yawNow);
    hist.push({ t: T, x: wx * cy - wz * sy, y: -wx * sy - wz * cy });
    while (hist.length > 1 && hist[1].t <= T - P.lag) hist.shift();
    let x = hist[0].x, y = hist[0].y;
    if (dream.uniforms.flip.value < 0) x = -x;                 // a mirrored picture still steers the way it looks
    if (F.upside > 0.5) { x = -x; y = -y; }
    const sgn = F.ctrl < 0 ? -1 : 1;                           // hands that are not yours: it takes a moment to work out
    if (sgn !== ctrlSeen) { ctrlSeen = sgn; ctrlT = P.adapt; }
    if (ctrlT > 0) { ctrlT -= dt; if (ctrlT <= 0) ctrlSign = ctrlSeen; }
    x *= ctrlSign; y *= ctrlSign;
    const len = Math.hypot(x, y);
    input.l = input.r = input.u = input.d = false; input.tx = input.ty = 0;
    if (len > 0.33) { const nx = x / len, ny = y / len; if (nx > 0.38) input.r = true; else if (nx < -0.38) input.l = true; if (ny > 0.38) input.u = true; else if (ny < -0.38) input.d = true; }
    for (let q = Math.max(0, ball.pi - 1); q <= Math.min(Pth.length - 1, ball.pi + 2); q++) {
      if (!Pth[q].hop || q === hopped) continue;
      if (!hopAt.has(q)) hopAt.set(q, Pth[q].s - 0.5 + randn() * P.jit * Math.max(4, sp));
      if (G.s >= hopAt.get(q)) { hopped = q; input.jumpBuf = 0.16; }
    }
  }

  // ------------------------------------------------------------ the notebook
  const ray = new THREE.Raycaster(); ray.camera = m.camera;
  const _v = new THREE.Vector3(), _d = new THREE.Vector3();
  function hiddenBy() {
    const o = m.camera.position; _d.copy(ball.p).sub(o); const dist = _d.length(); _d.multiplyScalar(1 / dist);
    ray.set(o, _d); ray.near = 1; ray.far = dist - ball.rad * 1.7;
    let hits; try { hits = ray.intersectObjects(m.scene.children, true); } catch (e) { return null; }
    for (const h of hits) {
      const ob = h.object; if (!ob.isMesh) continue;
      const mat = Array.isArray(ob.material) ? ob.material[0] : ob.material;
      if (!mat || mat.visible === false || mat.transparent || mat.blending === THREE.AdditiveBlending || mat.side === THREE.BackSide) continue;
      let p = ob, vis = true, name = ''; while (p) { if (!p.visible) { vis = false; break; } if (!name && p.name) name = p.name; p = p.parent; }
      if (!vis) continue;
      return name || ob.geometry.type;
    }
    return null;
  }
  const pieceAt = (s) => { const M = m.course.marks || []; let n = 'start'; for (const k of M) { if (k.s <= s + 0.01) n = k.name; else break; } return s > m.course.length - 14 ? 'finale' : n; };
  const run = { depths: [], pieces: {}, deaths: [], over: null, T: 0 };
  let cur = null, lastFalls = 0, lastSleep = 100, lastAnn = '', lastHint = '', lastMem = false, lastMode = '', lastState = '', lastPiece = '', lastEyes = 0;
  let sBest = 0, tSince = 0, stall = null, lookAcc = 0, groundS = 0, groundSp = 0, overWait = 0, done = false, wasGone = false;
  const act = () => fever.S.active.map((s) => s.id);
  const pc = (name) => (run.pieces[name] = run.pieces[name] || { t: 0, visits: 0, falls: 0, hits: 0, stallT: 0, hid: 0, off: 0 });
  function newDepth() {
    cur = { depth: G.depth, t: 0, cleared: false, falls: [], hits: [], stalls: [], sleep0: Math.round(G.sleep), sleepMin: G.sleep, sleepEnd: 0, score0: G.score, score1: 0,
      fed: 0, symptoms: [], says: [], hints: [], cards: 0, eyesMax: 0, swaps: 0, ghost: null, ms: { n: 0, sum: 0, max: 0, slow: 0 }, hitches: [], acct: { drain: 0, hits: 0, falls: 0, gain: 0 }, hid: 0, off: 0, hidBy: {}, len: Math.round(m.course.length), pieces: (m.course.pieces || []).join(' ') };
    run.depths.push(cur); sBest = 0; tSince = 0; stall = null; lastPiece = ''; forget();
  }
  function observe(dt, ms) {
    if (!cur || cur.depth !== G.depth) newDepth();
    const c = cur, piece = pieceAt(G.s), pp = pc(piece);
    if (G.mode === 'play') {
      c.t += dt; c.ms.n++; c.ms.sum += ms; if (ms > c.ms.max) c.ms.max = ms; if (ms > 12) c.ms.slow++;
      if (ms > 33 && c.hitches.length < 12) c.hitches.push({ t: +c.t.toFixed(1), ms: Math.round(ms), state: G.state, piece, fever: act().join(','), fresh: act().filter((id) => !c.symptoms.includes(id)).join(',') });
      { const dS = G.sleep - lastSleep; if (dS > 0) c.acct.gain += dS; else if (G.falls > lastFalls) c.acct.falls -= dS; else if (dS <= -2) c.acct.hits -= dS; else c.acct.drain -= dS; }
      if (G.state === 'roll') { pp.t += dt; if (piece !== lastPiece) { pp.visits++; lastPiece = piece; } }
      if (ball.grounded && G.state === 'roll') { groundS = G.s; groundSp = Math.hypot(ball.v.x, ball.v.z); }
      c.sleepMin = Math.min(c.sleepMin, G.sleep); c.sleepEnd = Math.round(G.sleep); c.score1 = G.score; c.fed = G.fed;
      // falls and knocks
      if (G.falls > lastFalls) {
        const at = pieceAt(groundS); pc(at).falls++;
        c.falls.push({ t: +c.t.toFixed(1), s: Math.round(groundS), piece: at, why: $('announce').textContent.slice(0, 60), sp: +groundSp.toFixed(1), fever: act().join(',') });
      } else if (lastSleep - G.sleep >= 2 && G.state === 'roll') {
        const bad = [...document.querySelectorAll('#popups .pop.bad')].pop();
        pp.hits++; c.hits.push({ t: +c.t.toFixed(1), s: Math.round(G.s), piece, what: bad ? bad.textContent : '?', lost: +(lastSleep - G.sleep).toFixed(1), fever: act().join(',') });
      }
      // going nowhere
      if (G.state === 'roll') {
        if (G.s > sBest + 0.5) { sBest = G.s; if (stall) { stall.dur = +(tSince).toFixed(1); pc(stall.piece).stallT += tSince; c.stalls.push(stall); stall = null; } tSince = 0; }
        else { tSince += dt; if (tSince > 3.5 && !stall) stall = { t: +c.t.toFixed(1), s: Math.round(G.s), piece, how: ball.ride ? 'ride' : ball.plat ? 'platform' : !ball.grounded ? 'air' : 'floor', dur: 0 }; }
      }
      if (G.state === 'roll' && wasGone) { sBest = G.s; tSince = 0; stall = null; forget(); }
      wasGone = G.state === 'gone';
      // can you see yourself
      if (P.look && G.state === 'roll') {
        lookAcc += dt;
        if (lookAcc >= 0.25) {
          _v.copy(ball.p).project(m.camera);
          if (Math.abs(_v.x) > 0.96 || Math.abs(_v.y) > 0.96 || _v.z > 1) { c.off += lookAcc; pp.off += lookAcc; }
          else { const by = hiddenBy(); if (by) { c.hid += lookAcc; pp.hid += lookAcc; c.hidBy[by] = +(((c.hidBy[by] || 0) + lookAcc).toFixed(2)); } }
          lookAcc = 0;
        }
      }
      // what the game says
      const ann = $('announce').textContent; if (ann && ann !== lastAnn) c.says.push(Math.round(c.t) + ':' + ann.slice(0, 70)); lastAnn = ann;
      const hEl = $('hint'), hint = hEl.classList.contains('on') ? hEl.textContent : ''; if (hint && hint !== lastHint) c.hints.push(Math.round(c.t) + ':' + hint.slice(0, 90)); lastHint = hint;
      const mem = $('memory') && $('memory').classList.contains('on'); if (mem && !lastMem) c.cards++; lastMem = mem;
      for (const id of act()) if (!c.symptoms.includes(id)) c.symptoms.push(id);
      c.eyesMax = Math.max(c.eyesMax, m.eyes.length);
      if (/OTHER ONE|NEVER YOU|THIS ONE NOW/.test(ann) && ann !== c.lastSwap) { c.swaps++; c.lastSwap = ann; }
      if (G.state === 'feed' && lastState !== 'feed') { c.cleared = true; c.ghost = m.ghost.best ? +m.ghost.lead.toFixed(1) : null; }
    }
    if (G.mode !== lastMode) {
      if (G.mode === 'dying') run.deaths.push({ depth: G.depth, t: Math.round(T), s: Math.round(G.s), piece, fever: act().join(',') });
      if (G.mode === 'over') { overWait = 0; if (!G.fake) { run.over = { depth: G.depth, T: Math.round(T), score: G.score, fed: G.fed, falls: G.falls, diag: ($('diag') || {}).textContent || '' }; } else run.falseWake = (run.falseWake || 0) + 1; }
    }
    if (G.mode === 'over') { overWait += dt; if (G.fake && overWait > 2.2) m.pressAction(); else if (!G.fake && overWait > 1.5) done = true; }
    lastMode = G.mode; lastState = G.state; lastFalls = G.falls; lastSleep = G.sleep; lastEyes = m.eyes.length;
  }

  function begin() {
    m.startGame(); m.A.setMuted(true); G.paused = true; G.debugBot = !!P.bot;
    cur = null; done = false; T = 0; lastFalls = 0; lastSleep = G.sleep; lastMode = G.mode; forget();
    return status();
  }
  const status = () => ({ T: Math.round(T), depth: G.depth, s: Math.round(G.s), of: Math.round(m.course.length), piece: pieceAt(G.s), state: G.state, mode: G.mode, sleep: Math.round(G.sleep), score: G.score, falls: G.falls, fever: act().join(','), eyes: m.eyes.length, done });
  // play on for `secs` of game time; realtime keeps the page's own clocks (pop-ups, banners) honest for screenshots
  function go(secs = 60, { realtime = false, dt = 1 / 60, until = null } = {}) {
    const end = T + secs; let err = null;
    try {
      while (T < end && !done) {
        G.paused = true;
        if (G.mode === 'play' && !P.bot) hands(dt); else if (!P.bot) { input.l = input.r = input.u = input.d = false; }
        const t0 = performance.now(); m.step(1, dt); const ms = performance.now() - t0;
        T += dt; run.T = T; observe(dt, ms);
        if (until && until()) break;
        if (realtime) { const stop = t0 + dt * 1000; while (performance.now() < stop) { /* wait for the wall clock */ } }
      }
    } catch (e) { err = e.message + ' @ ' + ((e.stack || '').split('\n')[1] || '').trim(); }
    const st = status(); if (err) st.err = err; return st;
  }
  // the same, but letting the page breathe between steps, so its banners and cards animate as they would for a person
  const ch = new MessageChannel(); let wake = null;            // one channel, reused: a new one per step leaks until the tab dies
  ch.port1.onmessage = () => { const w = wake; wake = null; if (w) w(); };
  const breathe = () => new Promise((r) => { wake = r; ch.port2.postMessage(0); });
  const hud = { n: 0, pairs: {}, off: {}, eg: {} };
  function rectOf(e) { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 ? b : null; }
  function hudAudit(w) {
    const B = []; const add = (name, e) => { if (!e) return; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.25) return; const b = rectOf(e); if (b) B.push({ name, b, t: (e.textContent || '').trim().slice(0, 50) }); };
    const on = (id) => { const e = $(id); return e && e.classList.contains('on') ? e : null; };
    add('hint', on('hint')); add('ghostTag', on('ghostTag')); add('eyesTag', on('eyesTag')); add('card', on('card')); add('memory', on('memory')); add('thought', on('thought'));
    add('score', $('score')); add('clock', $('clockT')); add('sleepBar', $('sleepBar')); add('wakeWarn', $('wakeWarn')); add('fever', $('depthBox')); add('chain', $('chainBox')); add('compass', $('compass'));
    document.querySelectorAll('#symptoms > *').forEach((e, i) => add('pill', e));
    document.querySelectorAll('#announce .line').forEach((e) => add('announce', e));
    hud.n++;
    for (const a of B) {
      const out = Math.max(0, -a.b.left, a.b.right - innerWidth, -a.b.top, a.b.bottom - innerHeight);
      if (out > 10) { hud.off[a.name] = (hud.off[a.name] || 0) + w; if (!hud.eg['off ' + a.name] || out > hud.eg['off ' + a.name].out) hud.eg['off ' + a.name] = { out: Math.round(out), t: a.t, r: [Math.round(a.b.left), Math.round(a.b.top), Math.round(a.b.right), Math.round(a.b.bottom)] }; }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.name === b.name) continue;
      const ox = Math.min(a.b.right, b.b.right) - Math.max(a.b.left, b.b.left), oy = Math.min(a.b.bottom, b.b.bottom) - Math.max(a.b.top, b.b.top);
      if (ox > 6 && oy > 6) { const k = a.name + '|' + b.name; hud.pairs[k] = (hud.pairs[k] || 0) + w; if (!hud.eg[k] || ox * oy > hud.eg[k].area) hud.eg[k] = { area: Math.round(ox * oy), a: a.t, b: b.t }; }
    }
  }
  async function goRT(secs = 10, { dt = 1 / 60, speed = 1 } = {}) {
    const end = T + secs; let err = null, acc = 0;
    try {
      while (T < end && !done) {
        G.paused = true;
        if (G.mode === 'play' && !P.bot) hands(dt); else if (!P.bot) { input.l = input.r = input.u = input.d = false; }
        const t0 = performance.now(); m.step(1, dt); const ms = performance.now() - t0;
        T += dt; run.T = T; observe(dt, ms);
        acc += dt; if (acc >= 0.5 && G.mode === 'play') { hudAudit(acc); acc = 0; }
        const stop = t0 + (dt * 1000) / speed; do { await breathe(); } while (performance.now() < stop);
      }
    } catch (e) { err = e.message + ' @ ' + ((e.stack || '').split('\n')[1] || '').trim(); }
    const st = status(); if (err) st.err = err; return st;
  }
  const hudReport = () => { const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]).sort((a, b) => b[1] - a[1])); return { secs: +(hud.n * 0.5).toFixed(0), overlap: r(hud.pairs), offscreen: r(hud.off), eg: hud.eg }; };
  function report() {
    const D = run.depths.map((c) => ({
      d: c.depth, len: c.len, t: Math.round(c.t), cleared: c.cleared, sleep: [c.sleep0, Math.round(c.sleepMin), c.sleepEnd], score: c.score1 - c.score0, fed: c.fed,
      falls: c.falls, hits: c.hits, stalls: c.stalls, symptoms: c.symptoms.join(','), says: c.says.length, hints: c.hints, cards: c.cards, eyes: c.eyesMax, swaps: c.swaps, ghost: c.ghost,
      ms: { avg: +(c.ms.sum / Math.max(1, c.ms.n)).toFixed(2), max: +c.ms.max.toFixed(1), slowPct: +((100 * c.ms.slow) / Math.max(1, c.ms.n)).toFixed(1) },
      hidS: +c.hid.toFixed(1), offS: +c.off.toFixed(1), hidBy: c.hidBy, pieces: c.pieces, hitches: c.hitches,
      acct: { drain: Math.round(c.acct.drain), hits: Math.round(c.acct.hits), falls: Math.round(c.acct.falls), gain: Math.round(c.acct.gain) },
    }));
    const pieces = {}; for (const [k, v] of Object.entries(run.pieces)) pieces[k] = { t: Math.round(v.t), visits: v.visits, falls: v.falls, hits: v.hits, stall: Math.round(v.stallT), hid: +v.hid.toFixed(1), off: +v.off.toFixed(1) };
    return { opts: P, T: Math.round(T), over: run.over, falseWake: run.falseWake || 0, deaths: run.deaths, depths: D, pieces };
  }
  // one line per depth, for comparing many runs
  function brief() {
    return { over: run.over && { d: run.over.depth, T: run.over.T, score: run.over.score }, fw: run.falseWake || 0, depths: run.depths.map((c) => ({
      d: c.depth, t: Math.round(c.t), ok: c.cleared, sl: [c.sleep0, Math.round(c.sleepMin), c.sleepEnd], a: [Math.round(c.acct.drain), Math.round(c.acct.hits), Math.round(c.acct.falls), Math.round(c.acct.gain)],
      falls: c.falls.map((f) => f.piece + '@' + f.s + (f.fever ? '[' + f.fever + ']' : '')).join(' '), hits: c.hits.map((h) => h.what.replace(/ · .*/, '') + '@' + h.piece).join(' | '),
      stalls: c.stalls.map((s) => s.piece + ':' + s.how + ':' + s.dur).join(' '), sym: c.symptoms.length, says: c.says.length, hints: c.hints.length, hid: +c.hid.toFixed(1), eyes: c.eyesMax, swaps: c.swaps, ghost: c.ghost,
      hitch: c.hitches.map((h) => h.ms + (h.fresh ? ':' + h.fresh : ':' + h.state)).join(' '),
    })) };
  }
  return { begin, go, goRT, hudReport, status, report, brief, run, says: () => run.depths.map((c) => c.says) };
}
