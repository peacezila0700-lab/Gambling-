export interface EndingDef {
  endingId: string;
  badgeTh: string;
  titleTh: string;
  descTh: string;
  categoryTh: string;
  colorClass: string;
}

export const ENDINGS_CATALOG: readonly EndingDef[] = [
  // Legendary & Wealth Endings
  { endingId: 'billionaire', badgeTh: 'LEGENDARY', titleTh: 'มหาเศรษฐีพันล้านระดับประเทศ', descTh: 'คุณสร้างอาณาจักรทรัพย์สินเกิน ฿1,000,000,000 ขึ้นแท่นเจ้าสัวแห่งมหานคร', categoryTh: 'ตำนานความมั่งคั่ง', colorClass: 'text-amber-400' },
  { endingId: 'real_estate_mogul', badgeTh: 'LEGENDARY', titleTh: 'ราชันย์อสังหาริมทรัพย์ริมอ่าว', descTh: 'ครอบครองคฤหาสน์และอสังหาริมทรัพย์หรูครบทุกทำเลทอง', categoryTh: 'ตำนานความมั่งคั่ง', colorClass: 'text-amber-300' },
  { endingId: 'supercar_collector', badgeTh: 'EPIC', titleTh: 'นักสะสมซูเปอร์คาร์ระดับโลก', descTh: 'โรงรถส่วนตัวของคุณเต็มไปด้วยรถหรูและไฮเปอร์คาร์เกิน 10 คัน', categoryTh: 'ตำนานความมั่งคั่ง', colorClass: 'text-cyan-400' },
  { endingId: 'watch_connoisseur', badgeTh: 'EPIC', titleTh: 'เจ้าพ่อนาฬิกาหรูสวิส', descTh: 'สะสมเรือนเวลาระดับ Haute Horlogerie มูลค่าหลายสิบล้านบาท', categoryTh: 'ตำนานความมั่งคั่ง', colorClass: 'text-yellow-300' },
  { endingId: 'fashion_icon', badgeTh: 'EPIC', titleTh: 'ไอคอนสตรีทแฟชั่นแห่งกรุงเทพฯ', descTh: 'เสน่ห์ Drip เต็มพิกัด แบรนด์ระดับโลกส่งคอลเลกชันมาให้ใส่ก่อนใคร', categoryTh: 'ชื่อเสียงและไลฟ์สไตล์', colorClass: 'text-purple-400' },

  // Career & Education Endings
  { endingId: 'tech_unicorn', badgeTh: 'GREAT', titleTh: 'ผู้ก่อตั้งเทคยูนิคอร์น AI', descTh: 'จากสายโค้ดดิ้งสู่ CTO/CEO ผู้ขับเคลื่อนเศรษฐกิจดิจิทัลไทย', categoryTh: 'สายอาชีพ', colorClass: 'text-sky-400' },
  { endingId: 'wallstreet_bkk', badgeTh: 'GREAT', titleTh: 'พ่อมดการเงินแห่งสาทร', descTh: 'บริหารกองทุนและพอร์ตการลงทุนจนขึ้นแท่นผู้ทรงอิทธิพลในตลาดทุน', categoryTh: 'สายอาชีพ', colorClass: 'text-emerald-400' },
  { endingId: 'master_surgeon', badgeTh: 'GREAT', titleTh: 'ศัลยแพทย์มือหนึ่งแห่งยุค', descTh: 'ช่วยเหลือชีวิตผู้คนมากมายและได้รับความเคารพสูงสุดในวงการแพทย์', categoryTh: 'สายอาชีพ', colorClass: 'text-teal-400' },
  { endingId: 'asia_superstar', badgeTh: 'GREAT', titleTh: 'ซูเปอร์สตาร์ขวัญใจมหาชน', descTh: 'ป้ายบิลบอร์ดทั่วเมืองและสื่อทุกสำนักเต็มไปด้วยผลงานของคุณ', categoryTh: 'ชื่อเสียงและไลฟ์สไตล์', colorClass: 'text-pink-400' },
  { endingId: 'legal_titan', badgeTh: 'GREAT', titleTh: 'ตุลาการและนักกฎหมายทรงเกียรติ', descTh: 'ยึดมั่นความยุติธรรมจนได้รับตำแหน่งระดับสูงของประเทศ', categoryTh: 'สายอาชีพ', colorClass: 'text-indigo-400' },
  { endingId: 'aviation_captain', badgeTh: 'GREAT', titleTh: 'กัปตันสายการบินผู้ท่องโลก', descTh: 'บินข้ามทวีปอย่างสง่างามและมีชีวิตอิสระเต็มที่', categoryTh: 'สายอาชีพ', colorClass: 'text-blue-400' },
  { endingId: 'culinary_king', badgeTh: 'GREAT', titleTh: 'เจ้าพ่อเครือร้านอาหารไทย', descTh: 'ขยายสาขาร้านอาหารและคาเฟ่จนโด่งดังไปทั่วทุกย่าน', categoryTh: 'สายอาชีพ', colorClass: 'text-orange-400' },
  { endingId: 'esports_champion', badgeTh: 'GREAT', titleTh: 'แชมป์โลกอีสปอร์ตระดับตำนาน', descTh: 'คว้าถ้วยรางวัลระดับนานาชาติและสร้างชื่อเสียงให้วงการเกมไทย', categoryTh: 'ชื่อเสียงและไลฟ์สไตล์', colorClass: 'text-violet-400' },
  { endingId: 'scholar_polymath', badgeTh: 'GREAT', titleTh: 'ปราชญ์รอบรู้พหุปริญญา', descTh: 'เรียนจบหลากหลายสาขาวิชาและเป็นอาจารย์ต้นแบบของคนรุ่นใหม่', categoryTh: 'การศึกษา', colorClass: 'text-cyan-300' },

  // Balanced & Happy Life Endings (User requested satisfying Happy Endings!)
  { endingId: 'happy_retire_wealth', badgeTh: 'HAPPY ENDING', titleTh: 'เกษียณสุขสำราญริมชายหาดไมอามี่', descTh: 'คุณวางมือจากงานหนัก ใช้ชีวิตเรียบหรูริมทะเลอย่างมีความสุขและสุขภาพดี', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-emerald-400' },
  { endingId: 'happy_middle_class', badgeTh: 'HAPPY ENDING', titleTh: 'ชีวิตพอเพียงที่ลงตัวและอบอุ่น', descTh: 'มีบ้านน่าอยู่ มีเงินออมมั่นคง ไร้หนี้สิน และได้กินของอร่อยทุกวัน', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-green-400' },
  { endingId: 'happy_self_made', badgeTh: 'HAPPY ENDING', titleTh: 'ตำนานสายสู้ชีวิตพลิกชะตา', descTh: 'เริ่มต้นจากเงินหลักพันแต่สู้ไม่ถอยจนสร้างฐานะมั่นคงได้ด้วยสองมือ', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-lime-400' },
  { endingId: 'happy_foodie', badgeTh: 'HAPPY ENDING', titleTh: 'นักชิมระดับตำนานทั่วพระนคร', descTh: 'ลิ้มลองตั้งแต่มาม่ายันโอมากาเสะมิชลิน มีความสุขกับทุกมื้อในชีวิต', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-amber-300' },
  { endingId: 'happy_minimalist', badgeTh: 'HAPPY ENDING', titleTh: 'อิสรภาพทางการเงินสายมินิมอล', descTh: 'เลือกใช้ชีวิตเรียบง่าย ไม่ยึดติดวัตถุ แต่เต็มเปี่ยมด้วยเวลาและรอยยิ้ม', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-teal-300' },
  { endingId: 'happy_beach_bum', badgeTh: 'HAPPY ENDING', titleTh: 'ราชาชิลล์ริมอ่าว', descTh: 'ใช้เวลาทุกเย็นชมพระอาทิตย์ตกและขับรถรับลมทะเลอย่างสบายใจ', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-sky-300' },
  { endingId: 'happy_family_man', badgeTh: 'HAPPY ENDING', titleTh: 'เสาหลักที่อบอุ่นของครอบครัว', descTh: 'ดูแลบ้านและคนรอบข้างอย่างดีเยี่ยมจนเป็นที่รักของทุกคน', categoryTh: 'ชีวิตแสนสุข', colorClass: 'text-rose-300' },
  { endingId: 'happy_night_racer', badgeTh: 'HAPPY ENDING', titleTh: 'ตำนานนักซิ่งแสงสีนีออน', descTh: 'ครองถนนสายดึกทั่วเมืองกรุงเทพ-ไมอามี่โดยไม่เคยโดนจับสักครั้ง', categoryTh: 'ชื่อเสียงและไลฟ์สไตล์', colorClass: 'text-fuchsia-400' },

  // Drama, Risk & Bad Endings (Only triggered by genuine financial ruin or 0 HP — NEVER unfair tilt!)
  { endingId: 'street_survivor', badgeTh: 'SURVIVOR', titleTh: 'ผู้รอดชีวิตแห่งมหานคร', descTh: 'ผ่านมรสุมชีวิตและการเงินอย่างหนักหน่วงแต่ยังคงยืนหยัดอยู่ได้', categoryTh: 'บทเรียนชีวิต', colorClass: 'text-slate-300' },
  { endingId: 'burnout_recovery', badgeTh: 'LESSON', titleTh: 'หยุดพักจากภาวะหมดไฟ', descTh: 'ทำงานหนักจนลืมดูแลตัวเอง ถึงเวลาต้องหันกลับมาพักผ่อนฟื้นฟูใจ', categoryTh: 'บทเรียนชีวิต', colorClass: 'text-orange-300' },
  { endingId: 'tax_audit', badgeTh: 'WARNING', titleTh: 'โดนภาษีย้อนหลังมหาโหด', descTh: 'รายได้พุ่งแต่จัดการภาษีผิดพลาด ต้องขายทรัพย์สินมาเคลียร์บัญชี', categoryTh: 'บทเรียนชีวิต', colorClass: 'text-yellow-500' },
  { endingId: 'most_wanted_legend', badgeTh: 'OUTLAW', titleTh: 'จอมโจร 5 ดาวหนีข้ามประเทศ', descTh: 'ซิ่งหนีตำรวจจนกลายเป็นข่าวใหญ่และต้องหลบหนีไปตั้งตัวต่างแดน', categoryTh: 'เส้นทางสีเทา', colorClass: 'text-rose-400' },
  { endingId: 'prison_sentence', badgeTh: 'ARRESTED', titleTh: 'หมดอิสรภาพในเรือนจำกลาง', descTh: 'สะสมคดีและฝ่าฝืนกฎหมายจนถูกศาลตัดสินจำคุกหลายปี', categoryTh: 'เส้นทางสีเทา', colorClass: 'text-red-400' },
  { endingId: 'bankrupt', badgeTh: 'BANKRUPT', titleTh: 'ล้มละลายหนี้ท่วมหัว', descTh: 'บริหารเงินผิดพลาดจนหนี้สินเกินกำลังและถูกศาลสั่งล้มละลาย', categoryTh: 'จุดจบทางการเงิน', colorClass: 'text-rose-500' },
  { endingId: 'loan_shark_exec', badgeTh: 'DANGER', titleTh: 'โดนแก๊งเงินกู้นอกระบบยึดทรัพย์หมดตัว', descTh: 'ผิดนัดชำระหนี้นอกระบบเกินกำหนดจนถูกยึดทรัพย์สินทั้งหมด', categoryTh: 'จุดจบทางการเงิน', colorClass: 'text-red-500' },
  { endingId: 'health_collapse', badgeTh: 'GAME OVER', titleTh: 'ร่างกายทรุดหนักจนจากไป', descTh: 'ปล่อยให้สุขภาพลดเหลือ 0 โดยไม่ได้พักผ่อนหรือดูแลร่างกาย', categoryTh: 'สุขภาพ', colorClass: 'text-red-600' },
];
