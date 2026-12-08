# Machine kit 2/4: plunger, saucer, rampmouth, pipemouth, cannon, seesaw, tray, bridge
# exec'd into the machine_lib namespace.


@asm('plunger')
def _():
    h = Obj()
    holed(h, ['steel', 'steel', 'steel', 'ink'], rectloop(-1.7, 1.7, 0, 3.0, 0, 1.3), circ(0, 1.3, 0.36, 8), -5.4, -3.56)
    holed(h, ['gold', 'gold', 'gold', 'ink'], rectloop(-1.4, 1.4, 0.25, 2.75, 0, 1.3), circ(0, 1.3, 0.36, 8), -3.56, -3.48)
    h.ring('lips', (-3.48, 0, 1.3), 0.56, 0.56, 0.16, 10, 5, rot=(0, 0, 90), sx=(0.5, 1.0))     # the rod comes out of a mouth
    for (y, z) in [(-1.15, 0.5), (1.15, 0.5), (-1.15, 2.5), (1.15, 2.5)]:
        h.cyl('steel', (-3.48, y, z), 0.12, 0.06, 6, rot=(0, 90, 0))
    r = Obj()
    r.rod('steel', (-6.4, 0, 1.3), (-0.4, 0, 1.3), 0.22, 6)
    r.lathe('red', (-0.5, 0, 1.3), [(0.5, 0), (0.6, 0.12), (0.6, 0.38), (0.45, 0.5)], 8, rot=(0, 90, 0))   # rubber tip, x -0.5..0
    r.ball('black', (-6.4, 0, 1.3), 0.75, 2)
    for i in range(7):                                                                      # spring coils
        r.ring('gold', (-0.6 - 2.6 * i / 6, 0, 1.3), 0.47, 0.47, 0.08, 8, 4, rot=(0, 0, 100))
    return {'housing': h, 'rod': r}


@asm('saucer')
def _():
    o = Obj()
    revolve(o, 'steel', [(1.7, 0.0), (2.1, 0.0), (2.1, 0.14), (1.98, 0.25), (1.84, 0.25), (1.7, 0.1)], 12)
    o.cyl('black', (0, 0, 0), 1.72, 0.03, 12)
    o.slab('gold', [(-1.64, 0.03), (-1.0, 0.03), (-1.0, 0.09), (-1.64, 0.23)], 0.8)          # kicker tab, -X inner edge
    return {'body': o}


@asm('rampmouth')
def _():
    o = Obj()
    hw = lambda x: 2.3 - 0.8 * x / 6.0
    plate = [(0, 0), (0.36, 0), (6, 1.88), (6, 2)]                                           # riding surface (0,0)->(6,2)
    loft(o, 'steel', [[(x, s * hw(x), z) for (x, z) in plate] for s in (-1, 1)])
    wall = [(0, 0), (0.36, 0), (6, 1.88), (6, 2.9), (1.2, 1.3), (0, 0.22)]
    for s in (-1, 1):
        loft(o, 'steel', [[(x, s * (hw(x) + t), z) for (x, z) in wall] for t in (0.0, 0.12)])
        o.cyl('steel', (5.55, s * 1.15, 0), 0.13, 1.74, 6)
        o.cyl('gold', (5.55, s * 1.15, 0), 0.3, 0.1, 6)
    o.rod('steel', (5.55, -1.15, 0.9), (5.55, 1.15, 0.9), 0.07, 4)
    o.box('red', (0.394, 0, 0.152), (0.5, 4.46, 0.04), rot=(0, -18.435, 0))                  # flap strip across the entrance
    return {'body': o}


@asm('pipemouth')
def _():
    o = Obj()
    revolve(o, ['steel'] * 5 + ['grey'], [(1.75, 0), (2.4, 0), (2.4, 0.3), (1.9, 0.3), (1.9, 1.6), (1.75, 1.6)], 12, rot=(0, 90, 0))
    for i in range(8):
        a = radians(22.5 + 45 * i)
        o.cyl('gold', (0, 2.15 * cos(a), 2.15 * sin(a)), 0.16, 0.06, 6, rot=(0, -90, 0))     # bolt heads (x -0.06..0)
        o.cyl('gold', (0.3, 2.15 * cos(a), 2.15 * sin(a)), 0.12, 0.1, 6, rot=(0, 90, 0))      # nuts on the back
    return {'body': o}


@asm('cannon')
def _():
    b = Obj()
    b.box('teal', (0, 0, 0.11), (3.0, 4.3, 0.22))                                            # bed (barrel sweeps down to z 0.25)
    b.slab('teal', [(-1.4, 0), (-1.4, 0.22), (-2.3, 0.22), (-3.9, 0.6), (-4.4, 0.5), (-4.4, 0)], 1.1)   # trail
    b.ring('gold', (-4.6, 0, 0.3), 0.3, 0.3, 0.08, 8, 4, rot=(90, 0, 0))
    for s in (-1, 1):
        b.slab('teal', [(-1.5, 0.22), (1.5, 0.22), (0.55, 2.95), (-0.55, 2.95)], 0.12, pos=(0, s * 2.09, 0))   # cheek
        b.cyl('gold', (0, s * 2.15, 2.4), 0.32, 0.06, 8, rot=(-90 * s, 0, 0))                # trunnion cap
        c = Vector((0, s * 2.3, 1.6))
        revolve(b, 'cream', [(1.3, -0.12), (1.6, -0.12), (1.6, 0.12), (1.3, 0.12)], 12, pos=c, rot=(90, 0, 0))
        for k in range(6):
            d = Vector((cos(radians(30 + 60 * k)), 0, sin(radians(30 + 60 * k))))
            beam(b, 'teal', c + d * 0.25, c + d * 1.34, 0.17, 0.14, up=(0, 1, 0))
        b.cyl('gold', (0, s * 2.3 - 0.2, 1.6), 0.36, 0.4, 8, rot=(-90, 0, 0))                # hub
    g = Obj()
    prof = [(0, -1.8), (1.1, -1.65), (1.75, -1.2), (2.0, -0.6),
            (2.0, 1.5), (2.12, 1.5), (2.12, 1.9), (2.0, 1.9),
            (2.0, 4.0), (2.14, 4.0), (2.14, 4.4), (2.05, 4.4),
            (2.36, 5.75), (1.6, 5.75), (1.6, 3.2), (0, 3.2)]      # flare held to 2.36 so the muzzle clears the floor
    mats = ['violet', 'gold', 'violet', 'violet', 'gold', 'gold', 'gold', 'violet', 'gold', 'gold', 'gold', 'violet', 'maw', 'maw', 'black']
    revolve(g, mats, prof, 12, pos=(0, 0, 2.4), rot=(0, 90, 0), closed=False)
    for s in (-1, 1):
        g.cyl('gold', (0, s * 1.9, 2.4), 0.3, 0.13, 8, rot=(-90 * s, 0, 0))                  # trunnion stubs
    for sgn in (1, -1):                                                                      # fat lips round the muzzle
        pts = []
        rs = []
        for i in range(9):
            a = radians(180 * i / 8)
            R = 2.0 - (0.07 * (2.718 ** (-((i - 4) / 1.1) ** 2)) if sgn > 0 else 0.0)
            pts.append((5.72, R * cos(a), 2.4 + sgn * R * sin(a)))
            rs.append(0.16 + (0.2 if sgn > 0 else 0.22) * sin(a) ** 0.7)
        g.tube('lips', pts, rs, 6, up=(1, 0, 0), sx=(0.74, 1.0))
    return {'base': b, 'barrel': g}


@asm('seesaw')
def _():
    f = Obj()
    hz = (1.6 - 0.55) / 0.88
    with f.at((0, 0, 0.55), (0, 0, 0), (2.4, 2.4, hz)):
        f.molar((0, 0, 0), 1.0, roots=4, rl=0.525 / hz)                                       # cusps top out at z 1.6
    f.rod('steel', (0, -2.2, 1.6), (0, 2.2, 1.6), 0.1, 6)                                    # axle pin
    for s in (-1, 1):
        f.cyl('gold', (0, s * 2.2, 1.6), 0.2, 0.12, 6, rot=(-90 * s, 0, 0))
    p = Obj()
    stripebar(p, ['cream', 'pink'], -6, 6, 12, -1.75, 1.75, 1.45, 1.75)
    for s in (-1, 1):
        p.box('steel', (0, s * 1.825, 1.75), (12, 0.15, 0.6))                                # side lips, top at z 2.05
    return {'fulcrum': f, 'plank': p}


@asm('tray')
def _():
    o = Obj()
    chev = [(-2.0, -2.8), (-0.6, -2.8), (2.2, 0), (-0.6, 2.8), (-2.0, 2.8), (0.8, 0)]
    front = [(-0.6, -2.8), (3.5, -2.8), (3.5, 2.8), (-0.6, 2.8), (2.2, 0)]
    back = [(-3.5, -2.8), (-2.0, -2.8), (0.8, 0), (-2.0, 2.8), (-3.5, 2.8)]
    prism(o, 'cream', front, -0.4, 0.0)
    prism(o, 'teal', chev, -0.4, 0.0)                                                        # chevron points +X, flush with the deck
    prism(o, 'cream', back, -0.4, 0.0)
    for s in (-1, 1):
        o.box('gold', (0, s * 2.9, -0.05), (7.0, 0.2, 0.7))                                  # lips: 0.3 above the deck
        for sx in (-1, 1):
            o.wheel((sx * 2.5, s * 2.3, -1.1), 0.7, 0.5, 'ink', 'gold', rot=(90, 0, 0), seg=10)
            o.box('teal', (sx * 2.5, s * 1.75, -0.78), (0.5, 0.2, 0.76))
    for sx in (-1, 1):
        o.rod('steel', (sx * 2.5, -2.3, -1.1), (sx * 2.5, 2.3, -1.1), 0.1, 6)
    o.ring('steel', (3.9, 0, -0.2), 0.38, 0.38, 0.09, 8, 4, rot=(90, 0, 0))                  # hitch ring
    return {'body': o}


@asm('bridge')
def _():
    o = Obj()
    for (y0, y1) in [(-2.3, -1.75), (-1.45, 1.45), (1.75, 2.3)]:
        stripebar(o, ['wood', 'tan'], 0.0, 8.0, 8, y0, y1, -0.35, 0.0)                       # boards across, top face z 0
    for s in (-1, 1):
        o.box('steel', (4.0, s * 1.6, -0.175), (8.0, 0.3, 0.35))                             # straps, flush with the deck
        o.cyl('steel', (0, s * 1.9 - 0.4, -0.175), 0.175, 0.8, 8, rot=(-90, 0, 0))           # hinge knuckles
    o.cyl('steel', (0, -0.4, -0.175), 0.175, 0.8, 8, rot=(-90, 0, 0))
    for x in (2.0, 4.5, 7.0):
        o.box('choc', (x, 0, -0.45), (0.4, 4.2, 0.2))                                        # joists underneath
    return {'body': o}
