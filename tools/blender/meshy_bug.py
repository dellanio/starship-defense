"""Turns the Meshy downloads into the animated, two-level models the game renders.

Run from the project root, for every bug or only the named ones:
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/meshy_bug.py [-- queen flyer]

Input is art/meshy/<name>-source.glb (copies of the Meshy downloads: their own folder names
overflow the Windows path limit in Blender). Each limb is separated, stored relative to its hip
and extending along local +X, with a mount node that tells the game where it goes. Output goes to
src/assets/swarm/<name>/. Game coordinates are x right, y up, z forward; in Blender the same bug
is Z up and faces -Y.

All selection numbers below are in source-model units, measured on these exact downloads.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.getcwd()
OVERLAP = 0.022  # the body keeps this much of a cut limb root, hiding the joint


def box(cut, ymin, ymax, zmin=None):
    """Everything further than `cut` from the spine inside a y band is the limb."""
    return dict(how='box', cut=cut, y=(ymin, ymax), zmin=zmin)


def isle(ymin, ymax, near, far):
    """The loose piece whose centre is in the y band and whose widest point is within near..far."""
    return dict(how='isle', y=(ymin, ymax), reach=(near, far))


def eyes(ymax, verts, wide=1.0, zmin=-1.0, ymin=-1.0):
    return dict(y=(ymin, ymax), verts=verts, wide=wide, zmin=zmin)


# limbs: front to back along one side; the other side mirrors it.
BUGS = {
    'warrior': dict(
        kind='strider', width=1.14, near=8200, far=2500, textures=1024, eye=0xff0800, glow=0.5,
        eyes=eyes(0.0, (50, 200), wide=0.15),
        limbs=[('claw', 'scythe', box(0.105, -1, -0.19)), ('mid', 'walk', box(0.105, -0.19, 0.09)),
               ('rear', 'walk', box(0.105, 0.09, 1))]),
    'hatchling': dict(
        kind='mite', width=0.62, near=2600, far=800, textures=512, eye=0x4cff18, glow=0.32,
        eyes=eyes(-0.2, (300, 600), wide=0.15, zmin=0.0),
        limbs=[('front', 'walk', isle(-0.3, -0.12, 0.3, 0.45)), ('rear', 'walk', isle(0.1, 0.26, 0.3, 0.45))]),
    'scout': dict(
        kind='skitter', width=0.95, near=4500, far=1500, textures=512, eye=0xffa408, glow=0.45,
        eyes=eyes(-0.2, (150, 260), wide=0.1),
        limbs=[('front', 'walk', box(0.092, -0.34, -0.055)), ('rear', 'walk', box(0.095, 0.04, 0.34))]),
    'tanker': dict(
        kind='bulwark', width=1.5, near=9000, far=3000, textures=1024, eye=0xff7a32, glow=0.5,
        eyes=eyes(-0.29, (500, 900), wide=0.09),
        limbs=[('front', 'walk', box(0.168, -0.31, -0.055)), ('mid', 'walk', isle(-0.01, 0.1, 0.35, 0.5)),
               ('rear', 'walk', isle(0.22, 0.4, 0.3, 0.5))]),
    'flyer': dict(
        kind='warden', width=1.2, near=6000, far=2000, textures=1024, eye=0x9c78ff, glow=0.4, hover=0.2,
        eyes=eyes(-0.18, (200, 300), wide=0.08, zmin=0.08),
        limbs=[('forewing', 'wing', box(0.085, -0.16, 0.03, zmin=0.04)),
               ('hindwing', 'wing', box(0.085, 0.03, 0.27, zmin=0.04))]),
    'queen': dict(
        kind='leviathan', width=2.5, near=16000, far=7000, textures=1024, eye=0xff3208, glow=0.55, sac=True,
        eyes=eyes(-0.26, (60, 200), wide=0.08, zmin=-0.02),
        limbs=[('claw', 'scythe', isle(-0.3, -0.1, 0.15, 0.23)), ('front', 'walk', isle(-0.22, -0.07, 0.3, 0.45)),
               ('mid', 'walk', isle(-0.03, 0.06, 0.3, 0.45)), ('rear', 'walk', isle(0.12, 0.3, 0.28, 0.45))]),
}
WING_PHASE = {'forewing': 0.0, 'hindwing': 1.2}


def srgb(code):
    def linear(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (linear(code >> 16 & 255), linear(code >> 8 & 255), linear(code & 255))


def islands(faces):
    """Groups faces that are connected through edges, staying inside the given set."""
    ordered = sorted(faces, key=lambda f: f.index)
    left, groups = set(ordered), []
    for seed in ordered:
        if seed not in left:
            continue
        left.remove(seed)
        stack, group = [seed], []
        while stack:
            face = stack.pop()
            group.append(face)
            for edge in face.edges:
                for other in edge.link_faces:
                    if other in left:
                        left.remove(other)
                        stack.append(other)
        groups.append(group)
    return groups


def verts_of(faces):
    return list({v for f in faces for v in f.verts})


def measure(faces):
    points = [v.co.copy() for v in verts_of(faces)]
    centre = sum(points, Vector()) / len(points)
    low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    return dict(faces=faces, count=len(points), centre=centre, low=low, high=high)


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = os.path.normpath(os.path.join(ROOT, f'art/meshy/{name}-source.glb'))
    assert os.path.isfile(path), f'missing ({len(path)} chars): {path}'
    bpy.ops.import_scene.gltf(filepath=path)
    obj = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    # Cutting would corrupt imported split normals; they are rebuilt per part below.
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    return obj


def find_eyes(spec, pieces):
    rule, found = spec['eyes'], []
    for p in pieces:
        c = p['centre']
        if (rule['verts'][0] <= p['count'] <= rule['verts'][1] and rule['y'][0] <= c.y <= rule['y'][1]
                and c.z >= rule['zmin'] and p['high'].x - p['low'].x <= rule['wide']):
            found.append(p)
    assert len(found) >= 2 and len(found) % 2 == 0, f'eyes: found {len(found)}'
    return found


def segment(spec, obj):
    """Returns the welded mesh, the eye face indices and the face indices of each limb."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    # Each plane once: cutting the same plane twice leaves slivers that block decimation.
    cuts = {rule['cut'] for _, _, rule in spec['limbs'] if rule['how'] == 'box'}
    for x in sorted({x for cut in cuts for x in (cut, cut + OVERLAP)}):
        for side in (1, -1):
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(side * x, 0, 0), plane_no=(1, 0, 0))
    bm.faces.index_update()
    bm.faces.ensure_lookup_table()

    pieces = [measure(g) for g in islands(bm.faces)]
    eye_pieces = find_eyes(spec, pieces)
    eye_ids = {f.index for p in eye_pieces for f in p['faces']}
    torso = max(pieces, key=lambda p: p['count'])

    limbs = {}
    for label, action, rule in spec['limbs']:
        for side, tag in ((1, 'a'), (-1, 'b')):
            if rule['how'] == 'box':
                ids = set()
                for f in bm.faces:
                    c = f.calc_center_median()
                    if (side * c.x > rule['cut'] and rule['y'][0] <= c.y <= rule['y'][1] and f.index not in eye_ids
                            and (rule['zmin'] is None or c.z >= rule['zmin'])):
                        ids.add(f.index)
            else:
                match = [p for p in pieces if p is not torso and rule['y'][0] <= p['centre'].y <= rule['y'][1]
                         and side * p['centre'].x > 0 and rule['reach'][0] <= max(side * p['low'].x, side * p['high'].x) <= rule['reach'][1]
                         and p['count'] >= 100]
                assert len(match) == 1, f'{label}_{tag}: {len(match)} pieces match'
                leg = match[0]
                ids = {f.index for f in leg['faces']}
                # Loose spikes and teeth sitting on the leg travel with it.
                for p in pieces:
                    c = p['centre']
                    if p['count'] < 60 and side * c.x > 0.12 and all(leg['low'][i] - 0.015 <= c[i] <= leg['high'][i] + 0.015 for i in range(3)):
                        ids |= {f.index for f in p['faces']}
            assert ids, f'{label}_{tag} is empty'
            limbs[(label, side, tag)] = (action, rule, ids)
    for a in limbs:
        for b in limbs:
            assert a >= b or not (limbs[a][2] & limbs[b][2]), f'limbs {a} and {b} share faces'
    return bm, eye_ids, limbs


def extract(bm, source, keep, name):
    """A new object holding only the faces with the given indices."""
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
    obj.data.set_sharp_from_angle(angle=math.radians(52))


def triangle_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def decimated(obj, ratio, name):
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(copy)
    modifier = copy.modifiers.new('lod', 'DECIMATE')
    modifier.ratio = min(1.0, ratio)
    modifier.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = copy
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    copy.name = name
    finish(copy)
    return copy


def paint(obj, colour):
    """Unlit in game, so the roundness of each eye and its glint are baked into the vertices."""
    mesh = obj.data
    layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    key = Vector((-0.35, -0.55, 0.76)).normalized()  # front, above (the bug faces -Y)
    for item, normal in zip(layer.data, mesh.vertex_normals):
        facing = max(0.0, normal.vector.dot(key))
        glint = facing ** 18 * 0.4
        item.color = (*(c * (0.18 + 0.82 * facing ** 1.5) + glint for c in colour), 1.0)
    mesh.color_attributes.active_color_index = 0
    mesh.color_attributes.render_color_index = 0


def texture_images(obj):
    """The three Meshy maps, found by what they feed rather than by their names."""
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


def save_webp(image, path, size, quality):
    copy = image.copy()
    copy.scale(size, size)
    copy.filepath_raw = path
    copy.file_format = 'WEBP'
    copy.save(quality=quality)


def glow_map(colour, path, size):
    """The queen's egg sac: whatever is painted green in the base colour shines."""
    copy = colour.copy()
    copy.scale(size, size)
    pixels = np.empty(size * size * 4, dtype=np.float32)
    copy.pixels.foreach_get(pixels)
    rgba = pixels.reshape(-1, 4)
    green = np.clip((rgba[:, 1] - np.maximum(rgba[:, 0], rgba[:, 2]) - 0.03) / 0.1, 0, 1)
    out = bpy.data.images.new('glow', size, size, alpha=False)
    data = np.ones_like(rgba)
    data[:, 0], data[:, 1], data[:, 2] = green * 0.25, green, green * 0.12
    out.pixels.foreach_set(data.ravel())
    out.filepath_raw = path
    out.file_format = 'WEBP'
    out.save(quality=85)
    print(f'GLOW {(green > 0.5).mean():.4f} of the texture')


def build(name, spec):
    kind = spec['kind']
    out = os.path.normpath(os.path.join(ROOT, f'src/assets/swarm/{name}'))
    os.makedirs(out, exist_ok=True)
    source = load(name)
    lows = Vector(tuple(min(v.co[i] for v in source.data.vertices) for i in range(3)))
    highs = Vector(tuple(max(v.co[i] for v in source.data.vertices) for i in range(3)))
    scale = spec['width'] / (highs.x - lows.x)
    # Ground bugs stand on z = 0; flyers hang with their lowest point at `hover`.
    place = Matrix.Translation((0, 0, spec.get('hover', 0.0))) @ Matrix.Scale(scale, 4) @ Matrix.Translation((0, 0, -lows.z))

    bm, eye_ids, limbs = segment(spec, source)
    bm.verts.ensure_lookup_table()
    cuts = {key: [v.co.copy() for f in bm.faces if f.index in ids for v in f.verts
                  if rule['how'] == 'box' and abs(abs(v.co.x) - rule['cut']) < 1e-4]
            for key, (action, rule, ids) in limbs.items()}

    limb_ids = set().union(*(ids for _, _, ids in limbs.values()))
    body_ids = {f.index for f in bm.faces} - limb_ids - eye_ids
    for action, rule, ids in limbs.values():
        if rule['how'] == 'box':
            body_ids |= {i for i in ids if abs(bm.faces[i].calc_center_median().x) < rule['cut'] + OVERLAP}

    # Hips: the cut edge, or the end of a loose limb closest to the spine. Mirrored.
    hips = {}
    for key, (action, rule, ids) in limbs.items():
        points = cuts[key]
        if not points:
            all_points = [v.co.copy() for i in ids for v in bm.faces[i].verts]
            inner = min(abs(p.x) for p in all_points)
            points = [p for p in all_points if abs(p.x) < inner + 0.025]
        hips[key[:2]] = sum(points, Vector()) / len(points)
    for label, _, _ in spec['limbs']:
        right, left = hips[(label, 1)], hips[(label, -1)]
        x, y, z = (abs(right.x) + abs(left.x)) / 2, (right.y + left.y) / 2, (right.z + left.z) / 2
        hips[(label, 1)], hips[(label, -1)] = Vector((x, y, z)), Vector((-x, y, z))

    parts = {'body': extract(bm, source, body_ids, 'part_body'), 'eyes': extract(bm, source, eye_ids, 'part_eyes')}
    objects = {key: extract(bm, source, ids, f'part_{key[0]}_{key[2]}') for key, (_, _, ids) in limbs.items()}
    bm.free()
    for obj in list(parts.values()) + list(objects.values()):
        obj.data.transform(place)

    walkers = [label for label, action, _ in spec['limbs'] if action == 'walk']
    mounts = []
    for (label, side, tag), (action, rule, ids) in limbs.items():
        part = f'{label}_{tag}'
        obj = objects[(label, side, tag)]
        hip = place @ hips[(label, side)]
        centre = sum((v.co for v in obj.data.vertices), Vector()) / len(obj.data.vertices)
        yaw = math.atan2(centre.y - hip.y, centre.x - hip.x)
        obj.data.transform(Matrix.Rotation(-yaw, 4, 'Z') @ Matrix.Translation(-hip))
        if action == 'walk':
            # Every foot touches the deck at rest, whatever the generator gave it.
            sink = hip.z + min(v.co.z for v in obj.data.vertices) - 0.005
            obj.data.transform(Matrix.Translation((0, 0, -sink)))
            # Legs alternate along each side and between the sides.
            step = walkers.index(label) % 2
            phase = math.pi * (step if side > 0 else step + 1)
        else:
            phase = WING_PHASE.get(label, 0.0)
        parts[part] = obj
        mounts.append(dict(part=part, action=action, side=side, yaw=yaw, phase=phase, pos=hip))
    bpy.data.objects.remove(source)

    for obj in parts.values():
        finish(obj)
    paint(parts['eyes'], tuple(c * spec['glow'] for c in srgb(spec['eye'])))
    total = sum(triangle_count(o) for o in parts.values())

    exported, counts = [], []
    for prefix, target in ((kind, spec['near']), (f'{kind}_far', spec['far'])):
        level = [decimated(obj, target / total, f'{prefix}__{part}') for part, obj in parts.items()]
        counts.append(sum(triangle_count(o) for o in level))
        exported += level
    for i, mount in enumerate(mounts):
        empty = bpy.data.objects.new(f'{kind}__mount{i}', None)
        empty.location = mount['pos']
        for key in ('part', 'action', 'side', 'yaw', 'phase'):
            empty[key] = mount[key]
        bpy.context.scene.collection.objects.link(empty)
        exported.append(empty)

    maps = texture_images(parts['body'])
    size = spec['textures']
    save_webp(maps['color'], os.path.join(out, 'color.webp'), size, 88)
    save_webp(maps['normal'], os.path.join(out, 'normal.webp'), size, 90)
    save_webp(maps['orm'], os.path.join(out, 'orm.webp'), size // 2, 88)
    if spec.get('sac'):
        glow_map(maps['color'], os.path.join(out, 'glow.webp'), size // 2)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in exported:
        obj.select_set(True)
    path = os.path.join(out, 'model.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
        export_texcoords=True, export_materials='NONE', export_vertex_color='ACTIVE',
        export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_extras=True,
        export_apply=False)
    files = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(f'BUG {name}: {len(mounts)} limbs, eyes ok, source {total}, near {counts[0]}, far {counts[1]}, {files} bytes')


def main():
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(BUGS)
    failed = []
    for name in wanted:
        try:
            build(name, BUGS[name])
        except AssertionError as error:
            print(f'FAIL {name}: {error}')
            failed.append(name)
    assert not failed, f'failed: {failed}'


main()
