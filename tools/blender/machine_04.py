# Machine kit 4/4: weight, cage, bucket, gear, lever, crane, wheel, funnel
# exec'd into the machine_lib namespace.


@asm('weight')
def _():
    o = Obj()
    q = 1.41421356
    hw = lambda z: 1.3 - 0.35 * z / 2.4                                                      # 2.6 square -> 1.9 square
    prof = [(1.3, 0), (hw(0.95), 0.95), (hw(0.95) + 0.05, 0.95), (hw(1.4) + 0.05, 1.4), (hw(1.4), 1.4), (0.95, 2.4)]
    o.lathe(['ink', 'gold', 'gold', 'gold', 'ink'], (0, 0, 0), [(r * q, z) for r, z in prof], 4, a0=45, bands=True)
    o.cyl('steel', (0, 0, 2.4), 0.36, 0.1, 6)
    o.ring('steel', (0, 0, 2.67), 0.41, 0.41, 0.12, 12, 5)                                   # ring handle in the XZ plane, top z 3.2
    return {'body': o}


@asm('cage')
def _():
    o = Obj()
    o.ring('gold', (0, 0, 0.14), 2.7, 2.7, 0.14, 12, 5, rot=(90, 0, 0))                      # base ring
    for i in range(12):
        a = radians(30 * i)
        o.tube('steel', [(r * cos(a), r * sin(a), z) for (r, z) in [(2.7, 0.14), (2.7, 1.9), (2.3, 3.0), (1.3, 3.62), (0.42, 3.8)]], 0.07, 4)
    o.ring('steel', (0, 0, 1.9), 2.7, 2.7, 0.06, 12, 3, rot=(90, 0, 0))
    o.ring('gold', (0, 0, 3.8), 0.42, 0.42, 0.1, 8, 4, rot=(90, 0, 0))                       # crown ring, top z 3.9
    return {'body': o}


@asm('bucket')
def _():
    o = Obj()
    ro = lambda z: 1.9 + (z + 0.15) * 0.25 / 2.25
    prof = [(0, 0), (1.75, 0), (2.0, 2.1), (2.18, 2.1), (2.18, 1.95), (ro(1.95), 1.95), (ro(1.45), 1.45), (ro(0.95), 0.95), (1.9, -0.15), (0, -0.15)]
    revolve(o, ['grey', 'grey', 'steel', 'steel', 'steel', 'steel', 'red', 'steel', 'steel'], prof, 12, closed=False)
    o.tube('steel', [(0, -2.12 * cos(pi * i / 10), 1.85 + 2.69 * sin(pi * i / 10)) for i in range(11)], 0.06, 4)   # bail, top z 4.6
    for s in (-1, 1):
        o.cyl('gold', (0, s * 2.0, 1.85), 0.15, 0.24, 6, rot=(-90 * s, 0, 0))
    return {'body': o}


@asm('gear')
def _():
    o = Obj()
    with o.at((0, 0, 0), (90, 0, 0)):                                                        # local XY -> world XZ, axle along Y
        revolve(o, 'gold', [(1.45, -0.25), (2.0, -0.25), (2.0, 0.25), (1.45, 0.25)], 12, a0=15)
        for k in range(4):
            o.box('gold', (0.98 * cos(radians(45 + 90 * k)), 0.98 * sin(radians(45 + 90 * k)), 0), (1.1, 0.42, 0.34), rot=(0, 0, 45 + 90 * k))
        o.cyl('steel', (0, 0, 0), 0.58, 0.7, 8, c=True)
        o.cyl('ink', (0, 0, 0), 0.24, 0.8, 6, c=True)
        for k in range(12):
            a = radians(30 * k)
            with basis(o, (1.95 * cos(a), 1.95 * sin(a), 0), (-sin(a), cos(a), 0), (0, 0, 1), (cos(a), sin(a), 0)):
                tooth(o, (0, 0, 0), 0.5, 0.56, 0.55)                                          # little molars, tips at r 2.5
    return {'body': o}


@asm('lever')
def _():
    b = Obj()
    dome = [(-0.8, 0), (0.8, 0), (0.8, 0.3), (0.55, 0.58), (0.2, 0.7), (-0.2, 0.7), (-0.55, 0.58), (-0.8, 0.3)]
    slot = [(-0.74, 0), (0.74, 0), (0.74, 0.28), (0.5, 0.54), (0.18, 0.65), (-0.18, 0.65), (-0.5, 0.54), (-0.74, 0.28)]
    for s in (-1, 1):
        b.slab('steel', dome, 0.42, pos=(0, s * 0.29, 0))
    b.slab('ink', slot, 0.16)                                                                # the slot the stick swings in
    s = Obj()
    P = Vector((0, 0, 0.6))
    d = Vector((-sin(radians(30)), 0, cos(radians(30))))                                     # leans 30 deg toward -X
    s.ball('steel', P, 0.2, 1)
    s.rod('steel', P, P + d * 2.6, 0.07, 6)
    s.tube('gold', [P + d * 1.9, P + d * 2.2], [0.09, 0.15], 6)
    s.ball('red', P + d * 2.6, 0.5, 2)
    return {'base': b, 'stick': s}


@asm('crane')
def _():
    t = Obj()
    t.box('ink', (0, 0, 0.1), (2.4, 2.4, 0.2))
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.box('orange', (sx * 1.1, sy * 1.1, 4.95), (0.2, 0.2, 9.5))                     # corner rods, 2.4 square overall
    H = [0.2, 2.575, 4.95, 7.325, 9.7]
    for z in H[1:]:
        for s in (-1, 1):
            t.box('orange', (0, s * 1.1, z - 0.06), (2.0, 0.12, 0.12))
            t.box('orange', (s * 1.1, 0, z - 0.06), (0.12, 2.0, 0.12))
    for i in range(4):
        a, b_ = (-1.0, 1.0) if i % 2 == 0 else (1.0, -1.0)
        for s in (-1, 1):
            beam(t, 'orange', (a, s * 1.1, H[i] + 0.05), (b_, s * 1.1, H[i + 1] - 0.12), 0.1, 0.1, up=(0, 1, 0))
            beam(t, 'orange', (s * 1.1, a, H[i] + 0.05), (s * 1.1, b_, H[i + 1] - 0.12), 0.1, 0.1, up=(1, 0, 0))
    t.cyl('gold', (0, 0, 9.7), 1.5, 0.3, 10)                                                 # turntable, top z 10
    j = Obj()
    xs = [-2.0 + 1.5 * i for i in range(8)]                                                  # -2.0 .. 8.5
    for s in (-1, 1):
        for z in (10.06, 10.54):
            j.box('orange', (2.52, s * 0.4, z), (11.96, 0.12, 0.12))                         # chords x -3.46..8.5, boom centre z 10.3
        for i in range(7):
            za, zb = (10.1, 10.5) if i % 2 == 0 else (10.5, 10.1)
            beam(j, 'orange', (xs[i], s * 0.4, za), (xs[i + 1], s * 0.4, zb), 0.09, 0.09, up=(0, 1, 0))
    for x in xs[1:] + [-3.3]:
        j.box('orange', (x, 0, 10.54), (0.1, 0.8, 0.1))
    j.box('gold', (0, 0, 10.36), (1.4, 1.1, 0.72))                                           # slewing cab on the pivot
    j.box('orange', (0, 0, 11.55), (0.22, 0.22, 1.7))                                        # mast + tie rods
    j.rod('steel', (0, 0, 12.35), (7.4, 0, 10.6), 0.04, 4)
    j.rod('steel', (0, 0, 12.35), (-3.3, 0, 10.6), 0.04, 4)
    j.ball('glow', (0, 0, 12.5), 0.17, 1)
    j.box('ink', (-2.9, 0, 10.0), (1.2, 1.2, 0.9))                                           # counterweight
    j.box('steel', (8.0, 0, 9.88), (0.8, 1.0, 0.24))                                         # trolley centred on x 8
    j.cyl('gold', (8.0, -0.12, 9.66), 0.16, 0.24, 6, rot=(-90, 0, 0))
    m = Obj()
    m.ring('gold', (0, 0, -0.3), 0.21, 0.21, 0.09, 8, 4, rot=(0, 0, 90))                     # eye ring, top at the pivot
    arc_o = [(1.3 * cos(radians(a)), -1.75 + 1.3 * sin(radians(a))) for a in range(0, 181, 20)]
    arc_i = [(0.6 * cos(radians(a)), -1.75 + 0.6 * sin(radians(a))) for a in range(180, -1, -20)]
    m.slab('red', arc_o + [(-1.3, -2.5), (-0.6, -2.5)] + arc_i + [(0.6, -2.5), (1.3, -2.5)], 0.7, rot=(0, 0, 90))   # horseshoe in the YZ plane
    for s in (-1, 1):
        m.box('steel', (0, s * 0.95, -2.75), (0.7, 0.7, 0.5))                                # pole tips, bottom z -3
    return {'tower': t, 'jib': j, 'magnet': m}


@asm('wheel')
def _():
    f = Obj()
    for s in (-1, 1):
        y = s * 2.6
        for sx in (-1, 1):
            beam(f, 'teal', (sx * 3.2, y, 0.15), (0, y, 7.6), 0.4, 0.34, up=(0, 1, 0))       # A-frame legs
            f.box('gold', (sx * 3.3, y, 0.15), (1.1, 0.7, 0.3))
        beam(f, 'teal', (-1.75, y, 3.5), (1.75, y, 3.5), 0.3, 0.28, up=(0, 1, 0))
        f.cyl('gold', (0, y - 0.3, 7.5), 0.5, 0.6, 8, rot=(-90, 0, 0))
    f.rod('steel', (0, -2.95, 7.5), (0, 2.95, 7.5), 0.2, 6)                                  # axle
    r = Obj()
    C = Vector((0, 0, 7.5))
    for k in range(8):
        d = Vector((cos(radians(45 * k)), 0, sin(radians(45 * k))))
        for s in (-1, 1):
            r.rod('steel', C + Vector((0, s * 1.9, 0)) + d * 0.5, C + Vector((0, s * 1.9, 0)) + d * 5.95, 0.09, 4)
        r.rod('steel', C + d * 6.0 + Vector((0, -1.9, 0)), C + d * 6.0 + Vector((0, 1.9, 0)), 0.12, 5)   # cross-rods for the buckets
    for s in (-1, 1):
        r.ring('steel', (0, s * 1.9, 7.5), 6.0, 6.0, 0.14, 16, 4)
    r.cyl('gold', (0, -2.1, 7.5), 0.6, 4.2, 8, rot=(-90, 0, 0))                              # hub
    return {'frame': f, 'rim': r}


@asm('funnel')
def _():
    o = Obj()
    prof = [(5.0, 0), (1.75, -3.4), (1.75, -5.4), (1.9, -5.4), (1.9, -5.05), (1.9, -3.46), (5.207, 0)]
    revolve(o, ['steel', 'steel', 'steel', 'gold', 'violet', 'violet', 'gold'], prof, 16)
    o.ring('gold', (0, 0, -0.2), 5.2, 5.2, 0.2, 16, 5, rot=(90, 0, 0))                       # rim tube, top z 0
    return {'body': o}
