"""
Phase 1: Generates 13 Semi-Stylized Blender 4.0.2 Modular City Building & Plaza GLBs
with beveled edges, recessed curtain-wall mullions, balconies, awnings, rooftop mechanicals,
night-ready emissive windows, and raytraced BVH Ambient Occlusion baked into COLOR_0.

Run: blender --background --python scripts/blender/gen_buildings.py
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "buildings"))


def _common_mats():
    return {
        "cream": sl.make_mat("StuccoCream", "#efe3cf", roughness=0.68),
        "sand": sl.make_mat("LimestoneSand", "#dcc9aa", roughness=0.72),
        "coral": sl.make_mat("ThaiCoral", "#de7b66", roughness=0.66),
        "teal": sl.make_mat("BangkokTeal", "#3d8b8c", roughness=0.62),
        "ochre": sl.make_mat("SiamOchre", "#dfa74d", roughness=0.65),
        "slate": sl.make_mat("SlateBlue", "#4a5e78", roughness=0.58),
        "charcoal": sl.make_mat("DarkSteel", "#283242", roughness=0.38, metallic=0.72),
        "alu": sl.make_mat("Aluminum", "#bcc6d4", roughness=0.32, metallic=0.78),
        "gold": sl.make_mat("GoldTrim", "#e8b948", roughness=0.28, metallic=0.85),
        "copper": sl.make_mat("CopperPatina", "#3d9b85", roughness=0.45, metallic=0.52),
        "terracotta": sl.make_mat("RoofTerracotta", "#c45c3e", roughness=0.64),
        "timber": sl.make_mat("WarmTeak", "#8d5836", roughness=0.62),
        "marble": sl.make_mat("MarbleLight", "#e9e6de", roughness=0.36),
        "concrete": sl.make_mat("ConcreteClean", "#9aa4b2", roughness=0.76),
        "glass_cyan": sl.make_mat("GlassCyan", "#3b84b8", roughness=0.14, metallic=0.45, coat_weight=0.8, use_ao=False),
        "glass_dark": sl.make_mat("GlassSlate", "#2c4666", roughness=0.15, metallic=0.5, coat_weight=0.8, use_ao=False),
        "glass_warm": sl.make_mat("GlassLitWarm", "#ffe09a", roughness=0.2, emissive_hex="#ffc966", emissive_strength=1.35, use_ao=False),
        "glass_cool": sl.make_mat("GlassLitCyan", "#7dd3fc", roughness=0.2, emissive_hex="#38bdf8", emissive_strength=1.15, use_ao=False),
        "neon_cyan": sl.make_mat("NeonCyan", "#38bdf8", roughness=0.2, emissive_hex="#0ea5e9", emissive_strength=2.2, use_ao=False),
        "neon_pink": sl.make_mat("NeonPink", "#f472b6", roughness=0.2, emissive_hex="#ec4899", emissive_strength=2.1, use_ao=False),
        "neon_gold": sl.make_mat("NeonGold", "#fcd34d", roughness=0.2, emissive_hex="#f59e0b", emissive_strength=2.0, use_ao=False),
        "neon_green": sl.make_mat("NeonGreen", "#34d399", roughness=0.2, emissive_hex="#10b981", emissive_strength=1.9, use_ao=False),
        "awning_red": sl.make_mat("AwningRed", "#d9434f", roughness=0.66),
        "awning_blue": sl.make_mat("AwningBlue", "#2c73c7", roughness=0.66),
        "awning_green": sl.make_mat("AwningGreen", "#1c9c6d", roughness=0.66),
        "water": sl.make_mat("PoolWater", "#27c2e8", roughness=0.12, metallic=0.1, emissive_hex="#0284c7", emissive_strength=0.35, use_ao=False),
        "leaf": sl.make_mat("PlanterLeaf", "#3d9e4d", roughness=0.72),
    }


def build_office_tower_glass():
    sl.reset_scene()
    m = _common_mats()
    # Ground podium
    sl.add_box("Podium", (22, 20, 6.2), (0, 0, 3.1), mat=m["marble"], bevel=0.16)
    sl.add_box("Canopy", (12, 4.8, 0.55), (0, 11.4, 4.9), mat=m["charcoal"], bevel=0.08)
    sl.add_box("CanopyGlow", (10.5, 0.25, 0.2), (0, 13.7, 4.9), mat=m["neon_cyan"], bevel=0.0)
    for sx in (-4.8, 4.8):
        sl.add_cyl(f"Col_{sx}", 0.34, 0.38, 4.7, (sx, 12.6, 2.35), segments=10, mat=m["alu"])
    sl.add_recessed_window_band("PodW", 22, 20, 3.0, 4.2, m["glass_dark"], m["charcoal"], mullion_step=3.6, lit_mat=m["glass_warm"], lit_prob=0.55, seed=2)

    # Lower setback shaft
    sl.add_box("Shaft1", (17.5, 16.0, 26.0), (0, 0, 19.2), mat=m["slate"], bevel=0.14)
    for fl in range(6):
        zc = 8.8 + fl * 4.1
        sl.add_recessed_window_band(f"S1F{fl}", 17.6, 16.1, zc, 2.75, m["glass_cyan"], m["alu"], mullion_step=2.9, lit_mat=m["glass_cool"] if fl % 2 == 0 else m["glass_warm"], lit_prob=0.38, seed=10 + fl)

    # Vertical chamfered curtain-wall fins
    for i in range(-3, 4):
        x = i * 2.5
        sl.add_box(f"FinN_{i}", (0.28, 0.68, 26.5), (x, 8.2, 19.4), mat=m["alu"], bevel=0.05)
        sl.add_box(f"FinS_{i}", (0.28, 0.68, 26.5), (x, -8.2, 19.4), mat=m["alu"], bevel=0.05)

    # Upper setback crown tower
    sl.add_box("Shaft2", (13.6, 12.4, 15.0), (0, 0, 39.7), mat=m["charcoal"], bevel=0.14)
    for fl in range(3):
        zc = 35.0 + fl * 4.3
        sl.add_recessed_window_band(f"S2F{fl}", 13.7, 12.5, zc, 2.8, m["glass_cyan"], m["charcoal"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.45, seed=40 + fl)

    # Slanted glass crown + neon trim + spire
    sl.add_box("CrownFrame", (14.4, 13.2, 1.4), (0, 0, 47.6), mat=m["alu"], bevel=0.12)
    sl.add_box("CrownNeon", (14.6, 13.4, 0.45), (0, 0, 48.3), mat=m["neon_cyan"], bevel=0.04)
    sl.add_box("MechPent", (7.5, 6.5, 3.2), (0, 0, 49.8), mat=m["charcoal"], bevel=0.1)
    sl.add_cyl("Spire", 0.09, 0.48, 8.5, (0, 0, 55.2), segments=8, mat=m["alu"])
    sl.add_sphere("Beacon", radius=0.35, loc=(0, 0, 59.5), subdivisions=1, mat=m["neon_pink"])

    sl.export_glb(os.path.join(OUT_DIR, "office_tower_glass.glb"), ao_rays=10, ao_dist=3.6)


def build_office_tower_deco():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("BasePlinth", (22, 20, 7.0), (0, 0, 3.5), mat=m["sand"], bevel=0.16)
    sl.add_box("ArchTrim", (10.5, 1.6, 5.6), (0, 10.2, 2.8), mat=m["gold"], bevel=0.12)
    sl.add_box("ArchGlass", (8.2, 0.6, 4.8), (0, 10.35, 2.4), mat=m["glass_warm"], bevel=0.0)
    # Main Art-Deco limestone mass
    sl.add_box("Tier1", (18.4, 16.4, 24.0), (0, 0, 19.0), mat=m["cream"], bevel=0.14)
    for cx in (-7.2, -3.6, 0, 3.6, 7.2):
        sl.add_box(f"PilN_{cx}", (0.9, 0.9, 25.0), (cx, 8.35, 19.4), mat=m["sand"], bevel=0.08)
        sl.add_box(f"PilS_{cx}", (0.9, 0.9, 25.0), (cx, -8.35, 19.4), mat=m["sand"], bevel=0.08)
    for fl in range(5):
        sl.add_recessed_window_band(f"Deco1_{fl}", 18.5, 16.5, 10.0 + fl * 4.4, 2.5, m["glass_dark"], m["gold"], mullion_step=3.6, lit_mat=m["glass_warm"], lit_prob=0.42, seed=21 + fl)

    sl.add_box("Tier2", (13.6, 12.6, 12.0), (0, 0, 37.0), mat=m["sand"], bevel=0.14)
    for fl in range(2):
        sl.add_recessed_window_band(f"Deco2_{fl}", 13.7, 12.7, 34.4 + fl * 4.6, 2.6, m["glass_dark"], m["gold"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.48, seed=31 + fl)
    sl.add_box("GoldBelt1", (14.4, 13.4, 0.75), (0, 0, 43.2), mat=m["gold"], bevel=0.08)
    sl.add_box("Tier3", (9.2, 8.6, 7.0), (0, 0, 47.0), mat=m["cream"], bevel=0.12)
    sl.add_box("CrownGlow", (9.4, 8.8, 0.48), (0, 0, 50.6), mat=m["neon_gold"], bevel=0.04)
    sl.add_cyl("ZigguratTip", 0.25, 3.8, 5.5, (0, 0, 53.5), segments=4, rot=(0, 0, math.pi / 4), mat=m["gold"])

    sl.export_glb(os.path.join(OUT_DIR, "office_tower_deco.glb"), ao_rays=10, ao_dist=3.6)


def build_hotel_resort_tower():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("LobbyPod", (24, 18, 6.0), (0, 0, 3.0), mat=m["marble"], bevel=0.16)
    sl.add_box("PorteCanopy", (13.5, 6.2, 0.7), (0, 11.8, 4.7), mat=m["gold"], bevel=0.12)
    sl.add_box("PorteTrim", (12.8, 0.35, 0.25), (0, 14.8, 4.65), mat=m["neon_gold"], bevel=0.0)
    for px in (-5.4, 5.4):
        sl.add_cyl(f"PorteCol_{px}", 0.38, 0.44, 4.5, (px, 14.0, 2.25), segments=12, mat=m["marble"])
    sl.add_recessed_window_band("LobbyG", 24, 18, 2.9, 4.4, m["glass_dark"], m["gold"], mullion_step=4.0, lit_mat=m["glass_warm"], lit_prob=0.75, seed=3)

    # Setback tower with cantilevered balconies
    sl.add_box("HotelBody", (18.8, 12.6, 30.0), (0, 0, 21.0), mat=m["cream"], bevel=0.14)
    for fl in range(7):
        zc = 8.4 + fl * 4.0
        sl.add_box(f"BalcN_{fl}", (19.6, 1.8, 0.34), (0, 6.9, zc - 1.35), mat=m["marble"], bevel=0.05)
        sl.add_box(f"RailN_{fl}", (19.4, 0.14, 0.95), (0, 7.65, zc - 0.75), mat=m["glass_cyan"], bevel=0.0)
        sl.add_box(f"BalcS_{fl}", (19.6, 1.8, 0.34), (0, -6.9, zc - 1.35), mat=m["marble"], bevel=0.05)
        sl.add_box(f"RailS_{fl}", (19.4, 0.14, 0.95), (0, -7.65, zc - 0.75), mat=m["glass_cyan"], bevel=0.0)
        sl.add_recessed_window_band(f"HF{fl}", 18.9, 12.7, zc, 2.55, m["glass_cyan"], m["timber"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.5, seed=55 + fl, faces=('N', 'S'))

    # Rooftop infinity pool deck + pergola
    sl.add_box("RoofDeck", (19.8, 13.8, 1.2), (0, 0, 36.6), mat=m["marble"], bevel=0.12)
    sl.add_box("SkyPool", (11.0, 5.2, 0.35), (2.2, 1.2, 37.3), mat=m["water"], bevel=0.0)
    sl.add_box("PergolaTop", (5.5, 6.5, 0.4), (-6.2, 0, 40.4), mat=m["timber"], bevel=0.06)
    for lx in (-8.4, -4.0):
        for ly in (-2.6, 2.6):
            sl.add_box(f"PP_{lx}_{ly}", (0.35, 0.35, 3.2), (lx, ly, 38.7), mat=m["timber"], bevel=0.04)
    sl.add_box("SignBar", (12.0, 0.5, 0.9), (0, 6.9, 37.6), mat=m["neon_gold"], bevel=0.05)

    sl.export_glb(os.path.join(OUT_DIR, "hotel_resort_tower.glb"), ao_rays=10, ao_dist=3.4)


def build_condo_highrise():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Pod", (20, 18, 5.4), (0, 0, 2.7), mat=m["slate"], bevel=0.15)
    sl.add_box("Body", (17.2, 15.2, 30.0), (0, 0, 20.4), mat=m["cream"], bevel=0.14)
    for fl in range(8):
        zc = 7.4 + fl * 3.55
        shift = 0.7 if fl % 2 == 0 else -0.7
        sl.add_box(f"SlabN_{fl}", (15.5, 1.6, 0.32), (shift, 8.1, zc - 1.25), mat=m["terracotta"] if fl % 3 == 0 else m["marble"], bevel=0.05)
        sl.add_box(f"SlabS_{fl}", (15.5, 1.6, 0.32), (-shift, -8.1, zc - 1.25), mat=m["marble"], bevel=0.05)
        sl.add_box(f"RailN_{fl}", (15.2, 0.14, 0.92), (shift, 8.75, zc - 0.65), mat=m["glass_cyan"], bevel=0.0)
        sl.add_recessed_window_band(f"CF{fl}", 17.3, 15.3, zc, 2.35, m["glass_dark"], m["charcoal"], mullion_step=3.4, lit_mat=m["glass_warm"], lit_prob=0.45, seed=80 + fl)
    # Sky garden notch + rooftop core
    sl.add_box("SkyGarden", (18.2, 16.2, 0.9), (0, 0, 35.8), mat=m["concrete"], bevel=0.1)
    for gx, gy in [(-6.5, 5.5), (6.5, 5.5), (-6.5, -5.5), (6.5, -5.5)]:
        sl.add_box(f"Planter_{gx}_{gy}", (3.0, 2.4, 0.8), (gx, gy, 36.6), mat=m["marble"], bevel=0.06)
        sl.add_sphere(f"Shrub_{gx}_{gy}", radius=1.1, scale=(1.2, 1.0, 0.8), loc=(gx, gy, 37.5), subdivisions=1, mat=m["leaf"], jitter=0.18, seed=int(abs(gx * 7 + gy)))
    sl.add_box("LiftCore", (7.0, 6.2, 4.4), (0, 0, 38.4), mat=m["slate"], bevel=0.12)
    sl.add_box("TopNeon", (7.2, 6.4, 0.35), (0, 0, 40.6), mat=m["neon_cyan"], bevel=0.0)
    sl.export_glb(os.path.join(OUT_DIR, "condo_highrise.glb"), ao_rays=10, ao_dist=3.4)


def build_shopping_mall():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Base", (30, 22, 12.0), (0, 0, 6.0), mat=m["marble"], bevel=0.18)
    sl.add_recessed_window_band("GF", 30.1, 22.1, 3.0, 4.4, m["glass_cyan"], m["charcoal"], mullion_step=4.2, lit_mat=m["glass_warm"], lit_prob=0.65, seed=12)
    # Ribbed architectural louver facade upper band
    for lx in range(-12, 13, 2):
        sl.add_box(f"Louver_{lx}", (0.36, 0.9, 5.8), (lx, 11.35, 8.6), mat=m["timber"] if lx % 4 == 0 else m["gold"], bevel=0.05)
    # Sweeping entrance marquee + neon LED ribbons
    sl.add_box("Marquee", (16.5, 4.6, 1.1), (0, 13.0, 5.8), mat=m["charcoal"], bevel=0.12)
    sl.add_box("MarqueeGlow", (16.0, 0.35, 0.35), (0, 15.3, 5.8), mat=m["neon_pink"], bevel=0.0)
    sl.add_box("TopRibbon", (30.4, 22.4, 0.55), (0, 0, 12.1), mat=m["neon_cyan"], bevel=0.05)
    # Curved glass atrium skylight
    sl.add_cyl("AtriumSky", 4.8, 4.8, 18.0, (0, 0, 12.6), rot=(0, math.pi / 2, 0), segments=14, mat=m["glass_cyan"])
    sl.add_box("AtriumFrame", (19.0, 10.2, 0.9), (0, 0, 12.5), mat=m["alu"], bevel=0.1)
    sl.export_glb(os.path.join(OUT_DIR, "shopping_mall.glb"), ao_rays=10, ao_dist=3.0)


def build_bangkok_shophouse_a():
    sl.reset_scene()
    m = _common_mats()
    # 3-unit authentic Bangkok shophouse row
    unit_w = 5.4
    colors = [m["cream"], m["coral"], m["ochre"]]
    awnings = [m["awning_red"], m["awning_blue"], m["awning_green"]]
    signs = [m["neon_gold"], m["neon_pink"], m["neon_cyan"]]
    for i in range(3):
        cx = (i - 1) * unit_w
        sl.add_box(f"Unit_{i}", (unit_w - 0.08, 11.2, 11.5), (cx, 0, 5.75), mat=colors[i], bevel=0.1)
        sl.add_box(f"Parapet_{i}", (unit_w + 0.1, 11.6, 0.75), (cx, 0, 11.8), mat=m["sand"], bevel=0.07)
        # Ground storefront glazing + roll shutter header
        sl.add_box(f"ShopG_{i}", (unit_w - 0.9, 0.25, 3.0), (cx, 5.65, 1.8), mat=m["glass_warm"], bevel=0.0)
        # Striped sloped awning
        sl.add_box(f"Awn_{i}", (unit_w - 0.25, 2.3, 0.24), (cx, 6.65, 3.55), rot=(0.24, 0, 0), mat=awnings[i], bevel=0.04)
        # 2nd & 3rd floor recessed windows + wrought iron balconies
        for fl, zc in enumerate((6.0, 9.2)):
            sl.add_box(f"Win_{i}_{fl}", (2.9, 0.26, 1.8), (cx, 5.62, zc), mat=m["glass_dark"] if fl == 1 and i == 1 else m["glass_warm"], bevel=0.0)
            sl.add_box(f"Balc_{i}_{fl}", (3.4, 0.95, 0.22), (cx, 6.02, zc - 0.95), mat=m["concrete"], bevel=0.03)
            sl.add_box(f"Rail_{i}_{fl}", (3.3, 0.12, 0.72), (cx, 6.42, zc - 0.48), mat=m["charcoal"], bevel=0.02)
            sl.add_ac_unit(f"AC_{i}_{fl}", (cx + 1.9, 5.85, zc - 0.15), m["cream"], m["charcoal"])
        # Vertical Bangkok neon sign blade
        sl.add_box(f"Sign_{i}", (0.28, 1.35, 3.4), (cx - unit_w * 0.42, 6.65, 7.6), mat=signs[i], bevel=0.03)
    sl.export_glb(os.path.join(OUT_DIR, "bangkok_shophouse_a.glb"), ao_rays=10, ao_dist=2.4)


def build_bangkok_shophouse_b():
    sl.reset_scene()
    m = _common_mats()
    # 4-story Yaowarat / Siam corner heritage shophouse
    sl.add_box("Main", (13.0, 12.0, 15.2), (0, 0, 7.6), mat=m["teal"], bevel=0.14)
    sl.add_box("Cornice", (13.8, 12.8, 0.95), (0, 0, 15.5), mat=m["cream"], bevel=0.08)
    for cx in (-5.6, -1.8, 1.8, 5.6):
        sl.add_box(f"Pil_{cx}", (0.55, 0.5, 15.0), (cx, 6.1, 7.5), mat=m["cream"], bevel=0.05)
    for fl in range(3):
        sl.add_recessed_window_band(f"SHB_{fl}", 13.1, 12.1, 6.2 + fl * 3.4, 2.0, m["glass_dark"], m["cream"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.55, seed=90 + fl)
    sl.add_box("CornerAwning", (14.4, 13.4, 0.3), (0, 0, 3.8), mat=m["awning_red"], bevel=0.06)
    sl.add_box("CornerSign", (1.8, 1.8, 5.2), (7.1, 6.8, 9.2), mat=m["neon_gold"], bevel=0.06)
    sl.add_box("ShopfrontGlow", (11.2, 0.28, 3.0), (0, 6.08, 1.75), mat=m["glass_warm"], bevel=0.0)
    # Rooftop steel water tank
    sl.add_cyl("TankLeg", 0.95, 0.95, 1.8, (-3.4, -2.5, 16.6), segments=12, mat=m["alu"])
    sl.add_cyl("TankCap", 0.15, 0.98, 0.45, (-3.4, -2.5, 17.7), segments=12, mat=m["alu"])
    sl.add_ac_unit("RTAC1", (2.8, -1.8, 16.1), m["cream"], m["charcoal"])
    sl.add_ac_unit("RTAC2", (2.8, -3.2, 16.1), m["cream"], m["charcoal"])
    sl.export_glb(os.path.join(OUT_DIR, "bangkok_shophouse_b.glb"), ao_rays=10, ao_dist=2.6)


def build_thai_convenience_store():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Pad", (14.5, 11.5, 0.25), (0, 0, 0.125), mat=m["concrete"], bevel=0.04)
    sl.add_box("Shell", (13.0, 9.2, 4.4), (0, -0.4, 2.45), mat=m["cream"], bevel=0.1)
    # Iconic 3-stripe fascia (orange / green / red Thai convenience vibe)
    sl.add_box("CanopyBase", (14.0, 10.6, 0.95), (0, 0.1, 4.85), mat=m["marble"], bevel=0.08)
    sl.add_box("StripeTop", (14.1, 10.7, 0.24), (0, 0.1, 5.18), mat=m["awning_green"], bevel=0.0)
    sl.add_box("StripeMid", (14.1, 10.7, 0.22), (0, 0.1, 4.86), mat=m["neon_gold"], bevel=0.0)
    sl.add_box("StripeBot", (14.1, 10.7, 0.2), (0, 0.1, 4.56), mat=m["awning_red"], bevel=0.0)
    # Glowing bright front glass
    sl.add_box("FrontGlass", (11.2, 0.25, 3.2), (0, 4.25, 2.0), mat=m["glass_warm"], bevel=0.0)
    for bx in (-5.2, -2.6, 2.6, 5.2):
        sl.add_cyl(f"Bollard_{bx}", 0.13, 0.15, 0.85, (bx, 5.25, 0.55), segments=8, mat=m["neon_green"])
    sl.add_ac_unit("AC1", (-3.5, -2.0, 5.65), m["cream"], m["charcoal"])
    sl.add_ac_unit("AC2", (-2.0, -2.0, 5.65), m["cream"], m["charcoal"])
    sl.export_glb(os.path.join(OUT_DIR, "thai_convenience_store.glb"), ao_rays=10, ao_dist=2.0)


def build_bistro_restaurant():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Deck", (16.0, 14.0, 0.35), (0, 0, 0.175), mat=m["timber"], bevel=0.06)
    sl.add_box("DiningHall", (13.4, 8.8, 5.0), (0, -2.0, 2.85), mat=m["cream"], bevel=0.12)
    sl.add_recessed_window_band("BistroG", 13.5, 8.9, 2.4, 3.2, m["glass_warm"], m["timber"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.85, seed=7)
    sl.add_hipped_roof("Roof", 15.2, 10.6, 2.6, loc=(0, -2.0, 5.3), mat=m["terracotta"], ridge_ratio=0.55)
    # Outdoor slatted wood pergola
    for px in (-6.2, -2.0, 2.0, 6.2):
        sl.add_box(f"Post_{px}", (0.28, 0.28, 3.5), (px, 5.6, 2.1), mat=m["timber"], bevel=0.04)
    for ry in (3.0, 3.9, 4.8, 5.7):
        sl.add_box(f"Slat_{ry}", (13.6, 0.22, 0.22), (0, ry, 3.9), mat=m["timber"], bevel=0.03)
    sl.add_box("NeonSign", (5.8, 0.25, 0.9), (0, 5.9, 4.55), mat=m["neon_gold"], bevel=0.03)
    for px in (-6.4, 6.4):
        sl.add_box(f"PlantBox_{px}", (1.8, 4.2, 0.65), (px, 4.0, 0.68), mat=m["sand"], bevel=0.05)
        sl.add_sphere(f"Bush_{px}", radius=0.85, scale=(1.0, 1.8, 0.7), loc=(px, 4.0, 1.35), subdivisions=1, mat=m["leaf"], jitter=0.18, seed=int(abs(px)))
    sl.export_glb(os.path.join(OUT_DIR, "bistro_restaurant.glb"), ao_rays=10, ao_dist=2.2)


def build_civic_hall():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Step1", (24, 18, 0.6), (0, 0, 0.3), mat=m["marble"], bevel=0.08)
    sl.add_box("Step2", (22, 16, 0.6), (0, 0, 0.9), mat=m["marble"], bevel=0.08)
    sl.add_box("Hall", (19.5, 13.5, 9.2), (0, -0.5, 5.8), mat=m["sand"], bevel=0.14)
    sl.add_box("Entablature", (21.0, 15.2, 1.4), (0, -0.2, 10.9), mat=m["marble"], bevel=0.1)
    for cx in (-7.5, -4.5, -1.5, 1.5, 4.5, 7.5):
        sl.add_cyl(f"Col_{cx}", 0.44, 0.52, 9.0, (cx, 6.8, 5.7), segments=12, mat=m["marble"])
    sl.add_recessed_window_band("CivicW", 19.6, 13.6, 6.0, 4.8, m["glass_dark"], m["marble"], mullion_step=3.8, lit_mat=m["glass_warm"], lit_prob=0.45, seed=19, faces=('E', 'W', 'S'))
    sl.add_cyl("Drum", 5.2, 5.6, 3.2, (0, -0.4, 13.1), segments=18, mat=m["cream"])
    sl.add_sphere("Dome", radius=5.1, scale=(1.0, 1.0, 0.82), loc=(0, -0.4, 14.7), subdivisions=2, mat=m["copper"])
    sl.add_cyl("Lantern", 0.35, 1.1, 3.0, (0, -0.4, 19.6), segments=10, mat=m["gold"])
    sl.export_glb(os.path.join(OUT_DIR, "civic_hall.glb"), ao_rays=10, ao_dist=3.0)


def build_modern_tropical_villa():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Plinth", (18.5, 16.0, 0.4), (0, 0, 0.2), mat=m["marble"], bevel=0.06)
    sl.add_box("GF", (13.0, 10.0, 3.8), (-1.8, -1.2, 2.3), mat=m["cream"], bevel=0.1)
    sl.add_box("GFGlass", (9.2, 0.3, 3.0), (-1.8, 3.85, 1.9), mat=m["glass_warm"], bevel=0.0)
    sl.add_box("CarportRoof", (5.6, 7.6, 0.4), (6.1, 0.2, 3.6), mat=m["timber"], bevel=0.06)
    sl.add_cyl("CPPost", 0.18, 0.2, 3.2, (8.4, 3.4, 2.0), segments=8, mat=m["charcoal"])
    sl.add_box("UF", (14.4, 11.0, 3.6), (-0.8, -1.0, 6.0), mat=m["sand"], bevel=0.1)
    sl.add_box("UFGlass", (10.5, 0.3, 2.6), (-0.8, 4.55, 5.9), mat=m["glass_cyan"], bevel=0.0)
    sl.add_box("BalcSlab", (11.5, 1.5, 0.28), (-0.8, 5.1, 4.5), mat=m["timber"], bevel=0.04)
    sl.add_box("BalcRail", (11.3, 0.12, 0.88), (-0.8, 5.75, 5.05), mat=m["glass_cyan"], bevel=0.0)
    sl.add_hipped_roof("VillaRoof", 16.6, 13.0, 2.9, loc=(-0.8, -1.0, 7.8), mat=m["terracotta"], ridge_ratio=0.45)
    # Mini front plunge pool
    sl.add_box("PoolFrame", (6.8, 3.6, 0.32), (-2.0, 5.6, 0.46), mat=m["marble"], bevel=0.05)
    sl.add_box("PoolW", (6.1, 2.9, 0.2), (-2.0, 5.6, 0.56), mat=m["water"], bevel=0.0)
    sl.export_glb(os.path.join(OUT_DIR, "modern_tropical_villa.glb"), ao_rays=10, ao_dist=2.2)


def build_warehouse_industrial():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("Slab", (22.0, 16.0, 0.35), (0, 0, 0.175), mat=m["concrete"], bevel=0.05)
    sl.add_box("Hall", (20.4, 14.2, 7.4), (0, 0, 4.05), mat=m["slate"], bevel=0.12)
    # Sawtooth skylight roof bays
    for i in range(-1, 2):
        prof = [(-3.1, 0.0), (3.1, 0.0), (3.1, 2.8)]
        sl.add_arch_prism(f"Saw_{i}", prof, 20.6, axis='X', loc=(0, i * 4.7, 7.75), mat=m["alu"], bevel=0.04)
        sl.add_box(f"Clerestory_{i}", (19.6, 0.25, 2.1), (0, i * 4.7 + 3.05, 9.0), mat=m["glass_cool"], bevel=0.0)
    # 2 loading dock doors + canopy
    for dx in (-4.8, 4.8):
        sl.add_box(f"DockDoor_{dx}", (4.8, 0.32, 4.2), (dx, 7.18, 2.45), mat=m["charcoal"], bevel=0.05)
        sl.add_box(f"DockHood_{dx}", (5.8, 2.4, 0.32), (dx, 8.2, 4.75), mat=m["ochre"], bevel=0.04)
    sl.add_cyl("Vent1", 0.65, 0.72, 2.6, (-7.0, -5.0, 8.8), segments=10, mat=m["alu"])
    sl.add_cyl("Vent2", 0.65, 0.72, 2.6, (7.0, -5.0, 8.8), segments=10, mat=m["alu"])
    sl.export_glb(os.path.join(OUT_DIR, "warehouse_industrial.glb"), ao_rays=10, ao_dist=2.6)


def build_fountain_plaza():
    sl.reset_scene()
    m = _common_mats()
    sl.add_box("PlazaPad", (20.0, 20.0, 0.3), (0, 0, 0.15), mat=m["marble"], bevel=0.1)
    sl.add_cyl("OuterBasin", 5.2, 5.6, 0.85, (0, 0, 0.72), segments=24, mat=m["marble"], bevel=0.05)
    sl.add_cyl("Water1", 4.65, 4.65, 0.2, (0, 0, 1.05), segments=24, mat=m["water"])
    sl.add_cyl("MidBowl", 2.6, 1.2, 0.75, (0, 0, 1.9), segments=20, mat=m["sand"])
    sl.add_cyl("MidPed", 0.75, 1.1, 1.5, (0, 0, 1.1), segments=16, mat=m["marble"])
    sl.add_cyl("TopSpout", 0.25, 0.52, 1.5, (0, 0, 2.95), segments=12, mat=m["gold"])
    sl.add_sphere("WaterJet", radius=0.42, scale=(1.0, 1.0, 1.8), loc=(0, 0, 4.1), subdivisions=1, mat=m["water"])
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        bx = math.cos(ang) * 7.8
        by = math.sin(ang) * 7.8
        sl.add_box(f"Planter_{ang_deg}", (2.4, 2.4, 0.75), (bx, by, 0.65), rot=(0, 0, ang), mat=m["sand"], bevel=0.06)
        sl.add_sphere(f"Foliage_{ang_deg}", radius=1.05, scale=(1.1, 1.1, 0.85), loc=(bx, by, 1.5), subdivisions=1, mat=m["leaf"], jitter=0.18, seed=ang_deg)
    sl.export_glb(os.path.join(OUT_DIR, "fountain_plaza.glb"), ao_rays=10, ao_dist=2.2)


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
    print(f"[DONE] Generated {len(builders)} Semi-Stylized buildings in {OUT_DIR}")


if __name__ == "__main__":
    main()
