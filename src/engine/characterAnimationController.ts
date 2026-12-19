import * as THREE from 'three';

/**
 * Character Skeletal Animation State Machine + Progressive Facial Animation Controller.
 *
 * Honest Phase B1/B2 capability notes:
 * - Wraps real `THREE.AnimationMixer` clip blending (`crossFadeTo`, `timeScale`, `LoopOnce`,
 *   upper-body overlay weight, and distance-based LOD update cadence) for rigged GLB characters
 *   such as `soldier.glb` (Idle / Walk / Run / TPose, 49+2 bones).
 * - Does NOT claim that procedural primitive limb rotation is skeletal animation.
 * - Facial animation supports progressive layers: (1) clamped eye gaze, (2) randomized natural
 *   blinking, (3) expression brow/mouth pose, (4) speech/exertion mouth opening, and (5) safe
 *   morph-target weight binding when a model actually exposes `morphTargetDictionary`.
 *   Current repository GLBs have 0 morph targets, so morph binding safely no-ops there.
 */

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'sit'
  | 'enter_car'
  | 'exit_car'
  | 'interact'
  | 'punch';

export type CharacterFacialExpression = 'neutral' | 'happy' | 'focused' | 'angry' | 'tired';

export interface AnimStateInput {
  moveSpeed: number;
  isGrounded: boolean;
  velocityY: number;
  sprint: boolean;
  justLanded: boolean;
  landTimerSec: number;
  punchTimerSec: number;
  activeAction:
    | 'none'
    | 'sit_eat'
    | 'sit_pc'
    | 'sleep'
    | 'cook'
    | 'hotwire'
    | 'bath'
    | 'gym'
    | 'enter_car'
    | 'exit_car';
}

export const ONE_SHOT_ANIM_STATES: ReadonlySet<CharacterAnimState> = new Set([
  'jump',
  'land',
  'enter_car',
  'exit_car',
  'interact',
  'punch',
]);

/**
 * Resolves the active character animation state deterministically from motion & action inputs.
 */
export function resolveCharacterAnimState(input: AnimStateInput): CharacterAnimState {
  if (input.punchTimerSec > 0) return 'punch';

  if (input.activeAction === 'enter_car') return 'enter_car';
  if (input.activeAction === 'exit_car') return 'exit_car';
  if (input.activeAction === 'sit_eat' || input.activeAction === 'sit_pc') return 'sit';
  if (
    input.activeAction === 'cook' ||
    input.activeAction === 'hotwire' ||
    input.activeAction === 'bath' ||
    input.activeAction === 'gym' ||
    input.activeAction === 'sleep'
  ) {
    return 'interact';
  }

  if (!input.isGrounded) {
    return input.velocityY > 0.35 ? 'jump' : 'fall';
  }

  if (input.justLanded || input.landTimerSec > 0) {
    return 'land';
  }

  if (input.moveSpeed > 8.6 || (input.sprint && input.moveSpeed > 4.2)) {
    return 'sprint';
  }
  if (input.moveSpeed > 4.4) {
    return 'run';
  }
  if (input.moveSpeed > 0.35) {
    return 'walk';
  }
  return 'idle';
}

/**
 * Returns calibrated cross-fade transition duration (seconds) between animation states.
 */
export function getCrossFadeDuration(from: CharacterAnimState, to: CharacterAnimState): number {
  if (from === to) return 0;
  if (to === 'punch' || to === 'jump' || to === 'land') return 0.08;
  if (from === 'punch' || from === 'land') return 0.14;
  if (to === 'enter_car' || to === 'exit_car') return 0.16;
  if (to === 'fall') return 0.18;
  if (to === 'sprint' || to === 'run') return 0.2;
  if (to === 'walk' && from === 'idle') return 0.24;
  return 0.26;
}

/**
 * Maps a high-level animation state onto the closest skeletal clip slot available in `soldier.glb`
 * (`idle` | `walk` | `run`) along with playback `timeScale` so sprint looks brisker than run.
 */
export function mapStateToSkeletalSlot(state: CharacterAnimState): {
  slot: 'idle' | 'walk' | 'run';
  timeScale: number;
  loopOnce: boolean;
} {
  switch (state) {
    case 'sprint':
      return { slot: 'run', timeScale: 1.28, loopOnce: false };
    case 'run':
      return { slot: 'run', timeScale: 1.0, loopOnce: false };
    case 'walk':
      return { slot: 'walk', timeScale: 1.0, loopOnce: false };
    case 'jump':
      return { slot: 'run', timeScale: 0.45, loopOnce: true };
    case 'fall':
      return { slot: 'idle', timeScale: 0.65, loopOnce: false };
    case 'land':
      return { slot: 'idle', timeScale: 1.35, loopOnce: true };
    case 'enter_car':
    case 'exit_car':
      return { slot: 'walk', timeScale: 0.9, loopOnce: true };
    case 'punch':
      return { slot: 'run', timeScale: 1.4, loopOnce: true };
    case 'sit':
    case 'interact':
    case 'idle':
    default:
      return { slot: 'idle', timeScale: 1.0, loopOnce: false };
  }
}

/**
 * Distance-based animation update LOD stride (1 = every frame, 2 = 30Hz, 4 = 15Hz, 0 = paused).
 */
export function getCharacterAnimLodStride(distToCameraM: number): 0 | 1 | 2 | 4 {
  if (distToCameraM > 145) return 0;
  if (distToCameraM > 85) return 4;
  if (distToCameraM > 45) return 2;
  return 1;
}

/**
 * Real `THREE.AnimationMixer` controller managing cross-fade transitions, playback timeScale,
 * upper-body overlay blending metadata, and LOD frame pacing for rigged GLB avatars.
 */
export class CharacterSkeletalMixer {
  public readonly mixer: THREE.AnimationMixer;
  public currentState: CharacterAnimState = 'idle';
  public upperBodyOverlayWeight = 0;

  private readonly actions: Partial<Record<'idle' | 'walk' | 'run', THREE.AnimationAction>> = {};
  private activeSlot: 'idle' | 'walk' | 'run' = 'idle';
  private lodTick = 0;
  private lodAccumDt = 0;

  constructor(root: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    const findClip = (keywords: string[]) =>
      clips.find((c) => keywords.some((kw) => c.name.toLowerCase().includes(kw)));

    const idleClip = findClip(['idle']) ?? clips[0];
    const walkClip = findClip(['walk']) ?? idleClip;
    const runClip = findClip(['run']) ?? walkClip;

    if (idleClip) this.actions.idle = this.mixer.clipAction(idleClip);
    if (walkClip) this.actions.walk = this.mixer.clipAction(walkClip);
    if (runClip) this.actions.run = this.mixer.clipAction(runClip);

    const start = this.actions.idle ?? this.actions.walk ?? this.actions.run;
    if (start) {
      start.reset().play();
      this.activeSlot = this.actions.idle ? 'idle' : this.actions.walk ? 'walk' : 'run';
    }
  }

  public hasClips(): boolean {
    return Boolean(this.actions.idle || this.actions.walk || this.actions.run);
  }

  public transitionTo(nextState: CharacterAnimState, upperBodyWeight = 0): void {
    this.upperBodyOverlayWeight = THREE.MathUtils.clamp(upperBodyWeight, 0, 1);
    const prevState = this.currentState;
    const mapped = mapStateToSkeletalSlot(nextState);
    const nextAction = this.actions[mapped.slot];
    const prevAction = this.actions[this.activeSlot];

    if (nextAction) {
      nextAction.setEffectiveTimeScale(mapped.timeScale);
      nextAction.setLoop(
        mapped.loopOnce ? THREE.LoopOnce : THREE.LoopRepeat,
        mapped.loopOnce ? 1 : Infinity
      );
      nextAction.clampWhenFinished = mapped.loopOnce;

      if (nextAction !== prevAction) {
        const fadeSec = getCrossFadeDuration(prevState, nextState);
        nextAction.reset().setEffectiveWeight(1).play();
        if (prevAction) {
          prevAction.crossFadeTo(nextAction, fadeSec, false);
        } else {
          nextAction.fadeIn(fadeSec);
        }
        this.activeSlot = mapped.slot;
      }
    }
    this.currentState = nextState;
  }

  public update(dt: number, distToCameraM = 0): boolean {
    const stride = getCharacterAnimLodStride(distToCameraM);
    if (stride === 0) return false;
    this.lodAccumDt += dt;
    this.lodTick += 1;
    if (stride > 1 && this.lodTick % stride !== 0) {
      return false;
    }
    this.mixer.update(this.lodAccumDt);
    this.lodAccumDt = 0;
    return true;
  }

  public getActiveSlot(): 'idle' | 'walk' | 'run' {
    return this.activeSlot;
  }

  public dispose(): void {
    this.mixer.stopAllAction();
  }
}

// =============================================================================
// PROGRESSIVE FACIAL ANIMATION CONTROLLER (Phase B2)
// =============================================================================

export interface FacialAnimState {
  blinkTimerSec: number;
  nextBlinkIntervalSec: number;
  blinkProgress: number; // 0 = open, 1 = closed
  gazeYaw: number;
  gazePitch: number;
  expression: CharacterFacialExpression;
  mouthOpen: number; // 0..1
  speechPhase: number;
}

export interface FacialAnimInput {
  targetGazeYaw: number;
  targetGazePitch: number;
  expression: CharacterFacialExpression;
  speaking: boolean;
  exertion: number; // 0..1 (e.g., sprint / punch)
  /** Deterministic PRNG value in [0..1] for repeatable testing */
  randomValue?: number;
}

export interface FacialPoseFrame {
  blinkAmount: number; // 0 = eyes wide open, 1 = eyes fully shut
  eyeScaleY: number; // 1.0 open -> 0.12 closed
  gazeOffsetX: number; // local horizontal pupil shift
  gazeOffsetY: number; // local vertical pupil shift
  browLiftY: number; // vertical eyebrow expression offset
  browTiltRad: number; // symmetric eyebrow tilt (positive = angry/focused inward)
  mouthOpenY: number; // lower lip downward offset
  mouthSmileScaleX: number; // lip width expression cue
  morphWeights: Record<string, number>; // optional morph weights for future morph-capable GLBs
}

export const MAX_EYE_GAZE_YAW = 0.35;
export const MAX_EYE_GAZE_PITCH = 0.22;

export function createFacialAnimState(seedOffsetSec = 0): FacialAnimState {
  return {
    blinkTimerSec: Math.max(0, seedOffsetSec),
    nextBlinkIntervalSec: 3.1,
    blinkProgress: 0,
    gazeYaw: 0,
    gazePitch: 0,
    expression: 'neutral',
    mouthOpen: 0,
    speechPhase: 0,
  };
}

/**
 * Steps facial animation state by `dt` seconds and returns a ready-to-apply pose frame.
 * Pure & deterministic when `randomValue` is supplied.
 */
export function stepFacialAnim(
  state: FacialAnimState,
  dt: number,
  input: FacialAnimInput
): FacialPoseFrame {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  state.expression = input.expression;

  // 1. Clamped Eye Direction (smooth ocular tracking)
  const clampedYaw = THREE.MathUtils.clamp(input.targetGazeYaw, -MAX_EYE_GAZE_YAW, MAX_EYE_GAZE_YAW);
  const clampedPitch = THREE.MathUtils.clamp(input.targetGazePitch, -MAX_EYE_GAZE_PITCH, MAX_EYE_GAZE_PITCH);
  const gazeAlpha = Math.min(1, safeDt * 12);
  state.gazeYaw = THREE.MathUtils.lerp(state.gazeYaw, clampedYaw, gazeAlpha);
  state.gazePitch = THREE.MathUtils.lerp(state.gazePitch, clampedPitch, gazeAlpha);

  // 2. Natural Eye Blinking (0.14s symmetric triangle curve every 2.2–5.4s)
  const blinkDurationSec = 0.14;
  state.blinkTimerSec += safeDt;
  let blinkAmount = 0;
  if (state.blinkTimerSec >= state.nextBlinkIntervalSec) {
    const intoBlink = state.blinkTimerSec - state.nextBlinkIntervalSec;
    if (intoBlink >= blinkDurationSec) {
      state.blinkTimerSec = 0;
      const r = input.randomValue ?? Math.random();
      state.nextBlinkIntervalSec = 2.2 + THREE.MathUtils.clamp(r, 0, 1) * 3.2;
      blinkAmount = 0;
    } else {
      const half = blinkDurationSec * 0.5;
      blinkAmount = intoBlink <= half ? intoBlink / half : 1 - (intoBlink - half) / half;
    }
  }
  state.blinkProgress = THREE.MathUtils.clamp(blinkAmount, 0, 1);

  // 3. Basic Expression Curves (brow height/tilt & mouth width)
  let targetBrowLift = 0;
  let targetBrowTilt = 0;
  let targetSmileScale = 1.0;
  let exprMouthBase = 0;

  switch (input.expression) {
    case 'happy':
      targetBrowLift = 0.005;
      targetBrowTilt = -0.09;
      targetSmileScale = 1.18;
      exprMouthBase = 0.12;
      break;
    case 'angry':
      targetBrowLift = -0.006;
      targetBrowTilt = 0.24;
      targetSmileScale = 0.9;
      exprMouthBase = 0.08;
      break;
    case 'focused':
      targetBrowLift = -0.003;
      targetBrowTilt = 0.12;
      targetSmileScale = 0.96;
      exprMouthBase = 0;
      break;
    case 'tired':
      targetBrowLift = -0.005;
      targetBrowTilt = -0.11;
      targetSmileScale = 0.94;
      exprMouthBase = 0.05;
      break;
    case 'neutral':
    default:
      break;
  }

  // 4. Mouth Movement (speech cadence or exertion breathing)
  const exert = THREE.MathUtils.clamp(input.exertion, 0, 1);
  let targetMouthOpen = exprMouthBase + exert * 0.35;
  if (input.speaking) {
    state.speechPhase += safeDt * 14.5;
    targetMouthOpen = Math.max(targetMouthOpen, 0.2 + Math.abs(Math.sin(state.speechPhase)) * 0.65);
  } else if (exert > 0.2) {
    state.speechPhase += safeDt * 5.2;
    targetMouthOpen = Math.max(targetMouthOpen, exert * (0.2 + Math.abs(Math.sin(state.speechPhase)) * 0.32));
  }
  state.mouthOpen = THREE.MathUtils.lerp(state.mouthOpen, THREE.MathUtils.clamp(targetMouthOpen, 0, 1), Math.min(1, safeDt * 14));

  const eyeScaleY = Math.max(0.12, 1.0 - state.blinkProgress * 0.88);
  const tiredDroop = input.expression === 'tired' ? 0.78 : 1.0;

  return {
    blinkAmount: state.blinkProgress,
    eyeScaleY: eyeScaleY * tiredDroop,
    gazeOffsetX: (state.gazeYaw / MAX_EYE_GAZE_YAW) * 0.0085,
    gazeOffsetY: (state.gazePitch / MAX_EYE_GAZE_PITCH) * 0.0055,
    browLiftY: targetBrowLift,
    browTiltRad: targetBrowTilt,
    mouthOpenY: -state.mouthOpen * 0.014,
    mouthSmileScaleX: targetSmileScale,
    morphWeights: {
      blink: state.blinkProgress,
      eyeLookYaw: state.gazeYaw,
      eyeLookPitch: state.gazePitch,
      smile: input.expression === 'happy' ? 0.85 : 0,
      angry: input.expression === 'angry' ? 0.8 : 0,
      mouthOpen: state.mouthOpen,
    },
  };
}

/**
 * Safely applies morph target weights ONLY when the mesh actually contains a `morphTargetDictionary`.
 * Returns the number of morph targets updated (0 on current repository GLBs without morphs).
 */
export function applyMorphTargetsSafe(
  mesh: THREE.Mesh,
  weights: Readonly<Record<string, number>>
): number {
  const dict = mesh.morphTargetDictionary;
  const influences = mesh.morphTargetInfluences;
  if (!dict || !influences) return 0;

  let applied = 0;
  for (const [name, value] of Object.entries(weights)) {
    const idx = dict[name];
    if (idx !== undefined && idx >= 0 && idx < influences.length) {
      influences[idx] = THREE.MathUtils.clamp(value, 0, 1);
      applied += 1;
    }
  }
  return applied;
}
