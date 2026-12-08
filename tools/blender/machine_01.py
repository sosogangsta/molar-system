# Machine kit 1/4: pinball furniture (flipper, bumper, sling, target, spinner, post, laneguide, arch)
# exec'd into the machine_lib namespace.


@asm('flipper')
def _():
    o = Obj()
    prism(o, 'cream', capsule2(0.74, 0.36, 4.78, 6, 4), 0.0, 1.3)            # bat body, cream top
    prism(o, 'red', capsule2(0.80, 0.42, 4.78, 6, 4), 0.36, 0.98)            # rubber band round the wall
    o.cyl('steel', (0, 0, 1.3), 0.55, 0.035, 8)
    o.cyl('gold', (0, 0, 1.3), 0.4, 0.1, 6)                                  # bolt cap on the pivot
    prism(o, 'pink', [(3.5, -0.3), (4.55, -0.25), (4.98, 0), (4.55, 0.25), (3.5, 0.3), (3.38, 0)], 1.3, 1.34)   # fingernail
    return {'body': o}


@asm('bumper')
def _():
    b = Obj()
    b.lathe(['steel', 'steel', 'steel', 'cream', 'red', 'cream'], (0, 0, 0),
            [(1.75, 0), (1.75, 0.2), (1.58, 0.35), (1.15, 0.35), (1.15, 1.05), (1.15, 1.25), (1.15, 1.5)], 12, bands=True)
    for i in range(6):
        a = radians(30 + 60 * i)
        b.ball('glow', (1.17 * cos(a), 1.17 * sin(a), 0.7), 0.17, 1)
    c = Obj()

    def fm(p):
        if p.z < 1.51:
            return 'ink'
        if p.z > 2.1 and sqrt(p.x * p.x + p.y * p.y) < 0.45:
            return 'gold'
        return ('red', 'cream')[int((degrees(atan2(p.y, p.x)) % 360) / 30) % 2]
    c.lathe('red', (0, 0, 0), [(1.0, 1.5), (1.95, 1.72), (1.95, 1.95), (1.7, 2.15), (0.6, 2.15), (0, 2.15)], 12, fm=fm)
    return {'base': b, 'cap': c}


@asm('sling')
def _():
    o = Obj()
    P = [(-3, 0), (3, 0), (0, 2.4)]
    for (x, y) in P:
        o.cyl('steel', (x, y, 0), 0.3, 1.5, 8)
        o.cyl('gold', (x, y, 1.62), 0.17, 0.06, 6)
    o.tube('red', [(x, y, 0.8) for x, y in hull_round(P, 0.39, 3)], 0.09, 5, closed=True, sx=(2.0, 1.0))   # rubber band
    prism(o, 'cream', hull_round(P, 0.58, 3), 1.5, 1.58)                       # plate, cream edge
    prism(o, 'teal', hull_round(P, 0.32, 3), 1.58, 1.62)
    o.eye((0, 0.95, 1.6), 0.42, d=(0, -0.25, 1), iris='violet', pupil=0.3)     # the plate is watching the lane
    a = Obj()
    a.box('steel', (0, 0.15, 0.8), (2.2, 0.25, 0.4))                           # kicker bar behind the long rubber side
    a.cyl('gold', (0, 0.15, 0.56), 0.1, 0.48, 6)
    for sx in (-1, 1):
        a.cyl('ink', (sx * 0.85, 0.15, 0.62), 0.16, 0.36, 6)
    return {'body': o, 'arm': a}


@asm('target')
def _():
    o = Obj()
    R = 0.3
    out = [(-1.1, 0), (1.1, 0)]
    out += [(0.8 + R * cos(radians(a)), 2.3 + R * sin(radians(a))) for a in (0, 30, 60, 90)]
    out += [(-0.8 + R * cos(radians(a)), 2.3 + R * sin(radians(a))) for a in (90, 120, 150, 180)]
    o.slab('steel', out, 0.315, pos=(0.0175, 0, 0), rot=(0, 0, 90))            # frame x -0.14..0.175, rounded top corners
    o.box('cream', (-0.1575, 0, 1.26), (0.035, 1.96, 2.28))                    # flat face: x = -0.175, y +-0.98, z 0.12..2.40
    for (y, z) in [(-1.04, 0.08), (1.04, 0.08), (-0.62, 2.5), (0.62, 2.5)]:
        o.cyl('gold', (-0.14, y, z), 0.05, 0.035, 6, rot=(0, -90, 0))
    return {'body': o}


@asm('spinner')
def _():
    f = Obj()
    for sy in (-1, 1):
        f.cyl('gold', (0, sy * 2.3, 0), 0.4, 0.16, 8, r2=0.3)
        f.cyl('steel', (0, sy * 2.3, 0.16), 0.12, 3.98, 6)
        f.ball('steel', (0, sy * 2.3, 4.14), 0.16, 1)
    f.rod('steel', (0, -2.3, 3.0), (0, 2.3, 3.0), 0.07, 6)
    v = Obj()
    v.box('steel', (0, 0, 3.0), (0.10, 3.6, 2.6))
    v.box('orange', (-0.055, 0, 3.0), (0.01, 3.36, 2.36))
    v.box('teal', (0.055, 0, 3.0), (0.01, 3.36, 2.36))
    v.cyl('steel', (0, -1.8, 3.0), 0.11, 3.6, 6, rot=(-90, 0, 0))
    for sz in (-1, 1):
        v.cyl('cream', (-0.06, 0, 3.0 + sz * 0.66), 0.42, 0.012, 4, rot=(0, -90, 0), sc=(1, 2.4, 1))
        v.cyl('cream', (0.06, 0, 3.0 + sz * 0.66), 0.42, 0.012, 4, rot=(0, 90, 0), sc=(1, 2.4, 1))
    return {'frame': f, 'vane': v}


@asm('post')
def _():
    o = Obj()
    o.lathe(['steel', 'steel', 'steel', 'gold', 'gold', 'gold', 'gold'], (0, 0, 0),
            [(0.5, 0), (0.5, 0.1), (0.32, 0.16), (0.32, 1.5), (0.4, 1.5), (0.4, 1.62), (0.22, 1.7), (0, 1.7)], 8, bands=True)
    o.ring('red', (0, 0, 0.9), 0.35, 0.35, 0.2, 10, 6, rot=(90, 0, 0))
    return {'body': o}


@asm('laneguide')
def _():
    o = Obj()
    o.box('steel', (3.0, 0, 0.55), (5.5, 0.34, 1.1))
    for x in (0.25, 5.75):
        o.cyl('steel', (x, 0, 0), 0.25, 1.1, 8)
        o.cyl('gold', (x, 0, 1.25), 0.13, 0.05, 6)
    prism(o, 'pink', hull_round([(0.25, 0), (5.75, 0)], 0.25, 4), 1.1, 1.25)
    return {'body': o}


@asm('arch')
def _():
    o = Obj()
    for sy in (-1, 1):
        o.box('violet', (0, sy * 2.5, 1.95), (0.6, 0.56, 3.9))                 # posts, inner faces at +-2.22
        o.box('gold', (0, sy * 2.6, 0.15), (0.9, 0.8, 0.3))                    # feet, inner faces at +-2.2
        o.box('gold', (0, sy * 2.5, 3.4), (0.7, 0.52, 0.16))
    o.box('violet', (0, 0, 3.95), (0.8, 5.8, 0.7))                             # bar: underside z 3.6
    o.box('gold', (0, 0, 4.35), (0.94, 5.94, 0.1))                             # top trim to z 4.4
    for y in (-1.5, 0, 1.5):
        o.cyl('gold', (-0.4, y, 3.95), 0.3, 0.06, 8, rot=(0, -90, 0))
        o.lathe('glow', (-0.46, y, 3.95), [(0.23, 0), (0.2, 0.1), (0.1, 0.17), (0, 0.19)], 8, rot=(0, -90, 0))
    return {'body': o}
