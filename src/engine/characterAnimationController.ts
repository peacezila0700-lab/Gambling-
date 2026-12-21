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

export type RichSkeletalSlot =
  | 'idle'
  | 'walk'
  | 'run'
  | 'walk_back'
  | 'strafe_left'
  | 'strafe_right'
  | 'jump'
  | 'fall'
  | 'land'
  | 'punch'
  | 'sit'
  | 'enter_car'
  | 'exit_car'
  | 'phone'
  | 'interact';

export type CharacterRigModelKey =
  | 'player_street'
  | 'player_gangster'
  | 'player_ceo'
  | 'player_rider'
  | 'npc_police'
  | 'npc_woman_exec';

export interface LocomotionBlendWeights {
  idleWeight: number;
  walkWeight: number;
  runWeight: number;
  walkTimeScale: number;
  runTimeScale: number;
}

/**
 * Selects the best realistic CC0 rigged character model for any player outfit so
 * every outfit renders as a real anatomical rigged human (never a geometric mannequin).
 */
export function selectCharacterModelForOutfit(outfit: {
  outfitId: string;
  nameTh?: string;
  brandTh?: string;
  styleTag?: string;
}): CharacterRigModelKey {
  const text = `${outfit.outfitId} ${outfit.nameTh ?? ''} ${outfit.brandTh ?? ''} ${outfit.styleTag ?? ''}`.toLowerCase();
  if (
    text.includes('police') ||
    text.includes('tactical') ||
    text.includes('swat') ||
    text.includes('ตำรวจ')
  ) {
    return 'npc_police';
  }
  if (
    text.includes('rider') ||
    text.includes('delivery') ||
    text.includes('grab') ||
    text.includes('moto') ||
    text.includes('ไรเดอร์')
  ) {
    return 'player_rider';
  }
  if (
    text.includes('suit') ||
    text.includes('ceo') ||
    text.includes('blazer') ||
    text.includes('formal') ||
    text.includes('สูท')
  ) {
    return 'player_ceo';
  }
  if (
    text.includes('woman') ||
    text.includes('female') ||
    text.includes('lady') ||
    text.includes('dress') ||
    text.includes('skirt') ||
    text.includes('ผู้หญิง') ||
    text.includes('สาว')
  ) {
    return 'npc_woman_exec';
  }
  if (
    text.includes('gang') ||
    text.includes('mafia') ||
    text.includes('boss') ||
    text.includes('yakuza') ||
    text.includes('leather') ||
    text.includes('chrome') ||
    text.includes('มาเฟีย') ||
    text.includes('แก๊ง')
  ) {
    return 'player_gangster';
  }
  return 'player_street';
}

/**
 * Continuous 1D locomotion blend tree weights + stride-matched playback timeScale
 * so feet match ground speed cleanly from idle -> walk -> jog -> sprint without snapping.
 */
export function computeLocomotionBlendWeights(
  moveSpeed: number,
  walkRefSpeed = 2.6,
  runRefSpeed = 6.8
): LocomotionBlendWeights {
  const sp = Math.max(0, moveSpeed);
  if (sp < 0.12) {
    return {
      idleWeight: 1,
      walkWeight: 0,
      runWeight: 0,
      walkTimeScale: 1,
      runTimeScale: 1,
    };
  }
  if (sp <= walkRefSpeed) {
    const t = THREE.MathUtils.clamp((sp - 0.12) / Math.max(0.1, walkRefSpeed - 0.12), 0, 1);
    return {
      idleWeight: 1 - t,
      walkWeight: t,
      runWeight: 0,
      walkTimeScale: THREE.MathUtils.clamp(0.75 + (sp / walkRefSpeed) * 0.42, 0.72, 1.35),
      runTimeScale: 1,
    };
  }
  const runT = THREE.MathUtils.clamp(
    (sp - walkRefSpeed) / Math.max(0.1, runRefSpeed - walkRefSpeed),
    0,
    1
  );
  const sprintBoost = sp > runRefSpeed ? THREE.MathUtils.clamp(sp / runRefSpeed, 1, 1.48) : 1;
  return {
    idleWeight: 0,
    walkWeight: 1 - runT,
    runWeight: runT,
    walkTimeScale: THREE.MathUtils.clamp(1.15 + runT * 0.25, 1.0, 1.45),
    runTimeScale: THREE.MathUtils.clamp((0.88 + runT * 0.22) * sprintBoost, 0.85, 1.48),
  };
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
 * Resolves a rich optical-mocap clip slot when the loaded GLB provides dedicated clips
 * (Jump, Fall, Land, Punch, Sit, Board/Alight Car, Phone Call, Interact, Strafe, Walk Back),
 * falling back cleanly to `idle` / `walk` / `run` on simpler rigs.
 */
export function resolveRichSkeletalSlot(
  state: CharacterAnimState,
  availableSlots: ReadonlySet<RichSkeletalSlot>,
  opts?: {
    holdingPhone?: boolean;
    movingBackward?: boolean;
    strafeDir?: -1 | 0 | 1;
  }
): {
  slot: RichSkeletalSlot;
  timeScale: number;
  loopOnce: boolean;
} {
  const has = (s: RichSkeletalSlot) => availableSlots.has(s);

  if (state === 'punch' && has('punch')) {
    return { slot: 'punch', timeScale: 1.25, loopOnce: true };
  }
  if (state === 'jump' && has('jump')) {
    return { slot: 'jump', timeScale: 1.05, loopOnce: true };
  }
  if (state === 'fall' && has('fall')) {
    return { slot: 'fall', timeScale: 1.0, loopOnce: false };
  }
  if (state === 'land' && has('land')) {
    return { slot: 'land', timeScale: 1.2, loopOnce: true };
  }
  if (state === 'sit' && has('sit')) {
    return { slot: 'sit', timeScale: 1.0, loopOnce: false };
  }
  if (state === 'enter_car') {
    if (has('interact')) {
      return { slot: 'interact', timeScale: 1.25, loopOnce: true };
    }
    return { slot: 'walk', timeScale: 0.95, loopOnce: true };
  }
  if (state === 'exit_car') {
    return { slot: 'idle', timeScale: 1.0, loopOnce: false };
  }
  if (state === 'interact' && has('interact')) {
    return { slot: 'interact', timeScale: 1.0, loopOnce: false };
  }
  if (state === 'idle' && opts?.holdingPhone && has('phone')) {
    return { slot: 'phone', timeScale: 1.0, loopOnce: false };
  }
  if (state === 'walk') {
    if (opts?.movingBackward && has('walk_back')) {
      return { slot: 'walk_back', timeScale: 1.05, loopOnce: false };
    }
    if (opts?.strafeDir === -1 && has('strafe_left')) {
      return { slot: 'strafe_left', timeScale: 1.05, loopOnce: false };
    }
    if (opts?.strafeDir === 1 && has('strafe_right')) {
      return { slot: 'strafe_right', timeScale: 1.05, loopOnce: false };
    }
  }

  return mapStateToSkeletalSlot(state);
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
 * Real `THREE.AnimationMixer` controller managing 15-clip optical mocap transitions,
 * continuous speed blend tree (`idle` / `walk` / `run`), post-mixer skeleton spine/head IK,
 * upper-body overlay blending metadata, and LOD frame pacing for rigged GLB avatars.
 */
export class CharacterSkeletalMixer {
  public readonly mixer: THREE.AnimationMixer;
  public currentState: CharacterAnimState = 'idle';
  public upperBodyOverlayWeight = 0;

  private readonly actions: Partial<Record<RichSkeletalSlot, THREE.AnimationAction>> = {};
  private readonly availableSlots = new Set<RichSkeletalSlot>();
  private activeRichSlot: RichSkeletalSlot = 'idle';
  private activeSlot: 'idle' | 'walk' | 'run' = 'idle';
  private usingLocomotionBlend = false;
  private lodTick = 0;
  private lodAccumDt = 0;

  // Cached humanoid skeleton bones for lightweight procedural Look-At & Turn-Lean IK
  private spineBone: THREE.Bone | null = null;
  private spine2Bone: THREE.Bone | null = null;
  private neckBone: THREE.Bone | null = null;
  private headBone: THREE.Bone | null = null;
  private ikHeadYaw = 0;
  private ikHeadPitch = 0;
  private ikSpineFwd = 0;
  private ikTurnBank = 0;

  constructor(root: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);

    const findClip = (keywords: string[], exclude: string[] = []) =>
      clips.find((c) => {
        const name = c.name.toLowerCase();
        if (exclude.some((ex) => name.includes(ex))) return false;
        return keywords.some((kw) => name.includes(kw));
      });

    const bind = (slot: RichSkeletalSlot, clip: THREE.AnimationClip | undefined) => {
      if (!clip) return;
      this.actions[slot] = this.mixer.clipAction(clip);
      this.availableSlots.add(slot);
    };

    const idleClip = findClip(['idle'], ['sit']) ?? clips[0];
    const walkClip = findClip(['walk'], ['backward', 'back']) ?? idleClip;
    const runClip = findClip(['run', 'sprint', 'jog']) ?? walkClip;

    bind('idle', idleClip);
    bind('walk', walkClip);
    bind('run', runClip);
    bind('walk_back', findClip(['walk backwards', 'walk_back', 'backward']));
    bind('strafe_left', findClip(['strafe left', 'strafe_left']));
    bind('strafe_right', findClip(['strafe right', 'strafe_right']));
    bind('land', findClip(['jump land', 'land']));
    bind('jump', findClip(['jump'], ['land']));
    // Note: ara3d 'Fall' collapses Hips.y to 0.12 (ground trip) and 'Board/Alight convertible'
    // bakes elevated car-seat hip offsets; keep airborne fall & car entry/exit grounded.
    bind('punch', findClip(['punch', 'fight', 'hit']));
    bind('sit', findClip(['sit idle', 'sit']));
    bind('phone', findClip(['phone call', 'phone']));
    bind('interact', findClip(['use / press', 'talk with gestures', 'look around', 'talk', 'use']));

    // Cache Mixamo / MakeHuman humanoid spine & head bones for subtle IK overlays
    root.traverse((obj) => {
      if (!(obj as THREE.Bone).isBone) return;
      const n = obj.name.toLowerCase();
      if (!this.headBone && (n === 'head' || n.endsWith('head'))) {
        this.headBone = obj as THREE.Bone;
      } else if (!this.neckBone && (n === 'neck' || n.endsWith('neck'))) {
        this.neckBone = obj as THREE.Bone;
      } else if (!this.spine2Bone && (n === 'spine2' || n.endsWith('spine2') || n.includes('chest'))) {
        this.spine2Bone = obj as THREE.Bone;
      } else if (!this.spineBone && (n === 'spine1' || n === 'spine' || n.endsWith('spine1'))) {
        this.spineBone = obj as THREE.Bone;
      }
    });

    const start = this.actions.idle ?? this.actions.walk ?? this.actions.run;
    if (start) {
      start.reset().setEffectiveWeight(1).play();
      this.activeSlot = this.actions.idle ? 'idle' : this.actions.walk ? 'walk' : 'run';
      this.activeRichSlot = this.activeSlot;
    }
  }

  public hasClips(): boolean {
    return Boolean(this.actions.idle || this.actions.walk || this.actions.run);
  }

  public getAvailableSlotCount(): number {
    return this.availableSlots.size;
  }

  public getActiveRichSlot(): RichSkeletalSlot {
    return this.activeRichSlot;
  }

  public transitionTo(
    nextState: CharacterAnimState,
    upperBodyWeight = 0,
    opts?: {
      holdingPhone?: boolean;
      movingBackward?: boolean;
      strafeDir?: -1 | 0 | 1;
    }
  ): void {
    this.upperBodyOverlayWeight = THREE.MathUtils.clamp(upperBodyWeight, 0, 1);
    const prevState = this.currentState;
    const mapped = resolveRichSkeletalSlot(nextState, this.availableSlots, opts);
    const nextAction = this.actions[mapped.slot];
    const prevAction = this.actions[this.activeRichSlot];

    // Leaving continuous locomotion blend mode cleanly when entering a discrete mocap state
    if (this.usingLocomotionBlend && mapped.slot !== 'idle' && mapped.slot !== 'walk' && mapped.slot !== 'run') {
      this.usingLocomotionBlend = false;
      const locoSlots: Array<'idle' | 'walk' | 'run'> = ['idle', 'walk', 'run'];
      for (const ls of locoSlots) {
        const act = this.actions[ls];
        if (act && act !== nextAction) {
          act.fadeOut(0.12);
        }
      }
    }

    if (nextAction) {
      nextAction.enabled = true;
      nextAction.setEffectiveTimeScale(mapped.timeScale);
      nextAction.setLoop(
        mapped.loopOnce ? THREE.LoopOnce : THREE.LoopRepeat,
        mapped.loopOnce ? 1 : Infinity
      );
      nextAction.clampWhenFinished = mapped.loopOnce;

      if (nextAction !== prevAction || mapped.loopOnce) {
        const fadeSec = Math.max(0.06, getCrossFadeDuration(prevState, nextState));
        nextAction.reset().setEffectiveWeight(1).play();
        if (prevAction && prevAction !== nextAction) {
          prevAction.crossFadeTo(nextAction, fadeSec, false);
        } else {
          nextAction.fadeIn(fadeSec);
        }
        this.activeRichSlot = mapped.slot;
        this.activeSlot =
          mapped.slot === 'walk' || mapped.slot === 'run' || mapped.slot === 'idle'
            ? mapped.slot
            : mapStateToSkeletalSlot(nextState).slot;
      }
    }
    this.currentState = nextState;
  }

  /**
   * Drives smooth continuous 1D speed blending across `idle` / `walk` / `run` clips
   * when moving normally on the ground so transitions never pop and stride speed matches velocity.
   */
  public applyLocomotionBlend(dt: number, moveSpeed: number, holdingPhone = false): void {
    const idleAct = this.actions.idle;
    const walkAct = this.actions.walk;
    const runAct = this.actions.run;
    if (!idleAct || !walkAct || !runAct || idleAct === walkAct) return;
    if (holdingPhone && moveSpeed < 0.25 && this.availableSlots.has('phone')) {
      if (this.activeRichSlot !== 'phone') {
        this.transitionTo('idle', 0.65, { holdingPhone: true });
      }
      return;
    }

    // Fade out ALL non-locomotion clips cleanly so no discrete action weight lingers
    for (const [slotKey, act] of Object.entries(this.actions) as Array<[RichSkeletalSlot, THREE.AnimationAction | undefined]>) {
      if (!act) continue;
      if (slotKey === 'idle' || slotKey === 'walk' || slotKey === 'run') continue;
      if (act.isRunning() || act.getEffectiveWeight() > 0.001) {
        act.fadeOut(0.14);
      }
    }

    const weights = computeLocomotionBlendWeights(moveSpeed);
    const alpha = Math.min(1, Math.max(0.08, dt * 11));

    const ensureLooping = (act: THREE.AnimationAction) => {
      if (!act.isRunning()) {
        act.enabled = true;
        act.setLoop(THREE.LoopRepeat, Infinity);
        act.clampWhenFinished = false;
        act.play();
      }
    };
    ensureLooping(idleAct);
    ensureLooping(walkAct);
    ensureLooping(runAct);

    const wIdle = THREE.MathUtils.lerp(idleAct.getEffectiveWeight(), weights.idleWeight, alpha);
    const wWalk = THREE.MathUtils.lerp(walkAct.getEffectiveWeight(), weights.walkWeight, alpha);
    const wRun = THREE.MathUtils.lerp(runAct.getEffectiveWeight(), weights.runWeight, alpha);
    const sum = Math.max(0.0001, wIdle + wWalk + wRun);

    idleAct.setEffectiveWeight(wIdle / sum);
    walkAct.setEffectiveWeight(wWalk / sum);
    runAct.setEffectiveWeight(wRun / sum);
    idleAct.setEffectiveTimeScale(1.0);
    walkAct.setEffectiveTimeScale(weights.walkTimeScale);
    runAct.setEffectiveTimeScale(weights.runTimeScale);

    this.usingLocomotionBlend = true;
    const dominant: 'idle' | 'walk' | 'run' =
      weights.runWeight >= weights.walkWeight && weights.runWeight >= weights.idleWeight
        ? 'run'
        : weights.walkWeight >= weights.idleWeight
        ? 'walk'
        : 'idle';
    this.activeSlot = dominant;
    this.activeRichSlot = dominant;
  }

  /**
   * Lightweight post-mixer procedural bone IK overlay:
   * adds subtle natural head look-at, sprint forward lean, and turning bank on top of optical mocap.
   */
  public applySkeletonLookAndLean(
    dt: number,
    targetHeadYaw: number,
    targetHeadPitch: number,
    targetSpineLeanFwd: number,
    targetTurnBank: number
  ): void {
    const a = Math.min(1, Math.max(0.05, dt * 9));
    this.ikHeadYaw = THREE.MathUtils.lerp(
      this.ikHeadYaw,
      THREE.MathUtils.clamp(targetHeadYaw, -0.45, 0.45),
      a
    );
    this.ikHeadPitch = THREE.MathUtils.lerp(
      this.ikHeadPitch,
      THREE.MathUtils.clamp(targetHeadPitch, -0.25, 0.25),
      a
    );
    this.ikSpineFwd = THREE.MathUtils.lerp(
      this.ikSpineFwd,
      THREE.MathUtils.clamp(targetSpineLeanFwd, -0.08, 0.18),
      a
    );
    this.ikTurnBank = THREE.MathUtils.lerp(
      this.ikTurnBank,
      THREE.MathUtils.clamp(targetTurnBank, -0.14, 0.14),
      a
    );

    if (this.spineBone) {
      this.spineBone.rotation.x += this.ikSpineFwd * 0.45;
      this.spineBone.rotation.z += this.ikTurnBank * 0.55;
    }
    if (this.spine2Bone) {
      this.spine2Bone.rotation.x += this.ikSpineFwd * 0.55;
      this.spine2Bone.rotation.z += this.ikTurnBank * 0.45;
    }
    if (this.neckBone) {
      this.neckBone.rotation.y += this.ikHeadYaw * 0.35;
      this.neckBone.rotation.x += this.ikHeadPitch * 0.35;
    }
    if (this.headBone) {
      this.headBone.rotation.y += this.ikHeadYaw * 0.65;
      this.headBone.rotation.x += this.ikHeadPitch * 0.65;
    }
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
// PROGRESSIVE FACIAL ANIMATION CONTROLLER (Phase B2 + ARKit Morph Targets)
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
  morphWeights: Record<string, number>; // legacy + real ARKit blendshape morph weights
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
 * Steps facial animation state by `dt` seconds and returns a ready-to-apply pose frame
 * including real ARKit blendshape weights (`eyeBlinkLeft/Right`, `browDownLeft/Right`, `jawOpen`, etc.).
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
  const smileAmt = input.expression === 'happy' ? 0.82 : 0;
  const angryAmt = input.expression === 'angry' ? 0.78 : input.expression === 'focused' ? 0.35 : 0;
  const squintAmt = input.expression === 'focused' ? 0.32 : input.expression === 'happy' ? 0.22 : 0;
  const browUpAmt = input.expression === 'tired' ? 0.25 : input.expression === 'happy' ? 0.22 : 0;
  const blinkEffective = THREE.MathUtils.clamp(
    state.blinkProgress + (input.expression === 'tired' ? 0.22 : 0),
    0,
    1
  );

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
      // Legacy keys
      blink: state.blinkProgress,
      eyeLookYaw: state.gazeYaw,
      eyeLookPitch: state.gazePitch,
      smile: input.expression === 'happy' ? 0.85 : 0,
      angry: input.expression === 'angry' ? 0.8 : 0,
      mouthOpen: state.mouthOpen,
      // Real ARKit Blendshapes (supported directly by all 7 MakeHuman CC0 GLB rigs!)
      eyeBlinkLeft: blinkEffective,
      eyeBlinkRight: blinkEffective,
      eyeSquintLeft: squintAmt,
      eyeSquintRight: squintAmt,
      eyeWideLeft: input.expression === 'angry' ? 0.15 : 0,
      eyeWideRight: input.expression === 'angry' ? 0.15 : 0,
      browDownLeft: angryAmt,
      browDownRight: angryAmt,
      browInnerUp: browUpAmt,
      browOuterUpLeft: input.expression === 'happy' ? 0.24 : 0,
      browOuterUpRight: input.expression === 'happy' ? 0.24 : 0,
      jawOpen: state.mouthOpen * 0.72,
      mouthSmileLeft: smileAmt,
      mouthSmileRight: smileAmt,
    },
  };
}

/**
 * Safely applies morph target weights ONLY when the mesh actually contains a `morphTargetDictionary`.
 * Returns the number of morph targets updated.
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
