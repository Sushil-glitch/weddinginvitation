"""Builds the temple scene and exports public/models/{entrance,interior}.glb.

Run:  python blender/build_temple.py            (with `pip install bpy`)
  or: blender --background --python blender/build_temple.py

Coordinates below are written in three.js space (Y up, camera travels toward -Z)
and converted to Blender space (Z up) when meshes are created.
"""
import math, os, random
import bpy

random.seed(7)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models")


def srgb(h):
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


PALETTE = {  # name: (hex, roughness, metallic, emissive strength)
    "stone": ("C9A57A", .92, 0, 0), "stone_light": ("DDC29A", .9, 0, 0),
    "stone_dark": ("A67F5A", .95, 0, 0), "floor": ("B79672", .85, 0, 0),
    "ivory": ("F3E9D6", .8, 0, 0), "maroon": ("681E2B", .65, 0, 0),
    "terracotta": ("A9573F", .8, 0, 0), "sage": ("6F8268", .85, 0, 0),
    "gold": ("D3A557", .42, .35, .06), "brass": ("C2913F", .42, .4, .04),
    "wood": ("4A241C", .6, 0, 0), "jasmine": ("FBF6E9", .75, 0, .08),
    "marigold": ("E08A22", .75, 0, .05), "rose": ("A5283C", .75, 0, 0),
    "leaf": ("67893F", .8, 0, .04), "trunk": ("7A5B3C", .9, 0, 0),
    "flame": ("FFB347", .5, 0, 4.0),
}
MATS = {}


def make_materials():
    for name, (hexv, rough, metal, emit) in PALETTE.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = srgb(hexv)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if emit:
            b.inputs["Emission Color"].default_value = srgb(hexv)
            b.inputs["Emission Strength"].default_value = emit
        m.use_backface_culling = True
        MATS[name] = m


class Mesh:
    def __init__(self):
        self.v, self.f, self.m, self.s = [], [], [], []

    def poly(self, pts, mat, smooth=False):
        n = len(self.v)
        self.v += pts
        self.f.append(list(range(n, n + len(pts))))
        self.m.append(mat)
        self.s.append(smooth)

    def box(self, x, y, z, sx, sy, sz, mat):
        """Centre x/z, bottom y."""
        x0, x1, y0, y1, z0, z1 = x - sx / 2, x + sx / 2, y, y + sy, z - sz / 2, z + sz / 2
        p = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for q in ((4, 5, 6, 7), (1, 0, 3, 2), (5, 1, 2, 6), (0, 4, 7, 3), (7, 6, 2, 3), (0, 1, 5, 4)):
            self.poly([p[i] for i in q], mat)

    def lathe(self, x, y, z, profile, mat, seg=10, smooth=True):
        """profile: [(radius, height)] from bottom to top, around the Y axis."""
        def ring(r, h):
            return [(x + r * math.cos(2 * math.pi * i / seg), y + h,
                     z - r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
        rings = [ring(r, h) for r, h in profile]
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                self.poly([a[i], a[j], b[j], b[i]], mat, smooth)
        self.poly(list(reversed(rings[0])), mat)
        self.poly(rings[-1], mat)

    def vault(self, x, y, z, length, radius, height, mat, end_mat, seg=10):
        """Barrel roof running along X with closed ends."""
        arc = [(math.cos(math.pi * i / seg), math.sin(math.pi * i / seg)) for i in range(seg + 1)]
        a = [(x - length / 2, y + s * height, z + c * radius) for c, s in arc]
        b = [(x + length / 2, y + s * height, z + c * radius) for c, s in arc]
        for i in range(seg):
            self.poly([a[i], b[i], b[i + 1], a[i + 1]], mat, True)
        self.poly(a, end_mat)
        self.poly(list(reversed(b)), end_mat)
        self.poly([a[0], a[-1], b[-1], b[0]], mat)

    def blob(self, x, y, z, r, mat):
        """Octahedron: the cheapest readable flower head."""
        t, b = (x, y + r, z), (x, y - r, z)
        ring = [(x + r, y, z), (x, y, z - r), (x - r, y, z), (x, y, z + r)]
        for i in range(4):
            a, c = ring[i], ring[(i + 1) % 4]
            self.poly([a, c, t], mat)
            self.poly([c, a, b], mat)

    def data(self, name):
        me = bpy.data.meshes.new(name)
        names = []
        for m in self.m:
            if m not in names:
                names.append(m)
        me.from_pydata([(x, -z, y) for x, y, z in self.v], [], self.f)
        for n in names:
            me.materials.append(MATS[n])
        me.polygons.foreach_set("material_index", [names.index(m) for m in self.m])
        me.polygons.foreach_set("use_smooth", self.s)
        me.update()
        return me


def obj(name, data, at=(0, 0, 0), turn=0.0, parent=None):
    """Place an object; passing the same mesh data again creates a shared instance."""
    o = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(o)
    o.location = (at[0], -at[2], at[1])
    o.rotation_euler = (0, 0, turn)
    if parent:
        o.parent = parent
    return o


# ---------------------------------------------------------------- prototypes
def garland_mesh(span, sag, n=None):
    m = Mesh()
    n = n or int(span / .13)
    for i in range(n + 1):
        t = i / n
        x = -span / 2 + span * t
        y = -sag * 4 * t * (1 - t)
        mat = "marigold" if (i // 4) % 2 == 0 else "jasmine"
        m.blob(x, y + random.uniform(-.02, .02), random.uniform(-.02, .02), .105, mat)
        if i % 6 == 3:
            m.blob(x, y - .12, 0, .08, "leaf")
    for end in (-span / 2, span / 2):
        for k in range(8):
            m.blob(end, -k * .14, 0, .09, "rose" if k % 3 == 2 else "jasmine")
    return m.data("garland")


def string_mesh(length):
    m = Mesh()
    for k in range(int(length / .12)):
        m.blob(0, -k * .12, 0, .06, "marigold" if k % 7 == 6 else "jasmine")
    m.blob(0, -length - .05, 0, .11, "rose")
    return m.data("string")


def lamp_mesh():
    m = Mesh()
    m.lathe(0, 0, 0, [(.38, 0), (.34, .08), (.14, .18), (.08, .3), (.12, .5), (.06, .62),
                      (.06, 1.05), (.12, 1.15), (.06, 1.28), (.3, 1.42), (.34, 1.5),
                      (.1, 1.52), (.05, 1.7), (.11, 1.8), (.01, 1.95)], "brass", 12)
    for i in range(5):
        a = 2 * math.pi * i / 5
        x, z = .29 * math.cos(a), .29 * math.sin(a)
        m.lathe(x, 1.5, z, [(.025, 0), (.05, .06), (.03, .12), (.004, .2)], "flame", 6)
    return m.data("lamp")


def pillar_mesh():
    m = Mesh()
    m.box(0, 0, 0, .84, .22, .84, "stone_dark")
    m.box(0, .22, 0, .68, .72, .68, "stone")
    m.box(0, .94, 0, .76, .1, .76, "stone_light")
    m.lathe(0, 1.04, 0, [(.27, 0), (.25, 1.3)], "stone", 8, False)
    m.box(0, 2.34, 0, .62, .5, .62, "stone_light")
    m.lathe(0, 2.84, 0, [(.24, 0), (.22, 1.15)], "stone", 16, False)
    m.box(0, 3.99, 0, .6, .4, .6, "stone_light")
    m.lathe(0, 4.39, 0, [(.2, 0), (.34, .22), (.22, .36), (.42, .6)], "stone", 12)
    m.box(0, 4.99, 0, .86, .18, .86, "stone_dark")
    m.box(0, 5.17, 0, 1.3, .26, .5, "stone")
    m.box(0, 5.43, 0, 1.75, .27, .55, "stone_light")
    for y, face in ((.48, .35), (2.5, .32), (4.1, .31)):
        for z in (-face, face):
            m.blob(0, y + .1, z, .09, "gold")
    return m.data("pillar")


def kalasam(m, x, y, z, s=1.0):
    m.lathe(x, y, z, [(r * s, h * s) for r, h in
                      [(.16, 0), (.1, .1), (.28, .34), (.22, .52), (.08, .6), (.15, .72),
                       (.05, .84), (.01, 1.12)]], "gold", 10)


def gopuram(m, z, base_y, width, depth, tiers, tier_h):
    """Stepped superstructure with miniature shrines on every tier."""
    y, w, d = base_y, width, depth
    accents = ["terracotta", "sage", "maroon", "terracotta", "sage", "maroon", "terracotta"]
    for t in range(tiers):
        h = tier_h * (1 - t * .035)
        m.box(0, y, z, w, h * .16, d, "stone_dark")
        m.box(0, y + h * .16, z, w * .9, h * .66, d * .82, "stone" if t % 2 else "stone_light")
        m.box(0, y + h * .82, z, w * .99, h * .1, d * .98, "ivory")
        m.box(0, y + h * .92, z, w * 1.03, h * .08, d * 1.03, accents[t % 7])
        count = max(3, int(w / 1.25))
        for side in (1, -1):
            fz = z + side * d * .41
            for i in range(count):
                x = -w * .41 + w * .82 * i / (count - 1)
                if abs(x) < .6:
                    continue
                kw = min(.62, w * .74 / count)
                m.box(x, y + h * .16, fz + side * .08, kw, h * .36, .24, "ivory")
                m.box(x, y + h * .2, fz + side * .21, kw * .45, h * .24, .04, accents[(t + i) % 7])
                m.vault(x, y + h * .52, fz + side * .1, kw * 1.15, .18, h * .2, accents[(t + 1) % 7], "gold", 6)
                m.lathe(x, y + h * .71, fz + side * .1, [(.05, 0), (.08, .06), (.01, .18)], "gold", 6)
            for i in range(count):  # pilasters between the shrines
                x = -w * .445 + w * .89 * i / (count - 1)
                m.box(x, y + h * .16, fz + side * .02, .1, h * .66, .1, "stone_dark")
            m.box(0, y + h * .16, fz + side * .1, .95, h * .62, .22, "gold")
            m.box(0, y + h * .18, fz + side * .2, .62, h * .52, .06, "wood")
            m.vault(0, y + h * .78, fz + side * .12, 1.15, .2, h * .22, "maroon", "gold", 8)
        y += h
        w *= .905
        d *= .9
    m.box(0, y, z, w * .94, .3, d, "stone_dark")
    m.vault(0, y + .3, z, w * .98, d * .56, 1.5, "terracotta", "gold", 14)
    for i in range(7):
        x = -w * .45 + w * .9 * i / 6
        m.box(x, y + 1.78, z, .1, .1, .5, "gold")
    for i in range(5):
        kalasam(m, -w * .38 + w * .76 * i / 4, y + 1.76, z, .85)
    for side in (1, -1):
        m.lathe(0, y + .55, z + side * d * .5, [(.42, 0), (.5, .28), (.3, .62), (.02, .95)], "gold", 8)


def gateway(m, z, depth, half_open, open_h, outer):
    """Solid base storey with a real walk-through opening."""
    pw = outer - half_open
    for s in (-1, 1):
        x = s * (half_open + pw / 2)
        m.box(x, 0, z, pw, open_h, depth, "stone")
        for face in (1, -1):
            fz = z + face * depth / 2
            m.box(x, 0, fz + face * .08, pw + .16, .35, .16, "stone_dark")
            m.box(x, .35, fz + face * .05, pw + .06, .5, .1, "stone_light")
            for k in (-.42, -.14, .14, .42):
                m.box(x + k * pw, .85, fz + face * .08, .24, open_h - 1.2, .16, "stone_light")
                m.box(x + k * pw, open_h - .35, fz + face * .12, .46, .18, .24, "stone_dark")
            m.box(x, 1.6, fz + face * .07, pw * .17, 2.2, .14, "maroon")
            m.box(x, 1.75, fz + face * .15, pw * .11, 1.8, .04, "wood")
            m.vault(x, 3.8, fz + face * .1, pw * .24, .14, .42, "terracotta", "gold", 8)
            # door jamb
            m.box(s * (half_open + .16), 0, fz + face * .12, .3, open_h, .24, "gold")
    m.box(0, open_h, z, outer * 2, .9, depth, "stone_light")
    for face in (1, -1):
        fz = z + face * depth / 2
        m.box(0, open_h, fz + face * .14, half_open * 2 + .62, .26, .28, "gold")
        m.box(0, open_h + .42, fz + face * .06, outer * 2, .2, .12, "maroon")
        n = int(outer * 2 / .5)
        for i in range(n):
            m.box(-outer + .25 + i * (outer * 2 - .5) / (n - 1), open_h + .66, fz + face * .08, .18, .18, .16, "stone_dark")
    m.box(0, open_h + .9, z, outer * 2 + .5, .22, depth + .5, "stone_dark")
    m.box(0, open_h + 1.12, z, outer * 2 + .2, .2, depth + .2, "ivory")


def door_leaf(side):
    """Mesh with its origin on the hinge; side -1 is the left leaf."""
    m = Mesh()
    w, h, d = 1.98, 5.55, .16
    cx = -side * w / 2
    m.box(cx, .02, 0, w, h, d, "wood")
    for row in range(5):
        y = .22 + row * 1.07
        m.box(cx, y, d / 2 + .02, w - .3, .88, .04, "maroon")
        m.box(cx, y + .13, d / 2 + .05, w - .62, .62, .03, "wood")
        for i in range(5):
            m.blob(cx - w * .38 + i * w * .19, y + .96, d / 2 + .03, .065, "gold")
        m.blob(cx, y + .44, d / 2 + .08, .13, "gold")
    m.box(cx - side * (w / 2 - .06), .02, d / 2 + .02, .08, h, .05, "gold")
    m.lathe(cx - side * (w / 2 - .32), 2.62, d / 2 + .13, [(.02, 0), (.12, .1), (.02, .2)], "gold", 8)
    return m.data("door_left" if side < 0 else "door_right")


def toran(m, y, z, half):
    n = int(half * 2 / .22)
    for i in range(n + 1):
        x = -half + i * 2 * half / n
        for face in (z,):
            m.poly([(x - .09, y, face), (x, y - .42 - .08 * (i % 2), face), (x + .09, y, face), (x, y + .06, face)], "leaf")
        m.blob(x, y + .07, z, .08, "marigold" if i % 2 else "jasmine")


def banana(m, x, z, s=1.0):
    m.lathe(x, 0, z, [(.17 * s, 0), (.12 * s, 2.4 * s), (.05 * s, 3.1 * s)], "trunk", 8)
    for i in range(8):
        a = 2 * math.pi * i / 8 + random.random() * .4
        ux, uz = math.cos(a), math.sin(a)
        px, pz = -uz, ux
        top = (2.5 + random.random() * .6) * s
        spine = [(0, top), (.7, top + .65), (1.45, top + .6), (2.05, top - .05)]
        widths = [.05, .34, .3, .01]
        pts = [((x + ux * r * s, y, z + uz * r * s), wd * s) for (r, y), wd in zip(spine, widths)]
        for (p, a_w), (q, b_w) in zip(pts, pts[1:]):
            quad = [(p[0] - px * a_w, p[1], p[2] - pz * a_w), (p[0] + px * a_w, p[1], p[2] + pz * a_w),
                    (q[0] + px * b_w, q[1], q[2] + pz * b_w), (q[0] - px * b_w, q[1], q[2] - pz * b_w)]
            m.poly(quad, "leaf")
            m.poly([(c[0], c[1] - .005, c[2]) for c in reversed(quad)], "leaf")


def kolam(m, x, y, z, r):
    for ring, (rad, n, size) in enumerate([(r, 56, .07), (r * .72, 40, .07), (r * .36, 20, .08)]):
        for i in range(n):
            a = 2 * math.pi * i / n
            wob = 1 + (.12 * math.cos(8 * a) if ring == 0 else .16 * math.cos(6 * a))
            px, pz = x + math.cos(a) * rad * wob, z + math.sin(a) * rad * wob
            m.poly([(px - size, y, pz), (px, y, pz + size), (px + size, y, pz), (px, y, pz - size)],
                   "ivory" if ring != 1 else "marigold")


def tiles(m, x0, x1, z0, z1, y, step):
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step)
    dx, dz = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz):
            a, b = x0 + i * dx + .02, z0 + k * dz + .02
            c, e = a + dx - .04, b + dz - .04
            m.poly([(a, y, e), (c, y, e), (c, y, b), (a, y, b)], "floor" if (i + k) % 2 else "stone")


# ---------------------------------------------------------------- scenes
def build_entrance():
    m = Mesh()
    m.box(0, -.6, 8, 150, .55, 120, "stone_dark")
    tiles(m, -9, 9, 3.2, 42, -.035, 1.5)
    gateway(m, 0, 6, 2.0, 5.6, 6.6)
    tiles(m, -2, 2, -3, 3.2, -.03, 1.0)
    gopuram(m, 0, 6.92, 12.6, 5.4, 7, 1.62)
    toran(m, 5.62, 3.36, 1.95)
    for s in (-1, 1):  # compound walls
        m.box(s * 15.6, 0, 0, 18, 3.4, 1.2, "stone")
        m.box(s * 15.6, 3.4, 0, 18.2, .3, 1.6, "stone_dark")
        for i in range(22):
            x = s * (7.2 + i * .8)
            m.box(x, 0, .65, .38, 3.2, .1, "ivory" if i % 2 else "maroon")
            if i % 3 == 0:
                m.vault(x, 3.7, 0, .6, .5, .42, "terracotta", "gold", 6)
        banana(m, s * 3.7, 4.3, 1.15)
    kolam(m, 0, .0, 8.2, 1.7)
    obj("GateTemple", m.data("gate_temple"))

    for side, name in ((-1, "DoorL"), (1, "DoorR")):
        hinge = obj(name, None, (side * 2.0, 0, 1.4))
        obj(name + "Mesh", door_leaf(side), parent=hinge)

    lamp = lamp_mesh()
    for i, (x, z) in enumerate([(-2.75, 4.9), (2.75, 4.9), (-4.6, 8.5), (4.6, 8.5), (-4.6, 14), (4.6, 14)]):
        obj(f"Lamp{i}", lamp, (x, 0, z))
    g = garland_mesh(4.1, .45)
    obj("GateGarland", g, (0, 6.15, 3.45))
    side_g = garland_mesh(3.4, .65)
    for i, x in enumerate((-4.4, 4.4)):
        obj(f"WallGarland{i}", side_g, (x, 5.35, 3.35))


def build_interior():
    m = Mesh()
    # corridor shell, z -3 .. -33
    m.box(0, -.6, -35, 40, .55, 64, "stone_dark")
    tiles(m, -5, 5, -33, -3, -.03, 1.0)
    m.box(0, -.025, -18, 1.5, .012, 30, "maroon")
    for s in (-1, 1):
        m.box(s * .84, -.025, -18, .12, .016, 30, "gold")
        m.box(s * 5.35, 0, -18, .7, 6.3, 30, "stone")
        m.box(s * 4.92, 0, -18, .18, .45, 30, "stone_dark")
        m.box(s * 4.96, 4.9, -18, .1, .22, 30, "maroon")
        m.box(s * 2.7, 5.7, -18, .62, .42, 30, "stone_dark")
        m.box(s * 2.37, 5.82, -18, .05, .14, 30, "gold")
        for k in range(8):
            z = -6.375 - k * 3.45
            if k < 7:
                m.box(s * 4.96, .9, z, .12, 3.1, 1.35, "maroon")
                m.box(s * 4.88, 1.05, z, .06, 2.75, 1.05, "ivory")
                m.box(s * 4.83, 1.9, z, .06, .9, .42, "gold")
    m.box(0, 6.45, -18, 12, .4, 30, "stone_light")
    for k in range(17):
        z = -3.4 - k * 1.82
        m.box(0, 6.12, z, 10, .34, .34, "stone")
        if k < 16:
            m.lathe(0, 6.34, z - .91, [(.04, 0), (.45, .06), (.5, .11)], "gold" if k % 2 else "terracotta", 12)

    # exit gate, z -33 .. -36
    gateway(m, -34.5, 3, 2.15, 5.6, 6.6)
    tiles(m, -2.15, 2.15, -36, -33, -.03, 1.0)
    gopuram(m, -34.5, 6.92, 10.4, 2.9, 4, 1.4)
    for s in (-1, 1):  # exit doors, resting open against the passage walls
        m.box(s * 2.08, .02, -34.5, .1, 5.5, 2.0, "wood")
        for r in range(5):
            m.box(s * 2.02, .3 + r * 1.06, -34.5, .03, .78, 1.6, "maroon")
    toran(m, 5.62, -36.18, 2.1)

    # courtyard, z -36 .. -68
    tiles(m, -14, 14, -66, -36, -.02, 2.0)
    for s in (-1, 1):
        m.box(s * 14.5, 0, -51, 1, 3.6, 31, "stone")
        m.box(s * 14.5, 3.6, -51, 1.4, .3, 31, "stone_dark")
        for i in range(18):
            m.box(s * 13.96, 0, -37.5 - i * 1.65, .1, 3.4, .7, "ivory" if i % 2 else "maroon")
    m.box(0, 0, -67, 30, 4.2, 1, "stone")
    m.box(0, 4.2, -67, 30.4, .3, 1.4, "stone_dark")
    for i in range(34):
        m.box(-13.6 + i * .825, 0, -66.44, .38, 4, .1, "ivory" if i % 2 else "maroon")
    for x in (-9.5, 9.5):
        for z in (-45, -57, -63):
            banana(m, x + random.uniform(-.6, .6), z, 1.35)
    kolam(m, 0, .0, -43.6, 1.55)

    # mandap, centred at z -52
    cz = -52
    m.box(0, 0, cz, 9.0, .25, 8.0, "stone_dark")
    m.box(0, .25, cz, 8.4, .25, 7.4, "ivory")
    m.box(0, .5, cz, 7.8, .2, 6.8, "maroon")
    m.box(0, .7, cz, 7.4, .04, 6.4, "stone_light")
    for i in range(3):
        m.box(0, 0, cz + 4.9 - i * .32, 3.0, .24 * (i + 1) - .02, .34, "stone_light")
    posts = [(x, z) for x in (-3.15, 3.15) for z in (cz + 2.65, cz - 2.65)]
    for x, z in posts:
        m.box(x, .72, z, .66, .5, .66, "gold")
        m.lathe(x, 1.22, z, [(.2, 0), (.18, 3.9), (.32, 4.15), (.2, 4.3), (.36, 4.55)], "maroon", 12)
        for y in (1.5, 2.9, 4.3):
            m.lathe(x, y, z, [(.22, 0), (.27, .09), (.22, .18)], "gold", 12)
        banana(m, x * 1.27, z + (.55 if z > cz else -.55), .92)
    m.box(0, 5.77, cz, 7.5, .35, 6.5, "gold")
    m.box(0, 6.12, cz, 8.0, .22, 7.0, "ivory")
    w, d, y = 7.4, 6.4, 6.34
    for t, col in enumerate(["maroon", "terracotta", "maroon"]):
        m.box(0, y, cz, w, .38, d, col)
        m.box(0, y + .38, cz, w * 1.05, .12, d * 1.05, "gold")
        y += .5
        w *= .72
        d *= .72
    m.lathe(0, y, cz, [(1.15, 0), (1.25, .3), (.85, .75), (.25, 1.0)], "terracotta", 8, False)
    kalasam(m, 0, y + .98, cz, 1.2)
    for x, z in posts:
        kalasam(m, x * 1.1, 6.84, cz + (z - cz) * 1.1, .75)
    # backdrop screen
    m.box(0, .72, cz - 3.0, 4.6, 3.7, .12, "maroon")
    m.box(0, 4.42, cz - 3.0, 4.9, .16, .2, "gold")
    for i in range(9):
        for k in range(6):
            m.blob(-2.0 + i * .5, 1.35 + k * .56, cz - 2.9, .055, "gold")
    # homa kundam and wedding seat
    for i, s_ in enumerate((1.3, 1.05, .8)):
        m.box(0, .74 + i * .14, cz + .8, s_, .14, s_, "terracotta" if i % 2 == 0 else "ivory")
    for dx, dz, h in [(0, 0, .6), (.14, .1, .38), (-.15, -.08, .42), (.05, -.16, .3)]:
        m.lathe(dx, 1.16, cz + .8 + dz, [(.04, 0), (.13, h * .3), (.005, h)], "flame", 6)
    m.box(0, .74, cz - 1.3, 2.9, .45, 1.0, "wood")
    m.box(0, 1.19, cz - 1.3, 2.7, .18, .86, "maroon")
    m.box(0, 1.19, cz - 1.85, 3.0, 1.35, .18, "gold")
    m.box(0, 1.35, cz - 1.74, 2.65, 1.0, .06, "maroon")
    for x in (-1.9, 1.9):
        for z in (cz + 1.9, cz + 2.5):
            m.lathe(x, .74, z, [(.14, 0), (.3, .2), (.24, .42), (.12, .5), (.16, .56)], "brass", 12)
            m.lathe(x, 1.3, z, [(.13, 0), (.17, .14), (.05, .34)], "leaf", 8)
    obj("CorridorCourtyard", m.data("corridor_courtyard"))

    pillar = pillar_mesh()
    lamp = lamp_mesh()
    cross = garland_mesh(4.9, .8)
    side = garland_mesh(3.0, .45)
    n = 0
    for k in range(9):
        z = -4.4 - k * 3.45
        for s in (-1, 1):
            obj(f"Pillar{n}", pillar, (s * 2.7, 0, z))
            n += 1
        if k % 2 == 0:
            obj(f"CrossGarland{k}", cross, (0, 5.55, z - .46))
        if k < 8:
            for s in (-1, 1):
                obj(f"SideGarland{n}", side, (s * 2.66, 5.2, z - 1.725), math.pi / 2)
                n += 1
                if k % 2 == 1:
                    obj(f"CorridorLamp{n}", lamp, (s * 3.75, 0, z - 1.725))
    for i, (x, z) in enumerate([(-2.6, -41), (2.6, -41), (-4.9, -46.5), (4.9, -46.5), (-4.9, -56), (4.9, -56)]):
        obj(f"CourtLamp{i}", lamp, (x, 0, z))
    front = garland_mesh(3.15, .6)
    for i, x in enumerate((-1.575, 1.575)):
        obj(f"MandapFront{i}", front, (x, 5.75, cz + 3.35))
    flank = garland_mesh(5.3, .75)
    for i, x in enumerate((-3.5, 3.5)):
        obj(f"MandapSide{i}", flank, (x, 5.75, cz), math.pi / 2)
    short, long = string_mesh(1.0), string_mesh(2.1)
    for i in range(17):
        x = -3.2 + i * .4
        obj(f"Jasmine{i}", long if abs(x) > 2.3 else short, (x, 5.75 if abs(x) > 2.3 else 5.77, cz + 3.05))


def export(name, builder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    make_materials()
    builder()
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True,
                              export_apply=True, export_texcoords=False, export_cameras=False,
                              export_lights=False, export_animations=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "blender", name + ".blend"), compress=True)
    tris = sum(sum(len(p.vertices) - 2 for p in me.polygons) for me in bpy.data.meshes)
    print(f"EXPORTED {name}: {os.path.getsize(path) / 1024:.0f} KiB, unique tris {tris}, objects {len(bpy.data.objects)}")


export("entrance", build_entrance)
export("interior", build_interior)
