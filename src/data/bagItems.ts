import { EquippedHandItem, InventoryItem } from '../types/game';

export interface BagItemDef {
  itemId: string;
  nameTh: string;
  icon: string;
  category: InventoryItem['category'];
  priceThb: number;
  descTh: string;
  consumable: boolean;
  effects?: {
    health?: number;
    energy?: number;
    hunger?: number;
    thirst?: number;
    stress?: number;
    happiness?: number;
    injury?: number;
  };
  handEquip?: EquippedHandItem;
  opensRemoteApps?: boolean;
}

export const BAG_ITEM_CATALOG: readonly BagItemDef[] = [
  // Drinks
  {
    itemId: 'water_bottle',
    nameTh: 'น้ำแร่เย็น 600 มล.',
    icon: '💧',
    category: 'drink',
    priceThb: 20,
    descTh: 'ดับกระหายทันที +32 น้ำ +6 พลังงาน',
    consumable: true,
    effects: { thirst: 32, energy: 6 },
  },
  {
    itemId: 'thai_tea',
    nameTh: 'ชาไทยไข่มุกหวานน้อย',
    icon: '🧋',
    category: 'drink',
    priceThb: 65,
    descTh: 'สดชื่นอารมณ์ดี +28 น้ำ +14 พลังงาน +10 ความสุข',
    consumable: true,
    effects: { thirst: 28, energy: 14, happiness: 10, stress: -6 },
  },
  {
    itemId: 'iced_coffee',
    nameTh: 'อเมริกาโน่คั่วเข้ม',
    icon: '☕',
    category: 'drink',
    priceThb: 85,
    descTh: 'ดีดทำงานยาวๆ +26 พลังงาน +18 น้ำ',
    consumable: true,
    effects: { thirst: 18, energy: 26, stress: -4 },
  },
  {
    itemId: 'energy_drink',
    nameTh: 'เครื่องดื่มชูกำลังสูตรซิ่ง',
    icon: '⚡',
    category: 'drink',
    priceThb: 45,
    descTh: 'เติมไฟเต็มพิกัด +40 พลังงาน +14 น้ำ',
    consumable: true,
    effects: { thirst: 14, energy: 40 },
  },
  // Food
  {
    itemId: 'bento_box',
    nameTh: 'ข้าวกล่องกะเพราไข่ดาว',
    icon: '🍱',
    category: 'food',
    priceThb: 75,
    descTh: 'อิ่มคุ้มพกง่าย +38 อิ่ม +12 พลังงาน',
    consumable: true,
    effects: { hunger: 38, energy: 12, health: 4 },
  },
  {
    itemId: 'somtam_set',
    nameTh: 'ชุดส้มตำไก่ย่างข้าวเหนียว',
    icon: '🍗',
    category: 'food',
    priceThb: 140,
    descTh: 'แซ่บจัดเต็ม +55 อิ่ม +16 ความสุข',
    consumable: true,
    effects: { hunger: 55, energy: 15, happiness: 16, stress: -8 },
  },
  {
    itemId: 'wagyu_bowl',
    nameTh: 'ข้าวหน้าเนื้อวากิว A5 ทรัฟเฟิล',
    icon: '🥩',
    category: 'food',
    priceThb: 690,
    descTh: 'มื้อหรูฟื้นพลังเต็ม +85 อิ่ม +24 พลังงาน +20 ความสุข',
    consumable: true,
    effects: { hunger: 85, energy: 24, health: 12, happiness: 20, stress: -14 },
  },
  // Medicine
  {
    itemId: 'first_aid_kit',
    nameTh: 'ชุดปฐมพยาบาลฉุกเฉิน (First Aid)',
    icon: '🩹',
    category: 'medicine',
    priceThb: 380,
    descTh: 'ฟื้นฟูเลือดทันที +45 สุขภาพ และลดอาการบาดเจ็บ -35',
    consumable: true,
    effects: { health: 45, injury: -35 },
  },
  {
    itemId: 'painkiller',
    nameTh: 'ยาแก้ปวด & ลดไข้',
    icon: '💊',
    category: 'medicine',
    priceThb: 120,
    descTh: 'บรรเทาอาการเจ็บป่วย +20 สุขภาพ -18 บาดเจ็บ',
    consumable: true,
    effects: { health: 20, injury: -18, stress: -6 },
  },
  {
    itemId: 'stress_vitamin',
    nameTh: 'วิตามินคลายเครียด & บำรุงสมอง',
    icon: '🧪',
    category: 'medicine',
    priceThb: 290,
    descTh: 'ลดความเครียด -30 เพิ่มพลังงาน +18',
    consumable: true,
    effects: { stress: -30, energy: 18, happiness: 12 },
  },
  // Portable Tech
  {
    itemId: 'pro_tablet',
    nameTh: 'SiamPad Pro 13" M4 (แท็บเล็ตพกพา)',
    icon: '📟',
    category: 'tablet',
    priceThb: 28900,
    descTh: 'ถือในมือ 3D + เปิดเทรดหุ้น พันธบัตร ภาษี และแอปได้ทุกที่บนถนน!',
    consumable: false,
    handEquip: 'tablet',
    opensRemoteApps: true,
  },
  // Weapons (3D Hand-Equippable!)
  {
    itemId: 'baseball_bat',
    nameTh: 'ไม้เบสบอลไม้โอ๊คแท้',
    icon: '🏏',
    category: 'weapon',
    priceThb: 1800,
    descTh: 'ถือในมือขวา 3D เพิ่มความเกรงขามบนท้องถนน',
    consumable: false,
    handEquip: 'bat',
  },
  {
    itemId: 'stun_taser',
    nameTh: 'เครื่องช็อตไฟฟ้าป้องกันตัว (Taser X2)',
    icon: '⚡',
    category: 'weapon',
    priceThb: 4900,
    descTh: 'ถือในมือขวา 3D ป้องกันตัวแบบไม่ถึงชีวิต',
    consumable: false,
    handEquip: 'taser',
  },
  {
    itemId: 'katana_blade',
    nameTh: 'ดาบคาตานะเหล็กดามัสกัส (ของสะสม)',
    icon: '⚔️',
    category: 'weapon',
    priceThb: 24500,
    descTh: 'ถือในมือขวา 3D แฟชั่นสายยากูซ่าสุดเท่',
    consumable: false,
    handEquip: 'katana',
  },
  {
    itemId: 'compact_pistol',
    nameTh: 'ปืนพกคอมแพค (มีใบอนุญาต ป.4)',
    icon: '🔫',
    category: 'weapon',
    priceThb: 65000,
    descTh: 'ถือในมือขวา 3D ระดับบอดี้การ์ด VIP (ระวังตำรวจเห็น!)',
    consumable: false,
    handEquip: 'pistol',
  },
];

export function getBagItemDef(itemId: string): BagItemDef | undefined {
  const normalized =
    itemId === 'drink_water'
      ? 'water_bottle'
      : itemId === 'food_padthai'
      ? 'bento_box'
      : itemId;
  return BAG_ITEM_CATALOG.find((item) => item.itemId === normalized);
}
