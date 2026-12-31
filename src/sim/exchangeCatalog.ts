import { REAL_ESTATE_CATALOG } from '../data/realEstate';
import { VEHICLE_CATALOG } from '../data/vehicles';
import {
  ExchangeLotPosition,
  ExchangePendingOrder,
  GameState,
  MortgagedAssetRecord,
  WebWalletLedgerEntry,
} from '../types/game';
import { getLeverageBracketForNotional } from './marketRealism';

export type ExchangeCategoryId =
  | 'all'
  | 'crypto_major'
  | 'meme'
  | 'ai_defi'
  | 'layer2'
  | 'gamefi'
  | 'us_stocks'
  | 'th_stocks'
  | 'etf_funds'
  | 'bonds_reit'
  | 'commodities'
  | 'forex_gold';

export interface ExchangeAssetDef {
  id: string;
  symbol: string;
  name: string;
  category: Exclude<ExchangeCategoryId, 'all'>;
  basePriceUsd: number;
  contractUnits: number; // Units per 1.00 Standard Lot
  volatility: number; // 0.002 .. 0.08
  maxLeverage: number;
  quoteCurrency: 'USDT' | 'USD' | 'THB';
  dividendYieldPct?: number; // Annual dividend / coupon yield %
  sectorTh?: string;
}

export const EXCHANGE_USD_TO_THB = 35;

export const LOT_SIZE_PRESETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0, 10.0] as const;

export const EXCHANGE_CATEGORIES: ReadonlyArray<{ id: ExchangeCategoryId; labelTh: string }> = [
  { id: 'all', labelTh: 'ทั้งหมด 1,040+' },
  { id: 'us_stocks', labelTh: 'หุ้นสหรัฐ' },
  { id: 'th_stocks', labelTh: 'หุ้นไทย SET' },
  { id: 'etf_funds', labelTh: 'กองทุน & ETF' },
  { id: 'bonds_reit', labelTh: 'พันธบัตร & REIT' },
  { id: 'commodities', labelTh: 'โภคภัณฑ์โลก' },
  { id: 'forex_gold', labelTh: 'Forex & ทองคำ' },
  { id: 'crypto_major', labelTh: 'Crypto หลัก' },
  { id: 'ai_defi', labelTh: 'AI & DeFi' },
  { id: 'meme', labelTh: 'Meme Coin' },
  { id: 'layer2', labelTh: 'Layer-2' },
  { id: 'gamefi', labelTh: 'GameFi & RWA' },
];

const FLAGSHIP_ASSETS: ExchangeAssetDef[] = [
  // Crypto Major (25)
  { id: 'BTCUSDT', symbol: 'BTC/USDT', name: 'Bitcoin', category: 'crypto_major', basePriceUsd: 92450, contractUnits: 1, volatility: 0.022, maxLeverage: 200, quoteCurrency: 'USDT' },
  { id: 'ETHUSDT', symbol: 'ETH/USDT', name: 'Ethereum', category: 'crypto_major', basePriceUsd: 3380, contractUnits: 10, volatility: 0.026, maxLeverage: 200, quoteCurrency: 'USDT' },
  { id: 'SOLUSDT', symbol: 'SOL/USDT', name: 'Solana', category: 'crypto_major', basePriceUsd: 218, contractUnits: 100, volatility: 0.036, maxLeverage: 150, quoteCurrency: 'USDT' },
  { id: 'BNBUSDT', symbol: 'BNB/USDT', name: 'BNB Chain', category: 'crypto_major', basePriceUsd: 685, contractUnits: 20, volatility: 0.024, maxLeverage: 150, quoteCurrency: 'USDT' },
  { id: 'XRPUSDT', symbol: 'XRP/USDT', name: 'Ripple', category: 'crypto_major', basePriceUsd: 2.38, contractUnits: 5000, volatility: 0.038, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'ADAUSDT', symbol: 'ADA/USDT', name: 'Cardano', category: 'crypto_major', basePriceUsd: 0.94, contractUnits: 10000, volatility: 0.034, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'DOGEUSDT', symbol: 'DOGE/USDT', name: 'Dogecoin', category: 'meme', basePriceUsd: 0.34, contractUnits: 25000, volatility: 0.052, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'SUIUSDT', symbol: 'SUI/USDT', name: 'Sui Network', category: 'crypto_major', basePriceUsd: 4.15, contractUnits: 2500, volatility: 0.044, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'TONUSDT', symbol: 'TON/USDT', name: 'Toncoin', category: 'crypto_major', basePriceUsd: 5.65, contractUnits: 2000, volatility: 0.032, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'AVAXUSDT', symbol: 'AVAX/USDT', name: 'Avalanche', category: 'crypto_major', basePriceUsd: 42.5, contractUnits: 250, volatility: 0.035, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'LINKUSDT', symbol: 'LINK/USDT', name: 'Chainlink', category: 'ai_defi', basePriceUsd: 24.8, contractUnits: 500, volatility: 0.031, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'DOTUSDT', symbol: 'DOT/USDT', name: 'Polkadot', category: 'crypto_major', basePriceUsd: 8.4, contractUnits: 1000, volatility: 0.032, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'NEARUSDT', symbol: 'NEAR/USDT', name: 'NEAR Protocol', category: 'ai_defi', basePriceUsd: 6.1, contractUnits: 1500, volatility: 0.037, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'ARBUSDT', symbol: 'ARB/USDT', name: 'Arbitrum', category: 'layer2', basePriceUsd: 0.92, contractUnits: 10000, volatility: 0.04, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'OPUSDT', symbol: 'OP/USDT', name: 'Optimism', category: 'layer2', basePriceUsd: 2.15, contractUnits: 5000, volatility: 0.04, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'PEPEUSDT', symbol: 'PEPE/USDT', name: 'Pepe Coin', category: 'meme', basePriceUsd: 0.000021, contractUnits: 500000000, volatility: 0.068, maxLeverage: 75, quoteCurrency: 'USDT' },
  { id: 'WIFUSDT', symbol: 'WIF/USDT', name: 'dogwifhat', category: 'meme', basePriceUsd: 2.85, contractUnits: 3500, volatility: 0.065, maxLeverage: 75, quoteCurrency: 'USDT' },
  { id: 'BONKUSDT', symbol: 'BONK/USDT', name: 'Bonk', category: 'meme', basePriceUsd: 0.000038, contractUnits: 250000000, volatility: 0.064, maxLeverage: 75, quoteCurrency: 'USDT' },
  { id: 'MOODENGUSDT', symbol: 'MOODENG/USDT', name: 'Moo Deng BKK', category: 'meme', basePriceUsd: 0.48, contractUnits: 20000, volatility: 0.075, maxLeverage: 50, quoteCurrency: 'USDT' },
  { id: 'POPCATUSDT', symbol: 'POPCAT/USDT', name: 'Popcat', category: 'meme', basePriceUsd: 1.32, contractUnits: 8000, volatility: 0.068, maxLeverage: 75, quoteCurrency: 'USDT' },
  { id: 'RENDERUSDT', symbol: 'RENDER/USDT', name: 'Render AI', category: 'ai_defi', basePriceUsd: 8.9, contractUnits: 1200, volatility: 0.045, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'TAOUSDT', symbol: 'TAO/USDT', name: 'Bittensor AI', category: 'ai_defi', basePriceUsd: 540, contractUnits: 20, volatility: 0.048, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'AAVEUSDT', symbol: 'AAVE/USDT', name: 'Aave DeFi', category: 'ai_defi', basePriceUsd: 318, contractUnits: 35, volatility: 0.036, maxLeverage: 100, quoteCurrency: 'USDT' },
  { id: 'IMXUSDT', symbol: 'IMX/USDT', name: 'Immutable X', category: 'gamefi', basePriceUsd: 1.68, contractUnits: 6000, volatility: 0.045, maxLeverage: 75, quoteCurrency: 'USDT' },
  { id: 'ONDOUSDT', symbol: 'ONDO/USDT', name: 'Ondo RWA', category: 'gamefi', basePriceUsd: 1.54, contractUnits: 6500, volatility: 0.041, maxLeverage: 75, quoteCurrency: 'USDT' },

  // Forex & Gold (15)
  { id: 'XAUUSD', symbol: 'XAU/USD', name: 'ทองคำโลก (Spot Gold)', category: 'forex_gold', basePriceUsd: 2685, contractUnits: 10, volatility: 0.009, maxLeverage: 500, quoteCurrency: 'USD' },
  { id: 'XAGUSD', symbol: 'XAG/USD', name: 'แร่เงิน (Spot Silver)', category: 'forex_gold', basePriceUsd: 31.4, contractUnits: 500, volatility: 0.014, maxLeverage: 200, quoteCurrency: 'USD' },
  { id: 'EURUSD', symbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'forex_gold', basePriceUsd: 1.084, contractUnits: 10000, volatility: 0.004, maxLeverage: 500, quoteCurrency: 'USD' },
  { id: 'GBPUSD', symbol: 'GBP/USD', name: 'British Pound / USD', category: 'forex_gold', basePriceUsd: 1.272, contractUnits: 10000, volatility: 0.005, maxLeverage: 500, quoteCurrency: 'USD' },
  { id: 'USDJPY', symbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'forex_gold', basePriceUsd: 151.8, contractUnits: 100, volatility: 0.006, maxLeverage: 500, quoteCurrency: 'USD' },
  { id: 'USDTHB', symbol: 'USD/THB', name: 'US Dollar / Thai Baht', category: 'forex_gold', basePriceUsd: 34.85, contractUnits: 300, volatility: 0.005, maxLeverage: 200, quoteCurrency: 'THB' },
  { id: 'WTIUSD', symbol: 'WTI/USD', name: 'Crude Oil WTI', category: 'forex_gold', basePriceUsd: 71.6, contractUnits: 150, volatility: 0.015, maxLeverage: 200, quoteCurrency: 'USD' },
  { id: 'NAS100', symbol: 'NAS100', name: 'Nasdaq 100 Index', category: 'forex_gold', basePriceUsd: 21450, contractUnits: 1, volatility: 0.011, maxLeverage: 200, quoteCurrency: 'USD' },
  { id: 'SPX500', symbol: 'SPX500', name: 'S&P 500 Index', category: 'forex_gold', basePriceUsd: 6040, contractUnits: 2, volatility: 0.009, maxLeverage: 200, quoteCurrency: 'USD' },
  { id: 'US30', symbol: 'US30', name: 'Dow Jones 30', category: 'forex_gold', basePriceUsd: 44120, contractUnits: 0.5, volatility: 0.008, maxLeverage: 200, quoteCurrency: 'USD' },

  // US Stocks (22 Real-World Blue-Chips & Growth Leaders)
  { id: 'NVDA', symbol: 'NVDA', name: 'NVIDIA Corp.', category: 'us_stocks', basePriceUsd: 142.5, contractUnits: 100, volatility: 0.025, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.03, sectorTh: 'เซมิคอนดักเตอร์' },
  { id: 'AAPL', symbol: 'AAPL', name: 'Apple Inc.', category: 'us_stocks', basePriceUsd: 234.8, contractUnits: 50, volatility: 0.014, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.44, sectorTh: 'เทคโนโลยี' },
  { id: 'TSLA', symbol: 'TSLA', name: 'Tesla Inc.', category: 'us_stocks', basePriceUsd: 356.2, contractUnits: 40, volatility: 0.034, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'ยานยนต์ EV' },
  { id: 'MSFT', symbol: 'MSFT', name: 'Microsoft Corp.', category: 'us_stocks', basePriceUsd: 428.5, contractUnits: 25, volatility: 0.014, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.72, sectorTh: 'ซอฟต์แวร์ & คลาวด์' },
  { id: 'META', symbol: 'META', name: 'Meta Platforms', category: 'us_stocks', basePriceUsd: 592.0, contractUnits: 20, volatility: 0.02, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.34, sectorTh: 'โซเชียล & AI' },
  { id: 'AMZN', symbol: 'AMZN', name: 'Amazon.com', category: 'us_stocks', basePriceUsd: 214.0, contractUnits: 50, volatility: 0.018, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'อีคอมเมิร์ซ & คลาวด์' },
  { id: 'GOOGL', symbol: 'GOOGL', name: 'Alphabet Inc.', category: 'us_stocks', basePriceUsd: 179.4, contractUnits: 60, volatility: 0.016, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.45, sectorTh: 'เทคโนโลยี & AI' },
  { id: 'AMD', symbol: 'AMD', name: 'AMD Semiconductors', category: 'us_stocks', basePriceUsd: 148.2, contractUnits: 80, volatility: 0.026, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'เซมิคอนดักเตอร์' },
  { id: 'MSTR', symbol: 'MSTR', name: 'MicroStrategy', category: 'us_stocks', basePriceUsd: 395.0, contractUnits: 30, volatility: 0.055, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'คลัง Bitcoin' },
  { id: 'PLTR', symbol: 'PLTR', name: 'Palantir AI', category: 'us_stocks', basePriceUsd: 66.8, contractUnits: 150, volatility: 0.032, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'ซอฟต์แวร์ AI' },
  { id: 'AVGO', symbol: 'AVGO', name: 'Broadcom Inc.', category: 'us_stocks', basePriceUsd: 176.5, contractUnits: 60, volatility: 0.022, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 1.25, sectorTh: 'เซมิคอนดักเตอร์' },
  { id: 'JPM', symbol: 'JPM', name: 'JPMorgan Chase', category: 'us_stocks', basePriceUsd: 242.4, contractUnits: 45, volatility: 0.013, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 2.08, sectorTh: 'ธนาคารสหรัฐ' },
  { id: 'VISA', symbol: 'V', name: 'Visa Inc.', category: 'us_stocks', basePriceUsd: 312.0, contractUnits: 35, volatility: 0.011, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.76, sectorTh: 'การชำระเงิน' },
  { id: 'WMT', symbol: 'WMT', name: 'Walmart Inc.', category: 'us_stocks', basePriceUsd: 92.6, contractUnits: 110, volatility: 0.01, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.91, sectorTh: 'ค้าปลีกโลก' },
  { id: 'NFLX', symbol: 'NFLX', name: 'Netflix Inc.', category: 'us_stocks', basePriceUsd: 892.0, contractUnits: 12, volatility: 0.024, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'สตรีมมิ่ง' },
  { id: 'UNH', symbol: 'UNH', name: 'UnitedHealth Group', category: 'us_stocks', basePriceUsd: 585.0, contractUnits: 18, volatility: 0.013, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 1.44, sectorTh: 'สุขภาพ & ประกัน' },
  { id: 'COST', symbol: 'COST', name: 'Costco Wholesale', category: 'us_stocks', basePriceUsd: 964.0, contractUnits: 10, volatility: 0.012, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.48, sectorTh: 'ค้าส่ง' },
  { id: 'DIS', symbol: 'DIS', name: 'Walt Disney Co.', category: 'us_stocks', basePriceUsd: 114.5, contractUnits: 90, volatility: 0.018, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.85, sectorTh: 'บันเทิง' },
  { id: 'UBER', symbol: 'UBER', name: 'Uber Technologies', category: 'us_stocks', basePriceUsd: 72.4, contractUnits: 140, volatility: 0.025, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'แพลตฟอร์มขนส่ง' },
  { id: 'COIN', symbol: 'COIN', name: 'Coinbase Global', category: 'us_stocks', basePriceUsd: 298.0, contractUnits: 35, volatility: 0.048, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'ตลาดคริปโต' },
  { id: 'ARM', symbol: 'ARM', name: 'Arm Holdings', category: 'us_stocks', basePriceUsd: 146.0, contractUnits: 70, volatility: 0.031, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'สถาปัตยกรรมชิป' },
  { id: 'ORCL', symbol: 'ORCL', name: 'Oracle Corp.', category: 'us_stocks', basePriceUsd: 184.2, contractUnits: 55, volatility: 0.019, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 0.88, sectorTh: 'คลาวด์ & ดาต้าเบส' },

  // Thai SET50 Real Blue-Chips (26 Stocks)
  { id: 'PTTBK', symbol: 'PTT.BK', name: 'ปตท. (PTT)', category: 'th_stocks', basePriceUsd: 0.96, contractUnits: 10000, volatility: 0.012, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 5.8, sectorTh: 'พลังงาน' },
  { id: 'PTTEPBK', symbol: 'PTTEP.BK', name: 'ปตท.สผ. (PTTEP)', category: 'th_stocks', basePriceUsd: 3.68, contractUnits: 2800, volatility: 0.017, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 7.2, sectorTh: 'สำรวจพลังงาน' },
  { id: 'AOTBK', symbol: 'AOT.BK', name: 'ท่าอากาศยานไทย (AOT)', category: 'th_stocks', basePriceUsd: 1.78, contractUnits: 6000, volatility: 0.015, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 1.6, sectorTh: 'ท่องเที่ยว' },
  { id: 'DELTABK', symbol: 'DELTA.BK', name: 'เดลต้า อีเลคโทรนิคส์', category: 'th_stocks', basePriceUsd: 4.35, contractUnits: 2500, volatility: 0.032, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 0.6, sectorTh: 'อิเล็กทรอนิกส์' },
  { id: 'ADVANCBK', symbol: 'ADVANC.BK', name: 'เอไอเอส (ADVANC)', category: 'th_stocks', basePriceUsd: 8.15, contractUnits: 1500, volatility: 0.013, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.9, sectorTh: 'สื่อสาร' },
  { id: 'CPALLBK', symbol: 'CPALL.BK', name: 'ซีพี ออลล์ (7-11)', category: 'th_stocks', basePriceUsd: 1.82, contractUnits: 6000, volatility: 0.014, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 2.1, sectorTh: 'ค้าปลีก' },
  { id: 'KBANKBK', symbol: 'KBANK.BK', name: 'ธนาคารกสิกรไทย', category: 'th_stocks', basePriceUsd: 4.42, contractUnits: 2500, volatility: 0.013, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 5.1, sectorTh: 'ธนาคาร' },
  { id: 'SCBBK', symbol: 'SCB.BK', name: 'เอสซีบี เอกซ์ (SCBX)', category: 'th_stocks', basePriceUsd: 3.28, contractUnits: 3000, volatility: 0.013, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 8.4, sectorTh: 'ธนาคาร' },
  { id: 'BBLBK', symbol: 'BBL.BK', name: 'ธนาคารกรุงเทพ (BBL)', category: 'th_stocks', basePriceUsd: 4.32, contractUnits: 2400, volatility: 0.012, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 4.7, sectorTh: 'ธนาคาร' },
  { id: 'KTBBK', symbol: 'KTB.BK', name: 'ธนาคารกรุงไทย (KTB)', category: 'th_stocks', basePriceUsd: 0.62, contractUnits: 16000, volatility: 0.014, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 4.9, sectorTh: 'ธนาคาร' },
  { id: 'TTBBK', symbol: 'TTB.BK', name: 'ทีเอ็มบีธนชาต (TTB)', category: 'th_stocks', basePriceUsd: 0.056, contractUnits: 180000, volatility: 0.014, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 6.4, sectorTh: 'ธนาคาร' },
  { id: 'GULFBK', symbol: 'GULF.BK', name: 'กัลฟ์ เอ็นเนอร์จี', category: 'th_stocks', basePriceUsd: 1.74, contractUnits: 6000, volatility: 0.018, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 1.8, sectorTh: 'โรงไฟฟ้า' },
  { id: 'BDMSBK', symbol: 'BDMS.BK', name: 'กรุงเทพดุสิตเวชการ', category: 'th_stocks', basePriceUsd: 0.78, contractUnits: 12000, volatility: 0.014, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 2.9, sectorTh: 'โรงพยาบาล' },
  { id: 'BHBK', symbol: 'BH.BK', name: 'โรงพยาบาลบำรุงราษฎร์ (BH)', category: 'th_stocks', basePriceUsd: 6.18, contractUnits: 1600, volatility: 0.016, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 2.3, sectorTh: 'โรงพยาบาล' },
  { id: 'TRUEBK', symbol: 'TRUE.BK', name: 'ทรู คอร์ปอเรชั่น', category: 'th_stocks', basePriceUsd: 0.34, contractUnits: 30000, volatility: 0.022, maxLeverage: 20, quoteCurrency: 'THB', sectorTh: 'สื่อสาร' },
  { id: 'CPNBK', symbol: 'CPN.BK', name: 'เซ็นทรัลพัฒนา (CPN)', category: 'th_stocks', basePriceUsd: 1.84, contractUnits: 5500, volatility: 0.015, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.1, sectorTh: 'อสังหาฯ & ศูนย์การค้า' },
  { id: 'CRCBK', symbol: 'CRC.BK', name: 'เซ็นทรัล รีเทล (CRC)', category: 'th_stocks', basePriceUsd: 0.98, contractUnits: 10000, volatility: 0.017, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 1.9, sectorTh: 'ค้าปลีก' },
  { id: 'MINTBK', symbol: 'MINT.BK', name: 'ไมเนอร์ อินเตอร์เนชั่นแนล', category: 'th_stocks', basePriceUsd: 0.79, contractUnits: 12500, volatility: 0.019, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 2.2, sectorTh: 'โรงแรม & อาหาร' },
  { id: 'SCCBK', symbol: 'SCC.BK', name: 'ปูนซิเมนต์ไทย (SCG)', category: 'th_stocks', basePriceUsd: 5.55, contractUnits: 1800, volatility: 0.016, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.5, sectorTh: 'วัสดุก่อสร้าง' },
  { id: 'ORBK', symbol: 'OR.BK', name: 'ปตท. น้ำมันและการค้าปลีก (OR)', category: 'th_stocks', basePriceUsd: 0.42, contractUnits: 24000, volatility: 0.016, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.6, sectorTh: 'ค้าปลีกน้ำมัน' },
  { id: 'TOPBK', symbol: 'TOP.BK', name: 'ไทยออยล์ (TOP)', category: 'th_stocks', basePriceUsd: 1.12, contractUnits: 9000, volatility: 0.022, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 6.1, sectorTh: 'โรงกลั่นน้ำมัน' },
  { id: 'IVLBK', symbol: 'IVL.BK', name: 'อินโดรามา เวนเจอร์ส (IVL)', category: 'th_stocks', basePriceUsd: 0.68, contractUnits: 15000, volatility: 0.024, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.2, sectorTh: 'ปิโตรเคมี' },
  { id: 'BANPUBK', symbol: 'BANPU.BK', name: 'บ้านปู (BANPU)', category: 'th_stocks', basePriceUsd: 0.17, contractUnits: 58000, volatility: 0.025, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 5.5, sectorTh: 'พลังงาน & แบตฯ' },
  { id: 'BTSBK', symbol: 'BTS.BK', name: 'บีทีเอส กรุ๊ป (BTS)', category: 'th_stocks', basePriceUsd: 0.15, contractUnits: 65000, volatility: 0.021, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 2.0, sectorTh: 'ขนส่งมวลชน' },
  { id: 'BEMBK', symbol: 'BEM.BK', name: 'ทางด่วนและรถไฟฟ้ากรุงเทพ (BEM)', category: 'th_stocks', basePriceUsd: 0.23, contractUnits: 44000, volatility: 0.014, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 1.8, sectorTh: 'ทางด่วน & MRT' },
  { id: 'WHABK', symbol: 'WHA.BK', name: 'ดับบลิวเอชเอ นิคมฯ (WHA)', category: 'th_stocks', basePriceUsd: 0.165, contractUnits: 60000, volatility: 0.018, maxLeverage: 20, quoteCurrency: 'THB', dividendYieldPct: 3.4, sectorTh: 'นิคมอุตสาหกรรม' },

  // ETFs & Index Funds (8)
  { id: 'VOOETF', symbol: 'VOO', name: 'Vanguard S&P 500 ETF', category: 'etf_funds', basePriceUsd: 554.2, contractUnits: 20, volatility: 0.01, maxLeverage: 30, quoteCurrency: 'USD', dividendYieldPct: 1.32, sectorTh: 'ดัชนีสหรัฐ' },
  { id: 'QQQETF', symbol: 'QQQ', name: 'Invesco Nasdaq 100 ETF', category: 'etf_funds', basePriceUsd: 518.6, contractUnits: 20, volatility: 0.014, maxLeverage: 30, quoteCurrency: 'USD', dividendYieldPct: 0.58, sectorTh: 'เทคโนโลยีสหรัฐ' },
  { id: 'SCHDETF', symbol: 'SCHD', name: 'US High Dividend Equity ETF', category: 'etf_funds', basePriceUsd: 84.4, contractUnits: 120, volatility: 0.008, maxLeverage: 20, quoteCurrency: 'USD', dividendYieldPct: 3.65, sectorTh: 'ปันผลสหรัฐ' },
  { id: 'SET50ETF', symbol: 'SET50.BK', name: 'กองทุนดัชนีไทย SET50 (TDEX)', category: 'etf_funds', basePriceUsd: 0.27, contractUnits: 35000, volatility: 0.009, maxLeverage: 15, quoteCurrency: 'THB', dividendYieldPct: 3.4, sectorTh: 'ดัชนีไทย' },
  { id: 'GLDETF', symbol: 'GLD', name: 'SPDR Gold Shares ETF', category: 'etf_funds', basePriceUsd: 247.5, contractUnits: 40, volatility: 0.009, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'ทองคำ' },
  { id: 'BOTZETF', symbol: 'BOTZ', name: 'Global Robotics & AI ETF', category: 'etf_funds', basePriceUsd: 33.8, contractUnits: 300, volatility: 0.019, maxLeverage: 20, quoteCurrency: 'USD', dividendYieldPct: 0.25, sectorTh: 'AI & หุ่นยนต์' },
  { id: 'SMHETF', symbol: 'SMH', name: 'VanEck Semiconductor ETF', category: 'etf_funds', basePriceUsd: 256.4, contractUnits: 40, volatility: 0.022, maxLeverage: 25, quoteCurrency: 'USD', dividendYieldPct: 0.45, sectorTh: 'เซมิคอนดักเตอร์' },
  { id: 'VNQETF', symbol: 'VNQ', name: 'Vanguard Real Estate ETF', category: 'etf_funds', basePriceUsd: 92.1, contractUnits: 110, volatility: 0.011, maxLeverage: 20, quoteCurrency: 'USD', dividendYieldPct: 4.15, sectorTh: 'อสังหาฯ โลก' },

  // Bonds & REITs (7)
  { id: 'US10YB', symbol: 'US10Y', name: 'พันธบัตรรัฐบาลสหรัฐ 10 ปี', category: 'bonds_reit', basePriceUsd: 96.4, contractUnits: 100, volatility: 0.004, maxLeverage: 100, quoteCurrency: 'USD', dividendYieldPct: 4.35, sectorTh: 'พันธบัตร' },
  { id: 'TH10YB', symbol: 'TH10Y.BK', name: 'พันธบัตรรัฐบาลไทย 10 ปี', category: 'bonds_reit', basePriceUsd: 29.1, contractUnits: 350, volatility: 0.003, maxLeverage: 50, quoteCurrency: 'THB', dividendYieldPct: 2.65, sectorTh: 'พันธบัตรไทย' },
  { id: 'TLTBOND', symbol: 'TLT', name: 'iShares 20+ Year Treasury Bond', category: 'bonds_reit', basePriceUsd: 91.8, contractUnits: 110, volatility: 0.007, maxLeverage: 50, quoteCurrency: 'USD', dividendYieldPct: 4.1, sectorTh: 'พันธบัตรยาว' },
  { id: 'DCREIT', symbol: 'DLR', name: 'Digital Realty Data Center REIT', category: 'bonds_reit', basePriceUsd: 181.2, contractUnits: 55, volatility: 0.012, maxLeverage: 20, quoteCurrency: 'USD', dividendYieldPct: 3.05, sectorTh: 'Data Center REIT' },
  { id: 'BKKREIT', symbol: 'WHART.BK', name: 'ทรัสต์คลังสินค้าไทย (WHART)', category: 'bonds_reit', basePriceUsd: 0.3, contractUnits: 32000, volatility: 0.006, maxLeverage: 10, quoteCurrency: 'THB', dividendYieldPct: 7.45, sectorTh: 'REIT ไทย' },
  { id: 'HOTELREIT', symbol: 'DREIT.BK', name: 'ทรัสต์โรงแรมดุสิตธานี', category: 'bonds_reit', basePriceUsd: 0.16, contractUnits: 60000, volatility: 0.008, maxLeverage: 10, quoteCurrency: 'THB', dividendYieldPct: 6.9, sectorTh: 'REIT โรงแรม' },
  { id: 'OREIT', symbol: 'O', name: 'Realty Income Monthly Dividend', category: 'bonds_reit', basePriceUsd: 57.6, contractUnits: 175, volatility: 0.009, maxLeverage: 20, quoteCurrency: 'USD', dividendYieldPct: 5.55, sectorTh: 'REIT ปันผลรายเดือน' },

  // Global Commodities (8)
  { id: 'BRENTOIL', symbol: 'BRENT', name: 'น้ำมันดิบเบรนท์ (Brent Crude)', category: 'commodities', basePriceUsd: 74.8, contractUnits: 140, volatility: 0.016, maxLeverage: 100, quoteCurrency: 'USD', sectorTh: 'พลังงานโลก' },
  { id: 'NATGAS', symbol: 'NGAS', name: 'ก๊าซธรรมชาติ (Natural Gas)', category: 'commodities', basePriceUsd: 3.18, contractUnits: 3200, volatility: 0.028, maxLeverage: 75, quoteCurrency: 'USD', sectorTh: 'พลังงานโลก' },
  { id: 'COPPER', symbol: 'HG/USD', name: 'ทองแดงอุตสาหกรรม (Copper)', category: 'commodities', basePriceUsd: 4.32, contractUnits: 2300, volatility: 0.015, maxLeverage: 100, quoteCurrency: 'USD', sectorTh: 'โลหะ' },
  { id: 'COFFEE', symbol: 'KC/USD', name: 'กาแฟอาราบิก้าโลก (Arabica)', category: 'commodities', basePriceUsd: 2.84, contractUnits: 3500, volatility: 0.021, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'เกษตร' },
  { id: 'COCOA', symbol: 'CC/USD', name: 'โกโก้ตลาดโลก (Cocoa Futures)', category: 'commodities', basePriceUsd: 8.65, contractUnits: 1150, volatility: 0.029, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'เกษตร' },
  { id: 'LITHIUM', symbol: 'LIT/USD', name: 'ลิเทียมแบตเตอรี่ EV (Lithium)', category: 'commodities', basePriceUsd: 11.4, contractUnits: 900, volatility: 0.024, maxLeverage: 50, quoteCurrency: 'USD', sectorTh: 'แร่ EV' },
  { id: 'RUBBER', symbol: 'RSS3.BK', name: 'ยางพาราไทย RSS3 Futures', category: 'commodities', basePriceUsd: 2.18, contractUnits: 4500, volatility: 0.018, maxLeverage: 30, quoteCurrency: 'THB', sectorTh: 'เกษตรไทย' },
  { id: 'PLATINUM', symbol: 'XPT/USD', name: 'แพลทินัม (Spot Platinum)', category: 'commodities', basePriceUsd: 968, contractUnits: 10, volatility: 0.014, maxLeverage: 100, quoteCurrency: 'USD', sectorTh: 'โลหะมีค่า' },
];

const GEN_PREFIXES = [
  'SIAM', 'NEON', 'APEX', 'NOVA', 'AERO', 'VORT', 'KAI', 'ZEN', 'LUNA', 'SOLA',
  'MINT', 'FLUX', 'ORBI', 'PYRO', 'KRYP', 'VEX', 'NEX', 'RIFT', 'DRFT', 'META',
  'SHIB', 'CAT', 'FROG', 'DOGE', 'PEPE', 'BKK', 'THAI', 'MIAMI', 'GOLD', 'CYBR',
  'QUANT', 'SYNTH', 'HYPER', 'PULSE', 'OMNI', 'ALPHA', 'OMEGA', 'DELTA', 'SIGMA', 'ZETA',
  'CHRON', 'ASTR', 'COSM', 'BLAZ', 'GLAC', 'TITAN', 'ECHO', 'PRISM', 'SPARK', 'TURBO',
];

const GEN_SUFFIXES = [
  'X', 'AI', 'FI', 'DAO', 'NET', 'LAB', 'PAY', 'DEX', 'SWAP', 'CHAIN',
  'INU', 'CAT', 'MEME', 'BOT', 'ZERO', 'PRO', 'MAX', 'ONE', 'V2', 'HUB',
];

const GEN_CATEGORIES: Array<Exclude<ExchangeCategoryId, 'all'>> = [
  'crypto_major',
  'meme',
  'ai_defi',
  'layer2',
  'gamefi',
  'us_stocks',
  'th_stocks',
  'forex_gold',
];

function buildFullExchangeCatalog(): ExchangeAssetDef[] {
  const list: ExchangeAssetDef[] = [...FLAGSHIP_ASSETS];
  const seen = new Set(list.map((a) => a.symbol));

  let idx = 0;
  for (let p = 0; p < GEN_PREFIXES.length; p++) {
    for (let s = 0; s < GEN_SUFFIXES.length; s++) {
      if (list.length >= 1020) break;
      const ticker = `${GEN_PREFIXES[p]}${GEN_SUFFIXES[s]}`;
      const cat = GEN_CATEGORIES[idx % GEN_CATEGORIES.length];
      idx++;
      const symbol =
        cat === 'th_stocks'
          ? `${ticker}.BK`
          : cat === 'us_stocks'
          ? ticker
          : cat === 'forex_gold'
          ? `${ticker.slice(0, 3)}${idx % 9}/USD`
          : `${ticker}/USDT`;

      if (seen.has(symbol)) continue;
      seen.add(symbol);

      // Deterministic realistic price & lot contract sizing so 1.0 Lot ≈ $8,000-$15,000 notional
      const hash = ((p + 1) * 73856093) ^ ((s + 1) * 19349663) ^ (idx * 83492791);
      const u = Math.abs(hash % 10000) / 10000;
      const rawPrice =
        cat === 'meme'
          ? Number((0.0005 + u * 2.4).toFixed(5))
          : cat === 'th_stocks'
          ? Number((0.18 + u * 12.5).toFixed(2))
          : cat === 'forex_gold'
          ? Number((0.65 + u * 180).toFixed(3))
          : Number((0.45 + Math.pow(u, 2.2) * 850).toFixed(3));
      const targetNotionalUsd = 10000;
      const contractUnits = Math.max(0.5, Math.round((targetNotionalUsd / Math.max(0.0005, rawPrice)) * 10) / 10);

      list.push({
        id: `GEN_${idx}_${ticker}`,
        symbol,
        name:
          cat === 'meme'
            ? `${ticker} Meme Token`
            : cat === 'ai_defi'
            ? `${ticker} AI Protocol`
            : cat === 'layer2'
            ? `${ticker} Rollup L2`
            : cat === 'gamefi'
            ? `${ticker} GameFi World`
            : cat === 'th_stocks'
            ? `บมจ. ${ticker} (SET)`
            : cat === 'us_stocks'
            ? `${ticker} Global Corp.`
            : cat === 'forex_gold'
            ? `${ticker} FX Index`
            : `${ticker} Network`,
        category: cat,
        basePriceUsd: rawPrice,
        contractUnits,
        volatility: cat === 'meme' ? 0.058 : cat === 'forex_gold' ? 0.008 : 0.028 + (u * 0.022),
        maxLeverage: cat === 'forex_gold' ? 200 : cat === 'th_stocks' ? 20 : 100,
        quoteCurrency: cat === 'th_stocks' ? 'THB' : cat === 'us_stocks' || cat === 'forex_gold' ? 'USD' : 'USDT',
      });
    }
    if (list.length >= 1020) break;
  }

  return list;
}

export const EXCHANGE_CATALOG: readonly ExchangeAssetDef[] = buildFullExchangeCatalog();

export function findExchangeAsset(symbolOrId: string): ExchangeAssetDef {
  return (
    EXCHANGE_CATALOG.find((a) => a.symbol === symbolOrId || a.id === symbolOrId) ??
    EXCHANGE_CATALOG[0]
  );
}

export interface MarketNewsCatalyst {
  headlineTh: string;
  targetCategory: ExchangeCategoryId;
  sentiment: 'bull' | 'bear' | 'neutral';
  impactPct: number;
}

const NEWS_DECK: ReadonlyArray<MarketNewsCatalyst> = [
  { headlineTh: '📈 กองทุนสถาบันสหรัฐฯ ทุ่มซื้อ Spot BTC & ETH ETF สูงสุดเป็นประวัติการณ์', targetCategory: 'crypto_major', sentiment: 'bull', impactPct: 3.8 },
  { headlineTh: '🚀 ความต้องการชิป AI พุ่งเกินคาด ดันหุ้นเทคฯ และเซมิคอนดักเตอร์ทำนิวไฮ', targetCategory: 'us_stocks', sentiment: 'bull', impactPct: 2.9 },
  { headlineTh: '🛢️ กลุ่ม OPEC+ ยืดเวลาลดกำลังผลิตน้ำมันดิบ หนุนราคาโภคภัณฑ์ดีดตัว', targetCategory: 'commodities', sentiment: 'bull', impactPct: 3.2 },
  { headlineTh: '🏦 ธนาคารกลางส่งสัญญาณคงดอกเบี้ยสูงนานกว่าคาด กดดันพันธบัตรระยะสั้น', targetCategory: 'bonds_reit', sentiment: 'bear', impactPct: -1.4 },
  { headlineTh: '🇹🇭 นักลงทุนต่างชาติไหลเข้าตลาดหุ้นไทย SET รับฤดูกาลท่องเที่ยวพีค', targetCategory: 'th_stocks', sentiment: 'bull', impactPct: 2.4 },
  { headlineTh: '⚠️ เกิดแรงขายทำกำไรหนักในกลุ่มเหรียญ Meme หลังราคาวิ่งแรงต่อเนื่อง', targetCategory: 'meme', sentiment: 'bear', impactPct: -5.2 },
  { headlineTh: '✨ ETF ดัชนี S&P 500 และกองทุนปันผลรับเม็ดเงิน DCA ไหลเข้าหนาแน่น', targetCategory: 'etf_funds', sentiment: 'bull', impactPct: 1.9 },
  { headlineTh: '🪙 ดอลลาร์อ่อนค่าหลังตัวเลขเงินเฟ้อชะลอ หนุนทองคำและคู่เงินหลักแข็งตัว', targetCategory: 'forex_gold', sentiment: 'bull', impactPct: 1.6 },
  { headlineTh: '🤖 โปรโตคอล AI & DeFi เปิดตัวเวอร์ชันใหม่ TVL ทะลุจุดสูงสุดเดิม', targetCategory: 'ai_defi', sentiment: 'bull', impactPct: 4.5 },
  { headlineTh: '📉 ตลาดโลกกังวลต้นทุนขนส่งพุ่ง กดดันหุ้นกลุ่มส่งออกและสินทรัพย์เสี่ยงชั่วคราว', targetCategory: 'us_stocks', sentiment: 'bear', impactPct: -2.1 },
];

export function getMarketNewsCatalyst(tickCount: number): MarketNewsCatalyst {
  const epoch = Math.floor(Math.max(0, tickCount) / 14);
  return NEWS_DECK[epoch % NEWS_DECK.length];
}

function hashUnit(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = x ^ (x >>> 16);
  return (x >>> 0) / 4294967296; // 0..1
}

function signedHash(seed: number): number {
  return hashUnit(seed) * 2 - 1; // -1..1
}

const EXCHANGE_TICK_STORAGE_KEY = 'bangkok_siamexpro_tick_v1';
let sharedExchangeTick: number | null = null;
const exchangeTickListeners = new Set<(tick: number) => void>();

function readInitialExchangeTick(): number {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(EXCHANGE_TICK_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Math.floor(Number(raw));
        if (Number.isFinite(parsed) && parsed >= 40) return parsed;
      }
    }
  } catch {
    // Ignore storage unavailability in SSR/node tests
  }
  return 40;
}

/** Single Source of Truth monotonic tick shared by SiamExPro UI and background liquidation monitor. */
export function getExchangeMarketTick(): number {
  if (sharedExchangeTick === null) {
    sharedExchangeTick = readInitialExchangeTick();
  }
  return sharedExchangeTick;
}

export function advanceExchangeMarketTick(step = 1): number {
  const safeStep = Math.max(1, Math.floor(step));
  const next = getExchangeMarketTick() + safeStep;
  sharedExchangeTick = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(EXCHANGE_TICK_STORAGE_KEY, String(next));
    }
  } catch {
    // Ignore storage quota errors
  }
  exchangeTickListeners.forEach((fn) => fn(next));
  return next;
}

export function setExchangeMarketTickForTest(tick: number): number {
  const safe = Math.max(0, Math.floor(tick));
  sharedExchangeTick = safe;
  exchangeTickListeners.forEach((fn) => fn(safe));
  return safe;
}

export function subscribeExchangeMarketTick(listener: (tick: number) => void): () => void {
  exchangeTickListeners.add(listener);
  return () => {
    exchangeTickListeners.delete(listener);
  };
}

/**
 * Deterministic multi-regime stochastic price engine:
 * combines C0-continuous macro regime drift (bull/bear/chop), mean-reverting anchored walk,
 * clustered intraday volatility, and live news catalyst shocks — zero repeating sine loops or cliff jumps.
 */
const orderImpactState = new Map<string, { logImpact: number; lastTick: number }>();

/** Records real market impact from large player buy/sell orders (decays smoothly over subsequent ticks). */
export function recordExchangeOrderImpact(
  symbol: string,
  side: 'long' | 'short',
  notionalUsd: number,
  currentTick = getExchangeMarketTick()
): number {
  const safeNotional = Math.max(0, Number(notionalUsd) || 0);
  if (safeNotional <= 0) return 0;
  const asset = findExchangeAsset(symbol);
  const liqScale =
    asset.category === 'crypto_major' || asset.category === 'us_stocks' || asset.category === 'forex_gold'
      ? 2_500_000
      : asset.category === 'meme'
      ? 220_000
      : 750_000;
  const dir = side === 'long' ? 1 : -1;
  const stepImpact = dir * Math.min(0.08, safeNotional / liqScale);
  const prev = orderImpactState.get(symbol);
  const decayedPrev = prev
    ? prev.logImpact * Math.pow(0.92, Math.max(0, currentTick - prev.lastTick))
    : 0;
  const nextImpact = Math.max(-0.22, Math.min(0.22, decayedPrev + stepImpact));
  orderImpactState.set(symbol, { logImpact: nextImpact, lastTick: currentTick });
  return nextImpact;
}

export function resetExchangeOrderImpactForTests(): void {
  orderImpactState.clear();
}

export function getLiveAssetQuote(
  asset: ExchangeAssetDef,
  tickCount: number
): { priceUsd: number; change24hPct: number; bidUsd: number; askUsd: number } {
  let symHash = 2166136261;
  for (let i = 0; i < asset.symbol.length; i++) {
    symHash ^= asset.symbol.charCodeAt(i);
    symHash = Math.imul(symHash, 16777619);
  }
  const safeTick = Math.max(0, Math.floor(tickCount));

  // Piecewise continuous macro regime path (each block = 12 ticks)
  const blockLen = 12;
  const curBlock = Math.floor(safeTick / blockLen);
  const blockFrac = (safeTick % blockLen) / blockLen;
  const lookbackStart = Math.max(0, curBlock - 12);

  let regimeLog = 0;
  for (let b = lookbackStart; b < curBlock; b++) {
    const r = signedHash(symHash ^ Math.imul(b + 11, 2654435761));
    const volCluster = 0.65 + hashUnit(symHash ^ Math.imul(b + 37, 1597334677)) * 1.15;
    regimeLog = regimeLog * 0.84 + r * asset.volatility * 1.65 * volCluster;
  }
  const curVolCluster = 0.65 + hashUnit(symHash ^ Math.imul(curBlock + 37, 1597334677)) * 1.15;
  const curRegimeTarget =
    signedHash(symHash ^ Math.imul(curBlock + 11, 2654435761)) *
    asset.volatility *
    1.65 *
    curVolCluster;
  // Smooth C0 interpolation toward next block's regimeLog*0.84 + curRegimeTarget (zero cliff jump at tick % 12 === 0!)
  const smoothRegimeLog = regimeLog * (1 - 0.16 * blockFrac) + curRegimeTarget * blockFrac;
  const microWalk =
    (signedHash(symHash ^ Math.imul(safeTick + 3, 2246822519)) * 0.62 +
      signedHash(symHash ^ Math.imul(safeTick + 1, 3266489917)) * 0.38) *
    asset.volatility *
    0.42;

  // Live news catalyst bias
  const catalyst = getMarketNewsCatalyst(safeTick);
  const catPhase = (safeTick % 14) / 14;
  const catalystMove =
    catalyst.targetCategory === asset.category
      ? (catalyst.impactPct / 100) * (0.25 + 0.75 * catPhase)
      : 0;

  // Decaying stateful order impact from player whale trades
  const impactRec = orderImpactState.get(asset.symbol);
  const activeImpact = impactRec
    ? impactRec.logImpact * Math.pow(0.92, Math.max(0, safeTick - impactRec.lastTick))
    : 0;

  // 24h delta computed against tick - 12 for realistic ticker movement
  const prevBlock = Math.max(0, curBlock - 1);
  const prevDrift =
    signedHash(symHash ^ Math.imul(prevBlock + 11, 2654435761)) *
    asset.volatility *
    1.0;

  const totalLogMove = Math.max(-0.75, Math.min(1.25, smoothRegimeLog + microWalk + catalystMove + activeImpact));
  const priceUsd = Math.max(asset.basePriceUsd * 0.15, asset.basePriceUsd * Math.exp(totalLogMove));

  const change24hPct = Number(
    ((curRegimeTarget * blockFrac + microWalk * 1.2 + catalystMove + activeImpact - prevDrift * 0.35) * 100).toFixed(2)
  );
  const spreadRate =
    asset.category === 'forex_gold' || asset.category === 'bonds_reit'
      ? 0.00022
      : asset.category === 'etf_funds'
      ? 0.00035
      : 0.00065;
  const halfSpread = priceUsd * spreadRate;
  return {
    priceUsd,
    change24hPct,
    bidUsd: Math.max(0.000001, priceUsd - halfSpread),
    askUsd: priceUsd + halfSpread,
  };
}

export interface LotOrderCalculation {
  lots: number;
  units: number;
  notionalUsd: number;
  notionalThb: number;
  effectiveLeverage: number;
  bracketLabelTh: string;
  requiredMarginThb: number;
  feeThb: number;
  totalDebitThb: number;
  liquidationPriceUsd: number;
}

/**
 * Computes exact Lot-Size order notional, bracket-clamped leverage, margin, fee, and liquidation price in THB.
 */
export function calculateLotOrder(params: {
  priceUsd: number;
  lotSize: number;
  contractUnits: number;
  leverage: number;
  side: 'long' | 'short';
}): LotOrderCalculation {
  const lots = Math.max(0.01, Math.min(100, Number(params.lotSize) || 0.01));
  const requestedLev = Math.max(1, Math.min(500, Math.round(params.leverage || 1)));
  const units = lots * params.contractUnits;
  const notionalUsd = units * params.priceUsd;
  const bracket = getLeverageBracketForNotional(notionalUsd);
  const effectiveLeverage = Math.max(1, Math.min(requestedLev, bracket.maxLeverage));
  const notionalThb = Math.round(notionalUsd * EXCHANGE_USD_TO_THB);
  const requiredMarginThb = Math.max(50, Math.round(notionalThb / effectiveLeverage));
  const feeThb = Math.max(5, Math.round(notionalThb * 0.0004));
  const totalDebitThb = requiredMarginThb + feeThb;
  const liqBuffer = Math.max(0.002, Math.min(0.95, 1 / effectiveLeverage - bracket.mmr));
  const liquidationPriceUsd =
    params.side === 'long'
      ? Math.max(0, params.priceUsd * (1 - liqBuffer))
      : params.priceUsd * (1 + liqBuffer);

  return {
    lots,
    units,
    notionalUsd,
    notionalThb,
    effectiveLeverage,
    bracketLabelTh: bracket.labelTh,
    requiredMarginThb,
    feeThb,
    totalDebitThb,
    liquidationPriceUsd,
  };
}

export function evaluateExchangeLiquidations(
  positions: readonly ExchangeLotPosition[],
  getMarkPrice: (symbol: string) => number
): { surviving: ExchangeLotPosition[]; liquidated: ExchangeLotPosition[] } {
  const surviving: ExchangeLotPosition[] = [];
  const liquidated: ExchangeLotPosition[] = [];

  for (const pos of positions) {
    const markPrice = getMarkPrice(pos.symbol);
    const liqPrice =
      pos.liquidationPriceUsd ??
      calculateLotOrder({
        priceUsd: pos.entryPrice,
        lotSize: pos.lots,
        contractUnits: pos.contractUnits,
        leverage: pos.leverage,
        side: pos.side,
      }).liquidationPriceUsd;

    const hit = pos.side === 'long' ? markPrice <= liqPrice : markPrice >= liqPrice;
    if (hit) {
      liquidated.push(pos);
    } else {
      surviving.push(pos);
    }
  }
  return { surviving, liquidated };
}

export interface TriggeredPositionClose {
  position: ExchangeLotPosition;
  markPriceUsd: number;
  reason: 'tp' | 'sl';
}

/**
 * Validates optional Stop-Loss / Take-Profit thresholds relative to order direction and entry price.
 */
export function validateStopLossTakeProfit(params: {
  side: 'long' | 'short';
  entryPrice: number;
  stopLossUsd?: number;
  takeProfitUsd?: number;
}): { stopLossUsd?: number; takeProfitUsd?: number; errorTh?: string } {
  const { side, entryPrice } = params;
  const sl =
    params.stopLossUsd !== undefined && Number.isFinite(params.stopLossUsd) && params.stopLossUsd > 0
      ? params.stopLossUsd
      : undefined;
  const tp =
    params.takeProfitUsd !== undefined && Number.isFinite(params.takeProfitUsd) && params.takeProfitUsd > 0
      ? params.takeProfitUsd
      : undefined;

  if (side === 'long') {
    if (sl !== undefined && sl >= entryPrice) {
      return { errorTh: 'Stop-Loss ฝั่ง LONG ต้องต่ำกว่าราคาเข้า' };
    }
    if (tp !== undefined && tp <= entryPrice) {
      return { errorTh: 'Take-Profit ฝั่ง LONG ต้องสูงกว่าราคาเข้า' };
    }
  } else {
    if (sl !== undefined && sl <= entryPrice) {
      return { errorTh: 'Stop-Loss ฝั่ง SHORT ต้องสูงกว่าราคาเข้า' };
    }
    if (tp !== undefined && tp >= entryPrice) {
      return { errorTh: 'Take-Profit ฝั่ง SHORT ต้องต่ำกว่าราคาเข้า' };
    }
  }
  return { stopLossUsd: sl, takeProfitUsd: tp };
}

/**
 * Evaluates liquidations (priority 1), Stop-Loss (priority 2), and Take-Profit (priority 3)
 * for all open SiamExPro positions against current mark prices.
 */
export function evaluateExchangeTriggers(
  positions: readonly ExchangeLotPosition[],
  getMarkPrice: (symbol: string) => number
): {
  surviving: ExchangeLotPosition[];
  liquidated: ExchangeLotPosition[];
  triggeredCloses: TriggeredPositionClose[];
} {
  const surviving: ExchangeLotPosition[] = [];
  const liquidated: ExchangeLotPosition[] = [];
  const triggeredCloses: TriggeredPositionClose[] = [];

  for (const pos of positions) {
    const markPrice = getMarkPrice(pos.symbol);
    const liqPrice =
      pos.liquidationPriceUsd ??
      calculateLotOrder({
        priceUsd: pos.entryPrice,
        lotSize: pos.lots,
        contractUnits: pos.contractUnits,
        leverage: pos.leverage,
        side: pos.side,
      }).liquidationPriceUsd;

    const hitLiq = pos.side === 'long' ? markPrice <= liqPrice : markPrice >= liqPrice;
    if (hitLiq) {
      liquidated.push(pos);
      continue;
    }

    const hitSl =
      pos.stopLossUsd !== undefined &&
      (pos.side === 'long' ? markPrice <= pos.stopLossUsd : markPrice >= pos.stopLossUsd);
    if (hitSl) {
      triggeredCloses.push({ position: pos, markPriceUsd: markPrice, reason: 'sl' });
      continue;
    }

    const hitTp =
      pos.takeProfitUsd !== undefined &&
      (pos.side === 'long' ? markPrice >= pos.takeProfitUsd : markPrice <= pos.takeProfitUsd);
    if (hitTp) {
      triggeredCloses.push({ position: pos, markPriceUsd: markPrice, reason: 'tp' });
      continue;
    }

    surviving.push(pos);
  }

  return { surviving, liquidated, triggeredCloses };
}

export function computePositionPnlThb(pos: ExchangeLotPosition, markPriceUsd: number): number {
  const priceDiff = pos.side === 'long' ? markPriceUsd - pos.entryPrice : pos.entryPrice - markPriceUsd;
  const pnlUsd = priceDiff * pos.lots * pos.contractUnits;
  const rawThb = Math.round(pnlUsd * EXCHANGE_USD_TO_THB);
  // Isolated margin liquidation floor: cannot lose more than posted margin
  return Math.max(-pos.marginThb, rawThb);
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderBookSnapshot {
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  imbalancePct: number; // -100..+100 (+ = bid heavy / bullish)
  spreadBps: number;
}

/**
 * Generates deterministic symbol-seeded 6-level Order Book with realistic cumulative depth,
 * orderbook imbalance, and spread in basis points.
 */
export function generateOrderBook(
  priceUsd: number,
  tickCount: number,
  symbol = 'BTC/USDT'
): OrderBookSnapshot {
  let symHash = 2166136261;
  for (let i = 0; i < symbol.length; i++) {
    symHash ^= symbol.charCodeAt(i);
    symHash = Math.imul(symHash, 16777619);
  }
  const step = Math.max(0.000001, priceUsd * 0.00055);
  const rawAsks: Array<{ price: number; size: number }> = [];
  const rawBids: Array<{ price: number; size: number }> = [];
  const safeTick = Math.max(0, Math.floor(tickCount));
  // Higher-priced assets use smaller coin units; keep notional depth realistic
  const unitScale = priceUsd > 0 ? Math.max(0.02, 42000 / priceUsd) : 1;
  for (let i = 1; i <= 6; i++) {
    const aDepth = 0.55 + hashUnit(symHash ^ Math.imul(safeTick + i * 17, 2246822519)) * (1.8 + i * 0.65);
    const bDepth = 0.55 + hashUnit(symHash ^ Math.imul(safeTick + i * 29 + 7, 3266489917)) * (1.8 + i * 0.65);
    rawAsks.push({
      price: priceUsd + step * i,
      size: Number((aDepth * unitScale).toFixed(priceUsd >= 1000 ? 3 : 2)),
    });
    rawBids.push({
      price: Math.max(0.000001, priceUsd - step * i),
      size: Number((bDepth * unitScale).toFixed(priceUsd >= 1000 ? 3 : 2)),
    });
  }

  let askCum = 0;
  const asks: OrderBookLevel[] = rawAsks.map((a) => {
    askCum += a.size;
    return { ...a, total: Number(askCum.toFixed(priceUsd >= 1000 ? 3 : 2)) };
  });
  let bidCum = 0;
  const bids: OrderBookLevel[] = rawBids.map((b) => {
    bidCum += b.size;
    return { ...b, total: Number(bidCum.toFixed(priceUsd >= 1000 ? 3 : 2)) };
  });

  const denom = Math.max(1e-6, askCum + bidCum);
  const imbalancePct = Number((((bidCum - askCum) / denom) * 100).toFixed(1));
  const spreadBps = Number((((asks[0].price - bids[0].price) / Math.max(1e-6, priceUsd)) * 10000).toFixed(1));
  asks.reverse(); // highest ask on top, tightest ask near spread
  return { asks, bids, imbalancePct, spreadBps };
}

/** Walks the order book levels to estimate realistic fill price & slippage for any notional size. */
export function computeBookExecutionSlippage(
  book: OrderBookSnapshot,
  side: 'long' | 'short',
  notionalUsd: number
): { execPriceUsd: number; slippagePct: number; impactWarning: boolean } {
  const levels = side === 'long' ? [...book.asks].reverse() : book.bids;
  if (levels.length === 0) {
    return { execPriceUsd: 0, slippagePct: 0, impactWarning: false };
  }
  const bestPrice = levels[0].price;
  let remaining = Math.max(0, notionalUsd);
  let cost = 0;
  let filledUnits = 0;
  for (const lv of levels) {
    if (remaining <= 0) break;
    const lvNotional = lv.size * lv.price;
    const takeNotional = Math.min(remaining, lvNotional);
    cost += takeNotional;
    filledUnits += takeNotional / Math.max(1e-9, lv.price);
    remaining -= takeNotional;
  }
  if (remaining > 0) {
    const worst = levels[levels.length - 1].price;
    const penaltyMult = side === 'long' ? 1.0035 : 0.9965;
    const tailPrice = worst * penaltyMult;
    cost += remaining;
    filledUnits += remaining / Math.max(1e-9, tailPrice);
  }
  const execPriceUsd = filledUnits > 0 ? cost / filledUnits : bestPrice;
  const slippagePct =
    bestPrice > 0 ? Number((Math.abs((execPriceUsd - bestPrice) / bestPrice) * 100).toFixed(3)) : 0;
  return {
    execPriceUsd,
    slippagePct,
    impactWarning: slippagePct >= 0.12,
  };
}

/** Live dynamic USD/THB exchange rate tied directly to the USD/THB Forex market quote. */
export function getLiveUsdToThbRate(tickCount = getExchangeMarketTick()): number {
  const fx = findExchangeAsset('USD/THB');
  if (!fx) return EXCHANGE_USD_TO_THB;
  const q = getLiveAssetQuote(fx, tickCount).priceUsd;
  return Number(Math.max(31.5, Math.min(38.5, q)).toFixed(2));
}

export interface ExchangeOhlcBar {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** Builds deterministic multi-bar OHLCV candlestick history for any asset & timeframe step. */
export function getAssetOhlcHistory(
  asset: ExchangeAssetDef,
  tickCount: number,
  tfStep = 1,
  barCount = 48
): ExchangeOhlcBar[] {
  const count = Math.max(8, Math.min(120, Math.floor(barCount)));
  const step = Math.max(1, Math.floor(tfStep));
  let symHash = 2166136261;
  for (let i = 0; i < asset.symbol.length; i++) {
    symHash ^= asset.symbol.charCodeAt(i);
    symHash = Math.imul(symHash, 16777619);
  }
  const anchor = getLiveAssetQuote(asset, 0).priceUsd;
  const bars: ExchangeOhlcBar[] = [];
  let prevClose = anchor;

  for (let i = count - 1; i >= 0; i--) {
    const sampleTick = tickCount - i * step;
    const close =
      sampleTick >= 0
        ? getLiveAssetQuote(asset, sampleTick).priceUsd
        : Math.max(
            anchor * 0.7,
            anchor *
              (1 +
                signedHash(symHash ^ Math.imul(sampleTick + 101, 2654435761)) * asset.volatility * 0.9 +
                Math.sin(sampleTick * 0.23 + (symHash % 17)) * asset.volatility * 0.5)
          );
    const open = i === count - 1 ? close * (1 + signedHash(symHash ^ 991) * asset.volatility * 0.22) : prevClose;
    const wickSpread = Math.max(close * 0.0007, Math.abs(close - open) * 0.55);
    const upJitter = hashUnit(symHash ^ Math.imul(sampleTick + 19, 2246822519));
    const dnJitter = hashUnit(symHash ^ Math.imul(sampleTick + 43, 3266489917));
    const high = Math.max(open, close) + wickSpread * (0.25 + upJitter);
    const low = Math.max(0.000001, Math.min(open, close) - wickSpread * (0.25 + dnJitter));
    const moveBoost = 1 + (Math.abs(close - open) / Math.max(1e-9, open)) * 32;
    const catalyst = getMarketNewsCatalyst(Math.max(0, sampleTick));
    const catBoost = catalyst.targetCategory === asset.category ? 1.85 : 1.0;
    const v = Math.round((800 + hashUnit(symHash ^ Math.imul(sampleTick + 73, 1597334677)) * 3400) * moveBoost * catBoost);
    bars.push({ o: open, h: high, l: low, c: close, v });
    prevClose = close;
  }
  return bars;
}

export interface TechnicalIndicators {
  ema9: number[];
  ema21: number[];
  bbUpper: number[];
  bbLower: number[];
  rsi14: number[];
}

/** Pure technical indicator suite: EMA(9), EMA(21), Bollinger Bands(20, 2σ), and RSI(14). */
export function computeIndicators(bars: ReadonlyArray<{ c: number }>): TechnicalIndicators {
  const n = bars.length;
  const ema9: number[] = new Array(n).fill(0);
  const ema21: number[] = new Array(n).fill(0);
  const bbUpper: number[] = new Array(n).fill(0);
  const bbLower: number[] = new Array(n).fill(0);
  const rsi14: number[] = new Array(n).fill(50);
  if (n === 0) return { ema9, ema21, bbUpper, bbLower, rsi14 };

  const k9 = 2 / (9 + 1);
  const k21 = 2 / (21 + 1);
  ema9[0] = bars[0].c;
  ema21[0] = bars[0].c;
  for (let i = 1; i < n; i++) {
    ema9[i] = bars[i].c * k9 + ema9[i - 1] * (1 - k9);
    ema21[i] = bars[i].c * k21 + ema21[i - 1] * (1 - k21);
  }

  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - 19);
    const len = i - start + 1;
    let sum = 0;
    for (let j = start; j <= i; j++) sum += bars[j].c;
    const mean = sum / len;
    let sq = 0;
    for (let j = start; j <= i; j++) {
      const d = bars[j].c - mean;
      sq += d * d;
    }
    const std = Math.sqrt(sq / len);
    bbUpper[i] = mean + std * 2;
    bbLower[i] = Math.max(0, mean - std * 2);
  }

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i < n; i++) {
    const delta = bars[i].c - bars[i - 1].c;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;
    if (i <= 14) {
      avgGain += gain / Math.min(14, n - 1 || 1);
      avgLoss += loss / Math.min(14, n - 1 || 1);
    } else {
      avgGain = (avgGain * 13 + gain) / 14;
      avgLoss = (avgLoss * 13 + loss) / 14;
    }
    if (avgLoss <= 1e-9) {
      rsi14[i] = avgGain <= 1e-9 ? 50 : 95;
    } else {
      const rs = avgGain / avgLoss;
      rsi14[i] = Number((100 - 100 / (1 + rs)).toFixed(2));
    }
  }
  return { ema9, ema21, bbUpper, bbLower, rsi14 };
}

/** Computes realistic 8-hour Perpetual Funding Rate % tied to live momentum & news catalyst. */
export function computePerpFundingRatePct(asset: ExchangeAssetDef, tickCount: number): number {
  const q = getLiveAssetQuote(asset, tickCount);
  const cat = getMarketNewsCatalyst(tickCount);
  const catBias = cat.targetCategory === asset.category ? cat.impactPct * 0.0025 : 0;
  const raw = 0.01 + q.change24hPct * 0.0035 + catBias;
  return Number(Math.max(-0.04, Math.min(0.06, raw)).toFixed(4));
}

/** Evaluates pending Limit and Stop orders against live bid/ask quotes. */
export function evaluatePendingExchangeOrders(
  orders: readonly ExchangePendingOrder[],
  getQuote: (symbol: string) => { bidUsd: number; askUsd: number }
): { remaining: ExchangePendingOrder[]; triggered: Array<{ order: ExchangePendingOrder; execPriceUsd: number }> } {
  const remaining: ExchangePendingOrder[] = [];
  const triggered: Array<{ order: ExchangePendingOrder; execPriceUsd: number }> = [];
  for (const ord of orders) {
    const q = getQuote(ord.symbol);
    const refPrice = ord.side === 'long' ? q.askUsd : q.bidUsd;
    let hit = false;
    if (ord.orderType === 'limit') {
      hit = ord.side === 'long' ? refPrice <= ord.triggerPriceUsd : refPrice >= ord.triggerPriceUsd;
    } else {
      hit = ord.side === 'long' ? refPrice >= ord.triggerPriceUsd : refPrice <= ord.triggerPriceUsd;
    }
    if (hit) {
      triggered.push({ order: ord, execPriceUsd: refPrice });
    } else {
      remaining.push(ord);
    }
  }
  return { remaining, triggered };
}

function appendWalletLog(
  prev: GameState,
  entry: Omit<WebWalletLedgerEntry, 'id' | 'day'>
): WebWalletLedgerEntry[] {
  const rec: WebWalletLedgerEntry = {
    ...entry,
    id: `wl_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    day: prev.day,
  };
  return [rec, ...(prev.webWalletLedger ?? [])].slice(0, 40);
}

/**
 * Strictly isolates standalone Web Wallets (SiamBet888 Casino Web & SiamExPro Exchange Web)
 * from main pocket/bank cash. Users MUST deposit into a site before playing/trading, and withdraw back out.
 */
export function transferWebWallet(
  state: GameState,
  site: 'casino' | 'exchange',
  direction: 'deposit' | 'withdraw',
  rawAmount: number
): { ok: boolean; state: GameState; messageTh: string } {
  const amount = Math.floor(Number(rawAmount) || 0);
  if (amount <= 0) {
    return { ok: false, state, messageTh: 'กรุณาระบุจำนวนเงินที่มากกว่า ฿0' };
  }

  const currentSiteBal = site === 'casino' ? state.casinoWalletThb ?? 0 : state.exchangeWalletThb ?? 0;
  const siteLabel = site === 'casino' ? 'เว็บ SiamBet888.com' : 'เว็บ SiamExPro.io';

  if (direction === 'deposit') {
    if (state.bank.accountFrozen) {
      return {
        ok: false,
        state,
        messageTh: '❄️ บัญชีธนาคารโดนศาลอายัดชั่วคราว! ไม่สามารถโอนเงินฝากเข้าเว็บได้',
      };
    }
    if (state.cashThb < amount) {
      return {
        ok: false,
        state,
        messageTh: `เงินในบัญชีหลักไม่พอ (มี ฿${state.cashThb.toLocaleString('th-TH')})`,
      };
    }
    const nextCash = state.cashThb - amount;
    const nextSiteBal = currentSiteBal + amount;
    const nextState: GameState = {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      casinoWalletThb: site === 'casino' ? nextSiteBal : state.casinoWalletThb ?? 0,
      exchangeWalletThb: site === 'exchange' ? nextSiteBal : state.exchangeWalletThb ?? 0,
      webWalletLedger: appendWalletLog(state, {
        site: site === 'casino' ? 'siambet888' : 'siamexpro',
        type: 'deposit',
        amountThb: amount,
        noteTh: `ฝากเงินเข้า${siteLabel} ฿${amount.toLocaleString('th-TH')}`,
      }),
    };
    return {
      ok: true,
      state: nextState,
      messageTh: `✅ ฝากเงินเข้า${siteLabel} สำเร็จ +฿${amount.toLocaleString('th-TH')}`,
    };
  }

  // Withdraw from web wallet -> main bank/cash
  if (currentSiteBal < amount) {
    return {
      ok: false,
      state,
      messageTh: `ยอดเงินใน${siteLabel}ไม่พอถอน (มี ฿${currentSiteBal.toLocaleString('th-TH')})`,
    };
  }
  const nextCash = state.cashThb + amount;
  const nextSiteBal = currentSiteBal - amount;
  const nextState: GameState = {
    ...state,
    cashThb: nextCash,
    bank: { ...state.bank, balanceThb: nextCash },
    casinoWalletThb: site === 'casino' ? nextSiteBal : state.casinoWalletThb ?? 0,
    exchangeWalletThb: site === 'exchange' ? nextSiteBal : state.exchangeWalletThb ?? 0,
    webWalletLedger: appendWalletLog(state, {
      site: site === 'casino' ? 'siambet888' : 'siamexpro',
      type: 'withdraw',
      amountThb: amount,
      noteTh: `ถอนเงินจาก${siteLabel}เข้าบัญชีหลัก ฿${amount.toLocaleString('th-TH')}`,
    }),
  };
  return {
    ok: true,
    state: nextState,
    messageTh: `💸 ถอนเงินจาก${siteLabel}เข้าบัญชีหลัก +฿${amount.toLocaleString('th-TH')}`,
  };
}

// =========================================================================
// DIRECT ASSET LIQUIDATION & MORTGAGE DESK (จำนอง/ไถ่ถอน/ขายบ้านและรถได้เลย!)
// =========================================================================

export function estimateVehicleMarketValueThb(state: GameState, instanceId: string): number {
  const veh = state.vehicles.find((v) => v.instanceId === instanceId);
  if (!veh) return 0;
  const cat = VEHICLE_CATALOG.find((c) => c.modelId === veh.modelId);
  const basePrice = cat?.priceThb ?? 280000;
  const upgradeBonus =
    (veh.upgrades.engine + veh.upgrades.turbo + (veh.upgrades.armor ?? 0)) * 25000 +
    (veh.upgrades.nos ? 35000 : 0) +
    (veh.upgrades.widebody ? 45000 : 0);
  const healthFactor = Math.max(0.45, Math.min(1, veh.health / 100));
  return Math.round((basePrice + upgradeBonus) * healthFactor);
}

const TIER_FALLBACK_PRICE_THB: Record<string, number> = {
  mansion: 65_000_000,
  villa: 32_000_000,
  house: 12_000_000,
  luxury_condo: 18_500_000,
  condo: 4_800_000,
  apartment: 1_900_000,
  dorm: 0,
};

export function estimatePropertyMarketValueThb(propertyId: string, tier?: string): number {
  const def = REAL_ESTATE_CATALOG.find((p) => p.propertyId === propertyId);
  if (def && def.buyPriceThb > 0) return def.buyPriceThb;
  if (tier && TIER_FALLBACK_PRICE_THB[tier] !== undefined) {
    return TIER_FALLBACK_PRICE_THB[tier];
  }
  return 0;
}

export function mortgageOwnedVehicle(
  state: GameState,
  instanceId: string
): { ok: boolean; state: GameState; messageTh: string } {
  const veh = state.vehicles.find((v) => v.instanceId === instanceId);
  if (!veh) return { ok: false, state, messageTh: 'ไม่พบรถคันนี้ในโรงรถของคุณ' };
  const mortgages = state.mortgagedAssets ?? [];
  if (mortgages.some((m) => m.assetKind === 'vehicle' && m.assetRefId === instanceId)) {
    return { ok: false, state, messageTh: `รถ ${veh.nameTh} ติดจำนองอยู่แล้ว (ต้องไถ่ถอนก่อน)` };
  }
  const marketVal = estimateVehicleMarketValueThb(state, instanceId);
  const principalThb = Math.max(15000, Math.round(marketVal * 0.65));
  const redeemCostThb = Math.round(principalThb * 1.12);
  const rec: MortgagedAssetRecord = {
    mortgageId: `m_veh_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    assetKind: 'vehicle',
    assetRefId: instanceId,
    assetNameTh: veh.nameTh,
    principalThb,
    redeemCostThb,
    mortgagedDay: state.day,
  };
  const nextCash = state.cashThb + principalThb;
  return {
    ok: true,
    state: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      mortgagedAssets: [rec, ...mortgages],
      webWalletLedger: appendWalletLog(state, {
        site: 'asset_desk',
        type: 'mortgage',
        amountThb: principalThb,
        noteTh: `จำนองรถ ${veh.nameTh} รับเงินสด ฿${principalThb.toLocaleString('th-TH')}`,
      }),
    },
    messageTh: `🚗 จำนองเล่มทะเบียน ${veh.nameTh} รับเงินสดทันที +฿${principalThb.toLocaleString('th-TH')} (ไถ่ถอน ฿${redeemCostThb.toLocaleString('th-TH')})`,
  };
}

export function sellOwnedVehicle(
  state: GameState,
  instanceId: string
): { ok: boolean; state: GameState; messageTh: string } {
  const veh = state.vehicles.find((v) => v.instanceId === instanceId);
  if (!veh) return { ok: false, state, messageTh: 'ไม่พบรถคันนี้ในโรงรถของคุณ' };
  if (veh.stolen) {
    return { ok: false, state, messageTh: 'รถขโมยไม่สามารถขายโอนเล่มผ่านธนาคารได้!' };
  }
  const mortgages = state.mortgagedAssets ?? [];
  if (mortgages.some((m) => m.assetKind === 'vehicle' && m.assetRefId === instanceId)) {
    return { ok: false, state, messageTh: `กรุณาไถ่ถอนจำนองรถ ${veh.nameTh} ก่อนประกาศขาย` };
  }
  const marketVal = estimateVehicleMarketValueThb(state, instanceId);
  const saleProceeds = Math.max(20000, Math.round(marketVal * 0.75));
  const remaining = state.vehicles.filter((v) => v.instanceId !== instanceId);
  const nextActiveId =
    state.activeVehicleInstanceId === instanceId
      ? remaining[0]?.instanceId ?? null
      : state.activeVehicleInstanceId;
  const nextCash = state.cashThb + saleProceeds;

  return {
    ok: true,
    state: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      vehicles: remaining,
      activeVehicleInstanceId: nextActiveId,
      webWalletLedger: appendWalletLog(state, {
        site: 'asset_desk',
        type: 'sell',
        amountThb: saleProceeds,
        noteTh: `ขายรถ ${veh.nameTh} รับเงินสด ฿${saleProceeds.toLocaleString('th-TH')}`,
      }),
    },
    messageTh: `💰 ขายรถ ${veh.nameTh} เรียบร้อย! รับเงินสดเข้าบัญชี +฿${saleProceeds.toLocaleString('th-TH')}`,
  };
}

export function mortgageOwnedProperty(
  state: GameState,
  propertyId: string
): { ok: boolean; state: GameState; messageTh: string } {
  const prop = state.realEstates.find((p) => p.propertyId === propertyId && p.owned);
  if (!prop) return { ok: false, state, messageTh: 'คุณต้องเป็นเจ้าของโฉนดบ้าน/คอนโดนี้ก่อนจึงจะจำนองได้' };
  const mortgages = state.mortgagedAssets ?? [];
  if (mortgages.some((m) => m.assetKind === 'property' && m.assetRefId === propertyId)) {
    return { ok: false, state, messageTh: `${prop.nameTh} ติดจำนองโฉนดอยู่แล้ว` };
  }
  const marketVal = estimatePropertyMarketValueThb(propertyId, prop.tier);
  if (marketVal <= 0) return { ok: false, state, messageTh: 'ห้องเช่าไม่สามารถจำนองโฉนดได้' };

  const principalThb = Math.round(marketVal * 0.7);
  const redeemCostThb = Math.round(principalThb * 1.1);
  const rec: MortgagedAssetRecord = {
    mortgageId: `m_prop_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    assetKind: 'property',
    assetRefId: propertyId,
    assetNameTh: prop.nameTh,
    principalThb,
    redeemCostThb,
    mortgagedDay: state.day,
  };
  const nextCash = state.cashThb + principalThb;
  return {
    ok: true,
    state: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      mortgagedAssets: [rec, ...mortgages],
      webWalletLedger: appendWalletLog(state, {
        site: 'asset_desk',
        type: 'mortgage',
        amountThb: principalThb,
        noteTh: `จำนองโฉนด ${prop.nameTh} รับเงินสด ฿${principalThb.toLocaleString('th-TH')}`,
      }),
    },
    messageTh: `🏠 จำนองโฉนด ${prop.nameTh} รับเงินสดทันที +฿${principalThb.toLocaleString('th-TH')} (ไถ่ถอน ฿${redeemCostThb.toLocaleString('th-TH')})`,
  };
}

export function sellOwnedProperty(
  state: GameState,
  propertyId: string
): { ok: boolean; state: GameState; messageTh: string } {
  const prop = state.realEstates.find((p) => p.propertyId === propertyId && p.owned);
  if (!prop) return { ok: false, state, messageTh: 'คุณไม่ได้ถือกรรมสิทธิ์โฉนดบ้านหลังนี้' };
  const mortgages = state.mortgagedAssets ?? [];
  if (mortgages.some((m) => m.assetKind === 'property' && m.assetRefId === propertyId)) {
    return { ok: false, state, messageTh: `กรุณาไถ่ถอนจำนอง ${prop.nameTh} ก่อนโอนขาย` };
  }
  const marketVal = estimatePropertyMarketValueThb(propertyId, prop.tier);
  if (marketVal <= 0) return { ok: false, state, messageTh: 'ห้องเช่าพื้นฐานไม่สามารถขายได้' };

  const saleProceeds = Math.round(marketVal * 0.85);
  const remaining = state.realEstates.filter((p) => p.propertyId !== propertyId);
  const fallbackDorm = REAL_ESTATE_CATALOG[0];
  const nextEstates =
    remaining.length > 0
      ? remaining
      : [
          {
            propertyId: fallbackDorm.propertyId,
            nameTh: fallbackDorm.nameTh,
            tier: fallbackDorm.tier,
            monthlyRentThb: fallbackDorm.monthlyRentThb,
            owned: false,
          },
        ];
  const nextCurrentProp =
    state.currentPropertyId === propertyId ? nextEstates[0].propertyId : state.currentPropertyId;
  const nextCash = state.cashThb + saleProceeds;

  return {
    ok: true,
    state: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      realEstates: nextEstates,
      currentPropertyId: nextCurrentProp,
      webWalletLedger: appendWalletLog(state, {
        site: 'asset_desk',
        type: 'sell',
        amountThb: saleProceeds,
        noteTh: `ขายโฉนด ${prop.nameTh} รับเงินสด ฿${saleProceeds.toLocaleString('th-TH')}`,
      }),
    },
    messageTh: `🏡 ขาย ${prop.nameTh} สำเร็จ! รับเงินสดทันที +฿${saleProceeds.toLocaleString('th-TH')}`,
  };
}

export function redeemMortgagedAsset(
  state: GameState,
  mortgageId: string
): { ok: boolean; state: GameState; messageTh: string } {
  const mortgages = state.mortgagedAssets ?? [];
  const target = mortgages.find((m) => m.mortgageId === mortgageId);
  if (!target) return { ok: false, state, messageTh: 'ไม่พบสัญญาจำนองนี้' };
  if (state.cashThb < target.redeemCostThb) {
    return {
      ok: false,
      state,
      messageTh: `เงินสดไม่พอไถ่ถอน (ต้องการ ฿${target.redeemCostThb.toLocaleString('th-TH')})`,
    };
  }
  const nextCash = state.cashThb - target.redeemCostThb;
  return {
    ok: true,
    state: {
      ...state,
      cashThb: nextCash,
      bank: { ...state.bank, balanceThb: nextCash },
      mortgagedAssets: mortgages.filter((m) => m.mortgageId !== mortgageId),
      webWalletLedger: appendWalletLog(state, {
        site: 'asset_desk',
        type: 'redeem',
        amountThb: target.redeemCostThb,
        noteTh: `ไถ่ถอนจำนอง ${target.assetNameTh} คืนสำเร็จ`,
      }),
    },
    messageTh: `✅ ไถ่ถอน ${target.assetNameTh} คืนเรียบร้อยแล้ว!`,
  };
}
