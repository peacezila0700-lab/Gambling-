import * as THREE from 'three';
import { OUTFIT_CATALOG } from '../data/fashion';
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
  routine: NpcRoutineState;
  mixer?: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  walkAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  currentClip?: 'idle' | 'walk' | 'run';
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
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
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

interface TrafficCar {
  group: THREE.Group;
  chassis: THREE.Group;
  procShellParts: THREE.Object3D[];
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

  constructor(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl = false) {
    this.spawnRandomPedestrians(scene, tracker, isSoftwareGl);
    this.spawnTrafficAndPolice(scene, tracker, isSoftwareGl);
    this.spawnEmsAmbulances(scene, tracker);
    this.spawnFootPoliceOfficers(scene, tracker);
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

  private spawnRandomPedestrians(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl: boolean) {
    const pool = OUTFIT_CATALOG.slice(1);
    const sharedHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.165, 12, 10));
    const sharedFaceGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.21, 0.21));
    const sharedTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.28));
    const sharedShoulderGeo = tracker.trackGeo(new THREE.SphereGeometry(0.095, 8, 8));
    const sharedArmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.066, 0.055, 0.46, 8));
    const sharedLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09, 0.078, 0.58, 8));
    const sharedHairGeo = tracker.trackGeo(
      new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    const sharedGlassesGeo = tracker.trackGeo(new THREE.BoxGeometry(0.28, 0.065, 0.05));
    const sharedPhoneGeo = tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.02));
    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.25 }));
    const phoneGlowMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4, roughness: 0.2 })
    );

    const skinMats = SKIN_TONES.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 })));
    const faceMats = SKIN_TONES.map((c) =>
      tracker.trackMat(new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture(c), roughness: 0.55 }))
    );
    const hairMats = HAIR_COLORS.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })));

    // Sidewalks strictly outside 18m asphalt lanes (both N-S and E-W sidewalks!)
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

      const group = new THREE.Group();
      const torso = new THREE.Mesh(sharedTorsoGeo, [
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtSideMat,
        shirtFrontMat,
        shirtFrontMat,
      ]);
      torso.position.y = 1.13;
      group.add(torso);

      for (const sx of [-0.24, 0.24]) {
        const sh = new THREE.Mesh(sharedShoulderGeo, shirtSideMat);
        sh.position.set(sx, 1.36, 0);
        group.add(sh);
      }

      const head = new THREE.Mesh(sharedHeadGeo, skinMat);
      head.position.y = 1.62;
      const face = new THREE.Mesh(sharedFaceGeo, faceMat);
      face.position.set(0, 1.61, 0.155);
      const hair = new THREE.Mesh(sharedHairGeo, hairMat);
      hair.position.set(0, 1.64, -0.01);
      group.add(head, face, hair);

      if (outfit.accessory === 'sunglasses' || i % 4 === 0) {
        const glasses = new THREE.Mesh(sharedGlassesGeo, darkMat);
        glasses.position.set(0, 1.63, 0.16);
        group.add(glasses);
      }

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.3, 1.36, 0);
      const lArmMesh = new THREE.Mesh(sharedArmGeo, shirtSideMat);
      lArmMesh.position.y = -0.22;
      leftArm.add(lArmMesh);
      group.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.3, 1.36, 0);
      const rArmMesh = new THREE.Mesh(sharedArmGeo, shirtSideMat);
      rArmMesh.position.y = -0.22;
      const phoneProp = new THREE.Mesh(sharedPhoneGeo, phoneGlowMat);
      phoneProp.position.set(-0.04, -0.44, 0.08);
      phoneProp.visible = false;
      rightArm.add(rArmMesh, phoneProp);
      group.add(rightArm);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.115, 0.8, 0);
      const lLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      lLegMesh.position.y = -0.32;
      leftLeg.add(lLegMesh);
      group.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.115, 0.8, 0);
      const rLegMesh = new THREE.Mesh(sharedLegGeo, pantsMat);
      rLegMesh.position.y = -0.32;
      rightLeg.add(rLegMesh);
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
      const sx = walkAxis === 'z' ? laneCoord : -145 + ((i * 29) % 245);
      const sz = walkAxis === 'z' ? -170 + ((i * 31) % 340) : laneCoord;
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

      const procParts = [torso, head, face, hair, leftArm, rightArm, leftLeg, rightLeg];
      const pedEntry: NpcPedestrian = {
        group,
        procParts,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        phoneProp,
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

      // Attach real rigged ordinary human (michelle.glb) on female-coded NPCs (ZERO xbot robots!)
      if (i % 3 === 0 && i < (isSoftwareGl ? 6 : 18)) {
        void assetLibrary.cloneModel('michelle', true).then((loaded) => {
          if (!loaded) return;
          const wrapper = normalizeGltfRoot(loaded.root, 1.7, 'height');
          wrapper.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
          const mixer = new THREE.AnimationMixer(loaded.root);
          const findClip = (names: string[]) =>
            loaded.animations.find((c) => names.some((k) => c.name.toLowerCase().includes(k)));
          const idleClip = findClip(['idle']) ?? loaded.animations[0];
          const walkClip = findClip(['walk']) ?? idleClip;
          const runClip = findClip(['run']) ?? walkClip;
          if (idleClip) pedEntry.idleAction = mixer.clipAction(idleClip);
          if (walkClip) pedEntry.walkAction = mixer.clipAction(walkClip);
          if (runClip) pedEntry.runAction = mixer.clipAction(runClip);
          pedEntry.walkAction?.play();
          pedEntry.currentClip = 'walk';
          pedEntry.mixer = mixer;
          procParts.forEach((p) => {
            p.visible = false;
          });
          group.add(wrapper);
        });
      }
    }
  }

  private spawnFootPoliceOfficers(scene: THREE.Scene, tracker: ResourceTracker) {
    // Authentic Uniformed Royal Thai Police Officers (visible human face + khaki uniform + gold badge + cap + baton)
    const khakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c6343, roughness: 0.72 }));
    const darkKhakiMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b27, roughness: 0.78 }));
    const skinMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.58 }));
    const faceMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture('#d4a373'), roughness: 0.52 })
    );
    const badgeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
    const capMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
    const batonMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));

    const spots: Array<[number, number]> = [
      [-14, -20],
      [14, 38],
      [-56, -15],
      [58, 16],
    ];

    for (let i = 0; i < spots.length; i++) {
      const [ox, oz] = spots[i];
      const group = new THREE.Group();

      const torso = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.48, 0.58, 0.3)), khakiMat);
      torso.position.y = 1.15;
      const badge = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.04)), badgeMat);
      badge.position.set(0.12, 1.28, 0.16);
      const belt = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.5, 0.08, 0.32)), batonMat);
      belt.position.y = 0.86;
      const head = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(0.165, 12, 10)), skinMat);
      head.position.y = 1.63;
      const face = new THREE.Mesh(tracker.trackGeo(new THREE.PlaneGeometry(0.21, 0.21)), faceMat);
      face.position.set(0, 1.62, 0.155);
      const cap = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.19, 0.17, 0.11, 12)), capMat);
      cap.position.set(0, 1.78, 0);
      const visor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.26, 0.03, 0.15)), capMat);
      visor.position.set(0, 1.73, 0.15);
      group.add(torso, badge, belt, head, face, cap, visor);

      const armGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.46, 8));
      const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.092, 0.08, 0.58, 8));

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.31, 1.38, 0);
      const la = new THREE.Mesh(armGeo, khakiMat);
      la.position.y = -0.22;
      leftArm.add(la);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.31, 1.38, 0);
      const ra = new THREE.Mesh(armGeo, khakiMat);
      ra.position.y = -0.22;
      const baton = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6)), batonMat);
      baton.rotation.x = Math.PI / 2;
      baton.position.set(0, -0.44, 0.18);
      rightArm.add(ra, baton);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.12, 0.82, 0);
      const ll = new THREE.Mesh(legGeo, darkKhakiMat);
      ll.position.y = -0.32;
      leftLeg.add(ll);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.12, 0.82, 0);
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

      this.officers.push({
        group,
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
      });
    }
  }

  private spawnTrafficAndPolice(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl: boolean) {
    const sculptedBodyGeo = buildTrafficSculptGeo(tracker);
    const cabinGeo = tracker.trackGeo(new THREE.BoxGeometry(1.52, 0.46, 1.98));
    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12));
    wheelGeo.rotateZ(Math.PI / 2);

    const glassMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.4, clearcoat: 1.0 }));
    const tireMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 }));
    const headLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7 }));
    const policeStripeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.3 }));
    const pushbarMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 }));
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

    for (let i = 0; i < 22; i++) {
      const isPolice = i % 4 === 3;
      const lane = lanes[i % lanes.length];
      const color = isPolice ? 0xf8fafc : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];

      const group = new THREE.Group();
      const chassis = new THREE.Group();
      group.add(chassis);
      const procShellParts: THREE.Object3D[] = [];

      const bodyMat = tracker.trackMat(
        new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.22,
          metalness: 0.58,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
        })
      );
      const body = new THREE.Mesh(sculptedBodyGeo, bodyMat);
      chassis.add(body);
      procShellParts.push(body);

      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 1.0, -0.1);
      chassis.add(cabin);
      procShellParts.push(cabin);

      const tailLightMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.2 })
      );
      const hl = new THREE.Mesh(headGeo, headLightMat);
      hl.position.set(0, 0.56, 2.12);
      const tl = new THREE.Mesh(headGeo, tailLightMat);
      tl.position.set(0, 0.56, -2.08);
      chassis.add(hl, tl);
      procShellParts.push(hl, tl);

      const hazardMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0 })
      );
      for (const sx of [-0.78, 0.78]) {
        const hz = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 0.1, 0.1)), hazardMat);
        hz.position.set(sx, 0.58, -2.1);
        chassis.add(hz);
      }

      for (const [wx, wz] of [
        [-0.92, 1.25],
        [0.92, 1.25],
        [-0.92, -1.25],
        [0.92, -1.25],
      ]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.36, wz);
        chassis.add(w);
        procShellParts.push(w);
      }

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
        group,
        chassis,
        procShellParts,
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
        baseSpeed: isPolice ? 16.5 : 10.5 + (i % 5) * 1.6,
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
      };
      this.traffic.push(carEntry);

      if (!isSoftwareGl || i < 5) {
        void assetLibrary.cloneModel('ferrari', false).then((loaded) => {
          if (!loaded) return;
          const model = loaded.root;
          model.rotation.y = Math.PI;
          const wheels: THREE.Object3D[] = [];
          const paintCol = new THREE.Color(isPolice ? 0x0f172a : color);
          model.traverse((child) => {
            const n = child.name || '';
            if (n === 'wheel_fl' || n === 'wheel_fr' || n === 'wheel_rl' || n === 'wheel_rr') {
              wheels.push(child);
            }
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material;
              if (mat && !Array.isArray(mat)) {
                const mn = mat.name || '';
                if (mn === 'Body_Color' || mn === 'Paint 1 Carmine' || mn === 'Paint 2 Carmine') {
                  const pMat = tracker.trackMat(
                    new THREE.MeshPhysicalMaterial({
                      color: isPolice && mn === 'Paint 2 Carmine' ? 0xf8fafc : paintCol,
                      metalness: 0.6,
                      roughness: 0.2,
                      clearcoat: 1.0,
                      clearcoatRoughness: 0.08,
                    })
                  );
                  m.material = pMat;
                }
              }
            }
          });
          const wrapper = normalizeGltfRoot(model, 4.45, 'length');
          carEntry.glbWheels = wheels;
          procShellParts.forEach((p) => {
            p.visible = false;
          });
          chassis.add(wrapper);
        });
      }
    }
  }

  private spawnEmsAmbulances(scene: THREE.Scene, tracker: ResourceTracker) {
    const whiteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 }));
    const redMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 }));
    const glassMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 }));
    const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10));
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));

    const spots: Array<[number, number]> = [
      [12.5, 84],
      [12.5, 108],
    ];
    for (const [hx, hz] of spots) {
      const g = new THREE.Group();
      const cab = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.05, 1.45, 1.75)), whiteMat);
      cab.position.set(0, 0.88, 1.25);
      const wind = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.85, 0.65, 0.1)), glassMat);
      wind.position.set(0, 1.18, 2.13);
      const box = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.22, 1.92, 3.15)), whiteMat);
      box.position.set(0, 1.12, -1.1);
      const stripe = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.26, 0.32, 3.18)), redMat);
      stripe.position.set(0, 0.88, -1.1);
      const crossH = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1, 0.12, 0.36)), redMat);
      crossH.position.set(0, 2.12, -1.1);
      const crossV = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.36, 0.12, 1.1)), redMat);
      crossV.position.set(0, 2.12, -1.1);

      const sRedMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.25 }));
      const sBlueMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.25 }));
      const sirenRed = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.55, 0.2, 0.28)), sRedMat);
      sirenRed.position.set(-0.4, 2.18, 0.3);
      const sirenBlue = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.55, 0.2, 0.28)), sBlueMat);
      sirenBlue.position.set(0.4, 2.18, 0.3);

      const wheels: THREE.Mesh[] = [];
      for (const [wx, wz] of [
        [-0.98, 1.35],
        [0.98, 1.35],
        [-1.02, -1.55],
        [1.02, -1.55],
      ] as const) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.36, wz);
        wheels.push(w);
        g.add(w);
      }

      g.add(cab, wind, box, stripe, crossH, crossV, sirenRed, sirenBlue);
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
    playerHeading = 0
  ): CityStepEvents {
    let hitTraffic = false;
    let hitPolice = false;
    let impactDamage = 0;
    let policeRamDamage = 0;
    let nearestPoliceDist = 999;
    let policeEvaded = false;
    let hitPedestrian: CityStepEvents['hitPedestrian'] = null;

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;

    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;

    // 1. Update Sidewalk Pedestrians (distance-culled animations + EMS rescue waiting)
    for (let i = 0; i < this.activePedCap; i++) {
      const p = this.peds[i];
      if (p.knockedOutTimer > 0) {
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

        // Expressive Routine Procedural Limb Animations
        const act = p.routine.activity;
        p.phoneProp.visible = act === 'phone_check' || act === 'bus_wait';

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

        if (p.mixer) {
          const dPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
          if (dPlayer < 85) {
            const targetClip: 'idle' | 'walk' | 'run' = waitForCrosswalk
              ? 'idle'
              : routineStep.clipHint;
            if (p.currentClip !== targetClip) {
              const prevAct =
                p.currentClip === 'run' ? p.runAction : p.currentClip === 'walk' ? p.walkAction : p.idleAction;
              const nextAct =
                targetClip === 'run' ? p.runAction : targetClip === 'walk' ? p.walkAction : p.idleAction;
              if (nextAct && nextAct !== prevAct) {
                nextAct.reset().fadeIn(0.2).play();
                prevAct?.fadeOut(0.2);
              }
              p.currentClip = targetClip;
            }
            p.mixer.update(dt);
          }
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

        if (distPlayer < 3.65 && car.ramCooldown <= 0) {
          car.ramCooldown = 2.4;
          hitPolice = true;
          policeRamDamage += (wantedLevel >= 4 ? 14 : 8) + wantedLevel * 3;
          car.x -= Math.sin(car.heading) * 2.2;
          car.z -= Math.cos(car.heading) * 2.2;
          car.currentSpeed = 6;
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

      for (const w of car.glbWheels) {
        w.rotation.x -= car.currentSpeed * dt * 1.25;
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

        car.crashedTimer = 26;
        car.sparkTimer = 0.95;
        car.crashTiltZ = (Math.random() > 0.5 ? 1 : -1) * 0.16;
        car.heading += (Math.random() > 0.5 ? 1 : -1) * 0.65;
        car.x += (car.x - playerX) * 0.85;
        car.z += (car.z - playerZ) * 0.85;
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
            const desiredH = Math.atan2(dx, dz);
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
          const desiredH = Math.atan2(dx, dz);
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

    return { hitTraffic, hitPolice, impactDamage, policeRamDamage, nearestPoliceDist, policeEvaded, hitPedestrian };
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
