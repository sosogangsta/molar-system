// review.js — the review sheet. Stages every course piece, symptom, card and creature in the real game (running in the
// little frame at the bottom right), photographs each one, and lays them out so they can be marked good or bad in one sitting.
// Pictures are kept in the browser (IndexedDB) so the sheet opens instantly next time; marks and notes are kept in localStorage.
// It plays with the game's test player, which does not save scores, journal pages or ghosts; the game's own saved keys are
// put back exactly as they were after every section anyway.
const $ = (id) => document.getElementById(id);
const frame = $('game'), statusEl = $('status'), main = $('main');
const say = (t) => { statusEl.textContent = t; };
const ch = new MessageChannel(); let wake = null; ch.port1.onmessage = () => { const w = wake; wake = null; if (w) w(); };
const tick0 = () => new Promise((r) => { wake = r; ch.port2.postMessage(0); });      // lets the page breathe between photographs, even in a background tab

// ---------- marks and notes
const MKEY = 'review_marks';
let marks = {}; try { marks = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) { marks = {}; }
const saveMarks = () => { try { localStorage.setItem(MKEY, JSON.stringify(marks)); } catch (e) { /* full or private */ } };

// ---------- the pictures, kept between visits
const db = await new Promise((res) => { const q = indexedDB.open('molar_review', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
const dbGet = (k) => new Promise((res) => { if (!db) return res(null); const q = db.transaction('shots').objectStore('shots').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
const dbPut = (k, v) => { if (db) try { db.transaction('shots', 'readwrite').objectStore('shots').put(v, k); } catch (e) { /* ignore */ } };

// ---------- the game
let W = null, m = null, pt = null;
async function boot() {
  for (let i = 0; i < 400; i++) { W = frame.contentWindow; if (W && W.__molar && W.__molar.journal && W.__molar.journal.pages.length) break; await new Promise((r) => setTimeout(r, 100)); }
  m = W && W.__molar; if (!m) throw new Error('the game did not start');
  const mod = await W.eval("import('/tools/playtest.js?v=8')");
  pt = mod.makePlayer(m, { bot: true });
}
const saved = () => { const o = {}; for (const k of Object.keys(localStorage)) if (k.startsWith('molar')) o[k] = localStorage.getItem(k); return o; };
const putBack = (o) => { for (const k of Object.keys(localStorage)) if (k.startsWith('molar')) localStorage.removeItem(k); for (const k in o) localStorage.setItem(k, o[k]); };

const cv = document.createElement('canvas'); cv.width = 640; cv.height = 400; const g2 = cv.getContext('2d');
function grab() {
  const c = m.renderer.domElement, ar = 1.6; let sw = c.width, sh = c.width / ar; if (sh > c.height) { sh = c.height; sw = sh * ar; }
  g2.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.8);
}
// look at a place from the game's own angle, from as far back as it takes, and draw one frame
function look(x, y, z, dist, pitch = 0.68) {
  const cam = m.camera, yaw = Math.PI / 4, cp = Math.cos(pitch);
  cam.position.set(x + Math.sin(yaw) * cp * dist, y + Math.sin(pitch) * dist, z + Math.cos(yaw) * cp * dist); cam.up.set(0, 1, 0); cam.lookAt(x, y, z); cam.updateMatrixWorld(true);
  m.poke();
}
function fresh(depth = 3, script = null) {
  m.G.script = script; pt.begin(); m.G.depth = depth; m.buildLevel(depth); m.fever.stopAll(); m.G.sleep = 100;
}
const alive = () => m.G.mode === 'play';

// ---------- what there is to look at
const PIECES = ['straight', 'ramp', 'steps', 'gallery', 'slalom', 'waves', 'plain', 'dunes', 'terraces', 'halfpipe', 'highroad', 'spur', 'threeway', 'gap', 'narrow', 'bowl', 'clocknest', 'ledge', 'zigzag', 'split', 'handgarden', 'stompers', 'crossing', 'icesheet', 'fishwind', 'boostjump',
  'turn', 'wireturn', 'launch', 'bed'];
const TOYS = ['wireramp', 'bumpers', 'machine', 'lanes', 'pipe', 'plinko', 'flipramp', 'funnel', 'cannon', 'seesaw', 'ferry', 'helix', 'trapdoors', 'turnstile', 'pendulums', 'wheel', 'crane', 'chompers'];
const PADS = ['free', 'still', 'chain', 'pay', 'lights'];

function shootPiece(name, args = []) {
  fresh(3, [['straight'], [name, ...args], ['straight']]);
  const c = m.course, mk = c.marks || [], k = mk.findIndex((q, i) => i > 0 && q.name === name);
  if (k < 0) throw new Error('the course would not build with this piece in it');
  const s0 = mk[k].s, s1 = k + 1 < mk.length ? mk[k + 1].s : Math.min(c.length, s0 + 50);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const pts = c.path.filter((p) => p.s >= s0 - 2 && p.s <= s1 + 2);
  const more = (c.alts || []).flatMap((a) => a.pts.filter((p) => p.s >= s0 - 2 && p.s <= s1 + 2));
  for (const p of pts.concat(more)) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const a = pts[Math.min(2, pts.length - 1)]; m.teleport(a.x, a.z); pt.go(1.6);
  const y = m.ball.p.y, ext = Math.hypot(x1 - x0, z1 - z0);
  look((x0 + x1) / 2, y - 2, (z0 + z1) / 2, Math.max(34, Math.min(140, ext * 0.85 + 20)));
  return { img: grab(), sub: Math.round((s1 - s0) / 2) + ' steps long' };
}
function shootSymptom(id) {
  if (!alive() || m.G.s > m.course.length - 90) { fresh(3); pt.go(3); }
  m.fever.stopAll(); m.G.sleep = 100; pt.go(0.4);
  const s = m.fever.force(id); pt.go(id === 'adverts' ? 4.2 : 3.4);
  const def = m.fever.defs[id], title = s && s.title ? s.title : typeof def.title === 'string' ? def.title : id;
  const out = { img: grab(), sub: (def.aura ? 'screen effect' : 'symptom') + ' · ' + String(title).toLowerCase() };
  m.fever.stopAll(); return out;
}
function shootCard(def) {
  if (!alive() || m.G.s > m.course.length - 90) { fresh(3); pt.go(3); }
  m.cards.reset(); m.G.sleep = 100;
  m.cards.give(def.key); const big = W.document.getElementById('cardBig'); if (big) big.remove();
  pt.go(3); m.fever.stopAll(); pt.go(0.3);
  look(m.ball.p.x, m.ball.p.y + 1, m.ball.p.z, 30);      // closer than you play at, so the companion can be seen
  const out = { img: grab(), sub: def.boon.toLowerCase() };
  m.cards.reset(); return out;
}
let petSpot = null;
function shootCreature(o) {
  if (!petSpot) { fresh(1, [['straight'], ['straight']]); pt.go(0.3); const sp = m.things.spawn; petSpot = { x: sp.x + 5, y: m.ball.p.y - m.ball.rad, z: sp.z }; m.teleport(sp.x - 6, sp.z); pt.go(0.2); }
  const g = m.fever.unitOf(o.node); g.scale.setScalar(6); g.position.set(petSpot.x, petSpot.y, petSpot.z); g.rotation.y = 0.6; m.scene.add(g);
  look(petSpot.x, petSpot.y + 2.6, petSpot.z, 17, 0.42);
  const img = grab(); m.scene.remove(g);
  return { img, sub: '' };
}

// ---------- the sheet
const sections = [];
function section(key, title, blurb, items, shoot) {
  const sec = document.createElement('section'); sec.innerHTML = `<h2>${title} <small></small> <button class="quiet">Shoot this section</button></h2><p>${blurb}</p><div class="grid"></div>`;
  main.appendChild(sec);
  const S = { key, title, items, shoot, sec, tiles: new Map() };
  sec.querySelector('button').addEventListener('click', () => run([S]));
  const grid = sec.querySelector('.grid');
  for (const it of items) {
    const id = key + ':' + it.id, t = document.createElement('div'); t.className = 'tile'; t.dataset.id = id;
    t.innerHTML = `<div class="empty">not photographed yet</div><div class="cap"></div><div class="sub"></div><div class="row"><button class="ok">Fine</button><button class="bad">Bad</button><input placeholder="what is wrong with it?"></div>`;
    t.querySelector('.cap').textContent = it.name;
    const mk = marks[id] || {}; if (mk.v) t.classList.add(mk.v === 'bad' ? 'isbad' : 'isok'); t.querySelector('input').value = mk.note || '';
    const set = (v) => { const cur = (marks[id] || {}).v; marks[id] = { ...(marks[id] || {}), v: cur === v ? '' : v }; t.classList.toggle('isok', marks[id].v === 'ok'); t.classList.toggle('isbad', marks[id].v === 'bad'); saveMarks(); count(S); };
    t.querySelector('.ok').addEventListener('click', () => set('ok')); t.querySelector('.bad').addEventListener('click', () => set('bad'));
    t.querySelector('input').addEventListener('input', (e) => { marks[id] = { ...(marks[id] || {}), note: e.target.value }; if (e.target.value && !marks[id].v) { marks[id].v = 'bad'; t.classList.add('isbad'); } saveMarks(); count(S); });
    grid.appendChild(t); S.tiles.set(it.id, t);
    dbGet(id).then((r) => { if (r) show(t, r); });
  }
  count(S); sections.push(S); return S;
}
function show(t, r) {
  const old = t.querySelector('img, .empty');
  if (r.err) { const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'could not stage this: ' + r.err; t.classList.add('err'); old.replaceWith(d); }
  else { const im = document.createElement('img'); im.src = r.img; im.alt = ''; old.replaceWith(im); t.classList.remove('err'); }
  if (r.sub) t.querySelector('.sub').textContent = r.sub;
}
function count(S) {
  let bad = 0, ok = 0; for (const it of S.items) { const v = (marks[S.key + ':' + it.id] || {}).v; if (v === 'bad') bad++; else if (v === 'ok') ok++; }
  S.sec.querySelector('small').textContent = `${S.items.length} things · ${ok} fine · ${bad} bad`;
}

let running = false, stop = false;
async function run(list) {
  if (running) return; running = true; stop = false; $('stop').disabled = false; $('shootAll').disabled = true;
  const keep = saved(); let n = 0; const total = list.reduce((a, S) => a + S.items.length, 0), t0 = performance.now();
  try {
    for (const S of list) {
      petSpot = null;
      for (const it of S.items) {
        if (stop) break;
        let r; try { r = S.shoot(it); } catch (e) { r = { err: e.message }; }
        show(S.tiles.get(it.id), r); dbPut(S.key + ':' + it.id, r); n++;
        say(`Photographing ${S.title.toLowerCase()} · ${n} of ${total} · ${Math.round((performance.now() - t0) / 1000)} s`);
        await tick0();
      }
      if (stop) break;
    }
  } finally {
    try { m.G.script = null; m.cards.reset(); m.fever.stopAll(); } catch (e) { /* the frame may have gone */ }
    putBack(keep); running = false; $('stop').disabled = true; $('shootAll').disabled = false;
    say(stop ? `Stopped after ${n}.` : `Done: ${n} photographed. Mark what is bad, then press "Copy my notes".`);
  }
}

// ---------- start
try {
  await boot();
  section('piece', 'Course pieces', 'Each stretch of road on its own, seen from further back than you play at. The marble has been rolling for a second and a half.', PIECES.map((p) => ({ id: p, name: p })), (it) => shootPiece(it.id));
  section('toy', 'Machines', 'The toys the marble rides, each built on its own.', TOYS.map((p) => ({ id: p, name: p })), (it) => shootPiece(it.id));
  section('pad', 'Card pads', 'A card and each of the tasks that can seal it.', PADS.map((p) => ({ id: p, name: 'card · ' + p })), (it) => shootPiece('cardpad', [it.id]));
  section('fever', 'Symptoms and screen effects', 'Each one forced on, three seconds in, from the camera you play with.', m.fever.order.map((id) => ({ id, name: id })), (it) => shootSymptom(it.id));
  section('card', 'Cards', 'Each card three seconds after picking it up, so its companion has arrived. (The card hand and other on-screen text are not in these pictures.)', m.cards.DEFS.map((d) => ({ id: d.key, name: d.title, def: d })), (it) => shootCard(it.def));
  section('creature', 'Creatures and objects', 'Every model in the menagerie, close up, the same size.', (m.things.men || []).map((o, i) => ({ id: String(i).padStart(3, '0'), name: o.short, o })), (it) => shootCreature(it.o));
  const total = sections.reduce((a, S) => a + S.items.length, 0);
  say(`${total} things to look at. "Shoot everything" takes a few minutes; pictures are kept for next time.`);
} catch (e) { say('Could not start: ' + e.message); }

$('shootAll').addEventListener('click', () => run(sections));
$('stop').addEventListener('click', () => { stop = true; });
for (const b of document.querySelectorAll('#filter button')) b.addEventListener('click', () => { document.body.classList.remove('onlybad', 'onlyun'); if (b.dataset.f) document.body.classList.add(b.dataset.f); for (const o of document.querySelectorAll('#filter button')) o.classList.toggle('on', o === b); });
main.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') { $('zoom').querySelector('img').src = e.target.src; $('zoom').classList.add('on'); } });
$('zoom').addEventListener('click', () => $('zoom').classList.remove('on'));
$('export').addEventListener('click', () => {
  const lines = [];
  for (const S of sections) { const bad = S.items.filter((it) => (marks[S.key + ':' + it.id] || {}).v === 'bad'); if (!bad.length) continue; lines.push(S.title.toUpperCase()); for (const it of bad) { const nt = (marks[S.key + ':' + it.id].note || '').trim(); lines.push('- ' + it.name + (it.name !== it.id ? ' [' + it.id + ']' : '') + (nt ? ': ' + nt : '')); } lines.push(''); }
  const text = lines.length ? 'MOLAR SYSTEM review — marked bad\n\n' + lines.join('\n') : 'Nothing is marked bad yet.';
  $('out').querySelector('textarea').value = text; $('out').classList.add('on');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => say('Notes copied. Paste them to Claude.'), () => {});
});
$('outCopy').addEventListener('click', () => { const ta = $('out').querySelector('textarea'); ta.select(); document.execCommand('copy'); say('Notes copied. Paste them to Claude.'); });
$('outClose').addEventListener('click', () => $('out').classList.remove('on'));
