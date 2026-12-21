import React, { useEffect, useMemo, useState } from 'react';
import { GameState } from '../types/game';
import { CompanyProductRecord, LifeSimState } from '../sim/types';
import {
  buildSimStateBridge,
  Phase4FinanceState,
  USD_TO_THB,
} from '../systems/phase4Finance';
import { CasinoTerminalApp } from './apps/CasinoTerminalApp';
import { SiamExProWebApp } from './apps/SiamExProWebApp';
import { PolymarketApp } from './apps/PolymarketApp';
import { GachaTcgApp } from './apps/GachaTcgApp';
import { TradingApp } from './apps/TradingApp';
import { FixedIncomePanel } from './apps/FixedIncomePanel';
import { TaxCenterPanel } from './apps/TaxCenterPanel';

export type Phase4Tab = 'stocks' | 'bonds' | 'tax' | 'trading' | 'casino' | 'polymarket' | 'gacha';
type LiveSpeed = 0 | 1 | 3 | 5;

interface Phase4HubModalProps {
  activeTab: Phase4Tab;
  gameState: GameState;
  financeState: Phase4FinanceState;
  onSelectTab: (tab: Phase4Tab) => void;
  onClose: () => void;
  onCasinoAdjustCash: (deltaThb: number) => void;
  onCasinoRecordRound: (netProfitThb: number) => void;
  onTransferWebWallet: (site: 'casino' | 'exchange', direction: 'deposit' | 'withdraw', amountThb: number) => void;
  onOpenExchangeLotPosition: (payload: {
    symbol: string;
    name: string;
    side: 'long' | 'short';
    lots: number;
    contractUnits: number;
    leverage: number;
    entryPrice: number;
    marginThb: number;
    totalDebitThb: number;
    liquidationPriceUsd?: number;
    stopLossUsd?: number;
    takeProfitUsd?: number;
  }) => void;
  onCloseExchangeLotPosition: (positionId: string, markPriceUsd: number, reason?: 'manual' | 'tp' | 'sl') => void;
  onLiquidateExchangeLotPositions?: (liquidatedIds: string[]) => void;
  onOpenBankLoan: () => void;
  onBridgeUpdate: (updater: (prevSim: LifeSimState) => LifeSimState) => void;
  onTickMarketNow: () => void;
  onLiveQuoteTick: () => void;
  onFileTax?: (totalDueThb: number) => void;
  onBuyTaxDeduction?: (productId: string, costThb: number, deductionBonusThb: number, nameTh: string) => void;
  onClaimDesignedCar?: (product: CompanyProductRecord, brandSymbol: string) => void;
}

const SITE_META: Record<
  Phase4Tab,
  { url: string; brand: string; badge: string; accentClass: string; shortTab: string }
> = {
  stocks: {
    url: 'https://settrade.siam.th/markets/candlestick',
    brand: 'SET × Wall Street Stock Exchange',
    badge: 'กราฟแท่งเทียน · Timeframes',
    accentClass: 'text-emerald-300 border-emerald-400/35 bg-emerald-950/35',
    shortTab: '📈 หุ้น SET/US',
  },
  bonds: {
    url: 'https://thaibma.siam.th/bonds-fixed-income',
    brand: 'ThaiBond & Fixed Income Treasury',
    badge: 'พันธบัตร · ดอกเบี้ยรายวัน',
    accentClass: 'text-amber-300 border-amber-400/35 bg-amber-950/35',
    shortTab: '🏛️ พันธบัตร',
  },
  tax: {
    url: 'https://efiling.rd.siam.th/pnd90',
    brand: 'กรมสรรพากร · ยื่นภาษี ภ.ง.ด.90/91',
    badge: 'ภาษีขั้นบันได 0-35%',
    accentClass: 'text-sky-300 border-sky-400/35 bg-sky-950/35',
    shortTab: '🧾 ภาษี ภ.ง.ด.',
  },
  trading: {
    url: 'https://siamexpro.io/trade/BTC-USDT',
    brand: 'SiamExPro Global Exchange (1,000+ Pairs)',
    badge: 'คริปโต · Lot Size',
    accentClass: 'text-cyan-300 border-cyan-400/35 bg-cyan-950/35',
    shortTab: '🪙 SiamExPro',
  },
  casino: {
    url: 'https://siambet888.com/vip-lobby',
    brand: 'SiamBet888 VIP Casino',
    badge: 'คาสิโน 27 เกม',
    accentClass: 'text-rose-300 border-rose-400/35 bg-rose-950/35',
    shortTab: '🎰 SiamBet888',
  },
  polymarket: {
    url: 'https://polymarket.siam.io/markets',
    brand: 'Siam Polymarket Predictions',
    badge: 'ตลาดทายผลโลก',
    accentClass: 'text-indigo-300 border-indigo-400/35 bg-indigo-950/35',
    shortTab: '🔮 Polymarket',
  },
  gacha: {
    url: 'https://siamcase.gg/open',
    brand: 'SiamCase CS2 & TCG Vault',
    badge: 'กาชาสกิน & การ์ด',
    accentClass: 'text-fuchsia-300 border-fuchsia-400/35 bg-fuchsia-950/35',
    shortTab: '🎁 SiamCase',
  },
};

export const Phase4HubModal: React.FC<Phase4HubModalProps> = ({
  activeTab,
  gameState,
  financeState,
  onSelectTab,
  onClose,
  onCasinoAdjustCash,
  onCasinoRecordRound,
  onTransferWebWallet,
  onOpenExchangeLotPosition,
  onCloseExchangeLotPosition,
  onLiquidateExchangeLotPositions,
  onOpenBankLoan,
  onBridgeUpdate,
  onTickMarketNow,
  onLiveQuoteTick,
  onFileTax,
  onBuyTaxDeduction,
  onClaimDesignedCar,
}) => {
  const [liveSpeed, setLiveSpeed] = useState<LiveSpeed>(1);
  const [casinoTransferStr, setCasinoTransferStr] = useState<string>('10000');

  const simBridge = useMemo(
    () => buildSimStateBridge(gameState, financeState),
    [gameState, financeState]
  );

  // Calm realistic market streaming for Stocks & Polymarket (3200ms default so charts never go crazy!)
  useEffect(() => {
    if (liveSpeed === 0 || (activeTab !== 'stocks' && activeTab !== 'polymarket')) return;
    const intervalMs = liveSpeed === 5 ? 900 : liveSpeed === 3 ? 1700 : 3200;
    const id = window.setInterval(() => {
      onLiveQuoteTick();
    }, intervalMs);
    return () => clearInterval(id);
  }, [liveSpeed, activeTab, onLiveQuoteTick]);

  const meta = SITE_META[activeTab];
  const casinoWallet = gameState.casinoWalletThb ?? 0;
  const exchangeWallet = gameState.exchangeWalletThb ?? 0;
  const parsedCasinoAmt = Math.max(0, Math.floor(Number(casinoTransferStr) || 0));
  const cashUsd = Math.max(0, Math.floor(gameState.cashThb / USD_TO_THB));

  return (
    <div
      data-testid="phase4-hub-modal"
      className="fixed inset-0 z-[55] bg-black/85 flex items-center justify-center p-1.5 sm:p-3 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-[1360px] h-[95vh] rounded-2xl bg-[#090d16] border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Browser Chrome + Portal Switcher */}
        <header className="shrink-0 px-3 sm:px-4 py-2 bg-[#0d1322] border-b border-white/10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่างเบราว์เซอร์"
                  className="w-3 h-3 rounded-full bg-rose-500 hover:bg-rose-400 cursor-pointer"
                />
                <span className="w-3 h-3 rounded-full bg-amber-400/80" />
                <span className="w-3 h-3 rounded-full bg-emerald-400/80" />
              </div>

              <div className="flex-1 min-w-[200px] max-w-xl px-3 py-1.5 rounded-xl bg-black/55 border border-white/15 flex items-center justify-between gap-2">
                <span data-testid="standalone-web-url" className="text-[11px] sm:text-xs font-mono text-white/90 truncate">
                  🔒 {meta.url}
                </span>
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold shrink-0 ${meta.accentClass}`}>
                  {meta.badge}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right font-mono-num leading-tight hidden md:block">
                <div data-testid="p4-cash-thb" className="text-xs font-extrabold text-emerald-400">
                  บัญชีหลัก: ฿{gameState.cashThb.toLocaleString('th-TH')}
                </div>
                <div className="text-[10px] text-white/60">
                  {activeTab === 'casino'
                    ? `กระเป๋า SiamBet888: ฿${casinoWallet.toLocaleString('th-TH')}`
                    : activeTab === 'trading'
                    ? `กระเป๋า SiamExPro: ฿${exchangeWallet.toLocaleString('th-TH')}`
                    : `มูลค่า USD: $${cashUsd.toLocaleString('en-US')}`}
                </div>
              </div>

              {(activeTab === 'stocks' || activeTab === 'polymarket') && (
                <>
                  <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5">
                    {([
                      { s: 0 as LiveSpeed, label: '⏸' },
                      { s: 1 as LiveSpeed, label: '1x' },
                      { s: 3 as LiveSpeed, label: '3x' },
                      { s: 5 as LiveSpeed, label: '5x' },
                    ]).map((opt) => (
                      <button
                        key={opt.s}
                        type="button"
                        data-testid={`p4-speed-${opt.s}`}
                        onClick={() => setLiveSpeed(opt.s)}
                        className={`min-h-[30px] px-2 rounded-lg text-[11px] font-extrabold font-mono-num cursor-pointer ${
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
                  <button
                    type="button"
                    data-testid="p4-btn-tick"
                    onClick={onTickMarketNow}
                    className="min-h-[32px] px-2.5 rounded-xl bg-cyan-600/25 border border-cyan-400/50 text-cyan-200 text-[11px] font-bold cursor-pointer"
                  >
                    ⚡ รีเฟรชแท่ง
                  </button>
                </>
              )}

              <button
                type="button"
                data-testid="p4-btn-close"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="min-h-[34px] px-3.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center cursor-pointer active:scale-95"
              >
                ✕ ปิดเว็บ
              </button>
            </div>
          </div>

          {/* Portal Tab Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['stocks', 'bonds', 'tax', 'trading', 'casino', 'polymarket', 'gacha'] as Phase4Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                data-testid={`p4-tab-${t}`}
                onClick={() => onSelectTab(t)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer border ${
                  activeTab === t
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                {SITE_META[t].shortTab}
              </button>
            ))}
          </div>
        </header>

        {/* Active Workspace */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#0b0f17]">
          {activeTab === 'stocks' && (
            <TradingApp
              state={simBridge}
              initialTab="stocks"
              onUpdateState={onBridgeUpdate}
              onClaimDesignedCar={onClaimDesignedCar}
            />
          )}

          {activeTab === 'bonds' && (
            <div data-testid="bonds-fixed-income-view" className="space-y-3">
              <div className="rounded-xl bg-[#101829] border border-amber-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-extrabold text-amber-300">🏛️ ตลาดพันธบัตรรัฐบาล · หุ้นกู้เอกชน · เงินฝากประจำ</span>
                  <span className="text-slate-400 ml-2">รับดอกเบี้ยทบต้นทุกวันเมื่อข้ามวัน</span>
                </div>
                <span className="font-mono font-bold text-emerald-400">
                  เงินสดพร้อมลงทุน: ฿{gameState.cashThb.toLocaleString('th-TH')} (${cashUsd.toLocaleString('en-US')})
                </span>
              </div>
              <FixedIncomePanel state={simBridge} onUpdateState={onBridgeUpdate} />
            </div>
          )}

          {activeTab === 'tax' && (
            <TaxCenterPanel
              state={gameState}
              onFileTax={(due) => onFileTax?.(due)}
              onBuyTaxDeduction={(pid, cost, bonus, nameTh) => onBuyTaxDeduction?.(pid, cost, bonus, nameTh)}
            />
          )}

          {activeTab === 'casino' && (
            <div className="space-y-3">
              <div
                data-testid="casino-wallet-bar"
                className="rounded-2xl bg-[#141008] border border-amber-400/40 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-4 font-mono-num">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                      🎰 กระเป๋าเว็บ SiamBet888.com (ต้องฝากก่อนเล่น)
                    </div>
                    <div data-testid="casino-wallet-balance" className="text-lg font-black text-amber-300">
                      ฿{casinoWallet.toLocaleString('th-TH')}
                    </div>
                  </div>
                  <div className="border-l border-white/10 pl-4">
                    <div className="text-[10px] text-white/55">เงินสด/บัญชีธนาคารหลัก</div>
                    <div className="text-sm font-bold text-emerald-400">฿{gameState.cashThb.toLocaleString('th-TH')}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min={500}
                    step={1000}
                    aria-label="จำนวนเงินฝากถอนเว็บคาสิโน"
                    data-testid="casino-wallet-input"
                    value={casinoTransferStr}
                    onChange={(e) => setCasinoTransferStr(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-xl bg-black/60 border border-amber-400/30 text-xs font-mono-num font-bold text-white"
                  />
                  <button
                    type="button"
                    data-testid="casino-btn-deposit"
                    disabled={parsedCasinoAmt <= 0 || gameState.cashThb < parsedCasinoAmt}
                    onClick={() => onTransferWebWallet('casino', 'deposit', parsedCasinoAmt)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#06110d] text-xs font-extrabold cursor-pointer"
                  >
                    + ฝากเข้าเว็บ
                  </button>
                  <button
                    type="button"
                    data-testid="casino-btn-withdraw"
                    disabled={parsedCasinoAmt <= 0 || casinoWallet < parsedCasinoAmt}
                    onClick={() => onTransferWebWallet('casino', 'withdraw', parsedCasinoAmt)}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#090d16] text-xs font-extrabold cursor-pointer"
                  >
                    ถอนเข้าบัญชี
                  </button>
                  <button
                    type="button"
                    disabled={casinoWallet <= 0}
                    onClick={() => {
                      if (casinoWallet > 0) onTransferWebWallet('casino', 'withdraw', casinoWallet);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
                  >
                    ถอนหมด
                  </button>
                </div>
              </div>

              {casinoWallet < 100 && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    💡 ยอดเครดิตในเว็บ SiamBet888.com ของคุณคือ <strong>฿{casinoWallet.toLocaleString('th-TH')}</strong> — กดปุ่ม{' '}
                    <strong>&ldquo;+ ฝากเข้าเว็บ&rdquo;</strong> ด้านบนเพื่อโอนเงินจากบัญชีหลักเข้ามาเล่น
                  </span>
                  <button
                    type="button"
                    disabled={gameState.cashThb < 5000}
                    onClick={() => onTransferWebWallet('casino', 'deposit', Math.min(gameState.cashThb, 5000))}
                    className="px-3 py-1 rounded-lg bg-amber-400 text-[#090d16] font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    ฝากด่วน ฿5,000
                  </button>
                </div>
              )}

              <CasinoTerminalApp
                cash={casinoWallet}
                tilt={gameState.stats.tilt}
                currencyMode="THB"
                onAdjustCash={onCasinoAdjustCash}
                onRecordRound={onCasinoRecordRound}
                onOpenEmergencyFunds={onOpenBankLoan}
              />
            </div>
          )}

          {activeTab === 'trading' && (
            <SiamExProWebApp
              mainCashThb={gameState.cashThb}
              exchangeWalletThb={exchangeWallet}
              positions={gameState.exchangePositions ?? []}
              onTransferWallet={(dir, amt) => onTransferWebWallet('exchange', dir, amt)}
              onOpenLotPosition={onOpenExchangeLotPosition}
              onCloseLotPosition={onCloseExchangeLotPosition}
              onLiquidateLotPositions={onLiquidateExchangeLotPositions}
            />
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
                  ตลาดสกิน CS2 &amp; การ์ด TCG/PSA 10 อ้างอิงราคาสากล USD (1 USD = ฿{USD_TO_THB})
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
