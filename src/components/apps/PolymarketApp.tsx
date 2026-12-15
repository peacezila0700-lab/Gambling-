import React, { useState } from 'react';
import {
  buyPredictionShares,
  getNoPrice,
  sellPredictionShares,
} from '../../sim/polymarketEngine';
import { formatUsd } from '../../sim/storage';
import { LifeSimState } from '../../sim/types';
import { soundEngine } from '../../game/sound';

interface PolymarketAppProps {
  state: LifeSimState;
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
}

export const PolymarketApp: React.FC<PolymarketAppProps> = ({ state, onUpdateState }) => {
  const [stakeUsd, setStakeUsd] = useState<number>(500);

  const handleBuy = (marketId: string, side: 'YES' | 'NO') => {
    const amount = Math.min(stakeUsd, state.cash);
    if (amount < 10) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < amount) return prev;
      let spent = 0;
      const markets = prev.markets.map((m) => {
        if (m.id !== marketId) return m;
        const res = buyPredictionShares(m, side, amount);
        spent = res.cost;
        return res.updated;
      });
      if (spent <= 0) return prev;
      return {
        ...prev,
        cash: Math.round(prev.cash - spent),
        stress: Math.min(100, prev.stress + 1),
        markets,
      };
    });
  };

  const handleSell = (marketId: string, side: 'YES' | 'NO', fraction: number) => {
    soundEngine.playChip();
    onUpdateState((prev) => {
      let proceeds = 0;
      const markets = prev.markets.map((m) => {
        if (m.id !== marketId) return m;
        const res = sellPredictionShares(m, side, fraction);
        proceeds = res.proceeds;
        return res.updated;
      });
      if (proceeds <= 0) return prev;
      return {
        ...prev,
        cash: Math.round(prev.cash + proceeds),
        markets,
      };
    });
  };

  return (
    <div className="flex flex-col gap-4 text-[#f5f0e6]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h3 className="text-base font-bold">ตลาดทายผลเหตุการณ์ (Polymarket Orderbook)</h3>
          <p className="text-xs text-[#94a3b8]">
            ราคาหุ้น YES + NO = $1.00 สะท้อนความน่าจะเป็น · ซื้อขายทำกำไรก่อนวันตัดสินได้ หรือถือรอรับ $1.00 ต่อหุ้นหากทายถูก
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-[#94a3b8] mr-1">วงเงินซื้อ:</span>
          {[100, 500, 2000, 5000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setStakeUsd(amt)}
              className={`px-2.5 py-1.5 rounded text-xs font-mono-num font-semibold cursor-pointer ${
                stakeUsd === amt
                  ? 'bg-[#d4af37] text-[#0b0f15]'
                  : 'bg-[#151c27] text-[#cbd5e1] border border-white/10'
              }`}
            >
              ${amt.toLocaleString('en-US')}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {state.markets.map((m) => {
          const noPrice = getNoPrice(m.yesPrice);
          const yesPct = Math.round(m.yesPrice * 100);
          const daysLeft = Math.max(0, m.resolveDay - state.day);
          const yesVal = m.yesShares * m.yesPrice;
          const noVal = m.noShares * noPrice;

          return (
            <div
              key={m.id}
              className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#94a3b8] mb-1.5">
                  <span className="font-semibold text-[#93c5fd]">{m.categoryTh}</span>
                  <span className="font-mono-num">
                    {m.resolvedOutcome
                      ? `ตัดสินแล้ว: ${m.resolvedOutcome}`
                      : `เหลือ ${daysLeft} วัน (ตัดสินวันที่ ${m.resolveDay})`}
                  </span>
                </div>
                <h4 className="text-sm font-bold leading-snug text-[#f8fafc]">{m.questionTh}</h4>
                <p className="text-xs text-[#94a3b8] mt-1.5 bg-[#0b0f15] rounded px-2.5 py-1.5 border border-white/5">
                  ข่าวล่าสุด: {m.lastNewsTh}
                </p>
              </div>

              {/* Implied Probability Bar */}
              <div>
                <div className="flex justify-between text-xs font-mono-num mb-1">
                  <span className="text-emerald-400 font-bold">
                    YES {yesPct}% (${m.yesPrice.toFixed(2)})
                  </span>
                  <span className="text-rose-400 font-bold">
                    NO {100 - yesPct}% (${noPrice.toFixed(2)})
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden bg-rose-900/60 flex">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${yesPct}%` }}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              {!m.resolvedOutcome && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleBuy(m.id, 'YES')}
                    disabled={state.cash < 10}
                    className="py-2 px-3 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer font-mono-num"
                  >
                    ซื้อ YES · {(m.yesPrice * 100).toFixed(0)}¢
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBuy(m.id, 'NO')}
                    disabled={state.cash < 10}
                    className="py-2 px-3 rounded-lg bg-rose-600/90 hover:bg-rose-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer font-mono-num"
                  >
                    ซื้อ NO · {(noPrice * 100).toFixed(0)}¢
                  </button>
                </div>
              )}

              {/* Held Position Summary + Early Exit */}
              {(m.yesShares > 0 || m.noShares > 0) && (
                <div className="pt-2.5 border-t border-white/10 flex flex-col gap-1.5 text-xs font-mono-num">
                  {m.yesShares > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-300">
                        ถือ YES {m.yesShares.toFixed(1)} หุ้น · มูลค่า {formatUsd(yesVal)} (ทุนเฉลี่ย ${m.avgYesCost.toFixed(2)})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSell(m.id, 'YES', 1)}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        ขายออกก่อนตัดสิน
                      </button>
                    </div>
                  )}
                  {m.noShares > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-rose-300">
                        ถือ NO {m.noShares.toFixed(1)} หุ้น · มูลค่า {formatUsd(noVal)} (ทุนเฉลี่ย ${m.avgNoCost.toFixed(2)})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSell(m.id, 'NO', 1)}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        ขายออกก่อนตัดสิน
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
