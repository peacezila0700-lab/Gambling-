import * as THREE from 'three';
import { VehicleBodyStyle } from '../data/vehicles';
import {
  DiffType,
  DrivetrainType,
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
import { deriveMechanicalSymptoms, VehicleMechanicalSymptoms } from './vehicleDamage';
import { assetLibrary } from './assetLibrary';
import { ResourceTracker } from './playerController';
import { getVehicleWrapTexture } from './streetwearTextures';
import { createSoftHeadlightBeamTexture } from './realisticShaders';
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
  private glbWheelFitments: Array<{ steerPivot: THREE.Group; camberGroup: THREE.Group; baseX: number; baseScaleX: number; baseScaleY: number; baseScaleZ: number; side: -1 | 1 }> = [];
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
  private nosFlames: THREE.Mesh[] = [];
  private frontWheelPivots: THREE.Group[] = [];
  private wheelCamberGroups: Array<{ pivot: THREE.Group; group: THREE.Group; baseX: number; side: -1 | 1 }> = [];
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
    windowTint: 0.42,
    underglowHex: null,
    wrapStyle: 'oem',
    rims: 'gold',
  };
  private currentWeather: WeatherType = 'sunny';
  private currentHealth = 100;
  private hasFuel = true;
  private surfaceGripMult = 1.0;
  private surfaceRollingDrag = 0.013;
  private _alignmentPull = 0;
  private _hydrolocked = false;
  private verticalVel = 0;
  private isAirborne = false;
  private landingHeave = 0;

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
        color: 0x0b1528,
        metalness: 0.15,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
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
    return this.phys.engineOn && this.currentHealth > 0 && this.hasFuel && !this._hydrolocked;
  }

  public get isElectric(): boolean {
    return Boolean(this.tuning.isEv || this.tuning.isElectric || this.tuning.engineSwap === 'ev_tri_motor');
  }

  public get isEvPowertrain(): boolean {
    return this.isElectric;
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

  public toggleHeadlights(force?: boolean): boolean {
    this._headlightsOn = typeof force === 'boolean' ? force : !this._headlightsOn;
    this.headLightMat.emissiveIntensity = this._headlightsOn ? 2.6 : 0.25;
    for (const sp of this.headlightSpotLights) {
      sp.intensity = this._headlightsOn ? 145 : 0;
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
    if (this.glbBounds?.isConcept) {
      for (const sm of this.glbSeatMeshes) {
        sm.visible = !active;
      }
    }
  }

  public getCameraAnchorWorld(mode: 'hood' | 'cockpit', outPos: THREE.Vector3, outLook: THREE.Vector3) {
    this.chassisGroup.updateMatrixWorld(true);
    const isBike = this.currentStyle === 'bike';
    const isSuv = this.currentStyle === 'suv' || this.currentStyle === 'ev_suv' || this.currentStyle === 'pickup';
    if (mode === 'hood') {
      if (this.glbBounds && !isBike) {
        const h = this.glbBounds.maxY - this.glbBounds.minY;
        outPos.set(0, this.glbBounds.minY + h * 0.86, this.glbBounds.maxZ - 0.92);
        outLook.set(0, this.glbBounds.minY + h * 0.72, this.glbBounds.maxZ + 20);
      } else {
        outPos.set(0, isBike ? 1.15 : isSuv ? 1.24 : 1.04, isBike ? 0.42 : 0.96);
        outLook.set(0, isBike ? 1.05 : isSuv ? 1.16 : 0.92, 20);
      }
    } else if (this.glbSteerPos && !isBike) {
      outPos.set(this.glbSteerPos.x, this.glbSteerPos.y + 0.23, this.glbSteerPos.z - 0.36);
      outLook.set(this.glbSteerPos.x * 0.9, this.glbSteerPos.y + 0.04, this.glbSteerPos.z + 14);
    } else {
      const eyeX = isBike ? 0 : -0.34;
      const eyeY = isBike ? 1.28 : isSuv ? 1.38 : 1.16;
      outPos.set(eyeX, eyeY, isBike ? 0.12 : -0.02);
      outLook.set(eyeX * 0.8, eyeY - 0.08, 16);
    }
    this.chassisGroup.localToWorld(outPos);
    this.chassisGroup.localToWorld(outLook);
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
    // Bent front/side axle pulls steering toward damaged side
    if (s >= 0.35) {
      const sideSign = Math.abs(localDirX) > 0.15 ? Math.sign(localDirX) : Math.random() > 0.5 ? 1 : -1;
      this._alignmentPull = THREE.MathUtils.clamp(this._alignmentPull + sideSign * s * 0.08, -0.26, 0.26);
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
    const massFactor = THREE.MathUtils.clamp(otherMassRatio / (1 + Math.max(0.2, otherMassRatio)), 0.18, 0.78);
    const impulseMag = (closing < 0 ? -closing * 1.25 : 4.5) * massFactor;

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
    const yawKick = THREE.MathUtils.clamp(hitLocalX * impulseMag * 0.11, -1.6, 1.6);

    this.phys = {
      ...this.phys,
      vx: nextVx,
      vz: nextVz,
      forwardSpeed: nextFwd,
      lateralSpeed: nextLat,
      speed: nextSpeed,
      yawRate: THREE.MathUtils.clamp(this.phys.yawRate + yawKick, -2.8, 2.8),
    };
    this.speed = nextSpeed;
    this.lateralSpeed = nextLat;

    const dentStrength = THREE.MathUtils.clamp(impulseMag / 16, 0.18, 0.95);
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
    } else if (prevHealth <= 0 && this.currentHealth >= 50 && this.hasFuel && !this._hydrolocked) {
      this.phys = { ...this.phys, engineOn: true };
    }
    if (this.currentHealth >= 99) {
      this.repairDeformation();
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
      for (const sp of this.headlightSpotLights) {
        sp.color.set(this.tuning.headlightHex);
      }
    }
    if (typeof this.tuning.windowTint === 'number') {
      this.glassMat.opacity = THREE.MathUtils.clamp(this.tuning.windowTint, 0.25, 0.72);
    }

    // Camber angle + Wheel Offset + Rim/Tire Diameter Scale applied to BOTH procedural & GLB wheels!
    const camberRad = THREE.MathUtils.degToRad(this.tuning.camberDeg ?? 0);
    const offsetMeters = ((this.tuning.wheelOffsetMm ?? 0) / 1000) * 3.5; // visibly noticeable -3.5cm..+8.75cm stance shift
    const wheelScale = THREE.MathUtils.clamp(this.tuning.wheelSizeScale ?? 1.0, 0.9, 1.16);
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

    // Exhaust variants (strictly hidden on EVs; GLB cars already include built-in stock exhausts)
    const isEvCar = Boolean(this.tuning.isEv || this.tuning.isElectric || this.tuning.engineSwap === 'ev_tri_motor');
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

    if (this.roofScoopMesh) this.roofScoopMesh.visible = Boolean(this.tuning.roofScoop);
    if (this.splitterExtraMesh) this.splitterExtraMesh.visible = Boolean(this.tuning.frontSplitter);
    if (this.diffuserExtraGroup) this.diffuserExtraGroup.visible = Boolean(this.tuning.rearDiffuser);
    if (this.widebodyGroup) this.widebodyGroup.visible = !this.hasGlbLoaded && Boolean(this.tuning.widebody);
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
      this.verticalVel = 0;
      this.isAirborne = false;
      this.landingHeave = 0;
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
    if (this.groundShadowMesh && this.groundShadowMesh.parent) {
      this.groundShadowMesh.parent.remove(this.groundShadowMesh);
    }
    if (this.underglowMesh && this.underglowMesh.parent) {
      this.underglowMesh.parent.remove(this.underglowMesh);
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
    this.aoShadowMat = null;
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
    const isPickup = style === 'pickup';
    const isSuv = style === 'suv' || style === 'ev_suv' || isPickup;
    const isSuper = style === 'supercar' || style === 'coupe';

    // Grounded contact shadow & neon underglow anchored directly to this.group so they stay flush on asphalt
    const shadowPlane = new THREE.Mesh(
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 1.15 : 2.62, isBike ? 2.45 : 5.2)),
      shadowMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.032, 0);
    this.group.add(shadowPlane);
    this.groundShadowMesh = shadowPlane;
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
      t.trackGeo(new THREE.PlaneGeometry(isBike ? 0.92 : 2.4, isBike ? 2.25 : 4.7)),
      this.underglowMat
    );
    this.underglowMesh.rotation.x = -Math.PI / 2;
    this.underglowMesh.position.set(0, 0.055, 0);
    this.underglowMesh.visible = false;
    this.group.add(this.underglowMesh);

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

      const tireGeo = t.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 16));
      tireGeo.rotateZ(Math.PI / 2);
      const rimGeo = t.trackGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.19, 12));
      rimGeo.rotateZ(Math.PI / 2);
      const discGeo = t.trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14));
      discGeo.rotateZ(Math.PI / 2);

      // Steerable Front Fork + Clip-on Handlebars + Mirrors + Twin Wheels
      const steerAssembly = new THREE.Group();
      steerAssembly.position.set(0, 0, 0.56);
      for (const fx of [-0.13, 0.13]) {
        const fork = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.032, 0.028, 0.68, 8)), goldForkMat);
        fork.position.set(fx, 0.64, 0.12);
        fork.rotation.x = -0.36;
        const bar = new THREE.Mesh(t.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8)), carbonMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(fx * 1.95, 0.94, -0.02);
        const mirror = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.12, 0.06, 0.08)), carbonMat);
        mirror.position.set(fx * 2.5, 1.01, 0.05);
        steerAssembly.add(fork, bar, mirror);
      }
      const frontHubPivot = new THREE.Group();
      frontHubPivot.position.set(0, 0.34, 0.26);
      const frontRoll = new THREE.Group();
      const frontDisc = new THREE.Mesh(discGeo, exhaustMat);
      frontDisc.position.x = 0.08;
      frontRoll.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, this.rimMat), frontDisc);
      frontHubPivot.add(frontRoll);
      steerAssembly.add(frontHubPivot);
      this.chassisGroup.add(steerAssembly);
      this.wheelSpinMeshes.push(frontRoll);
      this.frontWheelPivots.push(steerAssembly);

      const rearPivot = new THREE.Group();
      rearPivot.position.set(0, 0.34, -0.82);
      const rearRoll = new THREE.Group();
      const rearDisc = new THREE.Mesh(discGeo, exhaustMat);
      rearDisc.position.x = -0.08;
      rearRoll.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, this.rimMat), rearDisc);
      rearPivot.add(rearRoll);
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
      const seatBack = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.46, 0.1)), seatAccentMat);
      seatBack.position.set(sx, isPickup ? 1.08 : 0.98, isPickup ? -0.02 : -0.22);
      seatBack.rotation.x = -0.18;
      this.fallbackGroup.add(seatBack);
    }

    // Articulated Cabin Driver (head, torso, arms reaching steering wheel) + Turning Wheel inside chassisGroup
    const driverGroup = new THREE.Group();
    const skinMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.6 }));
    const jacketMat = t.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }));
    const driverX = -0.34; // Authentic Thailand RHD right-side driver seat (-X when forward = +Z)
    const driverZOff = isPickup ? 0.2 : 0;
    const driverYOff = isPickup ? 0.1 : 0;
    const dTorso = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.36, 0.44, 0.22)), jacketMat);
    dTorso.position.set(driverX, 0.88 + driverYOff, -0.14 + driverZOff);
    dTorso.rotation.x = -0.14;
    const dHead = new THREE.Mesh(t.trackGeo(new THREE.SphereGeometry(0.135, 10, 8)), skinMat);
    dHead.position.set(driverX, 1.18 + driverYOff, -0.16 + driverZOff);
    const dHair = new THREE.Mesh(
      t.trackGeo(new THREE.SphereGeometry(0.142, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      carbonMat
    );
    dHair.position.set(driverX, 1.2 + driverYOff, -0.17 + driverZOff);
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
    driverGroup.add(dTorso, dHead, dHair, steerPivot);
    this.driverBodyMeshes.push(dTorso, dHead, dHair);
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

    // Headlights + Physical Candela SpotLights (castShadow = false) + Feathered Ground Cones
    const softBeamTex = createSoftHeadlightBeamTexture();
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(t.trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.1)), this.headLightMat);
      hl.position.set(sx, 0.56, 2.3);
      this.fallbackGroup.add(hl);

      const spot = new THREE.SpotLight(
        this.tuning.headlightHex ? new THREE.Color(this.tuning.headlightHex) : 0xe0f2fe,
        this._headlightsOn ? 145 : 0,
        58,
        0.52,
        0.68,
        1.8
      );
      spot.castShadow = false;
      spot.position.set(sx, 0.62, 2.26);
      spot.target.position.set(sx, 0.14, 20.0);
      this.chassisGroup.add(spot, spot.target);
      this.headlightSpotLights.push(spot);

      // Smooth radially feathered additive headlight illumination cone on asphalt
      const beamMat = t.trackMat(
        new THREE.MeshBasicMaterial({
          map: softBeamTex,
          color: this.tuning.headlightHex ? new THREE.Color(this.tuning.headlightHex) : 0xe0f2fe,
          transparent: true,
          opacity: 0.34,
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
      this.wheelCamberGroups.push({ pivot, group: camberGroup, baseX: spec.x, side: spec.side });
      this.wheelSpinMeshes.push(wheelRoll);
      if (spec.front) this.frontWheelPivots.push(pivot);
    }

    this.applyTuningVisuals();
    void this.attachRealGlbVehicle(style, this.glbLoadGen);
  }

  private async attachRealGlbVehicle(style: VehicleBodyStyle, gen: number) {
    if (style === 'pickup') return;
    const useConcept =
      style === 'ev_sedan' ||
      style === 'ev_suv' ||
      style === 'compact' ||
      style === 'sedan' ||
      style === 'suv';
    const res = await assetLibrary.cloneModel(useConcept ? 'car_concept' : 'ferrari', false);
    if (!res || gen !== this.glbLoadGen) return;

    const root = res.root;
    const modelWrap = new THREE.Group();
    modelWrap.add(root);

    // ferrari.glb faces -Z naturally -> rotate Y by PI to align with +Z heading; car_concept.glb faces +Z!
    root.rotation.y = useConcept ? 0 : Math.PI;
    const isSuv = style === 'suv' || style === 'ev_suv';
    const uniScale = isSuv ? 1.07 : style === 'compact' || style === 'ev_sedan' ? 0.96 : 1.0;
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
    const wheelNames = useConcept
      ? ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']
      : ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    const hubPos = new THREE.Vector3();
    for (const wn of wheelNames) {
      const wObj = root.getObjectByName(wn);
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

        const isFront = wn.includes('fl') || wn.includes('fr') || wn.includes('Front');
        if (useConcept && isFront) {
          // Attach first while straight so world orientation is preserved, then apply +30 deg Y to zero baked -30 deg turn
          const straightenGroup = new THREE.Group();
          spinPivot.add(straightenGroup);
          straightenGroup.attach(wObj);
          straightenGroup.rotation.y = Math.PI / 6;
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
          baseScaleX: steerPivot.scale.x,
          baseScaleY: steerPivot.scale.y,
          baseScaleZ: steerPivot.scale.z,
          side,
        });
        this.glbWheels.push(spinPivot);
        if (isFront) {
          this.glbFrontWheels.push(steerPivot);
        }
      }
    }

    // Calibrate bodykit / aero / exhaust attachment bounds cleanly to exact canonical GLB shell!
    modelWrap.updateMatrixWorld(true);
    const glbBox = new THREE.Box3().setFromObject(modelWrap);
    const rearZ = glbBox.min.z;
    const frontZ = glbBox.max.z;
    const roofMaxY = glbBox.max.y;
    const sideHalfX = Math.max(Math.abs(glbBox.min.x), Math.abs(glbBox.max.x));
    const scaleRearShift = rearZ + 2.25;
    const scaleFrontShift = frontZ - 2.3;
    if (this.splitterExtraMesh) {
      this.splitterExtraMesh.position.z += scaleFrontShift;
      this.splitterExtraMesh.position.y = Math.max(0.14, glbBox.min.y + 0.14);
    }
    if (this.diffuserExtraGroup) {
      this.diffuserExtraGroup.position.z = rearZ + 2.25;
    }
    if (this.exhaustStockGroup) this.exhaustStockGroup.position.z = scaleRearShift;
    if (this.exhaustQuadGroup) this.exhaustQuadGroup.position.z = scaleRearShift;
    if (this.exhaustSideGroup) this.exhaustSideGroup.scale.x = Math.max(0.95, sideHalfX / 1.0);
    if (this.widebodyGroup) {
      this.widebodyGroup.scale.set(Math.max(0.96, sideHalfX / 1.02), 1, 1);
    }
    if (this.roofScoopMesh) {
      this.roofScoopMesh.position.y = roofMaxY + 0.04;
    }
    for (const sp of [this.spoilerDucktail, this.spoilerGt, this.spoilerSwan, this.spoilerChassis]) {
      if (sp) {
        sp.position.z = scaleRearShift * 0.9;
        sp.position.y = isSuv ? roofMaxY - 1.5 : 0;
      }
    }
    for (const fl of this.nosFlames) {
      fl.position.z = rearZ - 0.52;
    }
    for (const sp of this.headlightSpotLights) {
      sp.position.z = frontZ - 0.08;
    }
    for (const bm of this.headlightBeamMeshes) {
      bm.position.z = frontZ + 5.75;
    }
    this.driftGlowMeshes.forEach((puff, idx) => {
      puff.position.z = rearZ + 0.55 - (idx >= 2 ? 0.45 : 0);
    });

    this.glbSteerWheelObj = root.getObjectByName(useConcept ? 'InteriorSteeringCylinder' : 'steering_wheel') ?? null;
    this.glbSteerRestQuat = this.glbSteerWheelObj ? this.glbSteerWheelObj.quaternion.clone() : null;
    this.glbSteerAngle = 0;

    const steerObj =
      root.getObjectByName(useConcept ? 'InteriorSteeringWheel01' : 'steering_wheel') ??
      root.getObjectByName('InteriorSteeringDash');
    const localSteerPos = steerObj
      ? new THREE.Box3().setFromObject(steerObj).getCenter(new THREE.Vector3())
      : null;

    while (this.glbGroup.children.length > 0) {
      this.glbGroup.remove(this.glbGroup.children[0]);
    }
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
      if (localSteerPos) {
        this.cabinDriverGroup.position.set(
          localSteerPos.x - -0.34,
          localSteerPos.y - 1.1,
          localSteerPos.z - 0.34
        );
      } else {
        this.cabinDriverGroup.position.set(0, -0.14, -0.06);
      }
    }
    if (this.cabinSteerPivot) {
      this.cabinSteerPivot.visible = !localSteerPos;
    }
    this.fallbackGroup.visible = false;
    this.applyTuningVisuals();
  }

  public update(dt: number, input: VehicleInput, isPlayerDriving: boolean) {
    this.phys.x = this.position.x;
    this.phys.z = this.position.z;
    this.phys.heading = this.heading;

    const preAheadX = this.phys.x + Math.sin(this.phys.heading) * 2.1;
    const preAheadZ = this.phys.z + Math.cos(this.phys.heading) * 2.1;
    const preBehindX = this.phys.x - Math.sin(this.phys.heading) * 2.1;
    const preBehindZ = this.phys.z - Math.cos(this.phys.heading) * 2.1;
    const preSlopePitchRad = Math.atan2(
      groundHeightAt(preAheadX, preAheadZ, this.position.y) -
        groundHeightAt(preBehindX, preBehindZ, this.position.y),
      4.2
    );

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
        coolingStage: this.tuning.coolingStage ?? 0,
        clutchStage: this.tuning.clutchStage ?? 0,
        drivetrain: this.tuning.drivetrain,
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
        surfaceGripMult: this.surfaceGripMult,
        surfaceRollingDrag: this.surfaceRollingDrag,
        alignmentPull: this._alignmentPull,
        hydrolocked: this._hydrolocked,
        slopePitchRad: this.isAirborne ? 0 : preSlopePitchRad,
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
      this.verticalVel = 0;
      this.isAirborne = false;
      this.landingHeave = 0;
      gy = groundHeightAt(0, 12, 0);
      this.position.y = gy;
    }

    let nextY = gy;
    const heightAboveGround = this.position.y - gy;
    if (heightAboveGround > 0.35 || this.isAirborne) {
      this.isAirborne = true;
      this.verticalVel -= 13.8 * dt;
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
      this.verticalVel = THREE.MathUtils.clamp(((gy - this.position.y) / Math.max(0.01, dt)) * 0.35, -1, 3.0);
    }
    this.landingHeave = THREE.MathUtils.lerp(this.landingHeave, 0, Math.min(1, dt * 8.5));

    const aheadX = this.phys.x + Math.sin(this.phys.heading) * 2.1;
    const aheadZ = this.phys.z + Math.cos(this.phys.heading) * 2.1;
    const behindX = this.phys.x - Math.sin(this.phys.heading) * 2.1;
    const behindZ = this.phys.z - Math.cos(this.phys.heading) * 2.1;
    const slopePitch = this.isAirborne
      ? THREE.MathUtils.clamp(-this.verticalVel * 0.032, -0.35, 0.25)
      : -Math.atan2(
          groundHeightAt(aheadX, aheadZ, nextY) - groundHeightAt(behindX, behindZ, nextY),
          4.2
        );

    this.position.set(this.phys.x, nextY, this.phys.z);
    this.heading = this.phys.heading;
    this.speed = this.phys.speed;
    this.lateralSpeed = this.phys.lateralSpeed;
    this.isDrifting = this.phys.isDrifting;

    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;

    const rideOffsetM = ((this.tuning.dynoTune?.rideHeightMm ?? 0) / 1000);
    const stanceDrop = Math.min(0.14, Math.max(-0.08, (this.tuning.suspension ?? 0) * 0.036 - rideOffsetM));
    const engineRevShake = this.phys.isRevving ? Math.sin(performance.now() * 0.09) * 0.014 : 0;
    const crashedTilt = this.currentHealth <= 0 ? 0.08 : Math.abs(this._alignmentPull) * 0.14;

    this.chassisGroup.rotation.x = this.phys.pitchRad + slopePitch + crashedTilt * 0.4;
    this.chassisGroup.rotation.z = this.phys.rollRad + engineRevShake + crashedTilt;
    this.chassisGroup.position.y =
      -stanceDrop -
      this.landingHeave +
      (Math.abs(this.speed) > 4 && !this.isAirborne
        ? Math.sin(performance.now() * 0.032) * Math.min(0.024, Math.abs(this.speed) * 0.0005)
        : 0);

    const steerVisual = isPlayerDriving ? -input.steer * 0.46 : 0;
    if (this.bikeRiderGroup) {
      this.bikeRiderGroup.visible = isPlayerDriving && !this.isCockpitView;
      if (this.bikeRiderGroup.visible) {
        this.bikeRiderGroup.rotation.z = THREE.MathUtils.lerp(
          this.bikeRiderGroup.rotation.z,
          isPlayerDriving ? -input.steer * 0.16 : 0,
          Math.min(1, dt * 10)
        );
      }
    }
    if (this.cabinDriverGroup) {
      this.cabinDriverGroup.visible = isPlayerDriving && !this.isCockpitView;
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
    }

    // Broken headlight flicker realism when front integrity < 44%
    const hlFlicker = !symptoms.headlightBroken || Math.sin(nowSec * 29) > -0.25;
    const hlActive = this._headlightsOn && hlFlicker;
    this.headLightMat.emissiveIntensity =
      !this.engineOn && !this._headlightsOn ? 0.12 : hlActive ? 2.6 : 0.18;
    const spotIntensity = isPlayerDriving && hlActive && this.engineOn ? 145 : hlActive ? 55 : 0;
    for (const sp of this.headlightSpotLights) {
      sp.intensity = spotIntensity;
    }
    this.headlightBeamMeshes.forEach((bm, idx) => {
      const brokenOneSide = symptoms.headlightBroken && idx === 0 && Math.sin(nowSec * 19) < 0.1;
      bm.visible = hlActive && !brokenOneSide && (this.engineOn || isPlayerDriving);
    });

    this.tailLightMat.emissiveIntensity = !isPlayerDriving || !this.engineOn
      ? 0.45
      : input.brake || input.throttle < -0.05
      ? 4.6
      : 1.35;

    const blinkOn = Math.floor(nowMs / 360) % 2 === 0;
    const hazardActive = this.currentHealth < 35 || this.phys.isOverheating || this._signalMode === 'hazard';
    this.hazardMat.emissiveIntensity = hazardActive && blinkOn ? 4.2 : 0.0;
    this.leftBlinkerMat.emissiveIntensity =
      (hazardActive || this._signalMode === 'left') && blinkOn ? 4.2 : 0.0;
    this.rightBlinkerMat.emissiveIntensity =
      (hazardActive || this._signalMode === 'right') && blinkOn ? 4.2 : 0.0;

    // Strict EV realism: EVs NEVER spray blue NOS or backfire exhaust flames!
    const isEvCar = Boolean(this.tuning.isEv || this.tuning.engineSwap === 'ev_tri_motor');
    const showNos = !isEvCar && !symptoms.engineStalled && this.phys.nosActive && this.phys.forwardSpeed > 2;
    const showBackfire = !isEvCar && !symptoms.engineStalled && this.phys.isRevving && this.phys.rpm > this.phys.redlineRpm * 0.78;
    this.nosFlames.forEach((f, idx) => {
      f.visible = showNos || showBackfire;
      if (f.visible) {
        const pulse = 0.72 + Math.sin(nowMs * 0.052 + idx * 1.7) * 0.28;
        f.scale.set(showNos ? 0.92 : 0.65, showNos ? pulse * 1.15 : pulse * 0.42, showNos ? 0.92 : 0.65);
      }
    });

    // Smooth billowing rising tire smoke anchored at rear wheels (never static stuck spheres!)
    const smokeVisible = this.phys.isBurnout || (this.isDrifting && this.phys.wheelSlipRatio > 0.22);
    const heatScale = 0.78 + Math.min(1.45, Math.max(0, (this.phys.tireTempC - 50) / 55));
    this.driftGlowMeshes.forEach((puff, idx) => {
      puff.visible = smokeVisible;
      if (puff.visible) {
        const cycle = (nowSec * 2.1 + idx * 0.47) % 1;
        puff.position.y = 0.26 + cycle * 0.95;
        const baseRearZ = this.glbBounds ? this.glbBounds.minZ + 0.55 : -1.55;
        puff.position.z = baseRearZ - cycle * 1.15;
        const s = (0.52 + cycle * 1.15) * heatScale;
        puff.scale.set(s * 1.05, s * 0.85, s * 1.35);
        const mat = puff.material as THREE.MeshBasicMaterial;
        if (mat && 'opacity' in mat) {
          mat.opacity = Math.max(0.06, (1 - cycle) * 0.46);
        }
      }
    });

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
