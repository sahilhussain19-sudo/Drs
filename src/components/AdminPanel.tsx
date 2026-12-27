import React, { useState } from 'react';
import {
  ShieldAlert,
  Play,
  Pause,
  Zap,
  CheckCircle2,
  RotateCcw,
  DollarSign,
  TrendingUp,
  Cpu,
  Eye,
  Check,
  Plane,
  Flame,
  LayoutGrid,
  Power,
  Target,
  ShieldCheck,
  ChevronRight,
  Sliders,
  Sparkles,
  Dices,
  Disc,
} from 'lucide-react';
import { gameEngine, getNumberDetails } from '../services/gameEngine';
import {
  AdminResultMode,
  AviatorAdminMode,
  ChickenAdminMode,
  ChickenDifficultyKey,
  ChickenManualNext,
  GameKey,
  GamePeriod,
  KenoAdminMode,
  SpaceDiceAdminMode,
  WheelAdminMode,
  UserAccount,
  UserBet,
  WinGoForceGroup,
} from '../types/game';

interface AdminPanelProps {
  currentPeriod: GamePeriod;
  remainingSeconds: number;
  currentBets: UserBet[];
  history: GamePeriod[];
  user: UserAccount;
  onOpenCricket?: () => void;
  onOpenHierarchy?: () => void;
}

type AdminTab = 'OVERVIEW' | 'WINGO' | 'AVIATOR' | 'CHICKEN' | 'KENO' | 'SPACEDICE' | 'WHEEL' | 'WALLET';

function formatINR(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

function calcMargin(wagered: number, payout: number): string {
  if (wagered <= 0) return '0.0%';
  return `${(((wagered - payout) / wagered) * 100).toFixed(1)}%`;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentPeriod,
  remainingSeconds,
  currentBets,
  history,
  user,
  onOpenCricket,
  onOpenHierarchy,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('OVERVIEW');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [customCredit, setCustomCredit] = useState<string>('');
  const [aviatorCrashInput, setAviatorCrashInput] = useState<string>(
    gameEngine.aviatorAdmin.forcedNextCrash ? String(gameEngine.aviatorAdmin.forcedNextCrash) : '2.00'
  );
  const [guardInput, setGuardInput] = useState<string>(
    gameEngine.aviatorAdmin.autoCrashProfitGuard > 0
      ? String(gameEngine.aviatorAdmin.autoCrashProfitGuard)
      : ''
  );

  const adminSettings = gameEngine.adminSettings;
  const avCfg = gameEngine.aviatorAdmin;
  const chCfg = gameEngine.chickenAdmin;
  const knCfg = gameEngine.kenoAdmin;
  const sdCfg = gameEngine.spaceDiceAdmin;
  const whCfg = gameEngine.wheelAdmin;
  const stats = gameEngine.gameStats;

  const selectedForceNumber = adminSettings.manualOverrideNumber;

  const triggerNotice = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => setActionNotice(null), 2600);
  };

  // Global combined real-player stats across all 6 games
  const totalWageredAll =
    stats.wingo.wagered +
    stats.aviator.wagered +
    stats.chicken.wagered +
    stats.keno.wagered +
    stats.spacedice.wagered +
    stats.wheel.wagered;
  const totalPayoutAll =
    stats.wingo.payout +
    stats.aviator.payout +
    stats.chicken.payout +
    stats.keno.payout +
    stats.spacedice.payout +
    stats.wheel.payout;
  const netProfitAll = totalWageredAll - totalPayoutAll;
  const totalRoundsAll =
    stats.wingo.rounds +
    stats.aviator.rounds +
    stats.chicken.rounds +
    stats.keno.rounds +
    stats.spacedice.rounds +
    stats.wheel.rounds;

  // Win Go live current-round pools & payout simulator
  const wgTotalPool = currentBets.reduce((acc, b) => acc + b.amount, 0);
  const greenPool = currentBets.filter(b => b.target === 'GREEN').reduce((acc, b) => acc + b.amount, 0);
  const redPool = currentBets.filter(b => b.target === 'RED').reduce((acc, b) => acc + b.amount, 0);
  const violetPool = currentBets.filter(b => b.target === 'VIOLET').reduce((acc, b) => acc + b.amount, 0);
  const bigPool = currentBets.filter(b => b.target === 'BIG').reduce((acc, b) => acc + b.amount, 0);
  const smallPool = currentBets.filter(b => b.target === 'SMALL').reduce((acc, b) => acc + b.amount, 0);

  const numbersPool: number[] = Array(10).fill(0);
  currentBets.forEach(b => {
    if (typeof b.target === 'number' && b.target >= 0 && b.target <= 9) {
      numbersPool[b.target] += b.amount;
    }
  });

  const outcomeSimulations = Array.from({ length: 10 }, (_, num) => {
    const details = getNumberDetails(num);
    let simulatedPayout = 0;
    currentBets.forEach(b => {
      simulatedPayout += gameEngine.calculateBetPayoutForNumber(b, num, details.color, details.size);
    });
    return {
      num,
      color: details.colorName,
      badgeBg: details.badgeBg,
      size: details.size,
      betsOnNumber: numbersPool[num],
      simulatedPayout,
      houseProfit: wgTotalPool - simulatedPayout,
    };
  });
  const lowestPayoutSim = [...outcomeSimulations].sort((a, b) => a.simulatedPayout - b.simulatedPayout)[0];
  const wgHistoryTurnover = history.reduce((a, h) => a + h.totalBetsAmount, 0);

  // Win Go handlers
  const handleWgMode = (mode: AdminResultMode) => {
    if (mode === 'MANUAL_OVERRIDE' && selectedForceNumber === null && !adminSettings.manualOverrideColor) {
      gameEngine.updateAdminSettings({ mode, manualOverrideNumber: 0, manualOverrideColor: null });
    } else {
      gameEngine.updateAdminSettings({ mode });
    }
    triggerNotice(`Win Go mode → ${mode.replace('_', ' ')}`);
  };

  const handleWgForceNum = (num: number) => {
    gameEngine.updateAdminSettings({
      mode: 'MANUAL_OVERRIDE',
      manualOverrideNumber: num,
      manualOverrideColor: null,
    });
    triggerNotice(`Win Go forced → #${num} (${getNumberDetails(num).colorName})`);
  };

  const handleWgForceGroup = (group: WinGoForceGroup) => {
    if (!group) return;
    gameEngine.updateAdminSettings({
      mode: 'MANUAL_OVERRIDE',
      manualOverrideNumber: null,
      manualOverrideColor: group,
    });
    triggerNotice(`Win Go forced group → ${group}`);
  };

  // Aviator handlers
  const handleAvMode = (mode: AviatorAdminMode) => {
    gameEngine.updateAviatorAdmin({ mode });
    triggerNotice(`Aviator mode → ${mode.replace('_', ' ')}`);
  };

  const handleAvForceCrash = (val: number) => {
    const clean = Math.min(100, Math.max(1.0, Math.round(val * 100) / 100));
    setAviatorCrashInput(clean.toFixed(2));
    gameEngine.updateAviatorAdmin({ mode: 'MANUAL_CRASH', forcedNextCrash: clean });
    triggerNotice(`Aviator next crash forced → ${clean.toFixed(2)}x`);
  };

  // Chicken handlers
  const handleChMode = (mode: ChickenAdminMode) => {
    gameEngine.updateChickenAdmin({ mode });
    triggerNotice(`Chicken mode → ${mode.replace('_', ' ')}`);
  };

  const handleChManual = (manualNextStep: ChickenManualNext) => {
    gameEngine.updateChickenAdmin({ manualNextStep });
    triggerNotice(
      manualNextStep === 'AUTO'
        ? 'Chicken manual override cleared'
        : `Chicken next jump forced → ${manualNextStep}`
    );
  };

  // Wallet handlers
  const handleAdjustBalance = (amt: number) => {
    gameEngine.adjustUserBalance(amt);
    triggerNotice(`₹${amt > 0 ? '+' : ''}${amt.toLocaleString('en-IN')} updated in wallet`);
  };

  const handleResetStats = (game?: GameKey) => {
    gameEngine.resetGameStats(game);
    triggerNotice(game ? `${game.toUpperCase()} stats reset` : 'All game stats reset');
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'OVERVIEW', label: 'All', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'WINGO', label: 'Win Go', icon: <Target className="w-3.5 h-3.5" /> },
    { id: 'AVIATOR', label: 'Aviator', icon: <Plane className="w-3.5 h-3.5" /> },
    { id: 'CHICKEN', label: 'Chicken', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'KENO', label: 'Keno', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'SPACEDICE', label: 'Dice', icon: <Dices className="w-3.5 h-3.5" /> },
    { id: 'WHEEL', label: 'Wheel', icon: <Disc className="w-3.5 h-3.5" /> },
    { id: 'WALLET', label: 'Wallet', icon: <DollarSign className="w-3.5 h-3.5" /> },
  ];

  const gameOverviewList: {
    key: GameKey;
    tab: AdminTab;
    name: string;
    enabled: boolean;
    modeLabel: string;
    targetEdge: string;
    accent: string;
    onToggle: () => void;
  }[] = [
    {
      key: 'wingo',
      tab: 'WINGO',
      name: 'Win Go 30s',
      enabled: adminSettings.enabled,
      modeLabel:
        adminSettings.mode === 'MANUAL_OVERRIDE'
          ? selectedForceNumber !== null
            ? `FORCE #${selectedForceNumber}`
            : `FORCE ${adminSettings.manualOverrideColor}`
          : adminSettings.mode === 'WIN_CHANCE'
            ? `WIN ${adminSettings.playerWinChancePercent}%`
            : adminSettings.mode === 'LOWEST_PAYOUT'
              ? 'SMART PROFIT'
              : 'FAIR RNG',
      targetEdge: `${adminSettings.houseMarginPercent}% Margin`,
      accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
      onToggle: () => {
        const next = !adminSettings.enabled;
        gameEngine.updateAdminSettings({ enabled: next });
        triggerNotice(`Win Go ${next ? 'ENABLED' : 'PAUSED'}`);
      },
    },
    {
      key: 'aviator',
      tab: 'AVIATOR',
      name: 'Aviator Crash',
      enabled: avCfg.enabled,
      modeLabel:
        avCfg.forcedNextCrash !== null
          ? `FORCE ${avCfg.forcedNextCrash.toFixed(2)}x`
          : avCfg.mode.replace('_', ' '),
      targetEdge: `${avCfg.houseEdgePercent}% Edge`,
      accent: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
      onToggle: () => {
        const next = !avCfg.enabled;
        gameEngine.updateAviatorAdmin({ enabled: next });
        triggerNotice(`Aviator ${next ? 'ENABLED' : 'MAINTENANCE'}`);
      },
    },
    {
      key: 'chicken',
      tab: 'CHICKEN',
      name: 'Chicken vs Zombies',
      enabled: chCfg.enabled,
      modeLabel:
        chCfg.manualNextStep !== 'AUTO'
          ? `NEXT ${chCfg.manualNextStep}`
          : chCfg.mode.replace('_', ' '),
      targetEdge: `${chCfg.houseProfitPercent}% Profit`,
      accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
      onToggle: () => {
        const next = !chCfg.enabled;
        gameEngine.updateChickenAdmin({ enabled: next });
        triggerNotice(`Chicken Road ${next ? 'ENABLED' : 'PAUSED'}`);
      },
    },
    {
      key: 'keno',
      tab: 'KENO',
      name: 'Neon Keno',
      enabled: knCfg.enabled,
      modeLabel:
        knCfg.manualHitCount !== null
          ? `FORCE ${knCfg.manualHitCount} HITS`
          : knCfg.mode.replace('_', ' '),
      targetEdge: `${knCfg.houseProfitPercent}% Profit`,
      accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
      onToggle: () => {
        const next = !knCfg.enabled;
        gameEngine.updateKenoAdmin({ enabled: next });
        triggerNotice(`Neon Keno ${next ? 'ENABLED' : 'PAUSED'}`);
      },
    },
    {
      key: 'spacedice',
      tab: 'SPACEDICE',
      name: 'Space Dice 3D',
      enabled: sdCfg.enabled,
      modeLabel:
        sdCfg.forcedOutcome !== 'AUTO'
          ? `NEXT ${sdCfg.forcedOutcome}`
          : sdCfg.mode.replace('_', ' '),
      targetEdge: `${sdCfg.houseProfitPercent}% Profit`,
      accent: 'text-amber-300 border-amber-400/30 bg-indigo-500/15',
      onToggle: () => {
        const next = !sdCfg.enabled;
        gameEngine.updateSpaceDiceAdmin({ enabled: next });
        triggerNotice(`Space Dice ${next ? 'ENABLED' : 'PAUSED'}`);
      },
    },
    {
      key: 'wheel',
      tab: 'WHEEL',
      name: 'Mini Roulette Wheel',
      enabled: whCfg.enabled,
      modeLabel:
        whCfg.manualNumber !== null
          ? `FORCE #${whCfg.manualNumber}`
          : whCfg.mode.replace('_', ' '),
      targetEdge: `${whCfg.houseProfitPercent}% Profit`,
      accent: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
      onToggle: () => {
        const next = !whCfg.enabled;
        gameEngine.updateWheelAdmin({ enabled: next });
        triggerNotice(`Wheel ${next ? 'ENABLED' : 'PAUSED'}`);
      },
    },
  ];

  return (
    <div className="px-3 py-4 space-y-4 max-w-5xl mx-auto">
      {/* Live Toast Notice */}
      {actionNotice && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-2 text-amber-200 text-xs font-semibold shadow-lg sticky top-12 z-30 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Header + Grand Totals */}
      <div className="bg-slate-900 border border-rose-900/50 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white font-display leading-tight">
                Master Game Control
              </h2>
              <p className="text-[10.5px] text-slate-400 font-mono">
                Separate control for every game · Real-time sync
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
            {totalRoundsAll} Bets
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-800">
          <div className="bg-slate-950/90 p-2.5 rounded-xl border border-slate-800">
            <span className="text-[9.5px] font-mono text-slate-400 uppercase block">Total Wagered</span>
            <span className="text-sm font-black text-white font-mono tabular-nums">{formatINR(totalWageredAll)}</span>
          </div>
          <div className="bg-slate-950/90 p-2.5 rounded-xl border border-slate-800">
            <span className="text-[9.5px] font-mono text-slate-400 uppercase block">Total Payout</span>
            <span className="text-sm font-black text-amber-300 font-mono tabular-nums">{formatINR(totalPayoutAll)}</span>
          </div>
          <div className="bg-slate-950/90 p-2.5 rounded-xl border border-slate-800">
            <span className="text-[9.5px] font-mono text-slate-400 uppercase block">House Profit</span>
            <span
              className={`text-sm font-black font-mono tabular-nums ${
                netProfitAll >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {netProfitAll >= 0 ? '+' : ''}
              {formatINR(netProfitAll)}
            </span>
          </div>
          <div className="bg-slate-950/90 p-2.5 rounded-xl border border-slate-800">
            <span className="text-[9.5px] font-mono text-slate-400 uppercase block">House Margin</span>
            <span className="text-sm font-black text-indigo-300 font-mono tabular-nums">
              {calcMargin(totalWageredAll, totalPayoutAll)}
            </span>
          </div>
        </div>
      </div>

      {/* Tab Navigation Bar (4x2 spacious grid for 8 tabs) */}
      <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        {tabs.map(t => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`py-2 px-0.5 rounded-xl text-[9.5px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-b from-rose-500 to-rose-700 text-white shadow-md shadow-rose-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              {t.icon}
              <span className="leading-none">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: ALL GAMES OVERVIEW ==================== */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-3">
          {(onOpenCricket || onOpenHierarchy) && (
            <div className="bg-gradient-to-r from-[#0e234e] to-[#0b2a34] border border-cyan-500/35 rounded-2xl p-3.5 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 font-bold">
                Cricket Exchange &amp; ID Hierarchy
              </div>
              <div className="grid grid-cols-2 gap-2">
                {onOpenHierarchy && (
                  <button
                    onClick={onOpenHierarchy}
                    className="py-2 px-2.5 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer active:scale-95"
                  >
                    Super / Master / Agent IDs
                  </button>
                )}
                {onOpenCricket && (
                  <button
                    onClick={onOpenCricket}
                    className="py-2 px-2.5 rounded-xl bg-emerald-400 text-slate-950 text-[11px] font-black cursor-pointer active:scale-95"
                  >
                    Cricket Odds &amp; Book
                  </button>
                )}
              </div>
            </div>
          )}

          {gameOverviewList.map(g => {
            const st = stats[g.key];
            const profit = st.wagered - st.payout;
            return (
              <div
                key={g.key}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-white font-display">{g.name}</h3>
                      <span className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border ${g.accent}`}>
                        {g.modeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {g.targetEdge} · {st.rounds} rounds ({st.wins}W / {st.losses}L)
                    </p>
                  </div>

                  <button
                    onClick={g.onToggle}
                    className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-mono font-black flex items-center gap-1 border cursor-pointer shrink-0 ${
                      g.enabled
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{g.enabled ? 'LIVE' : 'OFF'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center font-mono">
                  <div className="bg-slate-950 rounded-xl p-2 border border-slate-800">
                    <span className="text-[9px] text-slate-400 block uppercase">Wagered</span>
                    <span className="text-xs font-bold text-white">{formatINR(st.wagered)}</span>
                  </div>
                  <div className="bg-slate-950 rounded-xl p-2 border border-slate-800">
                    <span className="text-[9px] text-slate-400 block uppercase">Payout</span>
                    <span className="text-xs font-bold text-amber-300">{formatINR(st.payout)}</span>
                  </div>
                  <div className="bg-slate-950 rounded-xl p-2 border border-slate-800">
                    <span className="text-[9px] text-slate-400 block uppercase">Profit</span>
                    <span className={`text-xs font-bold ${profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {profit >= 0 ? '+' : ''}
                      {formatINR(profit)}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab(g.tab)}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-300" />
                  <span>Open {g.name} Controls</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            );
          })}

          <button
            onClick={() => handleResetStats()}
            className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-rose-500/40 text-xs font-mono font-bold text-slate-300 hover:text-rose-300 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Per-Game Profit Stats</span>
          </button>
        </div>
      )}

      {/* ==================== TAB 2: WIN GO 30s ==================== */}
      {activeTab === 'WINGO' && (
        <div className="space-y-4">
          {/* Win Go Header & Quick Actions */}
          <div className="bg-slate-900 border border-emerald-900/50 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white font-display flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-400" />
                  Win Go 30s Control
                </h3>
                <p className="text-[10.5px] font-mono text-slate-400">
                  Period {currentPeriod.periodId} · {currentPeriod.status} · {remainingSeconds}s
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !adminSettings.enabled;
                  gameEngine.updateAdminSettings({ enabled: next });
                  triggerNotice(`Win Go ${next ? 'LIVE' : 'OFF'}`);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-mono font-black flex items-center gap-1 border cursor-pointer ${
                  adminSettings.enabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <Power className="w-3 h-3" />
                {adminSettings.enabled ? 'LIVE' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const isPaused = !adminSettings.isPaused;
                  gameEngine.updateAdminSettings({ isPaused });
                  triggerNotice(isPaused ? 'Win Go timer paused' : 'Win Go timer resumed');
                }}
                className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                  adminSettings.isPaused
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                {adminSettings.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{adminSettings.isPaused ? 'Resume Timer' : 'Pause Timer'}</span>
              </button>

              <button
                onClick={() => {
                  gameEngine.forceInstantSettle();
                  triggerNotice('Win Go round settled instantly!');
                }}
                className="py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Instant Settle</span>
              </button>
            </div>

            {/* 4 Mode Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {(
                [
                  { id: 'MANUAL_OVERRIDE', label: 'Manual Force', desc: 'Exact # or color', cls: 'border-rose-500 bg-rose-500/15 text-rose-300' },
                  { id: 'WIN_CHANCE', label: 'Win Chance %', desc: 'Custom player odds', cls: 'border-amber-500 bg-amber-500/15 text-amber-300' },
                  { id: 'LOWEST_PAYOUT', label: 'Smart Profit', desc: 'Lowest payout win', cls: 'border-emerald-500 bg-emerald-500/15 text-emerald-300' },
                  { id: 'FAIR_RNG', label: 'Fair RNG', desc: 'Unbiased random', cls: 'border-indigo-500 bg-indigo-500/15 text-indigo-300' },
                ] as { id: AdminResultMode; label: string; desc: string; cls: string }[]
              ).map(m => (
                <button
                  key={m.id}
                  onClick={() => handleWgMode(m.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    adminSettings.mode === m.id ? m.cls : 'border-slate-800 bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{m.label}</span>
                    {adminSettings.mode === m.id && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-0.5">{m.desc}</span>
                </button>
              ))}
            </div>

            {/* Player Win Chance % Slider */}
            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-300 font-bold">Player Win Chance %</span>
                <span className="text-amber-300 font-black">{adminSettings.playerWinChancePercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={adminSettings.playerWinChancePercent}
                onChange={e =>
                  gameEngine.updateAdminSettings({
                    mode: 'WIN_CHANCE',
                    playerWinChancePercent: Number(e.target.value),
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>House Favored (0%)</span>
                <span>Balanced (50%)</span>
                <span>Player Favored (100%)</span>
              </div>
            </div>

            {/* Force Color / Big / Small Quick Group */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-mono font-bold text-slate-300 uppercase">
                  Force Color / Size
                </span>
                {adminSettings.mode === 'MANUAL_OVERRIDE' && (
                  <button
                    onClick={() => {
                      gameEngine.updateAdminSettings({
                        mode: 'FAIR_RNG',
                        manualOverrideNumber: null,
                        manualOverrideColor: null,
                      });
                      triggerNotice('Win Go override cleared');
                    }}
                    className="text-[10.5px] text-rose-400 underline font-mono cursor-pointer"
                  >
                    Clear Override
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'GREEN', bg: 'bg-emerald-600' },
                    { id: 'RED', bg: 'bg-rose-600' },
                    { id: 'VIOLET', bg: 'bg-purple-600' },
                    { id: 'BIG', bg: 'bg-amber-600' },
                    { id: 'SMALL', bg: 'bg-cyan-600' },
                  ] as { id: WinGoForceGroup; bg: string }[]
                ).map(g => {
                  const active =
                    adminSettings.mode === 'MANUAL_OVERRIDE' &&
                    adminSettings.manualOverrideNumber === null &&
                    adminSettings.manualOverrideColor === g.id;
                  return (
                    <button
                      key={g.id}
                      onClick={() => handleWgForceGroup(g.id)}
                      className={`py-2 rounded-lg text-[10px] font-black text-white cursor-pointer border ${g.bg} ${
                        active ? 'ring-2 ring-white border-white scale-105' : 'border-transparent opacity-85 hover:opacity-100'
                      }`}
                    >
                      {g.id}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Force Exact Number 0-9 */}
            <div className="space-y-1.5">
              <span className="text-[10.5px] font-mono font-bold text-slate-300 uppercase block">
                Force Exact Number (0–9)
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: 10 }, (_, num) => {
                  const details = getNumberDetails(num);
                  const isSel = adminSettings.mode === 'MANUAL_OVERRIDE' && selectedForceNumber === num;
                  const isSmart = adminSettings.mode === 'LOWEST_PAYOUT' && lowestPayoutSim.num === num;
                  return (
                    <button
                      key={num}
                      onClick={() => handleWgForceNum(num)}
                      className={`h-11 rounded-xl flex flex-col items-center justify-center border cursor-pointer relative ${
                        isSel
                          ? 'ring-2 ring-rose-400 border-white scale-105'
                          : isSmart
                            ? 'ring-2 ring-emerald-400 border-emerald-300'
                            : 'border-slate-800'
                      }`}
                      style={{ background: details.badgeBg }}
                    >
                      <span className="text-base font-black text-white font-mono leading-none">{num}</span>
                      <span className="text-[8px] font-bold text-white/90 uppercase">{details.size}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Pool + Settings */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span className="flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-amber-400" />
                Live Round Pool
              </span>
              <span className="font-mono text-amber-300">{formatINR(wgTotalPool)}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
              <div className="bg-emerald-950/50 border border-emerald-800/50 p-2 rounded-lg">
                <span className="text-[9px] text-emerald-400 block">GREEN</span>
                <span className="text-xs font-bold text-emerald-200">{formatINR(greenPool)}</span>
              </div>
              <div className="bg-purple-950/50 border border-purple-800/50 p-2 rounded-lg">
                <span className="text-[9px] text-purple-400 block">VIOLET</span>
                <span className="text-xs font-bold text-purple-200">{formatINR(violetPool)}</span>
              </div>
              <div className="bg-rose-950/50 border border-rose-800/50 p-2 rounded-lg">
                <span className="text-[9px] text-rose-400 block">RED</span>
                <span className="text-xs font-bold text-rose-200">{formatINR(redPool)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-center font-mono">
              <div className="bg-slate-950 border border-slate-800 p-2 rounded-lg">
                <span className="text-[9px] text-amber-400 block">BIG (5–9)</span>
                <span className="text-xs font-bold text-slate-200">{formatINR(bigPool)}</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 p-2 rounded-lg">
                <span className="text-[9px] text-cyan-400 block">SMALL (0–4)</span>
                <span className="text-xs font-bold text-slate-200">{formatINR(smallPool)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800">
              <span className="text-slate-300">Bot Bets</span>
              <button
                onClick={() => gameEngine.updateAdminSettings({ botBetting: !adminSettings.botBetting })}
                className={`px-3 py-1 rounded-lg text-[10.5px] font-mono font-bold cursor-pointer ${
                  adminSettings.botBetting
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {adminSettings.botBetting ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Round Duration</span>
              <div className="flex gap-1">
                {[15, 30, 60].map(dur => (
                  <button
                    key={dur}
                    onClick={() => gameEngine.updateAdminSettings({ roundDuration: dur })}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-bold cursor-pointer ${
                      adminSettings.roundDuration === dur
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {dur}s
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              History turnover incl. bots: {formatINR(wgHistoryTurnover)}
            </p>
          </div>

          {/* Outcome Simulator Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              0–9 House Profit Simulator
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[9.5px] uppercase">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-1">Payout</th>
                    <th className="py-2 px-1">Profit</th>
                    <th className="py-2 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {outcomeSimulations.map(sim => (
                    <tr key={sim.num}>
                      <td className="py-2 pr-2 font-bold text-white flex items-center gap-1.5">
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black text-white"
                          style={{ background: sim.badgeBg }}
                        >
                          {sim.num}
                        </span>
                        <span className="text-[10px] text-slate-400">{sim.size}</span>
                      </td>
                      <td className="py-2 px-1 text-amber-300">{formatINR(sim.simulatedPayout)}</td>
                      <td
                        className={`py-2 px-1 font-bold ${
                          sim.houseProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {sim.houseProfit >= 0 ? '+' : ''}
                        {formatINR(sim.houseProfit)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          onClick={() => handleWgForceNum(sim.num)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
                        >
                          Force
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: AVIATOR CRASH ==================== */}
      {activeTab === 'AVIATOR' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-rose-900/50 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white font-display flex items-center gap-2">
                  <Plane className="w-4 h-4 text-rose-400" />
                  Aviator Crash Control
                </h3>
                <p className="text-[10.5px] font-mono text-slate-400">
                  Profit: {formatINR(stats.aviator.wagered - stats.aviator.payout)} · Margin:{' '}
                  {calcMargin(stats.aviator.wagered, stats.aviator.payout)}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !avCfg.enabled;
                  gameEngine.updateAviatorAdmin({ enabled: next });
                  triggerNotice(`Aviator ${next ? 'LIVE' : 'MAINTENANCE'}`);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-mono font-black flex items-center gap-1 border cursor-pointer ${
                  avCfg.enabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <Power className="w-3 h-3" />
                {avCfg.enabled ? 'LIVE' : 'OFF'}
              </button>
            </div>

            {/* Aviator Mode Switcher */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'AUTO_MARGIN', label: 'Auto Margin', desc: 'Use Edge % & Instant %', cls: 'border-indigo-500 bg-indigo-500/15 text-indigo-300' },
                  { id: 'LOW_WIN', label: 'Low Win (House)', desc: 'Frequent early crashes', cls: 'border-rose-500 bg-rose-500/15 text-rose-300' },
                  { id: 'HIGH_WIN', label: 'High Win (Promo)', desc: 'Generous high flights', cls: 'border-emerald-500 bg-emerald-500/15 text-emerald-300' },
                  { id: 'MANUAL_CRASH', label: 'Manual Crash', desc: 'Exact multiplier force', cls: 'border-amber-500 bg-amber-500/15 text-amber-300' },
                ] as { id: AviatorAdminMode; label: string; desc: string; cls: string }[]
              ).map(m => (
                <button
                  key={m.id}
                  onClick={() => handleAvMode(m.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    avCfg.mode === m.id ? m.cls : 'border-slate-800 bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{m.label}</span>
                    {avCfg.mode === m.id && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-0.5">{m.desc}</span>
                </button>
              ))}
            </div>

            {/* Manual Force Next Crash Point */}
            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" />
                  Force Next Crash Point
                </span>
                {avCfg.forcedNextCrash !== null && (
                  <button
                    onClick={() => {
                      gameEngine.updateAviatorAdmin({ forcedNextCrash: null, mode: 'AUTO_MARGIN' });
                      triggerNotice('Aviator manual crash cleared');
                    }}
                    className="text-[10.5px] font-mono text-rose-400 underline cursor-pointer"
                  >
                    Clear ({avCfg.forcedNextCrash.toFixed(2)}x)
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.05"
                  min={1}
                  max={100}
                  value={aviatorCrashInput}
                  onChange={e => setAviatorCrashInput(e.target.value)}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono font-black text-white outline-none focus:border-amber-400"
                  placeholder="2.00"
                />
                <button
                  onClick={() => handleAvForceCrash(Number(aviatorCrashInput) || 2)}
                  className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  Set Crash
                </button>
              </div>

              <div className="grid grid-cols-6 gap-1">
                {[1.0, 1.2, 1.5, 2.0, 5.0, 10.0].map(v => (
                  <button
                    key={v}
                    onClick={() => handleAvForceCrash(v)}
                    className={`py-1.5 rounded-lg text-[10px] font-mono font-black cursor-pointer ${
                      avCfg.forcedNextCrash === v
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {v.toFixed(1)}x
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-slate-400">Apply Mode:</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => gameEngine.updateAviatorAdmin({ consumeForcedOnce: true })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                      avCfg.consumeForcedOnce ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Next 1 Flight
                  </button>
                  <button
                    onClick={() => gameEngine.updateAviatorAdmin({ consumeForcedOnce: false })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                      !avCfg.consumeForcedOnce ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Repeat Forever
                  </button>
                </div>
              </div>
            </div>

            {/* Sliders: House Edge %, Instant Crash %, Max Multiplier */}
            <div className="space-y-3 bg-slate-950 rounded-xl p-3 border border-slate-800">
              <div>
                <div className="flex justify-between text-xs font-mono mb-1">
                  <span className="text-slate-300 font-bold">House Profit Edge %</span>
                  <span className="text-emerald-400 font-black">
                    {avCfg.houseEdgePercent}% (RTP {100 - avCfg.houseEdgePercent}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={45}
                  value={avCfg.houseEdgePercent}
                  onChange={e =>
                    gameEngine.updateAviatorAdmin({ houseEdgePercent: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono mb-1">
                  <span className="text-slate-300 font-bold">Instant Crash (1.00–1.08x) %</span>
                  <span className="text-rose-400 font-black">{avCfg.instantCrashChancePercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={avCfg.instantCrashChancePercent}
                  onChange={e =>
                    gameEngine.updateAviatorAdmin({ instantCrashChancePercent: Number(e.target.value) })
                  }
                  className="w-full accent-rose-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono mb-1.5">
                  <span className="text-slate-300 font-bold">Max Crash Cap</span>
                  <span className="text-indigo-300 font-black">{avCfg.maxCrashMultiplier}x</span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {[2, 5, 10, 25, 50, 100].map(cap => (
                    <button
                      key={cap}
                      onClick={() => gameEngine.updateAviatorAdmin({ maxCrashMultiplier: cap })}
                      className={`py-1.5 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                        avCfg.maxCrashMultiplier === cap
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {cap}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Auto-Crash House Profit Guard */}
            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Auto Profit Guard (Max Payout ₹)
                </span>
                <span className="text-[10px] font-mono text-emerald-400 font-bold">
                  {avCfg.autoCrashProfitGuard > 0 ? formatINR(avCfg.autoCrashProfitGuard) : 'OFF'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={guardInput}
                  onChange={e => setGuardInput(e.target.value)}
                  placeholder="0 = Off (e.g. 2000)"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-emerald-400"
                />
                <button
                  onClick={() => {
                    const val = Math.max(0, Math.round(Number(guardInput) || 0));
                    gameEngine.updateAviatorAdmin({ autoCrashProfitGuard: val });
                    triggerNotice(val > 0 ? `Aviator profit guard → ${formatINR(val)}` : 'Profit guard turned OFF');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
                >
                  Save
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 500, 1000, 5000, 10000].map(g => (
                  <button
                    key={g}
                    onClick={() => {
                      setGuardInput(g > 0 ? String(g) : '');
                      gameEngine.updateAviatorAdmin({ autoCrashProfitGuard: g });
                      triggerNotice(g > 0 ? `Guard → ${formatINR(g)}` : 'Guard OFF');
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                      avCfg.autoCrashProfitGuard === g
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {g === 0 ? 'OFF' : formatINR(g)}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => handleResetStats('aviator')}
              className="w-full py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400 hover:text-rose-300 cursor-pointer flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Aviator Profit Stats</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: CHICKEN VS ZOMBIES ==================== */}
      {activeTab === 'CHICKEN' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-amber-900/50 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white font-display flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  Chicken vs Zombies Control
                </h3>
                <p className="text-[10.5px] font-mono text-slate-400">
                  Profit: {formatINR(stats.chicken.wagered - stats.chicken.payout)} · Margin:{' '}
                  {calcMargin(stats.chicken.wagered, stats.chicken.payout)}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !chCfg.enabled;
                  gameEngine.updateChickenAdmin({ enabled: next });
                  triggerNotice(`Chicken Road ${next ? 'LIVE' : 'PAUSED'}`);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-mono font-black flex items-center gap-1 border cursor-pointer ${
                  chCfg.enabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <Power className="w-3 h-3" />
                {chCfg.enabled ? 'LIVE' : 'OFF'}
              </button>
            </div>

            {/* One-Tap Manual Next Jump Override */}
            <div className="bg-slate-950 rounded-xl p-3 border border-amber-500/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-300">
                  Manual Next Jump Override
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {chCfg.consumeManualOnce ? '1 Jump' : 'Repeat'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'AUTO', label: 'AUTO', cls: 'bg-slate-700 text-white' },
                    { id: 'WIN', label: 'NEXT WIN ✓', cls: 'bg-emerald-500 text-slate-950' },
                    { id: 'CATCH', label: 'CATCH ✕', cls: 'bg-rose-600 text-white' },
                  ] as { id: ChickenManualNext; label: string; cls: string }[]
                ).map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => handleChManual(opt.id)}
                    className={`py-2.5 rounded-xl text-[11px] font-black font-mono cursor-pointer transition-all ${
                      chCfg.manualNextStep === opt.id
                        ? `${opt.cls} ring-2 ring-white scale-[1.03]`
                        : 'bg-slate-900 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Override Persistence:</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => gameEngine.updateChickenAdmin({ consumeManualOnce: true })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                      chCfg.consumeManualOnce ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Once
                  </button>
                  <button
                    onClick={() => gameEngine.updateChickenAdmin({ consumeManualOnce: false })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                      !chCfg.consumeManualOnce ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Always
                  </button>
                </div>
              </div>
            </div>

            {/* Chicken Global Mode */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'AUTO_MARGIN', label: 'Auto Profit', cls: 'border-indigo-500 bg-indigo-500/15 text-indigo-300' },
                  { id: 'FORCE_WIN', label: 'All Safe', cls: 'border-emerald-500 bg-emerald-500/15 text-emerald-300' },
                  { id: 'FORCE_CATCH', label: 'All Catch', cls: 'border-rose-500 bg-rose-500/15 text-rose-300' },
                ] as { id: ChickenAdminMode; label: string; cls: string }[]
              ).map(m => (
                <button
                  key={m.id}
                  onClick={() => handleChMode(m.id)}
                  className={`py-2.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    chCfg.mode === m.id ? m.cls : 'border-slate-800 bg-slate-950 text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* House Profit % Slider & Max Safe Steps Cap */}
            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-3">
              <div>
                <div className="flex justify-between text-xs font-mono mb-1">
                  <span className="text-slate-300 font-bold">House Profit Cut %</span>
                  <span className="text-emerald-400 font-black">{chCfg.houseProfitPercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={chCfg.houseProfitPercent}
                  onChange={e =>
                    gameEngine.updateChickenAdmin({ houseProfitPercent: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono mb-1.5">
                  <span className="text-slate-300 font-bold">Max Safe Steps Cap</span>
                  <span className="text-amber-300 font-black">
                    {chCfg.maxSafeSteps === 0 ? 'Unlimited' : `Catch after ${chCfg.maxSafeSteps}`}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {[0, 2, 3, 5, 8, 10].map(cap => (
                    <button
                      key={cap}
                      onClick={() => gameEngine.updateChickenAdmin({ maxSafeSteps: cap })}
                      className={`py-1.5 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                        chCfg.maxSafeSteps === cap
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {cap === 0 ? 'Off' : cap}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Winning Chance Sliders (Global Override OR Per-Difficulty) */}
            <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-slate-200">
                  Step Winning Chance %
                </span>
                <button
                  onClick={() =>
                    gameEngine.updateChickenAdmin({ useGlobalWinChance: !chCfg.useGlobalWinChance })
                  }
                  className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                    chCfg.useGlobalWinChance
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {chCfg.useGlobalWinChance ? 'GLOBAL ON' : 'PER MODE'}
                </button>
              </div>

              {chCfg.useGlobalWinChance ? (
                <div>
                  <div className="flex justify-between text-xs font-mono mb-1">
                    <span className="text-slate-400">All Difficulties Win %</span>
                    <span className="text-amber-300 font-black">
                      {chCfg.globalWinChancePercent}% → eff.{' '}
                      {Math.max(
                        5,
                        Math.min(
                          98,
                          Math.round(chCfg.globalWinChancePercent * (1 - chCfg.houseProfitPercent / 100))
                        )
                      )}
                      %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={98}
                    value={chCfg.globalWinChancePercent}
                    onChange={e =>
                      gameEngine.updateChickenAdmin({ globalWinChancePercent: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(['EASY', 'MEDIUM', 'HARD', 'EXPERT'] as ChickenDifficultyKey[]).map(diff => {
                    const base = chCfg.difficultyWinChance[diff];
                    const eff = Math.max(
                      5,
                      Math.min(98, Math.round(base * (1 - chCfg.houseProfitPercent / 100)))
                    );
                    return (
                      <div key={diff}>
                        <div className="flex justify-between text-[11px] font-mono mb-0.5">
                          <span className="text-slate-300 font-bold">{diff}</span>
                          <span className="text-emerald-300 font-bold">
                            Base {base}% · Eff {eff}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={98}
                          value={base}
                          onChange={e =>
                            gameEngine.updateChickenAdmin({
                              difficultyWinChance: {
                                ...chCfg.difficultyWinChance,
                                [diff]: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              onClick={() => handleResetStats('chicken')}
              className="w-full py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400 hover:text-rose-300 cursor-pointer flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Chicken Profit Stats</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 4B: NEON KENO ==================== */}
      {activeTab === 'KENO' && (
        <div className="space-y-3">
          <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white font-display leading-none">
                    Neon Keno Control
                  </h3>
                  <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                    36-Ball Mechanical Draw Engine
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = !knCfg.enabled;
                  gameEngine.updateKenoAdmin({ enabled: next });
                  triggerNotice(`Neon Keno ${next ? 'LIVE' : 'MAINTENANCE'}`);
                }}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-black border flex items-center gap-1 cursor-pointer ${
                  knCfg.enabled
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{knCfg.enabled ? 'LIVE' : 'OFF'}</span>
              </button>
            </div>

            {/* Live Keno Stats */}
            <div className="grid grid-cols-3 gap-2 text-center font-mono">
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">WAGERED</div>
                <div className="text-xs font-black text-white mt-0.5">{formatINR(stats.keno.wagered)}</div>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">PAYOUT</div>
                <div className="text-xs font-black text-amber-300 mt-0.5">{formatINR(stats.keno.payout)}</div>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">PROFIT</div>
                <div
                  className={`text-xs font-black mt-0.5 ${
                    stats.keno.wagered - stats.keno.payout >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatINR(stats.keno.wagered - stats.keno.payout)}
                </div>
              </div>
            </div>

            {/* Draw Mode Selector */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Draw Algorithm Mode
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['AUTO_MARGIN', 'FORCE_WIN', 'FORCE_LOSE'] as KenoAdminMode[]).map(mode => (
                  <button
                    key={mode}
                    onClick={() => {
                      gameEngine.updateKenoAdmin({ mode });
                      triggerNotice(`Keno mode → ${mode.replace('_', ' ')}`);
                    }}
                    className={`py-2 rounded-xl text-[10px] font-mono font-black border cursor-pointer transition-all ${
                      knCfg.mode === mode
                        ? mode === 'FORCE_WIN'
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : mode === 'FORCE_LOSE'
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Manual Exact Hit Override */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="uppercase tracking-wider text-slate-400">Manual Next Draw Hits</span>
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={knCfg.consumeManualOnce}
                    onChange={e => gameEngine.updateKenoAdmin({ consumeManualOnce: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Once only</span>
                </label>
              </div>
              <div className="grid grid-cols-6 gap-1">
                <button
                  onClick={() => {
                    gameEngine.updateKenoAdmin({ manualHitCount: null });
                    triggerNotice('Keno manual hits → AUTO');
                  }}
                  className={`py-1.5 rounded-lg text-[10px] font-mono font-black border cursor-pointer ${
                    knCfg.manualHitCount === null
                      ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  AUTO
                </button>
                {Array.from({ length: 11 }, (_, h) => (
                  <button
                    key={h}
                    onClick={() => {
                      gameEngine.updateKenoAdmin({ manualHitCount: h });
                      triggerNotice(`Next draw forced → ${h} hits`);
                    }}
                    className={`py-1.5 rounded-lg text-[10px] font-mono font-black border cursor-pointer ${
                      knCfg.manualHitCount === h
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {h}H
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">Player Win Chance</span>
                  <span className="text-cyan-300 font-black">{knCfg.winChancePercent}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={knCfg.winChancePercent}
                  onChange={e => gameEngine.updateKenoAdmin({ winChancePercent: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">House Profit Margin</span>
                  <span className="text-emerald-300 font-black">{knCfg.houseProfitPercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={knCfg.houseProfitPercent}
                  onChange={e => gameEngine.updateKenoAdmin({ houseProfitPercent: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">Max Multiplier Cap</span>
                  <span className="text-amber-300 font-black">{knCfg.maxMultiplierCap}×</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={150}
                  step={5}
                  value={knCfg.maxMultiplierCap}
                  onChange={e => gameEngine.updateKenoAdmin({ maxMultiplierCap: Number(e.target.value) })}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">Draw Speed (per ball)</span>
                  <span className="text-slate-200 font-black">{knCfg.drawSpeedMs}ms</span>
                </div>
                <input
                  type="range"
                  min={120}
                  max={500}
                  step={20}
                  value={knCfg.drawSpeedMs}
                  onChange={e => gameEngine.updateKenoAdmin({ drawSpeedMs: Number(e.target.value) })}
                  className="w-full accent-cyan-300 cursor-pointer"
                />
              </div>
            </div>

            <button
              onClick={() => handleResetStats('keno')}
              className="w-full py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400 hover:text-rose-300 cursor-pointer flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Keno Profit Stats</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 4C: SPACE DICE 3D ==================== */}
      {activeTab === 'SPACEDICE' && (
        <div className="space-y-3">
          <div className="bg-slate-900 border border-amber-400/35 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/25 text-amber-300 flex items-center justify-center">
                  <Dices className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white font-display leading-none">
                    Space Dice 3D Control
                  </h3>
                  <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                    3×3 Cosmic Cubes · 8 Paylines &amp; WILD
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = !sdCfg.enabled;
                  gameEngine.updateSpaceDiceAdmin({ enabled: next });
                  triggerNotice(`Space Dice ${next ? 'LIVE' : 'MAINTENANCE'}`);
                }}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-black border flex items-center gap-1 cursor-pointer ${
                  sdCfg.enabled
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{sdCfg.enabled ? 'LIVE' : 'OFF'}</span>
              </button>
            </div>

            {/* Live Space Dice Stats */}
            <div className="grid grid-cols-3 gap-2 text-center font-mono">
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">WAGERED</div>
                <div className="text-xs font-black text-white mt-0.5">{formatINR(stats.spacedice.wagered)}</div>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">PAYOUT</div>
                <div className="text-xs font-black text-amber-300 mt-0.5">{formatINR(stats.spacedice.payout)}</div>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                <div className="text-[9px] text-slate-400">PROFIT</div>
                <div
                  className={`text-xs font-black mt-0.5 ${
                    stats.spacedice.wagered - stats.spacedice.payout >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatINR(stats.spacedice.wagered - stats.spacedice.payout)}
                </div>
              </div>
            </div>

            {/* Algorithm Mode */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Spin Algorithm Mode
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['AUTO_MARGIN', 'FORCE_WIN', 'FORCE_LOSE'] as SpaceDiceAdminMode[]).map(mode => (
                  <button
                    key={mode}
                    onClick={() => {
                      gameEngine.updateSpaceDiceAdmin({ mode });
                      triggerNotice(`Space Dice mode → ${mode.replace('_', ' ')}`);
                    }}
                    className={`py-2 rounded-xl text-[10px] font-mono font-black border cursor-pointer transition-all ${
                      sdCfg.mode === mode
                        ? mode === 'FORCE_WIN'
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : mode === 'FORCE_LOSE'
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-indigo-500/25 border-amber-300 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* One-Tap Manual Next Spin Outcome */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="uppercase tracking-wider text-slate-400">Manual Next Spin Outcome</span>
                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sdCfg.consumeManualOnce}
                    onChange={e => gameEngine.updateSpaceDiceAdmin({ consumeManualOnce: e.target.checked })}
                    className="accent-amber-400"
                  />
                  <span>Once only</span>
                </label>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['AUTO', 'WIN', 'BIG_WIN', 'LOSE'] as const).map(opt => (
                  <button
                    key={opt}
                    onClick={() => {
                      gameEngine.updateSpaceDiceAdmin({ forcedOutcome: opt });
                      triggerNotice(`Next spin → ${opt.replace('_', ' ')}`);
                    }}
                    className={`py-2 rounded-lg text-[10px] font-mono font-black border cursor-pointer ${
                      sdCfg.forcedOutcome === opt
                        ? opt === 'BIG_WIN'
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : opt === 'WIN'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                            : opt === 'LOSE'
                              ? 'bg-rose-600 text-white border-rose-300'
                              : 'bg-indigo-500 text-white border-indigo-300'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {opt.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">Player Win Chance</span>
                  <span className="text-amber-300 font-black">{sdCfg.winChancePercent}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={sdCfg.winChancePercent}
                  onChange={e => gameEngine.updateSpaceDiceAdmin({ winChancePercent: Number(e.target.value) })}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">House Profit Margin</span>
                  <span className="text-emerald-300 font-black">{sdCfg.houseProfitPercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={sdCfg.houseProfitPercent}
                  onChange={e => gameEngine.updateSpaceDiceAdmin({ houseProfitPercent: Number(e.target.value) })}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">Max Multiplier Cap</span>
                  <span className="text-cyan-300 font-black">{sdCfg.maxMultiplierCap}×</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={50}
                  value={sdCfg.maxMultiplierCap}
                  onChange={e => gameEngine.updateSpaceDiceAdmin({ maxMultiplierCap: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-mono mb-1">
                  <span className="text-slate-300 font-bold">3D Roll Duration</span>
                  <span className="text-slate-200 font-black">{sdCfg.rollDurationMs}ms</span>
                </div>
                <input
                  type="range"
                  min={900}
                  max={2200}
                  step={60}
                  value={sdCfg.rollDurationMs}
                  onChange={e => gameEngine.updateSpaceDiceAdmin({ rollDurationMs: Number(e.target.value) })}
                  className="w-full accent-indigo-400 cursor-pointer"
                />
              </div>
            </div>

            <button
              onClick={() => handleResetStats('spacedice')}
              className="w-full py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400 hover:text-rose-300 cursor-pointer flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Space Dice Profit Stats</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== WHEEL (MINI ROULETTE 0-12) CONTROL ==================== */}
      {activeTab === 'WHEEL' && (
        <div className="space-y-3">
          <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                  <Disc className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white font-display leading-tight">
                    Mini Roulette Wheel (0–12)
                  </h3>
                  <p className="text-[10.5px] text-slate-400 font-mono">
                    Force next pocket, win chance &amp; wheel speed
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = !whCfg.enabled;
                  gameEngine.updateWheelAdmin({ enabled: next });
                  triggerNotice(`Wheel ${next ? 'LIVE' : 'PAUSED'}`);
                }}
                className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black flex items-center gap-1 cursor-pointer border ${
                  whCfg.enabled
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{whCfg.enabled ? 'LIVE' : 'PAUSED'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center font-mono">
              <div className="bg-slate-950 p-2 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Wagered</span>
                <span className="text-xs font-black text-white">{formatINR(stats.wheel.wagered)}</span>
              </div>
              <div className="bg-slate-950 p-2 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Payout</span>
                <span className="text-xs font-black text-amber-300">{formatINR(stats.wheel.payout)}</span>
              </div>
              <div className="bg-slate-950 p-2 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-400 block uppercase">Margin</span>
                <span className="text-xs font-black text-emerald-300">
                  {calcMargin(stats.wheel.wagered, stats.wheel.payout)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">Result Mode</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['AUTO_MARGIN', 'FORCE_WIN', 'FORCE_LOSE'] as WheelAdminMode[]).map(m => (
                  <button
                    key={m}
                    onClick={() => {
                      gameEngine.updateWheelAdmin({ mode: m });
                      triggerNotice(`Wheel mode → ${m.replace('_', ' ')}`);
                    }}
                    className={`py-2 px-1 rounded-xl text-[10px] font-bold border cursor-pointer ${
                      whCfg.mode === m
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-400 uppercase">Force Next Pocket (0–12)</span>
                {whCfg.manualNumber !== null && (
                  <button
                    onClick={() => {
                      gameEngine.updateWheelAdmin({ manualNumber: null });
                      triggerNotice('Wheel manual pocket cleared');
                    }}
                    className="text-[10px] font-bold text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 13 }, (_, n) => {
                  const isRed = [1, 3, 5, 8, 10, 12].includes(n);
                  const active = whCfg.manualNumber === n;
                  return (
                    <button
                      key={n}
                      onClick={() => {
                        gameEngine.updateWheelAdmin({ manualNumber: n });
                        triggerNotice(`Wheel next pocket forced → #${n}`);
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-mono font-black border cursor-pointer ${
                        active ? 'ring-2 ring-amber-300 scale-105' : 'opacity-90'
                      } ${
                        n === 0
                          ? 'bg-emerald-600 border-emerald-300 text-white'
                          : isRed
                            ? 'bg-rose-700 border-rose-400/60 text-white'
                            : 'bg-slate-800 border-slate-600 text-white'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whCfg.consumeManualOnce}
                  onChange={e => gameEngine.updateWheelAdmin({ consumeManualOnce: e.target.checked })}
                  className="accent-emerald-400"
                />
                <span>Consume forced pocket/mode once only</span>
              </label>
            </div>

            <div className="space-y-2.5 pt-1 border-t border-slate-800 text-[11px] font-mono">
              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Player Win Chance</span>
                  <span className="text-emerald-300 font-bold">{whCfg.winChancePercent}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={whCfg.winChancePercent}
                  onChange={e => gameEngine.updateWheelAdmin({ winChancePercent: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>House Profit Margin</span>
                  <span className="text-amber-300 font-bold">{whCfg.houseProfitPercent}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={whCfg.houseProfitPercent}
                  onChange={e => gameEngine.updateWheelAdmin({ houseProfitPercent: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Wheel Spin Duration</span>
                  <span className="text-cyan-300 font-bold">{(whCfg.spinDurationMs / 1000).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={2600}
                  max={5200}
                  step={100}
                  value={whCfg.spinDurationMs}
                  onChange={e => gameEngine.updateWheelAdmin({ spinDurationMs: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>

            <button
              onClick={() => handleResetStats('wheel')}
              className="w-full py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-300 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Wheel Profit Stats</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: WALLET ==================== */}
      {activeTab === 'WALLET' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
          <h3 className="text-sm font-black text-white font-display flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-amber-400" />
            Player Wallet Control
          </h3>

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Player</span>
              <span className="text-white font-bold">{user.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Balance</span>
              <span className="text-base font-black text-emerald-400">{formatINR(user.balance)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Total Wagered</span>
              <span className="text-white">{formatINR(user.totalWagered)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Total Won</span>
              <span className="text-amber-300">{formatINR(user.totalWon)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[500, 1000, 5000, 25000, -1000, -5000].map(amt => (
              <button
                key={amt}
                onClick={() => handleAdjustBalance(amt)}
                className={`py-2 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                  amt > 0
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                }`}
              >
                {amt > 0 ? `+₹${amt.toLocaleString('en-IN')}` : `-₹${Math.abs(amt).toLocaleString('en-IN')}`}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-mono text-slate-400 uppercase block">
              Custom Credit / Debit Amount (₹)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={customCredit}
                onChange={e => setCustomCredit(e.target.value)}
                placeholder="Enter amount..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-amber-400"
              />
              <button
                onClick={() => {
                  const n = Math.abs(Number(customCredit) || 0);
                  if (n > 0) {
                    handleAdjustBalance(n);
                    setCustomCredit('');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
              >
                +Add
              </button>
              <button
                onClick={() => {
                  const n = Math.abs(Number(customCredit) || 0);
                  if (n > 0) {
                    handleAdjustBalance(-n);
                    setCustomCredit('');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
              >
                -Cut
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
