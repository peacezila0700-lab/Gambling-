import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CandlestickChart,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Dices,
  FastForward,
  Home,
  Moon,
  PackageOpen,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GpsTarget, OpenWorld3D, OpenWorldInteractEvent } from './components/three/OpenWorld3D';
import { CityLandmarkId } from './components/three/cityBuilders';
import { TradingApp } from './components/apps/TradingApp';
import { PolymarketApp } from './components/apps/PolymarketApp';
import { GachaTcgApp } from './components/apps/GachaTcgApp';
import { LifeHubApp } from './components/apps/LifeHubApp';
import { CasinoTerminalApp } from './components/apps/CasinoTerminalApp';
import { CityTabId, LifestyleCityApp } from './components/apps/LifestyleCityApp';
import { OriginSelectModal } from './components/apps/OriginSelectModal';
import { LifeEventPopup } from './components/apps/LifeEventPopup';
import { SmartphoneOS } from './components/apps/SmartphoneOS';
import { InteractionPanelKind, WorldInteractionPanel } from './components/apps/WorldInteractionPanel';
import {
  bustPlayerInCity,
  registerStolenCarFromCity,
  resolveBitLifeEvent,
} from './sim/bitlifeEngine';
import {
  computeNetWorth,
  computeTotalDebt,
  createInitialLifeState,
  sleepToNextDay,
  tickSimulation,
} from './sim/lifeEngine';
import {
  applyVehicleCollision,
  applyVehicleDriveTick,
  completeGigMission,
  ShowroomCarDef,
} from './sim/worldSimEngine';
import {
  clearLifeState,
  formatClock,
  formatUsd,
  loadLifeState,
  saveLifeState,
} from './sim/storage';
import { ActiveGigMission, EndingType, LifeOrigin, LifeSimState, WorldZoneId } from './sim/types';
import { soundEngine } from './game/sound';
import { worldAudio } from './game/worldAudio';

type ActiveAppId = null | 'trading' | 'polymarket' | 'gacha' | 'casino' | 'life' | 'citylife';
type TimeSpeed = 0 | 1 | 3;

const ZONE_LABELS: Record<WorldZoneId, string> = {
  city: '🏙️ เมือง 3D',
  home: '🏠 บ้านพัก 3D',
  diner: '🍜 ร้านอาหาร 3D',
  mart: '🏪 มินิมาร์ท 24 ชม.',
  office: '🏢 ออฟฟิศ Wall St.',
  showroom: '🏎️ โชว์รูมรถ 3D',
};

const APP_TITLES: Record<Exclude<ActiveAppId, null>, string> = {
  trading: 'TERMINAL · 24 หุ้นโลก/ไทย · OHLC แท่งเทียน · Short · 14 คริปโต 125x',
  polymarket: 'POLYMARKET · ตลาดทายผลเหตุการณ์ YES / NO',
  gacha: 'VAULT · สุ่ม CS2 (x1/x5/x10) & การ์ด TCG ส่งเกรด PSA ยกชุด',
  casino: 'ROYAL SALON · คาสิโนสด CSPRNG ครบ 24 เกม (ป๊อกเด้ง · ไฮโล · แทงบอล · ALL-IN)',
  life: 'LIFE & BANK · ทรัพย์สิน โรงรับจำนำ เพื่อน หนี้สิน และงานประจำ',
  citylife: 'BITLIFE & CITY · เที่ยว คลับ ความรัก เรียน งาน โลกมืด และโรงรถ',
};

const ENDING_TITLES: Record<Exclude<EndingType, null>, { badge: string; title: string; color: string }> = {
  billionaire: { badge: 'LEGENDARY ENDING · มหาเศรษฐี', title: 'ตำนานแห่งความมั่งคั่ง ($5M+)', color: 'text-amber-300' },
  tycoon: { badge: 'TYCOON ENDING', title: 'เจ้าสัวธุรกิจและการลงทุน', color: 'text-emerald-300' },
  happy_family: { badge: 'GOLDEN ENDING · ชีวิตสมบูรณ์แบบ', title: 'ครอบครัวอบอุ่น & มั่งคั่งขาวสะอาด', color: 'text-fuchsia-300' },
  kingpin: { badge: 'UNDERWORLD ENDING · เจ้าพ่อโลกมืด', title: 'ผู้ครองอิทธิพลสูงสุดแห่งมหานคร', color: 'text-rose-400' },
  prison_lifer: { badge: 'PRISON ENDING', title: 'สิ้นสุดอิสรภาพหลังลูกกรง', color: 'text-rose-400' },
  health_collapse: { badge: 'HEALTH ENDING', title: 'ร่างกายพังทลายจากความเครียดและอดอาหาร', color: 'text-rose-400' },
  bankrupt: { badge: 'GAME OVER · ล้มละลาย', title: 'จุดจบของวงจรหนี้และการพนัน', color: 'text-rose-400' },
};

export default function App() {
  const [simState, setSimState] = useState<LifeSimState>(loadLifeState);
  const [currentZone, setCurrentZone] = useState<WorldZoneId>('city');
  const [activeApp, setActiveApp] = useState<ActiveAppId>(null);
  const [interactionPanel, setInteractionPanel] = useState<InteractionPanelKind>(null);
  const [phoneOpen, setPhoneOpen] = useState<boolean>(false);
  const [gpsWaypoint, setGpsWaypoint] = useState<GpsTarget | null>(null);
  const [testDriveCar, setTestDriveCar] = useState<ShowroomCarDef | null>(null);
  const [eatingAnimSeq, setEatingAnimSeq] = useState<number>(0);
  const [workingAnimSeq, setWorkingAnimSeq] = useState<number>(0);

  const [lifeTab, setLifeTab] = useState<'assets' | 'career' | 'friends' | 'loans'>('assets');
  const [cityTab, setCityTab] = useState<CityTabId>('lifestyle');
  const [timeSpeed, setTimeSpeed] = useState<TimeSpeed>(1);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [showOriginModal, setShowOriginModal] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 4500);
  }, []);

  useEffect(() => {
    saveLifeState(simState);
  }, [simState]);

  useEffect(() => {
    document.body.dataset.state =
      simState.bankrupt || simState.endingType
        ? 'gameover'
        : activeApp
        ? 'app'
        : interactionPanel
        ? 'interact'
        : currentZone;
  }, [simState.bankrupt, simState.endingType, activeApp, interactionPanel, currentZone]);

  // Automatic real-time life, market clock & active gig elapsed timer
  useEffect(() => {
    if (timeSpeed === 0 || simState.bankrupt || simState.endingType) return;
    const intervalMs = timeSpeed === 3 ? 1100 : 2800;
    const hoursPerTick = timeSpeed === 3 ? 0.6 : 0.3;
    const id = window.setInterval(() => {
      setSimState((prev) => {
        const next = tickSimulation(prev, hoursPerTick);
        if (next.activeGig) {
          return {
            ...next,
            activeGig: {
              ...next.activeGig,
              elapsedSec: next.activeGig.elapsedSec + Math.round(intervalMs / 1000),
            },
          };
        }
        return next;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [timeSpeed, simState.bankrupt, simState.endingType]);

  const netWorth = useMemo(() => computeNetWorth(simState), [simState]);
  const totalDebt = useMemo(() => computeTotalDebt(simState), [simState]);
  const unreadCount = useMemo(
    () => simState.messages.filter((m) => !m.read && (m.urgent || m.category !== 'market')).length,
    [simState.messages]
  );

  const activeVehicle = useMemo(() => {
    return (
      simState.vehicles.find((v) => v.id === simState.activeVehicleId) ??
      simState.vehicles[0] ?? {
        id: 'rental_default',
        modelId: 'eco_compact',
        nameTh: 'รถเช่าในเมือง (Eco Compact)',
        colorHex: '#64748b',
        topSpeed: 22,
        value: 5000,
        stolen: false,
        fuel: 100,
        health: 100,
        hasSpoiler: false,
        nitroLevel: 0,
        hotCar: false,
      }
    );
  }, [simState.vehicles, simState.activeVehicleId]);

  const openApp = useCallback(
    (
      app: Exclude<ActiveAppId, null>,
      subLifeTab?: 'assets' | 'career' | 'friends' | 'loans',
      subCityTab?: CityTabId
    ) => {
      soundEngine.playChip();
      setPhoneOpen(false);
      setInteractionPanel(null);
      if (subLifeTab) setLifeTab(subLifeTab);
      if (subCityTab) setCityTab(subCityTab);
      if (app === 'life') {
        setSimState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) => ({ ...m, read: true })),
        }));
      }
      setActiveApp(app);
    },
    []
  );

  const handleCloseApp = useCallback(() => {
    setActiveApp(null);
  }, []);

  const handleSleepNextDay = useCallback(() => {
    soundEngine.playWin(false);
    setSimState((prev) => {
      const slept = sleepToNextDay(prev);
      const nextWeather = Math.random() < 0.28 ? 'rain' : 'clear';
      return { ...slept, weather: nextWeather };
    });
    showToast('นอนพักผ่อนเต็มอิ่ม เข้าสู่วันใหม่แล้ว! พลังงานฟื้นเต็ม');
  }, [showToast]);

  const handleOpenLandmarkAction = useCallback(
    (id: CityLandmarkId) => {
      if (id === 'casino') {
        openApp('casino');
      } else if (id === 'gas_garage') {
        soundEngine.playChip();
        setInteractionPanel({ type: 'gas_garage' });
      } else if (id === 'underworld') {
        openApp('citylife', undefined, 'crime');
      } else if (id === 'home' || id === 'diner' || id === 'mart' || id === 'office' || id === 'showroom') {
        setCurrentZone(id);
      }
    },
    [openApp]
  );

  const handleWorldInteract = useCallback(
    (evt: OpenWorldInteractEvent) => {
      soundEngine.playChip();
      setPhoneOpen(false);
      if (evt.type === 'landmark_app' && evt.landmarkId) {
        handleOpenLandmarkAction(evt.landmarkId);
        return;
      }
      if (evt.type === 'interior_action' && evt.actionId) {
        const aid = evt.actionId;
        if (aid === 'home_bed') {
          handleSleepNextDay();
        } else if (aid === 'home_pc') {
          openApp('trading');
        } else if (aid === 'home_wardrobe') {
          setInteractionPanel({ type: 'home_wardrobe' });
        } else if (aid === 'home_fridge') {
          setInteractionPanel({ type: 'home_fridge' });
        } else if (aid === 'diner_counter') {
          setInteractionPanel({ type: 'diner_counter' });
        } else if (aid === 'mart_counter') {
          setInteractionPanel({ type: 'mart_counter' });
        } else if (aid === 'office_desk') {
          setInteractionPanel({ type: 'office_desk' });
        } else if (aid.startsWith('showroom_car_')) {
          const idx = Number(aid.replace('showroom_car_', ''));
          setInteractionPanel({ type: 'showroom_car', carIndex: Number.isNaN(idx) ? 0 : idx });
        }
      }
    },
    [handleOpenLandmarkAction, handleSleepNextDay, openApp]
  );

  const handleStealCityCar = useCallback(
    (carNameTh: string, colorHex: string, topSpeed: number, estValue: number) => {
      soundEngine.playWin(false);
      setSimState((prev) => {
        const next = registerStolenCarFromCity(prev, carNameTh, colorHex, topSpeed, estValue);
        return {
          ...next,
          crime: {
            ...next.crime,
            heatLevel: Math.min(100, (next.crime.heatLevel ?? 0) + 35),
          },
        };
      });
      showToast(`ขโมยรถ "${carNameTh}" สำเร็จ! ตำรวจไล่ล่า (+2⭐ · Heat +35%) รีบไปพ่นสีที่อู่!`);
    },
    [showToast]
  );

  const handleBustedByPolice = useCallback(() => {
    soundEngine.playLose();
    setSimState((prev) => bustPlayerInCity(prev));
    setCurrentZone('home');
    setCityTab('crime');
    setActiveApp('citylife');
    showToast('โดนตำรวจจับกุมกลางเมือง! ถูกปรับเงินและส่งตัวเข้าเรือนจำ');
  }, [showToast]);

  const handleVehicleFuelTick = useCallback((speedRatio: number, dtSec: number) => {
    setSimState((prev) => {
      const targetId = prev.activeVehicleId ?? prev.vehicles[0]?.id;
      if (!targetId) return prev;
      return {
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === targetId ? applyVehicleDriveTick(v, speedRatio, dtSec) : v
        ),
      };
    });
  }, []);

  const handleVehicleCrash = useCallback((impactForce: number) => {
    setSimState((prev) => {
      const targetId = prev.activeVehicleId ?? prev.vehicles[0]?.id;
      if (!targetId) return prev;
      return {
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === targetId ? applyVehicleCollision(v, impactForce) : v
        ),
      };
    });
  }, []);

  const handleGigPhaseUpdate = useCallback((nextGig: ActiveGigMission) => {
    setSimState((prev) => ({ ...prev, activeGig: nextGig }));
  }, []);

  const handleGigComplete = useCallback(
    (completedGig: ActiveGigMission) => {
      setSimState((prev) => {
        const res = completeGigMission(prev, completedGig);
        showToast(res.message);
        return res.state;
      });
      setGpsWaypoint(null);
    },
    [showToast]
  );

  const handleStartTestDrive = useCallback(
    (car: ShowroomCarDef) => {
      setTestDriveCar(car);
      setCurrentZone('city');
      showToast(`เริ่มทดลองขับ ${car.nameTh} บนถนนจริง 45 วินาที!`);
    },
    [showToast]
  );

  const handleEndTestDrive = useCallback(() => {
    setTestDriveCar(null);
    setCurrentZone('showroom');
    showToast('จบการทดลองขับ กลับเข้าสู่โชว์รูมรถ 3D แล้ว');
  }, [showToast]);

  const handleCasinoAdjustCash = useCallback((delta: number) => {
    setSimState((prev) => ({
      ...prev,
      cash: Math.max(0, Math.round(prev.cash + delta)),
    }));
  }, []);

  const handleCasinoRecordRound = useCallback((netProfit: number) => {
    setSimState((prev) => {
      const tiltDelta = netProfit < -1000 ? 14 : netProfit < 0 ? 7 : -6;
      return {
        ...prev,
        stress: Math.max(0, Math.min(100, prev.stress + (netProfit < 0 ? 3 : -1))),
        stats: {
          ...prev.stats,
          tilt: Math.max(0, Math.min(100, prev.stats.tilt + tiltDelta)),
          happiness: Math.max(0, Math.min(100, prev.stats.happiness + (netProfit > 0 ? 2 : -2))),
        },
        casinoStats: {
          roundsPlayed: prev.casinoStats.roundsPlayed + 1,
          netProfit: Math.round(prev.casinoStats.netProfit + netProfit),
        },
      };
    });
  }, []);

  const handleStartNewRunWithOrigin = useCallback((origin: LifeOrigin) => {
    clearLifeState();
    setSimState(createInitialLifeState(origin));
    setActiveApp(null);
    setInteractionPanel(null);
    setPhoneOpen(false);
    setTestDriveCar(null);
    setCurrentZone('city');
    setShowOriginModal(false);
    soundEngine.playChip();
  }, []);

  const handleResolveEvent = useCallback(
    (choiceId: string) => {
      setSimState((prev) => {
        const res = resolveBitLifeEvent(prev, choiceId);
        showToast(res.message);
        return res.state;
      });
    },
    [showToast]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      worldAudio.setMuted(next);
      return next;
    });
  }, []);

  const toggleWeather = useCallback(() => {
    setSimState((prev) => ({
      ...prev,
      weather: prev.weather === 'rain' ? 'clear' : 'rain',
    }));
  }, []);

  // Global keyboard shortcuts (Esc closes overlays, M toggles Smartphone)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (activeApp) handleCloseApp();
        else if (interactionPanel) setInteractionPanel(null);
        else if (phoneOpen) setPhoneOpen(false);
      } else if ((e.key === 'm' || e.key === 'M') && !activeApp && !interactionPanel && !showOriginModal) {
        e.preventDefault();
        setPhoneOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeApp, interactionPanel, phoneOpen, showOriginModal, handleCloseApp]);

  const activeEndingKey = simState.endingType ?? (simState.bankrupt ? 'bankrupt' : null);
  const endingMeta = activeEndingKey ? ENDING_TITLES[activeEndingKey] : null;
  const worldPaused = activeApp !== null || interactionPanel !== null || showOriginModal || Boolean(endingMeta);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0f15] select-none">
      {/* 1. Single Persistent Seamless 3D Open-World Engine (Outdoor City + 5 Walkable Interiors!) */}
      <OpenWorld3D
        simState={simState}
        activeVehicle={activeVehicle}
        currentZone={currentZone}
        pausedOverlay={worldPaused}
        gpsWaypoint={gpsWaypoint}
        testDriveCar={testDriveCar}
        eatingAnimSeq={eatingAnimSeq}
        workingAnimSeq={workingAnimSeq}
        holdingPhone={phoneOpen}
        onChangeZone={(z) => {
          if (simState.crime.inPrisonDays > 0 && z === 'city') {
            showToast('คุณกำลังติดคุกอยู่! ต้องรอพ้นโทษหรือประกันตัวก่อนออกเมือง');
            return;
          }
          setCurrentZone(z);
        }}
        onInteract={handleWorldInteract}
        onStealNpcCar={handleStealCityCar}
        onBustedByPolice={handleBustedByPolice}
        onVehicleFuelTick={handleVehicleFuelTick}
        onVehicleCrash={handleVehicleCrash}
        onGigPhaseUpdate={handleGigPhaseUpdate}
        onGigComplete={handleGigComplete}
        onEndTestDrive={handleEndTestDrive}
        onTalkToNpc={() => {
          const r = Math.random();
          soundEngine.playChip();
          if (r < 0.45 && simState.stocks.length > 0) {
            const pick = simState.stocks[Math.floor(Math.random() * simState.stocks.length)];
            const dir = pick.regime === 'bull' ? 'กำลังวิ่งแรงน่าจับตา' : pick.regime === 'bear' ? 'กำลังลงหนักน่าดักช้อนหรือชอร์ต' : 'มีโวลุ่มสถาบันเข้าเก็บ';
            showToast(`💬 ชาวเมืองกระซิบข่าววงใน: "ได้ยินโบรคเกอร์พูดถึงหุ้น ${pick.symbol} (${pick.nameTh}) ${dir} นะ!"`);
          } else if (r < 0.75) {
            setSimState((prev) => ({
              ...prev,
              stress: Math.max(0, prev.stress - 4),
              stats: { ...prev.stats, happiness: Math.min(100, prev.stats.happiness + 5) },
            }));
            showToast('💬 ชวนชาวเมืองคุยถูกคอ! อารมณ์ดีขึ้น (+ความสุข 5, -ความเครียด 4)');
          } else {
            const win = Math.random() < 0.52;
            const delta = win ? 250 : -120;
            setSimState((prev) => ({
              ...prev,
              cash: Math.max(0, prev.cash + delta),
            }));
            showToast(
              win
                ? '🎲 ชาวเมืองท้าทอยเหรียญข้างถนน — คุณทายถูก! รับเงินสดทันที +$250'
                : '🎲 ชาวเมืองท้าทอยเหรียญข้างถนน — เสียพนันข้างทาง -$120!'
            );
          }
        }}
        onToast={showToast}
      />

      {/* Global Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-45 px-4 py-2 rounded-xl bg-[#101928] border border-[#d4af37] text-xs sm:text-sm font-bold text-[#fde68a] shadow-2xl max-w-[92vw] text-center">
          {toastMsg}
        </div>
      )}

      {/* 2. Minimal Top Architectural HUD (No backdrop-blur over WebGL) */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-20 p-2 sm:p-3 flex flex-wrap items-start justify-between gap-2">
        {/* Left: Day / Clock / Current 3D Zone / Vitals / Time Speed */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 bg-[#0e131c]/95 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-lg">
          <div>
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="font-mono-num text-xs sm:text-sm font-bold text-[#f5f0e6]" data-testid="hud-day-clock">
                วันที่ {simState.day} · {formatClock(simState.hour)}
              </span>
              <span className="text-[11px] font-bold text-[#e6c767]" data-testid="hud-zone">
                {ZONE_LABELS[currentZone]}
              </span>
              {simState.crime.wantedLevel > 0 && (
                <span className="text-[11px] font-extrabold text-amber-300" data-testid="hud-wanted">
                  {'⭐'.repeat(simState.crime.wantedLevel)}
                </span>
              )}
              {(simState.crime.heatLevel ?? 0) > 15 && (
                <span className="text-[10px] font-bold text-rose-400">
                  🔥Heat {simState.crime.heatLevel}%
                </span>
              )}
              {simState.crime.inPrisonDays > 0 && (
                <button
                  type="button"
                  onClick={() => openApp('citylife', undefined, 'crime')}
                  className="px-1.5 py-0.5 rounded bg-rose-700 text-white text-[10px] font-extrabold cursor-pointer"
                >
                  ⛓️ คุก ({simState.crime.inPrisonDays}d)
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5 mt-0.5 text-[10px] sm:text-[11px] text-[#94a3b8]">
              <span>⚡{simState.energy}%</span>
              <span className={simState.stats.hunger < 25 ? 'text-rose-400 font-bold' : ''}>
                🍜{simState.stats.hunger}%
              </span>
              <span className={simState.stress > 70 ? 'text-rose-400 font-semibold' : ''}>
                🧠{simState.stress}%
              </span>
              <span className="hidden sm:inline">❤️{simState.stats.health}%</span>
            </div>
          </div>

          <div className="h-7 w-px bg-white/10 hidden sm:block" />

          {/* Time Speed + Sleep */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTimeSpeed(0)}
              title="หยุดเวลา"
              aria-label="หยุดเวลา"
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                timeSpeed === 0 ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#17202d] text-[#cbd5e1] hover:bg-[#223044]'
              }`}
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimeSpeed(1)}
              title="ความเร็วปกติ 1x"
              aria-label="ความเร็วปกติ 1x"
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                timeSpeed === 1 ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#17202d] text-[#cbd5e1] hover:bg-[#223044]'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTimeSpeed(3)}
              title="เร่งเวลา 3x"
              aria-label="เร่งเวลา 3x"
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                timeSpeed === 3 ? 'bg-[#d4af37] text-[#0b0f15]' : 'bg-[#17202d] text-[#cbd5e1] hover:bg-[#223044]'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSleepNextDay}
              data-testid="btn-sleep-day"
              title="นอนข้ามวัน"
              className="ml-0.5 px-2 h-6 sm:h-7 rounded-lg bg-[#1d2838] hover:bg-[#28384e] border border-white/10 text-[11px] font-semibold text-[#f5f0e6] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Moon className="w-3.5 h-3.5 text-[#e6c767]" />
              <span className="hidden md:inline">นอนข้ามวัน</span>
            </button>
          </div>
        </div>

        {/* Right: Cash, Net Worth, Weather, Mute, Origin Reset */}
        <div className="pointer-events-auto flex items-center gap-2 bg-[#0e131c]/95 border border-white/12 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-lg">
          <div className="flex items-center gap-2.5 sm:gap-3.5 font-mono-num">
            <div>
              <div className="text-[10px] text-[#94a3b8]">เงินสด</div>
              <div className="text-xs sm:text-sm font-bold text-[#f5f0e6]" data-testid="hud-cash">
                {formatUsd(simState.cash)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#94a3b8]">สุทธิ</div>
              <div
                className={`text-xs sm:text-sm font-bold ${netWorth >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                data-testid="hud-networth"
              >
                {formatUsd(netWorth)}
              </div>
            </div>
            {totalDebt > 0 && (
              <div className="hidden md:block">
                <div className="text-[10px] text-rose-300">หนี้</div>
                <div className="text-xs font-bold text-rose-400">{formatUsd(totalDebt)}</div>
              </div>
            )}
          </div>

          <div className="h-6 w-px bg-white/10" />

          <button
            type="button"
            onClick={toggleWeather}
            title={simState.weather === 'rain' ? 'สลับเป็นแดดออก' : 'สลับเป็นฝนตก'}
            aria-label="สลับสภาพอากาศ"
            className="w-7 h-7 rounded-lg bg-[#17202d] hover:bg-[#223044] text-[#cbd5e1] flex items-center justify-center cursor-pointer"
          >
            {simState.weather === 'rain' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
            className="w-7 h-7 rounded-lg bg-[#17202d] hover:bg-[#223044] text-[#cbd5e1] flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowOriginModal(true)}
            data-testid="btn-new-origin"
            title="เลือกต้นกำเนิด / เริ่มชีวิตใหม่"
            aria-label="เลือกต้นกำเนิดเริ่มชีวิตใหม่"
            className="w-7 h-7 rounded-lg bg-[#17202d] hover:bg-rose-900/60 text-[#cbd5e1] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 3. Compact Bottom Control Dock (Seamless City/Home Switch + Smartphone OS + All 16 Casino Games & Apps) */}
      {!worldPaused && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 max-w-[96vw] ${
            dockCollapsed ? 'bottom-1.5' : 'bottom-2.5 sm:bottom-3'
          }`}
        >
          <div className="flex justify-center mb-1">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="px-2.5 py-0.5 rounded-t-lg bg-[#0e131c]/95 border border-b-0 border-white/12 text-[10px] font-medium text-[#cbd5e1] hover:text-white flex items-center gap-1 cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3 h-3" /> แสดงแถบเมนู
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" /> ซ่อนแถบ
                </>
              )}
            </button>
          </div>

          {!dockCollapsed && (
            <nav
              aria-label="แถบคำสั่งหลักและสมาร์ทโฟน"
              className="bg-[#0e131c]/95 border border-white/15 rounded-2xl p-1.5 sm:px-2.5 sm:py-1.5 shadow-2xl flex items-center gap-1.5 overflow-x-auto max-w-[96vw]"
            >
              {/* In-Game FiveM Smartphone OS Button */}
              <button
                type="button"
                data-testid="dock-smartphone"
                onClick={() => {
                  setPhoneOpen((v) => !v);
                  setSimState((prev) => ({
                    ...prev,
                    messages: prev.messages.map((m) => ({ ...m, read: true })),
                  }));
                }}
                className={`relative px-2.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  phoneOpen
                    ? 'bg-sky-500 text-white'
                    : 'bg-sky-700 hover:bg-sky-600 text-white'
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>มือถือ (M)</span>
                {unreadCount > 0 && (
                  <span className="px-1 py-0.2 rounded bg-rose-600 text-[10px] font-mono-num">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Quick Home 3D <-> City 3D Switch */}
              <button
                type="button"
                data-testid="dock-toggle-home"
                onClick={() => {
                  soundEngine.playChip();
                  setCurrentZone((z) => (z === 'home' ? 'city' : 'home'));
                }}
                className="px-2.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {currentZone === 'home' ? (
                  <>
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>ออกเมือง 3D</span>
                  </>
                ) : (
                  <>
                    <Home className="w-4 h-4 shrink-0" />
                    <span>เข้าบ้าน 3D</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="dock-trading"
                onClick={() => openApp('trading')}
                className="px-2.5 py-2 rounded-xl bg-[#16202e] hover:bg-[#1f2d40] border border-white/10 text-xs font-semibold text-[#f5f0e6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CandlestickChart className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>หุ้น·คริปโต</span>
              </button>

              <button
                type="button"
                data-testid="dock-casino"
                onClick={() => openApp('casino')}
                className="px-2.5 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-xs font-extrabold text-[#0b0f15] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Dices className="w-4 h-4 shrink-0" />
                <span>คาสิโน 24 เกม</span>
              </button>

              <button
                type="button"
                data-testid="dock-polymarket"
                onClick={() => openApp('polymarket')}
                className="px-2.5 py-2 rounded-xl bg-[#16202e] hover:bg-[#1f2d40] border border-white/10 text-xs font-semibold text-[#f5f0e6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Scale className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Polymarket</span>
              </button>

              <button
                type="button"
                data-testid="dock-gacha"
                onClick={() => openApp('gacha')}
                className="px-2.5 py-2 rounded-xl bg-[#16202e] hover:bg-[#1f2d40] border border-white/10 text-xs font-semibold text-[#f5f0e6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <PackageOpen className="w-4 h-4 text-amber-400 shrink-0" />
                <span>กาชา</span>
              </button>

              <button
                type="button"
                data-testid="dock-citylife"
                onClick={() => openApp('citylife', undefined, 'lifestyle')}
                className="px-2.5 py-2 rounded-xl bg-[#221630] hover:bg-[#2f1e42] border border-fuchsia-500/35 text-xs font-bold text-fuchsia-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-fuchsia-400 shrink-0" />
                <span>BitLife·รัก·โลกมืด</span>
              </button>
            </nav>
          )}
        </div>
      )}

      {/* 4. Compact Slide-Up FiveM Smartphone OS (Does not obscure 3D scene!) */}
      {phoneOpen && !worldPaused && (
        <SmartphoneOS
          state={simState}
          currentZone={currentZone}
          onUpdateState={setSimState}
          onClose={() => setPhoneOpen(false)}
          onSetGps={setGpsWaypoint}
          onEnterZone={(z) => setCurrentZone(z)}
          onOpenMajorApp={(app) => openApp(app)}
          onOpenLandmarkAction={handleOpenLandmarkAction}
          onToast={showToast}
        />
      )}

      {/* 5. Contextual Interior / Garage / Showroom Interaction Modal */}
      {interactionPanel && !activeApp && (
        <WorldInteractionPanel
          panel={interactionPanel}
          state={simState}
          activeVehicle={activeVehicle}
          onUpdateState={setSimState}
          onClose={() => setInteractionPanel(null)}
          onStartDinerEatAnim={() => setEatingAnimSeq((s) => s + 1)}
          onStartOfficeWorkAnim={() => setWorkingAnimSeq((s) => s + 1)}
          onStartTestDrive={handleStartTestDrive}
          onOpenTrading={() => openApp('trading')}
          onToast={showToast}
        />
      )}

      {/* 6. Major OS App Window Overlay (Trading, Polymarket, Gacha, 16 Casino Games, BitLife, Bank/Loans) */}
      {activeApp && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/80 p-2 sm:p-5 pt-18 sm:pt-20"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-6xl max-h-[86vh] flex flex-col bg-[#0d121a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
            <div className="shrink-0 bg-[#121925] border-b border-white/10 px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="font-mono-num text-xs sm:text-sm font-bold text-[#e6c767] truncate">
                {APP_TITLES[activeApp]}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden lg:flex items-center gap-1 mr-2">
                  {(
                    [
                      ['trading', 'เทรด/พันธบัตร'],
                      ['polymarket', 'Polymarket'],
                      ['gacha', 'กาชา/PSA'],
                      ['casino', 'คาสิโน 24 เกม'],
                      ['citylife', 'BitLife/โลกมืด'],
                      ['life', 'จำนำ/หนี้'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => openApp(id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        activeApp === id
                          ? 'bg-white/15 text-white'
                          : 'text-[#94a3b8] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCloseApp}
                  data-testid="btn-close-app"
                  aria-label="ปิดหน้าต่างกลับโลก 3D"
                  className="px-2.5 py-1.5 rounded-lg bg-[#1d2736] hover:bg-rose-700 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">กลับโลก 3D</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 select-text">
              {activeApp === 'trading' && (
                <TradingApp state={simState} onUpdateState={setSimState} />
              )}
              {activeApp === 'polymarket' && (
                <PolymarketApp state={simState} onUpdateState={setSimState} />
              )}
              {activeApp === 'gacha' && (
                <GachaTcgApp state={simState} onUpdateState={setSimState} />
              )}
              {activeApp === 'life' && (
                <LifeHubApp
                  state={simState}
                  initialTab={lifeTab}
                  onUpdateState={setSimState}
                  onSleepNextDay={handleSleepNextDay}
                />
              )}
              {activeApp === 'citylife' && (
                <LifestyleCityApp
                  state={simState}
                  initialTab={cityTab}
                  onUpdateState={setSimState}
                  onOpenCity3D={() => {
                    setActiveApp(null);
                    setCurrentZone('city');
                  }}
                />
              )}
              {activeApp === 'casino' && (
                <CasinoTerminalApp
                  cash={simState.cash}
                  tilt={simState.stats.tilt}
                  onAdjustCash={handleCasinoAdjustCash}
                  onRecordRound={handleCasinoRecordRound}
                  onOpenEmergencyFunds={() => openApp('life', 'assets')}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. BitLife Daily Random Event Decision Popup */}
      {simState.pendingEvent && !worldPaused && !phoneOpen && (
        <LifeEventPopup event={simState.pendingEvent} onChoose={handleResolveEvent} />
      )}

      {/* 8. Origin Selector Modal */}
      {showOriginModal && (
        <OriginSelectModal
          onSelectOrigin={handleStartNewRunWithOrigin}
          onCancel={() => setShowOriginModal(false)}
        />
      )}

      {/* 9. Multiple Endings / Game Over Modal */}
      {endingMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="max-w-md w-full bg-[#12161e] border border-[#d4af37]/50 rounded-2xl p-6 text-[#f5f0e6]">
            <div className={`text-xs font-mono-num font-extrabold ${endingMeta.color}`}>
              {endingMeta.badge}
            </div>
            <h2 className="text-xl font-bold mt-1">{endingMeta.title}</h2>
            <p className="text-xs text-[#cbd5e1] mt-2 leading-relaxed">{simState.endedReason}</p>
            <div className="mt-4 bg-[#0b0f15] border border-white/10 rounded-xl p-3.5 space-y-1.5 text-xs font-mono-num">
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">อยู่รอดทั้งหมด</span>
                <span>{simState.day} วัน (อายุ {simState.stats.ageYears} ปี)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">สินทรัพย์สุทธิสูงสุด</span>
                <span className="text-emerald-400">{formatUsd(simState.peakNetWorth)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">What-If (ถ้าไม่เล่นพนันเลย)</span>
                <span className="text-sky-300">
                  {formatUsd(simState.whatIfHistory[simState.whatIfHistory.length - 1] ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">รายได้เงินเดือน + ปันผล/ค่าเช่าสะสม</span>
                <span>{formatUsd(simState.totalSalaryEarned + simState.totalPassiveEarned)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">กำไร/ขาดทุนจากคาสิโน</span>
                <span className={simState.casinoStats.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {formatUsd(simState.casinoStats.netProfit, true)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowOriginModal(true)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e5c252] text-[#0b0f15] font-bold text-sm cursor-pointer"
            >
              เลือกต้นกำเนิดเริ่มชีวิตใหม่
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
