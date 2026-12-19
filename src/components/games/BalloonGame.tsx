import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  balloonMultiplierAtSeconds,
  computeBalloonCashout,
  generateBalloonPopMultiplier,
} from '../../game/balloon';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

export const BalloonGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet,
  maxBet,
  currencyMode,
}) => {
  const [bet, setBet] = useState<number>(100);
  const [phase, setPhase] = useState<'idle' | 'inflating' | 'cashed' | 'popped'>('idle');
  const [mult, setMult] = useState<number>(1.0);
  const [history, setHistory] = useState<number[]>([2.45, 1.18, 6.8, 1.02, 3.9, 12.4]);
  const [resultBanner, setResultBanner] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);
  const popLimitRef = useRef<number>(2.0);
  const multRef = useRef<number>(1.0);
  const activeStakeRef = useRef<number>(0);
  const settledRef = useRef<boolean>(false);
  const inflatingRef = useRef<boolean>(false);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;

  useEffect(() => {
    setBet((prev) => {
      let next = prev;
      if (minBet !== undefined && next < minBet) next = minBet;
      if (maxBet !== undefined && next > maxBet) next = maxBet;
      return next;
    });
  }, [minBet, maxBet]);

  useEffect(() => {
    onActiveBetChange(phase === 'inflating' ? activeStakeRef.current : 0);
  }, [phase, onActiveBetChange]);

  const drawBalloon = useCallback((currentMult: number, popped: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 10;

    // Tension scale from 1.0x up to 25x+
    const growth = Math.min(1, Math.log(Math.max(1, currentMult)) / Math.log(18));
    const rx = 56 + growth * 78;
    const ry = 66 + growth * 92;

    if (popped) {
      // Pop burst rays
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 4;
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 35, cy + Math.sin(ang) * 35);
        ctx.lineTo(cx + Math.cos(ang) * 95, cy + Math.sin(ang) * 95);
        ctx.stroke();
      }
      return;
    }

    // String
    ctx.beginPath();
    ctx.moveTo(cx, cy + ry);
    ctx.quadraticCurveTo(cx + 10, cy + ry + 35, cx - 4, h - 18);
    ctx.strokeStyle = '#C8BEAA';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Balloon body gradient (shifts gold -> fiery orange -> crimson under high pressure)
    const grad = ctx.createRadialGradient(cx - rx * 0.28, cy - ry * 0.28, 12, cx, cy, ry * 1.1);
    if (growth > 0.65) {
      grad.addColorStop(0, '#FDE68A');
      grad.addColorStop(0.5, '#EF4444');
      grad.addColorStop(1, '#7F1D1D');
    } else if (growth > 0.3) {
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.55, '#F97316');
      grad.addColorStop(1, '#9A3412');
    } else {
      grad.addColorStop(0, '#FEF9C3');
      grad.addColorStop(0.5, '#D4AF37');
      grad.addColorStop(1, '#854D0E');
    }

    const wobbleX = growth > 0.45 ? Math.sin(performance.now() * 0.03) * (growth * 5) : 0;
    ctx.beginPath();
    ctx.ellipse(cx + wobbleX, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Specular highlight
    ctx.beginPath();
    ctx.ellipse(cx + wobbleX - rx * 0.34, cy - ry * 0.32, rx * 0.16, ry * 0.26, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fill();

    // Knot
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + ry + 6);
    ctx.lineTo(cx + 8, cy + ry + 6);
    ctx.lineTo(cx, cy + ry - 2);
    ctx.closePath();
    ctx.fillStyle = '#D4AF37';
    ctx.fill();
  }, []);

  useEffect(() => {
    drawBalloon(1.0, false);
    return () => {
      inflatingRef.current = false;
      settledRef.current = true;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [drawBalloon]);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const cashOutBalloon = useCallback(() => {
    if (!inflatingRef.current || settledRef.current) return;
    if (performance.now() - startTsRef.current < 120) return;
    inflatingRef.current = false;
    settledRef.current = true;
    stopLoop();
    const curMult = multRef.current;
    const stake = activeStakeRef.current;
    const payout = computeBalloonCashout(stake, curMult);
    bankrollRef.current += payout;
    onAdjustBankroll(payout);
    onRecordRound(payout - stake);
    soundEngine.playWin(curMult >= 3);
    setHistory((prev) => [curMult, ...prev.slice(0, 9)]);
    setResultBanner(`เก็บเงินสำเร็จที่ ${curMult.toFixed(2)}x (+${formatChips(payout)} ชิป)!`);
    setPhase('cashed');
  }, [onAdjustBankroll, onRecordRound]);

  const startInflate = useCallback(() => {
    if (inflatingRef.current || phase === 'inflating' || bankrollRef.current < bet) return;
    inflatingRef.current = true;
    bankrollRef.current -= bet;
    onAdjustBankroll(-bet);
    soundEngine.playChip();
    activeStakeRef.current = bet;
    settledRef.current = false;
    popLimitRef.current = generateBalloonPopMultiplier();
    multRef.current = 1.0;
    setMult(1.0);
    setResultBanner('');
    setPhase('inflating');
    startTsRef.current = performance.now();

    const tick = (now: number) => {
      if (settledRef.current || !inflatingRef.current) return;
      const elapsedSec = (now - startTsRef.current) / 1000;
      const m = balloonMultiplierAtSeconds(elapsedSec);
      if (m >= popLimitRef.current) {
        inflatingRef.current = false;
        settledRef.current = true;
        multRef.current = popLimitRef.current;
        setMult(popLimitRef.current);
        drawBalloon(popLimitRef.current, true);
        setPhase('popped');
        soundEngine.playLose();
        onRecordRound(-activeStakeRef.current);
        setHistory((prev) => [popLimitRef.current, ...prev.slice(0, 9)]);
        setResultBanner(`ลูกโป่งแตกที่ ${popLimitRef.current.toFixed(2)}x!`);
        return;
      }
      multRef.current = m;
      setMult(m);
      drawBalloon(m, false);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [phase, bet, onAdjustBankroll, onRecordRound, drawBalloon]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (phase === 'inflating') {
          cashOutBalloon();
        } else {
          startInflate();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, cashOutBalloon, startInflate]);

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top History Strip */}
      <div className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap">สถิติลูกโป่งแตก</span>
          <div className="flex items-center gap-1.5">
            {history.map((val, idx) => (
              <span
                key={`${val}-${idx}`}
                className={`px-2 py-0.5 rounded font-mono-num text-xs font-bold border ${
                  val >= 5
                    ? 'bg-[#3B1F0B] border-[#F59E0B] text-[#FDE68A]'
                    : val >= 2
                    ? 'bg-[#083324] border-[#34D399]/50 text-[#6EE7B7]'
                    : 'bg-[#2A1215] border-[#F87171]/40 text-[#FCA5A5]'
                }`}
              >
                {val.toFixed(2)}x
              </span>
            ))}
          </div>
        </div>
        <span className="hidden sm:inline text-xs text-[#C8BEAA]">
          สไตล์ SmartSoft BalloonX · คลิกเพื่อเป่า และคลิกเก็บเงินก่อนแตก (Space)
        </span>
      </div>

      {/* Main Balloon Stage */}
      <div className="relative flex-1 min-h-[290px] max-h-[430px] rounded-2xl border-2 border-[#D4AF37]/45 bg-[#090F15] overflow-hidden flex items-center justify-center my-auto shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        <canvas
          ref={canvasRef}
          width={760}
          height={370}
          className="w-full h-full object-contain"
          data-testid="balloon-canvas"
        />
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center gap-2">
          <span
            className={`font-mono-num text-5xl sm:text-6xl font-extrabold drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] ${
              phase === 'popped' ? 'text-[#EF4444]' : phase === 'cashed' ? 'text-[#34D399]' : 'text-[#FAF5E8]'
            }`}
            data-testid="balloon-multiplier"
          >
            {mult.toFixed(2)}x
          </span>
          {resultBanner && (
            <div
              className="px-4 py-1.5 rounded-lg bg-[#0E141A]/95 border border-[#D4AF37]/50 text-xs sm:text-sm font-bold text-[#FAF5E8]"
              data-testid="balloon-result-banner"
            >
              {resultBanner}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#D4AF37]/20">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          disabled={phase === 'inflating'}
          onChangeBet={setBet}
          minBet={minBet}
          maxBet={maxBet}
          currencyMode={currencyMode}
        />

        <div className="flex items-center gap-2.5 ml-auto">
          {phase === 'inflating' ? (
            <button
              key="cashout-btn"
              type="button"
              onClick={cashOutBalloon}
              className="px-8 py-3 rounded-lg bg-[#10B981] text-[#0B0F13] text-sm sm:text-base font-extrabold hover:bg-[#34D399] cursor-pointer whitespace-nowrap"
            >
              เก็บเงินรับรางวัล ({formatChips(computeBalloonCashout(activeStakeRef.current, mult))})
            </button>
          ) : (
            <button
              key="inflate-btn"
              type="button"
              onClick={startInflate}
              disabled={bankroll < bet}
              className="px-8 py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm sm:text-base font-extrabold hover:bg-[#E2C258] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              เป่าลูกโป่ง ({formatChips(bet)} ชิป)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
