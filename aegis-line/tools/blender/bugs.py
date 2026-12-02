"""Builds the swarm models for Aegis Line.

Run from the project root:
    blender --background --factory-startup --python tools/blender/bugs.py

Writes src/assets/bugs.glb (used by the game), art/bugs.blend (open it to inspect the
models) and preview renders in artifacts/bugs/.

Everything is authored in game coordinates (x right, y up, z forward). to_blender()
converts, so the glTF export lands back in those coordinates. Limbs are authored along
local +X from the hip and are symmetric front to back, so the game can mirror them with
a rotation instead of a negative scale (which instanced meshes cannot draw).
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GLB = os.path.join(ROOT, 'src', 'assets', 'bugs.glb')
BLEND = os.path.join(ROOT, 'art', 'bugs.blend')
PREVIEWS = os.path.join(ROOT, 'artifacts', 'bugs')


def srgb(code):
    def linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(linear(((code >> s) & 255) / 255) for s in (16, 8, 0))


def lerp(a, b, t):
    return a + (b - a) * t


class Shape:
    """Vertices with colours plus faces, in game coordinates."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def vert(self, p, colour):
        self.v.append(Vector(p))
        self.c.append(colour)
        return len(self.v) - 1

    def face(self, *ids):
        self.f.append(ids)

    def bridge(self, a, b):
        n = len(a)
        for j in range(n):
            k = (j + 1) % n
            self.face(a[j], a[k], b[k], b[j])

    def cap(self, ring, point, colour, end):
        apex = self.vert(point, colour)
        n = len(ring)
        for j in range(n):
            k = (j + 1) % n
            if end:
                self.face(apex, ring[j], ring[k])
            else:
                self.face(apex, ring[k], ring[j])

    def tube(self, path, radii, colours, sides=5, ref=(0, 0, 1), flat=1.0):
        """Tapered limb along a path. A final radius of 0 closes it to a point.
        flat squashes the cross-section along ref (a number, or one per point)."""
        points = [Vector(p) for p in path]
        flats = flat if isinstance(flat, (list, tuple)) else [flat] * len(points)
        rings = []
        for i, c in enumerate(points):
            if radii[i] <= 0:
                continue
            d = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
            w = Vector(ref) - d * Vector(ref).dot(d)
            if w.length < 1e-4:
                w = Vector((1, 0, 0)) - d * d.x
            w.normalize()
            u = w.cross(d)
            ring = []
            for j in range(sides):
                t = j / sides * math.tau
                ring.append(self.vert(c + u * math.cos(t) * radii[i] + w * math.sin(t) * radii[i] * flats[i], colours[i]))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        self.cap(rings[0], points[0], colours[0], False)
        self.cap(rings[-1], points[-1], colours[-1], True)

    def spike(self, base, tip, radius, colour, tip_colour=None, sides=4):
        self.tube([base, tip], [radius, 0], [colour, tip_colour or colour], sides=sides, ref=(1, 0, 0.2))

    def loft(self, sections, colours, sides=12, power=0.85):
        """Body segment: sections of (z, y, half_width, top, bottom), back to front."""
        rings = []
        for i, (z, y, w, top, bottom) in enumerate(sections):
            if w <= 0:
                continue
            ring = []
            for j in range(sides):
                t = j / sides * math.tau
                c, s = math.cos(t), math.sin(t)
                x = math.copysign(abs(c) ** power, c) * w
                h = math.copysign(abs(s) ** power, s) * (top if s >= 0 else bottom)
                colour = colours[0] if s > -0.25 else colours[1]
                ring.append(self.vert((x, y + h, z), colour))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        first, last = sections[0], sections[-1]
        self.cap(rings[0], (0, first[1], first[0]), colours[1], False)
        self.cap(rings[-1], (0, last[1], last[0]), colours[0], True)

    def plate(self, back, front, y, rear, fore, base, edge, spread=1.45, point=0.05, lip=0.12, keel=0.12, columns=10):
        """Overlapping carapace plate: a dome strip with a flared, pale rear lip.
        rear and fore are (half_width, height) at each end."""
        rows = []
        # (t along the plate, colour, radial scale)
        spec = [(0.0, tuple(c * 0.35 for c in base), 0.86), (0.0, edge, 1.0 + lip), (0.16, base, 1.0 + lip * 0.35),
                (0.58, base, 1.0), (1.0, tuple(c * 0.55 for c in base), 0.93)]
        for t, colour, scale in spec:
            w = lerp(rear[0], fore[0], t) * scale
            h = lerp(rear[1], fore[1], t) * scale
            row = []
            for i in range(columns + 1):
                v = i / columns * 2 - 1
                a = v * spread
                ridge = keel * h * max(0.0, 1 - abs(v) * 3.5)
                z = lerp(back, front, t) - point * (1 - v * v) * (1 - t)
                shade = colour if abs(v) < 0.8 else tuple(c * 0.75 for c in colour)
                row.append(self.vert((w * math.sin(a), y + h * math.cos(a) + ridge, z), shade))
            rows.append(row)
        for a, b in zip(rows, rows[1:]):
            for i in range(columns):
                self.face(a[i], b[i], b[i + 1], a[i + 1])

    def orb(self, centre, radius, colour, scale=(1, 1, 1), detail=1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
        bm.verts.ensure_lookup_table()
        start = len(self.v)
        for v in bm.verts:
            # The icosphere is symmetric, so reading it as game axes keeps its winding.
            self.vert(Vector(centre) + Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])), colour)
        for face in bm.faces:
            self.face(*[start + v.index for v in face.verts])
        bm.free()

    def membrane(self, outline, y, colour, edge, thickness=0.006):
        """Double-sided wing from an outline of (x, z); the first point is the root."""
        for side in (1, -1):
            ids = []
            for i, (x, z) in enumerate(outline):
                droop = -0.05 * (x / max(p[0] for p in outline)) ** 2
                ids.append(self.vert((x, y + droop + side * thickness / 2, z), colour if i == 0 else edge))
            for i in range(1, len(ids) - 1):
                a, b, c = ids[0], ids[i], ids[i + 1]
                p, q, r = self.v[a], self.v[b], self.v[c]
                up = (q - p).cross(r - p).y
                if (up > 0) == (side > 0):
                    self.face(a, b, c)
                else:
                    self.face(a, c, b)

    def mirrored_z(self):
        other = Shape()
        for p, c in zip(self.v, self.c):
            other.vert((p.x, p.y, -p.z), c)
        for f in self.f:
            other.face(*reversed(f))
        return other


class Bug:
    def __init__(self, kind):
        self.kind = kind
        self.body = Shape()
        self.eyes = Shape()
        self.sac = Shape()
        self.limbs = {}
        self.mounts = []

    def limb(self, name):
        self.limbs[name] = Shape()
        return self.limbs[name]

    def pair(self, part, action, hip_x, y, z, forward=0.0, phase=0.0):
        """Mirrored mounts. forward is the splay in degrees towards the head."""
        f = math.radians(forward)
        for side in (1, -1):
            # Walking pairs alternate left and right; everything else moves together.
            offset = math.pi if action == 'walk' and side < 0 else 0.0
            self.mounts.append(dict(part=part, action=action, side=side, pos=(side * hip_x, y, z),
                                    yaw=-f if side > 0 else math.pi + f, phase=phase + offset))

    def eye_pair(self, x, y, z, radius, colour):
        for side in (1, -1):
            self.eyes.orb((side * x, y, z), radius, colour, (0.9, 0.75, 1.25), detail=2)

    def mandibles(self, path, radius, colour, tip, sides=4):
        for side in (1, -1):
            points = [(side * x, y, z) for x, y, z in path]
            n = len(points)
            radii = [radius * (1 - i / (n - 1)) ** 0.7 for i in range(n)]
            self.body.tube(points, radii, [colour] * (n - 1) + [tip], sides=sides, ref=(0, 1, 0), flat=0.7)


def walking_leg(shape, reach, drop, rise, thick, base, plate, edge, tip, sides=5, spur=True):
    path = [(0, 0, 0), (reach * 0.17, rise * 0.66, 0), (reach * 0.36, rise, 0), (reach * 0.47, rise * 0.84, 0),
            (reach * 0.69, rise * 0.08, 0), (reach * 0.85, -drop * 0.55, 0), (reach, -drop, 0)]
    radii = [thick * 1.05, thick * 1.3, thick * 1.45, thick * 0.82, thick * 0.92, thick * 0.55, 0]
    colours = [base, plate, edge, base, plate, base, tip]
    shape.tube(path, radii, colours, sides=sides, flat=0.75)
    if spur:
        knee = Vector(path[2])
        shape.spike(knee, knee + Vector((reach * 0.06, thick * 3.4, 0)), thick * 0.7, plate, edge)
        shin = Vector(path[4])
        shape.spike(shin, shin + Vector((reach * 0.16, thick * 0.9, 0)), thick * 0.5, base, edge)


def scythe_arm(shape, length, drop, thick, base, plate, edge, tip, sides=6):
    path = [(0, 0, 0), (length * 0.22, length * 0.4, 0), (length * 0.45, length * 0.6, 0), (length * 0.66, length * 0.52, 0),
            (length * 0.92, length * 0.2, 0), (length * 1.04, -drop * 0.4, 0), (length * 0.94, -drop, 0)]
    radii = [thick, thick * 0.9, thick * 1.45, thick * 1.35, thick * 1.75, thick * 1.0, 0]
    colours = [base, plate, edge, base, plate, edge, tip]
    shape.tube(path, radii, colours, sides=sides, flat=[0.8, 0.8, 0.75, 0.35, 0.22, 0.2, 0.2])
    elbow = Vector(path[2])
    shape.spike(elbow, elbow + Vector((-length * 0.06, thick * 3.2, 0)), thick * 0.7, plate, edge)
    for t in (0.35, 0.7):
        p = Vector(path[3]).lerp(Vector(path[5]), t)
        shape.spike(p, p + Vector((-thick * 1.9, -thick * 1.3, 0)), thick * 0.4, base, edge)


def warrior():
    base, plate, edge = srgb(0x321b12), srgb(0x5e321c), srgb(0xcf9558)
    belly, tip = srgb(0x7d5333), srgb(0x1d100b)
    bug = Bug('strider')
    b = bug.body
    b.loft([(-0.56, 0.41, 0, 0, 0), (-0.49, 0.40, 0.085, 0.065, 0.055), (-0.34, 0.39, 0.15, 0.11, 0.085),
            (-0.18, 0.37, 0.145, 0.11, 0.085), (-0.07, 0.36, 0.085, 0.07, 0.06), (-0.04, 0.36, 0, 0, 0)], (base, belly))
    b.plate(-0.52, -0.31, 0.385, (0.12, 0.105), (0.165, 0.14), plate, edge, point=0.07)
    b.plate(-0.39, -0.19, 0.378, (0.175, 0.148), (0.175, 0.145), base, edge)
    b.plate(-0.27, -0.07, 0.37, (0.175, 0.15), (0.12, 0.11), plate, edge)
    b.loft([(-0.1, 0.36, 0, 0, 0), (-0.06, 0.355, 0.12, 0.085, 0.08), (0.08, 0.355, 0.13, 0.095, 0.085),
            (0.17, 0.36, 0.08, 0.07, 0.06), (0.2, 0.36, 0, 0, 0)], (base, belly))
    b.plate(-0.1, 0.16, 0.37, (0.17, 0.15), (0.125, 0.115), plate, edge, spread=1.55, point=0.1, keel=0.22)
    b.loft([(0.13, 0.37, 0, 0, 0), (0.18, 0.375, 0.11, 0.085, 0.065), (0.28, 0.385, 0.162, 0.108, 0.075),
            (0.39, 0.355, 0.128, 0.078, 0.06), (0.48, 0.315, 0.058, 0.042, 0.038), (0.51, 0.305, 0, 0, 0)], (base, belly))
    b.plate(0.15, 0.37, 0.398, (0.175, 0.12), (0.11, 0.066), plate, edge, spread=1.3, point=0.055, keel=0.3)
    for side in (1, -1):
        b.spike((side * 0.105, 0.42, 0.24), (side * 0.2, 0.55, 0.08), 0.032, base, edge)
        b.spike((side * 0.12, 0.46, -0.04), (side * 0.19, 0.62, -0.2), 0.036, plate, edge)
        b.spike((side * 0.135, 0.47, -0.26), (side * 0.2, 0.58, -0.42), 0.03, base, edge)
        b.spike((side * 0.04, 0.31, 0.43), (side * 0.06, 0.235, 0.5), 0.016, base, tip)
    b.spike((0, 0.46, -0.5), (0, 0.5, -0.67), 0.034, plate, edge)
    bug.mandibles([(0.08, 0.31, 0.4), (0.175, 0.28, 0.53), (0.14, 0.24, 0.65), (0.028, 0.225, 0.7)], 0.046, plate, edge, sides=5)
    amber = srgb(0xffb21e)
    bug.eye_pair(0.092, 0.42, 0.39, 0.022, amber)
    bug.eye_pair(0.134, 0.395, 0.33, 0.015, amber)
    walking_leg(bug.limb('leg'), 0.52, 0.34, 0.34, 0.038, base, plate, edge, tip)
    scythe_arm(bug.limb('scythe'), 0.6, 0.2, 0.036, base, plate, edge, edge)
    bug.pair('scythe', 'scythe', 0.11, 0.35, 0.12, forward=66)
    bug.pair('leg', 'walk', 0.12, 0.34, 0.03, forward=18, phase=0.0)
    bug.pair('leg', 'walk', 0.13, 0.34, -0.17, forward=-36, phase=math.pi)
    return bug


def scout():
    base, plate, edge = srgb(0x46391a), srgb(0x786428), srgb(0xdcc372)
    belly, tip = srgb(0x93803f), srgb(0x231a0b)
    bug = Bug('skitter')
    b = bug.body
    b.loft([(-0.42, 0.34, 0, 0, 0), (-0.34, 0.325, 0.06, 0.048, 0.04), (-0.22, 0.31, 0.092, 0.07, 0.052),
            (-0.08, 0.29, 0.052, 0.042, 0.036), (-0.05, 0.29, 0, 0, 0)], (base, belly), sides=10)
    b.plate(-0.38, -0.22, 0.318, (0.07, 0.062), (0.102, 0.086), plate, edge, point=0.05, columns=8)
    b.plate(-0.27, -0.09, 0.305, (0.106, 0.09), (0.062, 0.054), base, edge, columns=8)
    b.loft([(-0.08, 0.29, 0, 0, 0), (-0.03, 0.29, 0.072, 0.054, 0.046), (0.1, 0.30, 0.066, 0.05, 0.042),
            (0.2, 0.315, 0.09, 0.062, 0.044), (0.31, 0.29, 0.05, 0.034, 0.028), (0.37, 0.27, 0, 0, 0)], (base, belly), sides=10)
    b.plate(0.07, 0.27, 0.318, (0.095, 0.074), (0.06, 0.042), plate, edge, spread=1.3, point=0.09, keel=0.35, columns=8)
    for side in (1, -1):
        b.spike((side * 0.055, 0.37, 0.15), (side * 0.12, 0.49, -0.06), 0.022, plate, edge)
        b.spike((side * 0.05, 0.38, -0.25), (side * 0.1, 0.45, -0.42), 0.018, base, edge)
    bug.mandibles([(0.035, 0.262, 0.31), (0.08, 0.235, 0.41), (0.045, 0.215, 0.47), (0.008, 0.21, 0.485)], 0.019, plate, edge)
    amber = srgb(0xffc92e)
    bug.eye_pair(0.062, 0.34, 0.255, 0.024, amber)
    walking_leg(bug.limb('leg'), 0.38, 0.24, 0.27, 0.023, base, plate, edge, tip)
    bug.pair('leg', 'walk', 0.06, 0.24, 0.06, forward=36, phase=0.0)
    bug.pair('leg', 'walk', 0.06, 0.24, -0.09, forward=-40, phase=math.pi)
    return bug


def hatchling():
    base, plate, edge = srgb(0x4e5c1e), srgb(0x748a2a), srgb(0xd5ee6c)
    belly, tip = srgb(0x9aae45), srgb(0x1d2408)
    bug = Bug('mite')
    b = bug.body
    b.loft([(-0.24, 0.2, 0, 0, 0), (-0.18, 0.2, 0.07, 0.06, 0.045), (-0.08, 0.19, 0.094, 0.07, 0.052),
            (0.0, 0.175, 0.05, 0.042, 0.034), (0.02, 0.175, 0, 0, 0)], (base, belly), sides=8)
    b.plate(-0.19, -0.02, 0.19, (0.095, 0.086), (0.07, 0.062), plate, edge, point=0.045, columns=6)
    b.loft([(-0.01, 0.175, 0, 0, 0), (0.03, 0.175, 0.062, 0.048, 0.038), (0.1, 0.17, 0.062, 0.045, 0.034),
            (0.16, 0.155, 0, 0, 0)], (plate, belly), sides=8)
    bug.mandibles([(0.026, 0.148, 0.13), (0.052, 0.13, 0.19), (0.012, 0.12, 0.22)], 0.014, edge, edge, sides=3)
    bug.eye_pair(0.042, 0.2, 0.105, 0.022, srgb(0xb6ff3a))
    walking_leg(bug.limb('leg'), 0.2, 0.14, 0.13, 0.017, base, plate, edge, tip, sides=4, spur=False)
    bug.pair('leg', 'walk', 0.045, 0.14, 0.035, forward=30, phase=0.0)
    bug.pair('leg', 'walk', 0.045, 0.14, -0.075, forward=-34, phase=math.pi)
    return bug


def tanker():
    base, plate, edge = srgb(0x3d332c), srgb(0x6a5b4e), srgb(0xd3ba97)
    belly, tip = srgb(0x6d5442), srgb(0x1b1512)
    bug = Bug('bulwark')
    b = bug.body
    b.loft([(-0.68, 0.37, 0, 0, 0), (-0.58, 0.37, 0.17, 0.12, 0.09), (-0.34, 0.36, 0.29, 0.18, 0.13),
            (-0.02, 0.34, 0.3, 0.17, 0.13), (0.22, 0.33, 0.22, 0.13, 0.11), (0.32, 0.32, 0, 0, 0)], (base, belly), sides=14)
    b.plate(-0.68, -0.46, 0.37, (0.2, 0.17), (0.31, 0.25), base, edge, spread=1.55, point=0.07, columns=12)
    b.plate(-0.55, -0.31, 0.37, (0.33, 0.265), (0.39, 0.31), plate, edge, spread=1.55, columns=12)
    b.plate(-0.40, -0.14, 0.365, (0.405, 0.325), (0.405, 0.32), base, edge, spread=1.55, columns=12)
    b.plate(-0.23, 0.03, 0.36, (0.42, 0.33), (0.35, 0.27), plate, edge, spread=1.55, columns=12)
    b.plate(-0.07, 0.34, 0.34, (0.38, 0.30), (0.23, 0.17), base, edge, spread=1.65, point=0.1, lip=0.18, keel=0.2, columns=12)
    b.loft([(0.24, 0.31, 0, 0, 0), (0.29, 0.31, 0.15, 0.11, 0.09), (0.42, 0.29, 0.18, 0.11, 0.085),
            (0.54, 0.255, 0.1, 0.065, 0.055), (0.58, 0.245, 0, 0, 0)], (plate, belly), sides=12)
    b.plate(0.28, 0.5, 0.31, (0.21, 0.135), (0.13, 0.08), plate, edge, spread=1.35, point=0.04, keel=0.3)
    for i, z in enumerate((-0.54, -0.37, -0.2, -0.02)):
        h = 0.3 + 0.05 * math.sin((i + 0.5) / 4 * math.pi)
        b.spike((0, 0.37 + h, z), (0, 0.37 + h + 0.13, z - 0.12), 0.05, plate, edge, sides=5)
        for side in (1, -1):
            b.spike((side * 0.34, 0.43, z), (side * 0.52, 0.47, z - 0.1), 0.045, base, edge)
    for side in (1, -1):
        b.tube([(side * 0.15, 0.37, 0.42), (side * 0.25, 0.46, 0.55), (side * 0.2, 0.54, 0.68), (side * 0.13, 0.56, 0.74)],
               [0.062, 0.046, 0.026, 0], [plate, plate, edge, edge], sides=6, ref=(0, 1, 0))
    bug.mandibles([(0.09, 0.23, 0.5), (0.2, 0.2, 0.62), (0.15, 0.17, 0.74), (0.035, 0.16, 0.78)], 0.052, plate, edge, sides=5)
    amber = srgb(0xff8c1a)
    bug.eye_pair(0.115, 0.34, 0.505, 0.026, amber)
    bug.eye_pair(0.16, 0.32, 0.45, 0.018, amber)
    walking_leg(bug.limb('leg'), 0.52, 0.32, 0.27, 0.068, base, plate, edge, tip, sides=6)
    bug.pair('leg', 'walk', 0.27, 0.32, 0.17, forward=34, phase=0.0)
    bug.pair('leg', 'walk', 0.3, 0.32, -0.1, forward=0, phase=math.pi)
    bug.pair('leg', 'walk', 0.27, 0.32, -0.37, forward=-36, phase=0.0)
    return bug


def flyer():
    base, plate, edge = srgb(0x2e2240), srgb(0x52397e), srgb(0xc3a8ff)
    belly, tip = srgb(0x61458a), srgb(0x150e1f)
    wing, rim = srgb(0x2b2147), srgb(0x6c57a6)
    bug = Bug('warden')
    b = bug.body
    b.loft([(-0.17, 0.55, 0, 0, 0), (-0.11, 0.55, 0.09, 0.075, 0.07), (0.02, 0.56, 0.12, 0.1, 0.085),
            (0.13, 0.55, 0.075, 0.062, 0.055), (0.16, 0.55, 0, 0, 0)], (base, belly))
    b.plate(-0.16, 0.02, 0.56, (0.095, 0.095), (0.135, 0.115), plate, edge, point=0.07, keel=0.25)
    b.plate(-0.05, 0.13, 0.56, (0.135, 0.12), (0.085, 0.075), base, edge, keel=0.25)
    b.loft([(0.12, 0.545, 0, 0, 0), (0.17, 0.545, 0.078, 0.062, 0.05), (0.25, 0.535, 0.088, 0.058, 0.046),
            (0.34, 0.5, 0.036, 0.028, 0.026), (0.37, 0.49, 0, 0, 0)], (plate, belly))
    # Curled abdomen with a stinger.
    b.tube([(0, 0.54, -0.12), (0, 0.5, -0.22), (0, 0.44, -0.33), (0, 0.34, -0.39), (0, 0.26, -0.36), (0, 0.19, -0.27), (0, 0.17, -0.17)],
           [0.075, 0.105, 0.09, 0.065, 0.042, 0.024, 0], [base, plate, base, plate, base, edge, edge], sides=9, ref=(1, 0, 0), flat=1.1)
    for y, z, r in ((0.535, -0.24, 0.118), (0.455, -0.34, 0.098)):
        b.tube([(0, y + 0.012, z + 0.018), (0, y - 0.006, z - 0.006), (0, y - 0.022, z - 0.028)],
               [r * 0.82, r, r * 0.74], [base, edge, base], sides=9, ref=(1, 0, 0), flat=1.1)
    for side in (1, -1):
        b.spike((side * 0.06, 0.6, 0.2), (side * 0.13, 0.74, 0.05), 0.022, plate, edge)
        for i, z in enumerate((0.1, -0.01, -0.12)):
            reach = 0.2 + i * 0.02
            b.tube([(side * 0.08, 0.5, z), (side * reach, 0.43, z - 0.02), (side * (reach - 0.035), 0.28, z - 0.07),
                    (side * (reach - 0.06), 0.17, z - 0.11)], [0.024, 0.026, 0.014, 0], [base, edge, plate, tip],
                   sides=4, ref=(0, 0, 1))
    bug.mandibles([(0.03, 0.495, 0.33), (0.085, 0.45, 0.42), (0.05, 0.415, 0.48), (0.008, 0.405, 0.495)], 0.02, plate, edge)
    violet = srgb(0xb892ff)
    bug.eye_pair(0.064, 0.565, 0.285, 0.027, violet)
    bug.sac.orb((0, 0.69, -0.03), 0.024, srgb(0x8a5cff), (1, 0.7, 1.8), detail=2)
    right = bug.limb('wing_r')
    fore = [(0, 0.03), (0.14, 0.13), (0.36, 0.17), (0.55, 0.12), (0.6, 0.04), (0.46, -0.03), (0.24, -0.05), (0.06, -0.02)]
    hind = [(0, -0.05), (0.2, -0.1), (0.39, -0.2), (0.42, -0.29), (0.31, -0.32), (0.16, -0.24), (0.04, -0.12)]
    right.membrane(fore, 0.0, wing, rim)
    right.membrane(hind, -0.012, wing, rim)
    for line, thick in ((fore[:5], 0.012), (hind[:4], 0.009)):
        path = [(x, 0.006 - 0.05 * (x / 0.6) ** 2, z) for x, z in line]
        right.tube(path, [thick * (1 - i / (len(path) - 1)) for i in range(len(path))], [edge] * len(path), sides=3, ref=(0, 1, 0))
    bug.limbs['wing_l'] = right.mirrored_z()
    bug.mounts.append(dict(part='wing_r', action='wing', side=1, pos=(0.075, 0.645, 0.0), yaw=0.0, phase=0.0))
    bug.mounts.append(dict(part='wing_l', action='wing', side=-1, pos=(-0.075, 0.645, 0.0), yaw=math.pi, phase=0.0))
    return bug


def queen():
    base, plate, edge = srgb(0x3d1b1c), srgb(0x6a2f26), srgb(0xe0b88c)
    belly, tip = srgb(0x74513a), srgb(0x180a0a)
    ooze = srgb(0x2f9a12)
    bug = Bug('leviathan')
    b = bug.body
    # Swollen egg sac: armour only along the spine, glowing seams down the flanks.
    skin = srgb(0x8c5544)
    sections = [(-1.46, 0.66, 0, 0, 0), (-1.34, 0.68, 0.3, 0.24, 0.19), (-1.04, 0.72, 0.58, 0.44, 0.34),
                (-0.66, 0.74, 0.68, 0.51, 0.4), (-0.3, 0.73, 0.52, 0.4, 0.32), (-0.05, 0.7, 0.2, 0.17, 0.15), (0.02, 0.69, 0, 0, 0)]
    b.loft(sections, (skin, belly), sides=18)

    def band(z, y, w, top, bottom, half=0.065):
        bug.sac.loft([(z - half, y, w * 0.975, top * 0.975, bottom * 0.975), (z, y, w * 1.055, top * 1.04, bottom * 1.07),
                      (z + half, y, w * 0.975, top * 0.975, bottom * 0.975)], (ooze, ooze), sides=18)

    band(-1.2, 0.70, 0.44, 0.34, 0.265)
    band(-0.85, 0.73, 0.63, 0.475, 0.372)
    band(-0.48, 0.735, 0.6, 0.455, 0.36)
    b.plate(-1.48, -1.12, 0.69, (0.2, 0.18), (0.55, 0.45), base, edge, spread=1.0, point=0.16, columns=12)
    b.plate(-1.14, -0.78, 0.73, (0.58, 0.47), (0.72, 0.55), plate, edge, spread=0.82, point=0.1, keel=0.18, columns=12)
    b.plate(-0.79, -0.43, 0.74, (0.74, 0.56), (0.66, 0.51), base, edge, spread=0.82, point=0.1, keel=0.18, columns=12)
    b.plate(-0.45, -0.04, 0.73, (0.64, 0.49), (0.3, 0.26), plate, edge, spread=0.9, point=0.1, keel=0.18, columns=12)
    b.loft([(-0.08, 0.7, 0, 0, 0), (0.0, 0.7, 0.26, 0.2, 0.17), (0.28, 0.72, 0.36, 0.25, 0.2),
            (0.55, 0.74, 0.25, 0.19, 0.15), (0.64, 0.75, 0, 0, 0)], (base, belly), sides=16)
    b.plate(-0.1, 0.34, 0.74, (0.42, 0.34), (0.40, 0.30), base, edge, spread=1.5, point=0.12, lip=0.16, keel=0.25, columns=14)
    b.plate(0.22, 0.6, 0.76, (0.39, 0.29), (0.22, 0.18), plate, edge, spread=1.5, point=0.1, lip=0.16, keel=0.25, columns=14)
    b.loft([(0.54, 0.78, 0, 0, 0), (0.62, 0.79, 0.18, 0.15, 0.12), (0.82, 0.81, 0.27, 0.17, 0.12),
            (1.04, 0.74, 0.18, 0.11, 0.09), (1.2, 0.66, 0.07, 0.05, 0.05), (1.25, 0.64, 0, 0, 0)], (plate, belly), sides=16)
    b.plate(0.6, 1.02, 0.81, (0.3, 0.2), (0.17, 0.1), base, edge, spread=1.3, point=0.1, keel=0.35, columns=12)
    # Crown of swept horns.
    for x, y, z, tx, ty, tz, r in ((0.0, 1.02, 0.74, 0.0, 1.52, 0.34, 0.085), (0.16, 0.98, 0.72, 0.4, 1.38, 0.32, 0.075),
                                    (0.25, 0.88, 0.68, 0.58, 1.12, 0.36, 0.06)):
        for side in ((1,) if x == 0 else (1, -1)):
            mid = ((side * (x + tx) / 2) * 1.08, (y + ty) / 2 + 0.06, (z + tz) / 2)
            b.tube([(side * x, y, z), mid, (side * tx, ty, tz)], [r, r * 0.55, 0], [base, plate, edge], sides=6, ref=(1, 0, 0))
    for i, z in enumerate((-1.26, -0.96, -0.61, -0.25, 0.12)):
        h = (0.33, 0.55, 0.57, 0.45, 0.4)[i]
        b.spike((0, 0.71 + h, z), (0, 0.71 + h + 0.26, z - 0.24), 0.085, plate, edge, sides=6)
    for side in (1, -1):
        for y, z, w in ((1.03, -0.98, 0.42), (1.08, -0.62, 0.48), (0.98, -0.28, 0.36), (0.82, 0.14, 0.37)):
            b.spike((side * w, y, z), (side * (w + 0.24), y + 0.16, z - 0.18), 0.065, base, edge, sides=5)
        b.spike((side * 0.07, 0.65, 1.1), (side * 0.1, 0.47, 1.22), 0.035, base, tip)
    bug.mandibles([(0.15, 0.65, 1.04), (0.37, 0.57, 1.26), (0.29, 0.49, 1.52), (0.06, 0.47, 1.6)], 0.09, plate, edge, sides=6)
    bug.mandibles([(0.08, 0.6, 1.12), (0.17, 0.5, 1.28), (0.06, 0.43, 1.36)], 0.045, base, edge)
    red = srgb(0xff6a14)
    bug.eye_pair(0.13, 0.87, 1.02, 0.045, red)
    bug.eye_pair(0.2, 0.83, 0.93, 0.032, red)
    bug.eye_pair(0.08, 0.8, 1.13, 0.027, red)
    walking_leg(bug.limb('leg'), 1.05, 0.62, 0.66, 0.092, base, plate, edge, tip, sides=7)
    scythe_arm(bug.limb('scythe'), 0.82, 0.38, 0.065, base, plate, edge, edge, sides=7)
    bug.pair('scythe', 'scythe', 0.26, 0.68, 0.5, forward=58)
    bug.pair('leg', 'walk', 0.4, 0.62, 0.34, forward=30, phase=0.0)
    bug.pair('leg', 'walk', 0.47, 0.62, -0.06, forward=0, phase=math.pi)
    bug.pair('leg', 'walk', 0.42, 0.62, -0.5, forward=-32, phase=0.0)
    return bug


def shade(shape, reach):
    """Bakes depth into the vertex colours: ambient occlusion, sky gradient and mottling."""
    tree = BVHTree.FromPolygons(shape.v, [list(f) for f in shape.f])
    normals = [Vector((0, 0, 0)) for _ in shape.v]
    for f in shape.f:
        a, b, c = shape.v[f[0]], shape.v[f[1]], shape.v[f[2]]
        n = (b - a).cross(c - a)
        for i in f:
            normals[i] += n
    golden = math.pi * (3 - math.sqrt(5))
    rays = []
    for i in range(40):
        y = 1 - (i + 0.5) / 20
        r = math.sqrt(max(0, 1 - y * y))
        rays.append(Vector((math.cos(golden * i) * r, y, math.sin(golden * i) * r)))
    for i, p in enumerate(shape.v):
        n = normals[i].normalized() if normals[i].length > 1e-9 else Vector((0, 1, 0))
        cast = [r for r in rays if r.dot(n) > 0.2]
        hits = sum(1 for r in cast if tree.ray_cast(p + n * 0.006, r, reach)[0] is not None)
        occlusion = 1 - 0.55 * hits / max(1, len(cast))
        sky = 0.8 + 0.34 * (n.y * 0.5 + 0.5)
        mottle = 1 + 0.3 * noise.noise(p * (4.5 / max(reach, 0.1))) + 0.18 * noise.noise(p * 31)
        shape.c[i] = tuple(max(0.0, min(1.0, c * occlusion * sky * mottle)) for c in shape.c[i])


def to_blender(p):
    return (p[0], -p[2], p[1])


def make_object(name, shape, collection):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([to_blender(v) for v in shape.v], [], [list(f) for f in shape.f])
    mesh.update()
    colours = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(shape.c):
        colours.data[i].color = (c[0], c[1], c[2], 1.0)
    mesh.color_attributes.active_color_index = 0
    mesh.color_attributes.render_color_index = 0
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(48))
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def triangles(shape):
    return sum(len(f) - 2 for f in shape.f)


def build_export(bugs, collection):
    objects = {}
    for bug in bugs:
        reach = {'mite': 0.09, 'skitter': 0.14, 'strider': 0.2, 'bulwark': 0.28, 'warden': 0.16, 'leviathan': 0.5}[bug.kind]
        shade(bug.body, reach)
        parts = {'body': bug.body, 'eyes': bug.eyes}
        if bug.sac.v:
            parts['sac'] = bug.sac
        for name, limb in bug.limbs.items():
            shade(limb, reach * 0.6)
            parts[name] = limb
        for name, shape in parts.items():
            objects[(bug.kind, name)] = make_object(f'{bug.kind}__{name}', shape, collection)
        for i, mount in enumerate(bug.mounts):
            empty = bpy.data.objects.new(f'{bug.kind}__mount{i}', None)
            empty.location = to_blender(mount['pos'])
            empty.empty_display_size = 0.04
            for key in ('part', 'action', 'side', 'yaw', 'phase'):
                empty[key] = mount[key]
            collection.objects.link(empty)
        total = triangles(bug.body) + triangles(bug.eyes) + triangles(bug.sac) + sum(triangles(bug.limbs[m['part']]) for m in bug.mounts)
        print(f'BUG {bug.kind}: {total} triangles, {len(bug.mounts)} limbs')
    return objects


def preview_material(name, emission):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    colour = nodes.new('ShaderNodeAttribute')
    colour.attribute_name = 'Color'
    links.new(colour.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = 0.38
    shader.inputs['Metallic'].default_value = 0.2
    if emission:
        links.new(colour.outputs['Color'], shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value = emission
    return material


def assemble(bug, objects, collection, at, scale, turn):
    """A posed copy of one bug for the preview renders and the saved .blend."""
    root = bpy.data.objects.new(f'preview_{bug.kind}', None)
    root.location = at
    root.scale = (scale,) * 3
    root.rotation_euler = (0, 0, turn)
    collection.objects.link(root)

    def copy(name, location=(0, 0, 0), yaw=0.0):
        obj = objects[(bug.kind, name)].copy()
        obj.parent = root
        obj.location = location
        obj.rotation_euler = (0, 0, yaw)
        collection.objects.link(obj)

    copy('body')
    copy('eyes')
    if bug.sac.v:
        copy('sac')
    for mount in bug.mounts:
        copy(mount['part'], to_blender(mount['pos']), mount['yaw'])
    return root


def light(collection, name, colour, energy, direction):
    data = bpy.data.lights.new(name, 'SUN')
    data.color, data.energy = colour, energy
    data.angle = math.radians(12)
    obj = bpy.data.objects.new(name, data)
    obj.rotation_euler = (-Vector(direction)).to_track_quat('-Z', 'Y').to_euler()
    collection.objects.link(obj)


def render(path, camera, target, distance, direction, size=(1600, 900), lens=60):
    scene = bpy.context.scene
    camera.data.lens = lens
    d = Vector(direction).normalized()
    camera.location = Vector(target) + d * distance
    camera.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    source = bpy.data.collections.new('export')
    scene.collection.children.link(source)
    bugs = [hatchling(), scout(), warrior(), tanker(), flyer(), queen()]
    objects = build_export(bugs, source)

    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=GLB, export_format='GLB', export_yup=True, export_normals=True, export_texcoords=False,
        export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
        export_all_vertex_colors=False, export_extras=True, export_apply=False)
    print(f'GLB {os.path.getsize(GLB)} bytes')

    # Preview scene: the export sources are hidden and posed copies take their place.
    solid, glow = preview_material('chitin', 0), preview_material('glow', 3.0)
    for (kind, name), obj in objects.items():
        obj.data.materials.append(glow if name in ('eyes', 'sac') else solid)
    stage = bpy.data.collections.new('preview')
    scene.collection.children.link(stage)
    layer = bpy.context.view_layer.layer_collection.children['export']
    layer.exclude = True

    world = bpy.data.worlds.new('night')
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs['Color'].default_value = (0.045, 0.055, 0.085, 1)
    background.inputs['Strength'].default_value = 1.0
    scene.world = world
    floor = Shape()
    deck = srgb(0x1a2436)
    ids = [floor.vert(p, deck) for p in ((-30, -0.002, -30), (-30, -0.002, 30), (30, -0.002, 30), (30, -0.002, -30))]
    floor.face(*ids)
    make_object('floor', floor, stage).data.materials.append(solid)
    light(stage, 'key', (1.0, 0.92, 0.82), 3.6, (-0.5, -0.65, 0.75))
    light(stage, 'rim', (1.0, 0.45, 0.16), 3.2, (0.55, 0.8, 0.35))
    light(stage, 'fill', (0.35, 0.55, 1.0), 1.2, (0.9, -0.2, 0.3))
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    stage.objects.link(camera)
    scene.camera = camera
    scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'AgX'
    os.makedirs(PREVIEWS, exist_ok=True)

    # Detail sheet: every bug normalised to a similar size, three per row.
    normal = {'mite': 3.6, 'skitter': 2.2, 'strider': 1.6, 'bulwark': 1.3, 'warden': 1.7, 'leviathan': 0.7}
    roots = []
    for i, bug in enumerate(bugs):
        col, row = i % 3, i // 3
        roots.append(assemble(bug, objects, stage, ((col - 1) * 2.7, row * -2.9 + 1.45, 0), normal[bug.kind], math.radians(38)))
    render(os.path.join(PREVIEWS, 'sheet.png'), camera, (0, 0.05, 0.4), 13.0, (0.0, -0.74, 0.67), (1800, 1200), 62)

    # True relative scale, as a tactical camera would see them.
    spots = {'mite': -3.3, 'skitter': -2.4, 'strider': -1.15, 'bulwark': 0.5, 'warden': 2.05, 'leviathan': 4.2}
    for bug, root in zip(bugs, roots):
        root.location = (spots[bug.kind], 0, 0)
        root.scale = (1, 1, 1)
        root.rotation_euler = (0, 0, math.radians(25))
    render(os.path.join(PREVIEWS, 'scale.png'), camera, (0.45, 0, 0.35), 15.5, (0.0, -0.62, 0.78), (1800, 700), 70)

    for bug, root in zip(bugs, roots):
        if bug.kind != 'strider':
            continue
        root.location = (0, -12, 0)
        root.rotation_euler = (0, 0, math.radians(40))
        render(os.path.join(PREVIEWS, 'warrior.png'), camera, (0, -12.05, 0.3), 3.3, (0.12, -0.9, 0.42), (1400, 900), 60)
        root.location = (spots[bug.kind], 0, 0)
        root.rotation_euler = (0, 0, math.radians(25))

    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print('DONE')


main()
