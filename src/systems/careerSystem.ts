import { GameState } from '../types/game';
import { CAREER_CATALOG, CareerDef, UNIVERSITY_COURSES } from '../data/careers';
import { saveGameState, transact } from '../state/gameState';

/**
 * Progressive Thai Personal Income Tax (2026 approximation based on annualized salary).
 * Returns effective tax rate between 0% and 35%.
 */
export function calculateThaiIncomeTaxRate(monthlySalaryThb: number): number {
  const annual = Math.max(0, monthlySalaryThb) * 12;
  if (annual <= 300000) return 0; // Exempt after standard deductions
  if (annual <= 500000) return 0.05;
  if (annual <= 750000) return 0.1;
  if (annual <= 1000000) return 0.15;
  if (annual <= 2000000) return 0.2;
  if (annual <= 5000000) return 0.28;
  return 0.35;
}

export function getSalaryForLevel(career: CareerDef, level: number): number {
  const clamped = Math.max(1, Math.min(5, level));
  const ratio = (clamped - 1) / 4;
  return Math.floor(career.entrySalaryThb + (career.seniorSalaryThb - career.entrySalaryThb) * ratio);
}

export function applyForCareer(
  state: GameState,
  careerId: string
): { state: GameState; success: boolean; message: string } {
  const career = CAREER_CATALOG.find((c) => c.careerId === careerId);
  if (!career) return { state, success: false, message: 'ไม่พบตำแหน่งงานนี้' };

  if (state.stats.smarts < career.minSmartsReq) {
    return {
      state,
      success: false,
      message: `ต้องการความฉลาดอย่างน้อย ${career.minSmartsReq}% (ปัจจุบัน ${state.stats.smarts}%)`,
    };
  }
  if (state.stats.looks < career.minLooksReq) {
    return {
      state,
      success: false,
      message: `ต้องการเสน่ห์ Drip อย่างน้อย ${career.minLooksReq}% (ปัจจุบัน ${state.stats.looks}%)`,
    };
  }
  if (career.requiredDegreeId && !state.degrees.includes(career.requiredDegreeId)) {
    const course = UNIVERSITY_COURSES.find((u) => u.degreeId === career.requiredDegreeId);
    return {
      state,
      success: false,
      message: `ต้องเรียนจบ "${course?.titleTh ?? career.requiredDegreeId}" ก่อนสมัครงานนี้`,
    };
  }

  const category = career.categoryTh.includes('พาร์ทไทม์')
    ? 'hourly'
    : career.entrySalaryThb >= 90000 || career.categoryTh.includes('ธุรกิจ') || career.categoryTh.includes('ผู้บริหาร')
    ? 'business'
    : career.entrySalaryThb < 25000
    ? 'daily'
    : 'corporate';

  const nextState: GameState = {
    ...state,
    career: {
      careerId: career.careerId,
      titleTh: career.titleTh,
      category,
      stage: 'full_time',
      level: 1,
      monthlySalaryThb: career.entrySalaryThb,
      performance: 50,
      workedToday: false,
      shiftsCompleted: 0,
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎉 ได้งาน "${career.titleTh}" เงินเดือนเริ่มต้น ฿${career.entrySalaryThb.toLocaleString('th-TH')}/เดือน!`,
  };
}

export function workCareerShift(
  state: GameState
): { state: GameState; success: boolean; message: string; promoted: boolean } {
  if (!state.career) {
    return { state, success: false, message: 'คุณยังไม่มีงานประจำ — กรุณาสมัครงานก่อน', promoted: false };
  }
  const def = CAREER_CATALOG.find((c) => c.careerId === state.career!.careerId);
  if (!def) {
    return { state, success: false, message: 'ไม่พบข้อมูลสายงาน', promoted: false };
  }
  if (state.career.workedToday) {
    return {
      state,
      success: false,
      message: 'วันนี้คุณทำงานครบกะแล้ว — กลับบ้านนอนพักข้ามวันเพื่อรับกะใหม่',
      promoted: false,
    };
  }
  if (state.stats.energy < def.energyCostPerShift) {
    return {
      state,
      success: false,
      message: `พลังงานไม่พอทำงาน (ต้องการ ⚡${def.energyCostPerShift}%) — กินอาหารหรือนอนพักก่อน`,
      promoted: false,
    };
  }

  // Daily gross pay is 1/22 of monthly salary (realistic 22 Thai working days/month)
  const grossPay = Math.max(500, Math.floor(state.career.monthlySalaryThb / 22));
  const taxRate = calculateThaiIncomeTaxRate(state.career.monthlySalaryThb);
  const taxWithheld = Math.floor(grossPay * taxRate);
  const netPay = Math.max(400, grossPay - taxWithheld);

  const tx = transact(state, netPay, `ค่าจ้างประจำวัน ${state.career.titleTh}`);
  if (!tx.success) {
    return { state, success: false, message: tx.message, promoted: false };
  }

  const nextShifts = state.career.shiftsCompleted + 1;
  const nextPerf = Math.min(100, state.career.performance + 12);
  let nextLevel = state.career.level;
  let promoted = false;
  if (nextLevel < 5 && nextShifts % 4 === 0 && nextPerf >= 80) {
    nextLevel += 1;
    promoted = true;
  }
  const nextSalary = getSalaryForLevel(def, nextLevel);

  const nextState: GameState = {
    ...tx.state,
    career: {
      ...tx.state.career!,
      level: nextLevel,
      monthlySalaryThb: nextSalary,
      performance: promoted ? 65 : nextPerf,
      workedToday: true,
      shiftsCompleted: nextShifts,
    },
    stats: {
      ...tx.state.stats,
      energy: Math.max(0, tx.state.stats.energy - def.energyCostPerShift),
      stress: Math.min(100, tx.state.stats.stress + def.stressGainPerShift),
      hunger: Math.max(5, tx.state.stats.hunger - 12),
      smarts: Math.min(100, tx.state.stats.smarts + 1),
      reputation: Math.min(100, tx.state.stats.reputation + (promoted ? 6 : 1)),
    },
    ledger: {
      ...tx.state.ledger,
      totalTaxPaidThb: tx.state.ledger.totalTaxPaidThb + taxWithheld,
      daysWorked: tx.state.ledger.daysWorked + 1,
    },
  };
  saveGameState(nextState);

  const taxNote = taxWithheld > 0 ? ` (หักภาษี ฿${taxWithheld.toLocaleString('th-TH')})` : '';
  const promoNote = promoted
    ? ` 🏆 เลื่อนขั้นเป็นระดับ ${nextLevel} (฿${nextSalary.toLocaleString('th-TH')}/เดือน)!`
    : '';
  return {
    state: nextState,
    success: true,
    message: `💼 ทำงานสำเร็จ รับสุทธิ +฿${netPay.toLocaleString('th-TH')}${taxNote}${promoNote}`,
    promoted,
  };
}

export function enrollUniversityCourse(
  state: GameState,
  degreeId: string
): { state: GameState; success: boolean; message: string } {
  const course = UNIVERSITY_COURSES.find((c) => c.degreeId === degreeId);
  if (!course) return { state, success: false, message: 'ไม่พบหลักสูตรนี้' };
  if (state.degrees.includes(degreeId)) {
    return { state, success: false, message: `คุณเรียนจบ ${course.titleTh} แล้ว` };
  }
  if (state.stats.energy < course.energyCost) {
    return { state, success: false, message: `พลังงานไม่พอเรียน (ต้องการ ⚡${course.energyCost}%)` };
  }

  const tx = transact(state, -course.tuitionThb, `ค่าเทอม ${course.titleTh}`);
  if (!tx.success) return tx;

  const nextState: GameState = {
    ...tx.state,
    degrees: [...tx.state.degrees, degreeId],
    stats: {
      ...tx.state.stats,
      energy: Math.max(0, tx.state.stats.energy - course.energyCost),
      smarts: Math.min(100, tx.state.stats.smarts + course.smartsGain),
      looks: Math.min(100, tx.state.stats.looks + course.looksGain),
      reputation: Math.min(100, tx.state.stats.reputation + course.reputationGain),
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎓 เรียนจบ "${course.titleTh}" แล้ว! (ฉลาด +${course.smartsGain}%)`,
  };
}
