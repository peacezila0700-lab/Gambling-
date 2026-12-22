import React, { useMemo, useState } from 'react';
import {
  createDealNegotiationSession,
  DealKind,
  DealNegotiationSession,
  getMinOtcBlockShares,
  getOwnershipProfile,
  getUnlockedOwnedShares,
  NegotiationTactic,
  OTC_ADVISORY_FEE_RATE,
  OTC_BASE_LOCKUP_DAYS,
  OTC_DEAL_COOLDOWN_DAYS,
  OTC_EXTENDED_LOCKUP_DAYS,
  settleAcceptedOtcDeal,
  submitDealOffer,
} from '../../sim/corporateEmpireEngine';
import { formatCompactShares } from '../../sim/marketEngine';
import { formatCompactUsd } from '../../sim/marketRealism';
import { StockAsset } from '../../sim/types';
import { USD_TO_THB } from '../../systems/phase4Finance';

interface BoardroomDealModalProps {
  stock: StockAsset;
  playerCashUsd: number;
  currentDay?: number;
  initialDealKind?: DealKind;
  onClose: () => void;
  onDealSettled: (updatedStock: StockAsset, cashDeltaUsd: number, summaryTh: string) => void;
}

const DEAL_KIND_META: Record<DealKind, { labelTh: string; descTh: string }> = {
  otc_discount_buy: {
    labelTh: 'Private Placement (OTC)',
    descTh: `ส่วนลดสถาบันสูงสุด 6% · ติดสัญญา Lock-up ${OTC_BASE_LOCKUP_DAYS}-${OTC_EXTENDED_LOCKUP_DAYS} วัน + ค่าที่ปรึกษา 0.5%`,
  },
  takeover_close: {
    labelTh: 'ปิดยอดเทกโอเวอร์ (51% / 100%)',
    descTh: 'เจรจารวบหุ้นยึดอำนาจบริหาร (จ่าย Control Premium +4% ถึง +16% เหนือตลาด)',
  },
  block_exit_sell: {
    labelTh: 'ดีลขายบิ๊กล็อตให้กองทุน',
    descTh: 'ขายล็อตใหญ่นอกกระดานไม่ทุบตลาด (ส่วนลดสภาพคล่อง -2% ถึง -10%)',
  },
};

function defaultOfferMultiplier(kind: DealKind): number {
  if (kind === 'otc_discount_buy') return 0.96;
  if (kind === 'takeover_close') return 1.09;
  return 0.95;
}

const TACTIC_OPTIONS: Array<{ id: NegotiationTactic; labelTh: string; hintTh: string }> = [
  { id: 'all_cash_fast', labelTh: 'ปิดจบเงินสดวันนี้', hintTh: 'โอนไว ลดแรงต้าน' },
  { id: 'strategic_synergy', labelTh: 'ชูแผน Synergy ระยะยาว', hintTh: 'เพิ่มความไว้ใจสูง' },
  { id: 'liquidity_pressure', labelTh: 'กดดันสภาพคล่อง', hintTh: 'ต่อรองลึก เสี่ยงเสียอารมณ์' },
  { id: 'final_ultimatum', labelTh: 'ยื่นคำขาดสุดท้าย', hintTh: 'รับทันทีหรือล่มโต๊ะ' },
];

export const BoardroomDealModal: React.FC<BoardroomDealModalProps> = ({
  stock,
  playerCashUsd,
  currentDay = 1,
  initialDealKind = 'otc_discount_buy',
  onClose,
  onDealSettled,
}) => {
  const ownership = useMemo(() => getOwnershipProfile(stock), [stock]);
  const minBlock = useMemo(() => getMinOtcBlockShares(stock), [stock]);
  const unlockedOwned = useMemo(
    () => getUnlockedOwnedShares(stock, currentDay),
    [stock, currentDay]
  );
  const otcCooldownLeft =
    stock.lastOtcDealDay !== undefined
      ? Math.max(0, OTC_DEAL_COOLDOWN_DAYS - (currentDay - stock.lastOtcDealDay))
      : 0;

  const [dealKind, setDealKind] = useState<DealKind>(initialDealKind);
  const [customShares, setCustomShares] = useState<number>(() => {
    const s = createDealNegotiationSession(stock, initialDealKind);
    return s.targetShares;
  });
  const [session, setSession] = useState<DealNegotiationSession>(() =>
    createDealNegotiationSession(stock, initialDealKind)
  );
  const [offerPriceStr, setOfferPriceStr] = useState<string>(() =>
    (stock.price * defaultOfferMultiplier(initialDealKind)).toFixed(2)
  );
  const [tactic, setTactic] = useState<NegotiationTactic>('all_cash_fast');
  const [allCashUpfront, setAllCashUpfront] = useState<boolean>(true);
  const [keepChairmanSeat, setKeepChairmanSeat] = useState<boolean>(false);
  const [lockup30Days, setLockup30Days] = useState<boolean>(true);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [errorTh, setErrorTh] = useState<string | null>(null);

  const maxAllowedShares =
    dealKind === 'block_exit_sell'
      ? Math.max(1, Math.floor(unlockedOwned))
      : Math.max(1, Math.floor(ownership.publicFloat));

  const restartWithKind = (nextKind: DealKind, overrideQty?: number) => {
    setDealKind(nextKind);
    const nextSession = createDealNegotiationSession(stock, nextKind, overrideQty);
    setCustomShares(nextSession.targetShares);
    setSession(nextSession);
    setOfferPriceStr((stock.price * defaultOfferMultiplier(nextKind)).toFixed(2));
    setErrorTh(null);
  };

  const parsedOffer = Math.max(0.01, Number(offerPriceStr) || stock.price);
  const discountVsMktPct = ((parsedOffer - stock.price) / Math.max(0.01, stock.price)) * 100;
  const dealGrossUsd = Math.round(parsedOffer * session.targetShares);
  const dealFeeUsd = Math.round(dealGrossUsd * OTC_ADVISORY_FEE_RATE);
  const isBuying = dealKind !== 'block_exit_sell';
  const dealTotalUsd = isBuying ? dealGrossUsd + dealFeeUsd : Math.max(0, dealGrossUsd - dealFeeUsd);
  const dealTotalThb = Math.round(dealTotalUsd * USD_TO_THB);

  const handleSubmitOffer = () => {
    setErrorTh(null);
    const next = submitDealOffer(session, {
      offerPriceUsd: parsedOffer,
      tactic,
      sweeteners: {
        allCashUpfront,
        keepChairmanSeat,
        lockup30Days,
      },
    });
    setSession(next);
  };

  const handleAcceptCounterpartyPrice = () => {
    setErrorTh(null);
    const next = submitDealOffer(session, {
      offerPriceUsd: session.counterpartyPriceUsd,
      tactic: 'all_cash_fast',
      sweeteners: {
        allCashUpfront: true,
        keepChairmanSeat,
        lockup30Days,
      },
    });
    setSession(next);
  };

  const handleSignAndSettle = () => {
    const res = settleAcceptedOtcDeal(stock, session, playerCashUsd, Math.random, currentDay);
    if (!res.ok) {
      setErrorTh(res.reasonTh ?? 'ไม่สามารถปิดดีลได้');
      return;
    }
    onDealSettled(res.updatedStock, res.cashDeltaUsd, res.summaryTh);
    onClose();
  };

  const patienceColor =
    session.patience >= 55 ? 'bg-emerald-500' : session.patience >= 28 ? 'bg-amber-500' : 'bg-rose-500';

  return (
    <div
      data-testid="boardroom-deal-modal"
      className="fixed inset-0 z-[75] bg-black/82 flex items-center justify-center p-2 sm:p-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-[1120px] max-h-[92vh] bg-[#0b1019] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Clean 3-zone top bar */}
        <header className="shrink-0 flex items-center justify-between gap-4 px-5 py-3.5 bg-[#0f1624] border-b border-white/10">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              ห้องประชุมเจรจาดีล M&amp;A / OTC — {stock.symbol} ({stock.nameTh})
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              ราคาตลาด ${stock.price.toFixed(2)} (฿{Math.round(stock.price * USD_TO_THB).toLocaleString('th-TH')}) ·
              ถือครอง {ownership.ownedPct.toFixed(2)}% · เงินสดพร้อมปิดดีล ${Math.round(playerCashUsd).toLocaleString('en-US')}
            </p>
          </div>
          <button
            type="button"
            data-testid="boardroom-close-btn"
            onClick={onClose}
            aria-label="ปิดห้องประชุมเจรจาดีล"
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            ออกจากห้องประชุม
          </button>
        </header>

        {/* Body: 2-Column Executive Layout */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* Left Column: Realistic Executive Portrait + Psychological State */}
          <aside className="lg:col-span-4 p-5 bg-[#0d1320] flex flex-col gap-4">
            <div className="relative aspect-square w-full max-w-[280px] mx-auto rounded-lg overflow-hidden border border-white/15 bg-slate-900">
              {!imgFailed ? (
                <img
                  src={session.counterparty.portraitUrl}
                  alt={session.counterparty.nameTh}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-800 to-slate-950">
                  <span className="text-lg font-bold text-white">{session.counterparty.nameTh}</span>
                  <span className="text-xs text-slate-400 mt-1">{session.counterparty.firmTh}</span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3.5">
                <div className="text-sm font-bold text-white leading-tight">{session.counterparty.nameTh}</div>
                <div className="text-xs text-slate-300 mt-0.5">{session.counterparty.roleTh}</div>
                <div className="text-[11px] text-amber-300 mt-0.5">{session.counterparty.firmTh}</div>
              </div>
            </div>

            <div className="text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
              <div className="text-slate-400 font-semibold mb-1">บุคลิกคู่เจรจา</div>
              <p>{session.counterparty.personalityTh}</p>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-3 font-mono tabular-nums">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">ความอดทนในการเจรจา (Patience)</span>
                  <span className="text-white font-semibold">{session.patience}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className={`h-full transition-all ${patienceColor}`} style={{ width: `${session.patience}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">ความเชื่อมั่นต่อคุณ (Trust)</span>
                  <span className="text-sky-300 font-semibold">{session.trust}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-sky-500 transition-all" style={{ width: `${session.trust}%` }} />
                </div>
              </div>
              <div className="flex justify-between text-xs pt-1 text-slate-400">
                <span>รอบการเจรจา</span>
                <span className="text-white font-semibold">
                  รอบที่ {Math.min(session.round, session.maxRounds)} / {session.maxRounds}
                </span>
              </div>
            </div>
          </aside>

          {/* Right Column: Term Sheet + Live Negotiation Dialogue + Offer Controls */}
          <div className="lg:col-span-8 p-5 flex flex-col gap-4">
            {/* Deal Mode Switcher */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['otc_discount_buy', 'takeover_close', 'block_exit_sell'] as DealKind[]).map((k) => {
                const disabled =
                  (k === 'block_exit_sell' && unlockedOwned < 1) ||
                  (k !== 'block_exit_sell' && ownership.publicFloat < 1);
                return (
                  <button
                    key={k}
                    type="button"
                    data-testid={`deal-kind-${k}`}
                    disabled={disabled}
                    onClick={() => restartWithKind(k)}
                    className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      dealKind === k
                        ? 'bg-slate-800 border-amber-400 text-white'
                        : 'bg-[#0f1624] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold whitespace-nowrap truncate">{DEAL_KIND_META[k].labelTh}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{DEAL_KIND_META[k].descTh}</div>
                  </button>
                );
              })}
            </div>

            {/* Institutional Compliance & Lock-up Notice */}
            <div
              data-testid="boardroom-rules-banner"
              className="px-3 py-2 rounded-lg bg-[#0f172a] border border-sky-500/25 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                {dealKind === 'otc_discount_buy'
                  ? `กฎ Private Placement: ขั้นต่ำ $${minBlock.minNotionalUsd.toLocaleString('en-US')} (${minBlock.minShares.toLocaleString('en-US')} หุ้น) · ติด Lock-up ${lockup30Days ? OTC_EXTENDED_LOCKUP_DAYS : OTC_BASE_LOCKUP_DAYS} วัน ห้ามขายก่อนครบกำหนด · ค่าที่ปรึกษา 0.5%`
                  : dealKind === 'takeover_close'
                  ? 'กฎ M&A Takeover: ต้องจ่าย Control Premium +4% ถึง +16% เหนือราคาตลาด · ค่าที่ปรึกษา 0.5%'
                  : `กฎ Block Exit: กองทุนรับซื้อที่ส่วนลดสภาพคล่อง -2% ถึง -10% · ขายได้เฉพาะหุ้นที่ปลดล็อก (${formatCompactShares(unlockedOwned)} หุ้น) · ค่าที่ปรึกษา 0.5%`}
              </span>
              {otcCooldownLeft > 0 && (
                <span className="text-amber-300 font-semibold whitespace-nowrap">
                  คูลดาวน์ OTC เหลือ {otcCooldownLeft} วัน
                </span>
              )}
            </div>

            {/* Block Size Term Sheet Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 border-y border-white/10 text-xs font-mono tabular-nums">
              <div>
                <label htmlFor="otc-share-qty" className="block text-slate-400 mb-1">
                  จำนวนหุ้นในสัญญา (สูงสุด {formatCompactShares(maxAllowedShares)} หุ้น)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="otc-share-qty"
                    type="number"
                    min={1}
                    max={maxAllowedShares}
                    value={customShares}
                    disabled={session.round > 1 || session.status !== 'open'}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(maxAllowedShares, Math.floor(Number(e.target.value) || 1)));
                      setCustomShares(v);
                      const nextS = createDealNegotiationSession(stock, dealKind, v);
                      setSession(nextS);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md bg-slate-900 border border-white/15 text-white font-semibold"
                  />
                </div>
                {session.round === 1 && session.status === 'open' && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[
                      {
                        label: 'พอดีเงินสด',
                        qty: isBuying
                          ? Math.max(1, Math.min(maxAllowedShares, Math.floor(playerCashUsd / Math.max(0.01, stock.price * 0.9))))
                          : maxAllowedShares,
                      },
                      { label: '5%', qty: Math.max(1, Math.min(maxAllowedShares, Math.round(ownership.totalShares * 0.05))) },
                      { label: '10%', qty: Math.max(1, Math.min(maxAllowedShares, Math.round(ownership.totalShares * 0.1))) },
                      ...(isBuying && ownership.sharesTo51 > 0
                        ? [{ label: 'ปิด 51%', qty: Math.min(maxAllowedShares, ownership.sharesTo51) }]
                        : []),
                      ...(isBuying && ownership.sharesTo100 > 0
                        ? [{ label: 'รวบ 100%', qty: Math.min(maxAllowedShares, ownership.sharesTo100) }]
                        : []),
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setCustomShares(preset.qty);
                          setSession(createDealNegotiationSession(stock, dealKind, preset.qty));
                        }}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="text-slate-400 mb-1">ราคาบนโต๊ะจากคู่เจรจา</div>
                <div className="text-base font-bold text-amber-300">
                  ${session.counterpartyPriceUsd.toFixed(2)} / หุ้น
                </div>
                <div className="text-[11px] text-slate-400">
                  {(((session.counterpartyPriceUsd - stock.price) / Math.max(0.01, stock.price)) * 100).toFixed(1)}% เทียบตลาด
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1">มูลค่าสุทธิรวมค่าที่ปรึกษา (0.5%)</div>
                <div className="text-base font-bold text-emerald-400" title={`$${dealTotalUsd.toLocaleString('en-US')}`}>
                  {formatCompactUsd(dealTotalUsd)}
                </div>
                <div className="text-[11px] text-slate-400">
                  ≈ ฿{dealTotalThb >= 1_000_000_000 ? `${(dealTotalThb / 1_000_000_000).toFixed(2)}B` : dealTotalThb >= 1_000_000 ? `${(dealTotalThb / 1_000_000).toFixed(2)}M` : dealTotalThb.toLocaleString('th-TH')}
                </div>
              </div>
            </div>

            {/* Live Executive Dialogue Log */}
            <div
              data-testid="boardroom-dialogue-log"
              className="flex-1 min-h-[160px] max-h-[230px] overflow-y-auto space-y-2.5 pr-1"
            >
              {session.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border text-xs leading-relaxed ${
                    m.sender === 'player'
                      ? 'bg-slate-800/70 border-sky-400/25 ml-8'
                      : 'bg-[#101829] border-white/10 mr-8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-200">
                      {m.sender === 'player' ? 'คุณ (ผู้ยื่นข้อเสนอ)' : session.counterparty.nameTh}
                    </span>
                    {m.offerSummaryTh && (
                      <span className="font-mono tabular-nums text-amber-300">{m.offerSummaryTh}</span>
                    )}
                  </div>
                  <p className="text-slate-100">{m.textTh}</p>
                </div>
              ))}
            </div>

            {errorTh && (
              <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 font-semibold">
                {errorTh}
              </div>
            )}

            {/* Action Area depending on negotiation status */}
            {session.status === 'open' && (
              <div className="space-y-3 border-t border-white/10 pt-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <label htmlFor="otc-offer-price" className="block text-xs text-slate-400 mb-1">
                      ราคาที่ต้องการยื่นเสนอ (USD / หุ้น) ·{' '}
                      <span className={discountVsMktPct <= 0 ? 'text-emerald-400' : 'text-amber-300'}>
                        {discountVsMktPct >= 0 ? '+' : ''}
                        {discountVsMktPct.toFixed(1)}% เทียบตลาด
                      </span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="otc-offer-price"
                        data-testid="boardroom-offer-input"
                        type="number"
                        step="0.05"
                        min={0.01}
                        value={offerPriceStr}
                        onChange={(e) => setOfferPriceStr(e.target.value)}
                        className="w-32 px-3 py-2 rounded-lg bg-slate-900 border border-white/20 text-sm font-mono tabular-nums font-bold text-white"
                      />
                      {(dealKind === 'otc_discount_buy'
                        ? [
                            { label: '-5%', mult: 0.95 },
                            { label: '-3%', mult: 0.97 },
                            { label: '-1%', mult: 0.99 },
                          ]
                        : dealKind === 'takeover_close'
                        ? [
                            { label: '+6%', mult: 1.06 },
                            { label: '+9%', mult: 1.09 },
                            { label: '+12%', mult: 1.12 },
                          ]
                        : [
                            { label: '-7%', mult: 0.93 },
                            { label: '-4%', mult: 0.96 },
                            { label: '-2.5%', mult: 0.975 },
                          ]
                      ).map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setOfferPriceStr((stock.price * p.mult).toFixed(2))}
                          className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono tabular-nums font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sweeteners */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allCashUpfront}
                        onChange={(e) => setAllCashUpfront(e.target.checked)}
                      />
                      <span>เงินสดเต็มจำนวนทันที</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepChairmanSeat}
                        onChange={(e) => setKeepChairmanSeat(e.target.checked)}
                      />
                      <span>คงเก้าอี้ประธานเดิม</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lockup30Days}
                        onChange={(e) => setLockup30Days(e.target.checked)}
                      />
                      <span>Lock-up 30 วัน</span>
                    </label>
                  </div>
                </div>

                {/* Tactical Pitch Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TACTIC_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTactic(t.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        tactic === t.id
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-[#0f1624] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{t.labelTh}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t.hintTh}</div>
                    </button>
                  ))}
                </div>

                {/* Primary & Secondary Submit Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="boardroom-accept-counter-btn"
                    onClick={handleAcceptCounterpartyPrice}
                    className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    ตกลงตามราคาอีกฝ่าย (${session.counterpartyPriceUsd.toFixed(2)})
                  </button>
                  <button
                    type="button"
                    data-testid="boardroom-submit-offer-btn"
                    onClick={handleSubmitOffer}
                    className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    ยื่นข้อเสนอเจรจา (${parsedOffer.toFixed(2)} / หุ้น)
                  </button>
                </div>
              </div>
            )}

            {session.status === 'accepted' && (
              <div className="p-4 rounded-lg bg-emerald-950/50 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-bold text-emerald-300 text-sm">คู่เจรจาอนุมัติข้อเสนอแล้ว! พร้อมเซ็นสัญญาโอนหุ้น</div>
                  <div className="text-slate-300 font-mono tabular-nums mt-0.5">
                    {session.targetShares.toLocaleString('en-US')} หุ้น × ${session.finalAgreedPriceUsd?.toFixed(2)} = $
                    {Math.round((session.finalAgreedPriceUsd ?? 0) * session.targetShares).toLocaleString('en-US')} (฿
                    {Math.round((session.finalAgreedPriceUsd ?? 0) * session.targetShares * USD_TO_THB).toLocaleString('th-TH')})
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="boardroom-sign-settle-btn"
                  onClick={handleSignAndSettle}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  เซ็นสัญญาโอนหุ้น &amp; ปิดดีล
                </button>
              </div>
            )}

            {session.status === 'walked_away' && (
              <div className="p-4 rounded-lg bg-rose-950/50 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-rose-200">
                  คู่เจรจาเดินออกจากห้องประชุมแล้ว คุณสามารถนัดหมายเปิดโต๊ะเจรจาใหม่พร้อมเงื่อนไขที่สมเหตุสมผลขึ้นได้
                </div>
                <button
                  type="button"
                  onClick={() => restartWithKind(dealKind)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  นัดเปิดโต๊ะเจรจาใหม่
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
