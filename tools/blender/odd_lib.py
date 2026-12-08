import bpy, bmesh, math, traceback
from math import sin, cos, pi, radians, degrees, atan2, sqrt
from mathutils import Vector, Matrix, Euler
V = lambda *a: Vector(a[0]) if len(a) == 1 else Vector(a)

HEX = dict(cream='F2E6C8', white='F7F7F2', enamel='FFFBEA', black='17161A', ink='2B2748', maw='6E1A2A',
           lips='E8566B', pink='F7A8BC', red='D9382F', orange='F28C2A', gold='F5C63C', leaf='5FB45A',
           teal='2FA5A0', blue='5B7FD9', sky='A9D4F2', violet='8D6CC9', wood='9A6A3F', flesh='F2B693',
           grey='8C8F99', steel='C5CBD3', choc='5A3520', mint='A8E6CF', tan='D9B77E', glow='FFE27A')
ROUGH = dict(enamel=0.5, steel=0.5, black=0.55, lips=0.5, glow=0.6)
MERGE = [('enamel', 'white'), ('ink', 'black'), ('steel', 'grey'), ('maw', 'black'), ('choc', 'wood'),
         ('pink', 'lips'), ('mint', 'leaf'), ('sky', 'blue'), ('tan', 'wood'), ('cream', 'white'),
         ('gold', 'orange'), ('violet', 'blue'), ('teal', 'leaf'), ('grey', 'white'), ('red', 'lips')]
PANEL = dict(wood='choc', red='maw', blue='ink', teal='ink', leaf='teal', cream='tan', white='sky',
             violet='ink', orange='red', gold='orange', pink='lips', tan='wood', choc='wood', grey='steel')


def lin(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def hexc(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def get_mat(key):
    name = 'odd_' + key
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(b.outputs[0], out.inputs[0])
    c = lin(hexc(HEX[key]))
    b.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1.0)
    b.inputs['Roughness'].default_value = ROUGH.get(key, 0.68)
    b.inputs['Metallic'].default_value = 0.0
    if key == 'glow':
        try:
            b.inputs['Emission Color'].default_value = (c[0], c[1], c[2], 1.0)
            b.inputs['Emission Strength'].default_value = 1.5
        except Exception as e:
            print('emission', e)
    m.diffuse_color = (c[0], c[1], c[2], 1.0)
    return m


def T(pos=(0, 0, 0), rot=(0, 0, 0), sc=1.0):
    if isinstance(sc, (int, float)):
        sc = (sc, sc, sc)
    R = Euler((radians(rot[0]), radians(rot[1]), radians(rot[2])), 'XYZ').to_matrix().to_4x4()
    S = Matrix.Diagonal((sc[0], sc[1], sc[2], 1.0))
    return Matrix.Translation(Vector(pos)) @ R @ S


def aim(pos, d=(0, -1, 0), up=(0, 0, 1)):
    """frame whose local -Y points along d and local Z is as close to up as possible"""
    y = -Vector(d).normalized()
    u = Vector(up)
    x = y.cross(u)
    if x.length < 1e-4:
        x = y.cross(Vector((0, 1, 0)))
    if x.length < 1e-4:
        x = Vector((1, 0, 0))
    x.normalize()
    z = x.cross(y).normalized()
    M = Matrix((x, y, z)).transposed().to_4x4()
    M.translation = Vector(pos)
    return M


def arc(c, rx, rz=None, a0=0, a1=180, n=8, plane='xz'):
    rz = rx if rz is None else rz
    c = Vector(c)
    out = []
    for i in range(n + 1):
        a = radians(a0 + (a1 - a0) * i / n)
        u, w = rx * cos(a), rz * sin(a)
        if plane == 'xz':
            out.append(c + Vector((u, 0, w)))
        elif plane == 'xy':
            out.append(c + Vector((u, w, 0)))
        else:
            out.append(c + Vector((0, u, w)))
    return out


def bez(p0, p1, p2, n=6):
    p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
    return [p0 * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + p2 * t * t for t in [i / n for i in range(n + 1)]]


def zband(a, b, z0, z1, n):
    return lambda c: (a, b)[int(max(0, min(0.9999, (c.z - z0) / (z1 - z0))) * n) % 2]


class _Ctx:
    def __init__(s, o, M):
        s.o = o
        s.M = M

    def __enter__(s):
        s.o.st.append(s.o.st[-1] @ s.M)
        return s.o

    def __exit__(s, *a):
        s.o.st.pop()


class Obj:
    def __init__(s):
        s.v = []
        s.f = []
        s.fmi = []
        s.mats = []
        s.st = [Matrix.Identity(4)]

    def mi(s, k):
        if k not in HEX:
            raise KeyError('unknown colour ' + str(k))
        if k not in s.mats:
            s.mats.append(k)
        return s.mats.index(k)

    def at(s, pos=(0, 0, 0), rot=(0, 0, 0), sc=1.0):
        return _Ctx(s, T(pos, rot, sc))

    def face(s, pos, d=(0, -1, 0), up=(0, 0, 1)):
        return _Ctx(s, aim(pos, d, up))

    def add(s, bm, mat, M=None, fm=None):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-7)
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        W = s.st[-1] if M is None else s.st[-1] @ M
        flip = W.determinant() < 0
        base = len(s.v)
        bm.verts.index_update()
        s.v.extend(W @ v.co for v in bm.verts)
        lay = bm.faces.layers.int.get('t')
        single = isinstance(mat, str)
        for f in bm.faces:
            ids = [base + v.index for v in f.verts]
            if flip:
                ids.reverse()
            if fm:
                k = fm(f.calc_center_median())
            elif single:
                k = mat
            else:
                k = mat[f[lay] % len(mat)] if lay else mat[0]
            s.f.append(ids)
            s.fmi.append(s.mi(k))
        bm.free()

    # ---------------- primitives ----------------
    def ball(s, mat, pos, r=1.0, sub=2, rot=(0, 0, 0), fm=None):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        s.add(bm, mat, T(pos, rot, r), fm)

    def box(s, mat, pos, size, rot=(0, 0, 0), fm=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        s.add(bm, mat, T(pos, rot, size), fm)

    def cyl(s, mat, pos, r, h, seg=8, rot=(0, 0, 0), r2=None, sc=(1, 1, 1), fm=None, c=False):
        """base at pos, axis local +Z (rot=(90,0,0) points it at -Y, rot=(0,90,0) at +X). c=True centres it."""
        bm = bmesh.new()
        r2 = r if r2 is None else r2
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r2, depth=h)
        if not c:
            bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
        s.add(bm, mat, T(pos, rot, sc), fm)

    def cone(s, mat, pos, r, h, seg=8, rot=(0, 0, 0), sc=(1, 1, 1), fm=None):
        s.cyl(mat, pos, r, h, seg, rot, 0.0, sc, fm)

    def lathe(s, mat, pos, prof, seg=8, rot=(0, 0, 0), sc=1.0, fm=None, a0=0.0, around=0, along=0, bands=False, sweep=360, cut=None):
        """prof: [(r,z)...] bottom to top, spun round local Z. r=0 ends make points, r>0 ends get flat caps.
        sweep<360 leaves a wedge missing (profile must start and end at r=0); cut = colour of the cut faces."""
        bm = bmesh.new()
        lay = bm.faces.layers.int.new('t')
        full = sweep >= 360
        cols = seg if full else seg + 1
        rings = []
        for (r, z) in prof:
            if r <= 1e-6:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * cos(radians(a0 + sweep * i / seg)), r * sin(radians(a0 + sweep * i / seg)), z)) for i in range(cols)])
        for bi, (a, b) in enumerate(zip(rings, rings[1:])):
            for i in range(seg):
                j = (i + 1) % seg if full else i + 1
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    f = bm.faces.new((a[0], b[i], b[j]))
                elif len(b) == 1:
                    f = bm.faces.new((a[i], a[j], b[0]))
                else:
                    f = bm.faces.new((a[i], a[j], b[j], b[i]))
                f[lay] = bi if bands else (((i * around // seg) % 2) if around else (((bi // along) % 2) if along else 0))
        if full:
            if len(rings[0]) > 1:
                bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 1:
                bm.faces.new(rings[-1])
        else:
            ml = [mat] if isinstance(mat, str) else list(mat)
            ml.append(cut or ml[0])
            mat = ml
            c0 = []
            c1 = []
            for ring in rings:
                if not c0 or c0[-1] is not ring[0]:
                    c0.append(ring[0])
                if not c1 or c1[-1] is not ring[-1]:
                    c1.append(ring[-1])
            f = bm.faces.new(c0)
            f[lay] = len(ml) - 1
            f = bm.faces.new(c1[::-1])
            f[lay] = len(ml) - 1
        s.add(bm, mat, T(pos, rot, sc), fm)

    def tube(s, mat, pts, r, seg=6, cap=True, closed=False, sx=(1, 1), up=None, fm=None, around=0, along=0):
        """swept tube. r scalar or per-point list (0 makes a point). sx squashes the section (along up, across)."""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rs = list(r) if isinstance(r, (list, tuple)) else [r] * n
        tan = []
        for i in range(n):
            if closed:
                t = pts[(i + 1) % n] - pts[i - 1]
            elif i == 0:
                t = pts[1] - pts[0]
            elif i == n - 1:
                t = pts[-1] - pts[-2]
            else:
                t = pts[i + 1] - pts[i - 1]
            tan.append(t.normalized())
        t0 = tan[0]
        u = Vector(up) if up is not None else (Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((0, 1, 0)))
        nrm = u - t0 * u.dot(t0)
        if nrm.length < 1e-5:
            nrm = t0.orthogonal()
        nrm.normalize()
        bm = bmesh.new()
        lay = bm.faces.layers.int.new('t')
        rings = []
        for i in range(n):
            t = tan[i]
            if i > 0:
                q = tan[i - 1].rotation_difference(t)
                nrm = q @ nrm
                nrm = (nrm - t * nrm.dot(t)).normalized()
            b = t.cross(nrm)
            rings.append([bm.verts.new(pts[i] + (nrm * cos(2 * pi * k / seg) * sx[0] + b * sin(2 * pi * k / seg) * sx[1]) * rs[i]) for k in range(seg)])
        m = n if closed else n - 1
        for i in range(m):
            a = rings[i]
            b2 = rings[(i + 1) % n]
            for k in range(seg):
                j = (k + 1) % seg
                f = bm.faces.new((a[k], a[j], b2[j], b2[k]))
                f[lay] = ((k * around // seg) % 2) if around else (((i // along) % 2) if along else 0)
        if cap and not closed:
            if rs[0] > 1e-6:
                bm.faces.new(rings[0][::-1])
            if rs[-1] > 1e-6:
                bm.faces.new(rings[-1])
        s.add(bm, mat, None, fm)

    def rod(s, mat, p0, p1, r, seg=6, r2=None):
        s.tube(mat, [p0, p1], [r, r if r2 is None else r2], seg)

    def ring(s, mat, pos, rx, rz=None, r=0.05, seg=12, tseg=6, rot=(0, 0, 0), a0=0, a1=360, sx=(1, 1)):
        """torus / arc in local XZ plane (hole faces -Y). rot=(90,0,0) lays it flat."""
        rz = rx if rz is None else rz
        full = (a1 - a0) >= 360
        n = seg if full else seg + 1
        pts = [Vector((rx * cos(radians(a0 + (a1 - a0) * i / seg)), 0, rz * sin(radians(a0 + (a1 - a0) * i / seg)))) for i in range(n)]
        with s.at(pos, rot):
            s.tube(mat, pts, r, tseg, closed=full, up=(0, 1, 0), sx=sx)

    def slab(s, mat, poly, th, pos=(0, 0, 0), rot=(0, 0, 0), sc=1.0, fm=None):
        """polygon [(x,z)...] in local XZ plane, extruded th along Y (centred)."""
        bm = bmesh.new()
        a = [bm.verts.new((x, -th / 2, z)) for x, z in poly]
        b = [bm.verts.new((x, th / 2, z)) for x, z in poly]
        n = len(poly)
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], b[i], b[j], a[j]))
        s.add(bm, mat, T(pos, rot, sc), fm)

    # ---------------- house-style features ----------------
    def eye(s, pos, r, d=(0, -1, 0), iris='teal', lid=None, lidamt=0.5, sub=2, up=(0, 0, 1), pupil=0.26):
        sg = 8 if sub >= 2 else 6
        with s.face(pos, d, up):
            s.ball('white', (0, 0, 0), r, sub)
            s.cyl(iris, (0, -r * 0.78, 0), r * 0.54, r * 0.17, sg, rot=(90, 0, 0))
            s.cyl('black', (0, -r * 0.9, 0), r * pupil, r * 0.11, 6, rot=(90, 0, 0))
            if lid:
                tilt = (lidamt - 0.5) * 120
                s.lathe(lid, (0, 0, 0), [(1.0, 0), (0.87, 0.5), (0.5, 0.87), (0, 1.0)], 8, rot=(tilt, 0, 0), sc=r * 1.13)

    def eyes(s, y, z, dx, r, d=(0, -1, 0), x=0.0, **kw):
        for sx in (-1, 1):
            s.eye((x + sx * dx, y, z), r, d, **kw)

    def dot(s, pos, r, mat='black'):
        s.ball(mat, pos, r, 1)

    def mouth(s, pos, w, h, d=(0, -1, 0), teeth=5, lips='lips', inside='maw', t=None, up=(0, 0, 1), lower=True, tooth='enamel'):
        t = t or min(w, h) * 0.16
        with s.face(pos, d, up):
            s.ring(lips, (0, 0, 0), w / 2, h / 2, t, 12, 5)
            s.cyl(inside, (0, t * 0.9, 0), 1.0, t * 1.2, 10, rot=(90, 0, 0), sc=(w / 2, h / 2, 1))
            if teeth:
                a = w / 2 - t * 0.6
                b = h / 2 - t * 0.6
                tw = 2 * a * 0.9 / teeth
                for i in range(teeth):
                    x = (i - (teeth - 1) / 2) * tw
                    zz = b * sqrt(max(0.0, 1 - (x / a) ** 2))
                    th_ = min(zz * 0.8, h * 0.27)
                    if th_ < h * 0.06:
                        continue
                    s.box(tooth, (x, -t * 0.15, zz - th_ / 2), (tw * 0.86, t, th_))
                    if lower:
                        s.box(tooth, (x, -t * 0.15, -zz + th_ * 0.4), (tw * 0.86, t, th_ * 0.8))

    def teeth(s, pos, w, n, th, d=(0, -1, 0), up=(0, 0, 1), mat='enamel', dep=None, gap=0.14, pointy=False):
        """row of n block teeth along local X centred on pos; th>0 grows up, th<0 hangs down."""
        tw = w / n
        dep = dep or tw * 0.8
        with s.face(pos, d, up):
            for i in range(n):
                x = (i - (n - 1) / 2) * tw
                if pointy:
                    s.cone(mat, (x, 0, 0), tw * 0.5 * (1 - gap), abs(th), 4, rot=(0 if th > 0 else 180, 0, 45))
                else:
                    s.box(mat, (x, 0, th / 2), (tw * (1 - gap), dep, abs(th)))

    def teeth_ring(s, pos, rx, ry, n, size, mat='enamel', a0=0, a1=360, rot=(0, 0, 0), pointy=False, tilt=0):
        """n teeth round an ellipse in local XY; size=(tangent width, radial depth, height); height<0 hangs down."""
        full = (a1 - a0) >= 360
        with s.at(pos, rot):
            for i in range(n):
                a = radians(a0 + (a1 - a0) * (i / n if full else i / max(1, n - 1)))
                p = (rx * cos(a), ry * sin(a), 0)
                ang = degrees(atan2(rx * sin(a), ry * cos(a)))
                with s.at(p, (0, 0, ang - 90)):
                    with s.at((0, 0, 0), (tilt, 0, 0)):
                        if pointy:
                            s.cone(mat, (0, 0, 0), size[0] / 2, abs(size[2]), 4, rot=(0 if size[2] > 0 else 180, 0, 45), sc=(1, size[1] / size[0], 1))
                        else:
                            s.box(mat, (0, 0, size[2] / 2), (size[0], size[1], abs(size[2])))

    def nose(s, pos, sz, d=(0, -1, 0), mat='flesh', up=(0, 0, 1), nostril=True):
        with s.face(pos, d, up):
            s.tube(mat, [(0, 0, sz * 1.0), (0, -sz * 0.3, sz * 0.4), (0, -sz * 0.5, sz * 0.05)], [sz * 0.15, sz * 0.23, sz * 0.28], 6)
            s.ball(mat, (0, -sz * 0.5, 0), (sz * 0.33, sz * 0.33, sz * 0.3))
            for sx in (-1, 1):
                s.ball(mat, (sx * sz * 0.3, -sz * 0.24, -sz * 0.03), sz * 0.22)
                if nostril:
                    s.ball('maw', (sx * sz * 0.17, -sz * 0.4, -sz * 0.22), (sz * 0.1, sz * 0.12, sz * 0.09), 1)

    def cheek(s, pos, r, d=(0, -1, 0), mat='pink'):
        with s.face(pos, d):
            s.cyl(mat, (0, r * 0.15, 0), r, r * 0.4, 8, rot=(90, 0, 0))

    def leg(s, hip, L, skin='flesh', shoe='red', r=None, sr=None, toe=(0, -1, 0), knee=0.08, step=0.0, side=0.0, cap=False, ss=2):
        hip = Vector(hip)
        r = r or L * 0.1
        sr = sr or r * 1.15
        t = Vector(toe).normalized()
        foot = Vector((hip.x + side, hip.y, hip.z - L)) + t * step
        ank = foot + Vector((0, 0, sr * 1.3))
        kn = (hip + ank) / 2 + t * knee * L
        s.tube(skin, [hip, kn, ank], [r * 1.15, r, r * 0.85], 6)
        if cap:
            s.ball(skin, kn, r * 1.35, 1)
        with s.face(foot + Vector((0, 0, sr)), t):
            s.ball(shoe, (0, -sr * 1.0, 0), (sr * 1.2, sr * 2.1, sr), ss)

    def legs(s, z, dx, L, y=0.0, x=0.0, **kw):
        for sx in (-1, 1):
            s.leg((x + sx * dx, y, z), L, **kw)

    def birdleg(s, hip, L, mat='orange', r=None):
        hip = Vector(hip)
        r = r or L * 0.05
        foot = hip - Vector((0, 0, L - r))
        s.rod(mat, hip, foot, r, 5)
        for a in (-35, 0, 35, 180):
            dv = Vector((sin(radians(a)), -cos(radians(a)), 0)) * L * (0.32 if a != 180 else 0.18)
            s.rod(mat, foot, foot + dv, r * 0.9, 4, r * 0.5)

    def arm(s, p0, p1, skin='flesh', r=None, bend=(0, 0, -0.12), hand=True, hr=None):
        p0, p1 = Vector(p0), Vector(p1)
        L = (p1 - p0).length
        r = r or L * 0.09
        mid = (p0 + p1) / 2 + Vector(bend) * L
        s.tube(skin, [p0, mid, p1], [r * 1.1, r, r * 0.9], 6)
        if hand:
            hr = hr or r * 1.9
            hm = skin if hand is True else hand
            s.ball(hm, p1, hr, 2)
            s.ball(hm, p1 + Vector((0, -hr * 0.3, hr * 0.8)), hr * 0.42, 1)

    def finger(s, mat, p0, p1, r, curl=0.0, nail=None, tip=True, cd=(0, -1, 0), seg=5):
        p0, p1 = Vector(p0), Vector(p1)
        a = p1 - p0
        L = a.length
        cd = Vector(cd)
        pm = p0 + a * 0.55 + cd * (curl * L * 0.12)
        pe = p0 + a * (1 - 0.25 * curl) + cd * (curl * L * 0.5)
        s.tube(mat, [p0, pm, pe], [r, r * 0.94, r * 0.78], seg)
        if tip:
            s.ball(mat, pe, r * 0.8, 1)
        if nail:
            dirn = (pe - pm).normalized()
            nd = (-cd - dirn * (-cd).dot(dirn))
            if nd.length < 1e-4:
                nd = Vector((0, 1, 0))
            nd.normalize()
            with s.face(pe - dirn * r * 0.5 + nd * r * 0.62, nd, dirn):
                s.ball(nail, (0, 0, 0), (r * 0.6, r * 0.22, r * 0.85), 1)

    def hand(s, pos, sz, rot=(0, 0, 0), mat='flesh', spread=10, curl=0.0, nail=None, thumb=True, cuff=None, tips=True, mir=False):
        """wrist at pos, fingers along local +Z, palm faces local -Y, thumb on +X. about sz tall."""
        with s.at(pos, rot, (-sz if mir else sz, sz, sz)):
            s.ball(mat, (0, 0, 0.3), (0.235, 0.095, 0.3), 2)
            xs = [-0.165, -0.057, 0.052, 0.16]
            ls = [0.3, 0.4, 0.43, 0.37]
            for i in range(4):
                a = radians((i - 1.5) * spread)
                p0 = Vector((xs[i], 0, 0.5))
                p1 = p0 + Vector((sin(a), 0, cos(a))) * ls[i]
                s.finger(mat, p0, p1, 0.054, curl, nail, tips)
            if thumb:
                s.finger(mat, (0.17, 0, 0.2), (0.43, -0.03, 0.45), 0.064, curl * 0.5, nail, tips)
            if cuff:
                s.cyl(cuff, (0, 0, -0.14), 0.19, 0.22, 8, sc=(1, 0.62, 1))

    def foot(s, pos, L, rot=(0, 0, 0), mat='flesh', nail='pink', ankle=0.5):
        """bare foot: heel at local +Y, toes at -Y, sole on z=0 at pos, ankle stump rising ankle*L."""
        with s.at(pos, rot, L):
            s.ball(mat, (0, -0.05, 0.13), (0.2, 0.42, 0.13), 2)
            s.ball(mat, (0, 0.3, 0.15), (0.17, 0.2, 0.15), 2)
            if ankle:
                s.tube(mat, [(0, 0.28, 0.15), (0, 0.3, 0.15 + ankle * 0.5), (0, 0.3, 0.15 + ankle)], [0.15, 0.13, 0.14], 8)
            xs = [-0.14, -0.045, 0.035, 0.105, 0.165]
            rs = [0.075, 0.058, 0.052, 0.047, 0.042]
            for i in range(5):
                y = -0.47 + i * 0.035
                s.ball(mat, (xs[i], y, rs[i]), (rs[i], rs[i] * 1.3, rs[i]), 1 if i else 2)
                if nail:
                    s.ball(nail, (xs[i], y - rs[i] * 0.5, rs[i] * 1.75), (rs[i] * 0.6, rs[i] * 0.6, rs[i] * 0.2), 1)

    def ear(s, pos, sz, side=1, mat='flesh', inner='pink', rot=(0, 0, 0), sub=2):
        """ear in local XZ plane facing -Y, attached at x=0, sticking out toward +X*side, about sz tall."""
        with s.at(pos, rot, (sz * side, sz, sz)):
            s.ball(mat, (0.25, 0.02, 0.1), (0.25, 0.07, 0.38), 2)
            pts = [Vector((0.25 + 0.24 * cos(radians(a)), -0.03, 0.1 + 0.36 * sin(radians(a)))) for a in (165, 130, 90, 50, 10, -30, -65)]
            s.tube(mat, pts, [0.05, 0.07, 0.075, 0.075, 0.07, 0.065, 0.05], 5)
            s.ball(mat, (0.2, 0, -0.3), (0.15, 0.085, 0.17), 1)
            s.ball(inner, (0.2, -0.045, 0.07), (0.13, 0.05, 0.2), sub)
            s.ball('maw', (0.13, -0.08, 0.0), (0.06, 0.04, 0.09), 1)

    def tongue(s, pts, w, mat='lips', th=0.4, up=None):
        pts = [Vector(p) for p in pts]
        dirn = (pts[-1] - pts[-2]).normalized()
        pts2 = pts + [pts[-1] + dirn * w * 0.28]
        rs = [w / 2] * (len(pts) - 1) + [w * 0.46, w * 0.25]
        s.tube(mat, pts2, rs, 8, sx=(th, 1), up=up)

    def wing(s, mat, pos, sz, side=1, rot=(0, 0, 0), th=0.05):
        poly = [(0, 0.14), (0.35, 0.32), (0.75, 0.3), (1.0, 0.12), (0.84, 0.0), (0.7, -0.14), (0.56, -0.04), (0.42, -0.22), (0.28, -0.1), (0.13, -0.24), (0, -0.12)]
        with s.at(pos, rot, (sz * side, sz, sz)):
            s.slab(mat, poly, th)

    def cap(s, pos, r, h, cols=('blue', 'white'), lean=(0.35, 0, 0), pom='white', brim='white', seg=10):
        p = Vector(pos)
        L = Vector(lean)
        pts = [p, p + Vector((0, 0, h * 0.35)) + L * h * 0.08, p + Vector((0, 0, h * 0.68)) + L * h * 0.4, p + Vector((0, 0, h * 0.82)) + L * h * 0.95]
        s.tube(cols, pts, [r, r * 0.74, r * 0.42, r * 0.14], seg, around=seg)
        if pom:
            s.ball(pom, pts[-1] + L * h * 0.08, r * 0.24, 2)
        if brim:
            s.ring(brim, p, r * 1.02, r * 1.02, r * 0.13, seg, 5, rot=(90, 0, 0))

    def stairs(s, mat, pos, n, w, run, rise, rot=(0, 0, 0), solid=True, th=None, alt=None):
        """climbs toward local +Y; first tread front edge at pos."""
        th = th or rise * 0.5
        with s.at(pos, rot):
            for i in range(n):
                m = alt if (alt and i % 2) else mat
                if solid:
                    s.box(m, (0, (i + 0.5) * run, (i + 1) * rise / 2), (w, run, (i + 1) * rise))
                else:
                    s.box(m, (0, (i + 0.5) * run, (i + 1) * rise - th / 2), (w, run * 1.08, th))

    def spiral(s, mat, pos, n, r0, r1, rise, step=30, th=None, pole=None, start=0, alt=None, rot=(0, 0, 0)):
        th = th or rise * 0.6
        wd = 2 * r1 * sin(radians(step) / 2) * 1.15
        with s.at(pos, rot):
            for i in range(n):
                with s.at((0, 0, (i + 0.5) * rise), (0, 0, start + i * step)):
                    s.slab(alt if (alt and i % 2) else mat, [(r0 * 0.5, -wd * 0.2), (r1, -wd / 2), (r1, wd / 2), (r0 * 0.5, wd * 0.2)], th, rot=(90, 0, 0))
            if pole:
                s.cyl(pole, (0, 0, 0), r0, n * rise + rise, 6)

    def door(s, pos, w, h, mat='wood', rot=(0, 0, 0), th=None, knob='gold', frame=None, panel=None, open=0):
        """door in XZ plane facing -Y, bottom centre at pos; open swings it toward the viewer about its left edge."""
        th = th or w * 0.1
        pm = panel or PANEL.get(mat, mat)
        with s.at(pos, rot):
            if frame:
                fw = w * 0.13
                for sx in (-1, 1):
                    s.box(frame, (sx * (w / 2 + fw / 2), 0, (h + fw) / 2), (fw, th * 1.7, h + fw))
                s.box(frame, (0, 0, h + fw / 2), (w + 2 * fw, th * 1.7, fw))
            with s.at((-w / 2, 0, 0), (0, 0, -open)):
                s.box(mat, (w / 2, 0, h / 2), (w, th, h))
                s.box(pm, (w / 2, -th * 0.5, h * 0.73), (w * 0.62, th * 0.5, h * 0.34))
                s.box(pm, (w / 2, -th * 0.5, h * 0.28), (w * 0.62, th * 0.5, h * 0.36))
                if knob:
                    s.ball(knob, (w * 0.86, -th * 0.9, h * 0.5), w * 0.075, 1)

    def window(s, pos, w, h, frame='white', glass='sky', rot=(0, 0, 0), th=None, cross=True):
        """window centred on pos in XZ plane facing -Y."""
        th = th or w * 0.1
        fw = w * 0.11
        with s.at(pos, rot):
            s.box(glass, (0, 0, 0), (w, th * 0.5, h))
            for sx in (-1, 1):
                s.box(frame, (sx * (w / 2), 0, 0), (fw, th, h + fw))
            for sz in (-1, 1):
                s.box(frame, (0, 0, sz * (h / 2)), (w + fw, th, fw))
            if cross:
                s.box(frame, (0, 0, 0), (fw * 0.6, th * 0.9, h))
                s.box(frame, (0, 0, 0), (w, th * 0.9, fw * 0.6))

    def key(s, pos, L, rot=(0, 0, 0), mat='gold'):
        """upright key in XZ plane: bow ring on top, bits at the bottom toward +X; height about L."""
        with s.at(pos, rot, L):
            s.ring(mat, (0, 0, 0.8), 0.16, 0.16, 0.055, 10, 5)
            s.box(mat, (0, 0, 0.33), (0.08, 0.07, 0.66))
            s.box(mat, (0.1, 0, 0.05), (0.16, 0.055, 0.09))
            s.box(mat, (0.08, 0, 0.21), (0.12, 0.055, 0.08))

    def keyhole(s, pos, sz, d=(0, -1, 0), mat='black', up=(0, 0, 1)):
        with s.face(pos, d, up):
            s.cyl(mat, (0, sz * 0.05, sz * 0.2), sz * 0.3, sz * 0.12, 8, rot=(90, 0, 0))
            s.slab(mat, [(-sz * 0.12, sz * 0.15), (sz * 0.12, sz * 0.15), (sz * 0.24, -sz * 0.5), (-sz * 0.24, -sz * 0.5)], sz * 0.12, pos=(0, -sz * 0.01, 0))

    def zipper(s, p0, p1, w=0.06, n=10, d=(0, -1, 0), tape='ink', teeth='gold', pull=True):
        p0, p1 = Vector(p0), Vector(p1)
        ax = p1 - p0
        L = ax.length
        s.st.append(s.st[-1] @ aim(p0, d, ax))
        s.box(tape, (0, 0, L / 2), (w * 1.7, w * 0.3, L))
        for i in range(n):
            z = (i + 0.5) * L / n
            sx = 1 if i % 2 else -1
            s.box(teeth, (sx * w * 0.2, -w * 0.2, z), (w * 0.75, w * 0.4, L / n * 0.62))
        if pull:
            s.box(teeth, (0, -w * 0.45, L), (w * 1.0, w * 0.55, w * 1.0))
            s.box(teeth, (0, -w * 0.75, L - w * 1.3), (w * 0.55, w * 0.22, w * 1.9))
        s.st.pop()

    def molar(s, pos, sz, mat='enamel', roots=2, rl=None, rot=(0, 0, 0)):
        """molar: neck (crown bottom) at pos, crown sz wide and 0.8 sz tall, roots reach down rl."""
        rl = 0.7 if rl is None else rl / sz
        with s.at(pos, rot, sz):
            q = 1.414
            s.lathe(mat, (0, 0, 0), [(0.36 * q, 0), (0.48 * q, 0.14), (0.5 * q, 0.5), (0.42 * q, 0.7)], 4, a0=45)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    s.ball(mat, (sx * 0.2, sy * 0.2, 0.68), 0.2, 1)
            if roots == 0:
                rp = []
            elif roots == 2:
                rp = [(-0.22, 0), (0.22, 0)]
            elif roots == 3:
                rp = [(-0.22, -0.14), (0.22, -0.14), (0, 0.2)]
            else:
                rp = [(-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)]
            for (x, y) in rp:
                s.tube(mat, [(x, y, 0.12), (x * 1.25, y * 1.25, -rl * 0.5), (x * 1.6, y * 1.6, -rl)], [0.2, 0.15, 0.05], 5)

    def tie(s, pos, L, mat='red', rot=(0, 0, 0), w=None, stripe=None):
        """necktie hanging down from pos (top of knot), in XZ plane facing -Y."""
        w = w or L * 0.3
        with s.at(pos, rot):
            s.slab(mat, [(-w * 0.24, 0), (w * 0.24, 0), (w * 0.15, -L * 0.15), (-w * 0.15, -L * 0.15)], w * 0.26)
            s.slab(mat, [(-w * 0.15, -L * 0.13), (w * 0.15, -L * 0.13), (w * 0.5, -L * 0.8), (0, -L), (-w * 0.5, -L * 0.8)], w * 0.13)
            if stripe:
                for zz in (0.35, 0.55, 0.75):
                    ww = w * (0.3 + 0.7 * (zz - 0.13) / 0.67) * 0.95
                    s.box(stripe, (0, -w * 0.02, -L * zz), (ww, w * 0.14, L * 0.05), rot=(0, 20, 0))

    def bowtie(s, pos, w, mat='red', rot=(0, 0, 0), knot=None):
        with s.at(pos, rot, w):
            for sx in (-1, 1):
                s.slab(mat, [(0, 0.06), (sx * 0.5, 0.26), (sx * 0.5, -0.26), (0, -0.06)], 0.12)
            s.box(knot or mat, (0, 0, 0), (0.16, 0.18, 0.2))

    def cloud(s, pos, sz, mat='white', sub=2):
        with s.at(pos, (0, 0, 0), sz):
            s.ball(mat, (0, 0, 0.02), (0.3, 0.26, 0.26), sub)
            s.ball(mat, (-0.3, 0, -0.05), (0.22, 0.2, 0.18), sub)
            s.ball(mat, (0.3, 0.02, -0.04), (0.24, 0.21, 0.2), sub)
            s.ball(mat, (0.13, -0.03, 0.15), (0.2, 0.2, 0.18), sub)
            s.ball(mat, (-0.14, 0.03, 0.13), (0.19, 0.19, 0.17), sub)

    def house(s, pos, w, d, h, wall='cream', roof='red', door='wood', win='sky', rot=(0, 0, 0), chim=None, rh=None, frame='white'):
        rh = rh or w * 0.5
        with s.at(pos, rot):
            s.box(wall, (0, 0, h / 2), (w, d, h))
            s.slab(roof, [(-w * 0.6, h), (w * 0.6, h), (0, h + rh)], d * 1.12)
            if door:
                s.box(door, (0, -d / 2, h * 0.28), (w * 0.24, w * 0.05, h * 0.56))
                s.ball('gold', (w * 0.07, -d / 2 - w * 0.03, h * 0.28), w * 0.025, 1)
            if win:
                for sx in (-1, 1):
                    s.window((sx * w * 0.31, -d / 2, h * 0.62), w * 0.17, h * 0.24, frame, win, th=w * 0.05, cross=False)
            if chim:
                s.box(chim, (w * 0.28, d * 0.15, h + rh * 0.62), (w * 0.14, w * 0.14, rh * 0.7))

    def wheel(s, pos, r, w, mat='black', hub='grey', rot=(0, 90, 0), seg=10):
        """wheel centred on pos; default axle along X."""
        with s.at(pos, rot):
            s.cyl(mat, (0, 0, 0), r, w, seg, c=True)
            s.cyl(hub, (0, 0, 0), r * 0.42, w * 1.25, 6, c=True)

    def fork(s, pos, L, rot=(0, 0, 0), mat='steel', tines=4):
        """upright fork, handle end at pos, tines up, flat in XZ plane."""
        with s.at(pos, rot, L):
            s.box(mat, (0, 0, 0.27), (0.07, 0.035, 0.54))
            s.slab(mat, [(-0.035, 0.5), (0.035, 0.5), (0.12, 0.66), (0.12, 0.76), (-0.12, 0.76), (-0.12, 0.66)], 0.035)
            for i in range(tines):
                x = -0.1 + 0.2 * i / (tines - 1)
                s.box(mat, (x, 0, 0.87), (0.038, 0.03, 0.26))

    def spoon(s, pos, L, rot=(0, 0, 0), mat='steel'):
        with s.at(pos, rot, L):
            s.box(mat, (0, 0, 0.32), (0.06, 0.035, 0.64))
            s.ball(mat, (0, 0, 0.8), (0.15, 0.05, 0.2), 2)

    def pot(s, pos, r, h, mat='orange', soil='choc'):
        with s.at(pos, (0, 0, 0), (r, r, h)):
            s.lathe(mat, (0, 0, 0), [(0.68, 0), (0.9, 0.78), (1.0, 0.78), (1.0, 1.0), (0.82, 1.0)], 8)
            if soil:
                s.cyl(soil, (0, 0, 0.9), 0.84, 0.06, 8)

    def cup(s, pos, r, h, mat='white', handle=True, fill=None, seg=10):
        with s.at(pos):
            s.lathe(mat, (0, 0, 0), [(r * 0.5, 0), (r * 0.62, h * 0.08), (r, h), (r * 0.88, h), (r * 0.5, h * 0.2)], seg)
            if fill:
                s.cyl(fill, (0, 0, h * 0.8), r * 0.9, h * 0.05, seg)
            if handle:
                s.ring(mat, (r * 0.95, 0, h * 0.52), h * 0.3, h * 0.28, h * 0.07, 8, 5, a0=-80, a1=80)

    def fish(s, pos, L, mat='orange', rot=(0, 0, 0), fin=None, eye=True, iris='teal'):
        """fish in profile: nose toward -X, tail +X, about 0.86 L long, centred on body."""
        fin = fin or mat
        with s.at(pos, rot, L):
            s.ball(mat, (0, 0, 0), (0.36, 0.13, 0.21), 2)
            s.slab(fin, [(0.28, 0), (0.5, 0.2), (0.44, 0), (0.5, -0.2)], 0.04)
            s.slab(fin, [(-0.12, 0.17), (0.12, 0.33), (0.16, 0.14)], 0.03)
            s.slab(fin, [(-0.06, -0.16), (0.1, -0.29), (0.1, -0.14)], 0.03)
            if eye:
                for sy in (-1, 1):
                    s.eye((-0.2, sy * 0.095, 0.05), 0.06, d=(-0.25, sy, 0.1), iris=iris, sub=1)
            s.ring('lips', (-0.35, 0, -0.02), 0.035, 0.05, 0.022, 8, 4, rot=(0, 0, 90))

    def tophat(s, pos, r, h, mat='black', band='red', rot=(0, 0, 0)):
        with s.at(pos, rot):
            s.cyl(mat, (0, 0, 0), r * 1.6, h * 0.08, 10)
            s.cyl(mat, (0, 0, h * 0.08), r, h * 0.92, 10, r2=r * 1.08)
            s.cyl(band, (0, 0, h * 0.08), r * 1.04, h * 0.18, 10)

    def balloon(s, pos, r, mat='red', string=None, sl=0.5):
        p = Vector(pos)
        s.ball(mat, p, (r, r, r * 1.2), 2)
        s.cone(mat, p - Vector((0, 0, r * 1.3)), r * 0.16, r * 0.2, 5)
        if string:
            s.rod(string, p - Vector((0, 0, r * 1.25)), p - Vector((0, 0, r * 1.25 + sl)), r * 0.035, 4)

    def flame(s, pos, r, outer='orange', inner='glow'):
        p = Vector(pos)
        s.lathe(outer, p, [(0, 0), (r, r * 0.9), (r * 0.6, r * 1.9), (0, r * 3.0)], 6)
        s.lathe(inner, p + Vector((0, -r * 0.35, r * 0.1)), [(0, 0), (r * 0.55, r * 0.7), (0, r * 1.7)], 5)

    def tuft(s, mat, pos, r, h, n=5, spread=0.5, seg=4):
        p = Vector(pos)
        for i in range(n):
            a = 2 * pi * i / n
            tip = p + Vector((cos(a) * spread * h, sin(a) * spread * h, h))
            s.tube(mat, [p + Vector((cos(a) * r * 0.5, sin(a) * r * 0.5, 0)), tip], [r, 0], seg)

    def bone(s, mat, p0, p1, r):
        p0, p1 = Vector(p0), Vector(p1)
        s.rod(mat, p0, p1, r, 5)
        ax = (p1 - p0).normalized()
        side = ax.orthogonal().normalized() * r * 0.9
        for p in (p0, p1):
            s.ball(mat, p + side, r * 1.5, 1)
            s.ball(mat, p - side, r * 1.5, 1)

    def ribs(s, mat, pos, rx, ry, h, n=4, r=0.03, rot=(0, 0, 0), spine=True, a0=-55, a1=235):
        """rib cage: n horizontal C-arcs stacked over height h, open at the front (-Y)."""
        with s.at(pos, rot):
            for i in range(n):
                z = h * (i + 0.5) / n
                k = 0.8 + 0.2 * sin(pi * (i + 0.5) / n)
                pts = [Vector((rx * k * cos(radians(a)), ry * k * sin(radians(a)), z - 0.7 * h / n * (1 - sin(radians(a))) / 2)) for a in [a0 + (a1 - a0) * j / 8 for j in range(9)]]
                s.tube(mat, pts, r, 5)
            if spine:
                s.cyl(mat, (0, ry * 0.95, 0), r * 1.6, h, 6)

    def star(s, mat, pos, r, th, rot=(0, 0, 0), n=5, inner=0.45):
        poly = []
        for i in range(n * 2):
            a = pi / 2 + pi * i / n
            rr = r if i % 2 == 0 else r * inner
            poly.append((rr * cos(a), rr * sin(a)))
        s.slab(mat, poly, th, pos, rot)

    def leaf(s, mat, pos, L, rot=(0, 0, 0), w=0.4):
        with s.at(pos, rot, L):
            s.slab(mat, [(0, 0), (w * 0.5, 0.35), (w * 0.35, 0.75), (0, 1.0), (-w * 0.35, 0.75), (-w * 0.5, 0.35)], 0.06)


    def heart(s, mat, pos, sz, th=None, rot=(0, 0, 0)):
        """heart in XZ plane centred on pos, about sz wide and tall."""
        th = th or sz * 0.3
        poly = [(0, -0.5), (0.34, -0.14), (0.5, 0.14), (0.46, 0.36), (0.3, 0.48), (0.12, 0.44), (0, 0.3), (-0.12, 0.44), (-0.3, 0.48), (-0.46, 0.36), (-0.5, 0.14), (-0.34, -0.14)]
        with s.at(pos, rot, sz):
            s.slab(mat, poly, th / sz)

    def drop(s, mat, pos, r):
        s.lathe(mat, pos, [(0, -r), (r * 0.8, -r * 0.55), (r, 0), (r * 0.6, r * 0.9), (0, r * 2.0)], 6)

    def bulb(s, pos, r, glass='glow', base='steel', rot=(0, 0, 0)):
        """lightbulb: screw base at pos pointing down, globe above."""
        with s.at(pos, rot, r):
            s.cyl(base, (0, 0, 0), 0.38, 0.5, 8)
            s.lathe(glass, (0, 0, 0.45), [(0.36, 0), (0.55, 0.45), (1.0, 1.15), (0.92, 1.7), (0.5, 2.1), (0, 2.2)], 8)

    def book(s, pos, w, h, d, cover='red', rot=(0, 0, 0)):
        with s.at(pos, rot):
            s.box(cover, (0, 0, h / 2), (w, d, h))
            s.box('cream', (0, -d * 0.06, h / 2), (w * 0.8, d * 0.95, h * 0.9))

    def pencil(s, p0, p1, r, body='gold', tip='tan', lead='black'):
        p0, p1 = Vector(p0), Vector(p1)
        ax = p1 - p0
        a = p0 + ax * 0.78
        b = p0 + ax * 0.93
        s.rod(body, p0, a, r, 6)
        s.tube(tip, [a, b], [r, r * 0.35], 6)
        s.tube(lead, [b, p1], [r * 0.35, 0], 6)

    def candle(s, pos, r, h, mat='cream', lit=True):
        p = Vector(pos)
        s.cyl(mat, p, r, h, 6)
        if lit:
            s.flame(p + Vector((0, 0, h)), r * 0.7)


    def brain(s, pos, r, mat='pink', fold='lips'):
        c = Vector(pos)
        for sx in (-1, 1):
            cc = c + Vector((sx * r * 0.4, 0, 0))
            rad = Vector((r * 0.6, r * 0.95, r * 0.78))
            s.ball(mat, cc, tuple(rad), 2)
            pts = []
            for i in range(17):
                a = radians(-25 + 230 * i / 16)
                b = sx * 0.15 + 0.5 * sin(6.5 * a)
                d = Vector((sin(b), -cos(a) * cos(b), sin(a) * cos(b)))
                pts.append(cc + Vector((rad.x * d.x, rad.y * d.y, rad.z * d.z)) * 1.0)
            s.tube(fold, pts, r * 0.085, 5)


    def scissors(s, pos, L, rot=(0, 0, 0), open=18, blade='steel', grip='red'):
        """pivot at pos; blades point local +Z, handles -Z, flat in XZ plane; about L long."""
        with s.at(pos, rot, L):
            for sg in (-1, 1):
                with s.at((0, sg * 0.012, 0), (0, sg * open, 0)):
                    s.slab(blade, [(-0.035, -0.05), (0.035, -0.05), (0.035, 0.3), (0.0, 0.6), (-0.035, 0.45)], 0.02)
                    s.box(blade, (0, 0, -0.12), (0.04, 0.02, 0.16))
                    s.ring(grip, (0, 0, -0.3), 0.085, 0.11, 0.028, 8, 4)
            s.cyl(blade, (0, 0, 0), 0.028, 0.07, 6, rot=(90, 0, 0), c=True)


    def fist(s, pos, sz, rot=(0, 0, 0), mat='flesh', nail='pink'):
        """clenched fist punching toward local -X, wrist at +X; about sz across."""
        with s.at(pos, rot, sz):
            s.ball(mat, (0, 0, 0), (0.5, 0.52, 0.5), 2)
            for i in range(4):
                y = -0.37 + i * 0.25
                s.ball(mat, (-0.37, y, 0.25), 0.155, 1)
                s.tube(mat, [(-0.37, y, 0.25), (-0.55, y, -0.05), (-0.37, y, -0.3)], [0.135, 0.135, 0.12], 5)
            s.tube(mat, [(0.12, -0.5, -0.05), (-0.33, -0.55, -0.17), (-0.52, -0.25, -0.2)], [0.15, 0.135, 0.12], 5)
            if nail:
                s.ball(nail, (-0.55, -0.3, -0.15), (0.075, 0.1, 0.09), 1)

    # ---------------- finish ----------------
    def done(s, idx, slug, title):
        name = 'odd_%03d_%s' % (idx, slug)
        vs = s.v
        mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
        mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
        k = 1.0 / max(mx - mn)
        cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2
        verts = [((v.x - cx) * k, (v.y - cy) * k, (v.z - mn.z) * k) for v in vs]
        mats = list(s.mats)
        fmi = list(s.fmi)
        used = sorted(set(fmi))
        names = [mats[i] for i in used]
        remap = {m: m for m in names}
        for a, b in MERGE:
            live = set(remap.values())
            if len(live) <= 7:
                break
            if a in live and b in live:
                for kk in remap:
                    if remap[kk] == a:
                        remap[kk] = b
        final = []
        for m in names:
            if remap[m] not in final:
                final.append(remap[m])
        idxmap = {i: final.index(remap[mats[i]]) for i in used}
        fmi = [idxmap[i] for i in fmi]
        C = coll()
        for ob in list(C.objects):
            if ob.name.startswith('odd_%03d_' % idx):
                me0 = ob.data
                bpy.data.objects.remove(ob)
                if me0 and me0.users == 0:
                    bpy.data.meshes.remove(me0)
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], s.f)
        for m in final:
            me.materials.append(get_mat(m))
        me.polygons.foreach_set('material_index', fmi)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.update()
        ob = bpy.data.objects.new(name, me)
        C.objects.link(ob)
        ob.location = gridpos(idx)
        ob['odd_title'] = title
        return len(me.polygons), final


def coll():
    c = bpy.data.collections.get('Menagerie')
    if c is None:
        c = bpy.data.collections.new('Menagerie')
        bpy.context.scene.collection.children.link(c)
    return c


def gridpos(i):
    i -= 1
    return (60 + 2 * (i % 20), 2 * (i // 20), 0)


def find(i):
    p = 'odd_%03d_' % i
    for ob in coll().objects:
        if ob.name.startswith(p):
            return ob
    return None


def review(ids, cols=7, dx=1.25, dz=1.3, ox=0.0, oy=-80.0):
    """temporary contact-sheet layout: rows stacked vertically, all facing -Y"""
    names = []
    for k, i in enumerate(ids):
        ob = find(i)
        if ob:
            ob.location = (ox + dx * (k % cols), oy, dz * ((len(ids) - 1) // cols - k // cols))
            names.append(ob.name)
    return names


def regrid():
    for ob in coll().objects:
        if ob.name.startswith('odd_'):
            ob.location = gridpos(int(ob.name[4:7]))


REG = {}


def odd(i, slug, title):
    def deco(fn):
        REG[i] = (slug, title, fn)
        return fn
    return deco


def build(ids):
    out = []
    for i in ids:
        if i not in REG:
            continue
        slug, title, fn = REG[i]
        o = Obj()
        try:
            fn(o)
            n, mats = o.done(i, slug, title)
            flag = '' if 150 <= n <= 2000 else '  <<< TRI COUNT'
            if not (3 <= len(mats) <= 7):
                flag += '  <<< MATS %d' % len(mats)
            out.append('%03d %-34s %5d  %s%s' % (i, slug, n, ','.join(mats), flag))
        except Exception as e:
            out.append('%03d %s ERROR %r\n%s' % (i, slug, e, traceback.format_exc(limit=4)))
    print('\n'.join(out))
