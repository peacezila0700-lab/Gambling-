import { GameState, PlayerSkills, SkillKey } from '../types/game';
import { saveGameState } from '../state/gameState';

export interface SkillMeta {
  key: SkillKey;
  labelTh: string;
  icon: string;
  perkSummaryTh: string;
  colorClass: string;
}

export const SKILL_META: Record<SkillKey, SkillMeta> = {
  driving: {
    key: 'driving',
    labelTh: 'การขับขี่ & ดริฟท์',
    icon: '🏎️',
    perkSummaryTh: 'เพิ่มค่าจ้างงานขับ 3D / Touge และโบนัสดริฟท์สูงสุด +45%',
    colorClass: 'from-cyan-500 to-blue-500',
  },
  cooking: {
    key: 'cooking',
    labelTh: 'ทำอาหาร',
    icon: '🍳',
    perkSummaryTh: 'เพิ่มบัฟอารมณ์และความอิ่มจากมื้ออาหารทำเอง',
    colorClass: 'from-amber-400 to-orange-500',
  },
  mechanics: {
    key: 'mechanics',
    labelTh: 'ช่างยนต์ & จูนนิ่ง',
    icon: '🔧',
    perkSummaryTh: 'ลดค่าซ่อมรถและค่าอัปเกรดอะไหล่สูงสุด 35%',
    colorClass: 'from-slate-300 to-emerald-400',
  },
  coding: {
    key: 'coding',
    labelTh: 'เขียนโค้ด & AI',
    icon: '💻',
    perkSummaryTh: 'เพิ่มรายได้งานเทค/ฟรีแลนซ์และคะแนนสอบคณะวิศวะ/คอมฯ',
    colorClass: 'from-violet-400 to-indigo-500',
  },
  charisma: {
    key: 'charisma',
    labelTh: 'เสน่ห์ & เจรจา',
    icon: '🗣️',
    perkSummaryTh: 'เพิ่มโอกาสเจรจาโบนัส, ต่อรองราคา และความสัมพันธ์ NPC',
    colorClass: 'from-pink-400 to-rose-500',
  },
  fitness: {
    key: 'fitness',
    labelTh: 'ความฟิต & พละกำลัง',
    icon: '💪',
    perkSummaryTh: 'ลดพลังงานที่เสียต่อวันและเพิ่มโอกาสได้อารมณ์คึกคัก (Energized)',
    colorClass: 'from-lime-400 to-emerald-500',
  },
};

export const ALL_SKILL_KEYS: readonly SkillKey[] = [
  'driving',
  'cooking',
  'mechanics',
  'coding',
  'charisma',
  'fitness',
];

export const DEFAULT_PLAYER_SKILLS: PlayerSkills = {
  driving: 10,
  cooking: 5,
  mechanics: 5,
  coding: 5,
  charisma: 10,
  fitness: 15,
};

export function getPlayerSkills(state: GameState): PlayerSkills {
  return {
    driving: state.skills?.driving ?? DEFAULT_PLAYER_SKILLS.driving,
    cooking: state.skills?.cooking ?? DEFAULT_PLAYER_SKILLS.cooking,
    mechanics: state.skills?.mechanics ?? DEFAULT_PLAYER_SKILLS.mechanics,
    coding: state.skills?.coding ?? DEFAULT_PLAYER_SKILLS.coding,
    charisma: state.skills?.charisma ?? DEFAULT_PLAYER_SKILLS.charisma,
    fitness: state.skills?.fitness ?? DEFAULT_PLAYER_SKILLS.fitness,
  };
}

/** Converts raw skill XP (0..100) into Sims-style level 1..10. */
export function getSkillLevel(xp: number): number {
  return computeSkillLevel(xp);
}

/**
 * Clean 1..10 mapping:
 * 0-9 => Lv 1, 10-19 => Lv 2, ..., 90-100 => Lv 10
 */
export function computeSkillLevel(xp: number): number {
  const clamped = Math.max(0, Math.min(100, Math.floor(xp)));
  return Math.min(10, Math.floor(clamped / 10) + 1);
}

export function gainSkillXp(
  state: GameState,
  skill: SkillKey,
  baseXp: number,
  moodMult = 1.0,
  persist = true
): { state: GameState; gainedXp: number; newXp: number; prevLevel: number; newLevel: number; leveledUp: boolean } {
  const current = getPlayerSkills(state);
  const prevXp = current[skill];
  const prevLevel = computeSkillLevel(prevXp);
  const gainedXp = Math.max(1, Math.round(baseXp * Math.max(0.5, moodMult)));
  const newXp = Math.min(100, prevXp + gainedXp);
  const newLevel = computeSkillLevel(newXp);
  const nextSkills: PlayerSkills = {
    ...current,
    [skill]: newXp,
  };
  const nextState: GameState = {
    ...state,
    skills: nextSkills,
  };
  if (persist) {
    saveGameState(nextState);
  }
  return {
    state: nextState,
    gainedXp,
    newXp,
    prevLevel,
    newLevel,
    leveledUp: newLevel > prevLevel,
  };
}

/** Repair / tuning parts discount from Mechanics skill (0% to 35%). */
export function getMechanicsDiscountPct(skills?: Partial<PlayerSkills>): number {
  const xp = Math.max(0, Math.min(100, skills?.mechanics ?? DEFAULT_PLAYER_SKILLS.mechanics));
  return Math.round((xp / 100) * 35);
}

/** Street gig & Touge Time Attack payout multiplier from Driving skill (1.0x to 1.45x). */
export function getDrivingPayoutMult(skills?: Partial<PlayerSkills>): number {
  const xp = Math.max(0, Math.min(100, skills?.driving ?? DEFAULT_PLAYER_SKILLS.driving));
  return Number((1 + (xp / 100) * 0.45).toFixed(3));
}

/** Extra mood/happiness & hunger bonus from Cooking skill (0 to +18). */
export function getCookingMoodBonus(skills?: Partial<PlayerSkills>): number {
  const xp = Math.max(0, Math.min(100, skills?.cooking ?? DEFAULT_PLAYER_SKILLS.cooking));
  return Math.round((xp / 100) * 18);
}

/** Negotiation / bonus multiplier from Charisma skill (1.0x to 1.25x). */
export function getCharismaBonusMult(skills?: Partial<PlayerSkills>): number {
  const xp = Math.max(0, Math.min(100, skills?.charisma ?? DEFAULT_PLAYER_SKILLS.charisma));
  return Number((1 + (xp / 100) * 0.25).toFixed(3));
}
