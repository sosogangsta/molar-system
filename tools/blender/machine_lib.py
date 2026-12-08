# MOLAR SYSTEM -- "Machine" kit: articulated pinball / marble-run / chain-reaction parts.
# Built with the same Obj DSL + palette as the menagerie (odd_lib.py) but finished differently:
# every part keeps real game units, has its object origin on its pivot, is parented to one Empty per
# assembly (mach_<assembly>) and lives in the 'Machine' collection.  Nothing outside 'Machine' is touched.
#
# Rebuild everything from Blender's Python console:
#   exec(open('/Volumes/KNO0002/GAME/3D_TEST/tools/blender/machine_run.py').read())
#
# Axes (assembly-local): +X = marble travel, +Z = up, +-Y across, floor z = 0.  1 unit = 1 game unit.
import bpy, bmesh, json, os, struct, traceback
from math import sin, cos, pi, radians, degrees, atan2, sqrt, acos
from mathutils import Vector, Matrix

S = '/Volumes/KNO0002/GAME/3D_TEST/tools/blender/'
OUT_GLB = '/Volumes/KNO0002/GAME/3D_TEST/assets/models/machine.glb'
OUT_JSON = '/Volumes/KNO0002/GAME/3D_TEST/assets/models/machine.json'

G = {'__name__': 'odd'}
exec(compile(open(S + 'odd_lib.py').read(), 'odd_lib.py', 'exec'), G)      # only defines things
Obj, get_mat, HEX, T, aim, _Ctx, V = G['Obj'], G['get_mat'], G['HEX'], G['T'], G['aim'], G['_Ctx'], G['V']

# contract: assembly -> part -> pivot (assembly-local).  Order = build order = parking slot.
SPEC = {
    'flipper': {'body': (0, 0, 0)},
    'bumper': {'base': (0, 0, 0), 'cap': (0, 0, 1.5)},
    'sling': {'body': (0, 0, 0), 'arm': (0, 0, 0.8)},
    'target': {'body': (0, 0, 0)},
    'spinner': {'frame': (0, 0, 0), 'vane': (0, 0, 3.0)},
    'post': {'body': (0, 0, 0)},
    'laneguide': {'body': (0, 0, 0)},
    'arch': {'body': (0, 0, 0)},
    'plunger': {'housing': (0, 0, 0), 'rod': (0, 0, 1.3)},
    'saucer': {'body': (0, 0, 0)},
    'rampmouth': {'body': (0, 0, 0)},
    'pipemouth': {'body': (0, 0, 0)},
    'cannon': {'base': (0, 0, 0), 'barrel': (0, 0, 2.4)},
    'seesaw': {'fulcrum': (0, 0, 0), 'plank': (0, 0, 1.6)},
    'tray': {'body': (0, 0, 0)},
    'bridge': {'body': (0, 0, 0)},
    'button': {'base': (0, 0, 0), 'cap': (0, 0, 0.45)},
    'turnstile': {'post': (0, 0, 0), 'rotor': (0, 0, 1.3)},
    'pendulum': {'gantry': (0, 0, 0), 'arm': (0, 0, 9.5)},
    'chomper': {'frame': (0, 0, 0), 'jaw': (0, 0, 3.6)},
    'hammer': {'post': (0, 0, 0), 'mallet': (0, 0, 4.0)},
    'boot': {'post': (0, 0, 0), 'leg': (0, 0, 6.2)},
    'glove': {'box': (0, 0, 0), 'glove': (0, 0, 1.3), 'spring': (0, 0, 1.3)},
    'catapult': {'base': (0, 0, 0), 'arm': (0, 0, 2.6)},
    'weight': {'body': (0, 0, 0)},
    'cage': {'body': (0, 0, 0)},
    'bucket': {'body': (0, 0, 0)},
    'gear': {'body': (0, 0, 0)},
    'lever': {'base': (0, 0, 0), 'stick': (0, 0, 0.6)},
    'crane': {'tower': (0, 0, 0), 'jib': (0, 0, 10), 'magnet': (0, 0, 0)},
    'wheel': {'frame': (0, 0, 0), 'rim': (0, 0, 7.5)},
    'funnel': {'body': (0, 0, 0)},
}
ORDER = list(SPEC)
REG = {}


def asm(name):
    def deco(fn):
        REG[name] = fn
        return fn
    return deco


# ------------------------------------------------------------------ scene plumbing
def mcoll():
    c = bpy.data.collections.get('Machine')
    if c is None:
        c = bpy.data.collections.new('Machine')
        bpy.context.scene.collection.children.link(c)
    return c


def park(index):
    return (300 + 24 * (index % 6), 24 * (index // 6), 0)


def asm_empty(name, index):
    n = 'mach_' + name
    e = bpy.data.objects.get(n)
    if e is None:
        e = bpy.data.objects.new(n, None)
        mcoll().objects.link(e)
    e.location = park(index)
    return e


def _mine(ob):
    return any(c.name == 'Machine' for c in ob.users_collection)


def _drop(ob):
    me0 = ob.data
    bpy.data.objects.remove(ob)
    if me0 and me0.users == 0:
        bpy.data.meshes.remove(me0)


def finish(o, asm_ob, part, pivot=(0, 0, 0)):
    """o: Obj whose geometry is in ASSEMBLY-LOCAL coords, rest pose.  The part's own origin becomes its pivot."""
    name = '%s_%s' % (asm_ob.name, part)
    old = bpy.data.objects.get(name)
    if old is not None and _mine(old):
        _drop(old)
    pv = Vector(pivot)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(Vector(v) - pv) for v in o.v], [], o.f)
    for m in o.mats:
        me.materials.append(get_mat(m))
    me.polygons.foreach_set('material_index', o.fmi)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.update()
    ob = bpy.data.objects.new(name, me)
    mcoll().objects.link(ob)
    ob.parent = asm_ob
    ob.location = pv
    return ob


def _bounds(ob):
    vs = [v.co + ob.location for v in ob.data.vertices]
    mn = [round(min(v[i] for v in vs), 3) for i in range(3)]
    mx = [round(max(v[i] for v in vs), 3) for i in range(3)]
    return mn, mx


def build(names=None):
    rep = []
    total = 0
    for name in (names or ORDER):
        fn = REG.get(name)
        if fn is None:
            rep.append('%-10s NOT REGISTERED' % name)
            continue
        try:
            parts = fn()
        except Exception as ex:
            rep.append('%s ERROR %r\n%s' % (name, ex, traceback.format_exc(limit=6)))
            continue
        e = asm_empty(name, ORDER.index(name))
        keep = set()
        for part, pv in SPEC[name].items():
            if part not in parts:
                rep.append('%s_%s MISSING' % (name, part))
                continue
            ob = finish(parts[part], e, part, pv)
            keep.add(ob.name)
            n = len(ob.data.polygons)
            total += n
            mn, mx = _bounds(ob)
            flag = '' if n <= 1200 else '   <<< OVER CAP'
            rep.append('%-20s %4d  min %s max %s  %s%s' % (name + '_' + part, n, mn, mx, ','.join(parts[part].mats), flag))
        for ch in list(e.children):
            if ch.name not in keep and _mine(ch):
                _drop(ch)
    rep.append('batch tris %d' % total)
    print('\n'.join(rep))


# ------------------------------------------------------------------ extra primitives (all add through Obj.add)
def prism(o, mat, poly, z0, z1, top=None, bot=None, pos=(0, 0, 0), rot=(0, 0, 0), fm=None):
    """polygon [(x,y)...] in local XY extruded z0..z1.  mat = wall colour, top / bot override the caps."""
    bm = bmesh.new()
    lay = bm.faces.layers.int.new('t')
    a = [bm.verts.new((x, y, z0)) for x, y in poly]
    b = [bm.verts.new((x, y, z1)) for x, y in poly]
    n = len(poly)
    f = bm.faces.new(a[::-1])
    f[lay] = 2
    f = bm.faces.new(b)
    f[lay] = 1
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((a[i], a[j], b[j], b[i]))
        f[lay] = 0
    o.add(bm, [mat, top or mat, bot or mat], T(pos, rot), fm)


def revolve(o, mats, prof, seg=12, pos=(0, 0, 0), rot=(0, 0, 0), sc=1.0, a0=0.0, fm=None, closed=True):
    """prof [(r,z)...] spun round local Z with NO caps.  closed=True joins the last point back to the first,
    so a wall with thickness (pipe, bowl, rim) comes out watertight.  mats: one colour or one per profile span."""
    ml = [mats] if isinstance(mats, str) else list(mats)
    bm = bmesh.new()
    lay = bm.faces.layers.int.new('t')
    rings = []
    for (r, z) in prof:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * cos(radians(a0) + 2 * pi * i / seg), r * sin(radians(a0) + 2 * pi * i / seg), z)) for i in range(seg)])
    n = len(rings)
    for bi in range(n if closed else n - 1):
        a, b = rings[bi], rings[(bi + 1) % n]
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                f = bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                f = bm.faces.new((a[i], a[j], b[0]))
            else:
                f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f[lay] = bi % len(ml)
    o.add(bm, ml, T(pos, rot, sc), fm)


def loft(o, mats, secs, band=None, caps=True, fm=None):
    """secs: list of closed sections (same point count, 3D points).  band[i] = colour index of span i."""
    ml = [mats] if isinstance(mats, str) else list(mats)
    bm = bmesh.new()
    lay = bm.faces.layers.int.new('t')
    R = [[bm.verts.new(p) for p in s] for s in secs]
    n = len(secs[0])
    for i in range(len(R) - 1):
        for k in range(n):
            j = (k + 1) % n
            f = bm.faces.new((R[i][k], R[i][j], R[i + 1][j], R[i + 1][k]))
            f[lay] = band[i] if band else 0
    if caps:
        f = bm.faces.new(R[0][::-1])
        f[lay] = band[0] if band else 0
        f = bm.faces.new(R[-1])
        f[lay] = band[-1] if band else 0
    o.add(bm, ml, None, fm)


def stripebar(o, mats, x0, x1, n, y0, y1, z0, z1):
    """box x0..x1 cut into n stripes along X, colours cycling through mats."""
    secs = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        secs.append([(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)])
    loft(o, mats, secs, band=[i % len(mats) for i in range(n)])


def holed(o, mats, outer, inner, d0, d1, axis='x'):
    """plate with a hole.  outer / inner: matched loops [(u,v)...] (same count, same angular order) extruded
    d0..d1 along axis.  axis 'x': (u,v)=(y,z)   'y': (u,v)=(x,z)   'z': (u,v)=(x,y).
    mats = [outer wall, d0 face, d1 face, hole wall] (or one colour)."""
    ml = [mats] * 4 if isinstance(mats, str) else list(mats)

    def P(d, u, v):
        return (d, u, v) if axis == 'x' else ((u, d, v) if axis == 'y' else (u, v, d))
    bm = bmesh.new()
    lay = bm.faces.layers.int.new('t')
    O0 = [bm.verts.new(P(d0, u, v)) for u, v in outer]
    O1 = [bm.verts.new(P(d1, u, v)) for u, v in outer]
    I0 = [bm.verts.new(P(d0, u, v)) for u, v in inner]
    I1 = [bm.verts.new(P(d1, u, v)) for u, v in inner]
    n = len(outer)
    for k in range(n):
        j = (k + 1) % n
        for quad, t in (((O0[k], O0[j], O1[j], O1[k]), 0), ((O0[k], I0[k], I0[j], O0[j]), 1),
                        ((O1[k], O1[j], I1[j], I1[k]), 2), ((I0[k], I1[k], I1[j], I0[j]), 3)):
            f = bm.faces.new(quad)
            f[lay] = t
    o.add(bm, ml, None)


def rectloop(u0, u1, v0, v1, uc=None, vc=None):
    """8 points round a rectangle starting at 0 deg (corners + edge points), matched to circ(n=8)."""
    uc = (u0 + u1) / 2 if uc is None else uc
    vc = (v0 + v1) / 2 if vc is None else vc
    return [(u1, vc), (u1, v1), (uc, v1), (u0, v1), (u0, vc), (u0, v0), (uc, v0), (u1, v0)]


def circ(uc, vc, r, n=8, a0=0.0, rv=None):
    rv = r if rv is None else rv
    return [(uc + r * cos(radians(a0) + 2 * pi * k / n), vc + rv * sin(radians(a0) + 2 * pi * k / n)) for k in range(n)]


def capsule2(R, r, d, nb=6, ns=4):
    """tapered capsule outline (CCW): circle R at the origin, circle r at (d,0), joined by their tangents."""
    ph = acos((R - r) / d)
    pts = []
    for i in range(nb + 1):
        a = ph + (2 * pi - 2 * ph) * i / nb
        pts.append((R * cos(a), R * sin(a)))
    for i in range(ns + 1):
        a = -ph + 2 * ph * i / ns
        pts.append((d + r * cos(a), r * sin(a)))
    return pts


def hull_round(P, R, n=3):
    """rounded outline (CCW) at distance R round the convex CCW polygon P [(x,y)...] (2 points = a stadium)."""
    out = []
    m = len(P)
    for i in range(m):
        p, v, q = Vector(P[i - 1]), Vector(P[i]), Vector(P[(i + 1) % m])
        d1 = (v - p).normalized()
        d2 = (q - v).normalized()
        a1 = atan2(-d1.x, d1.y)
        a2 = atan2(-d2.x, d2.y)
        while a2 <= a1 + 1e-9:
            a2 += 2 * pi
        for k in range(n + 1):
            a = a1 + (a2 - a1) * k / n
            out.append((v.x + R * cos(a), v.y + R * sin(a)))
    return out


def beam(o, mat, p0, p1, w, h=None, up=(0, 0, 1)):
    """square / rectangular bar from p0 to p1: w across, h along up."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    with o.face((p0 + p1) / 2, d, up):
        o.box(mat, (0, 0, 0), (w, d.length, w if h is None else h))


def tooth(o, pos, w, d, h, mat='enamel', down=False, bands=3, rot=(0, 0, 0)):
    """chunky square tooth: root at pos, w wide (local Y), d deep (local X), h long (local +Z, or -Z if down)."""
    prof = [(0.62, 0), (0.7071, 0.25), (0.66, 0.7), (0.4, 1.0)] if bands == 3 else [(0.64, 0), (0.7071, 0.45), (0.42, 1.0)]
    with o.at(pos, rot):
        o.lathe(mat, (0, 0, 0), prof, 4, rot=(180 if down else 0, 0, 0), sc=(d, w, h), a0=45)


def basis(o, pos, x, y, z):
    """context: local axes x,y,z (world vectors) at pos."""
    M = Matrix((Vector(x), Vector(y), Vector(z))).transposed().to_4x4()
    M.translation = Vector(pos)
    return _Ctx(o, M)


# ------------------------------------------------------------------ checks
def machine_objects():
    return list(mcoll().objects)


def verify(names=None):
    """origin == contract pivot, bounding boxes, triangle counts, open edges, inside-out shells."""
    bad = []
    data = {}
    tot = 0
    for name in (names or ORDER):
        e = bpy.data.objects.get('mach_' + name)
        if e is None or not _mine(e):
            bad.append('missing assembly ' + name)
            continue
        data[name] = {'parts': {}}
        kids = {c.name for c in e.children}
        want = {'mach_%s_%s' % (name, p) for p in SPEC[name]}
        if kids != want:
            bad.append('%s children %s != %s' % (name, sorted(kids), sorted(want)))
        for part, pv in SPEC[name].items():
            ob = bpy.data.objects.get('mach_%s_%s' % (name, part))
            if ob is None:
                bad.append('missing part %s_%s' % (name, part))
                continue
            if ob.parent is not e:
                bad.append('%s wrong parent' % ob.name)
            if (ob.location - Vector(pv)).length > 1e-6 or tuple(ob.rotation_euler) != (0, 0, 0) or tuple(ob.scale) != (1, 1, 1):
                bad.append('%s transform %s (pivot should be %s)' % (ob.name, tuple(ob.location), pv))
            me = ob.data
            n = len(me.polygons)
            tot += n
            if n > 1200:
                bad.append('%s over cap %d' % (ob.name, n))
            bm = bmesh.new()
            bm.from_mesh(me)
            nb = sum(1 for ed in bm.edges if len(ed.link_faces) == 1)
            nm = sum(1 for ed in bm.edges if len(ed.link_faces) > 2)
            lo = sum(1 for v in bm.verts if not v.link_faces) + sum(1 for ed in bm.edges if not ed.link_faces)
            # signed volume per island
            seen = set()
            neg = 0
            for f0 in bm.faces:
                if f0.index in seen:
                    continue
                stack = [f0]
                seen.add(f0.index)
                vol = 0.0
                while stack:
                    f = stack.pop()
                    vs = [v.co for v in f.verts]
                    vol += vs[0].dot(vs[1].cross(vs[2])) / 6.0
                    for ed in f.edges:
                        for g in ed.link_faces:
                            if g.index not in seen:
                                seen.add(g.index)
                                stack.append(g)
                if vol < -1e-7:
                    neg += 1
            bm.free()
            if nb or nm or lo or neg:
                bad.append('%s boundary_edges=%d nonmanifold=%d loose=%d inside_out_shells=%d' % (ob.name, nb, nm, lo, neg))
            mn, mx = _bounds(ob)
            data[name]['parts'][part] = {'node': ob.name, 'pivot': [float(x) for x in pv], 'min': mn, 'max': mx, 'tris': n}
    print('verify: %d assemblies, %d tris, %d problems' % (len(data), tot, len(bad)))
    for b in bad:
        print('  !!', b)
    return data, bad


def write_json(path=OUT_JSON):
    data, bad = verify()
    doc = {'units': 'game', 'axes': 'blender: +X forward, +Z up',
           'gltf_axes': 'file is Y-up: gltf x = blender x, gltf y = blender z, gltf z = -blender y',
           'assemblies': data}
    with open(path, 'w') as fh:
        json.dump(doc, fh, indent=1)
    print('wrote', path)
    return bad


def export(path=OUT_GLB):
    """export ONLY the Machine collection.  Assembly empties are moved to the origin for the export
    (so every mach_<assembly> node is identity in the file) and parked again afterwards."""
    vl = bpy.context.view_layer
    prev_sel = list(bpy.context.selected_objects)
    prev_act = vl.objects.active
    objs = machine_objects()
    emp = [o for o in objs if o.type == 'EMPTY']
    saved = {o.name: o.location.copy() for o in emp}
    keys = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    want = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                export_animations=False, export_cameras=False, export_lights=False, export_extras=False,
                export_materials='EXPORT', export_normals=True, export_texcoords=False, export_skins=False,
                export_morph=False)
    kw = {k: v for k, v in want.items() if k in keys}
    skipped = sorted(set(want) - set(kw))
    try:
        for o in prev_sel:
            o.select_set(False)
        for o in emp:
            o.location = (0, 0, 0)
        for o in objs:
            o.select_set(True)
        vl.objects.active = emp[0]
        vl.update()
        res = bpy.ops.export_scene.gltf(**kw)
    finally:
        for o in objs:
            o.select_set(False)
        for o in emp:
            o.location = saved[o.name]
        for o in prev_sel:
            o.select_set(True)
        vl.objects.active = prev_act
        vl.update()
    print('export', res, 'bytes', os.path.getsize(path), 'unsupported kwargs', skipped)


# ------------------------------------------------------------------ review layout (temporary; repark() undoes it)
def review(names, cols=2, gap=1.0, ox=300.0, oy=-120.0):
    """pack the named assemblies into a tight grid (far from everything) so a batch fits one picture."""
    repark()
    info = []
    for name in names:
        e = bpy.data.objects.get('mach_' + name)
        if e is None:
            continue
        mn = [1e9] * 3
        mx = [-1e9] * 3
        for ch in e.children:
            a, b = _bounds(ch)
            mn = [min(mn[i], a[i]) for i in range(3)]
            mx = [max(mx[i], b[i]) for i in range(3)]
        info.append((e, mn, mx))
    out = []
    y = oy
    for r in range(0, len(info), cols):
        row = info[r:r + cols]
        x = ox
        dy = max(mx[1] - mn[1] for (e, mn, mx) in row)
        for (e, mn, mx) in row:
            e.location = (x - mn[0], y - mx[1], 0)
            x += (mx[0] - mn[0]) + gap
            out += [c.name for c in e.children]
        y -= dy + gap
    bpy.context.view_layer.update()
    return out


def repark():
    for i, name in enumerate(ORDER):
        e = bpy.data.objects.get('mach_' + name)
        if e is not None and _mine(e):
            e.location = park(i)
    bpy.context.view_layer.update()
