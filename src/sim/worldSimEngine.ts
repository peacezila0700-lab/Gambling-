import { secureRandom } from '../game/rng';
import {
  ActiveGigMission,
  HousingTier,
  InventoryItem,
  LifeOrigin,
  LifeSimState,
  OutfitAccessory,
  OutfitState,
  OutfitStyleTag,
  VehicleItem,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// ==================== 1. OUTFITS & HEAT RESET ====================

export interface OutfitCatalogDef {
  id: string;
  nameTh: string;
  brandTh: string;
  descTh: string;
  styleTag: OutfitStyleTag;
  accessory: OutfitAccessory;
  shirtHex: string;
  secondaryHex: string;
  pantsHex: string;
  shoeHex: string;
  hairHex: string;
  skinHex: string;
  price: number;
  looksBonus: number;
}

export const OUTFIT_CATALOG: readonly OutfitCatalogDef[] = [
  {
    id: 'casual_tee',
    nameTh: 'เสื้อยืด Uniqlo Oversized & ยีนส์',
    brandTh: 'UNIQLO U',
    descTh: 'เสื้อยืดทรงหลวมสไตล์มินิมอล ใส่สบายเดินชิลได้ทั้งเมือง',
    styleTag: 'tee',
    accessory: 'none',
    shirtHex: '#e2e8f0',
    secondaryHex: '#0f172a',
    pantsHex: '#1e3a5f',
    shoeHex: '#f8fafc',
    hairHex: '#1c1917',
    skinHex: '#e6b89c',
    price: 0,
    looksBonus: 0,
  },
  {
    id: 'street_hoodie',
    nameTh: 'ฮู้ดดี้ H&M Heavyweight & คาร์โก้',
    brandTh: 'H&M Divided',
    descTh: 'สเวตเตอร์มีฮู้ดหนานุ่ม + กางเกงคาร์โก้หลายกระเป๋า ลด Heat ตำรวจได้ดี',
    styleTag: 'hoodie',
    accessory: 'beanie',
    shirtHex: '#0f766e',
    secondaryHex: '#f8fafc',
    pantsHex: '#1f2937',
    shoeHex: '#e2e8f0',
    hairHex: '#27272a',
    skinHex: '#e6b89c',
    price: 220,
    looksBonus: 7,
  },
  {
    id: 'hype_varsity',
    nameTh: 'สตรีทแวร์ Varsity + หมวกแก๊ป & โซ่ทอง',
    brandTh: 'STREET DROP',
    descTh: 'แจ็กเก็ตบอมเบอร์ทูโทน พร้อมหมวกแก๊ปและสร้อยโซ่คิวบันสายฮิปฮอป GTA',
    styleTag: 'streetwear',
    accessory: 'cap_chain',
    shirtHex: '#7c3aed',
    secondaryHex: '#f8fafc',
    pantsHex: '#111827',
    shoeHex: '#f43f5e',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 490,
    looksBonus: 11,
  },
  {
    id: 'sport_tracksuit',
    nameTh: 'แทร็กสูท Sport Luxe แถบข้างซิ่ง',
    brandTh: 'ADIDAS / NIKE',
    descTh: 'ชุดวอร์มสตรีทสายสปอร์ตแถบข้าง + สนีกเกอร์สีสด วิ่งไวดูคล่องตัว',
    styleTag: 'tracksuit',
    accessory: 'sunglasses',
    shirtHex: '#0284c7',
    secondaryHex: '#f8fafc',
    pantsHex: '#0c4a6e',
    shoeHex: '#38bdf8',
    hairHex: '#1c1917',
    skinHex: '#e6b89c',
    price: 580,
    looksBonus: 12,
  },
  {
    id: 'office_blazer',
    nameTh: 'เบลเซอร์ Zara Slim-Fit & เนกไท',
    brandTh: 'ZARA MAN',
    descTh: 'เบลเซอร์ทรงสลิมปกแหลม + เชิ้ตขาว + เนกไท เหมาะกับสายเทรด Wall St.',
    styleTag: 'blazer',
    accessory: 'none',
    shirtHex: '#1e3a8a',
    secondaryHex: '#f8fafc',
    pantsHex: '#0f172a',
    shoeHex: '#1c1917',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 750,
    looksBonus: 14,
  },
  {
    id: 'racer_jacket',
    nameTh: 'แจ็กเก็ตหนังไบเกอร์ & แว่น Aviator',
    brandTh: 'ROCKSTAR MOTO',
    descTh: 'แจ็กเก็ตหนังปกซิปสีแดง-ดำพร้อมแว่นกันแดดนักซิ่ง สไตล์ GTA ตัวจริง',
    styleTag: 'leather',
    accessory: 'sunglasses',
    shirtHex: '#b91c1c',
    secondaryHex: '#18181b',
    pantsHex: '#09090b',
    shoeHex: '#27272a',
    hairHex: '#292524',
    skinHex: '#e6b89c',
    price: 1250,
    looksBonus: 18,
  },
  {
    id: 'hm_street_cargo',
    nameTh: 'H&M Studio Street Hoodie ดำ-ครีม + หมวก',
    brandTh: 'H&M STUDIO',
    descTh: 'คอลเลกชันสตรีทพรีเมียม โทนดำ-ครีม พร้อมหมวกแก๊ปและโซ่เงิน',
    styleTag: 'hoodie',
    accessory: 'cap_chain',
    shirtHex: '#18181b',
    secondaryHex: '#fde68a',
    pantsHex: '#3f3f46',
    shoeHex: '#fafafa',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 1800,
    looksBonus: 21,
  },
  {
    id: 'italian_suit',
    nameTh: 'สูทอิตาเลียนสั่งตัดสีงาช้าง + แว่นหรู',
    brandTh: 'MILANO TAILOR',
    descTh: 'สูทสั่งตัดหรูหราระดับนักธุรกิจและทายาทเศรษฐี พร้อมแว่นและเชิ้ตเนี๊ยบ',
    styleTag: 'blazer',
    accessory: 'glasses_chain',
    shirtHex: '#e2e8f0',
    secondaryHex: '#0f172a',
    pantsHex: '#1e293b',
    shoeHex: '#292524',
    hairHex: '#171717',
    skinHex: '#e6b89c',
    price: 3800,
    looksBonus: 26,
  },
  {
    id: 'vip_gold_tux',
    nameTh: 'ทักซิโด้ไฮโรลเลอร์ขลิบทอง VIP + โซ่ทอง',
    brandTh: 'ROYAL VIP',
    descTh: 'ทักซิโด้ระดับตำนานสายไฮโรลเลอร์ ปกซาตินทอง แว่นดำ และโซ่ทองคำ',
    styleTag: 'tux',
    accessory: 'glasses_chain',
    shirtHex: '#111827',
    secondaryHex: '#eab308',
    pantsHex: '#09090b',
    shoeHex: '#18181b',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 9500,
    looksBonus: 36,
  },
  {
    id: 'gucci_monogram',
    nameTh: 'เสื้อแจ็กเก็ต Gucci Monogram Jacquard + แว่น',
    brandTh: 'GUCCI MILANO',
    descTh: 'แจ็กเก็ตลายโมโนแกรมสุดหรูระดับไฮเอนด์ ลุคเศรษฐีสายแฟชั่น',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    shirtHex: '#14532d',
    secondaryHex: '#ca8a04',
    pantsHex: '#1c1917',
    shoeHex: '#292524',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 14500,
    looksBonus: 42,
  },
  {
    id: 'lv_damier',
    nameTh: 'หลุยส์ วิตตอง Damier Windbreaker + โซ่ทอง',
    brandTh: 'LOUIS VUITTON',
    descTh: 'วินด์บริดจ์ลายตาราง Damier สีดำ-เทา พรีเมียมขั้นสุด',
    styleTag: 'streetwear',
    accessory: 'cap_chain',
    shirtHex: '#18181b',
    secondaryHex: '#d4af37',
    pantsHex: '#27272a',
    shoeHex: '#fafafa',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 18500,
    looksBonus: 46,
  },
  {
    id: 'prada_re_nylon',
    nameTh: 'เสื้อโค้ท Prada Re-Nylon Minimalist',
    brandTh: 'PRADA MILANO',
    descTh: 'เสื้อโค้ทไนลอนรีไซเคิลดีไซน์มินิมอลโลโก้สามเหลี่ยมอันเป็นเอกลักษณ์',
    styleTag: 'blazer',
    accessory: 'none',
    shirtHex: '#09090b',
    secondaryHex: '#52525b',
    pantsHex: '#18181b',
    shoeHex: '#09090b',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 16000,
    looksBonus: 40,
  },
  {
    id: 'balenciaga_runner',
    nameTh: 'บาเลนเซียก้า Oversized Hoodie & Cargo',
    brandTh: 'BALENCIAGA',
    descTh: 'ฮู้ดดี้ทรงโอเวอร์ไซส์ฟิตสุดเท่ห์ กางเกงคาร์โก้ขากองสไตล์รัน웨ย',
    styleTag: 'hoodie',
    accessory: 'beanie',
    shirtHex: '#71717a',
    secondaryHex: '#f43f5e',
    pantsHex: '#09090b',
    shoeHex: '#27272a',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 13500,
    looksBonus: 39,
  },
  {
    id: 'supreme_box_logo',
    nameTh: 'Supreme Box Logo Hoodie & Beanie',
    brandTh: 'SUPREME NY',
    descTh: 'สตรีทแวร์ระดับไอคอนิก โลโก้กล่องแดงพรีเมียม',
    styleTag: 'hoodie',
    accessory: 'beanie',
    shirtHex: '#dc2626',
    secondaryHex: '#f8fafc',
    pantsHex: '#1f2937',
    shoeHex: '#f8fafc',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 8800,
    looksBonus: 34,
  },
  {
    id: 'off_white_arrows',
    nameTh: 'Off-White Arrows Varsity Jacket',
    brandTh: 'OFF-WHITE',
    descTh: 'แจ็กเก็ตวาร์ซิตี้ลายลูกศรไขว้สตรีทแวร์ลักชัวรี',
    styleTag: 'streetwear',
    accessory: 'cap_chain',
    shirtHex: '#0f172a',
    secondaryHex: '#facc15',
    pantsHex: '#1e293b',
    shoeHex: '#0f172a',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 15200,
    looksBonus: 43,
  },
  {
    id: 'dior_oblique',
    nameTh: 'Dior Oblique Silk Shirt & Trousers',
    brandTh: 'DIOR MEN',
    descTh: 'เสื้อเชิ้ตผ้าไหมลายโมโนแกรม Dior Oblique หรูหราไฮคลาส',
    styleTag: 'blazer',
    accessory: 'glasses_chain',
    shirtHex: '#334155',
    secondaryHex: '#94a3b8',
    pantsHex: '#1e293b',
    shoeHex: '#0f172a',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 21000,
    looksBonus: 48,
  },
  {
    id: 'cologne_hermes',
    nameTh: 'Hermes Cashmere Turtleneck & Coat',
    brandTh: 'HERMES PARIS',
    descTh: 'เสื้อคอเต่าผ้าแคชเมียร์แคชชวลหรู สไตล์เศรษฐีผู้ดี',
    styleTag: 'blazer',
    accessory: 'none',
    shirtHex: '#78350f',
    secondaryHex: '#fef3c7',
    pantsHex: '#451a03',
    shoeHex: '#292524',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 26000,
    looksBonus: 52,
  },
  {
    id: 'burberry_trench',
    nameTh: 'Burberry Heritage Trench Coat & Scarf',
    brandTh: 'BURBERRY LONDON',
    descTh: 'เสื้อเทรนช์โค้ทลายตารางคลาสสิกอังกฤษ พร้อมผ้าพันคอแคชเมียร์',
    styleTag: 'blazer',
    accessory: 'none',
    shirtHex: '#b45309',
    secondaryHex: '#fef3c7',
    pantsHex: '#1c1917',
    shoeHex: '#18181b',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 19500,
    looksBonus: 45,
  },
  {
    id: 'versace_baroque',
    nameTh: 'Versace Baroque Silk Shirt & Gold Chain',
    brandTh: 'VERSACE MILANO',
    descTh: 'เสื้อเชิ้ตผ้าไหมลายพิมพ์บาโรกทองอร่าม สไตล์ไอคอนความหรูหรา',
    styleTag: 'streetwear',
    accessory: 'glasses_chain',
    shirtHex: '#ca8a04',
    secondaryHex: '#18181b',
    pantsHex: '#09090b',
    shoeHex: '#18181b',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 22500,
    looksBonus: 49,
  },
  {
    id: 'valentino_rockstud',
    nameTh: 'Valentino Rockstud Bomber & Denim',
    brandTh: 'VALENTINO',
    descTh: 'บอมเบอร์แจ็กเก็ตดีเทลหมุดร็อคสตูดพรีเมียม สตรีทลักชัวรี',
    styleTag: 'streetwear',
    accessory: 'sunglasses',
    shirtHex: '#991b1b',
    secondaryHex: '#f8fafc',
    pantsHex: '#1e293b',
    shoeHex: '#0f172a',
    hairHex: '#18181b',
    skinHex: '#e6b89c',
    price: 17800,
    looksBonus: 44,
  },
];

export function createInitialOutfit(origin: LifeOrigin): OutfitState {
  const def =
    origin === 'rich'
      ? OUTFIT_CATALOG[4]
      : origin === 'middle'
      ? OUTFIT_CATALOG[1]
      : OUTFIT_CATALOG[0];
  return {
    id: def.id,
    nameTh: def.nameTh,
    brandTh: def.brandTh,
    styleTag: def.styleTag,
    accessory: def.accessory,
    shirtHex: def.shirtHex,
    secondaryHex: def.secondaryHex,
    pantsHex: def.pantsHex,
    shoeHex: def.shoeHex,
    hairHex: def.hairHex,
    skinHex: def.skinHex,
    looksBonus: def.looksBonus,
    ownedOutfitIds: origin === 'rich' ? ['casual_tee', 'street_hoodie', 'office_blazer'] : [def.id],
  };
}

export function buyOrEquipOutfit(
  state: LifeSimState,
  outfitId: string
): { state: LifeSimState; message: string } {
  const def = OUTFIT_CATALOG.find((o) => o.id === outfitId);
  if (!def) return { state, message: 'ไม่พบชุดนี้' };

  const owned = state.outfit.ownedOutfitIds.includes(def.id);
  if (!owned && state.cash < def.price) {
    return { state, message: `เงินสดไม่พอซื้อชุดนี้ (ต้องการ $${def.price.toLocaleString('en-US')})` };
  }

  const prevHeat = state.crime.heatLevel ?? 0;
  const newHeat = Math.max(0, prevHeat - 45);
  const newOwned = owned ? state.outfit.ownedOutfitIds : [...state.outfit.ownedOutfitIds, def.id];

  return {
    state: {
      ...state,
      cash: owned ? state.cash : state.cash - def.price,
      outfit: {
        id: def.id,
        nameTh: def.nameTh,
        brandTh: def.brandTh,
        styleTag: def.styleTag,
        accessory: def.accessory,
        shirtHex: def.shirtHex,
        secondaryHex: def.secondaryHex,
        pantsHex: def.pantsHex,
        shoeHex: def.shoeHex,
        hairHex: def.hairHex,
        skinHex: def.skinHex,
        looksBonus: def.looksBonus,
        ownedOutfitIds: newOwned,
      },
      crime: {
        ...state.crime,
        heatLevel: newHeat,
      },
      stats: {
        ...state.stats,
        looks: clamp(state.stats.looks + (owned ? 2 : Math.round(def.looksBonus * 0.45)), 0, 100),
      },
    },
    message:
      prevHeat > 0
        ? `เปลี่ยนชุดเป็น "${def.nameTh}" แล้ว! ตำรวจจำรูปพรรณไม่ได้ (ลดค่า Heat เหลือ ${newHeat}%)`
        : `สวมชุด "${def.nameTh}" เรียบร้อยแล้ว!`,
  };
}

// ==================== 2. PHYSICAL DINING & 24H MART INVENTORY ====================

export interface DinerDishDef {
  id: string;
  nameTh: string;
  descTh: string;
  cost: number;
  visualType: 'rice' | 'ramen' | 'steak' | 'omakase' | 'coffee';
  hungerRestore: number;
  energyRestore: number;
  happinessDelta: number;
  stressDelta: number;
  tiltDelta: number;
}

export const DINER_MENU: readonly DinerDishDef[] = [
  {
    id: 'dish_kaprao',
    nameTh: 'ข้าวกะเพราเนื้อไข่ดาวกรอบ',
    descTh: 'เมนูจานด่วนยอดฮิต อิ่มอร่อยราคาประหยัด',
    cost: 12,
    visualType: 'rice',
    hungerRestore: 45,
    energyRestore: 14,
    happinessDelta: 6,
    stressDelta: -5,
    tiltDelta: -4,
  },
  {
    id: 'dish_coffee_set',
    nameTh: 'คาปูชิโน่เย็น & ครัวซองต์เนยสด',
    descTh: 'เติมคาเฟอีนพร้อมลุยงานหรือขับรถส่งของ',
    cost: 18,
    visualType: 'coffee',
    hungerRestore: 28,
    energyRestore: 30,
    happinessDelta: 8,
    stressDelta: -6,
    tiltDelta: -5,
  },
  {
    id: 'dish_ramen',
    nameTh: 'ราเมนซุปกระดูกหมูเข้มข้น & ชาชู',
    descTh: 'ซดน้ำซุปร้อนๆ คลายความเหนื่อยล้าได้ดีเยี่ยม',
    cost: 34,
    visualType: 'ramen',
    hungerRestore: 68,
    energyRestore: 20,
    happinessDelta: 12,
    stressDelta: -12,
    tiltDelta: -10,
  },
  {
    id: 'dish_steak',
    nameTh: 'สเต็กเนื้อดรายเอจริบอาย & ไวน์แดง',
    descTh: 'มื้อค่ำสุดหรู เพิ่มพลังงานและความสุขสูงมาก',
    cost: 145,
    visualType: 'steak',
    hungerRestore: 88,
    energyRestore: 26,
    happinessDelta: 20,
    stressDelta: -18,
    tiltDelta: -22,
  },
  {
    id: 'dish_omakase',
    nameTh: 'โอมากาเสะเชฟเทเบิล 18 คอร์ส',
    descTh: 'สุดยอดมื้ออาหารระดับมิชลิน ล้างอาการหัวร้อน Tilt ทันที',
    cost: 680,
    visualType: 'omakase',
    hungerRestore: 100,
    energyRestore: 32,
    happinessDelta: 30,
    stressDelta: -28,
    tiltDelta: -40,
  },
];

export interface MartItemDef {
  itemId: string;
  nameTh: string;
  descTh: string;
  kind: InventoryItem['kind'];
  price: number;
  hungerRestore: number;
  energyRestore: number;
  stressDelta: number;
  tiltDelta: number;
}

export const MART_ITEMS: readonly MartItemDef[] = [
  {
    itemId: 'mart_onigiri',
    nameTh: 'ข้าวปั้นแซลมอนย่างซีอิ๊ว',
    descTh: 'พกติดกระเป๋า กินแก้หิวกลางถนนได้ทันที',
    kind: 'food',
    price: 7,
    hungerRestore: 28,
    energyRestore: 8,
    stressDelta: -2,
    tiltDelta: 0,
  },
  {
    itemId: 'mart_bento',
    nameTh: 'ข้าวกล่องเบนโตะหมูทอดทงคัตสึ',
    descTh: 'อิ่มท้องพกพาง่าย ราคาคุ้มค่า',
    kind: 'food',
    price: 14,
    hungerRestore: 52,
    energyRestore: 14,
    stressDelta: -4,
    tiltDelta: -3,
  },
  {
    itemId: 'mart_espresso',
    nameTh: 'กาแฟดำเอสเปรสโซ่กระป๋อง',
    descTh: 'ดีดตาสว่าง เติมพลังงาน +28% ทันที',
    kind: 'coffee',
    price: 9,
    hungerRestore: 6,
    energyRestore: 28,
    stressDelta: 2,
    tiltDelta: 0,
  },
  {
    itemId: 'mart_energy',
    nameTh: 'เครื่องดื่มชูกำลังสูตรซิ่ง',
    descTh: 'เติมพลังงานพุ่ง +40% สำหรับวิ่งและขับรถยาวๆ',
    kind: 'drink',
    price: 15,
    hungerRestore: 4,
    energyRestore: 40,
    stressDelta: 4,
    tiltDelta: 0,
  },
  {
    itemId: 'mart_matcha',
    nameTh: 'ชาเขียวมัทฉะพรีเมียมผ่อนคลาย',
    descTh: 'ลดความเครียดและลดอาการหัวร้อนขณะเทรด',
    kind: 'drink',
    price: 22,
    hungerRestore: 10,
    energyRestore: 16,
    stressDelta: -15,
    tiltDelta: -18,
  },
];

export function createInitialInventory(origin: LifeOrigin): InventoryItem[] {
  if (origin === 'poor') {
    return [
      {
        itemId: 'mart_onigiri',
        nameTh: 'ข้าวปั้นแซลมอนย่างซีอิ๊ว',
        kind: 'food',
        hungerRestore: 28,
        energyRestore: 8,
        stressDelta: -2,
        tiltDelta: 0,
        qty: 2,
      },
    ];
  }
  return [
    {
      itemId: 'mart_espresso',
      nameTh: 'กาแฟดำเอสเปรสโซ่กระป๋อง',
      kind: 'coffee',
      hungerRestore: 6,
      energyRestore: 28,
      stressDelta: 2,
      tiltDelta: 0,
      qty: 2,
    },
    {
      itemId: 'mart_bento',
      nameTh: 'ข้าวกล่องเบนโตะหมูทอดทงคัตสึ',
      kind: 'food',
      hungerRestore: 52,
      energyRestore: 14,
      stressDelta: -4,
      tiltDelta: -3,
      qty: 1,
    },
  ];
}

export function orderDinerDish(
  state: LifeSimState,
  dishId: string,
  deliveryFee = 0
): { state: LifeSimState; message: string; dish?: DinerDishDef } {
  const dish = DINER_MENU.find((d) => d.id === dishId);
  if (!dish) return { state, message: 'ไม่พบเมนูนี้' };
  const totalCost = dish.cost + deliveryFee;
  if (state.cash < totalCost) {
    return { state, message: `เงินสดไม่พอ (ต้องการ $${totalCost.toLocaleString('en-US')})` };
  }

  return {
    state: {
      ...state,
      cash: state.cash - totalCost,
      energy: clamp(state.energy + dish.energyRestore, 0, 100),
      stress: clamp(state.stress + dish.stressDelta, 0, 100),
      stats: {
        ...state.stats,
        hunger: clamp(state.stats.hunger + dish.hungerRestore, 0, 100),
        happiness: clamp(state.stats.happiness + dish.happinessDelta, 0, 100),
        tilt: clamp(state.stats.tilt + dish.tiltDelta, 0, 100),
      },
    },
    dish,
    message:
      deliveryFee > 0
        ? `ไรเดอร์มาส่ง "${dish.nameTh}" ถึงหน้าห้องแล้ว! อิ่ม +${dish.hungerRestore}% (-$${totalCost})`
        : `นั่งทาน "${dish.nameTh}" เอร็ดอร่อย! อิ่ม +${dish.hungerRestore}%, พลังงาน +${dish.energyRestore}% (-$${totalCost})`,
  };
}

export function buyMartItem(
  state: LifeSimState,
  itemId: string
): { state: LifeSimState; message: string } {
  const def = MART_ITEMS.find((i) => i.itemId === itemId);
  if (!def) return { state, message: 'ไม่พบสินค้านี้' };
  if (state.cash < def.price) return { state, message: 'เงินสดไม่พอซื้อสินค้านี้' };

  const existing = state.inventory.find((i) => i.itemId === itemId);
  const nextInv: InventoryItem[] = existing
    ? state.inventory.map((i) => (i.itemId === itemId ? { ...i, qty: i.qty + 1 } : i))
    : [
        ...state.inventory,
        {
          itemId: def.itemId,
          nameTh: def.nameTh,
          kind: def.kind,
          hungerRestore: def.hungerRestore,
          energyRestore: def.energyRestore,
          stressDelta: def.stressDelta,
          tiltDelta: def.tiltDelta,
          qty: 1,
        },
      ];

  return {
    state: {
      ...state,
      cash: state.cash - def.price,
      inventory: nextInv,
    },
    message: `ซื้อ "${def.nameTh}" เก็บเข้ากระเป๋าแล้ว (-$${def.price})`,
  };
}

export function consumeInventoryItem(
  state: LifeSimState,
  itemId: string
): { state: LifeSimState; message: string } {
  const item = state.inventory.find((i) => i.itemId === itemId && i.qty > 0);
  if (!item) return { state, message: 'ไม่มีไอเทมนี้ในกระเป๋า' };

  const nextInv = state.inventory
    .map((i) => (i.itemId === itemId ? { ...i, qty: i.qty - 1 } : i))
    .filter((i) => i.qty > 0);

  return {
    state: {
      ...state,
      inventory: nextInv,
      energy: clamp(state.energy + item.energyRestore, 0, 100),
      stress: clamp(state.stress + item.stressDelta, 0, 100),
      stats: {
        ...state.stats,
        hunger: clamp(state.stats.hunger + item.hungerRestore, 0, 100),
        tilt: clamp(state.stats.tilt + item.tiltDelta, 0, 100),
      },
    },
    message: `ทาน/ดื่ม "${item.nameTh}" แล้ว! (อิ่ม +${item.hungerRestore}%, พลังงาน +${item.energyRestore}%)`,
  };
}

export function autoEatWhenHungry(
  state: LifeSimState,
  threshold = 25
): { state: LifeSimState; consumedName: string | null } {
  if (state.stats.hunger > threshold) {
    return { state, consumedName: null };
  }
  const foodItem = state.inventory.find((i) => i.kind === 'food' && i.qty > 0 && i.hungerRestore > 0);
  if (!foodItem) {
    return { state, consumedName: null };
  }
  const res = consumeInventoryItem(state, foodItem.itemId);
  return { state: res.state, consumedName: foodItem.nameTh };
}

// ==================== 3. VEHICLE FUEL, DAMAGE, TUNING & 3D SHOWROOM ====================

export interface ShowroomCarDef {
  modelId: string;
  nameTh: string;
  categoryTh: string;
  colorHex: string;
  topSpeed: number;
  accelSec: string;
  price: number;
  looksBonus: number;
  bodyStyle: 'compact' | 'bike' | 'coupe' | 'sedan' | 'ev_sedan' | 'suv' | 'ev_suv' | 'pickup' | 'supercar';
}

export const SHOWROOM_VEHICLES: readonly ShowroomCarDef[] = [
  {
    modelId: 'eco_compact',
    nameTh: 'Urban EV Dolphin Hatch',
    categoryTh: 'รถไฟฟ้าซิตี้คาร์ประหยัดพลังงาน',
    colorHex: '#38bdf8',
    topSpeed: 23,
    accelSec: '7.6 วิ',
    price: 8500,
    looksBonus: 4,
    bodyStyle: 'compact',
  },
  {
    modelId: 'street_bike',
    nameTh: 'Ducati / Ninja Superbike 1000RR',
    categoryTh: 'ซูเปอร์ไบค์ซิกแซกไว',
    colorHex: '#f97316',
    topSpeed: 35,
    accelSec: '3.1 วิ',
    price: 15500,
    looksBonus: 11,
    bodyStyle: 'bike',
  },
  {
    modelId: 'jdm_coupe',
    nameTh: 'JDM Skyline / Supra Drift Turbo',
    categoryTh: 'รถซิ่งดริฟต์ญี่ปุ่น',
    colorHex: '#2563eb',
    topSpeed: 31,
    accelSec: '4.2 วิ',
    price: 25000,
    looksBonus: 10,
    bodyStyle: 'coupe',
  },
  {
    modelId: 'ev_plaid',
    nameTh: 'Tesla / Xiaomi SU7 EV Fastback',
    categoryTh: 'รถไฟฟ้าสมรรถนะสูง (1,020 แรงม้า)',
    colorHex: '#e2e8f0',
    topSpeed: 38,
    accelSec: '2.3 วิ',
    price: 44000,
    looksBonus: 16,
    bodyStyle: 'ev_sedan',
  },
  {
    modelId: 'euro_gt',
    nameTh: 'BMW M5 / AMG Executive GT',
    categoryTh: 'ซีดานผู้บริหารยุโรป',
    colorHex: '#1e293b',
    topSpeed: 35,
    accelSec: '3.7 วิ',
    price: 54000,
    looksBonus: 15,
    bodyStyle: 'sedan',
  },
  {
    modelId: 'raptor_pickup',
    nameTh: 'Ford Raptor 4x4 Wildtrak Pickup',
    categoryTh: 'กระบะลุยเมืองแข็งแกร่งทนชน',
    colorHex: '#b45309',
    topSpeed: 30,
    accelSec: '5.1 วิ',
    price: 68000,
    looksBonus: 14,
    bodyStyle: 'pickup',
  },
  {
    modelId: 'ev_suv_flagship',
    nameTh: 'Luxury EV SUV (Rivian / G-Class Style)',
    categoryTh: 'SUV ไฟฟ้าหุ้มเกราะทนชนสูง',
    colorHex: '#d4af37',
    topSpeed: 33,
    accelSec: '3.6 วิ',
    price: 135000,
    looksBonus: 22,
    bodyStyle: 'ev_suv',
  },
  {
    modelId: 'italian_super',
    nameTh: 'Italian V12 Hypercar',
    categoryTh: 'ซูเปอร์คาร์ระดับมหาเศรษฐี',
    colorHex: '#dc2626',
    topSpeed: 44,
    accelSec: '2.5 วิ',
    price: 220000,
    looksBonus: 32,
    bodyStyle: 'supercar',
  },
  {
    modelId: 'hyper_track',
    nameTh: 'Porsche 911 GT3 RS Track Edition',
    categoryTh: 'รถแข่งสนามทรงพลังแอโรไดนามิก',
    colorHex: '#2563eb',
    topSpeed: 42,
    accelSec: '2.7 วิ',
    price: 295000,
    looksBonus: 36,
    bodyStyle: 'supercar',
  },
  {
    modelId: 'luxury_suv',
    nameTh: 'VIP Armored Luxury SUV (G-Wagon)',
    categoryTh: 'รถหรูออฟโรดกันกระสุน',
    colorHex: '#111827',
    topSpeed: 33,
    accelSec: '3.8 วิ',
    price: 135000,
    looksBonus: 22,
    bodyStyle: 'suv',
  },
  {
    modelId: 'rolls_royce',
    nameTh: 'Rolls-Royce Phantom VIII Limo',
    categoryTh: 'ลีมูซีนหรูระดับราชวงศ์',
    colorHex: '#0f172a',
    topSpeed: 34,
    accelSec: '4.5 วิ',
    price: 680000,
    looksBonus: 50,
    bodyStyle: 'sedan',
  },
  {
    modelId: 'hyper_v12',
    nameTh: 'Bugatti Chiron / Koenigsegg Hypercar',
    categoryTh: 'ไฮเปอร์คาร์เร็วที่สุดในโลก (1,500 แรงม้า)',
    colorHex: '#eab308',
    topSpeed: 52,
    accelSec: '1.9 วิ',
    price: 1450000,
    looksBonus: 65,
    bodyStyle: 'supercar',
  },
];

export function applyVehicleDriveTick(
  vehicle: VehicleItem,
  speedRatio: number,
  dtSec: number
): VehicleItem {
  const curFuel = vehicle.fuel ?? 100;
  if (speedRatio < 0.03) return vehicle;
  // ~1.4% fuel per second at full throttle so refueling matters without being annoying
  const drain = (0.35 + speedRatio * 1.15) * dtSec;
  return {
    ...vehicle,
    fuel: Math.max(0, Number((curFuel - drain).toFixed(2))),
  };
}

export function applyVehicleCollision(vehicle: VehicleItem, impactForce: number): VehicleItem {
  const curHealth = vehicle.health ?? 100;
  const armorFactor =
    vehicle.modelId === 'luxury_suv' || vehicle.modelId === 'ev_suv_flagship' || vehicle.modelId === 'raptor_pickup'
      ? 0.55
      : 1.0;
  const dmg = Math.max(2, Math.round(impactForce * 14 * armorFactor));
  return {
    ...vehicle,
    health: Math.max(10, curHealth - dmg),
  };
}

export function refuelActiveVehicle(state: LifeSimState): { state: LifeSimState; message: string } {
  const activeId = state.activeVehicleId ?? state.vehicles[0]?.id;
  const v = state.vehicles.find((x) => x.id === activeId);
  if (!v) return { state, message: 'คุณยังไม่มีรถส่วนตัวสำหรับเติมน้ำมัน' };

  const curFuel = v.fuel ?? 100;
  if (curFuel >= 99) return { state, message: 'น้ำมันเต็มถังอยู่แล้ว (100%)' };
  const missing = Math.ceil(100 - curFuel);
  const cost = Math.max(15, Math.round(missing * 1.4));
  if (state.cash < cost) return { state, message: `เงินสดไม่พอเติมน้ำมัน ($${cost})` };

  return {
    state: {
      ...state,
      cash: state.cash - cost,
      vehicles: state.vehicles.map((x) => (x.id === v.id ? { ...x, fuel: 100 } : x)),
    },
    message: `เติมน้ำมันเต็มถัง 100% เรียบร้อย! (-$${cost})`,
  };
}

export function repairActiveVehicle(state: LifeSimState): { state: LifeSimState; message: string } {
  const activeId = state.activeVehicleId ?? state.vehicles[0]?.id;
  const v = state.vehicles.find((x) => x.id === activeId);
  if (!v) return { state, message: 'ไม่มีรถสำหรับซ่อม' };

  const curHealth = v.health ?? 100;
  if (curHealth >= 100) return { state, message: 'สภาพรถสมบูรณ์ 100% ไม่ต้องซ่อม' };
  const cost = Math.max(80, Math.round((100 - curHealth) * 6));
  if (state.cash < cost) return { state, message: `เงินสดไม่พอค่าซ่อมรถ ($${cost})` };

  return {
    state: {
      ...state,
      cash: state.cash - cost,
      vehicles: state.vehicles.map((x) => (x.id === v.id ? { ...x, health: 100 } : x)),
    },
    message: `ซ่อมตัวถังและเครื่องยนต์คืนสภาพ 100% แล้ว! (-$${cost})`,
  };
}

export function tuneActiveVehicle(
  state: LifeSimState,
  upgrade: 'paint' | 'spoiler' | 'nitro',
  paintHex?: string
): { state: LifeSimState; message: string } {
  const activeId = state.activeVehicleId ?? state.vehicles[0]?.id;
  const v = state.vehicles.find((x) => x.id === activeId);
  if (!v) return { state, message: 'คุณยังไม่มีรถให้แต่ง (ไปซื้อที่โชว์รูมก่อน)' };

  if (upgrade === 'paint') {
    const cost = 600;
    if (state.cash < cost) return { state, message: `เงินสดไม่พอพ่นสี ($${cost})` };
    const nextColor = paintHex || '#0ea5e9';
    return {
      state: {
        ...state,
        cash: state.cash - cost,
        vehicles: state.vehicles.map((x) =>
          x.id === v.id ? { ...x, colorHex: nextColor, hotCar: false } : x
        ),
        crime: {
          ...state.crime,
          wantedLevel: 0,
          heatLevel: Math.max(0, (state.crime.heatLevel ?? 0) - 60),
        },
      },
      message: 'พ่นสีรถใหม่เรียบร้อย! ล้างดาวตำรวจและปลดล็อกรถร้อน (Heat) แล้ว (-$600)',
    };
  }

  if (upgrade === 'spoiler') {
    const cost = 1400;
    if (v.hasSpoiler) return { state, message: 'รถคันนี้ติดสปอยเลอร์คาร์บอนแล้ว' };
    if (state.cash < cost) return { state, message: `เงินสดไม่พอติดสปอยเลอร์ ($${cost})` };
    return {
      state: {
        ...state,
        cash: state.cash - cost,
        vehicles: state.vehicles.map((x) =>
          x.id === v.id ? { ...x, hasSpoiler: true, topSpeed: x.topSpeed + 2 } : x
        ),
      },
      message: 'ติดสปอยเลอร์คาร์บอนแล้ว! ความเร็วสูงสุด +2 และทรงรถดุดันขึ้น (-$1,400)',
    };
  }

  // Nitro upgrade
  const curNitro = v.nitroLevel ?? 0;
  if (curNitro >= 2) return { state, message: 'อัปเกรดเทอร์โบไนตรัสถึงระดับสูงสุดแล้ว (Lv.2)' };
  const cost = curNitro === 0 ? 2800 : 6500;
  if (state.cash < cost) return { state, message: `เงินสดไม่พออัปเกรดไนตรัส ($${cost.toLocaleString('en-US')})` };

  return {
    state: {
      ...state,
      cash: state.cash - cost,
      vehicles: state.vehicles.map((x) =>
        x.id === v.id
          ? { ...x, nitroLevel: curNitro + 1, topSpeed: x.topSpeed + 4 }
          : x
      ),
    },
    message: `อัปเกรดเทอร์โบไนตรัส Lv.${curNitro + 1} สำเร็จ! กด Shift ค้างเพื่อพุ่งบูสต์ (-$${cost.toLocaleString('en-US')})`,
  };
}

// ==================== 4. PHYSICAL GIG MISSIONS (DELIVERY / TAXI) & OFFICE SHIFT ====================

const CITY_ROUTE_STOPS = [
  { labelTh: 'ร้านอาหาร & คาเฟ่กลางเมือง', x: 18, z: 18 },
  { labelTh: 'รอยัลคาสิโน (Royal Casino)', x: -18, z: -18 },
  { labelTh: 'หอการเงิน Wall St. Tower', x: 18, z: -18 },
  { labelTh: 'คอนโดที่พัก (Home Suite)', x: -18, z: 18 },
  { labelTh: 'โชว์รูมรถสปอร์ต 3D', x: 40, z: -16 },
  { labelTh: 'ร้านสะดวกซื้อ 24 ชม.', x: -40, z: 18 },
  { labelTh: 'ย่านริมทะเล (Coastal Pier)', x: 0, z: 42 },
];

export function createGigMission(
  kind: 'delivery' | 'taxi',
  rng: () => number = secureRandom
): ActiveGigMission {
  const pickupIdx = kind === 'delivery' ? 0 : Math.floor(rng() * CITY_ROUTE_STOPS.length);
  let dropIdx = Math.floor(rng() * CITY_ROUTE_STOPS.length);
  if (dropIdx === pickupIdx) dropIdx = (pickupIdx + 2) % CITY_ROUTE_STOPS.length;

  const p = CITY_ROUTE_STOPS[pickupIdx];
  const d = CITY_ROUTE_STOPS[dropIdx];
  const dist = Math.hypot(d.x - p.x, d.z - p.z);
  const basePay = kind === 'delivery' ? Math.round(95 + dist * 2.2) : Math.round(135 + dist * 2.8);
  const tipBonus = Math.round(basePay * 0.45);

  return {
    id: `gig_${Date.now().toString(36)}`,
    kind,
    titleTh:
      kind === 'delivery'
        ? `ส่งอาหารด่วน: ${p.labelTh} → ${d.labelTh}`
        : `รับ-ส่ง VIP Taxi: ${p.labelTh} → ${d.labelTh}`,
    phase: 'pickup',
    pickupLabelTh: p.labelTh,
    pickupX: p.x,
    pickupZ: p.z,
    dropoffLabelTh: d.labelTh,
    dropoffX: d.x,
    dropoffZ: d.z,
    basePay,
    tipBonus,
    timeLimitSec: 75,
    elapsedSec: 0,
    damageTaken: 0,
  };
}

export function completeGigMission(
  state: LifeSimState,
  gig: ActiveGigMission
): { state: LifeSimState; message: string; payout: number } {
  const onTime = gig.elapsedSec <= gig.timeLimitSec;
  const cleanDriverRatio = Math.max(0, 1 - gig.damageTaken / 45);
  const earnedTip = onTime ? Math.round(gig.tipBonus * cleanDriverRatio) : 0;
  const payout = gig.basePay + earnedTip;

  return {
    state: {
      ...state,
      cash: state.cash + payout,
      energy: clamp(state.energy - 8, 0, 100),
      activeGig: null,
      stats: {
        ...state.stats,
        reputation: clamp(state.stats.reputation + 2, 0, 100),
        happiness: clamp(state.stats.happiness + 4, 0, 100),
      },
    },
    payout,
    message:
      earnedTip > 0
        ? `ส่งสำเร็จตรงเวลา! รับค่าจ้าง $${gig.basePay} + ทิปขับนิ่ม $${earnedTip} = +$${payout}!`
        : `ส่งถึงที่หมายแล้ว! รับค่าจ้าง +$${payout} (พยายามไม่ชนและส่งให้ทันเวลาเพื่อรับทิปเพิ่ม)`,
  };
}

export function performOfficeShiftWork(
  state: LifeSimState,
  qualityScore: number // 0..100 from interactive work task
): { state: LifeSimState; message: string; pay: number } {
  if (!state.career.employed) {
    return { state, message: 'คุณยังไม่มีงานประจำ ไปสมัครงานก่อน!', pay: 0 };
  }
  if (state.career.workedToday) {
    return { state, message: 'วันนี้คุณตอกบัตรทำงานครบกะแล้ว พักผ่อนหรือรับงานไรเดอร์เสริมได้!', pay: 0 };
  }
  if (state.energy < 20) {
    return { state, message: 'พลังงานต่ำเกินไป กินข้าวหรือดื่มกาแฟก่อนทำงาน!', pay: 0 };
  }

  const dailyBase = Math.round(state.career.weeklySalary / 5);
  const bonus = Math.round(dailyBase * (qualityScore / 100) * 0.45);
  const pay = dailyBase + bonus;

  return {
    state: {
      ...state,
      cash: state.cash + pay,
      hour: Math.min(23, state.hour + 3),
      energy: clamp(state.energy - 24, 0, 100),
      stress: clamp(state.stress + 8, 0, 100),
      totalSalaryEarned: state.totalSalaryEarned + pay,
      career: {
        ...state.career,
        workedToday: true,
        performance: clamp(state.career.performance + (qualityScore >= 75 ? 6 : 2), 0, 100),
      },
      stats: {
        ...state.stats,
        smarts: clamp(state.stats.smarts + 1, 0, 100),
        reputation: clamp(state.stats.reputation + 2, 0, 100),
      },
    },
    pay,
    message: `เข้างานจริงที่ตึก Wall St. สำเร็จ! รับค่าจ้างรายวัน + โบนัสผลงานรวม +$${pay.toLocaleString('en-US')}`,
  };
}

// ==================== 5. WALKABLE HOME UPGRADES (5 TIERS) ====================

export interface HomeTierDef {
  tier: HousingTier;
  nameTh: string;
  descTh: string;
  price: number;
  weeklyUpkeep: number;
}

export const HOME_TIERS: readonly HomeTierDef[] = [
  {
    tier: 1,
    nameTh: 'ห้องเช่ารูหนู (ซอยเก่า)',
    descTh: 'ฟูกปูพื้น พัดลม โต๊ะเล็ก เริ่มต้นสู้ชีวิตจากศูนย์',
    price: 0,
    weeklyUpkeep: 140,
  },
  {
    tier: 2,
    nameTh: 'สตูดิโออพาร์ตเมนต์กลางเมือง',
    descTh: 'เตียงนุ่ม โต๊ะคอม ครัวมินิบาร์ สะอาดน่าอยู่',
    price: 38000,
    weeklyUpkeep: 260,
  },
  {
    tier: 3,
    nameTh: 'คอนโดหรูวิวเมือง (2 ห้องนอน)',
    descTh: 'กระจกบานใหญ่ โต๊ะเทรดคู่ ตู้โชว์ทรัพย์สินหรู',
    price: 185000,
    weeklyUpkeep: 420,
  },
  {
    tier: 4,
    nameTh: 'เพนต์เฮาส์ชั้น 58 (Luxury Penthouse)',
    descTh: 'ห้องนั่งเล่นหินอ่อน เคาน์เตอร์บาร์ เตียงคิงไซส์ วิวพาโนรามา',
    price: 550000,
    weeklyUpkeep: 1100,
  },
  {
    tier: 5,
    nameTh: 'คฤหาสน์ริมทะเล (Billionaire Mansion)',
    descTh: 'สระว่ายน้ำส่วนตัว โถงหินอ่อนทองคำ และโรงจอดรถส่วนตัว',
    price: 1650000,
    weeklyUpkeep: 2600,
  },
];

export function buyNewHomeTier(
  state: LifeSimState,
  targetTier: HousingTier
): { state: LifeSimState; message: string } {
  const def = HOME_TIERS.find((h) => h.tier === targetTier);
  if (!def) return { state, message: 'ไม่พบระดับบ้านนี้' };
  if (state.housingTier >= targetTier) {
    return { state, message: 'คุณอาศัยอยู่ในบ้านระดับนี้หรือหรูกว่าอยู่แล้ว' };
  }
  if (state.cash < def.price) {
    return { state, message: `เงินสดไม่พอซื้อ ${def.nameTh} (ต้องการ $${def.price.toLocaleString('en-US')})` };
  }

  // Also sync condo/penthouse tangible asset flags so computeHousingTier never downgrades it
  const nextAssets = state.assets.map((a) => {
    if (targetTier >= 3 && a.propType === 'condo') return { ...a, status: 'owned' as const };
    if (targetTier >= 4 && a.propType === 'penthouse') return { ...a, status: 'owned' as const };
    return a;
  });

  if (targetTier === 5 && !nextAssets.some((a) => a.propType === 'mansion')) {
    nextAssets.push({
      id: 'asset_mansion',
      nameTh: def.nameTh,
      subtitleTh: 'อสังหาฯ สูงสุดในเกม · สระว่ายน้ำส่วนตัว',
      propType: 'mansion',
      marketValue: def.price,
      status: 'owned',
      pawnPrincipal: 0,
      pawnDailyRate: 0.01,
      pawnDueDay: null,
      weeklyUpkeep: def.weeklyUpkeep,
    });
  }

  return {
    state: {
      ...state,
      cash: state.cash - def.price,
      housingTier: targetTier,
      assets: nextAssets,
      stress: clamp(state.stress - 22, 0, 100),
      stats: {
        ...state.stats,
        happiness: clamp(state.stats.happiness + 25, 0, 100),
        reputation: clamp(state.stats.reputation + targetTier * 4, 0, 100),
      },
    },
    message: `ย้ายเข้า "${def.nameTh}" เรียบร้อยแล้ว! ห้องพัก 3D ของคุณถูกอัปเกรดใหม่ทั้งหลัง!`,
  };
}
