import { GameState } from '../types/game';
import { CAREER_CATALOG, CareerDef, UNIVERSITY_COURSES } from '../data/careers';
import { saveGameState, transact } from '../state/gameState';
import { computePlayerMoodlets } from './moodletsEngine';
import { gainSkillXp } from './skillsSystem';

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

  // Sims 4 moodlet system directly impacts job performance & daily bonus/penalty
  const mood = computePlayerMoodlets(state);
  const perfGain = Math.max(8, Math.round(12 * mood.careerPerfMult));

  // Daily gross pay is 1/22 of monthly salary (realistic 22 Thai working days/month)
  const baseGrossPay = Math.max(500, Math.floor(state.career.monthlySalaryThb / 22));
  const moodBonusPay = mood.careerPerfMult > 1 ? Math.round(baseGrossPay * (mood.careerPerfMult - 1) * 0.5) : 0;
  const grossPay = baseGrossPay + moodBonusPay;
  const taxRate = calculateThaiIncomeTaxRate(state.career.monthlySalaryThb);
  const taxWithheld = Math.floor(grossPay * taxRate);
  const netPay = Math.max(400, grossPay - taxWithheld);

  const tx = transact(state, netPay, `ค่าจ้างประจำวัน ${state.career.titleTh}`);
  if (!tx.success) {
    return { state, success: false, message: tx.message, promoted: false };
  }

  const nextShifts = state.career.shiftsCompleted + 1;
  const nextPerf = Math.min(100, state.career.performance + perfGain);
  let nextLevel = state.career.level;
  let promoted = false;
  if (nextLevel < 5 && nextShifts % 4 === 0 && nextPerf >= 80) {
    nextLevel += 1;
    promoted = true;
  }
  const nextSalary = getSalaryForLevel(def, nextLevel);

  // Grant contextual skill XP matching the career category
  const skillKey = def.categoryTh.includes('เทคโนโลยี')
    ? 'coding'
    : def.categoryTh.includes('ยานยนต์')
    ? 'mechanics'
    : def.categoryTh.includes('ครีเอเตอร์') || def.categoryTh.includes('การเงิน') || def.categoryTh.includes('กฎหมาย')
    ? 'charisma'
    : def.categoryTh.includes('พาร์ทไทม์')
    ? 'cooking'
    : 'charisma';
  const skilled = gainSkillXp(tx.state, skillKey, 6, mood.trainingMult, false);

  const nextState: GameState = {
    ...skilled.state,
    career: {
      ...skilled.state.career!,
      level: nextLevel,
      monthlySalaryThb: nextSalary,
      performance: promoted ? 65 : nextPerf,
      workedToday: true,
      shiftsCompleted: nextShifts,
    },
    stats: {
      ...skilled.state.stats,
      energy: Math.max(0, skilled.state.stats.energy - def.energyCostPerShift),
      stress: Math.min(100, skilled.state.stats.stress + def.stressGainPerShift),
      hunger: Math.max(5, skilled.state.stats.hunger - 12),
      smarts: Math.min(100, skilled.state.stats.smarts + 1),
      reputation: Math.min(100, skilled.state.stats.reputation + (promoted ? 6 : 1)),
    },
    ledger: {
      ...skilled.state.ledger,
      totalTaxPaidThb: skilled.state.ledger.totalTaxPaidThb + taxWithheld,
      daysWorked: skilled.state.ledger.daysWorked + 1,
    },
  };
  saveGameState(nextState);

  const moodNote = moodBonusPay > 0 ? ` · ${mood.icon} โบนัสอารมณ์ +฿${moodBonusPay.toLocaleString('th-TH')}` : mood.careerPerfMult < 1 ? ` · ${mood.icon} ผลงานช้าลง (×${mood.careerPerfMult})` : '';
  const taxNote = taxWithheld > 0 ? ` (หักภาษี ฿${taxWithheld.toLocaleString('th-TH')})` : '';
  const promoNote = promoted
    ? ` 🏆 เลื่อนขั้นเป็นระดับ ${nextLevel} (฿${nextSalary.toLocaleString('th-TH')}/เดือน)!`
    : '';
  return {
    state: nextState,
    success: true,
    message: `💼 ทำงานสำเร็จ รับสุทธิ +฿${netPay.toLocaleString('th-TH')}${taxNote}${moodNote}${promoNote}`,
    promoted,
  };
}

/**
 * Legacy fast enrollment helper kept intact for existing phase3.test.ts compatibility.
 * For real multi-day classes + 3-question Thai final exam, use startDegreeEnrollment -> attendUniversityClass -> takeDegreeFinalExam.
 */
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

export interface DegreeExamQuestion {
  id: string;
  questionTh: string;
  options: string[];
  correctIndex: number;
}

export function getDegreeExamQuestions(degreeId: string): DegreeExamQuestion[] {
  if (degreeId === 'cert_coding' || degreeId === 'deg_cs') {
    return [
      {
        id: 'cs_1',
        questionTh: 'โครงสร้างข้อมูลใดเหมาะที่สุดกับการค้นหาแบบคีย์-ค่า O(1) เฉลี่ย?',
        options: ['Hash Map', 'Linked List', 'Binary Heap', 'Stack'],
        correctIndex: 0,
      },
      {
        id: 'cs_2',
        questionTh: 'HTTP Status Code ใดหมายถึง "Unauthorized / ต้องยืนยันตัวตน"?',
        options: ['200', '301', '401', '500'],
        correctIndex: 2,
      },
      {
        id: 'cs_3',
        questionTh: 'Git คำสั่งใดใช้นำ commit ล่าสุดของสาขาอื่นมารวมเข้าสาขาปัจจุบัน?',
        options: ['git stash', 'git merge', 'git init', 'git blame'],
        correctIndex: 1,
      },
    ];
  }
  if (degreeId === 'cert_auto_eng') {
    return [
      {
        id: 'auto_1',
        questionTh: 'อัตราส่วน AFR ของเครื่องยนต์เบนซินจุดระเบิดสมบูรณ์ (Stoichiometric) คือเท่าไร?',
        options: ['11.2 : 1', '14.7 : 1', '18.5 : 1', '9.8 : 1'],
        correctIndex: 1,
      },
      {
        id: 'auto_2',
        questionTh: 'หน้าที่หลักของ Limited-Slip Differential (LSD) ในรถสปอร์ตคืออะไร?',
        options: ['กระจายแรงบิดให้ล้อที่ยึดเกาะดีกว่า', 'ลดแรงเบรกหน้า', 'ลดความร้อนหม้อน้ำ', 'เพิ่มรอบเดินเบา'],
        correctIndex: 0,
      },
      {
        id: 'auto_3',
        questionTh: 'อาการ Trail Braking ช่วยให้รถทำอะไรได้ดียิ่งขึ้น?',
        options: ['โหลดน้ำหนักล้อหน้าช่วยหักเข้าโค้งแม่นขึ้น', 'ลดการใช้เบรก 100%', 'เพิ่มความเร็วปลายทางตรง', 'ประหยัดน้ำมันเกียร์ 6'],
        correctIndex: 0,
      },
    ];
  }
  if (degreeId === 'deg_law') {
    return [
      {
        id: 'law_1',
        questionTh: 'ตามกฎหมายไทย สัญญาที่เกิดจากการข่มขู่มีผลเป็นอย่างไร?',
        options: ['โมฆียะ (บอกล้างได้)', 'บังคับใช้ได้ทันที', 'โมฆะทุกกรณีที่ไม่มีพยาน', 'โอนสิทธิให้รัฐ'],
        correctIndex: 0,
      },
      {
        id: 'law_2',
        questionTh: 'อายุความทั่วไปของหนี้ที่ไม่มีกำหนดอายุความเฉพาะคือเท่าไร?',
        options: ['1 ปี', '2 ปี', '5 ปี', '10 ปี'],
        correctIndex: 3,
      },
      {
        id: 'law_3',
        questionTh: 'หลักการ "ผู้ใดกล่าวอ้าง ผู้นั้นต้องนำสืบ" อยู่ในกฎหมายใด?',
        options: ['กฎหมายจราจร', 'วิธีพิจารณาความ', 'กฎหมายแรงงาน', 'ประมวลรัษฎากร'],
        correctIndex: 1,
      },
    ];
  }
  return [
    {
      id: 'gen_1',
      questionTh: 'การกระจายความเสี่ยง (Diversification) ในการบริหารการเงินช่วยลดความเสี่ยงแบบใด?',
      options: ['ความเสี่ยงเฉพาะบริษัท/สินทรัพย์', 'ความเสี่ยงเงินเฟ้อโลกทั้งหมด', 'ความเสี่ยงดอกเบี้ยธนาคารกลาง', 'ไม่มีผลใดๆ'],
      correctIndex: 0,
    },
    {
      id: 'gen_2',
      questionTh: 'งบการเงินที่แสดงรายรับ-รายจ่ายและกำไรสุทธิในช่วงเวลาหนึ่งเรียกว่าอะไร?',
      options: ['งบดุล (Balance Sheet)', 'งบกำไรขาดทุน (Income Statement)', 'ใบเสร็จรับเงิน', 'สัญญาเช่า'],
      correctIndex: 1,
    },
    {
      id: 'gen_3',
      questionTh: 'KPI ในการทำงานหมายถึงอะไร?',
      options: ['ดัชนีชี้วัดความสำเร็จของงาน', 'ค่าปรับมาสาย', 'ภาษีมูลค่าเพิ่ม', 'วงเงินบัตรเครดิต'],
      correctIndex: 0,
    },
  ];
}

export function startDegreeEnrollment(
  state: GameState,
  degreeId: string
): { state: GameState; success: boolean; message: string } {
  const course = UNIVERSITY_COURSES.find((c) => c.degreeId === degreeId);
  if (!course) return { state, success: false, message: 'ไม่พบหลักสูตรนี้' };
  if (state.degrees.includes(degreeId)) {
    return { state, success: false, message: `คุณเรียนจบ ${course.titleTh} แล้ว` };
  }
  if (state.activeEducation && state.activeEducation.degreeId !== degreeId) {
    return { state, success: false, message: 'คุณกำลังเรียนอีกหลักสูตรอยู่ — กรุณาเรียนให้จบหรือสอบก่อน' };
  }
  if (state.activeEducation?.degreeId === degreeId) {
    return { state, success: false, message: 'คุณลงทะเบียนหลักสูตรนี้แล้ว กด "เข้าเรียนวันนี้" เพื่อสะสมชั่วโมงเรียน!' };
  }

  const tx = transact(state, -course.tuitionThb, `ลงทะเบียนเรียน ${course.titleTh}`);
  if (!tx.success) return tx;

  const classesRequired = Math.max(2, Math.min(6, course.classesRequired));
  const nextState: GameState = {
    ...tx.state,
    activeEducation: {
      degreeId,
      classesAttended: 0,
      classesRequired,
      studyScore: 20,
      startedDay: state.day,
      lastAttendedDay: 0,
    },
    uniEnrollment: {
      degreeId,
      nameTh: course.titleTh,
      tuitionPerTermThb: course.tuitionThb,
      classesAttended: 0,
      classesRequired,
      gpa: 2.0,
      examPassed: false,
      enrolledDay: state.day,
      minDaysRequired: course.minDaysRequired,
    },
  };
  saveGameState(nextState);
  return {
    state: nextState,
    success: true,
    message: `🎓 ลงทะเบียน "${course.titleTh}" แล้ว! เข้าเรียน ${classesRequired} คาบ (วันละ 1 คาบ) แล้วเข้าสอบปลายภาค`,
  };
}

export function attendUniversityClass(
  state: GameState
): { state: GameState; success: boolean; message: string; readyForExam: boolean } {
  const edu = state.activeEducation;
  if (!edu) {
    return { state, success: false, message: 'คุณยังไม่ได้ลงทะเบียนเรียนหลักสูตรใด', readyForExam: false };
  }
  const course = UNIVERSITY_COURSES.find((c) => c.degreeId === edu.degreeId);
  if (!course) {
    return { state, success: false, message: 'ไม่พบข้อมูลหลักสูตร', readyForExam: false };
  }
  if (edu.lastAttendedDay === state.day) {
    return {
      state,
      success: false,
      message: 'วันนี้เข้าเรียนครบแล้ว! กลับบ้านนอนข้ามวันเพื่อเข้าคาบถัดไป',
      readyForExam: edu.classesAttended >= edu.classesRequired,
    };
  }
  const classEnergy = Math.max(12, Math.round(course.energyCost * 0.65));
  if (state.stats.energy < classEnergy) {
    return {
      state,
      success: false,
      message: `พลังงานไม่พอเข้าเรียน (ต้องการ ⚡${classEnergy}%)`,
      readyForExam: false,
    };
  }

  const mood = computePlayerMoodlets(state);
  const nextClasses = edu.classesAttended + 1;
  const scoreGain = Math.round(14 * mood.trainingMult);
  const nextScore = Math.min(100, edu.studyScore + scoreGain);
  const skillKey = edu.degreeId.includes('coding') || edu.degreeId.includes('cs')
    ? 'coding'
    : edu.degreeId.includes('auto')
    ? 'mechanics'
    : edu.degreeId.includes('barista')
    ? 'cooking'
    : 'charisma';
  const skilled = gainSkillXp(state, skillKey, 8, mood.trainingMult, false);

  const readyForExam = nextClasses >= edu.classesRequired;
  const gpa = Number(Math.min(4.0, 2.0 + (nextScore / 100) * 2.0).toFixed(2));

  const nextState: GameState = {
    ...skilled.state,
    activeEducation: {
      ...edu,
      classesAttended: nextClasses,
      studyScore: nextScore,
      lastAttendedDay: state.day,
    },
    uniEnrollment: state.uniEnrollment
      ? { ...state.uniEnrollment, classesAttended: nextClasses, gpa }
      : null,
    stats: {
      ...skilled.state.stats,
      energy: Math.max(0, skilled.state.stats.energy - classEnergy),
      smarts: Math.min(100, skilled.state.stats.smarts + 2),
      stress: Math.min(100, skilled.state.stats.stress + 6),
    },
  };
  saveGameState(nextState);

  return {
    state: nextState,
    success: true,
    readyForExam,
    message: readyForExam
      ? `📚 เข้าเรียนคาบที่ ${nextClasses}/${edu.classesRequired} สำเร็จ! พร้อมเข้าสอบปลายภาค 3 ข้อแล้ว (GPA ${gpa.toFixed(2)})`
      : `📚 เข้าเรียนคาบที่ ${nextClasses}/${edu.classesRequired} (${mood.icon} ×${mood.trainingMult}) · คะแนนเก็บ ${nextScore}/100`,
  };
}

export function takeDegreeFinalExam(
  state: GameState,
  correctAnswers: number,
  totalQuestions = 3
): { state: GameState; passed: boolean; honors: boolean; message: string } {
  const edu = state.activeEducation;
  if (!edu) {
    return { state, passed: false, honors: false, message: 'ไม่มีหลักสูตรที่กำลังเรียนอยู่' };
  }
  const course = UNIVERSITY_COURSES.find((c) => c.degreeId === edu.degreeId);
  if (!course) {
    return { state, passed: false, honors: false, message: 'ไม่พบข้อมูลหลักสูตร' };
  }
  if (edu.classesAttended < edu.classesRequired) {
    return {
      state,
      passed: false,
      honors: false,
      message: `ชั่วโมงเรียนยังไม่ครบ (${edu.classesAttended}/${edu.classesRequired} คาบ)`,
    };
  }

  const examPct = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;
  const finalScore = Math.min(100, Math.round(examPct * 0.7 + edu.studyScore * 0.3));
  const passed = finalScore >= 60;
  const honors = finalScore >= 85;

  if (!passed) {
    const nextState: GameState = {
      ...state,
      activeEducation: {
        ...edu,
        studyScore: Math.max(30, edu.studyScore - 5),
      },
      stats: {
        ...state.stats,
        stress: Math.min(100, state.stats.stress + 12),
      },
    };
    saveGameState(nextState);
    return {
      state: nextState,
      passed: false,
      honors: false,
      message: `❌ สอบไม่ผ่าน (${finalScore}%) — ทบทวนแล้วลองสอบใหม่อีกครั้ง`,
    };
  }

  const bonusRep = honors ? 10 : 0;
  const bonusSmarts = honors ? 5 : 0;
  const nextState: GameState = {
    ...state,
    degrees: state.degrees.includes(edu.degreeId) ? state.degrees : [...state.degrees, edu.degreeId],
    activeEducation: null,
    uniEnrollment: null,
    stats: {
      ...state.stats,
      smarts: Math.min(100, state.stats.smarts + course.smartsGain + bonusSmarts),
      looks: Math.min(100, state.stats.looks + course.looksGain),
      reputation: Math.min(100, state.stats.reputation + course.reputationGain + bonusRep),
      happiness: Math.min(100, state.stats.happiness + (honors ? 18 : 10)),
      stress: Math.max(0, state.stats.stress - 12),
    },
    lifeTimeline: [
      {
        id: `tl_deg_${state.day}_${edu.degreeId}`,
        day: state.day,
        category: 'education' as const,
        icon: honors ? '🏅' : '🎓',
        titleTh: honors ? `จบเกียรตินิยม: ${course.titleTh}` : `เรียนจบ: ${course.titleTh}`,
        detailTh: `คะแนนรวม ${finalScore}% (${correctAnswers}/${totalQuestions} ข้อ)`,
      },
      ...(state.lifeTimeline ?? []),
    ].slice(0, 60),
  };
  saveGameState(nextState);

  return {
    state: nextState,
    passed: true,
    honors,
    message: honors
      ? `🏅 จบเกียรตินิยม "${course.titleTh}" (${finalScore}%)! ฉลาด +${course.smartsGain + bonusSmarts}% ชื่อเสียง +${course.reputationGain + bonusRep}%`
      : `🎓 สอบผ่าน "${course.titleTh}" (${finalScore}%)! รับวุฒิปลดล็อกอาชีพใหม่แล้ว`,
  };
}

