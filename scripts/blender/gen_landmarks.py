"""
Phase 2: Generates 10 Semi-Stylized Blender 4.0.2 Hero Landmark GLBs
(Grand Marina Casino, Supercar Showroom, Dyno Pro Garage, Thai Gas Station, Bank HQ,
Hospital, Airport Terminal + ATC, Widebody Airliner, Racetrack Grandstand, Victory Monument).

Run: blender --background --python scripts/blender/gen_landmarks.py
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "landmarks"))


def _mats():
    return {
        "marble": sl.make_mat("LmMarble", "#efece4", roughness=0.34),
        "limestone": sl.make_mat("LmLimestone", "#e1d3b9", roughness=0.64),
        "slate": sl.make_mat("LmSlate", "#37475e", roughness=0.45, metallic=0.35),
        "steel": sl.make_mat("LmDarkSteel", "#232c3b", roughness=0.36, metallic=0.76),
        "alu": sl.make_mat("LmAluminum", "#c9d2de", roughness=0.28, metallic=0.82),
        "gold": sl.make_mat("LmGold", "#ebb83d", roughness=0.24, metallic=0.88),
        "emerald": sl.make_mat("LmEmerald", "#0f7a5f", roughness=0.42, metallic=0.22),
        "crimson": sl.make_mat("LmCrimson", "#cc2d43", roughness=0.58),
        "white": sl.make_mat("LmWhite", "#f5f7fa", roughness=0.36),
        "aircraft": sl.make_mat("LmAircraftWhite", "#f1f5f9", roughness=0.22, metallic=0.35, coat_weight=0.85),
        "concrete": sl.make_mat("LmConcrete", "#9aa4b2", roughness=0.72),
        "bronze": sl.make_mat("LmBronze", "#6e5134", roughness=0.42, metallic=0.72),
        "glass_cyan": sl.make_mat("LmGlassCyan", "#3596d4", roughness=0.12, metallic=0.45, coat_weight=0.85, use_ao=False),
        "glass_warm": sl.make_mat("LmGlassWarm", "#ffe08c", roughness=0.18, emissive_hex="#f59e0b", emissive_strength=1.45, use_ao=False),
        "neon_gold": sl.make_mat("LmNeonGold", "#fcd34d", roughness=0.18, emissive_hex="#f59e0b", emissive_strength=2.2, use_ao=False),
        "neon_cyan": sl.make_mat("LmNeonCyan", "#38bdf8", roughness=0.18, emissive_hex="#0ea5e9", emissive_strength=2.2, use_ao=False),
        "neon_green": sl.make_mat("LmNeonEmerald", "#34d399", roughness=0.18, emissive_hex="#10b981", emissive_strength=2.1, use_ao=False),
        "neon_red": sl.make_mat("LmNeonRed", "#f87171", roughness=0.18, emissive_hex="#ef4444", emissive_strength=2.3, use_ao=False),
        "tire": sl.make_mat("LmRubber", "#1e222a", roughness=0.88),
    }


def build_grand_casino():
    sl.reset_scene()
    m = _mats()
    # Grand stepped marble plinth + red carpet steps
    sl.add_box("Plinth", (28.0, 22.0, 0.9), (0, 0, 0.45), mat=m["marble"], bevel=0.12)
    sl.add_box("RedCarpet", (7.4, 8.2, 0.14), (0, 7.6, 0.95), mat=m["crimson"], bevel=0.03)
    # Opulent emerald & limestone palace podium
    sl.add_box("Podium", (24.0, 16.5, 9.0), (0, -1.5, 5.4), mat=m["limestone"], bevel=0.18)
    sl.add_box("PodBand", (24.8, 17.2, 0.95), (0, -1.5, 10.1), mat=m["gold"], bevel=0.1)
    sl.add_recessed_window_band("CasPod", 24.1, 16.6, 5.2, 5.2, m["glass_warm"], m["gold"], mullion_step=4.0, lit_mat=m["glass_warm"], lit_prob=0.85, seed=1, faces=('N', 'E', 'W'))
    # Grand gold porte-cochere & fluted Roman columns
    sl.add_box("Porte", (15.6, 5.8, 0.95), (0, 9.6, 6.9), mat=m["gold"], bevel=0.12)
    sl.add_box("PorteNeon", (14.4, 0.45, 0.45), (0, 12.6, 6.9), mat=m["neon_gold"], bevel=0.04)
    for cx in (-6.2, -3.6, -1.2, 1.2, 3.6, 6.2):
        sl.add_cyl(f"Col_{cx}", 0.36, 0.44, 6.2, (cx, 11.4, 3.8), segments=14, mat=m["gold"], bevel=0.04)
    # High-rise emerald glass hotel wing + golden dome + spire
    sl.add_box("Tower", (16.5, 12.0, 20.0), (0, -1.8, 20.4), mat=m["emerald"], bevel=0.16)
    for fl in range(4):
        sl.add_recessed_window_band(f"CasT_{fl}", 16.6, 12.1, 13.5 + fl * 4.4, 2.7, m["glass_cyan"], m["gold"], mullion_step=3.4, lit_mat=m["glass_warm"], lit_prob=0.65, seed=20 + fl)
    sl.add_box("Crown", (17.6, 13.0, 1.1), (0, -1.8, 30.8), mat=m["gold"], bevel=0.12)
    sl.add_cyl("DomeDrum", 5.2, 5.6, 2.2, (0, -1.8, 32.2), segments=20, mat=m["marble"])
    sl.add_sphere("GoldDome", radius=5.0, scale=(1.0, 1.0, 0.78), loc=(0, -1.8, 33.4), subdivisions=2, mat=m["gold"])
    sl.add_cyl("Spire", 0.16, 0.65, 5.2, (0, -1.8, 39.2), segments=10, mat=m["gold"])
    sl.add_sphere("SpireGlow", radius=0.45, loc=(0, -1.8, 42.0), subdivisions=1, mat=m["neon_gold"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_grand_casino.glb"), ao_rays=10, ao_dist=3.4)


def build_supercar_showroom():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Floor", (23.0, 14.0, 0.45), (0, 0, 0.225), mat=m["marble"], bevel=0.08)
    # Recessed showroom glass box
    sl.add_box("BackWall", (21.5, 0.8, 6.8), (0, -6.2, 3.85), mat=m["slate"], bevel=0.1)
    sl.add_box("GlassFront", (21.2, 0.28, 6.2), (0, 5.8, 3.55), mat=m["glass_cyan"], bevel=0.0)
    sl.add_box("GlassL", (0.28, 12.0, 6.2), (-10.6, -0.2, 3.55), mat=m["glass_cyan"], bevel=0.0)
    sl.add_box("GlassR", (0.28, 12.0, 6.2), (10.6, -0.2, 3.55), mat=m["glass_cyan"], bevel=0.0)
    for mx in (-10.6, -5.3, 0, 5.3, 10.6):
        sl.add_box(f"Mull_{mx}", (0.45, 0.55, 6.8), (mx, 5.9, 3.85), mat=m["steel"], bevel=0.05)
    # Swept gull-wing sculptural roof
    prof = [(-7.4, 0.0), (8.2, 1.35), (8.2, 2.15), (-7.4, 0.85)]
    sl.add_arch_prism("GullRoof", prof, 24.4, axis='X', loc=(0, 0, 6.75), mat=m["white"], bevel=0.12)
    sl.add_box("RoofNeon", (22.0, 0.42, 0.35), (0, 8.2, 8.5), mat=m["neon_cyan"], bevel=0.04)
    # Exterior rotating circular display plinth (subtle sculptural accent)
    sl.add_cyl("DisplayPlinth", 3.1, 3.4, 0.42, (-6.2, 9.2, 0.21), segments=20, mat=m["steel"])
    sl.add_cyl("DisplayRing", 3.25, 3.25, 0.14, (-6.2, 9.2, 0.38), segments=20, mat=m["neon_cyan"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_supercar_showroom.glb"), ao_rays=10, ao_dist=2.8, center_xy=False)


def build_dyno_garage():
    sl.reset_scene()
    m = _mats()
    # Rear workshop hall pushed back so front drive-in bays stay wide open!
    sl.add_box("RearHall", (21.2, 8.8, 6.4), (0, -2.8, 3.2), mat=m["slate"], bevel=0.12)
    sl.add_box("RoofTruss", (22.8, 13.4, 0.95), (0, -0.4, 6.85), mat=m["steel"], bevel=0.1)
    sl.add_box("SignNeon", (19.6, 0.45, 0.48), (0, 6.3, 6.85), mat=m["neon_gold"], bevel=0.04)
    sl.add_box("TopSign", (10.5, 0.55, 1.35), (0, 6.3, 8.0), mat=m["crimson"], bevel=0.08)
    for bx in (-5.4, 5.4):
        # Rolled-up shutter header & wide open bay frame
        sl.add_box(f"BayHeader_{bx}", (6.8, 0.55, 1.2), (bx, 1.7, 5.05), mat=m["alu"], bevel=0.06)
        sl.add_box(f"BayDark_{bx}", (6.0, 0.18, 4.4), (bx, 1.55, 2.2), mat=m["steel"], bevel=0.0)
        # Exterior 2-post hydraulic lift accent pillars
        sl.add_box(f"LiftL_{bx}", (0.34, 0.34, 3.6), (bx - 2.75, 5.4, 1.8), mat=m["crimson"], bevel=0.04)
        sl.add_box(f"LiftR_{bx}", (0.34, 0.34, 3.6), (bx + 2.75, 5.4, 1.8), mat=m["crimson"], bevel=0.04)
        sl.add_box(f"LiftTop_{bx}", (5.8, 0.24, 0.22), (bx, 5.4, 3.55), mat=m["neon_cyan"], bevel=0.02)
    sl.export_glb(os.path.join(OUT_DIR, "lm_dyno_garage.glb"), ao_rays=10, ao_dist=2.4, center_xy=False)


def build_gas_station():
    sl.reset_scene()
    m = _mats()
    # Sleek modern curved-edge Thai fuel canopy (open drive-under at y=+3.8)
    sl.add_box("CanopyBody", (18.6, 8.8, 1.05), (0, 3.8, 5.6), mat=m["white"], bevel=0.22, segs=2)
    sl.add_box("CanopyAccent", (18.8, 9.0, 0.38), (0, 3.8, 5.38), mat=m["neon_green"], bevel=0.06)
    for px in (-7.2, 7.2):
        for py in (2.0, 5.6):
            sl.add_cyl(f"Col_{px}_{py}", 0.28, 0.34, 5.2, (px, py, 2.6), segments=12, mat=m["alu"])
    # 3 Sculpted fuel pump islands
    for px in (-3.6, 0.0, 3.6):
        sl.add_box(f"Island_{px}", (1.5, 0.9, 0.22), (px, 3.8, 0.11), mat=m["concrete"], bevel=0.04)
        sl.add_box(f"Pump_{px}", (0.85, 0.56, 1.85), (px, 3.8, 1.12), mat=m["white"], bevel=0.07)
        sl.add_box(f"Screen_{px}", (0.62, 0.6, 0.55), (px, 3.8, 1.48), mat=m["neon_cyan"], bevel=0.02)
    # Rear convenience mart
    sl.add_box("Mart", (16.4, 6.2, 4.4), (0, -5.2, 2.2), mat=m["limestone"], bevel=0.12)
    sl.add_box("MartGlass", (14.0, 0.28, 3.1), (0, -2.05, 1.8), mat=m["glass_warm"], bevel=0.0)
    sl.add_box("MartFascia", (17.0, 6.8, 0.65), (0, -5.2, 4.7), mat=m["neon_green"], bevel=0.08)
    sl.export_glb(os.path.join(OUT_DIR, "lm_gas_station.glb"), ao_rays=10, ao_dist=2.4, center_xy=False)


def build_bank_hq():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Plinth", (24.0, 19.0, 0.8), (0, 0, 0.4), mat=m["marble"], bevel=0.1)
    sl.add_box("Pod", (20.0, 15.5, 9.2), (0, 0, 5.4), mat=m["marble"], bevel=0.14)
    for cx in (-7.2, -4.3, -1.45, 1.45, 4.3, 7.2):
        sl.add_cyl(f"Col_{cx}", 0.44, 0.52, 8.6, (cx, 8.1, 5.1), segments=12, mat=m["limestone"])
    # Faceted diamond-cut glass HQ tower
    sl.add_box("Tower", (15.2, 12.2, 22.0), (0, 0, 21.0), mat=m["slate"], bevel=0.16)
    for fl in range(5):
        sl.add_recessed_window_band(f"BF{fl}", 15.3, 12.3, 12.8 + fl * 4.2, 2.75, m["glass_cyan"], m["gold"], mullion_step=3.2, lit_mat=m["glass_warm"], lit_prob=0.45, seed=70 + fl)
    sl.add_box("GoldRing", (16.2, 13.2, 0.9), (0, 0, 32.3), mat=m["gold"], bevel=0.08)
    sl.add_cyl("DiamondTip", 0.25, 6.2, 10.5, (0, 0, 37.8), segments=8, mat=m["glass_cyan"])
    sl.add_cyl("Spire", 0.14, 0.42, 6.0, (0, 0, 44.5), segments=8, mat=m["gold"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_bank_hq.glb"), ao_rays=10, ao_dist=3.2)


def build_hospital():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Pad", (24.0, 18.0, 0.45), (0, 0, 0.225), mat=m["marble"], bevel=0.08)
    sl.add_box("Main", (22.0, 13.6, 14.0), (0, -1.0, 7.45), mat=m["white"], bevel=0.22)
    for fl in range(3):
        sl.add_recessed_window_band(f"HospF{fl}", 22.1, 13.7, 4.4 + fl * 4.0, 2.1, m["glass_cyan"], m["white"], mullion_step=3.6, lit_mat=m["glass_warm"], lit_prob=0.65, seed=44 + fl)
    # 3D glowing red cross emblem
    sl.add_box("CrossV", (1.25, 0.55, 4.4), (0, 6.1, 10.6), mat=m["neon_red"], bevel=0.06)
    sl.add_box("CrossH", (4.4, 0.55, 1.25), (0, 6.12, 10.6), mat=m["neon_red"], bevel=0.06)
    # Supported ambulance porte-cochere
    sl.add_box("Canopy", (10.5, 5.8, 0.65), (0, 8.2, 4.2), mat=m["white"], bevel=0.08)
    sl.add_box("CanopyGlow", (9.8, 0.28, 0.28), (0, 11.1, 4.2), mat=m["neon_cyan"], bevel=0.0)
    for px in (-4.4, 4.4):
        sl.add_cyl(f"CP_{px}", 0.28, 0.34, 3.8, (px, 10.4, 2.1), segments=10, mat=m["alu"])
    # Rooftop helipad
    sl.add_cyl("Helipad", 4.8, 4.9, 0.42, (0, -1.0, 14.66), segments=22, mat=m["steel"])
    sl.add_torus("HeliRing", major_r=3.9, minor_r=0.14, major_segs=22, minor_segs=6, loc=(0, -1.0, 14.88), mat=m["neon_gold"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_hospital.glb"), ao_rays=10, ao_dist=2.8)


def build_airport_terminal():
    sl.reset_scene()
    m = _mats()
    sl.add_box("Concourse", (56.0, 17.5, 8.6), (0, 0, 4.3), mat=m["glass_cyan"], bevel=0.12)
    # Wave-profile sculpted roof
    prof = [(-11.0, 0.0), (-4.0, 1.8), (4.0, 1.8), (11.0, 0.0), (11.0, -0.9), (-11.0, -0.9)]
    sl.add_arch_prism("WaveRoof", prof, 60.0, axis='X', loc=(0, 0, 9.2), mat=m["white"], bevel=0.18)
    sl.add_box("FrontSign", (34.0, 0.45, 0.65), (0, 10.6, 9.2), mat=m["neon_cyan"], bevel=0.05)
    for bx in (-22.0, -11.0, 0, 11.0, 22.0):
        sl.add_box(f"Rib_{bx}", (0.75, 19.6, 1.0), (bx, 0, 9.4), mat=m["alu"], bevel=0.06)
    sl.export_glb(os.path.join(OUT_DIR, "lm_airport_terminal.glb"), ao_rays=8, ao_dist=3.6)


def build_airliner():
    sl.reset_scene()
    m = _mats()
    # Sleek widebody fuselage oriented +X forward (matches landmarkStructures.ts)
    sl.add_cyl("Fuselage", 1.75, 1.75, 22.0, (0, 0, 3.25), rot=(0, math.pi / 2, 0), segments=18, mat=m["aircraft"])
    sl.add_cyl("Nose", 0.25, 1.75, 4.6, (13.3, 0, 3.15), rot=(0, math.pi / 2, 0), segments=18, mat=m["aircraft"])
    sl.add_cyl("TailCone", 0.35, 1.75, 4.8, (-13.4, 0, 3.55), rot=(0, -math.pi / 2, 0), segments=16, mat=m["aircraft"])
    sl.add_box("Cockpit", (2.1, 2.35, 0.72), (11.8, 0, 3.92), rot=(0, 0.28, 0), mat=m["glass_cyan"], bevel=0.1)
    sl.add_box("Windows", (19.5, 3.56, 0.38), (0, 0, 3.55), mat=m["glass_cyan"], bevel=0.04)
    sl.add_box("Livery", (21.5, 3.58, 0.26), (-0.4, 0, 2.98), mat=m["neon_cyan"], bevel=0.0)
    # Swept wings + upturned winglets + twin turbofans
    for side in (-1, 1):
        sl.add_box(f"Wing_{side}", (3.8, 12.6, 0.34), (0.3, side * 7.6, 2.48), rot=(side * -0.05, 0, side * -0.34), mat=m["aircraft"], bevel=0.08)
        sl.add_box(f"Winglet_{side}", (1.5, 0.22, 1.65), (-2.1, side * 13.5, 3.45), rot=(side * -0.22, 0, 0), mat=m["neon_cyan"], bevel=0.04)
        sl.add_cyl(f"Nacelle_{side}", 0.72, 0.64, 3.1, (1.8, side * 4.8, 1.72), rot=(0, math.pi / 2, 0), segments=14, mat=m["steel"])
        sl.add_cyl(f"Fan_{side}", 0.56, 0.56, 0.25, (3.28, side * 4.8, 1.72), rot=(0, math.pi / 2, 0), segments=14, mat=m["neon_cyan"])
        sl.add_box(f"HStab_{side}", (2.2, 4.9, 0.24), (-11.0, side * 2.55, 3.65), rot=(0, 0, side * -0.32), mat=m["aircraft"], bevel=0.05)
    sl.add_box("TailFin", (4.2, 0.38, 5.2), (-10.8, 0, 6.0), rot=(0, -0.24, 0), mat=m["neon_cyan"], bevel=0.08)
    # Deployed landing gear
    sl.add_cyl("NoseStrut", 0.12, 0.14, 1.7, (10.5, 0, 1.15), segments=8, mat=m["alu"])
    sl.add_cyl("NoseTire", 0.42, 0.42, 0.52, (10.5, 0, 0.42), rot=(math.pi / 2, 0, 0), segments=12, mat=m["tire"])
    for gy in (-2.9, 2.9):
        sl.add_cyl(f"MainStrut_{gy}", 0.16, 0.18, 2.0, (0.4, gy, 1.35), segments=8, mat=m["alu"])
        sl.add_cyl(f"MainTire_{gy}", 0.54, 0.54, 0.78, (0.4, gy, 0.54), rot=(math.pi / 2, 0, 0), segments=12, mat=m["tire"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_airliner.glb"), ao_rays=8, ao_dist=2.2)


def build_racetrack_grandstand():
    sl.reset_scene()
    m = _mats()
    for t in range(5):
        sl.add_box(f"Tier_{t}", (42.0, 2.8, 1.2), (0, t * 2.2, 0.6 + t * 1.1), mat=m["concrete"] if t % 2 == 0 else m["crimson"], bevel=0.06)
    prof = [(-2.0, 0.0), (11.5, 1.4), (11.5, 2.0), (-2.0, 0.6)]
    sl.add_arch_prism("Canopy", prof, 44.0, axis='X', loc=(0, 0, 8.2), mat=m["white"], bevel=0.1)
    sl.add_box("EdgeNeon", (44.0, 0.35, 0.35), (0, -2.1, 8.5), mat=m["neon_cyan"], bevel=0.0)
    for px in (-20.0, -10.0, 0.0, 10.0, 20.0):
        sl.add_cyl(f"ArchPost_{px}", 0.28, 0.34, 9.6, (px, 10.2, 4.8), segments=10, mat=m["steel"])
        sl.add_box(f"ArchRib_{px}", (0.38, 12.6, 0.55), (px, 4.2, 9.5), rot=(0.12, 0, 0), mat=m["alu"], bevel=0.04)
    sl.export_glb(os.path.join(OUT_DIR, "lm_racetrack_grandstand.glb"), ao_rays=8, ao_dist=2.8)


def build_victory_monument():
    sl.reset_scene()
    m = _mats()
    # Stepped circular granite & travertine terrace
    sl.add_cyl("Terrace1", 11.2, 11.8, 0.85, (0, 0, 0.425), segments=28, mat=m["limestone"])
    sl.add_cyl("Terrace2", 8.0, 8.6, 0.85, (0, 0, 1.25), segments=24, mat=m["marble"])
    sl.add_cyl("BaseRing", 5.2, 5.8, 1.6, (0, 0, 2.45), segments=16, mat=m["limestone"])
    # 5 iconic bayonet-ribbed obelisk fins soaring skyward
    sl.add_cyl("CoreObelisk", 1.15, 2.8, 28.0, (0, 0, 16.8), segments=5, mat=m["marble"], bevel=0.08)
    for k in range(5):
        ang = (k / 5.0) * math.tau
        fx = math.cos(ang) * 2.35
        fy = math.sin(ang) * 2.35
        sl.add_box(f"Rib_{k}", (1.1, 0.65, 27.5), (fx, fy, 16.5), rot=(0, 0, ang), mat=m["limestone"], bevel=0.08)
        # Bronze heroic plinth statue silhouette niches
        sx = math.cos(ang) * 3.8
        sy = math.sin(ang) * 3.8
        sl.add_box(f"Niche_{k}", (1.2, 1.4, 2.6), (sx, sy, 3.8), rot=(0, 0, ang), mat=m["bronze"], bevel=0.06)
    sl.add_cyl("TopTip", 0.14, 1.4, 5.8, (0, 0, 33.4), segments=5, mat=m["gold"])
    sl.add_torus("BaseRingTrim", major_r=8.25, minor_r=0.18, major_segs=28, minor_segs=6, loc=(0, 0, 1.72), mat=m["bronze"])
    sl.export_glb(os.path.join(OUT_DIR, "lm_victory_monument.glb"), ao_rays=10, ao_dist=3.2)


def main():
    builders = [
        build_grand_casino,
        build_supercar_showroom,
        build_dyno_garage,
        build_gas_station,
        build_bank_hq,
        build_hospital,
        build_airport_terminal,
        build_airliner,
        build_racetrack_grandstand,
        build_victory_monument,
    ]
    for fn in builders:
        fn()
    print(f"[DONE] Generated {len(builders)} Hero Landmarks in {OUT_DIR}")


if __name__ == "__main__":
    main()
