import * as THREE from 'three';
import { VehicleBodyStyle } from '../data/vehicles';
import {
  DiffType,
  EngineSwapId,
  ExhaustStyle,
  HoodStyle,
  LiveryStyle,
  SpoilerStyle,
  TireCompound,
  VehicleDynoTune,
  WeatherType,
} from '../types/game';
import { groundHeightAt } from './cityCollisions';
import { assetLibrary } from './assetLibrary';
import { ResourceTracker } from './playerController';
import { getVehicleWrapTexture } from './streetwearTextures';
import {
  createVehiclePhysicsState,
  OPEN_WORLD_BOUNDS,
  shiftManualGear,
  stepVehiclePhysics,
  TransmissionMode,
  VehiclePhysicsInput,
  VehiclePhysicsState,
  weatherToRoadGrip,
} from './vehiclePhysics';

export type VehicleInput = VehiclePhysicsInput;

export interface VehicleVisualTuning {
  engineStage?: number;
  turboStage?: number;
  ecuStage?: number;
  brakesStage?: number;
  weightStage?: number;
  suspension?: number; // 0..3
  camberDeg?: number; // 0..12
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
  public readonly position = new THREE.Vector3(-4.2, 0, 26);
  public heading = Math.PI;
  public speed = 0; // units/s
  public lateralSpeed = 0;
  public isDrifting = false;
  public maxTopSpeed = 48;

  private phys: VehiclePhysicsState = createVehiclePhysicsState(0, 12, Math.PI);
  private chassisGroup: THREE.Group;
  private fallbackGroup: THREE.Group;
  private glbGroup: THREE.Group;
  private glbWheels: THREE.Object3D[] = [];
  private glbFrontWheels: THREE.Object3D[] = [];
  private glbLoadGen = 0;
  private aoShadowMat: THREE.MeshBasicMaterial | null = null;
  private bodyMat: THREE.MeshPhysicalMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private caliperMat: THREE.MeshStandardMaterial;
  private headLightMat: THREE.MeshStandardMaterial;
  private tailLightMat: THREE.MeshStandardMaterial;
  private hazardMat: THREE.MeshStandardMaterial;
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
  private nosFlames: THREE.Mesh[] = [];
  private frontWheelPivots: THREE.Group[] = [];
  private wheelCamberGroups: Array<{ group: THREE.Group; side: -1 | 1 }> = [];
  private wheelSpinMeshes: THREE.Object3D[] = [];
  private driftGlowMeshes: THREE.Mesh[] = [];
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
    windowTint: 0.65,
    underglowHex: null,
    wrapStyle: 'oem',
    rims: 'gold',
  };
  private currentWeather: WeatherType = 'sunny';
  private currentHealth = 100;
  private hasFuel = true;

  constructor(tracker: ResourceTracker, colorHex = '#2563eb', bodyStyle: VehicleBodyStyle = 'coupe') {
    this.tracker = tracker;
    this.group = new THREE.Group();
    this.chassisGroup = new THREE.Group();
    this.fallbackGroup = new THREE.Group();
    this.glbGroup = new THREE.Group();
    this.chassisGroup.add(this.fallbackGroup, this.glbGroup);
    this.group.add(this.chassisGroup);

    this.bodyMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        metalness: 0.65,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.55,
      })
    );
    this.rimMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        metalness: 0.88,
        roughness: 0.18,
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
        color: 0xe0f2fe,
        emissive: 0xbae6fd,
        emissiveIntensity: 2.4,
      })
    );
    this.tailLightMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 1.4,
      })
    );
    this.hazardMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.0,
      })
    );
    this.glassMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1528,
        metalness: 0.2,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.68,
      })
    );
    this.underglowMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this.rebuildBody(bodyStyle);
  }

  public get engineOn(): boolean {
    return this.phys.engineOn && this.currentHealth > 0 && this.hasFuel;
  }

  public get isElectric(): boolean {
    return Boolean(this.tuning.isEv || this.tuning.isElectric || this.tuning.engineSwap === 'ev_tri_motor');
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

  public get evBoostActive(): boolean {
    return this.phys.evBoostActive;
  }

  public get evPowerKw(): number {
    return this.phys.evPowerKw;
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
    if (this.currentHealth <= 0) {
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
      rpm: wantOn ? Math.max(950, this.phys.rpm) : 0,
      gear: wantOn ? (this.phys.gear === 0 ? 1 : this.phys.gear) : 0,
    };
    return wantOn;
  }

  public setTransmissionMode(mode: TransmissionMode) {
    this.phys = {
      ...this.phys,
      transmissionMode: mode,
      gear: mode === 'manual' && this.phys.gear === 0 ? 1 : this.phys.gear,
    };
  }

  public shiftGear(delta: 1 | -1) {
    this.phys = shiftManualGear(this.phys, delta);
  }

  public setWeather(weather: WeatherType) {
    this.currentWeather = weather;
  }

  public setVehicleHealth(health: number) {
    const prevHealth = this.currentHealth;
    this.currentHealth = Math.max(0, Math.min(100, health));
    if (this.currentHealth <= 0) {
      this.phys = { ...this.phys, engineOn: false, rpm: 0 };
    } else if (prevHealth <= 0 && this.currentHealth >= 50 && this.hasFuel) {
      this.phys = { ...this.phys, engineOn: true };
    }
  }

  public setTuning(tuning: VehicleVisualTuning) {
    this.tuning = { ...this.tuning, ...tuning };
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
      this.bodyMat.roughness = 0.14;
      this.bodyMat.metalness = 0.68;
      this.bodyMat.clearcoat = 1.0;
      this.bodyMat.iridescence = 0;
    }
    this.bodyMat.needsUpdate = true;

    const rimChoice = this.tuning.rims ?? 'gold';
    if (rimChoice === 'chrome' || rimChoice === 'silver') this.rimMat.color.set('#e2e8f0');
    else if (rimChoice === 'black') this.rimMat.color.set('#18181b');
    else if (rimChoice === 'bronze') this.rimMat.color.set('#b45309');
    else if (rimChoice === 'neon') this.rimMat.color.set('#22d3ee');
    else if (rimChoice === 'white') this.rimMat.color.set('#f8fafc');
    else this.rimMat.color.set('#f59e0b');

    if (this.tuning.caliperHex) {
      this.caliperMat.color.set(this.tuning.caliperHex);
    }
    if (this.tuning.headlightHex) {
      this.headLightMat.color.set(this.tuning.headlightHex);
      this.headLightMat.emissive.set(this.tuning.headlightHex);
    }
    if (typeof this.tuning.windowTint === 'number') {
      this.glassMat.opacity = THREE.MathUtils.clamp(this.tuning.windowTint, 0.35, 0.94);
    }

    // Camber angle visual tilt
    const camberRad = THREE.MathUtils.degToRad(this.tuning.camberDeg ?? 0);
    for (const w of this.wheelCamberGroups) {
      w.group.rotation.z = w.side * camberRad;
    }

    // Spoiler variants
    const spStyle: SpoilerStyle =
      this.tuning.spoilerStyle ??
      (this.tuning.spoiler || this.currentStyle === 'supercar' ? 'gt_carbon' : 'none');
    if (this.spoilerDucktail) this.spoilerDucktail.visible = spStyle === 'ducktail';
    if (this.spoilerGt) this.spoilerGt.visible = spStyle === 'gt_carbon';
    if (this.spoilerSwan) this.spoilerSwan.visible = spStyle === 'swan_neck';
    if (this.spoilerChassis) this.spoilerChassis.visible = spStyle === 'chassis_mount';

    // Hood variants
    const hood = this.tuning.hoodStyle ?? 'stock';
    if (this.hoodCarbonMesh) this.hoodCarbonMesh.visible = hood === 'carbon' || hood === 'vented';
    if (this.hoodScoopGroup) this.hoodScoopGroup.visible = hood === 'twin_scoop' || hood === 'vented';

    // Exhaust variants
    const ex = this.tuning.exhaustStyle ?? 'stock';
    if (this.exhaustStockGroup) this.exhaustStockGroup.visible = ex === 'stock' || ex === 'dual_titanium';
    if (this.exhaustQuadGroup) this.exhaustQuadGroup.visible = ex === 'quad_carbon';
    if (this.exhaustSideGroup) this.exhaustSideGroup.visible = ex === 'side_exit';

    if (this.roofScoopMesh) this.roofScoopMesh.visible = Boolean(this.tuning.roofScoop);
    if (this.splitterExtraMesh) this.splitterExtraMesh.visible = Boolean(this.tuning.frontSplitter);
    if (this.diffuserExtraGroup) this.diffuserExtraGroup.visible = Boolean(this.tuning.rearDiffuser);
    if (this.widebodyGroup) this.widebodyGroup.visible = Boolean(this.tuning.widebody);
    if (this.liveryStripesGroup) {
      this.liveryStripesGroup.visible = Boolean(this.tuning.livery && this.tuning.livery !== 'none');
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

  public syncTransform(x: number, z: number, heading: number, resetVelocity = false) {
    const gy = groundHeightAt(x, z, this.position.y);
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
    }
    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;
  }

  public applyWallCollision(x: number, z: number, normalX: number, normalZ: number) {
    const gy = groundHeightAt(x, z, this.position.y);
    let vx = this.phys.vx;
    let vz = this.phys.vz;
    const dot = vx * normalX + vz * normalZ;
    if (dot < 0) {
      vx -= dot * normalX;
      vz -= dot * normalZ;
      vx *= 0.82;
      vz *= 0.82;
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
    this.group.position.copy(this.position);
  }

  public disposeBodyResources() {
    const preserve = new Set<THREE.Object3D>([this.fallbackGroup, this.glbGroup]);
    for (let i = this.chassisGroup.children.length - 1; i >= 0; i--) {
      const c = this.chassisGroup.children[i];
      if (!preserve.has(c)) this.chassisGroup.remove(c);
    }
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
  }

  public setAppearance(colorHex: string, bodyStyle: VehicleBodyStyle, topSpeed: number, tuning?: VehicleVisualTuning) {
    this.bodyMat.color.set(colorHex);
    this.maxTopSpeed = topSpeed;
    if (tuning) {
      this.tuning = { ...this.tuning, ...tuning };
    }
    if (bodyStyle !== this.currentStyle) {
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
    this.glbLoadGen += 1;
    this.nosFlames = [];
    this.frontWheelPivots = [];
    this.wheelCamberGroups = [];
    this.wheelSpinMeshes = [];
    this.driftGlowMeshes = [];
    this.engineSmokeMeshes = [];
    this.hazardMeshes = [];
    this.engineFireMesh = null;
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
    const shadowMat = t.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.48, depthWrite: false })
    );

    const isBike = style === 'bike';
    const isSuv = style === 'suv' || style === 'ev_suv';
    const isSuper = style === 'supercar' || style === 'coupe';

    // Grounded contact shadow directly underneath car (upgraded asynchronously with ferrari_ao.png)
    const shadowPlane = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 1.1 : 2.62, isBike ? 2.4 : 5.2)),
      shadowMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.032, 0);
    this.chassisGroup.add(shadowPlane);
    if (!isBike) {
      void assetLibrary
        .loadTexture('/assets/textures/ferrari_ao.png', {
          colorSpace: THREE.SRGBColorSpace,
          wrap: THREE.ClampToEdgeWrapping,
        })
        .then((aoTex) => {
          if (!aoTex) return;
          if (!this.aoShadowMat) {
            this.aoShadowMat = t.trackMat(
              new THREE.MeshBasicMaterial({
                map: aoTex,
                blending: THREE.MultiplyBlending,
                toneMapped: false,
                transparent: true,
                premultipliedAlpha: true,
                depthWrite: false,
              })
            );
          }
          shadowPlane.material = this.aoShadowMat;
        });
    }

    this.underglowMesh = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 0.9 : 2.4, isBike ? 2.2 : 4.7)),
      this.underglowMat
    );
    this.underglowMesh.rotation.x = -Math.PI / 2;
    this.underglowMesh.position.set(0, 0.055, 0);
    this.underglowMesh.visible = false;
    this.chassisGroup.add(this.underglowMesh);

    if (isBike) {
      const frame = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.46, 0.44, 1.98)), this.bodyMat);
      frame.position.set(0, 0.56, 0);
      const tank = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 12)), this.bodyMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, 0.84, 0.22);
      const fairing = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.52, 0.36, 0.72)), this.bodyMat);
      fairing.position.set(0, 0.76, 0.6);
      fairing.rotation.x = 0.28;
      const windshield = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.4, 0.26, 0.32)), this.glassMat);
      windshield.position.set(0, 0.98, 0.68);
      windshield.rotation.x = -0.5;
      const seat = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.12, 0.7)), carbonMat);
      seat.position.set(0, 0.79, -0.25);
      const hl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.08)), this.headLightMat);
      hl.position.set(0, 0.72, 1.0);
      const tl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.24, 0.1, 0.08)), this.tailLightMat);
      tl.position.set(0, 0.78, -1.0);
      this.chassisGroup.add(frame, tank, fairing, windshield, seat, hl, tl);

      const flame = new THREE.Mesh(t.trackGeo(new THREE.ConeGeometry(0.11, 0.85, 10)), nosMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0.2, 0.36, -1.35);
      flame.visible = false;
      this.chassisGroup.add(flame);
      this.nosFlames.push(flame);

      const tireGeo = t.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 16));
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = t.trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10));
      rimGeo.rotateZ(Math.PI / 2);
      for (const spec of [
        { z: 0.82, front: true },
        { z: -0.82, front: false },
      ]) {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.34, spec.z);
        const roll = new THREE.Group();
        roll.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, this.rimMat));
        pivot.add(roll);
        this.chassisGroup.add(pivot);
        this.wheelSpinMeshes.push(roll);
        if (spec.front) this.frontWheelPivots.push(pivot);
      }
      this.applyTuningVisuals();
      return;
    }

    const width = isSuv ? 2.08 : 1.98;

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

    // 1b. Semi-Transparent Tinted Glass Canopy + Interior Bucket Seats & Steering Wheel!
    const cabinWidth = width - 0.42;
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

    // Visible Interior Cockpit (Dashboard, Bucket Seats, Steering Wheel)
    const dash = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(cabinWidth - 0.16, 0.22, 0.35)), interiorMat);
    dash.position.set(0, 0.88, 0.52);
    const wheelRing = new THREE.Mesh(t.trackGeo(new THREE.TorusGeometry(0.14, 0.025, 8, 16)), carbonMat);
    wheelRing.position.set(0.34, 0.98, 0.32); // Thai RHD driver position!
    wheelRing.rotation.x = 0.25;
    this.fallbackGroup.add(dash, wheelRing);
    for (const sx of [-0.34, 0.34]) {
      const seatBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.46, 0.1)), seatAccentMat);
      seatBack.position.set(sx, 0.98, -0.22);
      seatBack.rotation.x = -0.18;
      this.fallbackGroup.add(seatBack);
    }

    // Painted sleek roof cap
    const roofY = isSuv ? 1.64 : isSuper ? 1.24 : 1.37;
    const roofCap = new THREE.Mesh(
      t.trackGeo(new THREE.BoxGeometry(cabinWidth - 0.04, 0.07, isSuv ? 2.15 : isSuper ? 1.15 : 1.45)),
      this.bodyMat
    );
    roofCap.position.set(0, roofY, isSuv ? -0.35 : -0.25);
    this.fallbackGroup.add(roofCap);

    // Optional Roof Scoop
    this.roofScoopMesh = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.62)), carbonMat);
    this.roofScoopMesh.position.set(0, roofY + 0.08, -0.15);
    this.roofScoopMesh.visible = false;
    this.chassisGroup.add(this.roofScoopMesh);

    // Optional Hood Carbon Insert & Twin Scoops
    this.hoodCarbonMesh = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.56, 0.05, 1.18)), carbonMat);
    this.hoodCarbonMesh.position.set(0, isSuv ? 1.02 : 0.82, 1.46);
    this.hoodCarbonMesh.rotation.x = 0.08;
    this.hoodCarbonMesh.visible = false;
    this.chassisGroup.add(this.hoodCarbonMesh);

    this.hoodScoopGroup = new THREE.Group();
    for (const sx of [-0.32, 0.32]) {
      const sc = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.28, 0.11, 0.58)), carbonMat);
      sc.position.set(sx, isSuv ? 1.06 : 0.87, 1.45);
      this.hoodScoopGroup.add(sc);
    }
    this.hoodScoopGroup.visible = false;
    this.chassisGroup.add(this.hoodScoopGroup);

    // Optional Racing Livery Stripes
    this.liveryStripesGroup = new THREE.Group();
    const stripeMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.3 }));
    for (const sx of [-0.18, 0.18]) {
      const hoodStripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.03, 1.25)), stripeMat);
      hoodStripe.position.set(sx, isSuv ? 1.03 : 0.82, 1.48);
      hoodStripe.rotation.x = 0.08;
      const roofStripe = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.03, 1.15)), stripeMat);
      roofStripe.position.set(sx, roofY + 0.045, -0.25);
      this.liveryStripesGroup.add(hoodStripe, roofStripe);
    }
    this.liveryStripesGroup.visible = false;
    this.chassisGroup.add(this.liveryStripesGroup);

    // Front Grille + Base Splitter + Extra Front Splitter Aero Lip
    const frontGrille = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width * 0.62, 0.24, 0.08)), carbonMat);
    frontGrille.position.set(0, 0.42, 2.28);
    this.fallbackGroup.add(frontGrille);

    const splitter = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.1, 0.1, 4.58)), carbonMat);
    splitter.position.set(0, 0.22, 0);
    this.fallbackGroup.add(splitter);

    this.splitterExtraMesh = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.26, 0.05, 0.42)), carbonMat);
    this.splitterExtraMesh.position.set(0, 0.18, 2.38);
    this.splitterExtraMesh.visible = false;
    this.chassisGroup.add(this.splitterExtraMesh);

    const diffuser = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.06, 0.26, 0.22)), carbonMat);
    diffuser.position.set(0, 0.34, -2.24);
    this.fallbackGroup.add(diffuser);

    this.diffuserExtraGroup = new THREE.Group();
    for (const fx of [-0.68, -0.34, 0, 0.34, 0.68]) {
      const fin = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.06, 0.26, 0.22)), carbonMat);
      fin.position.set(fx, 0.28, -2.38);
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

    // Widebody Sculpted Arch Flares
    this.widebodyGroup = new THREE.Group();
    const fenderGeo = t.trackGeo(new THREE.BoxGeometry(0.22, 0.4, 1.16));
    for (const [fx, fz] of [
      [-(width / 2 + 0.07), 1.36],
      [width / 2 + 0.07, 1.36],
      [-(width / 2 + 0.07), -1.36],
      [width / 2 + 0.07, -1.36],
    ]) {
      const fender = new THREE.Mesh(fenderGeo, this.bodyMat);
      fender.position.set(fx, 0.56, fz);
      this.widebodyGroup.add(fender);
    }
    this.chassisGroup.add(this.widebodyGroup);

    // 4 Distinct Spoiler Styles
    const wingY = isSuv ? 1.66 : isSuper ? 1.14 : 1.2;
    this.spoilerDucktail = new THREE.Group();
    const duck = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width - 0.16, 0.16, 0.26)), carbonMat);
    duck.position.set(0, isSuv ? 1.6 : 0.92, -2.14);
    duck.rotation.x = 0.42;
    this.spoilerDucktail.add(duck);
    this.chassisGroup.add(this.spoilerDucktail);

    this.spoilerGt = new THREE.Group();
    const gtBlade = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.14, 0.06, 0.34)), carbonMat);
    gtBlade.position.set(0, wingY, -2.06);
    gtBlade.rotation.x = -0.14;
    this.spoilerGt.add(gtBlade);
    for (const sx of [-0.66, 0.66]) {
      const strut = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.06, 0.34, 0.2)), carbonMat);
      strut.position.set(sx, wingY - 0.17, -2.02);
      this.spoilerGt.add(strut);
    }
    this.chassisGroup.add(this.spoilerGt);

    this.spoilerSwan = new THREE.Group();
    const swanBlade = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.34, 0.06, 0.42)), carbonMat);
    swanBlade.position.set(0, wingY + 0.14, -2.15);
    swanBlade.rotation.x = -0.18;
    this.spoilerSwan.add(swanBlade);
    for (const sx of [-0.55, 0.55]) {
      const pylon = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.05, 0.48, 0.22)), carbonMat);
      pylon.position.set(sx, wingY - 0.08, -2.04);
      this.spoilerSwan.add(pylon);
    }
    this.chassisGroup.add(this.spoilerSwan);

    this.spoilerChassis = new THREE.Group();
    const chBlade = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(width + 0.44, 0.07, 0.44)), carbonMat);
    chBlade.position.set(0, wingY + 0.28, -2.3);
    chBlade.rotation.x = -0.2;
    this.spoilerChassis.add(chBlade);
    for (const sx of [-0.52, 0.52]) {
      const mount = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.05, 1.05, 0.18)), carbonMat);
      mount.position.set(sx, wingY - 0.24, -2.32);
      this.spoilerChassis.add(mount);
    }
    this.chassisGroup.add(this.spoilerChassis);

    // Headlights + LED DRL + Taillights + Blinking Amber Hazard Corners
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.1)), this.headLightMat);
      hl.position.set(sx, 0.56, 2.3);
      this.fallbackGroup.add(hl);

      const hzF = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.12)), this.hazardMat);
      hzF.position.set(sx * 1.28, 0.55, 2.26);
      const hzR = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.12)), this.hazardMat);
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
      const pipe = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 10)), tiTipMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, 0.28, -2.36);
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
    this.fallbackGroup.add(this.exhaustStockGroup, this.exhaustQuadGroup, this.exhaustSideGroup);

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
      this.wheelCamberGroups.push({ group: camberGroup, side: spec.side });
      this.wheelSpinMeshes.push(wheelRoll);
      if (spec.front) this.frontWheelPivots.push(pivot);
    }

    this.applyTuningVisuals();
    void this.attachRealGlbVehicle(style, this.glbLoadGen);
  }

  private async attachRealGlbVehicle(style: VehicleBodyStyle, gen: number) {
    const useConcept = style === 'ev_sedan' || style === 'ev_suv';
    const res = await assetLibrary.cloneModel(useConcept ? 'car_concept' : 'ferrari', false);
    if (!res || gen !== this.glbLoadGen) return;

    const root = res.root;
    // Both ferrari.glb & car_concept.glb face -Z naturally -> rotate Y by PI to align with +Z heading
    root.rotation.y = Math.PI;
    const isSuv = style === 'suv' || style === 'ev_suv' || style === 'pickup';
    if (isSuv) {
      root.scale.set(1.06, 1.28, 1.04);
    } else if (style === 'sedan') {
      root.scale.set(1.0, 1.12, 1.0);
    }

    // Ground flush on y=0
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -box.min.y, -center.z);

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const matName = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name).join(' ')
        : mesh.material?.name ?? '';
      const nodeName = mesh.name || '';
      const combo = `${nodeName} ${matName}`.toLowerCase();

      if (combo.includes('body_color') || nodeName === 'body' || combo.includes('paint 1') || combo.includes('paint 2')) {
        mesh.material = this.bodyMat;
      } else if (combo.includes('glass_gray') || nodeName === 'glass' || combo.includes('windshield') || combo.includes('window')) {
        mesh.material = this.glassMat;
      } else if (nodeName.startsWith('rim_') || combo.includes('rim1') || combo.includes('rim2') || nodeName === 'trim') {
        mesh.material = this.rimMat;
      } else if (nodeName === 'brake' || combo.includes('brakepad') || combo.includes('brakes')) {
        mesh.material = this.caliperMat;
      } else if (combo.includes('projector_glass') || nodeName === 'lights' || combo.includes('headlight')) {
        mesh.material = this.headLightMat;
      } else if (combo.includes('taillight') || nodeName === 'lights_red' || combo.includes('brakelight')) {
        mesh.material = this.tailLightMat;
      }
    });

    this.glbWheels = [];
    this.glbFrontWheels = [];
    const wheelNames = useConcept
      ? ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']
      : ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    for (const wn of wheelNames) {
      const wObj = root.getObjectByName(wn);
      if (wObj && wObj.parent) {
        const steerPivot = new THREE.Group();
        steerPivot.position.copy(wObj.position);
        steerPivot.scale.copy(wObj.scale);
        wObj.parent.add(steerPivot);
        wObj.position.set(0, 0, 0);
        wObj.scale.set(1, 1, 1);

        const spinPivot = new THREE.Group();
        steerPivot.add(spinPivot);
        spinPivot.add(wObj);

        this.glbWheels.push(spinPivot);
        if (wn.includes('fl') || wn.includes('fr') || wn.includes('Front')) {
          this.glbFrontWheels.push(steerPivot);
        }
      }
    }

    while (this.glbGroup.children.length > 0) {
      this.glbGroup.remove(this.glbGroup.children[0]);
    }
    this.glbGroup.add(root);
    this.fallbackGroup.visible = false;
  }

  public update(dt: number, input: VehicleInput, isPlayerDriving: boolean) {
    this.phys.x = this.position.x;
    this.phys.z = this.position.z;
    this.phys.heading = this.heading;

    const roadGrip = weatherToRoadGrip(this.currentWeather);
    this.phys = stepVehiclePhysics(
      this.phys,
      dt,
      input,
      this.maxTopSpeed,
      isPlayerDriving,
      OPEN_WORLD_BOUNDS,
      {
        engineStage: this.tuning.engineStage ?? 1,
        turboStage: this.tuning.turboStage ?? 1,
        ecuStage: this.tuning.ecuStage ?? 0,
        brakesStage: this.tuning.brakesStage ?? 0,
        weightStage: this.tuning.weightStage ?? 0,
        suspensionStage: this.tuning.suspension ?? 0,
        diffType: this.tuning.diffType ?? 'open',
        tireCompound: this.tuning.tireCompound ?? 'street',
        engineSwap: this.tuning.engineSwap ?? 'stock',
        isEv: this.tuning.isEv,
        hasFuel: this.hasFuel,
        hasNosKit: this.tuning.hasNosKit,
        vehicleHealth: this.currentHealth,
        radiatorHealth: this.tuning.radiatorHealth ?? Math.min(100, this.currentHealth + 12),
        dynoTune: this.tuning.dynoTune,
        roadGrip,
      }
    );

    let gy = groundHeightAt(this.phys.x, this.phys.z, this.position.y);
    if (this.position.y < -3 || isNaN(this.position.y) || isNaN(this.phys.x) || isNaN(this.phys.z)) {
      this.phys.x = 0;
      this.phys.z = 12;
      this.phys.vx = 0;
      this.phys.vz = 0;
      this.phys.forwardSpeed = 0;
      this.phys.speed = 0;
      gy = groundHeightAt(0, 12, 0);
    }
    const aheadX = this.phys.x + Math.sin(this.phys.heading) * 2.1;
    const aheadZ = this.phys.z + Math.cos(this.phys.heading) * 2.1;
    const behindX = this.phys.x - Math.sin(this.phys.heading) * 2.1;
    const behindZ = this.phys.z - Math.cos(this.phys.heading) * 2.1;
    const slopePitch = -Math.atan2(
      groundHeightAt(aheadX, aheadZ, gy) - groundHeightAt(behindX, behindZ, gy),
      4.2
    );

    this.position.set(this.phys.x, gy, this.phys.z);
    this.heading = this.phys.heading;
    this.speed = this.phys.speed;
    this.lateralSpeed = this.phys.lateralSpeed;
    this.isDrifting = this.phys.isDrifting;

    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;

    const stanceDrop = Math.min(0.11, (this.tuning.suspension ?? 0) * 0.036);
    const engineRevShake = this.phys.isRevving ? Math.sin(performance.now() * 0.09) * 0.014 : 0;
    const crashedTilt = this.currentHealth <= 0 ? 0.08 : 0;

    this.chassisGroup.rotation.x = this.phys.pitchRad + slopePitch + crashedTilt * 0.4;
    this.chassisGroup.rotation.z = this.phys.rollRad + engineRevShake + crashedTilt;
    this.chassisGroup.position.y =
      -stanceDrop +
      (Math.abs(this.speed) > 4
        ? Math.sin(performance.now() * 0.032) * Math.min(0.024, Math.abs(this.speed) * 0.0005)
        : 0);

    const steerVisual = isPlayerDriving ? -input.steer * 0.46 : 0;
    this.frontWheelPivots.forEach((p) => {
      p.rotation.y = THREE.MathUtils.lerp(p.rotation.y, steerVisual, Math.min(1, dt * 12));
    });
    this.glbFrontWheels.forEach((w) => {
      w.rotation.y = THREE.MathUtils.lerp(w.rotation.y, steerVisual, Math.min(1, dt * 12));
    });
    const revSpinBonus = this.phys.isBurnout ? 26 : this.phys.isRevving ? 14 : 0;
    this.wheelSpinMeshes.forEach((w, idx) => {
      // During line-lock burnout, front wheels (0,1) stay locked by brakes while rear wheels (2,3) spin fiercely!
      const spinVel = this.phys.isBurnout && idx < 2 ? 0 : this.phys.forwardSpeed * 2.15 + revSpinBonus;
      w.rotation.x += spinVel * dt;
    });
    this.glbWheels.forEach((w, idx) => {
      const spinVel = this.phys.isBurnout && idx < 2 ? 0 : this.phys.forwardSpeed * 2.15 + revSpinBonus;
      w.rotation.x -= spinVel * dt;
    });

    this.tailLightMat.emissiveIntensity = !isPlayerDriving || !this.engineOn
      ? 0.45
      : input.brake || input.throttle < -0.05
      ? 4.6
      : 1.35;

    const nowMs = performance.now();
    // Blinking hazard lights when damaged heavily (<35 HP), wrecked, or severely overheating
    if (this.currentHealth < 35 || this.phys.isOverheating) {
      const blinkOn = Math.floor(nowMs / 360) % 2 === 0;
      this.hazardMat.emissiveIntensity = blinkOn ? 4.2 : 0.0;
    } else {
      this.hazardMat.emissiveIntensity = 0.0;
    }

    // Strict EV realism: EVs NEVER spray blue NOS or backfire exhaust flames!
    const isEvCar = Boolean(this.tuning.isEv || this.tuning.engineSwap === 'ev_tri_motor');
    const showNos = !isEvCar && this.phys.nosActive && this.phys.forwardSpeed > 2;
    this.nosFlames.forEach((f, idx) => {
      f.visible =
        !isEvCar &&
        (showNos || (this.phys.isRevving && this.phys.rpm > this.phys.redlineRpm * 0.74));
      if (f.visible) {
        const pulse = 0.75 + Math.sin(nowMs * 0.045 + idx) * 0.3;
        f.scale.set(1, showNos ? pulse : pulse * 0.45, 1);
      }
    });

    // Progressive tire smoke from burnout / drifting scaled by tire temperature & wheel slip
    const smokeVisible = this.phys.isBurnout || (this.isDrifting && this.phys.wheelSlipRatio > 0.25);
    const heatScale = 0.85 + Math.min(1.6, Math.max(0, (this.phys.tireTempC - 55) / 55));
    this.driftGlowMeshes.forEach((puff, idx) => {
      puff.visible = smokeVisible;
      if (puff.visible) {
        const s = (0.95 + Math.sin(nowMs * 0.036 + idx * 1.9) * 0.38) * heatScale;
        puff.scale.set(s * 1.15, s * 0.92, s * 1.55);
      }
    });

    // Radiator overheat steam OR crash damage smoke under hood!
    const showDamageSmoke = this.currentHealth < 45 || this.phys.isOverheating;
    this.engineSmokeMeshes.forEach((sm, i) => {
      sm.visible = showDamageSmoke;
      if (showDamageSmoke) {
        const lift = ((nowMs * 0.0024 + i * 0.33) % 1) * 1.25;
        sm.position.y = 0.95 + lift;
        const sc = (this.phys.isOverheating ? 0.82 : 0.65) + lift * 1.15;
        sm.scale.set(sc, sc, sc);
      }
    });
    if (this.engineFireMesh) {
      const showFire = this.currentHealth < 20;
      this.engineFireMesh.visible = showFire;
      if (showFire) {
        const flicker = 0.8 + Math.sin(nowMs * 0.06) * 0.32;
        this.engineFireMesh.scale.set(1, flicker, 1);
      }
    }
  }
}
