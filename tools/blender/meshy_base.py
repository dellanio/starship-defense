"""Turns the Meshy command building into the siege base: one mesh, compressed textures, lit windows.

Run from the project root:
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/meshy_base.py

Input is art/meshy/base-source.glb (Z up in Blender, entrance towards -Y, which becomes the game's +Z).
Output: src/assets/base/{base.glb,color.webp,normal.webp,orm.webp,glow.webp}.
"""
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

ROOT = os.getcwd()
OUT = os.path.normpath(os.path.join(ROOT, 'src/assets/base'))
sys.path.insert(0, os.path.join(ROOT, 'tools/blender'))
# The deepest horizontal side, in tiles: the building covers the 3 x 3 base.
FOOTPRINT = 2.8
LIMIT = 14000
SIZE = 1024


def images_of(obj):
    found = {}
    for link in obj.data.materials[0].node_tree.links:
        image = getattr(link.from_node, 'image', None)
        if not image:
            continue
        if link.to_node.type == 'NORMAL_MAP':
            found['normal'] = image
        elif link.to_node.type == 'SEPARATE_COLOR':
            found['orm'] = image
        elif link.to_socket.name == 'Base Color':
            found['color'] = image
    assert set(found) == {'color', 'normal', 'orm'}, f'maps: {sorted(found)}'
    return found


def pixels(image, size):
    copy = image.copy()
    copy.scale(size, size)
    data = np.empty(size * size * 4, dtype=np.float32)
    copy.pixels.foreach_get(data)
    bpy.data.images.remove(copy)
    return data.reshape(size, size, 4)


def save(data, name, quality):
    size = data.shape[0]
    image = bpy.data.images.new(name, size, size, alpha=False)
    data[..., 3] = 1.0
    image.pixels.foreach_set(data.ravel())
    path = os.path.join(OUT, f'{name}.webp')
    image.filepath_raw = path
    image.file_format = 'WEBP'
    image.save(quality=quality)
    print(f'MAP {name} {size} {os.path.getsize(path)} bytes')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.normpath(os.path.join(ROOT, 'art/meshy/base-source.glb'))
    assert os.path.isfile(path), f'missing ({len(path)} chars): {path}'
    bpy.ops.import_scene.gltf(filepath=path)
    obj = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)

    images = images_of(obj)
    color = pixels(images['color'], SIZE)
    # Lamps and windows: bright, strongly warm paint. They become an emissive map.
    r, g, b = color[..., 0], color[..., 1], color[..., 2]
    lit = np.clip((r - 0.5) / 0.2, 0, 1) * np.clip((r - b - 0.18) / 0.15, 0, 1) * np.clip((g - b - 0.05) / 0.12, 0, 1)
    glow = color.copy()
    glow[..., :3] = color[..., :3] * lit[..., None]
    print(f'GLOW {(lit > 0.5).mean():.4f} of the texture')
    # The generator painted the walls darker and greyer than the reference: lift the shadows and warm them.
    color[..., :3] = np.power(color[..., :3], 0.82) * np.array([1.06, 1.0, 0.9], dtype=np.float32)
    color[..., :3] = np.clip(color[..., :3], 0, 1)
    save(color, 'color', 86)
    save(glow, 'glow', 80)
    save(pixels(images['normal'], SIZE), 'normal', 88)
    save(pixels(images['orm'], SIZE // 2), 'orm', 86)

    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    floor = min(v.co.z for v in mesh.vertices)
    scale = FOOTPRINT / max(max(xs) - min(xs), max(ys) - min(ys))
    mesh.transform(Matrix.Scale(scale, 4) @ Matrix.Translation((-(max(xs) + min(xs)) / 2, -(max(ys) + min(ys)) / 2, -floor)))
    triangles = sum(len(p.vertices) - 2 for p in mesh.polygons)
    bpy.context.view_layer.objects.active = obj
    if triangles > LIMIT:
        modifier = obj.modifiers.new('lod', 'DECIMATE')
        modifier.ratio = LIMIT / triangles * 0.99
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.name = 'base'
    obj.data.name = 'base'
    height = max(v.co.z for v in obj.data.vertices)
    print(f'BASE triangles {sum(len(p.vertices) - 2 for p in obj.data.polygons)} scale {scale:.3f} height {height:.3f}')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    out = os.path.join(OUT, 'base.glb')
    bpy.ops.export_scene.gltf(
        filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
        export_texcoords=True, export_materials='NONE', export_apply=True)
    print(f'GLB {os.path.getsize(out)} bytes')


main()
