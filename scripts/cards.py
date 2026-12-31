#!/usr/bin/env python3
"""The pictures a shared link shows: scripts/cards.py   docs/media -> public/cards/<key>.jpg, 1200 x 630. Run it again when a picture there changes."""
import os
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
os.makedirs('public/cards', exist_ok=True)
# source, how much of its width is kept, and where the middle of the cut lies (0..1 across and down)
CUT = {'bank': ('hero', 0.98, 0.5, 0.54), **{k: (f'tank-{k}', 1, 0.5, 0.5) for k in ('tea', 'forest', 'stones', 'blue', 'tide', 'far')}}
for key, (name, part, x, y) in CUT.items():
    im = Image.open(f'docs/media/{name}.jpg').convert('RGB')
    w = im.width * part; h = w * 630 / 1200
    left = min(max(0, im.width * x - w / 2), im.width - w); top = min(max(0, im.height * y - h / 2), im.height - h)
    out = f'public/cards/{key}.jpg'
    im.resize((1200, 630), Image.LANCZOS, box=(left, top, left + w, top + h)).save(out, quality=84, optimize=True, progressive=True)
    print(out, os.path.getsize(out) // 1024, 'KB')
