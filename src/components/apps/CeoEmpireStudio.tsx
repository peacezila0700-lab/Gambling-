import React, { useMemo, useState } from 'react';
import {
  CarDesignInput,
  CorporateFinanceAction,
  executeCorporateFinanceAction,
  FOOTBALL_TRANSFER_MARKET,
  FootballTransferTarget,
  getOwnershipProfile,
  launchCustomCarModel,
  launchRealEstateProject,
  launchSectorFlagshipProduct,
  RealEstateProjectInput,
  signFootballTransfer,
  simulateFootballMatchday,
  upgradeFootballStadium,
} from '../../sim/corporateEmpireEngine';
import { executeMarketImpactSell } from '../../sim/marketEngine';
import { CompanyProductRecord, StockAsset } from '../../sim/types';
import { USD_TO_THB } from '../../systems/phase4Finance';

interface CeoEmpireStudioProps {
  stocks: StockAsset[];
  playerCashUsd: number;
  currentDay: number;
  selectedSymbol?: string;
  onUpdateStockAndCash: (updatedStock: StockAsset, cashDeltaUsd: number, summaryTh: string) => void;
  onOpenBoardroom: (symbol: string, kind: 'otc_discount_buy' | 'takeover_close' | 'block_exit_sell') => void;
  onNavigateToTrade: (symbol: string) => void;
  onClaimDesignedCar?: (product: CompanyProductRecord, brandSymbol: string) => void;
}

export const CeoEmpireStudio: React.FC<CeoEmpireStudioProps> = ({
  stocks,
  playerCashUsd,
  currentDay,
  selectedSymbol,
  onUpdateStockAndCash,
  onOpenBoardroom,
  onNavigateToTrade,
  onClaimDesignedCar,
}) => {
  const controlledStocks = useMemo(
    () => stocks.filter((s) => getOwnershipProfile(s).isCeo),
    [stocks]
  );

  const [activeSym, setActiveSym] = useState<string>(
    selectedSymbol && stocks.some((s) => s.symbol === selectedSymbol)
      ? selectedSymbol
      : controlledStocks[0]?.symbol ?? 'SIAMFC'
  );
  const [targetFilter, setTargetFilter] = useState<'all' | 'football' | 'auto' | 'realestate'>('all');
  const [feedbackTh, setFeedbackTh] = useState<string | null>(null);

  // Car Design Studio Form
  const [carName, setCarName] = useState('Siam Apex GT-R');
  const [carBody, setCarBody] = useState<CarDesignInput['bodyStyle']>('supercar');
  const [carFuel, setCarFuel] = useState<CarDesignInput['fuelType']>('hybrid');
  const [carDrive, setCarDrive] = useState<CarDesignInput['drivetrain']>('awd');
  const [carHp, setCarHp] = useState(980);
  const [carWeight, setCarWeight] = useState(1450);
  const [carDownforce, setCarDownforce] = useState(86);
  const [carColor, setCarColor] = useState('#dc2626');
  const [carPriceThb, setCarPriceThb] = useState(29500000);

  // Real Estate Studio Form
  const [reName, setReName] = useState('Siam Chao Phraya Sky Residence');
  const [reType, setReType] = useState<RealEstateProjectInput['propertyType']>('condo');
  const [reDistrict, setReDistrict] = useState('สาทร–ริมเจ้าพระยา');
  const [reUnits, setReUnits] = useState(60);
  const [reGrade, setReGrade] = useState<1 | 2 | 3>(3);
  const [reUnitPriceThb, setReUnitPriceThb] = useState(14500000);

  // General Tech / SET Product Studio Form
  const [genProdName, setGenProdName] = useState('Siam Quantum AI Series X');
  const [genTier, setGenTier] = useState<'standard' | 'flagship' | 'moonshot'>('flagship');

  const stock = stocks.find((s) => s.symbol === activeSym) ?? stocks[0];
  const ownership = getOwnershipProfile(stock);

  const notify = (msg: string) => setFeedbackTh(msg);

  const handleFinanceAction = (action: CorporateFinanceAction) => {
    const res = executeCorporateFinanceAction(stock, action);
    if (res.cashDeltaUsd < 0 && playerCashUsd < Math.abs(res.cashDeltaUsd)) {
      notify(`เงินสดไม่พอ (ต้องการ $${Math.abs(res.cashDeltaUsd).toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, res.cashDeltaUsd, res.summaryTh);
    notify(res.summaryTh);
  };

  const handleScarcityDripSell = (qty: number) => {
    const res = executeMarketImpactSell(stock, qty);
    if (res.sharesSold <= 0) return;
    const msg = res.triggeredScarcitySpike
      ? `ปล่อยขาย ${res.sharesSold} หุ้นแบบผูกขาด (Scarcity Release) ดันราคา ${stock.symbol} พุ่ง +${res.priceChangePct}% แตะ $${res.updatedStock.price.toFixed(2)}!`
      : `ขาย ${res.sharesSold.toLocaleString('en-US')} หุ้น รับเงิน +$${Math.round(res.proceedsUsd).toLocaleString('en-US')}`;
    onUpdateStockAndCash(res.updatedStock, res.proceedsUsd, msg);
    notify(msg);
  };

  const handleLaunchCar = () => {
    const res = launchCustomCarModel(
      stock,
      {
        modelNameTh: carName,
        bodyStyle: carBody,
        fuelType: carFuel,
        drivetrain: carDrive,
        horsepower: carHp,
        weightKg: carWeight,
        downforce: carDownforce,
        colorHex: carColor,
        retailPriceThb: carPriceThb,
      },
      currentDay
    );
    if (playerCashUsd < res.devCostUsd) {
      notify(`งบพัฒนาไม่พอ (ต้องการ $${res.devCostUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.devCostUsd, res.summaryTh);
    notify(res.summaryTh);
  };

  const handleLaunchRealEstate = () => {
    const res = launchRealEstateProject(
      stock,
      {
        projectNameTh: reName,
        propertyType: reType,
        districtTh: reDistrict,
        units: reUnits,
        luxuryGrade: reGrade,
        unitPriceThb: reUnitPriceThb,
      },
      currentDay
    );
    onUpdateStockAndCash(res.updatedStock, Math.round(res.presaleProfitUsd * 0.25), res.summaryTh);
    notify(res.summaryTh);
  };

  const handleLaunchGeneralProduct = () => {
    const res = launchSectorFlagshipProduct(stock, genProdName, genTier, currentDay);
    if (playerCashUsd < res.costUsd) {
      notify(`งบลงทุนโปรดักส์ไม่พอ (ต้องการ $${res.costUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.costUsd, res.summaryTh);
    notify(res.summaryTh);
  };

  const handleSignPlayer = (target: FootballTransferTarget) => {
    if (playerCashUsd < target.feeUsd) {
      notify(`งบซื้อนักเตะไม่พอ (ต้องการ $${target.feeUsd.toLocaleString('en-US')})`);
      return;
    }
    const res = signFootballTransfer(stock, target, currentDay);
    onUpdateStockAndCash(res.updatedStock, -target.feeUsd, res.summaryTh);
    notify(res.summaryTh);
  };

  const handleUpgradeStadium = () => {
    const res = upgradeFootballStadium(stock);
    if (playerCashUsd < res.costUsd) {
      notify(`งบขยายสนามไม่พอ (ต้องการ $${res.costUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.costUsd, res.summaryTh);
    notify(res.summaryTh);
  };

  const handlePlayMatchday = () => {
    const res = simulateFootballMatchday(stock);
    const ownerCutUsd = Math.round(res.matchRevenueUsd * (ownership.ownedPct / 100) * 0.35);
    onUpdateStockAndCash(res.updatedStock, ownerCutUsd, res.summaryTh);
    notify(`${res.summaryTh} (ส่วนแบ่งเจ้าของเข้ากระเป๋า +$${ownerCutUsd.toLocaleString('en-US')})`);
  };

  const billionaireTargets = useMemo(() => {
    const order: Record<string, number> = { football: 0, auto: 1, realestate: 2 };
    return stocks
      .filter((s) => {
        if (targetFilter !== 'all') return s.sector === targetFilter;
        return (
          s.sector === 'football' ||
          s.sector === 'auto' ||
          s.sector === 'realestate' ||
          s.sharesOwned > 0
        );
      })
      .sort((a, b) => (order[a.sector] ?? 9) - (order[b.sector] ?? 9));
  }, [stocks, targetFilter]);

  return (
    <div data-testid="ceo-empire-studio" className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-slate-100">
      {/* Left Sidebar: Controlled Companies & Acquirable Targets */}
      <aside className="lg:col-span-4 space-y-3">
        <div className="p-3.5 rounded-xl bg-[#111722] border border-white/10">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-white">บริษัทและสโมสรในเครือของคุณ</h3>
            <span className="text-xs font-mono tabular-nums text-amber-300">{controlledStocks.length} แห่ง</span>
          </div>
          {controlledStocks.length === 0 ? (
            <p className="text-xs text-slate-400 leading-relaxed">
              คุณยังไม่ได้ถือหุ้นบริษัทใดถึง 51% — เลือกเป้าหมายด้านล่างเพื่อเปิดห้องดีล OTC ปิดยอดเทกโอเวอร์ หรือไล่ซื้อหุ้นในกระดาน
            </p>
          ) : (
            <div className="space-y-1.5">
              {controlledStocks.map((s) => {
                const prof = getOwnershipProfile(s);
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    onClick={() => setActiveSym(s.symbol)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                      s.symbol === stock.symbol
                        ? 'bg-slate-800 border-amber-400'
                        : 'bg-[#0b0f17] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="font-bold text-white">{s.symbol}</span>
                      <span className={prof.isMonopoly ? 'text-amber-300 font-bold' : 'text-emerald-400 font-semibold'}>
                        {prof.ownedPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{s.nameTh}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-[#111722] border border-white/10">
          <h3 className="text-xs font-bold text-white mb-2">เป้าหมายเทกโอเวอร์ (ฟุตบอล · รถยนต์ · อสังหาฯ)</h3>
          <div className="flex flex-wrap gap-1 mb-2.5">
            {[
              { id: 'all' as const, label: 'ทั้งหมด' },
              { id: 'football' as const, label: 'สโมสรฟุตบอล' },
              { id: 'auto' as const, label: 'ค่ายรถ' },
              { id: 'realestate' as const, label: 'อสังหาฯ' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTargetFilter(f.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  targetFilter === f.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#0b0f17] text-slate-400 border border-white/10 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
            {billionaireTargets.map((s) => {
              const prof = getOwnershipProfile(s);
              const cost51Usd = Math.round(prof.sharesTo51 * s.price);
              return (
                <button
                  key={s.symbol}
                  type="button"
                  onClick={() => setActiveSym(s.symbol)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                    s.symbol === stock.symbol
                      ? 'bg-slate-800 border-amber-400'
                      : 'bg-[#0b0f17] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-white">{s.symbol}</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      ${s.price.toFixed(2)} · ถือ {prof.ownedPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{s.nameTh}</div>
                  {!prof.isCeo && (
                    <div className="text-[10px] font-mono tabular-nums text-amber-300/90 mt-0.5">
                      อีก {prof.sharesTo51.toLocaleString('en-US')} หุ้นถึง 51% (≈ ฿
                      {Math.round(cost51Usd * USD_TO_THB).toLocaleString('th-TH')})
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Executive Workspace */}
      <section className="lg:col-span-8 space-y-4">
        {/* Header Card */}
        <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">
                {ownership.titleTh} · ประเภท {stock.sector.toUpperCase()} · {stock.privatized ? 'บริษัทนอกตลาด (Private)' : 'จดทะเบียนตลาดหุ้น'}
              </div>
              <h2 className="text-lg font-bold text-white mt-0.5">
                {stock.symbol} — {stock.nameTh}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="ceo-open-boardroom-btn"
                onClick={() => onOpenBoardroom(stock.symbol, ownership.isCeo ? 'takeover_close' : 'otc_discount_buy')}
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                เปิดห้องดีล OTC / ปิดยอด
              </button>
              <button
                type="button"
                onClick={() => onNavigateToTrade(stock.symbol)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                ซื้อขายบนกระดาน
              </button>
            </div>
          </div>

          {/* 4-column Tabular Financial KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10 font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-400">สัดส่วนถือหุ้นของคุณ</div>
              <div className="text-base font-bold text-white">{ownership.ownedPct.toFixed(2)}%</div>
              <div className="text-[11px] text-slate-400">
                เหลือในตลาด {ownership.publicFloat.toLocaleString('en-US')} หุ้น
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">ราคาตลาด / มูลค่าพื้นฐาน</div>
              <div className="text-base font-bold text-emerald-400">${stock.price.toFixed(2)}</div>
              <div className="text-[11px] text-slate-400">Fair ${(stock.fairValue ?? stock.price).toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">กำไรไตรมาสล่าสุด</div>
              <div className="text-base font-bold text-sky-300">
                ${Math.round(stock.quarterlyProfitUsd ?? 0).toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-slate-400">R&amp;D Lv.{stock.rdLevel ?? 1} · Mkt Lv.{stock.marketingLevel ?? 1}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">แรงซื้ออั้นสถาบัน (Demand)</div>
              <div className="text-base font-bold text-amber-300">{(stock.pentUpDemand ?? 0).toFixed(0)} / 100</div>
              <div className="text-[11px] text-slate-400">
                {ownership.isMonopoly ? 'ผูกขาด 100% · ราคานิ่ง' : 'เปิดซื้อขายปกติ'}
              </div>
            </div>
          </div>

          {feedbackTh && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/35 text-xs text-emerald-200 font-medium">
              {feedbackTh}
            </div>
          )}
        </div>

        {/* Locked State if Player Owns < 51% */}
        {!ownership.isCeo ? (
          <div className="p-6 rounded-xl bg-[#111722] border border-white/10 space-y-3">
            <h3 className="text-sm font-bold text-white">
              ต้องถือหุ้นอย่างน้อย 51% เพื่อยึดอำนาจบริหาร (ปัจจุบันถือ {ownership.ownedPct.toFixed(2)}%)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              คุณสามารถไล่เก็บหุ้นบนกระดาน (ราคาจะพุ่งตามแรงซื้อจริง) หรือกดเข้า{' '}
              <strong className="text-amber-300">ห้องประชุมเจรจาดีล OTC</strong> เพื่อต่อรองซื้อบิ๊กล็อตราคาถูกกว่ากระดานและปิดยอด 51% / 100% กับผู้ถือหุ้นเดิมได้โดยตรง
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenBoardroom(stock.symbol, 'otc_discount_buy')}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
              >
                เจรจาซื้อบิ๊กล็อตราคาถูก OTC
              </button>
              <button
                type="button"
                onClick={() => onOpenBoardroom(stock.symbol, 'takeover_close')}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                เจรจาปิดยอดเทกโอเวอร์ 51% ทันที
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Monopoly Scarcity Price-Discovery Panel (visible when >= 92% owned) */}
            {ownership.ownedPct >= 92 && (
              <div className="p-4 rounded-xl bg-[#111722] border border-amber-400/35 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-amber-300">
                      โหมดเจ้ามือผูกขาด (Cornered Float {ownership.ownedPct.toFixed(1)}%)
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      หุ้นในตลาดเกือบหมดแล้ว ราคาล็อกฐานนิ่งและสะสมแรงซื้ออั้น ({(stock.pentUpDemand ?? 0).toFixed(0)}/100) —
                      ปล่อยขายทีละ 1 หุ้นเพื่อให้สถาบันแย่งเคาะขวาทำราคาพุ่งต่อ!
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="monopoly-drip-1-btn"
                      onClick={() => handleScarcityDripSell(1)}
                      className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      ปล่อยขาย 1 หุ้น (ดันราคาพุ่ง)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScarcityDripSell(Math.max(1, Math.round(ownership.totalShares * 0.005)))}
                      className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      ปล่อยขาย 0.5% ล็อตเล็ก
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Core Corporate Finance Controls */}
            <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-3">
              <h3 className="text-xs font-bold text-slate-300">คำสั่งบริหารการเงินระดับ CEO</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <button
                  type="button"
                  data-testid="ceo-action-dividend"
                  onClick={() => handleFinanceAction('special_dividend')}
                  className="px-3 py-2.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/35 text-xs font-semibold text-emerald-200 cursor-pointer"
                >
                  จ่ายปันผลพิเศษเข้ากระเป๋า
                </button>
                <button
                  type="button"
                  data-testid="ceo-action-buyback"
                  onClick={() => handleFinanceAction('share_buyback')}
                  className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-white cursor-pointer"
                >
                  ซื้อหุ้นคืน (Buyback)
                </button>
                <button
                  type="button"
                  onClick={() => handleFinanceAction('upgrade_rd')}
                  className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-sky-200 cursor-pointer"
                >
                  อัปเกรด R&amp;D (Lv.{(stock.rdLevel ?? 1) + 1})
                </button>
                <button
                  type="button"
                  onClick={() => handleFinanceAction('marketing_blitz')}
                  className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-amber-200 cursor-pointer"
                >
                  อัดงบโฆษณาโลก
                </button>
                <button
                  type="button"
                  disabled={!ownership.isMonopoly}
                  onClick={() => handleFinanceAction('toggle_privatize')}
                  className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {stock.privatized ? 'นำกลับเข้า IPO' : 'ถอดออกจากตลาด (100%)'}
                </button>
              </div>
            </div>

            {/* SECTOR STUDIO 1: FOOTBALL CLUB CHAIRMAN */}
            {stock.sector === 'football' && stock.footballState && (
              <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      ห้องประธานสโมสรฟุตบอล — {stock.footballState.leagueTh}
                    </h3>
                    <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                      สนาม {stock.footballState.stadiumNameTh} ({stock.footballState.stadiumCapacity.toLocaleString('en-US')} ที่นั่ง) ·
                      เรตติ้งทีม OVR {stock.footballState.squadRating} · อันดับ #{stock.footballState.leaguePosition} · แชมป์ {stock.footballState.trophiesWon} สมัย
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="football-play-match-btn"
                      onClick={handlePlayMatchday}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      ลงแข่งแมตช์เดย์ (รับค่าตั๋ว &amp; โบนัส)
                    </button>
                    <button
                      type="button"
                      onClick={handleUpgradeStadium}
                      className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      ขยายสนาม +8,000 ที่นั่ง
                    </button>
                  </div>
                </div>

                {stock.footballState.lastMatchSummaryTh && (
                  <div className="text-xs text-slate-300 bg-[#0b0f17] border border-white/10 rounded-lg px-3 py-2 flex flex-wrap justify-between gap-2 font-mono tabular-nums">
                    <span>นัดล่าสุด: {stock.footballState.lastMatchSummaryTh}</span>
                    <span>
                      สถิติ ชนะ {stock.footballState.wins} / เสมอ {stock.footballState.draws} / แพ้ {stock.footballState.losses} · แฟนบอล {stock.footballState.fanbaseMillions}M
                    </span>
                  </div>
                )}

                <div>
                  <div className="text-xs font-semibold text-slate-300 mb-2">ตลาดซื้อขายนักเตะซูเปอร์สตาร์ &amp; กุนซือ</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {FOOTBALL_TRANSFER_MARKET.map((t) => (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-lg bg-[#0b0f17] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{t.nameTh}</div>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            OVR +{t.ratingBoost} · แฟนบอล +{t.fanbaseBoostM}M · ${t.feeUsd.toLocaleString('en-US')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSignPlayer(t)}
                          className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          เซ็นสัญญา
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SECTOR STUDIO 2: AUTOMAKER CAR DESIGN STUDIO */}
            {stock.sector === 'auto' && (
              <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-3">
                <h3 className="text-sm font-bold text-white">สตูดิโอออกแบบรถยนต์ (ผลิตขาย &amp; เสกขับจริงในเมือง 3D)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">ชื่อรุ่นรถ</label>
                    <input
                      type="text"
                      value={carName}
                      onChange={(e) => setCarName(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ตัวถัง</label>
                    <select
                      value={carBody}
                      onChange={(e) => setCarBody(e.target.value as CarDesignInput['bodyStyle'])}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    >
                      <option value="supercar">Supercar / Hypercar</option>
                      <option value="coupe">Sport Coupe</option>
                      <option value="ev_sedan">EV Performance Sedan</option>
                      <option value="sedan">Luxury Sedan</option>
                      <option value="suv">Luxury SUV</option>
                      <option value="pickup">Pickup Truck</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ขุมพลัง / ขับเคลื่อน</label>
                    <div className="flex gap-1.5">
                      <select
                        value={carFuel}
                        onChange={(e) => setCarFuel(e.target.value as CarDesignInput['fuelType'])}
                        className="flex-1 px-2 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                      >
                        <option value="gasoline">เบนซิน</option>
                        <option value="hybrid">Hybrid</option>
                        <option value="ev">EV ไฟฟ้า</option>
                      </select>
                      <select
                        value={carDrive}
                        onChange={(e) => setCarDrive(e.target.value as CarDesignInput['drivetrain'])}
                        className="w-20 px-2 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                      >
                        <option value="awd">AWD</option>
                        <option value="rwd">RWD</option>
                        <option value="fwd">FWD</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-mono tabular-nums">แรงม้า: {carHp} HP</label>
                    <input
                      type="range"
                      min={220}
                      max={1800}
                      step={20}
                      value={carHp}
                      onChange={(e) => setCarHp(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-mono tabular-nums">น้ำหนัก: {carWeight} kg</label>
                    <input
                      type="range"
                      min={1150}
                      max={2500}
                      step={25}
                      value={carWeight}
                      onChange={(e) => setCarWeight(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-mono tabular-nums">Downforce: {carDownforce}</label>
                    <input
                      type="range"
                      min={25}
                      max={100}
                      step={1}
                      value={carDownforce}
                      onChange={(e) => setCarDownforce(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ราคาขายปลีก (บาท)</label>
                    <input
                      type="number"
                      min={600000}
                      step={500000}
                      value={carPriceThb}
                      onChange={(e) => setCarPriceThb(Math.max(500000, Number(e.target.value) || 1000000))}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">สีตัวถังโรงงาน</label>
                    <input
                      type="color"
                      value={carColor}
                      onChange={(e) => setCarColor(e.target.value)}
                      className="h-9 w-full rounded-lg bg-[#0b0f17] border border-white/15 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      data-testid="ceo-launch-car-btn"
                      onClick={handleLaunchCar}
                      className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
                    >
                      เปิดตัวผลิตขายสู่ตลาด
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SECTOR STUDIO 3: REAL ESTATE DEVELOPER */}
            {stock.sector === 'realestate' && (
              <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-3">
                <h3 className="text-sm font-bold text-white">สตูดิโอพัฒนาโครงการอสังหาฯ (สร้างบ้าน / คอนโด / วิลล่าขาย)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">ชื่อโครงการ</label>
                    <input
                      type="text"
                      value={reName}
                      onChange={(e) => setReName(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ประเภทโครงการ</label>
                    <select
                      value={reType}
                      onChange={(e) => setReType(e.target.value as RealEstateProjectInput['propertyType'])}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    >
                      <option value="condo">คอนโดมิเนียมไฮไรส์</option>
                      <option value="house">หมู่บ้านเดี่ยวหรู</option>
                      <option value="townhome">ทาวน์โฮม 3 ชั้น</option>
                      <option value="villa">พูลวิลล่าริมหาด</option>
                      <option value="mansion">คฤหาสน์ Super Luxury</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ทำเล</label>
                    <input
                      type="text"
                      value={reDistrict}
                      onChange={(e) => setReDistrict(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">จำนวนยูนิต</label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={reUnits}
                      onChange={(e) => setReUnits(Math.max(1, Number(e.target.value) || 10))}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">ราคาต่อยูนิต (บาท)</label>
                    <input
                      type="number"
                      min={1500000}
                      step={500000}
                      value={reUnitPriceThb}
                      onChange={(e) => setReUnitPriceThb(Math.max(1000000, Number(e.target.value) || 5000000))}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white font-mono tabular-nums"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <select
                      value={reGrade}
                      onChange={(e) => setReGrade(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-24 px-2 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                    >
                      <option value={1}>เกรด 1★</option>
                      <option value={2}>เกรด 2★</option>
                      <option value={3}>เกรด 3★</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleLaunchRealEstate}
                      className="flex-1 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer whitespace-nowrap"
                    >
                      เปิดพรีเซลล์ขาย
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SECTOR STUDIO 4: TECH / CHIP / THAI SET / BIOTECH */}
            {stock.sector !== 'football' && stock.sector !== 'auto' && stock.sector !== 'realestate' && (
              <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-3">
                <h3 className="text-sm font-bold text-white">เปิดตัวโปรดักส์เรือธง / โครงการขยายธุรกิจ ({stock.symbol})</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    value={genProdName}
                    onChange={(e) => setGenProdName(e.target.value)}
                    placeholder="ชื่อโปรดักส์ เช่น ชิป AI รุ่นใหม่, ยา FDA, สินค้า 7-11..."
                    className="px-3 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                  />
                  <select
                    value={genTier}
                    onChange={(e) => setGenTier(e.target.value as 'standard' | 'flagship' | 'moonshot')}
                    className="px-3 py-2 rounded-lg bg-[#0b0f17] border border-white/15 text-white"
                  >
                    <option value="standard">Standard Release (ความเสี่ยงต่ำ)</option>
                    <option value="flagship">Flagship Breakthrough (กำไรสูง)</option>
                    <option value="moonshot">Moonshot R&amp;D (ลุ้นหุ้นพุ่ง +18%)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleLaunchGeneralProduct}
                    className="py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
                  >
                    อนุมัติงบ &amp; เปิดตัวโปรดักส์
                  </button>
                </div>
              </div>
            )}

            {/* Launched Product & Deal History */}
            {(stock.customProducts ?? []).length > 0 && (
              <div className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-2">
                <h3 className="text-xs font-bold text-slate-300">โปรดักส์และผลงานที่เปิดตัวภายใต้การนำของคุณ</h3>
                <div className="space-y-2">
                  {(stock.customProducts ?? []).map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">{p.nameTh}</div>
                        <div className="text-slate-400 font-mono tabular-nums mt-0.5">
                          {p.specSummaryTh} · รายได้ไตรมาส +${p.quarterlyRevenueUsd.toLocaleString('en-US')}
                        </div>
                      </div>
                      {p.carBlueprint && onClaimDesignedCar && (
                        <button
                          type="button"
                          onClick={() => {
                            onClaimDesignedCar(p, stock.symbol);
                            notify(`ส่งรถต้นแบบ "${p.nameTh}" เข้าโรงรถ 3D ของคุณเรียบร้อย!`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer whitespace-nowrap"
                        >
                          เบิกรถต้นแบบเข้าโรงรถ 3D ฟรี
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
