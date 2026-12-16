import React, { useEffect, useMemo, useState } from 'react';
import { GameState, LifeOrigin } from '../types/game';
import { FURNITURE_CATALOG, REAL_ESTATE_CATALOG } from '../data/realEstate';
import { OUTFIT_CATALOG, WATCH_CATALOG } from '../data/fashion';
import { CAREER_CATALOG } from '../data/careers';
import { THAI_ORIGINS } from '../data/origins';
import { BUSINESS_SINK_CATALOG, LUXURY_SINK_CATALOG } from '../data/luxurySinks';
import { getPhoneById, PHONE_CATALOG, SmartphoneModelDef } from '../data/phones';
import { CITY_LANDMARKS, CityLandmarkAction } from '../engine/cityCollisions';
import { computeNetWorthThb } from '../systems/economySystem';
import {
  computeDailyAccountingSummary,
  computeDailyBusinessRevenueThb,
  computeDailyUpkeepThb,
  computeLoanLimits,
  LiveActivityKind,
} from '../systems/lifeSimulation';
import {
  CUSTOM_SHOP_TYPES,
  DEFAULT_PC_RIG,
  LIBRARY_STUDY_TOPICS,
  PC_PART_CATALOG,
  PcPartKey,
  RENTABLE_LOCATIONS,
  computePcPowerScore,
  computePcVisualTier,
  computeShopDailyFinancials,
} from '../data/pcAndShops';
import { DATING_CANDIDATES, PET_CATALOG } from '../systems/socialSystem';
import type { Phase4Tab } from './Phase4HubModal';

export type PhoneAppTab =
  | 'home'
  | 'bank'
  | 'sasom'
  | 'careers'
  | 'pc_studio'
  | 'shops'
  | 'accounting'
  | 'library'
  | 'luxury'
  | 'estate'
  | 'social'
  | 'venues'
  | 'life';

type BankActionKind =
  | 'deposit'
  | 'withdraw'
  | 'borrow_bank'
  | 'repay_bank'
  | 'borrow_shark'
  | 'repay_shark';

interface SmartphoneOSProps {
  state: GameState;
  extraPortfolioThb?: number;
  initialTab?: PhoneAppTab;
  onClose: () => void;
  onOpenPhase4: (tab: Phase4Tab) => void;
  onBankTransfer: (action: BankActionKind, amount: number) => void;
  onOrderSasomOutfit: (outfitId: string) => void;
  onEquipOwnedOutfit: (outfitId: string) => void;
  onBuyWatch: (watchId: string, nameTh: string, priceThb: number, looksBonus: number) => void;
  onApplyCareer: (careerId: string) => void;
  onWorkShift: () => void;
  onBatchWork: (days: 7 | 30) => void;
  onBuyLuxuryAsset: (assetId: string) => void;
  onBuyBusiness: (businessId: string) => void;
  onRentOrBuyProperty: (propertyId: string, mode: 'rent' | 'buy' | 'move_in') => void;
  onBuyFurniture: (furnitureId: string) => void;
  onEnterHome: () => void;
  onSleepDay: () => void;
  onStartDating: (candidateId: string) => void;
  onGoOnDate: (tier: 'street' | 'rooftop' | 'yacht') => void;
  onProposeMarriage: (withPrenup: boolean) => void;
  onAdoptPet: (petId: string) => void;
  onResolveSms: (smsId: string, action: 'accept' | 'decline') => void;
  onBuyOrEquipPhone: (phoneId: string) => void;
  onTeleportToLandmark: (x: number, z: number, labelTh: string, action: CityLandmarkAction) => void;
  onUpgradePcPart: (partKey: PcPartKey) => void;
  onOpenPcDesktop?: () => void;
  onLaunchLiveActivity: (kind: LiveActivityKind) => void;
  onStudyLibrary: (topicId: string) => void;
  onOpenCustomShop: (locationId: string, shopTypeId: string, customNameTh: string) => void;
  onUpgradeCustomShop: (shopId: string, kind: 'decor' | 'equip' | 'marketing' | 'hire_staff' | 'fire_staff') => void;
  onSetShopPriceTier: (shopId: string, tier: 'budget' | 'balanced' | 'luxury') => void;
  onCloseCustomShop: (shopId: string) => void;
  onRetireManually: () => void;
  onResetOrigin: (origin: LifeOrigin) => void;
}

export const SmartphoneOS: React.FC<SmartphoneOSProps> = ({
  state,
  extraPortfolioThb = 0,
  initialTab = 'home',
  onClose,
  onOpenPhase4,
  onBankTransfer,
  onOrderSasomOutfit,
  onEquipOwnedOutfit,
  onBuyWatch,
  onApplyCareer,
  onWorkShift,
  onBatchWork,
  onBuyLuxuryAsset,
  onBuyBusiness,
  onRentOrBuyProperty,
  onBuyFurniture,
  onEnterHome,
  onSleepDay,
  onStartDating,
  onGoOnDate,
  onProposeMarriage,
  onAdoptPet,
  onResolveSms,
  onBuyOrEquipPhone,
  onTeleportToLandmark,
  onUpgradePcPart,
  onOpenPcDesktop,
  onLaunchLiveActivity,
  onStudyLibrary,
  onOpenCustomShop,
  onUpgradeCustomShop,
  onSetShopPriceTier,
  onCloseCustomShop,
  onRetireManually,
  onResetOrigin,
}) => {
  const [activeApp, setActiveApp] = useState<PhoneAppTab>(initialTab);
  useEffect(() => {
    setActiveApp(initialTab);
  }, [initialTab]);

  // Bank unified THB state
  const [bankAction, setBankAction] = useState<BankActionKind>('deposit');
  const [bankAmountStr, setBankAmountStr] = useState<string>('10000');

  // Custom Shops builder state
  const [shopTab, setShopTab] = useState<'my_shops' | 'open_new'>('my_shops');
  const [selectedLocId, setSelectedLocId] = useState<string>(RENTABLE_LOCATIONS[0].locationId);
  const [selectedShopTypeId, setSelectedShopTypeId] = useState<string>(CUSTOM_SHOP_TYPES[0].shopTypeId);
  const [customShopName, setCustomShopName] = useState<string>('');

  // SASOM sub-tabs
  const [sasomTab, setSasomTab] = useState<'shop' | 'orders' | 'closet' | 'watches'>('shop');

  // Careers category filter
  const careerCategories = useMemo(
    () => Array.from(new Set(CAREER_CATALOG.map((c) => c.categoryTh))),
    []
  );
  const [careerCat, setCareerCat] = useState<string>(careerCategories[0] ?? 'พาร์ทไทม์ & บริการ');

  // Luxury sub-tabs
  const [luxuryTab, setLuxuryTab] = useState<'sinks' | 'business'>('sinks');

  // Estate sub-tabs
  const [estateTab, setEstateTab] = useState<'houses' | 'furniture'>('houses');

  // Social sub-tabs
  const [socialTab, setSocialTab] = useState<'love' | 'sms' | 'pets' | 'phones'>('love');
  const [phoneTierFilter, setPhoneTierFilter] = useState<'all' | SmartphoneModelDef['tierTh']>('all');

  const activePhone = useMemo(() => getPhoneById(state.activePhoneId), [state.activePhoneId]);
  const netWorthThb = useMemo(() => computeNetWorthThb(state, extraPortfolioThb), [state, extraPortfolioThb]);
  const dailyUpkeepThb = useMemo(() => computeDailyUpkeepThb(state), [state]);
  const dailyBizRevThb = useMemo(() => computeDailyBusinessRevenueThb(state), [state]);
  const unreadSmsCount = useMemo(() => state.smsInbox.filter((m) => !m.resolved).length, [state.smsInbox]);
  const pendingOrders = useMemo(
    () => (state.pendingOrders ?? []).filter((o) => !o.delivered),
    [state.pendingOrders]
  );
  const ownedOutfitsSet = useMemo(() => new Set(state.ownedOutfits ?? ['casual_tee']), [state.ownedOutfits]);
  const ownedWatches = useMemo(() => new Set(state.watches), [state.watches]);
  const filteredPhones = useMemo(
    () => (phoneTierFilter === 'all' ? PHONE_CATALOG : PHONE_CATALOG.filter((p) => p.tierTh === phoneTierFilter)),
    [phoneTierFilter]
  );

  const loanLimits = useMemo(() => computeLoanLimits(state), [state]);
  const dailyAccounting = useMemo(() => computeDailyAccountingSummary(state), [state]);
  const pcRig = useMemo(() => ({ ...DEFAULT_PC_RIG, ...(state.pcRig ?? {}) }), [state.pcRig]);
  const pcPower = useMemo(() => computePcPowerScore(pcRig), [pcRig]);
  const pcVisualTier = useMemo(() => computePcVisualTier(pcRig), [pcRig]);

  // Max slider amount per bank action (strict anti-exploit limits)
  const maxBankActionAmount = useMemo(() => {
    if (bankAction === 'deposit') return Math.max(0, state.cashThb);
    if (bankAction === 'withdraw') return Math.max(0, state.bank.savingsThb);
    if (bankAction === 'borrow_bank') return loanLimits.bankAvailableThb;
    if (bankAction === 'repay_bank') return Math.max(0, Math.min(state.cashThb, state.bank.creditDebtThb));
    if (bankAction === 'borrow_shark') return loanLimits.sharkMaxBorrowPrincipalThb;
    return Math.max(0, Math.min(state.cashThb, state.bank.loanSharkDebtThb));
  }, [bankAction, state.cashThb, state.bank, loanLimits]);

  const parsedBankAmount = Math.max(0, Math.floor(Number(bankAmountStr) || 0));
  const bankSliderPct =
    maxBankActionAmount > 0 ? Math.min(100, Math.round((parsedBankAmount / maxBankActionAmount) * 100)) : 0;

  const setBankPercent = (pct: number) => {
    const val = Math.floor((maxBankActionAmount * pct) / 100);
    setBankAmountStr(String(val));
  };

  const totalDebtThb = state.bank.creditDebtThb + state.bank.loanSharkDebtThb;

  const detectCareerLiveKind = (): LiveActivityKind => {
    const id = state.career?.careerId ?? '';
    if (id.includes('chef')) return 'chef';
    if (id.includes('garage') || id.includes('mech')) return 'mechanic';
    if (id.includes('doctor')) return 'doctor';
    if (id.includes('stream') || id.includes('caster')) return 'stream';
    if (id.includes('vlog') || id.includes('content') || id.includes('influencer')) return 'vlog';
    return 'office';
  };

  const appTitles: Record<PhoneAppTab, string> = {
    home: `📱 ${activePhone.brand}`,
    bank: '🏦 ธนาคาร & เครดิตสกอร์',
    sasom: '🛍️ SASOM Authentic Online',
    careers: '💼 งาน & เข้ากะเห็นฉากจริง',
    pc_studio: '💻 สตูดิโอคอม 10 ชิ้น & สตรีม',
    shops: '🏪 เช่าพื้นที่เปิดร้านเอง',
    accounting: '📊 งบการเงิน & บัญชีรายวัน',
    library: '📚 ห้องสมุดเมือง & ติวสอบ',
    luxury: '💎 ประมูลหรู & ธุรกิจ',
    estate: '🏠 บ้าน 3D & เฟอร์นิเจอร์',
    social: '💕 คู่รัก · SMS · สัตว์เลี้ยง',
    venues: '📍 ร้านค้า & สถานที่ 3D ในเมือง',
    life: '🧬 9 ภูมิหลังไทย & จบชีวิตนี้',
  };

  return (
    <div
      data-testid="smartphone-os"
      className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-2.5 sm:p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        data-testid="phone-bezel-frame"
        className={`w-full max-w-md h-[90vh] bg-[#090d16] border-2 ${activePhone.frameBorderClass} rounded-3xl shadow-2xl flex flex-col overflow-hidden relative`}
      >
        {/* Status Bar */}
        <div className="h-7 bg-black/60 flex items-center justify-between px-4 text-[11px] font-mono-num text-white/80 shrink-0">
          <span>
            Day {state.day} · {String(state.hour).padStart(2, '0')}:{String(state.minute).padStart(2, '0')}
          </span>
          <span data-testid="phone-status-badge" className="text-[10px] font-bold text-amber-300 truncate max-w-[140px]">
            {activePhone.statusBadgeTh}
          </span>
          <span>5G · 98%</span>
        </div>

        {/* Clean Standalone App Top Header */}
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between bg-slate-900/80 gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeApp !== 'home' && (
              <button
                type="button"
                data-testid="phone-btn-back"
                onClick={() => setActiveApp('home')}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-extrabold active:scale-95 shrink-0 cursor-pointer"
              >
                ◀ ออกจากแอป
              </button>
            )}
            <span className="font-extrabold text-white text-sm truncate">{appTitles[activeApp]}</span>
          </div>
          <button
            type="button"
            data-testid="phone-btn-close"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white font-bold flex items-center justify-center text-xs active:scale-95 shadow-lg shrink-0 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Main Scrollable App Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {/* ===================== HOME LAUNCHER ===================== */}
          {activeApp === 'home' && (
            <div className="space-y-3.5">
              {/* Compact Financial & Upkeep Overview */}
              <div className="rounded-2xl bg-gradient-to-tr from-slate-900 via-[#10192e] to-indigo-950 border border-white/15 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-white/60">เงินสดติดตัว</div>
                    <div className="text-lg font-extrabold font-mono-num text-emerald-400">
                      ฿{state.cashThb.toLocaleString('th-TH')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-white/60">สินทรัพย์สุทธิ (Net Worth)</div>
                    <div className="text-xs font-extrabold text-cyan-300 font-mono-num">
                      ฿{netWorthThb.toLocaleString('th-TH')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] pt-2 border-t border-white/10 text-white/75 font-mono-num">
                  <span>ค่าครองชีพ/ดูแล: <strong className="text-rose-300">-฿{dailyUpkeepThb.toLocaleString('th-TH')}/วัน</strong></span>
                  <span>🧠 {state.stats.smarts}% · ✨ {state.stats.looks}%</span>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="phone-btn-enter-home"
                  onClick={onEnterHome}
                  className="py-2.5 px-3 rounded-2xl bg-emerald-600/20 border border-emerald-400/40 text-emerald-200 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <span>🏠</span>
                  <span>เข้าบ้าน 3D</span>
                </button>
                <button
                  type="button"
                  data-testid="phone-btn-sleep-day"
                  onClick={onSleepDay}
                  className="py-2.5 px-3 rounded-2xl bg-indigo-600/20 border border-indigo-400/40 text-indigo-200 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <span>🌙</span>
                  <span>นอนข้ามวัน</span>
                </button>
              </div>

              {/* Standalone Phone Apps Grid (1 App at a Time) */}
              <div className="text-[10px] font-bold text-white/50 uppercase tracking-wider px-1">
                แอปบนมือถือ (เปิดทีละแอป แยกชัดเจน)
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  data-testid="phone-app-bank"
                  onClick={() => setActiveApp('bank')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/35 hover:bg-emerald-900/40 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">🏦</span>
                  <span className="text-[11px] text-white font-bold">ธนาคาร</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-trading"
                  onClick={() => onOpenPhase4('trading')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-cyan-950/55 border border-cyan-500/35 hover:bg-cyan-900/45 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">📈</span>
                  <span className="text-[11px] text-cyan-200 font-bold">เทรด 1000x</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-sasom"
                  onClick={() => setActiveApp('sasom')}
                  className="relative flex flex-col items-center gap-1 p-3 rounded-2xl bg-fuchsia-950/50 border border-fuchsia-500/35 hover:bg-fuchsia-900/40 active:scale-95 cursor-pointer"
                >
                  {pendingOrders.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-amber-400 text-[#090d16] text-[9px] font-black">
                      {pendingOrders.length}
                    </span>
                  )}
                  <span className="text-2xl">🛍️</span>
                  <span className="text-[11px] text-white font-bold">SASOM</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-careers"
                  onClick={() => setActiveApp('careers')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-indigo-950/55 border border-indigo-500/35 hover:bg-indigo-900/45 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">💼</span>
                  <span className="text-[11px] text-white font-bold">งาน 30 วัน</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-luxury"
                  onClick={() => setActiveApp('luxury')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-amber-950/50 border border-amber-500/35 hover:bg-amber-900/40 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">💎</span>
                  <span className="text-[11px] text-amber-200 font-bold">ประมูล/ธุรกิจ</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-casino"
                  onClick={() => onOpenPhase4('casino')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-rose-950/50 border border-rose-500/35 hover:bg-rose-900/40 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">🎰</span>
                  <span className="text-[11px] text-rose-200 font-bold">คาสิโน/กาชา</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-pc-studio"
                  onClick={() => setActiveApp('pc_studio')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-violet-950/55 border border-violet-400/40 hover:bg-violet-900/45 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">💻</span>
                  <span className="text-[11px] text-violet-200 font-bold">คอม/สตรีม</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-shops"
                  onClick={() => setActiveApp('shops')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-teal-950/55 border border-teal-400/40 hover:bg-teal-900/45 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">🏪</span>
                  <span className="text-[11px] text-teal-200 font-bold">เปิดร้านเอง</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-accounting"
                  onClick={() => setActiveApp('accounting')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-amber-950/45 border border-amber-400/40 hover:bg-amber-900/35 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">📊</span>
                  <span className="text-[11px] text-amber-200 font-bold">บัญชีการเงิน</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-library"
                  onClick={() => setActiveApp('library')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-blue-950/55 border border-blue-400/35 hover:bg-blue-900/45 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">📚</span>
                  <span className="text-[11px] text-blue-200 font-bold">ห้องสมุด</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-estate"
                  onClick={() => setActiveApp('estate')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-sky-950/50 border border-sky-500/35 hover:bg-sky-900/40 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">🏠</span>
                  <span className="text-[11px] text-white font-bold">บ้าน 3D</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-social"
                  onClick={() => setActiveApp('social')}
                  className="relative flex flex-col items-center gap-1 p-3 rounded-2xl bg-pink-950/50 border border-pink-500/35 hover:bg-pink-900/40 active:scale-95 cursor-pointer"
                >
                  {unreadSmsCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                      {unreadSmsCount}
                    </span>
                  )}
                  <span className="text-2xl">💕</span>
                  <span className="text-[11px] text-white font-bold">รัก/SMS</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-life"
                  onClick={() => setActiveApp('life')}
                  className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-purple-950/50 border border-purple-500/35 hover:bg-purple-900/40 active:scale-95 cursor-pointer"
                >
                  <span className="text-2xl">🧬</span>
                  <span className="text-[11px] text-purple-200 font-bold">9 ภูมิหลัง</span>
                </button>
              </div>

              {/* Clean Bridge to Physical 3D City Storefronts */}
              <button
                type="button"
                data-testid="phone-app-venues"
                onClick={() => setActiveApp('venues')}
                className="w-full p-3 rounded-2xl bg-white/5 border border-cyan-400/30 hover:bg-cyan-500/10 flex items-center justify-between cursor-pointer active:scale-[0.99]"
              >
                <div className="text-left">
                  <div className="text-xs font-extrabold text-cyan-300">📍 นำทางไปหน้าร้าน 3D ในเมือง</div>
                  <div className="text-[10px] text-white/60">
                    อู่แต่งรถ · ปั๊มน้ำมัน · โรงพยาบาล · มหาลัย · โชว์รูมรถ · ตลาดโต้รุ่ง
                  </div>
                </div>
                <span className="text-white/70 font-bold text-sm">▶</span>
              </button>
            </div>
          )}

          {/* ===================== APP 1: UNIFIED THB BANKING ===================== */}
          {activeApp === 'bank' && (
            <div className="space-y-3.5">
              {/* 4 Crystal-Clear THB Buckets */}
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/30 p-2.5">
                  <div className="text-[10px] text-emerald-300/80">1. เงินสดติดตัว</div>
                  <div className="text-sm font-extrabold text-emerald-300">฿{state.cashThb.toLocaleString('th-TH')}</div>
                </div>
                <div className="rounded-2xl bg-sky-950/40 border border-sky-500/30 p-2.5">
                  <div className="text-[10px] text-sky-300/80">2. เงินฝากธนาคาร</div>
                  <div className="text-sm font-extrabold text-sky-300">฿{state.bank.savingsThb.toLocaleString('th-TH')}</div>
                </div>
                <div className="rounded-2xl bg-indigo-950/40 border border-indigo-500/30 p-2.5">
                  <div className="text-[10px] text-indigo-300/80">3. พอร์ตหุ้น/คริปโต</div>
                  <div className="text-sm font-extrabold text-indigo-300">฿{extraPortfolioThb.toLocaleString('th-TH')}</div>
                </div>
                <div className="rounded-2xl bg-rose-950/40 border border-rose-500/30 p-2.5">
                  <div className="text-[10px] text-rose-300/80">4. หนี้สินรวม</div>
                  <div className="text-sm font-extrabold text-rose-300">฿{totalDebtThb.toLocaleString('th-TH')}</div>
                </div>
              </div>

              {/* Credit Score & Strict Anti-Exploit Loan Caps */}
              <div
                data-testid="bank-credit-panel"
                className="rounded-xl bg-white/5 border border-cyan-400/25 px-3 py-2.5 text-[10px] text-white/80 space-y-1 font-mono-num"
              >
                <div className="flex justify-between items-center">
                  <span>
                    Credit Score:{' '}
                    <strong className={loanLimits.creditScore >= 650 ? 'text-emerald-300' : 'text-amber-300'}>
                      {loanLimits.creditScore}/850
                    </strong>
                  </span>
                  <span>
                    โควตากู้วันนี้:{' '}
                    <strong className="text-cyan-300">
                      {loanLimits.loansTakenToday}/{loanLimits.maxLoansPerDay} ครั้ง
                    </strong>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    กู้ธนาคารเพิ่มได้: <strong className="text-cyan-300">฿{loanLimits.bankAvailableThb.toLocaleString('th-TH')}</strong>
                  </span>
                  <span>
                    เพดานนอกระบบเหลือ: <strong className="text-rose-300">฿{loanLimits.sharkMaxBorrowPrincipalThb.toLocaleString('th-TH')}</strong>
                  </span>
                </div>
              </div>

              {/* Action Tabs */}
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['deposit', 'ฝากเงิน'],
                    ['withdraw', 'ถอนเงิน'],
                    ['borrow_bank', 'กู้ธนาคาร'],
                    ['repay_bank', 'คืนธนาคาร'],
                    ['borrow_shark', 'กู้นอกระบบ'],
                    ['repay_shark', 'คืนนอกระบบ'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    data-testid={`bank-mode-${k}`}
                    onClick={() => {
                      setBankAction(k);
                      setBankAmountStr('0');
                    }}
                    className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer active:scale-95 ${
                      bankAction === k
                        ? 'bg-cyan-500 text-[#090d16] border-cyan-300'
                        : 'bg-white/5 text-white/80 border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Controlled Amount Input + 0-100% Slider */}
              <div className="rounded-2xl bg-slate-900/90 border border-white/15 p-3.5 space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/70 font-bold">ระบุจำนวนเงิน (จำกัดตามเครดิตจริง)</span>
                  <span className="font-mono-num text-cyan-300">สูงสุด ฿{maxBankActionAmount.toLocaleString('th-TH')}</span>
                </div>

                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400 font-extrabold text-sm">฿</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    data-testid="bank-amount-input"
                    value={bankAmountStr}
                    onChange={(e) => setBankAmountStr(e.target.value)}
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/20 text-white font-mono-num font-extrabold text-base focus:outline-none focus:border-cyan-400"
                    placeholder="กรอกจำนวนเงิน..."
                  />
                </div>

                {/* 0-100% Range Slider */}
                <div className="space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bankSliderPct}
                    data-testid="bank-amount-slider"
                    onChange={(e) => setBankPercent(Number(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1.5">
                    {[10, 25, 50, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setBankPercent(pct)}
                        className="py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-mono-num font-bold text-white cursor-pointer"
                      >
                        {pct === 100 ? 'MAX 100%' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="bank-btn-submit"
                  onClick={() => onBankTransfer(bankAction, parsedBankAmount)}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#090d16] font-extrabold text-sm active:scale-95 cursor-pointer shadow-lg"
                >
                  ยืนยันทำรายการ ฿{parsedBankAmount.toLocaleString('th-TH')}
                </button>
              </div>
            </div>
          )}

          {/* ===================== APP 2: SASOM AUTHENTIC ONLINE ===================== */}
          {activeApp === 'sasom' && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['shop', 'ร้านค้า'],
                    ['orders', `พัสดุ (${pendingOrders.length})`],
                    ['closet', `ตู้เสื้อผ้า`],
                    ['watches', 'นาฬิกา'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    data-testid={`sasom-tab-${k}`}
                    onClick={() => setSasomTab(k)}
                    className={`py-2 rounded-xl text-[10px] font-extrabold cursor-pointer ${
                      sasomTab === k ? 'bg-fuchsia-500 text-white' : 'bg-white/5 text-white/70 border border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {sasomTab === 'shop' && (
                <div className="space-y-2">
                  <div className="text-[10px] text-white/65 bg-white/5 rounded-xl px-3 py-2 border border-white/10">
                    ✅ การันตีของแท้ทุกชิ้น • <strong className="text-emerald-300">พร้อมส่ง (1 วัน)</strong> vs <strong className="text-amber-300">พรีออเดอร์ ตปท. (3–5 วัน)</strong> — สั่งแล้วรอรับพัสดุก่อนสวมใส่
                  </div>
                  {OUTFIT_CATALOG.map((item) => {
                    const owned = ownedOutfitsSet.has(item.outfitId);
                    const pending = pendingOrders.some((o) => o.outfitId === item.outfitId);
                    return (
                      <div
                        key={item.outfitId}
                        className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl border border-white/25 shrink-0 flex items-center justify-center text-[10px] font-black text-white shadow"
                            style={{ backgroundColor: item.shirtHex }}
                          >
                            {item.brandTh.slice(0, 3).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-white truncate">{item.brandTh}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                  item.isPreOrder
                                    ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                                    : 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                                }`}
                              >
                                {item.isPreOrder ? `พรีออเดอร์ ${item.deliveryDays} วัน` : 'พร้อมส่ง 1 วัน'}
                              </span>
                            </div>
                            <div className="text-[10px] text-white/70 truncate">{item.nameTh}</div>
                            <div className="text-[9px] text-cyan-300">Drip +{item.looksBonus}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={owned || pending}
                          onClick={() => onOrderSasomOutfit(item.outfitId)}
                          className={`px-2.5 py-2 rounded-xl text-[10px] font-extrabold shrink-0 cursor-pointer active:scale-95 ${
                            owned
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                              : pending
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                              : 'bg-fuchsia-500 text-white'
                          }`}
                        >
                          {owned ? 'มีในตู้แล้ว' : pending ? 'กำลังส่ง...' : `฿${item.priceThb.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {sasomTab === 'orders' && (
                <div className="space-y-2">
                  {pendingOrders.length === 0 ? (
                    <div className="text-center text-xs text-white/55 py-8 bg-white/5 rounded-2xl border border-white/10">
                      ยังไม่มีพัสดุที่กำลังจัดส่ง — สั่งซื้อเสื้อผ้าแบรนด์เนมในแท็บร้านค้าได้เลย!
                    </div>
                  ) : (
                    pendingOrders.map((ord) => (
                      <div key={ord.orderId} className="p-3 rounded-2xl bg-amber-950/35 border border-amber-400/35 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-extrabold text-white">{ord.brandTh} — {ord.nameTh}</div>
                          <div className="text-[10px] text-amber-300">
                            {ord.isPreOrder ? '✈️ พรีออเดอร์จากต่างประเทศ' : '🚚 ขนส่งด่วนในประเทศ'} · ถึงวันที่ {ord.arrivalDay} (เหลือ {Math.max(1, ord.arrivalDay - state.day)} วัน)
                          </div>
                        </div>
                        <span className="text-xs font-mono-num text-white/80 font-bold">
                          ฿{ord.priceThb.toLocaleString('th-TH')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {sasomTab === 'closet' && (
                <div className="space-y-2">
                  {OUTFIT_CATALOG.filter((o) => ownedOutfitsSet.has(o.outfitId)).map((item) => {
                    const wearing = state.outfit.outfitId === item.outfitId;
                    return (
                      <div key={item.outfitId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg border border-white/30 shrink-0" style={{ backgroundColor: item.shirtHex }} />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white truncate">{item.brandTh} — {item.nameTh}</div>
                            <div className="text-[10px] text-white/60">พร้อมสวมใส่จริงบนตัวละคร 3D</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEquipOwnedOutfit(item.outfitId)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95 ${
                            wearing ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200' : 'bg-cyan-500 text-[#090d16]'
                          }`}
                        >
                          {wearing ? 'สวมใส่อยู่ ✓' : 'สวมใส่'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {sasomTab === 'watches' && (
                <div className="space-y-2">
                  {WATCH_CATALOG.map((w) => {
                    const owned = ownedWatches.has(w.watchId);
                    return (
                      <div key={w.watchId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">⌚ {w.nameTh}</div>
                          <div className="text-[10px] text-amber-300">Drip +{w.looksBonus}</div>
                        </div>
                        <button
                          type="button"
                          disabled={owned}
                          onClick={() => onBuyWatch(w.watchId, w.nameTh, w.priceThb, w.looksBonus)}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-amber-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 shrink-0 cursor-pointer"
                        >
                          {owned ? 'สะสมแล้ว ✓' : `฿${w.priceThb.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== APP 3: CAREERS & 7/30-DAY BATCH WORK ===================== */}
          {activeApp === 'careers' && (
            <div className="space-y-3">
              {/* Active Career & Batch Work Controls */}
              <div className="rounded-2xl bg-gradient-to-br from-indigo-950 to-slate-900 border border-indigo-400/35 p-3.5 space-y-2.5">
                {state.career ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-indigo-300 font-bold">อาชีพปัจจุบัน (ระดับ {state.career.level}/5)</div>
                        <div className="text-sm font-extrabold text-white">{state.career.titleTh}</div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="text-[10px] text-white/60">เงินเดือน</div>
                        <div className="text-sm font-extrabold text-emerald-400">
                          ฿{state.career.monthlySalaryThb.toLocaleString('th-TH')}
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] text-white/65 font-mono-num">
                      ค่าครองชีพ+ค่าดูแลต่อวัน: -฿{dailyUpkeepThb.toLocaleString('th-TH')} · รายรับธุรกิจ: +฿{dailyBizRevThb.toLocaleString('th-TH')}/วัน
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        data-testid="career-btn-work-shift"
                        onClick={onWorkShift}
                        className="py-2 rounded-xl bg-emerald-500 text-[#090d16] font-extrabold text-[11px] active:scale-95 cursor-pointer"
                      >
                        ทำ 1 กะวันนี้
                      </button>
                      <button
                        type="button"
                        data-testid="career-btn-work-7d"
                        onClick={() => onBatchWork(7)}
                        className="py-2 rounded-xl bg-cyan-500 text-[#090d16] font-extrabold text-[11px] active:scale-95 cursor-pointer"
                      >
                        ⚡ ลุย 7 วัน
                      </button>
                      <button
                        type="button"
                        data-testid="career-btn-work-30d"
                        onClick={() => onBatchWork(30)}
                        className="py-2 rounded-xl bg-amber-400 text-[#090d16] font-extrabold text-[11px] active:scale-95 cursor-pointer"
                      >
                        🔥 ลุย 30 วัน
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid="career-btn-live-work"
                      onClick={() => onLaunchLiveActivity(detectCareerLiveKind())}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white font-extrabold text-xs shadow active:scale-95 cursor-pointer"
                    >
                      🎬 เข้ากะแบบเห็นฉากจริง (Interactive Work + โบนัส)
                    </button>
                    <div className="text-[9px] text-amber-200/80">
                      * ลุยทำงาน 7/30 วันจะหักค่าครองชีพ+ค่าเช่า+ค่าดูแลหรูทุกวัน พร้อมเพิ่มความเครียด/ความเหนื่อยจริง และรับพัสดุ SASOM ที่ครบกำหนดอัตโนมัติ
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-white/75">
                      ยังไม่มีงานประจำ เลือกสมัครอาชีพด้านล่าง (หรือถ้ามีธุรกิจส่วนตัว กดลุยบริหาร 7/30 วันได้เลย)
                    </div>
                    {(state.businessesOwned ?? []).length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onBatchWork(7)}
                          className="py-2 rounded-xl bg-cyan-500 text-[#090d16] font-extrabold text-xs cursor-pointer"
                        >
                          ⚡ บริหารธุรกิจ 7 วัน
                        </button>
                        <button
                          type="button"
                          onClick={() => onBatchWork(30)}
                          className="py-2 rounded-xl bg-amber-400 text-[#090d16] font-extrabold text-xs cursor-pointer"
                        >
                          🔥 บริหารธุรกิจ 30 วัน
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Job Category Filter */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {careerCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCareerCat(cat)}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold shrink-0 cursor-pointer ${
                      careerCat === cat ? 'bg-indigo-500 text-white' : 'bg-white/5 text-white/70 border border-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {CAREER_CATALOG.filter((c) => c.categoryTh === careerCat).map((job) => (
                  <div
                    key={job.careerId}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">{job.titleTh}</div>
                      <div className="text-[10px] text-emerald-300 font-mono-num">
                        ฿{job.entrySalaryThb.toLocaleString('th-TH')} – ฿{job.seniorSalaryThb.toLocaleString('th-TH')}/ด.
                      </div>
                      <div className="text-[9px] text-white/55">
                        🧠≥{job.minSmartsReq}% · ✨≥{job.minLooksReq}% {job.requiredDegreeId ? '· 🎓 ต้องมีปริญญา' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyCareer(job.careerId)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95"
                    >
                      สมัคร
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== APP 3B: PC STUDIO (10 PARTS) & LIVE STREAM ===================== */}
          {activeApp === 'pc_studio' && (
            <div className="space-y-3" data-testid="phone-view-pc-studio">
              <div className="rounded-2xl bg-gradient-to-br from-violet-950 via-[#121029] to-cyan-950 border border-violet-400/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-violet-300 font-bold">
                      สตูดิโอในบ้าน 3D (โต๊ะคอม Tier {pcVisualTier}/3)
                    </div>
                    <div className="text-base font-extrabold text-white font-mono-num">
                      พลังสเปกคอม {pcPower}/100
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-[10px] text-white/60">ผู้ติดตามช่อง</div>
                    <div className="text-sm font-extrabold text-cyan-300">
                      {pcRig.followers.toLocaleString('th-TH')} คน
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="pc-btn-start-stream"
                    onClick={() => onLaunchLiveActivity('stream')}
                    className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    🔴 เปิดไลฟ์สตรีมสด
                  </button>
                  <button
                    type="button"
                    data-testid="pc-btn-start-vlog"
                    onClick={() => onLaunchLiveActivity('vlog')}
                    className="py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    🎬 ถ่าย Vlog เมือง
                  </button>
                </div>
                {onOpenPcDesktop && (
                  <button
                    type="button"
                    data-testid="phone-btn-open-pc-os"
                    onClick={onOpenPcDesktop}
                    className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    🖥️ เปิดหน้าจอ PC Desktop OS (Steam / อุณหภูมิ CPU-GPU / OBS)
                  </button>
                )}
                <div className="text-[10px] text-white/70">
                  ไลฟ์แล้ว {pcRig.totalStreams} ครั้ง · Vlog {pcRig.totalVlogs} คลิป (ยิ่งอัปเกรดคอม ยิ่งเห็นจอ RGB 3 จอในห้อง 3D & ยอดโดเนทพุ่ง!)
                </div>
              </div>

              <div className="space-y-2">
                {PC_PART_CATALOG.map((part) => {
                  const lv = pcRig[part.key] ?? 0;
                  const curTier = part.tiers[lv];
                  const nextTier = lv < 4 ? part.tiers[lv + 1] : null;
                  return (
                    <div
                      key={part.key}
                      className="p-2.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {part.icon} {part.labelTh} (Lv.{lv}/4)
                        </div>
                        <div className="text-[10px] text-cyan-300 truncate">{curTier.nameTh}</div>
                        {nextTier && (
                          <div className="text-[9px] text-white/55 truncate">ถัดไป: {nextTier.nameTh}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        data-testid={`pc-upgrade-${part.key}`}
                        disabled={!nextTier}
                        onClick={() => onUpgradePcPart(part.key)}
                        className="px-3 py-1.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[10px] font-extrabold shrink-0 cursor-pointer"
                      >
                        {nextTier ? `฿${nextTier.priceThb.toLocaleString('th-TH')}` : 'MAX ✓'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== APP 3C: RENT SPACE & OPEN CUSTOM SHOPS ===================== */}
          {activeApp === 'shops' && (
            <div className="space-y-3" data-testid="phone-view-shops">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setShopTab('my_shops')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    shopTab === 'my_shops' ? 'bg-teal-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  🏪 ร้านของฉัน ({(state.playerShops ?? []).length}/6)
                </button>
                <button
                  type="button"
                  data-testid="shops-tab-open-new"
                  onClick={() => setShopTab('open_new')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    shopTab === 'open_new' ? 'bg-amber-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  ➕ เช่าพื้นที่เปิดร้านใหม่
                </button>
              </div>

              {shopTab === 'my_shops' ? (
                <div className="space-y-2.5">
                  {(state.playerShops ?? []).length === 0 ? (
                    <div className="text-center p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                      <div className="text-xs font-bold text-white/80">คุณยังไม่ได้เปิดร้านค้าส่วนตัว</div>
                      <button
                        type="button"
                        onClick={() => setShopTab('open_new')}
                        className="px-4 py-2 rounded-xl bg-teal-400 text-[#090d16] text-xs font-extrabold cursor-pointer"
                      >
                        เลือกทำเลเช่าพื้นที่เปิดร้านเลย!
                      </button>
                    </div>
                  ) : (
                    (state.playerShops ?? []).map((shop) => {
                      const fin = computeShopDailyFinancials(shop);
                      return (
                        <div key={shop.shopId} className="p-3 rounded-2xl bg-white/5 border border-teal-400/30 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">
                                {shop.icon} {shop.customNameTh}
                              </div>
                              <div className="text-[10px] text-white/60 truncate">
                                📍 {shop.locationNameTh} · ชื่อเสียง {shop.reputation}%
                              </div>
                            </div>
                            <span className={`text-xs font-mono-num font-black shrink-0 ${fin.netProfitThb >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {fin.netProfitThb >= 0 ? '+' : ''}฿{fin.netProfitThb.toLocaleString('th-TH')}/วัน
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-num text-white/70 flex flex-wrap gap-2">
                            <span>รายรับ ฿{fin.grossRevenueThb.toLocaleString('th-TH')}</span>
                            <span>ค่าเช่า -฿{fin.rentThb.toLocaleString('th-TH')}</span>
                            <span>ค่าจ้าง/ของ -฿{(fin.staffPayrollThb + fin.materialCostThb).toLocaleString('th-TH')}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              disabled={shop.decorLevel >= 5}
                              onClick={() => onUpgradeCustomShop(shop.shopId, 'decor')}
                              className="py-1.5 rounded-lg bg-white/10 text-[10px] font-bold text-white disabled:opacity-40 cursor-pointer"
                            >
                              ✨ แต่ง Lv.{shop.decorLevel}/5
                            </button>
                            <button
                              type="button"
                              disabled={shop.equipLevel >= 5}
                              onClick={() => onUpgradeCustomShop(shop.shopId, 'equip')}
                              className="py-1.5 rounded-lg bg-white/10 text-[10px] font-bold text-white disabled:opacity-40 cursor-pointer"
                            >
                              ⚙️ อุปกรณ์ Lv.{shop.equipLevel}/5
                            </button>
                            <button
                              type="button"
                              disabled={shop.marketingLevel >= 5}
                              onClick={() => onUpgradeCustomShop(shop.shopId, 'marketing')}
                              className="py-1.5 rounded-lg bg-white/10 text-[10px] font-bold text-white disabled:opacity-40 cursor-pointer"
                            >
                              📣 แอด Lv.{shop.marketingLevel}/5
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 pt-1">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onUpgradeCustomShop(shop.shopId, 'fire_staff')}
                                className="px-2 py-1 rounded-lg bg-white/10 text-[10px] font-bold text-white cursor-pointer"
                              >
                                -คน
                              </button>
                              <span className="text-[10px] font-mono-num text-cyan-300 font-bold">
                                👥 {shop.staffCount}/6
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpgradeCustomShop(shop.shopId, 'hire_staff')}
                                className="px-2 py-1 rounded-lg bg-cyan-500/25 text-[10px] font-bold text-cyan-200 cursor-pointer"
                              >
                                +จ้าง (12k)
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              {(['budget', 'balanced', 'luxury'] as const).map((tier) => (
                                <button
                                  key={tier}
                                  type="button"
                                  onClick={() => onSetShopPriceTier(shop.shopId, tier)}
                                  className={`px-1.5 py-1 rounded text-[9px] font-bold cursor-pointer ${
                                    shop.priceTier === tier ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/70'
                                  }`}
                                >
                                  {tier === 'budget' ? 'ถูก' : tier === 'balanced' ? 'กลาง' : 'หรู'}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => onCloseCustomShop(shop.shopId)}
                                className="px-2 py-1 rounded bg-rose-500/25 text-rose-300 text-[9px] font-bold cursor-pointer"
                              >
                                เซ้ง
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                (() => {
                  const loc = RENTABLE_LOCATIONS.find((l) => l.locationId === selectedLocId) ?? RENTABLE_LOCATIONS[0];
                  const typ = CUSTOM_SHOP_TYPES.find((t) => t.shopTypeId === selectedShopTypeId) ?? CUSTOM_SHOP_TYPES[0];
                  const upfront = loc.depositThb + typ.setupCostThb;
                  return (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-teal-300">1. เลือกทำเลเช่าพื้นที่ (6 ทำเลทอง)</div>
                        <div className="grid grid-cols-1 gap-1.5">
                          {RENTABLE_LOCATIONS.map((l) => (
                            <button
                              key={l.locationId}
                              type="button"
                              onClick={() => setSelectedLocId(l.locationId)}
                              className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                                selectedLocId === l.locationId
                                  ? 'bg-teal-500/20 border-teal-400 text-white'
                                  : 'bg-white/5 border-white/10 text-white/80'
                              }`}
                            >
                              <div className="flex justify-between text-xs font-extrabold">
                                <span>📍 {l.nameTh}</span>
                                <span className="font-mono-num text-amber-300">เช่า ฿{l.dailyRentThb.toLocaleString('th-TH')}/วัน</span>
                              </div>
                              <div className="text-[10px] text-white/60">
                                มัดจำ ฿{l.depositThb.toLocaleString('th-TH')} · ทราฟฟิกลูกค้า x{l.trafficMult}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-amber-300">2. เลือกประเภทร้านที่จะเปิด</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CUSTOM_SHOP_TYPES.map((t) => (
                            <button
                              key={t.shopTypeId}
                              type="button"
                              onClick={() => setSelectedShopTypeId(t.shopTypeId)}
                              className={`p-2 rounded-xl border text-left cursor-pointer ${
                                selectedShopTypeId === t.shopTypeId
                                  ? 'bg-amber-500/20 border-amber-400 text-white'
                                  : 'bg-white/5 border-white/10 text-white/80'
                              }`}
                            >
                              <div className="text-[11px] font-extrabold">{t.icon} {t.labelTh}</div>
                              <div className="text-[9px] text-white/60">ค่าตั้งร้าน ฿{t.setupCostThb.toLocaleString('th-TH')}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 p-3 rounded-2xl bg-slate-900 border border-white/15">
                        <input
                          type="text"
                          value={customShopName}
                          onChange={(e) => setCustomShopName(e.target.value)}
                          placeholder={`ตั้งชื่อร้าน (เช่น ${typ.labelTh} สาขาทองหล่อ)`}
                          className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/20 text-white text-xs focus:outline-none focus:border-teal-400"
                        />
                        <div className="flex justify-between text-xs font-mono-num text-white/80">
                          <span>รวมเงินลงทุนเปิดร้าน (มัดจำ+ตกแต่ง):</span>
                          <strong className="text-amber-300">฿{upfront.toLocaleString('th-TH')}</strong>
                        </div>
                        <button
                          type="button"
                          data-testid="shops-btn-confirm-open"
                          onClick={() => {
                            onOpenCustomShop(loc.locationId, typ.shopTypeId, customShopName);
                            setCustomShopName('');
                            setShopTab('my_shops');
                          }}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 text-[#090d16] font-extrabold text-xs cursor-pointer"
                        >
                          🏪 เซ็นสัญญาเช่า & เปิดร้านทันที
                        </button>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* ===================== APP 3D: FINANCIAL ACCOUNTING & DAILY P&L ===================== */}
          {activeApp === 'accounting' && (
            <div className="space-y-3" data-testid="phone-view-accounting">
              <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 border border-amber-400/35 p-3.5 space-y-2 font-mono-num">
                <div className="text-xs font-extrabold text-amber-300">📊 งบกำไรขาดทุนประมาณการรายวัน (Daily P&L)</div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between text-emerald-300">
                    <span>+ รายได้เงินเดือนเฉลี่ย/วัน</span>
                    <span>+฿{dailyAccounting.salaryDailyThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-emerald-300">
                    <span>+ ยอดขายร้านค้าส่วนตัว ({(state.playerShops ?? []).length} ร้าน)</span>
                    <span>+฿{dailyAccounting.customShopsRevThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-emerald-300">
                    <span>+ รายรับธุรกิจสัมปทาน</span>
                    <span>+฿{dailyAccounting.businessesRevThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="border-t border-white/10 my-1" />
                  <div className="flex justify-between text-rose-300">
                    <span>- ค่าเช่าพื้นที่ร้านค้า</span>
                    <span>-฿{dailyAccounting.customShopsRentThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-rose-300">
                    <span>- ค่าจ้างพนักงาน & วัตถุดิบร้าน</span>
                    <span>-฿{dailyAccounting.customShopsPayrollThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-rose-300">
                    <span>- ค่าครองชีพ/ที่พัก/ประกันรถ/ของหรู</span>
                    <span>-฿{dailyAccounting.propertyAndLivingUpkeepThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-rose-300">
                    <span>- ดอกเบี้ยธนาคาร & นอกระบบ</span>
                    <span>-฿{dailyAccounting.loanInterestDailyThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="flex justify-between text-amber-200">
                    <span>- ภาษีประมาณการรายวัน</span>
                    <span>-฿{dailyAccounting.estimatedTaxDailyThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="border-t border-white/20 pt-1.5 flex justify-between text-sm font-black">
                    <span className="text-white">กำไร/ขาดทุนสุทธิต่อวัน</span>
                    <span className={dailyAccounting.netDailyProfitThb >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {dailyAccounting.netDailyProfitThb >= 0 ? '+' : ''}฿{dailyAccounting.netDailyProfitThb.toLocaleString('th-TH')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-white/70 px-1">🧾 สมุดบัญชีรายการเดินเงินล่าสุด</div>
                {(state.accountingLog ?? []).length === 0 ? (
                  <div className="text-center text-xs text-white/50 py-5 bg-white/5 rounded-2xl border border-white/10">
                    ยังไม่มีรายการปิดบัญชีรายวัน (เปิดร้าน ไลฟ์สตรีม หรือกดนอนข้ามวันเพื่อบันทึกงบ)
                  </div>
                ) : (
                  (state.accountingLog ?? []).slice(0, 20).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{rec.labelTh}</div>
                        <div className="text-[9px] text-white/50">Day {rec.day}</div>
                      </div>
                      <span
                        className={`font-mono-num font-extrabold shrink-0 ${
                          rec.amountThb >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rec.amountThb >= 0 ? '+' : ''}฿{rec.amountThb.toLocaleString('th-TH')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ===================== APP 3E: CITY LIBRARY ===================== */}
          {activeApp === 'library' && (
            <div className="space-y-3" data-testid="phone-view-library">
              <div className="rounded-2xl bg-blue-950/50 border border-blue-400/35 p-3 text-xs text-blue-100 space-y-1">
                <div className="font-extrabold">📚 ห้องสมุดกลางเมืองกรุงเทพ–ไมอามี</div>
                <div className="text-[11px] text-white/75">
                  อ่านหนังสือเพิ่มความฉลาด Smarts ({state.stats.smarts}%) · อ่านแล้ว {state.librarySessionsDone ?? 0} รอบ
                  {state.uniEnrollment
                    ? ` · กำลังเรียน ${state.uniEnrollment.nameTh} (อ่านช่วยเร่งวันเรียน +1 วัน & GPA +0.12!)`
                    : ''}
                </div>
              </div>
              <div className="space-y-2">
                {LIBRARY_STUDY_TOPICS.map((topic) => (
                  <div
                    key={topic.topicId}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">{topic.icon} {topic.titleTh}</div>
                      <div className="text-[10px] text-white/60">
                        Smarts +{topic.smartsGain} · พลัง -{topic.energyCost} · เร่งวันเรียน +1 วัน
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStudyLibrary(topic.topicId)}
                      className="px-3 py-1.5 rounded-xl bg-blue-400 text-[#090d16] text-[11px] font-extrabold shrink-0 cursor-pointer"
                    >
                      {topic.feeThb > 0 ? `฿${topic.feeThb.toLocaleString('th-TH')}` : 'อ่านฟรี'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== APP 4: LUXURY MONEY SINKS & BUSINESSES ===================== */}
          {activeApp === 'luxury' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="luxury-tab-sinks"
                  onClick={() => setLuxuryTab('sinks')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    luxuryTab === 'sinks' ? 'bg-amber-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  💎 ประมูลหรู (Money Sinks)
                </button>
                <button
                  type="button"
                  data-testid="luxury-tab-business"
                  onClick={() => setLuxuryTab('business')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    luxuryTab === 'business' ? 'bg-emerald-400 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  🏢 ซื้อธุรกิจทำเงิน
                </button>
              </div>

              {luxuryTab === 'sinks' ? (
                <div className="space-y-2.5">
                  {LUXURY_SINK_CATALOG.map((item) => {
                    const owned = (state.luxuryAssets ?? []).some((a) => a.assetId === item.assetId);
                    return (
                      <div key={item.assetId} className="p-3 rounded-2xl bg-white/5 border border-amber-400/25 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-white">
                              {item.icon} {item.nameTh}
                            </div>
                            <div className="text-[10px] text-white/65 mt-0.5">{item.subtitleTh}</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-white/10">
                          <div className="text-[10px] font-mono-num text-rose-300">
                            ค่าดูแล -฿{item.dailyUpkeepThb.toLocaleString('th-TH')}/วัน · บารมี +{item.reputationBonus}
                          </div>
                          <button
                            type="button"
                            disabled={owned}
                            onClick={() => onBuyLuxuryAsset(item.assetId)}
                            className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[11px] font-extrabold cursor-pointer active:scale-95"
                          >
                            {owned ? 'เป็นเจ้าของแล้ว ✓' : `฿${item.purchasePriceThb.toLocaleString('th-TH')}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {BUSINESS_SINK_CATALOG.map((biz) => {
                    const owned = (state.businessesOwned ?? []).some((b) => b.businessId === biz.businessId);
                    const netDaily = biz.dailyRevenueThb - biz.dailyUpkeepThb;
                    return (
                      <div key={biz.businessId} className="p-3 rounded-2xl bg-white/5 border border-emerald-400/25 space-y-2">
                        <div>
                          <div className="text-xs font-extrabold text-white">
                            {biz.icon} {biz.nameTh}
                          </div>
                          <div className="text-[10px] text-white/65 mt-0.5">{biz.subtitleTh}</div>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-white/10">
                          <div className="text-[10px] font-mono-num text-emerald-300 font-bold">
                            กำไรสุทธิ +฿{netDaily.toLocaleString('th-TH')}/วัน
                          </div>
                          <button
                            type="button"
                            disabled={owned}
                            onClick={() => onBuyBusiness(biz.businessId)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[11px] font-extrabold cursor-pointer active:scale-95"
                          >
                            {owned ? 'เปิดกิจการแล้ว ✓' : `฿${biz.purchasePriceThb.toLocaleString('th-TH')}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== APP 5: 3D REAL ESTATE & FURNITURE ===================== */}
          {activeApp === 'estate' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEstateTab('houses')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    estateTab === 'houses' ? 'bg-sky-500 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  🏠 บ้าน/คอนโด 3D
                </button>
                <button
                  type="button"
                  onClick={() => setEstateTab('furniture')}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    estateTab === 'furniture' ? 'bg-sky-500 text-[#090d16]' : 'bg-white/5 text-white/75 border border-white/10'
                  }`}
                >
                  🛋️ เฟอร์นิเจอร์ 3D
                </button>
              </div>

              {estateTab === 'houses' ? (
                <div className="space-y-2.5">
                  {REAL_ESTATE_CATALOG.map((prop) => {
                    const ownedRec = state.realEstates.find((p) => p.propertyId === prop.propertyId);
                    const isCurrent = state.currentPropertyId === prop.propertyId;
                    return (
                      <div key={prop.propertyId} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-extrabold text-white">{prop.nameTh}</div>
                            <div className="text-[10px] text-white/60">
                              {prop.roomsCount} ห้อง · เช่า ฿{prop.monthlyRentThb.toLocaleString('th-TH')}/ด. · ซื้อขาด ฿{prop.buyPriceThb.toLocaleString('th-TH')}
                            </div>
                          </div>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-300 text-[9px] font-black">
                              พักอยู่
                            </span>
                          )}
                        </div>
                        <div className="flex gap-1.5">
                          {ownedRec ? (
                            <button
                              type="button"
                              onClick={() => onRentOrBuyProperty(prop.propertyId, 'move_in')}
                              className="flex-1 py-1.5 rounded-xl bg-sky-500 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                            >
                              ย้ายเข้าพัก
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onRentOrBuyProperty(prop.propertyId, 'rent')}
                                className="flex-1 py-1.5 rounded-xl bg-white/10 text-white text-[11px] font-bold cursor-pointer"
                              >
                                เช่ารายเดือน
                              </button>
                              <button
                                type="button"
                                onClick={() => onRentOrBuyProperty(prop.propertyId, 'buy')}
                                className="flex-1 py-1.5 rounded-xl bg-amber-400 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                              >
                                ซื้อขาด
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {FURNITURE_CATALOG.map((f) => {
                    const owned = state.furnitureOwned.includes(f.furnitureId);
                    return (
                      <div key={f.furnitureId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-white">{f.nameTh}</div>
                          <div className="text-[10px] text-white/60">ความสุข +{f.happinessBonus} · วางในบ้าน 3D ทันที</div>
                        </div>
                        <button
                          type="button"
                          disabled={owned}
                          onClick={() => onBuyFurniture(f.furnitureId)}
                          className="px-3 py-1.5 rounded-xl bg-sky-500 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[11px] font-extrabold shrink-0 cursor-pointer"
                        >
                          {owned ? 'วางแล้ว ✓' : `฿${f.priceThb.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== APP 6: SOCIAL, SMS, PETS & PHONES ===================== */}
          {activeApp === 'social' && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['love', 'หาคู่'],
                    ['sms', `SMS (${unreadSmsCount})`],
                    ['pets', 'สัตว์เลี้ยง'],
                    ['phones', 'มือถือ'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSocialTab(k)}
                    className={`py-2 rounded-xl text-[10px] font-extrabold cursor-pointer ${
                      socialTab === k ? 'bg-pink-500 text-white' : 'bg-white/5 text-white/70 border border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {socialTab === 'love' && (
                <div className="space-y-2.5">
                  {state.partner ? (
                    <div className="p-3.5 rounded-2xl bg-pink-950/40 border border-pink-400/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-extrabold text-white">
                            {state.partner.nameTh} ({state.partner.married ? '💍 แต่งงานแล้ว' : '💕 แฟน'})
                          </div>
                          <div className="text-[10px] text-pink-200">
                            ความรัก {state.partner.affection}% · {state.partner.occupationTh}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button type="button" onClick={() => onGoOnDate('street')} className="py-1.5 rounded-xl bg-white/10 text-white text-[10px] font-bold cursor-pointer">
                          🍜 สตรีท ฿800
                        </button>
                        <button type="button" onClick={() => onGoOnDate('rooftop')} className="py-1.5 rounded-xl bg-pink-500/30 text-pink-100 text-[10px] font-bold cursor-pointer">
                          🍸 รูฟท็อป ฿8.5k
                        </button>
                        <button type="button" onClick={() => onGoOnDate('yacht')} className="py-1.5 rounded-xl bg-amber-400/25 text-amber-200 text-[10px] font-bold cursor-pointer">
                          🛥️ ยอชต์ ฿45k
                        </button>
                      </div>
                      {!state.partner.married && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => onProposeMarriage(true)} className="py-1.5 rounded-xl bg-emerald-500 text-[#090d16] text-[10px] font-extrabold cursor-pointer">
                            💍 ขอแต่ง (ทำสัญญาก่อนสมรส)
                          </button>
                          <button type="button" onClick={() => onProposeMarriage(false)} className="py-1.5 rounded-xl bg-pink-500 text-white text-[10px] font-extrabold cursor-pointer">
                            💍 ขอแต่ง (ไม่ทำสัญญา)
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    DATING_CANDIDATES.map((cand) => (
                      <div key={cand.candidateId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {cand.avatarEmoji} {cand.nameTh}
                          </div>
                          <div className="text-[10px] text-white/60 truncate">{cand.vibeTh}</div>
                          <div className="text-[9px] text-pink-300">ต้องการ Drip ≥ {cand.minLooksReq}%</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartDating(cand.candidateId)}
                          className="px-3 py-1.5 rounded-xl bg-pink-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                        >
                          จีบเลย
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {socialTab === 'sms' && (
                <div className="space-y-2">
                  {state.smsInbox.length === 0 ? (
                    <div className="text-center text-xs text-white/55 py-6">ไม่มีข้อความใหม่</div>
                  ) : (
                    state.smsInbox.map((msg) => (
                      <div key={msg.smsId} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                        <div className="text-[10px] text-cyan-300 font-bold">{msg.senderTh}</div>
                        <div className="text-xs font-extrabold text-white">{msg.titleTh}</div>
                        <p className="text-[11px] text-white/75">{msg.bodyTh}</p>
                        {!msg.resolved ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onResolveSms(msg.smsId, 'accept')}
                              className="py-1.5 rounded-xl bg-emerald-500 text-[#090d16] text-[10px] font-extrabold cursor-pointer"
                            >
                              {msg.acceptLabelTh}
                            </button>
                            <button
                              type="button"
                              onClick={() => onResolveSms(msg.smsId, 'decline')}
                              className="py-1.5 rounded-xl bg-white/10 text-white text-[10px] font-bold cursor-pointer"
                            >
                              {msg.declineLabelTh}
                            </button>
                          </div>
                        ) : (
                          <div className="text-[10px] text-emerald-300 font-bold">✓ จัดการข้อความนี้แล้ว</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {socialTab === 'pets' && (
                <div className="space-y-2">
                  {PET_CATALOG.map((pet) => {
                    const owned = state.pets.includes(pet.petId);
                    return (
                      <div key={pet.petId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-extrabold text-white">{pet.emoji} {pet.nameTh}</div>
                          <div className="text-[10px] text-amber-300">ความสุข +{pet.happinessBonus}</div>
                        </div>
                        <button
                          type="button"
                          disabled={owned}
                          onClick={() => onAdoptPet(pet.petId)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[11px] font-extrabold cursor-pointer"
                        >
                          {owned ? 'เลี้ยงแล้ว ✓' : `฿${pet.priceThb.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {socialTab === 'phones' && (
                <div className="space-y-2">
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {(['all', 'ประหยัด', 'ระดับกลาง', 'เรือธง', 'อัลตร้า', 'ลักชัวรีสั่งทำ'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setPhoneTierFilter(tier)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                          phoneTierFilter === tier ? 'bg-cyan-500 text-[#090d16]' : 'bg-white/5 text-white/70'
                        }`}
                      >
                        {tier === 'all' ? 'ทั้งหมด' : tier}
                      </button>
                    ))}
                  </div>
                  {filteredPhones.slice(0, 30).map((p) => {
                    const owned = state.phonesOwned.includes(p.phoneId);
                    const active = state.activePhoneId === p.phoneId;
                    return (
                      <div key={p.phoneId} className="p-2.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{p.nameTh}</div>
                          <div className="text-[10px] text-white/60">Drip +{p.looksBonus}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onBuyOrEquipPhone(p.phoneId)}
                          className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold shrink-0 cursor-pointer ${
                            active ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400' : owned ? 'bg-cyan-500 text-[#090d16]' : 'bg-amber-400 text-[#090d16]'
                          }`}
                        >
                          {active ? 'ใช้อยู่ ✓' : owned ? 'สลับใช้' : `฿${p.priceThb.toLocaleString('th-TH')}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== APP 7: 3D CITY VENUES GPS SHORTCUT ===================== */}
          {activeApp === 'venues' && (
            <div className="space-y-2.5">
              <div className="text-[11px] text-white/75 bg-cyan-950/40 border border-cyan-400/30 rounded-xl p-3">
                ร้านแต่งรถ ปั๊มน้ำมัน โรงพยาบาล มหาลัย โชว์รูมรถ และตลาดสตรีทฟู้ด ย้ายไปเป็น <strong>หน้าร้าน 3D จริงในเมือง</strong> แล้ว! กดนำทางด้านล่างเพื่อวาร์ปไปจอดหน้าร้านได้เลย
              </div>
              {CITY_LANDMARKS.map((lm) => (
                <div
                  key={lm.id}
                  className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{lm.icon} {lm.nameTh}</div>
                    <div className="text-[10px] text-white/60 truncate">{lm.promptTh}</div>
                  </div>
                  <button
                    type="button"
                    data-testid={`venue-go-${lm.id}`}
                    onClick={() => onTeleportToLandmark(lm.markerX, lm.markerZ, lm.nameTh, lm.action)}
                    className="px-3 py-2 rounded-xl bg-cyan-500 text-[#090d16] text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95"
                  >
                    ไปหน้าร้าน
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ===================== APP 8: 9 THAI LIFE ORIGINS & MANUAL SANDBOX ENDING ===================== */}
          {activeApp === 'life' && (
            <div className="space-y-3">
              {/* Manual Endless Sandbox End Life Button */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-950/60 to-rose-950/50 border border-amber-400/40 space-y-2">
                <div className="text-xs font-extrabold text-amber-200">♾️ โหมด Sandbox เล่นได้ไม่รู้จบ</div>
                <p className="text-[10px] text-white/75">
                  เกมจะไม่บังคับจบชีวิตแม้คุณจะมีพันล้านหรือหมื่นล้าน คุณเล่น ซื้อเรือยอชต์ เจ็ต หรือใช้เงินจนหมดแล้วหาใหม่ได้เรื่อยๆ จนกว่าคุณจะกดปุ่มด้านล่างเอง
                </p>
                <button
                  type="button"
                  data-testid="life-btn-manual-end"
                  onClick={onRetireManually}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95 shadow"
                >
                  🏁 จบชีวิตนี้และดูบทสรุปชีวิต (End Life)
                </button>
              </div>

              <div className="text-xs font-extrabold text-white px-1">
                🧬 เริ่มชีวิตใหม่ — เลือก 9 ภูมิหลังชีวิตคนไทย 2026
              </div>

              <div className="space-y-2">
                {THAI_ORIGINS.map((orig) => (
                  <div
                    key={orig.id}
                    className="p-3 rounded-2xl bg-white/5 border border-white/12 space-y-1.5"
                    style={{ borderLeftWidth: 4, borderLeftColor: orig.accentHex }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-white/60 font-bold">{orig.tierLabelTh}</div>
                        <div className="text-xs font-extrabold text-white">{orig.titleTh}</div>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-lg text-[9px] font-black text-[#090d16] shrink-0"
                        style={{ backgroundColor: orig.accentHex }}
                      >
                        {orig.difficultyTh}
                      </span>
                    </div>
                    <div className="text-[10px] text-cyan-300 font-mono-num font-bold">{orig.subtitleTh}</div>
                    <p className="text-[10px] text-white/70 leading-relaxed">{orig.descriptionTh}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[9px] text-rose-300 font-mono-num">
                        ภาระรายวัน -฿{orig.dailyFixedObligationThb.toLocaleString('th-TH')}/วัน
                      </span>
                      <button
                        type="button"
                        data-testid={`origin-btn-${orig.id}`}
                        onClick={() => onResetOrigin(orig.id)}
                        className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[10px] font-extrabold cursor-pointer active:scale-95"
                      >
                        เริ่มชีวิตนี้
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
