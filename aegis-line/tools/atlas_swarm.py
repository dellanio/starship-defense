"""Packs the six bugs' textures into one atlas per map, so the whole swarm costs four textures.

Run from the project root after tools/blender/meshy_bug.py (needs Pillow):
  python tools/atlas_swarm.py

The cell order must match SWARM in src/render/bugModels.ts: three columns, two rows.
"""
import os

from PIL import Image

ORDER = ('hatchling', 'scout', 'warrior', 'tanker', 'flyer', 'queen')
ROOT = os.path.join('src', 'assets', 'swarm')

for name, cell, quality in (('color', 1024, 86), ('normal', 1024, 88), ('orm', 512, 86), ('glow', 512, 85)):
    atlas = Image.new('RGB', (cell * 3, cell * 2), (0, 0, 0))
    for index, bug in enumerate(ORDER):
        path = os.path.join(ROOT, bug, f'{name}.webp')
        if not os.path.exists(path):
            continue  # only the queen glows
        tile = Image.open(path).convert('RGB').resize((cell, cell), Image.LANCZOS)
        atlas.paste(tile, ((index % 3) * cell, (index // 3) * cell))
    out = os.path.join(ROOT, f'atlas-{name}.webp')
    atlas.save(out, 'WEBP', quality=quality, method=6)
    print(f'{out} {atlas.size} {os.path.getsize(out)} bytes')
