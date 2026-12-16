import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CRAZY_WHEEL_SEGMENTS,
  CrazyWheelBets,
  EMPTY_WHEEL_BETS,
  generateCashHuntTargets,
  isBonusSpot,
  settleBonusMultiplier,
  settleNumberSpot,
  spinCrazyWheel,
  TopSlotResult,
  TYCOON_BOARD_TILES,
  WHEEL_SPOTS,
  WheelSpot,
} from '../../game/crazyWheel';
import { secureRandom } from '../../game/rng';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue, formatChipShort } from '../CasinoChip';
import { GameTableProps } from './BaccaratGame';

const SEG_DEG = 360 / CRAZY_WHEEL_SEGMENTS.length;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, rIn: number, rOut: number, start: number, end: number) {
  const p1 = polar(cx, cy, rOut, start);
  const p2 = polar(cx, cy, rOut, end);
  const p3 = polar(cx, cy, rIn, end);
  const p4 = polar(cx, cy, rIn, start);
  return `M ${p1.x} ${p1.y} A ${rOut} ${rOut} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rIn} ${rIn} 0 0 0 ${p4.x} ${p4.y} Z`;
}

type BonusModalState =
  | { kind: 'coinflip'; topMult: number; redMult: number; blueMult: number; resultSide?: 'red' | 'blue' }
  | { kind: 'cashhunt'; topMult: number; targets: number[]; pickedIdx: number | null }
  | { kind: 'pachinko'; topMult: number; slots: number[]; landedSlot: number | null }
  | { kind: 'tycoon'; topMult: number; rollsLeft: number; pos: number; totalMult: number; lastDice?: [number, number]; done: boolean };

export const CrazyWheelGame: React.FC<GameTableProps> = ({
  bankroll,
  onAdjustBankroll,
  onRecordRound,
  onActiveBetChange,
}) => {
  const [selectedChip, setSelectedChip] = useState<ChipValue>(100);
  const [bets, setBets] = useState<CrazyWheelBets>(EMPTY_WHEEL_BETS);
  const [lastBets, setLastBets] = useState<CrazyWheelBets>(EMPTY_WHEEL_BETS);
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [topSlot, setTopSlot] = useState<TopSlotResult>({ spot: 'tycoon', multiplier: 5, aligned: true });
  const [bonusModal, setBonusModal] = useState<BonusModalState | null>(null);
  const [history, setHistory] = useState<WheelSpot[]>(['1', 'tycoon', '2', 'cashhunt', '5', '10', 'coinflip', '1']);
  const [outcomeBanner, setOutcomeBanner] = useState<{ label: string; netProfit: number } | null>(null);

  const timerRef = useRef<number | null>(null);
  const bankrollRef = useRef(bankroll);
  bankrollRef.current = bankroll;
  const betsRef = useRef(bets);
  betsRef.current = bets;
  const spinningRef = useRef(spinning);
  spinningRef.current = spinning;
  const modalOpenRef = useRef(Boolean(bonusModal));
  modalOpenRef.current = Boolean(bonusModal);
  const bonusSettledRef = useRef(false);

  const sumBets = (b: CrazyWheelBets) => Object.values(b).reduce((s, v) => s + v, 0);
  const totalBet = useMemo(() => sumBets(bets), [bets]);

  useEffect(() => {
    onActiveBetChange(totalBet);
  }, [totalBet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (!spinningRef.current && !modalOpenRef.current) {
        const refund = sumBets(betsRef.current);
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const placeBet = (spot: WheelSpot) => {
    if (spinningRef.current || modalOpenRef.current) return;
    const wager = Math.min(selectedChip, bankrollRef.current);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    setOutcomeBanner(null);
    const nextBets = { ...betsRef.current, [spot]: betsRef.current[spot] + wager };
    betsRef.current = nextBets;
    setBets(nextBets);
  };

  const clearBets = () => {
    const curTotal = sumBets(betsRef.current);
    if (spinningRef.current || modalOpenRef.current || curTotal === 0) return;
    bankrollRef.current += curTotal;
    betsRef.current = EMPTY_WHEEL_BETS;
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setBets(EMPTY_WHEEL_BETS);
  };

  const rebetLast = () => {
    if (spinningRef.current || modalOpenRef.current) return;
    const needed = sumBets(lastBets);
    const curTotal = sumBets(betsRef.current);
    if (needed === 0 || bankrollRef.current + curTotal < needed) return;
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
    setOutcomeBanner(null);
  };

  const completeBonus = (
    spot: 'coinflip' | 'cashhunt' | 'pachinko' | 'tycoon',
    finalMult: number,
    activeBets: CrazyWheelBets
  ) => {
    if (bonusSettledRef.current) return;
    bonusSettledRef.current = true;
    const staked = sumBets(activeBets);
    const totalReturn = settleBonusMultiplier(spot, activeBets, finalMult);
    const net = totalReturn - staked;
    if (totalReturn > 0) {
      bankrollRef.current += totalReturn;
      onAdjustBankroll(totalReturn);
      soundEngine.playWin(true);
    } else {
      soundEngine.playLose();
    }
    onRecordRound(net);
    setOutcomeBanner({
      label: `โบนัส ${WHEEL_SPOTS[spot].label} (${finalMult}x)!`,
      netProfit: net,
    });
    betsRef.current = EMPTY_WHEEL_BETS;
    modalOpenRef.current = false;
    setBets(EMPTY_WHEEL_BETS);
    setBonusModal(null);
  };

  const handleSpin = () => {
    const curTotal = sumBets(betsRef.current);
    if (spinningRef.current || modalOpenRef.current || curTotal === 0) return;
    const activeBets = { ...betsRef.current };
    setLastBets(activeBets);
    setOutcomeBanner(null);

    const { segmentIndex, spot, topSlot: rolledTop } = spinCrazyWheel();
    setTopSlot(rolledTop);
    spinningRef.current = true;
    setSpinning(true);

    const segCenter = segmentIndex * SEG_DEG;
    const nextAngle = wheelAngle + 360 * 4 + (360 - ((wheelAngle + segCenter) % 360));
    setWheelAngle(nextAngle);
    soundEngine.playTick();

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      spinningRef.current = false;
      setSpinning(false);
      setHistory((prev) => [spot, ...prev.slice(0, 11)]);
      const topMult = rolledTop.aligned && rolledTop.spot === spot ? rolledTop.multiplier : 1;

      if (!isBonusSpot(spot)) {
        const totalReturn = settleNumberSpot(spot as '1' | '2' | '5' | '10', activeBets, rolledTop);
        const net = totalReturn - sumBets(activeBets);
        if (totalReturn > 0) {
          bankrollRef.current += totalReturn;
          onAdjustBankroll(totalReturn);
          soundEngine.playWin(net >= 1000);
        } else {
          soundEngine.playLose();
        }
        onRecordRound(net);
        setOutcomeBanner({
          label: `วงล้อหยุดที่เลข ${spot}${topMult > 1 ? ` (Top Slot ${topMult}x!)` : ''}`,
          netProfit: net,
        });
        betsRef.current = EMPTY_WHEEL_BETS;
        setBets(EMPTY_WHEEL_BETS);
        return;
      }

      // Open interactive Bonus Round!
      bonusSettledRef.current = false;
      modalOpenRef.current = true;
      soundEngine.playWin(true);
      if (spot === 'coinflip') {
        const redMult = (5 + Math.floor(secureRandom() * 16)) * topMult;
        const blueMult = (10 + Math.floor(secureRandom() * 41)) * topMult;
        setBonusModal({ kind: 'coinflip', topMult, redMult, blueMult });
      } else if (spot === 'cashhunt') {
        setBonusModal({
          kind: 'cashhunt',
          topMult,
          targets: generateCashHuntTargets(topMult),
          pickedIdx: null,
        });
      } else if (spot === 'pachinko') {
        const slots = [7, 15, 25, 50, 100, 35, 10].map((v) => v * topMult);
        setBonusModal({ kind: 'pachinko', topMult, slots, landedSlot: null });
      } else {
        setBonusModal({
          kind: 'tycoon',
          topMult,
          rollsLeft: 3,
          pos: 0,
          totalMult: 0,
          done: false,
        });
      }
    }, 2400);
  };

  const spotOrder: WheelSpot[] = ['1', '2', '5', '10', 'coinflip', 'cashhunt', 'pachinko', 'tycoon'];
  const lastTotal = sumBets(lastBets);

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-6xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top Bar: History + Top Slot Mini Multiplier */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap">ประวัติวงล้อ</span>
          <div className="flex items-center gap-1">
            {history.map((sp, i) => (
              <span
                key={`${sp}-${i}`}
                style={{ backgroundColor: WHEEL_SPOTS[sp].color, color: WHEEL_SPOTS[sp].textColor }}
                className="px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap"
              >
                {WHEEL_SPOTS[sp].label}
              </span>
            ))}
          </div>
        </div>

        {/* Crazy Time Top Slot */}
        <div className="flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#18120B] px-3 py-1">
          <span className="text-[11px] font-semibold text-[#E6C767]">TOP SLOT</span>
          <span
            style={{ backgroundColor: WHEEL_SPOTS[topSlot.spot].color, color: WHEEL_SPOTS[topSlot.spot].textColor }}
            className="px-2 py-0.5 rounded text-xs font-bold"
          >
            {WHEEL_SPOTS[topSlot.spot].label}
          </span>
          <span className="font-mono-num text-xs font-extrabold text-[#FDE68A]">
            {topSlot.aligned ? `×${topSlot.multiplier}` : 'ไม่ตรงแนว'}
          </span>
        </div>
      </div>

      {/* Main Stage: 54-Segment Wheel + 8-Spot Betting Board */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-center my-auto">
        {/* Giant 54-Segment Money Wheel */}
        <div className="flex flex-col items-center gap-2">
          <div className="relative w-[260px] h-[260px] sm:w-[296px] sm:h-[296px]">
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-20 w-0 h-0 border-l-[9px] border-r-[9px] border-t-[16px] border-l-transparent border-r-transparent border-t-[#E6C767]"
              aria-hidden="true"
            />
            <svg viewBox="0 0 300 300" className="w-full h-full drop-shadow-[0_16px_35px_rgba(0,0,0,0.7)]">
              <circle cx="150" cy="150" r="146" fill="#2A160D" stroke="#D4AF37" strokeWidth="3.5" />
              <g
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transformOrigin: '150px 150px',
                  transition: spinning
                    ? 'transform 2400ms cubic-bezier(0.1, 0.88, 0.18, 1)'
                    : 'none',
                }}
              >
                {CRAZY_WHEEL_SEGMENTS.map((seg, idx) => {
                  const start = idx * SEG_DEG - SEG_DEG / 2;
                  const end = start + SEG_DEG;
                  const def = WHEEL_SPOTS[seg];
                  const mid = idx * SEG_DEG;
                  const pos = polar(150, 150, 114, mid);
                  return (
                    <g key={idx}>
                      <path
                        d={slicePath(150, 150, 44, 138, start, end)}
                        fill={def.color}
                        stroke="#0B0F13"
                        strokeWidth="0.9"
                      />
                      <text
                        x={pos.x}
                        y={pos.y}
                        fill={def.textColor}
                        fontSize={seg.length > 2 ? '6.2' : '9'}
                        fontWeight="800"
                        fontFamily="Prompt, sans-serif"
                        textAnchor="middle"
                        dominantBaseline="central"
                        transform={`rotate(${mid + 90} ${pos.x} ${pos.y})`}
                      >
                        {def.label}
                      </text>
                    </g>
                  );
                })}
              </g>
              <circle cx="150" cy="150" r="36" fill="#12171D" stroke="#D4AF37" strokeWidth="3" />
              <text
                x="150"
                y="154"
                textAnchor="middle"
                fill="#E6C767"
                fontSize="12"
                fontWeight="800"
                fontFamily="Cinzel, serif"
              >
                CRAZY
              </text>
            </svg>
          </div>

          {outcomeBanner && !spinning && (
            <div
              className="text-xs sm:text-sm font-semibold bg-[#0E141A] border border-[#D4AF37]/50 rounded-lg px-4 py-1.5 text-center"
              data-testid="wheel-result-banner"
            >
              <span className="text-[#FAF5E8]">{outcomeBanner.label}</span>{' '}
              <span className={outcomeBanner.netProfit >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}>
                {outcomeBanner.netProfit >= 0
                  ? `+${formatChips(outcomeBanner.netProfit)}`
                  : formatChips(outcomeBanner.netProfit)}{' '}
                ชิป
              </span>
            </div>
          )}
        </div>

        {/* 8 Betting Spots (4 Number Spots + 4 Bonus Games) */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {spotOrder.map((spot) => {
              const def = WHEEL_SPOTS[spot];
              const isBoosted = topSlot.aligned && topSlot.spot === spot;
              return (
                <button
                  key={spot}
                  type="button"
                  onClick={() => placeBet(spot)}
                  disabled={spinning || Boolean(bonusModal)}
                  className="relative flex flex-col items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#0C1914]/90 hover:bg-[#132921] p-3.5 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <span
                    style={{ backgroundColor: def.color, color: def.textColor }}
                    className="px-3 py-1 rounded-md text-sm font-extrabold mb-1.5"
                  >
                    {def.label}
                  </span>
                  <span className="text-[11px] text-[#C8BEAA]">
                    {isBonusSpot(spot) ? 'รอบโบนัสพิเศษ' : `จ่าย ${spot}:1`}
                  </span>
                  {isBoosted && (
                    <span className="mt-1 font-mono-num text-[11px] font-bold text-[#FDE68A]">
                      Top Slot ×{topSlot.multiplier}
                    </span>
                  )}
                  {bets[spot] > 0 && (
                    <span className="mt-1.5 font-mono-num text-xs font-bold text-[#0B0F13] bg-[#E6C767] rounded px-2.5 py-0.5">
                      {formatChipShort(bets[spot])}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#C8BEAA] text-center">
            ลุ้นตัวคูณ Top Slot สูงสุด 50x และรอบโบนัส เหรียญทอง · ล่าขุมทรัพย์ · ปาจิงโกะ · กระดานเซียนเศรษฐี
          </p>
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
        <ChipTray
          selectedChip={selectedChip}
          onSelect={setSelectedChip}
          bankroll={bankroll}
          disabled={spinning || Boolean(bonusModal)}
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
            disabled={spinning || Boolean(bonusModal) || totalBet === 0}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 cursor-pointer"
          >
            ล้าง
          </button>
          <button
            type="button"
            onClick={rebetLast}
            disabled={spinning || Boolean(bonusModal) || lastTotal === 0 || bankroll + totalBet < lastTotal}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs sm:text-sm font-medium text-[#E5DEC9] hover:bg-[#1B242E] disabled:opacity-35 cursor-pointer"
          >
            แทงซ้ำ
          </button>
          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning || Boolean(bonusModal) || totalBet === 0}
            className="px-6 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0F13] text-sm font-bold hover:bg-[#E2C258] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {spinning ? 'กำลังหมุน...' : 'หมุนวงล้อมหาสนุก'}
          </button>
        </div>
      </div>

      {/* Interactive Bonus Round Overlays */}
      {bonusModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border-2 border-[#D4AF37] bg-[#10171E] p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            {bonusModal.kind === 'coinflip' && (
              <>
                <h3 className="font-display text-2xl font-bold text-[#E6C767]">โบนัสเหรียญ 2 สี (COIN FLIP)</h3>
                <p className="mt-1 text-xs text-[#C8BEAA]">กดโยนเหรียญเพื่อสุ่มรับตัวคูณระหว่างฝั่งแดงหรือน้ำเงิน</p>
                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div className={`rounded-xl border p-4 ${bonusModal.resultSide === 'red' ? 'border-[#D4AF37] bg-[#7F1D1D]' : 'border-white/15 bg-[#3F1215]'}`}>
                    <div className="text-sm font-bold text-[#FCA5A5]">ฝั่งแดง</div>
                    <div className="font-mono-num text-3xl font-extrabold text-white mt-1">{bonusModal.redMult}x</div>
                  </div>
                  <div className={`rounded-xl border p-4 ${bonusModal.resultSide === 'blue' ? 'border-[#D4AF37] bg-[#1E3A8A]' : 'border-white/15 bg-[#12203F]'}`}>
                    <div className="text-sm font-bold text-[#93C5FD]">ฝั่งน้ำเงิน</div>
                    <div className="font-mono-num text-3xl font-extrabold text-white mt-1">{bonusModal.blueMult}x</div>
                  </div>
                </div>
                {!bonusModal.resultSide ? (
                  <button
                    type="button"
                    onClick={() => {
                      const side: 'red' | 'blue' = secureRandom() < 0.5 ? 'red' : 'blue';
                      setBonusModal({ ...bonusModal, resultSide: side });
                      soundEngine.playWin(true);
                    }}
                    className="mt-5 w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] font-bold cursor-pointer"
                  >
                    โยนเหรียญตัดสิน!
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      completeBonus(
                        'coinflip',
                        bonusModal.resultSide === 'red' ? bonusModal.redMult : bonusModal.blueMult,
                        betsRef.current
                      )
                    }
                    className="mt-5 w-full py-3 rounded-lg bg-[#10B981] text-[#0B0F13] font-bold cursor-pointer"
                  >
                    รับรางวัล ({bonusModal.resultSide === 'red' ? bonusModal.redMult : bonusModal.blueMult}x)
                  </button>
                )}
              </>
            )}

            {bonusModal.kind === 'cashhunt' && (
              <>
                <h3 className="font-display text-2xl font-bold text-[#34D399]">ล่าขุมทรัพย์ (CASH HUNT)</h3>
                <p className="mt-1 text-xs text-[#C8BEAA]">เลือกยิงเป้าที่ซ่อนตัวคูณลึกลับ 1 เป้าบนกระดาน</p>
                <div className="mt-4 grid grid-cols-4 gap-2.5">
                  {bonusModal.targets.map((val, idx) => {
                    const revealed = bonusModal.pickedIdx !== null;
                    const picked = bonusModal.pickedIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={revealed}
                        onClick={() => {
                          soundEngine.playWin(true);
                          setBonusModal({ ...bonusModal, pickedIdx: idx });
                        }}
                        className={`h-16 rounded-xl border font-mono-num font-bold transition-all cursor-pointer ${
                          picked
                            ? 'bg-[#D4AF37] text-[#0B0F13] border-white scale-105'
                            : revealed
                            ? 'bg-[#17212B] text-[#94A3B8] border-white/10'
                            : 'bg-[#0E2E20] hover:bg-[#14442F] text-[#FDE68A] border-[#D4AF37]/45'
                        }`}
                      >
                        {revealed ? `${val}x` : '🎯'}
                      </button>
                    );
                  })}
                </div>
                {bonusModal.pickedIdx !== null && (
                  <button
                    type="button"
                    onClick={() => completeBonus('cashhunt', bonusModal.targets[bonusModal.pickedIdx!], betsRef.current)}
                    className="mt-5 w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] font-bold cursor-pointer"
                  >
                    รับตัวคูณ {bonusModal.targets[bonusModal.pickedIdx]}x!
                  </button>
                )}
              </>
            )}

            {bonusModal.kind === 'pachinko' && (
              <>
                <h3 className="font-display text-2xl font-bold text-[#C084FC]">บอร์ดปาจิงโกะ (PACHINKO)</h3>
                <p className="mt-1 text-xs text-[#C8BEAA]">ปล่อยลูกบอลปาจิงโกะลงช่องตัวคูณด้านล่าง</p>
                <div className="mt-5 grid grid-cols-7 gap-1.5">
                  {bonusModal.slots.map((mult, idx) => (
                    <div
                      key={idx}
                      className={`py-3 rounded-lg border font-mono-num text-xs font-extrabold ${
                        bonusModal.landedSlot === idx
                          ? 'bg-[#D4AF37] text-[#0B0F13] border-white'
                          : 'bg-[#1D152B] text-[#E9D5FF] border-[#A855F7]/40'
                      }`}
                    >
                      {mult}x
                    </div>
                  ))}
                </div>
                {bonusModal.landedSlot === null ? (
                  <button
                    type="button"
                    onClick={() => {
                      const landed = Math.floor(secureRandom() * bonusModal.slots.length);
                      soundEngine.playWin(true);
                      setBonusModal({ ...bonusModal, landedSlot: landed });
                    }}
                    className="mt-5 w-full py-3 rounded-lg bg-[#A855F7] text-white font-bold cursor-pointer"
                  >
                    ปล่อยลูกบอลปาจิงโกะ!
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => completeBonus('pachinko', bonusModal.slots[bonusModal.landedSlot!], betsRef.current)}
                    className="mt-5 w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] font-bold cursor-pointer"
                  >
                    รับรางวัล {bonusModal.slots[bonusModal.landedSlot]}x!
                  </button>
                )}
              </>
            )}

            {bonusModal.kind === 'tycoon' && (
              <>
                <h3 className="font-display text-2xl font-bold text-[#F87171]">กระดานเซียนเศรษฐี (MONOPOLY)</h3>
                <p className="mt-1 text-xs text-[#C8BEAA]">
                  ทอยลูกเต๋าเดินเก็บตัวคูณบนกระดาน (เหลือ {bonusModal.rollsLeft} ครั้ง · ตัวคูณสะสม {bonusModal.totalMult}x)
                </p>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {TYCOON_BOARD_TILES.map((tile, idx) => (
                    <div
                      key={tile.nameTh}
                      className={`rounded-lg border p-2 text-center ${
                        bonusModal.pos === idx
                          ? 'bg-[#D4AF37] text-[#0B0F13] border-white font-bold'
                          : 'bg-[#171F28] text-[#E5DEC9] border-[#D4AF37]/25'
                      }`}
                    >
                      <div className="text-[11px] truncate">{tile.nameTh}</div>
                      <div className="font-mono-num text-xs font-extrabold">
                        {tile.multiplier * bonusModal.topMult}x
                      </div>
                    </div>
                  ))}
                </div>
                {!bonusModal.done ? (
                  <button
                    type="button"
                    onClick={() => {
                      const d1 = 1 + Math.floor(secureRandom() * 6);
                      const d2 = 1 + Math.floor(secureRandom() * 6);
                      const nextPos = (bonusModal.pos + d1 + d2) % TYCOON_BOARD_TILES.length;
                      const gained = TYCOON_BOARD_TILES[nextPos].multiplier * bonusModal.topMult;
                      const isDouble = d1 === d2;
                      const nextRolls = bonusModal.rollsLeft - 1 + (isDouble ? 1 : 0);
                      soundEngine.playTick();
                      setBonusModal({
                        ...bonusModal,
                        pos: nextPos,
                        totalMult: bonusModal.totalMult + gained,
                        rollsLeft: nextRolls,
                        lastDice: [d1, d2],
                        done: nextRolls <= 0,
                      });
                    }}
                    className="mt-5 w-full py-3 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer"
                  >
                    ทอยลูกเต๋า! {bonusModal.lastDice ? `(รอบที่แล้ว ${bonusModal.lastDice[0]}+${bonusModal.lastDice[1]})` : ''}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => completeBonus('tycoon', bonusModal.totalMult, betsRef.current)}
                    className="mt-5 w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0F13] font-bold cursor-pointer"
                  >
                    รับรางวัลเซียนเศรษฐี {bonusModal.totalMult}x!
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
