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

    // Ambient cosmic starfield drifting smoothly behind the flight path
    const tSec = performance.now() * 0.001;
    for (let i = 0; i < 34; i++) {
      const seed = i * 97.31;
      const sx = ((seed * 13.7 - (crashed ? 0 : tSec * (12 + (i % 4) * 8) * Math.min(2.5, Math.sqrt(mult)))) % w + w) % w;
      const sy = (Math.sin(seed) * 0.5 + 0.5) * (h - 24) + 12;
      const sr = 0.8 + (i % 3) * 0.7;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.22 + (i % 5) * 0.1})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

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
    const startX = 40;
    const startY = h - 34;
    const endX = startX + progress * (w - 110);
    const endY = startY - Math.pow(progress, 1.12) * (h - 92);
    const ctrlX = startX + (endX - startX) * 0.56;
    const ctrlY = startY - 4;

    // Color escalates with multiplier (Gold -> Cyan -> Neon Magenta)
    const accent = crashed
      ? '#EF4444'
      : mult >= 10
      ? '#F472B6'
      : mult >= 5
      ? '#38BDF8'
      : '#E6C767';

    // Area fill under trajectory
    const grad = ctx.createLinearGradient(0, endY, 0, startY);
    grad.addColorStop(
      0,
      crashed
        ? 'rgba(239,68,68,0.36)'
        : mult >= 10
        ? 'rgba(244,114,182,0.32)'
        : mult >= 5
        ? 'rgba(56,189,248,0.32)'
        : 'rgba(212,175,55,0.34)'
    );
    grad.addColorStop(1, 'rgba(11,15,19,0)');

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.lineTo(endX, startY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Glowing Flight Arc Line
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = crashed ? 18 : 14;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    if (crashed) {
      // Dramatic expanding shockwave + debris sparks explosion burst
      const blastGrad = ctx.createRadialGradient(endX, endY, 4, endX, endY, 54);
      blastGrad.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
      blastGrad.addColorStop(0.35, 'rgba(249, 115, 22, 0.85)');
      blastGrad.addColorStop(0.7, 'rgba(239, 68, 68, 0.45)');
      blastGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = blastGrad;
      ctx.beginPath();
      ctx.arc(endX, endY, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(252, 165, 165, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(endX, endY, 44, 0, Math.PI * 2);
      ctx.stroke();

      for (let s = 0; s < 12; s++) {
        const ang = (s / 12) * Math.PI * 2;
        const dist = 20 + (s % 3) * 14;
        ctx.fillStyle = s % 2 === 0 ? '#FEF08A' : '#FB7185';
        ctx.beginPath();
        ctx.arc(endX + Math.cos(ang) * dist, endY + Math.sin(ang) * dist, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Orient Space Rocket cleanly along the flight curve tangent
    const dx = endX - ctrlX;
    const dy = endY - ctrlY;
    const angle = mult <= 1.01 ? -0.55 : Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(endX, endY);
    ctx.rotate(angle);

    // Exhaust flame plume + glowing aura
    const flameLen = 16 + Math.sin(tSec * 36) * 6 + Math.min(20, mult * 1.4);
    const flameGrad = ctx.createLinearGradient(-12, 0, -12 - flameLen, 0);
    flameGrad.addColorStop(0, '#FFFFFF');
    flameGrad.addColorStop(0.35, mult >= 5 ? '#38BDF8' : '#FDE047');
    flameGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-11, -5.5);
    ctx.lineTo(-12 - flameLen, 0);
    ctx.lineTo(-11, 5.5);
    ctx.closePath();
    ctx.fill();

    // Rocket fins
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.lineTo(-18, -14);
    ctx.lineTo(-3, -7);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, 7);
    ctx.lineTo(-18, 14);
    ctx.lineTo(-3, 7);
    ctx.closePath();
    ctx.fill();

    // Sleek metallic rocket hull
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(6, -10, -12, -8);
    ctx.lineTo(-12, 8);
    ctx.quadraticCurveTo(6, 10, 20, 0);
    ctx.closePath();
    ctx.fill();

    // Nose cone & cockpit porthole
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(13, -5.8, 9, -6.5);
    ctx.lineTo(9, 6.5);
    ctx.quadraticCurveTo(13, 5.8, 20, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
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
      <div
        className={`relative flex-1 min-h-[260px] max-h-[410px] rounded-2xl border-2 bg-[#090E14] overflow-hidden flex items-center justify-center my-auto shadow-[0_20px_50px_rgba(0,0,0,0.65)] transition-all duration-150 ${
          phase === 'crashed'
            ? 'border-[#EF4444] animate-[shake_0.35s_ease-in-out]'
            : currentMult >= 10
            ? 'border-[#F472B6]/80 shadow-[0_0_32px_rgba(244,114,182,0.35)]'
            : currentMult >= 5
            ? 'border-[#38BDF8]/80 shadow-[0_0_28px_rgba(56,189,248,0.28)]'
            : 'border-[#D4AF37]/45'
        }`}
      >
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
            className={`font-mono-num text-5xl sm:text-7xl font-extrabold tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] transition-transform duration-150 ${
              phase === 'crashed'
                ? 'text-[#EF4444] scale-105'
                : cashedOutAll
                ? 'text-[#34D399]'
                : currentMult >= 10
                ? 'text-[#F9A8D4] scale-105'
                : currentMult >= 5
                ? 'text-[#7DD3FC]'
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
