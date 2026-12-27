import React, { useState, useEffect } from 'react';
import { DremHome } from './components/DremHome';
import { GameArena } from './components/GameArena';
import { AdminPanel } from './components/AdminPanel';
import { JiliConsole } from './components/JiliConsole';
import { RulesModal } from './components/RulesModal';
import { WalletModal } from './components/WalletModal';
import { ResultOverlay } from './components/ResultOverlay';
import { AviatorGame } from './components/AviatorGame';
import { ChickenRoadGame } from './components/ChickenRoadGame';
import { ChickenRoad2Game } from './components/ChickenRoad2Game';
import { NeonKenoGame } from './components/NeonKenoGame';
import { SpaceDiceGame } from './components/SpaceDiceGame';
import { MiniRouletteWheelGame } from './components/MiniRouletteWheelGame';
import { LudoGameView } from './components/LudoGameView';
import {
  AndarBaharGame,
  DragonTigerGame,
  JhandiMundaGame,
  MinesProGame,
  PlinkoLiteGame,
  SevenUpDownGame,
  TeenPattiGame,
} from './components/MiniCardGames';
import { CricketExchangeView } from './components/CricketExchangeView';
import { HierarchyManagerView } from './components/HierarchyManagerView';
import { DremBottomNav, BottomNavTab } from './components/DremBottomNav';
import { gameEngine } from './services/gameEngine';
import {
  ChevronLeft,
  Trophy,
  Gift,
  Award,
} from 'lucide-react';

type ActiveView =
  | 'HOME'
  | 'WINGO'
  | 'AVIATOR'
  | 'CHICKEN'
  | 'CHICKEN2'
  | 'KENO'
  | 'SPACEDICE'
  | 'WHEEL'
  | 'LUDO'
  | 'DRAGON_TIGER'
  | 'ANDAR_BAHAR'
  | 'TEEN_PATTI'
  | 'SEVEN_UP'
  | 'MINES'
  | 'JHANDI'
  | 'PLINKO'
  | 'CRICKET'
  | 'HIERARCHY'
  | 'ADMIN'
  | 'JILI_API'
  | 'VIP'
  | 'EARN'
  | 'RACE'
  | 'PROMOS';

export default function App() {
  const [currentTab, setCurrentTab] = useState<ActiveView>('HOME');
  const [walletOpen, setWalletOpen] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [homeSubView, setHomeSubView] = useState<'VIP' | 'EARN' | null>(null);

  const handleBottomTabSelect = (tab: BottomNavTab) => {
    if (tab === 'VIP' || tab === 'EARN') {
      setHomeSubView(tab);
      setCurrentTab('HOME');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setHomeSubView(null);
      setCurrentTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoHome = () => {
    setHomeSubView(null);
    setCurrentTab('HOME');
  };

  const [, setTick] = useState(0);
  useEffect(() => {
    return gameEngine.subscribe(() => setTick((t) => t + 1));
  }, []);

  useEffect(() => {
    const isWingo = currentTab === 'WINGO';
    const isAdmin = currentTab === 'ADMIN';
    gameEngine.setActive(isWingo || isAdmin, isWingo);
    if (!isWingo && gameEngine.lastResultNotice) {
      gameEngine.lastResultNotice = null;
      setTick((t) => t + 1);
    }
    return () => {
      gameEngine.setActive(false, false);
    };
  }, [currentTab]);

  return (
    <div className="min-h-screen bg-[#080a0d] text-slate-100 flex justify-center items-start selection:bg-[#ff7338]/30">
      {/* Centered Mobile App Shell (430px) */}
      <div className="w-full max-w-[430px] bg-[#111217] min-h-screen relative shadow-2xl overflow-x-clip flex flex-col">
        {/* 1. EXACT DREM HOME LOBBY */}
        {currentTab === 'HOME' && (
          <DremHome
            userBalance={gameEngine.user.balance}
            currentRoundBets={gameEngine.currentRoundBets}
            initialSubView={homeSubView}
            onOpenColorGame={() => {
              setHomeSubView(null);
              setCurrentTab('WINGO');
            }}
            onOpenAviator={() => {
              setHomeSubView(null);
              setCurrentTab('AVIATOR');
            }}
            onOpenChickenRoad={() => {
              setHomeSubView(null);
              setCurrentTab('CHICKEN');
            }}
            onOpenChickenRoad2={() => {
              setHomeSubView(null);
              setCurrentTab('CHICKEN2');
            }}
            onOpenKeno={() => {
              setHomeSubView(null);
              setCurrentTab('KENO');
            }}
            onOpenSpaceDice={() => {
              setHomeSubView(null);
              setCurrentTab('SPACEDICE');
            }}
            onOpenWheel={() => {
              setHomeSubView(null);
              setCurrentTab('WHEEL');
            }}
            onOpenLudo={() => {
              setHomeSubView(null);
              setCurrentTab('LUDO');
            }}
            onOpenDragonTiger={() => {
              setHomeSubView(null);
              setCurrentTab('DRAGON_TIGER');
            }}
            onOpenAndarBahar={() => {
              setHomeSubView(null);
              setCurrentTab('ANDAR_BAHAR');
            }}
            onOpenTeenPatti={() => {
              setHomeSubView(null);
              setCurrentTab('TEEN_PATTI');
            }}
            onOpenSevenUp={() => {
              setHomeSubView(null);
              setCurrentTab('SEVEN_UP');
            }}
            onOpenMines={() => {
              setHomeSubView(null);
              setCurrentTab('MINES');
            }}
            onOpenJhandi={() => {
              setHomeSubView(null);
              setCurrentTab('JHANDI');
            }}
            onOpenPlinko={() => {
              setHomeSubView(null);
              setCurrentTab('PLINKO');
            }}
            onOpenCricket={() => {
              setHomeSubView(null);
              setCurrentTab('CRICKET');
            }}
            onOpenHierarchy={() => {
              setHomeSubView(null);
              setCurrentTab('HIERARCHY');
            }}
            onOpenWallet={() => setWalletOpen(true)}
            onOpenAdmin={() => setCurrentTab('ADMIN')}
            onOpenJiliApi={() => setCurrentTab('JILI_API')}
            onOpenBottomTab={handleBottomTabSelect}
          />
        )}

        {/* 1B. AVIATOR CRASH GAME */}
        {currentTab === 'AVIATOR' && (
          <AviatorGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}

        {/* 1C. CHICKEN ROAD GAME */}
        {currentTab === 'CHICKEN' && (
          <ChickenRoadGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}

        {/* 1C-B. CHICKEN ROAD 2 (HIGHWAY TRAFFIC CLONE) */}
        {currentTab === 'CHICKEN2' && (
          <ChickenRoad2Game
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}

        {/* 1C-2. NEON KENO MECHANICAL DRAW */}
        {currentTab === 'KENO' && (
          <NeonKenoGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
            onOpenAdmin={() => setCurrentTab('ADMIN')}
          />
        )}

        {/* 1C-3. SPACE DICE 3D COSMIC SLOT */}
        {currentTab === 'SPACEDICE' && (
          <SpaceDiceGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
            onOpenAdmin={() => setCurrentTab('ADMIN')}
          />
        )}

        {/* 1C-4. MINI ROULETTE WHEEL (0-12) */}
        {currentTab === 'WHEEL' && (
          <MiniRouletteWheelGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
            onOpenAdmin={() => setCurrentTab('ADMIN')}
          />
        )}

        {/* 1C-5. ROYAL LUDO (from Rayan-code2/Cricket) */}
        {currentTab === 'LUDO' && (
          <LudoGameView
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}

        {/* 1C-6. COMPACT CARD & ARCADE MINI-GAMES */}
        {currentTab === 'DRAGON_TIGER' && (
          <DragonTigerGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'ANDAR_BAHAR' && (
          <AndarBaharGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'TEEN_PATTI' && (
          <TeenPattiGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'SEVEN_UP' && (
          <SevenUpDownGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'MINES' && (
          <MinesProGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'JHANDI' && (
          <JhandiMundaGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}
        {currentTab === 'PLINKO' && (
          <PlinkoLiteGame
            userBalance={gameEngine.user.balance}
            onBack={() => setCurrentTab('HOME')}
            onOpenWallet={() => setWalletOpen(true)}
          />
        )}

        {/* 1D. CRICKET EXCHANGE (LIVE ODDS & BETTING) */}
        {currentTab === 'CRICKET' && (
          <CricketExchangeView
            onBack={() => setCurrentTab('HOME')}
            onOpenHierarchy={() => setCurrentTab('HIERARCHY')}
          />
        )}

        {/* 1E. MULTI-ROLE ID HIERARCHY & LEDGER */}
        {currentTab === 'HIERARCHY' && (
          <HierarchyManagerView
            onBack={() => setCurrentTab('HOME')}
            onOpenCricket={() => setCurrentTab('CRICKET')}
          />
        )}

        {/* 2. WIN GO / COLOR PREDICTION ARENA (Rayan-code2/Tplus UI) */}
        {currentTab === 'WINGO' && (
          <div className="bg-[#080d1a] text-slate-100 min-h-screen">
            {!gameEngine.adminSettings.enabled ? (
              <div className="min-h-screen flex flex-col">
                <div className="bg-[#0b1430] px-3.5 py-3 border-b border-blue-950/60 flex items-center justify-between">
                  <button
                    onClick={() => setCurrentTab('HOME')}
                    className="flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white active:scale-95 transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5 text-[#2dd4bf]" />
                    <span>GGB system</span>
                  </button>
                  <button
                    onClick={() => setCurrentTab('ADMIN')}
                    className="px-2.5 py-1 rounded-lg bg-rose-600/25 text-rose-300 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
                  >
                    Admin
                  </button>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300 text-2xl font-black">
                    !
                  </div>
                  <h2 className="text-lg font-display font-black">Win Go Under Maintenance</h2>
                  <p className="text-xs text-slate-400 max-w-[260px]">
                    Admin ne Win Go ko temporarily disable kiya hai. Lobby par wapas jayein ya Admin Panel se LIVE karein.
                  </p>
                  <button
                    onClick={() => setCurrentTab('HOME')}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Back to Lobby
                  </button>
                </div>
              </div>
            ) : (
              <GameArena
                currentPeriod={gameEngine.currentPeriod}
                remainingSeconds={gameEngine.remainingSeconds}
                roundDuration={gameEngine.adminSettings.roundDuration}
                history={gameEngine.history}
                currentRoundBets={gameEngine.currentRoundBets}
                myBetHistory={gameEngine.myBetHistory}
                user={gameEngine.user}
                onPlaceBet={async (t, a) => await gameEngine.placeUserBet(t, a)}
                onChangeDuration={(d) => gameEngine.setRoundDuration(d)}
                onToggleSound={(enabled) => gameEngine.setAudioEnabled(enabled)}
                onOpenRules={() => setRulesOpen(true)}
                onOpenWallet={() => setWalletOpen(true)}
                onOpenAdmin={() => setCurrentTab('ADMIN')}
                onBack={() => setCurrentTab('HOME')}
              />
            )}
          </div>
        )}

        {/* 3. VIP TAB */}
        {currentTab === 'VIP' && (
          <div className="min-h-screen bg-[#111217] p-4 space-y-4 pb-20">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <button
                onClick={() => setCurrentTab('HOME')}
                className="flex items-center gap-1 text-xs font-bold text-[#1ad96a]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <h3 className="text-sm font-bold text-white">VIP Club</h3>
              <div className="w-8" />
            </div>

            <div className="bg-gradient-to-br from-[#1d2532] to-[#131820] border border-amber-500/30 rounded-2xl p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-amber-400 font-bold uppercase">
                  VIP Level {gameEngine.user.vipLevel}
                </span>
                <Award className="w-5 h-5 text-amber-400" />
              </div>
              <div className="text-xl font-black text-white font-display">
                {gameEngine.user.name}
              </div>
              <p className="text-xs text-slate-400">
                Total Wagered: ₹{gameEngine.user.totalWagered.toLocaleString('en-IN')} · Weekly Cashback 1.2% Active
              </p>
              <button
                onClick={() => {
                  gameEngine.adjustUserBalance(500);
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-b from-[#ff8a50] to-[#e24b17] text-white text-xs font-bold shadow-lg"
              >
                Claim ₹500 VIP Weekly Bonus
              </button>
            </div>
          </div>
        )}

        {/* 5. ₹30L RACE TAB */}
        {currentTab === 'RACE' && (
          <div className="min-h-screen bg-[#111217] p-4 space-y-4 pb-24">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <button
                onClick={handleGoHome}
                className="flex items-center gap-1 text-xs font-bold text-[#1ad96a]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <h3 className="text-sm font-bold text-white">₹30L Wager Race</h3>
              <div className="w-8" />
            </div>

            <div className="bg-gradient-to-br from-[#192334] to-[#11161f] border border-cyan-500/20 rounded-2xl p-5 text-center space-y-2">
              <Trophy className="w-9 h-9 text-[#f5a623] mx-auto" />
              <div className="text-2xl font-black text-white font-mono">₹30,00,000</div>
              <p className="text-xs text-slate-400">Monthly Leaderboard Prize Pool · Top 100 Players Paid Daily</p>
              <button
                onClick={() => setCurrentTab('WINGO')}
                className="mt-2 px-5 py-2 rounded-xl bg-[#1ad96a] text-slate-950 text-xs font-bold"
              >
                Play Originals to Climb
              </button>
            </div>
            <DremBottomNav activeTab="RACE" onSelect={handleBottomTabSelect} />
          </div>
        )}

        {/* 6. PROMOS TAB */}
        {currentTab === 'PROMOS' && (
          <div className="min-h-screen bg-[#111217] p-4 space-y-4 pb-24">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <button
                onClick={handleGoHome}
                className="flex items-center gap-1 text-xs font-bold text-[#1ad96a]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <h3 className="text-sm font-bold text-white">Promotions</h3>
              <div className="w-8" />
            </div>

            <div className="bg-[#151920] border border-white/[0.06] rounded-2xl p-4 flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Gift className="w-4 h-4 text-[#ff7338]" />
                  <span>First Crypto / UPI Deposit Bonus</span>
                </div>
                <p className="text-xs text-slate-400">Get +150% bonus on USDT (BSC/ETH/TRC20) deposits</p>
              </div>
              <button
                onClick={() => setWalletOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#ff8a50] to-[#e24b17] text-white text-xs font-bold shrink-0"
              >
                Deposit
              </button>
            </div>
            <DremBottomNav activeTab="PROMOS" onSelect={handleBottomTabSelect} />
          </div>
        )}

        {/* 7. ADMIN CONTROL PANEL */}
        {currentTab === 'ADMIN' && (
          <div className="bg-[#050811] text-slate-100 min-h-screen pb-16">
            <div className="p-3 bg-[#151920] border-b border-slate-800 flex items-center justify-between sticky top-0 z-40">
              <button
                onClick={() => setCurrentTab('HOME')}
                className="text-xs text-[#1ad96a] font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to GGB system</span>
              </button>
              <span className="text-xs font-bold text-rose-400 font-mono">ADMIN CONTROL PANEL</span>
            </div>
            <AdminPanel
              currentPeriod={gameEngine.currentPeriod}
              remainingSeconds={gameEngine.remainingSeconds}
              currentBets={gameEngine.currentRoundBets}
              history={gameEngine.history}
              user={gameEngine.user}
              onOpenCricket={() => setCurrentTab('CRICKET')}
              onOpenHierarchy={() => setCurrentTab('HIERARCHY')}
            />
          </div>
        )}

        {/* 8. JILI API CONSOLE */}
        {currentTab === 'JILI_API' && (
          <div className="bg-[#050811] text-slate-100 min-h-screen pb-16">
            <div className="p-3 bg-[#151920] border-b border-slate-800 flex items-center justify-between sticky top-0 z-40">
              <button
                onClick={() => setCurrentTab('HOME')}
                className="text-xs text-[#1ad96a] font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to GGB system</span>
              </button>
              <span className="text-xs font-bold text-indigo-400 font-mono">JILI API GATEWAY</span>
            </div>
            <JiliConsole userBalance={gameEngine.user.balance} />
          </div>
        )}
      </div>

      {currentTab === 'WINGO' && (
        <ResultOverlay
          resultNotice={gameEngine.lastResultNotice}
          onDismiss={() => {
            gameEngine.lastResultNotice = null;
            setTick((t) => t + 1);
          }}
        />
      )}

      <WalletModal
        isOpen={walletOpen}
        onClose={() => setWalletOpen(false)}
        balance={gameEngine.user.balance}
      />

      <RulesModal
        isOpen={rulesOpen}
        onClose={() => setRulesOpen(false)}
        currentHash={gameEngine.currentPeriod?.hash || ''}
        currentPeriod={gameEngine.currentPeriod?.periodId || ''}
      />
    </div>
  );
}
