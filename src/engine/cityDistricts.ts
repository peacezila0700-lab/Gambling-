import * as THREE from 'three';
import { CITY_LANDMARKS, CityBoxCollider, groundHeightAt } from './cityCollisions';
import { ResourceTracker } from './playerController';
import { CANAL_Z, MAJOR_ZONES, isInsideMajorZone, isOnDiagonalRoad, isOnTougeRoad } from './worldLayout';

export interface AnimatedVendorActor {
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  head: THREE.Object3D;
  phase: number;
  style: 'wave' | 'cook' | 'serve';
}

export interface AnimatedSeatedDiner {
  rightArm: THREE.Group;
  head: THREE.Object3D;
  phase: number;
}

export interface CityDistrictsController {
  colliders: CityBoxCollider[];
  /** Activity anchor points for NPC daily routines (shopping, chatting, cafe, beach, park) */
  routineAnchors: Array<{
    id: string;
    kind: 'market' | 'cafe' | 'park' | 'beach' | 'suburb';
    x: number;
    z: number;
    faceAngle: number;
  }>;
  update: (dt: number, nowSec: number) => void;
}

const WALL_PALETTES = [0xf8fafc, 0xfef3c7, 0xe2e8f0, 0xf1f5f9, 0xfde68a] as const;
const ROOF_PALETTES = [0xb45309, 0x991b1b, 0x334155, 0x1e3a8a, 0x7c2d12] as const;
const AWNING_PALETTES = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xec4899] as const;
const APRON_PALETTES = [0xe11d48, 0x0284c7, 0xd97706, 0x059669, 0x7c3aed] as const;
const SKIN_PALETTES = [0xf5d0b5, 0xe8be9e, 0xd4a373, 0xc68b59] as const;

/**
 * Classifies whether a procedural grid coordinate (bx, bz) belongs to the urban tower/shophouse fabric
 * or should be skipped because it is reserved for suburban villages, parks, diagonals, or beachfront villas.
 */
export function isCbdCoreBuildingLot(bx: number, bz: number): boolean {
  // Reserve western suburbs & south canal residential zone for detached & twin houses
  if (bz >= 145 || bz <= -145) return false;
  if (bx <= -72) return false;
  // Reserve eastern coastal strip (x >= 72) for beachfront pool villas & promenade
  if (bx >= 72) return false;
  if (isInsideMajorZone(bx, bz, 8)) return false;
  return true;
}

export function buildCityDistricts(
  targetGroup: THREE.Group,
  tracker: ResourceTracker
): CityDistrictsController {
  const childStartIdx = targetGroup.children.length;
  const colliders: CityBoxCollider[] = [];
  const vendors: AnimatedVendorActor[] = [];
  const diners: AnimatedSeatedDiner[] = [];
  const routineAnchors: CityDistrictsController['routineAnchors'] = [];
  const fountainRings: THREE.Mesh[] = [];

  // Shared PBR Materials with deliberate roughness contrast (>= 0.25 delta between glass/water vs matte stucco/lawn)
  const lawnMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1f8a4c, roughness: 0.9, metalness: 0.02 }));
  const parkGrassMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.92 }));
  const drivewayMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.84 }));
  const stonePathMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }));
  const whiteVillaMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48, metalness: 0.05 }));
  const teakWoodMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 }));
  const darkMetalMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.62 }));
  const fenceWhiteMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 }));
  const glassSeaMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      metalness: 0.22,
      transmission: 0.25,
      clearcoat: 0.8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
    })
  );
  const warmWinMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    })
  );
  const poolWaterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.28,
    })
  );
  const treeTrunkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 }));
  const treeCrownMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 }));
  const bushMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 }));
  const bulbMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.9, roughness: 0.2 })
  );
  const steelMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 }));
  const fruitMangoMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
  const fruitMelonMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 }));
  const fruitOrangeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 }));

  const wallMats = WALL_PALETTES.map((c) =>
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, metalness: 0.04 }))
  );
  const roofMats = ROOF_PALETTES.map((c) =>
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.56, metalness: 0.12 }))
  );
  const awningMats = AWNING_PALETTES.map((c) =>
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.64 }))
  );
  const apronMats = APRON_PALETTES.map((c) =>
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }))
  );
  const skinMats = SKIN_PALETTES.map((c) =>
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 }))
  );
  const hairMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75 }));
  const pantsDarkMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 }));

  // Shared Geometries
  const treeTrunkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 7));
  const treeCrownGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(1.45, 1));
  const hipRoofGeo = tracker.trackGeo(new THREE.ConeGeometry(1, 1, 4));
  const personHeadGeo = tracker.trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
  const personTorsoGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.54, 0.24));
  const personArmGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.058, 0.048, 0.44, 7));
  const personLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.08, 0.068, 0.54, 7));
  const visorGeo = tracker.trackGeo(new THREE.BoxGeometry(0.32, 0.05, 0.24));
  const stoolTopGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 10));
  const stoolLegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.04, 0.07, 0.46, 6));
  const fruitOrbGeo = tracker.trackGeo(new THREE.SphereGeometry(0.14, 7, 6));
  const potGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.26, 10));
  const bulbGeo = tracker.trackGeo(new THREE.SphereGeometry(0.07, 6, 5));

  const addShadeTree = (parent: THREE.Object3D, tx: number, tz: number, scale = 1) => {
    const trunk = new THREE.Mesh(treeTrunkGeo, treeTrunkMat);
    trunk.position.set(tx, 1.15 * scale, tz);
    trunk.scale.setScalar(scale);
    const branch = new THREE.Mesh(treeTrunkGeo, treeTrunkMat);
    branch.position.set(tx + 0.25 * scale, 2.0 * scale, tz + 0.1 * scale);
    branch.rotation.z = -0.45;
    branch.scale.set(0.42 * scale, 0.45 * scale, 0.42 * scale);

    const lowerCrown = new THREE.Mesh(treeCrownGeo, treeCrownMat);
    lowerCrown.position.set(tx - 0.15 * scale, 2.55 * scale, tz + 0.12 * scale);
    lowerCrown.scale.set(1.12 * scale, 0.78 * scale, 1.08 * scale);
    const midCrown = new THREE.Mesh(treeCrownGeo, bushMat);
    midCrown.position.set(tx + 0.48 * scale, 3.05 * scale, tz - 0.24 * scale);
    midCrown.scale.set(0.84 * scale, 0.72 * scale, 0.84 * scale);
    const topCrown = new THREE.Mesh(treeCrownGeo, treeCrownMat);
    topCrown.position.set(tx - 0.05 * scale, 3.45 * scale, tz + 0.08 * scale);
    topCrown.scale.set(0.76 * scale, 0.66 * scale, 0.76 * scale);
    parent.add(trunk, branch, lowerCrown, midCrown, topCrown);
  };

  // Helper: Articulated 3D Vendor / Shopkeeper standing behind a stall counter
  const addVendorNpc = (
    parent: THREE.Object3D,
    vx: number,
    vz: number,
    ry: number,
    idx: number,
    style: AnimatedVendorActor['style']
  ) => {
    const npc = new THREE.Group();
    npc.position.set(vx, 0, vz);
    npc.rotation.y = ry;

    const skin = skinMats[idx % skinMats.length];
    const apron = apronMats[idx % apronMats.length];

    const legL = new THREE.Mesh(personLegGeo, pantsDarkMat);
    legL.position.set(-0.1, 0.28, 0);
    const legR = new THREE.Mesh(personLegGeo, pantsDarkMat);
    legR.position.set(0.1, 0.28, 0);

    const torso = new THREE.Mesh(personTorsoGeo, apron);
    torso.position.y = 0.86;

    const head = new THREE.Group();
    head.position.y = 1.32;
    const headMesh = new THREE.Mesh(personHeadGeo, skin);
    const hairMesh = new THREE.Mesh(personHeadGeo, hairMat);
    hairMesh.scale.set(1.04, 0.65, 1.04);
    hairMesh.position.set(0, 0.08, -0.02);
    const visor = new THREE.Mesh(visorGeo, apron);
    visor.position.set(0, 0.11, 0.1);
    head.add(headMesh, hairMesh, visor);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.27, 1.08, 0);
    const lArmMesh = new THREE.Mesh(personArmGeo, skin);
    lArmMesh.position.y = -0.2;
    leftArm.add(lArmMesh);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.27, 1.08, 0);
    const rArmMesh = new THREE.Mesh(personArmGeo, skin);
    rArmMesh.position.y = -0.2;
    rightArm.add(rArmMesh);

    npc.add(legL, legR, torso, head, leftArm, rightArm);
    parent.add(npc);
    vendors.push({ rightArm, leftArm, head, phase: idx * 1.37, style });
  };

  // Helper: Articulated Seated Customer eating/chatting at street food table
  const addSeatedDiner = (parent: THREE.Object3D, dx: number, dz: number, ry: number, idx: number) => {
    const diner = new THREE.Group();
    diner.position.set(dx, 0, dz);
    diner.rotation.y = ry;

    const skin = skinMats[(idx + 1) % skinMats.length];
    const shirt = awningMats[(idx + 2) % awningMats.length];

    const stoolTop = new THREE.Mesh(stoolTopGeo, teakWoodMat);
    stoolTop.position.y = 0.46;
    const stoolLeg = new THREE.Mesh(stoolLegGeo, darkMetalMat);
    stoolLeg.position.y = 0.23;

    // Seated thighs forward + shins down
    const legL = new THREE.Mesh(personLegGeo, pantsDarkMat);
    legL.position.set(-0.1, 0.32, 0.18);
    legL.rotation.x = 0.35;
    const legR = new THREE.Mesh(personLegGeo, pantsDarkMat);
    legR.position.set(0.1, 0.32, 0.18);
    legR.rotation.x = 0.35;

    const torso = new THREE.Mesh(personTorsoGeo, shirt);
    torso.position.y = 0.78;

    const head = new THREE.Group();
    head.position.y = 1.24;
    const headMesh = new THREE.Mesh(personHeadGeo, skin);
    const hairMesh = new THREE.Mesh(personHeadGeo, hairMat);
    hairMesh.scale.set(1.04, 0.68, 1.04);
    hairMesh.position.set(0, 0.07, -0.02);
    head.add(headMesh, hairMesh);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.26, 0.98, 0);
    leftArm.rotation.x = -0.65;
    const lArmMesh = new THREE.Mesh(personArmGeo, skin);
    lArmMesh.position.y = -0.2;
    leftArm.add(lArmMesh);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.26, 0.98, 0);
    const rArmMesh = new THREE.Mesh(personArmGeo, skin);
    rArmMesh.position.y = -0.2;
    rightArm.add(rArmMesh);

    diner.add(stoolTop, stoolLeg, legL, legR, torso, head, leftArm, rightArm);
    parent.add(diner);
    diners.push({ rightArm, head, phase: idx * 1.9 });
  };

  // =========================================================================
  // 1. SUBURBAN DETACHED SINGLE-FAMILY HOMES (บ้านเดี่ยวมีรั้ว สนามหญ้า โรงจอดรถ)
  // =========================================================================
  const buildDetachedHouse = (hx: number, hz: number, ry: number, variantIdx: number) => {
    const gy = groundHeightAt(hx, hz);
    if (gy > 0.45 || gy < -0.1) return;

    const g = new THREE.Group();
    g.position.set(hx, gy, hz);
    g.rotation.y = ry;

    const wallMat = wallMats[variantIdx % wallMats.length];
    const roofMat = roofMats[variantIdx % roofMats.length];

    // Grass lot + Stone driveway
    const lawn = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(17.5, 0.16, 17.5)), lawnMat);
    lawn.position.y = 0.08;
    const driveway = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 0.19, 8.6)), drivewayMat);
    driveway.position.set(-4.2, 0.095, 4.3);

    // 2-Story Main House Body + Recessed Upper Balcony
    const lowerBody = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(10.6, 3.4, 8.6)), wallMat);
    lowerBody.position.set(1.2, 1.86, -1.2);
    const upperBody = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.8, 3.1, 7.6)), wallMat);
    upperBody.position.set(1.5, 5.1, -1.6);

    // Pitched Hip Roof
    const roof = new THREE.Mesh(hipRoofGeo, roofMat);
    roof.position.set(1.5, 8.05, -1.6);
    roof.scale.set(7.4, 2.85, 6.6);
    roof.rotation.y = Math.PI / 4;

    // Covered Carport Awning + 2 Steel Pillars
    const carportRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.5, 0.2, 6.2)), darkMetalMat);
    carportRoof.position.set(-4.2, 3.15, 1.2);
    for (const pz of [-1.4, 3.8]) {
      const post = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 3.1, 0.18)), darkMetalMat);
      post.position.set(-6.2, 1.6, pz);
      g.add(post);
    }

    // Warm glowing windows on all 4 facades + Timber front door + Balcony glass rail
    const door = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.4, 2.25, 0.16)), teakWoodMat);
    door.position.set(1.2, 1.28, 3.14);
    const winLow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.6, 1.5, 0.14)), warmWinMat);
    winLow.position.set(4.1, 1.95, 3.14);
    const winUp1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.4, 1.5, 0.14)), warmWinMat);
    winUp1.position.set(-0.6, 5.05, 2.24);
    const winUp2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.4, 1.5, 0.14)), warmWinMat);
    winUp2.position.set(3.4, 5.05, 2.24);
    // Rear & side windows so every house looks finished from all 360° angles
    const winBackLow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 1.5, 0.14)), warmWinMat);
    winBackLow.position.set(1.2, 1.95, -5.54);
    const winBackUp = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.2, 1.4, 0.14)), warmWinMat);
    winBackUp.position.set(1.5, 5.05, -5.44);
    const winSideL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 1.45, 3.2)), warmWinMat);
    winSideL.position.set(-2.92, 5.05, -1.6);
    const winSideR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 1.45, 3.4)), warmWinMat);
    winSideR.position.set(6.52, 1.95, -1.2);
    const winSideRUp = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 1.45, 3.2)), warmWinMat);
    winSideRUp.position.set(5.92, 5.05, -1.6);
    const eaveTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9.6, 0.22, 8.4)), darkMetalMat);
    eaveTrim.position.set(1.5, 6.62, -1.6);
    const balconyRail = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.6, 0.9, 0.1)), glassSeaMat);
    balconyRail.position.set(1.5, 3.95, 2.95);

    // Front fence with driveway opening + garden hedge & shade trees
    const fenceRight = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9.8, 1.15, 0.22)), fenceWhiteMat);
    fenceRight.position.set(3.6, 0.65, 8.45);
    const fenceLeft = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.1, 1.15, 0.22)), fenceWhiteMat);
    fenceLeft.position.set(-7.6, 0.65, 8.45);
    const hedge = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.2, 0.75, 0.7)), bushMat);
    hedge.position.set(3.8, 0.45, 7.6);

    addShadeTree(g, 6.6, 5.6, 0.95);
    addShadeTree(g, -6.4, -5.8, 1.05);

    g.add(
      lawn,
      driveway,
      lowerBody,
      upperBody,
      roof,
      eaveTrim,
      carportRoof,
      door,
      winLow,
      winUp1,
      winUp2,
      winBackLow,
      winBackUp,
      winSideL,
      winSideR,
      winSideRUp,
      balconyRail,
      fenceRight,
      fenceLeft,
      hedge
    );
    targetGroup.add(g);

    colliders.push({
      minX: hx - 6.6,
      maxX: hx + 6.6,
      minZ: hz - 6.2,
      maxZ: hz + 6.2,
    });
    routineAnchors.push({
      id: `suburb_home_${variantIdx}`,
      kind: 'suburb',
      x: hx + Math.sin(ry) * 9.5,
      z: hz + Math.cos(ry) * 9.5,
      faceAngle: ry + Math.PI,
    });
  };

  const detachedLots: Array<{ x: number; z: number; ry: number }> = [
    // South-West Suburban Village (between NS -140..-70 and EW 70..140)
    { x: -115, z: 95, ry: Math.PI / 2 },
    { x: -95, z: 95, ry: -Math.PI / 2 },
    { x: -115, z: 118, ry: Math.PI / 2 },
    { x: -95, z: 118, ry: -Math.PI / 2 },
    // Far-West Peaceful Homes (between NS -210..-140)
    { x: -185, z: 24, ry: Math.PI / 2 },
    { x: -165, z: 24, ry: -Math.PI / 2 },
    { x: -185, z: 48, ry: Math.PI / 2 },
    { x: -165, z: 48, ry: -Math.PI / 2 },
    { x: -185, z: 95, ry: Math.PI / 2 },
    { x: -165, z: 118, ry: -Math.PI / 2 },
    // Southern Detached Village Extensions (below Z=140)
    { x: -115, z: 164, ry: 0 },
    { x: -95, z: 164, ry: Math.PI },
    { x: -185, z: 164, ry: 0 },
    { x: -165, z: 186, ry: Math.PI },
    // Filled Mid-West & North-West Suburban Blocks (clear of Twin Houses & Diagonal NW corridor)
    { x: -115, z: -24, ry: 0 },
    { x: -95, z: -48, ry: Math.PI },
    { x: -115, z: 24, ry: Math.PI / 2 },
    { x: -95, z: 48, ry: -Math.PI / 2 },
    { x: -186, z: -124, ry: 0 },
    { x: -162, z: -124, ry: 0 },
    { x: -186, z: -88, ry: Math.PI },
    { x: -162, z: -88, ry: Math.PI },
    { x: -185, z: -48, ry: Math.PI / 2 },
    { x: -188, z: -158, ry: -Math.PI / 2 },
    { x: -158, z: -190, ry: 0 },
    // Northern Residential Lots bordering Ekamai North Village (block [0..70,-210..-140] reserved for ekamai_mansion_estate)
    { x: -185, z: -234, ry: 0 },
    { x: -165, z: -234, ry: Math.PI },
    { x: -48, z: -160, ry: Math.PI },
    { x: -22, z: -160, ry: Math.PI },
  ];
  detachedLots
    .filter((lot) => !isOnDiagonalRoad(lot.x, lot.z, 13.5))
    .forEach((lot, idx) => buildDetachedHouse(lot.x, lot.z, lot.ry, idx));

  // =========================================================================
  // 2. SUBURBAN TWIN / DUPLEX HOUSES (บ้านแฝดหลังคาคู่ สไตล์หมู่บ้านจัดสรร)
  // =========================================================================
  const buildTwinHouse = (hx: number, hz: number, ry: number, variantIdx: number) => {
    const gy = groundHeightAt(hx, hz);
    if (gy > 0.45 || gy < -0.1) return;

    const g = new THREE.Group();
    g.position.set(hx, gy, hz);
    g.rotation.y = ry;

    const wallMat = wallMats[(variantIdx + 2) % wallMats.length];
    const roofMat = roofMats[(variantIdx + 1) % roofMats.length];

    const lotPad = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(21, 0.16, 16)), lawnMat);
    lotPad.position.y = 0.08;

    // Mirrored Left & Right Twin Units connected by sleek dark stone party wall
    const divider = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.55, 6.6, 8.6)), darkMetalMat);
    divider.position.set(0, 3.4, -1.0);

    for (const side of [-1, 1]) {
      const ox = side * 4.7;
      const body = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.6, 5.9, 8.2)), wallMat);
      body.position.set(ox, 3.1, -1.0);

      const roof = new THREE.Mesh(hipRoofGeo, roofMat);
      roof.position.set(ox, 7.25, -1.0);
      roof.scale.set(6.5, 2.4, 6.2);
      roof.rotation.y = Math.PI / 4;

      const drive = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.4, 0.19, 6.5)), drivewayMat);
      drive.position.set(ox + side * 1.4, 0.095, 4.4);

      const carport = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.8, 0.18, 3.8)), darkMetalMat);
      carport.position.set(ox + side * 1.4, 3.05, 4.4);

      const winUp = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.2, 1.6, 0.14)), warmWinMat);
      winUp.position.set(ox, 4.6, 3.14);
      const winLow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 1.5, 0.14)), warmWinMat);
      winLow.position.set(ox - side * 1.4, 1.75, 3.14);
      const winBack = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.6, 1.5, 0.14)), warmWinMat);
      winBack.position.set(ox, 4.4, -5.14);
      const winOuter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.14, 1.5, 3.2)), warmWinMat);
      winOuter.position.set(ox + side * 4.34, 4.4, -1.0);
      const door = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.2, 2.15, 0.16)), teakWoodMat);
      door.position.set(ox + side * 1.1, 1.22, 3.14);
      const balc = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 0.85, 0.1)), glassSeaMat);
      balc.position.set(ox, 3.55, 3.6);

      g.add(body, roof, drive, carport, winUp, winLow, winBack, winOuter, door, balc);
    }

    // Central manicured shrub border & flanking street trees
    const centerHedge = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.9, 0.8, 5.5)), bushMat);
    centerHedge.position.set(0, 0.48, 4.9);
    addShadeTree(g, -9.2, 5.8, 0.9);
    addShadeTree(g, 9.2, 5.8, 0.9);

    g.add(lotPad, divider, centerHedge);
    targetGroup.add(g);

    const halfW = Math.abs(Math.cos(ry)) > 0.5 ? 9.6 : 5.4;
    const halfD = Math.abs(Math.cos(ry)) > 0.5 ? 5.4 : 9.6;
    colliders.push({
      minX: hx - halfW,
      maxX: hx + halfW,
      minZ: hz - halfD,
      maxZ: hz + halfD,
    });
  };

  const twinLots: Array<{ x: number; z: number; ry: number }> = [
    { x: -35, z: 192, ry: Math.PI },
    { x: 35, z: 192, ry: Math.PI },
    { x: -105, z: 186, ry: Math.PI },
    { x: -175, z: -28, ry: 0 },
    { x: -175, z: -105, ry: 0 },
    { x: -105, z: -175, ry: 0 },
    { x: -35, z: -192, ry: 0 },
    { x: -175, z: 222, ry: Math.PI },
  ];
  twinLots
    .filter((lot) => !isOnDiagonalRoad(lot.x, lot.z, 13.5))
    .forEach((lot, idx) => buildTwinHouse(lot.x, lot.z, lot.ry, idx));

  // =========================================================================
  // 3. BEACHFRONT POOL VILLAS & SEASIDE TWIN VILLAS (บ้านคู่ & พูลวิลล่าริมทะเล)
  // =========================================================================
  const buildBeachfrontPoolVilla = (vx: number, vz: number, isTwin: boolean, idx: number) => {
    const gy = groundHeightAt(vx, vz);
    if (gy < -0.25) return;

    const g = new THREE.Group();
    g.position.set(vx, gy, vz);
    // Faces +X (East toward the golden beach & ocean!)
    const zSpan = isTwin ? 20.5 : 13.5;

    // White stone seaside terrace + manicured palm grass trim
    const pad = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11.6, 0.24, zSpan)), stonePathMat);
    pad.position.y = 0.12;

    // Modern cantilevered white travertine architecture
    const lowerVol = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.8, 3.6, zSpan - 2.4)), whiteVillaMat);
    lowerVol.position.set(-2.3, 1.95, 0);
    const upperVol = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.8, 3.3, zSpan - 1.6)), whiteVillaMat);
    upperVol.position.set(-1.6, 5.4, 0);
    const roofSlab = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(7.6, 0.35, zSpan - 1.0)), teakWoodMat);
    roofSlab.position.set(-1.3, 7.22, 0);

    // Sea-view floor-to-ceiling glass facades (facing +X ocean!)
    const glassLow = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.8, zSpan - 3.6)), glassSeaMat);
    glassLow.position.set(0.65, 1.75, 0);
    const glassUp = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.6, zSpan - 2.8)), glassSeaMat);
    glassUp.position.set(1.85, 5.25, 0);

    // Twin center glass divider for Beachfront Twin Villas (บ้านคู่ริมทะเล)
    if (isTwin) {
      const twinWall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(7.2, 7.1, 0.45)), teakWoodMat);
      twinWall.position.set(-1.5, 3.65, 0);
      g.add(twinWall);
    }

    // Glowing Turquoise Infinity Pool + Teak Sun Deck + Beach Umbrella
    const poolFrame = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.8, 0.34, zSpan - 3.2)), whiteVillaMat);
    poolFrame.position.set(3.2, 0.24, 0);
    const poolWater = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.2, 0.38, zSpan - 3.8)), poolWaterMat);
    poolWater.position.set(3.2, 0.27, 0);

    const deck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.0, 0.28, zSpan - 2.6)), teakWoodMat);
    deck.position.set(1.0, 0.22, 0);

    const umbPole = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6)), darkMetalMat);
    umbPole.position.set(1.3, 1.35, isTwin ? -5.5 : -3.4);
    const umbTop = new THREE.Mesh(
      tracker.trackGeo(new THREE.ConeGeometry(1.45, 0.48, 8)),
      awningMats[idx % awningMats.length]
    );
    umbTop.position.set(1.3, 2.55, isTwin ? -5.5 : -3.4);

    // Balcony Glass Railing
    const balcGlass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.1, 0.95, zSpan - 1.8)), glassSeaMat);
    balcGlass.position.set(2.1, 4.15, 0);

    addShadeTree(g, -4.4, -(zSpan * 0.44), 0.9);
    addShadeTree(g, -4.4, zSpan * 0.44, 0.9);

    g.add(pad, lowerVol, upperVol, roofSlab, glassLow, glassUp, poolFrame, poolWater, deck, umbPole, umbTop, balcGlass);
    targetGroup.add(g);

    colliders.push({
      minX: vx - 5.5,
      maxX: vx + 5.2,
      minZ: vz - zSpan * 0.48,
      maxZ: vz + zSpan * 0.48,
    });
    routineAnchors.push({
      id: `beach_villa_${idx}`,
      kind: 'beach',
      x: vx + 8.5,
      z: vz,
      faceAngle: -Math.PI / 2,
    });
  };

  const beachVillaLots: Array<{ x: number; z: number; isTwin: boolean }> = [
    { x: 126, z: -174, isTwin: false },
    { x: 85, z: 26, isTwin: false },
    { x: 85, z: 52, isTwin: true },
    { x: 85, z: 105, isTwin: true },
    { x: 85, z: 174, isTwin: true },
    { x: 85, z: 226, isTwin: false },
  ];
  beachVillaLots.forEach((v, idx) => buildBeachfrontPoolVilla(v.x, v.z, v.isTwin, idx));

  // =========================================================================
  // 4. CENTRAL GREEN POCKET PARK & FOUNTAIN PLAZA (-105, -105)
  // =========================================================================
  {
    const park = new THREE.Group();
    park.position.set(-105, 0, -105);

    const grass = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(46, 0.18, 46)), parkGrassMat);
    grass.position.y = 0.09;
    const pathNS = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.4, 0.21, 46)), stonePathMat);
    pathNS.position.y = 0.105;
    const pathEW = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(46, 0.21, 4.4)), stonePathMat);
    pathEW.position.y = 0.105;

    // Central Tiered Water Fountain
    const basinOuter = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(4.6, 5.0, 0.72, 20)), whiteVillaMat);
    basinOuter.position.y = 0.42;
    const basinWater = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(4.1, 4.1, 0.65, 20)), poolWaterMat);
    basinWater.position.y = 0.46;
    const pillar = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.65, 0.95, 2.5, 12)), whiteVillaMat);
    pillar.position.y = 1.65;
    const topBowl = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(1.7, 0.7, 0.45, 16)), whiteVillaMat);
    topBowl.position.y = 2.8;
    const sprayRing = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(1.6, 0.12, 8, 20)), poolWaterMat);
    sprayRing.rotation.x = Math.PI / 2;
    sprayRing.position.y = 2.95;
    fountainRings.push(sprayRing);

    park.add(grass, pathNS, pathEW, basinOuter, basinWater, pillar, topBowl, sprayRing);

    // Park Benches + Shade Trees around quadrants
    const benchAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    benchAngles.forEach((ang, bi) => {
      const bx = Math.sin(ang + Math.PI / 4) * 8.2;
      const bz = Math.cos(ang + Math.PI / 4) * 8.2;
      const bench = new THREE.Group();
      bench.position.set(bx, 0.2, bz);
      bench.rotation.y = ang + Math.PI / 4 + Math.PI;
      const seat = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.4, 0.12, 0.62)), teakWoodMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.4, 0.52, 0.1)), teakWoodMat);
      back.position.set(0, 0.78, -0.26);
      bench.add(seat, back);
      park.add(bench);

      routineAnchors.push({
        id: `park_bench_${bi}`,
        kind: 'park',
        x: -105 + bx,
        z: -105 + bz,
        faceAngle: ang + Math.PI / 4 + Math.PI,
      });
    });

    const treeOffsets: Array<[number, number]> = [
      [-15, -15],
      [15, -15],
      [-15, 15],
      [15, 15],
      [-17, -6],
      [17, 6],
      [-6, 17],
      [6, -17],
    ];
    for (const [tx, tz] of treeOffsets) {
      addShadeTree(park, tx, tz, 1.35);
    }

    targetGroup.add(park);
    colliders.push({ minX: -110.2, maxX: -99.8, minZ: -110.2, maxZ: -99.8 });
  }

  // =========================================================================
  // 5. LIVING ROADSIDE STREET MARKETS, FOOD STALLS & ANIMATED VENDORS
  // =========================================================================
  const buildMarketStall = (
    sx: number,
    sz: number,
    ry: number,
    idx: number,
    kind: 'noodle' | 'fruit' | 'coffee' | 'seafood',
    includeDiningTable: boolean
  ) => {
    const gy = groundHeightAt(sx, sz);
    const stall = new THREE.Group();
    stall.position.set(sx, gy, sz);
    stall.rotation.y = ry;

    const awningMat = awningMats[idx % awningMats.length];

    // 4 Corner Steel Poles + Tilted Colorful Awning + Glowing String Bulbs
    for (const px of [-1.7, 1.7]) {
      for (const pz of [-1.05, 1.05]) {
        const pole = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.65, 6)), darkMetalMat);
        pole.position.set(px, 1.32, pz);
        stall.add(pole);
      }
    }
    const awning = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.8, 0.14, 2.6)), awningMat);
    awning.position.set(0, 2.68, 0.1);
    awning.rotation.x = 0.14;

    const awningTrim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.82, 0.24, 0.08)), whiteVillaMat);
    awningTrim.position.set(0, 2.46, 1.36);

    for (const bx of [-1.3, -0.45, 0.45, 1.3]) {
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(bx, 2.38, 1.24);
      stall.add(bulb);
    }

    // Service Counter
    const counter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.3, 0.96, 0.85)), teakWoodMat);
    counter.position.set(0, 0.48, 0.55);
    const counterTop = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.42, 0.08, 0.96)), steelMat);
    counterTop.position.set(0, 0.99, 0.55);

    // Rich Stall Goods on Counter
    if (kind === 'fruit') {
      for (let f = 0; f < 5; f++) {
        const fruit = new THREE.Mesh(
          fruitOrbGeo,
          f % 3 === 0 ? fruitMangoMat : f % 3 === 1 ? fruitOrangeMat : fruitMelonMat
        );
        fruit.position.set(-1.1 + f * 0.52, 1.14, 0.62);
        stall.add(fruit);
      }
    } else if (kind === 'coffee') {
      const espresso = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.72, 0.58, 0.48)), darkMetalMat);
      espresso.position.set(-0.7, 1.32, 0.52);
      const cupJar = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.16, 0.42, 10)), fruitOrangeMat);
      cupJar.position.set(0.65, 1.24, 0.55);
      stall.add(espresso, cupJar);
    } else {
      // Noodle / Seafood broth pot + sizzling pan + condiment rack
      const pot = new THREE.Mesh(potGeo, steelMat);
      pot.position.set(-0.75, 1.16, 0.55);
      const wok = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.16, 0.12, 12)), darkMetalMat);
      wok.position.set(0.35, 1.08, 0.55);
      const crate = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.62, 0.24, 0.44)), awningMat);
      crate.position.set(1.15, 1.15, 0.55);
      stall.add(pot, wok, crate);
    }

    // Animated Vendor NPC standing behind counter facing +Z (customers!)
    const vendorStyle: AnimatedVendorActor['style'] =
      kind === 'noodle' || kind === 'seafood' ? 'cook' : kind === 'fruit' ? 'wave' : 'serve';
    addVendorNpc(stall, 0, -0.35, 0, idx, vendorStyle);

    // Optional Outdoor Dining Table + Animated Seated Customers
    if (includeDiningTable) {
      const tblTop = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.5, 0.08, 0.95)), whiteVillaMat);
      tblTop.position.set(0, 0.78, 2.7);
      const tblLeg = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 0.78, 8)), darkMetalMat);
      tblLeg.position.set(0, 0.39, 2.7);
      const bowl = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(0.16, 0.1, 0.1, 10)), fruitOrangeMat);
      bowl.position.set(-0.25, 0.87, 2.7);
      stall.add(tblTop, tblLeg, bowl);

      addSeatedDiner(stall, -0.88, 2.7, Math.PI / 2, idx * 2);
      addSeatedDiner(stall, 0.88, 2.7, -Math.PI / 2, idx * 2 + 1);
    }

    stall.add(awning, awningTrim, counter, counterTop);
    targetGroup.add(stall);

    colliders.push({
      minX: sx - 1.9,
      maxX: sx + 1.9,
      minZ: sz - 1.4,
      maxZ: sz + 1.4,
    });
    routineAnchors.push({
      id: `market_stall_${idx}`,
      kind: kind === 'coffee' ? 'cafe' : 'market',
      x: sx + Math.sin(ry) * 2.1,
      z: sz + Math.cos(ry) * 2.1,
      faceAngle: ry + Math.PI,
    });
  };

  const marketStalls: Array<{
    x: number;
    z: number;
    ry: number;
    kind: 'noodle' | 'fruit' | 'coffee' | 'seafood';
    dining: boolean;
  }> = [
    // Central Avenue Street Food Row (immediately visible south & north of Victory Roundabout!)
    { x: 14.8, z: 42, ry: -Math.PI / 2, kind: 'noodle', dining: true },
    { x: 14.8, z: 49, ry: -Math.PI / 2, kind: 'fruit', dining: false },
    { x: 14.8, z: 56, ry: -Math.PI / 2, kind: 'coffee', dining: true },
    { x: -14.8, z: -44, ry: Math.PI / 2, kind: 'coffee', dining: true },
    { x: -14.8, z: -51, ry: Math.PI / 2, kind: 'fruit', dining: false },
    // Beachfront Boardwalk Seafood & Tropical Smoothie Market (safely on sand boardwalk east of coastal highway)
    { x: 123, z: -38, ry: Math.PI / 2, kind: 'seafood', dining: true },
    { x: 123, z: -29, ry: Math.PI / 2, kind: 'fruit', dining: false },
    { x: 123, z: 42, ry: Math.PI / 2, kind: 'seafood', dining: true },
    { x: 123, z: 51, ry: Math.PI / 2, kind: 'coffee', dining: true },
    // Suburban Village Entrance Morning Market
    { x: -46, z: 151.5, ry: Math.PI, kind: 'noodle', dining: true },
    { x: -37, z: 151.5, ry: Math.PI, kind: 'fruit', dining: false },
    { x: -28, z: 151.5, ry: Math.PI, kind: 'coffee', dining: true },
  ];
  marketStalls.forEach((st, idx) => buildMarketStall(st.x, st.z, st.ry, idx, st.kind, st.dining));

  // =========================================================================
  // 5. REAL OUTER-CITY DESTINATIONS (Breaking out of empty/grid outskirts!)
  // =========================================================================
  const creamStuccoMat = wallMats[1] ?? wallMats[0];
  const terracottaRoofMat = roofMats[0];
  const darkSlateRoofMat = roofMats[2] ?? roofMats[0];
  const concreteMat = drivewayMat;
  const grassMat = lawnMat;
  const warmWoodMat = teakWoodMat;
  const awningRedMat = awningMats[0];
  const awningBlueMat = awningMats[1] ?? awningMats[0];

  // 5A. North Suburban Gated Village & Clubhouse Pool (shifted to X = -105 so X = -40 Airport Blvd stays 100% open!)
  {
    const gateGroup = new THREE.Group();
    gateGroup.position.set(-105, 0, -220);
    const pillarL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 5.2, 2.2)), creamStuccoMat);
    pillarL.position.set(-6.5, 2.6, 0);
    const pillarR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(2.2, 5.2, 2.2)), creamStuccoMat);
    pillarR.position.set(6.5, 2.6, 0);
    const archBeam = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 1.3, 2.6)), terracottaRoofMat);
    archBeam.position.set(0, 5.3, 0);
    const guardHouse = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.2, 2.8, 3.2)), whiteVillaMat);
    guardHouse.position.set(-9.6, 1.4, -0.4);
    gateGroup.add(pillarL, pillarR, archBeam, guardHouse);
    targetGroup.add(gateGroup);
    colliders.push({ minX: -116.5, maxX: -110.5, minZ: -222, maxZ: -218 }, { minX: -99.8, maxX: -97.2, minZ: -222, maxZ: -218 });

    // Clubhouse + Turquoise Lap Pool + Shaded Terrace
    const club = new THREE.Group();
    club.position.set(-105, 0, -240);
    const clubDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(32, 0.25, 18)), concreteMat);
    clubDeck.position.y = 0.12;
    const clubHouse = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(14, 5.2, 10)), whiteVillaMat);
    clubHouse.position.set(-7.5, 2.7, -2);
    const clubRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 0.6, 12)), darkSlateRoofMat);
    clubRoof.position.set(-7.5, 5.6, -2);
    const clubPoolRim = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(13, 0.36, 9)), creamStuccoMat);
    clubPoolRim.position.set(7.5, 0.26, 1.0);
    const clubPoolWater = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11.6, 0.22, 7.6)), poolWaterMat);
    clubPoolWater.position.set(7.5, 0.36, 1.0);
    club.add(clubDeck, clubHouse, clubRoof, clubPoolRim, clubPoolWater);
    targetGroup.add(club);
    colliders.push({ minX: -120, maxX: -105.5, minZ: -247.5, maxZ: -236.5 });

    // Two-Story Detached Family Homes with 4-sided windows inside North Village (clear of Airport Blvd X = -40)
    const northHomes: Array<[number, number, number]> = [
      [-56, -238, 0],
      [-18, -238, 0],
      [18, -238, -Math.PI / 2],
      [42, -238, -Math.PI / 2],
    ];
    for (const [hx, hz, ry] of northHomes) {
      const h = new THREE.Group();
      h.position.set(hx, 0, hz);
      h.rotation.y = ry;
      const lawn = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 0.14, 15)), grassMat);
      lawn.position.y = 0.07;
      const f1 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(10.5, 3.6, 9.2)), creamStuccoMat);
      f1.position.set(0, 1.9, -1);
      const f2 = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.8, 3.3, 8.2)), whiteVillaMat);
      f2.position.set(-0.6, 5.3, -1.2);
      const roof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(7.2, 2.4, 4)), terracottaRoofMat);
      roof.position.set(-0.6, 8.1, -1.2);
      roof.rotation.y = Math.PI / 4;
      const carport = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.5, 0.22, 5.5)), darkMetalMat);
      carport.position.set(4.5, 3.1, 1.8);
      const wFront = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.4, 1.5, 0.16)), warmWinMat);
      wFront.position.set(-0.8, 5.2, 2.94);
      const wBack = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.4, 1.5, 0.16)), warmWinMat);
      wBack.position.set(-0.6, 5.2, -5.34);
      const wLowBack = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(4.2, 1.5, 0.16)), warmWinMat);
      wLowBack.position.set(0, 1.9, -5.64);
      const wSideL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.16, 1.4, 3.2)), warmWinMat);
      wSideL.position.set(-5.04, 5.2, -1.2);
      const wSideR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.16, 1.4, 3.2)), warmWinMat);
      wSideR.position.set(3.84, 5.2, -1.2);
      const nDoor = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.3, 2.2, 0.18)), warmWoodMat);
      nDoor.position.set(0.5, 1.25, 3.64);
      h.add(lawn, f1, f2, roof, carport, wFront, wBack, wLowBack, wSideL, wSideR, nDoor);
      targetGroup.add(h);
      colliders.push({ minX: hx - 6.2, maxX: hx + 6.2, minZ: hz - 6.0, maxZ: hz + 4.5 });
    }
  }

  // 5B. Full-Span South Urban Canal (CANAL_Z = 242, X = -200..+105) + Bridges, Boats & Farmers Market
  const canalWaterMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0891b2,
      emissive: 0x0e7490,
      emissiveIntensity: 0.38,
      roughness: 0.06,
      metalness: 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
  );
  const canalBoats: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
  {
    const canalWater = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(306, 0.14, 11.5)), canalWaterMat);
    canalWater.position.set(-47.5, -0.02, CANAL_Z);
    const northWall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(306, 0.42, 0.7)), concreteMat);
    northWall.position.set(-47.5, 0.21, CANAL_Z - 6.1);
    const southWall = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(306, 0.42, 0.7)), concreteMat);
    southWall.position.set(-47.5, 0.21, CANAL_Z + 6.1);
    targetGroup.add(canalWater, northWall, southWall);

    // Asphalt Road Overcrossings / Concrete Deck Bridges over South Canal for every NS Avenue
    for (const bx of [-140, -70, 0, 70]) {
      const bridgeDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(19, 0.34, 15.5)), darkMetalMat);
      bridgeDeck.position.set(bx, 0.15, CANAL_Z);
      const railL = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.45, 0.85, 15.5)), steelMat);
      railL.position.set(bx - 9.2, 0.55, CANAL_Z);
      const railR = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.45, 0.85, 15.5)), steelMat);
      railR.position.set(bx + 9.2, 0.55, CANAL_Z);
      targetGroup.add(bridgeDeck, railL, railR);
    }

    // Colorful Traditional Wooden Longtail Boats moored along South Canal
    [-175, -108, -32, 34, 88].forEach((boatX, bIdx) => {
      const boat = new THREE.Group();
      boat.position.set(boatX, 0.04, CANAL_Z);
      const hull = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(5.8, 0.45, 1.55)), warmWoodMat);
      const canopy = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.4, 0.12, 1.4)), awningRedMat);
      canopy.position.set(0, 1.1, 0);
      const crate = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.1, 0.38, 0.85)), awningBlueMat);
      crate.position.set(1.2, 0.35, 0);
      boat.add(hull, canopy, crate);
      targetGroup.add(boat);
      canalBoats.push({ group: boat, baseY: 0.04, phase: bIdx * 1.3 });
    });

    // Riverfront Farmers Market Promenade North Bank (Z = 228, X = -55..35)
    const plaza = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(82, 0.22, 18)), concreteMat);
    plaza.position.set(-15, 0.11, 227);
    const pier = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(16, 0.28, 7.0)), warmWoodMat);
    pier.position.set(-15, 0.3, 236.5);
    for (let p = -1; p <= 1; p++) {
      const px = -15 + p * 24;
      const roof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(7.8, 3.0, 4)), terracottaRoofMat);
      roof.position.set(px, 4.9, 225);
      roof.rotation.y = Math.PI / 4;
      const stallCounter = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.8, 1.05, 2.0)), warmWoodMat);
      stallCounter.position.set(px, 0.62, 225);
      targetGroup.add(roof, stallCounter);
      colliders.push({ minX: px - 3.8, maxX: px + 3.8, minZ: 223.5, maxZ: 226.5 });
    }
    targetGroup.add(plaza, pier);

    // Live South Market Vendors + Seated Diners
    buildMarketStall(-39, 230, 0, 20, 'fruit', true);
    buildMarketStall(-15, 230, 0, 21, 'noodle', true);
    buildMarketStall(9, 230, 0, 22, 'coffee', true);
  }

  // 5C. Touge Summit Coffee Viewpoint Deck (-394, -24) + Pine Forest + Highland Tea & Resort Village
  {
    const vy = groundHeightAt(-394, -24);
    const vpGroup = new THREE.Group();
    vpGroup.position.set(-394, vy, -24);
    const woodDeck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(20, 0.45, 16)), warmWoodMat);
    woodDeck.position.y = 0.22;
    const cabin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(9, 3.8, 7)), warmWoodMat);
    cabin.position.set(-4.5, 2.2, -3.2);
    const cabinRoof = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(10.6, 0.45, 8.6)), darkSlateRoofMat);
    cabinRoof.position.set(-4.5, 4.3, -3.2);
    cabinRoof.rotation.z = -0.08;
    const rail = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(19.6, 1.0, 0.2)), darkMetalMat);
    rail.position.set(0, 0.9, 7.8);
    vpGroup.add(woodDeck, cabin, cabinRoof, rail);
    targetGroup.add(vpGroup);
    colliders.push({ minX: -403.5, maxX: -393.5, minZ: -31.0, maxZ: -23.5 });

    // Instanced Lush Pine Forest across West Mountain Slopes (220 Pine Trees)
    const pineCoords: Array<{ x: number; z: number; scale: number; yaw: number }> = [];
    for (let pi = 0; pi < 360 && pineCoords.length < 220; pi++) {
      const px = -242 - ((pi * 73) % 210);
      const pz = -238 + ((pi * 137) % 476);
      if (isOnTougeRoad(px, pz, 13.5)) continue;
      if (isInsideMajorZone(px, pz, 4)) continue;
      if (Math.abs(px - -394) < 16 && Math.abs(pz - -24) < 14) continue;
      const gy = groundHeightAt(px, pz);
      if (gy < 0.3) continue;
      pineCoords.push({ x: px, z: pz, scale: 0.85 + ((pi * 19) % 7) * 0.14, yaw: (pi * 0.7) % (Math.PI * 2) });
    }
    if (pineCoords.length > 0) {
      const pTrunkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.9, 6));
      const pConeLowGeo = tracker.trackGeo(new THREE.ConeGeometry(2.25, 3.8, 7));
      const pConeMidGeo = tracker.trackGeo(new THREE.ConeGeometry(1.65, 3.4, 7));
      const pConeTopGeo = tracker.trackGeo(new THREE.ConeGeometry(1.05, 2.8, 7));
      const pineMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.88 }));
      const pineMidMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 }));
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, treeTrunkMat, pineCoords.length);
      const pLows = new THREE.InstancedMesh(pConeLowGeo, pineMat, pineCoords.length);
      const pMids = new THREE.InstancedMesh(pConeMidGeo, pineMidMat, pineCoords.length);
      const pHighs = new THREE.InstancedMesh(pConeTopGeo, treeCrownMat, pineCoords.length);
      const dummyPine = new THREE.Object3D();
      pineCoords.forEach((pt, idx) => {
        const py = groundHeightAt(pt.x, pt.z);
        dummyPine.position.set(pt.x, py + 1.45 * pt.scale, pt.z);
        dummyPine.rotation.set(0, pt.yaw, 0);
        dummyPine.scale.setScalar(pt.scale);
        dummyPine.updateMatrix();
        pTrunks.setMatrixAt(idx, dummyPine.matrix);
        dummyPine.position.set(pt.x, py + 3.4 * pt.scale, pt.z);
        dummyPine.updateMatrix();
        pLows.setMatrixAt(idx, dummyPine.matrix);
        dummyPine.position.set(pt.x, py + 5.2 * pt.scale, pt.z);
        dummyPine.updateMatrix();
        pMids.setMatrixAt(idx, dummyPine.matrix);
        dummyPine.position.set(pt.x, py + 6.9 * pt.scale, pt.z);
        dummyPine.updateMatrix();
        pHighs.setMatrixAt(idx, dummyPine.matrix);
      });
      pTrunks.instanceMatrix.needsUpdate = true;
      pLows.instanceMatrix.needsUpdate = true;
      pMids.instanceMatrix.needsUpdate = true;
      pHighs.instanceMatrix.needsUpdate = true;
      targetGroup.add(pTrunks, pLows, pMids, pHighs);
    }

    // 45 Stratified Granite Cliff Boulders along Mountain Ridges
    const boulderCoords: Array<{ x: number; z: number; sx: number; sy: number; sz: number }> = [];
    for (let bi = 0; bi < 100 && boulderCoords.length < 45; bi++) {
      const bx = -246 - ((bi * 97) % 190);
      const bz = -225 + ((bi * 179) % 450);
      if (isOnTougeRoad(bx, bz, 12.5) || isInsideMajorZone(bx, bz, 4)) continue;
      if (groundHeightAt(bx, bz) < 0.8) continue;
      boulderCoords.push({
        x: bx,
        z: bz,
        sx: 1.8 + (bi % 4) * 0.7,
        sy: 1.3 + (bi % 3) * 0.65,
        sz: 1.6 + ((bi + 1) % 4) * 0.65,
      });
    }
    if (boulderCoords.length > 0) {
      const rockGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
      const rockMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.94 }));
      const strataMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, boulderCoords.length);
      const strataCaps = new THREE.InstancedMesh(rockGeo, strataMat, boulderCoords.length);
      const dummyRock = new THREE.Object3D();
      boulderCoords.forEach((b, idx) => {
        const by = groundHeightAt(b.x, b.z);
        dummyRock.position.set(b.x, by + b.sy * 0.45, b.z);
        dummyRock.rotation.set(idx * 0.4, idx * 0.9, 0);
        dummyRock.scale.set(b.sx, b.sy, b.sz);
        dummyRock.updateMatrix();
        rocks.setMatrixAt(idx, dummyRock.matrix);

        dummyRock.position.set(b.x + b.sx * 0.28, by + b.sy * 0.82, b.z - b.sz * 0.18);
        dummyRock.rotation.set(idx * 0.7 + 0.3, idx * 1.1, 0.2);
        dummyRock.scale.set(b.sx * 0.68, b.sy * 0.44, b.sz * 0.72);
        dummyRock.updateMatrix();
        strataCaps.setMatrixAt(idx, dummyRock.matrix);
      });
      rocks.instanceMatrix.needsUpdate = true;
      strataCaps.instanceMatrix.needsUpdate = true;
      targetGroup.add(rocks, strataCaps);
    }

    // Highland Tea & Mountain Resort Village behind the Mountain (X = -450..-520, Z = -60..+60)
    const { HIGHLAND_VILLAGE_ZONE } = MAJOR_ZONES;
    const hvY = groundHeightAt(HIGHLAND_VILLAGE_ZONE.cx, 0);
    const villageGroup = new THREE.Group();
    const plazaPad = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(64, 0.24, 56)), concreteMat);
    plazaPad.position.set(-488, hvY + 0.08, 0);
    const mainLodge = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(14, 5.2, 12)), warmWoodMat);
    mainLodge.position.set(-502, hvY + 2.6, 0);
    const lodgeRoof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(10.5, 4.2, 4)), terracottaRoofMat);
    lodgeRoof.position.set(-502, hvY + 7.2, 0);
    lodgeRoof.rotation.y = Math.PI / 4;
    const lodgeWin = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(0.18, 2.4, 7.6)), warmWinMat);
    lodgeWin.position.set(-494.9, hvY + 2.6, 0);
    villageGroup.add(plazaPad, mainLodge, lodgeRoof, lodgeWin);
    colliders.push({ minX: -509.5, maxX: -494.5, minZ: -6.5, maxZ: 6.5 });

    // 10 Cozy A-Frame Highland Resort Chalets
    for (let c = 0; c < 10; c++) {
      const rowZ = c < 5 ? -36 : 36;
      const colX = -458 - (c % 5) * 14;
      const cy = groundHeightAt(colX, rowZ);
      const chalet = new THREE.Group();
      chalet.position.set(colX, cy, rowZ);
      chalet.rotation.y = rowZ < 0 ? 0 : Math.PI;
      const deck = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(8.6, 0.28, 9.6)), warmWoodMat);
      deck.position.y = 0.14;
      const body = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.6, 3.0, 6.8)), whiteVillaMat);
      body.position.set(0, 1.7, -0.5);
      const aRoof = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(5.6, 3.4, 4)), terracottaRoofMat);
      aRoof.position.set(0, 4.8, -0.5);
      aRoof.rotation.y = Math.PI / 4;
      const glowF = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.2, 1.6, 0.16)), warmWinMat);
      glowF.position.set(0, 1.8, 2.95);
      const glowB = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.2, 1.6, 0.16)), warmWinMat);
      glowB.position.set(0, 1.8, -3.95);
      chalet.add(deck, body, aRoof, glowF, glowB);
      villageGroup.add(chalet);
      colliders.push({ minX: colX - 4.0, maxX: colX + 4.0, minZ: rowZ - 4.2, maxZ: rowZ + 4.2 });
    }

    // Lush Green Highland Tea Plantation Terraces
    const teaGeo = tracker.trackGeo(new THREE.BoxGeometry(28, 0.9, 1.8));
    for (let tRow = 0; tRow < 5; tRow++) {
      const tz = -58 - tRow * 4.5;
      const ty = groundHeightAt(-472, tz);
      const teaHedge = new THREE.Mesh(teaGeo, bushMat);
      teaHedge.position.set(-472, ty + 0.45, tz);
      villageGroup.add(teaHedge);
    }
    targetGroup.add(villageGroup);
  }

  // Enable shadows only on opaque district structures (never shared sky/ground)
  for (let idx = childStartIdx; idx < targetGroup.children.length; idx++) {
    targetGroup.children[idx].traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mat = m.material as THREE.Material | undefined;
        if (mat && !mat.transparent) {
          m.castShadow = !(m.geometry instanceof THREE.PlaneGeometry);
          m.receiveShadow = true;
        }
      }
    });
  }

  return {
    colliders,
    routineAnchors,
    update: (_dt, nowSec) => {
      // Animate roadside market vendors (cooking wok, waving at passersby, serving)
      for (const v of vendors) {
        const t = nowSec * 3.2 + v.phase;
        if (v.style === 'wave') {
          v.rightArm.rotation.x = -2.35 + Math.sin(t * 1.45) * 0.32;
          v.rightArm.rotation.z = -0.22 + Math.cos(t * 1.45) * 0.16;
          v.leftArm.rotation.x = -0.25 + Math.sin(t * 0.6) * 0.12;
        } else if (v.style === 'cook') {
          v.rightArm.rotation.x = -0.85 + Math.sin(t * 2.1) * 0.35;
          v.leftArm.rotation.x = -0.75 + Math.cos(t * 1.7) * 0.2;
        } else {
          v.rightArm.rotation.x = -0.72 + Math.sin(t * 1.1) * 0.25;
          v.leftArm.rotation.x = -0.55 - Math.sin(t * 1.1) * 0.2;
        }
        v.head.rotation.y = Math.sin(nowSec * 1.2 + v.phase) * 0.28;
      }

      // Animate seated street-food customers eating & chatting
      for (const d of diners) {
        d.rightArm.rotation.x = -0.52 + Math.sin(nowSec * 2.6 + d.phase) * 0.42;
        d.head.rotation.y = Math.sin(nowSec * 0.9 + d.phase) * 0.22;
      }

      // Shimmering park fountain water ring + South Canal boats & water ripple
      for (const ring of fountainRings) {
        const s = 0.92 + Math.sin(nowSec * 4.2) * 0.1;
        ring.scale.set(s, s, 1);
      }
      canalWaterMat.emissiveIntensity = 0.34 + Math.sin(nowSec * 2.1) * 0.1;
      for (const cb of canalBoats) {
        cb.group.position.y = cb.baseY + Math.sin(nowSec * 1.65 + cb.phase) * 0.06;
        cb.group.rotation.z = Math.sin(nowSec * 1.2 + cb.phase) * 0.035;
      }
    },
  };
}
