import * as THREE from 'three';
import type { SharedWorldMaterials } from './gtaAtmosphere';

/**
 * Modular Architectural Building Asset System (Phase B5).
 *
 * Replaces repetitive bare boxes with 10 distinct architectural archetypes:
 * 1. residential_house      - Multi-wing pitched-roof home with porch, carport & window glazing
 * 2. apartment              - Mid/high-rise residential tower with balcony slabs, stair core & rooftop tank
 * 3. office                 - Curtain-wall office tower with podium, vertical fins & mechanical crown
 * 4. commercial             - Bangkok shophouse arcade row with varied heights, 3D awnings & signage
 * 5. shopping_center        - Wide retail mall podium with atrium skylight, entrance marquee & louvers
 * 6. hotel                  - Podium + slender setback tower with porte-cochère, balconies & sky pool
 * 7. restaurant             - Warm timber pergola dining pavilion with terrace apron & fascia sign
 * 8. convenience_store      - Corner glazed storefront with wrap-around canopy band & rooftop AC units
 * 9. industrial             - Sawtooth/monitor warehouse hall with loading dock canopy & vent stacks
 * 10. public_infrastructure - Colonnade civic hall/station with marble plinth, columns & dome/skylight
 *
 * Pure spec generation (`pickArchitecturalArchetype`, `buildModularBuildingSpec`) has zero DOM/WebGL
 * dependencies so every archetype's dimensions, silhouettes, collision proxies, and interior anchors
 * can be unit-tested deterministically.
 */

export type BuildingArchetype =
  | 'residential_house'
  | 'apartment'
  | 'office'
  | 'commercial'
  | 'shopping_center'
  | 'hotel'
  | 'restaurant'
  | 'convenience_store'
  | 'industrial'
  | 'public_infrastructure';

export const ALL_BUILDING_ARCHETYPES: readonly BuildingArchetype[] = [
  'residential_house',
  'apartment',
  'office',
  'commercial',
  'shopping_center',
  'hotel',
  'restaurant',
  'convenience_store',
  'industrial',
  'public_infrastructure',
];

export type FacadeStyle =
  | 'curtain_wall'
  | 'precast_fins'
  | 'shophouse_arcade'
  | 'balcony_ribbed'
  | 'timber_glass'
  | 'corrugated_bay'
  | 'colonnade_marble'
  | 'stucco_residential';

export type RoofStyle =
  | 'pitched_hip'
  | 'stepped_crown'
  | 'parapet_flat'
  | 'atrium_skylight'
  | 'helipad_pool'
  | 'sawtooth_monitor'
  | 'civic_dome';

export interface ModularBuildingSpec {
  archetype: BuildingArchetype;
  facade: FacadeStyle;
  roof: RoofStyle;
  width: number;
  depth: number;
  height: number;
  floors: number;
  yawRad: number;
  seed: number;
  hasGroundCanopy: boolean;
  hasRooftopMechanical: boolean;
  /** Exact collision proxy half-extents & height in local building space */
  collisionProxy: {
    halfW: number;
    halfD: number;
    height: number;
  };
  /** Anchor coordinate for future walk-in interior entrance door */
  interiorAnchor: {
    localX: number;
    localZ: number;
    yawRad: number;
  };
  materialIndices: {
    glassIdx: number;
    wallIdx: number;
    awningIdx: number;
    billboardIdx: number;
    roofIdx: number;
  };
}

function detRand(seed: number, salt: number): number {
  const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * District-aware archetype selector giving each island/biome a distinct realistic skyline mix.
 */
export function pickArchitecturalArchetype(
  seed: number,
  biome: string,
  islandId: string,
  distCenterM: number
): BuildingArchetype {
  const roll = Math.floor(detRand(seed, 1) * 100);

  if (biome === 'cbd') {
    if (islandId === 'thonburi_west') {
      const pool: BuildingArchetype[] = [
        'commercial',
        'commercial',
        'restaurant',
        'convenience_store',
        'apartment',
        'public_infrastructure',
        'shopping_center',
        'hotel',
      ];
      return pool[roll % pool.length];
    }
    if (islandId === 'marina_casino') {
      const pool: BuildingArchetype[] = [
        'hotel',
        'hotel',
        'apartment',
        'shopping_center',
        'restaurant',
        'office',
        'convenience_store',
      ];
      return pool[roll % pool.length];
    }
    if (distCenterM < 950) {
      const corePool: BuildingArchetype[] = [
        'office',
        'office',
        'hotel',
        'apartment',
        'shopping_center',
        'commercial',
        'public_infrastructure',
        'office',
        'convenience_store',
        'restaurant',
      ];
      return corePool[roll % corePool.length];
    }
    const midPool: BuildingArchetype[] = [
      'apartment',
      'office',
      'commercial',
      'shopping_center',
      'convenience_store',
      'restaurant',
      'industrial',
      'hotel',
      'public_infrastructure',
    ];
    return midPool[roll % midPool.length];
  }

  // Suburb / coast / outer island / highland townships
  if (roll < 52) return 'residential_house';
  if (roll < 64) return 'convenience_store';
  if (roll < 74) return 'restaurant';
  if (roll < 84) return 'commercial';
  if (roll < 92) return 'industrial';
  if (roll < 97) return 'apartment';
  return 'public_infrastructure';
}

/**
 * Generates a complete, ground-flush, collision-matched building specification for any archetype.
 */
export function buildModularBuildingSpec(
  archetype: BuildingArchetype,
  width: number,
  depth: number,
  baseHeight: number,
  seed: number,
  yawRad = 0
): ModularBuildingSpec {
  const safeW = Math.max(8, width);
  const safeD = Math.max(8, depth);
  const r2 = detRand(seed, 2);
  const r3 = detRand(seed, 3);
  const r4 = detRand(seed, 4);

  let facade: FacadeStyle = 'curtain_wall';
  let roof: RoofStyle = 'parapet_flat';
  let height = Math.max(4, baseHeight);
  let hasGroundCanopy = true;
  let hasRooftopMechanical = false;
  let colHalfW = safeW * 0.48;
  let colHalfD = safeD * 0.48;

  switch (archetype) {
    case 'residential_house': {
      const styleIdx = Math.abs(Math.floor(seed)) % 4;
      facade = styleIdx === 0 ? 'timber_glass' : styleIdx === 2 ? 'balcony_ribbed' : 'stucco_residential';
      roof = styleIdx === 0 ? 'parapet_flat' : styleIdx === 2 ? 'stepped_crown' : 'pitched_hip';
      height =
        styleIdx === 2
          ? 7.8 + r3 * 2.2
          : styleIdx === 0
          ? 6.6 + r3 * 1.8
          : r2 > 0.42
          ? 6.2 + r3 * 1.6
          : 3.9 + r3 * 0.9;
      // Only ~50% of houses have a covered carport/canopy — never copy-paste the same carport on every house!
      hasGroundCanopy = styleIdx === 1 || styleIdx === 3;
      colHalfW = safeW * 0.5;
      colHalfD = safeD * 0.5;
      break;
    }
    case 'apartment':
      facade = 'balcony_ribbed';
      roof = 'parapet_flat';
      height = Math.max(18, Math.min(54, baseHeight * 0.85));
      hasRooftopMechanical = true;
      colHalfW = safeW * 0.46;
      colHalfD = safeD * 0.46;
      break;
    case 'office':
      facade = r2 > 0.45 ? 'precast_fins' : 'curtain_wall';
      roof = r3 > 0.5 ? 'stepped_crown' : 'parapet_flat';
      height = Math.max(26, baseHeight);
      hasRooftopMechanical = true;
      colHalfW = safeW * 0.46;
      colHalfD = safeD * 0.46;
      break;
    case 'commercial':
      facade = 'shophouse_arcade';
      roof = 'parapet_flat';
      height = 12.5 + r2 * 7.5;
      colHalfW = safeW * 0.48;
      colHalfD = safeD * 0.44;
      break;
    case 'shopping_center':
      facade = 'curtain_wall';
      roof = 'atrium_skylight';
      height = 14.5 + r2 * 7.0;
      colHalfW = safeW * 0.5;
      colHalfD = safeD * 0.48;
      break;
    case 'hotel':
      facade = 'balcony_ribbed';
      roof = 'helipad_pool';
      height = Math.max(24, baseHeight * 0.96);
      hasRooftopMechanical = true;
      colHalfW = safeW * 0.46;
      colHalfD = safeD * 0.46;
      break;
    case 'restaurant':
      facade = 'timber_glass';
      roof = r2 > 0.5 ? 'pitched_hip' : 'parapet_flat';
      height = 5.4 + r2 * 2.8;
      colHalfW = safeW * 0.46;
      colHalfD = safeD * 0.46;
      break;
    case 'convenience_store':
      facade = 'timber_glass';
      roof = 'parapet_flat';
      height = 4.6 + r2 * 1.4;
      hasRooftopMechanical = true;
      colHalfW = safeW * 0.48;
      colHalfD = safeD * 0.48;
      break;
    case 'industrial':
      facade = 'corrugated_bay';
      roof = 'sawtooth_monitor';
      height = 9.5 + r2 * 5.0;
      hasRooftopMechanical = true;
      colHalfW = safeW * 0.49;
      colHalfD = safeD * 0.49;
      break;
    case 'public_infrastructure':
      facade = 'colonnade_marble';
      roof = 'civic_dome';
      height = 14.0 + r2 * 5.5;
      colHalfW = safeW * 0.48;
      colHalfD = safeD * 0.48;
      break;
  }

  return {
    archetype,
    facade,
    roof,
    width: safeW,
    depth: safeD,
    height,
    floors: Math.max(1, Math.round(height / 3.4)),
    yawRad,
    seed,
    hasGroundCanopy,
    hasRooftopMechanical,
    collisionProxy: {
      halfW: colHalfW,
      halfD: colHalfD,
      height,
    },
    interiorAnchor: {
      localX: 0,
      localZ: colHalfD + 0.85,
      yawRad,
    },
    materialIndices: {
      glassIdx: Math.floor(r2 * 100),
      wallIdx: Math.floor(r3 * 100),
      awningIdx: Math.floor(r4 * 100),
      billboardIdx: Math.floor(detRand(seed, 5) * 100),
      roofIdx: Math.floor(detRand(seed, 6) * 100),
    },
  };
}

/**
 * Constructs a rich multi-part Three.js building group strictly from `SharedWorldMaterials`
 * so `worldChunkStreamer`'s static per-material batcher merges all parts into ~15 draw calls per chunk.
 */
export function buildModularBuildingGroup(
  spec: ModularBuildingSpec,
  mats: SharedWorldMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  isSoftwareGl: boolean
): THREE.Group {
  const grp = new THREE.Group();
  grp.rotation.y = spec.yawRad;

  const { width: w, depth: d, height: h, materialIndices: mi } = spec;
  const glassMat = mats.glassTowers[mi.glassIdx % mats.glassTowers.length];
  const wallMat = mats.suburbWalls[mi.wallIdx % mats.suburbWalls.length];
  const concreteMat = mats.concreteWalls[mi.wallIdx % mats.concreteWalls.length];
  const shopMat = mats.shophouseWalls[mi.wallIdx % mats.shophouseWalls.length];
  const awningMat = mats.awningMats[mi.awningIdx % mats.awningMats.length];
  const billboardMat = mats.billboardMats[mi.billboardIdx % mats.billboardMats.length];
  const roofTileMat = mats.roofTiles[mi.roofIdx % mats.roofTiles.length];
  const cast = !isSoftwareGl;

  const addBox = (
    bw: number,
    bh: number,
    bd: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    castShadow = false
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, bd)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast && castShadow;
    mesh.receiveShadow = true;
    grp.add(mesh);
    return mesh;
  };

  switch (spec.archetype) {
    case 'residential_house': {
      const variant = Math.abs(Math.floor(spec.seed)) % 4;
      const homeGlass = mats.architecturalGlass;
      // Grounded stone foundation plinth anchored into terrain (eliminates floating box edges!)
      addBox(w * 0.96, 0.7, d * 0.92, concreteMat, 0, -0.05, 0);
      // Low landscaped boundary garden wall + front entry gate pillars
      addBox(w * 1.02, 1.05, 0.22, wallMat, 0, 0.52, -d * 0.49);
      addBox(0.22, 1.05, d * 0.96, wallMat, -w * 0.5, 0.52, 0);
      addBox(0.22, 1.05, d * 0.96, wallMat, w * 0.5, 0.52, 0);
      addBox(0.46, 1.5, 0.46, mats.artDecoLimestone, -w * 0.22, 0.75, d * 0.49);
      addBox(0.46, 1.5, 0.46, mats.artDecoLimestone, w * 0.22, 0.75, d * 0.49);

      if (variant === 0) {
        // Modern 2-story stepped architectural pool-villa style with cantilevered fascia, mullions, timber slats & AC unit
        const gH = h * 0.52;
        const uH = h * 0.48;
        addBox(w * 0.9, gH, d * 0.84, wallMat, 0, gH * 0.5 + 0.2, 0, true);
        addBox(w * 0.66, uH, d * 0.72, mats.marbleCivic, -w * 0.12, gH + uH * 0.5 + 0.2, -d * 0.06, true);
        // Deep-set floor-to-ceiling glazing + vertical dark-steel window mullions
        addBox(w * 0.56, gH * 0.76, d * 0.86, homeGlass, w * 0.1, gH * 0.42 + 0.2, 0);
        for (let m = -1; m <= 1; m++) {
          addBox(0.14, gH * 0.78, d * 0.88, mats.darkSteel, w * 0.1 + m * w * 0.17, gH * 0.42 + 0.2, 0);
        }
        addBox(w * 0.48, uH * 0.64, d * 0.74, homeGlass, -w * 0.12, gH + uH * 0.5 + 0.2, -d * 0.06);
        // Timber privacy louver screen on upper facade
        for (let s = 0; s < 4; s++) {
          addBox(0.16, uH * 0.85, 0.42, mats.timberEaves, w * 0.14 + s * 0.38, gH + uH * 0.5 + 0.2, d * 0.28);
        }
        // Deep cantilevered dark-steel roof eaves + parapet + AC condenser
        addBox(w * 0.82, 0.42, d * 0.88, mats.darkSteel, -w * 0.1, h + 0.38, -d * 0.04);
        addBox(1.1, 0.82, 0.58, concreteMat, -w * 0.36, h + 0.9, -d * 0.2);
        // Glass balcony balustrade seated squarely on ground-floor terrace slab
        addBox(w * 0.3, 0.92, 0.12, homeGlass, w * 0.28, gH + 0.66, d * 0.39);
        addBox(w * 0.32, 0.1, 0.16, mats.darkSteel, w * 0.28, gH + 1.12, d * 0.39);
        addBox(0.12, 0.92, d * 0.76, homeGlass, w * 0.43, gH + 0.66, 0);
      } else if (variant === 1) {
        // Thai contemporary tropical veranda house: dual-tier hip roof, deep timber eaves, wraparound terrace & columns
        addBox(w * 0.84, h, d * 0.72, mats.artDecoLimestone, 0, h * 0.5 + 0.2, -d * 0.08, true);
        addBox(w * 0.9, 0.42, d * 0.38, mats.timberEaves, 0, 0.32, d * 0.3);
        // Front veranda columns supporting overhang
        for (const cx of [-w * 0.38, -w * 0.12, w * 0.12, w * 0.38]) {
          addBox(0.24, Math.min(3.3, h * 0.56), 0.24, mats.timberEaves, cx, Math.min(3.3, h * 0.56) * 0.5 + 0.4, d * 0.42);
        }
        addBox(w * 0.6, Math.min(2.1, h * 0.42), d * 0.76, homeGlass, 0, h * 0.52 + 0.2, -d * 0.08);
        addBox(w * 0.98, 0.32, d * 0.98, mats.timberEaves, 0, h + 0.24, -d * 0.04);
        const lowHipGeo = trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.8, 2.35, 4));
        lowHipGeo.rotateY(Math.PI / 4);
        const lowHip = new THREE.Mesh(lowHipGeo, roofTileMat);
        lowHip.position.set(0, h + 1.48, -d * 0.04);
        lowHip.castShadow = cast;
        const crownGeo = trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.4, 1.55, 4));
        crownGeo.rotateY(Math.PI / 4);
        const crown = new THREE.Mesh(crownGeo, mats.timberEaves);
        crown.position.set(0, h + 2.65, -d * 0.04);
        grp.add(lowHip, crown);
      } else if (variant === 2) {
        // Upscale twin-bay urban townhome with deep recessed balconies, glass rails, window mullions & warm timber soffits
        const bayW = w * 0.46;
        for (const side of [-1, 1] as const) {
          const bh = side < 0 ? h : h * 0.92;
          const bx = side * (w * 0.24);
          addBox(bayW, bh, d * 0.84, side < 0 ? wallMat : mats.artDecoLimestone, bx, bh * 0.5 + 0.2, -d * 0.02, true);
          // Horizontal floor slab bands & glass balcony rails
          addBox(bayW * 0.96, 0.28, 1.35, mats.darkSteel, bx, bh * 0.44 + 0.2, d * 0.44);
          addBox(bayW * 0.9, 0.88, 0.1, homeGlass, bx, bh * 0.44 + 0.78, d * 0.5);
          addBox(bayW * 0.96, 0.22, 1.45, mats.timberEaves, bx, bh * 0.78 + 0.2, d * 0.44);
          // Framed recessed tall window glass
          addBox(bayW * 0.7, bh * 0.34, 0.18, homeGlass, bx, bh * 0.61 + 0.2, d * 0.41);
          addBox(0.14, bh * 0.36, 0.22, mats.darkSteel, bx, bh * 0.61 + 0.2, d * 0.42);
          // Dark architectural parapet cap
          addBox(bayW * 1.02, 0.58, d * 0.92, mats.darkSteel, bx, bh + 0.48, 0);
        }
      } else {
        // Classic suburban detached home with garage wing, timber eaves, front entry columns & pitched terracotta roof
        addBox(w * 0.86, h, d * 0.8, wallMat, w * 0.06, h * 0.5 + 0.2, 0, true);
        addBox(w * 0.38, Math.min(3.4, h * 0.66), d * 0.66, concreteMat, -w * 0.36, Math.min(3.4, h * 0.66) * 0.5 + 0.2, d * 0.14);
        // Segmented roll-up garage door panel
        addBox(w * 0.28, 2.35, 0.18, mats.darkSteel, -w * 0.36, 1.38, d * 0.47);
        // Window glazing with dark trim mullions
        addBox(w * 0.58, Math.min(1.6, h * 0.34), d * 0.83, homeGlass, w * 0.06, (h > 5 ? h * 0.64 : h * 0.5) + 0.2, 0);
        addBox(w * 0.94, 0.24, d * 0.9, mats.timberEaves, w * 0.06, h + 0.22, 0);
        // Entry porch awning + columns
        addBox(w * 0.36, 0.24, 1.95, mats.timberEaves, w * 0.22, 2.95, d * 0.46);
        addBox(0.18, 2.95, 0.18, mats.darkSteel, w * 0.08, 1.48, d * 0.46 + 0.8);
        addBox(0.18, 2.95, 0.18, mats.darkSteel, w * 0.36, 1.48, d * 0.46 + 0.8);
        const roofGeo = trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.85, 4));
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, roofTileMat);
        roof.position.set(w * 0.06, h + 1.62, 0);
        roof.castShadow = cast;
        grp.add(roof);
      }
      break;
    }

    case 'apartment': {
      // Ground arrival podium lobby with deep stone plinth, glass atrium & porte-cochère canopy
      addBox(w * 0.98, 0.9, d * 0.98, concreteMat, 0, -0.05, 0);
      addBox(w * 0.94, 4.8, d * 0.94, mats.artDecoLimestone, 0, 2.4, 0, true);
      addBox(w * 0.78, 3.6, d * 0.96, mats.architecturalGlass, 0, 2.1, 0);
      addBox(w * 0.54, 0.38, 3.0, mats.darkSteel, 0, 4.1, d * 0.48 + 1.4);
      addBox(0.24, 4.1, 0.24, mats.darkSteel, -w * 0.24, 2.05, d * 0.48 + 2.6);
      addBox(0.24, 4.1, 0.24, mats.darkSteel, w * 0.24, 2.05, d * 0.48 + 2.6);

      // Recessed residential curtain-wall core shaft
      const shaftH = Math.max(10, h - 4.8);
      addBox(w * 0.76, shaftH, d * 0.76, glassMat, 0, 4.8 + shaftH * 0.5, 0, true);

      // Rhythmic floor slabs + transparent tinted balcony glass balustrades + vertical architectural fins!
      const floorStep = 3.8;
      for (let sy = 4.8 + floorStep; sy < h - 0.8; sy += floorStep) {
        const shiftX = Math.round(sy / floorStep) % 2 === 0 ? 0.35 : -0.35;
        addBox(w * 0.94, 0.34, d * 0.92, mats.marbleCivic, shiftX, sy, 0);
        // Glass balcony rail bands along front & back edges (realistic luxury Bangkok condo facade!)
        addBox(w * 0.92, 0.95, 0.14, mats.architecturalGlass, shiftX, sy + 0.62, d * 0.45);
        addBox(w * 0.92, 0.95, 0.14, mats.architecturalGlass, shiftX, sy + 0.62, -d * 0.45);
      }

      // Vertical shadow-gap structural fins + elevator core shaft rising cleanly past roof
      addBox(w * 0.22, h + 3.2, d * 0.24, concreteMat, -w * 0.34, (h + 3.2) * 0.5, -d * 0.34);
      for (const fx of [-w * 0.38, w * 0.38]) {
        addBox(0.65, shaftH + 0.4, d * 0.84, mats.darkSteel, fx, 4.8 + shaftH * 0.5, 0);
      }

      // Rooftop sky-garden pergola, parapet, elevator bulkhead & twin water tanks
      addBox(w * 0.88, 1.25, d * 0.88, concreteMat, 0, h + 0.62, 0);
      addBox(w * 0.76, 0.18, d * 0.76, mats.parkGrass, 0, h + 1.28, 0);
      addBox(w * 0.42, 0.24, d * 0.34, mats.timberEaves, w * 0.14, h + 3.25, d * 0.16);
      for (const px of [w * 0.0, w * 0.28]) {
        addBox(0.22, 2.0, 0.22, mats.darkSteel, px, h + 2.25, d * 0.04);
        addBox(0.22, 2.0, 0.22, mats.darkSteel, px, h + 2.25, d * 0.28);
      }
      const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.15, 2.4, 10)), mats.darkSteel);
      tank.position.set(-w * 0.22, h + 2.5, -d * 0.18);
      grp.add(tank);
      break;
    }

    case 'office': {
      // Double-height lobby podium with canopy
      const podiumH = 5.2;
      addBox(w * 0.96, podiumH, d * 0.96, mats.artDecoLimestone, 0, podiumH * 0.5, 0, true);
      addBox(w * 0.55, 0.36, 2.8, mats.darkSteel, 0, 4.0, d * 0.48 + 1.2);

      // Curtain-wall office shaft
      const towerH = h - podiumH;
      addBox(w * 0.82, towerH, d * 0.82, glassMat, 0, podiumH + towerH * 0.5, 0, true);

      // Vertical precast facade fins (breaks flat box silhouette!)
      if (spec.facade === 'precast_fins') {
        const finCount = 4;
        for (let f = 0; f < finCount; f++) {
          const t = (f / (finCount - 1) - 0.5) * 2;
          const fx = t * w * 0.34;
          addBox(0.55, towerH, d * 0.86, mats.marbleCivic, fx, podiumH + towerH * 0.5, 0);
        }
      }

      if (spec.roof === 'stepped_crown') {
        addBox(w * 0.64, 5.4, d * 0.64, mats.artDecoLimestone, 0, h + 2.7, 0);
        addBox(w * 0.42, 3.2, d * 0.42, mats.goldAccent, 0, h + 7.0, 0);
        const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.85, 11, 8)), mats.goldAccent);
        spire.position.y = h + 13.5;
        grp.add(spire);
      } else {
        addBox(w * 0.86, 1.5, d * 0.86, mats.darkSteel, 0, h + 0.75, 0);
        addBox(w * 0.42, 2.6, d * 0.36, concreteMat, -w * 0.14, h + 2.4, -d * 0.1);
      }
      break;
    }

    case 'commercial': {
      // Bangkok 3-bay shophouse arcade row with varied unit heights, awnings & signage
      const units = 3;
      const unitW = w / units;
      for (let u = 0; u < units; u++) {
        const uh = h * (0.86 + detRand(spec.seed, 10 + u) * 0.24);
        const ux = -w * 0.5 + unitW * (u + 0.5);
        const unitWall = mats.shophouseWalls[(mi.wallIdx + u) % mats.shophouseWalls.length];
        addBox(unitW - 0.28, uh, d * 0.86, unitWall, ux, uh * 0.5, 0, true);
        addBox(unitW * 0.74, uh * 0.46, d * 0.89, glassMat, ux, uh * 0.6, 0);
        const awn = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(unitW - 0.4, 0.34, 2.4)),
          mats.awningMats[(mi.awningIdx + u) % mats.awningMats.length]
        );
        awn.position.set(ux, 3.7, d * 0.46);
        awn.rotation.x = 0.28;
        grp.add(awn);
      }
      addBox(w * 0.76, 3.2, 0.44, billboardMat, 0, h + 1.4, d * 0.44);
      // Steel roof struts anchoring the shophouse billboard cleanly to the roof parapet
      addBox(0.28, 2.4, 0.28, mats.darkSteel, -w * 0.28, h + 0.2, d * 0.42);
      addBox(0.28, 2.4, 0.28, mats.darkSteel, w * 0.28, h + 0.2, d * 0.42);
      break;
    }

    case 'shopping_center': {
      // Broad retail podium + angled louver fins + glazed rooftop atrium skylight + entrance marquee
      addBox(w, h, d, mats.marbleCivic, 0, h * 0.5, 0, true);
      addBox(w * 0.88, h * 0.48, d + 0.16, glassMat, 0, h * 0.44, 0);
      addBox(w * 0.96, 1.4, d * 0.96, mats.darkSteel, 0, h + 0.7, 0);
      // Skylight atrium crown
      const atrium = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(w * 0.26, w * 0.34, 3.2, 6)),
        glassMat
      );
      atrium.position.y = h + 2.4;
      grp.add(atrium);
      // Entrance marquee & neon media board
      addBox(w * 0.52, 0.55, 3.4, awningMat, 0, 4.4, d * 0.5 + 1.4);
      addBox(w * 0.68, 4.4, 0.42, billboardMat, 0, h * 0.78, d * 0.52);
      break;
    }

    case 'hotel': {
      // Luxury podium + porte-cochère + setback tower + rhythmic balcony ribs + infinity pool crown
      const podH = 6.0;
      addBox(w * 0.94, podH, d * 0.94, mats.artDecoLimestone, 0, podH * 0.5, 0, true);
      addBox(w * 0.48, 0.42, 3.6, mats.goldAccent, 0, 4.2, d * 0.48 + 1.6);

      const towerH = h - podH;
      addBox(w * 0.72, towerH, d * 0.72, glassMat, 0, podH + towerH * 0.5, 0, true);
      for (let fy = podH + 5.2; fy < h - 1.2; fy += 5.2) {
        addBox(w * 0.78, 0.42, d * 0.78, mats.marbleCivic, 0, fy, 0);
      }
      // Crown + rooftop infinity pool cleanly above crown deck (zero Z-fighting!)
      addBox(w * 0.78, 1.4, d * 0.78, mats.goldAccent, 0, h + 0.7, 0);
      addBox(w * 0.58, 0.42, d * 0.42, mats.marbleCivic, 0, h + 1.5, 0);
      addBox(w * 0.52, 0.16, d * 0.36, mats.fountainWater, 0, h + 1.72, 0);
      break;
    }

    case 'restaurant': {
      // Warm timber/glass dining pavilion + extended outdoor pergola canopy + glowing sign
      addBox(w * 0.86, h, d * 0.74, mats.terracottaFacade, 0, h * 0.5, -d * 0.08, true);
      addBox(w * 0.78, h * 0.56, d * 0.76, mats.architecturalGlass, 0, h * 0.42, -d * 0.08);
      // Timber pergola overhang facing street
      addBox(w * 0.94, 0.32, 3.2, mats.timberEaves, 0, 3.4, d * 0.38);
      for (const px of [-w * 0.38, 0, w * 0.38]) {
        addBox(0.24, 3.4, 0.24, mats.darkSteel, px, 1.7, d * 0.48);
      }
      if (spec.roof === 'pitched_hip') {
        const roofGeo = trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.68, 2.2, 4));
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, roofTileMat);
        roof.position.set(0, h + 1.1, -d * 0.08);
        grp.add(roof);
      } else {
        addBox(w * 0.9, 0.8, d * 0.78, mats.timberEaves, 0, h + 0.4, -d * 0.08);
      }
      addBox(w * 0.66, 1.1, 0.28, billboardMat, 0, h + 0.65, d * 0.34);
      break;
    }

    case 'convenience_store': {
      // Crisp bright storefront with iconic glowing wrap-around fascia band & clean glass
      addBox(w * 0.92, h, d * 0.84, shopMat, 0, h * 0.5, -d * 0.05, true);
      addBox(w * 0.82, h * 0.58, d * 0.86, mats.architecturalGlass, 0, h * 0.38, -d * 0.05);
      addBox(w * 0.98, 0.95, d * 0.98, awningMat, 0, h - 0.35, -d * 0.02);
      addBox(w * 0.98, 0.38, 2.2, mats.goldAccent, 0, h - 0.72, d * 0.46);
      for (const acX of [-w * 0.22, w * 0.18]) {
        addBox(1.8, 0.95, 1.4, mats.darkSteel, acX, h + 0.48, -d * 0.15);
      }
      break;
    }

    case 'industrial': {
      // Wide corrugated warehouse hall + sawtooth skylights + loading dock canopy + exhaust stacks
      addBox(w, h, d, concreteMat, 0, h * 0.5, 0, true);
      // Dark steel structural ribs
      for (const rx of [-w * 0.35, 0, w * 0.35]) {
        addBox(0.55, h + 0.3, d + 0.18, mats.darkSteel, rx, h * 0.5, 0);
      }
      // Loading dock canopy
      addBox(w * 0.62, 0.35, 2.6, mats.darkSteel, 0, 4.3, d * 0.5 + 1.2);
      // Sawtooth roof monitors
      const bays = 3;
      const bayD = (d * 0.82) / bays;
      for (let b = 0; b < bays; b++) {
        const bz = -d * 0.4 + bayD * (b + 0.5);
        addBox(w * 0.88, 2.1, bayD * 0.58, mats.darkSteel, 0, h + 1.05, bz);
        addBox(w * 0.84, 1.2, 0.2, glassMat, 0, h + 1.05, bz + bayD * 0.29);
      }
      // Silo vent stack
      const silo = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.2, h + 4.5, 10)), mats.steelPole);
      silo.position.set(w * 0.34, (h + 4.5) * 0.5, -d * 0.28);
      grp.add(silo);
      break;
    }

    case 'public_infrastructure': {
      // Colonnade civic hall / transit hub with stepped marble plinth, columns & copper dome
      addBox(w, 1.35, d, mats.marbleCivic, 0, 0.675, 0);
      const bodyH = Math.max(8, h - 1.35);
      addBox(w * 0.84, bodyH, d * 0.82, mats.marbleCivic, 0, 1.35 + bodyH * 0.5, 0, true);
      addBox(w * 0.94, 1.25, d * 0.94, mats.artDecoLimestone, 0, 1.35 + bodyH + 0.62, 0);
      const colGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.48, bodyH, 8));
      for (let c = -2; c <= 2; c++) {
        const cx = c * (w * 0.175);
        const colF = new THREE.Mesh(colGeo, mats.marbleCivic);
        colF.position.set(cx, 1.35 + bodyH * 0.5, d * 0.45);
        const colB = new THREE.Mesh(colGeo, mats.marbleCivic);
        colB.position.set(cx, 1.35 + bodyH * 0.5, -d * 0.45);
        grp.add(colF, colB);
      }
      const drum = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(w * 0.26, w * 0.28, 4.8, 16)),
        mats.marbleCivic
      );
      drum.position.y = 1.35 + bodyH + 3.6;
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(w * 0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
        mats.copperDome
      );
      dome.position.y = 1.35 + bodyH + 5.9;
      grp.add(drum, dome);
      break;
    }
  }

  return grp;
}
