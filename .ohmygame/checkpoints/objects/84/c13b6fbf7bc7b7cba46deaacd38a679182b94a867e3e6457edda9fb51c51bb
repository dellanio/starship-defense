"""Measures a raw catalog model so its row in catalog_towers.py CATALOG can be written: the way it faces, where the head starts and where
a barrel begins. Prints slices of the vertex cloud in raw model units (the models are normalised to a 2 unit box, Z up after import).

  blender --background --factory-startup --python-exit-code 1 --python tools/blender/catalog_probe.py -- --slug 04-polymer-acid [--forward -X]

Without --forward the model is read as imported. Give the forward you believe in to see the numbers after the same turn catalog_towers.py
makes, so split / barrel / pivot are read off in the coordinates the script cuts in (the barrel then points along -Y).
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

ROOT = os.getcwd()
FORWARD = {'-Y': 0.0, '+Y': math.pi, '-X': math.pi / 2, '+X': -math.pi / 2}


def args():
    rest = sys.argv[sys.argv.index('--') + 1:]
    return {a[2:]: rest[i + 1] for i, a in enumerate(rest) if a.startswith('--') and i + 1 < len(rest)}


def main():
    options = args()
    slug = options['slug']
    path = os.path.join(ROOT, 'art/towers/models/glb', f'{slug}.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    obj = next(o for o in set(bpy.data.objects) - before if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(obj.matrix_world)
    if options.get('forward'):
        mesh.transform(Matrix.Rotation(FORWARD[options['forward']], 4, 'Z'))
    v = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    lo, hi = v.min(axis=0), v.max(axis=0)
    print(f'PROBE {slug} vertices {len(v)} bbox min {lo.round(3).tolist()} max {hi.round(3).tolist()}')

    print('PROBE slices by height (z): count | x range | y range | widest from the axis')
    step = 0.05
    z = lo[2]
    while z < hi[2]:
        s = v[(v[:, 2] >= z) & (v[:, 2] < z + step)]
        if len(s):
            print(f'  z {z:6.3f}..{z + step:6.3f}  n {len(s):7d}  x {s[:, 0].min():6.3f}..{s[:, 0].max():6.3f}  y {s[:, 1].min():6.3f}..{s[:, 1].max():6.3f}  r {np.hypot(s[:, 0], s[:, 1]).max():5.3f}')
        z += step

    print('PROBE slices along y (what sticks out which way): count | z range | x range')
    y = lo[1]
    while y < hi[1]:
        s = v[(v[:, 1] >= y) & (v[:, 1] < y + step)]
        if len(s):
            print(f'  y {y:6.3f}..{y + step:6.3f}  n {len(s):7d}  z {s[:, 2].min():6.3f}..{s[:, 2].max():6.3f}  x {s[:, 0].min():6.3f}..{s[:, 0].max():6.3f}')
        y += step


main()
