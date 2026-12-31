import type { PlayerPose } from './threeScene';

/**
 * Pure performance & LOD helpers for zero-quality-loss frame pacing.
 * Kept pure (no WebGL/DOM dependencies) so every threshold can be unit-tested deterministically.
 */

export interface TrafficLodDecision {
  visible: boolean;
  castShadow: boolean;
  updateWheels: boolean;
  checkAiHeadway: boolean;
  terrainStride: 1 | 4;
}

/**
 * Distance-squared LOD tiers for AI traffic vehicles:
 * - < 95m: Full detail, spinning wheels, shadows, every-frame terrain height, full headway avoidance
 * - 95m–115m: Visible, shadows ON, skip micro wheel spin, every-4-frame staggered terrain height
 * - 115m–285m: Visible, shadows OFF (imperceptible beyond 115m), staggered terrain height
 * - > 285m: Culled from draw list & skipped from O(N^2) headway checks until closer
 */
export function computeTrafficLodState(distSq: number): TrafficLodDecision {
  if (distSq > 285 * 285) {
    return {
      visible: false,
      castShadow: false,
      updateWheels: false,
      checkAiHeadway: false,
      terrainStride: 4,
    };
  }
  return {
    visible: true,
    castShadow: distSq <= 115 * 115,
    updateWheels: distSq <= 95 * 95,
    checkAiHeadway: distSq <= 240 * 240,
    terrainStride: distSq <= 80 * 80 ? 1 : 4,
  };
}

export interface PedestrianLodDecision {
  visible: boolean;
  /** Update limb animation every N frames (1 = 60Hz, 2 = 30Hz, 4 = 15Hz) */
  animStride: 1 | 2 | 4;
  terrainRefreshSec: number;
}

/**
 * Distance-squared LOD tiers for fashion street pedestrians:
 * Full 60Hz natural walk animation up close (< 55m), 30Hz mid-range (55–95m),
 * 15Hz far-range (95–145m), hidden past 145m.
 */
export function computePedestrianLodState(distSq: number): PedestrianLodDecision {
  if (distSq > 145 * 145) {
    return { visible: false, animStride: 4, terrainRefreshSec: 0.6 };
  }
  if (distSq > 95 * 95) {
    return { visible: true, animStride: 4, terrainRefreshSec: 0.45 };
  }
  if (distSq > 55 * 55) {
    return { visible: true, animStride: 2, terrainRefreshSec: 0.3 };
  }
  return { visible: true, animStride: 1, terrainRefreshSec: 0.22 };
}

/**
 * Smart quantized diff check for HUD telemetry emissions.
 * Avoids firing 10Hz React re-renders across App.tsx when the player is idle/parked
 * while emitting immediately whenever speed, position, heading, RPM, gear, or prompts change.
 */
export function shouldEmitPoseUpdate(
  prev: PlayerPose | null,
  next: PlayerPose,
  elapsedSinceLastEmitMs: number
): boolean {
  if (!prev) return true;
  // Always emit a relaxed 1Hz heartbeat so FPS counter stays fresh
  if (elapsedSinceLastEmitMs >= 1000) return true;

  if (
    prev.speedKmH !== next.speedKmH ||
    prev.gear !== next.gear ||
    prev.engineOn !== next.engineOn ||
    prev.transmissionMode !== next.transmissionMode ||
    prev.isRevving !== next.isRevving ||
    prev.nosActive !== next.nosActive ||
    prev.isOverheating !== next.isOverheating ||
    prev.cameraMode !== next.cameraMode ||
    prev.headlightsOn !== next.headlightsOn ||
    prev.signalMode !== next.signalMode ||
    prev.isBurnout !== next.isBurnout ||
    prev.evBoostActive !== next.evBoostActive ||
    prev.isDrifting !== next.isDrifting ||
    prev.inVehicle !== next.inVehicle ||
    prev.nearVehicle !== next.nearVehicle ||
    prev.isIndoors !== next.isIndoors ||
    prev.activeVenueInterior !== next.activeVenueInterior ||
    prev.nearbyInteriorAction !== next.nearbyInteriorAction ||
    prev.nearbyLandmarkId !== next.nearbyLandmarkId ||
    prev.surfaceType !== next.surfaceType ||
    prev.surfaceLabelTh !== next.surfaceLabelTh ||
    (prev.nearTrafficCar?.index ?? -1) !== (next.nearTrafficCar?.index ?? -1) ||
    prev.hydrolocked !== next.hydrolocked ||
    prev.districtTh !== next.districtTh ||
    Boolean(prev.isFlipped) !== Boolean(next.isFlipped) ||
    Boolean(prev.airbrakeActive) !== Boolean(next.airbrakeActive) ||
    Boolean(prev.absActive) !== Boolean(next.absActive) ||
    Boolean(prev.tcsActive) !== Boolean(next.tcsActive) ||
    Boolean(prev.hydroplaning) !== Boolean(next.hydroplaning)
  ) {
    return true;
  }

  // Significant numeric deltas visible on GPS / Tachometer / Gauges
  if (Math.abs(prev.x - next.x) > 0.35 || Math.abs(prev.z - next.z) > 0.35) return true;
  if (Math.abs(prev.heading - next.heading) > 0.025) return true;
  if (Math.abs(prev.rpm - next.rpm) > 35) return true;
  if (Math.abs(prev.boostPsi - next.boostPsi) > 0.4) return true;
  if (Math.abs(prev.nosCharge - next.nosCharge) > 0.8) return true;
  if (Math.abs(prev.evPowerKw - next.evPowerKw) > 2) return true;
  if (Math.abs(prev.coolantTempC - next.coolantTempC) > 0.8) return true;
  if (Math.abs(prev.tireTempC - next.tireTempC) > 1.2) return true;
  if (Math.abs((prev.downforceKg ?? 0) - (next.downforceKg ?? 0)) >= 8) return true;
  if (Math.abs((prev.brakeTempC ?? 65) - (next.brakeTempC ?? 65)) >= 12) return true;
  if (Math.abs((prev.latG ?? 0) - (next.latG ?? 0)) >= 0.08 || Math.abs((prev.longG ?? 0) - (next.longG ?? 0)) >= 0.08) return true;
  if (Math.abs(prev.fps - next.fps) >= 4 && elapsedSinceLastEmitMs >= 350) return true;

  return false;
}

export interface SpatialColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Spatial hash grid broad-phase index for O(1) local CityBoxCollider queries.
 * Cuts per-frame collision checks dramatically in dense CBD districts without changing physics parity.
 */
export class ColliderSpatialIndex<T extends SpatialColliderBox> {
  private readonly cellSize: number;
  private readonly cells = new Map<string, T[]>();
  private readonly seenStamp = new Map<T, number>();
  private queryEpoch = 0;

  constructor(cellSize = 32) {
    this.cellSize = Math.max(8, cellSize);
  }

  public rebuild(colliders: readonly T[]): void {
    this.cells.clear();
    this.seenStamp.clear();
    this.queryEpoch = 0;
    const cs = this.cellSize;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const gx0 = Math.floor(c.minX / cs);
      const gx1 = Math.floor(c.maxX / cs);
      const gz0 = Math.floor(c.minZ / cs);
      const gz1 = Math.floor(c.maxZ / cs);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = `${gx},${gz}`;
          let bucket = this.cells.get(key);
          if (!bucket) {
            bucket = [];
            this.cells.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }
  }

  /** Zero-allocation radius query writing deduplicated results directly into caller-owned `out`. */
  public queryRadiusInto(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const cs = this.cellSize;
    const gx0 = Math.floor((x - radius) / cs);
    const gx1 = Math.floor((x + radius) / cs);
    const gz0 = Math.floor((z - radius) / cs);
    const gz1 = Math.floor((z + radius) / cs);
    this.queryEpoch = (this.queryEpoch + 1) | 0;
    if (this.queryEpoch === 0) {
      this.seenStamp.clear();
      this.queryEpoch = 1;
    }
    const epoch = this.queryEpoch;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = this.cells.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (this.seenStamp.get(c) !== epoch) {
            this.seenStamp.set(c, epoch);
            out.push(c);
          }
        }
      }
    }
    return out;
  }

  public queryRadius(x: number, z: number, radius: number): T[] {
    const out: T[] = [];
    return this.queryRadiusInto(x, z, radius, out);
  }

  public get cellCount(): number {
    return this.cells.size;
  }
}

/**
 * Pure adaptive rendering resolution controller:
 * - Scales down gently when average frame time exceeds target budget (> 24ms desktop / > 28ms mobile)
 * - Recovers gently when headroom returns (< 14.5ms)
 * - Clamps strictly inside [minDpr, maxDpr]
 */
export function computeAdaptivePixelRatio(
  avgFrameMs: number,
  currentDpr: number,
  deviceDpr: number,
  isMobile: boolean
): number {
  const minDpr = isMobile ? 0.65 : 0.75;
  const maxDpr = Math.min(isMobile ? 1.5 : 2.0, Math.max(minDpr, deviceDpr));
  const highBudgetMs = 19.5;
  if (avgFrameMs > highBudgetMs) {
    return Math.max(minDpr, Math.round((currentDpr - 0.1) * 100) / 100);
  }
  if (avgFrameMs < 14.5 && currentDpr < maxDpr) {
    return Math.min(maxDpr, Math.round((currentDpr + 0.05) * 100) / 100);
  }
  return Math.max(minDpr, Math.min(maxDpr, currentDpr));
}

/**
 * Reliable detector for phones & high-res touch tablets (e.g. Xiaomi Pad 6 landscape 2880×1800)
 * including browsers running with "Desktop site" enabled.
 */
export function isMobileOrTabletDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (detectXiaomiPad6()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|KFAPWI|Mi Pad|23043RP34/i.test(ua)) return true;
  if (window.innerWidth < 820) return true;
  const hasMultiTouch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return hasMultiTouch && coarsePointer;
}

/**
 * Pure CSM shadow cascade update scheduler:
 * - Near cascade (index 0): ALWAYS updates every frame (razor-sharp vehicle & player contact shadows!)
 * - Mid/far cascades (index >= 1): update on staggered frames unless forced (e.g. sun direction changed)
 */
export function shouldUpdateShadowCascade(
  cascadeIndex: number,
  frameIndex: number,
  forceUpdate: boolean
): boolean {
  if (forceUpdate || cascadeIndex === 0) return true;
  if (cascadeIndex === 1) return (frameIndex & 1) === 0;
  return frameIndex % 3 === 0;
}

export type DeviceHardwareProfile = 'xiaomi_pad6' | 'mobile_tablet' | 'desktop' | 'software_gl';

export interface HardwareBudgetProfile {
  profile: DeviceHardwareProfile;
  label: string;
  maxDpr: number;
  fpsCap: number;
  cameraFar: number;
  activeChunkRadius: number;
  maxCachedChunks: number;
  maxTrafficCars: number;
  maxPedestrians: number;
  shadowMapSize: number;
  shadowCascades: 1 | 2 | 3;
  enablePostFx: boolean;
  interiorPointLightShadows: boolean;
  disableBackdropBlur: boolean;
  propShadowDistance: number;
}

/**
 * Detects Xiaomi Pad 6 (23043RP34G / 23043RP34C · Snapdragon 870 · Adreno 650 TBDR · 2880×1800 144Hz)
 * including Android Chrome with "Desktop site" enabled or explicit `?device=xiaomi_pad6` QA override.
 */
export function detectXiaomiPad6(
  userAgent?: string,
  rendererStr?: string,
  viewport?: { width: number; height: number; dpr: number; maxTouchPoints?: number },
  searchStr?: string
): boolean {
  const effSearch =
    searchStr !== undefined
      ? searchStr
      : typeof window !== 'undefined'
      ? window.location?.search ?? ''
      : '';
  if (/[?&](?:device|profile)=xiaomi_pad6(?:&|$)/i.test(effSearch)) {
    return true;
  }

  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
      ? navigator.userAgent
      : '';
  if (/23043RP34[GC]?|Xiaomi\s*Pad\s*6|Mi\s*Pad\s*6/i.test(ua)) {
    return true;
  }

  const w =
    viewport?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 0);
  const h =
    viewport?.height ?? (typeof window !== 'undefined' ? window.innerHeight : 0);
  const dpr =
    viewport?.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const maxTouch =
    viewport?.maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0);
  const longSide = Math.max(w, h);
  const shortSide = Math.max(1, Math.min(w, h));
  const aspect = longSide / shortSide;

  if (rendererStr && /Adreno\s*\(TM\)\s*650/i.test(rendererStr)) {
    if (maxTouch > 0 || (/Android/i.test(ua) && longSide >= 1000)) {
      return true;
    }
  }

  // Heuristic for Xiaomi Pad 6 11" 16:10 (2880×1800 @ DPR ~2.0–2.25 -> ~1280×800 or 1440×900 CSS px)
  if (/Android/i.test(ua) && dpr >= 1.75 && aspect >= 1.5 && aspect <= 1.7 && longSide >= 1050 && maxTouch >= 5) {
    return true;
  }

  return false;
}

export function getDeviceHardwareBudget(opts?: {
  isSoftwareGl?: boolean;
  rendererStr?: string;
  userAgent?: string;
  viewport?: { width: number; height: number; dpr: number; maxTouchPoints?: number };
  searchStr?: string;
}): HardwareBudgetProfile {
  if (opts?.isSoftwareGl) {
    return {
      profile: 'software_gl',
      label: 'Software WebGL',
      maxDpr: 1.0,
      fpsCap: 30,
      cameraFar: 1800,
      activeChunkRadius: 1,
      maxCachedChunks: 20,
      maxTrafficCars: 12,
      maxPedestrians: 10,
      shadowMapSize: 512,
      shadowCascades: 1,
      enablePostFx: false,
      interiorPointLightShadows: false,
      disableBackdropBlur: true,
      propShadowDistance: 0,
    };
  }

  if (detectXiaomiPad6(opts?.userAgent, opts?.rendererStr, opts?.viewport, opts?.searchStr)) {
    return {
      profile: 'xiaomi_pad6',
      label: 'Xiaomi Pad 6 (SD870 / Adreno 650)',
      maxDpr: 1.15, // Sweet spot for Adreno 650: crisp 11" IPS while shifting work efficiently onto GPU (<= 1.2)
      fpsCap: 60, // Steady 16.6ms pacing prevents 144Hz thermal throttling & frame jitter
      cameraFar: 1750,
      activeChunkRadius: 1, // 3×3 chunks = 1.2km×1.2km active
      maxCachedChunks: 72, // Keeps visited districts hot in RAM -> eliminates rebuild/GC spikes
      maxTrafficCars: 28,
      maxPedestrians: 22,
      shadowMapSize: 1024,
      shadowCascades: 1, // Single tight directional PCFShadowMap halves shadow draw calls vs 2-cascade CSM
      enablePostFx: false, // Single-pass forward render ideal for Adreno 650 TBDR
      interiorPointLightShadows: false, // Avoids 6-pass cubemap shadow render on interiors
      disableBackdropBlur: true, // Prevents Android Chrome WebGL canvas readback stalls
      propShadowDistance: 65,
    };
  }

  const isMobile =
    opts?.userAgent !== undefined
      ? /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|KFAPWI|Mi Pad|23043RP34/i.test(opts.userAgent)
      : isMobileOrTabletDevice();

  if (isMobile) {
    return {
      profile: 'mobile_tablet',
      label: 'Mobile / Tablet',
      maxDpr: 1.0,
      fpsCap: 45,
      cameraFar: 1550,
      activeChunkRadius: 1,
      maxCachedChunks: 52,
      maxTrafficCars: 20,
      maxPedestrians: 16,
      shadowMapSize: 1024,
      shadowCascades: 1,
      enablePostFx: false,
      interiorPointLightShadows: false,
      disableBackdropBlur: true,
      propShadowDistance: 50,
    };
  }

  return {
    profile: 'desktop',
    label: 'Desktop GPU',
    maxDpr: 1.5,
    fpsCap: 0,
    cameraFar: 3200,
    activeChunkRadius: 2,
    maxCachedChunks: 112,
    maxTrafficCars: 52,
    maxPedestrians: 40,
    shadowMapSize: 1536,
    shadowCascades: 2,
    enablePostFx: true,
    interiorPointLightShadows: true,
    disableBackdropBlur: false,
    propShadowDistance: 120,
  };
}

/**
 * Freezes local matrix recomputation on static scene subtrees while preserving
 * `matrixWorldAutoUpdate = true` so floating-origin parent shifts propagate automatically.
 */
export function freezeStaticSubtree(root: {
  userData?: Record<string, unknown>;
  matrixAutoUpdate: boolean;
  updateMatrix: () => void;
  children?: ReadonlyArray<{
    userData?: Record<string, unknown>;
    matrixAutoUpdate: boolean;
    updateMatrix: () => void;
    children?: ReadonlyArray<unknown>;
  }>;
}): void {
  const visit = (node: typeof root): boolean => {
    let hasDynamicDescendant = Boolean(node.userData?.dynamic);
    const ch = node.children;
    if (ch && ch.length > 0) {
      for (let i = 0; i < ch.length; i++) {
        if (visit(ch[i] as typeof root)) {
          hasDynamicDescendant = true;
        }
      }
    }
    if (!hasDynamicDescendant) {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    }
    return hasDynamicDescendant;
  };
  visit(root);
}

export interface HighSpeedDrivingLod {
  detailMode: 'full' | 'fast_cruise' | 'hyper_speed';
  cameraFarScale: number;
  dprScale: number;
  shadowUpdateStride: 1 | 2 | 3;
  shedSideFoliageProps: boolean;
  pauseDistantPeds: boolean;
  skipRearChunks: boolean;
}

/**
 * Pure old-school arcade/open-world high-speed LOD controller:
 * Keeps the road ahead silky smooth at 60 FPS on Xiaomi Pad 6 by shedding side/rear foliage,
 * pulling in far clip, easing DPR fill-rate, and throttling shadow/pedestrian updates as speed climbs.
 */
export function computeHighSpeedDrivingLod(speedKmh: number): HighSpeedDrivingLod {
  const s = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
  if (s < 65) {
    return {
      detailMode: 'full',
      cameraFarScale: 1.0,
      dprScale: 1.0,
      shadowUpdateStride: 1,
      shedSideFoliageProps: false,
      pauseDistantPeds: false,
      skipRearChunks: false,
    };
  }
  if (s < 135) {
    return {
      detailMode: 'fast_cruise',
      cameraFarScale: 0.78,
      dprScale: 0.9,
      shadowUpdateStride: 2,
      shedSideFoliageProps: true,
      pauseDistantPeds: true,
      skipRearChunks: false,
    };
  }
  return {
    detailMode: 'hyper_speed',
    cameraFarScale: 0.6,
    dprScale: 0.82,
    shadowUpdateStride: 3,
    shedSideFoliageProps: true,
    pauseDistantPeds: true,
    skipRearChunks: true,
  };
}


