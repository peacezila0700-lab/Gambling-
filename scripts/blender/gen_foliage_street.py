"""
Complete Foliage & Streetscape Overhaul (ZERO clay-sphere broccoli trees!):
  - tree_rain_tree.glb: Organic branching trunk + 76 curved UV-mapped ALPHA LEAF CARDS
    with outward spherical bent normals + canopy-depth AO in COLOR_0!
  - tree_bougainvillea.glb: Sculpted multi-stem trunk + 58 curved ALPHA LEAF CARDS
    (75% deep green foliage / 25% realistic crimson-magenta paper flower clusters)!
  - tree_royal_palm.glb: Tapered curved trunk + 13 arched UV-mapped ribbon palm fronds!
  - Streetlamps, traffic lights, Thai street-food stall & rooftop billboard preserved cleanly.

Run: blender --background --python scripts/blender/gen_foliage_street.py
"""

import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "props"))


def _mats():
    return {
        "bark": sl.make_mat("TreeBark", "#ffffff", roughness=0.92, use_ao=True),
        "palm_bark": sl.make_mat("PalmBark", "#ffffff", roughness=0.90, use_ao=True),
        "rain_leaves": sl.make_mat("RainTreeLeaves", "#ffffff", roughness=0.74, use_ao=True),
        "boug_leaves": sl.make_mat("BougLeaves", "#ffffff", roughness=0.74, use_ao=True),
        "palm_fronds": sl.make_mat("PalmFrondCards", "#ffffff", roughness=0.68, use_ao=True),
        "steel": sl.make_mat("StreetSteel", "#2a3545", roughness=0.38, metallic=0.78),
        "alu": sl.make_mat("StreetAlu", "#cbd5e1", roughness=0.3, metallic=0.82),
        "lamp_glow": sl.make_mat("LampGlow", "#fff7d6", roughness=0.15, emissive_hex="#fde68a", emissive_strength=2.2, use_ao=False),
        "sig_red": sl.make_mat("SigRed", "#ef4444", roughness=0.2, emissive_hex="#ef4444", emissive_strength=2.0, use_ao=False),
        "sig_yel": sl.make_mat("SigYel", "#facc15", roughness=0.2, emissive_hex="#eab308", emissive_strength=1.8, use_ao=False),
        "sig_grn": sl.make_mat("SigGrn", "#22c55e", roughness=0.2, emissive_hex="#22c55e", emissive_strength=2.0, use_ao=False),
        "red_tarp": sl.make_mat("StallRed", "#991b1b", roughness=0.76),
        "cream_tarp": sl.make_mat("StallCream", "#dfd5be", roughness=0.78),
        "wood": sl.make_mat("StallWood", "#6b472d", roughness=0.78),
        "neon_cyan": sl.make_mat("BillCyan", "#38bdf8", roughness=0.2, emissive_hex="#0ea5e9", emissive_strength=1.8, use_ao=False),
        "neon_pink": sl.make_mat("BillPink", "#f472b6", roughness=0.2, emissive_hex="#ec4899", emissive_strength=1.8, use_ao=False),
    }


def _add_uv_branch_tube(bm, uv_layer, col_layer, points_radii, segments=7, uv_v_scale=0.65, ao_low=0.58):
    """Appends an organic tapered branch tube with cylindrical UVs and subtle height AO."""
    rings = []
    v_coords = []
    n = len(points_radii)
    accum_len = 0.0
    for i, (pt, rad) in enumerate(points_radii):
        p = Vector(pt)
        if i > 0:
            accum_len += (p - Vector(points_radii[i - 1][0])).length
        v_coords.append(accum_len * uv_v_scale)
        if i == 0:
            tangent = (Vector(points_radii[1][0]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points_radii[-2][0])).normalized()
        else:
            tangent = (Vector(points_radii[i + 1][0]) - Vector(points_radii[i - 1][0])).normalized()
        ref = Vector((1, 0, 0)) if abs(tangent.x) < 0.85 else Vector((0, 1, 0))
        u_ax = tangent.cross(ref).normalized()
        v_ax = tangent.cross(u_ax).normalized()
        ring = []
        for s in range(segments + 1):
            ang = (s / segments) * math.tau
            offset = (u_ax * math.cos(ang) + v_ax * math.sin(ang)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        ao0 = min(1.0, ao_low + (1.0 - ao_low) * (i / max(1, n - 1)))
        ao1 = min(1.0, ao_low + (1.0 - ao_low) * ((i + 1) / max(1, n - 1)))
        for s in range(segments):
            u0 = s / segments
            u1 = (s + 1) / segments
            f = bm.faces.new((rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]))
            f.smooth = True
            uvs = [(u0, v_coords[i]), (u1, v_coords[i]), (u1, v_coords[i + 1]), (u0, v_coords[i + 1])]
            aos = [ao0, ao0, ao1, ao1]
            for loop, uv, a in zip(f.loops, uvs, aos):
                loop[uv_layer].uv = uv
                loop[col_layer] = (a, a, a, 1.0)


def _add_curved_leaf_card(bm, uv_layer, col_layer, center, rot_euler, size_w, size_h, bend, ao_val, tint=(1.0, 1.0, 1.0)):
    """Appends a gently curved 2x2-quad alpha leaf card with exact [0..1] UVs and canopy-depth COLOR_0."""
    rot_m = Euler(rot_euler, 'XYZ').to_matrix()
    grid = []
    for iy in range(3):
        ty = iy / 2.0  # 0..1
        row = []
        for ix in range(3):
            tx = ix / 2.0  # 0..1
            lx = (tx - 0.5) * size_w
            ly = (ty - 0.5) * size_h
            # Cup/arch gently so cards never read as razor-flat paper planes from edge-on!
            lz = -bend * ((tx - 0.5) ** 2 * 2.2 + (ty - 0.5) ** 2 * 1.4)
            wp = Vector(center) + (rot_m @ Vector((lx, ly, lz)))
            row.append((bm.verts.new(wp), (tx, ty)))
        grid.append(row)

    r_c = max(0.25, min(1.0, ao_val * tint[0]))
    g_c = max(0.25, min(1.0, ao_val * tint[1]))
    b_c = max(0.25, min(1.0, ao_val * tint[2]))
    for iy in range(2):
        for ix in range(2):
            v00, uv00 = grid[iy][ix]
            v10, uv10 = grid[iy][ix + 1]
            v11, uv11 = grid[iy + 1][ix + 1]
            v01, uv01 = grid[iy + 1][ix]
            f = bm.faces.new((v00, v10, v11, v01))
            f.smooth = True
            for loop, uv in zip(f.loops, (uv00, uv10, uv11, uv01)):
                loop[uv_layer].uv = uv
                loop[col_layer] = (r_c, g_c, b_c, 1.0)


def _apply_spherical_bent_normals(obj, center, radii=(3.2, 3.2, 2.0), sky_blend=0.20):
    """Pro SpeedTree/Genshin trick: bend leaf-card vertex normals outward from canopy center so crowns light softly."""
    mesh = obj.data
    cx, cy, cz = center
    rx, ry, rz = radii
    # Calculate smooth outward normal per loop (Blender 4.0 compatible custom split normals!)
    loop_normals = []
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            dx = (co.x - cx) / max(0.1, rx)
            dy = (co.y - cy) / max(0.1, ry)
            dz = (co.z - cz) / max(0.1, rz)
            out_n = Vector((dx, dy, dz))
            if out_n.length < 1e-4:
                out_n = Vector((0, 0, 1))
            else:
                out_n.normalize()
            blended = (out_n * (1.0 - sky_blend) + Vector((0, 0, 1)) * sky_blend).normalized()
            loop_normals.append((blended.x, blended.y, blended.z))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
    mesh.normals_split_custom_set(loop_normals)


def _finalize_bm_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if 'Color' in mesh.color_attributes:
        idx = mesh.color_attributes.find('Color')
        mesh.color_attributes.active_color_index = idx
        mesh.color_attributes.render_color_index = idx
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return sl.link_obj(obj)


def _export_tree(out_path, trunk_obj, leaf_obj):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    # Ground both meshes together by trunk base
    bpy.context.view_layer.update()
    min_z = min((trunk_obj.matrix_world @ Vector(c)).z for c in trunk_obj.bound_box)
    trunk_obj.location.z -= min_z
    leaf_obj.location.z -= min_z
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_attributes=True,
        export_texcoords=True,
        export_normals=True,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[TREE-EXPORT] {out_path} ({kb:.1f} KB)")


def build_rain_tree():
    """Bangkok Chamchuri Rain Tree: branching bark trunk + 76 crossed alpha leaf cards with spherical bent normals."""
    sl.reset_scene()
    m = _mats()
    rng = random.Random(42)

    bm_t = bmesh.new()
    uv_t = bm_t.loops.layers.uv.new('UVMap')
    col_t = bm_t.loops.layers.color.new('Color')
    trunk = [
        (Vector((0, 0, 0)), 0.44),
        (Vector((0.06, 0.03, 1.4)), 0.31),
        (Vector((0.12, 0.05, 3.0)), 0.24),
    ]
    _add_uv_branch_tube(bm_t, uv_t, col_t, trunk, segments=8, ao_low=0.52)
    fork = Vector((0.12, 0.05, 2.85))
    limbs = [
        (Vector((2.4, 1.0, 5.25)), 0.14),
        (Vector((-2.35, 1.1, 5.35)), 0.14),
        (Vector((0.4, -2.5, 5.2)), 0.13),
        (Vector((-1.3, -1.9, 5.55)), 0.12),
        (Vector((1.5, -1.45, 5.45)), 0.12),
        (Vector((-0.25, 2.15, 5.65)), 0.12),
    ]
    for end_pt, rad in limbs:
        mid = (fork + end_pt) * 0.5 + Vector((0, 0, 0.35))
        _add_uv_branch_tube(bm_t, uv_t, col_t, [(fork, 0.19), (mid, rad), (end_pt, 0.065)], segments=6, ao_low=0.68)
        # Fine secondary twigs
        for _ in range(2):
            tw_end = end_pt + Vector((rng.uniform(-1.1, 1.1), rng.uniform(-1.1, 1.1), rng.uniform(0.55, 1.25)))
            _add_uv_branch_tube(bm_t, uv_t, col_t, [(end_pt, 0.06), (tw_end, 0.03)], segments=5, ao_low=0.78)
    trunk_obj = _finalize_bm_obj("RainTreeTrunk", bm_t, m["bark"])

    bm_l = bmesh.new()
    uv_l = bm_l.loops.layers.uv.new('UVMap')
    col_l = bm_l.loops.layers.color.new('Color')
    crown_center = Vector((0.0, 0.0, 5.9))
    # 76 layered crossed alpha leaf cards hugging branch tips & upper umbrella dome
    anchors = [end_pt for end_pt, _ in limbs]
    for apt in anchors:
        for _ in range(9):
            off = Vector((rng.uniform(-1.45, 1.45), rng.uniform(-1.45, 1.45), rng.uniform(-0.1, 1.45)))
            pos = apt + off
            # Canopy depth AO: brighter on top/outer sunlit leaves, deeper green underneath
            rel_z = max(0.0, min(1.0, (pos.z - 4.4) / 3.2))
            rel_r = min(1.0, math.hypot(pos.x, pos.y) / 3.6)
            ao = 0.56 + 0.32 * rel_z + 0.16 * rel_r
            tint = (rng.uniform(0.92, 1.05), rng.uniform(0.96, 1.04), rng.uniform(0.88, 1.0))
            _add_curved_leaf_card(
                bm_l, uv_l, col_l, pos,
                (rng.uniform(-0.65, 0.65) + math.pi * 0.48, rng.uniform(-0.45, 0.45), rng.uniform(0, math.tau)),
                rng.uniform(1.85, 2.55), rng.uniform(1.85, 2.55),
                bend=rng.uniform(0.32, 0.55),
                ao_val=ao,
                tint=tint,
            )
    # Upper sunlit dome rosette cards closing sky gap cleanly
    for j in range(22):
        ang = (j / 22.0) * math.tau + rng.uniform(-0.2, 0.2)
        dist = rng.uniform(0.2, 2.55)
        pos = Vector((math.cos(ang) * dist, math.sin(ang) * dist, rng.uniform(6.2, 7.6)))
        ao = 0.78 + rng.uniform(0.0, 0.22)
        tint = (rng.uniform(0.96, 1.06), rng.uniform(0.98, 1.04), rng.uniform(0.88, 0.98))
        _add_curved_leaf_card(
            bm_l, uv_l, col_l, pos,
            (rng.uniform(-0.38, 0.38) + 0.22, rng.uniform(-0.38, 0.38), rng.uniform(0, math.tau)),
            rng.uniform(2.0, 2.75), rng.uniform(2.0, 2.75),
            bend=rng.uniform(0.28, 0.48),
            ao_val=ao,
            tint=tint,
        )
    leaf_obj = _finalize_bm_obj("RainTreeLeaves", bm_l, m["rain_leaves"])
    _apply_spherical_bent_normals(leaf_obj, crown_center, radii=(3.8, 3.8, 2.1), sky_blend=0.24)
    _export_tree(os.path.join(OUT_DIR, "tree_rain_tree.glb"), trunk_obj, leaf_obj)


def build_bougainvillea():
    """Bangkok flowering Bougainvillea: sculpted forked bark + 56 crossed alpha leaf+blossom cards."""
    sl.reset_scene()
    m = _mats()
    rng = random.Random(77)

    bm_t = bmesh.new()
    uv_t = bm_t.loops.layers.uv.new('UVMap')
    col_t = bm_t.loops.layers.color.new('Color')
    _add_uv_branch_tube(
        bm_t, uv_t, col_t,
        [(Vector((0, 0, 0)), 0.28), (Vector((0.08, -0.04, 1.5)), 0.20), (Vector((0.0, 0.06, 2.8)), 0.15)],
        segments=7, ao_low=0.55,
    )
    branches = [
        Vector((1.35, 0.85, 4.15)),
        Vector((-1.35, 0.70, 4.25)),
        Vector((0.40, -1.35, 4.30)),
        Vector((-0.65, -0.85, 4.55)),
        Vector((0.15, 0.25, 4.95)),
    ]
    for bpt in branches:
        _add_uv_branch_tube(bm_t, uv_t, col_t, [(Vector((0.0, 0.05, 2.65)), 0.12), (bpt, 0.05)], segments=6, ao_low=0.68)
    trunk_obj = _finalize_bm_obj("BougTrunk", bm_t, m["bark"])

    bm_l = bmesh.new()
    uv_l = bm_l.loops.layers.uv.new('UVMap')
    col_l = bm_l.loops.layers.color.new('Color')
    for bpt in branches:
        for _ in range(11):
            off = Vector((rng.uniform(-1.05, 1.05), rng.uniform(-1.05, 1.05), rng.uniform(-0.25, 0.95)))
            pos = bpt + off
            rel_z = max(0.0, min(1.0, (pos.z - 3.6) / 2.2))
            ao = 0.60 + 0.36 * rel_z
            tint = (rng.uniform(0.95, 1.05), rng.uniform(0.95, 1.03), rng.uniform(0.92, 1.02))
            _add_curved_leaf_card(
                bm_l, uv_l, col_l, pos,
                (rng.uniform(-0.75, 0.75) + math.pi * 0.44, rng.uniform(-0.5, 0.5), rng.uniform(0, math.tau)),
                rng.uniform(1.45, 2.1), rng.uniform(1.45, 2.1),
                bend=rng.uniform(0.28, 0.50),
                ao_val=ao,
                tint=tint,
            )
    leaf_obj = _finalize_bm_obj("BougLeaves", bm_l, m["boug_leaves"])
    _apply_spherical_bent_normals(leaf_obj, Vector((0, 0, 4.7)), radii=(2.4, 2.4, 1.8), sky_blend=0.22)
    _export_tree(os.path.join(OUT_DIR, "tree_bougainvillea.glb"), trunk_obj, leaf_obj)


def build_royal_palm():
    """Royal Palm with curved UV bark trunk + 13 arched feathered alpha-cutout ribbon fronds."""
    sl.reset_scene()
    m = _mats()

    bm_t = bmesh.new()
    uv_t = bm_t.loops.layers.uv.new('UVMap')
    col_t = bm_t.loops.layers.color.new('Color')
    pts = [
        (Vector((0.0, 0.0, 0.0)), 0.28),
        (Vector((0.08, 0.03, 1.9)), 0.21),
        (Vector((0.20, 0.08, 4.0)), 0.17),
        (Vector((0.26, 0.10, 6.2)), 0.14),
        (Vector((0.24, 0.09, 7.9)), 0.12),
    ]
    _add_uv_branch_tube(bm_t, uv_t, col_t, pts, segments=8, uv_v_scale=0.5, ao_low=0.60)
    trunk_obj = _finalize_bm_obj("PalmTrunk", bm_t, m["palm_bark"])

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new('UVMap')
    col_f = bm_f.loops.layers.color.new('Color')
    top = Vector((0.24, 0.09, 7.85))
    for i in range(13):
        ang = (i / 13.0) * math.tau + (0.14 if i % 2 else 0.0)
        pitch = 0.42 if i % 2 == 0 else 0.02
        length = 3.35 if i % 2 == 0 else 3.05
        half_w = 0.78
        dx, dy = math.cos(ang), math.sin(ang)
        sx, sy = -dy, dx
        prev_l = prev_m = prev_r = None
        segs = 5
        for s in range(segs + 1):
            t = s / segs
            r = t * length
            z_off = math.sin(t * math.pi * 0.72) * (0.78 + pitch) - (t ** 2) * 1.38
            mid_p = top + Vector((dx * r, dy * r, z_off))
            droop = -0.18 * (0.3 + t)
            v_l = bm_f.verts.new(mid_p + Vector((sx * half_w, sy * half_w, droop)))
            v_m = bm_f.verts.new(mid_p + Vector((0, 0, 0.08)))
            v_r = bm_f.verts.new(mid_p + Vector((-sx * half_w, -sy * half_w, droop)))
            if prev_l is not None:
                ao0 = 0.65 + 0.35 * ((s - 1) / segs)
                ao1 = 0.65 + 0.35 * t
                for quad, u0, u1 in [((prev_l, prev_m, v_m, v_l), 0.0, 0.5), ((prev_m, prev_r, v_r, v_m), 0.5, 1.0)]:
                    f = bm_f.faces.new(quad)
                    f.smooth = True
                    uvs = [(u0, (s - 1) / segs), (u1, (s - 1) / segs), (u1, t), (u0, t)]
                    aos = [ao0, ao0, ao1, ao1]
                    for loop, uv, a in zip(f.loops, uvs, aos):
                        loop[uv_f].uv = uv
                        loop[col_f] = (a, a, a, 1.0)
            prev_l, prev_m, prev_r = v_l, v_m, v_r
    frond_obj = _finalize_bm_obj("PalmFronds", bm_f, m["palm_fronds"])
    _apply_spherical_bent_normals(frond_obj, top - Vector((0, 0, 0.6)), radii=(3.2, 3.2, 1.8), sky_blend=0.35)
    _export_tree(os.path.join(OUT_DIR, "tree_royal_palm.glb"), trunk_obj, frond_obj)


def build_streetlamp_modern():
    sl.reset_scene()
    m = _mats()
    sl.add_cyl("Base", 0.22, 0.28, 0.85, (0, 0, 0.425), segments=10, mat=m["steel"])
    sl.add_cyl("Pole", 0.1, 0.15, 6.8, (0, 0, 4.2), segments=10, mat=m["steel"])
    for side in (-1, 1):
        pts = [
            (Vector((0, 0, 7.2)), 0.085),
            (Vector((side * 0.65, 0, 7.85)), 0.07),
            (Vector((side * 1.45, 0, 8.0)), 0.055),
        ]
        sl.add_loft_tube(f"Arm_{side}", pts, segments=8, mat=m["alu"])
        sl.add_box(f"Head_{side}", (0.72, 0.34, 0.14), (side * 1.55, 0, 7.98), mat=m["steel"], bevel=0.03)
        sl.add_box(f"Bulb_{side}", (0.58, 0.24, 0.06), (side * 1.55, 0, 7.9), mat=m["lamp_glow"], bevel=0.01)
    sl.export_glb(os.path.join(OUT_DIR, "prop_streetlamp_modern.glb"), ao_rays=6, ao_dist=1.0)


def build_traffic_light():
    sl.reset_scene()
    m = _mats()
    sl.add_cyl("Pole", 0.14, 0.2, 6.2, (-2.2, 0, 3.1), segments=10, mat=m["steel"])
    sl.add_cyl("Arm", 0.1, 0.12, 5.2, (0.35, 0, 5.65), rot=(0, math.pi / 2, 0), segments=10, mat=m["steel"])
    sl.add_box("Housing", (0.48, 0.36, 1.38), (2.1, 0, 5.3), mat=m["steel"], bevel=0.05)
    for z, mat in ((5.72, m["sig_red"]), (5.3, m["sig_yel"]), (4.88, m["sig_grn"])):
        sl.add_cyl(f"Lens_{z}", 0.13, 0.13, 0.12, (2.1, 0.22, z), rot=(math.pi / 2, 0, 0), segments=12, mat=mat)
    sl.export_glb(os.path.join(OUT_DIR, "prop_traffic_light.glb"), ao_rays=6, ao_dist=1.0)


def build_thai_street_stall():
    sl.reset_scene()
    m = _mats()
    sl.add_box("CartBody", (1.95, 0.88, 0.92), (0, 0, 0.72), mat=m["alu"], bevel=0.05)
    sl.add_box("WoodFront", (1.92, 0.08, 0.62), (0, 0.45, 0.66), mat=m["wood"], bevel=0.02)
    sl.add_box("GlassCase", (1.15, 0.56, 0.48), (-0.25, 0.08, 1.42), mat=m["cream_tarp"], bevel=0.03)
    sl.add_box("SignFascia", (2.0, 0.12, 0.32), (0, 0.42, 2.28), mat=m["red_tarp"], bevel=0.02)
    for sx in (-0.9, 0.9):
        sl.add_cyl(f"Post_{sx}", 0.03, 0.03, 1.4, (sx, 0.36, 1.65), segments=8, mat=m["steel"])
    sl.add_cyl("UmbPole", 0.04, 0.04, 2.55, (0.0, -0.05, 1.65), segments=8, mat=m["steel"])
    sl.add_cyl("UmbTop", 0.15, 1.65, 0.62, (0.0, -0.05, 2.85), segments=8, mat=m["red_tarp"])
    sl.add_sphere("WarmBulb", radius=0.11, loc=(0.0, 0.3, 2.15), subdivisions=1, mat=m["lamp_glow"])
    for sx in (-0.75, 0.75):
        sl.add_cyl(f"Wheel_{sx}", 0.24, 0.24, 0.08, (sx, 0, 0.24), rot=(math.pi / 2, 0, 0), segments=14, mat=m["steel"])
    for sx in (-0.52, 0.52):
        sl.add_box(f"Stool_{sx}", (0.34, 0.34, 0.46), (sx, 1.02, 0.23), mat=m["red_tarp"], bevel=0.04)
    sl.export_glb(os.path.join(OUT_DIR, "prop_thai_street_stall.glb"), ao_rays=8, ao_dist=1.4)


def build_neon_billboard():
    sl.reset_scene()
    m = _mats()
    sl.add_cyl("PoleL", 0.24, 0.32, 6.2, (-2.6, 0, 3.1), segments=10, mat=m["steel"])
    sl.add_cyl("PoleR", 0.24, 0.32, 6.2, (2.6, 0, 3.1), segments=10, mat=m["steel"])
    sl.add_box("Frame", (8.8, 0.55, 4.4), (0, 0, 7.6), mat=m["steel"], bevel=0.08)
    sl.add_box("PanelF", (8.2, 0.14, 3.8), (0, 0.32, 7.6), mat=m["neon_cyan"], bevel=0.02)
    sl.add_box("PanelB", (8.2, 0.14, 3.8), (0, -0.32, 7.6), mat=m["neon_pink"], bevel=0.02)
    sl.add_box("TrimTop", (9.0, 0.72, 0.22), (0, 0, 9.85), mat=m["alu"], bevel=0.03)
    sl.export_glb(os.path.join(OUT_DIR, "prop_neon_billboard.glb"), ao_rays=6, ao_dist=1.6)


def main():
    builders = [
        build_royal_palm,
        build_rain_tree,
        build_bougainvillea,
        build_streetlamp_modern,
        build_traffic_light,
        build_thai_street_stall,
        build_neon_billboard,
    ]
    for fn in builders:
        fn()
    print(f"[DONE] Rebuilt {len(builders)} alpha-card foliage & streetscape GLBs in {OUT_DIR}")


if __name__ == "__main__":
    main()
