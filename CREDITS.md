# MOLAR SYSTEM — credits

A fever-dream marble run for the browser. You are an eye suspended in a glass ball of your own tears, rolling downhill through a dream that
is built like a pinball table and a chain-reaction contraption: wire ramps and loops, steel chutes, glass pipes,
a cannon, a crane, a lift wheel, rafts, see-saws, trapdoors, pop bumpers, slingshots, drop targets, spinners,
flippers, a plunger lane, and machines where a button sets off a boot, which sets off everything else.
Tow the teeth you find to the moon at the bottom before you wake up.

## How to run

Double-click `play.command`, or run `python3 serve.py` in this folder and open http://localhost:8125.
The game has to be served over http; opening `index.html` straight from disk will not load it.

Keys: arrow keys or W A S D roll · Space hop · C camera · J dream journal · M mute · V voices · P pause.

Three things the game does not explain at length:

- **Too many eyes.** A jar of spare eyes (at the door of every bumper field, and now and then elsewhere), or
  knocking a whole bank of paintings down, gives you extra marbles for about twenty seconds. They all steer with
  the same keys, everything pays double, and any still on the course at the end become gold teeth in tow. Fall
  off while a spare is still rolling and you carry on as the spare.
- **The moon's slot machine.** Bring the moon at least four fifths of a level's teeth and it wheels out a slot
  machine. Most pulls come to nothing; a good one drops you two, three or four levels at once. Bring it every
  single tooth and the reels show three gold teeth: five levels down. Falling off the edge costs half the teeth
  you are towing, so it is harder than it sounds.
- **False awakenings.** Occasionally the wake-up screen is part of the dream: the numbers are somebody else's
  and the score has not stopped. Press Space and you are back on the last bed with everything you had. Never on
  your first deaths, never twice in one run.

The earlier version of the game, where you run round a small planet, is still here at
http://localhost:8125/planet.html.

## Third-party 3D models

These came from Poly Pizza through the Blender add-on and are bundled inside
`assets/models/molar_assets.glb` and `assets/models/fever_assets.glb`.

Creative Commons Attribution 3.0 (CC BY 3.0, https://creativecommons.org/licenses/by/3.0/):

- "Hand" by Poly by Google — https://poly.pizza/m/btWmPNVSKUc
- "Tooth" by sugamo — https://poly.pizza/m/66NBoNdhb03
- "Piano" by Poly by Google — https://poly.pizza/m/1YoE664mJTd
- "Flamingo" by Хмара Сергей — https://poly.pizza/m/5hUIvLVFqet
- "Phone" by Poly by Google — https://poly.pizza/m/esa-gfuZgup

Each was rescaled, recoloured and re-exported for the game.

Public domain (CC0):

- "Alarm Clock" by CreativeTrio — https://poly.pizza/m/y5f363OS9C
- "Fish" by Quaternius — https://poly.pizza/m/BEcU9rjiAq
- "Door" by Quaternius — https://poly.pizza/m/a948jjnuaL
- "Bathtub" by Kenney — https://poly.pizza/m/kVFRyNEn4F
- "Bed Single" by Kenney — https://poly.pizza/m/sn8az3odMR
- "Chair" by Quaternius — https://poly.pizza/m/iMNqRzPwwe
- "Horse" by Quaternius — https://poly.pizza/m/F8HAAcLeBL

## Made for this game

- **The menagerie** (`assets/models/menagerie.glb`, 200 objects) and the moon, the eye, the walker and the other
  bespoke models were built in Blender by script. The recipes for the 200 objects are in `tools/blender/`.
- **Paintings**: every image under `assets/gfx/` and `assets/journal/`, plus `assets/tex/`, was generated with
  Figma Weave (Nano Banana and Nano Banana 2.1). 1,015 of them are in the game: 621 dream-journal pages and
  394 skies, grounds, cut-outs, cards, plates, posters, irises, swatches and screens. Another 31 (27 journal
  pages and 4 posters) are on disk but left out because stray lettering crept into them.
  `tools/build_manifest.py` rebuilds the two lists the game loads and records which images were left out.
- **The machine kit** (`assets/models/machine.glb`, 32 assemblies in 51 moving parts: flippers, bumpers,
  slingshots, the cannon, the crane, the lift wheel, the drawbridge, the boot, the hammer and the rest) was also
  built in Blender by script: `tools/blender/machine_lib.py`, `machine_01.py` to `machine_04.py`, and
  `machine_run.py` to rebuild and re-export all of it. `assets/models/machine.json` lists every part with its
  pivot and size.
- The machines are staffed from the menagerie: things with mouths swallow marbles into pipes, tall things have
  chutes wound round them, things on wheels pull the rafts, heavy things hang from the pendulums, and the
  paintings are the drop targets and the dominoes.
- Music, the continuous sounds (rolling, the floor's hum, the heartbeat) and the voice are synthesised in the
  browser (Web Audio and the system speech voice).

## Sound effects

The recorded effects in `assets/sfx/` are from Kenney (https://www.kenney.nl): Impact Sounds, Interface Sounds
and Music Jingles, all Creative Commons Zero (CC0). File names are unchanged from the packs; `sfxfx.js` runs a
tape effect and a chorus over them as they load. `assets/sfx/manifest.json` says which file plays for what.

## Code

- three.js r170 — MIT licence, © three.js authors (vendored in `vendor/`).
- Everything else in this folder was written for this project. The marble game is `index.html` with `marble.js`
  (the game and its physics, written by hand: no physics library), `course.js` (the level generator and the surface
  the marble feels), `toys.js` (rides, moving floors, pinball furniture and the chain reactions) and `things.js`
  (everything else on a course, and the paintings). `terrain.js` is the floor that breathes and ripples,
  `sound.js` and `sfxfx.js` are the sound, and `slot.js` is the moon's slot machine. `core.js` and `mfever.js` are generated from the planet
  version's `game.js` and `fever.js` by `python3 tools/mk/build.py`; change the pieces in `tools/mk/`, not the
  generated files.
