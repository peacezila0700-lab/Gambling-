import { GameState, LifeOrigin, WeatherType, ZoneId } from '../types/game';
import { FOOD_CATALOG } from '../data/foods';
import { OUTFIT_CATALOG } from '../data/fashion';
import { resolveThaiOrigin } from '../data/origins';
import { DEFAULT_PC_RIG } from '../data/pcAndShops';
import { isFactoryEvModel } from '../data/vehicles';
import { DEFAULT_PLAYER_SKILLS } from '../systems/skillsSystem';
import { readGameStateIdbAsync, writeGameStateIdbAsync } from './idbPersistence';

export const CURRENT_SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'gta_bitlife_thb_save_v1';
export const BTS_FARE_THB = 45;

const AUTO_WEATHER_POOL: readonly WeatherType[] = [
  'sunny',
  'sunny',
  'cloudy',
  'cloudy',
  'rain',
  'rain',
  'thunderstorm',
  'wind',
  'fog',
  'snow',
];

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function pickNextAutoWeather(current: WeatherType, day: number, hour: number): WeatherType {
  // Deterministic-feeling natural weather rotation with variety across sun, clouds, rain, storm, snow
  const seed = Math.abs(Math.imul(day * 31 + hour * 7, 2654435761)) >>> 0;
  let next = AUTO_WEATHER_POOL[seed % AUTO_WEATHER_POOL.length];
  if (next === current) {
    next = AUTO_WEATHER_POOL[(seed + 3) % AUTO_WEATHER_POOL.length];
  }
  return next;
}

export function createInitialGameState(origin: LifeOrigin = 'middle'): GameState {
  // Keep legacy 'poor' | 'middle' | 'rich' starting balances identical for backward compatibility with existing tests,
  // while all 9 named Thai origins use rich custom 2026 Thai socioeconomic presets!
  const isLegacy = origin === 'poor' || origin === 'middle' || origin === 'rich';
  const preset = resolveThaiOrigin(origin);

  const startingCash = isLegacy
    ? origin === 'rich'
      ? 750000
      : origin === 'middle'
      ? 85000
      : 3500
    : preset.cashThb;

  const startingSavings = isLegacy ? (origin === 'rich' ? 2000000 : 0) : preset.savingsThb;
  const startingChecking = isLegacy ? 0 : preset.bankBalanceThb;
  const startingCreditLimit = isLegacy
    ? origin === 'rich'
      ? 300000
      : origin === 'middle'
      ? 50000
      : 5000
    : preset.creditLimitThb;

  const outfitDef =
    OUTFIT_CATALOG.find((o) => o.outfitId === (isLegacy ? 'casual_tee' : preset.startingOutfitId)) ?? OUTFIT_CATALOG[0];

  const startingVehicles = isLegacy
    ? [
        {
          instanceId: 'veh_starter_1',
          modelId: origin === 'rich' ? 'jdm_coupe' : origin === 'middle' ? 'byd_dolphin' : 'eco_compact',
          nameTh:
            origin === 'rich'
              ? 'Nissan GT-R R35 V-Spec'
              : origin === 'middle'
              ? 'BYD Dolphin Extended EV'
              : 'Honda Civic FD มือสอง',
          colorHex: origin === 'rich' ? '#2563eb' : '#38bdf8',
          topSpeed: origin === 'rich' ? 52 : origin === 'middle' ? 35 : 34,
          fuel: 100,
          health: 100,
          nosCharge: 100,
          hasEvBatteryPack: isFactoryEvModel(
            origin === 'rich' ? 'jdm_coupe' : origin === 'middle' ? 'byd_dolphin' : 'eco_compact'
          ),
          upgrades: {
            engine: 1,
            turbo: 1,
            ecu: 0,
            brakes: 0,
            armor: 0,
            weight: 0,
            nos: origin === 'rich',
            rims: 'gold',
            suspension: 0,
            camberDeg: 0,
            widebody: false,
            spoiler: origin === 'rich',
            spoilerStyle: origin === 'rich' ? ('gt_carbon' as const) : ('none' as const),
            hoodStyle: 'stock' as const,
            exhaustStyle: 'stock' as const,
            roofScoop: false,
            frontSplitter: false,
            rearDiffuser: false,
            diffType: 'open' as const,
            tireCompound: 'street' as const,
            engineSwap: 'stock' as const,
            livery: 'none' as const,
            caliperHex: '#ef4444',
            headlightHex: '#ffffff',
            windowTint: 0.45,
            licensePlateText: 'BKK 9999',
            underglowHex: null,
            wrapStyle: 'oem' as const,
          },
        },
      ]
    : preset.startingVehicle
    ? [
        {
          instanceId: 'veh_starter_1',
          modelId: preset.startingVehicle.modelId,
          nameTh: preset.startingVehicle.nameTh,
          colorHex: preset.startingVehicle.colorHex,
          topSpeed: preset.startingVehicle.topSpeed,
          fuel: 100,
          health: 100,
          nosCharge: 100,
          hasEvBatteryPack: isFactoryEvModel(preset.startingVehicle.modelId),
          upgrades: {
            engine: preset.startingVehicle.engineStage,
            turbo: preset.startingVehicle.turboStage,
            ecu: 0,
            brakes: 0,
            armor: 0,
            weight: 0,
            nos: preset.startingVehicle.engineStage >= 2,
            rims: preset.startingVehicle.rims,
            suspension: preset.startingVehicle.engineStage >= 2 ? 1 : 0,
            camberDeg: 0,
            widebody: preset.startingVehicle.engineStage >= 3,
            spoiler: preset.startingVehicle.engineStage >= 2,
            spoilerStyle: preset.startingVehicle.engineStage >= 2 ? ('gt_carbon' as const) : ('none' as const),
            hoodStyle: 'stock' as const,
            exhaustStyle: 'stock' as const,
            roofScoop: false,
            frontSplitter: false,
            rearDiffuser: false,
            diffType: 'open' as const,
            tireCompound: 'street' as const,
            engineSwap: 'stock' as const,
            livery: 'none' as const,
            caliperHex: '#ef4444',
            headlightHex: '#ffffff',
            windowTint: 0.45,
            licensePlateText: 'BKK 9999',
            underglowHex: preset.id === 'street_biker' ? '#a855f7' : null,
            wrapStyle: 'oem' as const,
          },
        },
      ]
    : [
        // Even slum_debt gets a beat-up old scooter/eco beater parked so driving works right away if desired
        {
          instanceId: 'veh_starter_1',
          modelId: 'honda_wave',
          nameTh: 'มอเตอร์ไซค์มือสองซอยตัน (พังง่าย)',
          colorHex: '#64748b',
          topSpeed: 28,
          fuel: 45,
          health: 65,
          nosCharge: 0,
          hasEvBatteryPack: false,
          upgrades: {
            engine: 0,
            turbo: 0,
            ecu: 0,
            brakes: 0,
            armor: 0,
            weight: 0,
            nos: false,
            rims: 'black',
            suspension: 0,
            camberDeg: 0,
            widebody: false,
            spoiler: false,
            spoilerStyle: 'none' as const,
            hoodStyle: 'stock' as const,
            exhaustStyle: 'stock' as const,
            roofScoop: false,
            frontSplitter: false,
            rearDiffuser: false,
            diffType: 'open' as const,
            tireCompound: 'street' as const,
            engineSwap: 'stock' as const,
            livery: 'none' as const,
            caliperHex: '#ef4444',
            headlightHex: '#ffffff',
            windowTint: 0.35,
            licensePlateText: '1กข 1234',
            underglowHex: null,
            wrapStyle: 'oem' as const,
          },
        },
      ];

  const initialCreditScore =
    origin === 'rich' || origin === 'tycoon_heir'
      ? 760
      : origin === 'poor' || origin === 'slum_debt'
      ? 540
      : 680;

  return {
    version: CURRENT_SCHEMA_VERSION,
    day: 1,
    hour: 17,
    minute: 15,
    origin,
    cashThb: startingCash,
    bank: {
      balanceThb: startingCash,
      checkingThb: startingChecking,
      savingsThb: startingSavings,
      creditLimitThb: startingCreditLimit,
      creditDebtThb: isLegacy ? 0 : preset.creditDebtThb,
      loanSharkDebtThb: isLegacy ? 0 : preset.loanSharkDebtThb,
      loanSharkDaysOverdue: 0,
      creditScore: initialCreditScore,
      loansTakenToday: 0,
      lastLoanDay: 1,
      rentOverdueDays: 0,
      utilitiesCut: false,
    },
    skills: { ...DEFAULT_PLAYER_SKILLS },
    lifeTimeline: [
      {
        id: 'tl_origin_d1',
        day: 1,
        category: 'life',
        icon: '🌅',
        titleTh: `เริ่มต้นชีวิตในกรุงเทพฯ (${isLegacy ? origin : preset.titleTh})`,
        detailTh: `เงินสด ฿${startingCash.toLocaleString('th-TH')} · พร้อมเพย์ ฿${startingChecking.toLocaleString('th-TH')} · เงินออม ฿${startingSavings.toLocaleString('th-TH')}`,
      },
    ],
    stats: {
      health: 100,
      energy: isLegacy ? 90 : preset.stats.energy,
      hunger: isLegacy ? 85 : preset.stats.hunger,
      thirst: isLegacy ? 85 : preset.stats.thirst,
      happiness: isLegacy ? 75 : preset.stats.happiness,
      smarts: isLegacy ? (origin === 'rich' ? 78 : origin === 'middle' ? 55 : 40) : preset.stats.smarts,
      looks: isLegacy ? (origin === 'rich' ? 75 : 55) : preset.stats.looks,
      reputation: isLegacy ? (origin === 'rich' ? 40 : 25) : preset.stats.reputation,
      stress: isLegacy ? 15 : preset.stats.stress,
      injury: 0,
      heightCm: isLegacy ? 175 : preset.stats.heightCm,
      tilt: 0,
      ageYears: isLegacy ? (origin === 'rich' ? 25 : 22) : preset.stats.ageYears,
    },
    career: isLegacy
      ? null
      : preset.startingCareer
      ? {
          careerId: preset.startingCareer.careerId,
          titleTh: preset.startingCareer.titleTh,
          category: preset.startingCareer.category,
          stage: preset.startingCareer.stage,
          level: preset.startingCareer.level,
          monthlySalaryThb: preset.startingCareer.monthlySalaryThb,
          performance: 60,
          workedToday: false,
          shiftsCompleted: 0,
        }
      : null,
    degrees: isLegacy ? (origin === 'rich' ? ['deg_business'] : []) : [...preset.startingDegrees],
    uniEnrollment: null,
    librarySessionsDone: 0,
    pcRig: {
      ...DEFAULT_PC_RIG,
      cpu: origin === 'rich' || origin === 'tycoon_heir' ? 2 : 0,
      gpu: origin === 'rich' || origin === 'tycoon_heir' ? 2 : 0,
      monitor: origin === 'rich' || origin === 'tycoon_heir' ? 2 : 0,
    },
    playerShops: [],
    accountingLog: [],
    vehicles: startingVehicles,
    activeVehicleInstanceId: 'veh_starter_1',
    realEstates: isLegacy
      ? [
          {
            propertyId: origin === 'rich' ? 'prop_condo_2' : 'prop_dorm_1',
            nameTh: origin === 'rich' ? 'คอนโดไฮไรส์สาทร–สีลม วิวตึกมหานคร' : 'หอพักพัดลมซอยสุขุมวิท',
            tier: origin === 'rich' ? 'condo' : 'dorm',
            monthlyRentThb: origin === 'rich' ? 36000 : 3500,
            owned: origin === 'rich',
          },
        ]
      : [
          {
            propertyId: preset.startingProperty.propertyId,
            nameTh: preset.startingProperty.nameTh,
            tier: preset.startingProperty.tier,
            monthlyRentThb: preset.startingProperty.monthlyRentThb,
            owned: preset.startingProperty.owned,
          },
        ],
    currentPropertyId: isLegacy
      ? origin === 'rich'
        ? 'prop_condo_2'
        : 'prop_dorm_1'
      : preset.startingProperty.propertyId,
    furnitureOwned:
      origin === 'rich' || origin === 'tycoon_heir' || origin === 'sme_owner'
        ? ['furn_sofa_lux', 'furn_tv_oled', 'furn_fridge_smart']
        : [],
    inventory: [
      { itemId: 'bento_box', nameTh: 'ข้าวกล่องกะเพราไข่ดาว', category: 'food', qty: 2, valueThb: 75 },
      { itemId: 'water_bottle', nameTh: 'น้ำแร่เย็น 600 มล.', category: 'drink', qty: 3, valueThb: 20 },
      { itemId: 'painkiller', nameTh: 'ยาแก้ปวด & ลดไข้', category: 'medicine', qty: 1, valueThb: 120 },
    ],
    equippedHandItem: 'none',
    installedApps: ['stocks', 'bonds', 'tax', 'sasom', 'social'],
    taxState: {
      accruedIncomeThb: 0,
      accruedTradingGainThb: 0,
      deductionsThb: 0,
      lastFiledDay: 1,
      unpaidPenaltyThb: 0,
      totalFiledCount: 0,
    },
    outfit: {
      outfitId: outfitDef.outfitId,
      brandTh: outfitDef.brandTh,
      nameTh: outfitDef.nameTh,
      styleTag: outfitDef.styleTag,
      accessory: outfitDef.accessory,
      shirtHex: outfitDef.shirtHex,
      pantsHex: outfitDef.pantsHex,
      shoeHex: outfitDef.shoeHex,
      printKey: outfitDef.printKey,
    },
    ownedOutfits: [outfitDef.outfitId, 'casual_tee'],
    pendingOrders: [],
    luxuryAssets: [],
    businessesOwned: [],
    watches: ['watch_1'],
    partner: null,
    pets: [],
    activePhoneId: origin === 'rich' || origin === 'tycoon_heir' ? 'phone_iphone_17_pm' : 'phone_starter',
    phonesOwned:
      origin === 'rich' || origin === 'tycoon_heir'
        ? ['phone_starter', 'phone_iphone_17_pm']
        : ['phone_starter'],
    smsInbox: [
      {
        smsId: 'sms_init_1',
        day: 1,
        senderTh: 'Kerry-VIP-99 (SMS ต้องสงสัย)',
        titleTh: 'พัสดุของท่านตกค้าง! กรุณากดยืนยันตัวตน',
        bodyTh: 'พัสดุมูลค่าสูงส่งไม่สำเร็จ กรุณาโอนค่าธรรมเนียมยืนยัน ฿4,500 ภายใน 15 นาที มิฉะนั้นจะถูกตีกลับ!',
        kind: 'scam',
        acceptLabelTh: 'หลงเชื่อโอน ฿4,500',
        declineLabelTh: 'บล็อก & แจ้งตำรวจไซเบอร์',
        resolved: false,
        templateIndex: 0,
      },
      {
        smsId: 'sms_init_2',
        day: 1,
        senderTh: 'พี่เอก สายหุ้นทองหล่อ',
        titleTh: 'งานโปรเจกต์พิเศษรับจ็อบด่วนคืนนี้',
        bodyTh: 'มีลูกค้าต่างชาติต้องการคนช่วยประสานงานด่วนในเมือง ค่าจ้างสดๆ ฿6,500 สนใจรับงานไหม?',
        kind: 'opportunity',
        acceptLabelTh: 'รับจ็อบด่วน (+฿6,500)',
        declineLabelTh: 'ขอผ่าน พักผ่อนก่อน',
        resolved: false,
        templateIndex: 2,
      },
    ],
    ledger: {
      totalEarnedThb: 0,
      totalTaxPaidThb: 0,
      totalRentPaidThb: 0,
      totalUpkeepPaidThb: 0,
      daysWorked: 0,
      peakNetWorthThb: startingCash + startingSavings,
    },
    inPrisonDays: 0,
    wantedLevel: 0,
    heatLevel: 0,
    bankrupt: false,
    endedReason: null,
    endingType: null,
    weather: 'sunny',
    zone: 'cbd',
  };
}

export function loadGameState(): GameState {
  const storage = getStorage();
  if (!storage) return createInitialGameState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGameState();
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (
      !parsed ||
      parsed.version !== CURRENT_SCHEMA_VERSION ||
      typeof parsed.cashThb !== 'number' ||
      !Number.isFinite(parsed.cashThb)
    ) {
      return createInitialGameState();
    }
    const fallback = createInitialGameState(parsed.origin ?? 'middle');
    const fin = (val: unknown, fb: number) =>
      typeof val === 'number' && Number.isFinite(val) ? val : fb;
    const rawBank: Partial<GameState['bank']> = parsed.bank ?? {};
    const rawStats: Partial<GameState['stats']> = parsed.stats ?? {};
    return {
      ...fallback,
      ...parsed,
      day: fin(parsed.day, fallback.day),
      hour: fin(parsed.hour, fallback.hour),
      minute: fin(parsed.minute, fallback.minute),
      bank: {
        ...fallback.bank,
        ...rawBank,
        balanceThb: fin(rawBank.balanceThb, parsed.cashThb),
        savingsThb: Math.max(0, fin(rawBank.savingsThb, fallback.bank.savingsThb)),
        creditLimitThb: Math.max(0, fin(rawBank.creditLimitThb, fallback.bank.creditLimitThb)),
        creditDebtThb: Math.max(0, fin(rawBank.creditDebtThb, fallback.bank.creditDebtThb)),
        loanSharkDebtThb: Math.max(0, fin(rawBank.loanSharkDebtThb, fallback.bank.loanSharkDebtThb)),
        loanSharkDaysOverdue: Math.max(0, fin(rawBank.loanSharkDaysOverdue, fallback.bank.loanSharkDaysOverdue)),
        creditScore: fin(rawBank.creditScore, fallback.bank.creditScore ?? 680),
      },
      stats: {
        ...fallback.stats,
        ...rawStats,
        health: Math.max(0, Math.min(100, fin(rawStats.health, fallback.stats.health))),
        energy: Math.max(0, Math.min(100, fin(rawStats.energy, fallback.stats.energy))),
        hunger: Math.max(0, Math.min(100, fin(rawStats.hunger, fallback.stats.hunger))),
        thirst: Math.max(0, Math.min(100, fin(rawStats.thirst, fallback.stats.thirst ?? 85))),
        happiness: Math.max(0, Math.min(100, fin(rawStats.happiness, fallback.stats.happiness))),
        smarts: Math.max(0, Math.min(100, fin(rawStats.smarts, fallback.stats.smarts))),
        looks: Math.max(0, Math.min(100, fin(rawStats.looks, fallback.stats.looks))),
        reputation: Math.max(0, Math.min(100, fin(rawStats.reputation, fallback.stats.reputation))),
        stress: Math.max(0, Math.min(100, fin(rawStats.stress, fallback.stats.stress))),
        injury: Math.max(0, Math.min(100, fin(rawStats.injury, fallback.stats.injury))),
        heightCm: fin(rawStats.heightCm, fallback.stats.heightCm),
        tilt: Math.max(0, Math.min(100, fin(rawStats.tilt, fallback.stats.tilt))),
        ageYears: Math.max(18, fin(rawStats.ageYears, fallback.stats.ageYears)),
      },
      outfit: { ...fallback.outfit, ...(parsed.outfit ?? {}) },
      ledger: { ...fallback.ledger, ...(parsed.ledger ?? {}) },
      degrees: Array.isArray(parsed.degrees) ? parsed.degrees : fallback.degrees,
      uniEnrollment: parsed.uniEnrollment ?? null,
      librarySessionsDone: typeof parsed.librarySessionsDone === 'number' ? parsed.librarySessionsDone : 0,
      pcRig: { ...DEFAULT_PC_RIG, ...(parsed.pcRig ?? {}) },
      playerShops: Array.isArray(parsed.playerShops) ? parsed.playerShops : [],
      accountingLog: Array.isArray(parsed.accountingLog) ? parsed.accountingLog : [],
      vehicles: Array.isArray(parsed.vehicles)
        ? parsed.vehicles.map((v) => ({
            ...v,
            fuel: Math.max(0, Math.min(100, fin(v.fuel, 100))),
            health: Math.max(0, Math.min(100, fin(v.health, 100))),
            hasEvBatteryPack: v.hasEvBatteryPack ?? isFactoryEvModel(v.modelId),
            nosCharge: Math.max(0, Math.min(100, fin(v.nosCharge, 100))),
          }))
        : fallback.vehicles,
      furnitureOwned: Array.isArray(parsed.furnitureOwned) ? parsed.furnitureOwned : fallback.furnitureOwned,
      ownedOutfits: Array.isArray(parsed.ownedOutfits) ? parsed.ownedOutfits : fallback.ownedOutfits,
      pendingOrders: Array.isArray(parsed.pendingOrders) ? parsed.pendingOrders : [],
      luxuryAssets: Array.isArray(parsed.luxuryAssets) ? parsed.luxuryAssets : [],
      businessesOwned: Array.isArray(parsed.businessesOwned) ? parsed.businessesOwned : [],
      partner: parsed.partner ?? null,
      pets: Array.isArray(parsed.pets) ? parsed.pets : fallback.pets,
      activePhoneId: typeof parsed.activePhoneId === 'string' ? parsed.activePhoneId : fallback.activePhoneId,
      phonesOwned: Array.isArray(parsed.phonesOwned) ? parsed.phonesOwned : fallback.phonesOwned,
      smsInbox: Array.isArray(parsed.smsInbox) ? parsed.smsInbox : fallback.smsInbox,
      career: parsed.career
        ? { ...parsed.career, shiftsCompleted: parsed.career.shiftsCompleted ?? 0 }
        : null,
    };
  } catch {
    return createInitialGameState();
  }
}

export function saveGameState(state: GameState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    const isQuota =
      e instanceof DOMException &&
      (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22);
    if (isQuota) {
      try {
        const trimmed: GameState = {
          ...state,
          smsInbox: state.smsInbox.slice(0, 12),
          accountingLog: state.accountingLog?.slice(0, 20),
          webWalletLedger: state.webWalletLedger?.slice(0, 20),
        };
        storage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        return;
      } catch (retryErr) {
        console.error('Failed to save trimmed game state after QuotaExceededError:', retryErr);
      }
    }
    console.error('Failed to save game state:', e);
  }
}

/**
 * Non-blocking async save via IndexedDB so periodic auto-saves never stall frame pacing.
 */
export function saveGameStateAsync(state: GameState): void {
  void writeGameStateIdbAsync(state);
}

export async function hydrateGameStateFromIdb(): Promise<GameState | null> {
  return readGameStateIdbAsync<GameState>();
}

export function transact(
  state: GameState,
  amountThb: number,
  reason: string
): { state: GameState; success: boolean; message: string } {
  if (typeof amountThb !== 'number' || !Number.isFinite(amountThb)) {
    return { state, success: false, message: 'จำนวนเงินไม่ถูกต้อง (Invalid Amount)' };
  }

  const safeAmount = Math.trunc(amountThb);
  if (safeAmount === 0) {
    return { state, success: true, message: `ไม่มีการเปลี่ยนแปลงยอดเงิน (${reason})` };
  }

  const minAllowedBalance = -Math.max(0, Math.floor(state.bank.creditLimitThb));
  const nextCash = Math.floor(state.cashThb + safeAmount);

  if (!Number.isSafeInteger(nextCash) || (safeAmount < 0 && nextCash < minAllowedBalance)) {
    return {
      state,
      success: false,
      message: `เงินสดและวงเงินเครดิตไม่พอจ่าย (คงเหลือ ฿${state.cashThb.toLocaleString('th-TH')})`,
    };
  }

  const bankrupt = nextCash < -Math.max(100000, state.bank.creditLimitThb * 2);
  const prevOverdraft = Math.max(0, -Math.floor(state.cashThb));
  const nextOverdraft = Math.max(0, -nextCash);
  const overdraftDelta = nextOverdraft - prevOverdraft;
  const nextCreditDebt =
    overdraftDelta > 0
      ? state.bank.creditDebtThb + Math.min(Math.abs(safeAmount), overdraftDelta)
      : overdraftDelta < 0
      ? Math.max(0, state.bank.creditDebtThb + overdraftDelta)
      : state.bank.creditDebtThb;
  const netWorthNow = nextCash + state.bank.savingsThb - state.bank.loanSharkDebtThb - nextCreditDebt;

  const nextState: GameState = {
    ...state,
    cashThb: nextCash,
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      creditDebtThb: nextCreditDebt,
    },
    ledger: {
      ...state.ledger,
      totalEarnedThb: safeAmount > 0 ? state.ledger.totalEarnedThb + safeAmount : state.ledger.totalEarnedThb,
      peakNetWorthThb: Math.max(state.ledger.peakNetWorthThb, netWorthNow),
    },
    bankrupt,
    endedReason: bankrupt ? 'คุณเป็นหนี้ท่วมหัวและล้มละลายทางการเงิน' : state.endedReason,
    endingType: bankrupt ? 'bankrupt' : state.endingType,
  };

  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message:
      safeAmount > 0
        ? `รับเงิน +฿${safeAmount.toLocaleString('th-TH')} (${reason})`
        : `จ่ายเงิน -฿${Math.abs(safeAmount).toLocaleString('th-TH')} (${reason})`,
  };
}

export function advanceGameMinute(state: GameState): GameState {
  let nextMin = state.minute + 1;
  let nextHour = state.hour;
  let nextDay = state.day;

  if (nextMin >= 60) {
    nextMin = 0;
    nextHour += 1;
  }
  if (nextHour >= 24) {
    nextHour = 0;
    nextDay += 1;
  }

  const shouldTickNeeds = nextMin % 15 === 0;
  const nextHunger = shouldTickNeeds ? Math.max(5, state.stats.hunger - 1) : state.stats.hunger;
  const nextThirst = shouldTickNeeds ? Math.max(5, (state.stats.thirst ?? 85) - 1) : state.stats.thirst ?? 85;

  // Automatic natural weather change every 3 in-game hours
  const shouldRotateWeather = nextMin === 0 && nextHour % 3 === 0;
  const nextWeather = shouldRotateWeather ? pickNextAutoWeather(state.weather, nextDay, nextHour) : state.weather;

  // Auto-deliver any SASOM packages whose arrivalDay <= nextDay
  const hasNewDeliveries = (state.pendingOrders ?? []).some(
    (ord) => !ord.delivered && nextDay >= ord.arrivalDay
  );
  const pendingOrders = hasNewDeliveries
    ? (state.pendingOrders ?? []).map((ord) =>
        !ord.delivered && nextDay >= ord.arrivalDay ? { ...ord, delivered: true } : ord
      )
    : state.pendingOrders;
  const newlyDeliveredIds = hasNewDeliveries
    ? (pendingOrders ?? []).filter((o) => o.delivered).map((o) => o.outfitId)
    : [];
  const ownedOutfits =
    newlyDeliveredIds.length > 0
      ? Array.from(new Set([...(state.ownedOutfits ?? ['casual_tee']), ...newlyDeliveredIds]))
      : state.ownedOutfits;

  return {
    ...state,
    minute: nextMin,
    hour: nextHour,
    day: nextDay,
    weather: nextWeather,
    pendingOrders,
    ownedOutfits,
    stats: {
      ...state.stats,
      hunger: nextHunger,
      thirst: nextThirst,
    },
  };
}

export function buyAndEatFood(
  state: GameState,
  foodId: string
): { state: GameState; success: boolean; message: string } {
  const food = FOOD_CATALOG.find((f) => f.foodId === foodId);
  if (!food) {
    return { state, success: false, message: 'ไม่พบเมนูอาหารนี้' };
  }

  const tx = transact(state, -food.priceThb, `ซื้อ ${food.nameTh}`);
  if (!tx.success) {
    return tx;
  }

  const isDrink = Boolean(food.isDrink);
  const thirstBoost = food.thirstRestore;

  const updated: GameState = {
    ...tx.state,
    stats: {
      ...tx.state.stats,
      hunger: Math.min(100, tx.state.stats.hunger + food.hungerRestore),
      thirst: Math.min(100, (tx.state.stats.thirst ?? 80) + thirstBoost),
      energy: Math.min(100, tx.state.stats.energy + food.energyRestore),
      health: Math.max(1, Math.min(100, tx.state.stats.health + food.healthDelta)),
      happiness: Math.max(0, Math.min(100, tx.state.stats.happiness + food.happinessDelta)),
    },
  };
  saveGameState(updated);
  return {
    state: updated,
    success: true,
    message:
      isDrink || thirstBoost >= food.hungerRestore
        ? `ดื่ม ${food.nameTh} สดชื่น! (-฿${food.priceThb.toLocaleString('th-TH')}, คลายกระหาย +${thirstBoost}%)`
        : `อิ่มอร่อยกับ ${food.nameTh} (-฿${food.priceThb.toLocaleString('th-TH')}, อิ่ม +${food.hungerRestore}%${
            thirstBoost > 0 ? `, น้ำ +${thirstBoost}%` : ''
          })`,
  };
}

export function fastTravelToZone(
  state: GameState,
  targetZone: ZoneId
): { state: GameState; success: boolean; message: string; farePaid: number } {
  if (state.zone === targetZone) {
    return { state, success: true, message: 'คุณอยู่ที่ย่านนี้แล้ว', farePaid: 0 };
  }

  if (state.cashThb >= BTS_FARE_THB) {
    const tx = transact(state, -BTS_FARE_THB, 'ค่าโดยสารรถไฟฟ้า BTS');
    if (tx.success) {
      const updated = { ...tx.state, zone: targetZone };
      saveGameState(updated);
      return {
        state: updated,
        success: true,
        message: `🚆 นั่งรถไฟฟ้า BTS (-฿${BTS_FARE_THB}) วาร์ปสู่ย่านใหม่สำเร็จ`,
        farePaid: BTS_FARE_THB,
      };
    }
  }

  const updated = { ...state, zone: targetZone };
  saveGameState(updated);
  return {
    state: updated,
    success: true,
    message: '🚆 วาร์ปด้วยบัตรฟรี BTS สำเร็จ!',
    farePaid: 0,
  };
}

export function setCityWeather(state: GameState, weather: WeatherType): GameState {
  const next = { ...state, weather };
  saveGameState(next);
  return next;
}
