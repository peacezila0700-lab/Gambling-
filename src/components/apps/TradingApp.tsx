import React, { useMemo, useState } from 'react';
import {
  calculatePerpLiquidationPrice,
  calculatePerpUnrealizedPnl,
  OPTION_CONTRACT_MULTIPLIER,
  price0DteOption,
} from '../../sim/marketEngine';
import { formatUsd } from '../../sim/storage';
import { LifeSimState, OhlcCandle, OptionPosition, PerpPosition } from '../../sim/types';
import { soundEngine } from '../../game/sound';
import { USD_TO_THB } from '../../systems/phase4Finance';
import { FixedIncomePanel } from './FixedIncomePanel';

interface TradingAppProps {
  state: LifeSimState;
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
}

type TradeTab = 'stocks' | 'fixed_income' | 'perps' | 'meme';
type SectorFilter = 'all' | 'tech' | 'meme' | 'etf_gold' | 'thai';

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
  height?: number;
  entryPrice?: number;
}> = ({ ohlc, history, height = 190, entryPrice }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const candles = useMemo(
    () => (ohlc && ohlc.length >= 2 ? ohlc.slice(-30) : fallbackCandlesFromHistory(history).slice(-30)),
    [ohlc, history]
  );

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

  const activeCandle = hoverIdx !== null && candles[hoverIdx] ? candles[hoverIdx] : candles[candles.length - 1];

  return (
    <div className="bg-[#080c12] rounded-lg border border-white/10 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1.5 text-[10px] font-mono-num text-[#94a3b8]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>O <strong className="text-[#f5f0e6]">${fmtPrice(activeCandle.o)}</strong></span>
          <span>H <strong className="text-emerald-400">${fmtPrice(activeCandle.h)}</strong></span>
          <span>L <strong className="text-rose-400">${fmtPrice(activeCandle.l)}</strong></span>
          <span>C <strong className={activeCandle.c >= activeCandle.o ? 'text-emerald-400' : 'text-rose-400'}>${fmtPrice(activeCandle.c)}</strong></span>
          <span>Vol <strong className="text-sky-300">{activeCandle.v.toLocaleString('en-US')}</strong></span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#d4af37]">— MA(5)</span>
          <span>OHLC 30 แท่ง</span>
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

        {/* MA5 trendline */}
        <polyline
          fill="none"
          stroke="#d4af37"
          strokeWidth="1.6"
          strokeLinejoin="round"
          points={ma5Points}
          opacity="0.9"
        />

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
  const rows = useMemo(() => {
    const step = price >= 100 ? price * 0.0008 : price * 0.0018;
    const hash = symbol.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const asks = Array.from({ length: 5 }, (_, i) => {
      const p = price + step * (5 - i);
      const qty = Math.round(12 + (((hash * (i + 7) + Math.floor(price * 10)) % 95)));
      return { price: p, qty, depth: Math.min(100, 18 + (qty % 80)) };
    });
    const bids = Array.from({ length: 5 }, (_, i) => {
      const p = Math.max(0.00001, price - step * (i + 1));
      const qty = Math.round(14 + (((hash * (i + 11) + Math.floor(price * 13)) % 95)));
      return { price: p, qty, depth: Math.min(100, 18 + (qty % 80)) };
    });
    return { asks, bids };
  }, [price, symbol]);

  return (
    <div className="bg-[#0a0e14] border border-white/10 rounded-lg p-2.5 text-[11px] font-mono-num">
      <div className="flex items-center justify-between text-[10px] text-[#64748b] uppercase pb-1.5 border-b border-white/10">
        <span>Order Book ({symbol})</span>
        <span>ปริมาณ</span>
      </div>
      <div className="flex flex-col gap-0.5 mt-1.5">
        {rows.asks.map((r, i) => (
          <div key={`a_${i}`} className="relative flex justify-between px-1.5 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-rose-500/15"
              style={{ width: `${r.depth}%` }}
            />
            <span className="relative text-rose-400">${fmtPrice(r.price)}</span>
            <span className="relative text-[#cbd5e1]">{r.qty}</span>
          </div>
        ))}
      </div>
      <div className="my-1.5 py-1 text-center font-bold text-xs text-[#e6c767] bg-white/5 rounded">
        Mark ${fmtPrice(price)}
      </div>
      <div className="flex flex-col gap-0.5">
        {rows.bids.map((r, i) => (
          <div key={`b_${i}`} className="relative flex justify-between px-1.5 py-0.5 rounded overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-emerald-500/15"
              style={{ width: `${r.depth}%` }}
            />
            <span className="relative text-emerald-400">${fmtPrice(r.price)}</span>
            <span className="relative text-[#cbd5e1]">{r.qty}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

let tradeSeq = 1;

export const TradingApp: React.FC<TradingAppProps> = ({ state, onUpdateState }) => {
  const [tab, setTab] = useState<TradeTab>('stocks');
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStockSym, setSelectedStockSym] = useState<string>('NVDAX');
  const [stockUsd, setStockUsd] = useState<number>(2000);
  const [stockMode, setStockMode] = useState<'long' | 'short'>('long');

  // 0DTE Options controls
  const [optType, setOptType] = useState<'call' | 'put'>('call');
  const [optStrikeOffset, setOptStrikeOffset] = useState<number>(0);
  const [optContracts, setOptContracts] = useState<number>(5);

  // Crypto Perps controls
  const [selectedCryptoSym, setSelectedCryptoSym] = useState<string>('BTC');
  const [perpSide, setPerpSide] = useState<'long' | 'short'>('long');
  const [leverage, setLeverage] = useState<number>(25);
  const [marginUsd, setMarginUsd] = useState<number>(2000);

  // Meme spot controls
  const [memeUsd, setMemeUsd] = useState<number>(1000);

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.stocks.filter((s) => {
      if (sectorFilter === 'tech' && s.sector !== 'tech') return false;
      if (sectorFilter === 'meme' && s.sector !== 'volatile') return false;
      if (sectorFilter === 'thai' && s.sector !== 'thai') return false;
      if (sectorFilter === 'etf_gold' && s.sector !== 'etf' && s.sector !== 'gold') return false;
      if (q && !s.symbol.toLowerCase().includes(q) && !s.nameTh.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [state.stocks, sectorFilter, searchQuery]);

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

  const previewLiqPrice = calculatePerpLiquidationPrice(
    selectedCrypto.price,
    leverage,
    perpSide
  );

  const handleBuyStock = (overrideAmount?: number) => {
    const cost = Math.min(overrideAmount ?? stockUsd, state.cash);
    if (cost < 10) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < cost) return prev;
      const stocks = prev.stocks.map((s) => {
        if (s.symbol !== selectedStock.symbol) return s;
        const addedShares = cost / s.price;
        const nextShares = s.sharesOwned + addedShares;
        const avgCost =
          nextShares > 0 ? (s.sharesOwned * s.avgCost + cost) / nextShares : s.price;
        return {
          ...s,
          sharesOwned: Number(nextShares.toFixed(4)),
          avgCost: Number(avgCost.toFixed(2)),
        };
      });
      return { ...prev, cash: Math.round(prev.cash - cost), stocks };
    });
  };

  const handleSellStock = (fraction: number) => {
    if (selectedStock.sharesOwned <= 0) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      const target = prev.stocks.find((s) => s.symbol === selectedStock.symbol);
      if (!target || target.sharesOwned <= 0) return prev;
      const sellShares = target.sharesOwned * fraction;
      const proceeds = Math.round(sellShares * target.price);
      const remaining = Number(Math.max(0, target.sharesOwned - sellShares).toFixed(4));
      const stocks = prev.stocks.map((s) =>
        s.symbol === target.symbol
          ? { ...s, sharesOwned: remaining < 0.001 ? 0 : remaining }
          : s
      );
      return { ...prev, cash: prev.cash + proceeds, stocks };
    });
  };

  const handleOpenShortStock = (overrideAmount?: number) => {
    const collateral = Math.min(overrideAmount ?? stockUsd, state.cash);
    if (collateral < 50) return;
    soundEngine.playChip();
    onUpdateState((prev) => {
      if (prev.cash < collateral) return prev;
      const stocks = prev.stocks.map((s) => {
        if (s.symbol !== selectedStock.symbol) return s;
        const prevQty = s.shortShares ?? 0;
        const prevAvg = s.shortAvgCost ?? s.price;
        const addedShort = collateral / s.price;
        const nextQty = prevQty + addedShort;
        const nextAvg = nextQty > 0 ? (prevQty * prevAvg + collateral) / nextQty : s.price;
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
      const collateral = sQty * sAvg;
      const pnl = sQty * (sAvg - target.price);
      const payout = Math.max(0, Math.round(collateral + pnl));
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
    const margin = Math.min(overrideMargin ?? marginUsd, state.cash);
    if (margin < 50) return;
    soundEngine.playChip();
    tradeSeq += 1;
    const sizeUsd = margin * leverage;
    const liqPrice = calculatePerpLiquidationPrice(selectedCrypto.price, leverage, perpSide);
    const pos: PerpPosition = {
      id: `perp_${state.day}_${tradeSeq}`,
      symbol: selectedCrypto.symbol,
      side: perpSide,
      leverage,
      margin,
      entryPrice: selectedCrypto.price,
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
      const pnl = c ? calculatePerpUnrealizedPnl(pos, c.price) : 0;
      const payout = Math.max(0, Math.round(pos.margin + pnl));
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
        const qty = cost / c.price;
        const nextQty = c.spotOwned + qty;
        const avgCost = nextQty > 0 ? (c.spotOwned * c.avgCost + cost) / nextQty : c.price;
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
      const proceeds = Math.round(target.spotOwned * target.price);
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
            { id: 'stocks' as const, label: `ตลาดหุ้น (${state.stocks.length} ตัว · 0DTE · Short)` },
            { id: 'fixed_income' as const, label: 'พันธบัตร · กองทุน · อสังหาฯ' },
            { id: 'perps' as const, label: `Crypto Perps (${perpCryptos.length} เหรียญ · 1,000x)` },
            { id: 'meme' as const, label: `Memecoins (${memeCryptos.length} เหรียญ)` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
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
          {/* Left on desktop / Below chart on mobile: Filterable 24-Stock Market Rail */}
          <div className="order-2 lg:order-1 lg:col-span-4 flex flex-col gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อหุ้น เช่น NVDA, PTT, AOT, TSLA..."
              className="w-full px-3 py-2 rounded-lg bg-[#0b0f15] border border-white/15 text-xs text-white placeholder-[#64748b] focus:outline-none focus:border-[#d4af37]"
            />
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all' as const, label: `ทั้งหมด (${state.stocks.length})` },
                { id: 'tech' as const, label: 'US Tech/AI' },
                { id: 'thai' as const, label: 'หุ้นไทย SET' },
                { id: 'etf_gold' as const, label: 'ETF/ทอง' },
                { id: 'meme' as const, label: 'หุ้นซิ่ง' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSectorFilter(f.id)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    sectorFilter === f.id
                      ? 'bg-[#d4af37] text-[#0b0f15]'
                      : 'bg-[#111722] text-[#94a3b8] border border-white/10 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5 max-h-[280px] lg:max-h-[540px] overflow-y-auto pr-1">
              {filteredStocks.map((s) => {
                const chg = ((s.price - s.prevClose) / Math.max(0.01, s.prevClose)) * 100;
                const active = s.symbol === selectedStock.symbol;
                const hasPos = s.sharesOwned > 0 || (s.shortShares ?? 0) > 0;
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => setSelectedStockSym(s.symbol)}
                    className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1a2433] border-[#d4af37]'
                        : 'bg-[#111722] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num font-bold text-xs">{s.symbol}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#94a3b8] uppercase">
                          {s.sector}
                        </span>
                      </div>
                      <span className="font-mono-num font-bold text-xs">${fmtPrice(s.price)}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[11px]">
                      <span className="text-[#94a3b8] truncate pr-2">{s.nameTh}</span>
                      <span className={`font-mono-num font-semibold ${chg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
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
                  <h3 className="text-sm sm:text-base font-bold">
                    {selectedStock.symbol} — {selectedStock.nameTh}
                  </h3>
                  <p className="text-xs text-[#94a3b8]">
                    ความผันผวน {(selectedStock.volatility * 100).toFixed(2)}%/ชม. · โหมด{' '}
                    <span className="text-[#e6c767] font-semibold">{selectedStock.regime.toUpperCase()}</span>
                    {selectedStock.dividendYieldAnnual > 0
                      ? ` · ปันผล ${(selectedStock.dividendYieldAnnual * 100).toFixed(1)}%/ปี`
                      : ' · หุ้นเติบโต/เก็งกำไร'}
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

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                <div className="xl:col-span-8">
                  <CandlestickChart
                    ohlc={selectedStock.ohlc}
                    history={selectedStock.history}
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
                <div className="text-[11px] text-[#94a3b8] font-mono-num flex justify-between">
                  <span>มูลค่าคำสั่งซื้อที่ใส่: <strong className="text-white">{formatUsd(Math.min(stockUsd, state.cash))}</strong> (≈ ฿{Math.round(Math.min(stockUsd, state.cash) * USD_TO_THB).toLocaleString('th-TH')})</span>
                  <span>ใส่ยอดเท่าไหร่ก็ได้ตามงบที่มี</span>
                </div>

                {stockMode === 'long' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleBuyStock()}
                        disabled={state.cash < 10}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                      >
                        ซื้อ Long ({formatUsd(Math.min(stockUsd, state.cash))})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBuyStock(state.cash)}
                        disabled={state.cash < 10}
                        className="px-3.5 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-xs font-bold text-[#0b0f15] cursor-pointer"
                      >
                        ALL-IN ซื้อหมดหน้าตัก
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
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
                        onClick={() => handleSellStock(1)}
                        disabled={selectedStock.sharesOwned <= 0}
                        className="px-3 py-2 rounded-lg bg-rose-700/80 hover:bg-rose-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                      >
                        ขายทั้งหมด
                      </button>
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
                  <span className="text-[#94a3b8]">ตัวคูณเลเวอเรจ (สูงสุด 1,000x!)</span>
                  <span className={`font-mono-num font-bold ${leverage >= 100 ? 'text-rose-400' : 'text-[#e6c767]'}`}>
                    {leverage}x {leverage >= 500 ? '🔥 โคตรเสี่ยงแตก!' : ''}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-1">
                  {[2, 5, 10, 25, 50, 100, 250, 500, 1000].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      data-testid={`btn-leverage-${lv}`}
                      onClick={() => setLeverage(lv)}
                      className={`py-1.5 rounded text-[10px] font-mono-num font-bold cursor-pointer ${
                        leverage === lv
                          ? lv >= 500
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#d4af37] text-[#0b0f15]'
                          : 'bg-[#0b0f15] text-[#cbd5e1] border border-white/10'
                      }`}
                    >
                      {lv}x
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#94a3b8]">เงินประกัน (Margin • ใส่ได้ไม่จำกัด!)</span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    {formatUsd(marginUsd)} (฿{Math.round(marginUsd * USD_TO_THB).toLocaleString('th-TH')})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <div className="flex items-center bg-[#0b0f15] border border-white/20 rounded-lg px-2 py-1 flex-1 min-w-[120px]">
                    <span className="text-xs text-[#94a3b8] mr-1">$</span>
                    <input
                      type="number"
                      min={50}
                      max={Math.max(50, state.cash)}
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
                    { label: 'ALL-IN', frac: 1.0 },
                  ].map((pct) => (
                    <button
                      key={pct.label}
                      type="button"
                      onClick={() => setMarginUsd(Math.max(50, Math.floor(state.cash * pct.frac)))}
                      className={`px-2 py-1.5 rounded text-[11px] font-mono-num font-bold cursor-pointer ${
                        pct.label === 'ALL-IN'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          : 'bg-[#0b0f15] text-sky-300 border border-white/15'
                      }`}
                    >
                      {pct.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0a0e14] border border-white/10 rounded-lg p-3 text-xs space-y-1.5 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">ขนาดสถานะ (Notional)</span>
                  <span>{formatUsd(Math.min(marginUsd, state.cash) * leverage)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">ราคา Mark</span>
                  <span>${fmtPrice(selectedCrypto.price)}</span>
                </div>
                <div className="flex justify-between text-rose-400 font-bold">
                  <span>ราคาล้างพอร์ต (Liquidation)</span>
                  <span>${fmtPrice(previewLiqPrice)}</span>
                </div>
                <div className="flex justify-between text-[#94a3b8]">
                  <span>Funding Rate (ทุก 8 ชม.)</span>
                  <span>0.03% ของ Notional</span>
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
                เปิดสถานะ {selectedCrypto.symbol} {perpSide.toUpperCase()} {leverage}x ({formatUsd(Math.min(marginUsd, state.cash))})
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

      {/* TAB 4: BONDS, MUTUAL FUNDS, RENTALS & WHAT-IF TIMELINE */}
      {tab === 'fixed_income' && (
        <FixedIncomePanel state={state} onUpdateState={onUpdateState} />
      )}
    </div>
  );
};
