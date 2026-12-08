# MOLAR SYSTEM

A fever-dream marble run for the browser. You are an eye in a glass jar, rolling downhill through a dream built
like a pinball table and a chain-reaction machine. Tow the teeth you find to the moon at the bottom of each
level before you wake up.

## Play

The game has to be served over http; opening `index.html` straight from disk will not load it.

- macOS: double-click `play.command`.
- Anywhere with Python 3: run `python3 serve.py` in this folder and open http://localhost:8125.

Nothing to install or build: three.js is vendored in `vendor/`.

## Keys

Arrow keys or W A S D roll · Space hop · C camera · J dream journal · M mute · V voices · P pause.

## How it goes

- **Sleep** is your timer. It drains as you roll; teeth fed to the moon, night lights and going fast give it back.
- **Teeth** follow you in a chain. Getting hit scatters some; falling off the edge loses half of them.
- **The moon** eats the chain at the bottom of each level and swallows you down to the next one.
- **The slot machine** comes out if you bring the moon at least four fifths of a level's teeth. Every single
  tooth is the jackpot: five levels down in one go.
- **Fever** rises the deeper you get, and brings symptoms with it: the floor breathes, the colours turn, the
  controls lie. Each level has between five and ten of them.

## Credits and licences

Third-party models, sounds and code, and how the rest was made, are listed in [CREDITS.md](CREDITS.md).
No licence has been chosen yet for the game's own code and artwork.
