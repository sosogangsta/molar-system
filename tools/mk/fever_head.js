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

