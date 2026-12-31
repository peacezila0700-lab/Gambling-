import * as THREE from 'three';
import {
  detectRecommendedGraphicsSettings,
  getPresetDefaults,
  GraphicsSettings,
  RtxPipelineController,
} from './rtxPipeline';
import { EquippedHandItem, HouseDecorThemeId, PlacedFurnitureItem, PlayerOutfit, PropertyTier, WeatherType, DrivetrainType } from '../types/game';
import { VehicleBodyStyle } from '../data/vehicles';
import { PlayerOnFootController, PlayerActionAnim, ResourceTracker } from './playerController';
import { TurnSignalMode, VehicleDriveController, VehicleVisualTuning } from './vehicleController';
import { computeWallCollisionResponse } from './vehicleDamage';
import { TransmissionMode, VehicleGear, weatherToRoadGrip } from './vehiclePhysics';
import type { NearbyTrafficCarInfo, PunchHitResult } from './cityEntities';
import type { InteriorSpotAction } from './interiorScene';
import { PublicVenueInteriorKind, VenueInteriorBuilder } from './venueInteriorScene';
import type { RacetrackLapResult } from './cityMegaLandmarks';
import { worldAudio } from './worldAudio';
import { assetLibrary, type ModelKey } from './assetLibrary';
import { loadGlbInstancedParts } from './glbInstancer';
import { loadEzTreeTemplates } from './realisticFoliageAndProps';
import { updateStylizedGlobalUniforms } from './stylizedMaterialPass';
import {
  CityBoxCollider,
  CityLandmarkAction,
  resolveCameraWallCollision,
  resolveCircleBuildingCollisions,
  SurfaceType,
} from './cityCollisions';
import { createGtaAtmosphereRig, createSharedWorldMaterials } from './gtaAtmosphere';
import { createWorldChunkStreamer } from './worldChunkStreamer';
import { DenseTrafficController } from './denseTrafficSystem';
import { StreetLifeManager } from './streetLifeManager';
import { CompanionManager } from './companionManager';
import { isPlayerAtWorkplace } from './worldIntegration';
import { RealisticArchitecturalHouse } from './realisticHouseBuilder';
import { WalkInHouseManager } from './walkInHouseManager';
import { StuntJumpEvent, StuntJumpManager } from './stuntJumpManager';
import {
  ColliderSpatialIndex,
  HardwareBudgetProfile,
  computeAdaptivePixelRatio,
  computeHighSpeedDrivingLod,
  getDeviceHardwareBudget,
  isMobileOrTabletDevice,
  shouldEmitPoseUpdate,
} from './perfUtils';
import { RealHardwareMonitor } from './realHardwareMonitor';
import { SculptedVehicleStyle } from './sculptedVehicles';
import { mapMegaRoadToHudSurface } from './surfaceHud';
import { CutsceneSequenceController } from './cutsceneController';
import {
  MEGA_LANDMARKS,
  MegaLandmarkDef,
  SUSPENSION_BRIDGES,
  TOLLWAY_EW,
  WORLD_HALF_EXTENT_M,
  computeOnFootMoveVector,
  findNearbyTollPlaza,
  getSuspensionBridgeDeckY,
  queryMegaRoadField,
  resolveRoundaboutCircleCollision,
  resolveSafeVehicleSpawn,
  resolveVehicleObbBuildingCollisions,
  resolveWorldSafetyBoundaries,
} from './megaWorldCore';
import { sampleGpsRouteMarkers } from './gpsRouting';
import {
  createDynamicDrivingCamState,
  createProgressiveSteerState,
  DrivingCameraMode,
  nextDrivingCameraMode,
  stepDynamicDrivingCamera,
  stepProgressiveSteering,
  triggerCameraTrauma,
} from './drivingFeelEngine';
import {
  buildOutdoorAutomotiveEnvScene,
  disposeEnvScene,
  HighSpeedStreakSystem,
  RibbonSkidmarkSystem,
  WorldTireSmokeSystem,
} from './drivingFxSystem';

export type CameraMode = DrivingCameraMode;

export interface PlayerPose {
  x: number;
  z: number;
  carX: number;
  carZ: number;
  heading: number;
  speedKmH: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1=R, 0=N, 1..6
  engineOn: boolean;
  transmissionMode: TransmissionMode;
  isRevving: boolean;
  roadGrip: number;
  nosCharge: number;
  nosActive: boolean;
  boostPsi: number;
  downforceKg?: number;
  aeroBalanceFrontPct?: number;
  airbrakeActive?: boolean;
  rolloverAngleRad?: number;
  isFlipped?: boolean;
  latG?: number;
  longG?: number;
  brakeTempC?: number;
  brakeFadePct?: number;
  absActive?: boolean;
  tcsActive?: boolean;
  hydroplaning?: boolean;
  coolantTempC: number;
  isOverheating: boolean;
  tireTempC: number;
  tireWearPct: number;
  wheelSlipRatio: number;
  drivetrain: DrivetrainType;
  cameraMode: CameraMode;
  headlightsOn: boolean;
  signalMode: TurnSignalMode;
  isBurnout: boolean;
  evBoostActive: boolean;
  evPowerKw: number;
  fuelBurnDelta: number;
  fps: number;
  isDrifting: boolean;
  inVehicle: boolean;
  nearVehicle: boolean;
  isIndoors: boolean;
  activeVenueInterior?: PublicVenueInteriorKind | null;
  nearbyInteriorAction: InteriorSpotAction | null;
  nearbyInteriorLabelTh: string | null;
  nearbyLandmarkId: string | null;
  nearbyLandmarkAction: CityLandmarkAction | null;
  nearbyLandmarkPromptTh: string | null;
  surfaceType: SurfaceType;
  surfaceLabelTh: string;
  alignmentPull: number;
  hydrolocked: boolean;
  nearTrafficCar: NearbyTrafficCarInfo | null;
  districtTh?: string;
  onRoad?: boolean;
}

export type CutsceneKind = 'city_intro' | 'police_bust' | 'luxury_reveal';

export interface ThreeSceneCallbacks {
  onPoseUpdate?: (pose: PlayerPose) => void;
  onToggleVehicleRequest?: (inVehicle: boolean) => void;
  onToggleEngineRequest?: () => void;
  onInteractRequest?: () => void;
  onPhoneRequest?: () => void;
  onTrafficCollision?: (
    hitPolice: boolean,
    impactDamage?: number,
    fault?: 'player' | 'npc' | 'shared',
    heatDelta?: number
  ) => void;
  onPoliceRam?: (damage: number) => void;
  onPoliceNear?: (dist: number) => void;
  onPunchNpc?: (result: PunchHitResult) => void;
  onPropImpact?: (damage: number, propLabelTh: string) => void;
  onWaterHydrolock?: () => void;
  onStealVehicleRequest?: (car: NearbyTrafficCarInfo) => void;
  onPedestrianHit?: (info: { fatal: boolean; impactKmH: number; noteTh: string; wantedIncrease: number }) => void;
  onPoliceEvaded?: () => void;
  onPoliceArrested?: () => void;
  onTireShot?: (info: { wheelIndex: 0 | 1 | 2 | 3; blownNow: boolean; blownCount: number }) => void;
  onEngineDamage?: (info: { damage: number; reason: 'money_shift' | 'overheat' | 'rim_fire'; blown: boolean }) => void;
  onStuntJump?: (ev: StuntJumpEvent) => void;
  onRacetrackLap?: (res: RacetrackLapResult) => void;
  onFallDamage?: (damage: number) => void;
  onTollPlazaPassed?: (plazaNameTh: string, feeThb: number) => void;
}

export interface ThreeSceneController {
  mount: (container: HTMLDivElement) => void;
  unmount: () => void;
  setOnFootInputs: (moveX: number, moveY: number, sprint: boolean, jump: boolean) => void;
  setVehicleInputs: (steer: number, throttle: number, brake: boolean, nos: boolean) => void;
  clearInputs: () => void;
  orbitCamera: (deltaYaw: number, deltaPitch: number) => void;
  setTimeOfDay: (hour: number, minute: number) => void;
  setWeather: (weather: WeatherType) => void;
  setWantedLevel: (level: number) => void;
  setMissionBeacon: (target: { x: number; z: number } | null) => void;
  setGpsRoute: (waypoints: ReadonlyArray<{ x: number; z: number }>) => void;
  enterHomeInterior: (
    tier: PropertyTier,
    furnitureOwned: string[],
    pcTier?: number,
    placedFurniture?: PlacedFurnitureItem[],
    propertyId?: string
  ) => void;
  enterVenueInterior: (kind: PublicVenueInteriorKind) => void;
  toggleCondoElevator: () => number;
  exitHomeInterior: () => void;
  updateHomeInterior: (
    tier: PropertyTier,
    furnitureOwned: string[],
    pcTier?: number,
    placedFurniture?: PlacedFurnitureItem[],
    selectedPlacedId?: string | null,
    propertyId?: string
  ) => void;
  setHomeDecorTheme: (theme: HouseDecorThemeId) => void;
  teleportTo: (x: number, z: number, yaw?: number) => void;
  enterOrSummonVehicle: () => { inVehicle: boolean; summoned: boolean };
  exitVehicle: () => void;
  toggleEngine: (force?: boolean) => boolean;
  toggleNeutralGear: () => number;
  setTransmissionMode: (mode: TransmissionMode) => void;
  shiftGear: (delta: 1 | -1) => void;
  setGear: (gear: VehicleGear) => void;
  triggerPunch: () => boolean;
  triggerPlayerActionAnim: (anim: PlayerActionAnim, durationSec?: number) => void;
  claimNearbyTrafficCar: (index: number) => NearbyTrafficCarInfo | null;
  playCutscene: (kind: CutsceneKind, durationSec?: number) => void;
  repairVehicleDeformation: () => void;
  recoverFlippedVehicle: () => boolean;
  setVehicleAppearance: (
    colorHex: string,
    bodyStyle: VehicleBodyStyle,
    topSpeed: number,
    tuning?: VehicleVisualTuning,
    modelId?: string
  ) => void;
  setVehicleHealth: (health: number) => void;
  setVehicleFuel: (fuel: number) => void;
  setVehicleNosCharge: (charge: number) => void;
  setTireWearPct: (wearPct: number) => void;
  setNosCharge: (charge: number) => void;
  cycleCameraMode: () => CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  toggleHeadlights: () => boolean;
  toggleSignal: (mode: 'left' | 'right' | 'hazard') => TurnSignalMode;
  setOutfitAppearance: (outfit: PlayerOutfit, heightCm?: number, fitness?: number) => void;
  setPlayerHoldingPhone: (holding: boolean) => void;
  setEquippedHandItem: (item: EquippedHandItem) => void;
  setActiveWalkInHome: (propertyId: string, tier: PropertyTier) => void;
  setWorldCompanions: (partnerId: string | null, petIds: readonly string[], affection?: number) => void;
  setActiveCareerId: (careerId: string | null) => void;
  teleportToHomeDriveway: (propertyId: string, tier: PropertyTier) => void;
  setRenderPaused: (paused: boolean) => void;
  setGraphicsSettings: (settings: GraphicsSettings) => void;
  getSpeedKmH: () => number;
  getPose: () => PlayerPose;
}

function mapPropertyTierToHouseStyle(
  tier: PropertyTier,
  propertyId?: string
): import('./realisticHouseBuilder').HouseArchetype {
  const pid = propertyId ?? '';
  if (pid.includes('townhome')) return 'townhome_2f';
  if (pid.includes('house_suburb')) return 'suburban_house';
  if (pid.includes('mansion_2')) return 'mega_estate';
  if (pid.includes('mansion')) return 'hillside_mansion';
  if (pid.includes('villa')) return 'pool_villa';
  if (pid.includes('lux_2')) return 'penthouse_duplex';
  if (pid.includes('lux_1')) return 'penthouse_sky';
  if (pid.includes('condo_2')) return 'condo_sathorn';
  if (pid.includes('condo_1')) return 'condo';
  switch (tier) {
    case 'dorm':
      return 'dorm_studio';
    case 'apartment':
      return 'apt_1br';
    case 'condo':
      return 'condo';
    case 'luxury_condo':
      return 'penthouse_sky';
    case 'villa':
      return 'pool_villa';
    case 'mansion':
    default:
      return 'hillside_mansion';
  }
}

function mapMegaActionToCityAction(action: MegaLandmarkDef['action']): CityLandmarkAction {
  switch (action) {
    case 'car_dealership':
      return 'vehicles';
    case 'garage':
      return 'tuning';
    case 'gas_station':
      return 'gas_station';
    case 'real_estate':
    case 'home_plot':
      return 'estate';
    case 'bank':
      return 'home';
    case 'stock_exchange':
      return 'trading';
    case 'job_center':
      return 'university';
    case 'hospital':
      return 'hospital';
    case 'market_plaza':
      return 'food';
    case 'airport':
      return 'airport';
    case 'racetrack':
      return 'racetrack';
    case 'casino':
      return 'casino';
    default:
      return 'home';
  }
}

function mapHouseActionToInteriorSpot(
  action: 'sleep' | 'computer' | 'cook' | 'shower' | 'tv_relax' | 'exit_home'
): InteriorSpotAction {
  switch (action) {
    case 'sleep':
      return 'bed';
    case 'computer':
      return 'pc';
    case 'cook':
      return 'stove';
    case 'shower':
      return 'bath';
    case 'tv_relax':
      return 'sofa';
    case 'exit_home':
    default:
      return 'door';
  }
}

function mapSculptedToBodyStyle(style: SculptedVehicleStyle): VehicleBodyStyle {
  switch (style) {
    case 'taxi':
      return 'sedan';
    case 'bus':
      return 'suv';
    case 'tuktuk':
      return 'compact';
    case 'ev_sedan':
      return 'ev_sedan';
    case 'coupe':
      return 'coupe';
    case 'pickup':
      return 'pickup';
    case 'suv':
      return 'suv';
    case 'bike':
      return 'bike';
    case 'sedan':
    default:
      return 'sedan';
  }
}

function probeSoftwareWebGLContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return false;
  try {
    const baseRenderer = String(gl.getParameter(gl.RENDERER) || '').toLowerCase();
    if (/swiftshader|llvmpipe|software|mesa|subzero/.test(baseRenderer)) {
      return true;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (/swiftshader|llvmpipe|software|mesa|subzero/.test(str)) {
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function preDetectSoftwareWebGL(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    return probeSoftwareWebGLContext(gl);
  } catch {
    return false;
  }
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  return probeSoftwareWebGLContext(renderer.getContext());
}

export function createThreeSceneController(callbacks: ThreeSceneCallbacks = {}): ThreeSceneController {
  let containerEl: HTMLDivElement | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let pmremGenerator: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let isSoftwareGl = false;

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const tracker: ResourceTracker = {
    trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    },
  };

  let outdoorGroup: THREE.Group | null = null;
  let atmosphereRig: ReturnType<typeof createGtaAtmosphereRig> | null = null;
  let rtxPipeline: RtxPipelineController | null = null;
  let worldMats: ReturnType<typeof createSharedWorldMaterials> | null = null;
  let chunkStreamer: ReturnType<typeof createWorldChunkStreamer> | null = null;
  let trafficCtrl: DenseTrafficController | null = null;
  let streetLifeMgr: StreetLifeManager | null = null;
  let companionMgr: CompanionManager | null = null;
  let pendingCompanions: { partnerId: string | null; petIds: string[]; affection: number } = {
    partnerId: null,
    petIds: [],
    affection: 50,
  };
  let activeCareerId: string | null = null;
  let lastSimMs = 0;
  let lastAdaptiveDprMs = 0;
  const colliderIndex = new ColliderSpatialIndex<CityBoxCollider>(32);
  const localVehColsScratch: CityBoxCollider[] = [];
  const localFootColsScratch: CityBoxCollider[] = [];
  const camColsScratch: CityBoxCollider[] = [];
  const vehCombinedColsScratch: CityBoxCollider[] = [];
  const footCombinedColsScratch: CityBoxCollider[] = [];
  let lastColliderCount = -1;
  let lastColliderSig = 0;
  let lastWallDamageSec = -999;
  let lastWallAudioSec = -999;
  function syncColliderIndex(allCols: readonly CityBoxCollider[]) {
    const sig = allCols.length > 0 ? allCols[0].minX + allCols[allCols.length - 1].maxZ : 0;
    if (allCols.length !== lastColliderCount || sig !== lastColliderSig) {
      colliderIndex.rebuild(allCols);
      lastColliderCount = allCols.length;
      lastColliderSig = sig;
    }
  }
  let walkInHouseMgr: WalkInHouseManager | null = null;
  let stuntJumpMgr: StuntJumpManager | null = null;
  let houseBuilder: RealisticArchitecturalHouse | null = null;
  let venueBuilder: VenueInteriorBuilder | null = null;
  let playerCtrl: PlayerOnFootController | null = null;
  let vehicleCtrl: VehicleDriveController | null = null;
  let pendingWalkInHome: { propertyId: string; tier: PropertyTier } = {
    propertyId: 'dorm_slum',
    tier: 'dorm',
  };
  let pendingHandItem: EquippedHandItem = 'none';
  let pendingHeightCm = 174;
  let pendingFitness = 50;
  let lastDrawCallsUpdateMs = 0;
  let contextLost = false;
  const _csmDir = new THREE.Vector3();

  // AAA 3D Driving FX Systems (continuous curved ribbon skids, world-space billowing tire smoke, high-speed streaks)
  let ribbonSkids: RibbonSkidmarkSystem | null = null;
  let tireSmokeSys: WorldTireSmokeSystem | null = null;
  let speedStreaks: HighSpeedStreakSystem | null = null;
  const wheelContactsScratch: [
    { wx: number; wy: number; wz: number },
    { wx: number; wy: number; wz: number },
    { wx: number; wy: number; wz: number },
    { wx: number; wy: number; wz: number }
  ] = [
    { wx: 0, wy: 0, wz: 0 },
    { wx: 0, wy: 0, wz: 0 },
    { wx: 0, wy: 0, wz: 0 },
    { wx: 0, wy: 0, wz: 0 },
  ];
  const smokeWheelScratch: Array<{ wx: number; wy: number; wz: number }> = [];
  const progressiveSteerState = createProgressiveSteerState();
  const drivingCamState = createDynamicDrivingCamState(Math.PI);
  let lastAppliedSteerInput = 0;
  let prevVehicleAirborne = false;
  let activeProceduralEnvKey: 'day' | 'sunset' | 'night' | null = null;

  let beaconMesh: THREE.Mesh | null = null;
  let missionBeaconTarget: { x: number; z: number } | null = null;
  let gpsRouteWaypoints: ReadonlyArray<{ x: number; z: number }> = [];
  const gpsChevronMeshes: THREE.Mesh[] = [];
  let gpsChevronGroup: THREE.Group | null = null;
  let gpsChevronGeo: THREE.BufferGeometry | null = null;
  let gpsChevronMat: THREE.MeshBasicMaterial | null = null;
  let rainPoints: THREE.LineSegments | null = null;
  let rainTimeUniform: { value: number } | null = null;
  let rainWindUniform: { value: number } | null = null;
  let rainOpacityUniform: { value: number } | null = null;
  let lastAppliedWetness = -1;

  let isMounted = false;
  let isRenderPaused = false;
  let isBackgroundHidden = false;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let timerId = 0;
  let onContextLostHandler: ((e: Event) => void) | null = null;
  let onContextRestoredHandler: (() => void) | null = null;
  let onCanvasEl: HTMLCanvasElement | null = null;
  let lastFrameMs = 0;
  let smoothedFps = 60;
  let lastPoseEmitMs = 0;
  let lastActualEmitMs = 0;
  let lastEmittedPose: PlayerPose | null = null;
  let poseEmitsInWindow = 0;
  let nowSec = 0;
  let simFrameIdx = 0;
  let accumPedDt = 0;
  let currentHsDprScale = 1.0;
  let hwMonitor: RealHardwareMonitor | null = null;
  let glRendererName = 'Browser Hidden';
  let lastTelemetryEmitMs = 0;
  let backgroundCompactTimer = 0;
  let isBackbufferCompacted = false;
  let mountedAtPerfMs = 0;
  let cityPrewarmList: ModelKey[] = [];
  let cityPrewarmIdx = 0;
  let cityPrewarmTreeDone = false;
  let cityPrewarmShadersDone = false;
  let lastCityPrewarmMs = 0;

  let hourFloat = 16.2;
  let activeHdriKey: 'day' | 'sunset' | 'night' | null = null;
  let currentWeather: WeatherType = 'sunny';
  let currentWantedLevel = 0;
  let currentGraphics: GraphicsSettings = detectRecommendedGraphicsSettings();
  let hwBudget: HardwareBudgetProfile = getDeviceHardwareBudget();

  let inVehicle = true;
  let isIndoors = false;
  let activeVenueInterior: PublicVenueInteriorKind | null = null;
  let currentHomeHasSecondFloor = true;
  let savedOutdoorReturn = { x: -4.2, y: 0, z: 115, heading: Math.PI };

  // Buffered vehicle appearance/tuning so early calls before mount are preserved
  let pendingCarColor = '#dc2626';
  let pendingCarStyle: VehicleBodyStyle = 'coupe';
  let pendingCarModelId = '';
  let pendingCarTopSpeed = 62;
  let pendingCarTuning: VehicleVisualTuning | undefined = undefined;
  let drivingClaimedTrafficCar = false;
  const cutsceneCtrl = new CutsceneSequenceController();

  let playerWorldX = -6.8;
  let playerWorldY = 0;
  let playerWorldZ = 115;
  let playerVelY = 0;
  let playerHeading = Math.PI;
  let playerSpeed = 0;
  let playerGrounded = true;
  let currentOutfit: PlayerOutfit = {
    outfitId: 'default_street',
    brandTh: 'Bangkok Street',
    nameTh: 'ชุดลำลองเมืองกรุง',
    styleTag: 'Streetwear Hoodie',
    accessory: 'นาฬิกาสปอร์ต',
    shirtHex: '#0f172a',
    pantsHex: '#1e293b',
    shoeHex: '#f1f5f9',
  };

  const keys = new Set<string>();
  let extMoveX = 0;
  let extMoveY = 0;
  let extSprint = false;
  let extJump = false;
  let extSteer = 0;
  let extThrottle = 0;
  let extBrake = false;
  let extNos = false;

  let cameraMode: CameraMode = 'chase';
  let camOrbitYaw = 0;
  let camOrbitPitch = 0.24;
  let onFootCamYaw = Math.PI;
  const camPos = new THREE.Vector3(-4.2, 4.5, 126);
  const camLook = new THREE.Vector3(-4.2, 1.5, 100);
  const camAnchorPos = new THREE.Vector3();
  const camAnchorLook = new THREE.Vector3();
  let lastOrbitInputMs = 0;
  let prevInWater = false;
  let activeVehicleThrottle = 0;

  const tollCooldownMap = new Map<string, number>();

  let latestPose: PlayerPose = {
    x: -4.2,
    z: 115,
    carX: -4.2,
    carZ: 115,
    heading: Math.PI,
    speedKmH: 0,
    rpm: 900,
    redlineRpm: 7200,
    gear: 1,
    engineOn: true,
    transmissionMode: 'auto',
    isRevving: false,
    roadGrip: 1,
    nosCharge: 100,
    nosActive: false,
    boostPsi: 0,
    downforceKg: 0,
    aeroBalanceFrontPct: 45,
    airbrakeActive: false,
    rolloverAngleRad: 0,
    isFlipped: false,
    latG: 0,
    longG: 0,
    brakeTempC: 65,
    brakeFadePct: 0,
    absActive: false,
    tcsActive: false,
    hydroplaning: false,
    coolantTempC: 88,
    isOverheating: false,
    tireTempC: 48,
    tireWearPct: 100,
    wheelSlipRatio: 0,
    drivetrain: 'rwd',
    cameraMode: 'chase',
    headlightsOn: true,
    signalMode: 'off',
    isBurnout: false,
    evBoostActive: false,
    evPowerKw: 0,
    fuelBurnDelta: 0,
    fps: 60,
    isDrifting: false,
    inVehicle: true,
    nearVehicle: true,
    isIndoors: false,
    activeVenueInterior: null,
    nearbyInteriorAction: null,
    nearbyInteriorLabelTh: null,
    nearbyLandmarkId: null,
    nearbyLandmarkAction: null,
    nearbyLandmarkPromptTh: null,
    surfaceType: 'asphalt',
    surfaceLabelTh: 'ถนนลาดยาง CBD',
    alignmentPull: 0,
    hydrolocked: false,
    nearTrafficCar: null,
    districtTh: 'อนุสาวรีย์–สยาม CBD',
    onRoad: true,
  };

  function getMegaGroundY(wx: number, wz: number, curY: number): number {
    const baseY = queryMegaRoadField(wx, wz, curY).groundY;
    return stuntJumpMgr ? Math.max(baseY, stuntJumpMgr.queryRampSurfaceY(wx, wz, baseY)) : baseY;
  }

  function refreshHdriIfNeeded() {
    if (!scene || !pmremGenerator) return;
    const desired: 'day' | 'sunset' | 'night' =
      hourFloat < 5.5 || hourFloat > 19.3
        ? 'night'
        : (hourFloat >= 5.5 && hourFloat <= 6.8) || (hourFloat >= 17.8 && hourFloat <= 19.3)
        ? 'sunset'
        : 'day';

    // Always bake crisp procedural outdoor automotive sky/sun/horizon PMREM on ALL devices (GPU + Software WebGL)
    if (desired !== activeProceduralEnvKey) {
      activeProceduralEnvKey = desired;
      const envScene = buildOutdoorAutomotiveEnvScene(desired);
      const nextRT = pmremGenerator.fromScene(envScene, 0.03);
      disposeEnvScene(envScene);
      envRT?.dispose();
      envRT = nextRT;
      scene.environment = envRT.texture;
      scene.environmentIntensity = desired === 'night' ? 0.68 : desired === 'sunset' ? 0.92 : 0.96;
    }

    if (isSoftwareGl || desired === activeHdriKey) return;
    activeHdriKey = desired;
    void assetLibrary.loadHdriEnv(desired, pmremGenerator).then((tex) => {
      if (tex && scene && activeHdriKey === desired) {
        scene.environment = tex;
        scene.environmentIntensity = desired === 'night' ? 0.66 : 0.86;
      }
    });
  }

  function syncRenderTransforms() {
    if (!chunkStreamer) return;
    const orig = chunkStreamer.getOrigin();

    if (vehicleCtrl) {
      vehicleCtrl.setRenderOrigin(orig.x, orig.z);
    }

    if (playerCtrl) {
      playerCtrl.group.visible = isIndoors || !inVehicle;
      if (isIndoors) {
        playerCtrl.group.position.set(playerWorldX, playerWorldY, playerWorldZ);
        playerCtrl.group.rotation.y = playerHeading;
      } else {
        playerCtrl.group.position.set(playerWorldX - orig.x, playerWorldY, playerWorldZ - orig.z);
        playerCtrl.group.rotation.y = playerHeading;
      }
    }

    // Keep continuous 3D ribbon skidmarks aligned to current floating-origin render space
    ribbonSkids?.syncOrigin(orig.x, orig.z);

    if (beaconMesh) {
      if (missionBeaconTarget && !isIndoors) {
        const rq = queryMegaRoadField(missionBeaconTarget.x, missionBeaconTarget.z, 0);
        beaconMesh.visible = true;
        beaconMesh.position.set(
          missionBeaconTarget.x - orig.x,
          rq.groundY + 0.35,
          missionBeaconTarget.z - orig.z
        );
      } else {
        beaconMesh.visible = false;
      }
    }

    // 3D Glowing Road GPS Chevrons guiding player turn-by-turn along real asphalt!
    if (scene && !isIndoors && gpsRouteWaypoints.length >= 2) {
      if (!gpsChevronGroup) {
        gpsChevronGroup = new THREE.Group();
        const shape = new THREE.Shape();
        shape.moveTo(0, 1.35);
        shape.lineTo(1.55, -0.55);
        shape.lineTo(0.85, -0.95);
        shape.lineTo(0, 0.25);
        shape.lineTo(-0.85, -0.95);
        shape.lineTo(-1.55, -0.55);
        shape.closePath();
        gpsChevronGeo = new THREE.ShapeGeometry(shape);
        gpsChevronGeo.rotateX(-Math.PI / 2);
        gpsChevronMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        for (let ci = 0; ci < 32; ci++) {
          const m = new THREE.Mesh(gpsChevronGeo, gpsChevronMat);
          m.visible = false;
          gpsChevronGroup.add(m);
          gpsChevronMeshes.push(m);
        }
        scene.add(gpsChevronGroup);
      }
      const samples = sampleGpsRouteMarkers(gpsRouteWaypoints, 18, gpsChevronMeshes.length, playerWorldX, playerWorldZ, 420);
      const pulse = 0.72 + Math.sin(performance.now() * 0.006) * 0.22;
      if (gpsChevronMat) gpsChevronMat.opacity = pulse;
      for (let ci = 0; ci < gpsChevronMeshes.length; ci++) {
        const mesh = gpsChevronMeshes[ci];
        if (ci < samples.length) {
          const sm = samples[ci];
          const rqM = queryMegaRoadField(sm.x, sm.z, playerWorldY);
          mesh.visible = true;
          mesh.position.set(sm.x - orig.x, rqM.groundY + 0.28, sm.z - orig.z);
          mesh.rotation.y = sm.yaw;
        } else {
          mesh.visible = false;
        }
      }
    } else if (gpsChevronGroup) {
      for (let ci = 0; ci < gpsChevronMeshes.length; ci++) {
        gpsChevronMeshes[ci].visible = false;
      }
    }
  }

  function applyGraphicsToRenderer() {
    if (!renderer || !camera) return;
    if (isSoftwareGl) {
      renderer.setPixelRatio(0.55);
    } else {
      const baseDpr = Math.min(window.devicePixelRatio || 1, hwBudget.maxDpr);
      const scale = Math.max(0.55, Math.min(1.0, currentGraphics.renderScale));
      renderer.setPixelRatio(baseDpr * scale);
    }
    if (rtxPipeline) {
      const isRainy = currentWeather === 'rain' || currentWeather === 'thunderstorm';
      rtxPipeline.setSettings(currentGraphics, isIndoors, isRainy ? 0.34 : 0.16);
      if (containerEl) {
        rtxPipeline.setSize(
          Math.max(1, containerEl.clientWidth),
          Math.max(1, containerEl.clientHeight),
          renderer.getPixelRatio()
        );
      }
    }
    const desiredFar =
      currentGraphics.drawDistance === 'short'
        ? 1450
        : currentGraphics.drawDistance === 'medium'
        ? 2200
        : 3200;
    const targetFar = Math.min(hwBudget.cameraFar, desiredFar);
    if (Math.abs(camera.far - targetFar) > 10) {
      camera.far = targetFar;
      camera.updateProjectionMatrix();
    }
    trafficCtrl?.setDensity(currentGraphics.density);
    if (atmosphereRig) {
      // Avoid rendering multiple shadow maps when CSM is active (CSM owns directional shadows on GPU)
      const csmActive = Boolean(rtxPipeline?.hasActiveCsmShadows);
      atmosphereRig.sunLight.castShadow =
        !isSoftwareGl && !csmActive && currentGraphics.shadows && currentGraphics.shadowQuality !== 'off';
    }
  }

  function handleResize() {
    if (!containerEl || !renderer || !camera) return;
    const w = Math.max(1, containerEl.clientWidth);
    const h = Math.max(1, containerEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    rtxPipeline?.setSize(w, h, renderer.getPixelRatio());
    // renderer.setSize clears the WebGL drawing buffer; immediately repaint so mobile/viewport resizes never flash black
    if (isMounted && !isRenderPaused && !isBackgroundHidden && !contextLost && scene) {
      if (rtxPipeline && !isSoftwareGl) {
        rtxPipeline.render();
      } else {
        renderer.render(scene, camera);
      }
    }
  }

  function handleUserGestureUnlock() {
    if (isBackgroundHidden || isRenderPaused) return;
    worldAudio.unlock();
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!isBackgroundHidden && !isRenderPaused) {
      worldAudio.unlock();
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    keys.add(code);

    if (code === 'Escape' && cutsceneCtrl.isActive()) {
      cutsceneCtrl.cancel();
      return;
    }

    if (code === 'KeyF' && !e.repeat) {
      if (cutsceneCtrl.isActive()) {
        cutsceneCtrl.cancel();
      }
      if (isIndoors) {
        callbacks.onInteractRequest?.();
      } else if (inVehicle) {
        exitVehicleInternal();
        callbacks.onToggleVehicleRequest?.(false);
      } else {
        const res = enterOrSummonVehicleInternal();
        callbacks.onToggleVehicleRequest?.(res.inVehicle);
      }
    } else if (code === 'KeyE' && !e.repeat) {
      callbacks.onInteractRequest?.();
    } else if ((code === 'KeyM' || code === 'KeyP') && !e.repeat) {
      callbacks.onPhoneRequest?.();
    } else if (code === 'KeyC' && !e.repeat && inVehicle && !isIndoors) {
      cycleCameraModeInternal();
    } else if (code === 'KeyL' && !e.repeat && inVehicle && !isIndoors) {
      vehicleCtrl?.toggleHeadlights();
    } else if (code === 'KeyK' && !e.repeat && inVehicle && !isIndoors) {
      callbacks.onToggleEngineRequest?.();
    } else if (code === 'KeyN' && !e.repeat && inVehicle && !isIndoors) {
      vehicleCtrl?.toggleNeutralGear();
    } else if (code === 'KeyR' && !e.repeat && inVehicle && !isIndoors) {
      vehicleCtrl?.recoverFlippedVehicle();
    } else if (code === 'KeyH' && !e.repeat && !isIndoors) {
      if (inVehicle) {
        worldAudio.playHorn();
      } else if (latestPose.nearTrafficCar) {
        callbacks.onStealVehicleRequest?.(latestPose.nearTrafficCar);
      }
    }
  }

  function handleKeyUp(e: KeyboardEvent) {
    keys.delete(e.code);
  }

  function handleWindowBlur() {
    keys.clear();
  }

  function pauseForBackground() {
    isBackgroundHidden = true;
    keys.clear();
    extMoveX = 0;
    extMoveY = 0;
    extSprint = false;
    extJump = false;
    extSteer = 0;
    extThrottle = 0;
    extBrake = false;
    extNos = false;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(timerId);
    window.clearTimeout(backgroundCompactTimer);
    rafId = 0;
    timerId = 0;
    backgroundCompactTimer = 0;
    hwMonitor?.suspendForBackground();
    worldAudio.suspendForBackground();
    chunkStreamer?.setBackgroundPaused(true);
    assetLibrary.releaseIdleDecoders();
    try {
      renderer?.getContext()?.flush();
    } catch {
      // ignore if context already lost
    }
    backgroundCompactTimer = window.setTimeout(() => {
      backgroundCompactTimer = 0;
      if (!isBackgroundHidden || !isMounted || contextLost || !renderer) return;
      try {
        renderer.setSize(1, 1, false);
        renderer.renderLists.dispose();
        chunkStreamer?.pauseWorkers();
        isBackbufferCompacted = true;
      } catch {
        // ignore compaction errors
      }
    }, 12_000);
  }

  function resumeFromBackground() {
    window.clearTimeout(backgroundCompactTimer);
    backgroundCompactTimer = 0;
    isBackgroundHidden = false;
    if (!isMounted || contextLost) return;
    hwMonitor?.resumeFromBackground();
    chunkStreamer?.setBackgroundPaused(false);
    if (isBackbufferCompacted) {
      isBackbufferCompacted = false;
      handleResize();
    }
    lastFrameMs = performance.now();
    if (!isRenderPaused) {
      worldAudio.resumeFromBackground();
      scheduleNextFrame();
    }
  }

  function handleVisibilityChange() {
    if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
      pauseForBackground();
    } else {
      resumeFromBackground();
    }
  }

  function handlePageHide(e: PageTransitionEvent) {
    pauseForBackground();
    if (!e.persisted) {
      unmountInternal(true);
    }
  }

  function handlePageShow() {
    if (typeof document === 'undefined' || !document.hidden) {
      resumeFromBackground();
    }
  }

  function handleFreeze() {
    pauseForBackground();
  }

  function enterOrSummonVehicleInternal(): { inVehicle: boolean; summoned: boolean } {
    if (isIndoors || !vehicleCtrl) return { inVehicle: false, summoned: false };
    worldAudio.unlock();
    const dist = Math.hypot(playerWorldX - vehicleCtrl.position.x, playerWorldZ - vehicleCtrl.position.z);
    let summoned = false;
    if (dist > 8) {
      if (drivingClaimedTrafficCar) {
        // Restore player's owned garage vehicle appearance cleanly when summoning owned car
        drivingClaimedTrafficCar = false;
        vehicleCtrl.setAppearance(pendingCarColor, pendingCarStyle, pendingCarTopSpeed, pendingCarTuning, pendingCarModelId);
      }
      const sx = playerWorldX + Math.cos(playerHeading) * 3.5;
      const sz = playerWorldZ - Math.sin(playerHeading) * 3.5;
      const rq = queryMegaRoadField(sx, sz, playerWorldY);
      vehicleCtrl.syncTransform(sx, sz, playerHeading, true, rq.groundY);
      summoned = true;
    }
    inVehicle = true;
    prevInWater = false;
    vehicleCtrl.toggleEngine(true);
    camOrbitYaw = 0;
    playerCtrl?.triggerActionAnim('enter_car', 0.45);
    latestPose = {
      ...latestPose,
      inVehicle: true,
      engineOn: vehicleCtrl.engineOn,
      x: vehicleCtrl.position.x,
      z: vehicleCtrl.position.z,
      carX: vehicleCtrl.position.x,
      carZ: vehicleCtrl.position.z,
    };
    return { inVehicle: true, summoned };
  }

  function getVisualRoadLift(rq: {
    onRoad: boolean;
    isElevatedDeck: boolean;
    roadKind: string;
  }): number {
    if (rq.isElevatedDeck) return 0.04;
    if (!rq.onRoad) return 0;
    if (
      rq.roadKind === 'motorway' ||
      rq.roadKind === 'tollway' ||
      rq.roadKind === 'coastal_highway' ||
      rq.roadKind === 'causeway'
    ) {
      return 0.18;
    }
    if (rq.roadKind === 'cbd_avenue') return 0.095;
    return 0.08;
  }

  function exitVehicleInternal() {
    if (!inVehicle || !vehicleCtrl) return;
    inVehicle = false;
    prevInWater = false;
    activeVehicleThrottle = 0;
    const rightX = Math.cos(vehicleCtrl.heading);
    const rightZ = -Math.sin(vehicleCtrl.heading);
    playerWorldX = vehicleCtrl.position.x + rightX * 1.95;
    playerWorldZ = vehicleCtrl.position.z + rightZ * 1.95;
    const rq = queryMegaRoadField(playerWorldX, playerWorldZ, vehicleCtrl.position.y);
    playerWorldY = rq.groundY + getVisualRoadLift(rq);
    playerHeading = vehicleCtrl.heading;
    onFootCamYaw = vehicleCtrl.heading;
    camOrbitYaw = 0;
    playerVelY = 0;
    playerGrounded = true;
    playerCtrl?.triggerActionAnim('exit_car', 0.55);
    vehicleCtrl.setCockpitView(false);
    latestPose = {
      ...latestPose,
      inVehicle: false,
      x: playerWorldX,
      z: playerWorldZ,
      carX: vehicleCtrl.position.x,
      carZ: vehicleCtrl.position.z,
      speedKmH: 0,
    };
  }

  function cycleCameraModeInternal(): CameraMode {
    cameraMode = nextDrivingCameraMode(cameraMode);
    vehicleCtrl?.setCockpitView(cameraMode === 'cockpit');
    return cameraMode;
  }

  function stepSimulation(dt: number) {
    nowSec += dt;
    const isNight = hourFloat < 5.5 || hourFloat > 19.2;
    refreshHdriIfNeeded();

    const sigPhase = nowSec % 26;
    const signalGreenNS = sigPhase < 13;
    const signalYellow = (sigPhase >= 11 && sigPhase < 13) || sigPhase >= 24;

    const cutsceneActive = cutsceneCtrl.isActive();
    const kForward = !cutsceneActive && (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0;
    const kBackward = !cutsceneActive && (keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0;
    const kLeft = !cutsceneActive && (keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0;
    const kRight = !cutsceneActive && (keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0;
    const kSprint = !cutsceneActive && (keys.has('ShiftLeft') || keys.has('ShiftRight') || extSprint);
    const kJump = !cutsceneActive && (keys.has('Space') || extJump);
    const kHandbrake = cutsceneActive || keys.has('Space') || extBrake;
    const kNos = !cutsceneActive && (keys.has('ShiftLeft') || keys.has('ShiftRight') || extNos);

    const origNow = !isIndoors && chunkStreamer ? chunkStreamer.getOrigin() : { x: 0, z: 0 };
    let framePlayerRoadQ: ReturnType<typeof queryMegaRoadField> | null = null;

    if (isIndoors) {
      const moveFwd = kForward - kBackward - extMoveY;
      const moveRight = kRight - kLeft + extMoveX;
      const moveVec = computeOnFootMoveVector(onFootCamYaw, moveFwd, moveRight);

      const activeHouse = !activeVenueInterior && houseBuilder;
      const maxWalkSpeed = kSprint ? 5.2 : 3.1;

      if (moveVec.mag > 0.08) {
        playerSpeed = THREE.MathUtils.damp(playerSpeed, maxWalkSpeed * moveVec.mag, 12, dt);
        playerWorldX += moveVec.dirX * playerSpeed * dt;
        playerWorldZ += moveVec.dirZ * playerSpeed * dt;

        let diff = moveVec.targetHeading - playerHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerHeading += diff * Math.min(1, dt * 12);
      } else {
        playerSpeed = THREE.MathUtils.damp(playerSpeed, 0, 14, dt);
      }

      if (activeHouse && houseBuilder) {
        const resolved = resolveCircleBuildingCollisions(playerWorldX, playerWorldZ, 0.38, houseBuilder.colliders);
        playerWorldX = Math.max(houseBuilder.bounds.minX, Math.min(houseBuilder.bounds.maxX, resolved.x));
        playerWorldZ = Math.max(houseBuilder.bounds.minZ, Math.min(houseBuilder.bounds.maxZ, resolved.z));
      } else if (venueBuilder) {
        playerWorldX = Math.max(-14, Math.min(14, playerWorldX));
        playerWorldZ = Math.max(-14, Math.min(14, playerWorldZ));
      }

      const floorY =
        activeHouse && houseBuilder
          ? houseBuilder.getFloorHeightAt(playerWorldX, playerWorldZ, playerWorldY, currentHomeHasSecondFloor)
          : 0;

      if (kJump && playerGrounded) {
        playerVelY = 4.9;
        playerGrounded = false;
      }
      playerVelY -= 14.5 * dt;
      playerWorldY += playerVelY * dt;
      if (playerWorldY <= floorY) {
        playerWorldY = floorY;
        playerVelY = 0;
        playerGrounded = true;
      }

      if (activeHouse && houseBuilder) {
        houseBuilder.update(dt, nowSec, hourFloat, currentWeather, playerWorldX, playerWorldY, playerWorldZ);
      }
      playerCtrl?.updateExternalPose(
        dt,
        playerWorldX,
        playerWorldY,
        playerWorldZ,
        playerHeading,
        playerSpeed,
        playerGrounded,
        kSprint,
        0,
        0
      );
    } else if (inVehicle && vehicleCtrl) {
      const throttle = Math.max(-1, Math.min(1, kForward - kBackward + extThrottle));
      activeVehicleThrottle = throttle;
      // Progressive speed-sensitive analog steering (weighted turn-in + high-speed precision + caster return!)
      const rawSteerInput = Math.max(-1, Math.min(1, kRight - kLeft + extSteer));
      const steerInput = cutsceneActive
        ? 0
        : stepProgressiveSteering(
            progressiveSteerState,
            rawSteerInput,
            vehicleCtrl.speed,
            vehicleCtrl.slipAngleDeg,
            dt,
            Math.abs(extSteer) > 0.01
          );
      lastAppliedSteerInput = steerInput;

      const roadQPre = queryMegaRoadField(vehicleCtrl.position.x, vehicleCtrl.position.z, vehicleCtrl.position.y);
      const inWaterNow = roadQPre.surfaceType === 'water';
      if (inWaterNow && !prevInWater && Math.abs(vehicleCtrl.speed) > 4.5) {
        worldAudio.playWaterSplash();
      }
      prevInWater = inWaterNow;

      if (roadQPre.surfaceType === 'asphalt') {
        vehicleCtrl.setSurfacePhysics(1.0, 0.0);
      } else if (roadQPre.surfaceType === 'laterite') {
        vehicleCtrl.setSurfacePhysics(0.76, 0.08);
      } else if (roadQPre.surfaceType === 'concrete') {
        vehicleCtrl.setSurfacePhysics(0.94, 0.02);
      } else if (roadQPre.surfaceType === 'sand') {
        vehicleCtrl.setSurfacePhysics(0.64, 0.34);
      } else if (roadQPre.surfaceType === 'water') {
        vehicleCtrl.setSurfacePhysics(0.54, 0.46);
      } else {
        vehicleCtrl.setSurfacePhysics(0.82, 0.14);
      }

      const prevVehX = vehicleCtrl.position.x;
      const prevVehZ = vehicleCtrl.position.z;
      const maxBound = WORLD_HALF_EXTENT_M - 150;
      vehicleCtrl.update(
        dt,
        {
          steer: steerInput,
          throttle: cutsceneActive ? 0 : throttle,
          brake: kHandbrake,
          nos: kNos,
        },
        true,
        {
          bounds: { minX: -maxBound, maxX: maxBound, minZ: -maxBound, maxZ: maxBound },
          getGroundY: getMegaGroundY,
          renderOriginX: origNow.x,
          renderOriginZ: origNow.z,
        }
      );

      // Exact 2D SAT OBB Building, Roundabout & Analytical Bridge/Tollway/Waterfront Collisions!
      // Uses !roadQPost.isElevatedDeck instead of y < 3.5 so highland buildings keep full collisions
      // while elevated tollways & bridges stay independent from ground buildings underneath.
      {
        let nx = vehicleCtrl.position.x;
        let nz = vehicleCtrl.position.z;
        const halfExtents = vehicleCtrl.getBoundingHalfExtents();
        const movedSq = (nx - prevVehX) * (nx - prevVehX) + (nz - prevVehZ) * (nz - prevVehZ);
        const roadQPost = movedSq < 0.0025 ? roadQPre : queryMegaRoadField(nx, nz, vehicleCtrl.position.y);
        framePlayerRoadQ = roadQPost;

        let hitNormalX = 0;
        let hitNormalZ = 0;
        let hitLabelTh: string | null = null;

        if (chunkStreamer && !roadQPost.isElevatedDeck) {
          const roundRes = resolveRoundaboutCircleCollision(nx, nz, halfExtents.halfW + 0.04);
          if (roundRes.collided) {
            nx = roundRes.x;
            nz = roundRes.z;
            hitNormalX = roundRes.normalX;
            hitNormalZ = roundRes.normalZ;
            hitLabelTh = 'ขอบวงเวียนอนุสาวรีย์';
          }

          const allVehCols = chunkStreamer.getActiveColliders();
          syncColliderIndex(allVehCols);
          const localVehCols = colliderIndex.queryRadiusInto(
            nx,
            nz,
            halfExtents.halfL + 14,
            localVehColsScratch
          );
          const houseVehCols = walkInHouseMgr ? walkInHouseMgr.getVehicleColliders() : null;
          let combinedVehCols: readonly CityBoxCollider[] = localVehCols;
          if (houseVehCols && houseVehCols.length > 0) {
            vehCombinedColsScratch.length = 0;
            for (let ci = 0; ci < localVehCols.length; ci++) {
              vehCombinedColsScratch.push(localVehCols[ci]);
            }
            for (let ci = 0; ci < houseVehCols.length; ci++) {
              vehCombinedColsScratch.push(houseVehCols[ci]);
            }
            combinedVehCols = vehCombinedColsScratch;
          }
          const obbRes = resolveVehicleObbBuildingCollisions(
            nx,
            nz,
            vehicleCtrl.heading,
            halfExtents.halfW,
            halfExtents.halfL,
            combinedVehCols
          );
          if (obbRes.collided) {
            nx = obbRes.x;
            nz = obbRes.z;
            hitNormalX = obbRes.normalX;
            hitNormalZ = obbRes.normalZ;
            hitLabelTh = 'ผนังอาคาร';
          }
        }

        const safetyRes = resolveWorldSafetyBoundaries(
          nx,
          nz,
          vehicleCtrl.position.y,
          halfExtents.halfW,
          prevVehX,
          prevVehZ
        );
        if (safetyRes.collided) {
          nx = safetyRes.x;
          nz = safetyRes.z;
          hitNormalX = safetyRes.normalX;
          hitNormalZ = safetyRes.normalZ;
          hitLabelTh = safetyRes.barrierLabelTh ?? 'แนวกั้นขอบทาง';
        }

        if (hitLabelTh) {
          const velXZ = vehicleCtrl.getVelocityXZ();
          const wallResp = computeWallCollisionResponse({
            vx: velXZ.vx,
            vz: velXZ.vz,
            normalX: hitNormalX,
            normalZ: hitNormalZ,
            nowSec,
            lastDamageSec: lastWallDamageSec,
            lastAudioSec: lastWallAudioSec,
          });
          const gy = getMegaGroundY(nx, nz, vehicleCtrl.position.y);
          vehicleCtrl.applyWallCollision(nx, nz, hitNormalX, hitNormalZ, gy, wallResp.vx, wallResp.vz);
          if (wallResp.playSound) {
            lastWallAudioSec = nowSec;
            worldAudio.playCrash(wallResp.soundIntensity);
            triggerCameraTrauma(drivingCamState, Math.min(0.75, 0.25 + wallResp.soundIntensity * 0.42));
          }
          if (wallResp.damage > 0) {
            lastWallDamageSec = nowSec;
            vehicleCtrl.applyImpactDeformation(
              -hitNormalX * 0.55,
              -hitNormalZ * 0.75,
              Math.min(0.45, wallResp.damage / 26)
            );
            callbacks.onPropImpact?.(wallResp.damage, hitLabelTh);
          }
        }
      }

      // Subtle landing camera impact thump when touching down from a jump
      if (prevVehicleAirborne && !vehicleCtrl.airborne) {
        triggerCameraTrauma(drivingCamState, 0.36);
      }
      prevVehicleAirborne = vehicleCtrl.airborne;

      // Continuous 3D Ribbon Tire Skidmarks + World-Space Volumetric Tire Smoke anchored at exact 4-wheel contact patches!
      {
        const onGround = !vehicleCtrl.airborne && !vehicleCtrl.isFlipped;
        const absSlipDeg = Math.abs(vehicleCtrl.slipAngleDeg);
        const slipIntensity = Math.min(
          1,
          Math.max(
            vehicleCtrl.wheelSlipRatio,
            absSlipDeg > 7 ? (absSlipDeg - 7) / 28 : 0,
            vehicleCtrl.isBurnout ? 0.95 : 0
          )
        );
        const emitSkid =
          onGround &&
          (vehicleCtrl.isDrifting ||
            vehicleCtrl.isBurnout ||
            absSlipDeg > 8.5 ||
            vehicleCtrl.wheelSlipRatio > 0.28 ||
            (kHandbrake && Math.abs(vehicleCtrl.speed) > 5));

        vehicleCtrl.getWheelContactWorldPositions(wheelContactsScratch);
        const rightX = Math.cos(vehicleCtrl.heading);
        const rightZ = -Math.sin(vehicleCtrl.heading);
        const isBikeStyle = vehicleCtrl.bodyStyle === 'bike';
        const isAwd = vehicleCtrl.drivetrain === 'awd';
        const skidWidth = isBikeStyle ? 0.08 : 0.15;

        if (ribbonSkids) {
          if (emitSkid) {
            const frontEmit = !isBikeStyle && (isAwd || vehicleCtrl.absActive || absSlipDeg > 16);
            ribbonSkids.updateWheelSample(
              0,
              frontEmit,
              wheelContactsScratch[0].wx,
              wheelContactsScratch[0].wy,
              wheelContactsScratch[0].wz,
              rightX,
              rightZ,
              slipIntensity * 0.75,
              origNow.x,
              origNow.z,
              skidWidth
            );
            ribbonSkids.updateWheelSample(
              1,
              frontEmit,
              wheelContactsScratch[1].wx,
              wheelContactsScratch[1].wy,
              wheelContactsScratch[1].wz,
              rightX,
              rightZ,
              slipIntensity * 0.75,
              origNow.x,
              origNow.z,
              skidWidth
            );
            ribbonSkids.updateWheelSample(
              2,
              true,
              wheelContactsScratch[2].wx,
              wheelContactsScratch[2].wy,
              wheelContactsScratch[2].wz,
              rightX,
              rightZ,
              slipIntensity,
              origNow.x,
              origNow.z,
              skidWidth
            );
            ribbonSkids.updateWheelSample(
              3,
              !isBikeStyle,
              wheelContactsScratch[3].wx,
              wheelContactsScratch[3].wy,
              wheelContactsScratch[3].wz,
              rightX,
              rightZ,
              slipIntensity,
              origNow.x,
              origNow.z,
              skidWidth
            );
          } else {
            ribbonSkids.breakAllTrails();
          }
        }

        if (tireSmokeSys) {
          const emitSmoke =
            onGround &&
            (vehicleCtrl.isBurnout ||
              (vehicleCtrl.isDrifting && slipIntensity > 0.24) ||
              (absSlipDeg > 12 && Math.abs(vehicleCtrl.speed) > 6));
          smokeWheelScratch.length = 0;
          if (emitSmoke) {
            smokeWheelScratch.push(wheelContactsScratch[2]);
            if (!isBikeStyle) smokeWheelScratch.push(wheelContactsScratch[3]);
            if (isAwd && !isBikeStyle && (vehicleCtrl.isBurnout || slipIntensity > 0.65)) {
              smokeWheelScratch.push(wheelContactsScratch[0], wheelContactsScratch[1]);
            }
          }
          const isDusty = roadQPre.surfaceType === 'laterite' || roadQPre.surfaceType === 'sand';
          const carVel = vehicleCtrl.getVelocityXZ();
          tireSmokeSys.update(dt, origNow.x, origNow.z, {
            active: emitSmoke,
            intensity: slipIntensity,
            carVx: carVel.vx,
            carVz: carVel.vz,
            wheels: smokeWheelScratch,
            tintHex: isDusty ? 0xd6b588 : 0xe2e8f0,
          });
        }
      }

      playerWorldX = vehicleCtrl.position.x;
      playerWorldY = vehicleCtrl.position.y;
      playerWorldZ = vehicleCtrl.position.z;
      playerHeading = vehicleCtrl.heading;

      const nearToll = findNearbyTollPlaza(vehicleCtrl.position.x, vehicleCtrl.position.z, 18);
      if (nearToll) {
        const lastPassed = tollCooldownMap.get(nearToll.id) ?? -999;
        if (nowSec - lastPassed > 12) {
          tollCooldownMap.set(nearToll.id, nowSec);
          callbacks.onTollPlazaPassed?.(nearToll.nameTh, nearToll.feeThb);
        }
      }
    } else {
      activeVehicleThrottle = 0;
      lastAppliedSteerInput = 0;
      prevInWater = false;
      prevVehicleAirborne = false;
      ribbonSkids?.breakAllTrails();
      tireSmokeSys?.update(dt, origNow.x, origNow.z);
      // Outdoor On-Foot Exploration (Decoupled onFootCamYaw — NEVER spins in circles!)
      const moveFwd = kForward - kBackward - extMoveY;
      const moveRight = kRight - kLeft + extMoveX;
      const moveVec = computeOnFootMoveVector(onFootCamYaw, moveFwd, moveRight);
      const maxWalkSpeed = kSprint ? 6.8 : 3.6;

      if (moveVec.mag > 0.08) {
        playerSpeed = THREE.MathUtils.damp(playerSpeed, maxWalkSpeed * moveVec.mag, 12, dt);
        const prevFootX = playerWorldX;
        const prevFootZ = playerWorldZ;
        let nextX = playerWorldX + moveVec.dirX * playerSpeed * dt;
        let nextZ = playerWorldZ + moveVec.dirZ * playerSpeed * dt;

        const roadQFoot = queryMegaRoadField(nextX, nextZ, playerWorldY);
        if (chunkStreamer && !roadQFoot.isElevatedDeck) {
          const allCols = chunkStreamer.getActiveColliders();
          syncColliderIndex(allCols);
          const roundRes = resolveRoundaboutCircleCollision(nextX, nextZ, 0.45);
          const localCols = colliderIndex.queryRadiusInto(
            roundRes.x,
            roundRes.z,
            18,
            localFootColsScratch
          );
          const houseWallCols = walkInHouseMgr ? walkInHouseMgr.getWallColliders() : null;
          let footCols: readonly CityBoxCollider[] = localCols;
          if (houseWallCols && houseWallCols.length > 0) {
            footCombinedColsScratch.length = 0;
            for (let ci = 0; ci < localCols.length; ci++) {
              footCombinedColsScratch.push(localCols[ci]);
            }
            for (let ci = 0; ci < houseWallCols.length; ci++) {
              footCombinedColsScratch.push(houseWallCols[ci]);
            }
            footCols = footCombinedColsScratch;
          }
          const res = resolveCircleBuildingCollisions(roundRes.x, roundRes.z, 0.45, footCols);
          nextX = res.x;
          nextZ = res.z;
        }
        const footSafe = resolveWorldSafetyBoundaries(nextX, nextZ, playerWorldY, 0.45, prevFootX, prevFootZ);
        playerWorldX = footSafe.x;
        playerWorldZ = footSafe.z;

        let diff = moveVec.targetHeading - playerHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerHeading += diff * Math.min(1, dt * 12);
      } else {
        playerSpeed = THREE.MathUtils.damp(playerSpeed, 0, 14, dt);
      }

      const roadQ = queryMegaRoadField(playerWorldX, playerWorldZ, playerWorldY);
      framePlayerRoadQ = roadQ;
      const groundY = Math.max(-1.0, roadQ.groundY) + getVisualRoadLift(roadQ);

      if (kJump && playerGrounded) {
        playerVelY = 5.4;
        playerGrounded = false;
      }
      playerVelY -= 15.0 * dt;
      playerWorldY += playerVelY * dt;
      if (playerWorldY <= groundY) {
        playerWorldY = groundY;
        playerVelY = 0;
        playerGrounded = true;
      }

      // Keep parked vehicle idling smoothly when player is on foot
      if (vehicleCtrl) {
        vehicleCtrl.update(
          dt,
          { steer: 0, throttle: 0, brake: true, nos: false },
          false,
          {
            bounds: {
              minX: -(WORLD_HALF_EXTENT_M - 150),
              maxX: WORLD_HALF_EXTENT_M - 150,
              minZ: -(WORLD_HALF_EXTENT_M - 150),
              maxZ: WORLD_HALF_EXTENT_M - 150,
            },
            getGroundY: getMegaGroundY,
            renderOriginX: origNow.x,
            renderOriginZ: origNow.z,
          }
        );
      }

      playerCtrl?.updateExternalPose(
        dt,
        playerWorldX,
        playerWorldY,
        playerWorldZ,
        playerHeading,
        playerSpeed,
        playerGrounded,
        kSprint,
        origNow.x,
        origNow.z
      );
    }

    // 3. Stream 100km World Chunks + Exact-OBB Dense AI Traffic
    simFrameIdx++;
    const activeSpeedKmh = inVehicle && !isIndoors && vehicleCtrl ? Math.abs(vehicleCtrl.speed) * 3.6 : 0;
    const hsLod = computeHighSpeedDrivingLod(activeSpeedKmh);
    currentHsDprScale = hsLod.dprScale;
    if (camera && !isIndoors) {
      const desiredFarBase =
        currentGraphics.drawDistance === 'short'
          ? 1450
          : currentGraphics.drawDistance === 'medium'
          ? 2200
          : 3200;
      const baseMaxFar = Math.min(hwBudget.cameraFar, desiredFarBase);
      const targetFar = Math.max(850, baseMaxFar * hsLod.cameraFarScale);
      const nextFar = THREE.MathUtils.damp(camera.far, targetFar, 2.8, dt);
      if (Math.abs(camera.far - nextFar) > 22) {
        camera.far = nextFar;
        camera.updateProjectionMatrix();
      }
    }
    if (renderer && !isSoftwareGl) {
      const isMobileShadowProfile =
        hwBudget.profile === 'xiaomi_pad6' || hwBudget.profile === 'mobile_tablet';
      const effectiveShadowStride = isMobileShadowProfile
        ? Math.max(2, hsLod.shadowUpdateStride)
        : hsLod.shadowUpdateStride;
      if (effectiveShadowStride <= 1) {
        renderer.shadowMap.autoUpdate = true;
      } else {
        renderer.shadowMap.autoUpdate = false;
        if (simFrameIdx % effectiveShadowStride === 0) {
          renderer.shadowMap.needsUpdate = true;
        }
      }
    }

    if (!isIndoors && chunkStreamer) {
      const driveHeading = inVehicle && vehicleCtrl ? vehicleCtrl.heading : playerHeading;
      chunkStreamer.update(
        dt,
        nowSec,
        playerWorldX,
        playerWorldZ,
        isNight,
        signalGreenNS,
        signalYellow,
        {
          fwdX: Math.sin(driveHeading),
          fwdZ: Math.cos(driveHeading),
          speedKmh: activeSpeedKmh,
        }
      );
      const orig = chunkStreamer.getOrigin();

      const pVxNow = inVehicle && vehicleCtrl ? Math.sin(vehicleCtrl.heading) * vehicleCtrl.speed : Math.sin(playerHeading) * playerSpeed;
      const pVzNow = inVehicle && vehicleCtrl ? Math.cos(vehicleCtrl.heading) * vehicleCtrl.speed : Math.cos(playerHeading) * playerSpeed;
      const pSpdNow = inVehicle && vehicleCtrl ? vehicleCtrl.speed : playerSpeed;

      const halfExtents = vehicleCtrl
        ? vehicleCtrl.getBoundingHalfExtents()
        : { halfW: 0.86, halfL: 1.98 };
      if (trafficCtrl) {
        const activeHeading = inVehicle && vehicleCtrl ? vehicleCtrl.heading : playerHeading;
        const hit = trafficCtrl.update(
          dt,
          playerWorldX,
          playerWorldZ,
          playerWorldY,
          activeHeading,
          inVehicle,
          orig.x,
          orig.z,
          isNight,
          signalGreenNS,
          halfExtents.halfW,
          halfExtents.halfL,
          pVxNow,
          pVzNow,
          chunkStreamer.getActiveColliders(),
          streetLifeMgr ? streetLifeMgr.getActivePoliceUnits() : [],
          streetLifeMgr ? streetLifeMgr.getPedestrianPositions() : []
        );
        if (hit.hitTraffic && inVehicle && vehicleCtrl) {
          // Separate overlap cleanly WITHOUT pre-zeroing incoming velocity, then transfer true two-way elastic momentum & dent!
          const sepX = vehicleCtrl.position.x + hit.normalX * (hit.overlap + 0.08);
          const sepZ = vehicleCtrl.position.z + hit.normalZ * (hit.overlap + 0.08);
          const gy = getMegaGroundY(sepX, sepZ, vehicleCtrl.position.y);
          vehicleCtrl.separatePosition(sepX, sepZ, gy);
          vehicleCtrl.applyVehicleImpactImpulse(
            hit.otherX,
            hit.otherZ,
            hit.otherVx,
            hit.otherVz,
            hit.otherMassRatio
          );
          const crashInt = Math.max(0.32, Math.min(1.15, (hit.impactDamage || 10) / 20));
          worldAudio.playCrash(crashInt);
          triggerCameraTrauma(drivingCamState, Math.min(0.85, 0.28 + crashInt * 0.45));
          callbacks.onTrafficCollision?.(false, hit.impactDamage, hit.fault, hit.heatDelta);
        }
      }

      const skipPedFrame = hsLod.pauseDistantPeds && currentWantedLevel === 0 && simFrameIdx % 2 === 1;
      if (streetLifeMgr) {
        if (skipPedFrame) {
          accumPedDt += dt;
        } else {
          const pedDt = dt + accumPedDt;
          accumPedDt = 0;
          const lifeRes = streetLifeMgr.update(
            pedDt,
            nowSec,
            playerWorldX,
            playerWorldY,
            playerWorldZ,
            pVxNow,
            pVzNow,
            pSpdNow,
            inVehicle,
            currentWantedLevel,
            orig.x,
            orig.z,
            isNight,
            chunkStreamer.getActiveColliders(),
            signalGreenNS,
            hourFloat,
            currentWeather,
            trafficCtrl ? trafficCtrl.getTrafficPositions() : []
          );
        if (lifeRes.pedHit) {
          callbacks.onPedestrianHit?.(lifeRes.pedHit);
        }
        if (lifeRes.nearestPoliceDist < 55) {
          callbacks.onPoliceNear?.(lifeRes.nearestPoliceDist);
        }
        if (lifeRes.ramImpact && inVehicle && vehicleCtrl) {
          const ri = lifeRes.ramImpact;
          const sepX = vehicleCtrl.position.x + ri.normalX * (ri.overlap + 0.08);
          const sepZ = vehicleCtrl.position.z + ri.normalZ * (ri.overlap + 0.08);
          const gy = getMegaGroundY(sepX, sepZ, vehicleCtrl.position.y);
          vehicleCtrl.separatePosition(sepX, sepZ, gy);
          vehicleCtrl.applyVehicleImpactImpulse(ri.otherX, ri.otherZ, ri.otherVx, ri.otherVz, ri.massRatio);
          triggerCameraTrauma(drivingCamState, 0.52);
        }
        if (lifeRes.tireShot && inVehicle && vehicleCtrl) {
          const res = vehicleCtrl.damageWheelTire(lifeRes.tireShot.wheelIndex, lifeRes.tireShot.damage);
          worldAudio.playCrash(res.blownNow ? 0.95 : 0.42);
          callbacks.onTireShot?.({
            wheelIndex: lifeRes.tireShot.wheelIndex,
            blownNow: res.blownNow,
            blownCount: res.blownCount,
          });
        }
        if (inVehicle && vehicleCtrl) {
          const engineDmgEvents = vehicleCtrl.consumeEngineDamageEvents();
          for (const ev of engineDmgEvents) {
            if (ev.reason === 'money_shift') {
              worldAudio.playCrash(ev.blown ? 1.15 : 0.78);
              worldAudio.playBackfirePop();
            }
            callbacks.onEngineDamage?.(ev);
          }
        }
        if (lifeRes.policeRamDamage > 0) {
          callbacks.onPoliceRam?.(lifeRes.policeRamDamage);
        }
        if (lifeRes.policeEvaded) {
          callbacks.onPoliceEvaded?.();
        }
        if (lifeRes.policeArrested && currentWantedLevel > 0) {
          callbacks.onPoliceArrested?.();
        }
        }
      }

      if (companionMgr) {
        companionMgr.update(
          dt,
          nowSec,
          playerWorldX,
          playerWorldY,
          playerWorldZ,
          inVehicle,
          orig.x,
          orig.z,
          getMegaGroundY
        );
      }

      if (walkInHouseMgr) {
        walkInHouseMgr.update(dt, playerWorldX, playerWorldZ, orig.x, orig.z);
      }

      if (stuntJumpMgr) {
        const vehX = inVehicle && vehicleCtrl ? vehicleCtrl.position.x : playerWorldX;
        const vehY = inVehicle && vehicleCtrl ? vehicleCtrl.position.y : playerWorldY;
        const vehZ = inVehicle && vehicleCtrl ? vehicleCtrl.position.z : playerWorldZ;
        const baseY = (framePlayerRoadQ ?? queryMegaRoadField(vehX, vehZ, vehY)).groundY;
        const stuntEv = stuntJumpMgr.update(
          dt,
          nowSec,
          orig.x,
          orig.z,
          inVehicle,
          vehX,
          vehY,
          vehZ,
          vehicleCtrl ? vehicleCtrl.speed : 0,
          vehicleCtrl ? vehicleCtrl.airborne : false,
          baseY,
          (vy) => {
            vehicleCtrl?.launchVehicle(vy);
            worldAudio.playBoostEngage(vehicleCtrl?.isElectric ?? false);
          }
        );
        if (stuntEv) {
          callbacks.onStuntJump?.(stuntEv);
        }
      }
    }

    syncRenderTransforms();

    // Update continuous engine / EV / exhaust / tire screech / siren audio across both driving and non-driving states
    if (!isBackgroundHidden && !isRenderPaused) {
      try {
        const drivingActive = inVehicle && !isIndoors && Boolean(vehicleCtrl);
        worldAudio.updateVehicle(
        {
          inVehicle: drivingActive,
          engineOn: vehicleCtrl ? vehicleCtrl.engineOn : false,
          isEv: vehicleCtrl ? vehicleCtrl.isElectric : false,
          engineSwap: vehicleCtrl ? vehicleCtrl.engineSwap : 'stock',
          modelId: vehicleCtrl ? vehicleCtrl.modelId : undefined,
          bodyStyle: vehicleCtrl ? vehicleCtrl.bodyStyle : undefined,
          camStage: vehicleCtrl ? vehicleCtrl.camStage : 0,
          exhaustTune: vehicleCtrl ? vehicleCtrl.exhaustTune : 'street',
          evSoundProfile: vehicleCtrl ? vehicleCtrl.evSoundProfile : 'taycan_sport',
          rpm: vehicleCtrl ? vehicleCtrl.rpm : 900,
          redlineRpm: vehicleCtrl ? vehicleCtrl.redlineRpm : 7200,
          speedKmH: vehicleCtrl && drivingActive ? Math.abs(vehicleCtrl.speed) * 3.6 : 0,
          throttle: drivingActive ? activeVehicleThrottle : 0,
          boostPsi: vehicleCtrl && drivingActive ? vehicleCtrl.boostPsi : 0,
          nosActive: vehicleCtrl && drivingActive ? vehicleCtrl.nosActive : false,
          evBoostActive: vehicleCtrl && drivingActive ? vehicleCtrl.evBoostActive : false,
          evPowerKw: vehicleCtrl && drivingActive ? vehicleCtrl.evPowerKw : 0,
          wheelSlipRatio: vehicleCtrl && drivingActive ? vehicleCtrl.wheelSlipRatio : 0,
          isBurnout: vehicleCtrl && drivingActive ? vehicleCtrl.isBurnout : false,
          isRevving: vehicleCtrl && drivingActive ? vehicleCtrl.isRevving : false,
          isBackfiring: vehicleCtrl && drivingActive ? vehicleCtrl.isBackfiring : false,
          gear: vehicleCtrl && drivingActive ? vehicleCtrl.gear : 1,
          wantedLevel: isIndoors ? 0 : currentWantedLevel,
        },
        dt
        );
      } catch {
        // silent audio fallback
      }
    }

    // 4. Smooth GTA-Style Camera Update (Chase / Hood / Real GLB Cockpit)
    if (camera) {
      const orig = !isIndoors && chunkStreamer ? chunkStreamer.getOrigin() : { x: 0, z: 0 };
      const activeCarX = vehicleCtrl ? vehicleCtrl.position.x : playerWorldX;
      const activeCarY = vehicleCtrl ? vehicleCtrl.position.y : playerWorldY;
      const activeCarZ = vehicleCtrl ? vehicleCtrl.position.z : playerWorldZ;
      const activeCarSpeed = vehicleCtrl ? vehicleCtrl.speed : 0;
      const activeCarHeading = vehicleCtrl ? vehicleCtrl.heading : playerHeading;

      const focusX = (inVehicle && !isIndoors ? activeCarX : playerWorldX) - orig.x;
      const focusY = inVehicle && !isIndoors ? activeCarY : playerWorldY;
      const focusZ = (inVehicle && !isIndoors ? activeCarZ : playerWorldZ) - orig.z;

      if (inVehicle && !isIndoors && Math.abs(activeCarSpeed) > 3 && performance.now() - lastOrbitInputMs > 1800) {
        camOrbitYaw = THREE.MathUtils.damp(camOrbitYaw, 0, 2.8, dt);
      }

      if (cutsceneCtrl.isActive()) {
        cutsceneCtrl.updateAnchor({
          x: focusX,
          y: focusY,
          z: focusZ,
          heading: inVehicle && !isIndoors ? activeCarHeading : playerHeading,
        });
        const sample = cutsceneCtrl.step(dt);
        if (sample) {
          camPos.set(sample.pos.x, sample.pos.y, sample.pos.z);
          camLook.set(sample.look.x, sample.look.y, sample.look.z);
          camera.position.copy(camPos);
          camera.lookAt(camLook);
          if (Math.abs(camera.fov - sample.fov) > 0.05) {
            camera.fov = sample.fov;
            camera.updateProjectionMatrix();
          }
        }
      } else if (!isIndoors && inVehicle && vehicleCtrl) {
        const isPortrait = camera.aspect < 0.85;
        const velXZ = vehicleCtrl.getVelocityXZ();
        const roadQCam = framePlayerRoadQ ?? queryMegaRoadField(activeCarX, activeCarZ, activeCarY);
        const surfRough =
          roadQCam.surfaceType === 'laterite' || roadQCam.surfaceType === 'sand'
            ? 0.95
            : roadQCam.surfaceType === 'concrete'
            ? 0.35
            : 0.08;

        const camOut = stepDynamicDrivingCamera(drivingCamState, {
          mode: cameraMode,
          dt,
          nowSec,
          focusX,
          focusY,
          focusZ,
          heading: activeCarHeading,
          vx: velXZ.vx,
          vz: velXZ.vz,
          forwardSpeed: activeCarSpeed,
          lateralSpeed: vehicleCtrl.lateralSpeed,
          longG: vehicleCtrl.longG,
          latG: vehicleCtrl.latG,
          slipAngleDeg: vehicleCtrl.slipAngleDeg,
          steerInput: lastAppliedSteerInput,
          gear: vehicleCtrl.gear,
          nosActive: vehicleCtrl.nosActive,
          evBoostActive: vehicleCtrl.evBoostActive,
          isPortrait,
          orbitYaw: camOrbitYaw,
          orbitPitch: camOrbitPitch,
          surfaceRoughness: surfRough,
        });

        if (cameraMode === 'hood' || cameraMode === 'cockpit' || cameraMode === 'bumper') {
          vehicleCtrl.getCameraAnchorWorld(
            cameraMode,
            camAnchorPos,
            camAnchorLook,
            cameraMode === 'cockpit'
              ? {
                  offsetX: camOut.cockpitHeadOffsetX,
                  offsetZ: camOut.cockpitHeadOffsetZ,
                  lookApexYaw: camOut.cockpitLookApexYaw,
                }
              : undefined
          );
          camera.position.set(
            camAnchorPos.x + camOut.shakeX * 0.16,
            camAnchorPos.y + camOut.shakeY * 0.14,
            camAnchorPos.z
          );
          camera.lookAt(camAnchorLook);
          camera.rotateZ(camOut.rollBankRad);
        } else {
          let idealX = camOut.idealX;
          let idealZ = camOut.idealZ;
          if (colliderIndex.cellCount > 0) {
            const focusWorldX = focusX + orig.x;
            const focusWorldZ = focusZ + orig.z;
            const idealWorldX = idealX + orig.x;
            const idealWorldZ = idealZ + orig.z;
            const midX = (focusWorldX + idealWorldX) * 0.5;
            const midZ = (focusWorldZ + idealWorldZ) * 0.5;
            const distNow = Math.hypot(idealX - focusX, idealZ - focusZ);
            const camCols = colliderIndex.queryRadiusInto(midX, midZ, distNow * 0.55 + 2.5, camColsScratch);
            if (camCols.length > 0) {
              const camHit = resolveCameraWallCollision(
                focusWorldX,
                focusWorldZ,
                idealWorldX,
                idealWorldZ,
                camCols,
                0.65
              );
              if (camHit.clipped) {
                idealX = camHit.x - orig.x;
                idealZ = camHit.z - orig.z;
              }
            }
          }

          const dampRate = cameraMode === 'chase_close' ? 24.0 : 20.0;
          camPos.x = THREE.MathUtils.damp(camPos.x, idealX, dampRate, dt);
          camPos.y = THREE.MathUtils.damp(camPos.y, Math.max(focusY + 0.72, camOut.idealY), dampRate, dt);
          camPos.z = THREE.MathUtils.damp(camPos.z, idealZ, dampRate, dt);

          camLook.x = THREE.MathUtils.damp(camLook.x, camOut.lookX, 22, dt);
          camLook.y = THREE.MathUtils.damp(camLook.y, camOut.lookY, 22, dt);
          camLook.z = THREE.MathUtils.damp(camLook.z, camOut.lookZ, 22, dt);

          camera.position.set(camPos.x + camOut.shakeX, camPos.y + camOut.shakeY, camPos.z);
          camera.lookAt(camLook);
          camera.rotateZ(camOut.rollBankRad);
        }

        if (Math.abs(camera.fov - camOut.fov) > 0.04) {
          camera.fov = camOut.fov;
          camera.updateProjectionMatrix();
        }
      } else {
        const isPortrait = camera.aspect < 0.85;
        const dist = isIndoors ? 2.55 : isPortrait ? 4.8 : 4.0;
        const height = isIndoors ? 1.62 : isPortrait ? 2.2 : 1.98;
        const yaw = onFootCamYaw;
        const pitch = Math.max(-0.15, Math.min(0.68, camOrbitPitch));

        let idealX = focusX - Math.sin(yaw) * Math.cos(pitch) * dist;
        const idealY = focusY + height + Math.sin(pitch) * dist * 0.72;
        let idealZ = focusZ - Math.cos(yaw) * Math.cos(pitch) * dist;

        if (!isIndoors && colliderIndex.cellCount > 0) {
          const focusWorldX = focusX + orig.x;
          const focusWorldZ = focusZ + orig.z;
          const idealWorldX = idealX + orig.x;
          const idealWorldZ = idealZ + orig.z;
          const midX = (focusWorldX + idealWorldX) * 0.5;
          const midZ = (focusWorldZ + idealWorldZ) * 0.5;
          const camCols = colliderIndex.queryRadiusInto(midX, midZ, dist * 0.55 + 2.5, camColsScratch);
          if (camCols.length > 0) {
            const camHit = resolveCameraWallCollision(
              focusWorldX,
              focusWorldZ,
              idealWorldX,
              idealWorldZ,
              camCols,
              0.65
            );
            if (camHit.clipped) {
              idealX = camHit.x - orig.x;
              idealZ = camHit.z - orig.z;
            }
          }
        }

        const dampRate = isIndoors ? 10 : 8.5;
        camPos.x = THREE.MathUtils.damp(camPos.x, idealX, dampRate, dt);
        camPos.y = THREE.MathUtils.damp(camPos.y, Math.max(focusY + 0.85, idealY), dampRate, dt);
        camPos.z = THREE.MathUtils.damp(camPos.z, idealZ, dampRate, dt);

        camLook.x = THREE.MathUtils.damp(camLook.x, focusX, 12, dt);
        camLook.y = THREE.MathUtils.damp(camLook.y, focusY + 1.38, 12, dt);
        camLook.z = THREE.MathUtils.damp(camLook.z, focusZ, 12, dt);

        camera.position.copy(camPos);
        camera.lookAt(camLook);

        const targetFov = 58;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
          camera.updateProjectionMatrix();
        }
      }

      speedStreaks?.update(
        nowSec,
        Math.abs(activeCarSpeed) * 3.6,
        Boolean(vehicleCtrl && (vehicleCtrl.nosActive || vehicleCtrl.evBoostActive)),
        inVehicle && !isIndoors
      );

      if (atmosphereRig) {
        atmosphereRig.update(
          hourFloat,
          currentWeather,
          camera.position.x,
          camera.position.y,
          camera.position.z,
          focusX,
          focusZ,
          isIndoors,
          nowSec
        );
        const sunState = atmosphereRig.getSunState();
        vehicleCtrl?.setAmbientNightFactor(sunState.nightFactor);
        if (scene?.fog && 'density' in scene.fog && !currentGraphics.fog) {
          (scene.fog as THREE.FogExp2).density *= 0.22;
        }
        if (Math.abs(sunState.wetness - lastAppliedWetness) > 0.01) {
          lastAppliedWetness = sunState.wetness;
          worldMats?.updateWetRoads(sunState.wetness);
        }
        worldMats?.updateWater(
          nowSec,
          sunState.sunDir,
          sunState.sunColor,
          sunState.skyColor,
          sunState.nightFactor,
          sunState.windStrength
        );
        if (rtxPipeline && !isSoftwareGl) {
          // CSM lightDirection points FROM sun TOWARD scene (-sunDir)
          _csmDir.copy(sunState.sunDir).multiplyScalar(-1).normalize();
          const csmActive = rtxPipeline.hasActiveCsmShadows;
          // Eliminate redundant 4th/5th directional light evaluation in every PBR fragment shader when CSM carries sun illumination
          atmosphereRig.sunLight.visible = !csmActive;
          if (csmActive) {
            atmosphereRig.sunLight.castShadow = false;
          }
          const speedKmh = Math.abs(activeCarSpeed) * 3.6;
          const boostFactor =
            inVehicle && !isIndoors
              ? Math.min(
                  1,
                  (vehicleCtrl && (vehicleCtrl.nosActive || vehicleCtrl.evBoostActive) ? 0.85 : 0) +
                    Math.max(0, (speedKmh - 170) / 140) * 0.5
                )
              : 0;
          const sunsetFactor = Math.max(0, 1 - Math.abs(hourFloat - 18.2) / 1.8) * (1 - sunState.nightFactor * 0.4);
          updateStylizedGlobalUniforms(sunState.nightFactor, sunsetFactor);
          rtxPipeline.syncLighting({
            sunDir: _csmDir,
            sunColor: sunState.sunColor,
            sunIntensity: csmActive ? atmosphereRig.sunLight.intensity * 1.02 : 0,
            isIndoors,
            roadReflectionOpacity: 0.14 + sunState.wetness * 0.24,
            nightFactor: sunState.nightFactor,
            boostFactor,
          });
        }
        if (rainPoints) {
          const showRain = !isIndoors && sunState.rainIntensity > 0.05;
          rainPoints.visible = showRain;
          if (showRain) {
            rainPoints.position.set(focusX, focusY, focusZ);
            if (rainTimeUniform) rainTimeUniform.value = nowSec;
            if (rainWindUniform) rainWindUniform.value = sunState.windStrength;
            if (rainOpacityUniform) rainOpacityUniform.value = 0.28 + sunState.rainIntensity * 0.42;
          }
        }
      }
    }

    if (!isIndoors && chunkStreamer && camera) {
      chunkStreamer.syncCameraFrustum(camera);
    }

    // 5. Throttled HUD Telemetry Emission (~5 Hz mobile / ~10 Hz desktop)
    const nowMs = performance.now();
    const isMobileNow = hwBudget.profile === 'xiaomi_pad6' || hwBudget.profile === 'mobile_tablet';
    if (nowMs - lastPoseEmitMs >= (isMobileNow ? 200 : 100)) {
      lastPoseEmitMs = nowMs;

      let nearbyLandmarkId: string | null = null;
      let nearbyLandmarkAction: CityLandmarkAction | null = null;
      let nearbyLandmarkPromptTh: string | null = null;
      let nearbyInteriorAction: InteriorSpotAction | null = null;
      let nearbyInteriorLabelTh: string | null = null;

      if (isIndoors) {
        if (!activeVenueInterior && houseBuilder) {
          for (const z of houseBuilder.interactiveZones) {
            const d = Math.hypot(playerWorldX - z.x, playerWorldZ - z.z);
            if (d <= z.radius && Math.abs(playerWorldY - z.y) < 1.8) {
              nearbyInteriorAction = mapHouseActionToInteriorSpot(z.action);
              nearbyInteriorLabelTh = z.labelTh;
              break;
            }
          }
        } else if (venueBuilder) {
          const spot = venueBuilder.findNearbySpot(playerWorldX, playerWorldZ);
          if (spot) {
            nearbyInteriorAction = spot.action;
            nearbyInteriorLabelTh = spot.labelTh;
          }
        }
      } else {
        if (!inVehicle && walkInHouseMgr) {
          const spot = walkInHouseMgr.findNearbyHotspot(playerWorldX, playerWorldZ);
          if (spot) {
            nearbyInteriorAction =
              spot.action === 'sleep'
                ? 'bed'
                : spot.action === 'pc'
                ? 'pc'
                : spot.action === 'closet'
                ? 'closet'
                : 'fridge';
            nearbyInteriorLabelTh = spot.labelTh;
          }
        }
        for (const lm of MEGA_LANDMARKS) {
          const d = Math.hypot(playerWorldX - lm.x, playerWorldZ - lm.z);
          if (d <= lm.radius) {
            nearbyLandmarkId = lm.id;
            nearbyLandmarkAction = mapMegaActionToCityAction(lm.action);
            nearbyLandmarkPromptTh = lm.nameTh;
            break;
          }
        }
      }

      const roadQ = !isIndoors ? (framePlayerRoadQ ?? queryMegaRoadField(playerWorldX, playerWorldZ, playerWorldY)) : null;
      const { surfaceType, surfaceLabelTh } = mapMegaRoadToHudSurface(roadQ);
      const nearTrafficCar =
        !isIndoors && !inVehicle && trafficCtrl
          ? trafficCtrl.findNearestClaimableCar(playerWorldX, playerWorldZ, playerWorldY, 6.5)
          : null;

      const carX = vehicleCtrl ? vehicleCtrl.position.x : playerWorldX;
      const carZ = vehicleCtrl ? vehicleCtrl.position.z : playerWorldZ;
      const carSpd = vehicleCtrl ? vehicleCtrl.speed : 0;

      latestPose = {
        x: playerWorldX,
        z: playerWorldZ,
        carX,
        carZ,
        heading: inVehicle && !isIndoors && vehicleCtrl ? vehicleCtrl.heading : playerHeading,
        speedKmH: inVehicle && !isIndoors ? Math.round(Math.abs(carSpd) * 3.6) : 0,
        rpm: vehicleCtrl ? vehicleCtrl.rpm : 900,
        redlineRpm: vehicleCtrl ? vehicleCtrl.redlineRpm : 7200,
        gear: vehicleCtrl ? vehicleCtrl.gear : 1,
        engineOn: vehicleCtrl ? vehicleCtrl.engineOn : true,
        transmissionMode: vehicleCtrl ? vehicleCtrl.transmissionMode : 'auto',
        isRevving: vehicleCtrl ? vehicleCtrl.isRevving : false,
        roadGrip: weatherToRoadGrip(currentWeather),
        nosCharge: vehicleCtrl ? vehicleCtrl.nosCharge : 100,
        nosActive: vehicleCtrl ? vehicleCtrl.nosActive : false,
        boostPsi: vehicleCtrl ? vehicleCtrl.boostPsi : 0,
        downforceKg: vehicleCtrl ? vehicleCtrl.downforceKg : 0,
        aeroBalanceFrontPct: vehicleCtrl ? vehicleCtrl.aeroBalanceFrontPct : 45,
        airbrakeActive: vehicleCtrl ? vehicleCtrl.airbrakeActive : false,
        rolloverAngleRad: vehicleCtrl ? vehicleCtrl.rolloverAngleRad : 0,
        isFlipped: vehicleCtrl ? vehicleCtrl.isFlipped : false,
        latG: vehicleCtrl ? vehicleCtrl.latG : 0,
        longG: vehicleCtrl ? vehicleCtrl.longG : 0,
        brakeTempC: vehicleCtrl ? vehicleCtrl.brakeTempC : 65,
        brakeFadePct: vehicleCtrl ? vehicleCtrl.brakeFadePct : 0,
        absActive: vehicleCtrl ? vehicleCtrl.absActive : false,
        tcsActive: vehicleCtrl ? vehicleCtrl.tcsActive : false,
        hydroplaning: vehicleCtrl ? vehicleCtrl.hydroplaning : false,
        coolantTempC: vehicleCtrl ? vehicleCtrl.coolantTempC : 88,
        isOverheating: vehicleCtrl ? vehicleCtrl.isOverheating : false,
        tireTempC: vehicleCtrl ? vehicleCtrl.tireTempC : 50,
        tireWearPct: vehicleCtrl ? vehicleCtrl.tireWearPct : 100,
        wheelSlipRatio: vehicleCtrl ? vehicleCtrl.wheelSlipRatio : 0,
        drivetrain: vehicleCtrl ? vehicleCtrl.drivetrain : 'rwd',
        cameraMode,
        headlightsOn: vehicleCtrl ? vehicleCtrl.headlightsOn : true,
        signalMode: vehicleCtrl ? vehicleCtrl.signalMode : 'off',
        isBurnout: vehicleCtrl ? vehicleCtrl.isBurnout : false,
        evBoostActive: vehicleCtrl ? vehicleCtrl.evBoostActive : false,
        evPowerKw: vehicleCtrl ? vehicleCtrl.evPowerKw : 0,
        fuelBurnDelta: vehicleCtrl ? vehicleCtrl.fuelBurnDelta : 0,
        fps: Math.round(smoothedFps),
        isDrifting: vehicleCtrl ? vehicleCtrl.isDrifting : false,
        inVehicle: inVehicle && !isIndoors,
        nearVehicle: !isIndoors && Math.hypot(playerWorldX - carX, playerWorldZ - carZ) < 6.5,
        isIndoors,
        activeVenueInterior,
        nearbyInteriorAction,
        nearbyInteriorLabelTh,
        nearbyLandmarkId,
        nearbyLandmarkAction,
        nearbyLandmarkPromptTh,
        surfaceType,
        surfaceLabelTh,
        alignmentPull: vehicleCtrl ? vehicleCtrl.alignmentPull : 0,
        hydrolocked: vehicleCtrl ? vehicleCtrl.hydrolocked : false,
        nearTrafficCar,
        districtTh: roadQ?.districtTh ?? 'ในบ้านพักส่วนตัว',
        onRoad: roadQ?.onRoad ?? false,
      };

      if (shouldEmitPoseUpdate(lastEmittedPose, latestPose, nowMs - lastActualEmitMs)) {
        lastEmittedPose = latestPose;
        lastActualEmitMs = nowMs;
        poseEmitsInWindow += 1;
        callbacks.onPoseUpdate?.(latestPose);
      }
    }
  }

  function scheduleNextFrame() {
    if (!isMounted || isRenderPaused || isBackgroundHidden || contextLost) return;
    if (isSoftwareGl && renderer) {
      const gl = renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (!isMounted || isRenderPaused || isBackgroundHidden || contextLost) {
              gl.deleteSync(sync);
              return;
            }
            const st = gl.clientWaitSync(sync, 0, 0);
            if (st === gl.WAIT_FAILED || st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED) {
              gl.deleteSync(sync);
              timerId = window.setTimeout(() => {
                if (!isMounted || isRenderPaused || isBackgroundHidden || contextLost) return;
                rafId = window.requestAnimationFrame(renderLoop);
              }, 90);
            } else {
              timerId = window.setTimeout(poll, 16);
            }
          };
          timerId = window.setTimeout(poll, 16);
          return;
        }
      }
      timerId = window.setTimeout(() => {
        if (!isMounted || isRenderPaused || isBackgroundHidden || contextLost) return;
        rafId = window.requestAnimationFrame(renderLoop);
      }, 120);
    } else {
      rafId = window.requestAnimationFrame(renderLoop);
    }
  }

  function renderLoop(timestamp: number) {
    if (!isMounted || isRenderPaused || isBackgroundHidden || contextLost || !renderer || !scene || !camera) return;
    if (!isSoftwareGl && currentGraphics.fpsCap > 0 && lastFrameMs > 0) {
      const minFrameMs = 1000 / currentGraphics.fpsCap;
      if (timestamp - lastFrameMs < minFrameMs - 3.4) {
        scheduleNextFrame();
        return;
      }
    }
    const rawDt = lastFrameMs > 0 ? (timestamp - lastFrameMs) / 1000 : 1 / 60;
    lastFrameMs = timestamp;
    const dt = Math.min(isSoftwareGl ? 0.08 : 0.05, Math.max(0.004, rawDt));
    const instFps = 1 / Math.max(0.008, rawDt);
    smoothedFps = smoothedFps * 0.88 + Math.min(120, instFps) * 0.12;

    const simT0 = typeof performance !== 'undefined' ? performance.now() : 0;
    stepSimulation(dt);
    lastSimMs = typeof performance !== 'undefined' ? performance.now() - simT0 : 0;

    const renT0 = typeof performance !== 'undefined' ? performance.now() : 0;
    hwMonitor?.beginGpuFrame();
    if (rtxPipeline && !isSoftwareGl) {
      rtxPipeline.render();
    } else {
      renderer.render(scene, camera);
    }
    hwMonitor?.endGpuFrame();
    const renderSubmitMs = typeof performance !== 'undefined' ? performance.now() - renT0 : 0;
    hwMonitor?.recordFrame(rawDt * 1000, lastSimMs, renderSubmitMs);

    if (!isSoftwareGl && !isBackgroundHidden && !isRenderPaused && !contextLost && !cityPrewarmShadersDone) {
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : 0;
      if (nowPerf - mountedAtPerfMs > 1500 && lastSimMs < 6.0 && nowPerf - lastCityPrewarmMs >= 300) {
        lastCityPrewarmMs = nowPerf;
        if (!cityPrewarmTreeDone) {
          cityPrewarmTreeDone = true;
          void loadEzTreeTemplates();
        } else if (cityPrewarmIdx < cityPrewarmList.length) {
          const warmKey = cityPrewarmList[cityPrewarmIdx++];
          if (warmKey.startsWith('tree_')) {
            void assetLibrary.loadGltf(warmKey);
          } else {
            const prewarmCastShadow = !(
              isSoftwareGl ||
              hwBudget.profile === 'xiaomi_pad6' ||
              hwBudget.profile === 'mobile_tablet'
            );
            void loadGlbInstancedParts(warmKey, {
              role: 'building',
              fitMode: 'unit_box',
              heightSpanM: 5,
              castShadow: prewarmCastShadow,
              receiveShadow: true,
            });
          }
        } else {
          cityPrewarmShadersDone = true;
          rtxPipeline?.prewarmShaders();
        }
      }
    }

    if (hwMonitor && timestamp - lastTelemetryEmitMs >= 500 && typeof window !== 'undefined') {
      lastTelemetryEmitMs = timestamp;
      (window as unknown as { __bkkTelemetry?: unknown }).__bkkTelemetry = hwMonitor.buildSnapshot(
        renderer,
        hwBudget.profile,
        glRendererName,
        {
          cachedChunks: chunkStreamer?.getCachedChunkCount() ?? 0,
          maxCachedChunks: hwBudget.maxCachedChunks,
        }
      );
    }

    if (timestamp - lastDrawCallsUpdateMs > 1000 && typeof document !== 'undefined') {
      const elapsedSec = Math.max(0.25, (timestamp - lastDrawCallsUpdateMs) / 1000);
      lastDrawCallsUpdateMs = timestamp;
      document.body.dataset.drawCalls = String(renderer.info.render.calls);
      (window as unknown as { __bkkPerf?: Record<string, number | string> }).__bkkPerf = {
        deviceProfile: hwBudget.profile,
        dpr: Math.round(renderer.getPixelRatio() * 100) / 100,
        fps: Math.round(smoothedFps),
        simMs: Math.round(lastSimMs * 100) / 100,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0,
        pendingChunks: chunkStreamer?.getPendingChunkCount() ?? 0,
        cachedChunks: chunkStreamer?.getCachedChunkCount() ?? 0,
        poseEmitsPerSec: Math.round((poseEmitsInWindow / elapsedSec) * 10) / 10,
      };
      poseEmitsInWindow = 0;
    }
    if (!isSoftwareGl && renderer && timestamp - lastAdaptiveDprMs > 1200) {
      lastAdaptiveDprMs = timestamp;
      const avgFrameMs = 1000 / Math.max(1, smoothedFps);
      const isMobileVw = hwBudget.profile === 'xiaomi_pad6' || hwBudget.profile === 'mobile_tablet';
      const currentDpr = renderer.getPixelRatio();
      const maxAdaptiveSourceDpr = Math.min(
        typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        hwBudget.maxDpr
      ) * currentHsDprScale;
      const nextDpr = computeAdaptivePixelRatio(
        avgFrameMs,
        currentDpr,
        Math.max(0.65, maxAdaptiveSourceDpr),
        isMobileVw
      );
      if (Math.abs(nextDpr - currentDpr) >= 0.04) {
        renderer.setPixelRatio(nextDpr);
        rtxPipeline?.setSize(containerEl?.clientWidth ?? window.innerWidth, containerEl?.clientHeight ?? window.innerHeight);
      }
    }
    scheduleNextFrame();
  }

  function unmountInternal(terminalExit = false) {
    if (!isMounted && !renderer && !scene) return;
    isMounted = false;
    window.cancelAnimationFrame(rafId);
    window.clearTimeout(timerId);
    window.clearTimeout(backgroundCompactTimer);
    rafId = 0;
    timerId = 0;
    backgroundCompactTimer = 0;
    isBackbufferCompacted = false;
    resizeObserver?.disconnect();
    resizeObserver = null;
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    window.removeEventListener('blur', handleWindowBlur);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('pageshow', handlePageShow);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('freeze', handleFreeze);
    window.removeEventListener('pointerdown', handleUserGestureUnlock, true);
    window.removeEventListener('touchstart', handleUserGestureUnlock, true);
    window.removeEventListener('keydown', handleUserGestureUnlock, true);
    if (onCanvasEl) {
      if (onContextLostHandler) onCanvasEl.removeEventListener('webglcontextlost', onContextLostHandler);
      if (onContextRestoredHandler) onCanvasEl.removeEventListener('webglcontextrestored', onContextRestoredHandler);
    }
    onCanvasEl = null;
    onContextLostHandler = null;
    onContextRestoredHandler = null;
    assetLibrary.releaseIdleDecoders();
    assetLibrary.clearHdriCache();
    if (terminalExit) {
      worldAudio.dispose();
    } else {
      worldAudio.suspendForBackground();
    }
    hwMonitor?.dispose();
    hwMonitor = null;

    trafficCtrl?.dispose();
    streetLifeMgr?.dispose();
    companionMgr?.dispose();
    walkInHouseMgr?.dispose();
    stuntJumpMgr?.dispose();
    stuntJumpMgr = null;
    chunkStreamer?.dispose();
    vehicleCtrl?.disposeBodyResources();
    houseBuilder?.dispose();
    rtxPipeline?.dispose();
    atmosphereRig?.dispose();
    worldMats?.dispose();
    ownedGeos.forEach((g) => g.dispose());
    ownedGeos.length = 0;
    ownedMats.forEach((m) => m.dispose());
    ownedMats.length = 0;
    ribbonSkids?.dispose();
    ribbonSkids = null;
    tireSmokeSys?.dispose();
    tireSmokeSys = null;
    speedStreaks?.dispose();
    speedStreaks = null;
    envRT?.dispose();
    envRT = null;
    pmremGenerator?.dispose();
    pmremGenerator = null;
    try {
      renderer?.renderLists.dispose();
      renderer?.setSize(1, 1, false);
    } catch {
      // Ignore if context already lost
    }
    try {
      renderer?.forceContextLoss();
    } catch {
      // Ignore if context already lost
    }
    renderer?.dispose();

    trafficCtrl = null;
    streetLifeMgr = null;
    companionMgr = null;
    walkInHouseMgr = null;
    chunkStreamer = null;
    vehicleCtrl = null;
    playerCtrl = null;
    houseBuilder = null;
    venueBuilder = null;
    rtxPipeline = null;
    atmosphereRig = null;
    worldMats = null;
    renderer = null;
    scene = null;
    camera = null;
  }

  return {
    mount(container: HTMLDivElement) {
      if (isMounted) return;
      containerEl = container;
      isMounted = true;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(
        56,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.3,
        4200
      );
      // Add camera to scene so camera-space 3D speed streaks render cleanly
      scene.add(camera);

      const preSoft = preDetectSoftwareWebGL();
      const isMobileEarly = isMobileOrTabletDevice();
      renderer = new THREE.WebGLRenderer({
        antialias: !preSoft && !isMobileEarly,
        powerPreference: preSoft ? 'low-power' : 'high-performance',
        stencil: false,
        preserveDrawingBuffer: preSoft,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.08;
      isSoftwareGl = preSoft || detectSoftwareWebGL(renderer);
      let glRendererStr = '';
      try {
        const gl = renderer.getContext();
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) glRendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      } catch {
        glRendererStr = '';
      }
      glRendererName = glRendererStr || 'Browser Hidden';
      hwBudget = getDeviceHardwareBudget({ isSoftwareGl, rendererStr: glRendererStr });
      hwMonitor = new RealHardwareMonitor(renderer, isSoftwareGl);
      const isMobileProfile =
        hwBudget.profile === 'xiaomi_pad6' || hwBudget.profile === 'mobile_tablet';
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.perfTier = hwBudget.profile;
      }
      if (isMobileProfile) {
        currentGraphics = {
          ...currentGraphics,
          renderScale: 1.0,
          shadows: true,
          shadowQuality: 'low',
          bloom: false,
          gtao: false,
          smaa: false,
          ssr: false,
          postFx: false,
          fpsCap: hwBudget.fpsCap === 45 ? 60 : (hwBudget.fpsCap as 0 | 30 | 60),
        };
      }
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      if (isSoftwareGl) renderer.setPixelRatio(0.55);
      else if (isMobileProfile) renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hwBudget.maxDpr));
      renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // High-Craft Outdoor Automotive Sky/Sun/Horizon PMREM IBL on ALL devices (GPU + Software WebGL)
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      activeProceduralEnvKey = null;
      activeHdriKey = null;
      refreshHdriIfNeeded();

      atmosphereRig = createGtaAtmosphereRig(scene, isSoftwareGl);
      if (!isSoftwareGl && hwBudget.shadowCascades === 1) {
        const sz = hwBudget.shadowMapSize;
        atmosphereRig.sunLight.shadow.mapSize.set(sz, sz);
        atmosphereRig.sunLight.shadow.radius = 2.0;
        const span = hwBudget.profile === 'xiaomi_pad6' ? 84 : 72;
        atmosphereRig.sunLight.shadow.camera.left = -span;
        atmosphereRig.sunLight.shadow.camera.right = span;
        atmosphereRig.sunLight.shadow.camera.top = span;
        atmosphereRig.sunLight.shadow.camera.bottom = -span;
        atmosphereRig.sunLight.shadow.camera.updateProjectionMatrix();
      }
      const rawMaxAniso = renderer.capabilities.getMaxAnisotropy();
      const maxAniso =
        isMobileProfile || isMobileEarly
          ? Math.min(4, rawMaxAniso)
          : rawMaxAniso;
      worldMats = createSharedWorldMaterials(maxAniso);
      assetLibrary.warmCoreAssets();

      // Adaptive 60 FPS GPU Post-Processing + Cascaded Shadow Maps (direct forward single-pass on Xiaomi Pad 6!)
      rtxPipeline = new RtxPipelineController({
        renderer,
        scene,
        camera,
        width: Math.max(1, container.clientWidth),
        height: Math.max(1, container.clientHeight),
        isSoftwareGl,
        initialSettings: currentGraphics,
      });

      const canvasEl = renderer.domElement;
      onCanvasEl = canvasEl;
      onContextLostHandler = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        window.clearTimeout(backgroundCompactTimer);
        rafId = 0;
        timerId = 0;
        backgroundCompactTimer = 0;
        hwMonitor?.suspendForBackground();
        worldAudio.suspendForBackground();
      };
      onContextRestoredHandler = () => {
        contextLost = false;
        envRT?.dispose();
        envRT = null;
        pmremGenerator?.dispose();
        if (renderer) {
          pmremGenerator = new THREE.PMREMGenerator(renderer);
        }
        assetLibrary.clearHdriCache();
        activeProceduralEnvKey = null;
        activeHdriKey = null;
        refreshHdriIfNeeded();
        if (renderer) {
          rtxPipeline?.handleContextRestored();
          hwMonitor?.rebindContext(renderer);
        }
        isBackbufferCompacted = false;
        lastFrameMs = performance.now();
        handleResize();
        if (isMounted && !isRenderPaused && !isBackgroundHidden) {
          hwMonitor?.resumeFromBackground();
          worldAudio.resumeFromBackground();
          scheduleNextFrame();
        }
      };
      canvasEl.addEventListener('webglcontextlost', onContextLostHandler);
      canvasEl.addEventListener('webglcontextrestored', onContextRestoredHandler);

      outdoorGroup = new THREE.Group();
      scene.add(outdoorGroup);
      chunkStreamer = createWorldChunkStreamer(
        outdoorGroup,
        worldMats,
        isSoftwareGl,
        (chunkGroup) => {
          if (rtxPipeline && !isSoftwareGl) {
            rtxPipeline.registerObjectMaterials(chunkGroup);
          }
        },
        {
          activeChunkRadius: hwBudget.activeChunkRadius,
          maxCachedChunks: hwBudget.maxCachedChunks,
          isMobile: isMobileProfile,
        }
      );

      // Real GLB Hero VehicleDriveController with full visual/mechanical tuning + oversteer drift physics!
      vehicleCtrl = new VehicleDriveController(tracker, pendingCarColor, pendingCarStyle, isMobileProfile);
      vehicleCtrl.setAppearance(pendingCarColor, pendingCarStyle, pendingCarTopSpeed, pendingCarTuning, pendingCarModelId);
      vehicleCtrl.toggleEngine(true);
      vehicleCtrl.syncTransform(-4.2, 115, Math.PI, true, 0);
      outdoorGroup.add(vehicleCtrl.group);

      // High-Detail Articulated PlayerOnFootController (fixed anatomical shoulders & belt!)
      playerCtrl = new PlayerOnFootController(tracker, currentOutfit, true);
      playerCtrl.setHeightScale(pendingHeightCm, pendingFitness);
      playerCtrl.setEquippedHandItem(pendingHandItem);
      scene.add(playerCtrl.group);

      // Continuous 3D Ribbon Skidmarks, World-Space Volumetric Tire Smoke & High-Speed Wind Streaks
      ribbonSkids = new RibbonSkidmarkSystem(isSoftwareGl ? 180 : 420);
      outdoorGroup.add(ribbonSkids.mesh);

      tireSmokeSys = new WorldTireSmokeSystem(isSoftwareGl ? 32 : 64);
      outdoorGroup.add(tireSmokeSys.group);

      speedStreaks = new HighSpeedStreakSystem(isSoftwareGl ? 32 : 64);
      camera.add(speedStreaks.lines);

      trafficCtrl = new DenseTrafficController(outdoorGroup, isSoftwareGl, {
        isMobile: isMobileProfile,
        maxCars: hwBudget.maxTrafficCars,
      });
      streetLifeMgr = new StreetLifeManager(outdoorGroup, isSoftwareGl, {
        isMobile: isMobileProfile,
        maxPeds: hwBudget.maxPedestrians,
      });
      companionMgr = new CompanionManager(outdoorGroup);
      companionMgr.syncCompanions(
        pendingCompanions.partnerId,
        pendingCompanions.petIds,
        playerWorldX,
        playerWorldZ,
        pendingCompanions.affection
      );
      walkInHouseMgr = new WalkInHouseManager(outdoorGroup);
      walkInHouseMgr.rebuild(pendingWalkInHome.propertyId, pendingWalkInHome.tier);
      stuntJumpMgr = new StuntJumpManager(
        outdoorGroup,
        (wx, wz, cy) => queryMegaRoadField(wx, wz, cy).groundY,
        Math.floor(Math.random() * 1000)
      );

      houseBuilder = new RealisticArchitecturalHouse();
      houseBuilder.root.visible = false;
      scene.add(houseBuilder.root);

      venueBuilder = new VenueInteriorBuilder();
      scene.add(venueBuilder.root);

      const beaconGeo = tracker.trackGeo(new THREE.RingGeometry(2.6, 3.4, 28));
      beaconGeo.rotateX(-Math.PI / 2);
      const beaconMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.visible = false;
      outdoorGroup.add(beaconMesh);

      const rainCount = isSoftwareGl ? 280 : 800;
      const rainPositions = new Float32Array(rainCount * 2 * 3);
      const rainEndAttr = new Float32Array(rainCount * 2);
      for (let i = 0; i < rainCount; i++) {
        const rx = (Math.random() - 0.5) * 66;
        const ry = Math.random() * 28;
        const rz = (Math.random() - 0.5) * 66;
        const base = i * 6;
        rainPositions[base] = rx;
        rainPositions[base + 1] = ry;
        rainPositions[base + 2] = rz;
        rainPositions[base + 3] = rx;
        rainPositions[base + 4] = ry;
        rainPositions[base + 5] = rz;
        rainEndAttr[i * 2] = 0.0;
        rainEndAttr[i * 2 + 1] = 1.0;
      }
      const rainGeo = tracker.trackGeo(new THREE.BufferGeometry());
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
      rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEndAttr, 1));
      rainTimeUniform = { value: 0 };
      rainWindUniform = { value: 0.65 };
      rainOpacityUniform = { value: 0.55 };
      const rainMat = tracker.trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            uTime: rainTimeUniform,
            uWind: rainWindUniform,
            uColor: { value: new THREE.Color(0xcbd5e1) },
            uOpacity: rainOpacityUniform,
          },
          vertexShader: `
            uniform float uTime;
            uniform float uWind;
            attribute float aEnd;
            void main() {
              vec3 pos = position;
              float speed = 30.0 + uWind * 14.0;
              pos.y = mod(pos.y - uTime * speed, 28.0);
              pos.x = mod(pos.x + uTime * (uWind * 8.0) + 33.0, 66.0) - 33.0;
              // Stretch trailing streak tip upward & upwind
              pos.y += aEnd * (1.25 + uWind * 0.55);
              pos.x -= aEnd * (0.28 + uWind * 0.42);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uColor;
            uniform float uOpacity;
            void main() {
              gl_FragColor = vec4(uColor, uOpacity);
            }
          `,
        })
      );
      rainPoints = new THREE.LineSegments(rainGeo, rainMat);
      rainPoints.frustumCulled = false;
      rainPoints.visible = false;
      outdoorGroup.add(rainPoints);

      // Expose lightweight read-only diagnostic state for automated checks (no visible UI)
      if (typeof window !== 'undefined') {
        (window as unknown as Record<string, unknown>).__gameDebug = () => {
          const sunSt = atmosphereRig?.getSunState();
          return {
            drawCalls: renderer?.info.render.calls ?? 0,
            triangles: renderer?.info.render.triangles ?? 0,
            weather: currentWeather,
            hour: hourFloat,
            wetness: sunSt?.wetness ?? 0,
            nightFactor: sunSt?.nightFactor ?? 0,
            capabilities: atmosphereRig?.getCapabilities(currentGraphics.ssr) ?? null,
            btsStatus: chunkStreamer?.getBtsStatus() ?? null,
            npcStats: streetLifeMgr?.getDebugStats() ?? null,
            companionStats: companionMgr?.getDebugStats() ?? null,
            workplaceStatus: isPlayerAtWorkplace(activeCareerId, playerWorldX, playerWorldZ),
            perf: {
              fps: Math.round(smoothedFps),
              simMs: Math.round(lastSimMs * 100) / 100,
              calls: renderer?.info.render.calls ?? 0,
              triangles: renderer?.info.render.triangles ?? 0,
              geometries: renderer?.info.memory.geometries ?? 0,
              textures: renderer?.info.memory.textures ?? 0,
              programs: renderer?.info.programs?.length ?? 0,
              activeColliders: chunkStreamer?.getActiveColliders().length ?? 0,
              spatialCells: colliderIndex.cellCount,
              adaptiveDprEnabled: !isSoftwareGl,
              pixelRatio: renderer?.getPixelRatio() ?? 1,
              isSoftwareGl,
            },
            playerPos: { x: playerWorldX, y: playerWorldY, z: playerWorldZ },
            inVehicle,
            cameraMode,
            fov: camera ? Math.round(camera.fov * 10) / 10 : 56,
            speedKmH: vehicleCtrl ? Math.round(Math.abs(vehicleCtrl.speed) * 3.6) : 0,
            slipAngleDeg: vehicleCtrl ? Math.round(vehicleCtrl.slipAngleDeg * 10) / 10 : 0,
            skidSegments: ribbonSkids?.getActiveSegmentCount() ?? 0,
            smokeActive: tireSmokeSys?.getActiveCount() ?? 0,
          };
        };
      }

      applyGraphicsToRenderer();

      // Immediate 4-chunk core warm-up around spawn (outer 5 stream 1/frame for faster first paint!)
      for (let i = 0; i < 4; i++) {
        chunkStreamer.update(0.016, 0, vehicleCtrl.position.x, vehicleCtrl.position.z, false, true, false);
      }
      mountedAtPerfMs = performance.now();
      cityPrewarmList = assetLibrary.getCoreCityWarmList();
      cityPrewarmIdx = 0;
      cityPrewarmTreeDone = false;
      cityPrewarmShadersDone = false;
      lastCityPrewarmMs = 0;
      const bootCols = chunkStreamer.getActiveColliders();
      colliderIndex.rebuild(bootCols);
      lastColliderCount = bootCols.length;
      if (rtxPipeline && !isSoftwareGl) {
        rtxPipeline.registerObjectMaterials(scene);
        rtxPipeline.prewarmShaders();
      }
      syncRenderTransforms();

      const orig = chunkStreamer.getOrigin();
      camPos.set(vehicleCtrl.position.x - orig.x, vehicleCtrl.position.y + 2.6, vehicleCtrl.position.z - orig.z + 7.6);
      camLook.set(vehicleCtrl.position.x - orig.x, vehicleCtrl.position.y + 1.05, vehicleCtrl.position.z - orig.z - 6.0);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      chunkStreamer.syncCameraFrustum(camera);

      window.addEventListener('resize', handleResize);
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          handleResize();
        });
        resizeObserver.observe(container);
      }
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', handleWindowBlur);
      window.addEventListener('pagehide', handlePageHide);
      window.addEventListener('pageshow', handlePageShow);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      document.addEventListener('freeze', handleFreeze);
      window.addEventListener('pointerdown', handleUserGestureUnlock, { passive: true, capture: true });
      window.addEventListener('touchstart', handleUserGestureUnlock, { passive: true, capture: true });
      window.addEventListener('keydown', handleUserGestureUnlock, { passive: true, capture: true });

      isBackgroundHidden = typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden');
      lastFrameMs = performance.now();
      if (!isRenderPaused && !isBackgroundHidden) {
        rafId = window.requestAnimationFrame(renderLoop);
      }
    },

    unmount() {
      unmountInternal(false);
    },

    setOnFootInputs(moveX: number, moveY: number, sprint: boolean, jump: boolean) {
      extMoveX = moveX;
      extMoveY = moveY;
      extSprint = sprint;
      extJump = jump;
    },

    setVehicleInputs(steer: number, throttle: number, brake: boolean, nos: boolean) {
      if (Math.abs(throttle) > 0.01 || Math.abs(steer) > 0.01 || brake || nos) {
        worldAudio.unlock();
      }
      extSteer = steer;
      extThrottle = throttle;
      extBrake = brake;
      extNos = nos;
    },

    clearInputs() {
      keys.clear();
      extMoveX = 0;
      extMoveY = 0;
      extSprint = false;
      extJump = false;
      extSteer = 0;
      extThrottle = 0;
      extBrake = false;
      extNos = false;
    },

    orbitCamera(deltaYaw: number, deltaPitch: number) {
      if (cutsceneCtrl.isActive() && (Math.abs(deltaYaw) > 0.25 || Math.abs(deltaPitch) > 0.25)) {
        cutsceneCtrl.cancel();
      }
      if (inVehicle && !isIndoors) {
        camOrbitYaw -= deltaYaw;
      } else {
        onFootCamYaw -= deltaYaw;
      }
      camOrbitPitch = Math.max(-0.1, Math.min(0.68, camOrbitPitch + deltaPitch));
      lastOrbitInputMs = performance.now();
    },

    setTimeOfDay(hour: number, minute: number) {
      hourFloat = hour + minute / 60;
    },

    setWeather(weather: WeatherType) {
      currentWeather = weather;
      vehicleCtrl?.setWeather(weather);
    },

    setWantedLevel(level: number) {
      currentWantedLevel = level;
    },

    setMissionBeacon(target: { x: number; z: number } | null) {
      missionBeaconTarget = target;
    },
    setGpsRoute(waypoints: ReadonlyArray<{ x: number; z: number }>) {
      gpsRouteWaypoints = waypoints;
      if (waypoints.length >= 2) {
        missionBeaconTarget = waypoints[waypoints.length - 1];
      } else if (waypoints.length === 0) {
        missionBeaconTarget = null;
      }
    },

    enterHomeInterior(
      tier: PropertyTier,
      _furnitureOwned: string[],
      _pcTier?: number,
      placedFurniture?: PlacedFurnitureItem[],
      propertyId?: string
    ) {
      if (!isIndoors) {
        savedOutdoorReturn = { x: playerWorldX, y: playerWorldY, z: playerWorldZ, heading: playerHeading };
      }
      isIndoors = true;
      inVehicle = false;
      activeVenueInterior = null;
      const houseStyle = mapPropertyTierToHouseStyle(tier, propertyId);

      if (outdoorGroup) outdoorGroup.visible = false;
      if (venueBuilder) venueBuilder.root.visible = false;
      if (houseBuilder) {
        houseBuilder.rebuild(houseStyle, placedFurniture ?? []);
        houseBuilder.root.visible = true;
        currentHomeHasSecondFloor = houseBuilder.hasSecondFloor;
      } else {
        currentHomeHasSecondFloor = houseStyle !== 'condo';
      }

      const sp = houseBuilder?.spawnPoint ?? { x: -1.45, y: 0, z: 4.35, heading: Math.PI };
      playerWorldX = sp.x;
      playerWorldY = sp.y;
      playerWorldZ = sp.z;
      playerVelY = 0;
      playerGrounded = true;
      playerHeading = sp.heading;
      onFootCamYaw = sp.heading;
      camOrbitYaw = 0;
      camOrbitPitch = 0.14;
      camPos.set(sp.x, sp.y + 1.85, sp.z + 2.45);
      camLook.set(sp.x, sp.y + 1.25, sp.z - 4.2);
      syncRenderTransforms();
    },

    enterVenueInterior(kind: PublicVenueInteriorKind) {
      if (!isIndoors) {
        savedOutdoorReturn = { x: playerWorldX, y: playerWorldY, z: playerWorldZ, heading: playerHeading };
      }
      isIndoors = true;
      inVehicle = false;
      activeVenueInterior = kind;
      if (outdoorGroup) outdoorGroup.visible = false;
      if (houseBuilder) houseBuilder.root.visible = false;
      if (venueBuilder) {
        venueBuilder.rebuild(kind, {
          modelId: pendingCarModelId,
          bodyStyle: pendingCarStyle,
          colorHex: pendingCarColor,
        });
        venueBuilder.root.visible = true;
      }
      keys.clear();
      extMoveX = 0;
      extMoveY = 0;
      extSprint = false;
      extJump = false;
      extSteer = 0;
      extThrottle = 0;
      extBrake = false;
      extNos = false;
      playerWorldX = venueBuilder ? venueBuilder.bounds.spawnX : 0;
      playerWorldY = 0;
      playerWorldZ = venueBuilder ? venueBuilder.bounds.spawnZ : 5.5;
      playerVelY = 0;
      playerGrounded = true;
      playerHeading = Math.PI;
      onFootCamYaw = Math.PI;
      camOrbitYaw = 0;
      camOrbitPitch = 0.14;
      camPos.set(playerWorldX, 1.85, playerWorldZ + 2.4);
      camLook.set(playerWorldX, 1.18, playerWorldZ - 2.2);
      syncRenderTransforms();
    },

    toggleCondoElevator() {
      if (!isIndoors || !currentHomeHasSecondFloor || !houseBuilder) return 1;
      if (playerWorldY < 1.8) {
        playerWorldX = -2.2;
        playerWorldZ = 1.2;
        playerWorldY = houseBuilder.secondFloorY;
        return 2;
      }
      playerWorldX = -1.5;
      playerWorldZ = 3.5;
      playerWorldY = 0;
      return 1;
    },

    exitHomeInterior() {
      if (!isIndoors) return;
      isIndoors = false;
      activeVenueInterior = null;
      if (houseBuilder) houseBuilder.root.visible = false;
      if (venueBuilder) venueBuilder.root.visible = false;
      if (outdoorGroup) outdoorGroup.visible = true;

      playerWorldX = savedOutdoorReturn.x;
      playerWorldY = savedOutdoorReturn.y;
      playerWorldZ = savedOutdoorReturn.z;
      playerHeading = savedOutdoorReturn.heading;
      onFootCamYaw = playerHeading;
      playerVelY = 0;
      playerGrounded = true;
      inVehicle = false;

      if (vehicleCtrl) {
        const cx = playerWorldX + 4.5;
        const cz = playerWorldZ;
        const rq = queryMegaRoadField(cx, cz, 0);
        vehicleCtrl.syncTransform(cx, cz, vehicleCtrl.heading, true, rq.groundY);
      }
      syncRenderTransforms();
    },

    updateHomeInterior(
      tier: PropertyTier,
      _furnitureOwned: string[],
      _pcTier?: number,
      placedFurniture?: PlacedFurnitureItem[],
      _selectedPlacedId?: string | null,
      propertyId?: string
    ) {
      if (!houseBuilder) return;
      const houseStyle = mapPropertyTierToHouseStyle(tier, propertyId);
      if (isIndoors && !activeVenueInterior) {
        houseBuilder.rebuild(houseStyle, placedFurniture ?? []);
        currentHomeHasSecondFloor = houseBuilder.hasSecondFloor;
      }
    },

    setHomeDecorTheme(theme: HouseDecorThemeId) {
      houseBuilder?.applyTheme(theme);
    },

    teleportTo(x: number, z: number, yaw?: number) {
      if (isIndoors) {
        this.exitHomeInterior();
      }
      if (!vehicleCtrl) return;

      const safe = resolveSafeVehicleSpawn(x, z, yaw);
      const nearToll = findNearbyTollPlaza(safe.x, safe.z, 110);
      let targetX = nearToll ? (nearToll.axis === 'ew' ? nearToll.x - 42 : nearToll.x - 4.4) : safe.x;
      let targetZ = nearToll ? (nearToll.axis === 'ew' ? nearToll.z + 4.4 : nearToll.z - 42) : safe.z;
      let preferY = nearToll?.elevated ? TOLLWAY_EW.deckY : 0;
      if (!nearToll) {
        for (const br of SUSPENSION_BRIDGES) {
          const lat = br.axis === 'ew' ? Math.abs(targetZ - br.fixedCoord) : Math.abs(targetX - br.fixedCoord);
          if (lat <= br.halfWidth + 1.5) {
            const along = br.axis === 'ew' ? targetX : targetZ;
            const brDeck = getSuspensionBridgeDeckY(br, along);
            if (brDeck) {
              preferY = Math.max(preferY, brDeck.y);
            }
          }
        }
      }
      const rq = queryMegaRoadField(targetX, targetZ, preferY);

      const targetHeading = nearToll ? (nearToll.axis === 'ew' ? Math.PI / 2 : 0) : safe.yaw;
      vehicleCtrl.toggleEngine(true);
      vehicleCtrl.syncTransform(targetX, targetZ, targetHeading, true, rq.groundY);

      inVehicle = true;
      camOrbitYaw = 0;

      if (chunkStreamer) {
        const isNight = hourFloat < 5.5 || hourFloat > 19.2;
        chunkStreamer.preloadAround(targetX, targetZ);
        chunkStreamer.update(0.016, nowSec, targetX, targetZ, isNight, true, false);
        const teleCols = chunkStreamer.getActiveColliders();
        colliderIndex.rebuild(teleCols);
        lastColliderCount = teleCols.length;
        if (!rq.isElevatedDeck) {
          const roundRes = resolveRoundaboutCircleCollision(targetX, targetZ, 1.2);
          const colRes = resolveVehicleObbBuildingCollisions(
            roundRes.x,
            roundRes.z,
            targetHeading,
            0.92,
            2.1,
            chunkStreamer.getActiveColliders()
          );
          targetX = colRes.x;
          targetZ = colRes.z;
          vehicleCtrl.syncTransform(targetX, targetZ, targetHeading, true, rq.groundY);
        }
        const orig = chunkStreamer.getOrigin();
        camPos.set(
          targetX - orig.x - Math.sin(targetHeading) * 7.8,
          rq.groundY + 2.8,
          targetZ - orig.z - Math.cos(targetHeading) * 7.8
        );
        camLook.set(targetX - orig.x, rq.groundY + 1.1, targetZ - orig.z);
      }

      playerWorldX = targetX;
      playerWorldZ = targetZ;
      playerWorldY = rq.groundY;
      playerHeading = targetHeading;
      syncRenderTransforms();
      if (camera && renderer && scene) {
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        renderer.render(scene, camera);
      }
    },

    enterOrSummonVehicle: enterOrSummonVehicleInternal,
    exitVehicle: exitVehicleInternal,

    toggleEngine(force?: boolean) {
      worldAudio.unlock();
      return vehicleCtrl ? vehicleCtrl.toggleEngine(force) : false;
    },

    toggleNeutralGear() {
      return vehicleCtrl ? vehicleCtrl.toggleNeutralGear() : 1;
    },

    setTransmissionMode(mode: TransmissionMode) {
      vehicleCtrl?.setTransmissionMode(mode);
    },

    shiftGear(delta: 1 | -1) {
      vehicleCtrl?.shiftGear(delta);
    },

    setGear(gear: VehicleGear) {
      vehicleCtrl?.setGear(gear);
    },

    triggerPunch() {
      if (inVehicle || !playerCtrl) return false;
      playerCtrl.triggerPunch();
      return true;
    },

    triggerPlayerActionAnim(anim: PlayerActionAnim, durationSec?: number) {
      playerCtrl?.triggerActionAnim(anim, durationSec);
    },

    claimNearbyTrafficCar(index: number) {
      if (isIndoors || !trafficCtrl || !vehicleCtrl) return null;
      const claimed = trafficCtrl.claimCarByIndex(index, playerWorldX, playerWorldZ, 11.0);
      if (!claimed) return null;

      worldAudio.unlock();
      const bodyStyle = mapSculptedToBodyStyle(claimed.bodyStyle);
      const topSpeed = Math.max(38, Math.min(72, claimed.cruiseSpeed * 2.8));
      // Switch active controllable vehicle visual & pose cleanly to the claimed AI car
      // while preserving player's owned garage vehicle config in pendingCar* for summoning later
      drivingClaimedTrafficCar = true;
      vehicleCtrl.setAppearance(claimed.colorHex, bodyStyle, topSpeed, undefined);
      const rq = queryMegaRoadField(claimed.x, claimed.z, playerWorldY);
      vehicleCtrl.toggleEngine(true);
      vehicleCtrl.syncTransform(claimed.x, claimed.z, claimed.heading, true, rq.groundY);

      inVehicle = true;
      prevInWater = false;
      camOrbitYaw = 0;
      playerWorldX = claimed.x;
      playerWorldY = rq.groundY;
      playerWorldZ = claimed.z;
      playerHeading = claimed.heading;
      playerCtrl?.triggerActionAnim('enter_car', 0.45);
      syncRenderTransforms();

      const info: NearbyTrafficCarInfo = {
        index: claimed.index,
        colorHex: claimed.colorHex,
        isPolice: claimed.isPolice,
        x: claimed.x,
        z: claimed.z,
        heading: claimed.heading,
        dist: claimed.dist,
      };
      latestPose = {
        ...latestPose,
        inVehicle: true,
        nearTrafficCar: null,
        engineOn: vehicleCtrl.engineOn,
        x: claimed.x,
        z: claimed.z,
        carX: claimed.x,
        carZ: claimed.z,
        heading: claimed.heading,
      };
      return info;
    },

    playCutscene(kind: CutsceneKind, durationSec?: number) {
      if (isIndoors) return;
      const orig = chunkStreamer ? chunkStreamer.getOrigin() : { x: 0, z: 0 };
      const focusX = (inVehicle && vehicleCtrl ? vehicleCtrl.position.x : playerWorldX) - orig.x;
      const focusY = inVehicle && vehicleCtrl ? vehicleCtrl.position.y : playerWorldY;
      const focusZ = (inVehicle && vehicleCtrl ? vehicleCtrl.position.z : playerWorldZ) - orig.z;
      const focusHeading = inVehicle && vehicleCtrl ? vehicleCtrl.heading : playerHeading;
      cutsceneCtrl.start(kind, { x: focusX, y: focusY, z: focusZ, heading: focusHeading }, durationSec);
    },

    repairVehicleDeformation() {
      vehicleCtrl?.repairDeformation();
      vehicleCtrl?.repairAllTires();
    },

    recoverFlippedVehicle() {
      return vehicleCtrl ? vehicleCtrl.recoverFlippedVehicle() : false;
    },

    setVehicleAppearance(
      colorHex: string,
      bodyStyle: VehicleBodyStyle,
      topSpeed: number,
      tuning?: VehicleVisualTuning,
      modelId?: string
    ) {
      pendingCarColor = colorHex;
      pendingCarStyle = bodyStyle;
      if (modelId !== undefined) pendingCarModelId = modelId;
      const safeTop = Number.isFinite(topSpeed) && topSpeed > 0 ? topSpeed : 56;
      pendingCarTopSpeed = Math.max(36, Math.min(115, safeTop * 1.15));
      pendingCarTuning = tuning;
      drivingClaimedTrafficCar = false;
      vehicleCtrl?.setAppearance(colorHex, bodyStyle, pendingCarTopSpeed, tuning, pendingCarModelId);
    },

    setVehicleHealth(health: number) {
      vehicleCtrl?.setVehicleHealth(health);
    },

    setVehicleFuel(fuel: number) {
      vehicleCtrl?.setFuelLevel(fuel);
    },

    setVehicleNosCharge(charge: number) {
      vehicleCtrl?.setNosCharge(charge);
      latestPose = { ...latestPose, nosCharge: vehicleCtrl ? vehicleCtrl.nosCharge : charge };
    },

    setTireWearPct(wearPct: number) {
      vehicleCtrl?.setTireWearPct(wearPct);
      latestPose = { ...latestPose, tireWearPct: vehicleCtrl ? vehicleCtrl.tireWearPct : wearPct };
    },

    setNosCharge(charge: number) {
      vehicleCtrl?.setNosCharge(charge);
      latestPose = { ...latestPose, nosCharge: vehicleCtrl ? vehicleCtrl.nosCharge : charge };
    },

    cycleCameraMode: cycleCameraModeInternal,

    setCameraMode(mode: CameraMode) {
      cameraMode = mode;
      vehicleCtrl?.setCockpitView(mode === 'cockpit');
    },

    toggleHeadlights() {
      return vehicleCtrl ? vehicleCtrl.toggleHeadlights() : false;
    },

    toggleSignal(mode: 'left' | 'right' | 'hazard') {
      return vehicleCtrl ? vehicleCtrl.toggleSignal(mode) : 'off';
    },

    setOutfitAppearance(outfit: PlayerOutfit, heightCm?: number, fitness?: number) {
      currentOutfit = outfit;
      if (typeof heightCm === 'number') pendingHeightCm = heightCm;
      if (typeof fitness === 'number') pendingFitness = fitness;
      playerCtrl?.applyOutfit(outfit);
      playerCtrl?.setHeightScale(pendingHeightCm, pendingFitness);
    },

    setPlayerHoldingPhone(holding: boolean) {
      playerCtrl?.setHoldingPhone(holding);
    },

    setEquippedHandItem(item: EquippedHandItem) {
      pendingHandItem = item;
      playerCtrl?.setEquippedHandItem(item);
    },

    setActiveWalkInHome(propertyId: string, tier: PropertyTier) {
      pendingWalkInHome = { propertyId, tier };
      walkInHouseMgr?.rebuild(propertyId, tier);
    },

    setWorldCompanions(partnerId: string | null, petIds: readonly string[], affection = 50) {
      pendingCompanions = { partnerId, petIds: [...petIds], affection };
      companionMgr?.syncCompanions(partnerId, pendingCompanions.petIds, playerWorldX, playerWorldZ, affection);
    },

    setActiveCareerId(careerId: string | null) {
      activeCareerId = careerId;
    },

    teleportToHomeDriveway(propertyId: string, tier: PropertyTier) {
      pendingWalkInHome = { propertyId, tier };
      if (isIndoors) {
        this.exitHomeInterior();
      }
      if (!walkInHouseMgr) return;
      walkInHouseMgr.rebuild(propertyId, tier);
      const spot = walkInHouseMgr.getDrivewaySpot();
      const rqCar = queryMegaRoadField(spot.x, spot.z, 0);
      const rqDoor = queryMegaRoadField(spot.walkInDoorX, spot.walkInDoorZ, 0);

      if (vehicleCtrl) {
        vehicleCtrl.toggleEngine(true);
        vehicleCtrl.syncTransform(spot.x, spot.z, spot.heading, true, rqCar.groundY);
      }

      // Place player right outside the auto-sliding glass front door looking into the live walk-in house!
      inVehicle = false;
      isIndoors = false;
      if (outdoorGroup) outdoorGroup.visible = true;
      playerWorldX = spot.walkInDoorX;
      playerWorldZ = spot.walkInDoorZ;
      playerWorldY = rqDoor.groundY + 0.06;
      playerVelY = 0;
      playerGrounded = true;
      playerHeading = Math.PI;
      onFootCamYaw = Math.PI;
      camOrbitYaw = 0;

      if (chunkStreamer) {
        const isNight = hourFloat < 5.5 || hourFloat > 19.2;
        for (let i = 0; i < 6; i++) {
          chunkStreamer.update(0.016, nowSec, playerWorldX, playerWorldZ, isNight, true, false);
        }
        const orig = chunkStreamer.getOrigin();
        walkInHouseMgr.update(0.016, playerWorldX, playerWorldZ, orig.x, orig.z);
        camPos.set(playerWorldX - orig.x, playerWorldY + 2.5, playerWorldZ - orig.z + 6.4);
        camLook.set(playerWorldX - orig.x, playerWorldY + 1.15, playerWorldZ - orig.z - 4.0);
      }
      syncRenderTransforms();
    },

    setRenderPaused(paused: boolean) {
      if (isRenderPaused === paused) return;
      isRenderPaused = paused;
      if (paused) {
        keys.clear();
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        rafId = 0;
        timerId = 0;
        worldAudio.silence(true);
      } else if (isMounted && !isBackgroundHidden && !contextLost) {
        lastFrameMs = performance.now();
        hwMonitor?.resetTiming();
        scheduleNextFrame();
      }
    },

    setGraphicsSettings(settings: GraphicsSettings) {
      currentGraphics = settings;
      applyGraphicsToRenderer();
    },

    getSpeedKmH() {
      return vehicleCtrl ? Math.round(Math.abs(vehicleCtrl.speed) * 3.6) : 0;
    },

    getPose() {
      return latestPose;
    },
  };
}
