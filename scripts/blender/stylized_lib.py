"""
Shared Blender 4.0.2 Semi-Stylized 3D Asset Library (Pipeline A — ฿0 Pro Overhaul).

Produces Fortnite / Overwatch / GTA Stylized quality geometry:
  - Beveled edges on every architectural slab, column, roof, counter, and vehicle panel
  - Recessed window bays with mullions & warm/cyan night-ready emissive glazing
  - Fast BVH raytraced Ambient Occlusion + subtle height gradient baked into vertex colors (COLOR_0)
  - Zero-cost AO rendering in Three.js GLTFLoader (no extra lightmap textures needed!)
  - Canonical Blender Z-up -> Three.js Y-up export, base grounded at y=0, centered X/Z
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree


# ---------------------------------------------------------------------------
# Scene Management
# ---------------------------------------------------------------------------

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


def get_or_create_collection(name="Export"):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col_name="Export"):
    col = get_or_create_collection(col_name)
    if obj.name not in col.objects:
        col.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# Semi-Stylized Palette & Materials (Blender 4.0 Principled BSDF sockets)
# ---------------------------------------------------------------------------

def _hex_to_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    # sRGB -> linear approximation for Blender shader input
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


_MAT_CACHE = {}


def clear_mat_cache():
    _MAT_CACHE.clear()


def make_mat(
    name,
    color_hex,
    roughness=0.58,
    metallic=0.0,
    emissive_hex=None,
    emissive_strength=0.0,
    alpha=1.0,
    coat_weight=0.0,
    use_ao=True,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (520, 0)

    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (180, 0)
    rgba = _hex_to_rgba(color_hex, alpha)
    bsdf.inputs['Metallic'].default_value = float(metallic)
    bsdf.inputs['Roughness'].default_value = float(roughness)

    if 'Coat Weight' in bsdf.inputs and coat_weight > 0.0:
        bsdf.inputs['Coat Weight'].default_value = float(coat_weight)
        if 'Coat Roughness' in bsdf.inputs:
            bsdf.inputs['Coat Roughness'].default_value = 0.08

    if emissive_hex and emissive_strength > 0.0:
        e_rgba = _hex_to_rgba(emissive_hex, 1.0)
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = e_rgba
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = float(emissive_strength)

    if alpha < 0.999:
        bsdf.inputs['Alpha'].default_value = float(alpha)
        mat.blend_method = 'BLEND'

    if use_ao and alpha >= 0.999 and not (emissive_strength >= 1.5):
        # Multiply base color with baked vertex color AO attribute 'Color'
        attr = nt.nodes.new('ShaderNodeAttribute')
        attr.attribute_name = 'Color'
        attr.location = (-360, -140)

        col_node = nt.nodes.new('ShaderNodeRGB')
        col_node.outputs[0].default_value = rgba
        col_node.location = (-360, 120)

        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.location = (-80, 40)

        nt.links.new(col_node.outputs[0], mix.inputs[6])   # A
        nt.links.new(attr.outputs['Color'], mix.inputs[7]) # B
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = rgba

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    _MAT_CACHE[name] = mat
    return mat


# ---------------------------------------------------------------------------
# Geometry Builders (Always Beveled — Zero Razor-Sharp BoxGeometry!)
# ---------------------------------------------------------------------------

def _finish_bmesh(name, bm, mat=None, smooth=False, bevel_width=0.0, bevel_segs=2, col_name="Export"):
    if bevel_width > 0.0 and len(bm.edges) > 0:
        edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0.0) > 0.32]
        if edges:
            bmesh.ops.bevel(
                bm,
                geom=edges,
                offset=bevel_width,
                offset_type='OFFSET',
                segments=bevel_segs,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
            )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    else:
        for p in mesh.polygons:
            p.use_smooth = False

    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col_name)


def add_box(
    name,
    size,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    mat=None,
    bevel=0.05,
    segs=1,
    smooth=False,
    col_name="Export",
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    eff_bevel = min(bevel, min(sx, sy, sz) * 0.22) if bevel > 0 else 0.0
    obj = _finish_bmesh(name, bm, mat=mat, smooth=smooth, bevel_width=eff_bevel, bevel_segs=segs, col_name=col_name)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_cyl(
    name,
    r_top,
    r_bot,
    height,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    segments=16,
    mat=None,
    bevel=0.0,
    smooth=True,
    col_name="Export",
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
    )
    eff_bevel = min(bevel, min(r_top, r_bot, height) * 0.25) if bevel > 0 else 0.0
    obj = _finish_bmesh(name, bm, mat=mat, smooth=smooth, bevel_width=eff_bevel, bevel_segs=1, col_name=col_name)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_sphere(
    name,
    radius=1.0,
    scale=(1, 1, 1),
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    subdivisions=2,
    mat=None,
    jitter=0.0,
    seed=0,
    smooth=True,
    col_name="Export",
):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    if jitter > 0.0:
        rng = random.Random(seed)
        for v in bm.verts:
            f = 1.0 + (rng.random() * 2.0 - 1.0) * jitter
            v.co *= f
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    obj = _finish_bmesh(name, bm, mat=mat, smooth=smooth, col_name=col_name)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_torus(
    name,
    major_r=1.0,
    minor_r=0.2,
    major_segs=20,
    minor_segs=10,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    mat=None,
    smooth=True,
    col_name="Export",
):
    bm = bmesh.new()
    rings = []
    for i in range(major_segs):
        theta = (i / major_segs) * math.tau
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = (j / minor_segs) * math.tau
            cp, sp = math.cos(phi), math.sin(phi)
            x = (major_r + minor_r * cp) * ct
            y = (major_r + minor_r * cp) * st
            z = minor_r * sp
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    obj = _finish_bmesh(name, bm, mat=mat, smooth=smooth, col_name=col_name)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_loft_tube(
    name,
    points_radii,
    segments=10,
    mat=None,
    cap=True,
    smooth=True,
    col_name="Export",
):
    """Lofts a smooth organic curved trunk, pipe, rail, or arch along [(Vector, radius), ...]."""
    bm = bmesh.new()
    rings = []
    n = len(points_radii)
    for i, (pt, rad) in enumerate(points_radii):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points_radii[1][0]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points_radii[-2][0])).normalized()
        else:
            tangent = (Vector(points_radii[i + 1][0]) - Vector(points_radii[i - 1][0])).normalized()
        ref = Vector((1, 0, 0)) if abs(tangent.x) < 0.85 else Vector((0, 1, 0))
        u = tangent.cross(ref).normalized()
        v = tangent.cross(u).normalized()
        ring = []
        for s in range(segments):
            ang = (s / segments) * math.tau
            offset = (u * math.cos(ang) + v * math.sin(ang)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        for s in range(segments):
            ns = (s + 1) % segments
            bm.faces.new((rings[i][s], rings[i][ns], rings[i + 1][ns], rings[i + 1][s]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return _finish_bmesh(name, bm, mat=mat, smooth=smooth, col_name=col_name)


def add_arch_prism(
    name,
    profile_2d,
    depth,
    axis='Y',
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    mat=None,
    bevel=0.04,
    smooth=False,
    col_name="Export",
):
    """Extrudes a 2D polygon [(u, v), ...] cleanly into a 3D beveled architectural/vehicle hull."""
    bm = bmesh.new()
    half_d = depth * 0.5
    front = []
    back = []
    for u, v in profile_2d:
        if axis == 'X':
            front.append(bm.verts.new((-half_d, u, v)))
            back.append(bm.verts.new((half_d, u, v)))
        elif axis == 'Y':
            front.append(bm.verts.new((u, -half_d, v)))
            back.append(bm.verts.new((u, half_d, v)))
        else:
            front.append(bm.verts.new((u, v, -half_d)))
            back.append(bm.verts.new((u, v, half_d)))

    n = len(profile_2d)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front[i], front[ni], back[ni], back[i]))
    bm.faces.new(front[::-1])
    bm.faces.new(back)

    obj = _finish_bmesh(name, bm, mat=mat, smooth=smooth, bevel_width=bevel, bevel_segs=1, col_name=col_name)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_subsurf_loft_body(
    name,
    stations,
    mat=None,
    subsurf_levels=2,
    loc=(0, 0, 0),
    col_name="Export",
):
    """
    Lofts a smooth curved automotive hull across cross-section stations along Y:
      stations = [(y, bottom_z, belt_z, top_z, half_w_bottom, half_w_belt, half_w_top), ...]
    Applies smooth shading and Catmull-Clark Subdivision Surface so fenders, hoods,
    and tumblehome cabins curve cleanly instead of reading like flat extruded boxes!
    """
    bm = bmesh.new()
    rings = []
    for (y, bz, mz, tz, w_b, w_m, w_t) in stations:
        # 8-point symmetric rounded cross-section (CCW looking from +Y)
        pts = [
            (-w_t * 0.65, y, tz),
            (w_t * 0.65, y, tz),
            (w_m, y, mz),
            (w_b, y, bz),
            (w_b * 0.45, y, bz - 0.02),
            (-w_b * 0.45, y, bz - 0.02),
            (-w_b, y, bz),
            (-w_m, y, mz),
        ]
        rings.append([bm.verts.new(p) for p in pts])

    n_pts = len(rings[0])
    for i in range(len(rings) - 1):
        for j in range(n_pts):
            nj = (j + 1) % n_pts
            bm.faces.new((rings[i][j], rings[i][nj], rings[i + 1][nj], rings[i + 1][j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])

    obj = _finish_bmesh(name, bm, mat=mat, smooth=True, bevel_width=0.0, col_name=col_name)
    obj.location = Vector(loc)
    if subsurf_levels > 0:
        mod = obj.modifiers.new(name="Subsurf", type='SUBSURF')
        mod.levels = subsurf_levels
        mod.render_levels = subsurf_levels
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_hipped_roof(name, width, depth, height, loc=(0, 0, 0), mat=None, ridge_ratio=0.5, col_name="Export"):
    """Creates a clean beveled hipped tropical roof."""
    hw, hd = width * 0.5, depth * 0.5
    rw = hw * ridge_ratio
    rd = hd * 0.08
    bm = bmesh.new()
    v0 = bm.verts.new((-hw, -hd, 0))
    v1 = bm.verts.new((hw, -hd, 0))
    v2 = bm.verts.new((hw, hd, 0))
    v3 = bm.verts.new((-hw, hd, 0))
    t0 = bm.verts.new((-rw, -rd, height))
    t1 = bm.verts.new((rw, -rd, height))
    t2 = bm.verts.new((rw, rd, height))
    t3 = bm.verts.new((-rw, rd, height))
    bm.faces.new((v0, v1, t1, t0))
    bm.faces.new((v1, v2, t2, t1))
    bm.faces.new((v2, v3, t3, t2))
    bm.faces.new((v3, v0, t0, t3))
    bm.faces.new((t0, t1, t2, t3))
    bm.faces.new((v3, v2, v1, v0))
    obj = _finish_bmesh(name, bm, mat=mat, smooth=False, bevel_width=0.05, bevel_segs=1, col_name=col_name)
    obj.location = Vector(loc)
    return obj


def add_recessed_window_band(
    prefix,
    w,
    d,
    z_center,
    band_h,
    glass_mat,
    frame_mat,
    mullion_step=3.2,
    lit_mat=None,
    lit_prob=0.35,
    seed=1,
    faces=('N', 'S', 'E', 'W'),
):
    """Builds genuine recessed curtain-wall window bands with protruding slabs & mullions."""
    objs = []
    rng = random.Random(seed)
    sill_h = 0.24
    sill_out = 0.28
    # Horizontal sill & lintel bands
    objs.append(add_box(f"{prefix}_sill", (w + sill_out * 2, d + sill_out * 2, sill_h), (0, 0, z_center - band_h * 0.5), mat=frame_mat, bevel=0.03))
    objs.append(add_box(f"{prefix}_lintel", (w + sill_out * 2, d + sill_out * 2, sill_h), (0, 0, z_center + band_h * 0.5), mat=frame_mat, bevel=0.03))

    for face in faces:
        is_ns = face in ('N', 'S')
        span = w if is_ns else d
        sign = 1.0 if face in ('N', 'E') else -1.0
        n_bays = max(1, int(round(span / mullion_step)))
        bay_w = span / n_bays
        for b in range(n_bays):
            coord = -span * 0.5 + (b + 0.5) * bay_w
            use_lit = lit_mat is not None and rng.random() < lit_prob
            g_mat = lit_mat if use_lit else glass_mat
            if is_ns:
                objs.append(add_box(f"{prefix}_{face}_g{b}", (bay_w - 0.18, 0.14, band_h - sill_h * 0.7), (coord, sign * (d * 0.5 + 0.01), z_center), mat=g_mat, bevel=0.0))
                if b > 0:
                    mx = -span * 0.5 + b * bay_w
                    objs.append(add_box(f"{prefix}_{face}_m{b}", (0.18, 0.34, band_h + 0.12), (mx, sign * (d * 0.5 + 0.08), z_center), mat=frame_mat, bevel=0.02))
            else:
                objs.append(add_box(f"{prefix}_{face}_g{b}", (0.14, bay_w - 0.18, band_h - sill_h * 0.7), (sign * (w * 0.5 + 0.01), coord, z_center), mat=g_mat, bevel=0.0))
                if b > 0:
                    my = -span * 0.5 + b * bay_w
                    objs.append(add_box(f"{prefix}_{face}_m{b}", (0.34, 0.18, band_h + 0.12), (sign * (w * 0.5 + 0.08), my, z_center), mat=frame_mat, bevel=0.02))
    return objs


def add_ac_unit(prefix, loc, mat_body, mat_fan, rot_z=0.0):
    objs = []
    objs.append(add_box(f"{prefix}_box", (0.92, 0.42, 0.68), loc, rot=(0, 0, rot_z), mat=mat_body, bevel=0.04))
    dx = math.sin(rot_z) * 0.22
    dy = math.cos(rot_z) * 0.22
    objs.append(add_cyl(f"{prefix}_fan", 0.22, 0.22, 0.08, (loc[0] - dx, loc[1] + dy, loc[2]), rot=(math.pi / 2, 0, rot_z), segments=12, mat=mat_fan))
    return objs


# ---------------------------------------------------------------------------
# Fast Raytraced BVH Ambient Occlusion + Stylized Height Gradient Baker
# ---------------------------------------------------------------------------

def _hemisphere_dirs(n_rays):
    """Fibonacci hemisphere sample directions in local +Z space."""
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n_rays):
        z = (i + 0.5) / n_rays
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))
    return dirs


def _ortho_basis(normal):
    n = normal.normalized()
    up = Vector((0, 0, 1)) if abs(n.z) < 0.92 else Vector((1, 0, 0))
    t = up.cross(n).normalized()
    b = n.cross(t).normalized()
    return t, b, n


def bake_stylized_ao(
    objs=None,
    ao_rays=14,
    ao_dist=2.8,
    min_ao=0.46,
    height_grad_min=0.84,
    sky_tint=(1.0, 1.02, 1.05),
    ground_tint=(0.82, 0.86, 0.96),
):
    """
    Computes fast raytraced BVH Ambient Occlusion + vertical height/sky gradient into
    Blender 4.0 vertex color attribute 'Color' (BYTE_COLOR, CORNER domain).
    Three.js imports this automatically as COLOR_0!
    """
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    mesh_objs = [o for o in objs if o.type == 'MESH' and len(o.data.polygons) > 0]
    if not mesh_objs:
        return

    # Ensure transforms are baked into world positions for accurate BVH tracing
    bpy.context.view_layer.update()

    all_verts = []
    all_polys = []
    v_offset = 0
    z_min = 1e9
    z_max = -1e9

    for o in mesh_objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            wp = mw @ v.co
            all_verts.append(wp)
            if wp.z < z_min:
                z_min = wp.z
            if wp.z > z_max:
                z_max = wp.z
        for p in o.data.polygons:
            all_polys.append(tuple(idx + v_offset for idx in p.vertices))
        v_offset += len(o.data.vertices)

    bvh = BVHTree.FromPolygons(all_verts, all_polys)
    z_span = max(0.5, z_max - z_min)
    local_dirs = _hemisphere_dirs(ao_rays)
    eps = 0.035

    for o in mesh_objs:
        mesh = o.data
        mw = o.matrix_world
        mw_n = mw.to_3x3().inverted_safe().transposed()

        # Remove old Color attribute if re-baking
        while 'Color' in mesh.color_attributes:
            mesh.color_attributes.remove(mesh.color_attributes['Color'])
        color_attr = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')

        # Compute per-vertex AO once (much faster than per-corner)
        v_ao = [1.0] * len(mesh.vertices)
        for vi, v in enumerate(mesh.vertices):
            wp = mw @ v.co
            wn = (mw_n @ v.normal).normalized()
            if wn.length < 1e-4:
                wn = Vector((0, 0, 1))
            t, b, n = _ortho_basis(wn)
            origin = wp + n * eps
            hits = 0.0
            for ld in local_dirs:
                wdir = t * ld.x + b * ld.y + n * ld.z
                loc, _norm, _idx, dist = bvh.ray_cast(origin, wdir, ao_dist)
                if loc is not None:
                    # Smooth linear distance falloff so nearby eaves/corners darken nicely
                    hits += 1.0 - (dist / ao_dist) * 0.65
            occ = max(0.0, min(1.0, hits / ao_rays))
            v_ao[vi] = min_ao + (1.0 - min_ao) * (1.0 - occ * 0.85)

        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                wp = mw @ mesh.vertices[vi].co
                wn = (mw_n @ mesh.vertices[vi].normal).normalized()
                ao = v_ao[vi]
                ht = max(0.0, min(1.0, (wp.z - z_min) / z_span))
                h_grad = height_grad_min + (1.0 - height_grad_min) * (ht ** 0.6)
                up_mix = max(0.0, min(1.0, wn.z * 0.5 + 0.5))
                tint_r = ground_tint[0] + (sky_tint[0] - ground_tint[0]) * up_mix
                tint_g = ground_tint[1] + (sky_tint[1] - ground_tint[1]) * up_mix
                tint_b = ground_tint[2] + (sky_tint[2] - ground_tint[2]) * up_mix
                c = ao * h_grad
                color_attr.data[li].color = (
                    max(0.0, min(1.0, c * tint_r)),
                    max(0.0, min(1.0, c * tint_g)),
                    max(0.0, min(1.0, c * tint_b)),
                    1.0,
                )


# ---------------------------------------------------------------------------
# Grounding, Joining & Canonical GLB Export
# ---------------------------------------------------------------------------

def ground_and_center(objs=None, center_xy=True):
    bpy.context.view_layer.update()
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not objs:
        return
    min_x = min_y = min_z = 1e9
    max_x = max_y = -1e9
    for o in objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_x = min(min_x, wc.x)
            max_x = max(max_x, wc.x)
            min_y = min(min_y, wc.y)
            max_y = max(max_y, wc.y)
            min_z = min(min_z, wc.z)
    dx = -(min_x + max_x) * 0.5 if center_xy else 0.0
    dy = -(min_y + max_y) * 0.5 if center_xy else 0.0
    dz = -min_z
    shift = Vector((dx, dy, dz))
    for o in objs:
        if o.parent is None:
            o.location += shift
    bpy.context.view_layer.update()


def join_by_material(name, objs=None):
    """Joins static mesh objects by material to keep draw calls tiny while preserving materials & vertex AO."""
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if len(objs) <= 1:
        return objs[0] if objs else None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def apply_all_transforms(objs=None):
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not objs:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def apply_box_uvs(objs=None, scale_m=4.0):
    """Projects clean world-scale triplanar/box UVs onto every mesh so shared PBR textures never stretch."""
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    inv_s = 1.0 / max(0.25, float(scale_m))
    for o in objs:
        mesh = o.data
        if not mesh or len(mesh.polygons) == 0:
            continue
        mw = o.matrix_world
        mw_n = mw.to_3x3().inverted_safe().transposed()
        if not mesh.uv_layers:
            mesh.uv_layers.new(name='UVMap')
        uv_layer = mesh.uv_layers.active
        for poly in mesh.polygons:
            wn = (mw_n @ poly.normal).normalized()
            ax, ay, az = abs(wn.x), abs(wn.y), abs(wn.z)
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                wp = mw @ mesh.vertices[vi].co
                if ax >= ay and ax >= az:
                    uv_layer.data[li].uv = (wp.y * inv_s, wp.z * inv_s)
                elif ay >= ax and ay >= az:
                    uv_layer.data[li].uv = (wp.x * inv_s, wp.z * inv_s)
                else:
                    uv_layer.data[li].uv = (wp.x * inv_s, wp.y * inv_s)


def export_glb(
    out_path,
    preserve_nodes=False,
    do_bake_ao=True,
    ao_rays=12,
    ao_dist=2.8,
    center_xy=True,
    auto_box_uv=True,
    uv_scale_m=6.0,
):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f"No mesh objects to export to {out_path}")

    apply_all_transforms(mesh_objs)
    ground_and_center(mesh_objs, center_xy=center_xy)

    if auto_box_uv:
        apply_box_uvs(mesh_objs, scale_m=uv_scale_m)

    if do_bake_ao:
        bake_stylized_ao(mesh_objs, ao_rays=ao_rays, ao_dist=ao_dist)

    if not preserve_nodes and len(mesh_objs) > 1:
        join_by_material(os.path.splitext(os.path.basename(out_path))[0], mesh_objs)

    bpy.ops.object.select_all(action='SELECT')
    kwargs = dict(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_attributes=True,
        export_texcoords=True,
        export_normals=True,
    )
    bpy.ops.export_scene.gltf(**kwargs)
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[EXPORT] {out_path} ({size_kb:.1f} KB)")
    return size_kb
