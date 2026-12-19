import React, { useEffect, useRef, useState } from 'react';
import {
  CoinFlipFinaleOutcome,
  CoinQualMode,
  CoinSlotSymbol,
  QualCell,
  TopUpSpinResult,
  resolveCrazyCoinFlip,
  spinQualificationSlot,
  spinTopUpSlot,
} from '../../game/crazyCoinFlip';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

const SYM_ART: Record<CoinSlotSymbol, { label: string; color: string }> = {
  scatter: { label: '🪙 FLIP', color: 'text-[#FDE68A] bg-[#451A03] border-[#F59E0B]' },
  bell: { label: '🔔', color: 'text-[#FDE68A] bg-[#2D220D] border-[#D4AF37]/50' },
  cherry: { label: '🍒', color: 'text-[#FCA5A5] bg-[#2D1014] border-[#EF4444]/40' },
  A: { label: 'A', color: 'text-[#93C5FD] bg-[#0F2442] border-[#3B82F6]/40' },
  K: { label: 'K', color: 'text-[#C4B5FD] bg-[#1E1B4B] border-[#8B5CF6]/40' },
  Q: { label: 'Q', color: 'text-[#6EE7B7] bg-[#064E3B] border-[#10B981]/40' },
  J: { label: 'J', color: 'text-[#FCD34D] bg-[#2B2110] border-[#F59E0B]/40' },
  '10': { label: '10', color: 'text-[#CBD5E1] bg-[#1E293B] border-[#64748B]/40' },
};

export const CrazyCoinFlipGame: React.FC<GameTableProps> = ({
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
  const [topUpBet, setTopUpBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [mode, setMode] = useState<CoinQualMode>('normal');
  const [phase, setPhase] = useState<'qualify' | 'topup' | 'flipping' | 'result'>('qualify');
  const [cellGrid, setCellGrid] = useState<QualCell[][]>(() => spinQualificationSlot(100, 'normal').cellGrid);
  const [qualMult, setQualMult] = useState<number>(1);
  const [redTopUp, setRedTopUp] = useState<number>(0);
  const [blueTopUp, setBlueTopUp] = useState<number>(0);
  const [topUpTimeLeft, setTopUpTimeLeft] = useState<number>(20);
  const [lastTopUp, setLastTopUp] = useState<TopUpSpinResult | null>(null);
  const [liveResult, setLiveResult] = useState<CoinFlipFinaleOutcome | null>(null);
  const [totalSpent, setTotalSpent] = useState<number>(0);
  const [banner, setBanner] = useState<string>(
    'Evolution Crazy Coin Flip แท้ (10 เพย์ไลน์): สะสม 3 Scatter พร้อมตัวคูณบนรีล → Top-Up จับเวลา 20 วิ → ดีดเหรียญสด 5x–100x!'
  );
  const timerRef = useRef<number | null>(null);
  const flippingRef = useRef<boolean>(false);

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
    setTopUpBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);

  const modeMult = mode === 'superXxxtreme' ? 50 : mode === 'xxxtreme' ? 5 : 1;
  const spinCost = bet * modeMult;

  useEffect(() => {
    onActiveBetChange(phase === 'topup' || phase === 'flipping' ? bet : 0);
  }, [phase, bet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Authentic timed Top-Up countdown (20 seconds)
  useEffect(() => {
    if (phase !== 'topup') return;
    if (topUpTimeLeft <= 0) {
      startLiveFlip();
      return;
    }
    const id = window.setTimeout(() => {
      setTopUpTimeLeft((t) => t - 1);
    }, 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, topUpTimeLeft]);

  const handleQualifySpin = () => {
    if (phase !== 'qualify' && phase !== 'result') return;
    if (bankroll < spinCost || bet < effectiveMin || bet > effectiveMax) return;

    onAdjustBankroll(-spinCost);
    soundEngine.playChip();
    const res = spinQualificationSlot(bet, mode);
    setCellGrid(res.cellGrid);
    setLiveResult(null);
    setLastTopUp(null);

    if (res.linePayout > 0) {
      onAdjustBankroll(res.linePayout);
    }

    if (res.qualified) {
      soundEngine.playWin(true);
      setQualMult(res.scatterMultiplierSum);
      setRedTopUp(0);
      setBlueTopUp(0);
      setTopUpBet(bet);
      setTopUpTimeLeft(20);
      setTotalSpent(spinCost - res.linePayout);
      setPhase('topup');
      setBanner(
        `เข้ารอบแล้ว! Scatter ${res.scatterCount} ตัว (ตัวคูณสะสม ${res.scatterMultiplierSum}x) — หมุน Top-Up สะสมเพิ่มก่อนหมดเวลา 20 วิ!`
      );
    } else {
      onRecordRound(res.linePayout - spinCost);
      setPhase('qualify');
      setBanner(
        res.linePayout > 0
          ? `ชนะเพย์ไลน์ +${formatChips(res.linePayout)} (Scatter ${res.scatterCount}/3)`
          : `Scatter ${res.scatterCount}/3 ยังไม่เข้ารอบ ลองหมุนต่อหรือเปิด XXXtreme!`
      );
      if (res.linePayout > 0) soundEngine.playWin(false);
      else soundEngine.playLose();
    }
  };

  const handleTopUpSpin = () => {
    if (phase !== 'topup' || bankroll < topUpBet) return;
    onAdjustBankroll(-topUpBet);
    setTotalSpent((s) => s + topUpBet);
    soundEngine.playTick();

    const res = spinTopUpSlot();
    setLastTopUp(res);
    // Top-Up scales relative to qualification bet if player changes Top-Up stake
    const stakeRatio = Math.max(0.25, topUpBet / Math.max(1, bet));
    const scaledRed = Math.round(res.redAdded * stakeRatio);
    const scaledBlue = Math.round(res.blueAdded * stakeRatio);
    if (scaledRed > 0) {
      setRedTopUp((v) => v + scaledRed);
      soundEngine.playWin(false);
    }
    if (scaledBlue > 0) {
      setBlueTopUp((v) => v + scaledBlue);
      soundEngine.playWin(false);
    }
    setBanner(
      scaledRed > 0
        ? `Top-Up แดง +${scaledRed}x! (รวมแดง +${redTopUp + scaledRed}x)`
        : scaledBlue > 0
        ? `Top-Up น้ำเงิน +${scaledBlue}x! (รวมน้ำเงิน +${blueTopUp + scaledBlue}x)`
        : 'แถวกลางไม่เรียงสีเดียวกัน ลอง Top-Up อีกครั้งหรือลุยดีดเหรียญเลย!'
    );
  };

  const startLiveFlip = () => {
    if (phase !== 'topup' || flippingRef.current) return;
    flippingRef.current = true;
    setPhase('flipping');
    soundEngine.playTick();
    setBanner('กำลังเข้าสู่สตูดิโอ Live Coin Flip — สุ่มตัวคูณตั้งต้น 5x–100x และดีดเหรียญ!');

    timerRef.current = window.setTimeout(() => {
      flippingRef.current = false;
      const res = resolveCrazyCoinFlip(qualMult, redTopUp, blueTopUp);
      const payout = Math.round(bet * res.winningMultiplier);
      setLiveResult(res);
      onAdjustBankroll(payout);
      onRecordRound(payout - totalSpent);
      soundEngine.playWin(res.winningMultiplier >= 25);
      setPhase('result');
      setBanner(
        `ออกด้าน${res.winnerSide === 'red' ? 'แดง 🔴' : 'น้ำเงิน 🔵'}! ตัวคูณสุทธิ ${res.winningMultiplier}x → รับ ${formatChips(payout)}!`
      );
    }, 1100);
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-2.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/25 pb-2">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#FAF5E8]">
            🪙 เครซี่คอยน์ฟลิป (Evolution Crazy Coin Flip แท้)
          </h2>
          <p className="text-[11px] text-[#C8BEAA]">
            10 เพย์ไลน์ + ตัวคูณบนรีล Scatter (1x–10x) → Top-Up จับเวลา (1x–50x) → Live Coin Flip (5x–100x)
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          {(['qualify', 'topup', 'flipping'] as const).map((step, i) => (
            <span
              key={step}
              className={`px-2 py-0.5 rounded-md border ${
                (step === 'qualify' && phase === 'qualify') ||
                (step === 'topup' && phase === 'topup') ||
                (step === 'flipping' && (phase === 'flipping' || phase === 'result'))
                  ? 'bg-[#D4AF37] text-[#0B0F13] border-[#FAF5E8]'
                  : 'bg-[#121920] text-[#94A3B8] border-white/10'
              }`}
            >
              {i + 1}. {step === 'qualify' ? 'Qualify 10 ไลน์' : step === 'topup' ? `Top-Up ${phase === 'topup' ? `(${topUpTimeLeft}s)` : ''}` : 'Live Flip'}
            </span>
          ))}
        </div>
      </div>

      {/* Stage */}
      <div className="rounded-2xl border-2 border-[#D4AF37]/60 bg-[#0B1117] p-3 sm:p-4">
        {(phase === 'qualify' || phase === 'result') && (
          <div className="grid grid-cols-5 gap-1.5 max-w-xl mx-auto" data-testid="coinflip-qual-grid">
            {cellGrid.map((row, r) =>
              row.map((cell, c) => {
                const art = SYM_ART[cell.sym];
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`h-14 sm:h-16 rounded-xl border-2 flex flex-col items-center justify-center font-extrabold text-sm sm:text-base ${art.color}`}
                  >
                    <span>{art.label}</span>
                    {cell.sym === 'scatter' && cell.scatterMult && (
                      <span className="font-mono-num text-[10px] font-black text-amber-200 bg-black/40 px-1.5 rounded mt-0.5">
                        ×{cell.scatterMult}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {phase === 'topup' && (
          <div className="flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm font-bold">
              <span className="px-3 py-1 rounded-lg bg-amber-950 border border-amber-400 text-amber-200 font-mono-num">
                ⏱️ เหลือเวลา {topUpTimeLeft} วินาที
              </span>
              <span className="text-[#FDE68A]">ตัวคูณ Qualify: {qualMult}x</span>
              <span className="text-[#F87171]">🔴 แดง Top-Up: +{redTopUp}x</span>
              <span className="text-[#60A5FA]">🔵 น้ำเงิน Top-Up: +{blueTopUp}x</span>
            </div>
            <div className="grid grid-cols-3 gap-2 max-w-md w-full">
              {(
                lastTopUp?.grid ??
                Array.from({ length: 3 }, () =>
                  Array.from({ length: 3 }, () => ({ side: 'red' as const, mult: 5 }))
                )
              ).map((row, r) =>
                row.map((cell, c) => (
                  <div
                    key={`${r}-${c}`}
                    className={`h-14 rounded-xl border-2 flex items-center justify-center font-mono-num text-base font-extrabold ${
                      r === 1 ? 'ring-2 ring-[#FDE68A]' : 'opacity-50'
                    } ${
                      cell.side === 'red'
                        ? 'bg-[#7F1D1D] border-[#F87171] text-white'
                        : cell.side === 'blue'
                        ? 'bg-[#1E3A8A] border-[#60A5FA] text-white'
                        : 'bg-[#111827] border-slate-700 text-slate-500'
                    }`}
                  >
                    {cell.side === 'blank' ? '—' : `${cell.mult}x`}
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-col items-center gap-2 w-full">
              <div className="text-[11px] text-[#94a3b8]">ปรับเงินหมุน Top-Up (เดิมพันยิ่งสูง ตัวคูณยิ่งแรง)</div>
              <BetControlBar
                bet={topUpBet}
                bankroll={bankroll}
                minBet={effectiveMin}
                maxBet={maxBet}
                currencyMode={currencyMode}
                onChangeBet={setTopUpBet}
                compact
              />
              <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
                <button
                  type="button"
                  disabled={bankroll < topUpBet || topUpBet < effectiveMin || topUpBet > effectiveMax}
                  onClick={handleTopUpSpin}
                  className="px-5 py-2 rounded-xl bg-[#F59E0B] text-[#0B0F13] font-extrabold text-sm cursor-pointer disabled:opacity-40"
                >
                  หมุน Top-Up ({formatChips(topUpBet)})
                </button>
                <button
                  type="button"
                  onClick={startLiveFlip}
                  className="px-6 py-2 rounded-xl bg-[#10B981] text-[#06241B] font-extrabold text-sm cursor-pointer"
                >
                  เข้าสตูดิโอดีดเหรียญเลย →
                </button>
              </div>
            </div>
          </div>
        )}

        {(phase === 'flipping' || (phase === 'result' && liveResult)) && (
          <div className="mt-3 pt-3 border-t border-white/10 flex flex-col items-center gap-3">
            <div className="grid grid-cols-2 gap-3 w-full max-w-md">
              <div
                className={`rounded-xl border-2 p-3 text-center ${
                  liveResult?.winnerSide === 'red' ? 'border-[#FDE68A] bg-[#7F1D1D]' : 'border-[#EF4444]/40 bg-[#3B1015]'
                }`}
              >
                <div className="text-xs font-bold text-[#FCA5A5]">ด้านแดง (RED)</div>
                <div className="font-mono-num text-2xl font-extrabold text-white mt-0.5">
                  {liveResult ? `${liveResult.redFinalMult}x` : '???'}
                </div>
                {liveResult && (
                  <div className="text-[11px] text-[#FCA5A5] mt-1">
                    ฐาน {liveResult.redBaseMult}x × Q{qualMult}x + TU {redTopUp}x
                  </div>
                )}
              </div>
              <div
                className={`rounded-xl border-2 p-3 text-center ${
                  liveResult?.winnerSide === 'blue' ? 'border-[#FDE68A] bg-[#1E3A8A]' : 'border-[#3B82F6]/40 bg-[#0F2442]'
                }`}
              >
                <div className="text-xs font-bold text-[#93C5FD]">ด้านน้ำเงิน (BLUE)</div>
                <div className="font-mono-num text-2xl font-extrabold text-white mt-0.5">
                  {liveResult ? `${liveResult.blueFinalMult}x` : '???'}
                </div>
                {liveResult && (
                  <div className="text-[11px] text-[#93C5FD] mt-1">
                    ฐาน {liveResult.blueBaseMult}x × Q{qualMult}x + TU {blueTopUp}x
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-xs font-semibold text-[#E5DEC9] min-h-[20px]">{banner}</div>

      {/* Controls */}
      <div className="flex flex-col gap-2 pt-1.5 border-t border-[#D4AF37]/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BetControlBar
            bet={bet}
            bankroll={bankroll}
            minBet={effectiveMin}
            maxBet={maxBet}
            currencyMode={currencyMode}
            disabled={phase === 'topup' || phase === 'flipping'}
            onChangeBet={setBet}
            compact
          />
          <div className="flex items-center gap-1.5">
            {([
              { id: 'normal', label: 'ปกติ (1x)' },
              { id: 'xxxtreme', label: 'XXXtreme (5x)' },
              { id: 'superXxxtreme', label: 'Super XXX (50x)' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={phase === 'topup' || phase === 'flipping'}
                onClick={() => setMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-40 ${
                  mode === m.id ? 'bg-[#F59E0B] text-[#0B0F13] border-[#FDE68A]' : 'bg-[#121920] text-[#E5DEC9] border-white/15'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={phase === 'topup' || phase === 'flipping' || bankroll < spinCost || bet < effectiveMin || bet > effectiveMax}
            onClick={handleQualifySpin}
            className="px-6 py-2 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
          >
            หมุน Qualify ({formatChips(spinCost)})
          </button>
        </div>
      </div>
    </div>
  );
};
