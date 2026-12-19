import * as THREE from 'three';
import { OUTFIT_CATALOG } from '../data/fashion';
import { WeatherType } from '../types/game';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import {
  CityBoxCollider,
  getLhtLaneCoord,
  getTrafficSignalState,
  groundHeightAt,
  LHT_LANE_OFFSET,
  resolveCircleBuildingCollisions,
  VICTORY_ROUNDABOUT,
} from './cityCollisions';
import { URBAN_NS_ROADS } from './worldLayout';
import { ResourceTracker } from './playerController';
import { TrafficDensityLevel } from './rtxPipeline';
import { getCharacterFaceTexture, getStreetwearShirtTexture } from './streetwearTextures';
import {
  createInitialNpcRoutine,
  NpcRoutineAnchor,
  NpcRoutineState,
  stepNpcRoutine,
} from './npcRoutines';
import {
  PoliceAiState,
  RoundaboutTrafficState,
  stepPoliceUnitAI,
  stepRoundaboutTraffic,
} from './policeAi';
import { evaluateCollisionImpact } from './vehicleDamage';

interface NpcPedestrian {
  group: THREE.Group;
  procParts: THREE.Object3D[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phoneProp: THREE.Mesh;
  umbrellaGroup: THREE.Group;
  routine: NpcRoutineState;
  x: number;
  z: number;
  heading: number;
  walkAxis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  speed: number;
  phase: number;
  turnCooldown: number;
  staggerTimer: number;
  panicTimer: number;
  knockVx: number;
  knockVz: number;
  hp: number;
  knockedOutTimer: number;
  awaitingEms?: boolean;
  emsClaimed?: boolean;
}

interface EmsAmbulance {
  group: THREE.Group;
  sirenRed: THREE.Mesh;
  sirenBlue: THREE.Mesh;
  wheels: THREE.Mesh[];
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  heading: number;
  state: 'idle' | 'responding' | 'treating' | 'returning';
  timer: number;
  targetPedIdx: number | null;
}

interface PoliceOfficer {
  group: THREE.Group;
  procParts: THREE.Object3D[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  mixer?: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  walkAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  currentClip?: 'idle' | 'walk' | 'run';
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  heading: number;
  phase: number;
  tackleCooldown: number;
  hp: number;
  maxHp: number;
  staggerTimer: number;
  knockedOutTimer: number;
  knockVx: number;
  knockVz: number;
}

export interface PunchHitResult {
  hit: boolean;
  hitPolice: boolean;
  knockedOut: boolean;
  remainingHp: number;
}

type TrafficKind = 'taxi' | 'tuk_tuk' | 'bus' | 'pickup' | 'sedan' | 'supercar' | 'police';

interface TrafficCar {
  kind: TrafficKind;
  group: THREE.Group;
  chassis: THREE.Group;
  procShellParts: THREE.Object3D[];
  procWheels: THREE.Object3D[];
  glbWheels: THREE.Object3D[];
  isPolice: boolean;
  colorHex: string;
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  swatApcKit?: THREE.Group;
  tailLightMat: THREE.MeshStandardMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  smokePuffs: THREE.Mesh[];
  sparkMesh: THREE.Mesh;
  x: number;
  z: number;
  heading: number;
  baseSpeed: number;
  currentSpeed: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneFixed: number;
  turnCooldown: number;
  ramCooldown: number;
  crashedTimer: number;
  sparkTimer: number;
  crashTiltZ: number;
  roundabout: RoundaboutTrafficState;
  policeState: PoliceAiState;
  policeSearchTimer: number;
  roadblockCones?: THREE.Group;
  knockVx: number;
  knockVz: number;
  knockYawVel: number;
}

export interface NearbyTrafficCarInfo {
  index: number;
  colorHex: string;
  isPolice: boolean;
  x: number;
  z: number;
  heading: number;
  dist: number;
}

export interface CityStepEvents {
  hitTraffic: boolean;
  hitPolice: boolean;
  impactDamage: number;
  policeRamDamage: number;
  nearestPoliceDist: number;
  policeEvaded: boolean;
  hitPedestrian: { fatal: boolean; impactKmH: number; noteTh: string; wantedIncrease: number } | null;
  trafficImpact?: {
    otherX: number;
    otherZ: number;
    otherVx: number;
    otherVz: number;
    massRatio: number;
  };
}

const SKIN_TONES = ['#f5d0b5', '#e8be9e', '#d4a373', '#b07d56', '#7f4f24'];
const HAIR_COLORS = [0x0f172a, 0x3b2f2f, 0x78350f, 0xd97706, 0xbe185d, 0x38bdf8];
const TRAFFIC_COLORS = [0xec4899, 0x10b981, 0xfacc15, 0xe2e8f0, 0x334155, 0x0284c7, 0xf97316, 0x7c3aed];
const NPC_PRINT_KEYS = [
  'chrome_hearts',
  'stussy',
  'travis_scott',
  'balenciaga',
  'bape',
  'supreme',
  'off_white',
  'essentials',
  'gucci',
  'lv',
];

// Ground road network aligned 1:1 with worldLayout.ts (Thailand Left-Hand Traffic!)
const GROUND_NS_ROADS = URBAN_NS_ROADS;
const GROUND_EW_ROADS = [-210, -70, 0, 70, 140, 210] as const; // skips Z=-140 flyover ramp zone
const LANE_OFFSET = LHT_LANE_OFFSET;
const SIDEWALK_NS_XS = [-198.5, -151.5, -128.5, -81.5, -58.5, -12.5, 12.5, 58.5, 81.5, 113.5] as const;
const SIDEWALK_EW_ZS = [-198.5, -151.5, -128.5, -81.5, -58.5, -12.5, 12.5, 58.5, 81.5, 128.5, 151.5, 198.5, 222.5] as const;

function lerpAngle(cur: number, target: number, alpha: number): number {
  let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * alpha;
}

function buildTrafficSculptGeo(tracker: ResourceTracker): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-2.05, 0.28);
  shape.lineTo(2.1, 0.28);
  shape.quadraticCurveTo(2.18, 0.45, 2.02, 0.72);
  shape.lineTo(1.06, 0.82);
  shape.lineTo(-1.82, 0.84);
  shape.lineTo(-2.05, 0.72);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -0.88);
  geo.rotateY(-Math.PI / 2);
  return tracker.trackGeo(geo);
}

export class CityLivingWorld {
  private peds: NpcPedestrian[] = [];
  private officers: PoliceOfficer[] = [];
  private traffic: TrafficCar[] = [];
  private ambulances: EmsAmbulance[] = [];
  private routineAnchors: NpcRoutineAnchor[] = [];
  private collisionCooldown = 0;
  private density: TrafficDensityLevel = 'high';
  private activePedCap = 38;
  private activeTrafficCap = 22;
  private chopperGroup: THREE.Group | null = null;
  private chopperMainRotor: THREE.Object3D | null = null;
  private chopperTailRotor: THREE.Object3D | null = null;
  private chopperSearchlight: THREE.Mesh | null = null;
  private chopperRedBeacon: THREE.Mesh | null = null;
  private chopperBlueBeacon: THREE.Mesh | null = null;
  private chopperX = 180;
  private chopperZ = -180;
  private chopperHeading = 0;

  constructor(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl = false) {
    this.spawnRandomPedestrians(scene, tracker, isSoftwareGl);
    this.spawnTrafficAndPolice(scene, tracker, isSoftwareGl);
    this.spawnEmsAmbulances(scene, tracker);
    this.spawnFootPoliceOfficers(scene, tracker);
    this.spawnPoliceChopper(scene, tracker);
    if (isSoftwareGl) {
      this.setDensity('low');
    }
  }

  public setRoutineAnchors(anchors: NpcRoutineAnchor[]) {
    this.routineAnchors = anchors;
  }

  public setDensity(level: TrafficDensityLevel) {
    this.density = level;
    this.activePedCap = level === 'low' ? 12 : level === 'normal' ? 24 : this.peds.length;
    this.activeTrafficCap = level === 'low' ? 7 : level === 'normal' ? 14 : this.traffic.length;

    for (let i = 0; i < this.peds.length; i++) {
      this.peds[i].group.visible = i < this.activePedCap;
    }
    for (let i = 0; i < this.traffic.length; i++) {
      this.traffic[i].group.visible = i < this.activeTrafficCap;
    }
  }

  private spawnRandomPedestrians(scene: THREE.Scene, tracker: ResourceTracker, _isSoftwareGl: boolean) {
    const pool = OUTFIT_CATALOG.slice(1);
    const sharedHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.155, 14, 12));
    const sharedNeckGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 8));
    const sharedFaceGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.19, 0.19));
    const sharedTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.52, 0.25));
    const sharedSleeveGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.065, 0.056, 0.24, 10));
    const sharedForearmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.052, 0.044, 0.24, 10));
    const sharedHandGeo = tracker.trackGeo(new THREE.SphereGeometry(0.046, 8, 8));
    const sharedLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.088, 0.068, 0.56, 10));
    const sharedShoeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.125, 0.085, 0.25));
    const sharedSoleGeo = tracker.trackGeo(new THREE.BoxGeometry(0.132, 0.025, 0.26));
    const sharedBagGeo = tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.38, 0.14));
    const sharedHairGeo = tracker.trackGeo(
      new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    const sharedGlassesGeo = tracker.trackGeo(new THREE.BoxGeometry(0.26, 0.06, 0.05));
    const sharedPhoneGeo = tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.02));
    const sharedUmbPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6));
    const sharedUmbCanopyGeo = tracker.trackGeo(
      new THREE.ConeGeometry(0.68, 0.24, 8, 1, true)
    );

    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28 }));
    const soleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 }));
    const umbPoleMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 }));
    const umbCanopyMats = [0x0f172a, 0x0284c7, 0x334155, 0xe11d48, 0x059669].map((c) =>
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.45,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        })
      )
    );
    const bagMats = [0x1e293b, 0x374151, 0x4b5563, 0x0f172a].map((c) =>
      tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }))
    );
    const phoneGlowMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4, roughness: 0.2 })
    );

    const skinMats = SKIN_TONES.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 })));
    const faceMats = SKIN_TONES.map((c) =>
      tracker.trackMat(new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture(c), roughness: 0.55 }))
    );
    const hairMats = HAIR_COLORS.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })));

    // Sidewalks strictly outside asphalt lanes + along East coastal boardwalk & diagonal corridors
    for (let i = 0; i < 38; i++) {
      const outfit = pool[(i * 7 + 3) % pool.length];
      const skinIdx = (i * 3) % skinMats.length;
      const skinMat = skinMats[skinIdx];
      const faceMat = faceMats[skinIdx];
      const hairMat = hairMats[(i * 5 + 1) % hairMats.length];
      const printKey = NPC_PRINT_KEYS[i % NPC_PRINT_KEYS.length];
      const shirtFrontMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: getStreetwearShirtTexture(printKey, outfit.shirtHex),
          roughness: 0.65,
        })
      );
      const shirtSideMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: outfit.shirtHex, roughness: 0.68 }));
      const pantsMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: outfit.pantsHex, roughness: 0.75 }));
      const shoeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: outfit.shoeHex ?? 0x111827, roughness: 0.55 }));

      const group = new THREE.Group();
      const torso = new THREE.Mesh(sharedTorsoGeo, [
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtFrontMat,
        shirtFrontMat,
      ]);
      torso.position.y = 1.12;
      group.add(torso);

      const neck = new THREE.Mesh(sharedNeckGeo, skinMat);
      neck.position.y = 1.41;
      group.add(neck);

      const head = new THREE.Mesh(sharedHeadGeo, skinMat);
      head.scale.set(0.95, 1.0, 0.9);
      head.position.y = 1.59;
      const face = new THREE.Mesh(sharedFaceGeo, faceMat);
      face.position.set(0, 1.585, 0.142);
      const hair = new THREE.Mesh(sharedHairGeo, hairMat);
      hair.position.set(0, 1.61, -0.015);
      const nose = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.017, 0.042, 6)), skinMat);
      nose.rotation.x = Math.PI * 0.35;
      nose.position.set(0, 1.576, 0.148);
      group.add(head, face, hair, nose);

      const extraParts: THREE.Object3D[] = [neck, nose];
      if (outfit.accessory === 'sunglasses' || i % 4 === 0) {
        const glasses = new THREE.Mesh(sharedGlassesGeo, darkMat);
        glasses.position.set(0, 1.605, 0.154);
        group.add(glasses);
        extraParts.push(glasses);
      }

      if (i % 4 === 1) {
        const bag = new THREE.Mesh(sharedBagGeo, bagMats[i % bagMats.length]);
        bag.position.set(0, 1.14, -0.19);
        group.add(bag);
        extraParts.push(bag);
      }

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.265, 1.33, 0);
      const lSleeve = new THREE.Mesh(sharedSleeveGeo, shirtSideMat);
      lSleeve.position.y = -0.12;
      const lForearm = new THREE.Mesh(sharedForearmGeo, skinMat);
      lForearm.position.y = -0.34;
      const lHand = new THREE.Mesh(sharedHandGeo, skinMat);
      lHand.position.y = -0.47;

      const umbrellaGroup = new THREE.Group();
      umbrellaGroup.position.set(0, -0.45, 0.04);
      umbrellaGroup.rotation.x = Math.PI * 0.42;
      const uPole = new THREE.Mesh(sharedUmbPoleGeo, umbPoleMat);
      uPole.position.y = 0.42;
      const uCanopy = new THREE.Mesh(sharedUmbCanopyGeo, umbCanopyMats[i % umbCanopyMats.length]);
      uCanopy.position.y = 0.84;
      umbrellaGroup.add(uPole, uCanopy);
      umbrellaGroup.visible = false;

      leftArm.add(lSleeve, lForearm, lHand, umbrellaGroup);
      group.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.265, 1.33, 0);
      const rSleeve = new THREE.Mesh(sharedSleeveGeo, shirtSideMat);
      rSleeve.position.y = -0.12;
      const rForearm = new THREE.Mesh(sharedForearmGeo, skinMat);
      rForearm.position.y = -0.34;
      const rHand = new THREE.Mesh(sharedHandGeo, skinMat);
      rHand.position.y = -0.47;
      const phoneProp = new THREE.Mesh(sharedPhoneGeo, phoneGlowMat);
      phoneProp.position.set(-0.04, -0.46, 0.08);
      phoneProp.visible = false;
      rightArm.add(rSleeve, rForearm, rHand, phoneProp);
      group.add(rightArm);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.11, 0.84, 0);
      const lLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      lLegMesh.position.y = -0.3;
      const lShoe = new THREE.Mesh(sharedShoeGeo, shoeMat);
      lShoe.position.set(0, -0.62, 0.04);
      const lSole = new THREE.Mesh(sharedSoleGeo, soleMat);
      lSole.position.set(0, -0.67, 0.04);
      leftLeg.add(lLegMesh, lShoe, lSole);
      group.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.11, 0.84, 0);
      const rLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      rLegMesh.position.y = -0.3;
      const rShoe = new THREE.Mesh(sharedShoeGeo, shoeMat);
      rShoe.position.set(0, -0.62, 0.04);
      const rSole = new THREE.Mesh(sharedSoleGeo, soleMat);
      rSole.position.set(0, -0.67, 0.04);
      rightLeg.add(rLegMesh, rShoe, rSole);
      group.add(rightLeg);

      // Dedicated Beachfront Boardwalk joggers (indices 2, 7, 13, 19, 25, 31) + City/Suburb/Market strollers!
      const isBoardwalkJogger = i % 6 === 2;
      const walkAxis: 'x' | 'z' = isBoardwalkJogger ? 'z' : i % 3 === 0 ? 'x' : 'z';
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneCoord = isBoardwalkJogger
        ? 114.5 + ((i % 3) - 1) * 0.75
        : walkAxis === 'z'
        ? SIDEWALK_NS_XS[i % SIDEWALK_NS_XS.length] + ((i % 3) - 1) * 0.45
        : SIDEWALK_EW_ZS[i % SIDEWALK_EW_ZS.length] + ((i % 3) - 1) * 0.45;
      const sxRaw = walkAxis === 'z' ? laneCoord : -145 + ((i * 29) % 245);
      const szRaw = walkAxis === 'z' ? -170 + ((i * 31) % 340) : laneCoord;
      let sx = sxRaw;
      let sz = szRaw;
      const rSpawn = Math.hypot(sx, sz);
      if (rSpawn < VICTORY_ROUNDABOUT.outerRadius + 1.2) {
        const inv = 1 / Math.max(0.01, rSpawn);
        sx = sx * inv * (VICTORY_ROUNDABOUT.outerRadius + 1.5);
        sz = sz * inv * (VICTORY_ROUNDABOUT.outerRadius + 1.5);
      }
      const heading =
        walkAxis === 'z' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      group.position.set(sx, groundHeightAt(sx, sz), sz);
      group.rotation.y = heading;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      scene.add(group);

      const procParts = [torso, head, face, hair, leftArm, rightArm, leftLeg, rightLeg, ...extraParts];
      const pedEntry: NpcPedestrian = {
        group,
        procParts,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        phoneProp,
        umbrellaGroup,
        routine: createInitialNpcRoutine(i, isBoardwalkJogger),
        x: sx,
        z: sz,
        heading,
        walkAxis,
        dir,
        laneCoord,
        speed: isBoardwalkJogger ? 1.85 : 1.55 + (i % 4) * 0.35,
        phase: i * 1.1,
        turnCooldown: 4 + (i % 6),
        staggerTimer: 0,
        panicTimer: 0,
        knockVx: 0,
        knockVz: 0,
        hp: 60,
        knockedOutTimer: 0,
      };
      this.peds.push(pedEntry);
    }
  }

  private computeStreetTarget(fromX: number, fromZ: number, toX: number, toZ: number): [number, number] {
    const dist = Math.hypot(toX - fromX, toZ - fromZ);
    if (dist <= 22) return [toX, toZ];

    let nearRx: number = GROUND_NS_ROADS[0];
    let bestRxDiff = Infinity;
    for (const rx of GROUND_NS_ROADS) {
      const d = Math.abs(fromX - rx);
      if (d < bestRxDiff) {
        bestRxDiff = d;
        nearRx = rx;
      }
    }

    let nearRz: number = GROUND_EW_ROADS[0];
    let bestRzDiff = Infinity;
    for (const rz of GROUND_EW_ROADS) {
      const d = Math.abs(fromZ - rz);
      if (d < bestRzDiff) {
        bestRzDiff = d;
        nearRz = rz;
      }
    }

    if (Math.abs(fromX - nearRx) <= 5.5 && Math.abs(toZ - fromZ) > 12) {
      return [nearRx, toZ];
    }
    if (Math.abs(fromZ - nearRz) <= 5.5 && Math.abs(toX - fromX) > 12) {
      return [toX, nearRz];
    }
    return [nearRx, nearRz];
  }

  private spawnPoliceChopper(scene: THREE.Scene, tracker: ResourceTracker) {
    const g = new THREE.Group();
    const hullMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.45, roughness: 0.35 })
    );
    const stripeMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.2, roughness: 0.45 })
    );
    const glassMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, metalness: 0.1, roughness: 0.08, transmission: 0.35, opacity: 0.82, transparent: true })
    );
    const metalMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 })
    );

    const fuselage = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.75, 1.35, 3.6)), hullMat);
    fuselage.position.set(0, 0.25, 0);
    const bellyStripe = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.8, 0.24, 3.55)), stripeMat);
    bellyStripe.position.set(0, -0.15, 0);
    const nose = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.5, 1.0, 1.25)), glassMat);
    nose.position.set(0, 0.22, 2.05);
    nose.rotation.x = 0.24;

    const tailBoom = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.46, 3.9)), hullMat);
    tailBoom.position.set(0, 0.42, -3.5);
    const tailFin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 1.25, 0.72)), stripeMat);
    tailFin.position.set(0, 0.92, -5.25);
    tailFin.rotation.x = -0.25;

    for (const sx of [-0.72, 0.72]) {
      const skid = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8)), metalMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, -0.82, 0.1);
      g.add(skid);
      for (const sz of [-0.85, 0.95]) {
        const strut = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.68, 6)), metalMat);
        strut.position.set(sx * 0.86, -0.5, sz);
        strut.rotation.z = sx > 0 ? -0.32 : 0.32;
        g.add(strut);
      }
    }

    const mast = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.55, 10)), metalMat);
    mast.position.set(0, 1.15, 0.15);
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.42, 0.15);
    const blade1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.8, 0.04, 0.24)), metalMat);
    const blade2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.04, 8.8)), metalMat);
    mainRotor.add(blade1, blade2);

    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.16, 0.68, -5.35);
    const tBlade1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.04, 1.45, 0.14)), stripeMat);
    const tBlade2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.04, 0.14, 1.45)), stripeMat);
    tailRotor.add(tBlade1, tBlade2);

    const redMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.0 }));
    const blueMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 3.0 }));
    const redBeacon = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.14, 8, 8)), redMat);
    redBeacon.position.set(-0.45, 0.96, 0.8);
    const blueBeacon = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.14, 8, 8)), blueMat);
    blueBeacon.position.set(0.45, 0.96, 0.8);

    const beamGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.28, 4.4, 34, 16, 1, true));
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 17);
    const beamMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    const searchlight = new THREE.Mesh(beamGeo, beamMat);
    searchlight.position.set(0, -0.45, 1.35);

    g.add(fuselage, bellyStripe, nose, tailBoom, tailFin, mast, mainRotor, tailRotor, redBeacon, blueBeacon, searchlight);
    g.position.set(this.chopperX, 32, this.chopperZ);
    g.visible = false;
    scene.add(g);

    this.chopperGroup = g;
    this.chopperMainRotor = mainRotor;
    this.chopperTailRotor = tailRotor;
    this.chopperSearchlight = searchlight;
    this.chopperRedBeacon = redBeacon;
    this.chopperBlueBeacon = blueBeacon;
  }

  private spawnFootPoliceOfficers(scene: THREE.Scene, tracker: ResourceTracker) {
    // Authentic Uniformed Royal Thai Police Officers (soldier.glb + articulated procedural fallback)
    const khakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c6343, roughness: 0.72 }));
    const darkKhakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b27, roughness: 0.78 }));
    const skinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.58 }));
    const faceMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture('#d4a373'), roughness: 0.52 })
    );
    const badgeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
    const capMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
    const batonMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    const policeNavyUniformMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.18 })
    );
    const policeVisorMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x090d16, roughness: 0.15, metalness: 0.65, clearcoat: 1.0 })
    );

    const spots: Array<[number, number]> = [
      [-14, -20],
      [14, 38],
      [-56, -15],
      [58, 16],
    ];

    for (let i = 0; i < spots.length; i++) {
      const [ox, oz] = spots[i];
      const group = new THREE.Group();

      const torso = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.28)), khakiMat);
      torso.position.y = 1.15;
      const badge = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.04)), badgeMat);
      badge.position.set(0.12, 1.28, 0.15);
      const belt = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.08, 0.3)), batonMat);
      belt.position.y = 0.86;
      const head = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.16, 12, 10)), skinMat);
      head.scale.set(0.95, 1.0, 0.9);
      head.position.y = 1.62;
      const face = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.18, 0.18)), faceMat);
      face.position.set(0, 1.615, 0.152);
      const offNose = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.026, 0.044, 0.026)), skinMat);
      offNose.position.set(0, 1.605, 0.162);
      const cap = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.185, 0.165, 0.11, 12)), capMat);
      cap.position.set(0, 1.77, 0);
      const visor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.25, 0.03, 0.14)), capMat);
      visor.position.set(0, 1.72, 0.145);
      group.add(torso, badge, belt, head, face, offNose, cap, visor);

      const armGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.065, 0.054, 0.46, 8));
      const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09, 0.075, 0.58, 8));

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.29, 1.37, 0);
      const la = new THREE.Mesh(armGeo, khakiMat);
      la.position.y = -0.22;
      leftArm.add(la);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.29, 1.37, 0);
      const ra = new THREE.Mesh(armGeo, khakiMat);
      ra.position.y = -0.22;
      const baton = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.44, 6)), batonMat);
      baton.rotation.x = Math.PI / 2;
      baton.position.set(0, -0.44, 0.18);
      rightArm.add(ra, baton);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.115, 0.82, 0);
      const ll = new THREE.Mesh(legGeo, darkKhakiMat);
      ll.position.y = -0.32;
      leftLeg.add(ll);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.115, 0.82, 0);
      const rl = new THREE.Mesh(legGeo, darkKhakiMat);
      rl.position.y = -0.32;
      rightLeg.add(rl);

      // Floating 3D HP bar above officer's head (visible when damaged)
      const hpBgMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide }));
      const hpFillMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
      const hpBarBg = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.76, 0.11)), hpBgMat);
      hpBarBg.position.set(0, 2.15, 0);
      hpBarBg.visible = false;
      const hpBarFill = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.7, 0.075)), hpFillMat);
      hpBarFill.position.set(0, 0, 0.01);
      hpBarFill.visible = false;
      hpBarBg.add(hpBarFill);

      group.add(leftArm, rightArm, leftLeg, rightLeg, hpBarBg);
      group.position.set(ox, groundHeightAt(ox, oz), oz);
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && child !== hpBarBg && child !== hpBarFill) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      scene.add(group);

      const procParts: THREE.Object3D[] = [
        torso,
        badge,
        belt,
        head,
        face,
        cap,
        visor,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
      ];
      const officerEntry: PoliceOfficer = {
        group,
        procParts,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        hpBarBg,
        hpBarFill,
        x: ox,
        z: oz,
        homeX: ox,
        homeZ: oz,
        heading: 0,
        phase: i * 1.4,
        tackleCooldown: 0,
        hp: 100,
        maxHp: 100,
        staggerTimer: 0,
        knockedOutTimer: 0,
        knockVx: 0,
        knockVz: 0,
      };
      this.officers.push(officerEntry);

      // Attach rigged Soldier GLB on uniformed tactical police officers
      void assetLibrary.cloneModel('soldier', true).then((loaded) => {
        if (!loaded) return;
        loaded.root.rotation.y = Math.PI;
        const wrapper = normalizeGltfRoot(loaded.root, 1.78, 'height');
        wrapper.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            const n = (m.name || '').toLowerCase();
            if (n.includes('visor')) {
              m.material = policeVisorMat;
            } else if (!Array.isArray(m.material) && m.material) {
              const cloned = m.material.clone() as THREE.MeshStandardMaterial;
              if (cloned.color) cloned.color.lerp(policeNavyUniformMat.color, 0.55);
              tracker.trackMat(cloned);
              m.material = cloned;
            }
          }
        });
        const mixer = new THREE.AnimationMixer(loaded.root);
        const findClip = (names: string[]) =>
          loaded.animations.find((c) => names.some((k) => c.name.toLowerCase().includes(k)));
        const idleClip = findClip(['idle']) ?? loaded.animations[0];
        const walkClip = findClip(['walk']) ?? idleClip;
        const runClip = findClip(['run']) ?? walkClip;
        if (idleClip) officerEntry.idleAction = mixer.clipAction(idleClip);
        if (walkClip) officerEntry.walkAction = mixer.clipAction(walkClip);
        if (runClip) officerEntry.runAction = mixer.clipAction(runClip);
        officerEntry.walkAction?.play();
        officerEntry.currentClip = 'walk';
        officerEntry.mixer = mixer;
        procParts.forEach((p) => {
          p.visible = false;
        });
        group.add(wrapper);
      });
    }
  }

  private wrapGlbWheelsCanonical(
    wrapper: THREE.Group,
    wheelRoots: THREE.Object3D[],
    isFrontMask: boolean[],
    straightenRad: number,
    caliperNameSubstr: string
  ): THREE.Object3D[] {
    const spinPivots: THREE.Object3D[] = [];
    wrapper.updateMatrixWorld(true);
    const invWrapperMat = wrapper.matrixWorld.clone().invert();

    wheelRoots.forEach((wNode, idx) => {
      const tireChildren: THREE.Object3D[] = [];
      const caliperChildren: THREE.Object3D[] = [];
      wNode.children.forEach((ch) => {
        if ((ch.name || '').toLowerCase().includes(caliperNameSubstr)) {
          caliperChildren.push(ch);
        } else {
          tireChildren.push(ch);
        }
      });
      if (tireChildren.length === 0) {
        tireChildren.push(wNode);
      }

      const wBox = new THREE.Box3();
      tireChildren.forEach((tc) => wBox.expandByObject(tc));
      if (wBox.isEmpty()) return;
      const worldCenter = wBox.getCenter(new THREE.Vector3());
      const localCenter = worldCenter.clone().applyMatrix4(invWrapperMat);

      const steerPivot = new THREE.Group();
      steerPivot.position.copy(localCenter);
      wrapper.add(steerPivot);
      const caliperHolder = new THREE.Group();
      const spinPivot = new THREE.Group();
      steerPivot.add(caliperHolder, spinPivot);
      wrapper.updateMatrixWorld(true);

      if (isFrontMask[idx] && straightenRad !== 0) {
        const straightenGroup = new THREE.Group();
        spinPivot.add(straightenGroup);
        wrapper.updateMatrixWorld(true);
        caliperChildren.forEach((cc) => straightenGroup.attach(cc));
        tireChildren.forEach((tc) => straightenGroup.attach(tc));
        straightenGroup.rotation.y = straightenRad;
        wrapper.updateMatrixWorld(true);
        caliperChildren.forEach((cc) => caliperHolder.attach(cc));
      } else {
        caliperChildren.forEach((cc) => caliperHolder.attach(cc));
        tireChildren.forEach((tc) => spinPivot.attach(tc));
      }
      spinPivots.push(spinPivot);
    });

    return spinPivots;
  }

  private spawnTrafficAndPolice(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl: boolean) {
    const sculptedBodyGeo = buildTrafficSculptGeo(tracker);
    const cabinGeo = tracker.trackGeo(new THREE.BoxGeometry(1.52, 0.46, 1.98));
    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 14));
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.26, 10));
    hubGeo.rotateZ(Math.PI / 2);

    const glassMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.08,
        metalness: 0.2,
        transparent: true,
        opacity: 0.36,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const driverSkinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.58 }));
    const driverHairMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 }));
    const driverJacketMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }));
    const policeShirtMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c6343, roughness: 0.65 }));
    const driverTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.18));
    const driverHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.12, 10, 8));
    const driverHairGeo = tracker.trackGeo(
      new THREE.SphereGeometry(0.126, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    const tireMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 }));
    const rimMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 }));
    const chromeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 }));
    const headLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7 }));
    const policeStripeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.3 }));
    const pushbarMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 }));
    const taxiSignMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.6 }));
    const busWhiteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    const darkTrimMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 }));
    const smokeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.38, 8, 6));
    const smokeMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.62, depthWrite: false })
    );
    const sparkGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.45, 0));
    const sparkMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));

    const headGeo = tracker.trackGeo(new THREE.BoxGeometry(1.42, 0.12, 0.08));
    const sirenGeo = tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.13, 0.26));

    // Thailand Left-Hand Traffic Lanes strictly on paved asphalt roads!
    const lanes: Array<{ axis: 'x' | 'z'; fixed: number; dir: 1 | -1 }> = [
      { axis: 'z', fixed: getLhtLaneCoord('z', 0, 1), dir: 1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', 0, -1), dir: -1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', 70, 1), dir: 1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', 70, -1), dir: -1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', -70, 1), dir: 1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', -70, -1), dir: -1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', 102, 1), dir: 1 },
      { axis: 'z', fixed: getLhtLaneCoord('z', 102, -1), dir: -1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', 0, 1), dir: 1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', 0, -1), dir: -1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', 70, 1), dir: 1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', 70, -1), dir: -1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', -70, 1), dir: 1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', -70, -1), dir: -1 },
      { axis: 'x', fixed: getLhtLaneCoord('x', 140, -1), dir: -1 },
    ];

    const addWheelSet = (
      chassis: THREE.Group,
      coords: ReadonlyArray<readonly [number, number]>,
      scale = 1,
      procShellParts: THREE.Object3D[],
      procWheels: THREE.Object3D[],
      trackAsShell: boolean
    ) => {
      for (const [wx, wz] of coords) {
        const wGrp = new THREE.Group();
        wGrp.position.set(wx, 0.36 * scale, wz);
        const w = new THREE.Mesh(wheelGeo, tireMat);
        const hub = new THREE.Mesh(hubGeo, rimMat);
        wGrp.scale.setScalar(scale);
        wGrp.add(w, hub);
        chassis.add(wGrp);
        procWheels.push(wGrp);
        if (trackAsShell) procShellParts.push(wGrp);
      }
    };

    for (let i = 0; i < 22; i++) {
      const isPolice = i % 5 === 4;
      const kind: TrafficKind = isPolice
        ? 'police'
        : i === 5 || i === 16 || i === 20
        ? 'supercar'
        : i === 0 || i === 6 || i === 12
        ? 'taxi'
        : i === 1 || i === 11
        ? 'tuk_tuk'
        : i === 2 || i === 13
        ? 'bus'
        : i === 3 || i === 15
        ? 'pickup'
        : 'sedan';

      const lane = lanes[i % lanes.length];
      const color = isPolice
        ? 0xf8fafc
        : kind === 'taxi'
        ? i % 2 === 0
          ? 0xec4899
          : 0x10b981
        : kind === 'tuk_tuk'
        ? 0x1d4ed8
        : kind === 'bus'
        ? 0xea580c
        : kind === 'pickup'
        ? 0x334155
        : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];

      const group = new THREE.Group();
      const chassis = new THREE.Group();
      group.add(chassis);
      const procShellParts: THREE.Object3D[] = [];
      const procWheels: THREE.Object3D[] = [];

      const bodyMat = tracker.trackMat(
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: kind === 'bus' ? 0.38 : 0.22,
          metalness: kind === 'bus' ? 0.3 : 0.58,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
        })
      );
      const tailLightMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.2 })
      );
      const hazardMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
      );

      if (kind === 'tuk_tuk') {
        // Iconic 3-wheel Bangkok Open-Air Tuk-Tuk
        const frontCowl = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.95, 0.72, 0.95)), bodyMat);
        frontCowl.position.set(0, 0.62, 0.92);
        const windshield = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.92, 0.56, 0.08)), glassMat);
        windshield.position.set(0, 1.24, 1.22);
        windshield.rotation.x = -0.22;
        const handlebar = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6)), chromeMat);
        handlebar.rotation.z = Math.PI / 2;
        handlebar.position.set(0, 1.05, 0.72);
        const bed = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.38, 0.52, 1.48)), darkTrimMat);
        bed.position.set(0, 0.56, -0.35);
        const yellowRoofMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
        const roof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.42, 0.12, 1.95)), yellowRoofMat);
        roof.position.set(0, 1.72, -0.18);
        for (const [px, pz] of [
          [-0.64, -1.05],
          [0.64, -1.05],
          [-0.45, 0.78],
          [0.45, 0.78],
        ]) {
          const post = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6)), chromeMat);
          post.position.set(px, 1.24, pz);
          chassis.add(post);
        }
        const hl = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10)), headLightMat);
        hl.rotation.x = Math.PI / 2;
        hl.position.set(0, 0.72, 1.42);
        const tl = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1, 0.1, 0.06)), tailLightMat);
        tl.position.set(0, 0.58, -1.1);
        chassis.add(frontCowl, windshield, handlebar, bed, roof, hl, tl);
        addWheelSet(
          chassis,
          [
            [0, 1.05],
            [-0.68, -0.78],
            [0.68, -0.78],
          ],
          0.78,
          procShellParts,
          procWheels,
          false
        );
      } else if (kind === 'bus') {
        // Bangkok Euro-II Orange/Cream Transit Bus
        const lowerHull = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.38, 0.92, 6.45)), bodyMat);
        lowerHull.position.set(0, 0.78, 0);
        const upperHull = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.34, 1.28, 6.38)), busWhiteMat);
        upperHull.position.set(0, 1.86, 0);
        const busGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.38, 0.78, 5.9)), glassMat);
        busGlass.position.set(0, 1.9, 0.15);
        const acPod = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.3, 0.24, 2.2)), darkTrimMat);
        acPod.position.set(0, 2.6, -0.3);
        const hl = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.9, 0.18, 0.08)), headLightMat);
        hl.position.set(0, 0.58, 3.24);
        const tl = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.9, 0.18, 0.08)), tailLightMat);
        tl.position.set(0, 0.68, -3.24);
        chassis.add(lowerHull, upperHull, busGlass, acPod, hl, tl);
        addWheelSet(
          chassis,
          [
            [-1.12, 1.95],
            [1.12, 1.95],
            [-1.12, -1.85],
            [1.12, -1.85],
          ],
          1.22,
          procShellParts,
          procWheels,
          false
        );
      } else if (kind === 'pickup') {
        // 4-Door Thai Pickup Truck with open rear cargo bed & rollbar
        const frontChassis = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.88, 0.64, 2.45)), bodyMat);
        frontChassis.position.set(0, 0.68, 0.92);
        const cab = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.72, 0.68, 1.52)), glassMat);
        cab.position.set(0, 1.32, 0.42);
        const cabRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.66, 0.09, 1.38)), bodyMat);
        cabRoof.position.set(0, 1.68, 0.4);
        const bedFloor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.78, 0.22, 1.85)), darkTrimMat);
        bedFloor.position.set(0, 0.52, -1.18);
        const bedWallL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 0.48, 1.88)), bodyMat);
        bedWallL.position.set(-0.84, 0.86, -1.18);
        const bedWallR = bedWallL.clone();
        bedWallR.position.x = 0.84;
        const tailgate = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.82, 0.5, 0.14)), bodyMat);
        tailgate.position.set(0, 0.86, -2.06);
        const rollbar = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.68, 0.55, 0.1)), chromeMat);
        rollbar.position.set(0, 1.35, -0.35);
        const grille = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.15, 0.34, 0.08)), chromeMat);
        grille.position.set(0, 0.68, 2.16);
        const hl = new THREE.Mesh(headGeo, headLightMat);
        hl.position.set(0, 0.68, 2.15);
        const tl = new THREE.Mesh(headGeo, tailLightMat);
        tl.position.set(0, 0.72, -2.14);
        chassis.add(frontChassis, cab, cabRoof, bedFloor, bedWallL, bedWallR, tailgate, rollbar, grille, hl, tl);
        addWheelSet(
          chassis,
          [
            [-0.95, 1.38],
            [0.95, 1.38],
            [-0.95, -1.32],
            [0.95, -1.32],
          ],
          1.1,
          procShellParts,
          procWheels,
          false
        );
      } else {
        // Sculpted Sedan / Taxi (Green-Yellow roof!) / Police Cruiser / Supercar fallback
        const canSwapGlb = kind === 'supercar' || ((kind === 'sedan' || kind === 'police') && i % 2 === 0);
        const body = new THREE.Mesh(sculptedBodyGeo, bodyMat);
        chassis.add(body);
        if (canSwapGlb) procShellParts.push(body);

        const cabin = new THREE.Mesh(cabinGeo, glassMat);
        cabin.position.set(0, 1.0, -0.1);
        chassis.add(cabin);
        if (canSwapGlb) procShellParts.push(cabin);

        const bumperF = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.82, 0.14, 0.16)), darkTrimMat);
        bumperF.position.set(0, 0.34, 2.12);
        const bumperR = bumperF.clone();
        bumperR.position.z = -2.08;
        chassis.add(bumperF, bumperR);
        if (canSwapGlb) procShellParts.push(bumperF, bumperR);

        if (kind === 'taxi') {
          const yellowHood = new THREE.Mesh(
            tracker.trackGeo(new THREE.BoxGeometry(1.56, 0.08, 1.48)),
            tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 }))
          );
          yellowHood.position.set(0, 1.24, -0.1);
          const taxiSign = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.15, 0.22)), taxiSignMat);
          taxiSign.position.set(0, 1.35, -0.05);
          chassis.add(yellowHood, taxiSign);
        }

        const hl = new THREE.Mesh(headGeo, headLightMat);
        hl.position.set(0, 0.56, 2.12);
        const tl = new THREE.Mesh(headGeo, tailLightMat);
        tl.position.set(0, 0.56, -2.08);
        chassis.add(hl, tl);
        if (canSwapGlb) procShellParts.push(hl, tl);

        addWheelSet(
          chassis,
          [
            [-0.92, 1.25],
            [0.92, 1.25],
            [-0.92, -1.25],
            [0.92, -1.25],
          ],
          1.0,
          procShellParts,
          procWheels,
          canSwapGlb
        );
      }

      for (const sx of [-0.78, 0.78]) {
        const hz = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.1)), hazardMat);
        hz.position.set(sx, 0.58, kind === 'bus' ? -3.22 : -2.1);
        chassis.add(hz);
      }

      // Visible NPC Driver inside every traffic vehicle (never ghost-driven!)
      const npcDriver = new THREE.Group();
      const dShirt = isPolice ? policeShirtMat : driverJacketMat;
      const dBody = new THREE.Mesh(driverTorsoGeo, dShirt);
      const dHead = new THREE.Mesh(driverHeadGeo, driverSkinMat);
      dHead.position.y = 0.28;
      const dHair = new THREE.Mesh(driverHairGeo, driverHairMat);
      dHair.position.y = 0.3;
      npcDriver.add(dBody, dHead, dHair);
      if (kind === 'tuk_tuk') {
        npcDriver.position.set(0, 0.86, 0.32);
      } else if (kind === 'bus') {
        npcDriver.position.set(-0.62, 1.56, 2.38);
      } else if (kind === 'pickup') {
        npcDriver.position.set(-0.36, 1.12, 0.42);
      } else {
        npcDriver.position.set(-0.34, 0.84, -0.18);
      }
      chassis.add(npcDriver);

      let sirenRed: THREE.Mesh | undefined;
      let sirenBlue: THREE.Mesh | undefined;
      let swatApcKit: THREE.Group | undefined;
      if (isPolice) {
        const stripe = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.94, 0.16, 3.65)), policeStripeMat);
        stripe.position.set(0, 0.62, 0);
        const pushbar = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.5, 0.36, 0.16)), pushbarMat);
        pushbar.position.set(0, 0.48, 2.22);
        chassis.add(stripe, pushbar);
        procShellParts.push(stripe, pushbar);

        const rMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.4 }));
        const bMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.4 }));
        sirenRed = new THREE.Mesh(sirenGeo, rMat);
        sirenRed.position.set(-0.27, 1.38, -0.1);
        sirenBlue = new THREE.Mesh(sirenGeo, bMat);
        sirenBlue.position.set(0.27, 1.38, -0.1);
        chassis.add(sirenRed, sirenBlue);

        // Tactical SWAT Armored Personnel Carrier (APC) kit activated automatically at Wanted Level 4-5!
        swatApcKit = new THREE.Group();
        const apcMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.58, metalness: 0.65 })
        );
        const apcTrimMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 })
        );
        const apcHull = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.38, 1.38, 5.25)), apcMat);
        apcHull.position.set(0, 1.12, -0.05);
        const apcNose = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.26, 0.92, 1.05)), apcTrimMat);
        apcNose.position.set(0, 0.88, 2.55);
        apcNose.rotation.x = 0.24;
        const apcRam = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.48, 0.55, 0.32)), apcTrimMat);
        apcRam.position.set(0, 0.56, 3.05);
        const apcTurret = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.55, 0.68, 0.42, 8)), apcTrimMat);
        apcTurret.position.set(0, 1.96, -0.2);
        const apcVisor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.9, 0.24, 0.12)), glassMat);
        apcVisor.position.set(0, 1.48, 2.58);
        swatApcKit.add(apcHull, apcNose, apcRam, apcTurret, apcVisor);
        swatApcKit.visible = false;
        chassis.add(swatApcKit);
      }

      const smokePuffs: THREE.Mesh[] = [];
      for (let s = 0; s < 2; s++) {
        const puff = new THREE.Mesh(smokeGeo, smokeMat);
        puff.position.set((s - 0.5) * 0.35, 1.05, 1.35);
        puff.visible = false;
        chassis.add(puff);
        smokePuffs.push(puff);
      }
      const sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
      sparkMesh.position.set(0, 0.85, 1.75);
      sparkMesh.visible = false;
      chassis.add(sparkMesh);

      // Keep spawn coordinates strictly within valid paved roads (never touching monument core or ocean!)
      let span = lane.axis === 'x' ? -205 + ((i * 37) % 295) : -200 + ((i * 43) % 395);
      if (Math.abs(lane.fixed) < 15 && Math.abs(span) < 18) {
        span = span >= 0 ? 28 : -28;
      }
      const x = lane.axis === 'x' ? span : lane.fixed;
      const z = lane.axis === 'z' ? span : lane.fixed;
      const heading =
        lane.axis === 'z'
          ? lane.dir > 0
            ? 0
            : Math.PI
          : lane.dir > 0
          ? Math.PI / 2
          : -Math.PI / 2;

      group.position.set(x, groundHeightAt(x, z, 0), z);
      group.rotation.y = heading;
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      scene.add(group);

      let roadblockCones: THREE.Group | undefined;
      if (isPolice) {
        roadblockCones = new THREE.Group();
        const coneGeo = tracker.trackGeo(new THREE.ConeGeometry(0.28, 0.72, 8));
        const coneMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.75, roughness: 0.45 })
        );
        for (const cx of [-2.4, -1.6, 1.6, 2.4]) {
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.position.set(cx, 0.36, 2.9);
          roadblockCones.add(cone);
        }
        roadblockCones.visible = false;
        group.add(roadblockCones);
      }

      const carEntry: TrafficCar = {
        kind,
        group,
        chassis,
        procShellParts,
        procWheels,
        glbWheels: [],
        isPolice,
        colorHex: '#' + color.toString(16).padStart(6, '0'),
        sirenRed,
        sirenBlue,
        swatApcKit,
        tailLightMat,
        hazardMat,
        smokePuffs,
        sparkMesh,
        x,
        z,
        heading,
        baseSpeed: isPolice
          ? 16.5
          : kind === 'bus'
          ? 8.8
          : kind === 'tuk_tuk'
          ? 9.6
          : kind === 'supercar'
          ? 15.8
          : 11.2 + (i % 4) * 1.4,
        currentSpeed: 10,
        axis: lane.axis,
        dir: lane.dir,
        laneFixed: lane.fixed,
        turnCooldown: 8 + (i % 6) * 2,
        ramCooldown: 0,
        crashedTimer: 0,
        sparkTimer: 0,
        crashTiltZ: 0,
        roundabout: {
          inRoundabout: false,
          angle: 0,
          radius: 17.5,
          targetExitAngle: 0,
          traveledRad: 0,
        },
        policeState: 'patrol',
        policeSearchTimer: 0,
        roadblockCones,
        knockVx: 0,
        knockVz: 0,
        knockYawVel: 0,
      };
      this.traffic.push(carEntry);

      if (kind === 'supercar' && (!isSoftwareGl || i < 6)) {
        void assetLibrary.cloneModel('ferrari', false).then((loaded) => {
          if (!loaded) return;
          const model = loaded.root;
          model.rotation.y = Math.PI;
          const wheelRoots: THREE.Object3D[] = [];
          const isFrontMask: boolean[] = [];
          const paintCol = new THREE.Color(color);
          model.traverse((child) => {
            const n = child.name || '';
            if (n === 'wheel_fl' || n === 'wheel_fr' || n === 'wheel_rl' || n === 'wheel_rr') {
              wheelRoots.push(child);
              isFrontMask.push(n === 'wheel_fl' || n === 'wheel_fr');
            }
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material;
              if (mat && !Array.isArray(mat)) {
                const mn = mat.name || '';
                if (mn.toLowerCase().includes('glass') || n.toLowerCase().includes('glass')) {
                  m.material = glassMat;
                } else if (mn === 'Body_Color' || mn === 'Paint 1 Carmine' || mn === 'Paint 2 Carmine') {
                  m.material = tracker.trackMat(
                    new THREE.MeshPhysicalMaterial({
                      color: paintCol,
                      metalness: 0.62,
                      roughness: 0.18,
                      clearcoat: 1.0,
                      clearcoatRoughness: 0.08,
                    })
                  );
                }
              }
            }
          });
          const wrapper = normalizeGltfRoot(model, 4.45, 'length');
          carEntry.glbWheels = this.wrapGlbWheelsCanonical(wrapper, wheelRoots, isFrontMask, 0, 'brake');
          procShellParts.forEach((p) => {
            p.visible = false;
          });
          npcDriver.position.set(0.32, 0.72, -0.05);
          chassis.add(wrapper);
        });
      } else if ((kind === 'sedan' || kind === 'police') && i % 2 === 0 && (!isSoftwareGl || i < 6)) {
        void assetLibrary.cloneModel('car_concept', false).then((loaded) => {
          if (!loaded) return;
          const model = loaded.root;
          const wheelRoots: THREE.Object3D[] = [];
          const isFrontMask: boolean[] = [];
          const paintCol = new THREE.Color(isPolice ? 0x0f172a : color);
          const doorWhite = new THREE.Color(0xf8fafc);

          model.traverse((child) => {
            const n = child.name || '';
            if (n === 'WheelFrontL' || n === 'WheelFrontR' || n === 'WheelRearL' || n === 'WheelRearR') {
              wheelRoots.push(child);
              isFrontMask.push(n === 'WheelFrontL' || n === 'WheelFrontR');
            }
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material;
              const mn = mat && !Array.isArray(mat) ? mat.name || '' : '';
              if (n.includes('Windshield') || n.includes('Window') || mn.toLowerCase().includes('glass')) {
                m.material = glassMat;
              } else if (
                n.startsWith('Body') &&
                !n.includes('Windshield') &&
                !n.includes('Window') &&
                !n.includes('Headlight') &&
                !n.includes('Taillight') &&
                !n.includes('Underside')
              ) {
                const useWhiteDoor = isPolice && (n.includes('Door') || n.includes('Roof'));
                m.material = tracker.trackMat(
                  new THREE.MeshPhysicalMaterial({
                    color: useWhiteDoor ? doorWhite : paintCol,
                    metalness: isPolice ? 0.48 : 0.58,
                    roughness: 0.22,
                    clearcoat: 1.0,
                    clearcoatRoughness: 0.08,
                  })
                );
              }
            }
          });
          const wrapper = normalizeGltfRoot(model, 4.45, 'length');
          carEntry.glbWheels = this.wrapGlbWheelsCanonical(
            wrapper,
            wheelRoots,
            isFrontMask,
            Math.PI / 6,
            'brakepad'
          );
          procShellParts.forEach((p) => {
            p.visible = false;
          });
          npcDriver.position.set(0.32, 0.82, -0.1);
          chassis.add(wrapper);
        });
      }
    }
  }

  private spawnEmsAmbulances(scene: THREE.Scene, tracker: ResourceTracker) {
    const whiteMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.18, clearcoat: 0.9 })
    );
    const redMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 }));
    const glassMat = tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.1,
        metalness: 0.25,
        transparent: true,
        opacity: 0.4,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const chromeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.2, metalness: 0.9 }));
    const bumperMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 }));
    const emsHeadMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.6 }));
    const emsTailMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.2 }));
    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.25, 14));
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.26, 10));
    rimGeo.rotateZ(Math.PI / 2);
    const wheelMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));

    const spots: Array<[number, number]> = [
      [12.5, 84],
      [12.5, 108],
    ];

    for (const [hx, hz] of spots) {
      const g = new THREE.Group();
      // Sculpted aerodynamic hood & main cab
      const hood = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.98, 0.72, 0.85)), whiteMat);
      hood.position.set(0, 0.66, 1.92);
      hood.rotation.x = 0.08;
      const cab = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.04, 1.38, 1.15)), whiteMat);
      cab.position.set(0, 0.98, 1.1);
      const wind = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.86, 0.62, 0.08)), glassMat);
      wind.position.set(0, 1.25, 1.68);
      wind.rotation.x = -0.22;
      const grille = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.25, 0.34, 0.08)), chromeMat);
      grille.position.set(0, 0.62, 2.35);
      const fBumper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.06, 0.22, 0.16)), bumperMat);
      fBumper.position.set(0, 0.32, 2.32);
      const rBumper = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.26, 0.22, 0.18)), chromeMat);
      rBumper.position.set(0, 0.34, -2.68);
      for (const sx of [-1.1, 1.1]) {
        const mirror = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 0.2, 0.14)), bumperMat);
        mirror.position.set(sx, 1.24, 1.48);
        g.add(mirror);
        const hLight = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.16, 0.08)), emsHeadMat);
        hLight.position.set(sx * 0.72, 0.66, 2.35);
        g.add(hLight);
        const tLight = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.22, 0.32, 0.08)), emsTailMat);
        tLight.position.set(sx * 0.85, 0.85, -2.66);
        g.add(tLight);
      }

      const box = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.22, 1.92, 3.15)), whiteMat);
      box.position.set(0, 1.14, -1.08);
      const stripe = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.26, 0.3, 3.18)), redMat);
      stripe.position.set(0, 0.88, -1.08);
      const sideBayGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.25, 0.42, 1.2)), glassMat);
      sideBayGlass.position.set(0, 1.56, -0.78);
      const cabSideGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.08, 0.52, 0.75)), glassMat);
      cabSideGlass.position.set(0, 1.28, 1.12);

      // Roof + both sides Red Cross livery
      const crossH = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1, 0.1, 0.34)), redMat);
      crossH.position.set(0, 2.13, -1.1);
      const crossV = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.34, 0.1, 1.1)), redMat);
      crossV.position.set(0, 2.13, -1.1);
      for (const sx of [-1.13, 1.13]) {
        const sH = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.04, 0.18, 0.58)), redMat);
        sH.position.set(sx, 1.52, -1.78);
        const sV = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.04, 0.58, 0.18)), redMat);
        sV.position.set(sx, 1.52, -1.78);
        g.add(sH, sV);
      }

      const sRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.25 }));
      const sBlueMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.25 }));
      const sirenRed = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.55, 0.2, 0.28)), sRedMat);
      sirenRed.position.set(-0.4, 2.18, 0.42);
      const sirenBlue = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.55, 0.2, 0.28)), sBlueMat);
      sirenBlue.position.set(0.4, 2.18, 0.42);

      const wheels: THREE.Mesh[] = [];
      for (const [wx, wz] of [
        [-0.98, 1.35],
        [0.98, 1.35],
        [-1.02, -1.55],
        [1.02, -1.55],
      ] as const) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        const hub = new THREE.Mesh(rimGeo, chromeMat);
        w.add(hub);
        w.position.set(wx, 0.37, wz);
        wheels.push(w);
        g.add(w);
      }

      g.add(
        hood,
        cab,
        wind,
        grille,
        fBumper,
        rBumper,
        box,
        stripe,
        sideBayGlass,
        cabSideGlass,
        crossH,
        crossV,
        sirenRed,
        sirenBlue
      );
      g.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.castShadow = true;
          ch.receiveShadow = true;
        }
      });
      g.position.set(hx, groundHeightAt(hx, hz, 0), hz);
      g.rotation.y = Math.PI;
      scene.add(g);

      this.ambulances.push({
        group: g,
        sirenRed,
        sirenBlue,
        wheels,
        x: hx,
        z: hz,
        homeX: hx,
        homeZ: hz,
        heading: Math.PI,
        state: 'idle',
        timer: 0,
        targetPedIdx: null,
      });
    }
  }

  private triggerPedPanicNear(cx: number, cz: number, radius = 16) {
    for (const p of this.peds) {
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < radius && d > 0.01) {
        p.panicTimer = 5.5;
        p.heading = Math.atan2(dx, dz);
      }
    }
  }

  public checkPunchHit(playerX: number, playerZ: number, playerHeading: number): PunchHitResult {
    const fwdX = Math.sin(playerHeading);
    const fwdZ = Math.cos(playerHeading);
    let hit = false;
    let hitPolice = false;
    let knockedOut = false;
    let remainingHp = 0;

    // 1. Check On-Foot Police Officers first (3 punches = KO!)
    for (const off of this.officers) {
      if (off.knockedOutTimer > 0) continue;
      const dx = off.x - playerX;
      const dz = off.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.85 && dist > 0.01) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.15) {
          off.hp = Math.max(0, off.hp - 34);
          off.staggerTimer = 0.65;
          off.knockVx = fwdX * 7.2;
          off.knockVz = fwdZ * 7.2;
          off.hpBarBg.visible = true;
          off.hpBarFill.visible = off.hp > 0;
          const frac = Math.max(0.001, off.hp / off.maxHp);
          off.hpBarFill.scale.x = frac;
          off.hpBarFill.position.x = -(1 - frac) * 0.35;
          hit = true;
          hitPolice = true;
          remainingHp = off.hp;
          if (off.hp <= 0) {
            off.knockedOutTimer = 18;
            off.hpBarBg.visible = false;
            off.hpBarFill.visible = false;
            knockedOut = true;
          }
          break;
        }
      }
    }

    // 2. Check Sidewalk Pedestrians
    if (!hit) {
      for (let i = 0; i < this.activePedCap; i++) {
        const p = this.peds[i];
        if (p.knockedOutTimer > 0) continue;
        const dx = p.x - playerX;
        const dz = p.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist <= 2.6 && dist > 0.01) {
          const dot = (dx * fwdX + dz * fwdZ) / dist;
          if (dot > 0.2) {
            p.hp = Math.max(0, p.hp - 30);
            p.staggerTimer = 1.2;
            p.knockVx = fwdX * 6.8;
            p.knockVz = fwdZ * 6.8;
            hit = true;
            remainingHp = p.hp;
            if (p.hp <= 0) {
              p.knockedOutTimer = 14;
              knockedOut = true;
            }
            break;
          }
        }
      }
    }

    if (hit) {
      this.triggerPedPanicNear(playerX, playerZ, 18);
    }
    return { hit, hitPolice, knockedOut, remainingHp };
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    inVehicle: boolean,
    wantedLevel: number,
    buildingColliders: readonly CityBoxCollider[] = [],
    cameraPos?: THREE.Vector3,
    hourOfDay = 12,
    playerHeading = 0,
    activeWeather: WeatherType = 'sunny'
  ): CityStepEvents {
    let hitTraffic = false;
    let hitPolice = false;
    let impactDamage = 0;
    let policeRamDamage = 0;
    let nearestPoliceDist = 999;
    let policeEvaded = false;
    let hitPedestrian: CityStepEvents['hitPedestrian'] = null;
    let trafficImpact: CityStepEvents['trafficImpact'] = undefined;

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;

    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;
    const isRainyWeather =
      activeWeather === 'rain' || activeWeather === 'thunderstorm' || activeWeather === 'hail';

    // 1. Update Sidewalk Pedestrians (distance-culled animations + EMS rescue waiting)
    for (let i = 0; i < this.activePedCap; i++) {
      const p = this.peds[i];
      if (p.knockedOutTimer > 0) {
        p.umbrellaGroup.visible = false;
        if (!p.awaitingEms) {
          p.knockedOutTimer = Math.max(0, p.knockedOutTimer - dt);
        }
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        p.knockVx *= Math.max(0, 1 - dt * 6);
        p.knockVz *= Math.max(0, 1 - dt * 6);
        p.group.rotation.x = THREE.MathUtils.lerp(p.group.rotation.x, -Math.PI / 2, Math.min(1, dt * 10));
        p.group.position.set(p.x, groundHeightAt(p.x, p.z, p.group.position.y) + 0.18, p.z);
        p.group.rotation.y = p.heading;
        if (!p.awaitingEms && p.knockedOutTimer <= 0) {
          p.hp = 60;
          p.group.rotation.x = 0;
        }
        continue;
      }

      p.group.rotation.x = THREE.MathUtils.lerp(p.group.rotation.x, 0, Math.min(1, dt * 10));
      if (p.staggerTimer > 0) {
        p.umbrellaGroup.visible = false;
        p.staggerTimer = Math.max(0, p.staggerTimer - dt);
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        p.knockVx *= Math.max(0, 1 - dt * 5);
        p.knockVz *= Math.max(0, 1 - dt * 5);
        p.leftArm.rotation.x = -0.9;
        p.rightArm.rotation.x = -0.9;
        p.phoneProp.visible = false;
      } else {
        if (p.panicTimer > 0) p.panicTimer = Math.max(0, p.panicTimer - dt);

        // Daily Routine State Machine (market browsing, cafe chatting, phone check, bus wait, beach jog!)
        const routineStep = stepNpcRoutine(p.routine, dt, {
          x: p.x,
          z: p.z,
          isPanicking: p.panicTimer > 0,
          hourOfDay,
          anchors: this.routineAnchors,
        });
        p.routine = routineStep.nextState;

        const stepSpeed = p.speed * routineStep.speedMult;

        // Crosswalk signal check: wait calmly on curb when approaching red road crossing (unless panicking)
        const signalState = getTrafficSignalState(nowSec);
        let waitForCrosswalk = routineStep.pauseMovement;
        if (p.panicTimer <= 0 && !waitForCrosswalk) {
          if (p.walkAxis === 'z') {
            for (const rz of GROUND_EW_ROADS) {
              const distToEdge = (rz - p.dir * 10.5 - p.z) * p.dir;
              if (distToEdge > 0 && distToEdge < 1.8 && !signalState.pedCrossEw) {
                waitForCrosswalk = true;
                break;
              }
            }
          } else {
            for (const rx of GROUND_NS_ROADS) {
              const distToEdge = (rx - p.dir * 10.5 - p.x) * p.dir;
              if (distToEdge > 0 && distToEdge < 1.8 && !signalState.pedCrossNs) {
                waitForCrosswalk = true;
                break;
              }
            }
          }
        }

        if (!waitForCrosswalk) {
          const travelHeading =
            p.walkAxis === 'z' ? (p.dir > 0 ? 0 : Math.PI) : p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          p.heading = lerpAngle(p.heading, travelHeading, Math.min(1, dt * 8));
          p.x += Math.sin(p.heading) * stepSpeed * dt;
          p.z += Math.cos(p.heading) * stepSpeed * dt;
        } else if (routineStep.desiredHeading !== null) {
          p.heading = lerpAngle(p.heading, routineStep.desiredHeading, Math.min(1, dt * 6));
        }

        if (p.z > 245) {
          p.z = 245;
          p.dir = -1;
          p.heading = p.walkAxis === 'z' ? Math.PI : p.heading;
        } else if (p.z < -245) {
          p.z = -245;
          p.dir = 1;
          p.heading = p.walkAxis === 'z' ? 0 : p.heading;
        }
        if (p.x > 114) {
          p.x = 114;
          if (p.walkAxis === 'x') {
            p.dir = -1;
            p.heading = -Math.PI / 2;
          }
        } else if (p.x < -205) {
          p.x = -205;
          if (p.walkAxis === 'x') {
            p.dir = 1;
            p.heading = Math.PI / 2;
          }
        }

        // Route pedestrians cleanly around Victory Monument roundabout & static building AABBs
        const rPed = Math.hypot(p.x, p.z);
        if (rPed < VICTORY_ROUNDABOUT.outerRadius + 0.8 && rPed > 0.01) {
          const push = VICTORY_ROUNDABOUT.outerRadius + 1.0;
          p.x = (p.x / rPed) * push;
          p.z = (p.z / rPed) * push;
          p.dir = p.dir === 1 ? -1 : 1;
          p.turnCooldown = 2.0;
        }
        if (buildingColliders.length > 0) {
          const pedCol = resolveCircleBuildingCollisions(p.x, p.z, 0.4, buildingColliders);
          if (pedCol.collided) {
            p.x = pedCol.x;
            p.z = pedCol.z;
            p.dir = p.dir === 1 ? -1 : 1;
          }
        }

        if (p.panicTimer <= 0 && !p.routine.isBeachJogger && !routineStep.pauseMovement) {
          p.turnCooldown -= dt;
          if (p.turnCooldown <= 0) {
            if (p.walkAxis === 'z') {
              for (const swz of SIDEWALK_EW_ZS) {
                if (Math.abs(p.z - swz) < 1.2) {
                  p.walkAxis = 'x';
                  p.laneCoord = swz;
                  p.dir = p.x > 85 ? -1 : p.x < -170 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                  p.heading = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
                  p.turnCooldown = 7 + (i % 5);
                  break;
                }
              }
            } else {
              for (const swx of SIDEWALK_NS_XS) {
                if (Math.abs(p.x - swx) < 1.2) {
                  p.walkAxis = 'z';
                  p.laneCoord = swx;
                  p.dir = p.z > 200 ? -1 : p.z < -200 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                  p.heading = p.dir > 0 ? 0 : Math.PI;
                  p.turnCooldown = 7 + (i % 5);
                  break;
                }
              }
            }
          }
        }

        // Expressive Routine Procedural Limb Animations + Rain Umbrellas
        const act = p.routine.activity;
        p.phoneProp.visible = act === 'phone_check' || act === 'bus_wait';
        const holdingUmbrella = isRainyWeather && p.panicTimer <= 0;
        p.umbrellaGroup.visible = holdingUmbrella;

        if (waitForCrosswalk) {
          p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, 0, Math.min(1, dt * 8));
          p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, 0, Math.min(1, dt * 8));
          if (act === 'phone_check' || act === 'bus_wait') {
            p.rightArm.rotation.x = -1.18 + Math.sin(nowSec * 2.2 + i) * 0.06;
            p.leftArm.rotation.x = -0.22;
          } else if (act === 'browse_market') {
            p.rightArm.rotation.x = -0.85 + Math.sin(nowSec * 3.1 + i) * 0.25;
            p.leftArm.rotation.x = -0.35 + Math.cos(nowSec * 2.4 + i) * 0.14;
          } else if (act === 'chat_social') {
            p.rightArm.rotation.x = -0.65 + Math.sin(nowSec * 4.2 + i) * 0.32;
            p.leftArm.rotation.x = -0.58 + Math.cos(nowSec * 3.7 + i) * 0.28;
          } else {
            p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0, Math.min(1, dt * 8));
            p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0, Math.min(1, dt * 8));
          }
        } else {
          const isFast = p.panicTimer > 0 || act === 'jog';
          p.phase += dt * stepSpeed * (isFast ? 3.8 : 3.3);
          const swing = Math.sin(p.phase) * (isFast ? 0.85 : 0.55);
          p.leftLeg.rotation.x = swing;
          p.rightLeg.rotation.x = -swing;
          p.leftArm.rotation.x = p.panicTimer > 0 ? -2.2 + swing * 0.4 : -swing * (isFast ? 0.95 : 0.7);
          p.rightArm.rotation.x = p.panicTimer > 0 ? -2.2 - swing * 0.4 : swing * (isFast ? 0.95 : 0.7);
        }

        if (holdingUmbrella) {
          p.leftArm.rotation.x = -1.35;
        }
      }

      p.group.position.set(p.x, groundHeightAt(p.x, p.z, p.group.position.y), p.z);
      p.group.rotation.y = p.heading;

      // Realistic Car-vs-Pedestrian Impact -> dispatches EMS rescue for severe injuries!
      if (inVehicle && p.knockedOutTimer <= 0 && Math.abs(playerSpeed) > 3.8) {
        const dPed = Math.hypot(p.x - playerX, p.z - playerZ);
        if (dPed < 2.25) {
          const impactKmH = Math.abs(playerSpeed) * 3.6;
          const outcome = evaluateCollisionImpact(impactKmH, 'pedestrian');
          if (outcome.pedestrianKnockedDown) {
            const awayX = dPed > 0.05 ? (p.x - playerX) / dPed : 1;
            const awayZ = dPed > 0.05 ? (p.z - playerZ) / dPed : 0;
            p.knockVx = awayX * Math.min(18, 6 + Math.abs(playerSpeed) * 0.55);
            p.knockVz = awayZ * Math.min(18, 6 + Math.abs(playerSpeed) * 0.55);
            const critical = outcome.pedestrianFatal || p.hp <= 45;
            p.hp = outcome.pedestrianFatal ? 0 : Math.max(10, p.hp - 45);
            p.awaitingEms = critical;
            p.emsClaimed = false;
            p.knockedOutTimer = critical ? 999 : 14;
            impactDamage = Math.max(impactDamage, outcome.vehicleDamagePct);
            this.triggerPedPanicNear(p.x, p.z, 26);
            if (!hitPedestrian) {
              hitPedestrian = {
                fatal: outcome.pedestrianFatal,
                impactKmH: Math.round(impactKmH),
                noteTh: outcome.damageNoteTh,
                wantedIncrease: outcome.wantedIncrease,
              };
            }
          }
        }
      }
    }

    // 2. Update On-Foot Uniformed Thai Police Officers (real obstacle collision + lateral corner slide!)
    for (const off of this.officers) {
      if (off.knockedOutTimer > 0) {
        off.knockedOutTimer = Math.max(0, off.knockedOutTimer - dt);
        off.x += off.knockVx * dt;
        off.z += off.knockVz * dt;
        off.knockVx *= Math.max(0, 1 - dt * 6);
        off.knockVz *= Math.max(0, 1 - dt * 6);
        off.group.rotation.x = THREE.MathUtils.lerp(off.group.rotation.x, -Math.PI / 2, Math.min(1, dt * 10));
        off.group.position.set(off.x, groundHeightAt(off.x, off.z, off.group.position.y) + 0.18, off.z);
        off.group.rotation.y = off.heading;
        if (off.knockedOutTimer <= 0) {
          off.hp = off.maxHp;
          off.group.rotation.x = 0;
          off.hpBarBg.visible = false;
          off.hpBarFill.visible = false;
        }
        continue;
      }

      off.group.rotation.x = THREE.MathUtils.lerp(off.group.rotation.x, 0, Math.min(1, dt * 10));
      if (off.tackleCooldown > 0) off.tackleCooldown -= dt;
      const dxP = playerX - off.x;
      const dzP = playerZ - off.z;
      const distP = Math.hypot(dxP, dzP);
      if (distP < nearestPoliceDist) nearestPoliceDist = distP;
      let targetOfficerClip: 'idle' | 'walk' | 'run' = 'idle';

      if (off.staggerTimer > 0) {
        off.staggerTimer = Math.max(0, off.staggerTimer - dt);
        off.x += off.knockVx * dt;
        off.z += off.knockVz * dt;
        const colK = resolveCircleBuildingCollisions(off.x, off.z, 0.55, buildingColliders);
        off.x = colK.x;
        off.z = colK.z;
        off.knockVx *= Math.max(0, 1 - dt * 6);
        off.knockVz *= Math.max(0, 1 - dt * 6);
        off.leftArm.rotation.x = -1.2;
        off.rightArm.rotation.x = -1.2;
      } else if (wantedLevel >= 1 && !inVehicle && distP <= 75) {
        targetOfficerClip = 'run';
        off.heading = Math.atan2(dxP, dzP);
        const sprintSpd = 5.8 + wantedLevel * 0.55;
        const step = sprintSpd * dt;
        const prevX = off.x;
        const prevZ = off.z;
        off.x += Math.sin(off.heading) * step;
        off.z += Math.cos(off.heading) * step;
        const col = resolveCircleBuildingCollisions(off.x, off.z, 0.55, buildingColliders);
        if (col.collided) {
          const tx = -col.normalZ;
          const tz = col.normalX;
          const slideSign = tx * dxP + tz * dzP >= 0 ? 1 : -1;
          off.x = col.x + tx * slideSign * step * 0.78;
          off.z = col.z + tz * slideSign * step * 0.78;
          const col2 = resolveCircleBuildingCollisions(off.x, off.z, 0.55, buildingColliders);
          off.x = col2.x;
          off.z = col2.z;
          const mdx = off.x - prevX;
          const mdz = off.z - prevZ;
          if (Math.hypot(mdx, mdz) > 0.01) {
            off.heading = Math.atan2(mdx, mdz);
          }
        }
        off.phase += dt * sprintSpd * 2.5;
        const sw = Math.sin(off.phase) * 0.85;
        off.leftLeg.rotation.x = sw;
        off.rightLeg.rotation.x = -sw;
        off.leftArm.rotation.x = -sw * 0.9;
        off.rightArm.rotation.x = sw * 0.9 - 0.35;

        if (distP < 1.9 && off.tackleCooldown <= 0) {
          off.tackleCooldown = 2.6;
          hitPolice = true;
          policeRamDamage += 10 + wantedLevel * 2;
        }
      } else {
        const patrolZ = off.homeZ + Math.sin(nowSec * 0.35 + off.homeX) * 14;
        const dzH = patrolZ - off.z;
        const dxH = off.homeX - off.x;
        const dH = Math.hypot(dxH, dzH);
        if (dH > 0.3) {
          targetOfficerClip = 'walk';
          off.heading = Math.atan2(dxH, dzH);
          off.x += (dxH / dH) * 1.6 * dt;
          off.z += (dzH / dH) * 1.6 * dt;
          const colPat = resolveCircleBuildingCollisions(off.x, off.z, 0.55, buildingColliders);
          off.x = colPat.x;
          off.z = colPat.z;
          off.phase += dt * 5.2;
          const sw = Math.sin(off.phase) * 0.45;
          off.leftLeg.rotation.x = sw;
          off.rightLeg.rotation.x = -sw;
          off.leftArm.rotation.x = -sw * 0.5;
          off.rightArm.rotation.x = sw * 0.5;
        }
      }
      if (off.mixer && distP < 95) {
        if (off.currentClip !== targetOfficerClip) {
          const prevAct =
            off.currentClip === 'run'
              ? off.runAction
              : off.currentClip === 'walk'
              ? off.walkAction
              : off.idleAction;
          const nextAct =
            targetOfficerClip === 'run'
              ? off.runAction
              : targetOfficerClip === 'walk'
              ? off.walkAction
              : off.idleAction;
          if (nextAct && nextAct !== prevAct) {
            nextAct.reset().fadeIn(0.18).play();
            prevAct?.fadeOut(0.18);
          }
          off.currentClip = targetOfficerClip;
        }
        off.mixer.update(dt);
      }
      off.group.position.set(off.x, groundHeightAt(off.x, off.z, off.group.position.y), off.z);
      off.group.rotation.y = off.heading;
      if (off.hpBarBg.visible && cameraPos) {
        off.hpBarBg.lookAt(cameraPos);
      }
    }

    // 3. Update Road-Following AI Traffic & Police Cruisers
    const hazardBlink = Math.floor(nowMs / 340) % 2 === 0;
    for (let i = 0; i < this.activeTrafficCap; i++) {
      const car = this.traffic[i];
      if (car.ramCooldown > 0) car.ramCooldown -= dt;
      if (car.turnCooldown > 0) car.turnCooldown -= dt;

      const distPlayer = Math.hypot(car.x - playerX, car.z - playerZ);
      if (car.isPolice && distPlayer < nearestPoliceDist) {
        nearestPoliceDist = distPlayer;
      }

      if (car.crashedTimer > 0) {
        car.crashedTimer = Math.max(0, car.crashedTimer - dt);
        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, 0, dt * 6);
        if (
          Math.abs(car.knockVx) > 0.05 ||
          Math.abs(car.knockVz) > 0.05 ||
          Math.abs(car.knockYawVel) > 0.01
        ) {
          car.x += car.knockVx * dt;
          car.z += car.knockVz * dt;
          car.heading += car.knockYawVel * dt;
          const drag = Math.exp(-3.6 * dt);
          car.knockVx *= drag;
          car.knockVz *= drag;
          car.knockYawVel *= Math.exp(-4.2 * dt);
          const colC = resolveCircleBuildingCollisions(car.x, car.z, 2.1, buildingColliders);
          if (colC.collided) {
            car.x = colC.x;
            car.z = colC.z;
            car.knockVx *= -0.3;
            car.knockVz *= -0.3;
          }
        }
        car.chassis.rotation.z = THREE.MathUtils.lerp(car.chassis.rotation.z, car.crashTiltZ, dt * 8);
        car.chassis.rotation.x = THREE.MathUtils.lerp(car.chassis.rotation.x, 0.09, dt * 8);
        car.hazardMat.emissiveIntensity = hazardBlink ? 4.2 : 0.0;
        car.smokePuffs.forEach((sm, idx) => {
          sm.visible = true;
          const lift = ((nowMs * 0.002 + idx * 0.5) % 1) * 1.3;
          sm.position.y = 0.95 + lift;
          const sc = 0.65 + lift * 1.0;
          sm.scale.set(sc, sc, sc);
        });
        if (car.sparkTimer > 0) {
          car.sparkTimer = Math.max(0, car.sparkTimer - dt);
          car.sparkMesh.visible = true;
          car.sparkMesh.rotation.y += dt * 14;
        } else {
          car.sparkMesh.visible = false;
        }
        if (car.crashedTimer <= 0) {
          car.knockVx = 0;
          car.knockVz = 0;
          car.knockYawVel = 0;
          car.chassis.rotation.set(0, 0, 0);
          car.hazardMat.emissiveIntensity = 0;
          car.smokePuffs.forEach((sm) => {
            sm.visible = false;
          });
          car.sparkMesh.visible = false;
        }
        car.group.position.set(car.x, groundHeightAt(car.x, car.z, car.group.position.y), car.z);
        car.group.rotation.y = car.heading;
        continue;
      }

      if (car.isPolice && car.swatApcKit) {
        const apcMode = wantedLevel >= 4;
        car.swatApcKit.visible = apcMode;
        if (car.sirenRed && car.sirenBlue) {
          car.sirenRed.position.y = apcMode ? 2.22 : 1.38;
          car.sirenBlue.position.y = apcMode ? 2.22 : 1.38;
        }
      }

      if (car.isPolice && wantedLevel >= 1) {
        const aiOut = stepPoliceUnitAI({
          x: car.x,
          z: car.z,
          heading: car.heading,
          state: car.policeState,
          searchTimerSec: car.policeSearchTimer,
          playerX,
          playerZ,
          playerVx: Math.sin(playerHeading) * (inVehicle ? playerSpeed : 0),
          playerVz: Math.cos(playerHeading) * (inVehicle ? playerSpeed : 0),
          wantedLevel,
          dt,
          unitIndex: i % 4,
          colliders: buildingColliders,
        });
        car.x = aiOut.x;
        car.z = aiOut.z;
        car.heading = aiOut.heading;
        car.currentSpeed = aiOut.speed;
        car.policeState = aiOut.state;
        car.policeSearchTimer = aiOut.searchTimerSec;
        if (aiOut.evadedWantedDecay) policeEvaded = true;
        if (car.roadblockCones) car.roadblockCones.visible = aiOut.roadblockActive;

        if (car.sirenRed && car.sirenBlue) {
          const strobe = Math.sin(nowSec * 18) > 0;
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 4.8 : 0.2;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 0.2 : 4.8;
        }

        if (aiOut.roadblockActive && inVehicle && distPlayer < 4.1 && car.ramCooldown <= 0) {
          car.ramCooldown = 1.85;
          hitPolice = true;
          policeRamDamage += Math.max(12, Math.round(Math.abs(playerSpeed) * 0.65) + wantedLevel * 3);
          trafficImpact = {
            otherX: car.x,
            otherZ: car.z,
            otherVx: 0,
            otherVz: 0,
            massRatio: 1.85,
          };
        } else if (distPlayer < 3.65 && car.ramCooldown <= 0) {
          if (aiOut.ramAuthorized) {
            car.ramCooldown = 2.4;
            hitPolice = true;
            policeRamDamage += (wantedLevel >= 4 ? 14 : 8) + wantedLevel * 3;
            trafficImpact = {
              otherX: car.x,
              otherZ: car.z,
              otherVx: Math.sin(car.heading) * car.currentSpeed,
              otherVz: Math.cos(car.heading) * car.currentSpeed,
              massRatio: aiOut.tacticalRole === 'swat_intercept' ? 1.9 : 1.15,
            };
            car.x -= Math.sin(car.heading) * 1.8;
            car.z -= Math.cos(car.heading) * 1.8;
            car.currentSpeed = 6;
          } else if (inVehicle && Math.abs(playerSpeed) > 6.5) {
            car.ramCooldown = 1.8;
            hitPolice = true;
            policeRamDamage += Math.max(6, Math.round(Math.abs(playerSpeed) * 0.45));
            trafficImpact = {
              otherX: car.x,
              otherZ: car.z,
              otherVx: Math.sin(car.heading) * car.currentSpeed,
              otherVz: Math.cos(car.heading) * car.currentSpeed,
              massRatio: 1.1,
            };
          }
        }
      } else {
        car.policeState = 'patrol';
        car.policeSearchTimer = 0;
        if (car.roadblockCones) car.roadblockCones.visible = false;
        if (car.isPolice && car.sirenRed && car.sirenBlue) {
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
        }

        const fwdX = Math.sin(car.heading);
        const fwdZ = Math.cos(car.heading);

        // Yield cleanly for vehicles ahead, pedestrians in roadway, OR 4-way Bangkok traffic signal red/yellow stop lines!
        let blockedAhead = false;
        const pDx = playerX - car.x;
        const pDz = playerZ - car.z;
        const pFwd = pDx * fwdX + pDz * fwdZ;
        const pSide = Math.abs(pDx * fwdZ - pDz * fwdX);
        if (pFwd > 0 && pFwd < 10.5 && pSide < 2.6) {
          blockedAhead = true;
        }

        if (!blockedAhead) {
          for (let pi = 0; pi < this.activePedCap; pi++) {
            const ped = this.peds[pi];
            if (ped.knockedOutTimer > 0) continue;
            const pdx = ped.x - car.x;
            const pdz = ped.z - car.z;
            if (pdx * pdx + pdz * pdz > 130) continue;
            const forwardDot = pdx * fwdX + pdz * fwdZ;
            const sideDot = Math.abs(pdx * fwdZ - pdz * fwdX);
            if (forwardDot > 0.4 && forwardDot < 10.0 && sideDot < 2.3) {
              blockedAhead = true;
              break;
            }
          }
        }

        const signalState = getTrafficSignalState(nowSec);
        if (!blockedAhead && !car.roundabout.inRoundabout) {
          if (car.axis === 'z' && signalState.ns !== 'green') {
            for (const rz of GROUND_EW_ROADS) {
              if (Math.abs(car.x) < 30 && rz === 0) continue;
              const stopLine = rz - car.dir * 12.2;
              const distToStop = (stopLine - car.z) * car.dir;
              if (distToStop > 0.2 && distToStop < 7.5) {
                blockedAhead = true;
                break;
              }
            }
          } else if (car.axis === 'x' && signalState.ew !== 'green') {
            for (const rx of GROUND_NS_ROADS) {
              if (Math.abs(car.z) < 30 && rx === 0) continue;
              const stopLine = rx - car.dir * 12.2;
              const distToStop = (stopLine - car.x) * car.dir;
              if (distToStop > 0.2 && distToStop < 7.5) {
                blockedAhead = true;
                break;
              }
            }
          }
        }

        if (!blockedAhead) {
          for (let j = 0; j < this.activeTrafficCap; j++) {
            if (j === i) continue;
            const other = this.traffic[j];
            const dx = other.x - car.x;
            const dz = other.z - car.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < 196) {
              const forwardDot = dx * fwdX + dz * fwdZ;
              const sideDot = Math.abs(dx * fwdZ - dz * fwdX);
              if (forwardDot > 0 && forwardDot < 12.2 && sideDot < 2.5) {
                blockedAhead = true;
                break;
              }
            }
          }
        }

        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, blockedAhead ? 0 : car.baseSpeed, dt * 6.5);
        car.tailLightMat.emissiveIntensity = blockedAhead || car.currentSpeed < 2.2 ? 3.8 : 1.1;

        // TRUE CLOCKWISE CIRCULAR VICTORY MONUMENT ROUNDABOUT TRAVERSAL (Zero infinite looping!)
        const distRoundabout = Math.hypot(car.x, car.z);
        if (car.roundabout.inRoundabout || distRoundabout < VICTORY_ROUNDABOUT.outerRadius + 2.2) {
          const rbOut = stepRoundaboutTraffic({
            x: car.x,
            z: car.z,
            axis: car.axis,
            dir: car.dir,
            speed: Math.max(6, car.currentSpeed),
            dt,
            rb: car.roundabout,
            exitSeed: i + Math.floor(nowSec * 0.1),
          });
          car.x = rbOut.x;
          car.z = rbOut.z;
          car.heading = lerpAngle(car.heading, rbOut.heading, Math.min(1, dt * 10));
          car.axis = rbOut.axis;
          car.dir = rbOut.dir;
          car.roundabout = rbOut.rb;
          if (!rbOut.rb.inRoundabout) {
            car.laneFixed = getLhtLaneCoord(car.axis, 0, car.dir);
            car.turnCooldown = 8;
          }
        } else if (car.axis === 'z') {
          car.x = THREE.MathUtils.lerp(car.x, car.laneFixed, Math.min(1, dt * 8));
          car.z += car.dir * car.currentSpeed * dt;

          if (car.turnCooldown <= 0 && !blockedAhead) {
            for (const rz of GROUND_EW_ROADS) {
              if (Math.abs(car.z - rz) < 1.35 && car.x <= 104 && car.x >= -205) {
                if (Math.abs(car.x) < 30 && rz === 0) continue;
                const newDir: 1 | -1 =
                  car.x > 85 ? -1 : car.x < -180 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                const targetLaneZ = getLhtLaneCoord('x', rz, newDir);
                car.axis = 'x';
                car.dir = newDir;
                car.laneFixed = targetLaneZ;
                car.turnCooldown = 10 + (i % 5) * 2;
                break;
              }
            }
          }

          // Smooth perimeter turns (zero abrupt edge teleportation!)
          if (car.z > 246) {
            const newDir: 1 | -1 = car.x > 0 ? -1 : 1;
            car.axis = 'x';
            car.dir = newDir;
            car.laneFixed = getLhtLaneCoord('x', 210, newDir);
            car.z = car.laneFixed;
            car.turnCooldown = 8;
          } else if (car.z < -246) {
            const newDir: 1 | -1 = car.x > 0 ? -1 : 1;
            car.axis = 'x';
            car.dir = newDir;
            car.laneFixed = getLhtLaneCoord('x', -210, newDir);
            car.z = car.laneFixed;
            car.turnCooldown = 8;
          }
          const targetH = car.dir > 0 ? 0 : Math.PI;
          car.heading = lerpAngle(car.heading, targetH, Math.min(1, dt * 10));
        } else {
          car.z = THREE.MathUtils.lerp(car.z, car.laneFixed, Math.min(1, dt * 8));
          car.x += car.dir * car.currentSpeed * dt;

          if (car.turnCooldown <= 0 && !blockedAhead) {
            for (const rx of GROUND_NS_ROADS) {
              if (Math.abs(car.x - rx) < 1.35) {
                if (rx === 0 && Math.abs(car.z) < 30) continue;
                const newDir: 1 | -1 =
                  car.z > 220 ? -1 : car.z < -220 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                const targetLaneX = getLhtLaneCoord('z', rx, newDir);
                car.axis = 'z';
                car.dir = newDir;
                car.laneFixed = targetLaneX;
                car.turnCooldown = 10 + (i % 5) * 2;
                break;
              }
            }
          }

          // Strict perimeter boundary turns (zero teleports at ocean east or suburb west!)
          if (car.x > 104) {
            car.axis = 'z';
            car.dir = -1;
            car.laneFixed = getLhtLaneCoord('z', 102, -1);
            car.x = car.laneFixed;
            car.turnCooldown = 8;
          } else if (car.x < -206) {
            const newDir: 1 | -1 = car.z > 0 ? -1 : 1;
            car.axis = 'z';
            car.dir = newDir;
            car.laneFixed = getLhtLaneCoord('z', -210, newDir);
            car.x = car.laneFixed;
            car.turnCooldown = 8;
          }
          const targetH = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          car.heading = lerpAngle(car.heading, targetH, Math.min(1, dt * 10));
        }
      }

      const rCur = Math.hypot(car.x, car.z);
      if (rCur < VICTORY_ROUNDABOUT.innerRadius + 1.2 && rCur > 0.01) {
        const pushR = VICTORY_ROUNDABOUT.innerRadius + 1.8;
        car.x = (car.x / rCur) * pushR;
        car.z = (car.z / rCur) * pushR;
      }

      const wheelSpinDelta = car.currentSpeed * dt * 1.35;
      for (const w of car.procWheels) {
        w.rotation.x += wheelSpinDelta;
      }
      for (const w of car.glbWheels) {
        w.rotation.x += wheelSpinDelta;
      }
      car.group.position.set(car.x, groundHeightAt(car.x, car.z, car.group.position.y), car.z);
      car.group.rotation.y = car.heading;

      // Player-vs-Traffic Real Damage Collision (bumps car, sparks, hazard flashers, hood smoke!)
      const absPlayerSpd = Math.abs(playerSpeed);
      if (inVehicle && distPlayer < 3.65 && absPlayerSpd > 5.5 && this.collisionCooldown <= 0) {
        this.collisionCooldown = 1.45;
        const outcome = evaluateCollisionImpact(absPlayerSpd * 3.6, 'car');
        impactDamage = Math.max(impactDamage, outcome.vehicleDamagePct);
        if (car.isPolice) hitPolice = true;
        else hitTraffic = true;

        const oVx = Math.sin(car.heading) * car.currentSpeed;
        const oVz = Math.cos(car.heading) * car.currentSpeed;
        const massRatio =
          car.kind === 'bus' ? 2.4 : car.kind === 'pickup' ? 1.25 : car.kind === 'tuk_tuk' ? 0.45 : 1.0;
        trafficImpact = {
          otherX: car.x,
          otherZ: car.z,
          otherVx: oVx,
          otherVz: oVz,
          massRatio,
        };

        const sepDx = car.x - playerX;
        const sepDz = car.z - playerZ;
        const sepLen = Math.hypot(sepDx, sepDz) || 1;
        const pVx = Math.sin(playerHeading) * playerSpeed;
        const pVz = Math.cos(playerHeading) * playerSpeed;
        const transferScale = massRatio < 1 ? 1.25 : massRatio > 1.8 ? 0.45 : 0.85;

        car.crashedTimer = 26;
        car.sparkTimer = 0.95;
        car.crashTiltZ = (Math.random() > 0.5 ? 1 : -1) * 0.16;
        car.knockVx = (sepDx / sepLen) * 6.5 * transferScale + pVx * 0.58 * transferScale;
        car.knockVz = (sepDz / sepLen) * 6.5 * transferScale + pVz * 0.58 * transferScale;
        car.knockYawVel = (Math.random() > 0.5 ? 1 : -1) * (2.6 * transferScale);
        this.triggerPedPanicNear(car.x, car.z, 22);
      }
    }

    // 4. Pooled EMS Rescue Ambulances responding to critically injured pedestrians
    for (const amb of this.ambulances) {
      const lightsActive = amb.state !== 'idle';
      const strobe = Math.sin(nowSec * 16) > 0;
      (amb.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = lightsActive && strobe ? 4.8 : 0.2;
      (amb.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = lightsActive && !strobe ? 4.8 : 0.2;

      if (amb.state === 'idle') {
        for (let pi = 0; pi < this.activePedCap; pi++) {
          const ped = this.peds[pi];
          if (ped.awaitingEms && !ped.emsClaimed && ped.knockedOutTimer > 0) {
            ped.emsClaimed = true;
            amb.targetPedIdx = pi;
            amb.state = 'responding';
            break;
          }
        }
      } else if (amb.state === 'responding') {
        const ped = amb.targetPedIdx !== null ? this.peds[amb.targetPedIdx] : null;
        if (!ped || !ped.awaitingEms) {
          amb.state = 'returning';
          amb.targetPedIdx = null;
        } else {
          const dx = ped.x - amb.x;
          const dz = ped.z - amb.z;
          const d = Math.hypot(dx, dz);
          if (d < 4.2) {
            amb.state = 'treating';
            amb.timer = 3.5;
          } else {
            const [targetX, targetZ] = this.computeStreetTarget(amb.x, amb.z, ped.x, ped.z);
            const desiredH = Math.atan2(targetX - amb.x, targetZ - amb.z);
            amb.heading = lerpAngle(amb.heading, desiredH, Math.min(1, dt * 6));
            const spd = 19.5;
            amb.x += Math.sin(amb.heading) * spd * dt;
            amb.z += Math.cos(amb.heading) * spd * dt;
            const colA = resolveCircleBuildingCollisions(amb.x, amb.z, 2.0, buildingColliders);
            if (colA.collided) {
              const tx = -colA.normalZ;
              const tz = colA.normalX;
              const sgn = tx * dx + tz * dz >= 0 ? 1 : -1;
              amb.x = colA.x + tx * sgn * spd * dt * 0.85;
              amb.z = colA.z + tz * sgn * spd * dt * 0.85;
            }
            amb.wheels.forEach((w) => {
              w.rotation.x += spd * dt * 1.3;
            });
          }
        }
      } else if (amb.state === 'treating') {
        amb.timer -= dt;
        if (amb.timer <= 0) {
          if (amb.targetPedIdx !== null && this.peds[amb.targetPedIdx]) {
            const ped = this.peds[amb.targetPedIdx];
            ped.awaitingEms = false;
            ped.emsClaimed = false;
            ped.knockedOutTimer = 0;
            ped.hp = 100;
            ped.group.rotation.x = 0;
            ped.x = 12.5;
            ped.z = 96;
            ped.group.position.set(ped.x, groundHeightAt(ped.x, ped.z, 0), ped.z);
          }
          amb.targetPedIdx = null;
          amb.state = 'returning';
        }
      } else if (amb.state === 'returning') {
        const dx = amb.homeX - amb.x;
        const dz = amb.homeZ - amb.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.2) {
          amb.x = amb.homeX;
          amb.z = amb.homeZ;
          amb.state = 'idle';
          amb.heading = lerpAngle(amb.heading, Math.PI, Math.min(1, dt * 6));
        } else {
          const [targetX, targetZ] = this.computeStreetTarget(amb.x, amb.z, amb.homeX, amb.homeZ);
          const desiredH = Math.atan2(targetX - amb.x, targetZ - amb.z);
          amb.heading = lerpAngle(amb.heading, desiredH, Math.min(1, dt * 6));
          const spd = 16.5;
          amb.x += Math.sin(amb.heading) * spd * dt;
          amb.z += Math.cos(amb.heading) * spd * dt;
          const colR = resolveCircleBuildingCollisions(amb.x, amb.z, 2.0, buildingColliders);
          if (colR.collided) {
            const tx = -colR.normalZ;
            const tz = colR.normalX;
            const sgn = tx * dx + tz * dz >= 0 ? 1 : -1;
            amb.x = colR.x + tx * sgn * spd * dt * 0.85;
            amb.z = colR.z + tz * sgn * spd * dt * 0.85;
          }
          amb.wheels.forEach((w) => {
            w.rotation.x += spd * dt * 1.3;
          });
        }
      }

      amb.group.position.set(amb.x, groundHeightAt(amb.x, amb.z, amb.group.position.y), amb.z);
      amb.group.rotation.y = amb.heading;
    }

    // 5. Star 4+ Police Air Support Helicopter
    if (this.chopperGroup) {
      const chopperActive = wantedLevel >= 4;
      this.chopperGroup.visible = chopperActive;
      if (chopperActive) {
        const orbitAngle = nowSec * 0.52;
        const targetX = playerX + Math.cos(orbitAngle) * 24;
        const targetZ = playerZ + Math.sin(orbitAngle) * 24;
        const cdx = targetX - this.chopperX;
        const cdz = targetZ - this.chopperZ;
        const cdist = Math.hypot(cdx, cdz);
        if (cdist > 0.5) {
          const desiredH = Math.atan2(cdx, cdz);
          this.chopperHeading = lerpAngle(this.chopperHeading, desiredH, Math.min(1, dt * 3.5));
          const step = Math.min(cdist, 28 * dt);
          this.chopperX += (cdx / cdist) * step;
          this.chopperZ += (cdz / cdist) * step;
        }
        const chopperY = Math.max(32, groundHeightAt(this.chopperX, this.chopperZ, 32) + 24);
        this.chopperGroup.position.set(this.chopperX, chopperY, this.chopperZ);
        this.chopperGroup.rotation.y = this.chopperHeading;
        this.chopperGroup.updateMatrixWorld(true);
        if (this.chopperMainRotor) this.chopperMainRotor.rotation.y += dt * 28;
        if (this.chopperTailRotor) this.chopperTailRotor.rotation.x += dt * 36;
        const blink = Math.sin(nowSec * 14) > 0;
        if (this.chopperRedBeacon) {
          (this.chopperRedBeacon.material as THREE.MeshStandardMaterial).emissiveIntensity = blink ? 5.0 : 0.3;
        }
        if (this.chopperBlueBeacon) {
          (this.chopperBlueBeacon.material as THREE.MeshStandardMaterial).emissiveIntensity = blink ? 0.3 : 5.0;
        }
        if (this.chopperSearchlight) {
          this.chopperSearchlight.lookAt(playerX, groundHeightAt(playerX, playerZ, 0) + 0.8, playerZ);
        }
      } else {
        this.chopperX = THREE.MathUtils.lerp(this.chopperX, 180, Math.min(1, dt * 0.4));
        this.chopperZ = THREE.MathUtils.lerp(this.chopperZ, -180, Math.min(1, dt * 0.4));
      }
    }

    return {
      hitTraffic,
      hitPolice,
      impactDamage,
      policeRamDamage,
      nearestPoliceDist,
      policeEvaded,
      hitPedestrian,
      trafficImpact,
    };
  }

  public findNearestTrafficCar(x: number, z: number, maxDist = 7.5): NearbyTrafficCarInfo | null {
    let best: NearbyTrafficCarInfo | null = null;
    for (let i = 0; i < this.activeTrafficCap; i++) {
      const car = this.traffic[i];
      if (!car.group.visible) continue;
      const dist = Math.hypot(car.x - x, car.z - z);
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = {
          index: i,
          colorHex: car.colorHex,
          isPolice: car.isPolice,
          x: car.x,
          z: car.z,
          heading: car.heading,
          dist,
        };
      }
    }
    return best;
  }

  public claimTrafficCar(index: number): NearbyTrafficCarInfo | null {
    const car = this.traffic[index];
    if (!car) return null;
    const info: NearbyTrafficCarInfo = {
      index,
      colorHex: car.colorHex,
      isPolice: car.isPolice,
      x: car.x,
      z: car.z,
      heading: car.heading,
      dist: 0,
    };
    // Respawn the NPC slot far away on another road so the player takes over this physical car
    car.x = -140 - (index % 3) * 20;
    car.z = (index % 2 === 0 ? 1 : -1) * 195;
    car.crashedTimer = 0;
    car.currentSpeed = car.baseSpeed;
    car.group.position.set(car.x, groundHeightAt(car.x, car.z, 0), car.z);
    return info;
  }
}
