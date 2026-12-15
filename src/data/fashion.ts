export interface OutfitDef {
  outfitId: string;
  brandTh: string;
  nameTh: string;
  styleTag: 'tee' | 'hoodie' | 'streetwear' | 'suit' | 'sport' | 'beach';
  accessory: 'none' | 'cap' | 'beanie' | 'sunglasses' | 'chain';
  priceThb: number;
  looksBonus: number;
  shirtHex: string;
  pantsHex: string;
  shoeHex: string;
  printKey: string;
  isPreOrder: boolean;
  deliveryDays: number; // 1 = พร้อมส่ง (Ready-to-Ship), 3..5 = พรีออเดอร์ของแท้จาก ตปท.
}

export interface WatchDef {
  watchId: string;
  brand: string;
  nameTh: string;
  priceThb: number;
  looksBonus: number;
  dialHex: string;
}

const FLAGSHIP_OUTFITS: OutfitDef[] = [
  {
    outfitId: 'casual_tee',
    brandTh: 'UNIQLO U',
    nameTh: 'เสื้อยืด Oversized สบายๆ',
    styleTag: 'tee',
    accessory: 'none',
    priceThb: 0,
    looksBonus: 0,
    shirtHex: '#e2e8f0',
    pantsHex: '#1e3a5f',
    shoeHex: '#f8fafc',
    printKey: 'default',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'bkk_market',
    brandTh: 'JJ STREET',
    nameTh: 'เสื้อเชิ้ตฮาวายตลาดนัดจตุจักร',
    styleTag: 'beach',
    accessory: 'sunglasses',
    priceThb: 390,
    looksBonus: 4,
    shirtHex: '#06b6d4',
    pantsHex: '#d6d3d1',
    shoeHex: '#78350f',
    printKey: 'default',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'essentials_fog',
    brandTh: 'ESSENTIALS FEAR OF GOD',
    nameTh: 'Essentials FW25 Hoodie + Cargo Set',
    styleTag: 'hoodie',
    accessory: 'none',
    priceThb: 4900,
    looksBonus: 14,
    shirtHex: '#d6d3d1',
    pantsHex: '#27272a',
    shoeHex: '#f8fafc',
    printKey: 'essentials',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'stussy_8ball',
    brandTh: 'STÜSSY',
    nameTh: 'Stüssy 8-Ball World Tour Hoodie',
    styleTag: 'hoodie',
    accessory: 'cap',
    priceThb: 7500,
    looksBonus: 18,
    shirtHex: '#18181b',
    pantsHex: '#3f3f46',
    shoeHex: '#e4e4e7',
    printKey: 'stussy',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'travis_scott_jack',
    brandTh: 'TRAVIS SCOTT × CACTUS JACK',
    nameTh: 'Travis Scott Cactus Jack × Barça Jersey + Jordan 1 Low',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    priceThb: 28900,
    looksBonus: 34,
    shirtHex: '#7c2d12',
    pantsHex: '#1c1917',
    shoeHex: '#f59e0b',
    printKey: 'travis_scott',
    isPreOrder: true,
    deliveryDays: 4,
  },
  {
    outfitId: 'supreme_box',
    brandTh: 'SUPREME NY',
    nameTh: 'Supreme Box Logo Heavyweight Hoodie',
    styleTag: 'hoodie',
    accessory: 'beanie',
    priceThb: 16500,
    looksBonus: 24,
    shirtHex: '#dc2626',
    pantsHex: '#1f2937',
    shoeHex: '#ffffff',
    printKey: 'supreme',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'bape_shark',
    brandTh: 'A BATHING APE',
    nameTh: 'BAPE ABC Camo Shark Full Zip Hoodie',
    styleTag: 'streetwear',
    accessory: 'cap',
    priceThb: 21900,
    looksBonus: 28,
    shirtHex: '#15803d',
    pantsHex: '#111827',
    shoeHex: '#facc15',
    printKey: 'bape',
    isPreOrder: true,
    deliveryDays: 3,
  },
  {
    outfitId: 'offwhite_arrow',
    brandTh: 'OFF-WHITE',
    nameTh: 'Off-White Diag Arrow Hoodie + Dunk Low',
    styleTag: 'hoodie',
    accessory: 'sunglasses',
    priceThb: 24500,
    looksBonus: 30,
    shirtHex: '#09090b',
    pantsHex: '#27272a',
    shoeHex: '#fb923c',
    printKey: 'off_white',
    isPreOrder: false,
    deliveryDays: 1,
  },
  {
    outfitId: 'chrome_hearts_cross',
    brandTh: 'CHROME HEARTS',
    nameTh: 'Chrome Hearts Cemetery Cross Hoodie + Silver Chain',
    styleTag: 'streetwear',
    accessory: 'chain',
    priceThb: 48500,
    looksBonus: 42,
    shirtHex: '#0a0a0a',
    pantsHex: '#1c1917',
    shoeHex: '#d4d4d8',
    printKey: 'chrome_hearts',
    isPreOrder: true,
    deliveryDays: 5,
  },
  {
    outfitId: 'balenciaga_cargo',
    brandTh: 'BALENCIAGA',
    nameTh: 'Balenciaga Oversized Track Set + 3XL Sneaker',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    priceThb: 68000,
    looksBonus: 46,
    shirtHex: '#1e1b4b',
    pantsHex: '#0f172a',
    shoeHex: '#e2e8f0',
    printKey: 'balenciaga',
    isPreOrder: true,
    deliveryDays: 4,
  },
  {
    outfitId: 'goyard_saint_louis',
    brandTh: 'GOYARD PARIS',
    nameTh: 'Goyard Chevron Resort Set + Saint Louis Tote',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    priceThb: 92000,
    looksBonus: 50,
    shirtHex: '#064e3b',
    pantsHex: '#18181b',
    shoeHex: '#f8fafc',
    printKey: 'goyard',
    isPreOrder: true,
    deliveryDays: 5,
  },
  {
    outfitId: 'gucci_mono',
    brandTh: 'GUCCI MILANO',
    nameTh: 'แจ็กเก็ต Gucci Web Stripe Jacquard',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    priceThb: 79000,
    looksBonus: 48,
    shirtHex: '#14532d',
    pantsHex: '#1c1917',
    shoeHex: '#b45309',
    printKey: 'gucci',
    isPreOrder: true,
    deliveryDays: 4,
  },
  {
    outfitId: 'lv_monogram_denim',
    brandTh: 'LOUIS VUITTON',
    nameTh: 'LV Monogram Denim Jacket + LV Trainer',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    priceThb: 145000,
    looksBonus: 58,
    shirtHex: '#1d4ed8',
    pantsHex: '#1e293b',
    shoeHex: '#f8fafc',
    printKey: 'lv',
    isPreOrder: true,
    deliveryDays: 5,
  },
  {
    outfitId: 'burberry_check',
    brandTh: 'BURBERRY',
    nameTh: 'Burberry Vintage Nova Check Coat',
    styleTag: 'suit',
    accessory: 'none',
    priceThb: 98000,
    looksBonus: 52,
    shirtHex: '#a16207',
    pantsHex: '#292524',
    shoeHex: '#451a03',
    printKey: 'burberry',
    isPreOrder: true,
    deliveryDays: 4,
  },
  {
    outfitId: 'versace_medusa',
    brandTh: 'VERSACE',
    nameTh: 'Versace Barocco Gold Silk Resort',
    styleTag: 'beach',
    accessory: 'chain',
    priceThb: 112000,
    looksBonus: 55,
    shirtHex: '#ca8a04',
    pantsHex: '#171717',
    shoeHex: '#fde047',
    printKey: 'versace',
    isPreOrder: true,
    deliveryDays: 4,
  },
  {
    outfitId: 'tomford_tux',
    brandTh: 'TOM FORD',
    nameTh: 'ชุดสูททักซิโดสั่งตัดอิตาลี (Bespoke)',
    styleTag: 'suit',
    accessory: 'none',
    priceThb: 220000,
    looksBonus: 66,
    shirtHex: '#090d16',
    pantsHex: '#090d16',
    shoeHex: '#18181b',
    printKey: 'default',
    isPreOrder: true,
    deliveryDays: 5,
  },
];

const EXTRA_BRANDS = [
  { brand: 'NIKE × TRAVIS SCOTT', print: 'travis_scott' },
  { brand: 'CHROME HEARTS LA', print: 'chrome_hearts' },
  { brand: 'STÜSSY TOKYO', print: 'stussy' },
  { brand: 'BALENCIAGA PARIS', print: 'balenciaga' },
  { brand: 'BAPE HARAJUKU', print: 'bape' },
  { brand: 'SUPREME LONDON', print: 'supreme' },
  { brand: 'OFF-WHITE MILAN', print: 'off_white' },
  { brand: 'ESSENTIALS FOG', print: 'essentials' },
  { brand: 'CARHARTT WIP', print: 'default' },
  { brand: 'HUMAN MADE', print: 'stussy' },
  { brand: 'GENTLE MONSTER', print: 'balenciaga' },
  { brand: 'AMIRI LA', print: 'chrome_hearts' },
  { brand: 'RICK OWENS', print: 'balenciaga' },
  { brand: 'STONE ISLAND', print: 'off_white' },
  { brand: 'DIOR PARIS', print: 'lv' },
  { brand: 'CELINE', print: 'goyard' },
  { brand: 'HERMÈS PARIS', print: 'versace' },
  { brand: 'KITH NYC', print: 'supreme' },
  { brand: 'VETEMENTS', print: 'balenciaga' },
  { brand: 'MAISON MARGIELA', print: 'essentials' },
];

const SHIRT_SWATCHES = ['#0f172a', '#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', '#ec4899', '#e2e8f0', '#475569', '#14b8a6'];
const PANTS_SWATCHES = ['#111827', '#1e293b', '#334155', '#3f3f46', '#1e3a5f', '#44403c', '#292524'];
const SHOE_SWATCHES = ['#ffffff', '#0f172a', '#ef4444', '#f59e0b', '#38bdf8', '#cbd5e1'];
const STYLES: OutfitDef['styleTag'][] = ['tee', 'hoodie', 'streetwear', 'suit', 'sport', 'beach'];
const ACCESSORIES: OutfitDef['accessory'][] = ['none', 'cap', 'beanie', 'sunglasses', 'chain'];

function buildFashionCatalog(): OutfitDef[] {
  const list: OutfitDef[] = [...FLAGSHIP_OUTFITS];
  for (let i = 0; i < 40; i++) {
    const entry = EXTRA_BRANDS[i % EXTRA_BRANDS.length];
    const edition = Math.floor(i / EXTRA_BRANDS.length) + 1;
    const style = STYLES[i % STYLES.length];
    const tierMult = (i % 6) + 1;
    const price = 3200 * tierMult + (i % 4) * 5200;
    const isPreOrder = price >= 18000;
    list.push({
      outfitId: `brand_outfit_${i + 1}`,
      brandTh: entry.brand,
      nameTh: `${entry.brand} Drop #${edition} ${style === 'hoodie' ? 'ฮู้ดดี้แท้ SASOM' : style === 'suit' ? 'แจ็กเก็ตไฮเอนด์' : style === 'beach' ? 'รีสอร์ตลิมิเต็ด' : 'สตรีทแวร์แท้'}`,
      styleTag: style,
      accessory: ACCESSORIES[(i * 3) % ACCESSORIES.length],
      priceThb: price,
      looksBonus: 8 + tierMult * 6,
      shirtHex: SHIRT_SWATCHES[(i * 3) % SHIRT_SWATCHES.length],
      pantsHex: PANTS_SWATCHES[(i * 5) % PANTS_SWATCHES.length],
      shoeHex: SHOE_SWATCHES[(i * 7) % SHOE_SWATCHES.length],
      printKey: entry.print,
      isPreOrder,
      deliveryDays: isPreOrder ? 3 + (i % 3) : 1,
    });
  }
  return list;
}

export const OUTFIT_CATALOG: readonly OutfitDef[] = buildFashionCatalog();

const WATCH_BRANDS: Array<{ brand: string; model: string; price: number; looks: number; dial: string }> = [
  { brand: 'Casio', model: 'G-Shock DW-5600', price: 3200, looks: 3, dial: '#111827' },
  { brand: 'Seiko', model: 'Prospex Turtle', price: 16500, looks: 7, dial: '#0f766e' },
  { brand: 'Tissot', model: 'PRX Powermatic 80', price: 24500, looks: 10, dial: '#1d4ed8' },
  { brand: 'Tag Heuer', model: 'Carrera Chronograph', price: 165000, looks: 18, dial: '#18181b' },
  { brand: 'Omega', model: 'Speedmaster Moonwatch', price: 245000, looks: 24, dial: '#09090b' },
  { brand: 'Cartier', model: 'Santos Large Steel', price: 275000, looks: 26, dial: '#f8fafc' },
  { brand: 'Rolex', model: 'Submariner Date', price: 465000, looks: 34, dial: '#064e3b' },
  { brand: 'Rolex', model: 'Cosmograph Daytona Panda', price: 1050000, looks: 44, dial: '#f1f5f9' },
  { brand: 'Audemars Piguet', model: 'Royal Oak 15500ST', price: 1680000, looks: 52, dial: '#1e3a8a' },
  { brand: 'Patek Philippe', model: 'Nautilus 5711/1A', price: 4250000, looks: 65, dial: '#0f172a' },
  { brand: 'Richard Mille', model: 'RM 11-03 Titanium', price: 12500000, looks: 80, dial: '#dc2626' },
];

function buildWatchCatalog(): WatchDef[] {
  const list: WatchDef[] = [];
  for (let i = 0; i < 55; i++) {
    const base = WATCH_BRANDS[i % WATCH_BRANDS.length];
    const variant = Math.floor(i / WATCH_BRANDS.length);
    const suffix = variant === 0 ? '' : [' Gold Edition', ' Rose Dial', ' Ceramic', ' Iced-Out', ' Carbon'][variant % 5];
    list.push({
      watchId: `watch_${i + 1}`,
      brand: base.brand,
      nameTh: `${base.brand} ${base.model}${suffix}`,
      priceThb: Math.floor(base.price * (1 + variant * 0.25)),
      looksBonus: Math.min(95, base.looks + variant * 4),
      dialHex: base.dial,
    });
  }
  return list;
}

export const WATCH_CATALOG: readonly WatchDef[] = buildWatchCatalog();
