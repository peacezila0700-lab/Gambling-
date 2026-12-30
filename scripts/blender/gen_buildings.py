"""
Root-Cause Overhaul: Generates 13 Cohesive Modern-Bangkok Architectural GLBs in Blender 4.0.2
Optimized for Xiaomi Pad 6 (Adreno 650 TBDR):
  - Strictly 4-5 materials per building -> <= 5 primitives/draw calls per GLB!
  - Grounded dark-granite retail podiums & canopies (zero floating boxes!)
  - Realistic muted Bangkok palette (travertine, warm stucco, dark charcoal mullions,
    deep architectural slate-navy glass, muted terracotta/burgundy/forest awnings)
  - Replaces cartoonish green dome civic_hall with a sleek Modern Bangkok Cultural Pavilion
  - Stronger base-to-mid raytraced BVH Ambient Occlusion baked into COLOR_0

Run: blender --background --python scripts/blender/gen_buildings.py
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "buildings"))


def _bkk_mats():
    """Cohesive modern-Bangkok architectural materials. Each builder uses ONLY 4-5 of these!"""
    return {
        # Structural walls / facades
        "travertine": sl.make_mat("BkkTravertine", "#d9d1c3", roughness=0.72),
        "stucco": sl.make_mat("BkkWarmStucco", "#cfc5b4", roughness=0.76),
        "concrete": sl.make_mat("BkkArchConcrete", "#7c8490", roughness=0.78),
        "terracotta": sl.make_mat("BkkTerracotta", "#a85a44", roughness=0.68),
        "sage": sl.make_mat("BkkMutedSage", "#5c706a", roughness=0.74),
        "ochre": sl.make_mat("BkkMutedOchre", "#b88c52", roughness=0.72),
        # Grounding & structural trim (dark anodized bronze/steel & granite plinth)
        "granite": sl.make_mat("BkkDarkGranite", "#252b34", roughness=0.52, metallic=0.12),
        "bronze": sl.make_mat("BkkAnodizedBronze", "#3d352e", roughness=0.38, metallic=0.68),
        "teak": sl.make_mat("BkkWarmTeak", "#6d482f", roughness=0.62),
        "steel": sl.make_mat("BkkDarkSteel", "#1e2530", roughness=0.36, metallic=0.76),
        # Glazing & warm interior accents (restrained for crisp daylight + rich night glow)
        "glass": sl.make_mat("BkkArchGlass", "#1d344c", roughness=0.14, metallic=0.52, coat_weight=0.82, use_ao=False),
        "glass_warm": sl.make_mat("BkkLitWarm", "#f6d59c", roughness=0.22, emissive_hex="#e6a94e", emissive_strength=1.15, use_ao=False),
        # Shopfront awnings & muted accents
        "awning_burgundy": sl.make_mat("BkkAwningBurgundy", "#7f2d36", roughness=0.70),
        "awning_forest": sl.make_mat("BkkAwningForest", "#245446", roughness=0.70),
        "awning_navy": sl.make_mat("BkkAwningNavy", "#243b59", roughness=0.70),
        "water": sl.make_mat("BkkPoolWater", "#1b6f8a", roughness=0.12, metallic=0.15, use_ao=False),
        "foliage": sl.make_mat("BkkPlanterFoliage", "#2d5a37", roughness=0.78),
    }


def _add_rooftop_mechanical(m, x, y, z_top, w, d, steel_key="steel", wall_key="concrete"):
    """Grounded rooftop elevator core & AC chillers for realistic aerial skyline silhouettes."""
    sl.add_box("MechCore", (w * 0.42, d * 0.42, 3.2), (x, y, z_top + 1.6), mat=m[wall_key], bevel=0.08)
    sl.add_box("MechCap", (w * 0.45, d * 0.45, 0.35), (x, y, z_top + 3.35), mat=m[steel_key], bevel=0.04)
    sl.add_ac_unit("RtChillerA", (x - w * 0.28, y + d * 0.16, z_top + 0.36), m[wall_key], m[steel_key])
    sl.add_ac_unit("RtChillerB", (x - w * 0.28, y - d * 0.12, z_top + 0.36), m[wall_key], m[steel_key])


def build_office_tower_glass():
    """Modern Silom/Sathorn curtain-wall glass tower. Materials: 5 (granite, steel, travertine, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    # Grounded dark granite retail podium + entry colonnade
    sl.add_box("Podium", (22.0, 20.0, 6.4), (0, 0, 3.2), mat=m["granite"], bevel=0.14)
    sl.add_box("PodiumCornice", (22.6, 20.6, 0.55), (0, 0, 6.55), mat=m["travertine"], bevel=0.06)
    sl.add_box("EntryCanopy", (13.0, 4.4, 0.48), (0, 11.6, 4.8), mat=m["steel"], bevel=0.06)
    for sx in (-5.2, 5.2):
        sl.add_cyl(f"PodCol_{sx}", 0.32, 0.36, 4.6, (sx, 12.8, 2.3), segments=8, mat=m["steel"])
    sl.add_recessed_window_band("PodWin", 22.05, 20.05, 2.75, 4.2, m["glass_warm"], m["steel"], mullion_step=4.0, lit_mat=m["glass"], lit_prob=0.42, seed=2)

    # Lower glass shaft with horizontal architectural spandrels & vertical steel fins
    sl.add_box("Shaft1", (17.6, 16.0, 26.0), (0, 0, 19.6), mat=m["glass"], bevel=0.10)
    for fl in range(6):
        zc = 9.0 + fl * 4.15
        sl.add_box(f"Spandrel1_{fl}", (18.1, 16.5, 0.88), (0, 0, zc), mat=m["steel"], bevel=0.04)
        sl.add_recessed_window_band(f"S1Lit_{fl}", 17.65, 16.05, zc + 1.95, 2.4, m["glass"], m["steel"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.22, seed=10 + fl, faces=('N', 'S'))

    for i in range(-3, 4):
        fx = i * 2.55
        sl.add_box(f"FinN_{i}", (0.28, 0.56, 26.4), (fx, 8.2, 19.8), mat=m["travertine"], bevel=0.03)
        sl.add_box(f"FinS_{i}", (0.28, 0.56, 26.4), (fx, -8.2, 19.8), mat=m["travertine"], bevel=0.03)

    # Upper setback crown tower
    sl.add_box("Shaft2", (13.6, 12.4, 15.0), (0, 0, 40.1), mat=m["glass"], bevel=0.10)
    for fl in range(3):
        zc = 35.4 + fl * 4.35
        sl.add_box(f"Spandrel2_{fl}", (14.1, 12.9, 0.82), (0, 0, zc), mat=m["steel"], bevel=0.04)
    sl.add_box("CrownFrame", (14.4, 13.2, 1.8), (0, 0, 48.0), mat=m["steel"], bevel=0.09)
    sl.add_box("CrownBand", (14.6, 13.4, 0.42), (0, 0, 48.6), mat=m["glass_warm"], bevel=0.02)
    sl.add_box("MechPent", (7.4, 6.2, 3.6), (0, 0, 50.6), mat=m["granite"], bevel=0.08)
    sl.add_cyl("Spire", 0.08, 0.36, 7.5, (0, 0, 56.0), segments=6, mat=m["steel"])

    sl.export_glb(os.path.join(OUT_DIR, "office_tower_glass.glb"), ao_rays=10, ao_dist=4.2)


def build_office_tower_deco():
    """Refined Bangkok limestone & bronze corporate tower. Materials: 5 (granite, travertine, bronze, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("BasePlinth", (22.0, 20.0, 6.8), (0, 0, 3.4), mat=m["granite"], bevel=0.14)
    sl.add_box("ArchFrame", (10.6, 1.5, 5.4), (0, 10.1, 2.7), mat=m["bronze"], bevel=0.08)
    sl.add_box("ArchGlass", (8.2, 0.45, 4.6), (0, 10.3, 2.3), mat=m["glass_warm"], bevel=0.0)

    sl.add_box("Tier1", (18.6, 16.6, 24.4), (0, 0, 19.0), mat=m["travertine"], bevel=0.12)
    for cx in (-7.4, -3.7, 0.0, 3.7, 7.4):
        sl.add_box(f"PilN_{cx}", (0.85, 0.72, 24.8), (cx, 8.4, 19.2), mat=m["travertine"], bevel=0.05)
        sl.add_box(f"PilS_{cx}", (0.85, 0.72, 24.8), (cx, -8.4, 19.2), mat=m["travertine"], bevel=0.05)
    for fl in range(5):
        sl.add_recessed_window_band(f"Deco1_{fl}", 18.65, 16.65, 10.2 + fl * 4.4, 2.5, m["glass"], m["bronze"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.28, seed=21 + fl)

    sl.add_box("Tier2", (13.8, 12.6, 12.4), (0, 0, 37.4), mat=m["travertine"], bevel=0.12)
    sl.add_box("Belt1", (14.4, 13.2, 0.75), (0, 0, 43.8), mat=m["bronze"], bevel=0.06)
    for fl in range(2):
        sl.add_recessed_window_band(f"Deco2_{fl}", 13.85, 12.65, 34.8 + fl * 4.6, 2.6, m["glass"], m["bronze"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.3, seed=31 + fl)
    sl.add_box("Tier3", (9.2, 8.4, 6.4), (0, 0, 47.2), mat=m["granite"], bevel=0.10)
    sl.add_cyl("Finial", 0.22, 3.2, 5.2, (0, 0, 53.0), segments=4, rot=(0, 0, math.pi / 4), mat=m["bronze"])

    sl.export_glb(os.path.join(OUT_DIR, "office_tower_deco.glb"), ao_rays=10, ao_dist=4.2)


def build_hotel_resort_tower():
    """Riverside/Sukhumvit luxury hotel tower with cantilevered balconies. Materials: 5 (granite, travertine, teak, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("LobbyPod", (24.0, 18.0, 6.2), (0, 0, 3.1), mat=m["granite"], bevel=0.14)
    sl.add_box("PorteCanopy", (13.6, 5.8, 0.62), (0, 11.4, 4.75), mat=m["teak"], bevel=0.08)
    for px in (-5.4, 5.4):
        sl.add_cyl(f"PorteCol_{px}", 0.36, 0.42, 4.5, (px, 13.6, 2.25), segments=10, mat=m["granite"])
    sl.add_recessed_window_band("LobbyG", 24.05, 18.05, 2.8, 4.4, m["glass_warm"], m["granite"], mullion_step=4.6, lit_mat=m["glass"], lit_prob=0.35, seed=3)

    sl.add_box("HotelBody", (19.0, 12.6, 30.0), (0, 0, 21.2), mat=m["travertine"], bevel=0.12)
    for fl in range(7):
        zc = 8.8 + fl * 4.0
        sl.add_box(f"BalcN_{fl}", (19.6, 1.75, 0.32), (0, 6.9, zc - 1.35), mat=m["teak"], bevel=0.04)
        sl.add_box(f"RailN_{fl}", (19.4, 0.14, 0.90), (0, 7.65, zc - 0.78), mat=m["glass"], bevel=0.0)
        sl.add_box(f"BalcS_{fl}", (19.6, 1.75, 0.32), (0, -6.9, zc - 1.35), mat=m["teak"], bevel=0.04)
        sl.add_box(f"RailS_{fl}", (19.4, 0.14, 0.90), (0, -7.65, zc - 0.78), mat=m["glass"], bevel=0.0)
        sl.add_recessed_window_band(f"HF{fl}", 19.05, 12.65, zc, 2.5, m["glass"], m["granite"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.32, seed=55 + fl, faces=('N', 'S'))

    sl.add_box("RoofDeck", (19.8, 13.6, 1.3), (0, 0, 36.85), mat=m["granite"], bevel=0.10)
    sl.add_box("PergolaTop", (6.2, 6.4, 0.38), (-5.8, 0, 40.5), mat=m["teak"], bevel=0.05)
    for lx in (-8.2, -3.4):
        for ly in (-2.6, 2.6):
            sl.add_box(f"PP_{lx}_{ly}", (0.32, 0.32, 3.0), (lx, ly, 38.9), mat=m["granite"], bevel=0.03)
    sl.add_box("SkyCore", (6.4, 5.8, 3.2), (5.2, -1.8, 39.0), mat=m["travertine"], bevel=0.08)

    sl.export_glb(os.path.join(OUT_DIR, "hotel_resort_tower.glb"), ao_rays=10, ao_dist=3.8)


def build_condo_highrise():
    """Contemporary Sukhumvit residential tower. Materials: 5 (concrete, stucco, steel, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Pod", (20.0, 18.0, 5.6), (0, 0, 2.8), mat=m["concrete"], bevel=0.12)
    sl.add_box("PodTrim", (20.4, 18.4, 0.48), (0, 0, 5.7), mat=m["steel"], bevel=0.04)
    sl.add_box("Body", (17.2, 15.2, 30.0), (0, 0, 20.8), mat=m["stucco"], bevel=0.12)
    for fl in range(8):
        zc = 7.8 + fl * 3.55
        shift = 0.65 if fl % 2 == 0 else -0.65
        sl.add_box(f"SlabN_{fl}", (15.4, 1.55, 0.30), (shift, 8.1, zc - 1.25), mat=m["concrete"], bevel=0.04)
        sl.add_box(f"SlabS_{fl}", (15.4, 1.55, 0.30), (-shift, -8.1, zc - 1.25), mat=m["concrete"], bevel=0.04)
        sl.add_box(f"RailN_{fl}", (15.1, 0.14, 0.90), (shift, 8.72, zc - 0.68), mat=m["glass"], bevel=0.0)
        sl.add_recessed_window_band(f"CF{fl}", 17.25, 15.25, zc, 2.3, m["glass"], m["steel"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.30, seed=80 + fl)

    sl.add_box("RoofParapet", (18.0, 16.0, 1.1), (0, 0, 36.2), mat=m["steel"], bevel=0.08)
    _add_rooftop_mechanical(m, 2.5, -1.5, 36.75, 14, 12, steel_key="steel", wall_key="concrete")
    sl.export_glb(os.path.join(OUT_DIR, "condo_highrise.glb"), ao_rays=10, ao_dist=3.8)


def build_shopping_mall():
    """Siam-style architectural lifestyle mall podium. Materials: 5 (granite, travertine, teak, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Base", (30.0, 22.0, 12.2), (0, 0, 6.1), mat=m["travertine"], bevel=0.14)
    sl.add_box("PlinthBand", (30.4, 22.4, 1.1), (0, 0, 0.55), mat=m["granite"], bevel=0.06)
    sl.add_recessed_window_band("GF", 30.1, 22.1, 3.0, 4.2, m["glass"], m["granite"], mullion_step=4.8, lit_mat=m["glass_warm"], lit_prob=0.52, seed=12)
    for lx in range(-12, 13, 2):
        sl.add_box(f"Louver_{lx}", (0.34, 0.85, 5.6), (lx, 11.3, 8.7), mat=m["teak"], bevel=0.04)
    sl.add_box("Marquee", (16.5, 4.4, 0.9), (0, 12.8, 5.8), mat=m["granite"], bevel=0.08)
    sl.add_box("TopCap", (30.5, 22.5, 0.65), (0, 0, 12.4), mat=m["granite"], bevel=0.06)
    sl.add_box("AtriumSky", (17.5, 9.2, 2.2), (0, 0, 13.7), mat=m["glass"], bevel=0.12)
    sl.add_box("AtriumFrame", (18.2, 9.8, 0.55), (0, 0, 14.9), mat=m["granite"], bevel=0.05)
    sl.export_glb(os.path.join(OUT_DIR, "shopping_mall.glb"), ao_rays=10, ao_dist=3.2)


def build_bangkok_shophouse_a():
    """Authentic 3-bay Bangkok streetwall shophouse row. Materials: 5 (stucco, granite, awning_burgundy, glass, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    unit_w = 5.4
    for i in range(3):
        cx = (i - 1) * unit_w
        sl.add_box(f"Unit_{i}", (unit_w - 0.06, 11.4, 11.6), (cx, 0, 5.8), mat=m["stucco"], bevel=0.08)
        sl.add_box(f"BasePlinth_{i}", (unit_w + 0.02, 11.55, 0.65), (cx, 0, 0.32), mat=m["granite"], bevel=0.04)
        sl.add_box(f"Parapet_{i}", (unit_w + 0.08, 11.8, 0.72), (cx, 0, 11.9), mat=m["granite"], bevel=0.05)
        sl.add_box(f"ShopG_{i}", (unit_w - 0.85, 0.25, 3.0), (cx, 5.72, 1.95), mat=m["glass_warm"] if i != 1 else m["glass"], bevel=0.0)
        sl.add_box(f"Awn_{i}", (unit_w - 0.18, 2.5, 0.24), (cx, 6.75, 3.65), rot=(0.24, 0, 0), mat=m["awning_burgundy"], bevel=0.03)
        for fl, zc in enumerate((6.1, 9.2)):
            sl.add_box(f"Win_{i}_{fl}", (2.9, 0.24, 1.8), (cx, 5.70, zc), mat=m["glass_warm"] if (fl == 0 and i == 2) else m["glass"], bevel=0.0)
            sl.add_box(f"Balc_{i}_{fl}", (3.4, 0.95, 0.22), (cx, 6.08, zc - 0.95), mat=m["granite"], bevel=0.03)
            sl.add_box(f"Rail_{i}_{fl}", (3.3, 0.12, 0.72), (cx, 6.48, zc - 0.48), mat=m["granite"], bevel=0.02)
            sl.add_ac_unit(f"AC_{i}_{fl}", (cx + 1.9, 5.88, zc - 0.15), m["stucco"], m["granite"])
        sl.add_box(f"Sign_{i}", (0.24, 1.15, 2.8), (cx - unit_w * 0.42, 6.55, 7.6), mat=m["awning_burgundy"], bevel=0.02)
    sl.export_glb(os.path.join(OUT_DIR, "bangkok_shophouse_a.glb"), ao_rays=10, ao_dist=2.8)


def build_bangkok_shophouse_b():
    """4-story Charoenkrung/Yaowarat corner heritage shophouse. Materials: 5 (sage, travertine, awning_forest, granite, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Main", (13.4, 12.2, 15.2), (0, 0, 7.6), mat=m["sage"], bevel=0.12)
    sl.add_box("Plinth", (13.7, 12.5, 0.85), (0, 0, 0.42), mat=m["granite"], bevel=0.05)
    sl.add_box("Cornice", (14.1, 12.9, 0.95), (0, 0, 15.5), mat=m["travertine"], bevel=0.07)
    for cx in (-5.6, -1.8, 1.8, 5.6):
        sl.add_box(f"Pil_{cx}", (0.52, 0.45, 14.8), (cx, 6.18, 7.6), mat=m["travertine"], bevel=0.04)
    for fl in range(3):
        sl.add_recessed_window_band(f"SHB_{fl}", 13.45, 12.25, 6.2 + fl * 3.4, 1.95, m["granite"], m["travertine"], mullion_step=3.8, lit_mat=m["glass_warm"], lit_prob=0.38, seed=90 + fl)
    sl.add_box("CornerAwning", (14.8, 13.6, 0.30), (0, 0, 3.85), mat=m["awning_forest"], bevel=0.05)
    sl.add_box("ShopfrontGlow", (11.4, 0.28, 3.0), (0, 6.15, 1.85), mat=m["glass_warm"], bevel=0.0)
    sl.add_cyl("WaterTank", 0.88, 0.88, 1.9, (-3.4, -2.5, 16.9), segments=10, mat=m["granite"])
    sl.add_ac_unit("RTAC1", (2.8, -1.8, 16.3), m["travertine"], m["granite"])
    sl.export_glb(os.path.join(OUT_DIR, "bangkok_shophouse_b.glb"), ao_rays=10, ao_dist=3.0)


def build_thai_convenience_store():
    """Clean modern Thai convenience corner store. Materials: 5 (travertine, granite, awning_forest, terracotta, glass_warm)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Pad", (14.8, 11.8, 0.30), (0, 0, 0.15), mat=m["granite"], bevel=0.04)
    sl.add_box("Shell", (13.2, 9.4, 4.4), (0, -0.4, 2.5), mat=m["travertine"], bevel=0.08)
    sl.add_box("CanopyBase", (14.2, 10.8, 0.90), (0, 0.1, 4.85), mat=m["granite"], bevel=0.06)
    sl.add_box("StripeTop", (14.3, 10.9, 0.26), (0, 0.1, 5.15), mat=m["awning_forest"], bevel=0.0)
    sl.add_box("StripeBot", (14.3, 10.9, 0.24), (0, 0.1, 4.62), mat=m["terracotta"], bevel=0.0)
    sl.add_box("FrontGlass", (11.2, 0.25, 3.2), (0, 4.35, 2.0), mat=m["glass_warm"], bevel=0.0)
    for bx in (-5.2, -2.6, 2.6, 5.2):
        sl.add_cyl(f"Bollard_{bx}", 0.12, 0.14, 0.85, (bx, 5.35, 0.58), segments=8, mat=m["granite"])
    sl.add_ac_unit("AC1", (-3.5, -2.0, 5.65), m["travertine"], m["granite"])
    sl.export_glb(os.path.join(OUT_DIR, "thai_convenience_store.glb"), ao_rays=10, ao_dist=2.2)


def build_bistro_restaurant():
    """Warm Thai cafe & bistro with teak pergola. Materials: 5 (teak, stucco, terracotta, glass_warm, foliage)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Deck", (16.0, 14.0, 0.35), (0, 0, 0.175), mat=m["teak"], bevel=0.05)
    sl.add_box("DiningHall", (13.4, 8.8, 5.0), (0, -2.0, 2.85), mat=m["stucco"], bevel=0.10)
    sl.add_recessed_window_band("BistroG", 13.5, 8.9, 2.4, 3.2, m["glass_warm"], m["teak"], mullion_step=3.8, lit_mat=m["glass_warm"], lit_prob=0.8, seed=7)
    sl.add_hipped_roof("Roof", 15.2, 10.6, 2.5, loc=(0, -2.0, 5.3), mat=m["terracotta"], ridge_ratio=0.55)
    for px in (-6.2, -2.0, 2.0, 6.2):
        sl.add_box(f"Post_{px}", (0.28, 0.28, 3.5), (px, 5.6, 2.1), mat=m["teak"], bevel=0.03)
    for ry in (3.0, 3.9, 4.8, 5.7):
        sl.add_box(f"Slat_{ry}", (13.6, 0.22, 0.22), (0, ry, 3.9), mat=m["teak"], bevel=0.02)
    for px in (-6.4, 6.4):
        sl.add_box(f"PlantBox_{px}", (1.8, 4.2, 0.65), (px, 4.0, 0.68), mat=m["stucco"], bevel=0.04)
        sl.add_sphere(f"Bush_{px}", radius=0.82, scale=(1.0, 1.8, 0.7), loc=(px, 4.0, 1.35), subdivisions=1, mat=m["foliage"], jitter=0.18, seed=int(abs(px)))
    sl.export_glb(os.path.join(OUT_DIR, "bistro_restaurant.glb"), ao_rays=10, ao_dist=2.4)


def build_civic_hall():
    """
    REPLACES cartoonish green dome!
    Sleek Modern Bangkok Cultural & Civic Pavilion (travertine podium, bronze colonnade,
    recessed charcoal-glass atrium hall, wide cantilevered teak overhang roof + skylight).
    Materials: 5 (granite, travertine, bronze, teak, glass).
    """
    sl.reset_scene()
    m = _bkk_mats()
    # Grounded stepped granite & travertine plinth
    sl.add_box("Step1", (25.0, 19.0, 0.55), (0, 0, 0.275), mat=m["granite"], bevel=0.07)
    sl.add_box("Step2", (23.2, 17.2, 0.55), (0, 0, 0.825), mat=m["travertine"], bevel=0.06)

    # Recessed modern glass & travertine atrium pavilion
    sl.add_box("AtriumCore", (19.0, 13.0, 9.6), (0, -0.4, 5.9), mat=m["glass"], bevel=0.10)
    sl.add_box("RearWall", (19.4, 2.2, 9.8), (0, -5.8, 6.0), mat=m["travertine"], bevel=0.08)

    # Rhythmic perimeter bronze architectural fins / colonnade
    for cx in (-8.4, -5.6, -2.8, 0.0, 2.8, 5.6, 8.4):
        sl.add_box(f"ColF_{cx}", (0.58, 0.76, 9.6), (cx, 6.45, 5.9), mat=m["bronze"], bevel=0.04)
        sl.add_box(f"ColB_{cx}", (0.58, 0.76, 9.6), (cx, -7.15, 5.9), mat=m["bronze"], bevel=0.04)
    for cy in (-3.6, -0.4, 2.8):
        sl.add_box(f"ColL_{cy}", (0.76, 0.58, 9.6), (-9.85, cy, 5.9), mat=m["bronze"], bevel=0.04)
        sl.add_box(f"ColR_{cy}", (0.76, 0.58, 9.6), (9.85, cy, 5.9), mat=m["bronze"], bevel=0.04)

    # Dramatic cantilevered modernist Thai roof overhang (teak soffit + dark bronze fascia)
    sl.add_box("RoofSoffit", (24.4, 18.2, 0.45), (0, -0.3, 10.95), mat=m["teak"], bevel=0.05)
    sl.add_box("RoofFascia", (25.2, 19.0, 1.05), (0, -0.3, 11.65), mat=m["bronze"], bevel=0.08)

    # Elevated clerestory skylight crown (clean architectural silhouette — NO green dome!)
    sl.add_box("ClerestoryGlass", (11.6, 6.8, 2.1), (0, -0.3, 13.1), mat=m["glass"], bevel=0.06)
    sl.add_box("ClerestoryRoof", (13.4, 8.4, 0.58), (0, -0.3, 14.35), mat=m["travertine"], bevel=0.06)
    sl.export_glb(os.path.join(OUT_DIR, "civic_hall.glb"), ao_rays=10, ao_dist=3.5)


def build_modern_tropical_villa():
    """Contemporary Bangkok tropical villa. Materials: 5 (travertine, stucco, teak, terracotta, glass)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Plinth", (18.5, 16.0, 0.45), (0, 0, 0.225), mat=m["travertine"], bevel=0.05)
    sl.add_box("GF", (13.0, 10.0, 3.8), (-1.8, -1.2, 2.35), mat=m["stucco"], bevel=0.09)
    sl.add_box("GFGlass", (9.2, 0.3, 3.0), (-1.8, 3.85, 1.95), mat=m["glass"], bevel=0.0)
    sl.add_box("CarportRoof", (5.6, 7.6, 0.38), (6.1, 0.2, 3.65), mat=m["teak"], bevel=0.05)
    sl.add_cyl("CPPost", 0.17, 0.19, 3.2, (8.4, 3.4, 2.05), segments=8, mat=m["teak"])
    sl.add_box("UF", (14.4, 11.0, 3.6), (-0.8, -1.0, 6.05), mat=m["travertine"], bevel=0.09)
    sl.add_box("UFGlass", (10.5, 0.3, 2.6), (-0.8, 4.55, 5.95), mat=m["glass"], bevel=0.0)
    sl.add_box("BalcSlab", (11.5, 1.5, 0.28), (-0.8, 5.1, 4.55), mat=m["teak"], bevel=0.04)
    sl.add_box("BalcRail", (11.3, 0.12, 0.88), (-0.8, 5.75, 5.1), mat=m["glass"], bevel=0.0)
    sl.add_hipped_roof("VillaRoof", 16.6, 13.0, 2.8, loc=(-0.8, -1.0, 7.85), mat=m["terracotta"], ridge_ratio=0.45)
    sl.export_glb(os.path.join(OUT_DIR, "modern_tropical_villa.glb"), ao_rays=10, ao_dist=2.6)


def build_warehouse_industrial():
    """Modern logistics/studio warehouse with sawtooth bays. Materials: 4 (concrete, steel, ochre, glass)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("Slab", (22.0, 16.0, 0.35), (0, 0, 0.175), mat=m["concrete"], bevel=0.04)
    sl.add_box("Hall", (20.4, 14.2, 7.4), (0, 0, 4.05), mat=m["concrete"], bevel=0.10)
    for i in range(-1, 2):
        prof = [(-3.1, 0.0), (3.1, 0.0), (3.1, 2.6)]
        sl.add_arch_prism(f"Saw_{i}", prof, 20.6, axis='X', loc=(0, i * 4.7, 7.75), mat=m["steel"], bevel=0.04)
        sl.add_box(f"Clerestory_{i}", (19.6, 0.25, 2.0), (0, i * 4.7 + 3.05, 8.95), mat=m["glass"], bevel=0.0)
    for dx in (-4.8, 4.8):
        sl.add_box(f"DockDoor_{dx}", (4.8, 0.32, 4.2), (dx, 7.18, 2.45), mat=m["steel"], bevel=0.04)
        sl.add_box(f"DockHood_{dx}", (5.8, 2.4, 0.32), (dx, 8.2, 4.75), mat=m["ochre"], bevel=0.03)
    sl.add_cyl("Vent1", 0.62, 0.68, 2.4, (-7.0, -5.0, 8.8), segments=8, mat=m["steel"])
    sl.add_cyl("Vent2", 0.62, 0.68, 2.4, (7.0, -5.0, 8.8), segments=8, mat=m["steel"])
    sl.export_glb(os.path.join(OUT_DIR, "warehouse_industrial.glb"), ao_rays=10, ao_dist=2.8)


def build_fountain_plaza():
    """Refined granite urban fountain plaza. Materials: 5 (granite, travertine, water, bronze, foliage)."""
    sl.reset_scene()
    m = _bkk_mats()
    sl.add_box("PlazaPad", (20.0, 20.0, 0.28), (0, 0, 0.14), mat=m["granite"], bevel=0.08)
    sl.add_cyl("OuterBasin", 5.2, 5.5, 0.80, (0, 0, 0.68), segments=20, mat=m["travertine"], bevel=0.04)
    sl.add_cyl("Water1", 4.65, 4.65, 0.18, (0, 0, 1.00), segments=20, mat=m["water"])
    sl.add_cyl("MidBowl", 2.4, 1.1, 0.72, (0, 0, 1.85), segments=16, mat=m["travertine"])
    sl.add_cyl("MidPed", 0.72, 1.05, 1.4, (0, 0, 1.05), segments=12, mat=m["granite"])
    sl.add_cyl("TopSpout", 0.22, 0.48, 1.35, (0, 0, 2.85), segments=10, mat=m["bronze"])
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        bx = math.cos(ang) * 7.8
        by = math.sin(ang) * 7.8
        sl.add_box(f"Planter_{ang_deg}", (2.4, 2.4, 0.72), (bx, by, 0.62), rot=(0, 0, ang), mat=m["travertine"], bevel=0.05)
        sl.add_sphere(f"Foliage_{ang_deg}", radius=1.05, scale=(1.1, 1.1, 0.82), loc=(bx, by, 1.48), subdivisions=1, mat=m["foliage"], jitter=0.18, seed=ang_deg)
    sl.export_glb(os.path.join(OUT_DIR, "fountain_plaza.glb"), ao_rays=10, ao_dist=2.4)


def main():
    builders = [
        build_office_tower_glass,
        build_office_tower_deco,
        build_hotel_resort_tower,
        build_condo_highrise,
        build_shopping_mall,
        build_bangkok_shophouse_a,
        build_bangkok_shophouse_b,
        build_thai_convenience_store,
        build_bistro_restaurant,
        build_civic_hall,
        build_modern_tropical_villa,
        build_warehouse_industrial,
        build_fountain_plaza,
    ]
    for fn in builders:
        fn()
    print(f"[DONE] Rebuilt {len(builders)} cohesive Bangkok buildings (<=5 mats each) in {OUT_DIR}")


if __name__ == "__main__":
    main()
