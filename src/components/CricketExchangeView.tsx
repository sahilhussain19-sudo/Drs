import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  RotateCw,
  Settings,
  Info,
  X,
  Lock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Minus,
  Users,
  Coins,
} from 'lucide-react';
import { exchangeEngine, getRoleLabel } from '../services/exchangeEngine';
import { BetSide, CricketMatch, ExchangeMarketType } from '../types/exchange';

interface CricketExchangeViewProps {
  onBack: () => void;
  onOpenHierarchy: () => void;
}

type CategoryTab = 'ALL' | 'POPULAR' | 'MATCH_ODDS' | 'TIED_MATCH' | 'BOOKMAKER' | 'FANCY';

interface InlineSlip {
  rowKey: string; // e.g. "mo-m_ind_aus-ind" or "fancy-m_ind_aus-f_ind_15"
  matchId: string;
  matchTitle: string;
  marketType: ExchangeMarketType;
  runnerId?: string;
  fancyId?: string;
  selectionName: string;
  side: BetSide;
  odds: number;
  stake: string;
}

const STAKE_PRESETS = [100, 200, 500, 5000, 10000, 25000, 50000, 100000];

const CATEGORY_PILLS: { id: CategoryTab; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'POPULAR', label: 'Popular' },
  { id: 'MATCH_ODDS', label: 'Match Odds' },
  { id: 'TIED_MATCH', label: 'Tied Match' },
  { id: 'BOOKMAKER', label: 'Bookmaker' },
  { id: 'FANCY', label: 'Fancy' },
];

function fmtVolume(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(Math.round(n));
}

function fmtAmount(n: number): string {
  return Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const CricketExchangeView: React.FC<CricketExchangeViewProps> = ({
  onBack,
  onOpenHierarchy,
}) => {
  const [, setTick] = useState(0);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    exchangeEngine.matches[0]?.id || 'm_ind_aus'
  );
  const [category, setCategory] = useState<CategoryTab>('ALL');
  const [slip, setSlip] = useState<InlineSlip | null>(null);
  const [delayLeft, setDelayLeft] = useState<number>(0);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [showBetsModal, setShowBetsModal] = useState<boolean>(false);
  const [betsTab, setBetsTab] = useState<'OPEN' | 'SETTLED'>('OPEN');
  const [showIdPicker, setShowIdPicker] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delayTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const unsub = exchangeEngine.subscribe(() => setTick((t) => t + 1));
    const releaseFeed = exchangeEngine.retainFeed();
    return () => {
      unsub();
      releaseFeed();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (delayTimer.current) clearInterval(delayTimer.current);
    };
  }, []);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  const activeAccount = exchangeEngine.getActiveAccount();
  const match: CricketMatch =
    exchangeEngine.matches.find((m) => m.id === selectedMatchId) || exchangeEngine.matches[0];

  const isBallRunning = Boolean(match?.ballRunningUntil && match.ballRunningUntil > Date.now());
  const isMarketSuspended = !match || match.status !== 'LIVE' || isBallRunning;

  const book = match ? exchangeEngine.calculateMatchBook(activeAccount.id, match.id) : [];

  const relevantUserIds =
    activeAccount.role === 'USER'
      ? new Set([activeAccount.id])
      : new Set(exchangeEngine.getDownlineUsers(activeAccount.id).map((u) => u.id));

  const openBetsCount = exchangeEngine.bets.filter(
    (b) => relevantUserIds.has(b.userId) && b.status === 'OPEN'
  ).length;

  const visibleBets = exchangeEngine.bets.filter(
    (b) =>
      relevantUserIds.has(b.userId) &&
      (betsTab === 'OPEN' ? b.status === 'OPEN' : b.status !== 'OPEN')
  );

  const totalMatched = match
    ? match.runners.reduce((acc, r) => acc + r.backSize + r.laySize, 0) * 140
    : 0;

  // Compute live projected runner P/L while typing stake in inline slip
  const getProjectedPL = (runnerId: string, basePos: number): number | null => {
    if (!slip || slip.marketType !== 'MATCH_ODDS' || slip.matchId !== match?.id) return null;
    const stakeNum = Math.max(0, Number(slip.stake) || 0);
    if (stakeNum <= 0) return null;
    const profit = stakeNum * (slip.odds - 1);
    const delta =
      slip.side === 'BACK'
        ? slip.runnerId === runnerId
          ? profit
          : -stakeNum
        : slip.runnerId === runnerId
          ? -profit
          : stakeNum;
    const effectiveDelta =
      activeAccount.role === 'USER' ? delta : -delta * (activeAccount.partnershipPercent / 100);
    return basePos + effectiveDelta;
  };

  const openInlineSlip = (next: Omit<InlineSlip, 'stake'>) => {
    if (isMatching) return;
    if (isMarketSuspended) {
      showToast('Market abhi suspended hai', 'err');
      return;
    }
    // Toggle closed if tapping the exact same odds cell again
    if (
      slip &&
      slip.rowKey === next.rowKey &&
      slip.side === next.side &&
      slip.marketType === next.marketType
    ) {
      setSlip(null);
      return;
    }
    setSlip({
      ...next,
      stake: slip?.stake || '500',
    });
    setDelayLeft(0);
  };

  const adjustOdds = (delta: number) => {
    if (!slip || isMatching) return;
    if (slip.marketType === 'MATCH_ODDS') {
      const nextOdds = Math.max(1.01, Math.min(20, Math.round((slip.odds + delta) * 100) / 100));
      setSlip({ ...slip, odds: nextOdds });
    } else {
      const nextLine = Math.max(1, Math.round(slip.odds + delta));
      setSlip({ ...slip, odds: nextLine });
    }
  };

  const adjustStake = (delta: number) => {
    if (!slip || isMatching) return;
    const current = Math.max(0, Number(slip.stake) || 0);
    const next = Math.max(0, Math.round(current + delta));
    setSlip({ ...slip, stake: String(next) });
  };

  const handlePlaceBet = () => {
    if (!slip || isMatching) return;
    if (activeAccount.role !== 'USER') {
      showToast('Bet lagane ke liye Player/Client ID select karein', 'err');
      setShowIdPicker(true);
      return;
    }
    const stakeVal = Math.max(0, Number(slip.stake) || 0);
    if (stakeVal < 100) {
      showToast('Minimum stake 100 points hai', 'err');
      return;
    }
    const liability =
      slip.marketType === 'MATCH_ODDS' && slip.side === 'LAY'
        ? stakeVal * (slip.odds - 1)
        : stakeVal;
    if (liability > activeAccount.balance) {
      showToast(`Available balance kam hai (Need ${Math.round(liability).toLocaleString('en-IN')})`, 'err');
      return;
    }

    const delaySec = Math.max(0, Math.min(8, exchangeEngine.config.betDelaySeconds || 3));
    const submitBet = () => {
      const res = exchangeEngine.placeCricketBet({
        userId: activeAccount.id,
        matchId: slip.matchId,
        marketType: slip.marketType,
        runnerId: slip.runnerId,
        fancyId: slip.fancyId,
        side: slip.side,
        requestedOdds: slip.odds,
        stake: stakeVal,
      });
      setIsMatching(false);
      showToast(res.message, res.success ? 'ok' : 'err');
      if (res.success) setSlip(null);
    };

    if (delaySec === 0) {
      submitBet();
      return;
    }

    setIsMatching(true);
    setDelayLeft(delaySec);
    if (delayTimer.current) clearInterval(delayTimer.current);

    let left = delaySec;
    delayTimer.current = setInterval(() => {
      left -= 1;
      setDelayLeft(Math.max(0, left));
      if (left <= 0) {
        if (delayTimer.current) clearInterval(delayTimer.current);
        submitBet();
      }
    }, 1000);
  };

  const renderInlineBetSlip = () => {
    if (!slip) return null;
    const isBack = slip.side === 'BACK' || slip.side === 'YES';
    const stakeVal = Math.max(0, Number(slip.stake) || 0);
    const estProfit =
      slip.marketType === 'MATCH_ODDS'
        ? isBack
          ? stakeVal * (slip.odds - 1)
          : stakeVal
        : stakeVal;
    const estLiability =
      slip.marketType === 'MATCH_ODDS'
        ? isBack
          ? stakeVal
          : stakeVal * (slip.odds - 1)
        : stakeVal;

    return (
      <div
        className={`p-2.5 border-t border-b transition-colors ${
          isBack
            ? 'bg-[#e3f1fb] border-[#8ec6ef]'
            : 'bg-[#fde7ec] border-[#f4a5b7]'
        }`}
      >
        {/* Dual Odds & Stake Steppers matching reference screenshot */}
        <div className="grid grid-cols-2 gap-2 mb-2.5">
          {/* Odds Stepper */}
          <div className="flex items-stretch h-10 rounded-md overflow-hidden border border-[#cbd5e1] bg-white shadow-xs">
            <button
              type="button"
              disabled={isMatching}
              onClick={() => adjustOdds(slip.marketType === 'MATCH_ODDS' ? -0.01 : -1)}
              className="w-10 bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#1e4b8f] flex items-center justify-center border-r border-[#cbd5e1] active:scale-95 cursor-pointer disabled:opacity-50"
              aria-label="Decrease odds"
            >
              <Minus className="w-4 h-4 stroke-[2.8]" />
            </button>
            <div className="flex-1 flex flex-col items-center justify-center px-1">
              <span className="text-[15px] font-black font-mono text-[#0f172a] tabular-nums leading-none">
                {slip.marketType === 'MATCH_ODDS' ? slip.odds.toFixed(2) : slip.odds}
              </span>
            </div>
            <button
              type="button"
              disabled={isMatching}
              onClick={() => adjustOdds(slip.marketType === 'MATCH_ODDS' ? 0.01 : 1)}
              className="w-10 bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#1e4b8f] flex items-center justify-center border-l border-[#cbd5e1] active:scale-95 cursor-pointer disabled:opacity-50"
              aria-label="Increase odds"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
            </button>
          </div>

          {/* Stake Stepper */}
          <div className="flex items-stretch h-10 rounded-md overflow-hidden border border-[#cbd5e1] bg-white shadow-xs">
            <button
              type="button"
              disabled={isMatching}
              onClick={() => adjustStake(-100)}
              className="w-10 bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#1e4b8f] flex items-center justify-center border-r border-[#cbd5e1] active:scale-95 cursor-pointer disabled:opacity-50"
              aria-label="Decrease stake"
            >
              <Minus className="w-4 h-4 stroke-[2.8]" />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              disabled={isMatching}
              value={slip.stake}
              onChange={(e) => setSlip({ ...slip, stake: e.target.value })}
              className="w-full min-w-0 text-center text-[15px] font-black font-mono text-[#0f172a] bg-white outline-none tabular-nums"
              aria-label="Bet stake"
            />
            <button
              type="button"
              disabled={isMatching}
              onClick={() => adjustStake(100)}
              className="w-10 bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#1e4b8f] flex items-center justify-center border-l border-[#cbd5e1] active:scale-95 cursor-pointer disabled:opacity-50"
              aria-label="Increase stake"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
            </button>
          </div>
        </div>

        {/* 4x2 White Stake Preset Grid */}
        <div className="grid grid-cols-4 gap-1.5 mb-2">
          {STAKE_PRESETS.map((amt) => {
            const active = Number(slip.stake) === amt;
            return (
              <button
                key={amt}
                type="button"
                disabled={isMatching}
                onClick={() => setSlip({ ...slip, stake: String(amt) })}
                className={`h-9 rounded-md border text-[13px] font-bold font-mono tabular-nums transition active:scale-95 cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#1e2c3a] border-[#1e2c3a] text-white'
                    : 'bg-white border-[#334155]/60 text-[#0f172a] hover:bg-slate-50'
                }`}
              >
                {amt}
              </button>
            );
          })}
        </div>

        {/* Compact Live Profit / Liability Preview */}
        <div className="flex items-center justify-between text-[11px] font-mono font-bold px-1 mb-2">
          <span className="text-[#0f766e]">
            Profit: +{fmtAmount(estProfit)}
          </span>
          <span className="text-[#be123c]">
            Liability: -{fmtAmount(estLiability)}
          </span>
        </div>

        {/* Cancel / Place Bet Action Row */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isMatching}
            onClick={() => setSlip(null)}
            className="h-10 rounded-md bg-white border border-[#334155]/70 text-[#0f172a] font-black text-[13.5px] active:scale-95 transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isMatching}
            onClick={handlePlaceBet}
            className="h-10 rounded-md bg-[#1f2e3d] hover:bg-[#14202c] text-white font-black text-[13.5px] active:scale-95 transition cursor-pointer disabled:opacity-80"
          >
            {isMatching ? `Placing (${delayLeft}s)...` : 'Place Bet'}
          </button>
        </div>
      </div>
    );
  };

  const showMatchOdds =
    category === 'ALL' || category === 'POPULAR' || category === 'MATCH_ODDS';
  const showBookmaker =
    category === 'ALL' || category === 'POPULAR' || category === 'BOOKMAKER';
  const showTiedMatch = category === 'ALL' || category === 'TIED_MATCH';
  const showFancy = category === 'ALL' || category === 'POPULAR' || category === 'FANCY';

  return (
    <div className="min-h-screen bg-[#0c1118] text-slate-100 pb-24">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[130] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xl whitespace-nowrap ${
            toast.type === 'ok'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-rose-500 text-white'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* 1. DREAM444-STYLE TOP HEADER */}
      <header className="sticky top-0 z-40 bg-[#05070b] border-b border-white/10 px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onBack}
            className="w-8 h-8 rounded-lg bg-[#141a24] border border-white/15 flex items-center justify-center text-white active:scale-95 cursor-pointer"
            aria-label="Back to lobby"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowBetsModal(true)}
            className="h-8 px-2.5 rounded-lg bg-[#141a24] border border-white/30 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer"
          >
            <Coins className="w-3.5 h-3.5 text-amber-300" />
            <span>Bets</span>
            {openBetsCount > 0 && (
              <span className="px-1 rounded bg-amber-400 text-slate-950 text-[9.5px] font-black leading-tight">
                {openBetsCount}
              </span>
            )}
          </button>
        </div>

        {/* Main PTI & Exposure */}
        <button
          onClick={() => setShowIdPicker(true)}
          className="text-right leading-tight min-w-0 cursor-pointer active:opacity-80"
          title="Switch Active Demo ID"
        >
          <div className="text-[11.5px] font-black text-white font-mono tabular-nums truncate">
            Main PTI {activeAccount.balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] font-bold text-slate-200 font-mono tabular-nums">
            Exposure{' '}
            <span className="text-[#ff4d6d]">
              ({activeAccount.exposure.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
            </span>
          </div>
        </button>

        {/* Refresh + IDs/Settings */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              setIsSpinning(true);
              setTimeout(() => setIsSpinning(false), 500);
            }}
            className="w-8 h-8 rounded-lg bg-[#141a24] border border-white/15 flex items-center justify-center text-white active:scale-95 cursor-pointer"
            aria-label="Refresh odds"
          >
            <RotateCw className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={onOpenHierarchy}
            className="w-8 h-8 rounded-lg bg-[#141a24] border border-amber-400/40 flex items-center justify-center text-amber-300 active:scale-95 cursor-pointer"
            aria-label="Open Super/Master/Agent IDs"
            title="ID Hierarchy & Ledger"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Non-User Info Bar */}
      {activeAccount.role !== 'USER' && (
        <div className="bg-[#1e293b] border-b border-amber-400/30 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-amber-200 truncate">
            <b>@{activeAccount.username}</b> ({getRoleLabel(activeAccount.role)}) • View/Book mode
          </span>
          <button
            onClick={() => exchangeEngine.switchActiveAccount('acc_user1')}
            className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px] shrink-0 cursor-pointer"
          >
            Switch Player
          </button>
        </div>
      )}

      {/* Match Switcher Strip (compact) */}
      <div className="bg-[#101826] px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-auto border-b border-white/[0.06]">
        {exchangeEngine.matches.map((m) => {
          const active = m.id === match?.id;
          return (
            <button
              key={m.id}
              onClick={() => {
                setSelectedMatchId(m.id);
                setSlip(null);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-left shrink-0 border transition cursor-pointer ${
                active
                  ? 'bg-[#1f324a] border-amber-400/70 text-white'
                  : 'bg-[#0b111b] border-white/10 text-slate-300'
              }`}
            >
              <div className="text-[10.5px] font-black whitespace-nowrap flex items-center gap-1">
                {m.status === 'LIVE' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {m.title}
              </div>
              <div className="text-[9.5px] font-mono text-amber-300">{m.scoreLine}</div>
            </button>
          );
        })}
      </div>

      {/* 2. CATEGORY FILTER PILLS (Exact Dream444 Gold Active Pill) */}
      <div className="bg-white px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-auto border-b border-slate-200">
        {CATEGORY_PILLS.map((pill) => {
          const active = category === pill.id;
          return (
            <button
              key={pill.id}
              onClick={() => setCategory(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold whitespace-nowrap shrink-0 border transition active:scale-95 cursor-pointer ${
                active
                  ? 'bg-[#f5b027] border-[#b45309] text-[#0f172a] shadow-sm'
                  : 'bg-[#263544] border-[#1e293b] text-white'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* 3. EXCHANGE MARKET CARDS (Crisp White Exchange UI with Inline Back/Lay Slip) */}
      <div className="bg-[#edf1f5] min-h-[70vh] p-2 space-y-3 text-[#0f172a]">
        {/* Ball Running / Wicket Banner */}
        {isBallRunning && (
          <div className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-black text-center shadow">
            WICKET! Ball Running — Market Suspended
          </div>
        )}

        {/* MATCH ODDS CARD */}
        {match && showMatchOdds && (
          <div className="bg-white rounded-lg shadow-sm border border-[#cbd5e1] overflow-hidden">
            {/* Dark Tab Header + Cash Out Pill + Matched Volume */}
            <div className="flex items-center justify-between px-2 pt-1.5 pb-1 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="inline-flex items-center gap-1.5 bg-[#243647] text-white text-[12px] font-black px-3 py-1.5 rounded-t-xl rounded-br-sm -mb-1">
                  <span>Match Odds</span>
                  <Info className="w-3.5 h-3.5 opacity-85" />
                </div>
                <span className="inline-flex items-center gap-1 bg-white border border-slate-200 px-2 py-0.5 rounded text-[11px] font-bold text-[#0f172a] shadow-2xs shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#f5b027] flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-black" />
                  </span>
                  <span>Cash Out</span>
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#1e293b] font-mono shrink-0">
                Matched ₹{fmtVolume(totalMatched)}
              </span>
            </div>

            {/* Min/Max + Back / Lay Column Header */}
            <div className="grid grid-cols-12 items-stretch border-t border-b border-[#cbd5e1]">
              <div className="col-span-7 bg-[#d8e6ed] px-2.5 py-1.5 flex items-center text-[11px] font-extrabold text-[#1e3a5f]">
                Min/Max &nbsp;100-100000
              </div>
              <div className="col-span-5 grid grid-cols-2 text-center text-[12px] font-black text-[#0f172a]">
                <div className="bg-[#72bbef] py-1.5 border-l border-white/60">Back</div>
                <div className="bg-[#faa9ba] py-1.5 border-l border-white/60">Lay</div>
              </div>
            </div>

            {/* Runner Rows */}
            <div className="relative divide-y divide-[#d8e0e8]">
              {match.runners.map((r) => {
                const rowKey = `mo-${match.id}-${r.id}`;
                const basePos = book.find((b) => b.runnerId === r.id)?.netPosition ?? 0;
                const projectedPos = getProjectedPL(r.id, basePos);
                const isRowOpen = slip?.rowKey === rowKey;
                const isBackSelected = isRowOpen && slip?.side === 'BACK';
                const isLaySelected = isRowOpen && slip?.side === 'LAY';

                return (
                  <div key={r.id}>
                    <div className="grid grid-cols-12 items-stretch bg-white min-h-[54px]">
                      {/* Runner Name & Live P/L */}
                      <div className="col-span-7 px-2.5 py-1.5 flex flex-col justify-center min-w-0">
                        <span className="text-[13.5px] font-black text-[#0f172a] truncate leading-tight">
                          {r.name}
                        </span>
                        <div className="flex items-center gap-1.5 text-[11.5px] font-mono font-bold leading-tight mt-0.5 tabular-nums">
                          {basePos !== 0 && (
                            <span className={basePos >= 0 ? 'text-[#059669]' : 'text-[#be123c]'}>
                              {basePos >= 0 ? fmtAmount(basePos) : `(${fmtAmount(basePos)})`}
                            </span>
                          )}
                          {projectedPos !== null && (
                            <span className={projectedPos >= 0 ? 'text-[#059669]' : 'text-[#be123c]'}>
                              {basePos !== 0 ? '→ ' : ''}
                              {projectedPos >= 0
                                ? `+${fmtAmount(projectedPos)}`
                                : `(${fmtAmount(projectedPos)})`}
                            </span>
                          )}
                          {basePos === 0 && projectedPos === null && (
                            <span className="text-[#94a3b8] text-[10.5px]">(0.00)</span>
                          )}
                        </div>
                      </div>

                      {/* Back / Lay Odds Boxes */}
                      <div className="col-span-5 grid grid-cols-2">
                        <button
                          type="button"
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'MATCH_ODDS',
                              runnerId: r.id,
                              selectionName: r.name,
                              side: 'BACK',
                              odds: r.back,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 transition active:brightness-95 cursor-pointer ${
                            isBackSelected
                              ? 'bg-[#2a97eb] ring-2 ring-inset ring-[#0f3d6e]'
                              : 'bg-[#72bbef] hover:bg-[#5eb0ec]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight tabular-nums">
                            {r.back.toFixed(2)}
                          </span>
                          <span className="text-[10.5px] font-bold font-mono text-[#1e293b] leading-tight tabular-nums">
                            {fmtVolume(r.backSize)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'MATCH_ODDS',
                              runnerId: r.id,
                              selectionName: r.name,
                              side: 'LAY',
                              odds: r.lay,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 transition active:brightness-95 cursor-pointer ${
                            isLaySelected
                              ? 'bg-[#f46484] ring-2 ring-inset ring-[#7a102a]'
                              : 'bg-[#faa9ba] hover:bg-[#f792a8]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight tabular-nums">
                            {r.lay.toFixed(2)}
                          </span>
                          <span className="text-[10.5px] font-bold font-mono text-[#1e293b] leading-tight tabular-nums">
                            {fmtVolume(r.laySize)}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* INLINE BET SLIP RIGHT BELOW SELECTED RUNNER */}
                    {isRowOpen && renderInlineBetSlip()}
                  </div>
                );
              })}

              {isMarketSuspended && (
                <div className="absolute inset-0 bg-white/80 backdrop-blur-[1px] flex items-center justify-center gap-1.5 z-10">
                  <Lock className="w-4 h-4 text-[#be123c]" />
                  <span className="text-xs font-black tracking-widest text-[#be123c]">
                    {match.status === 'SETTLED' ? 'SETTLED' : 'SUSPENDED'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* BOOKMAKER CARD */}
        {match && showBookmaker && (
          <div className="bg-white rounded-lg shadow-sm border border-[#cbd5e1] overflow-hidden">
            <div className="flex items-center justify-between px-2 pt-1.5 pb-1 bg-white">
              <div className="inline-flex items-center gap-1.5 bg-[#243647] text-white text-[12px] font-black px-3 py-1.5 rounded-t-xl rounded-br-sm -mb-1">
                <span>Bookmaker</span>
                <span className="text-[9.5px] bg-[#f5b027] text-slate-950 px-1.5 rounded font-black">
                  0% Comm
                </span>
              </div>
              <span className="text-[10.5px] font-bold text-[#475569] font-mono">
                {match.scoreLine}
              </span>
            </div>

            <div className="grid grid-cols-12 items-stretch border-t border-b border-[#cbd5e1]">
              <div className="col-span-7 bg-[#d8e6ed] px-2.5 py-1.5 text-[11px] font-extrabold text-[#1e3a5f]">
                Min/Max &nbsp;100-50000
              </div>
              <div className="col-span-5 grid grid-cols-2 text-center text-[12px] font-black text-[#0f172a]">
                <div className="bg-[#72bbef] py-1.5 border-l border-white/60">Back</div>
                <div className="bg-[#faa9ba] py-1.5 border-l border-white/60">Lay</div>
              </div>
            </div>

            <div className="relative divide-y divide-[#d8e0e8]">
              {match.runners.map((r) => {
                const rowKey = `bm-${match.id}-${r.id}`;
                const bmBack = Math.max(1.02, Math.round((r.back - 0.01) * 100) / 100);
                const bmLay = Math.max(bmBack + 0.02, Math.round((r.lay + 0.01) * 100) / 100);
                const isRowOpen = slip?.rowKey === rowKey;

                return (
                  <div key={r.id}>
                    <div className="grid grid-cols-12 items-stretch min-h-[50px]">
                      <div className="col-span-7 px-2.5 flex items-center text-[13px] font-black text-[#0f172a] truncate">
                        {r.name}
                      </div>
                      <div className="col-span-5 grid grid-cols-2">
                        <button
                          type="button"
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'MATCH_ODDS',
                              runnerId: r.id,
                              selectionName: `${r.name} (BM)`,
                              side: 'BACK',
                              odds: bmBack,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 cursor-pointer ${
                            isRowOpen && slip?.side === 'BACK'
                              ? 'bg-[#2a97eb] ring-2 ring-inset ring-[#0f3d6e]'
                              : 'bg-[#72bbef]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight">
                            {Math.round((bmBack - 1) * 100)}
                          </span>
                          <span className="text-[9.5px] font-mono text-[#1e293b]">
                            ({bmBack.toFixed(2)})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'MATCH_ODDS',
                              runnerId: r.id,
                              selectionName: `${r.name} (BM)`,
                              side: 'LAY',
                              odds: bmLay,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 cursor-pointer ${
                            isRowOpen && slip?.side === 'LAY'
                              ? 'bg-[#f46484] ring-2 ring-inset ring-[#7a102a]'
                              : 'bg-[#faa9ba]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight">
                            {Math.round((bmLay - 1) * 100)}
                          </span>
                          <span className="text-[9.5px] font-mono text-[#1e293b]">
                            ({bmLay.toFixed(2)})
                          </span>
                        </button>
                      </div>
                    </div>
                    {isRowOpen && renderInlineBetSlip()}
                  </div>
                );
              })}

              {isMarketSuspended && (
                <div className="absolute inset-0 bg-white/80 flex items-center justify-center gap-1.5 z-10">
                  <Lock className="w-4 h-4 text-[#be123c]" />
                  <span className="text-xs font-black tracking-widest text-[#be123c]">SUSPENDED</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TIED MATCH PREVIEW */}
        {match && showTiedMatch && (
          <div className="bg-white rounded-lg shadow-sm border border-[#cbd5e1] overflow-hidden">
            <div className="flex items-center justify-between px-2 pt-1.5 pb-1 bg-white">
              <div className="inline-flex items-center gap-1.5 bg-[#243647] text-white text-[12px] font-black px-3 py-1.5 rounded-t-xl rounded-br-sm -mb-1">
                <span>Tied Match</span>
                <Info className="w-3.5 h-3.5 opacity-85" />
              </div>
              <span className="text-[10.5px] font-bold text-[#64748b] font-mono">
                Demo Market
              </span>
            </div>
            <div className="grid grid-cols-12 items-stretch border-t border-b border-[#cbd5e1]">
              <div className="col-span-7 bg-[#d8e6ed] px-2.5 py-1.5 text-[11px] font-extrabold text-[#1e3a5f]">
                Min/Max &nbsp;100-25000
              </div>
              <div className="col-span-5 grid grid-cols-2 text-center text-[12px] font-black text-[#0f172a]">
                <div className="bg-[#72bbef] py-1.5 border-l border-white/60">Back</div>
                <div className="bg-[#faa9ba] py-1.5 border-l border-white/60">Lay</div>
              </div>
            </div>
            <div className="grid grid-cols-12 items-stretch min-h-[48px]">
              <div className="col-span-7 px-2.5 flex items-center text-[13px] font-black text-[#0f172a]">
                Yes (Match Tied)
              </div>
              <div className="col-span-5 grid grid-cols-2">
                <div className="bg-[#72bbef]/65 border-l border-white/80 flex items-center justify-center text-xs font-mono font-black text-slate-700">
                  14.5
                </div>
                <div className="bg-[#faa9ba]/65 border-l border-white/80 flex items-center justify-center text-xs font-mono font-black text-slate-700">
                  16.0
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FANCY / SESSION CARD */}
        {match && showFancy && match.fancyMarkets.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-[#cbd5e1] overflow-hidden">
            <div className="flex items-center justify-between px-2 pt-1.5 pb-1 bg-white">
              <div className="inline-flex items-center gap-1.5 bg-[#243647] text-white text-[12px] font-black px-3 py-1.5 rounded-t-xl rounded-br-sm -mb-1">
                <span>Fancy / Session</span>
              </div>
              <span className="text-[10.5px] font-bold text-[#475569] font-mono">
                1:1 Line Payout
              </span>
            </div>

            <div className="grid grid-cols-12 items-stretch border-t border-b border-[#cbd5e1]">
              <div className="col-span-7 bg-[#d8e6ed] px-2.5 py-1.5 text-[11px] font-extrabold text-[#1e3a5f]">
                Min/Max &nbsp;100-50000
              </div>
              <div className="col-span-5 grid grid-cols-2 text-center text-[12px] font-black text-[#0f172a]">
                <div className="bg-[#faa9ba] py-1.5 border-l border-white/60">No</div>
                <div className="bg-[#72bbef] py-1.5 border-l border-white/60">Yes</div>
              </div>
            </div>

            <div className="divide-y divide-[#d8e0e8]">
              {match.fancyMarkets.map((f) => {
                const rowKey = `fancy-${match.id}-${f.id}`;
                const locked = f.status !== 'OPEN' || isMarketSuspended;
                const isRowOpen = slip?.rowKey === rowKey;

                return (
                  <div key={f.id}>
                    <div className="relative grid grid-cols-12 items-stretch min-h-[52px]">
                      <div className="col-span-7 px-2.5 py-1.5 flex flex-col justify-center min-w-0">
                        <span className="text-[12.5px] font-black text-[#0f172a] truncate">
                          {f.title}
                        </span>
                        <span className="text-[10px] font-mono text-[#64748b]">
                          {f.status === 'SETTLED' ? `Result: ${f.resultRuns} runs` : 'Session Runs'}
                        </span>
                      </div>
                      <div className="col-span-5 grid grid-cols-2">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'FANCY',
                              fancyId: f.id,
                              selectionName: `${f.title} NO`,
                              side: 'NO',
                              odds: f.noLine,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 cursor-pointer disabled:opacity-45 ${
                            isRowOpen && slip?.side === 'NO'
                              ? 'bg-[#f46484] ring-2 ring-inset ring-[#7a102a]'
                              : 'bg-[#faa9ba]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight">
                            {f.noLine}
                          </span>
                          <span className="text-[10px] font-bold font-mono text-[#1e293b]">
                            {f.noRate}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() =>
                            openInlineSlip({
                              rowKey,
                              matchId: match.id,
                              matchTitle: match.title,
                              marketType: 'FANCY',
                              fancyId: f.id,
                              selectionName: `${f.title} YES`,
                              side: 'YES',
                              odds: f.yesLine,
                            })
                          }
                          className={`border-l border-white/80 flex flex-col items-center justify-center py-1 cursor-pointer disabled:opacity-45 ${
                            isRowOpen && slip?.side === 'YES'
                              ? 'bg-[#2a97eb] ring-2 ring-inset ring-[#0f3d6e]'
                              : 'bg-[#72bbef]'
                          }`}
                        >
                          <span className="text-[14px] font-black font-mono text-[#0f172a] leading-tight">
                            {f.yesLine}
                          </span>
                          <span className="text-[10px] font-bold font-mono text-[#1e293b]">
                            {f.yesRate}
                          </span>
                        </button>
                      </div>
                    </div>
                    {isRowOpen && renderInlineBetSlip()}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Link Strip to ID Hierarchy / Settlement */}
        <button
          onClick={onOpenHierarchy}
          className="w-full py-2.5 rounded-lg bg-[#243647] text-amber-300 text-xs font-black flex items-center justify-center gap-2 shadow active:scale-98 cursor-pointer"
        >
          <Users className="w-4 h-4" />
          <span>Open Admin → Super → Master → Agent Panel</span>
        </button>
      </div>

      {/* BETS DRAWER / MODAL */}
      {showBetsModal && (
        <div
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowBetsModal(false)}
        >
          <div
            className="w-full max-w-[390px] bg-[#0b1430] border border-cyan-500/40 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#152238] flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Matched Bets (@{activeAccount.username})</h3>
              <button
                onClick={() => setShowBetsModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setBetsTab('OPEN')}
                  className={`py-2 rounded-lg text-xs font-black cursor-pointer ${
                    betsTab === 'OPEN'
                      ? 'bg-[#f5b027] text-slate-950'
                      : 'bg-[#101c38] text-slate-300'
                  }`}
                >
                  Open ({openBetsCount})
                </button>
                <button
                  onClick={() => setBetsTab('SETTLED')}
                  className={`py-2 rounded-lg text-xs font-black cursor-pointer ${
                    betsTab === 'SETTLED'
                      ? 'bg-[#f5b027] text-slate-950'
                      : 'bg-[#101c38] text-slate-300'
                  }`}
                >
                  Settled
                </button>
              </div>

              <div className="max-h-[52vh] overflow-y-auto divide-y divide-white/10 bg-[#080f20] rounded-xl">
                {visibleBets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No {betsTab.toLowerCase()} bets found.
                  </div>
                ) : (
                  visibleBets.map((b) => (
                    <div key={b.id} className="p-2.5 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-black text-slate-950 ${
                              b.side === 'BACK' || b.side === 'YES'
                                ? 'bg-[#72bbef]'
                                : 'bg-[#faa9ba]'
                            }`}
                          >
                            {b.side}
                          </span>
                          <span className="font-bold text-white truncate">{b.selectionName}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          @{b.username} • Rate {b.odds} • Stake {b.stake}
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        {b.status === 'OPEN' ? (
                          <>
                            <div className="text-[10.5px] text-rose-400 font-bold">
                              Exp -{fmtAmount(b.liability)}
                            </div>
                            <div className="text-[10px] text-emerald-400">
                              +{fmtAmount(b.potentialProfit)}
                            </div>
                          </>
                        ) : (
                          <div
                            className={`text-xs font-black ${
                              b.settledPL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {b.settledPL >= 0 ? '+' : ''}
                            {fmtAmount(b.settledPL)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROLE / ID SWITCHER MODAL */}
      {showIdPicker && (
        <div
          className="fixed inset-0 z-[115] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowIdPicker(false)}
        >
          <div
            className="w-full max-w-[380px] bg-[#0b1430] border border-amber-400/40 rounded-2xl p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Switch Active Demo ID</h3>
              <button
                onClick={() => setShowIdPicker(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-[55vh] overflow-y-auto">
              {exchangeEngine.accounts.map((acc) => {
                const isCurr = acc.id === activeAccount.id;
                return (
                  <button
                    key={acc.id}
                    onClick={() => {
                      exchangeEngine.switchActiveAccount(acc.id);
                      setShowIdPicker(false);
                      showToast(`Switched to @${acc.username}`, 'ok');
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                      isCurr
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-[#081024] border-white/10 text-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black">
                        {acc.displayName}{' '}
                        <span className="font-mono text-amber-300">@{acc.username}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {getRoleLabel(acc.role)} • Share {acc.partnershipPercent}%
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-xs font-bold text-emerald-400 tabular-nums">
                        {Math.round(acc.balance).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[9.5px] text-rose-400">
                        Exp ({Math.round(acc.exposure)})
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
