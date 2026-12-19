import React, { useEffect, useRef, useState } from 'react';
import {
  computeMinesMultiplier,
  generateMinesBoard,
  GoalCorner,
  PENALTY_LADDER,
  PLINKO_MULTIPLIERS,
  PlinkoDropOutcome,
  PlinkoRisk,
  PlinkoRows,
  shootPenaltyKick,
  simulatePlinkoDrop,
} from '../../game/arcadeMini';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { BetControlBar } from '../BetControlBar';
import { GameTableProps } from './BaccaratGame';

type ArcadeTab = 'mines' | 'plinko' | 'penalty';

export const ArcadeMiniGames: React.FC<GameTableProps & { initialTab?: ArcadeTab }> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
  minBet = 10,
  maxBet,
  currencyMode = 'THB',
  initialTab = 'mines',
}) => {
  const effectiveMin = Math.max(10, minBet);
  const effectiveMax = maxBet ?? Number.POSITIVE_INFINITY;
  const [tab, setTab] = useState<ArcadeTab>(initialTab);
  const [bet, setBet] = useState<number>(() => Math.min(Math.max(100, effectiveMin), effectiveMax));

  useEffect(() => {
    setBet((prev) => Math.min(Math.max(prev, effectiveMin), effectiveMax));
  }, [effectiveMin, effectiveMax]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // ==================== MINES STATE ====================
  const [minesCount, setMinesCount] = useState<number>(3);
  const [minesPhase, setMinesPhase] = useState<'idle' | 'playing' | 'busted' | 'cashed'>('idle');
  const [minesBoard, setMinesBoard] = useState<boolean[]>(() => Array<boolean>(25).fill(false));
  const [revealedTiles, setRevealedTiles] = useState<boolean[]>(() => Array<boolean>(25).fill(false));
  const [minesStake, setMinesStake] = useState<number>(0);
  const [minesMsg, setMinesMsg] = useState<string>('');

  // ==================== PLINKO STATE ====================
  const [plinkoRows, setPlinkoRows] = useState<PlinkoRows>(12);
  const [plinkoRisk, setPlinkoRisk] = useState<PlinkoRisk>('medium');
  const [plinkoDrop, setPlinkoDrop] = useState<PlinkoDropOutcome | null>(null);
  const [plinkoStep, setPlinkoStep] = useState<number>(0);
  const [plinkoDropping, setPlinkoDropping] = useState<boolean>(false);
  const [plinkoHistory, setPlinkoHistory] = useState<number[]>([4, 1.1, 11, 0.6, 2]);
  const plinkoTimerRef = useRef<number | null>(null);

  // ==================== PENALTY SHOOT-OUT STATE ====================
  const [penPhase, setPenPhase] = useState<'idle' | 'playing' | 'saved' | 'cashed'>('idle');
  const [penStep, setPenStep] = useState<number>(0); // goals scored 0..5
  const [penStake, setPenStake] = useState<number>(0);
  const [penLastShot, setPenLastShot] = useState<{ player: GoalCorner; keeper: GoalCorner; scored: boolean } | null>(null);
  const [penMsg, setPenMsg] = useState<string>('');

  useEffect(() => {
    const active =
      (tab === 'mines' && minesPhase === 'playing' ? minesStake : 0) +
      (tab === 'plinko' && plinkoDropping ? bet : 0) +
      (tab === 'penalty' && penPhase === 'playing' ? penStake : 0);
    onActiveBetChange(active);
  }, [tab, minesPhase, minesStake, plinkoDropping, bet, penPhase, penStake, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (plinkoTimerRef.current !== null) window.clearInterval(plinkoTimerRef.current);
    };
  }, []);

  // -------------------- MINES HANDLERS --------------------
  const safeCount = revealedTiles.filter((rev, idx) => rev && !minesBoard[idx]).length;
  const minesMult = computeMinesMultiplier(minesCount, safeCount);
  const nextMinesMult = computeMinesMultiplier(minesCount, safeCount + 1);

  const startMines = () => {
    if (minesPhase === 'playing' || bankroll < bet || bet < effectiveMin || bet > effectiveMax) return;
    onAdjustBankroll(-bet);
    soundEngine.playChip();
    setMinesStake(bet);
    setMinesBoard(generateMinesBoard(minesCount));
    setRevealedTiles(Array<boolean>(25).fill(false));
    setMinesMsg('');
    setMinesPhase('playing');
  };

  const clickMineTile = (idx: number) => {
    if (minesPhase !== 'playing' || revealedTiles[idx]) return;
    const nextRev = [...revealedTiles];
    nextRev[idx] = true;
    setRevealedTiles(nextRev);

    if (minesBoard[idx]) {
      soundEngine.playLose();
      setMinesPhase('busted');
      setMinesMsg(`เหยียบระเบิด! เสีย ${formatChips(minesStake)} ชิป`);
      onRecordRound(-minesStake);
      setMinesStake(0);
    } else {
      soundEngine.playTick();
      const newSafe = safeCount + 1;
      if (newSafe >= 25 - minesCount) {
        const mult = computeMinesMultiplier(minesCount, newSafe);
        const ret = Math.round(minesStake * mult);
        onAdjustBankroll(ret);
        soundEngine.playWin(true);
        setMinesPhase('cashed');
        setMinesMsg(`เปิดเพชรครบกระดาน! รับ ${mult}x (+${formatChips(ret)} ชิป)`);
        onRecordRound(ret - minesStake);
        setMinesStake(0);
      }
    }
  };

  const cashOutMines = () => {
    if (minesPhase !== 'playing' || safeCount === 0) return;
    const ret = Math.round(minesStake * minesMult);
    onAdjustBankroll(ret);
    soundEngine.playWin(minesMult >= 2);
    setMinesPhase('cashed');
    setMinesMsg(`ถอนเพชรสำเร็จที่ ${minesMult}x (+${formatChips(ret)} ชิป)`);
    onRecordRound(ret - minesStake);
    setMinesStake(0);
  };

  // -------------------- PLINKO HANDLERS --------------------
  const dropPlinkoBall = () => {
    if (plinkoDropping || bankroll < bet || bet < effectiveMin || bet > effectiveMax) return;
    onAdjustBankroll(-bet);
    soundEngine.playChip();
    const outcome = simulatePlinkoDrop(plinkoRows, plinkoRisk);
    setPlinkoDrop(outcome);
    setPlinkoStep(0);
    setPlinkoDropping(true);

    let step = 0;
    plinkoTimerRef.current = window.setInterval(() => {
      step++;
      setPlinkoStep(step);
      soundEngine.playTick();
      if (step >= plinkoRows) {
        if (plinkoTimerRef.current !== null) {
          window.clearInterval(plinkoTimerRef.current);
          plinkoTimerRef.current = null;
        }
        const payout = Math.round(bet * outcome.multiplier);
        if (payout > 0) onAdjustBankroll(payout);
        if (outcome.multiplier >= 2) soundEngine.playWin(outcome.multiplier >= 10);
        else if (outcome.multiplier < 1) soundEngine.playLose();
        onRecordRound(payout - bet);
        setPlinkoHistory((prev) => [outcome.multiplier, ...prev.slice(0, 7)]);
        setPlinkoDropping(false);
      }
    }, 85);
  };

  // -------------------- PENALTY HANDLERS --------------------
  const startPenalty = () => {
    if (penPhase === 'playing' || bankroll < bet || bet < effectiveMin || bet > effectiveMax) return;
    onAdjustBankroll(-bet);
    soundEngine.playChip();
    setPenStake(bet);
    setPenStep(0);
    setPenLastShot(null);
    setPenMsg('');
    setPenPhase('playing');
  };

  const takePenaltyShot = (corner: GoalCorner) => {
    if (penPhase !== 'playing') return;
    const outcome = shootPenaltyKick(corner);
    setPenLastShot({ player: corner, keeper: outcome.keeperCorner, scored: outcome.scored });

    if (!outcome.scored) {
      soundEngine.playLose();
      setPenPhase('saved');
      setPenMsg(`ผู้รักษาประตูเซฟได้! เสีย ${formatChips(penStake)} ชิป`);
      onRecordRound(-penStake);
      setPenStake(0);
      return;
    }

    const nextStep = penStep + 1;
    setPenStep(nextStep);
    soundEngine.playWin(false);
    if (nextStep >= PENALTY_LADDER.length) {
      const mult = PENALTY_LADDER[PENALTY_LADDER.length - 1];
      const ret = Math.round(penStake * mult);
      onAdjustBankroll(ret);
      soundEngine.playWin(true);
      setPenPhase('cashed');
      setPenMsg(`ยิงเข้าครบ 5 ลูกรวด! รับ ${mult}x (+${formatChips(ret)} ชิป)`);
      onRecordRound(ret - penStake);
      setPenStake(0);
    } else {
      setPenMsg(`เข้าประตู! ตัวคูณปัจจุบัน ${PENALTY_LADDER[nextStep - 1]}x — ยิงต่อหรือรับเงินได้เลย`);
    }
  };

  const cashOutPenalty = () => {
    if (penPhase !== 'playing' || penStep === 0) return;
    const mult = PENALTY_LADDER[penStep - 1];
    const ret = Math.round(penStake * mult);
    onAdjustBankroll(ret);
    soundEngine.playWin(true);
    setPenPhase('cashed');
    setPenMsg(`รับเงินจุดโทษที่ ${mult}x (+${formatChips(ret)} ชิป)`);
    onRecordRound(ret - penStake);
    setPenStake(0);
  };

  const plinkoBuckets = PLINKO_MULTIPLIERS[plinkoRows][plinkoRisk];

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Sub-Game Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['mines', '💣 กู้ระเบิด (Mines)'],
              ['plinko', '🔻 พลิงโกะ (Plinko)'],
              ['penalty', '⚽ ยิงจุดโทษ (Penalty)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold border cursor-pointer whitespace-nowrap ${
                tab === id
                  ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]'
                  : 'bg-[#121920] text-[#E5DEC9] border-[#D4AF37]/25 hover:bg-[#1B242E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#C8BEAA]">
          มินิเกมอาร์เคดสไตล์ Spribe · SmartSoft · Evoplay
        </span>
      </div>

      {/* ==================== TAB 1: MINES ==================== */}
      {tab === 'mines' && (
        <div className="my-auto flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-between w-full max-w-lg gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#C8BEAA]">จำนวนระเบิด:</span>
              {[1, 3, 5, 10, 15, 20].map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={minesPhase === 'playing'}
                  onClick={() => setMinesCount(m)}
                  className={`px-2.5 py-1 rounded font-mono-num text-xs font-bold border cursor-pointer ${
                    minesCount === m
                      ? 'bg-[#EF4444] text-white border-[#FCA5A5]'
                      : 'bg-[#121920] text-[#E5DEC9] border-white/15'
                  } disabled:opacity-40`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="font-mono-num text-xs font-bold text-[#34D399]">
              ปัจจุบัน {minesMult}x → ถัดไป {nextMinesMult}x
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 w-full max-w-md bg-[#0E141A] p-3 rounded-2xl border border-[#D4AF37]/40" data-testid="mines-grid">
            {Array.from({ length: 25 }, (_, idx) => {
              const rev = revealedTiles[idx];
              const isMine = minesBoard[idx];
              const showAll = minesPhase === 'busted' || minesPhase === 'cashed';
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={minesPhase !== 'playing' || rev}
                  onClick={() => clickMineTile(idx)}
                  aria-label={`ช่อง ${idx + 1}`}
                  className={`h-14 sm:h-16 rounded-xl border-2 font-bold text-xl flex items-center justify-center cursor-pointer transition-all ${
                    rev && isMine
                      ? 'border-[#EF4444] bg-[#7F1D1D]'
                      : rev && !isMine
                      ? 'border-[#34D399] bg-[#064E3B]'
                      : showAll && isMine
                      ? 'border-[#EF4444]/40 bg-[#3B1217] opacity-70'
                      : 'border-white/15 bg-[#161F28] hover:border-[#D4AF37]/70'
                  }`}
                >
                  {rev || showAll ? (isMine ? '💣' : rev ? '💎' : '') : ''}
                </button>
              );
            })}
          </div>

          {minesMsg && (
            <div className="px-4 py-1 rounded-lg bg-[#0E141A] border border-[#D4AF37]/50 text-xs sm:text-sm font-bold text-[#FAF5E8]">
              {minesMsg}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: PLINKO ==================== */}
      {tab === 'plinko' && (
        <div className="my-auto flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-between w-full max-w-2xl gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#C8BEAA]">แถว:</span>
              {([8, 12, 16] as PlinkoRows[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={plinkoDropping}
                  onClick={() => setPlinkoRows(r)}
                  className={`px-2.5 py-1 rounded font-mono-num text-xs font-bold border cursor-pointer ${
                    plinkoRows === r ? 'bg-[#D4AF37] text-[#0B0F13] border-[#D4AF37]' : 'bg-[#121920] text-[#E5DEC9] border-white/15'
                  }`}
                >
                  {r}
                </button>
              ))}
              <span className="text-xs text-[#C8BEAA] ml-2">ความเสี่ยง:</span>
              {(['low', 'medium', 'high'] as PlinkoRisk[]).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  disabled={plinkoDropping}
                  onClick={() => setPlinkoRisk(rk)}
                  className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                    plinkoRisk === rk ? 'bg-[#F59E0B] text-[#0B0F13] border-[#FDE68A]' : 'bg-[#121920] text-[#E5DEC9] border-white/15'
                  }`}
                >
                  {rk === 'low' ? 'ต่ำ' : rk === 'medium' ? 'กลาง' : 'สูง (1,000x)'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {plinkoHistory.map((m, i) => (
                <span
                  key={i}
                  className={`px-2 py-0.5 rounded font-mono-num text-[11px] font-bold ${
                    m >= 5 ? 'bg-[#D4AF37] text-[#0B0F13]' : m >= 1 ? 'bg-[#083324] text-[#6EE7B7]' : 'bg-[#2A1215] text-[#FCA5A5]'
                  }`}
                >
                  {m}x
                </span>
              ))}
            </div>
          </div>

          <div className="w-full max-w-2xl rounded-2xl border border-[#D4AF37]/40 bg-[#0B1117] p-4 flex flex-col items-center">
            <svg viewBox="0 0 420 260" className="w-full max-w-xl h-56 sm:h-64" data-testid="plinko-board">
              {Array.from({ length: plinkoRows }, (_, rowIdx) => {
                const count = rowIdx + 3;
                const y = 18 + (rowIdx / plinkoRows) * 205;
                const spacing = 360 / (plinkoRows + 3);
                const startX = 210 - ((count - 1) * spacing) / 2;
                return Array.from({ length: count }, (__, pegIdx) => (
                  <circle
                    key={`${rowIdx}-${pegIdx}`}
                    cx={startX + pegIdx * spacing}
                    cy={y}
                    r={plinkoRows === 16 ? 2.6 : 3.4}
                    fill="#E5DEC9"
                    opacity={0.75}
                  />
                ));
              })}

              {/* Animated Ball Path */}
              {plinkoDrop && (() => {
                const spacing = 360 / (plinkoRows + 3);
                let x = 210;
                const activeSteps = Math.min(plinkoStep, plinkoDrop.directions.length);
                for (let i = 0; i < activeSteps; i++) {
                  x += plinkoDrop.directions[i] === 'R' ? spacing * 0.5 : -spacing * 0.5;
                }
                const y = 12 + (activeSteps / plinkoRows) * 212;
                return <circle cx={x} cy={y} r={6} fill="#F59E0B" stroke="#FEF08A" strokeWidth={2} />;
              })()}
            </svg>

            {/* Bottom Multiplier Buckets */}
            <div className="flex items-center justify-center gap-1 w-full overflow-x-auto pt-1">
              {plinkoBuckets.map((m, idx) => {
                const hit = !plinkoDropping && plinkoDrop?.bucketIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`flex-1 min-w-[22px] py-1.5 rounded text-center font-mono-num text-[10px] font-extrabold border ${
                      hit
                        ? 'bg-[#D4AF37] text-[#0B0F13] border-[#FAF5E8] scale-105'
                        : m >= 10
                        ? 'bg-[#7F1D1D] text-[#FEF2F2] border-[#EF4444]/50'
                        : m >= 1
                        ? 'bg-[#92400E] text-[#FEF3C7] border-[#F59E0B]/40'
                        : 'bg-[#1E293B] text-[#94A3B8] border-white/10'
                    }`}
                  >
                    {m}x
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: PENALTY SHOOT-OUT ==================== */}
      {tab === 'penalty' && (
        <div className="my-auto flex flex-col items-center gap-3">
          <div className="flex items-center gap-2">
            {PENALTY_LADDER.map((m, idx) => {
              const passed = penStep > idx;
              const current = penStep === idx && penPhase === 'playing';
              return (
                <span
                  key={m}
                  className={`px-3 py-1 rounded-lg font-mono-num text-xs font-extrabold border ${
                    passed
                      ? 'bg-[#10B981] text-[#0B0F13] border-[#6EE7B7]'
                      : current
                      ? 'bg-[#D4AF37] text-[#0B0F13] border-[#FAF5E8]'
                      : 'bg-[#121920] text-[#C8BEAA] border-white/15'
                  }`}
                >
                  ลูก {idx + 1}: {m}x
                </span>
              );
            })}
          </div>

          <div className="w-full max-w-lg rounded-2xl border-2 border-[#D4AF37]/50 bg-[#0A2E1C] p-5 flex flex-col items-center gap-3">
            <div className="w-full border-4 border-white/85 border-b-0 rounded-t-xl p-4 bg-[#061D12] grid grid-cols-3 gap-2.5">
              {(
                [
                  [0, 'บนซ้าย ↖'],
                  [2, 'กลางเป้า 🎯'],
                  [1, 'บนขวา ↗'],
                  [3, 'ล่างซ้าย ↙'],
                  [-1, 'ผู้รักษาประตู 🧤'],
                  [4, 'ล่างขวา ↘'],
                ] as const
              ).map(([cornerId, label]) => {
                if (cornerId === -1) {
                  return (
                    <div
                      key="keeper"
                      className="h-16 rounded-lg bg-[#0F3D26] border border-white/15 flex items-center justify-center text-xs font-bold text-[#93C5FD]"
                    >
                      {penLastShot ? (penLastShot.scored ? '⚽ โกล์พลาด!' : '🧤 เซฟได้!') : label}
                    </div>
                  );
                }
                const c = cornerId as GoalCorner;
                const wasShot = penLastShot?.player === c;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={penPhase !== 'playing'}
                    onClick={() => takePenaltyShot(c)}
                    className={`h-16 rounded-lg border-2 font-bold text-xs sm:text-sm cursor-pointer transition-all ${
                      wasShot && penLastShot?.scored
                        ? 'border-[#34D399] bg-[#083324] text-[#6EE7B7]'
                        : wasShot && !penLastShot?.scored
                        ? 'border-[#EF4444] bg-[#3B1217] text-[#FCA5A5]'
                        : 'border-dashed border-white/35 bg-[#0C2F1E] text-[#FAF5E8] hover:border-[#D4AF37]'
                    } disabled:opacity-55`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {penMsg && (
              <div className="px-4 py-1 rounded-lg bg-[#0E141A] border border-[#D4AF37]/50 text-xs sm:text-sm font-bold text-[#FAF5E8]">
                {penMsg}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Shared Bottom Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#D4AF37]/20">
        <BetControlBar
          bet={bet}
          bankroll={bankroll}
          minBet={effectiveMin}
          maxBet={maxBet}
          currencyMode={currencyMode}
          disabled={
            (tab === 'mines' && minesPhase === 'playing') ||
            (tab === 'plinko' && plinkoDropping) ||
            (tab === 'penalty' && penPhase === 'playing')
          }
          onChangeBet={setBet}
        />

        <div className="flex items-center gap-2 ml-auto">
          {tab === 'mines' && (
            minesPhase === 'playing' ? (
              <button
                type="button"
                disabled={safeCount === 0}
                onClick={cashOutMines}
                className="px-7 py-2.5 rounded-lg bg-[#10B981] text-[#0B0F13] text-sm font-extrabold disabled:opacity-35 cursor-pointer"
              >
                รับเงิน ({formatChips(Math.round(minesStake * minesMult))})
              </button>
            ) : (
              <button
                type="button"
                disabled={bankroll < bet || bet < effectiveMin || bet > effectiveMax}
                onClick={startMines}
                className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
              >
                เริ่มขุดเพชร ({formatChips(bet)} ชิป)
              </button>
            )
          )}

          {tab === 'plinko' && (
            <button
              type="button"
              disabled={plinkoDropping || bankroll < bet || bet < effectiveMin || bet > effectiveMax}
              onClick={dropPlinkoBall}
              className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
            >
              {plinkoDropping ? 'กำลังหล่น...' : `ปล่อยลูกพลิงโกะ (${formatChips(bet)} ชิป)`}
            </button>
          )}

          {tab === 'penalty' && (
            penPhase === 'playing' ? (
              <button
                type="button"
                disabled={penStep === 0}
                onClick={cashOutPenalty}
                className="px-7 py-2.5 rounded-lg bg-[#10B981] text-[#0B0F13] text-sm font-extrabold disabled:opacity-35 cursor-pointer"
              >
                รับเงิน ({penStep > 0 ? formatChips(Math.round(penStake * PENALTY_LADDER[penStep - 1])) : 0})
              </button>
            ) : (
              <button
                type="button"
                disabled={bankroll < bet || bet < effectiveMin || bet > effectiveMax}
                onClick={startPenalty}
                className="px-7 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-extrabold disabled:opacity-40 cursor-pointer"
              >
                เริ่มดวลจุดโทษ ({formatChips(bet)} ชิป)
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};
