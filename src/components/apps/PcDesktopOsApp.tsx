import React, { useEffect, useMemo, useState } from 'react';
import {
  computePcPowerScore,
  computePcVisualTier,
  DEFAULT_PC_RIG,
  PC_PART_CATALOG,
  PcPartKey,
} from '../../data/pcAndShops';
import {
  createInitialPcThermalState,
  derivePcHardwareSpecs,
  PcFanProfile,
  PcThermalState,
  PcWorkloadMode,
  simulatePcThermalStep,
} from '../../engine/pcThermals';
import { LiveActivityKind } from '../../systems/lifeSimulation';
import { GameState } from '../../types/game';
import type { Phase4Tab } from '../Phase4HubModal';

export type DesktopAppId = 'steam' | 'hwmonitor' | 'obs' | 'parts_store';

interface SteamGameDef {
  id: string;
  title: string;
  genreTh: string;
  vramReqGb: number;
  stressRelief: number;
  energyCost: number;
  workload: PcWorkloadMode;
  targetFpsFactor: number;
}

const STEAM_GAMES: readonly SteamGameDef[] = [
  {
    id: 'gtb_5',
    title: 'Grand Theft Bangkok V (FiveM RP)',
    genreTh: 'Open-World RP · 4K Ray Tracing',
    vramReqGb: 12,
    stressRelief: 16,
    energyCost: 10,
    workload: 'gaming_4k',
    targetFpsFactor: 0.92,
  },
  {
    id: 'cyber_touge',
    title: 'Assetto Corsa: Touge Drift Apex',
    genreTh: 'Racing Sim · Custom Shaders',
    vramReqGb: 8,
    stressRelief: 14,
    energyCost: 8,
    workload: 'gaming_4k',
    targetFpsFactor: 1.15,
  },
  {
    id: 'valorant_sea',
    title: 'VALORANT SEA Ranked (Immortal Lobby)',
    genreTh: 'Competitive FPS · 240Hz Ready',
    vramReqGb: 4,
    stressRelief: 10,
    energyCost: 9,
    workload: 'streaming_obs',
    targetFpsFactor: 1.65,
  },
  {
    id: 'blender_ai',
    title: 'Unreal Engine 5.5 + AI Local Render',
    genreTh: '3D Workstation · Path Tracing',
    vramReqGb: 24,
    stressRelief: 8,
    energyCost: 12,
    workload: 'ai_compute',
    targetFpsFactor: 0.62,
  },
];

interface PcDesktopOsAppProps {
  state: GameState;
  onClose: () => void;
  onUpgradePcPart: (partKey: PcPartKey) => void;
  onLaunchLiveActivity: (kind: LiveActivityKind) => void;
  onPlayPcGame: (gameTitle: string, stressRelief: number, energyCost: number, estimatedFps: number) => void;
  onOpenPhase4: (tab: Phase4Tab) => void;
}

export const PcDesktopOsApp: React.FC<PcDesktopOsAppProps> = ({
  state,
  onClose,
  onUpgradePcPart,
  onLaunchLiveActivity,
  onPlayPcGame,
  onOpenPhase4,
}) => {
  const pcRig = useMemo(() => ({ ...DEFAULT_PC_RIG, ...(state.pcRig ?? {}) }), [state.pcRig]);
  const specs = useMemo(() => derivePcHardwareSpecs(pcRig), [pcRig]);
  const powerScore = useMemo(() => computePcPowerScore(pcRig), [pcRig]);
  const visualTier = useMemo(() => computePcVisualTier(pcRig), [pcRig]);

  const [activeApp, setActiveApp] = useState<DesktopAppId>('steam');
  const [selectedGameId, setSelectedGameId] = useState<string>(STEAM_GAMES[0].id);
  const [workload, setWorkload] = useState<PcWorkloadMode>('idle');
  const [fanProfile, setFanProfile] = useState<PcFanProfile>('balanced');
  const [overclocked, setOverclocked] = useState<boolean>(false);
  const [obsEncoder, setObsEncoder] = useState<'nvenc' | 'x264'>('nvenc');
  const [thermal, setThermal] = useState<PcThermalState>(() => createInitialPcThermalState(pcRig));
  const [tempHistory, setTempHistory] = useState<Array<{ cpu: number; gpu: number }>>(() =>
    Array.from({ length: 18 }, () => ({ cpu: 38, gpu: 36 }))
  );

  // Real-time 1 Hz hardware thermal & power tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setThermal((prev) => {
        const next = simulatePcThermalStep(prev, pcRig, workload, fanProfile, overclocked, 1.0, 28);
        setTempHistory((hist) => [...hist.slice(-23), { cpu: next.cpuTempC, gpu: next.gpuTempC }]);
        return next;
      });
    }, 850);
    return () => window.clearInterval(id);
  }, [pcRig, workload, fanProfile, overclocked]);

  const selectedGame = STEAM_GAMES.find((g) => g.id === selectedGameId) ?? STEAM_GAMES[0];
  const gameEstFps = Math.max(
    18,
    Math.round(
      thermal.estimatedFps *
        selectedGame.targetFpsFactor *
        (specs.gpuVramGb < selectedGame.vramReqGb ? 0.68 : 1.0)
    )
  );

  const handleLaunchGame = () => {
    setWorkload(selectedGame.workload);
    const immediate = simulatePcThermalStep(
      thermal,
      pcRig,
      selectedGame.workload,
      fanProfile,
      overclocked,
      1.8,
      28
    );
    setThermal(immediate);
    onPlayPcGame(selectedGame.title, selectedGame.stressRelief, selectedGame.energyCost, gameEstFps);
  };

  // Build clean SVG polyline points for CPU & GPU thermal telemetry chart
  const chartW = 360;
  const chartH = 92;
  const toPoint = (tempC: number, idx: number, total: number) => {
    const x = total <= 1 ? 0 : (idx / (total - 1)) * chartW;
    const clamped = Math.max(25, Math.min(105, tempC));
    const y = chartH - ((clamped - 25) / 80) * (chartH - 12) - 6;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const cpuLinePts = tempHistory.map((p, i) => toPoint(p.cpu, i, tempHistory.length)).join(' ');
  const gpuLinePts = tempHistory.map((p, i) => toPoint(p.gpu, i, tempHistory.length)).join(' ');

  const timeStr = `${String(state.hour).padStart(2, '0')}:${String(state.minute).padStart(2, '0')}`;

  return (
    <div
      data-testid="pc-desktop-os"
      className="fixed inset-0 z-55 bg-[#060911]/95 flex items-center justify-center p-2 sm:p-5 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Monitor Frame */}
      <div className="w-full max-w-6xl h-[92vh] rounded-2xl bg-[#0b101b] border-2 border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
        {/* Window Chrome Header */}
        <div className="h-11 px-4 bg-[#101726] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-bold text-slate-100 whitespace-nowrap">
              BangkokOS Workstation
            </span>
            <span className="text-xs text-slate-400 font-mono tabular-nums truncate">
              Tier {visualTier}/3 · {specs.cpuCores}C · {specs.gpuVramGb}GB VRAM · {specs.monitorResLabel} {specs.monitorHz}Hz
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-mono tabular-nums text-emerald-400">
              เงินสด ฿{state.cashThb.toLocaleString('th-TH')}
            </span>
            <button
              type="button"
              data-testid="pc-os-btn-close"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              ปิดหน้าจอคอม
            </button>
          </div>
        </div>

        {/* Desktop Workspace Split: App Sidebar + Main Window */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Desktop App Launcher Sidebar */}
          <aside className="md:w-56 bg-[#0d1320] border-b md:border-b-0 md:border-r border-white/10 p-3 flex md:flex-col gap-1.5 overflow-x-auto shrink-0">
            {(
              [
                { id: 'steam', label: 'Steam Library', sub: 'เล่นเกม & ทดสอบ FPS', icon: '🎮' },
                { id: 'hwmonitor', label: 'HWMonitor', sub: 'อุณหภูมิ CPU/GPU & OC', icon: '🌡️' },
                { id: 'obs', label: 'OBS Studio', sub: 'ไลฟ์สด & ถ่าย Vlog', icon: '📡' },
                { id: 'parts_store', label: 'JIB PC Store', sub: 'อัปเกรด 10 ชิ้นส่วน', icon: '🛒' },
              ] as const
            ).map((item) => {
              const active = activeApp === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`pc-os-nav-${item.id}`}
                  onClick={() => setActiveApp(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors whitespace-nowrap md:whitespace-normal shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border border-sky-400/50 text-white'
                      : 'bg-white/[0.03] hover:bg-white/[0.07] border border-transparent text-slate-300'
                  }`}
                >
                  <span className="text-lg shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    <div className="hidden md:block text-[10px] text-slate-400 truncate">{item.sub}</div>
                  </div>
                </button>
              );
            })}

            <div className="hidden md:block my-2 border-t border-white/10" />

            <button
              type="button"
              data-testid="pc-os-open-trading"
              onClick={() => {
                onClose();
                onOpenPhase4('trading');
              }}
              className="hidden md:flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-left cursor-pointer"
            >
              <span className="text-lg">📈</span>
              <div>
                <div className="text-xs font-bold">SET × Crypto Desk</div>
                <div className="text-[10px] text-emerald-300/70">เปิดจอเทรดเต็มรูปแบบ</div>
              </div>
            </button>

            {/* Quick Thermal Summary Card in Sidebar */}
            <div className="hidden md:block mt-auto p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-400">CPU Temp</span>
                <span className={thermal.cpuTempC >= 90 ? 'text-rose-400 font-bold' : 'text-sky-300 font-bold'}>
                  {thermal.cpuTempC.toFixed(1)}°C
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">GPU Temp</span>
                <span className={thermal.gpuTempC >= 84 ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
                  {thermal.gpuTempC.toFixed(1)}°C
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">System Draw</span>
                <span className={thermal.isPsuWarning ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                  {thermal.totalWatts}W / {specs.psuCapacityW}W
                </span>
              </div>
            </div>
          </aside>

          {/* Active Window Content */}
          <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Warning Banner if Thermal Throttling or PSU Overload */}
            {(thermal.isThermalThrottling || thermal.isPsuWarning) && (
              <div
                data-testid="pc-thermal-warning"
                className="p-3 rounded-xl bg-rose-950/60 border border-rose-400/50 text-rose-100 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  {thermal.isThermalThrottling
                    ? `⚠️ Thermal Throttling (-${thermal.throttlePenaltyPct}% Clock)! CPU/GPU ร้อนจัด (${thermal.cpuTempC.toFixed(0)}°C / ${thermal.gpuTempC.toFixed(0)}°C) — แนะนำเร่งพัดลมหรืออัปเกรดชุดน้ำ Cooling`
                    : `⚡ PSU Load สูง ${thermal.psuLoadPct}% (${thermal.totalWatts}W/${specs.psuCapacityW}W) — ควรอัปเกรด Power Supply`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveApp('parts_store')}
                  className="px-3 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  ไปหน้าร้านอัปเกรด
                </button>
              </div>
            )}

            {/* 1. STEAM LIBRARY */}
            {activeApp === 'steam' && (
              <div className="space-y-4" data-testid="pc-os-view-steam">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">Steam Game Library</h2>
                    <p className="text-xs text-slate-400">
                      เลือกเกมที่ติดตั้งไว้เพื่อเล่นผ่อนคลาย หรือทดสอบภาระการ์ดจอและอุณหภูมิเครื่องแบบเรียลไทม์
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs text-slate-300">
                    <div>
                      GPU: <strong className="text-cyan-300">{PC_PART_CATALOG[1].tiers[pcRig.gpu]?.nameTh}</strong>
                    </div>
                    <div>
                      จอภาพ: {specs.monitorResLabel} @ {specs.monitorHz}Hz
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Left list of installed games */}
                  <div className="lg:col-span-5 space-y-2">
                    {STEAM_GAMES.map((g) => {
                      const active = g.id === selectedGame.id;
                      const vramOk = specs.gpuVramGb >= g.vramReqGb;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          data-testid={`steam-game-${g.id}`}
                          onClick={() => setSelectedGameId(g.id)}
                          className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-sky-500/15 border-sky-400/60 text-white'
                              : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold truncate">{g.title}</span>
                            <span
                              className={`text-[10px] font-mono shrink-0 ${
                                vramOk ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {g.vramReqGb}GB VRAM
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{g.genreTh}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right selected game launch panel */}
                  <div className="lg:col-span-7 p-4 rounded-xl bg-[#101829] border border-white/10 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-white">{selectedGame.title}</h3>
                          <p className="text-xs text-slate-400">{selectedGame.genreTh}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-[10px] text-slate-400">คาดการณ์เฟรมเรต</div>
                          <div className="text-2xl font-bold text-emerald-400">{gameEstFps} FPS</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                        <div className="p-2.5 rounded-lg bg-black/35 border border-white/5">
                          <div className="text-[10px] text-slate-400">คลายเครียด</div>
                          <div className="text-emerald-300 font-bold">-{selectedGame.stressRelief}%</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-black/35 border border-white/5">
                          <div className="text-[10px] text-slate-400">ใช้พลังงาน</div>
                          <div className="text-amber-300 font-bold">-{selectedGame.energyCost}%</div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-black/35 border border-white/5">
                          <div className="text-[10px] text-slate-400">VRAM ต้องการ</div>
                          <div className={specs.gpuVramGb >= selectedGame.vramReqGb ? 'text-cyan-300 font-bold' : 'text-rose-300 font-bold'}>
                            {specs.gpuVramGb}/{selectedGame.vramReqGb} GB
                          </div>
                        </div>
                      </div>

                      {specs.gpuVramGb < selectedGame.vramReqGb && (
                        <div className="text-xs text-amber-300">
                          VRAM ของการ์ดจอยังต่ำกว่าสเปกแนะนำ เฟรมเรตอาจดรอป 32% ในฉากหนัก
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        data-testid="steam-btn-play"
                        onClick={handleLaunchGame}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06110d] font-bold text-xs whitespace-nowrap cursor-pointer"
                      >
                        ▶ เล่นเกมนี้ ({gameEstFps} FPS)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkload('idle');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        ปิดเกม (Idle)
                      </button>
                      <button
                        type="button"
                        onClick={() => onLaunchLiveActivity('stream')}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer ml-auto"
                      >
                        🔴 ไลฟ์สตรีมเกมนี้
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. HWMONITOR & THERMAL OVERCLOCK */}
            {activeApp === 'hwmonitor' && (
              <div className="space-y-4" data-testid="pc-os-view-hwmonitor">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">HWMonitor · Thermals, Voltage & Fan Curve</h2>
                    <p className="text-xs text-slate-400">
                      จำลองความร้อนจริงตามซิงค์/ชุดน้ำ Cooling ที่ติดตั้ง และภาระโหลดของ CPU/GPU
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="pc-oc-toggle"
                      onClick={() => setOverclocked((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                        overclocked
                          ? 'bg-amber-500 text-[#090d16]'
                          : 'bg-white/10 text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      {overclocked ? '⚡ Overclock: ON (+9% Clock)' : '⚡ Overclock: OFF'}
                    </button>
                  </div>
                </div>

                {/* Live Sensor Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                    <div className="text-[11px] text-slate-400">CPU Package</div>
                    <div className={`text-xl font-bold ${thermal.cpuTempC >= 90 ? 'text-rose-400' : 'text-sky-300'}`}>
                      {thermal.cpuTempC.toFixed(1)}°C
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {thermal.cpuClockGhz.toFixed(2)} GHz · Load {thermal.cpuLoadPct}%
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                    <div className="text-[11px] text-slate-400">GPU Core</div>
                    <div className={`text-xl font-bold ${thermal.gpuTempC >= 84 ? 'text-rose-400' : 'text-emerald-300'}`}>
                      {thermal.gpuTempC.toFixed(1)}°C
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {thermal.gpuClockMhz} MHz · Load {thermal.gpuLoadPct}%
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                    <div className="text-[11px] text-slate-400">VRM & Cooling Fans</div>
                    <div className="text-xl font-bold text-amber-300">{thermal.fanRpm} RPM</div>
                    <div className="text-[10px] text-slate-400">
                      VRM {thermal.vrmTempC.toFixed(0)}°C · Cooler {specs.coolingCapacityW}W
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                    <div className="text-[11px] text-slate-400">System Power Draw</div>
                    <div className={`text-xl font-bold ${thermal.isPsuWarning ? 'text-rose-400' : 'text-white'}`}>
                      {thermal.totalWatts} W
                    </div>
                    <div className="text-[10px] text-slate-400">
                      PSU {specs.psuCapacityW}W ({thermal.psuLoadPct}%)
                    </div>
                  </div>
                </div>

                {/* Thermal History Line Chart + Workload / Fan Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 p-4 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">กราฟอุณหภูมิย้อนหลัง (°C)</span>
                      <div className="flex items-center gap-3 text-[11px] font-mono">
                        <span className="text-sky-300">— CPU</span>
                        <span className="text-emerald-300">— GPU</span>
                        <span className="text-rose-400">--- 90°C Throttle</span>
                      </div>
                    </div>
                    <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-28 bg-black/35 rounded-lg border border-white/5">
                      <line
                        x1="0"
                        y1={chartH - ((90 - 25) / 80) * (chartH - 12) - 6}
                        x2={chartW}
                        y2={chartH - ((90 - 25) / 80) * (chartH - 12) - 6}
                        stroke="#fb7185"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                      <polyline fill="none" stroke="#38bdf8" strokeWidth="2.2" points={cpuLinePts} />
                      <polyline fill="none" stroke="#34d399" strokeWidth="2.2" points={gpuLinePts} />
                    </svg>
                  </div>

                  <div className="lg:col-span-5 p-4 rounded-xl bg-[#101829] border border-white/10 space-y-3">
                    <div>
                      <div className="text-xs font-bold text-slate-200 mb-1.5">โหลดทดสอบเครื่อง (Stress Workload)</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['idle', 'Idle พักเครื่อง'],
                            ['gaming_4k', '4K Gaming'],
                            ['streaming_obs', 'OBS Stream'],
                            ['ai_compute', '100% Stress'],
                          ] as const
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            data-testid={`pc-workload-${mode}`}
                            onClick={() => setWorkload(mode)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              workload === mode ? 'bg-sky-500 text-[#090d16] font-bold' : 'bg-white/10 text-slate-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold text-slate-200 mb-1.5">รอบพัดลม & ปั๊มน้ำ (Fan Curve)</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ['silent', 'เงียบ'],
                            ['balanced', 'สมดุล'],
                            ['turbo', 'Turbo 100%'],
                          ] as const
                        ).map(([prof, label]) => (
                          <button
                            key={prof}
                            type="button"
                            data-testid={`pc-fan-${prof}`}
                            onClick={() => setFanProfile(prof)}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              fanProfile === prof ? 'bg-emerald-400 text-[#090d16] font-bold' : 'bg-white/10 text-slate-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. OBS STUDIO & CREATOR */}
            {activeApp === 'obs' && (
              <div className="space-y-4" data-testid="pc-os-view-obs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">OBS Studio · Broadcast & Vlog Deck</h2>
                    <p className="text-xs text-slate-400">
                      ผู้ติดตามช่อง {pcRig.followers.toLocaleString('th-TH')} คน · ไลฟ์แล้ว {pcRig.totalStreams} ครั้ง · Vlog {pcRig.totalVlogs} คลิป
                    </p>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-cyan-300">
                    Rig Score {powerScore} · Studio Tier {visualTier}/3
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#101829] border border-white/10 space-y-3">
                    <div className="text-xs font-bold text-slate-200">สัญญาณกล้อง ไมโครโฟน & Encoder</div>
                    <div className="space-y-1.5 text-xs text-slate-300">
                      <div>📸 กล้อง: {PC_PART_CATALOG[7].tiers[pcRig.camera]?.nameTh}</div>
                      <div>🎙️ ไมค์: {PC_PART_CATALOG[8].tiers[pcRig.mic]?.nameTh}</div>
                      <div>🪑 ห้องสตรีม: {PC_PART_CATALOG[9].tiers[pcRig.chairDesk]?.nameTh}</div>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <span className="text-xs text-slate-400">Encoder:</span>
                      <button
                        type="button"
                        onClick={() => setObsEncoder('nvenc')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          obsEncoder === 'nvenc' ? 'bg-emerald-400 text-[#090d16]' : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        NVENC (GPU)
                      </button>
                      <button
                        type="button"
                        onClick={() => setObsEncoder('x264')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          obsEncoder === 'x264' ? 'bg-sky-400 text-[#090d16]' : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        x264 (CPU)
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#101829] border border-white/10 flex flex-col justify-between gap-3">
                    <div className="text-xs text-slate-300 leading-relaxed">
                      เลือกเริ่มไลฟ์สดหรือถ่ายตัดต่อ Vlog ด้วยฮาร์ดแวร์ชุดปัจจุบัน ยิ่งอัปเกรดกล้อง ไมค์ การ์ดจอ และระบบระบายความร้อน ยอดโดเนทและผู้ติดตามจะโตเร็วขึ้นมาก
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        data-testid="pc-os-start-stream"
                        onClick={() => onLaunchLiveActivity('stream')}
                        className="py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                      >
                        🔴 เริ่มไลฟ์สด (OBS)
                      </button>
                      <button
                        type="button"
                        data-testid="pc-os-start-vlog"
                        onClick={() => onLaunchLiveActivity('vlog')}
                        className="py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090d16] font-bold text-xs cursor-pointer"
                      >
                        🎬 ตัดต่อ & ปล่อย Vlog
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. JIB PC HARDWARE STORE */}
            {activeApp === 'parts_store' && (
              <div className="space-y-3" data-testid="pc-os-view-store">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">JIB × Advice Online · PC Hardware Store</h2>
                    <p className="text-xs text-slate-400">
                      อัปเกรดครบ 10 ชิ้นส่วน — ส่งผลจริงต่อ FPS, กำลังไฟ PSU, อุณหภูมิ CPU/GPU และจำนวนจอในบ้าน 3D
                    </p>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-emerald-400 font-bold">
                    เงินสดพร้อมจ่าย ฿{state.cashThb.toLocaleString('th-TH')}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {PC_PART_CATALOG.map((part) => {
                    const lv = pcRig[part.key] ?? 0;
                    const curTier = part.tiers[lv];
                    const nextTier = lv < 4 ? part.tiers[lv + 1] : null;
                    return (
                      <div
                        key={part.key}
                        className="p-3 rounded-xl bg-[#101829] border border-white/10 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {part.icon} {part.labelTh} · Lv.{lv}/4
                          </div>
                          <div className="text-[11px] text-cyan-300 truncate">{curTier.nameTh}</div>
                          {nextTier && (
                            <div className="text-[10px] text-slate-400 truncate">ถัดไป: {nextTier.nameTh}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid={`pc-os-upgrade-${part.key}`}
                          disabled={!nextTier}
                          onClick={() => onUpgradePcPart(part.key)}
                          className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white disabled:bg-emerald-500/20 disabled:text-emerald-300 text-xs font-bold font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {nextTier ? `฿${nextTier.priceThb.toLocaleString('th-TH')}` : 'MAX ✓'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </main>
        </div>

        {/* Bottom Desktop Taskbar */}
        <div className="h-10 px-4 bg-[#080c15] border-t border-white/10 flex items-center justify-between gap-4 text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
          <div className="flex items-center gap-3 truncate">
            <span className="text-slate-200 font-semibold">
              {workload === 'idle' ? 'Idle' : workload === 'gaming_4k' ? 'Gaming 4K' : workload === 'streaming_obs' ? 'OBS Live' : '100% Load'}
            </span>
            <span aria-hidden="true">·</span>
            <span>CPU {thermal.cpuTempC.toFixed(0)}°C ({thermal.cpuClockGhz}GHz)</span>
            <span aria-hidden="true">·</span>
            <span>GPU {thermal.gpuTempC.toFixed(0)}°C ({thermal.gpuClockMhz}MHz)</span>
            <span aria-hidden="true">·</span>
            <span>{thermal.fanRpm} RPM</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span>{specs.ramGb}GB DDR</span>
            <span className="text-slate-200 font-semibold">{timeStr}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
