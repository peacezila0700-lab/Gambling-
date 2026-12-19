import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeBulkPsaSubmission,
  CS2_CASES,
  CS_RARITY_COLOR,
  executeTradeUpContract,
  openCsCase,
  openMultiCsCases,
  openMultiTcgPacks,
  sellAllCards,
  sellAllSkins,
  sellCommonRawCards,
  TCG_PACKS,
} from '../../sim/gachaEngine';
import { formatUsd } from '../../sim/storage';
import { CsRarity, CsSkinItem, LifeSimState, TcgCardItem } from '../../sim/types';
import { soundEngine } from '../../game/sound';

interface GachaTcgAppProps {
  state: LifeSimState;
  onUpdateState: (updater: (prev: LifeSimState) => LifeSimState) => void;
}

const CS_RARITY_LABEL: Record<CsRarity, string> = {
  blue: 'Mil-Spec (น้ำเงิน)',
  purple: 'Restricted (ม่วง)',
  pink: 'Classified (ชมพู)',
  red: 'Covert (แดง)',
  gold: '★ RARE SPECIAL (ทอง)',
};

export const GachaTcgApp: React.FC<GachaTcgAppProps> = ({ state, onUpdateState }) => {
  const [subTab, setSubTab] = useState<'cs2' | 'tcg'>('cs2');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(CS2_CASES[0].id);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [reelItems, setReelItems] = useState<CsSkinItem[]>([]);
  const [reelOffset, setReelOffset] = useState<number>(0);
  const [recentSkins, setRecentSkins] = useState<CsSkinItem[]>([]);
  const [recentCards, setRecentCards] = useState<TcgCardItem[]>([]);
  const [psaExpress, setPsaExpress] = useState<boolean>(false);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, []);

  const selectedCase = CS2_CASES.find((c) => c.id === selectedCaseId) ?? CS2_CASES[0];

  const handleOpenCaseSingle = () => {
    const cost = selectedCase.totalOpenCost;
    if (spinning || state.cash < cost) return;
    const winner = openCsCase(selectedCase.id);
    let purchased = false;
    onUpdateState((prev) => {
      if (prev.cash < cost) return prev;
      purchased = true;
      return {
        ...prev,
        cash: prev.cash - cost,
        stress: Math.min(100, prev.stress + 1),
        skins: [winner, ...prev.skins],
      };
    });
    if (!purchased) return;

    setSpinning(true);
    setStatusMsg(null);
    setReelOffset(0);
    soundEngine.playChip();

    const strip: CsSkinItem[] = Array.from({ length: 28 }, (_, i) =>
      i === 22 ? winner : openCsCase(selectedCase.id)
    );
    setReelItems(strip);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setReelOffset(-2680);
      });
    });

    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      spinTimerRef.current = null;
      setSpinning(false);
      setRecentSkins([winner]);
      soundEngine.playWin(winner.rarity === 'red' || winner.rarity === 'gold');
    }, 1050);
  };

  const handleOpenMultiCases = (count: number) => {
    const totalCost = selectedCase.totalOpenCost * count;
    if (spinning || state.cash < totalCost) return;
    const items = openMultiCsCases(selectedCase.id, count);
    let applied = false;
    onUpdateState((prev) => {
      if (prev.cash < totalCost) return prev;
      applied = true;
      return {
        ...prev,
        cash: prev.cash - totalCost,
        stress: Math.min(100, prev.stress + 1),
        skins: [...items, ...prev.skins],
      };
    });
    if (!applied) return;
    soundEngine.playChip();
    const totalVal = items.reduce((s, x) => s + x.marketValue, 0);
    const hasJackpot = items.some((x) => x.rarity === 'red' || x.rarity === 'gold');
    soundEngine.playWin(hasJackpot);
    setRecentSkins(items);
    setStatusMsg(
      `เปิดกล่อง ${selectedCase.nameTh} x${count} สำเร็จ! จ่าย ${formatUsd(totalCost)} · ได้สกินมูลค่ารวม ${formatUsd(totalVal)} (${formatUsd(totalVal - totalCost, true)})`
    );
  };

  const handleSellSkin = (skinId: string) => {
    let sold = false;
    onUpdateState((prev) => {
      const target = prev.skins.find((s) => s.id === skinId);
      if (!target) return prev;
      sold = true;
      return {
        ...prev,
        cash: prev.cash + target.marketValue,
        skins: prev.skins.filter((s) => s.id !== skinId),
      };
    });
    if (sold) soundEngine.playChip();
  };

  const handleSellAllBlues = () => {
    let soldCount = 0;
    let totalProceeds = 0;
    onUpdateState((prev) => {
      const blues = prev.skins.filter((s) => s.rarity === 'blue');
      if (blues.length === 0) return prev;
      soldCount = blues.length;
      totalProceeds = blues.reduce((acc, s) => acc + s.marketValue, 0);
      return {
        ...prev,
        cash: prev.cash + totalProceeds,
        skins: prev.skins.filter((s) => s.rarity !== 'blue'),
      };
    });
    if (soldCount === 0) return;
    soundEngine.playChip();
    setStatusMsg(`ขายสกินระดับน้ำเงินทั้งหมด ${soldCount} ชิ้น รับเงิน ${formatUsd(totalProceeds)}`);
  };

  const handleSellAllSkins = () => {
    if (state.skins.length === 0) return;
    soundEngine.playChip();
    const res = sellAllSkins(state.skins);
    onUpdateState((prev) => ({
      ...prev,
      cash: prev.cash + res.proceeds,
      skins: [],
    }));
    setStatusMsg(`ขายสกินทั้งหมด ${res.soldCount} ชิ้น รับเงิน ${formatUsd(res.proceeds)}`);
  };

  const handleSellAllCardsAction = () => {
    if (state.cards.length === 0) return;
    soundEngine.playChip();
    const res = sellAllCards(state.cards);
    onUpdateState((prev) => ({
      ...prev,
      cash: prev.cash + res.proceeds,
      cards: prev.cards.filter((c) => c.gradingStatus === 'pending'),
    }));
    setStatusMsg(`ขายการ์ดทั้งหมด ${res.soldCount} ใบ รับเงิน ${formatUsd(res.proceeds)}`);
  };

  const handleTradeUp = (rarity: 'blue' | 'purple' | 'pink' | 'red') => {
    const needed = rarity === 'red' ? 5 : 10;
    let forgedSkin: CsSkinItem | null = null;
    onUpdateState((prev) => {
      const matching = prev.skins.filter((s) => s.rarity === rarity);
      if (matching.length < needed) return prev;
      const sacrifice = matching.slice(0, needed);
      const forged = executeTradeUpContract(sacrifice);
      if (!forged) return prev;
      const sacrificeIds = new Set(sacrifice.map((s) => s.id));
      forgedSkin = forged;
      return {
        ...prev,
        skins: [forged, ...prev.skins.filter((s) => !sacrificeIds.has(s.id))],
      };
    });
    const forgedResult = forgedSkin as CsSkinItem | null;
    if (!forgedResult) return;
    soundEngine.playWin(forgedResult.rarity === 'red' || forgedResult.rarity === 'gold');
    setRecentSkins([forgedResult]);
    setStatusMsg(
      `หลอม Trade-Up สำเร็จ! ได้ ${forgedResult.weapon} | ${forgedResult.skinName} (${forgedResult.wear}, Float ${forgedResult.floatVal}) มูลค่า ${formatUsd(forgedResult.marketValue)}`
    );
  };

  const handleOpenMultiPacks = (packId: string, count: number) => {
    const def = TCG_PACKS.find((p) => p.id === packId);
    if (!def) return;
    const totalCost = def.cost * count;
    if (state.cash < totalCost) return;
    const cards = openMultiTcgPacks(packId, count);
    let applied = false;
    onUpdateState((prev) => {
      if (prev.cash < totalCost) return prev;
      applied = true;
      return {
        ...prev,
        cash: prev.cash - totalCost,
        stress: Math.min(100, prev.stress + 1),
        cards: [...cards, ...prev.cards],
      };
    });
    if (!applied) return;
    soundEngine.playChip();
    const totalVal = cards.reduce((s, c) => s + c.rawValue, 0);
    const hasHit = cards.some((c) => c.rarity === 'sir' || c.rarity === 'ir');
    soundEngine.playWin(hasHit);
    setRecentCards(cards);
    setStatusMsg(
      `ฉีกซอง ${def.nameTh} x${count} สำเร็จ! จ่าย ${formatUsd(totalCost)} · มูลค่าการ์ดดิบรวม ${formatUsd(totalVal)}`
    );
  };

  const handleBulkPsa = (mode: 'all' | 'rare_plus' | 'selected') => {
    const targetIds =
      mode === 'all'
        ? state.cards.filter((c) => c.gradingStatus === 'raw').map((c) => c.id)
        : mode === 'rare_plus'
        ? state.cards
            .filter(
              (c) =>
                c.gradingStatus === 'raw' &&
                (c.rarity === 'double_rare' || c.rarity === 'ir' || c.rarity === 'sir')
            )
            .map((c) => c.id)
        : selectedCardIds;

    if (targetIds.length === 0) return;
    const targetSet = new Set(targetIds);
    let result: ReturnType<typeof computeBulkPsaSubmission> = {
      submittedCount: 0,
      totalFee: 0,
      updatedCards: state.cards,
    };
    onUpdateState((prev) => {
      const next = computeBulkPsaSubmission(prev.cards, targetSet, prev.day, prev.cash, psaExpress);
      result = next;
      if (next.submittedCount === 0) return prev;
      return {
        ...prev,
        cash: prev.cash - next.totalFee,
        cards: next.updatedCards,
      };
    });
    if (result.submittedCount === 0) {
      setStatusMsg('เงินสดไม่พอค่าส่งเกรด PSA สำหรับการ์ดที่เลือก');
      return;
    }
    const skippedCount = Math.max(0, targetIds.length - result.submittedCount);

    soundEngine.playWin(true);
    setSelectedCardIds([]);
    setStatusMsg(
      `ส่งเกรด PSA แบบกลุ่มสำเร็จ ${result.submittedCount} ใบ (${psaExpress ? 'Express 1 วัน' : 'Standard 3 วัน'}) · ค่าบริการรวม ${formatUsd(result.totalFee)}${
        skippedCount > 0 ? ` · ข้าม ${skippedCount} ใบเพราะงบไม่พอ` : ''
      }`
    );
  };

  const handleSubmitSinglePsa = (cardId: string) => {
    const targetSet = new Set([cardId]);
    let result: ReturnType<typeof computeBulkPsaSubmission> = {
      submittedCount: 0,
      totalFee: 0,
      updatedCards: state.cards,
    };
    onUpdateState((prev) => {
      const next = computeBulkPsaSubmission(prev.cards, targetSet, prev.day, prev.cash, psaExpress);
      result = next;
      if (next.submittedCount === 0) return prev;
      return {
        ...prev,
        cash: prev.cash - next.totalFee,
        cards: next.updatedCards,
      };
    });
    if (result.submittedCount === 0) return;
    soundEngine.playChip();
    setSelectedCardIds((prev) => prev.filter((id) => id !== cardId));
    setStatusMsg(
      `ส่งประเมินเกรด PSA สำเร็จ (${psaExpress ? 'ด่วน 1 วัน' : 'ปกติ 3 วัน'} · ${formatUsd(result.totalFee)})`
    );
  };

  const handleSellCommons = () => {
    let res: ReturnType<typeof sellCommonRawCards> = {
      soldCount: 0,
      proceeds: 0,
      remainingCards: state.cards,
    };
    onUpdateState((prev) => {
      const next = sellCommonRawCards(prev.cards);
      res = next;
      if (next.soldCount === 0) return prev;
      return {
        ...prev,
        cash: prev.cash + next.proceeds,
        cards: next.remainingCards,
      };
    });
    if (res.soldCount === 0) return;
    soundEngine.playChip();
    setSelectedCardIds([]);
    setStatusMsg(`ขายการ์ด Common / Uncommon ทั้งหมด ${res.soldCount} ใบ รับเงิน ${formatUsd(res.proceeds)}`);
  };

  const handleSellCard = (cardId: string) => {
    let sold = false;
    onUpdateState((prev) => {
      const card = prev.cards.find((c) => c.id === cardId);
      if (!card || card.gradingStatus === 'pending') return prev;
      sold = true;
      const val = card.gradingStatus === 'graded' ? card.gradedValue : card.rawValue;
      return {
        ...prev,
        cash: prev.cash + val,
        cards: prev.cards.filter((c) => c.id !== cardId),
      };
    });
    if (!sold) return;
    soundEngine.playChip();
    setSelectedCardIds((prev) => prev.filter((id) => id !== cardId));
  };

  const toggleCardSelection = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const blueCount = state.skins.filter((s) => s.rarity === 'blue').length;
  const purpleCount = state.skins.filter((s) => s.rarity === 'purple').length;
  const pinkCount = state.skins.filter((s) => s.rarity === 'pink').length;
  const redCount = state.skins.filter((s) => s.rarity === 'red').length;

  const rawCards = useMemo(() => state.cards.filter((c) => c.gradingStatus === 'raw'), [state.cards]);
  const rareRawCards = useMemo(
    () =>
      rawCards.filter(
        (c) => c.rarity === 'double_rare' || c.rarity === 'ir' || c.rarity === 'sir'
      ),
    [rawCards]
  );
  const commonRawCount = useMemo(
    () => rawCards.filter((c) => c.rarity === 'common' || c.rarity === 'uncommon').length,
    [rawCards]
  );

  const previewAllPsa = useMemo(
    () =>
      computeBulkPsaSubmission(
        state.cards,
        new Set(rawCards.map((c) => c.id)),
        state.day,
        state.cash,
        psaExpress
      ),
    [state.cards, rawCards, state.day, state.cash, psaExpress]
  );

  const previewRarePsa = useMemo(
    () =>
      computeBulkPsaSubmission(
        state.cards,
        new Set(rareRawCards.map((c) => c.id)),
        state.day,
        state.cash,
        psaExpress
      ),
    [state.cards, rareRawCards, state.day, state.cash, psaExpress]
  );

  const previewSelectedPsa = useMemo(
    () =>
      computeBulkPsaSubmission(
        state.cards,
        new Set(selectedCardIds),
        state.day,
        state.cash,
        psaExpress
      ),
    [state.cards, selectedCardIds, state.day, state.cash, psaExpress]
  );

  return (
    <div className="flex flex-col gap-4 text-[#f5f0e6]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('cs2')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
              subTab === 'cs2'
                ? 'bg-[#d4af37] text-[#0b0f15]'
                : 'bg-[#151c27] text-[#cbd5e1] hover:bg-[#1e293b]'
            }`}
          >
            สุ่มกล่อง CS2 (x1 / x5 / x10)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tcg')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
              subTab === 'tcg'
                ? 'bg-[#d4af37] text-[#0b0f15]'
                : 'bg-[#151c27] text-[#cbd5e1] hover:bg-[#1e293b]'
            }`}
          >
            เปิดซอง TCG + ส่งเกรด PSA ยกชุด
          </button>
        </div>
        <div className="text-xs text-[#94a3b8] font-mono-num">
          เงินสด: <strong className="text-white">{formatUsd(state.cash)}</strong>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-[#152030] border border-[#d4af37]/40 rounded-lg px-3.5 py-2 text-xs text-[#f5f0e6]">
          {statusMsg}
        </div>
      )}

      {/* SUBTAB 1: CS2 WEAPON CASES (1x / 5x / 10x) */}
      {subTab === 'cs2' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CS2_CASES.map((c) => {
              const active = c.id === selectedCase.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCaseId(c.id)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#192332] border-[#d4af37]'
                      : 'bg-[#111722] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{c.nameTh}</span>
                    <span className="font-mono-num text-xs font-bold text-[#e6c767]">
                      ${c.totalOpenCost}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#94a3b8] mt-1.5 leading-relaxed">{c.subtitleTh}</p>
                </button>
              );
            })}
          </div>

          {/* Unboxing Stage */}
          <div className="bg-[#0c1118] border border-white/10 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <span className="text-[#94a3b8]">
                เรตจริง CS2: น้ำเงิน 79.92% · ม่วง 15.98% · ชมพู 3.20% · แดง 0.64% · ทอง 0.256%
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenCaseSingle}
                  disabled={spinning || state.cash < selectedCase.totalOpenCost}
                  className="px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-bold text-xs cursor-pointer font-mono-num"
                >
                  {spinning ? 'กำลังหมุน...' : `เปิด x1 (${formatUsd(selectedCase.totalOpenCost)})`}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMultiCases(5)}
                  disabled={spinning || state.cash < selectedCase.totalOpenCost * 5}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer font-mono-num"
                >
                  เปิด x5 ({formatUsd(selectedCase.totalOpenCost * 5)})
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMultiCases(10)}
                  disabled={spinning || state.cash < selectedCase.totalOpenCost * 10}
                  className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer font-mono-num"
                >
                  เปิด x10 ({formatUsd(selectedCase.totalOpenCost * 10)})
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMultiCases(50)}
                  disabled={spinning || state.cash < selectedCase.totalOpenCost * 50}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer font-mono-num"
                >
                  เปิด x50 ({formatUsd(selectedCase.totalOpenCost * 50)})
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMultiCases(100)}
                  disabled={spinning || state.cash < selectedCase.totalOpenCost * 100}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer font-mono-num"
                >
                  เปิด x100 ({formatUsd(selectedCase.totalOpenCost * 100)})
                </button>
              </div>
            </div>

            {/* Horizontal Roulette Track */}
            <div className="relative h-28 overflow-hidden rounded-lg bg-[#080b10] border border-white/10 flex items-center">
              <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 bg-[#d4af37] z-10" />
              {reelItems.length === 0 ? (
                <div className="w-full text-center text-xs text-[#64748b]">
                  กดปุ่ม "เปิด x1" เพื่อหมุนวงล้อ หรือ "เปิด x5 / x10" เพื่อสุ่มรวดเดียวแบบโปร!
                </div>
              ) : (
                <div
                  className={`flex items-center gap-2 px-4 ${
                    reelOffset !== 0 ? 'transition-transform duration-1000 ease-out' : ''
                  }`}
                  style={{ transform: `translateX(${reelOffset}px)` }}
                >
                  {reelItems.map((item, idx) => (
                    <div
                      key={`${item.id}_${idx}`}
                      className="w-32 h-22 shrink-0 rounded-lg bg-[#141c28] border border-white/10 p-2 flex flex-col justify-between"
                      style={{ borderBottomWidth: 3, borderBottomColor: item.accentHex }}
                    >
                      <div className="text-[10px] font-mono-num text-[#94a3b8] truncate">
                        {item.statTrak ? 'StatTrak™ ' : ''}
                        {item.weapon}
                      </div>
                      <div className="text-xs font-bold truncate" style={{ color: item.accentHex }}>
                        {item.skinName}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#cbd5e1]">
                        {item.wear} · {item.floatVal.toFixed(3)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {recentSkins.length > 0 && !spinning && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {recentSkins.map((sk) => (
                  <div
                    key={sk.id}
                    className="bg-[#131b26] border rounded-lg p-2.5 flex flex-col justify-between"
                    style={{ borderColor: `${sk.accentHex}88` }}
                  >
                    <div className="text-[10px] font-bold" style={{ color: CS_RARITY_COLOR[sk.rarity] }}>
                      {CS_RARITY_LABEL[sk.rarity]}
                    </div>
                    <div className="text-xs font-bold truncate mt-0.5">
                      {sk.statTrak ? 'ST™ ' : ''}
                      {sk.weapon} | {sk.skinName}
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono-num">
                      <span className="text-[#94a3b8]">{sk.wear}</span>
                      <span className="font-bold text-[#e6c767]">{formatUsd(sk.marketValue)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Inventory & Trade-Up Controls */}
          <div className="bg-[#111722] border border-white/10 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="text-sm font-bold">
                คลังสกินปืน ({state.skins.length} ชิ้น · มูลค่ารวม{' '}
                {formatUsd(state.skins.reduce((s, x) => s + x.marketValue, 0))})
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSellAllBlues}
                  disabled={blueCount === 0}
                  className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-semibold cursor-pointer"
                >
                  ขายน้ำเงินทั้งหมด ({blueCount})
                </button>
                <button
                  type="button"
                  onClick={handleSellAllSkins}
                  disabled={state.skins.length === 0}
                  className="px-2.5 py-1.5 rounded bg-rose-700/80 hover:bg-rose-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer"
                >
                  ขายสกินทั้งหมด ({state.skins.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleTradeUp('blue')}
                  disabled={blueCount < 10}
                  className="px-2.5 py-1.5 rounded bg-purple-700/80 hover:bg-purple-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer"
                >
                  Trade-Up น้ำเงิน→ม่วง ({blueCount}/10)
                </button>
                <button
                  type="button"
                  onClick={() => handleTradeUp('purple')}
                  disabled={purpleCount < 10}
                  className="px-2.5 py-1.5 rounded bg-pink-700/80 hover:bg-pink-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer"
                >
                  Trade-Up ม่วง→ชมพู ({purpleCount}/10)
                </button>
                <button
                  type="button"
                  onClick={() => handleTradeUp('pink')}
                  disabled={pinkCount < 10}
                  className="px-2.5 py-1.5 rounded bg-rose-700/80 hover:bg-rose-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer"
                >
                  Trade-Up ชมพู→แดง ({pinkCount}/10)
                </button>
                <button
                  type="button"
                  data-testid="gacha-tradeup-red-gold"
                  onClick={() => handleTradeUp('red')}
                  disabled={redCount < 5}
                  className="px-2.5 py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 disabled:opacity-35 text-xs font-bold text-[#0b0f15] cursor-pointer"
                >
                  Trade-Up แดง→ทอง ({redCount}/5)
                </button>
              </div>
            </div>

            {state.skins.length === 0 ? (
              <p className="text-xs text-[#94a3b8]">ยังไม่มีสกินในคลัง ลองเปิดกล่องด้านบน</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                {state.skins.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[#0b0f15] border border-white/10 rounded-lg p-2.5 flex items-center justify-between gap-2"
                    style={{ borderTopWidth: 2, borderTopColor: s.accentHex }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {s.statTrak ? 'ST™ ' : ''}
                        {s.weapon} | {s.skinName}
                      </div>
                      <div className="text-[11px] font-mono-num text-[#94a3b8]">
                        {s.wear} · Float {s.floatVal.toFixed(4)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-xs font-bold text-[#e6c767]">
                        {formatUsd(s.marketValue)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSellSkin(s.id)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                      >
                        ขาย
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: TCG BOOSTER PACKS (1x/5x/10x) + BULK PSA GRADING DESK */}
      {subTab === 'tcg' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {TCG_PACKS.map((p) => (
              <div
                key={p.id}
                className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex justify-between items-center">
                    <h4 className="font-bold text-sm">{p.nameTh}</h4>
                    <span className="font-mono-num text-sm font-bold text-[#e6c767]">
                      ${p.cost}/ซอง
                    </span>
                  </div>
                  <p className="text-xs text-[#94a3b8] mt-1.5 leading-relaxed">{p.subtitleTh}</p>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenMultiPacks(p.id, 1)}
                    disabled={state.cash < p.cost}
                    className="py-2 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-40 text-[#0b0f15] font-bold text-xs cursor-pointer"
                  >
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMultiPacks(p.id, 5)}
                    disabled={state.cash < p.cost * 5}
                    className="py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    5
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMultiPacks(p.id, 10)}
                    disabled={state.cash < p.cost * 10}
                    className="py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    10
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMultiPacks(p.id, 50)}
                    disabled={state.cash < p.cost * 50}
                    className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    50
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenMultiPacks(p.id, 100)}
                    disabled={state.cash < p.cost * 100}
                    className="py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    100
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Foil Multi-Pull Showcase */}
          {recentCards.length > 0 && (
            <div className="bg-[#0d141e] border border-[#d4af37]/30 rounded-xl p-3.5">
              <div className="text-xs font-bold text-[#e6c767] mb-2">
                ผลเปิดซองล่าสุด ({recentCards.length} ใบ)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {recentCards.map((c) => {
                  const isFoil =
                    c.rarity === 'sir' ||
                    c.rarity === 'ir' ||
                    c.rarity === 'double_rare' ||
                    c.rarity === 'holo';
                  return (
                    <div
                      key={c.id}
                      className={`rounded-lg p-2.5 border ${
                        isFoil
                          ? 'bg-gradient-to-br from-[#1b2436] via-[#261c3d] to-[#192836]'
                          : 'bg-[#111722]'
                      }`}
                      style={{ borderColor: c.accentHex }}
                    >
                      <div className="text-[10px] font-bold uppercase" style={{ color: c.accentHex }}>
                        {isFoil ? '✦ ' : ''}
                        {c.rarity.replace('_', ' ')}
                      </div>
                      <div className="text-xs font-bold truncate mt-0.5">{c.cardName}</div>
                      <div className="text-[11px] font-mono-num text-[#e6c767] mt-1">
                        Raw {formatUsd(c.rawValue)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bulk PSA Grading Control Center */}
          <div className="bg-[#111722] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold">
                  แฟ้มการ์ดสะสม & ส่งเกรด PSA ยกชุด ({state.cards.length} ใบ · รอส่ง Raw {rawCards.length} ใบ)
                </h4>
                <p className="text-[11px] text-[#94a3b8]">
                  เลือกส่งเกรดทีเดียวทั้งหมด เฉพาะการ์ดหายาก หรือติ๊กเลือกเฉพาะใบที่ต้องการได้เลย!
                </p>
              </div>
              {/* Standard vs Express Toggle */}
              <div className="flex items-center gap-1 bg-[#0b0f15] p-1 rounded-lg border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setPsaExpress(false)}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    !psaExpress ? 'bg-[#d4af37] text-[#0b0f15]' : 'text-[#94a3b8]'
                  }`}
                >
                  Standard (3 วัน)
                </button>
                <button
                  type="button"
                  onClick={() => setPsaExpress(true)}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    psaExpress ? 'bg-amber-500 text-[#0b0f15]' : 'text-[#94a3b8]'
                  }`}
                >
                  Express ด่วน (1 วัน · 2x)
                </button>
              </div>
            </div>

            {/* Bulk Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2 bg-[#0b0f15] border border-white/10 rounded-lg p-2.5">
              <button
                type="button"
                onClick={() => handleBulkPsa('all')}
                disabled={previewAllPsa.submittedCount === 0}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-35 text-xs font-bold text-white cursor-pointer font-mono-num"
              >
                ส่ง PSA ทั้งหมด ({previewAllPsa.submittedCount} ใบ · {formatUsd(previewAllPsa.totalFee)})
              </button>
              <button
                type="button"
                onClick={() => handleBulkPsa('rare_plus')}
                disabled={previewRarePsa.submittedCount === 0}
                className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-35 text-xs font-bold text-white cursor-pointer font-mono-num"
              >
                ส่งเฉพาะ Rare/IR/SIR ({previewRarePsa.submittedCount} ใบ · {formatUsd(previewRarePsa.totalFee)})
              </button>
              <button
                type="button"
                onClick={() => handleBulkPsa('selected')}
                disabled={previewSelectedPsa.submittedCount === 0}
                className="px-3 py-1.5 rounded-lg bg-[#d4af37] hover:bg-[#e5c252] disabled:opacity-35 text-xs font-bold text-[#0b0f15] cursor-pointer font-mono-num"
              >
                ส่งที่ติ๊กเลือก ({selectedCardIds.length} ใบ · {formatUsd(previewSelectedPsa.totalFee)})
              </button>
              <button
                type="button"
                onClick={handleSellCommons}
                disabled={commonRawCount === 0}
                className="px-3 py-1.5 rounded-lg bg-rose-700/80 hover:bg-rose-600 disabled:opacity-35 text-xs font-semibold text-white cursor-pointer ml-auto"
              >
                ขาย Common/Uncommon ทั้งหมด ({commonRawCount})
              </button>
              <button
                type="button"
                onClick={handleSellAllCardsAction}
                disabled={state.cards.length === 0}
                className="px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-35 text-xs font-bold text-white cursor-pointer"
              >
                ขายการ์ดทั้งหมด ({state.cards.length})
              </button>
            </div>

            {state.cards.length === 0 ? (
              <p className="text-xs text-[#94a3b8]">
                ยังไม่มีการ์ดในแฟ้ม — ลองฉีกซอง 5 ซอง หรือ 10 ซองด้านบนแล้วกด "ส่ง PSA ทั้งหมด" ในคลิกเดียว!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                {state.cards.map((c) => {
                  const pack = TCG_PACKS.find((p) => p.id === c.packId) ?? TCG_PACKS[0];
                  const fee = psaExpress ? pack.gradingFee * 2 : pack.gradingFee;
                  const val = c.gradingStatus === 'graded' ? c.gradedValue : c.rawValue;
                  const checked = selectedCardIds.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      className={`bg-[#0b0f15] border rounded-lg p-3 flex items-center justify-between gap-2 ${
                        checked ? 'border-[#d4af37]' : 'border-white/10'
                      }`}
                      style={{ borderTopWidth: 2, borderTopColor: c.accentHex }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {c.gradingStatus === 'raw' && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCardSelection(c.id)}
                            aria-label={`เลือกการ์ด ${c.cardName}`}
                            className="w-4 h-4 accent-[#d4af37] cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{c.cardName}</div>
                          <div className="text-[11px] text-[#94a3b8] font-mono-num mt-0.5">
                            {c.gradingStatus === 'graded' ? (
                              <span className={c.grade === 10 ? 'text-[#fbbf24] font-bold' : 'text-sky-300'}>
                                PSA {c.grade} Slab · {formatUsd(val)}
                              </span>
                            ) : c.gradingStatus === 'pending' ? (
                              <span className="text-amber-400">
                                กำลังเกรด PSA (รับผลวันที่ {c.readyDay})
                              </span>
                            ) : (
                              <span>
                                Raw ({c.rarity.replace('_', ' ')}) · {formatUsd(val)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {c.gradingStatus === 'raw' && (
                          <button
                            type="button"
                            onClick={() => handleSubmitSinglePsa(c.id)}
                            disabled={state.cash < fee}
                            className="px-2.5 py-1.5 rounded bg-sky-700/80 hover:bg-sky-600 disabled:opacity-35 text-[11px] font-bold text-white cursor-pointer"
                          >
                            ส่ง PSA (${fee})
                          </button>
                        )}
                        {c.gradingStatus !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleSellCard(c.id)}
                            className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                          >
                            ขาย {formatUsd(val)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
