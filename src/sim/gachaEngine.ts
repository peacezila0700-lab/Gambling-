import { CsRarity, CsSkinItem, CsWear, TcgCardItem, TcgRarity } from './types';
import { secureRandom } from '../game/rng';

/** Official Valve / Perfect World CS2 Case Drop Odds (No Pity Timer — Pure Independent Trials) */
export const CS2_ODDS: Record<CsRarity, number> = {
  blue: 0.79923,   // Mil-Spec 79.923%
  purple: 0.15985, // Restricted 15.985%
  pink: 0.03197,   // Classified 3.197%
  red: 0.00639,    // Covert 0.639%
  gold: 0.00256,   // Exceedingly Rare Knife/Gloves 0.256%
};

export interface CsCaseDefinition {
  id: string;
  nameTh: string;
  subtitleTh: string;
  totalOpenCost: number; // Case + Key combined price
  tierMultiplier: number;
  accentHex: string;
  pool: Record<CsRarity, { weapon: string; skin: string; baseVal: number; isGloves?: boolean }[]>;
}

export const CS2_CASES: readonly CsCaseDefinition[] = [
  {
    id: 'kilowatt',
    nameTh: 'กล่อง Street Circuit (เรตประหยัด)',
    subtitleTh: 'ค่ากล่อง + กุญแจ $15 · โอกาสออกมีด Kukri Fade 0.256%',
    totalOpenCost: 15,
    tierMultiplier: 1,
    accentHex: '#3B82F6',
    pool: {
      blue: [
        { weapon: 'Glock-18', skin: 'Block-18', baseVal: 1.4 },
        { weapon: 'MAC-10', skin: 'Light Box', baseVal: 1.1 },
        { weapon: 'UMP-45', skin: 'Motorized', baseVal: 0.9 },
      ],
      purple: [
        { weapon: 'M4A4', skin: 'Etch Lord', baseVal: 6.5 },
        { weapon: 'MP7', skin: 'Just Smile', baseVal: 5.2 },
      ],
      pink: [
        { weapon: 'USP-S', skin: 'Jawbreaker', baseVal: 26 },
        { weapon: 'M4A1-S', skin: 'Black Lotus', baseVal: 34 },
      ],
      red: [
        { weapon: 'AK-47', skin: 'Inheritance', baseVal: 145 },
        { weapon: 'AWP', skin: 'Chrome Cannon', baseVal: 120 },
      ],
      gold: [
        { weapon: '★ Kukri Knife', skin: 'Fade', baseVal: 780 },
        { weapon: '★ Kukri Knife', skin: 'Crimson Web', baseVal: 640 },
      ],
    },
  },
  {
    id: 'dreams',
    nameTh: 'กล่อง Obsidian Vault (เรตกลาง)',
    subtitleTh: 'ค่ากล่อง + กุญแจ $45 · มีด Butterfly Gamma Doppler สูงสุด $3,200+',
    totalOpenCost: 45,
    tierMultiplier: 2.8,
    accentHex: '#A855F7',
    pool: {
      blue: [
        { weapon: 'Five-SeveN', skin: 'Scrawl', baseVal: 3.5 },
        { weapon: 'P2000', skin: 'Lifted Spirits', baseVal: 3.0 },
      ],
      purple: [
        { weapon: 'USP-S', skin: 'Ticket to Hell', baseVal: 16 },
        { weapon: 'XM1014', skin: 'Zombie Offensive', baseVal: 14 },
      ],
      pink: [
        { weapon: 'MP7', skin: 'Abyssal Apparition', baseVal: 68 },
        { weapon: 'FAMAS', skin: 'Rapid Eye', baseVal: 74 },
      ],
      red: [
        { weapon: 'AK-47', skin: 'Nightwish', baseVal: 310 },
        { weapon: 'MP9', skin: 'Starlight Protector', baseVal: 270 },
      ],
      gold: [
        { weapon: '★ Butterfly Knife', skin: 'Emerald Doppler', baseVal: 2950 },
        { weapon: '★ Butterfly Knife', skin: 'Lore', baseVal: 1850 },
      ],
    },
  },
  {
    id: 'gloves_high',
    nameTh: 'กล่อง Collector Monarch (เรตสูง)',
    subtitleTh: 'ค่ากล่อง + กุญแจ $180 · ถุงมือ Sport Gloves Pandora / AWP Printstream',
    totalOpenCost: 180,
    tierMultiplier: 9.5,
    accentHex: '#EC4899',
    pool: {
      blue: [
        { weapon: 'Desert Eagle', skin: 'Directive', baseVal: 14 },
        { weapon: 'P90', skin: 'Chopper', baseVal: 12 },
      ],
      purple: [
        { weapon: 'M4A4', skin: 'Cyber Security', baseVal: 58 },
        { weapon: 'Glock-18', skin: 'Neo-Noir', baseVal: 64 },
      ],
      pink: [
        { weapon: 'Desert Eagle', skin: 'Printstream', baseVal: 260 },
        { weapon: 'M4A1-S', skin: 'Printstream', baseVal: 340 },
      ],
      red: [
        { weapon: 'AK-47', skin: 'Vulcan', baseVal: 1180 },
        { weapon: 'AWP', skin: 'Oni Taiji', baseVal: 1320 },
      ],
      gold: [
        { weapon: '★ Sport Gloves', skin: "Pandora's Box", baseVal: 8600, isGloves: true },
        { weapon: '★ Karambit', skin: 'Doppler Sapphire', baseVal: 11200 },
      ],
    },
  },
  {
    id: 'bravo_vintage',
    nameTh: 'กล่อง Legendary 2013 Bravo (เรตวาฬ)',
    subtitleTh: 'ค่ากล่อง + กุญแจ $650 · AK-47 Fire Serpent & มีด Case Hardened Blue Gem',
    totalOpenCost: 650,
    tierMultiplier: 32,
    accentHex: '#D4AF37',
    pool: {
      blue: [
        { weapon: 'SG 553', skin: 'Wave Spray', baseVal: 48 },
        { weapon: 'Dual Berettas', skin: 'Black Limba', baseVal: 55 },
      ],
      purple: [
        { weapon: 'USP-S', skin: 'Overgrowth', baseVal: 210 },
        { weapon: 'M4A4', skin: 'Zirka', baseVal: 240 },
      ],
      pink: [
        { weapon: 'AWP', skin: 'Graphite', baseVal: 960 },
        { weapon: 'P2000', skin: 'Ocean Foam', baseVal: 1050 },
      ],
      red: [
        { weapon: 'AK-47', skin: 'Fire Serpent', baseVal: 3900 },
        { weapon: 'Desert Eagle', skin: 'Golden Koi', baseVal: 2200 },
      ],
      gold: [
        { weapon: '★ Karambit', skin: 'Case Hardened (Blue Gem)', baseVal: 38000 },
        { weapon: '★ M9 Bayonet', skin: 'Crimson Web', baseVal: 24500 },
      ],
    },
  },
];

export const CS_RARITY_COLOR: Record<CsRarity, string> = {
  blue: '#3B82F6',
  purple: '#9333EA',
  pink: '#EC4899',
  red: '#EF4444',
  gold: '#EAB308',
};

export function floatToWear(floatVal: number): CsWear {
  if (floatVal < 0.07) return 'FN';
  if (floatVal < 0.15) return 'MW';
  if (floatVal < 0.38) return 'FT';
  if (floatVal < 0.45) return 'WW';
  return 'BS';
}

export function wearMultiplier(wear: CsWear): number {
  switch (wear) {
    case 'FN':
      return 2.15;
    case 'MW':
      return 1.35;
    case 'FT':
      return 1.0;
    case 'WW':
      return 0.82;
    case 'BS':
      return 0.68;
  }
}

export function rollCsRarity(rng: () => number = secureRandom): CsRarity {
  const r = rng();
  if (r < CS2_ODDS.gold) return 'gold';
  if (r < CS2_ODDS.gold + CS2_ODDS.red) return 'red';
  if (r < CS2_ODDS.gold + CS2_ODDS.red + CS2_ODDS.pink) return 'pink';
  if (r < CS2_ODDS.gold + CS2_ODDS.red + CS2_ODDS.pink + CS2_ODDS.purple) return 'purple';
  return 'blue';
}

let gachaSeq = 1;

export function openCsCase(caseId: string, rng: () => number = secureRandom): CsSkinItem {
  const def = CS2_CASES.find((c) => c.id === caseId) ?? CS2_CASES[0];
  const rarity = rollCsRarity(rng);
  const candidates = def.pool[rarity];
  const pick = candidates[Math.floor(rng() * candidates.length)];

  // Authentic slightly skewed float distribution across 0.00 - 1.00
  const floatVal = Number(Math.max(0.0004, Math.min(0.995, rng())).toFixed(4));
  const wear = floatToWear(floatVal);
  const isGloves = Boolean(pick.isGloves);
  // 10% StatTrak chance for weapons; gloves cannot be StatTrak
  const statTrak = !isGloves && rng() < 0.1;

  const stMult = statTrak ? (rarity === 'red' || rarity === 'gold' ? 1.85 : 1.55) : 1.0;
  const lowFloatBonus = floatVal < 0.01 ? 1.45 : 1.0;
  const marketValue = Math.max(1, Math.round(pick.baseVal * wearMultiplier(wear) * stMult * lowFloatBonus));

  gachaSeq += 1;
  return {
    id: `skin_${Date.now()}_${gachaSeq}`,
    caseId: def.id,
    weapon: pick.weapon,
    skinName: pick.skin,
    rarity,
    floatVal,
    wear,
    statTrak,
    isGloves,
    marketValue,
    accentHex: CS_RARITY_COLOR[rarity],
    displayed: rarity === 'red' || rarity === 'gold',
  };
}

/**
 * CS2 Trade-Up Contract: Sacrifice 10 skins of the same rarity (blue/purple/pink)
 * to forge 1 skin of the next rarity tier using their average float value!
 */
export function executeTradeUpContract(
  inputSkins: CsSkinItem[],
  rng: () => number = secureRandom
): CsSkinItem | null {
  if (inputSkins.length !== 10) return null;
  const baseRarity = inputSkins[0].rarity;
  if (baseRarity === 'red' || baseRarity === 'gold') return null;
  if (!inputSkins.every((s) => s.rarity === baseRarity)) return null;

  const nextRarityMap: Record<'blue' | 'purple' | 'pink', CsRarity> = {
    blue: 'purple',
    purple: 'pink',
    pink: 'red',
  };
  const nextRarity = nextRarityMap[baseRarity];

  // Pick donor case proportionally from the 10 inputs
  const donor = inputSkins[Math.floor(rng() * inputSkins.length)];
  const def = CS2_CASES.find((c) => c.id === donor.caseId) ?? CS2_CASES[0];
  const candidates = def.pool[nextRarity];
  const pick = candidates[Math.floor(rng() * candidates.length)];

  const avgFloat = Number(
    (inputSkins.reduce((acc, s) => acc + s.floatVal, 0) / inputSkins.length).toFixed(4)
  );
  const wear = floatToWear(avgFloat);
  const allStatTrak = inputSkins.every((s) => s.statTrak);
  const marketValue = Math.max(
    1,
    Math.round(pick.baseVal * wearMultiplier(wear) * (allStatTrak ? 1.65 : 1))
  );

  gachaSeq += 1;
  return {
    id: `skin_tu_${Date.now()}_${gachaSeq}`,
    caseId: def.id,
    weapon: pick.weapon,
    skinName: pick.skin,
    rarity: nextRarity,
    floatVal: avgFloat,
    wear,
    statTrak: allStatTrak,
    isGloves: false,
    marketValue,
    accentHex: CS_RARITY_COLOR[nextRarity],
    displayed: nextRarity === 'red',
  };
}

// ---------- TCG Booster Packs & PSA Grading ----------

export interface TcgPackDefinition {
  id: string;
  nameTh: string;
  subtitleTh: string;
  cost: number;
  isVintage: boolean;
  gradingFee: number;
  accentHex: string;
  chaseCards: Record<TcgRarity, { name: string; rawVal: number }[]>;
}

export const TCG_PACKS: readonly TcgPackDefinition[] = [
  {
    id: 'sv_modern',
    nameTh: 'ซอง Scarlet Vault (ชุดสมัยใหม่)',
    subtitleTh: 'ซองละ $18 · ลุ้น Alt-Art SIR (~1/65) และส่งเกรด PSA 10 คูณ 2.8x–4x',
    cost: 18,
    isVintage: false,
    gradingFee: 35,
    accentHex: '#06B6D4',
    chaseCards: {
      common: [
        { name: 'Ember Cub #014', rawVal: 0.4 },
        { name: 'Volt Sprite #029', rawVal: 0.5 },
      ],
      uncommon: [
        { name: 'Iron Hound #052', rawVal: 1.5 },
        { name: 'Mist Owl #067', rawVal: 1.8 },
      ],
      holo: [
        { name: 'Holo Crystal Fox #102', rawVal: 4.5 },
        { name: 'Holo Storm Drake #118', rawVal: 5.5 },
      ],
      double_rare: [
        { name: 'Radiant Titan EX #145', rawVal: 14 },
        { name: 'Solar Phoenix EX #151', rawVal: 18 },
      ],
      ir: [
        { name: 'Illustration Rare: Moonlit Kitsune', rawVal: 68 },
        { name: 'Illustration Rare: Neon Koi', rawVal: 54 },
      ],
      sir: [
        { name: 'SIR Alt-Art: Obsidian Dragon EX', rawVal: 340 },
        { name: 'SIR Alt-Art: Umbral Sovereign', rawVal: 420 },
      ],
    },
  },
  {
    id: 'crown_collector',
    nameTh: 'ซอง Crown Collector (เรตนักสะสม)',
    subtitleTh: 'ซองละ $75 · การ์ดทองและ Alt-Art มูลค่าสูงระดับ $1,600+',
    cost: 75,
    isVintage: false,
    gradingFee: 55,
    accentHex: '#F59E0B',
    chaseCards: {
      common: [{ name: 'Gilded Pawn #009', rawVal: 2 }],
      uncommon: [{ name: 'Silver Knight #034', rawVal: 6 }],
      holo: [{ name: 'Holo Celestial Stag #088', rawVal: 18 }],
      double_rare: [{ name: 'Apex Seraph VMAX #130', rawVal: 55 }],
      ir: [{ name: 'Illustration Rare: Starlight Whale', rawVal: 220 }],
      sir: [
        { name: 'Gold Alt-Art: Emperor Umbreon', rawVal: 1450 },
        { name: 'Gold Alt-Art: Astral Rayquaza', rawVal: 1680 },
      ],
    },
  },
  {
    id: 'base_1999',
    nameTh: 'ซอง 1999 First Edition (วินเทจหายาก)',
    subtitleTh: 'ซองละ $450 · หากเปิดได้ Holo ตัวท็อปแล้วติด PSA 10 (โอกาส 12%) พุ่ง 12x!',
    cost: 450,
    isVintage: true,
    gradingFee: 120,
    accentHex: '#E11D48',
    chaseCards: {
      common: [{ name: '1999 1st Ed. Flame Pup', rawVal: 18 }],
      uncommon: [{ name: '1999 1st Ed. Steel Beetle', rawVal: 45 }],
      holo: [{ name: '1999 1st Ed. Holo Sea Serpent', rawVal: 260 }],
      double_rare: [{ name: '1999 1st Ed. Holo Thunder Bird', rawVal: 480 }],
      ir: [{ name: '1999 1st Ed. Holo Shadow Blastoise', rawVal: 1450 }],
      sir: [{ name: '1999 1st Ed. Shadowless Flame Dragon', rawVal: 4800 }],
    },
  },
];

export const TCG_RARITY_COLOR: Record<TcgRarity, string> = {
  common: '#94A3B8',
  uncommon: '#38BDF8',
  holo: '#34D399',
  double_rare: '#A855F7',
  ir: '#F472B6',
  sir: '#FBBF24',
};

/** Opens a 1-hit-slot highlighted booster pack (representing the rare/hit slot + pack value) */
export function openTcgPack(packId: string, rng: () => number = secureRandom): TcgCardItem {
  const def = TCG_PACKS.find((p) => p.id === packId) ?? TCG_PACKS[0];
  const r = rng();

  // Authentic TCG pull rates: SIR ~1.5% (1/65), IR ~6.7% (1/15), Double Rare ~14%, Holo ~25%
  let rarity: TcgRarity = 'common';
  if (r < 0.0154) rarity = 'sir';
  else if (r < 0.0154 + 0.0667) rarity = 'ir';
  else if (r < 0.0154 + 0.0667 + 0.14) rarity = 'double_rare';
  else if (r < 0.0154 + 0.0667 + 0.14 + 0.25) rarity = 'holo';
  else if (r < 0.0154 + 0.0667 + 0.14 + 0.25 + 0.24) rarity = 'uncommon';

  const pool = def.chaseCards[rarity];
  const pick = pool[Math.floor(rng() * pool.length)];

  gachaSeq += 1;
  return {
    id: `card_${Date.now()}_${gachaSeq}`,
    packId: def.id,
    setNameTh: def.nameTh,
    cardName: pick.name,
    rarity,
    isVintage: def.isVintage,
    rawValue: Math.max(1, Math.round(pick.rawVal)),
    gradingStatus: 'raw',
    grade: null,
    gradedValue: Math.max(1, Math.round(pick.rawVal)),
    readyDay: null,
    accentHex: TCG_RARITY_COLOR[rarity],
    displayed: rarity === 'sir' || rarity === 'ir',
  };
}

/**
 * Resolves PSA grading result after waiting period:
 * - Modern Gem Rate (PSA 10): ~38%, multiplier 2.8x–4.2x
 * - Vintage Gem Rate (PSA 10): ~12%, multiplier 9x–14x (hard to hit, huge reward)
 * - PSA 8/7 can actually sell below raw + grading fee!
 */
export function resolvePsaGrade(
  card: TcgCardItem,
  rng: () => number = secureRandom
): TcgCardItem {
  const r = rng();
  let grade = 9;
  let mult = 1.1;

  if (card.isVintage) {
    if (r < 0.12) {
      grade = 10;
      mult = 10 + rng() * 4;
    } else if (r < 0.42) {
      grade = 9;
      mult = 2.1;
    } else if (r < 0.78) {
      grade = 8;
      mult = 1.05;
    } else {
      grade = 7;
      mult = 0.78;
    }
  } else {
    if (r < 0.38) {
      grade = 10;
      mult = 2.8 + rng() * 1.4;
    } else if (r < 0.80) {
      grade = 9;
      mult = 1.15;
    } else {
      grade = 8;
      mult = 0.85;
    }
  }

  return {
    ...card,
    gradingStatus: 'graded',
    grade,
    gradedValue: Math.max(1, Math.round(card.rawValue * mult)),
    readyDay: null,
    displayed: grade === 10 || card.displayed,
  };
}

/** Open N CS2 weapon cases in one click (up to 100) */
export function openMultiCsCases(
  caseId: string,
  count: number,
  rng: () => number = secureRandom
): CsSkinItem[] {
  const n = Math.max(1, Math.min(100, Math.floor(count)));
  return Array.from({ length: n }, () => openCsCase(caseId, rng));
}

/** Open N TCG booster packs in one click (up to 100) */
export function openMultiTcgPacks(
  packId: string,
  count: number,
  rng: () => number = secureRandom
): TcgCardItem[] {
  const n = Math.max(1, Math.min(100, Math.floor(count)));
  return Array.from({ length: n }, () => openTcgPack(packId, rng));
}

/**
 * Bulk PSA Submission: submit multiple raw cards in a single click!
 * Supports Standard (3 days, 1x fee) or Express (1 day, 2x fee).
 */
export function computeBulkPsaSubmission(
  cards: TcgCardItem[],
  targetIds: Set<string>,
  currentDay: number,
  availableCash: number,
  express = false
): {
  submittedCount: number;
  totalFee: number;
  updatedCards: TcgCardItem[];
} {
  let remainingCash = availableCash;
  let totalFee = 0;
  let submittedCount = 0;
  const waitDays = express ? 1 : 3;
  const feeMult = express ? 2 : 1;

  const updatedCards = cards.map((card) => {
    if (card.gradingStatus !== 'raw' || !targetIds.has(card.id)) return card;
    const def = TCG_PACKS.find((p) => p.id === card.packId) ?? TCG_PACKS[0];
    const fee = Math.round(def.gradingFee * feeMult);
    if (remainingCash < fee) return card;
    remainingCash -= fee;
    totalFee += fee;
    submittedCount += 1;
    return {
      ...card,
      gradingStatus: 'pending' as const,
      readyDay: currentDay + waitDays,
    };
  });

  return { submittedCount, totalFee, updatedCards };
}

/** Bulk sell all low-rarity (common & uncommon) raw cards in one click */
export function sellCommonRawCards(cards: TcgCardItem[]): {
  soldCount: number;
  proceeds: number;
  remainingCards: TcgCardItem[];
} {
  let soldCount = 0;
  let proceeds = 0;
  const remainingCards: TcgCardItem[] = [];
  for (const c of cards) {
    if (c.gradingStatus === 'raw' && (c.rarity === 'common' || c.rarity === 'uncommon')) {
      soldCount += 1;
      proceeds += c.rawValue;
    } else {
      remainingCards.push(c);
    }
  }
  return { soldCount, proceeds, remainingCards };
}

/** Bulk sell ALL cards in inventory in one click */
export function sellAllCards(cards: TcgCardItem[]): {
  soldCount: number;
  proceeds: number;
} {
  let soldCount = 0;
  let proceeds = 0;
  for (const c of cards) {
    if (c.gradingStatus !== 'pending') {
      soldCount += 1;
      proceeds += c.gradingStatus === 'graded' ? c.gradedValue : c.rawValue;
    }
  }
  return { soldCount, proceeds };
}

/** Bulk sell ALL skins in inventory in one click */
export function sellAllSkins(skins: CsSkinItem[]): {
  soldCount: number;
  proceeds: number;
} {
  let soldCount = 0;
  let proceeds = 0;
  for (const s of skins) {
    soldCount += 1;
    proceeds += s.marketValue;
  }
  return { soldCount, proceeds };
}


