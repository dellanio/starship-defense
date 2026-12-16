"""Turns the catalog's Meshy turrets (art/towers/models/glb/<slug>.glb) into base, rotating head and recoiling barrel,
four divisions each sharing one texture atlas. The five legacy turrets keep towers.glb (tools/blender/meshy_towers.py).

Run from the project root, one tower at a time or a whole division:
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/catalog_towers.py -- --slug 02-flak-360
  blender --background --factory-startup --python-exit-code 1 --python tools/blender/catalog_towers.py -- --division light
Add `--out some/dir/` to write somewhere else than src/assets/towers/<division>/.

Output, per division: <division>.glb, color.webp, normal.webp, orm.webp and index.json (the parts, triangles, scale and muzzle of every
tower). Asking for one slug rebuilds the whole division from the raw models: that slug plus every tower already in its index.json, so a
division grows one tower at a time and the atlas and the GLB always agree. A tower's cell in the 3x2 atlas never moves once given.

The raw models are 1 to 4.6 million triangles with 4k textures, normalised to a 2 unit box, Z up after import. Collapsing that
straight to a few thousand triangles shreds it (every UV seam is a cut in the mesh), so the pipeline is the usual one:
  1. weld the copy of the mesh by distance, ignoring UVs, and collapse it to about 4,600 triangles (the low poly);
  2. unwrap the low poly and bake the raw colour, normal and ORM (occlusion/roughness/metal) onto it with Cycles, high poly to low poly;
  3. turn the low poly so the barrel points along -Y (the game's +Z once exported), stand it on z = 0, cut it into base / head / barrel
     like the legacy turrets, move its UVs into its cell of the division atlas and copy the bake there.
Every measurement below is taken after the turn in step 3, in raw model units, so for a tower that shoots all round (the flak) the
direction is simply the way the model faces.

Per tower (all numbers in raw model units, measured on these exact downloads; run tools/blender/catalog_probe.py-style slices to find them):
  forward  the way the barrel points in the imported model: '-Y' '+Y' '-X' '+X'
  split    the head is everything above this height
  barrel   None, or (y, z): faces nearer than y along the barrel axis and higher than z recoil as the barrel
  pivot    None for the centre of the base, or (x, y) of the head's axis of rotation
  width    the base footprint on the board, in game units; sets the scale
  unlit    paint out generated energy strips (the game fires solid slugs)
"""
import json
import math
import os
import shutil
import sys
import tempfile
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.getcwd()
RAW = os.path.join(ROOT, 'art/towers/models/glb')
TRIANGLES = 5000
LOW = 4600
WELD = 1e-6
BAKE = {'color': (1024, 'sRGB'), 'normal': (1024, 'Non-Color'), 'orm': (512, 'Non-Color')}
CELL = 1024
COLUMNS, ROWS = 3, 2
DIVISIONS = {1: 'light', 2: 'heavy', 3: 'special', 4: 'support'}

# slug: kind, division, then the measurements. Each tower adds its row in its own task.
CATALOG = {
    # Flak 360: a ring base and yoke, then an octagonal head with four twin-barrel pods; it fires all round, so no recoiling barrel.
    '02-flak-360': dict(kind='flak', div=1, forward='-Y', split=0.146, barrel=None, pivot=None, width=0.8),
    # Disc launcher: a wide base and a turntable column, a geared yoke, then a long box launcher pointing -X as imported with a saw-blade gear behind it.
    # Measured with catalog_probe.py: the yoke flares out above z -0.05; the launcher box spans z 0.1..0.5 and its front part (x < -0.33) recoils.
    '03-disc-launcher': dict(kind='disc', div=1, forward='-X', split=-0.05, barrel=(-0.33, 0.05), pivot=None, width=0.8, unlit=True),
    # Polymer: octagonal base, a geared yoke, then a head carrying the acid tank and a long flared muzzle (the recoiling barrel, from y -0.46 forward).
    # Measured with tools/blender/catalog_probe.py: the barrel points along -X as imported; the head's plate starts at z 0.165; the muzzle tube is z 0.28..0.57.
    '04-polymer-acid': dict(kind='polymer', div=1, forward='-X', split=0.165, barrel=(-0.46, 0.2), pivot=None, width=0.76),
    # Ore extractor: a wide base slab and a squat body (up to z 0.04 across x +-0.83, y +-0.38), then a drill rig column about 0.4 wide up to z 0.95.
    # It never aims, so the split sits above the body and the head is only the column; no barrel. Measured with tools/blender/catalog_probe.py.
    '17-extractor': dict(kind='extractor', div=4, forward='-Y', split=0.06, barrel=None, pivot=None, width=0.76),
    # Part C3, the Kit 2 and Kit 3 model pass. Every row measured with tools/blender/catalog_probe.py on the raw download.
    # Mortar: a wide ground plate up to z -0.51, then the cradle; the tube leans toward -X and climbs to z 0.94 (x -0.6 at the top): x < -0.3 above z 0.35 recoils.
    '08-mortar': dict(kind='mortar', div=2, forward='-X', split=-0.5, barrel=(-0.3, 0.35), pivot=None, width=0.82),
    # Vulcan: a pedestal up to z -0.17, then the gun box; the rotary barrels reach x -0.95 between z 0.29 and 0.59.
    '09-vulcan': dict(kind='vulcan', div=2, forward='-X', split=-0.17, barrel=(-0.3, 0.28), pivot=None, width=0.78),
    # Incinerator: a pedestal up to z -0.17, then the body with the fuel tank behind; the flame tube reaches x -0.95 between z 0.24 and 0.53.
    '12-incinerator': dict(kind='incin', div=3, forward='-X', split=-0.17, barrel=(-0.3, 0.22), pivot=None, width=0.78),
    # Furnace (catalog "Plasma lance"): a ring base and a neck up to z -0.16, then a long body from x -0.95 (the open muzzle) to 0.92 (the fins).
    # Its glowing coils are painted out (unlit); the body is one piece, so no recoiling barrel.
    '13-plasma-laser': dict(kind='plasma', div=3, forward='-X', split=-0.16, barrel=None, pivot=None, width=0.8, unlit=True),
    # Optical: a stepped base up to z -0.42, then shoulders at x +-0.78 carrying a gun each; the guns reach y -0.95 between z 0.0 and 0.16.
    '14-optical': dict(kind='optical', div=3, forward='-Y', split=-0.42, barrel=(-0.6, 0.0), pivot=None, width=0.76),
    # Tesla: a round base up to z -0.45, then the coil column to z 1.0; it never aims a barrel.
    '15-tesla': dict(kind='tesla', div=3, forward='-Y', split=-0.45, barrel=None, pivot=None, width=0.74),
    # Overclock: a plinth up to z -0.45 and a thin neck, then the generator block with its tanks; no barrel.
    '16-overclock': dict(kind='overclock', div=3, forward='-Y', split=-0.42, barrel=None, pivot=None, width=0.78),
    # Minelayer (catalog "Mine seeder"): a base up to z -0.39, then the hopper whose chute reaches x -0.95 near z -0.3; it never recoils.
    '18-mine-seeder': dict(kind='mines', div=4, forward='-X', split=-0.39, barrel=None, pivot=None, width=0.78),
    # Radar HQ: the block house up to z 0.12, then the dish (z 0.15..0.5) and the mast; the dish turns.
    '19-radar': dict(kind='radar', div=4, forward='-Y', split=0.12, barrel=None, pivot=None, width=0.74),
    # Engineer: the workshop bay up to z 0.33, then the crane arm on its left (x -0.6..-0.2) up to z 0.82; the arm turns, nothing recoils.
    # The aircraft pads (bought 2026-12-08 for the two flying towers; the aircraft themselves are cut by tools/blender/aircraft.py). Pads never
    # turn, so they have no head (split None): the drone's launch strip, long along x, and the gunship's square helipad.
    '10-drone-pad': dict(kind='drone', div=2, forward='-Y', split=None, barrel=None, pivot=None, width=0.92),
    '11-gunship-pad': dict(kind='gunship', div=2, forward='-Y', split=None, barrel=None, pivot=None, width=0.84),
    '20-engineer': dict(kind='engineer', div=4, forward='-Y', split=0.33, barrel=None, pivot=None, width=0.82),
}

FORWARD = {'-Y': 0.0, '+Y': math.pi, '-X': math.pi / 2, '+X': -math.pi / 2}  # the turn about Z that makes the barrel point along -Y


def args():
    rest = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = {}
    for i, a in enumerate(rest):
        if a.startswith('--'):
            out[a[2:]] = rest[i + 1] if i + 1 < len(rest) and not rest[i + 1].startswith('--') else True
    return out


def short(path, slug):
    """Windows trips over long paths in some importers: work from a copy in the temp folder when the project path is long."""
    if len(path) < 200:
        return path
    folder = os.path.join(tempfile.gettempdir(), 'aegis-towers')
    os.makedirs(folder, exist_ok=True)
    copy = os.path.join(folder, f'{slug}.glb')
    if not os.path.isfile(copy) or os.path.getsize(copy) != os.path.getsize(path):
        shutil.copyfile(path, copy)
    return copy


def load(slug):
    path = os.path.join(RAW, f'{slug}.glb')
    assert os.path.isfile(path), f'missing raw model: {path}'
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=short(path, slug))
    obj = next(o for o in set(bpy.data.objects) - before if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    return obj


def texture_images(obj):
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
    """The image's pixels as a size x size x 4 float array, scaled on a copy when it is another size."""
    if tuple(image.size) == (size, size):
        data = np.empty(size * size * 4, dtype=np.float32)
        image.pixels.foreach_get(data)
        return data.reshape(size, size, 4)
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
    out = rgba.copy()
    out[..., :3] = rgba[..., :3] * (1 - mask) + metal * mask
    return out


def save_atlas(data, path, quality, space='Non-Color'):
    height, width = data.shape[:2]
    image = bpy.data.images.new(os.path.basename(path), width, height, alpha=False)
    image.colorspace_settings.name = space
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
        item.vector = ((u + column) / COLUMNS, (v + (ROWS - 1 - row)) / ROWS)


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


def coords(obj):
    n = len(obj.data.vertices)
    co = np.empty(n * 3, dtype=np.float32)
    obj.data.vertices.foreach_get('co', co)
    return co.reshape(n, 3)


def device():
    """GPU for the bake when Cycles can see one (a 4 million triangle target is slow on the CPU), else the CPU."""
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'CUDA'
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == 'CUDA']
        for d in prefs.devices:
            d.use = d.type == 'CUDA'
        return 'GPU' if gpus else 'CPU'
    except (TypeError, RuntimeError):
        return 'CPU'


def low_poly(high, kind):
    """A welded copy of the mesh collapsed to LOW triangles, with a fresh unwrap. UVs and normals of the raw mesh are dropped first:
    they are what pins the collapse to the seams."""
    mesh = high.data.copy()
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=WELD)
    bm.to_mesh(mesh)
    bm.free()
    low = bpy.data.objects.new(f'{kind}__low', mesh)
    bpy.context.scene.collection.objects.link(low)
    bpy.context.view_layer.objects.active = low
    decimated(low, LOW / triangle_count(low), f'{kind}__low')
    mesh.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    return low


def bake_maps(high, low, kind):
    """Colour, tangent-space normal and ORM of the high poly onto the low poly's unwrap: returns {name: image}."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = device()
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    material = bpy.data.materials.new(f'{kind}-bake')
    material.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(material)
    target = material.node_tree.nodes.new('ShaderNodeTexImage')
    material.node_tree.nodes.active = target

    # The ORM comes out through emission: the raw map drives the emission colour of the raw material.
    raw = high.data.materials[0].node_tree
    shader = next(n for n in raw.nodes if n.type == 'BSDF_PRINCIPLED')
    orm = raw.nodes.new('ShaderNodeTexImage')
    orm.image = texture_images(high)['orm']
    raw.links.new(orm.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 1.0

    images = {}
    common = dict(use_selected_to_active=True, cage_extrusion=0.04, max_ray_distance=0.12, margin=16, margin_type='EXTEND')
    for key, kind_of_bake in (('color', 'DIFFUSE'), ('normal', 'NORMAL'), ('orm', 'EMIT')):
        size, space = BAKE[key]
        image = bpy.data.images.new(f'{kind}-{key}', size, size, alpha=False)
        image.colorspace_settings.name = space
        target.image = image
        bpy.ops.object.select_all(action='DESELECT')
        high.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        extra = dict(pass_filter={'COLOR'}) if key == 'color' else {}
        began = time.time()
        bpy.ops.object.bake(type=kind_of_bake, **common, **extra)
        print(f'BAKED {kind} {key} {size}px in {time.time() - began:.1f}s')
        images[key] = image
    return images


def build(slug, spec, cell, maps):
    """Cuts one tower into its parts, fills its atlas cell and returns (objects, index row)."""
    started = time.time()
    kind = spec['kind']
    high = load(slug)
    print(f'LOADED {slug} {triangle_count(high)} triangles in {time.time() - started:.1f}s')
    low = low_poly(high, kind)
    print(f'LOW POLY {triangle_count(low)} triangles after {time.time() - started:.1f}s')
    baked = bake_maps(high, low, kind)
    for key, image in baked.items():
        target = maps[key]
        size = target.shape[0] // ROWS
        tile = pixels(image, size)
        print(f'MAP {kind} {key} mean {tile[..., :3].mean(axis=(0, 1)).round(3).tolist()} min {float(tile[..., :3].min()):.3f} max {float(tile[..., :3].max()):.3f}')
        if key == 'color' and spec.get('unlit'):
            tile = quench(tile)
        top = (ROWS - 1 - cell[1]) * size
        target[top:top + size, cell[0] * size:(cell[0] + 1) * size] = tile
        bpy.data.images.remove(image)
    bpy.data.objects.remove(high)
    source = low
    finish(source)

    # Turn the model so the barrel points along -Y, then stand it on z = 0.
    turn = Matrix.Rotation(FORWARD[spec['forward']], 4, 'Z')
    source.data.transform(turn)
    floor = float(coords(source)[:, 2].min())
    bm = bmesh.new()
    bm.from_mesh(source.data)
    planes = [((0, 0, spec['split']), (0, 0, 1))] if spec['split'] is not None else []
    if spec['barrel']:
        planes.append(((0, spec['barrel'][0], 0), (0, 1, 0)))
    for point, normal in planes:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=point, plane_no=normal)
    bm.faces.index_update()

    groups = {'base': set(), 'head': set(), 'barrel': set()}
    for face in bm.faces:
        c = face.calc_center_median()
        if spec['barrel'] and c.y < spec['barrel'][0] and c.z > spec['barrel'][1]:
            groups['barrel'].add(face.index)
        elif spec['split'] is not None and c.z > spec['split']:
            groups['head'].add(face.index)
        else:
            groups['base'].add(face.index)

    base_verts = np.array([v.co[:] for f in bm.faces if f.index in groups['base'] for v in f.verts], dtype=np.float32)
    span = max(np.ptp(base_verts[:, 0]), np.ptp(base_verts[:, 1]))
    scale = spec.get('scale') or spec['width'] / float(span)
    px, py = spec['pivot'] or ((base_verts[:, 0].min() + base_verts[:, 0].max()) / 2, (base_verts[:, 1].min() + base_verts[:, 1].max()) / 2)
    place = Matrix.Scale(scale, 4) @ Matrix.Translation((-px, -py, -floor))

    parts = {}
    for part, ids in groups.items():
        if not ids:
            continue
        obj = extract(bm, source, ids, f'part_{kind}_{part}')
        to_cell(obj.data, cell)
        obj.data.transform(place)
        finish(obj)
        parts[part] = obj
    bm.free()
    bpy.data.objects.remove(source)
    total = sum(triangle_count(o) for o in parts.values())
    objects = []
    for part, obj in parts.items():
        obj.name = f'{kind}__{part}'
        # The collapse targeted LOW and the cut adds a few triangles; only a part that went over the budget is thinned again.
        objects.append(decimated(obj, TRIANGLES / total, obj.name) if total > TRIANGLES else obj)
    counts = {o.name.split('__')[1]: triangle_count(o) for o in objects}

    # The muzzle: the barrel's centre height and how far it reaches; without a barrel, the widest slice of the head.
    # A pad (no head) measures its whole body.
    gun = next((o for o in objects if o.name.endswith('__barrel')), next((o for o in objects if o.name.endswith('__head')), objects[0]))
    g = coords(gun)
    if spec['barrel']:
        height, reach = float(g[:, 2].mean()), float(-g[:, 1].min())
    else:
        radius = np.hypot(g[:, 0], g[:, 1])
        wide = g[radius > 0.9 * radius.max()]
        height, reach = float(wide[:, 2].mean()), float(radius.max())
    everything = np.vstack([coords(o) for o in objects])
    row = dict(
        slug=slug, cell=list(cell), triangles=sum(counts.values()), parts={k: counts.get(k) for k in ('base', 'head', 'barrel')},
        scale=round(scale, 4), footprint=round(float(span) * scale, 3), height=round(float(everything[:, 2].max()), 3),
        muzzleHeight=round(height, 3), muzzleReach=round(reach, 3))
    print(f'TOWER {kind}: {row} in {time.time() - started:.1f}s')
    return objects, row


def main():
    options = args()
    if 'division' in options:
        name = options['division']
        division = next(d for d, n in DIVISIONS.items() if n == name)
        wanted = [s for s, spec in CATALOG.items() if spec['div'] == division]
    else:
        slug = options['slug']
        assert slug in CATALOG, f'{slug} has no row in CATALOG: measure it first'
        division = CATALOG[slug]['div']
        wanted = [slug]
    name = DIVISIONS[division]
    out = os.path.normpath(os.path.join(ROOT, options['out'] if isinstance(options.get('out'), str) else f'src/assets/towers/{name}'))
    os.makedirs(out, exist_ok=True)

    index_path = os.path.join(out, 'index.json')
    previous = json.load(open(index_path)) if os.path.isfile(index_path) else {'towers': {}}
    cells = {CATALOG[row['slug']]['kind']: tuple(row['cell']) for row in previous['towers'].values() if row['slug'] in CATALOG}
    slugs = list(dict.fromkeys([row['slug'] for row in previous['towers'].values() if row['slug'] in CATALOG] + wanted))
    used = set(cells.values())
    assert len(slugs) <= COLUMNS * ROWS, f'{name} has more towers than atlas cells'

    bpy.ops.wm.read_factory_settings(use_empty=True)
    maps = {key: np.zeros((size * ROWS, size * COLUMNS, 4), dtype=np.float32) for key, (size, _) in BAKE.items()}
    exported, towers = [], {}
    for slug in slugs:
        spec = CATALOG[slug]
        cell = cells.get(spec['kind'])
        if cell is None:
            cell = next((c, r) for r in range(ROWS) for c in range(COLUMNS) if (c, r) not in used)
            used.add(cell)
        objects, row = build(slug, spec, cell, maps)
        exported += objects
        towers[spec['kind']] = row

    save_atlas(maps['color'], os.path.join(out, 'color.webp'), 86, 'sRGB')
    save_atlas(maps['normal'], os.path.join(out, 'normal.webp'), 88)
    save_atlas(maps['orm'], os.path.join(out, 'orm.webp'), 86)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in exported:
        obj.select_set(True)
    path = os.path.join(out, f'{name}.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=True,
        export_texcoords=True, export_materials='NONE', export_apply=False)
    print(f'GLB {os.path.getsize(path)} bytes')
    # The exporter drops the odd degenerate triangle: index.json must say what is in the file, so count it back from the file itself.
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=short(path, 'check'))
    for obj in set(bpy.data.objects) - before:
        if obj.type != 'MESH' or '__' not in obj.name:
            continue
        kind, part = obj.name.split('__')[0], obj.name.split('__')[1].split('.')[0]
        obj.data.calc_loop_triangles()
        towers[kind]['parts'][part] = len(obj.data.loop_triangles)
    for row in towers.values():
        row['triangles'] = sum(v for v in row['parts'].values() if v)
    with open(index_path, 'w') as f:
        json.dump({'division': division, 'name': name, 'atlas': {'columns': COLUMNS, 'rows': ROWS, 'cell': CELL}, 'towers': towers}, f, indent=2)
        f.write('\n')


if __name__ == '__main__':
    main()
