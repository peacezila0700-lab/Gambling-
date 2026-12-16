import * as THREE from 'three';
import { OUTFIT_CATALOG } from '../data/fashion';
import { assetLibrary, normalizeGltfRoot } from './assetLibrary';
import {
  CityBoxCollider,
  groundHeightAt,
  resolveCircleBuildingCollisions,
} from './cityCollisions';
import { ResourceTracker } from './playerController';
import { TrafficDensityLevel } from './rtxPipeline';
import { getCharacterFaceTexture, getStreetwearShirtTexture } from './streetwearTextures';

interface NpcPedestrian {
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
  x: number;
  z: number;
  heading: number;
  speed: number;
  phase: number;
  turnCooldown: number;
  staggerTimer: number;
  panicTimer: number;
  knockVx: number;
  knockVz: number;
  hp: number;
  knockedOutTimer: number;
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
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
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
}

export interface CityStepEvents {
  hitTraffic: boolean;
  hitPolice: boolean;
  impactDamage: number;
  policeRamDamage: number;
  nearestPoliceDist: number;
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

// Ground road network aligned 1:1 with threeScene.ts asphalt strips (left-hand Bangkok lanes!)
const GROUND_NS_ROADS = [-210, -140, -70, 0, 70, 102] as const;
const GROUND_EW_ROADS = [-210, -70, 0, 70, 140, 210] as const; // skips Z=-140 flyover ramp zone
const LANE_OFFSET = 4.2;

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
  private collisionCooldown = 0;
  private density: TrafficDensityLevel = 'high';
  private activePedCap = 38;
  private activeTrafficCap = 22;

  constructor(scene: THREE.Scene, tracker: ResourceTracker, isSoftwareGl = false) {
    this.spawnRandomPedestrians(scene, tracker, isSoftwareGl);
    this.spawnTrafficAndPolice(scene, tracker, isSoftwareGl);
    this.spawnFootPoliceOfficers(scene, tracker);
    if (isSoftwareGl) {
      this.setDensity('low');
    }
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
    const darkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.25 }));

    const skinMats = SKIN_TONES.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 })));
    const faceMats = SKIN_TONES.map((c) =>
      tracker.trackMat(new THREE.MeshStandardMaterial({ map: getCharacterFaceTexture(c), roughness: 0.55 }))
    );
    const hairMats = HAIR_COLORS.map((c) => tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })));

    // Sidewalks strictly outside 18m asphalt lanes (roads are rx +/- 9)
    const sidewalkXs = [-151.5, -81.5, -58.5, -12.5, 12.5, 58.5, 81.5, 113.5, 126];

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
      rightArm.add(rArmMesh);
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

      const sx = sidewalkXs[i % sidewalkXs.length] + ((i % 3) - 1) * 0.65;
      const sz = -170 + ((i * 31) % 340);
      const heading = i % 2 === 0 ? 0 : Math.PI;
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
        x: sx,
        z: sz,
        heading,
        speed: 1.55 + (i % 4) * 0.35,
        phase: i * 1.1,
        turnCooldown: 5 + (i % 7),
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
    const tailLightMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.4 }));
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

    // Thailand Left-Hand Traffic Lanes strictly on paved asphalt roads (never touching beach/ocean or BTS center pillars!)
    const lanes = [
      { axis: 'z' as const, fixed: -LANE_OFFSET, dir: 1 as const },
      { axis: 'z' as const, fixed: LANE_OFFSET, dir: -1 as const },
      { axis: 'z' as const, fixed: 70 - LANE_OFFSET, dir: 1 as const },
      { axis: 'z' as const, fixed: 70 + LANE_OFFSET, dir: -1 as const },
      { axis: 'z' as const, fixed: -70 - LANE_OFFSET, dir: 1 as const },
      { axis: 'z' as const, fixed: -70 + LANE_OFFSET, dir: -1 as const },
      { axis: 'z' as const, fixed: 102 - LANE_OFFSET, dir: 1 as const },
      { axis: 'x' as const, fixed: LANE_OFFSET, dir: 1 as const },
      { axis: 'x' as const, fixed: -LANE_OFFSET, dir: -1 as const },
      { axis: 'x' as const, fixed: 70 + LANE_OFFSET, dir: 1 as const },
      { axis: 'x' as const, fixed: -70 - LANE_OFFSET, dir: -1 as const },
      { axis: 'x' as const, fixed: 140 - LANE_OFFSET, dir: -1 as const },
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

      // Keep spawn coordinates strictly within valid paved roads (no spawning on beach or in ocean!)
      const span = lane.axis === 'x' ? -205 + ((i * 37) % 295) : -200 + ((i * 43) % 395);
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

      const carEntry: TrafficCar = {
        group,
        chassis,
        procShellParts,
        glbWheels: [],
        isPolice,
        sirenRed,
        sirenBlue,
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
    cameraPos?: THREE.Vector3
  ): CityStepEvents {
    let hitTraffic = false;
    let hitPolice = false;
    let impactDamage = 0;
    let policeRamDamage = 0;
    let nearestPoliceDist = 999;

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;

    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;

    // 1. Update Sidewalk Pedestrians (distance-culled animations + KO recovery)
    for (let i = 0; i < this.activePedCap; i++) {
      const p = this.peds[i];
      if (p.knockedOutTimer > 0) {
        p.knockedOutTimer = Math.max(0, p.knockedOutTimer - dt);
        p.x += p.knockVx * dt;
        p.z += p.knockVz * dt;
        p.knockVx *= Math.max(0, 1 - dt * 6);
        p.knockVz *= Math.max(0, 1 - dt * 6);
        p.group.rotation.x = THREE.MathUtils.lerp(p.group.rotation.x, -Math.PI / 2, Math.min(1, dt * 10));
        p.group.position.set(p.x, groundHeightAt(p.x, p.z, p.group.position.y) + 0.18, p.z);
        p.group.rotation.y = p.heading;
        if (p.knockedOutTimer <= 0) {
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
      } else {
        if (p.panicTimer > 0) p.panicTimer = Math.max(0, p.panicTimer - dt);
        const stepSpeed = p.panicTimer > 0 ? p.speed * 2.5 : p.speed;
        p.x += Math.sin(p.heading) * stepSpeed * dt;
        p.z += Math.cos(p.heading) * stepSpeed * dt;

        if (p.z > 205) {
          p.z = 205;
          p.heading = Math.PI;
        } else if (p.z < -205) {
          p.z = -205;
          p.heading = 0;
        }
        if (p.x > 128) p.x = 128;
        if (p.x < -160) p.x = -160;

        if (p.panicTimer <= 0) {
          p.turnCooldown -= dt;
          if (p.turnCooldown <= 0) {
            p.turnCooldown = 8 + (p.phase % 5);
            p.heading += Math.PI;
          }
        }

        p.phase += dt * stepSpeed * 3.4;
        const swing = Math.sin(p.phase) * (p.panicTimer > 0 ? 0.85 : 0.55);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = p.panicTimer > 0 ? -2.2 + swing * 0.4 : -swing * 0.7;
        p.rightArm.rotation.x = p.panicTimer > 0 ? -2.2 - swing * 0.4 : swing * 0.7;
      }

      if (p.mixer) {
        const dPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
        if (dPlayer < 85) {
          const targetClip: 'idle' | 'walk' | 'run' =
            p.staggerTimer > 0 ? 'idle' : p.panicTimer > 0 ? 'run' : 'walk';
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

      p.group.position.set(p.x, groundHeightAt(p.x, p.z, p.group.position.y), p.z);
      p.group.rotation.y = p.heading;
    }

    // 2. Update On-Foot Uniformed Thai Police Officers (with Real HP & Knock-Out!)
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
        off.knockVx *= Math.max(0, 1 - dt * 6);
        off.knockVz *= Math.max(0, 1 - dt * 6);
        off.leftArm.rotation.x = -1.2;
        off.rightArm.rotation.x = -1.2;
      } else if (wantedLevel >= 1 && !inVehicle) {
        if (distP > 95) {
          off.x = playerX + (dxP > 0 ? -26 : 26);
          off.z = playerZ + (dzP > 0 ? -24 : 24);
        } else {
          off.heading = Math.atan2(dxP, dzP);
          const sprintSpd = 6.2 + wantedLevel * 0.65;
          off.x += Math.sin(off.heading) * sprintSpd * dt;
          off.z += Math.cos(off.heading) * sprintSpd * dt;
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

      if (car.isPolice && wantedLevel >= 1) {
        if (car.sirenRed && car.sirenBlue) {
          const strobe = Math.sin(nowSec * 18) > 0;
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 4.8 : 0.2;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = strobe ? 0.2 : 4.8;
        }
        const desired = Math.atan2(playerX - car.x, playerZ - car.z);
        car.heading = lerpAngle(car.heading, desired, Math.min(1, dt * 5.5));
        const chaseSpeed = distPlayer > 2.6 ? 22 + wantedLevel * 3.5 : 13;
        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, chaseSpeed, dt * 4.8);
        car.x += Math.sin(car.heading) * car.currentSpeed * dt;
        car.z += Math.cos(car.heading) * car.currentSpeed * dt;

        if (buildingColliders.length > 0) {
          const col = resolveCircleBuildingCollisions(car.x, car.z, 1.75, buildingColliders);
          if (col.collided) {
            car.x = col.x;
            car.z = col.z;
            car.heading += Math.PI * 0.35;
          }
        }

        if (distPlayer < 3.65 && car.ramCooldown <= 0) {
          car.ramCooldown = 2.4;
          hitPolice = true;
          policeRamDamage += 8 + wantedLevel * 3;
          car.x -= Math.sin(car.heading) * 2.2;
          car.z -= Math.cos(car.heading) * 2.2;
          car.currentSpeed = 6;
        }
      } else {
        if (car.isPolice && car.sirenRed && car.sirenBlue) {
          (car.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
          (car.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
        }

        const fwdX = Math.sin(car.heading);
        const fwdZ = Math.cos(car.heading);

        // Yield cleanly if player or another vehicle is directly in our forward lane corridor
        let blockedAhead = false;
        const pDx = playerX - car.x;
        const pDz = playerZ - car.z;
        const pFwd = pDx * fwdX + pDz * fwdZ;
        const pSide = Math.abs(pDx * fwdZ - pDz * fwdX);
        if (pFwd > 0 && pFwd < 10.5 && pSide < 2.6) {
          blockedAhead = true;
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

        car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, blockedAhead ? 0 : car.baseSpeed, dt * 6);

        // Advance cleanly along lane & turn 90 deg at intersections without leaving asphalt roads
        if (car.axis === 'z') {
          car.x = THREE.MathUtils.lerp(car.x, car.laneFixed, Math.min(1, dt * 8));
          car.z += car.dir * car.currentSpeed * dt;

          if (car.turnCooldown <= 0 && !blockedAhead) {
            for (const rz of GROUND_EW_ROADS) {
              if (Math.abs(car.z - rz) < 1.35 && car.x <= 92 && car.x >= -205) {
                const newDir: 1 | -1 =
                  car.x > 75 ? -1 : car.x < -180 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                const targetLaneZ = newDir > 0 ? rz + LANE_OFFSET : rz - LANE_OFFSET;
                car.axis = 'x';
                car.dir = newDir;
                car.laneFixed = targetLaneZ;
                car.turnCooldown = 10 + (i % 5) * 2;
                break;
              }
            }
          }

          if (car.z > 215) car.z = -215;
          if (car.z < -215) car.z = 215;
          const targetH = car.dir > 0 ? 0 : Math.PI;
          car.heading = lerpAngle(car.heading, targetH, Math.min(1, dt * 10));
        } else {
          car.z = THREE.MathUtils.lerp(car.z, car.laneFixed, Math.min(1, dt * 8));
          car.x += car.dir * car.currentSpeed * dt;

          if (car.turnCooldown <= 0 && !blockedAhead) {
            for (const rx of GROUND_NS_ROADS) {
              if (Math.abs(car.x - rx) < 1.35) {
                const newDir: 1 | -1 =
                  car.z > 180 ? -1 : car.z < -180 ? 1 : (i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1;
                const targetLaneX = newDir > 0 ? rx - LANE_OFFSET : rx + LANE_OFFSET;
                car.axis = 'z';
                car.dir = newDir;
                car.laneFixed = targetLaneX;
                car.turnCooldown = 10 + (i % 5) * 2;
                break;
              }
            }
          }

          // Strict coastal boundary: never cross boardwalk/beach/ocean (max x = 104)
          if (car.x > 104) {
            car.axis = 'z';
            car.dir = 1;
            car.laneFixed = 102 - LANE_OFFSET;
            car.x = 102 - LANE_OFFSET;
            car.turnCooldown = 8;
          } else if (car.x < -215) {
            car.x = 98;
          }
          const targetH = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          car.heading = lerpAngle(car.heading, targetH, Math.min(1, dt * 10));
        }
      }

      for (const w of car.glbWheels) {
        w.rotation.x -= car.currentSpeed * dt * 1.25;
      }
      car.group.position.set(car.x, groundHeightAt(car.x, car.z, car.group.position.y), car.z);
      car.group.rotation.y = car.heading;

      // Player-vs-Traffic Collision
      const absPlayerSpd = Math.abs(playerSpeed);
      if (inVehicle && distPlayer < 3.55 && absPlayerSpd > 8.5 && this.collisionCooldown <= 0) {
        this.collisionCooldown = 1.6;
        const dmg = Math.min(42, Math.max(8, Math.round(absPlayerSpd * 0.95)));
        impactDamage = Math.max(impactDamage, dmg);
        if (car.isPolice) hitPolice = true;
        else hitTraffic = true;

        car.crashedTimer = 24;
        car.sparkTimer = 0.85;
        car.crashTiltZ = (Math.random() > 0.5 ? 1 : -1) * 0.16;
        car.heading += (Math.random() > 0.5 ? 1 : -1) * 0.65;
        car.x += (car.x - playerX) * 0.75;
        car.z += (car.z - playerZ) * 0.75;
        this.triggerPedPanicNear(car.x, car.z, 20);
      }
    }

    return { hitTraffic, hitPolice, impactDamage, policeRamDamage, nearestPoliceDist };
  }
}
