import { PlacedFurnitureItem, PlacedFurnitureKind, PropertyTier } from '../types/game';
import { CityBoxCollider } from './cityCollisions';

export interface RoomPlacementSpec {
  roomW: number;
  roomD: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  blockedZones: CityBoxCollider[];
}

export function getFurnitureHalfExtents(
  kind: PlacedFurnitureKind,
  rotationDeg = 0
): { hw: number; hd: number } {
  let hw = 0.65;
  let hd = 0.65;
  switch (kind) {
    case 'hidden_safe':
      hw = 0.45;
      hd = 0.4;
      break;
    case 'cctv_system':
      hw = 0.3;
      hd = 0.3;
      break;
    case 'gym_rack':
      hw = 0.78;
      hd = 0.65;
      break;
    case 'bathtub_spa':
      hw = 0.88;
      hd = 0.48;
      break;
    case 'dining_table':
      hw = 0.84;
      hd = 0.48;
      break;
    case 'stove_pro':
      hw = 0.56;
      hd = 0.4;
      break;
    case 'plant_palm':
      hw = 0.38;
      hd = 0.38;
      break;
    case 'sofa_lounge':
      hw = 1.08;
      hd = 0.48;
      break;
    case 'bed_modern':
    case 'bed_king':
    case 'bed_single':
      hw = 0.96;
      hd = 1.12;
      break;
    case 'pc_desk':
      hw = 0.9;
      hd = 0.45;
      break;
    case 'fridge_smart':
      hw = 0.56;
      hd = 0.44;
      break;
    case 'wardrobe_lux':
      hw = 0.65;
      hd = 0.45;
      break;
    case 'wall_partition':
    case 'door_partition':
      hw = 1.1;
      hd = 0.14;
      break;
    case 'tv_oled':
    default:
      hw = 1.08;
      hd = 0.28;
      break;
  }
  const rot90 = Math.abs(rotationDeg) % 180 !== 0;
  return rot90 ? { hw: hd, hd: hw } : { hw, hd };
}

export interface LabeledInteriorCollider extends CityBoxCollider {
  label: string;
}

export interface HomeInteriorLayout {
  tier: PropertyTier;
  roomW: number;
  roomD: number;
  wallH: number;
  isMansion: boolean;
  isGrand: boolean;
  isMedium: boolean;
  hasSecondFloor: boolean;
  hasElevator: boolean;
  doorX: number;
  doorZ: number;
  spawnX: number;
  spawnZ: number;
  livingX: number;
  livingZ: number;
  bedX: number;
  bedZ: number;
  bedW: number;
  nightstandX: number;
  nightstandZ: number;
  kitX: number;
  kitZ: number;
  kitCounterX: number;
  kitCounterW: number;
  fridgeX: number;
  fridgeW: number;
  closetX: number;
  closetZ: number;
  deskX: number;
  deskZ: number;
  bathX: number;
  bathZ: number;
  partWestX: number | null;
  partWestBackD: number;
  partEastX: number | null;
  partEastBackD: number;
  elevatorX: number | null;
  elevatorZ: number | null;
  stairBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number; stairX: number; stairStartZ: number; stairEndZ: number } | null;
  upperFloorBounds: { minX: number; maxX: number; minZ: number; maxZ: number; topY: number; upperW: number; upperD: number; upperCenterX: number; upperCenterZ: number } | null;
  poolBox: { cx: number; cz: number; w: number; d: number } | null;
  mansionPillarXs: number[];
  mansionPillarZ: number;
  staticColliders: LabeledInteriorCollider[];
}

export function computeHomeInteriorLayout(tier: PropertyTier): HomeInteriorLayout {
  const isMansion = tier === 'mansion';
  const isGrand = isMansion || tier === 'villa' || tier === 'luxury_condo';
  const isMedium = tier === 'condo';
  const hasSecondFloor = tier === 'apartment' || tier === 'villa' || tier === 'mansion';
  const hasElevator = tier === 'condo' || tier === 'luxury_condo';

  const roomW = isMansion ? 32 : isGrand ? 26 : isMedium ? 18 : hasSecondFloor ? 16 : 13;
  const roomD = isMansion ? 26 : isGrand ? 22 : isMedium ? 15 : hasSecondFloor ? 13 : 11;
  const wallH = isMansion ? 6.0 : isGrand ? 5.6 : hasSecondFloor ? 5.4 : isMedium ? 4.4 : 4.0;

  const doorX = 0.4;
  const doorZ = roomD / 2 - 0.55;
  const spawnX = 0.4;
  const spawnZ = roomD / 2 - 2.35;

  // NW Master Bedroom
  const bedX = -roomW / 2 + (isGrand ? 2.9 : 2.5);
  const bedZ = -roomD / 2 + 2.55;
  const bedW = isGrand ? 2.6 : 1.85;
  const nightstandX = bedX - bedW / 2 - 0.42;
  const nightstandZ = bedZ - 0.95;

  // N-Center PC Desk under Back Window
  const deskX = 0.0;
  const deskZ = -roomD / 2 + 1.45;

  // NE Kitchen & Fridge
  const kitX = roomW / 2 - (isGrand ? 2.85 : 2.45);
  const kitZ = -roomD / 2 + 1.45;
  const kitCounterW = isGrand ? 3.2 : 2.6;
  const fridgeW = isGrand ? 1.25 : 0.85;
  const kitCounterX = kitX - (isGrand ? 0.75 : 0.55);
  const fridgeX = kitX + (isGrand ? 1.65 : 1.45);

  // SW Walk-in Closet (placed clear North of Condo Elevator when hasElevator)
  const elevatorX = hasElevator ? -roomW / 2 + 2.3 : null;
  const elevatorZ = hasElevator ? roomD / 2 - 2.1 : null;
  const closetX = -roomW / 2 + 0.9;
  const closetZ = hasElevator ? 1.2 : roomD / 2 - 2.55;

  // W-Center Living Room
  const livingX = isMansion ? -6.0 : isGrand ? -4.6 : isMedium ? -2.45 : hasSecondFloor ? -2.95 : -2.5;
  const livingZ = isMansion ? 1.6 : isGrand ? 1.4 : isMedium ? 1.65 : hasSecondFloor ? 1.65 : 1.45;

  // Room Partitions (larger homes >= 18m width)
  const partWestX = roomW >= 18 ? (isMansion ? -9.8 : isGrand ? -7.4 : -4.7) : null;
  const partWestBackD = isMansion ? 4.2 : isGrand ? 3.8 : 2.8;
  const partEastX = isGrand ? (isMansion ? 7.2 : 5.6) : null;
  const partEastBackD = isGrand ? 3.6 : 0;

  // SE Bathroom Suite
  const bathX = roomW / 2 - 2.05;
  const bathZ = roomD / 2 - 1.75;

  // East Mid-Wall 2-Story Staircase + Overlook Mezzanine (clear of Bath South and Kitchen North!)
  let stairBounds: HomeInteriorLayout['stairBounds'] = null;
  let upperFloorBounds: HomeInteriorLayout['upperFloorBounds'] = null;
  if (hasSecondFloor) {
    const topY = 2.9;
    const stairX = roomW / 2 - 1.35;
    const stairStartZ = isGrand ? 4.2 : 2.1;
    const stairEndZ = -1.0;
    stairBounds = {
      minX: stairX - 1.05,
      maxX: stairX + 1.05,
      minZ: stairEndZ,
      maxZ: stairStartZ,
      topY,
      stairX,
      stairStartZ,
      stairEndZ,
    };
    const ubMinZ = -roomD / 2 + 0.25;
    const ubMaxZ = stairEndZ;
    const upperD = Math.max(5.0, ubMaxZ - ubMinZ);
    const upperW = isMansion ? 14.2 : isGrand ? 12.6 : 9.6;
    const ubMaxX = roomW / 2 - 0.25;
    const ubMinX = ubMaxX - upperW;
    const upperCenterX = (ubMinX + ubMaxX) / 2;
    const upperCenterZ = (ubMinZ + ubMaxZ) / 2;
    upperFloorBounds = {
      minX: ubMinX,
      maxX: ubMaxX,
      minZ: ubMinZ,
      maxZ: ubMaxZ,
      topY,
      upperW,
      upperD,
      upperCenterX,
      upperCenterZ,
    };
  }

  // Grand Center-East Courtyard Indoor Pool
  const poolBox = isGrand
    ? {
        cx: 2.8,
        cz: isMansion ? 1.4 : 1.0,
        w: 4.8,
        d: 6.4,
      }
    : null;

  const mansionPillarXs = isMansion ? [-3.4, 7.6] : [];
  const mansionPillarZ = 5.2;

  const staticColliders: LabeledInteriorCollider[] = [];
  const addCol = (label: string, cx: number, cz: number, hw: number, hd: number) => {
    staticColliders.push({ label, minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };

  addCol('sofa', livingX, livingZ + 1.25, 1.55, 0.52);
  addCol('coffee_table', livingX + 0.2, livingZ - 0.1, 0.85, 0.45);
  addCol('tv_console', livingX + 0.1, livingZ - 1.8, 1.4, 0.3);
  addCol('bed', bedX, bedZ, bedW / 2, 1.22);
  addCol('nightstand', nightstandX, nightstandZ, 0.28, 0.26);
  addCol('kitchen_counter', kitCounterX, kitZ, kitCounterW / 2, 0.43);
  addCol('fridge', fridgeX, kitZ, fridgeW / 2, 0.44);
  addCol('walk_in_closet', closetX, closetZ, 0.44, 1.18);
  addCol('pc_desk', deskX, deskZ, 1.16, 0.46);
  addCol('bath_west_wall', bathX - 1.72, bathZ + 0.55, 0.09, 0.96);
  addCol('bath_north_wall', bathX + 0.95, bathZ - 1.52, 0.74, 0.08);
  addCol('bath_shower', bathX + 1.0, bathZ + 0.88, 0.58, 0.58);
  addCol('bath_toilet', bathX - 0.45, bathZ + 1.06, 0.22, 0.28);
  addCol('bath_vanity', bathX + 1.18, bathZ - 0.62, 0.32, 0.54);

  if (partWestX !== null) {
    addCol('partition_west', partWestX, -roomD / 2 + partWestBackD / 2, 0.13, partWestBackD / 2);
  }
  if (partEastX !== null) {
    addCol('partition_east', partEastX, -roomD / 2 + partEastBackD / 2, 0.11, partEastBackD / 2);
  }
  if (elevatorX !== null && elevatorZ !== null) {
    addCol('condo_elevator', elevatorX, elevatorZ, 1.3, 1.1);
  }
  if (poolBox) {
    addCol('indoor_pool', poolBox.cx, poolBox.cz, poolBox.w / 2, poolBox.d / 2);
  }
  for (const px of mansionPillarXs) {
    addCol(`mansion_pillar_${px}`, px, mansionPillarZ, 0.36, 0.36);
  }

  return {
    tier,
    roomW,
    roomD,
    wallH,
    isMansion,
    isGrand,
    isMedium,
    hasSecondFloor,
    hasElevator,
    doorX,
    doorZ,
    spawnX,
    spawnZ,
    livingX,
    livingZ,
    bedX,
    bedZ,
    bedW,
    nightstandX,
    nightstandZ,
    kitX,
    kitZ,
    kitCounterX,
    kitCounterW,
    fridgeX,
    fridgeW,
    closetX,
    closetZ,
    deskX,
    deskZ,
    bathX,
    bathZ,
    partWestX,
    partWestBackD,
    partEastX,
    partEastBackD,
    elevatorX,
    elevatorZ,
    stairBounds,
    upperFloorBounds,
    poolBox,
    mansionPillarXs,
    mansionPillarZ,
    staticColliders,
  };
}

export function getRoomInteriorBounds(tier: PropertyTier): RoomPlacementSpec {
  const layout = computeHomeInteriorLayout(tier);
  const { roomW, roomD } = layout;

  const blockedZones: CityBoxCollider[] = [...layout.staticColliders];
  const push = (cx: number, cz: number, hw: number, hd: number) => {
    blockedZones.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };

  // Viewing corridor in front of TV & standing space at desk/bedside
  push(layout.livingX + 0.05, layout.livingZ - 0.1, 1.85, 2.05);
  push(layout.deskX, layout.deskZ + 0.45, 1.25, 0.85);
  push(layout.bedX, layout.bedZ + 0.4, layout.bedW / 2 + 0.45, 1.45);
  push(layout.kitX + 0.25, layout.kitZ + 0.35, layout.kitCounterW / 2 + 0.9, 0.85);

  if (layout.stairBounds) {
    blockedZones.push({
      minX: layout.stairBounds.minX - 0.25,
      maxX: layout.stairBounds.maxX + 0.25,
      minZ: layout.stairBounds.minZ - 0.35,
      maxZ: layout.stairBounds.maxZ + 0.35,
    });
  }

  // Front Exit Door & Player Spawn Corridor (never block entrance)
  blockedZones.push({
    minX: layout.doorX - 1.35,
    maxX: layout.doorX + 1.35,
    minZ: roomD / 2 - 3.6,
    maxZ: roomD / 2,
  });

  return {
    roomW,
    roomD,
    minX: -roomW / 2 + 0.55,
    maxX: roomW / 2 - 0.55,
    minZ: -roomD / 2 + 0.55,
    maxZ: roomD / 2 - 0.55,
    blockedZones,
  };
}

function boxesOverlap(a: CityBoxCollider, b: CityBoxCollider, gap = 0): boolean {
  return (
    a.minX - gap < b.maxX &&
    a.maxX + gap > b.minX &&
    a.minZ - gap < b.maxZ &&
    a.maxZ + gap > b.minZ
  );
}

export function isPlacementValid(
  spec: RoomPlacementSpec,
  existing: readonly PlacedFurnitureItem[],
  kind: PlacedFurnitureKind,
  x: number,
  z: number,
  rotationDeg = 0,
  ignoreId?: string
): boolean {
  const { hw, hd } = getFurnitureHalfExtents(kind, rotationDeg);
  if (x - hw < spec.minX || x + hw > spec.maxX || z - hd < spec.minZ || z + hd > spec.maxZ) {
    return false;
  }
  const cand: CityBoxCollider = { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd };
  for (const bz of spec.blockedZones) {
    if (boxesOverlap(cand, bz, 0.12)) return false;
  }
  for (const item of existing) {
    if (ignoreId && item.id === ignoreId) continue;
    const ext = getFurnitureHalfExtents(item.kind, item.rotationDeg);
    const other: CityBoxCollider = {
      minX: item.x - ext.hw,
      maxX: item.x + ext.hw,
      minZ: item.z - ext.hd,
      maxZ: item.z + ext.hd,
    };
    if (boxesOverlap(cand, other, 0.18)) return false;
  }
  return true;
}

export function findSafeFurniturePlacement(
  tier: PropertyTier,
  existing: readonly PlacedFurnitureItem[],
  kind: PlacedFurnitureKind,
  rotationDeg = 0
): { x: number; z: number; found: boolean } {
  const spec = getRoomInteriorBounds(tier);
  const xs: number[] = [];
  const zs: number[] = [];
  for (let x = Math.ceil(spec.minX * 2) / 2; x <= spec.maxX; x += 0.5) {
    xs.push(Math.round(x * 2) / 2);
  }
  for (let z = Math.ceil(spec.minZ * 2) / 2; z <= spec.maxZ; z += 0.5) {
    zs.push(Math.round(z * 2) / 2);
  }

  // Score candidate positions: prefer clean perimeter / non-doorway spaces before center floor
  const candidates: Array<{ x: number; z: number; score: number }> = [];
  for (const x of xs) {
    for (const z of zs) {
      if (!isPlacementValid(spec, existing, kind, x, z, rotationDeg)) continue;
      const wallDist = Math.min(x - spec.minX, spec.maxX - x, z - spec.minZ, spec.maxZ - z);
      const centerPenalty = Math.hypot(x, z) < 2.2 ? 3.5 : 0;
      const score = wallDist * 0.8 + centerPenalty + Math.abs(x) * 0.05;
      candidates.push({ x, z, score });
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  if (candidates.length > 0) {
    return { x: candidates[0].x, z: candidates[0].z, found: true };
  }
  return { x: 0, z: 0, found: false };
}

export function clampAndValidateFurnitureMove(
  tier: PropertyTier,
  existing: readonly PlacedFurnitureItem[],
  id: string,
  targetX: number,
  targetZ: number
): { x: number; z: number; valid: boolean } {
  const item = existing.find((p) => p.id === id);
  if (!item) return { x: targetX, z: targetZ, valid: false };

  const spec = getRoomInteriorBounds(tier);
  const { hw, hd } = getFurnitureHalfExtents(item.kind, item.rotationDeg);
  const snappedX = Math.round(targetX * 2) / 2;
  const snappedZ = Math.round(targetZ * 2) / 2;
  const clampedX = Math.max(
    Math.ceil((spec.minX + hw) * 2) / 2,
    Math.min(Math.floor((spec.maxX - hw) * 2) / 2, snappedX)
  );
  const clampedZ = Math.max(
    Math.ceil((spec.minZ + hd) * 2) / 2,
    Math.min(Math.floor((spec.maxZ - hd) * 2) / 2, snappedZ)
  );

  if (isPlacementValid(spec, existing, item.kind, clampedX, clampedZ, item.rotationDeg, id)) {
    return { x: clampedX, z: clampedZ, valid: true };
  }
  return { x: item.x, z: item.z, valid: false };
}

/**
 * Computes the walkable floor height at (x, z) given currentY for any HomeInteriorLayout.
 * Used by both 3D InteriorBuilder physics and deterministic unit tests.
 */
export function getHomeInteriorFloorHeight(
  layout: HomeInteriorLayout,
  x: number,
  z: number,
  currentY = 0
): number {
  if (!layout.hasSecondFloor) return 0;
  if (layout.stairBounds) {
    const sb = layout.stairBounds;
    if (x >= sb.minX && x <= sb.maxX && z >= sb.minZ - 0.35 && z <= sb.maxZ + 0.35) {
      const denom = Math.max(0.5, sb.maxZ - sb.minZ);
      const t = Math.max(0, Math.min(1, (sb.maxZ - z) / denom));
      return t * sb.topY;
    }
  }
  if (layout.upperFloorBounds && currentY >= 1.35) {
    const ub = layout.upperFloorBounds;
    if (x >= ub.minX && x <= ub.maxX && z >= ub.minZ && z <= ub.maxZ) {
      return ub.topY;
    }
  }
  return 0;
}

/**
 * Rotates a local (x, z) furniture hotspot offset around the Y axis matching Three.js fg.rotation.y.
 */
export function rotateLocalOffset(
  localX: number,
  localZ: number,
  rotationDeg: number
): { x: number; z: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const x = Math.round((localX * c + localZ * s) * 1000) / 1000 || 0;
  const z = Math.round((-localX * s + localZ * c) * 1000) / 1000 || 0;
  return { x, z };
}

