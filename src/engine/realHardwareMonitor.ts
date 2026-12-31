import type * as THREE from 'three';

export interface RealHardwareTelemetry {
  fps: number;
  fps1Low: number;
  maxSpikeMs: number;
  avgFrameMs: number;
  /** JS Main-Thread frame time: simMs + renderSubmitMs */
  cpuFrameMs: number;
  /** % of frame interval consumed by JS main thread (honestly labeled Main Thread) */
  cpuMainThreadPct: number;
  cpuCores: number | null;
  longTasks10s: number;
  /** Real WebGL2 EXT_disjoint_timer_query_webgl2 GPU time in ms, or null if unsupported */
  gpuFrameMs: number | null;
  /** GPU utilization relative to a 16.67ms (60 FPS) budget, or null if timer query unavailable */
  gpuLoadPct: number | null;
  gpuRenderer: string;
  /** Real Chromium performance.memory JS heap values, or null on browsers that hide them */
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  ramLimitGb: number | null;
  ramHeapPct: number | null;
  /** Approximate device RAM GB from navigator.deviceMemory, or null if unsupported */
  deviceRamGb: number | null;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  deviceProfile: string;
  simMs: number;
  renderSubmitMs: number;
  cachedChunks?: number;
  maxCachedChunks?: number;
}

export interface FramePacingStats {
  avgFrameMs: number;
  fps: number;
  fps1Low: number;
  maxSpikeMs: number;
}

export interface RealMemorySnapshot {
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  ramLimitGb: number | null;
  ramHeapPct: number | null;
  deviceRamGb: number | null;
}

const BYTES_PER_MB = 1024 * 1024;
const BYTES_PER_GB = 1024 * 1024 * 1024;

/**
 * Computes real FPS, average frame time, 1% low FPS (from 99th-percentile frame time),
 * and worst frame spike from real measured frame-duration samples.
 */
export function computeFramePacingStats(samples: readonly number[]): FramePacingStats {
  const valid: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (Number.isFinite(v) && v > 0) {
      valid.push(v);
    }
  }
  if (valid.length === 0) {
    return { avgFrameMs: 0, fps: 0, fps1Low: 0, maxSpikeMs: 0 };
  }
  let sum = 0;
  let maxSpike = 0;
  for (let i = 0; i < valid.length; i++) {
    sum += valid[i];
    if (valid[i] > maxSpike) maxSpike = valid[i];
  }
  const avgFrameMs = sum / valid.length;
  valid.sort((a, b) => a - b);
  const p99Idx = Math.min(valid.length - 1, Math.floor(valid.length * 0.99));
  const p99Ms = valid[p99Idx];
  return {
    avgFrameMs: Math.round(avgFrameMs * 10) / 10,
    fps: Math.round(1000 / Math.max(0.1, avgFrameMs)),
    fps1Low: Math.round(1000 / Math.max(0.1, p99Ms)),
    maxSpikeMs: Math.round(maxSpike * 10) / 10,
  };
}

/**
 * Safely reads real Chromium `performance.memory` and `navigator.deviceMemory`.
 * Never fabricates fallback numbers: returns `null` for any field hidden by the browser.
 */
export function readRealMemorySnapshot(perfObj?: unknown, navObj?: unknown): RealMemorySnapshot {
  const p = (perfObj !== undefined ? perfObj : typeof performance !== 'undefined' ? performance : null) as {
    memory?: {
      usedJSHeapSize?: number;
      totalJSHeapSize?: number;
      jsHeapSizeLimit?: number;
    };
  } | null;
  const n = (navObj !== undefined ? navObj : typeof navigator !== 'undefined' ? navigator : null) as {
    deviceMemory?: number;
  } | null;

  let ramUsedMb: number | null = null;
  let ramTotalMb: number | null = null;
  let ramLimitGb: number | null = null;
  let ramHeapPct: number | null = null;

  const mem = p?.memory;
  if (mem && typeof mem.usedJSHeapSize === 'number' && Number.isFinite(mem.usedJSHeapSize)) {
    ramUsedMb = Math.round(mem.usedJSHeapSize / BYTES_PER_MB);
    if (typeof mem.totalJSHeapSize === 'number' && Number.isFinite(mem.totalJSHeapSize)) {
      ramTotalMb = Math.round(mem.totalJSHeapSize / BYTES_PER_MB);
    }
    if (
      typeof mem.jsHeapSizeLimit === 'number' &&
      Number.isFinite(mem.jsHeapSizeLimit) &&
      mem.jsHeapSizeLimit > 0
    ) {
      ramLimitGb = Math.round((mem.jsHeapSizeLimit / BYTES_PER_GB) * 100) / 100;
      ramHeapPct = Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 1000) / 10;
    }
  }

  let deviceRamGb: number | null = null;
  if (n && typeof n.deviceMemory === 'number' && Number.isFinite(n.deviceMemory) && n.deviceMemory > 0) {
    deviceRamGb = n.deviceMemory;
  }

  return { ramUsedMb, ramTotalMb, ramLimitGb, ramHeapPct, deviceRamGb };
}

interface DisjointTimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export class RealHardwareMonitor {
  private readonly frameRing = new Float32Array(120);
  private readonly sortScratch: number[] = [];
  private ringIdx = 0;
  private ringCount = 0;

  private lastSimMs = 0;
  private lastRenderSubmitMs = 0;
  private gpuFrameMs: number | null = null;

  private gl: WebGL2RenderingContext | null = null;
  private timerExt: DisjointTimerExt | null = null;
  private readonly pendingQueries: WebGLQuery[] = [];
  private activeQuery: WebGLQuery | null = null;
  private readonly maxPendingQueries = 2;
  private gpuQueryFrameCounter = 0;
  private readonly gpuQueryStride = 12;
  private readonly gpuPollStride = 4;

  private longTaskTimes: number[] = [];
  private longTaskObserver: PerformanceObserver | null = null;
  private isSuspended = false;

  constructor(renderer?: THREE.WebGLRenderer | null, isSoftwareGl = false) {
    if (renderer && !isSoftwareGl) {
      this.rebindContext(renderer);
    }
    this.attachLongTaskObserver();
  }

  private attachLongTaskObserver(): void {
    if (this.longTaskObserver || typeof PerformanceObserver === 'undefined') return;
    try {
      const supported = PerformanceObserver.supportedEntryTypes ?? [];
      if (supported.includes('longtask')) {
        this.longTaskObserver = new PerformanceObserver((list) => {
          const now = performance.now();
          const entries = list.getEntries();
          for (let i = 0; i < entries.length; i++) {
            this.longTaskTimes.push(now);
          }
        });
        this.longTaskObserver.observe({ entryTypes: ['longtask'] });
      }
    } catch {
      this.longTaskObserver = null;
    }
  }

  private detachLongTaskObserver(): void {
    if (!this.longTaskObserver) return;
    try {
      this.longTaskObserver.disconnect();
    } catch {
      // ignore
    }
    this.longTaskObserver = null;
  }

  private deleteAllGpuQueries(): void {
    const gl = this.gl;
    if (!gl) {
      this.activeQuery = null;
      this.pendingQueries.length = 0;
      return;
    }
    if (this.activeQuery) {
      if (this.timerExt) {
        try {
          gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
        } catch {
          // ignore
        }
      }
      try {
        gl.deleteQuery(this.activeQuery);
      } catch {
        // ignore
      }
      this.activeQuery = null;
    }
    while (this.pendingQueries.length > 0) {
      const q = this.pendingQueries.pop();
      if (q) {
        try {
          gl.deleteQuery(q);
        } catch {
          // ignore
        }
      }
    }
  }

  public rebindContext(renderer: THREE.WebGLRenderer): void {
    this.deleteAllGpuQueries();
    this.gl = null;
    this.timerExt = null;
    try {
      const ctx = renderer.getContext();
      if (renderer.capabilities?.isWebGL2 && ctx) {
        const gl2 = ctx as WebGL2RenderingContext;
        const ext = gl2.getExtension('EXT_disjoint_timer_query_webgl2') as DisjointTimerExt | null;
        if (ext && typeof gl2.createQuery === 'function') {
          this.gl = gl2;
          this.timerExt = ext;
        }
      }
    } catch {
      this.gl = null;
      this.timerExt = null;
    }
  }

  public suspendForBackground(): void {
    this.isSuspended = true;
    this.deleteAllGpuQueries();
    this.detachLongTaskObserver();
  }

  public resumeFromBackground(): void {
    this.isSuspended = false;
    this.gpuQueryFrameCounter = 0;
    this.resetTiming();
    this.attachLongTaskObserver();
  }

  public getPendingQueryCount(): number {
    return this.pendingQueries.length + (this.activeQuery ? 1 : 0);
  }

  public pollGpuQueries(): void {
    const gl = this.gl;
    const ext = this.timerExt;
    if (!gl || !ext || this.pendingQueries.length === 0) return;

    while (this.pendingQueries.length > 0) {
      const q = this.pendingQueries[0];
      const available = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE);
      if (!available) break;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      gl.deleteQuery(q);
      this.pendingQueries.shift();
      if (!disjoint && Number.isFinite(ns) && ns > 0) {
        const ms = ns / 1_000_000;
        this.gpuFrameMs = this.gpuFrameMs === null ? ms : this.gpuFrameMs * 0.8 + ms * 0.2;
      }
    }
  }

  public beginGpuFrame(): void {
    if (this.isSuspended) return;
    this.gpuQueryFrameCounter = (this.gpuQueryFrameCounter + 1) | 0;
    if (this.gpuQueryFrameCounter % this.gpuPollStride === 0) {
      this.pollGpuQueries();
    }
    if (this.gpuQueryFrameCounter % this.gpuQueryStride !== 0) return;
    const gl = this.gl;
    const ext = this.timerExt;
    if (!gl || !ext || this.activeQuery) return;
    if (this.pendingQueries.length >= this.maxPendingQueries) return;
    try {
      const q = gl.createQuery();
      if (!q) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      this.activeQuery = q;
    } catch {
      this.activeQuery = null;
    }
  }

  public endGpuFrame(): void {
    const gl = this.gl;
    const ext = this.timerExt;
    if (!gl || !ext || !this.activeQuery) return;
    try {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      this.pendingQueries.push(this.activeQuery);
    } catch {
      try {
        gl.deleteQuery(this.activeQuery);
      } catch {
        // ignore cleanup error
      }
    }
    this.activeQuery = null;
  }

  public resetTiming(): void {
    this.ringIdx = 0;
    this.ringCount = 0;
    this.frameRing.fill(0);
    this.gpuFrameMs = null;
    this.longTaskTimes.length = 0;
  }

  public recordFrame(rawFrameMs: number, simMs: number, renderSubmitMs: number): void {
    // Skip start-menu/tab-hidden pause gaps (>4.5s) while still measuring slow software_gl frames
    if (Number.isFinite(rawFrameMs) && rawFrameMs > 0 && rawFrameMs <= 4500) {
      this.frameRing[this.ringIdx] = rawFrameMs;
      this.ringIdx = (this.ringIdx + 1) % this.frameRing.length;
      if (this.ringCount < this.frameRing.length) this.ringCount++;
    }
    this.lastSimMs = Math.max(0, Number.isFinite(simMs) ? simMs : 0);
    this.lastRenderSubmitMs = Math.max(0, Number.isFinite(renderSubmitMs) ? renderSubmitMs : 0);
  }

  public buildSnapshot(
    renderer: THREE.WebGLRenderer,
    deviceProfile: string,
    gpuRenderer: string,
    cacheInfo?: { cachedChunks: number; maxCachedChunks: number }
  ): RealHardwareTelemetry {
    this.sortScratch.length = this.ringCount;
    for (let i = 0; i < this.ringCount; i++) {
      this.sortScratch[i] = this.frameRing[i];
    }
    const pacing = computeFramePacingStats(this.sortScratch);
    const mem = readRealMemorySnapshot();

    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const cutoff = now - 10_000;
    let writeIdx = 0;
    for (let i = 0; i < this.longTaskTimes.length; i++) {
      if (this.longTaskTimes[i] >= cutoff) {
        this.longTaskTimes[writeIdx++] = this.longTaskTimes[i];
      }
    }
    this.longTaskTimes.length = writeIdx;

    const cpuFrameMs = Math.round((this.lastSimMs + this.lastRenderSubmitMs) * 10) / 10;
    const cpuMainThreadPct =
      pacing.avgFrameMs > 0
        ? Math.round(Math.min(100, (cpuFrameMs / Math.max(1, pacing.avgFrameMs)) * 100) * 10) / 10
        : 0;

    const cpuCores =
      typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null;

    const gpuMsOut = this.gpuFrameMs !== null ? Math.round(this.gpuFrameMs * 10) / 10 : null;
    const gpuLoadPct =
      gpuMsOut !== null ? Math.round(Math.min(100, (gpuMsOut / 16.6667) * 100) * 10) / 10 : null;

    return {
      fps: pacing.fps,
      fps1Low: pacing.fps1Low,
      maxSpikeMs: pacing.maxSpikeMs,
      avgFrameMs: pacing.avgFrameMs,
      cpuFrameMs,
      cpuMainThreadPct,
      cpuCores,
      longTasks10s: this.longTaskTimes.length,
      gpuFrameMs: gpuMsOut,
      gpuLoadPct,
      gpuRenderer: gpuRenderer && gpuRenderer.trim().length > 0 ? gpuRenderer.trim() : 'Browser Hidden',
      ramUsedMb: mem.ramUsedMb,
      ramTotalMb: mem.ramTotalMb,
      ramLimitGb: mem.ramLimitGb,
      ramHeapPct: mem.ramHeapPct,
      deviceRamGb: mem.deviceRamGb,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs?.length ?? 0,
      dpr: Math.round(renderer.getPixelRatio() * 100) / 100,
      deviceProfile,
      simMs: Math.round(this.lastSimMs * 10) / 10,
      renderSubmitMs: Math.round(this.lastRenderSubmitMs * 10) / 10,
      cachedChunks: cacheInfo?.cachedChunks,
      maxCachedChunks: cacheInfo?.maxCachedChunks,
    };
  }

  public dispose(): void {
    this.isSuspended = true;
    this.detachLongTaskObserver();
    this.deleteAllGpuQueries();
    this.gl = null;
    this.timerExt = null;
  }
}
