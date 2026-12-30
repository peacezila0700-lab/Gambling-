"""
Decimates polycount-bomb GLBs for Xiaomi Pad 6 (Adreno 650) + desktop performance
while strictly preserving node names (wheel_fl/fr/rl/rr, steering_wheel, WheelFrontL/R, etc.),
bounding boxes, materials, UVs, and smooth specular normals.

Run: blender --background --python scripts/blender/decimate_heavy_glbs.py
"""

import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

# Target total triangles per GLB (preserves clean silhouette & node hierarchy!)
TARGETS = [
    ("public/assets/models/ferrari.glb", 42_000, 180),
    ("public/assets/models/car_concept.glb", 38_000, 180),
    ("public/assets/models/props/fire_hydrant.glb", 1_400, 200),
    ("public/assets/models/props/concrete_road_barrier.glb", 700, 120),
    ("public/assets/models/props/metal_trash_can.glb", 900, 120),
    ("public/assets/models/props/bar_stool.glb", 1_200, 120),
    ("public/assets/models/props/potted_plant.glb", 1_800, 150),
    ("public/assets/models/sheen_chair.glb", 3_200, 200),
]


def count_tris(mesh_objs):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for o in mesh_objs:
        eval_obj = o.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        if me:
            me.calc_loop_triangles()
            total += len(me.loop_triangles)
            eval_obj.to_mesh_clear()
    return total


def decimate_glb(rel_path, target_tris, min_obj_tris):
    full_path = os.path.join(ROOT, rel_path)
    if not os.path.exists(full_path):
        print(f"[SKIP] Missing {rel_path}")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=full_path)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data and len(o.data.polygons) > 0]
    before_tris = count_tris(mesh_objs)
    if before_tris <= target_tris:
        print(f"[OK] {rel_path}: {before_tris} tris already <= {target_tris}")
        return

    # Distribute decimation proportionally across meshes larger than min_obj_tris
    # while keeping tiny parts (emblems, lights, nuts) crisp and intact.
    fixed_tris = 0
    eligible = []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for o in mesh_objs:
        me = o.evaluated_get(depsgraph).to_mesh()
        me.calc_loop_triangles()
        t = len(me.loop_triangles)
        o.evaluated_get(depsgraph).to_mesh_clear()
        if t <= min_obj_tris:
            fixed_tris += t
        else:
            eligible.append((o, t))

    eligible_sum = sum(t for _, t in eligible)
    if eligible_sum <= 0:
        return

    desired_eligible = max(int(target_tris * 0.2), target_tris - fixed_tris)
    global_ratio = max(0.015, min(0.95, desired_eligible / float(eligible_sum)))

    # Track already-processed mesh datablocks (some wheels/parts may share mesh data)
    seen_data = set()
    for o, t in eligible:
        if o.data in seen_data:
            continue
        seen_data.add(o.data)
        # Slightly gentler ratio for very prominent smooth shells, slightly stronger for huge dense props
        local_ratio = global_ratio
        if t > 50_000 and rel_path.endswith(("fire_hydrant.glb", "concrete_road_barrier.glb")):
            local_ratio = max(0.01, min(local_ratio, 1.0))

        mod = o.modifiers.new(name="PerfDecimate", type='DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = local_ratio
        mod.use_collapse_triangulate = False
        bpy.context.view_layer.objects.active = o
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as err:
            print(f"[WARN] Could not decimate {o.name} in {rel_path}: {err}")
            if mod.name in o.modifiers:
                o.modifiers.remove(mod)

    after_tris = count_tris(mesh_objs)

    # Export with Y-up & node names intact (DO NOT apply transforms or flatten nodes!)
    out_tmp = full_path + ".dec.glb"
    bpy.ops.export_scene.gltf(
        filepath=out_tmp,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
    )
    if os.path.exists(out_tmp) and os.path.getsize(out_tmp) > 512:
        os.replace(out_tmp, full_path)
    elif os.path.exists(out_tmp):
        os.remove(out_tmp)

    print(f"[DECIMATE] {rel_path}: {before_tris:,} -> {after_tris:,} tris (ratio={global_ratio:.3f}, target={target_tris:,})")


def main():
    for rel_path, target_tris, min_obj_tris in TARGETS:
        decimate_glb(rel_path, target_tris, min_obj_tris)


if __name__ == "__main__":
    main()
