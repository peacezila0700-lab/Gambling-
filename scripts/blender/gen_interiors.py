"""
Phase 5: Generates 14 Semi-Stylized Blender 4.0.2 Interior Hero Props & Casino/Garage/Cafe Assets
with beveled geometry, emissive screens/LEDs, and raytraced BVH AO baked into COLOR_0.

Run: blender --background --python scripts/blender/gen_interiors.py
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "interiors"))


def _mats():
    return {
        "walnut": sl.make_mat("IntWalnut", "#6e472d", roughness=0.52),
        "oak": sl.make_mat("IntOak", "#b08456", roughness=0.56),
        "marble": sl.make_mat("IntMarble", "#ece9e2", roughness=0.26, coat_weight=0.6),
        "fabric_cream": sl.make_mat("IntCreamFabric", "#efe9df", roughness=0.84),
        "fabric_navy": sl.make_mat("IntNavyVelvet", "#243b5e", roughness=0.82),
        "leather": sl.make_mat("IntLeather", "#2c2422", roughness=0.48),
        "felt_green": sl.make_mat("IntFeltGreen", "#0f6e49", roughness=0.88),
        "felt_red": sl.make_mat("IntFeltRed", "#8c1d32", roughness=0.88),
        "steel": sl.make_mat("IntDarkSteel", "#1e2530", roughness=0.34, metallic=0.78),
        "chrome": sl.make_mat("IntChrome", "#dce3ec", roughness=0.16, metallic=0.94),
        "gold": sl.make_mat("IntGold", "#eab308", roughness=0.22, metallic=0.88),
        "red_paint": sl.make_mat("IntToolRed", "#dc2626", roughness=0.28, metallic=0.35, coat_weight=0.8),
        "glass": sl.make_mat("IntGlass", "#93c5fd", roughness=0.08, alpha=0.42, coat_weight=0.9, use_ao=False),
        "screen_cyan": sl.make_mat("IntScreenCyan", "#38bdf8", roughness=0.15, emissive_hex="#0ea5e9", emissive_strength=1.9, use_ao=False),
        "screen_gold": sl.make_mat("IntScreenGold", "#fde047", roughness=0.15, emissive_hex="#f59e0b", emissive_strength=2.0, use_ao=False),
        "neon_pink": sl.make_mat("IntNeonPink", "#f472b6", roughness=0.18, emissive_hex="#ec4899", emissive_strength=2.2, use_ao=False),
        "warm_bulb": sl.make_mat("IntWarmBulb", "#fff3c4", roughness=0.15, emissive_hex="#fbbf24", emissive_strength=2.4, use_ao=False),
        "tire": sl.make_mat("IntTire", "#1a1d24", roughness=0.88),
        "white": sl.make_mat("IntWhite", "#f1f5f9", roughness=0.36),
    }


def build_bed_luxury():
    sl.reset_scene()
    m = _mats()
    sl.add_box("BaseFrame", (2.16, 2.24, 0.34), (0, 0, 0.17), mat=m["walnut"], bevel=0.05)
    sl.add_box("Headboard", (2.28, 0.18, 1.32), (0, -1.08, 0.66), mat=m["fabric_navy"], bevel=0.08)
    sl.add_box("Mattress", (1.98, 2.04, 0.28), (0, 0.04, 0.46), mat=m["fabric_cream"], bevel=0.07)
    sl.add_box("Duvet", (2.06, 1.48, 0.18), (0, 0.36, 0.59), mat=m["fabric_navy"], bevel=0.07)
    for px in (-0.5, 0.5):
        sl.add_box(f"Pillow_{px}", (0.76, 0.42, 0.18), (px, -0.72, 0.67), rot=(0.14, 0, 0), mat=m["fabric_cream"], bevel=0.07)
    for sx in (-1.42, 1.42):
        sl.add_box(f"Nightstand_{sx}", (0.52, 0.44, 0.5), (sx, -0.82, 0.25), mat=m["walnut"], bevel=0.04)
        sl.add_cyl(f"LampBase_{sx}", 0.08, 0.12, 0.28, (sx, -0.82, 0.64), segments=10, mat=m["gold"])
        sl.add_cyl(f"LampShade_{sx}", 0.12, 0.18, 0.22, (sx, -0.82, 0.88), segments=12, mat=m["warm_bulb"])
    sl.export_glb(os.path.join(OUT_DIR, "int_bed_luxury.glb"), ao_rays=10, ao_dist=1.4)


def build_kitchen_island():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Cabinet", (2.6, 0.96, 0.86), (0, 0, 0.43), mat=m["walnut"], bevel=0.04)
    sl.add_box("Countertop", (2.78, 1.12, 0.1), (0, 0, 0.9), mat=m["marble"], bevel=0.03)
    sl.add_box("WaterL", (0.09, 1.1, 0.9), (-1.35, 0, 0.45), mat=m["marble"], bevel=0.02)
    sl.add_box("WaterR", (0.09, 1.1, 0.9), (1.35, 0, 0.45), mat=m["marble"], bevel=0.02)
    sl.add_box("Cooktop", (0.78, 0.52, 0.03), (-0.52, 0.02, 0.96), mat=m["steel"], bevel=0.01)
    sl.add_box("SinkBasin", (0.62, 0.44, 0.05), (0.62, 0.02, 0.94), mat=m["chrome"], bevel=0.01)
    sl.add_cyl("Faucet", 0.024, 0.03, 0.34, (0.62, -0.18, 1.11), segments=8, mat=m["chrome"])
    sl.add_box("FaucetSpout", (0.04, 0.22, 0.04), (0.62, -0.09, 1.26), mat=m["chrome"], bevel=0.01)
    sl.export_glb(os.path.join(OUT_DIR, "int_kitchen_island.glb"), ao_rays=10, ao_dist=1.4)


def build_tv_console():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Console", (2.6, 0.46, 0.48), (0, 0, 0.24), mat=m["walnut"], bevel=0.04)
    sl.add_box("TopSlab", (2.66, 0.5, 0.05), (0, 0, 0.5), mat=m["marble"], bevel=0.02)
    sl.add_box("Soundbar", (1.28, 0.12, 0.09), (0, 0.08, 0.57), mat=m["steel"], bevel=0.02)
    sl.add_box("TVBezel", (1.92, 0.08, 1.08), (0, -0.08, 1.32), mat=m["steel"], bevel=0.02)
    sl.add_box("TVScreen", (1.84, 0.04, 1.0), (0, -0.04, 1.32), mat=m["screen_cyan"], bevel=0.0)
    sl.add_cyl("Vase", 0.08, 0.11, 0.34, (-1.02, 0.0, 0.7), segments=10, mat=m["gold"])
    sl.export_glb(os.path.join(OUT_DIR, "int_tv_console.glb"), ao_rays=8, ao_dist=1.2)


def build_gaming_desk():
    sl.reset_scene()
    m = _mats()
    sl.add_box("DeskTop", (2.0, 0.82, 0.07), (0, 0, 0.75), mat=m["walnut"], bevel=0.02)
    for lx in (-0.9, 0.9):
        sl.add_box(f"Leg_{lx}", (0.08, 0.72, 0.72), (lx, 0, 0.36), mat=m["steel"], bevel=0.02)
    # Triple curved glowing monitors
    for mx, rot_z in ((-0.56, 0.26), (0.0, 0.0), (0.56, -0.26)):
        sl.add_box(f"Mon_{mx}", (0.56, 0.05, 0.34), (mx, -0.18 + abs(mx) * 0.12, 1.06), rot=(0, 0, rot_z), mat=m["steel"], bevel=0.01)
        sl.add_box(f"Scr_{mx}", (0.52, 0.02, 0.3), (mx, -0.15 + abs(mx) * 0.12, 1.06), rot=(0, 0, rot_z), mat=m["screen_cyan"], bevel=0.0)
    # RGB PC Tower
    sl.add_box("PCTower", (0.24, 0.48, 0.48), (0.82, -0.05, 1.02), mat=m["steel"], bevel=0.02)
    sl.add_box("PCGlow", (0.04, 0.36, 0.38), (0.7, -0.05, 1.02), mat=m["neon_pink"], bevel=0.0)
    sl.add_box("Keyboard", (0.48, 0.16, 0.03), (0, 0.14, 0.8), mat=m["neon_pink"], bevel=0.01)
    # Ergonomic gaming chair
    sl.add_cyl("ChairBase", 0.34, 0.34, 0.06, (0, 0.78, 0.06), segments=10, mat=m["steel"])
    sl.add_cyl("ChairPole", 0.04, 0.04, 0.42, (0, 0.78, 0.28), segments=8, mat=m["chrome"])
    sl.add_box("Seat", (0.54, 0.52, 0.11), (0, 0.76, 0.49), mat=m["leather"], bevel=0.04)
    sl.add_box("Back", (0.52, 0.11, 0.76), (0, 1.0, 0.88), rot=(0.12, 0, 0), mat=m["red_paint"], bevel=0.04)
    sl.export_glb(os.path.join(OUT_DIR, "int_gaming_desk.glb"), ao_rays=8, ao_dist=1.2)


def build_wardrobe():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Carcass", (2.2, 0.68, 2.35), (0, 0, 1.175), mat=m["walnut"], bevel=0.05)
    for dx in (-0.54, 0.54):
        sl.add_box(f"GlassDoor_{dx}", (1.02, 0.04, 2.18), (dx, 0.35, 1.18), mat=m["glass"], bevel=0.01)
    sl.add_box("LedStrip", (2.0, 0.06, 0.06), (0, 0.26, 2.24), mat=m["warm_bulb"], bevel=0.0)
    sl.add_box("CenterMull", (0.08, 0.08, 2.32), (0, 0.35, 1.18), mat=m["gold"], bevel=0.01)
    sl.export_glb(os.path.join(OUT_DIR, "int_wardrobe.glb"), ao_rays=8, ao_dist=1.2)


def build_slot_machine():
    sl.reset_scene()
    m = _mats()
    # Curved Vegas/Macau 3D video slot cabinet
    sl.add_box("BaseCab", (0.86, 0.66, 0.9), (0, 0, 0.45), mat=m["steel"], bevel=0.06)
    sl.add_box("Body", (0.84, 0.58, 1.12), (0, -0.05, 1.38), mat=m["gold"], bevel=0.06)
    sl.add_box("Screen", (0.72, 0.06, 0.84), (0, 0.24, 1.42), mat=m["screen_gold"], bevel=0.01)
    sl.add_box("ButtonDeck", (0.86, 0.34, 0.14), (0, 0.32, 0.92), rot=(-0.22, 0, 0), mat=m["neon_pink"], bevel=0.03)
    sl.add_box("Topper", (0.78, 0.22, 0.38), (0, -0.04, 2.1), mat=m["neon_pink"], bevel=0.05)
    for sx in (-0.43, 0.43):
        sl.add_box(f"LedTrim_{sx}", (0.05, 0.06, 1.8), (sx, 0.24, 1.15), mat=m["screen_cyan"], bevel=0.01)
    sl.export_glb(os.path.join(OUT_DIR, "int_slot_machine.glb"), ao_rays=8, ao_dist=1.0)


def build_roulette_table():
    sl.reset_scene()
    m = _mats()
    sl.add_box("PedL", (0.72, 0.86, 0.78), (-0.75, 0, 0.39), mat=m["walnut"], bevel=0.05)
    sl.add_box("PedR", (0.72, 0.86, 0.78), (0.75, 0, 0.39), mat=m["walnut"], bevel=0.05)
    sl.add_box("Frame", (2.8, 1.46, 0.14), (0, 0, 0.84), mat=m["walnut"], bevel=0.06)
    sl.add_box("Felt", (1.68, 1.24, 0.05), (0.44, 0, 0.92), mat=m["felt_green"], bevel=0.01)
    # Recessed wooden Roulette Wheel bowl & gold turret
    sl.add_cyl("WheelBowl", 0.48, 0.48, 0.16, (-0.82, 0, 0.94), segments=20, mat=m["walnut"])
    sl.add_cyl("WheelRim", 0.38, 0.38, 0.18, (-0.82, 0, 0.95), segments=18, mat=m["gold"])
    sl.add_cyl("Turret", 0.05, 0.11, 0.26, (-0.82, 0, 1.06), segments=10, mat=m["gold"])
    sl.export_glb(os.path.join(OUT_DIR, "int_roulette_table.glb"), ao_rays=8, ao_dist=1.2)


def build_baccarat_table():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Base", (2.2, 0.85, 0.76), (0, 0, 0.38), mat=m["walnut"], bevel=0.06)
    sl.add_box("Armrest", (2.75, 1.45, 0.14), (0, 0, 0.84), mat=m["leather"], bevel=0.08)
    sl.add_box("Felt", (2.38, 1.12, 0.05), (0, 0, 0.92), mat=m["felt_red"], bevel=0.02)
    sl.add_box("ChipTray", (0.58, 0.24, 0.07), (0, -0.34, 0.95), mat=m["gold"], bevel=0.02)
    sl.export_glb(os.path.join(OUT_DIR, "int_baccarat_table.glb"), ao_rays=8, ao_dist=1.2)


def build_chandelier():
    sl.reset_scene()
    m = _mats()
    sl.add_cyl("Chain", 0.06, 0.06, 1.2, (0, 0, 2.2), segments=8, mat=m["gold"])
    sl.add_torus("RingBig", major_r=1.55, minor_r=0.07, major_segs=24, minor_segs=8, loc=(0, 0, 0.6), mat=m["gold"])
    sl.add_torus("RingMid", major_r=0.95, minor_r=0.06, major_segs=20, minor_segs=8, loc=(0, 0, 1.15), mat=m["gold"])
    for k in range(12):
        ang = (k / 12.0) * math.tau
        sl.add_sphere(f"BulbB_{k}", radius=0.11, loc=(math.cos(ang) * 1.55, math.sin(ang) * 1.55, 0.72), subdivisions=1, mat=m["warm_bulb"])
    for k in range(8):
        ang = (k / 8.0) * math.tau
        sl.add_sphere(f"BulbM_{k}", radius=0.095, loc=(math.cos(ang) * 0.95, math.sin(ang) * 0.95, 1.26), subdivisions=1, mat=m["warm_bulb"])
    sl.add_sphere("CenterGlow", radius=0.22, loc=(0, 0, 0.35), subdivisions=1, mat=m["warm_bulb"])
    sl.export_glb(os.path.join(OUT_DIR, "int_chandelier.glb"), ao_rays=6, ao_dist=1.2)


def build_car_lift():
    sl.reset_scene()
    m = _mats()
    for sx in (-1.55, 1.55):
        sl.add_box(f"Post_{sx}", (0.28, 0.32, 3.65), (sx, 0, 1.825), mat=m["red_paint"], bevel=0.03)
        sl.add_box(f"Pad_{sx}", (0.52, 0.56, 0.08), (sx, 0, 0.04), mat=m["steel"], bevel=0.01)
        for ay in (-0.62, 0.62):
            sl.add_box(f"Arm_{sx}_{ay}", (0.95, 0.14, 0.1), (sx * 0.62, ay, 0.28), mat=m["steel"], bevel=0.02)
    sl.add_box("CrossBeam", (3.38, 0.28, 0.22), (0, 0, 3.68), mat=m["red_paint"], bevel=0.03)
    sl.export_glb(os.path.join(OUT_DIR, "int_car_lift.glb"), ao_rays=8, ao_dist=1.2)


def build_tool_cabinet():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Chest", (1.35, 0.56, 1.05), (0, 0, 0.6), mat=m["red_paint"], bevel=0.04)
    sl.add_box("TopWork", (1.38, 0.58, 0.06), (0, 0, 1.15), mat=m["oak"], bevel=0.02)
    for rz in (0.3, 0.52, 0.74, 0.96):
        sl.add_box(f"DrawerPull_{rz}", (1.12, 0.04, 0.04), (0, 0.3, rz), mat=m["chrome"], bevel=0.01)
    for wx in (-0.54, 0.54):
        for wy in (-0.2, 0.2):
            sl.add_cyl(f"W_{wx}_{wy}", 0.07, 0.07, 0.06, (wx, wy, 0.07), rot=(0, math.pi / 2, 0), segments=8, mat=m["tire"])
    sl.export_glb(os.path.join(OUT_DIR, "int_tool_cabinet.glb"), ao_rays=8, ao_dist=0.9)


def build_reception_bar():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Body", (3.4, 0.92, 1.02), (0, 0, 0.51), mat=m["walnut"], bevel=0.08)
    sl.add_box("MarbleTop", (3.56, 1.08, 0.1), (0, 0, 1.06), mat=m["marble"], bevel=0.04)
    sl.add_box("KickNeon", (3.28, 0.06, 0.08), (0, 0.45, 0.08), mat=m["screen_gold"], bevel=0.0)
    # Minimalist espresso / reception monitor accent
    sl.add_box("PosScreen", (0.48, 0.06, 0.32), (0.85, -0.1, 1.32), mat=m["steel"], bevel=0.01)
    sl.add_box("PosGlow", (0.42, 0.02, 0.26), (0.85, -0.06, 1.32), mat=m["screen_cyan"], bevel=0.0)
    sl.export_glb(os.path.join(OUT_DIR, "int_reception_bar.glb"), ao_rays=8, ao_dist=1.2)


def build_gym_treadmill():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Deck", (0.86, 1.88, 0.22), (0, 0, 0.11), mat=m["steel"], bevel=0.04)
    for sx in (-0.36, 0.36):
        sl.add_box(f"Mast_{sx}", (0.1, 0.16, 1.32), (sx, -0.76, 0.78), rot=(-0.22, 0, 0), mat=m["steel"], bevel=0.02)
    sl.add_box("Console", (0.78, 0.34, 0.28), (0, -0.9, 1.42), rot=(-0.45, 0, 0), mat=m["steel"], bevel=0.03)
    sl.add_box("Screen", (0.52, 0.04, 0.22), (0, -0.82, 1.48), rot=(-0.45, 0, 0), mat=m["screen_cyan"], bevel=0.0)
    sl.export_glb(os.path.join(OUT_DIR, "int_gym_treadmill.glb"), ao_rays=8, ao_dist=1.0)


def build_shelf_cooler():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Cabinet", (2.4, 0.72, 2.25), (0, 0, 1.125), mat=m["white"], bevel=0.05)
    sl.add_box("HeaderGlow", (2.36, 0.14, 0.24), (0, 0.32, 2.12), mat=m["screen_cyan"], bevel=0.02)
    for sz in (0.45, 0.92, 1.38, 1.78):
        sl.add_box(f"Shelf_{sz}", (2.22, 0.54, 0.05), (0, 0.04, sz), mat=m["chrome"], bevel=0.01)
    for dx in (-0.75, 0.0, 0.75):
        sl.add_box(f"Door_{dx}", (0.72, 0.04, 1.78), (dx, 0.36, 1.04), mat=m["glass"], bevel=0.01)
    sl.export_glb(os.path.join(OUT_DIR, "int_shelf_cooler.glb"), ao_rays=8, ao_dist=1.2)


def main():
    builders = [
        build_bed_luxury,
        build_kitchen_island,
        build_tv_console,
        build_gaming_desk,
        build_wardrobe,
        build_slot_machine,
        build_roulette_table,
        build_baccarat_table,
        build_chandelier,
        build_car_lift,
        build_tool_cabinet,
        build_reception_bar,
        build_gym_treadmill,
        build_shelf_cooler,
    ]
    for fn in builders:
        fn()
    print(f"[DONE] Generated {len(builders)} Interior Hero GLBs in {OUT_DIR}")


if __name__ == "__main__":
    main()
