import React, { useMemo, useState } from 'react';
import {
  buyPlayerFromMarket,
  computeWeeklyWageBill,
  ensureDeepFootballState,
  FORMATION_META,
  NAMING_RIGHTS_DEALS,
  promoteYouthPlayer,
  renewPlayerContract,
  sellSquadPlayer,
  setClubTactics,
  setClubTicketPrice,
  SHIRT_SPONSORS,
  signSponsorDeal,
  simulateDeepMatchday,
  TACTIC_META,
  upgradeClubFacility,
  upgradeClubStaff,
} from '../../sim/footballClubEngine';
import type {
  FootballFacilitiesState,
  FootballFormation,
  FootballTacticStyle,
  StockAsset,
} from '../../sim/types';

type ClubTab = 'overview' | 'squad' | 'tactics' | 'finances' | 'league';

interface FootballClubPanelProps {
  stock: StockAsset;
  playerCashUsd: number;
  ownedPct: number;
  currentDay: number;
  onUpdateStockAndCash: (updatedStock: StockAsset, cashDeltaUsd: number, summaryTh: string) => void;
  onNotify: (msg: string) => void;
}

const POS_COLOR: Record<string, string> = {
  GK: 'text-amber-300 bg-amber-950/50 border-amber-500/30',
  DEF: 'text-sky-300 bg-sky-950/50 border-sky-500/30',
  MID: 'text-emerald-300 bg-emerald-950/50 border-emerald-500/30',
  FWD: 'text-rose-300 bg-rose-950/50 border-rose-500/30',
};

export const FootballClubPanel: React.FC<FootballClubPanelProps> = ({
  stock,
  playerCashUsd,
  ownedPct,
  currentDay,
  onUpdateStockAndCash,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<ClubTab>('overview');
  const [squadFilter, setSquadFilter] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD'>('ALL');
  const [lastMatchEvents, setLastMatchEvents] = useState<string[]>([]);

  const club = useMemo(() => ensureDeepFootballState(stock), [stock]);
  const weeklyWages = useMemo(() => computeWeeklyWageBill(club), [club]);
  const squad = club.squad ?? [];
  const filteredSquad = useMemo(
    () =>
      squad
        .filter((p) => (squadFilter === 'ALL' ? true : p.position === squadFilter))
        .sort((a, b) => b.ovr - a.ovr),
    [squad, squadFilter]
  );

  const handlePlayMatch = () => {
    const res = simulateDeepMatchday(stock, currentDay);
    const ownerCut = Math.round(res.netCashDeltaUsd * (ownedPct / 100) * 0.28);
    setLastMatchEvents(res.entry.eventsTh);
    onUpdateStockAndCash(res.updatedStock, ownerCut, res.summaryTh);
    onNotify(
      `${res.summaryTh}${ownerCut >= 0 ? ` · ปันส่วนเจ้าของ +$${ownerCut.toLocaleString('en-US')}` : ` · สนับสนุนทีม ${ownerCut.toLocaleString('en-US')}`}`
    );
  };

  const handleBuyPlayer = (playerId: string, feeUsd: number) => {
    if (playerCashUsd < feeUsd) {
      onNotify(`เงินสดไม่พอซื้อนักเตะ (ต้องการ $${feeUsd.toLocaleString('en-US')})`);
      return;
    }
    const res = buyPlayerFromMarket(stock, playerId, currentDay);
    if (res.feeUsd <= 0) return;
    onUpdateStockAndCash(res.updatedStock, -res.feeUsd, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const handleSellPlayer = (playerId: string) => {
    const res = sellSquadPlayer(stock, playerId);
    if (res.proceedsUsd <= 0) {
      onNotify(res.summaryTh);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, res.proceedsUsd, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const handleRenewContract = (playerId: string) => {
    const res = renewPlayerContract(stock, playerId);
    if (playerCashUsd < res.signingBonusUsd) {
      onNotify(`เงินสดไม่พอจ่ายโบนัสต่อสัญญา (ต้องการ $${res.signingBonusUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.signingBonusUsd, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const handlePromoteYouth = (playerId: string) => {
    const res = promoteYouthPlayer(stock, playerId, currentDay);
    onUpdateStockAndCash(res.updatedStock, 0, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const handleUpgradeFacility = (key: keyof FootballFacilitiesState) => {
    const res = upgradeClubFacility(stock, key);
    if (res.costUsd <= 0) {
      onNotify(res.summaryTh);
      return;
    }
    if (playerCashUsd < res.costUsd) {
      onNotify(`งบอัปเกรดไม่พอ (ต้องการ $${res.costUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.costUsd, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const handleUpgradeStaff = (role: 'headCoachLevel' | 'fitnessCoachLevel' | 'chiefScoutLevel') => {
    const res = upgradeClubStaff(stock, role);
    if (res.costUsd <= 0) {
      onNotify(res.summaryTh);
      return;
    }
    if (playerCashUsd < res.costUsd) {
      onNotify(`งบจ้างโค้ชไม่พอ (ต้องการ $${res.costUsd.toLocaleString('en-US')})`);
      return;
    }
    onUpdateStockAndCash(res.updatedStock, -res.costUsd, res.summaryTh);
    onNotify(res.summaryTh);
  };

  const injuredCount = squad.filter((p) => p.injuryWeeks > 0).length;
  const avgAge = squad.length > 0 ? (squad.reduce((s, p) => s + p.age, 0) / squad.length).toFixed(1) : '—';
  const latestLog = club.matchHistory?.[0];

  return (
    <div data-testid="football-club-panel" className="p-4 rounded-xl bg-[#111722] border border-white/10 space-y-4">
      {/* Club Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono text-amber-300">
            {club.leagueTh} · ฤดูกาลที่ {club.seasonNumber ?? 1} · รอบ {club.seasonRound ?? 0}/14
          </div>
          <h3 className="text-base font-bold text-white mt-0.5">
            {stock.nameTh} — {club.stadiumNameTh}
          </h3>
          <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
            ความจุ {club.stadiumCapacity.toLocaleString('en-US')} ที่นั่ง · แฟนบอล {club.fanbaseMillions}M ·
            ค่าตั๋ว ${club.ticketPriceUsd} · บาดเจ็บ {injuredCount} คน
          </p>
        </div>
        <button
          type="button"
          data-testid="football-play-match-btn"
          onClick={handlePlayMatch}
          className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          แข่งนัดถัดไป (รอบ {(club.seasonRound ?? 0) + 1})
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2.5">
        {[
          { id: 'overview' as const, label: 'ภาพรวม' },
          { id: 'squad' as const, label: `นักเตะ & ซื้อขาย (${squad.length})` },
          { id: 'tactics' as const, label: 'โค้ช & แท็กติก' },
          { id: 'finances' as const, label: 'สนาม & การเงิน' },
          { id: 'league' as const, label: 'ตารางลีก & แมตช์' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`club-tab-${t.id}`}
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              subTab === t.id
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'bg-[#0b0f17] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10">
              <div className="text-[11px] text-slate-400">เรตติ้งทีม / อันดับ</div>
              <div className="text-lg font-bold text-white">OVR {club.squadRating}</div>
              <div className="text-[11px] text-amber-300">อันดับ #{club.leaguePosition} · {club.trophiesWon} แชมป์</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10">
              <div className="text-[11px] text-slate-400">ขวัญกำลังใจแฟนบอล</div>
              <div className="text-lg font-bold text-emerald-400">{club.fanMood ?? 78}%</div>
              <div className="text-[11px] text-slate-400">บอร์ดเชื่อมั่น {club.boardConfidence ?? 82}%</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10">
              <div className="text-[11px] text-slate-400">ค่าเหนื่อย / สัปดาห์</div>
              <div className="text-lg font-bold text-rose-300">${weeklyWages.toLocaleString('en-US')}</div>
              <div className="text-[11px] text-slate-400">เฉลี่ยอายุ {avgAge} ปี</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10">
              <div className="text-[11px] text-slate-400">สปอนเซอร์ / ปี</div>
              <div className="text-lg font-bold text-sky-300">
                ${Math.round((club.sponsorAnnualUsd + (club.namingRightsAnnualUsd ?? 0)) / 1_000_000)}M
              </div>
              <div className="text-[11px] text-slate-400 truncate">{club.shirtSponsorNameTh}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-1.5">
              <div className="text-xs font-bold text-white">รายงานแมตช์ล่าสุด</div>
              <div className="text-xs text-slate-300">
                {club.lastMatchSummaryTh ?? 'ยังไม่เริ่มแข่งขันรอบใหม่'}
              </div>
              {(lastMatchEvents.length > 0 ? lastMatchEvents : latestLog?.eventsTh ?? []).length > 0 && (
                <div className="pt-1.5 border-t border-white/10 space-y-1 text-[11px] text-slate-300 font-mono">
                  {(lastMatchEvents.length > 0 ? lastMatchEvents : latestLog?.eventsTh ?? []).map((ev, i) => (
                    <div key={i}>{ev}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-1.5">
              <div className="text-xs font-bold text-white">ระบบการเล่น &amp; ซูเปอร์สตาร์</div>
              <div className="text-xs text-slate-300">
                แผน <strong className="text-amber-300">{club.formation}</strong> · สไตล์{' '}
                <strong className="text-sky-300">{TACTIC_META[club.tacticStyle ?? 'tiki_taka'].labelTh}</strong>
              </div>
              <div className="text-[11px] text-slate-400 pt-1 space-y-0.5">
                {squad
                  .slice()
                  .sort((a, b) => b.ovr - a.ovr)
                  .slice(0, 4)
                  .map((p) => (
                    <div key={p.id} className="flex justify-between font-mono tabular-nums">
                      <span className="text-slate-200">{p.nameTh} ({p.position})</span>
                      <span className="text-emerald-400">OVR {p.ovr} · {p.goals}G {p.assists}A</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SQUAD, TRANSFERS, CONTRACTS & YOUTH ACADEMY */}
      {subTab === 'squad' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-white">รายชื่อนักเตะชุดใหญ่ ({squad.length} คน)</div>
            <div className="flex gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setSquadFilter(pos)}
                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    squadFilter === pos ? 'bg-amber-400 text-slate-950' : 'bg-[#0b0f17] text-slate-400 border border-white/10'
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[260px] overflow-y-auto rounded-lg border border-white/10 divide-y divide-white/5 bg-[#0b0f17]">
            {filteredSquad.map((p) => (
              <div key={p.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${POS_COLOR[p.position]}`}>
                    {p.position}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {p.nameTh}{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        ({p.nationalityTh}, {p.age} ปี)
                      </span>
                      {p.injuryWeeks > 0 && (
                        <span className="ml-1.5 text-[10px] text-rose-400 font-bold">เจ็บ {p.injuryWeeks}ว.</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                      OVR <strong className="text-emerald-400">{p.ovr}</strong> / POT {p.potential} ·
                      ฟิต {p.fitness}% · สัญญา {p.contractYears}ปี · ค่าเหนื่อย ${p.wageWeeklyUsd.toLocaleString('en-US')} ·
                      {p.goals}G {p.assists}A
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRenewContract(p.id)}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-sky-300 font-semibold cursor-pointer"
                  >
                    ต่อสัญญา
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSellPlayer(p.id)}
                    className="px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/30 text-[11px] text-rose-200 font-semibold cursor-pointer font-mono"
                  >
                    ขาย ${Math.round((p.marketValueUsd * 0.92) / 1000).toLocaleString('en-US')}k
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Transfer Market */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-amber-300">ตลาดซื้อขายนักเตะ (Transfer Market)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(club.transferMarket ?? []).map((p) => (
                <div key={p.id} className="p-2.5 rounded-lg bg-[#0b0f17] border border-white/10 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {p.nameTh} <span className="text-[11px] text-slate-400">({p.position}, {p.age}ปี)</span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-400">
                      OVR {p.ovr} / POT {p.potential} · ${p.marketValueUsd.toLocaleString('en-US')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBuyPlayer(p.id, p.marketValueUsd)}
                    className="px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    ซื้อเข้าทีม
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Youth Academy */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-emerald-300">
              อะคาเดมีเยาวชน (Lv.{club.facilities?.youthLevel ?? 2}) — ดึงฟรีขึ้นชุดใหญ่
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(club.youthCandidates ?? []).map((p) => (
                <div key={p.id} className="p-2.5 rounded-lg bg-[#0b0f17] border border-emerald-500/25 space-y-1.5 text-xs">
                  <div className="font-bold text-white truncate">{p.nameTh}</div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-400">
                    {p.position} · อายุ {p.age} · OVR {p.ovr} → POT <strong className="text-emerald-300">{p.potential}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePromoteYouth(p.id)}
                    className="w-full py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                  >
                    ดันขึ้นชุดใหญ่ฟรี
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COACHES & TACTICS */}
      {subTab === 'tactics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2">
              <div className="text-xs font-bold text-white">แผนการเล่น (Formation)</div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FORMATION_META) as FootballFormation[]).map((f) => {
                  const meta = FORMATION_META[f];
                  const active = club.formation === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        const updated = setClubTactics(stock, f, club.tacticStyle ?? 'tiki_taka');
                        onUpdateStockAndCash(updated, 0, `เปลี่ยนแผนการเล่นเป็น ${f}`);
                        onNotify(`ปรับแผนการเล่นเป็น ${f} (${meta.noteTh})`);
                      }}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                        active ? 'bg-amber-400/20 border-amber-400 text-white' : 'bg-[#111722] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="font-mono font-bold text-sm">{meta.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{meta.noteTh}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2">
              <div className="text-xs font-bold text-white">สไตล์แท็กติก (Tactical Style)</div>
              <div className="space-y-1.5">
                {(Object.keys(TACTIC_META) as FootballTacticStyle[]).map((t) => {
                  const meta = TACTIC_META[t];
                  const active = club.tacticStyle === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        const updated = setClubTactics(stock, club.formation ?? '4-2-3-1', t);
                        onUpdateStockAndCash(updated, 0, `เปลี่ยนแท็กติกเป็น ${meta.labelTh}`);
                        onNotify(`ปรับแท็กติกเป็น ${meta.labelTh}`);
                      }}
                      className={`w-full p-2.5 rounded-lg border text-left cursor-pointer ${
                        active ? 'bg-emerald-500/20 border-emerald-400 text-white' : 'bg-[#111722] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{meta.labelTh}</div>
                      <div className="text-[10px] text-slate-400">{meta.noteTh}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2">
            <div className="text-xs font-bold text-white">ทีมงานสตาฟฟ์โค้ช ({club.staff?.headCoachNameTh})</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { key: 'headCoachLevel' as const, label: 'เฮดโค้ช (Head Coach)', lvl: club.staff?.headCoachLevel ?? 2, desc: 'เพิ่มพลังทีมชุดใหญ่ทุกนัด' },
                { key: 'fitnessCoachLevel' as const, label: 'โค้ชฟิตเนส (Fitness)', lvl: club.staff?.fitnessCoachLevel ?? 2, desc: 'ฟื้นแรงนักเตะเร็วขึ้นหลังแข่ง' },
                { key: 'chiefScoutLevel' as const, label: 'หัวหน้าแมวมอง (Scout)', lvl: club.staff?.chiefScoutLevel ?? 2, desc: 'เพิ่มคุณภาพตลาดซื้อขาย' },
              ].map((s) => (
                <div key={s.key} className="p-2.5 rounded-lg bg-[#111722] border border-white/10 space-y-1.5 text-xs">
                  <div className="font-bold text-white">{s.label}</div>
                  <div className="text-[11px] font-mono text-amber-300">Lv.{s.lvl} / 5</div>
                  <div className="text-[10px] text-slate-400">{s.desc}</div>
                  <button
                    type="button"
                    disabled={s.lvl >= 5}
                    onClick={() => handleUpgradeStaff(s.key)}
                    className="w-full py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-semibold text-[11px] cursor-pointer"
                  >
                    {s.lvl >= 5 ? 'ระดับสูงสุดแล้ว' : `อัปเกรดเป็น Lv.${s.lvl + 1}`}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STADIUM, FACILITIES, TICKETS & SPONSORS */}
      {subTab === 'finances' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { key: 'stadiumLevel' as const, label: 'สนามแข่ง', lvl: club.facilities?.stadiumLevel ?? 2, info: `${club.stadiumCapacity.toLocaleString('en-US')} ที่นั่ง` },
              { key: 'trainingLevel' as const, label: 'ศูนย์ฝึกซ้อม', lvl: club.facilities?.trainingLevel ?? 2, info: 'เร่งพัฒนา OVR ดาวรุ่ง' },
              { key: 'youthLevel' as const, label: 'อะคาเดมี', lvl: club.facilities?.youthLevel ?? 2, info: 'สุ่ม Wonderkid เก่งขึ้น' },
              { key: 'medicalLevel' as const, label: 'ศูนย์การแพทย์', lvl: club.facilities?.medicalLevel ?? 2, info: 'ลดอาการบาดเจ็บ' },
            ].map((f) => (
              <div key={f.key} className="p-2.5 rounded-lg bg-[#0b0f17] border border-white/10 space-y-1.5 text-xs">
                <div className="font-bold text-white">{f.label}</div>
                <div className="font-mono text-amber-300">Lv.{f.lvl} / 5</div>
                <div className="text-[10px] text-slate-400">{f.info}</div>
                <button
                  type="button"
                  disabled={f.lvl >= 5}
                  onClick={() => handleUpgradeFacility(f.key)}
                  className="w-full py-1.5 rounded bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  {f.lvl >= 5 ? 'เต็ม Lv.5' : 'อัปเกรด'}
                </button>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">ตั้งราคาตั๋วเข้าชมเฉลี่ย</span>
              <span className="font-mono tabular-nums font-bold text-emerald-400">${club.ticketPriceUsd} / ใบ</span>
            </div>
            <input
              type="range"
              min={stock.symbol === 'SIAMFC' ? 8 : 30}
              max={stock.symbol === 'SIAMFC' ? 60 : 220}
              value={club.ticketPriceUsd}
              onChange={(e) => {
                const updated = setClubTicketPrice(stock, Number(e.target.value));
                onUpdateStockAndCash(updated, 0, `ปรับราคาตั๋วเป็น $${Number(e.target.value)}`);
              }}
              className="w-full"
            />
            <div className="text-[11px] text-slate-400">
              ราคาสูงได้เงินต่อที่นั่งเพิ่ม แต่อัตราคนดูเต็มสนามและความพอใจแฟนบอลจะลดลงตามจริง
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2">
              <div className="font-bold text-white">สปอนเซอร์คาดอกเสื้อ (ปัจจุบัน: {club.shirtSponsorNameTh})</div>
              {SHIRT_SPONSORS.map((sp) => (
                <div key={sp.id} className="flex items-center justify-between gap-2 py-1 border-b border-white/5 last:border-0">
                  <div>
                    <div className="text-slate-200 font-medium">{sp.nameTh}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      ${(sp.annualUsd / 1_000_000).toFixed(1)}M/ปี · ต้อง OVR {sp.minRating}+
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = signSponsorDeal(stock, sp);
                      onUpdateStockAndCash(res.updatedStock, 0, res.summaryTh);
                      onNotify(res.summaryTh);
                    }}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold text-[11px] cursor-pointer"
                  >
                    เซ็นสัญญา
                  </button>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-[#0b0f17] border border-white/10 space-y-2">
              <div className="font-bold text-white">ขายสิทธิ์ชื่อสนาม (ปัจจุบัน: {club.namingRightsNameTh})</div>
              {NAMING_RIGHTS_DEALS.map((sp) => (
                <div key={sp.id} className="flex items-center justify-between gap-2 py-1 border-b border-white/5 last:border-0">
                  <div>
                    <div className="text-slate-200 font-medium">{sp.nameTh}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      ${(sp.annualUsd / 1_000_000).toFixed(1)}M/ปี · ต้อง OVR {sp.minRating}+
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = signSponsorDeal(stock, sp);
                      onUpdateStockAndCash(res.updatedStock, 0, res.summaryTh);
                      onNotify(res.summaryTh);
                    }}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-[11px] cursor-pointer"
                  >
                    เซ็นสัญญา
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FULL LEAGUE TABLE & MATCH HISTORY */}
      {subTab === 'league' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#0b0f17]">
            <table className="w-full text-xs font-mono tabular-nums text-left">
              <thead className="bg-white/5 text-slate-400 text-[10px]">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">สโมสร</th>
                  <th className="px-2 py-2 text-center">P</th>
                  <th className="px-2 py-2 text-center">W</th>
                  <th className="px-2 py-2 text-center">D</th>
                  <th className="px-2 py-2 text-center">L</th>
                  <th className="px-2 py-2 text-center">GD</th>
                  <th className="px-2 py-2 text-center">Pts</th>
                  <th className="px-3 py-2 text-right">ฟอร์ม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(club.leagueTable ?? []).map((row, idx) => (
                  <tr
                    key={row.clubId}
                    className={row.isPlayerClub ? 'bg-amber-400/10 text-white font-bold' : 'text-slate-300'}
                  >
                    <td className="px-3 py-2">{idx + 1}</td>
                    <td className="px-3 py-2 font-sans">{row.nameTh}</td>
                    <td className="px-2 py-2 text-center">{row.played}</td>
                    <td className="px-2 py-2 text-center">{row.wins}</td>
                    <td className="px-2 py-2 text-center">{row.draws}</td>
                    <td className="px-2 py-2 text-center">{row.losses}</td>
                    <td className="px-2 py-2 text-center">{row.gf - row.ga >= 0 ? `+${row.gf - row.ga}` : row.gf - row.ga}</td>
                    <td className="px-2 py-2 text-center text-amber-300 font-bold">{row.pts}</td>
                    <td className="px-3 py-2 text-right">
                      {row.form.length === 0 ? '—' : row.form.join(' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-white">ประวัติแมตช์ล่าสุด</div>
            {(club.matchHistory ?? []).length === 0 ? (
              <div className="text-xs text-slate-400">กด "แข่งนัดถัดไป" เพื่อเริ่มต้นฤดูกาลใหม่</div>
            ) : (
              <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
                {(club.matchHistory ?? []).map((m, i) => (
                  <div key={i} className="px-3 py-2 rounded-lg bg-[#0b0f17] border border-white/10 text-xs space-y-1">
                    <div className="flex flex-wrap justify-between font-mono tabular-nums">
                      <span className="font-bold text-white">
                        รอบ {m.round} ({m.homeAway === 'H' ? 'เหย้า' : 'เยือน'}) vs {m.opponentTh}
                      </span>
                      <span className={m.ourGoals > m.theirGoals ? 'text-emerald-400 font-bold' : m.ourGoals < m.theirGoals ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                        {m.ourGoals} - {m.theirGoals} · ผู้ชม {m.attendance.toLocaleString('en-US')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
