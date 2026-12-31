import * as THREE from 'three';
import { isEvSwapId, VehicleBodyStyle } from '../data/vehicles';
import {
  DiffType,
  DrivetrainType,
  EngineSwapId,
  EvSoundProfile,
  ExhaustStyle,
  HoodStyle,
  LiveryStyle,
  SpoilerStyle,
  TireCompound,
  VehicleDynoTune,
  WeatherType,
} from '../types/game';
import { groundHeightAt } from './cityCollisions';
import { deriveMechanicalSymptoms, VehicleMechanicalSymptoms } from './vehicleDamage';
import { assetLibrary, ModelKey, normalizeGltfRoot, publicAssetUrl } from './assetLibrary';
import { harmonizeStylizedObject } from './stylizedMaterialPass';
import {
  batchGroupMeshesByMaterial,
  mergeUntexturedStaticMeshesWithVertexColors,
} from './meshBatchUtils';
import { ResourceTracker } from './playerController';
import { getSoftRadialShadowTexture, getVehicleWrapTexture } from './streetwearTextures';
import { createSoftHeadlightBeamTexture, createSoftUnderglowTexture } from './realisticShaders';
import {
  computeVehiclePerformanceProfile,
  createVehiclePhysicsState,
  evaluateMoneyShift,
  OPEN_WORLD_BOUNDS,
  recoverFlippedVehicle,
  setManualGear,
  shiftManualGear,
  stepVehiclePhysics,
  TransmissionMode,
  VehicleGear,
  VehiclePhysicsInput,
  VehiclePhysicsState,
  VehiclePhysicsTuning,
  weatherToRoadGrip,
} from './vehiclePhysics';
import {
  checkHoodStyleSupport,
  checkRoofScoopSupport,
  checkSpoilerStyleSupport,
  getScaleForVehicleStyle,
  resolveVehicleModelEntry,
} from './vehicleModelRegistry';

export interface ResolvedVehicleGlbAsset {
  key: ModelKey;
  targetLen: number;
  preserveLivery?: boolean;
}

/**
 * Maps any playable vehicle (modelId + bodyStyle) to one of the 12 distinct 3D GLB silhouettes.
 * Authentic Bangkok liveries (taxi, tuk-tuk, police) preserve their multi-tone materials by default.
 */
export function resolveVehicleGlbAsset(
  modelId: string,
  style: VehicleBodyStyle
): ResolvedVehicleGlbAsset | null {
  const mid = (modelId || '').toLowerCase();
  if (mid.includes('tuktuk') || mid.includes('tuk_tuk') || mid.includes('สามล้อ')) {
    return { key: 'veh_tuktuk_bkk', targetLen: 3.15, preserveLivery: true };
  }
  if (mid.includes('taxi') || mid.includes('แท็กซี่')) {
    return { key: 'veh_taxi_bkk', targetLen: 4.55, preserveLivery: true };
  }
  if (mid.includes('interceptor') || mid.includes('police') || mid.includes('ตำรวจ')) {
    return { key: 'police_car', targetLen: 4.72, preserveLivery: true };
  }
  if (style === 'pickup') {
    return { key: 'veh_pickup_thai', targetLen: 5.05 };
  }
  if (style === 'bike') {
    const isScooter =
      mid.includes('wave') ||
      mid.includes('pcx') ||
      mid.includes('scooter') ||
      mid.includes('click') ||
      mid.includes('vespa');
    return {
      key: isScooter ? 'veh_scooter_thai' : 'veh_superbike',
      targetLen: isScooter ? 1.98 : 2.12,
    };
  }
  if (style === 'suv' || style === 'ev_suv') {
    return { key: 'suv_black', targetLen: 4.88 };
  }
  if (style === 'sedan' || style === 'compact') {
    return { key: 'sedan_silver', targetLen: 4.62 };
  }
  if (mid.includes('porsche') || mid.includes('gt3') || mid.includes('911') || mid.includes('gt4')) {
    return { key: 'veh_porsche_gt', targetLen: 4.56 };
  }
  if (style === 'coupe') {
    return { key: 'veh_jdm_coupe', targetLen: 4.62 };
  }
  return null;
}
import { computeFourWheelSuspensionOffsets } from './drivingFeelEngine';

export type VehicleInput = VehiclePhysicsInput;
export type TurnSignalMode = 'off' | 'left' | 'right' | 'hazard';

export interface VehicleVisualTuning {
  engineStage?: number;
  turboStage?: number;
  ecuStage?: number;
  coolingStage?: number;
  clutchStage?: number;
  drivetrain?: DrivetrainType;
  brakesStage?: number;
  weightStage?: number;
  suspension?: number; // 0..3
  camberDeg?: number; // 0..12
  wheelOffsetMm?: number; // -10..+25
  wheelSizeScale?: number; // 0.90..1.16
  widebody?: boolean;
  spoiler?: boolean;
  spoilerStyle?: SpoilerStyle;
  hoodStyle?: HoodStyle;
  exhaustStyle?: ExhaustStyle;
  roofScoop?: boolean;
  frontSplitter?: boolean;
  rearDiffuser?: boolean;
  diffType?: DiffType;
  tireCompound?: TireCompound;
  engineSwap?: EngineSwapId;
  isElectric?: boolean;
  isEv?: boolean;
  hasNosKit?: boolean;
  radiatorHealth?: number;
  dynoTune?: VehicleDynoTune;
  livery?: LiveryStyle;
  caliperHex?: string;
  headlightHex?: string;
  windowTint?: number;
  licensePlateText?: string;
  underglowHex?: string | null;
  wrapStyle?: 'oem' | 'carbon' | 'matte' | 'chrome' | 'pearl';
  rims?: string;
  driftAngleKit?: boolean;
  antiLagPop?: boolean;
  tcsMode?: 'on' | 'sport' | 'off';
  exhaustFlameColor?: 'orange' | 'blue' | 'purple';
  rimStyle?: 'stock' | 'te37' | 'bbs_mesh' | 'deep_dish' | 'aero_ev';
  stancePreset?: 'street' | 'track' | 'bagged' | 'offroad';
  forgedInternals?: boolean;
  camStage?: number;
  exhaustTune?: 'street' | 'straight' | 'antilag';
  titaniumExhaust?: boolean;
  carbonDriveshaft?: boolean;
  bigIntercooler?: boolean;
  sequentialGearbox?: boolean;
  carbonAeroKit?: boolean;
  fuelSystemStage?: number;
  bikeMods?: {
    exhaust?: boolean;
    stuntCage?: boolean;
    smokedScreen?: boolean;
    tailTidy?: boolean;
    goldForks?: boolean;
  };
  baseHorsepower?: number;
  baseMassKg?: number;
  modelId?: string;
  evSolidStateBattery?: boolean;
  evCarbonRotor?: boolean;
  evTwoSpeedGearbox?: boolean;
  evTorqueVectoring?: boolean;
  evActiveThermalLoop?: boolean;
  evSoundProfile?: EvSoundProfile;
}

function buildSculptedCarProfile(style: VehicleBodyStyle): THREE.Shape {
  const shape = new THREE.Shape();
  if (style === 'suv' || style === 'ev_suv') {
    shape.moveTo(-2.18, 0.34);
    shape.lineTo(2.22, 0.34);
    shape.quadraticCurveTo(2.3, 0.54, 2.18, 0.94);
    shape.lineTo(1.22, 1.0);
    shape.lineTo(-2.06, 1.0);
    shape.quadraticCurveTo(-2.22, 0.92, -2.18, 0.34);
    shape.closePath();
  } else if (style === 'pickup') {
    shape.moveTo(-2.25, 0.34);
    shape.lineTo(2.24, 0.34);
    shape.quadraticCurveTo(2.3, 0.56, 2.18, 0.96);
    shape.lineTo(-2.2, 0.96);
    shape.closePath();
  } else if (style === 'supercar' || style === 'coupe') {
    shape.moveTo(-2.22, 0.24);
    shape.lineTo(2.26, 0.24);
    shape.quadraticCurveTo(2.36, 0.38, 2.14, 0.62);
    shape.quadraticCurveTo(1.42, 0.78, 0.95, 0.82);
    shape.lineTo(-1.82, 0.88);
    shape.lineTo(-2.22, 0.78);
    shape.closePath();
  } else {
    shape.moveTo(-2.18, 0.28);
    shape.lineTo(2.2, 0.28);
    shape.quadraticCurveTo(2.28, 0.44, 2.14, 0.72);
    shape.lineTo(1.12, 0.84);
    shape.lineTo(-1.92, 0.86);
    shape.lineTo(-2.18, 0.76);
    shape.closePath();
  }
  return shape;
}

function buildSculptedCabinProfile(style: VehicleBodyStyle): THREE.Shape {
  const shape = new THREE.Shape();
  if (style === 'suv' || style === 'ev_suv') {
    shape.moveTo(-1.86, 0.96);
    shape.lineTo(1.16, 0.96);
    shape.lineTo(0.76, 1.62);
    shape.lineTo(-1.46, 1.62);
    shape.closePath();
  } else if (style === 'pickup') {
    shape.moveTo(-0.46, 0.94);
    shape.lineTo(1.1, 0.94);
    shape.lineTo(0.76, 1.6);
    shape.lineTo(-0.32, 1.6);
    shape.closePath();
  } else if (style === 'supercar' || style === 'coupe') {
    shape.moveTo(-1.48, 0.8);
    shape.lineTo(0.92, 0.78);
    shape.quadraticCurveTo(0.38, 1.24, -0.22, 1.24);
    shape.quadraticCurveTo(-0.92, 1.22, -1.48, 0.8);
    shape.closePath();
  } else {
    shape.moveTo(-1.52, 0.82);
    shape.lineTo(1.05, 0.8);
    shape.lineTo(0.55, 1.36);
    shape.lineTo(-1.02, 1.36);
    shape.closePath();
  }
  return shape;
}

export class VehicleDriveController {
  public readonly group: THREE.Group;
  public readonly position = new THREE.Vector3(-4.2, 0, 28);
  public heading = Math.PI;
  public speed = 0; // units/s
  public lateralSpeed = 0;
  public isDrifting = false;
  public maxTopSpeed = 48;

  private phys: VehiclePhysicsState = createVehiclePhysicsState(-4.2, 28, Math.PI);
  private chassisGroup: THREE.Group;
  private fallbackGroup: THREE.Group;
  private glbGroup: THREE.Group;
  private glbWheels: THREE.Object3D[] = [];
  private glbFrontWheels: THREE.Object3D[] = [];
  private glbWheelFitments: Array<{
    steerPivot: THREE.Group;
    camberGroup: THREE.Group;
    baseX: number;
    baseY: number;
    baseScaleX: number;
    baseScaleY: number;
    baseScaleZ: number;
    side: -1 | 1;
  }> = [];
  private glbLoadGen = 0;
  private cabinDriverGroup: THREE.Group | null = null;
  private cabinSteerPivot: THREE.Group | null = null;
  private glbSteerWheelObj: THREE.Object3D | null = null;
  private glbSteerRestQuat: THREE.Quaternion | null = null;
  private glbSteerAngle = 0;
  private bikeRiderGroup: THREE.Group | null = null;
  private groundShadowMesh: THREE.Mesh | null = null;
  private aoShadowMat: THREE.MeshBasicMaterial | null = null;
  private bodyMat: THREE.MeshPhysicalMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private caliperMat: THREE.MeshStandardMaterial;
  private headLightMat: THREE.MeshStandardMaterial;
  private tailLightMat: THREE.MeshStandardMaterial;
  private hazardMat: THREE.MeshStandardMaterial;
  private readonly glbStaticTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.35,
  });
  private leftBlinkerMat: THREE.MeshStandardMaterial;
  private rightBlinkerMat: THREE.MeshStandardMaterial;
  private headlightSpotLights: THREE.SpotLight[] = [];
  private headlightBeamMeshes: THREE.Mesh[] = [];
  private _headlightsOn = true;
  private _signalMode: TurnSignalMode = 'off';
  private lastHitSideSign: -1 | 0 | 1 = 0;
  public mechanicalSymptoms: VehicleMechanicalSymptoms = deriveMechanicalSymptoms(100, 0, 0);
  private hasGlbLoaded = false;
  private isCockpitView = false;
  private glbBounds: { minZ: number; maxZ: number; minY: number; maxY: number; isConcept: boolean } | null = null;
  private glbSteerPos: THREE.Vector3 | null = null;
  private glbSeatMeshes: THREE.Mesh[] = [];
  private driverBodyMeshes: THREE.Object3D[] = [];
  private glassMat: THREE.MeshPhysicalMaterial;
  private underglowMat: THREE.MeshBasicMaterial;
  private underglowMesh: THREE.Mesh | null = null;
  private spoilerDucktail: THREE.Group | null = null;
  private spoilerGt: THREE.Group | null = null;
  private spoilerSwan: THREE.Group | null = null;
  private spoilerChassis: THREE.Group | null = null;
  private widebodyGroup: THREE.Group | null = null;
  private hoodCarbonMesh: THREE.Mesh | null = null;
  private hoodScoopGroup: THREE.Group | null = null;
  private roofScoopMesh: THREE.Mesh | null = null;
  private splitterExtraMesh: THREE.Mesh | null = null;
  private diffuserExtraGroup: THREE.Group | null = null;
  private liveryStripesGroup: THREE.Group | null = null;
  private exhaustStockGroup: THREE.Group | null = null;
  private exhaustQuadGroup: THREE.Group | null = null;
  private exhaustSideGroup: THREE.Group | null = null;
  private hazardMeshes: THREE.Mesh[] = [];
  private engineSmokeMeshes: THREE.Mesh[] = [];
  private engineFireMesh: THREE.Mesh | null = null;
  private wheelFireMeshes: THREE.Mesh[] = [];
  private wheelSparkMeshes: THREE.Mesh[] = [];
  private aeroTrailMeshes: THREE.Mesh[] = [];
  private brakeGlowMeshes: THREE.Mesh[] = [];
  private brakeGlowMat: THREE.MeshBasicMaterial | null = null;
  private rolloverSparkMesh: THREE.Mesh | null = null;
  private airbrakeTiltRad = 0;
  private wheelBurstTimer: [number, number, number, number] = [0, 0, 0, 0];
  private pendingEngineDamageEvents: Array<{ damage: number; reason: 'money_shift' | 'overheat' | 'rim_fire'; blown: boolean }> = [];
  private lastEngagedForwardGear: VehicleGear = 1;
  private overheatDmgAccum = 0;
  private rimFireDmgAccum = 0;
  private rolloverDmgAccum = 0;
  private nosFlames: THREE.Mesh[] = [];
  private frontWheelPivots: THREE.Group[] = [];
  private wheelCamberGroups: Array<{ pivot: THREE.Group; group: THREE.Group; baseX: number; baseY: number; side: -1 | 1 }> = [];
  private wheelSpinMeshes: THREE.Object3D[] = [];
  private driftGlowMeshes: THREE.Mesh[] = [];
  private brakeGroundGlowMesh: THREE.Mesh | null = null;
  private brakeGroundGlowMat: THREE.MeshBasicMaterial | null = null;
  private exhaustGroundGlowMesh: THREE.Mesh | null = null;
  private exhaustGroundGlowMat: THREE.MeshBasicMaterial | null = null;
  private cockpitDashMesh: THREE.Mesh | null = null;
  private cockpitDashCanvas: HTMLCanvasElement | null = null;
  private cockpitDashTex: THREE.CanvasTexture | null = null;
  private lastCockpitDashDrawMs = 0;
  private readonly _wheelWorldTemp = new THREE.Vector3();
  private bodyOwnedGeos: THREE.BufferGeometry[] = [];
  private bodyOwnedMats: THREE.Material[] = [];
  private bodyTracker: ResourceTracker = {
    trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
      this.bodyOwnedGeos.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T): T => {
      this.bodyOwnedMats.push(m);
      return m;
    },
  };
  private tracker: ResourceTracker;
  private currentStyle: VehicleBodyStyle = 'coupe';
  private currentModelId = '';
  private tuning: VehicleVisualTuning = {
    engineStage: 1,
    turboStage: 1,
    suspension: 0,
    camberDeg: 0,
    widebody: false,
    spoiler: false,
    spoilerStyle: 'none',
    hoodStyle: 'stock',
    exhaustStyle: 'stock',
    roofScoop: false,
    frontSplitter: false,
    rearDiffuser: false,
    livery: 'none',
    caliperHex: '#ef4444',
    headlightHex: '#e0f2fe',
    windowTint: 0.42,
    underglowHex: null,
    wrapStyle: 'oem',
    rims: 'gold',
  };
  private currentWeather: WeatherType = 'sunny';
  private currentHealth = 100;
  private renderOriginX = 0;
  private renderOriginZ = 0;
  private hasFuel = true;
  private surfaceGripMult = 1.0;
  private surfaceRollingDrag = 0.013;
  private _alignmentPull = 0;
  private _hydrolocked = false;
  private verticalVel = 0;
  private isAirborne = false;
  private landingHeave = 0;
  private ambientNightFactor = 0;
  private frontPlateMesh: THREE.Mesh | null = null;
  private rearPlateMesh: THREE.Mesh | null = null;
  private plateTex: THREE.CanvasTexture | null = null;

  private readonly isMobile: boolean;

  constructor(
    tracker: ResourceTracker,
    colorHex = '#2563eb',
    bodyStyle: VehicleBodyStyle = 'coupe',
    isMobile = false
  ) {
    this.isMobile = isMobile;
    this.tracker = tracker;
    tracker.trackMat(this.glbStaticTrimMat);
    this.group = new THREE.Group();
    this.chassisGroup = new THREE.Group();
    this.fallbackGroup = new THREE.Group();
    this.glbGroup = new THREE.Group();
    this.chassisGroup.add(this.fallbackGroup, this.glbGroup);
    this.group.add(this.chassisGroup);

    this.bodyMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        metalness: 0.72,
        roughness: 0.11,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 2.15,
      })
    );

    // Soft radial ground contact shadow plane directly beneath chassis so car feels heavy & planted
    if (typeof document !== 'undefined') {
      const shCanvas = document.createElement('canvas');
      shCanvas.width = 256;
      shCanvas.height = 512;
      const shCtx = shCanvas.getContext('2d');
      if (shCtx) {
        const g = shCtx.createRadialGradient(128, 256, 28, 128, 256, 240);
        g.addColorStop(0, 'rgba(0,0,0,0.88)');
        g.addColorStop(0.58, 'rgba(0,0,0,0.52)');
        g.addColorStop(0.82, 'rgba(0,0,0,0.16)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        shCtx.fillStyle = g;
        shCtx.save();
        shCtx.translate(128, 256);
        shCtx.scale(0.52, 1.0);
        shCtx.beginPath();
        shCtx.arc(0, 0, 240, 0, Math.PI * 2);
        shCtx.fill();
        shCtx.restore();
      }
      const shTex = new THREE.CanvasTexture(shCanvas);
      const shMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
          map: shTex,
          transparent: true,
          opacity: 0.74,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      const shPlane = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(2.38, 5.05)), shMat);
      shPlane.rotation.x = -Math.PI / 2;
      shPlane.position.y = 0.035;
      shPlane.renderOrder = 1;
      this.group.add(shPlane);
    }
    this.rimMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        metalness: 0.92,
        roughness: 0.14,
        envMapIntensity: 1.35,
      })
    );
    this.caliperMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.28,
        metalness: 0.55,
      })
    );
    this.headLightMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xe0f2fe,
        emissiveIntensity: 2.3,
        roughness: 0.08,
      })
    );
    this.tailLightMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b0808,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.85,
        roughness: 0.14,
      })
    );
    this.hazardMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
      })
    );
    this.leftBlinkerMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
      })
    );
    this.rightBlinkerMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
      })
    );
    this.glassMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x050b16,
        metalness: 0.4,
        roughness: 0.03,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.85,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      })
    );
    this.underglowMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        map: createSoftUnderglowTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this.rebuildBody(bodyStyle);
  }

  public get engineOn(): boolean {
    return this.phys.engineOn && this.currentHealth > 0 && this.hasFuel && !this._hydrolocked;
  }

  public get isElectric(): boolean {
    return Boolean(this.tuning.isEv || this.tuning.isElectric || isEvSwapId(this.tuning.engineSwap));
  }

  public get isEvPowertrain(): boolean {
    return this.isElectric;
  }

  public get modelId(): string | undefined {
    return this.tuning.modelId;
  }

  public get bodyStyle(): VehicleBodyStyle {
    return this.currentStyle;
  }

  public get camStage(): number {
    return this.tuning.camStage ?? 0;
  }

  public get exhaustTune(): 'street' | 'straight' | 'antilag' {
    return this.tuning.exhaustTune ?? 'street';
  }

  public get evSoundProfile(): EvSoundProfile {
    return this.tuning.evSoundProfile ?? 'taycan_sport';
  }

  public get alignmentPull(): number {
    return this._alignmentPull;
  }

  public get hydrolocked(): boolean {
    return this._hydrolocked;
  }

  public get transmissionMode(): TransmissionMode {
    return this.phys.transmissionMode;
  }

  public get gear(): number {
    return this.phys.gear;
  }

  public get rpm(): number {
    return Math.round(this.phys.rpm);
  }

  public get redlineRpm(): number {
    return this.phys.redlineRpm;
  }

  public get isRevving(): boolean {
    return this.phys.isRevving;
  }

  public get roadGrip(): number {
    return weatherToRoadGrip(this.currentWeather);
  }

  public get nosCharge(): number {
    return Math.round(this.phys.nosCharge);
  }

  public get nosActive(): boolean {
    return this.phys.nosActive;
  }

  public get boostPsi(): number {
    return this.phys.boostPsi;
  }

  public get downforceKg(): number {
    return this.phys.downforceKg ?? 0;
  }

  public get aeroBalanceFrontPct(): number {
    return this.phys.aeroBalanceFrontPct ?? 45;
  }

  public get airbrakeActive(): boolean {
    return Boolean(this.phys.airbrakeActive);
  }

  public get rolloverAngleRad(): number {
    return this.phys.rolloverAngleRad ?? 0;
  }

  public get isFlipped(): boolean {
    return Boolean(this.phys.isFlipped);
  }

  public get latG(): number {
    return this.phys.latG ?? 0;
  }

  public get longG(): number {
    return this.phys.longG ?? 0;
  }

  public get brakeTempC(): number {
    return this.phys.brakeTempC ?? 65;
  }

  public get brakeFadePct(): number {
    return this.phys.brakeFadePct ?? 0;
  }

  public get absActive(): boolean {
    return Boolean(this.phys.absActive);
  }

  public get tcsActive(): boolean {
    return Boolean(this.phys.tcsActive);
  }

  public get hydroplaning(): boolean {
    return Boolean(this.phys.hydroplaning);
  }

  /** Instantly rights a flipped/sideways car back onto all four wheels safely. */
  public recoverFlippedVehicle(): boolean {
    if (!this.phys.isFlipped && Math.abs(this.phys.rolloverAngleRad ?? 0) < 0.35) {
      return false;
    }
    this.phys = recoverFlippedVehicle(this.phys);
    this.verticalVel = 2.1; // subtle hop back onto wheels
    this.isAirborne = true;
    this.chassisGroup.rotation.z = 0;
    return true;
  }

  public get coolantTempC(): number {
    return this.phys.coolantTempC;
  }

  public get isOverheating(): boolean {
    return this.phys.isOverheating;
  }

  public get tireTempC(): number {
    return this.phys.tireTempC;
  }

  public get tireWearPct(): number {
    return this.phys.tireWearPct;
  }

  public get isBurnout(): boolean {
    return this.phys.isBurnout;
  }

  public get tireHealth(): [number, number, number, number] {
    return [...this._tireHealth] as [number, number, number, number];
  }

  public get blownTires(): [boolean, boolean, boolean, boolean] {
    return [...this._blownTires] as [boolean, boolean, boolean, boolean];
  }

  public get blownTireCount(): number {
    return (
      (this._blownTires[0] ? 1 : 0) +
      (this._blownTires[1] ? 1 : 0) +
      (this._blownTires[2] ? 1 : 0) +
      (this._blownTires[3] ? 1 : 0)
    );
  }

  /** Damage an individual wheel tire (0=FL, 1=FR, 2=RL, 3=RR) from gunfire or curb/burnout abuse. */
  public damageWheelTire(
    wheelIndex: 0 | 1 | 2 | 3,
    damage: number
  ): { blownNow: boolean; blownCount: number } {
    if (damage <= 0 || this._blownTires[wheelIndex]) {
      return { blownNow: false, blownCount: this.blownTireCount };
    }
    this._tireHealth[wheelIndex] = Math.max(0, this._tireHealth[wheelIndex] - damage);
    let blownNow = false;
    if (this._tireHealth[wheelIndex] <= 0) {
      this._blownTires[wheelIndex] = true;
      this.wheelBurstTimer[wheelIndex] = 2.6; // Instant fire & spark burst when shot/blown!
      blownNow = true;
    }
    return { blownNow, blownCount: this.blownTireCount };
  }

  public consumeEngineDamageEvents(): Array<{ damage: number; reason: 'money_shift' | 'overheat' | 'rim_fire'; blown: boolean }> {
    if (this.pendingEngineDamageEvents.length === 0) return [];
    const out = this.pendingEngineDamageEvents.slice();
    this.pendingEngineDamageEvents.length = 0;
    return out;
  }

  public repairAllTires() {
    this._tireHealth = [100, 100, 100, 100];
    this._blownTires = [false, false, false, false];
    this.wheelBurstTimer = [0, 0, 0, 0];
    this.overheatDmgAccum = 0;
    this.rimFireDmgAccum = 0;
    this.wheelFireMeshes.forEach((m) => (m.visible = false));
    this.wheelSparkMeshes.forEach((m) => (m.visible = false));
    this.wheelCamberGroups.forEach((cg) => {
      cg.group.scale.set(1, 1, 1);
    });
  }

  public launchVehicle(vy: number) {
    if (vy > this.verticalVel) {
      this.verticalVel = Math.min(24, vy);
      this.isAirborne = true;
    }
  }

  public get airborne(): boolean {
    return this.isAirborne;
  }

  private _tireHealth: [number, number, number, number] = [100, 100, 100, 100];
  private _blownTires: [boolean, boolean, boolean, boolean] = [false, false, false, false];

  public get evBoostActive(): boolean {
    return this.phys.evBoostActive;
  }

  public get evPowerKw(): number {
    return this.phys.evPowerKw;
  }

  public get wheelSlipRatio(): number {
    return this.phys.wheelSlipRatio;
  }

  public get wheelSpinSpeedMs(): number {
    return this.phys.wheelSpinSpeedMs;
  }

  public get drivetrain(): DrivetrainType {
    return this.tuning.drivetrain ?? (this.isElectric ? 'awd' : 'rwd');
  }

  public get headlightsOn(): boolean {
    return this._headlightsOn;
  }

  public get signalMode(): TurnSignalMode {
    return this._signalMode;
  }

  public get slipAngleDeg(): number {
    return this.phys.slipAngleDeg ?? 0;
  }

  public get isBackfiring(): boolean {
    return this.phys.isBackfiring ?? false;
  }

  public get engineSwap(): EngineSwapId {
    return this.tuning.engineSwap ?? 'stock';
  }

  public get tcsMode(): 'on' | 'sport' | 'off' {
    return this.tuning.tcsMode ?? 'on';
  }

  public setRenderOrigin(originX: number, originZ: number) {
    this.renderOriginX = originX;
    this.renderOriginZ = originZ;
    this.group.position.set(this.position.x - originX, this.position.y, this.position.z - originZ);
  }

  public setAmbientNightFactor(nightFactor: number) {
    this.ambientNightFactor = THREE.MathUtils.clamp(nightFactor, 0, 1);
  }

  public toggleHeadlights(force?: boolean): boolean {
    this._headlightsOn = typeof force === 'boolean' ? force : !this._headlightsOn;
    this.headLightMat.emissiveIntensity = this._headlightsOn ? 2.6 : 0.25;
    const nightScale = 0.15 + this.ambientNightFactor * 0.85;
    for (const sp of this.headlightSpotLights) {
      sp.intensity = this._headlightsOn ? 145 * nightScale : 0;
    }
    return this._headlightsOn;
  }

  public toggleSignal(mode: 'left' | 'right' | 'hazard'): TurnSignalMode {
    this._signalMode = this._signalMode === mode ? 'off' : mode;
    return this._signalMode;
  }

  public setCockpitView(active: boolean) {
    this.isCockpitView = active;
    for (const obj of this.driverBodyMeshes) {
      obj.visible = !active;
    }
    if (this.cabinSteerPivot) {
      this.cabinSteerPivot.visible = !(active && this.hasGlbLoaded && Boolean(this.glbSteerPos));
    }
    if (this.cockpitDashMesh) {
      this.cockpitDashMesh.visible = active && this.currentStyle !== 'bike';
    }
    if (this.glbBounds?.isConcept) {
      for (const sm of this.glbSeatMeshes) {
        sm.visible = !active;
      }
    }
  }

  public getCameraAnchorWorld(
    mode: 'hood' | 'cockpit' | 'bumper',
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
    cockpitHead?: { offsetX: number; offsetZ: number; lookApexYaw: number }
  ) {
    this.chassisGroup.updateMatrixWorld(true);
    const isBike = this.currentStyle === 'bike';
    const isSuv = this.currentStyle === 'suv' || this.currentStyle === 'ev_suv' || this.currentStyle === 'pickup';
    if (mode === 'bumper') {
      const frontZ = this.glbBounds && !isBike ? this.glbBounds.maxZ : isBike ? 1.05 : 2.32;
      const bumperY = isBike ? 0.68 : isSuv ? 0.66 : 0.5;
      outPos.set(0, bumperY, frontZ + 0.14);
      outLook.set(0, bumperY - 0.06, frontZ + 22);
    } else if (mode === 'hood') {
      if (this.glbBounds && !isBike) {
        const h = this.glbBounds.maxY - this.glbBounds.minY;
        outPos.set(0, this.glbBounds.minY + h * 0.85, this.glbBounds.maxZ - 0.94);
        outLook.set(0, this.glbBounds.minY + h * 0.72, this.glbBounds.maxZ + 20);
      } else {
        outPos.set(0, isBike ? 1.15 : isSuv ? 1.24 : 1.04, isBike ? 0.42 : 0.96);
        outLook.set(0, isBike ? 1.05 : isSuv ? 1.16 : 0.92, 20);
      }
    } else if (this.glbSteerPos && !isBike) {
      const hx = cockpitHead?.offsetX ?? 0;
      const hz = cockpitHead?.offsetZ ?? 0;
      const apexYaw = cockpitHead?.lookApexYaw ?? 0;
      outPos.set(this.glbSteerPos.x + hx, this.glbSteerPos.y + 0.295, this.glbSteerPos.z - 0.34 + hz);
      outLook.set(
        this.glbSteerPos.x * 0.9 + Math.sin(apexYaw) * 14,
        this.glbSteerPos.y + 0.15,
        this.glbSteerPos.z + Math.cos(apexYaw) * 14
      );
    } else {
      const hx = cockpitHead?.offsetX ?? 0;
      const hz = cockpitHead?.offsetZ ?? 0;
      const apexYaw = cockpitHead?.lookApexYaw ?? 0;
      const eyeX = isBike ? 0 : -0.34;
      const eyeY = isBike ? 1.28 : isSuv ? 1.38 : 1.16;
      outPos.set(eyeX + hx, eyeY, (isBike ? 0.12 : -0.02) + hz);
      outLook.set(eyeX * 0.8 + Math.sin(apexYaw) * 16, eyeY - 0.08, Math.cos(apexYaw) * 16);
    }
    this.chassisGroup.localToWorld(outPos);
    this.chassisGroup.localToWorld(outLook);
  }

  /**
   * Populates world-space ground contact coordinates for [FL, FR, RL, RR] wheels without per-frame allocation.
   * Used by RibbonSkidmarkSystem and WorldTireSmokeSystem so tire trails line up exactly with 3D tires!
   */
  public getWheelContactWorldPositions(
    out: [
      { wx: number; wy: number; wz: number },
      { wx: number; wy: number; wz: number },
      { wx: number; wy: number; wz: number },
      { wx: number; wy: number; wz: number }
    ]
  ): void {
    const wy = this.position.y;
    if (this.hasGlbLoaded && this.glbWheelFitments.length === 4) {
      for (let i = 0; i < 4; i++) {
        this.glbWheelFitments[i].steerPivot.getWorldPosition(this._wheelWorldTemp);
        out[i].wx = this._wheelWorldTemp.x + this.renderOriginX;
        out[i].wy = wy;
        out[i].wz = this._wheelWorldTemp.z + this.renderOriginZ;
      }
      return;
    }
    if (this.wheelCamberGroups.length === 4) {
      for (let i = 0; i < 4; i++) {
        this.wheelCamberGroups[i].pivot.getWorldPosition(this._wheelWorldTemp);
        out[i].wx = this._wheelWorldTemp.x + this.renderOriginX;
        out[i].wy = wy;
        out[i].wz = this._wheelWorldTemp.z + this.renderOriginZ;
      }
      return;
    }
    // Bike or fallback: compute directly from heading + track offsets
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);
    const halfTrack = this.currentStyle === 'bike' ? 0.04 : 0.86;
    const halfWheelbase = this.currentStyle === 'bike' ? 0.72 : 1.38;
    const specs: Array<[number, number]> = [
      [-halfTrack, halfWheelbase],
      [halfTrack, halfWheelbase],
      [-halfTrack, -halfWheelbase],
      [halfTrack, -halfWheelbase],
    ];
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = specs[i];
      out[i].wx = this.position.x + rightX * lx + fwdX * lz;
      out[i].wy = wy;
      out[i].wz = this.position.z + rightZ * lx + fwdZ * lz;
    }
  }

  public get fuelBurnDelta(): number {
    return this.phys.fuelBurnDelta;
  }

  public setTireWearPct(pct: number) {
    this.phys = { ...this.phys, tireWearPct: Math.max(0, Math.min(100, pct)) };
  }

  public setNosCharge(pct: number) {
    const clamped = Math.max(0, Math.min(100, pct));
    this.phys = { ...this.phys, nosCharge: clamped, nosActive: clamped > 0 ? this.phys.nosActive : false };
  }

  public setFuelLevel(fuel: number) {
    this.hasFuel = fuel > 0.1;
    if (!this.hasFuel && this.phys.engineOn) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0 };
    }
  }

  public toggleEngine(force?: boolean): boolean {
    if (this.currentHealth <= 0 || this._hydrolocked) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0 };
      return false;
    }
    const wantOn = typeof force === 'boolean' ? force : !this.phys.engineOn;
    if (wantOn && !this.hasFuel) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0 };
      return false;
    }
    this.phys = {
      ...this.phys,
      engineOn: wantOn,
      rpm: wantOn ? (this.isElectric ? 0 : Math.max(950, this.phys.rpm)) : 0,
      gear: wantOn ? (this.phys.gear === 0 ? 1 : this.phys.gear) : 0,
    };
    return wantOn;
  }

  public setSurfacePhysics(gripMult: number, rollingDrag: number) {
    this.surfaceGripMult = gripMult;
    this.surfaceRollingDrag = rollingDrag;
  }

  public setHydrolocked(locked: boolean) {
    this._hydrolocked = locked;
    if (locked) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0, forwardSpeed: this.phys.forwardSpeed * 0.25 };
    }
  }

  public applyPropSlowdown(speedRetention: number, damage: number) {
    const ret = THREE.MathUtils.clamp(speedRetention, 0.3, 1);
    this.phys = {
      ...this.phys,
      vx: this.phys.vx * ret,
      vz: this.phys.vz * ret,
      forwardSpeed: this.phys.forwardSpeed * ret,
      speed: this.phys.speed * ret,
    };
    if (damage >= 8) {
      this.applyImpactDeformation((Math.random() - 0.5) * 0.6, 1.0, Math.min(0.65, damage / 35));
    }
  }

  /**
   * Real-time procedural CPU smoothstep vertex denting on chassis meshes + bent-axle alignment pull.
   * Clones shared GLB geometry on first dent and transforms impact vector into each mesh's local coordinates.
   * Original vertex buffers are cached on `mesh.userData.__origPos` so Pay & Spray repair restores them cleanly.
   */
  public applyImpactDeformation(localDirX: number, localDirZ: number, strength: number) {
    const s = THREE.MathUtils.clamp(strength, 0.12, 1.0);
    // Heavy side/curb strike imparts real rollover angular impulse onto 4-wheel vehicles
    if (this.currentStyle !== 'bike' && s >= 0.52 && Math.abs(localDirX) > 0.32) {
      const styleMult =
        this.currentStyle === 'suv' || this.currentStyle === 'ev_suv' || this.currentStyle === 'pickup'
          ? 1.45
          : this.currentStyle === 'supercar'
          ? 0.55
          : 0.95;
      const impulse = -Math.sign(localDirX) * s * 4.4 * styleMult;
      this.phys.rolloverAngularVel = THREE.MathUtils.clamp(
        (this.phys.rolloverAngularVel ?? 0) + impulse,
        -8.5,
        8.5
      );
    }
    // Bent front/side axle pulls steering only after a truly severe high-speed impact
    if (s >= 0.78) {
      const sideSign = Math.abs(localDirX) > 0.15 ? Math.sign(localDirX) : Math.random() > 0.5 ? 1 : -1;
      this._alignmentPull = THREE.MathUtils.clamp(this._alignmentPull + sideSign * s * 0.035, -0.1, 0.1);
    }

    this.chassisGroup.updateMatrixWorld(true);
    const impactChassis = new THREE.Vector3(localDirX * 0.95, 0.62, localDirZ * 2.05);
    const inwardChassis = new THREE.Vector3(-localDirX * 0.65, -0.06, -localDirZ * 0.95);
    if (inwardChassis.lengthSq() < 1e-4) {
      inwardChassis.set(0, 0, -1);
    } else {
      inwardChassis.normalize();
    }

    const maxRadius = 1.45;
    const maxDepth = 0.26 * s;
    const vtx = new THREE.Vector3();
    const chassisToMesh = new THREE.Matrix4();
    const meshInvWorld = new THREE.Matrix4();
    const mat3 = new THREE.Matrix3();
    const xAxis = new THREE.Vector3();
    const impactLocal = new THREE.Vector3();
    const inwardLocal = new THREE.Vector3();

    const deformGroup = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const nameLower = (mesh.name || '').toLowerCase();
        if (nameLower.includes('wheel') || nameLower.includes('tire') || nameLower.includes('rim')) return;
        const origAttr = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
        if (!origAttr || origAttr.count > 16000) return;

        if (!mesh.userData.__dentCloned) {
          mesh.geometry = mesh.geometry.clone();
          this.bodyTracker.trackGeo(mesh.geometry);
          mesh.userData.__dentCloned = true;
        }

        const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
        if (!mesh.userData.__origPos) {
          mesh.userData.__origPos = new Float32Array(posAttr.array as Float32Array);
        }

        meshInvWorld.copy(mesh.matrixWorld).invert();
        chassisToMesh.multiplyMatrices(meshInvWorld, this.chassisGroup.matrixWorld);
        impactLocal.copy(impactChassis).applyMatrix4(chassisToMesh);
        inwardLocal.copy(inwardChassis).transformDirection(chassisToMesh).normalize();
        mat3.setFromMatrix4(chassisToMesh);
        const meshScale = Math.max(0.01, xAxis.set(1, 0, 0).applyMatrix3(mat3).length());
        const localRadius = maxRadius * meshScale;
        const localDepth = maxDepth * meshScale;

        let changed = false;
        for (let i = 0; i < posAttr.count; i++) {
          vtx.fromBufferAttribute(posAttr, i);
          const dist = vtx.distanceTo(impactLocal);
          if (dist < localRadius) {
            const f = 1 - dist / localRadius;
            const falloff = f * f * (3 - 2 * f); // smoothstep falloff
            const inward = localDepth * falloff;
            vtx.addScaledVector(inwardLocal, inward);
            vtx.y += Math.sin(i * 1.7) * 0.03 * meshScale * falloff * s;
            posAttr.setXYZ(i, vtx.x, vtx.y, vtx.z);
            changed = true;
          }
        }
        if (changed) {
          posAttr.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
        }
      });
    };

    if (this.fallbackGroup.visible) deformGroup(this.fallbackGroup);
    if (this.glbGroup.children.length > 0) deformGroup(this.glbGroup);
  }

  public applyVehicleImpactImpulse(
    otherX: number,
    otherZ: number,
    otherVx: number,
    otherVz: number,
    otherMassRatio = 1.0
  ) {
    let nx = this.phys.x - otherX;
    let nz = this.phys.z - otherZ;
    let dist = Math.hypot(nx, nz);
    if (dist < 0.05) {
      nx = -Math.sin(this.phys.heading);
      nz = -Math.cos(this.phys.heading);
      dist = 1;
    } else {
      nx /= dist;
      nz /= dist;
    }

    const relVx = this.phys.vx - otherVx;
    const relVz = this.phys.vz - otherVz;
    const closing = relVx * nx + relVz * nz;
    const massFactor = THREE.MathUtils.clamp(otherMassRatio / (1 + Math.max(0.25, otherMassRatio)), 0.24, 0.82);
    const impulseMag = (closing < 0 ? -closing * 1.48 : 6.5) * massFactor;

    const nextVx = this.phys.vx + nx * impulseMag;
    const nextVz = this.phys.vz + nz * impulseMag;
    const fwdX = Math.sin(this.phys.heading);
    const fwdZ = Math.cos(this.phys.heading);
    const rightX = Math.cos(this.phys.heading);
    const rightZ = -Math.sin(this.phys.heading);
    const nextFwd = nextVx * fwdX + nextVz * fwdZ;
    const nextLat = nextVx * rightX + nextVz * rightZ;
    const nextSpeed = Math.hypot(nextVx, nextVz) * (nextFwd >= -0.2 ? 1 : -1);

    const hitLocalX = -nx * rightX - nz * rightZ;
    const hitLocalZ = -nx * fwdX - nz * fwdZ;
    const yawKick = THREE.MathUtils.clamp(hitLocalX * impulseMag * 0.14, -2.2, 2.2);

    this.phys = {
      ...this.phys,
      vx: nextVx,
      vz: nextVz,
      forwardSpeed: nextFwd,
      lateralSpeed: nextLat,
      speed: nextSpeed,
      yawRate: THREE.MathUtils.clamp(this.phys.yawRate + yawKick, -3.4, 3.4),
    };
    this.speed = nextSpeed;
    this.lateralSpeed = nextLat;

    const dentStrength = THREE.MathUtils.clamp(impulseMag / 14, 0.18, 0.95);
    this.applyImpactDeformation(hitLocalX, hitLocalZ, dentStrength);
  }

  public repairDeformation() {
    this._alignmentPull = 0;
    this._hydrolocked = false;
    const restoreGroup = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry || !mesh.userData.__origPos) return;
        const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
        if (!posAttr) return;
        const orig = mesh.userData.__origPos as Float32Array;
        if (orig.length === (posAttr.array as Float32Array).length) {
          (posAttr.array as Float32Array).set(orig);
          posAttr.needsUpdate = true;
          mesh.geometry.computeVertexNormals();
        }
      });
    };
    restoreGroup(this.fallbackGroup);
    restoreGroup(this.glbGroup);
  }

  public setTransmissionMode(mode: TransmissionMode) {
    this.phys = {
      ...this.phys,
      transmissionMode: mode,
      gear: mode === 'manual' && this.phys.gear === 0 ? 1 : this.phys.gear,
    };
  }

  public shiftGear(delta: 1 | -1) {
    const prevGear = this.phys.gear;
    if (prevGear >= 1) {
      this.lastEngagedForwardGear = prevGear;
    }
    this.phys = shiftManualGear(this.phys, delta);
    this.checkMoneyShift(prevGear, this.phys.gear);
    if (this.phys.gear >= 1) {
      this.lastEngagedForwardGear = this.phys.gear;
    }
  }

  public setGear(gear: VehicleGear) {
    const prevGear = this.phys.gear;
    if (prevGear >= 1) {
      this.lastEngagedForwardGear = prevGear;
    }
    this.phys = setManualGear(this.phys, gear);
    this.checkMoneyShift(prevGear, this.phys.gear);
    if (this.phys.gear >= 1) {
      this.lastEngagedForwardGear = this.phys.gear;
    }
  }

  private checkMoneyShift(prevGear: VehicleGear, newGear: VehicleGear) {
    const isEv = this.isElectric;
    // When returning from Neutral (e.g. 1 -> N -> 1 or 2 -> N -> 2), compare against last engaged forward gear
    // so revving in Neutral and re-engaging the same gear NEVER falsely blows the engine!
    const effectivePrevGear = prevGear === 0 ? this.lastEngagedForwardGear : prevGear;
    const tunedProfile = computeVehiclePerformanceProfile(this.maxTopSpeed, this.buildPhysicsTuning(1, 1, 0, 0, 0));
    const customGearRatio =
      newGear >= 1 && newGear <= 6 && this.tuning.dynoTune?.gearRatios?.length === 6
        ? this.tuning.dynoTune.gearRatios[newGear - 1]
        : undefined;
    const res = evaluateMoneyShift(
      newGear,
      effectivePrevGear,
      this.phys.forwardSpeed,
      tunedProfile.ratedTopSpeedMs,
      tunedProfile.redlineRpm,
      isEv,
      customGearRatio
    );
    if (!res.triggered) return;
    this.phys = {
      ...this.phys,
      rpm: res.overRevRpm,
      coolantTempC: Math.min(134, this.phys.coolantTempC + res.coolantSpikeC),
      isOverheating: this.phys.coolantTempC + res.coolantSpikeC >= 108,
      isBackfiring: true,
    };
    this.pendingEngineDamageEvents.push({
      damage: res.damagePct,
      reason: 'money_shift',
      blown: res.engineBlown,
    });
  }

  public toggleNeutralGear(): number {
    const prevGear = this.phys.gear;
    if (prevGear >= 1) {
      this.lastEngagedForwardGear = prevGear;
    }
    const nextGear: VehicleGear = prevGear === 0 ? this.lastEngagedForwardGear || 1 : 0;
    this.phys = {
      ...this.phys,
      gear: nextGear,
    };
    return nextGear;
  }

  public setWeather(weather: WeatherType) {
    this.currentWeather = weather;
  }

  public setVehicleHealth(health: number) {
    const prevHealth = this.currentHealth;
    this.currentHealth = Math.max(0, Math.min(100, health));
    if (this.currentHealth <= 0) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0 };
    } else if (prevHealth <= 0 && this.currentHealth >= 50 && this.hasFuel && !this._hydrolocked) {
      this.phys = { ...this.phys, engineOn: true };
    }
    if (this.currentHealth >= 99) {
      this.repairDeformation();
    }
  }

  public getBoundingHalfExtents(): { halfW: number; halfL: number } {
    switch (this.currentStyle) {
      case 'bike':
        return { halfW: 0.42, halfL: 1.05 };
      case 'pickup':
        return { halfW: 0.96, halfL: 2.35 };
      case 'suv':
      case 'ev_suv':
        return { halfW: 0.94, halfL: 2.18 };
      case 'compact':
        return { halfW: 0.84, halfL: 1.88 };
      default:
        return { halfW: 0.88, halfL: 2.02 };
    }
  }

  public setTuning(tuning: VehicleVisualTuning) {
    this.tuning = { ...this.tuning, ...tuning };
    if (this.isElectric && Math.abs(this.phys.forwardSpeed) < 0.2) {
      this.phys = {
        ...this.phys,
        rpm: 0,
        coolantTempC: Math.min(this.phys.coolantTempC, 48),
      };
    }
    this.applyTuningVisuals();
  }

  private applyTuningVisuals() {
    const style = this.tuning.wrapStyle ?? 'oem';
    if (style === 'carbon') {
      this.bodyMat.map = getVehicleWrapTexture('carbon');
      this.bodyMat.roughness = 0.28;
      this.bodyMat.metalness = 0.5;
      this.bodyMat.clearcoat = 0.9;
      this.bodyMat.iridescence = 0;
    } else if (style === 'matte') {
      this.bodyMat.map = null;
      this.bodyMat.roughness = 0.82;
      this.bodyMat.metalness = 0.12;
      this.bodyMat.clearcoat = 0.05;
      this.bodyMat.iridescence = 0;
    } else if (style === 'chrome') {
      this.bodyMat.map = null;
      this.bodyMat.roughness = 0.05;
      this.bodyMat.metalness = 0.98;
      this.bodyMat.clearcoat = 1.0;
      this.bodyMat.iridescence = 0;
    } else if (style === 'pearl') {
      this.bodyMat.map = null;
      this.bodyMat.roughness = 0.12;
      this.bodyMat.metalness = 0.82;
      this.bodyMat.clearcoat = 1.0;
      this.bodyMat.iridescence = 0.65;
      this.bodyMat.iridescenceIOR = 1.35;
    } else {
      this.bodyMat.map = null;
      this.bodyMat.roughness = 0.11;
      this.bodyMat.metalness = 0.72;
      this.bodyMat.clearcoat = 1.0;
      this.bodyMat.clearcoatRoughness = 0.03;
      this.bodyMat.envMapIntensity = 2.15;
      this.bodyMat.iridescence = 0;
    }
    this.bodyMat.needsUpdate = true;

    const rimChoice = this.tuning.rims ?? 'gold';
    const rimStyle = this.tuning.rimStyle ?? 'stock';
    if (rimChoice === 'chrome' || rimChoice === 'silver') this.rimMat.color.set('#e2e8f0');
    else if (rimChoice === 'black') this.rimMat.color.set('#18181b');
    else if (rimChoice === 'bronze') this.rimMat.color.set('#b45309');
    else if (rimChoice === 'neon') this.rimMat.color.set('#22d3ee');
    else if (rimChoice === 'white') this.rimMat.color.set('#f8fafc');
    else this.rimMat.color.set('#f59e0b');
    this.rimMat.metalness = rimStyle === 'deep_dish' ? 0.96 : rimStyle === 'aero_ev' ? 0.72 : 0.88;
    this.rimMat.roughness = rimStyle === 'deep_dish' ? 0.1 : rimStyle === 'te37' ? 0.24 : 0.18;

    if (this.tuning.caliperHex) {
      this.caliperMat.color.set(this.tuning.caliperHex);
    }
    if (this.tuning.headlightHex) {
      this.headLightMat.color.set(this.tuning.headlightHex);
      this.headLightMat.emissive.set(this.tuning.headlightHex);
      for (const sp of this.headlightSpotLights) {
        sp.color.set(this.tuning.headlightHex);
      }
    }
    if (typeof this.tuning.windowTint === 'number') {
      this.glassMat.opacity = THREE.MathUtils.clamp(this.tuning.windowTint, 0.22, 0.58);
    }

    const isBike = this.currentStyle === 'bike';

    // Camber angle + Wheel Offset + Rim/Tire Diameter Scale (bikes keep vertical 2-wheel geometry!)
    const camberRad = isBike ? 0 : THREE.MathUtils.degToRad(this.tuning.camberDeg ?? 0);
    const offsetMeters = isBike ? 0 : ((this.tuning.wheelOffsetMm ?? 0) / 1000) * 3.5;
    const wheelScale = isBike
      ? THREE.MathUtils.clamp(this.tuning.wheelSizeScale ?? 1.0, 0.94, 1.06)
      : THREE.MathUtils.clamp(this.tuning.wheelSizeScale ?? 1.0, 0.9, 1.16);
    for (const w of this.wheelCamberGroups) {
      w.pivot.position.x = w.baseX + w.side * offsetMeters;
      w.pivot.scale.setScalar(wheelScale);
      w.group.rotation.z = w.side * camberRad;
    }
    for (const gw of this.glbWheelFitments) {
      gw.steerPivot.position.x = gw.baseX + gw.side * offsetMeters;
      gw.steerPivot.scale.set(
        gw.baseScaleX * wheelScale,
        gw.baseScaleY * wheelScale,
        gw.baseScaleZ * wheelScale
      );
      gw.camberGroup.rotation.z = gw.side * camberRad;
    }

    // Spoiler variants: never auto-attach boxy procedural gt_carbon wing on sculpted GLB supercars (Ferrari/Concept)
    const explicitStyle = this.tuning.spoilerStyle;
    const rawSpStyle: SpoilerStyle = isBike
      ? 'none'
      : explicitStyle && explicitStyle !== 'none'
      ? explicitStyle
      : !this.hasGlbLoaded && this.tuning.spoiler
      ? 'gt_carbon'
      : 'none';
    const spSupported = checkSpoilerStyleSupport(this.currentStyle, rawSpStyle).supported;
    const spStyle: SpoilerStyle = spSupported ? rawSpStyle : 'none';
    if (this.spoilerDucktail) this.spoilerDucktail.visible = spStyle === 'ducktail';
    if (this.spoilerGt) this.spoilerGt.visible = spStyle === 'gt_carbon';
    if (this.spoilerSwan) this.spoilerSwan.visible = spStyle === 'swan_neck';
    if (this.spoilerChassis) this.spoilerChassis.visible = spStyle === 'chassis_mount';

    // Hood variants (cars only, validated against centralized Vehicle Model Registry)
    const rawHood = isBike ? 'stock' : this.tuning.hoodStyle ?? 'stock';
    const hoodSupported = checkHoodStyleSupport(this.currentStyle, rawHood).supported;
    const hood = hoodSupported ? rawHood : 'stock';
    // On curved GLB vehicles, hide flat procedural hood sheet (would clip curved hood) and show flush contoured vents only when supported
    if (this.hoodCarbonMesh) {
      this.hoodCarbonMesh.visible = !this.hasGlbLoaded && (hood === 'carbon' || hood === 'vented');
    }
    if (this.hoodScoopGroup) {
      this.hoodScoopGroup.visible =
        hood === 'twin_scoop'
          ? !this.hasGlbLoaded
          : hood === 'vented' || (this.hasGlbLoaded && hood === 'carbon');
    }

    // Exhaust variants (strictly hidden on EVs; GLB cars already include built-in stock exhausts)
    const isEvCar = !isBike && this.isElectric;
    const ex = this.tuning.exhaustStyle ?? 'stock';
    if (this.exhaustStockGroup) {
      this.exhaustStockGroup.visible = !this.hasGlbLoaded && !isEvCar && (ex === 'stock' || ex === 'dual_titanium');
    }
    if (this.exhaustQuadGroup) {
      this.exhaustQuadGroup.visible = !isEvCar && ex === 'quad_carbon';
    }
    if (this.exhaustSideGroup) {
      this.exhaustSideGroup.visible = !isEvCar && ex === 'side_exit';
    }

    const roofScoopSupported = checkRoofScoopSupport(this.currentStyle).supported;
    if (this.roofScoopMesh) {
      this.roofScoopMesh.visible = !isBike && roofScoopSupported && Boolean(this.tuning.roofScoop);
    }
    if (this.splitterExtraMesh) this.splitterExtraMesh.visible = !isBike && Boolean(this.tuning.frontSplitter);
    if (this.diffuserExtraGroup) this.diffuserExtraGroup.visible = !isBike && Boolean(this.tuning.rearDiffuser);
    if (this.widebodyGroup) {
      this.widebodyGroup.visible = !isBike && Boolean(this.tuning.widebody);
    }
    if (this.hasGlbLoaded && !isBike) {
      const regEntry = resolveVehicleModelEntry(this.currentStyle);
      const wbScale = regEntry ? regEntry.hardpoints.widebodyScaleX : 1.055;
      this.glbGroup.scale.set(this.tuning.widebody ? wbScale : 1.0, 1.0, 1.0);
    }
    if (this.liveryStripesGroup) {
      // Flat primitive stripes clip curved GLB shells -> render only on procedural non-GLB bodies
      this.liveryStripesGroup.visible = !isBike && !this.hasGlbLoaded && Boolean(this.tuning.livery && this.tuning.livery !== 'none');
    }

    if (this.underglowMesh) {
      if (this.tuning.underglowHex) {
        this.underglowMat.color.set(this.tuning.underglowHex);
        this.underglowMesh.visible = true;
      } else {
        this.underglowMesh.visible = false;
      }
    }
  }

  public syncTransform(
    x: number,
    z: number,
    heading: number,
    resetVelocity = false,
    explicitGroundY?: number
  ) {
    const gy = typeof explicitGroundY === 'number' ? explicitGroundY : groundHeightAt(x, z, this.position.y);
    this.position.set(x, gy, z);
    this.heading = heading;
    this.phys = {
      ...this.phys,
      x,
      z,
      heading,
      vx: resetVelocity ? 0 : this.phys.vx,
      vz: resetVelocity ? 0 : this.phys.vz,
      yawRate: resetVelocity ? 0 : this.phys.yawRate,
      forwardSpeed: resetVelocity ? 0 : this.phys.forwardSpeed,
      lateralSpeed: resetVelocity ? 0 : this.phys.lateralSpeed,
      speed: resetVelocity ? 0 : this.phys.speed,
      isDrifting: resetVelocity ? false : this.phys.isDrifting,
    };
    if (resetVelocity) {
      this.speed = 0;
      this.lateralSpeed = 0;
      this.isDrifting = false;
      this.verticalVel = 0;
      this.isAirborne = false;
      this.landingHeave = 0;
    }
    this.group.position.set(this.position.x - this.renderOriginX, this.position.y, this.position.z - this.renderOriginZ);
    this.group.rotation.y = this.heading;
  }

  public separatePosition(x: number, z: number, explicitGroundY?: number) {
    const gy = typeof explicitGroundY === 'number' ? explicitGroundY : groundHeightAt(x, z, this.position.y);
    this.position.set(x, gy, z);
    this.phys = {
      ...this.phys,
      x,
      z,
    };
    this.group.position.set(this.position.x - this.renderOriginX, this.position.y, this.position.z - this.renderOriginZ);
  }

  public getVelocityXZ(): { vx: number; vz: number } {
    return { vx: this.phys.vx, vz: this.phys.vz };
  }

  public applyWallCollision(
    x: number,
    z: number,
    normalX: number,
    normalZ: number,
    explicitGroundY?: number,
    overrideVx?: number,
    overrideVz?: number
  ): { normalImpactSpeed: number } {
    const gy = typeof explicitGroundY === 'number' ? explicitGroundY : groundHeightAt(x, z, this.position.y);
    const nLen = Math.hypot(normalX, normalZ);
    const nx = nLen > 1e-5 ? normalX / nLen : 0;
    const nz = nLen > 1e-5 ? normalZ / nLen : 1;

    let vx = this.phys.vx;
    let vz = this.phys.vz;
    const dot = vx * nx + vz * nz;
    const normalImpactSpeed = dot < 0 ? -dot : 0;

    if (typeof overrideVx === 'number' && typeof overrideVz === 'number') {
      vx = overrideVx;
      vz = overrideVz;
    } else if (dot < 0) {
      const isHeavySlam = normalImpactSpeed >= 15.0;
      const isModerateBump = normalImpactSpeed >= 6.5;
      const restitution = isHeavySlam ? 1.12 : isModerateBump ? 1.05 : 1.01;
      const tangentKeep = isHeavySlam ? 0.86 : isModerateBump ? 0.93 : 0.975;
      const tx = -nz;
      const tz = nx;
      const tangentSpeed = vx * tx + vz * tz;
      const outNormalSpeed = normalImpactSpeed * (restitution - 1.0);
      const outTangentSpeed = tangentSpeed * tangentKeep;
      vx = nx * outNormalSpeed + tx * outTangentSpeed;
      vz = nz * outNormalSpeed + tz * outTangentSpeed;
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);
    const fwd = vx * fwdX + vz * fwdZ;
    const lat = vx * rightX + vz * rightZ;
    const spd = Math.hypot(vx, vz) * (fwd >= -0.2 ? 1 : -1);

    this.position.set(x, gy, z);
    this.phys = {
      ...this.phys,
      x,
      z,
      vx,
      vz,
      forwardSpeed: fwd,
      lateralSpeed: lat,
      speed: spd,
    };
    this.speed = spd;
    this.lateralSpeed = lat;
    this.group.position.set(this.position.x - this.renderOriginX, this.position.y, this.position.z - this.renderOriginZ);
    return { normalImpactSpeed };
  }

  public disposeBodyResources() {
    const preserve = new Set<THREE.Object3D>([this.fallbackGroup, this.glbGroup]);
    for (let i = this.chassisGroup.children.length - 1; i >= 0; i--) {
      const c = this.chassisGroup.children[i];
      if (!preserve.has(c)) this.chassisGroup.remove(c);
    }
    if (this.groundShadowMesh && this.groundShadowMesh.parent) {
      this.groundShadowMesh.parent.remove(this.groundShadowMesh);
    }
    if (this.underglowMesh && this.underglowMesh.parent) {
      this.underglowMesh.parent.remove(this.underglowMesh);
    }
    if (this.brakeGroundGlowMesh && this.brakeGroundGlowMesh.parent) {
      this.brakeGroundGlowMesh.parent.remove(this.brakeGroundGlowMesh);
    }
    if (this.exhaustGroundGlowMesh && this.exhaustGroundGlowMesh.parent) {
      this.exhaustGroundGlowMesh.parent.remove(this.exhaustGroundGlowMesh);
    }
    if (this.cockpitDashTex) {
      this.cockpitDashTex.dispose();
      this.cockpitDashTex = null;
    }
    this.cockpitDashCanvas = null;
    this.cockpitDashMesh = null;
    while (this.fallbackGroup.children.length > 0) {
      this.fallbackGroup.remove(this.fallbackGroup.children[0]);
    }
    while (this.glbGroup.children.length > 0) {
      this.glbGroup.remove(this.glbGroup.children[0]);
    }
    this.bodyOwnedGeos.forEach((g) => g.dispose());
    this.bodyOwnedGeos = [];
    this.bodyOwnedMats.forEach((m) => m.dispose());
    this.bodyOwnedMats = [];
    this.aoShadowMat = null;
  }

  public setAppearance(
    colorHex: string,
    bodyStyle: VehicleBodyStyle,
    topSpeed: number,
    tuning?: VehicleVisualTuning,
    modelId?: string
  ) {
    this.bodyMat.color.set(colorHex);
    this.maxTopSpeed = Number.isFinite(topSpeed) && topSpeed > 0 ? topSpeed : 48;
    if (tuning) {
      this.tuning = { ...tuning };
    }
    if (this.isElectric) {
      this.phys = {
        ...this.phys,
        gear: this.phys.gear === 0 ? 1 : this.phys.gear,
        engineOn: this.hasFuel && this.currentHealth > 0 && !this._hydrolocked ? true : this.phys.engineOn,
      };
    }
    const nextModelId = (modelId ?? this.currentModelId).toLowerCase();
    const modelChanged = modelId !== undefined && nextModelId !== this.currentModelId;
    this.currentModelId = nextModelId;
    if (bodyStyle !== this.currentStyle || modelChanged) {
      this.rebuildBody(bodyStyle);
    } else {
      this.applyTuningVisuals();
    }
  }

  private rebuildBody(style: VehicleBodyStyle) {
    this.currentStyle = style;
    this.disposeBodyResources();
    this.fallbackGroup.visible = true;
    this.glbWheels = [];
    this.glbFrontWheels = [];
    this.glbWheelFitments = [];
    this.glbLoadGen += 1;
    this.hasGlbLoaded = false;
    this.glbBounds = null;
    this.glbSteerPos = null;
    this.glbSteerWheelObj = null;
    this.glbSteerRestQuat = null;
    this.glbSteerAngle = 0;
    this.glbSeatMeshes = [];
    this.driverBodyMeshes = [];
    this.headlightSpotLights = [];
    this.headlightBeamMeshes = [];
    this.cabinDriverGroup = null;
    this.cabinSteerPivot = null;
    this.bikeRiderGroup = null;
    this.groundShadowMesh = null;
    this.nosFlames = [];
    this.frontWheelPivots = [];
    this.wheelCamberGroups = [];
    this.wheelSpinMeshes = [];
    this.driftGlowMeshes = [];
    this.engineSmokeMeshes = [];
    this.hazardMeshes = [];
    this.engineFireMesh = null;
    this.wheelFireMeshes = [];
    this.wheelSparkMeshes = [];
    this.aeroTrailMeshes = [];
    this.brakeGlowMeshes = [];
    this.brakeGlowMat = null;
    this.rolloverSparkMesh = null;
    this.spoilerDucktail = null;
    this.spoilerGt = null;
    this.spoilerSwan = null;
    this.spoilerChassis = null;
    this.widebodyGroup = null;
    this.hoodCarbonMesh = null;
    this.hoodScoopGroup = null;
    this.roofScoopMesh = null;
    this.splitterExtraMesh = null;
    this.diffuserExtraGroup = null;
    this.liveryStripesGroup = null;
    this.exhaustStockGroup = null;
    this.exhaustQuadGroup = null;
    this.exhaustSideGroup = null;
    this.underglowMesh = null;
    this.brakeGroundGlowMesh = null;
    this.brakeGroundGlowMat = null;
    this.exhaustGroundGlowMesh = null;
    this.exhaustGroundGlowMat = null;
    this.frontPlateMesh = null;
    this.rearPlateMesh = null;
    if (this.plateTex) {
      this.plateTex.dispose();
      this.plateTex = null;
    }

    const t = this.bodyTracker;
    const carbonMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.45 }));
    const interiorMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const seatAccentMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 }));
    const exhaustMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.18 }));
    const tiTipMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.9, roughness: 0.16 }));
    const tireMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 }));
    const nosMat = t.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 }));
    const smokeMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.44, depthWrite: false })
    );
    const damageSmokeMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.65, depthWrite: false })
    );
    const fireMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.86, depthWrite: false })
    );
    const softShadowTex = getSoftRadialShadowTexture();
    const shadowMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        map: softShadowTex ?? undefined,
        color: softShadowTex ? 0xffffff : 0x02050a,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      })
    );

    const isBike = style === 'bike';
    const isPickup = style === 'pickup';
    const isSuv = style === 'suv' || style === 'ev_suv' || isPickup;
    const isSuper = style === 'supercar' || style === 'coupe';

    // Grounded contact shadow & neon underglow anchored directly to this.group so they stay flush on asphalt
    const shadowPlane = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 1.25 : 2.9, isBike ? 2.6 : 5.45)),
      shadowMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.036, 0);
    shadowPlane.renderOrder = 2;
    this.group.add(shadowPlane);
    this.groundShadowMesh = shadowPlane;

    this.underglowMesh = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 0.85 : 2.1, isBike ? 2.0 : 4.2)),
      this.underglowMat
    );
    this.underglowMesh.rotation.x = -Math.PI / 2;
    this.underglowMesh.position.set(0, 0.048, 0);
    this.underglowMesh.visible = false;
    this.group.add(this.underglowMesh);

    // Asphalt-projected rear brake light & exhaust afterburner glow pools (adds dramatic AAA night & braking realism!)
    const softPoolTex = createSoftUnderglowTexture();
    this.brakeGroundGlowMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        map: softPoolTex,
        color: 0xff1e2d,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.brakeGroundGlowMesh = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 1.4 : 2.9, isBike ? 1.8 : 2.6)),
      this.brakeGroundGlowMat
    );
    this.brakeGroundGlowMesh.rotation.x = -Math.PI / 2;
    this.brakeGroundGlowMesh.position.set(0, 0.052, isBike ? -1.45 : -2.85);
    this.brakeGroundGlowMesh.visible = false;
    this.group.add(this.brakeGroundGlowMesh);

    this.exhaustGroundGlowMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        map: softPoolTex,
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.exhaustGroundGlowMesh = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 1.1 : 2.2, isBike ? 1.6 : 2.4)),
      this.exhaustGroundGlowMat
    );
    this.exhaustGroundGlowMesh.rotation.x = -Math.PI / 2;
    this.exhaustGroundGlowMesh.position.set(0, 0.056, isBike ? -1.4 : -3.0);
    this.exhaustGroundGlowMesh.visible = false;
    this.group.add(this.exhaustGroundGlowMesh);

    // Live 3D Cockpit Digital Instrument Cluster (RPM bar, KM/H, Gear, Boost/EV kW, G-force dot)
    if (!isBike) {
      const dashCanvas = document.createElement('canvas');
      dashCanvas.width = 256;
      dashCanvas.height = 128;
      this.cockpitDashCanvas = dashCanvas;
      const dashTex = new THREE.CanvasTexture(dashCanvas);
      dashTex.colorSpace = THREE.SRGBColorSpace;
      this.cockpitDashTex = dashTex;
      const dashMat = t.trackMat(
        new THREE.MeshBasicMaterial({
          map: dashTex,
          toneMapped: false,
        })
      );
      const dashBezelMat = t.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4, metalness: 0.55 })
      );
      const dashPanel = new THREE.Mesh(t.trackGeo(new THREE.PlaneGeometry(0.25, 0.112)), dashMat);
      const dashHousing = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.27, 0.13, 0.018)), dashBezelMat);
      dashHousing.position.set(0, 0, -0.011);
      dashPanel.add(dashHousing);
      dashPanel.rotation.y = Math.PI;
      dashPanel.rotation.x = -0.14;
      dashPanel.position.set(-0.34, isSuv ? 1.13 : 0.95, 0.58);
      dashPanel.visible = this.isCockpitView;
      this.chassisGroup.add(dashPanel);
      this.cockpitDashMesh = dashPanel;
      this.redrawCockpitCluster(true);
    }

    if (isBike) {
      const goldForkMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.2 }));
      const redSpringMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 }));
      const skinBikeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.6 }));

      // Twin-spar frame, V-engine block, belly pan & sculpted tank
      const frame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.42, 0.36, 1.55)), carbonMat);
      frame.position.set(0, 0.54, 0.02);
      const engineBlk = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.38, 0.34, 0.56)), exhaustMat);
      engineBlk.position.set(0, 0.4, 0.14);
      const bellyPan = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.44, 0.16, 0.92)), this.bodyMat);
      bellyPan.position.set(0, 0.24, 0.18);
      const tank = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 12)), this.bodyMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, 0.84, 0.22);
      const fairing = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.52, 0.38, 0.74)), this.bodyMat);
      fairing.position.set(0, 0.76, 0.62);
      fairing.rotation.x = 0.32;
      const windshield = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.42, 0.28, 0.34)), this.glassMat);
      windshield.position.set(0, 0.99, 0.68);
      windshield.rotation.x = -0.54;
      const seat = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.34, 0.11, 0.66)), carbonMat);
      seat.position.set(0, 0.79, -0.26);
      const tailCowl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.32, 0.2, 0.65)), this.bodyMat);
      tailCowl.position.set(0, 0.86, -0.68);
      tailCowl.rotation.x = -0.22;
      const swingarm = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.34, 0.1, 0.72)), exhaustMat);
      swingarm.position.set(0, 0.37, -0.5);
      const shock = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 8)), redSpringMat);
      shock.position.set(0, 0.54, -0.34);
      shock.rotation.x = 0.55;
      const hl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.3, 0.12, 0.08)), this.headLightMat);
      hl.position.set(0, 0.73, 1.0);
      const tl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.08)), this.tailLightMat);
      tl.position.set(0, 0.88, -1.0);

      // Dual Titanium Exhaust Mufflers
      for (const ex of [-0.22, 0.22]) {
        const pipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.055, 0.068, 0.78, 10)), exhaustMat);
        pipe.rotation.x = Math.PI / 2 - 0.18;
        pipe.position.set(ex, 0.38, -0.58);
        const tip = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 10)), tiTipMat);
        tip.rotation.x = Math.PI / 2 - 0.18;
        tip.position.set(ex, 0.45, -0.95);
        this.chassisGroup.add(pipe, tip);
      }

      this.chassisGroup.add(frame, engineBlk, bellyPan, tank, fairing, windshield, seat, tailCowl, swingarm, shock, hl, tl);

      const flame = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry(0.11, 0.85, 10)), nosMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0.22, 0.44, -1.35);
      flame.visible = false;
      this.chassisGroup.add(flame);
      this.nosFlames.push(flame);

      const tireGeo = t.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.17, 20));
      tireGeo.rotateZ(Math.PI / 2);
      const treadTorGeo = t.trackGeo(new THREE.TorusGeometry(0.285, 0.068, 10, 22));
      treadTorGeo.rotateY(Math.PI / 2);
      const rimGeo = t.trackGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.15, 16));
      rimGeo.rotateZ(Math.PI / 2);
      const discGeo = t.trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.032, 16));
      discGeo.rotateZ(Math.PI / 2);
      const spokeGeo = t.trackGeo(new THREE.BoxGeometry(0.15, 0.44, 0.032));

      // Steerable Front Fork + Brembo Calipers + Front Fender + Clip-on Handlebars + Mirrors + Front Wheel
      const steerAssembly = new THREE.Group();
      steerAssembly.position.set(0, 0, 0.56);
      const tripleClamp = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.32, 0.055, 0.14)), carbonMat);
      tripleClamp.position.set(0, 0.91, 0.04);
      const frontFender = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.19, 14, 1, false, -0.7, 1.4)), this.bodyMat);
      frontFender.rotation.z = Math.PI / 2;
      frontFender.position.set(0, 0.36, 0.26);
      steerAssembly.add(tripleClamp, frontFender);
      for (const fx of [-0.125, 0.125]) {
        const fork = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.03, 0.026, 0.68, 10)), goldForkMat);
        fork.position.set(fx, 0.64, 0.12);
        fork.rotation.x = -0.36;
        const bar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.25, 8)), carbonMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(fx * 1.95, 0.94, -0.02);
        const grip = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 8)), tireMat);
        grip.rotation.z = Math.PI / 2;
        grip.position.set(fx * 2.55, 0.94, -0.02);
        const mirror = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.12, 0.06, 0.08)), carbonMat);
        mirror.position.set(fx * 2.5, 1.01, 0.05);
        const caliper = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.05, 0.11, 0.09)), this.caliperMat);
        caliper.position.set(fx * 0.72, 0.38, 0.14);
        steerAssembly.add(fork, bar, grip, mirror, caliper);
      }
      const frontHubPivot = new THREE.Group();
      frontHubPivot.position.set(0, 0.34, 0.26);
      const frontRoll = new THREE.Group();
      const frontDiscL = new THREE.Mesh(discGeo, exhaustMat);
      frontDiscL.position.x = 0.082;
      const frontDiscR = new THREE.Mesh(discGeo, exhaustMat);
      frontDiscR.position.x = -0.082;
      frontRoll.add(new THREE.Mesh(treadTorGeo, tireMat), new THREE.Mesh(rimGeo, this.rimMat), frontDiscL, frontDiscR);
      for (let sp = 0; sp < 3; sp++) {
        const s = new THREE.Mesh(spokeGeo, this.rimMat);
        s.rotation.x = (sp * Math.PI) / 3;
        frontRoll.add(s);
      }
      frontHubPivot.add(frontRoll);
      steerAssembly.add(frontHubPivot);
      this.chassisGroup.add(steerAssembly);
      this.wheelSpinMeshes.push(frontRoll);
      this.frontWheelPivots.push(steerAssembly);

      const rearPivot = new THREE.Group();
      rearPivot.position.set(0, 0.34, -0.82);
      const rearRoll = new THREE.Group();
      const rearDisc = new THREE.Mesh(discGeo, exhaustMat);
      rearDisc.position.x = -0.09;
      rearRoll.add(new THREE.Mesh(treadTorGeo, tireMat), new THREE.Mesh(rimGeo, this.rimMat), rearDisc);
      for (let sp = 0; sp < 3; sp++) {
        const s = new THREE.Mesh(spokeGeo, this.rimMat);
        s.rotation.x = (sp * Math.PI) / 3;
        rearRoll.add(s);
      }
      rearPivot.add(rearRoll);
      const rearHugger = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 12, 1, false, -0.55, 1.1)), carbonMat);
      rearHugger.rotation.z = Math.PI / 2;
      rearHugger.position.set(0, 0.04, 0.04);
      const rearCal = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.05, 0.1, 0.08)), this.caliperMat);
      rearCal.position.set(-0.09, 0.08, 0.12);
      rearPivot.add(rearHugger, rearCal);
      this.chassisGroup.add(rearPivot);
      this.wheelSpinMeshes.push(rearRoll);

      // Articulated Superbike Rider crouching forward over tank & gripping bars!
      const rider = new THREE.Group();
      const riderTorso = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.48, 0.22)), carbonMat);
      riderTorso.position.set(0, 1.04, -0.14);
      riderTorso.rotation.x = 0.62;
      const riderHelm = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.16, 12, 10)), this.bodyMat);
      riderHelm.position.set(0, 1.32, 0.14);
      const riderVisor = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.14)), this.glassMat);
      riderVisor.position.set(0, 1.31, 0.24);
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.05, 0.042, 0.46, 8)), carbonMat);
        arm.position.set(sx * 0.22, 1.04, 0.22);
        arm.rotation.x = 1.08;
        const glove = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.048, 8, 6)), skinBikeMat);
        glove.position.set(sx * 0.25, 0.94, 0.46);
        const leg = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.075, 0.058, 0.48, 8)), interiorMat);
        leg.position.set(sx * 0.21, 0.64, -0.26);
        leg.rotation.x = -0.78;
        const boot = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.22)), carbonMat);
        boot.position.set(sx * 0.22, 0.42, -0.44);
        rider.add(arm, glove, leg, boot);
      }
      rider.add(riderTorso, riderHelm, riderVisor);
      this.chassisGroup.add(rider);
      this.bikeRiderGroup = rider;

      this.applyTuningVisuals();
      return;
    }

    const width = isSuv ? 2.08 : 1.98;
    const cabinWidth = width - 0.42;

    if (isPickup) {
      // Sculpted Crew-Cab Pickup Truck with genuine recessed open Cargo Bed, Tailgate & Rollbar!
      const frontChassis = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.06, 0.56, 2.6)), this.bodyMat);
      frontChassis.position.set(0, 0.68, 0.96);
      const hoodSlant = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.14, 0.14, 1.25)), this.bodyMat);
      hoodSlant.position.set(0, 0.96, 1.56);
      hoodSlant.rotation.x = 0.08;
      const crewCab = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(cabinWidth, 0.72, 1.48)), this.bodyMat);
      crewCab.position.set(0, 1.32, 0.26);
      const windGlass = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(cabinWidth - 0.08, 0.54, 0.1)), this.glassMat);
      windGlass.position.set(0, 1.28, 1.0);
      windGlass.rotation.x = -0.42;
      const sideGlass = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(cabinWidth + 0.04, 0.46, 1.24)), this.glassMat);
      sideGlass.position.set(0, 1.3, 0.26);

      // Recessed Cargo Bed Floor + Bed Side Walls + Tailgate + Chrome Sports Rollbar + Side Foot Steps
      const bedFloor = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.18, 0.22, 1.88)), carbonMat);
      bedFloor.position.set(0, 0.52, -1.3);
      for (const bx of [-(width / 2 - 0.1), width / 2 - 0.1]) {
        const bedSide = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.16, 0.52, 1.92)), this.bodyMat);
        bedSide.position.set(bx, 0.78, -1.3);
        const rail = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.06, 1.94)), carbonMat);
        rail.position.set(bx, 1.05, -1.3);
        const step = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.18, 0.07, 1.75)), exhaustMat);
        step.position.set(Math.sign(bx) * (width / 2 + 0.06), 0.3, 0.22);
        const rollPost = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8)), exhaustMat);
        rollPost.position.set(Math.sign(bx) * (width / 2 - 0.22), 1.35, -0.58);
        const rollBrace = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 8)), exhaustMat);
        rollBrace.position.set(Math.sign(bx) * (width / 2 - 0.22), 1.24, -1.02);
        rollBrace.rotation.x = 0.65;
        this.fallbackGroup.add(bedSide, rail, step, rollPost, rollBrace);
      }
      const rollTopBar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.045, 0.045, width - 0.38, 8)), exhaustMat);
      rollTopBar.rotation.z = Math.PI / 2;
      rollTopBar.position.set(0, 1.69, -0.58);
      const tailgate = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.08, 0.52, 0.14)), this.bodyMat);
      tailgate.position.set(0, 0.78, -2.22);
      const rearBumper = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.06, 0.18, 0.18)), carbonMat);
      rearBumper.position.set(0, 0.42, -2.32);
      this.fallbackGroup.add(frontChassis, hoodSlant, crewCab, windGlass, sideGlass, bedFloor, rollTopBar, tailgate, rearBumper);
    } else {
      // 1. Sculpted Clearcoat Lower Chassis (inside fallbackGroup until real GLB finishes loading)
      const profileShape = buildSculptedCarProfile(style);
      const extrudeGeo = t.trackGeo(
        new THREE.ExtrudeGeometry(profileShape, {
          depth: width - 0.14,
          bevelEnabled: true,
          bevelThickness: 0.08,
          bevelSize: 0.06,
          bevelSegments: 3,
          curveSegments: 12,
        })
      );
      extrudeGeo.translate(0, 0, -(width - 0.14) / 2);
      extrudeGeo.rotateY(-Math.PI / 2);
      this.fallbackGroup.add(new THREE.Mesh(extrudeGeo, this.bodyMat));

      // 1b. Semi-Transparent Tinted Glass Canopy
      const cabinShape = buildSculptedCabinProfile(style);
      const cabinGeo = t.trackGeo(
        new THREE.ExtrudeGeometry(cabinShape, {
          depth: cabinWidth,
          bevelEnabled: true,
          bevelThickness: 0.06,
          bevelSize: 0.04,
          bevelSegments: 2,
          curveSegments: 10,
        })
      );
      cabinGeo.translate(0, 0, -cabinWidth / 2);
      cabinGeo.rotateY(-Math.PI / 2);
      this.fallbackGroup.add(new THREE.Mesh(cabinGeo, this.glassMat));
    }

    // Visible Interior Cockpit (Dashboard, Bucket Seats, Animated Steering Wheel & Driver Silhouette)
    const dash = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(cabinWidth - 0.16, 0.22, 0.35)), interiorMat);
    dash.position.set(0, isPickup ? 0.98 : 0.88, isPickup ? 0.72 : 0.52);
    this.fallbackGroup.add(dash);
    for (const sx of [-0.34, 0.34]) {
      const seatBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.08)), seatAccentMat);
      seatBack.position.set(sx, isPickup ? 1.0 : 0.9, isPickup ? -0.02 : -0.24);
      seatBack.rotation.x = -0.18;
      this.fallbackGroup.add(seatBack);
    }

    // Articulated Cabin Driver (head, torso, arms reaching steering wheel) + Turning Wheel inside chassisGroup
    const driverGroup = new THREE.Group();
    const skinMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.6 }));
    const jacketMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }));
    const driverX = -0.34; // Authentic Thailand RHD right-side driver seat (-X when forward = +Z)
    const driverZOff = isPickup ? 0.2 : 0;
    const driverYOff = isPickup ? 0.1 : 0;
    const dTorso = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.22)), jacketMat);
    dTorso.position.set(driverX, 0.88 + driverYOff, -0.14 + driverZOff);
    dTorso.rotation.x = -0.14;
    const dHead = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.135, 12, 10)), skinMat);
    dHead.position.set(driverX, 1.18 + driverYOff, -0.16 + driverZOff);
    const dHair = new THREE.Mesh(
      t.trackGeo(new THREE.SphereGeometry(0.142, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      carbonMat
    );
    dHair.position.set(driverX, 1.2 + driverYOff, -0.17 + driverZOff);
    const dShades = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.22, 0.055, 0.05)), carbonMat);
    dShades.position.set(driverX, 1.19 + driverYOff, -0.04 + driverZOff);
    const dNose = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.026, 0.042, 0.03)), skinMat);
    dNose.position.set(driverX, 1.155 + driverYOff, -0.025 + driverZOff);
    const armGeo = t.trackGeo(new THREE.CylinderGeometry(0.048, 0.04, 0.44, 8));
    for (const ax of [-0.17, 0.17]) {
      const arm = new THREE.Mesh(armGeo, jacketMat);
      arm.position.set(driverX + ax, 0.96 + driverYOff, 0.06 + driverZOff);
      arm.rotation.x = 1.38;
      arm.rotation.z = ax < 0 ? -0.14 : 0.14;
      driverGroup.add(arm);
      this.driverBodyMeshes.push(arm);
    }
    const steerPivot = new THREE.Group();
    steerPivot.position.set(driverX, 0.96 + driverYOff, 0.28 + driverZOff);
    steerPivot.rotation.x = 0.28;
    const wheelRing = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(0.145, 0.025, 8, 16)), carbonMat);
    const spokeBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.26, 0.03, 0.02)), seatAccentMat);
    const handGeo = t.trackGeo(new THREE.SphereGeometry(0.048, 8, 6));
    const handL = new THREE.Mesh(handGeo, skinMat);
    handL.position.set(-0.14, 0, 0);
    const handR = new THREE.Mesh(handGeo, skinMat);
    handR.position.set(0.14, 0, 0);
    steerPivot.add(wheelRing, spokeBar, handL, handR);
    driverGroup.add(dTorso, dHead, dHair, dShades, dNose, steerPivot);
    this.driverBodyMeshes.push(dTorso, dHead, dHair, dShades, dNose);
    this.chassisGroup.add(driverGroup);
    this.cabinDriverGroup = driverGroup;
    this.cabinSteerPivot = steerPivot;

    // Painted sleek roof cap
    const roofY = isPickup ? 1.68 : isSuv ? 1.64 : isSuper ? 1.24 : 1.37;
    const roofCap = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(cabinWidth - 0.04, 0.07, isPickup ? 1.42 : isSuv ? 2.15 : isSuper ? 1.15 : 1.45)),
      this.bodyMat
    );
    roofCap.position.set(0, roofY, isPickup ? 0.26 : isSuv ? -0.35 : -0.25);
    this.fallbackGroup.add(roofCap);

    // Optional Contoured Roof Scoop (Extruded tapered aerodynamic intake profile)
    const scoopProfile = new THREE.Shape();
    scoopProfile.moveTo(-0.28, 0);
    scoopProfile.lineTo(0.24, 0);
    scoopProfile.lineTo(0.22, 0.085);
    scoopProfile.quadraticCurveTo(0.02, 0.11, -0.28, 0.015);
    scoopProfile.closePath();
    const scoopGeo = t.trackGeo(
      new THREE.ExtrudeGeometry(scoopProfile, {
        depth: 0.3,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.015,
        bevelSegments: 2,
      })
    );
    scoopGeo.center();
    scoopGeo.rotateY(Math.PI / 2);
    this.roofScoopMesh = new THREE.Mesh(scoopGeo, carbonMat);
    this.roofScoopMesh.position.set(0, roofY + 0.05, -0.15);
    this.roofScoopMesh.visible = false;
    this.chassisGroup.add(this.roofScoopMesh);

    // Optional Hood Carbon Insert (procedural non-GLB bodies) & Low-Profile Contoured Hood Louver Vents
    this.hoodCarbonMesh = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.56, 0.035, 1.12)), carbonMat);
    this.hoodCarbonMesh.position.set(0, isSuv ? 1.02 : 0.82, 1.46);
    this.hoodCarbonMesh.rotation.x = 0.08;
    this.hoodCarbonMesh.visible = false;
    this.chassisGroup.add(this.hoodCarbonMesh);

    // Flush angled aerodynamic hood extraction louvers (replaces protruding bricks!)
    const louverShape = new THREE.Shape();
    louverShape.moveTo(-0.22, 0);
    louverShape.lineTo(0.22, 0);
    louverShape.lineTo(0.18, 0.026);
    louverShape.lineTo(-0.14, 0.012);
    louverShape.closePath();
    const louverGeo = t.trackGeo(
      new THREE.ExtrudeGeometry(louverShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      })
    );
    louverGeo.center();
    louverGeo.rotateY(Math.PI / 2);

    this.hoodScoopGroup = new THREE.Group();
    for (const sx of [-0.28, 0.28]) {
      const vent = new THREE.Mesh(louverGeo, carbonMat);
      vent.position.set(sx, 0, 0);
      this.hoodScoopGroup.add(vent);
    }
    this.hoodScoopGroup.position.set(0, isSuv ? 1.04 : 0.84, 1.38);
    this.hoodScoopGroup.rotation.x = 0.14;
    this.hoodScoopGroup.visible = false;
    this.chassisGroup.add(this.hoodScoopGroup);

    // Optional Racing Livery Stripes (procedural fallback bodies)
    this.liveryStripesGroup = new THREE.Group();
    const stripeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.3 }));
    for (const sx of [-0.18, 0.18]) {
      const hoodStripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.025, 1.2)), stripeMat);
      hoodStripe.position.set(sx, isSuv ? 1.03 : 0.82, 1.48);
      hoodStripe.rotation.x = 0.08;
      const roofStripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.025, 1.1)), stripeMat);
      roofStripe.position.set(sx, roofY + 0.045, -0.25);
      this.liveryStripesGroup.add(hoodStripe, roofStripe);
    }
    this.liveryStripesGroup.visible = false;
    this.chassisGroup.add(this.liveryStripesGroup);

    // Front Grille + Base Splitter + Sculpted Front Splitter Aero Lip
    const frontGrille = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width * 0.62, 0.24, 0.08)), carbonMat);
    frontGrille.position.set(0, 0.42, 2.28);
    this.fallbackGroup.add(frontGrille);

    const splitter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.1, 0.1, 4.58)), carbonMat);
    splitter.position.set(0, 0.22, 0);
    this.fallbackGroup.add(splitter);

    const splitShape = new THREE.Shape();
    const sw = width * 0.52;
    splitShape.moveTo(-sw, -0.12);
    splitShape.lineTo(sw, -0.12);
    splitShape.quadraticCurveTo(sw * 0.86, 0.14, 0, 0.19);
    splitShape.quadraticCurveTo(-sw * 0.86, 0.14, -sw, -0.12);
    const splitGeo = t.trackGeo(
      new THREE.ExtrudeGeometry(splitShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      })
    );
    splitGeo.rotateX(Math.PI / 2);
    splitGeo.center();
    this.splitterExtraMesh = new THREE.Mesh(splitGeo, carbonMat);
    this.splitterExtraMesh.position.set(0, 0.14, 2.22);
    this.splitterExtraMesh.visible = false;
    this.chassisGroup.add(this.splitterExtraMesh);

    const diffuser = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.06, 0.26, 0.22)), carbonMat);
    diffuser.position.set(0, 0.34, -2.24);
    this.fallbackGroup.add(diffuser);

    this.diffuserExtraGroup = new THREE.Group();
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.16, 0);
    finShape.lineTo(0.12, 0.11);
    finShape.lineTo(0, 0.08);
    finShape.closePath();
    const finGeo = t.trackGeo(new THREE.ExtrudeGeometry(finShape, { depth: 0.024, bevelEnabled: false }));
    finGeo.center();
    finGeo.rotateY(Math.PI / 2);
    for (const fx of [-0.52, -0.26, 0, 0.26, 0.52]) {
      const fin = new THREE.Mesh(finGeo, carbonMat);
      fin.position.set(fx, 0.2, -2.18);
      this.diffuserExtraGroup.add(fin);
    }
    this.diffuserExtraGroup.visible = false;
    this.chassisGroup.add(this.diffuserExtraGroup);

    // Rear fascia & Thai Gold/White license plate
    const rearFascia = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.12, 0.26, 0.08)), carbonMat);
    rearFascia.position.set(0, 0.64, -2.26);
    const plateMat = t.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const plate = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.05)), plateMat);
    plate.position.set(0, 0.48, -2.31);
    this.fallbackGroup.add(rearFascia, plate);

    // Aerodynamic Side Mirrors
    for (const sx of [-1, 1]) {
      const mirror = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.15)), this.bodyMat);
      mirror.position.set(sx * (width / 2 + 0.07), isSuv ? 1.12 : 0.9, 0.58);
      this.fallbackGroup.add(mirror);
    }

    // Widebody Sleek Carbon Side-Skirt Aero Blades (contoured flush under rockers)
    this.widebodyGroup = new THREE.Group();
    const skirtGeo = t.trackGeo(new THREE.BoxGeometry(0.1, 0.04, 2.18));
    const canardGeo = t.trackGeo(new THREE.BoxGeometry(0.08, 0.1, 0.26));
    for (const side of [-1, 1] as const) {
      const skirt = new THREE.Mesh(skirtGeo, carbonMat);
      skirt.position.set(side * (width / 2 + 0.02), 0.14, 0);
      const rearWinglet = new THREE.Mesh(canardGeo, carbonMat);
      rearWinglet.position.set(side * (width / 2 + 0.05), 0.19, -0.96);
      const frontWinglet = new THREE.Mesh(canardGeo, carbonMat);
      frontWinglet.position.set(side * (width / 2 + 0.05), 0.19, 0.96);
      this.widebodyGroup.add(skirt, rearWinglet, frontWinglet);
    }
    this.chassisGroup.add(this.widebodyGroup);

    // 4 Sculpted Contoured Airfoil Spoiler Assemblies (built around local (0,0,0) deck anchor so hardpoints seat them flush!)
    const makeAirfoilBlade = (span: number, chord: number, thickness: number): THREE.BufferGeometry => {
      const foil = new THREE.Shape();
      foil.moveTo(-chord * 0.5, 0.0);
      foil.quadraticCurveTo(0, -thickness * 0.75, chord * 0.5, thickness * 0.18);
      foil.quadraticCurveTo(0, thickness * 0.52, -chord * 0.5, 0.0);
      const geo = t.trackGeo(
        new THREE.ExtrudeGeometry(foil, {
          depth: span,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.008,
          bevelSegments: 2,
        })
      );
      geo.center();
      geo.rotateY(Math.PI / 2);
      return geo;
    };

    const makeEndplate = (h: number, len: number): THREE.BufferGeometry => {
      const ep = new THREE.Shape();
      ep.moveTo(-len * 0.5, -h * 0.45);
      ep.lineTo(len * 0.45, -h * 0.35);
      ep.lineTo(len * 0.5, h * 0.5);
      ep.lineTo(-len * 0.35, h * 0.42);
      ep.closePath();
      const geo = t.trackGeo(new THREE.ExtrudeGeometry(ep, { depth: 0.018, bevelEnabled: false }));
      geo.center();
      geo.rotateY(Math.PI / 2);
      return geo;
    };

    const makeCurvedPylon = (height: number, sweepBack: number): THREE.BufferGeometry => {
      const p = new THREE.Shape();
      p.moveTo(-0.04, 0);
      p.lineTo(0.05, 0);
      p.quadraticCurveTo(0.05 - sweepBack * 0.4, height * 0.55, 0.02 - sweepBack, height);
      p.lineTo(-0.05 - sweepBack, height);
      p.quadraticCurveTo(-0.03 - sweepBack * 0.45, height * 0.5, -0.04, 0);
      p.closePath();
      const geo = t.trackGeo(new THREE.ExtrudeGeometry(p, { depth: 0.026, bevelEnabled: false }));
      geo.translate(0, 0, -0.013);
      geo.rotateY(Math.PI / 2);
      return geo;
    };

    const baseDeckY = isSuv ? 1.5 : isSuper ? 0.9 : 1.0;
    const baseDeckZ = -1.96;

    // 1) Ducktail Lip (flush contoured lip hugging trunk deck)
    this.spoilerDucktail = new THREE.Group();
    const duckBlade = new THREE.Mesh(makeAirfoilBlade(width * 0.78, 0.16, 0.055), carbonMat);
    duckBlade.position.set(0, 0.035, -0.02);
    duckBlade.rotation.x = 0.46;
    this.spoilerDucktail.add(duckBlade);
    this.spoilerDucktail.position.set(0, baseDeckY, baseDeckZ);
    this.chassisGroup.add(this.spoilerDucktail);

    // 2) GT Carbon Wing (low-drag contoured airfoil + sculpted endplates + swept pylons)
    this.spoilerGt = new THREE.Group();
    const gtSpan = width * 0.86;
    const gtBlade = new THREE.Mesh(makeAirfoilBlade(gtSpan, 0.22, 0.042), carbonMat);
    gtBlade.position.set(0, 0.19, -0.04);
    gtBlade.rotation.x = -0.1;
    this.spoilerGt.add(gtBlade);
    const gtEndGeo = makeEndplate(0.11, 0.25);
    const gtPylonGeo = makeCurvedPylon(0.2, 0.04);
    for (const side of [-1, 1] as const) {
      const ep = new THREE.Mesh(gtEndGeo, carbonMat);
      ep.position.set(side * (gtSpan * 0.5 + 0.008), 0.19, -0.04);
      const pylon = new THREE.Mesh(gtPylonGeo, carbonMat);
      pylon.position.set(side * (gtSpan * 0.27), -0.01, 0.01);
      this.spoilerGt.add(ep, pylon);
    }
    this.spoilerGt.position.set(0, baseDeckY, baseDeckZ);
    this.chassisGroup.add(this.spoilerGt);

    // 3) Swan-Neck Motorsport Wing (top-mounted curved pylons + wider sculpted airfoil)
    this.spoilerSwan = new THREE.Group();
    const swanSpan = width * 0.9;
    const swanBlade = new THREE.Mesh(makeAirfoilBlade(swanSpan, 0.24, 0.046), carbonMat);
    swanBlade.position.set(0, 0.25, -0.06);
    swanBlade.rotation.x = -0.12;
    this.spoilerSwan.add(swanBlade);
    const swanEndGeo = makeEndplate(0.13, 0.27);
    const swanPylonGeo = makeCurvedPylon(0.27, 0.06);
    for (const side of [-1, 1] as const) {
      const ep = new THREE.Mesh(swanEndGeo, carbonMat);
      ep.position.set(side * (swanSpan * 0.5 + 0.008), 0.25, -0.06);
      const pylon = new THREE.Mesh(swanPylonGeo, carbonMat);
      pylon.position.set(side * (swanSpan * 0.25), -0.01, 0.02);
      this.spoilerSwan.add(ep, pylon);
    }
    this.spoilerSwan.position.set(0, baseDeckY, baseDeckZ);
    this.chassisGroup.add(this.spoilerSwan);

    // 4) Chassis-Mount Time Attack Wing (only enabled on supported sedan/SUV bodies via registry!)
    this.spoilerChassis = new THREE.Group();
    const chSpan = width * 0.92;
    const chBlade = new THREE.Mesh(makeAirfoilBlade(chSpan, 0.26, 0.048), carbonMat);
    chBlade.position.set(0, 0.3, -0.1);
    chBlade.rotation.x = -0.14;
    this.spoilerChassis.add(chBlade);
    const chEndGeo = makeEndplate(0.14, 0.29);
    const chPylonGeo = makeCurvedPylon(0.56, 0.07);
    for (const side of [-1, 1] as const) {
      const ep = new THREE.Mesh(chEndGeo, carbonMat);
      ep.position.set(side * (chSpan * 0.5 + 0.008), 0.3, -0.1);
      const mount = new THREE.Mesh(chPylonGeo, carbonMat);
      mount.position.set(side * (chSpan * 0.24), -0.26, -0.03);
      this.spoilerChassis.add(ep, mount);
    }
    this.spoilerChassis.position.set(0, baseDeckY, baseDeckZ);
    this.chassisGroup.add(this.spoilerChassis);

    // 5) High-Speed Wingtip Aerodynamic Condensation Vortex Trails (visible > 160 km/h with real downforce)
    const aeroTrailGeo = t.trackGeo(new THREE.PlaneGeometry(0.09, 2.4));
    aeroTrailGeo.rotateX(-Math.PI * 0.5);
    const aeroTrailMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    for (const side of [-1, 1] as const) {
      const ribbon = new THREE.Mesh(aeroTrailGeo, aeroTrailMat);
      ribbon.position.set(side * (width * 0.44), baseDeckY + 0.24, baseDeckZ - 1.3);
      ribbon.visible = false;
      this.chassisGroup.add(ribbon);
      this.aeroTrailMeshes.push(ribbon);
    }

    // 6) Red-Hot Glowing Brake Rotor Rings (attached to wheel hubs; glow cherry-orange when brakeTempC > 360°C!)
    const brakeGlowGeo = t.trackGeo(new THREE.RingGeometry(0.14, 0.27, 16));
    brakeGlowGeo.rotateY(Math.PI * 0.5);
    this.brakeGlowMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff4500,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    for (const cg of this.wheelCamberGroups) {
      const glow = new THREE.Mesh(brakeGlowGeo, this.brakeGlowMat);
      glow.position.set(cg.side * 0.08, 0, 0);
      glow.visible = false;
      cg.group.add(glow);
      this.brakeGlowMeshes.push(glow);
    }

    // 7) Roof/Side Rollover Asphalt Scrape Sparks (visible while vehicle slides flipped/on side)
    const rollSparkGeo = t.trackGeo(new THREE.ConeGeometry(0.24, 1.45, 5));
    rollSparkGeo.rotateX(Math.PI * 0.5);
    const rollSparkMat = t.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rolloverSparkMesh = new THREE.Mesh(rollSparkGeo, rollSparkMat);
    this.rolloverSparkMesh.position.set(0, 0.25, -0.4);
    this.rolloverSparkMesh.visible = false;
    this.group.add(this.rolloverSparkMesh);

    // Headlights + Physical Candela SpotLights (castShadow = false) + Feathered Ground Cones
    const softBeamTex = createSoftHeadlightBeamTexture();
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.1)), this.headLightMat);
      hl.position.set(sx, 0.56, 2.3);
      this.fallbackGroup.add(hl);

      if (!this.isMobile) {
        const spot = new THREE.SpotLight(
          this.tuning.headlightHex ? new THREE.Color(this.tuning.headlightHex) : 0xe0f2fe,
          this._headlightsOn ? 36 : 0,
          46,
          0.52,
          0.85,
          1.8
        );
        spot.castShadow = false;
        spot.position.set(sx, 0.62, 2.26);
        spot.target.position.set(sx, 0.14, 20.0);
        this.chassisGroup.add(spot, spot.target);
        this.headlightSpotLights.push(spot);
      }

      // Smooth radially feathered additive headlight illumination cone on asphalt
      const beamMat = t.trackMat(
        new THREE.MeshBasicMaterial({
          map: softBeamTex,
          color: this.tuning.headlightHex ? new THREE.Color(this.tuning.headlightHex) : 0xe0f2fe,
          transparent: true,
          opacity: 0.11,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beamGeo = t.trackGeo(new THREE.PlaneGeometry(2.6, 13.5));
      beamGeo.rotateX(-Math.PI / 2);
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(sx * 1.12, 0.075, 9.1);
      beamMesh.visible = this._headlightsOn;
      this.chassisGroup.add(beamMesh);
      this.headlightBeamMeshes.push(beamMesh);

      const blinkerMat = sx > 0 ? this.leftBlinkerMat : this.rightBlinkerMat;
      const hzF = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.12)), blinkerMat);
      hzF.position.set(sx * 1.28, 0.55, 2.26);
      const hzR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.12)), blinkerMat);
      hzR.position.set(sx * 1.26, 0.65, -2.32);
      this.fallbackGroup.add(hzF, hzR);
      this.hazardMeshes.push(hzF, hzR);
    }
    const tailBar = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.22, 0.075, 0.06)), this.tailLightMat);
    tailBar.position.set(0, 0.66, -2.32);
    this.fallbackGroup.add(tailBar);
    for (const sx of [-0.74, -0.48, 0.48, 0.74]) {
      const tl = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 12)), this.tailLightMat);
      tl.rotation.x = Math.PI / 2;
      tl.position.set(sx, 0.66, -2.33);
      this.fallbackGroup.add(tl);
    }

    // Exhaust Variants + NOS Afterburner Flames
    this.exhaustStockGroup = new THREE.Group();
    this.exhaustQuadGroup = new THREE.Group();
    this.exhaustSideGroup = new THREE.Group();
    for (const sx of [-0.56, 0.56]) {
      const pipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.082, 0.088, 0.24, 10)), exhaustMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, 0.28, -2.32);
      this.exhaustStockGroup.add(pipe);

      const flame = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry(0.13, 1.0, 10)), nosMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(sx, 0.28, -2.9);
      flame.visible = false;
      this.chassisGroup.add(flame);
      this.nosFlames.push(flame);
    }
    for (const sx of [-0.66, -0.46, 0.46, 0.66]) {
      const qPipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.32, 10)), exhaustMat);
      qPipe.rotation.x = Math.PI / 2;
      qPipe.position.set(sx, 0.28, -2.38);
      this.exhaustQuadGroup.add(qPipe);
    }
    for (const sx of [-(width / 2 + 0.06), width / 2 + 0.06]) {
      const sPipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 10)), tiTipMat);
      sPipe.rotation.z = Math.PI / 2;
      sPipe.position.set(sx, 0.26, -0.45);
      this.exhaustSideGroup.add(sPipe);
    }
    this.chassisGroup.add(this.exhaustStockGroup, this.exhaustQuadGroup, this.exhaustSideGroup);

    // Drift Smoke + Engine Damage Smoke / Fire
    const smokeGeo = t.trackGeo(new THREE.SphereGeometry(0.34, 8, 6));
    for (const sx of [-width / 2, width / 2]) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.position.set(sx, 0.34, -1.65);
      puff.visible = false;
      this.chassisGroup.add(puff);
      this.driftGlowMeshes.push(puff);
    }
    for (let s = 0; s < 3; s++) {
      const eSmoke = new THREE.Mesh(smokeGeo, damageSmokeMat);
      eSmoke.position.set((s - 1) * 0.36, 1.05 + s * 0.32, 1.45);
      eSmoke.visible = false;
      this.chassisGroup.add(eSmoke);
      this.engineSmokeMeshes.push(eSmoke);
    }
    this.engineFireMesh = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry(0.35, 0.85, 8)), fireMat);
    this.engineFireMesh.position.set(0, 1.15, 1.45);
    this.engineFireMesh.visible = false;
    this.chassisGroup.add(this.engineFireMesh);

    // Per-wheel blown-tire fire & rim spark emitters (FL=0, FR=1, RL=2, RR=3)
    const wheelFlameGeo = t.trackGeo(new THREE.ConeGeometry(0.24, 0.56, 7));
    const wheelSparkGeo = t.trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    const wheelSparkMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 })
    );
    const wheelHalfTrack = width / 2 + 0.08;
    const wheelOffsets: Array<[number, number]> = [
      [-wheelHalfTrack, 1.38],
      [wheelHalfTrack, 1.38],
      [-wheelHalfTrack, -1.38],
      [wheelHalfTrack, -1.38],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const wf = new THREE.Mesh(wheelFlameGeo, fireMat);
      wf.position.set(wx, 0.28, wz);
      wf.visible = false;
      this.chassisGroup.add(wf);
      this.wheelFireMeshes.push(wf);

      const ws = new THREE.Mesh(wheelSparkGeo, wheelSparkMat);
      ws.position.set(wx, 0.14, wz - 0.26);
      ws.visible = false;
      this.chassisGroup.add(ws);
      this.wheelSparkMeshes.push(ws);
    }

    // 5-Spoke Alloy Wheels + Custom Colored Brembo Calipers + Camber Mounts
    const wheelRadius = isSuv ? 0.44 : 0.38;
    const tireGeo = t.trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.32, 20));
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = t.trackGeo(new THREE.CylinderGeometry(wheelRadius * 0.68, wheelRadius * 0.68, 0.33, 14));
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = t.trackGeo(new THREE.BoxGeometry(0.34, wheelRadius * 1.18, 0.065));
    const caliperGeo = t.trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.16));

    const trackHalf = width / 2 + 0.04;
    for (const spec of [
      { x: -trackHalf, z: 1.38, front: true, side: -1 as const },
      { x: trackHalf, z: 1.38, front: true, side: 1 as const },
      { x: -trackHalf, z: -1.38, front: false, side: -1 as const },
      { x: trackHalf, z: -1.38, front: false, side: 1 as const },
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(spec.x, wheelRadius, spec.z);
      const camberGroup = new THREE.Group();
      const wheelRoll = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, this.rimMat);
      wheelRoll.add(tire, rim);
      for (let sp = 0; sp < 5; sp++) {
        const spoke = new THREE.Mesh(spokeGeo, carbonMat);
        spoke.rotation.x = (sp * Math.PI) / 5;
        wheelRoll.add(spoke);
      }

      const caliper = new THREE.Mesh(caliperGeo, this.caliperMat);
      caliper.position.set(spec.x < 0 ? 0.04 : -0.04, 0.05, -0.14);
      camberGroup.add(wheelRoll, caliper);
      pivot.add(camberGroup);

      this.fallbackGroup.add(pivot);
      this.wheelCamberGroups.push({ pivot, group: camberGroup, baseX: spec.x, baseY: wheelRadius, side: spec.side });
      this.wheelSpinMeshes.push(wheelRoll);
      if (spec.front) this.frontWheelPivots.push(pivot);
    }

    // Mount 3D Thai Bangkok License Plates (Front & Rear Bumpers; repositioned flush on GLB load!)
    {
      const plateCanvas = document.createElement('canvas');
      plateCanvas.width = 256;
      plateCanvas.height = 112;
      const pctx = plateCanvas.getContext('2d');
      if (pctx) {
        pctx.fillStyle = '#cbd5e1';
        pctx.fillRect(0, 0, 256, 112);
        pctx.strokeStyle = '#090d16';
        pctx.lineWidth = 10;
        pctx.strokeRect(5, 5, 246, 102);
        pctx.fillStyle = '#090d16';
        pctx.font = 'bold 46px sans-serif';
        pctx.textAlign = 'center';
        pctx.fillText('กท 9999', 128, 56);
        pctx.font = 'bold 22px sans-serif';
        pctx.fillStyle = '#1e293b';
        pctx.fillText('กรุงเทพมหานคร', 128, 92);
      }
      const plateTex = new THREE.CanvasTexture(plateCanvas);
      plateTex.colorSpace = THREE.SRGBColorSpace;
      this.plateTex = plateTex;
      const plateMat = t.trackMat(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.62, metalness: 0.05 }));
      const plateGeo = t.trackGeo(new THREE.BoxGeometry(0.42, 0.17, 0.018));
      const frontPlate = new THREE.Mesh(plateGeo, plateMat);
      frontPlate.position.set(0, 0.42, 2.24);
      const rearPlate = new THREE.Mesh(plateGeo, plateMat);
      rearPlate.position.set(0, 0.54, -2.26);
      rearPlate.rotation.y = Math.PI;
      this.frontPlateMesh = frontPlate;
      this.rearPlateMesh = rearPlate;
      this.chassisGroup.add(frontPlate, rearPlate);
    }

    this.applyTuningVisuals();
    void this.attachRealGlbVehicle(style, this.glbLoadGen);
  }

  private resolveCustomBlenderVehicleGlb(style: VehicleBodyStyle): ResolvedVehicleGlbAsset | null {
    return resolveVehicleGlbAsset(this.currentModelId, style);
  }

  private async attachRealGlbVehicle(style: VehicleBodyStyle, gen: number) {
    const customSpec = this.resolveCustomBlenderVehicleGlb(style);
    if (customSpec) {
      const res = await assetLibrary.cloneModel(customSpec.key, false);
      if (!res || gen !== this.glbLoadGen) return;
      const normalized = normalizeGltfRoot(res.root, customSpec.targetLen, 'length');
      const wheelNodes: THREE.Object3D[] = [];
      const frontWheelPivots: THREE.Object3D[] = [];
      const allWheelSteerPivots: THREE.Object3D[] = [];
      const wheelTargets: Array<{ obj: THREE.Object3D; isFront: boolean }> = [];
      normalized.traverse((obj) => {
        const ln = (obj.name || '').toLowerCase();
        if (ln.startsWith('wheel_')) {
          wheelTargets.push({ obj, isFront: ln.includes('fl') || ln.includes('fr') || ln.includes('front') });
        }
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const matName = Array.isArray(mesh.material)
          ? mesh.material.map((m) => m.name).join(' ')
          : mesh.material?.name ?? '';
        const combo = `${mesh.name || ''} ${matName}`.toLowerCase();
        if (combo.includes('body_color') && !customSpec.preserveLivery) {
          mesh.material = this.bodyMat;
        } else if (combo.includes('glass')) {
          mesh.material = this.glassMat;
        } else if (combo.includes('headlight')) {
          mesh.material = this.headLightMat;
        } else if (combo.includes('taillight')) {
          mesh.material = this.tailLightMat;
        } else if (combo.includes('brake')) {
          mesh.material = this.caliperMat;
        }
      });
      normalized.updateMatrixWorld(true);
      const hubPos = new THREE.Vector3();
      for (const wt of wheelTargets) {
        if (!wt.obj.parent) continue;
        wt.obj.getWorldPosition(hubPos);
        normalized.worldToLocal(hubPos);
        const steerPivot = new THREE.Group();
        steerPivot.position.copy(hubPos);
        normalized.add(steerPivot);
        const spinPivot = new THREE.Group();
        steerPivot.add(spinPivot);
        spinPivot.attach(wt.obj);
        wheelNodes.push(spinPivot);
        allWheelSteerPivots.push(steerPivot);
        if (wt.isFront) frontWheelPivots.push(steerPivot);
      }
      harmonizeStylizedObject(normalized, { role: 'vehicle' });
      const customSkipSet = new Set<THREE.Object3D>([...allWheelSteerPivots, ...wheelNodes]);
      const dynamicMats = new Set<THREE.Material>([
        this.bodyMat,
        this.glassMat,
        this.headLightMat,
        this.tailLightMat,
        this.caliperMat,
        this.rimMat,
        this.hazardMat,
      ]);
      batchGroupMeshesByMaterial(normalized, {
        skip: customSkipSet,
        recursive: true,
        trackGeo: (g) => this.tracker.trackGeo(g),
      });
      mergeUntexturedStaticMeshesWithVertexColors(normalized, this.glbStaticTrimMat, {
        skip: customSkipSet,
        skipMaterials: dynamicMats,
        recursive: true,
        castShadow: true,
        receiveShadow: true,
        trackGeo: (g) => this.tracker.trackGeo(g),
      });
      while (this.glbGroup.children.length > 0) {
        this.glbGroup.remove(this.glbGroup.children[0]);
      }
      this.glbWheels = wheelNodes;
      this.glbFrontWheels = frontWheelPivots;
      this.glbWheelFitments = [];
      normalized.position.y = 0.05;
      this.glbGroup.add(normalized);
      this.hasGlbLoaded = true;
      this.fallbackGroup.visible = false;
      this.glbGroup.visible = true;
      // Keep sculpted bike rider clearly visible on Blender motorcycles!
      if (this.bikeRiderGroup && style === 'bike') {
        this.bikeRiderGroup.visible = !this.isCockpitView;
        this.bikeRiderGroup.position.set(0, -0.02, -0.06);
      }
      return;
    }

    const midLower = this.currentModelId.toLowerCase();
    const isPorscheOrHeroSport =
      midLower.includes('porsche') ||
      midLower.includes('gt3') ||
      midLower.includes('911') ||
      style === 'supercar';
    const entry = resolveVehicleModelEntry(isPorscheOrHeroSport ? 'supercar' : style);
    if (!entry) {
      return;
    }
    const useConcept = entry.modelKey === 'car_concept';
    const res = await assetLibrary.cloneModel(entry.modelKey, false);
    if (!res || gen !== this.glbLoadGen) return;

    const root = res.root;
    const modelWrap = new THREE.Group();
    modelWrap.add(root);

    // Apply canonical orientation & style scale from centralized Vehicle Model Registry
    root.rotation.y = entry.facingYaw;
    const uniScale = getScaleForVehicleStyle(entry, style);
    root.scale.setScalar(uniScale);

    // Ground flush on y=0 inside canonical Y-up/+Z-forward modelWrap
    modelWrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelWrap);
    const center = box.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -box.min.y, -center.z);
    modelWrap.updateMatrixWorld(true);

    const glbSeats: THREE.Mesh[] = [];
    modelWrap.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const matName = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name).join(' ')
        : mesh.material?.name ?? '';
      const nodeName = mesh.name || '';
      const combo = `${nodeName} ${matName}`.toLowerCase();

      if (combo.includes('seat')) {
        glbSeats.push(mesh);
      }

      if (combo.includes('body_color') || nodeName === 'body' || combo.includes('paint 1') || combo.includes('paint 2')) {
        mesh.material = this.bodyMat;
      } else if (
        combo.includes('glass') ||
        nodeName === 'glass' ||
        combo.includes('windshield') ||
        combo.includes('window')
      ) {
        mesh.material = this.glassMat;
      } else if (nodeName.startsWith('rim_') || combo.includes('rim1') || combo.includes('rim2') || nodeName === 'trim') {
        mesh.material = this.rimMat;
      } else if (nodeName === 'brake' || combo.includes('brakepad') || combo.includes('brakes')) {
        mesh.material = this.caliperMat;
      } else if (combo.includes('signallight') || combo.includes('turnsignal') || combo.includes('turn_signal')) {
        mesh.material = this.hazardMat;
      } else if (combo.includes('projector_glass') || nodeName === 'lights' || combo.includes('headlight')) {
        mesh.material = this.headLightMat;
      } else if (combo.includes('taillight') || nodeName === 'lights_red' || combo.includes('brakelight')) {
        mesh.material = this.tailLightMat;
      }
    });
    this.glbSeatMeshes = glbSeats;

    this.glbWheels = [];
    this.glbFrontWheels = [];
    this.glbWheelFitments = [];
    const wheelSpecs: Array<{ name: string; isFront: boolean }> = [
      { name: entry.wheelNodeNames.fl, isFront: true },
      { name: entry.wheelNodeNames.fr, isFront: true },
      { name: entry.wheelNodeNames.rl, isFront: false },
      { name: entry.wheelNodeNames.rr, isFront: false },
    ];
    const hubPos = new THREE.Vector3();
    for (const ws of wheelSpecs) {
      const wObj = root.getObjectByName(ws.name);
      if (wObj) {
        wObj.getWorldPosition(hubPos);
        modelWrap.worldToLocal(hubPos);

        const steerPivot = new THREE.Group();
        steerPivot.position.copy(hubPos);
        modelWrap.add(steerPivot);

        const camberGroup = new THREE.Group();
        steerPivot.add(camberGroup);
        const spinPivot = new THREE.Group();
        camberGroup.add(spinPivot);

        if (ws.isFront && Math.abs(entry.frontWheelYawCorrectionRad) > 1e-4) {
          // Attach first while straight so world orientation is preserved, then apply registry yaw correction
          const straightenGroup = new THREE.Group();
          spinPivot.add(straightenGroup);
          straightenGroup.attach(wObj);
          straightenGroup.rotation.y = entry.frontWheelYawCorrectionRad;
        } else {
          spinPivot.attach(wObj);
        }

        // Detach stationary brake calipers from spinning wheel onto camberGroup
        modelWrap.updateMatrixWorld(true);
        const caliperNodes: THREE.Object3D[] = [];
        wObj.traverse((c) => {
          const ln = (c.name || '').toLowerCase();
          if (!ln.includes('brakedisc') && (ln.includes('brakepad') || ln === 'brake')) {
            caliperNodes.push(c);
          }
        });
        for (const cal of caliperNodes) {
          camberGroup.attach(cal);
        }

        const side = (steerPivot.position.x < 0 ? -1 : 1) as -1 | 1;
        this.glbWheelFitments.push({
          steerPivot,
          camberGroup,
          baseX: steerPivot.position.x,
          baseY: steerPivot.position.y,
          baseScaleX: steerPivot.scale.x,
          baseScaleY: steerPivot.scale.y,
          baseScaleZ: steerPivot.scale.z,
          side,
        });
        this.glbWheels.push(spinPivot);
        if (ws.isFront) {
          this.glbFrontWheels.push(steerPivot);
        }
      }
    }

    // Batch static body/trim meshes on legacy high-part GLBs (car_concept 109 DC / ferrari 51 DC) while keeping wheels, seats & steering wheel intact
    const legacySteerWheel = entry.steeringWheelNodeName
      ? root.getObjectByName(entry.steeringWheelNodeName)
      : null;
    const legacySkipSet = new Set<THREE.Object3D>([
      ...this.glbWheelFitments.map((w) => w.steerPivot),
      ...this.glbSeatMeshes,
    ]);
    if (legacySteerWheel) legacySkipSet.add(legacySteerWheel);
    const legacyDynamicMats = new Set<THREE.Material>([
      this.bodyMat,
      this.glassMat,
      this.headLightMat,
      this.tailLightMat,
      this.caliperMat,
      this.rimMat,
      this.hazardMat,
    ]);
    batchGroupMeshesByMaterial(modelWrap, {
      skip: legacySkipSet,
      recursive: true,
      trackGeo: (g) => this.tracker.trackGeo(g),
    });
    mergeUntexturedStaticMeshesWithVertexColors(modelWrap, this.glbStaticTrimMat, {
      skip: legacySkipSet,
      skipMaterials: legacyDynamicMats,
      recursive: true,
      castShadow: true,
      receiveShadow: true,
      trackGeo: (g) => this.tracker.trackGeo(g),
    });

    // Calibrate bodykit / aero / exhaust attachment bounds strictly to exact canonical GLB shell & registry hardpoints!
    modelWrap.updateMatrixWorld(true);
    const glbBox = new THREE.Box3().setFromObject(modelWrap);
    const rearZ = glbBox.min.z;
    const frontZ = glbBox.max.z;
    const roofMaxY = glbBox.max.y;
    const sideHalfX = Math.max(Math.abs(glbBox.min.x), Math.abs(glbBox.max.x));
    const hp = entry.hardpoints;
    const scaleRearShift = rearZ + 2.25;

    if (this.splitterExtraMesh) {
      this.splitterExtraMesh.position.set(0, Math.max(0.11, glbBox.min.y + hp.splitterY), frontZ - 0.04);
      const splitScaleX = Math.max(0.85, Math.min(1.06, sideHalfX / 1.0));
      this.splitterExtraMesh.scale.set(splitScaleX, 1, 1);
    }
    if (this.diffuserExtraGroup) {
      this.diffuserExtraGroup.position.z = rearZ + 2.18 + hp.diffuserInsetFromRear;
    }
    if (this.exhaustStockGroup) this.exhaustStockGroup.position.z = scaleRearShift;
    if (this.exhaustQuadGroup) this.exhaustQuadGroup.position.z = scaleRearShift;
    if (this.exhaustSideGroup) this.exhaustSideGroup.scale.x = Math.max(0.95, sideHalfX / 1.0);
    if (this.widebodyGroup) {
      this.widebodyGroup.scale.set(Math.max(0.92, (sideHalfX * 1.01) / 1.0), 1, 1);
    }
    if (this.roofScoopMesh) {
      this.roofScoopMesh.position.set(0, roofMaxY + hp.roofScoopYOffset, hp.roofScoopZ);
    }
    if (this.hoodScoopGroup) {
      this.hoodScoopGroup.position.set(0, roofMaxY * hp.hoodYRatio, frontZ * hp.hoodZRatio);
      this.hoodScoopGroup.scale.setScalar(Math.max(0.82, Math.min(1.0, sideHalfX / 1.02)));
    }
    const spoilerDeckY = roofMaxY * hp.spoilerDeckYRatio;
    const spoilerMountZ = rearZ + hp.spoilerInsetFromRear;
    const spoilerScaleX = Math.max(0.82, Math.min(1.02, (sideHalfX * hp.spoilerMaxSpanRatio) / 0.88));
    for (const sp of [this.spoilerDucktail, this.spoilerGt, this.spoilerSwan, this.spoilerChassis]) {
      if (sp) {
        sp.position.set(
          0,
          sp === this.spoilerDucktail ? spoilerDeckY + hp.ducktailYOffset : spoilerDeckY,
          spoilerMountZ
        );
        sp.scale.set(spoilerScaleX, 1, 1);
      }
    }
    for (const fl of this.nosFlames) {
      fl.position.z = rearZ - 0.52;
    }
    if (this.brakeGroundGlowMesh) {
      this.brakeGroundGlowMesh.position.z = rearZ - 0.6;
    }
    if (this.exhaustGroundGlowMesh) {
      this.exhaustGroundGlowMesh.position.z = rearZ - 0.72;
    }
    for (const sp of this.headlightSpotLights) {
      sp.position.z = frontZ - 0.08;
    }
    for (const bm of this.headlightBeamMeshes) {
      bm.position.z = frontZ + 5.75;
    }
    const glbHeight = Math.max(0.9, glbBox.max.y - glbBox.min.y);
    if (this.frontPlateMesh) {
      // Flush-mounted inside front bumper silhouette (never floating 15-20cm ahead!)
      this.frontPlateMesh.position.set(0, glbBox.min.y + glbHeight * 0.26, frontZ - 0.045);
    }
    if (this.rearPlateMesh) {
      this.rearPlateMesh.position.set(0, glbBox.min.y + glbHeight * 0.37, rearZ + 0.042);
    }
    this.driftGlowMeshes.forEach((puff, idx) => {
      puff.position.z = rearZ + 0.55 - (idx >= 2 ? 0.45 : 0);
    });

    this.glbSteerWheelObj = root.getObjectByName(entry.steeringWheelNodeName) ?? null;
    this.glbSteerRestQuat = this.glbSteerWheelObj ? this.glbSteerWheelObj.quaternion.clone() : null;
    this.glbSteerAngle = 0;

    let steerObj: THREE.Object3D | null = null;
    for (const cand of entry.steeringAnchorNodeNames) {
      steerObj = root.getObjectByName(cand) ?? null;
      if (steerObj) break;
    }
    const localSteerPos = steerObj
      ? new THREE.Box3().setFromObject(steerObj).getCenter(new THREE.Vector3())
      : null;

    if (useConcept) {
      // Sculpt crisp automotive rear diffuser valance, 5 vertical aero fins, plate bezel & dual chrome exhaust tips
      // so the smooth concept GLB rear fascia reads with sharp real-world contrast from the chase camera.
      const rearTrim = new THREE.Group();
      const trimMat = this.tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.48, metalness: 0.36 })
      );
      const chromeTipMat = this.tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.18, metalness: 0.94 })
      );
      const innerPipeMat = this.tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.95, metalness: 0.1 })
      );
      const diffuserW = Math.min(1.56, sideHalfX * 1.56);
      const valance = new THREE.Mesh(
        this.tracker.trackGeo(new THREE.BoxGeometry(diffuserW, 0.18, 0.16)),
        trimMat
      );
      valance.position.set(0, glbBox.min.y + 0.21, rearZ + 0.17);
      valance.castShadow = true;
      rearTrim.add(valance);

      const upperLip = new THREE.Mesh(
        this.tracker.trackGeo(new THREE.BoxGeometry(diffuserW * 0.98, 0.026, 0.18)),
        trimMat
      );
      upperLip.position.set(0, glbBox.min.y + 0.3, rearZ + 0.14);
      rearTrim.add(upperLip);

      const finGeo = this.tracker.trackGeo(new THREE.BoxGeometry(0.024, 0.14, 0.16));
      for (const frac of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const fin = new THREE.Mesh(finGeo, trimMat);
        fin.position.set(diffuserW * frac, glbBox.min.y + 0.18, rearZ + 0.11);
        rearTrim.add(fin);
      }

      // Recessed dark license plate bezel frame sitting cleanly behind rearPlateMesh
      const plateFrame = new THREE.Mesh(
        this.tracker.trackGeo(new THREE.BoxGeometry(0.49, 0.22, 0.022)),
        trimMat
      );
      plateFrame.position.set(0, glbBox.min.y + glbHeight * 0.37, rearZ + 0.066);
      rearTrim.add(plateFrame);

      // Dual brushed-steel exhaust bezels flanking the diffuser
      const tipGeo = this.tracker.trackGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.16, 16));
      tipGeo.rotateX(Math.PI / 2);
      const holeGeo = this.tracker.trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.17, 14));
      holeGeo.rotateX(Math.PI / 2);
      for (const sideX of [-diffuserW * 0.42, diffuserW * 0.42]) {
        const tip = new THREE.Mesh(tipGeo, chromeTipMat);
        tip.position.set(sideX, glbBox.min.y + 0.21, rearZ + 0.09);
        const hole = new THREE.Mesh(holeGeo, innerPipeMat);
        hole.position.set(sideX, glbBox.min.y + 0.21, rearZ + 0.082);
        rearTrim.add(tip, hole);
      }

      // Slim dark trunk lip spoiler strip for stronger rear silhouette contrast
      const deckLip = new THREE.Mesh(
        this.tracker.trackGeo(new THREE.BoxGeometry(diffuserW * 0.86, 0.042, 0.11)),
        trimMat
      );
      deckLip.position.set(0, glbBox.min.y + glbHeight * 0.69, rearZ + 0.16);
      deckLip.rotation.x = -0.22;
      rearTrim.add(deckLip);

      modelWrap.add(rearTrim);
    }

    while (this.glbGroup.children.length > 0) {
      this.glbGroup.remove(this.glbGroup.children[0]);
    }
    modelWrap.position.y = 0.04;
    this.glbGroup.add(modelWrap);
    this.chassisGroup.updateMatrixWorld(true);
    this.hasGlbLoaded = true;
    this.glbBounds = {
      minZ: glbBox.min.z,
      maxZ: glbBox.max.z,
      minY: glbBox.min.y,
      maxY: glbBox.max.y,
      isConcept: useConcept,
    };
    this.glbSteerPos = localSteerPos;
    if (this.cabinDriverGroup) {
      const isPickupStyle = this.currentStyle === 'pickup';
      const localSteerY = 0.96 + (isPickupStyle ? 0.1 : 0);
      const localSteerZ = 0.28 + (isPickupStyle ? 0.2 : 0);
      const localHeadTop = 1.34 + (isPickupStyle ? 0.1 : 0);
      if (localSteerPos) {
        const desiredOffsetY = localSteerPos.y - localSteerY + 0.06;
        const maxSafeOffsetY = glbBox.max.y - localHeadTop - 0.1;
        this.cabinDriverGroup.position.set(
          localSteerPos.x - -0.34,
          Math.min(desiredOffsetY, maxSafeOffsetY),
          localSteerPos.z - localSteerZ - 0.06
        );
      } else {
        this.cabinDriverGroup.position.set(0, -0.06, -0.08);
      }
    }
    if (this.cabinSteerPivot) {
      this.cabinSteerPivot.visible = !localSteerPos;
    }
    if (this.cockpitDashMesh) {
      if (localSteerPos) {
        this.cockpitDashMesh.position.set(localSteerPos.x, localSteerPos.y + 0.122, localSteerPos.z + 0.165);
      } else {
        this.cockpitDashMesh.position.set(-0.34, glbBox.min.y + glbHeight * 0.65, glbBox.max.z * 0.28);
      }
      this.cockpitDashMesh.visible = this.isCockpitView;
    }
    harmonizeStylizedObject(modelWrap, { role: 'vehicle' });
    this.fallbackGroup.visible = false;
    this.applyTuningVisuals();
  }

  private redrawCockpitCluster(force = false): void {
    if (!this.cockpitDashCanvas || !this.cockpitDashTex) return;
    const now = performance.now();
    if (!force && now - this.lastCockpitDashDrawMs < 50) return;
    this.lastCockpitDashDrawMs = now;
    const ctx = this.cockpitDashCanvas.getContext('2d');
    if (!ctx) return;

    const w = 256;
    const h = 128;
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, 0, w, h);

    // Outer subtle tech bezel glow
    ctx.strokeStyle = this.phys.nosActive || this.phys.evBoostActive ? '#38bdf8' : '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Top RPM LED bar (24 segments transitioning emerald -> amber -> crimson shift flash)
    const redline = Math.max(4500, this.phys.redlineRpm);
    const rpmFrac = THREE.MathUtils.clamp(this.phys.rpm / redline, 0, 1);
    const segCount = 24;
    const litSegs = Math.round(rpmFrac * segCount);
    const flashShift = rpmFrac > 0.92 && Math.floor(now / 70) % 2 === 0;
    for (let i = 0; i < segCount; i++) {
      const sx = 12 + i * 9.7;
      const frac = i / segCount;
      let col = '#1e293b';
      if (i < litSegs) {
        col = flashShift ? '#f8fafc' : frac > 0.84 ? '#ef4444' : frac > 0.66 ? '#f59e0b' : '#22d3ee';
      }
      ctx.fillStyle = col;
      ctx.fillRect(sx, 12, 7.5, 16);
    }

    // Center Digital Speedometer (KM/H)
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(kmh).padStart(3, '0'), w * 0.5, 86);
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('KM/H', w * 0.5, 106);

    // Left Gear Indicator Box
    const gearText =
      this.phys.gear < 0 ? 'R' : this.phys.gear === 0 ? 'N' : this.isElectric ? 'D' : String(this.phys.gear);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, 42, 48, 56);
    ctx.strokeStyle = rpmFrac > 0.88 ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 42, 48, 56);
    ctx.fillStyle = rpmFrac > 0.88 ? '#f87171' : '#38bdf8';
    ctx.font = 'bold 38px monospace';
    ctx.fillText(gearText, 38, 84);

    // Right Telemetry: Boost PSI or EV kW + Mini G-Meter
    ctx.textAlign = 'right';
    ctx.fillStyle = this.isElectric ? '#38bdf8' : '#f59e0b';
    ctx.font = 'bold 15px monospace';
    const rightVal = this.isElectric
      ? `${Math.round(this.phys.evPowerKw)}kW`
      : `${Math.max(0, this.phys.boostPsi).toFixed(1)}PSI`;
    ctx.fillText(rightVal, w - 14, 58);

    // Mini G-force ball
    const gx = w - 34;
    const gy = 90;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(gx, gy, 18, 0, Math.PI * 2);
    ctx.stroke();
    const dotX = gx + THREE.MathUtils.clamp(this.phys.latG ?? 0, -1.5, 1.5) * 9;
    const dotY = gy + THREE.MathUtils.clamp(this.phys.longG ?? 0, -1.5, 1.5) * 9;
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
    ctx.fill();

    this.cockpitDashTex.needsUpdate = true;
  }

  private buildPhysicsTuning(
    roadGrip: number,
    surfaceGripMult: number,
    surfaceRollingDrag: number,
    alignmentPull: number,
    slopePitchRad: number
  ): VehiclePhysicsTuning {
    return {
      engineStage: this.tuning.engineStage ?? 1,
      turboStage: this.tuning.turboStage ?? 1,
      ecuStage: this.tuning.ecuStage ?? 0,
      coolingStage: this.tuning.coolingStage ?? 0,
      clutchStage: this.tuning.clutchStage ?? 0,
      drivetrain: this.currentStyle === 'bike' ? 'rwd' : this.tuning.drivetrain,
      brakesStage: this.tuning.brakesStage ?? 0,
      weightStage: this.tuning.weightStage ?? 0,
      suspensionStage: this.tuning.suspension ?? 0,
      diffType: this.tuning.diffType ?? 'open',
      tireCompound: this.tuning.tireCompound ?? 'street',
      engineSwap:
        this.currentStyle === 'bike'
          ? this.tuning.engineSwap === 'bike_i4_1000'
            ? 'bike_i4_1000'
            : 'stock'
          : this.tuning.engineSwap ?? 'stock',
      isEv: this.currentStyle === 'bike' ? false : this.isElectric,
      isBike: this.currentStyle === 'bike',
      hasFuel: this.hasFuel,
      hasNosKit: this.currentStyle === 'bike' ? false : this.tuning.hasNosKit,
      vehicleHealth: this.currentHealth,
      radiatorHealth: this.tuning.radiatorHealth ?? Math.min(100, this.currentHealth + 12),
      dynoTune: this.tuning.dynoTune,
      driftAngleKit: this.currentStyle === 'bike' ? false : this.tuning.driftAngleKit,
      antiLagPop: this.tuning.antiLagPop,
      tcsMode: this.tuning.tcsMode,
      forgedInternals: this.tuning.forgedInternals,
      camStage: this.tuning.camStage,
      exhaustTune: this.tuning.exhaustTune,
      titaniumExhaust: this.tuning.titaniumExhaust,
      carbonDriveshaft: this.tuning.carbonDriveshaft,
      bigIntercooler: this.tuning.bigIntercooler,
      sequentialGearbox: this.tuning.sequentialGearbox,
      carbonAeroKit: this.tuning.carbonAeroKit,
      fuelSystemStage: this.tuning.fuelSystemStage,
      evSolidStateBattery: this.tuning.evSolidStateBattery,
      evCarbonRotor: this.tuning.evCarbonRotor,
      evTwoSpeedGearbox: this.tuning.evTwoSpeedGearbox,
      evTorqueVectoring: this.tuning.evTorqueVectoring,
      evActiveThermalLoop: this.tuning.evActiveThermalLoop,
      baseHorsepower: this.tuning.baseHorsepower,
      baseMassKg: this.tuning.baseMassKg,
      bodyStyle: this.currentStyle,
      hasSpoiler: Boolean(
        this.tuning.spoiler || (this.tuning.spoilerStyle && this.tuning.spoilerStyle !== 'none')
      ),
      hasWidebodyAero: Boolean(
        this.tuning.widebody || this.tuning.frontSplitter || this.tuning.rearDiffuser
      ),
      roadGrip,
      surfaceGripMult,
      surfaceRollingDrag,
      alignmentPull,
      hydrolocked: this._hydrolocked,
      slopePitchRad,
    };
  }

  public update(
    dt: number,
    input: VehicleInput,
    isPlayerDriving: boolean,
    worldOpts?: {
      bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
      getGroundY?: (x: number, z: number, curY: number) => number;
      renderOriginX?: number;
      renderOriginZ?: number;
    }
  ) {
    if (typeof worldOpts?.renderOriginX === 'number') this.renderOriginX = worldOpts.renderOriginX;
    if (typeof worldOpts?.renderOriginZ === 'number') this.renderOriginZ = worldOpts.renderOriginZ;
    const sampleGroundY = worldOpts?.getGroundY ?? groundHeightAt;
    const activeBounds = worldOpts?.bounds ?? OPEN_WORLD_BOUNDS;

    // Auto-start engine smoothly when player presses gas!
    if (isPlayerDriving && Math.abs(input.throttle) > 0.08 && !this.phys.engineOn && this.hasFuel && this.currentHealth > 0 && !this._hydrolocked) {
      this.toggleEngine(true);
    }

    this.phys.x = this.position.x;
    this.phys.z = this.position.z;
    this.phys.heading = this.heading;

    const preAheadX = this.phys.x + Math.sin(this.phys.heading) * 2.1;
    const preAheadZ = this.phys.z + Math.cos(this.phys.heading) * 2.1;
    const preBehindX = this.phys.x - Math.sin(this.phys.heading) * 2.1;
    const preBehindZ = this.phys.z - Math.cos(this.phys.heading) * 2.1;
    const preSlopePitchRad = Math.atan2(
      sampleGroundY(preAheadX, preAheadZ, this.position.y) -
        sampleGroundY(preBehindX, preBehindZ, this.position.y),
      4.2
    );

    // Per-wheel tire blowouts happen EXCLUSIVELY from gunfire/tire shots (damageWheelTire called by combat AI)!
    const blownCount = this.blownTireCount;
    const blownPull =
      (this._blownTires[0] ? -0.16 : 0) +
      (this._blownTires[1] ? 0.16 : 0) +
      (this._blownTires[2] ? -0.09 : 0) +
      (this._blownTires[3] ? 0.09 : 0);
    const blownGripMult = blownCount === 0 ? 1 : Math.max(0.46, 1 - blownCount * 0.17);
    const blownDragAdd = blownCount * 0.055;
    const effectiveTopSpeed =
      blownCount === 0 ? this.maxTopSpeed : this.maxTopSpeed * Math.max(0.38, 1 - blownCount * 0.24);

    const roadGrip = weatherToRoadGrip(this.currentWeather);
    this.phys = stepVehiclePhysics(
      this.phys,
      dt,
      input,
      effectiveTopSpeed,
      isPlayerDriving,
      activeBounds,
      this.buildPhysicsTuning(
        roadGrip,
        this.surfaceGripMult * blownGripMult,
        this.surfaceRollingDrag + blownDragAdd,
        this._alignmentPull + blownPull,
        this.isAirborne ? 0 : preSlopePitchRad
      )
    );
    if (this.phys.gear >= 1) {
      this.lastEngagedForwardGear = this.phys.gear;
    }

    let gy = sampleGroundY(this.phys.x, this.phys.z, this.position.y);
    if (this.position.y < -3 || isNaN(this.position.y) || isNaN(this.phys.x) || isNaN(this.phys.z)) {
      this.phys.x = 0;
      this.phys.z = 12;
      this.phys.vx = 0;
      this.phys.vz = 0;
      this.phys.forwardSpeed = 0;
      this.phys.speed = 0;
      this.verticalVel = 0;
      this.isAirborne = false;
      this.landingHeave = 0;
      gy = sampleGroundY(0, 12, 0);
      this.position.y = gy;
    }

    const downforceHoldAccel = this.phys.downforceAccelMs2 ?? 0;
    let nextY = gy;
    const heightAboveGround = this.position.y - gy;
    if (heightAboveGround > 0.35 || this.isAirborne) {
      this.isAirborne = true;
      // Real aerodynamic downforce pushes car down onto road crests & bridges at high speed!
      this.verticalVel -= (13.8 + downforceHoldAccel) * dt;
      nextY = this.position.y + this.verticalVel * dt;
      if (nextY <= gy) {
        const impactSpeed = Math.abs(this.verticalVel);
        this.landingHeave = Math.min(0.24, impactSpeed * 0.024);
        if (impactSpeed > 6.2) {
          this.applyImpactDeformation(0, 0.35, Math.min(0.45, (impactSpeed - 5.5) * 0.05));
        }
        nextY = gy;
        this.verticalVel = 0;
        this.isAirborne = false;
      }
    } else {
      nextY = gy;
      const crestHoldDamp = 1 / (1 + downforceHoldAccel * 0.14);
      this.verticalVel = THREE.MathUtils.clamp(
        ((gy - this.position.y) / Math.max(0.01, dt)) * 0.35 * crestHoldDamp,
        -1.5,
        2.8 * crestHoldDamp
      );
    }
    this.landingHeave = THREE.MathUtils.lerp(this.landingHeave, 0, Math.min(1, dt * 8.5));

    const aheadX = this.phys.x + Math.sin(this.phys.heading) * 2.1;
    const aheadZ = this.phys.z + Math.cos(this.phys.heading) * 2.1;
    const behindX = this.phys.x - Math.sin(this.phys.heading) * 2.1;
    const behindZ = this.phys.z - Math.cos(this.phys.heading) * 2.1;
    const slopePitch = this.isAirborne
      ? THREE.MathUtils.clamp(-this.verticalVel * 0.032, -0.35, 0.25)
      : -Math.atan2(
          sampleGroundY(aheadX, aheadZ, nextY) - sampleGroundY(behindX, behindZ, nextY),
          4.2
        );

    this.position.set(this.phys.x, nextY, this.phys.z);
    this.heading = this.phys.heading;
    this.speed = this.phys.speed;
    this.lateralSpeed = this.phys.lateralSpeed;
    this.isDrifting = this.phys.isDrifting;

    this.group.position.set(this.position.x - this.renderOriginX, this.position.y, this.position.z - this.renderOriginZ);
    this.group.rotation.y = this.heading;

    const stanceExtraMm =
      this.tuning.stancePreset === 'bagged'
        ? -48
        : this.tuning.stancePreset === 'track'
        ? -24
        : this.tuning.stancePreset === 'offroad'
        ? 45
        : 0;
    const rideOffsetM = ((this.tuning.dynoTune?.rideHeightMm ?? 0) + stanceExtraMm) / 1000;
    const stanceDrop = Math.min(0.16, Math.max(-0.1, (this.tuning.suspension ?? 0) * 0.036 - rideOffsetM));
    const engineRevShake = this.phys.isRevving ? Math.sin(performance.now() * 0.09) * 0.014 : 0;
    const crashedTilt = this.currentHealth <= 0 ? 0.08 : Math.abs(this._alignmentPull) * 0.14;
    const blownRollTilt =
      (this._blownTires[0] ? 0.055 : 0) +
      (this._blownTires[1] ? -0.055 : 0) +
      (this._blownTires[2] ? 0.04 : 0) +
      (this._blownTires[3] ? -0.04 : 0);
    const blownPitchTilt =
      (this._blownTires[0] || this._blownTires[1] ? 0.032 : 0) +
      (this._blownTires[2] || this._blownTires[3] ? -0.032 : 0);
    const blownDrop = blownCount > 0 ? Math.min(0.11, blownCount * 0.042) : 0;

    const rolloverRad = this.phys.rolloverAngleRad ?? 0;
    const absRollover = Math.abs(rolloverRad);
    // Lift chassis cleanly as it rolls onto its side (±90°) or roof (±180°) so roof/doors rest on asphalt without clipping underground!
    const rolloverLiftY =
      absRollover > 0.01
        ? Math.sin(Math.min(Math.PI, absRollover)) * 0.44 + (1 - Math.cos(rolloverRad)) * 0.56
        : 0;

    const nowMsForSusp = performance.now();
    const nowSecForSusp = nowMsForSusp * 0.001;
    const surfaceRoughness = THREE.MathUtils.clamp((this.surfaceRollingDrag - 0.013) / 0.032, 0, 1.1);
    const suspArtic = computeFourWheelSuspensionOffsets({
      pitchRad: this.phys.pitchRad,
      rollRad: absRollover > 0.02 ? 0 : this.phys.rollRad,
      landingHeaveM: this.landingHeave,
      aeroSquatM: this.isAirborne || this.phys.isFlipped ? 0 : (this.phys.aeroSquatM ?? 0),
      speedMs: this.speed,
      nowSec: nowSecForSusp,
      surfaceRoughness,
      isAirborne: this.isAirborne,
    });

    this.chassisGroup.rotation.x = this.phys.pitchRad + slopePitch + crashedTilt * 0.4 + blownPitchTilt;
    this.chassisGroup.rotation.z =
      (absRollover > 0.02 ? rolloverRad : this.phys.rollRad) + engineRevShake + crashedTilt + blownRollTilt;
    const aeroSquat = this.isAirborne || this.phys.isFlipped ? 0 : (this.phys.aeroSquatM ?? 0);
    this.chassisGroup.position.y =
      rolloverLiftY -
      stanceDrop -
      blownDrop -
      aeroSquat -
      this.landingHeave +
      suspArtic.chassisRippleY;

    // 4-Wheel Independent Visual Suspension Articulation (keeps tires planted on asphalt under dive/squat/roll/bumps!)
    if (!this.phys.isFlipped && this.currentStyle !== 'bike') {
      for (let wi = 0; wi < this.wheelCamberGroups.length && wi < 4; wi++) {
        this.wheelCamberGroups[wi].pivot.position.y =
          this.wheelCamberGroups[wi].baseY + suspArtic.wheelOffsetsM[wi];
      }
      for (let wi = 0; wi < this.glbWheelFitments.length && wi < 4; wi++) {
        this.glbWheelFitments[wi].steerPivot.position.y =
          this.glbWheelFitments[wi].baseY + suspArtic.wheelOffsetsM[wi];
      }
    }

    // Active Airbrake 3D Rear Wing Tilt (visibly pivots GT/Swan/Chassis wing upright on hard braking >120 km/h!)
    const targetAirbrakeTilt = this.phys.airbrakeActive ? 0.52 : 0;
    this.airbrakeTiltRad = THREE.MathUtils.lerp(this.airbrakeTiltRad, targetAirbrakeTilt, Math.min(1, dt * 14));
    for (const sp of [this.spoilerGt, this.spoilerSwan, this.spoilerChassis]) {
      if (sp && sp.visible) {
        sp.rotation.x = this.airbrakeTiltRad;
      }
    }

    // Wingtip Aerodynamic Condensation Trails (visible > 158 km/h proportional to real downforceKg)
    const dfKg = this.phys.downforceKg ?? 0;
    const showAeroTrails = !this.phys.isFlipped && Math.abs(this.phys.forwardSpeed) > 44 && dfKg >= 90;
    for (const tr of this.aeroTrailMeshes) {
      tr.visible = showAeroTrails;
      if (showAeroTrails) {
        const dfFrac = THREE.MathUtils.clamp((dfKg - 90) / 380, 0.12, 1.0);
        const trMat = tr.material as THREE.MeshBasicMaterial;
        if (trMat) trMat.opacity = 0.08 + dfFrac * 0.28;
        tr.scale.set(1, 1, 0.65 + dfFrac * 1.15);
      }
    }

    // Thermal Brake Rotor Glow (glows orange -> bright cherry-red when brakeTempC > 360°C!)
    const bTemp = this.phys.brakeTempC ?? 65;
    const showBrakeGlow = bTemp > 360;
    if (this.brakeGlowMat) {
      const heatNorm = THREE.MathUtils.clamp((bTemp - 360) / 420, 0, 1);
      this.brakeGlowMat.opacity = showBrakeGlow ? 0.22 + heatNorm * 0.72 : 0;
      this.brakeGlowMat.color.setHSL(0.055 - heatNorm * 0.04, 1.0, 0.5 + heatNorm * 0.14);
    }
    for (const bg of this.brakeGlowMeshes) {
      bg.visible = showBrakeGlow;
    }

    // Roof/Side Rollover Asphalt Scrape Sparks + Damage accumulation
    if (this.rolloverSparkMesh) {
      const scraping = Boolean(this.phys.isFlipped) && Math.abs(this.phys.speed) > 1.8;
      this.rolloverSparkMesh.visible = scraping;
      if (scraping) {
        const flick = 0.7 + Math.sin(performance.now() * 0.085) * 0.35;
        this.rolloverSparkMesh.scale.set(flick, flick, 0.8 + Math.min(1.6, Math.abs(this.phys.speed) * 0.07));
      }
    }
    const rollDmg = this.phys.rolloverDamage ?? 0;
    if (rollDmg > 0) {
      this.rolloverDmgAccum += rollDmg;
      if (this.rolloverDmgAccum >= 4.0) {
        const chunk = Math.round(this.rolloverDmgAccum);
        this.rolloverDmgAccum = 0;
        this.pendingEngineDamageEvents.push({ damage: chunk, reason: 'rim_fire', blown: false });
      }
    }

    const steerVisual = isPlayerDriving ? -input.steer * 0.46 : 0;
    if (this.bikeRiderGroup) {
      this.bikeRiderGroup.visible = !this.isCockpitView;
      if (this.bikeRiderGroup.visible) {
        this.bikeRiderGroup.rotation.z = THREE.MathUtils.lerp(
          this.bikeRiderGroup.rotation.z,
          isPlayerDriving ? input.steer * 0.14 : 0,
          Math.min(1, dt * 10)
        );
      }
    }
    if (this.cabinDriverGroup) {
      const isClosedBlenderCar =
        this.currentModelId.includes('porsche') ||
        this.currentModelId.includes('gt3') ||
        this.currentModelId.includes('911') ||
        this.currentStyle === 'coupe' ||
        this.currentStyle === 'pickup';
      this.cabinDriverGroup.visible =
        !this.isCockpitView && this.currentStyle !== 'bike' && !isClosedBlenderCar && isPlayerDriving;
    }
    if (this.glbSteerWheelObj && this.glbSteerRestQuat) {
      const targetSteerRad = isPlayerDriving ? -input.steer * 1.15 : 0;
      this.glbSteerAngle = THREE.MathUtils.lerp(this.glbSteerAngle, targetSteerRad, Math.min(1, dt * 12));
      this.glbSteerWheelObj.quaternion.copy(this.glbSteerRestQuat);
      this.glbSteerWheelObj.rotateY(this.glbSteerAngle);
    }
    if (this.cabinSteerPivot) {
      this.cabinSteerPivot.visible = !(this.hasGlbLoaded && Boolean(this.glbSteerPos));
      this.cabinSteerPivot.rotation.z = THREE.MathUtils.lerp(
        this.cabinSteerPivot.rotation.z,
        input.steer * 1.15,
        Math.min(1, dt * 12)
      );
    }
    this.frontWheelPivots.forEach((p) => {
      p.rotation.y = THREE.MathUtils.lerp(p.rotation.y, steerVisual, Math.min(1, dt * 12));
    });
    this.glbFrontWheels.forEach((w) => {
      w.rotation.y = THREE.MathUtils.lerp(w.rotation.y, steerVisual, Math.min(1, dt * 12));
    });
    const revSpinBonus = this.phys.isBurnout ? 28 : this.phys.isRevving ? 14 : 0;
    const driveWheelVel = Math.max(this.phys.forwardSpeed, this.phys.wheelSpinSpeedMs) * 2.15;
    const activeDrivetrain = this.drivetrain;
    const isWheelDriven = (idx: number) =>
      activeDrivetrain === 'awd' ? true : activeDrivetrain === 'fwd' ? idx < 2 : idx >= 2;
    this.wheelSpinMeshes.forEach((w, idx) => {
      const driven = isWheelDriven(idx);
      const spinVel =
        this.phys.isBurnout && !driven
          ? 0
          : driven
          ? driveWheelVel + revSpinBonus
          : this.phys.forwardSpeed * 2.15;
      w.rotation.x += spinVel * dt;
    });
    this.glbWheels.forEach((w, idx) => {
      const driven = isWheelDriven(idx);
      const spinVel =
        this.phys.isBurnout && !driven
          ? 0
          : driven
          ? driveWheelVel + revSpinBonus
          : this.phys.forwardSpeed * 2.15;
      w.rotation.x += spinVel * dt;
    });

    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;
    const symptoms = deriveMechanicalSymptoms(this.currentHealth, this.lastHitSideSign, nowSec);
    this.mechanicalSymptoms = symptoms;

    // Apply real mechanical damage handling consequences (alignment pull, misfire stutter, flat tire drag, engine stall)
    if (isPlayerDriving) {
      if (symptoms.engineStalled && Math.abs(this.phys.forwardSpeed) > 0.2) {
        this.phys.forwardSpeed *= Math.max(0, 1 - dt * 2.8);
      } else if (symptoms.engineMisfire && input.throttle > 0.25 && symptoms.torqueMultiplier < 0.55) {
        this.phys.forwardSpeed *= Math.max(0.85, 1 - dt * 0.65);
      }
      if (symptoms.extraRollingDrag > 0 && Math.abs(this.phys.forwardSpeed) > 1.2) {
        this.phys.forwardSpeed *= Math.max(0, 1 - symptoms.extraRollingDrag * dt);
      }
      if (Math.abs(symptoms.alignmentPull) > 0.01 && Math.abs(this.phys.forwardSpeed) > 4.5) {
        this.heading += symptoms.alignmentPull * Math.min(1, Math.abs(this.phys.forwardSpeed) / 22) * dt;
      }
      if (symptoms.radiatorDamaged && input.throttle > 0.35) {
        this.phys.coolantTempC = Math.min(126, this.phys.coolantTempC + dt * 2.8 * (symptoms.coolantHeatRateMult - 1));
      }
      // Fatal overheating: emit real engine damage chunks every >= 4% lost
      const ohDmg = this.phys.overheatDamage ?? 0;
      if (ohDmg > 0) {
        this.overheatDmgAccum += ohDmg;
        if (this.overheatDmgAccum >= 4.0) {
          const chunk = Math.round(this.overheatDmgAccum);
          this.overheatDmgAccum = 0;
          this.pendingEngineDamageEvents.push({
            damage: chunk,
            reason: 'overheat',
            blown: false,
          });
        }
      }
      // Driving fast on burning blown rims damages chassis/suspension steadily
      if (blownCount > 0 && Math.abs(this.phys.forwardSpeed) > 10) {
        this.rimFireDmgAccum += blownCount * 1.4 * dt;
        if (this.rimFireDmgAccum >= 4.0) {
          const chunk = Math.round(this.rimFireDmgAccum);
          this.rimFireDmgAccum = 0;
          this.pendingEngineDamageEvents.push({
            damage: chunk,
            reason: 'rim_fire',
            blown: false,
          });
        }
      }
    }

    // Blown-tire visual rim collapse + burning wheel fire & metallic sparks
    const absWheelSpeed = Math.abs(this.phys.forwardSpeed);
    for (let wi = 0; wi < 4; wi++) {
      if (this.wheelBurstTimer[wi] > 0) {
        this.wheelBurstTimer[wi] = Math.max(0, this.wheelBurstTimer[wi] - dt);
      }
      const blown = this._blownTires[wi];
      const cg = this.wheelCamberGroups[wi];
      if (cg) {
        cg.group.scale.set(1, blown ? 0.72 : 1, blown ? 0.88 : 1);
      }
      const wf = this.wheelFireMeshes[wi];
      const ws = this.wheelSparkMeshes[wi];
      const showWheelFire = blown && (this.wheelBurstTimer[wi] > 0 || absWheelSpeed > 1.8);
      if (wf) {
        wf.visible = showWheelFire;
        if (showWheelFire) {
          const flicker = 0.65 + Math.sin(nowMs * 0.055 + wi * 1.9) * 0.38;
          wf.scale.set(0.88, flicker * (absWheelSpeed > 6 ? 1.2 : 0.9), 0.88);
        }
      }
      if (ws) {
        const showSparks = blown && (this.wheelBurstTimer[wi] > 0.8 || absWheelSpeed > 2.5);
        ws.visible = showSparks;
        if (showSparks) {
          const jitter = Math.sin(nowMs * 0.09 + wi * 2.7);
          const trail = ((nowSec * 9.5 + wi * 0.37) % 1) * Math.min(1.6, 0.4 + absWheelSpeed * 0.05);
          ws.position.z = (wi < 2 ? 1.38 : -1.38) - trail;
          ws.position.y = 0.09 + Math.abs(jitter) * 0.22;
          const sc = 0.75 + Math.abs(jitter) * 0.85;
          ws.scale.set(sc, sc, sc * 1.9);
        }
      }
    }

    // Broken headlight flicker realism when front integrity < 44%
    const hlFlicker = !symptoms.headlightBroken || Math.sin(nowSec * 29) > -0.25;
    const hlActive = this._headlightsOn && hlFlicker;
    const nightVis = this.ambientNightFactor;
    this.headLightMat.emissiveIntensity =
      !this.engineOn && !this._headlightsOn ? 0.12 : hlActive ? 0.95 + nightVis * 1.1 : 0.18;
    const spotScale = 0.12 + nightVis * 0.88;
    const spotIntensity = isPlayerDriving && hlActive && this.engineOn ? 36 * spotScale : hlActive ? 18 * spotScale : 0;
    for (const sp of this.headlightSpotLights) {
      sp.intensity = spotIntensity;
    }
    this.headlightBeamMeshes.forEach((bm, idx) => {
      const brokenOneSide = symptoms.headlightBroken && idx === 0 && Math.sin(nowSec * 19) < 0.1;
      // Hide bright additive white floor triangles in sunlit daytime; fade in softly at dusk/night!
      bm.visible = hlActive && !brokenOneSide && (this.engineOn || isPlayerDriving) && nightVis > 0.22;
      if (bm.visible) {
        const bMat = bm.material as THREE.MeshBasicMaterial;
        if (bMat && 'opacity' in bMat) {
          bMat.opacity = 0.04 + nightVis * 0.09;
        }
      }
    });

    const isBrakingVisual = isPlayerDriving && this.engineOn && (input.brake || input.throttle < -0.05);
    this.tailLightMat.emissiveIntensity = !isPlayerDriving || !this.engineOn
      ? 0.3
      : isBrakingVisual
      ? 3.8
      : 0.88;

    // Asphalt red taillight & brake reflection pool behind rear bumper
    if (this.brakeGroundGlowMesh && this.brakeGroundGlowMat) {
      const targetBrakeAlpha = !this.engineOn
        ? 0
        : isBrakingVisual
        ? 0.28 + nightVis * 0.42
        : nightVis * 0.18;
      this.brakeGroundGlowMesh.visible = targetBrakeAlpha > 0.02;
      if (this.brakeGroundGlowMesh.visible) {
        this.brakeGroundGlowMat.opacity = targetBrakeAlpha;
      }
    }

    const blinkOn = Math.floor(nowMs / 360) % 2 === 0;
    const hazardActive = this.currentHealth < 35 || this.phys.isOverheating || this._signalMode === 'hazard';
    this.hazardMat.emissiveIntensity = hazardActive && blinkOn ? 4.2 : 0.0;
    this.leftBlinkerMat.emissiveIntensity =
      (hazardActive || this._signalMode === 'left') && blinkOn ? 4.2 : 0.0;
    this.rightBlinkerMat.emissiveIntensity =
      (hazardActive || this._signalMode === 'right') && blinkOn ? 4.2 : 0.0;

    // Strict EV realism: EVs NEVER spray blue NOS or backfire exhaust flames!
    const isEvCar = this.isElectric;
    const showNos = !isEvCar && !symptoms.engineStalled && this.phys.nosActive && this.phys.forwardSpeed > 2;
    const showBackfire =
      !isEvCar &&
      !symptoms.engineStalled &&
      (Boolean(this.phys.isBackfiring) || (this.phys.isRevving && this.phys.rpm > this.phys.redlineRpm * 0.78));
    const flameHex = showNos
      ? 0x38bdf8
      : this.tuning.exhaustFlameColor === 'blue'
      ? 0x38bdf8
      : this.tuning.exhaustFlameColor === 'purple'
      ? 0xc084fc
      : 0xf97316;
    this.nosFlames.forEach((f, idx) => {
      f.visible = showNos || showBackfire;
      if (f.visible) {
        const fMat = f.material as THREE.MeshBasicMaterial;
        if (fMat && fMat.color) fMat.color.setHex(flameHex);
        const pulse = 0.72 + Math.sin(nowMs * 0.052 + idx * 1.7) * 0.28;
        f.scale.set(showNos ? 0.92 : 0.72, showNos ? pulse * 1.15 : pulse * 0.62, showNos ? 0.92 : 0.72);
      }
    });
    if (this.exhaustGroundGlowMesh && this.exhaustGroundGlowMat) {
      const showExGlow = showNos || showBackfire;
      this.exhaustGroundGlowMesh.visible = showExGlow;
      if (showExGlow) {
        this.exhaustGroundGlowMat.color.setHex(flameHex);
        this.exhaustGroundGlowMat.opacity = (showNos ? 0.45 : 0.34) * (0.78 + Math.sin(nowMs * 0.07) * 0.22);
      }
    }

    // Legacy chassis-parented smoke spheres are superseded by WorldTireSmokeSystem in threeScene.ts!
    for (let i = 0; i < this.driftGlowMeshes.length; i++) {
      this.driftGlowMeshes[i].visible = false;
    }

    // Update live 3D cockpit instrument cluster while in cockpit view (~20 Hz throttled)
    if (this.isCockpitView && this.cockpitDashMesh) {
      this.cockpitDashMesh.visible = this.currentStyle !== 'bike';
      this.redrawCockpitCluster(false);
    }

    // Progressive Radiator White Steam (<62%) -> Dark Engine Smoke (<36%) -> Engine Bay Fire (<=15%)!
    const showDamageSmoke = symptoms.smokeTier !== 'none' || this.phys.isOverheating;
    this.engineSmokeMeshes.forEach((sm, i) => {
      sm.visible = showDamageSmoke;
      if (showDamageSmoke) {
        const lift = ((nowMs * 0.0022 + i * 0.33) % 1) * 1.45;
        sm.position.y = 0.92 + lift;
        const sc = (symptoms.smokeTier === 'dark_smoke' || symptoms.smokeTier === 'engine_fire' ? 0.92 : 0.7) + lift * 1.1;
        sm.scale.set(sc, sc, sc);
        const smMat = sm.material as THREE.MeshBasicMaterial;
        if (smMat && smMat.color) {
          smMat.color.setHex(
            symptoms.smokeTier === 'dark_smoke' || symptoms.smokeTier === 'engine_fire' ? 0x1f2937 : 0xe2e8f0
          );
          smMat.opacity = Math.max(0.1, (1 - lift / 1.55) * 0.65);
        }
      }
    });
    if (this.engineFireMesh) {
      const showFire = symptoms.smokeTier === 'engine_fire';
      this.engineFireMesh.visible = showFire;
      if (showFire) {
        const flicker = 0.78 + Math.sin(nowMs * 0.06) * 0.34;
        this.engineFireMesh.scale.set(1, flicker, 1);
      }
    }
  }
}
