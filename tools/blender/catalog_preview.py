"""Draws one processed catalog tower from three views (front, side, high), so a cut can be judged by eye before the game uses it.

  blender --background --factory-startup --python-exit-code 1 --python tools/blender/catalog_preview.py -- --division light --kind flak --out artifacts/previews/flak.png

Reads src/assets/towers/<division>/{<division>.glb,color.webp,index.json}; writes <out>-front.png, -side.png and -high.png. The model is textured
with the division atlas; a 1 x 1 unit tile is drawn under it for scale.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.getcwd()


def args():
    rest = sys.argv[sys.argv.index('--') + 1:]
    return {a[2:]: rest[i + 1] for i, a in enumerate(rest) if a.startswith('--') and i + 1 < len(rest)}


def main():
    options = args()
    folder = os.path.join(ROOT, 'src/assets/towers', options['division'])
    kind = options['kind']
    out = os.path.normpath(os.path.join(ROOT, options['out']))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    assert kind in json.load(open(os.path.join(folder, 'index.json')))['towers'], f'{kind} is not in the index'

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, f"{options['division']}.glb"))
    parts = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(f'{kind}__')]
    assert parts, f'no parts for {kind}'

    image = bpy.data.images.load(os.path.join(folder, 'color.webp'))
    material = bpy.data.materials.new('atlas')
    material.use_nodes = True
    tree = material.node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    tree.links.new(node.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    tree.nodes.active = node
    for part in parts:
        part.data.materials.clear()
        part.data.materials.append(material)

    # A tile for scale: the game's tiles are 1 unit across.
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, -0.002))
    tile = bpy.context.active_object
    tile_material = bpy.data.materials.new('tile')
    tile_material.diffuse_color = (0.18, 0.2, 0.16, 1)
    tile.data.materials.append(tile_material)

    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE'
    scene.display.shading.show_shadows = True
    scene.render.resolution_x, scene.render.resolution_y = 640, 640
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.color = (0.55, 0.58, 0.62)
    scene.world = world

    # The game's +Z is the barrel; in this Blender scene that is -Y after the glTF import. Look from the front-left, the side and above.
    camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.25
    views = [(-65, 'front'), (0, 'side'), (-45, 'high')]
    shots = []
    for i, (azimuth, label) in enumerate(views):
        height = 0.6 if label != 'high' else 1.5
        a = math.radians(azimuth)
        camera.location = Vector((math.cos(a) * 2.2, math.sin(a) * 2.2 - 0.0, height))
        direction = Vector((0, 0, 0.33)) - camera.location
        camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = out.replace('.png', f'-{label}.png')
        bpy.ops.render.render(write_still=True)
        shots.append(scene.render.filepath)
    print('PREVIEW', ' '.join(shots))


main()
