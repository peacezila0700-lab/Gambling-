export type CutsceneSequenceKind = 'city_intro' | 'police_bust' | 'luxury_reveal';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface CutsceneKeyframe {
  /** Normalized progress in [0, 1]. */
  t: number;
  /** Offset from anchor in local anchor frame (right, up, forward). */
  posOffset: Vec3Like;
  /** Look-at offset from anchor in local anchor frame (right, up, forward). */
  lookOffset: Vec3Like;
  fov: number;
}

export interface CutsceneAnchor {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface CutsceneSample {
  pos: Vec3Like;
  look: Vec3Like;
  fov: number;
  progress: number;
  kind: CutsceneSequenceKind;
}

export interface CutsceneLifecycleCallbacks {
  onStart?: (kind: CutsceneSequenceKind) => void;
  onComplete?: (kind: CutsceneSequenceKind, cancelled: boolean) => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function buildKeyframes(kind: CutsceneSequenceKind): CutsceneKeyframe[] {
  switch (kind) {
    case 'city_intro':
      return [
        { t: 0.0, posOffset: { x: 18, y: 15, z: 24 }, lookOffset: { x: 0, y: 2.2, z: -4 }, fov: 50 },
        { t: 0.35, posOffset: { x: 9.5, y: 6.8, z: 14 }, lookOffset: { x: 0, y: 1.4, z: 0 }, fov: 54 },
        { t: 0.72, posOffset: { x: -5.2, y: 3.1, z: 9.5 }, lookOffset: { x: 0, y: 1.2, z: 2.5 }, fov: 57 },
        { t: 1.0, posOffset: { x: 0, y: 2.4, z: -7.1 }, lookOffset: { x: 0, y: 1.1, z: 3.8 }, fov: 58 },
      ];
    case 'police_bust':
      return [
        { t: 0.0, posOffset: { x: -4.8, y: 2.6, z: 5.5 }, lookOffset: { x: 0, y: 1.2, z: 0 }, fov: 52 },
        { t: 0.45, posOffset: { x: 5.6, y: 3.4, z: 4.8 }, lookOffset: { x: 0, y: 1.1, z: 0 }, fov: 48 },
        { t: 0.85, posOffset: { x: 2.2, y: 5.8, z: -6.5 }, lookOffset: { x: 0, y: 1.0, z: 0 }, fov: 54 },
        { t: 1.0, posOffset: { x: 0, y: 2.5, z: -7.0 }, lookOffset: { x: 0, y: 1.1, z: 3.2 }, fov: 58 },
      ];
    case 'luxury_reveal':
    default:
      return [
        { t: 0.0, posOffset: { x: -5.4, y: 1.45, z: 4.6 }, lookOffset: { x: 0, y: 0.85, z: 0.3 }, fov: 44 },
        { t: 0.34, posOffset: { x: 0.4, y: 1.35, z: 6.2 }, lookOffset: { x: 0, y: 0.85, z: 0 }, fov: 46 },
        { t: 0.68, posOffset: { x: 5.6, y: 2.05, z: 3.4 }, lookOffset: { x: 0, y: 0.9, z: -0.2 }, fov: 50 },
        { t: 1.0, posOffset: { x: 0, y: 2.35, z: -7.0 }, lookOffset: { x: 0, y: 1.05, z: 3.8 }, fov: 58 },
      ];
  }
}

/**
 * Pure deterministic camera cutscene sequence controller.
 * Interpolates multi-keyframe spline/eased camera paths in anchor-relative space,
 * supports clean start/update/completion callbacks, and safely cancels on user input.
 */
export class CutsceneSequenceController {
  private active = false;
  private kind: CutsceneSequenceKind = 'city_intro';
  private elapsedSec = 0;
  private durationSec = 4.2;
  private anchor: CutsceneAnchor = { x: 0, y: 0, z: 0, heading: 0 };
  private keyframes: CutsceneKeyframe[] = [];
  private callbacks: CutsceneLifecycleCallbacks = {};

  public isActive(): boolean {
    return this.active;
  }

  public getKind(): CutsceneSequenceKind | null {
    return this.active ? this.kind : null;
  }

  public getProgress(): number {
    if (!this.active || this.durationSec <= 0) return 0;
    return Math.max(0, Math.min(1, this.elapsedSec / this.durationSec));
  }

  public start(
    kind: CutsceneSequenceKind,
    anchor: CutsceneAnchor,
    durationSec?: number,
    callbacks: CutsceneLifecycleCallbacks = {}
  ): void {
    // Cancel any existing cutscene cleanly before starting the new sequence
    if (this.active) {
      this.cancel();
    }
    const defaultDuration = kind === 'city_intro' ? 4.8 : kind === 'police_bust' ? 3.4 : 4.2;
    this.active = true;
    this.kind = kind;
    this.elapsedSec = 0;
    this.durationSec = Math.max(0.8, Math.min(15, durationSec ?? defaultDuration));
    this.anchor = { ...anchor };
    this.keyframes = buildKeyframes(kind);
    this.callbacks = callbacks;
    this.callbacks.onStart?.(kind);
  }

  public updateAnchor(anchor: CutsceneAnchor): void {
    this.anchor = { ...anchor };
  }

  public cancel(): boolean {
    if (!this.active) return false;
    const prevKind = this.kind;
    const cb = this.callbacks;
    this.active = false;
    this.elapsedSec = 0;
    this.callbacks = {};
    cb.onComplete?.(prevKind, true);
    return true;
  }

  public step(dt: number): CutsceneSample | null {
    if (!this.active || this.keyframes.length < 2) return null;

    this.elapsedSec += Math.max(0, Math.min(dt, 0.1));
    const rawProgress = Math.min(1, this.elapsedSec / this.durationSec);

    // Find segment containing rawProgress
    let segIdx = 0;
    for (let i = 0; i < this.keyframes.length - 1; i++) {
      if (rawProgress >= this.keyframes[i].t && rawProgress <= this.keyframes[i + 1].t) {
        segIdx = i;
        break;
      }
      if (rawProgress > this.keyframes[i + 1].t) {
        segIdx = i;
      }
    }

    const kf0 = this.keyframes[segIdx];
    const kf1 = this.keyframes[Math.min(this.keyframes.length - 1, segIdx + 1)];
    const segSpan = Math.max(0.0001, kf1.t - kf0.t);
    const localT = easeInOutCubic(Math.max(0, Math.min(1, (rawProgress - kf0.t) / segSpan)));

    const localPosX = lerp(kf0.posOffset.x, kf1.posOffset.x, localT);
    const localPosY = lerp(kf0.posOffset.y, kf1.posOffset.y, localT);
    const localPosZ = lerp(kf0.posOffset.z, kf1.posOffset.z, localT);

    const localLookX = lerp(kf0.lookOffset.x, kf1.lookOffset.x, localT);
    const localLookY = lerp(kf0.lookOffset.y, kf1.lookOffset.y, localT);
    const localLookZ = lerp(kf0.lookOffset.z, kf1.lookOffset.z, localT);

    const fov = lerp(kf0.fov, kf1.fov, localT);

    // Transform anchor-local (right, up, forward) into world coordinates
    const fwdX = Math.sin(this.anchor.heading);
    const fwdZ = Math.cos(this.anchor.heading);
    const rightX = Math.cos(this.anchor.heading);
    const rightZ = -Math.sin(this.anchor.heading);

    const sample: CutsceneSample = {
      pos: {
        x: this.anchor.x + rightX * localPosX + fwdX * localPosZ,
        y: Math.max(this.anchor.y + 0.65, this.anchor.y + localPosY),
        z: this.anchor.z + rightZ * localPosX + fwdZ * localPosZ,
      },
      look: {
        x: this.anchor.x + rightX * localLookX + fwdX * localLookZ,
        y: this.anchor.y + localLookY,
        z: this.anchor.z + rightZ * localLookX + fwdZ * localLookZ,
      },
      fov,
      progress: rawProgress,
      kind: this.kind,
    };

    if (rawProgress >= 1) {
      const doneKind = this.kind;
      const cb = this.callbacks;
      this.active = false;
      this.callbacks = {};
      cb.onComplete?.(doneKind, false);
    }

    return sample;
  }
}
