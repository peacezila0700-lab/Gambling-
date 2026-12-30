"""
Generates 12 high-craft mobile-friendly PBR world textures, TRUE alpha-cutout foliage atlases,
weathered Bangkok red-white curbs, and soft radial contact shadows using Blender 4.0.2 + numpy
blended with real Poly Haven photo scans already in public/assets/textures/.

Run: blender --background --python scripts/blender/gen_world_textures.py
"""

import math
import os
import random
import numpy as np
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_TEX = os.path.join(ROOT, "public", "assets", "textures")
OUT_DIR = os.path.join(SRC_TEX, "world")
os.makedirs(OUT_DIR, exist_ok=True)


def _save_rgba(arr, filename, fmt="PNG", quality=88):
    """arr: float32 (H, W, 4) in [0..1], row 0 = bottom (Blender convention)."""
    h, w, _ = arr.shape
    img = bpy.data.images.new(name=f"tmp_{filename}", width=w, height=h, alpha=(fmt == "PNG"))
    img.colorspace_settings.name = "sRGB" if "nor" not in filename and "rough" not in filename else "Non-Color"
    clipped = np.clip(arr, 0.0, 1.0).astype(np.float32)
    img.pixels.foreach_set(clipped.ravel())
    out_path = os.path.join(OUT_DIR, filename)
    img.filepath_raw = out_path
    img.file_format = fmt
    if fmt == "JPEG":
        bpy.context.scene.render.image_settings.quality = quality
    img.save()
    bpy.data.images.remove(img)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[TEX] {filename.ljust(34)} {w}x{h}  ({kb:5.1f} KB)")


def _load_resized(filename, target_w, target_h):
    p = os.path.join(SRC_TEX, filename)
    img = bpy.data.images.load(p, check_existing=False)
    img.scale(target_w, target_h)
    buf = np.empty(target_w * target_h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    return buf.reshape((target_h, target_w, 4))


def _fbm(h, w, seed=1, octaves=4):
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    tot = 0.0
    for o in range(octaves):
        gh = max(2, 4 * (2 ** o))
        gw = max(2, 4 * (2 ** o))
        grid = rng.random((gh, gw), dtype=np.float32)
        # Smooth bilinear upsample with tile wrapping
        ys = np.linspace(0, gh, h, endpoint=False)
        xs = np.linspace(0, gw, w, endpoint=False)
        y0 = np.floor(ys).astype(int) % gh
        y1 = (y0 + 1) % gh
        x0 = np.floor(xs).astype(int) % gw
        x1 = (x0 + 1) % gw
        fy = (ys - np.floor(ys)).astype(np.float32)[:, None]
        fx = (xs - np.floor(xs)).astype(np.float32)[None, :]
        sy = fy * fy * (3 - 2 * fy)
        sx = fx * fx * (3 - 2 * fx)
        v00 = grid[np.ix_(y0, x0)]
        v10 = grid[np.ix_(y0, x1)]
        v01 = grid[np.ix_(y1, x0)]
        v11 = grid[np.ix_(y1, x1)]
        layer = (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy
        acc += layer * amp
        tot += amp
        amp *= 0.5
    return acc / max(1e-6, tot)


def gen_concrete_wall_pbr():
    """Photo-blended architectural precast concrete / stucco with subtle panel seams & tropical rain streaks."""
    W = H = 512
    diff = _load_resized("concrete_diff.jpg", W, H)
    nor = _load_resized("concrete_nor.jpg", W, H)
    rough = _load_resized("concrete_rough.jpg", W, H)

    # Neutralize slightly so building material tint multiplies cleanly without turning muddy
    lum = diff[:, :, 0:1] * 0.299 + diff[:, :, 1:2] * 0.587 + diff[:, :, 2:3] * 0.114
    base = np.clip(0.84 + (diff[:, :, :3] - 0.5) * 0.34 + (lum - np.mean(lum)) * 0.42, 0.55, 1.0)

    # Precast architectural panel seams (4 vertical x 4 horizontal)
    ys = np.arange(H)[:, None]
    xs = np.arange(W)[None, :]
    seam_h = (ys % 128) < 3
    seam_v = (xs % 128) < 3
    seam = (seam_h | seam_v).astype(np.float32)

    # Subtle vertical rain grime drifting down beneath horizontal seams
    n_streak = _fbm(H, W, seed=19, octaves=4)
    n_horiz = _fbm(H, W, seed=31, octaves=3)
    dist_below_seam = (128 - (ys % 128)).astype(np.float32) / 128.0
    rain_mask = np.clip((dist_below_seam ** 3.2) * (0.35 + n_streak * 0.9), 0.0, 1.0)
    # Slight panel-to-panel tonal shift (kills flat repetition!)
    panel_id = (ys // 128) * 4 + (xs // 128)
    rng_p = np.random.default_rng(7)
    p_lut = rng_p.uniform(0.93, 1.04, 16).astype(np.float32)
    panel_tint = p_lut[panel_id][:, :, None]

    # Combine
    out_rgb = base * panel_tint
    out_rgb *= (1.0 - rain_mask[:, :, None] * 0.14)
    out_rgb *= (1.0 - seam[:, :, None] * 0.28)
    # Subtle micro-weathering blotches
    out_rgb *= (0.94 + n_horiz[:, :, None] * 0.10)

    # Enhance normal map grooves at panel seams
    out_nor = nor[:, :, :3].copy()
    seam_dx = np.where((xs % 128) == 1, -0.35, np.where((xs % 128) == 2, 0.35, 0.0))
    seam_dy = np.where((ys % 128) == 1, -0.35, np.where((ys % 128) == 2, 0.35, 0.0))
    out_nor[:, :, 0] = np.clip(out_nor[:, :, 0] + seam_dx, 0.0, 1.0)
    out_nor[:, :, 1] = np.clip(out_nor[:, :, 1] + seam_dy, 0.0, 1.0)

    out_rough = np.clip(rough[:, :, :3] * 0.9 + 0.12 - rain_mask[:, :, None] * 0.12 + seam[:, :, None] * 0.15, 0.35, 0.98)

    ones = np.ones((H, W, 1), dtype=np.float32)
    _save_rgba(np.concatenate([out_rgb, ones], axis=2), "bkk_concrete_wall_diff.jpg", "JPEG", 86)
    _save_rgba(np.concatenate([out_nor, ones], axis=2), "bkk_concrete_wall_nor.jpg", "JPEG", 85)
    _save_rgba(np.concatenate([out_rough, ones], axis=2), "bkk_concrete_wall_rough.jpg", "JPEG", 82)


def gen_glass_curtain_pbr():
    """Realistic Bangkok architectural curtain-wall glazing atlas with mullions, blinds & sky reflection variation."""
    W = H = 512
    rng = np.random.default_rng(104)
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    rough = np.full((H, W, 3), 0.12, dtype=np.float32)

    cols, rows = 8, 8
    cw, ch = W // cols, H // rows
    for r in range(rows):
        for c in range(cols):
            y0, y1 = r * ch, (r + 1) * ch
            x0, x1 = c * cw, (c + 1) * cw
            tone = rng.random()
            # Deep reflective slate-blue architectural glass base
            yy = np.linspace(0.0, 1.0, ch, dtype=np.float32)[:, None]
            sky_grad = np.zeros((ch, cw, 3), dtype=np.float32)
            # Subtle sky-to-horizon interior/exterior gradient per pane
            if tone > 0.80:
                # Subtle warm interior glow behind glass
                top = np.array([0.28, 0.34, 0.40])
                bot = np.array([0.52, 0.46, 0.36])
            elif tone > 0.35:
                top = np.array([0.14, 0.25, 0.38])
                bot = np.array([0.22, 0.36, 0.50])
            else:
                top = np.array([0.09, 0.17, 0.27])
                bot = np.array([0.16, 0.26, 0.38])
            sky_grad = np.broadcast_to(
                top[None, None, :] * (1 - yy[:, :, None]) + bot[None, None, :] * yy[:, :, None],
                (ch, cw, 3),
            ).copy()

            # Subtle Venetian blind strip near top of some panes
            if 0.25 < tone < 0.72:
                blind_h = int(ch * rng.uniform(0.22, 0.48))
                slats = (0.5 + 0.5 * np.sin(np.arange(blind_h) * 1.9)).astype(np.float32)[:, None, None]
                sky_grad[ch - blind_h:, :, :] = sky_grad[ch - blind_h:, :, :] * 0.65 + (0.28 + slats * 0.16) * 0.35

            # Slight diagonal specular sheen per pane
            xx = np.linspace(0.0, 1.0, cw, dtype=np.float32)[None, :]
            sheen = np.clip(1.0 - np.abs((xx * 0.7 + yy * 0.5) - rng.uniform(0.3, 0.8)) * 3.8, 0.0, 1.0)
            sky_grad += sheen[:, :, None] * np.array([0.08, 0.11, 0.15])

            rgb[y0:y1, x0:x1] = np.clip(sky_grad, 0.0, 1.0)
            rough[y0:y1, x0:x1] = 0.08 + rng.random() * 0.08

            # Crisp dark anodized aluminum mullion frame & floor spandrel
            rgb[y0:y0 + 10, x0:x1] = np.array([0.12, 0.14, 0.18])
            rgb[y1 - 3:y1, x0:x1] = np.array([0.09, 0.11, 0.14])
            rgb[y0:y1, x0:x0 + 3] = np.array([0.10, 0.12, 0.16])
            rgb[y0:y1, x1 - 3:x1] = np.array([0.10, 0.12, 0.16])
            rough[y0:y0 + 10, x0:x1] = 0.45
            rough[y1 - 3:y1, x0:x1] = 0.45
            rough[y0:y1, x0:x0 + 3] = 0.45
            rough[y0:y1, x1 - 3:x1] = 0.45

    ones = np.ones((H, W, 1), dtype=np.float32)
    _save_rgba(np.concatenate([rgb, ones], axis=2), "bkk_glass_curtain_diff.jpg", "JPEG", 88)
    _save_rgba(np.concatenate([rough, ones], axis=2), "bkk_glass_curtain_rough.jpg", "JPEG", 82)


def gen_bark_pbr():
    """Naturalistic furrowed tropical Chamchuri bark diffuse + normal."""
    W = H = 512
    n_ridge = _fbm(H, W, seed=55, octaves=4)
    n_fine = _fbm(H, W, seed=71, octaves=5)
    xs = np.linspace(0, 1, W, endpoint=False)[None, :]
    ys = np.linspace(0, 1, H, endpoint=False)[:, None]
    # Vertical bark furrows warped by noise
    furrow = np.sin((xs * 36.0 + n_ridge * 3.8 + np.sin(ys * math.tau * 2.0) * 0.35) * math.tau)
    height = np.clip(0.5 + furrow * 0.30 + (n_fine - 0.5) * 0.38, 0.0, 1.0)

    # Rich dark brown-grey bark with subtle mossy lichen flecks
    dark = np.array([0.14, 0.11, 0.085], dtype=np.float32)
    mid = np.array([0.28, 0.22, 0.165], dtype=np.float32)
    moss = np.array([0.19, 0.24, 0.15], dtype=np.float32)
    rgb = dark[None, None, :] * (1.0 - height[:, :, None]) + mid[None, None, :] * height[:, :, None]
    moss_mask = np.clip((n_ridge - 0.66) * 3.2, 0.0, 0.45)[:, :, None]
    rgb = rgb * (1.0 - moss_mask) + moss[None, None, :] * moss_mask

    # Derive crisp tangent-space normal map from heightfield
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 2.4
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 1.8
    nz = np.ones_like(gx)
    norm_len = np.sqrt(gx * gx + gy * gy + nz * nz)
    nor = np.stack([0.5 - (gx / norm_len) * 0.5, 0.5 - (gy / norm_len) * 0.5, 0.5 + (nz / norm_len) * 0.5], axis=2)

    ones = np.ones((H, W, 1), dtype=np.float32)
    _save_rgba(np.concatenate([rgb, ones], axis=2), "tree_bark_diff.jpg", "JPEG", 86)
    _save_rgba(np.concatenate([nor, ones], axis=2), "tree_bark_nor.jpg", "JPEG", 84)


def _draw_leaf(canvas_rgb, canvas_a, cx, cy, angle, length, width, col_base, col_tip):
    """Rasterizes one organic pointed tropical leaflet onto float32 RGBA buffers with clean edge color."""
    H, W = canvas_a.shape
    rad = int(max(length, width) * 1.15) + 2
    x0 = max(0, int(cx) - rad)
    x1 = min(W, int(cx) + rad + 1)
    y0 = max(0, int(cy) - rad)
    y1 = min(H, int(cy) + rad + 1)
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dx = xx - cx
    dy = yy - cy
    ca, sa = math.cos(-angle), math.sin(-angle)
    lx = dx * ca - dy * sa
    ly = dx * sa + dy * ca
    # t = 0 at petiole base -> 1 at leaf tip
    t = (lx / max(1.0, length)) + 0.5
    in_len = (t >= 0.0) & (t <= 1.0)
    # Teardrop/almond leaf profile width
    profile = np.sin(np.clip(t, 0.0, 1.0) * math.pi) ** 0.78 * (1.0 - 0.18 * np.clip(t, 0.0, 1.0))
    half_w = profile * (width * 0.5)
    dist = np.abs(ly)
    inside = in_len & (dist <= half_w)
    if not np.any(inside):
        return
    # Soft anti-aliased edge inside alpha
    aa = np.clip((half_w - dist) * 0.85, 0.0, 1.0) * in_len.astype(np.float32)
    # Subtle midrib highlight & base-to-tip color gradient
    rib = np.exp(-((dist / np.maximum(0.8, half_w * 0.22)) ** 2)) * 0.12
    tc = np.clip(t, 0.0, 1.0)[:, :, None]
    col = col_base[None, None, :] * (1.0 - tc) + col_tip[None, None, :] * tc + rib[:, :, None]
    # Darken slightly near base for lush clustered depth
    col *= (0.86 + tc * 0.18)

    mask = aa > canvas_a[y0:y1, x0:x1]
    canvas_rgb[y0:y1, x0:x1] = np.where(mask[:, :, None], np.clip(col, 0.0, 1.0), canvas_rgb[y0:y1, x0:x1])
    canvas_a[y0:y1, x0:x1] = np.maximum(canvas_a[y0:y1, x0:x1], aa)


def _draw_twig(canvas_rgb, canvas_a, x0, y0, x1, y1, radius, col):
    H, W = canvas_a.shape
    minx = max(0, int(min(x0, x1) - radius - 2))
    maxx = min(W, int(max(x0, x1) + radius + 3))
    miny = max(0, int(min(y0, y1) - radius - 2))
    maxy = min(H, int(max(y0, y1) + radius + 3))
    yy, xx = np.mgrid[miny:maxy, minx:maxx]
    vx, vy = x1 - x0, y1 - y0
    l2 = max(1e-4, vx * vx + vy * vy)
    t = np.clip(((xx - x0) * vx + (yy - y0) * vy) / l2, 0.0, 1.0)
    d = np.hypot(xx - (x0 + t * vx), yy - (y0 + t * vy))
    aa = np.clip(radius - d + 0.6, 0.0, 1.0)
    m = aa > canvas_a[miny:maxy, minx:maxx]
    canvas_rgb[miny:maxy, minx:maxx] = np.where(m[:, :, None], col[None, None, :], canvas_rgb[miny:maxy, minx:maxx])
    canvas_a[miny:maxy, minx:maxx] = np.maximum(canvas_a[miny:maxy, minx:maxx], aa)


def gen_foliage_cards():
    """TRUE RGBA alpha-cutout leaf clusters with green edge padding (zero dark/white mip halos!)."""
    S = 512

    # 1. Bangkok Rain Tree (Chamchuri) pinnate leafy cluster
    rng = random.Random(42)
    rgb = np.full((S, S, 3), np.array([0.13, 0.25, 0.11], dtype=np.float32), dtype=np.float32)
    alpha = np.zeros((S, S), dtype=np.float32)
    twig_col = np.array([0.22, 0.17, 0.11], dtype=np.float32)
    stems = [
        (256, 36, 256, 448),
        (256, 140, 96, 300),
        (256, 150, 416, 310),
        (256, 240, 128, 415),
        (256, 245, 392, 418),
        (256, 110, 145, 195),
        (256, 110, 368, 198),
    ]
    for (ax, ay, bx, by) in stems:
        _draw_twig(rgb, alpha, ax, ay, bx, by, 3.2, twig_col)
        n_leaves = 10
        ang_stem = math.atan2(by - ay, bx - ax)
        for i in range(n_leaves):
            t = 0.16 + 0.80 * (i / max(1, n_leaves - 1))
            px = ax + (bx - ax) * t
            py = ay + (by - ay) * t
            for side in (-1, 1):
                lang = ang_stem + side * rng.uniform(0.55, 1.15)
                ll = rng.uniform(52, 92) * (1.05 - 0.35 * t)
                lw = ll * rng.uniform(0.36, 0.50)
                lx = px + math.cos(lang) * (ll * 0.42)
                ly = py + math.sin(lang) * (ll * 0.42)
                g_shift = rng.uniform(-0.04, 0.08)
                cb = np.array([0.09 + g_shift * 0.4, 0.23 + g_shift, 0.08 + g_shift * 0.3], dtype=np.float32)
                ct = np.array([0.19 + g_shift * 0.6, 0.39 + g_shift, 0.13 + g_shift * 0.4], dtype=np.float32)
                _draw_leaf(rgb, alpha, lx, ly, lang, ll, lw, cb, ct)
        # Terminal leaflet
        _draw_leaf(
            rgb, alpha,
            bx + math.cos(ang_stem) * 20, by + math.sin(ang_stem) * 20,
            ang_stem, 64, 28,
            np.array([0.12, 0.27, 0.09], dtype=np.float32),
            np.array([0.26, 0.46, 0.15], dtype=np.float32),
        )
    # Extra inner soft leaf fill so canopy reads lush from afar while keeping sky holes
    for _ in range(38):
        ang = rng.uniform(0, math.tau)
        dist = rng.uniform(15, 175)
        cx = 256 + math.cos(ang) * dist
        cy = 248 + math.sin(ang) * dist
        lang = rng.uniform(0, math.tau)
        ll = rng.uniform(54, 88)
        g_shift = rng.uniform(-0.03, 0.10)
        cb = np.array([0.11 + g_shift * 0.4, 0.25 + g_shift, 0.09 + g_shift * 0.3], dtype=np.float32)
        ct = np.array([0.24 + g_shift * 0.6, 0.45 + g_shift, 0.16 + g_shift * 0.35], dtype=np.float32)
        _draw_leaf(rgb, alpha, cx, cy, lang, ll, ll * 0.44, cb, ct)
    _save_rgba(np.concatenate([rgb, alpha[:, :, None]], axis=2), "foliage_rain_tree.png", "PNG")

    # 2. Bougainvillea cluster (75% rich emerald leaves, 25% deep crimson/magenta bracts)
    rng = random.Random(88)
    rgb2 = np.full((S, S, 3), np.array([0.14, 0.24, 0.11], dtype=np.float32), dtype=np.float32)
    alpha2 = np.zeros((S, S), dtype=np.float32)
    for (ax, ay, bx, by) in stems:
        _draw_twig(rgb2, alpha2, ax, ay, bx, by, 2.8, twig_col)
        ang_stem = math.atan2(by - ay, bx - ax)
        for i in range(8):
            t = 0.18 + 0.78 * (i / 7.0)
            px = ax + (bx - ax) * t
            py = ay + (by - ay) * t
            for side in (-1, 1):
                lang = ang_stem + side * rng.uniform(0.5, 1.2)
                ll = rng.uniform(48, 80)
                cb = np.array([0.08, 0.21, 0.08], dtype=np.float32)
                ct = np.array([0.19, 0.38, 0.13], dtype=np.float32)
                _draw_leaf(rgb2, alpha2, px + math.cos(lang) * 24, py + math.sin(lang) * 24, lang, ll, ll * 0.56, cb, ct)
    # Natural crimson/magenta paper flower clusters around outer tips
    flower_centers = [(130, 310), (390, 320), (260, 415), (165, 200), (355, 210), (220, 315), (305, 360)]
    for (fx, fy) in flower_centers:
        for _ in range(9):
            lang = rng.uniform(0, math.tau)
            r = rng.uniform(6, 36)
            bx = fx + math.cos(lang) * r
            by = fy + math.sin(lang) * r
            if rng.random() < 0.6:
                cb = np.array([0.48, 0.06, 0.22], dtype=np.float32)
                ct = np.array([0.74, 0.14, 0.38], dtype=np.float32)
            else:
                cb = np.array([0.40, 0.07, 0.34], dtype=np.float32)
                ct = np.array([0.64, 0.16, 0.50], dtype=np.float32)
            _draw_leaf(rgb2, alpha2, bx, by, lang, rng.uniform(34, 52), rng.uniform(22, 34), cb, ct)
    _save_rgba(np.concatenate([rgb2, alpha2[:, :, None]], axis=2), "foliage_bougainvillea.png", "PNG")

    # 3. Royal Palm feathered frond alpha texture (horizontal central stem along y = H/2)
    rgb3 = np.full((S, S, 3), np.array([0.13, 0.28, 0.10], dtype=np.float32), dtype=np.float32)
    alpha3 = np.zeros((S, S), dtype=np.float32)
    _draw_twig(rgb3, alpha3, 256, 12, 256, 500, 6.0, np.array([0.22, 0.36, 0.12], dtype=np.float32))
    for i in range(34):
        t = 0.04 + 0.92 * (i / 33.0)
        py = t * S
        envelope = math.sin(t * math.pi) ** 0.72
        ll = 52 + envelope * 195
        for side in (-1, 1):
            ang = (math.pi * 0.5) - side * (1.05 - t * 0.38)
            lx = 256 + math.cos(ang) * (ll * 0.48)
            ly = py + math.sin(ang) * (ll * 0.48)
            cb = np.array([0.10, 0.24, 0.08], dtype=np.float32)
            ct = np.array([0.24, 0.46, 0.16], dtype=np.float32)
            _draw_leaf(rgb3, alpha3, lx, ly, ang, ll, 14 + envelope * 7, cb, ct)
    _save_rgba(np.concatenate([rgb3, alpha3[:, :, None]], axis=2), "foliage_palm_frond.png", "PNG")


def gen_contact_shadow_and_curb():
    """Soft radial tree/prop ground contact shadow + weathered Bangkok red-white painted curb."""
    # 1. Contact shadow decal (256x256 RGBA)
    S = 256
    yy, xx = np.mgrid[0:S, 0:S]
    dx = (xx - S * 0.5) / (S * 0.5)
    dy = (yy - S * 0.5) / (S * 0.5)
    r = np.hypot(dx, dy)
    n = _fbm(S, S, seed=202, octaves=3)
    # Soft dappled canopy shadow feel
    falloff = np.clip(1.0 - r * (0.94 + n * 0.18), 0.0, 1.0) ** 1.85
    alpha = falloff * 0.56
    rgb = np.full((S, S, 3), np.array([0.04, 0.055, 0.085], dtype=np.float32), dtype=np.float32)
    _save_rgba(np.concatenate([rgb, alpha[:, :, None]], axis=2), "contact_shadow_blob.png", "PNG")

    # 2. Weathered Bangkok red-white no-parking curb (512x256 JPEG)
    W, H = 512, 256
    n_chip = _fbm(H, W, seed=303, octaves=5)
    n_grime = _fbm(H, W, seed=404, octaves=4)
    xs = np.arange(W)[None, :]
    ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]

    # Alternating red & off-white curb stripe (left half weathered crimson, right half dirty warm white)
    is_red = (xs < W // 2).astype(np.float32)[:, :, None]
    # Slightly soft/chipped edge at paint border
    border = np.abs(xs - W // 2) < 5
    chip_mask = (n_chip > 0.68).astype(np.float32)[:, :, None]

    red_col = np.array([0.66, 0.16, 0.15], dtype=np.float32)[None, None, :]
    white_col = np.array([0.78, 0.76, 0.72], dtype=np.float32)[None, None, :]
    conc_col = np.array([0.38, 0.37, 0.35], dtype=np.float32)[None, None, :]

    curb = red_col * is_red + white_col * (1.0 - is_red)
    # Paint chipping revealing raw concrete beneath
    curb = curb * (1.0 - chip_mask * 0.65) + conc_col * (chip_mask * 0.65)
    curb = np.where(border[:, :, None], curb * 0.75 + conc_col * 0.25, curb)

    # Bottom gutter grime & tire-rubber scuffs (ys = 0 is bottom in Blender)
    gutter_dirt = np.clip((1.0 - ys * 2.4), 0.0, 1.0) ** 1.6
    curb *= (1.0 - gutter_dirt[:, :, None] * (0.48 + n_grime[:, :, None] * 0.25))
    curb *= (0.86 + n_grime[:, :, None] * 0.20)
    ones = np.ones((H, W, 1), dtype=np.float32)
    _save_rgba(np.concatenate([curb, ones], axis=2), "curb_redwhite_weathered.jpg", "JPEG", 86)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gen_concrete_wall_pbr()
    gen_glass_curtain_pbr()
    gen_bark_pbr()
    gen_foliage_cards()
    gen_contact_shadow_and_curb()
    print(f"[DONE] Generated world PBR textures & alpha foliage atlases in {OUT_DIR}")


if __name__ == "__main__":
    main()
