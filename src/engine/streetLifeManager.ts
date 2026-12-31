import * as THREE from 'three';
import { CityBoxCollider } from './cityCollisions';
import {
  queryMegaRoadField,
  CBD_BLOCK_SPACING_M,
  SUBURB_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  resolveWorldSafetyBoundaries,
  stepKnockbackWithCollisions,
} from './megaWorldCore';
import { PoliceAiState, stepPoliceUnitAI } from './policeAi';
import { buildSculptedVehicleRig, SculptedVehicleRig } from './sculptedVehicles';
import { ColliderSpatialIndex, computePedestrianLodState } from './perfUtils';
import { mergeUntexturedStaticMeshesWithVertexColors } from './meshBatchUtils';
import {
  applyPedestrianPairwiseSeparation,
  isPedestrianForbiddenZone,
  resolvePedestrianStep,
} from './pedestrianPhysics';
import {
  CITY_ROUTINE_ANCHORS,
  NpcRoutineState,
  createInitialNpcRoutine,
  resolveNpcSimLod,
  stepNpcRoutine,
} from './npcRoutines';
import type { WeatherType } from '../types/game';
import { ModelKey, assetLibrary, normalizeGltfRoot } from './assetLibrary';
import {
  CharacterSkeletalMixer,
  applyMorphTargetsSafe,
} from './characterAnimationController';

const STREET_NPC_GLB_ROSTER: readonly ModelKey[] = [
  'npc_woman_exec',
  'npc_civilian',
  'player_ceo',
  'player_street',
  'player_gangster',
  'player_rider',
  'npc_police',
];

interface FashionPreset {
  id: string;
  topColor: number;
  bottomColor: number;
  shoeColor: number;
  accentColor: number;
  hasJacket: boolean;
  hasSkirt: boolean;
  hasShorts: boolean;
  hasCap: boolean;
  hasHelmet: boolean;
  hasBackpack: boolean;
  hasShoulderBag: boolean;
  hairStyle: 'short' | 'bob' | 'ponytail' | 'bun';
  heightScale: number;
  shoulderScale: number;
}

const FASHION_PRESETS: readonly FashionPreset[] = [
  // 1. Siam Streetwear Oversized Tee + Cargo
  {
    id: 'street_cargo',
    topColor: 0xf8fafc,
    bottomColor: 0x3f4e3c,
    shoeColor: 0x0f172a,
    accentColor: 0x38bdf8,
    hasJacket: false,
    hasSkirt: false,
    hasShorts: false,
    hasCap: true,
    hasHelmet: false,
    hasBackpack: true,
    hasShoulderBag: false,
    hairStyle: 'short',
    heightScale: 1.02,
    shoulderScale: 1.04,
  },
  // 2. Silom Office Blazer + Slacks
  {
    id: 'office_blazer',
    topColor: 0x1e293b,
    bottomColor: 0x0f172a,
    shoeColor: 0x451a03,
    accentColor: 0xf1f5f9,
    hasJacket: true,
    hasSkirt: false,
    hasShorts: false,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: true,
    hairStyle: 'short',
    heightScale: 1.04,
    shoulderScale: 1.02,
  },
  // 3. Sukhumvit Café Crop Top + Pleated Skirt
  {
    id: 'cafe_skirt',
    topColor: 0xfda4af,
    bottomColor: 0x1e293b,
    shoeColor: 0xf8fafc,
    accentColor: 0xfef08a,
    hasJacket: false,
    hasSkirt: true,
    hasShorts: false,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: true,
    hairStyle: 'ponytail',
    heightScale: 0.94,
    shoulderScale: 0.88,
  },
  // 4. Oversized Hoodie + Joggers
  {
    id: 'hoodie_jogger',
    topColor: 0x4338ca,
    bottomColor: 0x334155,
    shoeColor: 0xef4444,
    accentColor: 0xe2e8f0,
    hasJacket: true,
    hasSkirt: false,
    hasShorts: false,
    hasCap: true,
    hasHelmet: false,
    hasBackpack: true,
    hasShoulderBag: false,
    hairStyle: 'short',
    heightScale: 1.0,
    shoulderScale: 1.05,
  },
  // 5. Thai University Student (White Shirt + Dark Skirt/Trousers)
  {
    id: 'uni_student',
    topColor: 0xf8fafc,
    bottomColor: 0x111827,
    shoeColor: 0xf8fafc,
    accentColor: 0x92400e,
    hasJacket: false,
    hasSkirt: true,
    hasShorts: false,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: true,
    hairStyle: 'bob',
    heightScale: 0.93,
    shoulderScale: 0.87,
  },
  // 6. Tropical Linen Resort Shirt + Shorts
  {
    id: 'linen_resort',
    topColor: 0x99f6e4,
    bottomColor: 0xd6c7b2,
    shoeColor: 0x78350f,
    accentColor: 0x0f766e,
    hasJacket: false,
    hasSkirt: false,
    hasShorts: true,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: false,
    hairStyle: 'short',
    heightScale: 1.01,
    shoulderScale: 1.0,
  },
  // 7. Bangkok Delivery Rider Jacket + Helmet
  {
    id: 'delivery_rider',
    topColor: 0x16a34a,
    bottomColor: 0x1f2937,
    shoeColor: 0x111827,
    accentColor: 0xfacc15,
    hasJacket: true,
    hasSkirt: false,
    hasShorts: false,
    hasCap: false,
    hasHelmet: true,
    hasBackpack: true,
    hasShoulderBag: false,
    hairStyle: 'short',
    heightScale: 1.0,
    shoulderScale: 1.03,
  },
  // 8. Lumphini Athleisure Jogger
  {
    id: 'athleisure_jogger',
    topColor: 0x0ea5e9,
    bottomColor: 0x0f172a,
    shoeColor: 0x22d3ee,
    accentColor: 0xf8fafc,
    hasJacket: false,
    hasSkirt: false,
    hasShorts: true,
    hasCap: true,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: false,
    hairStyle: 'ponytail',
    heightScale: 0.96,
    shoulderScale: 0.92,
  },
  // 9. Denim Jacket + Vintage Jeans
  {
    id: 'denim_street',
    topColor: 0x2563eb,
    bottomColor: 0x1e3a8a,
    shoeColor: 0xfef3c7,
    accentColor: 0xf97316,
    hasJacket: true,
    hasSkirt: false,
    hasShorts: false,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: true,
    hasShoulderBag: false,
    hairStyle: 'bun',
    heightScale: 0.98,
    shoulderScale: 0.96,
  },
  // 10. Elegant Sundress / Boutique Look
  {
    id: 'boutique_dress',
    topColor: 0xf59e0b,
    bottomColor: 0xd97706,
    shoeColor: 0xfde68a,
    accentColor: 0xffffff,
    hasJacket: false,
    hasSkirt: true,
    hasShorts: false,
    hasCap: false,
    hasHelmet: false,
    hasBackpack: false,
    hasShoulderBag: true,
    hairStyle: 'bun',
    heightScale: 0.95,
    shoulderScale: 0.89,
  },
];

const SKIN_TONES = [0xf2ccb2, 0xe8bc9b, 0xdca57e, 0xc78d64, 0xf7d8c4];
const HAIR_TONES = [0x141418, 0x291d14, 0x4a3121, 0x1e293b, 0x6b4423];

interface ArticulatedPedRig {
  root: THREE.Group;
  hipsPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  phoneProp: THREE.Mesh;
}

interface StreetPed {
  rig: ArticulatedPedRig;
  glbRoot: THREE.Group | null;
  glbMixer: CharacterSkeletalMixer | null;
  glbMorphMeshes: THREE.Mesh[];
  worldX: number;
  worldY: number;
  worldZ: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  baseSpeed: number;
  lastMoveSpeed: number;
  routine: NpcRoutineState;
  walkPhase: number;
  hitCooldown: number;
  terrainTimer: number;
  dodgeShift: number;
}

interface ActivePoliceUnit {
  rig: SculptedVehicleRig;
  redLamp: THREE.Mesh;
  blueLamp: THREE.Mesh;
  redMat: THREE.MeshStandardMaterial;
  blueMat: THREE.MeshStandardMaterial;
  worldX: number;
  worldY: number;
  worldZ: number;
  heading: number;
  speed: number;
  aiState: PoliceAiState;
  searchTimerSec: number;
  stuckTimerSec: number;
  suspicionLevel: number;
  arrestProgress: number;
  ramCooldown: number;
  knockVx: number;
  knockVz: number;
  knockYawVel: number;
  knockTimer: number;
  shotCooldown: number;
  arrestHoldSec: number;
  lastKnownX: number;
  lastKnownZ: number;
  active: boolean;
}

export interface PoliceRamImpact {
  normalX: number;
  normalZ: number;
  overlap: number;
  otherX: number;
  otherZ: number;
  otherVx: number;
  otherVz: number;
  massRatio: number;
}

export interface StreetLifeUpdateResult {
  policeRamDamage: number;
  ramImpact: PoliceRamImpact | null;
  nearestPoliceDist: number;
  policeEvaded: boolean;
  policeArrested: boolean;
  tireShot: {
    wheelIndex: 0 | 1 | 2 | 3;
    damage: number;
  } | null;
  pedHit: {
    fatal: boolean;
    impactKmH: number;
    noteTh: string;
    wantedIncrease: number;
  } | null;
}

export class StreetLifeManager {
  public readonly root = new THREE.Group();
  private readonly peds: StreetPed[] = [];
  private readonly police: ActivePoliceUnit[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly prevWantedRef = { value: 0 };
  private readonly heli: {
    root: THREE.Group;
    mainRotor: THREE.Group;
    tailRotor: THREE.Group;
    redMat: THREE.MeshStandardMaterial;
    blueMat: THREE.MeshStandardMaterial;
    spotCone: THREE.Mesh;
    worldX: number;
    worldY: number;
    worldZ: number;
    orbitAngle: number;
    shotCooldown: number;
    active: boolean;
  };
  private readonly tracers: Array<{
    mesh: THREE.Mesh;
    lifeSec: number;
    maxLifeSec: number;
  }> = [];
  private readonly isMobile: boolean;
  private readonly isSoftwareGl: boolean;

  constructor(
    parent: THREE.Group,
    isSoftwareGl: boolean,
    opts?: { isMobile?: boolean; maxPeds?: number }
  ) {
    parent.add(this.root);
    this.isMobile = Boolean(opts?.isMobile);
    this.isSoftwareGl = Boolean(isSoftwareGl);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.ownedMats.push(m);
      return m;
    };

    // Shared clean sculpted human geometries (zero Mixamo clones, 100% free & 60 FPS on mobile!)
    const shared = {
      pelvisGeo: trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.19)),
      torsoGeo: trackGeo(new THREE.CylinderGeometry(0.18, 0.145, 0.46, 10)),
      chestGeo: trackGeo(new THREE.BoxGeometry(0.36, 0.34, 0.2)),
      jacketLapelGeo: trackGeo(new THREE.BoxGeometry(0.39, 0.38, 0.22)),
      neckGeo: trackGeo(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 8)),
      headGeo: trackGeo(new THREE.SphereGeometry(0.12, 12, 10)),
      hairCapGeo: trackGeo(new THREE.SphereGeometry(0.126, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairBobGeo: trackGeo(new THREE.CylinderGeometry(0.13, 0.145, 0.2, 10)),
      hairBunGeo: trackGeo(new THREE.SphereGeometry(0.062, 8, 8)),
      hairTailGeo: trackGeo(new THREE.ConeGeometry(0.05, 0.22, 8)),
      capCrownGeo: trackGeo(new THREE.SphereGeometry(0.128, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      capBrimGeo: trackGeo(new THREE.BoxGeometry(0.17, 0.018, 0.12)),
      helmetGeo: trackGeo(new THREE.SphereGeometry(0.148, 12, 10)),
      visorGeo: trackGeo(new THREE.BoxGeometry(0.22, 0.075, 0.1)),
      upperArmGeo: trackGeo(new THREE.CylinderGeometry(0.048, 0.042, 0.28, 8)),
      forearmGeo: trackGeo(new THREE.CylinderGeometry(0.04, 0.033, 0.26, 8)),
      handGeo: trackGeo(new THREE.SphereGeometry(0.036, 8, 6)),
      thighGeo: trackGeo(new THREE.CylinderGeometry(0.074, 0.058, 0.39, 8)),
      shinGeo: trackGeo(new THREE.CylinderGeometry(0.054, 0.042, 0.38, 8)),
      shoeGeo: trackGeo(new THREE.BoxGeometry(0.092, 0.068, 0.22)),
      skirtGeo: trackGeo(new THREE.CylinderGeometry(0.155, 0.23, 0.38, 12)),
      backpackGeo: trackGeo(new THREE.BoxGeometry(0.27, 0.34, 0.14)),
      shoulderBagGeo: trackGeo(new THREE.BoxGeometry(0.1, 0.22, 0.26)),
      strapGeo: trackGeo(new THREE.BoxGeometry(0.035, 0.42, 0.23)),
      phoneGeo: trackGeo(new THREE.BoxGeometry(0.065, 0.12, 0.012)),
      eyeGeo: trackGeo(new THREE.SphereGeometry(0.012, 6, 6)),
    };

    const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
    const visorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.12, metalness: 0.75 }));
    const phoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      })
    );

    const matPool = new Map<string, THREE.MeshStandardMaterial>();
    const getPooledMat = (colorVal: number | THREE.Color, roughness: number): THREE.MeshStandardMaterial => {
      const hex = colorVal instanceof THREE.Color ? colorVal.getHex() : colorVal;
      const key = `${hex}_${Math.round(roughness * 100)}`;
      let mat = matPool.get(key);
      if (!mat) {
        mat = trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness }));
        matPool.set(key, mat);
      }
      return mat;
    };
    const pedVertexMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.68,
      })
    );

    const buildFashionPedRig = (index: number): ArticulatedPedRig => {
      const preset = FASHION_PRESETS[index % FASHION_PRESETS.length];
      const skinColor = SKIN_TONES[(index * 3 + 1) % SKIN_TONES.length];
      const hairColor = HAIR_TONES[(index * 2) % HAIR_TONES.length];

      // Subtle color variation so even repeated presets look unique
      const topCol = new THREE.Color(preset.topColor);
      if (index >= FASHION_PRESETS.length) {
        topCol.offsetHSL(((index * 0.13) % 0.4) - 0.2, 0.04, 0.02);
      }

      const skinMat = getPooledMat(skinColor, 0.62);
      const hairMat = getPooledMat(hairColor, 0.75);
      const topMat = getPooledMat(topCol, 0.68);
      const bottomMat = getPooledMat(preset.bottomColor, 0.74);
      const shoeMat = getPooledMat(preset.shoeColor, 0.52);
      const accentMat = getPooledMat(preset.accentColor, 0.5);

      const pedRoot = new THREE.Group();
      const hipsPivot = new THREE.Group();
      hipsPivot.position.y = 0.88;
      pedRoot.add(hipsPivot);

      const pelvis = new THREE.Mesh(shared.pelvisGeo, bottomMat);
      pelvis.position.y = 0.02;
      hipsPivot.add(pelvis);

      if (preset.hasSkirt) {
        const skirt = new THREE.Mesh(shared.skirtGeo, bottomMat);
        skirt.position.y = -0.14;
        hipsPivot.add(skirt);
      }

      const torsoPivot = new THREE.Group();
      torsoPivot.position.y = 0.08;
      hipsPivot.add(torsoPivot);

      const torso = new THREE.Mesh(shared.torsoGeo, topMat);
      torso.position.y = 0.24;
      torso.scale.set(preset.shoulderScale, 1, 0.78);
      torsoPivot.add(torso);

      if (preset.hasJacket) {
        const jacket = new THREE.Mesh(shared.jacketLapelGeo, topMat);
        jacket.position.set(0, 0.27, 0);
        jacket.scale.set(preset.shoulderScale, 1, 0.94);
        const innerShirt = new THREE.Mesh(shared.chestGeo, accentMat);
        innerShirt.position.set(0, 0.27, 0.025);
        innerShirt.scale.set(0.42, 0.96, 0.95);
        torsoPivot.add(jacket, innerShirt);
      }

      if (preset.hasBackpack) {
        const pack = new THREE.Mesh(shared.backpackGeo, accentMat);
        pack.position.set(0, 0.26, -0.15);
        torsoPivot.add(pack);
      } else if (preset.hasShoulderBag) {
        const bag = new THREE.Mesh(shared.shoulderBagGeo, accentMat);
        bag.position.set(0.22, -0.02, -0.02);
        const strap = new THREE.Mesh(shared.strapGeo, accentMat);
        strap.position.set(0.14, 0.24, 0);
        strap.rotation.z = 0.34;
        torsoPivot.add(bag, strap);
      }

      // Neck & Head
      const headPivot = new THREE.Group();
      headPivot.position.y = 0.48;
      torsoPivot.add(headPivot);

      const neck = new THREE.Mesh(shared.neckGeo, skinMat);
      neck.position.y = 0.04;
      const head = new THREE.Mesh(shared.headGeo, skinMat);
      head.position.y = 0.16;
      head.scale.set(0.95, 1.06, 0.98);
      const eyeL = new THREE.Mesh(shared.eyeGeo, eyeMat);
      eyeL.position.set(-0.042, 0.175, 0.105);
      const eyeR = new THREE.Mesh(shared.eyeGeo, eyeMat);
      eyeR.position.set(0.042, 0.175, 0.105);
      headPivot.add(neck, head, eyeL, eyeR);

      if (preset.hasHelmet) {
        const helmet = new THREE.Mesh(shared.helmetGeo, topMat);
        helmet.position.y = 0.17;
        const visor = new THREE.Mesh(shared.visorGeo, visorMat);
        visor.position.set(0, 0.17, 0.1);
        headPivot.add(helmet, visor);
      } else {
        const hairCap = new THREE.Mesh(shared.hairCapGeo, hairMat);
        hairCap.position.y = 0.17;
        headPivot.add(hairCap);
        if (preset.hairStyle === 'bob') {
          const bob = new THREE.Mesh(shared.hairBobGeo, hairMat);
          bob.position.set(0, 0.11, -0.02);
          headPivot.add(bob);
        } else if (preset.hairStyle === 'ponytail') {
          const tail = new THREE.Mesh(shared.hairTailGeo, hairMat);
          tail.position.set(0, 0.12, -0.15);
          tail.rotation.x = 0.45;
          headPivot.add(tail);
        } else if (preset.hairStyle === 'bun') {
          const bun = new THREE.Mesh(shared.hairBunGeo, hairMat);
          bun.position.set(0, 0.28, -0.06);
          headPivot.add(bun);
        }
        if (preset.hasCap) {
          const crown = new THREE.Mesh(shared.capCrownGeo, accentMat);
          crown.position.y = 0.185;
          const brim = new THREE.Mesh(shared.capBrimGeo, accentMat);
          brim.position.set(0, 0.215, 0.11);
          headPivot.add(crown, brim);
        }
      }

      // Arms (with articulated elbow pivots)
      const makeArm = (side: -1 | 1, withPhone: boolean) => {
        const shoulderPivot = new THREE.Group();
        shoulderPivot.position.set(side * 0.21 * preset.shoulderScale, 0.43, 0);
        const upperArm = new THREE.Mesh(shared.upperArmGeo, preset.hasJacket ? topMat : topMat);
        upperArm.position.y = -0.13;
        shoulderPivot.add(upperArm);

        const forearmPivot = new THREE.Group();
        forearmPivot.position.y = -0.27;
        const forearm = new THREE.Mesh(shared.forearmGeo, preset.hasJacket ? topMat : skinMat);
        forearm.position.y = -0.12;
        const hand = new THREE.Mesh(shared.handGeo, skinMat);
        hand.position.y = -0.25;
        forearmPivot.add(forearm, hand);

        let phone: THREE.Mesh | null = null;
        if (withPhone) {
          phone = new THREE.Mesh(shared.phoneGeo, phoneMat);
          phone.position.set(0, -0.24, 0.045);
          phone.rotation.x = -0.45;
          phone.visible = false;
          forearmPivot.add(phone);
        }
        shoulderPivot.add(forearmPivot);
        torsoPivot.add(shoulderPivot);
        return { shoulderPivot, forearmPivot, phone };
      };

      const leftArm = makeArm(-1, false);
      const rightArm = makeArm(1, true);

      // Legs (with articulated knee pivots)
      const makeLeg = (side: -1 | 1) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.1, -0.03, 0);
        const thighMat = preset.hasSkirt ? skinMat : bottomMat;
        const thigh = new THREE.Mesh(shared.thighGeo, thighMat);
        thigh.position.y = -0.19;
        legPivot.add(thigh);

        const shinPivot = new THREE.Group();
        shinPivot.position.y = -0.39;
        const shinMat = preset.hasSkirt || preset.hasShorts ? skinMat : bottomMat;
        const shin = new THREE.Mesh(shared.shinGeo, shinMat);
        shin.position.y = -0.19;
        const shoe = new THREE.Mesh(shared.shoeGeo, shoeMat);
        shoe.position.set(0, -0.39, 0.04);
        shinPivot.add(shin, shoe);
        legPivot.add(shinPivot);
        hipsPivot.add(legPivot);
        return { legPivot, shinPivot };
      };

      const leftLeg = makeLeg(-1);
      const rightLeg = makeLeg(1);

      pedRoot.scale.setScalar(preset.heightScale);
      eyeL.visible = false;
      eyeR.visible = false;

      // Collapse multi-part static meshes per articulated joint into 1 vertex-colored draw call
      const mergedHips = mergeUntexturedStaticMeshesWithVertexColors(hipsPivot, pedVertexMat, {
        recursive: false,
        skip: new Set<THREE.Object3D>([torsoPivot, leftLeg.legPivot, rightLeg.legPivot]),
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      const mergedTorso = mergeUntexturedStaticMeshesWithVertexColors(torsoPivot, pedVertexMat, {
        recursive: false,
        skip: new Set<THREE.Object3D>([headPivot, leftArm.shoulderPivot, rightArm.shoulderPivot]),
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      const mergedHead = mergeUntexturedStaticMeshesWithVertexColors(headPivot, pedVertexMat, {
        recursive: false,
        skip: new Set<THREE.Object3D>([eyeL, eyeR]),
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      mergeUntexturedStaticMeshesWithVertexColors(leftArm.forearmPivot, pedVertexMat, {
        recursive: false,
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      mergeUntexturedStaticMeshesWithVertexColors(rightArm.forearmPivot, pedVertexMat, {
        recursive: false,
        skip: rightArm.phone ? new Set<THREE.Object3D>([rightArm.phone]) : undefined,
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      const mergedLeftShin = mergeUntexturedStaticMeshesWithVertexColors(leftLeg.shinPivot, pedVertexMat, {
        recursive: false,
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });
      const mergedRightShin = mergeUntexturedStaticMeshesWithVertexColors(rightLeg.shinPivot, pedVertexMat, {
        recursive: false,
        castShadow: false,
        receiveShadow: false,
        trackGeo,
        disposeSourceGeos: false,
      });

      // Cast shadows only from primary body silhouette meshes (disabled on mobile/software_gl)
      if (!isSoftwareGl && !this.isMobile) {
        const silhouetteGeos = new Set<THREE.BufferGeometry>([
          shared.pelvisGeo,
          shared.torsoGeo,
          shared.headGeo,
          shared.thighGeo,
          shared.shinGeo,
          shared.skirtGeo,
        ]);
        const mergedShadowSet = new Set<THREE.Object3D>();
        if (mergedHips) mergedShadowSet.add(mergedHips);
        if (mergedTorso) mergedShadowSet.add(mergedTorso);
        if (mergedHead) mergedShadowSet.add(mergedHead);
        if (mergedLeftShin) mergedShadowSet.add(mergedLeftShin);
        if (mergedRightShin) mergedShadowSet.add(mergedRightShin);
        pedRoot.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.isMesh) {
            const casts = mergedShadowSet.has(m) || silhouetteGeos.has(m.geometry);
            m.castShadow = casts;
            m.receiveShadow = casts;
          }
        });
      }

      return {
        root: pedRoot,
        hipsPivot,
        torsoPivot,
        headPivot,
        leftArmPivot: leftArm.shoulderPivot,
        rightArmPivot: rightArm.shoulderPivot,
        leftForearmPivot: leftArm.forearmPivot,
        rightForearmPivot: rightArm.forearmPivot,
        leftLegPivot: leftLeg.legPivot,
        rightLegPivot: rightLeg.legPivot,
        leftShinPivot: leftLeg.shinPivot,
        rightShinPivot: rightLeg.shinPivot,
        eyeL,
        eyeR,
        phoneProp: rightArm.phone!,
      };
    };

    // 1. Spawn Diverse Everyday Pedestrians (realistic rigged CC0 GLBs up close + procedural LOD far away!)
    const pedCount = isSoftwareGl
      ? 6
      : this.isMobile
      ? Math.min(10, opts?.maxPeds ?? 10)
      : Math.min(22, opts?.maxPeds ?? 22);
    const maxGlbPeds = isSoftwareGl || this.isMobile ? 0 : 3;
    const glbRoster: readonly ModelKey[] = isSoftwareGl
      ? ['npc_woman_exec', 'npc_civilian']
      : STREET_NPC_GLB_ROSTER;
    for (let i = 0; i < pedCount; i++) {
      const rig = buildFashionPedRig(i);
      this.root.add(rig.root);

      const pedEntry: StreetPed = {
        rig,
        glbRoot: null,
        glbMixer: null,
        glbMorphMeshes: [],
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        axis: i % 2 === 0 ? 'z' : 'x',
        dir: i % 4 < 2 ? 1 : -1,
        baseSpeed: 1.25 + (i % 5) * 0.16,
        lastMoveSpeed: 1.35,
        routine: createInitialNpcRoutine(i, i % 7 === 0),
        walkPhase: (i * 1.13) % (Math.PI * 2),
        hitCooldown: 0,
        terrainTimer: (i % 10) * 0.03,
        dodgeShift: 0,
      };
      this.placePedAround(pedEntry, -4.2, 115, i, true);
      this.peds.push(pedEntry);

      // Defer & stagger hero street pedestrian GLB upgrades so the player's vehicle GLB loads first without bandwidth contention
      if (i < maxGlbPeds) {
        const modelKey = glbRoster[i % glbRoster.length];
        const targetHeight = modelKey === 'npc_woman_exec' ? 1.66 : 1.72 + (i % 3) * 0.03;
        const delayMs = 1600 + i * 350;
        const tid = window.setTimeout(() => {
          if (this.disposed) return;
          void assetLibrary.cloneModel(modelKey, true).then((loaded) => {
            if (!loaded || this.disposed) return;
            const wrapper = normalizeGltfRoot(loaded.root, targetHeight, 'height');
            const morphMeshes: THREE.Mesh[] = [];
            wrapper.traverse((child) => {
              const m = child as THREE.Mesh;
              if (!m.isMesh) return;
              m.castShadow = !isSoftwareGl && !this.isMobile;
              m.receiveShadow = !isSoftwareGl && !this.isMobile;
              m.frustumCulled = false;
              if (m.morphTargetDictionary && m.morphTargetInfluences) {
                morphMeshes.push(m);
              }
            });
            const mixer = new CharacterSkeletalMixer(loaded.root, loaded.animations);
            if (!mixer.hasClips()) {
              mixer.dispose();
              return;
            }
            wrapper.visible = false;
            this.root.add(wrapper);
            pedEntry.glbRoot = wrapper;
            pedEntry.glbMixer = mixer;
            pedEntry.glbMorphMeshes = morphMeshes;
          });
        }, delayMs);
        this.npcGlbTimers.push(tid);
      }
    }

    // 2. Active Police Pursuit Units (spawn on roads & pursue with red/blue strobing lightbars!)
    const barBaseGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.08, 0.28));
    const barBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.6 }));
    const lampGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.1, 0.24));
    const doorBadgeGeo = trackGeo(new THREE.BoxGeometry(1.92, 0.42, 1.25));
    const doorBadgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));

    const unitCount = isSoftwareGl ? 3 : 6;
    for (let i = 0; i < unitCount; i++) {
      const rig = buildSculptedVehicleRig('#0f172a', 'sedan', `โล่ 19${i + 1}`);
      const badge = new THREE.Mesh(doorBadgeGeo, doorBadgeMat);
      badge.position.set(0, 0.52, 0.1);
      rig.chassisGroup.add(badge);

      const barBase = new THREE.Mesh(barBaseGeo, barBaseMat);
      barBase.position.set(0, 1.52, -0.15);
      const redMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.0 })
      );
      const blueMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.2 })
      );
      const redLamp = new THREE.Mesh(lampGeo, redMat);
      redLamp.position.set(-0.34, 1.56, -0.15);
      const blueLamp = new THREE.Mesh(lampGeo, blueMat);
      blueLamp.position.set(0.34, 1.56, -0.15);
      rig.chassisGroup.add(barBase, redLamp, blueLamp);

      rig.root.visible = false;
      this.root.add(rig.root);

      if (!isSoftwareGl) {
        void assetLibrary.cloneModel('police_car', false).then((loaded) => {
          if (!loaded || this.disposed) return;
          const glbCar = normalizeGltfRoot(loaded.root, 4.45, 'length');
          glbCar.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
          rig.chassisGroup.children.forEach((child) => {
            if (child !== barBase && child !== redLamp && child !== blueLamp) {
              child.visible = false;
            }
          });
          rig.wheels.forEach((w) => {
            w.pivot.visible = false;
          });
          barBase.position.y = 1.62;
          redLamp.position.y = 1.66;
          blueLamp.position.y = 1.66;
          rig.chassisGroup.add(glbCar);
        });
      }

      this.police.push({
        rig,
        redLamp,
        blueLamp,
        redMat,
        blueMat,
        worldX: -4.2,
        worldY: 0,
        worldZ: 170,
        heading: 0,
        speed: 14,
        aiState: 'patrol',
        searchTimerSec: 0,
        stuckTimerSec: 0,
        suspicionLevel: 0,
        arrestProgress: 0,
        ramCooldown: 0,
        knockVx: 0,
        knockVz: 0,
        knockYawVel: 0,
        knockTimer: 0,
        shotCooldown: 1.5,
        arrestHoldSec: 0,
        lastKnownX: -4.2,
        lastKnownZ: 170,
        active: false,
      });
    }

    // 3. Build 3D Police Pursuit Helicopter (spawns at wantedLevel >= 3!)
    const heliRoot = new THREE.Group();
    const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.55 }));
    const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.2 }));
    const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.85, transparent: true, opacity: 0.72 }));
    const rotorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 }));
    const heliRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.5 }));
    const heliBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.3 }));

    const fuselage = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.95, 2.8, 8, 12)), hullMat);
    fuselage.rotation.x = Math.PI * 0.5;
    const whiteBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.36, 2.4)), stripeMat);
    whiteBand.position.set(0, 0.05, 0.2);
    const cockpit = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.9, 12, 10)), glassMat);
    cockpit.scale.set(0.96, 0.78, 1.15);
    cockpit.position.set(0, 0.14, 1.65);

    const tailBoom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.45, 4.6)), hullMat);
    tailBoom.position.set(0, 0.18, -3.5);
    const tailFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 1.35, 0.95)), stripeMat);
    tailFin.position.set(0, 0.75, -5.6);

    const skidGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 3.6));
    const skidL = new THREE.Mesh(skidGeo, rotorMat);
    skidL.position.set(-0.95, -1.05, 0.2);
    const skidR = new THREE.Mesh(skidGeo, rotorMat);
    skidR.position.set(0.95, -1.05, 0.2);
    const strutGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.75, 0.12));
    for (const sx of [-0.85, 0.85]) {
      for (const sz of [-0.7, 1.0]) {
        const st = new THREE.Mesh(strutGeo, rotorMat);
        st.position.set(sx, -0.68, sz);
        heliRoot.add(st);
      }
    }

    const heliRed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), heliRedMat);
    heliRed.position.set(-0.95, -0.35, 0.2);
    const heliBlue = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), heliBlueMat);
    heliBlue.position.set(0.95, -0.35, 0.2);

    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.25, 0);
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 0.45, 8)), rotorMat);
    const bladeGeo = trackGeo(new THREE.BoxGeometry(9.6, 0.06, 0.34));
    const bladeA = new THREE.Mesh(bladeGeo, rotorMat);
    bladeA.position.y = 0.22;
    const bladeB = new THREE.Mesh(bladeGeo, rotorMat);
    bladeB.position.y = 0.22;
    bladeB.rotation.y = Math.PI * 0.5;
    mainRotor.add(mast, bladeA, bladeB);

    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.22, 0.72, -5.65);
    const tBladeGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.45, 0.16));
    const tBlade = new THREE.Mesh(tBladeGeo, stripeMat);
    tailRotor.add(tBlade);

    // Volumetric white searchlight beam sweeping down from nose onto player!
    const spotConeGeo = trackGeo(new THREE.ConeGeometry(4.8, 34, 16, 1, true));
    spotConeGeo.translate(0, -17, 0);
    const spotConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const spotCone = new THREE.Mesh(spotConeGeo, spotConeMat);
    spotCone.position.set(0, -0.8, 1.6);

    heliRoot.add(fuselage, whiteBand, cockpit, tailBoom, tailFin, skidL, skidR, heliRed, heliBlue, mainRotor, tailRotor, spotCone);
    heliRoot.visible = false;
    this.root.add(heliRoot);

    this.heli = {
      root: heliRoot,
      mainRotor,
      tailRotor,
      redMat: heliRedMat,
      blueMat: heliBlueMat,
      spotCone,
      worldX: 0,
      worldY: 36,
      worldZ: 0,
      orbitAngle: 0,
      shotCooldown: 2.2,
      active: false,
    };

    // 4. Pool of visible 3D gunfire tracer bullets (zero runtime GC allocation!)
    const tracerGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 6));
    tracerGeo.rotateX(Math.PI * 0.5);
    const tracerMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 })
    );
    for (let t = 0; t < 6; t++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false;
      this.root.add(m);
      this.tracers.push({ mesh: m, lifeSec: 0, maxLifeSec: 0.18 });
    }
  }

  private spawnTracer(fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number, originX: number, originZ: number) {
    const slot = this.tracers.find((t) => t.lifeSec <= 0) ?? this.tracers[0];
    if (!slot) return;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    const len = Math.max(1.5, Math.hypot(dx, dy, dz));
    slot.mesh.position.set(
      (fromX + toX) * 0.5 - originX,
      (fromY + toY) * 0.5,
      (fromZ + toZ) * 0.5 - originZ
    );
    slot.mesh.scale.set(1, 1, Math.min(len, 18));
    slot.mesh.lookAt(toX - originX, toY, toZ - originZ);
    slot.mesh.visible = true;
    slot.lifeSec = slot.maxLifeSec;
  }

  private placePedAround(ped: StreetPed, px: number, pz: number, seed: number, initial: boolean) {
    const inCbd = Math.max(Math.abs(px), Math.abs(pz)) < CBD_HALF_EXTENT_M;
    const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
    const spread = initial ? 14 + (seed % 6) * 13 : 68 + (seed % 5) * 14;

    for (let attempt = 0; attempt < 8; attempt++) {
      const s = seed + attempt * 11;
      if (ped.axis === 'z') {
        const roadX = Math.round(px / spacing) * spacing;
        const sidewalkOffset = roadX === 0 ? 14.2 : 12.2;
        const side = s % 2 === 0 ? 1 : -1;
        ped.worldX = roadX + side * sidewalkOffset;
        ped.worldZ = pz + (initial ? (s % 2 === 0 ? 1 : -1) * spread : -ped.dir * spread);
      } else {
        const roadZ = Math.round(pz / spacing) * spacing;
        const sidewalkOffset = roadZ === 0 ? 14.2 : 12.2;
        const side = s % 2 === 0 ? 1 : -1;
        ped.worldZ = roadZ + side * sidewalkOffset;
        ped.worldX = px + (initial ? (s % 2 === 0 ? 1 : -1) * spread : -ped.dir * spread);
      }

      if (Math.hypot(ped.worldX, ped.worldZ) < 46) {
        ped.worldZ += ped.worldZ >= 0 ? 52 : -52;
      }

      // NEVER spawn pedestrians on suspension bridges, ramps, tollways, motorways, causeways, or water!
      if (!isPedestrianForbiddenZone(ped.worldX, ped.worldZ, 0)) {
        const rq = queryMegaRoadField(ped.worldX, ped.worldZ, 0);
        ped.worldY = Math.max(0.16, rq.groundY);
        ped.rig.root.visible = true;
        return;
      }
      ped.axis = ped.axis === 'z' ? 'x' : 'z';
    }
    // Player is currently far out over water/bridge: hide pedestrian cleanly until back on dry city ground!
    ped.worldX = 0;
    ped.worldZ = 115;
    ped.worldY = 0.16;
    ped.rig.root.visible = false;
  }

  private animatePedestrian(ped: StreetPed, dt: number, nowSec: number, closeForFace: boolean) {
    const r = ped.rig;
    r.eyeL.visible = closeForFace;
    r.eyeR.visible = closeForFace;
    // Lightweight LOD-aware natural eye blink (zero extra draw calls)
    if (closeForFace) {
      const cycle = (nowSec + ped.walkPhase * 1.7) % 4.3;
      const blinkScale = cycle > 4.16 ? 0.14 : 1.0;
      r.eyeL.scale.y = blinkScale;
      r.eyeR.scale.y = blinkScale;
    } else if (r.eyeL.scale.y !== 1.0) {
      r.eyeL.scale.y = 1.0;
      r.eyeR.scale.y = 1.0;
    }
    const act = ped.routine.activity;
    if (act === 'phone_check') {
      r.phoneProp.visible = true;
      const breath = Math.sin(nowSec * 2.1 + ped.walkPhase) * 0.012;
      r.hipsPivot.position.y = 0.88 + breath;
      r.torsoPivot.rotation.set(0.06, 0, 0);
      r.headPivot.rotation.set(0.32 + Math.sin(nowSec * 1.4 + ped.walkPhase) * 0.04, Math.sin(nowSec * 0.8) * 0.08, 0);
      r.leftArmPivot.rotation.set(0.08, 0, 0.08);
      r.leftForearmPivot.rotation.set(-0.22, 0, 0);
      r.rightArmPivot.rotation.set(-0.62, 0, -0.14);
      r.rightForearmPivot.rotation.set(-0.92, 0, 0.16);
      r.leftLegPivot.rotation.x = 0.04;
      r.rightLegPivot.rotation.x = -0.04;
      r.leftShinPivot.rotation.x = 0.04;
      r.rightShinPivot.rotation.x = 0.04;
      return;
    }

    r.phoneProp.visible = false;
    if (
      act === 'browse_market' ||
      act === 'chat_social' ||
      act === 'bus_wait' ||
      act === 'eat' ||
      act === 'work' ||
      act === 'shelter_rain' ||
      act === 'sit'
    ) {
      const talk = Math.sin(nowSec * 3.1 + ped.walkPhase);
      r.hipsPivot.position.y = act === 'sit' ? 0.68 : 0.88 + talk * 0.008;
      r.torsoPivot.rotation.set(act === 'eat' ? 0.08 : 0.02, act === 'chat_social' ? talk * 0.07 : 0, 0);
      r.headPivot.rotation.set(act === 'eat' ? 0.16 : 0, talk * 0.12, 0);
      if (act === 'eat') {
        r.rightArmPivot.rotation.set(-0.65 - Math.abs(talk) * 0.45, 0, -0.12);
        r.rightForearmPivot.rotation.set(-0.9, 0, 0.1);
        r.leftArmPivot.rotation.set(-0.2, 0, 0.08);
        r.leftForearmPivot.rotation.set(-0.4, 0, 0);
      } else if (act === 'chat_social' || act === 'browse_market' || act === 'work') {
        r.rightArmPivot.rotation.set(-0.35 + talk * 0.25, 0, -0.12);
        r.leftArmPivot.rotation.set(-0.35 - talk * 0.22, 0, 0.12);
        r.rightForearmPivot.rotation.set(-0.65, 0, 0);
        r.leftForearmPivot.rotation.set(-0.65, 0, 0);
      } else {
        r.rightArmPivot.rotation.set(0.05, 0, -0.08);
        r.leftArmPivot.rotation.set(-0.05, 0, 0.08);
        r.rightForearmPivot.rotation.set(-0.18, 0, 0);
        r.leftForearmPivot.rotation.set(-0.18, 0, 0);
      }
      if (act === 'sit') {
        r.leftLegPivot.rotation.x = -1.25;
        r.rightLegPivot.rotation.x = -1.25;
        r.leftShinPivot.rotation.x = 1.25;
        r.rightShinPivot.rotation.x = 1.25;
      } else {
        r.leftLegPivot.rotation.x = 0.03;
        r.rightLegPivot.rotation.x = -0.03;
        r.leftShinPivot.rotation.x = 0.04;
        r.rightShinPivot.rotation.x = 0.04;
      }
      return;
    }

    const isJog = act === 'jog' || act === 'flee';
    const strideFreq = isJog ? 9.8 : 5.4;
    const legAmp = isJog ? 0.84 : 0.52;
    const armAmp = isJog ? 0.78 : 0.42;

    ped.walkPhase += dt * strideFreq;
    const ph = ped.walkPhase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);

    // Natural hip bob + gentle pelvic sway
    r.hipsPivot.position.y = 0.88 + Math.abs(s) * (isJog ? 0.055 : 0.026);
    r.torsoPivot.rotation.set(isJog ? 0.15 : 0.03, -s * 0.08, c * 0.025);
    r.headPivot.rotation.set(isJog ? -0.05 : 0, Math.sin(ph * 0.5) * 0.06, 0);

    // Anti-phase natural legs with realistic knee flexion on backswing
    r.leftLegPivot.rotation.x = s * legAmp;
    r.rightLegPivot.rotation.x = -s * legAmp;
    r.leftShinPivot.rotation.x = Math.max(0.04, -c * (isJog ? 0.95 : 0.52));
    r.rightShinPivot.rotation.x = Math.max(0.04, c * (isJog ? 0.95 : 0.52));

    // Anti-phase arms with bent elbows
    r.leftArmPivot.rotation.set(-s * armAmp, 0, 0.07);
    r.rightArmPivot.rotation.set(s * armAmp, 0, -0.07);
    r.leftForearmPivot.rotation.x = isJog ? -1.18 : -0.26 - Math.max(0, -s) * 0.25;
    r.rightForearmPivot.rotation.x = isJog ? -1.18 : -0.26 - Math.max(0, s) * 0.25;
  }

  private frameCounter = 0;
  private readonly colliderIndex = new ColliderSpatialIndex<CityBoxCollider>(32);
  private lastColliderCount = -1;
  private lastColliderSig = 0;
  private readonly updateOut: StreetLifeUpdateResult = {
    policeRamDamage: 0,
    ramImpact: null,
    nearestPoliceDist: Infinity,
    policeEvaded: false,
    policeArrested: false,
    tireShot: null,
    pedHit: null,
  };
  private readonly policePosScratch: Array<{ x: number; z: number; sirensOn: boolean }> = [];
  private readonly pedPosScratch: Array<{ x: number; z: number }> = [];
  private readonly pedColsScratch: CityBoxCollider[] = [];
  private readonly activePoliceCoordsScratch: Array<{ x: number; z: number }> = [];
  private readonly blinkWeightsScratch = { eyeBlinkLeft: 0, eyeBlinkRight: 0 };
  private readonly scratchDownVec = new THREE.Vector3(0, -1, 0);
  private readonly scratchConeDir = new THREE.Vector3();
  private readonly scratchQCone = new THREE.Quaternion();
  private readonly scratchQInvHeli = new THREE.Quaternion();

  public getActivePoliceUnits(): ReadonlyArray<{ x: number; z: number; sirensOn: boolean }> {
    this.policePosScratch.length = 0;
    for (let i = 0; i < this.police.length; i++) {
      const u = this.police[i];
      if (u.active) {
        this.policePosScratch.push({ x: u.worldX, z: u.worldZ, sirensOn: true });
      }
    }
    return this.policePosScratch;
  }

  public getPedestrianPositions(): ReadonlyArray<{ x: number; z: number }> {
    this.pedPosScratch.length = 0;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.rig.root.visible || Boolean(p.glbRoot?.visible)) {
        this.pedPosScratch.push({ x: p.worldX, z: p.worldZ });
      }
    }
    return this.pedPosScratch;
  }

  public getDebugStats() {
    const activities: Record<string, number> = {};
    for (let i = 0; i < this.peds.length; i++) {
      const a = this.peds[i].routine.activity;
      activities[a] = (activities[a] ?? 0) + 1;
    }
    return {
      pedCount: this.peds.length,
      activities,
      activePolice: this.police.filter((u) => u.active).length,
      policeStates: this.police.map((u) => ({
        active: u.active,
        state: u.aiState,
        arrestProgress: Number(u.arrestProgress.toFixed(2)),
        stuckTimerSec: Number(u.stuckTimerSec.toFixed(2)),
      })),
    };
  }

  public update(
    dt: number,
    nowSec: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    playerSpeedMs: number,
    inVehicle: boolean,
    wantedLevel: number,
    originX: number,
    originZ: number,
    isNight: boolean,
    colliders: readonly CityBoxCollider[],
    signalGreenNS = true,
    hourOfDay = 12,
    weather: WeatherType = 'sunny',
    nearbyTraffic: ReadonlyArray<{ x: number; z: number }> = []
  ): StreetLifeUpdateResult {
    this.frameCounter += 1;
    const out = this.updateOut;
    out.policeRamDamage = 0;
    out.ramImpact = null;
    out.nearestPoliceDist = Infinity;
    out.policeEvaded = false;
    out.policeArrested = false;
    out.tireShot = null;
    out.pedHit = null;

    // Sync spatial hash once when streamed collider set changes (O(1) per-pedestrian & police queries)
    const colSig = colliders.length > 0 ? colliders[0].minX + colliders[colliders.length - 1].maxZ : 0;
    if (colliders.length !== this.lastColliderCount || colSig !== this.lastColliderSig) {
      this.colliderIndex.rebuild(colliders);
      this.lastColliderCount = colliders.length;
      this.lastColliderSig = colSig;
    }

    // 1. Update Live Everyday Fashion Pedestrians via integrated npcRoutines.ts + simulation LOD
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);

      const dxP = p.worldX - playerX;
      const dzP = p.worldZ - playerZ;
      const distSq = dxP * dxP + dzP * dzP;
      const runPedAi =
        !this.isMobile || distSq <= 18 * 18 || ((this.frameCounter + i) & 1) === 0;
      if (!runPedAi) {
        const skipGlbFastDrive = this.isMobile && inVehicle && Math.abs(playerSpeedMs) > 8;
        const pedVisible =
          distSq <= 95 * 95 && (!(this.isSoftwareGl || this.isMobile) || distSq <= 95 * 95);
        p.rig.root.visible = pedVisible && (!p.glbRoot?.visible || skipGlbFastDrive);
        continue;
      }
      const stepDt = this.isMobile && distSq > 18 * 18 ? dt * 2 : dt;
      const simLod = resolveNpcSimLod(distSq);

      const isPanicking = wantedLevel >= 2 && distSq < 34 * 34;
      const routineRes = stepNpcRoutine(p.routine, stepDt, {
        x: p.worldX,
        z: p.worldZ,
        isPanicking,
        hourOfDay,
        anchors: CITY_ROUTINE_ANCHORS,
        weather,
        simLod,
      });
      p.routine = routineRes.nextState;

      // Evict immediately if pedestrian ever drifts onto a bridge, tollway, or water
      if (isPedestrianForbiddenZone(p.worldX, p.worldZ, p.worldY)) {
        this.placePedAround(p, playerX, playerZ, i + Math.floor(nowSec) + 17, false);
        p.rig.root.visible = false;
        continue;
      }

      // Crosswalk yield check at CBD block corners — respects BOTH traffic lights AND oncoming cars!
      const inCbdZone = Math.max(Math.abs(p.worldX), Math.abs(p.worldZ)) < CBD_HALF_EXTENT_M;
      let waitingAtCrosswalk = false;
      let isCarNearCrossing = false;
      if (inVehicle && distSq < 28 * 28) {
        if (distSq < 13 * 13) {
          isCarNearCrossing = true;
        } else if (Math.abs(playerSpeedMs) > 2.5) {
          const dist = Math.sqrt(distSq);
          const approachDot = (dxP * playerVx + dzP * playerVz) / (dist * Math.max(1, Math.abs(playerSpeedMs)));
          if (approachDot > 0.35) isCarNearCrossing = true;
        }
      }
      if (!isCarNearCrossing) {
        for (let tc = 0; tc < nearbyTraffic.length; tc++) {
          const car = nearbyTraffic[tc];
          const cdx = car.x - p.worldX;
          const cdz = car.z - p.worldZ;
          if (cdx * cdx + cdz * cdz < 20 * 20) {
            isCarNearCrossing = true;
            break;
          }
        }
      }

      if (inCbdZone && !routineRes.pauseMovement && simLod !== 'far') {
        const coord = p.axis === 'z' ? p.worldZ : p.worldX;
        const modC = ((coord % CBD_BLOCK_SPACING_M) + CBD_BLOCK_SPACING_M) % CBD_BLOCK_SPACING_M;
        const nearCrosswalk =
          (p.dir > 0 && modC > CBD_BLOCK_SPACING_M - 16.5 && modC < CBD_BLOCK_SPACING_M - 11.5) ||
          (p.dir < 0 && modC > 11.5 && modC < 16.5);
        if (nearCrosswalk) {
          const crossingForbidden = (p.axis === 'z' && !signalGreenNS) || (p.axis === 'x' && signalGreenNS);
          if (crossingForbidden || isCarNearCrossing) {
            waitingAtCrosswalk = true;
          } else if ((i + Math.floor(nowSec / 4)) % 3 === 0) {
            p.axis = p.axis === 'z' ? 'x' : 'z';
            p.dir = ((i + Math.floor(nowSec)) % 2 === 0 ? 1 : -1) as 1 | -1;
          }
        }
      }

      // Approaching fast car dodge reflex: ALWAYS step OUTWARD toward nearest sidewalk (never into traffic!)
      let dodgingCar = false;
      const prevPedX = p.worldX;
      const prevPedZ = p.worldZ;
      let nextPedX = p.worldX;
      let nextPedZ = p.worldZ;
      if (inVehicle && Math.abs(playerSpeedMs) > 4.5 && distSq < 225 && distSq > 0.25) {
        const dist = Math.sqrt(distSq);
        const approachingDot = (dxP * playerVx + dzP * playerVz) / (dist * Math.max(1, Math.abs(playerSpeedMs)));
        if (approachingDot > 0.55) {
          dodgingCar = true;
          const roadCenterX = Math.round(p.worldX / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
          const roadCenterZ = Math.round(p.worldZ / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M;
          const offX = p.worldX - roadCenterX;
          const offZ = p.worldZ - roadCenterZ;
          const dodgeDist = 2.8 * stepDt;
          if (Math.abs(offX) < Math.abs(offZ)) {
            nextPedX += (offX >= 0 ? 1 : -1) * dodgeDist;
          } else {
            nextPedZ += (offZ >= 0 ? 1 : -1) * dodgeDist;
          }
        }
      }

      const moveSpeed =
        waitingAtCrosswalk || routineRes.pauseMovement
          ? 0
          : dodgingCar
          ? p.baseSpeed * 2.1
          : p.baseSpeed * routineRes.speedMult;
      p.lastMoveSpeed = moveSpeed;

      if (moveSpeed > 0 && !dodgingCar) {
        if (p.axis === 'z') {
          nextPedZ += p.dir * moveSpeed * stepDt;
        } else {
          nextPedX += p.dir * moveSpeed * stepDt;
        }
      }

      const lod = computePedestrianLodState(distSq);

      if (distSq > 145 * 145) {
        this.placePedAround(p, playerX, playerZ, i + Math.floor(nowSec), false);
        p.terrainTimer = 0.25;
      } else if (moveSpeed > 0 || dodgingCar) {
        // Resolve building, roundabout, waterfront, water, and sidewalk constraints only when moving
        const inCrosswalk =
          inCbdZone &&
          ((p.axis === 'z' &&
            Math.abs(p.worldZ - Math.round(p.worldZ / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M) <= 13.5) ||
            (p.axis === 'x' &&
              Math.abs(p.worldX - Math.round(p.worldX / CBD_BLOCK_SPACING_M) * CBD_BLOCK_SPACING_M) <= 13.5));

        const pedStep = resolvePedestrianStep({
          prevX: prevPedX,
          prevZ: prevPedZ,
          nextX: nextPedX,
          nextZ: nextPedZ,
          curY: p.worldY,
          axis: p.axis,
          inCrosswalk,
          radius: 0.38,
          colliders: this.colliderIndex.queryRadiusInto(nextPedX, nextPedZ, 12, this.pedColsScratch),
        });
        p.worldX = pedStep.x;
        p.worldZ = pedStep.z;
        p.worldY = pedStep.groundY;

        if (pedStep.hitWater) {
          p.dir = (p.dir * -1) as 1 | -1;
        } else if (pedStep.hitBuilding && moveSpeed > 0) {
          // Turn cleanly perpendicular or reverse away from building facades instead of sticking
          if ((i + this.frameCounter) % 2 === 0) {
            p.dir = (p.dir * -1) as 1 | -1;
          } else {
            p.axis = p.axis === 'z' ? 'x' : 'z';
          }
        }
      }

      const skipGlbFastDrive = this.isMobile && inVehicle && Math.abs(playerSpeedMs) > 8;
      const useGlbHero =
        !skipGlbFastDrive && Boolean(p.glbRoot && p.glbMixer) && lod.visible && distSq < 62 * 62;
      const pedVisible =
        lod.visible && (!(this.isSoftwareGl || this.isMobile) || distSq <= 95 * 95);
      p.rig.root.visible = pedVisible && !useGlbHero;
      if (p.glbRoot) {
        p.glbRoot.visible = useGlbHero;
      }
    }

    // 1B. Pairwise pedestrian separation so pedestrians never overlap or stack on sidewalks
    applyPedestrianPairwiseSeparation(this.peds, 0.85);

    // 1C. Apply final world transforms, animations, and vehicle-pedestrian impact checks
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      const useGlbHero = Boolean(p.glbRoot?.visible && p.glbMixer);
      if (!p.rig.root.visible && !useGlbHero) continue;

      const dxP = p.worldX - playerX;
      const dzP = p.worldZ - playerZ;
      const distSq = dxP * dxP + dzP * dzP;
      const lod = computePedestrianLodState(distSq);
      const yaw =
        p.axis === 'z' ? (p.dir > 0 ? 0 : Math.PI) : p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;

      if (useGlbHero && p.glbRoot && p.glbMixer) {
        p.glbRoot.position.set(p.worldX - originX, p.worldY, p.worldZ - originZ);
        p.glbRoot.rotation.y = yaw;
        const act = p.routine.activity;
        if (act === 'phone_check') {
          if (p.glbMixer.getActiveRichSlot() !== 'phone') {
            p.glbMixer.transitionTo('idle', 0.6, { holdingPhone: true });
          }
        } else if (act === 'sit') {
          if (p.glbMixer.currentState !== 'sit') {
            p.glbMixer.transitionTo('sit', 0);
          }
        } else if (
          act === 'chat_social' ||
          act === 'browse_market' ||
          act === 'work' ||
          act === 'eat'
        ) {
          if (p.glbMixer.currentState !== 'interact') {
            p.glbMixer.transitionTo('interact', 0);
          }
        } else {
          const effectiveSp =
            act === 'jog' || act === 'flee' ? Math.max(4.6, p.lastMoveSpeed * 1.9) : p.lastMoveSpeed;
          p.glbMixer.applyLocomotionBlend(dt, effectiveSp, false);
        }
        p.glbMixer.update(dt, Math.sqrt(distSq));

        // Lightweight ARKit eye blinking on nearby realistic street NPCs
        if (distSq < 28 * 28 && p.glbMorphMeshes.length > 0) {
          const cycle = (nowSec + p.walkPhase * 1.7) % 4.3;
          const blinkVal = cycle > 4.16 ? 1.0 : 0.0;
          this.blinkWeightsScratch.eyeBlinkLeft = blinkVal;
          this.blinkWeightsScratch.eyeBlinkRight = blinkVal;
          for (let m = 0; m < p.glbMorphMeshes.length; m++) {
            applyMorphTargetsSafe(p.glbMorphMeshes[m], this.blinkWeightsScratch);
          }
        }
      } else {
        p.rig.root.position.set(p.worldX - originX, p.worldY, p.worldZ - originZ);
        p.rig.root.rotation.y = yaw;

        if (lod.animStride === 1 || (this.frameCounter + i) % lod.animStride === 0) {
          this.animatePedestrian(p, dt * lod.animStride, nowSec, distSq < 28 * 28);
        }
      }

      if (inVehicle && p.hitCooldown <= 0 && distSq < 1.35 * 1.35 && Math.abs(playerY - p.worldY) < 1.8) {
        const kmh = Math.round(Math.abs(playerSpeedMs) * 3.6);
        if (kmh >= 18) {
          p.hitCooldown = 3.5;
          out.pedHit = {
            fatal: kmh >= 45,
            impactKmH: kmh,
            noteTh: kmh >= 45 ? 'ชนคนเดินเท้าอย่างรุนแรง!' : 'เฉี่ยวชนคนเดินเท้า!',
            wantedIncrease: kmh >= 45 ? 2 : 1,
          };
          this.placePedAround(p, playerX, playerZ, i + 11, false);
        }
      }
    }

    // 2. Update Smart GTA-Style Police Pursuit Squad (escalates cleanly from 1 to 6 active cruisers!)
    const prevWanted = this.prevWantedRef.value;
    const wantedIncreased = wantedLevel > prevWanted;
    this.prevWantedRef.value = wantedLevel;
    const targetActiveUnits =
      wantedLevel <= 0
        ? 0
        : wantedLevel === 1
        ? 1
        : wantedLevel === 2
        ? 2
        : wantedLevel === 3
        ? 4
        : wantedLevel === 4
        ? 5
        : 6;

    const activePoliceCoords = this.activePoliceCoordsScratch;
    activePoliceCoords.length = 0;
    for (let pIdx = 0; pIdx < this.police.length; pIdx++) {
      const pu = this.police[pIdx];
      if (pu.active) activePoliceCoords.push({ x: pu.worldX, z: pu.worldZ });
    }

    for (let u = 0; u < this.police.length; u++) {
      const unit = this.police[u];
      if (unit.ramCooldown > 0) unit.ramCooldown = Math.max(0, unit.ramCooldown - dt);

      if (wantedLevel <= 0 || u >= targetActiveUnits) {
        unit.active = false;
        unit.rig.root.visible = false;
        unit.searchTimerSec = 0;
        unit.knockTimer = 0;
        continue;
      }

      const distBefore = Math.hypot(playerX - unit.worldX, playerZ - unit.worldZ);
      const shouldReinforce = !unit.active || wantedIncreased && !unit.active || (wantedLevel >= 3 && distBefore > 195);

      if (shouldReinforce) {
        unit.active = true;
        unit.rig.root.visible = true;
        unit.aiState = 'pursuit';
        unit.searchTimerSec = 0;
        unit.knockTimer = 0;
        unit.lastKnownX = playerX;
        unit.lastKnownZ = playerZ;
        // Spawn behind/flanking along travel direction at realistic reinforcement distance
        const moveAng = playerSpeedMs > 4 ? Math.atan2(playerVx, playerVz) : 0;
        const spreadOffsets = [Math.PI, Math.PI + 0.52, Math.PI - 0.52, 0.28, -0.58, Math.PI + 0.92];
        const spawnAng = moveAng + spreadOffsets[u % spreadOffsets.length];
        const spawnDist = u === 0 && distBefore > 180 ? 52 : u === 3 ? 88 : 42 + u * 14;
        unit.worldX = playerX + Math.sin(spawnAng) * spawnDist;
        unit.worldZ = playerZ + Math.cos(spawnAng) * spawnDist;
        const rqInit = queryMegaRoadField(unit.worldX, unit.worldZ, playerY);
        unit.worldY = Math.max(0, rqInit.groundY);
        unit.heading = Math.atan2(playerX - unit.worldX, playerZ - unit.worldZ);
      }

      let curUnitRamAuth = false;
      const prevUnitX = unit.worldX;
      const prevUnitZ = unit.worldZ;
      if (unit.knockTimer > 0) {
        unit.knockTimer = Math.max(0, unit.knockTimer - dt);
        const kb = stepKnockbackWithCollisions({
          x: unit.worldX,
          z: unit.worldZ,
          curY: unit.worldY,
          heading: unit.heading,
          vx: unit.knockVx,
          vz: unit.knockVz,
          yawVel: unit.knockYawVel,
          halfW: 0.9,
          halfL: 2.05,
          dt,
          colliders: this.colliderIndex.queryRadius(unit.worldX, unit.worldZ, 18),
          restitution: 0.35,
        });
        unit.worldX = kb.x;
        unit.worldZ = kb.z;
        unit.heading = kb.heading;
        unit.knockVx = kb.vx;
        unit.knockVz = kb.vz;
        unit.knockYawVel = kb.yawVel;
        unit.speed = Math.hypot(unit.knockVx, unit.knockVz);
      } else {
        const otherPolice = activePoliceCoords.filter(
          (op) => Math.abs(op.x - unit.worldX) > 0.2 || Math.abs(op.z - unit.worldZ) > 0.2
        );
        const step = stepPoliceUnitAI({
          x: unit.worldX,
          z: unit.worldZ,
          heading: unit.heading,
          state: unit.aiState,
          searchTimerSec: unit.searchTimerSec,
          playerX,
          playerZ,
          playerVx,
          playerVz,
          wantedLevel,
          dt,
          unitIndex: u,
          colliders: this.colliderIndex.queryRadius(unit.worldX, unit.worldZ, 28),
          stuckTimerSec: unit.stuckTimerSec,
          suspicionLevel: unit.suspicionLevel,
          arrestProgress: unit.arrestProgress,
          lastKnownX: unit.lastKnownX,
          lastKnownZ: unit.lastKnownZ,
          nearbyTraffic,
          otherPolice,
        });

        const safeBound = resolveWorldSafetyBoundaries(step.x, step.z, unit.worldY, 0.9, prevUnitX, prevUnitZ);
        unit.worldX = safeBound.x;
        unit.worldZ = safeBound.z;
        unit.heading = step.heading;
        unit.speed = step.speed;
        unit.aiState = step.state;
        unit.searchTimerSec = step.searchTimerSec;
        unit.stuckTimerSec = step.stuckTimerSec;
        unit.suspicionLevel = step.suspicionLevel;
        unit.arrestProgress = step.arrestProgress;
        unit.lastKnownX = step.lastKnownX;
        unit.lastKnownZ = step.lastKnownZ;
        curUnitRamAuth = step.ramAuthorized;
        if (step.evadedWantedDecay && u === 0) {
          out.policeEvaded = true;
        }
        if (step.arrestAttempted) {
          out.policeArrested = true;
        }
      }

      const rq = queryMegaRoadField(unit.worldX, unit.worldZ, unit.worldY);
      unit.worldY = Math.max(-0.5, rq.groundY);

      unit.rig.root.position.set(unit.worldX - originX, unit.worldY, unit.worldZ - originZ);
      unit.rig.root.rotation.y = unit.heading;
      for (const w of unit.rig.wheels) {
        w.spinGroup.rotation.x += (unit.speed * dt) / 0.36;
      }
      unit.rig.headlightMat.emissiveIntensity = isNight ? 3.2 : 1.2;

      const sirenStrobe = Math.floor(nowSec * 9) % 2 === 0;
      unit.redMat.emissiveIntensity = sirenStrobe ? 4.5 : 0.2;
      unit.blueMat.emissiveIntensity = sirenStrobe ? 0.2 : 4.5;

      const dxU = playerX - unit.worldX;
      const dzU = playerZ - unit.worldZ;
      const d = Math.hypot(dxU, dzU);
      if (d < out.nearestPoliceDist) {
        out.nearestPoliceDist = d;
      }

      // Police tire gunfire (fair realism: 1-2 stars pursue & arrest only; 3+ stars fire sparingly)
      if (unit.shotCooldown > 0) unit.shotCooldown = Math.max(0, unit.shotCooldown - dt);
      if (
        inVehicle &&
        wantedLevel >= 3 &&
        d > 9.0 &&
        d < 40 &&
        unit.shotCooldown <= 0 &&
        Math.abs(playerY - unit.worldY) < 4.5 &&
        !out.tireShot
      ) {
        // Favor rear tires first (RL/RR) just like real pursuit tire shots
        const pickWheel = (Math.floor(nowSec * 3.7 + u) % 3 === 0 ? (u % 2 === 0 ? 0 : 1) : u % 2 === 0 ? 2 : 3) as
          | 0
          | 1
          | 2
          | 3;
        out.tireShot = {
          wheelIndex: pickWheel,
          damage: 14 + wantedLevel * 4,
        };
        this.spawnTracer(
          unit.worldX,
          unit.worldY + 1.25,
          unit.worldZ,
          playerX + (Math.sin(nowSec * 19) * 0.45),
          playerY + 0.36,
          playerZ + (Math.cos(nowSec * 19) * 0.45),
          originX,
          originZ
        );
        unit.shotCooldown = Math.max(2.8, 5.2 - wantedLevel * 0.45);
      }

      // Realistic arrest sequence when player is stopped/cornered close to a cruiser
      if (d < 8.5 && Math.abs(playerSpeedMs) < 2.6 && Math.abs(playerY - unit.worldY) < 2.5) {
        unit.arrestHoldSec += dt;
        if (unit.arrestHoldSec >= 2.2) {
          out.policeArrested = true;
          unit.arrestHoldSec = 0;
        }
      } else {
        unit.arrestHoldSec = Math.max(0, unit.arrestHoldSec - dt * 0.8);
      }

      if (inVehicle && d < 3.65 && Math.abs(playerY - unit.worldY) < 2.2 && unit.ramCooldown <= 0 && curUnitRamAuth) {
        const nx = d > 0.05 ? dxU / d : Math.sin(unit.heading);
        const nz = d > 0.05 ? dzU / d : Math.cos(unit.heading);
        const copVx = Math.sin(unit.heading) * unit.speed;
        const copVz = Math.cos(unit.heading) * unit.speed;
        const relClosing = Math.max(6, Math.hypot(copVx - playerVx, copVz - playerVz));

        // Elastic impact on BOTH player and police cruiser!
        const overlap = Math.max(0.15, 3.65 - d);
        unit.worldX -= nx * overlap * 0.5;
        unit.worldZ -= nz * overlap * 0.5;
        unit.knockVx = copVx * 0.25 - nx * (relClosing * 0.55) + playerVx * 0.45;
        unit.knockVz = copVz * 0.25 - nz * (relClosing * 0.55) + playerVz * 0.45;
        unit.knockYawVel = ((u % 2 === 0 ? 1 : -1) * Math.min(3.2, relClosing * 0.14));
        unit.knockTimer = 1.05;
        unit.ramCooldown = 1.35;

        out.policeRamDamage = Math.max(out.policeRamDamage, 8 + wantedLevel * 3);
        out.ramImpact = {
          normalX: nx,
          normalZ: nz,
          overlap,
          otherX: unit.worldX,
          otherZ: unit.worldZ,
          otherVx: copVx,
          otherVz: copVz,
          massRatio: 1.25,
        };
      }
    }

    // 3. Update 3D Police Helicopter chase (spawns at wantedLevel >= 3!)
    if (wantedLevel >= 3) {
      if (!this.heli.active) {
        this.heli.active = true;
        this.heli.root.visible = true;
        this.heli.orbitAngle = 0;
        this.heli.worldX = playerX - 38;
        this.heli.worldZ = playerZ - 38;
        this.heli.worldY = playerY + 32;
        this.heli.shotCooldown = 2.4;
      }
      this.heli.orbitAngle += dt * 0.58;
      const orbitR = wantedLevel >= 4 ? 24 : 30;
      const targetX = playerX + Math.cos(this.heli.orbitAngle) * orbitR;
      const targetZ = playerZ + Math.sin(this.heli.orbitAngle) * orbitR;
      const targetY = playerY + (wantedLevel >= 4 ? 27 : 33);

      // Cap helicopter chase speed realistically (~74 m/s = ~266 km/h) so 300 km/h hypercar feels intense!
      const hdx = targetX - this.heli.worldX;
      const hdz = targetZ - this.heli.worldZ;
      const hDist = Math.hypot(hdx, hdz);
      const maxStep = 74 * dt;
      if (hDist > maxStep && hDist > 0.01) {
        this.heli.worldX += (hdx / hDist) * maxStep;
        this.heli.worldZ += (hdz / hDist) * maxStep;
      } else {
        this.heli.worldX += hdx * Math.min(1, dt * 4.5);
        this.heli.worldZ += hdz * Math.min(1, dt * 4.5);
      }
      this.heli.worldY = THREE.MathUtils.lerp(this.heli.worldY, targetY, Math.min(1, dt * 2.5));

      this.heli.root.position.set(this.heli.worldX - originX, this.heli.worldY, this.heli.worldZ - originZ);
      this.heli.root.rotation.y = Math.atan2(playerX - this.heli.worldX, playerZ - this.heli.worldZ);
      this.heli.mainRotor.rotation.y += dt * 28;
      this.heli.tailRotor.rotation.x += dt * 42;
      const heliStrobe = Math.floor(nowSec * 10) % 2 === 0;
      this.heli.redMat.emissiveIntensity = heliStrobe ? 4.8 : 0.25;
      this.heli.blueMat.emissiveIntensity = heliStrobe ? 0.25 : 4.8;

      // Tilt searchlight cone straight toward the player (zero per-frame allocations!)
      const coneWorldX = this.heli.worldX;
      const coneWorldY = this.heli.worldY - 0.8;
      const coneWorldZ = this.heli.worldZ;
      this.scratchConeDir
        .set(playerX - coneWorldX, playerY - coneWorldY, playerZ - coneWorldZ)
        .normalize();
      this.scratchQCone.setFromUnitVectors(this.scratchDownVec, this.scratchConeDir);
      this.scratchQInvHeli.copy(this.heli.root.quaternion).invert().multiply(this.scratchQCone);
      this.heli.spotCone.quaternion.copy(this.scratchQInvHeli);

      // Aerial tire gunfire at 4–5 stars (fair cooldown & damage!)
      if (this.heli.shotCooldown > 0) this.heli.shotCooldown = Math.max(0, this.heli.shotCooldown - dt);
      if (inVehicle && wantedLevel >= 4 && hDist < 48 && this.heli.shotCooldown <= 0 && !out.tireShot) {
        const pickWheel = (Math.floor(nowSec * 5.3) % 4) as 0 | 1 | 2 | 3;
        out.tireShot = {
          wheelIndex: pickWheel,
          damage: 12 + wantedLevel * 3,
        };
        this.spawnTracer(
          this.heli.worldX,
          this.heli.worldY - 0.8,
          this.heli.worldZ,
          playerX,
          playerY + 0.36,
          playerZ,
          originX,
          originZ
        );
        this.heli.shotCooldown = wantedLevel >= 5 ? 4.5 : 6.0;
      }
    } else if (this.heli.active) {
      this.heli.active = false;
      this.heli.root.visible = false;
    }

    // 4. Tick active 3D gunfire tracer beams
    for (let t = 0; t < this.tracers.length; t++) {
      const tr = this.tracers[t];
      if (tr.lifeSec > 0) {
        tr.lifeSec -= dt;
        if (tr.lifeSec <= 0) tr.mesh.visible = false;
      }
    }

    return out;
  }

  private disposed = false;
  private npcGlbTimers: number[] = [];

  public dispose() {
    this.disposed = true;
    for (const tid of this.npcGlbTimers) {
      window.clearTimeout(tid);
    }
    this.npcGlbTimers.length = 0;
    for (const p of this.peds) {
      this.root.remove(p.rig.root);
      if (p.glbRoot) {
        this.root.remove(p.glbRoot);
        p.glbRoot = null;
      }
      if (p.glbMixer) {
        p.glbMixer.dispose();
        p.glbMixer = null;
      }
    }
    this.peds.length = 0;
    for (const u of this.police) {
      this.root.remove(u.rig.root);
      u.rig.dispose();
    }
    this.police.length = 0;
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedGeos.length = 0;
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedMats.length = 0;
  }
}
