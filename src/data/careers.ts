export interface CareerDef {
  careerId: string;
  titleTh: string;
  categoryTh: string;
  minSmartsReq: number;
  minLooksReq: number;
  requiredDegreeId: string | null;
  entrySalaryThb: number;
  seniorSalaryThb: number;
  energyCostPerShift: number;
  stressGainPerShift: number;
}

export interface UniversityCourseDef {
  degreeId: string;
  titleTh: string;
  institutionTh: string;
  tuitionThb: number;
  smartsGain: number;
  looksGain: number;
  reputationGain: number;
  energyCost: number;
  classesRequired: number;
  minDaysRequired: number;
}

export const UNIVERSITY_COURSES: readonly UniversityCourseDef[] = [
  { degreeId: 'cert_barista', titleTh: 'ประกาศนียบัตรบาริสต้า & ศิลปะการครัว', institutionTh: 'สถาบันการครัวกรุงเทพ', tuitionThb: 6500, smartsGain: 6, looksGain: 4, reputationGain: 4, energyCost: 20, classesRequired: 3, minDaysRequired: 2 },
  { degreeId: 'cert_auto_eng', titleTh: 'ประกาศนียบัตรช่างจูน ECU & วิศวกรรมยานยนต์ EV', institutionTh: 'สถาบันเทคโนโลยีพระจอมเกล้า', tuitionThb: 16000, smartsGain: 10, looksGain: 2, reputationGain: 8, energyCost: 22, classesRequired: 4, minDaysRequired: 3 },
  { degreeId: 'cert_creator', titleTh: 'คอร์สสตรีมเมอร์ Vlog & ครีเอเตอร์มืออาชีพ', institutionTh: 'Bangkok Creator Lab', tuitionThb: 14500, smartsGain: 8, looksGain: 12, reputationGain: 10, energyCost: 22, classesRequired: 3, minDaysRequired: 2 },
  { degreeId: 'cert_coding', titleTh: 'Full-Stack & AI Engineering Bootcamp', institutionTh: 'Tech Siam Academy', tuitionThb: 38000, smartsGain: 16, looksGain: 0, reputationGain: 8, energyCost: 28, classesRequired: 5, minDaysRequired: 4 },
  { degreeId: 'deg_business', titleTh: 'ปริญญาตรี บัญชี (CPA) บริหารธุรกิจและการเงิน', institutionTh: 'คณะพาณิชยศาสตร์และการบัญชี สามย่าน', tuitionThb: 95000, smartsGain: 20, looksGain: 4, reputationGain: 14, energyCost: 30, classesRequired: 6, minDaysRequired: 5 },
  { degreeId: 'deg_cs', titleTh: 'ปริญญาตรี วิศวกรรมคอมพิวเตอร์และ AI', institutionTh: 'คณะวิศวกรรมศาสตร์ ลาดกระบัง/สามย่าน', tuitionThb: 120000, smartsGain: 26, looksGain: 0, reputationGain: 15, energyCost: 32, classesRequired: 6, minDaysRequired: 6 },
  { degreeId: 'deg_law', titleTh: 'ปริญญาตรี นิติศาสตร์ & เนติบัณฑิตไทย', institutionTh: 'คณะนิติศาสตร์ ท่าพระจันทร์', tuitionThb: 110000, smartsGain: 24, looksGain: 4, reputationGain: 18, energyCost: 30, classesRequired: 6, minDaysRequired: 6 },
  { degreeId: 'deg_med', titleTh: 'แพทยศาสตรบัณฑิต (MD · แพทย์วิชาชีพ)', institutionTh: 'คณะแพทยศาสตร์ รพ.ชั้นนำ', tuitionThb: 320000, smartsGain: 34, looksGain: 4, reputationGain: 28, energyCost: 38, classesRequired: 10, minDaysRequired: 8 },
  { degreeId: 'deg_mba', titleTh: 'ปริญญาโท MBA & Quant Finance', institutionTh: 'Global Business School BKK', tuitionThb: 450000, smartsGain: 30, looksGain: 6, reputationGain: 30, energyCost: 34, classesRequired: 8, minDaysRequired: 7 },
  { degreeId: 'deg_finance', titleTh: 'ใบอนุญาต CFA & การเงินองค์กรขั้นสูง', institutionTh: 'Sathorn Financial Institute', tuitionThb: 280000, smartsGain: 28, looksGain: 4, reputationGain: 22, energyCost: 30, classesRequired: 6, minDaysRequired: 5 },
  { degreeId: 'deg_aviation', titleTh: 'หลักสูตรนักบินพาณิชย์ (ATPL Aviation)', institutionTh: 'สถาบันการบินพลเรือนหัวหิน-กรุงเทพฯ', tuitionThb: 520000, smartsGain: 26, looksGain: 6, reputationGain: 24, energyCost: 34, classesRequired: 8, minDaysRequired: 7 },
  { degreeId: 'deg_arch', titleTh: 'ปริญญาตรี สถาปัตยกรรม & วิศวกรรมโยธา', institutionTh: 'คณะสถาปัตยกรรมศาสตร์ & วิศวกรรมศาสตร์', tuitionThb: 145000, smartsGain: 26, looksGain: 4, reputationGain: 18, energyCost: 32, classesRequired: 6, minDaysRequired: 6 },
];

export const CAREER_CATALOG: readonly CareerDef[] = [
  // 1. พาร์ทไทม์ อาหาร & บริการ (10)
  { careerId: 'job_711', titleTh: 'พนักงานร้านสะดวกซื้อ 24 ชม.', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 5, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 15000, seniorSalaryThb: 24000, energyCostPerShift: 22, stressGainPerShift: 8 },
  { careerId: 'job_delivery', titleTh: 'ไรเดอร์ส่งอาหาร Grab / LINE MAN', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 10, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 19500, seniorSalaryThb: 35000, energyCostPerShift: 26, stressGainPerShift: 10 },
  { careerId: 'job_win_moto', titleTh: 'พี่วินมอเตอร์ไซค์ซอยอโศก', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 10, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 18000, seniorSalaryThb: 32000, energyCostPerShift: 24, stressGainPerShift: 9 },
  { careerId: 'job_barista', titleTh: 'บาริสต้าคาเฟ่สเปเชียลตี้ทองหล่อ', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 25, minLooksReq: 25, requiredDegreeId: null, entrySalaryThb: 22000, seniorSalaryThb: 42000, energyCostPerShift: 20, stressGainPerShift: 7 },
  { careerId: 'job_chef_commis', titleTh: 'ผู้ช่วยเชฟครัวไทย (ไม่ต้องใช้วุฒิ)', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 15, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 24000, seniorSalaryThb: 52000, energyCostPerShift: 24, stressGainPerShift: 10 },
  { careerId: 'job_chef_street', titleTh: 'เชฟร้านอาหารไทยโมเดิร์น', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 30, minLooksReq: 10, requiredDegreeId: 'cert_barista', entrySalaryThb: 34000, seniorSalaryThb: 78000, energyCostPerShift: 26, stressGainPerShift: 12 },
  { careerId: 'job_chef_omakase', titleTh: 'หัวหน้าเชฟ Omakase มิชลินสตาร์', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 52, minLooksReq: 25, requiredDegreeId: 'cert_barista', entrySalaryThb: 75000, seniorSalaryThb: 220000, energyCostPerShift: 26, stressGainPerShift: 14 },
  { careerId: 'job_hotel_mgr', titleTh: 'ผู้จัดการโรงแรม 5 ดาวริมแม่น้ำ', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 55, minLooksReq: 45, requiredDegreeId: 'deg_business', entrySalaryThb: 52000, seniorSalaryThb: 145000, energyCostPerShift: 22, stressGainPerShift: 11 },
  { careerId: 'job_flight_attendant', titleTh: 'ลูกเรือสายการบินนานาชาติ', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 50, minLooksReq: 65, requiredDegreeId: null, entrySalaryThb: 58000, seniorSalaryThb: 125000, energyCostPerShift: 26, stressGainPerShift: 10 },
  { careerId: 'job_pilot', titleTh: 'นักบินพาณิชย์สายการบินหลัก', categoryTh: 'พาร์ทไทม์ & บริการ', minSmartsReq: 82, minLooksReq: 40, requiredDegreeId: 'deg_aviation', entrySalaryThb: 140000, seniorSalaryThb: 380000, energyCostPerShift: 28, stressGainPerShift: 15 },

  // 2. เทคโนโลยี & AI (8)
  { careerId: 'job_it_support', titleTh: 'IT Support ออฟฟิศสาทร', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 40, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 26000, seniorSalaryThb: 52000, energyCostPerShift: 18, stressGainPerShift: 8 },
  { careerId: 'job_qa_engineer', titleTh: 'Automation QA Engineer', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 52, minLooksReq: 0, requiredDegreeId: 'cert_coding', entrySalaryThb: 38000, seniorSalaryThb: 88000, energyCostPerShift: 18, stressGainPerShift: 9 },
  { careerId: 'job_ux_designer', titleTh: 'Product & UX/UI Designer', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 55, minLooksReq: 30, requiredDegreeId: null, entrySalaryThb: 42000, seniorSalaryThb: 115000, energyCostPerShift: 18, stressGainPerShift: 9 },
  { careerId: 'job_coder', titleTh: 'Software Engineer (Full-Stack)', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 65, minLooksReq: 0, requiredDegreeId: 'cert_coding', entrySalaryThb: 55000, seniorSalaryThb: 165000, energyCostPerShift: 20, stressGainPerShift: 11 },
  { careerId: 'job_data_sci', titleTh: 'Data Scientist & Analytics', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 72, minLooksReq: 0, requiredDegreeId: 'deg_cs', entrySalaryThb: 68000, seniorSalaryThb: 195000, energyCostPerShift: 20, stressGainPerShift: 12 },
  { careerId: 'job_cybersec', titleTh: 'Cybersecurity Specialist', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 76, minLooksReq: 0, requiredDegreeId: 'deg_cs', entrySalaryThb: 75000, seniorSalaryThb: 225000, energyCostPerShift: 22, stressGainPerShift: 13 },
  { careerId: 'job_ai_engineer', titleTh: 'AI / LLM Research Engineer', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 84, minLooksReq: 0, requiredDegreeId: 'deg_cs', entrySalaryThb: 105000, seniorSalaryThb: 340000, energyCostPerShift: 22, stressGainPerShift: 14 },
  { careerId: 'job_cto', titleTh: 'CTO สตาร์ทอัประดับภูมิภาค', categoryTh: 'เทคโนโลยี & AI', minSmartsReq: 90, minLooksReq: 20, requiredDegreeId: 'deg_mba', entrySalaryThb: 220000, seniorSalaryThb: 620000, energyCostPerShift: 26, stressGainPerShift: 18 },

  // 3. ออฟฟิศ การบัญชี & ตลาดทุน (8)
  { careerId: 'job_office_admin', titleTh: 'พนักงานออฟฟิศ & ธุรการบัญชี', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 30, minLooksReq: 10, requiredDegreeId: null, entrySalaryThb: 22000, seniorSalaryThb: 45000, energyCostPerShift: 18, stressGainPerShift: 8 },
  { careerId: 'job_bank_teller', titleTh: 'เจ้าหน้าที่ธนาคารพาณิชย์', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 45, minLooksReq: 30, requiredDegreeId: null, entrySalaryThb: 26000, seniorSalaryThb: 54000, energyCostPerShift: 18, stressGainPerShift: 8 },
  { careerId: 'job_accountant', titleTh: 'นักบัญชี & ผู้สอบบัญชีรับอนุญาต (CPA)', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 62, minLooksReq: 15, requiredDegreeId: 'deg_business', entrySalaryThb: 48000, seniorSalaryThb: 145000, energyCostPerShift: 22, stressGainPerShift: 13 },
  { careerId: 'job_wealth_advisor', titleTh: 'ที่ปรึกษาการลงทุน Private Banking', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 70, minLooksReq: 50, requiredDegreeId: 'deg_business', entrySalaryThb: 62000, seniorSalaryThb: 195000, energyCostPerShift: 20, stressGainPerShift: 12 },
  { careerId: 'job_equity_analyst', titleTh: 'นักวิเคราะห์หลักทรัพย์ SET/US', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 78, minLooksReq: 25, requiredDegreeId: 'deg_business', entrySalaryThb: 72000, seniorSalaryThb: 230000, energyCostPerShift: 24, stressGainPerShift: 15 },
  { careerId: 'job_banker', titleTh: 'วาณิชธนากร (Investment Banker)', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 85, minLooksReq: 45, requiredDegreeId: 'deg_mba', entrySalaryThb: 115000, seniorSalaryThb: 390000, energyCostPerShift: 28, stressGainPerShift: 18 },
  { careerId: 'job_quant', titleTh: 'Quant Trader กองทุนระดับโลก', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 92, minLooksReq: 15, requiredDegreeId: 'deg_cs', entrySalaryThb: 185000, seniorSalaryThb: 580000, energyCostPerShift: 26, stressGainPerShift: 19 },
  { careerId: 'job_fund_mgr', titleTh: 'ผู้จัดการกองทุน Hedge Fund', categoryTh: 'การเงิน & ตลาดทุน', minSmartsReq: 94, minLooksReq: 40, requiredDegreeId: 'deg_mba', entrySalaryThb: 260000, seniorSalaryThb: 820000, energyCostPerShift: 26, stressGainPerShift: 20 },

  // 4. แพทย์ หมอ & สาธารณสุข (7)
  { careerId: 'job_nurse', titleTh: 'พยาบาลวิชาชีพ รพ.เอกชน', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 55, minLooksReq: 20, requiredDegreeId: null, entrySalaryThb: 32000, seniorSalaryThb: 68000, energyCostPerShift: 26, stressGainPerShift: 13 },
  { careerId: 'job_pharmacist', titleTh: 'เภสัชกรคลินิกและร้านยา', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 72, minLooksReq: 25, requiredDegreeId: 'deg_med', entrySalaryThb: 48000, seniorSalaryThb: 110000, energyCostPerShift: 20, stressGainPerShift: 9 },
  { careerId: 'job_dentist', titleTh: 'ทันตแพทย์จัดฟันคลินิกหรู', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 82, minLooksReq: 40, requiredDegreeId: 'deg_med', entrySalaryThb: 95000, seniorSalaryThb: 280000, energyCostPerShift: 22, stressGainPerShift: 11 },
  { careerId: 'job_er_doctor', titleTh: 'แพทย์เวชศาสตร์ฉุกเฉิน (ER Doctor)', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 82, minLooksReq: 20, requiredDegreeId: 'deg_med', entrySalaryThb: 125000, seniorSalaryThb: 360000, energyCostPerShift: 28, stressGainPerShift: 16 },
  { careerId: 'job_doctor', titleTh: 'แพทย์เฉพาะทาง รพ.เอกชนชั้นนำ', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 88, minLooksReq: 30, requiredDegreeId: 'deg_med', entrySalaryThb: 165000, seniorSalaryThb: 480000, energyCostPerShift: 28, stressGainPerShift: 16 },
  { careerId: 'job_plastic_surgeon', titleTh: 'ศัลยแพทย์ความงามระดับประเทศ', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 92, minLooksReq: 55, requiredDegreeId: 'deg_med', entrySalaryThb: 210000, seniorSalaryThb: 680000, energyCostPerShift: 26, stressGainPerShift: 16 },
  { careerId: 'job_hospital_dir', titleTh: 'ผู้อำนวยการเครือโรงพยาบาล', categoryTh: 'แพทย์ & สาธารณสุข', minSmartsReq: 94, minLooksReq: 45, requiredDegreeId: 'deg_mba', entrySalaryThb: 280000, seniorSalaryThb: 780000, energyCostPerShift: 24, stressGainPerShift: 16 },

  // 5. ครีเอเตอร์ สตรีมเมอร์ Vlog & อีสปอร์ต (10)
  { careerId: 'job_streamer', titleTh: 'สตรีมเมอร์แคสเกม & ไลฟ์สด (Twitch/YouTube)', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 20, minLooksReq: 20, requiredDegreeId: null, entrySalaryThb: 24000, seniorSalaryThb: 165000, energyCostPerShift: 20, stressGainPerShift: 8 },
  { careerId: 'job_vlogger', titleTh: 'ครีเอเตอร์ Vlog ท่องเที่ยว รีวิวรถ & อาหาร', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 22, minLooksReq: 28, requiredDegreeId: null, entrySalaryThb: 28000, seniorSalaryThb: 195000, energyCostPerShift: 20, stressGainPerShift: 7 },
  { careerId: 'job_game_caster', titleTh: 'นักพากย์อีสปอร์ต & แชทเกมมืออาชีพ', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 32, minLooksReq: 25, requiredDegreeId: null, entrySalaryThb: 32000, seniorSalaryThb: 145000, energyCostPerShift: 20, stressGainPerShift: 9 },
  { careerId: 'job_pro_esports', titleTh: 'นักกีฬาอีสปอร์ตอาชีพ (CS2/Valorant)', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 45, minLooksReq: 20, requiredDegreeId: null, entrySalaryThb: 42000, seniorSalaryThb: 180000, energyCostPerShift: 24, stressGainPerShift: 14 },
  { careerId: 'job_dj_club', titleTh: 'ดีเจคลับหรูย่านทองหล่อ–เอกมัย', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 30, minLooksReq: 55, requiredDegreeId: null, entrySalaryThb: 38000, seniorSalaryThb: 140000, energyCostPerShift: 24, stressGainPerShift: 10 },
  { careerId: 'job_influencer', titleTh: 'อินฟลูเอนเซอร์สายแฟชั่น & รีวิว', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 35, minLooksReq: 68, requiredDegreeId: 'cert_creator', entrySalaryThb: 55000, seniorSalaryThb: 290000, energyCostPerShift: 18, stressGainPerShift: 9 },
  { careerId: 'job_rapper', titleTh: 'ศิลปินฮิปฮอป & โปรดิวเซอร์เพลง', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 40, minLooksReq: 60, requiredDegreeId: 'cert_creator', entrySalaryThb: 65000, seniorSalaryThb: 350000, energyCostPerShift: 22, stressGainPerShift: 11 },
  { careerId: 'job_actor', titleTh: 'นักแสดงซีรีส์และแบรนด์แอมบาสเดอร์', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 45, minLooksReq: 82, requiredDegreeId: 'cert_creator', entrySalaryThb: 110000, seniorSalaryThb: 520000, energyCostPerShift: 24, stressGainPerShift: 12 },
  { careerId: 'job_superstar', titleTh: 'ซูเปอร์สตาร์ระดับเอเชีย', categoryTh: 'ครีเอเตอร์ & บันเทิง', minSmartsReq: 55, minLooksReq: 92, requiredDegreeId: 'cert_creator', entrySalaryThb: 240000, seniorSalaryThb: 850000, energyCostPerShift: 24, stressGainPerShift: 14 },

  // 6. อู่ซ่อมรถ อสังหาฯ & ยานยนต์ (8)
  { careerId: 'job_mechanic', titleTh: 'ช่างอู่ซ่อมรถ & จูนกล่องซิ่ง', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 25, minLooksReq: 0, requiredDegreeId: null, entrySalaryThb: 28000, seniorSalaryThb: 85000, energyCostPerShift: 24, stressGainPerShift: 9 },
  { careerId: 'job_garage_chief', titleTh: 'หัวหน้าช่างสำนักแต่งซูเปอร์คาร์ & EV', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 48, minLooksReq: 10, requiredDegreeId: 'cert_auto_eng', entrySalaryThb: 65000, seniorSalaryThb: 215000, energyCostPerShift: 24, stressGainPerShift: 11 },
  { careerId: 'job_car_sales', titleTh: 'เซลส์ขายรถหรูโชว์รูมสยาม', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 45, minLooksReq: 55, requiredDegreeId: null, entrySalaryThb: 45000, seniorSalaryThb: 160000, energyCostPerShift: 20, stressGainPerShift: 11 },
  { careerId: 'job_re_agent', titleTh: 'นายหน้าคอนโดหรู & พูลวิลล่า', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 50, minLooksReq: 55, requiredDegreeId: null, entrySalaryThb: 52000, seniorSalaryThb: 240000, energyCostPerShift: 20, stressGainPerShift: 12 },
  { careerId: 'job_interior_des', titleTh: 'มัณฑนากรออกแบบเพนต์เฮาส์', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 62, minLooksReq: 45, requiredDegreeId: 'deg_business', entrySalaryThb: 55000, seniorSalaryThb: 175000, energyCostPerShift: 20, stressGainPerShift: 10 },
  { careerId: 'job_architect', titleTh: 'สถาปนิกออกแบบตึกระฟ้า', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 75, minLooksReq: 30, requiredDegreeId: 'deg_arch', entrySalaryThb: 65000, seniorSalaryThb: 210000, energyCostPerShift: 24, stressGainPerShift: 13 },
  { careerId: 'job_civil_eng', titleTh: 'วิศวกรโครงการรถไฟฟ้า BTS', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 74, minLooksReq: 10, requiredDegreeId: 'deg_arch', entrySalaryThb: 62000, seniorSalaryThb: 190000, energyCostPerShift: 24, stressGainPerShift: 13 },
  { careerId: 'job_re_dev', titleTh: 'ผู้พัฒนาอสังหาริมทรัพย์ระดับไฮเอนด์', categoryTh: 'อสังหาฯ & ยานยนต์', minSmartsReq: 85, minLooksReq: 50, requiredDegreeId: 'deg_mba', entrySalaryThb: 195000, seniorSalaryThb: 650000, energyCostPerShift: 24, stressGainPerShift: 16 },

  // 7. กฎหมาย ธุรกิจส่วนตัว & ผู้บริหาร (7)
  { careerId: 'job_online_seller', titleTh: 'แม่ค้า/พ่อค้าออนไลน์แบรนด์สตรีท', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 30, minLooksReq: 35, requiredDegreeId: null, entrySalaryThb: 32000, seniorSalaryThb: 145000, energyCostPerShift: 22, stressGainPerShift: 10 },
  { careerId: 'job_police_officer', titleTh: 'นายร้อยตำรวจจราจร & สืบสวน', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 55, minLooksReq: 30, requiredDegreeId: 'deg_law', entrySalaryThb: 34000, seniorSalaryThb: 92000, energyCostPerShift: 24, stressGainPerShift: 13 },
  { careerId: 'job_lawyer', titleTh: 'ทนายความธุรกิจระหว่างประเทศ', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 80, minLooksReq: 40, requiredDegreeId: 'deg_law', entrySalaryThb: 85000, seniorSalaryThb: 295000, energyCostPerShift: 24, stressGainPerShift: 15 },
  { careerId: 'job_judge', titleTh: 'ผู้พิพากษาศาลยุติธรรม', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 90, minLooksReq: 30, requiredDegreeId: 'deg_law', entrySalaryThb: 125000, seniorSalaryThb: 320000, energyCostPerShift: 22, stressGainPerShift: 14 },
  { careerId: 'job_cafe_owner', titleTh: 'เจ้าของเครือคาเฟ่และร้านหมูกระทะ', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 62, minLooksReq: 40, requiredDegreeId: 'deg_business', entrySalaryThb: 88000, seniorSalaryThb: 310000, energyCostPerShift: 24, stressGainPerShift: 14 },
  { careerId: 'job_import_supercar', titleTh: 'เจ้าของโชว์รูมนำเข้าซูเปอร์คาร์', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 76, minLooksReq: 65, requiredDegreeId: 'deg_business', entrySalaryThb: 165000, seniorSalaryThb: 540000, energyCostPerShift: 22, stressGainPerShift: 15 },
  { careerId: 'job_ceo', titleTh: 'ประธานเจ้าหน้าที่บริหาร (CEO มหาชน)', categoryTh: 'กฎหมาย & ธุรกิจ', minSmartsReq: 92, minLooksReq: 60, requiredDegreeId: 'deg_mba', entrySalaryThb: 320000, seniorSalaryThb: 950000, energyCostPerShift: 26, stressGainPerShift: 18 },
];
