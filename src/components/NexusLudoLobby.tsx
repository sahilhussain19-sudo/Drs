import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  Clock,
  Home,
  Radio,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Vibrate,
  Wallet,
  X,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';
import type { LudoLocalStats } from '../utils/ludoLocal';

export type NexusModeKey = 'quick' | 'regular' | 'turbo' | 'ninja' | 'cricket';
export type NexusBottomTab = 'home' | 'live' | 'tournament' | 'account';

export interface NexusMatchConfig {
  id: string;
  entry: number;
  prize: number;
  durationMin: number;
  modeKey: NexusModeKey;
  modeLabel: string;
  badgeLabel: string;
  maxPlayers: 2 | 4;
  initialWaitSec: number;
  initialPlayers: number;
}

interface MatchTier {
  entry: number;
  prize: number;
  waitSec: number;
  players: number;
}

const MATCH_TIERS: MatchTier[] = [
  { entry: 0, prize: 0, waitSec: 23, players: 10 },
  { entry: 3, prize: 5, waitSec: 71, players: 8 },
  { entry: 5, prize: 9, waitSec: 56, players: 4 },
  { entry: 10, prize: 18, waitSec: 178, players: 7 },
  { entry: 25, prize: 45, waitSec: 125, players: 5 },
  { entry: 50, prize: 90, waitSec: 72, players: 3 },
  { entry: 100, prize: 180, waitSec: 44, players: 5 },
  { entry: 250, prize: 450, waitSec: 141, players: 2 },
  { entry: 500, prize: 900, waitSec: 88, players: 4 },
  { entry: 1000, prize: 1800, waitSec: 34, players: 1 },
  { entry: 2000, prize: 3600, waitSec: 159, players: 3 },
  { entry: 3000, prize: 5400, waitSec: 104, players: 5 },
  { entry: 5000, prize: 9000, waitSec: 51, players: 2 },
  { entry: 10000, prize: 18000, waitSec: 177, players: 4 },
  { entry: 20000, prize: 36000, waitSec: 79, players: 2 },
  { entry: 30000, prize: 54000, waitSec: 148, players: 1 },
];

const TOURNAMENT_TIERS: MatchTier[] = [
  { entry: 0, prize: 0, waitSec: 42, players: 12 },
  { entry: 5, prize: 16, waitSec: 95, players: 9 },
  { entry: 10, prize: 32, waitSec: 132, players: 16 },
  { entry: 25, prize: 80, waitSec: 68, players: 11 },
  { entry: 50, prize: 160, waitSec: 154, players: 7 },
  { entry: 100, prize: 320, waitSec: 82, players: 6 },
  { entry: 250, prize: 800, waitSec: 118, players: 5 },
  { entry: 500, prize: 1600, waitSec: 164, players: 4 },
];

const MODE_META: Record<
  NexusModeKey,
  { label: string; chipText: string; badge: string; durationMin: number; headerTag: string }
> = {
  quick: {
    label: 'Quick · 5 min',
    chipText: 'QUICK',
    badge: 'Quick Ludo',
    durationMin: 5,
    headerTag: 'QUICK',
  },
  regular: {
    label: 'Regular · 8 min',
    chipText: 'REGULAR',
    badge: 'Regular Ludo',
    durationMin: 8,
    headerTag: 'REGULAR',
  },
  turbo: {
    label: 'Turbo',
    chipText: 'TURBO',
    badge: 'Turbo Ludo',
    durationMin: 3,
    headerTag: 'TURBO',
  },
  ninja: {
    label: 'Ninja',
    chipText: 'NINJA',
    badge: 'Ninja Ludo',
    durationMin: 4,
    headerTag: 'NINJA',
  },
  cricket: {
    label: 'Hand Cricket',
    chipText: 'CRICKET',
    badge: 'Hand Cricket',
    durationMin: 2,
    headerTag: '1v1 DUEL',
  },
};

function formatTimer(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function formatWalletPill(bal: number): string {
  const safe = Number.isFinite(bal) ? bal : 0;
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function MiniLudoIcon() {
  return (
    <span className="w-6 h-6 rounded-md bg-white border border-slate-200 shadow-sm grid grid-cols-2 grid-rows-2 p-[2px] gap-[1.5px] shrink-0">
      <span className="rounded-[2px] bg-[#ef4444]" />
      <span className="rounded-[2px] bg-[#22c55e]" />
      <span className="rounded-[2px] bg-[#3b82f6]" />
      <span className="rounded-[2px] bg-[#facc15]" />
    </span>
  );
}

interface HandCricketModalProps {
  entry: number;
  prize: number;
  onClose: () => void;
  onFinish: (didWin: boolean, runs: number, botRuns: number) => void;
}

function HandCricketDuelModal({ entry, prize, onClose, onFinish }: HandCricketModalProps) {
  const [ballsLeft, setBallsLeft] = useState(6);
  const [runs, setRuns] = useState(0);
  const [target, setTarget] = useState<number>(() => 12 + Math.floor(Math.random() * 14));
  const [lastPick, setLastPick] = useState<number | null>(null);
  const [botPick, setBotPick] = useState<number | null>(null);
  const [status, setStatus] = useState<string>('Target chase karo — 1 se 6 chuno!');
  const [ended, setEnded] = useState<'win' | 'loss' | 'draw' | null>(null);

  const playBall = (pick: number) => {
    if (ended) return;
    const bowl = 1 + Math.floor(Math.random() * 6);
    setLastPick(pick);
    setBotPick(bowl);

    if (pick === bowl) {
      setStatus(`OUT! Dono ne ${pick} chuna — Tumhara score ${runs}/${target - 1}`);
      setEnded('loss');
      onFinish(false, runs, target - 1);
      return;
    }

    const nextRuns = runs + pick;
    const nextBalls = ballsLeft - 1;
    setRuns(nextRuns);
    setBallsLeft(nextBalls);

    if (nextRuns >= target) {
      setStatus(`JEET GAYE! ${nextRuns} runs banakar target tod diya!`);
      setEnded('win');
      onFinish(true, nextRuns, target - 1);
      return;
    }

    if (nextBalls <= 0) {
      if (nextRuns === target - 1) {
        setStatus(`Match TIE! ${nextRuns} vs ${target - 1}`);
        setEnded('draw');
      } else {
        setStatus(`Over khatam! ${target - nextRuns} run se haar gaye.`);
        setEnded('loss');
        onFinish(false, nextRuns, target - 1);
      }
      return;
    }

    setStatus(`+${pick} Runs! ${target - nextRuns} runs chahiye (${nextBalls} balls left)`);
  };

  const resetMatch = () => {
    setBallsLeft(6);
    setRuns(0);
    setTarget(12 + Math.floor(Math.random() * 14));
    setLastPick(null);
    setBotPick(null);
    setStatus('Target chase karo — 1 se 6 chuno!');
    setEnded(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && ended) onClose();
      }}
    >
      <div className="w-full max-w-[360px] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden text-slate-900">
        <div className="px-4 py-3 bg-[#1e2e8f] text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold">Hand Cricket · 1 Over</h3>
            <p className="text-[11px] text-blue-100 tabular-nums">
              Entry: {entry === 0 ? 'FREE' : `₹${entry}`} · Prize: {prize === 0 ? 'FREE' : `₹${prize}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hand Cricket"
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-100 p-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Score</div>
              <div className="text-xl font-black text-slate-900 tabular-nums">{runs}</div>
            </div>
            <div className="rounded-xl bg-blue-50 p-2.5 border border-blue-200">
              <div className="text-[10px] font-bold text-blue-600 uppercase">Target</div>
              <div className="text-xl font-black text-[#1e2e8f] tabular-nums">{target}</div>
            </div>
            <div className="rounded-xl bg-slate-100 p-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Balls</div>
              <div className="text-xl font-black text-slate-900 tabular-nums">{ballsLeft}</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6 py-1">
            <div className="text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">You</div>
              <div className="w-12 h-12 mt-1 rounded-2xl bg-emerald-100 border border-emerald-300 grid place-items-center text-2xl font-black text-emerald-700 tabular-nums">
                {lastPick ?? '-'}
              </div>
            </div>
            <span className="text-xs font-black text-slate-400">VS</span>
            <div className="text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Bot</div>
              <div className="w-12 h-12 mt-1 rounded-2xl bg-rose-100 border border-rose-300 grid place-items-center text-2xl font-black text-rose-700 tabular-nums">
                {botPick ?? '-'}
              </div>
            </div>
          </div>

          <p
            className={`text-xs font-bold text-center px-3 py-2 rounded-xl ${
              ended === 'win'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : ended === 'loss'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-slate-100 text-slate-700'
            }`}
          >
            {status}
          </p>

          {!ended ? (
            <div className="grid grid-cols-6 gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => playBall(n)}
                  className="h-11 rounded-xl bg-[#16a34a] hover:bg-[#15803d] active:scale-95 text-white font-black text-base shadow transition"
                >
                  {n}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {entry === 0 && (
                <button
                  type="button"
                  onClick={resetMatch}
                  className="h-11 rounded-xl bg-[#1e2e8f] text-white font-bold text-xs active:scale-95 transition"
                >
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`h-11 rounded-xl bg-slate-200 text-slate-900 font-bold text-xs active:scale-95 transition ${
                  entry === 0 ? '' : 'col-span-2'
                }`}
              >
                Back to Matches
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface NexusLudoLobbyProps {
  balance: number;
  stats: LudoLocalStats;
  playerName: string;
  soundOn: boolean;
  vibrateOn: boolean;
  onBack: () => void;
  onOpenWallet?: () => void;
  onOpenRoyalHub: () => void;
  onToggleSound: () => void;
  onToggleVibrate: () => void;
  onSelectMatch: (config: NexusMatchConfig) => void;
  onStartPassNPlay: (mode: '2p' | '4p') => void;
  onRewardMatch: (amount: number, opts?: { incrementWin?: boolean; profitDelta?: number }) => void;
  onToast: (msg: string) => void;
}

export function NexusLudoLobby({
  balance,
  stats,
  playerName,
  soundOn,
  vibrateOn,
  onBack,
  onOpenWallet,
  onOpenRoyalHub,
  onToggleSound,
  onToggleVibrate,
  onSelectMatch,
  onStartPassNPlay,
  onRewardMatch,
  onToast,
}: NexusLudoLobbyProps) {
  const [selectedMode, setSelectedMode] = useState<NexusModeKey>('quick');
  const [activeTab, setActiveTab] = useState<NexusBottomTab>('live');
  const [tickSec, setTickSec] = useState(0);
  const [expandedPrizeId, setExpandedPrizeId] = useState<string | null>(null);
  const [activeCricket, setActiveCricket] = useState<{ entry: number; prize: number } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTickSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const matches = useMemo<NexusMatchConfig[]>(() => {
    const meta = MODE_META[selectedMode];
    const source = activeTab === 'tournament' ? TOURNAMENT_TIERS : MATCH_TIERS;
    const isTour = activeTab === 'tournament';
    return source.map((tier, idx) => ({
      id: `${isTour ? 'tour' : selectedMode}_${tier.entry}_${idx}`,
      entry: tier.entry,
      prize: tier.prize,
      durationMin: isTour ? 6 : meta.durationMin,
      modeKey: selectedMode,
      modeLabel: isTour ? 'Tournament Cup' : meta.label,
      badgeLabel: isTour ? '4P KNOCKOUT' : meta.badge,
      maxPlayers: isTour ? 4 : 2,
      initialWaitSec: tier.waitSec,
      initialPlayers: tier.players,
    }));
  }, [selectedMode, activeTab]);

  const handleJoinMatch = (m: NexusMatchConfig) => {
    if (m.entry > 0 && balance < m.entry) {
      onToast(`Balance kam hai! Entry ₹${m.entry} chahiye — pehle deposit karein.`);
      return;
    }

    if (m.modeKey === 'cricket' && activeTab === 'live') {
      if (m.entry > 0) {
        gameEngine.adjustUserBalance(-m.entry);
      }
      setActiveCricket({ entry: m.entry, prize: m.prize });
      return;
    }

    onSelectMatch(m);
  };

  return (
    <div className="min-h-screen w-full bg-[#eef2f6] text-slate-900 flex flex-col relative select-none">
      {/* TOP HEADER (Matches Reference Video) */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80 px-3.5 h-14 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(15,23,42,0.05)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Lobby"
            className="w-8 h-8 rounded-full hover:bg-slate-100 active:scale-95 transition grid place-items-center text-slate-800 shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-bold tracking-tight text-slate-900 truncate">
            Nexus Ludo
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenRoyalHub}
            title="Open Royal Ludo Hub"
            aria-label="Open Royal Ludo Hub"
            className="active:scale-90 transition"
          >
            <MiniLudoIcon />
          </button>

          <button
            type="button"
            onClick={onOpenWallet || (() => setActiveTab('account'))}
            className="h-9 px-3.5 rounded-full border-2 border-[#1f3b8a] bg-white text-[15px] font-extrabold text-slate-900 tabular-nums shadow-sm active:scale-95 transition"
          >
            {formatWalletPill(balance)}
          </button>
        </div>
      </header>

      {/* BODY */}
      {activeTab === 'account' ? (
        <main className="flex-1 px-3.5 py-4 pb-24 space-y-3.5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-[#1e2e8f] text-white text-lg font-black grid place-items-center shrink-0">
                {playerName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="text-base font-extrabold text-slate-900 truncate">{playerName}</div>
                <div className="text-xs font-medium text-slate-500">Nexus Ludo Player</div>
              </div>
            </div>
            {onOpenWallet && (
              <button
                type="button"
                onClick={onOpenWallet}
                className="h-9 px-3.5 rounded-full bg-[#16a34a] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition"
              >
                <Wallet className="w-3.5 h-3.5" />
                Wallet
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-sm">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Balance</div>
              <div className="text-base font-black text-slate-900 mt-1 tabular-nums">
                ₹{Math.floor(balance).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-sm">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Wins</div>
              <div className="text-base font-black text-emerald-600 mt-1 tabular-nums">
                {stats.wonCount}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-sm">
              <div className="text-[10.5px] font-bold text-slate-400 uppercase">Net P&amp;L</div>
              <div
                className={`text-base font-black mt-1 tabular-nums ${
                  stats.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {stats.profit >= 0 ? '+' : ''}₹{Math.floor(stats.profit).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm divide-y divide-slate-100">
            <button
              type="button"
              onClick={onToggleSound}
              className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <span className="inline-flex items-center gap-2.5">
                {soundOn ? (
                  <Volume2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                Dice &amp; Pawn Sound
              </span>
              <span
                className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                  soundOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {soundOn ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleVibrate}
              className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <span className="inline-flex items-center gap-2.5">
                <Vibrate className="w-4 h-4 text-blue-600" />
                Turn Vibration
              </span>
              <span
                className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                  vibrateOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {vibrateOn ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onStartPassNPlay('2p')}
              className="h-12 rounded-2xl bg-[#1e2e8f] text-white text-xs font-extrabold shadow-sm active:scale-95 transition"
            >
              Pass N Play (2P)
            </button>
            <button
              type="button"
              onClick={onOpenRoyalHub}
              className="h-12 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-extrabold shadow-sm active:scale-95 transition"
            >
              Royal Ludo Hub
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col pb-24">
          {/* MODE FILTER STRIP (Matches Reference Video) */}
          {activeTab === 'live' && (
            <div className="bg-white border-b border-slate-200/70 px-3 pt-3 pb-3.5 space-y-2.5">
              {/* Row 1: Quick · 5 min | Regular · 8 min */}
              <div className="flex items-center justify-center gap-2.5">
                {(['quick', 'regular'] as NexusModeKey[]).map((key) => {
                  const active = selectedMode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedMode(key)}
                      className={`h-10 px-5 rounded-xl text-[14.5px] font-bold transition active:scale-95 whitespace-nowrap ${
                        active
                          ? 'bg-[#223596] text-white shadow-[0_4px_12px_rgba(34,53,150,0.3)]'
                          : 'bg-white text-slate-900 border border-slate-200 shadow-sm hover:bg-slate-50'
                      }`}
                    >
                      {MODE_META[key].label}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Turbo | Ninja | Hand Cricket */}
              <div className="flex items-center justify-center gap-2">
                {(['turbo', 'ninja', 'cricket'] as NexusModeKey[]).map((key) => {
                  const active = selectedMode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedMode(key)}
                      className={`h-9 px-4 rounded-xl text-[13.5px] font-bold transition active:scale-95 whitespace-nowrap ${
                        active
                          ? 'bg-[#223596] text-white shadow-[0_3px_10px_rgba(34,53,150,0.28)]'
                          : 'bg-white text-slate-900 border border-slate-200 shadow-sm hover:bg-slate-50'
                      }`}
                    >
                      {MODE_META[key].label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION TITLE ROW */}
          <div className="px-3.5 pt-3.5 pb-2.5 flex items-center justify-between">
            <h2 className="text-[12.5px] font-bold tracking-[0.06em] uppercase text-slate-500">
              {activeTab === 'tournament' ? 'KNOCKOUT TOURNAMENTS' : 'AVAILABLE MATCHES'}
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-[10.5px] font-extrabold tracking-wide text-[#1e2e8f] shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />
              LIVE NOW
            </span>
          </div>

          {/* MATCH CARDS LIST */}
          <div className="px-3 space-y-3">
            {matches.map((m, idx) => {
              const cycleSec = m.initialWaitSec + 180;
              const remaining = (m.initialWaitSec - (tickSec % cycleSec) + cycleSec) % cycleSec || 18;
              const liveCount = m.initialPlayers + ((Math.floor(tickSec / 7) + idx) % 3);
              const isExpanded = expandedPrizeId === m.id;
              const modeTag = activeTab === 'tournament' ? '4P CUP' : MODE_META[selectedMode].headerTag;

              return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_3px_12px_rgba(15,23,42,0.05)] overflow-hidden"
                >
                  {/* Card Top Bar */}
                  <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 text-[11.5px] font-extrabold text-slate-800">
                    <span className="inline-flex items-center gap-1 text-slate-700 tabular-nums shrink-0">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>{liveCount}</span>
                      <span className="text-slate-400 font-bold">+</span>
                    </span>

                    <span className="text-[11px] font-extrabold tracking-[0.03em] text-slate-800 text-center truncate">
                      {m.maxPlayers === 4 ? '4 PLAYERS · 1 WINNER' : '2 PLAYERS · 1 WINNER'}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-700 shrink-0">
                      <span>{modeTag}</span>
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                  </div>

                  {/* Card Main Row: PRIZE POOL | TIMER | ENTRY */}
                  <div className="px-3.5 pt-1 pb-3.5 grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                    {/* PRIZE POOL */}
                    <div>
                      <div className="text-[9.5px] font-bold tracking-[0.04em] uppercase text-slate-400 mb-1">
                        PRIZE POOL
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedPrizeId(isExpanded ? null : m.id)}
                        className="w-full h-10 rounded-xl bg-[#f1f5f9] hover:bg-slate-200/75 px-3 flex items-center justify-center gap-1 text-[16px] font-black text-slate-900 tabular-nums transition"
                      >
                        <span>{m.prize === 0 ? 'FREE' : m.prize}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* COUNTDOWN TIMER */}
                    <div className="pb-1">
                      <div className="h-8 px-2.5 rounded-full bg-[#f8fafc] border border-slate-200/70 flex items-center gap-1.5 text-[11.5px] font-extrabold text-slate-800 tabular-nums whitespace-nowrap">
                        <span className="w-4 h-4 rounded-full bg-rose-50 text-rose-500 grid place-items-center">
                          <Clock className="w-3 h-3" />
                        </span>
                        <span>{formatTimer(remaining)}</span>
                      </div>
                    </div>

                    {/* ENTRY BUTTON */}
                    <div>
                      <div className="text-[9.5px] font-bold tracking-[0.04em] uppercase text-slate-400 mb-1 text-center">
                        ENTRY
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoinMatch(m)}
                        className="w-full h-10 rounded-full bg-gradient-to-b from-[#1ad157] to-[#11a843] hover:brightness-105 active:scale-95 text-white text-[15.5px] font-extrabold shadow-[0_4px_10px_rgba(22,163,74,0.3)] transition tabular-nums"
                      >
                        {m.entry === 0 ? 'Free' : m.entry}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Prize Breakdown */}
                  {isExpanded && (
                    <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                      <span>Rank 1 Winner</span>
                      <span className="font-extrabold text-emerald-700 tabular-nums">
                        {m.prize === 0 ? 'Practice Match' : `₹${m.prize}`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* BOTTOM 4-TAB NAVIGATION (Matches Reference Video) */}
      <nav
        aria-label="Nexus Ludo navigation"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white border-t border-slate-200 px-2 py-2 grid grid-cols-4 gap-1 shadow-[0_-4px_18px_rgba(15,23,42,0.06)]"
      >
        <button
          type="button"
          onClick={onOpenRoyalHub}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-slate-500 hover:text-slate-800 transition"
        >
          <Home className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-extrabold tracking-wide">HOME</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeTab === 'live'
              ? 'bg-[#e6f9ed] text-[#119c42]'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Radio className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-extrabold tracking-wide">LIVE</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tournament')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeTab === 'tournament'
              ? 'bg-[#e6f9ed] text-[#119c42]'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Trophy className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-extrabold tracking-wide">TOURNAMENT</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition ${
            activeTab === 'account'
              ? 'bg-[#e6f9ed] text-[#119c42]'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="w-[19px] h-[19px]" />
          <span className="text-[10px] font-extrabold tracking-wide">MY ACCOUNT</span>
        </button>
      </nav>

      {/* WORKING HAND CRICKET MINI-MATCH MODAL */}
      {activeCricket && (
        <HandCricketDuelModal
          entry={activeCricket.entry}
          prize={activeCricket.prize}
          onClose={() => setActiveCricket(null)}
          onFinish={(didWin) => {
            if (didWin) {
              onRewardMatch(activeCricket.prize, {
                incrementWin: true,
                profitDelta: activeCricket.prize - activeCricket.entry,
              });
              onToast(
                activeCricket.prize > 0
                  ? `Hand Cricket jeet gaye! +₹${activeCricket.prize}`
                  : 'Hand Cricket jeet gaye!'
              );
            } else if (activeCricket.entry > 0) {
              onRewardMatch(0, { profitDelta: -activeCricket.entry });
            }
          }}
        />
      )}
    </div>
  );
}
