"""Turns the Meshy soldier into the walking defender: torso and two legs on hip pivots, in two levels of detail.

Run from the project root:
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/meshy_soldier.py [-- <preview folder>]

Input is art/meshy/soldier-source.glb (Z up in Blender, rifle towards -Y, which becomes the game's +Z).
Output: src/assets/soldier/{soldier.glb,color.webp,normal.webp,orm.webp}.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.getcwd()
OUT = os.path.normpath(os.path.join(ROOT, 'src/assets/soldier'))
# Height in tiles.
HEIGHT = 0.55
# Where the legs are cut off, as a share of the height, and how much of the thigh they keep above it.
HIP, OVERLAP = 0.45, 0.035
LEVELS = {'near': 2900, 'far': 780}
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


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def cut(source, name, keep):
    """A copy of the source holding the faces whose centre passes `keep`."""
    obj = source.copy()
    obj.data = source.data.copy()
    obj.name = obj.data.name = name
    bpy.context.scene.collection.objects.link(obj)
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.delete(mesh, geom=[f for f in mesh.faces if not keep(f.calc_center_median())], context='FACES')
    mesh.to_mesh(obj.data)
    mesh.free()
    return obj


def decimate(obj, ratio):
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('lod', 'DECIMATE')
    modifier.ratio = ratio
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def preview(objects, folder, tag):
    scene = bpy.context.scene
    for o in scene.collection.objects:
        if o.type == 'MESH':
            o.hide_render = o not in objects
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x = scene.render.resolution_y = 400
    scene.view_settings.view_transform = 'Standard'
    if not scene.world:
        world = bpy.data.worlds.new('w')
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.56, 0.58, 1)
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        sun.data.energy = 3.0
        sun.rotation_euler = (math.radians(45), math.radians(10), math.radians(35))
        scene.collection.objects.link(sun)
        camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = HEIGHT * 1.35
        scene.collection.objects.link(camera)
        scene.camera = camera
    centre = Vector((0, 0, HEIGHT / 2))
    for index, angle in enumerate((0, 90, 215, 305)):
        a, e = math.radians(angle), math.radians(20)
        direction = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        scene.camera.location = centre + direction * 3
        scene.camera.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(folder, f'{tag}{index}.png')
        bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.normpath(os.path.join(ROOT, 'art/meshy/soldier-source.glb'))
    assert os.path.isfile(path), f'missing ({len(path)} chars): {path}'
    bpy.ops.import_scene.gltf(filepath=path)
    source = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    mesh = source.data
    mesh.transform(source.matrix_world)
    source.matrix_world = Matrix.Identity(4)

    images = images_of(source)
    color = pixels(images['color'], SIZE)
    # The armour is nearly black in the sun of the desert: lift the shadows so the figure reads.
    color[..., :3] = np.clip(np.power(color[..., :3], 0.8) * np.array([1.05, 1.04, 0.98], dtype=np.float32), 0, 1)
    save(color, 'color', 86)
    save(pixels(images['normal'], SIZE), 'normal', 88)
    save(pixels(images['orm'], SIZE // 2), 'orm', 86)

    zs = [v.co.z for v in mesh.vertices]
    floor, top = min(zs), max(zs)
    # Stand him on the ground, centred between the hips, at the game's height.
    hips = [v.co for v in mesh.vertices if abs((v.co.z - floor) / (top - floor) - HIP) < 0.03]
    middle_x = (max(c.x for c in hips) + min(c.x for c in hips)) / 2
    middle_y = (max(c.y for c in hips) + min(c.y for c in hips)) / 2
    scale = HEIGHT / (top - floor)
    mesh.transform(Matrix.Scale(scale, 4) @ Matrix.Translation((-middle_x, -middle_y, -floor)))

    welded = bmesh.new()
    welded.from_mesh(mesh)
    bmesh.ops.remove_doubles(welded, verts=welded.verts, dist=1e-5)
    welded.to_mesh(mesh)
    welded.free()
    total = triangles(source)
    hip = HEIGHT * HIP
    above = HEIGHT * (HIP + OVERLAP)
    exported = []
    shots = {}
    for level, budget in LEVELS.items():
        parts = {
            'torso': cut(source, f'{level}__torso', lambda c: c.z >= hip),
            'legL': cut(source, f'{level}__legL', lambda c: c.z < above and c.x >= 0),
            'legR': cut(source, f'{level}__legR', lambda c: c.z < above and c.x < 0),
        }
        cut_total = sum(triangles(o) for o in parts.values())
        for obj in parts.values():
            decimate(obj, min(1.0, budget / cut_total))
        for name in ('legL', 'legR'):
            obj = parts[name]
            xs = [v.co.x for v in obj.data.vertices if abs(v.co.z - hip) < HEIGHT * 0.03]
            pivot = Vector(((max(xs) + min(xs)) / 2, 0, hip))
            obj.data.transform(Matrix.Translation(-pivot))
            obj.location = pivot
        count = {name: triangles(o) for name, o in parts.items()}
        print(f'LEVEL {level} {sum(count.values())} triangles {count} from {total}')
        pivots = {name: tuple(round(a, 3) for a in parts[name].location) for name in ('legL', 'legR')}
        print(f'PIVOTS {level} {pivots}')
        exported += parts.values()
        shots[level] = list(parts.values())

    if '--' in sys.argv:
        folder = sys.argv[sys.argv.index('--') + 1]
        bpy.context.view_layer.update()
        for level, objects in shots.items():
            preview(objects, folder, level)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in exported:
        obj.select_set(True)
    out = os.path.join(OUT, 'soldier.glb')
    bpy.ops.export_scene.gltf(
        filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
        export_texcoords=True, export_materials='NONE', export_apply=False)
    print(f'GLB {os.path.getsize(out)} bytes')


main()
