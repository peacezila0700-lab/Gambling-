import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  Car,
  Compass,
  DoorOpen,
  Gamepad2,
  Hand,
  Navigation,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { ActiveGigMission, LifeSimState, VehicleItem, WorldZoneId } from '../../sim/types';
import { SHOWROOM_VEHICLES, ShowroomCarDef } from '../../sim/worldSimEngine';
import { worldAudio } from '../../game/worldAudio';
import { isFactoryEvModel } from '../../data/vehicles';
import {
  applyOutfitToRig,
  ArticulatedCharacterRig,
  buildCharacterRig,
  CharacterAnimMode,
  updateCharacterAnimation,
} from './characterRig';
import {
  buildCarMesh,
  buildCityEnvironment,
  BuildingCollider,
  BuiltCarRig,
  CITY_LANDMARKS,
  CityLandmarkDef,
  CityLandmarkId,
  createContactShadowTexture,
  VehicleBodyStyle,
} from './cityBuilders';
import {
  buildDinerInterior,
  buildHomeInterior,
  buildMartInterior,
  buildOfficeInterior,
  buildShowroomInterior,
  BuiltInteriorZone,
  InteriorActionId,
  InteriorInteractSpot,
} from './interiorBuilders';

export interface OpenWorldInteractEvent {
  type:
    | 'landmark_app'
    | 'interior_action';
  landmarkId?: CityLandmarkId;
  actionId?: InteriorActionId;
}

export interface GpsTarget {
  labelTh: string;
  x: number;
  z: number;
}

interface OpenWorld3DProps {
  simState: LifeSimState;
  activeVehicle: VehicleItem;
  currentZone: WorldZoneId;
  pausedOverlay: boolean;
  gpsWaypoint: GpsTarget | null;
  testDriveCar: ShowroomCarDef | null;
  eatingAnimSeq: number;
  workingAnimSeq: number;
  holdingPhone: boolean;
  onChangeZone: (zone: WorldZoneId) => void;
  onInteract: (evt: OpenWorldInteractEvent) => void;
  onStealNpcCar: (nameTh: string, colorHex: string, topSpeed: number, estValue: number) => void;
  onBustedByPolice: () => void;
  onVehicleFuelTick: (speedRatio: number, dtSec: number) => void;
  onVehicleCrash: (impactForce: number) => void;
  onGigPhaseUpdate: (nextGig: ActiveGigMission) => void;
  onGigComplete: (completedGig: ActiveGigMission) => void;
  onEndTestDrive: () => void;
  onTalkToNpc?: () => void;
  onToast: (msg: string) => void;
}

interface NpcCar {
  rig: BuiltCarRig;
  axis: 'x' | 'z';
  lanePos: number;
  dir: 1 | -1;
  speed: number;
  nameTh: string;
  colorHex: string;
  topSpeed: number;
  estValue: number;
}

interface NpcPedestrian {
  rig: ArticulatedCharacterRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  walkPhase: number;
  turnTimer: number;
}

interface PoliceUnit {
  rig: BuiltCarRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
}

// Pre-allocated scratch objects (Zero per-frame GC allocation!)
const _vCamTarget = new THREE.Vector3();
const _vCamPos = new THREE.Vector3();
const _vLookAt = new THREE.Vector3();
const _skyDay = new THREE.Color(0x5da9e9);
const _skySunset = new THREE.Color(0xd97348);
const _skyNight = new THREE.Color(0x09111f);
const _skyCur = new THREE.Color();
const _sunDay = new THREE.Color(0xfff4d6);
const _sunSunset = new THREE.Color(0xff9b54);
const _sunNight = new THREE.Color(0x4f74b8);
const _sunCur = new THREE.Color();
const _rainDummy = new THREE.Object3D();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHit = new THREE.Vector3();

const NPC_CAR_PRESETS = [
  { nameTh: 'EV Fastback สีขาวมุก (รถขโมย)', colorHex: '#f1f5f9', topSpeed: 34, estValue: 32000, style: 'ev_sedan' as VehicleBodyStyle },
  { nameTh: 'BMW Executive ซีดานสีดำ (รถขโมย)', colorHex: '#1e293b', topSpeed: 30, estValue: 26000, style: 'sedan' as VehicleBodyStyle },
  { nameTh: 'EV SUV สีน้ำเงินเมทัลลิก (รถขโมย)', colorHex: '#2563eb', topSpeed: 29, estValue: 36000, style: 'ev_suv' as VehicleBodyStyle },
  { nameTh: 'ไฮเปอร์คาร์ V12 สีส้ม (รถขโมย)', colorHex: '#f97316', topSpeed: 40, estValue: 84000, style: 'supercar' as VehicleBodyStyle },
  { nameTh: 'Ford Raptor 4x4 สีทองแดง (รถขโมย)', colorHex: '#b45309', topSpeed: 27, estValue: 34000, style: 'pickup' as VehicleBodyStyle },
  { nameTh: 'JDM Drift Coupe สีเหลือง (รถขโมย)', colorHex: '#eab308', topSpeed: 33, estValue: 38000, style: 'coupe' as VehicleBodyStyle },
];

const PED_OUTFITS = [
  { shirtHex: '#0284c7', secondaryHex: '#f8fafc', pantsHex: '#1e293b', hairHex: '#1c1917', skinHex: '#e6b89c', styleTag: 'hoodie' as const, accessory: 'cap' as const },
  { shirtHex: '#be123c', secondaryHex: '#18181b', pantsHex: '#111827', hairHex: '#3f2e21', skinHex: '#d9a78b', styleTag: 'streetwear' as const, accessory: 'cap_chain' as const },
  { shirtHex: '#15803d', secondaryHex: '#f8fafc', pantsHex: '#334155', hairHex: '#18181b', skinHex: '#f0c4a8', styleTag: 'tee' as const, accessory: 'none' as const },
  { shirtHex: '#7e22ce', secondaryHex: '#fde68a', pantsHex: '#0f172a', hairHex: '#292524', skinHex: '#e6b89c', styleTag: 'tracksuit' as const, accessory: 'sunglasses' as const },
  { shirtHex: '#1e3a8a', secondaryHex: '#f8fafc', pantsHex: '#1f2937', hairHex: '#171717', skinHex: '#c68e6c', styleTag: 'blazer' as const, accessory: 'glasses_chain' as const },
];

function getBodyStyleForVehicle(modelId: string): VehicleBodyStyle {
  if (modelId === 'luxury_suv') return 'suv';
  const found = SHOWROOM_VEHICLES.find((c) => c.modelId === modelId);
  return found?.bodyStyle ?? 'sedan';
}

function clampToColliders(
  nx: number,
  nz: number,
  ox: number,
  oz: number,
  radius: number,
  colliders: BuildingCollider[]
): { x: number; z: number; hit: boolean } {
  let x = nx;
  let z = nz;
  let hit = false;
  for (const c of colliders) {
    if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) {
      hit = true;
      // Try sliding along X or Z independently
      const blockedX = nx > c.minX - radius && nx < c.maxX + radius && oz > c.minZ - radius && oz < c.maxZ + radius;
      const blockedZ = ox > c.minX - radius && ox < c.maxX + radius && nz > c.minZ - radius && nz < c.maxZ + radius;
      if (!blockedX) {
        z = oz;
      } else if (!blockedZ) {
        x = ox;
      } else {
        x = ox;
        z = oz;
      }
    }
  }
  return { x, z, hit };
}

export const OpenWorld3D: React.FC<OpenWorld3DProps> = ({
  simState,
  activeVehicle,
  currentZone,
  pausedOverlay,
  gpsWaypoint,
  testDriveCar,
  eatingAnimSeq,
  workingAnimSeq,
  holdingPhone,
  onChangeZone,
  onInteract,
  onStealNpcCar,
  onBustedByPolice,
  onVehicleFuelTick,
  onVehicleCrash,
  onGigPhaseUpdate,
  onGigComplete,
  onEndTestDrive,
  onTalkToNpc,
  onToast,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const [cameraMode, setCameraMode] = useState<'3rd' | '1st'>('3rd');
  const [inVehicle, setInVehicle] = useState<boolean>(false);
  const [speedKmh, setSpeedKmh] = useState<number>(0);
  const [fadeOpacity, setFadeOpacity] = useState<number>(0);
  const [testDriveSecLeft, setTestDriveSecLeft] = useState<number>(0);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
  });
  const [nearbyPrompt, setNearbyPrompt] = useState<{
    labelTh: string;
    hintTh: string;
    kind: 'landmark' | 'interior' | 'car_enter' | 'car_steal' | 'npc_talk';
    id: string;
  } | null>(null);

  // Sync latest props into refs so the WebGL loop never tears down!
  const simRef = useRef(simState);
  simRef.current = simState;
  const activeVehRef = useRef(activeVehicle);
  activeVehRef.current = activeVehicle;
  const zoneRef = useRef<WorldZoneId>(currentZone);
  const pausedRef = useRef(pausedOverlay);
  pausedRef.current = pausedOverlay;
  const gpsRef = useRef(gpsWaypoint);
  gpsRef.current = gpsWaypoint;
  const testDriveRef = useRef(testDriveCar);
  testDriveRef.current = testDriveCar;
  const cameraModeRef = useRef<'3rd' | '1st'>(cameraMode);
  cameraModeRef.current = cameraMode;
  const holdingPhoneRef = useRef(holdingPhone);
  holdingPhoneRef.current = holdingPhone;

  const callbacksRef = useRef({
    onChangeZone,
    onInteract,
    onStealNpcCar,
    onBustedByPolice,
    onVehicleFuelTick,
    onVehicleCrash,
    onGigPhaseUpdate,
    onGigComplete,
    onEndTestDrive,
    onTalkToNpc,
    onToast,
  });
  callbacksRef.current = {
    onChangeZone,
    onInteract,
    onStealNpcCar,
    onBustedByPolice,
    onVehicleFuelTick,
    onVehicleCrash,
    onGigPhaseUpdate,
    onGigComplete,
    onEndTestDrive,
    onTalkToNpc,
    onToast,
  };

  // Input & simulation mutable refs
  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ dx: number; dy: number; active: boolean; pointerId: number | null; originX: number; originY: number }>({
    dx: 0,
    dy: 0,
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
  });
  const [joyVisual, setJoyVisual] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const camOrbitRef = useRef({
    yaw: 0.25,
    pitch: 0.34,
    zoom: 1.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    dragTotalPx: 0,
    downTime: 0,
    lastManualDragTime: -10,
    pointerId: -1,
  });
  const clickGoalRef = useRef<{
    x: number;
    z: number;
    pendingAction: 'none' | 'interact' | 'car_toggle';
    stuckTimer: number;
    lastDist: number;
  } | null>(null);
  const playerRef = useRef({
    x: -14.5,
    y: 0,
    vy: 0,
    z: 18,
    yaw: Math.PI * 0.5,
    inCar: false,
    walkPhase: 0,
    stepSoundCooldown: 0,
    eatTimer: 0,
    workTimer: 0,
    shakeTimer: 0,
    lastCityExit: { x: -14.5, z: 18 },
  });
  const carStateRef = useRef({
    x: -11.5,
    z: 18,
    heading: Math.PI * 0.5,
    speed: 0,
    steer: 0,
    wheelSpin: 0,
    fuelAccumDt: 0,
    fuelAccumSpeed: 0,
    crashCooldown: 0,
    bustedTimer: 0,
    bustedTriggered: false,
  });
  const prevNitroRef = useRef(false);

  // Action trigger refs so both keyboard and touch buttons call exact same handlers
  const triggerInteractRef = useRef<() => void>(() => {});
  const triggerCarToggleRef = useRef<() => void>(() => {});
  const triggerJumpOrHornRef = useRef<() => void>(() => {});
  const rebuildHomeRef = useRef<() => void>(() => {});
  const rebuildPlayerCarRef = useRef<() => void>(() => {});
  const applyZoneSpawnRef = useRef<(z: WorldZoneId) => void>(() => {});
  const startCutsceneRef = useRef<(kind: 'eat' | 'work') => void>(() => {});

  // Smooth fade when zone changes externally (e.g. Smartphone teleport or entering interior)
  useEffect(() => {
    if (zoneRef.current !== currentZone) {
      setFadeOpacity(1);
      const t1 = window.setTimeout(() => {
        zoneRef.current = currentZone;
        applyZoneSpawnRef.current(currentZone);
        setFadeOpacity(0);
      }, 220);
      return () => window.clearTimeout(t1);
    }
  }, [currentZone]);

  // Rebuild walkable Home 3D when housingTier upgrades!
  useEffect(() => {
    rebuildHomeRef.current();
  }, [simState.housingTier]);

  // Rebuild or recolor Player 3D Car when vehicle model/color/spoiler/testDrive changes!
  useEffect(() => {
    rebuildPlayerCarRef.current();
  }, [
    activeVehicle.id,
    activeVehicle.modelId,
    activeVehicle.colorHex,
    activeVehicle.hasSpoiler,
    testDriveCar?.modelId,
  ]);

  // Test Drive 45-second timer
  useEffect(() => {
    if (!testDriveCar) {
      setTestDriveSecLeft(0);
      return;
    }
    setTestDriveSecLeft(45);
    const id = window.setInterval(() => {
      setTestDriveSecLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          callbacksRef.current.onEndTestDrive();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [testDriveCar]);

  // Eating & Working 3D cutscene triggers
  useEffect(() => {
    if (eatingAnimSeq > 0) startCutsceneRef.current('eat');
  }, [eatingAnimSeq]);

  useEffect(() => {
    if (workingAnimSeq > 0) startCutsceneRef.current('work');
  }, [workingAnimSeq]);

  const toggleCameraMode = useCallback(() => {
    setCameraMode((m) => (m === '3rd' ? '1st' : '3rd'));
  }, []);

  // Main Persistent Three.js Open-World Engine
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 0.6 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x5da9e9);
    scene.fog = new THREE.FogExp2(0x5da9e9, 0.0055);

    let envRT: THREE.WebGLRenderTarget | null = null;
    let softEnvTex: THREE.CanvasTexture | null = null;
    if (!isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
      pmrem.dispose();
    } else {
      const envCanvas = document.createElement('canvas');
      envCanvas.width = 32;
      envCanvas.height = 16;
      const ectx = envCanvas.getContext('2d')!;
      const eg = ectx.createLinearGradient(0, 0, 0, 16);
      eg.addColorStop(0, '#93c5fd');
      eg.addColorStop(0.48, '#e0f2fe');
      eg.addColorStop(0.55, '#475569');
      eg.addColorStop(1, '#1e293b');
      ectx.fillStyle = eg;
      ectx.fillRect(0, 0, 32, 16);
      softEnvTex = new THREE.CanvasTexture(envCanvas);
      softEnvTex.mapping = THREE.EquirectangularReflectionMapping;
      softEnvTex.colorSpace = THREE.SRGBColorSpace;
      scene.environment = softEnvTex;
      scene.environmentIntensity = 0.85;
    }

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 320);

    // Dynamic Day/Night Lights + Opposite Cool Sky Fill Light
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.05);
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sun.position.set(42, 65, 34);
    const fillLight = new THREE.DirectionalLight(0xbfe3ff, 0.65);
    fillLight.position.set(-40, 34, -36);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 190;
      sun.shadow.camera.left = -75;
      sun.shadow.camera.right = 75;
      sun.shadow.camera.top = 75;
      sun.shadow.camera.bottom = -75;
      sun.shadow.bias = -0.0005;
    }
    scene.add(hemi, sun, fillLight);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const shadowTex = createContactShadowTexture();

    // 1. Outdoor 3D City Group
    const cityGroup = new THREE.Group();
    const { colliders: cityColliders, landmarkRings, streetLampMat, cloudsGroup } = buildCityEnvironment(cityGroup, maxAniso);
    scene.add(cityGroup);

    // 1b. Zero-allocation Pooled 3D Particle System (Tire Drift Smoke, Cyan Nitro Flames, Footstep Dust)
    const POOL_SIZE = 44;
    const fxGeo = new THREE.SphereGeometry(0.18, 6, 6);
    interface FxParticle {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      life: number;
      maxLife: number;
      vx: number;
      vy: number;
      vz: number;
      grow: number;
    }
    const fxPool: FxParticle[] = Array.from({ length: POOL_SIZE }, () => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(fxGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, life: 0, maxLife: 0.5, vx: 0, vy: 0, vz: 0, grow: 1.5 };
    });
    let fxCursor = 0;
    const spawnFx = (x: number, y: number, z: number, vx: number, vy: number, vz: number, colorHex: number, maxLife: number, scale: number, grow: number) => {
      const pFx = fxPool[fxCursor];
      fxCursor = (fxCursor + 1) % POOL_SIZE;
      pFx.mesh.position.set(x, y, z);
      pFx.mesh.scale.setScalar(scale);
      pFx.mesh.visible = true;
      pFx.mat.color.setHex(colorHex);
      pFx.mat.opacity = 0.72;
      pFx.life = maxLife;
      pFx.maxLife = maxLife;
      pFx.vx = vx;
      pFx.vy = vy;
      pFx.vz = vz;
      pFx.grow = grow;
    };
    let fxEmitCooldown = 0;

    // 2. Walkable 3D Interiors (living in same persistent scene at isolated X offsets!)
    const interiors: Record<Exclude<WorldZoneId, 'city'>, BuiltInteriorZone> = {
      home: buildHomeInterior(simRef.current.housingTier, maxAniso),
      diner: buildDinerInterior(shadowTex, maxAniso),
      mart: buildMartInterior(shadowTex, maxAniso),
      office: buildOfficeInterior(shadowTex, maxAniso),
      showroom: buildShowroomInterior(shadowTex, maxAniso),
    };
    Object.values(interiors).forEach((z) => scene.add(z.group));

    let builtHomeTier = simRef.current.housingTier;
    rebuildHomeRef.current = () => {
      if (builtHomeTier === simRef.current.housingTier) return;
      scene.remove(interiors.home.group);
      interiors.home = buildHomeInterior(simRef.current.housingTier, maxAniso);
      scene.add(interiors.home.group);
      builtHomeTier = simRef.current.housingTier;
      if (zoneRef.current === 'home') {
        playerRef.current.x = interiors.home.spawnX;
        playerRef.current.z = interiors.home.spawnZ;
        playerRef.current.yaw = interiors.home.spawnYaw;
      }
    };

    // 3. Player Sculpted GTA/Roblox Articulated 3D Character Rig (real changeable fashion layers!)
    const playerRig = buildCharacterRig(simRef.current.outfit);
    playerRig.root.position.set(playerRef.current.x, 0, playerRef.current.z);
    scene.add(playerRig.root);

    // 4. Player Driven/Parked Custom Sculpted 3D Vehicle Rig (in City)
    const initialCarStyle = getBodyStyleForVehicle(activeVehRef.current.modelId);
    let playerCarRig: BuiltCarRig = buildCarMesh(activeVehRef.current.colorHex, shadowTex, {
      bodyStyle: initialCarStyle,
      isSupercar: activeVehRef.current.topSpeed >= 38,
      hasSpoiler: activeVehRef.current.hasSpoiler,
    });
    playerCarRig.group.position.set(carStateRef.current.x, 0, carStateRef.current.z);
    playerCarRig.group.rotation.y = carStateRef.current.heading;
    cityGroup.add(playerCarRig.group);

    rebuildPlayerCarRef.current = () => {
      const td = testDriveRef.current;
      const veh = activeVehRef.current;
      const color = td ? td.colorHex : veh.colorHex;
      const style = td ? td.bodyStyle : getBodyStyleForVehicle(veh.modelId);
      const spoiler = td ? style === 'supercar' || style === 'coupe' : Boolean(veh.hasSpoiler);

      cityGroup.remove(playerCarRig.group);
      playerCarRig = buildCarMesh(color, shadowTex, {
        bodyStyle: style,
        isSupercar: style === 'supercar',
        hasSpoiler: spoiler,
      });
      playerCarRig.group.position.set(carStateRef.current.x, 0, carStateRef.current.z);
      playerCarRig.group.rotation.y = carStateRef.current.heading;
      cityGroup.add(playerCarRig.group);

      if (td && zoneRef.current === 'city') {
        // Put player straight in the driver seat right outside the showroom!
        carStateRef.current.x = 36;
        carStateRef.current.z = -12;
        carStateRef.current.heading = 0;
        carStateRef.current.speed = 0;
        playerRef.current.inCar = true;
        setInVehicle(true);
      }
    };

    // 5. GPS 3D Gold Beacon Pillar & Ground Waypoint Dots
    const gpsBeaconGroup = new THREE.Group();
    const beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.85, 28, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beaconBeam.position.y = 14;
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.2, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.08;
    gpsBeaconGroup.add(beaconBeam, beaconRing);
    gpsBeaconGroup.visible = false;
    cityGroup.add(gpsBeaconGroup);

    // 5b. Click-to-Move Ground Waypoint Marker (works both in City and Interiors!)
    const clickMarkerGroup = new THREE.Group();
    const clickRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    clickRingOuter.rotation.x = -Math.PI / 2;
    const clickRingInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    clickRingInner.rotation.x = -Math.PI / 2;
    clickRingInner.position.y = 0.01;
    clickMarkerGroup.add(clickRingOuter, clickRingInner);
    clickMarkerGroup.visible = false;
    scene.add(clickMarkerGroup);

    // 6. Instanced Rain Particle System (toggled by simState.weather === 'rain')
    const RAIN_COUNT = 260;
    const rainGeo = new THREE.BoxGeometry(0.03, 0.75, 0.03);
    const rainMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
    const rainOffsets = Array.from({ length: RAIN_COUNT }, (_, i) => ({
      dx: (((i * 73) % 100) / 100 - 0.5) * 44,
      y: ((i * 37) % 100) / 100 * 18,
      dz: (((i * 53) % 100) / 100 - 0.5) * 44,
    }));
    rainMesh.visible = false;
    scene.add(rainMesh);

    // 7. NPC Traffic Cars (6 custom EVs, Pickups, Sedans, Coupes & Supercars cruising boulevards!)
    const npcCars: NpcCar[] = [
      { ...NPC_CAR_PRESETS[0], rig: buildCarMesh(NPC_CAR_PRESETS[0].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[0].style }), axis: 'z', lanePos: 3.1, dir: 1, speed: 10 },
      { ...NPC_CAR_PRESETS[1], rig: buildCarMesh(NPC_CAR_PRESETS[1].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[1].style }), axis: 'z', lanePos: -3.1, dir: -1, speed: 11 },
      { ...NPC_CAR_PRESETS[2], rig: buildCarMesh(NPC_CAR_PRESETS[2].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[2].style }), axis: 'x', lanePos: 3.1, dir: 1, speed: 9.5 },
      { ...NPC_CAR_PRESETS[3], rig: buildCarMesh(NPC_CAR_PRESETS[3].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[3].style }), axis: 'x', lanePos: -3.1, dir: -1, speed: 13 },
      { ...NPC_CAR_PRESETS[4], rig: buildCarMesh(NPC_CAR_PRESETS[4].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[4].style }), axis: 'z', lanePos: 36 + 2.8, dir: 1, speed: 9 },
      { ...NPC_CAR_PRESETS[5], rig: buildCarMesh(NPC_CAR_PRESETS[5].colorHex, shadowTex, { bodyStyle: NPC_CAR_PRESETS[5].style }), axis: 'z', lanePos: -36 - 2.8, dir: -1, speed: 10.5 },
    ];
    npcCars.forEach((n, i) => {
      const start = -42 + i * 16;
      if (n.axis === 'z') {
        n.rig.group.position.set(n.lanePos, 0, start);
        n.rig.group.rotation.y = n.dir === 1 ? 0 : Math.PI;
      } else {
        n.rig.group.position.set(start, 0, n.lanePos);
        n.rig.group.rotation.y = n.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      }
      cityGroup.add(n.rig.group);
    });

    // 8. Animated NPC Pedestrians (10 custom streetwear pedestrians walking sidewalks)
    const pedSpawns: Array<[number, number, number, number]> = [
      [-9, 14, 0, 1], [9, -14, 0, -1], [-9, -18, 1, 0], [10, 16, -1, 0],
      [29, 12, 0, 1], [-29, -12, 0, -1], [28, -28, 1, 0], [-28, 28, -1, 0],
      [14, 34, 1, 0], [-14, -34, -1, 0],
    ];
    const pedestrians: NpcPedestrian[] = pedSpawns.map(([px, pz, vx, vz], idx) => {
      const outfit = PED_OUTFITS[idx % PED_OUTFITS.length];
      const rig = buildCharacterRig(outfit);
      rig.root.position.set(px, 0, pz);
      cityGroup.add(rig.root);
      return {
        rig,
        x: px,
        z: pz,
        vx,
        vz,
        speed: 1.65 + (idx % 3) * 0.25,
        walkPhase: idx * 1.1,
        turnTimer: 4 + idx * 0.7,
      };
    });

    // 9. Police Cruisers (active when wantedLevel >= 1)
    const policeUnits: PoliceUnit[] = [0, 1].map((idx) => {
      const rig = buildCarMesh('#0f172a', shadowTex, { isPolice: true, bodyStyle: 'sedan' });
      const x = idx === 0 ? 36 : -36;
      const z = idx === 0 ? -42 : 42;
      rig.group.position.set(x, 0, z);
      rig.group.visible = false;
      cityGroup.add(rig.group);
      return { rig, x, z, heading: 0, speed: 0 };
    });

    // Zone spawn helper
    applyZoneSpawnRef.current = (targetZone: WorldZoneId) => {
      const p = playerRef.current;
      p.eatTimer = 0;
      p.workTimer = 0;
      clickGoalRef.current = null;
      clickMarkerGroup.visible = false;
      if (targetZone === 'city') {
        p.x = p.lastCityExit.x;
        p.z = p.lastCityExit.z;
        p.y = 0;
        p.inCar = Boolean(testDriveRef.current);
        setInVehicle(p.inCar);
        if (testDriveRef.current) {
          carStateRef.current.x = 36;
          carStateRef.current.z = -12;
          carStateRef.current.heading = 0;
          carStateRef.current.speed = 0;
        }
      } else {
        const iz = interiors[targetZone];
        p.inCar = false;
        setInVehicle(false);
        p.x = iz.spawnX;
        p.z = iz.spawnZ;
        p.y = 0;
        p.yaw = iz.spawnYaw;
        camOrbitRef.current.yaw = iz.spawnYaw;
        camOrbitRef.current.pitch = 0.42;
      }
      // Immediately snap camera behind player so transitions never fly through walls!
      const snapX = p.inCar && targetZone === 'city' ? carStateRef.current.x : p.x;
      const snapZ = p.inCar && targetZone === 'city' ? carStateRef.current.z : p.z;
      const snapDist = (targetZone === 'city' ? (p.inCar ? 9.4 : 5.6) : 4.5) * camOrbitRef.current.zoom;
      const cy = camOrbitRef.current.yaw;
      const cp = camOrbitRef.current.pitch;
      _vCamPos.set(
        snapX - Math.sin(cy) * Math.cos(cp) * snapDist,
        Math.max(0.45, Math.min(targetZone === 'city' ? 12 : 3.6, 1.42 + Math.sin(cp) * snapDist + 0.75)),
        snapZ - Math.cos(cy) * Math.cos(cp) * snapDist
      );
      camera.position.copy(_vCamPos);
      camera.lookAt(snapX, 1.4, snapZ);
      if (interiors.diner.dinerPlateGroup) interiors.diner.dinerPlateGroup.visible = false;
    };

    // Start in requested initial zone
    applyZoneSpawnRef.current(zoneRef.current);

    // Cutscene trigger helper (Eating 3D at Diner / Typing 3D at Office)
    startCutsceneRef.current = (kind: 'eat' | 'work') => {
      const p = playerRef.current;
      if (kind === 'eat' && zoneRef.current === 'diner' && interiors.diner.dinerSeatPos) {
        p.x = interiors.diner.dinerSeatPos.x;
        p.z = interiors.diner.dinerSeatPos.z;
        p.yaw = interiors.diner.dinerSeatPos.yaw;
        p.eatTimer = 3.6;
        if (interiors.diner.dinerPlateGroup) interiors.diner.dinerPlateGroup.visible = true;
        worldAudio.playEatBite();
      } else if (kind === 'work' && zoneRef.current === 'office' && interiors.office.officeSeatPos) {
        p.x = interiors.office.officeSeatPos.x;
        p.z = interiors.office.officeSeatPos.z;
        p.yaw = interiors.office.officeSeatPos.yaw;
        p.workTimer = 2.6;
      }
    };

    // Shared interaction / car-toggle / jump-horn logic
    let activePromptState: {
      labelTh: string;
      hintTh: string;
      kind: 'landmark' | 'interior' | 'car_enter' | 'car_steal' | 'npc_talk';
      id: string;
      landmark?: CityLandmarkDef;
      spot?: InteriorInteractSpot;
      npcCarIdx?: number;
    } | null = null;

    triggerCarToggleRef.current = () => {
      if (pausedRef.current || zoneRef.current !== 'city') return;
      const p = playerRef.current;
      const cs = carStateRef.current;
      if (p.inCar) {
        // Exit vehicle beside left door
        p.inCar = false;
        setInVehicle(false);
        p.x = cs.x - Math.cos(cs.heading) * 2.1;
        p.z = cs.z + Math.sin(cs.heading) * 2.1;
        p.yaw = cs.heading;
        cs.speed *= 0.25;
        worldAudio.playCarDoor();
        worldAudio.stopEngine();
        return;
      }

      // Check player's own parked car first
      const distOwn = Math.hypot(p.x - cs.x, p.z - cs.z);
      if (distOwn < 4.5) {
        p.inCar = true;
        setInVehicle(true);
        worldAudio.playCarDoor();
        return;
      }

      // Check nearby NPC car to steal (GTA style!)
      let nearestIdx = -1;
      let bestDist = 5.4;
      npcCars.forEach((nc, idx) => {
        const d = Math.hypot(p.x - nc.rig.group.position.x, p.z - nc.rig.group.position.z);
        if (d < bestDist) {
          bestDist = d;
          nearestIdx = idx;
        }
      });
      if (nearestIdx >= 0) {
        const stolen = npcCars[nearestIdx];
        cs.x = stolen.rig.group.position.x;
        cs.z = stolen.rig.group.position.z;
        cs.heading = stolen.rig.group.rotation.y;
        cs.speed = 0;
        p.inCar = true;
        setInVehicle(true);
        worldAudio.playCarDoor();
        // Respawn NPC car far away
        if (stolen.axis === 'z') stolen.rig.group.position.z = -58 * stolen.dir;
        else stolen.rig.group.position.x = -58 * stolen.dir;
        callbacksRef.current.onStealNpcCar(stolen.nameTh, stolen.colorHex, stolen.topSpeed, stolen.estValue);
      } else {
        callbacksRef.current.onToast('เดินเข้าไปใกล้รถของคุณ หรือรถบนถนนแล้วกด F เพื่อขึ้นรถ!');
      }
    };

    triggerInteractRef.current = () => {
      if (pausedRef.current || !activePromptState) return;
      const pr = activePromptState;
      if (pr.kind === 'car_enter' || pr.kind === 'car_steal') {
        triggerCarToggleRef.current();
        return;
      }
      if (pr.kind === 'npc_talk') {
        callbacksRef.current.onTalkToNpc?.();
        return;
      }
      if (pr.kind === 'landmark' && pr.landmark) {
        const lm = pr.landmark;
        // Save return spawn spot right outside building pad
        playerRef.current.lastCityExit = { x: lm.padX, z: lm.padZ };
        if (lm.walkableInterior) {
          callbacksRef.current.onChangeZone(lm.id as Exclude<WorldZoneId, 'city'>);
        } else {
          callbacksRef.current.onInteract({ type: 'landmark_app', landmarkId: lm.id });
        }
        return;
      }
      if (pr.kind === 'interior' && pr.spot) {
        if (pr.spot.id === 'exit_to_city') {
          callbacksRef.current.onChangeZone('city');
        } else {
          callbacksRef.current.onInteract({ type: 'interior_action', actionId: pr.spot.id });
        }
      }
    };

    triggerJumpOrHornRef.current = () => {
      if (pausedRef.current) return;
      if (playerRef.current.inCar) {
        worldAudio.playHorn();
      } else if (playerRef.current.y <= 0.02) {
        playerRef.current.vy = 5.4;
      }
    };

    // Keyboard & Pointer Orbit listeners
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current[e.code] = true;
      if (pausedRef.current) return;
      if (e.code === 'KeyF') {
        e.preventDefault();
        triggerCarToggleRef.current();
      } else if (e.code === 'KeyE' || e.code === 'Enter') {
        e.preventDefault();
        triggerInteractRef.current();
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        setCameraMode((m) => (m === '3rd' ? '1st' : '3rd'));
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerJumpOrHornRef.current();
      } else if (e.code === 'KeyH' && playerRef.current.inCar) {
        worldAudio.playHorn();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const domEl = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (pausedRef.current) return;
      camOrbitRef.current.dragging = true;
      camOrbitRef.current.pointerId = e.pointerId;
      camOrbitRef.current.lastX = e.clientX;
      camOrbitRef.current.lastY = e.clientY;
      camOrbitRef.current.dragTotalPx = 0;
      camOrbitRef.current.downTime = performance.now();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!camOrbitRef.current.dragging || e.pointerId !== camOrbitRef.current.pointerId) return;
      const dx = e.clientX - camOrbitRef.current.lastX;
      const dy = e.clientY - camOrbitRef.current.lastY;
      camOrbitRef.current.lastX = e.clientX;
      camOrbitRef.current.lastY = e.clientY;
      camOrbitRef.current.dragTotalPx += Math.hypot(dx, dy);
      camOrbitRef.current.yaw -= dx * 0.0075;
      camOrbitRef.current.pitch = Math.max(-0.08, Math.min(1.22, camOrbitRef.current.pitch + dy * 0.005));
      if (camOrbitRef.current.dragTotalPx > 4) {
        camOrbitRef.current.lastManualDragTime = performance.now() / 1000;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== camOrbitRef.current.pointerId) return;
      camOrbitRef.current.dragging = false;
      const wasClick =
        e.button === 0 &&
        camOrbitRef.current.dragTotalPx < 9 &&
        performance.now() - camOrbitRef.current.downTime < 380;
      if (!wasClick || pausedRef.current) return;

      const rect = domEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      if (!_raycaster.ray.intersectPlane(_groundPlane, _rayHit)) return;

      const zNow = zoneRef.current;
      const bounds = zNow === 'city' ? { minX: -66, maxX: 66, minZ: -66, maxZ: 66 } : interiors[zNow].bounds;
      let tx = Math.max(bounds.minX, Math.min(bounds.maxX, _rayHit.x));
      let tz = Math.max(bounds.minZ, Math.min(bounds.maxZ, _rayHit.z));
      let pendingAction: 'none' | 'interact' | 'car_toggle' = 'none';

      // Cancel eating/working animations immediately so player can walk away freely
      playerRef.current.eatTimer = 0;
      playerRef.current.workTimer = 0;
      if (interiors.diner.dinerPlateGroup) interiors.diner.dinerPlateGroup.visible = false;

      if (zNow === 'city') {
        for (const lm of CITY_LANDMARKS) {
          if (Math.hypot(tx - lm.padX, tz - lm.padZ) < 4.5) {
            tx = lm.padX;
            tz = lm.padZ;
            pendingAction = 'interact';
            break;
          }
        }
        if (pendingAction === 'none' && !playerRef.current.inCar) {
          if (Math.hypot(tx - carStateRef.current.x, tz - carStateRef.current.z) < 3.6) {
            tx = carStateRef.current.x;
            tz = carStateRef.current.z;
            pendingAction = 'car_toggle';
          } else {
            for (const nc of npcCars) {
              if (Math.hypot(tx - nc.rig.group.position.x, tz - nc.rig.group.position.z) < 3.6) {
                tx = nc.rig.group.position.x;
                tz = nc.rig.group.position.z;
                pendingAction = 'car_toggle';
                break;
              }
            }
          }
          if (pendingAction === 'none') {
            for (const ped of pedestrians) {
              if (Math.hypot(tx - ped.x, tz - ped.z) < 2.6) {
                tx = ped.x;
                tz = ped.z;
                pendingAction = 'interact';
                break;
              }
            }
          }
        }
      } else {
        for (const sp of interiors[zNow].spots) {
          if (Math.hypot(tx - sp.x, tz - sp.z) < 2.4) {
            tx = sp.x;
            tz = sp.z;
            pendingAction = 'interact';
            break;
          }
        }
      }

      clickGoalRef.current = { x: tx, z: tz, pendingAction, stuckTimer: 0, lastDist: 9999 };
      clickMarkerGroup.position.set(tx, 0.05, tz);
      clickMarkerGroup.visible = true;
    };
    const onWheel = (e: WheelEvent) => {
      if (pausedRef.current) return;
      e.preventDefault();
      camOrbitRef.current.zoom = Math.max(0.48, Math.min(2.15, camOrbitRef.current.zoom + e.deltaY * 0.0011));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 2D GTA Radar Minimap Draw Function (throttled ~15Hz, zero React state churn!)
    const drawMinimap = () => {
      const canvas = minimapRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      const zNow = zoneRef.current;

      ctx.fillStyle = '#0c131e';
      ctx.fillRect(0, 0, W, H);

      if (zNow !== 'city') {
        // Interior floorplan radar
        const iz = interiors[zNow];
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, 14, W - 28, H - 28);
        const spanX = iz.bounds.maxX - iz.bounds.minX;
        const spanZ = iz.bounds.maxZ - iz.bounds.minZ;
        const toMx = (wx: number) => 16 + ((wx - iz.bounds.minX) / Math.max(1, spanX)) * (W - 32);
        const toMz = (wz: number) => 16 + ((wz - iz.bounds.minZ) / Math.max(1, spanZ)) * (H - 32);

        iz.spots.forEach((sp) => {
          ctx.fillStyle = sp.id === 'exit_to_city' ? '#38bdf8' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(toMx(sp.x), toMz(sp.z), 4, 0, Math.PI * 2);
          ctx.fill();
        });

        // Player arrow
        const px = toMx(playerRef.current.x);
        const pz = toMz(playerRef.current.z);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, pz, 4.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // Outdoor City Radar centered on Player/Car
      const cx = playerRef.current.inCar ? carStateRef.current.x : playerRef.current.x;
      const cz = playerRef.current.inCar ? carStateRef.current.z : playerRef.current.z;
      const scale = 1.05;
      const toX = (wx: number) => W * 0.5 + (wx - cx) * scale;
      const toY = (wz: number) => H * 0.5 + (wz - cz) * scale;

      // Island boundary
      ctx.fillStyle = '#182334';
      ctx.fillRect(toX(-72), toY(-72), 144 * scale, 144 * scale);

      // Roads
      ctx.fillStyle = '#334155';
      for (const rx of [-36, 0, 36]) {
        ctx.fillRect(toX(rx - 5.5), toY(-65), 11 * scale, 130 * scale);
      }
      for (const rz of [-40, 0, 40]) {
        ctx.fillRect(toX(-65), toY(rz - 5.5), 130 * scale, 11 * scale);
      }

      // Landmarks
      CITY_LANDMARKS.forEach((lm) => {
        ctx.fillStyle = lm.accentHex;
        ctx.fillRect(toX(lm.padX) - 3.5, toY(lm.padZ) - 3.5, 7, 7);
      });

      // Parked Player Car icon when on-foot
      if (!playerRef.current.inCar) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(toX(carStateRef.current.x) - 3, toY(carStateRef.current.z) - 3, 6, 6);
      }

      // Police dots
      if (simRef.current.crime.wantedLevel > 0) {
        policeUnits.forEach((po) => {
          ctx.fillStyle = Math.floor(performance.now() / 220) % 2 === 0 ? '#ef4444' : '#3b82f6';
          ctx.beginPath();
          ctx.arc(toX(po.x), toY(po.z), 4, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Active Gig or Custom GPS Waypoint
      const gig = simRef.current.activeGig;
      const targetX = gig ? (gig.phase === 'pickup' ? gig.pickupX : gig.dropoffX) : gpsRef.current?.x;
      const targetZ = gig ? (gig.phase === 'pickup' ? gig.pickupZ : gig.dropoffZ) : gpsRef.current?.z;
      if (targetX !== undefined && targetZ !== undefined) {
        const tx = Math.max(8, Math.min(W - 8, toX(targetX)));
        const ty = Math.max(8, Math.min(H - 8, toY(targetZ)));
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(W * 0.5, H * 0.5);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(tx, ty, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player center directional chevron
      const heading = playerRef.current.inCar ? carStateRef.current.heading : playerRef.current.yaw;
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-heading + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Main Render Loop (software-WebGL paced via afterDraw)
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let hudThrottle = 0;
    let minimapThrottle = 0;
    let lastOutfitId = '';

    const afterDraw = (cb: FrameRequestCallback) => {
      if (pausedRef.current) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(cb);
        }, 180);
      } else if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(cb);
        }, 240);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      if (pausedRef.current) {
        lastTime = now;
        afterDraw(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const sim = simRef.current;
      const veh = activeVehRef.current;
      const zNow = zoneRef.current;
      const p = playerRef.current;
      const cs = carStateRef.current;

      // Sync live outfit layers, accessories & colors immediately to our 3D character!
      if (lastOutfitId !== sim.outfit.id) {
        applyOutfitToRig(playerRig, sim.outfit);
        lastOutfitId = sim.outfit.id;
      }

      // 1. Dynamic Day/Night Sky & Lighting synced to sim.hour
      const hr = sim.hour;
      const isNight = hr < 6 || hr >= 19.5;
      const isSunset = hr >= 16.5 && hr < 19.5;
      if (zNow !== 'city') {
        scene.background = _skyNight;
        (scene.fog as THREE.FogExp2).color.copy(_skyNight);
        (scene.fog as THREE.FogExp2).density = 0.014;
        sun.intensity = 0.85;
        hemi.intensity = 0.95;
      } else {
        if (isSunset) {
          const t = (hr - 16.5) / 3.0;
          _skyCur.copy(_skyDay).lerp(_skySunset, Math.min(1, t * 1.4));
          if (t > 0.65) _skyCur.lerp(_skyNight, (t - 0.65) / 0.35);
          _sunCur.copy(_sunDay).lerp(_sunSunset, Math.min(1, t * 1.3));
          sun.intensity = 1.4 - t * 0.65;
          hemi.intensity = 0.85 - t * 0.25;
        } else if (isNight) {
          _skyCur.copy(_skyNight);
          _sunCur.copy(_sunNight);
          sun.intensity = 0.68;
          hemi.intensity = 0.62;
        } else {
          _skyCur.copy(_skyDay);
          _sunCur.copy(_sunDay);
          sun.intensity = 1.6;
          hemi.intensity = 0.95;
        }
        scene.background = _skyCur;
        (scene.fog as THREE.FogExp2).color.copy(_skyCur);
        (scene.fog as THREE.FogExp2).density = sim.weather === 'rain' ? 0.011 : 0.0052;
        sun.color.copy(_sunCur);
        streetLampMat.emissiveIntensity = isNight || isSunset ? 2.1 : 0.25;
      }

      // 2. Rain particles when outdoor & raining
      const showRain = zNow === 'city' && sim.weather === 'rain';
      rainMesh.visible = showRain;
      if (showRain) {
        const focusX = p.inCar ? cs.x : p.x;
        const focusZ = p.inCar ? cs.z : p.z;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const ro = rainOffsets[i];
          ro.y -= dt * 20;
          if (ro.y < 0) ro.y = 18;
          _rainDummy.position.set(focusX + ro.dx, ro.y, focusZ + ro.dz);
          _rainDummy.rotation.set(0, 0, 0.08);
          _rainDummy.updateMatrix();
          rainMesh.setMatrixAt(i, _rainDummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }

      // 2b. Drift 3D Clouds & update pooled particles
      if (zNow === 'city') {
        cloudsGroup.rotation.y += dt * 0.009;
      }
      fxEmitCooldown = Math.max(0, fxEmitCooldown - dt);
      for (let i = 0; i < POOL_SIZE; i++) {
        const pf = fxPool[i];
        if (pf.life <= 0) continue;
        pf.life -= dt;
        if (pf.life <= 0) {
          pf.mesh.visible = false;
          continue;
        }
        pf.mesh.position.x += pf.vx * dt;
        pf.mesh.position.y += pf.vy * dt;
        pf.mesh.position.z += pf.vz * dt;
        const sNow = pf.mesh.scale.x + pf.grow * dt;
        pf.mesh.scale.setScalar(sNow);
        pf.mat.opacity = Math.max(0, (pf.life / pf.maxLife) * 0.68);
      }

      // 3. Rotate Showroom Turntables & Animate Interior NPCs
      if (zNow === 'showroom') {
        interiors.showroom.turntables.forEach((tb, idx) => {
          tb.rotation.y = elapsed * 0.42 + idx * 0.7;
        });
      } else if (zNow !== 'city') {
        interiors[zNow].npcRigs.forEach((n, idx) => {
          updateCharacterAnimation(n.rig, n.anim, dt, elapsed + idx, 0, false);
        });
      }

      // Pulse Landmark/Interior rings & click-to-move ground waypoint marker
      const ringPulse = 0.95 + Math.sin(elapsed * 3.5) * 0.08;
      if (clickMarkerGroup.visible) {
        clickMarkerGroup.rotation.y = elapsed * 2.4;
        clickRingOuter.scale.set(ringPulse, ringPulse, 1);
      }
      if (zNow === 'city') {
        landmarkRings.forEach((r) => r.scale.set(ringPulse, ringPulse, 1));
      } else {
        interiors[zNow].spots.forEach((sp) => {
          if (sp.ringMesh) sp.ringMesh.scale.set(ringPulse, ringPulse, 1);
        });
      }

      // 4. Unified Movement Input (Keyboard + Virtual Joystick + Click-to-Move Auto-Pilot)
      let moveFwd = 0;
      let moveRight = 0;
      const k = keysRef.current;
      if (!pausedRef.current) {
        if (k['KeyW'] || k['ArrowUp']) moveFwd += 1;
        if (k['KeyS'] || k['ArrowDown']) moveFwd -= 1;
        if (k['KeyD'] || k['ArrowRight']) moveRight += 1;
        if (k['KeyA'] || k['ArrowLeft']) moveRight -= 1;
        if (joyRef.current.active) {
          moveRight += joyRef.current.dx;
          moveFwd -= joyRef.current.dy;
        }
      }
      if (Math.hypot(moveFwd, moveRight) > 0.1) {
        clickGoalRef.current = null;
        clickMarkerGroup.visible = false;
      } else if (clickGoalRef.current && !pausedRef.current) {
        const goal = clickGoalRef.current;
        const curX = p.inCar && zNow === 'city' ? cs.x : p.x;
        const curZ = p.inCar && zNow === 'city' ? cs.z : p.z;
        const dx = goal.x - curX;
        const dz = goal.z - curZ;
        const dist = Math.hypot(dx, dz);
        const arrivalDist =
          p.inCar && zNow === 'city' ? 2.6 : goal.pendingAction !== 'none' ? 1.35 : 0.48;
        if (dist <= arrivalDist) {
          const action = goal.pendingAction;
          clickGoalRef.current = null;
          clickMarkerGroup.visible = false;
          if (p.inCar) cs.speed *= 0.25;
          if (action === 'interact') {
            window.setTimeout(() => triggerInteractRef.current(), 30);
          } else if (action === 'car_toggle') {
            window.setTimeout(() => triggerCarToggleRef.current(), 30);
          }
        } else {
          if (dist >= goal.lastDist - 0.004) {
            goal.stuckTimer += dt;
          } else {
            goal.stuckTimer = 0;
            goal.lastDist = dist;
          }
          const maxStuck = p.inCar && zNow === 'city' ? 1.4 : 0.75;
          if (goal.stuckTimer > maxStuck) {
            clickGoalRef.current = null;
            clickMarkerGroup.visible = false;
          } else if (!p.inCar || zNow !== 'city') {
            const dirX = dx / dist;
            const dirZ = dz / dist;
            const cy = camOrbitRef.current.yaw;
            moveFwd = dirX * Math.sin(cy) + dirZ * Math.cos(cy);
            moveRight = -dirX * Math.cos(cy) + dirZ * Math.sin(cy);
          } else {
            const desiredH = Math.atan2(dx, dz);
            let hDiff = desiredH - cs.heading;
            while (hDiff > Math.PI) hDiff -= Math.PI * 2;
            while (hDiff < -Math.PI) hDiff += Math.PI * 2;
            moveRight = Math.max(-1, Math.min(1, -hDiff * 1.45));
            moveFwd = Math.abs(hDiff) > 1.1 ? 0.35 : dist < 7 ? 0.45 : 0.88;
          }
        }
      }
      const sprintHeld = !pausedRef.current && Boolean(k['ShiftLeft'] || k['ShiftRight']);
      const canSprint = sim.stats.hunger >= 12 && sim.energy >= 10;

      // 5. Cutscene Timers (Eating at Diner / Typing at Office)
      if (p.eatTimer > 0) {
        p.eatTimer = Math.max(0, p.eatTimer - dt);
        if (p.eatTimer === 0 && interiors.diner.dinerPlateGroup) {
          interiors.diner.dinerPlateGroup.visible = false;
        }
      }
      if (p.workTimer > 0) {
        p.workTimer = Math.max(0, p.workTimer - dt);
      }

      let animMode: CharacterAnimMode = 'idle';

      // 6. Player On-Foot vs Driving Physics
      if (p.inCar && zNow === 'city') {
        const td = testDriveRef.current;
        const fuelLeft = td ? 100 : (veh.fuel ?? 100);
        const healthLeft = td ? 100 : (veh.health ?? 100);
        const hasNitro = !td && (veh.nitroLevel ?? 0) > 0 && sprintHeld && fuelLeft > 0;
        const maxTop = (td ? td.topSpeed : veh.topSpeed) * (hasNitro ? 1.32 : 1.0) * (healthLeft < 30 ? 0.62 : 1.0);

        if (fuelLeft <= 0.1 && moveFwd > 0) {
          // Out of gas -> limp speed
          cs.speed += (3.5 - cs.speed) * Math.min(1, dt * 2.5);
        } else if (moveFwd > 0.05) {
          cs.speed = Math.min(maxTop, cs.speed + (hasNitro ? 30 : 20) * moveFwd * dt);
        } else if (moveFwd < -0.05) {
          cs.speed = Math.max(-maxTop * 0.42, cs.speed + 24 * moveFwd * dt);
        } else {
          cs.speed *= Math.pow(0.24, dt);
          if (Math.abs(cs.speed) < 0.08) cs.speed = 0;
        }

        const steerInput = -moveRight;
        cs.steer += (steerInput * 0.48 - cs.steer) * Math.min(1, dt * 10);
        if (Math.abs(cs.speed) > 0.35) {
          const dirSign = cs.speed >= 0 ? 1 : -1;
          cs.heading += steerInput * 2.35 * dirSign * Math.min(1, Math.abs(cs.speed) / 8.5) * dt;
        }

        const nx = Math.max(-67, Math.min(67, cs.x + Math.sin(cs.heading) * cs.speed * dt));
        const nz = Math.max(-67, Math.min(67, cs.z + Math.cos(cs.heading) * cs.speed * dt));
        const res = clampToColliders(nx, nz, cs.x, cs.z, 1.45, cityColliders);
        if (res.hit && Math.abs(cs.speed) > 7 && cs.crashCooldown <= 0) {
          const impact = Math.min(1.5, Math.abs(cs.speed) / 22);
          worldAudio.playCrash(impact);
          p.shakeTimer = 0.28;
          cs.crashCooldown = 0.9;
          if (!td) callbacksRef.current.onVehicleCrash(impact);
          if (sim.activeGig) {
            callbacksRef.current.onGigPhaseUpdate({
              ...sim.activeGig,
              damageTaken: sim.activeGig.damageTaken + Math.round(impact * 12),
            });
          }
          cs.speed *= -0.35;
        }
        cs.x = res.x;
        cs.z = res.z;
        if (cs.crashCooldown > 0) cs.crashCooldown -= dt;

        // Wheel spin, steering angle, headlights & light cones, brake lights, body roll/pitch, & drift/nitro FX!
        cs.wheelSpin += cs.speed * dt * 2.2;
        playerCarRig.frontWheelPivots.forEach((fp) => {
          fp.rotation.y = cs.steer;
        });
        playerCarRig.allWheels.forEach((w) => {
          w.rotation.x = cs.wheelSpin;
        });
        playerCarRig.headlightMat.emissiveIntensity = isNight || isSunset ? 2.5 : 0.75;
        playerCarRig.headlightBeams.visible = isNight || isSunset;
        playerCarRig.taillightMat.emissiveIntensity = moveFwd < -0.1 ? 3.2 : 1.1;

        // Smooth suspension body roll on turns & squat/dive pitch on gas/brake!
        const targetRoll = -cs.steer * Math.min(1, Math.abs(cs.speed) / 14) * 0.16;
        const targetPitch = hasNitro ? -0.055 : moveFwd > 0.1 ? -0.028 : moveFwd < -0.1 ? 0.045 : 0;
        playerCarRig.bodyTiltGroup.rotation.z = THREE.MathUtils.damp(playerCarRig.bodyTiltGroup.rotation.z, targetRoll, 9, dt);
        playerCarRig.bodyTiltGroup.rotation.x = THREE.MathUtils.damp(playerCarRig.bodyTiltGroup.rotation.x, targetPitch, 9, dt);

        // Emit cyan nitro exhaust flames or white tire drift smoke!
        if (fxEmitCooldown <= 0) {
          const backX = cs.x - Math.sin(cs.heading) * 2.25;
          const backZ = cs.z - Math.cos(cs.heading) * 2.25;
          if (hasNitro && Math.abs(cs.speed) > 4) {
            spawnFx(backX, 0.34, backZ, -Math.sin(cs.heading) * 3, 0.4, -Math.cos(cs.heading) * 3, 0x38bdf8, 0.28, 0.75, 2.2);
            fxEmitCooldown = 0.045;
          } else if (Math.abs(cs.speed) > 10 && (Math.abs(cs.steer) > 0.24 || moveFwd < -0.2)) {
            spawnFx(backX + (Math.random() - 0.5) * 1.1, 0.22, backZ + (Math.random() - 0.5) * 1.1, 0, 0.85, 0, 0xd1d5db, 0.55, 0.8, 2.8);
            fxEmitCooldown = 0.06;
          }
        }

        playerCarRig.smokeGroup.visible = !td && healthLeft < 40;
        if (playerCarRig.smokeGroup.visible) {
          playerCarRig.smokeGroup.children.forEach((puff, idx) => {
            puff.position.y = 1.1 + ((elapsed * 1.4 + idx * 0.45) % 1.2);
          });
        }

        playerCarRig.group.position.set(cs.x, 0, cs.z);
        playerCarRig.group.rotation.y = cs.heading;

        // Show seated rider on open Superbike; hide inside enclosed tinted-glass cars so head never clips roof
        const curStyle = td ? td.bodyStyle : getBodyStyleForVehicle(veh.modelId);
        playerRig.root.position.set(cs.x, curStyle === 'bike' ? 0.34 : 0.02, cs.z);
        playerRig.root.rotation.y = cs.heading;
        playerRig.root.visible = cameraModeRef.current === '3rd' && curStyle === 'bike';
        animMode = 'sit_drive';

        // Engine hum & throttled fuel drain callback
        const speedRatio = Math.min(1, Math.abs(cs.speed) / Math.max(10, maxTop));
        const isEvCar = Boolean(td ? isFactoryEvModel(td.modelId) : isFactoryEvModel(veh.modelId));
        worldAudio.updateEngineHum(speedRatio, !pausedRef.current, isEvCar, hasNitro);
        if (hasNitro && !prevNitroRef.current) {
          worldAudio.playBoostWhoosh();
        }
        prevNitroRef.current = hasNitro;
        if (!td && speedRatio > 0.05) {
          cs.fuelAccumDt += dt;
          cs.fuelAccumSpeed += speedRatio * dt;
          if (cs.fuelAccumDt >= 1.2) {
            callbacksRef.current.onVehicleFuelTick(cs.fuelAccumSpeed / cs.fuelAccumDt, cs.fuelAccumDt);
            cs.fuelAccumDt = 0;
            cs.fuelAccumSpeed = 0;
          }
        }

        // Auto-follow camera yaw gently behind moving car only if user didn't drag orbit recently
        const sinceManualDrag = performance.now() / 1000 - camOrbitRef.current.lastManualDragTime;
        if (!camOrbitRef.current.dragging && Math.abs(cs.speed) > 2 && sinceManualDrag > 2.4) {
          const targetYaw = cs.heading;
          let diff = targetYaw - camOrbitRef.current.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          camOrbitRef.current.yaw += diff * Math.min(1, dt * 3.8);
        }
      } else {
        // ON-FOOT MOVEMENT (City or Walkable Interior!)
        worldAudio.stopEngine();
        playerRig.root.visible = cameraModeRef.current === '3rd';

        const inputLen = Math.hypot(moveFwd, moveRight);
        if (p.eatTimer > 0) {
          animMode = 'sit_eat';
        } else if (p.workTimer > 0) {
          animMode = 'work_type';
        } else if (inputLen > 0.08) {
          const normFwd = moveFwd / Math.max(1, inputLen);
          const normRight = moveRight / Math.max(1, inputLen);
          const camYaw = camOrbitRef.current.yaw;
          // Forward vector in world XZ from camera orbit yaw
          const worldDx = Math.sin(camYaw) * normFwd - Math.cos(camYaw) * normRight;
          const worldDz = Math.cos(camYaw) * normFwd + Math.sin(camYaw) * normRight;

          const isSprinting = sprintHeld && canSprint;
          const moveSpeed = isSprinting ? 7.6 : 4.2;
          const nx = p.x + worldDx * moveSpeed * dt;
          const nz = p.z + worldDz * moveSpeed * dt;

          const bounds =
            zNow === 'city'
              ? { minX: -67, maxX: 67, minZ: -67, maxZ: 67 }
              : interiors[zNow].bounds;
          const cols = zNow === 'city' ? cityColliders : interiors[zNow].colliders;

          const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, nx));
          const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, nz));
          const res = clampToColliders(clampedX, clampedZ, p.x, p.z, 0.42, cols);
          p.x = res.x;
          p.z = res.z;

          const targetYaw = Math.atan2(worldDx, worldDz);
          let diff = targetYaw - p.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.yaw += diff * Math.min(1, dt * 14);

          p.walkPhase += dt * (isSprinting ? 11.5 : 7.4);
          animMode = isSprinting ? 'sprint' : 'walk';

          p.stepSoundCooldown -= dt;
          if (p.stepSoundCooldown <= 0 && p.y <= 0.05) {
            worldAudio.playFootstep(zNow === 'city' ? 'asphalt' : 'wood');
            p.stepSoundCooldown = isSprinting ? 0.28 : 0.42;
            if (isSprinting && zNow === 'city') {
              spawnFx(p.x, 0.12, p.z, 0, 0.5, 0, 0xcbd5e1, 0.36, 0.45, 1.5);
            }
          }
        } else {
          animMode = holdingPhoneRef.current ? 'phone' : 'idle';
        }

        // Jump physics
        if (p.y > 0 || p.vy !== 0) {
          p.y += p.vy * dt;
          p.vy -= 16 * dt;
          if (p.y <= 0) {
            p.y = 0;
            p.vy = 0;
          } else {
            animMode = 'jump';
          }
        }

        playerRig.root.position.set(p.x, p.y, p.z);
        playerRig.root.rotation.y = p.yaw;
      }

      // Update Custom Procedural Character Animation
      const carryingDeliveryBox = Boolean(
        sim.activeGig?.kind === 'delivery' && sim.activeGig.phase === 'dropoff' && !p.inCar
      );
      const curMoveSpd = animMode === 'sprint' ? 7.6 : animMode === 'walk' ? 4.2 : 0;
      updateCharacterAnimation(playerRig, animMode, dt, elapsed, curMoveSpd, carryingDeliveryBox);

      // 7. Outdoor City Simulation: NPC Cars, Pedestrians, Police Chase, Active Gig GPS
      if (zNow === 'city') {
        const px = p.inCar ? cs.x : p.x;
        const pz = p.inCar ? cs.z : p.z;

        // NPC Traffic Cars
        npcCars.forEach((nc) => {
          const pos = nc.rig.group.position;
          if (nc.axis === 'z') {
            pos.z += nc.dir * nc.speed * dt;
            if (pos.z > 62) pos.z = -62;
            if (pos.z < -62) pos.z = 62;
          } else {
            pos.x += nc.dir * nc.speed * dt;
            if (pos.x > 62) pos.x = -62;
            if (pos.x < -62) pos.x = 62;
          }
          nc.rig.allWheels.forEach((w) => {
            w.rotation.x += nc.speed * dt * 2;
          });
          nc.rig.headlightMat.emissiveIntensity = isNight || isSunset ? 2.1 : 0.5;
        });

        // Animated NPC Pedestrians
        pedestrians.forEach((ped) => {
          ped.turnTimer -= dt;
          const distPlayer = Math.hypot(ped.x - px, ped.z - pz);
          const fleeing = (p.inCar && Math.abs(cs.speed) > 9 && distPlayer < 9) || (sim.crime.wantedLevel >= 2 && distPlayer < 12);
          if (fleeing) {
            const awayX = (ped.x - px) / Math.max(0.1, distPlayer);
            const awayZ = (ped.z - pz) / Math.max(0.1, distPlayer);
            ped.vx = awayX;
            ped.vz = awayZ;
          } else if (ped.turnTimer <= 0) {
            const angle = Math.atan2(ped.vx, ped.vz) + (Math.PI * 0.5) * (Math.random() > 0.5 ? 1 : -1);
            ped.vx = Math.sin(angle);
            ped.vz = Math.cos(angle);
            ped.turnTimer = 4 + Math.random() * 5;
          }

          const spd = fleeing ? 4.8 : ped.speed;
          const nx = Math.max(-64, Math.min(64, ped.x + ped.vx * spd * dt));
          const nz = Math.max(-64, Math.min(64, ped.z + ped.vz * spd * dt));
          const res = clampToColliders(nx, nz, ped.x, ped.z, 0.45, cityColliders);
          if (res.hit) {
            ped.vx = -ped.vx;
            ped.vz = -ped.vz;
          }
          ped.x = res.x;
          ped.z = res.z;
          ped.rig.root.position.set(ped.x, 0, ped.z);
          ped.rig.root.rotation.y = Math.atan2(ped.vx, ped.vz);
          const pedAnim = fleeing ? 'sprint' : 'walk';
          updateCharacterAnimation(ped.rig, pedAnim, dt, elapsed, spd, false);
        });

        // Police Cruisers Pursuit
        const wanted = sim.crime.wantedLevel;
        if (wanted > 0 && !pausedRef.current) {
          let closeCop = false;
          policeUnits.forEach((po, idx) => {
            po.rig.group.visible = idx < Math.min(2, wanted);
            if (!po.rig.group.visible) return;
            const dx = px - po.x;
            const dz = pz - po.z;
            const dist = Math.hypot(dx, dz);
            const desiredH = Math.atan2(dx, dz);
            let hDiff = desiredH - po.heading;
            while (hDiff > Math.PI) hDiff -= Math.PI * 2;
            while (hDiff < -Math.PI) hDiff += Math.PI * 2;
            po.heading += hDiff * Math.min(1, dt * 3.4);
            const copTop = 14 + wanted * 3.2;
            po.speed += ((dist > 5 ? copTop : 6) - po.speed) * Math.min(1, dt * 2.5);
            po.x = Math.max(-66, Math.min(66, po.x + Math.sin(po.heading) * po.speed * dt));
            po.z = Math.max(-66, Math.min(66, po.z + Math.cos(po.heading) * po.speed * dt));
            po.rig.group.position.set(po.x, 0, po.z);
            po.rig.group.rotation.y = po.heading;

            const flash = Math.floor(elapsed * 7) % 2 === 0;
            if (po.rig.redBeacon && po.rig.blueBeacon) {
              po.rig.redBeacon.emissiveIntensity = flash ? 3.2 : 0.3;
              po.rig.blueBeacon.emissiveIntensity = flash ? 0.3 : 3.2;
            }
            if (dist < 4.4) closeCop = true;
          });

          if (closeCop && (!p.inCar || Math.abs(cs.speed) < 6.5)) {
            cs.bustedTimer += dt;
            if (cs.bustedTimer >= 2.2 && !cs.bustedTriggered) {
              cs.bustedTriggered = true;
              cs.bustedTimer = 0;
              callbacksRef.current.onBustedByPolice();
            }
          } else {
            cs.bustedTimer = Math.max(0, cs.bustedTimer - dt * 1.4);
            if (wanted === 0) cs.bustedTriggered = false;
          }
        } else {
          policeUnits.forEach((po) => {
            po.rig.group.visible = false;
          });
          cs.bustedTimer = 0;
          cs.bustedTriggered = false;
        }

        // Active Gig Beacon & Phase Progression
        const gig = sim.activeGig;
        const beaconX = gig ? (gig.phase === 'pickup' ? gig.pickupX : gig.dropoffX) : gpsRef.current?.x;
        const beaconZ = gig ? (gig.phase === 'pickup' ? gig.pickupZ : gig.dropoffZ) : gpsRef.current?.z;
        if (beaconX !== undefined && beaconZ !== undefined) {
          gpsBeaconGroup.visible = true;
          gpsBeaconGroup.position.set(beaconX, 0, beaconZ);
          beaconRing.scale.set(ringPulse, ringPulse, 1);

          if (gig && !pausedRef.current) {
            const distGoal = Math.hypot(px - beaconX, pz - beaconZ);
            if (distGoal < 4.5) {
              if (gig.phase === 'pickup') {
                worldAudio.playPhoneNotif();
                callbacksRef.current.onGigPhaseUpdate({ ...gig, phase: 'dropoff' });
                callbacksRef.current.onToast(
                  gig.kind === 'delivery'
                    ? `รับออเดอร์แล้ว! รีบไปส่งที่ ${gig.dropoffLabelTh}`
                    : `รับผู้โดยสาร VIP แล้ว! ไปส่งที่ ${gig.dropoffLabelTh}`
                );
              } else {
                worldAudio.playCashRegister();
                callbacksRef.current.onGigComplete(gig);
              }
            }
          }
        } else {
          gpsBeaconGroup.visible = false;
        }
      } else {
        gpsBeaconGroup.visible = false;
      }

      // 8. Camera Positioning (3rd-Person GTA 360° Orbit OR 1st-Person View!)
      const focusX = p.inCar && zNow === 'city' ? cs.x : p.x;
      const focusY = p.inCar && zNow === 'city' ? 1.15 : p.y + 1.42;
      const focusZ = p.inCar && zNow === 'city' ? cs.z : p.z;

      let shakeX = 0;
      let shakeY = 0;
      if (p.shakeTimer > 0) {
        p.shakeTimer = Math.max(0, p.shakeTimer - dt);
        shakeX = (Math.random() - 0.5) * 0.45;
        shakeY = (Math.random() - 0.5) * 0.35;
      }

      if (cameraModeRef.current === '1st') {
        const lookYaw = p.inCar && zNow === 'city' ? cs.heading : camOrbitRef.current.yaw;
        const isCarView = p.inCar && zNow === 'city';
        // Hood / windshield mount clears opaque cabin box completely for crisp GTA 1st-person driving
        const fwdOffset = isCarView ? 1.25 : 0.12;
        const eyeY = isCarView ? 1.56 : p.y + 1.66;
        camera.position.set(
          focusX + Math.sin(lookYaw) * fwdOffset + shakeX,
          eyeY + shakeY,
          focusZ + Math.cos(lookYaw) * fwdOffset
        );
        _vLookAt.set(
          focusX + Math.sin(lookYaw) * 18,
          eyeY - Math.sin(camOrbitRef.current.pitch - 0.26) * 5,
          focusZ + Math.cos(lookYaw) * 18
        );
        camera.lookAt(_vLookAt);
      } else {
        const baseDist = p.inCar && zNow === 'city' ? 9.4 : zNow === 'city' ? 5.6 : 4.6;
        const dist = baseDist * camOrbitRef.current.zoom;
        const cy = camOrbitRef.current.yaw;
        const cp = camOrbitRef.current.pitch;
        _vCamTarget.set(
          focusX - Math.sin(cy) * Math.cos(cp) * dist + shakeX,
          focusY + Math.sin(cp) * dist + 0.75 + shakeY,
          focusZ - Math.cos(cy) * Math.cos(cp) * dist
        );
        // Clamp camera above floor/ground and within interior ceiling height
        if (zNow !== 'city') {
          _vCamTarget.y = Math.min(3.75, Math.max(0.55, _vCamTarget.y));
        } else {
          _vCamTarget.y = Math.max(0.45, _vCamTarget.y);
        }
        _vCamPos.lerp(_vCamTarget, Math.min(1, dt * 11));
        camera.position.copy(_vCamPos);
        _vLookAt.set(focusX, focusY + 0.12, focusZ);
        camera.lookAt(_vLookAt);
      }

      // Dynamic Speed FOV widening (56° -> 66° when driving fast!)
      const desiredFov = p.inCar && zNow === 'city' ? 56 + Math.min(10, Math.abs(cs.speed) * 0.28) : 56;
      if (Math.abs(camera.fov - desiredFov) > 0.08) {
        camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 6, dt);
        camera.updateProjectionMatrix();
      }

      // 9. Proximity Prompt Detection + Throttled HUD updates (8Hz)
      hudThrottle += dt;
      if (hudThrottle >= 0.12) {
        hudThrottle = 0;
        setSpeedKmh(p.inCar && zNow === 'city' ? Math.round(Math.abs(cs.speed) * 4.2) : 0);

        let nextPrompt: typeof activePromptState = null;
        if (zNow === 'city') {
          const px = p.inCar ? cs.x : p.x;
          const pz = p.inCar ? cs.z : p.z;
          // Check landmarks
          for (const lm of CITY_LANDMARKS) {
            if (Math.hypot(px - lm.padX, pz - lm.padZ) < 4.4) {
              nextPrompt = {
                labelTh: lm.nameTh,
                hintTh: lm.actionHintTh,
                kind: 'landmark',
                id: lm.id,
                landmark: lm,
              };
              break;
            }
          }
          // Check nearby car to enter/steal when on foot
          if (!nextPrompt && !p.inCar) {
            if (Math.hypot(p.x - cs.x, p.z - cs.z) < 4.2) {
              nextPrompt = {
                labelTh: activeVehRef.current.nameTh,
                hintTh: 'ขึ้นขับรถ (F)',
                kind: 'car_enter',
                id: 'own_car',
              };
            } else {
              for (let i = 0; i < npcCars.length; i++) {
                const nc = npcCars[i];
                if (Math.hypot(p.x - nc.rig.group.position.x, p.z - nc.rig.group.position.z) < 4.8) {
                  nextPrompt = {
                    labelTh: nc.nameTh,
                    hintTh: 'ขโมยรถ (+2⭐) (F)',
                    kind: 'car_steal',
                    id: `npc_${i}`,
                    npcCarIdx: i,
                  };
                  break;
                }
              }
            }
            // Check nearby walking city NPC to chat / get stock tip / flirt!
            if (!nextPrompt) {
              for (let i = 0; i < pedestrians.length; i++) {
                const ped = pedestrians[i];
                if (Math.hypot(p.x - ped.x, p.z - ped.z) < 3.1) {
                  nextPrompt = {
                    labelTh: 'ชาวเมืองในย่านใจกลางเมือง',
                    hintTh: 'คุย / ขอข่าววงในหุ้น (E)',
                    kind: 'npc_talk',
                    id: `ped_${i}`,
                  };
                  break;
                }
              }
            }
          }
        } else {
          // Check interior interactive spots
          const iz = interiors[zNow];
          for (const sp of iz.spots) {
            if (Math.hypot(p.x - sp.x, p.z - sp.z) < sp.radius) {
              nextPrompt = {
                labelTh: sp.labelTh,
                hintTh: sp.hintTh,
                kind: 'interior',
                id: sp.id,
                spot: sp,
              };
              break;
            }
          }
        }

        const prevId = activePromptState?.id ?? '';
        const newId = nextPrompt?.id ?? '';
        activePromptState = nextPrompt;
        if (prevId !== newId) {
          setNearbyPrompt(
            nextPrompt
              ? { labelTh: nextPrompt.labelTh, hintTh: nextPrompt.hintTh, kind: nextPrompt.kind, id: nextPrompt.id }
              : null
          );
        }
      }

      // 10. Minimap Canvas Redraw (~15Hz)
      minimapThrottle += dt;
      if (minimapThrottle >= 0.07) {
        minimapThrottle = 0;
        drawMinimap();
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    // Snap initial camera position immediately so frame 1 is perfectly framed
    const initX = playerRef.current.x;
    const initZ = playerRef.current.z;
    _vCamPos.set(initX - 4.5, 4.2, initZ - 4.5);
    camera.position.copy(_vCamPos);
    camera.lookAt(initX, 1.4, initZ);

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      worldAudio.stopEngine();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      envRT?.dispose();
      softEnvTex?.dispose();
      renderer.dispose();
    };
  }, []);

  // Virtual Analog Joystick Handlers (Mobile + optional Desktop touch testing)
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyRef.current = {
      dx: 0,
      dy: 0,
      active: true,
      pointerId: e.pointerId,
      originX: rect.left + rect.width * 0.5,
      originY: rect.top + rect.height * 0.5,
    };
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyRef.current.active || e.pointerId !== joyRef.current.pointerId) return;
    e.stopPropagation();
    const maxR = 42;
    const rx = e.clientX - joyRef.current.originX;
    const ry = e.clientY - joyRef.current.originY;
    const dist = Math.hypot(rx, ry);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(ry, rx);
    const nx = dist > 2 ? (Math.cos(angle) * clamped) / maxR : 0;
    const ny = dist > 2 ? (Math.sin(angle) * clamped) / maxR : 0;
    joyRef.current.dx = nx;
    joyRef.current.dy = ny;
    setJoyVisual({ x: nx * 32, y: ny * 32 });
  };
  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyRef.current.pointerId) return;
    e.stopPropagation();
    joyRef.current.active = false;
    joyRef.current.dx = 0;
    joyRef.current.dy = 0;
    joyRef.current.pointerId = null;
    setJoyVisual({ x: 0, y: 0 });
  };

  const fuelPct = Math.round(activeVehicle.fuel ?? 100);
  const healthPct = Math.round(activeVehicle.health ?? 100);

  return (
    <div className="relative w-full h-full overflow-hidden touch-none">
      {/* Persistent Full-Viewport WebGL Canvas */}
      <div
        ref={containerRef}
        data-testid="openworld-canvas-container"
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Smooth 0.25s Interior / Outdoor Transition Curtain */}
      <div
        className="pointer-events-none fixed inset-0 z-40 bg-black transition-opacity duration-200"
        style={{ opacity: fadeOpacity }}
      />

      {/* Active Gig Mission Top-Center Compact Banner */}
      {!pausedOverlay && simState.activeGig && (
        <div className="pointer-events-none fixed top-16 sm:top-18 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-xl bg-[#0e1522]/95 border border-amber-400/50 text-xs font-bold text-amber-200 shadow-xl flex items-center gap-2 max-w-[92vw]">
          <Navigation className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {simState.activeGig.phase === 'pickup'
              ? `ไปรับที่: ${simState.activeGig.pickupLabelTh}`
              : `ไปส่งที่: ${simState.activeGig.dropoffLabelTh}`}
          </span>
          <span className="font-mono-num text-emerald-300 shrink-0">
            +${simState.activeGig.basePay}
          </span>
        </div>
      )}

      {/* Test Drive Countdown Banner */}
      {!pausedOverlay && testDriveCar && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-rose-950/95 border border-rose-400/60 text-xs font-bold text-rose-100 shadow-xl flex items-center gap-3">
          <span>🏎️ ทดลองขับ {testDriveCar.nameTh} · เหลือ {testDriveSecLeft} วิ</span>
          <button
            type="button"
            onClick={onEndTestDrive}
            className="px-2.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            กลับโชว์รูม
          </button>
        </div>
      )}

      {/* Contextual Interact Action Prompt (Elevated above mobile minimap/car buttons so zero overlap!) */}
      {!pausedOverlay && nearbyPrompt && (
        <div className="fixed bottom-44 sm:bottom-24 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            data-testid="world-interact-btn"
            onClick={() => triggerInteractRef.current()}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#0d1522]/96 hover:bg-[#16243a] border-2 border-[#d4af37] text-left shadow-2xl flex items-center gap-2.5 sm:gap-3 cursor-pointer max-w-[82vw]"
          >
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#d4af37] text-[#0b0f15] font-extrabold text-xs sm:text-sm flex items-center justify-center shrink-0">
              {nearbyPrompt.kind === 'car_enter' || nearbyPrompt.kind === 'car_steal' ? 'F' : 'E'}
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-[#fef3c7] truncate">
                {nearbyPrompt.hintTh}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#cbd5e1] truncate">{nearbyPrompt.labelTh}</div>
            </div>
          </button>
        </div>
      )}

      {/* Bottom-Left: 2D GTA Radar Minimap + Vehicle Telemetry (No backdrop-blur over WebGL!) */}
      {!pausedOverlay && (
        <div className="fixed left-2 sm:left-4 bottom-20 sm:bottom-22 z-20 flex flex-col gap-1.5 pointer-events-none">
          <div className="pointer-events-auto relative rounded-xl overflow-hidden border-2 border-white/20 bg-[#0c131e] shadow-2xl w-[88px] h-[88px] sm:w-[138px] sm:h-[138px]">
            <canvas
              ref={minimapRef}
              width={138}
              height={138}
              data-testid="gta-minimap"
              className="w-full h-full block"
            />
            <div className="absolute top-1 left-1.5 text-[9px] font-bold text-sky-300 bg-[#0c131e]/90 px-1 rounded">
              {currentZone === 'city' ? 'GPS เมือง' : 'แผนผังห้อง'}
            </div>
          </div>

          {/* Driving Speed / Fuel / Damage HUD when inside car */}
          {inVehicle && currentZone === 'city' && (
            <div className="pointer-events-auto bg-[#0c131e]/95 border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] font-mono-num text-[#f8fafc] w-[148px]">
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-extrabold text-amber-300">{speedKmh}</span>
                <span className="text-[10px] text-[#94a3b8]">km/h</span>
              </div>
              <div className="mt-1 space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className={fuelPct < 20 ? 'text-rose-400 font-bold' : 'text-[#94a3b8]'}>⛽ น้ำมัน</span>
                  <span>{fuelPct}%</span>
                </div>
                <div className="h-1 bg-white/10 rounded overflow-hidden">
                  <div
                    className={`h-full ${fuelPct < 20 ? 'bg-rose-500' : 'bg-amber-400'}`}
                    style={{ width: `${fuelPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className={healthPct < 40 ? 'text-rose-400 font-bold' : 'text-[#94a3b8]'}>🔧 สภาพรถ</span>
                  <span>{healthPct}%</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Right-Side Compact World Controls (Camera 1st/3rd, Enter/Exit Car, Touch Toggle) */}
      {!pausedOverlay && (
        <div className="fixed right-2.5 sm:right-4 bottom-20 sm:bottom-22 z-20 flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="btn-camera-toggle"
              onClick={toggleCameraMode}
              title="สลับมุมกล้องบุคคลที่ 3 / บุคคลที่ 1 (ปุ่ม V)"
              className="px-2.5 py-1.5 rounded-xl bg-[#0e1522]/95 hover:bg-[#1a263a] border border-white/15 text-[11px] font-bold text-[#e2e8f0] flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span>{cameraMode === '3rd' ? '3rd' : '1st'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-touch-toggle"
              onClick={() => setShowTouchControls((v) => !v)}
              title="เปิด/ปิดจอยสติ๊กสัมผัสมือถือ"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-lg ${
                showTouchControls
                  ? 'bg-emerald-700 border-emerald-400/50 text-white'
                  : 'bg-[#0e1522]/95 border-white/15 text-[#cbd5e1]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">จอยมือถือ</span>
            </button>
          </div>

          {currentZone === 'city' ? (
            <button
              type="button"
              data-testid="btn-car-toggle"
              onClick={() => triggerCarToggleRef.current()}
              className="px-3 py-2 rounded-xl bg-[#162234]/95 hover:bg-[#1f314a] border border-sky-400/40 text-xs font-extrabold text-sky-100 flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Car className="w-4 h-4 text-sky-400" />
              <span>{inVehicle ? 'ลงจากรถ (F)' : 'ขึ้นรถ (F)'}</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-exit-interior"
              onClick={() => onChangeZone('city')}
              className="px-3 py-2 rounded-xl bg-sky-700/95 hover:bg-sky-600 border border-sky-300/40 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <DoorOpen className="w-4 h-4" />
              <span>ออกสู่เมือง 3D</span>
            </button>
          )}

          {/* Desktop concise control hint pill */}
          {!showTouchControls && (
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0c131e]/90 border border-white/10 text-[10px] text-[#94a3b8]">
              <span>คลิกพื้นเพื่อเดิน/ขับ</span>
              <span>·</span>
              <span>WASD เดิน/ขับ</span>
              <span>·</span>
              <span>ลาก 360° / ล้อซูม</span>
              <span>·</span>
              <span>E โต้ตอบ</span>
            </div>
          )}
        </div>
      )}

      {/* Mobile / Touch Dual Controls: Virtual Analog Joystick (Left) + Action Pad (Right) */}
      {!pausedOverlay && showTouchControls && (
        <>
          {/* Left Virtual Analog Joystick */}
          <div
            data-testid="mobile-joystick"
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className="fixed left-2.5 bottom-56 sm:bottom-58 z-20 w-22 h-22 sm:w-24 sm:h-24 rounded-full bg-[#0e1522]/85 border-2 border-white/25 flex items-center justify-center touch-none select-none shadow-2xl"
          >
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#d4af37] border-2 border-white/80 shadow-lg flex items-center justify-center text-[#0b0f15]"
              style={{ transform: `translate(${joyVisual.x}px, ${joyVisual.y}px)` }}
            >
              <Compass className="w-5 h-5" />
            </div>
          </div>

          {/* Right Context Action Buttons */}
          <div className="fixed right-2.5 bottom-56 sm:bottom-52 z-20 grid grid-cols-2 gap-1.5 sm:gap-2">
            <button
              type="button"
              onPointerDown={() => {
                keysRef.current['ShiftLeft'] = true;
              }}
              onPointerUp={() => {
                keysRef.current['ShiftLeft'] = false;
              }}
              onPointerLeave={() => {
                keysRef.current['ShiftLeft'] = false;
              }}
              className="w-12 h-12 rounded-full bg-amber-600/95 border border-amber-300/60 text-white text-[10px] font-extrabold flex flex-col items-center justify-center shadow-lg active:scale-95"
            >
              <Zap className="w-4 h-4" />
              <span>{inVehicle ? 'ไนตรัส' : 'วิ่ง'}</span>
            </button>

            <button
              type="button"
              onClick={() => triggerJumpOrHornRef.current()}
              className="w-12 h-12 rounded-full bg-[#1a263a]/95 border border-white/25 text-white text-[10px] font-extrabold flex flex-col items-center justify-center shadow-lg active:scale-95"
            >
              {inVehicle ? <Volume2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              <span>{inVehicle ? 'แตร' : 'กระโดด'}</span>
            </button>

            <button
              type="button"
              onClick={() => triggerInteractRef.current()}
              className="col-span-2 h-11 rounded-xl bg-[#d4af37] border border-amber-200 text-[#0b0f15] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg active:scale-95"
            >
              <Hand className="w-4 h-4" />
              <span>โต้ตอบ (E)</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
