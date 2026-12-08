// journal.js — the dream journal. Memories lie about as snapshots; roll through one and the page is
// yours for good. Press J to open the binder and look at what you have dreamt.
// The planet game scatters the snapshots itself (below); the marble game passes `manual` and places its own.
export function buildJournal(ctx) {
  const { THREE, R, scene, G, player, stuff, A, burst, popup, hint, addScore, setPaused, C } = ctx;
  const { rand, pick, V, randDir, anyTangent, arcDist, orient, place, easeOutBack } = ctx.h;
  const _a = V();
  const where = ctx.where || 'on the planet';
  const DIR = './assets/journal/';
  const KEY = 'molar_journal';
  const pad = (i) => String(i).padStart(4, '0');
  const thumb = (i) => DIR + 'th/j_' + pad(i) + '.jpg';
  const mid = (i) => DIR + '1k/j_' + pad(i) + '.jpg';
  const full = (i) => DIR + 'full/j_' + pad(i) + '.jpg';      // 1600 px copies; the 2048 px originals stay on disk, out of the repo

  let pages = [];                 // [{ i, t }]
  const have = new Set();
  try { for (const i of JSON.parse(localStorage.getItem(KEY) || '[]')) have.add(i); } catch (e) { /* private mode */ }
  const save = () => { if (G.debugBot) return; try { localStorage.setItem(KEY, JSON.stringify([...have])); } catch (e) { /* ignore */ } };
  const owned = () => { let n = 0; for (const p of pages) if (have.has(p.i)) n++; return n; };

  // ============================================================ styles + markup
  const css = document.createElement('style');
  css.textContent = `
  #journalBtn { position: fixed; right: 22px; bottom: 58px; z-index: 12; font: italic 800 13px var(--display); letter-spacing: .22em; color: var(--ink, #0d0221);
    background: linear-gradient(180deg, #fff 0%, #cfeffb 45%, #7a2cff 46%, #ff2e97 100%); -webkit-background-clip: padding-box; border: 2px solid #fff; border-radius: 3px;
    padding: 9px 16px 8px 18px; cursor: pointer; transform: skewX(-10deg) rotate(-2deg); box-shadow: 4px 4px 0 var(--ink, #0d0221); transition: transform .12s, opacity .4s; }
  #journalBtn span { display: inline-block; transform: skewX(10deg); color: #fff; text-shadow: 0 1px 0 #0d0221, 0 0 8px rgba(13,2,33,.8); }
  #journalBtn:hover { transform: skewX(-10deg) rotate(-2deg) scale(1.06); }
  body.playing #journalBtn { opacity: 0; pointer-events: none; }
  #memory { position: fixed; right: 3.2vw; top: 30%; z-index: 8; pointer-events: none; opacity: 0; transform: translateX(130%) rotate(14deg); }
  #memory.on { animation: memIn 3.4s cubic-bezier(.2, .9, .3, 1) forwards; }
  @keyframes memIn { 0% { opacity: 0; transform: translateX(130%) rotate(14deg); } 9% { opacity: 1; transform: translateX(0) rotate(4deg) scale(1.06); } 14% { transform: translateX(0) rotate(5deg) scale(1); }
    84% { opacity: 1; transform: translateX(0) rotate(5deg); } 100% { opacity: 0; transform: translateX(130%) rotate(16deg); } }
  #memory .pol { width: clamp(140px, 16vw, 236px); background: #fbf7ee; padding: 9px 9px 10px; box-shadow: 0 10px 30px rgba(13,2,33,.6), 0 0 0 1px rgba(13,2,33,.2); }
  #memory .pol i { display: block; width: 100%; aspect-ratio: 1; background: #0d0221 center / cover; }
  #memory .pol b { display: block; margin-top: 8px; font: 400 clamp(15px, 1.5vw, 21px)/1.05 var(--script); color: #2a124f; text-align: center; }
  #memory .note { margin-top: 9px; text-align: center; font: italic 800 11px var(--display); letter-spacing: .3em; color: #fff; text-shadow: 0 2px 0 #0d0221, 0 0 12px #0d0221; }
  #journal { position: fixed; inset: 0; z-index: 40; display: flex; flex-direction: column; color: #fff; font-family: var(--display);
    background: #12052e center / cover; transition: opacity .25s, visibility .25s; }
  #journal.hidden { opacity: 0; visibility: hidden; pointer-events: none; }
  #journal::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(13,2,33,.9) 0%, rgba(40,10,90,.82) 50%, rgba(13,2,33,.93) 100%); }
  #journal > * { position: relative; }
  #journal .jhead { display: flex; align-items: center; gap: 22px; padding: 16px 26px 14px; border-bottom: 3px solid #fff;
    background: repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 18px, rgba(13,2,33,0) 18px 36px); }
  #journal .jlogo { font-size: clamp(26px, 4vw, 52px); font-style: italic; font-weight: 900; letter-spacing: -.01em; line-height: .9;
    background: linear-gradient(180deg, #fff 0%, #9be7ff 38%, #7a2cff 52%, #ff2e97 75%, #ffb01f 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(3px 3px 0 #0d0221); padding-right: .15em; }
  #journal .jlogo em { font: 400 .62em var(--script); -webkit-text-fill-color: #ff2e97; margin-right: .18em; }
  #journal .jcount { flex: 1; font-size: 13px; font-weight: 800; letter-spacing: .3em; }
  #journal .jcount b { color: #1ef2e3; font-size: 1.5em; font-style: italic; }
  #journal .jbar { height: 6px; margin-top: 7px; max-width: 420px; background: rgba(255,255,255,.18); transform: skewX(-20deg); }
  #journal .jbar i { display: block; height: 100%; background: linear-gradient(90deg, #1ef2e3, #ff2e97, #ffb01f); }
  #journal button { font: italic 800 13px var(--display); letter-spacing: .25em; color: #0d0221; background: #1ef2e3; border: 0; padding: 9px 16px; cursor: pointer; transform: skewX(-10deg); box-shadow: 3px 3px 0 #ff2e97; }
  #journal button:hover { background: #fff; }
  #journal .jgrid { flex: 1; overflow-y: auto; padding: 22px 26px 60px; display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 16px; align-content: start; }
  #journal .jt { position: relative; aspect-ratio: 1; background: #fbf7ee; padding: 5px; box-shadow: 0 4px 12px rgba(13,2,33,.6); cursor: pointer; transition: transform .12s; }
  #journal .jt:nth-child(3n) { transform: rotate(-1.6deg); } #journal .jt:nth-child(4n+1) { transform: rotate(1.3deg); } #journal .jt:nth-child(7n+2) { transform: rotate(-.7deg); }
  #journal .jt:hover { transform: scale(1.12) rotate(0deg); z-index: 2; }
  #journal .jt img { display: block; width: 100%; height: 100%; object-fit: cover; background: #0d0221; }
  #journal .jt u { position: absolute; left: 8px; bottom: 7px; font: italic 800 10px var(--display); letter-spacing: .1em; text-decoration: none; color: #fff; text-shadow: 0 1px 0 #0d0221, 0 0 6px #0d0221; }
  #journal .jt.new::after { content: 'NEW'; position: absolute; right: -6px; top: -7px; background: #ff2e97; color: #fff; font: italic 900 10px var(--display); letter-spacing: .15em; padding: 3px 7px 2px; transform: rotate(8deg); box-shadow: 2px 2px 0 #0d0221; }
  #journal .jt.locked { background: rgba(255,255,255,.05); box-shadow: none; outline: 2px dashed rgba(255,255,255,.22); outline-offset: -2px; cursor: default; display: flex; align-items: center; justify-content: center; }
  #journal .jt.locked:hover { transform: none; }
  #journal .jt.locked s { font: italic 900 34px var(--display); text-decoration: none; color: rgba(255,255,255,.2); }
  #journal .jt.locked u { color: rgba(255,255,255,.35); text-shadow: none; }
  #journal .jempty { grid-column: 1 / -1; text-align: center; font: 400 clamp(20px, 2.6vw, 30px) var(--script); color: #ffd9ef; padding: 4px 0 10px; }
  #journal .jpage { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 2.5vw; background: rgba(13,2,33,.9); padding: 3vh 3vw; }
  #journal .jpage.hidden { display: none; }
  #journal .jpage figure { margin: 0; background: #fbf7ee center / cover; padding: 16px 16px 14px; box-shadow: 0 20px 60px rgba(0,0,0,.7); transform: rotate(-.8deg); max-height: 94vh; display: flex; flex-direction: column; }
  #journal .jpage img { display: block; max-width: min(74vw, 80vh); max-height: 76vh; background: #0d0221; object-fit: contain; }
  #journal .jpage figcaption { display: flex; align-items: baseline; gap: 14px; margin-top: 10px; color: #2a124f; }
  #journal .jpage figcaption b { font: italic 900 13px var(--display); letter-spacing: .2em; color: #ff2e97; white-space: nowrap; }
  #journal .jpage figcaption span { flex: 1; font: 400 clamp(20px, 2.6vw, 34px)/1 var(--script); }
  #journal .jpage figcaption a { font: italic 800 10px var(--display); letter-spacing: .2em; color: #7a2cff; white-space: nowrap; }
  #journal .jpage .nav { font-size: 30px; padding: 14px 16px; letter-spacing: 0; }
  #journal .jpage .back { position: absolute; right: 26px; top: 18px; }
  @media (max-width: 640px) { #journal .jhead { flex-wrap: wrap; gap: 8px 14px; } #journalBtn { bottom: 44px; right: 10px; } #memory { top: 16%; } }
  `;
  document.head.appendChild(css);

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const btn = el('button'); btn.id = 'journalBtn'; btn.innerHTML = '<span>DREAM JOURNAL</span>'; document.body.appendChild(btn);
  const mem = el('div'); mem.id = 'memory'; mem.innerHTML = '<div class="pol"><i></i><b></b></div><div class="note"></div>'; document.body.appendChild(mem);
  const root = el('div', 'hidden'); root.id = 'journal';
  root.innerHTML = `
    <div class="jhead"><div class="jlogo"><em>Dream</em>JOURNAL</div>
      <div class="jcount"><span></span><div class="jbar"><i></i></div></div><button class="jclose">CLOSE · ESC</button></div>
    <div class="jgrid"></div>
    <div class="jpage hidden"><button class="nav prev">‹</button>
      <figure><img alt=""><figcaption><b></b><span></span><a target="_blank" rel="noopener">FULL SIZE ↗</a></figcaption></figure>
      <button class="nav next">›</button><button class="back">BACK · ESC</button></div>`;
  document.body.appendChild(root);
  const grid = root.querySelector('.jgrid'), page = root.querySelector('.jpage');
  const fresh = new Set();     // pages found since the binder was last opened

  function label() {
    const n = owned();
    btn.firstChild.textContent = pages.length ? `DREAM JOURNAL · ${n}/${pages.length} · J` : 'DREAM JOURNAL · J';
    const extra = document.getElementById('keysExtra'); if (extra) extra.innerHTML = ' &nbsp;·&nbsp; <b>J</b> JOURNAL';
  }

  // ============================================================ the binder
  let open = false, wasPaused = false, showing = -1, built = false;
  let list = [];               // owned pages, in order, for prev / next
  function build() {
    built = true; grid.innerHTML = '';
    const n = owned();
    root.querySelector('.jcount span').innerHTML = `<b>${n}</b> / ${pages.length} DREAMS RECORDED`;
    root.querySelector('.jbar i').style.width = (pages.length ? (n / pages.length) * 100 : 0).toFixed(1) + '%';
    if (!n) grid.appendChild(el('div', 'jempty', 'nothing recorded yet. the memories are lying about ' + where + ', glowing. roll through them.'));
    list = pages.filter((p) => have.has(p.i));
    const frag = document.createDocumentFragment();
    pages.forEach((p, k) => {
      const t = el('div', 'jt');
      if (have.has(p.i)) {
        const img = el('img'); img.loading = 'lazy'; img.decoding = 'async'; img.alt = p.t; img.src = thumb(p.i); t.appendChild(img); t.title = p.t; t.dataset.i = p.i;
        if (fresh.has(p.i)) t.classList.add('new');
      } else { t.classList.add('locked'); t.appendChild(el('s', '', '?')); }
      t.appendChild(el('u', '', String(k + 1).padStart(3, '0')));
      frag.appendChild(t);
    });
    grid.appendChild(frag);
  }
  function show(k) {
    if (!list.length) return;
    showing = (k + list.length) % list.length; const p = list[showing];
    const img = page.querySelector('img'); img.src = thumb(p.i); const big = new Image(); big.onload = () => { if (list[showing] === p) img.src = big.src; }; big.src = mid(p.i);
    img.style.width = 'min(74vw, 76vh)';
    page.querySelector('b').textContent = 'No. ' + String(pages.indexOf(p) + 1).padStart(3, '0');
    page.querySelector('span').textContent = p.t.toLowerCase();
    page.querySelector('a').href = full(p.i);
    page.classList.remove('hidden');
  }
  function hidePage() { showing = -1; page.classList.add('hidden'); }
  function openBinder() {
    if (open || G.mode === 'loading') return;
    open = true; wasPaused = !!G.paused; setPaused(true);
    build(); fresh.clear(); hidePage(); root.classList.remove('hidden');
    const M = stuff.M; if (M) { const b = M.ui.filter((u) => u.k === 'backdrop'); if (b.length) root.style.backgroundImage = `url("${stuff.url('ui', pick(b).f)}")`; const pp = M.ui.filter((u) => u.k === 'paper'); if (pp.length) page.querySelector('figure').style.backgroundImage = `url("${stuff.url('ui', pick(pp).f)}")`; }
  }
  function closeBinder() {
    if (!open) return;
    open = false; root.classList.add('hidden'); hidePage(); if (!wasPaused) setPaused(false); label();
  }
  const stop = (e) => e.stopPropagation();
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'click', 'wheel', 'touchstart']) root.addEventListener(ev, stop);
  btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); openBinder(); });
  btn.addEventListener('click', stop);
  root.querySelector('.jclose').addEventListener('click', closeBinder);
  grid.addEventListener('click', (e) => { const t = e.target.closest('.jt'); if (!t || !t.dataset.i) return; const i = +t.dataset.i; show(list.findIndex((p) => p.i === i)); });
  page.addEventListener('click', (e) => { if (e.target === page) hidePage(); });
  page.querySelector('.prev').addEventListener('click', () => show(showing - 1));
  page.querySelector('.next').addEventListener('click', () => show(showing + 1));
  page.querySelector('.back').addEventListener('click', hidePage);
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (!open) { if (e.code === 'KeyJ') openBinder(); return; }
    e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyJ') { if (showing >= 0 && e.code === 'Escape') hidePage(); else closeBinder(); }
    else if (showing >= 0 && (e.code === 'ArrowLeft' || e.code === 'KeyA')) show(showing - 1);
    else if (showing >= 0 && (e.code === 'ArrowRight' || e.code === 'KeyD')) show(showing + 1);
  });

  // ============================================================ recording a dream
  let memT = 0;
  // a page nobody has yet, if there is one
  function nextPage() { if (!pages.length) return null; const locked = pages.filter((p) => !have.has(p.i)); return pick(locked.length ? locked : pages); }
  function record(why, page) {
    if (!pages.length) return null;
    const p = page || nextPage(); const isNew = !have.has(p.i);
    if (isNew) { have.add(p.i); fresh.add(p.i); save(); built = false; }
    mem.querySelector('i').style.backgroundImage = `url("${mid(p.i)}"), url("${thumb(p.i)}")`;
    mem.querySelector('b').textContent = p.t.toLowerCase();
    mem.querySelector('.note').textContent = (isNew ? why || 'DREAM RECORDED' : 'YOU HAVE HAD THIS ONE') + ' · ' + owned() + '/' + pages.length;
    mem.classList.remove('on'); void mem.offsetWidth; mem.classList.add('on'); memT = 3.5;
    return p;
  }
  function shutter() {
    if (!A.ctx || G.attract) return;
    A.noise({ dur: 0.05, vol: 0.3, freq: 3200, q: 1 }); A.noise({ dur: 0.09, vol: 0.2, freq: 900, q: 0.8, when: 0.07 });
    [4, 6, 8, 11].forEach((d, i) => A.tone(A.nf(d, 1), { type: 'triangle', dur: 0.5, vol: 0.11, when: 0.1 + i * 0.07, wet: true }));
  }

  // ============================================================ snapshots lying about on the planet
  const loader = new THREE.TextureLoader();
  const frameGeo = new THREE.PlaneGeometry(1.24, 1.5), photoGeo = new THREE.PlaneGeometry(1.04, 1.04);
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xdedad2, side: THREE.DoubleSide });
  const ringGeo = new THREE.RingGeometry(1.05, 1.32, 40); ringGeo.rotateX(-Math.PI / 2);
  const glow = (o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.4, 2.2), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const ringMat = glow(0.7), beamMat = glow(0.16);
  const beamGeo = new THREE.CylinderGeometry(0.1, 0.34, 15, 10, 1, true); beamGeo.translate(0, 7.5, 0);
  const snaps = [];
  let respawn = 0, told = false;
  function addSnap() {
    if (!pages.length) return;
    let dir = randDir();
    for (let k = 0; k < 20; k++) { let ok = arcDist(dir, player.p) > 14; if (ok) for (const s of snaps) if (arcDist(s.dir, dir) < 12) { ok = false; break; } if (ok) break; dir = randDir(); }
    const locked = pages.filter((p) => !have.has(p.i)); const p = pick(locked.length ? locked : pages);
    const s = { dir, p, t: rand(6.28), k: 0, holder: new THREE.Group(), card: new THREE.Group(), tex: null, dead: false };
    const mat = new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide }); s.mat = mat;
    const photo = new THREE.Mesh(photoGeo, mat); photo.position.set(0, 0.11, 0.012);
    const photoBack = new THREE.Mesh(photoGeo, mat); photoBack.position.set(0, 0.11, -0.012);
    s.card.add(new THREE.Mesh(frameGeo, frameMat), photo, photoBack); s.card.scale.setScalar(1.55);
    s.ring = new THREE.Mesh(ringGeo, ringMat); s.ring.position.y = 0.1; s.beam = new THREE.Mesh(beamGeo, beamMat);
    s.holder.add(s.card, s.ring, s.beam); place(s.holder, dir, 0); orient(s.holder, dir, anyTangent(dir)); scene.add(s.holder);
    loader.load(thumb(p.i), (t) => { if (s.dead) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; s.tex = t; mat.map = t; mat.color.set(0xd8d8d8); mat.needsUpdate = true; });
    snaps.push(s);
  }
  function killSnap(s) { s.dead = true; scene.remove(s.holder); s.mat.dispose(); if (s.tex) s.tex.dispose(); }
  function clearSnaps() { while (snaps.length) killSnap(snaps.pop()); }

  function update(dt, rdt) {
    if (memT > 0) { memT -= rdt; if (memT <= 0) mem.classList.remove('on'); }
    if (ctx.manual || G.mode !== 'play') return;
    if (snaps.length < 3 && pages.length) {
      respawn -= dt;
      if (respawn <= 0) { addSnap(); respawn = rand(2, 4); if (!told && owned() < 3) { told = true; hint('glowing snapshots are memories — roll through them · J opens your journal', 8); } }
    }
    for (let i = snaps.length - 1; i >= 0; i--) {
      const s = snaps[i]; s.t += dt; s.k = Math.min(1, s.k + dt * 2);
      s.card.position.y = 1.75 + Math.sin(s.t * 2.1) * 0.22; s.card.rotation.y = s.t * 1.7; s.card.scale.setScalar(1.55 * Math.max(0.001, easeOutBack(s.k)));
      s.ring.scale.setScalar(1 + 0.12 * Math.sin(s.t * 4)); s.beam.scale.set(1, s.k, 1);
      if (s.k >= 1 && player.y < 3.8 && arcDist(s.dir, player.p) < 2.15) {
        record(); const v = addScore(100); G.sleep = Math.min(100, G.sleep + 5); G.pulse = Math.max(G.pulse, 0.5);
        _a.copy(s.dir).multiplyScalar(R + 2.4); burst(_a, 22, 10, C.WHITE, 0.6, 0.7); burst(_a, 10, 6, C.TEAL, 0.5, 0.6);
        popup('MEMORY +' + v, _a, 'teal'); shutter();
        killSnap(s); snaps.splice(i, 1); respawn = rand(2.5, 5);
      }
    }
  }
  function reset(attract) { clearSnaps(); respawn = attract ? 1e9 : 9; label(); }
  function onOver() { label(); }
  function onFeed(n) { if (n >= 6 && G.mode === 'play' && !G.attract) { record('THE MOON REMEMBERS'); shutter(); } }

  fetch(DIR + 'journal.json').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((list2) => {
    pages = list2;
    label();
  });
  label();

  return {
    update, reset, onOver, onFeed, record, nextPage, thumb, shutter, open: openBinder, close: closeBinder, isOpen: () => open,
    get pages() { return pages; }, have, snaps, owned,
    unlockAll() { for (const p of pages) have.add(p.i); save(); built = false; label(); },   // for testing; not bound to a key
    forget() { have.clear(); save(); built = false; label(); },
  };
}
