export type FoodCategoryId = 'street' | 'isan' | 'cafe' | 'buffet' | 'healthy' | 'fine_dining';

export interface FoodDef {
  foodId: string;
  nameTh: string;
  categoryId: FoodCategoryId;
  categoryTh: string;
  priceThb: number;
  hungerRestore: number;
  thirstRestore: number;
  isDrink?: boolean;
  energyRestore: number;
  healthDelta: number;
  happinessDelta: number;
}

export const FOOD_CATEGORIES: readonly { id: FoodCategoryId; labelTh: string; icon: string }[] = [
  { id: 'street', labelTh: 'สตรีทฟู้ด', icon: '🍲' },
  { id: 'isan', labelTh: 'ตามสั่ง & อีสาน', icon: '🌶️' },
  { id: 'cafe', labelTh: 'คาเฟ่ & ชานม', icon: '🧋' },
  { id: 'buffet', labelTh: 'หมูกระทะ/ชาบู', icon: '🥓' },
  { id: 'healthy', labelTh: 'อาหารคลีน/ญี่ปุ่น', icon: '🥗' },
  { id: 'fine_dining', labelTh: 'มิชลิน/โอมากาเสะ', icon: '🍣' },
];

export const FOOD_CATALOG: readonly FoodDef[] = [
  // 1. สตรีทฟู้ด (10 เมนู)
  { foodId: 'food_mama', nameTh: 'มาม่าต้มยำกุ้งใส่ไข่ลวก (7-11)', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 35, hungerRestore: 28, thirstRestore: 14, energyRestore: 8, healthDelta: -2, happinessDelta: 2 },
  { foodId: 'food_mooping', nameTh: 'ข้าวเหนียวหมูปิ้งนมสด 4 ไม้', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 50, hungerRestore: 38, thirstRestore: 0, energyRestore: 14, healthDelta: 0, happinessDelta: 4 },
  { foodId: 'food_padthai', nameTh: 'ผัดไทยกุ้งสดห่อไข่ประตูผี', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 60, hungerRestore: 45, thirstRestore: 2, energyRestore: 15, healthDelta: 0, happinessDelta: 5 },
  { foodId: 'food_krapao', nameTh: 'ข้าวกะเพราหมูสับไข่ดาวกรอบ', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 65, hungerRestore: 52, thirstRestore: 0, energyRestore: 18, healthDelta: 1, happinessDelta: 6 },
  { foodId: 'food_boatnoodle', nameTh: 'ก๋วยเตี๋ยวเรือเนื้อวากิวชามพิเศษ', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 85, hungerRestore: 48, thirstRestore: 18, energyRestore: 16, healthDelta: 1, happinessDelta: 6 },
  { foodId: 'food_khaomangai', nameTh: 'ข้าวมันไก่ตอนผสมไก่ทอดน้ำจิ้มเด็ด', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 70, hungerRestore: 50, thirstRestore: 6, energyRestore: 18, healthDelta: 0, happinessDelta: 5 },
  { foodId: 'food_khao_khamoo', nameTh: 'ข้าวขาหมูคากิไข่พะโล้เยาวราช', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 80, hungerRestore: 58, thirstRestore: 4, energyRestore: 20, healthDelta: -1, happinessDelta: 7 },
  { foodId: 'food_kuayjub', nameTh: 'ก๋วยจั๊บน้ำใสหมูกรอบพริกไทยเผ็ดร้อน', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 90, hungerRestore: 50, thirstRestore: 16, energyRestore: 16, healthDelta: 0, happinessDelta: 6 },
  { foodId: 'food_yentafo', nameTh: 'เย็นตาโฟหม้อไฟเครื่องแน่น', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 110, hungerRestore: 55, thirstRestore: 20, energyRestore: 16, healthDelta: 2, happinessDelta: 6 },
  { foodId: 'food_mangosticky', nameTh: 'ข้าวเหนียวมะม่วงน้ำดอกไม้กะทิสด', categoryId: 'street', categoryTh: 'สตรีทฟู้ด', priceThb: 95, hungerRestore: 35, thirstRestore: 4, energyRestore: 22, healthDelta: 0, happinessDelta: 9 },

  // 2. ตามสั่ง & อีสาน (9 เมนู)
  { foodId: 'food_somtum', nameTh: 'ส้มตำไทยปูปลาร้า + ไก่ย่างเขาสวนกวาง', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 150, hungerRestore: 62, thirstRestore: 4, energyRestore: 18, healthDelta: 2, happinessDelta: 8 },
  { foodId: 'food_larb', nameTh: 'ลาบเป็ดอุดร + ต้มแซ่บกระดูกอ่อน', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 185, hungerRestore: 66, thirstRestore: 16, energyRestore: 20, healthDelta: 2, happinessDelta: 8 },
  { foodId: 'food_kor_moo', nameTh: 'คอหมูย่างน้ำจิ้มแจ่ว + ข้าวเหนียว', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 165, hungerRestore: 60, thirstRestore: 0, energyRestore: 22, healthDelta: -1, happinessDelta: 9 },
  { foodId: 'food_tomyum', nameTh: 'ต้มยำกุ้งแม่น้ำน้ำข้น + ข้าวสวย', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 240, hungerRestore: 72, thirstRestore: 22, energyRestore: 24, healthDelta: 3, happinessDelta: 10 },
  { foodId: 'food_khaopad_pu', nameTh: 'ข้าวผัดปูก้อนจัมโบ้พริกน้ำปลา', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 220, hungerRestore: 68, thirstRestore: 0, energyRestore: 22, healthDelta: 3, happinessDelta: 9 },
  { foodId: 'food_pad_see_ew', nameTh: 'ผัดซีอิ๊วเส้นใหญ่หมูหมักไฟแรง', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 75, hungerRestore: 54, thirstRestore: 0, energyRestore: 18, healthDelta: 0, happinessDelta: 5 },
  { foodId: 'food_green_curry', nameTh: 'แกงเขียวหวานไก่โรตีกรอบ', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 145, hungerRestore: 60, thirstRestore: 12, energyRestore: 20, healthDelta: 1, happinessDelta: 8 },
  { foodId: 'food_leng_saap', nameTh: 'เล้งแซ่บภูเขาไฟตลาดจ๊อดแฟร์', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 210, hungerRestore: 70, thirstRestore: 22, energyRestore: 22, healthDelta: 1, happinessDelta: 10 },
  { foodId: 'food_crab_omelette', nameTh: 'ไข่เจียวปูยักษ์ทรงเครื่อง', categoryId: 'isan', categoryTh: 'ตามสั่ง & อีสาน', priceThb: 480, hungerRestore: 80, thirstRestore: 0, energyRestore: 26, healthDelta: 1, happinessDelta: 12 },

  // 3. คาเฟ่ & เครื่องดื่ม (9 เมนู — แยกเครื่องดื่มกับขนมชัดเจน)
  { foodId: 'drink_water', nameTh: 'น้ำแร่ธรรมชาติเย็นเจี๊ยบ', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 20, hungerRestore: 2, thirstRestore: 65, isDrink: true, energyRestore: 10, healthDelta: 2, happinessDelta: 1 },
  { foodId: 'drink_thai_tea', nameTh: 'ชาไทยเย็นหวานน้อยชาตรามือ', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 55, hungerRestore: 8, thirstRestore: 48, isDrink: true, energyRestore: 24, healthDelta: -1, happinessDelta: 7 },
  { foodId: 'drink_coffee', nameTh: 'กาแฟเย็นอเมซอน เอสเปรสโซ่', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 65, hungerRestore: 6, thirstRestore: 44, isDrink: true, energyRestore: 34, healthDelta: 0, happinessDelta: 5 },
  { foodId: 'drink_boba', nameTh: 'ชานมไข่มุกบราวน์ชูการ์ไต้หวัน', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 95, hungerRestore: 18, thirstRestore: 42, isDrink: true, energyRestore: 26, healthDelta: -2, happinessDelta: 9 },
  { foodId: 'drink_matcha', nameTh: 'มัทฉะลาเต้เกรดพิธีการอุจิ', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 165, hungerRestore: 10, thirstRestore: 46, isDrink: true, energyRestore: 36, healthDelta: 3, happinessDelta: 8 },
  { foodId: 'drink_specialty', nameTh: 'Dirty Coffee เมล็ดคั่วกลางทองหล่อ', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 155, hungerRestore: 8, thirstRestore: 38, isDrink: true, energyRestore: 42, healthDelta: 1, happinessDelta: 8 },
  { foodId: 'drink_acai', nameTh: 'อาซาอิโบลว์เบอร์รีกราโนล่า', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 235, hungerRestore: 42, thirstRestore: 12, isDrink: false, energyRestore: 28, healthDelta: 5, happinessDelta: 8 },
  { foodId: 'drink_shibuya_toast', nameTh: 'ฮันนี่โทสต์ไอศกรีมวานิลลา', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 245, hungerRestore: 44, thirstRestore: 0, isDrink: false, energyRestore: 24, healthDelta: -2, happinessDelta: 12 },
  { foodId: 'drink_croissant', nameTh: 'ครัวซองต์เนยฝรั่งเศส + อเมริกาโน่', categoryId: 'cafe', categoryTh: 'คาเฟ่ & ชานม', priceThb: 185, hungerRestore: 34, thirstRestore: 32, isDrink: true, energyRestore: 32, healthDelta: 1, happinessDelta: 9 },

  // 4. หมูกระทะ/ชาบู/ปิ้งย่าง (8 เมนู)
  { foodId: 'food_mookata', nameTh: 'หมูกระทะบุฟเฟต์เตาถ่านริมถนน', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 299, hungerRestore: 88, thirstRestore: 10, energyRestore: 26, healthDelta: -1, happinessDelta: 13 },
  { foodId: 'food_suki_tee_noi', nameTh: 'สุกี้ชาบูบุฟเฟต์เปิดโต้รุ่ง', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 276, hungerRestore: 86, thirstRestore: 18, energyRestore: 24, healthDelta: 1, happinessDelta: 12 },
  { foodId: 'food_mala_hotpot', nameTh: 'หม่าล่าหม้อไฟสายพานห้วยขวาง', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 389, hungerRestore: 85, thirstRestore: 16, energyRestore: 25, healthDelta: -1, happinessDelta: 13 },
  { foodId: 'food_korean_bbq', nameTh: 'ปิ้งย่างเกาหลีหมูสามชั้นดรายเอจ', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 499, hungerRestore: 92, thirstRestore: 6, energyRestore: 28, healthDelta: 0, happinessDelta: 14 },
  { foodId: 'food_shabu_wagyu', nameTh: 'ชาบูเนื้อวากิวญี่ปุ่น + ซูชิไม่อั้น', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 799, hungerRestore: 96, thirstRestore: 18, energyRestore: 32, healthDelta: 2, happinessDelta: 16 },
  { foodId: 'food_seafood_buffet', nameTh: 'บุฟเฟต์ซีฟู้ดกุ้งแม่น้ำเผาปูไข่ดอง', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 899, hungerRestore: 98, thirstRestore: 10, energyRestore: 34, healthDelta: 2, happinessDelta: 17 },
  { foodId: 'food_yakiniku_a5', nameTh: 'ยากินิกุเนื้อโกเบ A5 เตาถ่านบินโจตัน', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 1490, hungerRestore: 100, thirstRestore: 8, energyRestore: 36, healthDelta: 3, happinessDelta: 19 },
  { foodId: 'food_dimsum_hotel', nameTh: 'บุฟเฟต์ติ่มซำเป็ดปักกิ่งโรงแรม 5 ดาว', categoryId: 'buffet', categoryTh: 'หมูกระทะ/ชาบู', priceThb: 1290, hungerRestore: 96, thirstRestore: 20, energyRestore: 34, healthDelta: 3, happinessDelta: 18 },

  // 5. อาหารคลีน & นานาชาติ (8 เมนู)
  { foodId: 'food_chicken_clean', nameTh: 'อกไก่ซูวีควินัว + อะโวคาโด', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 165, hungerRestore: 56, thirstRestore: 4, energyRestore: 26, healthDelta: 6, happinessDelta: 5 },
  { foodId: 'food_salmon_poke', nameTh: 'แซลมอนโปเกะโบลว์ซอสยูซุ', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 285, hungerRestore: 64, thirstRestore: 8, energyRestore: 28, healthDelta: 7, happinessDelta: 9 },
  { foodId: 'food_ramen', nameTh: 'ทงคตสึราเมนหมูชาชูเบิร์นไฟ', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 260, hungerRestore: 72, thirstRestore: 18, energyRestore: 24, healthDelta: 1, happinessDelta: 11 },
  { foodId: 'food_salmon_don', nameTh: 'ข้าวหน้าแซลมอนอิกุระสดนอร์เวย์', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 390, hungerRestore: 76, thirstRestore: 4, energyRestore: 28, healthDelta: 6, happinessDelta: 13 },
  { foodId: 'food_burger_wagyu', nameTh: 'ดับเบิลวากิวชีสเบอร์เกอร์ทรัฟเฟิล', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 340, hungerRestore: 78, thirstRestore: 0, energyRestore: 26, healthDelta: -1, happinessDelta: 12 },
  { foodId: 'food_truffle_pasta', nameTh: 'พาสต้าเส้นสดซอสครีมเห็ดทรัฟเฟิลดำ', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 490, hungerRestore: 74, thirstRestore: 2, energyRestore: 26, healthDelta: 2, happinessDelta: 14 },
  { foodId: 'food_neapolitan_pizza', nameTh: 'พิซซ่าเตาถ่านอิตาเลียนพาร์มาแฮม', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 450, hungerRestore: 80, thirstRestore: 0, energyRestore: 25, healthDelta: 0, happinessDelta: 13 },
  { foodId: 'food_steak_ribeye', nameTh: 'สเต๊กเนื้อริบอายออสเตรเลียดรายเอจ', categoryId: 'healthy', categoryTh: 'อาหารคลีน/ญี่ปุ่น', priceThb: 980, hungerRestore: 88, thirstRestore: 4, energyRestore: 34, healthDelta: 4, happinessDelta: 16 },

  // 6. มิชลิน & ไฟน์ไดนิ่ง (6 เมนู)
  { foodId: 'food_rooftop_course', nameTh: 'ดินเนอร์รูฟท็อปวิวแม่น้ำเจ้าพระยา 5 คอร์ส', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 3200, hungerRestore: 95, thirstRestore: 24, energyRestore: 38, healthDelta: 5, happinessDelta: 22 },
  { foodId: 'food_omakase', nameTh: 'โอมากาเสะเชฟญี่ปุ่น 18 คำ ทองหล่อ', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 4500, hungerRestore: 100, thirstRestore: 18, energyRestore: 42, healthDelta: 6, happinessDelta: 24 },
  { foodId: 'food_michelin_thai', nameTh: 'ไฟน์ไดนิ่งอาหารไทยมิชลิน 2 ดาว', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 6800, hungerRestore: 100, thirstRestore: 20, energyRestore: 45, healthDelta: 7, happinessDelta: 26 },
  { foodId: 'food_french_michelin', nameTh: 'กูร์เมต์ฝรั่งเศสฟัวกราส์ & คาเวียร์', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 9500, hungerRestore: 100, thirstRestore: 22, energyRestore: 48, healthDelta: 7, happinessDelta: 28 },
  { foodId: 'food_kobe_teppan', nameTh: 'เทปันยากิเนื้อโกเบ A5 & ล็อบสเตอร์แคนาดา', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 12000, hungerRestore: 100, thirstRestore: 18, energyRestore: 50, healthDelta: 8, happinessDelta: 30 },
  { foodId: 'food_vip_chef_table', nameTh: 'Private Chef Table โอมากาเสะทูน่าบลูฟิน + แชมเปญ', categoryId: 'fine_dining', categoryTh: 'มิชลิน/โอมากาเสะ', priceThb: 18500, hungerRestore: 100, thirstRestore: 30, energyRestore: 55, healthDelta: 8, happinessDelta: 35 },
];
