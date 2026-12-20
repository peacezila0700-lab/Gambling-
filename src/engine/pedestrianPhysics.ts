import { CityBoxCollider, resolveCircleBuildingCollisions } from './cityCollisions';
import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  SUBURB_BLOCK_SPACING_M,
  SUSPENSION_BRIDGES,
  queryArchipelagoWaterChannel,
  queryMegaRoadField,
  resolveRoundaboutCircleCollision,
  resolveWorldSafetyBoundaries,
} from './megaWorldCore';

/**
 * Returns true if (x, z) lies on a suspension bridge (incl. approach ramps), elevated viaduct,
 * ocean causeway, expressway/tollway, motorway, or open water where pedestrians must NEVER walk.
 */
export function isPedestrianForbiddenZone(x: number, z: number, curY = 0): boolean {
  if (queryArchipelagoWaterChannel(x, z).inWater) return true;
  for (let i = 0; i < SUSPENSION_BRIDGES.length; i++) {
    const br = SUSPENSION_BRIDGES[i];
    const lat = br.axis === 'ew' ? Math.abs(z - br.fixedCoord) : Math.abs(x - br.fixedCoord);
    if (lat <= br.halfWidth + 5.0) {
      const along = br.axis === 'ew' ? x : z;
      if (along >= br.spanStart - br.rampLen - 8 && along <= br.spanEnd + br.rampLen + 8) {
        return true;
      }
    }
  }
  const rq = queryMegaRoadField(x, z, curY);
  if (rq.isElevatedDeck || rq.surfaceType === 'water' || rq.biome === 'ocean' || rq.biome === 'river') {
    return true;
  }
  if (rq.roadKind === 'causeway' || rq.roadKind === 'tollway' || rq.roadKind === 'motorway') {
    return true;
  }
  return false;
}

export interface PedestrianStepInput {
  prevX: number;
  prevZ: number;
  nextX: number;
  nextZ: number;
  curY: number;
  axis: 'x' | 'z';
  inCrosswalk: boolean;
  radius?: number;
  colliders: readonly CityBoxCollider[];
}

export interface PedestrianStepOutput {
  x: number;
  z: number;
  groundY: number;
  hitBuilding: boolean;
  hitWater: boolean;
  nudgedToSidewalk: boolean;
}

/**
 * Resolves pedestrian movement against buildings, roundabout monument island,
 * analytical waterfront/bridge barriers, water surfaces, and sidewalk edges.
 */
export function resolvePedestrianStep(input: PedestrianStepInput): PedestrianStepOutput {
  const radius = input.radius ?? 0.38;
  let x = input.nextX;
  let z = input.nextZ;
  let hitBuilding = false;
  let hitWater = false;
  let nudgedToSidewalk = false;

  // 1. Roundabout island obstacle
  const roundRes = resolveRoundaboutCircleCollision(x, z, radius);
  if (roundRes.collided) {
    x = roundRes.x;
    z = roundRes.z;
    hitBuilding = true;
  }

  // 2. Building / prop AABB collisions
  if (input.colliders.length > 0) {
    const bRes = resolveCircleBuildingCollisions(x, z, radius, input.colliders);
    if (bRes.collided) {
      x = bRes.x;
      z = bRes.z;
      hitBuilding = true;
    }
  }

  // 3. Analytical waterfront bulkheads & bridge railings
  const safetyRes = resolveWorldSafetyBoundaries(x, z, input.curY, radius, input.prevX, input.prevZ);
  if (safetyRes.collided) {
    x = safetyRes.x;
    z = safetyRes.z;
  }

  // 4. Water, suspension bridge, elevated deck & highway avoidance
  const rq = queryMegaRoadField(x, z, input.curY);
  if (isPedestrianForbiddenZone(x, z, input.curY)) {
    x = input.prevX;
    z = input.prevZ;
    hitWater = true;
    const prevRq = queryMegaRoadField(x, z, input.curY);
    return {
      x,
      z,
      groundY: Math.max(0.16, prevRq.groundY),
      hitBuilding,
      hitWater,
      nudgedToSidewalk,
    };
  }

  // Gently steer wandering pedestrians off asphalt road lanes back onto sidewalk (unless crossing at crosswalk)
  if (!input.inCrosswalk && rq.onRoad && rq.distToAsphaltEdge < -0.6 && rq.roadKind !== 'causeway') {
    const inCbd = Math.max(Math.abs(x), Math.abs(z)) < CBD_HALF_EXTENT_M;
    const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
    if (input.axis === 'z') {
      const roadX = Math.round(x / spacing) * spacing;
      const targetOffset = roadX === 0 ? 13.8 : inCbd ? 11.8 : 9.2;
      const side = x >= roadX ? 1 : -1;
      const desiredX = roadX + side * targetOffset;
      x += Math.max(-0.28, Math.min(0.28, desiredX - x));
      nudgedToSidewalk = true;
    } else {
      const roadZ = Math.round(z / spacing) * spacing;
      const targetOffset = roadZ === 0 ? 13.8 : inCbd ? 11.8 : 9.2;
      const side = z >= roadZ ? 1 : -1;
      const desiredZ = roadZ + side * targetOffset;
      z += Math.max(-0.28, Math.min(0.28, desiredZ - z));
      nudgedToSidewalk = true;
    }

    // Re-check buildings after sidewalk nudge so nudging never pushes inside a facade
    if (input.colliders.length > 0) {
      const recheck = resolveCircleBuildingCollisions(x, z, radius, input.colliders);
      if (recheck.collided) {
        x = recheck.x;
        z = recheck.z;
        hitBuilding = true;
      }
    }
  }

  return {
    x,
    z,
    groundY: Math.max(0.16, rq.groundY),
    hitBuilding,
    hitWater,
    nudgedToSidewalk,
  };
}

export interface SeparablePedestrian {
  worldX: number;
  worldZ: number;
  worldY?: number;
}

/**
 * Pairwise pedestrian separation pass so pedestrians walk around each other
 * without overlapping, clipping, or stacking at crosswalks.
 */
export function applyPedestrianPairwiseSeparation(
  peds: readonly SeparablePedestrian[],
  minDist = 0.85
): number {
  const minDistSq = minDist * minDist;
  let separations = 0;

  for (let i = 0; i < peds.length; i++) {
    const a = peds[i];
    for (let j = i + 1; j < peds.length; j++) {
      const b = peds[j];
      if (
        typeof a.worldY === 'number' &&
        typeof b.worldY === 'number' &&
        Math.abs(a.worldY - b.worldY) > 1.8
      ) {
        continue;
      }
      let dx = b.worldX - a.worldX;
      let dz = b.worldZ - a.worldZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistSq) continue;

      if (distSq < 0.0001) {
        // Deterministic tie-breaker when perfectly coincident
        const angle = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
        dx = Math.cos(angle) * 0.01;
        dz = Math.sin(angle) * 0.01;
      }
      const dist = Math.hypot(dx, dz) || 0.01;
      const push = (minDist - dist) * 0.52;
      const nx = dx / dist;
      const nz = dz / dist;

      a.worldX -= nx * push;
      a.worldZ -= nz * push;
      b.worldX += nx * push;
      b.worldZ += nz * push;
      separations += 1;
    }
  }

  return separations;
}
