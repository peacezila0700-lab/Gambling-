export type ThaiOriginId =
  | 'slum_debt'
  | 'rural_migrant'
  | 'street_biker'
  | 'rider_24h'
  | 'factory_worker'
  | 'office_salary'
  | 'freelance_grad'
  | 'sme_owner'
  | 'tycoon_heir';

export type LifeOrigin = 'poor' | 'middle' | 'rich' | ThaiOriginId;

export type WeatherType =
  | 'sunny'
  | 'cloudy'
  | 'rain'
  | 'thunderstorm'
  | 'fog'
  | 'wind'
  | 'hail'
  | 'snow';

export type ZoneId =
  | 'slums'
  | 'suburbs'
  | 'condos'
  | 'mansions'
  | 'cbd'
  | 'mall'
  | 'nightlife'
  | 'beach'
  | 'airport'
  | 'marina'
  | 'touge';

export type PropertyTier = 'dorm' | 'apartment' | 'condo' | 'luxury_condo' | 'villa' | 'mansion';

export type EngineSwapId =
  | 'stock'
  | 'k20_vtec'
  | '2jz_gte'
  | 'rb26_dett'
  | 'v8_biturbo'
  | 'v12_svj'
  | 'ev_tri_motor';

export type TireCompound = 'street' | 'sport' | 'semi_slick' | 'drift' | 'rain';
export type DiffType = 'open' | 'lsd' | 'drift_welded';
export type SpoilerStyle = 'none' | 'ducktail' | 'gt_carbon' | 'swan_neck' | 'chassis_mount';
export type HoodStyle = 'stock' | 'carbon' | 'vented' | 'twin_scoop';
export type ExhaustStyle = 'stock' | 'dual_titanium' | 'quad_carbon' | 'side_exit';
export type LiveryStyle = 'none' | 'racing_stripes' | 'drift_neon' | 'carbon_split' | 'gold_pinstripe';

export interface GameStats {
  health: number; // 0..100 (HP, 0 = emergency ER respawn)
  energy: number; // 0..100
  hunger: number; // 0..100
  thirst: number; // 0..100
  happiness: number; // 0..100
  smarts: number; // 0..100
  looks: number; // 0..100
  reputation: number; // 0..100
  stress: number; // 0..100
  injury: number; // 0..100
  heightCm: number;
  tilt: number; // 0..100
  ageYears: number;
}

export interface InventoryItem {
  itemId: string;
  nameTh: string;
  category: 'food' | 'drink' | 'clothing' | 'watch' | 'gacha' | 'furniture' | 'misc';
  qty: number;
  valueThb: number;
}

export interface VehicleDynoTune {
  finalDriveRatio: number; // 2.90..4.60 (default 3.65)
  boostPsiTarget: number; // 8..32 PSI (turbo ICE) or EV power scale
  revLimitOffset: number; // -400..+900 RPM
  aeroDownforce: number; // 0..100 (% cornering grip vs aero drag)
  evRegenLevel: number; // 0..100 (% EV regenerative braking)
}

export interface VehicleOwned {
  instanceId: string;
  modelId: string;
  nameTh: string;
  colorHex: string;
  topSpeed: number;
  fuel: number; // 0..100 (Petrol % or EV Battery SoC %)
  health: number; // 0..100
  tireWear?: number; // 0..100 (100 = brand new tires)
  radiatorHealth?: number; // 0..100 (crashes damage radiator -> overheat!)
  nosCharge?: number; // 0..100 (ICE only)
  hasEvBatteryPack?: boolean; // REQUIRED before swapping an ICE car to EV Tri-Motor!
  upgrades: {
    engine: number; // 0..4
    turbo: number; // 0..4
    ecu?: number; // 0..3
    brakes?: number; // 0..3
    armor?: number; // 0..3
    weight?: number; // 0..3
    nos: boolean;
    rims: string;
    suspension?: number; // 0..3
    camberDeg?: number; // 0 | 3 | 6 | 10
    widebody?: boolean;
    spoiler?: boolean;
    spoilerStyle?: SpoilerStyle;
    hoodStyle?: HoodStyle;
    exhaustStyle?: ExhaustStyle;
    roofScoop?: boolean;
    frontSplitter?: boolean;
    rearDiffuser?: boolean;
    diffType?: DiffType;
    tireCompound?: TireCompound;
    engineSwap?: EngineSwapId;
    livery?: LiveryStyle;
    caliperHex?: string;
    headlightHex?: string;
    windowTint?: number; // 0.25..0.92
    licensePlateText?: string;
    underglowHex?: string | null;
    wrapStyle?: 'oem' | 'carbon' | 'matte' | 'chrome' | 'pearl';
    dynoTune?: VehicleDynoTune;
  };
}

export interface RealEstateOwned {
  propertyId: string;
  nameTh: string;
  tier: PropertyTier;
  monthlyRentThb: number;
  owned: boolean;
  furnitureIds?: string[];
}

export type CareerCategory = 'hourly' | 'daily' | 'corporate' | 'business';
export type CareerStage = 'interview' | 'intern' | 'full_time';

export interface ActiveCareer {
  careerId: string;
  titleTh: string;
  category?: CareerCategory;
  stage?: CareerStage;
  level: number; // 1..5
  monthlySalaryThb: number;
  performance: number; // 0..100
  workedToday: boolean;
  shiftsCompleted: number;
}

export interface BankAccount {
  balanceThb: number;
  savingsThb: number;
  creditLimitThb: number;
  creditDebtThb: number;
  loanSharkDebtThb: number;
  loanSharkDaysOverdue: number;
  creditScore?: number; // 300..850
  loansTakenToday?: number;
  lastLoanDay?: number;
}

export interface PcRigState {
  cpu: number; // 0..4
  gpu: number; // 0..4
  ram: number; // 0..4
  ssd: number; // 0..4
  motherboard: number; // 0..4
  cooling: number; // 0..4
  monitor: number; // 0..4
  camera: number; // 0..4
  mic: number; // 0..4
  chairDesk: number; // 0..4
  followers: number;
  totalStreams: number;
  totalVlogs: number;
}

export interface PlayerShopOwned {
  shopId: string;
  customNameTh: string;
  locationId: string;
  locationNameTh: string;
  shopTypeId: string;
  shopTypeLabelTh: string;
  icon: string;
  dailyRentThb: number;
  decorLevel: number; // 1..5
  equipLevel: number; // 1..5
  marketingLevel: number; // 1..5
  staffCount: number; // 0..6
  priceTier: 'budget' | 'balanced' | 'luxury';
  reputation: number; // 0..100
  openedDay: number;
}

export interface AccountingRecord {
  id: string;
  day: number;
  category: 'salary' | 'shop_rev' | 'stream' | 'rent' | 'upkeep' | 'loan_interest' | 'tax' | 'trade' | 'other';
  labelTh: string;
  amountThb: number; // positive = income, negative = expense
}

export interface PlayerOutfit {
  outfitId: string;
  brandTh: string;
  nameTh: string;
  styleTag: string;
  accessory: string;
  shirtHex: string;
  pantsHex: string;
  shoeHex: string;
  printKey?: string;
}

export interface PendingDeliveryOrder {
  orderId: string;
  outfitId: string;
  brandTh: string;
  nameTh: string;
  priceThb: number;
  isPreOrder: boolean;
  orderedDay: number;
  arrivalDay: number;
  delivered: boolean;
}

export interface LuxuryAssetOwned {
  assetId: string;
  nameTh: string;
  category: 'yacht' | 'jet' | 'auction' | 'plate';
  purchasePriceThb: number;
  dailyUpkeepThb: number;
  reputationBonus: number;
}

export interface BusinessOwned {
  businessId: string;
  nameTh: string;
  dailyRevenueThb: number;
  dailyUpkeepThb: number;
  level: number;
}

export interface UniversityEnrollment {
  degreeId: string;
  nameTh: string;
  tuitionPerTermThb: number;
  classesAttended: number;
  classesRequired: number;
  gpa: number;
  examPassed: boolean;
  enrolledDay?: number;
  minDaysRequired?: number;
}

export interface PartnerProfile {
  partnerId: string;
  nameTh: string;
  occupationTh: string;
  avatarEmoji: string;
  affection: number;
  married: boolean;
  hasPrenup: boolean;
  metDay: number;
}

export interface SmsInboxMessage {
  smsId: string;
  day: number;
  senderTh: string;
  titleTh: string;
  bodyTh: string;
  kind: 'scam' | 'opportunity';
  acceptLabelTh: string;
  declineLabelTh: string;
  resolved: boolean;
  templateIndex: number;
}

export interface LifeLedger {
  totalEarnedThb: number;
  totalTaxPaidThb: number;
  totalRentPaidThb: number;
  totalUpkeepPaidThb?: number;
  daysWorked: number;
  peakNetWorthThb: number;
}

export interface GameState {
  version: number;
  day: number;
  hour: number;
  minute: number;
  origin: LifeOrigin;
  cashThb: number;
  bank: BankAccount;
  stats: GameStats;
  career: ActiveCareer | null;
  degrees: string[];
  uniEnrollment?: UniversityEnrollment | null;
  librarySessionsDone?: number;
  pcRig?: PcRigState;
  playerShops?: PlayerShopOwned[];
  accountingLog?: AccountingRecord[];
  vehicles: VehicleOwned[];
  activeVehicleInstanceId: string | null;
  realEstates: RealEstateOwned[];
  currentPropertyId: string;
  furnitureOwned: string[];
  inventory: InventoryItem[];
  outfit: PlayerOutfit;
  ownedOutfits?: string[];
  pendingOrders?: PendingDeliveryOrder[];
  luxuryAssets?: LuxuryAssetOwned[];
  businessesOwned?: BusinessOwned[];
  watches: string[];
  partner: PartnerProfile | null;
  pets: string[];
  activePhoneId: string;
  phonesOwned: string[];
  smsInbox: SmsInboxMessage[];
  ledger: LifeLedger;
  inPrisonDays: number;
  wantedLevel: number;
  heatLevel: number;
  bankrupt: boolean;
  endedReason: string | null;
  endingType: string | null;
  weather: WeatherType;
  zone: ZoneId;
}
