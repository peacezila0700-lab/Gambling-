import { GameState } from '../types/game';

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
