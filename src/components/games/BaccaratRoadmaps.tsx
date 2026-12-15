import React, { useMemo } from 'react';
import {
  BaccaratHistoryEntry,
  buildBigRoadColumns,
  buildDerivedRoad,
  DerivedRoadMark,
  predictNextDerivedMarks,
} from '../../game/baccarat';

interface BaccaratRoadmapsProps {
  history: readonly BaccaratHistoryEntry[];
}

function renderDerivedGrid(marks: readonly DerivedRoadMark[], kind: 'hollow' | 'solid' | 'slash') {
  const recent = marks.slice(-30);
  const cols = 10;
  const rows = 3;
  return (
    <div className="grid grid-flow-col grid-rows-3 gap-0.5 bg-[#0A1015] p-1 rounded border border-[#D4AF37]/15">
      {Array.from({ length: cols * rows }, (_, idx) => {
        const mark = recent[idx];
        return (
          <div
            key={idx}
            className="w-3 h-3 flex items-center justify-center rounded-[2px] bg-[#111921]"
          >
            {mark && kind === 'hollow' && (
              <span
                className={`w-2.5 h-2.5 rounded-full border-[1.8px] ${
                  mark === 'red' ? 'border-[#EF4444]' : 'border-[#3B82F6]'
                }`}
              />
            )}
            {mark && kind === 'solid' && (
              <span
                className={`w-2 h-2 rounded-full ${
                  mark === 'red' ? 'bg-[#EF4444]' : 'bg-[#3B82F6]'
                }`}
              />
            )}
            {mark && kind === 'slash' && (
              <span
                className={`w-2.5 h-[2px] -rotate-45 block ${
                  mark === 'red' ? 'bg-[#EF4444]' : 'bg-[#3B82F6]'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export const BaccaratRoadmaps: React.FC<BaccaratRoadmapsProps> = ({ history }) => {
  const { bigRoadGrid, bigEye, smallRoad, cockroach, askBanker, askPlayer, counts } = useMemo(() => {
    const cols = buildBigRoadColumns(history);
    const bigEyeMarks = buildDerivedRoad(cols, 1);
    const smallMarks = buildDerivedRoad(cols, 2);
    const cockroachMarks = buildDerivedRoad(cols, 3);

    // Map logical Big Road columns onto a 6x14 display matrix with dragon-tail overflow
    const MAX_ROWS = 6;
    const MAX_COLS = 14;
    const recentCols = cols.slice(-MAX_COLS);
    const matrix: Array<Array<(typeof cols)[number][number] | null>> = Array.from(
      { length: MAX_ROWS },
      () => Array.from({ length: MAX_COLS }, () => null)
    );

    recentCols.forEach((col, cIdx) => {
      col.forEach((cell, rIdx) => {
        if (rIdx < MAX_ROWS) {
          matrix[rIdx][cIdx] = cell;
        } else {
          // Dragon tail turns right along bottom row
          const tailCol = cIdx + (rIdx - (MAX_ROWS - 1));
          if (tailCol < MAX_COLS && !matrix[MAX_ROWS - 1][tailCol]) {
            matrix[MAX_ROWS - 1][tailCol] = cell;
          }
        }
      });
    });

    let p = 0;
    let b = 0;
    let t = 0;
    for (const h of history) {
      if (h.winner === 'player') p++;
      else if (h.winner === 'banker') b++;
      else t++;
    }

    return {
      bigRoadGrid: matrix,
      bigEye: bigEyeMarks,
      smallRoad: smallMarks,
      cockroach: cockroachMarks,
      askBanker: predictNextDerivedMarks(history, 'banker'),
      askPlayer: predictNextDerivedMarks(history, 'player'),
      counts: { p, b, t },
    };
  }, [history]);

  const beadRecent = history.slice(-36);

  return (
    <div
      className="rounded-xl border border-[#D4AF37]/25 bg-[#0B1218]/90 p-2.5 flex flex-col lg:flex-row items-stretch gap-3 overflow-x-auto"
      aria-label="ตารางเค้าไพ่บาคาร่าแบบมาตรฐาน"
    >
      {/* 1. Bead Plate (เค้าไพ่ลูกปัด 6 แถว) */}
      <div className="flex flex-col gap-1 shrink-0">
        <div className="flex items-center justify-between text-[10px] text-[#C8BEAA]">
          <span>เค้าไพ่ลูกปัด (Bead Plate)</span>
          <span className="font-mono-num">
            <span className="text-[#60A5FA]">P:{counts.p}</span>{' '}
            <span className="text-[#F87171]">B:{counts.b}</span>{' '}
            <span className="text-[#34D399]">T:{counts.t}</span>
          </span>
        </div>
        <div className="grid grid-flow-col grid-rows-6 gap-1 bg-[#080D12] p-1.5 rounded-lg border border-[#D4AF37]/15">
          {Array.from({ length: 36 }, (_, idx) => {
            const item = beadRecent[idx];
            return (
              <div
                key={idx}
                className="relative w-5 h-5 rounded-full bg-[#111921] flex items-center justify-center"
              >
                {item && (
                  <>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center font-mono-num text-[9px] font-bold text-white ${
                        item.winner === 'player'
                          ? 'bg-[#2563EB]'
                          : item.winner === 'banker'
                          ? 'bg-[#DC2626]'
                          : 'bg-[#059669]'
                      }`}
                    >
                      {item.winner === 'player' ? 'P' : item.winner === 'banker' ? 'B' : 'T'}
                    </span>
                    {item.isBankerPair && (
                      <span className="absolute -top-0.5 -left-0.5 w-1.5 h-1.5 rounded-full bg-[#EF4444] border border-black" />
                    )}
                    {item.isPlayerPair && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#3B82F6] border border-black" />
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Big Road (เค้าไพ่ใหญ่) */}
      <div className="flex flex-col gap-1 shrink-0">
        <span className="text-[10px] text-[#C8BEAA]">เค้าไพ่ใหญ่ (Big Road)</span>
        <div className="grid grid-rows-6 gap-0.5 bg-[#080D12] p-1.5 rounded-lg border border-[#D4AF37]/15">
          {bigRoadGrid.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-14 gap-0.5">
              {row.map((cell, cIdx) => (
                <div
                  key={cIdx}
                  className="relative w-5 h-5 bg-[#111921] rounded-[2px] flex items-center justify-center"
                >
                  {cell && (
                    <>
                      <span
                        className={`w-4 h-4 rounded-full border-2 ${
                          cell.winner === 'player' ? 'border-[#3B82F6]' : 'border-[#EF4444]'
                        }`}
                      />
                      {cell.ties > 0 && (
                        <span
                          className="absolute w-4 h-[2px] bg-[#10B981] -rotate-45"
                          title={`เสมอ ${cell.ties} ครั้ง`}
                        />
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 3. Derived Roads (Big Eye / Small / Cockroach) + Ask Predictor */}
      <div className="flex flex-col justify-between gap-2 min-w-[205px] flex-1">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#C8BEAA] whitespace-nowrap">โปร่ง (Big Eye)</span>
            {renderDerivedGrid(bigEye, 'hollow')}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#C8BEAA] whitespace-nowrap">ทึบ (Small)</span>
            {renderDerivedGrid(smallRoad, 'solid')}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#C8BEAA] whitespace-nowrap">ไม้ขีด (Cockroach)</span>
            {renderDerivedGrid(cockroach, 'slash')}
          </div>
        </div>

        {/* Ask Banker / Ask Player Predictor */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D4AF37]/15 text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[#FCA5A5]">ถามทาง B</span>
            <span className={`w-2.5 h-2.5 rounded-full border-2 ${askBanker.bigEye === 'red' ? 'border-[#EF4444]' : askBanker.bigEye === 'blue' ? 'border-[#3B82F6]' : 'border-white/20'}`} />
            <span className={`w-2 h-2 rounded-full ${askBanker.small === 'red' ? 'bg-[#EF4444]' : askBanker.small === 'blue' ? 'bg-[#3B82F6]' : 'bg-white/20'}`} />
            <span className={`w-2.5 h-[2px] -rotate-45 ${askBanker.cockroach === 'red' ? 'bg-[#EF4444]' : askBanker.cockroach === 'blue' ? 'bg-[#3B82F6]' : 'bg-white/20'}`} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[#93C5FD]">ถามทาง P</span>
            <span className={`w-2.5 h-2.5 rounded-full border-2 ${askPlayer.bigEye === 'red' ? 'border-[#EF4444]' : askPlayer.bigEye === 'blue' ? 'border-[#3B82F6]' : 'border-white/20'}`} />
            <span className={`w-2 h-2 rounded-full ${askPlayer.small === 'red' ? 'bg-[#EF4444]' : askPlayer.small === 'blue' ? 'bg-[#3B82F6]' : 'bg-white/20'}`} />
            <span className={`w-2.5 h-[2px] -rotate-45 ${askPlayer.cockroach === 'red' ? 'bg-[#EF4444]' : askPlayer.cockroach === 'blue' ? 'bg-[#3B82F6]' : 'bg-white/20'}`} />
          </div>
        </div>
      </div>
    </div>
  );
};
