import React, { useEffect, useState } from 'react';
import type { RealHardwareTelemetry } from '../engine/realHardwareMonitor';

function shortenGpuName(raw: string): string {
  if (!raw || raw === 'Browser Hidden') return 'Browser Hidden';
  const cleaned = raw
    .replace(/^ANGLE\s*\(/i, '')
    .replace(/\)$/i, '')
    .replace(/Direct3D\d+\s*vs_\d+_\d+\s*ps_\d+_\d+,\s*/i, '')
    .replace(/OpenGL\s*ES\s*[\d.]+/i, '')
    .trim();
  return cleaned.length > 32 ? `${cleaned.slice(0, 30)}…` : cleaned;
}

interface PerfTelemetryOverlayProps {
  hasExtraTopRow?: boolean;
}

const PerfTelemetryOverlayInner: React.FC<PerfTelemetryOverlayProps> = ({ hasExtraTopRow = false }) => {
  const [data, setData] = useState<RealHardwareTelemetry | null>(null);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    const read = () => {
      const snap = (window as unknown as { __bkkTelemetry?: RealHardwareTelemetry }).__bkkTelemetry;
      if (snap) setData(snap);
    };
    let id: number | null = null;
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const start = () => {
      if (id !== null || document.hidden) return;
      read();
      id = window.setInterval(read, 500);
    };
    const onVisChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        stop();
      } else {
        start();
      }
    };
    start();
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  if (!data) return null;

  const fpsColor =
    data.fps >= 50 ? 'text-emerald-400' : data.fps >= 32 ? 'text-amber-300' : 'text-rose-400';

  const ramGbUsed = data.ramUsedMb !== null ? (data.ramUsedMb / 1024).toFixed(2) : null;
  const trisK =
    data.triangles >= 1000 ? `${(data.triangles / 1000).toFixed(1)}k` : String(data.triangles);
  const topOffsetClass = hasExtraTopRow ? 'top-[88px] sm:top-[56px]' : 'top-[52px] sm:top-[56px]';

  return (
    <div
      data-testid="perf-telemetry-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed ${topOffsetClass} left-2.5 sm:left-3.5 z-30 pointer-events-auto select-none bg-[#070b12]/88 border border-white/15 rounded-xl px-2.5 py-1.5 text-[10px] leading-tight text-slate-200 shadow-lg font-mono-num min-w-[308px] max-w-[380px]`}
    >
      {/* Compact Header Row — Always Visible */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className={`font-black text-[11px] ${fpsColor}`}>{data.fps} FPS</span>
          <span className="text-slate-400">1%:{data.fps1Low}</span>
          <span className="text-slate-400">Spike:{data.maxSpikeMs}ms</span>
        </div>
        <button
          type="button"
          data-testid="perf-telemetry-toggle"
          onClick={() => setExpanded((v) => !v)}
          className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
          title={expanded ? 'ย่อแถบวัดสเปก' : 'ขยายแถบวัดสเปก'}
        >
          {expanded ? '−' : '+'}
        </button>
      </div>

      {/* Quick % Badges */}
      {!expanded && (
        <div className="flex items-center gap-1.5 mt-1 text-[9px] whitespace-nowrap">
          <span className="px-1 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
            CPU {data.cpuMainThreadPct.toFixed(0)}%
          </span>
          <span className="px-1 py-0.5 rounded bg-violet-500/15 text-violet-300">
            RAM {data.ramHeapPct !== null ? `${data.ramHeapPct.toFixed(0)}%` : 'N/A'}
          </span>
          <span className="px-1 py-0.5 rounded bg-amber-500/15 text-amber-300">
            GPU {data.gpuLoadPct !== null ? `${data.gpuLoadPct.toFixed(0)}%` : 'N/A'}
          </span>
        </div>
      )}

      {/* Expanded Honest Hardware Breakdown */}
      {expanded && (
        <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1 text-[9.5px]">
          {/* CPU (JS Main Thread) */}
          <div className="flex items-center justify-between gap-2 whitespace-nowrap">
            <span className="text-cyan-300 font-bold shrink-0">CPU (Main)</span>
            <span className="text-right text-slate-100">
              {data.cpuMainThreadPct.toFixed(1)}% ({data.cpuFrameMs.toFixed(1)}ms)
              <span className="text-slate-400">
                {data.cpuCores !== null ? ` · ${data.cpuCores}c` : ''} · Jank:{data.longTasks10s}
              </span>
            </span>
          </div>

          {/* RAM (JS Heap) */}
          <div className="flex items-center justify-between gap-2 whitespace-nowrap">
            <span className="text-violet-300 font-bold shrink-0">RAM (Heap)</span>
            <span className="text-right text-slate-100">
              {data.ramUsedMb !== null ? (
                <>
                  {data.ramUsedMb} MB
                  {ramGbUsed !== null && data.ramLimitGb !== null
                    ? ` (${ramGbUsed}/${data.ramLimitGb}G · ${data.ramHeapPct?.toFixed(1) ?? '0'}%)`
                    : ''}
                  {data.deviceRamGb !== null && (
                    <span className="text-slate-400"> · {data.deviceRamGb}G</span>
                  )}
                </>
              ) : (
                <span className="text-slate-400">
                  N/A{data.deviceRamGb !== null ? ` · ${data.deviceRamGb} GB` : ''}
                </span>
              )}
            </span>
          </div>

          {/* GPU */}
          <div className="flex items-center justify-between gap-2 whitespace-nowrap">
            <span className="text-amber-300 font-bold shrink-0">GPU</span>
            <span className="text-right text-slate-100 truncate">
              {data.gpuLoadPct !== null && data.gpuFrameMs !== null
                ? `${data.gpuLoadPct.toFixed(1)}% (${data.gpuFrameMs.toFixed(1)}ms)`
                : 'Timer N/A'}
              <span className="text-slate-400"> · {shortenGpuName(data.gpuRenderer)}</span>
            </span>
          </div>

          {/* Render Load */}
          <div className="pt-0.5 space-y-0.5 text-[9px] text-slate-400">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span>
                DC:{data.drawCalls} · Tris:{trisK} · Tex:{data.textures}
              </span>
              <span>DPR:{data.dpr}</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span>
                {typeof data.cachedChunks === 'number' && typeof data.maxCachedChunks === 'number'
                  ? `Cache:${data.cachedChunks}/${data.maxCachedChunks}`
                  : ''}
              </span>
              <span>{data.deviceProfile}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const PerfTelemetryOverlay = React.memo(PerfTelemetryOverlayInner);
