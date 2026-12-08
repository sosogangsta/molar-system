// pages.js — every depth is a page of the dream journal, and so is every bed on the way down. The pages are not hung up
// anywhere: they are painted onto the floor itself, tile for tile, where you start, under each bed and at the mouth of
// each road where the road forks (that one shows where the road leads). You roll over them. Nothing stands up, nothing covers the view.
import { CS, KIND } from './course.js';

export function buildPages(ctx) {
  const { THREE, scene, camera, G, journal, things, hint, groundY } = ctx;
  const { rand, pick, clamp } = ctx.h;
  const DIR = './assets/journal/', pad = (i) => String(i).padStart(4, '0');
  const thumb = (i) => DIR + 'th/j_' + pad(i) + '.jpg', mid = (i) => DIR + '1k/j_' + pad(i) + '.jpg';

  let cur = null, nextA = null, nextB = null, queued = null, choice = 'a', told = false, forkSaid = false; const forks = [];
  const stops = [];            // this course's rest stops: { p, x, z, got }
  const night = [];            // [{ p, cleared, isNew }] in the order they were dreamt
  const objs = [];             // what this course has hanging about: { g, tex, mat, x, y, z, t, bob }
  const loader = new THREE.TextureLoader();

  function choose(not) {
    const P = journal.pages; if (!P || !P.length) return null;
    const used = new Set(night.map((n) => n.p.i)); for (const p of not) if (p) used.add(p.i);
    const pool = P.filter((p) => !used.has(p.i));      // any page at all, as long as it has not already turned up tonight
    return pick(pool.length ? pool : P);
  }
  const warm = (p) => { if (p) { const im = new Image(); im.src = mid(p.i); } };

  // ---------- a picture on the floor: flat and hard-edged, laid like floor tiles — it always covers whole tiles exactly, square to the grid
  const flat = new THREE.PlaneGeometry(1, 1, 28, 28); flat.rotateX(-Math.PI / 2);
  // when the floor rolls like water, the picture rolls with it: the same wave, worked out from where each point really is
  const ride = (mat) => {
    if (!ctx.floor) return mat;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.wave = { value: null }; Object.assign(sh.uniforms, ctx.floor.uniforms, { wave: ctx.waveU });
      sh.vertexShader = ctx.floor.glsl + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { vec4 wp = modelMatrix * vec4(transformed, 1.0); transformed.y += floorD(wp.xyz); }');
    };
    mat.customProgramCacheKey = () => 'pagewave';
    return mat;
  };
  // is the floor there, and level, under every tile of an n-by-n block whose low corner is tile (i0, j0)?
  function levelTiles(i0, j0, n) {
    let y = null;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const u of [0.12, 0.5, 0.88]) for (const v of [0.12, 0.5, 0.88]) {
      const q = groundY((i0 + i + u) * CS, (j0 + j + v) * CS); if (q < -1e8) return null;
      if (y === null) y = q; else if (Math.abs(q - y) > 0.06) return null;
    }
    return y;
  }
  function lay(p, x, z, sizes) {
    for (let n = Math.max(1, Math.min(3, Math.floor(sizes[0] / CS))); n >= 1; n--) {
      const i0 = Math.round(x / CS - n / 2), j0 = Math.round(z / CS - n / 2), y = levelTiles(i0, j0, n); if (y === null) continue;
      const mat = ride(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const m = new THREE.Mesh(flat, mat); m.scale.set(n * CS, 1, n * CS); m.rotation.y = Math.PI / 2; m.position.set((i0 + n / 2) * CS, y + 0.05, (j0 + n / 2) * CS); m.renderOrder = 1; scene.add(m);
      const o = { g: m, mat, tex: null, x: m.position.x, z: m.position.z, t: 0, dead: false, k: 0 };
      loader.load(mid(p.i), (tx) => { if (o.dead) { tx.dispose(); return; } tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; o.tex = tx; mat.map = tx; mat.needsUpdate = true; });
      objs.push(o); return o;
    }
    return null;
  }
  // a chequered floor (the start, a bed) becomes the page itself, edge to edge, with one row of chequers left round it as a border
  const gq = {};
  function fill(p, x, z) {
    const c = ctx.course(), at = (i, j) => { c.ground((i + 0.5) * CS, (j + 0.5) * CS, gq); return gq.ok && gq.k === KIND.CHECK ? gq.h0 : null; };
    const ci = Math.floor(x / CS), cj = Math.floor(z / CS), y = at(ci, cj); if (y === null) return null;
    let i0 = ci, i1 = ci, j0 = cj, j1 = cj;
    while (at(i0 - 1, cj) !== null) i0--; while (at(i1 + 1, cj) !== null) i1++; while (at(ci, j0 - 1) !== null) j0--; while (at(ci, j1 + 1) !== null) j1++;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (at(i, j) !== y) return null;      // only a plain flat rectangle of it
    const ni = i1 - i0 + 1, nj = j1 - j0 + 1, bi = 0.5, bj = 0.5;            // half a tile is one chequer: that is the border
    const w = (ni - 2 * bi) * CS, d = (nj - 2 * bj) * CS; if (w < 3 || d < 3) return null;
    const mat = ride(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const m = new THREE.Mesh(flat, mat); m.scale.set(d, 1, w); m.rotation.y = Math.PI / 2; m.position.set((i0 + i1 + 1) * CS / 2, y + 0.05, (j0 + j1 + 1) * CS / 2); m.renderOrder = 1; m.userData.noFloat = true; scene.add(m);      // turned a quarter, so it reads the right way up from the camera
    const o = { g: m, mat, tex: null, x: m.position.x, z: m.position.z, t: 0, dead: false, k: 0, full: true };
    loader.load(mid(p.i), (tx) => {
      if (o.dead) { tx.dispose(); return; } tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const ar = d / w; if (ar > 1) { tx.repeat.set(1, 1 / ar); tx.offset.set(0, (1 - 1 / ar) / 2); } else { tx.repeat.set(ar, 1); tx.offset.set((1 - ar) / 2, 0); }      // the picture is square: crop it to the floor, never stretch it
      o.tex = tx; mat.map = tx; mat.needsUpdate = true;
    });
    objs.push(o); return o;
  }
  function clear() { for (const o of objs) { o.dead = true; scene.remove(o.g); o.mat.dispose(); if (o.tex) o.tex.dispose(); } objs.length = 0; }

  // ---------- a new course
  function level() {
    clear(); choice = 'a'; forkSaid = false; forks.length = 0;
    if (!journal.pages || !journal.pages.length) { cur = null; return; }
    cur = queued || choose([]); queued = null;
    const c = ctx.course();
    if (!G.attract) night.push({ p: cur, cleared: false, isNew: !journal.have.has(cur.i) });
    nextA = choose([cur]); nextB = choose([cur, nextA]);
    if (!G.attract) { warm(nextA); if (c.forks && c.forks.length) warm(nextB); }
    // the depth's own page is the floor you wake up on
    const sp = things.spawn; if (sp) fill(cur, sp.x, sp.z);      // one picture a level: the floor you start on. nothing at the beds, nothing at the forks
    stops.length = 0;      // one picture a level, at the start; checkpoints carry no page
    // where the road forks: each mouth is painted with the place it leads to
    if (c.forks && c.forks.length && nextA && nextB) {
      let prevGold = true;
      for (const e of c.ents) {
        if (e.type !== 'way') continue;
        if (!e.gold || !prevGold) forks.push({ x: e.x, z: e.z });
        prevGold = !!e.gold;
      }
    }
  }
  function begin() { night.length = 0; stops.length = 0; queued = null; cur = null; told = false; }

  // ---------- the moon has eaten: the page is yours, and the road you took picks the next one
  function cleared() {
    if (!cur) return;
    const n = night[night.length - 1]; if (n && n.p === cur) n.cleared = true;
    if (!G.attract && !G.debugBot) journal.record('DEPTH ' + G.depth + ' DREAMT', cur);
    queued = choice === 'b' && nextB ? nextB : nextA;
  }

  const css = document.createElement('style');
  css.textContent = `
  #nightPages { display: flex; justify-content: center; gap: clamp(5px, 1vw, 14px); margin-top: 20px; max-width: 96vw; }
  #nightPages:empty { display: none; }
  #nightPages .np { position: relative; width: clamp(50px, 7.4vw, 100px); background: #fbf7ee; padding: 5px 5px 4px; box-shadow: 0 6px 18px rgba(13,2,33,.6); transform: rotate(-2deg); }
  #nightPages .np:nth-child(2n) { transform: rotate(1.8deg) translateY(4px); } #nightPages .np:nth-child(3n) { transform: rotate(-.6deg) translateY(-3px); }
  #nightPages .np i { display: block; width: 100%; aspect-ratio: 1; background: #0d0221 center / cover; }
  #nightPages .np b { display: block; margin-top: 3px; height: 2.1em; overflow: hidden; font: 400 clamp(9px, 1vw, 13px)/1.05 var(--script); color: #2a124f; text-align: center; letter-spacing: 0; text-shadow: none; }
  #nightPages .np.new::after { content: 'NEW'; position: absolute; right: -6px; top: -7px; background: #ff2e97; color: #fff; font: italic 900 9px var(--display); letter-spacing: .15em; padding: 3px 6px 2px; transform: rotate(8deg); box-shadow: 2px 2px 0 #0d0221; }
  #nightPages .np.lost { opacity: .55; } #nightPages .np.lost::after { content: 'WOKE HERE'; position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%) rotate(-8deg); white-space: nowrap; background: #0d0221; color: #fff; font: italic 900 8px var(--display); letter-spacing: .15em; padding: 3px 6px 2px; }
  #nightLab { margin-top: 20px; font-size: 10px; letter-spacing: .3em; } #nightLab:empty { display: none; } #nightLab + #nightPages { margin-top: 8px; }
  `;
  document.head.appendChild(css);

  function update(dt, rdt) {
    // which road you are on, for the forks
    const c = ctx.course();
    if (c && c.forks && G.mode === 'play' && G.state === 'roll') for (const f of c.forks) if (G.s > f.s0 + 3 && G.s < f.s1 - 1) {
      choice = G.alt && Math.abs(G.alt.s0 - f.s0) < 12 ? 'b' : G.alt ? choice : 'a';
    }
    if (G.mode === 'play' && !G.attract) for (const st of stops) if (!st.got && Math.hypot(st.x - ctx.ball.p.x, st.z - ctx.ball.p.z) < 4.2) {
      st.got = true; night.splice(Math.max(0, night.length - 1), 0, { p: st.p, cleared: true, isNew: st.isNew });
      if (!G.debugBot) { journal.record('A PLACE TO REST', st.p); journal.shutter(); }
    }
    if (!forkSaid && G.mode === 'play' && !G.attract) for (const f of forks) if (Math.hypot(f.x - ctx.ball.p.x, f.z - ctx.ball.p.z) < 14) { forkSaid = true; if (G.talk) G.talk('fork', 0.8); break; }
    for (const o of objs) {
      o.t += rdt; if (o.tex) o.k = Math.min(1, o.k + rdt * 1.5); o.mat.opacity = o.k;
      void o;

    }
  }

  // ---------- waking up: what you dreamt tonight, laid out
  let strip = null, lab = null;
  function over() {
    const host = document.getElementById('over'), before = document.getElementById('diagnosis'); if (!host) return;
    if (!strip) { lab = document.createElement('div'); lab.id = 'nightLab'; lab.className = 'shadowed'; strip = document.createElement('div'); strip.id = 'nightPages'; host.insertBefore(lab, before); host.insertBefore(strip, before); }
    const big = document.getElementById('cardBig'); if (big) big.remove();      // a card still being held up has no business over this screen
    strip.innerHTML = '';
    const list = night.slice(-9);
    lab.textContent = list.length ? 'TONIGHT YOU DREAMT' : '';
    for (const n of list) {
      const d = document.createElement('div'); d.className = 'np' + (n.cleared ? (n.isNew ? ' new' : '') : ' lost'); d.title = n.p.t;
      const im = document.createElement('i'); im.style.backgroundImage = `url("${thumb(n.p.i)}")`; const b = document.createElement('b'); b.textContent = n.p.t.toLowerCase();
      d.append(im, b); strip.appendChild(d);
    }
  }

  return { stops, level, begin, cleared, update, over, title: () => (cur ? cur.t : ''), get cur() { return cur; }, get next() { return { a: nextA, b: nextB, choice, queued }; }, night, objs };
}
