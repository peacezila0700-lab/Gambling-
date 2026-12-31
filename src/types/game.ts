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
  | 'ej25_boxer'
  | 'rotary_13b'
  | '2jz_gte'
  | 'rb26_dett'
  | 'diesel_30_turbo'
  | 'v8_biturbo'
  | 'v8_supercharged'
  | 'v10_huracan'
  | 'v12_svj'
  | 'bike_i4_1000'
  | 'ev_dual_performance'
  | 'ev_tri_motor'
  | 'ev_quad_hyper';

export type EvSoundProfile = 'taycan_sport' | 'rimac_turbine' | 'cyber_bass' | 'stealth_silent';
export type TireCompound = 'street' | 'sport' | 'semi_slick' | 'drift' | 'rain';
export type DiffType = 'open' | 'lsd' | 'drift_welded';
export type DrivetrainType = 'rwd' | 'fwd' | 'awd';
export type SpoilerStyle = 'none' | 'ducktail' | 'gt_carbon' | 'swan_neck' | 'chassis_mount';
export type HoodStyle = 'stock' | 'carbon' | 'vented' | 'twin_scoop';
export type ExhaustStyle = 'stock' | 'dual_titanium' | 'quad_carbon' | 'side_exit';
export type LiveryStyle = 'none' | 'racing_stripes' | 'drift_neon' | 'carbon_split' | 'gold_pinstripe';
export type RimStyleId = 'stock' | 'te37' | 'bbs_mesh' | 'deep_dish' | 'aero_ev';
export type StancePresetId = 'street' | 'track' | 'bagged' | 'offroad';
export type EquippedHandItem = 'none' | 'tablet' | 'bat' | 'taser' | 'katana' | 'pistol';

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
  /** Extended The Sims needs (optional for backward compatibility) */
  bladder?: number; // 0..100
  hygiene?: number; // 0..100
  social?: number; // 0..100
  fun?: number; // 0..100
  comfort?: number; // 0..100
  fitness?: number; // 0..100 (affects character physique!)
}

export interface InventoryItem {
  itemId: string;
  nameTh: string;
  category: 'food' | 'drink' | 'medicine' | 'tablet' | 'weapon' | 'clothing' | 'watch' | 'gacha' | 'furniture' | 'misc';
  qty: number;
  valueThb: number;
}

export type AutoTunePresetId = 'street' | 'drift' | 'track' | 'drag' | 'offroad';

export type ThrottleMapId = 'eco' | 'normal' | 'sport' | 'race';
export type FuelOctaneId = 'e20' | '95' | 'e85' | 'race_102';

export interface VehicleDynoTune {
  finalDriveRatio: number; // 2.90..4.60 (default 3.65)
  boostPsiTarget: number; // 8..34 PSI (turbo ICE) or EV power scale
  revLimitOffset: number; // -400..+1200 RPM
  launchRpm?: number; // 3000..7500 RPM 2-step launch control target
  aeroDownforce: number; // 0..100 (% cornering grip vs aero drag)
  frontSplitterPct?: number; // 0..100 (% front splitter downforce balance)
  rearWingDeg?: number; // 0..18 deg (real GT rear wing angle of attack)
  frontCamberDeg?: number; // -6..0 deg
  rearCamberDeg?: number; // -4..0 deg
  diffLockPct?: number; // 0..100 (% LSD locking preload)
  turboSpoolPct?: number; // 0..100 (low-end spool response vs top-end flow)
  throttleMap?: ThrottleMapId;
  fuelOctane?: FuelOctaneId;
  evRegenLevel: number; // 0..100 (% EV regenerative braking)
  onePedalEv?: boolean; // EV 1-Pedal Hold driving mode
  evAwdBiasPct?: number; // 15..55 (% front torque split on EV AWD; lower = tail-happy RWD bias)
  evInverterAmps?: number; // 800..2200 A peak SiC inverter discharge current
  rideHeightMm?: number; // -45..+55 mm
  springStiffness?: number; // 20..100
  damperStiffness?: number; // 20..100
  swayBarStiffness?: number; // 20..100
  weightBiasPct?: number; // 40..62 (% front weight bias)
  brakeBiasPct?: number; // 40..75 (% front)
  tirePsi?: number; // 18..44 PSI
  gearRatios?: [number, number, number, number, number, number]; // 1st..6th gear ratios
  ignitionTimingDeg?: number; // -6..+10 deg spark timing advance
  targetAfr?: number; // 11.2..13.8 WOT target Air-Fuel Ratio
  antiLagLevel?: number; // 0..100 % turbo anti-lag aggressiveness
  tractionAssistPct?: number; // 0..100 % ESC/TCS slip control
  revMatchPct?: number; // 0..100 % shift rev-match crispness
  presetId?: AutoTunePresetId;
}

export interface VehicleDamageState {
  frontDent: number; // 0..1
  rearDent: number; // 0..1
  leftDent: number; // 0..1
  rightDent: number; // 0..1
  alignmentPull: number; // -0.25..+0.25 steering pull from bent axle
  hydrolocked: boolean; // sunk in deep ocean water -> needs tow & rebuild
  bumperDetached?: boolean;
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
  stolen?: boolean;
  damageState?: VehicleDamageState;
  upgrades: {
    engine: number; // 0..4
    turbo: number; // 0..4
    ecu?: number; // 0..3
    cooling?: number; // 0..3
    clutch?: number; // 0..3
    drivetrain?: DrivetrainType;
    brakes?: number; // 0..3
    armor?: number; // 0..3
    weight?: number; // 0..3
    nos: boolean;
    rims: string;
    suspension?: number; // 0..3
    camberDeg?: number; // 0 | 3 | 6 | 10
    wheelOffsetMm?: number; // -10..+25 mm
    wheelSizeScale?: number; // 0.90..1.16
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
    driftAngleKit?: boolean;
    antiLagPop?: boolean;
    tcsMode?: 'on' | 'sport' | 'off';
    exhaustFlameColor?: 'orange' | 'blue' | 'purple';
    rimStyle?: RimStyleId;
    stancePreset?: StancePresetId;
    forgedInternals?: boolean;
    camStage?: number; // 0..3
    exhaustTune?: 'street' | 'straight' | 'antilag';
    titaniumExhaust?: boolean;
    carbonDriveshaft?: boolean;
    bigIntercooler?: boolean;
    sequentialGearbox?: boolean;
    carbonAeroKit?: boolean;
    fuelSystemStage?: number; // 0..3
    evSolidStateBattery?: boolean; // Solid-state cell pack (-140kg, +10% discharge power, cooler cells)
    evCarbonRotor?: boolean; // Carbon-sleeve 22,000 RPM rotor (+3000 RPM ceiling, +8% top-end power)
    evTwoSpeedGearbox?: boolean; // Porsche Taycan-style 2-speed EV transmission (+launch & +Vmax)
    evTorqueVectoring?: boolean; // Active per-wheel quad torque vectoring (+cornering grip & exit speed)
    evActiveThermalLoop?: boolean; // Cryo cell chiller loop (sustained Overboost without thermal derating)
    evSoundProfile?: EvSoundProfile; // Selectable EV acoustic sound generator
    bikeMods?: {
      exhaust?: boolean;
      stuntCage?: boolean;
      smokedScreen?: boolean;
      tailTidy?: boolean;
      goldForks?: boolean;
    };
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

export type HouseDecorThemeId = 'warm_oak' | 'dark_marble' | 'cyber_neon' | 'muji_minimal';

export type PlacedFurnitureKind =
  | 'bed_single'
  | 'bed_king'
  | 'bed_modern'
  | 'sofa_lounge'
  | 'stove_pro'
  | 'fridge_smart'
  | 'pc_desk'
  | 'tv_oled'
  | 'wardrobe_lux'
  | 'gym_rack'
  | 'hidden_safe'
  | 'cctv_system'
  | 'dining_table'
  | 'bathtub_spa'
  | 'plant_palm'
  | 'wall_partition'
  | 'door_partition'
  | 'arcade_cabinet'
  | 'pool_table'
  | 'mini_bar'
  | 'aquarium_wall'
  | 'bookshelf_lux'
  | 'floor_lamp_arc'
  | 'rug_persian'
  | 'car_sim_rig';

export interface PlacedFurnitureItem {
  id: string;
  kind: PlacedFurnitureKind;
  nameTh: string;
  x: number; // snapped to 0.5m grid inside room
  z: number;
  rotationDeg: number; // 0, 90, 180, 270
  costThb: number;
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
  accountFrozen?: boolean;
  dailyDepositUsedThb?: number;
  lastDepositDay?: number;
  /** Separate PromptPay / checking account balance distinct from physical cashThb */
  checkingThb?: number;
  /** Consecutive overdue rent billing days (1=warning, 2=utilities cut, 3=evicted) */
  rentOverdueDays?: number;
  /** True when unpaid rent has cut electricity & water at the current home */
  utilitiesCut?: boolean;
}

export interface CriminalOffense {
  id: string;
  day: number;
  chargeTh: string;
  severity: 1 | 2 | 3 | 4 | 5;
  fineThb: number;
  prisonDays: number;
  expunged: boolean;
}

export interface CriminalRecordState {
  offenses: CriminalOffense[];
  totalArrests: number;
  paroleDaysLeft: number;
  prisonGoodBehavior: number; // 0..100
  inmateCashThb: number;
  pendingBailThb: number;
}

export type DebtEscalationStage = 0 | 1 | 2 | 3 | 4 | 5;

export type PrivateSectorId = 'automotive' | 'construction' | 'energy' | 'ai_tech' | 'retail_sme';

export interface PrivateEquityHolding {
  companyId: string;
  nameTh: string;
  sector: PrivateSectorId;
  investedThb: number;
  equityPct: number; // 1..100
  dailyDividendRate: number; // e.g. 0.008..0.025
  riskLevel: 'low' | 'medium' | 'high';
  boughtDay: number;
}

export interface LandParcelOwned {
  parcelId: string;
  nameTh: string;
  districtTh: string;
  purchasePriceThb: number;
  currentValueThb: number;
  boughtDay: number;
  zonedFor: 'residential' | 'commercial' | 'beachfront' | 'industrial';
}

export interface RentalBuildingOwned {
  buildingId: string;
  nameTh: string;
  units: number;
  occupancyPct: number; // 0..100
  purchasePriceThb: number;
  monthlyRentPerUnitThb: number;
  conditionPct: number; // 0..100
  boughtDay: number;
}

export interface AiAppProject {
  projectId: string;
  nameTh: string;
  kind: 'mobile_app' | 'ai_model' | 'saas_platform' | 'indie_game';
  version: number;
  qualityScore: number; // 1..100
  activeUsers: number;
  dailyRevenueThb: number;
  dailyServerCostThb: number;
  bugsCount: number;
  launched: boolean;
  createdDay: number;
}

export interface InvestmentEmpireState {
  privateEquities: PrivateEquityHolding[];
  landParcels: LandParcelOwned[];
  rentalBuildings: RentalBuildingOwned[];
  aiAppProjects: AiAppProject[];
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

export interface ExchangeLotPosition {
  positionId: string;
  symbol: string;
  name: string;
  side: 'long' | 'short';
  lots: number;
  contractUnits: number;
  leverage: number;
  entryPrice: number;
  liquidationPriceUsd?: number;
  stopLossUsd?: number;
  takeProfitUsd?: number;
  fundingAccruedThb?: number;
  marginThb: number;
  openedDay: number;
}

export interface MortgagedAssetRecord {
  mortgageId: string;
  assetKind: 'vehicle' | 'property';
  assetRefId: string; // vehicle.instanceId or property.propertyId
  assetNameTh: string;
  principalThb: number;
  redeemCostThb: number;
  mortgagedDay: number;
}

export interface WebWalletLedgerEntry {
  id: string;
  site: 'siambet888' | 'siamexpro' | 'asset_desk';
  type: 'deposit' | 'withdraw' | 'mortgage' | 'redeem' | 'sell';
  amountThb: number;
  noteTh: string;
  day: number;
}

export type SkillKey = 'driving' | 'cooking' | 'mechanics' | 'coding' | 'charisma' | 'fitness';

export interface PlayerSkills {
  driving: number; // 0..100 XP (Lv 1..10)
  cooking: number;
  mechanics: number;
  coding: number;
  charisma: number;
  fitness: number;
}

export interface ActiveEducationState {
  degreeId: string;
  classesAttended: number;
  classesRequired: number;
  studyScore: number; // 0..100
  startedDay: number;
  lastAttendedDay: number;
}

export type LifeTimelineCategory =
  | 'life'
  | 'career'
  | 'money'
  | 'drama'
  | 'education'
  | 'crime'
  | 'relationship'
  | 'housing';

export interface LifeTimelineEntry {
  id: string;
  day: number;
  category: LifeTimelineCategory;
  icon: string;
  titleTh: string;
  detailTh: string;
}

export interface DelayedConsequence {
  id: string;
  triggerDay: number;
  titleTh: string;
  detailTh: string;
  icon: string;
  cashDelta?: number;
  bankDelta?: number;
  stressDelta?: number;
  happinessDelta?: number;
  smartsDelta?: number;
  reputationDelta?: number;
  healthDelta?: number;
  wantedDelta?: number;
  skillKey?: SkillKey;
  skillXpDelta?: number;
  npcId?: string;
  npcTrustDelta?: number;
}

export interface NpcRelationship {
  npcId: string;
  nameTh: string;
  roleTh: string;
  avatarEmoji: string;
  trust: number; // 0..100
  grudge: number; // 0..100
  lastEventDay: number;
  memoryNoteTh: string;
}

export interface BitLifeDramaChoice {
  choiceId: string;
  labelTh: string;
  hintTh: string;
  cashDelta?: number;
  bankDelta?: number;
  stressDelta?: number;
  happinessDelta?: number;
  smartsDelta?: number;
  reputationDelta?: number;
  healthDelta?: number;
  energyDelta?: number;
  wantedDelta?: number;
  creditScoreDelta?: number;
  skillKey?: SkillKey;
  skillXpDelta?: number;
  npcId?: string;
  npcNameTh?: string;
  npcRoleTh?: string;
  npcEmoji?: string;
  npcTrustDelta?: number;
  npcGrudgeDelta?: number;
  outcomeTh: string;
  delayed?: Omit<DelayedConsequence, 'id' | 'triggerDay'> & { delayDays: number };
}

export interface BitLifeDramaEvent {
  eventId: string;
  day: number;
  category: 'career' | 'family' | 'money' | 'love' | 'street' | 'health';
  icon: string;
  titleTh: string;
  bodyTh: string;
  choices: BitLifeDramaChoice[];
}

export interface ExchangePendingOrder {
  orderId: string;
  symbol: string;
  name: string;
  orderType: 'limit' | 'stop';
  side: 'long' | 'short';
  triggerPriceUsd: number;
  lots: number;
  contractUnits: number;
  leverage: number;
  marginThb: number;
  totalDebitThb: number;
  stopLossUsd?: number;
  takeProfitUsd?: number;
  createdDay: number;
}

export interface InstallmentLoanRecord {
  loanId: string;
  assetKind: 'property' | 'vehicle';
  assetRefId: string;
  assetNameTh: string;
  principalOriginalThb: number;
  principalRemainingThb: number;
  annualAprPct: number;
  monthlyPaymentThb: number;
  monthsRemaining: number;
  missedPayments: number;
  nextDueDay: number;
}

export interface CashflowDaySummary {
  day: number;
  incomeThb: number;
  expenseThb: number;
  tradingNetThb: number;
  gamblingNetThb: number;
  loanPaidThb: number;
  taxPaidThb: number;
}

export interface GameState {
  version: number;
  day: number;
  hour: number;
  minute: number;
  origin: LifeOrigin;
  cashThb: number;
  dirtyCashThb?: number; // unlaundered underworld cash
  dailyLaunderedThb?: number; // cumulative laundered amount on lastLaunderDay
  lastLaunderDay?: number;
  safeCashThb?: number; // hidden safe cash protected from raids/freeze
  casinoWalletThb?: number; // standalone SiamBet888.com web wallet (deposit/withdraw only)
  exchangeWalletThb?: number; // standalone SiamExPro.io 1,000+ coin exchange wallet
  exchangePositions?: ExchangeLotPosition[];
  exchangePendingOrders?: ExchangePendingOrder[];
  installmentLoans?: InstallmentLoanRecord[];
  cashflowHistory?: CashflowDaySummary[];
  mortgagedAssets?: MortgagedAssetRecord[];
  webWalletLedger?: WebWalletLedgerEntry[];
  bank: BankAccount;
  stats: GameStats;
  career: ActiveCareer | null;
  degrees: string[];
  uniEnrollment?: UniversityEnrollment | null;
  activeEducation?: ActiveEducationState | null;
  skills?: PlayerSkills;
  librarySessionsDone?: number;
  pcRig?: PcRigState;
  playerShops?: PlayerShopOwned[];
  accountingLog?: AccountingRecord[];
  lifeTimeline?: LifeTimelineEntry[];
  pendingConsequences?: DelayedConsequence[];
  npcRelationships?: Record<string, NpcRelationship>;
  pendingDramaEvent?: BitLifeDramaEvent | null;
  vehicles: VehicleOwned[];
  activeVehicleInstanceId: string | null;
  realEstates: RealEstateOwned[];
  currentPropertyId: string;
  furnitureOwned: string[];
  placedFurniture?: Record<string, PlacedFurnitureItem[]>;
  inventory: InventoryItem[];
  outfit: PlayerOutfit;
  ownedOutfits?: string[];
  pendingOrders?: PendingDeliveryOrder[];
  luxuryAssets?: LuxuryAssetOwned[];
  businessesOwned?: BusinessOwned[];
  investments?: InvestmentEmpireState;
  criminalRecord?: CriminalRecordState;
  debtStage?: DebtEscalationStage;
  debtNoticeTh?: string | null;
  hotwireKitOwned?: boolean;
  watches: string[];
  partner: PartnerProfile | null;
  pets: string[];
  activePhoneId: string;
  phonesOwned: string[];
  installedApps?: string[];
  equippedHandItem?: EquippedHandItem;
  taxState?: {
    accruedIncomeThb: number;
    accruedTradingGainThb: number;
    deductionsThb: number;
    lastFiledDay: number;
    unpaidPenaltyThb: number;
    totalFiledCount: number;
  };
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
