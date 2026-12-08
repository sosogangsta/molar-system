#!/usr/bin/env python3
"""One-off: lift the shared pieces out of the planet game into core.js and mfever.js for the marble game."""
import re, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))          # tools/mk -> the game folder
game = open(os.path.join(ROOT, 'game.js')).read().split('\n')
fever = open(os.path.join(ROOT, 'fever.js')).read().split('\n')


def cut(lines, a, b, first, last):
    part = lines[a - 1:b]
    assert part[0].strip().startswith(first), (a, part[0])
    assert part[-1].strip().startswith(last), (b, part[-1])
    return '\n'.join(part)


def sub(text, old, new, count=1):
    assert text.count(old) >= 1, old
    return text.replace(old, new, count)


def indent(text, n=2):
    pad = ' ' * n
    return '\n'.join((pad + l) if l.strip() else l for l in text.split('\n'))


# ---------------------------------------------------------------- core.js
dream = cut(game, 96, 164, 'const DreamShader = {', '};')
dream = sub(dream, "heat: { value: 0 }, over: { value: 0 },", "heat: { value: 0 }, over: { value: 0 }, spot: { value: new THREE.Vector3(0.5, 0.5, 0) },")
dream = sub(dream, "heat, over;\n", "heat, over;\n    uniform vec3 spot;\n")
dream = sub(dream, "      col = mix(vec3(0.02, 0.0, 0.05), col, inside);",
            "      // somebody turned the dream down: only a pool of light round the marble is left\n"
            "      col *= mix(1.0, 0.05 + 0.95 * smoothstep(0.34, 0.07, length((vUv - spot.xy) * vec2(aspect, 1.0))), spot.z);\n"
            "      col = mix(vec3(0.02, 0.0, 0.05), col, inside);")
# no VHS tracking tear: a band of the picture jumping sideways 14 times a second reads as dropped frames
dream = sub(dream, "      uv.x += scan * 0.012 * step(0.992, hash(floor(uv.y * 140.0) + floor(time * 14.0)));\n", "")
sky = cut(game, 245, 309, 'const skyMat = new THREE.ShaderMaterial({', '});')
parts = cut(game, 451, 498, 'const PMAX = 800;', 'C_TEAL')
old_grav = '\n'.join(game[485:489])
assert old_grav.strip().startswith('if (pGrav[i] !== 0) {'), old_grav
parts = sub(parts, old_grav, '    if (pGrav[i] !== 0) pVel[j + 1] -= pGrav[i] * dt;')
audio = cut(game, 503, 610, 'const SCALE = [0, 2, 4, 7', '}')
audio = sub(audio, "const playing = G.mode === 'play' || G.mode === 'dying';", "const playing = G.mode !== 'title' && G.mode !== 'over' && G.mode !== 'loading';")
jar = cut(game, 642, 679, 'const jarVert =', '});')

core = '''// core.js — the pieces both dreams share: the weather inside your eye, the sky, sparks, sound, and the jar.
// Lifted from the planet game (game.js) so the marble game can use them without the planet.
export function createCore({ THREE, scene, G, F, skyTex }) {
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  function randDir() {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return V(s * Math.cos(t), u, s * Math.sin(t));
  }
  let pointScale = 600;

  // ============================================================ the weather inside your eye
%s

  // ============================================================ sky
%s

  // ============================================================ particles
%s

  // ============================================================ audio — everything is synthesised
%s

  // ============================================================ the jar
%s

  return {
    DreamShader, skyMat, emit, burst, updateParticles, A, sfx, jarVert, glassU, glassMat, liquidU, liquidMat, randDir,
    setPointScale(v) { pointScale = v; },
    C: { WHITE: C_WHITE, GOLD: C_GOLD, PINK: C_PINK, TEAL: C_TEAL, RED: C_RED, CREAM: C_CREAM },
  };
}
''' % tuple(indent(x) for x in (dream, sky, parts, audio, jar))
open(os.path.join(ROOT, 'core.js'), 'w').write(core)

# ---------------------------------------------------------------- mfever.js
head = open(os.path.join(HERE, 'fever_head.js')).read()
mid = open(os.path.join(HERE, 'fever_mid.js')).read()
a = cut(fever, 76, 275, '// ============================================================ sound and voice', '}')
b = cut(fever, 687, 793, '// ============================================================ per-frame', '}')
# the voice, a little louder
a = sub(a, "u.volume = o.vol || 0.7;", "u.volume = o.vol || 0.95;")
a = sub(a, "say(s.title, { vol: 0.5 });", "say(s.title, { vol: 0.85 });")
b = sub(b, "S.temp = Math.min(42.2, 37 + S.t / 52 + S.heat);", "S.heat = Math.max(0, S.heat - dt * 0.012);\n    S.temp = Math.min(42.2, 37 + (G.depth - 1) * 0.42 + S.t / 400 + S.heat);")
# the screen should not warp much: the fever is weather, not seasickness
b = sub(b, "F.roll = Math.sin(S.t * 0.6) * 0.012 * h * h; F.fov = Math.sin(S.t * 0.9) * h * 0.8;", "F.roll = Math.sin(S.t * 0.6) * 0.004 * h * h; F.fov = Math.sin(S.t * 0.9) * h * 0.3;")
# the voice never talks over itself: a passing remark (soft) waits its turn or is dropped, anything else queues behind what is being said
a = sub(a, "      synth.cancel();\n      const u = new SpeechSynthesisUtterance", "      if (synth.speaking || synth.pending) { if (o.soft || synth.pending) return; }\n      const u = new SpeechSynthesisUtterance")
# every symptom is over sooner
a = sub(a, "dur: Array.isArray(def.dur) ? rand(def.dur[0], def.dur[1]) : def.dur || 0,", "dur: (Array.isArray(def.dur) ? rand(def.dur[0], def.dur[1]) : def.dur || 0) * 0.6,")
b = sub(b, "T.heat = clamp((h - 0.4) / 3, 0, 1);", "T.heat = clamp((h - 0.4) / 3, 0, 1) * 0.3;")
b = sub(b, "T.zoom = clamp((h - 0.8) / 3, 0, 0.8);", "T.zoom = clamp((h - 0.8) / 3, 0, 0.8) * 0.2;")
# the first three dreams get fewer symptoms: there is enough to learn down there already
b = sub(b, "Math.max(2.5, 8.5 - h * 1.7) * rand(0.8, 1.25)", "(Math.max(2.5, 8.5 - h * 1.7) + Math.max(0, 5 - G.depth) * 1.5) * rand(0.8, 1.25)")
# the voice: the old lines and the new ones (talk.js) in one shuffled bag, said aloud more often, and never over another line
b = sub(b, "if (S.thoughtT <= 0) { S.thoughtT = rand(9, 16) - Math.min(4, h); const line = pick(THOUGHTS); thought(line); if (Math.random() < 0.3) say(line, { vol: 0.45, rate: 0.78 }); }",
        "if (S.thoughtT <= 0) { if ((G.talkCd || 0) > 0) S.thoughtT = 2.5; else { S.thoughtT = rand(8, 14) - Math.min(4, h); const line = nextLine(); thought(line, 5); if (line.split(' ').length <= 5 && Math.random() < 0.8) say(line, { vol: 0.85, rate: 0.9, soft: true }); G.talkCd = 5; } }")
b = sub(b, "function onHit() { S.heat += 0.12;", "function onHit() { S.heat += 0.07;")
b = sub(b, "S.thoughtT = 9; S.flashT = 18; S.lieT = 14; S.last = '';", "S.thoughtT = 9; S.flashT = 18; S.lieT = 14; S.last = ''; S.next = 13; S.auraNext = 22;")
# a level gets 5 to 10 symptoms and auras in all (marble.js sets S.cap and clears S.lvl on each new level), handed out as you
# get along the course so they are spread over it; if the level is running behind five, the next one comes sooner
a = sub(a, "S.seen.add(id); S.last = s.title;", "S.seen.add(id); S.lvl = (S.lvl || 0) + 1; S.last = s.title;")
b = sub(b, "    S.next -= dt;\n    if (S.next <= 0) {", "    const cL = ctx.course().length, prog = cL > 0 ? clamp(G.s / cL, 0, 1) : 1, cap = S.cap || 8;\n    const room = () => (S.lvl || 0) < Math.min(cap, 1 + Math.floor(cap * prog));\n    if ((S.lvl || 0) < Math.floor(5 * prog)) S.next = Math.min(S.next, 2);\n    S.next -= dt;\n    if (S.next <= 0) {")
b = sub(b, "S.next = n < lim && startRandom(false)", "S.next = n < lim && room() && startRandom(false)")
b = sub(b, "&& startRandom(true) ?", "&& room() && startRandom(true) ?")
b = sub(b, "    S, T, defs, order, things, CAMS, cardArt, showArt, update, draw, hudUpdate, scoreText, reset, onHit, onDie, stats,",
        "    S, T, defs, order, things, CAMS, cardArt, showArt, update, draw, hudUpdate, scoreText, reset, onHit, onDie, stats, endLie,")
open(os.path.join(ROOT, 'mfever.js'), 'w').write(head + a + '\n' + mid + b + '\n')
print('core.js', len(core), 'mfever.js', len(head + a + mid + b))
