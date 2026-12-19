import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { AiAppProject, GameState } from '../../types/game';
import type { Phase4Tab } from '../Phase4HubModal';
import { AI_PROJECT_STARTUP_COST, computePcRigPowerScore, LAND_PARCELS } from '../../systems/deepLifeSystems';
import { computePcOsProfile } from '../../systems/deviceOsEngine';
import { DesktopWindowState, PcDesktopWindow } from './PcDesktopWindow';

export type DesktopAppId = 'obs' | 'parts_store' | 'hwmonitor' | 'steam' | 'browser' | 'files' | 'terminal' | 'settings';
type BrowserSiteId = 'devforge' | 'realestate' | 'darknet' | 'portal';
type DesktopWallpaperId = 'bangkok_dusk' | 'miami_horizon' | 'studio_obsidian' | 'cyber_emerald';
type ObsSceneId = 'gaming' | 'chatting' | 'trading';
type ExplorerFolderId = 'tax_docs' | 'ai_projects' | 'obs_media' | 'downloads' | 'trash';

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

const DESKTOP_WALLPAPERS: readonly {
  id: DesktopWallpaperId;
  labelTh: string;
  bgClass: string;
  swatchClass: string;
}[] = [
  {
    id: 'bangkok_dusk',
    labelTh: 'กรุงเทพฯ ค่ำคืน',
    bgClass: 'bg-[radial-gradient(ellipse_at_top_right,#1e3a5f_0%,#0c1324_52%,#060911_100%)]',
    swatchClass: 'from-sky-500 via-indigo-700 to-slate-950',
  },
  {
    id: 'miami_horizon',
    labelTh: 'ไมอามี ซันเซต',
    bgClass: 'bg-[radial-gradient(ellipse_at_top_left,#4c1d4b_0%,#19132c_52%,#080912_100%)]',
    swatchClass: 'from-amber-400 via-rose-500 to-purple-900',
  },
  {
    id: 'studio_obsidian',
    labelTh: 'สตูดิโอ มินิมอล',
    bgClass: 'bg-[linear-gradient(145deg,#181f2e_0%,#0c1018_58%,#06080d_100%)]',
    swatchClass: 'from-slate-600 via-slate-800 to-black',
  },
  {
    id: 'cyber_emerald',
    labelTh: 'มรกต ฟินเทค',
    bgClass: 'bg-[radial-gradient(ellipse_at_bottom_right,#0f3d35_0%,#09161b_54%,#05090e_100%)]',
    swatchClass: 'from-emerald-400 via-teal-700 to-slate-950',
  },
];

const APP_META: Record<
  DesktopAppId,
  {
    title: string;
    shortLabel: string;
    subTh: string;
    icon: string;
    ramMb: number;
    defaultRect: { x: number; y: number; width: number; height: number };
  }
> = {
  obs: {
    title: 'OBS Studio 31 · Broadcast & Vlog Deck',
    shortLabel: 'OBS Studio',
    subTh: 'ไลฟ์สด & ตัดต่อ Vlog',
    icon: '📡',
    ramMb: 1480,
    defaultRect: { x: 148, y: 24, width: 790, height: 520 },
  },
  parts_store: {
    title: 'JIB × Advice Online · PC Hardware Store',
    shortLabel: 'JIB Store',
    subTh: 'อัปเกรด 10 ชิ้นส่วน',
    icon: '🛒',
    ramMb: 640,
    defaultRect: { x: 190, y: 42, width: 780, height: 520 },
  },
  hwmonitor: {
    title: 'HWMonitor · Task Manager & 3DMark',
    shortLabel: 'TaskMgr & OC',
    subTh: 'อุณหภูมิ · RAM · Benchmark',
    icon: '🌡️',
    ramMb: 420,
    defaultRect: { x: 232, y: 58, width: 780, height: 520 },
  },
  steam: {
    title: 'Steam Library · Game Launcher',
    shortLabel: 'Steam',
    subTh: 'เล่นเกม & ทดสอบ FPS',
    icon: '🎮',
    ramMb: 1850,
    defaultRect: { x: 164, y: 34, width: 760, height: 500 },
  },
  browser: {
    title: 'SiamNet Browser · AI · ที่ดิน · Darknet',
    shortLabel: 'SiamNet',
    subTh: 'DevForge · โฉนด · ตลาดมืด',
    icon: '🌐',
    ramMb: 1320,
    defaultRect: { x: 204, y: 48, width: 800, height: 530 },
  },
  files: {
    title: 'File Explorer · C:\\Users\\Bangkok',
    shortLabel: 'Explorer',
    subTh: 'โฉนด · เอกสารภาษี · SSD',
    icon: '📁',
    ramMb: 290,
    defaultRect: { x: 244, y: 66, width: 760, height: 495 },
  },
  terminal: {
    title: 'SiamTerm v2.4 · PowerShell / Bash',
    shortLabel: 'Terminal',
    subTh: 'คำสั่งระบบ · พอร์ต · ภาษี',
    icon: '⌨️',
    ramMb: 180,
    defaultRect: { x: 215, y: 54, width: 740, height: 470 },
  },
  settings: {
    title: 'BangkokOS Settings · จอภาพ & ฮาร์ดแวร์',
    shortLabel: 'ตั้งค่า OS',
    subTh: 'วอลเปเปอร์ & สเปกเครื่อง',
    icon: '⚙️',
    ramMb: 240,
    defaultRect: { x: 266, y: 74, width: 700, height: 470 },
  },
};

const ALL_APP_IDS: readonly DesktopAppId[] = [
  'obs',
  'parts_store',
  'hwmonitor',
  'steam',
  'browser',
  'files',
  'terminal',
  'settings',
];

const OBS_SCENES: Record<
  ObsSceneId,
  {
    labelTh: string;
    overlayTag: string;
    chatLines: readonly { user: string; msg: string; color: string }[];
  }
> = {
  gaming: {
    labelTh: '🎮 เกมมิ่ง 4K',
    overlayTag: 'SCENE 1 · GRAND THEFT BANGKOK RP',
    chatLines: [
      { user: 'NongNon_99', msg: 'ภาพโคตรชัด ลื่นมากพี่!', color: 'text-cyan-300' },
      { user: 'DriftKingBKK', msg: 'สเปกคอมนี้กี่บาทครับเนี่ย', color: 'text-emerald-300' },
      { user: 'PloyVIP', msg: 'โดเนทค่ากาแฟให้แล้วนะ สู้ๆ!', color: 'text-amber-300' },
    ],
  },
  chatting: {
    labelTh: '🎙️ คุยแชท / Vlog',
    overlayTag: 'SCENE 2 · JUST CHATTING STUDIO',
    chatLines: [
      { user: 'Tonkla_Dev', msg: 'ไมค์เสียงหล่อจัด เหมือนพอดแคสต์', color: 'text-sky-300' },
      { user: 'MimiThonglor', msg: 'รีวิวบ้าน 3D หลังใหม่หน่อยค่ะ', color: 'text-pink-300' },
      { user: 'BossSukhumvit', msg: 'รอคลิป Vlog ใหม่คืนนี้เลย', color: 'text-amber-300' },
    ],
  },
  trading: {
    labelTh: '📈 เทรดสดตลาด',
    overlayTag: 'SCENE 3 · SET × CRYPTO LIVE DESK',
    chatLines: [
      { user: 'QuantSiam', msg: 'กราฟ BTC ทะลุแนวต้านแล้ว!', color: 'text-emerald-300' },
      { user: 'PimInvestor', msg: 'ขอตามพอร์ตหุ้นไทยด้วยคนครับ', color: 'text-cyan-300' },
      { user: 'WhaleBKK', msg: 'จัด Long 100x โชว์หน่อยพี่', color: 'text-rose-300' },
    ],
  },
};

interface PcDesktopOsAppProps {
  state: GameState;
  onClose: () => void;
  onUpgradePcPart: (partKey: PcPartKey) => void;
  onLaunchLiveActivity: (kind: LiveActivityKind) => void;
  onPlayPcGame: (gameTitle: string, stressRelief: number, energyCost: number, estimatedFps: number) => void;
  onOpenPhase4: (tab: Phase4Tab) => void;
  onCreateAiProject?: (nameTh: string, kind: AiAppProject['kind']) => void;
  onTrainAiProject?: (projectId: string) => void;
  onBuyHotwireKit?: () => void;
  onLaunderCash?: (amountThb: number, channel: 'sme_front' | 'crypto_mixer') => void;
  onBuyLandParcel?: (parcelDefId: string) => void;
  onSellLandParcel?: (parcelId: string) => void;
}

function buildInitialWindows(): Record<DesktopAppId, DesktopWindowState> {
  const map = {} as Record<DesktopAppId, DesktopWindowState>;
  ALL_APP_IDS.forEach((id, idx) => {
    const rect = APP_META[id].defaultRect;
    map[id] = {
      id,
      isOpen: id === 'obs',
      isMinimized: false,
      isMaximized: false,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      zIndex: id === 'obs' ? 20 : 10 + idx,
    };
  });
  return map;
}

export const PcDesktopOsApp: React.FC<PcDesktopOsAppProps> = ({
  state,
  onClose,
  onUpgradePcPart,
  onLaunchLiveActivity,
  onPlayPcGame,
  onOpenPhase4,
  onCreateAiProject,
  onTrainAiProject,
  onBuyHotwireKit,
  onLaunderCash,
  onBuyLandParcel,
  onSellLandParcel,
}) => {
  const pcRig = useMemo(() => ({ ...DEFAULT_PC_RIG, ...(state.pcRig ?? {}) }), [state.pcRig]);
  const specs = useMemo(() => derivePcHardwareSpecs(pcRig), [pcRig]);
  const powerScore = useMemo(() => computePcPowerScore(pcRig), [pcRig]);
  const visualTier = useMemo(() => computePcVisualTier(pcRig), [pcRig]);

  const desktopBoundsRef = useRef<HTMLDivElement | null>(null);
  const [windows, setWindows] = useState<Record<DesktopAppId, DesktopWindowState>>(buildInitialWindows);
  const [focusedApp, setFocusedApp] = useState<DesktopAppId | null>('obs');
  const [zCounter, setZCounter] = useState<number>(25);
  const [startMenuOpen, setStartMenuOpen] = useState<boolean>(false);
  const [wallpaperId, setWallpaperId] = useState<DesktopWallpaperId>(() => {
    try {
      const saved = window.localStorage.getItem('bkk_pc_wallpaper') as DesktopWallpaperId | null;
      if (saved && DESKTOP_WALLPAPERS.some((w) => w.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'bangkok_dusk';
  });

  const handleSelectWallpaper = (id: DesktopWallpaperId) => {
    setWallpaperId(id);
    try {
      window.localStorage.setItem('bkk_pc_wallpaper', id);
    } catch {
      // ignore storage errors
    }
  };

  // Hardware-scaled BIOS/OS boot splash (instant skip available)
  const initialBootMs = useMemo(() => computePcOsProfile(pcRig, 1, false, false).bootDelayMs, [pcRig]);
  const [isBooting, setIsBooting] = useState<boolean>(initialBootMs > 180);
  const [bootProgress, setBootProgress] = useState<number>(initialBootMs > 180 ? 18 : 100);

  // App inner states
  const [browserSite, setBrowserSite] = useState<BrowserSiteId>('devforge');
  const [newProjName, setNewProjName] = useState<string>('SiamGPT-5');
  const [newProjKind, setNewProjKind] = useState<AiAppProject['kind']>('ai_model');
  const [bsodDismissed, setBsodDismissed] = useState<boolean>(false);
  const [selectedGameId, setSelectedGameId] = useState<string>(STEAM_GAMES[0].id);
  const [workload, setWorkload] = useState<PcWorkloadMode>('idle');
  const [fanProfile, setFanProfile] = useState<PcFanProfile>('balanced');
  const [overclocked, setOverclocked] = useState<boolean>(false);
  const [obsEncoder, setObsEncoder] = useState<'nvenc' | 'x264'>('nvenc');
  const [obsScene, setObsScene] = useState<ObsSceneId>('gaming');
  const [isBenchmarking, setIsBenchmarking] = useState<boolean>(false);
  const [benchmarkCompleted, setBenchmarkCompleted] = useState<boolean>(false);
  const [thermal, setThermal] = useState<PcThermalState>(() => createInitialPcThermalState(pcRig));
  const [tempHistory, setTempHistory] = useState<Array<{ cpu: number; gpu: number }>>(() =>
    Array.from({ length: 18 }, () => ({ cpu: 38, gpu: 36 }))
  );

  // Interactive SiamTerm Terminal state
  const [termInput, setTermInput] = useState<string>('');
  const [termHistory, setTermHistory] = useState<Array<{ cmd?: string; out: string; tone?: 'cyan' | 'emerald' | 'amber' | 'slate' }>>([
    { out: 'SiamTerm v2.4 [BangkokOS Kernel 11.4] — พิมพ์ help เพื่อดูคำสั่งที่ใช้ได้', tone: 'cyan' },
  ]);

  // Interactive File Explorer folder & Trash state
  const [activeFolder, setActiveFolder] = useState<ExplorerFolderId>('tax_docs');
  const [trashFilesCount, setTrashFilesCount] = useState<number>(3);

  // Playable Steam Aim-Click FPS Benchmark Mini-Game state
  const [aimActive, setAimActive] = useState<boolean>(false);
  const [aimScore, setAimScore] = useState<number>(0);
  const [aimTargetPos, setAimTargetPos] = useState<{ x: number; y: number }>({ x: 52, y: 46 });

  const runTerminalCommand = (raw: string) => {
    const cmd = raw.trim().toLowerCase();
    if (!cmd) return;
    if (cmd === 'clear') {
      setTermHistory([{ out: 'ล้างหน้าจอ Terminal เรียบร้อย', tone: 'slate' }]);
      setTermInput('');
      return;
    }
    let out = '';
    let tone: 'cyan' | 'emerald' | 'amber' | 'slate' = 'slate';
    if (cmd === 'help') {
      out = 'คำสั่ง: help | networth | tax | market | sysinfo | ping | clear';
      tone = 'cyan';
    } else if (cmd === 'networth') {
      const debt = state.bank.creditDebtThb + state.bank.loanSharkDebtThb;
      out = `CASH: ฿${state.cashThb.toLocaleString('th-TH')} | BANK: ฿${state.bank.savingsThb.toLocaleString('th-TH')} | DEBT: ฿${debt.toLocaleString('th-TH')} | VEHICLES: ${state.vehicles.length} | HOUSES: ${state.realEstates.length}`;
      tone = 'emerald';
    } else if (cmd === 'tax') {
      const accrued = state.taxState?.accruedIncomeThb ?? 0;
      const ded = state.taxState?.deductionsThb ?? 60000;
      const pen = state.taxState?.unpaidPenaltyThb ?? 0;
      out = `ภ.ง.ด.90/91 — รายได้สะสมรอคำนวณ: ฿${accrued.toLocaleString('th-TH')} | ค่าลดหย่อน: ฿${ded.toLocaleString('th-TH')} | เบี้ยปรับค้างชำระ: ฿${pen.toLocaleString('th-TH')}`;
      tone = 'amber';
    } else if (cmd === 'market') {
      out = 'SET Index: 1,428.60 (+0.62%) | S&P 500: 5,910.40 (+0.48%) | Thai 10Y Bond Yield: 3.15% | เปิดเว็บ SiamNet เพื่อเทรดสด';
      tone = 'emerald';
    } else if (cmd === 'sysinfo') {
      out = `CPU: ${specs.cpuCores}C @ ${thermal.cpuClockGhz.toFixed(2)}GHz (${thermal.cpuTempC.toFixed(0)}°C) | GPU: ${specs.gpuVramGb}GB VRAM (${thermal.gpuTempC.toFixed(0)}°C) | RAM: ${pcOsProfile.ramUsedGb}/${pcOsProfile.ramTotalGb}GB | SSD: ${pcOsProfile.ssdReadMbSec} MB/s`;
      tone = 'cyan';
    } else if (cmd.startsWith('ping')) {
      out = 'Reply from set.or.th (103.24.18.9): bytes=32 time=4ms TTL=58 (Fiber 10Gbps BKK)';
      tone = 'emerald';
    } else {
      out = `ไม่พบคำสั่ง '${raw.trim()}' — พิมพ์ help เพื่อดูรายการคำสั่ง`;
      tone = 'amber';
    }
    setTermHistory((prev) => [...prev.slice(-24), { cmd: raw.trim(), out, tone }]);
    setTermInput('');
  };

  const handleHitAimTarget = () => {
    setAimScore((s) => s + 1);
    setAimTargetPos({
      x: 12 + Math.floor(Math.random() * 76),
      y: 16 + Math.floor(Math.random() * 68),
    });
  };

  // Boot splash timer driven by actual SSD speed
  useEffect(() => {
    if (!isBooting) return;
    const stepMs = Math.max(45, Math.round(initialBootMs / 6));
    const timer = window.setInterval(() => {
      setBootProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(timer);
          setIsBooting(false);
          return 100;
        }
        return Math.min(100, prev + 22);
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isBooting, initialBootMs]);

  const openWindowIds = useMemo(
    () => ALL_APP_IDS.filter((id) => windows[id].isOpen),
    [windows]
  );

  const pcOsProfile = useMemo(
    () => computePcOsProfile(pcRig, openWindowIds.length, workload === 'streaming_obs', isBenchmarking),
    [pcRig, openWindowIds.length, workload, isBenchmarking]
  );

  const activeWallpaper = useMemo(
    () => DESKTOP_WALLPAPERS.find((w) => w.id === wallpaperId) ?? DESKTOP_WALLPAPERS[0],
    [wallpaperId]
  );

  const aiProjects = state.investments?.aiAppProjects ?? [];
  const rigDevScore = computePcRigPowerScore(state);
  const isBsod = thermal.cpuTempC >= 98 && !bsodDismissed;

  // Real-time 1 Hz hardware thermal & power tick
  useEffect(() => {
    const id = window.setInterval(() => {
      const effectiveMode: PcWorkloadMode = isBenchmarking ? 'ai_compute' : workload;
      setThermal((prev) => {
        const next = simulatePcThermalStep(prev, pcRig, effectiveMode, fanProfile, overclocked, 1.0, 28);
        setTempHistory((hist) => [...hist.slice(-23), { cpu: next.cpuTempC, gpu: next.gpuTempC }]);
        return next;
      });
    }, 850);
    return () => window.clearInterval(id);
  }, [pcRig, workload, fanProfile, overclocked, isBenchmarking]);

  // Multi-window manager actions
  const openOrFocusApp = (id: DesktopAppId) => {
    setStartMenuOpen(false);
    setZCounter((z) => {
      const nextZ = z + 1;
      setWindows((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          isOpen: true,
          isMinimized: false,
          zIndex: nextZ,
        },
      }));
      return nextZ;
    });
    setFocusedApp(id);
  };

  const toggleTaskbarApp = (id: DesktopAppId) => {
    setStartMenuOpen(false);
    const w = windows[id];
    if (!w.isOpen || w.isMinimized || focusedApp !== id) {
      openOrFocusApp(id);
      return;
    }
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: true },
    }));
    setFocusedApp(null);
  };

  const minimizeWindow = (id: DesktopAppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: true },
    }));
    if (focusedApp === id) setFocusedApp(null);
  };

  const toggleMaximizeWindow = (id: DesktopAppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMaximized: !prev[id].isMaximized },
    }));
  };

  const closeWindow = (id: DesktopAppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isOpen: false, isMinimized: false, isMaximized: false },
    }));
    if (focusedApp === id) setFocusedApp(null);
  };

  const moveWindow = (id: DesktopAppId, x: number, y: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], x, y },
    }));
  };

  const handleRunBenchmark = () => {
    if (isBenchmarking) return;
    setIsBenchmarking(true);
    setBenchmarkCompleted(false);
    setWorkload('ai_compute');
    setThermal((prev) => simulatePcThermalStep(prev, pcRig, 'ai_compute', fanProfile, overclocked, 2.2, 28));
    window.setTimeout(() => {
      setIsBenchmarking(false);
      setBenchmarkCompleted(true);
      setWorkload('idle');
    }, 1800);
  };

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
  const activeObsScene = OBS_SCENES[obsScene];

  return (
    <div
      data-testid="pc-desktop-os"
      className="fixed inset-0 z-55 bg-[#04070d]/95 flex items-center justify-center p-1.5 sm:p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Physical Monitor Bezel Frame */}
      <div className="w-full max-w-[1360px] h-[94vh] rounded-2xl bg-[#070b14] border-2 border-slate-700/80 shadow-2xl flex flex-col overflow-hidden relative">
        {/* BIOS / OS Boot Sequence Overlay (Scaled by actual SSD read speed) */}
        {isBooting && (
          <div
            data-testid="pc-boot-screen"
            className="absolute inset-0 z-50 bg-[#05080f] flex flex-col items-center justify-center p-6 text-center space-y-5 font-mono"
          >
            <div className="space-y-1">
              <div className="text-xs tracking-[0.25em] text-sky-400 uppercase font-bold">
                {pcOsProfile.osName} {pcOsProfile.osBuild}
              </div>
              <div className="text-xl sm:text-2xl font-black text-white">กำลังบูตระบบปฏิบัติการ...</div>
            </div>

            <div className="w-full max-w-md space-y-2 text-left text-[11px] text-slate-300 bg-white/[0.03] border border-white/10 rounded-xl p-4">
              <div>POST CPU : {specs.cpuCores} Cores @ {specs.cpuBoostGhz} GHz</div>
              <div>POST RAM : {specs.ramGb} GB DDR-{specs.ramMhz}</div>
              <div>POST GPU : {specs.gpuVramGb} GB VRAM ({PC_PART_CATALOG[1].tiers[pcRig.gpu]?.nameTh})</div>
              <div>BOOT SSD : {pcOsProfile.ssdLabelTh} (~{pcOsProfile.bootDelayMs}ms)</div>
            </div>

            <div className="w-full max-w-md space-y-2">
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${bootProgress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Loading Kernel &amp; Drivers ({bootProgress}%)</span>
                <button
                  type="button"
                  data-testid="pc-boot-skip"
                  onClick={() => setIsBooting(false)}
                  className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                >
                  ข้ามบูต (Skip)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Canvas Area */}
        <div
          ref={desktopBoundsRef}
          onPointerDown={() => setStartMenuOpen(false)}
          className={`flex-1 min-h-0 relative overflow-hidden ${activeWallpaper.bgClass}`}
        >
          {/* Left Desktop Shortcut Icons Grid (auto-wraps cleanly into 2 columns on shorter screens) */}
          <div
            data-testid="pc-desktop-icons"
            className="absolute top-3 left-3 bottom-3 z-[5] flex flex-col flex-wrap content-start gap-1.5 pointer-events-none"
          >
            {ALL_APP_IDS.map((id) => {
              const meta = APP_META[id];
              const isOpen = windows[id].isOpen;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`pc-desktop-icon-${id}`}
                  onClick={() => openOrFocusApp(id)}
                  className={`pointer-events-auto w-[96px] group flex flex-col items-center gap-1 px-2 py-2 rounded-xl border transition-colors text-center cursor-pointer ${
                    isOpen
                      ? 'bg-sky-500/20 border-sky-400/40 text-white'
                      : 'bg-black/25 hover:bg-white/10 border-transparent text-slate-200'
                  }`}
                >
                  <span className="text-2xl leading-none drop-shadow">{meta.icon}</span>
                  <span className="text-[11px] font-semibold leading-tight drop-shadow truncate w-full">
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="pc-os-open-trading"
              onClick={() => {
                onClose();
                onOpenPhase4('trading');
              }}
              className="pointer-events-auto w-[96px] flex flex-col items-center gap-1 px-2 py-2 rounded-xl bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-400/35 text-emerald-100 text-center cursor-pointer"
            >
              <span className="text-2xl leading-none">📈</span>
              <span className="text-[11px] font-semibold leading-tight truncate w-full">SET × Crypto</span>
            </button>
          </div>

          {/* Top-Right Desktop Glance Widget (Hardware & Finance) */}
          <aside className="hidden lg:block absolute top-4 right-4 z-[4] w-72 p-4 rounded-2xl bg-[#090f1d]/92 border border-white/12 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">{pcOsProfile.osName}</span>
              <span className="font-mono tabular-nums text-cyan-300 font-bold">Tier {visualTier}/3</span>
            </div>
            <div className="text-[11px] text-slate-300">{pcOsProfile.overallTierTh}</div>
            <div className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums">
              <div className="p-2 rounded-lg bg-black/35">
                <div className="text-[10px] text-slate-400">เงินสดพร้อมใช้</div>
                <div className="text-emerald-300 font-bold">฿{state.cashThb.toLocaleString('th-TH')}</div>
              </div>
              <div className="p-2 rounded-lg bg-black/35">
                <div className="text-[10px] text-slate-400">RAM ใช้ไป</div>
                <div className={pcOsProfile.isRamConstrained ? 'text-rose-300 font-bold' : 'text-sky-300 font-bold'}>
                  {pcOsProfile.ramUsedGb}/{pcOsProfile.ramTotalGb} GB
                </div>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 leading-relaxed border-t border-white/10 pt-2">
              {pcOsProfile.bottleneckTipTh}
            </div>
          </aside>

          {/* System Tray Notification Toast (Bottom-Right — never covers window title bars) */}
          {(thermal.isThermalThrottling || thermal.isPsuWarning || pcOsProfile.isRamConstrained) && (
            <div
              data-testid="pc-thermal-warning"
              className="absolute bottom-3 right-3 z-[45] max-w-sm p-3 rounded-xl bg-[#160b14]/96 border border-rose-400/55 text-rose-100 text-xs flex items-center justify-between gap-3 shadow-2xl"
            >
              <span className="leading-snug">
                {thermal.isThermalThrottling
                  ? `⚠️ Thermal Throttle (-${thermal.throttlePenaltyPct}%) CPU ${thermal.cpuTempC.toFixed(0)}°C`
                  : thermal.isPsuWarning
                  ? `⚡ PSU โหลดสูง ${thermal.psuLoadPct}% (${thermal.totalWatts}W/${specs.psuCapacityW}W)`
                  : `🧠 RAM เต็ม ${pcOsProfile.ramUsagePct}% (${openWindowIds.length} หน้าต่าง) — ปิดบางหน้าต่างหรืออัปเกรด RAM`}
              </span>
              <button
                type="button"
                onClick={() => openOrFocusApp('parts_store')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                อัปเกรด
              </button>
            </div>
          )}

          {/* BSOD Thermal Shutdown Screen */}
          {isBsod && (
            <div
              data-testid="pc-bsod-overlay"
              className="absolute inset-0 z-[48] bg-[#0b3b91] p-8 flex flex-col items-start justify-center text-white space-y-4 font-mono"
            >
              <div className="text-5xl font-black">:(</div>
              <div className="text-base font-bold">
                CRITICAL_THERMAL_SHUTDOWN (CPU {thermal.cpuTempC.toFixed(1)}°C)
              </div>
              <p className="text-xs text-sky-100/90 max-w-lg leading-relaxed">
                ระบบตัดไฟอัตโนมัติเพื่อป้องกันซีพียูไหม้! ชุดระบายความร้อนปัจจุบันไม่เพียงพอต่อโหลด Overclock / 100% Stress
              </p>
              <button
                type="button"
                onClick={() => {
                  setOverclocked(false);
                  setWorkload('idle');
                  setIsBenchmarking(false);
                  setFanProfile('turbo');
                  setThermal(createInitialPcThermalState(pcRig));
                  setBsodDismissed(true);
                }}
                className="px-4 py-2.5 rounded-lg bg-white text-[#0b3b91] font-extrabold text-xs cursor-pointer"
              >
                🔄 รีบูตเครื่อง (ปิด OC + เปิดพัดลม Turbo 100%)
              </button>
            </div>
          )}

          {/* ===================== WINDOW 1: OBS LIVE STUDIO ===================== */}
          <PcDesktopWindow
            win={windows.obs}
            title={APP_META.obs.title}
            icon={APP_META.obs.icon}
            ramMb={APP_META.obs.ramMb}
            isFocused={focusedApp === 'obs'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('obs')}
            onMinimize={() => minimizeWindow('obs')}
            onToggleMaximize={() => toggleMaximizeWindow('obs')}
            onClose={() => closeWindow('obs')}
            onMove={(x, y) => moveWindow('obs', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-obs">
              {/* Broadcast Preview + Simulated Live Chat Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                {/* 16:9 Live Preview Canvas */}
                <div className="lg:col-span-8 rounded-xl overflow-hidden border border-white/10 bg-[#070b13] flex flex-col">
                  <div className="relative aspect-video bg-[radial-gradient(circle_at_30%_30%,#1d2e54_0%,#0b1120_65%,#05070c_100%)] p-3.5 flex flex-col justify-between overflow-hidden">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold">
                        ● STANDBY · {pcOsProfile.streamMaxRes}
                      </span>
                      <span className="text-slate-300 tabular-nums">
                        {pcOsProfile.streamBitrateKbps.toLocaleString('en-US')} kbps · {obsEncoder.toUpperCase()}
                      </span>
                    </div>

                    <div className="my-auto text-center space-y-1.5">
                      <div className="text-[11px] font-mono tracking-wider text-cyan-300">
                        {activeObsScene.overlayTag}
                      </div>
                      <div className="text-lg font-extrabold text-white">
                        ช่องของ {state.career?.titleTh ?? 'Bangkok Creator'} · {pcRig.followers.toLocaleString('th-TH')} ผู้ติดตาม
                      </div>
                      <div className="text-xs text-slate-300">
                        รายได้สตรีม ×{pcOsProfile.streamIncomeMult.toFixed(2)} · ไลฟ์แล้ว {pcRig.totalStreams} ครั้ง · Vlog {pcRig.totalVlogs} คลิป
                      </div>
                    </div>

                    {/* Picture-in-Picture Webcam Box + VU Meter */}
                    <div className="flex items-end justify-between gap-3">
                      <div className="flex items-center gap-2 text-[10px] font-mono text-slate-300">
                        <span>MIC</span>
                        <div className="w-28 h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500"
                            style={{ width: `${Math.min(96, 52 + pcRig.mic * 10)}%` }}
                          />
                        </div>
                        <span>{PC_PART_CATALOG[8].tiers[pcRig.mic]?.nameTh.slice(0, 18)}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-black/65 border border-white/15 text-[10px] text-cyan-200 font-mono">
                        📷 {PC_PART_CATALOG[7].tiers[pcRig.camera]?.nameTh.slice(0, 22)}
                      </div>
                    </div>
                  </div>

                  {/* Scene Switcher & Encoder Controls */}
                  <div className="p-2.5 bg-[#0e1525] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(OBS_SCENES) as ObsSceneId[]).map((sid) => (
                        <button
                          key={sid}
                          type="button"
                          data-testid={`obs-scene-${sid}`}
                          onClick={() => setObsScene(sid)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            obsScene === sid
                              ? 'bg-sky-500 text-[#090d16]'
                              : 'bg-white/5 hover:bg-white/10 text-slate-300'
                          }`}
                        >
                          {OBS_SCENES[sid].labelTh}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setObsEncoder('nvenc')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          obsEncoder === 'nvenc' ? 'bg-emerald-400 text-[#090d16]' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        NVENC
                      </button>
                      <button
                        type="button"
                        onClick={() => setObsEncoder('x264')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          obsEncoder === 'x264' ? 'bg-sky-400 text-[#090d16]' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        x264
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Chat & Broadcast Controls Column */}
                <div className="lg:col-span-4 rounded-xl bg-[#101829] border border-white/10 p-3 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs border-b border-white/10 pb-1.5">
                      <span className="font-bold text-white">แชทคนดูสด</span>
                      <span className="font-mono text-[10px] text-emerald-300">
                        Dropped {pcOsProfile.streamDroppedFramesPct}%
                      </span>
                    </div>
                    <div className="space-y-2 text-[11px]">
                      {activeObsScene.chatLines.map((line, i) => (
                        <div key={i} className="p-2 rounded-lg bg-black/35 leading-snug">
                          <span className={`font-bold ${line.color}`}>{line.user}: </span>
                          <span className="text-slate-200">{line.msg}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      data-testid="pc-os-start-stream"
                      onClick={() => {
                        setWorkload('streaming_obs');
                        onLaunchLiveActivity('stream');
                      }}
                      className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
                    >
                      🔴 เริ่มไลฟ์สด (OBS · {pcOsProfile.streamMaxRes})
                    </button>
                    <button
                      type="button"
                      data-testid="pc-os-start-vlog"
                      onClick={() => onLaunchLiveActivity('vlog')}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090d16] font-extrabold text-xs cursor-pointer"
                    >
                      🎬 ตัดต่อ &amp; ปล่อยคลิป Vlog
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 2: JIB PC HARDWARE STORE ===================== */}
          <PcDesktopWindow
            win={windows.parts_store}
            title={APP_META.parts_store.title}
            icon={APP_META.parts_store.icon}
            ramMb={APP_META.parts_store.ramMb}
            isFocused={focusedApp === 'parts_store'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('parts_store')}
            onMinimize={() => minimizeWindow('parts_store')}
            onToggleMaximize={() => toggleMaximizeWindow('parts_store')}
            onClose={() => closeWindow('parts_store')}
            onMove={(x, y) => moveWindow('parts_store', x, y)}
          >
            <div className="space-y-3" data-testid="pc-os-view-store">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="text-sm font-bold text-white">อัปเกรดฮาร์ดแวร์คอมพิวเตอร์ครบ 10 ชิ้นส่วน</div>
                  <div className="text-xs text-slate-400">{pcOsProfile.bottleneckTipTh}</div>
                </div>
                <div className="text-right font-mono tabular-nums text-xs">
                  <div className="text-emerald-400 font-bold">เงินสด ฿{state.cashThb.toLocaleString('th-TH')}</div>
                  <div className="text-cyan-300">Rig Power {powerScore}/100 · Desk Tier {visualTier}/3</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {PC_PART_CATALOG.map((part) => {
                  const lv = pcRig[part.key] ?? 0;
                  const curTier = part.tiers[lv];
                  const nextTier = lv < 4 ? part.tiers[lv + 1] : null;
                  const canAfford = nextTier ? state.cashThb >= nextTier.priceThb : false;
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
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                          !nextTier
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : canAfford
                            ? 'bg-violet-500 hover:bg-violet-400 text-white'
                            : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {nextTier ? `฿${nextTier.priceThb.toLocaleString('th-TH')}` : 'MAX ✓'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 3: HWMONITOR, TASK MANAGER & 3DMARK ===================== */}
          <PcDesktopWindow
            win={windows.hwmonitor}
            title={APP_META.hwmonitor.title}
            icon={APP_META.hwmonitor.icon}
            ramMb={APP_META.hwmonitor.ramMb}
            isFocused={focusedApp === 'hwmonitor'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('hwmonitor')}
            onMinimize={() => minimizeWindow('hwmonitor')}
            onToggleMaximize={() => toggleMaximizeWindow('hwmonitor')}
            onClose={() => closeWindow('hwmonitor')}
            onMove={(x, y) => moveWindow('hwmonitor', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-hwmonitor">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="text-sm font-bold text-white">Task Manager · Thermal Monitor &amp; 3DMark</div>
                  <div className="text-xs text-slate-400">
                    SSD {pcOsProfile.ssdLabelTh} · RAM {pcOsProfile.ramUsedGb}/{pcOsProfile.ramTotalGb} GB ({pcOsProfile.ramUsagePct}%)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="pc-btn-benchmark"
                    disabled={isBenchmarking}
                    onClick={handleRunBenchmark}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-[#090d16] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    {isBenchmarking ? '⏳ กำลังทดสอบ 3DMark...' : '🏁 รัน 3DMark / CineBench'}
                  </button>
                  <button
                    type="button"
                    data-testid="pc-oc-toggle"
                    onClick={() => setOverclocked((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                      overclocked ? 'bg-amber-500 text-[#090d16]' : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {overclocked ? '⚡ OC: ON (+9%)' : '⚡ OC: OFF'}
                  </button>
                </div>
              </div>

              {/* Benchmark Score Strip */}
              <div
                data-testid="pc-benchmark-results"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums"
              >
                <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                  <div className="text-[10px] text-slate-400">CPU Temp / Clock</div>
                  <div className={`text-lg font-bold ${thermal.cpuTempC >= 90 ? 'text-rose-400' : 'text-sky-300'}`}>
                    {thermal.cpuTempC.toFixed(1)}°C
                  </div>
                  <div className="text-[10px] text-slate-400">{thermal.cpuClockGhz.toFixed(2)} GHz · {thermal.cpuLoadPct}%</div>
                </div>
                <div className="p-3 rounded-xl bg-[#101829] border border-white/10">
                  <div className="text-[10px] text-slate-400">GPU Temp / Clock</div>
                  <div className={`text-lg font-bold ${thermal.gpuTempC >= 84 ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {thermal.gpuTempC.toFixed(1)}°C
                  </div>
                  <div className="text-[10px] text-slate-400">{thermal.gpuClockMhz} MHz · {thermal.gpuLoadPct}%</div>
                </div>
                <div className="p-3 rounded-xl bg-[#101829] border border-cyan-500/30">
                  <div className="text-[10px] text-cyan-300">CineBench R24 (CPU)</div>
                  <div className="text-lg font-bold text-white">
                    {pcOsProfile.cinebenchScore.toLocaleString('en-US')}
                  </div>
                  <div className="text-[10px] text-slate-400">{benchmarkCompleted ? 'Verified ✓' : 'Est. Multi-Core'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#101829] border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-300">3DMark TimeSpy (GPU)</div>
                  <div className="text-lg font-bold text-white">
                    {pcOsProfile.threeDMarkScore.toLocaleString('en-US')}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {thermal.totalWatts}W / {specs.psuCapacityW}W
                  </div>
                </div>
              </div>

              {/* Thermal Graph + Stress & Fan Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-7 p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">กราฟความร้อนเรียลไทม์ (°C)</span>
                    <div className="flex items-center gap-3 text-[11px] font-mono">
                      <span className="text-sky-300">— CPU</span>
                      <span className="text-emerald-300">— GPU</span>
                      <span className="text-rose-400">--- 90°C</span>
                    </div>
                  </div>
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-24 bg-black/35 rounded-lg border border-white/5">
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

                <div className="lg:col-span-5 p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-200 mb-1.5">โหลดทดสอบ (Stress Mode)</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['idle', 'Idle'],
                          ['gaming_4k', '4K Gaming'],
                          ['streaming_obs', 'OBS Live'],
                          ['ai_compute', '100% Stress'],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          data-testid={`pc-workload-${mode}`}
                          onClick={() => setWorkload(mode)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            workload === mode ? 'bg-sky-500 text-[#090d16] font-bold' : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-200 mb-1.5">พัดลม &amp; ปั๊มน้ำ ({thermal.fanRpm} RPM)</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['silent', 'เงียบ'],
                          ['balanced', 'สมดุล'],
                          ['turbo', 'Turbo'],
                        ] as const
                      ).map(([prof, label]) => (
                        <button
                          key={prof}
                          type="button"
                          data-testid={`pc-fan-${prof}`}
                          onClick={() => setFanProfile(prof)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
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

              {/* Running OS Processes Table (Real End Task!) */}
              <div className="p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">โปรแกรมที่เปิดอยู่ (Processes · {openWindowIds.length})</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    RAM รองรับลื่นสูงสุด {pcOsProfile.maxSmoothWindows} หน้าต่าง
                  </span>
                </div>
                <div className="space-y-1.5">
                  {openWindowIds.map((id) => {
                    const meta = APP_META[id];
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-black/35 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span>{meta.icon}</span>
                          <span className="text-slate-200 font-semibold truncate">{meta.shortLabel}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {windows[id].isMinimized ? 'Minimized' : 'Active'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono">
                          <span className="text-[11px] text-cyan-300">{meta.ramMb} MB</span>
                          <button
                            type="button"
                            onClick={() => closeWindow(id)}
                            className="px-2 py-0.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                          >
                            End Task
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 4: STEAM LIBRARY ===================== */}
          <PcDesktopWindow
            win={windows.steam}
            title={APP_META.steam.title}
            icon={APP_META.steam.icon}
            ramMb={APP_META.steam.ramMb}
            isFocused={focusedApp === 'steam'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('steam')}
            onMinimize={() => minimizeWindow('steam')}
            onToggleMaximize={() => toggleMaximizeWindow('steam')}
            onClose={() => closeWindow('steam')}
            onMove={(x, y) => moveWindow('steam', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-steam">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="text-sm font-bold text-white">Steam Game Library</div>
                  <div className="text-xs text-slate-400">
                    เล่นเกมคลายเครียดและทดสอบประสิทธิภาพการ์ดจอจริงตาม VRAM &amp; Monitor Hz
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums text-xs text-slate-300">
                  <div className="text-cyan-300 font-bold">{PC_PART_CATALOG[1].tiers[pcRig.gpu]?.nameTh}</div>
                  <div>{specs.monitorResLabel} @ {specs.monitorHz}Hz</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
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
                          <span className="text-xs font-bold truncate">{g.title}</span>
                          <span className={`text-[10px] font-mono shrink-0 ${vramOk ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {g.vramReqGb}GB
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{g.genreTh}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-7 p-4 rounded-xl bg-[#101829] border border-white/10 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-white">{selectedGame.title}</h3>
                        <p className="text-xs text-slate-400">{selectedGame.genreTh}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-[10px] text-slate-400">คาดการณ์ FPS</div>
                        <div className="text-2xl font-bold text-emerald-400">{gameEstFps} FPS</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      <div className="p-2.5 rounded-lg bg-black/35">
                        <div className="text-[10px] text-slate-400">คลายเครียด</div>
                        <div className="text-emerald-300 font-bold">-{selectedGame.stressRelief}%</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-black/35">
                        <div className="text-[10px] text-slate-400">ใช้พลังงาน</div>
                        <div className="text-amber-300 font-bold">-{selectedGame.energyCost}%</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-black/35">
                        <div className="text-[10px] text-slate-400">VRAM</div>
                        <div className={specs.gpuVramGb >= selectedGame.vramReqGb ? 'text-cyan-300 font-bold' : 'text-rose-300 font-bold'}>
                          {specs.gpuVramGb}/{selectedGame.vramReqGb} GB
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      data-testid="steam-btn-play"
                      onClick={handleLaunchGame}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06110d] font-bold text-xs cursor-pointer"
                    >
                      ▶ เล่นเกมนี้ ({gameEstFps} FPS)
                    </button>
                    <button
                      type="button"
                      data-testid="steam-btn-aim-trainer"
                      onClick={() => {
                        setAimActive((v) => !v);
                        setWorkload(aimActive ? 'idle' : 'gaming_4k');
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#090d16] text-xs font-extrabold cursor-pointer"
                    >
                      {aimActive ? 'ปิดสนามยิงเป้า' : '🎯 เล่นมินิเกม Aim FPS สด'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openOrFocusApp('obs')}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold ml-auto cursor-pointer"
                    >
                      🔴 เปิด OBS สตรีม
                    </button>
                  </div>

                  {aimActive && (
                    <div
                      data-testid="steam-aim-arena"
                      className="relative h-36 rounded-xl bg-[#050811] border border-sky-400/40 overflow-hidden select-none"
                    >
                      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono text-sky-300 pointer-events-none">
                        <span>AIM BENCHMARK · SCORE: {aimScore}</span>
                        <span>{gameEstFps} FPS · GPU {thermal.gpuTempC.toFixed(0)}°C</span>
                      </div>
                      <button
                        type="button"
                        data-testid="steam-aim-target"
                        onClick={handleHitAimTarget}
                        style={{ left: `${aimTargetPos.x}%`, top: `${aimTargetPos.y}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-rose-500 hover:bg-amber-400 border-2 border-white shadow-[0_0_16px_rgba(244,63,94,0.85)] cursor-crosshair active:scale-90"
                        aria-label="ยิงเป้าหมาย"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 5: SIAMNET MULTI-SITE BROWSER ===================== */}
          <PcDesktopWindow
            win={windows.browser}
            title={APP_META.browser.title}
            icon={APP_META.browser.icon}
            ramMb={APP_META.browser.ramMb}
            isFocused={focusedApp === 'browser'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('browser')}
            onMinimize={() => minimizeWindow('browser')}
            onToggleMaximize={() => toggleMaximizeWindow('browser')}
            onClose={() => closeWindow('browser')}
            onMove={(x, y) => moveWindow('browser', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-browser">
              <div className="rounded-xl bg-[#0d1424] border border-white/10 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['devforge', '🧠 devforge.ai (สร้าง AI/แอป)'],
                      ['realestate', '🏡 siam-land.th (ที่ดิน/โฉนด)'],
                      ['darknet', '🧅 onion://darknet.bkk (ตลาดมืด)'],
                      ['portal', '🌐 eyefind.bkk (ทางลัดเว็บ)'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`browser-tab-${id}`}
                      onClick={() => setBrowserSite(id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        browserSite === id ? 'bg-cyan-500 text-[#090d16]' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="browser-bookmark-stocks"
                      onClick={() => {
                        onClose();
                        onOpenPhase4('stocks');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-900/70 text-[11px] font-bold cursor-pointer"
                    >
                      📈 หุ้น SET/US
                    </button>
                    <button
                      type="button"
                      data-testid="browser-bookmark-bonds"
                      onClick={() => {
                        onClose();
                        onOpenPhase4('bonds');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-400/45 text-amber-200 hover:bg-amber-900/70 text-[11px] font-bold cursor-pointer"
                    >
                      🏛️ พันธบัตร
                    </button>
                    <button
                      type="button"
                      data-testid="browser-bookmark-tax"
                      onClick={() => {
                        onClose();
                        onOpenPhase4('tax');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-400/45 text-sky-200 hover:bg-sky-900/70 text-[11px] font-bold cursor-pointer"
                    >
                      🧾 ภาษี ภ.ง.ด.
                    </button>
                    <button
                      type="button"
                      data-testid="browser-bookmark-siamexpro"
                      onClick={() => {
                        onClose();
                        onOpenPhase4('trading');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-cyan-950/70 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-900/70 text-[11px] font-bold cursor-pointer"
                    >
                      🪙 SiamExPro
                    </button>
                    <button
                      type="button"
                      data-testid="browser-bookmark-siambet888"
                      onClick={() => {
                        onClose();
                        onOpenPhase4('casino');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-400/45 text-rose-200 hover:bg-rose-900/70 text-[11px] font-bold cursor-pointer"
                    >
                      🎰 SiamBet888
                    </button>
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] font-mono text-cyan-300 truncate">
                  🔒{' '}
                  {browserSite === 'devforge'
                    ? 'https://devforge.ai/workspace — Siam AI & Mobile App Studio'
                    : browserSite === 'realestate'
                    ? 'https://siam-land.th/deeds — Thailand Land Parcel Registry'
                    : browserSite === 'darknet'
                    ? 'onion://darknet.bkk/vault — Encrypted Underworld Exchange'
                    : 'https://eyefind.bkk — Bangkok×Miami Web Directory'}
                </div>
              </div>

              {browserSite === 'devforge' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-[#101829] border border-cyan-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-cyan-300">
                          🧠 DevForge AI &amp; App Studio (พลังคอม {rigDevScore}/100)
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          สร้างแอปมือถือ โมเดล AI หรือเกมอินดี้ แล้วเทรนด้วยการ์ดจอเพื่อรับรายได้ Passive ทุกวัน
                        </p>
                      </div>
                      <span className="text-xs font-mono text-amber-300">โปรเจกต์ {aiProjects.length}/6</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={newProjName}
                        onChange={(e) => setNewProjName(e.target.value)}
                        placeholder="ตั้งชื่อแอป / โมเดล AI..."
                        className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                      />
                      <select
                        value={newProjKind}
                        onChange={(e) => setNewProjKind(e.target.value as AiAppProject['kind'])}
                        className="px-3 py-2 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
                      >
                        <option value="ai_model">🤖 AI / LLM Model (ทุน ฿95,000)</option>
                        <option value="mobile_app">📱 Mobile App (ทุน ฿25,000)</option>
                        <option value="saas_platform">☁️ SaaS FinTech (ทุน ฿65,000)</option>
                        <option value="indie_game">🎮 Indie Game (ทุน ฿45,000)</option>
                      </select>
                      <button
                        type="button"
                        data-testid="devforge-create-btn"
                        disabled={state.cashThb < AI_PROJECT_STARTUP_COST[newProjKind]}
                        onClick={() => onCreateAiProject?.(newProjName, newProjKind)}
                        className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-[#090d16] font-extrabold text-xs cursor-pointer"
                      >
                        + ลงทุนตั้งต้น ฿{AI_PROJECT_STARTUP_COST[newProjKind].toLocaleString('th-TH')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiProjects.length === 0 ? (
                      <div className="col-span-full p-5 rounded-xl bg-white/[0.02] border border-white/10 text-center text-xs text-slate-400">
                        ยังไม่มีโปรเจกต์ซอฟต์แวร์ กดลงทุนตั้งต้นด้านบนเพื่อเริ่มเทรน AI ด้วยคอมของคุณ
                      </div>
                    ) : (
                      aiProjects.map((p) => (
                        <div key={p.projectId} className="p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold text-sm text-white truncate">
                              {p.nameTh} <span className="text-cyan-300 font-mono text-xs">v{p.version.toFixed(1)}</span>
                            </div>
                            <span className="text-[10px] font-bold text-emerald-300">{p.launched ? 'LIVE' : 'DEV'}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                            <div className="p-1.5 rounded bg-black/40">คุณภาพ {p.qualityScore}</div>
                            <div className="p-1.5 rounded bg-black/40">ผู้ใช้ {p.activeUsers.toLocaleString('en-US')}</div>
                            <div className="p-1.5 rounded bg-black/40 text-emerald-300">฿{p.dailyRevenueThb.toLocaleString('en-US')}/วัน</div>
                          </div>
                          <button
                            type="button"
                            data-testid={`devforge-train-${p.projectId}`}
                            onClick={() => {
                              setWorkload('ai_compute');
                              setBsodDismissed(false);
                              onTrainAiProject?.(p.projectId);
                            }}
                            className="w-full py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs cursor-pointer"
                          >
                            ⚡ Train / อัปเวอร์ชัน (-16 Energy)
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {browserSite === 'realestate' && (
                <div className="space-y-3" data-testid="browser-site-realestate">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {LAND_PARCELS.map((parcel) => {
                      const owned = (state.investments?.landParcels ?? []).find((p) => p.parcelId === parcel.id);
                      return (
                        <div
                          key={parcel.id}
                          className="p-3.5 rounded-xl bg-[#101829] border border-white/10 flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-sm font-bold text-white">{parcel.nameTh}</div>
                              <span className="text-[10px] font-mono font-bold text-emerald-300">
                                +{(parcel.dailyAppreciationRate * 100).toFixed(2)}%/วัน
                              </span>
                            </div>
                            <div className="text-[11px] text-cyan-300 mt-0.5">
                              {parcel.districtTh} · {parcel.zonedFor.toUpperCase()}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">{parcel.descTh}</div>
                          </div>
                          {owned ? (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                              <div className="text-xs font-mono text-emerald-300">
                                ฿{owned.currentValueThb.toLocaleString('th-TH')}
                              </div>
                              <button
                                type="button"
                                data-testid={`land-sell-${parcel.id}`}
                                onClick={() => onSellLandParcel?.(owned.parcelId)}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#090d16] text-xs font-extrabold cursor-pointer"
                              >
                                ขายโฉนด
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                              <div className="text-xs font-mono text-amber-300">
                                ฿{parcel.priceThb.toLocaleString('th-TH')}
                              </div>
                              <button
                                type="button"
                                data-testid={`land-buy-${parcel.id}`}
                                disabled={state.cashThb < parcel.priceThb}
                                onClick={() => onBuyLandParcel?.(parcel.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#06110d] text-xs font-extrabold cursor-pointer"
                              >
                                ซื้อแปลงที่ดิน
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {browserSite === 'darknet' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-xl bg-[#130e1e] border border-fuchsia-500/35 space-y-3">
                    <div className="text-sm font-extrabold text-fuchsia-300">🔓 OBD-II Car Hotwire Kit</div>
                    <p className="text-xs text-slate-300">
                      กดปุ่ม H ใกล้รถ NPC บนถนนเพื่อแฮ็กระบบสตาร์ทและยึดรถได้ทันที (เสี่ยงดาวตำรวจ!)
                    </p>
                    <button
                      type="button"
                      disabled={Boolean(state.hotwireKitOwned)}
                      onClick={() => onBuyHotwireKit?.()}
                      className="w-full py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-emerald-600/30 disabled:text-emerald-300 text-white font-extrabold text-xs cursor-pointer"
                    >
                      {state.hotwireKitOwned ? '✓ มีชุด Hotwire Kit แล้ว' : 'ซื้อชุด Hotwire Kit — ฿18,000'}
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-[#130e1e] border border-amber-500/35 space-y-3">
                    <div className="text-sm font-extrabold text-amber-300">🌀 Crypto Mixer ฟอกเงินเทา</div>
                    <div className="text-xs font-mono text-slate-200">
                      เงินเทาคงเหลือ: <strong className="text-rose-400">฿{(state.dirtyCashThb ?? 0).toLocaleString('en-US')}</strong>
                    </div>
                    <button
                      type="button"
                      disabled={(state.dirtyCashThb ?? 0) <= 0}
                      onClick={() => onLaunderCash?.(state.dirtyCashThb ?? 0, 'crypto_mixer')}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#090d16] font-extrabold text-xs cursor-pointer"
                    >
                      ฟอกเงินเทาผ่าน Crypto Mixer (ค่าธรรมเนียม 22%)
                    </button>
                  </div>
                </div>
              )}

              {browserSite === 'portal' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    data-testid="pc-browser-open-siamexpro"
                    onClick={() => {
                      onClose();
                      onOpenPhase4('trading');
                    }}
                    className="p-4 rounded-xl bg-cyan-950/50 border border-cyan-400/40 text-left hover:bg-cyan-900/40 cursor-pointer"
                  >
                    <div className="text-lg">📈</div>
                    <div className="text-sm font-bold text-white mt-1">https://siamexpro.io</div>
                    <div className="text-[11px] text-cyan-300">เทรด 1,000+ เหรียญ · Lot Size · แยกกระเป๋า</div>
                    <div className="text-[10px] font-mono text-white/60 mt-1">
                      ยอดในเว็บ: ฿{(state.exchangeWalletThb ?? 0).toLocaleString('th-TH')}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="pc-browser-open-siambet"
                    onClick={() => {
                      onClose();
                      onOpenPhase4('casino');
                    }}
                    className="p-4 rounded-xl bg-amber-950/50 border border-amber-400/40 text-left hover:bg-amber-900/40 cursor-pointer"
                  >
                    <div className="text-lg">🎰</div>
                    <div className="text-sm font-bold text-white mt-1">https://siambet888.com</div>
                    <div className="text-[11px] text-amber-300">เว็บคาสิโน VIP 27 เกม · ฝาก/ถอนแยกบัญชี</div>
                    <div className="text-[10px] font-mono text-white/60 mt-1">
                      ยอดในเว็บ: ฿{(state.casinoWalletThb ?? 0).toLocaleString('th-TH')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openOrFocusApp('obs')}
                    className="p-4 rounded-xl bg-violet-950/50 border border-violet-500/40 text-left hover:bg-violet-900/40 cursor-pointer"
                  >
                    <div className="text-lg">📺</div>
                    <div className="text-sm font-bold text-white mt-1">bkk-live.tv</div>
                    <div className="text-[11px] text-violet-300">สตูดิโอไลฟ์สด OBS</div>
                  </button>
                </div>
              )}
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 6: FILE EXPLORER ===================== */}
          <PcDesktopWindow
            win={windows.files}
            title={APP_META.files.title}
            icon={APP_META.files.icon}
            ramMb={APP_META.files.ramMb}
            isFocused={focusedApp === 'files'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('files')}
            onMinimize={() => minimizeWindow('files')}
            onToggleMaximize={() => toggleMaximizeWindow('files')}
            onClose={() => closeWindow('files')}
            onMove={(x, y) => moveWindow('files', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-files">
              {/* SSD Drive Bar + Interactive Folder Navigation */}
              <div className="p-3 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-cyan-300">
                    💿 Local Disk (C:) · {pcOsProfile.ssdLabelTh}
                  </span>
                  <span className="font-mono text-[11px] text-slate-300">
                    ใช้ไป {142 + aiProjects.length * 18 + trashFilesCount * 4} GB / {(pcRig.ssd + 1) * 512} GB
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-sky-500"
                    style={{
                      width: `${Math.min(
                        96,
                        ((142 + aiProjects.length * 18 + trashFilesCount * 4) / ((pcRig.ssd + 1) * 512)) * 100
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(
                    [
                      ['tax_docs', '🧾 Tax_Docs'],
                      ['ai_projects', '🧠 AI_Projects'],
                      ['obs_media', '🎬 OBS_Media'],
                      ['downloads', '⬇️ Downloads'],
                      ['trash', `🗑️ Trash (${trashFilesCount})`],
                    ] as const
                  ).map(([fid, label]) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setActiveFolder(fid)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        activeFolder === fid
                          ? 'bg-sky-500 text-[#090d16]'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Folder Contents */}
              <div className="p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sky-300">C:\Users\Bangkok\{activeFolder}</span>
                  {activeFolder === 'trash' && trashFilesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setTrashFilesCount(0)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                    >
                      ล้างถังขยะ ({trashFilesCount} ไฟล์)
                    </button>
                  )}
                </div>
                {activeFolder === 'tax_docs' && (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>📄 PND90_Day{state.day}.pdf (แบบภาษีเงินได้)</span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPhase4('tax');
                        }}
                        className="text-sky-300 underline cursor-pointer"
                      >
                        เปิดยื่นภาษี ▸
                      </button>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>📄 Property_Deeds ({state.realEstates.length} รายการ).pdf</span>
                      <span className="text-slate-400">2.4 MB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>📄 Vehicle_BlueBook ({state.vehicles.length} คัน).pdf</span>
                      <span className="text-slate-400">1.8 MB</span>
                    </div>
                  </div>
                )}
                {activeFolder === 'ai_projects' && (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    {aiProjects.length === 0 ? (
                      <div className="text-slate-400">ยังไม่มีไฟล์โปรเจกต์ — เปิด SiamNet → DevForge เพื่อสร้าง</div>
                    ) : (
                      aiProjects.map((p) => (
                        <div key={p.projectId} className="flex justify-between p-2 rounded bg-black/35">
                          <span>📦 {p.nameTh}_v{p.version.toFixed(1)}.ckpt</span>
                          <span className="text-emerald-300">฿{p.dailyRevenueThb.toLocaleString('th-TH')}/วัน</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
                {activeFolder === 'obs_media' && (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>🎥 Stream_Replay_4K_NVENC.mkv ({pcRig.totalStreams} ไลฟ์)</span>
                      <span className="text-slate-400">14.2 GB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>🎬 Bangkok_Vlog_Master.mp4 ({pcRig.totalVlogs} คลิป)</span>
                      <span className="text-slate-400">6.8 GB</span>
                    </div>
                  </div>
                )}
                {activeFolder === 'downloads' && (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>⚙️ NVIDIA_RTX_Driver_572.exe</span>
                      <span className="text-slate-400">742 MB</span>
                    </div>
                    <div className="flex justify-between p-2 rounded bg-black/35">
                      <span>📈 SET_Streaming_Desktop_Setup.exe</span>
                      <span className="text-slate-400">185 MB</span>
                    </div>
                  </div>
                )}
                {activeFolder === 'trash' && (
                  <div className="text-slate-400 font-mono text-[11px]">
                    {trashFilesCount === 0
                      ? 'ถังขยะว่างเปล่า (คืนพื้นที่ SSD เรียบร้อย)'
                      : `มีไฟล์ชั่วคราว ${trashFilesCount} รายการ (${trashFilesCount * 4} GB)`}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-[#101829] border border-white/10 space-y-2">
                <div className="text-xs font-bold text-slate-200">📜 บันทึกธุรกรรมล่าสุด</div>
                {(state.accountingLog ?? []).length === 0 ? (
                  <div className="text-xs text-slate-400">ยังไม่มีรายการธุรกรรม</div>
                ) : (
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1 font-mono text-[11px]">
                    {[...(state.accountingLog ?? [])]
                      .slice(-10)
                      .reverse()
                      .map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded bg-black/35"
                        >
                          <span className="text-slate-300 truncate">
                            D{log.day} · [{log.category}] {log.labelTh}
                          </span>
                          <span className={log.amountThb >= 0 ? 'text-emerald-300 font-bold shrink-0' : 'text-rose-300 font-bold shrink-0'}>
                            {log.amountThb >= 0 ? '+' : ''}฿{log.amountThb.toLocaleString('th-TH')}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 7: SIAMTERM INTERACTIVE TERMINAL ===================== */}
          <PcDesktopWindow
            win={windows.terminal}
            title={APP_META.terminal.title}
            icon={APP_META.terminal.icon}
            ramMb={APP_META.terminal.ramMb}
            isFocused={focusedApp === 'terminal'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('terminal')}
            onMinimize={() => minimizeWindow('terminal')}
            onToggleMaximize={() => toggleMaximizeWindow('terminal')}
            onClose={() => closeWindow('terminal')}
            onMove={(x, y) => moveWindow('terminal', x, y)}
          >
            <div data-testid="pc-os-view-terminal" className="flex flex-col h-full min-h-[340px] bg-[#05080f] rounded-xl border border-emerald-500/30 p-3 font-mono text-xs">
              <div className="flex flex-wrap gap-1.5 pb-2 border-b border-white/10 mb-2">
                {(['help', 'networth', 'tax', 'market', 'sysinfo', 'ping', 'clear'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => runTerminalCommand(preset)}
                    className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 text-[10px] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {termHistory.map((entry, idx) => (
                  <div key={idx} className="space-y-0.5">
                    {entry.cmd && (
                      <div className="text-slate-400">
                        <span className="text-emerald-400">bkk@workstation:~$</span> {entry.cmd}
                      </div>
                    )}
                    <div
                      className={
                        entry.tone === 'cyan'
                          ? 'text-cyan-300'
                          : entry.tone === 'emerald'
                          ? 'text-emerald-300'
                          : entry.tone === 'amber'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                      }
                    >
                      {entry.out}
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runTerminalCommand(termInput);
                }}
                className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2"
              >
                <span className="text-emerald-400 shrink-0">bkk@workstation:~$</span>
                <input
                  type="text"
                  data-testid="pc-terminal-input"
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  placeholder="พิมพ์คำสั่ง (เช่น help, networth, tax, market, sysinfo)..."
                  className="flex-1 bg-transparent text-white focus:outline-none text-xs"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-[10px] cursor-pointer"
                >
                  Run
                </button>
              </form>
            </div>
          </PcDesktopWindow>

          {/* ===================== WINDOW 7: OS SETTINGS & WALLPAPER ===================== */}
          <PcDesktopWindow
            win={windows.settings}
            title={APP_META.settings.title}
            icon={APP_META.settings.icon}
            ramMb={APP_META.settings.ramMb}
            isFocused={focusedApp === 'settings'}
            boundsRef={desktopBoundsRef}
            onFocus={() => openOrFocusApp('settings')}
            onMinimize={() => minimizeWindow('settings')}
            onToggleMaximize={() => toggleMaximizeWindow('settings')}
            onClose={() => closeWindow('settings')}
            onMove={(x, y) => moveWindow('settings', x, y)}
          >
            <div className="space-y-4" data-testid="pc-os-view-settings">
              <div className="space-y-2">
                <div className="text-xs font-bold text-white">พื้นหลังหน้าจอ Desktop (Wallpaper)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {DESKTOP_WALLPAPERS.map((wp) => {
                    const selected = wp.id === wallpaperId;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        data-testid={`pc-wp-${wp.id}`}
                        onClick={() => handleSelectWallpaper(wp.id)}
                        className={`p-2.5 rounded-xl border text-left space-y-2 cursor-pointer ${
                          selected
                            ? 'border-sky-400 bg-sky-500/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        <div className={`h-12 rounded-lg bg-gradient-to-br ${wp.swatchClass} border border-white/15`} />
                        <div className="text-[11px] font-semibold truncate">{wp.labelTh}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#101829] border border-white/10 space-y-2 text-xs">
                <div className="font-bold text-white">ข้อมูลเครื่องและโต๊ะคอม 3D ในบ้าน</div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-300">
                  <div>OS: {pcOsProfile.osName}</div>
                  <div>ระดับโต๊ะคอม 3D: Tier {visualTier}/3</div>
                  <div>SSD Speed: {pcOsProfile.ssdReadMbSec.toLocaleString('en-US')} MB/s</div>
                  <div>เวลาบูตเครื่อง: {pcOsProfile.bootDelayMs}ms</div>
                  <div>จอภาพ: {specs.monitorResLabel} {specs.monitorHz}Hz</div>
                  <div>สตรีมสูงสุด: {pcOsProfile.streamMaxRes}</div>
                </div>
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBootProgress(15);
                      setIsBooting(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
                  >
                    🔄 ทดสอบรีบูต (BIOS POST)
                  </button>
                  <button
                    type="button"
                    onClick={() => openOrFocusApp('parts_store')}
                    className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold cursor-pointer"
                  >
                    🛒 ไปร้านอัปเกรดสเปก
                  </button>
                </div>
              </div>
            </div>
          </PcDesktopWindow>

          {/* ===================== FLOATING START MENU ===================== */}
          {startMenuOpen && (
            <div
              data-testid="pc-start-menu"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute left-3 bottom-3 z-[46] w-80 max-w-[calc(100%-24px)] rounded-2xl bg-[#0d1424]/98 border border-white/15 shadow-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div>
                  <div className="text-xs font-extrabold text-white">{pcOsProfile.osName}</div>
                  <div className="text-[10px] text-slate-400">
                    {state.career?.titleTh ?? 'Bangkok Creator'} · {pcOsProfile.overallTierTh}
                  </div>
                </div>
                <span className="text-[10px] font-mono text-cyan-300 font-bold">Power {powerScore}</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {ALL_APP_IDS.map((id) => {
                  const meta = APP_META[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => openOrFocusApp(id)}
                      className="flex items-center gap-2 p-2 rounded-xl bg-white/[0.04] hover:bg-sky-500/20 border border-transparent hover:border-sky-400/40 text-left cursor-pointer"
                    >
                      <span className="text-base">{meta.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">{meta.shortLabel}</div>
                        <div className="text-[9px] text-slate-400 truncate">{meta.subTh}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-[11px] font-mono text-emerald-300">
                  ฿{state.cashThb.toLocaleString('th-TH')}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  ⏻ ลุกจากโต๊ะคอม
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ===================== AUTHENTIC OS BOTTOM TASKBAR ===================== */}
        <footer className="h-12 px-2.5 sm:px-3.5 bg-[#080d18]/96 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
          {/* Start Button + Pinned/Open App Taskbar Strip */}
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
            <button
              type="button"
              data-testid="pc-os-start-btn"
              onClick={() => setStartMenuOpen((v) => !v)}
              className={`h-9 px-3 rounded-lg font-extrabold text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                startMenuOpen
                  ? 'bg-sky-500 text-[#090d16]'
                  : 'bg-white/10 hover:bg-white/15 text-white'
              }`}
            >
              <span>⊞</span>
              <span className="hidden sm:inline">Start</span>
            </button>

            <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

            {ALL_APP_IDS.map((id) => {
              const meta = APP_META[id];
              const w = windows[id];
              const isActive = w.isOpen && !w.isMinimized && focusedApp === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`pc-os-nav-${id}`}
                  onClick={() => toggleTaskbarApp(id)}
                  className={`relative h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-500/25 border border-sky-400/50 text-white'
                      : w.isOpen
                      ? 'bg-white/10 hover:bg-white/15 text-slate-100'
                      : 'hover:bg-white/10 text-slate-400'
                  }`}
                >
                  <span>{meta.icon}</span>
                  <span className="hidden md:inline text-[11px]">{meta.shortLabel}</span>
                  {w.isOpen && (
                    <span
                      className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 rounded-full ${
                        isActive ? 'w-5 bg-sky-400' : 'w-2 bg-slate-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* System Tray & Exit */}
          <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums text-[11px] text-slate-300">
            <button
              type="button"
              onClick={() => openOrFocusApp('hwmonitor')}
              className="hidden lg:flex items-center gap-2 px-2 py-1 rounded-md hover:bg-white/10 cursor-pointer"
              title="เปิด Task Manager & Thermal Monitor"
            >
              <span className={thermal.cpuTempC >= 88 ? 'text-rose-400 font-bold' : 'text-sky-300'}>
                CPU {thermal.cpuTempC.toFixed(0)}°C
              </span>
              <span className="text-white/25">·</span>
              <span className={pcOsProfile.isRamConstrained ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                RAM {pcOsProfile.ramUsagePct}%
              </span>
            </button>
            <span className="text-white font-bold">{timeStr}</span>
            <button
              type="button"
              data-testid="pc-os-btn-close"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              ปิดจอคอม
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
