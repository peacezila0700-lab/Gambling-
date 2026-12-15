export interface SmartphoneModelDef {
  phoneId: string;
  brand: string;
  nameTh: string;
  tierTh: 'ประหยัด' | 'ระดับกลาง' | 'เรือธง' | 'อัลตร้า' | 'ลักชัวรีสั่งทำ';
  priceThb: number;
  looksBonus: number;
  reputationBonus: number;
  frameBorderClass: string;
  statusBadgeTh: string;
}

const FLAGSHIP_PHONES: SmartphoneModelDef[] = [
  {
    phoneId: 'phone_starter',
    brand: 'Redmi',
    nameTh: 'Redmi 14C (เครื่องเดิมจอแตกนิดๆ)',
    tierTh: 'ประหยัด',
    priceThb: 3490,
    looksBonus: 0,
    reputationBonus: 0,
    frameBorderClass: 'border-white/20',
    statusBadgeTh: '4G · 82%',
  },
  {
    phoneId: 'phone_samsung_a56',
    brand: 'Samsung',
    nameTh: 'Samsung Galaxy A56 5G',
    tierTh: 'ระดับกลาง',
    priceThb: 14900,
    looksBonus: 3,
    reputationBonus: 2,
    frameBorderClass: 'border-sky-400/40',
    statusBadgeTh: '5G · 92%',
  },
  {
    phoneId: 'phone_nothing_3',
    brand: 'Nothing',
    nameTh: 'Nothing Phone (3) Glyph LED',
    tierTh: 'ระดับกลาง',
    priceThb: 24900,
    looksBonus: 7,
    reputationBonus: 5,
    frameBorderClass: 'border-white/50',
    statusBadgeTh: '5G · GLYPH',
  },
  {
    phoneId: 'phone_iphone_16',
    brand: 'Apple',
    nameTh: 'iPhone 16 256GB (Ultramarine)',
    tierTh: 'เรือธง',
    priceThb: 33900,
    looksBonus: 10,
    reputationBonus: 7,
    frameBorderClass: 'border-indigo-400/60',
    statusBadgeTh: '5G · iOS 26',
  },
  {
    phoneId: 'phone_s26_ultra',
    brand: 'Samsung',
    nameTh: 'Samsung Galaxy S26 Ultra Titanium',
    tierTh: 'อัลตร้า',
    priceThb: 48900,
    looksBonus: 14,
    reputationBonus: 10,
    frameBorderClass: 'border-cyan-400/65',
    statusBadgeTh: '5G+ · S-PEN',
  },
  {
    phoneId: 'phone_iphone_17_pm',
    brand: 'Apple',
    nameTh: 'iPhone 17 Pro Max 1TB Desert Titanium',
    tierTh: 'อัลตร้า',
    priceThb: 64900,
    looksBonus: 18,
    reputationBonus: 14,
    frameBorderClass: 'border-amber-300/70',
    statusBadgeTh: '5G+ · PRO',
  },
  {
    phoneId: 'phone_zfold_7',
    brand: 'Samsung',
    nameTh: 'Samsung Galaxy Z Fold 7 Special Edition',
    tierTh: 'อัลตร้า',
    priceThb: 72900,
    looksBonus: 20,
    reputationBonus: 16,
    frameBorderClass: 'border-violet-400/70',
    statusBadgeTh: '5G+ · FOLD',
  },
  {
    phoneId: 'phone_huawei_xt',
    brand: 'Huawei',
    nameTh: 'Huawei Mate XT Ultimate Tri-Fold',
    tierTh: 'อัลตร้า',
    priceThb: 119000,
    looksBonus: 26,
    reputationBonus: 22,
    frameBorderClass: 'border-rose-400/75',
    statusBadgeTh: '5G · TRI-FOLD',
  },
  {
    phoneId: 'phone_vertu_metavertu',
    brand: 'Vertu',
    nameTh: 'METAVERTU II Alligator Leather Web3',
    tierTh: 'ลักชัวรีสั่งทำ',
    priceThb: 285000,
    looksBonus: 32,
    reputationBonus: 28,
    frameBorderClass: 'border-amber-400/85',
    statusBadgeTh: 'VIP · VERTU',
  },
  {
    phoneId: 'phone_caviar_gold',
    brand: 'Caviar',
    nameTh: 'Caviar iPhone 17 Pro Max 24K Solid Gold Diamond',
    tierTh: 'ลักชัวรีสั่งทำ',
    priceThb: 1450000,
    looksBonus: 45,
    reputationBonus: 42,
    frameBorderClass: 'border-yellow-300',
    statusBadgeTh: '24K · ROYAL',
  },
];

const BRAND_LINES: {
  brand: string;
  series: string[];
  basePrice: number;
  step: number;
  tierTh: SmartphoneModelDef['tierTh'];
  border: string;
  badge: string;
}[] = [
  {
    brand: 'Apple',
    series: ['iPhone SE 4', 'iPhone 15', 'iPhone 15 Plus', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max', 'iPhone 17 Air', 'iPhone 17 Pro', 'iPhone 17 Ultra', 'iPhone Fold Concept'],
    basePrice: 17900,
    step: 6200,
    tierTh: 'เรือธง',
    border: 'border-indigo-400/60',
    badge: '5G · iOS',
  },
  {
    brand: 'Samsung',
    series: ['Galaxy A16', 'Galaxy A36', 'Galaxy S24 FE', 'Galaxy S25', 'Galaxy S25+', 'Galaxy S25 Ultra', 'Galaxy Z Flip 6', 'Galaxy Z Flip 7', 'Galaxy Z Fold 6', 'Galaxy S26 Edge'],
    basePrice: 6900,
    step: 5800,
    tierTh: 'เรือธง',
    border: 'border-sky-400/60',
    badge: '5G · GALAXY',
  },
  {
    brand: 'Xiaomi',
    series: ['Redmi Note 14', 'Redmi Note 14 Pro+', 'POCO X7 Pro', 'POCO F7 Ultra', 'Xiaomi 14T Pro', 'Xiaomi 15', 'Xiaomi 15 Pro', 'Xiaomi 15 Ultra Leica', 'Xiaomi MIX Flip', 'Xiaomi MIX Fold 4'],
    basePrice: 6490,
    step: 4900,
    tierTh: 'ระดับกลาง',
    border: 'border-orange-400/55',
    badge: '5G · LEICA',
  },
  {
    brand: 'Google',
    series: ['Pixel 8a', 'Pixel 9', 'Pixel 9 Pro', 'Pixel 9 Pro XL', 'Pixel 9 Pro Fold', 'Pixel 10', 'Pixel 10 Pro', 'Pixel 10 Pro XL', 'Pixel 10 Fold', 'Pixel Tensor Ultra'],
    basePrice: 16900,
    step: 5200,
    tierTh: 'เรือธง',
    border: 'border-emerald-400/55',
    badge: '5G · PIXEL',
  },
  {
    brand: 'OPPO',
    series: ['OPPO A3 Pro', 'OPPO Reno 12', 'OPPO Reno 13 Pro', 'OPPO Find N3 Flip', 'OPPO Find N5 Fold', 'OPPO Find X7', 'OPPO Find X8', 'OPPO Find X8 Pro', 'OPPO Find X8 Ultra', 'OPPO Hasselblad Edition'],
    basePrice: 8990,
    step: 5400,
    tierTh: 'ระดับกลาง',
    border: 'border-teal-400/55',
    badge: '5G · FIND',
  },
  {
    brand: 'vivo',
    series: ['vivo V40', 'vivo V40 Pro', 'vivo V50 ZEISS', 'vivo X100 Pro', 'vivo X200', 'vivo X200 Pro', 'vivo X200 Ultra', 'vivo X Fold 3 Pro', 'vivo iQOO 13', 'vivo iQOO Neo 10'],
    basePrice: 11900,
    step: 4600,
    tierTh: 'ระดับกลาง',
    border: 'border-blue-400/55',
    badge: '5G · ZEISS',
  },
  {
    brand: 'ASUS ROG',
    series: ['Zenfone 11 Ultra', 'Zenfone 12 Compact', 'ROG Phone 8', 'ROG Phone 8 Pro', 'ROG Phone 9', 'ROG Phone 9 Pro', 'ROG Phone 9 Ultimate', 'ROG Phone 9 AeroCool', 'ROG Phone 10 Prototype', 'ROG Diablo Edition'],
    basePrice: 24900,
    step: 4200,
    tierTh: 'อัลตร้า',
    border: 'border-rose-500/70',
    badge: '5G · 165Hz',
  },
  {
    brand: 'Sony',
    series: ['Xperia 10 VI', 'Xperia 5 V', 'Xperia 1 V', 'Xperia 1 VI', 'Xperia 1 VII', 'Xperia PRO-I', 'Xperia PRO-II Cinema', 'Xperia Walkman Edition', 'Xperia Alpha Link', 'Xperia 4K OLED Studio'],
    basePrice: 15900,
    step: 6500,
    tierTh: 'เรือธง',
    border: 'border-slate-300/60',
    badge: '5G · ALPHA',
  },
  {
    brand: 'Luxury Bespoke',
    series: [
      'Porsche Design HONOR Magic RSR',
      'Leica Leitz Phone 3',
      'RedMagic 10 Pro+ Golden Saga',
      'Vertu Signature Touch Sapphire',
      'Vertu Ayxta Carbon Ceramic',
      'Caviar Titanic Stealth Black',
      'Caviar Rolex Daytona iPhone',
      'Caviar Cybertruck Titanium',
      'Falcon Supernova Pink Diamond',
      'Bangkok Royal Emerald Edition',
    ],
    basePrice: 79000,
    step: 85000,
    tierTh: 'ลักชัวรีสั่งทำ',
    border: 'border-amber-400/85',
    badge: 'VIP · BESPOKE',
  },
];

function buildSmartphoneCatalog(): SmartphoneModelDef[] {
  const list: SmartphoneModelDef[] = [...FLAGSHIP_PHONES];
  let seq = 1;
  for (const group of BRAND_LINES) {
    for (let i = 0; i < group.series.length; i++) {
      if (list.length >= 100) break;
      const priceThb = Math.round((group.basePrice + i * group.step) / 100) * 100;
      const tierTh: SmartphoneModelDef['tierTh'] =
        priceThb >= 150000
          ? 'ลักชัวรีสั่งทำ'
          : priceThb >= 48000
            ? 'อัลตร้า'
            : priceThb >= 26000
              ? 'เรือธง'
              : priceThb >= 11000
                ? 'ระดับกลาง'
                : 'ประหยัด';
      const looksBonus = Math.min(42, Math.max(2, Math.round(Math.log10(priceThb / 1000) * 12)));
      const reputationBonus = Math.min(38, Math.max(1, Math.round(looksBonus * 0.85)));
      list.push({
        phoneId: `phone_cat_${seq++}`,
        brand: group.brand,
        nameTh: `${group.brand} ${group.series[i]}`,
        tierTh,
        priceThb,
        looksBonus,
        reputationBonus,
        frameBorderClass: group.border,
        statusBadgeTh: group.badge,
      });
    }
  }
  return list.slice(0, 100);
}

export const PHONE_CATALOG: readonly SmartphoneModelDef[] = buildSmartphoneCatalog();

export function getPhoneById(phoneId: string): SmartphoneModelDef {
  return PHONE_CATALOG.find((p) => p.phoneId === phoneId) ?? PHONE_CATALOG[0];
}
