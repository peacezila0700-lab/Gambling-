import React, { useEffect, useState } from 'react';
import { LiveActivityKind } from '../systems/lifeSimulation';

interface LiveActivityModalProps {
  kind: LiveActivityKind;
  pcPowerScore: number;
  followers: number;
  onComplete: (payload: { kind: LiveActivityKind; qualityScore: number; titleTh: string }) => void;
  onClose: () => void;
}

interface ActivityStep {
  promptTh: string;
  choices: Array<{
    labelTh: string;
    scoreDelta: number;
    feedReactionTh: string;
  }>;
}

interface ActivityMeta {
  titleTh: string;
  badgeTh: string;
  stageBg: string;
  heroEmoji: string;
  subEmoji: string;
  ambientFeed: string[];
  steps: ActivityStep[];
}

const ACTIVITY_CONFIG: Record<LiveActivityKind, ActivityMeta> = {
  stream: {
    titleTh: 'ไลฟ์สดสตรีมเกม & พูดคุย (Live Stream)',
    badgeTh: '🔴 LIVE ON AIR',
    stageBg: 'from-fuchsia-950 via-[#120b24] to-cyan-950',
    heroEmoji: '🎧',
    subEmoji: '🖥️',
    ambientFeed: [
      'น้องบอสBKK: มาแล้วครับพี่! ภาพ 4K โคตรชัด!',
      'สายซิ่งทองหล่อ: โดเนท ฿500 เล่นแรงก์โชว์หน่อย!',
      'MewMew_TH: เสียงไมค์นุ่มมาก วันนี้สตรีมกี่ชั่วโมงคะ?',
      'KengRacing: จอ RGB ข้างหลังสวยจัดเลยครับ 🔥',
      'PloySiam: กดซับให้แล้ววว สู้ๆ ค้าบ!',
    ],
    steps: [
      {
        promptTh: 'ช่วงเปิดไลฟ์คนดูทะลุพัน! คุณจะเปิดคอนเทนต์แบบไหน?',
        choices: [
          { labelTh: '🔥 ไต่แรงก์ดุเดือด + อ่านแชททุกคอมเมนต์', scoreDelta: 24, feedReactionTh: 'แชทเดือด! โดเนทรัวๆ +฿1,200!' },
          { labelTh: '🎤 ทักทายชิลๆ เปิดเพลง Lo-fi คุยกับคนดู', scoreDelta: 16, feedReactionTh: 'คนดูชมว่าบรรยากาศอบอุ่นมาก' },
          { labelTh: '😴 นั่งเล่นเงียบๆ ไม่ค่อยพูด', scoreDelta: 5, feedReactionTh: 'คนดูเริ่มถามว่าไมค์ดับรึเปล่า' },
        ],
      },
      {
        promptTh: 'สปอนเซอร์เกมมิ่งเกียร์ทักเข้ามาในแชทกลางไลฟ์!',
        choices: [
          { labelTh: '🎯 รีวิวโชว์สินค้าสดๆ พร้อมแจกโค้ดส่วนลดคนดู', scoreDelta: 25, feedReactionTh: 'สปอนเซอร์ถูกใจมาก! โอนโบนัสพิเศษ!' },
          { labelTh: '💬 ขอบคุณสั้นๆ แล้วกลับไปโฟกัสเกมต่อ', scoreDelta: 15, feedReactionTh: 'แชทพิมพ์ 88888 กันรัวๆ' },
        ],
      },
      {
        promptTh: 'เข้าสู่ช่วงไฮไลต์ท้ายไลฟ์ จังหวะ 1v4 ชี้ชะตา!',
        choices: [
          { labelTh: '⚡ โชว์สเต็ป Clutch ปิดเกมสุดเดือด!', scoreDelta: 26, feedReactionTh: 'คลิปติดเทรนด์ TikTok ยอดวิวพุ่ง!' },
          { labelTh: '😂 แกล้งพลาดฮาๆ สร้างมีมให้คนดูขำ', scoreDelta: 18, feedReactionTh: 'คนดูตัดคลิปฮากระจาย แชร์ต่อเพียบ!' },
        ],
      },
    ],
  },
  vlog: {
    titleTh: 'ถ่าย Vlog พาเที่ยวกรุงเทพ–ไมอามี',
    badgeTh: '🎬 VLOG SHOOT',
    stageBg: 'from-amber-950 via-[#1b1218] to-rose-950',
    heroEmoji: '📸',
    subEmoji: '🌴',
    ambientFeed: [
      'ทีมกล้อง: แสง Golden Hour ริมหาดสวยมากครับ!',
      'FC น้องพาย: รอดูคลิปเต็มช่อง YouTube นะคะ',
      'BKKFoodie: พาไปรีวิวรถซิ่งกับสตรีทฟู้ดหน่อย!',
      'StudioEdit: โทนสีกล้องตัวใหม่คมระดับหนังเลย!',
    ],
    steps: [
      {
        promptTh: 'เริ่มถ่ายซีนเปิด Vlog กลางย่านสุขุมวิท–ชายหาด จะเลือกมุมไหน?',
        choices: [
          { labelTh: '🎥 โดรนบินมุมสูง + เดินเล่าเรื่องแบบ Cinematic', scoreDelta: 25, feedReactionTh: 'ยอดแชร์ตัวอย่างคลิปทะลุ 20K!' },
          { labelTh: '📱 ถือกล้องเซลฟี่คุยกันเองสไตล์เรียลๆ', scoreDelta: 17, feedReactionTh: 'แฟนคลับชอบความธรรมชาติ!' },
        ],
      },
      {
        promptTh: 'เจอร้านลับสตรีทฟู้ดระดับมิชลินข้างทาง!',
        choices: [
          { labelTh: '🍜 สัมภาษณ์เชฟและรีวิวรสชาติแบบจัดเต็ม', scoreDelta: 24, feedReactionTh: 'เจ้าของร้านแถมเมนูพิเศษให้ถ่ายเพิ่ม!' },
          { labelTh: '⚡ ถ่าย B-Roll เร็วๆ แล้วรีบไปโลเคชันถัดไป', scoreDelta: 14, feedReactionTh: 'ได้ภาพสวยกระชับ ตัดต่อง่าย' },
        ],
      },
      {
        promptTh: 'ขั้นตอนตัดต่อ & ปล่อยคลิปลงโซเชียล!',
        choices: [
          { labelTh: '✨ ทำปกคลิปสุดปัง + ใส่ซับไทย/อังกฤษครบ', scoreDelta: 25, feedReactionTh: 'คลิปติดหน้าฟีดแนะนำทันที!' },
          { labelTh: '🚀 ลงเร็วทันกระแสแบบตัดดิบ', scoreDelta: 16, feedReactionTh: 'ยอดวิวขึ้นไวในชั่วโมงแรก!' },
        ],
      },
    ],
  },
  chef: {
    titleTh: 'เข้าครัวเชฟไฟลุก & โอมากาเสะ (Live Kitchen)',
    badgeTh: '🔥 KITCHEN LIVE',
    stageBg: 'from-orange-950 via-[#1f1009] to-red-950',
    heroEmoji: '👨‍🍳',
    subEmoji: '🍳',
    ambientFeed: [
      'ออเดอร์ #14: ข้าวกะเพราวากิว A5 ไข่ดาวกรอบ 2 ที่',
      'ออเดอร์ #15: โอโทโร่ทรัฟเฟิล VIP โต๊ะ 3 ด่วน!',
      'ลูกค้าโต๊ะ VIP: กลิ่นกระทะหอมมากครับเชฟ!',
      'หัวหน้าครัว: ไฟแรงสวยมาก คุมเวลาให้เป๊ะ!',
    ],
    steps: [
      {
        promptTh: 'ช่วง Rush Hour ออเดอร์โต๊ะ VIP เข้าพร้อมกัน 5 โต๊ะ!',
        choices: [
          { labelTh: '🔥 โชว์ควงกระทะไฟลุก Flambé เสิร์ฟร้อนทันใจ', scoreDelta: 25, feedReactionTh: 'ลูกค้าปรบมือให้ทั้งร้าน ทิปหนักมาก!' },
          { labelTh: '📋 จัดคิวทำทีละจานอย่างละเอียดแม่นยำ', scoreDelta: 19, feedReactionTh: 'ทุกจานรสชาติเป๊ะไม่มีตำหนิ' },
        ],
      },
      {
        promptTh: 'นักวิจารณ์อาหารสั่งเมนูพิเศษตามใจเชฟ (Omakase)!',
        choices: [
          { labelTh: '🍣 ครีเอทเมนูลับฟิวชันไทย–ญี่ปุ่นระดับ 5 ดาว', scoreDelta: 26, feedReactionTh: 'นักวิจารณ์ให้คะแนน 10/10 เต็ม!' },
          { labelTh: '🍲 เสิร์ฟเมนูซิกเนเจอร์สูตรดั้งเดิมของร้าน', scoreDelta: 17, feedReactionTh: 'นักวิจารณ์พยักหน้าชมว่ารสชาติกลมกล่อม' },
        ],
      },
      {
        promptTh: 'ปิดครัวและเช็กความเรียบร้อยก่อนส่งมอบกะ!',
        choices: [
          { labelTh: '✨ เคลียร์สเตชันสะอาดเอี่ยม + เตรียมวัตถุดิบพรุ่งนี้', scoreDelta: 22, feedReactionTh: 'เจ้าของร้านชมความมืออาชีพ จ่ายโบนัสเพิ่ม!' },
          { labelTh: '⚡ ล้างเก็บเร็วๆ รีบกลับพักผ่อน', scoreDelta: 12, feedReactionTh: 'ปิดกะตรงเวลาเรียบร้อย' },
        ],
      },
    ],
  },
  mechanic: {
    titleTh: 'เข้าอู่จูนรถ & ไดโนเทสต์ (Garage Shift)',
    badgeTh: '🔧 DYNO BAY',
    stageBg: 'from-slate-900 via-[#0e1928] to-cyan-950',
    heroEmoji: '🔧',
    subEmoji: '🏎️',
    ambientFeed: [
      'ลูกค้า GTR R35: ขอจูนบูสต์ 1.8 บาร์ เสียงปุ้งปั้ง!',
      'เครื่องวัด Dyno: กำลังวัดแรงม้าล้อหลัง 680 WHP...',
      'ช่างผู้ช่วย: ท่อไทเทเนียมขันทอร์กครบแล้วครับพี่!',
      'เจ้าของอู่: คันนี้ลูกค้าระดับเจ้าสัว จัดเนี๊ยบๆ เลย!',
    ],
    steps: [
      {
        promptTh: 'รถสปอร์ตลูกค้ามีอาการเครื่องสะดุดรอบสูงบนแท่น Dyno!',
        choices: [
          { labelTh: '💻 เสียบสายจูน ECU ปรับส่วนผสม AFR แบบละเอียด', scoreDelta: 26, feedReactionTh: 'กราฟแรงม้าพุ่งเนียน +65 แรงม้า!' },
          { labelTh: '🔧 เปลี่ยนหัวเทียนซิ่งและเช็กบูสต์เทอร์โบ', scoreDelta: 19, feedReactionTh: 'เครื่องเดินเรียบขึ้นทันตาเห็น' },
        ],
      },
      {
        promptTh: 'ลูกค้าขออัปเกรดช่วงล่าง Stance + เบรค Brembo ด่วน!',
        choices: [
          { labelTh: '📐 ตั้งศูนย์ล้อและมุมแคมเบอร์ระดับสนามแข่ง', scoreDelta: 24, feedReactionTh: 'ทรงรถหล่อกริบ ขับคมสุดๆ!' },
          { labelTh: '⚙️ ประกอบชุดคิทตามสเปกโรงงานไวๆ', scoreDelta: 16, feedReactionTh: 'ส่งงานได้ไวก่อนเวลา' },
        ],
      },
      {
        promptTh: 'ทดสอบขับจริง (Road Test) ก่อนส่งมอบกุญแจ!',
        choices: [
          { labelTh: '🏁 เทสต์เบรก-ช่วงล่างครบทุกย่านความเร็ว + ล้างเคลือบแก้ว', scoreDelta: 24, feedReactionTh: 'ลูกค้าประทับใจมาก ควักทิปให้เพิ่มทันที!' },
          { labelTh: '🚗 สตาร์ทเช็กเสียงท่อแล้วส่งมอบเลย', scoreDelta: 15, feedReactionTh: 'ส่งมอบรถสำเร็จเรียบร้อย' },
        ],
      },
    ],
  },
  doctor: {
    titleTh: 'เข้าเวรห้องฉุกเฉิน ER (Hospital Shift)',
    badgeTh: '🩺 ER ACTIVE',
    stageBg: 'from-emerald-950 via-[#071c1b] to-sky-950',
    heroEmoji: '🩺',
    subEmoji: '🏥',
    ambientFeed: [
      'มอนิเตอร์ชีพจร: HR 84 bpm · SpO2 99% ปกติ',
      'พยาบาลเวร: มีเคสอุบัติเหตุรถชนเข้ามาห้อง ER 2 ค่ะหมอ!',
      'ห้องแล็บ: ผลตรวจเลือดด่วนพร้อมแล้วครับ',
      'ผอ.โรงพยาบาล: ขอบคุณทีมแพทย์เวรนี้มากครับ!',
    ],
    steps: [
      {
        promptTh: 'ผู้ป่วยฉุกเฉินเข้าห้อง ER ความดันตกกะทันหัน!',
        choices: [
          { labelTh: '⚡ สั่งเปิดเส้นน้ำเกลือ & ตรวจคลื่นหัวใจทันที', scoreDelta: 26, feedReactionTh: 'สัญญาณชีพผู้ป่วยกลับมาคงที่อย่างรวดเร็ว!' },
          { labelTh: '📋 ซักประวัติและตรวจร่างกายตามขั้นตอน', scoreDelta: 18, feedReactionTh: 'ประเมินอาการได้ครบถ้วน' },
        ],
      },
      {
        promptTh: 'มีเคสผ่าตัดเล็กและให้คำปรึกษาญาติผู้ป่วยพร้อมกัน!',
        choices: [
          { labelTh: '🩺 จัดการเคสด่วนก่อนแล้วอธิบายญาติอย่างใจเย็น', scoreDelta: 25, feedReactionTh: 'ญาติผู้ป่วยขอบคุณทั้งน้ำตา ประทับใจมาก' },
          { labelTh: '🏥 ส่งต่อทีมพยาบาลช่วยดูแลบางส่วน', scoreDelta: 16, feedReactionTh: 'ทีมทำงานประสานกันได้ดี' },
        ],
      },
      {
        promptTh: 'สรุปเคสและส่งเวรรอบดึกให้แพทย์กะต่อไป!',
        choices: [
          { labelTh: '📝 บันทึกชาร์ตคนไข้ละเอียดครบทุกเคส', scoreDelta: 23, feedReactionTh: 'ได้รับคำชมและค่าเวรพิเศษจากโรงพยาบาล!' },
          { labelTh: '✅ สรุปสั้นๆ ครบประเด็นหลัก', scoreDelta: 15, feedReactionTh: 'ส่งเวรเรียบร้อยไร้ปัญหา' },
        ],
      },
    ],
  },
  office: {
    titleTh: 'ทำงานออฟฟิศ & ปิดดีลโปรเจกต์ (Corporate Live)',
    badgeTh: '💼 BOARDROOM',
    stageBg: 'from-indigo-950 via-[#0c1324] to-slate-900',
    heroEmoji: '💼',
    subEmoji: '📊',
    ambientFeed: [
      'Slack #general: พรีเซนต์ลูกค้าใหญ่เริ่มใน 5 นาที!',
      'หัวหน้าทีม: ตัวเลข KPI ไตรมาสนี้สวยมาก!',
      'ลูกค้า VIP: ขอดูแผน ROI และงบประมาณชัดๆ ครับ',
      'ฝ่ายบัญชี: เตรียมอนุมัติโบนัสปิดดีลแล้ว!',
    ],
    steps: [
      {
        promptTh: 'ประชุมบอร์ดบริหาร ลูกค้าใหญ่ตั้งคำถามยากกลางห้อง!',
        choices: [
          { labelTh: '📊 เปิดดาต้าจริงและตอบอย่างมั่นใจเฉียบคม', scoreDelta: 26, feedReactionTh: 'ลูกค้าพยักหน้าพร้อมเซ็นสัญญา!' },
          { labelTh: '🤝 รับฟังและเสนอแนวทางปรับปรุงร่วมกัน', scoreDelta: 18, feedReactionTh: 'บรรยากาศประชุมเป็นมิตรมาก' },
        ],
      },
      {
        promptTh: 'มีงานด่วนแทรกเข้ามาตอนบ่ายสองก่อนเดดไลน์!',
        choices: [
          { labelTh: '⚡ จัดลำดับความสำคัญและปั่นเสร็จก่อนเวลา', scoreDelta: 24, feedReactionTh: 'หัวหน้าชมเปาะในกรุ๊ปบริษัท!' },
          { labelTh: '☕ จิบกาแฟค่อยๆ ทำอย่างรอบคอบ', scoreDelta: 16, feedReactionTh: 'งานเรียบร้อยไม่มีข้อผิดพลาด' },
        ],
      },
      {
        promptTh: 'สรุปรายงานปิดวันก่อนเลิกงาน!',
        choices: [
          { labelTh: '🚀 ส่งสรุปผลพร้อมไอเดียต่อยอดทำกำไรให้บริษัท', scoreDelta: 24, feedReactionTh: 'ผลงานเข้าตาผู้บริหาร รับโบนัสกะพิเศษ!' },
          { labelTh: '📧 ส่งรายงานมาตรฐานตรงเวลาเป๊ะ', scoreDelta: 15, feedReactionTh: 'ปิดงานวันนี้ได้อย่างสวยงาม' },
        ],
      },
    ],
  },
};

export const LiveActivityModal: React.FC<LiveActivityModalProps> = ({
  kind,
  pcPowerScore,
  followers,
  onComplete,
  onClose,
}) => {
  const cfg = ACTIVITY_CONFIG[kind];
  const [stepIndex, setStepIndex] = useState(0);
  const [score, setScore] = useState(Math.min(45, 22 + Math.floor(pcPowerScore * 0.2)));
  const [feed, setFeed] = useState<string[]>([cfg.ambientFeed[0], cfg.ambientFeed[1]]);
  const [pulseTick, setPulseTick] = useState(0);
  const [finished, setFinished] = useState(false);

  // Live animated feed & stage motion ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setPulseTick((t) => t + 1);
      setFeed((prev) => {
        const nextMsg = cfg.ambientFeed[Math.floor(Math.random() * cfg.ambientFeed.length)];
        return [...prev.slice(-4), nextMsg];
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [cfg.ambientFeed]);

  const currentStep = cfg.steps[stepIndex];
  const liveViewers =
    kind === 'stream' || kind === 'vlog'
      ? Math.max(28, Math.floor(followers * 0.06 + pcPowerScore * 8 + (pulseTick % 19) * 7))
      : null;

  const handleChoose = (choice: ActivityStep['choices'][number]) => {
    const nextScore = Math.max(10, Math.min(100, score + choice.scoreDelta));
    setScore(nextScore);
    setFeed((prev) => [...prev.slice(-4), `⭐ ${choice.feedReactionTh}`]);

    if (stepIndex + 1 >= cfg.steps.length) {
      setFinished(true);
    } else {
      setStepIndex((i) => i + 1);
    }
  };

  return (
    <div
      data-testid="live-activity-modal"
      className="fixed inset-0 z-[65] bg-black/85 flex items-center justify-center p-3 sm:p-5 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-xl rounded-3xl bg-[#0a0f1c] border border-cyan-400/40 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Live Header */}
        <div className="px-4 py-3 bg-[#101729] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black animate-pulse shrink-0">
              {cfg.badgeTh}
            </span>
            <h2 className="text-sm font-extrabold text-white truncate">{cfg.titleTh}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
          >
            ✕ ปิด
          </button>
        </div>

        {/* Animated Live Scene Stage */}
        <div className={`relative h-44 bg-gradient-to-br ${cfg.stageBg} p-4 flex items-center justify-between overflow-hidden border-b border-white/10`}>
          {/* Animated Equalizer / Signal Bars */}
          <div className="flex flex-col items-center gap-2 z-10 w-1/2">
            <div className="relative flex items-center justify-center">
              <div
                className="w-20 h-20 rounded-2xl bg-white/10 border border-white/25 flex items-center justify-center text-4xl shadow-xl transition-transform duration-300"
                style={{ transform: `translateY(${pulseTick % 2 === 0 ? -3 : 3}px)` }}
              >
                {cfg.heroEmoji}
              </div>
              <span className="absolute -right-4 -bottom-2 text-2xl">{cfg.subEmoji}</span>
            </div>
            <div className="flex items-end gap-1 h-4">
              {[0, 1, 2, 3, 4, 5].map((bar) => (
                <span
                  key={bar}
                  className="w-1.5 rounded-full bg-cyan-400 transition-all duration-300"
                  style={{ height: `${6 + ((pulseTick * 7 + bar * 5) % 12)}px` }}
                />
              ))}
            </div>
            {liveViewers !== null && (
              <div className="text-[11px] font-mono-num font-bold text-rose-300">
                👁️ คนดูสด {liveViewers.toLocaleString('th-TH')} คน · พลังคอม {pcPowerScore}/100
              </div>
            )}
          </div>

          {/* Live Scrolling Thai Chat / Orders / Vitals Feed */}
          <div className="w-1/2 h-full rounded-2xl bg-black/55 border border-white/15 p-2.5 flex flex-col justify-between overflow-hidden z-10">
            <div className="text-[10px] font-black text-cyan-300 uppercase tracking-wider">
              {kind === 'stream' || kind === 'vlog'
                ? '💬 แชทสด & โดเนท'
                : kind === 'chef'
                ? '🧾 ออเดอร์ครัวสด'
                : kind === 'doctor'
                ? '❤️ จอชีพจร ER สด'
                : '📡 สถานะหน้างานสด'}
            </div>
            <div className="space-y-1 overflow-hidden">
              {feed.slice(-4).map((line, i) => (
                <div
                  key={`${i}-${line.slice(0, 8)}`}
                  className="text-[10px] leading-snug text-white/90 bg-white/5 rounded px-1.5 py-0.5 truncate"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Performance Meter + Interactive Round Choices */}
        <div className="p-4 space-y-3.5">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-bold text-white/80">
                {kind === 'stream' || kind === 'vlog' ? '🔥 กระแสความปัง (Hype Score)' : '⭐ คุณภาพผลงานกะนี้'}
              </span>
              <span className="font-mono-num font-black text-emerald-400">{score}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${score}%` }}
              />
            </div>
          </div>

          {!finished && currentStep ? (
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-amber-200">
                จังหวะที่ {stepIndex + 1}/{cfg.steps.length}: {currentStep.promptTh}
              </div>
              <div className="space-y-2">
                {currentStep.choices.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`live-choice-${idx}`}
                    onClick={() => handleChoose(ch)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400/60 text-xs font-bold text-white transition cursor-pointer active:scale-[0.99]"
                  >
                    {ch.labelTh}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-950/50 border border-emerald-400/45 p-4 text-center space-y-3">
              <div className="text-base font-extrabold text-emerald-300">
                🎉 จบรอบสำเร็จ! คะแนนผลงาน {score}/100
              </div>
              <p className="text-xs text-white/75">
                กดปุ่มด้านล่างเพื่อรับเงินค่าตอบแทน โดเนท และบันทึกเข้าสมุดบัญชีทันที
              </p>
              <button
                type="button"
                data-testid="live-btn-claim"
                onClick={() =>
                  onComplete({
                    kind,
                    qualityScore: score,
                    titleTh: cfg.titleTh,
                  })
                }
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-400 text-[#090d16] font-extrabold text-sm cursor-pointer active:scale-95 shadow-lg"
              >
                💰 รับรายได้ & ปิดรอบ
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
