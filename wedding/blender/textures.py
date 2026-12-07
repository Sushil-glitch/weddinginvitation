"""Procedural seamless PBR texture generator using NumPy + Blender bpy.data.images.

Generates tileable BaseColor, Normal, and Roughness maps for:
- granite (stone, stone_light, stone_dark)
- floor (granite courtyard/corridor slabs with mortar joints)
- wood (aged South Indian teak)
- brass (hammered/brushed temple brass & antique gold)
- plaster (lime-plaster / terracotta stucco)
- leaf (veined banana leaf)
- kolam (traditional South Indian lotus/pulli kolam)
"""
import os
import numpy as np
import bpy


def _fbm(size, octaves=(4, 8, 16, 32), weights=(0.5, 0.25, 0.15, 0.10), seed=42):
    """Tileable multi-octave value noise in [0, 1] via periodic grid interpolation."""
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    for freq, w in zip(octaves, weights):
        grid = rng.random((freq, freq), dtype=np.float32)
        gx = (xx / size) * freq
        gy = (yy / size) * freq
        x0 = np.floor(gx).astype(np.int32) % freq
        y0 = np.floor(gy).astype(np.int32) % freq
        x1 = (x0 + 1) % freq
        y1 = (y0 + 1) % freq
        fx = gx - np.floor(gx)
        fy = gy - np.floor(gy)
        # Quintic smoothstep
        ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
        uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
        v00 = grid[y0, x0]
        v10 = grid[y0, x1]
        v01 = grid[y1, x0]
        v11 = grid[y1, x1]
        vx0 = v00 * (1 - ux) + v10 * ux
        vx1 = v01 * (1 - ux) + v11 * ux
        out += w * (vx0 * (1 - uy) + vx1 * uy)
    out = (out - out.min()) / max(1e-6, (out.max() - out.min()))
    return out


def _height_to_normal(height, strength=2.5):
    """Convert a tileable [0, 1] heightmap to an RGB tangent-space normal map [0, 1]."""
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -dx * strength
    ny = dy * strength  # OpenGL (+Y up)
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def _save_img(name, arr_rgb, out_dir, colorspace="sRGB", ext="png"):
    """Save a float32 [0,1] HxWx3 or HxWx4 array via Blender image API and return path."""
    h, w, c = arr_rgb.shape
    path = os.path.join(out_dir, f"{name}.{ext}")
    img = bpy.data.images.new(name, width=w, height=h, alpha=(c == 4))
    # Blender expects bottom-to-top flat RGBA float buffer
    flipped = np.flipud(arr_rgb)
    if c == 3:
        rgba = np.concatenate([flipped, np.ones((h, w, 1), dtype=np.float32)], axis=-1)
    else:
        rgba = flipped
    img.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    img.colorspace_settings.name = colorspace
    img.filepath_raw = path
    img.file_format = "JPEG" if ext == "jpg" else "PNG"
    img.save()
    bpy.data.images.remove(img)
    return path


def _stone_block_mask(size, rows=4, cols=2):
    """Ashlar stone mortar joint mask: 0 in joints, 1 on stone face."""
    yy, xx = np.mgrid[0:size, 0:size]
    row_h = size / rows
    col_w = size / cols
    r_idx = np.floor(yy / row_h).astype(np.int32)
    x_shift = xx + (r_idx % 2) * (col_w * 0.5)
    dy = np.minimum(yy % row_h, row_h - (yy % row_h))
    dx = np.minimum(x_shift % col_w, col_w - (x_shift % col_w))
    d = np.minimum(dx, dy)
    joint = np.clip((d - 2.0) / 4.5, 0.0, 1.0)
    return joint


def generate_all(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    S = 512
    rng = np.random.default_rng(101)
    paths = {}

    # 1. Granite / Sandstone (use CC0 Poly Haven sandstone_blocks_05 if present, else procedural)
    cc0_dir = os.path.join(out_dir, "cc0")
    if os.path.exists(os.path.join(cc0_dir, "sandstone_blocks_05_col.jpg")):
        paths["stone_col"] = os.path.join(cc0_dir, "sandstone_blocks_05_col.jpg")
        paths["stone_nrm"] = os.path.join(cc0_dir, "sandstone_blocks_05_nrm.jpg")
        paths["stone_rgh"] = os.path.join(cc0_dir, "sandstone_blocks_05_rgh.jpg")
    else:
        n1 = _fbm(S, (4, 8, 16, 32, 64), (0.35, 0.25, 0.2, 0.12, 0.08), seed=11)
        speckle = rng.normal(0.0, 0.06, (S, S)).astype(np.float32)
        joints = _stone_block_mask(S, rows=4, cols=2)
        h_stone = np.clip(n1 * 0.65 + speckle * 0.25 + joints * 0.35, 0.0, 1.0)
        base = np.zeros((S, S, 3), dtype=np.float32)
        base[..., 0] = 0.78 + 0.14 * n1 + speckle * 0.3 - (1 - joints) * 0.18
        base[..., 1] = 0.64 + 0.13 * n1 + speckle * 0.28 - (1 - joints) * 0.16
        base[..., 2] = 0.48 + 0.11 * n1 + speckle * 0.24 - (1 - joints) * 0.14
        paths["stone_col"] = _save_img("stone_col", np.clip(base, 0, 1), out_dir, "sRGB", "jpg")
        paths["stone_nrm"] = _save_img("stone_nrm", _height_to_normal(h_stone, 3.2), out_dir, "Non-Color", "png")
        rough_stone = np.clip(0.76 + 0.16 * (1 - n1) + (1 - joints) * 0.14, 0.55, 0.98)
        paths["stone_rgh"] = _save_img("stone_rgh", np.repeat(rough_stone[..., None], 3, axis=-1), out_dir, "Non-Color", "jpg")

    # 2. Courtyard & Corridor Floor Slabs
    nf = _fbm(S, (4, 8, 16, 32, 64), (0.35, 0.25, 0.2, 0.12, 0.08), seed=22)
    f_joints = _stone_block_mask(S, rows=2, cols=2)
    h_floor = np.clip(nf * 0.5 + f_joints * 0.5, 0.0, 1.0)
    f_col = np.zeros((S, S, 3), dtype=np.float32)
    f_col[..., 0] = 0.69 + 0.14 * nf - (1 - f_joints) * 0.22
    f_col[..., 1] = 0.57 + 0.12 * nf - (1 - f_joints) * 0.20
    f_col[..., 2] = 0.43 + 0.10 * nf - (1 - f_joints) * 0.16
    paths["floor_col"] = _save_img("floor_col", np.clip(f_col, 0, 1), out_dir, "sRGB", "jpg")
    paths["floor_nrm"] = _save_img("floor_nrm", _height_to_normal(h_floor, 3.6), out_dir, "Non-Color", "png")
    rough_floor = np.clip(0.62 + 0.22 * (1 - nf) + (1 - f_joints) * 0.22, 0.45, 0.98)
    paths["floor_rgh"] = _save_img("floor_rgh", np.repeat(rough_floor[..., None], 3, axis=-1), out_dir, "Non-Color", "jpg")

    # 3. Aged Teak Wood (use CC0 Poly Haven wood_table_001 if present, else procedural)
    if os.path.exists(os.path.join(cc0_dir, "wood_table_001_col.jpg")):
        paths["wood_col"] = os.path.join(cc0_dir, "wood_table_001_col.jpg")
        paths["wood_nrm"] = os.path.join(cc0_dir, "wood_table_001_nrm.jpg")
        paths["wood_rgh"] = os.path.join(cc0_dir, "wood_table_001_rgh.jpg")
    else:
        nw = _fbm(S, (4, 8, 16, 32), (0.4, 0.3, 0.2, 0.1), seed=33)
        yy, xx = np.mgrid[0:S, 0:S]
        grain = 0.5 + 0.5 * np.sin((xx / S * 22.0 + nw * 4.5) * np.pi * 2.0)
        fine = _fbm(S, (16, 32, 64), (0.5, 0.3, 0.2), seed=34)
        h_wood = np.clip(grain * 0.65 + fine * 0.35, 0.0, 1.0)
        w_col = np.zeros((S, S, 3), dtype=np.float32)
        w_col[..., 0] = 0.24 + 0.12 * h_wood
        w_col[..., 1] = 0.11 + 0.07 * h_wood
        w_col[..., 2] = 0.07 + 0.04 * h_wood
        paths["wood_col"] = _save_img("wood_col", np.clip(w_col, 0, 1), out_dir, "sRGB", "jpg")
        paths["wood_nrm"] = _save_img("wood_nrm", _height_to_normal(h_wood, 2.2), out_dir, "Non-Color", "png")
        rough_wood = np.clip(0.45 + 0.20 * (1 - h_wood), 0.35, 0.72)
        paths["wood_rgh"] = _save_img("wood_rgh", np.repeat(rough_wood[..., None], 3, axis=-1), out_dir, "Non-Color", "jpg")

    # 4. Hammered / Brushed Brass & Antique Gold
    nb = _fbm(S, (8, 16, 32, 64), (0.35, 0.3, 0.2, 0.15), seed=44)
    b_col = np.zeros((S, S, 3), dtype=np.float32)
    b_col[..., 0] = 0.78 + 0.12 * nb
    b_col[..., 1] = 0.58 + 0.10 * nb
    b_col[..., 2] = 0.24 + 0.06 * nb
    paths["brass_col"] = _save_img("brass_col", np.clip(b_col, 0, 1), out_dir, "sRGB", "jpg")
    paths["brass_nrm"] = _save_img("brass_nrm", _height_to_normal(nb, 1.4), out_dir, "Non-Color", "png")
    rough_brass = np.clip(0.28 + 0.18 * (1 - nb), 0.22, 0.55)
    paths["brass_rgh"] = _save_img("brass_rgh", np.repeat(rough_brass[..., None], 3, axis=-1), out_dir, "Non-Color", "jpg")

    # 5. Lime Plaster / Stucco micro-detail (shared normal + roughness for painted gopuram tiers)
    np_ = _fbm(S, (8, 16, 32, 64), (0.35, 0.25, 0.25, 0.15), seed=55)
    paths["plaster_nrm"] = _save_img("plaster_nrm", _height_to_normal(np_, 1.8), out_dir, "Non-Color", "png")
    rough_plaster = np.clip(0.72 + 0.16 * (1 - np_), 0.60, 0.92)
    paths["plaster_rgh"] = _save_img("plaster_rgh", np.repeat(rough_plaster[..., None], 3, axis=-1), out_dir, "Non-Color", "jpg")

    # 6. Banana Leaf (midrib + lateral veins)
    u = np.linspace(-1, 1, S, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, S, dtype=np.float32)[:, None]
    veins = 0.5 + 0.5 * np.sin((v * 28.0 - np.abs(u) * 5.0) * np.pi * 2.0)
    midrib = np.exp(-((u * 14.0) ** 2))
    h_leaf = np.clip(veins * 0.45 + midrib * 0.55, 0.0, 1.0)
    l_col = np.zeros((S, S, 3), dtype=np.float32)
    l_col[..., 0] = 0.18 + 0.16 * midrib + 0.06 * veins
    l_col[..., 1] = 0.34 + 0.18 * midrib + 0.08 * veins
    l_col[..., 2] = 0.10 + 0.08 * midrib + 0.03 * veins
    paths["leaf_col"] = _save_img("leaf_col", np.clip(l_col, 0, 1), out_dir, "sRGB", "jpg")
    paths["leaf_nrm"] = _save_img("leaf_nrm", _height_to_normal(h_leaf, 2.0), out_dir, "Non-Color", "png")

    # 7. Traditional South Indian Kolam (1024x1024 RGBA)
    K = 512
    ky, kx = np.mgrid[0:K, 0:K]
    cx, cy = (kx - K / 2) / (K / 2), (ky - K / 2) / (K / 2)
    r = np.sqrt(cx * cx + cy * cy)
    theta = np.arctan2(cy, cx)
    # Concentric lotus petals + scalloped rings
    ring1 = np.exp(-((r - (0.78 + 0.08 * np.cos(12 * theta))) * 28) ** 2)
    ring2 = np.exp(-((r - (0.54 + 0.07 * np.cos(8 * theta))) * 30) ** 2)
    ring3 = np.exp(-((r - (0.30 + 0.05 * np.cos(8 * theta + np.pi / 8))) * 34) ** 2)
    center = np.exp(-(r * 11) ** 2)
    dots = np.exp(-((r - 0.66) * 32) ** 2) * (np.cos(16 * theta) > 0.72).astype(np.float32)
    rice = np.clip(ring1 + ring3 + center + dots, 0, 1)
    turmeric = np.clip(ring2, 0, 1)
    alpha = np.clip(rice + turmeric, 0, 1)
    k_rgba = np.zeros((K, K, 4), dtype=np.float32)
    k_rgba[..., 0] = 0.96 * rice + 0.88 * turmeric * (1 - rice)
    k_rgba[..., 1] = 0.93 * rice + 0.56 * turmeric * (1 - rice)
    k_rgba[..., 2] = 0.86 * rice + 0.14 * turmeric * (1 - rice)
    k_rgba[..., 3] = alpha
    paths["kolam_col"] = _save_img("kolam_col", k_rgba, out_dir, "sRGB", "png")

    return paths
