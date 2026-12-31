import * as THREE from 'three';
import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  COASTAL_LOOP_RADIUS_M,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUBURB_BLOCK_SPACING_M,
  TOLLWAY_EW,
  TOLLWAY_NS,
  checkVehicleObbCollision,
  findNearbyTollPlaza,
  queryMegaRoadField,
  stepKnockbackWithCollisions,
} from './megaWorldCore';
import { CityBoxCollider } from './cityCollisions';
import { HANDCRAFTED_SPLINE_ROADS } from './handcraftedRoads';
import { NearbyTrafficCarInfo } from './cityEntities';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import { buildSculptedVehicleRig, SculptedVehicleRig, SculptedVehicleStyle } from './sculptedVehicles';
import { computeTrafficLodState } from './perfUtils';
import {
  VehicleGlbKey,
  VehicleLodTier,
  getVehicleModelByKey,
  resolveVehicleLodTier,
  straightenGlbFrontWheelsInPlace,
} from './vehicleModelRegistry';
import {
  EmergencyUnitPoint,
  IntersectionTurnState,
  MegaRoundaboutState,
  PedestrianHazardPoint,
  RoadClosureZone,
  TrafficSpeedTier,
  classifyTrafficSpeedTier,
  computeCongestionFactor,
  computeLaneDisciplineOffset,
  computeRingLaneRadius,
  createIntersectionTurnState,
  createMegaRoundaboutState,
  evaluateEmergencyYield,
  evaluatePedestrianHazard,
  evaluateRoadClosure,
  stepIntersectionTurn,
  stepMegaRoundaboutTraffic,
  tryStartIntersectionTurn,
} from './trafficRouting';

/**
 * Dense Multi-Lane Live AI Traffic System (68 active vehicles on GPU, 14 on Software WebGL).
 * Features:
 * - Registry-driven GLB orientation & front-wheel alignment (fixes backward EVs & -30° front wheels)
 * - Collision-safe knockback against buildings, roundabout, bridges & water (zero clipping/teleporting)
 * - Continuous Victory Monument roundabout traversal & smooth 4-way curved intersection turning
 * - Real nearby claimable traffic vehicle lookup & clean ownership transfer
 */

export interface DenseTrafficCar {
  id: number;
  rig: SculptedVehicleRig;
  bodyStyle: SculptedVehicleStyle;
  colorHex: string;
  labelTh: string;
  halfW: number;
  halfL: number;
  massRatio: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  heading: number;
  speed: number;
  targetSpeed: number;
  speedTier: TrafficSpeedTier;
  mode: 'ns_grid' | 'ew_grid' | 'ring_motorway' | 'coastal_loop' | 'tollway_ew' | 'tollway_ns' | 'spline_road';
  splineRoadIdx?: number;
  splineSamplePos?: number;
  laneCoord: number;
  laneShiftOffset: number;
  overtakeDir: -1 | 0 | 1;
  overtakeTimer: number;
  direction: 1 | -1;
  ringAngle: number;
  braking: boolean;
  knockVx: number;
  knockVz: number;
  knockYawVel: number;
  knockTimer: number;
  lastCastShadow: boolean;
  needsTerrainSnap: boolean;
  glbShadowMeshes: THREE.Mesh[];
  glbWheelNodes: THREE.Object3D[];
  glbRoot: THREE.Object3D | null;
  glbModelKey:
    | VehicleGlbKey
    | 'sedan_silver'
    | 'suv_black'
    | 'veh_taxi_bkk'
    | 'veh_tuktuk_bkk'
    | 'veh_pickup_thai'
    | 'veh_jdm_coupe'
    | 'veh_superbike'
    | 'veh_scooter_thai'
    | null;
  activeLodTier: VehicleLodTier;
  roundaboutState: MegaRoundaboutState;
  turnState: IntersectionTurnState;
  uTurnActive: boolean;
  uTurnTimer: number;
  uTurnDuration: number;
  uTurnStartX: number;
  uTurnStartZ: number;
  uTurnEndX: number;
  uTurnEndZ: number;
  uTurnStartHeading: number;
  uTurnEndHeading: number;
  uTurnTargetLaneCoord: number;
  uTurnTargetDir: 1 | -1;
  aiDesiredSpeed: number;
  aiStoppedForSignal: boolean;
  aiBraking: boolean;
  aiTurnBlinker: -1 | 0 | 1;
  aiLastProbeX: number;
  aiLastProbeZ: number;
}

export interface ClaimedTrafficVehicleInfo extends NearbyTrafficCarInfo {
  bodyStyle: SculptedVehicleStyle;
  labelTh: string;
  cruiseSpeed: number;
}

export type TrafficCollisionFault = 'player' | 'npc' | 'shared';

export interface DenseTrafficUpdateResult {
  hitTraffic: boolean;
  impactDamage: number;
  fault: TrafficCollisionFault;
  heatDelta: number;
  overlap: number;
  normalX: number;
  normalZ: number;
  otherX: number;
  otherZ: number;
  otherVx: number;
  otherVz: number;
  otherMassRatio: number;
}

/**
 * Pure physics fault evaluator using closing velocity projections along the contact normal
 * (normalX, normalZ points from the NPC vehicle toward the player vehicle).
 */
export function evaluateTrafficCollisionFault(
  playerVx: number,
  playerVz: number,
  aiVx: number,
  aiVz: number,
  normalX: number,
  normalZ: number
): { fault: TrafficCollisionFault; heatDelta: number; playerIntoMs: number; aiIntoMs: number } {
  const playerIntoMs = -(playerVx * normalX + playerVz * normalZ);
  const aiIntoMs = aiVx * normalX + aiVz * normalZ;
  const closingMs = Math.max(0, playerIntoMs + aiIntoMs);

  // Player stopped/moving away or NPC clearly driving faster into the collision -> NPC fault
  if (
    (playerIntoMs <= 2.2 && aiIntoMs > 1.0) ||
    (playerIntoMs < 0 && aiIntoMs > 0) ||
    (aiIntoMs >= 3.0 && aiIntoMs > playerIntoMs * 1.25)
  ) {
    return { fault: 'npc', heatDelta: 0, playerIntoMs, aiIntoMs };
  }

  // Player clearly driving faster into the NPC -> Player fault
  if (playerIntoMs >= 3.8 && playerIntoMs >= aiIntoMs * 1.2) {
    const heatDelta = closingMs >= 14 ? 12 : closingMs >= 8 ? 7 : 3;
    return { fault: 'player', heatDelta, playerIntoMs, aiIntoMs };
  }

  // Gentle brush or ambiguous simultaneous side-swipe -> benefit of the doubt
  return { fault: 'shared', heatDelta: 0, playerIntoMs, aiIntoMs };
}

const TRAFFIC_ROSTER: Array<{
  style: SculptedVehicleStyle;
  color: string;
  labelTh: string;
  cruiseSpeed: number;
  halfW: number;
  halfL: number;
  massRatio: number;
  glbModel?:
    | 'ferrari'
    | 'car_concept'
    | 'sedan_silver'
    | 'suv_black'
    | 'veh_taxi_bkk'
    | 'veh_tuktuk_bkk'
    | 'veh_pickup_thai'
    | 'veh_jdm_coupe'
    | 'veh_superbike'
    | 'veh_scooter_thai';
}> = [
  { style: 'sedan', color: '#e2e8f0', labelTh: 'Toyota Camry', cruiseSpeed: 15.5, halfW: 0.86, halfL: 2.02, massRatio: 1.0, glbModel: 'sedan_silver' },
  { style: 'sedan', color: '#334155', labelTh: 'Honda Accord', cruiseSpeed: 16.0, halfW: 0.86, halfL: 2.02, massRatio: 1.0, glbModel: 'sedan_silver' },
  { style: 'sedan', color: '#b91c1c', labelTh: 'Mazda 3', cruiseSpeed: 15.8, halfW: 0.85, halfL: 1.98, massRatio: 0.95, glbModel: 'veh_jdm_coupe' },
  { style: 'taxi', color: '#ec4899', labelTh: 'แท็กซี่ชมพู กทม.', cruiseSpeed: 14.5, halfW: 0.86, halfL: 2.02, massRatio: 1.0, glbModel: 'veh_taxi_bkk' },
  { style: 'pickup', color: '#cbd5e1', labelTh: 'Isuzu D-Max', cruiseSpeed: 15.0, halfW: 0.92, halfL: 2.26, massRatio: 1.35, glbModel: 'veh_pickup_thai' },
  { style: 'pickup', color: '#1e293b', labelTh: 'Toyota Hilux Revo', cruiseSpeed: 15.4, halfW: 0.92, halfL: 2.26, massRatio: 1.38, glbModel: 'veh_pickup_thai' },
  { style: 'suv', color: '#f8fafc', labelTh: 'Toyota Fortuner', cruiseSpeed: 16.2, halfW: 0.93, halfL: 2.18, massRatio: 1.32, glbModel: 'suv_black' },
  {
    style: 'ev_sedan',
    color: '#0284c7',
    labelTh: 'BYD Seal EV',
    cruiseSpeed: 17.5,
    halfW: 0.88,
    halfL: 2.04,
    massRatio: 1.15,
    glbModel: 'car_concept',
  },
  {
    style: 'coupe',
    color: '#dc2626',
    labelTh: 'Ferrari 458 Italia',
    cruiseSpeed: 21.0,
    halfW: 0.88,
    halfL: 2.0,
    massRatio: 0.96,
    glbModel: 'ferrari',
  },
  { style: 'bus', color: '#1d4ed8', labelTh: 'รถเมล์ ปอ. ไฟฟ้า', cruiseSpeed: 11.2, halfW: 1.16, halfL: 4.35, massRatio: 2.6 },
  { style: 'bike', color: '#ef4444', labelTh: 'มอเตอร์ไซค์บิ๊กไบค์ 1000cc', cruiseSpeed: 18.2, halfW: 0.42, halfL: 1.05, massRatio: 0.35, glbModel: 'veh_superbike' },
  { style: 'bike', color: '#38bdf8', labelTh: 'สกู๊ตเตอร์ 160cc กทม.', cruiseSpeed: 14.8, halfW: 0.4, halfL: 0.98, massRatio: 0.3, glbModel: 'veh_scooter_thai' },
  { style: 'tuktuk', color: '#0284c7', labelTh: 'รถตุ๊กตุ๊ก กทม.', cruiseSpeed: 12.2, halfW: 0.72, halfL: 1.48, massRatio: 0.55, glbModel: 'veh_tuktuk_bkk' },
];

export class DenseTrafficController {
  public readonly root = new THREE.Group();
  public readonly cars: DenseTrafficCar[] = [];
  private readonly spawnRadius = 560;
  private readonly despawnRadius = 660;
  private readonly glbPaintCache = new Map<string, THREE.MeshPhysicalMaterial>();
  private readonly updateOut: DenseTrafficUpdateResult = {
    hitTraffic: false,
    impactDamage: 0,
    fault: 'shared',
    heatDelta: 0,
    overlap: 0,
    normalX: 0,
    normalZ: 0,
    otherX: 0,
    otherZ: 0,
    otherVx: 0,
    otherVz: 0,
    otherMassRatio: 1.0,
  };
  private frameCounter = 0;
  private lastNightState: boolean | null = null;
  private collisionCooldown = 0;
  private activeLimit = 999;
  private disposed = false;
  private readonly isMobile: boolean;

  public setDensity(density: 'off' | 'low' | 'normal' | 'high') {
    const total = this.cars.length;
    if (total <= 0) return;
    if (density === 'off') {
      this.activeLimit = 0;
      for (let i = 0; i < total; i++) {
        this.cars[i].rig.root.visible = false;
      }
      return;
    }
    if (density === 'low') {
      this.activeLimit = Math.max(2, Math.round(total * 0.25));
    } else if (density === 'normal') {
      this.activeLimit = Math.max(4, Math.round(total * 0.45));
    } else {
      this.activeLimit = total;
    }
  }

  private readonly isSoftwareGl: boolean;

  constructor(
    parentGroup: THREE.Group,
    isSoftwareGl: boolean,
    opts?: { isMobile?: boolean; maxCars?: number }
  ) {
    parentGroup.add(this.root);
    this.isMobile = Boolean(opts?.isMobile);
    this.isSoftwareGl = Boolean(isSoftwareGl);
    const count = isSoftwareGl
      ? 8
      : this.isMobile
      ? Math.min(18, opts?.maxCars ?? 18)
      : Math.min(24, opts?.maxCars ?? 24);
    let glbUpgradeCount = 0;
    const maxGlbTrafficCars = this.isMobile ? 4 : 10;
    for (let i = 0; i < count; i++) {
      const def = TRAFFIC_ROSTER[i % TRAFFIC_ROSTER.length];
      // Compact merged traffic rig keeps 100% of sculpted bodywork & 5-spoke alloys while slashing draw calls >80%
      const rig = buildSculptedVehicleRig(def.color, def.style, `กท ${1100 + i * 73}`, true);
      if (this.isMobile) {
        for (let s = 0; s < rig.shadowMeshes.length; s++) {
          rig.shadowMeshes[s].castShadow = false;
        }
      }
      this.root.add(rig.root);
      const car: DenseTrafficCar = {
        id: i,
        rig,
        bodyStyle: def.style,
        colorHex: def.color,
        labelTh: def.labelTh,
        halfW: def.halfW,
        halfL: def.halfL,
        massRatio: def.massRatio,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        heading: 0,
        speed: def.cruiseSpeed,
        targetSpeed: def.cruiseSpeed,
        speedTier: classifyTrafficSpeedTier(def.style, def.cruiseSpeed),
        mode: 'ns_grid',
        laneCoord: 0,
        laneShiftOffset: 0,
        overtakeDir: 0,
        overtakeTimer: 0,
        direction: 1,
        ringAngle: 0,
        braking: false,
        knockVx: 0,
        knockVz: 0,
        knockYawVel: 0,
        knockTimer: 0,
        lastCastShadow: !this.isMobile,
        needsTerrainSnap: true,
        glbShadowMeshes: [],
        glbWheelNodes: [],
        glbRoot: null,
        glbModelKey: null,
        activeLodTier: 'mid_sculpted',
        roundaboutState: createMegaRoundaboutState(),
        turnState: createIntersectionTurnState(),
        uTurnActive: false,
        uTurnTimer: 0,
        uTurnDuration: 1.35,
        uTurnStartX: 0,
        uTurnStartZ: 0,
        uTurnEndX: 0,
        uTurnEndZ: 0,
        uTurnStartHeading: 0,
        uTurnEndHeading: 0,
        uTurnTargetLaneCoord: 0,
        uTurnTargetDir: 1,
        aiDesiredSpeed: def.cruiseSpeed,
        aiStoppedForSignal: false,
        aiBraking: false,
        aiTurnBlinker: 0,
        aiLastProbeX: Number.NaN,
        aiLastProbeZ: Number.NaN,
      };
      this.respawnCarNear(car, 0, 140, i, true);
      this.cars.push(car);

      // Upgrade a budgeted subset of hero traffic coupes & EVs to real GLB meshes on GPU only,
      // replacing heavy multi-draw-call car_concept (109 DC) / ferrari (51 DC) with 1-DC GLBs on mobile/tablet!
      if (def.glbModel && (!isSoftwareGl || def.glbModel.startsWith('veh_')) && glbUpgradeCount < maxGlbTrafficCars) {
        glbUpgradeCount += 1;
        const effectiveGlb =
          this.isMobile && (def.glbModel === 'car_concept' || def.glbModel === 'ferrari')
            ? def.glbModel === 'ferrari'
              ? 'veh_jdm_coupe'
              : 'sedan_silver'
            : def.glbModel;
        void this.attachGlbVisual(car, effectiveGlb, def.color);
      }
    }
  }

  private async attachGlbVisual(
    car: DenseTrafficCar,
    modelKey:
      | 'ferrari'
      | 'car_concept'
      | 'sedan_silver'
      | 'suv_black'
      | 'veh_taxi_bkk'
      | 'veh_tuktuk_bkk'
      | 'veh_pickup_thai'
      | 'veh_jdm_coupe'
      | 'veh_superbike'
      | 'veh_scooter_thai',
    colorHex: string
  ) {
    const cloned = await assetLibrary.cloneModel(modelKey, false);
    if (!cloned || this.disposed) return;

    const isDirectGlb = modelKey !== 'ferrari' && modelKey !== 'car_concept';
    const normalized = normalizeGltfRoot(cloned.root, car.halfL * 2.04, 'length');

    if (isDirectGlb) {
      const glbShadows: THREE.Mesh[] = [];
      const glbWheels: THREE.Object3D[] = [];
      normalized.traverse((obj) => {
        const ln = (obj.name || '').toLowerCase();
        if (ln.includes('wheel') && !ln.includes('steer')) {
          glbWheels.push(obj);
        }
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = car.lastCastShadow;
        mesh.receiveShadow = true;
        glbShadows.push(mesh);
      });
      harmonizeStylizedObject(normalized, { role: 'vehicle', castShadow: car.lastCastShadow });
      if (modelKey.startsWith('veh_')) {
        this.mergeDirectTrafficBodyMeshes(normalized, glbWheels, glbShadows, car.lastCastShadow);
      }
      car.glbShadowMeshes = glbShadows;
      car.glbWheelNodes = glbWheels;
      car.glbRoot = normalized;
      car.glbModelKey = modelKey;
      normalized.visible = false;
      car.activeLodTier = 'mid_sculpted';
      car.rig.root.add(normalized);
      return;
    }

    const entry = getVehicleModelByKey(modelKey);
    // Authoritative facing yaw from Vehicle Model Registry (fixes car_concept driving backward!)
    normalized.rotation.y = entry.facingYaw;
    // Straighten pre-turned GLB front wheels (fixes car_concept -30° front wheel offset!)
    straightenGlbFrontWheelsInPlace(normalized, entry);

    const key = colorHex.toLowerCase();
    let sharedPaint = this.glbPaintCache.get(key);
    if (!sharedPaint) {
      sharedPaint = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colorHex),
        metalness: 0.62,
        roughness: 0.18,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
      });
      this.glbPaintCache.set(key, sharedPaint);
    }

    const glbShadows: THREE.Mesh[] = [];
    const glbWheels: THREE.Object3D[] = [];
    const wheelNameSet = new Set(Object.values(entry.wheelNodeNames));
    normalized.traverse((obj) => {
      if (wheelNameSet.has(obj.name)) {
        glbWheels.push(obj);
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const matName = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name).join(' ')
        : mesh.material?.name ?? '';
      const combo = `${mesh.name || ''} ${matName}`.toLowerCase();
      const isMainBody = combo.includes('body') || combo.includes('paint') || combo.includes('chassis');
      mesh.castShadow = isMainBody && car.lastCastShadow;
      mesh.receiveShadow = isMainBody;
      if (isMainBody) glbShadows.push(mesh);
      if (combo.includes('body_color') || mesh.name === 'body' || combo.includes('paint 1')) {
        mesh.material = sharedPaint!;
      }
    });
    car.glbShadowMeshes = glbShadows;
    car.glbWheelNodes = glbWheels;
    car.glbRoot = normalized;
    car.glbModelKey = modelKey;
    // Start hidden until distance LOD confirms car is inside fullGlbMaxM
    normalized.visible = false;
    car.activeLodTier = 'mid_sculpted';
    car.rig.root.add(normalized);
  }

  /**
   * Merges static untextured opaque & emissive primitives on direct Blender `veh_*` GLBs
   * into at most 2 vertex-colored draw calls while preserving transparent glass and spinning wheels.
   */
  private mergeDirectTrafficBodyMeshes(
    normalized: THREE.Group,
    wheelNodes: readonly THREE.Object3D[],
    shadowMeshes: THREE.Mesh[],
    castShadow: boolean
  ): void {
    const wheelDescendants = new Set<THREE.Object3D>();
    for (let i = 0; i < wheelNodes.length; i++) {
      wheelNodes[i].traverse((d) => wheelDescendants.add(d));
    }

    normalized.updateMatrixWorld(true);
    const opaqueBucket: Array<{ mesh: THREE.Mesh; std: THREE.MeshStandardMaterial }> = [];
    const emissiveBucket: Array<{ mesh: THREE.Mesh; std: THREE.MeshStandardMaterial }> = [];

    normalized.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (wheelDescendants.has(obj)) return;
      if (Array.isArray(obj.material) || !obj.geometry?.attributes?.position) return;
      const mat = obj.material as THREE.Material;
      if (!('isMeshStandardMaterial' in mat) || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        return;
      }
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map || std.normalMap || std.roughnessMap || std.emissiveMap) return;
      if (std.transparent || std.opacity < 0.99) return;
      if (std.userData.__hasCustomWorldShader) return;
      const nm = (std.name || '').toLowerCase();
      if (nm.includes('glass') || nm.includes('window')) return;

      const emSum =
        ((std.emissive?.r ?? 0) + (std.emissive?.g ?? 0) + (std.emissive?.b ?? 0)) *
        (std.emissiveIntensity ?? 1);
      if (emSum > 0.02) {
        emissiveBucket.push({ mesh: obj, std });
      } else {
        opaqueBucket.push({ mesh: obj, std });
      }
    });

    const mergeBucket = (
      bucket: Array<{ mesh: THREE.Mesh; std: THREE.MeshStandardMaterial }>,
      isEmissive: boolean
    ) => {
      if (bucket.length < 2) return;
      const positions: number[] = [];
      const normals: number[] = [];
      const colors: number[] = [];
      const removed = new Set<THREE.Mesh>();

      for (let i = 0; i < bucket.length; i++) {
        const { mesh, std } = bucket[i];
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        g.applyMatrix4(mesh.matrixWorld);

        const posAttr = g.attributes.position;
        const nrmAttr = g.attributes.normal;
        const colAttr = g.attributes.color;
        const vCount = posAttr.count;
        const cr = isEmissive ? Math.min(1, std.emissive.r * Math.max(0.8, std.emissiveIntensity)) : std.color.r;
        const cg = isEmissive ? Math.min(1, std.emissive.g * Math.max(0.8, std.emissiveIntensity)) : std.color.g;
        const cb = isEmissive ? Math.min(1, std.emissive.b * Math.max(0.8, std.emissiveIntensity)) : std.color.b;

        for (let vi = 0; vi < vCount; vi++) {
          positions.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
          normals.push(nrmAttr.getX(vi), nrmAttr.getY(vi), nrmAttr.getZ(vi));
          const er = colAttr ? colAttr.getX(vi) : 1;
          const eg = colAttr ? colAttr.getY(vi) : 1;
          const eb = colAttr ? colAttr.getZ(vi) : 1;
          colors.push(cr * er, cg * eg, cb * eb);
        }
        g.dispose();
        removed.add(mesh);
        mesh.parent?.remove(mesh);
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      mergedGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      mergedGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();

      const mergedMat = isEmissive
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })
        : new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.34,
            metalness: 0.38,
          });
      const mergedMesh = new THREE.Mesh(mergedGeo, mergedMat);
      mergedMesh.castShadow = !isEmissive && castShadow;
      mergedMesh.receiveShadow = !isEmissive;
      normalized.add(mergedMesh);

      for (let i = shadowMeshes.length - 1; i >= 0; i--) {
        if (removed.has(shadowMeshes[i])) shadowMeshes.splice(i, 1);
      }
      if (!isEmissive) shadowMeshes.push(mergedMesh);
    };

    mergeBucket(opaqueBucket, false);
    mergeBucket(emissiveBucket, true);
  }

  /** Find nearest eligible AI traffic vehicle that the player can claim/hotwire on foot. */
  public findNearestClaimableCar(
    px: number,
    pz: number,
    py: number,
    maxDist = 6.5
  ): NearbyTrafficCarInfo | null {
    let best: NearbyTrafficCarInfo | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.rig.root.visible) continue;
      if (Math.abs(car.worldY - py) > 2.4) continue;
      // Only allow claiming cars moving slow enough or stopped/adjacent (< 16 m/s)
      if (car.speed > 16.5) continue;
      const d = Math.hypot(car.worldX - px, car.worldZ - pz);
      if (d <= bestDist) {
        bestDist = d;
        best = {
          index: i,
          colorHex: car.colorHex,
          isPolice: false,
          x: car.worldX,
          z: car.worldZ,
          heading: car.heading,
          dist: d,
        };
      }
    }
    return best;
  }

  /**
   * Claim an AI traffic vehicle by index: captures its exact world pose & style,
   * then cleanly removes/relocates the AI slot far away so the claimed vehicle
   * never duplicates or keeps driving under AI control.
   */
  public claimCarByIndex(
    index: number,
    playerX: number,
    playerZ: number,
    maxDist = 11.0
  ): ClaimedTrafficVehicleInfo | null {
    if (index < 0 || index >= this.cars.length) return null;
    const car = this.cars[index];
    const dist = Math.hypot(car.worldX - playerX, car.worldZ - playerZ);
    if (dist > maxDist) return null;

    const claimed: ClaimedTrafficVehicleInfo = {
      index,
      colorHex: car.colorHex,
      isPolice: false,
      x: car.worldX,
      z: car.worldZ,
      heading: car.heading,
      dist,
      bodyStyle: car.bodyStyle,
      labelTh: car.labelTh,
      cruiseSpeed: car.targetSpeed,
    };

    // Relocate this AI slot cleanly out of sight so player takes sole ownership of this vehicle
    this.respawnCarNear(car, playerX, playerZ, index + 23, false);
    car.speed = 0;
    car.knockTimer = 0;
    car.rig.root.visible = false;
    return claimed;
  }

  private respawnCarNear(car: DenseTrafficCar, px: number, pz: number, seedIdx: number, initial = false) {
    car.needsTerrainSnap = true;
    car.uTurnActive = false;
    car.uTurnTimer = 0;
    car.laneShiftOffset = 0;
    car.overtakeDir = 0;
    car.overtakeTimer = 0;
    car.knockVx = 0;
    car.knockVz = 0;
    car.knockYawVel = 0;
    car.knockTimer = 0;
    car.roundaboutState = createMegaRoundaboutState();
    car.turnState = createIntersectionTurnState();

    const rPlayer = Math.hypot(px, pz);
    const isOpenHighwayStretch =
      rPlayer > CBD_HALF_EXTENT_M + 180 ||
      Math.abs(rPlayer - OUTER_RING_MOTORWAY_RADIUS_M) < 480 ||
      Math.abs(rPlayer - COASTAL_LOOP_RADIUS_M) < 480;
    const minDist = initial ? (isOpenHighwayStretch ? 96 : 38) : isOpenHighwayStretch ? 285 : 210;
    const maxDist = initial ? (isOpenHighwayStretch ? 460 : 220) : this.spawnRadius;
    const dist = minDist + ((seedIdx * 97 + Math.random() * 140) % Math.max(40, maxDist - minDist));
    const dir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
    const isFast = car.speedTier === 'fast';

    if (Math.abs(rPlayer - OUTER_RING_MOTORWAY_RADIUS_M) < 420) {
      car.mode = 'ring_motorway';
      car.laneCoord = computeRingLaneRadius(OUTER_RING_MOTORWAY_RADIUS_M, dir, car.speedTier, false);
      car.direction = dir;
      const baseAngle = Math.atan2(pz, px);
      car.ringAngle = baseAngle + ((Math.random() - 0.5) * (dist * 2)) / OUTER_RING_MOTORWAY_RADIUS_M;
      car.worldX = Math.cos(car.ringAngle) * car.laneCoord;
      car.worldZ = Math.sin(car.ringAngle) * car.laneCoord;
      // Slow right lane vs fast left lane cruise speed spread
      car.targetSpeed = isFast ? 30 + (seedIdx % 4) * 2.6 : 19 + (seedIdx % 4) * 1.6;
      car.speed = car.targetSpeed;
      return;
    }

    if (Math.abs(rPlayer - COASTAL_LOOP_RADIUS_M) < 420) {
      car.mode = 'coastal_loop';
      car.laneCoord = computeRingLaneRadius(COASTAL_LOOP_RADIUS_M, dir, car.speedTier, true);
      car.direction = dir;
      const baseAngle = Math.atan2(pz, px);
      car.ringAngle = baseAngle + ((Math.random() - 0.5) * (dist * 2)) / COASTAL_LOOP_RADIUS_M;
      car.worldX = Math.cos(car.ringAngle) * car.laneCoord;
      car.worldZ = Math.sin(car.ringAngle) * car.laneCoord;
      car.targetSpeed = isFast ? 26 + (seedIdx % 4) * 2.2 : 16.5 + (seedIdx % 4) * 1.4;
      car.speed = car.targetSpeed;
      return;
    }

    // Route ~16% of inner-city traffic cleanly along our curved spline boulevards & elevated flyover!
    if (rPlayer < CBD_HALF_EXTENT_M + 600 && seedIdx % 6 === 0) {
      const urbanSplines = HANDCRAFTED_SPLINE_ROADS.map((road, idx) => ({ road, idx })).filter(
        (e) => !e.road.isMountainTouge
      );
      if (urbanSplines.length > 0) {
        const pick = urbanSplines[(seedIdx + Math.floor(Math.random() * urbanSplines.length)) % urbanSplines.length];
        const samples = pick.road.samples;
        const posIdx = Math.max(2, Math.min(samples.length - 3, Math.random() * (samples.length - 4) + 2));
        const s = samples[Math.floor(posIdx)];
        const laneOff = dir * -3.1;
        car.mode = 'spline_road';
        car.splineRoadIdx = pick.idx;
        car.splineSamplePos = posIdx;
        car.direction = dir;
        car.worldX = s.x + s.nx * laneOff;
        car.worldY = Math.max(0, s.y);
        car.worldZ = s.z + s.nz * laneOff;
        car.heading = Math.atan2(dir * s.tx, dir * s.tz);
        car.targetSpeed = pick.road.isElevatedFlyover ? 18 + (seedIdx % 4) * 1.8 : 11.5 + (seedIdx % 4) * 1.5;
        car.speed = car.targetSpeed;
        car.laneCoord = 0;
        return;
      }
    }

    if (Math.abs(pz - TOLLWAY_EW.z) < 280 && Math.abs(px) < 11_800) {
      car.mode = 'tollway_ew';
      car.direction = dir;
      const tollOff = computeLaneDisciplineOffset(car.speedTier, 'tollway');
      const laneZ = TOLLWAY_EW.z + (dir > 0 ? -tollOff : tollOff);
      car.laneCoord = laneZ;
      car.worldX = px + (Math.random() > 0.5 ? dist : -dist);
      car.worldZ = laneZ;
      car.targetSpeed = isFast ? 31 + (seedIdx % 4) * 2.5 : 19.5 + (seedIdx % 4) * 1.5;
      car.speed = car.targetSpeed;
      return;
    }

    if (Math.abs(px - TOLLWAY_NS.x) < 280 && Math.abs(pz) < 11_800) {
      car.mode = 'tollway_ns';
      car.direction = dir;
      const tollOff = computeLaneDisciplineOffset(car.speedTier, 'tollway');
      const laneX = TOLLWAY_NS.x + (dir > 0 ? tollOff : -tollOff);
      car.laneCoord = laneX;
      car.worldX = laneX;
      car.worldZ = pz + (Math.random() > 0.5 ? dist : -dist);
      car.targetSpeed = isFast ? 31 + (seedIdx % 4) * 2.5 : 19.5 + (seedIdx % 4) * 1.5;
      car.speed = car.targetSpeed;
      return;
    }

    const inCbd = Math.abs(px) <= CBD_HALF_EXTENT_M && Math.abs(pz) <= CBD_HALF_EXTENT_M;
    const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;

    if (seedIdx % 2 === 0) {
      car.mode = 'ns_grid';
      const gridStep = Math.round(px / spacing) + (seedIdx % 3) - 1;
      const roadX = gridStep * spacing;
      const roadKind = inCbd ? (roadX === 0 ? 'cbd_arterial' : 'cbd_grid') : 'suburb';
      const laneOffset = computeLaneDisciplineOffset(car.speedTier, roadKind);
      car.direction = dir;
      car.laneCoord = roadX + (dir > 0 ? laneOffset : -laneOffset);
      car.worldX = car.laneCoord;
      car.worldZ = pz + (Math.random() > 0.5 ? dist : -dist);
      if (Math.hypot(car.worldX, car.worldZ) < 64) {
        car.worldZ = car.worldZ >= 0 ? 92 : -92;
      }
      car.heading = dir > 0 ? 0 : Math.PI;
    } else {
      car.mode = 'ew_grid';
      const gridStep = Math.round(pz / spacing) + (seedIdx % 3) - 1;
      const roadZ = gridStep * spacing;
      const roadKind = inCbd ? (roadZ === 0 ? 'cbd_arterial' : 'cbd_grid') : 'suburb';
      const laneOffset = computeLaneDisciplineOffset(car.speedTier, roadKind);
      car.direction = dir;
      car.laneCoord = roadZ + (dir > 0 ? -laneOffset : laneOffset);
      car.worldX = px + (Math.random() > 0.5 ? dist : -dist);
      car.worldZ = car.laneCoord;
      if (Math.hypot(car.worldX, car.worldZ) < 64) {
        car.worldX = car.worldX >= 0 ? 92 : -92;
      }
      car.heading = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    car.targetSpeed = inCbd
      ? isFast
        ? 18.2 + (seedIdx % 4) * 1.6
        : 11.4 + (seedIdx % 4) * 1.1
      : isFast
      ? 23.0 + (seedIdx % 4) * 2.0
      : 14.2 + (seedIdx % 4) * 1.2;
    car.speed = car.targetSpeed;
  }

  private canShiftToOffset(car: DenseTrafficCar, selfIdx: number, candShift: number): boolean {
    const rightX = Math.cos(car.heading);
    const rightZ = -Math.sin(car.heading);
    const fwdX = Math.sin(car.heading);
    const fwdZ = Math.cos(car.heading);
    const deltaShift = candShift - car.laneShiftOffset;
    const probeX = car.worldX + rightX * deltaShift;
    const probeZ = car.worldZ + rightZ * deltaShift;

    // Must stay on paved asphalt surface and clear of roundabout
    if (probeX * probeX + probeZ * probeZ < 2400) return false;
    const rq = queryMegaRoadField(probeX, probeZ, car.worldY);
    if (!rq.onRoad || (rq.surfaceType === 'water' && !rq.isElevatedDeck)) return false;

    for (let j = 0; j < this.cars.length; j++) {
      if (j === selfIdx) continue;
      const other = this.cars[j];
      if (Math.abs(other.worldY - car.worldY) > 2.2) continue;
      const dx = other.worldX - probeX;
      const dz = other.worldZ - probeZ;
      const longDist = dx * fwdX + dz * fwdZ;
      if (longDist > -9 && longDist < 16) {
        const latDist = Math.abs(dx * rightX + dz * rightZ);
        if (latDist < car.halfW + other.halfW + 0.9) return false;
      }
    }
    return true;
  }

  public update(
    dt: number,
    playerWorldX: number,
    playerWorldZ: number,
    playerWorldY: number,
    playerHeading: number,
    inVehicle: boolean,
    originX: number,
    originZ: number,
    isNight: boolean,
    signalGreenNS: boolean,
    playerHalfW = 0.86,
    playerHalfL = 1.98,
    playerVx = 0,
    playerVz = 0,
    colliders: readonly CityBoxCollider[] = [],
    emergencyUnits: readonly EmergencyUnitPoint[] = [],
    pedestrians: readonly PedestrianHazardPoint[] = [],
    roadClosures: readonly RoadClosureZone[] = []
  ): DenseTrafficUpdateResult {
    this.frameCounter += 1;
    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;

    const result = this.updateOut;
    result.hitTraffic = false;
    result.impactDamage = 0;
    result.fault = 'shared';
    result.heatDelta = 0;
    result.overlap = 0;
    result.normalX = 0;
    result.normalZ = 0;
    result.otherX = 0;
    result.otherZ = 0;
    result.otherVx = 0;
    result.otherVz = 0;
    result.otherMassRatio = 1.0;

    // Shared traffic headlight material only needs updating when day/night switches
    if (this.lastNightState !== isNight && this.cars.length > 0) {
      this.lastNightState = isNight;
      const hlInt = isNight ? 2.8 : 0.45;
      for (let i = 0; i < this.cars.length; i++) {
        this.cars[i].rig.headlightMat.emissiveIntensity = hlInt;
      }
    }

    const despawnSq = this.despawnRadius * this.despawnRadius;
    const blinkOn = Math.floor(this.frameCounter * 0.14) % 2 === 0;
    const playerRadius = Math.hypot(playerWorldX, playerWorldZ);
    const inOpenCorridor =
      playerRadius > CBD_HALF_EXTENT_M + 200 ||
      Math.abs(playerRadius - OUTER_RING_MOTORWAY_RADIUS_M) < 460 ||
      Math.abs(playerRadius - COASTAL_LOOP_RADIUS_M) < 460;
    const effectiveActiveLimit =
      this.activeLimit <= 0
        ? 0
        : inOpenCorridor
        ? Math.max(3, Math.round(Math.min(this.activeLimit, this.cars.length) * 0.62))
        : this.activeLimit;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (i >= effectiveActiveLimit) {
        car.rig.root.visible = false;
        continue;
      }

      let dPlayerX = playerWorldX - car.worldX;
      let dPlayerZ = playerWorldZ - car.worldZ;
      let distPlayerSq = dPlayerX * dPlayerX + dPlayerZ * dPlayerZ;

      if (distPlayerSq > despawnSq) {
        this.respawnCarNear(car, playerWorldX, playerWorldZ, i, false);
        dPlayerX = playerWorldX - car.worldX;
        dPlayerZ = playerWorldZ - car.worldZ;
        distPlayerSq = dPlayerX * dPlayerX + dPlayerZ * dPlayerZ;
      }

      const lod = computeTrafficLodState(distPlayerSq);

      // Handle collision-safe elastic ballistic knockback when struck by player!
      if (car.knockTimer > 0) {
        car.knockTimer = Math.max(0, car.knockTimer - dt);
        car.roundaboutState.active = false;
        car.turnState.active = false;

        const kb = stepKnockbackWithCollisions({
          x: car.worldX,
          z: car.worldZ,
          curY: car.worldY,
          heading: car.heading,
          vx: car.knockVx,
          vz: car.knockVz,
          yawVel: car.knockYawVel,
          halfW: car.halfW,
          halfL: car.halfL,
          dt,
          colliders,
          restitution: 0.36,
        });
        car.worldX = kb.x;
        car.worldZ = kb.z;
        car.heading = kb.heading;
        car.knockVx = kb.vx;
        car.knockVz = kb.vz;
        car.knockYawVel = kb.yawVel;

        // Also resolve knockback against nearby AI vehicles so cars never stack inside each other
        for (let j = 0; j < this.cars.length; j++) {
          if (j === i) continue;
          const other = this.cars[j];
          if (Math.abs(other.worldY - car.worldY) > 2.2) continue;
          const dx = car.worldX - other.worldX;
          const dz = car.worldZ - other.worldZ;
          const minDist = car.halfL + other.halfL;
          if (dx * dx + dz * dz > minDist * minDist) continue;
          const hitOther = checkVehicleObbCollision(
            car.worldX,
            car.worldZ,
            car.heading,
            car.halfW,
            car.halfL,
            other.worldX,
            other.worldZ,
            other.heading,
            other.halfW,
            other.halfL
          );
          if (hitOther.collided && hitOther.overlap > 0.02) {
            car.worldX += hitOther.normalX * (hitOther.overlap * 0.55);
            car.worldZ += hitOther.normalZ * (hitOther.overlap * 0.55);
            other.worldX -= hitOther.normalX * (hitOther.overlap * 0.45);
            other.worldZ -= hitOther.normalZ * (hitOther.overlap * 0.45);
            // Transfer secondary knockback momentum into hit AI car!
            const vn = car.knockVx * hitOther.normalX + car.knockVz * hitOther.normalZ;
            if (vn < 0) {
              const transfer = -vn * 0.55;
              car.knockVx += hitOther.normalX * transfer;
              car.knockVz += hitOther.normalZ * transfer;
              if (other.knockTimer <= 0.1 && transfer > 2.5) {
                other.knockVx = -hitOther.normalX * transfer * 0.7;
                other.knockVz = -hitOther.normalZ * transfer * 0.7;
                other.knockYawVel = ((i % 2 === 0 ? 1 : -1) * Math.min(2.2, transfer * 0.18));
                other.knockTimer = 0.75;
              }
            }
          }
        }

        car.speed = Math.hypot(car.knockVx, car.knockVz);
        car.braking = true;
        car.rig.leftBlinkerMat.emissiveIntensity = blinkOn ? 3.8 : 0;
        car.rig.rightBlinkerMat.emissiveIntensity = blinkOn ? 3.8 : 0;
        car.needsTerrainSnap = true;

        if (car.knockTimer <= 0.05) {
          // Recover cleanly onto current heading/position without teleporting
          car.speed = 2.0;
          car.knockVx = 0;
          car.knockVz = 0;
          car.knockYawVel = 0;
        }
      } else {
        if (car.turnState.cooldownSec > 0) {
          car.turnState.cooldownSec = Math.max(0, car.turnState.cooldownSec - dt);
        }

        let desiredSpeed = car.aiDesiredSpeed;
        let stoppedForSignal = car.aiStoppedForSignal;
        let activeTurnBlinker: -1 | 0 | 1 = car.aiTurnBlinker;
        const runHeavyAiThisFrame =
          !this.isMobile || distPlayerSq <= 22 * 22 || ((this.frameCounter + i) & 1) === 0;

        if (runHeavyAiThisFrame) {
          desiredSpeed = car.targetSpeed;
          stoppedForSignal = false;
          activeTurnBlinker = 0;
          car.braking = false;

          // 1. Obey CBD Traffic Signals before entering intersections (when not already mid-turn/roundabout)
          if (!car.roundaboutState.active && !car.turnState.active) {
            if (car.mode === 'ns_grid' && !signalGreenNS) {
              const modZ = ((car.worldZ % CBD_BLOCK_SPACING_M) + CBD_BLOCK_SPACING_M) % CBD_BLOCK_SPACING_M;
              const distToStop = car.direction > 0 ? CBD_BLOCK_SPACING_M - 16 - modZ : modZ - 16;
              if (distToStop > 0 && distToStop < 16 && Math.abs(car.worldX) <= CBD_HALF_EXTENT_M) {
                desiredSpeed = 0;
                stoppedForSignal = true;
                car.braking = true;
              }
            } else if (car.mode === 'ew_grid' && signalGreenNS) {
              const modX = ((car.worldX % CBD_BLOCK_SPACING_M) + CBD_BLOCK_SPACING_M) % CBD_BLOCK_SPACING_M;
              const distToStop = car.direction > 0 ? CBD_BLOCK_SPACING_M - 16 - modX : modX - 16;
              if (distToStop > 0 && distToStop < 16 && Math.abs(car.worldZ) <= CBD_HALF_EXTENT_M) {
                desiredSpeed = 0;
                stoppedForSignal = true;
                car.braking = true;
              }
            }
          }

          // 2. Slow smoothly through Toll Plazas, Roundabout approaches & Active Turns
          if ((car.mode === 'tollway_ew' || car.mode === 'tollway_ns') && findNearbyTollPlaza(car.worldX, car.worldZ, 26)) {
            desiredSpeed = Math.min(desiredSpeed, 8.5);
            car.braking = true;
          }
          if (car.roundaboutState.active || Math.hypot(car.worldX, car.worldZ) < 62) {
            desiredSpeed = Math.min(desiredSpeed, 9.8);
          }
          if (car.turnState.active) {
            desiredSpeed = Math.min(desiredSpeed, 8.8);
          }

          // 3. Yield / Emergency-brake smoothly if player is ahead in or entering the lane
          const fwdX = Math.sin(car.heading);
          const fwdZ = Math.cos(car.heading);
          if (distPlayerSq < 1296 && Math.abs(playerWorldY - car.worldY) < 2.6) {
            const distPlayer = Math.sqrt(distPlayerSq);
            const aheadDot = (dPlayerX * fwdX + dPlayerZ * fwdZ) / Math.max(0.1, distPlayer);
            const latDist = Math.abs(dPlayerX * fwdZ - dPlayerZ * fwdX);
            const safeLat = car.halfW + playerHalfW + 0.8;
            if (aheadDot > 0.5 && latDist < safeLat) {
              const bumperGap = distPlayer - (car.halfL + playerHalfL);
              if (bumperGap < 5.2) {
                desiredSpeed = 0;
                car.speed = Math.min(car.speed, Math.max(0, bumperGap * 0.4));
              } else if (bumperGap < 15.0) {
                desiredSpeed = Math.min(desiredSpeed, Math.max(0, (bumperGap - 5.2) * 1.1));
              } else {
                desiredSpeed = Math.min(desiredSpeed, 7.2);
              }
              car.braking = true;
            }
          }

          // 4. AI-to-AI Same-Lane Headway Avoidance + Congestion Density + Multi-Lane Overtaking (single O(N) pass)
          if (lod.checkAiHeadway) {
            let minClearGap = Infinity;
            let leadSpeed = desiredSpeed;
            let nearbyDensityCount = 0;
            for (let j = 0; j < this.cars.length; j++) {
              if (i === j) continue;
              const other = this.cars[j];
              const dxO = other.worldX - car.worldX;
              const dzO = other.worldZ - car.worldZ;
              const distSq = dxO * dxO + dzO * dzO;
              if (distSq > 1225) continue; // > 35m ignore for both density & headway
              nearbyDensityCount++;
              if (distSq > 676 || distSq < 0.001) continue; // > 26m ignore for headway
              if (Math.abs(other.worldY - car.worldY) > 2.2) continue;
              const longDist = dxO * fwdX + dzO * fwdZ;
              if (longDist <= 0) continue; // behind us
              const latDist = Math.abs(dxO * fwdZ - dzO * fwdX);
              if (latDist < car.halfW + other.halfW + 0.55) {
                const bumperGap = longDist - (car.halfL + other.halfL);
                if (bumperGap < minClearGap) {
                  minClearGap = bumperGap;
                  leadSpeed = other.speed;
                }
              }
            }

            // Class-specific Thai city driving realism:
            if (car.bodyStyle === 'bus' && !stoppedForSignal && !car.roundaboutState.active && !car.turnState.active) {
              const alongCoord = car.mode === 'ns_grid' ? car.worldZ : car.worldX;
              const modBlock = Math.abs(((alongCoord % CBD_BLOCK_SPACING_M) + CBD_BLOCK_SPACING_M) % CBD_BLOCK_SPACING_M);
              const nearStopZone = modBlock > 74 && modBlock < 88 && Math.abs(car.worldX) < CBD_HALF_EXTENT_M && Math.abs(car.worldZ) < CBD_HALF_EXTENT_M;
              const dwellPhase = (Math.floor(performance.now() / 1000) + car.id * 5) % 14;
              if (nearStopZone && dwellPhase < 3) {
                desiredSpeed = 0;
                car.braking = true;
                car.laneShiftOffset = THREE.MathUtils.damp(car.laneShiftOffset, 1.4, 2.5, dt);
              }
            } else if (
              car.bodyStyle === 'bike' &&
              !stoppedForSignal &&
              !car.roundaboutState.active &&
              !car.turnState.active &&
              minClearGap < 12.5 &&
              minClearGap > 1.8 &&
              leadSpeed < 9.0
            ) {
              const filterSide = car.id % 2 === 0 ? 1.85 : -1.55;
              car.laneShiftOffset = THREE.MathUtils.damp(car.laneShiftOffset, filterSide, 4.2, dt);
              desiredSpeed = Math.max(desiredSpeed, Math.min(car.targetSpeed * 0.72, 11.0));
            }

            if (
              car.speedTier === 'fast' &&
              !stoppedForSignal &&
              !car.roundaboutState.active &&
              !car.turnState.active &&
              car.overtakeDir === 0 &&
              minClearGap < 14.5 &&
              minClearGap > 2.5 &&
              car.targetSpeed > leadSpeed + 1.0
            ) {
              if (this.canShiftToOffset(car, i, -3.2)) {
                car.overtakeDir = -1; // Driver's RIGHT (Thai overtaking lane)
                car.overtakeTimer = 2.9;
              } else if (this.canShiftToOffset(car, i, 3.0)) {
                car.overtakeDir = 1; // Fallback left only if right is blocked
                car.overtakeTimer = 2.5;
              }
            }

            const bikeTightGap = car.bodyStyle === 'bike' && Math.abs(car.laneShiftOffset) > 1.1;
            if (!bikeTightGap && minClearGap < 2.8) {
              desiredSpeed = 0;
              car.speed = Math.min(car.speed, 0);
              car.braking = true;
            } else if (!bikeTightGap && minClearGap < 8.5) {
              const ratio = Math.max(0, (minClearGap - 2.8) / 5.7);
              desiredSpeed = Math.min(desiredSpeed, Math.min(leadSpeed, car.targetSpeed * ratio));
              if (desiredSpeed < car.speed - 0.8 || leadSpeed < 1.5) {
                car.braking = true;
              }
            }

            desiredSpeed *= computeCongestionFactor(nearbyDensityCount);
          }

          // 4B. Emergency vehicle yield response
          if (emergencyUnits.length > 0 && !car.roundaboutState.active && !car.turnState.active) {
            const ey = evaluateEmergencyYield(car.worldX, car.worldZ, car.heading, emergencyUnits, 28);
            if (ey.shouldYield) {
              desiredSpeed *= ey.speedScale;
              car.laneShiftOffset = THREE.MathUtils.damp(car.laneShiftOffset, ey.pullOverOffset, 3.0, dt);
              car.braking = ey.speedScale < 0.7;
            }
          }

          // 4C. Pedestrian awareness braking ahead
          if (pedestrians.length > 0 && distPlayerSq < 110 * 110) {
            const ph = evaluatePedestrianHazard(car.worldX, car.worldZ, car.heading, pedestrians, 21.0, 3.2);
            if (ph.hazardAhead) {
              desiredSpeed = ph.nearestGapM < 7.5 ? 0 : Math.min(desiredSpeed, 2.8);
              car.braking = true;
            }
          }

          // 4D. Road closure braking
          if (roadClosures.length > 0 && evaluateRoadClosure(car.worldX, car.worldZ, car.heading, roadClosures, 16)) {
            desiredSpeed = 0;
            car.braking = true;
          }

          car.aiDesiredSpeed = desiredSpeed;
          car.aiStoppedForSignal = stoppedForSignal;
          car.aiBraking = car.braking;
        } else {
          car.braking = car.aiBraking;
        }

        const accelRate = desiredSpeed < car.speed ? 16 : 5.5;
        car.speed = THREE.MathUtils.damp(car.speed, desiredSpeed, accelRate, dt);

        // 5. Continuous Path Integration (Roundabout / Curved Intersection Turn / Highway / Grid)
        const isGridCar = car.mode === 'ns_grid' || car.mode === 'ew_grid';
        const inCbd = Math.abs(car.worldX) <= CBD_HALF_EXTENT_M && Math.abs(car.worldZ) <= CBD_HALF_EXTENT_M;
        const laneOffset = computeLaneDisciplineOffset(car.speedTier, inCbd ? 'cbd_grid' : 'suburb');

        if (car.uTurnActive) {
          // Smooth curved 180-degree U-turn arc at dead-end / tollway terminus (never 1-frame teleport!)
          car.speed = THREE.MathUtils.damp(car.speed, 5.2, 8.0, dt);
          car.uTurnTimer += dt;
          const u = Math.min(1, car.uTurnTimer / Math.max(0.5, car.uTurnDuration));
          const ease = u * u * (3 - 2 * u);
          const arcBulge = Math.sin(u * Math.PI) * 3.8;
          const startFwdX = Math.sin(car.uTurnStartHeading);
          const startFwdZ = Math.cos(car.uTurnStartHeading);
          car.worldX = THREE.MathUtils.lerp(car.uTurnStartX, car.uTurnEndX, ease) + startFwdX * arcBulge;
          car.worldZ = THREE.MathUtils.lerp(car.uTurnStartZ, car.uTurnEndZ, ease) + startFwdZ * arcBulge;
          car.heading = THREE.MathUtils.lerp(car.uTurnStartHeading, car.uTurnEndHeading, ease);
          car.braking = u < 0.35;
          activeTurnBlinker = 1;
          if (u >= 1) {
            car.uTurnActive = false;
            car.direction = car.uTurnTargetDir;
            car.laneCoord = car.uTurnTargetLaneCoord;
            car.laneShiftOffset = 0;
            car.overtakeDir = 0;
            car.overtakeTimer = 0;
            car.heading = car.uTurnEndHeading % (Math.PI * 2);
          }
        } else if (isGridCar && car.turnState.active) {
          // Smooth curved Bezier intersection turn
          if (car.speed > 0.35) {
            const turnStep = stepIntersectionTurn(car.turnState, dt * Math.min(1.25, car.speed / 7.5));
            car.worldX = turnStep.x;
            car.worldZ = turnStep.z;
            car.heading = turnStep.heading;
            activeTurnBlinker = car.turnState.blinker;
            if (turnStep.completed) {
              car.mode = car.turnState.targetMode;
              car.direction = car.turnState.targetDirection;
              car.laneCoord = car.turnState.targetLaneCoord;
              car.laneShiftOffset = 0;
              car.overtakeDir = 0;
              car.overtakeTimer = 0;
              car.heading =
                car.mode === 'ns_grid'
                  ? car.direction > 0
                    ? 0
                    : Math.PI
                  : car.direction > 0
                  ? Math.PI / 2
                  : -Math.PI / 2;
            }
          }
        } else if (
          isGridCar &&
          (car.roundaboutState.active ||
            (Math.hypot(car.worldX, car.worldZ) <= 49.5 && car.roundaboutState.cooldownSec <= 0))
        ) {
          // Continuous Victory Monument Roundabout traversal (ZERO teleporting!)
          const rbOut = stepMegaRoundaboutTraffic({
            x: car.worldX,
            z: car.worldZ,
            heading: car.heading,
            speed: car.speed,
            mode: car.mode as 'ns_grid' | 'ew_grid',
            direction: car.direction,
            laneOffset,
            dt,
            seed: i + Math.floor(this.frameCounter * 0.005),
            state: car.roundaboutState,
          });
          if (rbOut.active || rbOut.exited) {
            car.worldX = rbOut.x;
            car.worldZ = rbOut.z;
            car.heading = rbOut.heading;
            car.mode = rbOut.mode;
            car.direction = rbOut.direction;
            car.laneCoord = rbOut.laneCoord;
            car.laneShiftOffset = 0;
            car.overtakeDir = 0;
            car.overtakeTimer = 0;
            activeTurnBlinker = rbOut.blinker;
          } else {
            // Approaching but not yet on ring -> advance straight gently
            if (car.mode === 'ns_grid') {
              car.worldZ += car.speed * dt * car.direction;
              car.heading = car.direction > 0 ? 0 : Math.PI;
            } else {
              car.worldX += car.speed * dt * car.direction;
              car.heading = car.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
            }
          }
        } else {
          // Update lane-change offset when cruising on straight corridors
          if (car.overtakeTimer > 0) {
            car.overtakeTimer = Math.max(0, car.overtakeTimer - dt);
            desiredSpeed = Math.max(desiredSpeed, car.targetSpeed * 1.18);
            const targetShift = car.overtakeDir * 3.1;
            car.laneShiftOffset = THREE.MathUtils.damp(car.laneShiftOffset, targetShift, 4.2, dt);
            // overtakeDir = +1 shifts toward driver's LEFT -> flash left blinker (-1)
            activeTurnBlinker = (-car.overtakeDir) as -1 | 0 | 1;
            if (car.overtakeTimer <= 0) {
              car.overtakeDir = 0;
            }
          } else if (Math.abs(car.laneShiftOffset) > 0.08 && (!this.isMobile || runHeavyAiThisFrame) && this.canShiftToOffset(car, i, 0)) {
            car.laneShiftOffset = THREE.MathUtils.damp(car.laneShiftOffset, 0, 3.2, dt);
            activeTurnBlinker = car.laneShiftOffset > 0.4 ? 1 : car.laneShiftOffset < -0.4 ? -1 : 0;
          }

          if (car.mode === 'spline_road' && car.splineRoadIdx !== undefined) {
            const road = HANDCRAFTED_SPLINE_ROADS[car.splineRoadIdx];
            if (road && road.samples.length >= 2) {
              const samples = road.samples;
              const maxIdx = samples.length - 1;
              let pos = car.splineSamplePos ?? 0;
              const curIdx = Math.max(0, Math.min(maxIdx - 1, Math.floor(pos)));
              const sa = samples[curIdx];
              const sb = samples[curIdx + 1];
              const segLen = Math.max(1.0, Math.hypot(sb.x - sa.x, sb.z - sa.z));
              pos += (car.direction * car.speed * dt) / segLen;
              if (pos >= maxIdx - 1) {
                pos = maxIdx - 1.05;
                car.direction = -1;
              } else if (pos <= 1) {
                pos = 1.05;
                car.direction = 1;
              }
              car.splineSamplePos = pos;
              const i0 = Math.max(0, Math.min(maxIdx - 1, Math.floor(pos)));
              const t = pos - i0;
              const p0 = samples[i0];
              const p1 = samples[i0 + 1];
              const nx = p0.nx + (p1.nx - p0.nx) * t;
              const nz = p0.nz + (p1.nz - p0.nz) * t;
              const tx = p0.tx + (p1.tx - p0.tx) * t;
              const tz = p0.tz + (p1.tz - p0.tz) * t;
              const laneOff = car.direction * -3.1;
              car.worldX = p0.x + (p1.x - p0.x) * t + nx * laneOff;
              car.worldY = Math.max(0, p0.y + (p1.y - p0.y) * t);
              car.worldZ = p0.z + (p1.z - p0.z) * t + nz * laneOff;
              car.heading = Math.atan2(car.direction * tx, car.direction * tz);
            }
          } else if (car.mode === 'ring_motorway' || car.mode === 'coastal_loop') {
            const activeRad = car.laneCoord + car.laneShiftOffset * car.direction;
            const angularStep = (car.speed * dt * car.direction) / Math.max(40, activeRad);
            car.ringAngle += angularStep;
            car.worldX = Math.cos(car.ringAngle) * activeRad;
            car.worldZ = Math.sin(car.ringAngle) * activeRad;
            const tx = -Math.sin(car.ringAngle) * car.direction;
            const tz = Math.cos(car.ringAngle) * car.direction;
            car.heading = Math.atan2(tx, tz);
          } else if (car.mode === 'ns_grid' || car.mode === 'tollway_ns') {
            // Check intersection turn opportunity on dry CBD/suburb grid when signal is green
            if (
              car.mode === 'ns_grid' &&
              !stoppedForSignal &&
              Math.abs(car.laneShiftOffset) < 0.45 &&
              tryStartIntersectionTurn(
                car.worldX,
                car.worldZ,
                'ns_grid',
                car.direction,
                car.speed,
                i + Math.floor(this.frameCounter / 90),
                car.turnState,
                laneOffset
              )
            ) {
              activeTurnBlinker = car.turnState.blinker;
            } else {
              const nextZ = car.worldZ + car.speed * dt * car.direction;
              const lateralSign = car.direction > 0 ? 1 : -1;
              const nextX = car.laneCoord + car.laneShiftOffset * lateralSign;
              const outOfTollway = car.mode === 'tollway_ns' && (nextZ < TOLLWAY_NS.minZ + 30 || nextZ > TOLLWAY_NS.maxZ - 30);
              const nearWaterOrEdge =
                car.mode === 'tollway_ns' ||
                Math.abs(nextX + 530) < 360 ||
                Math.hypot(nextX, nextZ) > 12_400;
              const movedEnough =
                Number.isNaN(car.aiLastProbeX) ||
                (nextX - car.aiLastProbeX) * (nextX - car.aiLastProbeX) +
                  (nextZ - car.aiLastProbeZ) * (nextZ - car.aiLastProbeZ) >
                  16;
              let hitWaterAhead = false;
              if (nearWaterOrEdge && movedEnough) {
                car.aiLastProbeX = nextX;
                car.aiLastProbeZ = nextZ;
                const probeY = car.mode === 'tollway_ns' ? Math.max(car.worldY, TOLLWAY_NS.deckY) : Math.max(car.worldY, 0);
                const probeAhead = queryMegaRoadField(nextX, nextZ + car.direction * 9.5, probeY);
                hitWaterAhead = probeAhead.surfaceType === 'water' && !probeAhead.isElevatedDeck;
              }
              if (hitWaterAhead || outOfTollway) {
                const newDir = (car.direction > 0 ? -1 : 1) as 1 | -1;
                const centerLine =
                  car.mode === 'tollway_ns'
                    ? TOLLWAY_NS.x
                    : Math.round(car.laneCoord / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
                const off =
                  car.mode === 'tollway_ns'
                    ? computeLaneDisciplineOffset(car.speedTier, 'tollway')
                    : laneOffset;
                const targetLane = centerLine + (newDir > 0 ? off : -off);
                car.uTurnActive = true;
                car.uTurnTimer = 0;
                car.uTurnDuration = 1.4;
                car.uTurnStartX = car.worldX;
                car.uTurnStartZ = car.worldZ;
                car.uTurnEndX = targetLane;
                car.uTurnEndZ = car.worldZ;
                car.uTurnStartHeading = car.heading;
                car.uTurnEndHeading = car.heading + Math.PI;
                car.uTurnTargetLaneCoord = targetLane;
                car.uTurnTargetDir = newDir;
                car.overtakeDir = 0;
                car.overtakeTimer = 0;
              } else {
                car.worldZ = nextZ;
                car.heading = car.direction > 0 ? 0 : Math.PI;
                car.worldX = car.laneCoord + car.laneShiftOffset * Math.cos(car.heading);
              }
            }
          } else {
            // ew_grid or tollway_ew
            if (
              car.mode === 'ew_grid' &&
              !stoppedForSignal &&
              Math.abs(car.laneShiftOffset) < 0.45 &&
              tryStartIntersectionTurn(
                car.worldX,
                car.worldZ,
                'ew_grid',
                car.direction,
                car.speed,
                i + Math.floor(this.frameCounter / 90),
                car.turnState,
                laneOffset
              )
            ) {
              activeTurnBlinker = car.turnState.blinker;
            } else {
              const nextX = car.worldX + car.speed * dt * car.direction;
              const headingCand = car.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
              const nextZ = car.laneCoord + car.laneShiftOffset * -Math.sin(headingCand);
              const outOfTollway = car.mode === 'tollway_ew' && (nextX < TOLLWAY_EW.minX + 30 || nextX > TOLLWAY_EW.maxX - 30);
              const nearWaterOrEdge =
                car.mode === 'tollway_ew' ||
                Math.abs(nextX + 530) < 360 ||
                Math.hypot(nextX, nextZ) > 12_400;
              const movedEnough =
                Number.isNaN(car.aiLastProbeX) ||
                (nextX - car.aiLastProbeX) * (nextX - car.aiLastProbeX) +
                  (nextZ - car.aiLastProbeZ) * (nextZ - car.aiLastProbeZ) >
                  16;
              let hitWaterAhead = false;
              if (nearWaterOrEdge && movedEnough) {
                car.aiLastProbeX = nextX;
                car.aiLastProbeZ = nextZ;
                const probeY = car.mode === 'tollway_ew' ? Math.max(car.worldY, TOLLWAY_EW.deckY) : Math.max(car.worldY, 0);
                const probeAhead = queryMegaRoadField(nextX + car.direction * 9.5, nextZ, probeY);
                hitWaterAhead = probeAhead.surfaceType === 'water' && !probeAhead.isElevatedDeck;
              }
              if (hitWaterAhead || outOfTollway) {
                const newDir = (car.direction > 0 ? -1 : 1) as 1 | -1;
                const centerLine =
                  car.mode === 'tollway_ew'
                    ? TOLLWAY_EW.z
                    : Math.round(car.laneCoord / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
                const off =
                  car.mode === 'tollway_ew'
                    ? computeLaneDisciplineOffset(car.speedTier, 'tollway')
                    : laneOffset;
                const targetLane = centerLine + (newDir > 0 ? -off : off);
                car.uTurnActive = true;
                car.uTurnTimer = 0;
                car.uTurnDuration = 1.4;
                car.uTurnStartX = car.worldX;
                car.uTurnStartZ = car.worldZ;
                car.uTurnEndX = car.worldX;
                car.uTurnEndZ = targetLane;
                car.uTurnStartHeading = car.heading;
                car.uTurnEndHeading = car.heading + Math.PI;
                car.uTurnTargetLaneCoord = targetLane;
                car.uTurnTargetDir = newDir;
                car.overtakeDir = 0;
                car.overtakeTimer = 0;
              } else {
                car.worldX = nextX;
                car.heading = headingCand;
                car.worldZ = nextZ;
              }
            }
          }
        }

        car.aiTurnBlinker = activeTurnBlinker;
        car.rig.leftBlinkerMat.emissiveIntensity = activeTurnBlinker < 0 && blinkOn ? 3.8 : 0;
        car.rig.rightBlinkerMat.emissiveIntensity = activeTurnBlinker > 0 && blinkOn ? 3.8 : 0;
      }

      // Distance culling: skip scene-graph transforms & terrain queries on culled cars until visible
      const isTrafficVisible =
        lod.visible && (!(this.isMobile || this.isSoftwareGl) || distPlayerSq <= 165 * 165);
      car.rig.root.visible = isTrafficVisible;
      if (!isTrafficVisible) {
        continue;
      }

      if (car.needsTerrainSnap || lod.terrainStride === 1 || (this.frameCounter + i) % 4 === 0) {
        const preferElevated = car.mode === 'tollway_ew' || car.mode === 'tollway_ns' ? TOLLWAY_EW.deckY : 0;
        const roadQ = queryMegaRoadField(car.worldX, car.worldZ, Math.max(car.worldY, preferElevated));
        car.worldY = roadQ.groundY;
        car.needsTerrainSnap = false;
      }

      car.rig.root.position.set(car.worldX - originX, car.worldY, car.worldZ - originZ);
      car.rig.root.rotation.y = car.heading;

      // Multi-level vehicle LOD: show high-triangle GLB only within fullGlbMaxM, else merged sculpted rig!
      if (car.glbRoot && car.glbModelKey) {
        const isLightDirectGlb = car.glbModelKey !== 'ferrari' && car.glbModelKey !== 'car_concept';
        const isTinyBlenderGlb = car.glbModelKey.startsWith('veh_');
        const heroDist = isTinyBlenderGlb ? 140 : 75;
        const tier: VehicleLodTier = isLightDirectGlb
          ? distPlayerSq <= heroDist * heroDist
            ? 'hero_glb'
            : distPlayerSq <= 285 * 285
            ? 'mid_sculpted'
            : 'culled'
          : resolveVehicleLodTier(distPlayerSq, getVehicleModelByKey(car.glbModelKey as VehicleGlbKey));
        if (tier !== car.activeLodTier) {
          car.activeLodTier = tier;
          const useHeroGlb = tier === 'hero_glb';
          car.glbRoot.visible = useHeroGlb;
          car.rig.chassisGroup.visible = !useHeroGlb;
        }
      }
      // Hide distant sculpted wheels (8 draw calls/car, <3px on screen) beyond 68m
      const showSculptedWheels = !car.glbRoot?.visible && distPlayerSq <= 68 * 68;
      for (let w = 0; w < car.rig.wheels.length; w++) {
        car.rig.wheels[w].pivot.visible = showSculptedWheels;
      }

      // Shadow-caster distance LOD (always disabled on mobile/tablet to preserve shadow-map budget)
      const targetCastShadow = !this.isMobile && lod.castShadow;
      if (car.lastCastShadow !== targetCastShadow) {
        car.lastCastShadow = targetCastShadow;
        const targets =
          car.activeLodTier === 'hero_glb' && car.glbShadowMeshes.length > 0
            ? car.glbShadowMeshes
            : car.rig.shadowMeshes;
        for (let s = 0; s < targets.length; s++) {
          targets[s].castShadow = targetCastShadow;
        }
      }

      if (lod.updateWheels && Math.abs(car.speed) > 0.05) {
        const wheelDelta = (car.speed * dt) / 0.36;
        if (car.activeLodTier === 'hero_glb' && car.glbWheelNodes.length > 0) {
          for (let w = 0; w < car.glbWheelNodes.length; w++) {
            car.glbWheelNodes[w].rotation.x += wheelDelta;
          }
        } else {
          for (let w = 0; w < car.rig.wheels.length; w++) {
            car.rig.wheels[w].spinGroup.rotation.x += wheelDelta;
          }
        }
      }
      car.rig.taillightMat.emissiveIntensity = car.braking ? 3.2 : isNight ? 1.4 : 0.35;

      // Exact 2D SAT Oriented Bounding Box collision check + TWO-WAY elastic momentum transfer!
      const maxCheckDist = car.halfL + 3.2;
      if (
        inVehicle &&
        this.collisionCooldown <= 0 &&
        distPlayerSq < maxCheckDist * maxCheckDist &&
        Math.abs(playerWorldY - car.worldY) < 2.2
      ) {
        const obbHit = checkVehicleObbCollision(
          playerWorldX,
          playerWorldZ,
          playerHeading,
          playerHalfW,
          playerHalfL,
          car.worldX,
          car.worldZ,
          car.heading,
          car.halfW,
          car.halfL
        );
        if (obbHit.collided && obbHit.overlap > 0.02) {
          this.collisionCooldown = 0.42;
          const fwdX = Math.sin(car.heading);
          const fwdZ = Math.cos(car.heading);
          const aiVx = car.knockTimer > 0 ? car.knockVx : fwdX * car.speed;
          const aiVz = car.knockTimer > 0 ? car.knockVz : fwdZ * car.speed;

          const relVx = playerVx - aiVx;
          const relVz = playerVz - aiVz;
          const closing = relVx * obbHit.normalX + relVz * obbHit.normalZ;
          const closingSpeed = Math.max(4.5, -closing);

          const invMassFactor = THREE.MathUtils.clamp(1.0 / (0.45 + car.massRatio), 0.25, 1.35);
          const aiImpulse = closingSpeed * 1.15 * invMassFactor;
          car.worldX -= obbHit.normalX * (obbHit.overlap * 0.52);
          car.worldZ -= obbHit.normalZ * (obbHit.overlap * 0.52);
          car.knockVx = aiVx - obbHit.normalX * aiImpulse + playerVx * 0.28 * invMassFactor;
          car.knockVz = aiVz - obbHit.normalZ * aiImpulse + playerVz * 0.28 * invMassFactor;
          const hitCross =
            (playerWorldX - car.worldX) * -obbHit.normalZ - (playerWorldZ - car.worldZ) * -obbHit.normalX;
          car.knockYawVel = THREE.MathUtils.clamp(hitCross * aiImpulse * 0.16, -4.5, 4.5);
          car.knockTimer = 1.65;

          const faultInfo = evaluateTrafficCollisionFault(
            playerVx,
            playerVz,
            aiVx,
            aiVz,
            obbHit.normalX,
            obbHit.normalZ
          );
          result.hitTraffic = true;
          result.impactDamage = Math.min(24, Math.max(4, Math.round(closingSpeed * 0.42)));
          result.fault = faultInfo.fault;
          result.heatDelta = faultInfo.heatDelta;
          result.overlap = obbHit.overlap;
          result.normalX = obbHit.normalX;
          result.normalZ = obbHit.normalZ;
          result.otherX = car.worldX;
          result.otherZ = car.worldZ;
          result.otherVx = aiVx;
          result.otherVz = aiVz;
          result.otherMassRatio = car.massRatio;
        }
      }
    }

    return result;
  }

  public getTrafficPositions(): Array<{ x: number; z: number; vx: number; vz: number; heading: number; speed: number }> {
    return this.cars.map((car) => ({
      x: car.worldX,
      z: car.worldZ,
      vx: Math.sin(car.heading) * car.speed,
      vz: Math.cos(car.heading) * car.speed,
      heading: car.heading,
      speed: car.speed,
    }));
  }

  public dispose() {
    this.disposed = true;
    for (const c of this.cars) {
      this.root.remove(c.rig.root);
      c.rig.dispose();
    }
    this.cars.length = 0;
    for (const m of this.glbPaintCache.values()) {
      m.dispose();
    }
    this.glbPaintCache.clear();
  }
}
