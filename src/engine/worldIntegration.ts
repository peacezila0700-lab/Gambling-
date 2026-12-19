import { CAREER_CATALOG } from '../data/careers';
import { DATING_CANDIDATES, PET_CATALOG } from '../systems/socialSystem';
import { findHomePlotByPropertyId } from './megaWorldCore';
import type { PublicVenueInteriorKind } from './venueInteriorScene';
import type { GameState } from '../types/game';

export type WorkplaceCategory =
  | 'office'
  | 'restaurant'
  | 'retail'
  | 'delivery'
  | 'transport'
  | 'hospital'
  | 'police'
  | 'entertainment';

export interface WorkplaceLocationDef {
  workplaceId: string;
  category: WorkplaceCategory;
  nameTh: string;
  x: number;
  z: number;
  radius: number;
  shiftStartHour: number;
  shiftEndHour: number;
  interiorKind: PublicVenueInteriorKind | null;
  coworkerRoles: readonly string[];
  coworkerCount: number;
}

export const WORKPLACE_LOCATIONS: readonly WorkplaceLocationDef[] = [
  {
    workplaceId: 'wp_sathorn_office',
    category: 'office',
    nameTh: 'อาคารสำนักงานสาทร–สีลม CBD',
    x: -186,
    z: 40,
    radius: 36,
    shiftStartHour: 9,
    shiftEndHour: 18,
    interiorKind: 'office_floor',
    coworkerRoles: ['นักวิเคราะห์', 'วิศวกร', 'ผู้จัดการ'],
    coworkerCount: 4,
  },
  {
    workplaceId: 'wp_thonglor_restaurant',
    category: 'restaurant',
    nameTh: 'ย่านร้านอาหาร & คาเฟ่ทองหล่อ',
    x: 186,
    z: 80,
    radius: 34,
    shiftStartHour: 10,
    shiftEndHour: 22,
    interiorKind: 'restaurant_interior',
    coworkerRoles: ['เชฟ', 'บาริสต้า', 'พนักงานเสิร์ฟ'],
    coworkerCount: 3,
  },
  {
    workplaceId: 'wp_siam_retail',
    category: 'retail',
    nameTh: 'ร้านค้าปลีกสยามสแควร์',
    x: 14.5,
    z: 120,
    radius: 30,
    shiftStartHour: 8,
    shiftEndHour: 22,
    interiorKind: 'shop_interior',
    coworkerRoles: ['แคชเชียร์', 'พนักงานขาย'],
    coworkerCount: 2,
  },
  {
    workplaceId: 'wp_delivery_hub',
    category: 'delivery',
    nameTh: 'ศูนย์กระจายไรเดอร์อโศก',
    x: -14.5,
    z: 96,
    radius: 32,
    shiftStartHour: 7,
    shiftEndHour: 23,
    interiorKind: null,
    coworkerRoles: ['ไรเดอร์', 'ผู้ประสานงาน'],
    coworkerCount: 3,
  },
  {
    workplaceId: 'wp_transport_hub',
    category: 'transport',
    nameTh: 'สถานีขนส่ง & วินมอเตอร์ไซค์ CBD',
    x: 0,
    z: -70,
    radius: 36,
    shiftStartHour: 6,
    shiftEndHour: 23,
    interiorKind: null,
    coworkerRoles: ['คนขับ', 'เจ้าหน้าที่สถานี'],
    coworkerCount: 3,
  },
  {
    workplaceId: 'wp_bangkok_hospital',
    category: 'hospital',
    nameTh: 'โรงพยาบาลเอกชนบางกอกอินเตอร์',
    x: 186,
    z: -60,
    radius: 36,
    shiftStartHour: 7,
    shiftEndHour: 20,
    interiorKind: 'hospital_lobby',
    coworkerRoles: ['แพทย์', 'พยาบาล', 'เภสัชกร'],
    coworkerCount: 4,
  },
  {
    workplaceId: 'wp_metro_police',
    category: 'police',
    nameTh: 'สถานีตำรวจนครบาลกลางเมือง',
    x: -105,
    z: -105,
    radius: 34,
    shiftStartHour: 0,
    shiftEndHour: 24,
    interiorKind: 'police_station',
    coworkerRoles: ['ร้อยเวร', 'สายตรวจ'],
    coworkerCount: 3,
  },
  {
    workplaceId: 'wp_neon_studio',
    category: 'entertainment',
    nameTh: 'สตูดิโอครีเอเตอร์ & ไนท์ไลฟ์ทองหล่อ',
    x: -70,
    z: 70,
    radius: 36,
    shiftStartHour: 13,
    shiftEndHour: 24,
    interiorKind: 'hotel_lobby',
    coworkerRoles: ['ดีเจ', 'โปรดิวเซอร์', 'สไตลิสต์'],
    coworkerCount: 3,
  },
];

/**
 * E1: Resolve the physical 3D workplace matching a player's career ID or category.
 * Preserves existing CAREER_CATALOG without duplicating career state.
 */
export function resolveCareerWorkplace(
  careerId: string | null | undefined,
  categoryTh?: string | null
): WorkplaceLocationDef {
  const def = careerId ? CAREER_CATALOG.find((c) => c.careerId === careerId) : undefined;
  const id = (careerId ?? '').toLowerCase();
  const cat = (categoryTh ?? def?.categoryTh ?? '').toLowerCase();

  let target: WorkplaceCategory = 'office';
  if (id.includes('chef') || id.includes('barista') || id.includes('hotel')) {
    target = 'restaurant';
  } else if (id.includes('711') || id.includes('retail') || id.includes('shop')) {
    target = 'retail';
  } else if (id.includes('delivery') || id.includes('rider')) {
    target = 'delivery';
  } else if (id.includes('win_moto') || id.includes('pilot') || id.includes('flight') || id.includes('taxi')) {
    target = 'transport';
  } else if (
    id.includes('nurse') ||
    id.includes('doctor') ||
    id.includes('pharma') ||
    id.includes('dentist') ||
    id.includes('surgeon') ||
    id.includes('hospital') ||
    cat.includes('แพทย์')
  ) {
    target = 'hospital';
  } else if (id.includes('police') || id.includes('detective') || id.includes('law')) {
    target = 'police';
  } else if (
    id.includes('streamer') ||
    id.includes('vlogger') ||
    id.includes('dj') ||
    id.includes('influencer') ||
    id.includes('rapper') ||
    id.includes('actor') ||
    id.includes('superstar') ||
    id.includes('esports') ||
    cat.includes('ครีเอเตอร์')
  ) {
    target = 'entertainment';
  }

  return (
    WORKPLACE_LOCATIONS.find((w) => w.category === target) ?? WORKPLACE_LOCATIONS[0]
  );
}

export function isPlayerAtWorkplace(
  careerId: string | null | undefined,
  x: number,
  z: number,
  extraMarginM = 0
): { atWorkplace: boolean; workplace: WorkplaceLocationDef; distM: number } {
  const workplace = resolveCareerWorkplace(careerId);
  const distM = Math.hypot(x - workplace.x, z - workplace.z);
  return {
    atWorkplace: distM <= workplace.radius + extraMarginM,
    workplace,
    distM,
  };
}

export function isWithinShiftHours(workplace: WorkplaceLocationDef, hourOfDay: number): boolean {
  const h = ((hourOfDay % 24) + 24) % 24;
  if (workplace.shiftStartHour === 0 && workplace.shiftEndHour >= 24) return true;
  if (workplace.shiftStartHour <= workplace.shiftEndHour) {
    return h >= workplace.shiftStartHour && h <= workplace.shiftEndHour;
  }
  return h >= workplace.shiftStartHour || h <= workplace.shiftEndHour;
}

/**
 * Physical workplace attendance multiplier (real gameplay consequence for E1):
 * Physically arriving at the workplace during shift hours grants +15% pay/perf bonus.
 */
export function computeWorkplaceShiftBonus(
  atWorkplace: boolean,
  inShiftHours: boolean
): { payMultiplier: number; bonusPerf: number; reasonTh: string } {
  if (atWorkplace && inShiftHours) {
    return {
      payMultiplier: 1.15,
      bonusPerf: 5,
      reasonTh: 'เช็กอินหน้างานตรงเวลา (+15% โบนัสกะ)',
    };
  }
  if (atWorkplace) {
    return {
      payMultiplier: 1.05,
      bonusPerf: 2,
      reasonTh: 'เข้ากะนอกเวลาที่สถานที่ทำงานจริง (+5%)',
    };
  }
  return {
    payMultiplier: 1.0,
    bonusPerf: 0,
    reasonTh: 'ทำงานทางไกลผ่านมือถือ (มาตรฐาน)',
  };
}

// =========================================================================
// E2. Social & Dating 3D Partner Representation & Following Logic
// =========================================================================

export interface PartnerAppearanceSpec {
  partnerId: string;
  nameTh: string;
  shirtHex: string;
  pantsHex: string;
  shoesHex: string;
  hairHex: number;
  skinHex: number;
  hangoutX: number;
  hangoutZ: number;
  hangoutLabelTh: string;
}

const PARTNER_STYLES: Record<
  string,
  Omit<PartnerAppearanceSpec, 'partnerId' | 'nameTh'>
> = {
  cand_mint: {
    shirtHex: '#fef3c7',
    pantsHex: '#78350f',
    shoesHex: '#f8fafc',
    hairHex: 0x3b2314,
    skinHex: 0xf1c29b,
    hangoutX: -14.5,
    hangoutZ: 96,
    hangoutLabelTh: 'คาเฟ่อารีย์',
  },
  cand_pim: {
    shirtHex: '#ec4899',
    pantsHex: '#18181b',
    shoesHex: '#f4f4f5',
    hairHex: 0x1c1917,
    skinHex: 0xf5cca8,
    hangoutX: -70,
    hangoutZ: 70,
    hangoutLabelTh: 'ทองหล่อสตรีทแวร์',
  },
  cand_dr_nina: {
    shirtHex: '#e2e8f0',
    pantsHex: '#0f172a',
    shoesHex: '#cbd5e1',
    hairHex: 0x27272a,
    skinHex: 0xf6d4b6,
    hangoutX: 186,
    hangoutZ: -60,
    hangoutLabelTh: 'รพ.บางกอกอินเตอร์',
  },
  cand_khao: {
    shirtHex: '#d4af37',
    pantsHex: '#1e293b',
    shoesHex: '#0f172a',
    hairHex: 0x451a03,
    skinHex: 0xf2c8a2,
    hangoutX: 70,
    hangoutZ: -105,
    hangoutLabelTh: 'วิลล่าหรูริมอ่าว',
  },
  cand_chloe: {
    shirtHex: '#22d3ee',
    pantsHex: '#f8fafc',
    shoesHex: '#ec4899',
    hairHex: 0xd9b382,
    skinHex: 0xebb991,
    hangoutX: 112,
    hangoutZ: 0,
    hangoutLabelTh: 'หาดไมอามี่–พัทยา',
  },
  cand_tan: {
    shirtHex: '#334155',
    pantsHex: '#475569',
    shoesHex: '#1c1917',
    hairHex: 0x18181b,
    skinHex: 0xe6b892,
    hangoutX: -105,
    hangoutZ: -105,
    hangoutLabelTh: 'สวนสาธารณะกลางเมือง',
  },
};

export function resolvePartnerAppearance(partnerId: string): PartnerAppearanceSpec | null {
  const cand = DATING_CANDIDATES.find((c) => c.candidateId === partnerId);
  if (!cand) return null;
  const style = PARTNER_STYLES[partnerId] ?? PARTNER_STYLES.cand_mint;
  return {
    partnerId: cand.candidateId,
    nameTh: cand.nameTh,
    ...style,
  };
}

export interface CompanionStepResult {
  x: number;
  z: number;
  heading: number;
  speed: number;
  clip: 'idle' | 'walk' | 'run' | 'wave';
  teleported: boolean;
}

export function stepPartnerCompanion(
  cx: number,
  cz: number,
  cHeading: number,
  targetX: number,
  targetZ: number,
  dt: number,
  offsetSide = 1.65,
  affection = 50
): CompanionStepResult {
  const desiredX = targetX + offsetSide;
  const desiredZ = targetZ - 0.8;
  const dx = desiredX - cx;
  const dz = desiredZ - cz;
  const dist = Math.hypot(dx, dz);

  // Teleport safety only when widely separated (e.g., exiting fast car / map warp)
  if (dist > 45) {
    return {
      x: desiredX,
      z: desiredZ,
      heading: Math.atan2(targetX - desiredX, targetZ - desiredZ),
      speed: 0,
      clip: 'wave',
      teleported: true,
    };
  }

  if (dist <= 1.25) {
    const lookHeading = Math.atan2(targetX - cx, targetZ - cz);
    return {
      x: cx,
      z: cz,
      heading: lookHeading,
      speed: 0,
      clip: affection >= 70 ? 'wave' : 'idle',
      teleported: false,
    };
  }

  const speed = dist > 6.5 ? 6.6 : dist > 3.2 ? 4.2 : 2.5;
  const step = Math.min(dist - 0.8, speed * dt);
  const nx = cx + (dx / dist) * step;
  const nz = cz + (dz / dist) * step;
  const heading = Math.atan2(dx, dz);
  return {
    x: nx,
    z: nz,
    heading: Number.isFinite(heading) ? heading : cHeading,
    speed,
    clip: speed > 5.0 ? 'run' : 'walk',
    teleported: false,
  };
}

// =========================================================================
// E3. Pets & Companions 3D Specs & Following Logic
// =========================================================================

export interface PetVisualSpec {
  petId: string;
  nameTh: string;
  species: 'cat' | 'dog';
  bodyHex: number;
  accentHex: number;
  collarHex: number;
  scale: number;
  bodyLength: number;
  bodyHeight: number;
  legLength: number;
  earStyle: 'pointed' | 'tall_corgi' | 'shiba';
  speedMax: number;
}

const PET_SPECS: Record<string, Omit<PetVisualSpec, 'petId' | 'nameTh'>> = {
  pet_thai_cat: {
    species: 'cat',
    bodyHex: 0xf59e0b,
    accentHex: 0xfef3c7,
    collarHex: 0xef4444,
    scale: 0.78,
    bodyLength: 0.56,
    bodyHeight: 0.24,
    legLength: 0.2,
    earStyle: 'pointed',
    speedMax: 5.4,
  },
  pet_corgi: {
    species: 'dog',
    bodyHex: 0xd97706,
    accentHex: 0xf8fafc,
    collarHex: 0x0ea5e9,
    scale: 0.92,
    bodyLength: 0.72,
    bodyHeight: 0.28,
    legLength: 0.16,
    earStyle: 'tall_corgi',
    speedMax: 6.2,
  },
  pet_shiba: {
    species: 'dog',
    bodyHex: 0xea580c,
    accentHex: 0xfef9c3,
    collarHex: 0x10b981,
    scale: 1.0,
    bodyLength: 0.74,
    bodyHeight: 0.3,
    legLength: 0.28,
    earStyle: 'shiba',
    speedMax: 6.8,
  },
  pet_bengal: {
    species: 'cat',
    bodyHex: 0xb45309,
    accentHex: 0x292524,
    collarHex: 0xa855f7,
    scale: 0.86,
    bodyLength: 0.62,
    bodyHeight: 0.25,
    legLength: 0.24,
    earStyle: 'pointed',
    speedMax: 6.0,
  },
};

export function resolvePetVisualSpec(petId: string): PetVisualSpec | null {
  const def = PET_CATALOG.find((p) => p.petId === petId);
  if (!def) return null;
  const spec = PET_SPECS[petId] ?? PET_SPECS.pet_thai_cat;
  return {
    petId: def.petId,
    nameTh: def.nameTh,
    ...spec,
  };
}

export function stepPetCompanion(
  px: number,
  pz: number,
  pHeading: number,
  ownerX: number,
  ownerZ: number,
  dt: number,
  slotIndex: number,
  speedMax = 6.2
): CompanionStepResult {
  const angle = slotIndex * 1.1 + Math.PI * 0.8;
  const desiredX = ownerX + Math.cos(angle) * 2.1;
  const desiredZ = ownerZ + Math.sin(angle) * 2.1;
  const dx = desiredX - px;
  const dz = desiredZ - pz;
  const dist = Math.hypot(dx, dz);

  if (dist > 40) {
    return {
      x: desiredX,
      z: desiredZ,
      heading: Math.atan2(ownerX - desiredX, ownerZ - desiredZ),
      speed: 0,
      clip: 'idle',
      teleported: true,
    };
  }

  if (dist <= 1.15) {
    return {
      x: px,
      z: pz,
      heading: Math.atan2(ownerX - px, ownerZ - pz),
      speed: 0,
      clip: 'idle',
      teleported: false,
    };
  }

  const speed = dist > 5.5 ? speedMax : Math.min(speedMax * 0.65, Math.max(1.8, dist * 1.2));
  const step = Math.min(dist - 0.65, speed * dt);
  const heading = Math.atan2(dx, dz);
  return {
    x: px + (dx / dist) * step,
    z: pz + (dz / dist) * step,
    heading: Number.isFinite(heading) ? heading : pHeading,
    speed,
    clip: speed > speedMax * 0.72 ? 'run' : 'walk',
    teleported: false,
  };
}

// =========================================================================
// E5. Economy & World Simulation Connection (No duplicated financial state)
// =========================================================================

export interface OwnedPropertyWorldMarker {
  propertyId: string;
  tier: string;
  x: number;
  z: number;
}

export interface DistrictEconomicPulse {
  netLiquidThb: number;
  ownedPropertyCount: number;
  ownedBusinessCount: number;
  dailyBusinessRevenueThb: number;
  taxPaidThb: number;
  cbdVibrancy: number; // 0.6 .. 1.35 derived from player wealth + economic activity
  propertyMarkers: OwnedPropertyWorldMarker[];
  disclaimerTh: string;
  isSimulated: true;
}

export function computeDistrictEconomicPulse(
  state: Pick<
    GameState,
    'cashThb' | 'bank' | 'realEstates' | 'businessesOwned' | 'playerShops' | 'ledger'
  >
): DistrictEconomicPulse {
  const cash = state.cashThb ?? 0;
  const bankLiquid = (state.bank?.balanceThb ?? 0) + (state.bank?.savingsThb ?? 0);
  const netLiquidThb = Math.round(cash + bankLiquid);

  const ownedEstates = (state.realEstates ?? []).filter((p) => p.owned);
  const propertyMarkers: OwnedPropertyWorldMarker[] = ownedEstates.map((p) => {
    const plot = findHomePlotByPropertyId(p.propertyId);
    return {
      propertyId: p.propertyId,
      tier: p.tier,
      x: plot.x,
      z: plot.z,
    };
  });

  const businesses = state.businessesOwned ?? [];
  const ownedBusinessCount = businesses.length + (state.playerShops?.length ?? 0);
  const dailyBusinessRevenueThb = businesses.reduce((sum, b) => sum + (b.dailyRevenueThb ?? 0), 0);

  const totalWealth = Math.max(0, netLiquidThb + dailyBusinessRevenueThb * 30);
  // Smooth economic vibrancy indicator reflecting city participation without mutating balances
  const cbdVibrancy = Math.max(
    0.6,
    Math.min(
      1.35,
      0.8 +
        Math.log10(1 + totalWealth / 50000) * 0.18 +
        propertyMarkers.length * 0.04 +
        ownedBusinessCount * 0.05
    )
  );

  return {
    netLiquidThb,
    ownedPropertyCount: propertyMarkers.length,
    ownedBusinessCount,
    dailyBusinessRevenueThb,
    taxPaidThb: state.ledger?.totalTaxPaidThb ?? 0,
    cbdVibrancy,
    propertyMarkers,
    disclaimerTh: 'ระบบธนาคาร หุ้น คริปโต และภาษีในเกมเป็นการจำลองเท่านั้น ไม่ใช่บริการทางการเงินจริง',
    isSimulated: true,
  };
}
