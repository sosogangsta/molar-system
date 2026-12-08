// scenery.js — the binder cover the dream happens on:
// palm silhouettes, chrome and striped primitives in orbit, neon triangles, speared cones.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildScenery(ctx) {
  const { THREE, R, scene, G } = ctx;
  const { rand, pick, V, randDir, anyTangent, orient, place } = ctx.h;
  const Y = V(0, 1, 0);
  const root = new THREE.Group(); root.name = 'scenery'; scene.add(root);

  // ---------- little canvas textures ----------
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const stripeTex = canvasTex(8, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#0a0312' : '#ffffff'; g.fillRect(0, (i * h) / 8, w, h / 8); } });
  const checkTex = canvasTex(64, 64, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#0a0312' : '#ffffff'; g.fillRect(x * 8, y * 8, 8, 8); } });
  const marbleTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1b0f4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = pick(['#ff2e97', '#1ef2e3', '#ffb01f', '#ffffff', '#7a2cff']); g.globalAlpha = rand(0.25, 0.8); g.lineWidth = rand(1, 5);
      g.beginPath(); let x = rand(w), y = rand(h); g.moveTo(x, y);
      for (let j = 0; j < 6; j++) { x += rand(-40, 40); y += rand(-40, 40); g.quadraticCurveTo(x + rand(-20, 20), y + rand(-20, 20), x, y); }
      g.stroke();
    }
  });

  // ---------- materials ----------
  const chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04 });
  const goldChrome = new THREE.MeshStandardMaterial({ color: 0xffc66b, metalness: 1, roughness: 0.1 });
  const gloss = (hex) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.1, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glossy = [gloss(0xff2e97), gloss(0x1ef2e3), gloss(0x7a2cff), gloss(0xffb01f), gloss(0x1b3cff), gloss(0x39ff88)];
  const striped = new THREE.MeshPhysicalMaterial({ map: stripeTex, roughness: 0.25, clearcoat: 1 });
  const checked = new THREE.MeshPhysicalMaterial({ map: checkTex, roughness: 0.2, clearcoat: 1 });
  const marbled = new THREE.MeshPhysicalMaterial({ map: marbleTex, roughness: 0.12, clearcoat: 1 });
  const silhouette = new THREE.MeshBasicMaterial({ color: 0x07020f, side: THREE.DoubleSide });
  const neon = [new THREE.Color(4.2, 0.35, 1.9), new THREE.Color(0.25, 3.4, 3.2), new THREE.Color(1.1, 0.6, 4.6), new THREE.Color(3.8, 2.0, 0.25)]
    .map((c) => new THREE.MeshBasicMaterial({ color: c }));

  // ---------- palms: photographed against a sunset, so only ever a silhouette ----------
  const bare = (geo) => { const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; };
  function palmGeometry(h) {
    const parts = [];
    const lx = rand(-1.4, 1.4), lz = rand(-1.4, 1.4);
    const pts = [V(0, -0.6, 0), V(lx * 0.2, h * 0.35, lz * 0.2), V(lx * 0.62, h * 0.72, lz * 0.62), V(lx, h, lz)];
    parts.push(bare(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.17, 5, false)));
    const top = pts[3];
    const nF = 9 + ((Math.random() * 4) | 0);
    for (let f = 0; f < nF; f++) {
      const ang = (f / nF) * Math.PI * 2 + rand(-0.25, 0.25), len = rand(2.8, 4.4), rise = rand(0.4, 1.3), droop = rand(1.6, 3.4);
      const ox = Math.cos(ang), oz = Math.sin(ang), sx = -oz, sz = ox;
      const pos = []; let px = 0, py = 0, pz = 0;
      const N = 11;
      for (let i = 0; i <= N; i++) {
        const t = i / N, out = t * len, y = rise * Math.sin(t * 1.9) - droop * t * t;
        const x = top.x + ox * out, yy = top.y + y, z = top.z + oz * out;
        if (i > 0) {
          const w = 0.62 * Math.sin(Math.min(1, t * 1.12) * Math.PI) + 0.07, drop = (0.3 + 0.45 * t) * w;
          for (const sg of [-1, 1]) pos.push(px, py, pz, x, yy, z, x + sx * sg * w + ox * 0.3, yy - drop, z + sz * sg * w + oz * 0.3);
        }
        px = x; py = yy; pz = z;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); parts.push(g);
    }
    for (let i = 0; i < 3; i++) { const c = new THREE.SphereGeometry(0.22, 6, 5); c.translate(top.x + rand(-0.3, 0.3), top.y - 0.25, top.z + rand(-0.3, 0.3)); parts.push(bare(c)); }
    return mergeGeometries(parts);
  }
  const palms = [];
  const groves = [randDir(), randDir(), randDir(), randDir()];
  for (let i = 0; i < 11; i++) {
    const dir = groves[i % groves.length].clone().addScaledVector(randDir(), 0.3).normalize();
    const holder = new THREE.Group(); const mesh = new THREE.Mesh(palmGeometry(rand(7.5, 12.5)), silhouette); holder.add(mesh);
    place(holder, dir, 0); orient(holder, dir, anyTangent(dir).applyAxisAngle(dir, rand(6.28)));
    root.add(holder); palms.push({ dir, holder, mesh, ph: rand(6.28) });
  }

  // ---------- primitives in orbit: the early-90s raytracer's whole vocabulary ----------
  const geos = {
    sphere: new THREE.SphereGeometry(1, 32, 20), cone: new THREE.ConeGeometry(0.8, 2, 32), pyramid: new THREE.ConeGeometry(1, 1.5, 4),
    cube: new THREE.BoxGeometry(1.5, 1.5, 1.5), torus: new THREE.TorusGeometry(1, 0.34, 16, 40), prism: new THREE.CylinderGeometry(0.9, 0.9, 2.2, 3),
    rod: new THREE.CylinderGeometry(0.035, 0.035, 5.4, 6),
  };
  const prims = [];
  function addPrim(kind, mat, size, radius) {
    const obj = new THREE.Mesh(geos[kind], mat); obj.scale.setScalar(size);
    const axis = randDir(); const base = anyTangent(axis).applyAxisAngle(axis, rand(6.28)).multiplyScalar(radius);
    obj.rotation.set(rand(6.28), rand(6.28), rand(6.28));
    root.add(obj);
    const p = { obj, axis, base, speed: rand(0.03, 0.11) * (Math.random() < 0.5 ? -1 : 1) * (40 / radius), spin: V(rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5)), size };
    prims.push(p); return p;
  }
  const recipe = [
    ['sphere', chrome], ['sphere', chrome], ['sphere', chrome], ['sphere', goldChrome], ['sphere', checked], ['sphere', marbled], ['sphere', pick(glossy)],
    ['cone', striped], ['cone', striped], ['cone', striped], ['cone', pick(glossy)],
    ['pyramid', chrome], ['pyramid', pick(glossy)], ['pyramid', marbled],
    ['cube', checked], ['cube', pick(glossy)], ['cube', chrome], ['cube', marbled],
    ['torus', chrome], ['torus', pick(glossy)], ['torus', goldChrome],
    ['prism', pick(glossy)], ['prism', chrome],
  ];
  for (const [kind, mat] of recipe) addPrim(kind, mat, rand(1.1, 3.2), R + rand(8, 30));
  // a few very large ones, far away, for the sense of something enormous going on elsewhere
  addPrim('sphere', chrome, 16, 120); addPrim('cone', striped, 13, 150); addPrim('torus', glossy[0], 18, 170); addPrim('cube', checked, 12, 135); addPrim('pyramid', goldChrome, 15, 160);
  // striped cones speared by thin coloured rods
  for (const p of prims) {
    if (p.obj.geometry !== geos.cone || p.obj.material !== striped) continue;
    const rod = new THREE.Mesh(geos.rod, pick(neon)); rod.rotation.set(rand(0.4, 1.2), 0, rand(0.4, 1.2)); p.obj.add(rod);
  }

  // ---------- neon laser-line triangles ----------
  const triGeo = new THREE.TorusGeometry(1, 0.022, 6, 3);
  const tris = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group(); const n = 1 + ((Math.random() * 3) | 0); const mat = pick(neon);
    for (let j = 0; j < n; j++) { const m = new THREE.Mesh(triGeo, j === 1 ? pick(neon) : mat); m.scale.setScalar(1 - j * 0.24); m.position.z = j * 0.5; g.add(m); }
    const dir = randDir(); const s = rand(2.2, 6.5); g.scale.setScalar(s);
    place(g, dir, rand(4, 26) + s); orient(g, dir, anyTangent(dir).applyAxisAngle(dir, rand(6.28)));
    root.add(g); tris.push({ g, spin: rand(-0.35, 0.35), bob: rand(6.28), dir, h: g.position.length() - R });
  }

  // ---------- things standing on the ground ----------
  const ground = [];
  for (let i = 0; i < 7; i++) {
    const dir = randDir(); const holder = new THREE.Group();
    const cone = new THREE.Mesh(geos.cone, striped); cone.scale.setScalar(rand(1.1, 1.9)); cone.position.y = cone.scale.y; cone.rotation.z = rand(-0.25, 0.25); holder.add(cone);
    const rod = new THREE.Mesh(geos.rod, pick(neon)); rod.position.y = cone.scale.y * 1.1; rod.rotation.set(rand(0.5, 1.3), rand(6.28), rand(0.5, 1.3)); holder.add(rod);
    place(holder, dir, 0); orient(holder, dir, anyTangent(dir).applyAxisAngle(dir, rand(6.28)));
    root.add(holder); ground.push({ dir, holder });
  }
  for (let i = 0; i < 6; i++) {
    const dir = randDir(); const s = rand(0.9, 1.7);
    const ball = new THREE.Mesh(geos.sphere, i % 2 ? chrome : pick([checked, marbled, goldChrome])); ball.scale.setScalar(s);
    place(ball, dir, s); root.add(ball); ground.push({ dir, holder: ball, ball: true, s, ph: rand(6.28) });
  }

  const _a = V();
  function update(dt, rdt) {
    const t = G.time;
    for (const p of prims) {
      p.obj.position.copy(p.base).applyAxisAngle(p.axis, t * p.speed);
      p.obj.rotation.x += p.spin.x * rdt; p.obj.rotation.y += p.spin.y * rdt; p.obj.rotation.z += p.spin.z * rdt;
    }
    for (const tr of tris) { tr.g.rotateZ(tr.spin * rdt); tr.g.position.copy(tr.dir).multiplyScalar(R + tr.h + Math.sin(t * 0.7 + tr.bob) * 0.8); }
    for (const p of palms) { p.mesh.rotation.z = Math.sin(t * 0.9 + p.ph) * 0.035; p.mesh.rotation.x = Math.sin(t * 0.7 + p.ph * 1.7) * 0.03; }
    for (const o of ground) if (o.ball) o.holder.position.copy(o.dir).multiplyScalar(R + o.s + Math.abs(Math.sin(t * 1.4 + o.ph)) * 0.6);
  }

  return { update, root, prims, tris, palms, ground, mats: { chrome, goldChrome, glossy, striped, checked, marbled, silhouette, neon }, geos, textures: { stripeTex, checkTex, marbleTex } };
}
