"""Turns the Meshy turrets into base, rotating head and recoiling barrel sharing one texture atlas.

Run from the project root:
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/meshy_towers.py

Input is art/meshy/tower-<name>-source.glb. All selection numbers are in source-model units, measured
on these exact downloads, where Z is up and the barrel points along -X. The export is rotated so the
barrel points along the game's +Z, with the pivot of the rotating head on the origin.
Output: src/assets/towers/{towers.glb,color.webp,normal.webp,orm.webp}.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.getcwd()
OUT = os.path.normpath(os.path.join(ROOT, 'src/assets/towers'))
SCALE = 1.15
TRIANGLES = 5000
CELL = 1024

# cell: column, row in the 3x2 atlas. split: head above this height. barrel: (further than x, above z).
TOWERS = {
    'pulse': dict(file='sentinel', cell=(0, 0), pivot=0.095, split=-0.095, barrel=(0.0, 0.09)),
    'cryo': dict(file='cryo', cell=(1, 0), pivot=0.17, split=-0.085, barrel=None),
    'arc': dict(file='ricochet', cell=(2, 0), pivot=0.135, split=-0.145, barrel=(-0.075, -0.04)),
    'nova': dict(file='artillery', cell=(0, 1), pivot=0.113, split=-0.14, barrel=(0.0, 0.08)),
    # The generator drew energy strips on the heavy gun; it fires solid slugs, so they are painted out.
    'rail': dict(file='plasma', cell=(1, 1), pivot=0.095, split=-0.12, barrel=(-0.12, 0.08), unlit=True),
}


def load(name):
    path = os.path.normpath(os.path.join(ROOT, f'art/meshy/tower-{name}-source.glb'))
    assert os.path.isfile(path), f'missing ({len(path)} chars): {path}'
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    obj = next(o for o in set(bpy.data.objects) - before if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    return obj


def texture_images(obj):
    links = obj.data.materials[0].node_tree.links
    found = {}
    for link in links:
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


def quench(rgba):
    """Replaces saturated cyan paint with warm gunmetal of the same brightness."""
    r, g, b = rgba[..., 0], rgba[..., 1], rgba[..., 2]
    mask = np.clip((np.minimum(g, b) - r - 0.08) / 0.12, 0, 1)[..., None]
    light = (0.2 * r + 0.5 * g + 0.3 * b)[..., None]
    metal = light * np.array([0.52, 0.42, 0.32], dtype=np.float32)
    print(f'QUENCH {(mask > 0.5).mean():.4f} of the texture')
    out = rgba.copy()
    out[..., :3] = rgba[..., :3] * (1 - mask) + metal * mask
    return out


def atlas(name, cell_size):
    return np.zeros((cell_size * 2, cell_size * 3, 4), dtype=np.float32)


def save_atlas(data, path, quality):
    height, width = data.shape[:2]
    image = bpy.data.images.new(os.path.basename(path), width, height, alpha=False)
    data[..., 3] = 1.0
    image.pixels.foreach_set(data.ravel())
    image.filepath_raw = path
    image.file_format = 'WEBP'
    image.save(quality=quality)
    print(f'ATLAS {os.path.basename(path)} {width}x{height} {os.path.getsize(path)} bytes')


def to_cell(mesh, cell):
    """Moves texture coordinates into one cell of the atlas. Blender's V starts at the bottom."""
    column, row = cell
    for item in mesh.uv_layers.active.uv:
        u, v = item.vector
        u, v = min(max(u, 0.001), 0.999), min(max(v, 0.001), 0.999)
        item.vector = ((u + column) / 3, (v + (1 - row)) / 2)


def extract(bm, source, keep, name):
    part = bm.copy()
    part.faces.ensure_lookup_table()
    bmesh.ops.delete(part, geom=[f for i, f in enumerate(part.faces) if i not in keep], context='FACES')
    mesh = bpy.data.meshes.new(name)
    part.to_mesh(mesh)
    part.free()
    for material in source.data.materials:
        mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def finish(obj):
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.set_sharp_from_angle(angle=math.radians(40))


def triangle_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def decimated(obj, ratio, name):
    modifier = obj.modifiers.new('lod', 'DECIMATE')
    modifier.ratio = min(1.0, ratio)
    modifier.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.name = name
    finish(obj)
    return obj


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    maps = {'color': atlas('color', CELL), 'normal': atlas('normal', CELL), 'orm': atlas('orm', CELL // 2)}
    exported = []
    for kind, spec in TOWERS.items():
        source = load(spec['file'])
        floor = min(v.co.z for v in source.data.vertices)

        images = texture_images(source)
        column, row = spec['cell']
        for key, target in maps.items():
            size = target.shape[0] // 2  # cells are square, two rows high
            tile = pixels(images[key], size)
            if key == 'color' and spec.get('unlit'):
                tile = quench(tile)
            top = (1 - row) * size
            target[top:top + size, column * size:(column + 1) * size] = tile

        bm = bmesh.new()
        bm.from_mesh(source.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        planes = [((0, 0, spec['split']), (0, 0, 1))]
        if spec['barrel']:
            planes.append(((spec['barrel'][0], 0, 0), (1, 0, 0)))
        for point, normal in planes:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=point, plane_no=normal)
        bm.faces.index_update()

        groups = {'base': set(), 'head': set(), 'barrel': set()}
        for face in bm.faces:
            c = face.calc_center_median()
            if spec['barrel'] and c.x < spec['barrel'][0] and c.z > spec['barrel'][1]:
                groups['barrel'].add(face.index)
            elif c.z > spec['split']:
                groups['head'].add(face.index)
            else:
                groups['base'].add(face.index)

        # Pivot on the origin, standing on the deck, barrel towards -Y (the game's +Z).
        place = (Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Scale(SCALE, 4)
                 @ Matrix.Translation((-spec['pivot'], 0, -floor)))
        parts = {}
        for part, ids in groups.items():
            if not ids:
                continue
            obj = extract(bm, source, ids, f'part_{kind}_{part}')
            to_cell(obj.data, spec['cell'])
            obj.data.transform(place)
            finish(obj)
            parts[part] = obj
        bm.free()
        bpy.data.objects.remove(source)
        total = sum(triangle_count(o) for o in parts.values())
        for part, obj in parts.items():
            exported.append(decimated(obj, TRIANGLES / total, f'{kind}__{part}'))
        counts = {o.name: triangle_count(o) for o in exported if o.name.startswith(f'{kind}__')}
        tip = min((v.co.y for o in exported if o.name.startswith(f'{kind}__') for v in o.data.vertices if v.co.z > 0.35), default=0)
        print(f'TOWER {kind}: {counts} total {sum(counts.values())} muzzle reach {-tip:.3f}')

    save_atlas(maps['color'], os.path.join(OUT, 'color.webp'), 86)
    save_atlas(maps['normal'], os.path.join(OUT, 'normal.webp'), 88)
    save_atlas(maps['orm'], os.path.join(OUT, 'orm.webp'), 86)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in exported:
        obj.select_set(True)
    path = os.path.join(OUT, 'towers.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
        export_texcoords=True, export_materials='NONE', export_apply=False)
    print(f'GLB {os.path.getsize(path)} bytes')


main()
