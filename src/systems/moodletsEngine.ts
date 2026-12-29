import { GameState } from '../types/game';
import { saveGameState, transact } from '../state/gameState';
import { gainSkillXp } from './skillsSystem';

export type EmotionId =
  | 'confident'
  | 'energized'
  | 'happy'
  | 'focused'
  | 'tense'
  | 'uncomfortable'
  | 'embarrassed'
  | 'dazed'
  | 'fine';

export interface MoodletItem {
  id: string;
  emotion: EmotionId;
  weight: number;
  titleTh: string;
  reasonTh: string;
  icon: string;
}

export interface MoodSummary {
  dominant: EmotionId;
  labelTh: string;
  icon: string;
  badgeClass: string;
  activeMoodlets: MoodletItem[];
  careerPerfMult: number;
  trainingMult: number;
}

const EMOTION_META: Record<EmotionId, { labelTh: string; icon: string; badgeClass: string }> = {
  confident: {
    labelTh: 'มั่นใจ (Confident)',
    icon: '😎',
    badgeClass: 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200',
  },
  energized: {
    labelTh: 'คึกคัก (Energized)',
    icon: '⚡',
    badgeClass: 'bg-lime-500/20 border-lime-400/50 text-lime-200',
  },
  happy: {
    labelTh: 'มีความสุข (Happy)',
    icon: '😊',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
  },
  focused: {
    labelTh: 'โฟกัสสูง (Focused)',
    icon: '🧠',
    badgeClass: 'bg-violet-500/20 border-violet-400/50 text-violet-200',
  },
  tense: {
    labelTh: 'ตึงเครียด (Tense)',
    icon: '💢',
    badgeClass: 'bg-orange-500/25 border-orange-400/60 text-orange-200',
  },
  uncomfortable: {
    labelTh: 'ไม่สบายตัว (Uncomfortable)',
    icon: '😖',
    badgeClass: 'bg-amber-600/25 border-amber-400/60 text-amber-200',
  },
  embarrassed: {
    labelTh: 'เสียอาการ (Embarrassed)',
    icon: '😳',
    badgeClass: 'bg-rose-500/25 border-rose-400/60 text-rose-200',
  },
  dazed: {
    labelTh: 'มึนง่วง (Dazed)',
    icon: '😵',
    badgeClass: 'bg-purple-600/25 border-purple-400/60 text-purple-200',
  },
  fine: {
    labelTh: 'ปกติ (Fine)',
    icon: '🙂',
    badgeClass: 'bg-slate-600/30 border-slate-400/40 text-slate-200',
  },
};

const EMOTION_PRIORITY: readonly EmotionId[] = [
  'embarrassed',
  'dazed',
  'tense',
  'uncomfortable',
  'confident',
  'focused',
  'energized',
  'happy',
  'fine',
];

export function computePlayerMoodlets(state: GameState): MoodSummary {
  const s = state.stats;
  const thirst = s.thirst ?? 85;
  const bladder = s.bladder ?? 85;
  const hygiene = s.hygiene ?? 82;
  const comfort = s.comfort ?? 80;
  const fitness = s.fitness ?? 55;
  const injury = s.injury ?? 0;

  const activeMoodlets: MoodletItem[] = [];

  // Negative survival / comfort / tension moodlets
  if (s.hunger <= 25) {
    activeMoodlets.push({
      id: 'hungry',
      emotion: 'uncomfortable',
      weight: 3,
      titleTh: 'หิวโซท้องร้อง',
      reasonTh: 'ความอิ่มเหลือต่ำ ต้องรีบหาของกินหรือทำอาหาร',
      icon: '🍽️',
    });
  }
  if (thirst <= 25) {
    activeMoodlets.push({
      id: 'thirsty',
      emotion: 'uncomfortable',
      weight: 3,
      titleTh: 'กระหายน้ำจัด',
      reasonTh: 'ร่างกายขาดน้ำ แวะ 7-24 หรือคาเฟ่ด่วน',
      icon: '🥤',
    });
  }
  if (bladder <= 20) {
    activeMoodlets.push({
      id: 'bladder',
      emotion: 'embarrassed',
      weight: 4,
      titleTh: 'ปวดห้องน้ำสุดขีด',
      reasonTh: 'ควรเข้าห้องน้ำก่อนเสียบุคลิกภาพ',
      icon: '🚽',
    });
  }
  if (hygiene <= 25) {
    activeMoodlets.push({
      id: 'hygiene',
      emotion: 'uncomfortable',
      weight: 2,
      titleTh: 'ตัวเหนียวเหงื่อ',
      reasonTh: 'ไม่ได้อาบน้ำนาน เสียเสน่ห์และความสบายตัว',
      icon: '🧼',
    });
  }
  if (s.energy <= 20) {
    activeMoodlets.push({
      id: 'sleepy',
      emotion: 'dazed',
      weight: 3,
      titleTh: 'ง่วงจัดใกล้หลับใน',
      reasonTh: 'พลังชีวิตเหนื่อยล้า ควรงีบพักหรือนอนข้ามวัน',
      icon: '😴',
    });
  }
  if (s.stress >= 75 || s.tilt >= 70) {
    activeMoodlets.push({
      id: 'stressed',
      emotion: 'tense',
      weight: 3,
      titleTh: 'เครียดสะสม/หัวร้อน',
      reasonTh: 'ความเครียดสูง ลองพักผ่อน นั่งโซฟา หรือสปา',
      icon: '💢',
    });
  }
  if (state.wantedLevel >= 1) {
    activeMoodlets.push({
      id: 'wanted',
      emotion: 'tense',
      weight: 4,
      titleTh: 'ถูกตำรวจไล่ล่า',
      reasonTh: `มีหมายจับ ${state.wantedLevel} ดาว ต้องสลัดตำรวจหรือเคลียร์คดี`,
      icon: '🚨',
    });
  }
  if (injury >= 25) {
    activeMoodlets.push({
      id: 'injured',
      emotion: 'uncomfortable',
      weight: 3,
      titleTh: 'บาดเจ็บต้องการแพทย์',
      reasonTh: `บาดเจ็บ ${Math.round(injury)}% แวะโรงพยาบาลกรุงเทพเพื่อรักษา`,
      icon: '🩹',
    });
  }

  // Positive moodlets
  if (fitness >= 75 && s.energy >= 60) {
    activeMoodlets.push({
      id: 'fit_energized',
      emotion: 'energized',
      weight: 2,
      titleTh: 'ฟิตปั๋งเต็มพลัง',
      reasonTh: 'ร่างกายฟิตพร้อมลุยทุกกิจกรรมและขับซิ่ง',
      icon: '⚡',
    });
  }
  if (s.smarts >= 70 && s.stress <= 45) {
    activeMoodlets.push({
      id: 'sharp_focus',
      emotion: 'focused',
      weight: 2,
      titleTh: 'สมาธิเฉียบคม',
      reasonTh: 'สมองปลอดโปร่ง เหมาะกับงานเทค เทรด และสอบ',
      icon: '🧠',
    });
  }
  if (s.looks >= 70 || s.reputation >= 65) {
    activeMoodlets.push({
      id: 'confident_drip',
      emotion: 'confident',
      weight: 2,
      titleTh: 'ออร่ามั่นใจเกินร้อย',
      reasonTh: 'การแต่งตัวและชื่อเสียงช่วยเสริมบารมี',
      icon: '😎',
    });
  }
  if (comfort >= 85 && hygiene >= 80) {
    activeMoodlets.push({
      id: 'fresh_comfy',
      emotion: 'happy',
      weight: 2,
      titleTh: 'สบายตัวสดชื่น',
      reasonTh: 'ตัวหอมและพักผ่อนในที่อยู่อาศัยแสนสบาย',
      icon: '✨',
    });
  }
  if (state.partner && state.partner.affection >= 75) {
    activeMoodlets.push({
      id: 'in_love',
      emotion: 'happy',
      weight: 2,
      titleTh: 'กำลังอินเลิฟ',
      reasonTh: `ความสัมพันธ์กับ ${state.partner.nameTh} หวานชื่น`,
      icon: '💕',
    });
  }
  if (state.pets.length > 0) {
    activeMoodlets.push({
      id: 'pet_love',
      emotion: 'happy',
      weight: 1,
      titleTh: 'ฮีลใจกับสัตว์เลี้ยง',
      reasonTh: `มีเพื่อนคู่ใจ ${state.pets.length} ตัวคอยต้อนรับที่บ้าน`,
      icon: '🐾',
    });
  }

  let dominant: EmotionId = 'fine';
  if (activeMoodlets.length > 0) {
    const scores = new Map<EmotionId, number>();
    for (const m of activeMoodlets) {
      scores.set(m.emotion, (scores.get(m.emotion) ?? 0) + m.weight);
    }
    let bestScore = -1;
    for (const emo of EMOTION_PRIORITY) {
      const sc = scores.get(emo) ?? 0;
      if (sc > bestScore && sc > 0) {
        bestScore = sc;
        dominant = emo;
      }
    }
  }

  let careerPerfMult = 1.0;
  let trainingMult = 1.0;
  if (dominant === 'confident' || dominant === 'focused' || dominant === 'energized') {
    careerPerfMult = 1.15;
    trainingMult = 1.2;
  } else if (dominant === 'happy') {
    careerPerfMult = 1.08;
    trainingMult = 1.1;
  } else if (
    dominant === 'tense' ||
    dominant === 'uncomfortable' ||
    dominant === 'embarrassed' ||
    dominant === 'dazed'
  ) {
    careerPerfMult = 0.85;
    trainingMult = 0.85;
  }

  const meta = EMOTION_META[dominant];
  return {
    dominant,
    labelTh: meta.labelTh,
    icon: meta.icon,
    badgeClass: meta.badgeClass,
    activeMoodlets: activeMoodlets.sort((a, b) => b.weight - a.weight),
    careerPerfMult,
    trainingMult,
  };
}

export interface EmotionUnlockedAction {
  actionId: string;
  emotionRequired: EmotionId | 'any';
  icon: string;
  titleTh: string;
  descTh: string;
  costThb?: number;
  energyCost?: number;
}

export function getEmotionUnlockedActions(mood: MoodSummary, state: GameState): EmotionUnlockedAction[] {
  const actions: EmotionUnlockedAction[] = [];

  if (mood.dominant === 'confident') {
    actions.push({
      actionId: 'emo_negotiate_bonus',
      emotionRequired: 'confident',
      icon: '💼',
      titleTh: 'เจรจาขอโบนัส / ค่าตัวเพิ่ม',
      descTh: 'ใช้ออร่าความมั่นใจเรียกโบนัสพิเศษและเพิ่มเสน่ห์ (Charisma +6 XP)',
      energyCost: 12,
    });
    actions.push({
      actionId: 'emo_bold_flirt',
      emotionRequired: 'confident',
      icon: '🌹',
      titleTh: state.partner ? 'เซอร์ไพรส์แฟนแบบตัวตึง' : 'ปล่อยเสน่ห์จีบกลางกรุง',
      descTh: 'เพิ่มชื่อเสียง เสน่ห์ และความสัมพันธ์คนรู้ใจ',
      costThb: 500,
      energyCost: 10,
    });
  } else if (mood.dominant === 'focused') {
    actions.push({
      actionId: 'emo_market_analysis',
      emotionRequired: 'focused',
      icon: '📊',
      titleTh: 'วิเคราะห์ตลาดเชิงลึก',
      descTh: 'ได้ทิปข้อมูลลงทุน/ฟรีแลนซ์ +฿1,200 ถึง ฿3,500 และ Coding +8 XP',
      energyCost: 16,
    });
    actions.push({
      actionId: 'emo_sprint_study',
      emotionRequired: 'focused',
      icon: '📚',
      titleTh: 'ติวเข้มแบบ Flow State',
      descTh: 'เพิ่มความฉลาด +4% และคะแนนสอบปริญญาปัจจุบัน (ถ้าลงเรียนอยู่)',
      energyCost: 14,
    });
  } else if (mood.dominant === 'energized') {
    actions.push({
      actionId: 'emo_drift_drill',
      emotionRequired: 'energized',
      icon: '🏎️',
      titleTh: 'ซ้อมไลน์ดริฟท์บนเขา',
      descTh: 'เพิ่มสกิล Driving +10 XP และ Mechanics +4 XP พร้อมลดเครียด',
      energyCost: 18,
    });
    actions.push({
      actionId: 'emo_intense_workout',
      emotionRequired: 'energized',
      icon: '💪',
      titleTh: 'ออกกำลังกายสายโหด',
      descTh: 'เพิ่มความฟิต +6 และสกิล Fitness +10 XP',
      energyCost: 18,
    });
  } else if (
    mood.dominant === 'tense' ||
    mood.dominant === 'uncomfortable' ||
    mood.dominant === 'embarrassed' ||
    mood.dominant === 'dazed'
  ) {
    actions.push({
      actionId: 'emo_cold_shower',
      emotionRequired: mood.dominant,
      icon: '🚿',
      titleTh: 'อาบน้ำเย็นรีเซ็ตสมอง',
      descTh: 'ลดเครียด -22 · ลดหัวร้อน -20 · คืนความสดชื่นทันที',
      energyCost: 0,
    });
    actions.push({
      actionId: 'emo_street_food_comfort',
      emotionRequired: mood.dominant,
      icon: '🍜',
      titleTh: 'กินก๋วยเตี๋ยวเรือปลอบใจ',
      descTh: 'จ่าย ฿120 เติมความอิ่ม +30 · ความสุข +15 · ลดเครียด -12',
      costThb: 120,
      energyCost: 0,
    });
    actions.push({
      actionId: 'emo_midnight_drive',
      emotionRequired: mood.dominant,
      icon: '🌃',
      titleTh: 'ขับรถรับลมคลายเครียด',
      descTh: 'ลดเครียด -28 · เพิ่ม Driving +5 XP · ความสุข +10',
      energyCost: 10,
    });
  } else {
    actions.push({
      actionId: 'emo_cook_meal',
      emotionRequired: 'any',
      icon: '🍳',
      titleTh: 'ทำอาหารกินเองประหยัดงบ',
      descTh: 'จ่าย ฿80 เติมความอิ่ม +28 และอัปสกิล Cooking +8 XP',
      costThb: 80,
      energyCost: 8,
    });
    actions.push({
      actionId: 'emo_diy_tune',
      emotionRequired: 'any',
      icon: '🔧',
      titleTh: 'เช็กช่วงล่าง & จูนรถเอง',
      descTh: 'เพิ่มสกิล Mechanics +8 XP (ลดค่าซ่อมสูงสุด 35%)',
      energyCost: 12,
    });
  }

  return actions;
}

export function applyEmotionAction(
  state: GameState,
  actionId: string
): { state: GameState; success: boolean; message: string } {
  const s = state.stats;
  const mood = computePlayerMoodlets(state);

  const spend = (cost: number, label: string): { ok: boolean; st: GameState; msg: string } => {
    if (cost <= 0) return { ok: true, st: state, msg: '' };
    const tx = transact(state, -cost, label);
    return { ok: tx.success, st: tx.state, msg: tx.message };
  };

  if (actionId === 'emo_negotiate_bonus') {
    if (s.energy < 12) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡12%)' };
    const bonus = state.career ? Math.max(1000, Math.round((state.career.monthlySalaryThb / 22) * 0.45)) : 1200;
    const tx = transact(state, bonus, 'เจรจาขอโบนัสพิเศษ (Confident)');
    const sk = gainSkillXp(tx.state, 'charisma', 6, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      stats: { ...sk.state.stats, energy: Math.max(0, s.energy - 12), reputation: Math.min(100, s.reputation + 2) },
    };
    saveGameState(next);
    return { state: next, success: true, message: `💼 เจรจาสำเร็จ! ได้โบนัส +฿${bonus.toLocaleString('th-TH')} · Charisma +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_bold_flirt') {
    if (s.energy < 10) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡10%)' };
    const paid = spend(500, 'เซอร์ไพรส์/เดตสุดมั่นใจ');
    if (!paid.ok) return { state, success: false, message: paid.msg };
    const sk = gainSkillXp(paid.st, 'charisma', 8, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      partner: sk.state.partner
        ? { ...sk.state.partner, affection: Math.min(100, sk.state.partner.affection + 8) }
        : null,
      stats: {
        ...sk.state.stats,
        energy: Math.max(0, s.energy - 10),
        happiness: Math.min(100, s.happiness + 14),
        social: Math.min(100, (s.social ?? 70) + 18),
        looks: Math.min(100, s.looks + 1),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🌹 ออร่าจับสุดๆ! ความสุข +14 · เสน่ห์ +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_market_analysis') {
    if (s.energy < 16) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡16%)' };
    const gain = 1200 + Math.round(((s.smarts + (state.skills?.coding ?? 5)) / 200) * 2300);
    const tx = transact(state, gain, 'วิเคราะห์ตลาด/ฟรีแลนซ์ (Focused)');
    const sk = gainSkillXp(tx.state, 'coding', 8, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      stats: { ...sk.state.stats, energy: Math.max(0, s.energy - 16), smarts: Math.min(100, s.smarts + 2) },
    };
    saveGameState(next);
    return { state: next, success: true, message: `📊 วิเคราะห์เฉียบ! รับรายได้เสริม +฿${gain.toLocaleString('th-TH')} · Coding +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_sprint_study') {
    if (s.energy < 14) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡14%)' };
    const sk = gainSkillXp(state, 'coding', 6, mood.trainingMult, false);
    const nextEdu = sk.state.activeEducation
      ? { ...sk.state.activeEducation, studyScore: Math.min(100, sk.state.activeEducation.studyScore + 12) }
      : null;
    const next: GameState = {
      ...sk.state,
      activeEducation: nextEdu,
      stats: { ...sk.state.stats, energy: Math.max(0, s.energy - 14), smarts: Math.min(100, s.smarts + 4) },
    };
    saveGameState(next);
    return {
      state: next,
      success: true,
      message: `📚 ติวเข้ม Flow State! ฉลาด +4%${nextEdu ? ` · คะแนนเก็บปริญญา +12 (${nextEdu.studyScore}/100)` : ''}`,
    };
  }

  if (actionId === 'emo_drift_drill') {
    if (s.energy < 18) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡18%)' };
    const s1 = gainSkillXp(state, 'driving', 10, mood.trainingMult, false);
    const s2 = gainSkillXp(s1.state, 'mechanics', 4, mood.trainingMult, false);
    const next: GameState = {
      ...s2.state,
      stats: {
        ...s2.state.stats,
        energy: Math.max(0, s.energy - 18),
        stress: Math.max(0, s.stress - 14),
        fun: Math.min(100, (s.fun ?? 65) + 18),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🏎️ ซ้อมดริฟท์สุดมันส์! Driving +${s1.gainedXp} XP · Mechanics +${s2.gainedXp} XP` };
  }

  if (actionId === 'emo_intense_workout') {
    if (s.energy < 18) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡18%)' };
    const sk = gainSkillXp(state, 'fitness', 10, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      stats: {
        ...sk.state.stats,
        energy: Math.max(0, s.energy - 18),
        fitness: Math.min(100, (s.fitness ?? 55) + 6),
        health: Math.min(100, s.health + 4),
        stress: Math.max(0, s.stress - 10),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `💪 ฟิตจัด! ความฟิต +6 · Fitness +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_cold_shower') {
    const next: GameState = {
      ...state,
      stats: {
        ...s,
        hygiene: Math.min(100, (s.hygiene ?? 75) + 35),
        stress: Math.max(0, s.stress - 22),
        tilt: Math.max(0, s.tilt - 20),
        comfort: Math.min(100, (s.comfort ?? 75) + 18),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: '🚿 อาบน้ำเย็นสดชื่น! เครียด -22 · หัวร้อน -20' };
  }

  if (actionId === 'emo_street_food_comfort') {
    const paid = spend(120, 'ก๋วยเตี๋ยวเรือปลอบใจ');
    if (!paid.ok) return { state, success: false, message: paid.msg };
    const next: GameState = {
      ...paid.st,
      stats: {
        ...paid.st.stats,
        hunger: Math.min(100, s.hunger + 30),
        thirst: Math.min(100, (s.thirst ?? 80) + 15),
        happiness: Math.min(100, s.happiness + 15),
        stress: Math.max(0, s.stress - 12),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: '🍜 ก๋วยเตี๋ยวเรือฮีลใจ! อิ่ม +30 · ความสุข +15 · เครียด -12' };
  }

  if (actionId === 'emo_midnight_drive') {
    if (s.energy < 10) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡10%)' };
    const sk = gainSkillXp(state, 'driving', 5, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      stats: {
        ...sk.state.stats,
        energy: Math.max(0, s.energy - 10),
        stress: Math.max(0, s.stress - 28),
        tilt: Math.max(0, s.tilt - 25),
        happiness: Math.min(100, s.happiness + 10),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🌃 ลมเย็นกลางคืนช่วยได้มาก! เครียด -28 · Driving +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_cook_meal') {
    const paid = spend(80, 'วัตถุดิบทำอาหารเอง');
    if (!paid.ok) return { state, success: false, message: paid.msg };
    const sk = gainSkillXp(paid.st, 'cooking', 8, mood.trainingMult, false);
    const bonusMood = Math.round(((sk.newXp) / 100) * 18);
    const next: GameState = {
      ...sk.state,
      stats: {
        ...sk.state.stats,
        energy: Math.max(0, s.energy - 8),
        hunger: Math.min(100, s.hunger + 28),
        happiness: Math.min(100, s.happiness + 8 + bonusMood),
      },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🍳 ทำอาหารเองประหยัดสุดๆ! อิ่ม +28 · Cooking +${sk.gainedXp} XP` };
  }

  if (actionId === 'emo_diy_tune') {
    if (s.energy < 12) return { state, success: false, message: 'พลังงานไม่พอ (ต้องการ ⚡12%)' };
    const sk = gainSkillXp(state, 'mechanics', 8, mood.trainingMult, false);
    const next: GameState = {
      ...sk.state,
      stats: { ...sk.state.stats, energy: Math.max(0, s.energy - 12) },
    };
    saveGameState(next);
    return { state: next, success: true, message: `🔧 จูนช่วงล่างด้วยตัวเอง! Mechanics +${sk.gainedXp} XP (Lv.${sk.newLevel})` };
  }

  return { state, success: false, message: 'ไม่พบกิจกรรมนี้' };
}


