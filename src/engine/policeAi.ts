import {
  CityBoxCollider,
  getLhtLaneCoord,
  resolveCircleBuildingCollisions,
  VICTORY_ROUNDABOUT,
} from './cityCollisions';

export type PoliceAiState = 'patrol' | 'suspicion' | 'pursuit' | 'roadblock' | 'search';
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
  stuckTimerSec?: number;
  suspicionLevel?: number;
  arrestProgress?: number;
  nearbyTraffic?: ReadonlyArray<{ x: number; z: number }>;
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
  suspicionLevel: number;
  arrestProgress: number;
  arrestAttempted: boolean;
  stuckTimerSec: number;
  recoveryActive: boolean;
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
  let suspicionLevel = input.suspicionLevel ?? 0;
  let arrestProgress = input.arrestProgress ?? 0;
  let arrestAttempted = false;
  let stuckTimerSec = input.stuckTimerSec ?? 0;
  let recoveryActive = false;
  const distToPlayerRaw = Math.hypot(playerX - x, playerZ - z);
  const playerSpdRaw = Math.hypot(playerVx, playerVz);

  if (wantedLevel <= 0) {
    // Suspicion check: nearby reckless speeding triggers patrol monitoring without immediate ramming
    if (distToPlayerRaw < 48 && playerSpdRaw > 28) {
      suspicionLevel = Math.min(1, suspicionLevel + dt * 0.35);
    } else {
      suspicionLevel = Math.max(0, suspicionLevel - dt * 0.25);
    }
    const patrolState: PoliceAiState = suspicionLevel > 0.35 ? 'suspicion' : 'patrol';
    return {
      x,
      z,
      heading,
      speed: patrolState === 'suspicion' ? 16 : 12,
      state: patrolState,
      tacticalRole: 'patrol',
      ramAuthorized: false,
      searchTimerSec: 0,
      sirensOn: false,
      roadblockActive: false,
      evadedWantedDecay: false,
      suspicionLevel,
      arrestProgress: 0,
      arrestAttempted: false,
      stuckTimerSec: 0,
      recoveryActive: false,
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

  // Realistic police cruiser top speed caps (no cheating to 340 km/h against a hypercar!)
  const policeMaxSpeedByWanted = [12, 34, 40, 45, 50, 54];
  const cruiserMaxSpeed = policeMaxSpeedByWanted[Math.max(0, Math.min(5, Math.round(wantedLevel)))];

  // Stop absurd high-speed ramming: cruisers shoot tires instead when player exceeds ~137 km/h (38 m/s)
  if (playerSpd > 38) {
    ramAuthorized = false;
  }

  // Compute steering target based on tactical role
  let targetX = playerX;
  let targetZ = playerZ;
  let desiredSpeed = Math.min(cruiserMaxSpeed, wantedLevel >= 4 ? 26 + wantedLevel * 3.5 : 20 + wantedLevel * 4.5);

  if (tacticalRole === 'pullover_warning') {
    const invSpd = playerSpd > 0.5 ? 1 / playerSpd : 0;
    const trailX = invSpd > 0 ? playerVx * invSpd * 10 : Math.sin(heading) * 10;
    const trailZ = invSpd > 0 ? playerVz * invSpd * 10 : Math.cos(heading) * 10;
    targetX = playerX - trailX;
    targetZ = playerZ - trailZ;
    desiredSpeed = Math.min(cruiserMaxSpeed, distToPlayer > 14 ? 19 : Math.max(4, playerSpd + 1.5));
  } else if (state === 'pursuit') {
    if (!ramAuthorized && playerSpd > 38) {
      // High-speed standoff pursuit: hold rear/side firing line instead of slamming into player bumper
      const invSpd = 1 / Math.max(1, playerSpd);
      const flankSide = unitIndex % 2 === 0 ? 1 : -1;
      const trailDist = 14 + (unitIndex % 2) * 5;
      targetX = playerX - playerVx * invSpd * trailDist + (-playerVz * invSpd) * 4.5 * flankSide;
      targetZ = playerZ - playerVz * invSpd * trailDist + (playerVx * invSpd) * 4.5 * flankSide;
      desiredSpeed = cruiserMaxSpeed;
    } else if (distToPlayer <= 26) {
      // Close-range intercept (< 26m) at realistic urban speeds
      const leadSec = ramAuthorized ? Math.min(0.24, distToPlayer / 65) : 0.08;
      const spdSafe = Math.max(0.1, playerSpd);
      const dirPx = playerSpd > 0.5 ? playerVx / spdSafe : Math.sin(heading);
      const dirPz = playerSpd > 0.5 ? playerVz / spdSafe : Math.cos(heading);
      const pitAimShift = ramAuthorized && playerSpd > 6 ? -1.05 : 0;
      targetX = playerX + playerVx * leadSec + dirPx * pitAimShift;
      targetZ = playerZ + playerVz * leadSec + dirPz * pitAimShift;
      desiredSpeed = Math.min(cruiserMaxSpeed, Math.max(22, playerSpd + (wantedLevel >= 4 ? 10.5 : 7.5)));
    } else {
      const leadSec = Math.min(0.95, distToPlayer / 42);
      const flankSide = unitIndex % 2 === 0 ? 1 : -1;
      const perpX = (-(playerZ - z) / distToPlayer) * 2.2 * flankSide;
      const perpZ = ((playerX - x) / distToPlayer) * 2.2 * flankSide;
      targetX = playerX + playerVx * leadSec + perpX;
      targetZ = playerZ + playerVz * leadSec + perpZ;
      desiredSpeed = Math.min(cruiserMaxSpeed, Math.max(26, playerSpd + (wantedLevel >= 4 ? 11.5 : 8.5)));
    }
  } else if (state === 'roadblock') {
    // Position ahead of player trajectory and angle broadside across lane
    const pSpd = Math.max(1, playerSpd);
    const aheadX = playerX + (playerVx / pSpd) * 44;
    const aheadZ = playerZ + (playerVz / pSpd) * 44;
    targetX = aheadX;
    targetZ = aheadZ;
    const distToBlock = Math.hypot(targetX - x, targetZ - z);
    desiredSpeed = Math.min(cruiserMaxSpeed, distToBlock < 8 ? 2 : 28 + wantedLevel * 3.5);
  } else if (state === 'search') {
    // Cruise cautiously toward last general area at search speed
    desiredSpeed = 14;
  }

  // Desired angle with smooth angular turn rate + 5-ray fan building obstacle avoidance!
  let desiredAngle = Math.atan2(targetX - x, targetZ - z);
  const probeDist = 9.5;
  const forwardProbe = resolveCircleBuildingCollisions(
    x + Math.sin(desiredAngle) * probeDist,
    z + Math.cos(desiredAngle) * probeDist,
    2.4,
    colliders
  );
  if (forwardProbe.collided) {
    // Probe 4 escape angles (±50 deg, ±95 deg) and pick the first unobstructed flank toward player
    const candidateOffsets = [0.87, -0.87, 1.65, -1.65];
    let pickedAngle = desiredAngle + 1.15;
    for (const off of candidateOffsets) {
      const testAng = desiredAngle + off;
      const p = resolveCircleBuildingCollisions(
        x + Math.sin(testAng) * probeDist,
        z + Math.cos(testAng) * probeDist,
        2.4,
        colliders
      );
      if (!p.collided) {
        pickedAngle = testAng;
        break;
      }
    }
    desiredAngle = pickedAngle;
    desiredSpeed *= 0.76;
  }

  // Traffic awareness nudge: steer slightly clear of slow/nearby vehicles directly ahead
  if (input.nearbyTraffic && input.nearbyTraffic.length > 0 && distToPlayer > 14) {
    const fX = Math.sin(desiredAngle);
    const fZ = Math.cos(desiredAngle);
    for (let i = 0; i < input.nearbyTraffic.length; i++) {
      const tv = input.nearbyTraffic[i];
      const dxT = tv.x - x;
      const dzT = tv.z - z;
      const longD = dxT * fX + dzT * fZ;
      if (longD > 2.0 && longD < 9.5) {
        const latD = dxT * fZ - dzT * fX;
        if (Math.abs(latD) < 2.2) {
          desiredAngle += latD >= 0 ? -0.42 : 0.42;
          break;
        }
      }
    }
  }

  // Also avoid Victory Monument central island (r < 12.2m)
  const nextProbeX = x + Math.sin(desiredAngle) * 7;
  const nextProbeZ = z + Math.cos(desiredAngle) * 7;
  if (Math.hypot(nextProbeX, nextProbeZ) < VICTORY_ROUNDABOUT.innerRadius + 2.0) {
    const radialAng = Math.atan2(z, x);
    desiredAngle = Math.atan2(-Math.sin(radialAng), Math.cos(radialAng));
  }

  // Obstacle recovery: if stuck against a corner/wall for >= 1.2s, reverse & yaw out cleanly
  if (stuckTimerSec >= 1.2 && state !== 'roadblock') {
    recoveryActive = true;
    desiredSpeed = 7.5;
    heading += (unitIndex % 2 === 0 ? 1 : -1) * 1.85 * dt;
    x -= Math.sin(heading) * desiredSpeed * dt;
    z -= Math.cos(heading) * desiredSpeed * dt;
    stuckTimerSec = Math.max(0, stuckTimerSec - dt * 1.6);
  } else {
    const maxTurnRate = wantedLevel >= 4 ? 3.1 : 2.6; // rad/s realistic cruiser turn
    const diff = wrapAngleDiff(desiredAngle - heading);
    heading += Math.max(-maxTurnRate * dt, Math.min(maxTurnRate * dt, diff));

    const stepDist = desiredSpeed * dt;
    x += Math.sin(heading) * stepDist;
    z += Math.cos(heading) * stepDist;
  }

  // Hard building collision resolution so cruisers NEVER ghost through buildings
  const col = resolveCircleBuildingCollisions(x, z, 2.0, colliders);
  if (col.collided) {
    x = col.x;
    z = col.z;
    stuckTimerSec += dt * 1.4;
  } else {
    const moved = Math.hypot(x - input.x, z - input.z);
    if (desiredSpeed > 4 && moved < desiredSpeed * dt * 0.25) {
      stuckTimerSec += dt;
    } else if (!recoveryActive) {
      stuckTimerSec = Math.max(0, stuckTimerSec - dt * 0.9);
    }
  }

  // Arrest attempt accumulation when closing tight on a slow/stopped wanted player
  if (distToPlayer < 7.2 && playerSpd < 3.5 && state !== 'search') {
    arrestProgress = Math.min(1, arrestProgress + dt * 0.42);
    if (arrestProgress >= 1) {
      arrestAttempted = true;
    }
  } else {
    arrestProgress = Math.max(0, arrestProgress - dt * 0.35);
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
    suspicionLevel: 1,
    arrestProgress,
    arrestAttempted,
    stuckTimerSec,
    recoveryActive,
  };
}
