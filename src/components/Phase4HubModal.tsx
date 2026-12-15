import React, { useEffect, useMemo, useState } from 'react';
import { GameState } from '../types/game';
import { LifeSimState } from '../sim/types';
import {
  buildSimStateBridge,
  computePhase4PortfolioThb,
  Phase4FinanceState,
  USD_TO_THB,
} from '../systems/phase4Finance';
import { CasinoTerminalApp } from './apps/CasinoTerminalApp';
import { TradingApp } from './apps/TradingApp';
import { PolymarketApp } from './apps/PolymarketApp';
import { GachaTcgApp } from './apps/GachaTcgApp';

export type Phase4Tab = 'casino' | 'trading' | 'polymarket' | 'gacha';
type LiveSpeed = 0 | 1 | 3 | 5;

interface Phase4HubModalProps {
  activeTab: Phase4Tab;
  gameState: GameState;
  financeState: Phase4FinanceState;
  onSelectTab: (tab: Phase4Tab) => void;
  onClose: () => void;
  onCasinoAdjustCash: (deltaThb: number) => void;
  onCasinoRecordRound: (netProfitThb: number) => void;
  onOpenBankLoan: () => void;
  onBridgeUpdate: (updater: (prevSim: LifeSimState) => LifeSimState) => void;
  onTickMarketNow: () => void;
  onLiveQuoteTick: () => void;
}

const TAB_ITEMS: { id: Phase4Tab; label: string; testId: string }[] = [
  { id: 'casino', label: '🎰 คาสิโน 27', testId: 'p4-tab-casino' },
  { id: 'trading', label: '📈 หุ้น/คริปโต', testId: 'p4-tab-trading' },
  { id: 'polymarket', label: '📊 ทายผล', testId: 'p4-tab-polymarket' },
  { id: 'gacha', label: '🎁 กาชา CS2', testId: 'p4-tab-gacha' },
];

export const Phase4HubModal: React.FC<Phase4HubModalProps> = ({
  activeTab,
  gameState,
  financeState,
  onSelectTab,
  onClose,
  onCasinoAdjustCash,
  onCasinoRecordRound,
  onOpenBankLoan,
  onBridgeUpdate,
  onTickMarketNow,
  onLiveQuoteTick,
}) => {
  const [liveSpeed, setLiveSpeed] = useState<LiveSpeed>(1);

  const simBridge = useMemo(
    () => buildSimStateBridge(gameState, financeState),
    [gameState, financeState]
  );

  const portfolioThb = useMemo(
    () => computePhase4PortfolioThb(financeState),
    [financeState]
  );

  // Automatic real-time market streaming whenever Trading or Polymarket is open!
  useEffect(() => {
    if (liveSpeed === 0) return;
    if (activeTab !== 'trading' && activeTab !== 'polymarket') return;
    const intervalMs = liveSpeed === 5 ? 320 : liveSpeed === 3 ? 650 : 1200;
    const id = window.setInterval(() => {
      onLiveQuoteTick();
    }, intervalMs);
    return () => clearInterval(id);
  }, [liveSpeed, activeTab, onLiveQuoteTick]);

  const cashUsd = Math.max(0, Math.floor(gameState.cashThb / USD_TO_THB));

  return (
    <div
      data-testid="phase4-hub-modal"
      className="fixed inset-0 z-[55] bg-black/85 flex items-center justify-center p-2 sm:p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-6xl h-[94vh] rounded-2xl bg-[#090d16] border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Navigation & Portfolio Header */}
        <header className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#0e1522] border-b border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          {/* Row 1 on mobile / Right cluster on desktop: Cash + Close, then Live Speed + Tick */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 lg:order-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-left lg:text-right font-mono-num leading-tight">
                <div
                  data-testid="p4-cash-thb"
                  className="text-sm font-extrabold text-emerald-400 whitespace-nowrap"
                >
                  ฿{gameState.cashThb.toLocaleString('th-TH')}
                  <span className="text-[11px] font-medium text-white/60 ml-1.5">
                    (${cashUsd.toLocaleString('en-US')})
                  </span>
                </div>
                <div className="text-[11px] text-cyan-300 whitespace-nowrap">
                  พอร์ต: ฿{portfolioThb.toLocaleString('th-TH')}
                </div>
              </div>

              <button
                type="button"
                data-testid="p4-btn-close-mobile"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="sm:hidden min-h-[38px] min-w-[64px] px-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                ✕ ออก
              </button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
              {(activeTab === 'trading' || activeTab === 'polymarket') && (
                <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5">
                  {([
                    { s: 0 as LiveSpeed, label: '⏸' },
                    { s: 1 as LiveSpeed, label: 'LIVE' },
                    { s: 3 as LiveSpeed, label: '3x' },
                    { s: 5 as LiveSpeed, label: '5x' },
                  ]).map((opt) => (
                    <button
                      key={opt.s}
                      type="button"
                      data-testid={`p4-speed-${opt.s}`}
                      onClick={() => setLiveSpeed(opt.s)}
                      className={`min-h-[34px] px-2.5 sm:px-2 rounded-lg text-[11px] font-extrabold font-mono-num cursor-pointer transition-colors ${
                        liveSpeed === opt.s
                          ? opt.s === 0
                            ? 'bg-amber-500 text-[#090d16]'
                            : 'bg-emerald-500 text-[#090d16]'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {activeTab !== 'casino' && (
                <button
                  type="button"
                  data-testid="p4-btn-tick"
                  onClick={onTickMarketNow}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-cyan-600/25 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-600/40 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
                >
                  ⚡ แท่งถัดไป
                </button>
              )}

              <button
                type="button"
                data-testid="p4-btn-close"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="hidden sm:flex min-h-[38px] min-w-[38px] px-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                ✕ ออก
              </button>
            </div>
          </div>

          {/* Segmented Terminal Switcher */}
          <div className="grid grid-cols-4 lg:flex items-center gap-1.5 lg:order-1">
            {TAB_ITEMS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={tab.testId}
                  onClick={() => onSelectTab(tab.id)}
                  className={`min-h-[40px] px-1.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap truncate transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#090d16]'
                      : 'bg-white/5 text-white/80 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Active Terminal Workspace */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#0b0f17]">
          {activeTab === 'casino' && (
            <CasinoTerminalApp
              cash={gameState.cashThb}
              tilt={gameState.stats.tilt}
              currencyMode="THB"
              onAdjustCash={onCasinoAdjustCash}
              onRecordRound={onCasinoRecordRound}
              onOpenEmergencyFunds={onOpenBankLoan}
            />
          )}

          {activeTab === 'trading' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/70 border-b border-white/10 pb-2">
                <span className="truncate">
                  {liveSpeed > 0 ? '🟢 ตลาดสดกำลังวิ่งอัตโนมัติ' : '⏸ หยุดตลาดชั่วคราว'} · เรท{' '}
                  <strong className="text-amber-300">1 USD = ฿{USD_TO_THB}</strong>
                  {financeState.lastMarketNoteTh ? ` · ${financeState.lastMarketNoteTh}` : ''}
                </span>
                <span className="font-mono-num text-emerald-300 shrink-0">
                  กำลังซื้อ: ${cashUsd.toLocaleString('en-US')}
                </span>
              </div>
              <TradingApp state={simBridge} onUpdateState={onBridgeUpdate} />
            </div>
          )}

          {activeTab === 'polymarket' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65 border-b border-white/10 pb-2">
                <span>
                  Polymarket Orderbook สด · 1 USD = ฿{USD_TO_THB} · หุ้นชนะจ่าย $1.00 = ฿{USD_TO_THB}
                </span>
                <span className="font-mono-num text-emerald-300">
                  กำลังซื้อ: ${cashUsd.toLocaleString('en-US')}
                </span>
              </div>
              <PolymarketApp state={simBridge} onUpdateState={onBridgeUpdate} />
            </div>
          )}

          {activeTab === 'gacha' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65 border-b border-white/10 pb-2">
                <span>
                  ตลาดสกิน CS2 & การ์ด TCG/PSA 10 อ้างอิงราคาสากล USD (1 USD = ฿{USD_TO_THB})
                </span>
                <span className="font-mono-num text-emerald-300">
                  กำลังซื้อ: ${cashUsd.toLocaleString('en-US')}
                </span>
              </div>
              <GachaTcgApp state={simBridge} onUpdateState={onBridgeUpdate} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
