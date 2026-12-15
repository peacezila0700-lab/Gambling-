import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  pickRandomSymbol,
  SLOT_SYMBOL_MAP,
  SLOT_SYMBOLS,
  SlotSpinResult,
  SlotSymbolId,
  spinSlots,
} from '../../game/slots';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { SlotSymbolArt } from '../SlotSymbolArt';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';
import {
  DuelReelsCabinet,
  Olympus1000Cabinet,
  PgCascadeCabinet,
} from './SlotsProCabinets';

type SlotMachineId = 'royal20' | 'olympus1000' | 'pgcascade' | 'duelreels';

const BONUS_BUY_MULTIPLIER = 40;

const INITIAL_GRID: SlotSymbolId[][] = [
  ['crown', 'seven', 'scatter', 'seven', 'crown'],
  ['seven', 'wild', 'crown', 'wild', 'seven'],
  ['cherry', 'bell', 'bar', 'bell', 'cherry'],
];

export const SlotsGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [machine, setMachine] = useState<SlotMachineId>('olympus1000');
  const [bet, setBet] = useState<number>(100);
  const [grid, setGrid] = useState<SlotSymbolId[][]>(INITIAL_GRID);
  const [spinningReels, setSpinningReels] = useState<boolean[]>([false, false, false, false, false]);
  const [lastResult, setLastResult] = useState<SlotSpinResult | null>(null);
  const [showPaytable, setShowPaytable] = useState(false);

  // Real online video slot features: Free Spins, Progressive Multiplier, Turbo, Auto-Spin
  const [freeSpinsLeft, setFreeSpinsLeft] = useState<number>(0);
  const [bonusMultiplier, setBonusMultiplier] = useState<number>(1);
  const [turboMode, setTurboMode] = useState<boolean>(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState<number>(0);

  const timersRef = useRef<number[]>([]);
  const intervalRef = useRef<number | null>(null);

  const bonusBuyCost = bet * BONUS_BUY_MULTIPLIER;
  const isSpinning = spinningReels.some(Boolean);
  const inFreeSpins = freeSpinsLeft > 0;

  useEffect(() => {
    onActiveBetChange(isSpinning || inFreeSpins ? bet : 0);
  }, [isSpinning, inFreeSpins, bet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    };
  }, []);

  const winningCells = useMemo(() => {
    const set = new Set<string>();
    if (!lastResult || isSpinning) return set;
    for (const win of lastResult.wins) {
      for (const pos of win.positions) {
        set.add(`${pos.row}-${pos.col}`);
      }
    }
    if (lastResult.scatterCount >= 3) {
      for (const pos of lastResult.scatterPositions) {
        set.add(`${pos.row}-${pos.col}`);
      }
    }
    return set;
  }, [lastResult, isSpinning]);

  const executeSpin = useCallback(
    (forceBonusBuy = false) => {
      if (isSpinning) return;

      const usingFreeSpin = !forceBonusBuy && freeSpinsLeft > 0;
      const spinCost = forceBonusBuy ? bonusBuyCost : usingFreeSpin ? 0 : bet;
      if (bankroll < spinCost) {
        setAutoSpinsLeft(0);
        return;
      }

      soundEngine.playChip();
      if (spinCost > 0) {
        onAdjustBankroll(-spinCost);
      }
      if (usingFreeSpin) {
        setFreeSpinsLeft((n) => Math.max(0, n - 1));
      }
      setLastResult(null);

      const appliedMult = usingFreeSpin ? bonusMultiplier : 1;
      const finalResult = spinSlots(bet, {
        globalMultiplier: appliedMult,
        forceBonus: forceBonusBuy,
      });

      const activeFlags = [true, true, true, true, true];
      setSpinningReels([...activeFlags]);

      intervalRef.current = window.setInterval(() => {
        setGrid((prev) =>
          prev.map((row) =>
            row.map((cell, colIdx) => (activeFlags[colIdx] ? pickRandomSymbol() : cell))
          )
        );
      }, turboMode ? 45 : 70);

      const baseDelay = turboMode ? 140 : 340;
      const stepDelay = turboMode ? 65 : 135;

      for (let col = 0; col < 5; col++) {
        const stopDelay = baseDelay + col * stepDelay;
        const id = window.setTimeout(() => {
          activeFlags[col] = false;
          soundEngine.playTick();
          setSpinningReels([...activeFlags]);
          setGrid((prev) =>
            prev.map((row, rowIdx) =>
              row.map((cell, cIdx) => (cIdx === col ? finalResult.grid[rowIdx][col] : cell))
            )
          );

          if (col === 4) {
            if (intervalRef.current !== null) {
              window.clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            setLastResult(finalResult);

            if (finalResult.totalPayout > 0) {
              onAdjustBankroll(finalResult.totalPayout);
              soundEngine.playWin(finalResult.winTier === 'big' || finalResult.winTier === 'mega' || finalResult.winTier === 'jackpot');
            } else {
              soundEngine.playLose();
            }

            // Update Free Spins & Progressive Bonus Multiplier
            if (finalResult.freeSpinsAwarded > 0) {
              setFreeSpinsLeft((prev) => prev + finalResult.freeSpinsAwarded);
              if (!usingFreeSpin) {
                setBonusMultiplier(2);
              }
              soundEngine.playWin(true);
            } else if (usingFreeSpin) {
              const remainingAfter = freeSpinsLeft - 1;
              if (remainingAfter <= 0) {
                setBonusMultiplier(1);
              } else if (finalResult.totalPayout > 0) {
                setBonusMultiplier((m) => Math.min(10, m + 1));
              }
            }

            onRecordRound(finalResult.totalPayout - spinCost);
          }
        }, stopDelay);
        timersRef.current.push(id);
      }
    },
    [
      isSpinning,
      freeSpinsLeft,
      bonusBuyCost,
      bet,
      bankroll,
      onAdjustBankroll,
      bonusMultiplier,
      turboMode,
      onRecordRound,
    ]
  );

  // Drive Auto-Spin cadence cleanly after each spin finishes
  useEffect(() => {
    if (!isSpinning && autoSpinsLeft > 0) {
      const id = window.setTimeout(() => {
        setAutoSpinsLeft((n) => Math.max(0, n - 1));
        executeSpin(false);
      }, turboMode ? 450 : 850);
      timersRef.current.push(id);
      return () => window.clearTimeout(id);
    }
  }, [isSpinning, autoSpinsLeft, turboMode, executeSpin]);

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* 4-Studio Machine Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['olympus1000', '⚡ Olympus 1000 (Tumble 1000x)'],
              ['pgcascade', '🀄 PG คอมโบกรอบทอง (x1–x10)'],
              ['duelreels', '⚔️ Hacksaw VS DuelReels'],
              ['royal20', '👑 Royal 20-Line 777'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={isSpinning}
              onClick={() => {
                onActiveBetChange(0);
                setMachine(id);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                machine === id
                  ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                  : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/25 hover:bg-[#1B242E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {machine === 'royal20' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTurboMode((v) => !v)}
              aria-pressed={turboMode}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                turboMode
                  ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                  : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/30 hover:bg-[#1B242E]'
              }`}
            >
              เทอร์โบ {turboMode ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setShowPaytable((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs font-medium text-[#E5DEC9] hover:bg-[#1B242E] whitespace-nowrap cursor-pointer"
            >
              {showPaytable ? 'ซ่อนตารางจ่าย' : 'ตารางจ่าย (20 ไลน์)'}
            </button>
          </div>
        )}
      </div>

      {machine === 'olympus1000' && (
        <div className="my-auto">
          <Olympus1000Cabinet
            bankroll={bankroll}
            onAdjustBankroll={onAdjustBankroll}
            onRecordRound={onRecordRound}
            onActiveBetChange={onActiveBetChange}
          />
        </div>
      )}

      {machine === 'pgcascade' && (
        <div className="my-auto">
          <PgCascadeCabinet
            bankroll={bankroll}
            onAdjustBankroll={onAdjustBankroll}
            onRecordRound={onRecordRound}
            onActiveBetChange={onActiveBetChange}
          />
        </div>
      )}

      {machine === 'duelreels' && (
        <div className="my-auto">
          <DuelReelsCabinet
            bankroll={bankroll}
            onAdjustBankroll={onAdjustBankroll}
            onRecordRound={onRecordRound}
            onActiveBetChange={onActiveBetChange}
          />
        </div>
      )}

      {machine === 'royal20' && (
        <>
      {/* Main Cabinet */}
      <div className="my-auto flex flex-col items-center gap-3">
        {/* Active Free Spins Bonus Meter */}
        {inFreeSpins && (
          <div
            className="w-full max-w-3xl flex items-center justify-between rounded-xl border border-[#F59E0B] bg-[#3B1F0B]/90 px-4 py-2 text-xs sm:text-sm"
            data-testid="slots-freespin-bar"
          >
            <span className="font-bold text-[#FDE68A]">
              โหมดโบนัสฟรีสปิน · คงเหลือ {freeSpinsLeft} รอบ
            </span>
            <span className="font-mono-num font-bold text-[#34D399]">
              ตัวคูณสะสม x{bonusMultiplier}
            </span>
          </div>
        )}

        {showPaytable && (
          <div className="w-full grid grid-cols-2 sm:grid-cols-3 gap-2 bg-[#0E141A] border border-[#D4AF37]/25 rounded-xl p-3">
            {SLOT_SYMBOLS.map((sym) => (
              <div
                key={sym.id}
                className="flex items-center gap-2.5 bg-[#151D26] rounded-lg px-2.5 py-2"
              >
                <SlotSymbolArt symbol={sym.id} size={32} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5F0E6] truncate">
                    {sym.labelTh}
                  </div>
                  <div className="font-mono-num text-[11px] text-[#E6C767]">
                    3x:{sym.payouts[3]} · 4x:{sym.payouts[4]} · 5x:{sym.payouts[5]}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5x3 Gold-Framed Reel Window */}
        <div
          className={`w-full max-w-3xl rounded-2xl border-2 bg-[#0C1116] p-3 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] transition-colors ${
            inFreeSpins ? 'border-[#F59E0B]' : 'border-[#D4AF37]/65'
          }`}
        >
          <div className="grid grid-cols-5 gap-2 sm:gap-3" data-testid="slots-grid">
            {[0, 1, 2, 3, 4].map((col) => (
              <div
                key={col}
                className={`flex flex-col gap-2 sm:gap-2.5 rounded-xl bg-[#161D25] border border-[#D4AF37]/20 p-1.5 sm:p-2 ${
                  spinningReels[col] ? 'animate-slot-jiggle' : ''
                }`}
              >
                {[0, 1, 2].map((row) => {
                  const symId = grid[row][col];
                  const isWinCell = winningCells.has(`${row}-${col}`);
                  return (
                    <div
                      key={`${row}-${col}`}
                      className={`h-20 sm:h-24 rounded-lg flex flex-col items-center justify-center transition-colors duration-150 ${
                        isWinCell
                          ? 'bg-[#D4AF37]/25 border-2 border-[#D4AF37]'
                          : 'bg-[#0F151B] border border-white/5'
                      }`}
                    >
                      <SlotSymbolArt symbol={symId} size={50} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Outcome Readout Strip */}
          <div className="mt-4 min-h-[38px] flex items-center justify-center">
            {isSpinning ? (
              <span className="text-sm font-medium text-[#E6C767]">
                {inFreeSpins ? `กำลังหมุนฟรีสปิน (ตัวคูณ x${bonusMultiplier})...` : 'กำลังหมุนวงล้อ...'}
              </span>
            ) : lastResult ? (
              lastResult.totalPayout > 0 || lastResult.freeSpinsAwarded > 0 ? (
                <div
                  className="flex flex-wrap items-center justify-center gap-2 text-sm sm:text-base text-center"
                  data-testid="slots-result-banner"
                >
                  <span className="font-bold text-[#34D399]">
                    {lastResult.winTier === 'jackpot'
                      ? 'SUPER JACKPOT! '
                      : lastResult.winTier === 'mega'
                      ? 'MEGA WIN! '
                      : lastResult.winTier === 'big'
                      ? 'BIG WIN! '
                      : 'ชนะรางวัล! '}
                    +{formatChips(lastResult.totalPayout)} ชิป
                  </span>
                  {lastResult.freeSpinsAwarded > 0 && (
                    <span className="font-bold text-[#FDE68A]">
                      · รับฟรีสปิน +{lastResult.freeSpinsAwarded} รอบ!
                    </span>
                  )}
                  {lastResult.wins.length > 0 && (
                    <span className="text-xs text-[#E5DEC9]">
                      · {lastResult.wins.length} เพย์ไลน์ (
                      {SLOT_SYMBOL_MAP[lastResult.wins[0].symbol].labelTh} x{lastResult.wins[0].count}
                      {lastResult.wins[0].hasWildMultiplier ? ' · WILD x2' : ''})
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-sm text-[#C8BEAA]" data-testid="slots-result-banner">
                  ไม่ถูกรางวัลในรอบนี้ ลองหมุนอีกครั้ง
                </span>
              )
            ) : (
              <span className="text-xs sm:text-sm text-[#C8BEAA]">
                20 เพย์ไลน์อัตโนมัติ · สะสม 3 SCATTER เพื่อเข้าฟรีสปินพร้อมตัวคูณเพิ่มทุกครั้งที่ชนะ
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Control Dock */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#D4AF37]/20">
        <div data-testid="slots-bet-amount">
          <BetControlBar
            bet={bet}
            bankroll={bankroll}
            disabled={isSpinning || inFreeSpins}
            onChangeBet={setBet}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => executeSpin(true)}
            disabled={isSpinning || inFreeSpins || bankroll < bonusBuyCost}
            className="px-3.5 py-2.5 rounded-lg border border-[#F59E0B]/50 bg-[#3B1F0B] text-xs sm:text-sm font-semibold text-[#FDE68A] hover:bg-[#522B0F] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ซื้อฟรีสปิน ({formatChips(bonusBuyCost)})
          </button>

          <button
            type="button"
            onClick={() => {
              if (autoSpinsLeft > 0) {
                setAutoSpinsLeft(0);
              } else {
                setAutoSpinsLeft(10);
              }
            }}
            disabled={!inFreeSpins && bankroll < bet && autoSpinsLeft === 0}
            className={`px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              autoSpinsLeft > 0
                ? 'border-[#F87171]/60 bg-[#3B1217] text-[#FCA5A5]'
                : 'border-[#D4AF37]/30 bg-[#121920] text-[#E5DEC9] hover:bg-[#1B242E]'
            }`}
          >
            {autoSpinsLeft > 0 ? `หยุดออโต้ (${autoSpinsLeft})` : 'ออโต้ 10 รอบ'}
          </button>

          <button
            type="button"
            onClick={() => executeSpin(false)}
            disabled={isSpinning || (!inFreeSpins && bankroll < bet)}
            className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm sm:text-base font-bold hover:bg-[#E2C258] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSpinning ? 'กำลังหมุน...' : inFreeSpins ? `หมุนฟรี (${freeSpinsLeft})` : 'หมุนวงล้อ'}
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
