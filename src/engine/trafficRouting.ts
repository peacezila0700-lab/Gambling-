import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  SUBURB_BLOCK_SPACING_M,
  VICTORY_ROUNDABOUT_SPEC,
  queryMegaRoadField,
} from './megaWorldCore';

export type CardinalExitDir = 'north' | 'south' | 'east' | 'west';

export type TrafficSpeedTier = 'slow' | 'fast';

export type TrafficRoadDisciplineKind =
  | 'cbd_arterial'
  | 'cbd_grid'
  | 'suburb'
  | 'tollway'
  | 'ring_motorway'
  | 'coastal_loop';

/**
 * Classifies traffic vehicles into slow-lane ('slow', driver's LEFT / ช้าชิดซ้าย)
 * vs fast-lane ('fast', driver's RIGHT / เร็วชิดขวาแซง) based on vehicle class & cruise speed.
 */
export function classifyTrafficSpeedTier(bodyStyle: string, cruiseSpeedMs: number): TrafficSpeedTier {
  if (
    bodyStyle === 'bus' ||
    bodyStyle === 'tuktuk' ||
    bodyStyle === 'taxi' ||
    bodyStyle === 'pickup'
  ) {
    return 'slow';
  }
  if (bodyStyle === 'coupe' || bodyStyle === 'ev_sedan') {
    return 'fast';
  }
  return cruiseSpeedMs >= 15.7 ? 'fast' : 'slow';
}

/**
 * Returns lateral distance from road centerline (in meters) within authentic Thai LHT carriageway:
 * - 'slow' stays further toward driver's LEFT / curb = outer lane (ขับช้าชิดซ้าย)
 * - 'fast' sits closer to centerline = driver's RIGHT inner overtaking lane (ขับเร็วชิดขวา)
 * All values remain safely inside paved asphalt half-widths on every road class.
 */
export function computeLaneDisciplineOffset(
  speedTier: TrafficSpeedTier,
  roadKind: TrafficRoadDisciplineKind
): number {
  switch (roadKind) {
    case 'cbd_arterial':
      return speedTier === 'slow' ? 7.4 : 3.2;
    case 'cbd_grid':
      return speedTier === 'slow' ? 6.6 : 2.8;
    case 'suburb':
      return speedTier === 'slow' ? 5.05 : 2.15;
    case 'tollway':
      return speedTier === 'slow' ? 7.6 : 3.2;
    case 'ring_motorway':
      return speedTier === 'slow' ? 9.0 : 3.6;
    case 'coastal_loop':
      return speedTier === 'slow' ? 6.6 : 2.8;
  }
}

/**
 * Computes orbital radius for circular highways (Outer Ring Motorway & Coastal Loop)
 * following authentic Thai LHT rules: slow-LEFT (outer curb), fast-RIGHT (inner overtaking):
 * - dir = +1 (tangent (-sin a, cos a)): driver's RIGHT is inward (-r), LEFT is outward (+r) -> slow has LARGER radius.
 * - dir = -1 (tangent (+sin a, -cos a)): driver's RIGHT is outward (+r), LEFT is inward (-r) -> slow has SMALLER radius.
 */
export function computeRingLaneRadius(
  baseRadiusM: number,
  dir: 1 | -1,
  speedTier: TrafficSpeedTier,
  isCoastal: boolean
): number {
  const offset = computeLaneDisciplineOffset(speedTier, isCoastal ? 'coastal_loop' : 'ring_motorway');
  return baseRadiusM + (dir > 0 ? offset : -offset);
}

export interface MegaRoundaboutState {
  active: boolean;
  /** Orbit radius on the Victory Monument ring (inner ~31m, outer ~37m; ring spans 24..44m). */
  orbitRadius: number;
  /** Current polar angle atan2(z, x) in radians. */
  angle: number;
  /** Cumulative clockwise sweep traveled so far (radians). */
  sweptRad: number;
  /** Minimum sweep before taking target exit so vehicles genuinely circulate. */
  minSweepRad: number;
  /** Target cardinal exit avenue. */
  exitDir: CardinalExitDir;
  /** Cooldown after exiting so car does not immediately re-enter on next frame. */
  cooldownSec: number;
}

export interface RoundaboutStepInput {
  x: number;
  z: number;
  heading: number;
  speed: number;
  mode: 'ns_grid' | 'ew_grid';
  direction: 1 | -1;
  laneOffset: number;
  dt: number;
  seed: number;
  state: MegaRoundaboutState;
}

export interface RoundaboutStepOutput {
  x: number;
  z: number;
  heading: number;
  mode: 'ns_grid' | 'ew_grid';
  direction: 1 | -1;
  laneCoord: number;
  active: boolean;
  exited: boolean;
  blinker: -1 | 0 | 1;
}

export interface IntersectionTurnState {
  active: boolean;
  t: number;
  durationSec: number;
  startX: number;
  startZ: number;
  ctrlX: number;
  ctrlZ: number;
  endX: number;
  endZ: number;
  targetMode: 'ns_grid' | 'ew_grid';
  targetDirection: 1 | -1;
  targetLaneCoord: number;
  blinker: -1 | 0 | 1;
  cooldownSec: number;
}

export function createMegaRoundaboutState(): MegaRoundaboutState {
  return {
    active: false,
    orbitRadius: 34.5,
    angle: 0,
    sweptRad: 0,
    minSweepRad: Math.PI * 0.45,
    exitDir: 'north',
    cooldownSec: 0,
  };
}

export function createIntersectionTurnState(): IntersectionTurnState {
  return {
    active: false,
    t: 0,
    durationSec: 1.6,
    startX: 0,
    startZ: 0,
    ctrlX: 0,
    ctrlZ: 0,
    endX: 0,
    endZ: 0,
    targetMode: 'ns_grid',
    targetDirection: 1,
    targetLaneCoord: 0,
    blinker: 0,
    cooldownSec: 0,
  };
}

/** Normalize angle to (-PI, PI]. */
export function normalizeAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

function exitAngleForCardinal(exit: CardinalExitDir): number {
  switch (exit) {
    case 'east':
      return 0;
    case 'south':
      return Math.PI * 0.5;
    case 'west':
      return Math.PI;
    case 'north':
      return -Math.PI * 0.5;
  }
}

/**
 * Continuous Victory Monument Roundabout traversal (matching VICTORY_ROUNDABOUT_SPEC:
 * islandRadius = 24m, outerRadius = 44m, drivable ring = 24..44m).
 * Eliminates the legacy `+= dir * 98` teleport completely!
 */
export function stepMegaRoundaboutTraffic(input: RoundaboutStepInput): RoundaboutStepOutput {
  const { state, dt, laneOffset, seed } = input;
  const maxDt = Math.min(dt, 0.08);
  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - maxDt);
  }

  const cx = VICTORY_ROUNDABOUT_SPEC.cx;
  const cz = VICTORY_ROUNDABOUT_SPEC.cz;
  const rx = input.x - cx;
  const rz = input.z - cz;
  const r = Math.hypot(rx, rz);

  // Entry trigger: vehicle on central cardinal avenue approaching outer roundabout perimeter
  if (!state.active) {
    const approaching =
      state.cooldownSec <= 0 &&
      r <= VICTORY_ROUNDABOUT_SPEC.outerRadius + 4.5 &&
      r >= VICTORY_ROUNDABOUT_SPEC.islandRadius - 2.0 &&
      ((input.mode === 'ns_grid' && Math.abs(rx) < 15) || (input.mode === 'ew_grid' && Math.abs(rz) < 15));

    // Check if actually heading inward toward the roundabout (not already moving away)
    const fwdX = Math.sin(input.heading);
    const fwdZ = Math.cos(input.heading);
    const inwardDot = -(rx * fwdX + rz * fwdZ);

    if (approaching && inwardDot > -1.0) {
      state.active = true;
      state.angle = Math.atan2(rz, rx);
      state.orbitRadius = seed % 2 === 0 ? 31.2 : 37.2;
      state.sweptRad = 0;

      // Pick deterministic exit: straight (50%), right-turn 90 deg (25%), left-turn 270 deg (25%)
      const exits: CardinalExitDir[] = ['north', 'east', 'south', 'west'];
      const entryIdx =
        input.mode === 'ns_grid'
          ? input.direction > 0
            ? 0 // coming from North heading South
            : 2 // coming from South heading North
          : input.direction > 0
          ? 3 // coming from West heading East
          : 1; // coming from East heading West
      const roll = Math.abs(seed) % 4;
      const offsetSteps = roll === 0 ? 1 : roll === 1 ? 3 : 2; // 1=90 deg, 2=straight 180 deg, 3=270 deg
      state.exitDir = exits[(entryIdx + offsetSteps) % 4];
      state.minSweepRad = offsetSteps === 1 ? 0.45 : offsetSteps === 2 ? 1.8 : 3.3;
    } else {
      return {
        x: input.x,
        z: input.z,
        heading: input.heading,
        mode: input.mode,
        direction: input.direction,
        laneCoord: input.mode === 'ns_grid' ? input.x : input.z,
        active: false,
        exited: false,
        blinker: 0,
      };
    }
  }

  // Active continuous clockwise orbit (+dAngle in XZ where +X is East, +Z is South)
  const orbitSpeed = Math.max(4.5, Math.min(11.5, input.speed > 0.5 ? input.speed : 8.5));
  const targetExitAngle = exitAngleForCardinal(state.exitDir);
  const preAngleDiff = Math.abs(normalizeAngleRad(state.angle - targetExitAngle));
  const preparingExit = state.sweptRad >= Math.max(0.2, state.minSweepRad - 0.65) && preAngleDiff < 0.95;

  const exitOuterRadius = VICTORY_ROUNDABOUT_SPEC.outerRadius + 2.2;
  const desiredRadius = preparingExit ? exitOuterRadius : state.orbitRadius;
  const maxRadialStep = orbitSpeed * maxDt * 0.85;
  const radialDelta = Math.max(-maxRadialStep, Math.min(maxRadialStep, desiredRadius - r));
  const curRadius = Math.max(
    VICTORY_ROUNDABOUT_SPEC.islandRadius + 4.0,
    Math.min(exitOuterRadius + 1.0, r + radialDelta)
  );

  // Use remaining speed component tangentially so total displacement per step stays <= orbitSpeed * dt
  const radialSpeed = Math.abs(radialDelta) / Math.max(0.001, maxDt);
  const tangentialSpeed = Math.max(3.2, Math.sqrt(Math.max(1, orbitSpeed * orbitSpeed - radialSpeed * radialSpeed)));
  const dAngle = (tangentialSpeed * maxDt) / Math.max(24, curRadius);
  state.angle = normalizeAngleRad(state.angle + dAngle);
  state.sweptRad += dAngle;

  const angleDiff = Math.abs(normalizeAngleRad(state.angle - targetExitAngle));
  const nextX = cx + Math.cos(state.angle) * curRadius;
  const nextZ = cz + Math.sin(state.angle) * curRadius;
  // Smooth tangent heading blending orbital tangent with outward exit spiral
  const tx = -Math.sin(state.angle) * tangentialSpeed + Math.cos(state.angle) * (radialDelta / Math.max(0.001, maxDt));
  const tz = Math.cos(state.angle) * tangentialSpeed + Math.sin(state.angle) * (radialDelta / Math.max(0.001, maxDt));
  const orbitHeading = Math.atan2(tx, tz);

  // Ready to release cleanly onto the target cardinal avenue once spiraled to outer perimeter?
  if (state.sweptRad >= state.minSweepRad && angleDiff < 0.24 && curRadius >= VICTORY_ROUNDABOUT_SPEC.outerRadius - 1.5) {
    state.active = false;
    state.cooldownSec = 4.2;

    if (state.exitDir === 'south') {
      const laneCoord = laneOffset;
      return {
        x: nextX + Math.max(-1.0, Math.min(1.0, laneCoord - nextX)),
        z: Math.max(nextZ, cz + VICTORY_ROUNDABOUT_SPEC.outerRadius + 0.5),
        heading: 0,
        mode: 'ns_grid',
        direction: 1,
        laneCoord,
        active: false,
        exited: true,
        blinker: 0,
      };
    }
    if (state.exitDir === 'north') {
      const laneCoord = -laneOffset;
      return {
        x: nextX + Math.max(-1.0, Math.min(1.0, laneCoord - nextX)),
        z: Math.min(nextZ, cz - VICTORY_ROUNDABOUT_SPEC.outerRadius - 0.5),
        heading: Math.PI,
        mode: 'ns_grid',
        direction: -1,
        laneCoord,
        active: false,
        exited: true,
        blinker: 0,
      };
    }
    if (state.exitDir === 'east') {
      const laneCoord = -laneOffset;
      return {
        x: Math.max(nextX, cx + VICTORY_ROUNDABOUT_SPEC.outerRadius + 0.5),
        z: nextZ + Math.max(-1.0, Math.min(1.0, laneCoord - nextZ)),
        heading: Math.PI * 0.5,
        mode: 'ew_grid',
        direction: 1,
        laneCoord,
        active: false,
        exited: true,
        blinker: 0,
      };
    }
    // west
    const laneCoord = laneOffset;
    return {
      x: Math.min(nextX, cx - VICTORY_ROUNDABOUT_SPEC.outerRadius - 0.5),
      z: nextZ + Math.max(-1.0, Math.min(1.0, laneCoord - nextZ)),
      heading: -Math.PI * 0.5,
      mode: 'ew_grid',
      direction: -1,
      laneCoord,
      active: false,
      exited: true,
      blinker: 0,
    };
  }

  return {
    x: nextX,
    z: nextZ,
    heading: orbitHeading,
    mode: input.mode,
    direction: input.direction,
    laneCoord: input.mode === 'ns_grid' ? nextX : nextZ,
    active: true,
    exited: false,
    blinker: preparingExit ? -1 : 0,
  };
}

/**
 * Evaluate whether a grid traffic vehicle approaching a 4-way intersection should initiate
 * a smooth curved left/right turn onto the perpendicular avenue (checking road & water safety).
 */
export function tryStartIntersectionTurn(
  x: number,
  z: number,
  mode: 'ns_grid' | 'ew_grid',
  direction: 1 | -1,
  speed: number,
  seed: number,
  turnState: IntersectionTurnState,
  preferredLaneOffset?: number
): boolean {
  if (turnState.active || turnState.cooldownSec > 0) return false;
  // Never start a grid turn right on top of the Victory Monument roundabout
  if (Math.hypot(x, z) < 75) return false;

  const inCbd = Math.abs(x) <= CBD_HALF_EXTENT_M && Math.abs(z) <= CBD_HALF_EXTENT_M;
  const spacing = inCbd ? CBD_BLOCK_SPACING_M : SUBURB_BLOCK_SPACING_M;
  const laneOffset = preferredLaneOffset ?? (inCbd ? 4.2 : 3.2);

  const nearestIx = Math.round(x / spacing) * spacing;
  const nearestIz = Math.round(z / spacing) * spacing;

  const distAlong = mode === 'ns_grid' ? (nearestIz - z) * direction : (nearestIx - x) * direction;
  // Initiate turn cleanly right at the intersection entry line (9m..14.5m before center)
  if (distAlong < 9.0 || distAlong > 14.5) return false;

  // Deterministic choice: ~36% turn (18% left, 18% right), ~64% continue straight
  const hash = Math.abs(Math.floor(nearestIx * 0.05) * 31 + Math.floor(nearestIz * 0.05) * 17 + seed * 7) % 100;
  if (hash >= 36) {
    turnState.cooldownSec = 2.8;
    return false;
  }

  const turnRight = hash < 18;
  let targetMode: 'ns_grid' | 'ew_grid';
  let targetDir: 1 | -1;
  let targetLaneCoord: number;
  let endX: number;
  let endZ: number;
  let ctrlX: number;
  let ctrlZ: number;

  if (mode === 'ns_grid') {
    targetMode = 'ew_grid';
    // Facing South (+Z, dir=1): right is West (-X, dir=-1), left is East (+X, dir=1)
    // Facing North (-Z, dir=-1): right is East (+X, dir=1), left is West (-X, dir=-1)
    targetDir = (direction > 0 ? (turnRight ? -1 : 1) : turnRight ? 1 : -1) as 1 | -1;
    targetLaneCoord = nearestIz + (targetDir > 0 ? -laneOffset : laneOffset);
    endX = nearestIx + targetDir * 14.0;
    endZ = targetLaneCoord;
    ctrlX = x;
    ctrlZ = targetLaneCoord;
  } else {
    targetMode = 'ns_grid';
    // Facing East (+X, dir=1): right is South (+Z, dir=1), left is North (-Z, dir=-1)
    // Facing West (-X, dir=-1): right is North (-Z, dir=-1), left is South (+Z, dir=1)
    targetDir = (direction > 0 ? (turnRight ? 1 : -1) : turnRight ? -1 : 1) as 1 | -1;
    targetLaneCoord = nearestIx + (targetDir > 0 ? laneOffset : -laneOffset);
    endX = targetLaneCoord;
    endZ = nearestIz + targetDir * 14.0;
    ctrlX = targetLaneCoord;
    ctrlZ = z;
  }

  // Verify the destination avenue is paved & dry (never turn into a river/strait!)
  const probeExit = queryMegaRoadField(endX, endZ, 0);
  if (probeExit.surfaceType === 'water' || !probeExit.onRoad) {
    turnState.cooldownSec = 2.5;
    return false;
  }

  const arcApproxLen = Math.hypot(ctrlX - x, ctrlZ - z) + Math.hypot(endX - ctrlX, endZ - ctrlZ);
  const turnSpd = Math.max(5.5, Math.min(10.5, speed > 2 ? speed * 0.78 : 7.2));

  turnState.active = true;
  turnState.t = 0;
  turnState.durationSec = Math.max(1.1, Math.min(3.2, arcApproxLen / turnSpd));
  turnState.startX = x;
  turnState.startZ = z;
  turnState.ctrlX = ctrlX;
  turnState.ctrlZ = ctrlZ;
  turnState.endX = endX;
  turnState.endZ = endZ;
  turnState.targetMode = targetMode;
  turnState.targetDirection = targetDir;
  turnState.targetLaneCoord = targetLaneCoord;
  turnState.blinker = turnRight ? 1 : -1;
  return true;
}

/** Advance active quadratic Bezier intersection turn smoothly and return position + tangent heading. */
export function stepIntersectionTurn(
  turnState: IntersectionTurnState,
  dt: number
): {
  x: number;
  z: number;
  heading: number;
  completed: boolean;
} {
  const maxDt = Math.min(dt, 0.08);
  turnState.t = Math.min(1, turnState.t + maxDt / Math.max(0.4, turnState.durationSec));
  const t = turnState.t;
  const inv = 1 - t;

  const x = inv * inv * turnState.startX + 2 * inv * t * turnState.ctrlX + t * t * turnState.endX;
  const z = inv * inv * turnState.startZ + 2 * inv * t * turnState.ctrlZ + t * t * turnState.endZ;

  // Tangent derivative of quadratic Bezier
  const dx = 2 * inv * (turnState.ctrlX - turnState.startX) + 2 * t * (turnState.endX - turnState.ctrlX);
  const dz = 2 * inv * (turnState.ctrlZ - turnState.startZ) + 2 * t * (turnState.endZ - turnState.ctrlZ);
  const heading = Math.atan2(dx, dz);

  const completed = t >= 1;
  if (completed) {
    turnState.active = false;
    turnState.blinker = 0;
    turnState.cooldownSec = 5.5;
  }

  return { x, z, heading, completed };
}

export interface EmergencyUnitPoint {
  x: number;
  z: number;
  sirensOn: boolean;
}

export interface PedestrianHazardPoint {
  x: number;
  z: number;
}

export interface RoadClosureZone {
  x: number;
  z: number;
  radius: number;
}

/**
 * Emergency vehicle yield response (Phase D3):
 * When an active police/emergency vehicle with sirens is close, civilian cars
 * gently reduce speed and pull slightly toward the outer shoulder (left in LHT).
 */
export function evaluateEmergencyYield(
  carX: number,
  carZ: number,
  carHeading: number,
  units: readonly EmergencyUnitPoint[],
  detectRadius = 28
): { shouldYield: boolean; speedScale: number; pullOverOffset: number } {
  if (!units.length) return { shouldYield: false, speedScale: 1, pullOverOffset: 0 };
  const fwdX = Math.sin(carHeading);
  const fwdZ = Math.cos(carHeading);
  let nearestDist = Infinity;
  let nearestBehind = false;

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.sirensOn) continue;
    const dx = u.x - carX;
    const dz = u.z - carZ;
    const d = Math.hypot(dx, dz);
    if (d < detectRadius && d < nearestDist) {
      nearestDist = d;
      nearestBehind = dx * fwdX + dz * fwdZ < 2.0;
    }
  }

  if (nearestDist === Infinity) {
    return { shouldYield: false, speedScale: 1, pullOverOffset: 0 };
  }
  const urgency = Math.max(0, Math.min(1, 1 - nearestDist / detectRadius));
  return {
    shouldYield: true,
    speedScale: nearestBehind ? Math.max(0.28, 1 - urgency * 0.72) : Math.max(0.45, 1 - urgency * 0.55),
    pullOverOffset: -1.65 * urgency, // pull smoothly toward left shoulder in LHT
  };
}

/**
 * Pedestrian awareness braking (Phase D3):
 * Scans a narrow forward corridor ahead of a civilian vehicle so it brakes for pedestrians.
 */
export function evaluatePedestrianHazard(
  carX: number,
  carZ: number,
  carHeading: number,
  peds: readonly PedestrianHazardPoint[],
  lookAheadM = 13.5,
  laneHalfWidth = 2.35
): { hazardAhead: boolean; nearestGapM: number } {
  if (!peds.length) return { hazardAhead: false, nearestGapM: Infinity };
  const fwdX = Math.sin(carHeading);
  const fwdZ = Math.cos(carHeading);
  let nearest = Infinity;

  for (let i = 0; i < peds.length; i++) {
    const p = peds[i];
    const dx = p.x - carX;
    const dz = p.z - carZ;
    const longDist = dx * fwdX + dz * fwdZ;
    if (longDist < 1.2 || longDist > lookAheadM) continue;
    const latDist = Math.abs(dx * fwdZ - dz * fwdX);
    if (latDist <= laneHalfWidth && longDist < nearest) {
      nearest = longDist;
    }
  }
  return { hazardAhead: nearest < Infinity, nearestGapM: nearest };
}

/**
 * Checks whether a point slightly ahead enters an active road closure zone.
 */
export function evaluateRoadClosure(
  carX: number,
  carZ: number,
  carHeading: number,
  closures: readonly RoadClosureZone[],
  lookAheadM = 16
): boolean {
  if (!closures.length) return false;
  const px = carX + Math.sin(carHeading) * lookAheadM;
  const pz = carZ + Math.cos(carHeading) * lookAheadM;
  for (let i = 0; i < closures.length; i++) {
    const c = closures[i];
    if (Math.hypot(px - c.x, pz - c.z) <= c.radius) return true;
  }
  return false;
}

/**
 * Smooth congestion speed scaling based on nearby vehicle count within 35m.
 */
export function computeCongestionFactor(nearbyVehicles: number): number {
  if (nearbyVehicles <= 2) return 1.0;
  if (nearbyVehicles >= 8) return 0.56;
  return 1.0 - ((nearbyVehicles - 2) / 6) * 0.44;
}

