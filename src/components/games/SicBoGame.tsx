import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  drawSicBoLightning,
  rollSicBoDice,
  settleSicBoBets,
  SicBoBetKey,
  SicBoBets,
  SicBoLightningMap,
  SicBoResult,
} from '../../game/sicbo';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue, formatChipShort } from '../CasinoChip';
import { GameTableProps } from './BaccaratGame';

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const DieFace: React.FC<{ value: number; rolling?: boolean }> = ({ value, rolling }) => {
  const pips = PIP_POSITIONS[value] ?? PIP_POSITIONS[1];
  const isRed = value === 1 || value === 4;
  return (
    <div
      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#FAF7F0] border-2 border-[#D4AF37] shadow-[0_8px_18px_rgba(0,0,0,0.5)] flex items-center justify-center ${
        rolling ? 'animate-slot-jiggle' : ''
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={value === 1 ? 14 : 9.5}
            fill={isRed ? '#C81E2B' : '#17191C'}
          />
        ))}
      </svg>
    </div>
  );
};

export const SicBoGame: React.FC<GameTableProps> = ({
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
  const [bets, setBets] = useState<SicBoBets>({});
  const [lastBets, setLastBets] = useState<SicBoBets>({});
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number, number]>([4, 5, 6]);
  const [lightning, setLightning] = useState<SicBoLightningMap>({});
  const [result, setResult] = useState<SicBoResult | null>(null);
  const [history, setHistory] = useState<Array<{ total: number; label: string }>>([
    { total: 14, label: 'ใหญ่' },
    { total: 7, label: 'เล็ก' },
    { total: 11, label: 'ใหญ่' },
    { total: 9, label: 'เล็ก' },
  ]);

  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const betsRef = useRef(bets);
  betsRef.current = bets;
  const rollingRef = useRef(rolling);
  rollingRef.current = rolling;
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;

  const sumAll = (b: SicBoBets) => {
    let s = 0;
    for (const v of Object.values(b)) if (typeof v === 'number') s += v;
    return s;
  };
  const totalBet = useMemo(() => sumAll(bets), [bets]);

  useEffect(() => {
    onActiveBetChange(rolling ? totalBet : 0);
  }, [rolling, totalBet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
      if (!rollingRef.current) {
        const refund = sumAll(betsRef.current);
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const placeBet = (key: SicBoBetKey) => {
    if (rollingRef.current) return;
    const room = Math.max(0, effectiveMax - sumAll(betsRef.current));
    const wager = Math.min(selectedChip, bankrollRef.current, room);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    setResult(null);
    const nextBets = { ...betsRef.current, [key]: (betsRef.current[key] ?? 0) + wager };
    betsRef.current = nextBets;
    setBets(nextBets);
  };

  const clearBets = () => {
    const curTotal = sumAll(betsRef.current);
    if (rollingRef.current || curTotal === 0) return;
    bankrollRef.current += curTotal;
    betsRef.current = {};
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setBets({});
  };

  const rebetLast = () => {
    if (rollingRef.current) return;
    const needed = sumAll(lastBets);
    const curTotal = sumAll(betsRef.current);
    if (needed === 0 || needed > effectiveMax || bankrollRef.current + curTotal < needed) return;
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
    setResult(null);
  };

  const handleRoll = () => {
    const curTotal = sumAll(betsRef.current);
    if (rollingRef.current || curTotal < effectiveMin || curTotal > effectiveMax) return;
    rollingRef.current = true;
    const activeBets = { ...betsRef.current };
    setLastBets(activeBets);
    setResult(null);
    setRolling(true);

    const bolts = drawSicBoLightning();
    setLightning(bolts);
    const finalDice = rollSicBoDice();

    if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    intervalRef.current = window.setInterval(() => {
      soundEngine.playTick();
      setDice(rollSicBoDice());
    }, 85);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setDice(finalDice);
      const settled = settleSicBoBets(activeBets, finalDice, bolts);
      setResult(settled);
      rollingRef.current = false;
      setRolling(false);
      setHistory((prev) => [
        {
          total: settled.total,
          label: settled.isTriple ? 'ตอง' : settled.total >= 11 ? 'ใหญ่' : 'เล็ก',
        },
        ...prev.slice(0, 9),
      ]);
      if (settled.totalReturn > 0) {
        bankrollRef.current += settled.totalReturn;
        onAdjustBankroll(settled.totalReturn);
      }
      onRecordRound(settled.netProfit);
      if (settled.netProfit > 0) soundEngine.playWin(settled.netProfit >= 1500);
      else soundEngine.playLose();
      betsRef.current = {};
      setBets({});
    }, 1150);
  };

  const lastTotal = sumAll(lastBets);

  const renderBadge = (key: SicBoBetKey) => {
    const amt = bets[key];
    if (!amt) return null;
    return (
      <span className="mt-0.5 rounded bg-[#E6C767] px-1.5 py-0.2 font-mono-num text-[10px] font-extrabold text-[#0B0F13]">
        {formatChipShort(amt)}
      </span>
    );
  };

  const renderBolt = (key: SicBoBetKey) => {
    const m = lightning[key];
    if (!m) return null;
    return (
      <span className="rounded bg-[#F59E0B] px-1 text-[9px] font-extrabold text-[#0B0F13]">
        ⚡{m}x
      </span>
    );
  };

  const totals = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 max-w-6xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap">ผลลูกเต๋าล่าสุด</span>
          <div className="flex items-center gap-1.5">
            {history.map((h, idx) => (
              <span
                key={idx}
                className={`px-2 py-0.5 rounded font-mono-num text-xs font-bold border ${
                  h.label === 'ตอง'
                    ? 'bg-[#3B1F0B] border-[#F59E0B] text-[#FDE68A]'
                    : h.label === 'ใหญ่'
                    ? 'bg-[#7F1D1D] border-[#F87171]/40 text-white'
                    : 'bg-[#1E3A8A] border-[#60A5FA]/40 text-white'
                }`}
              >
                {h.total} {h.label}
              </span>
            ))}
          </div>
        </div>
        <span className="text-xs text-[#E6C767] font-semibold">
          SUPER SIC BO · ตัวคูณสายฟ้าสูงสุด 1,000x
        </span>
      </div>

      {/* Crystal Dice Shaker Stage */}
      <div className="flex flex-col items-center gap-3 my-auto py-1">
        <div className="flex items-center justify-center gap-4 px-7 py-4 rounded-2xl border-2 border-[#D4AF37]/50 bg-[#081A13]/90 shadow-[0_14px_32px_rgba(0,0,0,0.6)]">
          <DieFace value={dice[0]} rolling={rolling} />
          <DieFace value={dice[1]} rolling={rolling} />
          <DieFace value={dice[2]} rolling={rolling} />
          <div className="ml-2 pl-4 border-l border-[#D4AF37]/25 text-center">
            <div className="text-[11px] text-[#C8BEAA]">แต้มรวม</div>
            <div className="font-mono-num text-3xl font-extrabold text-[#E6C767]">
              {rolling ? '••' : dice[0] + dice[1] + dice[2]}
            </div>
          </div>
        </div>

        {result && !rolling && (
          <div
            className="flex items-center gap-2 bg-[#0E141A] border border-[#D4AF37]/45 rounded-lg px-4 py-1 text-xs sm:text-sm font-semibold"
            data-testid="sicbo-result-banner"
          >
            <span className="text-[#FAF5E8]">
              ออก {result.dice.join('-')} (รวม {result.total}
              {result.isTriple ? ' ตอง!' : result.total >= 11 ? ' สูง/ใหญ่' : ' ต่ำ/เล็ก'})
            </span>
            <span className="text-[#C8BEAA]" aria-hidden="true">·</span>
            <span className={result.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}>
              {result.netProfit > 0 ? `+${formatChips(result.netProfit)}` : formatChips(result.netProfit)} ชิป
            </span>
          </div>
        )}
      </div>

      {/* Betting Mat */}
      <div className="flex flex-col gap-2">
        {/* Top Main Row: Small, Odd, Any Triple, Even, Big */}
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {(
            [
              ['small', 'ต่ำ (SMALL)', '4–10 · 1:1'],
              ['odd', 'คี่ (ODD)', '1:1'],
              ['anyTriple', 'ตองรวม', '30:1+'],
              ['even', 'คู่ (EVEN)', '1:1'],
              ['big', 'สูง (BIG)', '11–17 · 1:1'],
            ] as const
          ).map(([key, title, sub]) => (
            <button
              key={key}
              type="button"
              onClick={() => placeBet(key)}
              disabled={rolling}
              className={`flex flex-col items-center justify-center rounded-xl border py-2.5 px-2 cursor-pointer transition-colors ${
                result?.winningKeys.includes(key) && !rolling
                  ? 'border-[#D4AF37] bg-[#D4AF37]/20'
                  : 'border-[#D4AF37]/30 bg-[#092419]/85 hover:bg-[#103828]'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="text-xs sm:text-sm font-bold text-[#FAF5E8]">{title}</span>
                {renderBolt(key)}
              </div>
              <span className="text-[10px] text-[#C8BEAA] font-mono-num">{sub}</span>
              {renderBadge(key)}
            </button>
          ))}
        </div>

        {/* Totals 4..17 Row */}
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-1">
          {totals.map((num) => {
            const key: SicBoBetKey = `total:${num}`;
            return (
              <button
                key={num}
                type="button"
                onClick={() => placeBet(key)}
                disabled={rolling}
                className={`flex flex-col items-center justify-center rounded-lg border py-2 cursor-pointer transition-colors ${
                  result?.winningKeys.includes(key) && !rolling
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20'
                    : 'border-[#D4AF37]/25 bg-[#081F15]/85 hover:bg-[#103828]'
                }`}
              >
                <span className="font-mono-num text-sm font-extrabold text-[#FAF5E8]">{num}</span>
                {renderBolt(key)}
                {renderBadge(key)}
              </button>
            );
          })}
        </div>

        {/* Specific Triples 1..6 (up to 1,000x!) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {([1, 2, 3, 4, 5, 6] as const).map((face) => {
            const key: SicBoBetKey = `triple:${face}`;
            return (
              <button
                key={face}
                type="button"
                onClick={() => placeBet(key)}
                disabled={rolling}
                className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 px-2 cursor-pointer transition-colors ${
                  result?.winningKeys.includes(key) && !rolling
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20'
                    : 'border-[#D4AF37]/25 bg-[#0A2319]/85 hover:bg-[#103828]'
                }`}
              >
                <span className="font-mono-num text-xs font-bold text-[#FDE68A]">
                  ตอง {face}-{face}-{face}
                </span>
                {renderBolt(key)}
                {renderBadge(key)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        <ChipTray
          selectedChip={selectedChip}
          onSelect={setSelectedChip}
          bankroll={bankroll}
          disabled={rolling}
        />
        <div className="flex items-center gap-2 ml-auto">
          <div className="hidden md:flex flex-col items-end mr-1">
            <span className="text-[11px] text-[#C8BEAA]">เดิมพันรวม</span>
            <span className="font-mono-num text-sm font-bold text-[#F5F0E6]">
              {formatChips(totalBet)}
            </span>
          </div>
          <button
            type="button"
            onClick={clearBets}
            disabled={rolling || totalBet === 0}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 cursor-pointer"
          >
            ล้าง
          </button>
          <button
            type="button"
            onClick={rebetLast}
            disabled={rolling || lastTotal === 0 || bankroll + totalBet < lastTotal}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 cursor-pointer"
          >
            แทงซ้ำ
          </button>
          <button
            type="button"
            onClick={handleRoll}
            disabled={rolling || totalBet < effectiveMin || totalBet > effectiveMax}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {rolling ? 'กำลังเขย่าลูกเต๋า...' : 'เขย่าลูกเต๋า'}
          </button>
        </div>
      </div>
    </div>
  );
};
