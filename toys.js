// toys.js — the machine. Everything a marble can be put through: wire ramps and steel chutes, glass pipes between
// things that swallow and things that spit, cannons, rafts, see-saws, trapdoors and drawbridges, and the pinball
// furniture (bumpers, slingshots, drop targets, spinners, flippers). Most of it is built out of the same models and
// paintings as the rest of the dream; here they are given jobs.
export function buildToys(ctx) {
  const {
    THREE, scene, G, F, U, ball, A, sfx, emit, burst, popup, hint, addScore, addPickup, hurt, unitOf, machGltf,
    addCollider, removeCollider, addPlat, removePlat, groundY, things, mats, C, CS, BALL_R,
  } = ctx;
  const { rand, pick, clamp, lerp, damp, V, easeOut, easeOutBack } = ctx.h;
  const K = things.kit;
  const _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V();
  const UP = V(0, 1, 0);
  const smooth = (k) => k * k * (3 - 2 * k);
  const live = K.live, loud = K.loud;
  const face = (o, dx, dz) => { o.rotation.y = Math.atan2(-dz, dx); return o; };          // kit parts: +X is forward
  const lookY = (o, dx, dz) => { o.rotation.y = Math.atan2(dx, dz); return o; };         // menagerie: +Z is the front
  const course = () => ctx.course();

  // ============================================================ sounds
  const quiet = (o) => o && o.vol !== undefined && !(o.vol > 0.002);          // a sound too far away to hear is not a sound
  const tone = (f, o) => { if (loud() && !quiet(o)) A.tone(f, o); };
  const noise = (o) => { if (loud() && !quiet(o)) A.noise(o); };
  function zing(v) { tone(700 + v * 45 + rand(-40, 40), { type: 'triangle', dur: 0.05, vol: 0.035 }); }
  function boom() { tone(58, { dur: 0.7, vol: 0.5, slide: -30 }); noise({ dur: 0.5, vol: 0.45, freq: 220, type: 'lowpass' }); noise({ dur: 0.12, vol: 0.3, freq: 2400, q: 0.6 }); }
  function clack(v = 1) { noise({ dur: 0.05, vol: 0.2 * v, freq: 1500, q: 1.4 }); tone(210, { type: 'square', dur: 0.05, vol: 0.06 * v, slide: -80 }); }
  function pop() { tone(300, { dur: 0.14, vol: 0.22, slide: 500 }); noise({ dur: 0.06, vol: 0.2, freq: 1800, q: 0.9 }); }
  function gulp() { tone(260, { dur: 0.22, vol: 0.25, slide: -190 }); tone(120, { dur: 0.18, vol: 0.2, slide: 90, when: 0.14 }); }
  function bell(deg = 4) { tone(A.nf(deg, 1), { type: 'triangle', dur: 0.7, vol: 0.16, wet: true }); tone(A.nf(deg, 2) * 1.004, { type: 'sine', dur: 0.5, vol: 0.07, wet: true }); }
  function thwack() { noise({ dur: 0.07, vol: 0.3, freq: 900, q: 0.8 }); tone(170, { type: 'square', dur: 0.09, vol: 0.14, slide: -90 }); }
  function creak() { tone(rand(90, 130), { type: 'sawtooth', dur: 0.3, vol: 0.07, slide: 60 }); }
  function buzz() { tone(A.nf(0, 0), { type: 'square', dur: 0.12, vol: 0.07 }); tone(A.nf(4, 0), { type: 'square', dur: 0.14, vol: 0.07, when: 0.07 }); }

  // ============================================================ materials
  const fauxChrome = (tint, opts = {}) => new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(tint) } }, side: THREE.DoubleSide, ...opts,
    vertexShader: /* glsl */`varying vec3 vN, vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */`uniform vec3 tint; varying vec3 vN, vW;
      void main(){
        vec3 N = normalize(vN), Vd = normalize(cameraPosition - vW); if (dot(N, Vd) < 0.0) N = -N;
        float h = reflect(-Vd, N).y;
        vec3 col = mix(vec3(0.07, 0.02, 0.2), vec3(0.2, 0.85, 1.0), smoothstep(-0.25, 0.05, h));
        col = mix(col, vec3(1.0, 0.3, 0.7), smoothstep(0.02, 0.5, h)); col = mix(col, vec3(1.0, 0.96, 0.85), smoothstep(0.55, 0.95, h));
        gl_FragColor = vec4(col * tint, 1.0);
      }`,
  });
  const wireMat = fauxChrome(0xffffff), steelMat = fauxChrome(0xc9d4ee), brassMat = fauxChrome(0xffc871);
  const glassMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time },
    vertexShader: /* glsl */`varying vec3 vN, vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */`uniform float time; varying vec3 vN, vW;
      void main(){
        vec3 N = normalize(vN), Vd = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(N, Vd)), 2.2);
        float band = 0.5 + 0.5 * sin((vW.x + vW.y + vW.z) * 0.9 - time * 2.2);
        vec3 col = mix(vec3(0.25, 0.9, 1.0), vec3(1.0, 0.5, 0.85), band);
        gl_FragColor = vec4(col * (0.45 + rim * 1.3), 0.08 + rim * 0.6);
      }`,
  });
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });
  const slabMat = std(0xf2e6c8), woodMat = std(0x9a6a3f, { roughness: 0.6 }), redMat = std(0xd9382f), inkMat = std(0x2b2748), pinkMat = std(0xf7a8bc), tealMat = std(0x2fa5a0);
  const lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 0.7) }), lampOff = new THREE.MeshBasicMaterial({ color: 0x3a2a5a });
  const box1 = new THREE.BoxGeometry(1, 1, 1), cyl1 = new THREE.CylinderGeometry(1, 1, 1, 14), sph1 = new THREE.SphereGeometry(1, 14, 10);
  const torus1 = new THREE.TorusGeometry(1, 0.075, 6, 18);

  // ============================================================ the kit modelled in Blender (assets/models/machine.glb)
  const kitRoot = machGltf ? machGltf.scene : null;
  if (kitRoot) kitRoot.traverse((o) => {
    if (!o.isMesh) return; const m = o.material; if (m.userData.odd) return; m.userData.odd = true;
    if (/steel/.test(m.name)) { m.metalness = 1; m.roughness = 0.3; } else if (/gold/.test(m.name)) { m.metalness = 1; m.roughness = 0.24; } else m.roughness = Math.min(m.roughness, 0.4);
  });
  // an assembly: { g, ok, part(name) }. If the kit (or a part) is missing you get empty groups, so nothing falls over.
  function asm(name) {
    const src = kitRoot && kitRoot.getObjectByName('mach_' + name);
    const g = src ? src.clone(true) : new THREE.Group(); g.position.set(0, 0, 0);
    const parts = {};
    // a part with several materials loads as a group with numbered meshes inside it: the group is the part
    g.traverse((o) => { const pre = 'mach_' + name + '_'; if (o === g || !o.name.startsWith(pre)) return; const key = o.name.slice(pre.length).replace(/_\d+$/, ''); if (!parts[key]) parts[key] = o; });
    return { g, ok: !!src, part(n) { if (!parts[n]) { parts[n] = new THREE.Group(); g.add(parts[n]); } return parts[n]; }, has: (n) => !!parts[n] };
  }
  const mesh = (geo, mat, sx, sy, sz, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; };

  // ---------- the menagerie, by what a thing could do for a living
  const men = things.men || [];
  function menPick(words) {
    const list = men.filter((m) => words.some((w) => m.title.includes(w)));
    return list.length ? pick(list) : men.length ? pick(men) : null;
  }
  function menMake(words, size) { const o = menPick(words); if (!o) return { g: new THREE.Group(), short: 'THING' }; const g = unitOf(o.node); g.scale.setScalar(size); return { g, short: o.short }; }
  const EATERS = ['TOILET', 'TUNNEL', 'WHALE', 'TELEVISION', 'SOFA', 'WARDROBE', 'HANDBAG', 'BOOT WITH', 'FROG', 'HAMBURGER', 'CUBE EATING', 'WELL', 'BATHTUB', 'BIRDHOUSE', 'CHIMNEY'];
  const SPITTERS = ['SINK', 'MEGAPHONE', 'GRAMOPHONE', 'TEAPOT', 'PIG WITH', 'TAP POURING', 'VOLCANO', 'KITE', 'TEACUP', 'TELEPHONE', 'TRUMPET', 'ELEPHANT'];
  // a few airbrushed finishes for the tall things, kept between courses
  const towerTex = [];
  function towerSkin() {
    if (towerTex.length >= 5 || !things.draw || !things.draw.swatch) return Promise.resolve(towerTex.length ? pick(towerTex) : null);
    return things.loadTex(things.url('swatch', things.draw.swatch().f), { repeat: true, mirror: true, aniso: true }).then((tex) => { if (tex) { tex.repeat.set(3, 2); towerTex.push(tex); } return tex; });
  }
  const TOWERS = ['LIGHTHOUSE', 'TOWER', 'GIRAFFE', 'SPIRAL STAIR', 'TREE THAT', 'PALM TREE', 'CORKSCREW', 'CACTUS', 'COAT RACK', 'COLUMN'];
  const VEHICLES = ['ON WHEELS', 'TOY TRAIN', 'CAR WITH', 'ROLLER SKATE', 'BICYCLE', 'STEAMSHIP', 'SHOE BOAT', 'WIND-UP MOUSE', 'SNAIL', 'TURTLE'];
  const HEAVY = ['ELEPHANT', 'PIANO', 'SLEEPING MOONS', 'ROCK WITH', 'BELL', 'ANCHOR', 'DIE WITH', 'SPHERE COVERED', 'SNOWMAN', 'PYRAMID', 'ICEBERG', 'CUBE'];
  const ROUND = ['SPHERE', 'SNOWMAN', 'DIE WITH', 'DONUT', 'EGG WITH', 'WATERMELON', 'PEAR', 'CUPCAKE', 'ORB'];
  const BUMPY = ['MUSHROOM', 'DRUM', 'DIE WITH', 'PAWN', 'NESTING DOLL', 'CUPCAKE', 'EGG WITH', 'TEDDY', 'JACK-IN', 'CAT LOAF', 'TURTLE', 'DONUT', 'SNOWMAN', 'TOP HAT', 'THUMB', 'KNEE', 'ACORN', 'CAKE', 'HAMBURGER', 'TEACUP'];

  // ============================================================ tracks: a line through the air, and the frame that travels along it
  function makeTrack(pts, mode = 'up', step = 0.5) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), false, 'centripetal');
    const len0 = curve.getLength(), n = Math.max(2, Math.ceil(len0 / step)); curve.arcLengthDivisions = Math.max(200, n * 3); curve.updateArcLengths();
    const P = curve.getSpacedPoints(n), T = [], S = [], Uv = [];
    for (let i = 0; i <= n; i++) T.push(P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
    let up = UP.clone().addScaledVector(T[0], -UP.dot(T[0])).normalize(), side = T[0].clone().cross(up).normalize();
    for (let i = 0; i <= n; i++) {
      if (mode === 'pt') {           // carried along without twisting: what a loop needs
        if (i > 0) { _q.setFromUnitVectors(T[i - 1], T[i]); up.applyQuaternion(_q); }
        up.addScaledVector(T[i], -up.dot(T[i])).normalize(); side = T[i].clone().cross(up).normalize();
      } else {                       // always the right way up: what everything else needs
        const s2 = T[i].clone().cross(UP); if (s2.lengthSq() > 0.02) side = s2.normalize();
        up = side.clone().cross(T[i]).normalize();
      }
      Uv.push(up.clone()); S.push(side.clone());
    }
    let len = 0; for (let i = 0; i < n; i++) len += P[i].distanceTo(P[i + 1]);
    return {
      P, T, S, U: Uv, n, len,
      at(s, p, t) { const f = clamp(s / len, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i; if (p) p.lerpVectors(P[i], P[i + 1], k); if (t) t.lerpVectors(T[i], T[i + 1], k).normalize(); return i; },
    };
  }
  // push one or more outlines along a track
  function sweep(tr, profiles, closed = true) {
    const pos = [], idx = []; let base = 0; const rows = tr.n + 1;
    for (const prof of profiles) {
      const m = prof.length;
      for (let i = 0; i < rows; i++) { const p = tr.P[i], s = tr.S[i], u = tr.U[i]; for (let j = 0; j < m; j++) { const a = prof[j][0], b = prof[j][1]; pos.push(p.x + s.x * a + u.x * b, p.y + s.y * a + u.y * b, p.z + s.z * a + u.z * b); } }
      const mm = closed ? m : m - 1;
      for (let r = 0; r < rows - 1; r++) for (let j = 0; j < mm; j++) { const a = base + r * m + j, b = base + r * m + ((j + 1) % m), c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
      base += rows * m;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const ring = (cx, cy, r, seg = 6) => { const o = []; for (let j = 0; j < seg; j++) { const a = (j / seg) * 6.2832; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
  function instances(geo, mat, list) {       // list of { p, s (side), u, t, sx, sy, sz }
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; im.frustumCulled = false;
    list.forEach((o, k) => { _m.makeBasis(o.s, o.u, o.t); _m.scale(_s.set(o.sx, o.sy, o.sz)); _m.setPosition(o.p); im.setMatrixAt(k, _m); });
    return im;
  }
  // stilts under a track, down to the floor if there is one
  function stilts(tr, every = 9, dropFrom = 1.5) {
    const list = [];
    for (let d = every * 0.5; d < tr.len - 2; d += every) {
      const i = tr.at(d); if (tr.U[i].y < 0.5) continue;
      const p = tr.P[i], top = p.y - dropFrom, gy = groundY(p.x, p.z), bot = gy > -1e8 && gy < top - 0.5 ? gy : gy > -1e8 ? null : top - 13;
      if (bot === null) continue;
      list.push({ p: V(p.x, (top + bot) / 2, p.z), s: V(1, 0, 0), u: UP, t: V(0, 0, 1), sx: 0.2, sy: top - bot, sz: 0.2 });
    }
    return list.length ? instances(box1, mats.post, list) : null;
  }
  // a pinball wire ramp: two wires to roll on, two to keep you in, ribs to hold it together
  function wireTrack(tr, group) {
    const g = sweep(tr, [ring(-0.82, -1.08, 0.12), ring(0.82, -1.08, 0.12), ring(-1.5, -0.12, 0.09), ring(1.5, -0.12, 0.09)]);
    group.add(new THREE.Mesh(g, wireMat));
    const ribs = [];
    for (let d = 0.6; d < tr.len; d += 2.6) {
      const i = tr.at(d), p = tr.P[i], s = tr.S[i], u = tr.U[i], t = tr.T[i];
      ribs.push({ p: p.clone().addScaledVector(u, -1.2), s, u, t, sx: 1.9, sy: 0.11, sz: 0.11 });
      for (const sd of [-1, 1]) {
        const a = p.clone().addScaledVector(s, sd * 0.9).addScaledVector(u, -1.2), b = p.clone().addScaledVector(s, sd * 1.5).addScaledVector(u, -0.12), dir = b.clone().sub(a);
        const L = dir.length(); dir.normalize(); const sideV = t.clone().cross(dir).normalize();
        ribs.push({ p: a.add(b).multiplyScalar(0.5), s: sideV, u: dir, t, sx: 0.11, sy: L, sz: 0.11 });
      }
    }
    group.add(instances(box1, mats.rail, ribs));
    const st = stilts(tr); if (st) group.add(st);
    return [g];
  }
  // a brushed steel gutter
  function chuteTrack(tr, group) {
    const arc = []; for (let j = 0; j <= 10; j++) { const a = Math.PI * (1.08 + 0.84 * (j / 10)); arc.push([Math.cos(a) * 1.62, Math.sin(a) * 1.62]); }
    const g = sweep(tr, [arc], false), g2 = sweep(tr, [ring(arc[0][0], arc[0][1], 0.13), ring(arc[10][0], arc[10][1], 0.13)]);
    group.add(new THREE.Mesh(g, steelMat), new THREE.Mesh(g2, wireMat));
    const st = stilts(tr, 8, 1.7); if (st) group.add(st);
    return [g, g2];
  }
  // a glass pipe with chrome collars
  function pipeTrack(tr, group, from = 0, to = 1e9) {
    const g = sweep(tr, [ring(0, 0, 1.74, 12)]); const m = new THREE.Mesh(g, glassMat); m.renderOrder = 5; group.add(m);
    const cols = [];
    for (let d = Math.max(1.5, from); d < Math.min(tr.len - 1, to); d += 4.5) { const i = tr.at(d); cols.push({ p: tr.P[i], s: tr.S[i], u: tr.U[i], t: tr.T[i], sx: 1.84, sy: 1.84, sz: 2.2 }); }
    group.add(instances(torus1, mats.rail, cols));
    const st = stilts(tr, 11, 1.9); if (st) group.add(st);
    return [g];
  }

  // ============================================================ rides: for a moment, something else is driving
  const combo = { n: 0, t: 0 };
  function startRide(r) {
    ball.ride = r; ball.plat = null; r.phase = 'in'; r.t = 0; if (G.talk) G.talk('ride', 0.4); r.from.copy(ball.p); r.s = 0; r.zingT = 0;
    const along = ball.v.x * r.T0.x + ball.v.y * r.T0.y + ball.v.z * r.T0.z;
    r.speed = clamp(Math.max(r.launch, along), r.vmin, r.vmax);
    if (r.onIn) r.onIn();
  }
  function fire(r) { r.phase = 'run'; r.t = 0; if (r.onFire) r.onFire(); }
  function release(r, vel) {
    ball.v.copy(vel); ball.ride = null; ball.vis = 1; ball.airT = 0.3; ball.grounded = false; ball.lastY = ball.p.y; r.cool = 1.4;
    if (r.onOut) r.onOut();
    if (G.mode === 'play' && r.score) {
      combo.n = combo.t > 0 ? Math.min(6, combo.n + 1) : 1; combo.t = 10;
      _a.copy(ball.p).setY(ball.p.y + 2.6); popup((r.label || 'RAMP') + (combo.n > 1 ? ' ×' + combo.n : '') + ' +' + addScore(r.score * combo.n), _a, 'gold');
      G.pulse = Math.max(G.pulse, 0.3);
    }
  }
  // called instead of the physics while the marble is on a ride
  function ride(dt) {
    const r = ball.ride; if (!r) return;
    ball.grounded = false; ball.airT = 1; ball.coyote = 0; ball.landed = 0; ball.stun = 0;
    if (r.phase === 'in') {
      r.t += dt; const k = clamp(r.t / r.inT, 0, 1), e = smooth(k);
      ball.p.lerpVectors(r.from, r.start, e); ball.v.copy(r.T0).multiplyScalar(3);
      if (r.swallow) ball.vis = 1 - e;
      if (k >= 1) { if (r.hold > 0) { r.phase = 'hold'; r.t = 0; } else fire(r); }
    } else if (r.phase === 'hold') {
      r.t += dt; if (r.onHold) r.onHold(clamp(r.t / r.hold, 0, 1)); if (r.onHold2) r.onHold2();
      ball.p.copy(r.start); ball.v.set(0, 0, 0);
      if (r.t >= r.hold) fire(r);
    } else if (r.shot) {              // thrown: a plain parabola, so it always lands where it was aimed
      const sh = r.shot; r.t += dt; const t = Math.min(r.t, sh.T);
      ball.p.set(sh.p0.x + sh.v0.x * t, sh.p0.y + sh.v0.y * t - 0.5 * sh.g * t * t, sh.p0.z + sh.v0.z * t);
      ball.v.set(sh.v0.x, sh.v0.y - sh.g * t, sh.v0.z);
      ball.vis = r.swallow ? clamp((t * ball.v.length() - 3) / 2, 0, 1) : 1;
      if (Math.random() < 0.6) emit(ball.p, rand(-1, 1), rand(-1, 1), rand(-1, 1), C.GOLD, 0.35, 0.45);
      if (r.t >= sh.T) { _a.copy(ball.v); _a.y = Math.max(_a.y, -9); const hl = Math.hypot(_a.x, _a.z); if (hl > 13) { _a.x *= 13 / hl; _a.z *= 13 / hl; } release(r, _a); }
    } else {
      const tr = r.track; tr.at(r.s, null, _b);
      r.speed = clamp(r.speed - r.grav * _b.y * dt, r.vmin, r.vmax); r.s += r.speed * dt;
      if (r.s >= tr.len) { tr.at(tr.len, ball.p, _b); _a.copy(_b).multiplyScalar(r.out || clamp(r.speed, 9, 16)); release(r, _a); return; }
      tr.at(r.s, ball.p, _b); ball.v.copy(_b).multiplyScalar(r.speed);
      ball.vis = !r.hide0 && !r.hide1 ? 1 : r.s < r.hide0 ? 0 : r.s > tr.len - r.hide1 ? clamp((tr.len - r.hide1 * 0.5 - r.s) / (r.hide1 * 0.5), 0, 1) : clamp((r.s - r.hide0) / 1.2, 0, 1);
      if (r.onRun) r.onRun(r.s, tr.len - r.s);
      r.zingT -= dt; if (r.zingT <= 0) { r.zingT = 1.4 / Math.max(6, r.speed); zing(r.speed); }
      if (r.kind !== 'pipe' && Math.random() < 0.5) { _a.copy(ball.p); _a.y -= 1.1; emit(_a, rand(-2, 2), rand(0, 2), rand(-2, 2), r.kind === 'chute' ? C.WHITE : C.GOLD, 0.25, 0.3); }
    }
    ball.lastY = ball.p.y;
  }
  function tick(dt) { if (combo.t > 0) combo.t -= dt; }

  // gold teeth strung along a track or an arc, at marble height
  function stringTeeth(n, posAt, a = 0.14, b = 0.86) {
    for (let i = 0; i < n; i++) { const u = n === 1 ? 0.5 : a + (b - a) * (i / (n - 1)); posAt(u, _a); const k = addPickup(_a.x, _a.z, true); k.base = _a.y - 0.9; k.alt = 0; k.y = k.base + 0.15; }
  }

  const signals = {};            // name → [fn]: one toy telling another to go
  const when = (name, fn) => { (signals[name] = signals[name] || []).push(fn); };
  const signal = (name) => { for (const fn of signals[name] || []) fn(); };

  // ============================================================ what the course can ask for
  const makers = {
    // ---------- a ride: { kind: wire|chute|pipe|shot, pts: [[x, y, z]…], frames, launch, vmin, vmax, grav, out, inT, hold, skin, teeth, label, score }
    ride(e) {
      const group = new THREE.Group(); K.level.add(group);
      const geos = [];
      const r = {
        kind: e.kind || 'wire', track: null, shot: null, phase: '', t: 0, s: 0, speed: 0, cool: 0, zingT: 0,
        launch: e.launch || 16, vmin: e.vmin || 9, vmax: e.vmax || 26, grav: e.grav === undefined ? 30 : e.grav, out: e.out || 0,
        inT: e.inT || 0.14, hold: e.hold || 0, swallow: !!e.swallow, hide0: e.hide0 || 0, hide1: e.hide1 || 0,
        label: e.label, score: e.score === undefined ? 50 : e.score,
        from: V(), start: V(), T0: V(1, 0, 0), mouth: V(e.pts[0][0], e.pts[0][1], e.pts[0][2]), mouthR: e.mouthR || 2.7,
      };
      if (e.mouth) r.mouth.set(e.mouth[0], e.mouth[1], e.mouth[2]);
      const upd = [];
      if (r.kind === 'shot') {
        const p0 = V(e.pts[0][0], e.pts[0][1], e.pts[0][2]), p1 = V(e.to[0], e.to[1], e.to[2]), T = e.T || 1.5, g = 34;
        r.shot = { p0, T, g, v0: V((p1.x - p0.x) / T, (p1.y - p0.y) / T + 0.5 * g * T, (p1.z - p0.z) / T) };
        r.start.copy(p0); r.T0.copy(r.shot.v0).normalize();
        if (e.teeth) stringTeeth(e.teeth, (u, o) => { const t = u * T; o.set(p0.x + r.shot.v0.x * t, p0.y + r.shot.v0.y * t - 0.5 * g * t * t, p0.z + r.shot.v0.z * t); }, 0.22, 0.86);
      } else {
        const tr = (r.track = makeTrack(e.pts, e.frames || 'up'));
        r.start.copy(tr.P[0]); r.T0.copy(tr.T[0]);
        if (r.kind !== 'lane') geos.push(...(r.kind === 'chute' ? chuteTrack(tr, group) : r.kind === 'pipe' ? pipeTrack(tr, group, r.hide0, tr.len - r.hide1) : wireTrack(tr, group)));
        if (e.teeth) stringTeeth(e.teeth, (u, o) => tr.at(u * tr.len, o));
      }
      const skin = SKINS[e.skin]; if (skin) skin(e, r, group, upd);
      return {
        update(dt) {
          for (const f of upd) f(dt);
          if (r.cool > 0) r.cool -= dt;
          else if (!ball.ride && live()) {
            const dx = ball.p.x - r.mouth.x, dz = ball.p.z - r.mouth.z;
            if (dx * dx + dz * dz < r.mouthR * r.mouthR && Math.abs(ball.p.y - r.mouth.y) < 2.8) startRide(r);
          }
        },
        kill() { for (const g of geos) g.dispose(); if (r.own) for (const o of r.own) o.dispose(); if (ball.ride === r) ball.ride = null; },
      };
    },

    // a tooth hanging in the air, or lying on something that moves
    atooth(e) { const k = addPickup(e.px, e.pz, !!e.gold); k.base = e.py; k.alt = 0; k.y = k.base + 0.15; },

    // ---------- a raft on rails: it leaves when you are aboard
    ferry(e, y) {
      const y0 = e.y0, y1 = e.y1, hx = e.hx || 3.5, hz = e.hz || 3;
      const P = addPlat({ x: e.x, y: y0, z: e.z, dx: e.dx, dz: e.dz, hx, hz, th: 0.7, fence: true, gap: -1 });
      const g = new THREE.Group(); K.level.add(g); face(g, e.dx, e.dz);
      const tray = asm('tray');
      if (tray.ok) { tray.g.scale.set(hx / 3.5, 1, hz / 3); g.add(tray.g); }
      else g.add(mesh(box1, slabMat, hx * 2, 0.4, hz * 2, 0, -0.2, 0), mesh(box1, brassMat, hx * 2, 0.3, 0.2, 0, 0.15, hz - 0.1), mesh(box1, brassMat, hx * 2, 0.3, 0.2, 0, 0.15, -hz + 0.1));
      // something to pull it: small, and alongside — never out in front, where it ended up parked in the road at the far dock
      const tug = menMake(VEHICLES, 2.3); lookY(tug.g, e.dx, e.dz); K.level.add(tug.g);
      // the rails it runs on
      const L = Math.hypot(e.tx - e.x, e.tz - e.z), ext = hx + 6;
      const tr = makeTrack([[e.x - e.dx * hx, y0 - 1.9, e.z - e.dz * hx], [e.x, y0 - 1.9, e.z], [e.tx, y1 - 1.9, e.tz], [e.tx + e.dx * ext, y1 - 1.9, e.tz + e.dz * ext]], 'up', 1);
      const rg = sweep(tr, [ring(-hz * 0.62, 0, 0.14), ring(hz * 0.62, 0, 0.14)]); K.level.add(new THREE.Mesh(rg, wireMat));
      const ties = []; for (let d = 1; d < tr.len; d += 3) { const i = tr.at(d); ties.push({ p: tr.P[i].clone().addScaledVector(tr.U[i], -0.15), s: tr.S[i], u: tr.U[i], t: tr.T[i], sx: hz * 1.5, sy: 0.12, sz: 0.3 }); }
      K.level.add(instances(box1, mats.rail, ties));
      let state = 'dock0', u = 0, wait = 0, tk = 0;
      if (e.gate) course().gates[e.gate] = () => state === 'dock0' || ball.plat === P;
      return {
        update(dt) {
          P.on = Math.max(0, P.on - dt); const aboard = P.on > 0 && !ball.gone;
          const ox = P.x, oy = P.y, oz = P.z;
          if (state === 'dock0') { P.gap = -1; P.hold = false; if (aboard) { wait += dt; if (wait > 0.3) { state = 'go'; bell(2); } } else wait = 0; }
          else if (state === 'go') {
            P.gap = 0; P.hold = true; u = Math.min(1, u + (dt * (e.speed || 9)) / L);
            tk -= dt; if (tk <= 0) { tk = 0.16; clack(K.vol(P.x, P.z, 40) * 0.6); }
            if (ball.gone) state = 'back'; else if (u >= 1) { state = 'dock1'; wait = 0; bell(4); if (G.mode === 'play') { _a.set(P.x, P.y + 3, P.z); popup('ALL ASHORE +' + addScore(40), _a, 'teal'); } }
          } else if (state === 'dock1') { P.gap = 1; P.hold = false; if (!aboard) { wait += dt; if (wait > 1.1 || ball.gone) state = 'back'; } else wait = 0; }
          else { P.gap = 0; P.hold = false; u = Math.max(0, u - (dt * 16) / L); if (u <= 0) { state = 'dock0'; wait = 0; } }
          const k = smooth(u);
          P.x = lerp(e.x, e.tx, k); P.z = lerp(e.z, e.tz, k); P.y = lerp(y0, y1, k);
          if (dt > 1e-5) { P.vx = (P.x - ox) / dt; P.vy = (P.y - oy) / dt; P.vz = (P.z - oz) / dt; }
          g.position.set(P.x, P.y, P.z);
          tug.g.position.set(P.x + e.dx * (hx - 1.4) - e.dz * (hz + 1.5), P.y - 1.2 + Math.abs(Math.sin(G.time * 9)) * (state === 'go' || state === 'back' ? 0.18 : 0), P.z + e.dz * (hx - 1.4) + e.dx * (hz + 1.5));
        },
        kill() { removePlat(P); rg.dispose(); },
      };
    },

    // ---------- a see-saw: your weight is the mechanism
    seesaw(e) {
      const hx = e.hx || 6, hz = e.hz || 1.9, a0 = e.a0 || 0.2, a1 = e.a1 || 0.4;
      const P = addPlat({ x: e.x, y: e.py, z: e.z, dx: e.dx, dz: e.dz, hx, hz, th: 0.4, sl: Math.tan(a0), fence: !!e.fence, gap: 2 });
      const s = asm('seesaw'); face(s.g, e.dx, e.dz); s.g.position.set(e.x, e.py - 1.75, e.z); K.level.add(s.g);
      const plank = s.part('plank');
      if (!s.ok) { plank.position.y = 1.6; plank.add(mesh(box1, slabMat, hx * 2, 0.3, hz * 2, 0, 0, 0)); s.g.add(mesh(cyl1, pinkMat, 1.1, 1.6, 1.1, 0, 0.8, 0)); }
      else plank.scale.set(hx / 6, 1, hz / 1.9);
      let th = -a0, w = 0, was = 0;
      return {
        update(dt) {
          P.on = Math.max(0, P.on - dt);
          let torque = -7;
          if (P.on > 0 && !ball.gone) { const lx = (ball.p.x - P.x) * P.dx + (ball.p.z - P.z) * P.dz; torque = (lx / hx) * 26; }
          w += (torque - 3.2 * w) * dt; th += w * dt;
          if (th < -a0) { th = -a0; if (w < -0.6) clack(K.vol(e.x, e.z)); w = 0; } else if (th > a1) { th = a1; if (w > 0.6) { clack(K.vol(e.x, e.z)); K.thump(K.vol(e.x, e.z) * 0.6); } w = 0; }
          if (Math.abs(w) > 0.5 && was <= 0.5) creak(); was = Math.abs(w);
          P.sl = -Math.tan(th); P.w = -w / (Math.cos(th) * Math.cos(th));
          plank.rotation.z = -th;
        },
        kill() { removePlat(P); },
      };
    },

    // ---------- a floor that lets go of you
    trapdoor(e) {
      const hx = e.hx || 2, hz = e.hz || 6;
      const P = addPlat({ x: e.x, y: e.py, z: e.z, dx: e.dx, dz: e.dz, hx, hz, th: 0.5 });
      const g = new THREE.Group(); face(g, e.dx, e.dz); g.position.set(e.x - e.dx * hx, e.py, e.z - e.dz * hx); K.level.add(g);        // hinged at its near edge
      const leaf = new THREE.Group(); g.add(leaf);
      leaf.add(mesh(box1, e.alt ? pinkMat : slabMat, hx * 2 - 0.16, 0.36, hz * 2 - 0.16, hx, -0.18, 0), mesh(box1, inkMat, hx * 2 - 0.9, 0.38, hz * 2 - 0.9, hx, -0.18, 0), mesh(box1, brassMat, 0.3, 0.44, hz * 2, 0.15, -0.18, 0));
      let state = 0, t = 0, ang = 0;
      return {
        update(dt) {
          P.on = Math.max(0, P.on - dt);
          if (state === 0) { if (P.on > 0) { state = 1; t = 0; creak(); } }
          else if (state === 1) { t += dt; leaf.position.y = Math.sin(t * 60) * 0.05; if (t > (e.delay || 0.42)) { state = 2; t = 0; P.off = true; clack(K.vol(e.x, e.z)); leaf.position.y = 0; } }
          else if (state === 2) { t += dt; ang = Math.min(1.45, ang + dt * (2 + t * 14)); if (t > 3.2 || ball.gone) { state = 3; t = 0; } }
          else { ang = Math.max(0, ang - dt * 3); if (ang <= 0) { state = 0; P.off = false; } }
          leaf.rotation.z = -ang;
        },
        kill() { removePlat(P); },
      };
    },

    // ---------- a drawbridge: down when something tells it to be
    bridge(e) {
      const len = e.len || 8, hz = e.hz || 2.3;
      const P = addPlat({ x: e.x + e.dx * len / 2, y: e.py, z: e.z + e.dz * len / 2, dx: e.dx, dz: e.dz, hx: len / 2, hz, th: 0.4, off: true, fence: true, gap: 2 });
      const b = asm('bridge'); face(b.g, e.dx, e.dz); b.g.position.set(e.x, e.py, e.z); K.level.add(b.g);
      const leaf = b.part('body');
      if (!b.ok) leaf.add(mesh(box1, woodMat, len, 0.35, hz * 2, len / 2, -0.175, 0)); else leaf.scale.set(len / 8, 1, (hz * 2) / 4.6);
      const wall = [-1, 0, 1].map((q) => addCollider({ x: e.x + e.dx * 0.6 - e.dz * q * hz * 0.66, z: e.z + e.dz * 0.6 + e.dx * q * hz * 0.66, r: 1.25, top: e.py + 6, e: 0.3 }));
      let down = false, k = 0, vk = 0;
      when(e.name, () => { if (!down) { down = true; creak(); } });
      if (e.gate) course().gates[e.gate] = () => k >= 1;
      return {
        update(dt) {
          if (down && k < 1) { vk += dt * 5; k = Math.min(1, k + vk * dt); if (k >= 1) { P.off = false; for (const c of wall) c.off = true; K.thud(K.vol(P.x, P.z, 50)); _a.set(P.x, e.py + 0.3, P.z); burst(_a, 16, 8, C.WHITE, 0.4, 0.5); G.shake = Math.max(G.shake, 0.3 * K.vol(P.x, P.z, 40)); } }
          leaf.rotation.z = (1 - k) * 1.5;
        },
        kill() { removePlat(P); for (const c of wall) removeCollider(c); },
      };
    },

    // ---------- a big red button
    button(e, y) {
      const b = asm('button'); b.g.position.set(e.x, y, e.z); K.level.add(b.g); const cap = b.part('cap');
      if (!b.ok) { b.g.add(mesh(cyl1, inkMat, 1.9, 0.45, 1.9, 0, 0.22, 0)); cap.position.y = 0.45; cap.add(mesh(sph1, redMat, 1.5, 0.75, 1.5, 0, 0, 0)); }
      const y0 = cap.position.y; let pressed = false, t = 0;
      return {
        update(dt) {
          t += dt;
          if (!pressed && live() && K.near(e.x, e.z, e.r || 2.4) && Math.abs(K.foot() - y) < 2.2) { pressed = true; thwack(); bell(0); signal(e.signal); _a.set(e.x, y + 1.5, e.z); burst(_a, 14, 8, C.RED, 0.4, 0.5); if (G.mode === 'play') popup('CLICK', _a, 'teal'); }
          cap.position.y = lerp(cap.position.y, pressed ? y0 - 0.34 : y0 + Math.sin(t * 4) * 0.04, damp(18, dt));
        },
      };
    },
  };

  // ============================================================ what stands at either end of a ride
  const SKINS = {
    // something that eats marbles at one end of a pipe, something that spits them out at the other
    pipe(e, r, group, upd) {
      const tr = r.track, d0 = tr.T[0], d1 = tr.T[tr.n];
      const eat = menMake(EATERS, 7.2), spit = menMake(SPITTERS, 6.4);
      eat.g.position.set(tr.P[0].x + d0.x * 2.2, e.y0, tr.P[0].z + d0.z * 2.2); lookY(eat.g, -d0.x, -d0.z);
      const pe = tr.P[tr.n]; spit.g.position.set(pe.x - d1.x * 2.4, e.y1, pe.z - d1.z * 2.4); lookY(spit.g, d1.x, d1.z);
      K.level.add(eat.g, spit.g);
      for (const [o, a] of [[tr.P[0].clone().addScaledVector(d0, 4.4), d0], [pe.clone().addScaledVector(d1, -4.6), d1]]) { const m = asm('pipemouth'); if (m.ok) { m.g.position.copy(o); m.g.quaternion.setFromUnitVectors(_a.set(1, 0, 0), a); group.add(m.g); } }
      let sq0 = 0, sq1 = 0, spat = false;
      r.label = eat.short.split(' ')[0] + ' → ' + spit.short.split(' ')[0];
      r.onIn = () => { sq0 = 1; gulp(); spat = false; if (G.mode === 'play') { _a.copy(ball.p).setY(ball.p.y + 3); popup('SWALLOWED', _a, 'teal'); } };
      r.onRun = (s, left) => { if (!spat && left < 3.4) { spat = true; sq1 = 1; pop(); } };
      r.onOut = () => { burst(ball.p, 14, 9, C.TEAL, 0.4, 0.5); };
      upd.push((dt) => {
        sq0 = Math.max(0, sq0 - dt * 2.2); sq1 = Math.max(0, sq1 - dt * 2.6);
        const a = Math.sin(sq0 * 9) * sq0 * 0.22, b = Math.sin(sq1 * 9) * sq1 * 0.25;
        eat.g.scale.set(7.2 * (1 + a), 7.2 * (1 - a), 7.2 * (1 + a)); spit.g.scale.set(6.4 * (1 - b), 6.4 * (1 + b), 6.4 * (1 - b));
      });
    },
    // a cannon with lips
    cannon(e, r, group, upd) {
      const cn = asm('cannon'), v0 = r.shot.v0, hl = Math.hypot(v0.x, v0.z), dx = v0.x / hl, dz = v0.z / hl, el = Math.atan2(v0.y, hl);
      const barrel = cn.part('barrel');
      if (!cn.ok) { barrel.position.y = 2.4; const b = mesh(new THREE.CylinderGeometry(2.2, 1.9, 7.8, 14, 1, true), std(0x8d6cc9, { side: THREE.DoubleSide }), 1, 1, 1, 2.1, 0, 0); b.rotation.z = -Math.PI / 2; barrel.add(b); cn.g.add(mesh(box1, tealMat, 3, 2.2, 3.4, 0, 1.1, 0)); }
      face(cn.g, dx, dz); cn.g.position.set(e.cx, e.cy, e.cz); group.add(cn.g);
      r.shot.p0.set(e.cx, e.cy + 2.4, e.cz); r.start.copy(r.shot.p0);
      // re-aim through the trunnion
      const T = r.shot.T, p1 = V(e.to[0], e.to[1], e.to[2]); v0.set((p1.x - e.cx) / T, (p1.y - (e.cy + 2.4)) / T + 0.5 * r.shot.g * T, (p1.z - e.cz) / T);
      r.T0.copy(v0).normalize(); r.swallow = true; r.label = 'CANNON'; r.score = r.score || 100;
      let aim = 0, kick = 0, fuse = 0;
      r.onIn = () => { gulp(); fuse = 1; };
      r.onHold = (k) => { aim = smooth(clamp(k / 0.7, 0, 1)); if (Math.random() < 0.5) { _a.set(e.cx - dx * 2, e.cy + 3.6, e.cz - dz * 2); emit(_a, rand(-2, 2), rand(2, 5), rand(-2, 2), C.GOLD, 0.3, 0.3); } if (k > 0.2 && fuse > 0) { fuse = 0; tone(1400, { type: 'sawtooth', dur: 0.5, vol: 0.05, slide: 900 }); } };
      r.onFire = () => { kick = 1; boom(); G.shake = Math.max(G.shake, 0.75); G.pulse = Math.max(G.pulse, 0.6); _a.copy(r.shot.p0).addScaledVector(r.T0, 6); burst(_a, 34, 13, C.WHITE, 0.6, 0.8, 8); burst(_a, 16, 16, C.GOLD, 0.5, 0.5, 8); };
      upd.push((dt) => {
        kick = Math.max(0, kick - dt * 3); if (!ball.ride || ball.ride !== r) aim = Math.max(0, aim - dt * 0.7);
        barrel.rotation.z = Math.atan2(v0.y, Math.hypot(v0.x, v0.z)) * aim; barrel.scale.set(1 - kick * 0.16, 1 + kick * 0.12, 1 + kick * 0.12);
        cn.g.position.set(e.cx - dx * kick * 0.9, e.cy, e.cz - dz * kick * 0.9);
      });
      void el;
    },
    // the wire starts with a steel scoop on the floor
    ramp(e, r, group) {
      const m = asm('rampmouth'); if (!m.ok) return;
      const t = r.track.T[0]; face(m.g, t.x, t.z); m.g.position.set(r.start.x - t.x * 1.2, e.y0, r.start.z - t.z * 1.2); m.g.scale.set(0.6, 0.55, 0.8); group.add(m.g);
    },
    // a tall thing to spiral down around
    // A turned column in somebody's airbrush, slim enough that the track never touches it, with the odd thing itself sat on top.
    tower(e, r, group) {
      const H = Math.max(8, (e.th || 18) - 4.5), g = new THREE.Group(); g.position.set(e.tx, e.ty, e.tz); group.add(g);
      const prof = [[3.7, 0], [3.9, 0.5], [3.3, 1.5], [2.9, H * 0.3], [2.6, H * 0.55], [2.9, H * 0.82], [3.5, H - 1.3], [3.9, H - 0.6], [3.9, H - 0.15], [3.2, H]].map((q) => new THREE.Vector2(q[0], q[1]));
      const geo = new THREE.LatheGeometry(prof, 40), mat = std(0xff7ac8, { roughness: 0.3, metalness: 0.15 });
      g.add(new THREE.Mesh(geo, mat));
      const cap = mesh(cyl1, brassMat, 3.2, 0.3, 3.2, 0, H + 0.05, 0); g.add(cap);
      for (const k of [0.3, 0.55, 0.82]) { const rr = (k === 0.55 ? 2.6 : 2.9) + 0.12, ring = new THREE.Mesh(torus1, k === 0.55 ? steelMat : brassMat); ring.rotation.x = Math.PI / 2; ring.scale.set(rr, rr, 2.6); ring.position.y = H * k; g.add(ring); }
      r.own = [geo, mat];
      towerSkin().then((tex) => { if (tex && mat.color) { mat.map = tex; mat.color.set(0xffffff); mat.needsUpdate = true; } });
      const tw = menMake(TOWERS, 6.5); tw.g.position.set(0, H + 0.2, 0); tw.g.rotation.y = rand(6.28); g.add(tw.g);
      r.label = 'ROUND THE ' + tw.short.split(' ')[0];
    },
  };

  // ============================================================ pinball furniture
  const _box = new THREE.Box3();
  const posterOf = () => (things.posters.length ? pick(things.posters) : null);
  const faceGeo = new THREE.PlaneGeometry(1, 1);
  const unit2 = (e) => { const l = Math.hypot(e.dx || 1, e.dz || 0) || 1; return [(e.dx === undefined ? 1 : e.dx) / l, (e.dz || 0) / l]; };
  const pay = (text, n, x, y, z, cls = 'gold') => { if (G.mode !== 'play') return; _a.set(x, y, z); popup(text + ' +' + addScore(n), _a, cls); };
  function spill(x, y, z, n, gold) {
    for (let i = 0; i < n; i++) { const k = addPickup(x + rand(-0.6, 0.6), z + rand(-0.6, 0.6), gold, true); k.y = y; const a = rand(6.28), s = rand(2, 4.5); k.vx = Math.cos(a) * s; k.vz = Math.sin(a) * s; }
  }
  // a thing from the menagerie in a holder that turns about its middle
  function roller(words, size) {
    const o = menMake(words, size); _box.setFromObject(o.g); const h = _box.isEmpty() ? size : _box.max.y - _box.min.y;
    const spin = new THREE.Group(), g = new THREE.Group(); o.g.position.y = -h / 2; spin.add(o.g); spin.position.y = h / 2; g.add(spin);
    return { g, spin, h, short: o.short };
  }

  Object.assign(makers, {
    // ---------- a pop bumper, with something standing on it
    bumper(e, y) {
      const b = asm('bumper'); b.g.position.set(e.x, y, e.z); K.level.add(b.g);
      const cap = b.part('cap');
      if (!b.ok) { b.g.add(mesh(cyl1, inkMat, 1.7, 1.5, 1.7, 0, 0.75, 0)); cap.position.y = 1.5; cap.add(mesh(cyl1, e.alt ? tealMat : pinkMat, 1.95, 0.65, 1.95, 0, 0.32, 0)); }
      const cy0 = cap.position.y, rider = menMake(BUMPY, 2.5); rider.g.position.y = 0.65; rider.g.rotation.y = rand(6.28); cap.add(rider.g);
      const ringM = K.glow(2.6, 0.5, 1.7, 0), ring = new THREE.Mesh(K.ringGeo, ringM); ring.position.set(e.x, y + 0.07, e.z); K.level.add(ring);
      const c = addCollider({ x: e.x, z: e.z, r: 1.9, top: y + 2.6, e: 0.5, kick: 11, toy: true });
      let sq = 0, cd = 0, n = 0, hop = 0, vy = 0;
      return {
        update(dt) {
          cd -= dt;
          if (c.hit) {
            c.hit = 0;
            if (cd <= 0) {
              cd = 0.14; sq = 1; vy = 9; n++; pop(); ball.squash = Math.max(ball.squash, 0.5); G.pulse = Math.max(G.pulse, 0.25);
              _a.set(e.x + c.nx * 2, y + 1.3, e.z + c.nz * 2); burst(_a, 8, 7, e.alt ? C.TEAL : C.PINK, 0.35, 0.4);
              pay(n % 5 === 0 ? rider.short : 'BUMP', n % 5 === 0 ? 50 : 10, e.x, y + 5, e.z);
              if (n % 3 === 0 && n <= 9) spill(e.x + c.nx * 2.8, y + 1.5, e.z + c.nz * 2.8, 1, n === 9);
            }
          }
          sq = Math.max(0, sq - dt * 5); vy -= 40 * dt; hop = Math.max(0, hop + vy * dt); if (hop <= 0) vy = Math.max(vy, 0);
          cap.position.y = cy0 - sq * 0.32; cap.scale.set(1 + sq * 0.1, 1, 1 + sq * 0.1);
          rider.g.position.y = 0.65 + hop; rider.g.rotation.y += dt * (0.5 + sq * 9);
          ringM.opacity = sq * 0.8; ring.scale.setScalar(2.4 + (1 - sq) * 1.4);
        },
        kill() { removeCollider(c); ringM.dispose(); },
      };
    },

    // ---------- a slingshot: rubber with a temper. (dx, dz) is the way it kicks.
    sling(e, y) {
      const [nx, nz] = unit2(e), tx = nz, tz = -nx, L = e.len || 5, sc = L / 7.16;
      const s = asm('sling'); lookY(s.g, nx, nz); s.g.position.set(e.x, y, e.z); s.g.scale.setScalar(sc); K.level.add(s.g);
      const arm = s.part('arm');
      if (!s.ok) { s.g.add(mesh(box1, inkMat, 7.1, 1.9, 1.2, 0, 0.95, -0.8)); arm.position.y = 0.8; arm.add(mesh(box1, pinkMat, 6.6, 0.6, 0.3, 0, 0, 0)); }
      const az0 = arm.position.z;
      const cols = [-1, 0, 1].map((k) => addCollider({ x: e.x + tx * k * L * 0.33 - nx * 0.5, z: e.z + tz * k * L * 0.33 - nz * 0.5, r: 0.95, top: y + 1.5, e: 0.6, kick: 8, toy: true }));
      let punch = 0, cd = 0;
      return {
        update(dt) {
          cd -= dt; let hit = false; for (const c of cols) if (c.hit) { c.hit = 0; hit = true; }
          if (hit && cd <= 0) { cd = 0.2; punch = 1; thwack(); ball.v.x += nx * 5; ball.v.z += nz * 5; pay('SLING', 5, e.x, y + 3, e.z, 'teal'); _a.set(e.x + nx, y + 1, e.z + nz); burst(_a, 6, 7, C.PINK, 0.3, 0.3); }
          punch = Math.max(0, punch - dt * 6); arm.position.z = az0 + punch * 0.9;
        },
        kill() { for (const c of cols) removeCollider(c); },
      };
    },

    // ---------- pegs: steel pins with rubber collars. list: [[x, z]…]
    pegs(e) {
      const list = [];
      for (const [x, z] of e.list) {
        const gy = groundY(x, z); if (gy < -1e8) continue;
        const p = asm('post'); p.g.position.set(x, gy, z); p.g.rotation.y = rand(6.28); K.level.add(p.g);
        if (!p.ok) p.g.add(mesh(cyl1, wireMat, 0.3, 1.6, 0.3, 0, 0.8, 0), mesh(cyl1, pinkMat, 0.5, 0.4, 0.5, 0, 0.8, 0));
        list.push({ g: p.g, k: 0, c: addCollider({ x, z, r: 0.52, top: gy + 1.7, e: 0.7, toy: true }) });
      }
      let cd = 0;
      return {
        update(dt) {
          cd -= dt;
          list.forEach((o, i) => {
            if (o.c.hit) { o.c.hit = 0; o.k = 1; if (cd <= 0) { cd = 0.05; tone(A.nf(i % 7, 2), { type: 'triangle', dur: 0.09, vol: 0.06, wet: true }); } }
            if (o.k > 0) { o.k = Math.max(0, o.k - dt * 6); const s = 1 + o.k * 0.3; o.g.scale.set(s, 1 - o.k * 0.12, s); }
          });
        },
        kill() { for (const o of list) removeCollider(o.c); },
      };
    },

    // ---------- a bank of drop targets with paintings on them. list: [[x, z]…], (dx, dz) the way the marble is going
    targets(e, y) {
      const [dx, dz] = unit2(e);
      const T = e.list.map(([x, z]) => {
        const gy = groundY(x, z) < -1e8 ? y : groundY(x, z), g = new THREE.Group(); g.position.set(x, gy, z); face(g, dx, dz); K.level.add(g);
        const t = asm('target'); if (t.ok) g.add(t.g); else g.add(mesh(box1, inkMat, 0.35, 2.6, 2.2, 0, 1.3, 0));
        const pic = new THREE.Mesh(faceGeo, pinkMat); pic.scale.set(1.96, 2.28, 1); pic.rotation.y = -Math.PI / 2; pic.position.set(-0.185, 1.26, 0);
        const pic2 = new THREE.Mesh(faceGeo, pinkMat); pic2.scale.copy(pic.scale); pic2.rotation.y = Math.PI / 2; pic2.position.set(0.185, 1.26, 0); g.add(pic, pic2);      // the camera sees the back
        return { g, pic, pic2, gy, x, z, p: null, down: false, k: 0, c: addCollider({ x, z, r: 1.2, top: gy + 2.6, pass: true, toy: true }) };
      });
      let got = 0, resetT = 0;
      return {
        update(dt) {
          let up = 0;
          for (const t of T) {
            if (!t.p && things.posters.length) { t.p = pick(things.posters); t.pic.material = t.pic2.material = t.p.mat; }
            if (t.c.hit) {
              t.c.hit = 0;
              if (!t.down && resetT <= 0 && live()) {
                t.down = true; clack(); bell(got * 2); got++; ball.v.x *= 0.94; ball.v.z *= 0.94;
                pay(t.p ? t.p.e.t : 'TARGET', 20, t.x, t.gy + 3.6, t.z); _a.set(t.x, t.gy + 1.2, t.z); burst(_a, 8, 6, C.GOLD, 0.35, 0.4);
              }
            }
            t.k = clamp(t.k + (t.down ? dt * 7 : -dt * 4), 0, 1); t.g.position.y = t.gy - smooth(t.k) * 2.75; t.c.off = t.down;
            if (!t.down) up++;
          }
          if (!up && resetT <= 0) {
            resetT = 3; bell(7); K.ding(5); pay('BANK DOWN', 150, e.x, y + 5, e.z); spill(e.x + dx * 3, y + 1.5, e.z + dz * 3, 3, true);
            if (e.signal) signal(e.signal); G.pulse = Math.max(G.pulse, 0.5);
            if (ctx.moreEyes && live()) ctx.moreEyes(1);                 // the whole bank down: one more of you
          }
          if (resetT > 0) { resetT -= dt; if (resetT <= 0) { got = 0; for (const t of T) t.down = false; } }
        },
        kill() { for (const t of T) removeCollider(t.c); },
      };
    },

    // ---------- a spinner: the faster you go through, the longer it pays
    spinner(e, y) {
      const [dx, dz] = unit2(e);
      const s = asm('spinner'); face(s.g, dx, dz); s.g.position.set(e.x, y, e.z); K.level.add(s.g);
      const vane = s.part('vane');
      if (!s.ok) { s.g.add(mesh(cyl1, wireMat, 0.16, 4.3, 0.16, 0, 2.15, 2.6), mesh(cyl1, wireMat, 0.16, 4.3, 0.16, 0, 2.15, -2.6), mesh(box1, wireMat, 0.16, 0.16, 5.3, 0, 4.3, 0)); vane.position.y = 3; vane.add(mesh(box1, pinkMat, 0.1, 2.6, 3.6, 0, 0, 0)); }
      const posts = [-1, 1].map((k) => addCollider({ x: e.x - dz * k * 2.6, z: e.z + dx * k * 2.6, r: 0.3, top: y + 4, e: 0.5 }));
      let w = 0, ang = 0, turns = 0, cd = 0;
      return {
        update(dt) {
          cd -= dt;
          if (cd <= 0 && live() && K.near(e.x, e.z, 1.9) && Math.abs(K.foot() - y) < 2.8) {
            cd = 0.7; const al = ball.v.x * dx + ball.v.z * dz; w = (al < 0 ? 1 : -1) * Math.max(Math.abs(w), 7 + Math.abs(al) * 2.4); zing(10);
            if (G.mode === 'play') { _a.set(e.x, y + 5.2, e.z); popup('SPINNER', _a, 'teal'); }
          }
          if (w !== 0) {
            ang += w * dt; w *= Math.exp(-0.8 * dt); if (Math.abs(w) < 0.6) w = 0;
            const t2 = Math.floor(Math.abs(ang) / Math.PI);
            if (t2 !== turns) { turns = t2; tone(1250 + (turns % 5) * 90, { type: 'square', dur: 0.03, vol: 0.03 * K.vol(e.x, e.z) }); if (G.mode === 'play') addScore(2); }
          }
          vane.rotation.z = ang;
        },
        kill() { for (const c of posts) removeCollider(c); },
      };
    },

    // ---------- rollover lamps in the floor. light them all. list: [[x, z]…]
    rollover(e, y) {
      const L = e.list.map(([x, z]) => {
        const gy = groundY(x, z) < -1e8 ? y : groundY(x, z);
        const m = mesh(cyl1, lampOff, 1.05, 0.07, 1.05, x, gy + 0.05, z), ring = mesh(torus1, brassMat, 1.15, 1.15, 1.6, x, gy + 0.06, z); ring.rotation.x = Math.PI / 2; K.level.add(m, ring);
        return { m, x, z, gy, on: false };
      });
      if (e.arch) { const a = asm('arch'); if (a.ok) { const [dx, dz] = unit2(e); face(a.g, dx, dz); a.g.position.set(e.ax, y, e.az); a.g.scale.set(1.2, 1.35, 1.95); K.level.add(a.g); } }
      let done = 0, t = 0;
      return {
        update(dt) {
          t += dt;
          if (done > 0) {
            done -= dt; const f = Math.sin(t * 30) > 0; for (const o of L) o.m.material = f ? lampOn : lampOff;
            if (done <= 0) for (const o of L) { o.on = false; o.m.material = lampOff; }
            return;
          }
          let n = 0;
          for (const o of L) {
            if (!o.on && live() && K.near(o.x, o.z, 1.7) && Math.abs(K.foot() - o.gy) < 1.2) { o.on = true; o.m.material = lampOn; K.ding(n * 2); pay('LANE', 10, o.x, o.gy + 3, o.z, 'teal'); }
            if (o.on) n++;
          }
          if (n === L.length) { done = 1.6; bell(7); pay('ALL LIT', 100, e.x, y + 4.5, e.z); spill(e.x, y + 1.5, e.z, 2, true); if (e.signal) signal(e.signal); }
        },
      };
    },

    // ---------- a turnstile of hands: it does not stop for you
    turnstile(e, y) {
      const L = e.len || 4.7, N = 4, t = asm('turnstile'); t.g.position.set(e.x, y, e.z); K.level.add(t.g);
      const rotor = t.part('rotor');
      if (!t.ok) { t.g.add(mesh(cyl1, inkMat, 0.8, 3, 0.8, 0, 1.5, 0)); rotor.position.y = 1.3; for (let k = 0; k < N; k++) { const h = new THREE.Group(); h.rotation.y = (k / N) * 6.2832; h.add(mesh(box1, k % 2 ? pinkMat : tealMat, 5.9, 0.5, 0.5, 2.95, 0, 0)); rotor.add(h); } }
      rotor.scale.set(L / 5.9, 1, L / 5.9);
      const cols = []; for (let k = 0; k < N; k++) for (const f of [0.45, 0.72, 0.96]) cols.push({ k, f, c: addCollider({ x: e.x, z: e.z, r: 0.6, top: y + 2.0, e: 0.2 }) });
      const hub = addCollider({ x: e.x, z: e.z, r: 0.9, top: y + 3, e: 0.4 });
      let ang = rand(6.28), cd = 0; const w = (e.w || 1.2) * (e.flip ? -1 : 1);
      return {
        update(dt) {
          ang += w * dt; rotor.rotation.y = ang; cd -= dt;
          for (const o of cols) {
            const a = ang + (o.k / N) * 6.2832, r = L * o.f, ca = Math.cos(a), sa = Math.sin(a);
            o.c.x = e.x + ca * r; o.c.z = e.z - sa * r; o.c.vx = -w * r * sa; o.c.vz = -w * r * ca;
            if (o.c.hit) { o.c.hit = 0; if (cd <= 0) { cd = 0.35; K.slap(); } }
          }
          hub.hit = 0;
        },
        kill() { for (const o of cols) removeCollider(o.c); removeCollider(hub); },
      };
    },

    // ---------- something heavy on a rope, swinging across the road
    pendulum(e, y) {
      const [dx, dz] = unit2(e), per = e.period || 3.6, A0 = e.amp || 0.95;
      const p = asm('pendulum'); face(p.g, dx, dz); p.g.position.set(e.x, y, e.z); K.level.add(p.g);
      const arm = p.part('arm'); if (!p.ok) { arm.position.y = 9.5; arm.add(mesh(box1, inkMat, 0.25, 6, 0.25, 0, -3, 0)); }
      const bob = menMake(HEAVY, 3.3); _box.setFromObject(bob.g); const bh = _box.isEmpty() ? 3 : _box.max.y - _box.min.y;
      bob.g.position.y = -5.8 - bh; arm.add(bob.g);
      const L = 5.8 + bh * 0.55, pivot = arm.position.y;                 // pivot → the middle of the thing
      const c = addCollider({ x: e.x, z: e.z, r: 1.5, top: y + 4, e: 0.5, kick: 5, off: true });
      const posts = [-1, 1].map((k) => addCollider({ x: e.x - dz * k * 5.65, z: e.z + dx * k * 5.65, r: 0.55, top: y + 9, e: 0.4 }));
      let t = (e.phase || 0) * per, lat = 0, latV = 0, cd = 0;
      if (e.gate) course().gates[e.gate] = () => Math.abs(lat) > 3.3 && lat * latV > 0;
      return {
        update(dt) {
          t += dt; cd -= dt; const ph = (t / per) * 6.2832, th = A0 * Math.sin(ph), om = A0 * Math.cos(ph) * (6.2832 / per);
          arm.rotation.x = th; lat = -L * Math.sin(th); latV = -L * Math.cos(th) * om;
          const low = pivot - L * Math.cos(th);
          c.x = e.x - dz * lat; c.z = e.z + dx * lat; c.vx = -dz * latV; c.vz = dx * latV; c.off = low > 3.3;
          if (c.hit) { c.hit = 0; if (cd <= 0) { cd = 0.6; K.thud(0.8); if (hurt(3, bob.short, 0.2, c.nx, c.nz)) G.shake = Math.max(G.shake, 0.5); } }
          if (Math.abs(th) < 0.08 && cd <= 0) { cd = 0.25; const v = K.vol(e.x, e.z, 30); if (v > 0.05) tone(70, { dur: 0.3, vol: 0.12 * v, slide: -20 }); }
        },
        kill() { removeCollider(c); for (const q of posts) removeCollider(q); },
      };
    },

    // ---------- gold behind bars, until something tells the bars to go
    cage(e, y) {
      const cg = asm('cage'); cg.g.position.set(e.x, y, e.z); K.level.add(cg.g);
      if (!cg.ok) cg.g.add(mesh(cyl1, wireMat, 2.8, 3.8, 2.8, 0, 1.9, 0));
      for (let i = 0; i < (e.n || 5); i++) { const a = (i / (e.n || 5)) * 6.2832, r = i ? 1.2 : 0; addPickup(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, true); }
      const c = addCollider({ x: e.x, z: e.z, r: 2.85, top: y + 4, e: 0.4 });
      let up = false, k = 0;
      when(e.name, () => { up = true; });
      return {
        update(dt) { c.hit = 0; if (up && k < 1) { k = Math.min(1, k + dt * 1.4); c.off = k > 0.3; cg.g.position.y = y + easeOut(k) * 9; cg.g.rotation.y = k * 4; } },
        kill() { removeCollider(c); },
      };
    },
  });

  // ============================================================ the chain reaction: each thing sets off the next
  // A gag is built in a strip S long, heading +X, and plays from k = 0 to 1.
  const GAGS = {
    // a boot on a hinge kicks something round down the line
    boot(g, S) {
      const b = asm('boot'); b.g.position.set(1.7, 0, 0); g.add(b.g); const leg = b.part('leg');
      const rl = roller(ROUND, 1.7); rl.g.position.set(4.5, 0, 0); g.add(rl.g);
      let kicked = false;
      return { dur: 1.05, reset() { kicked = false; },
        step(k) {
          const wind = clamp(k / 0.3, 0, 1), sw = clamp((k - 0.3) / 0.09, 0, 1);
          leg.rotation.z = -0.6 * smooth(wind) + 1.15 * sw * sw - 0.4 * smooth(clamp((k - 0.5) / 0.4, 0, 1));
          if (sw >= 1 && !kicked) { kicked = true; thwack(); K.thump(0.5); }
          const r = clamp((k - 0.37) / 0.63, 0, 1), e = easeOut(r); rl.g.position.x = 4.5 + (S - 0.5 - 4.5) * e; rl.g.position.y = Math.abs(Math.sin(r * 9.4)) * 0.9 * (1 - r); rl.spin.rotation.z = -e * 7;
        } };
    },
    // paintings fall over, one into the next
    dominoes(g, S) {
      const n = 5, gap = (S - 2.6) / (n - 1), list = [];
      for (let i = 0; i < n; i++) {
        const h = new THREE.Group(); h.position.set(0.9 + i * gap, 0, 0); h.add(mesh(box1, slabMat, 0.2, 2.7, 1.95, 0, 1.35, 0)); const p = posterOf();
        for (const sd of [-1, 1]) { const f = new THREE.Mesh(faceGeo, p ? p.mat : (i % 2 ? pinkMat : tealMat)); f.scale.set(1.75, 2.5, 1); f.rotation.y = sd * Math.PI / 2; f.position.set(sd * 0.11, 1.35, 0); h.add(f); }
        g.add(h); list.push({ h, fell: false });
      }
      return { dur: 1.15, reset() { for (const o of list) o.fell = false; },
        step(k) { list.forEach((o, i) => { const u = clamp((k * (n + 1.2) - i) / 1.7, 0, 1); if (u > 0 && !o.fell) { o.fell = true; clack(0.8); } o.h.rotation.z = -(i === n - 1 ? 1.5 : 1.1) * u * u; }); } };
    },
    // a fist on a spring, and something on wheels that would rather be elsewhere
    punch(g, S) {
      const b = asm('glove'); b.g.position.set(2.8, 0, 0); g.add(b.g); const gl = b.part('glove'), sp = b.part('spring');
      gl.traverse((o) => { if (o.isMesh) o.visible = false; });
      const fist = menMake(['FIST ON WHEELS', 'POTTED HAND', 'HAND WALKING'], 1.6); lookY(fist.g, 1, 0); fist.g.position.set(0.85, -0.8, 0); gl.add(fist.g);
      const gx = gl.position.x, car = menMake(VEHICLES, 2.1); lookY(car.g, 1, 0); car.g.position.set(6.1, 0, 0); g.add(car.g);
      let hit = false;
      return { dur: 0.95, reset() { hit = false; },
        step(k) {
          const out = clamp((k - 0.12) / 0.09, 0, 1), back = clamp((k - 0.32) / 0.5, 0, 1), ext = 1.5 * (out * out - smooth(back));
          gl.position.x = gx + ext; sp.scale.x = 1 + ext * 0.9;
          if (out >= 1 && !hit) { hit = true; thwack(); pop(); }
          const r = clamp((k - 0.2) / 0.8, 0, 1); car.g.position.x = 6.1 + (S - 0.2 - 6.1) * easeOut(r); car.g.position.y = Math.abs(Math.sin(r * 12)) * 0.3 * (1 - r); car.g.rotation.z = Math.sin(r * 20) * 0.1 * (1 - r);
        } };
    },
    // gears with teeth, and a lever at the end of them
    gears(g, S) {
      const list = [];
      [[1.9, 1.7, 1.5], [3.82, 3.0, 1.1], [5.4, 1.7, 1.2]].forEach(([x, y2, r], i) => {
        const a = asm('gear'); a.g.scale.setScalar(r / 2.5); a.g.position.set(x, y2, i % 2 ? 0.2 : -0.2); g.add(a.g, mesh(box1, inkMat, 0.3, y2, 0.3, x, y2 / 2, -0.75));
        list.push({ g: a.g, r, sd: i % 2 ? -1 : 1 });
      });
      const lv = asm('lever'); lv.g.position.set(S - 0.9, 0, 0); g.add(lv.g); const stick = lv.part('stick');
      let n = -1, thrown = false;
      return { dur: 1.0, reset() { n = -1; thrown = false; },
        step(k) {
          const a = smooth(clamp(k / 0.8, 0, 1)) * 5; for (const o of list) o.g.rotation.z = o.sd * a * (1.5 / o.r);
          const i = Math.floor(k * 14); if (i !== n && k < 0.8) { n = i; tone(520 + (i % 3) * 60, { type: 'square', dur: 0.03, vol: 0.04 }); }
          const f = clamp((k - 0.78) / 0.14, 0, 1); stick.rotation.z = -1.05 * f * f; if (f >= 1 && !thrown) { thrown = true; clack(1.2); }
        } };
    },
    // a weight comes down on one end; the other end has something in it
    fling(g, S) {
      const c = asm('catapult'); c.g.position.set(6, 0, 0); g.add(c.g); const arm = c.part('arm');
      const wt = asm('weight'); wt.g.scale.setScalar(0.45); wt.g.position.set(7.6, 7.5, 0); g.add(wt.g);
      const shot = roller(ROUND, 1.3); g.add(shot.g);
      let st = 0;
      return { dur: 1.2, reset() { st = 0; },
        step(k) {
          const d = clamp(k / 0.22, 0, 1), fl = clamp((k - 0.22) / 0.1, 0, 1), ph = -1.15 * fl * fl, cs = Math.cos(ph), sn = Math.sin(ph);
          arm.rotation.z = ph; wt.g.position.y = 7.5 - 4.4 * d * d - 1.75 * fl * fl;
          if (d >= 1 && st === 0) { st = 1; K.thump(0.9); tone(300, { dur: 0.35, vol: 0.12, slide: 900 }); }
          const cx = 6 + (-6.2 * cs + 1.65 * sn), cy = 2.6 + (-6.2 * sn - 1.65 * cs) + 0.5;
          const u = clamp((k - 0.3) / 0.7, 0, 1);
          if (u <= 0) shot.g.position.set(cx, cy, 0);
          else { shot.g.position.set(lerp(2.2, S + 0.4, u), lerp(8.0, 0.1, u) + 3.2 * 4 * u * (1 - u), 0); shot.spin.rotation.z = -u * 11; if (u >= 1 && st === 1) { st = 2; clack(1.2); } }
        } };
    },
    // wind-up teeth walk the message along
    chatter(g, S) {
      const d = menMake(['DENTURES', 'WIND-UP', 'TEETH'], 2.2); lookY(d.g, 1, 0); g.add(d.g);
      let n = -1;
      return { dur: 1.0, reset() { n = -1; },
        step(k) { const f = k * 7, i = Math.floor(f); d.g.position.set(0.9 + (S - 1.4) * k, Math.abs(Math.sin(f * Math.PI)) * 0.6, 0); d.g.rotation.z = Math.sin(f * Math.PI * 2) * 0.12; if (i !== n && k < 1) { n = i; clack(0.7); } } };
    },
    // a hammer with a fist on it, and something that rings
    hammer(g, S) {
      const h = asm('hammer'); h.g.position.set(S - 5.6, 0, 0); g.add(h.g); const mal = h.part('mallet');
      const gong = menMake(['BELL WITH', 'DRUM THAT', 'PIANO', 'TELEPHONE'], 2.3); gong.g.position.set(S - 1.6, 0, 0); g.add(gong.g);
      let rung = false;
      return { dur: 0.95, reset() { rung = false; },
        step(k) {
          const sh = k < 0.3 ? Math.sin(k * 90) * 0.05 : 0, sw = clamp((k - 0.3) / 0.22, 0, 1), after = clamp((k - 0.52) / 0.48, 0, 1);
          mal.rotation.z = -(sh + 1.8 * sw * sw - (sw >= 1 ? Math.abs(Math.sin(after * 9)) * 0.3 * (1 - after) : 0));
          if (sw >= 1 && !rung) { rung = true; bell(2); bell(6); K.thump(0.8); }
          const q = rung ? Math.sin(after * 22) * (1 - after) * 0.16 : 0; gong.g.scale.set(2.3 * (1 + q), 2.3 * (1 - q), 2.3 * (1 + q));
        } };
    },
  };

  // ---------- the machine itself: a row of gags on a shelf beside the road. `start` sets it going, `signal` is what it does at the end.
  makers.machine = (e, y) => {
    const S = e.span || 8, [dx, dz] = unit2(e), py = e.py === undefined ? y : e.py, n = e.n || 4;
    const mid = ['dominoes', 'punch', 'gears', 'fling', 'chatter'].sort(() => Math.random() - 0.5).slice(0, Math.max(0, n - 2));
    const names = n <= 1 ? ['hammer'] : ['boot', ...mid, 'hammer'];
    const st = names.map((nm, i) => { const g = new THREE.Group(); g.position.set(e.x + dx * S * i, py, e.z + dz * S * i); face(g, dx, dz); K.level.add(g); const o = GAGS[nm](g, S); o.step(0); return o; });
    let i = -1, t = 0;
    when(e.start, () => { if (i < 0) { i = 0; t = 0; st[0].reset(); } });
    return {
      update(dt) {
        if (i < 0 || i >= st.length) return;
        const s = st[i]; t += dt; s.step(clamp(t / s.dur, 0, 1));
        if (t >= s.dur) {
          i++; t = 0;
          if (i < st.length) st[i].reset();
          else { signal(e.signal); G.pulse = Math.max(G.pulse, 0.6); pay('IT WORKED', 150, e.x + dx * S * st.length, py + 5, e.z + dz * S * st.length); }
        }
      },
    };
  };

  // ---------- more things to stand at the start of a ride
  Object.assign(SKINS, {
    // two flippers across the alley
    flipper(e, r, group, upd) {
      const hl = Math.hypot(r.T0.x, r.T0.z) || 1, hx = r.T0.x / hl, hz = r.T0.z / hl, sx = -hz, sz = hx, y = e.y0;
      const fl = [-1, 1].map((sd) => {
        const f = asm('flipper'); f.g.scale.setScalar(0.62); f.g.position.set(r.start.x + sx * sd * 3.3 + hx * 0.3, y, r.start.z + sz * sd * 3.3 + hz * 0.3); group.add(f.g);
        if (!f.ok) f.g.add(mesh(box1, pinkMat, 5.2, 1.2, 1.4, 2.6, 0.6, 0));
        return { g: f.g, sd };
      });
      let flip = 0, held = 0;
      r.hold = r.hold || 0.14; r.label = r.label || 'FLIPPER';
      r.onFire = () => { flip = 1; held = 0.3; thwack(); bell(4); G.pulse = Math.max(G.pulse, 0.4); _a.copy(r.start); burst(_a, 12, 9, C.PINK, 0.4, 0.4); };
      upd.push((dt) => {
        held -= dt; if (held <= 0) flip = Math.max(0, flip - dt * 5);
        const ang = lerp(-0.5, 0.62, flip);          // tips back at rest, forward when they fire
        for (const f of fl) face(f.g, -sx * f.sd * Math.cos(ang) + hx * Math.sin(ang), -sz * f.sd * Math.cos(ang) + hz * Math.sin(ang));
      });
    },
    // a spring with a knob on it
    plunger(e, r, group, upd) {
      const hl = Math.hypot(r.T0.x, r.T0.z) || 1, hx = r.T0.x / hl, hz = r.T0.z / hl;
      const p = asm('plunger'); face(p.g, hx, hz); p.g.position.set(r.start.x - hx * 1.45, e.y0, r.start.z - hz * 1.45); group.add(p.g);
      const rod = p.part('rod'), x0 = rod.position.x, base = r.start.clone(); let pull = 0, snap = 0;
      r.label = 'PLUNGER'; r.hold = r.hold || 0.75;
      r.onIn = () => { creak(); };
      r.onHold = (k) => { pull = smooth(k); if (k > 0.5 && Math.random() < 0.3) creak(); };
      r.onFire = () => { r.start.copy(base); pull = 0; snap = 1; thwack(); boom(); G.shake = Math.max(G.shake, 0.4); G.pulse = Math.max(G.pulse, 0.5); _a.copy(r.start); burst(_a, 18, 11, C.GOLD, 0.5, 0.5); };
      upd.push((dt) => { snap = Math.max(0, snap - dt * 3.5); rod.position.x = x0 - pull * 1.5 + snap * 1.3; });
      // the marble is pushed back with the rod while it winds up
      r.onHold2 = () => r.start.copy(base).addScaledVector(_c.set(hx, 0, hz), -pull * 1.5);
    },
    // a steel funnel to go round and round and down
    funnel(e, r, group) {
      const f = asm('funnel'); f.g.position.set(e.fx, e.fy, e.fz); group.add(f.g);
      const legs = []; for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5, x = e.fx + Math.cos(a) * 5, z = e.fz + Math.sin(a) * 5, gy = groundY(x, z); if (gy > -1e8 && gy < e.fy - 1) legs.push({ p: V(x, (e.fy + gy) / 2, z), s: V(1, 0, 0), u: UP, t: V(0, 0, 1), sx: 0.25, sy: e.fy - gy, sz: 0.25 }); }
      if (legs.length) group.add(instances(box1, mats.post, legs));
      r.label = 'DOWN THE FUNNEL';
    },
  });

  // ---------- a gate with teeth in it: it shuts when it feels like it
  makers.chomper = (e, y) => {
    const [dx, dz] = unit2(e), per = e.period || 3;
    const c = asm('chomper'); face(c.g, dx, dz); c.g.position.set(e.x, y, e.z); K.level.add(c.g);
    const jaw = c.part('jaw'), jy = jaw.position.y;
    if (!c.ok) jaw.add(mesh(box1, pinkMat, 1.2, 2.4, 5.4, 0, 4.8, 0));
    const posts = [-1, 1].map((k) => addCollider({ x: e.x - dz * k * 3.3, z: e.z + dx * k * 3.3, r: 0.6, top: y + 7, e: 0.4 }));
    const hz = K.hazard(e.x, y, e.z);
    let t = (e.phase || 0) * per, bit = false, u = 0;
    if (e.gate) course().gates[e.gate] = () => u < 0.42 || u > 0.93;
    return {
      update(dt) {
        t += dt; u = (t % per) / per;
        const d = u < 0.7 ? 0 : u < 0.75 ? (u - 0.7) / 0.05 : u < 0.9 ? 1 : 1 - (u - 0.9) / 0.1;
        jaw.position.y = jy - d * d * 2.95 + (u > 0.52 && u < 0.7 ? Math.sin(t * 70) * 0.07 : 0); hz.on = u > 0.5 && u < 0.9;
        if (d >= 1 && !bit) {
          bit = true; const v = K.vol(e.x, e.z, 44); K.thud(v); if (v > 0.1) clack(v * 1.4); G.shake = Math.max(G.shake, 0.4 * v);
          const ox = ball.p.x - e.x, oz = ball.p.z - e.z;
          if (live() && Math.abs(ox * dx + oz * dz) < 1.7 && Math.abs(-ox * dz + oz * dx) < 3 && Math.abs(K.foot() - y) < 3) hurt(4, 'CHOMPED', 0.2, dx, dz);
        }
        if (d < 0.5) bit = false;
      },
      kill() { for (const q of posts) removeCollider(q); },
    };
  };

  Object.assign(SKINS, {
    // a crane with a magnet: it picks you up here and puts you down over there
    crane(e, r, group, upd) {
      const c = asm('crane'); c.g.position.set(e.tx, e.ty, e.tz); group.add(c.g);
      const jib = c.part('jib'), mag = c.part('magnet'), R = Math.hypot(r.start.x - e.tx, r.start.z - e.tz);
      jib.scale.x = R / 8; group.add(mag);
      const rope = mesh(box1, inkMat, 0.09, 1, 0.09); group.add(rope);
      const rest = r.start.clone(); let k = 0;
      r.label = 'CRANE'; r.hold = r.hold || 0.35;
      r.onIn = () => { clack(1.2); tone(180, { type: 'sawtooth', dur: 0.5, vol: 0.06, slide: 240 }); };
      r.onOut = () => { clack(); };
      upd.push((dt) => {
        const on = ball.ride === r; k = clamp(k + (on ? dt * 5 : -dt * 1.5), 0, 1);
        const px = on ? ball.p.x : rest.x, pz = on ? ball.p.z : rest.z, py = (on ? ball.p.y : rest.y) + 1.3 + (1 - k) * 2.6;
        const a = Math.atan2(pz - e.tz, px - e.tx); jib.rotation.y = -a;
        const tx = e.tx + Math.cos(a) * R, tz = e.tz + Math.sin(a) * R, ty = e.ty + 9.6;
        mag.position.set(tx, py + 3, tz); rope.position.set(tx, (ty + py + 3) / 2, tz); rope.scale.y = Math.max(0.1, ty - py - 3);
      });
    },
    // a lift wheel: round the back and over the top. each seat sits on its cross-rod, so the rod is underneath and the eye rests in the dish
    wheel(e, r, group, upd) {
      const [hx, hz] = unit2(e), w = asm('wheel'); face(w.g, hx, hz); w.g.position.set(e.wx, e.wy, e.wz); group.add(w.g);
      const frame = w.part('frame'), rim = w.part('rim'), AX = 8.1, RR = 6;      // the hub sits a little low, so each seat's rod passes under the eye, not through it
      frame.scale.y = AX / 7.5; rim.position.y = AX;
      const seats = []; for (let k = 0; k < 8; k++) { const s = asm('saucer'); s.g.scale.set(0.6, 1.6, 0.6); if (!s.ok) s.g.add(mesh(cyl1, brassMat, 2, 0.25, 2, 0, 0.12, 0)); w.g.add(s.g); seats.push(s.g); }
      let ang = 0, ang0 = 0; const W0 = 1.0, Q = Math.PI / 4;
      r.label = 'THE BIG WHEEL';
      r.onIn = () => { r.hold = Math.max(0.05, ((Q - (ang % Q)) % Q) / W0); creak(); };
      r.onFire = () => { ang0 = Math.round(ang / Q) * Q; bell(1); };
      upd.push((dt) => {
        if (ball.ride === r && r.phase === 'run') ang = ang0 + r.s / RR; else ang += W0 * dt;
        rim.rotation.z = -ang;
        seats.forEach((s, k) => { const b = ang + k * Q; s.position.set(-RR * Math.sin(b), AX - RR * Math.cos(b) + 0.12, 0); });
        if (ball.ride !== r && Math.floor(ang / Q) !== Math.floor((ang - W0 * dt) / Q)) { const v = K.vol(e.wx, e.wz, 40); if (v > 0.05) tone(140, { type: 'triangle', dur: 0.08, vol: 0.05 * v }); }
      });
    },
  });

  function clear() { for (const k in signals) delete signals[k]; combo.n = 0; combo.t = 0; }

  return { makers, ride, tick, clear, signal, when, asm, menMake, makeTrack };
}
