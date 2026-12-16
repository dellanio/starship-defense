"""Cuts the two flying towers' Meshy aircraft (art/towers/models/glb/10-drone-jet.glb and 11-gunship.glb) into game airframes: the same
low poly and bake as the turrets (tools/blender/catalog_towers.py), one shared 2x1 atlas, written to src/assets/aircraft/.

  blender --background --factory-startup --python-exit-code 1 --python tools/blender/aircraft.py

Each airframe is turned nose along -Y (the game's +Z once exported), centred on its own middle (the sim's craft position) and scaled to its
length on the board. The gunship's two rotors, on pylons left and right of the cabin, come out as their own parts so the game can spin them:
every face above `rotor_z` within `rotor_radius` of a hub belongs to that hub's rotor. index.json gives each rotor's hub in game
coordinates (x right, y up, z forward) and its turning sense (the two turn against each other).

Measured on the raw downloads (normalised to a 2 unit box, Z up after import) with a slice probe:
  drone   nose at -X (the tall tail fins sit at x 0.7..0.9); 1.9 long, wings 1.68.
  gunship nose at -X (chin gun at x -0.72, fin at +x); cabin and stub wings along x, rotor pylons at y +-0.61, hubs at x -0.06, z 0.24..0.29;
          blades at z 0.20..0.22 reaching 0.42 from their hub; the cabin roof stays under z 0.17.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.getcwd(), 'tools', 'blender'))
import catalog_towers as ct  # noqa: E402

OUT = os.path.join(os.getcwd(), 'src/assets/aircraft')
ct.COLUMNS, ct.ROWS = 2, 1
TRIANGLES = 5000

AIRCRAFT = {
    '10-drone-jet': dict(kind='drone', cell=(0, 0), forward='-X', length=0.7, rotors=[]),
    '11-gunship': dict(kind='gunship', cell=(1, 0), forward='-X', length=0.95, rotor_z=0.185, rotor_radius=0.47, hub_z=0.235,
                       rotors=[dict(name='rotorL', hub=(-0.06, -0.61), spin=1), dict(name='rotorR', hub=(-0.06, 0.61), spin=-1)]),
}


def build(slug, spec, maps):
    kind = spec['kind']
    high = ct.load(slug)
    low = ct.low_poly(high, kind)
    baked = ct.bake_maps(high, low, kind)
    for key, image in baked.items():
        target = maps[key]
        size = target.shape[0] // ct.ROWS
        tile = ct.pixels(image, size)
        column = spec['cell'][0]
        target[0:size, column * size:(column + 1) * size] = tile
        bpy.data.images.remove(image)
    bpy.data.objects.remove(high)
    ct.finish(low)

    # Each hub is the centroid of its mast tip (everything above hub_z on its side), in raw coordinates, before the turn; the given hubs are
    # only the first guess that tells the sides apart.
    raw_co = ct.coords(low)
    for rotor in spec['rotors']:
        tip = raw_co[(raw_co[:, 2] > spec['hub_z']) & (np.sign(raw_co[:, 1]) == np.sign(rotor['hub'][1]))]
        rotor['hub'] = (float(tip[:, 0].mean()), float(tip[:, 1].mean()))
        print(f'HUB {rotor["name"]} raw {rotor["hub"]} from {len(tip)} vertices')
    # Rotor faces are picked in raw coordinates, before the turn.
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bm.faces.index_update()
    groups = {'body': set()}
    for rotor in spec['rotors']:
        groups[rotor['name']] = set()
    for face in bm.faces:
        c = face.calc_center_median()
        owner = 'body'
        if spec['rotors'] and c.z > spec['rotor_z']:
            for rotor in spec['rotors']:
                if math.hypot(c.x - rotor['hub'][0], c.y - rotor['hub'][1]) < spec['rotor_radius']:
                    owner = rotor['name']
        groups[owner].add(face.index)

    raw = ct.coords(low)
    lo, hi = raw.min(axis=0), raw.max(axis=0)
    centre = (lo + hi) / 2
    turn = Matrix.Rotation(ct.FORWARD[spec['forward']], 4, 'Z')
    # The length is measured along the nose axis after the turn.
    turned = np.array([(turn @ Matrix.Translation(tuple(-centre))) @ v.co for v in low.data.vertices])
    scale = spec['length'] / float(np.ptp(turned[:, 1]))
    place = Matrix.Scale(scale, 4) @ turn @ Matrix.Translation(tuple(-centre))

    objects, rotors = [], []
    for name, ids in groups.items():
        if not ids:
            continue
        obj = ct.extract(bm, low, ids, f'{kind}__{name}')
        ct.to_cell(obj.data, spec['cell'])
        obj.data.transform(place)
        ct.finish(obj)
        objects.append(obj)
    bm.free()
    bpy.data.objects.remove(low)
    total = sum(ct.triangle_count(o) for o in objects)
    if total > TRIANGLES:
        objects = [ct.decimated(o, TRIANGLES / total, o.name) for o in objects]
    for rotor in spec['rotors']:
        obj = next(o for o in objects if o.name == f'{kind}__{rotor["name"]}')
        co = ct.coords(obj)
        # The hub, placed like the mesh, at the height of its blades. Blender (x, y, z) -> game (x, z, -y).
        hub = place @ Vector((rotor['hub'][0], rotor['hub'][1], 0.0))
        hx, hy = float(hub.x), float(hub.y)
        hz = float(np.median(co[:, 2]))
        rotors.append(dict(part=rotor['name'], pivot=[round(float(hx), 4), round(hz, 4), round(float(-hy), 4)], spin=rotor['spin'],
                           radius=round(float(np.hypot(co[:, 0] - hx, co[:, 1] - hy).max()), 3)))
    every = np.vstack([ct.coords(o) for o in objects])
    row = dict(slug=slug, cell=list(spec['cell']), triangles=sum(ct.triangle_count(o) for o in objects),
               parts={o.name.split('__')[1]: ct.triangle_count(o) for o in objects}, scale=round(scale, 4),
               length=round(float(np.ptp(every[:, 1])), 3), span=round(float(np.ptp(every[:, 0])), 3), rotors=rotors)
    print(f'AIRCRAFT {kind}: {row}')
    return objects, row


def main():
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    maps = {key: np.zeros((size * ct.ROWS, size * ct.COLUMNS, 4), dtype=np.float32) for key, (size, _) in ct.BAKE.items()}
    exported, craft = [], {}
    for slug, spec in AIRCRAFT.items():
        objects, row = build(slug, spec, maps)
        exported += objects
        craft[spec['kind']] = row
    ct.save_atlas(maps['color'], os.path.join(OUT, 'color.webp'), 86, 'sRGB')
    ct.save_atlas(maps['normal'], os.path.join(OUT, 'normal.webp'), 88)
    ct.save_atlas(maps['orm'], os.path.join(OUT, 'orm.webp'), 86)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in exported:
        obj.select_set(True)
    path = os.path.join(OUT, 'aircraft.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
                              export_texcoords=True, export_materials='NONE', export_apply=False)
    print(f'GLB {os.path.getsize(path)} bytes')
    with open(os.path.join(OUT, 'index.json'), 'w') as f:
        json.dump({'atlas': {'columns': ct.COLUMNS, 'rows': ct.ROWS, 'cell': ct.CELL}, 'aircraft': craft}, f, indent=2)
        f.write('\n')


main()
