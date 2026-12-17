import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateLotOrder,
  computePositionPnlThb,
  evaluateExchangeLiquidations,
  EXCHANGE_CATALOG,
  EXCHANGE_CATEGORIES,
  ExchangeCategoryId,
  findExchangeAsset,
  generateOrderBook,
  getLiveAssetQuote,
  LOT_SIZE_PRESETS,
} from '../../sim/exchangeCatalog';
import { ExchangeLotPosition } from '../../types/game';

interface SiamExProWebAppProps {
  mainCashThb: number;
  exchangeWalletThb: number;
  positions: ExchangeLotPosition[];
  onTransferWallet: (direction: 'deposit' | 'withdraw', amountThb: number) => void;
  onOpenLotPosition: (payload: {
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
  }) => void;
  onCloseLotPosition: (positionId: string, markPriceUsd: number) => void;
  onLiquidateLotPositions?: (liquidatedIds: string[]) => void;
}

function formatPriceUsd(p: number): string {
  if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (p >= 1) return p.toFixed(3);
  if (p >= 0.01) return p.toFixed(4);
  return p.toFixed(6);
}

const PAGE_SIZE = 32;

export const SiamExProWebApp: React.FC<SiamExProWebAppProps> = ({
  mainCashThb,
  exchangeWalletThb,
  positions,
  onTransferWallet,
  onOpenLotPosition,
  onCloseLotPosition,
  onLiquidateLotPositions,
}) => {
  const [tickCount, setTickCount] = useState<number>(12);
  const [livePaused, setLivePaused] = useState<boolean>(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC/USDT');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [category, setCategory] = useState<ExchangeCategoryId>('all');
  const [page, setPage] = useState<number>(0);

  const [lotSize, setLotSize] = useState<number>(0.1);
  const [leverage, setLeverage] = useState<number>(25);
  const [orderSide, setOrderSide] = useState<'long' | 'short'>('long');
  const [walletAmtStr, setWalletAmtStr] = useState<string>('25000');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (livePaused) return;
    const id = window.setInterval(() => {
      setTickCount((t) => t + 1);
    }, 1100);
    return () => clearInterval(id);
  }, [livePaused]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXCHANGE_CATALOG.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (!q) return true;
      return a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
    });
  }, [searchQuery, category]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleAssets = useMemo(
    () => filteredAssets.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredAssets, safePage]
  );

  const selectedAsset = useMemo(() => findExchangeAsset(selectedSymbol), [selectedSymbol]);
  const liveQuote = useMemo(() => getLiveAssetQuote(selectedAsset, tickCount), [selectedAsset, tickCount]);
  const orderBook = useMemo(() => generateOrderBook(liveQuote.priceUsd, tickCount), [liveQuote.priceUsd, tickCount]);

  const clampedLeverage = Math.min(leverage, selectedAsset.maxLeverage);
  const orderCalc = useMemo(
    () =>
      calculateLotOrder({
        priceUsd: orderSide === 'long' ? liveQuote.askUsd : liveQuote.bidUsd,
        lotSize,
        contractUnits: selectedAsset.contractUnits,
        leverage: clampedLeverage,
        side: orderSide,
      }),
    [liveQuote.askUsd, liveQuote.bidUsd, lotSize, selectedAsset.contractUnits, clampedLeverage, orderSide]
  );

  // Build 28-point mini-candle / price history for selected symbol
  const chartPoints = useMemo(() => {
    const pts: number[] = [];
    for (let i = 27; i >= 0; i--) {
      pts.push(getLiveAssetQuote(selectedAsset, Math.max(0, tickCount - i)).priceUsd);
    }
    return pts;
  }, [selectedAsset, tickCount]);

  const chartSvg = useMemo(() => {
    const min = Math.min(...chartPoints);
    const max = Math.max(...chartPoints);
    const span = Math.max(min * 0.0005, max - min);
    const w = 520;
    const h = 150;
    const coords = chartPoints.map((val, idx) => {
      const x = (idx / Math.max(1, chartPoints.length - 1)) * w;
      const y = h - 14 - ((val - min) / span) * (h - 28);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const isUp = chartPoints[chartPoints.length - 1] >= chartPoints[0];
    return {
      pointsAttr: coords.join(' '),
      areaAttr: `0,${h} ${coords.join(' ')} ${w},${h}`,
      stroke: isUp ? '#10b981' : '#f43f5e',
      fill: isUp ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.16)',
      min,
      max,
    };
  }, [chartPoints]);

  const unrealizedTotalThb = useMemo(() => {
    return positions.reduce((sum, pos) => {
      const asset = findExchangeAsset(pos.symbol);
      const q = getLiveAssetQuote(asset, tickCount);
      return sum + computePositionPnlThb(pos, q.priceUsd);
    }, 0);
  }, [positions, tickCount]);

  const liquidatedSentRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!onLiquidateLotPositions || positions.length === 0) return;
    const { liquidated } = evaluateExchangeLiquidations(
      positions,
      (symbol) => getLiveAssetQuote(findExchangeAsset(symbol), tickCount).priceUsd
    );
    const pendingIds = liquidated
      .map((p) => p.positionId)
      .filter((id) => !liquidatedSentRef.current.has(id));
    if (pendingIds.length > 0) {
      pendingIds.forEach((id) => liquidatedSentRef.current.add(id));
      onLiquidateLotPositions(pendingIds);
      setStatusMsg(
        `💥 พอร์ตแตกอัตโนมัติ (Auto-Liquidation) จำนวน ${pendingIds.length} ออเดอร์ — ราคาตลาดชนระดับบังคับปิดแล้ว`
      );
    }
  }, [tickCount, positions, onLiquidateLotPositions]);

  const parsedWalletAmt = Math.max(0, Math.floor(Number(walletAmtStr) || 0));

  const handlePlaceOrder = (side: 'long' | 'short') => {
    setOrderSide(side);
    const execPrice = side === 'long' ? liveQuote.askUsd : liveQuote.bidUsd;
    const calc = calculateLotOrder({
      priceUsd: execPrice,
      lotSize,
      contractUnits: selectedAsset.contractUnits,
      leverage: clampedLeverage,
      side,
    });
    if (exchangeWalletThb < calc.totalDebitThb) {
      setStatusMsg(
        `⚠️ เงินในเว็บ SiamExPro ไม่พอ (ต้องใช้ Margin + ค่าธรรมเนียม ฿${calc.totalDebitThb.toLocaleString('th-TH')}) กรุณากด "ฝากเงินเข้าเว็บ" ด้านบนก่อน!`
      );
      return;
    }
    onOpenLotPosition({
      symbol: selectedAsset.symbol,
      name: selectedAsset.name,
      side,
      lots: calc.lots,
      contractUnits: selectedAsset.contractUnits,
      leverage: calc.effectiveLeverage,
      entryPrice: execPrice,
      marginThb: calc.requiredMarginThb,
      totalDebitThb: calc.totalDebitThb,
      liquidationPriceUsd: calc.liquidationPriceUsd,
    });
    setStatusMsg(
      `✅ เปิดออเดอร์ ${side === 'long' ? 'BUY/LONG' : 'SELL/SHORT'} ${selectedAsset.symbol} จำนวน ${calc.lots} Lot (${calc.effectiveLeverage}x) สำเร็จ!`
    );
  };

  return (
    <div data-testid="siamexpro-web-app" className="space-y-3 text-white">
      {/* Standalone Exchange Web Wallet Deposit / Withdraw Bar */}
      <div className="rounded-2xl bg-[#0d1526] border border-cyan-500/35 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 font-mono-num">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">
              กระเป๋าเว็บ SiamExPro.io (แยกบัญชีจริง)
            </div>
            <div data-testid="exchange-wallet-balance" className="text-lg font-black text-cyan-300">
              ฿{exchangeWalletThb.toLocaleString('th-TH')}
            </div>
          </div>
          <div className="border-l border-white/10 pl-4">
            <div className="text-[10px] text-white/55">เงินในบัญชีธนาคารหลัก</div>
            <div className="text-sm font-bold text-emerald-400">฿{mainCashThb.toLocaleString('th-TH')}</div>
          </div>
          <div className="border-l border-white/10 pl-4">
            <div className="text-[10px] text-white/55">กำไร/ขาดทุนลอยตัว ({positions.length} ออเดอร์)</div>
            <div className={`text-sm font-extrabold ${unrealizedTotalThb >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {unrealizedTotalThb >= 0 ? '+' : ''}฿{unrealizedTotalThb.toLocaleString('th-TH')}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="number"
            min={500}
            step={5000}
            aria-label="จำนวนเงินฝากถอนเว็บเทรด"
            data-testid="exchange-wallet-input"
            value={walletAmtStr}
            onChange={(e) => setWalletAmtStr(e.target.value)}
            className="w-28 px-2.5 py-1.5 rounded-xl bg-black/60 border border-white/15 text-xs font-mono-num font-bold text-white"
          />
          <button
            type="button"
            data-testid="exchange-btn-deposit"
            disabled={parsedWalletAmt <= 0 || mainCashThb < parsedWalletAmt}
            onClick={() => {
              onTransferWallet('deposit', parsedWalletAmt);
              setStatusMsg(`✅ ฝากเงินเข้าเว็บ SiamExPro.io +฿${parsedWalletAmt.toLocaleString('th-TH')}`);
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#06110d] text-xs font-extrabold cursor-pointer"
          >
            + ฝากเข้าเว็บ
          </button>
          <button
            type="button"
            data-testid="exchange-btn-withdraw"
            disabled={parsedWalletAmt <= 0 || exchangeWalletThb < parsedWalletAmt}
            onClick={() => {
              onTransferWallet('withdraw', parsedWalletAmt);
              setStatusMsg(`💸 ถอนเงินจากเว็บ SiamExPro.io กลับบัญชีหลัก ฿${parsedWalletAmt.toLocaleString('th-TH')}`);
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#090d16] text-xs font-extrabold cursor-pointer"
          >
            ถอนออก
          </button>
          <button
            type="button"
            onClick={() => {
              if (exchangeWalletThb > 0) onTransferWallet('withdraw', exchangeWalletThb);
            }}
            disabled={exchangeWalletThb <= 0}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-white text-[11px] font-bold cursor-pointer"
          >
            ถอนทั้งหมด
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-3 py-2 rounded-xl bg-cyan-950/60 border border-cyan-400/35 text-xs text-cyan-100 flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-white/60 hover:text-white text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main 3-Column Pro Exchange Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT COLUMN (4 cols): 1,020+ Pairs Market Browser */}
        <div className="xl:col-span-4 rounded-2xl bg-[#0e1422] border border-white/10 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">
              ตลาดทั้งหมด{' '}
              <span data-testid="exchange-pair-count" className="text-cyan-300 font-mono-num">
                {EXCHANGE_CATALOG.length.toLocaleString('en-US')}
              </span>{' '}
              คู่เหรียญ/หุ้น
            </span>
            <button
              type="button"
              onClick={() => setLivePaused((p) => !p)}
              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                livePaused ? 'bg-amber-500 text-black' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              }`}
            >
              {livePaused ? '⏸ หยุดกราฟ' : '● LIVE TICK'}
            </button>
          </div>

          <input
            type="text"
            data-testid="exchange-search-input"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(0);
            }}
            placeholder="ค้นหาจาก 1,000+ เหรียญ เช่น BTC, XAU, MOODENG, PTT..."
            className="w-full px-3 py-2 rounded-xl bg-black/55 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-400"
          />

          <div className="flex flex-wrap gap-1">
            {EXCHANGE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(0);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  category === cat.id
                    ? 'bg-cyan-400 text-[#090d16]'
                    : 'bg-white/5 text-white/70 hover:bg-white/10'
                }`}
              >
                {cat.labelTh}
              </button>
            ))}
          </div>

          <div className="h-[340px] overflow-y-auto divide-y divide-white/5 border border-white/5 rounded-xl bg-black/30">
            {visibleAssets.map((asset) => {
              const q = getLiveAssetQuote(asset, tickCount);
              const active = asset.symbol === selectedAsset.symbol;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedSymbol(asset.symbol)}
                  className={`w-full px-2.5 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                    active ? 'bg-cyan-500/20' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-extrabold text-white truncate">{asset.symbol}</div>
                    <div className="text-[10px] text-white/50 truncate">{asset.name}</div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-xs font-bold text-white">${formatPriceUsd(q.priceUsd)}</div>
                    <div className={`text-[10px] font-bold ${q.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {q.change24hPct >= 0 ? '+' : ''}
                      {q.change24hPct.toFixed(2)}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-white/65">
            <span>
              พบ {filteredAssets.length.toLocaleString('en-US')} คู่ · หน้า {safePage + 1}/{totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-2.5 py-1 rounded-lg bg-white/10 disabled:opacity-35 text-white font-bold cursor-pointer"
              >
                ‹ ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="px-2.5 py-1 rounded-lg bg-white/10 disabled:opacity-35 text-white font-bold cursor-pointer"
              >
                ถัดไป ›
              </button>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN (5 cols): Live Price Chart + Order Book */}
        <div className="xl:col-span-5 flex flex-col gap-3">
          <div className="rounded-2xl bg-[#0e1422] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-white">{selectedAsset.symbol}</span>
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-cyan-300">
                    Max {selectedAsset.maxLeverage}x
                  </span>
                </div>
                <div className="text-[11px] text-white/55">
                  {selectedAsset.name} · 1.00 Lot = {selectedAsset.contractUnits.toLocaleString('en-US')} หน่วย
                </div>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-xl font-black text-white">${formatPriceUsd(liveQuote.priceUsd)}</div>
                <div className={`text-xs font-bold ${liveQuote.change24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {liveQuote.change24hPct >= 0 ? '▲ +' : '▼ '}
                  {liveQuote.change24hPct.toFixed(2)}% (24H)
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#070b14] border border-white/5 p-2">
              <svg viewBox="0 0 520 150" className="w-full h-36">
                <polygon points={chartSvg.areaAttr} fill={chartSvg.fill} />
                <polyline
                  points={chartSvg.pointsAttr}
                  fill="none"
                  stroke={chartSvg.stroke}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="flex justify-between text-[10px] font-mono-num text-white/45 px-1">
                <span>Low: ${formatPriceUsd(chartSvg.min)}</span>
                <span>Bid: ${formatPriceUsd(liveQuote.bidUsd)} · Ask: ${formatPriceUsd(liveQuote.askUsd)}</span>
                <span>High: ${formatPriceUsd(chartSvg.max)}</span>
              </div>
            </div>
          </div>

          {/* Live 6-Level Order Book */}
          <div className="rounded-2xl bg-[#0e1422] border border-white/10 p-3 grid grid-cols-2 gap-3 font-mono-num text-[11px]">
            <div>
              <div className="text-[10px] font-bold text-rose-400 mb-1.5 flex justify-between">
                <span>ขาย (ASK)</span>
                <span>จำนวน (Lots)</span>
              </div>
              <div className="space-y-1">
                {orderBook.asks.map((row, idx) => (
                  <div key={idx} className="flex justify-between px-1.5 py-0.5 rounded bg-rose-500/10">
                    <span className="text-rose-300">${formatPriceUsd(row.price)}</span>
                    <span className="text-white/75">{row.size.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-emerald-400 mb-1.5 flex justify-between">
                <span>ซื้อ (BID)</span>
                <span>จำนวน (Lots)</span>
              </div>
              <div className="space-y-1">
                {orderBook.bids.map((row, idx) => (
                  <div key={idx} className="flex justify-between px-1.5 py-0.5 rounded bg-emerald-500/10">
                    <span className="text-emerald-300">${formatPriceUsd(row.price)}</span>
                    <span className="text-white/75">{row.size.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (3 cols): Real Lot Size Execution Ticket */}
        <div className="xl:col-span-3 rounded-2xl bg-[#0e1422] border border-white/10 p-3.5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="text-xs font-extrabold text-cyan-300">
              ⚡ ออกออเดอร์จริง (Lot Size &amp; Leverage)
            </div>

            {/* Lot Size Selector */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-white/65">ขนาดล็อต (Lot Size)</span>
                <span className="font-mono-num font-extrabold text-amber-300">{lotSize} Lot</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {LOT_SIZE_PRESETS.map((ls) => (
                  <button
                    key={ls}
                    type="button"
                    data-testid={`lot-preset-${ls}`}
                    onClick={() => setLotSize(ls)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono-num font-bold cursor-pointer ${
                      lotSize === ls
                        ? 'bg-amber-400 text-[#090d16]'
                        : 'bg-white/5 text-white/80 hover:bg-white/10 border border-white/10'
                    }`}
                  >
                    {ls}
                  </button>
                ))}
              </div>
            </div>

            {/* Leverage Selector */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-white/65">เลเวอเรจ (Leverage)</span>
                <span className="font-mono-num font-extrabold text-cyan-300">{clampedLeverage}x</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[5, 10, 25, 50, 100].map((lv) => {
                  const eff = Math.min(lv, selectedAsset.maxLeverage);
                  return (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setLeverage(eff)}
                      className={`py-1 rounded-lg text-[10px] font-mono-num font-bold cursor-pointer ${
                        clampedLeverage === eff
                          ? 'bg-cyan-400 text-[#090d16]'
                          : 'bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      {lv}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Summary */}
            <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 space-y-1.5 text-[11px] font-mono-num">
              <div className="flex justify-between">
                <span className="text-white/55">เลเวอเรจสุทธิ ({orderCalc.bracketLabelTh})</span>
                <span className="text-cyan-300 font-bold">{orderCalc.effectiveLeverage}x</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/55">มูลค่าสัญญา (Notional)</span>
                <span className="text-white">฿{orderCalc.notionalThb.toLocaleString('th-TH')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/55">มาร์จินที่ใช้ (Margin)</span>
                <span className="text-amber-300 font-bold">฿{orderCalc.requiredMarginThb.toLocaleString('th-TH')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/55">ค่าธรรมเนียม (0.04%)</span>
                <span className="text-white/75">฿{orderCalc.feeThb.toLocaleString('th-TH')}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-1">
                <span className="text-white/65">ราคาบังคับปิด (Liq.)</span>
                <span className="text-rose-400">${formatPriceUsd(orderCalc.liquidationPriceUsd)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="exchange-btn-buy-long"
              onClick={() => handlePlaceOrder('long')}
              className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06110d] font-black text-xs cursor-pointer active:scale-95"
            >
              ▲ BUY / LONG
            </button>
            <button
              type="button"
              data-testid="exchange-btn-sell-short"
              onClick={() => handlePlaceOrder('short')}
              className="py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs cursor-pointer active:scale-95"
            >
              ▼ SELL / SHORT
            </button>
          </div>
        </div>
      </div>

      {/* Active Open Positions Table */}
      <div className="rounded-2xl bg-[#0e1422] border border-white/10 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-white">
            📋 ออเดอร์ที่เปิดอยู่ ({positions.length})
          </span>
          <span className="text-[11px] text-white/55">ปิดออเดอร์แล้วกำไร/ขาดทุนจะเข้ากระเป๋าเว็บ SiamExPro ทันที</span>
        </div>

        {positions.length === 0 ? (
          <div className="py-4 text-center text-xs text-white/45">
            ยังไม่มีออเดอร์เปิดอยู่ — ฝากเงินเข้าเว็บ SiamExPro ด้านบน แล้วเลือก Lot Size เพื่อเริ่มเทรดจาก 1,000+ คู่เหรียญ
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono-num">
              <thead>
                <tr className="text-[10px] text-white/50 border-b border-white/10">
                  <th className="py-1.5 pr-2">คู่เทรด</th>
                  <th className="py-1.5 pr-2">ฝั่ง</th>
                  <th className="py-1.5 pr-2">Lot / Lev</th>
                  <th className="py-1.5 pr-2">ราคาเข้า</th>
                  <th className="py-1.5 pr-2">ราคาตลาด</th>
                  <th className="py-1.5 pr-2">Margin</th>
                  <th className="py-1.5 pr-2">P&amp;L</th>
                  <th className="py-1.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {positions.map((pos) => {
                  const asset = findExchangeAsset(pos.symbol);
                  const mark = getLiveAssetQuote(asset, tickCount).priceUsd;
                  const pnlThb = computePositionPnlThb(pos, mark);
                  return (
                    <tr key={pos.positionId}>
                      <td className="py-2 pr-2 font-bold text-white">{pos.symbol}</td>
                      <td className="py-2 pr-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            pos.side === 'long' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {pos.side.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-amber-300">
                        <div>{pos.lots}L · {pos.leverage}x</div>
                        {pos.liquidationPriceUsd !== undefined && (
                          <div className="text-[10px] text-rose-400/90">
                            Liq. ${formatPriceUsd(pos.liquidationPriceUsd)}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-2 text-white/75">${formatPriceUsd(pos.entryPrice)}</td>
                      <td className="py-2 pr-2 text-white">${formatPriceUsd(mark)}</td>
                      <td className="py-2 pr-2 text-white/75">฿{pos.marginThb.toLocaleString('th-TH')}</td>
                      <td className={`py-2 pr-2 font-black ${pnlThb >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {pnlThb >= 0 ? '+' : ''}฿{pnlThb.toLocaleString('th-TH')}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          data-testid={`exchange-close-pos-${pos.positionId}`}
                          onClick={() => onCloseLotPosition(pos.positionId, mark)}
                          className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                        >
                          ปิดรับเงิน
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
