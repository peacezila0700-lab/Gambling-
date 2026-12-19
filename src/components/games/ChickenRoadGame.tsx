import React, { useEffect, useRef, useState } from 'react';
import {
  CHICKEN_CONFIGS,
  ChickenDifficulty,
  computeChickenPayout,
  rollChickenCrashLane,
} from '../../game/chickenRoad';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

export const ChickenRoadGame: React.FC<GameTableProps> = ({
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
  const [difficulty, setDifficulty] = useState<ChickenDifficulty>('medium');
  const [bet, setBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));
  const [phase, setPhase] = useState<'idle' | 'playing' | 'busted' | 'cashed'>('idle');
  const [currentStep, setCurrentStep] = useState<number>(-1); // -1 = curb before lane 0
  const [crashLane, setCrashLane] = useState<number>(0);

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);
  const [activeBet, setActiveBet] = useState<number>(0);
  const [resultText, setResultText] = useState<string>('');
  const laneScrollRef = useRef<HTMLDivElement | null>(null);
  const playingRef = useRef<boolean>(false);
  const stepRef = useRef<number>(-1);
  const activeBetRef = useRef<number>(0);
  const crashLaneRef = useRef<number>(0);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;

  const cfg = CHICKEN_CONFIGS[difficulty];
  const currentMult = phase === 'busted' ? 0 : currentStep >= 0 ? cfg.multipliers[currentStep] : 1.0;
  const nextMult = currentStep + 1 < cfg.lanes ? cfg.multipliers[currentStep + 1] : currentMult;

  useEffect(() => {
    onActiveBetChange(phase === 'playing' ? activeBet : 0);
  }, [phase, activeBet, onActiveBetChange]);

  useEffect(() => {
    if (laneScrollRef.current && currentStep >= 0) {
      const targetLeft = Math.max(0, currentStep * 88 - 140);
      laneScrollRef.current.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [currentStep]);

  const startRun = () => {
    if (playingRef.current || bankrollRef.current < bet || bet < effectiveMin || bet > effectiveMax) return;
    playingRef.current = true;
    stepRef.current = -1;
    activeBetRef.current = bet;
    bankrollRef.current -= bet;
    onAdjustBankroll(-bet);
    soundEngine.playChip();
    const rolledCrash = rollChickenCrashLane(difficulty);
    crashLaneRef.current = rolledCrash;
    setCrashLane(rolledCrash);
    setActiveBet(bet);
    setCurrentStep(-1);
    setResultText('');
    setPhase('playing');
    if (laneScrollRef.current) laneScrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
  };

  const stepForward = () => {
    if (!playingRef.current) return;
    const nextIdx = stepRef.current + 1;
    if (nextIdx >= cfg.lanes) return;
    stepRef.current = nextIdx;
    const stake = activeBetRef.current;

    if (nextIdx === crashLaneRef.current) {
      playingRef.current = false;
      activeBetRef.current = 0;
      soundEngine.playLose();
      setCurrentStep(nextIdx);
      setPhase('busted');
      setResultText(`โดนรถชนที่เลน ${nextIdx + 1}! เสีย ${formatChips(stake)} ชิป`);
      onRecordRound(-stake);
      setActiveBet(0);
      return;
    }

    soundEngine.playTick();
    setCurrentStep(nextIdx);

    // Reached the Golden Egg final lane!
    if (nextIdx === cfg.lanes - 1) {
      playingRef.current = false;
      activeBetRef.current = 0;
      const finalMult = cfg.multipliers[nextIdx];
      const payout = computeChickenPayout(stake, finalMult);
      bankrollRef.current += payout;
      onAdjustBankroll(payout);
      soundEngine.playWin(true);
      setPhase('cashed');
      setResultText(`ถึงไข่ทองคำ! รับรางวัล ${finalMult}x (+${formatChips(payout)} ชิป)`);
      onRecordRound(payout - stake);
      setActiveBet(0);
    }
  };

  const cashOut = () => {
    const curStep = stepRef.current;
    if (!playingRef.current || curStep < 0) return;
    playingRef.current = false;
    const stake = activeBetRef.current;
    activeBetRef.current = 0;
    const mult = cfg.multipliers[curStep];
    const payout = computeChickenPayout(stake, mult);
    bankrollRef.current += payout;
    onAdjustBankroll(payout);
    soundEngine.playWin(mult >= 3);
    setPhase('cashed');
    setResultText(`รับเงินสำเร็จที่เลน ${curStep + 1} (${mult}x) · +${formatChips(payout)} ชิป`);
    onRecordRound(payout - stake);
    setActiveBet(0);
  };

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-6xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top Bar: Difficulty & Rules */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(CHICKEN_CONFIGS) as ChickenDifficulty[]).map((diff) => {
            const c = CHICKEN_CONFIGS[diff];
            const active = difficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                disabled={phase === 'playing'}
                onClick={() => {
                  setDifficulty(diff);
                  setCurrentStep(-1);
                  setPhase('idle');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                    : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/25 hover:bg-[#1B242E]'
                } disabled:opacity-40`}
              >
                {c.labelTh}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-[#C8BEAA]">
          สไตล์ InOut Chicken Road · กดข้ามถนนทีละเลน ถอนได้ทุกก้าว
        </span>
      </div>

      {/* Highway Stage */}
      <div className="my-auto flex flex-col gap-3">
        <div className="rounded-2xl border-2 border-[#D4AF37]/50 bg-[#0D1319] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
          {/* Live Multiplier Readout */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#C8BEAA]">ตัวคูณปัจจุบัน</span>
              <span
                className={`font-mono-num text-2xl sm:text-3xl font-extrabold ${
                  phase === 'busted' ? 'text-[#F87171]' : 'text-[#FDE68A]'
                }`}
                data-testid="chicken-multiplier"
              >
                {currentMult}x
              </span>
            </div>
            {phase === 'playing' && (
              <span className="text-xs sm:text-sm font-semibold text-[#34D399]">
                ก้าวถัดไป: {nextMult}x (ลุ้นรับ {formatChips(computeChickenPayout(activeBet, nextMult))})
              </span>
            )}
          </div>

          {/* Horizontal Multi-Lane Road */}
          <div
            ref={laneScrollRef}
            className="flex items-stretch gap-2 overflow-x-auto pb-2"
            data-testid="chicken-road-lanes"
          >
            {/* Start Curb */}
            <div
              className={`shrink-0 w-20 rounded-xl border p-2 flex flex-col items-center justify-between ${
                currentStep === -1
                  ? 'border-[#D4AF37] bg-[#1D2833]'
                  : 'border-white/10 bg-[#121820]'
              }`}
            >
              <span className="text-[10px] font-bold text-[#A89F8D]">จุดเริ่มต้น</span>
              <div className="text-3xl select-none" aria-hidden="true">
                {currentStep === -1 ? '🐔' : '🚩'}
              </div>
              <span className="font-mono-num text-[11px] text-[#C8BEAA]">1.00x</span>
            </div>

            {cfg.multipliers.map((mult, idx) => {
              const isChickenHere = currentStep === idx;
              const passed = currentStep > idx;
              const isCrashSpot = phase === 'busted' && crashLane === idx;
              return (
                <div
                  key={`${difficulty}-${idx}`}
                  className={`relative shrink-0 w-20 h-36 rounded-xl border-2 p-2 flex flex-col items-center justify-between transition-all ${
                    isCrashSpot
                      ? 'border-[#EF4444] bg-[#3B1217]'
                      : isChickenHere
                      ? 'border-[#34D399] bg-[#0B3B2B] shadow-[0_0_20px_rgba(52,211,153,0.3)]'
                      : passed
                      ? 'border-[#D4AF37]/60 bg-[#1A261F]'
                      : 'border-dashed border-white/15 bg-[#151B22]'
                  }`}
                >
                  <span className="text-[10px] font-mono-num text-[#A89F8D]">เลน {idx + 1}</span>

                  <div className="text-3xl select-none" aria-hidden="true">
                    {isCrashSpot ? '💥' : isChickenHere ? '🐔' : passed ? '🪙' : '🛣️'}
                  </div>

                  <span
                    className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded ${
                      passed || isChickenHere
                        ? 'bg-[#D4AF37] text-[#0B0F13]'
                        : 'bg-[#0B0F13] text-[#FAF5E8]'
                    }`}
                  >
                    {mult}x
                  </span>
                </div>
              );
            })}

            {/* Golden Egg Finish */}
            <div className="shrink-0 w-24 rounded-xl border-2 border-[#F59E0B] bg-[#3B2308] p-2 flex flex-col items-center justify-between">
              <span className="text-[10px] font-bold text-[#FDE68A]">เส้นชัย</span>
              <div className="text-3xl select-none" aria-hidden="true">🥚</div>
              <span className="text-[11px] font-bold text-[#FDE68A]">ไข่ทองคำ!</span>
            </div>
          </div>

          {/* Outcome Banner */}
          <div className="mt-3 min-h-[30px] flex items-center justify-center">
            {resultText ? (
              <div
                className={`px-4 py-1 rounded-lg border text-xs sm:text-sm font-bold ${
                  phase === 'busted'
                    ? 'border-[#EF4444]/60 bg-[#3B1217] text-[#FCA5A5]'
                    : 'border-[#34D399]/60 bg-[#083324] text-[#6EE7B7]'
                }`}
                data-testid="chicken-result-banner"
              >
                {resultText}
              </div>
            ) : (
              <span className="text-xs text-[#C8BEAA]">
                {phase === 'playing'
                  ? 'กด ก้าวข้ามเลน หรือ รับเงินทันที เพื่อล็อกกำไร'
                  : 'เลือกความยากและเดิมพัน แล้วกด เริ่มข้ามถนน'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#D4AF37]/20">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={phase === 'playing'}
          onChangeBet={setBet}
        />

        <div className="flex items-center gap-2.5 ml-auto">
          {phase === 'playing' ? (
            <>
              <button
                type="button"
                onClick={cashOut}
                disabled={currentStep < 0}
                className="px-5 py-2.5 rounded-lg bg-[#10B981] text-[#0B0F13] text-sm font-extrabold hover:bg-[#34D399] disabled:opacity-35 cursor-pointer whitespace-nowrap"
              >
                รับเงิน ({formatChips(computeChickenPayout(activeBet, currentMult))})
              </button>
              <button
                type="button"
                onClick={stepForward}
                className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold hover:bg-[#E2C258] cursor-pointer whitespace-nowrap"
              >
                ก้าวไปข้างหน้า ({nextMult}x)
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startRun}
              disabled={bankroll < bet || bet < effectiveMin || bet > effectiveMax}
              className="px-8 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              เริ่มข้ามถนน ({formatChips(bet)} ชิป)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
