import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Headphones,
  Music2,
  Volume2,
  RefreshCw,
  Wallet,
  X,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { BetTarget, GamePeriod, UserAccount, UserBet } from '../types/game';
import { BetConfirmModal } from './BetConfirmModal';

interface GameArenaProps {
  currentPeriod: GamePeriod;
  remainingSeconds: number;
  roundDuration: number;
  history: GamePeriod[];
  currentRoundBets: UserBet[];
  myBetHistory: UserBet[];
  user: UserAccount;
  onPlaceBet: (target: BetTarget, amount: number) => Promise<{ success: boolean; message: string }>;
  onChangeDuration: (durationSeconds: number) => void;
  onToggleSound: (enabled: boolean) => void;
  onOpenRules: () => void;
  onOpenWallet: () => void;
  onOpenAdmin: () => void;
  onBack: () => void;
}

interface GameMode {
  id: '30s' | '1m' | '3m' | '5m';
  topLabel: string;
  bottomLabel: string;
  title: string;
  duration: number;
}

const GAME_MODES: GameMode[] = [
  { id: '30s', topLabel: 'WinGo', bottomLabel: '30sec', title: 'WinGo 30sec', duration: 30 },
  { id: '1m', topLabel: 'WinGo', bottomLabel: '1 Min', title: 'WinGo 1 Min', duration: 60 },
  { id: '3m', topLabel: 'WinGo', bottomLabel: '3 Min', title: 'WinGo 3 Min', duration: 180 },
  { id: '5m', topLabel: 'WinGo', bottomLabel: '5 Min', title: 'WinGo 5 Min', duration: 300 },
];

// 3D Clock Icon matching Rayan-code2/Tplus
const Clock3D: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <svg viewBox="0 0 60 60" className="w-8 h-8 drop-shadow-md">
    <defs>
      <radialGradient
        id={active ? 'tplusClockActive' : 'tplusClockInactive'}
        cx="35%"
        cy="35%"
        r="65%"
      >
        <stop offset="0%" stopColor={active ? '#6ee7b7' : '#94a3b8'} />
        <stop offset="50%" stopColor={active ? '#10b981' : '#64748b'} />
        <stop offset="100%" stopColor={active ? '#065f46' : '#334155'} />
      </radialGradient>
    </defs>
    <circle
      cx="30"
      cy="30"
      r="26"
      fill={`url(#${active ? 'tplusClockActive' : 'tplusClockInactive'})`}
      stroke="#ffffff"
      strokeWidth="2.5"
    />
    <circle cx="30" cy="30" r="21" fill={active ? '#d1fae5' : '#e2e8f0'} />
    <circle cx="30" cy="30" r="3" fill="#0f172a" />
    <line x1="30" y1="30" x2="30" y2="15" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="30" y1="30" x2="41" y2="30" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

// 3D Specular Number Ball matching Rayan-code2/Tplus
const NumberBall3D: React.FC<{ num: number; size?: 'xs' | 'sm' | 'md' }> = ({ num, size = 'md' }) => {
  const isZero = num === 0;
  const isFive = num === 5;
  const isGreen = [1, 3, 7, 9].includes(num);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-12 h-12 text-base',
  };

  return (
    <div
      className={`relative rounded-full flex items-center justify-center font-black shadow-[0_4px_12px_rgba(0,0,0,0.5)] transition-transform duration-200 hover:scale-110 active:scale-95 ${sizeClasses[size]}`}
      style={{
        background: isZero
          ? 'linear-gradient(135deg, #ef4444 50%, #a855f7 50%)'
          : isFive
            ? 'linear-gradient(135deg, #10b981 50%, #a855f7 50%)'
            : isGreen
              ? 'radial-gradient(circle at 35% 35%, #6ee7b7, #10b981, #065f46)'
              : 'radial-gradient(circle at 35% 35%, #fca5a5, #ef4444, #991b1b)',
      }}
    >
      {/* Top specular highlight */}
      <div className="absolute top-1 left-2 w-[30%] h-[16%] bg-white/70 rounded-full blur-[0.5px] -rotate-45 pointer-events-none" />
      {/* White center disc with colored digit */}
      <div className="w-[58%] h-[58%] rounded-full bg-white flex items-center justify-center shadow-inner">
        <span
          className="font-black leading-none tabular-nums"
          style={{
            color: isZero || isFive ? '#7c3aed' : isGreen ? '#047857' : '#b91c1c',
          }}
        >
          {num}
        </span>
      </div>
    </div>
  );
};

export const GameArena: React.FC<GameArenaProps> = ({
  currentPeriod,
  remainingSeconds,
  roundDuration,
  history,
  currentRoundBets,
  myBetHistory,
  user,
  onPlaceBet,
  onChangeDuration,
  onToggleSound,
  onOpenRules,
  onOpenWallet,
  onOpenAdmin,
  onBack,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<BetTarget | null>(null);
  const [quickMultiplier, setQuickMultiplier] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activeHistoryTab, setActiveHistoryTab] = useState<'game' | 'chart' | 'my'>('game');
  const [historyPageSize, setHistoryPageSize] = useState<10 | 20 | 50 | 'all'>(10);
  const [historyCurrentPage, setHistoryCurrentPage] = useState<number>(1);
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false);
  const [showSupportModal, setShowSupportModal] = useState<boolean>(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  };

  const activeMode =
    GAME_MODES.find((m) => m.duration === roundDuration) || GAME_MODES[0];

  const isSettling = currentPeriod.status === 'SETTLING' || currentPeriod.status === 'COMPLETED';
  const isFreeze = isSettling || currentPeriod.status === 'LOCKED' || remainingSeconds <= 5;
  const clampedSeconds = Math.max(0, remainingSeconds);
  const minutesStr = String(Math.floor(clampedSeconds / 60)).padStart(2, '0');
  const secondsStr = String(clampedSeconds % 60).padStart(2, '0');
  const freezeDigit = Math.min(5, Math.max(0, clampedSeconds));

  const recent5Balls = history.slice(0, 5);
  const chartSlice = history.slice(0, 50);

  const handleOpenBet = (target: BetTarget) => {
    if (isFreeze) {
      showToast('Betting frozen for draw!', 'error');
      return;
    }
    setSelectedTarget(target);
  };

  const handlePickRandom = () => {
    if (isFreeze) {
      showToast('Betting frozen for draw!', 'error');
      return;
    }
    const rand = Math.floor(Math.random() * 10) as BetTarget;
    setSelectedTarget(rand);
  };

  const handleConfirmBet = async (target: BetTarget, amount: number) => {
    const res = await onPlaceBet(target, amount);
    if (res.success) {
      showToast(`₹${amount.toLocaleString('en-IN')} placed on ${target}!`, 'success');
    } else {
      showToast(res.message || 'Could not place bet', 'error');
    }
    return res;
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    onToggleSound(next);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 550);
  };

  // Pagination calculation for Game History
  const totalHistoryRecords = history.length;
  const pageSize =
    historyPageSize === 'all' ? Math.max(1, totalHistoryRecords) : historyPageSize;
  const totalPages = Math.max(1, Math.ceil(totalHistoryRecords / pageSize));
  const safePage = Math.min(Math.max(1, historyCurrentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const displayedHistory =
    historyPageSize === 'all' ? history : history.slice(startIndex, startIndex + pageSize);

  return (
    <div className="w-full min-h-screen bg-[#080d1a] text-slate-100 font-sans px-3 pb-24 space-y-2.5 selection:bg-cyan-500 selection:text-black">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-2 shadow-xl whitespace-nowrap ${
            toast.type === 'success'
              ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/30'
              : 'bg-rose-500 text-white shadow-rose-500/30'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* 1. TOP HEADER (Tplus style: Back, Brand, Admin, Support, Sound) */}
      <header className="sticky top-0 z-40 -mx-3 px-3 py-2.5 bg-[#080d1a]/95 backdrop-blur-md border-b border-blue-950/60 flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-[#0b1430] border border-blue-900/60 hover:border-cyan-500/50 flex items-center justify-center text-slate-200 hover:text-white transition active:scale-95 shrink-0 cursor-pointer"
          title="Back to Home Lobby"
          aria-label="Back to Home Lobby"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          onClick={onBack}
          className="flex items-center gap-1.5 cursor-pointer select-none min-w-0"
        >
          <span className="text-lg font-black tracking-tight bg-gradient-to-r from-[#2dd4bf] via-[#38bdf8] to-[#10b981] bg-clip-text text-transparent font-display truncate">
            GGB system
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onOpenAdmin}
            className="h-8 px-2 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-black tracking-wide active:scale-95 transition cursor-pointer"
            title="Admin Control Panel"
          >
            Admin
          </button>
          <button
            onClick={() => setShowSupportModal(true)}
            className="w-8 h-8 rounded-full bg-[#0b1430] border border-blue-900/60 hover:border-cyan-500/40 flex items-center justify-center text-cyan-300 transition active:scale-95 cursor-pointer"
            title="Customer Service"
            aria-label="Customer Service"
          >
            <Headphones className="w-4 h-4" />
          </button>
          <button
            onClick={handleToggleSound}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition border cursor-pointer ${
              soundEnabled
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-[#0b1430] border-blue-900/60 text-slate-500'
            }`}
            title="Toggle Sound Effects"
            aria-label="Toggle Sound Effects"
          >
            <Music2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 2. WALLET BALANCE CARD */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0d1e48] via-[#0b1739] to-[#08122c] border border-blue-900/40 p-3.5 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[22px] leading-tight font-black text-white tracking-tight font-mono tabular-nums truncate">
                ₹{user.balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <button
                onClick={handleRefresh}
                className={`text-slate-400 hover:text-white transition cursor-pointer shrink-0 ${
                  isRefreshing ? 'animate-spin' : ''
                }`}
                title="Refresh Balance"
                aria-label="Refresh Balance"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-300 font-medium">
              <Wallet className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Wallet balance</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onOpenWallet}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#ef4444] to-[#dc2626] hover:from-[#f87171] hover:to-[#ef4444] text-white font-black text-[11px] shadow-md transition active:scale-95 cursor-pointer"
            >
              Withdraw
            </button>
            <button
              onClick={onOpenWallet}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#10b981] text-white font-black text-[11px] shadow-md transition active:scale-95 cursor-pointer"
            >
              Deposit
            </button>
          </div>
        </div>
      </div>

      {/* 3. MARQUEE ANNOUNCEMENT ROW */}
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#091534] border border-blue-900/30 text-xs text-slate-300 shadow-sm">
        <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
        <div className="overflow-hidden flex-1 whitespace-nowrap">
          <div className="animate-tplus-marquee font-medium text-slate-200 text-[11px]">
            <span className="pr-10">
              Welcome to GGB system Win Go Color Prediction — fast rounds, instant settlement &amp; smooth live draws!
            </span>
            <span className="pr-10" aria-hidden="true">
              Welcome to GGB system Win Go Color Prediction — fast rounds, instant settlement &amp; smooth live draws!
            </span>
          </div>
        </div>
        <button
          onClick={() => setShowDetailModal(true)}
          className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-[11px] font-bold shrink-0 transition cursor-pointer"
        >
          Detail
        </button>
      </div>

      {/* 4. TIME MODE SELECTOR (30sec / 1 Min / 3 Min / 5 Min) */}
      <div className="grid grid-cols-4 gap-2">
        {GAME_MODES.map((mode) => {
          const isActive = activeMode.id === mode.id;
          return (
            <button
              key={mode.id}
              onClick={() => onChangeDuration(mode.duration)}
              className={`rounded-2xl py-2 px-1.5 flex flex-col items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-b from-[#2dd4bf] to-[#10b981] text-[#052e16] shadow-[0_0_20px_rgba(45,212,191,0.45)] font-black'
                  : 'bg-[#0b1432] border border-blue-900/50 text-slate-300 hover:border-cyan-500/40 font-bold'
              }`}
            >
              <div className="mb-1">
                <Clock3D active={isActive} />
              </div>
              <span className="text-[11px] leading-tight text-center">{mode.topLabel}</span>
              <span className="text-[10px] leading-tight text-center opacity-90">{mode.bottomLabel}</span>
            </button>
          );
        })}
      </div>

      {/* 5. GAME TICKET COUPON CARD (Mint-Teal Gradient with Tear Line Notches) */}
      <div className="relative rounded-2xl bg-gradient-to-r from-[#5eead4] via-[#2dd4bf] to-[#14b8a6] p-3.5 text-[#064e3b] shadow-xl overflow-hidden">
        {/* Top & Bottom Semicircle Cutout Notches */}
        <div className="absolute top-0 left-[50%] -translate-x-1/2 w-4 h-2.5 bg-[#080d1a] rounded-b-full" />
        <div className="absolute bottom-0 left-[50%] -translate-x-1/2 w-4 h-2.5 bg-[#080d1a] rounded-t-full" />

        <div className="grid grid-cols-12 gap-2 items-center">
          {/* Left: How to play + Active Mode + 5 Recent Balls */}
          <div className="col-span-6 pr-2 border-r-2 border-dashed border-[#0f766e]/40 flex flex-col justify-between min-h-[92px]">
            <div>
              <button
                onClick={onOpenRules}
                className="inline-flex items-center gap-1 bg-[#134e4a]/15 hover:bg-[#134e4a]/25 text-[#042f2e] text-[10.5px] font-bold px-2.5 py-1 rounded-full border border-[#0f766e]/30 transition cursor-pointer"
              >
                <BookOpen className="w-3 h-3 shrink-0" />
                <span>How to play</span>
              </button>
              <div className="text-[12px] font-black text-[#042f2e] mt-1.5 tracking-tight">
                {activeMode.title}
              </div>
            </div>

            {/* 5 Recent Drawn 3D Balls */}
            <div className="flex items-center gap-1 pt-1">
              {recent5Balls.length === 0 ? (
                <span className="text-[10px] font-mono text-[#042f2e]/75">Waiting draw...</span>
              ) : (
                recent5Balls.map((b, idx) => (
                  <NumberBall3D key={b.periodId || idx} num={b.resultNumber ?? 0} size="xs" />
                ))
              )}
            </div>
          </div>

          {/* Right: Time remaining + Digital Boxes + Period ID */}
          <div className="col-span-6 pl-2 flex flex-col items-end justify-between min-h-[92px]">
            <span className="text-[11px] font-bold text-[#042f2e]">
              Time remaining
            </span>

            {/* Digital Monospace Countdown Boxes */}
            <div className="flex items-center gap-1 font-mono font-black text-white text-base tabular-nums">
              <span className="bg-[#0b1739] px-2 py-1 rounded-md shadow-md">{minutesStr[0]}</span>
              <span className="bg-[#0b1739] px-2 py-1 rounded-md shadow-md">{minutesStr[1]}</span>
              <span className="text-[#042f2e] font-bold text-lg leading-none">:</span>
              <span className="bg-[#0b1739] px-2 py-1 rounded-md shadow-md">{secondsStr[0]}</span>
              <span className="bg-[#0b1739] px-2 py-1 rounded-md shadow-md">{secondsStr[1]}</span>
            </div>

            {/* Period Number */}
            <div className="text-[10.5px] font-mono font-black text-[#042f2e] tracking-tight truncate max-w-full">
              {currentPeriod.periodId}
            </div>
          </div>
        </div>
      </div>

      {/* 6-9. BETTING ZONE + 5-SECOND GIANT COUNTDOWN OVERLAY */}
      <div className="relative space-y-2.5">
        {/* 6. COLOR BETTING BUTTONS (Green, Violet, Red) */}
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => handleOpenBet('GREEN')}
            disabled={isFreeze}
            className="py-3 px-2 rounded-2xl bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#34d399] hover:to-[#10b981] text-white font-black text-sm shadow-[0_4px_15px_rgba(16,185,129,0.35)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            Green
          </button>

          <button
            onClick={() => handleOpenBet('VIOLET')}
            disabled={isFreeze}
            className="py-3 px-2 rounded-2xl bg-gradient-to-b from-[#a855f7] to-[#7c3aed] hover:from-[#c084fc] hover:to-[#a855f7] text-white font-black text-sm shadow-[0_4px_15px_rgba(168,85,247,0.35)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            Violet
          </button>

          <button
            onClick={() => handleOpenBet('RED')}
            disabled={isFreeze}
            className="py-3 px-2 rounded-2xl bg-gradient-to-b from-[#ef4444] to-[#dc2626] hover:from-[#f87171] hover:to-[#ef4444] text-white font-black text-sm shadow-[0_4px_15px_rgba(239,68,68,0.35)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            Red
          </button>
        </div>

        {/* 7. NUMBER BALLS GRID (0-9 in 2 rows of 5) */}
        <div className="bg-[#0b1433] border border-blue-900/40 rounded-3xl p-3.5 shadow-lg space-y-3">
          <div className="grid grid-cols-5 gap-2 place-items-center">
            {[0, 1, 2, 3, 4].map((num) => (
              <button
                key={num}
                onClick={() => handleOpenBet(num as BetTarget)}
                disabled={isFreeze}
                className="cursor-pointer disabled:opacity-60 focus:outline-none"
                aria-label={`Bet on number ${num}`}
              >
                <NumberBall3D num={num} size="md" />
              </button>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-2 place-items-center">
            {[5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                onClick={() => handleOpenBet(num as BetTarget)}
                disabled={isFreeze}
                className="cursor-pointer disabled:opacity-60 focus:outline-none"
                aria-label={`Bet on number ${num}`}
              >
                <NumberBall3D num={num} size="md" />
              </button>
            ))}
          </div>
        </div>

        {/* 8. RANDOM & QUICK MULTIPLIERS ROW */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-auto">
          <button
            onClick={handlePickRandom}
            disabled={isFreeze}
            className="px-3 py-1.5 rounded-xl border border-red-500/80 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold text-[11px] whitespace-nowrap transition active:scale-95 shrink-0 cursor-pointer disabled:opacity-60"
          >
            Random
          </button>

          {[1, 5, 10, 20, 50, 100].map((m) => (
            <button
              key={m}
              onClick={() => setQuickMultiplier(m)}
              className={`flex-1 py-1.5 rounded-xl font-bold text-[11px] text-center transition active:scale-95 min-w-[40px] cursor-pointer ${
                quickMultiplier === m
                  ? 'bg-[#10b981] text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                  : 'bg-[#0d1738] text-slate-300 border border-blue-900/40 hover:bg-[#122152]'
              }`}
            >
              X{m}
            </button>
          ))}
        </div>

        {/* 9. SIZE BETTING BUTTONS (Big / Small) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => handleOpenBet('BIG')}
            disabled={isFreeze}
            className="py-3 px-4 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#d97706] hover:from-[#fbbf24] hover:to-[#f59e0b] text-white font-black text-sm shadow-[0_4px_15px_rgba(245,158,11,0.35)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            Big
          </button>

          <button
            onClick={() => handleOpenBet('SMALL')}
            disabled={isFreeze}
            className="py-3 px-4 rounded-2xl bg-gradient-to-r from-[#3b82f6] to-[#2563eb] hover:from-[#60a5fa] hover:to-[#3b82f6] text-white font-black text-sm shadow-[0_4px_15px_rgba(59,130,246,0.35)] transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            Small
          </button>
        </div>

        {/* 5-SECOND BETTING FROZEN COUNTDOWN OVERLAY */}
        {isFreeze && (
          <div className="absolute inset-0 z-30 bg-[#060c22]/94 backdrop-blur-md rounded-3xl flex flex-col items-center justify-between p-4 border-2 border-cyan-500/40 shadow-[0_0_50px_rgba(34,211,238,0.25)]">
            <div className="w-full flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 bg-[#0a1838] border border-rose-500/40 px-3 py-1 rounded-full shadow-md">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                <span className="text-[11px] font-black text-rose-300 tracking-wide uppercase">
                  {isSettling ? 'Drawing Result...' : `Betting Frozen • Draw in 0${freezeDigit}s`}
                </span>
              </div>
              <div className="w-3/4 max-w-[200px] h-1.5 bg-[#091129] rounded-full overflow-hidden border border-blue-900/60 shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 transition-all duration-1000 ease-linear shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                  style={{ width: `${((5 - freezeDigit) / 5) * 100}%` }}
                />
              </div>
            </div>

            {/* Dual Giant 3D Beveled Digit Cards */}
            <div className="flex items-center gap-3.5 my-auto py-2">
              <div className="w-28 h-36 rounded-[24px] bg-gradient-to-b from-[#0e2764] via-[#0b1d4a] to-[#071333] border-2 border-cyan-400/40 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex items-center justify-center relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <span className="text-[96px] font-black text-[#00f59b] drop-shadow-[0_0_30px_rgba(0,245,155,0.75)] leading-none select-none tracking-tighter tabular-nums">
                  0
                </span>
              </div>

              <div
                key={freezeDigit}
                className="w-28 h-36 rounded-[24px] bg-gradient-to-b from-[#0e2764] via-[#0b1d4a] to-[#071333] border-2 border-cyan-400/40 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex items-center justify-center relative overflow-hidden wingo-card-enter"
              >
                <div className="absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <span className="text-[96px] font-black text-[#00f59b] drop-shadow-[0_0_30px_rgba(0,245,155,0.75)] leading-none select-none tracking-tighter tabular-nums">
                  {freezeDigit}
                </span>
              </div>
            </div>

            <div className="text-[11px] font-mono text-cyan-300 flex items-center gap-1.5 opacity-90">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Generating Provably Fair Block Result...</span>
            </div>
          </div>
        )}
      </div>

      {/* Live Round Active Bets Strip (subtle single-line indicator if bets exist) */}
      {currentRoundBets.some((b) => !b.isBot) && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 flex items-center justify-between text-[11px]">
          <span className="text-emerald-300 font-bold">Your active round bets</span>
          <span className="font-mono font-black text-white tabular-nums">
            {currentRoundBets.filter((b) => !b.isBot).length} bet(s) • ₹
            {currentRoundBets
              .filter((b) => !b.isBot)
              .reduce((s, b) => s + b.amount, 0)
              .toLocaleString('en-IN')}
          </span>
        </div>
      )}

      {/* 10. TABS & HISTORY SECTION (Game history, Chart, My history) */}
      <div className="pt-1 space-y-2.5">
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setActiveHistoryTab('game')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeHistoryTab === 'game'
                ? 'bg-gradient-to-r from-[#38bdf8] to-[#2dd4bf] text-[#070d1e] shadow-md'
                : 'bg-[#0b1433] text-slate-300 border border-blue-900/40 hover:text-white'
            }`}
          >
            Game history
          </button>
          <button
            onClick={() => setActiveHistoryTab('chart')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeHistoryTab === 'chart'
                ? 'bg-gradient-to-r from-[#38bdf8] to-[#2dd4bf] text-[#070d1e] shadow-md'
                : 'bg-[#0b1433] text-slate-300 border border-blue-900/40 hover:text-white'
            }`}
          >
            Chart
          </button>
          <button
            onClick={() => setActiveHistoryTab('my')}
            className={`py-2 px-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeHistoryTab === 'my'
                ? 'bg-gradient-to-r from-[#38bdf8] to-[#2dd4bf] text-[#070d1e] shadow-md'
                : 'bg-[#0b1433] text-slate-300 border border-blue-900/40 hover:text-white'
            }`}
          >
            My history
          </button>
        </div>

        {/* TAB 1: GAME HISTORY */}
        {activeHistoryTab === 'game' && (
          <div className="space-y-2.5">
            {/* Toolbar: Show records & live count */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px]">
              <div className="flex items-center gap-1">
                <span className="text-slate-400 font-semibold mr-0.5">Show:</span>
                {([10, 20, 50, 'all'] as const).map((size) => (
                  <button
                    key={String(size)}
                    onClick={() => {
                      setHistoryPageSize(size);
                      setHistoryCurrentPage(1);
                    }}
                    className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[10.5px] transition active:scale-95 cursor-pointer ${
                      historyPageSize === size
                        ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-md font-black'
                        : 'bg-[#0b1433] text-slate-300 border border-blue-900/50 hover:text-white'
                    }`}
                  >
                    {size === 'all' ? 'All' : size}
                  </button>
                ))}
              </div>

              <span className="text-[10.5px] font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-md flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {totalHistoryRecords === 0 ? 0 : startIndex + 1}–
                {Math.min(startIndex + displayedHistory.length, totalHistoryRecords)} of {totalHistoryRecords}
              </span>
            </div>

            {/* Royal Blue Table Container */}
            <div className="rounded-2xl overflow-hidden border border-blue-900/50 shadow-2xl bg-[#09122c]">
              <div>
                {/* Royal Blue Header */}
                <div className="grid grid-cols-12 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white text-[11px] font-bold py-2.5 px-3 shadow-md">
                  <span className="col-span-4">Period</span>
                  <span className="col-span-2 text-center">Num</span>
                  <span className="col-span-3 text-center">Big Small</span>
                  <span className="col-span-3 text-right">Color</span>
                </div>

                {/* Rows */}
                <div className="divide-y divide-blue-950/60 font-mono text-xs">
                  {displayedHistory.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-xs font-sans">
                      No round results yet.
                    </div>
                  ) : (
                    displayedHistory.map((row, idx) => {
                      const num = row.resultNumber ?? 0;
                      const isBig = num >= 5;
                      const isZero = num === 0;
                      const isFive = num === 5;
                      const isGreen = [1, 3, 7, 9].includes(num);
                      const periodShort =
                        row.periodId.length > 10
                          ? `${row.periodId.slice(0, 4)}**${row.periodId.slice(-4)}`
                          : row.periodId;

                      return (
                        <div
                          key={row.periodId || idx}
                          className="grid grid-cols-12 items-center py-2.5 px-3 text-slate-300 hover:bg-[#0e1c45] transition"
                        >
                          <div className="col-span-4 flex flex-col min-w-0">
                            <span className="text-slate-100 font-semibold text-[11px] truncate">
                              {periodShort}
                            </span>
                            <span className="text-[9.5px] text-slate-500">
                              #{(row.hash || '7dae').slice(-4)}
                            </span>
                          </div>

                          <div className="col-span-2 flex justify-center">
                            <span
                              className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black text-white shadow-sm tabular-nums"
                              style={{
                                background: isZero
                                  ? 'linear-gradient(135deg, #ef4444 50%, #a855f7 50%)'
                                  : isFive
                                    ? 'linear-gradient(135deg, #10b981 50%, #a855f7 50%)'
                                    : isGreen
                                      ? '#10b981'
                                      : '#ef4444',
                              }}
                            >
                              {num}
                            </span>
                          </div>

                          <div className="col-span-3 text-center">
                            <span
                              className={`text-[11px] font-black ${
                                isBig ? 'text-amber-400' : 'text-blue-400'
                              }`}
                            >
                              {isBig ? 'Big' : 'Small'}
                            </span>
                          </div>

                          <div className="col-span-3 flex items-center justify-end gap-1">
                            {isZero ? (
                              <>
                                <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] shadow-sm" />
                                <span className="w-2.5 h-2.5 rounded-full bg-[#a855f7] shadow-sm" />
                              </>
                            ) : isFive ? (
                              <>
                                <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] shadow-sm" />
                                <span className="w-2.5 h-2.5 rounded-full bg-[#a855f7] shadow-sm" />
                              </>
                            ) : (
                              <span
                                className={`w-2.5 h-2.5 rounded-full shadow-sm ${
                                  isGreen ? 'bg-[#10b981]' : 'bg-[#ef4444]'
                                }`}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom Pagination Controls */}
              <div className="p-2.5 bg-[#080f24] border-t border-blue-950 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">
                  Page <span className="text-white font-bold">{safePage}</span> /{' '}
                  <span className="text-white font-bold">{totalPages}</span>
                </span>

                <div className="flex items-center gap-1 font-mono">
                  <button
                    onClick={() => setHistoryCurrentPage(Math.max(1, safePage - 1))}
                    disabled={safePage <= 1}
                    className="px-2 py-1 rounded-lg bg-[#0e1c45] text-slate-300 border border-blue-900/50 hover:border-cyan-500/40 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    ‹ Prev
                  </button>

                  {Array.from({ length: Math.min(3, totalPages) }).map((_, i) => {
                    let pageNum = i + 1;
                    if (totalPages > 3 && safePage > 2) {
                      pageNum = safePage - 1 + i;
                      if (pageNum > totalPages) pageNum = totalPages - (2 - i);
                    }
                    if (pageNum < 1 || pageNum > totalPages) return null;

                    return (
                      <button
                        key={pageNum}
                        onClick={() => setHistoryCurrentPage(pageNum)}
                        className={`w-7 h-7 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          safePage === pageNum
                            ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-black font-black shadow-md'
                            : 'bg-[#0e1c45] text-slate-300 border border-blue-900/50 hover:text-white'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => setHistoryCurrentPage(Math.min(totalPages, safePage + 1))}
                    disabled={safePage >= totalPages}
                    className="px-2 py-1 rounded-lg bg-[#0e1c45] text-slate-300 border border-blue-900/50 hover:border-cyan-500/40 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next ›
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CHART TRENDS */}
        {activeHistoryTab === 'chart' && (
          <div className="rounded-2xl p-3.5 bg-[#09122c] border border-blue-900/40 text-xs text-slate-300 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-blue-950 gap-2">
              <span className="font-bold text-white text-[12px]">Winning Trends</span>
              <span className="text-[10px] text-cyan-400 font-mono">
                Last {chartSlice.length} rounds
              </span>
            </div>

            {/* Visual Horizontal Dot Sequence */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 no-scrollbar touch-auto">
              {history
                .slice(0, 30)
                .reverse()
                .map((h, i) => {
                  const n = h.resultNumber ?? 0;
                  return (
                    <div key={h.periodId || i} className="flex flex-col items-center gap-1 shrink-0">
                      <NumberBall3D num={n} size="sm" />
                      <span
                        className={`text-[10px] font-black ${
                          n >= 5 ? 'text-amber-400' : 'text-blue-400'
                        }`}
                      >
                        {n >= 5 ? 'B' : 'S'}
                      </span>
                    </div>
                  );
                })}
            </div>

            {/* 5-Stat Breakdown */}
            <div className="grid grid-cols-5 gap-1.5 pt-1 text-center">
              <div className="bg-[#0b1739] py-2 px-1 rounded-xl border border-emerald-500/30">
                <span className="text-[9.5px] text-emerald-400 uppercase block font-bold">Green</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">
                  {chartSlice.filter((h) => [1, 3, 7, 9].includes(h.resultNumber ?? -1)).length}
                </span>
              </div>
              <div className="bg-[#0b1739] py-2 px-1 rounded-xl border border-purple-500/30">
                <span className="text-[9.5px] text-purple-400 uppercase block font-bold">Violet</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">
                  {chartSlice.filter((h) => [0, 5].includes(h.resultNumber ?? -1)).length}
                </span>
              </div>
              <div className="bg-[#0b1739] py-2 px-1 rounded-xl border border-rose-500/30">
                <span className="text-[9.5px] text-rose-400 uppercase block font-bold">Red</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">
                  {chartSlice.filter((h) => [2, 4, 6, 8].includes(h.resultNumber ?? -1)).length}
                </span>
              </div>
              <div className="bg-[#0b1739] py-2 px-1 rounded-xl border border-amber-500/30">
                <span className="text-[9.5px] text-amber-400 uppercase block font-bold">Big</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">
                  {chartSlice.filter((h) => (h.resultNumber ?? -1) >= 5).length}
                </span>
              </div>
              <div className="bg-[#0b1739] py-2 px-1 rounded-xl border border-blue-500/30">
                <span className="text-[9.5px] text-blue-400 uppercase block font-bold">Small</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">
                  {chartSlice.filter((h) => (h.resultNumber ?? 99) < 5).length}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MY HISTORY */}
        {activeHistoryTab === 'my' && (
          <div className="rounded-2xl overflow-hidden border border-blue-900/40 bg-[#09122c]">
            {myBetHistory.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs">
                No bets placed yet in this session.
              </div>
            ) : (
              <div className="divide-y divide-blue-950/60 font-mono text-xs">
                {myBetHistory.map((bet) => (
                  <div
                    key={bet.id}
                    className="p-3 flex items-center justify-between hover:bg-[#0e1c45] transition"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-bold">
                          {typeof bet.target === 'number' ? `NO. ${bet.target}` : bet.target}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          #{bet.periodId.slice(-4)}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        Amount: ₹{bet.amount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase inline-block ${
                          bet.status === 'WON'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : bet.status === 'LOST'
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {bet.status}
                      </span>
                      {bet.status === 'WON' && (
                        <div className="text-[11px] font-bold text-emerald-400 mt-0.5 tabular-nums">
                          +₹{bet.payout.toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* BET PLACEMENT MODAL (Tplus style) */}
      <BetConfirmModal
        target={selectedTarget}
        modeTitle={activeMode.title}
        initialMultiplier={quickMultiplier}
        isFreeze={isFreeze}
        remainingSeconds={clampedSeconds}
        userBalance={user.balance}
        onClose={() => setSelectedTarget(null)}
        onConfirm={handleConfirmBet}
        onOpenWallet={() => {
          setSelectedTarget(null);
          onOpenWallet();
        }}
      />

      {/* DETAIL ADVISORY MODAL */}
      {showDetailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setShowDetailModal(false)}
        >
          <div
            className="bg-[#0b1430] border border-cyan-500/40 rounded-3xl max-w-sm w-full p-5 shadow-2xl relative space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowDetailModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-black text-white">Game Notice</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Win Go rounds run on your selected timer (30s, 1m, 3m, or 5m). Betting locks automatically during the final 5 seconds before each draw result is revealed.
            </p>
            <button
              onClick={() => setShowDetailModal(false)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#38bdf8] to-[#2dd4bf] text-[#070d1e] font-black text-xs cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* SUPPORT MODAL */}
      {showSupportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setShowSupportModal(false)}
        >
          <div
            className="bg-[#0b1430] border border-cyan-500/40 rounded-3xl max-w-sm w-full p-6 shadow-2xl relative text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowSupportModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 mx-auto rounded-2xl bg-cyan-500/20 border border-cyan-400 flex items-center justify-center text-cyan-300 mb-3">
              <Headphones className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-white mb-1">GGB system 24/7 Support</h3>
            <p className="text-xs text-slate-300 mb-4">
              Need help with deposits, withdrawals, or game rules? Reach our support desk anytime.
            </p>

            <div className="space-y-2 text-xs font-mono">
              <div className="p-3 rounded-xl bg-[#080d20] border border-blue-900/50 text-cyan-300">
                Help Desk: @GGBSystemSupport
              </div>
              <div className="p-3 rounded-xl bg-[#080d20] border border-blue-900/50 text-emerald-300">
                Live Chat: Available 24/7
              </div>
            </div>

            <button
              onClick={() => setShowSupportModal(false)}
              className="w-full mt-5 py-2.5 rounded-xl bg-cyan-400 text-black font-black text-xs shadow-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
