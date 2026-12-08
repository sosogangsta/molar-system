@odd(181, 'cube_eating_a_sphere', 'A CUBE EATING A SPHERE')
def _(o):
    o.box('blue', (0, 0, 0.2), (0.8, 0.8, 0.4))
    o.box('maw', (0, 0, 0.405), (0.72, 0.72, 0.012))
    o.teeth((0, -0.36, 0.4), 0.72, 6, 0.1)
    for sx in (-1, 1):
        o.teeth((sx * 0.36, -0.1, 0.4), 0.4, 3, 0.08, d=(sx, 0, 0))
    with o.at((0, 0.4, 0.4), (-27, 0, 0)):
        o.box('blue', (0, -0.4, 0.2), (0.8, 0.8, 0.4))
        o.box('maw', (0, -0.4, -0.005), (0.72, 0.72, 0.012))
        o.teeth((0, -0.76, 0.0), 0.72, 6, -0.1)
        o.eyes(-0.62, 0.41, 0.18, 0.09, d=(0, -0.5, 0.85), iris='black')
    o.ball('gold', (0, -0.36, 0.57), 0.2, 2)
    o.eyes(-0.54, 0.6, 0.07, 0.04, iris='black', sub=1)


@odd(182, 'knot_of_stairs', 'A KNOT OF STAIRS')
def _(o):
    o.box('grey', (0, 0, 0.02), (0.5, 0.5, 0.04))
    N = 44
    P = []
    for i in range(N):
        t = 2 * pi * i / N + pi
        P.append(V(0.25 * (sin(t) + 2 * sin(2 * t)), 0.3 * -sin(3 * t), 0.82 + 0.25 * (cos(t) - 2 * cos(2 * t))))
    o.tube('violet', P, 0.03, 4, closed=True)
    for i in range(N):
        tg = P[(i + 1) % N] - P[i - 1]
        o.box(('cream', 'pink')[i % 2], P[i] + V(0, 0, 0.03), (0.17, 0.3, 0.035), rot=(0, 0, degrees(atan2(tg.y, tg.x))))
    top = max(P, key=lambda q: q.z)
    for s2 in (-1, 1):
        o.ball('red', top + V(0.02 * s2, s2 * 0.07, 0.08), (0.07, 0.035, 0.03), 1)


@odd(183, 'pyramid_with_an_eyelid', 'A PYRAMID WITH AN EYELID')
def _(o):
    o.box('cream', (0, 0, 0.025), (1.3, 1.3, 0.05))
    o.lathe(('tan', 'gold'), (0, 0, 0.05), [(0.7, 0), (0.56, 0.18), (0.42, 0.36), (0.28, 0.54), (0.14, 0.72), (0, 0.9)], 4, a0=45, along=1)
    o.eye((0, -0.24, 0.4), 0.23, d=(0.1, -1, 0.2), iris='teal', lid='tan', lidamt=0.5, sub=3)
    for x in (-0.14, 0, 0.14):
        o.rod('black', (x, -0.36, 0.6), (x * 1.6, -0.5, 0.7), 0.012, 3)
    o.box('black', (0.36, -0.47, 0.12), (0.08, 0.04, 0.14))
    for (x, y) in [(-0.5, -0.5), (0.52, 0.45)]:
        o.cone('gold', (x, y, 0.05), 0.08, 0.12, 4, rot=(0, 0, 45))


@odd(184, 'ring_of_fingers', 'A RING OF FINGERS')
def _(o):
    o.ball('violet', (0, 0, 0.05), (0.34, 0.24, 0.05), 2)
    for k in range(10):
        a0, a1, am = radians(k * 36), radians(k * 36 + 33), radians(k * 36 + 16)
        p0 = (0.45 * cos(a0), 0, 0.58 + 0.45 * sin(a0))
        p1 = (0.45 * cos(a1), 0, 0.58 + 0.45 * sin(a1))
        o.finger('flesh', p0, p1, 0.07, curl=0.25, nail='red', cd=(-cos(am), 0, -sin(am)), seg=6)
    o.ring('gold', (0.435, 0, 0.7), 0.08, 0.08, 0.02, 8, 4, rot=(90, 15, 0))


@odd(185, 'stack_of_sleeping_moons', 'A STACK OF SLEEPING MOONS')
def _(o):
    cres = [(0.3 * cos(radians(a)), 0.3 * sin(radians(a))) for a in range(60, 301, 24)] + [(0.3 * cos(radians(a)) * 0.62 + 0.14, 0.3 * sin(radians(a)) * 0.8) for a in range(300, 59, -24)]
    for (zc, sc_, m) in [(0.3, 1.0, 'cream'), (0.48, 0.75, 'gold'), (0.61, 0.55, 'cream')]:
        with o.at((0, 0, zc), (0, -90, 0), sc_):
            o.slab(m, cres, 0.16)
            for s2 in (-1, 1):
                o.tube('black', [(-0.16, -0.085, s2 * 0.1 - 0.04), (-0.2, -0.085, s2 * 0.1), (-0.16, -0.085, s2 * 0.1 + 0.04)], 0.01, 3)
                o.cheek((-0.22, -0.08, s2 * 0.18), 0.03)
    o.cap((-0.14, 0, 0.72), 0.07, 0.2, lean=(-0.5, 0, 0), seg=6)
    o.star('glow', (0.42, 0, 0.75), 0.07, 0.02)
    o.star('glow', (-0.42, 0, 0.5), 0.05, 0.02)
    o.rod('black', (0.42, 0, 0), (0.42, 0, 0.7), 0.006, 3)
    o.rod('black', (-0.42, 0, 0), (-0.42, 0, 0.46), 0.006, 3)


@odd(186, 'sphere_covered_in_shoes', 'A SPHERE COVERED IN SHOES')
def _(o):
    c = V(0, 0, 0.7)
    o.ball('teal', c, 0.38, 3)
    dirs = [(140, 90), (140, 210), (140, 330), (82, 30), (82, 102), (82, 174), (82, 246), (82, 318), (32, 60), (32, 180), (32, 300)]
    for (po, az) in dirs:
        d = V(sin(radians(po)) * cos(radians(az)), sin(radians(po)) * sin(radians(az)), cos(radians(po)))
        o.rod('black', c + d * 0.36, c + d * 0.6, 0.025, 4)
        t = d.cross(V(0, 0, 1))
        t = t.normalized() if t.length > 1e-3 else V(1, 0, 0)
        with o.face(c + d * 0.62, t, up=-d):
            o.ball('red', (0, -0.06, 0), (0.075, 0.13, 0.06), 2)
            o.box('white', (0, -0.06, -0.055), (0.15, 0.27, 0.02))


@odd(187, 'traffic_cone_with_long_hair', 'A CONE WITH LONG HAIR')
def _(o):
    o.box('orange', (0, 0, 0.03), (0.7, 0.7, 0.06))
    o.lathe(('orange', 'white', 'orange', 'white', 'orange'), (0, 0, 0.06), [(0.28, 0), (0.22, 0.2), (0.17, 0.4), (0.11, 0.6), (0.06, 0.8), (0.04, 0.88)], 10, bands=True)
    for k, a in enumerate((-20, 20, 60, 100, 140, 180, 220)):
        c, sn = cos(radians(a)), sin(radians(a))
        o.tube('gold', [(0, 0, 0.96), (0.12 * c, 0.12 * sn, 0.92), (0.22 * c, 0.22 * sn, 0.62), (0.32 * c, 0.32 * sn, 0.32), (0.4 * c, 0.4 * sn, 0.18 + 0.06 * (k % 2))], [0.04, 0.055, 0.055, 0.05, 0.02], 5)
    for x in (-0.06, 0.0, 0.06):
        o.tube('gold', [(x * 0.5, -0.02, 0.97), (x, -0.09, 0.93), (x * 1.3, -0.11, 0.8)], [0.035, 0.035, 0.015], 4)
    o.ball('gold', (0, 0, 0.97), 0.075, 1)
    o.bowtie((0.12, -0.06, 0.97), 0.2, 'pink', rot=(0, 20, 0))


@odd(188, 'glowing_orb_in_a_ribcage', 'A GLOWING ORB IN A RIBCAGE')
def _(o):
    o.cyl('grey', (0, 0, 0), 0.42, 0.07, 10)
    o.ribs('enamel', (0, 0, 0.1), 0.36, 0.28, 0.8, 6, r=0.03)
    o.ball('enamel', (0, 0.26, 0.93), (0.1, 0.08, 0.07), 1)
    o.ball('glow', (0, -0.02, 0.52), 0.19, 2)
    for a in (30, 150, 270):
        o.rod('black', (0, -0.02, 0.52), (0.26 * cos(radians(a)), -0.02 + 0.2 * sin(radians(a)), 0.9), 0.005, 3)
    o.box('gold', (0, -0.3, 0.42), (0.1, 0.04, 0.09))
    o.ring('steel', (0, -0.3, 0.47), 0.035, 0.05, 0.012, 6, 3, a0=0, a1=180)


@odd(189, 'floating_island_with_a_tooth_tree', 'AN ISLAND WITH A TOOTH TREE')
def _(o):
    o.lathe(('choc', 'choc', 'wood', 'leaf', 'leaf'), (0, 0, 0), [(0, 0.25), (0.15, 0.42), (0.4, 0.62), (0.55, 0.72), (0.57, 0.78), (0, 0.82)], 8, bands=True)
    o.cone('choc', (0.2, 0.1, 0.5), 0.07, 0.2, 4, rot=(180, 0, 0))
    o.cone('choc', (-0.22, -0.05, 0.5), 0.06, 0.16, 4, rot=(180, 0, 0))
    o.molar((0, 0, 1.17), 0.5)
    for (x, y, z) in [(0.24, -0.2, 1.3), (-0.22, -0.22, 1.42), (0.05, -0.27, 1.5), (-0.27, 0.05, 1.25)]:
        o.ball('red', (x, y, z), 0.05, 1)
    for sx in (-1, 1):
        o.rod('wood', (0.38 + sx * 0.05, -0.38, 0.74), (0.42 + sx * 0.05, -0.5, 0.0), 0.01, 3)
    for i in range(6):
        t = (i + 0.5) / 6
        o.rod('wood', (0.33 + 0.04 * t, -0.38 - 0.12 * t, 0.74 * (1 - t)), (0.43 + 0.04 * t, -0.38 - 0.12 * t, 0.74 * (1 - t)), 0.009, 3)
    o.cloud((-0.5, 0.1, 0.4), 0.4, sub=1)
    o.tuft('leaf', (0.35, 0.1, 0.78), 0.03, 0.12, 4)


@odd(190, 'cylinder_sliced_like_bread', 'A CYLINDER SLICED LIKE BREAD')
def _(o):
    o.box('wood', (-0.2, 0, 0.025), (1.65, 0.7, 0.05))
    o.cyl('blue', (0.05, 0, 0.33), 0.28, 0.5, 12, rot=(0, 90, 0))
    o.cyl('cream', (0.04, 0, 0.33), 0.24, 0.02, 12, rot=(0, 90, 0))
    o.cyl('red', (0.03, 0, 0.33), 0.09, 0.02, 8, rot=(0, 90, 0))
    for i in range(4):
        with o.at((-0.08 - i * 0.13, 0, 0.05), (0, -(12 + i * 14), 0)):
            o.cyl('blue', (0, 0, 0.28), 0.28, 0.07, 12, rot=(0, 90, 0), c=True)
            o.cyl('cream', (0, 0, 0.28), 0.24, 0.09, 12, rot=(0, 90, 0), c=True)
            o.cyl('red', (0, 0, 0.28), 0.09, 0.11, 8, rot=(0, 90, 0), c=True)
    o.slab('steel', [(-0.06, 0), (0.06, 0), (0.06, 0.42), (-0.06, 0.32)], 0.012, pos=(0.32, 0, 0.5), rot=(0, 0, 90))
    o.box('choc', (0.32, 0, 1.0), (0.035, 0.08, 0.2))


@odd(191, 'sphere_peeled_to_its_cube', 'A SPHERE PEELED TO ITS CUBE')
def _(o):
    for k in range(5):
        a = radians(k * 72 + 18)
        c, sn = cos(a), sin(a)
        o.tube(('orange', 'cream'), [(0.08 * c, 0.08 * sn, 0.02), (0.3 * c, 0.3 * sn, 0.03), (0.5 * c, 0.5 * sn, 0.12), (0.62 * c, 0.62 * sn, 0.3), (0.64 * c, 0.64 * sn, 0.48)], [0.05, 0.2, 0.25, 0.2, 0.02], 6, sx=(0.14, 1), around=2)
    o.box('teal', (0, 0, 0.33), (0.38, 0.38, 0.38), rot=(0, 0, 30))
    o.lathe('orange', (0, 0, 0.52), [(0.27, 0), (0.2, 0.08), (0, 0.13)], 8)
    o.rod('wood', (0, 0, 0.64), (0.02, 0, 0.74), 0.015, 4)
    o.leaf('leaf', (0.02, 0, 0.7), 0.2, rot=(0, 70, 0))


@odd(192, 'ladder_into_a_floating_hole', 'A LADDER INTO A FLOATING HOLE')
def _(o):
    with o.at((0, 0.05, 1.0), (35, 0, 0)):
        o.cyl('black', (0, 0, 0), 0.36, 0.012, 12, c=True)
        o.ring('violet', (0, 0, 0), 0.36, 0.36, 0.022, 12, 4, rot=(90, 0, 0))
    for sx in (-1, 1):
        o.rod('wood', (sx * 0.13, -0.45, 0), (sx * 0.13, 0.08, 1.0), 0.018, 4)
        o.tube('blue', [(sx * 0.06, 0.0, 0.98), (sx * 0.06, -0.1, 0.86), (sx * 0.06, -0.11, 0.74)], 0.04, 6)
        o.ball('red', (sx * 0.06, -0.08, 0.7), (0.045, 0.08, 0.04), 1)
    for i in range(7):
        t = (i + 0.6) / 7.6
        o.rod('wood', (-0.13, -0.45 + 0.53 * t, t), (0.13, -0.45 + 0.53 * t, t), 0.014, 4)


@odd(193, 'melting_cube', 'A MELTING CUBE')
def _(o):
    o.ball('leaf', (0.05, -0.05, 0.02), (0.78, 0.66, 0.03), 2)
    o.lathe('mint', (0, 0, 0.02), [(0.62, 0), (0.5, 0.05), (0.44, 0.15), (0.425, 0.3)], 4, a0=45)
    o.box('mint', (0, 0, 0.56), (0.6, 0.6, 0.5), rot=(0, 3, 0))
    for (x, y, z, r) in [(0.5, -0.45, 0.04, 0.12), (-0.55, -0.3, 0.04, 0.1), (0.3, 0.5, 0.04, 0.1)]:
        o.ball('mint', (x, y, z), (r, r, 0.04), 1)
    for (x, z0, z1) in [(-0.2, 0.8, 0.45), (0.12, 0.8, 0.3), (0.24, 0.8, 0.6)]:
        o.tube('mint', [(x, -0.3, z0), (x, -0.325, (z0 + z1) / 2), (x, -0.32, z1)], [0.04, 0.035, 0.05], 5)
    o.eye((-0.12, -0.3, 0.62), 0.09, d=(0, -1, 0), lid='mint', lidamt=0.5)
    o.eye((0.2, -0.36, 0.22), 0.09, d=(0.2, -1, 0.3))
    o.tube('white', [(0.2, -0.31, 0.6), (0.2, -0.33, 0.4), (0.2, -0.36, 0.26)], [0.02, 0.03, 0.05], 4)


@odd(194, 'arrow_chasing_its_tail', 'AN ARROW CHASING ITS TAIL')
def _(o):
    o.box('grey', (0, 0, 0.05), (0.34, 0.24, 0.1))
    C = (0, 0, 0.62)
    o.ring('red', C, 0.45, 0.45, 0.055, 14, 6, a0=80, a1=380)
    with o.at(C, (0, -20, 0)):
        o.cone('steel', (0.45, 0, -0.02), 0.15, 0.3, 6)
    with o.at(C, (0, -80, 0)):
        for s2 in (-1, 1):
            o.slab('gold', [(0.45, 0), (0.45 + s2 * 0.16, -0.08), (0.45 + s2 * 0.16, 0.16), (0.45, 0.24)], 0.02)
            o.slab('gold', [(0, 0), (s2 * 0.16, -0.08), (s2 * 0.16, 0.16), (0, 0.24)], 0.02, pos=(0.45, 0, 0), rot=(0, 0, 90))
    for (a, r) in [(200, 0.6), (215, 0.63), (230, 0.6)]:
        o.ring('white', C, r, r, 0.01, 4, 3, a0=a - 8, a1=a + 8)


@odd(195, 'three_pyramids_tip_to_tip', '3 PYRAMIDS BALANCING TIP TO TIP')
def _(o):
    pr = [(1.0, 0), (0.8, 0.2), (0.6, 0.4), (0.4, 0.6), (0.2, 0.8), (0, 1.0)]
    o.lathe(('gold', 'orange'), (0, 0, 0), pr, 4, a0=45, along=1, sc=0.5)
    o.lathe(('teal', 'mint'), (0.0, 0, 1.0), pr, 4, a0=45, along=1, sc=0.5, rot=(180, 0, 25))
    o.lathe(('pink', 'lips'), (0, 0, 1.0), pr, 4, a0=45, along=1, sc=(0.3, 0.3, 0.32), rot=(0, 0, 50))
    o.ball('red', (0, 0, 1.4), 0.08, 2)
    for (x, y, z) in [(0.3, -0.2, 0.62), (-0.34, 0.1, 0.5), (0.1, 0.3, 0.44)]:
        o.ball('red', (x, y, z), 0.035, 1)
        o.rod('black', (x, y, z), (x * 0.2, y * 0.2, 0.5), 0.004, 3)


@odd(196, 'hand_under_a_trapdoor', 'A HAND UNDER A TRAPDOOR')
def _(o):
    hx, hy = -0.15, -0.15
    for i in range(4):
        for j in range(4):
            x, y = -0.45 + 0.3 * i, -0.45 + 0.3 * j
            m = ('black', 'white')[(i + j) % 2]
            if i == 1 and j == 1:
                o.box('maw', (x, y, 0.01), (0.3, 0.3, 0.02))
                with o.at((x, y + 0.15, 0.06), (-112, 0, 0)):
                    o.box(m, (0, -0.15, -0.03), (0.3, 0.3, 0.06))
                    o.ring('gold', (0, -0.24, 0.01), 0.03, 0.03, 0.008, 6, 3, rot=(90, 0, 0))
            else:
                o.box(m, (x, y, 0.03), (0.3, 0.3, 0.06))
    o.tube('flesh', [(hx, hy, 0.0), (hx, hy, 0.2)], 0.07, 6)
    o.hand((hx, hy, 0.18), 0.5, rot=(0, 0, -15), nail='red', spread=14)


@odd(197, 'sphere_sandwich', 'A SPHERE SANDWICH')
def _(o):
    for (z, r_) in [(0.06, 0), (0.86, 8)]:
        with o.at((0, 0, z), (r_, 0, 10)):
            o.box('tan', (0, 0, 0), (0.84, 0.84, 0.1))
            o.box('cream', (0, 0, 0), (0.78, 0.78, 0.115))
    for k in range(10):
        a = radians(k * 36)
        o.ball('leaf', (0.42 * cos(a), 0.42 * sin(a), 0.14 + 0.02 * (k % 2)), (0.16, 0.16, 0.035), 1)
    o.box('gold', (0, 0, 0.19), (0.78, 0.78, 0.03), rot=(0, 0, 45))
    o.ball('blue', (0, 0, 0.5), (0.4, 0.4, 0.32), 3)
    o.rod('wood', (0.05, 0, 0.8), (0.08, 0, 1.2), 0.012, 4)
    o.ball('leaf', (0.08, 0, 1.12), (0.06, 0.06, 0.075), 1)
    o.ball('red', (0.08, -0.05, 1.12), 0.025, 1)


@odd(198, 'question_mark_with_an_eye', 'A QUESTION MARK WITH AN EYE')
def _(o):
    pts = [V(0.3 * cos(radians(a)), 0, 1.0 + 0.3 * sin(radians(a))) for a in range(170, -61, -33)] + [V(0.02, 0, 0.62), V(0, 0, 0.42)]
    o.tube('violet', pts, 0.1, 8)
    o.eye((0, 0, 0.15), 0.15, d=(0.25, -1, 0.5), iris='teal', lid='violet', lidamt=0.35, sub=3)


@odd(199, 'picture_frame_on_legs', 'A PICTURE FRAME ON LEGS')
def _(o):
    for sx in (-1, 1):
        o.box('gold', (sx * 0.42, 0, 0.78), (0.08, 0.07, 0.68))
    for z in (0.48, 1.08):
        o.box('gold', (0, 0, z), (0.92, 0.07, 0.08))
    o.box('sky', (0, 0.01, 0.78), (0.78, 0.02, 0.54))
    o.slab('leaf', [(-0.39, 0.52)] + [(-0.39 + 0.078 * i, 0.52 + 0.14 * sin(pi * i / 10)) for i in range(1, 10)] + [(0.39, 0.52)], 0.03)
    o.cyl('gold', (-0.2, 0, 0.92), 0.07, 0.02, 8, rot=(90, 0, 0))
    o.tube('flesh', [(0.14, 0, 0.72), (0.17, -0.18, 0.7), (0.2, -0.36, 0.64)], [0.055, 0.05, 0.045], 6)
    o.hand((0.2, -0.34, 0.64), 0.34, rot=(100, 0, 0), spread=14)
    o.legs(0.45, 0.25, 0.45, skin='black', r=0.02, sr=0.06, shoe='red')


@odd(200, 'three_shapes_in_a_trench_coat', '3 SHAPES IN A TRENCH COAT')
def _(o):
    o.box('blue', (0, -0.04, 0.17), (0.36, 0.36, 0.34))
    o.ball('red', (0, -0.06, 0.53), 0.2, 2)
    o.cone('gold', (0, -0.03, 0.74), 0.17, 0.34, 6)
    o.eyes(-0.13, 0.85, 0.055, 0.04, iris='black', sub=1)
    o.lathe('tan', (0, 0, 0), [(0, 0.12), (0.38, 0.12), (0.31, 0.5), (0.26, 0.72), (0.3, 0.8), (0, 0.8)], 10, a0=-35, sweep=250, cut='choc')
    o.ring('choc', (0, 0, 0.5), 0.32, 0.32, 0.03, 10, 4, rot=(90, 0, 0), a0=-215, a1=35)
    o.box('gold', (0.32, -0.02, 0.5), (0.03, 0.09, 0.08))
    o.ring('tan', (0, 0, 0.82), 0.22, 0.22, 0.05, 10, 4, rot=(90, 0, 0), a0=-215, a1=35)
    for sx in (-1, 1):
        o.tube('tan', [(sx * 0.27, 0, 0.76), (sx * 0.4, -0.02, 0.6), (sx * 0.42, -0.05, 0.36)], [0.08, 0.075, 0.07], 6)
        o.cyl('choc', (sx * 0.42, -0.05, 0.352), 0.06, 0.01, 6)
        for z in (0.3, 0.42, 0.62):
            o.ball('black', (sx * 0.2 + sx * (0.5 - z) * 0.12, -0.3 + (z - 0.3) * 0.12, z), 0.02, 1)
    o.cyl('choc', (0, -0.03, 1.0), 0.24, 0.025, 10)
    o.cyl('choc', (0, -0.03, 1.02), 0.13, 0.13, 10, r2=0.11)
    o.cyl('black', (0, -0.03, 1.025), 0.135, 0.03, 10)
