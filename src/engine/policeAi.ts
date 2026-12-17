import {
  CityBoxCollider,
  getLhtLaneCoord,
  resolveCircleBuildingCollisions,
  VICTORY_ROUNDABOUT,
} from './cityCollisions';

export type PoliceAiState = 'patrol' | 'pursuit' | 'roadblock' | 'search';
export type PoliceUnitTacticalRole =
  | 'patrol'
  | 'pullover_warning'
  | 'pursuit_pit'
  | 'roadblock_barricade'
  | 'swat_intercept'
  | 'search';

export interface RoundaboutTrafficState {
  inRoundabout: boolean;
  angle: number; // radians around (0,0) in XZ plane: x = cos(a)*R, z = sin(a)*R
  radius: number;
  targetExitAngle: number;
  traveledRad: number;
}

export interface RoundaboutStepInput {
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  dt: number;
  rb: RoundaboutTrafficState;
  exitSeed: number; // deterministic 0..2 selecting 1/4, 1/2, or 3/4 turn
}

export interface RoundaboutStepOutput {
  x: number;
  z: number;
  heading: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  roadCoord: number;
  rb: RoundaboutTrafficState;
}

const EXIT_SPECS: ReadonlyArray<{ angle: number; axis: 'x' | 'z'; dir: 1 | -1 }> = [
  // East (+X): exits at angle 0 onto Z=0 heading East (dir=1)
  { angle: 0, axis: 'x', dir: 1 },
  // South (+Z): exits at angle +PI/2 onto X=0 heading South (dir=1)
  { angle: Math.PI / 2, axis: 'z', dir: 1 },
  // West (-X): exits at angle PI onto Z=0 heading West (dir=-1)
  { angle: Math.PI, axis: 'x', dir: -1 },
  // North (-Z): exits at angle 3*PI/2 onto X=0 heading North (dir=-1)
  { angle: (Math.PI * 3) / 2, axis: 'z', dir: -1 },
];

function normAngle(a: number): number {
  const tau = Math.PI * 2;
  return ((a % tau) + tau) % tau;
}

/**
 * Pure Thailand LHT clockwise circular roundabout traversal around Victory Monument (0,0).
 * Vehicles enter smoothly onto r = 15..22m, orbit clockwise (+angle in XZ screen space),
 * and cleanly exit onto one of the 4 avenues after 1/4, 1/2, or 3/4 turn with ZERO infinite looping!
 */
export function stepRoundaboutTraffic(input: RoundaboutStepInput): RoundaboutStepOutput {
  const { x, z, axis, dir, speed, dt, exitSeed } = input;
  const rb: RoundaboutTrafficState = { ...input.rb };
  const rNow = Math.hypot(x - VICTORY_ROUNDABOUT.x, z - VICTORY_ROUNDABOUT.z);

  // Entry trigger: vehicle driving straight toward (0,0) crosses outer apron (r <= 27.5m)
  if (!rb.inRoundabout) {
    const approachingCenter =
      (axis === 'z' && Math.abs(x) < 12 && ((dir === 1 && z < -18 && z > -30) || (dir === -1 && z > 18 && z < 30))) ||
      (axis === 'x' && Math.abs(z) < 12 && ((dir === 1 && x < -18 && x > -30) || (dir === -1 && x > 18 && x < 30)));

    if (approachingCenter || rNow < VICTORY_ROUNDABOUT.outerRadius - 0.5) {
      const entryAngle = normAngle(Math.atan2(z, x));
      // Pick deterministic exit: 1, 2, or 3 quarter-turns clockwise (never U-turn back immediately into entry!)
      const quarterTurns = (Math.abs(Math.floor(exitSeed)) % 3) + 1;
      // Snap nearest cardinal entry index
      const entryIdx = Math.round(entryAngle / (Math.PI / 2)) % 4;
      const exitIdx = (entryIdx + quarterTurns) % 4;
      rb.inRoundabout = true;
      rb.angle = entryAngle;
      rb.radius = 15.8 + (Math.abs(Math.floor(exitSeed * 7)) % 2) * 4.8; // 15.8m inner or 20.6m outer lane
      rb.targetExitAngle = EXIT_SPECS[exitIdx].angle;
      rb.traveledRad = 0;
    } else {
      return {
        x,
        z,
        heading: axis === 'z' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2,
        axis,
        dir,
        roadCoord: 0,
        rb,
      };
    }
  }

  // Clockwise orbit in Three.js XZ (+X right, +Z down => increasing atan2(z,x) moves clockwise!)
  const angularVel = Math.max(4.5, speed * 0.72) / Math.max(12, rb.radius);
  const dAng = angularVel * dt;
  const prevAng = rb.angle;
  rb.angle = normAngle(rb.angle + dAng);
  rb.traveledRad += dAng;

  // Check if we crossed targetExitAngle (or traveled >= 4.9 rad safety cap so infinite loops are impossible!)
  const distToExit = normAngle(rb.targetExitAngle - prevAng);
  const shouldExit = (rb.traveledRad >= 0.45 && distToExit <= dAng + 0.08) || rb.traveledRad >= 4.9;

  if (shouldExit) {
    // Pick exact matching cardinal exit
    let bestSpec = EXIT_SPECS[0];
    let bestDiff = Infinity;
    for (const sp of EXIT_SPECS) {
      const diff = Math.min(normAngle(sp.angle - rb.angle), normAngle(rb.angle - sp.angle));
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSpec = sp;
      }
    }
    rb.inRoundabout = false;
    rb.traveledRad = 0;
    const exitAxis = bestSpec.axis;
    const exitDir = bestSpec.dir;
    const laneCoord = getLhtLaneCoord(exitAxis, 0, exitDir);
    const outX = exitAxis === 'z' ? laneCoord : exitDir * (VICTORY_ROUNDABOUT.outerRadius + 2.8);
    const outZ = exitAxis === 'z' ? exitDir * (VICTORY_ROUNDABOUT.outerRadius + 2.8) : laneCoord;
    const heading =
      exitAxis === 'z' ? (exitDir === 1 ? 0 : Math.PI) : exitDir === 1 ? Math.PI / 2 : -Math.PI / 2;

    return {
      x: outX,
      z: outZ,
      heading,
      axis: exitAxis,
      dir: exitDir,
      roadCoord: 0,
      rb,
    };
  }

  const nx = VICTORY_ROUNDABOUT.x + Math.cos(rb.angle) * rb.radius;
  const nz = VICTORY_ROUNDABOUT.z + Math.sin(rb.angle) * rb.radius;
  // Tangent vector for increasing angle: (-sin(a), cos(a)) => heading = atan2(dx, dz) = atan2(-sin(a), cos(a)) = -a
  const tangentDx = -Math.sin(rb.angle);
  const tangentDz = Math.cos(rb.angle);
  const heading = Math.atan2(tangentDx, tangentDz);

  return {
    x: nx,
    z: nz,
    heading,
    axis,
    dir,
    roadCoord: 0,
    rb,
  };
}

export interface PoliceUnitStepInput {
  x: number;
  z: number;
  heading: number;
  state: PoliceAiState;
  searchTimerSec: number;
  playerX: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  wantedLevel: number;
  dt: number;
  unitIndex: number;
  colliders: readonly CityBoxCollider[];
}

export interface PoliceUnitStepOutput {
  x: number;
  z: number;
  heading: number;
  speed: number;
  state: PoliceAiState;
  tacticalRole: PoliceUnitTacticalRole;
  ramAuthorized: boolean;
  searchTimerSec: number;
  sirensOn: boolean;
  roadblockActive: boolean;
  evadedWantedDecay: boolean;
}

function wrapAngleDiff(diff: number): number {
  let d = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Pure GTA-style 1-5 Star Police AI State Machine:
 * - Wanted 0: PATROL (calm cruising, sirens off)
 * - Wanted 1 (<=20 m/s): 'pursuit' state with 'pullover_warning' role (tails safely 9-12m, no violent PIT ramming)
 * - Wanted 1 (>20 m/s) or Wanted 2: active pursuit PIT + unit #2 roadblock ahead of escape vector
 * - Wanted 3+: units #1+ deploy tactical roadblock barricades ahead of playerVx/playerVz
 * - Wanted 4-5: 'swat_intercept' heavy ram authorization & SWAT APC pursuit speed
 * - Search (> 92m LOS break): searches area and decays wanted cleanly after 11.5s
 */
export function stepPoliceUnitAI(input: PoliceUnitStepInput): PoliceUnitStepOutput {
  const {
    playerX,
    playerZ,
    playerVx,
    playerVz,
    wantedLevel,
    dt,
    unitIndex,
    colliders,
  } = input;

  let x = input.x;
  let z = input.z;
  let heading = input.heading;
  let state: PoliceAiState = input.state;
  let tacticalRole: PoliceUnitTacticalRole = 'patrol';
  let ramAuthorized = false;
  let searchTimerSec = input.searchTimerSec;
  let evadedWantedDecay = false;

  if (wantedLevel <= 0) {
    return {
      x,
      z,
      heading,
      speed: 12,
      state: 'patrol',
      tacticalRole: 'patrol',
      ramAuthorized: false,
      searchTimerSec: 0,
      sirensOn: false,
      roadblockActive: false,
      evadedWantedDecay: false,
    };
  }

  const distToPlayer = Math.hypot(playerX - x, playerZ - z);
  const losBreakDist = 92;
  const playerSpd = Math.hypot(playerVx, playerVz);

  // State & Tactical Role transitions across 1-5 stars
  if (distToPlayer > losBreakDist) {
    state = 'search';
    tacticalRole = 'search';
    ramAuthorized = false;
    searchTimerSec += dt;
    if (searchTimerSec >= 11.5) {
      evadedWantedDecay = true;
      searchTimerSec = 0;
    }
  } else {
    searchTimerSec = Math.max(0, searchTimerSec - dt * 2);
    if (wantedLevel === 1) {
      state = 'pursuit';
      if (playerSpd <= 20) {
        tacticalRole = 'pullover_warning';
        ramAuthorized = false;
      } else {
        tacticalRole = 'pursuit_pit';
        ramAuthorized = true;
      }
    } else if (wantedLevel === 2) {
      if (unitIndex >= 2 && playerSpd > 8 && distToPlayer > 28 && distToPlayer < 88) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
      } else {
        state = 'pursuit';
        tacticalRole = 'pursuit_pit';
      }
      ramAuthorized = true;
    } else if (wantedLevel === 3) {
      if (unitIndex >= 1 && playerSpd > 8 && distToPlayer > 24 && distToPlayer < 90) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
      } else {
        state = 'pursuit';
        tacticalRole = 'pursuit_pit';
      }
      ramAuthorized = true;
    } else {
      // Wanted 4-5: SWAT Tactical Interception + Strategic Barricade Unit #3
      if (unitIndex >= 3 && playerSpd > 8 && distToPlayer > 26 && distToPlayer < 90) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
      } else {
        state = 'pursuit';
        tacticalRole = 'swat_intercept';
      }
      ramAuthorized = true;
    }
  }

  // Compute steering target based on tactical role
  let targetX = playerX;
  let targetZ = playerZ;
  let desiredSpeed = wantedLevel >= 4 ? 26 + wantedLevel * 3.5 : 20 + wantedLevel * 4.5;

  if (tacticalRole === 'pullover_warning') {
    const invSpd = playerSpd > 0.5 ? 1 / playerSpd : 0;
    const trailX = invSpd > 0 ? playerVx * invSpd * 10 : Math.sin(heading) * 10;
    const trailZ = invSpd > 0 ? playerVz * invSpd * 10 : Math.cos(heading) * 10;
    targetX = playerX - trailX;
    targetZ = playerZ - trailZ;
    desiredSpeed = distToPlayer > 14 ? 19 : Math.max(4, playerSpd + 1.5);
  } else if (state === 'pursuit') {
    // Predictive lead intercept + left/right PIT flanking offset per squad unit
    const leadSec = Math.min(1.4, distToPlayer / 35);
    const flankSide = unitIndex % 2 === 0 ? 1 : -1;
    const perpX = distToPlayer > 14 ? (-(playerZ - z) / distToPlayer) * 3.4 * flankSide : 0;
    const perpZ = distToPlayer > 14 ? ((playerX - x) / distToPlayer) * 3.4 * flankSide : 0;
    targetX = playerX + playerVx * leadSec + perpX;
    targetZ = playerZ + playerVz * leadSec + perpZ;
    if (distToPlayer < 12) {
      desiredSpeed = Math.max(14, playerSpd + (wantedLevel >= 4 ? 5.5 : 3.5));
    }
  } else if (state === 'roadblock') {
    // Position ahead of player trajectory and angle broadside across lane
    const pSpd = Math.max(1, playerSpd);
    const aheadX = playerX + (playerVx / pSpd) * 44;
    const aheadZ = playerZ + (playerVz / pSpd) * 44;
    targetX = aheadX;
    targetZ = aheadZ;
    const distToBlock = Math.hypot(targetX - x, targetZ - z);
    desiredSpeed = distToBlock < 8 ? 2 : 28 + wantedLevel * 3.5;
  } else if (state === 'search') {
    // Cruise cautiously toward last general area at search speed
    desiredSpeed = 14;
  }

  // Desired angle with smooth angular turn rate + 3-ray building obstacle avoidance!
  let desiredAngle = Math.atan2(targetX - x, targetZ - z);
  const probeDist = 8.5;
  const forwardProbe = resolveCircleBuildingCollisions(
    x + Math.sin(desiredAngle) * probeDist,
    z + Math.cos(desiredAngle) * probeDist,
    2.4,
    colliders
  );
  if (forwardProbe.collided) {
    // Steer cleanly around obstacle using whichever flank (+55 deg or -55 deg) is open!
    const leftAng = desiredAngle + 0.96;
    const rightAng = desiredAngle - 0.96;
    const leftProbe = resolveCircleBuildingCollisions(
      x + Math.sin(leftAng) * probeDist,
      z + Math.cos(leftAng) * probeDist,
      2.4,
      colliders
    );
    desiredAngle = !leftProbe.collided ? leftAng : rightAng;
    desiredSpeed *= 0.72;
  }

  // Also avoid Victory Monument central island (r < 12.2m)
  const nextProbeX = x + Math.sin(desiredAngle) * 7;
  const nextProbeZ = z + Math.cos(desiredAngle) * 7;
  if (Math.hypot(nextProbeX, nextProbeZ) < VICTORY_ROUNDABOUT.innerRadius + 2.0) {
    const radialAng = Math.atan2(z, x);
    desiredAngle = Math.atan2(-Math.sin(radialAng), Math.cos(radialAng));
  }

  const maxTurnRate = wantedLevel >= 4 ? 3.1 : 2.6; // rad/s realistic cruiser turn
  const diff = wrapAngleDiff(desiredAngle - heading);
  heading += Math.max(-maxTurnRate * dt, Math.min(maxTurnRate * dt, diff));

  const stepDist = desiredSpeed * dt;
  x += Math.sin(heading) * stepDist;
  z += Math.cos(heading) * stepDist;

  // Hard building collision resolution so cruisers NEVER ghost through buildings
  const col = resolveCircleBuildingCollisions(x, z, 2.0, colliders);
  if (col.collided) {
    x = col.x;
    z = col.z;
  }

  return {
    x,
    z,
    heading,
    speed: desiredSpeed,
    state,
    tacticalRole,
    ramAuthorized,
    searchTimerSec,
    sirensOn: true,
    roadblockActive: state === 'roadblock',
    evadedWantedDecay,
  };
}
