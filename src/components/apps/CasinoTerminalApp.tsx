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
import { getProvablyFairState, rotateProvablyFairSeed } from '../../game/rng';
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
  onOpenEmergencyFunds: () => void;
}

export const CasinoTerminalApp: React.FC<CasinoTerminalAppProps> = ({
  cash,
  tilt = 0,
  currencyMode = 'USD',
  onAdjustCash,
  onRecordRound,
  onOpenEmergencyFunds,
}) => {
  const [activeView, setActiveView] = useState<'lobby' | LobbyGameId>('lobby');
  const [showFairness, setShowFairness] = useState<boolean>(false);
  const [pfState, setPfState] = useState(() => getProvablyFairState());
  const [tableTierId, setTableTierId] = useState<CasinoTableTierId>('standard');
  const [sessionRounds, setSessionRounds] = useState<number>(0);
  const [sessionNetPnl, setSessionNetPnl] = useState<number>(0);
  const [sessionTurnover, setSessionTurnover] = useState<number>(0);
  const [unclaimedRebate, setUnclaimedRebate] = useState<number>(0);
  const pendingRoundWagerRef = React.useRef<number>(0);

  const handleActiveBetChange = useCallback(() => {}, []);

  const activeTier =
    CASINO_TABLE_TIERS.find((t) => t.id === tableTierId) ?? CASINO_TABLE_TIERS[0];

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

  const selectView = useCallback((view: 'lobby' | LobbyGameId) => {
    setActiveView(view);
    soundEngine.playChip();
  }, []);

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
    const next = rotateProvablyFairSeed();
    setPfState(next);
    soundEngine.playChip();
  };

  const activeGameDef =
    activeView !== 'lobby' ? LOBBY_GAMES.find((g) => g.id === activeView) : null;
  const activeGameMath = activeView !== 'lobby' ? getCasinoGameMath(activeView) : null;
  const categoryPeers = activeGameDef
    ? LOBBY_GAMES.filter((g) => g.category === activeGameDef.category)
    : [];

  const tierBankrollThreshold =
    currencyMode === 'THB' ? activeTier.minBankrollThb : Math.round(activeTier.minBankrollThb / 35);

  return (
    <div className="flex flex-col h-full min-h-[540px] rounded-xl overflow-hidden border border-white/10 bg-[#0b0f13]">
      {/* Casino Sub-Header */}
      <div className="shrink-0 bg-[#101620] border-b border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => selectView('lobby')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
              activeView === 'lobby'
                ? 'bg-[#d4af37] text-[#0b0f15]'
                : 'bg-[#17202d] text-[#e6c767] hover:bg-[#1f2b3c]'
            }`}
          >
            ล็อบบี้คาสิโน (ครบ 27 เกม)
          </button>

          {activeView !== 'lobby' &&
            categoryPeers.map((peer) => (
              <button
                key={peer.id}
                type="button"
                onClick={() => selectView(peer.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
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
          {cash < 200 && (
            <button
              type="button"
              onClick={onOpenEmergencyFunds}
              className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
            >
              เงินหมด! จำนำ/กู้เงิน
            </button>
          )}
        </div>
      </div>

      {/* VIP Salon Tier Selector + Real Odds & Session Telemetry Bar */}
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
                disabled={!unlocked}
                onClick={() => {
                  setTableTierId(tier.id);
                  soundEngine.playChip();
                }}
                title={tier.descTh}
                className={`px-2 py-1 rounded border font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#f4d778]'
                    : 'bg-[#121a26] border-white/10 text-[#94a3b8] hover:text-white'
                }`}
              >
                {tier.badge}
                {tier.compRebatePct > 0 ? ` · คืนยอด ${tier.compRebatePct}%` : ''}
              </button>
            );
          })}
          <span className="text-[#94a3b8] font-mono-num ml-1 hidden sm:inline">
            วงเงินโต๊ะ: {fmtMoney(currencyMode === 'THB' ? activeTier.minBetThb : Math.round(activeTier.minBetThb / 35))}–
            {fmtMoney(currencyMode === 'THB' ? activeTier.maxBetThb : Math.round(activeTier.maxBetThb / 35))}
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

      {/* Tilt Psychological Warning Banner (when chasing losses) */}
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

      {/* Provably Fair CSPRNG Verification Drawer */}
      {showFairness && (
        <div className="shrink-0 bg-[#0d1620] border-b border-emerald-500/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#cbd5e1]">
          <div className="flex flex-wrap items-center gap-3 font-mono-num">
            <span>
              Engine: <strong className="text-emerald-300">CSPRNG (crypto.getRandomValues)</strong>
            </span>
            <span>
              Server Hash: <strong className="text-amber-200">{pfState.serverSeedHash}</strong>
            </span>
            <span>
              Client Seed: <strong className="text-sky-300">{pfState.clientSeed}</strong>
            </span>
            <span>
              Nonce: <strong className="text-white">{pfState.nonce}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={handleRotateSeed}
            className="px-2.5 py-1 rounded bg-[#1b2738] border border-white/15 text-xs font-bold text-[#e6c767] hover:bg-[#243449] cursor-pointer"
          >
            เปลี่ยน Seed ใหม่
          </button>
        </div>
      )}

      {/* Arena holding all 27 verified casino games */}
      <div className="flex-1 felt-surface overflow-y-auto">
        {activeView === 'lobby' && <SalonLobby onSelectGame={(id) => selectView(id)} />}
        {activeView === 'baccarat' && (
          <BaccaratGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'slots' && (
          <SlotsGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'poker' && (
          <PokerGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'roulette' && (
          <RouletteGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'blackjack' && (
          <BlackjackGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'crazywheel' && (
          <CrazyWheelGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'crash' && (
          <CrashGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'sicbo' && (
          <SicBoGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'chickenroad' && (
          <ChickenRoadGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'balloon' && (
          <BalloonGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'icefishing' && (
          <IceFishingGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'coinflip' && (
          <CrazyCoinFlipGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {activeView === 'moneydrop' && (
          <MoneyDropGame bankroll={cash} onAdjustBankroll={handleAdjustCashTracked} onRecordRound={handleRecordAndRefresh} onActiveBetChange={handleActiveBetChange} />
        )}
        {(activeView === 'mines' || activeView === 'plinko' || activeView === 'penalty') && (
          <ArcadeMiniGames
            initialTab={activeView}
            bankroll={cash}
            onAdjustBankroll={handleAdjustCashTracked}
            onRecordRound={handleRecordAndRefresh}
            onActiveBetChange={handleActiveBetChange}
          />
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
            onAdjustBankroll={handleAdjustCashTracked}
            onRecordRound={handleRecordAndRefresh}
          />
        )}
        {(activeView === 'tower' || activeView === 'hilo' || activeView === 'wheelvip') && (
          <VipNewGames
            gameId={activeView as VipNewGameId}
            bankroll={cash}
            onAdjustBankroll={handleAdjustCashTracked}
            onRecordRound={handleRecordAndRefresh}
          />
        )}
      </div>
    </div>
  );
};
