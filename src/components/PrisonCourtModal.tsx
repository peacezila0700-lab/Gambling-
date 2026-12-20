import React from 'react';
import { CriminalRecordState } from '../types/game';
import { hasActiveCriminalRecord } from '../systems/deepLifeSystems';

interface PrisonCourtModalProps {
  isOpen: boolean;
  cashThb: number;
  inPrisonDays: number;
  criminalRecord: CriminalRecordState;
  onBailOrBribe: (mode: 'bail' | 'lawyer' | 'bribe') => void;
  onPrisonActivity: (activity: 'work' | 'gym' | 'library' | 'rest') => void;
  onExpunge: () => void;
  onClose?: () => void;
}

export const PrisonCourtModal: React.FC<PrisonCourtModalProps> = ({
  isOpen,
  cashThb,
  inPrisonDays,
  criminalRecord,
  onBailOrBribe,
  onPrisonActivity,
  onExpunge,
  onClose,
}) => {
  if (!isOpen) return null;
  const inPrison = inPrisonDays > 0;
  const hasRecord = hasActiveCriminalRecord(criminalRecord);
  const latestSeverity = criminalRecord.offenses[0]?.severity ?? 1;
  const bailLocked = inPrison && latestSeverity >= 4 && criminalRecord.prisonGoodBehavior < 60;
  const bailCost = Math.max(36000, criminalRecord.pendingBailThb || inPrisonDays * 28000);
  const lawyerCost = Math.round(bailCost * 1.65);
  const bribeCost = Math.round(bailCost * 0.75);

  return (
    <div
      data-testid="prison-court-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-xl bg-[#090d16] border border-rose-500/40 rounded-2xl shadow-2xl p-5 text-slate-100 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="text-lg font-black text-rose-400">
              {inPrison ? '⛓️ เรือนจำกลางบางขวาง — ห้องขัง 3D' : '⚖️ แฟ้มประวัติอาชญากรรม (Rap Sheet)'}
            </h2>
            <p className="text-xs text-slate-400">
              {inPrison
                ? `เหลือโทษจำคุกอีก ${inPrisonDays} วัน • ความประพฤติ ${criminalRecord.prisonGoodBehavior}/100 • เงินสด ฿${cashThb.toLocaleString('en-US')}`
                : hasRecord
                ? '⚠️ มีประวัติอาชญากรรมติดตัว: ถูกจำกัดสินเชื่อธนาคารและตำแหน่ง CEO'
                : '✅ ประวัติสะอาด 100% สามารถกู้เงินและสมัครงานระดับสูงได้'}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              data-testid="btn-prison-walk-3d"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer shrink-0 border border-white/15"
            >
              {inPrison ? '🚶 เดินในคุก 3D' : 'ปิด'}
            </button>
          )}
        </div>

        {inPrison && (
          <>
            {bailLocked && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 px-3 py-2 text-[11px] text-rose-200">
                🔒 คดีร้ายแรง (ระดับ {latestSeverity}) ห้ามประกันตัวทันที — ต้องทำงาน/อ่านกฎหมายในคุกจนความประพฤติถึง 60/100 ก่อน (ตอนนี้ {criminalRecord.prisonGoodBehavior})
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                data-testid="btn-prison-bail"
                disabled={bailLocked}
                onClick={() => onBailOrBribe('bail')}
                className={`p-2.5 rounded-xl text-left ${
                  bailLocked
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                    : cashThb < bailCost
                    ? 'bg-sky-900/50 border border-sky-400/30 hover:bg-sky-800/60 cursor-pointer'
                    : 'bg-sky-600/85 hover:bg-sky-500 cursor-pointer'
                }`}
              >
                <div className="text-xs font-black">{bailLocked ? '🔒 ประกันถูกล็อก' : '🏛️ ยื่นประกันตัว'}</div>
                <div className="text-[11px] font-mono-num">
                  ฿{bailCost.toLocaleString('en-US')}
                  {!bailLocked && cashThb < bailCost ? ' (เงินไม่พอ)' : ''}
                </div>
              </button>
              <button
                type="button"
                data-testid="btn-prison-lawyer"
                onClick={() => onBailOrBribe('lawyer')}
                className={`p-2.5 rounded-xl text-left cursor-pointer ${
                  cashThb < lawyerCost
                    ? 'bg-emerald-900/50 border border-emerald-400/30 hover:bg-emerald-800/60'
                    : 'bg-emerald-600/85 hover:bg-emerald-500'
                }`}
              >
                <div className="text-xs font-black">👔 จ้างทนายสู้คดี+ลบประวัติ</div>
                <div className="text-[11px] font-mono-num">
                  ฿{lawyerCost.toLocaleString('en-US')}
                  {cashThb < lawyerCost ? ' (เงินไม่พอ)' : ''}
                </div>
              </button>
              <button
                type="button"
                data-testid="btn-prison-bribe"
                onClick={() => onBailOrBribe('bribe')}
                className={`p-2.5 rounded-xl text-left cursor-pointer ${
                  cashThb < bribeCost
                    ? 'bg-amber-900/50 border border-amber-400/30 text-amber-100 hover:bg-amber-800/60'
                    : 'bg-amber-600/85 hover:bg-amber-500 text-slate-950'
                }`}
              >
                <div className="text-xs font-black">💵 ยัดสินบนผู้คุม (เสี่ยง!)</div>
                <div className="text-[11px] font-mono-num">
                  ฿{bribeCost.toLocaleString('en-US')}
                  {cashThb < bribeCost ? ' (เงินไม่พอ)' : ''}
                </div>
              </button>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">
                กิจวัตรประจำวันในเรือนจำ (ฟรี! กดเพื่อลดโทษทีละ 1 วัน):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button type="button" data-testid="btn-prison-work" onClick={() => onPrisonActivity('work')} className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer border border-white/10">
                  🧺 ซักรีด (+฿950)
                </button>
                <button type="button" data-testid="btn-prison-gym" onClick={() => onPrisonActivity('gym')} className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer border border-white/10">
                  🏋️ ยกเวท (+8 ฟิต)
                </button>
                <button type="button" data-testid="btn-prison-library" onClick={() => onPrisonActivity('library')} className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer border border-white/10">
                  📚 อ่านกฎหมาย (+6 ฉลาด)
                </button>
                <button type="button" data-testid="btn-prison-rest" onClick={() => onPrisonActivity('rest')} className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer border border-white/10">
                  🛏️ นอนพัก (-เครียด)
                </button>
              </div>
            </div>
          </>
        )}

        <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3 max-h-44 overflow-y-auto space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300">
              บันทึกคดีความ ({criminalRecord.offenses.length} คดี • ถูกจับรวม {criminalRecord.totalArrests} ครั้ง)
            </span>
            {!inPrison && hasRecord && (
              <button
                type="button"
                onClick={onExpunge}
                className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-black cursor-pointer shrink-0"
              >
                🧹 ล้างประวัติ (฿{(criminalRecord.offenses.filter((o) => !o.expunged).length * 65000).toLocaleString('en-US')})
              </button>
            )}
          </div>
          {criminalRecord.offenses.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">ไม่พบประวัติการกระทำความผิด</div>
          ) : (
            criminalRecord.offenses.map((o) => (
              <div key={o.id} className="flex items-center justify-between text-xs py-1 border-b border-white/5">
                <span className={o.expunged ? 'line-through text-slate-500' : 'text-rose-300'}>
                  Day {o.day}: {o.chargeTh} ({o.prisonDays} วัน)
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {o.expunged ? 'ล้างประวัติแล้ว' : 'ติดประวัติ'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
