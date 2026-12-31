import React, { useEffect, useMemo, useState } from 'react';
import { GameState, LifeOrigin } from '../types/game';
import { FURNITURE_CATALOG, REAL_ESTATE_CATALOG } from '../data/realEstate';
import { OUTFIT_CATALOG, WATCH_CATALOG } from '../data/fashion';
import { CAREER_CATALOG } from '../data/careers';
import { THAI_ORIGINS } from '../data/origins';
import { BUSINESS_SINK_CATALOG, LUXURY_SINK_CATALOG } from '../data/luxurySinks';
import { getPhoneById, PHONE_CATALOG, SmartphoneModelDef } from '../data/phones';
import { CityLandmarkAction } from '../engine/cityCollisions';
import {
  getMegaLandmarkIcon,
  mapMegaLandmarkToCityAction,
  MEGA_LANDMARKS,
} from '../engine/megaWorldCore';
import { computeNetWorthThb } from '../systems/economySystem';
import { computeAmortizedLoanTerms, getMacroSnapshotForDay } from '../systems/macroEconomy';
import { ALL_SKILL_KEYS, computeSkillLevel, getPlayerSkills, SKILL_META } from '../systems/skillsSystem';
import type { StreetGigType } from '../systems/streetMission';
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
import { GarmentPreviewSvg } from './apps/GarmentPreviewSvg';
import {
  ActiveCareerKind,
  hasActiveCriminalRecord,
  LAND_PARCELS,
  PRIVATE_COMPANIES,
  RENTAL_BUILDINGS,
} from '../systems/deepLifeSystems';
import { computeSmartphoneOsProfile } from '../systems/deviceOsEngine';
import {
  PHONE_WALLPAPERS,
  PhoneControlCenterDrawer,
  PhoneLockScreenOverlay,
  PhoneTopHardwareBar,
  PhoneWallpaperId,
} from './apps/SmartphoneOsChrome';

export type PhoneAppTab =
  | 'home'
  | 'appstore'
  | 'bank'
  | 'sasom'
  | 'careers'
  | 'empire'
  | 'legal'
  | 'pc_studio'
  | 'shops'
  | 'accounting'
  | 'library'
  | 'luxury'
  | 'estate'
  | 'social'
  | 'venues'
  | 'news'
  | 'life';

interface StoreAppDef {
  appId: string;
  nameTh: string;
  icon: string;
  bgClass: string;
  sizeMb: number;
  categoryTh: string;
  descTh: string;
  action: { kind: 'tab'; tab: PhoneAppTab } | { kind: 'phase4'; tab: Phase4Tab } | { kind: 'bag' };
}

const APP_STORE_CATALOG: readonly StoreAppDef[] = [
  {
    appId: 'stocks',
    nameTh: 'SET × US Stocks',
    icon: '📈',
    bgClass: 'from-emerald-500 to-cyan-700',
    sizeMb: 280,
    categoryTh: 'การเงิน',
    descTh: 'กราฟแท่งเทียนหุ้นไทย/อเมริกา เลือก Timeframe ซื้อยกล็อต-ขายล้างพอร์ต',
    action: { kind: 'phase4', tab: 'stocks' },
  },
  {
    appId: 'bonds',
    nameTh: 'ThaiBond & ฝากประจำ',
    icon: '🏛️',
    bgClass: 'from-amber-500 to-yellow-700',
    sizeMb: 190,
    categoryTh: 'การเงิน',
    descTh: 'พันธบัตรรัฐบาล หุ้นกู้เอกชน รับดอกเบี้ยรายวันความเสี่ยงต่ำ',
    action: { kind: 'phase4', tab: 'bonds' },
  },
  {
    appId: 'tax',
    nameTh: 'RD Tax ภ.ง.ด.90',
    icon: '🧾',
    bgClass: 'from-sky-500 to-indigo-700',
    sizeMb: 145,
    categoryTh: 'ภาครัฐ',
    descTh: 'คำนวณภาษีเงินได้ขั้นบันได ลดหย่อน RMF/ประกัน และยื่นภาษีออนไลน์',
    action: { kind: 'phase4', tab: 'tax' },
  },
  {
    appId: 'siamex',
    nameTh: 'SiamExPro Crypto',
    icon: '🪙',
    bgClass: 'from-cyan-500 to-blue-800',
    sizeMb: 420,
    categoryTh: 'การเงิน',
    descTh: 'เทรดคริปโต & ฟอเร็กซ์ 1,000+ คู่เหรียญ พร้อม Leverage & Lot Size',
    action: { kind: 'phase4', tab: 'trading' },
  },
  {
    appId: 'casino',
    nameTh: 'SiamBet888 VIP',
    icon: '🎰',
    bgClass: 'from-amber-600 to-rose-800',
    sizeMb: 540,
    categoryTh: 'ความบันเทิง',
    descTh: 'คาสิโนออนไลน์ 27 เกม บาคาร่า สล็อต รูเล็ต ไฮโล แยกกระเป๋า',
    action: { kind: 'phase4', tab: 'casino' },
  },
  {
    appId: 'sasom',
    nameTh: 'SASOM แฟชั่นแท้',
    icon: '🛍️',
    bgClass: 'from-fuchsia-500 to-purple-800',
    sizeMb: 310,
    categoryTh: 'ช้อปปิ้ง',
    descTh: 'สั่งชุดสตรีทแวร์ แบรนด์เนม และนาฬิกาหรูส่งถึงบ้าน',
    action: { kind: 'tab', tab: 'sasom' },
  },
  {
    appId: 'empire',
    nameTh: 'SiamEmpire ลงทุน',
    icon: '🏢',
    bgClass: 'from-violet-500 to-indigo-800',
    sizeMb: 360,
    categoryTh: 'ธุรกิจ',
    descTh: 'ถือหุ้นเอกชน ซื้อที่ดิน อาคารเช่า และบริหารพอร์ตอสังหาฯ',
    action: { kind: 'tab', tab: 'empire' },
  },
  {
    appId: 'shops',
    nameTh: 'MyShop เปิดร้านเอง',
    icon: '🏪',
    bgClass: 'from-orange-500 to-red-700',
    sizeMb: 260,
    categoryTh: 'ธุรกิจ',
    descTh: 'เช่าทำเลทองเปิดร้านอาหาร/คาเฟ่/บาร์ จ้างพนักงานและปรับราคา',
    action: { kind: 'tab', tab: 'shops' },
  },
  {
    appId: 'social',
    nameTh: 'SiamChat & เดท',
    icon: '💬',
    bgClass: 'from-pink-500 to-rose-700',
    sizeMb: 295,
    categoryTh: 'สังคม',
    descTh: 'แชท SMS ออกเดท แต่งงาน เลี้ยงสัตว์เลี้ยง และซื้อมือถือเรือธง',
    action: { kind: 'tab', tab: 'social' },
  },
  {
    appId: 'accounting',
    nameTh: 'สมุดบัญชีรายวัน',
    icon: '📊',
    bgClass: 'from-teal-500 to-emerald-800',
    sizeMb: 120,
    categoryTh: 'การเงิน',
    descTh: 'ดูงบกระแสเงินสด รายรับ-รายจ่าย และค่าดูแลทรัพย์สินต่อวัน',
    action: { kind: 'tab', tab: 'accounting' },
  },
];

const DEFAULT_INSTALLED_STORE_APPS = ['stocks', 'bonds', 'tax', 'sasom', 'social'];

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
  partnerFollows?: boolean;
  onTogglePartnerFollow?: () => void;
  onAdoptPet: (petId: string) => void;
  onPlayWithPet?: (petId: string) => void;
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
  onInvestCompany?: (companyId: string, amountThb: number) => void;
  onBuyLandParcel?: (parcelDefId: string) => void;
  onSellLandParcel?: (parcelId: string) => void;
  onBuyRentalBuilding?: (buildingDefId: string) => void;
  onRepairRentalBuilding?: (buildingId: string) => void;
  onLaunderCash?: (amountThb: number, channel: 'sme_front' | 'crypto_mixer') => void;
  onStartActiveCareer?: (kind: ActiveCareerKind) => void;
  onOpenCourtModal?: () => void;
  onMortgageVehicle?: (instanceId: string) => void;
  onSellVehicle?: (instanceId: string) => void;
  onMortgageProperty?: (propertyId: string) => void;
  onSellProperty?: (propertyId: string) => void;
  onRedeemMortgage?: (mortgageId: string) => void;
  onFinanceProperty?: (propertyId: string) => void;
  onPrepayLoan?: (loanId: string, amountThb: number) => void;
  onOpenStartScreen?: () => void;
  onToggleInstallApp?: (appId: string) => void;
  onOpenBackpack?: () => void;
  onTransferChecking?: (amount: number, mode: 'deposit' | 'withdraw') => void;
  onPayOverdueRent?: () => void;
  onStart3dGig?: (type: StreetGigType) => void;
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
  partnerFollows = true,
  onTogglePartnerFollow,
  onAdoptPet,
  onPlayWithPet,
  onResolveSms,
  onBuyOrEquipPhone,
  onTeleportToLandmark,
  onUpgradePcPart,
  onOpenPcDesktop: _onOpenPcDesktop,
  onLaunchLiveActivity,
  onStudyLibrary,
  onOpenCustomShop,
  onUpgradeCustomShop,
  onSetShopPriceTier,
  onCloseCustomShop,
  onRetireManually,
  onResetOrigin,
  onInvestCompany,
  onBuyLandParcel,
  onSellLandParcel,
  onBuyRentalBuilding,
  onRepairRentalBuilding,
  onLaunderCash,
  onStartActiveCareer,
  onOpenCourtModal,
  onMortgageVehicle,
  onSellVehicle,
  onMortgageProperty,
  onSellProperty,
  onRedeemMortgage,
  onFinanceProperty,
  onPrepayLoan,
  onOpenStartScreen,
  onToggleInstallApp,
  onOpenBackpack,
  onTransferChecking,
  onPayOverdueRent,
  onStart3dGig,
}) => {
  const [activeApp, setActiveApp] = useState<PhoneAppTab>(initialTab);
  const [appLoading, setAppLoading] = useState<boolean>(false);
  const [empireTab, setEmpireTab] = useState<'equity' | 'land' | 'rentals' | 'dirty'>('equity');
  const [downloadingAppId, setDownloadingAppId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);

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
  const [estateFilter, setEstateFilter] = useState<'all' | 'condo' | 'house'>('all');

  // Social sub-tabs
  const [socialTab, setSocialTab] = useState<'love' | 'sms' | 'pets' | 'phones'>('love');
  const [phoneTierFilter, setPhoneTierFilter] = useState<'all' | SmartphoneModelDef['tierTh']>('all');
  const [wallpaperId, setWallpaperId] = useState<PhoneWallpaperId>(() => {
    try {
      const saved = window.localStorage.getItem('bkk_phone_wallpaper') as PhoneWallpaperId | null;
      if (saved && PHONE_WALLPAPERS.some((w) => w.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'bangkok_night';
  });
  const handleSelectPhoneWallpaper = (id: PhoneWallpaperId) => {
    setWallpaperId(id);
    try {
      window.localStorage.setItem('bkk_phone_wallpaper', id);
    } catch {
      // ignore storage errors
    }
  };
  const [controlCenterOpen, setControlCenterOpen] = useState<boolean>(false);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [silentMode, setSilentMode] = useState<boolean>(false);
  const [recentApps, setRecentApps] = useState<PhoneAppTab[]>([]);

  const activePhone = useMemo(() => getPhoneById(state.activePhoneId), [state.activePhoneId]);
  const osProfile = useMemo(() => computeSmartphoneOsProfile(activePhone), [activePhone]);
  const activeWallpaper = useMemo(
    () => PHONE_WALLPAPERS.find((w) => w.id === wallpaperId) ?? PHONE_WALLPAPERS[0],
    [wallpaperId]
  );

  const openAppWithSpecLatency = (tab: PhoneAppTab) => {
    setControlCenterOpen(false);
    if (tab === activeApp) return;
    if (tab !== 'home') {
      setRecentApps((prev) => [tab, ...prev.filter((item) => item !== tab)].slice(0, osProfile.maxRecentApps));
    }
    if (osProfile.appLaunchDelayMs <= 0 || tab === 'home') {
      setAppLoading(false);
      setActiveApp(tab);
      return;
    }
    setAppLoading(true);
    setActiveApp(tab);
    window.setTimeout(() => setAppLoading(false), osProfile.appLaunchDelayMs);
  };
  const openPhoneShopFromOs = () => {
    setControlCenterOpen(false);
    setSocialTab('phones');
    openAppWithSpecLatency('social');
  };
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

  const installedStoreIds = useMemo(
    () => (state.installedApps && state.installedApps.length > 0 ? state.installedApps : DEFAULT_INSTALLED_STORE_APPS),
    [state.installedApps]
  );
  const installedStoreSet = useMemo(() => new Set(installedStoreIds), [installedStoreIds]);
  const phoneStorageCapGb =
    activePhone.priceThb >= 50000
      ? 1024
      : activePhone.priceThb >= 30000
      ? 512
      : activePhone.priceThb >= 15000
      ? 256
      : activePhone.priceThb >= 7000
      ? 128
      : 64;
  const usedStorageGb = useMemo(() => {
    const baseOsGb = 14.5;
    const appsMb = APP_STORE_CATALOG.filter((a) => installedStoreSet.has(a.appId)).reduce(
      (s, a) => s + a.sizeMb,
      0
    );
    return Number((baseOsGb + appsMb / 1024).toFixed(1));
  }, [installedStoreSet]);

  const handleInstallStoreApp = (appId: string) => {
    if (downloadingAppId) return;
    setDownloadingAppId(appId);
    setDownloadProgress(15);
    const stepMs = osProfile.isBudgetSlow ? 160 : 85;
    let cur = 15;
    const timer = window.setInterval(() => {
      cur = Math.min(100, cur + 28);
      setDownloadProgress(cur);
      if (cur >= 100) {
        window.clearInterval(timer);
        setDownloadingAppId(null);
        setDownloadProgress(0);
        onToggleInstallApp?.(appId);
      }
    }, stepMs);
  };

  const launchStoreApp = (app: StoreAppDef) => {
    if (app.action.kind === 'phase4') {
      onOpenPhase4(app.action.tab);
    } else if (app.action.kind === 'bag') {
      onClose();
      onOpenBackpack?.();
    } else {
      openAppWithSpecLatency(app.action.tab);
    }
  };

  const appTitles: Record<PhoneAppTab, string> = {
    home: `📱 ${activePhone.brand}`,
    appstore: '🟦 Siam App Store (โหลดแอป)',
    bank: '🏦 ธนาคาร & เครดิตสกอร์',
    sasom: '🛍️ SASOM Authentic Online',
    careers: '💼 งาน & เข้ากะเห็นฉากจริง',
    empire: '🏛️ อาณาจักรลงทุน & ฟอกเงิน',
    legal: '⚖️ กฎหมาย · หนี้ · กะงานสด',
    pc_studio: '💻 สตูดิโอคอม 10 ชิ้น & สตรีม',
    shops: '🏪 เช่าพื้นที่เปิดร้านเอง',
    accounting: '📊 งบการเงิน & บัญชีรายวัน',
    library: '📚 ห้องสมุดเมือง & ติวสอบ',
    luxury: '💎 ประมูลหรู & ธุรกิจ',
    estate: '🏠 บ้าน & อสังหาฯ 2 ชั้น',
    social: '💬 แชท · SMS · สังคม',
    venues: '🗺️ แผนที่ GPS 100 กม.',
    news: '📰 ข่าวเศรษฐกิจ & เมืองสด',
    life: '⚙️ เรียกรถ · มือถือ · ตั้งค่า',
  };

  const phoneBatteryPct = Math.max(
    14,
    Math.min(100, Math.round(99 - ((state.hour * 60 + state.minute) / 60) * (osProfile.batteryDrainPerHour * 0.42)))
  );

  const shortAppLabel: Record<PhoneAppTab, string> = {
    home: 'หน้าหลัก',
    appstore: 'App Store',
    bank: 'ธนาคาร',
    sasom: 'แฟชั่น',
    careers: 'งาน',
    empire: 'ลงทุน',
    legal: 'กฎหมาย',
    pc_studio: 'คอม',
    shops: 'ร้านค้า',
    accounting: 'บัญชี',
    library: 'ห้องสมุด',
    luxury: 'ประมูล',
    estate: 'บ้าน 3D',
    social: 'แชท/SMS',
    venues: 'แผนที่ GPS',
    news: 'ข่าวเศรษฐกิจ',
    life: 'ตั้งค่า',
  };

  return (
    <div
      data-testid="smartphone-os"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        data-testid="phone-bezel-frame"
        className={`animate-phone-slide-up w-full max-w-[410px] h-[90vh] max-h-[820px] ${activeWallpaper.bgClass} border-2 ${activePhone.frameBorderClass} rounded-[32px] shadow-2xl flex flex-col overflow-hidden relative`}
      >
        {/* Authentic Hardware Cutout & OS Status Bar */}
        <PhoneTopHardwareBar
          day={state.day}
          hour={state.hour}
          minute={state.minute}
          batteryPct={phoneBatteryPct}
          activePhone={activePhone}
          profile={osProfile}
          controlCenterOpen={controlCenterOpen}
          silentMode={silentMode}
          onToggleControlCenter={() => setControlCenterOpen((v) => !v)}
          onLockPhone={() => {
            setControlCenterOpen(false);
            setIsLocked(true);
          }}
        />

        {/* Control Center Pulldown */}
        {controlCenterOpen && (
          <PhoneControlCenterDrawer
            activePhone={activePhone}
            profile={osProfile}
            wallpaperId={wallpaperId}
            silentMode={silentMode}
            onSelectWallpaper={handleSelectPhoneWallpaper}
            onToggleSilent={() => setSilentMode((v) => !v)}
            onOpenPhoneShop={openPhoneShopFromOs}
            onClose={() => setControlCenterOpen(false)}
          />
        )}

        {/* Lock Screen Overlay (Toggleable via Lock icon) */}
        {isLocked && (
          <PhoneLockScreenOverlay
            day={state.day}
            hour={state.hour}
            minute={state.minute}
            activePhone={activePhone}
            profile={osProfile}
            unreadSmsCount={unreadSmsCount}
            pendingOrdersCount={pendingOrders.length}
            cashThb={state.cashThb}
            wallpaperClass={activeWallpaper.bgClass}
            onUnlock={() => setIsLocked(false)}
          />
        )}

        {/* Clean Standalone App Top Header */}
        <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between bg-slate-950/92 gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeApp !== 'home' && (
              <button
                type="button"
                data-testid="phone-btn-back"
                onClick={() => openAppWithSpecLatency('home')}
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-extrabold active:scale-95 shrink-0 cursor-pointer"
              >
                ◀ หน้าหลัก
              </button>
            )}
            <span className="font-extrabold text-white text-sm truncate">
              {activeApp === 'home' ? `${osProfile.osName} ${osProfile.osVersion}` : appTitles[activeApp]}
            </span>
          </div>
          <button
            type="button"
            data-testid="phone-btn-close"
            aria-label="เก็บมือถือ"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white font-bold flex items-center justify-center text-xs active:scale-95 shadow-lg shrink-0 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Main Scrollable App Body */}
        <div className={`flex-1 overflow-y-auto p-3.5 space-y-3.5 ${activeApp !== 'home' ? 'bg-[#090d16]/95' : ''}`}>
          {appLoading ? (
            <div data-testid="phone-app-loading" className="py-12 text-center space-y-3">
              <div className="w-9 h-9 mx-auto rounded-full border-2 border-cyan-400/30 border-t-cyan-300 animate-spin" />
              <div className="text-xs font-bold text-cyan-300">
                กำลังเปิดแอปบน {activePhone.brand} ({osProfile.chipName})...
              </div>
              <div className="text-[11px] text-white/60 font-mono-num">
                ความหน่วงฮาร์ดแวร์ {osProfile.appLaunchDelayMs}ms · {osProfile.refreshHz}Hz
              </div>
              {osProfile.isBudgetSlow && (
                <div className="text-[10px] text-amber-300/85">
                  อัปเกรดมือถือระดับเรือธงเพื่อเปิดแอปไวทันที 0ms และสลับแอปได้สูงสุด 8 แอป
                </div>
              )}
            </div>
          ) : (
            <>
              {/* ===================== HOME LAUNCHER ===================== */}
              {activeApp === 'home' && (
            <div className="space-y-3">
              {/* Glance Finance & Device Widget */}
              <div className="rounded-2xl bg-black/72 border border-white/15 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] text-white/60">เงินสดติดตัว</div>
                    <div className="text-xl font-extrabold font-mono-num text-emerald-400">
                      ฿{state.cashThb.toLocaleString('th-TH')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-white/60">สินทรัพย์สุทธิ</div>
                    <div className="text-xs font-extrabold text-cyan-300 font-mono-num">
                      ฿{netWorthThb.toLocaleString('th-TH')}
                    </div>
                    <div className="text-[10px] text-rose-300 font-mono-num">
                      ค่าดูแล -฿{dailyUpkeepThb.toLocaleString('th-TH')}/วัน
                    </div>
                  </div>
                </div>

                {/* Live Device Spec Strip */}
                <div className="flex items-center justify-between gap-2 text-[10px] pt-2 border-t border-white/10 text-white/75 font-mono-num">
                  <span className="truncate">
                    {osProfile.chipName} · {osProfile.ramGb}GB · {osProfile.refreshHz}Hz
                  </span>
                  <button
                    type="button"
                    data-testid="phone-home-upgrade-chip"
                    onClick={openPhoneShopFromOs}
                    className="text-amber-300 hover:text-amber-200 font-bold whitespace-nowrap cursor-pointer"
                  >
                    {osProfile.isBudgetSlow ? 'เครื่องช้า · เปลี่ยนรุ่น ▸' : `Score ${osProfile.performanceScore} ▸`}
                  </button>
                </div>
              </div>

              {/* Clean Flagship 8-App Realistic Home Grid (4 × 2) */}
              <div data-testid="phone-8-app-grid" className="grid grid-cols-4 gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="phone-app-venues"
                  onClick={() => openAppWithSpecLatency('venues')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center text-xl shadow-md">
                    🗺️
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">แผนที่ GPS</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-bank"
                  onClick={() => openAppWithSpecLatency('bank')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-xl shadow-md">
                    🏦
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">ธนาคาร</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-trading"
                  onClick={() => onOpenPhase4('trading')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-800 flex items-center justify-center text-xl shadow-md">
                    📈
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">ตลาดหุ้น</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-news"
                  onClick={() => openAppWithSpecLatency('news')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-700 flex items-center justify-center text-xl shadow-md">
                    📰
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">ข่าวเศรษฐกิจ</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-careers"
                  onClick={() => openAppWithSpecLatency('careers')}
                  className="relative flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  {unreadSmsCount > 0 && (
                    <span className="absolute top-1 right-1 px-1.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                      {unreadSmsCount}
                    </span>
                  )}
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center text-xl shadow-md">
                    💼
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">งาน & แชท</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-estate"
                  onClick={() => openAppWithSpecLatency('estate')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-700 flex items-center justify-center text-xl shadow-md">
                    🏠
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">บ้าน & อสังหาฯ</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-appstore"
                  onClick={() => openAppWithSpecLatency('appstore')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-sky-400/35 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center text-xl shadow-md">
                    📲
                  </span>
                  <span className="text-[10px] text-sky-200 font-bold truncate w-full text-center">App Store</span>
                </button>

                <button
                  type="button"
                  data-testid="phone-app-life"
                  onClick={() => openAppWithSpecLatency('life')}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-black/35 hover:bg-white/10 border border-white/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-zinc-500 to-slate-700 flex items-center justify-center text-xl shadow-md">
                    ⚙️
                  </span>
                  <span className="text-[10px] text-white font-semibold line-clamp-2 leading-tight w-full text-center">ตั้งค่า</span>
                </button>
              </div>

              {/* Downloaded & Installed Apps Section */}
              <div className="rounded-2xl bg-black/45 border border-white/10 p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] px-1">
                  <span className="text-white/75 font-bold">
                    แอปที่ติดตั้งแล้ว ({installedStoreIds.length}/{APP_STORE_CATALOG.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => openAppWithSpecLatency('appstore')}
                    className="text-sky-300 hover:text-sky-200 font-bold cursor-pointer"
                  >
                    + โหลดแอปเพิ่ม ▸
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {APP_STORE_CATALOG.filter((app) => installedStoreSet.has(app.appId)).map((app) => (
                    <button
                      key={app.appId}
                      type="button"
                      data-testid={`phone-installed-${app.appId}`}
                      onClick={() => launchStoreApp(app)}
                      className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 active:scale-95 cursor-pointer"
                    >
                      <span
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${app.bgClass} flex items-center justify-center text-lg shadow`}
                      >
                        {app.icon}
                      </span>
                      <span className="text-[9px] text-white/95 font-semibold truncate w-full text-center">
                        {app.nameTh}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Market & City Ticker Preview Card */}
              <button
                type="button"
                onClick={() => openAppWithSpecLatency('news')}
                className="w-full text-left rounded-2xl bg-slate-950/75 hover:bg-slate-900/90 border border-white/15 p-3 space-y-1 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className="text-amber-300">ข่าวด่วนเศรษฐกิจ · วันที่ {state.day}</span>
                  <span className="text-emerald-400 font-mono-num">SET +{(0.4 + (state.day % 5) * 0.35).toFixed(2)}%</span>
                </div>
                <p className="text-[11px] text-white/85 line-clamp-2">
                  ทางด่วนโทลล์เวย์ 8 ด่านเปิดระบบ Easy Pass เต็มรูปแบบ ขณะที่ราคาบ้านเดี่ยว 2 ชั้นย่านชานเมืองและพูลวิลล่าชายทะเลปรับตัวขึ้นรับดีมานด์ใหม่
                </p>
              </button>
            </div>
          )}

          {/* ===================== APP STORE (INSTALL / UNINSTALL APPS) ===================== */}
          {activeApp === 'appstore' && (
            <div data-testid="phone-appstore-view" className="space-y-3">
              <div className="rounded-2xl bg-slate-900/90 border border-sky-400/30 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-sky-300">📲 Siam App Store</span>
                  <span className="font-mono text-[11px] text-slate-300">
                    พื้นที่เครื่อง {usedStorageGb} / {phoneStorageCapGb} GB
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-cyan-400"
                    style={{ width: `${Math.min(100, (usedStorageGb / phoneStorageCapGb) * 100)}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  ดาวน์โหลดแอปหุ้น พันธบัตร ยื่นภาษี คริปโต คาสิโน หรือแอปธุรกิจลงเครื่อง (ความเร็วโหลดตามสเปกมือถือ)
                </div>
              </div>

              <div className="space-y-2">
                {APP_STORE_CATALOG.map((app) => {
                  const isInstalled = installedStoreSet.has(app.appId);
                  const isDownloading = downloadingAppId === app.appId;
                  return (
                    <div
                      key={app.appId}
                      data-testid={`appstore-row-${app.appId}`}
                      className="p-3 rounded-2xl bg-slate-900/85 border border-white/10 flex items-center gap-3"
                    >
                      <span
                        className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${app.bgClass} flex items-center justify-center text-xl shrink-0 shadow`}
                      >
                        {app.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-white truncate">{app.nameTh}</span>
                          <span className="text-[9px] text-slate-400 font-mono shrink-0">{app.sizeMb} MB</span>
                        </div>
                        <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{app.descTh}</div>
                        {isDownloading && (
                          <div className="mt-1.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-sky-400 transition-all duration-100"
                              style={{ width: `${downloadProgress}%` }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        {isInstalled ? (
                          <>
                            <button
                              type="button"
                              onClick={() => launchStoreApp(app)}
                              className="px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-extrabold cursor-pointer"
                            >
                              เปิดแอป
                            </button>
                            <button
                              type="button"
                              data-testid={`appstore-uninstall-${app.appId}`}
                              onClick={() => onToggleInstallApp?.(app.appId)}
                              className="px-3 py-1 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white/80 hover:text-white text-[10px] font-bold cursor-pointer"
                            >
                              ลบออก
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            data-testid={`appstore-install-${app.appId}`}
                            disabled={Boolean(downloadingAppId)}
                            onClick={() => handleInstallStoreApp(app.appId)}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                          >
                            {isDownloading ? `${downloadProgress}%` : 'รับฟรี'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== APP 1: UNIFIED THB BANKING ===================== */}
          {activeApp === 'bank' && (
            <div className="space-y-3.5">
              {state.bank.accountFrozen && (
                <div
                  data-testid="bank-frozen-banner"
                  className="rounded-xl bg-rose-950/80 border border-rose-400/60 px-3 py-2 text-[11px] font-bold text-rose-200"
                >
                  ❄️ บัญชีธนาคารโดนศาลอายัด (ฝาก/ถอน/กู้ถูกระงับ — คืนหนี้หรือใช้ตู้เซฟลับได้)
                </div>
              )}
              {/* Rent Overdue / Utilities Cut Alert */}
              {((state.bank.rentOverdueDays ?? 0) > 0 || state.bank.utilitiesCut) && (
                <div className="rounded-xl bg-rose-950/90 border border-rose-400/60 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="text-[10px] font-bold text-rose-200 leading-tight">
                    {state.bank.utilitiesCut
                      ? '⚡ ถูกตัดน้ำ-ตัดไฟแล้ว! (ค้างค่าเช่า 2/3 วัน — พลังจำกัด 55%)'
                      : `⚠️ ค้างค่าเช่า ${state.bank.rentOverdueDays}/3 วัน (+ค่าปรับ ฿500/วัน)`}
                  </div>
                  {onPayOverdueRent && (
                    <button
                      type="button"
                      data-testid="bank-btn-pay-rent"
                      onClick={onPayOverdueRent}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#090d16] text-[10px] font-extrabold shrink-0 cursor-pointer"
                    >
                      เคลียร์บิลด่วน
                    </button>
                  )}
                </div>
              )}

              {/* Crystal-Clear THB Buckets (Cash vs PromptPay Checking vs Savings) */}
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/30 p-2.5">
                  <div className="text-[10px] text-emerald-300/80">1. เงินสดติดตัว (Cash)</div>
                  <div className="text-sm font-extrabold text-emerald-300">฿{state.cashThb.toLocaleString('th-TH')}</div>
                </div>
                <div className="rounded-2xl bg-cyan-950/45 border border-cyan-400/35 p-2.5">
                  <div className="text-[10px] text-cyan-300/85">2. พร้อมเพย์ (Checking)</div>
                  <div data-testid="bank-checking-balance" className="text-sm font-extrabold text-cyan-300">
                    ฿{(state.bank.checkingThb ?? 0).toLocaleString('th-TH')}
                  </div>
                </div>
                <div className="rounded-2xl bg-sky-950/40 border border-sky-500/30 p-2.5">
                  <div className="text-[10px] text-sky-300/80">3. บัญชีออมทรัพย์ (Savings)</div>
                  <div className="text-sm font-extrabold text-sky-300">฿{state.bank.savingsThb.toLocaleString('th-TH')}</div>
                </div>
                <div className="rounded-2xl bg-rose-950/40 border border-rose-500/30 p-2.5">
                  <div className="text-[10px] text-rose-300/80">4. หนี้สินรวม</div>
                  <div className="text-sm font-extrabold text-rose-300">฿{totalDebtThb.toLocaleString('th-TH')}</div>
                </div>
              </div>

              {/* Quick Cash <-> PromptPay Checking Transfer */}
              {onTransferChecking && (
                <div className="rounded-xl bg-slate-900/75 border border-cyan-400/25 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-cyan-200 font-bold">
                    <span>📲 โอนเงินสด ↔ พร้อมเพย์ (แยกบัญชีจริง)</span>
                    <span className="font-mono-num text-white/60">พอร์ตลงทุน ฿{extraPortfolioThb.toLocaleString('th-TH')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="bank-checking-deposit"
                      onClick={() => onTransferChecking(Math.min(Math.max(0, state.cashThb), 5000), 'deposit')}
                      className="py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/40 text-cyan-100 text-[10px] font-extrabold cursor-pointer"
                    >
                      ฝาก ฿5,000 เข้าพร้อมเพย์
                    </button>
                    <button
                      type="button"
                      data-testid="bank-checking-withdraw"
                      onClick={() => onTransferChecking(Math.min(state.bank.checkingThb ?? 0, 5000), 'withdraw')}
                      className="py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/40 text-emerald-100 text-[10px] font-extrabold cursor-pointer"
                    >
                      ถอน ฿5,000 เป็นเงินสด
                    </button>
                  </div>
                </div>
              )}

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

              {/* Macro Economy Banner */}
              {(() => {
                const macro = getMacroSnapshotForDay(state.day);
                const regimeColor =
                  macro.regimeId === 'stimulus_boom'
                    ? 'border-emerald-400/35 bg-emerald-950/35'
                    : macro.regimeId === 'inflation_hike'
                    ? 'border-amber-400/35 bg-amber-950/35'
                    : macro.regimeId === 'slowdown'
                    ? 'border-rose-400/35 bg-rose-950/35'
                    : 'border-cyan-400/35 bg-cyan-950/35';
                return (
                  <div
                    data-testid="bank-macro-banner"
                    className={`rounded-2xl border p-3 space-y-1.5 ${regimeColor}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-white">
                        🌐 วัฏจักรเศรษฐกิจ: {macro.labelTh}
                      </span>
                      <span className="text-[10px] font-mono-num text-white/60">Day {state.day}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num text-[10px]">
                      <div className="rounded-lg bg-black/35 px-1.5 py-1">
                        <div className="text-white/55">ดอกเบี้ยนโยบาย</div>
                        <div className="font-extrabold text-cyan-300">{macro.policyRatePct.toFixed(2)}%</div>
                      </div>
                      <div className="rounded-lg bg-black/35 px-1.5 py-1">
                        <div className="text-white/55">เงินเฟ้อ</div>
                        <div className="font-extrabold text-amber-300">{macro.inflationPct.toFixed(1)}%</div>
                      </div>
                      <div className="rounded-lg bg-black/35 px-1.5 py-1">
                        <div className="text-white/55">ออมทรัพย์ APY</div>
                        <div className="font-extrabold text-emerald-300">{macro.savingsApyPct.toFixed(1)}%</div>
                      </div>
                    </div>
                    <div className="text-[9.5px] text-white/65 leading-snug">{macro.descTh}</div>
                  </div>
                );
              })()}

              {/* Active Amortized Installment Loans */}
              <div
                data-testid="bank-installment-loans"
                className="rounded-2xl bg-slate-900/85 border border-sky-400/25 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-sky-300">
                    🏠 สินเชื่อผ่อนชำระบ้าน/ทรัพย์สิน ({(state.installmentLoans ?? []).length})
                  </span>
                  <span className="text-[10px] font-mono-num text-white/60">
                    หนี้คงเหลือ ฿
                    {(state.installmentLoans ?? [])
                      .reduce((s, l) => s + l.principalRemainingThb, 0)
                      .toLocaleString('th-TH')}
                  </span>
                </div>
                {(state.installmentLoans ?? []).length === 0 ? (
                  <div className="text-[10px] text-white/50 py-1">
                    ไม่มีสัญญาสินเชื่อผ่อนชำระ — สามารถเลือก "ผ่อนดาวน์ 20%" ได้ในแอปอสังหาริมทรัพย์
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(state.installmentLoans ?? []).map((loan) => {
                      const paidPct = Math.max(
                        0,
                        Math.min(100, (1 - loan.principalRemainingThb / Math.max(1, loan.principalOriginalThb)) * 100)
                      );
                      const prepayAmt = Math.min(state.cashThb, loan.principalRemainingThb);
                      return (
                        <div key={loan.loanId} className="rounded-xl bg-black/40 border border-white/10 p-2.5 space-y-1.5 text-[10px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-white truncate">{loan.assetNameTh}</span>
                            {loan.missedPayments > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 font-bold shrink-0">
                                ค้าง {loan.missedPayments}/3 งวด
                              </span>
                            ) : (
                              <span className="text-sky-300 font-mono-num shrink-0">APR {loan.annualAprPct}%</span>
                            )}
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                              style={{ width: `${paidPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between font-mono-num text-white/65">
                            <span>เหลือ ฿{loan.principalRemainingThb.toLocaleString('th-TH')}</span>
                            <span>งวดละ ฿{loan.monthlyPaymentThb.toLocaleString('th-TH')} (ครบ Day {loan.nextDueDay})</span>
                          </div>
                          <button
                            type="button"
                            disabled={prepayAmt <= 0}
                            onClick={() => onPrepayLoan?.(loan.loanId, prepayAmt)}
                            className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-[#06110d] font-extrabold text-[10px] cursor-pointer"
                          >
                            {prepayAmt >= loan.principalRemainingThb
                              ? `ปิดยอดทั้งหมด ฿${loan.principalRemainingThb.toLocaleString('th-TH')}`
                              : `โปะหนี้ตามเงินสด ฿${prepayAmt.toLocaleString('th-TH')}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 7-Day Cashflow Dashboard */}
              <div
                data-testid="bank-cashflow-chart"
                className="rounded-2xl bg-slate-900/85 border border-white/10 p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-emerald-300">📊 กระแสเงินสด 7 วันล่าสุด</span>
                  {(() => {
                    const last7 = (state.cashflowHistory ?? []).slice(-7);
                    const net = last7.reduce(
                      (s, d) => s + d.incomeThb + d.tradingNetThb + d.gamblingNetThb - d.expenseThb - d.loanPaidThb - d.taxPaidThb,
                      0
                    );
                    return (
                      <span className={`text-[10px] font-mono-num font-bold ${net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        สุทธิ {net >= 0 ? '+' : ''}฿{net.toLocaleString('th-TH')}
                      </span>
                    );
                  })()}
                </div>
                {(() => {
                  const last7 = (state.cashflowHistory ?? []).slice(-7);
                  if (last7.length === 0) {
                    return (
                      <div className="text-[10px] text-white/45 py-2 text-center">
                        Day 1 — ข้อมูลกราฟรายรับ-รายจ่ายจะเริ่มบันทึกเมื่อเข้านอนขึ้นวันใหม่
                      </div>
                    );
                  }
                  const maxBar = Math.max(
                    100,
                    ...last7.map((d) => Math.max(d.incomeThb, d.expenseThb + d.loanPaidThb + d.taxPaidThb))
                  );
                  return (
                    <div className="grid grid-cols-7 gap-1 items-end h-16 pt-2 px-1 bg-black/30 rounded-xl">
                      {last7.map((d) => {
                        const incH = Math.max(4, Math.round((d.incomeThb / maxBar) * 44));
                        const exp = d.expenseThb + d.loanPaidThb + d.taxPaidThb;
                        const expH = Math.max(exp > 0 ? 4 : 2, Math.round((exp / maxBar) * 44));
                        return (
                          <div key={d.day} className="flex flex-col items-center gap-0.5">
                            <div className="flex items-end gap-0.5 h-11">
                              <div className="w-1.5 rounded-t bg-emerald-400/90" style={{ height: `${incH}px` }} title={`รับ ฿${d.incomeThb}`} />
                              <div className="w-1.5 rounded-t bg-rose-400/90" style={{ height: `${expH}px` }} title={`จ่าย ฿${exp}`} />
                            </div>
                            <span className="text-[8px] font-mono-num text-white/50">D{d.day}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Standalone Web Wallets Quick Status */}
              <div className="grid grid-cols-2 gap-2 font-mono-num">
                <button
                  type="button"
                  data-testid="bank-open-siamexpro"
                  onClick={() => onOpenPhase4('trading')}
                  className="rounded-xl bg-cyan-950/40 border border-cyan-400/30 p-2.5 text-left hover:bg-cyan-900/40 cursor-pointer"
                >
                  <div className="text-[10px] text-cyan-300 font-bold">📈 เว็บ SiamExPro.io</div>
                  <div className="text-xs font-extrabold text-white">
                    ฿{(state.exchangeWalletThb ?? 0).toLocaleString('th-TH')}
                  </div>
                  <div className="text-[9px] text-cyan-200/70">1,000+ เหรียญ · ฝาก/ถอนแยก</div>
                </button>
                <button
                  type="button"
                  data-testid="bank-open-siambet"
                  onClick={() => onOpenPhase4('casino')}
                  className="rounded-xl bg-amber-950/40 border border-amber-400/30 p-2.5 text-left hover:bg-amber-900/40 cursor-pointer"
                >
                  <div className="text-[10px] text-amber-300 font-bold">🎰 เว็บ SiamBet888.com</div>
                  <div className="text-xs font-extrabold text-white">
                    ฿{(state.casinoWalletThb ?? 0).toLocaleString('th-TH')}
                  </div>
                  <div className="text-[9px] text-amber-200/70">คาสิโน 27 เกม · ฝาก/ถอนแยก</div>
                </button>
              </div>

              {/* Direct Mortgage & Resale Asset Desk (จำนอง/ไถ่ถอน/ขายรถและบ้านได้เลย!) */}
              <div
                data-testid="bank-asset-mortgage-desk"
                className="rounded-2xl bg-slate-900/90 border border-amber-400/30 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold text-amber-300">
                    🏦 โต๊ะจำนอง &amp; ขายบ้าน/รถด่วน (รับเงินสดทันที)
                  </div>
                  <span className="text-[10px] font-mono-num text-white/60">
                    ติดจำนอง {(state.mortgagedAssets ?? []).length} รายการ
                  </span>
                </div>

                {/* Active Mortgages (Redeemable anytime) */}
                {(state.mortgagedAssets ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    {(state.mortgagedAssets ?? []).map((m) => (
                      <div
                        key={m.mortgageId}
                        className="p-2 rounded-xl bg-rose-950/40 border border-rose-400/30 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-rose-200 truncate">
                            {m.assetKind === 'vehicle' ? '🚗' : '🏠'} ติดจำนอง: {m.assetNameTh}
                          </div>
                          <div className="text-[10px] font-mono-num text-white/65">
                            ยอดไถ่ถอน: ฿{m.redeemCostThb.toLocaleString('th-TH')}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`redeem-mortgage-${m.mortgageId}`}
                          disabled={state.cashThb < m.redeemCostThb}
                          onClick={() => onRedeemMortgage?.(m.mortgageId)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#06110d] font-extrabold text-[10px] shrink-0 cursor-pointer"
                        >
                          ไถ่ถอนคืน
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Owned Cars: Direct Mortgage (65%) or Instant Sell (75%) */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-white/65">รถยนต์ในโรงรถ ({state.vehicles.length} คัน)</div>
                  {state.vehicles.length === 0 ? (
                    <div className="text-[10px] text-white/45">ยังไม่มีรถในโรงรถ</div>
                  ) : (
                    state.vehicles.map((veh) => {
                      const isMort = (state.mortgagedAssets ?? []).some(
                        (m) => m.assetKind === 'vehicle' && m.assetRefId === veh.instanceId
                      );
                      return (
                        <div
                          key={veh.instanceId}
                          className="p-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white truncate">🚗 {veh.nameTh}</div>
                            <div className="text-[10px] text-white/55">
                              สภาพ {Math.round(veh.health)}% {isMort ? '· ติดจำนอง' : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              data-testid={`mortgage-car-${veh.instanceId}`}
                              disabled={isMort}
                              onClick={() => onMortgageVehicle?.(veh.instanceId)}
                              className="px-2 py-1 rounded-lg bg-amber-400/90 hover:bg-amber-300 disabled:opacity-35 text-[#090d16] text-[10px] font-extrabold cursor-pointer"
                            >
                              จำนอง 65%
                            </button>
                            <button
                              type="button"
                              data-testid={`sell-car-${veh.instanceId}`}
                              disabled={isMort}
                              onClick={() => onSellVehicle?.(veh.instanceId)}
                              className="px-2 py-1 rounded-lg bg-rose-500/90 hover:bg-rose-400 disabled:opacity-35 text-white text-[10px] font-extrabold cursor-pointer"
                            >
                              ขาย 75%
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Owned Houses/Condos: Direct Mortgage (70%) or Instant Sell (85%) */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-white/65">
                    โฉนดบ้าน/คอนโดที่ถือกรรมสิทธิ์ ({state.realEstates.filter((p) => p.owned).length} หลัง)
                  </div>
                  {state.realEstates.filter((p) => p.owned).length === 0 ? (
                    <div className="text-[10px] text-white/45">
                      ยังไม่มีโฉนดซื้อขาด (ซื้อขาดในแอปอสังหาฯ แล้วนำมาจำนองหรือขายได้ทันที)
                    </div>
                  ) : (
                    state.realEstates
                      .filter((p) => p.owned)
                      .map((prop) => {
                        const isMort = (state.mortgagedAssets ?? []).some(
                          (m) => m.assetKind === 'property' && m.assetRefId === prop.propertyId
                        );
                        return (
                          <div
                            key={prop.propertyId}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-white truncate">🏠 {prop.nameTh}</div>
                              <div className="text-[10px] text-white/55">{isMort ? 'ติดจำนองโฉนด' : 'โฉนดปลอดภาระ'}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                data-testid={`mortgage-prop-${prop.propertyId}`}
                                disabled={isMort}
                                onClick={() => onMortgageProperty?.(prop.propertyId)}
                                className="px-2 py-1 rounded-lg bg-amber-400/90 hover:bg-amber-300 disabled:opacity-35 text-[#090d16] text-[10px] font-extrabold cursor-pointer"
                              >
                                จำนอง 70%
                              </button>
                              <button
                                type="button"
                                data-testid={`sell-prop-${prop.propertyId}`}
                                disabled={isMort}
                                onClick={() => onSellProperty?.(prop.propertyId)}
                                className="px-2 py-1 rounded-lg bg-rose-500/90 hover:bg-rose-400 disabled:opacity-35 text-white text-[10px] font-extrabold cursor-pointer"
                              >
                                ขาย 85%
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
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
                          <GarmentPreviewSvg item={item} size={44} />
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
                          <GarmentPreviewSvg item={item} size={36} />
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
              {/* Real 3D Open-World Active Driving Jobs & Touge Time Attack */}
              {onStart3dGig && (
                <div className="rounded-2xl bg-gradient-to-br from-cyan-950/80 to-slate-900 border border-cyan-400/35 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-extrabold text-cyan-200">🏎️ งานขับ 3D Open-World & Touge</div>
                    <span className="text-[9px] font-mono-num text-emerald-300">
                      โบนัสสกิลขับ ×{(1 + ((state.skills?.driving ?? 10) / 100) * 0.45).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      data-testid="career-btn-3d-delivery"
                      onClick={() => onStart3dGig('delivery_3d')}
                      className="py-2 px-1 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/40 text-emerald-100 text-[10px] font-extrabold cursor-pointer active:scale-95"
                    >
                      🛵 ไรเดอร์ 3D
                      <div className="text-[8px] font-normal text-emerald-200/80">รับ→ส่ง</div>
                    </button>
                    <button
                      type="button"
                      data-testid="career-btn-3d-taxi"
                      onClick={() => onStart3dGig('taxi_vip_3d')}
                      className="py-2 px-1 rounded-xl bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-amber-100 text-[10px] font-extrabold cursor-pointer active:scale-95"
                    >
                      🚕 แท็กซี่ VIP
                      <div className="text-[8px] font-normal text-amber-200/80">2 จุด 3D</div>
                    </button>
                    <button
                      type="button"
                      data-testid="career-btn-3d-touge"
                      onClick={() => onStart3dGig('touge_time_attack')}
                      className="py-2 px-1 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-100 text-[10px] font-extrabold cursor-pointer active:scale-95"
                    >
                      ⛰️ Touge 8 โค้ง
                      <div className="text-[8px] font-normal text-rose-200/80">จับเวลา</div>
                    </button>
                  </div>
                </div>
              )}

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
                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/25 space-y-2">
                  <div className="text-[11px] text-sky-200 leading-relaxed">
                    💻 หน้าจอ <span className="font-bold text-white">BangkokOS 11</span> ใช้งานได้เฉพาะบนโต๊ะคอมพิวเตอร์ในบ้าน 3D (เดินไปหน้าโต๊ะคอมแล้วกด <span className="font-bold text-amber-300">E</span>)
                  </div>
                  <button
                    type="button"
                    data-testid="phone-btn-open-pc-os"
                    onClick={onEnterHome}
                    className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#090d16] font-extrabold text-xs cursor-pointer active:scale-95"
                  >
                    🏠 เข้าบ้านไปนั่งหน้าโต๊ะคอม 3D (กด E เปิด BangkokOS 11)
                  </button>
                </div>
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
                    <div className="space-y-2.5">
                      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-teal-950/60 to-slate-900/80 border border-teal-400/25 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-white">ยังไม่ได้เปิดร้านค้าส่วนตัว</div>
                          <div className="text-[10px] text-white/65">เลือกทำเลฮิตในกรุงเทพฯ – ไมอามีเพื่อดูค่าเช่า & กดเช่าทันที</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShopTab('open_new')}
                          className="shrink-0 px-3 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#090d16] text-[11px] font-extrabold cursor-pointer active:scale-95"
                        >
                          เปิดร้านใหม่
                        </button>
                      </div>
                      <div className="text-[10px] font-bold text-white/55 px-1">📍 ทำเลว่างพร้อมให้เช่า ({RENTABLE_LOCATIONS.length} แห่ง)</div>
                      <div className="space-y-2">
                        {RENTABLE_LOCATIONS.map((l) => (
                          <button
                            key={l.locationId}
                            type="button"
                            onClick={() => {
                              setSelectedLocId(l.locationId);
                              setShopTab('open_new');
                            }}
                            className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-teal-500/10 border border-white/10 hover:border-teal-400/35 transition cursor-pointer active:scale-[0.99]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-xs font-extrabold text-white truncate">{l.nameTh}</div>
                              <span className="shrink-0 text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/25">
                                {l.districtTh}
                              </span>
                            </div>
                            <div className="text-[10px] text-white/60 mt-0.5">{l.vibeTh}</div>
                            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-num">
                              <span className="text-amber-300">มัดจำ ฿{l.depositThb.toLocaleString('th-TH')} · ค่าเช่า ฿{l.dailyRentThb.toLocaleString('th-TH')}/วัน</span>
                              <span className="text-emerald-300 font-bold">คนเดิน ×{l.trafficMult.toFixed(1)} →</span>
                            </div>
                          </button>
                        ))}
                      </div>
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
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'all', label: 'ทั้งหมด' },
                      { id: 'condo', label: 'ห้องพัก/คอนโด' },
                      { id: 'house', label: 'บ้านเดี่ยว/วิลล่า' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEstateFilter(f.id)}
                        className={`py-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                          estateFilter === f.id
                            ? 'bg-cyan-500/25 border border-cyan-400/60 text-cyan-200'
                            : 'bg-white/5 border border-white/10 text-white/70'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {REAL_ESTATE_CATALOG.filter((prop) => {
                    const isHouse =
                      prop.tier === 'villa' ||
                      prop.tier === 'mansion' ||
                      prop.propertyId.includes('townhome') ||
                      prop.propertyId.includes('house');
                    if (estateFilter === 'house') return isHouse;
                    if (estateFilter === 'condo') return !isHouse;
                    return true;
                  }).map((prop) => {
                    const ownedRec = state.realEstates.find((p) => p.propertyId === prop.propertyId);
                    const isCurrent = state.currentPropertyId === prop.propertyId;
                    return (
                      <div key={prop.propertyId} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white">{prop.nameTh}</div>
                            <div className="text-[10px] text-white/60">
                              {prop.roomsCount} ห้อง · เช่า ฿{prop.monthlyRentThb.toLocaleString('th-TH')}/ด. · ซื้อขาด ฿{prop.buyPriceThb.toLocaleString('th-TH')}
                            </div>
                          </div>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-300 text-[9px] font-black shrink-0">
                              กำลังพักอยู่
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ownedRec ? (
                            <>
                              {!isCurrent && (
                                <button
                                  type="button"
                                  onClick={() => onRentOrBuyProperty(prop.propertyId, 'move_in')}
                                  className="flex-1 py-1.5 rounded-xl bg-sky-500 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                                >
                                  ย้ายเข้าพัก
                                </button>
                              )}
                              {ownedRec.owned && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onMortgageProperty?.(prop.propertyId)}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-400 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                                  >
                                    จำนอง 70%
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSellProperty?.(prop.propertyId)}
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
                                  >
                                    ขาย 85%
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="w-full space-y-1.5">
                              <div className="flex gap-1.5">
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
                              </div>
                              {prop.buyPriceThb > 0 && (() => {
                                const macro = getMacroSnapshotForDay(state.day);
                                const creditScore = state.bank.creditScore ?? 680;
                                const scoreAdj = creditScore < 650 ? 2.5 : creditScore >= 750 ? -0.8 : 0;
                                const apr = Number(Math.max(2.5, macro.policyRatePct + macro.loanAprSpreadPct + scoreAdj).toFixed(2));
                                const downThb = Math.round(prop.buyPriceThb * 0.2);
                                const principal = prop.buyPriceThb - downThb;
                                const terms = computeAmortizedLoanTerms(principal, apr, 36);
                                return (
                                  <button
                                    type="button"
                                    data-testid={`estate-finance-${prop.propertyId}`}
                                    onClick={() => onFinanceProperty?.(prop.propertyId)}
                                    className="w-full py-1.5 px-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[10px] font-extrabold cursor-pointer flex items-center justify-between gap-2"
                                  >
                                    <span>🏦 ผ่อนดาวน์ 20% (฿{downThb.toLocaleString('th-TH')})</span>
                                    <span className="font-mono-num text-sky-300">
                                      ฿{terms.monthlyPaymentThb.toLocaleString('th-TH')}/ด. · {apr}%
                                    </span>
                                  </button>
                                );
                              })()}
                            </div>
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
                      {onTogglePartnerFollow && (
                        <button
                          type="button"
                          data-testid="btn-toggle-partner-follow"
                          onClick={onTogglePartnerFollow}
                          className={`w-full py-1.5 rounded-xl text-[10px] font-extrabold cursor-pointer border ${
                            partnerFollows
                              ? 'bg-slate-800/90 border-white/15 text-slate-200 hover:bg-slate-700'
                              : 'bg-pink-500/25 border-pink-400/50 text-pink-100 hover:bg-pink-500/35'
                          }`}
                        >
                          {partnerFollows
                            ? '🏠 ให้แฟนรออยู่ที่บ้าน (เลิกเดินตามในเมือง)'
                            : '🚶 ชวนแฟนออกมาเดินเที่ยวด้วยกัน'}
                        </button>
                      )}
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
                      <div key={pet.petId} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-white">{pet.emoji} {pet.nameTh}</div>
                          <div className="text-[10px] text-amber-300">ความสุข +{pet.happinessBonus} · คลายเครียด</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {owned && onPlayWithPet && (
                            <button
                              type="button"
                              data-testid={`pet-play-${pet.petId}`}
                              onClick={() => onPlayWithPet(pet.petId)}
                              className="px-2.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#090d16] text-[11px] font-extrabold cursor-pointer active:scale-95"
                            >
                              🐾 เล่นด้วย
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={owned}
                            onClick={() => onAdoptPet(pet.petId)}
                            className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#090d16] disabled:bg-emerald-500/20 disabled:text-emerald-300 text-[11px] font-extrabold cursor-pointer"
                          >
                            {owned ? 'เลี้ยงแล้ว ✓' : `฿${pet.priceThb.toLocaleString('th-TH')}`}
                          </button>
                        </div>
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
                จุดหมายสำคัญทั้งหมดในโลกเปิด <strong>100 กม. × 100 กม.</strong> — กดนำทางเพื่อขับรถไปจอดหน้าร้าน 3D จริง หรือเข้าคาสิโน/ตลาดหุ้นได้ทันที
              </div>
              {MEGA_LANDMARKS.map((lm) => {
                const mappedAction = mapMegaLandmarkToCityAction(lm.action);
                return (
                  <div
                    key={lm.id}
                    className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {getMegaLandmarkIcon(lm.action)} {lm.nameTh}
                      </div>
                      <div className="text-[10px] text-cyan-300/80 font-mono-num truncate">
                        {lm.districtTh} · ({lm.x.toLocaleString('en-US')}, {lm.z.toLocaleString('en-US')})
                      </div>
                      <div className="text-[10px] text-white/60 truncate">{lm.subtitleTh}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {lm.action === 'casino' && (
                        <button
                          type="button"
                          data-testid="venue-open-casino-direct"
                          onClick={() => onOpenPhase4('casino')}
                          className="px-2.5 py-2 rounded-xl bg-amber-400 text-[#090d16] text-[10px] font-black cursor-pointer active:scale-95"
                        >
                          เข้าเล่น
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`venue-go-${lm.id}`}
                        onClick={() => onTeleportToLandmark(lm.x, lm.z, lm.nameTh, mappedAction)}
                        className="px-3 py-2 rounded-xl bg-rose-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95"
                      >
                        ปักหมุดนำทาง
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===================== APP 8: 6 SKILLS, LIFE TIMELINE, 9 THAI LIFE ORIGINS & MANUAL SANDBOX ENDING ===================== */}
          {activeApp === 'life' && (
            <div className="space-y-3">
              {/* 6 Persistent Sims Skills */}
              <div
                data-testid="life-skills-panel"
                className="p-3.5 rounded-2xl bg-slate-900/90 border border-cyan-400/30 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold text-cyan-200">🎯 6 ทักษะชีวิต (Sims Skills Lv 1–10)</div>
                  <span className="text-[9px] font-mono-num text-white/60">อารมณ์ช่วยคูณ XP</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {(() => {
                    const sk = getPlayerSkills(state);
                    return ALL_SKILL_KEYS.map((key) => {
                      const meta = SKILL_META[key];
                      const xp = sk[key];
                      const lv = computeSkillLevel(xp);
                      return (
                        <div key={key} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-white">
                              {meta.icon} {meta.labelTh}
                            </span>
                            <span className="font-mono-num font-extrabold text-amber-300">
                              Lv.{lv} <span className="text-white/50 font-normal">({xp}/100)</span>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${meta.colorClass}`}
                              style={{ width: `${Math.max(4, Math.min(100, xp))}%` }}
                            />
                          </div>
                          <div className="text-[8.5px] text-white/55">{meta.perkSummaryTh}</div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* BitLife Life Timeline & Pending Consequences & NPC Memory */}
              <div
                data-testid="life-timeline-panel"
                className="p-3.5 rounded-2xl bg-slate-900/90 border border-amber-400/30 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-amber-200">📖 ไทม์ไลน์ชีวิต (Life Timeline)</div>
                  <div className="flex items-center gap-1.5">
                    {(state.pendingConsequences?.length ?? 0) > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[9px] font-bold text-rose-200">
                        รอผล {state.pendingConsequences!.length} เรื่อง
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="life-btn-sleep-day"
                      onClick={() => {
                        onClose();
                        onSleepDay();
                      }}
                      className="px-2 py-1 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-[9px] font-extrabold cursor-pointer active:scale-95"
                    >
                      🌙 นอนข้ามวัน
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {(state.lifeTimeline ?? []).length === 0 ? (
                    <div className="text-[10px] text-white/50">ยังไม่มีบันทึกเหตุการณ์ — นอนข้ามวันเพื่อเจอเรื่องราวชีวิต!</div>
                  ) : (
                    (state.lifeTimeline ?? []).slice(0, 12).map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2 rounded-xl bg-white/5 border border-white/8 text-[10px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">
                            {entry.icon} {entry.titleTh}
                          </span>
                          <span className="text-[9px] font-mono-num text-amber-300 shrink-0">วัน {entry.day}</span>
                        </div>
                        <div className="text-[9px] text-white/65 leading-snug">{entry.detailTh}</div>
                      </div>
                    ))
                  )}
                </div>

                {Object.keys(state.npcRelationships ?? {}).length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <div className="text-[10px] font-extrabold text-pink-200">🤝 ความสัมพันธ์ & ความทรงจำ NPC</div>
                    {Object.values(state.npcRelationships ?? {}).map((npc) => (
                      <div
                        key={npc.npcId}
                        className="p-2 rounded-xl bg-white/5 border border-white/8 flex items-center justify-between gap-2 text-[9px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {npc.avatarEmoji} {npc.nameTh} <span className="text-white/50">({npc.roleTh})</span>
                          </div>
                          <div className="text-white/60 truncate">{npc.memoryNoteTh}</div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div className="text-emerald-300">เชื่อใจ {npc.trust}%</div>
                          {npc.grudge > 0 && <div className="text-rose-300">เคือง {npc.grudge}%</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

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
                {onOpenStartScreen && (
                  <button
                    type="button"
                    data-testid="life-btn-start-screen"
                    onClick={onOpenStartScreen}
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs cursor-pointer active:scale-95"
                  >
                    🎮 หน้าเมนูเริ่มเกม / แต่งตัวละคร
                  </button>
                )}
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

          {/* ===================== APP: INVESTMENT EMPIRE & DIRTY CASH ===================== */}
          {!appLoading && activeApp === 'empire' && (
            <div className="space-y-3" data-testid="phone-view-empire">
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['equity', 'หุ้น SME'],
                    ['land', 'ที่ดิน'],
                    ['rentals', 'ตึกเช่า'],
                    ['dirty', 'เงินเทา'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEmpireTab(k)}
                    className={`py-2 rounded-xl text-[11px] font-extrabold cursor-pointer ${
                      empireTab === k ? 'bg-amber-400 text-[#090d16]' : 'bg-white/5 text-white/75'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {empireTab === 'equity' && (
                <div className="space-y-2">
                  <div className="text-[11px] text-white/70">
                    ลงทุนร่วมถือหุ้นบริษัทเอกชน & SME รับเงินปันผลเข้าบัญชีอัตโนมัติทุกเช้า
                  </div>
                  {PRIVATE_COMPANIES.map((co) => {
                    const owned = (state.investments?.privateEquities ?? []).find((h) => h.companyId === co.id);
                    return (
                      <div key={co.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-extrabold text-white">{co.nameTh}</div>
                          <span className="text-[10px] font-mono text-emerald-300">
                            +{(co.dailyDividendRate * 100).toFixed(2)}%/วัน
                          </span>
                        </div>
                        <div className="text-[10px] text-white/60">{co.descTh}</div>
                        {owned && (
                          <div className="text-[10px] font-mono text-cyan-300">
                            ถืออยู่ {owned.equityPct}% (ทุน ฿{owned.investedThb.toLocaleString('en-US')})
                          </div>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={state.cashThb < 100000}
                            onClick={() => onInvestCompany?.(co.id, 100000)}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] font-bold cursor-pointer"
                          >
                            ลงทุน ฿100K
                          </button>
                          <button
                            type="button"
                            disabled={state.cashThb < 500000}
                            onClick={() => onInvestCompany?.(co.id, 500000)}
                            className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                          >
                            ลงทุน ฿500K
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {empireTab === 'land' && (
                <div className="space-y-2.5">
                  {(state.investments?.landParcels ?? []).length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-cyan-300">โฉนดที่ดินในมือ</div>
                      {(state.investments?.landParcels ?? []).map((p) => {
                        const gain = p.currentValueThb - p.purchasePriceThb;
                        return (
                          <div key={p.parcelId} className="p-2.5 rounded-xl bg-cyan-950/30 border border-cyan-400/30 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{p.nameTh}</div>
                              <div className="text-[10px] font-mono text-emerald-300">
                                มูลค่า ฿{p.currentValueThb.toLocaleString('en-US')} ({gain >= 0 ? '+' : ''}฿{gain.toLocaleString('en-US')})
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSellLandParcel?.(p.parcelId)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-[#090d16] text-[11px] font-extrabold shrink-0 cursor-pointer"
                            >
                              ขายทำกำไร
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="text-[11px] font-bold text-white/70">แปลงที่ดินเปิดขายเก็งกำไร</div>
                  {LAND_PARCELS.map((lp) => (
                    <div key={lp.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">{lp.nameTh}</div>
                        <div className="text-[10px] text-white/60">{lp.descTh}</div>
                        <div className="text-[10px] font-mono text-amber-300">
                          ฿{lp.priceThb.toLocaleString('en-US')} · โต +{(lp.dailyAppreciationRate * 100).toFixed(2)}%/วัน
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyLandParcel?.(lp.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#090d16] text-[11px] font-extrabold shrink-0 cursor-pointer"
                      >
                        ซื้อโฉนด
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {empireTab === 'rentals' && (
                <div className="space-y-2.5">
                  {(state.investments?.rentalBuildings ?? []).map((b) => (
                    <div key={b.buildingId} className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-400/30 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white">{b.nameTh}</div>
                        <div className="text-[10px] font-mono text-emerald-300">
                          ผู้เช่า {b.occupancyPct}% · สภาพตึก {b.conditionPct}%
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRepairRentalBuilding?.(b.buildingId)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        รีโนเวท
                      </button>
                    </div>
                  ))}
                  {RENTAL_BUILDINGS.map((rb) => (
                    <div key={rb.id} className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">{rb.nameTh}</div>
                        <div className="text-[10px] text-white/60">{rb.descTh}</div>
                        <div className="text-[10px] font-mono text-cyan-300">
                          ราคา ฿{rb.priceThb.toLocaleString('en-US')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyRentalBuilding?.(rb.id)}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 text-[#090d16] text-[11px] font-extrabold shrink-0 cursor-pointer"
                      >
                        ซื้อตึก
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {empireTab === 'dirty' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 font-mono-num">
                    <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/35">
                      <div className="text-[10px] text-rose-200/80">เงินเทา (Dirty Cash)</div>
                      <div className="text-sm font-black text-rose-300">
                        ฿{(state.dirtyCashThb ?? 0).toLocaleString('en-US')}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/35">
                      <div className="text-[10px] text-emerald-200/80">เงินในตู้เซฟลับ (ปลอดภัย)</div>
                      <div className="text-sm font-black text-emerald-300">
                        ฿{(state.safeCashThb ?? 0).toLocaleString('en-US')}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                    <div className="text-xs font-bold text-white">🧼 ฟอกเงินเทาเข้าสู่ระบบสะอาด</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={(state.dirtyCashThb ?? 0) <= 0}
                        onClick={() => onLaunderCash?.(state.dirtyCashThb ?? 0, 'sme_front')}
                        className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                      >
                        บังหน้า SME (หัก 14%)
                      </button>
                      <button
                        type="button"
                        disabled={(state.dirtyCashThb ?? 0) <= 0}
                        onClick={() => onLaunderCash?.(state.dirtyCashThb ?? 0, 'crypto_mixer')}
                        className="py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#090d16] text-[11px] font-extrabold cursor-pointer"
                      >
                        Crypto Mixer (หัก 22%)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== APP: LEGAL, DEBT LADDER & ACTIVE CAREERS ===================== */}
          {!appLoading && activeApp === 'legal' && (
            <div className="space-y-3" data-testid="phone-view-legal">
              {/* Graduated Debt Escalation Stage 0-5 */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-amber-400/35 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-300">
                    📉 สถานะขั้นบันไดหนี้สิน (Stage {state.debtStage ?? 0}/5)
                  </span>
                  {state.bank.accountFrozen && (
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                      ❄️ บัญชีโดนอายัด
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <div
                      key={st}
                      className={`h-2 rounded-full ${
                        (state.debtStage ?? 0) >= st ? 'bg-rose-500' : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  {state.debtNoticeTh ??
                    'การเงินปกติ: เกมจะไม่ทำให้คุณตายทันทีเมื่อเงินหมด แต่จะไล่ระดับเตือน -> ยึดรถ -> ยึดบ้าน -> อายัดบัญชี -> ล้มละลายปลดหนี้เริ่มใหม่'}
                </p>
              </div>

              {/* Criminal Record & Court */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-rose-500/35 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-white">⚖️ แฟ้มประวัติอาชญากรรม</div>
                  <div className="text-[10px] text-white/65">
                    {hasActiveCriminalRecord(state.criminalRecord)
                      ? '⚠️ ติดประวัติคดีความ (จำกัดตำแหน่ง CEO/สินเชื่อ)'
                      : '✅ ประวัติสะอาด 100%'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="phone-btn-open-court"
                  onClick={() => onOpenCourtModal?.()}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  ดูแฟ้มคดี/ล้างประวัติ
                </button>
              </div>

              {/* Active Career Mini-Game Shifts */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-cyan-300">
                  🎮 เข้ากะงานแบบ Interactive Mini-Game (เปลี่ยนชุดยูนิฟอร์ม 3D จริง!)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['rider', '🛵 ไรเดอร์ส่งอาหาร', 'ใส่หมวกกันน็อก+กระเป๋าเขียว'],
                      ['chef', '👨‍🍳 เชฟครัวไฟลุก', 'ใส่หมวกเชฟ+ผ้ากันเปื้อน'],
                      ['software_ai', '💻 AI & Dev Sprint', 'แก้บั๊ก Patch โค้ดไว'],
                      ['ceo', '👔 บอร์ดบริหาร CEO', 'ตัดสินใจดีลธุรกิจใหญ่'],
                    ] as const
                  ).map(([kind, title, sub]) => (
                    <button
                      key={kind}
                      type="button"
                      data-testid={`active-career-btn-${kind}`}
                      onClick={() => onStartActiveCareer?.(kind)}
                      className="p-3 rounded-2xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 text-left cursor-pointer active:scale-95"
                    >
                      <div className="text-xs font-extrabold text-white">{title}</div>
                      <div className="text-[10px] text-white/60 mt-0.5">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================== APP: ECONOMIC & CITY NEWSFEED ===================== */}
          {activeApp === 'news' && (
            <div data-testid="phone-news-screen" className="animate-app-spring-in space-y-3">
              {/* Macro Market Snapshot Bar */}
              <div className="grid grid-cols-3 gap-1.5 font-mono-num">
                <div className="rounded-xl bg-slate-900 border border-white/10 p-2">
                  <div className="text-[9px] text-slate-400">SET INDEX</div>
                  <div className="text-xs font-extrabold text-emerald-400">
                    {(1428.5 + (state.day % 9) * 6.4).toFixed(1)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 border border-white/10 p-2">
                  <div className="text-[9px] text-slate-400">ทองคำแท่ง</div>
                  <div className="text-xs font-extrabold text-amber-300">
                    ฿{(42850 + (state.day % 7) * 250).toLocaleString('th-TH')}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 border border-white/10 p-2">
                  <div className="text-[9px] text-slate-400">น้ำมัน E20</div>
                  <div className="text-xs font-extrabold text-sky-300">
                    {(34.4 + (state.day % 4) * 0.35).toFixed(2)} ฿/ล.
                  </div>
                </div>
              </div>

              {/* Economic & City Headlines */}
              {[
                {
                  tag: 'ตลาดหุ้น & การเงิน',
                  tagClass: 'text-emerald-300',
                  title: 'หุ้นกลุ่มโครงสร้างพื้นฐานและพลังงานสะอาดพุ่งรับมอเตอร์เวย์วงแหวน 37.7 กม.',
                  body: 'ปริมาณรถสัญจรบนทางด่วนโทลล์เวย์ยกระดับและวงแหวนรอบนอกแตะระดับสูงสุดใหม่ นักลงทุนจับตาผลประกอบการไตรมาสนี้',
                  ctaLabel: 'เปิดแอปตลาดหุ้น →',
                  onCta: () => onOpenPhase4('trading'),
                },
                {
                  tag: 'อสังหาริมทรัพย์',
                  tagClass: 'text-amber-300',
                  title: 'ดีมานด์บ้านเดี่ยว 2 ชั้นมีสนามหญ้าชานเมือง & พูลวิลล่าชายทะเลพุ่ง +14%',
                  body: 'ผู้ซื้อรุ่นใหม่หันมาเลือกบ้าน 2 ชั้นที่มีโรงจอดรถ สวนรอบบ้าน และระเบียงรับลม มากกว่าห้องสี่เหลี่ยมขนาดเล็กใจกลางเมือง',
                  ctaLabel: 'ดูโครงการบ้าน & อสังหาฯ →',
                  onCta: () => openAppWithSpecLatency('estate'),
                },
                {
                  tag: 'จราจร & โทลล์เวย์',
                  tagClass: 'text-sky-300',
                  title: 'ด่านเก็บเงินอัตโนมัติ Easy Pass ทั้ง 8 จุดเปิดใช้งานเต็มกำลังตลอด 24 ชม.',
                  body: `สภาพอากาศวันนี้ (${state.weather}) ถนนสายหลัก CBD วงแหวนรอบนอก และเส้นทางเลียบชายทะเล 85 กม. คล่องตัวดี`,
                  ctaLabel: 'เปิดแผนที่ GPS 100 กม. →',
                  onCta: () => openAppWithSpecLatency('venues'),
                },
              ].map((item, idx) => (
                <article
                  key={idx}
                  className="rounded-2xl bg-slate-900/95 border border-white/10 p-3.5 space-y-1.5"
                >
                  <div className={`text-[10px] font-extrabold ${item.tagClass}`}>
                    {item.tag} · วันที่ {state.day}
                  </div>
                  <h3 className="text-xs font-extrabold text-white leading-snug">{item.title}</h3>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{item.body}</p>
                  <button
                    type="button"
                    onClick={item.onCta}
                    className="pt-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    {item.ctaLabel}
                  </button>
                </article>
              ))}
            </div>
          )}
            </>
          )}
        </div>

        {/* Authentic Bottom Dock (Home) OR Recent Apps Switcher Bar (Inside App) + Home Gesture Pill */}
        <div className="shrink-0 bg-black/88 border-t border-white/10 px-3 pt-2 pb-2.5 space-y-2">
          {activeApp === 'home' ? (
            <div data-testid="phone-bottom-dock" className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => openAppWithSpecLatency('bank')}
                className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center py-1 cursor-pointer active:scale-95"
              >
                <span className="text-lg leading-none">🏦</span>
                <span className="text-[9px] text-white/85 font-semibold mt-0.5">ธนาคาร</span>
              </button>
              <button
                type="button"
                onClick={() => openAppWithSpecLatency('careers')}
                className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center py-1 cursor-pointer active:scale-95"
              >
                <span className="text-lg leading-none">💼</span>
                <span className="text-[9px] text-white/85 font-semibold mt-0.5">งาน</span>
              </button>
              <button
                type="button"
                onClick={() => openAppWithSpecLatency('estate')}
                className="min-h-[44px] rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center py-1 cursor-pointer active:scale-95"
              >
                <span className="text-lg leading-none">🏠</span>
                <span className="text-[9px] text-white/85 font-semibold mt-0.5">อสังหาฯ</span>
              </button>
              <button
                type="button"
                onClick={openPhoneShopFromOs}
                className="min-h-[44px] rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 flex flex-col items-center justify-center py-1 cursor-pointer active:scale-95"
              >
                <span className="text-lg leading-none">📱</span>
                <span className="text-[9px] text-amber-200 font-semibold mt-0.5">ร้านมือถือ</span>
              </button>
            </div>
          ) : (
            recentApps.length > 0 && (
              <div
                data-testid="phone-recent-apps"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                {recentApps.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => openAppWithSpecLatency(tab)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      tab === activeApp
                        ? 'bg-cyan-400 text-[#090d16]'
                        : 'bg-white/10 hover:bg-white/20 text-white/80'
                    }`}
                  >
                    {shortAppLabel[tab]}
                  </button>
                ))}
              </div>
            )
          )}

          {/* Home Gesture Indicator */}
          <div className="flex justify-center">
            <button
              type="button"
              data-testid="phone-home-bar"
              aria-label="กลับหน้าหลักมือถือ"
              onClick={() => {
                setControlCenterOpen(false);
                openAppWithSpecLatency('home');
              }}
              className="w-28 h-1.5 rounded-full bg-white/35 hover:bg-white/65 transition-colors cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
