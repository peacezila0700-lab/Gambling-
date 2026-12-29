"""
Phase 4: Generates 7 Semi-Stylized Blender 4.0.2 Foliage & Bangkok Streetscape GLBs
(Royal Palm, Rain Tree / จามจุรี, Bougainvillea, Modern Double-Arm Streetlamp,
Traffic Signal Gantry, Thai Street-Food Stall, Neon Rooftop Billboard).

Run: blender --background --python scripts/blender/gen_foliage_street.py
"""

import math
import os
import random
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "props"))


def _mats():
    return {
        "bark": sl.make_mat("TreeBark", "#6f5038", roughness=0.84),
        "palm_bark": sl.make_mat("PalmBark", "#8a6d52", roughness=0.82),
        "leaf_rich": sl.make_mat("LeafRich", "#2e9c4a", roughness=0.72),
        "leaf_light": sl.make_mat("LeafLight", "#56c154", roughness=0.7),
        "palm_leaf": sl.make_mat("PalmFrond", "#34a853", roughness=0.68),
        "flower_pink": sl.make_mat("BougPink", "#ec4899", roughness=0.64),
        "flower_coral": sl.make_mat("BougCoral", "#fb7185", roughness=0.64),
        "steel": sl.make_mat("StreetSteel", "#2a3545", roughness=0.38, metallic=0.78),
        "alu": sl.make_mat("StreetAlu", "#cbd5e1", roughness=0.3, metallic=0.82),
        "lamp_glow": sl.make_mat("LampGlow", "#fff7d6", roughness=0.15, emissive_hex="#fde68a", emissive_strength=2.5, use_ao=False),
        "sig_red": sl.make_mat("SigRed", "#ef4444", roughness=0.2, emissive_hex="#ef4444", emissive_strength=2.2, use_ao=False),
        "sig_yel": sl.make_mat("SigYel", "#facc15", roughness=0.2, emissive_hex="#eab308", emissive_strength=2.0, use_ao=False),
        "sig_grn": sl.make_mat("SigGrn", "#22c55e", roughness=0.2, emissive_hex="#22c55e", emissive_strength=2.2, use_ao=False),
        "red_tarp": sl.make_mat("StallRed", "#e11d48", roughness=0.64),
        "cream_tarp": sl.make_mat("StallCream", "#fef3c7", roughness=0.66),
        "wood": sl.make_mat("StallWood", "#925e39", roughness=0.68),
        "neon_cyan": sl.make_mat("BillCyan", "#38bdf8", roughness=0.2, emissive_hex="#0ea5e9", emissive_strength=2.0, use_ao=False),
        "neon_pink": sl.make_mat("BillPink", "#f472b6", roughness=0.2, emissive_hex="#ec4899", emissive_strength=2.0, use_ao=False),
    }


def build_royal_palm():
    sl.reset_scene()
    m = _mats()
    # Graceful curved ringed palm trunk
    pts = [
        (Vector((0.0, 0.0, 0.0)), 0.34),
        (Vector((0.12, 0.05, 1.8)), 0.27),
        (Vector((0.28, 0.12, 3.8)), 0.22),
        (Vector((0.35, 0.15, 5.8)), 0.18),
        (Vector((0.3, 0.12, 7.6)), 0.16),
    ]
    sl.add_loft_tube("Trunk", pts, segments=10, mat=m["palm_bark"])
    top = Vector((0.3, 0.12, 7.5))
    # 9 arched radiating palm fronds (Semi-Stylized sculptural ribbons)
    for i in range(9):
        ang = (i / 9.0) * math.tau
        pitch = 0.28 if i % 2 == 0 else -0.05
        dx, dy = math.cos(ang), math.sin(ang)
        fpts = [
            (top + Vector((dx * 0.1, dy * 0.1, 0.0)), 0.12),
            (top + Vector((dx * 1.15, dy * 1.15, 0.95 + pitch)), 0.38),
            (top + Vector((dx * 2.45, dy * 2.45, 0.72 + pitch * 0.5)), 0.34),
            (top + Vector((dx * 3.55, dy * 3.55, -0.45)), 0.12),
        ]
        sl.add_loft_tube(f"Frond_{i}", fpts, segments=6, mat=m["palm_leaf"])
    sl.export_glb(os.path.join(OUT_DIR, "tree_royal_palm.glb"), ao_rays=8, ao_dist=1.8, center_xy=False)


def build_rain_tree():
    sl.reset_scene()
    m = _mats()
    # Bangkok Chamchuri (Rain Tree) — broad forked canopy in Fortnite/Overwatch painterly cluster style
    trunk = [
        (Vector((0, 0, 0)), 0.56),
        (Vector((0.08, 0.04, 1.8)), 0.42),
        (Vector((0.15, 0.06, 3.4)), 0.34),
    ]
    sl.add_loft_tube("Trunk", trunk, segments=9, mat=m["bark"])
    fork_top = Vector((0.15, 0.06, 3.2))
    limbs = [
        (Vector((2.1, 0.9, 5.4)), 0.2),
        (Vector((-2.0, 1.1, 5.5)), 0.2),
        (Vector((0.4, -2.1, 5.6)), 0.2),
        (Vector((-0.9, -1.6, 5.8)), 0.18),
    ]
    for idx, (end_pt, rad) in enumerate(limbs):
        sl.add_loft_tube(f"Limb_{idx}", [(fork_top, 0.26), ((fork_top + end_pt) * 0.5 + Vector((0, 0, 0.35)), rad), (end_pt, 0.13)], segments=7, mat=m["bark"])

    # Layered Semi-Stylized foliage cluster puffs (distinct silhouette!)
    clusters = [
        ((0.0, 0.0, 7.1), 2.5, (1.25, 1.18, 0.65), m["leaf_rich"], 1),
        ((2.2, 0.9, 6.1), 1.9, (1.15, 1.1, 0.62), m["leaf_light"], 2),
        ((-2.1, 1.0, 6.2), 1.95, (1.15, 1.1, 0.64), m["leaf_rich"], 3),
        ((0.4, -2.1, 6.3), 1.85, (1.12, 1.15, 0.62), m["leaf_light"], 4),
        ((-1.1, -1.5, 6.6), 1.65, (1.1, 1.05, 0.6), m["leaf_rich"], 5),
        ((1.3, 1.6, 6.7), 1.5, (1.1, 1.0, 0.58), m["leaf_light"], 6),
        ((-1.2, 0.2, 7.5), 1.45, (1.12, 1.05, 0.6), m["leaf_light"], 7),
    ]
    for i, (loc, r, sc, mat, sd) in enumerate(clusters):
        sl.add_sphere(f"LeafCluster_{i}", radius=r, scale=sc, loc=loc, subdivisions=2, mat=mat, jitter=0.14, seed=sd)
    sl.export_glb(os.path.join(OUT_DIR, "tree_rain_tree.glb"), ao_rays=8, ao_dist=2.4)


def build_bougainvillea():
    sl.reset_scene()
    m = _mats()
    sl.add_loft_tube("Trunk", [(Vector((0, 0, 0)), 0.36), (Vector((0.12, -0.05, 1.8)), 0.26), (Vector((0.0, 0.1, 3.2)), 0.2)], segments=8, mat=m["bark"])
    # Vibrant tropical green base + bright magenta & coral blossom puffs
    puffs = [
        ((0.0, 0.0, 4.9), 1.85, (1.15, 1.12, 0.78), m["leaf_rich"], 11),
        ((1.4, 0.8, 4.5), 1.35, (1.1, 1.0, 0.74), m["flower_pink"], 12),
        ((-1.45, 0.6, 4.6), 1.3, (1.05, 1.05, 0.75), m["flower_coral"], 13),
        ((0.35, -1.35, 4.7), 1.25, (1.1, 1.0, 0.72), m["flower_pink"], 14),
        ((-0.6, -0.4, 5.9), 1.15, (1.1, 1.05, 0.76), m["flower_coral"], 15),
        ((0.7, 0.5, 5.75), 1.05, (1.05, 1.05, 0.72), m["leaf_light"], 16),
    ]
    for i, (loc, r, sc, mat, sd) in enumerate(puffs):
        sl.add_sphere(f"Crown_{i}", radius=r, scale=sc, loc=loc, subdivisions=2, mat=mat, jitter=0.16, seed=sd)
    sl.export_glb(os.path.join(OUT_DIR, "tree_bougainvillea.glb"), ao_rays=8, ao_dist=1.8)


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
    # Authentic Bangkok stainless/wood street-food cart + umbrella + folding stools!
    sl.add_box("CartBody", (1.95, 0.88, 0.92), (0, 0, 0.72), mat=m["alu"], bevel=0.05)
    sl.add_box("WoodFront", (1.92, 0.08, 0.62), (0, 0.45, 0.66), mat=m["wood"], bevel=0.02)
    sl.add_box("GlassCase", (1.15, 0.56, 0.48), (-0.25, 0.08, 1.42), mat=m["cream_tarp"], bevel=0.03)
    sl.add_box("SignFascia", (2.0, 0.12, 0.32), (0, 0.42, 2.28), mat=m["red_tarp"], bevel=0.02)
    for sx in (-0.9, 0.9):
        sl.add_cyl(f"Post_{sx}", 0.03, 0.03, 1.4, (sx, 0.36, 1.65), segments=8, mat=m["steel"])
    # Striped market umbrella
    sl.add_cyl("UmbPole", 0.04, 0.04, 2.55, (0.0, -0.05, 1.65), segments=8, mat=m["steel"])
    sl.add_cyl("UmbTop", 0.15, 1.65, 0.62, (0.0, -0.05, 2.85), segments=8, mat=m["red_tarp"])
    sl.add_sphere("WarmBulb", radius=0.11, loc=(0.0, 0.3, 2.15), subdivisions=1, mat=m["lamp_glow"])
    # Cart wheels
    for sx in (-0.75, 0.75):
        sl.add_cyl(f"Wheel_{sx}", 0.24, 0.24, 0.08, (sx, 0, 0.24), rot=(math.pi / 2, 0, 0), segments=14, mat=m["steel"])
    # 2 red Thai plastic stools out front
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
    print(f"[DONE] Generated {len(builders)} Foliage & Streetscape GLBs in {OUT_DIR}")


if __name__ == "__main__":
    main()
