import * as THREE from 'three';
import { VehicleBodyStyle } from '../data/vehicles';
import { HoodStyle, SpoilerStyle } from '../types/game';

export type VehicleGlbKey = 'ferrari' | 'car_concept';

export interface VehicleHardpoints {
  /** Relative Z offset from rear bumper (glbBox.min.z) for spoiler mounts (positive = forward onto trunk/deck) */
  spoilerInsetFromRear: number;
  /** Relative Y multiplier of glbBox.max.y for rear decklip height */
  spoilerDeckYRatio: number;
  /** Maximum spoiler span multiplier relative to vehicle half-width (halfW * 2 * spanRatio) */
  spoilerMaxSpanRatio: number;
  /** Relative Y offset for rear ducktail lip */
  ducktailYOffset: number;
  /** Front splitter Y clearance above ground */
  splitterY: number;
  /** Rear diffuser inset from rear bumper */
  diffuserInsetFromRear: number;
  /** Hood vent/louver anchor as fraction of front half-length */
  hoodZRatio: number;
  /** Hood surface Y ratio of glbBox.max.y */
  hoodYRatio: number;
  /** Roof scoop anchor Z offset & Y ratio */
  roofScoopZ: number;
  roofScoopYOffset: number;
  /** Max safe widebody lateral scale */
  widebodyScaleX: number;
}

export interface VehicleCustomizationSupport {
  roofScoop: boolean;
  roofScoopReasonTh?: string;
  hoodTwinScoop: boolean;
  hoodTwinScoopReasonTh?: string;
  hoodVented: boolean;
  hoodCarbon: boolean;
  spoilerStyles: readonly SpoilerStyle[];
  spoilerUnsupportedReasonTh?: string;
}

export interface VehicleModelRegistryEntry {
  modelKey: VehicleGlbKey;
  modelPath: string;
  labelTh: string;
  /** Canonical yaw rotation (radians) needed to make the model face +Z forward in world/vehicle space */
  facingYaw: number;
  /** Baked front-wheel yaw correction (radians) applied around each front hub to align wheels straight ahead */
  frontWheelYawCorrectionRad: number;
  /** Exact node names for the 4 wheel hubs inside the GLB hierarchy */
  wheelNodeNames: {
    fl: string;
    fr: string;
    rl: string;
    rr: string;
  };
  /** Node name for rotating steering wheel mesh */
  steeringWheelNodeName: string;
  /** Candidate node names to compute interior steering wheel center */
  steeringAnchorNodeNames: readonly string[];
  /** Uniform scale factor per body style mapped to this GLB */
  scaleByStyle: Partial<Record<VehicleBodyStyle, number>>;
  /** Default uniform scale if style not in map */
  defaultScale: number;
  /** Model-specific physical attachment hardpoints */
  hardpoints: VehicleHardpoints;
  /** Explicit customization support matrix */
  customizationSupport: VehicleCustomizationSupport;
  /** Audited binary GLB metrics & multi-level LOD budget (Phase B3) */
  assetBudget: {
    auditedBytes: number;
    auditedTriangles: number;
    auditedMeshes: number;
    auditedMaterials: number;
    auditedTextures: number;
    dracoCompressed: boolean;
    /** Target max triangles when used on background AI traffic */
    trafficBudgetTriangles: number;
    /** Distance thresholds (meters) for Hero GLB -> Sculpted Mid LOD -> Culled */
    lodDistances: {
      fullGlbMaxM: number;
      midSculptedMaxM: number;
      cullM: number;
    };
  };
}

export type VehicleLodTier = 'hero_glb' | 'mid_sculpted' | 'culled';

const VEHICLE_MODEL_REGISTRY: Record<VehicleGlbKey, VehicleModelRegistryEntry> = {
  ferrari: {
    modelKey: 'ferrari',
    modelPath: 'assets/models/ferrari.glb',
    labelTh: 'Ferrari 458 Italia / Supercar',
    // ferrari.glb naturally faces -Z -> rotate Y by PI to face +Z forward
    facingYaw: Math.PI,
    frontWheelYawCorrectionRad: 0,
    wheelNodeNames: {
      fl: 'wheel_fl',
      fr: 'wheel_fr',
      rl: 'wheel_rl',
      rr: 'wheel_rr',
    },
    steeringWheelNodeName: 'steering_wheel',
    steeringAnchorNodeNames: ['steering_wheel'],
    scaleByStyle: {
      supercar: 1.0,
      coupe: 0.99,
    },
    defaultScale: 1.0,
    hardpoints: {
      spoilerInsetFromRear: 0.24,
      spoilerDeckYRatio: 0.76,
      spoilerMaxSpanRatio: 0.88,
      ducktailYOffset: 0.02,
      splitterY: 0.13,
      diffuserInsetFromRear: 0.08,
      hoodZRatio: 0.56,
      hoodYRatio: 0.56,
      roofScoopZ: -0.15,
      roofScoopYOffset: 0.0,
      widebodyScaleX: 1.05,
    },
    customizationSupport: {
      roofScoop: false,
      roofScoopReasonTh: 'ไม่รองรับรุ่น Supercar หลังคาลาด/เปิดประทุน',
      hoodTwinScoop: false,
      hoodTwinScoopReasonTh: 'ไม่รองรับสกู๊ปสูงบนฝากระโปรงหน้าลาดต่ำ (เครื่องวางกลาง)',
      hoodVented: true,
      hoodCarbon: true,
      spoilerStyles: ['none', 'ducktail', 'gt_carbon', 'swan_neck'],
      spoilerUnsupportedReasonTh: 'ไม่รองรับวิงโครงแชสซีส์สูงบนบอดี้รุ่นนี้ (ใช้ GT Carbon / Swan Neck แทน)',
    },
    assetBudget: {
      auditedBytes: 1_681_572,
      auditedTriangles: 358_788,
      auditedMeshes: 51,
      auditedMaterials: 17,
      auditedTextures: 0,
      dracoCompressed: true,
      trafficBudgetTriangles: 18_000,
      lodDistances: {
        fullGlbMaxM: 65,
        midSculptedMaxM: 285,
        cullM: 285,
      },
    },
  },
  car_concept: {
    modelKey: 'car_concept',
    modelPath: 'assets/models/car_concept.glb',
    labelTh: 'BYD Seal EV / Modern Sedan-SUV',
    // car_concept.glb naturally faces +Z -> 0 yaw needed!
    facingYaw: 0,
    // car_concept.glb has baked -30 deg front-wheel turn -> apply +30 deg (+PI/6) to straighten wheels
    frontWheelYawCorrectionRad: Math.PI / 6,
    wheelNodeNames: {
      fl: 'WheelFrontL',
      fr: 'WheelFrontR',
      rl: 'WheelRearL',
      rr: 'WheelRearR',
    },
    steeringWheelNodeName: 'InteriorSteeringCylinder',
    steeringAnchorNodeNames: ['InteriorSteeringWheel01', 'InteriorSteeringDash'],
    scaleByStyle: {
      compact: 0.96,
      ev_sedan: 0.96,
      sedan: 1.0,
      suv: 1.07,
      ev_suv: 1.07,
    },
    defaultScale: 1.0,
    hardpoints: {
      spoilerInsetFromRear: 0.28,
      spoilerDeckYRatio: 0.72,
      spoilerMaxSpanRatio: 0.86,
      ducktailYOffset: 0.02,
      splitterY: 0.15,
      diffuserInsetFromRear: 0.1,
      hoodZRatio: 0.58,
      hoodYRatio: 0.62,
      roofScoopZ: -0.1,
      roofScoopYOffset: 0.015,
      widebodyScaleX: 1.055,
    },
    customizationSupport: {
      roofScoop: true,
      hoodTwinScoop: false,
      hoodTwinScoopReasonTh: 'ไม่รองรับสกู๊ปทรงสูงบนฝากระโปรงโค้ง EV/Concept (รองรับคาร์บอน/ครีบระบาย)',
      hoodVented: true,
      hoodCarbon: true,
      spoilerStyles: ['none', 'ducktail', 'gt_carbon', 'swan_neck', 'chassis_mount'],
    },
    assetBudget: {
      auditedBytes: 11_778_688,
      auditedTriangles: 213_347,
      auditedMeshes: 97,
      auditedMaterials: 29,
      auditedTextures: 15,
      dracoCompressed: false,
      trafficBudgetTriangles: 18_000,
      lodDistances: {
        fullGlbMaxM: 55,
        midSculptedMaxM: 285,
        cullM: 285,
      },
    },
  },
};

export function getVehicleModelByKey(key: VehicleGlbKey): VehicleModelRegistryEntry {
  return VEHICLE_MODEL_REGISTRY[key];
}

export function getAllVehicleModelEntries(): readonly VehicleModelRegistryEntry[] {
  return [VEHICLE_MODEL_REGISTRY.ferrari, VEHICLE_MODEL_REGISTRY.car_concept];
}

/**
 * Pure multi-level LOD tier decision for GLB-backed vehicles.
 * Switches high-triangle GLBs (`ferrari.glb` 359k tris, `car_concept.glb` 213k tris) down to
 * lightweight merged sculpted traffic rigs beyond `fullGlbMaxM`, and culls past `cullM`.
 */
export function resolveVehicleLodTier(
  distSq: number,
  entry: VehicleModelRegistryEntry
): VehicleLodTier {
  const { fullGlbMaxM, cullM } = entry.assetBudget.lodDistances;
  if (distSq > cullM * cullM) return 'culled';
  if (distSq <= fullGlbMaxM * fullGlbMaxM) return 'hero_glb';
  return 'mid_sculpted';
}

export function resolveVehicleModelEntry(style: VehicleBodyStyle): VehicleModelRegistryEntry | null {
  if (style === 'supercar' || style === 'coupe') {
    return VEHICLE_MODEL_REGISTRY.ferrari;
  }
  if (
    style === 'ev_sedan' ||
    style === 'ev_suv' ||
    style === 'compact' ||
    style === 'sedan' ||
    style === 'suv'
  ) {
    return VEHICLE_MODEL_REGISTRY.car_concept;
  }
  return null;
}

export function getScaleForVehicleStyle(entry: VehicleModelRegistryEntry, style: VehicleBodyStyle): number {
  return entry.scaleByStyle[style] ?? entry.defaultScale;
}

export interface CustomizationCompatibilityResult {
  supported: boolean;
  reasonTh?: string;
}

export function checkRoofScoopSupport(style: VehicleBodyStyle): CustomizationCompatibilityResult {
  if (style === 'bike') {
    return { supported: false, reasonTh: 'ไม่รองรับสำหรับรถจักรยานยนต์' };
  }
  const entry = resolveVehicleModelEntry(style);
  if (!entry) return { supported: true };
  return entry.customizationSupport.roofScoop
    ? { supported: true }
    : { supported: false, reasonTh: entry.customizationSupport.roofScoopReasonTh ?? 'ไม่รองรับกับตัวถังรุ่นนี้' };
}

export function checkHoodStyleSupport(
  style: VehicleBodyStyle,
  hoodStyle: HoodStyle
): CustomizationCompatibilityResult {
  if (style === 'bike') {
    return { supported: hoodStyle === 'stock', reasonTh: 'ไม่รองรับสำหรับรถจักรยานยนต์' };
  }
  if (hoodStyle === 'stock') return { supported: true };
  const entry = resolveVehicleModelEntry(style);
  if (!entry) return { supported: true };
  if (hoodStyle === 'twin_scoop' && !entry.customizationSupport.hoodTwinScoop) {
    return {
      supported: false,
      reasonTh: entry.customizationSupport.hoodTwinScoopReasonTh ?? 'ไม่รองรับกับฝากระโปรงรุ่นนี้',
    };
  }
  if (hoodStyle === 'vented' && !entry.customizationSupport.hoodVented) {
    return { supported: false, reasonTh: 'ไม่รองรับกับฝากระโปรงรุ่นนี้' };
  }
  if (hoodStyle === 'carbon' && !entry.customizationSupport.hoodCarbon) {
    return { supported: false, reasonTh: 'ไม่รองรับกับฝากระโปรงรุ่นนี้' };
  }
  return { supported: true };
}

export function checkSpoilerStyleSupport(
  style: VehicleBodyStyle,
  spoilerStyle: SpoilerStyle
): CustomizationCompatibilityResult {
  if (style === 'bike') {
    return { supported: spoilerStyle === 'none', reasonTh: 'ไม่รองรับสำหรับรถจักรยานยนต์' };
  }
  const entry = resolveVehicleModelEntry(style);
  if (!entry) return { supported: true };
  if (entry.customizationSupport.spoilerStyles.includes(spoilerStyle)) {
    return { supported: true };
  }
  return {
    supported: false,
    reasonTh: entry.customizationSupport.spoilerUnsupportedReasonTh ?? 'ไม่รองรับสปอยเลอร์ทรงนี้กับตัวถังรุ่นนี้',
  };
}

/**
 * Straightens baked front-wheel steering angles (e.g., car_concept.glb's -30° front wheel turn)
 * on static/traffic GLB instances where full steerPivot rigging is not built.
 */
export function straightenGlbFrontWheelsInPlace(
  root: THREE.Object3D,
  entry: VehicleModelRegistryEntry
): number {
  if (Math.abs(entry.frontWheelYawCorrectionRad) < 1e-4) return 0;
  let fixedCount = 0;
  const frontNames = [entry.wheelNodeNames.fl, entry.wheelNodeNames.fr];
  root.updateMatrixWorld(true);
  const hubPos = new THREE.Vector3();

  for (const wn of frontNames) {
    const wObj = root.getObjectByName(wn);
    if (!wObj || !wObj.parent) continue;
    const parent = wObj.parent;
    wObj.getWorldPosition(hubPos);
    parent.worldToLocal(hubPos);

    const pivot = new THREE.Group();
    pivot.name = `${wn}_straightenPivot`;
    pivot.position.copy(hubPos);
    parent.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(wObj);
    pivot.rotation.y += entry.frontWheelYawCorrectionRad;
    fixedCount += 1;
  }
  return fixedCount;
}
