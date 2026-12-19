import React, { useEffect, useRef, useState } from 'react';
import {
  drawIceBoosters,
  EMPTY_ICE_BETS,
  generateIcePondHoles,
  ICE_FISHING_SEGMENTS,
  ICE_SPOT_CONFIGS,
  IceBoosterMap,
  IceFishCatch,
  IceFishingBets,
  IceFishingSpot,
  settleIceFishBonus,
  settleIceLeaf,
} from '../../game/iceFishing';
import { secureRandom } from '../../game/rng';
import { formatChips } from '../../game/storage';
import { soundEngine } from '../../game/sound';
import { ChipTray, ChipValue, formatChipShort } from '../CasinoChip';
import { GameTableProps } from './BaccaratGame';

export const IceFishingGame: React.FC<GameTableProps> = ({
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
  const [bets, setBets] = useState<IceFishingBets>(EMPTY_ICE_BETS);
  const [lastBets, setLastBets] = useState<IceFishingBets>(EMPTY_ICE_BETS);
  const [phase, setPhase] = useState<'betting' | 'spinning' | 'fishing' | 'result'>('betting');
  const [wheelDeg, setWheelDeg] = useState<number>(0);
  const [boosters, setBoosters] = useState<IceBoosterMap>(() => drawIceBoosters());
  const [landedSpot, setLandedSpot] = useState<IceFishingSpot | null>(null);
  const [pondHoles, setPondHoles] = useState<IceFishCatch[]>([]);
  const [caughtHole, setCaughtHole] = useState<number | null>(null);
  const [resultText, setResultText] = useState<string>('');
  const [history, setHistory] = useState<IceFishingSpot[]>(['leaf1', 'lilBlues', 'leaf2', 'bigOranges', 'leaf1', 'hugeReds']);

  const timerRef = useRef<number | null>(null);
  const bankrollRef = useRef<number>(bankroll);
  bankrollRef.current = bankroll;
  const betsRef = useRef<IceFishingBets>(bets);
  betsRef.current = bets;
  const activeBetsRef = useRef<IceFishingBets>(EMPTY_ICE_BETS);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const lockRef = useRef<boolean>(false);

  const sumBets = (b: IceFishingBets) => b.leaf1 + b.leaf2 + b.lilBlues + b.bigOranges + b.hugeReds;
  const totalBet = sumBets(bets);

  useEffect(() => {
    onActiveBetChange(phase === 'spinning' || phase === 'fishing' ? totalBet : 0);
  }, [phase, totalBet, onActiveBetChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (phaseRef.current === 'betting') {
        const refund = sumBets(betsRef.current);
        if (refund > 0) onAdjustBankroll(refund);
      }
    };
  }, [onAdjustBankroll]);

  const placeBet = (spot: IceFishingSpot) => {
    if (lockRef.current || phaseRef.current === 'spinning' || phaseRef.current === 'fishing') return;
    const resetting = phaseRef.current === 'result';
    if (resetting) {
      betsRef.current = EMPTY_ICE_BETS;
      setBets(EMPTY_ICE_BETS);
      setResultText('');
      phaseRef.current = 'betting';
      setPhase('betting');
    }
    const base = resetting ? EMPTY_ICE_BETS : betsRef.current;
    const room = Math.max(0, effectiveMax - sumBets(base));
    const wager = Math.min(selectedChip, bankrollRef.current, room);
    if (wager <= 0) return;
    bankrollRef.current -= wager;
    soundEngine.playChip();
    onAdjustBankroll(-wager);
    const nextBets = { ...base, [spot]: base[spot] + wager };
    betsRef.current = nextBets;
    setBets(nextBets);
  };

  const clearBets = () => {
    const curTotal = sumBets(betsRef.current);
    if (lockRef.current || phaseRef.current !== 'betting' || curTotal === 0) return;
    bankrollRef.current += curTotal;
    betsRef.current = EMPTY_ICE_BETS;
    soundEngine.playChip();
    onAdjustBankroll(curTotal);
    setBets(EMPTY_ICE_BETS);
  };

  const spinWheel = () => {
    const curTotal = sumBets(betsRef.current);
    if (lockRef.current || phaseRef.current !== 'betting' || curTotal < effectiveMin || curTotal > effectiveMax) return;
    lockRef.current = true;
    const activeBets = { ...betsRef.current };
    activeBetsRef.current = activeBets;
    setLastBets(activeBets);
    setResultText('');
    setCaughtHole(null);

    const nextBoosters = drawIceBoosters();
    setBoosters(nextBoosters);

    const segIdx = Math.floor(secureRandom() * ICE_FISHING_SEGMENTS.length);
    const spot = ICE_FISHING_SEGMENTS[segIdx];
    const segAngle = 360 / ICE_FISHING_SEGMENTS.length;
    const targetMod = (360 - (segIdx + 0.5) * segAngle) % 360;
    const currentMod = ((wheelDeg % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    setWheelDeg((prev) => prev + 360 * 5 + delta);
    setLandedSpot(spot);
    phaseRef.current = 'spinning';
    setPhase('spinning');
    soundEngine.playTick();

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      lockRef.current = false;
      setHistory((prev) => [spot, ...prev.slice(0, 9)]);
      if (spot === 'leaf1' || spot === 'leaf2') {
        const ret = settleIceLeaf(spot, activeBets, nextBoosters);
        if (ret > 0) {
          bankrollRef.current += ret;
          onAdjustBankroll(ret);
          soundEngine.playWin(ret >= curTotal * 3);
        } else {
          soundEngine.playLose();
        }
        onRecordRound(ret - sumBets(activeBets));
        const boostTxt = nextBoosters[spot] ? ` (น้ำแข็งคูณ x${nextBoosters[spot]})` : '';
        setResultText(
          ret > 0
            ? `ออก ${ICE_SPOT_CONFIGS[spot].labelTh}${boostTxt} · รับ +${formatChips(ret)} ชิป!`
            : `ออก ${ICE_SPOT_CONFIGS[spot].labelTh} — ไม่ถูกรางวัล`
        );
        phaseRef.current = 'result';
        setPhase('result');
      } else {
        // Trigger Interactive Fish Pond Bonus if bet placed on that pond (or watch bonus demo)
        const pondMult = nextBoosters[spot] ?? 1;
        setPondHoles(generateIcePondHoles(spot, pondMult));
        phaseRef.current = 'fishing';
        setPhase('fishing');
        soundEngine.playWin(true);
      }
    }, 2600);
  };

  const castFishingHole = (holeIdx: number) => {
    if (lockRef.current || phaseRef.current !== 'fishing' || caughtHole !== null || !landedSpot) return;
    if (landedSpot !== 'lilBlues' && landedSpot !== 'bigOranges' && landedSpot !== 'hugeReds') return;
    lockRef.current = true;
    setCaughtHole(holeIdx);
    const activeBets = activeBetsRef.current;
    const fish = pondHoles[holeIdx];
    const ret = settleIceFishBonus(landedSpot, activeBets, fish.multiplier);
    soundEngine.playWin(true);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      lockRef.current = false;
      if (ret > 0) {
        bankrollRef.current += ret;
        onAdjustBankroll(ret);
      }
      onRecordRound(ret - sumBets(activeBets));
      setResultText(
        ret > 0
          ? `ดึงขึ้นได้ ${fish.fishNameTh} (${fish.multiplier}x)! รับ +${formatChips(ret)} ชิป!`
          : `จับได้ ${fish.fishNameTh} (${fish.multiplier}x) — เสียดายไม่ได้วางเดิมพันบ่อนี้`
      );
      phaseRef.current = 'result';
      setPhase('result');
    }, 1100);
  };

  const rebetLast = () => {
    const needed = sumBets(lastBets);
    if (lockRef.current || needed === 0 || needed > effectiveMax || phaseRef.current === 'spinning' || phaseRef.current === 'fishing') return;
    const curTotal = phaseRef.current === 'betting' ? sumBets(betsRef.current) : 0;
    const avail = bankrollRef.current + curTotal;
    if (avail < needed) return;
    if (curTotal > 0) {
      bankrollRef.current += curTotal;
      onAdjustBankroll(curTotal);
    }
    bankrollRef.current -= needed;
    onAdjustBankroll(-needed);
    const nextBets = { ...lastBets };
    betsRef.current = nextBets;
    setBets(nextBets);
    setResultText('');
    phaseRef.current = 'betting';
    setPhase('betting');
  };

  const segAngle = 360 / ICE_FISHING_SEGMENTS.length;

  return (
    <div className="flex flex-col h-full justify-between gap-3 max-w-6xl mx-auto w-full px-3 sm:px-6 py-3">
      {/* Top Strip: History + Arctic Boosters */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-xs text-[#C8BEAA] whitespace-nowrap mr-1">วงล้อน้ำแข็งล่าสุด</span>
          {history.map((sp, i) => (
            <span
              key={`${sp}-${i}`}
              className="px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap"
              style={{ backgroundColor: ICE_SPOT_CONFIGS[sp].color, color: ICE_SPOT_CONFIGS[sp].textColor }}
            >
              {ICE_SPOT_CONFIGS[sp].shortLabel}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#93C5FD] font-semibold">❄️ ตัวคูณน้ำแข็งรอบนี้:</span>
          {(Object.entries(boosters) as [IceFishingSpot, number][]).map(([sp, m]) => (
            <span key={sp} className="px-2 py-0.5 rounded bg-[#0C2D48] border border-[#38BDF8]/50 font-mono-num font-bold text-[#BAE6FD]">
              {ICE_SPOT_CONFIGS[sp].shortLabel} ×{m}
            </span>
          ))}
        </div>
      </div>

      {/* Main Stage: 53-Segment Arctic Wheel + 5 Bet Spots */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-center my-auto">
        {/* 53-Segment SVG Wheel */}
        <div className="flex flex-col items-center gap-2">
          <div className="relative w-[265px] h-[265px] sm:w-[295px] sm:h-[295px]">
            <div
              className="absolute left-1/2 -top-2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-[#E6C767]"
              aria-hidden="true"
            />
            <svg
              viewBox="-120 -120 240 240"
              className="w-full h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.7)]"
              style={{
                transform: `rotate(${wheelDeg}deg)`,
                transition: 'transform 2.5s cubic-bezier(0.12, 0.85, 0.2, 1)',
              }}
            >
              <circle cx="0" cy="0" r="116" fill="#0B1926" stroke="#38BDF8" strokeWidth="4" />
              {ICE_FISHING_SEGMENTS.map((spot, idx) => {
                const startRad = ((idx * segAngle - 90) * Math.PI) / 180;
                const endRad = (((idx + 1) * segAngle - 90) * Math.PI) / 180;
                const x1 = 112 * Math.cos(startRad);
                const y1 = 112 * Math.sin(startRad);
                const x2 = 112 * Math.cos(endRad);
                const y2 = 112 * Math.sin(endRad);
                const midDeg = (idx + 0.5) * segAngle;
                const cfg = ICE_SPOT_CONFIGS[spot];
                return (
                  <g key={idx}>
                    <path
                      d={`M0,0 L${x1.toFixed(2)},${y1.toFixed(2)} A112,112 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`}
                      fill={cfg.color}
                      stroke="#08131E"
                      strokeWidth="0.7"
                    />
                    <text
                      x="0"
                      y="-91"
                      textAnchor="middle"
                      fill={cfg.textColor}
                      fontSize="5.4"
                      fontWeight="700"
                      transform={`rotate(${midDeg})`}
                    >
                      {cfg.shortLabel}
                    </text>
                  </g>
                );
              })}
              <circle cx="0" cy="0" r="34" fill="#0B1926" stroke="#38BDF8" strokeWidth="3" />
              <text x="0" y="3" textAnchor="middle" fill="#BAE6FD" fontSize="9.5" fontWeight="700">
                ICE FISH
              </text>
            </svg>
          </div>
        </div>

        {/* 5 Betting Pads */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(Object.keys(ICE_SPOT_CONFIGS) as IceFishingSpot[]).map((spot) => {
              const cfg = ICE_SPOT_CONFIGS[spot];
              const boost = boosters[spot];
              const isWinner = phase === 'result' && landedSpot === spot;
              return (
                <button
                  key={spot}
                  type="button"
                  disabled={phase === 'spinning' || phase === 'fishing'}
                  onClick={() => placeBet(spot)}
                  className={`rounded-xl border-2 p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    isWinner ? 'border-[#D4AF37] bg-[#D4AF37]/20' : 'border-white/15 bg-[#082236] hover:bg-[#0D324D]'
                  }`}
                >
                  <span
                    className="px-2.5 py-0.5 rounded font-bold text-xs"
                    style={{ backgroundColor: cfg.color, color: cfg.textColor }}
                  >
                    {cfg.labelTh}
                  </span>
                  <span className="text-[11px] text-[#C8BEAA]">
                    {cfg.isBonus ? 'โบนัสดึงปลา' : `จ่าย ${cfg.baseOdds}:1`}
                  </span>
                  {boost && (
                    <span className="text-[11px] font-mono-num font-bold text-[#7DD3FC]">
                      น้ำแข็ง ×{boost}
                    </span>
                  )}
                  {bets[spot] > 0 && (
                    <span className="font-mono-num text-xs font-bold bg-[#E6C767] text-[#0B0F13] px-2 py-0.5 rounded">
                      {formatChipShort(bets[spot])}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="min-h-[38px] flex items-center justify-center">
            {resultText ? (
              <div
                className="px-4 py-1.5 rounded-lg bg-[#0E141A] border border-[#38BDF8]/60 text-xs sm:text-sm font-bold text-[#FAF5E8]"
                data-testid="icefishing-result-banner"
              >
                {resultText}
              </div>
            ) : (
              <p className="text-xs text-[#C8BEAA]">
                สไตล์ Evolution Ice Fishing · หมุนวงล้อ 53 ช่อง ลุ้นเข้าบ่อตกปลา 3 ระดับ (สูงสุด 500x+)
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#D4AF37]/20">
        <ChipTray
          selectedChip={selectedChip}
          onSelect={setSelectedChip}
          bankroll={bankroll}
          disabled={phase === 'spinning' || phase === 'fishing'}
        />
        <div className="flex items-center gap-2 ml-auto">
          <div className="hidden md:flex flex-col items-end mr-1">
            <span className="text-[11px] text-[#C8BEAA]">เดิมพันรวม</span>
            <span className="font-mono-num text-sm font-bold text-[#F5F0E6]">{formatChips(totalBet)}</span>
          </div>
          <button
            type="button"
            onClick={clearBets}
            disabled={phase !== 'betting' || totalBet === 0}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs font-medium text-[#E5DEC9] disabled:opacity-35 cursor-pointer"
          >
            ล้าง
          </button>
          <button
            type="button"
            onClick={rebetLast}
            disabled={phase === 'spinning' || phase === 'fishing' || sumBets(lastBets) === 0}
            className="px-3.5 py-2.5 rounded-lg border border-[#D4AF37]/30 bg-[#121920] text-xs font-medium text-[#E5DEC9] disabled:opacity-35 cursor-pointer"
          >
            แทงซ้ำ
          </button>
          <button
            type="button"
            onClick={spinWheel}
            disabled={
              phase === 'spinning' ||
              phase === 'fishing' ||
              phase === 'result' ||
              totalBet < effectiveMin ||
              totalBet > effectiveMax
            }
            className="px-6 py-2.5 rounded-lg bg-[#38BDF8] text-[#0B0F13] text-sm font-extrabold hover:bg-[#7DD3FC] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {phase === 'spinning' ? 'กำลังหมุน...' : 'หมุนวงล้อดึงปลา'}
          </button>
        </div>
      </div>

      {/* Interactive Arctic Fishing Pond Bonus Modal */}
      {phase === 'fishing' && landedSpot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border-2 border-[#38BDF8] bg-[#0B1926] p-6 text-center flex flex-col gap-4">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#7DD3FC]">
              🎣 {ICE_SPOT_CONFIGS[landedSpot].labelTh}
            </h3>
            <p className="text-xs sm:text-sm text-[#C8BEAA]">
              เลือกหลุมน้ำแข็ง 1 ช่องเพื่อหย่อนเบ็ดและดึงปลาลุ้นตัวคูณ!
            </p>
            <div className="grid grid-cols-3 gap-3">
              {pondHoles.map((hole, idx) => {
                const picked = caughtHole === idx;
                const revealed = caughtHole !== null;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={revealed}
                    onClick={() => castFishingHole(idx)}
                    className={`h-24 rounded-xl border-2 flex flex-col items-center justify-center gap-1 p-2 cursor-pointer transition-all ${
                      picked
                        ? 'border-[#D4AF37] bg-[#163954]'
                        : revealed
                        ? 'border-white/10 bg-[#08131E] opacity-55'
                        : 'border-[#38BDF8]/50 bg-[#0F2A40] hover:bg-[#163E5E]'
                    }`}
                  >
                    {revealed ? (
                      <>
                        <span className="text-xl">🐟</span>
                        <span className="text-[11px] font-semibold text-[#E5DEC9] truncate max-w-full">
                          {hole.fishNameTh}
                        </span>
                        <span className="font-mono-num text-sm font-extrabold text-[#FDE68A]">
                          {hole.multiplier}x
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-2xl">🕳️</span>
                        <span className="text-xs font-bold text-[#BAE6FD]">หย่อนเบ็ด #{idx + 1}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
