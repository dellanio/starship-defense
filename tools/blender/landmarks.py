"""Cuts a campaign phase's Meshy landmark into a game model: the same low poly and bake as the turrets (tools/blender/catalog_towers.py),
with its own atlas, written to src/assets/landmarks/<id>/ (plan docs/superpowers/plans/2026-12-08-cenarios-4-10.md, Task 2).

  blender --background --factory-startup --python-exit-code 1 --python tools/blender/landmarks.py -- --id marsh --src <raw.glb> --height 4.5

The model is centred on its footprint, set on the ground (lowest point at y 0) and scaled to `--height` world units. Two parts come out:
`landmark` (at most HIGH triangles, desktop) and `landmark__lod` (at most LOD triangles, the phone tier), sharing one unwrap and one bake.
index.json gives the counts, the height and the footprint (width along x, depth along z) in world units.
"""
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.getcwd(), 'tools', 'blender'))
import catalog_towers as ct  # noqa: E402

HIGH = 12000
LOD = 5000
ct.COLUMNS, ct.ROWS = 1, 1


def main():
    options = ct.args()
    ident, src, height = options['id'], os.path.abspath(options['src']), float(options['height'])
    assert os.path.isfile(src), f'missing raw model: {src}'
    out = os.path.join(os.getcwd(), 'src/assets/landmarks', ident)
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # catalog_towers loads by slug from its RAW folder: point it at the source's folder.
    ct.RAW = os.path.dirname(src)
    slug = os.path.splitext(os.path.basename(src))[0]
    high = ct.load(slug)
    ct.LOW = HIGH
    low = ct.low_poly(high, ident)
    baked = ct.bake_maps(high, low, ident)
    maps = {key: ct.pixels(image, ct.BAKE[key][0]) for key, image in baked.items()}
    for image in baked.values():
        bpy.data.images.remove(image)
    bpy.data.objects.remove(high)
    ct.finish(low)
    ct.to_cell(low.data, (0, 0))

    # Footprint centre on the origin, lowest point on the ground, scaled to the height. Blender Z up; the exporter turns it to Y up.
    co = ct.coords(low)
    lo, hi = co.min(axis=0), co.max(axis=0)
    scale = height / float(hi[2] - lo[2])
    place = Matrix.Scale(scale, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    low.data.transform(place)
    low.name = 'landmark'
    if ct.triangle_count(low) > HIGH:
        ct.decimated(low, HIGH / ct.triangle_count(low), 'landmark')

    lod = low.copy()
    lod.data = low.data.copy()
    bpy.context.scene.collection.objects.link(lod)
    ct.decimated(lod, LOD / ct.triangle_count(lod), 'landmark__lod')

    ct.save_atlas(maps['color'], os.path.join(out, 'color.webp'), 86, 'sRGB')
    ct.save_atlas(maps['normal'], os.path.join(out, 'normal.webp'), 88)
    ct.save_atlas(maps['orm'], os.path.join(out, 'orm.webp'), 86)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (low, lod):
        obj.select_set(True)
    path = os.path.join(out, 'landmark.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
                              export_texcoords=True, export_materials='NONE', export_apply=False)
    every = ct.coords(low)
    row = dict(id=ident, source=os.path.basename(src), triangles=ct.triangle_count(low), lodTriangles=ct.triangle_count(lod),
               height=round(float(np.ptp(every[:, 2])), 3), footprint=[round(float(np.ptp(every[:, 0])), 3), round(float(np.ptp(every[:, 1])), 3)],
               scale=round(scale, 4))
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump(row, f, indent=2)
        f.write('\n')
    print(f'LANDMARK {row} GLB {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
