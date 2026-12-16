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
    case 'tv_oled':
    default:
      hw = 1.08;
      hd = 0.28;
      break;
  }
  const rot90 = Math.abs(rotationDeg) % 180 !== 0;
  return rot90 ? { hw: hd, hd: hw } : { hw, hd };
}

export function getRoomInteriorBounds(tier: PropertyTier): RoomPlacementSpec {
  const isMansion = tier === 'mansion';
  const isGrand = isMansion || tier === 'villa' || tier === 'luxury_condo';
  const isMedium = tier === 'condo';

  const roomW = isMansion ? 32 : isGrand ? 26 : isMedium ? 18 : 13;
  const roomD = isMansion ? 26 : isGrand ? 22 : isMedium ? 15 : 11;

  const blockedZones: CityBoxCollider[] = [];
  const push = (cx: number, cz: number, hw: number, hd: number) => {
    blockedZones.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };

  // Living Room (sofa, coffee table, TV stand & viewing corridor)
  const livingX = isGrand ? -5.6 : isMedium ? -3.9 : -2.7;
  const livingZ = isGrand ? 1.4 : 0.8;
  push(livingX + 0.05, livingZ - 0.1, 1.85, 2.15);

  // Master Bedroom
  const bedX = -roomW / 2 + 2.8;
  const bedZ = -roomD / 2 + 2.6;
  const bedW = isGrand ? 2.6 : 1.85;
  push(bedX + 0.35, bedZ, bedW / 2 + 0.65, 1.45);

  // Kitchen & Fridge
  const kitX = roomW / 2 - 2.7;
  const kitZ = -roomD / 2 + 2.2;
  push(kitX - 0.6, kitZ - 0.5, 1.85, 0.75);
  push(kitX + 1.5, kitZ - 0.5, 0.8, 0.75);

  // Walk-in Closet
  const closetX = -roomW / 2 + 1.35;
  const closetZ = roomD / 2 - 3.1;
  push(closetX, closetZ, 0.95, 1.4);

  // PC Desk + chair space
  const deskX = 0.6;
  const deskZ = -roomD / 2 + 1.65;
  push(deskX, deskZ + 0.25, 1.4, 0.95);

  // Dedicated Bathroom Suite
  const bathX = roomW / 2 - 2.05;
  const bathZ = roomD / 2 - 1.75;
  blockedZones.push({
    minX: bathX - 1.95,
    maxX: roomW / 2,
    minZ: bathZ - 1.85,
    maxZ: roomD / 2,
  });

  // Interior Partitions for larger homes
  if (roomW >= 18) {
    const partX = -roomW * 0.22;
    const segFrontD = Math.max(2.0, roomD * 0.24);
    const segBackD = Math.max(2.2, roomD * 0.28);
    push(partX, -roomD / 2 + segBackD / 2, 0.45, segBackD / 2);
    push(partX, roomD / 2 - segFrontD / 2, 0.45, segFrontD / 2);

    const partRightX = roomW * 0.24;
    push(partRightX, -roomD / 2 + segBackD / 2, 0.42, segBackD / 2);
    push(partRightX, roomD / 2 - segFrontD / 2, 0.42, segFrontD / 2);
  }

  // Condo Elevator
  if (tier === 'condo' || tier === 'luxury_condo') {
    push(-roomW / 2 + 2.3, roomD / 2 - 2.1, 1.65, 1.4);
  }

  // 2-story staircase footprint
  if ((tier === 'apartment' || tier === 'villa' || tier === 'mansion') && roomW >= 13) {
    const stairX = roomW / 2 - 2.2;
    const stairStartZ = roomD / 2 - 2.4;
    const stairEndZ = -roomD * 0.08;
    blockedZones.push({
      minX: stairX - 1.4,
      maxX: stairX + 1.4,
      minZ: stairEndZ - 0.35,
      maxZ: stairStartZ + 0.35,
    });
  }

  // Grand Indoor Pool
  if (isGrand) {
    push(roomW / 2 - 4.8, 3.2, 3.4, 4.5);
  }

  // Front Exit Door & Player Spawn Corridor (never block the door or center arrival)
  blockedZones.push({
    minX: -1.4,
    maxX: 2.2,
    minZ: roomD / 2 - 4.1,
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
