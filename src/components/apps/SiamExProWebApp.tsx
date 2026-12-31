import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceExchangeMarketTick,
  calculateLotOrder,
  computeBookExecutionSlippage,
  computeIndicators,
  computePerpFundingRatePct,
  computePositionPnlThb,
  evaluateExchangeTriggers,
  evaluatePendingExchangeOrders,
  EXCHANGE_CATALOG,
  EXCHANGE_CATEGORIES,
  ExchangeCategoryId,
  findExchangeAsset,
  generateOrderBook,
  getAssetOhlcHistory,
  getExchangeMarketTick,
  getLiveAssetQuote,
  getLiveUsdToThbRate,
  getMarketNewsCatalyst,
  LOT_SIZE_PRESETS,
  recordExchangeOrderImpact,
  subscribeExchangeMarketTick,
  validateStopLossTakeProfit,
} from '../../sim/exchangeCatalog';
import { ExchangeLotPosition, ExchangePendingOrder } from '../../types/game';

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
  const [orderType, setOrderType] = useState<'market' | 'limit' | 'stop'>('market');
  const [triggerPriceStr, setTriggerPriceStr] = useState<string>('');
  const [pendingOrders, setPendingOrders] = useState<ExchangePendingOrder[]>([]);
  const [showEma, setShowEma] = useState<boolean>(true);
  const [showBoll, setShowBoll] = useState<boolean>(false);
  const [showRsi, setShowRsi] = useState<boolean>(true);
  const [hoverBarIdx, setHoverBarIdx] = useState<number | null>(null);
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
  const liveFxRate = useMemo(() => getLiveUsdToThbRate(tickCount), [tickCount]);
  const orderBook = useMemo(
    () => generateOrderBook(liveQuote.priceUsd, tickCount, selectedAsset.symbol),
    [liveQuote.priceUsd, tickCount, selectedAsset.symbol]
  );
  const fundingRatePct = useMemo(
    () => computePerpFundingRatePct(selectedAsset, tickCount),
    [selectedAsset, tickCount]
  );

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
  const slippageInfo = useMemo(
    () => computeBookExecutionSlippage(orderBook, orderSide, orderCalc.notionalUsd),
    [orderBook, orderSide, orderCalc.notionalUsd]
  );

  const ohlcBars = useMemo(
    () => getAssetOhlcHistory(selectedAsset, tickCount, tfStep, 48),
    [selectedAsset, tickCount, tfStep]
  );
  const indicators = useMemo(() => computeIndicators(ohlcBars), [ohlcBars]);
  const activeSymbolPos = useMemo(
    () => positions.find((p) => p.symbol === selectedAsset.symbol) ?? null,
    [positions, selectedAsset.symbol]
  );

  const chartSvg = useMemo(() => {
    const w = 520;
    const h = 156;
    const padTop = 12;
    const padBot = 14;
    const plotH = h - padTop - padBot;
    const lows = ohlcBars.map((b) => b.l);
    const highs = ohlcBars.map((b) => b.h);
    if (showBoll) {
      lows.push(...indicators.bbLower);
      highs.push(...indicators.bbUpper);
    }
    if (activeSymbolPos) {
      lows.push(activeSymbolPos.entryPrice);
      highs.push(activeSymbolPos.entryPrice);
      if (activeSymbolPos.stopLossUsd) {
        lows.push(activeSymbolPos.stopLossUsd);
        highs.push(activeSymbolPos.stopLossUsd);
      }
      if (activeSymbolPos.takeProfitUsd) {
        lows.push(activeSymbolPos.takeProfitUsd);
        highs.push(activeSymbolPos.takeProfitUsd);
      }
    }
    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const span = Math.max(min * 0.0005, max - min);
    const toY = (v: number) => h - padBot - ((v - min) / span) * plotH;
    const slotW = w / Math.max(1, ohlcBars.length);
    const bodyW = Math.max(3, Math.min(9, slotW * 0.62));
    const maxVol = Math.max(1, ...ohlcBars.map((b) => b.v));
    const candles = ohlcBars.map((b, idx) => {
      const cx = idx * slotW + slotW * 0.5;
      const yOpen = toY(b.o);
      const yClose = toY(b.c);
      const isUp = b.c >= b.o;
      return {
        cx,
        wickTop: toY(b.h),
        wickBot: toY(b.l),
        bodyX: cx - bodyW * 0.5,
        bodyY: Math.min(yOpen, yClose),
        bodyW,
        bodyH: Math.max(2, Math.abs(yClose - yOpen)),
        volH: Math.max(2, (b.v / maxVol) * 24),
        color: isUp ? '#10b981' : '#f43f5e',
      };
    });
    const toPolyline = (arr: number[]) =>
      arr.map((v, i) => `${(i * slotW + slotW * 0.5).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
    const rsiPts = indicators.rsi14
      .map((v, i) => `${(i * slotW + slotW * 0.5).toFixed(1)},${(44 - (Math.max(0, Math.min(100, v)) / 100) * 38).toFixed(1)}`)
      .join(' ');
    const lastClose = ohlcBars[ohlcBars.length - 1]?.c ?? min;
    return {
      candles,
      slotW,
      ema9Pts: toPolyline(indicators.ema9),
      ema21Pts: toPolyline(indicators.ema21),
      bbUpPts: toPolyline(indicators.bbUpper),
      bbLoPts: toPolyline(indicators.bbLower),
      rsiPts,
      lastY: toY(lastClose),
      toY,
      min,
      max,
    };
  }, [ohlcBars, indicators, showBoll, activeSymbolPos]);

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
        const notionalThb = pos.entryPrice * pos.lots * pos.contractUnits * liveFxRate;
        return sum + (notionalThb * (asset.dividendYieldPct / 100)) / 12;
      }, 0)
    );
  }, [positions, liveFxRate]);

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

  // Evaluate pending Limit / Stop orders against live bid/ask quotes
  useEffect(() => {
    if (pendingOrders.length === 0) return;
    const { remaining, triggered } = evaluatePendingExchangeOrders(pendingOrders, (sym) => {
      const q = getLiveAssetQuote(findExchangeAsset(sym), tickCount);
      return { bidUsd: q.bidUsd, askUsd: q.askUsd };
    });
    if (triggered.length > 0) {
      setPendingOrders(remaining);
      for (const hit of triggered) {
        const ord = hit.order;
        const calc = calculateLotOrder({
          priceUsd: hit.execPriceUsd,
          lotSize: ord.lots,
          contractUnits: ord.contractUnits,
          leverage: ord.leverage,
          side: ord.side,
        });
        if (exchangeWalletThb >= calc.totalDebitThb) {
          recordExchangeOrderImpact(ord.symbol, ord.side, calc.notionalUsd, tickCount);
          onOpenLotPosition({
            symbol: ord.symbol,
            name: ord.name,
            side: ord.side,
            lots: calc.lots,
            contractUnits: ord.contractUnits,
            leverage: calc.effectiveLeverage,
            entryPrice: hit.execPriceUsd,
            marginThb: calc.requiredMarginThb,
            totalDebitThb: calc.totalDebitThb,
            liquidationPriceUsd: calc.liquidationPriceUsd,
            stopLossUsd: ord.stopLossUsd,
            takeProfitUsd: ord.takeProfitUsd,
          });
          setStatusMsg(
            `🎯 ${ord.orderType.toUpperCase()} MATCHED! เปิด ${ord.side.toUpperCase()} ${ord.symbol} ที่ $${formatPriceUsd(hit.execPriceUsd)}`
          );
        }
      }
    }
  }, [tickCount, pendingOrders, exchangeWalletThb, onOpenLotPosition]);

  const parsedWalletAmt = Math.max(0, Math.floor(Number(walletAmtStr) || 0));

  const handlePlaceOrder = (side: 'long' | 'short') => {
    setOrderSide(side);
    const baseExec = side === 'long' ? liveQuote.askUsd : liveQuote.bidUsd;
    const slip = computeBookExecutionSlippage(orderBook, side, orderCalc.notionalUsd);
    const execPrice = orderType === 'market' ? slip.execPriceUsd || baseExec : Number(triggerPriceStr) || baseExec;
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

    if (orderType !== 'market') {
      const triggerVal = Number(triggerPriceStr);
      if (!Number.isFinite(triggerVal) || triggerVal <= 0) {
        setStatusMsg('⚠️ กรุณาระบุราคาทริกเกอร์ (หรือคลิกแถวราคาใน Order Book)');
        return;
      }
      const pending: ExchangePendingOrder = {
        orderId: `pord_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        symbol: selectedAsset.symbol,
        name: selectedAsset.name,
        orderType,
        side,
        triggerPriceUsd: triggerVal,
        lots: calc.lots,
        contractUnits: selectedAsset.contractUnits,
        leverage: calc.effectiveLeverage,
        marginThb: calc.requiredMarginThb,
        totalDebitThb: calc.totalDebitThb,
        stopLossUsd: slTp.stopLossUsd,
        takeProfitUsd: slTp.takeProfitUsd,
        createdDay: 1,
      };
      setPendingOrders((prev) => [pending, ...prev].slice(0, 12));
      setStatusMsg(
        `⏳ ตั้งคำสั่ง ${orderType.toUpperCase()} ${side.toUpperCase()} ${selectedAsset.symbol} @ $${formatPriceUsd(triggerVal)} สำเร็จ!`
      );
      return;
    }

    recordExchangeOrderImpact(selectedAsset.symbol, side, calc.notionalUsd, tickCount);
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
      `✅ เปิดออเดอร์ ${side === 'long' ? 'BUY/LONG' : 'SELL/SHORT'} ${selectedAsset.symbol} ${calc.lots} Lot (${calc.effectiveLeverage}x · Slip ${slip.slippagePct}%${guardLabel})!`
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

            {/* Chart Timeframe & Indicator Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                      tfStep === step ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowEma((v) => !v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                    showEma
                      ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                      : 'bg-white/5 text-white/45 border-white/10'
                  }`}
                >
                  EMA 9/21
                </button>
                <button
                  type="button"
                  onClick={() => setShowBoll((v) => !v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                    showBoll
                      ? 'bg-sky-400/20 text-sky-300 border-sky-400/40'
                      : 'bg-white/5 text-white/45 border-white/10'
                  }`}
                >
                  BOLL
                </button>
                <button
                  type="button"
                  onClick={() => setShowRsi((v) => !v)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                    showRsi
                      ? 'bg-fuchsia-400/20 text-fuchsia-300 border-fuchsia-400/40'
                      : 'bg-white/5 text-white/45 border-white/10'
                  }`}
                >
                  RSI(14)
                </button>
              </div>
            </div>

            {(() => {
              const activeIdx =
                hoverBarIdx !== null && ohlcBars[hoverBarIdx] ? hoverBarIdx : ohlcBars.length - 1;
              const ab = ohlcBars[activeIdx];
              const aRsi = indicators.rsi14[activeIdx] ?? 50;
              const aEma9 = indicators.ema9[activeIdx] ?? ab?.c ?? 0;
              const aEma21 = indicators.ema21[activeIdx] ?? ab?.c ?? 0;
              return (
                <div className="rounded-xl bg-[#070b14] border border-white/5 p-2 space-y-1">
                  {ab && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num px-1">
                      <div className="flex flex-wrap items-center gap-2 text-white/60">
                        <span>O <b className="text-white">${formatPriceUsd(ab.o)}</b></span>
                        <span>H <b className="text-emerald-400">${formatPriceUsd(ab.h)}</b></span>
                        <span>L <b className="text-rose-400">${formatPriceUsd(ab.l)}</b></span>
                        <span>C <b className={ab.c >= ab.o ? 'text-emerald-400' : 'text-rose-400'}>${formatPriceUsd(ab.c)}</b></span>
                        <span>V <b className="text-cyan-300">{Math.round(ab.v).toLocaleString('en-US')}</b></span>
                      </div>
                      <div className="flex items-center gap-2">
                        {showEma && (
                          <>
                            <span className="text-amber-300">E9 ${formatPriceUsd(aEma9)}</span>
                            <span className="text-cyan-300">E21 ${formatPriceUsd(aEma21)}</span>
                          </>
                        )}
                        <span className={aRsi >= 70 ? 'text-rose-400 font-bold' : aRsi <= 30 ? 'text-emerald-400 font-bold' : 'text-fuchsia-300'}>
                          RSI {aRsi.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  )}

                  <svg
                    viewBox="0 0 520 156"
                    className="w-full h-40 select-none"
                    onMouseLeave={() => setHoverBarIdx(null)}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = Math.max(0, Math.min(520, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 520));
                      const idx = Math.max(0, Math.min(ohlcBars.length - 1, Math.floor(relX / chartSvg.slotW)));
                      setHoverBarIdx(idx);
                    }}
                  >
                    {[0.25, 0.5, 0.75].map((t) => (
                      <line
                        key={t}
                        x1={0}
                        x2={520}
                        y1={12 + t * 130}
                        y2={12 + t * 130}
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="1"
                      />
                    ))}

                    {/* Bollinger Bands */}
                    {showBoll && (
                      <>
                        <polyline fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="1" strokeDasharray="2 2" points={chartSvg.bbUpPts} />
                        <polyline fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="1" strokeDasharray="2 2" points={chartSvg.bbLoPts} />
                      </>
                    )}

                    {/* Volume Bars + Candles */}
                    {chartSvg.candles.map((c, idx) => (
                      <g key={idx}>
                        <rect
                          x={c.bodyX}
                          y={156 - c.volH}
                          width={c.bodyW}
                          height={c.volH}
                          fill={c.color}
                          opacity="0.22"
                        />
                        <line x1={c.cx} x2={c.cx} y1={c.wickTop} y2={c.wickBot} stroke={c.color} strokeWidth="1.25" />
                        <rect x={c.bodyX} y={c.bodyY} width={c.bodyW} height={c.bodyH} rx="0.8" fill={c.color} />
                      </g>
                    ))}

                    {/* EMA 9 & EMA 21 */}
                    {showEma && (
                      <>
                        <polyline fill="none" stroke="#fbbf24" strokeWidth="1.4" points={chartSvg.ema9Pts} opacity="0.95" />
                        <polyline fill="none" stroke="#22d3ee" strokeWidth="1.4" points={chartSvg.ema21Pts} opacity="0.9" />
                      </>
                    )}

                    {/* Active Position Entry / TP / SL / Liq Overlays */}
                    {activeSymbolPos && (
                      <>
                        <line
                          x1={0}
                          x2={520}
                          y1={chartSvg.toY(activeSymbolPos.entryPrice)}
                          y2={chartSvg.toY(activeSymbolPos.entryPrice)}
                          stroke="#38bdf8"
                          strokeDasharray="4 2"
                          strokeWidth="1.2"
                        />
                        <text x={4} y={Math.max(10, chartSvg.toY(activeSymbolPos.entryPrice) - 3)} fill="#38bdf8" fontSize="9" fontFamily="monospace">
                          ENTRY ${formatPriceUsd(activeSymbolPos.entryPrice)}
                        </text>
                        {activeSymbolPos.takeProfitUsd !== undefined && (
                          <>
                            <line
                              x1={0}
                              x2={520}
                              y1={chartSvg.toY(activeSymbolPos.takeProfitUsd)}
                              y2={chartSvg.toY(activeSymbolPos.takeProfitUsd)}
                              stroke="#10b981"
                              strokeDasharray="3 3"
                              strokeWidth="1.1"
                            />
                            <text x={4} y={Math.max(10, chartSvg.toY(activeSymbolPos.takeProfitUsd) - 3)} fill="#10b981" fontSize="8.5" fontFamily="monospace">
                              TP ${formatPriceUsd(activeSymbolPos.takeProfitUsd)}
                            </text>
                          </>
                        )}
                        {activeSymbolPos.stopLossUsd !== undefined && (
                          <>
                            <line
                              x1={0}
                              x2={520}
                              y1={chartSvg.toY(activeSymbolPos.stopLossUsd)}
                              y2={chartSvg.toY(activeSymbolPos.stopLossUsd)}
                              stroke="#f59e0b"
                              strokeDasharray="3 3"
                              strokeWidth="1.1"
                            />
                            <text x={4} y={Math.max(10, chartSvg.toY(activeSymbolPos.stopLossUsd) - 3)} fill="#f59e0b" fontSize="8.5" fontFamily="monospace">
                              SL ${formatPriceUsd(activeSymbolPos.stopLossUsd)}
                            </text>
                          </>
                        )}
                        {activeSymbolPos.liquidationPriceUsd !== undefined &&
                          activeSymbolPos.liquidationPriceUsd >= chartSvg.min &&
                          activeSymbolPos.liquidationPriceUsd <= chartSvg.max && (
                            <>
                              <line
                                x1={0}
                                x2={520}
                                y1={chartSvg.toY(activeSymbolPos.liquidationPriceUsd)}
                                y2={chartSvg.toY(activeSymbolPos.liquidationPriceUsd)}
                                stroke="#f43f5e"
                                strokeDasharray="2 2"
                                strokeWidth="1.1"
                              />
                              <text x={420} y={Math.max(10, chartSvg.toY(activeSymbolPos.liquidationPriceUsd) - 3)} fill="#f43f5e" fontSize="8.5" fontFamily="monospace">
                                LIQ ${formatPriceUsd(activeSymbolPos.liquidationPriceUsd)}
                              </text>
                            </>
                          )}
                      </>
                    )}

                    {/* Current Last Price Dashed Line */}
                    <line
                      x1={0}
                      x2={520}
                      y1={chartSvg.lastY}
                      y2={chartSvg.lastY}
                      stroke="rgba(250,204,21,0.5)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />

                    {/* Interactive Hover Crosshair */}
                    {hoverBarIdx !== null && chartSvg.candles[hoverBarIdx] && (
                      <line
                        x1={chartSvg.candles[hoverBarIdx].cx}
                        x2={chartSvg.candles[hoverBarIdx].cx}
                        y1={0}
                        y2={156}
                        stroke="rgba(255,255,255,0.3)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    )}
                  </svg>

                  {/* RSI(14) Sub-Panel */}
                  {showRsi && (
                    <div className="border-t border-white/10 pt-1">
                      <svg viewBox="0 0 520 48" className="w-full h-11">
                        <line x1={0} x2={520} y1={44 - 0.7 * 38} y2={44 - 0.7 * 38} stroke="rgba(244,63,94,0.35)" strokeDasharray="2 3" strokeWidth="0.9" />
                        <line x1={0} x2={520} y1={44 - 0.3 * 38} y2={44 - 0.3 * 38} stroke="rgba(16,185,129,0.35)" strokeDasharray="2 3" strokeWidth="0.9" />
                        <polyline fill="none" stroke="#e879f9" strokeWidth="1.3" points={chartSvg.rsiPts} />
                        <text x={4} y={13} fill="rgba(244,63,94,0.65)" fontSize="8" fontFamily="monospace">70</text>
                        <text x={4} y={39} fill="rgba(16,185,129,0.65)" fontSize="8" fontFamily="monospace">30</text>
                      </svg>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between text-[10px] font-mono-num text-white/45 px-1">
                    <span>Low: ${formatPriceUsd(chartSvg.min)}</span>
                    <span>
                      Bid: ${formatPriceUsd(liveQuote.bidUsd)} · Ask: ${formatPriceUsd(liveQuote.askUsd)} · FX: {liveFxRate.toFixed(2)} THB
                    </span>
                    <span>High: ${formatPriceUsd(chartSvg.max)}</span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Live 6-Level Depth Order Book (Clickable Rows fill Limit price) */}
          <div className="rounded-2xl bg-[#0e1422] border border-white/10 p-3 space-y-2 font-mono-num text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="text-white/70 font-bold">
                Order Book · Spread <span className="text-amber-300">{orderBook.spreadBps.toFixed(1)} bps</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-bold ${
                  orderBook.imbalancePct >= 0
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                Imbalance {orderBook.imbalancePct >= 0 ? '+' : ''}
                {orderBook.imbalancePct.toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] font-bold text-rose-400 mb-1 flex justify-between">
                  <span>ขาย (ASK)</span>
                  <span>Qty / Cum</span>
                </div>
                <div className="space-y-1">
                  {orderBook.asks.map((row, idx) => {
                    const maxCum = orderBook.asks[0]?.total || 1;
                    const pct = Math.min(100, (row.total / maxCum) * 100);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setOrderType('limit');
                          setOrderSide('short');
                          setTriggerPriceStr(String(Number(row.price.toFixed(row.price >= 100 ? 2 : 5))));
                        }}
                        title="คลิกเพื่อตั้ง Limit Sell ที่ราคานี้"
                        className="relative w-full overflow-hidden flex justify-between px-1.5 py-0.5 rounded bg-black/35 hover:ring-1 hover:ring-rose-400/60 cursor-pointer text-left"
                      >
                        <div
                          className="absolute inset-y-0 right-0 bg-rose-500/20 pointer-events-none"
                          style={{ width: `${pct}%` }}
                        />
                        <span className="relative text-rose-300">${formatPriceUsd(row.price)}</span>
                        <span className="relative text-white/75 text-[10px]">
                          {row.size.toFixed(2)} / {row.total.toFixed(1)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-emerald-400 mb-1 flex justify-between">
                  <span>ซื้อ (BID)</span>
                  <span>Qty / Cum</span>
                </div>
                <div className="space-y-1">
                  {orderBook.bids.map((row, idx) => {
                    const maxCum = orderBook.bids[orderBook.bids.length - 1]?.total || 1;
                    const pct = Math.min(100, (row.total / maxCum) * 100);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setOrderType('limit');
                          setOrderSide('long');
                          setTriggerPriceStr(String(Number(row.price.toFixed(row.price >= 100 ? 2 : 5))));
                        }}
                        title="คลิกเพื่อตั้ง Limit Buy ที่ราคานี้"
                        className="relative w-full overflow-hidden flex justify-between px-1.5 py-0.5 rounded bg-black/35 hover:ring-1 hover:ring-emerald-400/60 cursor-pointer text-left"
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-emerald-500/20 pointer-events-none"
                          style={{ width: `${pct}%` }}
                        />
                        <span className="relative text-emerald-300">${formatPriceUsd(row.price)}</span>
                        <span className="relative text-white/75 text-[10px]">
                          {row.size.toFixed(2)} / {row.total.toFixed(1)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="text-[9px] text-white/40 text-center">
              คลิกแถว BID / ASK ด้านบนเพื่อสลับเป็นคำสั่ง Limit และกรอกราคาอัตโนมัติ
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (3 cols): Real Lot Size Execution Ticket */}
        <div className="xl:col-span-3 rounded-2xl bg-[#0e1422] border border-white/10 p-3.5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="text-xs font-extrabold text-cyan-300">
              ⚡ ออกออเดอร์จริง (Lot Size &amp; Leverage)
            </div>

            {/* Order Type Tabs: Market / Limit / Stop */}
            <div className="grid grid-cols-3 gap-1 bg-black/40 p-0.5 rounded-xl border border-white/10">
              {(['market', 'limit', 'stop'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  data-testid={`order-type-${t}`}
                  onClick={() => {
                    setOrderType(t);
                    if (t !== 'market' && !triggerPriceStr) {
                      setTriggerPriceStr(String(Number(liveQuote.priceUsd.toFixed(liveQuote.priceUsd >= 100 ? 2 : 5))));
                    }
                  }}
                  className={`py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition ${
                    orderType === t
                      ? 'bg-cyan-400 text-[#090d16]'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {orderType !== 'market' && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-white/65">ราคาทริกเกอร์ ({orderType.toUpperCase()} Price $)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTriggerPriceStr(String(Number(liveQuote.priceUsd.toFixed(liveQuote.priceUsd >= 100 ? 2 : 5))))
                    }
                    className="text-cyan-300 hover:underline cursor-pointer"
                  >
                    ใช้ราคาตลาด
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={triggerPriceStr}
                  onChange={(e) => setTriggerPriceStr(e.target.value)}
                  placeholder={String(liveQuote.priceUsd)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/55 border border-cyan-400/35 text-xs font-mono-num text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            )}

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
                <span className="text-white/55">Slippage / Funding (8h)</span>
                <span className={fundingRatePct >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                  {slippageInfo.slippagePct.toFixed(3)}% · {fundingRatePct >= 0 ? '+' : ''}{fundingRatePct.toFixed(4)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/55">ค่าธรรมเนียม (0.04%) · FX</span>
                <span className="text-white/75">฿{orderCalc.feeThb.toLocaleString('th-TH')} · {liveFxRate.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-1">
                <span className="text-white/65">ราคาบังคับปิด (Liq.)</span>
                <span className="text-rose-400">${formatPriceUsd(orderCalc.liquidationPriceUsd)}</span>
              </div>
            </div>

            {pendingOrders.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-2 space-y-1.5">
                <div className="text-[10px] font-bold text-amber-300">
                  ⏳ คำสั่งรอจับคู่ ({pendingOrders.length})
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {pendingOrders.map((po) => (
                    <div key={po.orderId} className="flex items-center justify-between text-[10px] font-mono-num bg-black/40 rounded px-1.5 py-1">
                      <span className="text-white/85 truncate">
                        {po.orderType.toUpperCase()} {po.side === 'long' ? 'L' : 'S'} {po.symbol} @ ${formatPriceUsd(po.triggerPriceUsd)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingOrders((prev) => prev.filter((x) => x.orderId !== po.orderId))}
                        className="ml-1.5 text-rose-400 hover:text-rose-300 font-bold cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="exchange-btn-buy-long"
              onClick={() => handlePlaceOrder('long')}
              className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06110d] font-black text-xs cursor-pointer active:scale-95"
            >
              {orderType === 'market' ? '▲ BUY / LONG' : `▲ ${orderType.toUpperCase()} LONG`}
            </button>
            <button
              type="button"
              data-testid="exchange-btn-sell-short"
              onClick={() => handlePlaceOrder('short')}
              className="py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs cursor-pointer active:scale-95"
            >
              {orderType === 'market' ? '▼ SELL / SHORT' : `▼ ${orderType.toUpperCase()} SHORT`}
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
