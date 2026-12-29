import React, { useCallback, useState } from 'react';
import { LOBBY_GAMES, LobbyGameId, SalonLobby } from '../SalonLobby';
import { BaccaratGame } from '../games/BaccaratGame';
import { SlotsGame } from '../games/SlotsGame';
import { PokerGame } from '../games/PokerGame';
import { RouletteGame } from '../games/RouletteGame';
import { BlackjackGame } from '../games/BlackjackGame';
import { CrazyWheelGame } from '../games/CrazyWheelGame';
import { CrashGame } from '../games/CrashGame';
import { SicBoGame } from '../games/SicBoGame';
import { ChickenRoadGame } from '../games/ChickenRoadGame';
import { BalloonGame } from '../games/BalloonGame';
import { IceFishingGame } from '../games/IceFishingGame';
import { CrazyCoinFlipGame } from '../games/CrazyCoinFlipGame';
import { MoneyDropGame } from '../games/MoneyDropGame';
import { ArcadeMiniGames } from '../games/ArcadeMiniGames';
import { ExtraCasinoGameId, ExtraCasinoGames } from '../games/ExtraCasinoGames';
import { VipNewGameId, VipNewGames } from '../games/VipNewGames';
import { soundEngine } from '../../game/sound';
import {
  getProvablyFairState,
  rotateProvablyFairSeed,
  verifyProvablyFairRoll,
} from '../../game/rng';
import { formatUsd } from '../../sim/storage';
import {
  CASINO_TABLE_TIERS,
  CasinoTableTierId,
  getCasinoGameMath,
} from '../../sim/marketRealism';

interface CasinoTerminalAppProps {
  cash: number;
  tilt?: number;
  currencyMode?: 'USD' | 'THB';
  onAdjustCash: (delta: number) => void;
  onRecordRound: (netProfit: number) => void;
  onOpenEmergencyFunds?: () => void;
}

export const CasinoTerminalApp: React.FC<CasinoTerminalAppProps> = ({
  cash,
  tilt = 0,
  currencyMode = 'USD',
  onAdjustCash,
  onRecordRound,
}) => {
  const [activeView, setActiveView] = useState<'lobby' | LobbyGameId>('lobby');
  const [showFairness, setShowFairness] = useState<boolean>(false);
  const [pfState, setPfState] = useState(() => getProvablyFairState());
  const [customClientSeed, setCustomClientSeed] = useState<string>(() => getProvablyFairState().clientSeed);
  const [verifyReport, setVerifyReport] = useState<{
    validSeedHash: boolean;
    rollHex16: string;
    floatValue: number;
    nonceChecked: number;
  } | null>(null);
  const [tableTierId, setTableTierId] = useState<CasinoTableTierId>('standard');
  const [sessionRounds, setSessionRounds] = useState<number>(0);
  const [sessionNetPnl, setSessionNetPnl] = useState<number>(0);
  const [sessionTurnover, setSessionTurnover] = useState<number>(0);
  const [unclaimedRebate, setUnclaimedRebate] = useState<number>(0);
  const [activeRoundBet, setActiveRoundBet] = useState<number>(0);
  const [switchWarning, setSwitchWarning] = useState<string>('');
  const pendingRoundWagerRef = React.useRef<number>(0);

  const handleActiveBetChange = useCallback((betAmt: number) => {
    setActiveRoundBet(betAmt);
    if (betAmt <= 0) setSwitchWarning('');
  }, []);

  const activeTier =
    CASINO_TABLE_TIERS.find((t) => t.id === tableTierId) ?? CASINO_TABLE_TIERS[0];

  const tierMinBet =
    currencyMode === 'THB' ? activeTier.minBetThb : Math.max(5, Math.round(activeTier.minBetThb / 35));
  const tierMaxBet =
    currencyMode === 'THB' ? activeTier.maxBetThb : Math.max(1000, Math.round(activeTier.maxBetThb / 35));

  const fmtMoney = useCallback(
    (amount: number, showSign = false) => {
      const prefix = showSign && amount > 0 ? '+' : '';
      if (currencyMode === 'THB') {
        return `${prefix}฿${Math.round(amount).toLocaleString('th-TH')}`;
      }
      return `${prefix}${formatUsd(amount)}`;
    },
    [currencyMode]
  );

  const handleAdjustCashTracked = useCallback(
    (delta: number) => {
      if (delta < 0) {
        pendingRoundWagerRef.current += Math.abs(delta);
      }
      onAdjustCash(delta);
    },
    [onAdjustCash]
  );

  const selectView = useCallback(
    (view: 'lobby' | LobbyGameId) => {
      if (view === activeView) return;
      if (activeRoundBet > 0) {
        setSwitchWarning('กรุณาจบตาหรือล้างเดิมพันปัจจุบันก่อนสลับเกม');
        return;
      }
      setSwitchWarning('');
      pendingRoundWagerRef.current = 0;
      setActiveView(view);
      soundEngine.playChip();
    },
    [activeView, activeRoundBet]
  );

  const handleRecordAndRefresh = useCallback(
    (netProfit: number) => {
      const settledWager = Math.max(0, pendingRoundWagerRef.current);
      pendingRoundWagerRef.current = 0;
      if (settledWager > 0) {
        setSessionTurnover((prev) => prev + settledWager);
        if (activeTier.compRebatePct > 0) {
          setUnclaimedRebate((prev) => prev + settledWager * (activeTier.compRebatePct / 100));
        }
      }
      setSessionRounds((r) => r + 1);
      setSessionNetPnl((p) => p + netProfit);
      onRecordRound(netProfit);
      setPfState(getProvablyFairState());
    },
    [onRecordRound, activeTier.compRebatePct]
  );

  const handleClaimRebate = () => {
    const payout = Math.floor(unclaimedRebate);
    if (payout < 1) return;
    onAdjustCash(payout);
    setUnclaimedRebate((prev) => Math.max(0, prev - payout));
    soundEngine.playChip();
  };

  const handleRotateSeed = () => {
    const next = rotateProvablyFairSeed(customClientSeed);
    setPfState(next);
    setCustomClientSeed(next.clientSeed);
    setVerifyReport(null);
    soundEngine.playChip();
  };

  const handleVerifyPreviousSeed = () => {
    if (!pfState.previousServerSeed || pfState.previousClientSeed === undefined) return;
    const nonceToVerify = Math.max(1, pfState.previousNonce ?? 1);
    const verified = verifyProvablyFairRoll({
      serverSeed: pfState.previousServerSeed,
      expectedServerSeedHash: pfState.previousServerSeedHash,
      clientSeed: pfState.previousClientSeed,
      nonce: nonceToVerify,
    });
    setVerifyReport({
      validSeedHash: verified.validSeedHash,
      rollHex16: verified.rollHex16,
      floatValue: verified.floatValue,
      nonceChecked: nonceToVerify,
    });
    soundEngine.playTick();
  };

  const activeGameDef =
    activeView !== 'lobby' ? LOBBY_GAMES.find((g) => g.id === activeView) : null;
  const activeGameMath = activeView !== 'lobby' ? getCasinoGameMath(activeView) : null;
  const categoryPeers = activeGameDef
    ? LOBBY_GAMES.filter((g) => g.category === activeGameDef.category)
    : [];

  const tierBankrollThreshold =
    currencyMode === 'THB' ? activeTier.minBankrollThb : Math.round(activeTier.minBankrollThb / 35);

  const tableCommonProps = {
    bankroll: cash,
    minBet: tierMinBet,
    maxBet: tierMaxBet,
    currencyMode,
    onAdjustBankroll: handleAdjustCashTracked,
    onRecordRound: handleRecordAndRefresh,
    onActiveBetChange: handleActiveBetChange,
  };

  return (
    <div className="flex flex-col h-full min-h-[540px] rounded-xl overflow-hidden border border-white/10 bg-[#0b0f13]">
      {/* Casino Sub-Header */}
      <div className="shrink-0 bg-[#101620] border-b border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => selectView('lobby')}
            disabled={activeRoundBet > 0 && activeView !== 'lobby'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              activeView === 'lobby'
                ? 'bg-[#d4af37] text-[#0b0f15]'
                : 'bg-[#17202d] text-[#e6c767] hover:bg-[#1f2b3c]'
            }`}
          >
            ล็อบบี้คาสิโน (ครบ 27 เกม · สล็อต 10 ตู้)
          </button>

          {activeView !== 'lobby' &&
            categoryPeers.map((peer) => (
              <button
                key={peer.id}
                type="button"
                disabled={activeRoundBet > 0 && activeView !== peer.id}
                onClick={() => selectView(peer.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  activeView === peer.id
                    ? 'bg-[#d4af37] text-[#0b0f15]'
                    : 'text-[#cbd5e1] hover:bg-white/10'
                }`}
              >
                {peer.emoji} {peer.titleTh.split(' (')[0]}
              </button>
            ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowFairness((v) => !v)}
            className="px-2 py-1 rounded border border-emerald-500/40 bg-emerald-950/60 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/60 cursor-pointer"
          >
            🔒 Provably Fair #{pfState.nonce}
          </button>
          <span className="text-xs font-mono-num text-[#cbd5e1]">
            เงินสด:{' '}
            <strong className="text-[#e6c767]">{fmtMoney(cash)}</strong>
          </span>
        </div>
      </div>

      {switchWarning && (
        <div className="shrink-0 bg-amber-950/90 border-b border-amber-500/40 px-3 py-1.5 text-xs font-semibold text-amber-200">
          ⏳ {switchWarning}
        </div>
      )}

      {/* VIP Salon Tier Selector + Real Odds & Session Summary */}
      <div className="shrink-0 bg-[#0c121b] border-b border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {CASINO_TABLE_TIERS.map((tier) => {
            const reqBankroll =
              currencyMode === 'THB' ? tier.minBankrollThb : Math.round(tier.minBankrollThb / 35);
            const unlocked = cash >= reqBankroll;
            const active = tableTierId === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                disabled={!unlocked || activeRoundBet > 0}
                onClick={() => {
                  setTableTierId(tier.id);
                  soundEngine.playChip();
                }}
                title={
                  unlocked
                    ? tier.descTh
                    : `ปลดล็อกเมื่อมีเงิน ${fmtMoney(reqBankroll)} ขึ้นไป (${tier.descTh})`
                }
                className={`px-2.5 py-1 rounded border font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#f4d778]'
                    : !unlocked
                    ? 'bg-[#111827] border-amber-500/25 text-amber-200/75'
                    : 'bg-[#121a26] border-white/15 text-slate-200 hover:text-white'
                }`}
              >
                {!unlocked ? '🔒 ' : ''}
                {tier.badge}
                {!unlocked
                  ? ` (ต้องการ ${fmtMoney(reqBankroll)})`
                  : tier.compRebatePct > 0
                  ? ` · คืนยอด ${tier.compRebatePct}%`
                  : ''}
              </button>
            );
          })}
          <span className="text-[#94a3b8] font-mono-num ml-1 hidden sm:inline">
            วงเงินโต๊ะ: {fmtMoney(tierMinBet)}–{fmtMoney(tierMaxBet)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono-num">
          <span className="text-[#94a3b8]">
            รอบ: <strong className="text-white">{sessionRounds}</strong>
          </span>
          <span className="text-[#94a3b8]">
            ยอดเทิร์น: <strong className="text-sky-300">{fmtMoney(sessionTurnover)}</strong>
          </span>
          <span className="text-[#94a3b8]">
            Session P&L:{' '}
            <strong className={sessionNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {fmtMoney(sessionNetPnl, true)}
            </strong>
          </span>
          {unclaimedRebate >= 1 && (
            <button
              type="button"
              onClick={handleClaimRebate}
              className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
            >
              รับ VIP Rebate {fmtMoney(Math.floor(unclaimedRebate))}
            </button>
          )}
        </div>
      </div>

      {/* Authentic Game Math Strip (Theoretical RTP, House Edge, Volatility) */}
      {activeGameMath && (
        <div className="shrink-0 bg-[#121822] border-b border-amber-500/20 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-mono-num">
            <span className="text-emerald-300 font-bold">
              RTP ทฤษฎี {activeGameMath.rtpPct.toFixed(2)}%
            </span>
            <span className="text-amber-300 font-bold">
              House Edge {activeGameMath.houseEdgePct.toFixed(2)}%
            </span>
            <span className="text-sky-300">
              ความผันผวน: <strong>{activeGameMath.volatility}</strong>
            </span>
          </div>
          <span className="text-[#cbd5e1]">{activeGameMath.rulesNoteTh}</span>
        </div>
      )}

      {/* Tilt Psychological Warning Banner */}
      {(tilt >= 60 || (tierBankrollThreshold > 0 && sessionNetPnl < -Math.max(1000, cash * 0.35))) && (
        <div className="shrink-0 bg-rose-950/90 border-b border-rose-500/40 px-3 py-1.5 flex items-center justify-between text-xs text-rose-200">
          <span>
            ⚠️ <strong>เตือนวินัยการเงิน (Risk Control)</strong> —{' '}
            {tilt >= 60
              ? `อาการหัวร้อน (Tilt ${tilt}%) ระวังแทงทบหมดตัว! ยิ่งเล่นนาน House Edge ยิ่งกินทุน`
              : `ขาดทุนสะสมรอบนี้ ${fmtMoney(sessionNetPnl)} เกินเกณฑ์ Stop-Loss แนะนำพักโต๊ะ`}
          </span>
        </div>
      )}

      {/* Provably Fair HMAC-SHA256 Verification Drawer */}
      {showFairness && (
        <div className="shrink-0 bg-[#0d1620] border-b border-emerald-500/30 px-3 py-2.5 flex flex-col gap-2 text-[11px] text-[#cbd5e1]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 font-mono-num">
              <span>
                Engine: <strong className="text-emerald-300">HMAC-SHA256 Provably Fair</strong>
              </span>
              <span title={pfState.serverSeedHash}>
                Server Hash: <strong className="text-amber-200">{pfState.serverSeedHash.slice(0, 18)}…</strong>
              </span>
              <span>
                Last Roll Hex: <strong className="text-cyan-300">{pfState.lastRollHex}</strong>
              </span>
              <span>
                Nonce: <strong className="text-white">{pfState.nonce}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={customClientSeed}
                onChange={(e) => setCustomClientSeed(e.target.value)}
                aria-label="Client Seed"
                placeholder="ตั้ง Client Seed"
                className="w-36 rounded border border-white/15 bg-[#090f15] px-2 py-1 font-mono-num text-[11px] text-sky-300 focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRotateSeed}
                className="px-2.5 py-1 rounded bg-[#1b2738] border border-white/15 text-xs font-bold text-[#e6c767] hover:bg-[#243449] cursor-pointer"
              >
                เปลี่ยน Seed & เปิดเผยรอบก่อน
              </button>
            </div>
          </div>

          {pfState.previousServerSeed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-[#09121a] px-2.5 py-1.5 font-mono-num">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[#94a3b8]">
                  Previous Server Seed:{' '}
                  <strong className="text-amber-300">{pfState.previousServerSeed.slice(0, 18)}…</strong>
                </span>
                <span className="text-[#94a3b8]">
                  Prev Client: <strong className="text-sky-300">{pfState.previousClientSeed}</strong>
                </span>
                <span className="text-[#94a3b8]">
                  Nonce: <strong className="text-white">{pfState.previousNonce}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleVerifyPreviousSeed}
                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
              >
                ตรวจสอบ HMAC-SHA256 รอบก่อน
              </button>
            </div>
          )}

          {verifyReport && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-2.5 py-1.5 font-mono-num text-emerald-200">
              {verifyReport.validSeedHash ? '✅ Hash ตรงกัน 100%' : '❌ Hash ไม่ตรง'} · Nonce #{verifyReport.nonceChecked} · Digest:{' '}
              <strong>{verifyReport.rollHex16}</strong> · Float: <strong>{verifyReport.floatValue.toFixed(8)}</strong>
            </div>
          )}
        </div>
      )}

      {/* Arena holding all 27 verified casino games */}
      <div className="flex-1 felt-surface overflow-y-auto">
        {activeView === 'lobby' && <SalonLobby onSelectGame={(id) => selectView(id)} />}
        {activeView === 'baccarat' && <BaccaratGame {...tableCommonProps} />}
        {activeView === 'slots' && <SlotsGame {...tableCommonProps} />}
        {activeView === 'poker' && <PokerGame {...tableCommonProps} />}
        {activeView === 'roulette' && <RouletteGame {...tableCommonProps} />}
        {activeView === 'blackjack' && <BlackjackGame {...tableCommonProps} />}
        {activeView === 'crazywheel' && <CrazyWheelGame {...tableCommonProps} />}
        {activeView === 'crash' && <CrashGame {...tableCommonProps} />}
        {activeView === 'sicbo' && <SicBoGame {...tableCommonProps} />}
        {activeView === 'chickenroad' && <ChickenRoadGame {...tableCommonProps} />}
        {activeView === 'balloon' && <BalloonGame {...tableCommonProps} />}
        {activeView === 'icefishing' && <IceFishingGame {...tableCommonProps} />}
        {activeView === 'coinflip' && <CrazyCoinFlipGame {...tableCommonProps} />}
        {activeView === 'moneydrop' && <MoneyDropGame {...tableCommonProps} />}
        {(activeView === 'mines' || activeView === 'plinko' || activeView === 'penalty') && (
          <ArcadeMiniGames initialTab={activeView} {...tableCommonProps} />
        )}
        {(activeView === 'pokdeng' ||
          activeView === 'dragontiger' ||
          activeView === 'thaihilo' ||
          activeView === 'sportsbook' ||
          activeView === 'limbo' ||
          activeView === 'dice' ||
          activeView === 'keno' ||
          activeView === 'scratch') && (
          <ExtraCasinoGames
            gameId={activeView as ExtraCasinoGameId}
            bankroll={cash}
            currencyMode={currencyMode}
            minBet={tierMinBet}
            maxBet={tierMaxBet}
            onAdjustBankroll={handleAdjustCashTracked}
            onRecordRound={handleRecordAndRefresh}
            onActiveBetChange={handleActiveBetChange}
          />
        )}
        {(activeView === 'tower' || activeView === 'hilo' || activeView === 'wheelvip') && (
          <VipNewGames
            gameId={activeView as VipNewGameId}
            bankroll={cash}
            minBet={tierMinBet}
            maxBet={tierMaxBet}
            currencyMode={currencyMode}
            onAdjustBankroll={handleAdjustCashTracked}
            onRecordRound={handleRecordAndRefresh}
            onActiveBetChange={handleActiveBetChange}
          />
        )}
      </div>
    </div>
  );
};
