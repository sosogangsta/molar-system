#!/usr/bin/env python3
"""Merge the per-batch image manifests into the two files the game loads:
   assets/gfx/manifest.json     (in-game graphics, by category)
   assets/journal/journal.json  (dream journal pages)
Images that failed, or that came back with lettering in them, are left out here."""
import glob, json, os, struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

# journal pages with stray lettering (found by OCR + by eye) or off-style
JOURNAL_SKIP = {84, 96, 107, 152, 263, 272, 276, 313, 318, 324, 338, 349, 367, 376, 384, 391, 395,
                415, 417, 442, 461, 466, 478, 498, 510, 519, 530}
# posters whose lettering came out as readable words
POSTER_SKIP = {'poster_07.jpg', 'poster_08.jpg', 'poster_13.jpg', 'poster_23.jpg'}


def jpeg_size(path):
    with open(path, 'rb') as f:
        f.read(2)
        while True:
            b = f.read(1)
            while b and b != b'\xff':
                b = f.read(1)
            while b == b'\xff':
                b = f.read(1)
            if not b:
                return None
            m = b[0]
            if m in (0xC0, 0xC1, 0xC2):
                f.read(3)
                h, w = struct.unpack('>HH', f.read(4))
                return w, h
            n = struct.unpack('>H', f.read(2))[0]
            f.seek(n - 2, 1)


def entries(pattern):
    out = []
    for p in sorted(glob.glob(os.path.join(ROOT, pattern))):
        if p.endswith('.plan.json'):
            continue
        out += json.load(open(p))
    return out


def title(e):
    return ' '.join(str(e.get('title', '')).split()).upper()


gfx = {}
for cat in ['sky', 'ground', 'swatch', 'iris', 'plate', 'card', 'cutout', 'poster', 'ui']:
    rows = []
    for e in entries(f'assets/gfx/{cat}/G?.json'):
        path = os.path.join(ROOT, 'assets/gfx', cat, e['file'])
        if not e.get('ok') or not os.path.exists(path):
            continue
        if cat == 'poster' and e['file'] in POSTER_SKIP:
            continue
        row = {'f': e['file'], 't': title(e)}
        if cat in ('card', 'ui'):
            row['k'] = e.get('key') or e.get('kind')
        if cat in ('cutout', 'poster', 'card'):
            w, h = jpeg_size(path)
            row['a'] = round(w / h, 4)
        if cat == 'cutout':
            row['k'] = e.get('kind', 'stand')
        rows.append(row)
    rows.sort(key=lambda r: r['f'])
    gfx[cat] = rows
json.dump(gfx, open(os.path.join(ROOT, 'assets/gfx/manifest.json'), 'w'), separators=(',', ':'))

pages = []
for e in entries('assets/journal/parts/J?.json'):
    i = int(e['id'])
    if not e.get('ok') or i in JOURNAL_SKIP:
        continue
    if not os.path.exists(os.path.join(ROOT, 'assets/journal/1k', e['file'])):
        continue
    pages.append({'i': i, 't': title(e)})
pages.sort(key=lambda r: r['i'])
json.dump(pages, open(os.path.join(ROOT, 'assets/journal/journal.json'), 'w'), separators=(',', ':'))

print({k: len(v) for k, v in gfx.items()}, 'journal', len(pages))
kinds = {}
for r in gfx['cutout']:
    kinds[r['k']] = kinds.get(r['k'], 0) + 1
print('cutout kinds', kinds, 'ui kinds', sorted({r['k'] for r in gfx['ui']}))
print('card keys', ' '.join(r['k'] for r in gfx['card']))
