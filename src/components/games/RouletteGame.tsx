import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeRouletteStats,
  drawLightningRouletteNumbers,
  EUROPEAN_WHEEL_ORDER,
  getRouletteColor,
  getWheelNeighbors,
  JEU_ZERO_NUMBERS,
  LightningRouletteMap,
  ORPHELINS_NUMBERS,
  RouletteBetKey,
  RouletteBets,
  RouletteSettlement,
  settleRouletteBets,
  spinRouletteNumber,
  TIERS_NUMBERS,
  VOISINS_NUMBERS,
} from '../../game/roulette';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue, formatChipShort } from '../CasinoChip';
import { GameTableProps } from './BaccaratGame';

const SLICE_DEG = 360 / 37;

const INITIAL_HISTORY = [
  17, 32, 0, 8, 23, 19, 4, 17, 25, 11, 36, 7, 17, 32, 2, 14, 29, 0, 19, 8, 33, 5, 21, 17,
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function sumBets(bets: RouletteBets): number {
  let sum = 0;
  for (const val of Object.values(bets)) {
    if (typeof val === 'number') sum += val;
  }
  return sum;
}

function wedgePath(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number) {
  const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
  const p2 = polarToCartesian(cx, cy, rOuter, endDeg);
  const p3 = polarToCartesian(cx, cy, rInner, endDeg);
  const p4 = polarToCartesian(cx, cy, rInner, startDeg);
  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y} Z`;
}

export const RouletteGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [selectedChip, setSelectedChip] = useState<ChipValue>(100);
  const [bets, setBets] = useState<RouletteBets>({});
  const [betStack, setBetStack] = useState<Array<{ keys: RouletteBetKey[]; amountEach: number }>>([]);
  const [lastBets, setLastBets] = useState<RouletteBets>({});
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [ballAngle, setBallAngle] = useState(0);
  const [settlement, setSettlement] = useState<RouletteSettlement | null>(null);
  const [recentNumbers, setRecentNumbers] = useState<number[]>(INITIAL_HISTORY);
  const [showRacetrack, setShowRacetrack] = useState<boolean>(false);
  const [neighborRadius, setNeighborRadius] = useState<0 | 1 | 2>(0);
  const [lightningMode, setLightningMode] = useState<boolean>(true);
  const [lightningMap, setLightningMap] = useState<LightningRouletteMap>({});

  const timerRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<number | null>(null);
  const betsRef = useRef(bets);
  betsRef.current = bets;
  const spinningRef = useRef(spinning);
  spinningRef.current = spinning;
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;

  const totalBet = useMemo(() => sumBets(bets), [bets]);
  const stats = useMemo(() => computeRouletteStats(recentNumbers), [recentNumbers]);

  useEffect(() => {
    onActiveBetChange(spinning ? totalBet : 0);
  }, [spinning, totalBet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (tickIntervalRef.current !== null) window.clearInterval(tickIntervalRef.current);
      if (!spinningRef.current) {
        const refund = sumBets(betsRef.current);
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const placeMultiKeys = (keys: RouletteBetKey[]) => {
    if (spinningRef.current || keys.length === 0) return;
    const totalCost = selectedChip * keys.length;
    if (bankrollRef.current < totalCost || sumBets(betsRef.current) + totalCost > effectiveMax) return;

    bankrollRef.current -= totalCost;
    soundEngine.playChip();
    onAdjustBankroll(-totalCost);
    setSettlement(null);
    const nextBets = { ...betsRef.current };
    for (const k of keys) {
      nextBets[k] = (nextBets[k] ?? 0) + selectedChip;
    }
    betsRef.current = nextBets;
    setBets(nextBets);
    setBetStack((prev) => [...prev, { keys, amountEach: selectedChip }]);
  };

  const placeNumberBet = (num: number) => {
    if (neighborRadius > 0) {
      const group = getWheelNeighbors(num, neighborRadius).map((n) => `num:${n}` as RouletteBetKey);
      placeMultiKeys(group);
    } else {
      placeMultiKeys([`num:${num}`]);
    }
  };

  const placeSectorBet = (numbers: readonly number[]) => {
    placeMultiKeys(numbers.map((n) => `num:${n}` as RouletteBetKey));
  };

  const undoBet = () => {
    if (spinningRef.current || betStack.length === 0) return;
    const last = betStack[betStack.length - 1];
    const refund = last.amountEach * last.keys.length;
    bankrollRef.current += refund;
    soundEngine.playChip();
    onAdjustBankroll(refund);
    setBetStack((prev) => prev.slice(0, -1));
    const copy = { ...betsRef.current };
    for (const k of last.keys) {
      const nextVal = (copy[k] ?? 0) - last.amountEach;
      if (nextVal <= 0) delete copy[k];
      else copy[k] = nextVal;
    }
    betsRef.current = copy;
    setBets(copy);
  };

  const clearBets = () => {
    const curTotal = sumBets(betsRef.current);
    if (spinningRef.current || curTotal === 0) return;
    bankrollRef.current += curTotal;
    betsRef.current = {};
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setBets({});
    setBetStack([]);
  };

  const rebetLast = () => {
    if (spinningRef.current) return;
    const needed = sumBets(lastBets);
    if (needed === 0 || needed > effectiveMax) return;
    const curTotal = sumBets(betsRef.current);
    const available = bankrollRef.current + curTotal;
    if (available < needed) return;
    if (curTotal > 0) {
      bankrollRef.current += curTotal;
      onAdjustBankroll(curTotal);
    }
    bankrollRef.current -= needed;
    soundEngine.playChip();
    onAdjustBankroll(-needed);
    const nextBets = { ...lastBets };
    betsRef.current = nextBets;
    setBets(nextBets);
    setBetStack(
      Object.entries(lastBets)
        .filter(([, amt]) => (amt ?? 0) > 0)
        .map(([key, amount]) => ({ keys: [key as RouletteBetKey], amountEach: amount! }))
    );
    setSettlement(null);
  };

  const handleSpin = () => {
    const curTotal = sumBets(betsRef.current);
    if (spinningRef.current || curTotal < effectiveMin || curTotal > effectiveMax) return;
    spinningRef.current = true;
    const winningNum = spinRouletteNumber();
    const pocketIdx = EUROPEAN_WHEEL_ORDER.indexOf(winningNum);
    const activeBets = { ...betsRef.current };
    const bolts = lightningMode ? drawLightningRouletteNumbers() : {};

    setLightningMap(bolts);
    setLastBets(activeBets);
    setSpinning(true);
    setSettlement(null);

    const pocketCenterDeg = pocketIdx * SLICE_DEG;
    const nextWheelAngle = wheelAngle + 360 * 3 + (360 - ((wheelAngle + pocketCenterDeg) % 360));
    const nextBallAngle = ballAngle - 360 * 4;

    setWheelAngle(nextWheelAngle);
    setBallAngle(nextBallAngle);

    if (tickIntervalRef.current !== null) window.clearInterval(tickIntervalRef.current);
    tickIntervalRef.current = window.setInterval(() => {
      soundEngine.playTick();
    }, 150);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (tickIntervalRef.current !== null) {
        window.clearInterval(tickIntervalRef.current);
        tickIntervalRef.current = null;
      }
      const res = settleRouletteBets(activeBets, winningNum, lightningMode ? bolts : undefined);
      setSettlement(res);
      setRecentNumbers((prev) => [winningNum, ...prev.slice(0, 49)]);
      if (res.totalReturn > 0) {
        bankrollRef.current += res.totalReturn;
        onAdjustBankroll(res.totalReturn);
      }
      onRecordRound(res.netProfit);
      if (res.netProfit > 0) {
        soundEngine.playWin(res.netProfit >= 1500);
      } else {
        soundEngine.playLose();
      }
      betsRef.current = {};
      spinningRef.current = false;
      setBets({});
      setBetStack([]);
      setSpinning(false);
    }, 2200);
  };

  const lastTotal = sumBets(lastBets);

  const boardRows = [
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3),
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3 - 1),
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3 - 2),
  ];

  const renderChipBadge = (key: RouletteBetKey) => {
    const amt = bets[key];
    if (!amt) return null;
    return (
      <span className="absolute -top-1.5 -right-1.5 z-10 min-w-[22px] h-[22px] px-1 rounded-full bg-[#E6C767] text-[#0B0F13] border border-[#0B0F13] font-mono-num text-[10px] font-extrabold flex items-center justify-center shadow">
        {formatChipShort(amt)}
      </span>
    );
  };

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 max-w-6xl mx-auto w-full px-3 sm:px-6 py-2.5">
      {/* Top Statistics, Hot/Cold, & Racetrack Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap shrink-0">ล่าสุด</span>
          <div className="flex items-center gap-1" aria-label="เลขรูเล็ตล่าสุด">
            {recentNumbers.slice(0, 10).map((num, idx) => {
              const color = getRouletteColor(num);
              return (
                <span
                  key={`${num}-${idx}`}
                  className={`w-6 h-6 rounded font-mono-num text-[11px] font-bold flex items-center justify-center shrink-0 border ${
                    color === 'green'
                      ? 'bg-[#047857] border-[#34D399]/60 text-white'
                      : color === 'red'
                      ? 'bg-[#B91C1C] border-[#F87171]/50 text-white'
                      : 'bg-[#11161C] border-white/25 text-[#F5F0E6]'
                  } ${idx === 0 ? 'ring-2 ring-[#D4AF37]' : ''}`}
                >
                  {num}
                </span>
              );
            })}
          </div>
        </div>

        {/* Hot/Cold + Racetrack Toggle */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-[#C8BEAA]">
            <span className="text-[#F87171] font-semibold">Hot:</span>
            <span className="font-mono-num text-[#FAF5E8]">{stats.hotNumbers.slice(0, 4).join(', ')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#93C5FD] font-semibold">Cold:</span>
            <span className="font-mono-num text-[#FAF5E8]">{stats.coldNumbers.slice(0, 4).join(', ')}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">แดง {stats.redPct}% / ดำ {stats.blackPct}%</span>
          </div>

          <button
            type="button"
            onClick={() => setLightningMode((v) => !v)}
            disabled={spinning}
            aria-pressed={lightningMode}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              lightningMode
                ? 'bg-[#F59E0B] text-[#0B0F13] border-[#FDE68A]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            }`}
          >
            ⚡ Lightning 50x–500x
          </button>

          <button
            type="button"
            onClick={() => setShowRacetrack((v) => !v)}
            aria-pressed={showRacetrack}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              showRacetrack
                ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            }`}
          >
            สนามแข่ง Racetrack
          </button>

          <button
            type="button"
            onClick={() => setNeighborRadius((r) => (r === 0 ? 1 : r === 1 ? 2 : 0))}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              neighborRadius > 0
                ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
            }`}
          >
            เพื่อนบ้าน {neighborRadius === 0 ? 'ปิด' : `±${neighborRadius}`}
          </button>
        </div>
      </div>

      {/* Lucky Lightning Numbers Banner */}
      {lightningMode && Object.keys(lightningMap).length > 0 && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#F59E0B]/60 bg-[#271907]/90 px-3 py-1.5"
          data-testid="roulette-lightning-bar"
        >
          <span className="text-xs font-bold text-[#FDE68A]">⚡ เลขสายฟ้าประจำตา:</span>
          {Object.entries(lightningMap).map(([numStr, mult]) => (
            <span
              key={numStr}
              className="px-2 py-0.5 rounded bg-[#0B0F13] border border-[#F59E0B] font-mono-num text-xs font-bold text-[#FDE68A]"
            >
              #{numStr} → {mult}x
            </span>
          ))}
        </div>
      )}

      {/* Authentic Evolution Racetrack Call-Bet Bar */}
      {showRacetrack && (
        <div
          className="rounded-xl border border-[#D4AF37]/35 bg-[#0A1412]/95 p-2.5 flex flex-wrap items-center justify-between gap-2"
          data-testid="roulette-racetrack"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#E6C767] mr-1">แทงโซนวงล้อ (Call Bets)</span>
            <button
              type="button"
              onClick={() => placeSectorBet(VOISINS_NUMBERS)}
              disabled={spinning || bankroll < selectedChip * VOISINS_NUMBERS.length}
              className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#0F2A1E] hover:bg-[#153D2C] text-xs font-semibold text-[#FAF5E8] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              Voisins du Zéro (17 เลข)
            </button>
            <button
              type="button"
              onClick={() => placeSectorBet(TIERS_NUMBERS)}
              disabled={spinning || bankroll < selectedChip * TIERS_NUMBERS.length}
              className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#0F2A1E] hover:bg-[#153D2C] text-xs font-semibold text-[#FAF5E8] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              Tiers du Cylindre (12 เลข)
            </button>
            <button
              type="button"
              onClick={() => placeSectorBet(ORPHELINS_NUMBERS)}
              disabled={spinning || bankroll < selectedChip * ORPHELINS_NUMBERS.length}
              className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#0F2A1E] hover:bg-[#153D2C] text-xs font-semibold text-[#FAF5E8] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              Orphelins (8 เลข)
            </button>
            <button
              type="button"
              onClick={() => placeSectorBet(JEU_ZERO_NUMBERS)}
              disabled={spinning || bankroll < selectedChip * JEU_ZERO_NUMBERS.length}
              className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#0F2A1E] hover:bg-[#153D2C] text-xs font-semibold text-[#FAF5E8] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              Jeu Zéro (7 เลข)
            </button>
          </div>
          <span className="text-[11px] text-[#C8BEAA]">
            Hot: <strong className="font-mono-num text-[#F87171]">{stats.hotNumbers.join(' · ')}</strong>
          </span>
        </div>
      )}

      {/* Main Split: European Wheel + Betting Felt Mat */}
      <div className="grid grid-cols-1 lg:grid-cols-[276px_1fr] gap-4 sm:gap-6 items-center my-auto">
        {/* SVG European Roulette Wheel */}
        <div className="flex flex-col items-center gap-2">
          <div className="relative w-[228px] h-[228px] sm:w-[264px] sm:h-[264px]">
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-20 w-0 h-0 border-l-[7px] border-r-[7px] border-t-[13px] border-l-transparent border-r-transparent border-t-[#E6C767]"
              aria-hidden="true"
            />
            <svg viewBox="0 0 280 280" className="w-full h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.65)]">
              <circle cx="140" cy="140" r="136" fill="#2A160D" stroke="#D4AF37" strokeWidth="3" />
              <circle cx="140" cy="140" r="124" fill="#180D08" stroke="#8C6D23" strokeWidth="1.5" />

              <g
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transformOrigin: '140px 140px',
                  transition: spinning
                    ? 'transform 2200ms cubic-bezier(0.12, 0.85, 0.2, 1)'
                    : 'none',
                }}
              >
                {EUROPEAN_WHEEL_ORDER.map((num, idx) => {
                  const start = idx * SLICE_DEG - SLICE_DEG / 2;
                  const end = start + SLICE_DEG;
                  const color = getRouletteColor(num);
                  const fill =
                    color === 'green' ? '#047857' : color === 'red' ? '#B91C1C' : '#14181F';
                  const mid = idx * SLICE_DEG;
                  const labelPos = polarToCartesian(140, 140, 106, mid);
                  return (
                    <g key={num}>
                      <path
                        d={wedgePath(140, 140, 68, 121, start, end)}
                        fill={fill}
                        stroke="#D4AF37"
                        strokeWidth="0.7"
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        fill="#FAF7F0"
                        fontSize="7.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                        textAnchor="middle"
                        dominantBaseline="central"
                        transform={`rotate(${mid} ${labelPos.x} ${labelPos.y})`}
                      >
                        {num}
                      </text>
                    </g>
                  );
                })}
                <circle cx="140" cy="140" r="68" fill="#141A21" stroke="#D4AF37" strokeWidth="2" />
              </g>

              <g
                style={{
                  transform: `rotate(${ballAngle}deg)`,
                  transformOrigin: '140px 140px',
                  transition: spinning
                    ? 'transform 2100ms cubic-bezier(0.15, 0.82, 0.25, 1)'
                    : 'none',
                }}
              >
                <circle
                  cx="140"
                  cy={spinning ? '22' : '56'}
                  r="5.5"
                  fill="#FAF7F0"
                  stroke="#94A3B8"
                  strokeWidth="1"
                />
              </g>

              <circle cx="140" cy="140" r="34" fill="#1E140B" stroke="#D4AF37" strokeWidth="2.5" />
              <text
                x="140"
                y="144"
                textAnchor="middle"
                fill="#E6C767"
                fontSize="20"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {spinning ? '•••' : settlement ? settlement.winningNumber : recentNumbers[0]}
              </text>
            </svg>
          </div>
          {settlement && !spinning && (
            <div
              className="text-xs sm:text-sm font-semibold text-[#E6C767] bg-[#0E141A] border border-[#D4AF37]/40 rounded-lg px-3.5 py-1"
              data-testid="roulette-result-banner"
            >
              ออกเลข {settlement.winningNumber} ·{' '}
              <span className={settlement.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}>
                {settlement.netProfit > 0
                  ? `+${formatChips(settlement.netProfit)}`
                  : formatChips(settlement.netProfit)}{' '}
                ชิป
              </span>
            </div>
          )}
        </div>

        {/* Interactive European Felt Mat */}
        <div className="w-full overflow-x-auto pb-1">
          <div className="min-w-[540px] flex flex-col gap-1.5">
            <div className="grid grid-cols-[44px_1fr_48px] gap-1.5">
              <button
                type="button"
                onClick={() => placeNumberBet(0)}
                disabled={spinning}
                className={`relative rounded-l-lg border font-mono-num font-bold text-base text-white flex items-center justify-center cursor-pointer transition-colors ${
                  settlement?.winningNumber === 0 && !spinning
                    ? 'bg-[#059669] border-[#E6C767] ring-2 ring-[#E6C767]'
                    : 'bg-[#047857] border-[#D4AF37]/35 hover:bg-[#059669]'
                }`}
              >
                0
                {renderChipBadge('num:0')}
              </button>

              <div className="grid grid-cols-12 gap-1">
                {boardRows.flat().map((num) => {
                  const color = getRouletteColor(num);
                  const key: RouletteBetKey = `num:${num}`;
                  const isHit = settlement?.winningNumber === num && !spinning;
                  const boltMult = lightningMode ? lightningMap[num] : undefined;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => placeNumberBet(num)}
                      disabled={spinning}
                      className={`relative h-10 sm:h-11 rounded border font-mono-num text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer ${
                        color === 'red'
                          ? 'bg-[#A61B26] hover:bg-[#C81E2B]'
                          : 'bg-[#141920] hover:bg-[#222B36]'
                      } ${
                        isHit
                          ? 'border-[#E6C767] ring-2 ring-[#E6C767]'
                          : boltMult
                          ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]'
                          : 'border-[#D4AF37]/25'
                      }`}
                    >
                      {num}
                      {boltMult && (
                        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#F59E0B] px-1 text-[8.5px] font-extrabold text-[#0B0F13] leading-tight">
                          {boltMult}x
                        </span>
                      )}
                      {renderChipBadge(key)}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-rows-3 gap-1">
                {(['col3', 'col2', 'col1'] as const).map((colKey) => (
                  <button
                    key={colKey}
                    type="button"
                    onClick={() => placeMultiKeys([colKey])}
                    disabled={spinning}
                    className="relative rounded-r border border-[#D4AF37]/30 bg-[#0A2F20] hover:bg-[#10442F] font-mono-num text-xs font-semibold text-[#E5DEC9] cursor-pointer"
                  >
                    2:1
                    {renderChipBadge(colKey)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pl-[50px] pr-[54px]">
              {(
                [
                  ['dozen1', '1–12 (จ่าย 2:1)'],
                  ['dozen2', '13–24 (จ่าย 2:1)'],
                  ['dozen3', '25–36 (จ่าย 2:1)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => placeMultiKeys([key])}
                  disabled={spinning}
                  className="relative h-9 rounded border border-[#D4AF37]/30 bg-[#0A2F20] hover:bg-[#10442F] text-xs font-semibold text-[#E5DEC9] cursor-pointer whitespace-nowrap"
                >
                  {label}
                  {renderChipBadge(key)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-6 gap-1.5 pl-[50px] pr-[54px]">
              {(
                [
                  ['low', '1–18', 'bg-[#0A2F20] hover:bg-[#10442F]'],
                  ['even', 'คู่ (EVEN)', 'bg-[#0A2F20] hover:bg-[#10442F]'],
                  ['red', 'แดง (RED)', 'bg-[#991B1B] hover:bg-[#B91C1C]'],
                  ['black', 'ดำ (BLACK)', 'bg-[#141920] hover:bg-[#222B36]'],
                  ['odd', 'คี่ (ODD)', 'bg-[#0A2F20] hover:bg-[#10442F]'],
                  ['high', '19–36', 'bg-[#0A2F20] hover:bg-[#10442F]'],
                ] as const
              ).map(([key, label, bg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => placeMultiKeys([key])}
                  disabled={spinning}
                  className={`relative h-10 rounded border border-[#D4AF37]/30 ${bg} text-xs font-semibold text-[#F5F0E6] cursor-pointer whitespace-nowrap`}
                >
                  {label}
                  {renderChipBadge(key)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        <ChipTray
          selectedChip={selectedChip}
          onSelect={setSelectedChip}
          bankroll={bankroll}
          disabled={spinning}
        />

        <div className="flex items-center gap-2 sm:gap-2.5 ml-auto">
          <div className="hidden md:flex flex-col items-end mr-1">
            <span className="text-[11px] text-[#C8BEAA]">เดิมพันรวม</span>
            <span className="font-mono-num text-sm font-bold text-[#F5F0E6]">
              {formatChips(totalBet)}
            </span>
          </div>

          <button
            type="button"
            onClick={undoBet}
            disabled={spinning || betStack.length === 0}
            className="px-3 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ย้อนกลับ
          </button>

          <button
            type="button"
            onClick={clearBets}
            disabled={spinning || totalBet === 0}
            className="px-3 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ล้าง
          </button>

          <button
            type="button"
            onClick={rebetLast}
            disabled={spinning || lastTotal === 0 || bankroll + totalBet < lastTotal}
            className="px-3 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            แทงซ้ำ
          </button>

          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning || totalBet < effectiveMin || totalBet > effectiveMax}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {spinning ? 'กำลังหมุน...' : 'หมุนรูเล็ต'}
          </button>
        </div>
      </div>
    </div>
  );
};
