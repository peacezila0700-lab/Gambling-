import { GameState, PartnerProfile, SmsInboxMessage } from '../types/game';
import { getPhoneById } from '../data/phones';
import { saveGameState, transact } from '../state/gameState';

export interface DatingCandidateDef {
  candidateId: string;
  nameTh: string;
  occupationTh: string;
  vibeTh: string;
  looks: number;
  minLooksReq: number;
  avatarEmoji: string;
}

export const DATING_CANDIDATES: readonly DatingCandidateDef[] = [
  {
    candidateId: 'cand_mint',
    nameTh: 'น้องมิ้นท์ (เจ้าของคาเฟ่อารีย์)',
    occupationTh: 'เจ้าของร้าน Specialty Coffee',
    vibeTh: 'อบอุ่น ชอบทำขนมและเดินตลาดนัดกลางคืน',
    looks: 82,
    minLooksReq: 25,
    avatarEmoji: '☕',
  },
  {
    candidateId: 'cand_pim',
    nameTh: 'พิม (อินฟลูเอนเซอร์แฟชั่นทองหล่อ)',
    occupationTh: 'Fashion Creator 1.2M Followers',
    vibeTh: 'สายสตรีทแวร์ ชอบถ่ายรูปคอนเทนต์และเที่ยวทะเล',
    looks: 91,
    minLooksReq: 45,
    avatarEmoji: '📸',
  },
  {
    candidateId: 'cand_dr_nina',
    nameTh: 'หมอนีน่า (แพทย์เฉพาะทางผิวหนัง)',
    occupationTh: 'แพทย์เฉพาะทาง รพ.เอกชนชั้นนำ',
    vibeTh: 'ฉลาด สุขุม รักสุขภาพ ชอบดินเนอร์เงียบๆ',
    looks: 88,
    minLooksReq: 55,
    avatarEmoji: '🩺',
  },
  {
    candidateId: 'cand_khao',
    nameTh: 'คุณข้าวหอม (ทายาทธุรกิจโรงแรม 5 ดาว)',
    occupationTh: 'ผู้บริหารทายาทเครือโรงแรมริมเจ้าพระยา',
    vibeTh: 'รสนิยมหรู ชอบล่องเรือยอชต์และสะสมนาฬิกา',
    looks: 94,
    minLooksReq: 70,
    avatarEmoji: '💎',
  },
  {
    candidateId: 'cand_chloe',
    nameTh: 'Chloe (ดีเจ & นางแบบลูกครึ่ง Miami)',
    occupationTh: 'International Model & House DJ',
    vibeTh: 'พลังล้น รักรถซูเปอร์คาร์และปาร์ตี้ริมหาด',
    looks: 96,
    minLooksReq: 75,
    avatarEmoji: '🎧',
  },
  {
    candidateId: 'cand_tan',
    nameTh: 'พี่แทน (สถาปนิก & นักลงทุนสายชิล)',
    occupationTh: 'Senior Architect & Angel Investor',
    vibeTh: 'ใจเย็น มีเหตุผล ชอบออกแบบบ้านและดื่มไวน์',
    looks: 85,
    minLooksReq: 35,
    avatarEmoji: '🏛️',
  },
];

export interface PetCatalogDef {
  petId: string;
  nameTh: string;
  emoji: string;
  priceThb: number;
  happinessBonus: number;
}

export const PET_CATALOG: readonly PetCatalogDef[] = [
  { petId: 'pet_thai_cat', nameTh: 'แมวส้มข้างเซเว่น (รับเลี้ยง+ทำวัคซีน)', emoji: '🐈', priceThb: 2500, happinessBonus: 10 },
  { petId: 'pet_corgi', nameTh: 'น้องหมาคอร์กี้ขาสั้น (Pembroke Corgi)', emoji: '🐕', priceThb: 32000, happinessBonus: 14 },
  { petId: 'pet_shiba', nameTh: 'ชิบะอินุสายแท้ญี่ปุ่น (Shiba Inu)', emoji: '🦊', priceThb: 48000, happinessBonus: 16 },
  { petId: 'pet_bengal', nameTh: 'แมวเบงกอลลายเสือดาว (Bengal Cat)', emoji: '🐆', priceThb: 65000, happinessBonus: 18 },
];

export interface CarPaintOption {
  nameTh: string;
  hex: string;
  priceThb: number;
}

export const CAR_PAINT_PALETTE: readonly CarPaintOption[] = [
  { nameTh: 'Miami Sunset Magenta', hex: '#ec4899', priceThb: 18000 },
  { nameTh: 'Bangkok Neon Cyan', hex: '#06b6d4', priceThb: 18000 },
  { nameTh: 'Midnight Obsidian Black', hex: '#0f172a', priceThb: 15000 },
  { nameTh: 'Ferrari Rosso Corsa Red', hex: '#dc2626', priceThb: 25000 },
  { nameTh: 'Porsche Racing Yellow', hex: '#facc15', priceThb: 25000 },
  { nameTh: 'Lamborghini Verde Mantis', hex: '#84cc16', priceThb: 32000 },
  { nameTh: '24K Satin Gold Chrome', hex: '#d4af37', priceThb: 65000 },
  { nameTh: 'Pearl Glacier White', hex: '#f8fafc', priceThb: 15000 },
];

interface SmsTemplate {
  senderTh: string;
  titleTh: string;
  bodyTh: string;
  kind: SmsInboxMessage['kind'];
  acceptLabelTh: string;
  declineLabelTh: string;
  acceptCashDelta: number;
  acceptSmartsDelta: number;
  acceptRepDelta: number;
  declineSmartsDelta: number;
  acceptResultTh: string;
  declineResultTh: string;
}

const THAI_SMS_TEMPLATES: readonly SmsTemplate[] = [
  {
    senderTh: 'Kerry-VIP-99 (SMS ต้องสงสัย)',
    titleTh: 'พัสดุของท่านตกค้าง! กรุณากดยืนยันตัวตน',
    bodyTh: 'พัสดุมูลค่าสูงส่งไม่สำเร็จ กรุณาโอนค่าธรรมเนียมยืนยัน ฿4,500 ภายใน 15 นาที มิฉะนั้นจะถูกตีกลับ!',
    kind: 'scam',
    acceptLabelTh: 'หลงเชื่อโอน ฿4,500',
    declineLabelTh: 'บล็อก & แจ้งตำรวจไซเบอร์',
    acceptCashDelta: -4500,
    acceptSmartsDelta: -2,
    acceptRepDelta: 0,
    declineSmartsDelta: 3,
    acceptResultTh: '😱 โดนมิจฉาชีพดูดเงินไป ฿4,500! จำไว้เป็นบทเรียนเลย',
    declineResultTh: '🛡️ รู้ทันแก๊งคอลเซ็นเตอร์! บล็อกเบอร์เรียบร้อย (+3 ความฉลาด)',
  },
  {
    senderTh: 'FastLoan 0% (SMS สแปม)',
    titleTh: 'อนุมัติวงเงินด่วน ฿300,000 ไม่เช็คบูโร!',
    bodyTh: 'โอนค่าเปิดบัญชีค้ำประกันเพียง ฿8,000 รับเงินกู้ดอกเบี้ย 0% ทันทีภายใน 3 นาที กดเลย!',
    kind: 'scam',
    acceptLabelTh: 'โอนค่ามัดจำ ฿8,000',
    declineLabelTh: 'ลบข้อความทิ้งทันที',
    acceptCashDelta: -8000,
    acceptSmartsDelta: -3,
    acceptRepDelta: 0,
    declineSmartsDelta: 3,
    acceptResultTh: '💸 โดนหลอกโอนค่ามัดจำทิพย์ -฿8,000 ติดต่อไม่ได้แล้ว!',
    declineResultTh: '✅ ลบสแปมเงินกู้ปลอมทิ้งแล้ว ไม่ตกเป็นเหยื่อ (+3 ความฉลาด)',
  },
  {
    senderTh: 'พี่เอก สายหุ้นทองหล่อ',
    titleTh: 'งานโปรเจกต์พิเศษรับจ็อบด่วนคืนนี้',
    bodyTh: 'มีลูกค้าต่างชาติต้องการคนช่วยประสานงานด่วนในเมือง ค่าจ้างสดๆ ฿6,500 สนใจรับงานไหม?',
    kind: 'opportunity',
    acceptLabelTh: 'รับจ็อบด่วน (+฿6,500)',
    declineLabelTh: 'ขอผ่าน พักผ่อนก่อน',
    acceptCashDelta: 6500,
    acceptSmartsDelta: 2,
    acceptRepDelta: 3,
    declineSmartsDelta: 0,
    acceptResultTh: '💼 ปิดจ็อบพิเศษเรียบร้อย! รับเงินสด +฿6,500 และชื่อเสียง +3',
    declineResultTh: '😌 ปฏิเสธงานเสริม เก็บแรงไว้พักผ่อนเต็มที่',
  },
  {
    senderTh: 'Bangkok Streetwear Club',
    titleTh: 'สิทธิ์ Raffle รองเท้า Limited Edition!',
    bodyTh: 'คุณสุ่มได้สิทธิ์ซื้อรองเท้าสนีกเกอร์แรร์ราคาป้าย แล้วปล่อยต่อรีเซลทันทีได้กำไรเหนาะๆ +฿9,200!',
    kind: 'opportunity',
    acceptLabelTh: 'กดรับสิทธิ์รีเซล (+฿9,200)',
    declineLabelTh: 'ปล่อยสิทธิ์ให้เพื่อน',
    acceptCashDelta: 9200,
    acceptSmartsDelta: 1,
    acceptRepDelta: 4,
    declineSmartsDelta: 0,
    acceptResultTh: '👟 ปล่อยรีเซลสนีกเกอร์แรร์สำเร็จ! กำไรสดๆ +฿9,200',
    declineResultTh: '🤝 แบ่งสิทธิ์ให้เพื่อนในกลุ่ม ได้ใจเพื่อนไปเต็มๆ',
  },
  {
    senderTh: 'กรมสรรพากร (แจ้งเตือนจริง)',
    titleTh: 'คืนภาษีเงินได้บุคคลธรรมดาประจำปี',
    bodyTh: 'ระบบตรวจสอบการลดหย่อนภาษีเรียบร้อย มียอดเงินคืนภาษีพร้อมโอนเข้าบัญชี PromptPay จำนวน ฿4,800',
    kind: 'opportunity',
    acceptLabelTh: 'รับเงินคืน PromptPay (+฿4,800)',
    declineLabelTh: 'เก็บไว้ก่อน',
    acceptCashDelta: 4800,
    acceptSmartsDelta: 1,
    acceptRepDelta: 2,
    declineSmartsDelta: 0,
    acceptResultTh: '🏦 รับเงินคืนภาษีเข้า PromptPay เรียบร้อย +฿4,800!',
    declineResultTh: '📄 รับทราบข้อความแจ้งเตือน',
  },
];

export function createInitialSmsInbox(day = 1): SmsInboxMessage[] {
  return [
    {
      smsId: `sms_init_1`,
      day,
      senderTh: THAI_SMS_TEMPLATES[0].senderTh,
      titleTh: THAI_SMS_TEMPLATES[0].titleTh,
      bodyTh: THAI_SMS_TEMPLATES[0].bodyTh,
      kind: 'scam',
      acceptLabelTh: THAI_SMS_TEMPLATES[0].acceptLabelTh,
      declineLabelTh: THAI_SMS_TEMPLATES[0].declineLabelTh,
      resolved: false,
      templateIndex: 0,
    },
    {
      smsId: `sms_init_2`,
      day,
      senderTh: THAI_SMS_TEMPLATES[2].senderTh,
      titleTh: THAI_SMS_TEMPLATES[2].titleTh,
      bodyTh: THAI_SMS_TEMPLATES[2].bodyTh,
      kind: 'opportunity',
      acceptLabelTh: THAI_SMS_TEMPLATES[2].acceptLabelTh,
      declineLabelTh: THAI_SMS_TEMPLATES[2].declineLabelTh,
      resolved: false,
      templateIndex: 2,
    },
  ];
}

export function generateDailySms(day: number, rng: () => number = Math.random): SmsInboxMessage {
  const idx = Math.floor(rng() * THAI_SMS_TEMPLATES.length);
  const tpl = THAI_SMS_TEMPLATES[idx];
  return {
    smsId: `sms_d${day}_${Math.floor(rng() * 100000)}`,
    day,
    senderTh: tpl.senderTh,
    titleTh: tpl.titleTh,
    bodyTh: tpl.bodyTh,
    kind: tpl.kind,
    acceptLabelTh: tpl.acceptLabelTh,
    declineLabelTh: tpl.declineLabelTh,
    resolved: false,
    templateIndex: idx,
  };
}

export function resolveSmsMessage(
  state: GameState,
  smsId: string,
  action: 'accept' | 'decline'
): { state: GameState; success: boolean; message: string } {
  const msg = state.smsInbox.find((m) => m.smsId === smsId);
  if (!msg || msg.resolved) {
    return { state, success: false, message: 'ข้อความนี้จัดการเรียบร้อยแล้ว' };
  }
  const tpl = THAI_SMS_TEMPLATES[msg.templateIndex] ?? THAI_SMS_TEMPLATES[0];

  let nextState = state;
  let resultMsg = tpl.declineResultTh;

  if (action === 'accept') {
    if (tpl.acceptCashDelta !== 0) {
      // Bound cash deduction safely even when cashThb is already in negative overdraft
      const safeDelta =
        tpl.acceptCashDelta < 0
          ? -Math.min(Math.max(0, state.cashThb), Math.abs(tpl.acceptCashDelta))
          : tpl.acceptCashDelta;
      if (safeDelta !== 0) {
        const tx = transact(nextState, safeDelta, tpl.titleTh);
        if (tx.success) nextState = tx.state;
      }
    }
    nextState = {
      ...nextState,
      stats: {
        ...nextState.stats,
        smarts: Math.max(0, Math.min(100, nextState.stats.smarts + tpl.acceptSmartsDelta)),
        reputation: Math.max(0, Math.min(100, nextState.stats.reputation + tpl.acceptRepDelta)),
      },
    };
    resultMsg = tpl.acceptResultTh;
  } else {
    nextState = {
      ...nextState,
      stats: {
        ...nextState.stats,
        smarts: Math.max(0, Math.min(100, nextState.stats.smarts + tpl.declineSmartsDelta)),
      },
    };
  }

  nextState = {
    ...nextState,
    smsInbox: nextState.smsInbox.map((m) => (m.smsId === smsId ? { ...m, resolved: true } : m)),
  };
  saveGameState(nextState);
  return { state: nextState, success: true, message: resultMsg };
}

export function startDatingPartner(
  state: GameState,
  candidateId: string
): { state: GameState; success: boolean; message: string } {
  const cand = DATING_CANDIDATES.find((c) => c.candidateId === candidateId);
  if (!cand) return { state, success: false, message: 'ไม่พบโปรไฟล์นี้' };
  if (state.stats.looks < cand.minLooksReq) {
    return {
      state,
      success: false,
      message: `ต้องมีค่าความดูดี (Drip) อย่างน้อย ${cand.minLooksReq}% (อัปเกรดชุด/นาฬิกา/มือถือเพิ่มได้!)`,
    };
  }
  const partner: PartnerProfile = {
    partnerId: cand.candidateId,
    nameTh: cand.nameTh,
    occupationTh: cand.occupationTh,
    avatarEmoji: cand.avatarEmoji,
    affection: 38,
    married: false,
    hasPrenup: false,
    metDay: state.day,
  };
  const next: GameState = {
    ...state,
    partner,
    stats: {
      ...state.stats,
      happiness: Math.min(100, state.stats.happiness + 12),
    },
  };
  saveGameState(next);
  return { state: next, success: true, message: `💘 แมตช์สำเร็จ! เริ่มคบหาดูใจกับ ${cand.nameTh}` };
}

export function goOnPartnerDate(
  state: GameState,
  tier: 'street' | 'rooftop' | 'yacht'
): { state: GameState; success: boolean; message: string } {
  if (!state.partner) return { state, success: false, message: 'คุณยังไม่มีคนคุย ลองแมตช์ในแอปความรักก่อน' };

  const cfg =
    tier === 'yacht'
      ? { cost: 45000, affGain: 28, happyGain: 20, label: 'ล่องเรือยอชต์ดินเนอร์ริมหาด' }
      : tier === 'rooftop'
        ? { cost: 6500, affGain: 16, happyGain: 12, label: 'ดินเนอร์ Rooftop Omakase สาทร' }
        : { cost: 850, affGain: 9, happyGain: 8, label: 'เดินกินสตรีทฟู้ดเยาวราช & คาเฟ่' };

  const tx = transact(state, -cfg.cost, `ออกเดต: ${cfg.label}`);
  if (!tx.success) return tx;

  const nextAff = Math.min(100, state.partner.affection + cfg.affGain);
  const next: GameState = {
    ...tx.state,
    partner: { ...state.partner, affection: nextAff },
    stats: {
      ...tx.state.stats,
      happiness: Math.min(100, tx.state.stats.happiness + cfg.happyGain),
      stress: Math.max(0, tx.state.stats.stress - 12),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `💕 พา ${state.partner.nameTh} ไป${cfg.label} (ความรัก ${nextAff}%)`,
  };
}

export function proposeMarriage(
  state: GameState,
  withPrenup: boolean
): { state: GameState; success: boolean; message: string } {
  if (!state.partner) return { state, success: false, message: 'ยังไม่มีแฟนให้ขอแต่งงาน' };
  if (state.partner.married) return { state, success: false, message: 'คุณแต่งงานกันเรียบร้อยแล้ว!' };
  if (state.partner.affection < 75) {
    return { state, success: false, message: `ต้องมีความรักอย่างน้อย 75% (ตอนนี้ ${state.partner.affection}%)` };
  }

  const ringCost = 68000;
  const tx = transact(state, -ringCost, 'แหวนเพชร & งานแต่งงาน');
  if (!tx.success) return tx;

  const next: GameState = {
    ...tx.state,
    partner: {
      ...state.partner,
      married: true,
      hasPrenup: withPrenup,
      affection: Math.min(100, state.partner.affection + 15),
    },
    stats: {
      ...tx.state.stats,
      happiness: 100,
      reputation: Math.min(100, tx.state.stats.reputation + 15),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `💍 ขอแต่งงานสำเร็จ! เข้าพิธีวิวาห์กับ ${state.partner.nameTh}${withPrenup ? ' (เซ็นสัญญาก่อนสมรส)' : ''}`,
  };
}

export function adoptPet(
  state: GameState,
  petId: string
): { state: GameState; success: boolean; message: string } {
  const pet = PET_CATALOG.find((p) => p.petId === petId);
  if (!pet) return { state, success: false, message: 'ไม่พบสัตว์เลี้ยงนี้' };
  if (state.pets.includes(petId)) return { state, success: false, message: `คุณรับเลี้ยง ${pet.nameTh} อยู่แล้ว` };

  const tx = transact(state, -pet.priceThb, `รับเลี้ยงสัตว์เลี้ยง ${pet.nameTh}`);
  if (!tx.success) return tx;

  const next: GameState = {
    ...tx.state,
    pets: [...tx.state.pets, petId],
    stats: {
      ...tx.state.stats,
      happiness: Math.min(100, tx.state.stats.happiness + pet.happinessBonus),
      stress: Math.max(0, tx.state.stats.stress - 10),
    },
  };
  saveGameState(next);
  return { state: next, success: true, message: `${pet.emoji} รับเลี้ยง "${pet.nameTh}" เข้าบ้านเรียบร้อย!` };
}

export function playWithPet(
  state: GameState,
  petId: string
): { state: GameState; success: boolean; message: string } {
  const pet = PET_CATALOG.find((p) => p.petId === petId);
  if (!pet) return { state, success: false, message: 'ไม่พบข้อมูลสัตว์เลี้ยง' };
  if (!state.pets.includes(pet.petId)) {
    return { state, success: false, message: `คุณยังไม่ได้รับเลี้ยง ${pet.nameTh}` };
  }

  const boughtTreat = state.cashThb >= 150;
  const txRes = boughtTreat ? transact(state, -150, `ซื้อขนมเล่นกับ${pet.nameTh}`).state : state;
  const happinessGain = boughtTreat ? 10 : 7;
  const funGain = boughtTreat ? 14 : 10;
  const socialGain = boughtTreat ? 12 : 9;
  const stressDrop = boughtTreat ? 12 : 8;

  const next: GameState = {
    ...txRes,
    stats: {
      ...txRes.stats,
      happiness: Math.min(100, txRes.stats.happiness + happinessGain),
      fun: Math.min(100, (txRes.stats.fun ?? 78) + funGain),
      social: Math.min(100, (txRes.stats.social ?? 75) + socialGain),
      stress: Math.max(0, txRes.stats.stress - stressDrop),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: boughtTreat
      ? `🐾 ให้ขนมและเล่นกับ ${pet.emoji} ${pet.nameTh} (-฿150) ความสุข +${happinessGain}, ความสนุก +${funGain}!`
      : `🐾 กอดเล่นกับ ${pet.emoji} ${pet.nameTh} ฟรี! ความสุข +${happinessGain}, ลดเครียด -${stressDrop}`,
  };
}

export function buyOrEquipSmartphone(
  state: GameState,
  phoneId: string
): { state: GameState; success: boolean; message: string } {
  const phone = getPhoneById(phoneId);
  const alreadyOwned = state.phonesOwned.includes(phone.phoneId);
  if (alreadyOwned) {
    const next: GameState = { ...state, activePhoneId: phone.phoneId };
    saveGameState(next);
    return { state: next, success: true, message: `📱 สลับมาใช้เครื่อง ${phone.nameTh} เรียบร้อย` };
  }

  const tx = transact(state, -phone.priceThb, `ซื้อมือถือ ${phone.nameTh}`);
  if (!tx.success) return tx;

  const next: GameState = {
    ...tx.state,
    activePhoneId: phone.phoneId,
    phonesOwned: [...tx.state.phonesOwned, phone.phoneId],
    stats: {
      ...tx.state.stats,
      looks: Math.min(100, tx.state.stats.looks + Math.ceil(phone.looksBonus / 3)),
      reputation: Math.min(100, tx.state.stats.reputation + Math.ceil(phone.reputationBonus / 3)),
    },
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `📱 ถอยมือถือใหม่ ${phone.nameTh} (-฿${phone.priceThb.toLocaleString('th-TH')}) Drip & ชื่อเสียงพุ่ง!`,
  };
}

export function tuneActiveVehicle(
  state: GameState,
  part: 'engine' | 'turbo' | 'nos' | 'repair'
): { state: GameState; success: boolean; message: string; newTopSpeed?: number } {
  const active =
    state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0];
  if (!active) return { state, success: false, message: 'คุณยังไม่มีรถในโรงรถ' };

  if (part === 'repair') {
    const cost = 3500;
    const tx = transact(state, -cost, `ซ่อมรถ & เติมน้ำมัน ${active.nameTh}`);
    if (!tx.success) return tx;
    const next: GameState = {
      ...tx.state,
      vehicles: tx.state.vehicles.map((v) =>
        v.instanceId === active.instanceId ? { ...v, fuel: 100, health: 100 } : v
      ),
    };
    saveGameState(next);
    return { state: next, success: true, message: `⛽ เติมน้ำมันเต็มถัง + ซ่อมตัวถัง ${active.nameTh} 100%` };
  }

  if (part === 'nos') {
    if (active.upgrades.nos) return { state, success: false, message: 'รถคันนี้ติดตั้งถัง NOS เรียบร้อยแล้ว' };
    const cost = 45000;
    const tx = transact(state, -cost, `ติดถัง NOS ${active.nameTh}`);
    if (!tx.success) return tx;
    const newTopSpeed = Math.min(78, active.topSpeed + 4);
    const next: GameState = {
      ...tx.state,
      vehicles: tx.state.vehicles.map((v) =>
        v.instanceId === active.instanceId
          ? { ...v, topSpeed: newTopSpeed, upgrades: { ...v.upgrades, nos: true } }
          : v
      ),
    };
    saveGameState(next);
    return { state: next, success: true, message: `🔥 ติดตั้ง NOS Twin-Bottle สำเร็จ!`, newTopSpeed };
  }

  const currentStage = part === 'engine' ? active.upgrades.engine : active.upgrades.turbo;
  if (currentStage >= 3) {
    return { state, success: false, message: `${part === 'engine' ? 'เครื่องยนต์' : 'เทอร์โบ'} อัปเกรดเต็ม Stage 3 แล้ว!` };
  }
  const nextStage = currentStage + 1;
  const cost = (part === 'engine' ? 35000 : 42000) * nextStage;
  const tx = transact(state, -cost, `จูน ${part} Stage ${nextStage}`);
  if (!tx.success) return tx;

  const speedBoost = part === 'engine' ? 4 : 5;
  const newTopSpeed = Math.min(82, active.topSpeed + speedBoost);
  const next: GameState = {
    ...tx.state,
    vehicles: tx.state.vehicles.map((v) =>
      v.instanceId === active.instanceId
        ? {
            ...v,
            topSpeed: newTopSpeed,
            upgrades: {
              ...v.upgrades,
              engine: part === 'engine' ? nextStage : v.upgrades.engine,
              turbo: part === 'turbo' ? nextStage : v.upgrades.turbo,
            },
          }
        : v
    ),
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🔧 อัปเกรด ${part === 'engine' ? 'เครื่องยนต์' : 'เทอร์โบ'} Stage ${nextStage} สำเร็จ! Top Speed เพิ่มขึ้น`,
    newTopSpeed,
  };
}

export function repaintActiveVehicle(
  state: GameState,
  colorHex: string,
  colorNameTh: string,
  priceThb: number
): { state: GameState; success: boolean; message: string } {
  const active =
    state.vehicles.find((v) => v.instanceId === state.activeVehicleInstanceId) ?? state.vehicles[0];
  if (!active) return { state, success: false, message: 'คุณยังไม่มีรถในโรงรถ' };

  const tx = transact(state, -priceThb, `ทำสีรถ ${colorNameTh}`);
  if (!tx.success) return tx;

  // GTA Pay & Spray bonus: repainting drops police heat and clears wanted stars!
  const next: GameState = {
    ...tx.state,
    heatLevel: 0,
    wantedLevel: 0,
    vehicles: tx.state.vehicles.map((v) =>
      v.instanceId === active.instanceId ? { ...v, colorHex } : v
    ),
  };
  saveGameState(next);
  return {
    state: next,
    success: true,
    message: `🎨 ทำสีรถใหม่ "${colorNameTh}" เรียบร้อย! (ล้างดาวตำรวจ & Heat 0% แบบ Pay & Spray)`,
  };
}
