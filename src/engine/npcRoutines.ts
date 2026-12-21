import type { WeatherType } from '../types/game';

export type NpcRoutineActivity =
  | 'walk'
  | 'jog'
  | 'browse_market'
  | 'chat_social'
  | 'phone_check'
  | 'bus_wait'
  | 'sit'
  | 'eat'
  | 'work'
  | 'cross_road'
  | 'shelter_rain'
  | 'flee';

export type NpcSimLod = 'near' | 'medium' | 'far';

export type NpcOccupation =
  | 'office'
  | 'barista'
  | 'vendor'
  | 'student'
  | 'tourist'
  | 'runner';

export interface NpcRoutineAnchor {
  id: string;
  kind: 'market' | 'cafe' | 'park' | 'beach' | 'suburb' | 'office' | 'restaurant';
  x: number;
  z: number;
  faceAngle: number;
}

export interface NpcRoutineState {
  activity: NpcRoutineActivity;
  timerSec: number;
  cooldownSec: number;
  targetFaceAngle: number | null;
  isBeachJogger: boolean;
  occupation?: NpcOccupation;
  seed: number;
}

export interface NpcRoutineStepResult {
  nextState: NpcRoutineState;
  speedMult: number;
  pauseMovement: boolean;
  desiredHeading: number | null;
  clipHint: 'idle' | 'walk' | 'run';
  simLod: NpcSimLod;
}

export const BUS_SHELTER_SPOTS: ReadonlyArray<{ x: number; z: number; faceAngle: number }> = [
  { x: -11.4, z: 48, faceAngle: Math.PI / 2 },
  { x: 11.4, z: -48, faceAngle: -Math.PI / 2 },
  { x: 58.6, z: 42, faceAngle: Math.PI / 2 },
  { x: -58.6, z: -42, faceAngle: -Math.PI / 2 },
];

export const CITY_ROUTINE_ANCHORS: ReadonlyArray<NpcRoutineAnchor> = [
  { id: 'cbd_cafe_n', kind: 'cafe', x: -14.5, z: 96, faceAngle: Math.PI / 2 },
  { id: 'cbd_market_e', kind: 'market', x: 14.5, z: 120, faceAngle: -Math.PI / 2 },
  { id: 'cbd_office_w', kind: 'office', x: -186, z: 40, faceAngle: Math.PI / 2 },
  { id: 'cbd_restaurant_s', kind: 'restaurant', x: 186, z: 80, faceAngle: -Math.PI / 2 },
  { id: 'cbd_park_nw', kind: 'park', x: -105, z: -105, faceAngle: 0 },
  { id: 'cbd_cafe_se', kind: 'cafe', x: 14.5, z: -85, faceAngle: -Math.PI / 2 },
  { id: 'cbd_market_sw', kind: 'market', x: -14.5, z: -120, faceAngle: Math.PI / 2 },
  { id: 'cbd_office_ne', kind: 'office', x: 186, z: -60, faceAngle: -Math.PI / 2 },
  { id: 'victory_noodles', kind: 'restaurant', x: 172, z: -28, faceAngle: Math.PI },
  { id: 'siam_roast_cafe', kind: 'cafe', x: 428, z: 28, faceAngle: 0 },
  { id: 'asoke_food_court', kind: 'restaurant', x: 628, z: -372, faceAngle: -Math.PI / 2 },
  { id: 'thonglor_bistro', kind: 'restaurant', x: 828, z: 428, faceAngle: Math.PI },
  { id: 'yaowarat_street_food', kind: 'market', x: -972, z: 172, faceAngle: Math.PI / 2 },
  { id: 'thonburi_night_market', kind: 'market', x: -1_828, z: 428, faceAngle: 0 },
  { id: 'marina_seafood', kind: 'restaurant', x: 2_028, z: 1_228, faceAngle: -Math.PI / 2 },
  { id: 'marina_beach_walk', kind: 'beach', x: 1_900, z: 1_140, faceAngle: Math.PI },
  { id: 'bangsaen_beach_walk', kind: 'beach', x: 13_480, z: -120, faceAngle: Math.PI / 2 },
  { id: 'highland_cafe_view', kind: 'cafe', x: -8_372, z: -228, faceAngle: Math.PI / 2 },
];

const OCCUPATIONS: readonly NpcOccupation[] = [
  'office',
  'barista',
  'vendor',
  'student',
  'tourist',
  'runner',
];

function nextPseudo(seed: number): number {
  return (seed * 1103515245 + 12345) & 0x7fffffff;
}

/**
 * Simulation LOD tiering for scalable open-world NPC counts:
 * - near (< 45m): full contextual AI & anchor checks
 * - medium (45..110m): simplified schedule ticks
 * - far (>= 110m): low-cost statistical motion
 */
export function resolveNpcSimLod(distSq: number): NpcSimLod {
  if (distSq < 45 * 45) return 'near';
  if (distSq < 110 * 110) return 'medium';
  return 'far';
}

export function createInitialNpcRoutine(index: number, isBoardwalk: boolean): NpcRoutineState {
  const seed = ((index + 1) * 9301 + 49297) & 0x7fffffff;
  const occupation = isBoardwalk ? 'runner' : OCCUPATIONS[index % OCCUPATIONS.length];
  if (isBoardwalk) {
    return {
      activity: 'jog',
      timerSec: 12 + (index % 7) * 2,
      cooldownSec: 5,
      targetFaceAngle: null,
      isBeachJogger: true,
      occupation,
      seed,
    };
  }
  const initialPause: NpcRoutineActivity =
    index % 5 === 0 ? 'phone_check' : index % 7 === 0 ? 'chat_social' : 'walk';
  return {
    activity: initialPause,
    timerSec: initialPause === 'walk' ? 6 + (index % 8) : 3.5 + (index % 3),
    cooldownSec: 4 + (index % 5),
    targetFaceAngle: null,
    isBeachJogger: false,
    occupation,
    seed,
  };
}

export function findNearestRoutineAnchor(
  x: number,
  z: number,
  anchors: ReadonlyArray<NpcRoutineAnchor>,
  maxRadius = 4.8
): NpcRoutineAnchor | null {
  let best: NpcRoutineAnchor | null = null;
  let bestDist = maxRadius;
  for (const a of anchors) {
    const d = Math.hypot(a.x - x, a.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  return best;
}

export function stepNpcRoutine(
  state: NpcRoutineState,
  dt: number,
  ctx: {
    x: number;
    z: number;
    isPanicking: boolean;
    hourOfDay: number;
    anchors: ReadonlyArray<NpcRoutineAnchor>;
    weather?: WeatherType;
    simLod?: NpcSimLod;
  }
): NpcRoutineStepResult {
  const simLod: NpcSimLod = ctx.simLod ?? 'near';

  // Panic / danger immediately interrupts routines so NPCs flee realistically
  if (ctx.isPanicking) {
    return {
      nextState: {
        ...state,
        activity: state.isBeachJogger ? 'jog' : 'flee',
        timerSec: 4,
        cooldownSec: 6,
        targetFaceAngle: null,
      },
      speedMult: 2.4,
      pauseMovement: false,
      desiredHeading: null,
      clipHint: 'run',
      simLod,
    };
  }

  // Low-cost statistical simulation for far NPCs (skips anchor scans & complex transitions)
  if (simLod === 'far') {
    const walkActivity: NpcRoutineActivity = state.isBeachJogger ? 'jog' : 'walk';
    return {
      nextState: {
        ...state,
        activity: walkActivity,
        timerSec: Math.max(0, state.timerSec - dt),
        cooldownSec: Math.max(0, state.cooldownSec - dt),
        targetFaceAngle: null,
      },
      speedMult: state.isBeachJogger ? 1.65 : 1.0,
      pauseMovement: false,
      desiredHeading: null,
      clipHint: state.isBeachJogger ? 'run' : 'walk',
      simLod,
    };
  }

  const isRaining = ctx.weather === 'rain' || ctx.weather === 'thunderstorm' || ctx.weather === 'hail';
  let { activity, timerSec, cooldownSec, targetFaceAngle, seed } = state;
  timerSec -= dt;
  if (cooldownSec > 0) cooldownSec = Math.max(0, cooldownSec - dt);

  const isBusyMarketHour = ctx.hourOfDay >= 17 || ctx.hourOfDay <= 1 || (ctx.hourOfDay >= 7 && ctx.hourOfDay <= 10);
  const isMealHour =
    (ctx.hourOfDay >= 11.5 && ctx.hourOfDay <= 13.5) ||
    (ctx.hourOfDay >= 17.5 && ctx.hourOfDay <= 20.5);
  const isWorkHour = ctx.hourOfDay >= 9 && ctx.hourOfDay <= 17.5;

  const isStationary =
    activity === 'browse_market' ||
    activity === 'chat_social' ||
    activity === 'phone_check' ||
    activity === 'bus_wait' ||
    activity === 'sit' ||
    activity === 'eat' ||
    activity === 'work' ||
    activity === 'shelter_rain';

  // Rain reaction: hurry inside/under shelter near bus stops or cafes
  if (isRaining && !state.isBeachJogger && activity !== 'shelter_rain' && simLod === 'near') {
    const nearShelter = BUS_SHELTER_SPOTS.find((b) => Math.hypot(b.x - ctx.x, b.z - ctx.z) < 5.5);
    if (nearShelter) {
      activity = 'shelter_rain';
      timerSec = 6.0;
      targetFaceAngle = nearShelter.faceAngle;
    }
  } else if (!isRaining && activity === 'shelter_rain') {
    activity = 'walk';
    timerSec = 6.0;
    targetFaceAngle = null;
  }

  // If currently in a stationary activity, wait until timer expires then resume walking/jogging
  if (isStationary) {
    if (timerSec <= 0) {
      seed = nextPseudo(seed);
      activity = state.isBeachJogger ? 'jog' : 'walk';
      timerSec = 7 + (seed % 9);
      cooldownSec = 9 + (seed % 7);
      targetFaceAngle = null;
    }
  } else if (cooldownSec <= 0) {
    const nearAnchor =
      simLod === 'near' ? findNearestRoutineAnchor(ctx.x, ctx.z, ctx.anchors, 4.8) : null;
    const nearShelter =
      simLod === 'near'
        ? BUS_SHELTER_SPOTS.find((b) => Math.hypot(b.x - ctx.x, b.z - ctx.z) < 3.6)
        : undefined;

    if (!state.isBeachJogger && nearAnchor) {
      seed = nextPseudo(seed);
      const chance = isBusyMarketHour ? 78 : 58;
      if (seed % 100 < chance) {
        if (nearAnchor.kind === 'restaurant' || (nearAnchor.kind === 'cafe' && isMealHour)) {
          activity = 'eat';
        } else if (nearAnchor.kind === 'office' && isWorkHour) {
          activity = 'work';
        } else if (nearAnchor.kind === 'park') {
          activity = seed % 2 === 0 ? 'sit' : 'chat_social';
        } else if (nearAnchor.kind === 'market' || nearAnchor.kind === 'cafe') {
          activity = 'browse_market';
        } else {
          activity = 'chat_social';
        }
        timerSec = 4.5 + (seed % 5);
        targetFaceAngle = nearAnchor.faceAngle;
      } else {
        cooldownSec = 5;
      }
    } else if (!state.isBeachJogger && nearShelter) {
      seed = nextPseudo(seed);
      if (seed % 100 < 60) {
        activity = isRaining ? 'shelter_rain' : 'bus_wait';
        timerSec = 4 + (seed % 5);
        targetFaceAngle = nearShelter.faceAngle;
      } else {
        cooldownSec = 5;
      }
    } else if (timerSec <= 0) {
      seed = nextPseudo(seed);
      const roll = seed % 100;
      if (state.isBeachJogger) {
        if (roll < 28) {
          activity = 'phone_check';
          timerSec = 3 + (seed % 3);
          targetFaceAngle = null;
        } else {
          activity = 'jog';
          timerSec = 10 + (seed % 8);
          cooldownSec = 6;
        }
      } else if (roll < 28) {
        activity = 'phone_check';
        timerSec = 3.2 + (seed % 3);
        targetFaceAngle = null;
      } else if (roll < 48) {
        activity = 'chat_social';
        timerSec = 4 + (seed % 4);
        targetFaceAngle = null;
      } else if (isMealHour && roll < 60) {
        activity = 'eat';
        timerSec = 3.8 + (seed % 3);
        targetFaceAngle = null;
      } else if (state.occupation === 'office' && isWorkHour && roll < 70) {
        activity = 'work';
        timerSec = 3.5 + (seed % 3);
        targetFaceAngle = null;
      } else {
        activity = 'walk';
        timerSec = 7 + (seed % 8);
        cooldownSec = 4;
      }
    }
  }

  const pauseMovement =
    activity === 'browse_market' ||
    activity === 'chat_social' ||
    activity === 'phone_check' ||
    activity === 'bus_wait' ||
    activity === 'sit' ||
    activity === 'eat' ||
    activity === 'work' ||
    activity === 'shelter_rain';

  const rainHurry = isRaining && !pauseMovement && !state.isBeachJogger ? 1.38 : 1.0;
  const speedMult = pauseMovement
    ? 0
    : activity === 'flee'
    ? 2.4
    : activity === 'jog'
    ? 1.92
    : rainHurry;

  const clipHint: 'idle' | 'walk' | 'run' = pauseMovement
    ? 'idle'
    : activity === 'jog' || activity === 'flee'
    ? 'run'
    : 'walk';

  return {
    nextState: {
      ...state,
      activity,
      timerSec,
      cooldownSec,
      targetFaceAngle,
      seed,
    },
    speedMult,
    pauseMovement,
    desiredHeading: targetFaceAngle,
    clipHint,
    simLod,
  };
}
