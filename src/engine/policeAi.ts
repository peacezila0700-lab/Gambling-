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
  | 'observe_trail'
  | 'flank_box_in'
  | 'pursuit_pit'
  | 'standoff_stop'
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
  lastKnownX?: number;
  lastKnownZ?: number;
  nearbyTraffic?: ReadonlyArray<{ x: number; z: number }>;
  otherPolice?: ReadonlyArray<{ x: number; z: number }>;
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
  lastKnownX: number;
  lastKnownZ: number;
  hasLineOfSight: boolean;
}

function wrapAngleDiff(diff: number): number {
  let d = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Smart GTA-style 1-5 Star Tactical Police AI State Machine:
 * - Wanted 0: PATROL (calm cruising, builds suspicion on reckless speeding nearby)
 * - Wanted 1: Observe & Trail / Pullover Warning (brakes to standoff stop if player yields; NO blind ramming)
 * - Wanted 2: Lead pursuit + flanker (coordinated tailing + controlled rear-quarter PIT at safe urban speeds)
 * - Wanted 3: Multi-car active chase! Units 0-2 pursue & flank/box-in, ONLY unit 3+ sets a single roadblock
 * - Wanted 4-5: SWAT interceptors + coordinated left/right/rear box-in + tactical roadblock unit #4
 * - Safe Standoff Braking: When player slows (<4.5 m/s), cruisers brake to halt 6-8m away flanking the car
 * - LOS & LKP Search: When player escapes >115m, units investigate last-known position instead of cheating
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
  let lastKnownX = input.lastKnownX ?? playerX;
  let lastKnownZ = input.lastKnownZ ?? playerZ;

  const distToPlayer = Math.hypot(playerX - x, playerZ - z);
  const playerSpd = Math.hypot(playerVx, playerVz);

  if (wantedLevel <= 0) {
    if (distToPlayer < 48 && playerSpd > 28) {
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
      lastKnownX: playerX,
      lastKnownZ: playerZ,
      hasLineOfSight: false,
    };
  }

  // Realistic observation LOS radius grows slightly with star level / air support
  const losBreakDist = wantedLevel >= 4 ? 140 : wantedLevel >= 3 ? 125 : 108;
  const hasLineOfSight = distToPlayer <= losBreakDist;
  const playerStopped = playerSpd < 4.5;

  if (hasLineOfSight) {
    lastKnownX = playerX;
    lastKnownZ = playerZ;
    searchTimerSec = Math.max(0, searchTimerSec - dt * 2.5);
  } else {
    state = 'search';
    tacticalRole = 'search';
    ramAuthorized = false;
    searchTimerSec += dt;
    if (searchTimerSec >= 12.5) {
      evadedWantedDecay = true;
      searchTimerSec = 0;
    }
  }

  if (hasLineOfSight) {
    if (playerStopped && distToPlayer < 30) {
      // Principled tactical stop: box in & hold perimeter around stopped suspect instead of crashing into bumper!
      state = 'pursuit';
      tacticalRole = 'standoff_stop';
      ramAuthorized = false;
    } else if (wantedLevel === 1) {
      state = 'pursuit';
      if (playerSpd <= 22) {
        tacticalRole = 'pullover_warning';
        ramAuthorized = false;
      } else {
        tacticalRole = 'observe_trail';
        ramAuthorized = false;
      }
    } else if (wantedLevel === 2) {
      state = 'pursuit';
      if (unitIndex === 0) {
        tacticalRole = playerSpd > 9 ? 'pursuit_pit' : 'observe_trail';
        ramAuthorized = playerSpd > 9 && playerSpd < 34;
      } else if (unitIndex === 1) {
        tacticalRole = 'flank_box_in';
        ramAuthorized = false;
      } else if (unitIndex === 2 && playerSpd > 12 && distToPlayer > 36 && distToPlayer < 105) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
        ramAuthorized = false;
      } else {
        tacticalRole = 'observe_trail';
        ramAuthorized = false;
      }
    } else if (wantedLevel === 3) {
      // 3 Stars FIX: Units 0, 1, 2 ALL actively chase & flank! Only unit 3 sets a single ahead roadblock.
      if (unitIndex === 3 && playerSpd > 12 && distToPlayer > 34 && distToPlayer < 110) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
        ramAuthorized = false;
      } else if (unitIndex === 0) {
        state = 'pursuit';
        tacticalRole = 'pursuit_pit';
        ramAuthorized = playerSpd > 8 && playerSpd < 35;
      } else if (unitIndex === 1 || unitIndex === 2) {
        state = 'pursuit';
        tacticalRole = 'flank_box_in';
        ramAuthorized = false;
      } else {
        state = 'pursuit';
        tacticalRole = 'observe_trail';
        ramAuthorized = false;
      }
    } else {
      // Wanted 4-5: Coordinated SWAT Box-In + Aggressive Interceptors + Strategic Roadblock (only unit 4)
      if (unitIndex === 4 && playerSpd > 12 && distToPlayer > 38 && distToPlayer < 120) {
        state = 'roadblock';
        tacticalRole = 'roadblock_barricade';
        ramAuthorized = false;
      } else if (unitIndex === 0 || unitIndex === 3) {
        state = 'pursuit';
        tacticalRole = 'swat_intercept';
        ramAuthorized = playerSpd > 7 && playerSpd < 36;
      } else {
        state = 'pursuit';
        tacticalRole = 'flank_box_in';
        ramAuthorized = playerSpd > 14 && playerSpd < 30 && distToPlayer < 14;
      }
    }
  }

  // Stop absurd high-speed ramming: cruisers shoot tires / shadow at > ~130 km/h
  if (playerSpd > 36) {
    ramAuthorized = false;
  }

  // Realistic police cruiser top speed caps
  const policeMaxSpeedByWanted = [12, 34, 40, 46, 50, 54];
  const cruiserMaxSpeed = policeMaxSpeedByWanted[Math.max(0, Math.min(5, Math.round(wantedLevel)))];

  // Safe forward direction of player movement
  const invSpd = playerSpd > 0.5 ? 1 / playerSpd : 0;
  const pDirX = invSpd > 0 ? playerVx * invSpd : Math.sin(heading);
  const pDirZ = invSpd > 0 ? playerVz * invSpd : Math.cos(heading);
  const pRightX = -pDirZ;
  const pRightZ = pDirX;

  let targetX = lastKnownX;
  let targetZ = lastKnownZ;
  let desiredSpeed = Math.min(cruiserMaxSpeed, wantedLevel >= 4 ? 26 + wantedLevel * 3.8 : 20 + wantedLevel * 4.5);

  if (tacticalRole === 'standoff_stop') {
    // Fan out around the stopped vehicle at a safe 6.5–8.5m perimeter and brake cleanly to 0!
    const slotAngle = Math.atan2(x - playerX, z - playerZ);
    const fanAngles = [0, 1.05, -1.05, 2.2, -2.2, Math.PI];
    const desiredAngFromPlayer = (unitIndex === 0 ? slotAngle : slotAngle + fanAngles[unitIndex % fanAngles.length] * 0.28);
    const standoffR = 7.2 + (unitIndex % 2) * 1.6;
    targetX = playerX + Math.sin(desiredAngFromPlayer) * standoffR;
    targetZ = playerZ + Math.cos(desiredAngFromPlayer) * standoffR;
    const distToSlot = Math.hypot(targetX - x, targetZ - z);
    // Real proportional braking: smooth stop before touching player's bumper
    if (distToSlot < 1.6 || distToPlayer < 5.8) {
      desiredSpeed = 0;
    } else if (distToSlot < 10) {
      desiredSpeed = Math.min(8, distToSlot * 1.15);
    } else {
      desiredSpeed = Math.min(18, cruiserMaxSpeed);
    }
  } else if (tacticalRole === 'pullover_warning' || tacticalRole === 'observe_trail') {
    const trailDist = tacticalRole === 'pullover_warning' ? 11.5 : 13.5 + (unitIndex % 3) * 4.5;
    const flankSide = unitIndex === 0 ? 0 : unitIndex % 2 === 1 ? -1 : 1;
    targetX = playerX - pDirX * trailDist + pRightX * 3.6 * flankSide;
    targetZ = playerZ - pDirZ * trailDist + pRightZ * 3.6 * flankSide;
    const distToSlot = Math.hypot(targetX - x, targetZ - z);
    if (distToPlayer < 7.5 && playerSpd < 12) {
      desiredSpeed = Math.max(0, playerSpd - 2.5);
    } else {
      desiredSpeed = Math.min(
        cruiserMaxSpeed,
        Math.max(4, playerSpd + Math.min(9.5, (distToSlot - 2) * 0.65))
      );
    }
  } else if (tacticalRole === 'flank_box_in') {
    // Coordinated GTA-style flanking box-in: hold left/right doors or pull slightly ahead to shepherd player
    const side = unitIndex % 2 === 1 ? -1 : 1;
    const aheadOffset = unitIndex >= 2 ? 6.5 : -2.5;
    targetX = playerX + pDirX * aheadOffset + pRightX * 4.6 * side;
    targetZ = playerZ + pDirZ * aheadOffset + pRightZ * 4.6 * side;
    const distToSlot = Math.hypot(targetX - x, targetZ - z);
    desiredSpeed = Math.min(
      cruiserMaxSpeed,
      Math.max(8, playerSpd + Math.max(-3, Math.min(11, distToSlot * 0.72)))
    );
  } else if (state === 'pursuit') {
    // Lead intercept / controlled PIT targeting rear-quarter flank rather than head-on suicide crash
    const leadSec = ramAuthorized ? Math.min(0.28, distToPlayer / 55) : 0.14;
    const pitSide = unitIndex % 2 === 0 ? 1 : -1;
    if (distToPlayer <= 26) {
      const pitShiftBack = ramAuthorized ? -1.4 : -6.5;
      const pitShiftSide = ramAuthorized ? 1.8 * pitSide : 4.0 * pitSide;
      targetX = playerX + playerVx * leadSec + pDirX * pitShiftBack + pRightX * pitShiftSide;
      targetZ = playerZ + playerVz * leadSec + pDirZ * pitShiftBack + pRightZ * pitShiftSide;
      const closingBoost = ramAuthorized
        ? Math.min(12.5, Math.max(5.5, (distToPlayer - 2.0) * 0.85))
        : wantedLevel >= 4
        ? 8.5
        : 5.5;
      desiredSpeed = Math.min(cruiserMaxSpeed, Math.max(12, playerSpd + closingBoost));
    } else {
      const interceptLead = Math.min(1.0, distToPlayer / 40);
      targetX = playerX + playerVx * interceptLead + pRightX * 2.8 * pitSide;
      targetZ = playerZ + playerVz * interceptLead + pRightZ * 2.8 * pitSide;
      desiredSpeed = Math.min(cruiserMaxSpeed, Math.max(24, playerSpd + (wantedLevel >= 4 ? 11 : 8.5)));
    }
  } else if (state === 'roadblock') {
    // One tactical barricade ahead along escape vector (never blocks entire squad from chasing!)
    const aheadX = playerX + pDirX * 56;
    const aheadZ = playerZ + pDirZ * 56;
    targetX = aheadX;
    targetZ = aheadZ;
    const distToBlock = Math.hypot(targetX - x, targetZ - z);
    desiredSpeed = Math.min(cruiserMaxSpeed, distToBlock < 6 ? 0 : distToBlock < 16 ? 8 : 30 + wantedLevel * 3.2);
  } else if (state === 'search') {
    // Search methodically around Last Known Position with a gentle patrol sweep
    const sweepAng = searchTimerSec * 0.65 + unitIndex * 2.1;
    targetX = lastKnownX + Math.cos(sweepAng) * 26;
    targetZ = lastKnownZ + Math.sin(sweepAng) * 26;
    desiredSpeed = Math.min(18, cruiserMaxSpeed);
  }

  // Desired angle with smooth 5-ray obstacle avoidance
  let desiredAngle = Math.atan2(targetX - x, targetZ - z);
  const probeDist = Math.max(6.5, Math.min(12.5, desiredSpeed * 0.55));
  const forwardProbe = resolveCircleBuildingCollisions(
    x + Math.sin(desiredAngle) * probeDist,
    z + Math.cos(desiredAngle) * probeDist,
    2.4,
    colliders
  );
  if (forwardProbe.collided) {
    const candidateOffsets = [0.75, -0.75, 1.45, -1.45];
    let pickedAngle = desiredAngle + 1.1;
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
    desiredSpeed *= 0.72;
  }

  // Traffic awareness: yield/swerve around civilian vehicles cleanly
  if (input.nearbyTraffic && input.nearbyTraffic.length > 0 && desiredSpeed > 2) {
    const fX = Math.sin(desiredAngle);
    const fZ = Math.cos(desiredAngle);
    for (let i = 0; i < input.nearbyTraffic.length; i++) {
      const tv = input.nearbyTraffic[i];
      const dxT = tv.x - x;
      const dzT = tv.z - z;
      const longD = dxT * fX + dzT * fZ;
      if (longD > 2.0 && longD < 11.0) {
        const latD = dxT * fZ - dzT * fX;
        if (Math.abs(latD) < 2.35) {
          desiredAngle += latD >= 0 ? -0.45 : 0.45;
          if (longD < 5.5) desiredSpeed *= 0.65;
          break;
        }
      }
    }
  }

  // Police formation spacing: avoid clumping on top of fellow cruisers!
  if (input.otherPolice && input.otherPolice.length > 0 && desiredSpeed > 1) {
    for (let i = 0; i < input.otherPolice.length; i++) {
      const op = input.otherPolice[i];
      const dxO = x - op.x;
      const dzO = z - op.z;
      const dO = Math.hypot(dxO, dzO);
      if (dO > 0.1 && dO < 6.5) {
        const awayAng = Math.atan2(dxO, dzO);
        const diffAway = wrapAngleDiff(awayAng - desiredAngle);
        desiredAngle += diffAway * 0.28;
        if (dO < 4.2) desiredSpeed *= 0.7;
      }
    }
  }

  // Avoid Victory Monument central island (r < 26m)
  const nextProbeX = x + Math.sin(desiredAngle) * 7.5;
  const nextProbeZ = z + Math.cos(desiredAngle) * 7.5;
  if (Math.hypot(nextProbeX, nextProbeZ) < VICTORY_ROUNDABOUT.innerRadius + 2.5) {
    const radialAng = Math.atan2(z, x);
    desiredAngle = Math.atan2(-Math.sin(radialAng), Math.cos(radialAng));
  }

  // Obstacle recovery if stuck against corner/wall
  if (stuckTimerSec >= 1.2 && state !== 'roadblock' && tacticalRole !== 'standoff_stop') {
    recoveryActive = true;
    desiredSpeed = 7.5;
    heading += (unitIndex % 2 === 0 ? 1 : -1) * 1.85 * dt;
    x -= Math.sin(heading) * desiredSpeed * dt;
    z -= Math.cos(heading) * desiredSpeed * dt;
    stuckTimerSec = Math.max(0, stuckTimerSec - dt * 1.6);
  } else {
    const maxTurnRate = wantedLevel >= 4 ? 3.2 : 2.7;
    if (desiredSpeed > 0.25) {
      const diff = wrapAngleDiff(desiredAngle - heading);
      heading += Math.max(-maxTurnRate * dt, Math.min(maxTurnRate * dt, diff));
    } else if (tacticalRole === 'standoff_stop') {
      // Turn nose politely toward player's stopped vehicle
      const faceAng = Math.atan2(playerX - x, playerZ - z);
      const diff = wrapAngleDiff(faceAng - heading);
      heading += Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
    }

    const stepDist = desiredSpeed * dt;
    x += Math.sin(heading) * stepDist;
    z += Math.cos(heading) * stepDist;
  }

  // Hard building collision resolution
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

  // Realistic arrest accumulation when player is halted and boxed in by police within 10m
  if (distToPlayer < 10.2 && playerSpd < 3.5 && hasLineOfSight) {
    arrestProgress = Math.min(1, arrestProgress + dt * 0.45);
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
    lastKnownX,
    lastKnownZ,
    hasLineOfSight,
  };
}

