import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { createProceduralAtlases } from './textures';
import { assetLibrary, HdriKey } from './assetLibrary';
import {
  getPresetDefaults,
  GraphicsSettings,
  RtxPipelineController,
} from './rtxPipeline';
import { PlayerOutfit, PropertyTier, WeatherType } from '../types/game';
import { VehicleBodyStyle } from '../data/vehicles';
import { PlayerOnFootController, ResourceTracker } from './playerController';
import { disposeStreetwearTextures } from './streetwearTextures';
import { VehicleDriveController, VehicleVisualTuning } from './vehicleController';
import { TransmissionMode, OPEN_WORLD_BOUNDS, weatherToRoadGrip } from './vehiclePhysics';
import { CityLivingWorld, PunchHitResult } from './cityEntities';
import { HomeInteriorBuilder, InteriorSpotAction } from './interiorScene';
import { buildCityLandmarks, CityLandmarksController } from './cityLandmarks';
import {
  CITY_LANDMARKS,
  CityBoxCollider,
  CityLandmarkAction,
  findNearestLandmark,
  groundHeightAt,
  resolveCircleBuildingCollisions,
} from './cityCollisions';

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
  coolantTempC: number;
  isOverheating: boolean;
  tireTempC: number;
  tireWearPct: number;
  isBurnout: boolean;
  evBoostActive: boolean;
  evPowerKw: number;
  fuelBurnDelta: number;
  fps: number;
  isDrifting: boolean;
  inVehicle: boolean;
  nearVehicle: boolean;
  isIndoors: boolean;
  nearbyInteriorAction: InteriorSpotAction | null;
  nearbyInteriorLabelTh: string | null;
  nearbyLandmarkId: string | null;
  nearbyLandmarkAction: CityLandmarkAction | null;
  nearbyLandmarkPromptTh: string | null;
}

export interface ThreeSceneCallbacks {
  onPoseUpdate?: (pose: PlayerPose) => void;
  onToggleVehicleRequest?: (inVehicle: boolean) => void;
  onToggleEngineRequest?: () => void;
  onInteractRequest?: () => void;
  onPhoneRequest?: () => void;
  onTrafficCollision?: (hitPolice: boolean, impactDamage?: number) => void;
  onPoliceRam?: (damage: number) => void;
  onPoliceNear?: (dist: number) => void;
  onPunchNpc?: (result: PunchHitResult) => void;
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
  enterHomeInterior: (tier: PropertyTier, furnitureOwned: string[], pcTier?: number) => void;
  exitHomeInterior: () => void;
  updateHomeInterior: (tier: PropertyTier, furnitureOwned: string[], pcTier?: number) => void;
  teleportTo: (x: number, z: number) => void;
  enterOrSummonVehicle: () => { inVehicle: boolean; summoned: boolean };
  exitVehicle: () => void;
  toggleEngine: (force?: boolean) => boolean;
  setTransmissionMode: (mode: TransmissionMode) => void;
  shiftGear: (delta: 1 | -1) => void;
  triggerPunch: () => boolean;
  setVehicleAppearance: (
    colorHex: string,
    bodyStyle: VehicleBodyStyle,
    topSpeed: number,
    tuning?: VehicleVisualTuning
  ) => void;
  setVehicleHealth: (health: number) => void;
  setVehicleFuel: (fuel: number) => void;
  setVehicleNosCharge: (charge: number) => void;
  setTireWearPct: (wearPct: number) => void;
  setNosCharge: (charge: number) => void;
  setOutfitAppearance: (outfit: PlayerOutfit, heightCm?: number) => void;
  setGraphicsSettings: (settings: GraphicsSettings) => void;
  getSpeedKmH: () => number;
  getPose: () => PlayerPose;
}

interface SkyColors {
  zenith: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  neonEmissive: number;
}

const SKY_NOON: SkyColors = {
  zenith: new THREE.Color('#0284c7'),
  horizon: new THREE.Color('#bae6fd'),
  fog: new THREE.Color('#7dd3fc'),
  sunIntensity: 1.55,
  hemiIntensity: 0.95,
  neonEmissive: 0.45,
};

const SKY_SUNSET: SkyColors = {
  zenith: new THREE.Color('#3b1d5e'),
  horizon: new THREE.Color('#fb7185'),
  fog: new THREE.Color('#be4b78'),
  sunIntensity: 1.15,
  hemiIntensity: 0.72,
  neonEmissive: 1.25,
};

const SKY_NIGHT: SkyColors = {
  zenith: new THREE.Color('#050814'),
  horizon: new THREE.Color('#172554'),
  fog: new THREE.Color('#090f24'),
  sunIntensity: 0.28,
  hemiIntensity: 0.42,
  neonEmissive: 1.75,
};

const SKY_DAWN: SkyColors = {
  zenith: new THREE.Color('#1e1b4b'),
  horizon: new THREE.Color('#fdba74'),
  fog: new THREE.Color('#7c5295'),
  sunIntensity: 0.9,
  hemiIntensity: 0.65,
  neonEmissive: 0.95,
};

function computeSkyAtHour(hourFloat: number, outZenith: THREE.Color, outHorizon: THREE.Color, outFog: THREE.Color) {
  let a: SkyColors = SKY_NIGHT;
  let b: SkyColors = SKY_NIGHT;
  let t = 0;

  if (hourFloat >= 5 && hourFloat < 8) {
    a = SKY_NIGHT;
    b = SKY_DAWN;
    t = (hourFloat - 5) / 3;
  } else if (hourFloat >= 8 && hourFloat < 11) {
    a = SKY_DAWN;
    b = SKY_NOON;
    t = (hourFloat - 8) / 3;
  } else if (hourFloat >= 11 && hourFloat < 16.5) {
    a = SKY_NOON;
    b = SKY_NOON;
    t = 0;
  } else if (hourFloat >= 16.5 && hourFloat < 19.5) {
    a = SKY_NOON;
    b = SKY_SUNSET;
    t = (hourFloat - 16.5) / 3;
  } else if (hourFloat >= 19.5 && hourFloat < 21.5) {
    a = SKY_SUNSET;
    b = SKY_NIGHT;
    t = (hourFloat - 19.5) / 2;
  }

  outZenith.copy(a.zenith).lerp(b.zenith, t);
  outHorizon.copy(a.horizon).lerp(b.horizon, t);
  outFog.copy(a.fog).lerp(b.fog, t);
  return {
    sunIntensity: THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t),
    hemiIntensity: THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t),
    neonEmissive: THREE.MathUtils.lerp(a.neonEmissive, b.neonEmissive, t),
  };
}

export function createThreeSceneController(callbacks: ThreeSceneCallbacks = {}): ThreeSceneController {
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let pmremGenerator: THREE.PMREMGenerator | null = null;
  let envRenderTarget: THREE.WebGLRenderTarget | null = null;
  let rtxPipeline: RtxPipelineController | null = null;
  let activeGfxSettings: GraphicsSettings = getPresetDefaults('medium');
  let mountContainerRef: HTMLDivElement | null = null;
  let isSoftwareGlFlag = false;
  let currentFps = 60;
  let fpsFrameCount = 0;
  let fpsAccumSec = 0;

  let currentHdriKey: HdriKey | null = null;
  const hdriEnvCache: Partial<Record<HdriKey, THREE.Texture>> = {};
  let hdriRequested = new Set<HdriKey>();

  let rafId = 0;
  let softwareTimerId: number | null = null;
  let isUnmounted = false;
  let resizeListener: (() => void) | null = null;
  let keyDownListener: ((e: KeyboardEvent) => void) | null = null;
  let keyUpListener: ((e: KeyboardEvent) => void) | null = null;
  let blurListener: (() => void) | null = null;
  let visibilityListener: (() => void) | null = null;
  let contextLostListener: ((e: Event) => void) | null = null;

  const outdoorRoot = new THREE.Group();
  let interiorBuilder: HomeInteriorBuilder | null = null;
  let isIndoors = false;
  const savedOutdoorPos = new THREE.Vector3(-4.2, 0, 26);
  let savedOutdoorHeading = Math.PI;
  let savedInVehicle = true;

  let skyUniforms: { uZenith: { value: THREE.Color }; uHorizon: { value: THREE.Color } } | null = null;
  let skyDomeMesh: THREE.Mesh | null = null;
  let physicalSky: Sky | null = null;
  let waterObj: Water | null = null;
  let simpleOceanMesh: THREE.Mesh | null = null;
  const ssrReflectiveMeshes: THREE.Mesh[] = [];
  const roadPbrMats: THREE.MeshStandardMaterial[] = [];

  let fogRef: THREE.FogExp2 | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let sunLight: THREE.DirectionalLight | null = null;
  let billboardMat: THREE.MeshStandardMaterial | null = null;
  let lampHeadMat: THREE.MeshStandardMaterial | null = null;
  let waterTexRef: THREE.CanvasTexture | null = null;
  const cloudsGroup = new THREE.Group();
  let cloudMatRef: THREE.MeshStandardMaterial | null = null;
  let sunOrbMesh: THREE.Mesh | null = null;
  let moonOrbMesh: THREE.Mesh | null = null;
  let starFieldPoints: THREE.Points | null = null;
  let starMatRef: THREE.PointsMaterial | null = null;
  let palmFrondsRef: THREE.InstancedMesh | null = null;

  let playerCtrl: PlayerOnFootController | null = null;
  let vehicleCtrl: VehicleDriveController | null = null;
  let cityWorld: CityLivingWorld | null = null;
  let landmarksCtrl: CityLandmarksController | null = null;
  let buildingColliders: CityBoxCollider[] = [];
  let pendingMissionBeacon: { x: number; z: number } | null = null;

  const PARTICLE_COUNT = 1200;
  let weatherPoints: THREE.Points | null = null;
  let weatherMat: THREE.PointsMaterial | null = null;
  const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  const particleSeeds = new Float32Array(PARTICLE_COUNT);

  // Pooled world-space asphalt skid marks (rear tires during burnout / hard drift)
  const MAX_SKID_MARKS = 220;
  let skidMarksMesh: THREE.InstancedMesh | null = null;
  let skidCursor = 0;
  let skidStampTimer = 0;
  const skidDummy = new THREE.Object3D();
  let lastRenderFrameMs = 0;

  let inVehicle = true;
  let orbitYaw = Math.PI;
  let orbitPitch = 0.28;
  let userOrbitTimer = 0;

  let touchFoot = { moveX: 0, moveY: 0, sprint: false, jump: false };
  let touchVeh = { steer: 0, throttle: 0, brake: false, nos: false };
  const keys = new Set<string>();

  const resetAllControls = () => {
    keys.clear();
    touchFoot = { moveX: 0, moveY: 0, sprint: false, jump: false };
    touchVeh = { steer: 0, throttle: 0, brake: false, nos: false };
  };

  let timeHourFloat = 17.25;
  let activeWeather: WeatherType = 'sunny';
  let activeWantedLevel = 0;
  let lightningTimer = 0;
  const sunDirVec = new THREE.Vector3(-0.4, -0.8, -0.3).normalize();
  const csmSunColor = new THREE.Color('#ffedd5');

  let cachedOutfit: PlayerOutfit = {
    outfitId: 'casual_tee',
    brandTh: 'UNIQLO U',
    nameTh: 'เสื้อยืด Oversized สบายๆ',
    styleTag: 'tee',
    accessory: 'none',
    shirtHex: '#e2e8f0',
    pantsHex: '#1e3a5f',
    shoeHex: '#f8fafc',
    printKey: 'default',
  };
  let cachedHeightCm = 174;
  let cachedVeh: {
    colorHex: string;
    bodyStyle: VehicleBodyStyle;
    topSpeed: number;
    tuning?: VehicleVisualTuning;
  } = { colorHex: '#2563eb', bodyStyle: 'coupe', topSpeed: 48 };
  let cachedVehHealth = 100;
  let cachedVehFuel = 100;
  let cachedVehNos = 100;

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  let disposeAtlases: (() => void) | null = null;

  const tracker: ResourceTracker = {
    trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    },
  };

  function isNearParkedVehicle(): boolean {
    if (isIndoors) return false;
    if (!playerCtrl || !vehicleCtrl) return true;
    return playerCtrl.position.distanceTo(vehicleCtrl.position) <= 8.5;
  }

  function buildCurrentPose(): PlayerPose {
    const pPos = playerCtrl ? playerCtrl.position : new THREE.Vector3(0, 0, 12);
    const vPos = vehicleCtrl ? vehicleCtrl.position : new THREE.Vector3(0, 0, 12);
    const activePos = !isIndoors && inVehicle ? vPos : pPos;
    const activeHeading = !isIndoors && inVehicle ? vehicleCtrl?.heading ?? Math.PI : playerCtrl?.heading ?? Math.PI;
    const spot = isIndoors && interiorBuilder ? interiorBuilder.getNearestHotspot(pPos.x, pPos.z) : null;
    const landmark = !isIndoors ? findNearestLandmark(activePos.x, activePos.z) : null;

    return {
      x: isIndoors ? savedOutdoorPos.x : activePos.x,
      z: isIndoors ? savedOutdoorPos.z : activePos.z,
      carX: vPos.x,
      carZ: vPos.z,
      heading: activeHeading,
      speedKmH:
        !isIndoors && inVehicle
          ? Math.round(Math.abs(vehicleCtrl?.speed ?? 0) * 3.6)
          : Math.round((playerCtrl?.moveSpeed ?? 0) * 3.6),
      rpm: vehicleCtrl?.rpm ?? 0,
      redlineRpm: vehicleCtrl?.redlineRpm ?? 8500,
      gear: vehicleCtrl?.gear ?? 1,
      engineOn: vehicleCtrl?.engineOn ?? true,
      transmissionMode: vehicleCtrl?.transmissionMode ?? 'auto',
      isRevving: vehicleCtrl?.isRevving ?? false,
      roadGrip: weatherToRoadGrip(activeWeather),
      nosCharge: vehicleCtrl?.nosCharge ?? 100,
      nosActive: vehicleCtrl?.nosActive ?? false,
      boostPsi: vehicleCtrl?.boostPsi ?? 0,
      coolantTempC: vehicleCtrl?.coolantTempC ?? 88,
      isOverheating: Boolean(vehicleCtrl?.isOverheating),
      tireTempC: vehicleCtrl?.tireTempC ?? 42,
      tireWearPct: vehicleCtrl?.tireWearPct ?? 100,
      isBurnout: !isIndoors && inVehicle && Boolean(vehicleCtrl?.isBurnout),
      evBoostActive: Boolean(vehicleCtrl?.evBoostActive),
      evPowerKw: vehicleCtrl?.evPowerKw ?? 0,
      fuelBurnDelta: vehicleCtrl?.fuelBurnDelta ?? 0,
      fps: currentFps,
      isDrifting: !isIndoors && inVehicle && Boolean(vehicleCtrl?.isDrifting),
      inVehicle: !isIndoors && inVehicle,
      nearVehicle: isNearParkedVehicle(),
      isIndoors,
      nearbyInteriorAction: spot?.action ?? null,
      nearbyInteriorLabelTh: spot?.labelTh ?? null,
      nearbyLandmarkId: landmark?.id ?? null,
      nearbyLandmarkAction: landmark?.action ?? null,
      nearbyLandmarkPromptTh: landmark ? `${landmark.icon} ${landmark.promptTh}` : null,
    };
  }

  function applyWeatherVisuals(weather: WeatherType) {
    activeWeather = weather;
    vehicleCtrl?.setWeather(weather);
    const isWet = weather === 'rain' || weather === 'thunderstorm';
    for (const mat of roadPbrMats) {
      mat.roughness = isWet ? 0.09 : 0.42;
      mat.metalness = isWet ? 0.34 : 0.14;
      mat.envMapIntensity = isWet ? 2.15 : 1.15;
    }

    if (!weatherMat || !weatherPoints || !fogRef) return;

    if (isIndoors) {
      weatherPoints.visible = false;
      fogRef.density = 0.0012;
      return;
    }

    if (weather === 'rain' || weather === 'thunderstorm') {
      weatherPoints.visible = true;
      weatherMat.color.set(0x93c5fd);
      weatherMat.size = 0.28;
      weatherMat.opacity = 0.74;
      fogRef.density = weather === 'thunderstorm' ? 0.0038 : 0.0028;
    } else if (weather === 'snow') {
      weatherPoints.visible = true;
      weatherMat.color.set(0xffffff);
      weatherMat.size = 0.42;
      weatherMat.opacity = 0.92;
      fogRef.density = 0.0034;
    } else if (weather === 'hail') {
      weatherPoints.visible = true;
      weatherMat.color.set(0xe0f2fe);
      weatherMat.size = 0.34;
      weatherMat.opacity = 0.85;
      fogRef.density = 0.0032;
    } else if (weather === 'wind') {
      weatherPoints.visible = true;
      weatherMat.color.set(0xfef3c7);
      weatherMat.size = 0.2;
      weatherMat.opacity = 0.5;
      fogRef.density = 0.0022;
    } else if (weather === 'fog') {
      weatherPoints.visible = false;
      fogRef.density = 0.0058;
    } else if (weather === 'cloudy') {
      weatherPoints.visible = false;
      fogRef.density = 0.0024;
    } else {
      weatherPoints.visible = false;
      fogRef.density = 0.0015;
    }
  }

  function ensureHdriForHour(hourFloat: number) {
    if (!scene || !pmremGenerator || isSoftwareGlFlag || activeGfxSettings.preset === 'potato') return;
    const desired: HdriKey =
      hourFloat >= 8.5 && hourFloat < 16.5
        ? 'day'
        : hourFloat >= 19.5 || hourFloat < 5.0
        ? 'night'
        : 'sunset';
    if (!hdriRequested.has(desired)) {
      hdriRequested.add(desired);
      void assetLibrary.loadHdriEnv(desired, pmremGenerator).then((tex) => {
        if (!tex || isUnmounted) return;
        hdriEnvCache[desired] = tex;
        if (currentHdriKey === desired && scene) {
          scene.environment = tex;
        }
      });
    }
    if (currentHdriKey !== desired) {
      currentHdriKey = desired;
      const cached = hdriEnvCache[desired];
      if (cached) {
        scene.environment = cached;
      }
    }
    scene.environmentIntensity = isIndoors ? 0.78 : desired === 'night' ? 0.88 : 1.25;
  }

  function updateSkyLighting(dt: number) {
    if (!skyUniforms || !fogRef || !hemiLight || !sunLight) return;

    ensureHdriForHour(timeHourFloat);

    if (isIndoors) {
      fogRef.color.set('#0f172a');
      hemiLight.intensity = 1.15;
      sunLight.intensity = rtxPipeline?.hasActiveCsmShadows ? 0 : 0.65;
      rtxPipeline?.syncLighting({
        sunDir: sunDirVec,
        sunColor: csmSunColor,
        sunIntensity: 0.4,
        isIndoors: true,
        roadReflectionOpacity: 0.16,
      });
      return;
    }

    const stats = computeSkyAtHour(
      timeHourFloat,
      skyUniforms.uZenith.value,
      skyUniforms.uHorizon.value,
      fogRef.color
    );
    if (scene) {
      scene.background = skyUniforms.uHorizon.value;
    }

    let lightningFlash = 0;
    if (activeWeather === 'thunderstorm') {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningFlash = 1.65;
        lightningTimer = 3.0 + (Math.sin(performance.now() * 0.001) + 1) * 2.5;
      }
    }

    const cloudyDim =
      activeWeather === 'cloudy' || activeWeather === 'rain' || activeWeather === 'thunderstorm' || activeWeather === 'snow'
        ? 0.74
        : 1;
    const effectiveSun = stats.sunIntensity * cloudyDim + lightningFlash * 1.4;
    hemiLight.intensity = stats.hemiIntensity * cloudyDim + lightningFlash;
    sunLight.intensity = rtxPipeline?.hasActiveCsmShadows ? 0 : effectiveSun;

    // Move visible Sun & Moon along real East -> Zenith -> West celestial arc synced to timeHourFloat!
    const dayAngle = ((timeHourFloat - 6) / 12) * Math.PI;
    const sunRadius = 460;
    const sunX = Math.cos(dayAngle) * sunRadius;
    const sunY = Math.sin(dayAngle) * 320;
    const sunZ = -210;
    if (sunOrbMesh) {
      sunOrbMesh.position.set(sunX, sunY, sunZ);
      sunOrbMesh.visible = sunY > -35;
    }

    const lightSrcY = sunY > 0 ? Math.max(45, sunY * 0.55) : 70;
    const lightSrcX = sunY > 0 ? sunX * 0.35 : -50;
    sunLight.position.set(lightSrcX, lightSrcY, -75);
    sunDirVec.set(-lightSrcX, -lightSrcY, 75).normalize();

    const isNight = timeHourFloat >= 19.5 || timeHourFloat < 5.5;
    const isGolden = !isNight && (timeHourFloat >= 16.3 || timeHourFloat < 8.5);
    csmSunColor.set(isNight ? '#93c5fd' : isGolden ? '#fed7aa' : '#fffbeb');
    sunLight.color.copy(csmSunColor);

    if (physicalSky) {
      const showDaySky = !isSoftwareGlFlag && activeGfxSettings.preset !== 'potato' && sunY > -42;
      physicalSky.visible = showDaySky;
      if (showDaySky) {
        const u = physicalSky.material.uniforms;
        u['sunPosition'].value.set(sunX, Math.max(-18, sunY), sunZ);
        u['turbidity'].value = activeWeather === 'cloudy' || activeWeather === 'rain' ? 10 : isGolden ? 7.5 : 3.2;
        u['rayleigh'].value = isGolden ? 2.6 : 1.2;
        u['mieCoefficient'].value = isGolden ? 0.008 : 0.004;
        u['mieDirectionalG'].value = 0.84;
        u['cloudCoverage'].value = activeWeather === 'sunny' ? 0.32 : 0.62;
        u['cloudDensity'].value = activeWeather === 'sunny' ? 0.34 : 0.68;
        u['time'].value += dt * 0.35;
      }
    }

    if (waterObj) {
      const wu = waterObj.material.uniforms;
      wu['time'].value += dt * 0.6;
      wu['sunDirection'].value.set(sunX, Math.max(15, sunY), sunZ).normalize();
      wu['sunColor'].value.copy(csmSunColor);
    }

    const isWetRoad = activeWeather === 'rain' || activeWeather === 'thunderstorm';
    rtxPipeline?.syncLighting({
      sunDir: sunDirVec,
      sunColor: csmSunColor,
      sunIntensity: effectiveSun,
      isIndoors: false,
      roadReflectionOpacity: isWetRoad ? 0.56 : 0.22,
    });

    if (moonOrbMesh) {
      const moonAngle = dayAngle + Math.PI;
      const moonY = Math.sin(moonAngle) * 310;
      moonOrbMesh.position.set(Math.cos(moonAngle) * sunRadius, moonY, -220);
      moonOrbMesh.visible = moonY > -20;
    }
    if (starFieldPoints && starMatRef) {
      const nightAlpha =
        timeHourFloat >= 19.5 || timeHourFloat < 5.5
          ? 0.92
          : timeHourFloat >= 18
          ? (timeHourFloat - 18) / 1.5
          : timeHourFloat < 7
          ? Math.max(0, 1 - (timeHourFloat - 5.5) / 1.5)
          : 0;
      starFieldPoints.visible = nightAlpha > 0.04;
      starMatRef.opacity = nightAlpha * (0.78 + Math.sin(performance.now() * 0.0025) * 0.22);
    }
    if (cloudMatRef) {
      cloudMatRef.color.copy(skyUniforms.uHorizon.value).lerp(new THREE.Color(0xffffff), 0.55);
    }

    if (billboardMat) billboardMat.emissiveIntensity = stats.neonEmissive;
    if (lampHeadMat) lampHeadMat.emissiveIntensity = stats.neonEmissive * 1.3;
  }

  function buildCityWorld(targetGroup: THREE.Group, maxAnisotropy: number, isSoftwareGl: boolean) {
    const atlases = createProceduralAtlases(maxAnisotropy);
    disposeAtlases = atlases.dispose;
    waterTexRef = atlases.waterTex;

    skyUniforms = {
      uZenith: { value: new THREE.Color('#090f24') },
      uHorizon: { value: new THREE.Color('#172554') },
    };
    const skyMat = tracker.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vSkyDir;
          void main() {
            vSkyDir = position;
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          varying vec3 vSkyDir;
          void main() {
            float h = clamp(normalize(vSkyDir).y * 1.4, 0.0, 1.0);
            gl_FragColor = vec4(mix(uHorizon, uZenith, pow(h, 0.65)), 1.0);
          }
        `,
      })
    );
    skyDomeMesh = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(200, 24, 16)), skyMat);
    skyDomeMesh.renderOrder = -1;
    skyDomeMesh.frustumCulled = false;
    targetGroup.add(skyDomeMesh);

    // Real Preetham Physical Atmospheric Sky Dome (day/dawn/sunset + volumetric clouds on hardware GPUs)
    if (!isSoftwareGl) {
      physicalSky = new Sky();
      physicalSky.scale.setScalar(1150);
      targetGroup.add(physicalSky);
    }

    // Glowing Moving Sun Orb, Moon Orb & 450 Twinkling Night Stars
    sunOrbMesh = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(24, 18, 14)),
      tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 }))
    );
    const sunHalo = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(38, 16, 12)),
      tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.28, depthWrite: false }))
    );
    sunOrbMesh.add(sunHalo);
    targetGroup.add(sunOrbMesh);

    moonOrbMesh = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(18, 16, 12)),
      tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }))
    );
    targetGroup.add(moonOrbMesh);

    const starCount = 450;
    const starPositions = new Float32Array(starCount * 3);
    for (let s = 0; s < starCount; s++) {
      const theta = ((s * 137.5) % 360) * (Math.PI / 180);
      const phi = Math.acos(0.18 + ((s * 53) % 82) / 100);
      const r = 192;
      starPositions[s * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[s * 3 + 1] = r * Math.cos(phi);
      starPositions[s * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = tracker.trackGeo(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starMatRef = tracker.trackMat(
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 2.6, transparent: true, opacity: 0.85, depthWrite: false })
    );
    starFieldPoints = new THREE.Points(starGeo, starMatRef);
    starFieldPoints.visible = false;
    targetGroup.add(starFieldPoints);

    // 3D Drifting Fluffy Clouds high in the sky (tinted dynamically to sunset/day/night!)
    const cloudMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92, metalness: 0.02, transparent: true, opacity: 0.85 })
    );
    cloudMatRef = cloudMat;
    const cloudPuffGeo = tracker.trackGeo(new THREE.SphereGeometry(1, 10, 8));
    for (let c = 0; c < 18; c++) {
      const cluster = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
        puff.position.set((p - 1) * 14, p === 1 ? 3 : 0, (p % 2) * 4);
        puff.scale.set(16 + (c % 5) * 3, 6.5, 11);
        cluster.add(puff);
      }
      cluster.position.set(-340 + ((c * 97) % 680), 95 + (c % 4) * 16, -320 + ((c * 131) % 640));
      cloudsGroup.add(cluster);
    }
    targetGroup.add(cloudsGroup);

    // 1. Expanded 900m x 900m Urban Concrete Base (with Poly Haven 1K PBR Sidewalk maps!)
    const urbanBaseMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.sidewalkTex,
        normalMap: atlases.asphaltNormalTex,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.78,
        metalness: 0.08,
      })
    );
    const urbanGround = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(1200, 4000)), urbanBaseMat);
    urbanGround.rotation.x = -Math.PI / 2;
    urbanGround.position.set(-550, -0.02, 0);
    urbanGround.receiveShadow = true;
    targetGroup.add(urbanGround);

    // 2. West Mountain Touge Drift Hill Mesh (X from -440 to -250) matching groundHeightAt(x, z)
    const hillGeo = tracker.trackGeo(new THREE.PlaneGeometry(210, 760, 28, 36));
    hillGeo.rotateX(-Math.PI / 2);
    const hillPos = hillGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hillPos.count; i++) {
      const wx = hillPos.getX(i) - 345;
      const wz = hillPos.getZ(i);
      hillPos.setY(i, groundHeightAt(wx, wz));
    }
    hillGeo.computeVertexNormals();
    const hillMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.88, metalness: 0.04 }));
    const hillMesh = new THREE.Mesh(hillGeo, hillMat);
    hillMesh.position.set(-345, -0.04, 0);
    hillMesh.receiveShadow = true;
    targetGroup.add(hillMesh);

    // 3. Dedicated Multi-Lane Asphalt Roads (PBR map + normalMap + roughnessMap + wet-road specular!)
    const roadNsMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.asphaltTex,
        normalMap: atlases.asphaltNormalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: atlases.asphaltRoughTex,
        roughness: 0.42,
        metalness: 0.14,
        envMapIntensity: 1.25,
      })
    );
    const ewTex = atlases.asphaltTex.clone();
    ewTex.repeat.set(1, 24);
    ewTex.needsUpdate = true;
    const prevDisposeAtlases = disposeAtlases;
    disposeAtlases = () => {
      ewTex.dispose();
      prevDisposeAtlases?.();
    };
    const roadEwMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: ewTex,
        normalMap: atlases.asphaltNormalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: atlases.asphaltRoughTex,
        roughness: 0.42,
        metalness: 0.14,
        envMapIntensity: 1.25,
      })
    );
    const interMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.intersectionTex,
        normalMap: atlases.asphaltNormalTex,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: atlases.asphaltRoughTex,
        roughness: 0.42,
        metalness: 0.14,
        envMapIntensity: 1.25,
      })
    );
    roadPbrMats.push(roadNsMat, roadEwMat, interMat);

    // Upgrade asphalt & sidewalk & concrete materials asynchronously with Poly Haven 1K PBR sets
    void assetLibrary.loadPbrMaps('asphalt', 1, 24, maxAnisotropy).then((pbr) => {
      if (!pbr || isUnmounted) return;
      roadNsMat.normalMap = pbr.normalMap;
      roadNsMat.roughnessMap = pbr.roughnessMap;
      roadNsMat.needsUpdate = true;
      roadEwMat.normalMap = pbr.normalMap;
      roadEwMat.roughnessMap = pbr.roughnessMap;
      roadEwMat.needsUpdate = true;
    });
    void assetLibrary.loadPbrMaps('sidewalk', 24, 28, maxAnisotropy).then((pbr) => {
      if (!pbr || isUnmounted) return;
      urbanBaseMat.normalMap = pbr.normalMap;
      urbanBaseMat.roughnessMap = pbr.roughnessMap;
      urbanBaseMat.needsUpdate = true;
    });

    const nsRoadXs = [-1050, -840, -630, -420, -210, 0, 210, 420, 630, 840, 1050];
    const ewRoadZs = [-1050, -840, -630, -420, -210, 0, 210, 420, 630, 840, 1050];
    const ROAD_W = 18;

    const nsGeo = tracker.trackGeo(new THREE.PlaneGeometry(ROAD_W, 2500));
    for (const rx of nsRoadXs) {
      const road = new THREE.Mesh(nsGeo, roadNsMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(rx, 0.028, 0);
      road.receiveShadow = true;
      targetGroup.add(road);
      ssrReflectiveMeshes.push(road);
    }

    const ewGeo = tracker.trackGeo(new THREE.PlaneGeometry(ROAD_W, 2500));
    for (const rz of ewRoadZs) {
      const road = new THREE.Mesh(ewGeo, roadEwMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = Math.PI / 2;
      road.position.set(0, 0.022, rz);
      road.receiveShadow = true;
      targetGroup.add(road);
      ssrReflectiveMeshes.push(road);
    }

    // Contoured West Mountain Touge Drift Pass (X from -210 climbing to -385 along Z = 0)
    {
      const tougeRoadGeo = tracker.trackGeo(new THREE.PlaneGeometry(180, ROAD_W, 24, 2));
      tougeRoadGeo.rotateX(-Math.PI / 2);
      const tPos = tougeRoadGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tPos.count; i++) {
        const wx = tPos.getX(i) - 298;
        const wz = tPos.getZ(i);
        tPos.setY(i, groundHeightAt(wx, wz) + 0.06);
      }
      tougeRoadGeo.computeVertexNormals();
      const tougeRoad = new THREE.Mesh(tougeRoadGeo, roadEwMat);
      tougeRoad.position.set(-298, 0, 0);
      tougeRoad.receiveShadow = true;
      targetGroup.add(tougeRoad);
      ssrReflectiveMeshes.push(tougeRoad);

      // Touge Summit Drift Turnaround Pad & FIA Guardrails
      const summitPadY = groundHeightAt(-355, 0);
      const summitPad = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(24, 26, 0.45, 24)),
        roadEwMat
      );
      summitPad.position.set(-355, summitPadY - 0.12, 0);
      summitPad.receiveShadow = true;
      targetGroup.add(summitPad);

      const curbMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.45, roughness: 0.4 })
      );
      const railGeo = tracker.trackGeo(new THREE.BoxGeometry(10.5, 0.55, 0.45));
      for (let tx = -225; tx >= -365; tx -= 12) {
        const ty = groundHeightAt(tx, 0);
        for (const tz of [-9.4, 9.4]) {
          const rail = new THREE.Mesh(railGeo, curbMat);
          rail.position.set(tx, ty + 0.35, tz);
          targetGroup.add(rail);
        }
      }
    }

    // Crisp 4-Way Zebra Crosswalk Intersections
    const interGeo = tracker.trackGeo(new THREE.PlaneGeometry(ROAD_W + 0.6, ROAD_W + 0.6));
    const interInst = new THREE.InstancedMesh(interGeo, interMat, nsRoadXs.length * ewRoadZs.length);
    const dummyRoad = new THREE.Object3D();
    let interIdx = 0;
    for (const rx of nsRoadXs) {
      for (const rz of ewRoadZs) {
        dummyRoad.position.set(rx, 0.044, rz);
        dummyRoad.rotation.set(-Math.PI / 2, 0, 0);
        dummyRoad.scale.set(1, 1, 1);
        dummyRoad.updateMatrix();
        interInst.setMatrixAt(interIdx++, dummyRoad.matrix);
      }
    }
    interInst.instanceMatrix.needsUpdate = true;
    interInst.receiveShadow = true;
    targetGroup.add(interInst);
    ssrReflectiveMeshes.push(interInst);

    // 4. Drivable Elevated Expressway Flyover Deck & Ramps along Z = -140 (X from -135 to +75)
    const flyoverMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        normalMap: atlases.asphaltNormalTex,
        roughness: 0.52,
        metalness: 0.18,
      })
    );
    const flyoverRailMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 })
    );
    const flyoverTop = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(130, 0.8, 17)), flyoverMat);
    flyoverTop.position.set(-30, 7.1, -140);
    flyoverTop.castShadow = true;
    flyoverTop.receiveShadow = true;
    targetGroup.add(flyoverTop);

    const rampLen = Math.hypot(40, 7.5);
    const rampAngle = Math.atan2(7.5, 40);
    const rampGeo = tracker.trackGeo(new THREE.BoxGeometry(rampLen, 0.6, 17));
    const rampW = new THREE.Mesh(rampGeo, flyoverMat);
    rampW.position.set(-115, 3.45, -140);
    rampW.rotation.z = rampAngle;
    rampW.castShadow = true;
    rampW.receiveShadow = true;
    const rampE = new THREE.Mesh(rampGeo, flyoverMat);
    rampE.position.set(55, 3.45, -140);
    rampE.rotation.z = -rampAngle;
    rampE.castShadow = true;
    rampE.receiveShadow = true;
    const railN = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(130, 0.5, 0.35)), flyoverRailMat);
    railN.position.set(-30, 7.8, -148.4);
    const railS = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(130, 0.5, 0.35)), flyoverRailMat);
    railS.position.set(-30, 7.8, -131.6);
    targetGroup.add(rampW, rampE, railN, railS);

    // Raised Sidewalk Pads inside core blocks
    const blockPadGeo = tracker.trackGeo(new THREE.BoxGeometry(1, 0.14, 1));
    const blockPadMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 }));
    const blockRangesX: Array<[number, number]> = [
      [-199, -151],
      [-129, -81],
      [-59, -11],
      [11, 59],
    ];
    const blockRangesZ: Array<[number, number]> = [
      [-199, -151],
      [-129, -81],
      [-59, -11],
      [11, 59],
      [81, 129],
      [151, 199],
    ];
    const blockPads = new THREE.InstancedMesh(blockPadGeo, blockPadMat, blockRangesX.length * blockRangesZ.length);
    let padIdx = 0;
    for (const [x0, x1] of blockRangesX) {
      for (const [z0, z1] of blockRangesZ) {
        dummyRoad.position.set((x0 + x1) / 2, 0.07, (z0 + z1) / 2);
        dummyRoad.rotation.set(0, 0, 0);
        dummyRoad.scale.set(x1 - x0, 1, z1 - z0);
        dummyRoad.updateMatrix();
        blockPads.setMatrixAt(padIdx++, dummyRoad.matrix);
      }
    }
    blockPads.instanceMatrix.needsUpdate = true;
    blockPads.receiveShadow = true;
    targetGroup.add(blockPads);

    // Coastal Beachfront Promenade + Golden Sand + Real Reflective Animated Water.js Ocean!
    const boardwalkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 }));
    const boardwalk = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.5, 0.16, 560)), boardwalkMat);
    boardwalk.position.set(114.5, 0.08, 0);
    boardwalk.receiveShadow = true;
    targetGroup.add(boardwalk);

    const sandMat = tracker.trackMat(new THREE.MeshStandardMaterial({ map: atlases.beachSandTex, roughness: 0.9 }));
    const beachStrip = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(46, 620)), sandMat);
    beachStrip.rotation.x = -Math.PI / 2;
    beachStrip.position.set(140, 0.02, 0);
    beachStrip.receiveShadow = true;
    targetGroup.add(beachStrip);

    const waterGeo = tracker.trackGeo(new THREE.PlaneGeometry(280, 740));
    waterTexRef = atlases.waterTex;
    const oceanMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x065f75,
        normalMap: atlases.waterTex,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.14,
        metalness: 0.72,
        envMapIntensity: 1.5,
      })
    );
    simpleOceanMesh = new THREE.Mesh(waterGeo, oceanMat);
    simpleOceanMesh.rotation.x = -Math.PI / 2;
    simpleOceanMesh.position.set(295, -0.05, 0);
    targetGroup.add(simpleOceanMesh);

    if (!isSoftwareGl) {
      waterObj = new Water(waterGeo, {
        textureWidth: 1024,
        textureHeight: 1024,
        waterNormals: atlases.waterTex,
        sunDirection: new THREE.Vector3(0.5, 0.6, -0.4).normalize(),
        sunColor: 0xffe4b5,
        waterColor: 0x064e63,
        distortionScale: 3.4,
        fog: true,
      });
      waterObj.rotation.x = -Math.PI / 2;
      waterObj.position.set(295, -0.04, 0);
      targetGroup.add(waterObj);
    }

    void assetLibrary
      .loadTexture('/assets/textures/waternormals.jpg', {
        colorSpace: THREE.NoColorSpace,
        repeatX: 6,
        repeatY: 16,
        anisotropy: maxAnisotropy,
      })
      .then((normTex) => {
        if (!normTex || isUnmounted) return;
        oceanMat.normalMap = normTex;
        oceanMat.needsUpdate = true;
        if (waterObj) {
          waterObj.material.uniforms['normalSampler'].value = normTex;
        }
      });

    // Bangkok BTS Skytrain Elevated Viaduct above Central Avenue (X = 0, high clearance y = 9.6)
    const btsConcreteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.2 }));
    const btsNeonCyanMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 })
    );
    const btsNeonPinkMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.4 })
    );
    const btsDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(7.2, 0.95, 500)), btsConcreteMat);
    btsDeck.position.set(0, 10.6, 0);
    btsDeck.castShadow = true;
    btsDeck.receiveShadow = true;
    const btsRailL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.28, 500)), btsNeonCyanMat);
    btsRailL.position.set(-3.65, 10.85, 0);
    const btsRailR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.28, 500)), btsNeonPinkMat);
    btsRailR.position.set(3.65, 10.85, 0);
    targetGroup.add(btsDeck, btsRailL, btsRailR);

    const pierZs = [-185, -115, -45, 42, 105, 175];
    const pierGeo = tracker.trackGeo(new THREE.BoxGeometry(1.1, 10.6, 1.4));
    const beamGeo = tracker.trackGeo(new THREE.BoxGeometry(20.6, 1.0, 1.3));
    for (const pz of pierZs) {
      const pL = new THREE.Mesh(pierGeo, btsConcreteMat);
      pL.position.set(-9.9, 5.3, pz);
      pL.castShadow = true;
      pL.receiveShadow = true;
      const pR = new THREE.Mesh(pierGeo, btsConcreteMat);
      pR.position.set(9.9, 5.3, pz);
      pR.castShadow = true;
      pR.receiveShadow = true;
      const crossBeam = new THREE.Mesh(beamGeo, btsConcreteMat);
      crossBeam.position.set(0, 10.1, pz);
      crossBeam.castShadow = true;
      targetGroup.add(pL, pR, crossBeam);
    }

    const beachTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.18, 540)), btsNeonCyanMat);
    beachTrim.position.set(111.2, 0.14, 0);
    targetGroup.add(beachTrim);

    const cbdMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: atlases.cbdGlassTex,
        normalMap: atlases.facadeNormalTex,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.16,
        metalness: 0.52,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.5,
      })
    );
    const luxMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.luxuryFacadeTex,
        normalMap: atlases.facadeNormalTex,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.28,
        metalness: 0.25,
        envMapIntensity: 1.3,
      })
    );
    const slumMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.slumShopTex,
        normalMap: atlases.facadeNormalTex,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.72,
        metalness: 0.08,
      })
    );

    void assetLibrary.loadPbrMaps('concrete', 2, 4, maxAnisotropy).then((pbr) => {
      if (!pbr || isUnmounted) return;
      slumMat.normalMap = pbr.normalMap;
      slumMat.roughnessMap = pbr.roughnessMap;
      slumMat.needsUpdate = true;
      btsConcreteMat.normalMap = pbr.normalMap;
      btsConcreteMat.roughnessMap = pbr.roughnessMap;
      btsConcreteMat.needsUpdate = true;
    });

    const cbdPositions: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    const luxPositions: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    const slumPositions: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    const isNearRoad = (val: number, list: number[]) => list.some((r) => Math.abs(val - r) < 16.5);
    const isNearHeroLandmark = (bx: number, bz: number) =>
      CITY_LANDMARKS.some((lm) => Math.abs(bx - lm.x) < 19 && Math.abs(bz - lm.z) < 19);

    buildingColliders = [];
    let seed = 1;
    for (let x = -1200; x <= 1200; x += 28) {
      for (let z = -1200; z <= 1200; z += 28) {
        if (isNearRoad(x, nsRoadXs) || isNearRoad(z, ewRoadZs)) continue;
        seed = (seed * 37 + 17) % 1000;
        const bx = x + ((seed % 5) - 2) * 0.9;
        const bz = z + (((seed >> 2) % 5) - 2) * 0.9;
        if (isNearHeroLandmark(bx, bz)) continue;
        if (bx > 300) luxPositions.push({ x: bx, z: bz, w: 16, h: 32 + (seed % 48), d: 16 });
        else if (bx < -300 && bz < 0) slumPositions.push({ x: bx, z: bz, w: 14, h: 14 + (seed % 18), d: 14 });
        else cbdPositions.push({ x: bx, z: bz, w: 16, h: 48 + (seed % 75), d: 16 });
      }
    }

    const addInstancedBoxes = (
      items: Array<{ x: number; z: number; w: number; h: number; d: number }>,
      mat: THREE.Material
    ) => {
      if (items.length === 0) return;
      const geo = tracker.trackGeo(new THREE.BoxGeometry(1, 1, 1));
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const dummy = new THREE.Object3D();
      items.forEach((b, i) => {
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        buildingColliders.push({
          minX: b.x - b.w / 2,
          maxX: b.x + b.w / 2,
          minZ: b.z - b.d / 2,
          maxZ: b.z + b.d / 2,
        });
      });
      mesh.instanceMatrix.needsUpdate = true;
      targetGroup.add(mesh);
    };
    addInstancedBoxes(cbdPositions, cbdMat);
    addInstancedBoxes(luxPositions, luxMat);
    addInstancedBoxes(slumPositions, slumMat);

    landmarksCtrl = buildCityLandmarks(targetGroup, tracker);
    buildingColliders.push(...landmarksCtrl.colliders);
    if (pendingMissionBeacon) {
      landmarksCtrl.setMissionBeacon(pendingMissionBeacon);
    }

    billboardMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        map: atlases.neonBillboardTex,
        emissiveMap: atlases.neonBillboardTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.3,
        roughness: 0.25,
      })
    );
    const signCoords = [
      { x: -13, z: -25, ry: Math.PI / 2 },
      { x: 13, z: -48, ry: -Math.PI / 2 },
      { x: -13, z: 32, ry: Math.PI / 2 },
      { x: 13, z: 58, ry: -Math.PI / 2 },
      { x: -55, z: -13, ry: 0 },
      { x: 48, z: 13, ry: Math.PI },
      { x: 96, z: -24, ry: -Math.PI / 2 },
      { x: 96, z: 36, ry: -Math.PI / 2 },
    ];
    const signs = new THREE.InstancedMesh(
      tracker.trackGeo(new THREE.BoxGeometry(10, 4.8, 0.5)),
      billboardMat,
      signCoords.length
    );
    const dummy = new THREE.Object3D();
    signCoords.forEach((s, i) => {
      dummy.position.set(s.x, 11, s.z);
      dummy.rotation.set(0, s.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      signs.setMatrixAt(i, dummy.matrix);
    });
    signs.instanceMatrix.needsUpdate = true;
    targetGroup.add(signs);

    const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 7.2, 8));
    const poleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 }));
    const lampGeo = tracker.trackGeo(new THREE.BoxGeometry(1.1, 0.22, 0.4));
    lampHeadMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 1.6 })
    );
    const lightCoords: Array<{ x: number; z: number }> = [];
    for (let z = -380; z <= 380; z += 24) {
      if (ewRoadZs.some((rz) => Math.abs(z - rz) < 12.5)) continue;
      lightCoords.push({ x: -10.5, z }, { x: 10.5, z }, { x: 112, z });
    }
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lightCoords.length);
    const lamps = new THREE.InstancedMesh(lampGeo, lampHeadMat, lightCoords.length);
    lightCoords.forEach((l, i) => {
      dummy.position.set(l.x, 3.6, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(l.x + (l.x < 0 ? 0.45 : -0.45), 7.2, l.z);
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    targetGroup.add(poles, lamps);

    const trunkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.16, 0.34, 7.6, 8));
    const trunkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.9 }));
    const frondGeo = tracker.trackGeo(new THREE.BoxGeometry(0.62, 0.08, 2.8));
    frondGeo.translate(0, 0, 1.35);
    const frondMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 }));
    const palmCoords: Array<{ x: number; z: number }> = [];
    for (let z = -200; z <= 200; z += 22) {
      palmCoords.push({ x: 118.5, z });
      if (!ewRoadZs.some((rz) => Math.abs(z - rz) < 15)) {
        palmCoords.push({ x: 11.4, z }, { x: -11.4, z });
      }
    }
    const FRONDS_PER_PALM = 6;
    const palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCoords.length);
    const palmFronds = new THREE.InstancedMesh(frondGeo, frondMat, palmCoords.length * FRONDS_PER_PALM);
    let frondIdx = 0;
    palmCoords.forEach((p, i) => {
      const lean = Math.sin(i * 1.7) * 0.08;
      dummy.position.set(p.x, 3.8, p.z);
      dummy.rotation.set(lean, i * 0.9, lean);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      palmTrunks.setMatrixAt(i, dummy.matrix);

      const topX = p.x + lean * 3.1;
      const topZ = p.z + lean * 3.1;
      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        dummy.position.set(topX, 7.55, topZ);
        dummy.rotation.set(0.32, i * 0.7 + (f * Math.PI * 2) / FRONDS_PER_PALM, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        palmFronds.setMatrixAt(frondIdx++, dummy.matrix);
      }
    });
    palmTrunks.instanceMatrix.needsUpdate = true;
    palmFronds.instanceMatrix.needsUpdate = true;
    palmTrunks.castShadow = true;
    palmTrunks.receiveShadow = true;
    palmFronds.castShadow = true;
    palmFrondsRef = palmFronds;
    targetGroup.add(palmTrunks, palmFronds);

    const particleGeo = tracker.trackGeo(new THREE.BufferGeometry());
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 90;
      particlePositions[i * 3 + 1] = Math.random() * 26;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      particleSeeds[i] = 0.6 + Math.random() * 0.8;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    weatherMat = tracker.trackMat(
      new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.25, transparent: true, opacity: 0.72 })
    );
    weatherPoints = new THREE.Points(particleGeo, weatherMat);
    weatherPoints.visible = false;
    weatherPoints.frustumCulled = false;
    targetGroup.add(weatherPoints);
  }

  function enterVehicleAction(): { inVehicle: boolean; summoned: boolean } {
    if (isIndoors || !playerCtrl || !vehicleCtrl) return { inVehicle: false, summoned: false };
    const near = isNearParkedVehicle();
    let summoned = false;
    if (!near) {
      vehicleCtrl.syncTransform(
        THREE.MathUtils.clamp(playerCtrl.position.x + Math.cos(playerCtrl.heading) * 2.4, OPEN_WORLD_BOUNDS.minX, OPEN_WORLD_BOUNDS.maxX),
        THREE.MathUtils.clamp(playerCtrl.position.z - Math.sin(playerCtrl.heading) * 2.4, OPEN_WORLD_BOUNDS.minZ, OPEN_WORLD_BOUNDS.maxZ),
        playerCtrl.heading,
        true
      );
      summoned = true;
    }
    inVehicle = true;
    playerCtrl.group.visible = false;
    return { inVehicle: true, summoned };
  }

  function exitVehicleAction() {
    if (isIndoors || !playerCtrl || !vehicleCtrl) return;
    inVehicle = false;
    const ex = THREE.MathUtils.clamp(vehicleCtrl.position.x + Math.cos(vehicleCtrl.heading) * 2.3, OPEN_WORLD_BOUNDS.minX, OPEN_WORLD_BOUNDS.maxX);
    const ez = THREE.MathUtils.clamp(vehicleCtrl.position.z - Math.sin(vehicleCtrl.heading) * 2.3, OPEN_WORLD_BOUNDS.minZ, OPEN_WORLD_BOUNDS.maxZ);
    playerCtrl.position.set(ex, groundHeightAt(ex, ez, Math.max(0, vehicleCtrl.position.y)), ez);
    playerCtrl.heading = vehicleCtrl.heading;
    orbitYaw = vehicleCtrl.heading;
    playerCtrl.group.position.copy(playerCtrl.position);
    playerCtrl.group.rotation.y = playerCtrl.heading;
    playerCtrl.group.visible = true;
  }

  function enterHomeAction(tier: PropertyTier, furnitureOwned: string[], pcTier = 0) {
    if (!playerCtrl || !vehicleCtrl || !interiorBuilder) return;
    if (!isIndoors) {
      savedInVehicle = inVehicle;
      savedOutdoorPos.copy(inVehicle ? vehicleCtrl.position : playerCtrl.position);
      savedOutdoorHeading = inVehicle ? vehicleCtrl.heading : playerCtrl.heading;
    }
    interiorBuilder.rebuild(tier, furnitureOwned, pcTier);
    isIndoors = true;
    inVehicle = false;
    outdoorRoot.visible = false;
    vehicleCtrl.group.visible = false;
    interiorBuilder.root.visible = true;
    playerCtrl.group.visible = true;
    playerCtrl.position.set(interiorBuilder.bounds.spawnX, 0, interiorBuilder.bounds.spawnZ);
    playerCtrl.heading = Math.PI;
    orbitYaw = Math.PI;
    orbitPitch = 0.22;
    playerCtrl.group.position.copy(playerCtrl.position);
    playerCtrl.group.rotation.y = playerCtrl.heading;
    if (camera) {
      const b = interiorBuilder.bounds;
      const snapX = THREE.MathUtils.clamp(playerCtrl.position.x, b.minX - 0.5, b.maxX + 0.5);
      const snapZ = THREE.MathUtils.clamp(playerCtrl.position.z + 3.6, b.minZ - 0.5, b.maxZ + 3.8);
      camera.position.set(snapX, 2.25, snapZ);
      camera.lookAt(playerCtrl.position.x, 1.38, playerCtrl.position.z - 2.0);
    }
    if (scene) scene.background = new THREE.Color('#090d16');
    applyWeatherVisuals(activeWeather);
  }

  function exitHomeAction() {
    if (!isIndoors || !playerCtrl || !vehicleCtrl || !interiorBuilder) return;
    isIndoors = false;
    interiorBuilder.root.visible = false;
    outdoorRoot.visible = true;
    vehicleCtrl.group.visible = true;
    inVehicle = savedInVehicle;
    if (inVehicle) {
      vehicleCtrl.position.copy(savedOutdoorPos);
      vehicleCtrl.heading = savedOutdoorHeading;
      playerCtrl.group.visible = false;
    } else {
      playerCtrl.position.copy(savedOutdoorPos);
      playerCtrl.heading = savedOutdoorHeading;
      playerCtrl.group.visible = true;
    }
    orbitYaw = savedOutdoorHeading;
    orbitPitch = 0.28;
    if (scene) scene.background = null;
    applyWeatherVisuals(activeWeather);
  }

  function performPunch(): boolean {
    if (isIndoors || inVehicle || !playerCtrl) return false;
    const triggered = playerCtrl.triggerPunch();
    if (triggered && cityWorld) {
      const result = cityWorld.checkPunchHit(playerCtrl.position.x, playerCtrl.position.z, playerCtrl.heading);
      if (result.hit) {
        callbacks.onPunchNpc?.(result);
      }
    }
    return triggered;
  }

  return {
    mount: (container: HTMLDivElement) => {
      isUnmounted = false;
      mountContainerRef = container;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);

      scene = new THREE.Scene();
      fogRef = new THREE.FogExp2(0x1b1530, 0.0019);
      scene.fog = fogRef;

      camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 740);
      camera.position.set(0, 5, 22);

      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas').getContext('webgl2');
          if (!probe) return true;
          const ext = probe.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
          const gpu = String(probe.getParameter(param) || probe.getParameter(probe.RENDERER) || '');
          probe.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa/i.test(gpu);
        } catch {
          return false;
        }
      })();
      isSoftwareGlFlag = isSoftwareGl;

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      container.appendChild(renderer.domElement);

      contextLostListener = (e: Event) => e.preventDefault();
      renderer.domElement.addEventListener('webglcontextlost', contextLostListener);

      const baseDpr = isSoftwareGl ? 0.55 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(Math.max(0.4, baseDpr * activeGfxSettings.renderScale));

      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      roomEnv.dispose();

      assetLibrary.warmCoreAssets();

      hemiLight = new THREE.HemisphereLight(0xfde68a, 0x1e293b, 0.85);
      scene.add(hemiLight);
      sunLight = new THREE.DirectionalLight(0xffedd5, 1.25);
      sunLight.position.set(60, 95, 45);
      scene.add(sunLight);

      scene.add(outdoorRoot);
      buildCityWorld(outdoorRoot, renderer.capabilities.getMaxAnisotropy(), isSoftwareGl);

      const cityGroup = new THREE.Group();
      outdoorRoot.add(cityGroup);
      cityWorld = new CityLivingWorld(cityGroup as unknown as THREE.Scene, tracker, isSoftwareGl);

      interiorBuilder = new HomeInteriorBuilder(tracker);
      scene.add(interiorBuilder.root);

      vehicleCtrl = new VehicleDriveController(tracker, cachedVeh.colorHex, cachedVeh.bodyStyle);
      vehicleCtrl.maxTopSpeed = cachedVeh.topSpeed;
      if (cachedVeh.tuning) vehicleCtrl.setTuning(cachedVeh.tuning);
      vehicleCtrl.setVehicleHealth(cachedVehHealth);
      vehicleCtrl.setFuelLevel(cachedVehFuel);
      vehicleCtrl.setNosCharge(cachedVehNos);
      vehicleCtrl.setWeather(activeWeather);
      scene.add(vehicleCtrl.group);

      // Pooled world-space rubber skid marks on asphalt
      const skidGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.42, 1.35));
      const skidMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x090b10,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      skidMarksMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKID_MARKS);
      skidMarksMesh.frustumCulled = false;
      skidDummy.position.set(0, -100, 0);
      skidDummy.scale.set(0.001, 0.001, 0.001);
      skidDummy.updateMatrix();
      for (let i = 0; i < MAX_SKID_MARKS; i++) {
        skidMarksMesh.setMatrixAt(i, skidDummy.matrix);
      }
      skidMarksMesh.instanceMatrix.needsUpdate = true;
      outdoorRoot.add(skidMarksMesh);

      playerCtrl = new PlayerOnFootController(tracker, cachedOutfit);
      playerCtrl.setHeightScale(cachedHeightCm);
      playerCtrl.group.visible = !inVehicle;
      scene.add(playerCtrl.group);

      rtxPipeline = new RtxPipelineController({
        renderer,
        scene,
        camera,
        width,
        height,
        isSoftwareGl,
        initialSettings: activeGfxSettings,
        ssrSelects: ssrReflectiveMeshes,
      });
      rtxPipeline.registerObjectMaterials(scene);
      applyGfxToScene(activeGfxSettings);

      updateSkyLighting(0);
      applyWeatherVisuals(activeWeather);

      let lastMs = performance.now();
      let hudEmitAccum = 0;
      const camTargetPos = new THREE.Vector3();
      const camLookPos = new THREE.Vector3();
      const camOffset = new THREE.Vector3();

      const stepFrame = () => {
        if (isUnmounted || !renderer || !scene || !camera || !vehicleCtrl || !playerCtrl) return;
        const nowMs = performance.now();
        const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
        lastMs = nowMs;

        updateSkyLighting(dt);
        if (isIndoors && interiorBuilder) {
          interiorBuilder.update(dt, nowMs * 0.001);
        } else {
          if (waterTexRef) {
            waterTexRef.offset.x += dt * 0.04;
            waterTexRef.offset.y += dt * 0.02;
          }
          // Gentle cloud drift & tropical breeze sway on palms
          cloudsGroup.position.x += dt * 2.2;
          if (cloudsGroup.position.x > 160) cloudsGroup.position.x = -160;
          if (palmFrondsRef) {
            palmFrondsRef.position.x = Math.sin(nowMs * 0.0016) * 0.14;
          }
        }

        if (!isIndoors && inVehicle) {
          let kbSteer = 0;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) kbSteer -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) kbSteer += 1;
          let kbThrottle = 0;
          if (keys.has('KeyW') || keys.has('ArrowUp')) kbThrottle += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) kbThrottle -= 0.78;

          vehicleCtrl.update(
            dt,
            {
              steer: Math.abs(touchVeh.steer) > 0.04 ? touchVeh.steer : kbSteer,
              throttle: Math.abs(touchVeh.throttle) > 0.04 ? touchVeh.throttle : kbThrottle,
              brake: touchVeh.brake || keys.has('Space'),
              nos: touchVeh.nos || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyN'),
            },
            true
          );
          const vehCol = resolveCircleBuildingCollisions(
            vehicleCtrl.position.x,
            vehicleCtrl.position.z,
            1.65,
            buildingColliders
          );
          if (vehCol.collided) {
            vehicleCtrl.applyWallCollision(vehCol.x, vehCol.z, vehCol.normalX, vehCol.normalZ);
          }

          // Stamp dark tire rubber skid marks onto asphalt during line-lock burnout or drifting
          if (skidMarksMesh && (vehicleCtrl.isBurnout || vehicleCtrl.isDrifting)) {
            skidStampTimer += dt;
            if (skidStampTimer >= (vehicleCtrl.isBurnout ? 0.045 : 0.06)) {
              skidStampTimer = 0;
              const h = vehicleCtrl.heading;
              const sinH = Math.sin(h);
              const cosH = Math.cos(h);
              const rearOffset = -1.42;
              const halfTrack = 0.84;
              const yGround = vehicleCtrl.position.y + 0.058;
              for (const side of [-1, 1]) {
                const wx = vehicleCtrl.position.x + sinH * rearOffset + cosH * (side * halfTrack);
                const wz = vehicleCtrl.position.z + cosH * rearOffset - sinH * (side * halfTrack);
                skidDummy.position.set(wx, yGround, wz);
                skidDummy.rotation.set(-Math.PI / 2, 0, h);
                skidDummy.scale.set(
                  vehicleCtrl.isBurnout ? 1.25 : 0.95,
                  vehicleCtrl.isBurnout ? 1.35 : Math.min(1.6, 0.75 + Math.abs(vehicleCtrl.speed) * 0.03),
                  1
                );
                skidDummy.updateMatrix();
                skidMarksMesh.setMatrixAt(skidCursor, skidDummy.matrix);
                skidCursor = (skidCursor + 1) % MAX_SKID_MARKS;
              }
              skidMarksMesh.instanceMatrix.needsUpdate = true;
            }
          }

          playerCtrl.position.copy(vehicleCtrl.position);
        } else {
          if (!isIndoors) {
            vehicleCtrl.update(dt, { steer: 0, throttle: 0, brake: false, nos: false }, false);
          }

          let kbMoveX = 0;
          let kbMoveY = 0;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) kbMoveX -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) kbMoveX += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) kbMoveY -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) kbMoveY += 1;

          if (keys.has('KeyQ')) orbitYaw += dt * 1.9;
          if (keys.has('KeyR')) orbitYaw -= dt * 1.9;

          playerCtrl.update(dt, {
            moveX: Math.abs(touchFoot.moveX) > 0.04 ? touchFoot.moveX : kbMoveX,
            moveY: Math.abs(touchFoot.moveY) > 0.04 ? touchFoot.moveY : kbMoveY,
            sprint: touchFoot.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'),
            jump: touchFoot.jump || keys.has('Space'),
            cameraYaw: orbitYaw,
          });

          if (isIndoors && interiorBuilder) {
            const b = interiorBuilder.bounds;
            playerCtrl.position.x = THREE.MathUtils.clamp(playerCtrl.position.x, b.minX, b.maxX);
            playerCtrl.position.z = THREE.MathUtils.clamp(playerCtrl.position.z, b.minZ, b.maxZ);
            playerCtrl.group.position.copy(playerCtrl.position);
          } else {
            const pedCol = resolveCircleBuildingCollisions(
              playerCtrl.position.x,
              playerCtrl.position.z,
              0.65,
              buildingColliders
            );
            if (pedCol.collided) {
              playerCtrl.position.x = pedCol.x;
              playerCtrl.position.z = pedCol.z;
              playerCtrl.group.position.copy(playerCtrl.position);
            }
          }
        }

        const activePos = !isIndoors && inVehicle ? vehicleCtrl.position : playerCtrl.position;
        if (!isIndoors && landmarksCtrl) {
          landmarksCtrl.update(dt, nowMs * 0.001);
        }
        if (!isIndoors && cityWorld) {
          const events = cityWorld.update(
            dt,
            activePos.x,
            activePos.z,
            inVehicle ? vehicleCtrl.speed : playerCtrl.moveSpeed,
            inVehicle,
            activeWantedLevel,
            buildingColliders,
            camera.position
          );
          if (events.hitTraffic || events.hitPolice) {
            callbacks.onTrafficCollision?.(events.hitPolice, events.impactDamage);
          }
          if (events.policeRamDamage > 0) {
            callbacks.onPoliceRam?.(events.policeRamDamage);
          }
          if (activeWantedLevel >= 1 && events.nearestPoliceDist < 7.5) {
            callbacks.onPoliceNear?.(events.nearestPoliceDist);
          }
        }

        // Camera Update
        if (!isIndoors && inVehicle) {
          const absSpd = Math.abs(vehicleCtrl.speed);
          const targetFov = THREE.MathUtils.clamp(62 + absSpd * 0.24, 62, 75);
          if (Math.abs(camera.fov - targetFov) > 0.15) {
            camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 4.5));
            camera.updateProjectionMatrix();
          }
          if (userOrbitTimer > 0) {
            userOrbitTimer = Math.max(0, userOrbitTimer - dt);
          } else {
            const driftLagYaw = vehicleCtrl.heading - THREE.MathUtils.clamp(vehicleCtrl.lateralSpeed * 0.015, -0.22, 0.22);
            orbitYaw = THREE.MathUtils.lerp(orbitYaw, driftLagYaw, Math.min(1, dt * 5.2));
          }
          const distBack = 8.8 + Math.min(2.2, absSpd * 0.045);
          const camHeight = 3.85 + Math.min(0.45, absSpd * 0.01);
          camOffset.set(-Math.sin(orbitYaw) * distBack, camHeight, -Math.cos(orbitYaw) * distBack);
          camTargetPos.copy(vehicleCtrl.position).add(camOffset);
          const camCol = resolveCircleBuildingCollisions(camTargetPos.x, camTargetPos.z, 0.55, buildingColliders);
          if (camCol.collided) {
            camTargetPos.x = camCol.x;
            camTargetPos.z = camCol.z;
          }
          camTargetPos.y = Math.max(camTargetPos.y, groundHeightAt(camTargetPos.x, camTargetPos.z, vehicleCtrl.position.y) + 1.2);
          camera.position.lerp(camTargetPos, 1 - Math.exp(-8.5 * dt));
          camLookPos.set(
            vehicleCtrl.position.x + Math.sin(vehicleCtrl.heading) * 4.2,
            vehicleCtrl.position.y + 1.15,
            vehicleCtrl.position.z + Math.cos(vehicleCtrl.heading) * 4.2
          );
          camera.lookAt(camLookPos);
        } else {
          if (Math.abs(camera.fov - 62) > 0.2) {
            camera.fov = THREE.MathUtils.lerp(camera.fov, 62, Math.min(1, dt * 6));
            camera.updateProjectionMatrix();
          }
          const distBack = isIndoors ? 3.8 : 5.4;
          const horizontalDist = Math.cos(orbitPitch) * distBack;
          const camHeight = (isIndoors ? 1.48 : 1.5) + Math.sin(orbitPitch) * distBack;
          camOffset.set(-Math.sin(orbitYaw) * horizontalDist, camHeight, -Math.cos(orbitYaw) * horizontalDist);
          camTargetPos.copy(playerCtrl.position).add(camOffset);
          if (isIndoors && interiorBuilder) {
            const b = interiorBuilder.bounds;
            camTargetPos.x = THREE.MathUtils.clamp(camTargetPos.x, b.minX + 0.3, b.maxX - 0.3);
            camTargetPos.z = THREE.MathUtils.clamp(camTargetPos.z, b.minZ + 0.3, b.maxZ - 0.3);
          } else {
            const camCol = resolveCircleBuildingCollisions(camTargetPos.x, camTargetPos.z, 0.5, buildingColliders);
            if (camCol.collided) {
              camTargetPos.x = camCol.x;
              camTargetPos.z = camCol.z;
            }
            camTargetPos.y = Math.max(camTargetPos.y, groundHeightAt(camTargetPos.x, camTargetPos.z, playerCtrl.position.y) + 1.0);
          }
          camera.position.lerp(camTargetPos, 1 - Math.exp(-10 * dt));
          camLookPos.set(
            playerCtrl.position.x,
            playerCtrl.position.y + 1.38,
            isIndoors ? playerCtrl.position.z - 1.5 : playerCtrl.position.z
          );
          camera.lookAt(camLookPos);
        }

        if (!isIndoors && weatherPoints && weatherPoints.visible) {
          const posAttr = weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          const fallRate =
            activeWeather === 'snow' ? 4.2 : activeWeather === 'hail' ? 32 : activeWeather === 'wind' ? 3.5 : 24;
          const windShift =
            activeWeather === 'snow' ? 2.8 : activeWeather === 'wind' ? 18 : activeWeather === 'thunderstorm' ? 6 : 1.5;
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 3;
            arr[idx] += windShift * particleSeeds[i] * dt;
            arr[idx + 1] -= fallRate * particleSeeds[i] * dt;
            if (arr[idx + 1] < activePos.y) {
              arr[idx] = activePos.x + ((i * 73) % 80) - 40;
              arr[idx + 1] = activePos.y + 24 + (i % 6);
              arr[idx + 2] = activePos.z + ((i * 139) % 80) - 40;
            }
          }
          posAttr.needsUpdate = true;
        }

        if (!isIndoors) {
          if (skyDomeMesh) skyDomeMesh.position.copy(camera.position);
          if (starFieldPoints) starFieldPoints.position.copy(camera.position);
        }

        // Respect optional user FPS Cap (30 or 60 FPS) to save mobile battery & heat
        const minFrameIntervalMs =
          !isSoftwareGl && activeGfxSettings.fpsCap > 0 ? 1000 / activeGfxSettings.fpsCap : 0;
        const shouldRenderNow =
          minFrameIntervalMs <= 0 || nowMs - lastRenderFrameMs >= minFrameIntervalMs - 1.5;

        if (shouldRenderNow) {
          lastRenderFrameMs = nowMs;
          if (rtxPipeline) {
            rtxPipeline.render();
          } else {
            renderer.render(scene, camera);
          }
          fpsFrameCount++;
        }

        fpsAccumSec += dt;
        if (fpsAccumSec >= 0.45) {
          currentFps = Math.max(1, Math.round(fpsFrameCount / fpsAccumSec));
          fpsFrameCount = 0;
          fpsAccumSec = 0;
        }

        hudEmitAccum += dt;
        if (hudEmitAccum >= 0.08) {
          hudEmitAccum = 0;
          callbacks.onPoseUpdate?.(buildCurrentPose());
        }

        if (isSoftwareGl) {
          const gl2 = renderer.getContext() as WebGL2RenderingContext;
          const sync = typeof gl2.fenceSync === 'function' ? gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
          if (sync) {
            gl2.flush();
            const pollSync = () => {
              if (isUnmounted) {
                gl2.deleteSync(sync);
                return;
              }
              const status = gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
              if (status === gl2.UNSIGNALED) {
                softwareTimerId = window.setTimeout(pollSync, 8);
              } else {
                gl2.deleteSync(sync);
                softwareTimerId = window.setTimeout(() => {
                  if (!isUnmounted) rafId = requestAnimationFrame(stepFrame);
                }, 140);
              }
            };
            softwareTimerId = window.setTimeout(pollSync, 8);
          } else {
            softwareTimerId = window.setTimeout(() => {
              if (!isUnmounted) rafId = requestAnimationFrame(stepFrame);
            }, 240);
          }
        } else {
          rafId = requestAnimationFrame(stepFrame);
        }
      };

      rafId = requestAnimationFrame(stepFrame);

      keyDownListener = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        keys.add(e.code);
        if (e.code === 'KeyF' && !e.repeat && !isIndoors) {
          touchVeh = { steer: 0, throttle: 0, brake: false, nos: false };
          touchFoot = { moveX: 0, moveY: 0, sprint: false, jump: false };
          if (inVehicle) {
            exitVehicleAction();
            callbacks.onToggleVehicleRequest?.(false);
          } else {
            const res = enterVehicleAction();
            callbacks.onToggleVehicleRequest?.(res.inVehicle);
          }
        } else if (e.code === 'KeyE' && !e.repeat) {
          callbacks.onInteractRequest?.();
        } else if (e.code === 'KeyM' && !e.repeat) {
          callbacks.onPhoneRequest?.();
        } else if (e.code === 'KeyJ' && !e.repeat && !inVehicle && !isIndoors) {
          performPunch();
        } else if (e.code === 'KeyI' && !e.repeat && inVehicle && !isIndoors) {
          if (callbacks.onToggleEngineRequest) {
            callbacks.onToggleEngineRequest();
          } else {
            vehicleCtrl?.toggleEngine();
          }
        } else if ((e.code === 'Equal' || e.code === 'BracketRight') && !e.repeat && inVehicle) {
          vehicleCtrl?.shiftGear(1);
        } else if ((e.code === 'Minus' || e.code === 'BracketLeft') && !e.repeat && inVehicle) {
          vehicleCtrl?.shiftGear(-1);
        }
      };
      keyUpListener = (e: KeyboardEvent) => keys.delete(e.code);
      blurListener = () => resetAllControls();
      visibilityListener = () => {
        if (document.hidden) resetAllControls();
      };
      window.addEventListener('keydown', keyDownListener);
      window.addEventListener('keyup', keyUpListener);
      window.addEventListener('blur', blurListener);
      document.addEventListener('visibilitychange', visibilityListener);

      resizeListener = () => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        rtxPipeline?.setSize(w, h);
      };
      window.addEventListener('resize', resizeListener);
    },

    unmount: () => {
      isUnmounted = true;
      cancelAnimationFrame(rafId);
      if (softwareTimerId !== null) clearTimeout(softwareTimerId);
      if (resizeListener) window.removeEventListener('resize', resizeListener);
      if (keyDownListener) window.removeEventListener('keydown', keyDownListener);
      if (keyUpListener) window.removeEventListener('keyup', keyUpListener);
      if (blurListener) window.removeEventListener('blur', blurListener);
      if (visibilityListener) document.removeEventListener('visibilitychange', visibilityListener);
      resetAllControls();

      rtxPipeline?.dispose();
      rtxPipeline = null;

      if (renderer && renderer.domElement) {
        if (contextLostListener) {
          renderer.domElement.removeEventListener('webglcontextlost', contextLostListener);
        }
        renderer.domElement.remove();
        renderer.dispose();
      }
      interiorBuilder?.dispose();
      vehicleCtrl?.disposeBodyResources();
      disposeStreetwearTextures();
      Object.values(hdriEnvCache).forEach((tex) => tex?.dispose());
      envRenderTarget?.dispose();
      pmremGenerator?.dispose();
      disposeAtlases?.();
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableGeometries.length = 0;
      disposableMaterials.length = 0;
      outdoorRoot.clear();
      cloudsGroup.clear();

      playerCtrl = null;
      vehicleCtrl = null;
      cityWorld = null;
      landmarksCtrl = null;
      interiorBuilder = null;
      buildingColliders = [];
      skyUniforms = null;
      fogRef = null;
      hemiLight = null;
      sunLight = null;
      billboardMat = null;
      lampHeadMat = null;
      waterTexRef = null;
      cloudMatRef = null;
      sunOrbMesh = null;
      moonOrbMesh = null;
      starFieldPoints = null;
      starMatRef = null;
      palmFrondsRef = null;
      weatherPoints = null;
      weatherMat = null;
      scene = null;
      camera = null;
      renderer = null;
    },

    setOnFootInputs: (moveX: number, moveY: number, sprint: boolean, jump: boolean) => {
      touchFoot = {
        moveX: THREE.MathUtils.clamp(moveX, -1, 1),
        moveY: THREE.MathUtils.clamp(moveY, -1, 1),
        sprint,
        jump,
      };
    },

    setVehicleInputs: (steer: number, throttle: number, brake: boolean, nos: boolean) => {
      touchVeh = {
        steer: THREE.MathUtils.clamp(steer, -1, 1),
        throttle: THREE.MathUtils.clamp(throttle, -1, 1),
        brake,
        nos,
      };
    },

    clearInputs: () => {
      resetAllControls();
    },

    orbitCamera: (deltaYaw: number, deltaPitch: number) => {
      orbitYaw -= deltaYaw;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + deltaPitch, 0.08, 0.85);
      userOrbitTimer = 2.2;
    },

    setTimeOfDay: (hour: number, minute: number) => {
      timeHourFloat = ((hour % 24) + minute / 60) % 24;
    },

    setWeather: (weather: WeatherType) => {
      applyWeatherVisuals(weather);
    },

    setWantedLevel: (level: number) => {
      activeWantedLevel = Math.max(0, Math.min(5, Math.floor(level)));
    },

    setMissionBeacon: (target: { x: number; z: number } | null) => {
      pendingMissionBeacon = target;
      landmarksCtrl?.setMissionBeacon(target);
    },

    enterHomeInterior: (tier: PropertyTier, furnitureOwned: string[], pcTier = 0) => {
      enterHomeAction(tier, furnitureOwned, pcTier);
    },

    exitHomeInterior: () => {
      exitHomeAction();
    },

    updateHomeInterior: (tier: PropertyTier, furnitureOwned: string[], pcTier = 0) => {
      if (isIndoors && interiorBuilder) {
        interiorBuilder.rebuild(tier, furnitureOwned, pcTier);
      }
    },

    teleportTo: (x: number, z: number) => {
      if (isIndoors) exitHomeAction();
      const cx = THREE.MathUtils.clamp(x, OPEN_WORLD_BOUNDS.minX, OPEN_WORLD_BOUNDS.maxX);
      const cz = THREE.MathUtils.clamp(z, OPEN_WORLD_BOUNDS.minZ, OPEN_WORLD_BOUNDS.maxZ);
      vehicleCtrl?.syncTransform(cx, cz, Math.PI, true);
      if (playerCtrl) {
        playerCtrl.position.set(cx + 2.4, groundHeightAt(cx + 2.4, cz, 0), cz);
        playerCtrl.group.position.copy(playerCtrl.position);
      }
    },

    enterOrSummonVehicle: () => enterVehicleAction(),

    exitVehicle: () => exitVehicleAction(),

    toggleEngine: (force?: boolean) => vehicleCtrl?.toggleEngine(force) ?? true,

    setTransmissionMode: (mode: TransmissionMode) => {
      vehicleCtrl?.setTransmissionMode(mode);
    },

    shiftGear: (delta: 1 | -1) => {
      vehicleCtrl?.shiftGear(delta);
    },

    triggerPunch: () => performPunch(),

    setVehicleAppearance: (
      colorHex: string,
      bodyStyle: VehicleBodyStyle,
      topSpeed: number,
      tuning?: VehicleVisualTuning
    ) => {
      cachedVeh = { colorHex, bodyStyle, topSpeed, tuning };
      vehicleCtrl?.setAppearance(colorHex, bodyStyle, topSpeed, tuning);
    },

    setVehicleHealth: (health: number) => {
      cachedVehHealth = health;
      vehicleCtrl?.setVehicleHealth(health);
    },

    setVehicleFuel: (fuel: number) => {
      cachedVehFuel = fuel;
      vehicleCtrl?.setFuelLevel(fuel);
    },

    setVehicleNosCharge: (charge: number) => {
      cachedVehNos = charge;
      vehicleCtrl?.setNosCharge(charge);
    },

    setTireWearPct: (wearPct: number) => {
      vehicleCtrl?.setTireWearPct(wearPct);
    },

    setNosCharge: (charge: number) => {
      cachedVehNos = charge;
      vehicleCtrl?.setNosCharge(charge);
    },

    setOutfitAppearance: (outfit: PlayerOutfit, heightCm?: number) => {
      cachedOutfit = outfit;
      if (typeof heightCm === 'number') cachedHeightCm = heightCm;
      playerCtrl?.applyOutfit(outfit);
      playerCtrl?.setHeightScale(cachedHeightCm);
    },

    setGraphicsSettings: (settings: GraphicsSettings) => {
      activeGfxSettings = settings;
      applyGfxToScene(settings);
    },

    getSpeedKmH: () =>
      !isIndoors && inVehicle
        ? Math.round(Math.abs(vehicleCtrl?.speed ?? 0) * 3.6)
        : Math.round((playerCtrl?.moveSpeed ?? 0) * 3.6),

    getPose: () => buildCurrentPose(),
  };

  function applyGfxToScene(settings: GraphicsSettings) {
    let resized = false;
    if (renderer && camera) {
      const baseDpr = isSoftwareGlFlag ? 0.55 : Math.min(window.devicePixelRatio || 1, 2);
      const effectivePr = Math.max(0.4, baseDpr * settings.renderScale);
      if (Math.abs(renderer.getPixelRatio() - effectivePr) > 0.01) {
        renderer.setPixelRatio(effectivePr);
        if (mountContainerRef) {
          const w = Math.max(1, mountContainerRef.clientWidth);
          const h = Math.max(1, mountContainerRef.clientHeight);
          renderer.setSize(w, h, false);
          rtxPipeline?.setSize(w, h, effectivePr);
          resized = true;
        }
      }
      camera.far = isSoftwareGlFlag
        ? 260
        : settings.drawDistance === 'short'
        ? 250
        : settings.drawDistance === 'medium'
        ? 440
        : 880;
      camera.updateProjectionMatrix();
    }

    if (scene && fogRef) {
      scene.fog = !isIndoors && settings.fog ? fogRef : null;
    }

    if (physicalSky) {
      physicalSky.visible = !isSoftwareGlFlag && settings.preset !== 'potato';
    }
    const useWaterMirror = !isSoftwareGlFlag && settings.ssr;
    if (waterObj) waterObj.visible = useWaterMirror;
    if (simpleOceanMesh) simpleOceanMesh.visible = !useWaterMirror;

    cityWorld?.setDensity(isSoftwareGlFlag ? 'low' : settings.density);

    const isWetRoad = activeWeather === 'rain' || activeWeather === 'thunderstorm';
    rtxPipeline?.setSettings(settings, isIndoors, isWetRoad ? 0.56 : 0.22);
    if (resized && renderer && scene && camera) {
      if (rtxPipeline) rtxPipeline.render();
      else renderer.render(scene, camera);
    }
  }
}
