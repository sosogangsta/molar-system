# Machine kit 3/4: button, turnstile, pendulum, chomper, hammer, boot, glove, catapult
# exec'd into the machine_lib namespace.


@asm('button')
def _():
    b = Obj()
    b.lathe(['steel', 'steel', 'steel', 'ink', 'ink', 'ink'], (0, 0, 0),
            [(1.9, 0), (1.9, 0.3), (1.8, 0.42), (1.7, 0.45), (1.54, 0.45), (1.54, 0.36), (0, 0.36)], 12, bands=True)
    c = Obj()
    c.lathe('red', (0, 0, 0), [(1.5, 0.45), (1.5, 0.66), (1.38, 0.92), (1.05, 1.11), (0.55, 1.2), (0, 1.2)], 12)
    return {'base': b, 'cap': c}


@asm('turnstile')
def _():
    p = Obj()
    p.cyl('gold', (0, 0, 0), 0.85, 0.15, 8, r2=0.7)
    p.lathe(['cream', 'red'], (0, 0, 0), [(0.55, 0.15 + 0.375 * i) for i in range(7)], 8, along=1)
    p.ball('gold', (0, 0, 2.62), 0.42, 2)
    r = Obj()
    revolve(r, 'steel', [(0.57, 1.05), (0.82, 1.05), (0.82, 1.55), (0.57, 1.55)], 8)          # hub collar
    for k in range(4):
        with r.at((0, 0, 0), (0, 0, 90 * k)):
            r.rod('steel', (0.7, 0, 1.3), (4.6, 0, 1.3), 0.2, 6)
            # fingers out along the arm, thumb up, palm toward +Y (the way the rotor turns, CCW from above)
            with basis(r, (4.6, 0, 1.3), (0, 0, 1), (0, -1, 0), (1, 0, 0)):
                r.hand((0, 0, 0), 1.4, mat='flesh', spread=9, tips=False, cuff='cream')
    return {'post': p, 'rotor': r}


@asm('pendulum')
def _():
    g = Obj()
    for s in (-1, 1):
        g.cyl('gold', (0, s * 5.0, 0), 0.65, 0.3, 8, r2=0.48)
        g.cyl('steel', (0, s * 5.0, 0.3), 0.3, 9.2, 8)
        beam(g, 'steel', (0, s * 5.0, 7.7), (0, s * 3.2, 9.5), 0.2)
    g.box('steel', (0, 0, 9.5), (0.5, 10.6, 0.5))                                            # top beam
    g.box('gold', (0, 0, 9.5), (0.8, 0.9, 0.8))                                              # pivot block
    a = Obj()
    a.cyl('gold', (-0.55, 0, 9.5), 0.3, 1.1, 8, rot=(0, 90, 0))                              # pivot sleeve (swing axis = X)
    a.rod('steel', (0, 0, 9.5), (0, 0, 4.25), 0.12, 6)
    a.ring('gold', (0, 0, 3.85), 0.36, 0.36, 0.09, 10, 5, rot=(0, 0, 90))                    # hook ring in the YZ plane, bottom z 3.4
    return {'gantry': g, 'arm': a}


@asm('chomper')
def _():
    f = Obj()
    for s in (-1, 1):
        f.box('violet', (0, s * 3.0, 3.25), (0.5, 0.5, 6.5))
        f.box('gold', (0, s * 3.08, 0.11), (1.0, 0.64, 0.22))
        f.box('gold', (0, s * 3.0, 6.9), (0.62, 0.62, 0.2))
    f.box('violet', (0, 0, 6.5), (0.7, 6.6, 0.6))                                            # cross-bar z 6.2..6.8
    f.slab('pink', [(-0.45, 0), (0.45, 0), (0.45, 0.15), (0.3, 0.25), (-0.3, 0.25), (-0.45, 0.15)], 5.5)   # lower gum
    for i, h in enumerate([0.26, 0.3, 0.35, 0.3, 0.35, 0.3, 0.26]):
        tooth(f, (0, (i - 3) * 0.77, 0.22), 0.5, 0.5, h + 0.03, bands=2)
    j = Obj()
    j.slab('pink', [(-0.7, 5.2), (-0.55, 5.0), (0.55, 5.0), (0.7, 5.2), (0.7, 6.0), (0.5, 6.2), (-0.5, 6.2), (-0.7, 6.0)], 5.4)
    for i in range(7):
        tooth(j, (0, (i - 3) * 0.77, 5.05), 0.68, 1.0, 1.45, down=True)                      # tips at z 3.6
    return {'frame': f, 'jaw': j}


@asm('hammer')
def _():
    p = Obj()
    for s in (-1, 1):
        y = s * 0.62
        for sx in (-1, 1):
            beam(p, 'teal', (sx * 1.7, y, 0.1), (0, y, 4.2), 0.3, 0.24, up=(0, 1, 0))        # A-frame legs
            p.box('gold', (sx * 1.78, y, 0.1), (0.8, 0.5, 0.2))
        beam(p, 'teal', (-0.95, y, 1.9), (0.95, y, 1.9), 0.24, 0.2, up=(0, 1, 0))
        p.cyl('gold', (0, s * 0.74, 4.0), 0.3, 0.1, 8, rot=(-90 * s, 0, 0))
    for sx in (-1, 1):
        p.box('teal', (sx * 1.78, 0, 0.13), (0.3, 1.0, 0.16))
    p.rod('gold', (0, -0.78, 4.0), (0, 0.78, 4.0), 0.16, 6)                                  # hinge pin along Y
    m = Obj()
    m.rod('wood', (0, 0, 4.0), (0, 0, 8.3), 0.22, 6)
    m.cyl('gold', (0, -0.45, 4.0), 0.36, 0.9, 8, rot=(-90, 0, 0))
    m.fist((0, 0, 8.2), 2.2, rot=(0, 0, 180), mat='flesh', nail='pink')                      # knuckles toward +X
    m.cyl('cream', (-0.6, 0, 8.2), 0.86, 0.72, 8, rot=(0, -90, 0))                           # shirt cuff behind the fist
    m.cyl('red', (-0.8, 0, 8.2), 0.9, 0.2, 8, rot=(0, -90, 0))
    return {'post': p, 'mallet': m}


@asm('boot')
def _():
    p = Obj()
    p.box('gold', (-1.6, 0, 0.12), (1.4, 1.6, 0.24))
    p.box('violet', (-1.6, 0, 3.3), (0.45, 0.45, 6.6))                                       # upright
    p.box('violet', (-0.65, 0, 6.39), (1.9, 0.4, 0.38))                                      # arm to x +0.3, underside z 6.2
    beam(p, 'gold', (-1.6, 0, 5.1), (-0.45, 0, 6.3), 0.2, 0.2, up=(0, 1, 0))
    p.box('gold', (0.02, 0, 6.38), (0.62, 0.5, 0.44))                                         # socket block over the hinge
    l = Obj()
    l.ball('gold', (0, 0, 6.2), 0.34, 2)                                                     # hip ball
    l.tube('flesh', [(0, 0, 6.1), (0.1, 0, 4.2), (-0.1, 0, 2.3)], [0.36, 0.34, 0.3], 6)
    l.ball('flesh', (0.16, 0, 4.2), 0.4, 1)
    l.lathe(['red', 'red', 'cream', 'cream', 'cream'], (-0.15, 0, 0), [(0.5, 0.75), (0.5, 1.5), (0.58, 2.3), (0.66, 2.3), (0.66, 2.55), (0.45, 2.55)], 8, bands=True)
    l.ball('red', (0.82, 0, 1.12), (0.74, 0.5, 0.42), 2)                                     # toe box
    l.ball('red', (-0.1, 0, 1.12), (0.6, 0.5, 0.45), 2)                                      # heel cup
    prism(l, 'ink', hull_round([(-0.2, 0), (1.05, 0)], 0.5, 4), 0.5, 0.74)                   # sole, bottom z 0.5, toe +X
    l.box('ink', (-0.35, 0, 0.7), (0.7, 0.96, 0.4))                                          # heel
    return {'post': p, 'leg': l}


@asm('glove')
def _():
    b = Obj()
    sq = lambda h: [(h, 1.3), (h, 1.3 + h), (0, 1.3 + h), (-h, 1.3 + h), (-h, 1.3), (-h, 1.3 - h), (0, 1.3 - h), (h, 1.3 - h)]
    holed(b, ['orange', 'orange', 'orange', 'ink'], sq(1.3), sq(1.15), -2.45, -0.15)
    holed(b, 'gold', sq(1.3), sq(1.07), -0.15, 0.0)                                          # rim round the open front
    b.box('orange', (-2.525, 0, 1.3), (0.15, 2.6, 2.6))
    b.box('ink', (-2.44, 0, 1.3), (0.02, 2.3, 2.3))
    g = Obj()
    g.cyl('cream', (0, 0, 1.3), 0.62, 0.5, 8, rot=(0, 90, 0))                                # wrist cuff at the pivot
    g.cyl('gold', (0.44, 0, 1.3), 0.67, 0.1, 8, rot=(0, 90, 0))
    g.ball('red', (1.12, 0, 1.3), (0.925, 0.9, 0.86), 2)                                      # mitt, knuckles at x 2.0
    g.ball('red', (0.95, -0.72, 1.42), (0.5, 0.33, 0.36), 2)                                 # thumb
    for x in (0.1, 0.22, 0.34):
        g.box('white', (x, 0, 1.9), (0.05, 0.34, 0.06))                                      # laces
    s = Obj()
    n, w, H = 4, 0.07, 0.6
    for k in range(n):
        x0, x1 = k / n, (k + 1) / n
        s.slab('steel', [(x0, -H), (x0 + w, -H), (x1, H), (x1 - w, H)], 0.1, pos=(0, -0.2, 1.3))
        s.slab('steel', [(x0, H), (x0 + w, H), (x1, -H), (x1 - w, -H)], 0.1, pos=(0, 0.2, 1.3))
        s.rod('gold', ((x0 + x1) / 2, -0.25, 1.3), ((x0 + x1) / 2, 0.25, 1.3), 0.045, 4)
    for k in range(n + 1):
        x = min(max(k / n, 0.04), 0.96)
        for sz in (-1, 1):
            s.rod('gold', (x, -0.25, 1.3 + sz * 0.55), (x, 0.25, 1.3 + sz * 0.55), 0.04, 4)
    return {'box': b, 'glove': g, 'spring': s}


@asm('catapult')
def _():
    b = Obj()
    for s in (-1, 1):
        b.box('wood', (0, s * 1.25, 0.75), (5.0, 0.5, 0.5))                                  # side rails
        b.box('wood', (0, s * 1.25, 2.0), (0.5, 0.46, 2.1))                                  # uprights
        b.box('steel', (0, s * 1.25, 2.6), (0.56, 0.52, 0.34))
        for sx in (-1, 1):
            beam(b, 'wood', (sx * 1.7, s * 1.25, 1.0), (sx * 0.12, s * 1.25, 2.45), 0.26, 0.3, up=(0, 1, 0))
            b.wheel((sx * 1.7, s * 1.65, 0.6), 0.6, 0.3, 'tan', 'steel', rot=(90, 0, 0), seg=10)
            b.box('steel', (sx * 2.3, s * 1.25, 0.75), (0.2, 0.56, 0.56))
    for sx in (-1, 1):
        b.box('wood', (sx * 2.05, 0, 0.75), (0.4, 2.0, 0.4))
    b.rod('steel', (0, -1.62, 2.6), (0, 1.62, 2.6), 0.15, 6)                                 # axle
    a = Obj()
    P = Vector((0, 0, 2.6))
    d = Vector((-5.0, 0, 0.9 - 2.6)).normalized()
    beam(a, 'wood', P - d * 1.2, P + d * 3.8, 0.5, 0.36)                                     # beam, pivot -> spoon
    beam(a, 'steel', P + d * 3.25, P + d * 3.86, 0.58, 0.44)
    beam(a, 'ink', P - d * 1.0, P - d * 1.9, 0.9, 0.9)                                       # counterweight stub (+X side)
    beam(a, 'gold', P - d * 1.35, P - d * 1.55, 0.97, 0.97)
    a.cyl('steel', (0, -0.5, 2.6), 0.3, 1.0, 8, rot=(-90, 0, 0))
    revolve(a, 'steel', [(0, 0.55), (0.9, 0.65), (1.4, 0.95), (1.6, 1.3), (1.75, 1.3), (1.55, 0.85), (1.0, 0.5), (0, 0.4)],
            10, pos=(-5.0, 0, 0), closed=False)                                               # spoon bowl, open upward
    return {'base': b, 'arm': a}
