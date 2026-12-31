import React, { useEffect, useMemo, useState } from 'react';
import {
  aggregateCandlesByTimeframe,
  calculatePerpUnrealizedPnl,
  executeMarketImpactBuy,
  executeMarketImpactSell,
  formatCompactShares,
  MarketTimeframe,
  OPTION_CONTRACT_MULTIPLIER,
  price0DteOption,
  STOCK_BROKERAGE_FEE_RATE,
  STOCK_SELL_LEVY_RATE,
} from '../../sim/marketEngine';
import {
  ALLOWED_PERP_LEVERAGES,
  calculateTieredLiquidationPrice,
  computeOrderSlippage,
  formatCompactUsd,
  getAssetMarketProfile,
  getMaxMarginForLeverage,
  getMaxNotionalForLeverage,
} from '../../sim/marketRealism';
import { DealKind, getOwnershipProfile } from '../../sim/corporateEmpireEngine';
import { formatUsd } from '../../sim/storage';
import { USD_TO_THB } from '../../systems/phase4Finance';
import { computeIndicators, getLiveUsdToThbRate } from '../../sim/exchangeCatalog';
import { CompanyProductRecord, LifeSimState, OhlcCandle, OptionPosition, PerpPosition, StockAsset } from '../../sim/types';
import { soundEngine } from '../../game/sound';
import { FixedIncomePanel } from './FixedIncomePanel';
import { BoardroomDealModal } from './BoardroomDealModal';
import { CeoEmpireStudio } from './CeoEmpireStudio';

interface TradingAppProps {
  state: LifeSimState;
  initialTab?: TradeTab;
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
  onClaimDesignedCar?: (product: CompanyProductRecord, brandSymbol: string) => void;
}

type TradeTab = 'stocks' | 'ceo_empire' | 'fixed_income' | 'perps' | 'meme';
type SectorFilter =
  | 'all'
  | 'football'
  | 'auto'
  | 'realestate'
  | 'tech'
  | 'finance'
  | 'health'
  | 'consumer'
  | 'energy'
  | 'thai'
  | 'etf_bond'
  | 'meme';
type StockSortKey = 'default' | 'mcap_desc' | 'chg_desc' | 'chg_asc' | 'div_desc' | 'price_desc' | 'pe_asc';
const TIMEFRAME_OPTIONS: readonly MarketTimeframe[] = ['1m', '5m', '15m', '1H', '1D'];

function fallbackCandlesFromHistory(history: number[]): OhlcCandle[] {
  const pts = history.length >= 2 ? history : [1, 1];
  return pts.map((c, idx) => {
    const o = idx === 0 ? c : pts[idx - 1];
    const h = Math.max(o, c) * 1.006;
    const l = Math.min(o, c) * 0.994;
    return { o, h, l, c, v: 1200 + ((idx * 397) % 1800) };
  });
}

function fmtPrice(p: number): string {
  if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (p >= 1) return p.toFixed(2);
  return p.toFixed(5);
}

const CandlestickChart: React.FC<{
  ohlc?: OhlcCandle[];
  history: number[];
  timeframe?: MarketTimeframe;
  onSelectTimeframe?: (tf: MarketTimeframe) => void;
  height?: number;
  entryPrice?: number;
}> = ({ ohlc, history, timeframe = '1m', onSelectTimeframe, height = 190, entryPrice }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const candles = useMemo(() => {
    const raw = ohlc && ohlc.length >= 2 ? ohlc : fallbackCandlesFromHistory(history);
    return aggregateCandlesByTimeframe(raw, timeframe).slice(-32);
  }, [ohlc, history, timeframe]);

  const w = 520;
  const h = height;
  const volH = Math.round(h * 0.22);
  const chartTop = 14;
  const chartBottom = h - volH - 8;
  const chartH = Math.max(40, chartBottom - chartTop);

  const lows = candles.map((c) => c.l);
  const highs = candles.map((c) => c.h);
  if (entryPrice && entryPrice > 0) {
    lows.push(entryPrice);
    highs.push(entryPrice);
  }
  const minP = Math.min(...lows) * 0.996;
  const maxP = Math.max(...highs) * 1.004;
  const spanP = Math.max(1e-7, maxP - minP);
  const maxV = Math.max(1, ...candles.map((c) => c.v));

  const yOf = (p: number) => chartBottom - ((p - minP) / spanP) * chartH;
  const slotW = (w - 18) / Math.max(1, candles.length);
  const bodyW = Math.max(3, Math.min(11, slotW * 0.64));
  const lastCandle = candles[candles.length - 1];
  const lastUp = lastCandle.c >= lastCandle.o;
  const lastPriceY = yOf(lastCandle.c);

  const ma5Points = candles
    .map((_, i) => {
      const start = Math.max(0, i - 4);
      let sum = 0;
      for (let j = start; j <= i; j++) sum += candles[j].c;
      const avg = sum / (i - start + 1);
      const cx = 9 + i * slotW + slotW * 0.5;
      return `${cx.toFixed(1)},${yOf(avg).toFixed(1)}`;
    })
    .join(' ');

  const [showEmaOverlay, setShowEmaOverlay] = useState(true);
  const indicators = useMemo(() => computeIndicators(candles), [candles]);
  const liveFx = useMemo(() => getLiveUsdToThbRate(), [candles.length]);
  const ema9Points = indicators.ema9
    .map((v, i) => `${(9 + i * slotW + slotW * 0.5).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(' ');
  const ema21Points = indicators.ema21
    .map((v, i) => `${(9 + i * slotW + slotW * 0.5).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(' ');
  const activeIdx = hoverIdx !== null && candles[hoverIdx] ? hoverIdx : candles.length - 1;
  const activeCandle = candles[activeIdx];
  const activeRsi = indicators.rsi14[activeIdx] ?? 50;

  return (
    <div className="bg-[#080c12] rounded-lg border border-white/10 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1.5 text-[10px] font-mono-num text-[#94a3b8]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>O <strong className="text-[#f5f0e6]">${fmtPrice(activeCandle.o)}</strong></span>
          <span>H <strong className="text-emerald-400">${fmtPrice(activeCandle.h)}</strong></span>
          <span>L <strong className="text-rose-400">${fmtPrice(activeCandle.l)}</strong></span>
          <span>C <strong className={activeCandle.c >= activeCandle.o ? 'text-emerald-400' : 'text-rose-400'}>${fmtPrice(activeCandle.c)}</strong></span>
          <span>Vol <strong className="text-sky-300">{activeCandle.v.toLocaleString('en-US')}</strong></span>
          <span
            className={`px-1 rounded font-bold ${
              activeRsi >= 70
                ? 'bg-rose-500/20 text-rose-300'
                : activeRsi <= 30
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-fuchsia-500/15 text-fuchsia-300'
            }`}
          >
            RSI(14) {activeRsi.toFixed(1)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onSelectTimeframe && (
            <div className="flex items-center gap-0.5 bg-white/5 rounded-md p-0.5 border border-white/10">
              {TIMEFRAME_OPTIONS.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  data-testid={`chart-tf-${tf}`}
                  onClick={() => onSelectTimeframe(tf)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                    timeframe === tf ? 'bg-[#d4af37] text-[#0b0f15]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowEmaOverlay((v) => !v)}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
              showEmaOverlay
                ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                : 'bg-white/5 text-slate-400 border-white/10'
            }`}
          >
            EMA 9/21
          </button>
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-bold">
            USD/THB {liveFx.toFixed(2)}
          </span>
          <span>{timeframe} · {candles.length} แท่ง</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal price grid */}
        {[0, 0.33, 0.66, 1].map((t) => {
          const y = chartTop + t * chartH;
          const labelP = maxP - t * spanP;
          return (
            <g key={t}>
              <line x1="0" y1={y} x2={w} y2={y} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
              <text x={w - 4} y={y - 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="monospace">
                ${fmtPrice(labelP)}
              </text>
            </g>
          );
        })}

        {/* Candles + Volume */}
        {candles.map((c, i) => {
          const cx = 9 + i * slotW + slotW * 0.5;
          const up = c.c >= c.o;
          const col = up ? '#22c55e' : '#ef4444';
          const yOpen = yOf(c.o);
          const yClose = yOf(c.c);
          const yHigh = yOf(c.h);
          const yLow = yOf(c.l);
          const top = Math.min(yOpen, yClose);
          const bH = Math.max(1.8, Math.abs(yClose - yOpen));
          const vBarH = Math.max(2, (c.v / maxV) * (volH - 4));
          const isHov = hoverIdx === i;

          return (
            <g
              key={i}
              onMouseEnter={() => setHoverIdx(i)}
              className="cursor-crosshair"
            >
              {isHov && (
                <rect
                  x={9 + i * slotW}
                  y={chartTop}
                  width={slotW}
                  height={h - chartTop}
                  fill="rgba(255,255,255,0.05)"
                />
              )}
              {/* Volume bar */}
              <rect
                x={cx - bodyW * 0.45}
                y={h - vBarH}
                width={bodyW * 0.9}
                height={vBarH}
                fill={up ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}
              />
              {/* Wick */}
              <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={col} strokeWidth="1.3" />
              {/* Body */}
              <rect
                x={cx - bodyW / 2}
                y={top}
                width={bodyW}
                height={bH}
                rx="0.8"
                fill={col}
              />
            </g>
          );
        })}

        {/* MA5 + optional EMA 9/21 trendlines */}
        <polyline
          fill="none"
          stroke="#d4af37"
          strokeWidth="1.2"
          strokeLinejoin="round"
          points={ma5Points}
          opacity="0.45"
        />
        {showEmaOverlay && (
          <>
            <polyline fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeLinejoin="round" points={ema9Points} opacity="0.95" />
            <polyline fill="none" stroke="#22d3ee" strokeWidth="1.4" strokeLinejoin="round" points={ema21Points} opacity="0.9" />
          </>
        )}

        {/* Avg Entry Cost Line when holding a position */}
        {entryPrice && entryPrice > 0 && (
          <g>
            <line
              x1="0"
              y1={yOf(entryPrice)}
              x2={w}
              y2={yOf(entryPrice)}
              stroke="#38bdf8"
              strokeWidth="1.1"
              strokeDasharray="4 3"
              opacity="0.85"
            />
            <text
              x="6"
              y={Math.max(chartTop + 10, yOf(entryPrice) - 3)}
              fontSize="9"
              fill="#38bdf8"
              fontFamily="monospace"
            >
              ทุนเฉลี่ย ${fmtPrice(entryPrice)}
            </text>
          </g>
        )}

        {/* Live Mark Price Dashed Line + Right Price Tag */}
        <line
          x1="0"
          y1={lastPriceY}
          x2={w - 58}
          y2={lastPriceY}
          stroke={lastUp ? '#22c55e' : '#ef4444'}
          strokeWidth="1"
          strokeDasharray="2 2"
          opacity="0.75"
        />
        <rect
          x={w - 58}
          y={lastPriceY - 8}
          width="58"
          height="16"
          rx="3"
          fill={lastUp ? '#16a34a' : '#dc2626'}
        />
        <text
          x={w - 29}
          y={lastPriceY + 3}
          textAnchor="middle"
          fontSize="9"
          fontWeight="bold"
          fill="#ffffff"
          fontFamily="monospace"
        >
          ${fmtPrice(lastCandle.c)}
        </text>
      </svg>
    </div>
  );
};

const OrderBookPanel: React.FC<{ price: number; symbol: string }> = ({ price, symbol }) => {
  const profile = useMemo(() => getAssetMarketProfile(symbol), [symbol]);
  const rows = useMemo(() => {
    const spreadFrac = profile.spreadBps / 10000;
    const halfSpread = price * spreadFrac * 0.5;
    const tick = Math.max(price * spreadFrac * 0.45, price >= 100 ? 0.02 : 0.00005);
    const hash = symbol.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    // Scale level dollar depth from real ADV (top 5 levels hold ~0.25% of ADV)
    const levelUsdBase = Math.max(2_500, (profile.advUsd * 0.0005) / 5);
    const asks = Array.from({ length: 5 }, (_, i) => {
      const levelIdx = 4 - i;
      const p = price + halfSpread + tick * levelIdx;
      const jitter = 0.55 + (((hash * (levelIdx + 7) + Math.floor(price * 10)) % 95) / 100);
      const usdVal = levelUsdBase * (1 + levelIdx * 0.35) * jitter;
      return { price: p, usdVal, depth: Math.min(100, 18 + Math.round(jitter * 52)) };
    });
    const bids = Array.from({ length: 5 }, (_, i) => {
      const p = Math.max(0.00001, price - halfSpread - tick * i);
      const jitter = 0.55 + (((hash * (i + 11) + Math.floor(price * 13)) % 95) / 100);
      const usdVal = levelUsdBase * (1 + i * 0.35) * jitter;
      return { price: p, usdVal, depth: Math.min(100, 18 + Math.round(jitter * 52)) };
    });
    return { asks, bids };
  }, [price, symbol, profile]);

  return (
    <div className="bg-[#0a0e14] border border-white/10 rounded-lg p-2.5 text-[11px] font-mono-num">
      <div className="flex items-center justify-between text-[10px] text-[#64748b] uppercase pb-1.5 border-b border-white/10">
        <span>Order Book ({symbol})</span>
        <span>Spread {profile.spreadBps} bps</span>
      </div>
      <div className="flex flex-col gap-0.5 mt-1.5">
        {rows.asks.map((r, i) => (
          <div key={`a_${i}`} className="relative flex justify-between px-1.5 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-rose-500/15"
              style={{ width: `${r.depth}%` }}
            />
            <span className="relative text-rose-400">${fmtPrice(r.price)}</span>
            <span className="relative text-[#cbd5e1]">{formatCompactUsd(r.usdVal)}</span>
          </div>
        ))}
      </div>
      <div className="my-1.5 py-1 text-center font-bold text-xs text-[#e6c767] bg-white/5 rounded flex items-center justify-between px-2">
        <span>Mark ${fmtPrice(price)}</span>
        <span className="text-[10px] text-sky-300">{profile.tier}</span>
      </div>
      <div className="flex flex-col gap-0.5">
        {rows.bids.map((r, i) => (
          <div key={`b_${i}`} className="relative flex justify-between px-1.5 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-emerald-500/15"
              style={{ width: `${r.depth}%` }}
            />
            <span className="relative text-emerald-400">${fmtPrice(r.price)}</span>
            <span className="relative text-[#cbd5e1]">{formatCompactUsd(r.usdVal)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

let tradeSeq = 1;

export const TradingApp: React.FC<TradingAppProps> = ({
  state,
  initialTab = 'stocks',
  onUpdateState,
  onClaimDesignedCar,
}) => {
  const [tab, setTab] = useState<TradeTab>(initialTab);
  const [timeframe, setTimeframe] = useState<MarketTimeframe>('5m');
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>('all');
  const [sortBy, setSortBy] = useState<StockSortKey>('default');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStockSym, setSelectedStockSym] = useState<string>('NVDAX');
  const [stockUsd, setStockUsd] = useState<number>(2000);
  const [stockMode, setStockMode] = useState<'long' | 'short'>('long');
  const [marketBannerTh, setMarketBannerTh] = useState<string | null>(null);
  const [boardroomTarget, setBoardroomTarget] = useState<{ symbol: string; kind: DealKind } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // 0DTE Options controls
  const [optType, setOptType] = useState<'call' | 'put'>('call');
  const [optStrikeOffset, setOptStrikeOffset] = useState<number>(0);
  const [optContracts, setOptContracts] = useState<number>(5);

  // Crypto Perps controls
  const [selectedCryptoSym, setSelectedCryptoSym] = useState<string>('BTC');
  const [perpSide, setPerpSide] = useState<'long' | 'short'>('long');
  const [leverage, setLeverage] = useState<number>(20);
  const [marginUsd, setMarginUsd] = useState<number>(2000);

  // Meme spot controls
  const [memeUsd, setMemeUsd] = useState<number>(1000);

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = state.stocks.filter((s) => {
      if (sectorFilter === 'football' && s.sector !== 'football') return false;
      if (sectorFilter === 'auto' && s.sector !== 'auto') return false;
      if (sectorFilter === 'realestate' && s.sector !== 'realestate' && s.sector !== 'reit') return false;
      if (sectorFilter === 'tech' && s.sector !== 'tech') return false;
      if (sectorFilter === 'finance' && s.sector !== 'finance') return false;
      if (sectorFilter === 'health' && s.sector !== 'health') return false;
      if (sectorFilter === 'consumer' && s.sector !== 'consumer') return false;
      if (sectorFilter === 'energy' && s.sector !== 'energy' && s.sector !== 'industrial') return false;
      if (sectorFilter === 'meme' && s.sector !== 'volatile') return false;
      if (sectorFilter === 'thai' && s.sector !== 'thai') return false;
      if (
        sectorFilter === 'etf_bond' &&
        s.sector !== 'etf' &&
        s.sector !== 'gold' &&
        s.sector !== 'dividend' &&
        s.sector !== 'bond' &&
        s.sector !== 'reit'
      ) {
        return false;
      }
      if (
        q &&
        !s.symbol.toLowerCase().includes(q) &&
        !s.nameTh.toLowerCase().includes(q) &&
        !(s.productsTh ?? '').toLowerCase().includes(q) &&
        !(s.exchangeLabel ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    if (sortBy === 'default') return list;
    return [...list].sort((a, b) => {
      if (sortBy === 'mcap_desc') return (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0);
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'div_desc') return b.dividendYieldAnnual - a.dividendYieldAnnual;
      if (sortBy === 'pe_asc') return (a.peRatio ?? 9999) - (b.peRatio ?? 9999);
      const chgA = (a.price - a.prevClose) / Math.max(0.01, a.prevClose);
      const chgB = (b.price - b.prevClose) / Math.max(0.01, b.prevClose);
      return sortBy === 'chg_desc' ? chgB - chgA : chgA - chgB;
    });
  }, [state.stocks, sectorFilter, searchQuery, sortBy]);

  const selectedStock =
    state.stocks.find((s) => s.symbol === selectedStockSym) ?? state.stocks[0];
  const perpCryptos = useMemo(() => state.cryptos.filter((c) => !c.isMeme), [state.cryptos]);
  const memeCryptos = useMemo(() => state.cryptos.filter((c) => c.isMeme), [state.cryptos]);
  const selectedCrypto =
    perpCryptos.find((c) => c.symbol === selectedCryptoSym) ?? perpCryptos[0];

  const hoursLeft0Dte = Math.max(0, 22 - state.hour);
  const previewStrike = Number((selectedStock.price * (1 + optStrikeOffset)).toFixed(2));
  const previewOptPremium = price0DteOption(
    selectedStock.price,
    previewStrike,
    optType,
    hoursLeft0Dte,
    selectedStock.volatility
  );
  const previewOptTotalCost = Math.round(
    previewOptPremium * optContracts * OPTION_CONTRACT_MULTIPLIER
  );

  const selectedStockProfile = useMemo(
    () => getAssetMarketProfile(selectedStock.symbol),
    [selectedStock.symbol]
  );
  const selectedCryptoProfile = useMemo(
    () => getAssetMarketProfile(selectedCrypto.symbol),
    [selectedCrypto.symbol]
  );

  const effectiveStockOrderUsd = Math.min(stockUsd, state.cash);
  const stockSlippageQuote = useMemo(
    () =>
      computeOrderSlippage(
        selectedStock.symbol,
        selectedStock.price,
        effectiveStockOrderUsd,
        stockMode === 'long' ? 'buy' : 'sell',
        selectedStock.volatility
      ),
    [selectedStock.symbol, selectedStock.price, effectiveStockOrderUsd, stockMode, selectedStock.volatility]
  );

  const maxMarginForSelectedLev = getMaxMarginForLeverage(leverage);
  const maxNotionalForSelectedLev = getMaxNotionalForLeverage(leverage);
  const effectivePerpMargin = Math.min(marginUsd, state.cash, maxMarginForSelectedLev);
  const effectivePerpNotional = effectivePerpMargin * leverage;
  const perpSlippageQuote = useMemo(
    () =>
      computeOrderSlippage(
        selectedCrypto.symbol,
        selectedCrypto.price,
        effectivePerpNotional,
        perpSide === 'long' ? 'buy' : 'sell',
        selectedCrypto.volatility
      ),
    [selectedCrypto.symbol, selectedCrypto.price, effectivePerpNotional, perpSide, selectedCrypto.volatility]
  );

  const tieredLiqPreview = useMemo(
    () =>
      calculateTieredLiquidationPrice(
        perpSlippageQuote.fillPrice,
        leverage,
        effectivePerpNotional,
        perpSide
      ),
    [perpSlippageQuote.fillPrice, leverage, effectivePerpNotional, perpSide]
  );

  const selectedOwnership = useMemo(() => getOwnershipProfile(selectedStock), [selectedStock]);

  const handleUpdateStockAndCash = (updatedStock: StockAsset, cashDeltaUsd: number, summaryTh: string) => {
    soundEngine.playChip();
    setMarketBannerTh(summaryTh);
    onUpdateState((prev) => ({
      ...prev,
      cash: Math.max(0, Math.round(prev.cash + cashDeltaUsd)),
      stocks: prev.stocks.map((s) => (s.symbol === updatedStock.symbol ? updatedStock : s)),
    }));
  };

  const handleBuyStock = (overrideAmount?: number) => {
    const budget = Math.min(overrideAmount ?? stockUsd, state.cash);
    if (budget < 10) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < budget) return prev;
      const target = prev.stocks.find((s) => s.symbol === selectedStock.symbol);
      if (!target) return prev;
      const res = executeMarketImpactBuy(target, budget);
      if (res.sharesBought <= 0) return prev;
      if (res.reachedMonopoly) {
        setMarketBannerTh(
          `ผูกขาด 100%! คุณเป็นเจ้าของ ${target.symbol} เบ็ดเสร็จแล้ว — สามารถเปิดห้องบริหาร CEO เพื่อรับปันผลและขยายธุรกิจได้`
        );
      } else if (res.reachedCeo) {
        setMarketBannerTh(
          `ยึดอำนาจสำเร็จ! คุณถือ ${target.symbol} เกิน 51% ขึ้นเป็น CEO / ประธานแล้ว เปิดแท็บ CEO & สโมสรเพื่อบริหารได้เลย`
        );
      } else if (res.priceImpactPct >= 0.4) {
        setMarketBannerTh(
          `แรงซื้อของคุณดันราคา ${target.symbol} ขึ้น +${res.priceImpactPct.toFixed(2)}% แตะ $${res.updatedStock.price.toFixed(2)} (ค่าคอมฯ 0.15%)`
        );
      }
      const stocks = prev.stocks.map((s) => (s.symbol === target.symbol ? res.updatedStock : s));
      return { ...prev, cash: Math.max(0, Math.round(prev.cash - res.actualCostUsd)), stocks };
    });
  };

  const handleSellStock = (fraction: number, exactShares?: number) => {
    if (selectedStock.sharesOwned <= 0) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      const target = prev.stocks.find((s) => s.symbol === selectedStock.symbol);
      if (!target || target.sharesOwned <= 0) return prev;
      const qty = exactShares !== undefined ? Math.min(target.sharesOwned, exactShares) : target.sharesOwned * fraction;
      const res = executeMarketImpactSell(target, qty, Math.random, prev.day);
      if (res.lockedBlocked) {
        setMarketBannerTh(
          `🔒 หุ้น ${target.symbol} ติดสัญญา Lock-up จากดีล OTC ห้ามขายจนถึงวันที่ ${res.lockupUntilDay ?? prev.day}`
        );
        return prev;
      }
      if (res.sharesSold <= 0) return prev;
      if (res.triggeredScarcitySpike) {
        setMarketBannerTh(
          `ทดสอบราคาตลาดผูกขาด: ปล่อยขาย ${res.sharesSold} หุ้น ราคา ${target.symbol} ปรับ +${res.priceChangePct.toFixed(2)}% แตะ $${res.updatedStock.price.toFixed(2)} (จำกัด 1 ครั้ง/วัน)`
        );
      } else if (Math.abs(res.priceChangePct) >= 0.5) {
        setMarketBannerTh(
          `ขาย ${res.sharesSold.toFixed(1)} หุ้น ${target.symbol} รับสุทธิ +$${Math.round(res.proceedsUsd).toLocaleString('en-US')} (หักค่าคอมฯ+อากร 0.25% · ราคาตลาด ${res.priceChangePct.toFixed(2)}%)`
        );
      }
      const stocks = prev.stocks.map((s) => (s.symbol === target.symbol ? res.updatedStock : s));
      return { ...prev, cash: Math.round(prev.cash + res.proceedsUsd), stocks };
    });
  };

  const handleSellAllStocksPortfolio = () => {
    const anyOwned = state.stocks.some((s) => s.sharesOwned > 0);
    if (!anyOwned) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      let totalProceeds = 0;
      let lockedCount = 0;
      const stocks = prev.stocks.map((s) => {
        if (s.sharesOwned <= 0) return s;
        const res = executeMarketImpactSell(s, s.sharesOwned, Math.random, prev.day);
        if (res.lockedBlocked) lockedCount += 1;
        totalProceeds += res.proceedsUsd;
        return res.updatedStock;
      });
      if (lockedCount > 0) {
        setMarketBannerTh(
          `ขายหุ้นที่ปลดล็อกทั้งหมดแล้ว (มี ${lockedCount} ตัวที่ยังติดสัญญา Lock-up OTC ขายไม่ได้จนกว่าจะครบกำหนด)`
        );
      }
      return { ...prev, cash: Math.round(prev.cash + totalProceeds), stocks };
    });
  };

  const handleBuySharesBulk = (shareCount: number) => {
    if (shareCount <= 0) return;
    const neededUsd = Math.round(shareCount * selectedStock.price * 1.05);
    if (neededUsd < 10) return;
    handleBuyStock(neededUsd);
  };

  const handleOpenShortStock = (overrideAmount?: number) => {
    const collateral = Math.min(overrideAmount ?? stockUsd, state.cash);
    if (collateral < 50) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < collateral) return prev;
      const profile = getAssetMarketProfile(selectedStock.symbol);
      // Realistic short-locate fee (~0.15% + daily pro-rata borrow APR)
      const locateFee = Math.max(1, Math.round(collateral * (0.0015 + profile.borrowAprPct / 100 / 365)));
      const netCollateral = Math.max(10, collateral - locateFee);
      const stocks = prev.stocks.map((s) => {
        if (s.symbol !== selectedStock.symbol) return s;
        const quote = computeOrderSlippage(s.symbol, s.price, netCollateral, 'sell', s.volatility);
        const prevQty = s.shortShares ?? 0;
        const prevAvg = s.shortAvgCost ?? quote.fillPrice;
        const addedShort = netCollateral / quote.fillPrice;
        const nextQty = prevQty + addedShort;
        const nextAvg = nextQty > 0 ? (prevQty * prevAvg + netCollateral) / nextQty : quote.fillPrice;
        return {
          ...s,
          shortShares: Number(nextQty.toFixed(4)),
          shortAvgCost: Number(nextAvg.toFixed(2)),
        };
      });
      return {
        ...prev,
        cash: Math.round(prev.cash - collateral),
        stress: Math.min(100, prev.stress + 1),
        stocks,
      };
    });
  };

  const handleCloseShortStock = () => {
    const qty = selectedStock.shortShares ?? 0;
    if (qty <= 0) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      const target = prev.stocks.find((s) => s.symbol === selectedStock.symbol);
      if (!target || (target.shortShares ?? 0) <= 0) return prev;
      const sQty = target.shortShares ?? 0;
      const sAvg = target.shortAvgCost ?? target.price;
      const buybackQuote = computeOrderSlippage(
        target.symbol,
        target.price,
        sQty * target.price,
        'buy',
        target.volatility
      );
      const collateral = sQty * sAvg;
      const pnl = sQty * (sAvg - buybackQuote.fillPrice);
      const closeFee = Math.round(sQty * buybackQuote.fillPrice * STOCK_BROKERAGE_FEE_RATE);
      const payout = Math.max(0, Math.round(collateral + pnl - closeFee));
      return {
        ...prev,
        cash: prev.cash + payout,
        stocks: prev.stocks.map((s) =>
          s.symbol === target.symbol ? { ...s, shortShares: 0, shortAvgCost: 0 } : s
        ),
      };
    });
  };

  const handleBuy0Dte = () => {
    if (hoursLeft0Dte <= 0.1 || previewOptTotalCost <= 0 || state.cash < previewOptTotalCost) return;
    soundEngine.playChip();
    tradeSeq += 1;
    const pos: OptionPosition = {
      id: `opt_${state.day}_${tradeSeq}`,
      symbol: selectedStock.symbol,
      optionType: optType,
      strike: previewStrike,
      contracts: optContracts,
      entryPremium: previewOptPremium,
      currentPremium: previewOptPremium,
      expiryDay: state.day,
    };
    onUpdateState((prev) => {
      if (prev.cash < previewOptTotalCost) return prev;
      return {
        ...prev,
        cash: prev.cash - previewOptTotalCost,
        stress: Math.min(100, prev.stress + 1),
        options: [pos, ...prev.options],
      };
    });
  };

  const handleCloseOption = (optId: string) => {
    soundEngine.playChip();
    onUpdateState((prev) => {
      const opt = prev.options.find((o) => o.id === optId);
      if (!opt) return prev;
      const proceeds = Math.round(opt.currentPremium * opt.contracts * OPTION_CONTRACT_MULTIPLIER);
      return {
        ...prev,
        cash: prev.cash + proceeds,
        options: prev.options.filter((o) => o.id !== optId),
      };
    });
  };

  const handleOpenPerp = (overrideMargin?: number) => {
    const maxCapMargin = getMaxMarginForLeverage(leverage);
    const margin = Math.min(overrideMargin ?? marginUsd, state.cash, maxCapMargin);
    if (margin < 50) return;
    soundEngine.playChip();
    tradeSeq += 1;
    const sizeUsd = margin * leverage;
    const fillQuote = computeOrderSlippage(
      selectedCrypto.symbol,
      selectedCrypto.price,
      sizeUsd,
      perpSide === 'long' ? 'buy' : 'sell',
      selectedCrypto.volatility
    );
    const { liqPrice } = calculateTieredLiquidationPrice(
      fillQuote.fillPrice,
      leverage,
      sizeUsd,
      perpSide
    );
    const pos: PerpPosition = {
      id: `perp_${state.day}_${tradeSeq}`,
      symbol: selectedCrypto.symbol,
      side: perpSide,
      leverage,
      margin,
      entryPrice: fillQuote.fillPrice,
      sizeUsd,
      liqPrice,
      fundingPaid: 0,
      openedDay: state.day,
    };
    onUpdateState((prev) => {
      if (prev.cash < margin) return prev;
      return {
        ...prev,
        cash: prev.cash - margin,
        stress: Math.min(100, prev.stress + (leverage >= 50 ? 3 : 1)),
        perps: [pos, ...prev.perps],
      };
    });
  };

  const handleClosePerp = (perpId: string) => {
    soundEngine.playChip();
    onUpdateState((prev) => {
      const pos = prev.perps.find((p) => p.id === perpId);
      if (!pos) return prev;
      const c = prev.cryptos.find((x) => x.symbol === pos.symbol);
      const closeQuote = c
        ? computeOrderSlippage(
            c.symbol,
            c.price,
            pos.sizeUsd,
            pos.side === 'long' ? 'sell' : 'buy',
            c.volatility
          )
        : null;
      const pnl = closeQuote ? calculatePerpUnrealizedPnl(pos, closeQuote.fillPrice) : 0;
      const takerFee = Math.round(pos.sizeUsd * 0.0004);
      const payout = Math.max(0, Math.round(pos.margin + pnl - takerFee));
      return {
        ...prev,
        cash: prev.cash + payout,
        perps: prev.perps.filter((p) => p.id !== perpId),
      };
    });
  };

  const handleBuyMeme = (symbol: string, overrideUsd?: number) => {
    const cost = Math.min(overrideUsd ?? memeUsd, state.cash);
    if (cost < 20) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < cost) return prev;
      const cryptos = prev.cryptos.map((c) => {
        if (c.symbol !== symbol) return c;
        const quote = computeOrderSlippage(c.symbol, c.price, cost, 'buy', c.volatility);
        const qty = cost / quote.fillPrice;
        const nextQty = c.spotOwned + qty;
        const avgCost = nextQty > 0 ? (c.spotOwned * c.avgCost + cost) / nextQty : quote.fillPrice;
        return { ...c, spotOwned: nextQty, avgCost };
      });
      return {
        ...prev,
        cash: prev.cash - cost,
        stress: Math.min(100, prev.stress + 1),
        cryptos,
      };
    });
  };

  const handleSellMeme = (symbol: string) => {
    soundEngine.playChip();
    onUpdateState((prev) => {
      const target = prev.cryptos.find((c) => c.symbol === symbol);
      if (!target || target.spotOwned <= 0) return prev;
      const estNotional = target.spotOwned * target.price;
      const quote = computeOrderSlippage(target.symbol, target.price, estNotional, 'sell', target.volatility);
      const proceeds = Math.round(target.spotOwned * quote.fillPrice);
      return {
        ...prev,
        cash: prev.cash + proceeds,
        cryptos: prev.cryptos.map((c) =>
          c.symbol === symbol ? { ...c, spotOwned: 0, avgCost: 0 } : c
        ),
      };
    });
  };

  const shortQty = selectedStock.shortShares ?? 0;
  const shortAvg = selectedStock.shortAvgCost ?? 0;
  const shortPnl = shortQty > 0 ? shortQty * (shortAvg - selectedStock.price) : 0;

  return (
    <div className="flex flex-col gap-4 text-[#f5f0e6]">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'stocks' as const, label: `ตลาดหุ้น (${state.stocks.length} บริษัท · ซื้อขายขยับจริง)` },
            { id: 'ceo_empire' as const, label: 'อาณาจักร CEO · สโมสรฟุตบอล · รถยนต์ · อสังหาฯ' },
            { id: 'fixed_income' as const, label: 'พันธบัตร · กองทุน · อสังหาฯ' },
            { id: 'perps' as const, label: `Crypto Perps (${perpCryptos.length} เหรียญ)` },
            { id: 'meme' as const, label: `Memecoins (${memeCryptos.length} เหรียญ)` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`trading-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#d4af37] text-[#0b0f15]'
                  : 'bg-[#151c27] text-[#cbd5e1] hover:bg-[#1e293b]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#94a3b8] font-mono-num">
          เงินสดพร้อมเทรด:{' '}
          <span className="text-emerald-400 font-bold">฿{Math.round(state.cash * USD_TO_THB).toLocaleString('th-TH')}</span>{' '}
          <span className="text-[#94a3b8]">({formatUsd(state.cash)})</span>
        </div>
      </div>

      {/* TAB 1: STOCKS (24 GLOBAL + THAI SET), CANDLESTICKS, ORDER BOOK, SHORT SELL & 0DTE */}
      {tab === 'stocks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left on desktop / Below chart on mobile: Filterable 82-Stock Market Rail */}
          <div className="order-2 lg:order-1 lg:col-span-4 flex flex-col gap-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                data-testid="stock-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อหุ้น สินค้า หรือตลาด เช่น NVDA, PTT, iPhone..."
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0b0f15] border border-white/15 text-xs text-white placeholder-[#64748b] focus:outline-none focus:border-[#d4af37]"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as StockSortKey)}
                aria-label="เรียงลำดับหุ้น"
                className="px-2 py-2 rounded-lg bg-[#0b0f15] border border-white/15 text-[11px] text-slate-200 focus:outline-none focus:border-[#d4af37]"
              >
                <option value="default">เรียง: ค่าเริ่มต้น</option>
                <option value="mcap_desc">Mkt Cap สูงสุด</option>
                <option value="chg_desc">ขึ้นแรงสุด (%)</option>
                <option value="chg_asc">ลงแรงสุด (%)</option>
                <option value="div_desc">ปันผลสูงสุด (%)</option>
                <option value="pe_asc">P/E ต่ำสุด</option>
                <option value="price_desc">ราคาสูงสุด</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all' as const, label: `ทั้งหมด (${state.stocks.length})` },
                { id: 'tech' as const, label: 'Tech/AI' },
                { id: 'thai' as const, label: 'หุ้นไทย SET' },
                { id: 'football' as const, label: 'สโมสรฟุตบอล' },
                { id: 'auto' as const, label: 'รถยนต์' },
                { id: 'finance' as const, label: 'การเงิน' },
                { id: 'consumer' as const, label: 'บริโภค/หรู' },
                { id: 'health' as const, label: 'สุขภาพ' },
                { id: 'energy' as const, label: 'พลังงาน/อุตฯ' },
                { id: 'realestate' as const, label: 'อสังหาฯ' },
                { id: 'etf_bond' as const, label: 'ETF/พันธบัตร/ทอง' },
                { id: 'meme' as const, label: 'หุ้นซิ่ง/คริปโต' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`sector-filter-${f.id}`}
                  onClick={() => setSectorFilter(f.id)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    sectorFilter === f.id
                      ? 'bg-[#d4af37] text-[#0b0f15]'
                      : 'bg-[#111722] text-[#94a3b8] border border-white/10 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums px-0.5">
              แสดง {filteredStocks.length} / {state.stocks.length} สินทรัพย์
            </div>

            <div className="flex flex-col gap-1.5 max-h-[280px] lg:max-h-[540px] overflow-y-auto pr-1">
              {filteredStocks.map((s) => {
                const chg = ((s.price - s.prevClose) / Math.max(0.01, s.prevClose)) * 100;
                const active = s.symbol === selectedStock.symbol;
                const hasPos = s.sharesOwned > 0 || (s.shortShares ?? 0) > 0;
                const prof = getOwnershipProfile(s);
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    data-testid={`stock-row-${s.symbol}`}
                    onClick={() => setSelectedStockSym(s.symbol)}
                    className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1a2433] border-[#d4af37]'
                        : 'bg-[#111722] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono tabular-nums font-bold text-xs">{s.symbol}</span>
                        <span className="text-[10px] text-[#94a3b8]">
                          · {s.sector}
                          {prof.isCeo ? ' · CEO' : ''}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-xs">
                        {s.currency === 'THB'
                          ? `฿${(s.price * USD_TO_THB).toFixed(2)}`
                          : `$${fmtPrice(s.price)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[11px]">
                      <span className="text-[#94a3b8] truncate pr-2">{s.nameTh}</span>
                      <span className={`font-mono tabular-nums font-semibold ${chg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {chg >= 0 ? '+' : ''}
                        {chg.toFixed(2)}%
                      </span>
                    </div>
                    {hasPos && (
                      <div className="flex items-center justify-between mt-1 text-[10px] font-mono-num">
                        {s.sharesOwned > 0 && (
                          <span className="text-emerald-300">
                            Long {s.sharesOwned.toFixed(2)} ({formatUsd(s.sharesOwned * s.price)})
                          </span>
                        )}
                        {(s.shortShares ?? 0) > 0 && (
                          <span className="text-rose-300">
                            Short {(s.shortShares ?? 0).toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right on desktop / First on mobile: Candlestick Chart + Order Book + Long/Short + 0DTE */}
          <div className="order-1 lg:order-2 lg:col-span-8 flex flex-col gap-3">
            {/* Mobile Quick-Switch Ticker Rail */}
            <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-1">
              {state.stocks.slice(0, 10).map((s) => {
                const active = s.symbol === selectedStock.symbol;
                const chg = ((s.price - s.prevClose) / Math.max(0.01, s.prevClose)) * 100;
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => setSelectedStockSym(s.symbol)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-left font-mono-num cursor-pointer ${
                      active
                        ? 'bg-[#1a2433] border-[#d4af37] text-white'
                        : 'bg-[#111722] border-white/10 text-white/80'
                    }`}
                  >
                    <div className="text-[11px] font-bold">{s.symbol}</div>
                    <div className={`text-[10px] font-semibold ${chg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      ${fmtPrice(s.price)} ({chg >= 0 ? '+' : ''}{chg.toFixed(1)}%)
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#111722] border border-white/10 rounded-xl p-3 sm:p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold">
                      {selectedStock.symbol} — {selectedStock.nameTh}
                    </h3>
                    {selectedStock.exchangeLabel && (
                      <span className="text-[10px] font-mono font-semibold text-amber-300 bg-amber-950/50 border border-amber-500/30 px-1.5 py-0.5 rounded">
                        {selectedStock.exchangeLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#94a3b8] mt-1 font-mono-num">
                    Mkt Cap{' '}
                    <strong className="text-white">
                      {formatCompactUsd(selectedStock.marketCapUsd ?? selectedStockProfile.marketCapUsd)}
                    </strong>{' '}
                    · P/E{' '}
                    <strong className="text-sky-300">
                      {selectedStock.peRatio != null ? `${selectedStock.peRatio.toFixed(1)}x` : 'N/A'}
                    </strong>{' '}
                    · Beta{' '}
                    <strong className="text-amber-300">
                      {(selectedStock.beta ?? 1.0).toFixed(2)}
                    </strong>{' '}
                    · ปันผล{' '}
                    <strong className="text-emerald-400">
                      {(selectedStock.dividendYieldAnnual * 100).toFixed(2)}%/ปี
                    </strong>
                  </p>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5">
                    {selectedStock.productsTh ? (
                      <>ธุรกิจ/สินค้า: <span className="text-slate-200">{selectedStock.productsTh}</span> · </>
                    ) : null}
                    Spread {selectedStockProfile.spreadBps} bps · โหมด{' '}
                    <span className="text-[#e6c767] font-semibold">{selectedStock.regime.toUpperCase()}</span>
                  </p>
                </div>
                <div className="text-right font-mono-num">
                  {(() => {
                    const prevTickP =
                      selectedStock.history.length >= 2
                        ? selectedStock.history[selectedStock.history.length - 2]
                        : selectedStock.prevClose;
                    const tickDiff = selectedStock.price - prevTickP;
                    const tickPct = (tickDiff / Math.max(0.01, prevTickP)) * 100;
                    const longPnl =
                      selectedStock.sharesOwned > 0
                        ? selectedStock.sharesOwned * (selectedStock.price - selectedStock.avgCost)
                        : 0;
                    return (
                      <>
                        <div className="flex items-baseline justify-end gap-2">
                          <span
                            data-testid="trading-live-price"
                            className={`text-xl font-extrabold ${
                              tickDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            ${fmtPrice(selectedStock.price)}
                          </span>
                          <span className="text-[11px] text-white/55">
                            ≈ ฿{Math.round(selectedStock.price * USD_TO_THB).toLocaleString('th-TH')}
                          </span>
                        </div>
                        <div
                          className={`text-xs font-bold ${
                            tickDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tickDiff >= 0 ? '▲' : '▼'} {tickDiff >= 0 ? '+' : ''}
                          {tickDiff.toFixed(2)} ({tickPct >= 0 ? '+' : ''}
                          {tickPct.toFixed(2)}%)
                        </div>
                        {selectedStock.sharesOwned > 0 && (
                          <div
                            className={`text-xs font-bold ${
                              longPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            ถือ Long {selectedStock.sharesOwned.toFixed(2)} · PnL:{' '}
                            {formatUsd(longPnl, true)} (฿{Math.round(longPnl * USD_TO_THB).toLocaleString('th-TH')})
                          </div>
                        )}
                        {shortQty > 0 && (
                          <div className={`text-xs font-bold ${shortPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            Short PnL: {formatUsd(shortPnl, true)} (฿{Math.round(shortPnl * USD_TO_THB).toLocaleString('th-TH')})
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Ownership, Monopoly Float & Executive Boardroom OTC Action Bar */}
              <div className="mb-3 p-3 rounded-lg bg-[#0b1019] border border-white/10 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="space-y-0.5 font-mono tabular-nums">
                  <div className="text-slate-200 font-semibold">
                    สถานะ: <span className="text-amber-300">{selectedOwnership.titleTh}</span> · ถือครอง{' '}
                    <span className="text-white font-bold">{selectedOwnership.ownedPct.toFixed(2)}%</span> / 100%
                  </div>
                  <div className="text-[11px] text-slate-400" data-testid="stock-shares-summary">
                    หุ้นทั้งหมด{' '}
                    <strong className="text-white" title={`${selectedOwnership.totalShares.toLocaleString('en-US')} หุ้น`}>
                      {formatCompactShares(selectedOwnership.totalShares)}
                    </strong>{' '}
                    <span className="text-slate-500">({selectedOwnership.totalShares.toLocaleString('en-US')})</span> ·
                    เหลือในตลาด{' '}
                    <strong className="text-sky-300">{formatCompactShares(selectedOwnership.publicFloat)}</strong> ·
                    Mkt Cap{' '}
                    <strong className="text-emerald-300">
                      {formatCompactUsd(selectedStock.price * selectedOwnership.totalShares)}
                    </strong>{' '}
                    · มูลค่าพื้นฐาน ${(selectedStock.fairValue ?? selectedStock.price).toFixed(2)} · Demand อั้น{' '}
                    {(selectedStock.pentUpDemand ?? 0).toFixed(0)}/100
                  </div>
                  {(selectedStock.lockedShares ?? 0) > 0 && (selectedStock.lockupUntilDay ?? 0) > state.day && (
                    <div className="text-[11px] text-amber-300 font-semibold" data-testid="stock-lockup-notice">
                      🔒 ติดสัญญา Lock-up OTC {formatCompactShares(selectedStock.lockedShares ?? 0)} หุ้น (ปลดล็อกวันที่ {selectedStock.lockupUntilDay})
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="stock-open-boardroom-btn"
                    onClick={() =>
                      setBoardroomTarget({
                        symbol: selectedStock.symbol,
                        kind: selectedOwnership.isCeo ? 'takeover_close' : 'otc_discount_buy',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    เข้าห้องประชุมเจรจาดีล OTC
                  </button>
                  {selectedOwnership.ownedPct >= 92 && (
                    <button
                      type="button"
                      data-testid="stock-scarcity-drip-1-btn"
                      onClick={() => handleSellStock(0, 1)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      ปล่อยขาย 1 หุ้นทดสอบราคา (1 ครั้ง/วัน)
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="stock-open-ceo-studio-btn"
                    onClick={() => setTab('ceo_empire')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {selectedOwnership.isCeo ? 'เข้าห้องบริหาร CEO' : 'ดูสิทธิ์ CEO / สโมสร'}
                  </button>
                </div>
              </div>

              {marketBannerTh && (
                <div
                  data-testid="market-impact-banner"
                  className="mb-3 px-3 py-2 rounded-lg bg-emerald-950/55 border border-emerald-500/40 text-xs text-emerald-200 font-medium flex items-center justify-between gap-2"
                >
                  <span>{marketBannerTh}</span>
                  <button
                    type="button"
                    onClick={() => setMarketBannerTh(null)}
                    className="text-slate-400 hover:text-white text-xs cursor-pointer"
                  >
                    ปิด
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                <div className="xl:col-span-8">
                  <CandlestickChart
                    ohlc={selectedStock.ohlc}
                    history={selectedStock.history}
                    timeframe={timeframe}
                    onSelectTimeframe={setTimeframe}
                    entryPrice={selectedStock.sharesOwned > 0 ? selectedStock.avgCost : undefined}
                  />
                </div>
                <div className="xl:col-span-4">
                  <OrderBookPanel price={selectedStock.price} symbol={selectedStock.symbol} />
                </div>
              </div>

              {/* Long / Short Trade Box */}
              <div className="mt-4 pt-3 border-t border-white/10 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStockMode('long')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        stockMode === 'long' ? 'bg-emerald-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                      }`}
                    >
                      ซื้อหุ้น (LONG)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockMode('short')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        stockMode === 'short' ? 'bg-rose-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                      }`}
                    >
                      ชอร์ตหุ้นแทงลง (SHORT)
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center bg-[#0b0f15] border border-white/20 rounded-lg px-2 py-1">
                      <span className="text-[11px] text-[#94a3b8] mr-1">$</span>
                      <input
                        type="number"
                        min={10}
                        max={Math.max(10, state.cash)}
                        value={stockUsd}
                        onChange={(e) => setStockUsd(Math.max(10, Math.floor(Number(e.target.value) || 0)))}
                        aria-label="จำนวนเงินเทรดหุ้น USD"
                        className="w-24 bg-transparent text-xs font-mono-num font-bold text-white focus:outline-none"
                      />
                    </div>
                    {[
                      { label: '10%', frac: 0.1 },
                      { label: '25%', frac: 0.25 },
                      { label: '50%', frac: 0.5 },
                      { label: 'MAX', frac: 1.0 },
                    ].map((pct) => (
                      <button
                        key={pct.label}
                        type="button"
                        onClick={() => setStockUsd(Math.max(10, Math.floor(state.cash * pct.frac)))}
                        className={`px-2 py-1 rounded text-[11px] font-mono-num font-bold cursor-pointer ${
                          pct.label === 'MAX'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                            : 'bg-[#182334] text-sky-300 border border-sky-400/25'
                        }`}
                      >
                        {pct.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] text-[#94a3b8] font-mono-num flex flex-wrap justify-between gap-2 bg-[#0a0e14] border border-white/10 rounded-lg px-2.5 py-1.5">
                  <span>
                    คำสั่ง: <strong className="text-white">{formatUsd(effectiveStockOrderUsd)}</strong> (≈ ฿{Math.round(effectiveStockOrderUsd * USD_TO_THB).toLocaleString('th-TH')})
                  </span>
                  <span>
                    Fill Est.: <strong className="text-sky-300">${fmtPrice(stockSlippageQuote.fillPrice)}</strong>{' '}
                    <span className={stockSlippageQuote.severity === 'extreme' || stockSlippageQuote.severity === 'high' ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                      (Impact {stockSlippageQuote.totalSlippagePct.toFixed(2)}% · คอมฯซื้อ {(STOCK_BROKERAGE_FEE_RATE * 100).toFixed(2)}% / ขาย {((STOCK_BROKERAGE_FEE_RATE + STOCK_SELL_LEVY_RATE) * 100).toFixed(2)}%)
                    </span>
                  </span>
                </div>
                {stockSlippageQuote.warningTh && (
                  <div className="text-[11px] bg-amber-950/60 border border-amber-400/40 text-amber-200 rounded-lg px-2.5 py-1.5 font-semibold">
                    ⚠️ {stockSlippageQuote.warningTh}
                  </div>
                )}

                {stockMode === 'long' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#94a3b8] font-bold">ซื้อด่วนจำนวนหุ้น (ไม่จำกัดรอบ):</span>
                      {[10, 100, 1000, 10000].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          data-testid={`stock-bulk-buy-${qty}`}
                          disabled={state.cash < Math.max(10, Math.round(qty * selectedStock.price))}
                          onClick={() => handleBuySharesBulk(qty)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-800/70 border border-emerald-500/40 disabled:opacity-35 text-[11px] font-mono font-bold text-emerald-200 cursor-pointer"
                        >
                          +{qty.toLocaleString('en-US')} หุ้น
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="stock-btn-buy-long"
                          onClick={() => handleBuyStock()}
                          disabled={state.cash < 10}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                        >
                          ซื้อ Long ({formatUsd(Math.min(stockUsd, state.cash))})
                        </button>
                        <button
                          type="button"
                          data-testid="stock-btn-all-in"
                          onClick={() => handleBuyStock(state.cash)}
                          disabled={state.cash < 10}
                          className="px-3.5 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-xs font-bold text-[#0b0f15] cursor-pointer"
                        >
                          ALL-IN ซื้อหมดหน้าตัก
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSellStock(0.5)}
                          disabled={selectedStock.sharesOwned <= 0}
                          className="px-3 py-2 rounded-lg bg-[#1d2635] hover:bg-[#273449] disabled:opacity-40 text-xs font-semibold cursor-pointer"
                        >
                          ขาย 50%
                        </button>
                        <button
                          type="button"
                          data-testid="stock-btn-sell-all-current"
                          onClick={() => handleSellStock(1)}
                          disabled={selectedStock.sharesOwned <= 0}
                          className="px-3 py-2 rounded-lg bg-rose-700/85 hover:bg-rose-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                        >
                          ขายหุ้นนี้ทั้งหมด (1-Tap)
                        </button>
                        <button
                          type="button"
                          data-testid="stock-btn-sell-all-portfolio"
                          onClick={handleSellAllStocksPortfolio}
                          disabled={!state.stocks.some((s) => s.sharesOwned > 0)}
                          className="px-3 py-2 rounded-lg bg-rose-950 border border-rose-500/55 hover:bg-rose-800 disabled:opacity-35 text-xs font-extrabold text-rose-200 cursor-pointer"
                        >
                          ขายล้างพอร์ตทุกตัว
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-950/20 border border-rose-500/25 rounded-lg p-2.5">
                    <div className="text-xs text-[#cbd5e1]">
                      วางหลักประกันชอร์ต <span className="font-mono-num font-bold">{selectedStock.symbol}</span> — หากหุ้นร่วง คุณได้กำไรทันที!
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenShortStock()}
                        disabled={state.cash < 50}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                      >
                        เปิด Short ({formatUsd(Math.min(stockUsd, state.cash))})
                      </button>
                      <button
                        type="button"
                        onClick={handleCloseShortStock}
                        disabled={shortQty <= 0}
                        className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                      >
                        ปิด Short ({formatUsd(shortPnl, true)})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 0DTE Options Desk */}
            <div className="bg-[#111722] border border-white/10 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-bold text-[#e6c767]">
                    สัญญาออปชัน 0DTE (หมดอายุวันนี้ 22:00 น.)
                  </h4>
                  <p className="text-xs text-[#94a3b8]">
                    เหลือเวลา {hoursLeft0Dte.toFixed(1)} ชม. · Gamma พุ่งแรงเมื่อทะลุ Strike
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setOptType('call')}
                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                      optType === 'call' ? 'bg-emerald-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                    }`}
                  >
                    CALL (ขึ้น)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOptType('put')}
                    className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${
                      optType === 'put' ? 'bg-rose-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                    }`}
                  >
                    PUT (ลง)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                {[
                  { off: -0.025, label: 'Strike -2.5%' },
                  { off: 0, label: 'ATM (ราคาปัจจุบัน)' },
                  { off: 0.025, label: 'Strike +2.5%' },
                ].map((st) => (
                  <button
                    key={st.off}
                    type="button"
                    onClick={() => setOptStrikeOffset(st.off)}
                    className={`p-2 rounded-lg border text-left cursor-pointer ${
                      optStrikeOffset === st.off
                        ? 'border-[#d4af37] bg-[#1a2433]'
                        : 'border-white/10 bg-[#0b0f15]'
                    }`}
                  >
                    <div className="text-[11px] text-[#94a3b8]">{st.label}</div>
                    <div className="font-mono-num text-sm font-bold">
                      ${(selectedStock.price * (1 + st.off)).toFixed(2)}
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#94a3b8]">สัญญา:</span>
                  {[2, 5, 10, 25, 50].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setOptContracts(c)}
                      className={`px-2 py-1 rounded font-mono-num cursor-pointer ${
                        optContracts === c ? 'bg-white/20 text-white font-bold' : 'bg-[#0b0f15] text-[#94a3b8]'
                      }`}
                    >
                      {c}x
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleBuy0Dte}
                  disabled={hoursLeft0Dte <= 0.1 || state.cash < previewOptTotalCost}
                  className="px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] text-xs font-bold cursor-pointer font-mono-num"
                >
                  เปิด 0DTE {optType.toUpperCase()} · {formatUsd(previewOptTotalCost)}
                </button>
              </div>

              {state.options.length > 0 && (
                <div className="mt-4 pt-3 border-t border-white/10 flex flex-col gap-2">
                  <div className="text-xs font-semibold text-[#cbd5e1]">สัญญา 0DTE ที่ถืออยู่ ({state.options.length})</div>
                  {state.options.map((o) => {
                    const entryCost = o.entryPremium * o.contracts * OPTION_CONTRACT_MULTIPLIER;
                    const curVal = o.currentPremium * o.contracts * OPTION_CONTRACT_MULTIPLIER;
                    const pnl = curVal - entryCost;
                    return (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#0b0f15] border border-white/10 rounded-lg px-3 py-2 text-xs"
                      >
                        <div>
                          <span className={`font-bold ${o.optionType === 'call' ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {o.symbol} {o.optionType.toUpperCase()} ${o.strike}
                          </span>
                          <span className="text-[#94a3b8] ml-2 font-mono-num">({o.contracts} สัญญา)</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-num">
                          <span className={pnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                            {formatUsd(curVal)} ({formatUsd(pnl, true)})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCloseOption(o.id)}
                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                          >
                            ปิดสัญญา
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CRYPTO PERPETUAL FUTURES (8 MAJORS · 1x-125x) */}
      {tab === 'perps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {perpCryptos.map((c) => {
                const active = c.symbol === selectedCrypto.symbol;
                const chg = ((c.price - c.prevPrice) / Math.max(0.0001, c.prevPrice)) * 100;
                return (
                  <button
                    key={c.symbol}
                    type="button"
                    onClick={() => setSelectedCryptoSym(c.symbol)}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                      active ? 'bg-[#1a2433] border-[#d4af37]' : 'bg-[#111722] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-bold text-xs">{c.symbol}-PERP</span>
                      <span className={`text-[10px] font-mono-num ${chg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {chg >= 0 ? '+' : ''}
                        {chg.toFixed(1)}%
                      </span>
                    </div>
                    <div className="font-mono-num text-sm font-bold mt-0.5">
                      ${fmtPrice(c.price)}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPerpSide('long')}
                  className={`py-2.5 rounded-lg text-sm font-bold cursor-pointer ${
                    perpSide === 'long' ? 'bg-emerald-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                  }`}
                >
                  LONG (แทงขึ้น)
                </button>
                <button
                  type="button"
                  onClick={() => setPerpSide('short')}
                  className={`py-2.5 rounded-lg text-sm font-bold cursor-pointer ${
                    perpSide === 'short' ? 'bg-rose-600 text-white' : 'bg-[#0b0f15] text-[#94a3b8]'
                  }`}
                >
                  SHORT (แทงลง)
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#94a3b8]">ตัวคูณเลเวอเรจ (Binance Tiered Risk Bracket)</span>
                  <span className={`font-mono-num font-bold ${leverage >= 75 ? 'text-rose-400' : 'text-[#e6c767]'}`}>
                    {leverage}x · {tieredLiqPreview.bracket.labelTh}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                  {ALLOWED_PERP_LEVERAGES.map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      data-testid={`btn-leverage-${lv}`}
                      onClick={() => setLeverage(lv)}
                      className={`py-1.5 rounded text-[10px] font-mono-num font-bold cursor-pointer ${
                        leverage === lv
                          ? lv >= 75
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#d4af37] text-[#0b0f15]'
                          : 'bg-[#0b0f15] text-[#cbd5e1] border border-white/10'
                      }`}
                    >
                      {lv}x
                    </button>
                  ))}
                </div>
                <div className="mt-1 text-[10px] text-[#94a3b8] font-mono-num flex justify-between">
                  <span>Max Notional ที่ {leverage}x: <strong className="text-sky-300">{Number.isFinite(maxNotionalForSelectedLev) ? formatCompactUsd(maxNotionalForSelectedLev) : 'ไม่จำกัด'}</strong></span>
                  <span>MMR: <strong className="text-amber-300">{(tieredLiqPreview.mmr * 100).toFixed(2)}%</strong></span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#94a3b8]">
                    เงินประกัน (Margin สูงสุดที่ {leverage}x: {Number.isFinite(maxMarginForSelectedLev) ? formatUsd(maxMarginForSelectedLev) : 'ไม่จำกัด'})
                  </span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    {formatUsd(effectivePerpMargin)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <div className="flex items-center bg-[#0b0f15] border border-white/20 rounded-lg px-2 py-1 flex-1 min-w-[120px]">
                    <span className="text-xs text-[#94a3b8] mr-1">$</span>
                    <input
                      type="number"
                      min={50}
                      max={Math.max(50, Math.min(state.cash, maxMarginForSelectedLev))}
                      value={marginUsd}
                      onChange={(e) => setMarginUsd(Math.max(50, Math.floor(Number(e.target.value) || 0)))}
                      aria-label="จำนวน Margin USD"
                      className="w-full bg-transparent text-xs font-mono-num font-bold text-white focus:outline-none"
                    />
                  </div>
                  {[
                    { label: '10%', frac: 0.1 },
                    { label: '25%', frac: 0.25 },
                    { label: '50%', frac: 0.5 },
                    { label: 'MAX', frac: 1.0 },
                  ].map((pct) => (
                    <button
                      key={pct.label}
                      type="button"
                      onClick={() =>
                        setMarginUsd(
                          Math.max(
                            50,
                            Math.floor(Math.min(state.cash, maxMarginForSelectedLev) * pct.frac)
                          )
                        )
                      }
                      className={`px-2 py-1.5 rounded text-[11px] font-mono-num font-bold cursor-pointer ${
                        pct.label === 'MAX'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          : 'bg-[#0b0f15] text-sky-300 border border-white/15'
                      }`}
                    >
                      {pct.label}
                    </button>
                  ))}
                </div>
                {marginUsd > maxMarginForSelectedLev && (
                  <div className="text-[10px] text-amber-300 font-semibold">
                    ⚠️ เกินวงเงิน Tier ของ {leverage}x — ระบบจำกัด Margin สูงสุดที่ {formatUsd(maxMarginForSelectedLev)} (ลด Leverage เพื่อเปิดไม้ใหญ่ขึ้น)
                  </div>
                )}
              </div>

              <div className="bg-[#0a0e14] border border-white/10 rounded-lg p-3 text-xs space-y-1.5 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">ขนาดสถานะ (Notional)</span>
                  <span>{formatUsd(effectivePerpNotional)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Mark / Est. Fill (Slippage)</span>
                  <span>
                    ${fmtPrice(selectedCrypto.price)} → <strong className="text-sky-300">${fmtPrice(perpSlippageQuote.fillPrice)}</strong> ({perpSlippageQuote.totalSlippagePct.toFixed(2)}%)
                  </span>
                </div>
                <div className="flex justify-between text-rose-400 font-bold">
                  <span>ราคาล้างพอร์ต (Tiered Liq.)</span>
                  <span>${fmtPrice(tieredLiqPreview.liqPrice)}</span>
                </div>
                <div className="flex justify-between text-[#94a3b8]">
                  <span>Mkt Cap / 24h Vol · Funding 8h</span>
                  <span>{formatCompactUsd(selectedCryptoProfile.marketCapUsd)} / {formatCompactUsd(selectedCryptoProfile.advUsd)} · 0.03%</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenPerp()}
                disabled={state.cash < 50}
                className={`w-full py-2.5 rounded-lg font-bold text-sm text-white cursor-pointer disabled:opacity-40 ${
                  perpSide === 'long' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                เปิดสถานะ {selectedCrypto.symbol} {perpSide.toUpperCase()} {leverage}x ({formatUsd(effectivePerpMargin)})
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="bg-[#111722] border border-white/10 rounded-xl p-4">
              <div className="flex justify-between items-baseline mb-2">
                <h3 className="font-bold text-base">{selectedCrypto.nameTh}</h3>
                <span className="font-mono-num text-xl font-bold">
                  ${fmtPrice(selectedCrypto.price)}
                </span>
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                <div className="xl:col-span-8">
                  <CandlestickChart ohlc={selectedCrypto.ohlc} history={selectedCrypto.history} height={185} />
                </div>
                <div className="xl:col-span-4">
                  <OrderBookPanel price={selectedCrypto.price} symbol={selectedCrypto.symbol} />
                </div>
              </div>
            </div>

            <div className="bg-[#111722] border border-white/10 rounded-xl p-4">
              <h4 className="text-sm font-bold mb-3">
                สถานะ Perpetual ที่เปิดอยู่ ({state.perps.length})
              </h4>
              {state.perps.length === 0 ? (
                <p className="text-xs text-[#94a3b8]">
                  ยังไม่มีสถานะฟิวเจอร์ส — ระวัง! เลเวอเรจ 50x–125x ราคาสวนเพียง ~0.8% จะล้างพอร์ตทันที
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {state.perps.map((p) => {
                    const asset = state.cryptos.find((c) => c.symbol === p.symbol);
                    const mark = asset?.price ?? p.entryPrice;
                    const pnl = calculatePerpUnrealizedPnl(p, mark);
                    const roe = (pnl / Math.max(1, p.margin)) * 100;
                    return (
                      <div
                        key={p.id}
                        className="bg-[#0b0f15] border border-white/10 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 font-mono-num">
                            <span className={`font-bold ${p.side === 'long' ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {p.symbol} {p.side.toUpperCase()} {p.leverage}x
                            </span>
                            <span className="text-[#94a3b8]">ทุน {formatUsd(p.margin)}</span>
                          </div>
                          <div className="text-[11px] text-[#94a3b8] font-mono-num">
                            เข้า ${fmtPrice(p.entryPrice)} · ล้างพอร์ต{' '}
                            <span className="text-rose-400 font-semibold">${fmtPrice(p.liqPrice)}</span> ·
                            Funding {formatUsd(p.fundingPaid)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono-num">
                          <div className="text-right">
                            <div className={`font-bold text-sm ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatUsd(pnl, true)}
                            </div>
                            <div className={`text-[11px] ${roe >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              ROE {roe >= 0 ? '+' : ''}
                              {roe.toFixed(1)}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleClosePerp(p.id)}
                            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                          >
                            ปิดสถานะ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MEMECOIN CASINO (6 MEMECOINS WITH CANDLESTICKS) */}
      {tab === 'meme' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {memeCryptos.map((m) => {
            const heldValue = m.spotOwned * m.price;
            return (
              <div key={m.symbol} className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base">{m.nameTh}</h3>
                    <p className="text-xs text-[#94a3b8]">
                      {m.rugged
                        ? 'เหรียญนี้โดน Rugpull ไปแล้ว สภาพคล่องเป็นศูนย์'
                        : 'ความผันผวนสุดขีด ลุ้นเด้งแรง 5x หรือโดนทีมพัฒนาเทขาย -95%'}
                    </p>
                  </div>
                  <div className="font-mono-num text-right">
                    <div className="font-bold text-base">${fmtPrice(m.price)}</div>
                    {m.rugged && <div className="text-[11px] font-bold text-rose-400">RUGPULLED</div>}
                  </div>
                </div>

                <CandlestickChart ohlc={m.ohlc} history={m.history} height={135} />

                <div className="flex items-center justify-between text-xs font-mono-num bg-[#0b0f15] rounded-lg px-3 py-2 border border-white/10">
                  <span className="text-[#94a3b8]">มูลค่าที่ถือครอง</span>
                  <span className="font-bold text-[#e6c767]">{formatUsd(heldValue)}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {[500, 1000, 3000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setMemeUsd(amt)}
                        className={`px-2 py-1 rounded text-xs font-mono-num cursor-pointer ${
                          memeUsd === amt ? 'bg-white/15 text-white font-bold' : 'bg-[#0b0f15] text-[#94a3b8]'
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleBuyMeme(m.symbol, state.cash)}
                      disabled={m.rugged || state.cash < 20}
                      className="px-2 py-1 rounded text-xs font-mono-num font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40 cursor-pointer disabled:opacity-40"
                    >
                      ALL-IN
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBuyMeme(m.symbol)}
                      disabled={m.rugged || state.cash < 20}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                    >
                      ซื้อ {formatUsd(Math.min(memeUsd, state.cash))}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSellMeme(m.symbol)}
                      disabled={m.spotOwned <= 0}
                      className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                    >
                      ขายทิ้งทั้งหมด
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: CEO COMMAND & FOOTBALL CLUB / CAR / REAL ESTATE STUDIO */}
      {tab === 'ceo_empire' && (
        <CeoEmpireStudio
          stocks={state.stocks}
          playerCashUsd={state.cash}
          currentDay={state.day}
          selectedSymbol={selectedStock.symbol}
          onUpdateStockAndCash={handleUpdateStockAndCash}
          onOpenBoardroom={(sym, kind) => setBoardroomTarget({ symbol: sym, kind })}
          onNavigateToTrade={(sym) => {
            setSelectedStockSym(sym);
            setTab('stocks');
          }}
          onClaimDesignedCar={onClaimDesignedCar}
        />
      )}

      {/* TAB 4: BONDS, MUTUAL FUNDS, RENTALS & WHAT-IF TIMELINE */}
      {tab === 'fixed_income' && (
        <FixedIncomePanel state={state} onUpdateState={onUpdateState} />
      )}

      {/* REALISTIC EXECUTIVE BOARDROOM OTC M&A MODAL */}
      {boardroomTarget && (() => {
        const targetStock =
          state.stocks.find((s) => s.symbol === boardroomTarget.symbol) ?? selectedStock;
        return (
          <BoardroomDealModal
            stock={targetStock}
            playerCashUsd={state.cash}
            currentDay={state.day}
            initialDealKind={boardroomTarget.kind}
            onClose={() => setBoardroomTarget(null)}
            onDealSettled={(updatedStock, cashDeltaUsd, summaryTh) => {
              handleUpdateStockAndCash(updatedStock, cashDeltaUsd, summaryTh);
            }}
          />
        );
      })()}
    </div>
  );
};
