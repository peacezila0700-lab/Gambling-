import {
  BitLifeDramaChoice,
  BitLifeDramaEvent,
  DelayedConsequence,
  GameState,
  LifeTimelineEntry,
  NpcRelationship,
} from '../types/game';
import { saveGameState } from '../state/gameState';
import { gainSkillXp } from './skillsSystem';

export interface DramaEventTemplate {
  templateId: string;
  category: BitLifeDramaEvent['category'];
  icon: string;
  titleTh: string;
  bodyTh: string;
  /** Optional contextual filter — higher weight returned when state matches */
  condition?: (state: GameState) => boolean;
  choices: BitLifeDramaChoice[];
}

export const THAI_DRAMA_TEMPLATES: readonly DramaEventTemplate[] = [
  // ===================== CAREER / OFFICE POLITICS (6) =====================
  {
    templateId: 'car_boss_credit',
    category: 'career',
    icon: '💼',
    titleTh: 'หัวหน้าเคลมผลงานโปรเจกต์ไปพรีเซนต์!',
    bodyTh: 'เมื่อคืนคุณปั่นสไลด์ถึงตี 3 แต่เช้านี้หัวหน้าเอาชื่อตัวเองขึ้นปกนำเสนอบอร์ดบริหารคนเดียว เพื่อนร่วมทีมส่งแชทถามว่าคุณจะเอาไงต่อ',
    condition: (s) => s.career !== null,
    choices: [
      {
        choiceId: 'confront',
        labelTh: 'ส่งอีเมลแนบหลักฐาน CC ผู้บริหารระดับสูง',
        hintTh: 'ชื่อเสียง +5 · เครียด +10 · มีผลตามหลัง 2 วัน',
        reputationDelta: 5,
        stressDelta: 10,
        npcId: 'boss_somchai',
        npcNameTh: 'พี่สมชาย (หัวหน้า)',
        npcRoleTh: 'หัวหน้าแผนก',
        npcEmoji: '👔',
        npcTrustDelta: -20,
        npcGrudgeDelta: 30,
        outcomeTh: 'คุณยื่นหลักฐานแบบนิ่งๆ กลางกลุ่มแชท บอร์ดเริ่มจำชื่อคุณได้แล้ว',
        delayed: {
          delayDays: 2,
          titleTh: 'ผลพวงดราม่าออฟฟิศ',
          detailTh: 'VP เรียกคุยส่วนตัวและมอบโบนัสโปรเจกต์ให้คุณแทนหัวหน้า!',
          icon: '🏆',
          bankDelta: 12000,
          reputationDelta: 6,
          happinessDelta: 10,
        },
      },
      {
        choiceId: 'swallow',
        labelTh: 'ยิ้มสู้ เก็บเงียบไว้เอาใจหัวหน้า',
        hintTh: 'ความสุข -8 · เครียด +12 · หัวหน้าไว้ใจขึ้น',
        happinessDelta: -8,
        stressDelta: 12,
        npcId: 'boss_somchai',
        npcNameTh: 'พี่สมชาย (หัวหน้า)',
        npcRoleTh: 'หัวหน้าแผนก',
        npcEmoji: '👔',
        npcTrustDelta: 15,
        npcGrudgeDelta: -10,
        outcomeTh: 'คุณยอมกลืนความเจ็บใจไว้ หัวหน้าตบบ่าบอกว่า "ไว้พี่ดันน้องรอบหน้า"',
      },
      {
        choiceId: 'side_hustle',
        labelTh: 'แอบเอาโนว์ฮาวไปรับงานนอก',
        hintTh: 'เงินสด +฿4,500 · Coding +8 XP · เครียด +6',
        cashDelta: 4500,
        skillKey: 'coding',
        skillXpDelta: 8,
        stressDelta: 6,
        outcomeTh: 'คุณไม่เสียเวลาง้อใคร เปลี่ยนสกิลเป็นรายได้เข้ากระเป๋าตัวเองแทน',
      },
    ],
  },
  {
    templateId: 'car_ot_weekend',
    category: 'career',
    icon: '⏰',
    titleTh: 'รุ่นพี่ชวนอยู่ OT ด่วนแลกค่าจ้าง 2 เท่า',
    bodyTh: 'วันหยุดแท้ๆ แต่ลูกค้าต่างชาติเร่งสเปกก่อนเที่ยงคืน รุ่นพี่บอกว่าถ้าช่วยทันจะจ่ายพิเศษให้เลย',
    choices: [
      {
        choiceId: 'work_ot',
        labelTh: 'ลุย OT เต็มข้อ คว้าเงินด่วน',
        hintTh: 'เงินโอน +฿5,500 · พลัง -18 · เครียด +10',
        bankDelta: 5500,
        energyDelta: -18,
        stressDelta: 10,
        reputationDelta: 3,
        outcomeTh: 'งานปิดทันเส้นตาย! เงิน OT เด้งเข้าบัญชีพร้อมคำชมจากทีม',
      },
      {
        choiceId: 'decline_rest',
        labelTh: 'ปฏิเสธสุภาพ ขอพักฟื้นร่างกาย',
        hintTh: 'พลังงาน +12 · เครียด -12 · ความสุข +8',
        energyDelta: 12,
        stressDelta: -12,
        happinessDelta: 8,
        outcomeTh: 'คุณปิดโน้ตบุ๊กแล้วไปนอนชาร์จแบต สมองโล่งขึ้นเยอะ',
      },
    ],
  },
  {
    templateId: 'car_headhunter',
    category: 'career',
    icon: '📩',
    titleTh: 'Headhunter ทักมาชวนย้ายสายแบบลับๆ',
    bodyTh: 'บริษัทคู่แข่งย่านสาทรส่งข้อความผ่าน LinkedIn เสนอค่าตัวปรึกษาพิเศษช่วงสุดสัปดาห์',
    choices: [
      {
        choiceId: 'interview',
        labelTh: 'ไปสัมภาษณ์เช็กเรตติ้งตัวเอง',
        hintTh: 'Charisma +8 XP · ฉลาด +2 · อาจมีดีลใหญ่ตามมา',
        skillKey: 'charisma',
        skillXpDelta: 8,
        smartsDelta: 2,
        delayed: {
          delayDays: 3,
          titleTh: 'ค่าจ้างที่ปรึกษาโปรเจกต์สั้น',
          detailTh: 'บริษัทคู่แข่งประทับใจมาก จ้างคุณเป็นฟรีแลนซ์เสริม!',
          icon: '💵',
          bankDelta: 15000,
          reputationDelta: 4,
        },
        outcomeTh: 'บทสนทนาราบรื่นสุดๆ คุณเพิ่งรู้ว่าตัวเองมูลค่าสูงกว่าที่คิด',
      },
      {
        choiceId: 'stay_loyal',
        labelTh: 'ตอบปฏิเสธ มุ่งมั่นกับเส้นทางปัจจุบัน',
        hintTh: 'ความเครียด -5 · ความมั่นใจเพิ่มขึ้น',
        stressDelta: -5,
        happinessDelta: 4,
        outcomeTh: 'คุณเลือกโฟกัสกับเป้าหมายตรงหน้าไม่วอกแวก',
      },
    ],
  },
  {
    templateId: 'car_coworker_borrow',
    category: 'career',
    icon: '🙏',
    titleTh: 'เพื่อนร่วมงานขอยืมเงิน ฿3,000 อ้างลูกป่วย',
    bodyTh: 'เพื่อนโต๊ะข้างๆ ทำหน้าซีดมาก เดินมากระซิบขอยืมเงินจ่ายค่ารักษาแล้วบอกเงินเดือนออกจะคืนทันที',
    choices: [
      {
        choiceId: 'lend',
        labelTh: 'โอนช่วยเต็มจำนวน ฿3,000',
        hintTh: 'เงินสด -฿3,000 · ชื่อเสียง +4 · ลุ้นคืนเงินใน 4 วัน',
        cashDelta: -3000,
        reputationDelta: 4,
        npcId: 'coworker_mink',
        npcNameTh: 'มิ้งค์ (เพื่อนร่วมทีม)',
        npcRoleTh: 'เพื่อนร่วมงาน',
        npcEmoji: '🧑',
        npcTrustDelta: 28,
        outcomeTh: 'มิ้งค์ยกมือไหว้ขอบคุณน้ำตาคลอ หวังว่าจะคืนตรงนัดนะ...',
        delayed: {
          delayDays: 4,
          titleTh: 'มิ้งค์โอนคืนเงินพร้อมดอกน้ำใจ!',
          detailTh: 'เธอโอนคืน ฿3,500 พร้อมขนมเจ้าดังตอบแทนน้ำใจ',
          icon: '🫶',
          bankDelta: 3500,
          happinessDelta: 8,
        },
      },
      {
        choiceId: 'partial',
        labelTh: 'ช่วยเท่าที่ไหว ฿800 แบบไม่เดือดร้อนตัวเอง',
        hintTh: 'เงินสด -฿800 · ความสัมพันธ์กลางๆ',
        cashDelta: -800,
        npcId: 'coworker_mink',
        npcNameTh: 'มิ้งค์ (เพื่อนร่วมทีม)',
        npcRoleTh: 'เพื่อนร่วมงาน',
        npcEmoji: '🧑',
        npcTrustDelta: 10,
        outcomeTh: 'คุณยื่นให้ตามกำลัง มิ้งค์เข้าใจและขอบคุณจากใจ',
      },
      {
        choiceId: 'refuse',
        labelTh: 'ปฏิเสธตรงๆ ช่วงนี้ต้องเซฟเงินเหมือนกัน',
        hintTh: 'ไม่เสียเงิน · เครียด +3 · อาจโดนแอบหมั่นไส้',
        stressDelta: 3,
        npcId: 'coworker_mink',
        npcNameTh: 'มิ้งค์ (เพื่อนร่วมทีม)',
        npcRoleTh: 'เพื่อนร่วมงาน',
        npcEmoji: '🧑',
        npcTrustDelta: -12,
        npcGrudgeDelta: 15,
        outcomeTh: 'บรรยากาศที่โต๊ะทำงานเงียบลงไปพักใหญ่ แต่เงินในกระเป๋ายังปลอดภัย',
      },
    ],
  },
  {
    templateId: 'car_client_dinner',
    category: 'career',
    icon: '🍷',
    titleTh: 'ลูกค้าชวนกินข้าวเลี้ยงปิดดีลที่ทองหล่อ',
    bodyTh: 'หลังเลิกงานลูกค้า VIP ชวนต่อร้านหรูย่านทองหล่อ ถ้าปิดดีลได้มีลุ้นคอมมิชชันก้อนโต',
    choices: [
      {
        choiceId: 'host',
        labelTh: 'ออกหน้าดูแลบิลเอง ฿2,500 โชว์ป๋า',
        hintTh: 'เงินสด -฿2,500 · Charisma +10 XP · รอคอมมิชชัน',
        cashDelta: -2500,
        skillKey: 'charisma',
        skillXpDelta: 10,
        reputationDelta: 5,
        delayed: {
          delayDays: 2,
          titleTh: 'ลูกค้าเซ็นสัญญาเรียบร้อย!',
          detailTh: 'ค่าคอมมิชชันโอนเข้าบัญชีแล้ว +฿14,000',
          icon: '🎉',
          bankDelta: 14000,
          happinessDelta: 12,
        },
        outcomeTh: 'ลูกค้ายิ้มกว้างชื่นชมความเป็นมืออาชีพของคุณ',
      },
      {
        choiceId: 'split',
        labelTh: 'ชวนคุยงานพอหอมปากหอมคอ แยกบิลสุภาพ',
        hintTh: 'ไม่เจ็บตัว · ความฉลาด +2',
        smartsDelta: 2,
        stressDelta: -4,
        outcomeTh: 'คุยงานชัดเจน ไม่เสียเงินเกินงบ และกลับบ้านนอนเร็ว',
      },
    ],
  },
  {
    templateId: 'car_office_gossip',
    category: 'career',
    icon: '🗣️',
    titleTh: 'กลุ่มไลน์ลับในออฟฟิศกำลังนินทาผู้บริหาร',
    bodyTh: 'เพื่อนส่งมีมล้อเลียนเจ้าของบริษัทเข้ามาในแชท แล้วแท็กถามความเห็นคุณ',
    choices: [
      {
        choiceId: 'ignore',
        labelTh: 'อ่านแล้วไม่ตอบ ปิดแจ้งเตือนเงียบๆ',
        hintTh: 'ปลอดภัยสุด · ความฉลาด +2',
        smartsDelta: 2,
        stressDelta: -3,
        outcomeTh: 'สติคือสิ่งสำคัญสุดในดราม่าแชทกลุ่ม รอดตัวไปอย่างสวยงาม',
      },
      {
        choiceId: 'join_meme',
        labelTh: 'ส่งสติกเกอร์ขำกลิ้งร่วมวงไปด้วย',
        hintTh: 'ความสุข +6 · เสี่ยงแชทหลุดใน 3 วัน',
        happinessDelta: 6,
        delayed: {
          delayDays: 3,
          titleTh: 'แชทหลุดถึงฝ่าย HR!',
          detailTh: 'โดนตักเตือนเป็นลายลักษณ์อักษรและหักโบนัสเล็กน้อย',
          icon: '⚠️',
          reputationDelta: -6,
          stressDelta: 14,
          cashDelta: -2000,
        },
        outcomeTh: 'ฮากระจายทั้งกรุ๊ป... แต่รู้สึกเสียวหลังแปลกๆ',
      },
    ],
  },

  // ===================== FAMILY & RELATIVES (6) =====================
  {
    templateId: 'fam_mom_call',
    category: 'family',
    icon: '📞',
    titleTh: 'แม่โทรมาจากต่างจังหวัด ถามว่าเหนื่อยไหม',
    bodyTh: 'เสียงแม่ดูเป็นห่วง บอกว่าช่วงนี้ค่าใช้จ่ายที่บ้านตึงมือนิดหน่อย แต่ไม่อยากรบกวนลูกถ้าลูกยังลำบาก',
    choices: [
      {
        choiceId: 'send_home',
        labelTh: 'โอนให้แม่ ฿3,500 บอกลูกสบายดี',
        hintTh: 'เงินสด -฿3,500 · ความสุข +15 · เครียด -15',
        cashDelta: -3500,
        happinessDelta: 15,
        stressDelta: -15,
        reputationDelta: 4,
        npcId: 'mom_malee',
        npcNameTh: 'แม่มาลี',
        npcRoleTh: 'ครอบครัว',
        npcEmoji: '👩',
        npcTrustDelta: 25,
        outcomeTh: 'แม่เสียงสั่นด้วยความดีใจ อวยพรให้ลูกโชคดีเจริญรุ่งเรือง',
      },
      {
        choiceId: 'talk_warm',
        labelTh: 'คุยให้กำลังใจนานๆ แล้วสัญญาจะกลับไปเยี่ยม',
        hintTh: 'ความสุข +10 · เครียด -10 · ไม่เสียเงิน',
        happinessDelta: 10,
        stressDelta: -10,
        npcId: 'mom_malee',
        npcNameTh: 'แม่มาลี',
        npcRoleTh: 'ครอบครัว',
        npcEmoji: '👩',
        npcTrustDelta: 8,
        outcomeTh: 'คุยกันแค่ 15 นาที แต่ใจที่เหนื่อยมาทั้งสัปดาห์เบาขึ้นมาก',
      },
    ],
  },
  {
    templateId: 'fam_uncle_ponzi',
    category: 'family',
    icon: '🤑',
    titleTh: 'ลุงทักไลน์ชวนลงหุ้น "ฟาร์มเห็ดการันตีกำไร 30%/เดือน"',
    bodyTh: 'ลุงส่งรูปสลิปปลอมตัดต่อมาเป็นปึก บอกคนกันเองเลยแบ่งโควตาให้ลงสัก ฿15,000',
    choices: [
      {
        choiceId: 'decline_warn',
        labelTh: 'ปฏิเสธสุภาพพร้อมเตือนลุงเรื่องแชร์ลูกโซ่',
        hintTh: 'ความฉลาด +4 · ปกป้องเงินตัวเองสำเร็จ',
        smartsDelta: 4,
        stressDelta: 4,
        npcId: 'uncle_chai',
        npcNameTh: 'ลุงชัย',
        npcRoleTh: 'ญาติผู้ใหญ่',
        npcEmoji: '👴',
        npcGrudgeDelta: 10,
        outcomeTh: 'ลุงแอบงอนนิดหน่อย แต่คุณรอดจากกับดักทางการเงินได้อย่างฉลาด',
      },
      {
        choiceId: 'invest_gamble',
        labelTh: 'เกรงใจลุง ลองลงไป ฿10,000',
        hintTh: 'เงินสด -฿10,000 · เสี่ยงโดนปิดเว็บหนี',
        cashDelta: -10000,
        stressDelta: 10,
        delayed: {
          delayDays: 3,
          titleTh: 'เว็บฟาร์มเห็ดบินหนีแล้ว!',
          detailTh: 'ลุงโทรมาบ่นน้ำตาคลอ เงินที่ลงไปหายวับแทบทั้งหมด',
          icon: '📉',
          stressDelta: 18,
          happinessDelta: -14,
          smartsDelta: 5,
        },
        outcomeTh: 'ลุงส่งกราฟปลอมมาให้ดูพร้อมบอกรออีก 3 วันเงินจะเข้า...',
      },
    ],
  },
  {
    templateId: 'fam_sibling_laptop',
    category: 'family',
    icon: '💻',
    titleTh: 'น้องชายขอเงินซ่อมโน้ตบุ๊กใกล้สอบไฟนอล',
    bodyTh: 'จอน้องดับกลางดึกก่อนส่งโปรเจกต์ ค่าซ่อมร้านซ่อมบอกประมาณ ฿2,800',
    choices: [
      {
        choiceId: 'pay_repair',
        labelTh: 'ช่วยค่าซ่อมเต็มจำนวน ฿2,800',
        hintTh: 'เงินสด -฿2,800 · ความสุข +10 · ญาติรักมากขึ้น',
        cashDelta: -2800,
        happinessDelta: 10,
        npcId: 'bro_top',
        npcNameTh: 'ท็อป (น้องชาย)',
        npcRoleTh: 'ครอบครัว',
        npcEmoji: '👦',
        npcTrustDelta: 22,
        outcomeTh: 'น้องส่งงานทันเวลา สัญญาว่าเรียนจบจะเลี้ยงหมูกระทะชุดใหญ่!',
      },
      {
        choiceId: 'teach_fix',
        labelTh: 'ไปช่วยดูสายแพรซ่อมเองด้วยกัน',
        hintTh: 'Mechanics +8 XP · Coding +4 XP · เสียแค่ ฿400',
        cashDelta: -400,
        skillKey: 'mechanics',
        skillXpDelta: 8,
        happinessDelta: 8,
        outcomeTh: 'กลายเป็นแค่สายหลุด! ซ่อมเสร็จประหยัดไปได้ตั้งสองพันกว่าบาท',
      },
    ],
  },
  {
    templateId: 'fam_sunday_feast',
    category: 'family',
    icon: '🍲',
    titleTh: 'ป้าข้างบ้านแจกต้มยำกุ้งหม้อใหญ่พร้อมสูตรลับ',
    bodyTh: 'กลิ่นหอมฟุ้งไปทั้งซอย ป้าบอกว่าเห็นเราทำงานหนักเลยแบ่งให้กินให้อร่อย',
    choices: [
      {
        choiceId: 'learn_recipe',
        labelTh: 'ชวนป้าคุยขอเคล็ดลับทำต้มยำ',
        hintTh: 'Cooking +10 XP · ความสุข +8 · เครียด -8',
        skillKey: 'cooking',
        skillXpDelta: 10,
        happinessDelta: 8,
        stressDelta: -8,
        outcomeTh: 'ได้สูตรน้ำพริกเผาเด็ดระดับมิชลินติดตัวกลับบ้าน!',
      },
      {
        choiceId: 'thank_eat',
        labelTh: 'ไหว้ขอบคุณแล้วรีบกินให้อิ่มแปล้',
        hintTh: 'พลังงาน +10 · ความสุข +6',
        energyDelta: 10,
        happinessDelta: 6,
        outcomeTh: 'อร่อยจัด รสชาติบ้านๆ ที่เงินแพงแค่ไหนก็ซื้อยาก',
      },
    ],
  },
  {
    templateId: 'fam_temple_merit',
    category: 'family',
    icon: '🙏',
    titleTh: 'ญาติชวนไปทำบุญปล่อยปลาเสริมดวงการเงิน',
    bodyTh: 'ช่วงนี้ชีวิตตึงๆ ญาติบอกให้ไปทำบุญสะเดาะเคราะห์ที่วัดริมแม่น้ำเจ้าพระยา',
    choices: [
      {
        choiceId: 'go_merit',
        labelTh: 'ไปทำบุญ ฿500 ให้ใจสงบ',
        hintTh: 'เงินสด -฿500 · เครียด -18 · ความสุข +12',
        cashDelta: -500,
        stressDelta: -18,
        happinessDelta: 12,
        outcomeTh: 'นั่งฟังเสียงน้ำไหลริมเจ้าพระยาแล้วใจนิ่งสบายขึ้นจริงๆ',
      },
      {
        choiceId: 'stay_home',
        labelTh: 'ประหยัดเงิน สวดมนต์อยู่บ้านแทน',
        hintTh: 'เครียด -8 · ไม่เสียเงิน',
        stressDelta: -8,
        happinessDelta: 4,
        outcomeTh: 'ใจอยู่ที่ตัวเราเอง ไม่ต้องจ่ายแพงก็สงบได้',
      },
    ],
  },
  {
    templateId: 'fam_neighbor_parking',
    category: 'family',
    icon: '🚗',
    titleTh: 'เพื่อนบ้านจอดรถขวางหน้าบ้านอีกแล้ว!',
    bodyTh: 'เช้านี้กำลังรีบออกไปทำงาน แต่มีกระบะคันเดิมจอดแปะขวางประตูรั้วไม่ปลดเบรกมือ',
    choices: [
      {
        choiceId: 'calm_talk',
        labelTh: 'เคาะเรียกคุยดีๆ ใจเย็นเป็นน้ำ',
        hintTh: 'Charisma +6 XP · ชื่อเสียง +2 · จบสวย',
        skillKey: 'charisma',
        skillXpDelta: 6,
        reputationDelta: 2,
        stressDelta: 4,
        outcomeTh: 'เพื่อนบ้านรีบขอโทษและย้ายรถให้ แถมไม่ผูกใจเจ็บกัน',
      },
      {
        choiceId: 'honk_mad',
        labelTh: 'บีบแตรลากยาวประจานทั้งซอย!',
        hintTh: 'เครียด +12 · เพื่อนบ้านแค้นฝังหุ่น',
        stressDelta: 12,
        reputationDelta: -4,
        npcId: 'neighbor_keng',
        npcNameTh: 'เฮียเก่ง (ข้างบ้าน)',
        npcRoleTh: 'เพื่อนบ้าน',
        npcEmoji: '🧔',
        npcGrudgeDelta: 35,
        outcomeTh: 'เฮียเก่งออกมาด่ากราดก่อนยอมถอยรถให้ บรรยากาศมาคุทั้งวัน',
      },
    ],
  },

  // ===================== THAI MONEY TRAPS / DEBT / TAX (6) =====================
  {
    templateId: 'mon_sms_scam',
    category: 'money',
    icon: '📱',
    titleTh: 'สายด่วนอ้างเป็น "เจ้าหน้าที่สรรพากร" โทรมา',
    bodyTh: 'เสียงปลายสายข่มขู่ว่าคุณมีภาษีย้อนหลังต้องรีบกดลิงก์โอนยืนยันตัวตนภายใน 10 นาที ไม่งั้นอายัดบัญชี!',
    choices: [
      {
        choiceId: 'hangup',
        labelTh: 'วางสายทันที + บล็อกเบอร์มิจฉาชีพ',
        hintTh: 'ความฉลาด +4 · รอดตัวปลอดภัย 100%',
        smartsDelta: 4,
        happinessDelta: 5,
        outcomeTh: 'รู้ทันแก๊งคอลเซ็นเตอร์! เงินในบัญชียังอยู่ครบทุกบาท',
      },
      {
        choiceId: 'panic_transfer',
        labelTh: 'ตกใจกลัว รีบโอนค่าธรรมเนียมตรวจสอบ ฿6,000',
        hintTh: 'เงินโอน -฿6,000 · เครียด +25',
        bankDelta: -6000,
        stressDelta: 25,
        happinessDelta: -18,
        outcomeTh: 'โอนเสร็จสายตัดทันที... บทเรียนราคาแพงจำไปอีกนาน',
      },
    ],
  },
  {
    templateId: 'mon_loan_shark_notice',
    category: 'money',
    icon: '🦈',
    titleTh: 'แก๊งทวงหนี้ส่งพวงหรีดมาขู่หน้าปากซอย!',
    bodyTh: 'ยอดหนี้นอกระบบเริ่มบวม กลุ่มชายฉกรรจ์ขี่มอเตอร์ไซค์มาวนหน้าบ้าน พร้อมตะโกนถามเมื่อไหร่จะจ่าย',
    condition: (s) => s.bank.loanSharkDebtThb > 0,
    choices: [
      {
        choiceId: 'pay_interest',
        labelTh: 'รีบยื่นดอกเบี้ยปลอบใจ ฿4,000 ยืดเวลา',
        hintTh: 'เงินสด -฿4,000 · เครียดลดลง',
        cashDelta: -4000,
        stressDelta: -12,
        outcomeTh: 'พวกมันยอมขี่กลับไปพร้อมทิ้งคำเตือนไว้ว่าอย่าเบี้ยวอีก',
      },
      {
        choiceId: 'stand_ground',
        labelTh: 'ขู่กลับว่าจะแจ้งตำรวจ',
        hintTh: 'เครียด +18 · เสี่ยงมีเรื่องตามหลังใน 2 วัน',
        stressDelta: 18,
        wantedDelta: 0,
        delayed: {
          delayDays: 2,
          titleTh: 'โดนแอบปล่อยลมยางรถ!',
          detailTh: 'เช้ามาล้อแบนแต๊ดแต๋ต้องเสียค่าซ่อมรถ',
          icon: '💥',
          cashDelta: -3000,
          stressDelta: 12,
        },
        outcomeTh: 'พวกมันหัวเราะเยาะก่อนขับออกไปแบบไม่แคร์',
      },
    ],
  },
  {
    templateId: 'mon_credit_cashback',
    category: 'money',
    icon: '💳',
    titleTh: 'ธนาคารส่งโปรฯ อัปเกรดวงเงิน + แคชแบ็ก 5%',
    bodyTh: 'ฝ่ายบัตรเครดิตโทรเสนอแพ็กเกจสิทธิพิเศษถ้าคุณรักษาคะแนนเครดิตดีต่อเนื่อง',
    choices: [
      {
        choiceId: 'accept_smart',
        labelTh: 'รับสิทธิ์ไว้ใช้จ่ายอย่างมีวินัย',
        hintTh: 'Credit Score +15 · Smarts +2',
        creditScoreDelta: 15,
        smartsDelta: 2,
        happinessDelta: 5,
        outcomeTh: 'ประวัติการเงินดีขึ้นทันตา! ดอกเบี้ยในอนาคตถูกลงด้วย',
      },
      {
        choiceId: 'skip_promo',
        labelTh: 'ปฏิเสธ เน้นถือเงินสดสบายใจกว่า',
        hintTh: 'เครียด -4',
        stressDelta: -4,
        outcomeTh: 'ไม่มีภาระผูกพันเพิ่ม นอนหลับสบาย',
      },
    ],
  },
  {
    templateId: 'mon_lottery_vendor',
    category: 'money',
    icon: '🎟️',
    titleTh: 'ป้าขายลอตเตอรี่ทัก "เลขท้ายตรงทะเบียนรถเลยลูก"',
    bodyTh: 'ป้าเดินมาหน้าบ้านพร้อมใบสุดท้ายชุด 2 ใบ ราคา ฿200 บอกงวดนี้ดวงกำลังขึ้น',
    choices: [
      {
        choiceId: 'buy_lotto',
        labelTh: 'จัดมาลุ้นโชค ฿200',
        hintTh: 'เงินสด -฿200 · ลุ้นถูกรางวัลใน 2 วัน!',
        cashDelta: -200,
        happinessDelta: 4,
        delayed: {
          delayDays: 2,
          titleTh: 'ผลสลากกินแบ่งออกแล้ว!',
          detailTh: 'ถูกรางวัลเลขท้าย 2 ตัวเบาๆ รับเงินสดชื่นใจ +฿4,000!',
          icon: '🎊',
          cashDelta: 4000,
          happinessDelta: 14,
        },
        outcomeTh: 'เก็บใบสลากใส่กระเป๋าตังค์ ลุ้นกันอีก 2 วัน!',
      },
      {
        choiceId: 'pass_lotto',
        labelTh: 'ไม่ซื้อ เก็บ ฿200 กินข้าวมื้อใหญ่ดีกว่า',
        hintTh: 'ประหยัด ฿200 · ความฉลาด +1',
        smartsDelta: 1,
        outcomeTh: 'วินัยการเงินมาก่อน รวยด้วยมือตัวเองดีกว่า',
      },
    ],
  },
  {
    templateId: 'mon_crypto_whale_tip',
    category: 'money',
    icon: '🪙',
    titleTh: 'เพื่อนส่งโพยเหรียญมีมบอก "คืนนี้เจ้าลาก 100%"',
    bodyTh: 'กราฟกำลังพุ่งเขียวปี๋ เพื่อนเร่งให้รีบตามเข้าไปก่อนตกรถ',
    choices: [
      {
        choiceId: 'fade_hype',
        labelTh: 'ไม่ไล่ราคา รอย่อค่อยศึกษา',
        hintTh: 'Coding +5 XP · Smarts +3',
        skillKey: 'coding',
        skillXpDelta: 5,
        smartsDelta: 3,
        outcomeTh: 'วันต่อมาเหรียญร่วง 60%! รอดจากดอยได้อย่างเฉียบขาด',
      },
      {
        choiceId: 'ape_in',
        labelTh: 'ใจถึง! อัดตามไป ฿5,000',
        hintTh: 'เงินโอน -฿5,000 · ลุ้นผลใน 2 วัน',
        bankDelta: -5000,
        delayed: {
          delayDays: 2,
          titleTh: 'ตลาดคริปโตพลิกผัน!',
          detailTh: 'ขายออกทันตอนเด้งรอบสอง เหลือคืนกลับมา +฿6,800',
          icon: '📈',
          bankDelta: 6800,
          stressDelta: 12,
        },
        outcomeTh: 'หัวใจเต้นรัวตามแท่งเทียน 1 นาที...',
      },
    ],
  },
  {
    templateId: 'mon_side_freelance',
    category: 'money',
    icon: '🧾',
    titleTh: 'ร้านอาหารแถวอโศกจ้างถ่ายรูป/ทำเว็บด่วน',
    bodyTh: 'เจ้าของร้านบอกว่ามีงบ ฿6,000 ขอเสร็จภายในเย็นนี้ จ่ายเงินโอน PromptPay ทันที',
    choices: [
      {
        choiceId: 'take_gig',
        labelTh: 'รับงานด่วน ลุยให้จบ!',
        hintTh: 'เงินโอน +฿6,000 · Coding +8 XP · พลัง -16',
        bankDelta: 6000,
        skillKey: 'coding',
        skillXpDelta: 8,
        energyDelta: -16,
        outcomeTh: 'ลูกค้าถูกใจมาก โอนเงินเข้า PromptPay ครบถ้วนทันใจ',
      },
      {
        choiceId: 'pass_gig',
        labelTh: 'ไม่รับ วันนี้อยากเก็บแรงไว้ขับรถ',
        hintTh: 'พลังงาน +8',
        energyDelta: 8,
        outcomeTh: 'พักผ่อนเต็มที่ เตรียมพร้อมสำหรับภารกิจใหญ่กว่า',
      },
    ],
  },

  // ===================== LOVE & SCANDALS (6) =====================
  {
    templateId: 'love_anniversary',
    category: 'love',
    icon: '💖',
    titleTh: 'คนรู้ใจงอนเบาๆ บอกว่าคุณทำงานจนไม่มีเวลาให้',
    bodyTh: 'ข้อความส่งมาสั้นๆ ว่า "ว่างแล้วค่อยทักมาก็ได้นะ" — แปลไทยเป็นไทยคืองอนเต็มพิกัดแล้ว',
    condition: (s) => s.partner !== null,
    choices: [
      {
        choiceId: 'surprise_dinner',
        labelTh: 'พาไปกินโอมากาเสะง้อทันที ฿3,200',
        hintTh: 'เงินสด -฿3,200 · ความสุข +16 · เครียด -12',
        cashDelta: -3200,
        happinessDelta: 16,
        stressDelta: -12,
        npcId: 'partner_main',
        npcNameTh: 'คนรู้ใจ',
        npcRoleTh: 'คู่รัก',
        npcEmoji: '💕',
        npcTrustDelta: 25,
        outcomeTh: 'ยิ้มแก้มปริทันที! ความหวานกลับมาเต็มร้อยเปอร์เซ็นต์',
      },
      {
        choiceId: 'honest_call',
        labelTh: 'วิดีโอคอลเปิดใจคุยตรงๆ พร้อมขอโทษ',
        hintTh: 'Charisma +6 XP · ความสุข +8',
        skillKey: 'charisma',
        skillXpDelta: 6,
        happinessDelta: 8,
        outcomeTh: 'เข้าใจกันมากขึ้นโดยไม่ต้องทุ่มเงินเกินจำเป็น',
      },
    ],
  },
  {
    templateId: 'love_coffee_meet',
    category: 'love',
    icon: '☕',
    titleTh: 'สาว/หนุ่มโต๊ะข้างๆ ในคาเฟ่ยิ้มให้แล้วขอชาร์จแบต',
    bodyTh: 'บรรยากาศช่วงบ่ายแสงสวยมาก ดูเหมือนอีกฝ่ายจะอยากชวนคุยต่อยาวๆ',
    choices: [
      {
        choiceId: 'chat_up',
        labelTh: 'ยิ้มรับ ชวนคุยแลกคอนแทกต์',
        hintTh: 'Charisma +10 XP · ความสุข +12',
        skillKey: 'charisma',
        skillXpDelta: 10,
        happinessDelta: 12,
        stressDelta: -8,
        outcomeTh: 'คุยถูกคอจัด! ได้เพื่อนใหม่สายไลฟ์สไตล์เพิ่มอีกหนึ่งคน',
      },
      {
        choiceId: 'polite_smile',
        labelTh: 'ยิ้มสุภาพแล้วกลับไปโฟกัสงานตัวเอง',
        hintTh: 'ฉลาด +2 · เครียด -4',
        smartsDelta: 2,
        stressDelta: -4,
        outcomeTh: 'นิ่งๆ มีเสน่ห์ งานก็เสร็จทันเวลา',
      },
    ],
  },
  {
    templateId: 'love_ex_text',
    category: 'love',
    icon: '💔',
    titleTh: 'แฟนเก่าทักมาตอนตี 2 "ยังเก็บเสื้อเราไว้อยู่ไหม?"',
    bodyTh: 'ข้อความคลาสสิกระดับตำนานเด้งขึ้นหน้าจอตอนที่คุณกำลังจะหลับ',
    choices: [
      {
        choiceId: 'leave_read',
        labelTh: 'อ่านแล้วข้าม เดินหน้าต่ออย่างสง่างาม',
        hintTh: 'ความสุข +8 · เครียด -10 · ฉลาด +3',
        happinessDelta: 8,
        stressDelta: -10,
        smartsDelta: 3,
        outcomeTh: 'ความสงบในชีวิตสำคัญกว่าดราม่าเดิมๆ จบสวย!',
      },
      {
        choiceId: 'reply_meet',
        labelTh: 'ใจอ่อน นัดคืนของที่คาเฟ่',
        hintTh: 'เครียด +12 · เสี่ยงเสียเงิน/เสียใจภายหลัง',
        stressDelta: 12,
        happinessDelta: -6,
        delayed: {
          delayDays: 2,
          titleTh: 'เจอกันแล้วกลายเป็นขอยืมเงิน!',
          detailTh: 'แฟนเก่าขอยืมค่าห้อง ฿2,000 แล้วหายเงียบอีกครั้ง',
          icon: '🤡',
          cashDelta: -2000,
          stressDelta: 10,
        },
        outcomeTh: 'พอกันทีความใจอ่อนของตัวเอง...',
      },
    ],
  },
  {
    templateId: 'love_viral_photo',
    category: 'love',
    icon: '📸',
    titleTh: 'มีคนแอบถ่ายรูปรถคุณลงโซเชียลจนยอดไลก์พุ่ง!',
    bodyTh: 'คอมเมนต์ถามกันให้แซ่ดว่าเจ้าของรถหล่อเท่ขนาดนี้เป็นใคร ชักจะดังแล้วนะ',
    choices: [
      {
        choiceId: 'ride_wave',
        labelTh: 'คอมเมนต์ตอบแบบขี้เล่น เปิดรับสปอนเซอร์',
        hintTh: 'ชื่อเสียง +8 · Charisma +8 XP · โบนัสใน 2 วัน',
        reputationDelta: 8,
        skillKey: 'charisma',
        skillXpDelta: 8,
        delayed: {
          delayDays: 2,
          titleTh: 'แบรนด์ล้างรถจ้างรีวิว!',
          detailTh: 'รับค่าตัวโปรโมทเล็กๆ เข้าบัญชี +฿7,500',
          icon: '✨',
          bankDelta: 7500,
        },
        outcomeTh: 'ยอดฟอลโลว์พุ่งขึ้นทันตาเห็น!',
      },
      {
        choiceId: 'lowkey',
        labelTh: 'ขอเบลอทะเบียน รักษาความเป็นส่วนตัว',
        hintTh: 'เครียด -6 · ปลอดภัยขึ้น',
        stressDelta: -6,
        outcomeTh: 'อยู่เงียบๆ สบายใจกว่า ไม่ต้องคอยระแวงใครจับตามอง',
      },
    ],
  },
  {
    templateId: 'love_wedding_invite',
    category: 'love',
    icon: '💌',
    titleTh: 'เพื่อนสนิทสมัยเรียนส่งการ์ดแต่งงานมาให้',
    bodyTh: 'จัดโรงแรมหรูริมแม่น้ำ ถ้าไปต้องใส่ซองและเตรียมชุดสวยหล่อ',
    choices: [
      {
        choiceId: 'attend_vip',
        labelTh: 'ไปร่วมงาน ใส่ซอง ฿2,000',
        hintTh: 'เงินสด -฿2,000 · ชื่อเสียง +6 · ความสุข +10',
        cashDelta: -2000,
        reputationDelta: 6,
        happinessDelta: 10,
        skillKey: 'charisma',
        skillXpDelta: 6,
        outcomeTh: 'ได้เจอเพื่อนเก่าเพียบ แถมได้คอนเนกชันดีๆ กลับบ้านด้วย',
      },
      {
        choiceId: 'send_envelope',
        labelTh: 'โอนฝากซอง ฿1,000 อวยพรออนไลน์',
        hintTh: 'เงินโอน -฿1,000 · ไม่เหนื่อย',
        bankDelta: -1000,
        happinessDelta: 4,
        outcomeTh: 'เพื่อนขอบคุณที่ยังคิดถึงกันเสมอ',
      },
    ],
  },
  {
    templateId: 'love_pet_stray',
    category: 'love',
    icon: '🐈',
    titleTh: 'ลูกแมวส้มหลงมานั่งมองตาแป๋วหน้าประตู',
    bodyTh: 'ตัวมอมแมมแต่ขี้อ้อนมาก ส่งเสียงเหมียวขออาหารกินกลางแดดร้อน',
    choices: [
      {
        choiceId: 'feed_cat',
        labelTh: 'ซื้อปลาทู+น้ำให้กิน ฿150',
        hintTh: 'เงินสด -฿150 · ความสุข +14 · เครียด -12',
        cashDelta: -150,
        happinessDelta: 14,
        stressDelta: -12,
        outcomeTh: 'น้องส้มกินอย่างเอร็ดอร่อยแล้วเอาหัวมาถูขาขอบคุณ ใจฟูสุดๆ',
      },
      {
        choiceId: 'photo_share',
        labelTh: 'ถ่ายรูปโพสต์หาบ้านให้น้องในกลุ่มหมู่บ้าน',
        hintTh: 'ชื่อเสียง +5 · ความสุข +10',
        reputationDelta: 5,
        happinessDelta: 10,
        outcomeTh: 'ไม่ถึงชั่วโมงมีพี่ใจดีแถวซอยถัดไปมารับน้องไปเลี้ยงแล้ว!',
      },
    ],
  },

  // ===================== STREET RACING & POLICE (6) =====================
  {
    templateId: 'str_touge_challenge',
    category: 'street',
    icon: '⛰️',
    titleTh: 'นักซิ่งบนเขาใหญ่ท้าดวลจับเวลาโค้ง S-Bend!',
    bodyTh: 'ชายชุดแจ็กเก็ต JDM เดินมาชี้ไปที่รถคุณ บอกคืนนี้เจอกันที่ BKK Touge Pass 8 โค้งไหม?',
    choices: [
      {
        choiceId: 'accept_touge',
        labelTh: 'รับคำท้า! ลองจับเวลาสักรอบ',
        hintTh: 'Driving +12 XP · ชื่อเสียง +6 · เครียด +8',
        skillKey: 'driving',
        skillXpDelta: 12,
        reputationDelta: 6,
        stressDelta: 8,
        cashDelta: 4500,
        outcomeTh: 'คุณกดไลน์เข้าโค้งได้เนียนกว่าที่อีกฝ่ายคิด รับเงินเดิมพันติดไม้ติดมือ!',
      },
      {
        choiceId: 'tune_talk',
        labelTh: 'ไม่แข่ง ขอแลกความรู้เซ็ตช่วงล่างแทน',
        hintTh: 'Mechanics +10 XP · Smarts +2',
        skillKey: 'mechanics',
        skillXpDelta: 10,
        smartsDelta: 2,
        outcomeTh: 'ได้สูตรปรับ Camber และแรงดันลมยางเด็ดๆ สำหรับขึ้นเขา!',
      },
    ],
  },
  {
    templateId: 'str_checkpoint',
    category: 'street',
    icon: '🚨',
    titleTh: 'ด่านตำรวจตั้งกะทันหันตรงแยกอโศก',
    bodyTh: 'ไฟไซเรนกะพริบแดง-น้ำเงิน เจ้าหน้าที่โบกตรวจใบขับขี่และเช็กความดังท่อไอเสีย',
    choices: [
      {
        choiceId: 'polite_stop',
        labelTh: 'ลดกระจก ยิ้มสุภาพให้ความร่วมมือ',
        hintTh: 'Charisma +5 XP · โอกาสรอดสูง',
        skillKey: 'charisma',
        skillXpDelta: 5,
        stressDelta: 4,
        outcomeTh: 'ตำรวจเห็นพูดจาดี เอกสารครบ เลยปล่อยผ่านแบบนิ่มๆ',
      },
      {
        choiceId: 'pay_fine',
        labelTh: 'ยอมเสียค่าปรับท่อดัง ฿1,000 จบไว',
        hintTh: 'เงินสด -฿1,000 · เคลียร์ด่านทันที',
        cashDelta: -1000,
        wantedDelta: -1,
        outcomeTh: 'ใบสั่งเรียบร้อย ได้ขับต่อแบบไม่ต้องเสียเวลา',
      },
    ],
  },
  {
    templateId: 'str_yaowarat_night',
    category: 'street',
    icon: '🏮',
    titleTh: 'นัดรวมตัวรถซิ่งกลางคืนย่านเยาวราช',
    bodyTh: 'แสงนีออนแดงสะท้อนพื้นยางมะตอยเปียกฝน กลุ่มเพื่อนชวนจอดถ่ายรูปและชิมบะหมี่ปูร้านดัง',
    choices: [
      {
        choiceId: 'join_meet',
        labelTh: 'ไปร่วมวง ฿600 กินบะหมี่+สร้างคอนเนกชัน',
        hintTh: 'เงินสด -฿600 · Driving +6 XP · ความสุข +12',
        cashDelta: -600,
        skillKey: 'driving',
        skillXpDelta: 6,
        happinessDelta: 12,
        reputationDelta: 4,
        outcomeTh: 'บรรยากาศโคตรได้ฟีล GTA + Midnight Club ทั้งอิ่มทั้งเท่!',
      },
      {
        choiceId: 'cruise_solo',
        labelTh: 'ขับผ่านช้าๆ ชมไฟนีออนแล้วกลับบ้าน',
        hintTh: 'เครียด -12 · ความสุข +8',
        stressDelta: -12,
        happinessDelta: 8,
        outcomeTh: 'เสียงเครื่องเบาๆ กับไฟนีออนเยาวราชฮีลใจได้ดีกว่าที่คิด',
      },
    ],
  },
  {
    templateId: 'str_flat_tire',
    category: 'street',
    icon: '🔧',
    titleTh: 'เหยียบตะปูริมถนนสาทร ลมยางเริ่มซึม!',
    bodyTh: 'โชคดีที่สังเกตเห็นทันก่อนยางแบนสนิท ร้านปะยางอยู่ห่างออกไปแค่ 500 เมตร',
    choices: [
      {
        choiceId: 'diy_patch',
        labelTh: 'งัดชุดปะฉุกเฉินมาซ่อมเองข้างทาง',
        hintTh: 'Mechanics +10 XP · ประหยัดเงิน!',
        skillKey: 'mechanics',
        skillXpDelta: 10,
        energyDelta: -12,
        outcomeTh: 'มือเปื้อนน้ำมันนิดหน่อย แต่ปะอยู่แน่นปึ้ก ประหยัดไปหลายร้อย!',
      },
      {
        choiceId: 'shop_fix',
        labelTh: 'เข้าร้านช่างด่วน จ่าย ฿700 จบเนียนๆ',
        hintTh: 'เงินสด -฿700 · สบายไม่เลอะมือ',
        cashDelta: -700,
        stressDelta: -4,
        outcomeTh: 'ช่างปะสตรีมเรียบร้อย แถมเช็กลมยางให้ครบ 4 ล้อ',
      },
    ],
  },
  {
    templateId: 'str_vip_tip',
    category: 'street',
    icon: '🌟',
    titleTh: 'นักท่องเที่ยวต่างชาติถามทางไปไอคอนสยาม',
    bodyTh: 'เขากำลังหลงทางและกระเป๋าสตางค์เปียกฝน ถามว่าจะช่วยแนะนำหรือพาไปส่งได้ไหม',
    choices: [
      {
        choiceId: 'give_ride',
        labelTh: 'อาสาไปส่งด้วยความมีน้ำใจ',
        hintTh: 'เงินสด +฿1,500 (ทิป) · Driving +5 XP · ชื่อเสียง +5',
        cashDelta: 1500,
        skillKey: 'driving',
        skillXpDelta: 5,
        reputationDelta: 5,
        happinessDelta: 10,
        outcomeTh: 'เขาประทับใจน้ำใจคนไทยมาก ยัดทิปแบงก์พันให้แบบเต็มใจ!',
      },
      {
        choiceId: 'map_guide',
        labelTh: 'เปิดแผนที่บอกทาง BTS ให้อย่างละเอียด',
        hintTh: 'Charisma +4 XP · ความสุข +5',
        skillKey: 'charisma',
        skillXpDelta: 4,
        happinessDelta: 5,
        outcomeTh: 'นักท่องเที่ยวยกมือไหว้ขอบคุณแบบเก้ๆ กังๆ แต่น่ารักมาก',
      },
    ],
  },
  {
    templateId: 'str_rain_puddle',
    category: 'street',
    icon: '🌧️',
    titleTh: 'พายุฝนถล่มกรุง น้ำรอระบายท่วมเลนซ้าย!',
    bodyTh: 'การจราจรติดหนึบ เห็นรถเก๋งข้างๆ ลังเลไม่กล้าลุยแอ่งน้ำลึก',
    choices: [
      {
        choiceId: 'smart_detour',
        labelTh: 'เลี่ยงขึ้นทางด่วน/สะพานข้ามแยก ฿100',
        hintTh: 'เงินสด -฿100 · ขับปลอดภัย · Driving +4 XP',
        cashDelta: -100,
        skillKey: 'driving',
        skillXpDelta: 4,
        stressDelta: -6,
        outcomeTh: 'รอดน้ำท่วมเครื่องดับไปได้อย่างหวุดหวิด',
      },
      {
        choiceId: 'splash_through',
        labelTh: 'เหยียบเกียร์ต่ำลุยฝ่ากลางน้ำ!',
        hintTh: 'เครียด +10 · เสี่ยงซ่อมช่วงล่าง',
        stressDelta: 10,
        cashDelta: -800,
        outcomeTh: 'ผ่านไปได้แต่แผ่นกันกระแทกใต้ท้องหลุด ต้องแวะขันน็อต',
      },
    ],
  },

  // ===================== HEALTH & BURNOUT (6) =====================
  {
    templateId: 'hlt_burnout',
    category: 'health',
    icon: '😫',
    titleTh: 'ตื่นมาพร้อมอาการปวดหลังและสมองล้าสุดๆ',
    bodyTh: 'ร่างกายส่งสัญญาณเตือนจากการนั่งจอนานและนอนดึกติดกันหลายวัน',
    condition: (s) => s.stats.stress >= 40 || s.stats.energy <= 65,
    choices: [
      {
        choiceId: 'thai_massage',
        labelTh: 'แวะร้านนวดแผนไทยคลายเส้น ฿450',
        hintTh: 'เงินสด -฿450 · เครียด -28 · สุขภาพ +10',
        cashDelta: -450,
        stressDelta: -28,
        healthDelta: 10,
        energyDelta: 12,
        outcomeTh: 'เสียงกระดูกดังกร๊อบ! เบาสบายเหมือนเกิดใหม่',
      },
      {
        choiceId: 'stretch_home',
        labelTh: 'ยืดเหยียด+วิดพื้นเบาๆ อยู่บ้านฟรี',
        hintTh: 'Fitness +8 XP · สุขภาพ +6 · เครียด -12',
        skillKey: 'fitness',
        skillXpDelta: 8,
        healthDelta: 6,
        stressDelta: -12,
        outcomeTh: 'เหงื่อซึมนิดๆ แต่ร่างกายกระปรี้กระเปร่าขึ้นเยอะ',
      },
    ],
  },
  {
    templateId: 'hlt_gym_buddy',
    category: 'health',
    icon: '🏋️',
    titleTh: 'เพื่อนชวนสมัครฟิตเนสออกกำลังกายเช้า',
    bodyTh: 'มีโปรทดลองเล่นกับเทรนเนอร์ ชวนสร้างซิกแพกก่อนหน้าร้อน',
    choices: [
      {
        choiceId: 'go_gym',
        labelTh: 'ลุย! ไปยกเวทและคาร์ดิโอจัดเต็ม',
        hintTh: 'Fitness +12 XP · สุขภาพ +8 · เครียด -14',
        skillKey: 'fitness',
        skillXpDelta: 12,
        healthDelta: 8,
        stressDelta: -14,
        energyDelta: -12,
        outcomeTh: 'เล่นเสร็จฟีลดีมาก หุ่นเริ่มเฟิร์มความมั่นใจพุ่ง!',
      },
      {
        choiceId: 'jog_park',
        labelTh: 'วิ่งจ็อกกิ้งสวนลุมฟรีตอนเช้า',
        hintTh: 'Fitness +7 XP · ความสุข +8 · ไม่เสียเงิน',
        skillKey: 'fitness',
        skillXpDelta: 7,
        happinessDelta: 8,
        stressDelta: -10,
        outcomeTh: 'อากาศเช้าดีสุดๆ ได้เห็นวิวกรุงเทพฯ อีกมุม',
      },
    ],
  },
  {
    templateId: 'hlt_late_mookrata',
    category: 'health',
    icon: '🥓',
    titleTh: 'ตีหนึ่งแล้ว เพื่อนแท็กชวนกินหมูกระทะ!',
    bodyTh: 'สามชั้นย่างเตาถ่านหอมกรุ่นเด้งเต็มฟีด ท้องเริ่มร้องประท้วงแล้ว',
    choices: [
      {
        choiceId: 'eat_feast',
        labelTh: 'ชีวิตต้องมีความสุข! จัดไป ฿399',
        hintTh: 'เงินสด -฿399 · ความสุข +16 · เครียด -18',
        cashDelta: -399,
        happinessDelta: 16,
        stressDelta: -18,
        healthDelta: -3,
        outcomeTh: 'น้ำจิ้มเด็ดสุดๆ คุ้มค่ากับการวิ่งลดน้ำหนักพรุ่งนี้!',
      },
      {
        choiceId: 'cook_healthy',
        labelTh: 'หักห้ามใจ ผัดอกไก่คลีนกินเอง',
        hintTh: 'Cooking +8 XP · สุขภาพ +5 · ประหยัดงบ',
        skillKey: 'cooking',
        skillXpDelta: 8,
        healthDelta: 5,
        cashDelta: -80,
        outcomeTh: 'วินัยระดับเทพ ตื่นมาตัวเบาไม่อืดเลย',
      },
    ],
  },
  {
    templateId: 'hlt_pm25',
    category: 'health',
    icon: '😷',
    titleTh: 'ค่าฝุ่น PM2.5 กรุงเทพฯ พุ่งสีส้ม!',
    bodyTh: 'มองออกไปนอกหน้าต่างเห็นหมอกควันปกคลุมตึกระฟ้า เริ่มแสบคอบ้างแล้ว',
    choices: [
      {
        choiceId: 'buy_mask',
        labelTh: 'ซื้อหน้ากาก N95 + น้ำดื่มสะอาด ฿180',
        hintTh: 'เงินสด -฿180 · สุขภาพ +6 · ปลอดภัย',
        cashDelta: -180,
        healthDelta: 6,
        outcomeTh: 'ป้องกันไว้ก่อน สุขภาพปอดสำคัญสุดในการหาเงินระยะยาว',
      },
      {
        choiceId: 'ignore_dust',
        labelTh: 'ขี้เกียจแวะร้าน ขี่ลุยฝุ่นไปเลย',
        hintTh: 'สุขภาพ -6 · เครียด +5',
        healthDelta: -6,
        stressDelta: 5,
        outcomeTh: 'ตกเย็นเริ่มคัดจมูกนิดหน่อย...',
      },
    ],
  },
  {
    templateId: 'hlt_dentist_check',
    category: 'health',
    icon: '🦷',
    titleTh: 'ถึงรอบขูดหินปูนประจำปีแล้ว',
    bodyTh: 'คลินิกส่งแจ้งเตือนมาทางไลน์ บอกถ้าเช็กวันนี้มีส่วนลดพิเศษ',
    choices: [
      {
        choiceId: 'checkup',
        labelTh: 'ไปตรวจเช็กสุขภาพฟัน ฿650',
        hintTh: 'เงินสด -฿650 · สุขภาพ +8 · ชื่อเสียง +2',
        cashDelta: -650,
        healthDelta: 8,
        reputationDelta: 2,
        outcomeTh: 'ฟันสะอาดยิ้มมั่นใจขึ้นเป็นกอง!',
      },
      {
        choiceId: 'postpone',
        labelTh: 'เลื่อนไปก่อน เดี๋ยวค่อยไปเมื่อปวด',
        hintTh: 'ประหยัด ฿650 · เสี่ยงปวดฟันทีหลัง',
        delayed: {
          delayDays: 4,
          titleTh: 'ปวดฟันคุดกลางดึก!',
          detailTh: 'ต้องรีบไปคลินิกฉุกเฉินเสียค่ารักษาเพิ่ม',
          icon: '😣',
          cashDelta: -2200,
          healthDelta: -5,
          stressDelta: 12,
        },
        outcomeTh: 'ผัดวันประกันพรุ่งไปก่อน หวังว่าคงไม่ปวด...',
      },
    ],
  },
  {
    templateId: 'hlt_good_sleep',
    category: 'health',
    icon: '☀️',
    titleTh: 'เช้านี้แดดสวยผิดปกติ นอนหลับสนิทเต็มตื่น',
    bodyTh: 'คุณตื่นก่อนนาฬิกาปลุก 15 นาที รู้สึกเหมือนวันนี้จะเป็นวันที่ดีมากๆ',
    choices: [
      {
        choiceId: 'plan_day',
        labelTh: 'ชงกาแฟวางแผนเป้าหมายวันนี้',
        hintTh: 'ฉลาด +3 · ความสุข +10 · เครียด -12',
        smartsDelta: 3,
        happinessDelta: 10,
        stressDelta: -12,
        outcomeTh: 'โฟกัสคมกริบ! พร้อมลุยทุกภารกิจในเมืองหลวง',
      },
      {
        choiceId: 'morning_stretch',
        labelTh: 'ออกกำลังกายปลุกร่างกายรับแสงเช้า',
        hintTh: 'Fitness +8 XP · พลังงาน +10 · ความสุข +8',
        skillKey: 'fitness',
        skillXpDelta: 8,
        energyDelta: 10,
        happinessDelta: 8,
        outcomeTh: 'พลังเต็มร้อยทั้งกายและใจตั้งแต่เช้า!',
      },
    ],
  },
];

function clampStat(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function appendTimeline(
  prev: LifeTimelineEntry[] | undefined,
  entry: Omit<LifeTimelineEntry, 'id'>
): LifeTimelineEntry[] {
  const item: LifeTimelineEntry = {
    ...entry,
    id: `tl_${entry.day}_${entry.category}_${Math.random().toString(36).slice(2, 7)}`,
  };
  return [item, ...(prev ?? [])].slice(0, 60);
}

export function rollMorningDramaEvent(
  state: GameState,
  rng: () => number = Math.random
): BitLifeDramaEvent | null {
  if (state.bankrupt || state.inPrisonDays > 0) return null;

  const lastTitle = state.lifeTimeline?.[0]?.titleTh ?? '';
  const contextual: DramaEventTemplate[] = [];
  const general: DramaEventTemplate[] = [];

  for (const tpl of THAI_DRAMA_TEMPLATES) {
    if (tpl.titleTh === lastTitle) continue;
    if (tpl.condition) {
      if (tpl.condition(state)) {
        contextual.push(tpl);
        contextual.push(tpl); // Double weight for situation-matching events
      }
    } else {
      general.push(tpl);
    }
  }

  const pool = [...contextual, ...general];
  const list = pool.length > 0 ? pool : THAI_DRAMA_TEMPLATES;
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * list.length);
  const picked = list[idx];

  return {
    eventId: `${picked.templateId}_d${state.day}`,
    day: state.day,
    category: picked.category,
    icon: picked.icon,
    titleTh: picked.titleTh,
    bodyTh: picked.bodyTh,
    choices: picked.choices,
  };
}

export function resolveDramaChoice(
  state: GameState,
  choiceId: string,
  rng: () => number = Math.random
): { state: GameState; success: boolean; message: string } {
  const evt = state.pendingDramaEvent;
  if (!evt) return { state, success: false, message: 'ไม่มีเหตุการณ์ที่รอตัดสินใจ' };

  const choice = evt.choices.find((c) => c.choiceId === choiceId);
  if (!choice) return { state, success: false, message: 'ไม่พบตัวเลือกนี้' };

  // Real skill/luck variance on high-stakes gamble, investment, & street choices
  let effCashDelta = choice.cashDelta ?? 0;
  let effBankDelta = choice.bankDelta ?? 0;
  let effStressDelta = choice.stressDelta ?? 0;
  let effHappinessDelta = choice.happinessDelta ?? 0;
  let effOutcomeTh = choice.outcomeTh;
  let effDelayed = choice.delayed;
  const roll = Math.max(0, Math.min(0.9999, rng()));
  const drvSkill = state.skills?.driving ?? 10;
  const chaSkill = state.skills?.charisma ?? 10;
  const smarts = state.stats.smarts ?? 50;

  if (choice.choiceId === 'accept_touge' && roll < Math.max(0.2, 0.55 - drvSkill * 0.005)) {
    effCashDelta = -2200;
    effStressDelta += 10;
    effHappinessDelta -= 8;
    effOutcomeTh = 'หลุดโค้ง S-Bend ไปนิดเดียว! แพ้เดิมพันแถมเสียค่าเช็กช่วงล่าง ฿2,200';
  } else if (choice.choiceId === 'ape_in' && roll < Math.max(0.35, 0.72 - smarts * 0.004)) {
    effDelayed = {
      delayDays: 2,
      titleTh: 'เหรียญมีมโดนเทขายยับ (Rug Pull)!',
      detailTh: 'กราฟร่วง -82% เหลือเศษเงินติดพอร์ตกลับมานิดเดียว',
      icon: '📉',
      bankDelta: 900,
      stressDelta: 18,
      happinessDelta: -14,
    };
    effOutcomeTh = 'กดเข้าตามโพยแล้ว... ตอนนี้ได้แต่สวดมนต์รอผลอีก 2 วัน';
  } else if (choice.choiceId === 'buy_lotto' && roll < 0.78) {
    effDelayed = {
      delayDays: 2,
      titleTh: 'ผลสลากกินแบ่งออกแล้ว',
      detailTh: 'เฉียดไปแต้มเดียว... งวดนี้กินแห้วไปก่อน',
      icon: '🥲',
      stressDelta: 3,
      happinessDelta: -4,
    };
  } else if (choice.choiceId === 'host' && roll < Math.max(0.18, 0.45 - chaSkill * 0.004)) {
    effDelayed = {
      delayDays: 2,
      titleTh: 'ดีลทองหล่อหลุดมือ!',
      detailTh: 'ลูกค้าเปลี่ยนใจไปเลือกบริษัทคู่แข่ง ค่าเลี้ยงข้าวรอบนี้เสียฟรี',
      icon: '🥀',
      stressDelta: 12,
      happinessDelta: -10,
    };
  }

  let nextCash = state.cashThb + effCashDelta;
  let nextChecking = (state.bank.checkingThb ?? 0) + effBankDelta;
  if (nextChecking < 0) {
    nextCash += nextChecking; // spillover to cash if checking insufficient
    nextChecking = 0;
  }

  const nextCreditScore = Math.max(
    300,
    Math.min(850, (state.bank.creditScore ?? 680) + (choice.creditScoreDelta ?? 0))
  );

  let workingState: GameState = {
    ...state,
    cashThb: nextCash,
    wantedLevel: Math.max(0, Math.min(5, state.wantedLevel + (choice.wantedDelta ?? 0))),
    bank: {
      ...state.bank,
      balanceThb: nextCash,
      checkingThb: nextChecking,
      creditScore: nextCreditScore,
    },
    stats: {
      ...state.stats,
      stress: clampStat(state.stats.stress + effStressDelta),
      happiness: clampStat(state.stats.happiness + effHappinessDelta),
      smarts: clampStat(state.stats.smarts + (choice.smartsDelta ?? 0)),
      reputation: clampStat(state.stats.reputation + (choice.reputationDelta ?? 0)),
      health: clampStat(state.stats.health + (choice.healthDelta ?? 0)),
      energy: clampStat(state.stats.energy + (choice.energyDelta ?? 0)),
    },
    pendingDramaEvent: null,
  };

  if (choice.skillKey && choice.skillXpDelta) {
    const sk = gainSkillXp(workingState, choice.skillKey, choice.skillXpDelta, 1.0, false);
    workingState = sk.state;
  }

  // Update NPC relationship memory
  if (choice.npcId) {
    const prevMap = workingState.npcRelationships ?? {};
    const existing: NpcRelationship = prevMap[choice.npcId] ?? {
      npcId: choice.npcId,
      nameTh: choice.npcNameTh ?? choice.npcId,
      roleTh: choice.npcRoleTh ?? 'คนรู้จัก',
      avatarEmoji: choice.npcEmoji ?? '🧑',
      trust: 50,
      grudge: 0,
      lastEventDay: workingState.day,
      memoryNoteTh: '',
    };
    const updatedNpc: NpcRelationship = {
      ...existing,
      trust: clampStat(existing.trust + (choice.npcTrustDelta ?? 0)),
      grudge: clampStat(existing.grudge + (choice.npcGrudgeDelta ?? 0)),
      lastEventDay: workingState.day,
      memoryNoteTh: `${evt.titleTh} → ${choice.labelTh}`,
    };
    workingState = {
      ...workingState,
      npcRelationships: {
        ...prevMap,
        [choice.npcId]: updatedNpc,
      },
    };
  }

  // Schedule delayed consequence chain
  if (effDelayed) {
    const dc: DelayedConsequence = {
      id: `dc_${workingState.day}_${evt.eventId}_${choice.choiceId}`,
      triggerDay: workingState.day + Math.max(1, effDelayed.delayDays),
      titleTh: effDelayed.titleTh,
      detailTh: effDelayed.detailTh,
      icon: effDelayed.icon,
      cashDelta: effDelayed.cashDelta,
      bankDelta: effDelayed.bankDelta,
      stressDelta: effDelayed.stressDelta,
      happinessDelta: effDelayed.happinessDelta,
      smartsDelta: effDelayed.smartsDelta,
      reputationDelta: effDelayed.reputationDelta,
      healthDelta: effDelayed.healthDelta,
      wantedDelta: effDelayed.wantedDelta,
      skillKey: effDelayed.skillKey,
      skillXpDelta: effDelayed.skillXpDelta,
      npcId: effDelayed.npcId,
      npcTrustDelta: effDelayed.npcTrustDelta,
    };
    workingState = {
      ...workingState,
      pendingConsequences: [...(workingState.pendingConsequences ?? []), dc],
    };
  }

  workingState = {
    ...workingState,
    lifeTimeline: appendTimeline(workingState.lifeTimeline, {
      day: workingState.day,
      category: 'drama',
      icon: evt.icon,
      titleTh: evt.titleTh,
      detailTh: `${choice.labelTh} — ${effOutcomeTh}`,
    }),
  };

  saveGameState(workingState);
  return {
    state: workingState,
    success: true,
    message: `${evt.icon} ${effOutcomeTh}`,
  };
}

export function processPendingConsequences(
  state: GameState,
  targetDay: number
): { state: GameState; notesTh: string[] } {
  const pending = state.pendingConsequences ?? [];
  if (pending.length === 0) return { state, notesTh: [] };

  const due = pending.filter((c) => c.triggerDay <= targetDay);
  if (due.length === 0) return { state, notesTh: [] };

  const remaining = pending.filter((c) => c.triggerDay > targetDay);
  let cur: GameState = { ...state, pendingConsequences: remaining };
  const notesTh: string[] = [];

  for (const dc of due) {
    let nextCash = cur.cashThb + (dc.cashDelta ?? 0);
    let nextChecking = (cur.bank.checkingThb ?? 0) + (dc.bankDelta ?? 0);
    if (nextChecking < 0) {
      nextCash += nextChecking;
      nextChecking = 0;
    }

    cur = {
      ...cur,
      cashThb: nextCash,
      wantedLevel: Math.max(0, Math.min(5, cur.wantedLevel + (dc.wantedDelta ?? 0))),
      bank: {
        ...cur.bank,
        balanceThb: nextCash,
        checkingThb: nextChecking,
      },
      stats: {
        ...cur.stats,
        stress: clampStat(cur.stats.stress + (dc.stressDelta ?? 0)),
        happiness: clampStat(cur.stats.happiness + (dc.happinessDelta ?? 0)),
        reputation: clampStat(cur.stats.reputation + (dc.reputationDelta ?? 0)),
        health: clampStat(cur.stats.health + (dc.healthDelta ?? 0)),
      },
      lifeTimeline: appendTimeline(cur.lifeTimeline, {
        day: targetDay,
        category: 'drama',
        icon: dc.icon,
        titleTh: `ผลกรรมตามมา: ${dc.titleTh}`,
        detailTh: dc.detailTh,
      }),
    };

    if (dc.skillKey && dc.skillXpDelta) {
      cur = gainSkillXp(cur, dc.skillKey, dc.skillXpDelta, 1.0, false).state;
    }
    if (dc.npcId && cur.npcRelationships?.[dc.npcId]) {
      const npc = cur.npcRelationships[dc.npcId];
      cur = {
        ...cur,
        npcRelationships: {
          ...cur.npcRelationships,
          [dc.npcId]: {
            ...npc,
            trust: clampStat(npc.trust + (dc.npcTrustDelta ?? 0)),
            lastEventDay: targetDay,
          },
        },
      };
    }

    notesTh.push(`${dc.icon} ${dc.titleTh}: ${dc.detailTh}`);
  }

  return { state: cur, notesTh };
}
