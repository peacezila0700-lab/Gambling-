import React, { useEffect, useRef, useState } from 'react';
import {
  DuelSpinResult,
  OlympusCell,
  OlympusSpinResult,
  OlympusSymId,
  PgCell,
  PgSpinResult,
  spinDuelReels,
  spinOlympus1000,
  spinPgCascade,
} from '../../game/slotsPro';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { SlotSymbolArt } from '../SlotSymbolArt';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';
import {
  getSlotCelebrationTier,
  SlotProControlStrip,
  SlotWinCelebrationOverlay,
} from './SlotProEffects';

const MAX_BONUS_SPINS = 24;

const OLYMPUS_LABEL: Record<OlympusSymId, { icon: string; bg: string; name: string }> = {
  crown: { icon: '👑', bg: 'bg-[#3B2A0A] border-[#F59E0B]', name: 'มงกุฎ' },
  hourglass: { icon: '⏳', bg: 'bg-[#2E1F0F] border-[#D4AF37]/60', name: 'นาฬิกาทราย' },
  ring: { icon: '💍', bg: 'bg-[#2A1B2E] border-[#C084FC]/60', name: 'แหวน' },
  chalice: { icon: '🏆', bg: 'bg-[#1F2430] border-[#93C5FD]/50', name: 'จอกทอง' },
  ruby: { icon: '♦️', bg: 'bg-[#361116] border-[#F87171]/60', name: 'ทับทิม' },
  amethyst: { icon: '🟣', bg: 'bg-[#2E1065] border-[#C084FC]/60', name: 'อเมทิสต์' },
  topaz: { icon: '🔶', bg: 'bg-[#3B2608] border-[#FBBF24]/60', name: 'บุษราคัม' },
  emerald: { icon: '💚', bg: 'bg-[#083324] border-[#34D399]/50', name: 'มรกต' },
  sapphire: { icon: '🔷', bg: 'bg-[#0F2442] border-[#60A5FA]/50', name: 'ไพลิน' },
  scatter: { icon: '⚡', bg: 'bg-[#451A03] border-[#FBBF24]', name: 'ซุส Scatter' },
  orb: { icon: '🔮', bg: 'bg-[#3B0764] border-[#E879F9]', name: 'ลูกแก้วคูณ' },
};

const OlympusSymbolSvg: React.FC<{ sym: OlympusSymId }> = ({ sym }) => {
  switch (sym) {
    case 'crown':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-[0_2px_4px_rgba(245,158,11,0.5)]">
          <path d="M5 29L8 12l8 8 4-11 4 11 8-8 3 17H5z" fill="url(#olGold)" stroke="#fef3c7" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="6" y="29" width="28" height="5" rx="2" fill="#d97706" stroke="#fde68a" strokeWidth="1.2" />
          <circle cx="20" cy="24" r="2.2" fill="#ef4444" />
          <defs><linearGradient id="olGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fef08a"/><stop offset="100%" stopColor="#d97706"/></linearGradient></defs>
        </svg>
      );
    case 'hourglass':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9">
          <rect x="10" y="5" width="20" height="3.5" rx="1.5" fill="#fbbf24" />
          <rect x="10" y="31.5" width="20" height="3.5" rx="1.5" fill="#fbbf24" />
          <path d="M12 8.5h16L21.5 20 28 31.5H12L18.5 20 12 8.5z" fill="#78350f" fillOpacity="0.65" stroke="#fde68a" strokeWidth="1.5" />
          <path d="M15 29.5h10L20 22l-5 7.5z" fill="#f59e0b" />
        </svg>
      );
    case 'ring':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9">
          <circle cx="20" cy="23" r="10" fill="none" stroke="#f59e0b" strokeWidth="4" />
          <polygon points="20,5 26,12 20,17 14,12" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.3" />
        </svg>
      );
    case 'chalice':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9">
          <path d="M11 8h18v7a9 9 0 0 1-18 0V8z" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.4" />
          <rect x="18" y="24" width="4" height="7" fill="#d97706" />
          <rect x="12" y="31" width="16" height="4" rx="1.5" fill="#b45309" />
          <circle cx="20" cy="14" r="2.2" fill="#38bdf8" />
        </svg>
      );
    case 'scatter':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]">
          <polygon points="23,4 9,22 19,22 17,36 31,17 21,17" fill="#fde047" stroke="#fffbeb" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'orb':
      return (
        <svg viewBox="0 0 40 40" className="w-7 h-7 sm:w-8 sm:h-8 drop-shadow-[0_0_8px_rgba(232,121,249,0.75)]">
          <circle cx="20" cy="20" r="13" fill="#a21caf" stroke="#f5d0fe" strokeWidth="2" />
          <circle cx="15.5" cy="14.5" r="4" fill="#fae8ff" fillOpacity="0.65" />
        </svg>
      );
    case 'ruby':
    case 'amethyst':
    case 'topaz':
    case 'emerald':
    case 'sapphire': {
      const gemPalette: Record<string, [string, string, string]> = {
        ruby: ['#f43f5e', '#9f1239', '#ffe4e6'],
        amethyst: ['#c084fc', '#6b21a8', '#f3e8ff'],
        topaz: ['#fbbf24', '#b45309', '#fef3c7'],
        emerald: ['#34d399', '#047857', '#d1fae5'],
        sapphire: ['#60a5fa', '#1d4ed8', '#dbeafe'],
      };
      const [light, dark, stroke] = gemPalette[sym];
      return (
        <svg viewBox="0 0 40 40" className="w-7 h-7 sm:w-8 sm:h-8">
          <polygon points="20,5 33,15 28,33 12,33 7,15" fill={dark} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="20,5 28,15 20,27 12,15" fill={light} fillOpacity="0.88" />
        </svg>
      );
    }
  }
};

// ==================== 1. OLYMPUS 1000 (6x5 Virtual Reels + 9 Regular Syms + 15,000x Cap) ====================

export const Olympus1000Cabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [bet, setBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [anteBet, setAnteBet] = useState<boolean>(false);
  const [freeSpinsLeft, setFreeSpinsLeft] = useState<number>(0);
  const [accumMult, setAccumMult] = useState<number>(0);
  const [grid, setGrid] = useState<OlympusCell[][]>(() => spinOlympus1000(100).finalGrid);
  const [winSyms, setWinSyms] = useState<Set<OlympusSymId>>(new Set());
  const [spinning, setSpinning] = useState<boolean>(false);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState<number>(0);
  const [stopOnBonus, setStopOnBonus] = useState<boolean>(true);
  const [stoppedCols, setStoppedCols] = useState<number>(6);
  const [scatterTease, setScatterTease] = useState<boolean>(false);
  const [bigShake, setBigShake] = useState<boolean>(false);
  const [celebrationWin, setCelebrationWin] = useState<{ win: number; bet: number } | null>(null);
  const [spinSeed, setSpinSeed] = useState<number>(0);

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);
  const [banner, setBanner] = useState<string>(
    '9 สัญลักษณ์แท้ + Virtual Reel Strips · แตก 8+ ตัวไหลคอมโบ · ฟรีสปินต้องมีลูกแก้วตกถึงคูณสะสม (สูงสุด 15,000x)'
  );
  const timersRef = useRef<number[]>([]);
  const fsLeftRef = useRef<number>(0);
  const fsUsedRef = useRef<number>(0);
  const accumMultRef = useRef<number>(0);
  const superModeRef = useRef<boolean>(false);
  const spinningRef = useRef<boolean>(false);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const celebrationRef = useRef(celebrationWin);
  celebrationRef.current = celebrationWin;

  const spinCost = anteBet ? Math.round(bet * 1.25) : bet;
  const inFs = freeSpinsLeft > 0;

  useEffect(() => {
    onActiveBetChange(spinning || inFs ? bet : 0);
  }, [spinning, inFs, bet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const runSpin = (buyType?: 'normal' | 'super') => {
    if (spinningRef.current || celebrationRef.current) return;
    const currentlyInFs = fsLeftRef.current > 0;
    const cost = buyType === 'super' ? bet * 500 : buyType === 'normal' ? bet * 100 : currentlyInFs ? 0 : spinCost;
    if (bankrollRef.current < cost) {
      setAutoSpinsLeft(0);
      return;
    }

    spinningRef.current = true;
    bankrollRef.current -= cost;
    if (cost > 0) onAdjustBankroll(-cost);
    if (buyType) {
      fsUsedRef.current = 0;
      accumMultRef.current = 0;
      superModeRef.current = buyType === 'super';
      setAccumMult(0);
    } else if (currentlyInFs) {
      fsLeftRef.current = Math.max(0, fsLeftRef.current - 1);
      fsUsedRef.current += 1;
      setFreeSpinsLeft(fsLeftRef.current);
    } else {
      fsUsedRef.current = 0;
      accumMultRef.current = 0;
      superModeRef.current = false;
      setAccumMult(0);
    }
    soundEngine.playChip();
    setSpinning(true);
    setWinSyms(new Set());
    setStoppedCols(0);
    setScatterTease(false);
    setBigShake(false);
    setSpinSeed((s) => s + 1);

    const res: OlympusSpinResult = spinOlympus1000(bet, {
      anteBet,
      inFreeSpins: currentlyInFs,
      superMode: superModeRef.current,
      accumulatedMult: currentlyInFs ? accumMultRef.current : 0,
      forceBonus: buyType,
    });

    const firstGrid = res.steps[0]?.grid ?? res.finalGrid;
    const earlyScatters = firstGrid.flat().filter((c) => c.sym === 'scatter').length;
    const colStep = turbo ? 45 : 85;
    const tumbleStep = turbo ? 180 : 380;

    // Staggered column-by-column landing with reel-stop audio + scatter tease
    for (let col = 0; col < 6; col++) {
      const teaseExtra = earlyScatters >= 2 && col >= 4 ? (turbo ? 120 : 280) : 0;
      const tCol = window.setTimeout(() => {
        setStoppedCols(col + 1);
        soundEngine.playReelStop(col);
        if (earlyScatters >= 2 && col === 3) {
          setScatterTease(true);
          soundEngine.playScatterTease();
        }
      }, 60 + col * colStep + teaseExtra);
      timersRef.current.push(tCol);
    }

    const revealStart = 60 + 5 * colStep + (earlyScatters >= 2 ? (turbo ? 130 : 300) : 60);
    res.steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        setScatterTease(false);
        setStoppedCols(6);
        setGrid(step.grid);
        setWinSyms(new Set(step.winningSyms));
        if (step.winningSyms.length > 0) soundEngine.playCascadeHit(idx + 1);

        if (idx === res.steps.length - 1) {
          setGrid(res.finalGrid);
          setWinSyms(new Set());
          if (res.totalPayout > 0) {
            bankrollRef.current += res.totalPayout;
            onAdjustBankroll(res.totalPayout);
            const celebTier = getSlotCelebrationTier(res.totalPayout, bet);
            if (celebTier) {
              setBigShake(true);
              setCelebrationWin({ win: res.totalPayout, bet });
            } else {
              soundEngine.playWin(res.totalPayout >= bet * 6);
            }
          } else {
            soundEngine.playLose();
          }

          const remainingCap = Math.max(0, MAX_BONUS_SPINS - fsUsedRef.current - fsLeftRef.current);
          const grantedFs = Math.min(res.freeSpinsAwarded, remainingCap);
          if (grantedFs > 0) {
            fsLeftRef.current += grantedFs;
            setFreeSpinsLeft(fsLeftRef.current);
            if (stopOnBonus) setAutoSpinsLeft(0);
            soundEngine.playWin(true);
          }
          if (currentlyInFs) {
            if (fsLeftRef.current <= 0) {
              accumMultRef.current = 0;
              fsUsedRef.current = 0;
              superModeRef.current = false;
              setAccumMult(0);
            } else {
              accumMultRef.current = res.newAccumulatedMult;
              setAccumMult(res.newAccumulatedMult);
            }
          }

          onRecordRound(res.totalPayout - cost);
          setBanner(
            res.maxWinCapped
              ? `MAX WIN 15,000x!! แตกตันเพดานรับ ${formatChips(res.totalPayout)}!`
              : res.totalPayout > 0
              ? `ชนะ ${formatChips(res.totalPayout)}! (คูณที่ใช้: ${res.appliedMultiplier}x · ลูกแก้วรอบนี้: ${res.roundOrbSum}x${
                  grantedFs ? ` · ฟรีสปิน +${grantedFs}` : ''
                })`
              : grantedFs > 0
              ? `เข้าฟรีสปิน +${grantedFs} รอบ!`
              : 'ไม่เข้าคอมโบในรอบนี้ ลองหมุนอีกครั้ง'
          );
          spinningRef.current = false;
          setSpinning(false);
        }
      }, revealStart + idx * tumbleStep);
      timersRef.current.push(t);
    });
  };

  // Auto-spin driver
  useEffect(() => {
    if (!spinning && !celebrationWin && autoSpinsLeft > 0) {
      const id = window.setTimeout(() => {
        setAutoSpinsLeft((n) => Math.max(0, n - 1));
        runSpin();
      }, turbo ? 260 : 620);
      timersRef.current.push(id);
      return () => window.clearTimeout(id);
    }
  }, [spinning, celebrationWin, autoSpinsLeft, turbo]);

  // Spacebar spin shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (celebrationRef.current) return;
      e.preventDefault();
      runSpin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex flex-col gap-3">
      {celebrationWin && (
        <SlotWinCelebrationOverlay
          winAmount={celebrationWin.win}
          betAmount={celebrationWin.bet}
          onDismiss={() => setCelebrationWin(null)}
        />
      )}

      {inFs && (
        <div className="flex items-center justify-between rounded-xl border border-[#F59E0B] bg-[#3B1F0B] px-4 py-1.5 text-xs font-bold">
          <span className="text-[#FDE68A]">⚡ ฟรีสปิน Olympus 1000 · เหลือ {freeSpinsLeft} รอบ</span>
          <span className="font-mono-num text-[#34D399]">ตัวคูณสะสม: {accumMult}x (ต้องมีลูกแก้วตกถึงคูณ)</span>
        </div>
      )}

      <div
        className={`grid grid-cols-6 gap-1.5 sm:gap-2 rounded-2xl border-2 border-[#D4AF37]/70 bg-[#0B1117] p-2.5 sm:p-3 shadow-2xl ${
          bigShake ? 'animate-cabinet-shake' : ''
        }`}
        data-testid="olympus-grid"
      >
        {grid.map((row, r) =>
          row.map((cell, c) => {
            const st = OLYMPUS_LABEL[cell.sym];
            const isWin = winSyms.has(cell.sym);
            const colStopped = c < stoppedCols;
            const isTeasingCol = scatterTease && c >= 4 && !colStopped;
            return (
              <div
                key={`${spinSeed}-${r}-${c}`}
                title={st.name}
                className={`h-14 sm:h-[68px] rounded-xl border-2 flex flex-col items-center justify-center transition-colors ${st.bg} ${
                  isWin
                    ? 'ring-2 ring-[#FDE68A] animate-win-explode'
                    : isTeasingCol
                    ? 'animate-scatter-tease border-amber-300'
                    : spinning && !colStopped
                    ? 'animate-reel-spin-blur'
                    : spinning && colStopped
                    ? 'animate-reel-stop-bounce'
                    : ''
                }`}
              >
                <OlympusSymbolSvg sym={cell.sym} />
                {cell.sym === 'orb' && cell.orbMult && (
                  <span className="font-mono-num text-[10px] font-extrabold text-[#FDE68A] leading-none mt-0.5">
                    {cell.orbMult}x
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="text-center text-xs sm:text-sm font-semibold text-[#E5DEC9] min-h-[24px]">{banner}</div>

      <SlotProControlStrip
        turbo={turbo}
        onToggleTurbo={() => setTurbo((v) => !v)}
        autoSpinsLeft={autoSpinsLeft}
        onStartAutoSpin={(n) => setAutoSpinsLeft(n)}
        onStopAutoSpin={() => setAutoSpinsLeft(0)}
        stopOnBonus={stopOnBonus}
        onToggleStopOnBonus={() => setStopOnBonus((v) => !v)}
        spinning={spinning}
      />

      <div className="flex flex-col gap-2 pt-2 border-t border-[#D4AF37]/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BetControlBar
            bet={bet}
            bankroll={bankroll}
            minBet={effectiveMin}
            maxBet={maxBet}
            currencyMode={currencyMode}
            disabled={spinning || inFs}
            onChangeBet={setBet}
          />
          <button
            type="button"
            disabled={spinning || inFs}
            onClick={() => setAnteBet((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
              anteBet ? 'bg-[#F59E0B] text-[#0B0F13] border-[#FDE68A]' : 'bg-[#121920] text-[#E5DEC9] border-white/15'
            }`}
          >
            Ante +25% (ลุ้นเข้า x2)
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={spinning || inFs || bankroll < bet * 100}
            onClick={() => runSpin('normal')}
            className="px-3 py-2 rounded-lg border border-[#F59E0B]/60 bg-[#3B1F0B] text-xs font-bold text-[#FDE68A] disabled:opacity-35 cursor-pointer"
          >
            ซื้อฟรีสปิน ({formatChips(bet * 100)})
          </button>
          <button
            type="button"
            disabled={spinning || inFs || bankroll < bet * 500}
            onClick={() => runSpin('super')}
            className="px-3 py-2 rounded-lg border border-[#A855F7]/70 bg-[#2E1065] text-xs font-bold text-[#E9D5FF] disabled:opacity-35 cursor-pointer"
          >
            Super 10x+ ({formatChips(bet * 500)})
          </button>
          <button
            type="button"
            disabled={spinning || (!inFs && bankroll < spinCost)}
            onClick={() => runSpin()}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {spinning ? 'กำลังไหล...' : inFs ? `หมุนฟรี (${freeSpinsLeft})` : `หมุน (${formatChips(spinCost)})`}
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 2. PG MAHJONG WAYS CASCADE (4-5-5-5-4 + Gold Frames) ====================

export const PgCascadeCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [bet, setBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [freeSpinsLeft, setFreeSpinsLeft] = useState<number>(0);
  const [cols, setCols] = useState<PgCell[][]>(() => spinPgCascade(100).steps[0].cols);
  const [curMult, setCurMult] = useState<number>(1);
  const [winSet, setWinSet] = useState<Set<string>>(new Set());
  const [spinning, setSpinning] = useState<boolean>(false);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState<number>(0);
  const [stopOnBonus, setStopOnBonus] = useState<boolean>(true);
  const [bigShake, setBigShake] = useState<boolean>(false);
  const [celebrationWin, setCelebrationWin] = useState<{ win: number; bet: number } | null>(null);
  const [cascadeStep, setCascadeStep] = useState<number>(0);

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);
  const [banner, setBanner] = useState<string>('PG Mahjong Ways 2,000 วิธี · ช่องกรอบทองแตกแล้วเปลี่ยนเป็น Wild (ฟรีสปินตัวคูณ x2–x8)');
  const timersRef = useRef<number[]>([]);
  const fsLeftRef = useRef<number>(0);
  const fsUsedRef = useRef<number>(0);
  const spinningRef = useRef<boolean>(false);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const celebrationRef = useRef(celebrationWin);
  celebrationRef.current = celebrationWin;

  const inFs = freeSpinsLeft > 0;
  useEffect(() => {
    onActiveBetChange(spinning || inFs ? bet : 0);
  }, [spinning, inFs, bet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const runSpin = (forceBonus = false) => {
    if (spinningRef.current || celebrationRef.current) return;
    const currentlyInFs = fsLeftRef.current > 0;
    const cost = forceBonus ? bet * 50 : currentlyInFs ? 0 : bet;
    if (bankrollRef.current < cost) {
      setAutoSpinsLeft(0);
      return;
    }
    spinningRef.current = true;
    bankrollRef.current -= cost;
    if (cost > 0) onAdjustBankroll(-cost);
    if (forceBonus) {
      fsUsedRef.current = 0;
    } else if (currentlyInFs) {
      fsLeftRef.current = Math.max(0, fsLeftRef.current - 1);
      fsUsedRef.current += 1;
      setFreeSpinsLeft(fsLeftRef.current);
    } else {
      fsUsedRef.current = 0;
    }
    soundEngine.playChip();
    setSpinning(true);
    setBigShake(false);

    const res: PgSpinResult = spinPgCascade(bet, { inFreeSpins: currentlyInFs, forceBonus });
    const stepDelay = turbo ? 185 : 420;
    res.steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        setCols(step.cols);
        setCurMult(step.multiplier);
        setWinSet(step.winningPositions);
        setCascadeStep(idx + 1);
        if (step.stepPayout > 0) soundEngine.playCascadeHit(idx + 1);
        else soundEngine.playReelStop(idx);

        if (idx === res.steps.length - 1) {
          setWinSet(new Set());
          if (res.totalPayout > 0) {
            bankrollRef.current += res.totalPayout;
            onAdjustBankroll(res.totalPayout);
            const celebTier = getSlotCelebrationTier(res.totalPayout, bet);
            if (celebTier) {
              setBigShake(true);
              setCelebrationWin({ win: res.totalPayout, bet });
            } else {
              soundEngine.playWin(res.totalPayout >= bet * 6);
            }
          } else {
            soundEngine.playLose();
          }
          const remainingCap = Math.max(0, MAX_BONUS_SPINS - fsUsedRef.current - fsLeftRef.current);
          const grantedFs = Math.min(res.freeSpinsAwarded, remainingCap);
          if (grantedFs > 0) {
            fsLeftRef.current += grantedFs;
            setFreeSpinsLeft(fsLeftRef.current);
            if (stopOnBonus) setAutoSpinsLeft(0);
            soundEngine.playWin(true);
          }
          if (fsLeftRef.current <= 0) {
            fsUsedRef.current = 0;
          }
          onRecordRound(res.totalPayout - cost);
          setBanner(
            res.totalPayout > 0
              ? `คอมโบ ${res.steps.length} ต่อ! รับ +${formatChips(res.totalPayout)}${grantedFs ? ` · ฟรีสปิน +${grantedFs}` : ''}`
              : grantedFs > 0
              ? `ได้ฟรีสปิน +${grantedFs} รอบ (ตัวคูณ x2–x8)!`
              : 'ไม่ชนะในรอบนี้ ลองสปินใหม่'
          );
          spinningRef.current = false;
          setSpinning(false);
        }
      }, idx * stepDelay);
      timersRef.current.push(t);
    });
  };

  useEffect(() => {
    if (!spinning && !celebrationWin && autoSpinsLeft > 0) {
      const id = window.setTimeout(() => {
        setAutoSpinsLeft((n) => Math.max(0, n - 1));
        runSpin(false);
      }, turbo ? 260 : 620);
      timersRef.current.push(id);
      return () => window.clearTimeout(id);
    }
  }, [spinning, celebrationWin, autoSpinsLeft, turbo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (celebrationRef.current) return;
      e.preventDefault();
      runSpin(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const trail = inFs ? [2, 3, 5, 8] : [1, 2, 3, 5];

  return (
    <div className="flex flex-col gap-3">
      {celebrationWin && (
        <SlotWinCelebrationOverlay
          winAmount={celebrationWin.win}
          betAmount={celebrationWin.bet}
          onDismiss={() => setCelebrationWin(null)}
        />
      )}

      <div className="flex items-center justify-center gap-2">
        {trail.map((m) => (
          <span
            key={m}
            className={`px-3 py-1 rounded-lg font-mono-num text-xs font-extrabold border ${
              curMult === m ? 'bg-[#D4AF37] text-[#0B0F13] border-[#FAF5E8]' : 'bg-[#121920] text-[#C8BEAA] border-white/15'
            }`}
          >
            ×{m}
          </span>
        ))}
        {inFs && <span className="ml-2 text-xs font-bold text-[#FDE68A]">ฟรีสปินเหลือ {freeSpinsLeft}</span>}
      </div>

      <div
        className={`grid grid-cols-5 gap-2.5 items-center rounded-2xl border-2 border-[#D4AF37]/70 bg-[#0B1117] p-4 shadow-2xl ${
          bigShake ? 'animate-cabinet-shake' : ''
        }`}
        data-testid="pg-grid"
      >
        {cols.map((col, cIdx) => (
          <div key={cIdx} className="flex flex-col gap-2">
            {col.map((cell, rIdx) => {
              const isWin = winSet.has(`${cIdx}-${rIdx}`);
              return (
                <div
                  key={`${cascadeStep}-${cIdx}-${rIdx}`}
                  className={`h-20 sm:h-24 rounded-xl flex items-center justify-center border-2 ${
                    isWin
                      ? 'border-[#34D399] bg-[#083324] animate-win-explode'
                      : cell.goldFrame
                      ? `border-[#F59E0B] bg-[#3B2608] ${spinning ? 'animate-cascade-drop' : ''}`
                      : `border-white/10 bg-[#141B23] ${spinning ? 'animate-cascade-drop' : ''}`
                  }`}
                >
                  <SlotSymbolArt symbol={cell.sym} size={50} />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="text-center text-xs sm:text-sm font-semibold text-[#E5DEC9] min-h-[24px]">{banner}</div>

      <SlotProControlStrip
        turbo={turbo}
        onToggleTurbo={() => setTurbo((v) => !v)}
        autoSpinsLeft={autoSpinsLeft}
        onStartAutoSpin={(n) => setAutoSpinsLeft(n)}
        onStopAutoSpin={() => setAutoSpinsLeft(0)}
        stopOnBonus={stopOnBonus}
        onToggleStopOnBonus={() => setStopOnBonus((v) => !v)}
        spinning={spinning}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D4AF37]/20">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning || inFs}
          onChangeBet={setBet}
        />
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={spinning || inFs || bankroll < bet * 50}
            onClick={() => runSpin(true)}
            className="px-3.5 py-2 rounded-lg border border-[#F59E0B]/60 bg-[#3B1F0B] text-xs font-bold text-[#FDE68A] disabled:opacity-35 cursor-pointer"
          >
            ซื้อฟรีสปิน ({formatChips(bet * 50)})
          </button>
          <button
            type="button"
            disabled={spinning || (!inFs && bankroll < bet)}
            onClick={() => runSpin(false)}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {spinning ? 'กำลังคอมโบ...' : inFs ? `หมุนฟรี (${freeSpinsLeft})` : `หมุน (${formatChips(bet)})`}
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 3. HACKSAW DUELREELS VS (15 Paylines + 2-Sided Outlaw vs Lawman Duel) ====================

export const DuelReelsCabinet: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [bet, setBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [freeSpinsLeft, setFreeSpinsLeft] = useState<number>(0);
  const [superMode, setSuperMode] = useState<boolean>(false);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [turbo, setTurbo] = useState<boolean>(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState<number>(0);
  const [stopOnBonus, setStopOnBonus] = useState<boolean>(true);
  const [stoppedCols, setStoppedCols] = useState<number>(5);
  const [bigShake, setBigShake] = useState<boolean>(false);
  const [celebrationWin, setCelebrationWin] = useState<{ win: number; bet: number } | null>(null);
  const [spinSeed, setSpinSeed] = useState<number>(0);
  const [result, setResult] = useState<DuelSpinResult>(() => spinDuelReels(100));
  const [banner, setBanner] = useState<string>('Hacksaw Wanted 15 เพย์ไลน์ · แถว VS ดวล 2 ฝ่าย (โจร vs นายอำเภอ) ฝ่ายชนะขยายเต็มแถวสูงสุด 100x!');
  const fsLeftRef = useRef<number>(0);
  const fsUsedRef = useRef<number>(0);
  const spinningRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const celebrationRef = useRef(celebrationWin);
  celebrationRef.current = celebrationWin;

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);

  const inFs = freeSpinsLeft > 0;
  useEffect(() => {
    onActiveBetChange(spinning || inFs ? bet : 0);
  }, [spinning, inFs, bet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const runSpin = (buy?: 'normal' | 'super') => {
    if (spinningRef.current || celebrationRef.current) return;
    const currentlyInFs = fsLeftRef.current > 0;
    const cost = buy === 'super' ? bet * 120 : buy === 'normal' ? bet * 40 : currentlyInFs ? 0 : bet;
    if (bankrollRef.current < cost) {
      setAutoSpinsLeft(0);
      return;
    }
    spinningRef.current = true;
    setSpinning(true);
    setStoppedCols(0);
    setBigShake(false);
    setSpinSeed((s) => s + 1);
    bankrollRef.current -= cost;
    if (cost > 0) onAdjustBankroll(-cost);
    if (buy) {
      fsUsedRef.current = 0;
    } else if (currentlyInFs) {
      fsLeftRef.current = Math.max(0, fsLeftRef.current - 1);
      fsUsedRef.current += 1;
      setFreeSpinsLeft(fsLeftRef.current);
    } else {
      fsUsedRef.current = 0;
    }
    const nextSuper = buy === 'super' ? true : buy === 'normal' ? false : superMode;
    if (buy) setSuperMode(nextSuper);
    soundEngine.playChip();
    setBanner('กำลังดวล VS DuelReels...');

    const res = spinDuelReels(bet, {
      inFreeSpins: currentlyInFs,
      superMode: nextSuper,
      forceBonus: Boolean(buy),
    });

    const colStep = turbo ? 45 : 90;
    for (let col = 0; col < 5; col++) {
      const tCol = window.setTimeout(() => {
        setStoppedCols(col + 1);
        soundEngine.playReelStop(col);
      }, 60 + col * colStep);
      timersRef.current.push(tCol);
    }

    const tEnd = window.setTimeout(() => {
      setStoppedCols(5);
      setResult(res);
      if (res.totalPayout > 0) {
        bankrollRef.current += res.totalPayout;
        onAdjustBankroll(res.totalPayout);
        const celebTier = getSlotCelebrationTier(res.totalPayout, bet);
        if (celebTier) {
          setBigShake(true);
          setCelebrationWin({ win: res.totalPayout, bet });
        } else {
          soundEngine.playWin(res.totalPayout >= bet * 6);
        }
      } else {
        soundEngine.playLose();
      }
      const remainingCap = Math.max(0, MAX_BONUS_SPINS - fsUsedRef.current - fsLeftRef.current);
      const grantedFs = Math.min(res.freeSpinsAwarded, remainingCap);
      if (grantedFs > 0) {
        fsLeftRef.current += grantedFs;
        setFreeSpinsLeft(fsLeftRef.current);
        if (stopOnBonus) setAutoSpinsLeft(0);
        soundEngine.playWin(true);
      } else if (fsLeftRef.current <= 0) {
        fsUsedRef.current = 0;
        setSuperMode(false);
      }

      onRecordRound(res.totalPayout - cost);
      const vsCount = res.duelReels.filter((d) => d.triggered).length;
      setBanner(
        res.totalPayout > 0
          ? `DuelReels ${vsCount > 0 ? `VS x${vsCount} แถว ` : ''}(${res.winningLines.length} เพย์ไลน์) ชนะ +${formatChips(res.totalPayout)}!`
          : grantedFs > 0
          ? `เข้าโบนัสฟรีสปิน +${grantedFs} รอบ!`
          : 'ไม่ถูกรางวัลในรอบนี้'
      );
      spinningRef.current = false;
      setSpinning(false);
    }, 60 + 4 * colStep + (turbo ? 70 : 120));
    timersRef.current.push(tEnd);
  };

  useEffect(() => {
    if (!spinning && !celebrationWin && autoSpinsLeft > 0) {
      const id = window.setTimeout(() => {
        setAutoSpinsLeft((n) => Math.max(0, n - 1));
        runSpin();
      }, turbo ? 260 : 620);
      timersRef.current.push(id);
      return () => window.clearTimeout(id);
    }
  }, [spinning, celebrationWin, autoSpinsLeft, turbo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (celebrationRef.current) return;
      e.preventDefault();
      runSpin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex flex-col gap-3">
      {celebrationWin && (
        <SlotWinCelebrationOverlay
          winAmount={celebrationWin.win}
          betAmount={celebrationWin.bet}
          onDismiss={() => setCelebrationWin(null)}
        />
      )}

      <div
        className={`grid grid-cols-5 gap-2 rounded-2xl border-2 border-[#D4AF37]/60 bg-[#0B1117] p-3 ${
          bigShake ? 'animate-cabinet-shake' : ''
        }`}
        data-testid="duel-grid"
      >
        {[0, 1, 2, 3, 4].map((col) => {
          const info = result.duelReels[col];
          const colStopped = col < stoppedCols;
          if (info.triggered && (!spinning || colStopped)) {
            return (
              <div
                key={`${spinSeed}-${col}`}
                className="animate-reel-stop-bounce h-[270px] sm:h-[310px] rounded-xl border-2 border-[#F59E0B] bg-gradient-to-b from-[#7F1D1D] via-[#1E1B4B] to-[#0F172A] flex flex-col items-center justify-between py-3 px-1.5"
              >
                <div className={`text-center rounded-md px-1.5 py-1 w-full ${info.winner === 'outlaw' ? 'bg-amber-500/30 border border-amber-300' : 'opacity-45'}`}>
                  <div className="text-[10px] font-bold text-rose-200">🤠 โจร</div>
                  <div className="font-mono-num text-sm font-extrabold text-white">{info.outlawMult}x</div>
                </div>
                <div className="text-center">
                  <div className="text-[10px] font-extrabold tracking-widest text-[#FDE68A]">DUEL VS</div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-[#FDE68A]">
                    {info.multiplier}x
                  </div>
                  <div className="text-[10px] font-bold text-emerald-300">WILD EXPAND</div>
                </div>
                <div className={`text-center rounded-md px-1.5 py-1 w-full ${info.winner === 'lawman' ? 'bg-amber-500/30 border border-amber-300' : 'opacity-45'}`}>
                  <div className="text-[10px] font-bold text-sky-200">⭐ นายอำเภอ</div>
                  <div className="font-mono-num text-sm font-extrabold text-white">{info.lawmanMult}x</div>
                </div>
              </div>
            );
          }
          return (
            <div
              key={`${spinSeed}-${col}`}
              className={`flex flex-col gap-2 ${
                spinning && !colStopped
                  ? 'animate-reel-spin-blur'
                  : spinning && colStopped
                  ? 'animate-reel-stop-bounce'
                  : ''
              }`}
            >
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={`${row}-${col}`}
                  className="h-16 sm:h-20 rounded-xl border border-white/10 bg-[#141B23] flex items-center justify-center"
                >
                  <SlotSymbolArt symbol={result.grid[row][col]} size={44} />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <div className="text-center text-xs sm:text-sm font-semibold text-[#E5DEC9] min-h-[24px]">{banner}</div>

      <SlotProControlStrip
        turbo={turbo}
        onToggleTurbo={() => setTurbo((v) => !v)}
        autoSpinsLeft={autoSpinsLeft}
        onStartAutoSpin={(n) => setAutoSpinsLeft(n)}
        onStopAutoSpin={() => setAutoSpinsLeft(0)}
        stopOnBonus={stopOnBonus}
        onToggleStopOnBonus={() => setStopOnBonus((v) => !v)}
        spinning={spinning}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D4AF37]/20">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={spinning || inFs}
          onChangeBet={setBet}
        />
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={spinning || inFs || bankroll < bet * 40}
            onClick={() => runSpin('normal')}
            className="px-3 py-2 rounded-lg border border-[#F59E0B]/60 bg-[#3B1F0B] text-xs font-bold text-[#FDE68A] disabled:opacity-35 cursor-pointer"
          >
            ซื้อ VS Bonus ({formatChips(bet * 40)})
          </button>
          <button
            type="button"
            disabled={spinning || inFs || bankroll < bet * 120}
            onClick={() => runSpin('super')}
            className="px-3 py-2 rounded-lg border border-[#EF4444]/60 bg-[#450A0A] text-xs font-bold text-[#FECACA] disabled:opacity-35 cursor-pointer"
          >
            Super VS ({formatChips(bet * 120)})
          </button>
          <button
            type="button"
            disabled={spinning || (!inFs && bankroll < bet)}
            onClick={() => runSpin()}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            {spinning ? 'กำลังดวล...' : inFs ? `หมุนฟรี (${freeSpinsLeft})` : `ดวลสปิน (${formatChips(bet)})`}
          </button>
        </div>
      </div>
    </div>
  );
};
