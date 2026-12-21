export type HousingTier = 1 | 2 | 3 | 4 | 5;

export type LifeOrigin = 'poor' | 'middle' | 'rich';

export type WorldZoneId = 'city' | 'home' | 'diner' | 'mart' | 'office' | 'showroom';

export type WeatherType = 'clear' | 'rain';

export type AssetPropType = 'condo' | 'penthouse' | 'mansion' | 'car' | 'watch' | 'gold';

export interface TangibleAsset {
  id: string;
  nameTh: string;
  subtitleTh: string;
  propType: AssetPropType;
  marketValue: number;
  status: 'owned' | 'pawned' | 'sold' | 'seized';
  pawnPrincipal: number;
  pawnDailyRate: number;
  pawnDueDay: number | null;
  weeklyUpkeep: number;
}

export interface FriendContact {
  id: string;
  nameTh: string;
  relationTh: string;
  trust: number; // 0..100
  loanOutstanding: number;
  maxBorrow: number;
  dueDay: number | null;
  status: 'good' | 'strained' | 'cut_off';
}

export interface LoanRecord {
  id: string;
  lenderType: 'bank' | 'shark';
  lenderNameTh: string;
  principal: number;
  balance: number;
  dailyRate: number;
  openedDay: number;
  dueDay: number;
  missedDays: number;
}

export interface CareerState {
  jobId: string;
  titleTh: string;
  level: number;
  weeklySalary: number;
  performance: number; // 0..100
  employed: boolean;
  warnings: number;
  workedToday: boolean;
}

export interface BitLifeStats {
  health: number; // 0..100
  smarts: number; // 0..100
  looks: number; // 0..100
  happiness: number; // 0..100
  reputation: number; // 0..100
  hunger: number; // 0..100 (100 = full, 0 = starving)
  tilt: number; // 0..100 (gambling tilt/chasing heat)
  ageYears: number;
}

export interface EducationState {
  completedIds: string[];
  activeCourseId: string | null;
  daysRemaining: number;
}

export interface FixedIncomeHolding {
  id: string;
  productId: string;
  nameTh: string;
  kind: 'gov_bond' | 'corp_bond' | 'junk_bond' | 'mutual_fund' | 'fixed_deposit';
  principal: number;
  currentValue: number;
  annualYield: number;
  defaultRiskWeekly: number;
  maturityDay: number | null; // for fixed_deposit lock
  defaulted: boolean;
}

export interface RentalProperty {
  id: string;
  nameTh: string;
  subtitleTh: string;
  price: number;
  weeklyRent: number;
  owned: boolean;
}

export interface VehicleItem {
  id: string;
  modelId: string;
  nameTh: string;
  colorHex: string;
  topSpeed: number; // 18..46 m/s in 3D city
  value: number;
  stolen: boolean;
  fuel?: number; // 0..100
  health?: number; // 0..100
  hasSpoiler?: boolean;
  nitroLevel?: number; // 0..2
  hotCar?: boolean; // Police remember this vehicle in Heat system
}

export interface InventoryItem {
  itemId: string;
  nameTh: string;
  kind: 'food' | 'drink' | 'coffee' | 'gift';
  hungerRestore: number;
  energyRestore: number;
  stressDelta: number;
  tiltDelta: number;
  qty: number;
}

export type OutfitStyleTag =
  | 'tee'
  | 'hoodie'
  | 'streetwear'
  | 'blazer'
  | 'leather'
  | 'tracksuit'
  | 'tux';

export type OutfitAccessory =
  | 'none'
  | 'cap'
  | 'beanie'
  | 'sunglasses'
  | 'chain'
  | 'cap_chain'
  | 'glasses_chain';

export interface OutfitState {
  id: string;
  nameTh: string;
  brandTh?: string;
  styleTag?: OutfitStyleTag;
  accessory?: OutfitAccessory;
  shirtHex: string;
  secondaryHex?: string;
  pantsHex: string;
  shoeHex?: string;
  hairHex: string;
  skinHex: string;
  looksBonus: number;
  ownedOutfitIds: string[];
}

export interface ActiveGigMission {
  id: string;
  kind: 'delivery' | 'taxi';
  titleTh: string;
  phase: 'pickup' | 'dropoff';
  pickupLabelTh: string;
  pickupX: number;
  pickupZ: number;
  dropoffLabelTh: string;
  dropoffX: number;
  dropoffZ: number;
  basePay: number;
  tipBonus: number;
  timeLimitSec: number;
  elapsedSec: number;
  damageTaken: number;
}

export interface PartnerState {
  id: string;
  nameTh: string;
  occupationTh: string;
  looks: number;
  affection: number; // 0..100
  married: boolean;
  hasPrenup: boolean;
  metDay: number;
}

export interface CrimeState {
  wantedLevel: number; // 0..5 stars
  heatLevel?: number; // 0..100 persistent investigation Heat (reset by outfit/paint)
  inPrisonDays: number;
  totalCrimesCommitted: number;
  mafiaRespect: number; // 0..100
  creditCardBalance: number;
  creditCardLimit: number;
  taxOwed: number;
  taxEvadedCount: number;
}

export interface LifeEventChoice {
  id: string;
  labelTh: string;
  hintTh: string;
}

export interface LifeEventModalData {
  id: string;
  titleTh: string;
  bodyTh: string;
  category: 'life' | 'romance' | 'crime' | 'finance' | 'health';
  choices: LifeEventChoice[];
}

export type MarketRegime = 'bull' | 'bear' | 'sideways' | 'volatile';

export interface OhlcCandle {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type StockSector =
  | 'etf'
  | 'dividend'
  | 'tech'
  | 'volatile'
  | 'thai'
  | 'gold'
  | 'auto'
  | 'realestate'
  | 'football';

export interface CompanyProductRecord {
  id: string;
  nameTh: string;
  category: 'car' | 'realestate' | 'chip' | 'device' | 'pharma' | 'retail' | 'football_transfer' | 'stadium' | 'sponsor';
  launchedDay: number;
  retailPriceUsd: number;
  quarterlyRevenueUsd: number;
  qualityScore: number; // 1..100
  specSummaryTh: string;
  /** Optional vehicle blueprint when designed inside Automaker Car Studio */
  carBlueprint?: {
    bodyStyle: 'compact' | 'sedan' | 'ev_sedan' | 'coupe' | 'suv' | 'pickup' | 'supercar';
    horsepower: number;
    torqueNm: number;
    weightKg: number;
    topSpeed: number;
    downforce: number;
    fuelType: 'gasoline' | 'hybrid' | 'ev';
    drivetrain: 'fwd' | 'rwd' | 'awd';
    colorHex: string;
  };
}

export interface FootballClubState {
  leagueTh: string;
  stadiumNameTh: string;
  stadiumCapacity: number;
  squadRating: number; // 55..99
  fanbaseMillions: number;
  leaguePosition: number; // 1..20
  trophiesWon: number;
  wins: number;
  draws: number;
  losses: number;
  ticketPriceUsd: number;
  sponsorAnnualUsd: number;
  starPlayers: string[];
  lastMatchSummaryTh: string | null;
}

export interface StockAsset {
  symbol: string;
  nameTh: string;
  sector: StockSector;
  price: number;
  prevClose: number;
  fairValue?: number;
  currency?: 'USD' | 'THB';
  totalShares?: number;
  publicFloat?: number;
  pentUpDemand?: number; // 0..100 scarcity bid pressure built while cornered
  lastCloseDay?: number;
  quarterlyProfitUsd?: number;
  rdLevel?: number;
  marketingLevel?: number;
  privatized?: boolean;
  customProducts?: CompanyProductRecord[];
  footballState?: FootballClubState;
  history: number[];
  ohlc?: OhlcCandle[];
  volatility: number;
  baseVol: number;
  regime: MarketRegime;
  dividendYieldAnnual: number;
  sharesOwned: number;
  avgCost: number;
  shortShares?: number;
  shortAvgCost?: number;
}

export interface OptionPosition {
  id: string;
  symbol: string;
  optionType: 'call' | 'put';
  strike: number;
  contracts: number;
  entryPremium: number;
  currentPremium: number;
  expiryDay: number;
}

export interface CryptoAsset {
  symbol: string;
  nameTh: string;
  price: number;
  prevPrice: number;
  history: number[];
  ohlc?: OhlcCandle[];
  volatility: number;
  baseVol: number;
  regime: MarketRegime;
  isMeme: boolean;
  rugRiskPerTick: number;
  rugged: boolean;
  spotOwned: number;
  avgCost: number;
}

export interface PerpPosition {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  leverage: number;
  margin: number;
  entryPrice: number;
  sizeUsd: number;
  liqPrice: number;
  fundingPaid: number;
  openedDay: number;
}

export interface PredictionMarket {
  id: string;
  questionTh: string;
  categoryTh: string;
  yesPrice: number;
  resolveDay: number;
  resolvedOutcome: 'YES' | 'NO' | null;
  yesShares: number;
  noShares: number;
  avgYesCost: number;
  avgNoCost: number;
  history: number[];
  lastNewsTh: string;
}

export type CsRarity = 'blue' | 'purple' | 'pink' | 'red' | 'gold';
export type CsWear = 'FN' | 'MW' | 'FT' | 'WW' | 'BS';

export interface CsSkinItem {
  id: string;
  caseId: string;
  weapon: string;
  skinName: string;
  rarity: CsRarity;
  floatVal: number;
  wear: CsWear;
  statTrak: boolean;
  isGloves: boolean;
  marketValue: number;
  accentHex: string;
  displayed: boolean;
}

export type TcgRarity = 'common' | 'uncommon' | 'holo' | 'double_rare' | 'ir' | 'sir';

export interface TcgCardItem {
  id: string;
  packId: string;
  setNameTh: string;
  cardName: string;
  rarity: TcgRarity;
  isVintage: boolean;
  rawValue: number;
  gradingStatus: 'raw' | 'pending' | 'graded';
  grade: number | null;
  gradedValue: number;
  readyDay: number | null;
  accentHex: string;
  displayed: boolean;
}

export interface PhoneMessage {
  id: string;
  day: number;
  hour: number;
  senderTh: string;
  category: 'work' | 'friend' | 'bank' | 'shark' | 'market' | 'system' | 'crime' | 'romance';
  bodyTh: string;
  urgent?: boolean;
  read: boolean;
}

export interface CasinoStats {
  roundsPlayed: number;
  netProfit: number;
}

export type EndingType =
  | null
  | 'billionaire'
  | 'tycoon'
  | 'happy_family'
  | 'kingpin'
  | 'bankrupt'
  | 'prison_lifer'
  | 'health_collapse';

export interface LifeSimState {
  origin: LifeOrigin;
  day: number;
  hour: number; // 0..23.99
  cash: number;
  energy: number; // 0..100
  stress: number; // 0..100
  creditScore: number; // 300..850
  housingTier: HousingTier;
  stats: BitLifeStats;
  education: EducationState;
  career: CareerState;
  assets: TangibleAsset[];
  fixedIncome: FixedIncomeHolding[];
  rentals: RentalProperty[];
  vehicles: VehicleItem[];
  activeVehicleId: string | null;
  inventory: InventoryItem[];
  outfit: OutfitState;
  activeGig: ActiveGigMission | null;
  weather: WeatherType;
  partner: PartnerState | null;
  pets: string[];
  crime: CrimeState;
  pendingEvent: LifeEventModalData | null;
  friends: FriendContact[];
  loans: LoanRecord[];
  stocks: StockAsset[];
  options: OptionPosition[];
  cryptos: CryptoAsset[];
  perps: PerpPosition[];
  markets: PredictionMarket[];
  skins: CsSkinItem[];
  cards: TcgCardItem[];
  messages: PhoneMessage[];
  casinoStats: CasinoStats;
  netWorthHistory: number[];
  whatIfHistory: number[]; // Baseline net worth if player never gambled and only worked + bought ETFs/Bonds
  peakNetWorth: number;
  totalPassiveEarned: number;
  totalSalaryEarned: number;
  endingType: EndingType;
  bankrupt: boolean;
  endedReason: string | null;
}
