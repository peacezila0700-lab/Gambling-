import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeCrashCashoutReturn,
  generateCrashPoint,
  multiplierAtElapsedSeconds,
} from '../../game/crash';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

export const CrashGame: React.FC<GameTableProps> = ({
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
  const [betAmount, setBetAmount] = useState<number>(() => Math.min(Math.max(250, effectiveMin), effectiveMax));
  const [autoCashout, setAutoCashout] = useState<string>('2.00');
  const [autoCashoutEnabled, setAutoCashoutEnabled] = useState<boolean>(false);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'crashed'>('idle');

  useEffect(() => {
    setBetAmount((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);
  const [currentMult, setCurrentMult] = useState<number>(1.0);
  const [crashPoint, setCrashPoint] = useState<number>(1.0);
  const [activeStake, setActiveStake] = useState<number>(0);
  const [halfBankedReturn, setHalfBankedReturn] = useState<number>(0);
  const [hasHalfCashed, setHasHalfCashed] = useState<boolean>(false);
  const [cashedOutAll, setCashedOutAll] = useState<boolean>(false);
  const [finalBanner, setFinalBanner] = useState<{ text: string; net: number } | null>(null);
  const [history, setHistory] = useState<number[]>([2.84, 1.32, 14.5, 1.0, 4.18, 2.05, 8.7]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);
  const targetCrashRef = useRef<number>(2.0);
  const stakeRef = useRef<number>(0);
  const initialStakeRef = useRef<number>(0);
  const cashedAllRef = useRef<boolean>(false);
  const halfBankedRef = useRef<number>(0);
  const cashedNetRef = useRef<number>(0);
  const autoTargetRef = useRef<number | null>(null);
  const flyingRef = useRef<boolean>(false);
  const halfCashedRef = useRef<boolean>(false);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    onActiveBetChange(phase === 'flying' && !cashedAllRef.current ? activeStake : 0);
  }, [phase, activeStake, onActiveBetChange]);

  const drawCurve = useCallback((mult: number, crashed: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const progress = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(20));
    const endX = 36 + progress * (w - 84);
    const endY = h - 32 - Math.pow(progress, 1.15) * (h - 76);

    // Area fill under trajectory
    const grad = ctx.createLinearGradient(0, endY, 0, h - 32);
    grad.addColorStop(0, crashed ? 'rgba(239,68,68,0.35)' : 'rgba(212,175,55,0.35)');
    grad.addColorStop(1, 'rgba(11,15,19,0)');

    ctx.beginPath();
    ctx.moveTo(36, h - 32);
    ctx.quadraticCurveTo(36 + (endX - 36) * 0.55, h - 34, endX, endY);
    ctx.lineTo(endX, h - 32);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Flight arc line
    ctx.beginPath();
    ctx.moveTo(36, h - 32);
    ctx.quadraticCurveTo(36 + (endX - 36) * 0.55, h - 34, endX, endY);
    ctx.strokeStyle = crashed ? '#EF4444' : '#E6C767';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Rocket / Spaceman beacon dot
    ctx.beginPath();
    ctx.arc(endX, endY, 8, 0, Math.PI * 2);
    ctx.fillStyle = crashed ? '#EF4444' : '#FAF7F0';
    ctx.fill();
    ctx.strokeStyle = crashed ? '#FCA5A5' : '#D4AF37';
    ctx.lineWidth = 3;
    ctx.stroke();
  }, []);

  useEffect(() => {
    drawCurve(1.0, false);
    return () => {
      flyingRef.current = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [drawCurve]);

  const performFullCashout = useCallback(
    (atMult: number) => {
      if (cashedAllRef.current || stakeRef.current <= 0) return;
      cashedAllRef.current = true;
      setCashedOutAll(true);
      const payout = computeCrashCashoutReturn(stakeRef.current, atMult);
      const totalGot = halfBankedRef.current + payout;
      const net = totalGot - initialStakeRef.current;
      cashedNetRef.current = net;
      stakeRef.current = 0;
      setActiveStake(0);
      bankrollRef.current += payout;
      onAdjustBankroll(payout);
      soundEngine.playWin(atMult >= 3);
      setFinalBanner({
        text: `รับเงินสำเร็จที่ ${atMult.toFixed(2)}x (+${formatChips(totalGot)} ชิป)!`,
        net,
      });
    },
    [onAdjustBankroll]
  );

  const performHalfCashout = () => {
    if (!flyingRef.current || halfCashedRef.current || cashedAllRef.current || stakeRef.current <= 1) return;
    halfCashedRef.current = true;
    const halfStake = Math.floor(stakeRef.current / 2);
    const remainStake = stakeRef.current - halfStake;
    const payout = computeCrashCashoutReturn(halfStake, currentMult);
    stakeRef.current = remainStake;
    halfBankedRef.current += payout;
    setActiveStake(remainStake);
    setHalfBankedReturn((prev) => prev + payout);
    setHasHalfCashed(true);
    bankrollRef.current += payout;
    onAdjustBankroll(payout);
    soundEngine.playWin(false);
  };

  const startFlight = () => {
    if (
      flyingRef.current ||
      phase === 'flying' ||
      bankrollRef.current < betAmount ||
      betAmount < effectiveMin ||
      betAmount > effectiveMax
    )
      return;
    flyingRef.current = true;
    halfCashedRef.current = false;
    bankrollRef.current -= betAmount;

    const crashAt = generateCrashPoint();
    targetCrashRef.current = crashAt;
    setCrashPoint(crashAt);

    onAdjustBankroll(-betAmount);
    soundEngine.playChip();

    stakeRef.current = betAmount;
    initialStakeRef.current = betAmount;
    halfBankedRef.current = 0;
    cashedNetRef.current = 0;
    cashedAllRef.current = false;

    const parsedAuto = Number(autoCashout);
    autoTargetRef.current =
      autoCashoutEnabled && Number.isFinite(parsedAuto) && parsedAuto >= 1.1
        ? parsedAuto
        : null;

    setActiveStake(betAmount);
    setHalfBankedReturn(0);
    setHasHalfCashed(false);
    setCashedOutAll(false);
    setFinalBanner(null);
    setCurrentMult(1.0);
    setPhase('flying');
    startTsRef.current = performance.now();

    const tick = (now: number) => {
      const elapsedSec = (now - startTsRef.current) / 1000;
      const mult = multiplierAtElapsedSeconds(elapsedSec);

      if (
        autoTargetRef.current !== null &&
        !cashedAllRef.current &&
        mult >= autoTargetRef.current &&
        autoTargetRef.current <= targetCrashRef.current
      ) {
        performFullCashout(autoTargetRef.current);
      }

      if (mult >= targetCrashRef.current) {
        flyingRef.current = false;
        setCurrentMult(targetCrashRef.current);
        drawCurve(targetCrashRef.current, true);
        setPhase('crashed');
        setHistory((prev) => [targetCrashRef.current, ...prev.slice(0, 11)]);

        if (!cashedAllRef.current) {
          soundEngine.playLose();
          const net = halfBankedRef.current - initialStakeRef.current;
          onRecordRound(net);
          setFinalBanner({
            text:
              halfBankedRef.current > 0
                ? `ยานระเบิดที่ ${targetCrashRef.current.toFixed(2)}x (รับครึ่งแรกไปแล้ว ${formatChips(halfBankedRef.current)})`
                : `ยานระเบิดที่ ${targetCrashRef.current.toFixed(2)}x`,
            net,
          });
        } else {
          onRecordRound(cashedNetRef.current);
        }
        return;
      }

      setCurrentMult(mult);
      drawCurve(mult, false);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top Crash Multiplier History Strip */}
      <div className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap">ประวัติรอบล่าสุด</span>
          <div className="flex items-center gap-1.5">
            {history.map((m, idx) => (
              <span
                key={`${m}-${idx}`}
                className={`px-2 py-0.5 rounded font-mono-num text-xs font-bold border ${
                  m >= 10
                    ? 'bg-[#3B1F0B] border-[#F59E0B] text-[#FDE68A]'
                    : m >= 2
                    ? 'bg-[#083324] border-[#34D399]/50 text-[#6EE7B7]'
                    : 'bg-[#2A1215] border-[#F87171]/40 text-[#FCA5A5]'
                }`}
              >
                {m.toFixed(2)}x
              </span>
            ))}
          </div>
        </div>
        <span className="hidden sm:inline text-xs text-[#C8BEAA]">
          สไตล์ Pragmatic Spaceman · Cashout 50% / 100%
        </span>
      </div>

      {/* Main Flight Radar Canvas */}
      <div className="relative flex-1 min-h-[290px] max-h-[430px] rounded-2xl border-2 border-[#D4AF37]/45 bg-[#090E14] overflow-hidden flex items-center justify-center my-auto shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        <canvas
          ref={canvasRef}
          width={920}
          height={380}
          className="w-full h-full object-contain"
          data-testid="crash-canvas"
        />

        {/* Center Live Multiplier Readout */}
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center gap-2">
          <div
            className={`font-mono-num text-5xl sm:text-7xl font-extrabold tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)] ${
              phase === 'crashed'
                ? 'text-[#EF4444]'
                : cashedOutAll
                ? 'text-[#34D399]'
                : 'text-[#FAF5E8]'
            }`}
            data-testid="crash-multiplier"
          >
            {currentMult.toFixed(2)}x
          </div>
          {phase === 'crashed' && (
            <span className="text-sm font-bold text-[#FCA5A5] bg-black/70 px-4 py-1 rounded-lg border border-[#EF4444]/50">
              CRASHED @ {crashPoint.toFixed(2)}x
            </span>
          )}
          {finalBanner && (
            <div
              className="text-xs sm:text-sm font-semibold bg-[#0E141A]/95 border border-[#D4AF37]/50 rounded-lg px-4 py-1.5"
              data-testid="crash-result-banner"
            >
              <span className="text-[#FAF5E8]">{finalBanner.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls: Bet Presets, Auto Cashout, 50% & 100% Cashout */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        <div className="flex flex-wrap items-center gap-2">
          <BetControlBar
            bet={betAmount}
            bankroll={bankroll}
            minBet={effectiveMin}
            maxBet={maxBet}
            currencyMode={currencyMode}
            disabled={phase === 'flying'}
            onChangeBet={setBetAmount}
          />

          <div className="flex items-center gap-1.5 bg-[#121920] border border-[#D4AF37]/25 rounded-lg px-2.5 py-1.5">
            <label className="flex items-center gap-1.5 text-xs text-[#C8BEAA] cursor-pointer">
              <input
                type="checkbox"
                checked={autoCashoutEnabled}
                onChange={(e) => setAutoCashoutEnabled(e.target.checked)}
                disabled={phase === 'flying'}
                className="accent-[#D4AF37]"
              />
              ถอนอัตโนมัติ
            </label>
            <input
              type="number"
              step="0.1"
              min="1.1"
              max="100"
              value={autoCashout}
              disabled={phase === 'flying' || !autoCashoutEnabled}
              onChange={(e) => setAutoCashout(e.target.value)}
              aria-label="ตัวคูณถอนอัตโนมัติ"
              className="w-16 bg-[#0B0F13] border border-white/15 rounded px-1.5 py-0.5 font-mono-num text-xs text-[#FDE68A] disabled:opacity-40"
            />
            <span className="text-xs text-[#A89F8D]">x</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          {phase === 'flying' && !cashedOutAll ? (
            <>
              <button
                type="button"
                onClick={performHalfCashout}
                disabled={hasHalfCashed || activeStake <= 1}
                className="px-4 py-2.5 rounded-lg border border-[#34D399]/60 bg-[#083324] text-xs sm:text-sm font-bold text-[#6EE7B7] hover:bg-[#0B4732] disabled:opacity-35 cursor-pointer whitespace-nowrap"
              >
                ถอนครึ่ง 50% ({formatChips(computeCrashCashoutReturn(Math.floor(activeStake / 2), currentMult))})
              </button>
              <button
                type="button"
                onClick={() => performFullCashout(currentMult)}
                className="px-6 py-2.5 rounded-lg bg-[#10B981] text-[#0B0F13] text-sm font-extrabold hover:bg-[#34D399] cursor-pointer whitespace-nowrap"
              >
                ถอนทั้งหมด ({formatChips(computeCrashCashoutReturn(activeStake, currentMult))})
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startFlight}
              disabled={phase === 'flying' || bankroll < betAmount || betAmount < effectiveMin || betAmount > effectiveMax}
              className="px-8 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {phase === 'flying'
                ? `รับเงินแล้ว (${formatChips(halfBankedReturn)})`
                : `ปล่อยจรวด (${formatChips(betAmount)} ชิป)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
