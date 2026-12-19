import React, { useEffect, useState } from 'react';
import { ActiveCareerKind } from '../systems/deepLifeSystems';

export type CareerMiniGameMode = ActiveCareerKind | 'hotwire';

interface ActiveCareerModalProps {
  mode: CareerMiniGameMode | null;
  targetCarNameTh?: string;
  onComplete: (mode: CareerMiniGameMode, scorePct: number, success: boolean) => void;
  onClose: () => void;
}

const CHEF_ORDERS = [
  { dish: 'ผัดกะเพราเนื้อวากิวไข่ดาว', seq: ['🔥 ตั้งกระทะ', '🥩 ผัดเนื้อ', '🌿 ใส่ใบกะเพรา', '🍳 โปะไข่ดาว'] },
  { dish: 'ต้มยำกุ้งแม่น้ำน้ำข้น', seq: ['💧 ต้มน้ำซุป', '🦐 ใส่กุ้งแม่น้ำ', '🍋 ปรุงรสแซ่บ', '🍲 เสิร์ฟร้อน'] },
  { dish: 'ข้าวผัดปูจักรพรรดิ', seq: ['🔥 ตั้งกระทะ', '🦀 ใส่เนื้อปู', '🍚 ผัดข้าวเรียงเม็ด', '🍲 เสิร์ฟร้อน'] },
  { dish: 'ผัดไทยกุ้งสดห่อไข่', seq: ['🔥 ตั้งกระทะ', '🍜 ผัดเส้นซอสมะขาม', '🦐 ใส่กุ้งสดถั่วงอก', '🍳 ห่อไข่พร้อมเสิร์ฟ'] },
  { dish: 'แกงเขียวหวานไก่ยอดมะพร้าว', seq: ['🥥 เคี่ยวหัวกะทิ', '🌿 ผัดพริกแกงเขียวหวาน', '🍗 ใส่เนื้อไก่ยอดมะพร้าว', '🍲 ตักเสิร์ฟคู่ขนมจีน'] },
  { dish: 'ส้มตำปูปลาร้าทรงเครื่อง', seq: ['🧄 โขลกพริกกระเทียม', '🥭 ฝานมะละกอใส่ครก', '🦀 ปรุงน้ำปลาร้าปูเค็ม', '🥗 ตักเสิร์ฟคู่ผักสด'] },
];

const DEV_BUGS = [
  { snippet: 'const total = price * qty; // bug: NaN when qty undefined', fix: 'const total = price * (qty ?? 0);', wrong: 'const total = price / qty;' },
  { snippet: 'if (user.role = "admin") grantAccess();', fix: 'if (user.role === "admin") grantAccess();', wrong: 'if (user.role != "admin") grantAccess();' },
  { snippet: 'await db.query("SELECT * FROM users WHERE id=" + input);', fix: 'await db.query("SELECT * FROM users WHERE id=$1", [input]);', wrong: 'eval(input);' },
  { snippet: 'useEffect(() => { const id = setInterval(tick, 100); });', fix: 'useEffect(() => { const id = setInterval(tick, 100); return () => clearInterval(id); }, []);', wrong: 'useEffect(() => { while(true) tick(); });' },
  { snippet: 'const copy = items.sort((a, b) => a - b); // mutates frozen state', fix: 'const copy = [...items].sort((a, b) => a - b);', wrong: 'const copy = items.reverse().pop();' },
  { snippet: 'res.cookie("sid", token, { httpOnly: false });', fix: 'res.cookie("sid", token, { httpOnly: true, secure: true, sameSite: "lax" });', wrong: 'localStorage.setItem("admin_secret", token);' },
  { snippet: 'const avg = scores.reduce((a, b) => a + b) / scores.length; // empty [] crashes', fix: 'const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;', wrong: 'const avg = scores[0] / 0;' },
  { snippet: 'const html = `<div>${userInput}</div>`; el.innerHTML = html;', fix: 'el.textContent = userInput;', wrong: 'document.write(userInput);' },
];

const CEO_DECISIONS = [
  {
    prompt: 'คู่แข่งเปิดตัว EV ราคาถูกกว่า 15% บอร์ดบริหารขอให้คุณตัดสินใจด่วน:',
    options: [
      { label: 'ลงทุน R&D แบตชาร์จไว 10 นาที + ขยายโรงงาน EEC', pts: 42 },
      { label: 'ลดคุณภาพชิ้นส่วนเพื่อลดราคาขายสู้', pts: 15 },
      { label: 'ควบรวมสตาร์ทอัพ AI ขับเคลื่อนอัตโนมัติสร้างจุดขายใหม่', pts: 48 },
    ],
  },
  {
    prompt: 'ตลาดหุ้นผันผวนหนัก เงินสดบริษัทมี 500 ล้านบาท คุณจะจัดสรรอย่างไร:',
    options: [
      { label: 'กันสำรองสภาพคล่อง 60% + ลงทุนพลังงานสะอาด 40%', pts: 46 },
      { label: 'เทหมดหน้าตักเข้าเหรียญมีมเก็งกำไร', pts: 12 },
      { label: 'ซื้อคืนหุ้นบริษัท (Share Buyback) ดันความเชื่อมั่น', pts: 38 },
    ],
  },
];

const RIDER_ROUTE_STAGES = [
  {
    prompt: '📦 ออเดอร์ด่วน: ข้าวมันไก่ประตูน้ำ × 3 กล่อง -> ส่งคอนโดอโศก CBD (ค่าส่ง + ทิปพิเศษ):',
    options: [
      { label: '⚡ ลัดซอยทองหล่อ–พร้อมพงษ์ (ไวกว่า 6 นาที, ลุ้นโบนัสส่งไว)', pts: 40 },
      { label: '🛣️ วิ่งถนนสายหลักสุขุมวิท (ชัวร์ อาหารไม่หก)', pts: 32 },
    ],
  },
  {
    prompt: '🚦 ถึงแยกไฟแดงหน้าห้างสยาม + ฝนเริ่มตก ถนนลื่น:',
    options: [
      { label: '🛑 หยุดหลังเส้นขาวตามสัญญาณไฟ แล้วออกตัวเนียนเมื่อไฟเขียว', pts: 38 },
      { label: '↪️ เลี่ยงซอยข้างตลาดกลางคืนหลบรถติด', pts: 34 },
    ],
  },
  {
    prompt: '🏢 ถึงล็อบบี้ลูกค้า VIP แล้ว ขั้นตอนสุดท้าย:',
    options: [
      { label: '📸 ถ่ายรูปยืนยันจุดรับ + โทรแจ้งสุภาพขอรีวิว 5 ดาว', pts: 42 },
      { label: '📬 วางโต๊ะ Drop-off แล้วรีบกดจบงานรับออเดอร์ถัดไป', pts: 30 },
    ],
  },
];

export const ActiveCareerModal: React.FC<ActiveCareerModalProps> = ({
  mode,
  targetCarNameTh,
  onComplete,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [orderIdx, setOrderIdx] = useState(0);
  const [shiftSeed, setShiftSeed] = useState(0);
  const [mistakeNote, setMistakeNote] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState(10);
  const [hotwireStage, setHotwireStage] = useState(0);

  useEffect(() => {
    setStepIdx(0);
    setScore(0);
    setOrderIdx(0);
    setShiftSeed(Math.floor(Math.random() * 100));
    setMistakeNote(null);
    setCursorPos(10);
    setHotwireStage(0);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'hotwire') return;
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      const elapsed = (performance.now() - start) * 0.001;
      setCursorPos(50 + Math.sin(elapsed * (3.2 + hotwireStage * 1.1)) * 44);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, hotwireStage]);

  if (!mode) return null;

  const handleHotwireLock = () => {
    const inZone = cursorPos >= 38 && cursorPos <= 62;
    if (!inZone) {
      onComplete('hotwire', 0, false);
      return;
    }
    if (hotwireStage >= 2) {
      onComplete('hotwire', 100, true);
    } else {
      setHotwireStage((s) => s + 1);
      setScore((sc) => sc + 34);
    }
  };

  return (
    <div
      data-testid="active-career-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg bg-[#0b1220] border border-cyan-400/35 rounded-2xl shadow-2xl p-5 text-slate-100">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <h2 className="text-lg font-black text-cyan-300">
            {mode === 'chef'
              ? '👨‍🍳 Active Shift: เชฟครัวร้อน'
              : mode === 'software_ai'
              ? '💻 Active Shift: AI & Software Engineer'
              : mode === 'ceo'
              ? '🏛️ Active Shift: ประชุมบอร์ดบริหาร CEO'
              : mode === 'rider'
              ? '🛵 Active Shift: ไรเดอร์ส่งอาหารด่วน'
              : `🔓 Hotwire โจรกรรมรถ (${targetCarNameTh ?? 'รถเป้าหมาย'})`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
          >
            ยกเลิก
          </button>
        </div>

        {mode === 'hotwire' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300">
              กดปุ่ม <strong className="text-amber-300">"จั๊มสายไฟ!"</strong> ให้ตรงแถบสีเขียวครบ 3 เส้น (เส้นที่ {hotwireStage + 1}/3) ถ้าพลาดสัญญาณกันขโมยจะดังทันที!
            </p>
            <div className="relative h-10 bg-slate-900 rounded-xl border border-white/15 overflow-hidden">
              <div className="absolute top-0 bottom-0 left-[38%] w-[24%] bg-emerald-500/35 border-x-2 border-emerald-400" />
              <div
                className="absolute top-1 bottom-1 w-2.5 rounded bg-amber-300 shadow"
                style={{ left: `calc(${cursorPos}% - 5px)` }}
              />
            </div>
            <button
              type="button"
              onClick={handleHotwireLock}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              ⚡ จั๊มสายไฟเส้นที่ {hotwireStage + 1}/3
            </button>
          </div>
        )}

        {mode === 'chef' && (() => {
          const order = CHEF_ORDERS[(orderIdx + shiftSeed) % CHEF_ORDERS.length];
          const expected = order.seq[stepIdx];
          const shift = (orderIdx * 5 + stepIdx + shiftSeed) % order.seq.length;
          const rotated = [...order.seq.slice(shift), ...order.seq.slice(0, shift)];
          return (
            <div className="space-y-4">
              <div className="bg-slate-900/90 border border-amber-400/25 rounded-xl p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-amber-300 font-bold">ออเดอร์ที่ {orderIdx + 1}/3: {order.dish}</span>
                  <span className="font-mono-num text-emerald-300 font-bold">คะแนน {score}</span>
                </div>
                <div className="text-[11px] text-slate-300 mt-1">
                  ขั้นตอนที่ {stepIdx + 1}/4: เลือกลำดับปรุง <span className="text-white font-bold">"{order.dish}"</span> ให้ถูกต้อง
                </div>
                {mistakeNote && (
                  <div className="text-[11px] text-rose-400 font-bold mt-1">{mistakeNote}</div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {rotated.map((btn) => (
                  <button
                    key={btn}
                    type="button"
                    onClick={() => {
                      const isCorrect = btn === expected;
                      const nextScore = Math.max(0, score + (isCorrect ? 11 : -4));
                      setMistakeNote(isCorrect ? null : `⚠️ ผิดขั้นตอน! ลูกค้าติ (ควรเลือก ${expected})`);
                      if (stepIdx + 1 >= order.seq.length) {
                        if (orderIdx + 1 >= 3) {
                          onComplete('chef', Math.min(132, Math.max(25, nextScore)), true);
                        } else {
                          setScore(nextScore);
                          setOrderIdx(orderIdx + 1);
                          setStepIdx(0);
                        }
                      } else {
                        setScore(nextScore);
                        setStepIdx(stepIdx + 1);
                      }
                    }}
                    className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 font-bold text-xs border border-white/10 cursor-pointer transition"
                  >
                    {btn}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {mode === 'software_ai' && (() => {
          const bug = DEV_BUGS[(stepIdx + shiftSeed) % DEV_BUGS.length];
          return (
            <div className="space-y-4">
              <div className="bg-slate-950 border border-cyan-500/30 rounded-xl p-3 font-mono text-xs text-rose-300">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>Bug Ticket #{stepIdx + 1}/4 — เลือก Patch ที่ถูกต้อง:</span>
                  <span className="text-emerald-300 font-bold">Score {score}</span>
                </div>
                {bug.snippet}
                {mistakeNote && (
                  <div className="text-[11px] text-rose-400 font-sans font-bold mt-1.5">{mistakeNote}</div>
                )}
              </div>
              <div className="space-y-2">
                {((stepIdx + shiftSeed + bug.snippet.length) % 2 === 1
                  ? [
                      { code: bug.wrong, ok: false },
                      { code: bug.fix, ok: true },
                    ]
                  : [
                      { code: bug.fix, ok: true },
                      { code: bug.wrong, ok: false },
                    ]
                ).map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const nextScore = Math.max(0, score + (opt.ok ? 32 : -8));
                      setMistakeNote(opt.ok ? null : '❌ โค้ดพัง Build Fail / ช่องโหว่ความปลอดภัย!');
                      if (stepIdx + 1 >= 4) {
                        onComplete('software_ai', Math.min(130, Math.max(25, nextScore)), true);
                      } else {
                        setScore(nextScore);
                        setStepIdx(stepIdx + 1);
                      }
                    }}
                    className="w-full text-left p-3 rounded-xl bg-slate-900 hover:bg-cyan-500/20 border border-white/15 font-mono text-xs text-emerald-300 cursor-pointer"
                  >
                    {opt.code}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {mode === 'ceo' && (() => {
          const dec = CEO_DECISIONS[stepIdx % CEO_DECISIONS.length];
          return (
            <div className="space-y-3">
              <div className="bg-slate-900 border border-amber-400/25 rounded-xl p-3 text-sm font-semibold text-amber-100">
                วาระที่ {stepIdx + 1}/2: {dec.prompt}
              </div>
              {dec.options.map((o, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const nextScore = score + o.pts;
                    if (stepIdx + 1 >= CEO_DECISIONS.length) {
                      onComplete('ceo', nextScore, true);
                    } else {
                      setScore(nextScore);
                      setStepIdx(stepIdx + 1);
                    }
                  }}
                  className="w-full text-left p-3 rounded-xl bg-slate-800/90 hover:bg-amber-500/20 border border-white/10 text-xs font-semibold cursor-pointer"
                >
                  {o.label}
                </button>
              ))}
            </div>
          );
        })()}

        {mode === 'rider' && (() => {
          const stage = RIDER_ROUTE_STAGES[stepIdx % RIDER_ROUTE_STAGES.length];
          return (
            <div className="space-y-3" data-testid="rider-route-stage">
              <div className="bg-slate-900 border border-emerald-400/25 rounded-xl p-3 text-sm font-semibold text-emerald-100">
                ด่านส่งงานที่ {stepIdx + 1}/{RIDER_ROUTE_STAGES.length}: {stage.prompt}
              </div>
              {stage.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`rider-opt-${idx}`}
                  onClick={() => {
                    const nextScore = score + opt.pts;
                    if (stepIdx + 1 >= RIDER_ROUTE_STAGES.length) {
                      onComplete('rider', Math.min(130, nextScore), true);
                    } else {
                      setScore(nextScore);
                      setStepIdx(stepIdx + 1);
                    }
                  }}
                  className="w-full text-left p-3 rounded-xl bg-slate-800/90 hover:bg-emerald-500/20 border border-white/10 text-xs font-semibold cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );
};
