import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceExchangeMarketTick,
  calculateLotOrder,
  computePositionPnlThb,
  evaluateExchangeTriggers,
  EXCHANGE_CATALOG,
  EXCHANGE_CATEGORIES,
  ExchangeCategoryId,
  findExchangeAsset,
  generateOrderBook,
  getExchangeMarketTick,
  getLiveAssetQuote,
  getMarketNewsCatalyst,
  LOT_SIZE_PRESETS,
  subscribeExchangeMarketTick,
  validateStopLossTakeProfit,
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
    stopLossUsd?: number;
    takeProfitUsd?: number;
  }) => void;
  onCloseLotPosition: (positionId: string, markPriceUsd: number, reason?: 'manual' | 'tp' | 'sl') => void;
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
  const [tickCount, setTickCount] = useState<number>(() => getExchangeMarketTick());
  const [livePaused, setLivePaused] = useState<boolean>(false);
  const [tfStep, setTfStep] = useState<1 | 3 | 6 | 12>(1);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC/USDT');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [category, setCategory] = useState<ExchangeCategoryId>('all');
  const [page, setPage] = useState<number>(0);

  const [lotSize, setLotSize] = useState<number>(0.1);
  const [leverage, setLeverage] = useState<number>(25);
  const [orderSide, setOrderSide] = useState<'long' | 'short'>('long');
  const [slPct, setSlPct] = useState<number | null>(null);
  const [tpPct, setTpPct] = useState<number | null>(null);
  const [walletAmtStr, setWalletAmtStr] = useState<string>('25000');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setTickCount(getExchangeMarketTick());
    return subscribeExchangeMarketTick(setTickCount);
  }, []);

  useEffect(() => {
    if (livePaused) return;
    const id = window.setInterval(() => {
      advanceExchangeMarketTick(1);
    }, 2600);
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

  // Build 28-point timeframe-scaled price history for selected symbol (smooth organic pre-history when tickCount < 28*tfStep)
  const chartPoints = useMemo(() => {
    const pts: number[] = [];
    const anchor = getLiveAssetQuote(selectedAsset, 0).priceUsd;
    const symHash = selectedAsset.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    for (let i = 27; i >= 0; i--) {
      const sampleTick = tickCount - i * tfStep;
      if (sampleTick >= 0) {
        pts.push(getLiveAssetQuote(selectedAsset, sampleTick).priceUsd);
      } else {
        const wave = Math.sin(sampleTick * 0.41 + symHash) * 0.0028 + Math.cos(sampleTick * 0.19 - symHash * 0.3) * 0.0018;
        pts.push(Math.max(anchor * 0.92, anchor * (1 + wave)));
      }
    }
    return pts;
  }, [selectedAsset, tickCount, tfStep]);

  const chartSvg = useMemo(() => {
    const w = 520;
    const h = 150;
    const padTop = 14;
    const padBot = 14;
    const plotH = h - padTop - padBot;
    const bars = chartPoints.map((close, idx) => {
      const open = idx === 0 ? close * 0.999 : chartPoints[idx - 1];
      const baseSpread = Math.max(close * 0.0007, Math.abs(close - open) * 0.48);
      const jitter = (Math.sin(idx * 12.7 + selectedAsset.symbol.length) * 0.5 + 0.5) * baseSpread;
      const high = Math.max(open, close) + jitter;
      const low = Math.min(open, close) - jitter * 0.85;
      return { open, high, low, close };
    });
    const min = Math.min(...bars.map((b) => b.low));
    const max = Math.max(...bars.map((b) => b.high));
    const span = Math.max(min * 0.0005, max - min);
    const toY = (v: number) => h - padBot - ((v - min) / span) * plotH;
    const slotW = w / Math.max(1, bars.length);
    const bodyW = Math.max(4, Math.min(12, slotW * 0.62));
    const candles = bars.map((b, idx) => {
      const cx = idx * slotW + slotW * 0.5;
      const yOpen = toY(b.open);
      const yClose = toY(b.close);
      const isUp = b.close >= b.open;
      return {
        cx,
        wickTop: toY(b.high),
        wickBot: toY(b.low),
        bodyX: cx - bodyW * 0.5,
        bodyY: Math.min(yOpen, yClose),
        bodyW,
        bodyH: Math.max(2, Math.abs(yClose - yOpen)),
        color: isUp ? '#10b981' : '#f43f5e',
      };
    });
    const lastClose = bars[bars.length - 1]?.close ?? min;
    return {
      candles,
      lastY: toY(lastClose),
      min,
      max,
    };
  }, [chartPoints, selectedAsset.symbol.length]);

  const unrealizedTotalThb = useMemo(() => {
    return positions.reduce((sum, pos) => {
      const asset = findExchangeAsset(pos.symbol);
      const q = getLiveAssetQuote(asset, tickCount);
      return sum + computePositionPnlThb(pos, q.priceUsd);
    }, 0);
  }, [positions, tickCount]);

  const activeCatalyst = useMemo(() => getMarketNewsCatalyst(tickCount), [tickCount]);

  const estMonthlyDividendThb = useMemo(() => {
    return Math.round(
      positions.reduce((sum, pos) => {
        if (pos.side !== 'long') return sum;
        const asset = findExchangeAsset(pos.symbol);
        if (!asset.dividendYieldPct) return sum;
        const notionalThb = pos.entryPrice * pos.lots * pos.contractUnits * 35;
        return sum + (notionalThb * (asset.dividendYieldPct / 100)) / 12;
      }, 0)
    );
  }, [positions]);

  const settledSentRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (positions.length === 0) return;
    const { liquidated, triggeredCloses } = evaluateExchangeTriggers(
      positions,
      (symbol) => getLiveAssetQuote(findExchangeAsset(symbol), tickCount).priceUsd
    );

    if (onLiquidateLotPositions) {
      const pendingLiqIds = liquidated
        .map((p) => p.positionId)
        .filter((id) => !settledSentRef.current.has(id));
      if (pendingLiqIds.length > 0) {
        pendingLiqIds.forEach((id) => settledSentRef.current.add(id));
        onLiquidateLotPositions(pendingLiqIds);
        setStatusMsg(
          `💥 พอร์ตแตกอัตโนมัติ (Auto-Liquidation) จำนวน ${pendingLiqIds.length} ออเดอร์ — ราคาตลาดชนระดับบังคับปิดแล้ว`
        );
      }
    }

    const pendingTriggers = triggeredCloses.filter(
      (t) => !settledSentRef.current.has(t.position.positionId)
    );
    if (pendingTriggers.length > 0) {
      for (const trig of pendingTriggers) {
        settledSentRef.current.add(trig.position.positionId);
        onCloseLotPosition(trig.position.positionId, trig.markPriceUsd, trig.reason);
      }
      const first = pendingTriggers[0];
      setStatusMsg(
        first.reason === 'tp'
          ? `🎯 Take-Profit ทำงานอัตโนมัติ! ปิดทำกำไร ${first.position.symbol} ที่ $${formatPriceUsd(first.markPriceUsd)}`
          : `🛡️ Stop-Loss ทำงานอัตโนมัติ! ตัดขาดทุน ${first.position.symbol} ที่ $${formatPriceUsd(first.markPriceUsd)}`
      );
    }
  }, [tickCount, positions, onLiquidateLotPositions, onCloseLotPosition]);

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
    const rawSl =
      slPct !== null
        ? side === 'long'
          ? execPrice * (1 - slPct / 100)
          : execPrice * (1 + slPct / 100)
        : undefined;
    const rawTp =
      tpPct !== null
        ? side === 'long'
          ? execPrice * (1 + tpPct / 100)
          : execPrice * (1 - tpPct / 100)
        : undefined;
    const slTp = validateStopLossTakeProfit({
      side,
      entryPrice: execPrice,
      stopLossUsd: rawSl,
      takeProfitUsd: rawTp,
    });
    if (slTp.errorTh) {
      setStatusMsg(`⚠️ ${slTp.errorTh}`);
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
      stopLossUsd: slTp.stopLossUsd,
      takeProfitUsd: slTp.takeProfitUsd,
    });
    const guardLabel =
      slTp.stopLossUsd || slTp.takeProfitUsd
        ? ` · ${slTp.takeProfitUsd ? `TP $${formatPriceUsd(slTp.takeProfitUsd)}` : ''}${slTp.takeProfitUsd && slTp.stopLossUsd ? ' / ' : ''}${slTp.stopLossUsd ? `SL $${formatPriceUsd(slTp.stopLossUsd)}` : ''}`
        : '';
    setStatusMsg(
      `✅ เปิดออเดอร์ ${side === 'long' ? 'BUY/LONG' : 'SELL/SHORT'} ${selectedAsset.symbol} จำนวน ${calc.lots} Lot (${calc.effectiveLeverage}x${guardLabel}) สำเร็จ!`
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
          {estMonthlyDividendThb > 0 && (
            <div className="border-l border-white/10 pl-4">
              <div className="text-[10px] text-white/55">คาดการณ์ปันผล/เดือน</div>
              <div className="text-sm font-bold text-amber-300">
                +฿{estMonthlyDividendThb.toLocaleString('th-TH')}
              </div>
            </div>
          )}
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

      {/* Live Macro Market News Catalyst Banner */}
      <div
        className={`px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
          activeCatalyst.sentiment === 'bull'
            ? 'bg-emerald-950/45 border-emerald-500/35 text-emerald-200'
            : activeCatalyst.sentiment === 'bear'
            ? 'bg-rose-950/45 border-rose-500/35 text-rose-200'
            : 'bg-slate-900 border-white/10 text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 font-semibold">
          <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-black tracking-wide uppercase">
            ข่าวด่วนตลาด
          </span>
          <span>{activeCatalyst.headlineTh}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setCategory(activeCatalyst.targetCategory);
            setPage(0);
          }}
          className="px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold cursor-pointer"
        >
          ดูกลุ่มนี้ ({activeCatalyst.impactPct >= 0 ? '+' : ''}
          {activeCatalyst.impactPct}%) →
        </button>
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
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-white truncate">{asset.symbol}</span>
                      {asset.dividendYieldPct ? (
                        <span className="px-1 py-0.2 rounded bg-amber-500/20 text-[9px] font-mono-num font-bold text-amber-300 shrink-0">
                          ปันผล {asset.dividendYieldPct}%
                        </span>
                      ) : null}
                    </div>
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
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-black text-white">{selectedAsset.symbol}</span>
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-cyan-300">
                    Max {selectedAsset.maxLeverage}x
                  </span>
                  {selectedAsset.dividendYieldPct ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-[10px] font-bold text-amber-300">
                      ปันผล/ดอกเบี้ย {selectedAsset.dividendYieldPct}% ต่อปี
                    </span>
                  ) : null}
                  {selectedAsset.sectorTh ? (
                    <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-white/70">
                      {selectedAsset.sectorTh}
                    </span>
                  ) : null}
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

            {/* Chart Timeframe Controls (directly above candlestick chart) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-white/5 rounded-lg p-0.5">
                {(
                  [
                    [1, '1m'],
                    [3, '5m'],
                    [6, '15m'],
                    [12, '1H'],
                  ] as const
                ).map(([step, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setTfStep(step)}
                    className={`px-2.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                      tfStep === step ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-white/40 font-mono-num">
                {selectedAsset.symbol} · {tfStep === 1 ? '1m' : tfStep === 3 ? '5m' : tfStep === 6 ? '15m' : '1H'}
              </span>
            </div>

            <div className="rounded-xl bg-[#070b14] border border-white/5 p-2">
              <svg viewBox="0 0 520 150" className="w-full h-36">
                {[0.25, 0.5, 0.75].map((t) => (
                  <line
                    key={t}
                    x1={0}
                    x2={520}
                    y1={14 + t * 122}
                    y2={14 + t * 122}
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="1"
                  />
                ))}
                <line
                  x1={0}
                  x2={520}
                  y1={chartSvg.lastY}
                  y2={chartSvg.lastY}
                  stroke="rgba(250,204,21,0.45)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                {chartSvg.candles.map((c, idx) => (
                  <g key={idx}>
                    <line x1={c.cx} x2={c.cx} y1={c.wickTop} y2={c.wickBot} stroke={c.color} strokeWidth="1.4" />
                    <rect x={c.bodyX} y={c.bodyY} width={c.bodyW} height={c.bodyH} rx="1" fill={c.color} />
                  </g>
                ))}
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
              <div className={`grid gap-1 ${selectedAsset.maxLeverage >= 200 ? 'grid-cols-6' : 'grid-cols-5'}`}>
                {(selectedAsset.maxLeverage >= 200 ? [5, 10, 25, 50, 100, 200] : [5, 10, 25, 50, 100]).map((lv) => {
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

            {/* Auto Stop-Loss / Take-Profit Presets */}
            <div data-testid="exchange-sltp-controls" className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-white/65">Stop-Loss (ตัดขาดทุนอัตโนมัติ)</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {slPct === null ? 'ปิด' : `-${slPct}%`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([null, 1, 2, 5] as const).map((pct) => (
                  <button
                    key={String(pct)}
                    type="button"
                    data-testid={`exchange-sl-${pct ?? 'off'}`}
                    onClick={() => setSlPct(pct)}
                    className={`py-1 rounded-lg text-[10px] font-mono-num font-bold cursor-pointer ${
                      slPct === pct
                        ? 'bg-amber-400 text-[#090d16]'
                        : 'bg-white/5 text-white/75 hover:bg-white/10'
                    }`}
                  >
                    {pct === null ? 'ปิด' : `-${pct}%`}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[11px] pt-0.5">
                <span className="text-white/65">Take-Profit (ล็อกกำไรอัตโนมัติ)</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  {tpPct === null ? 'ปิด' : `+${tpPct}%`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([null, 2, 5, 10] as const).map((pct) => (
                  <button
                    key={String(pct)}
                    type="button"
                    data-testid={`exchange-tp-${pct ?? 'off'}`}
                    onClick={() => setTpPct(pct)}
                    className={`py-1 rounded-lg text-[10px] font-mono-num font-bold cursor-pointer ${
                      tpPct === pct
                        ? 'bg-emerald-400 text-[#090d16]'
                        : 'bg-white/5 text-white/75 hover:bg-white/10'
                    }`}
                  >
                    {pct === null ? 'ปิด' : `+${pct}%`}
                  </button>
                ))}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-white">
              📋 ออเดอร์ที่เปิดอยู่ ({positions.length})
            </span>
          </div>
          {positions.length > 0 && (
            <button
              type="button"
              data-testid="exchange-btn-close-all"
              onClick={() => {
                for (const pos of positions) {
                  const asset = findExchangeAsset(pos.symbol);
                  const liveQuote = getLiveAssetQuote(asset, tickCount);
                  const closePrice = pos.side === 'long' ? liveQuote.bidUsd : liveQuote.askUsd;
                  onCloseLotPosition(pos.positionId, closePrice, 'manual');
                }
                setStatusMsg(`✅ ปิดทุกออเดอร์ (${positions.length} รายการ) รับเงินเข้ากระเป๋า SiamExPro เรียบร้อย`);
              }}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
            >
              ปิดทุกออเดอร์ทันที ({positions.length})
            </button>
          )}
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
                  const liveQuote = getLiveAssetQuote(asset, tickCount);
                  const closePrice = pos.side === 'long' ? liveQuote.bidUsd : liveQuote.askUsd;
                  const mark = liveQuote.priceUsd;
                  const pnlThb = computePositionPnlThb(pos, closePrice);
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
                        {(pos.takeProfitUsd !== undefined || pos.stopLossUsd !== undefined) && (
                          <div className="text-[10px] flex flex-wrap gap-1.5 mt-0.5">
                            {pos.takeProfitUsd !== undefined && (
                              <span className="text-emerald-300">TP ${formatPriceUsd(pos.takeProfitUsd)}</span>
                            )}
                            {pos.stopLossUsd !== undefined && (
                              <span className="text-amber-300">SL ${formatPriceUsd(pos.stopLossUsd)}</span>
                            )}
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
                          onClick={() => onCloseLotPosition(pos.positionId, closePrice)}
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
