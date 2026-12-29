"""
Phase 3: Generates 7 Semi-Stylized Blender 4.0.2 Vehicle GLBs with canonical +Z forward
(in Three.js Y-up), separate wheel nodes centered at their exact hub origin for smooth
spinning/steering, and material names compatible with vehicleController.ts live recoloring
('body_color', 'glass', 'headlight', 'taillight', 'rim', 'brake').

NOTE on Blender Z-up -> Three.js Y-up axis conversion:
  Blender (x, y, z) -> Three.js (x, z, -y)
  Therefore Blender -Y maps to Three.js +Z (forward)!
  So we sculpt every vehicle facing Blender -Y forward.

Run: blender --background --python scripts/blender/gen_vehicles.py
"""

import math
import os
import sys
import bpy

sys.path.insert(0, os.path.dirname(__file__))
import stylized_lib as sl

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "assets", "models", "vehicles"))


def _vmats(body_hex="#e63946", accent_hex="#1f2937"):
    return {
        "body": sl.make_mat("body_color", body_hex, roughness=0.2, metallic=0.45, coat_weight=1.0),
        "accent": sl.make_mat("body_trim", accent_hex, roughness=0.38, metallic=0.45),
        "glass": sl.make_mat("glass", "#1e324a", roughness=0.08, metallic=0.5, alpha=0.68, coat_weight=1.0, use_ao=False),
        "head": sl.make_mat("headlight", "#f0f9ff", roughness=0.1, emissive_hex="#e0f2fe", emissive_strength=2.4, use_ao=False),
        "tail": sl.make_mat("taillight", "#ff2a4a", roughness=0.15, emissive_hex="#ef4444", emissive_strength=2.2, use_ao=False),
        "tire": sl.make_mat("tire_rubber", "#181c22", roughness=0.86),
        "rim": sl.make_mat("rim_alloy", "#d4dce8", roughness=0.22, metallic=0.88),
        "brake": sl.make_mat("brake_caliper", "#ef4444", roughness=0.3, metallic=0.4),
        "seat": sl.make_mat("interior_seat", "#2b303a", roughness=0.72),
        "chrome": sl.make_mat("chrome_trim", "#e2e8f0", roughness=0.14, metallic=0.96),
        "gold": sl.make_mat("taxi_gold", "#f5b700", roughness=0.24, metallic=0.4, coat_weight=0.85),
        "sign": sl.make_mat("taxi_sign", "#fef08a", roughness=0.2, emissive_hex="#facc15", emissive_strength=2.1, use_ao=False),
        "canopy": sl.make_mat("tuktuk_canopy", "#1e3a5f", roughness=0.72),
    }


def _make_wheel_group(node_name, x, y, z, radius, width, m, is_front=True):
    """Creates a wheel mesh centered at origin (0,0,0) moved to (x,y,z) so spinning rotates around its true hub!"""
    tire = sl.add_cyl(f"{node_name}_tire", radius, radius, width, (0, 0, 0), rot=(0, math.pi / 2, 0), segments=20, mat=m["tire"])
    rim_r = radius * 0.66
    rim = sl.add_cyl(f"{node_name}_rim", rim_r, rim_r, width + 0.03, (0, 0, 0), rot=(0, math.pi / 2, 0), segments=14, mat=m["rim"])
    spokes = []
    for k in range(5):
        ang = (k / 5.0) * math.tau
        sp = sl.add_box(f"{node_name}_sp{k}", (width + 0.04, 0.045, rim_r * 1.85), (0, 0, 0), rot=(ang, 0, 0), mat=m["rim"], bevel=0.01)
        spokes.append(sp)
    hub = sl.add_cyl(f"{node_name}_hub", radius * 0.16, radius * 0.16, width + 0.06, (0, 0, 0), rot=(0, math.pi / 2, 0), segments=10, mat=m["accent"])

    objs = [tire, rim, hub] + spokes
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = tire
    bpy.ops.object.join()
    w = bpy.context.view_layer.objects.active
    w.name = node_name
    # Put origin strictly at wheel hub center
    w.location = (x, y, z)
    return w


def _finalize_vehicle(filename, body_parts, wheel_objs):
    """Preserves wheel node names with hub origins while joining static body parts cleanly."""
    os.makedirs(OUT_DIR, exist_ok=True)
    # Apply rotation/scale on body parts and bake AO on them only
    sl.apply_all_transforms(body_parts)
    sl.bake_stylized_ao(body_parts, ao_rays=10, ao_dist=1.4, min_ao=0.58)
    sl.bake_stylized_ao(wheel_objs, ao_rays=6, ao_dist=0.6, min_ao=0.65)
    body_joined = sl.join_by_material("body", body_parts)
    body_joined.name = "body"
    # Ensure entire vehicle bottom sits flush at z=0 in Blender
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_materials='EXPORT',
        export_attributes=True,
    )
    print(f"[EXPORT] {out_path} ({os.path.getsize(out_path) / 1024.0:.1f} KB)")


def build_porsche_gt():
    sl.reset_scene()
    m = _vmats("#f59e0b", "#181d26")
    body = []
    # Smooth sculpted 992 GT3 RS curved multi-station loft (Catmull-Clark Subsurf level 2!)
    porsche_stations = [
        (-2.22, 0.24, 0.44, 0.56, 0.72, 0.80, 0.66),
        (-2.05, 0.23, 0.56, 0.69, 0.86, 0.94, 0.78),
        (-1.45, 0.24, 0.68, 0.79, 0.92, 0.99, 0.84),
        (-0.82, 0.24, 0.74, 0.86, 0.89, 0.94, 0.82),
        (-0.22, 0.24, 0.80, 1.24, 0.88, 0.92, 0.66),
        (0.58, 0.24, 0.82, 1.26, 0.91, 0.97, 0.65),
        (1.36, 0.25, 0.80, 0.92, 0.95, 1.02, 0.82),
        (2.04, 0.26, 0.66, 0.80, 0.90, 0.95, 0.78),
        (2.24, 0.28, 0.52, 0.66, 0.78, 0.82, 0.64),
    ]
    body.append(sl.add_subsurf_loft_body("Chassis", porsche_stations, mat=m["body"], subsurf_levels=2))
    # Curved wrap-around glasshouse loft slightly proud of cabin waist
    glass_stations = [
        (-0.80, 0.82, 0.90, 0.94, 0.78, 0.79, 0.72),
        (-0.24, 0.86, 1.08, 1.24, 0.84, 0.78, 0.63),
        (0.58, 0.86, 1.08, 1.26, 0.84, 0.77, 0.62),
        (1.32, 0.86, 0.92, 0.95, 0.76, 0.74, 0.66),
    ]
    body.append(sl.add_subsurf_loft_body("Greenhouse", glass_stations, mat=m["glass"], subsurf_levels=2))
    # Front splitter, hood vents & rear diffuser
    body.append(sl.add_box("Splitter", (1.88, 0.36, 0.06), (0, -2.14, 0.20), mat=m["accent"], bevel=0.02, smooth=True))
    body.append(sl.add_box("Diffuser", (1.76, 0.30, 0.20), (0, 2.12, 0.24), mat=m["accent"], bevel=0.03, smooth=True))
    body.append(sl.add_box("HoodVent", (0.72, 0.32, 0.035), (0, -1.42, 0.78), rot=(0.08, 0, 0), mat=m["accent"], bevel=0.01))
    # Signature GT3 RS Swan-Neck Rear Wing
    body.append(sl.add_box("WingBlade", (1.88, 0.32, 0.06), (0, 2.02, 1.26), rot=(-0.12, 0, 0), mat=m["accent"], bevel=0.02, smooth=True))
    for sx in (-0.94, 0.94):
        body.append(sl.add_box(f"EndPlate_{sx}", (0.035, 0.42, 0.26), (sx, 2.02, 1.24), mat=m["body"], bevel=0.01))
    for sx in (-0.42, 0.42):
        body.append(sl.add_box(f"SwanStrut_{sx}", (0.055, 0.24, 0.54), (sx, 1.94, 0.98), rot=(0.24, 0, 0), mat=m["accent"], bevel=0.01))
    # Recessed LED frog-eye headlights flush on fenders + full-width rear lightbar
    for sx in (-0.66, 0.66):
        body.append(sl.add_cyl(f"HL_{sx}", 0.11, 0.12, 0.07, (sx, -1.98, 0.61), rot=(1.08, 0, 0), segments=18, mat=m["head"]))
    body.append(sl.add_box("TailBar", (1.58, 0.07, 0.08), (0, 2.20, 0.64), mat=m["tail"], bevel=0.02, smooth=True))
    # Exhaust twin center tips
    for sx in (-0.16, 0.16):
        body.append(sl.add_cyl(f"Exh_{sx}", 0.06, 0.06, 0.16, (sx, 2.22, 0.26), rot=(math.pi / 2, 0, 0), segments=12, mat=m["chrome"]))
    wheels = [
        _make_wheel_group("wheel_fl", 0.90, -1.36, 0.34, 0.34, 0.26, m),
        _make_wheel_group("wheel_fr", -0.90, -1.36, 0.34, 0.34, 0.26, m),
        _make_wheel_group("wheel_rl", 0.92, 1.32, 0.36, 0.36, 0.30, m),
        _make_wheel_group("wheel_rr", -0.92, 1.32, 0.36, 0.36, 0.30, m),
    ]
    _finalize_vehicle("veh_porsche_gt.glb", body, wheels)


def build_jdm_coupe():
    sl.reset_scene()
    m = _vmats("#2563eb", "#141a24")
    body = []
    coupe_stations = [
        (-2.26, 0.25, 0.48, 0.62, 0.76, 0.84, 0.70),
        (-2.06, 0.24, 0.58, 0.74, 0.88, 0.94, 0.80),
        (-1.32, 0.24, 0.70, 0.83, 0.91, 0.97, 0.84),
        (-0.66, 0.25, 0.76, 0.86, 0.89, 0.93, 0.82),
        (-0.12, 0.25, 0.82, 1.28, 0.89, 0.92, 0.68),
        (0.84, 0.25, 0.83, 1.27, 0.90, 0.95, 0.68),
        (1.52, 0.26, 0.80, 0.90, 0.92, 0.96, 0.82),
        (2.14, 0.27, 0.66, 0.82, 0.88, 0.91, 0.78),
        (2.28, 0.29, 0.52, 0.68, 0.78, 0.80, 0.66),
    ]
    body.append(sl.add_subsurf_loft_body("Chassis", coupe_stations, mat=m["body"], subsurf_levels=2))
    glass_stations = [
        (-0.62, 0.84, 0.92, 0.95, 0.78, 0.79, 0.74),
        (-0.14, 0.86, 1.10, 1.28, 0.84, 0.79, 0.65),
        (0.84, 0.86, 1.10, 1.27, 0.84, 0.79, 0.65),
        (1.46, 0.86, 0.92, 0.94, 0.78, 0.76, 0.68),
    ]
    body.append(sl.add_subsurf_loft_body("Glass", glass_stations, mat=m["glass"], subsurf_levels=2))
    body.append(sl.add_box("Grille", (1.28, 0.14, 0.28), (0, -2.20, 0.42), mat=m["accent"], bevel=0.03, smooth=True))
    body.append(sl.add_box("LipWing", (1.62, 0.24, 0.06), (0, 2.08, 0.92), mat=m["accent"], bevel=0.02, smooth=True))
    for sx in (-0.62, 0.62):
        body.append(sl.add_box(f"HL_{sx}", (0.38, 0.12, 0.10), (sx, -2.14, 0.62), mat=m["head"], bevel=0.02, smooth=True))
        body.append(sl.add_box(f"TL_{sx}", (0.42, 0.10, 0.12), (sx, 2.22, 0.66), mat=m["tail"], bevel=0.02, smooth=True))
    wheels = [
        _make_wheel_group("wheel_fl", 0.90, -1.38, 0.33, 0.33, 0.25, m),
        _make_wheel_group("wheel_fr", -0.90, -1.38, 0.33, 0.33, 0.25, m),
        _make_wheel_group("wheel_rl", 0.90, 1.38, 0.33, 0.33, 0.26, m),
        _make_wheel_group("wheel_rr", -0.90, 1.38, 0.33, 0.33, 0.26, m),
    ]
    _finalize_vehicle("veh_jdm_coupe.glb", body, wheels)


def build_pickup_thai():
    sl.reset_scene()
    m = _vmats("#f1f5f9", "#1f2937")
    body = []
    # Double-cab 4-door pickup hull
    body.append(sl.add_box("LowerBody", (1.92, 4.95, 0.72), (0, 0, 0.78), mat=m["body"], bevel=0.12))
    body.append(sl.add_box("Cab", (1.76, 2.08, 0.72), (0, -0.35, 1.44), mat=m["body"], bevel=0.1))
    body.append(sl.add_box("CabGlass", (1.82, 1.72, 0.44), (0, -0.35, 1.48), mat=m["glass"], bevel=0.04))
    body.append(sl.add_box("WindShieldF", (1.58, 0.12, 0.48), (0, -1.36, 1.45), mat=m["glass"], bevel=0.02))
    body.append(sl.add_box("WindShieldR", (1.58, 0.12, 0.42), (0, 0.66, 1.46), mat=m["glass"], bevel=0.02))
    # Open bed liner
    body.append(sl.add_box("BedLiner", (1.58, 1.58, 0.14), (0, 1.58, 1.08), mat=m["accent"], bevel=0.02))
    for sx in (-0.78, 0.78):
        body.append(sl.add_box(f"RollBar_{sx}", (0.1, 0.65, 0.58), (sx, 0.98, 1.42), mat=m["chrome"], bevel=0.02))
    body.append(sl.add_box("RollTop", (1.66, 0.12, 0.1), (0, 0.72, 1.7), mat=m["chrome"], bevel=0.02))
    body.append(sl.add_box("Grille", (1.32, 0.18, 0.42), (0, -2.46, 0.84), mat=m["chrome"], bevel=0.04))
    body.append(sl.add_box("BumperF", (1.96, 0.28, 0.26), (0, -2.44, 0.48), mat=m["accent"], bevel=0.05))
    body.append(sl.add_box("BumperR", (1.96, 0.28, 0.26), (0, 2.46, 0.48), mat=m["accent"], bevel=0.05))
    for sx in (-0.7, 0.7):
        body.append(sl.add_box(f"HL_{sx}", (0.36, 0.14, 0.18), (sx, -2.45, 0.9), mat=m["head"], bevel=0.02))
        body.append(sl.add_box(f"TL_{sx}", (0.2, 0.14, 0.34), (sx, 2.46, 0.88), mat=m["tail"], bevel=0.02))
    wheels = [
        _make_wheel_group("wheel_fl", 0.92, -1.52, 0.41, 0.41, 0.28, m),
        _make_wheel_group("wheel_fr", -0.92, -1.52, 0.41, 0.41, 0.28, m),
        _make_wheel_group("wheel_rl", 0.92, 1.48, 0.41, 0.41, 0.28, m),
        _make_wheel_group("wheel_rr", -0.92, 1.48, 0.41, 0.41, 0.28, m),
    ]
    _finalize_vehicle("veh_pickup_thai.glb", body, wheels)


def build_superbike():
    sl.reset_scene()
    m = _vmats("#dc2626", "#181c24")
    body = []
    # Aggressive Ducati/R1M fairing + sculpted tank + tail section
    body.append(sl.add_box("Fairing", (0.58, 0.95, 0.56), (0, -0.35, 0.76), rot=(0.24, 0, 0), mat=m["body"], bevel=0.1))
    body.append(sl.add_box("NoseCone", (0.48, 0.52, 0.34), (0, -0.78, 0.88), rot=(0.35, 0, 0), mat=m["body"], bevel=0.08))
    body.append(sl.add_box("WindScreen", (0.36, 0.38, 0.24), (0, -0.68, 1.09), rot=(0.72, 0, 0), mat=m["glass"], bevel=0.03))
    body.append(sl.add_box("Tank", (0.44, 0.62, 0.28), (0, -0.05, 0.92), mat=m["body"], bevel=0.08))
    body.append(sl.add_box("Seat", (0.34, 0.54, 0.1), (0, 0.36, 0.79), mat=m["seat"], bevel=0.04))
    body.append(sl.add_box("Tail", (0.32, 0.56, 0.18), (0, 0.76, 0.92), rot=(-0.28, 0, 0), mat=m["body"], bevel=0.05))
    body.append(sl.add_box("EngineBlock", (0.38, 0.56, 0.36), (0, 0.0, 0.48), mat=m["accent"], bevel=0.05))
    body.append(sl.add_box("Handlebar", (0.72, 0.06, 0.06), (0, -0.45, 0.98), mat=m["chrome"], bevel=0.02))
    for sx in (-0.11, 0.11):
        body.append(sl.add_cyl(f"Fork_{sx}", 0.035, 0.035, 0.66, (sx, -0.64, 0.62), rot=(0.42, 0, 0), segments=8, mat=m["chrome"]))
    body.append(sl.add_cyl("Exhaust", 0.06, 0.05, 0.62, (0.24, 0.55, 0.45), rot=(1.38, 0, 0), segments=10, mat=m["chrome"]))
    body.append(sl.add_box("HL", (0.34, 0.1, 0.1), (0, -1.0, 0.88), mat=m["head"], bevel=0.02))
    body.append(sl.add_box("TL", (0.24, 0.08, 0.08), (0, 1.02, 0.97), mat=m["tail"], bevel=0.02))
    wheels = [
        _make_wheel_group("wheel_front", 0.0, -0.76, 0.32, 0.32, 0.14, m),
        _make_wheel_group("wheel_rear", 0.0, 0.72, 0.32, 0.32, 0.18, m),
    ]
    _finalize_vehicle("veh_superbike.glb", body, wheels)


def build_scooter_thai():
    sl.reset_scene()
    m = _vmats("#06b6d4", "#272e3b")
    body = []
    # Thai Wave / PCX commuter scooter silhouette
    body.append(sl.add_box("FloorDeck", (0.42, 0.68, 0.14), (0, -0.02, 0.36), mat=m["accent"], bevel=0.04))
    body.append(sl.add_box("FrontApron", (0.46, 0.28, 0.76), (0, -0.44, 0.68), rot=(0.18, 0, 0), mat=m["body"], bevel=0.08))
    body.append(sl.add_box("HeadCowl", (0.52, 0.26, 0.22), (0, -0.46, 1.08), mat=m["body"], bevel=0.06))
    body.append(sl.add_box("RearBody", (0.44, 0.95, 0.42), (0, 0.42, 0.62), mat=m["body"], bevel=0.1))
    body.append(sl.add_box("Seat", (0.36, 0.82, 0.14), (0, 0.36, 0.82), mat=m["seat"], bevel=0.05))
    body.append(sl.add_box("Handlebar", (0.68, 0.06, 0.06), (0, -0.42, 1.08), mat=m["chrome"], bevel=0.02))
    body.append(sl.add_box("GrabRail", (0.38, 0.28, 0.06), (0, 0.82, 0.86), mat=m["chrome"], bevel=0.02))
    body.append(sl.add_cyl("Exhaust", 0.05, 0.045, 0.56, (0.24, 0.56, 0.32), rot=(1.5, 0, 0), segments=10, mat=m["chrome"]))
    body.append(sl.add_box("HL", (0.26, 0.08, 0.12), (0, -0.59, 1.08), mat=m["head"], bevel=0.02))
    body.append(sl.add_box("TL", (0.24, 0.08, 0.1), (0, 0.91, 0.72), mat=m["tail"], bevel=0.02))
    wheels = [
        _make_wheel_group("wheel_front", 0.0, -0.66, 0.27, 0.27, 0.11, m),
        _make_wheel_group("wheel_rear", 0.0, 0.66, 0.27, 0.27, 0.12, m),
    ]
    _finalize_vehicle("veh_scooter_thai.glb", body, wheels)


def build_tuktuk_bkk():
    sl.reset_scene()
    m = _vmats("#1d4ed8", "#facc15")
    body = []
    # Iconic Bangkok 3-wheeler navy/yellow body + canopy + chrome bars
    body.append(sl.add_box("BaseDeck", (1.32, 2.55, 0.18), (0, 0.1, 0.38), mat=m["accent"], bevel=0.04))
    body.append(sl.add_box("FrontCowling", (1.02, 0.68, 0.82), (0, -0.92, 0.78), rot=(0.14, 0, 0), mat=m["body"], bevel=0.12))
    body.append(sl.add_box("YellowStripe", (1.06, 0.7, 0.16), (0, -0.92, 0.62), mat=m["accent"], bevel=0.02))
    body.append(sl.add_box("RearTub", (1.34, 1.38, 0.56), (0, 0.68, 0.7), mat=m["body"], bevel=0.1))
    body.append(sl.add_box("PassBench", (1.16, 0.55, 0.28), (0, 0.96, 0.72), mat=m["seat"], bevel=0.05))
    body.append(sl.add_box("Windshield", (0.98, 0.08, 0.56), (0, -0.86, 1.36), rot=(0.18, 0, 0), mat=m["glass"], bevel=0.02))
    body.append(sl.add_box("CanopyRoof", (1.38, 2.15, 0.16), (0, 0.18, 1.78), mat=m["canopy"], bevel=0.06))
    for px in (-0.62, 0.62):
        for py in (-0.78, 1.15):
            body.append(sl.add_cyl(f"Pole_{px}_{py}", 0.032, 0.032, 1.15, (px, py, 1.24), segments=8, mat=m["chrome"]))
    body.append(sl.add_cyl("HL", 0.14, 0.14, 0.12, (0, -1.28, 0.86), rot=(math.pi / 2, 0, 0), segments=12, mat=m["head"]))
    for sx in (-0.52, 0.52):
        body.append(sl.add_box(f"TL_{sx}", (0.18, 0.08, 0.12), (sx, 1.38, 0.64), mat=m["tail"], bevel=0.02))
    wheels = [
        _make_wheel_group("wheel_fl", 0.0, -1.02, 0.27, 0.27, 0.13, m),
        _make_wheel_group("wheel_rl", 0.68, 0.92, 0.27, 0.27, 0.14, m),
        _make_wheel_group("wheel_rr", -0.68, 0.92, 0.27, 0.27, 0.14, m),
    ]
    _finalize_vehicle("veh_tuktuk_bkk.glb", body, wheels)


def build_taxi_bkk():
    sl.reset_scene()
    m = _vmats("#ec4899", "#1e293b")
    body = []
    # Smooth curved Bangkok Pink Taxi sedan hull
    taxi_stations = [
        (-2.22, 0.26, 0.50, 0.64, 0.74, 0.82, 0.68),
        (-2.02, 0.25, 0.60, 0.78, 0.86, 0.91, 0.78),
        (-1.26, 0.25, 0.72, 0.86, 0.89, 0.94, 0.82),
        (-0.66, 0.26, 0.78, 0.90, 0.88, 0.92, 0.82),
        (-0.18, 0.26, 0.84, 1.42, 0.88, 0.92, 0.68),
        (0.84, 0.26, 0.84, 1.41, 0.88, 0.93, 0.68),
        (1.40, 0.27, 0.80, 0.92, 0.89, 0.93, 0.80),
        (2.08, 0.28, 0.66, 0.86, 0.85, 0.89, 0.76),
        (2.24, 0.30, 0.52, 0.68, 0.76, 0.79, 0.64),
    ]
    body.append(sl.add_subsurf_loft_body("SedanBody", taxi_stations, mat=m["body"], subsurf_levels=2))
    glass_stations = [
        (-0.64, 0.88, 0.96, 1.00, 0.78, 0.79, 0.74),
        (-0.20, 0.90, 1.18, 1.40, 0.84, 0.79, 0.66),
        (0.82, 0.90, 1.18, 1.39, 0.84, 0.79, 0.66),
        (1.32, 0.88, 0.96, 0.99, 0.76, 0.75, 0.68),
    ]
    body.append(sl.add_subsurf_loft_body("CabinGlass", glass_stations, mat=m["glass"], subsurf_levels=2))
    body.append(sl.add_box("TaxiSign", (0.62, 0.22, 0.20), (0, 0.20, 1.54), mat=m["sign"], bevel=0.04, smooth=True))
    body.append(sl.add_box("SideTrim", (1.84, 3.6, 0.10), (0, 0.0, 0.54), mat=m["gold"], bevel=0.01))
    for sx in (-0.58, 0.58):
        body.append(sl.add_box(f"HL_{sx}", (0.34, 0.12, 0.14), (sx, -2.14, 0.65), mat=m["head"], bevel=0.02, smooth=True))
        body.append(sl.add_box(f"TL_{sx}", (0.36, 0.12, 0.14), (sx, 2.18, 0.68), mat=m["tail"], bevel=0.02, smooth=True))
    wheels = [
        _make_wheel_group("wheel_fl", 0.86, -1.36, 0.32, 0.32, 0.22, m),
        _make_wheel_group("wheel_fr", -0.86, -1.36, 0.32, 0.32, 0.22, m),
        _make_wheel_group("wheel_rl", 0.86, 1.36, 0.32, 0.32, 0.22, m),
        _make_wheel_group("wheel_rr", -0.86, 1.36, 0.32, 0.32, 0.22, m),
    ]
    _finalize_vehicle("veh_taxi_bkk.glb", body, wheels)


def main():
    builders = [
        build_porsche_gt,
        build_jdm_coupe,
        build_pickup_thai,
        build_superbike,
        build_scooter_thai,
        build_tuktuk_bkk,
        build_taxi_bkk,
    ]
    for fn in builders:
        fn()
    print(f"[DONE] Generated {len(builders)} Semi-Stylized vehicles in {OUT_DIR}")


if __name__ == "__main__":
    main()
