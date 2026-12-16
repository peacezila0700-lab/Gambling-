export type NpcRoutineActivity =
  | 'walk'
  | 'jog'
  | 'browse_market'
  | 'chat_social'
  | 'phone_check'
  | 'bus_wait';

export interface NpcRoutineAnchor {
  id: string;
  kind: 'market' | 'cafe' | 'park' | 'beach' | 'suburb';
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
  seed: number;
}

export interface NpcRoutineStepResult {
  nextState: NpcRoutineState;
  speedMult: number;
  pauseMovement: boolean;
  desiredHeading: number | null;
  clipHint: 'idle' | 'walk' | 'run';
}

export const BUS_SHELTER_SPOTS: ReadonlyArray<{ x: number; z: number; faceAngle: number }> = [
  { x: -11.4, z: 48, faceAngle: Math.PI / 2 },
  { x: 11.4, z: -48, faceAngle: -Math.PI / 2 },
  { x: 58.6, z: 42, faceAngle: Math.PI / 2 },
  { x: -58.6, z: -42, faceAngle: -Math.PI / 2 },
];

function nextPseudo(seed: number): number {
  return (seed * 1103515245 + 12345) & 0x7fffffff;
}

export function createInitialNpcRoutine(index: number, isBoardwalk: boolean): NpcRoutineState {
  const seed = ((index + 1) * 9301 + 49297) & 0x7fffffff;
  if (isBoardwalk) {
    return {
      activity: 'jog',
      timerSec: 12 + (index % 7) * 2,
      cooldownSec: 5,
      targetFaceAngle: null,
      isBeachJogger: true,
      seed,
    };
  }
  const initialPause = index % 5 === 0 ? 'phone_check' : index % 7 === 0 ? 'chat_social' : 'walk';
  return {
    activity: initialPause,
    timerSec: initialPause === 'walk' ? 6 + (index % 8) : 3.5 + (index % 3),
    cooldownSec: 4 + (index % 5),
    targetFaceAngle: null,
    isBeachJogger: false,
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
  }
): NpcRoutineStepResult {
  // Panic immediately interrupts idle routines so NPCs flee danger realistically
  if (ctx.isPanicking) {
    return {
      nextState: {
        ...state,
        activity: state.isBeachJogger ? 'jog' : 'walk',
        timerSec: 4,
        cooldownSec: 6,
        targetFaceAngle: null,
      },
      speedMult: 2.4,
      pauseMovement: false,
      desiredHeading: null,
      clipHint: 'run',
    };
  }

  let { activity, timerSec, cooldownSec, targetFaceAngle, seed } = state;
  timerSec -= dt;
  if (cooldownSec > 0) cooldownSec = Math.max(0, cooldownSec - dt);

  const isBusyMarketHour = ctx.hourOfDay >= 17 || ctx.hourOfDay <= 1 || (ctx.hourOfDay >= 7 && ctx.hourOfDay <= 10);

  // If currently in a stationary activity, wait until timer expires then resume walking/jogging
  if (activity === 'browse_market' || activity === 'chat_social' || activity === 'phone_check' || activity === 'bus_wait') {
    if (timerSec <= 0) {
      seed = nextPseudo(seed);
      activity = state.isBeachJogger ? 'jog' : 'walk';
      timerSec = 7 + (seed % 9);
      cooldownSec = 9 + (seed % 7);
      targetFaceAngle = null;
    }
  } else if (cooldownSec <= 0) {
    // Check nearby contextual world activities first (market stalls, cafes, parks, bus shelters)
    const nearAnchor = findNearestRoutineAnchor(ctx.x, ctx.z, ctx.anchors, 4.8);
    const nearShelter = BUS_SHELTER_SPOTS.find((b) => Math.hypot(b.x - ctx.x, b.z - ctx.z) < 3.6);

    if (!state.isBeachJogger && nearAnchor) {
      seed = nextPseudo(seed);
      const chance = isBusyMarketHour ? 75 : 55;
      if (seed % 100 < chance) {
        activity = nearAnchor.kind === 'market' || nearAnchor.kind === 'cafe' ? 'browse_market' : 'chat_social';
        timerSec = 4.5 + (seed % 5);
        targetFaceAngle = nearAnchor.faceAngle;
      } else {
        cooldownSec = 5;
      }
    } else if (!state.isBeachJogger && nearShelter) {
      seed = nextPseudo(seed);
      if (seed % 100 < 60) {
        activity = 'bus_wait';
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
      } else if (roll < 36) {
        activity = 'phone_check';
        timerSec = 3.2 + (seed % 3);
        targetFaceAngle = null;
      } else if (roll < 62) {
        activity = 'chat_social';
        timerSec = 4 + (seed % 4);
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
    activity === 'bus_wait';

  const speedMult = pauseMovement ? 0 : activity === 'jog' ? 1.92 : 1.0;
  const clipHint: 'idle' | 'walk' | 'run' = pauseMovement ? 'idle' : activity === 'jog' ? 'run' : 'walk';

  return {
    nextState: {
      activity,
      timerSec,
      cooldownSec,
      targetFaceAngle,
      isBeachJogger: state.isBeachJogger,
      seed,
    },
    speedMult,
    pauseMovement,
    desiredHeading: targetFaceAngle,
    clipHint,
  };
}
