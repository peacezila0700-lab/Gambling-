import React from 'react';
import { LifeOrigin } from '../../sim/types';

interface OriginSelectModalProps {
  onSelectOrigin: (origin: LifeOrigin) => void;
  onCancel?: () => void;
}

export const OriginSelectModal: React.FC<OriginSelectModalProps> = ({ onSelectOrigin, onCancel }) => {
  const handleRandom = () => {
    const pool: LifeOrigin[] = ['poor', 'middle', 'rich'];
    onSelectOrigin(pool[Math.floor(Math.random() * pool.length)]);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="เลือกต้นกำเนิดชีวิตใหม่">
      <div className="w-full max-w-3xl rounded-2xl border border-[#d4af37]/50 bg-[#0d141f] p-5 sm:p-6 text-[#f5f0e6] shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#e6c767]">
              🎭 เลือกต้นกำเนิดชีวิตใหม่ (BitLife Origin)
            </h2>
            <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
              ไม่จำเป็นต้องเกิดมารวยเสมอไป — เลือกว่าจะเริ่มจากศูนย์ดิ้นรนสู้ชีวิต หรือเริ่มแบบมีทุกอย่างแล้วลองดูว่าจะปั้นต่อหรือพังเพราะพนัน!
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1 rounded-lg bg-white/10 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              ปิด
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onSelectOrigin('poor')}
            className="text-left rounded-xl border border-rose-500/40 bg-[#1a1115] hover:border-rose-400 p-4 flex flex-col justify-between gap-3 cursor-pointer transition"
          >
            <div>
              <div className="text-2xl">🏚️</div>
              <div className="text-base font-extrabold text-rose-200 mt-1">เกิดมาจน (Hardcore)</div>
              <p className="text-xs text-[#cbd5e1] mt-1.5 leading-relaxed">
                ห้องเช่าโทรม · เงินติดตัว $650 · งานล้างจาน ($320/สัปดาห์) · ไม่มีรถ ไม่มีหุ้น ต้องเรียนเพิ่ม สู้ชีวิต หรือเสี่ยงเข้าโลกมืด!
              </p>
            </div>
            <span className="inline-block text-center py-1.5 rounded-lg bg-rose-700 text-white text-xs font-extrabold">
              เริ่มจากศูนย์
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectOrigin('middle')}
            className="text-left rounded-xl border border-sky-500/40 bg-[#111926] hover:border-sky-400 p-4 flex flex-col justify-between gap-3 cursor-pointer transition"
          >
            <div>
              <div className="text-2xl">🏢</div>
              <div className="text-base font-extrabold text-sky-200 mt-1">ชนชั้นกลาง (Balanced)</div>
              <p className="text-xs text-[#cbd5e1] mt-1.5 leading-relaxed">
                อพาร์ตเมนต์มาตรฐาน · เงินสด $5,500 · รถ Eco 1 คัน · พนักงานออฟฟิศ ($1,350/สัปดาห์) · หุ้น ETF เล็กน้อย
              </p>
            </div>
            <span className="inline-block text-center py-1.5 rounded-lg bg-sky-600 text-white text-xs font-extrabold">
              เริ่มแบบคนธรรมดา
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectOrigin('rich')}
            className="text-left rounded-xl border border-[#d4af37]/50 bg-[#19160d] hover:border-[#fde68a] p-4 flex flex-col justify-between gap-3 cursor-pointer transition"
          >
            <div>
              <div className="text-2xl">🏙️</div>
              <div className="text-base font-extrabold text-[#fde68a] mt-1">คนรวย / ชนชั้นสูง (VIP)</div>
              <p className="text-xs text-[#cbd5e1] mt-1.5 leading-relaxed">
                คอนโดหรู · เงินสด $25,000 · รถ GT Line · นาฬิกาสวิส · พอร์ต ETF $35,000 · Senior Engineer ($4,800/สัปดาห์)
              </p>
            </div>
            <span className="inline-block text-center py-1.5 rounded-lg bg-[#d4af37] text-[#0b0f15] text-xs font-extrabold">
              เริ่มแบบคนมีครบ
            </span>
          </button>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={handleRandom}
            className="px-6 py-2.5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/60 hover:bg-fuchsia-900/70 text-fuchsia-200 text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            🎲 สุ่มชาติกำเนิด (Random Life Origin)
          </button>
        </div>
      </div>
    </div>
  );
};
