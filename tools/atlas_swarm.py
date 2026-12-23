"""Packs the twelve bugs' textures into one atlas per map, so the whole swarm costs four textures.

Run from the project root after tools/blender/meshy_bug.py (needs Pillow):
  python tools/atlas_swarm.py

The cell order must match SWARM in src/render/bugModels.ts: four columns, three rows.
Cells are 768 px: twelve of them weigh about what six of 1024 did, and a phone holds the same four textures.
"""
import os

from PIL import Image

ORDER = ('hatchling', 'scout', 'warrior', 'tanker', 'flyer', 'queen', 'burrower', 'stalker', 'spitter', 'bloater', 'mender', 'howler')
ROOT = os.path.join('src', 'assets', 'swarm')

for name, cell, quality in (('color', 768, 86), ('normal', 768, 88), ('orm', 384, 86), ('glow', 384, 85)):
    atlas = Image.new('RGB', (cell * 4, cell * 3), (0, 0, 0))
    for index, bug in enumerate(ORDER):
        path = os.path.join(ROOT, bug, f'{name}.webp')
        if not os.path.exists(path):
            continue  # only a few glow
        tile = Image.open(path).convert('RGB').resize((cell, cell), Image.LANCZOS)
        atlas.paste(tile, ((index % 4) * cell, (index // 4) * cell))
    out = os.path.join(ROOT, f'atlas-{name}.webp')
    atlas.save(out, 'WEBP', quality=quality, method=6)
    print(f'{out} {atlas.size} {os.path.getsize(out)} bytes')
