"""Builds the photorealistic Dravidian temple scene and exports public/models/{entrance,interior}.glb.

Run:
  blender --background --python blender/build_temple.py
  or: python3 blender/build_temple.py (with `pip install bpy numpy`)

Coordinates below are written in three.js space (Y up, camera travels toward -Z)
and converted to Blender space (Z up) when meshes are created.
"""
import math, os, random, sys
import bpy

random.seed(7)
BLENDER_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BLENDER_DIR)
OUT = os.path.join(ROOT, "public", "models")
TEX_DIR = os.path.join(BLENDER_DIR, "tex")

if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)
import textures  # noqa: E402


def srgb(h):
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


# PBR material definitions:
# name: (hex, roughness, metallic, emit, tex_prefix, tint_mix, uv_scale)
PALETTE = {
    "stone":       ("C7A47B", .90, 0.0, 0.0, "stone",   0.38, 0.35),
    "stone_light": ("DCC39E", .86, 0.0, 0.0, "stone",   0.52, 0.35),
    "stone_dark":  ("9A7856", .92, 0.0, 0.0, "stone",   0.52, 0.35),
    "floor":       ("B59571", .80, 0.0, 0.0, "floor",   0.25, 0.35),
    "ivory":       ("EAE0CC", .84, 0.0, 0.0, "plaster", 1.00, 0.45),
    "maroon":      ("681E2B", .70, 0.0, 0.0, "plaster", 1.00, 0.45),
    "terracotta":  ("943A2E", .82, 0.0, 0.0, "plaster", 1.00, 0.45),
    "sage":        ("3E6A65", .84, 0.0, 0.0, "plaster", 1.00, 0.45),
    "ochre":       ("BE8A3C", .82, 0.0, 0.0, "plaster", 1.00, 0.45),
    "gold":        ("C49A4E", .34, .85, 0.0, "brass",   0.40, 0.80),
    "brass":       ("B88838", .32, .88, 0.0, "brass",   0.30, 0.80),
    "wood":        ("3E1E16", .58, 0.0, 0.0, "wood",    0.35, 0.55),
    "jasmine":     ("F2ECE0", .74, 0.0, .02, None,      0.00, 1.00),
    "marigold":    ("DA7A1C", .72, 0.0, .01, None,      0.00, 1.00),
    "marigold_y":  ("DFB028", .72, 0.0, .01, None,      0.00, 1.00),
    "rose":        ("9E2438", .70, 0.0, 0.0, None,      0.00, 1.00),
    "leaf":        ("4C7630", .54, 0.0, 0.0, "leaf",    0.15, 1.00),
    "trunk":       ("6B4E34", .88, 0.0, 0.0, "wood",    0.55, 0.70),
    "flame":       ("FFB448", .40, 0.0, 5.0, None,      0.00, 1.00),
    "kolam":       ("FFFFFF", .86, 0.0, 0.0, "kolam",   0.00, 1.00),
}
MATS = {}
TEX_PATHS = {}
LOADED_IMAGES = {}


def _load_img(key, colorspace):
    path = TEX_PATHS.get(key)
    if not path:
        return None
    if key in LOADED_IMAGES:
        return LOADED_IMAGES[key]
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = colorspace
    img.pack()
    LOADED_IMAGES[key] = img
    return img


def make_materials():
    LOADED_IMAGES.clear()
    for name, (hexv, rough, metal, emit, tex, tint_mix, _uv) in PALETTE.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nodes = nt.nodes
        links = nt.links
        bsdf = nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        col_val = srgb(hexv)
        bsdf.inputs["Base Color"].default_value = col_val

        if emit:
            bsdf.inputs["Emission Color"].default_value = col_val
            bsdf.inputs["Emission Strength"].default_value = emit

        if tex == "kolam":
            img = _load_img("kolam_col", "sRGB")
            if img:
                t = nodes.new("ShaderNodeTexImage")
                t.image = img
                links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
                links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
            m.blend_method = "BLEND" if hasattr(m, "blend_method") else "BLEND"
            m.use_backface_culling = True
            MATS[name] = m
            continue

        if tex:
            col_img = _load_img(f"{tex}_col", "sRGB")
            nrm_img = _load_img(f"{tex}_nrm", "Non-Color")
            rgh_img = _load_img(f"{tex}_rgh", "Non-Color")

            if col_img and tint_mix < 0.99:
                t_col = nodes.new("ShaderNodeTexImage")
                t_col.image = col_img
                if tint_mix > 0.01:
                    mix = nodes.new("ShaderNodeMix")
                    mix.data_type = "RGBA"
                    mix.blend_type = "MIX"
                    mix.inputs["Factor"].default_value = tint_mix
                    mix.inputs["B"].default_value = col_val
                    links.new(t_col.outputs["Color"], mix.inputs["A"])
                    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
                else:
                    links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])

            if rgh_img:
                t_rgh = nodes.new("ShaderNodeTexImage")
                t_rgh.image = rgh_img
                links.new(t_rgh.outputs["Color"], bsdf.inputs["Roughness"])

            if nrm_img:
                t_nrm = nodes.new("ShaderNodeTexImage")
                t_nrm.image = nrm_img
                nrm_node = nodes.new("ShaderNodeNormalMap")
                nrm_node.inputs["Strength"].default_value = 0.75 if tex in ("stone", "floor") else 0.55
                links.new(t_nrm.outputs["Color"], nrm_node.inputs["Color"])
                links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

        m.use_backface_culling = True
        MATS[name] = m


class Mesh:
    def __init__(self):
        self.v, self.f, self.m, self.s, self.uvs = [], [], [], [], []

    def poly(self, pts, mat, smooth=False, face_uv=None):
        n = len(self.v)
        self.v += pts
        self.f.append(list(range(n, n + len(pts))))
        self.m.append(mat)
        self.s.append(smooth)
        self.uvs.append(face_uv)

    def box(self, x, y, z, sx, sy, sz, mat):
        """Centre x/z, bottom y."""
        x0, x1, y0, y1, z0, z1 = x - sx / 2, x + sx / 2, y, y + sy, z - sz / 2, z + sz / 2
        p = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for q in ((4, 5, 6, 7), (1, 0, 3, 2), (5, 1, 2, 6), (0, 4, 7, 3), (7, 6, 2, 3), (0, 1, 5, 4)):
            self.poly([p[i] for i in q], mat)

    def bevel_box(self, x, y, z, sx, sy, sz, mat, b=0.04):
        """Chamfered stone/wood block: catches realistic specular edge highlights."""
        b = min(b, sx * 0.22, sy * 0.22, sz * 0.22)
        if b <= 0.005:
            return self.box(x, y, z, sx, sy, sz, mat)
        # Build via 3 stacked sections (bottom chamfer, middle, top chamfer)
        ix, iz = sx - 2 * b, sz - 2 * b
        self.box(x, y, z, ix, b, iz, mat)
        self.box(x, y + b, z, sx, max(0.01, sy - 2 * b), sz, mat)
        self.box(x, y + sy - b, z, ix, b, iz, mat)

    def lathe(self, x, y, z, profile, mat, seg=12, smooth=True):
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
        """Smooth rounded 2-ring floral cluster (8-seg, 32 tris, smooth normals)."""
        t, b = (x, y + r * 0.95, z), (x, y - r * 0.95, z)
        seg = 8
        r_mid = r * 0.72
        y_off = r * 0.52
        top_ring = [(x + r_mid * math.cos(2 * math.pi * i / seg), y + y_off, z + r_mid * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
        bot_ring = [(x + r_mid * math.cos(2 * math.pi * i / seg), y - y_off, z + r_mid * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
        for i in range(seg):
            j = (i + 1) % seg
            self.poly([top_ring[i], top_ring[j], t], mat, True)
            self.poly([bot_ring[i], bot_ring[j], top_ring[j], top_ring[i]], mat, True)
            self.poly([bot_ring[j], bot_ring[i], b], mat, True)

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

        # Generate box-projected UVs (or explicit per-face UVs) for photorealistic texturing
        uv_layer = me.uv_layers.new(name="UVMap")
        uv_data = uv_layer.data
        verts = me.vertices
        for fi, poly in enumerate(me.polygons):
            mat_name = self.m[fi]
            scale = PALETTE[mat_name][6]
            custom_uv = self.uvs[fi]
            if custom_uv is not None:
                for li, loop_idx in enumerate(poly.loop_indices):
                    uv_data[loop_idx].uv = custom_uv[li]
                continue
            nrm = poly.normal
            ax, ay, az = abs(nrm.x), abs(nrm.y), abs(nrm.z)
            for loop_idx in poly.loop_indices:
                co = verts[me.loops[loop_idx].vertex_index].co
                if az >= ax and az >= ay:
                    u, v = co.x * scale, co.y * scale
                elif ax >= ay and ax >= az:
                    u, v = co.y * scale, co.z * scale
                else:
                    u, v = co.x * scale, co.z * scale
                uv_data[loop_idx].uv = (u, v)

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
    n = n or int(span / .115)
    for i in range(n + 1):
        t = i / n
        x = -span / 2 + span * t
        y = -sag * 4 * t * (1 - t)
        mat = "marigold" if (i // 4) % 3 == 0 else ("marigold_y" if (i // 4) % 3 == 1 else "jasmine")
        m.blob(x, y + random.uniform(-.018, .018), random.uniform(-.018, .018), .095, mat)
        if i % 6 == 3:
            m.blob(x, y - .11, 0, .07, "leaf")
    for end in (-span / 2, span / 2):
        for k in range(8):
            m.blob(end, -k * .135, 0, .085, "rose" if k % 3 == 2 else "jasmine")
    return m.data("garland")


def string_mesh(length):
    m = Mesh()
    for k in range(int(length / .11)):
        m.blob(0, -k * .11, 0, .055, "marigold" if k % 7 == 6 else "jasmine")
    m.blob(0, -length - .05, 0, .10, "rose")
    return m.data("string")


def lamp_mesh():
    """Traditional South Indian kuthuvilakku standing brass oil lamp."""
    m = Mesh()
    m.lathe(0, 0, 0, [
        (.40, 0), (.38, .04), (.32, .10), (.14, .18), (.08, .28),
        (.13, .46), (.065, .60), (.06, 1.02), (.13, 1.14), (.065, 1.28),
        (.32, 1.42), (.35, 1.50), (.11, 1.53), (.05, 1.72), (.12, 1.82),
        (.04, 1.90), (.01, 2.00)
    ], "brass", 20)
    for i in range(5):
        a = 2 * math.pi * i / 5
        x, z = .30 * math.cos(a), .30 * math.sin(a)
        m.lathe(x, 1.5, z, [(.022, 0), (.045, .055), (.028, .11), (.004, .19)], "flame", 10)
    return m.data("lamp")


def pillar_mesh():
    """Carved Dravidian granite pillar: adhishthana plinth, octagonal shaft, lotus capital & potika."""
    m = Mesh()
    # Stepped granite base (omam + padma)
    m.bevel_box(0, 0, 0, .88, .22, .88, "stone_dark", .03)
    m.bevel_box(0, .22, 0, .70, .72, .70, "stone", .025)
    m.bevel_box(0, .94, 0, .78, .10, .78, "stone_light", .02)
    # Lower octagonal shaft (kattu)
    m.lathe(0, 1.04, 0, [(.28, 0), (.25, 1.30)], "stone", 8, False)
    # Middle carved band (saduram)
    m.bevel_box(0, 2.34, 0, .64, .50, .64, "stone_light", .025)
    # Upper fluted shaft
    m.lathe(0, 2.84, 0, [(.24, 0), (.22, 1.15)], "stone", 16, True)
    # Upper square block & lotus capital (kalasa + idal + phalaka)
    m.bevel_box(0, 3.99, 0, .62, .40, .62, "stone_light", .025)
    m.lathe(0, 4.39, 0, [(.20, 0), (.35, .20), (.22, .36), (.44, .58)], "stone", 16, True)
    m.bevel_box(0, 4.97, 0, .88, .20, .88, "stone_dark", .025)
    # Corbelled bracket (potika)
    m.bevel_box(0, 5.17, 0, 1.32, .26, .52, "stone", .025)
    m.bevel_box(0, 5.43, 0, 1.78, .27, .56, "stone_light", .03)
    # Subtle brass/gold rosette medallions on saduram faces
    for y, face in ((.48, .36), (2.5, .33), (4.1, .32)):
        for z in (-face, face):
            m.lathe(0, y + .1, z, [(.08, 0), (.04, .03)], "brass", 10)
    return m.data("pillar")


def kalasam(m, x, y, z, s=1.0):
    m.lathe(x, y, z, [(r * s, h * s) for r, h in
                      [(.16, 0), (.10, .10), (.28, .34), (.22, .52), (.08, .60), (.15, .72),
                       (.05, .84), (.01, 1.12)]], "gold", 20)


def gopuram(m, z, base_y, width, depth, tiers, tier_h):
    """Stepped Dravidian superstructure with kuta/sala shrines, pilasters and kalasams."""
    y, w, d = base_y, width, depth
    accents = ["terracotta", "sage", "ochre", "maroon", "terracotta", "sage", "ochre"]
    for t in range(tiers):
        h = tier_h * (1 - t * .035)
        m.bevel_box(0, y, z, w, h * .16, d, "stone_dark", .03)
        m.bevel_box(0, y + h * .16, z, w * .9, h * .66, d * .82, "stone" if t % 2 else "stone_light", .02)
        m.bevel_box(0, y + h * .82, z, w * .99, h * .10, d * .98, "ivory", .02)
        m.bevel_box(0, y + h * .92, z, w * 1.03, h * .08, d * 1.03, accents[t % 7], .02)
        count = max(3, int(w / 1.25))
        for side in (1, -1):
            fz = z + side * d * .41
            for i in range(count):
                x = -w * .41 + w * .82 * i / (count - 1)
                if abs(x) < .6:
                    continue
                kw = min(.62, w * .74 / count)
                m.bevel_box(x, y + h * .16, fz + side * .08, kw, h * .36, .24, "ivory", .015)
                m.box(x, y + h * .20, fz + side * .21, kw * .45, h * .24, .04, accents[(t + i) % 7])
                m.vault(x, y + h * .52, fz + side * .10, kw * 1.15, .18, h * .2, accents[(t + 1) % 7], "gold", 8)
                m.lathe(x, y + h * .71, fz + side * .10, [(.05, 0), (.08, .06), (.01, .18)], "gold", 8)
            for i in range(count):  # pilasters between the shrines
                x = -w * .445 + w * .89 * i / (count - 1)
                m.bevel_box(x, y + h * .16, fz + side * .02, .11, h * .66, .11, "stone_dark", .015)
            m.bevel_box(0, y + h * .16, fz + side * .10, .95, h * .62, .22, "gold", .02)
            m.box(0, y + h * .18, fz + side * .20, .62, h * .52, .06, "wood")
            m.vault(0, y + h * .78, fz + side * .12, 1.15, .20, h * .22, "maroon", "gold", 10)
        y += h
        w *= .905
        d *= .9
    m.bevel_box(0, y, z, w * .94, .30, d, "stone_dark", .03)
    m.vault(0, y + .30, z, w * .98, d * .56, 1.5, "terracotta", "gold", 16)
    for i in range(7):
        x = -w * .45 + w * .9 * i / 6
        m.box(x, y + 1.78, z, .1, .1, .5, "gold")
    for i in range(5):
        kalasam(m, -w * .38 + w * .76 * i / 4, y + 1.76, z, .85)
    for side in (1, -1):
        m.lathe(0, y + .55, z + side * d * .5, [(.42, 0), (.50, .28), (.30, .62), (.02, .95)], "gold", 12)


def gateway(m, z, depth, half_open, open_h, outer):
    """Solid granite base storey (adhishthana + wall + kapota) with walk-through opening."""
    pw = outer - half_open
    for s in (-1, 1):
        x = s * (half_open + pw / 2)
        m.bevel_box(x, 0, z, pw, open_h, depth, "stone", .04)
        for face in (1, -1):
            fz = z + face * depth / 2
            m.bevel_box(x, 0, fz + face * .08, pw + .16, .35, .18, "stone_dark", .03)
            m.bevel_box(x, .35, fz + face * .05, pw + .06, .50, .12, "stone_light", .025)
            for k in (-.42, -.14, .14, .42):
                m.bevel_box(x + k * pw, .85, fz + face * .08, .24, open_h - 1.2, .16, "stone_light", .02)
                m.bevel_box(x + k * pw, open_h - .35, fz + face * .12, .46, .18, .24, "stone_dark", .02)
            # Carved devakoshta niche
            m.bevel_box(x, 1.6, fz + face * .07, pw * .17, 2.2, .14, "maroon", .02)
            m.box(x, 1.75, fz + face * .15, pw * .11, 1.8, .04, "wood")
            m.vault(x, 3.8, fz + face * .10, pw * .24, .14, .42, "terracotta", "gold", 10)
            # Carved door jamb
            m.bevel_box(s * (half_open + .16), 0, fz + face * .12, .30, open_h, .24, "gold", .025)
    m.bevel_box(0, open_h, z, outer * 2, .90, depth, "stone_light", .035)
    for face in (1, -1):
        fz = z + face * depth / 2
        m.bevel_box(0, open_h, fz + face * .14, half_open * 2 + .62, .26, .28, "gold", .02)
        m.bevel_box(0, open_h + .42, fz + face * .06, outer * 2, .20, .12, "maroon", .015)
        n = int(outer * 2 / .5)
        for i in range(n):
            m.bevel_box(-outer + .25 + i * (outer * 2 - .5) / (n - 1), open_h + .66, fz + face * .08, .18, .18, .16, "stone_dark", .015)
    m.bevel_box(0, open_h + .90, z, outer * 2 + .5, .22, depth + .5, "stone_dark", .03)
    m.bevel_box(0, open_h + 1.12, z, outer * 2 + .2, .20, depth + .2, "ivory", .025)


def door_leaf(side):
    """Carved teakwood door leaf with brass bosses; origin on the hinge."""
    m = Mesh()
    w, h, d = 1.98, 5.55, .16
    cx = -side * w / 2
    m.bevel_box(cx, .02, 0, w, h, d, "wood", .015)
    for row in range(5):
        y = .22 + row * 1.07
        m.bevel_box(cx, y, d / 2 + .02, w - .30, .88, .04, "maroon", .01)
        m.bevel_box(cx, y + .13, d / 2 + .05, w - .62, .62, .03, "wood", .01)
        for i in range(5):
            m.blob(cx - w * .38 + i * w * .19, y + .96, d / 2 + .03, .06, "brass")
        m.blob(cx, y + .44, d / 2 + .08, .12, "brass")
    m.bevel_box(cx - side * (w / 2 - .06), .02, d / 2 + .02, .08, h, .05, "brass", .01)
    m.lathe(cx - side * (w / 2 - .32), 2.62, d / 2 + .13, [(.02, 0), (.12, .10), (.02, .20)], "brass", 12)
    return m.data("door_left" if side < 0 else "door_right")


def toran(m, y, z, half):
    n = int(half * 2 / .22)
    for i in range(n + 1):
        x = -half + i * 2 * half / n
        m.poly([(x - .09, y, z), (x, y - .42 - .08 * (i % 2), z), (x + .09, y, z), (x, y + .06, z)],
               "leaf", False, [(0, 1), (0.5, 0), (1, 1), (0.5, 1)])
        m.blob(x, y + .07, z, .075, "marigold" if i % 2 else "jasmine")


def banana(m, x, z, s=1.0):
    m.lathe(x, 0, z, [(.17 * s, 0), (.12 * s, 2.4 * s), (.05 * s, 3.1 * s)], "trunk", 10)
    for i in range(8):
        a = 2 * math.pi * i / 8 + random.random() * .4
        ux, uz = math.cos(a), math.sin(a)
        px, pz = -uz, ux
        top = (2.5 + random.random() * .6) * s
        spine = [(0, top), (.7, top + .65), (1.45, top + .6), (2.05, top - .05)]
        widths = [.05, .34, .30, .01]
        pts = [((x + ux * r * s, y, z + uz * r * s), wd * s) for (r, y), wd in zip(spine, widths)]
        for k, ((p, a_w), (q, b_w)) in enumerate(zip(pts, pts[1:])):
            v0, v1 = k / 3.0, (k + 1) / 3.0
            quad = [(p[0] - px * a_w, p[1], p[2] - pz * a_w), (p[0] + px * a_w, p[1], p[2] + pz * a_w),
                    (q[0] + px * b_w, q[1], q[2] + pz * b_w), (q[0] - px * b_w, q[1], q[2] - pz * b_w)]
            uvs = [(0, v0), (1, v0), (1, v1), (0, v1)]
            m.poly(quad, "leaf", True, uvs)
            m.poly([(c[0], c[1] - .005, c[2]) for c in reversed(quad)], "leaf", True, list(reversed(uvs)))


def kolam(m, x, y, z, r):
    """Traditional rice-flour & turmeric kolam decal quad, flush with stone paving."""
    pts = [(x - r, y + .0015, z + r), (x + r, y + .0015, z + r),
           (x + r, y + .0015, z - r), (x - r, y + .0015, z - r)]
    m.poly(pts, "kolam", False, [(0, 0), (1, 0), (1, 1), (0, 1)])


def tiles(m, x0, x1, z0, z1, y, step):
    """Granite paving slab grid with recessed mortar joints."""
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
    # Subtle stepped stone threshold leading to the gate
    m.bevel_box(0, -.035, 4.1, 5.4, .05, 1.6, "stone_light", .015)
    gateway(m, 0, 6, 2.0, 5.6, 6.6)
    tiles(m, -2, 2, -3, 3.2, -.03, 1.0)
    gopuram(m, 0, 6.92, 12.6, 5.4, 7, 1.62)
    toran(m, 5.62, 3.36, 1.95)
    for s in (-1, 1):  # compound walls
        m.bevel_box(s * 15.6, 0, 0, 18, 3.4, 1.2, "stone", .03)
        m.bevel_box(s * 15.6, 3.4, 0, 18.2, .30, 1.6, "stone_dark", .03)
        for i in range(22):
            x = s * (7.2 + i * .8)
            m.bevel_box(x, 0, .65, .38, 3.2, .10, "ivory" if i % 2 else "maroon", .01)
            if i % 3 == 0:
                m.vault(x, 3.7, 0, .6, .5, .42, "terracotta", "gold", 8)
        banana(m, s * 3.7, 4.3, 1.15)
    kolam(m, 0, -.035, 8.2, 1.75)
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
        m.bevel_box(s * 5.35, 0, -18, .70, 6.3, 30, "stone", .03)
        m.bevel_box(s * 4.92, 0, -18, .18, .45, 30, "stone_dark", .02)
        m.box(s * 4.96, 4.9, -18, .10, .22, 30, "maroon")
        m.bevel_box(s * 2.7, 5.7, -18, .62, .42, 30, "stone_dark", .02)
        m.box(s * 2.37, 5.82, -18, .05, .14, 30, "gold")
        for k in range(8):
            z = -6.375 - k * 3.45
            if k < 7:
                m.bevel_box(s * 4.96, .90, z, .12, 3.1, 1.35, "maroon", .015)
                m.bevel_box(s * 4.88, 1.05, z, .06, 2.75, 1.05, "ivory", .01)
                m.bevel_box(s * 4.83, 1.90, z, .06, .90, .42, "gold", .01)
    m.box(0, 6.45, -18, 12, .40, 30, "stone_light")
    for k in range(17):
        z = -3.4 - k * 1.82
        m.bevel_box(0, 6.12, z, 10, .34, .34, "stone", .02)
        if k < 16:
            m.lathe(0, 6.34, z - .91, [(.04, 0), (.45, .06), (.50, .11)], "gold" if k % 2 else "terracotta", 14)

    # exit gate, z -33 .. -36
    gateway(m, -34.5, 3, 2.15, 5.6, 6.6)
    tiles(m, -2.15, 2.15, -36, -33, -.03, 1.0)
    gopuram(m, -34.5, 6.92, 10.4, 2.9, 4, 1.4)
    for s in (-1, 1):  # exit doors, resting open against the passage walls
        m.bevel_box(s * 2.08, .02, -34.5, .10, 5.5, 2.0, "wood", .01)
        for r in range(5):
            m.box(s * 2.02, .3 + r * 1.06, -34.5, .03, .78, 1.6, "maroon")
    toran(m, 5.62, -36.18, 2.1)

    # courtyard, z -36 .. -68
    tiles(m, -14, 14, -66, -36, -.02, 2.0)
    for s in (-1, 1):
        m.bevel_box(s * 14.5, 0, -51, 1.0, 3.6, 31, "stone", .03)
        m.bevel_box(s * 14.5, 3.6, -51, 1.4, .30, 31, "stone_dark", .03)
        for i in range(18):
            m.bevel_box(s * 13.96, 0, -37.5 - i * 1.65, .10, 3.4, .70, "ivory" if i % 2 else "maroon", .01)
    m.bevel_box(0, 0, -67, 30, 4.2, 1.0, "stone", .03)
    m.bevel_box(0, 4.2, -67, 30.4, .30, 1.4, "stone_dark", .03)
    for i in range(34):
        m.bevel_box(-13.6 + i * .825, 0, -66.44, .38, 4.0, .10, "ivory" if i % 2 else "maroon", .01)
    for x in (-9.5, 9.5):
        for z in (-45, -57, -63):
            banana(m, x + random.uniform(-.6, .6), z, 1.35)
    kolam(m, 0, -.02, -43.6, 1.65)

    # mandap, centred at z -52
    cz = -52
    m.bevel_box(0, 0, cz, 9.0, .25, 8.0, "stone_dark", .03)
    m.bevel_box(0, .25, cz, 8.4, .25, 7.4, "ivory", .025)
    m.bevel_box(0, .50, cz, 7.8, .20, 6.8, "maroon", .02)
    m.bevel_box(0, .70, cz, 7.4, .04, 6.4, "stone_light", .01)
    for i in range(3):
        m.bevel_box(0, 0, cz + 4.9 - i * .32, 3.0, .24 * (i + 1) - .02, .32, "stone_light", .02)
    posts = [(x, z) for x in (-3.15, 3.15) for z in (cz + 2.65, cz - 2.65)]
    for x, z in posts:
        m.bevel_box(x, .72, z, .66, .50, .66, "gold", .02)
        m.lathe(x, 1.22, z, [(.20, 0), (.18, 3.9), (.32, 4.15), (.20, 4.30), (.36, 4.55)], "maroon", 16)
        for y in (1.5, 2.9, 4.3):
            m.lathe(x, y, z, [(.22, 0), (.27, .09), (.22, .18)], "brass", 16)
        banana(m, x * 1.27, z + (.55 if z > cz else -.55), .92)
    m.bevel_box(0, 5.77, cz, 7.5, .35, 6.5, "gold", .025)
    m.bevel_box(0, 6.12, cz, 8.0, .22, 7.0, "ivory", .025)
    w, d, y = 7.4, 6.4, 6.34
    for t, col in enumerate(["maroon", "terracotta", "maroon"]):
        m.bevel_box(0, y, cz, w, .38, d, col, .02)
        m.bevel_box(0, y + .38, cz, w * 1.05, .12, d * 1.05, "gold", .015)
        y += .5
        w *= .72
        d *= .72
    m.lathe(0, y, cz, [(1.15, 0), (1.25, .30), (.85, .75), (.25, 1.0)], "terracotta", 12, False)
    kalasam(m, 0, y + .98, cz, 1.2)
    for x, z in posts:
        kalasam(m, x * 1.1, 6.84, cz + (z - cz) * 1.1, .75)
    # backdrop screen
    m.bevel_box(0, .72, cz - 3.0, 4.6, 3.7, .12, "maroon", .015)
    m.bevel_box(0, 4.42, cz - 3.0, 4.9, .16, .20, "gold", .02)
    for i in range(9):
        for k in range(6):
            m.blob(-2.0 + i * .5, 1.35 + k * .56, cz - 2.9, .05, "gold")
    # homa kundam and wedding seat
    for i, s_ in enumerate((1.3, 1.05, .8)):
        m.bevel_box(0, .74 + i * .14, cz + .8, s_, .14, s_, "terracotta" if i % 2 == 0 else "ivory", .015)
    for dx, dz, h in [(0, 0, .6), (.14, .1, .38), (-.15, -.08, .42), (.05, -.16, .3)]:
        m.lathe(dx, 1.16, cz + .8 + dz, [(.04, 0), (.13, h * .3), (.005, h)], "flame", 8)
    m.bevel_box(0, .74, cz - 1.3, 2.9, .45, 1.0, "wood", .02)
    m.bevel_box(0, 1.19, cz - 1.3, 2.7, .18, .86, "maroon", .02)
    m.bevel_box(0, 1.19, cz - 1.85, 3.0, 1.35, .18, "gold", .02)
    m.bevel_box(0, 1.35, cz - 1.74, 2.65, 1.0, .06, "maroon", .01)
    for x in (-1.9, 1.9):
        for z in (cz + 1.9, cz + 2.5):
            m.lathe(x, .74, z, [(.14, 0), (.30, .20), (.24, .42), (.12, .50), (.16, .56)], "brass", 16)
            m.lathe(x, 1.3, z, [(.13, 0), (.17, .14), (.05, .34)], "leaf", 10)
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
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, name + ".blend"), compress=True)
    tris = sum(sum(len(p.vertices) - 2 for p in me.polygons) for me in bpy.data.meshes)
    print(f"EXPORTED {name}: {os.path.getsize(path) / 1024:.0f} KiB, unique tris {tris}, objects {len(bpy.data.objects)}")


bpy.ops.wm.read_factory_settings(use_empty=True)
TEX_PATHS = textures.generate_all(TEX_DIR)
export("entrance", build_entrance)
export("interior", build_interior)
