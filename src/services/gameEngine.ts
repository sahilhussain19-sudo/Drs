import {
  AdminSettings,
  AllGameStats,
  AviatorAdminConfig,
  BetTarget,
  ChickenAdminConfig,
  ChickenDifficultyKey,
  ColorResult,
  GameKey,
  GamePeriod,
  KenoAdminConfig,
  SpaceDiceAdminConfig,
  WheelAdminConfig,
  UserAccount,
  UserBet
} from '../types/game';
import { jiliApi } from './jiliApi';
import { soundManager } from './audio';

// Helper to determine color characteristics for any number 0-9
export function getNumberDetails(num: number): {
  color: ColorResult;
  size: 'BIG' | 'SMALL';
  colorName: string;
  badgeBg: string;
} {
  const size: 'BIG' | 'SMALL' = num >= 5 ? 'BIG' : 'SMALL';
  
  if (num === 0) {
    return {
      color: 'RED_VIOLET',
      size,
      colorName: 'Red + Violet',
      badgeBg: 'linear-gradient(135deg, #ef4444 50%, #8b5cf6 50%)'
    };
  }
  if (num === 5) {
    return {
      color: 'GREEN_VIOLET',
      size,
      colorName: 'Green + Violet',
      badgeBg: 'linear-gradient(135deg, #10b981 50%, #8b5cf6 50%)'
    };
  }
  if ([1, 3, 7, 9].includes(num)) {
    return {
      color: 'GREEN',
      size,
      colorName: 'Green',
      badgeBg: '#10b981'
    };
  }
  return {
    color: 'RED',
    size,
    colorName: 'Red',
    badgeBg: '#ef4444'
  };
}

// Bot names for realistic betting room
const BOT_NAMES = [
  'Aarav_VIP', 'Rohit777', 'Kavita_Luck', 'Rajesh_Pro', 
  'Vikram_Win', 'Pooja_Club', 'Deepak99', 'Neha_Royale',
  'JiliKing', 'LuckySpinner', 'Vikas_Gold', 'Sneha_Bet'
];

export class GameEngine {
  public currentPeriod!: GamePeriod;
  public history: GamePeriod[] = [];
  public currentRoundBets: UserBet[] = [];
  public myBetHistory: UserBet[] = [];
  public adminSettings: AdminSettings = {
    enabled: true,
    mode: 'FAIR_RNG',
    manualOverrideNumber: null,
    manualOverrideColor: null,
    playerWinChancePercent: 45,
    botBetting: true,
    botVolume: 'MEDIUM',
    roundDuration: 30,
    houseMarginPercent: 5,
    isPaused: false
  };

  public aviatorAdmin: AviatorAdminConfig = {
    enabled: true,
    mode: 'AUTO_MARGIN',
    houseEdgePercent: 4,
    instantCrashChancePercent: 4,
    maxCrashMultiplier: 50,
    forcedNextCrash: null,
    consumeForcedOnce: true,
    autoCrashProfitGuard: 0,
  };

  public chickenAdmin: ChickenAdminConfig = {
    enabled: true,
    mode: 'AUTO_MARGIN',
    houseProfitPercent: 6,
    useGlobalWinChance: false,
    globalWinChancePercent: 75,
    difficultyWinChance: {
      EASY: 88,
      MEDIUM: 83,
      HARD: 78,
      EXPERT: 68,
    },
    maxSafeSteps: 0,
    manualNextStep: 'AUTO',
    consumeManualOnce: true,
  };

  public kenoAdmin: KenoAdminConfig = {
    enabled: true,
    mode: 'AUTO_MARGIN',
    houseProfitPercent: 8,
    winChancePercent: 42,
    maxMultiplierCap: 150,
    drawSpeedMs: 260,
    manualHitCount: null,
    consumeManualOnce: true,
  };

  public spaceDiceAdmin: SpaceDiceAdminConfig = {
    enabled: true,
    mode: 'AUTO_MARGIN',
    houseProfitPercent: 8,
    winChancePercent: 38,
    maxMultiplierCap: 25,
    forcedOutcome: 'AUTO',
    consumeManualOnce: true,
    rollDurationMs: 1380,
  };

  public wheelAdmin: WheelAdminConfig = {
    enabled: true,
    mode: 'AUTO_MARGIN',
    houseProfitPercent: 8,
    winChancePercent: 42,
    manualNumber: null,
    consumeManualOnce: true,
    spinDurationMs: 3600,
  };

  public gameStats: AllGameStats = {
    wingo: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
    aviator: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
    chicken: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
    keno: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
    spacedice: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
    wheel: { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 },
  };

  public user: UserAccount = {
    id: 'USR_PLAYER_1001',
    name: 'Sahil Hussain',
    role: 'PLAYER',
    balance: 50000,
    vipLevel: 5,
    totalWagered: 14500,
    totalWon: 22800,
    avatarSeed: 'casino_vip'
  };

  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private settleTimeout: ReturnType<typeof setTimeout> | null = null;
  private isEngineActive: boolean = false;
  private allowAudio: boolean = false;
  public remainingSeconds: number = 30;
  private subscribers: (() => void)[] = [];
  public lastResultNotice: {
    periodId: string;
    number: number;
    color: ColorResult;
    size: 'BIG' | 'SMALL';
    wonAmount: number;
    betAmount: number;
  } | null = null;

  constructor() {
    this.initSavedData();
    this.seedHistory();
    this.startNewPeriod();
  }

  public setActive(active: boolean, allowAudio: boolean = active) {
    this.allowAudio = active && allowAudio;

    if (active) {
      this.isEngineActive = true;
      if (
        this.currentPeriod.status === 'COMPLETED' &&
        !this.settleTimeout
      ) {
        this.startNewPeriod();
      }
      if (!this.timerInterval && this.currentPeriod.status !== 'COMPLETED') {
        this.startLoop();
      }
      this.notify();
    } else {
      this.isEngineActive = false;
      this.stopLoop();
      this.lastResultNotice = null;
    }
  }

  private stopLoop() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.settleTimeout) {
      clearTimeout(this.settleTimeout);
      this.settleTimeout = null;
    }
  }

  private initSavedData() {
    if (typeof window === 'undefined') return;
    try {
      const savedUser = localStorage.getItem('jili_user_account');
      if (savedUser) {
        this.user = { ...this.user, ...JSON.parse(savedUser) };
      }
      const savedAdmin = localStorage.getItem('jili_admin_settings');
      if (savedAdmin) {
        this.adminSettings = { ...this.adminSettings, ...JSON.parse(savedAdmin) };
      }
      const savedAviatorAdmin = localStorage.getItem('jili_aviator_admin');
      if (savedAviatorAdmin) {
        this.aviatorAdmin = { ...this.aviatorAdmin, ...JSON.parse(savedAviatorAdmin) };
      }
      const savedChickenAdmin = localStorage.getItem('jili_chicken_admin');
      if (savedChickenAdmin) {
        const parsed = JSON.parse(savedChickenAdmin);
        this.chickenAdmin = {
          ...this.chickenAdmin,
          ...parsed,
          difficultyWinChance: {
            ...this.chickenAdmin.difficultyWinChance,
            ...(parsed?.difficultyWinChance || {}),
          },
        };
      }
      const savedKenoAdmin = localStorage.getItem('jili_keno_admin');
      if (savedKenoAdmin) {
        this.kenoAdmin = { ...this.kenoAdmin, ...JSON.parse(savedKenoAdmin) };
      }
      const savedSpaceDiceAdmin = localStorage.getItem('jili_spacedice_admin');
      if (savedSpaceDiceAdmin) {
        this.spaceDiceAdmin = { ...this.spaceDiceAdmin, ...JSON.parse(savedSpaceDiceAdmin) };
      }
      const savedWheelAdmin = localStorage.getItem('jili_wheel_admin');
      if (savedWheelAdmin) {
        this.wheelAdmin = { ...this.wheelAdmin, ...JSON.parse(savedWheelAdmin) };
      }
      const savedStats = localStorage.getItem('jili_per_game_stats');
      if (savedStats) {
        const parsed = JSON.parse(savedStats);
        this.gameStats = {
          wingo: { ...this.gameStats.wingo, ...(parsed?.wingo || {}) },
          aviator: { ...this.gameStats.aviator, ...(parsed?.aviator || {}) },
          chicken: { ...this.gameStats.chicken, ...(parsed?.chicken || {}) },
          keno: { ...this.gameStats.keno, ...(parsed?.keno || {}) },
          spacedice: { ...this.gameStats.spacedice, ...(parsed?.spacedice || {}) },
          wheel: { ...this.gameStats.wheel, ...(parsed?.wheel || {}) },
        };
      }
      const savedBets = localStorage.getItem('jili_my_bet_history');
      if (savedBets) {
        const parsed = JSON.parse(savedBets);
        if (Array.isArray(parsed)) {
          this.myBetHistory = parsed.slice(0, 40);
        }
      }
    } catch {
      // fallback
    }
  }

  public subscribe(cb: () => void) {
    this.subscribers.push(cb);
    return () => {
      this.subscribers = this.subscribers.filter(s => s !== cb);
    };
  }

  private notify() {
    this.subscribers.forEach(cb => cb());
  }

  private saveState() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('jili_user_account', JSON.stringify(this.user));
      localStorage.setItem('jili_admin_settings', JSON.stringify(this.adminSettings));
      localStorage.setItem('jili_aviator_admin', JSON.stringify(this.aviatorAdmin));
      localStorage.setItem('jili_chicken_admin', JSON.stringify(this.chickenAdmin));
      localStorage.setItem('jili_keno_admin', JSON.stringify(this.kenoAdmin));
      localStorage.setItem('jili_spacedice_admin', JSON.stringify(this.spaceDiceAdmin));
      localStorage.setItem('jili_wheel_admin', JSON.stringify(this.wheelAdmin));
      localStorage.setItem('jili_per_game_stats', JSON.stringify(this.gameStats));
      localStorage.setItem('jili_my_bet_history', JSON.stringify(this.myBetHistory.slice(0, 40)));
    } catch {
      // fallback
    }
  }

  private seedHistory() {
    const baseTime = Date.now() - 30 * 30 * 1000;
    const initialList: GamePeriod[] = [];
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    for (let i = 1; i <= 24; i++) {
      const periodId = `${dateStr}${String(100 + i).padStart(4, '0')}`;
      const num = Math.floor(Math.random() * 10);
      const details = getNumberDetails(num);
      initialList.push({
        periodId,
        startTime: baseTime + i * 30000,
        endTime: baseTime + (i + 1) * 30000,
        durationSeconds: 30,
        status: 'COMPLETED',
        resultNumber: num,
        resultColor: details.color,
        resultSize: details.size,
        hash: 'SHA256_' + Math.random().toString(36).substring(2, 10),
        seed: 'SEED_' + Math.random().toString(36).substring(2, 8),
        totalBetsAmount: Math.floor(Math.random() * 8000 + 4000),
        totalPayout: Math.floor(Math.random() * 6000 + 3000)
      });
    }
    this.history = initialList.reverse();
  }

  public startNewPeriod() {
    if (this.settleTimeout) {
      clearTimeout(this.settleTimeout);
      this.settleTimeout = null;
    }

    const nextIdx = this.history.length + 101;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const periodId = `${dateStr}${String(nextIdx).padStart(4, '0')}`;
    const duration = Math.max(10, this.adminSettings.roundDuration || 30);

    this.currentPeriod = {
      periodId,
      startTime: Date.now(),
      endTime: Date.now() + duration * 1000,
      durationSeconds: duration,
      status: 'BETTING',
      hash: 'H_' + Math.random().toString(36).substring(2, 12).toUpperCase(),
      seed: 'S_' + Math.random().toString(36).substring(2, 10),
      totalBetsAmount: 0,
      totalPayout: 0
    };

    this.remainingSeconds = duration;
    this.currentRoundBets = [];
    this.lastResultNotice = null;
    if (this.isEngineActive && !this.timerInterval) {
      this.startLoop();
    }
    this.notify();
  }

  private startLoop() {
    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      if (!this.isEngineActive) {
        this.stopLoop();
        return;
      }
      if (this.adminSettings.isPaused) return;

      if (this.currentPeriod.status === 'BETTING' || this.currentPeriod.status === 'LOCKED') {
        this.remainingSeconds = Math.max(0, this.remainingSeconds - 1);

        // Simulated bot bets during open betting window
        if (
          this.adminSettings.botBetting &&
          this.currentPeriod.status === 'BETTING' &&
          this.remainingSeconds > 5 &&
          Math.random() < 0.65
        ) {
          this.generateBotBet();
        }

        // Sound countdown tick on last 5 seconds (only when Win Go UI is visible)
        if (this.allowAudio && this.remainingSeconds <= 5 && this.remainingSeconds > 0) {
          soundManager.playTick();
        }

        // Lock betting at <= 5s
        if (this.remainingSeconds <= 5 && this.currentPeriod.status === 'BETTING') {
          this.currentPeriod.status = 'LOCKED';
          if (this.allowAudio) {
            soundManager.playLockWarning();
          }
        }

        if (this.remainingSeconds <= 0) {
          this.settleRound();
          return;
        }

        this.notify();
      }
    }, 1000);
  }

  // Generate realistic simulated player bet
  private generateBotBet() {
    const botName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    const targets: BetTarget[] = ['GREEN', 'RED', 'VIOLET', 'BIG', 'SMALL', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const pickedTarget = targets[Math.floor(Math.random() * targets.length)];
    const chipValues = [100, 200, 500, 1000, 2000, 5000];
    const amount = chipValues[Math.floor(Math.random() * chipValues.length)];

    const targetType = typeof pickedTarget === 'number' 
      ? 'NUMBER' 
      : ['BIG', 'SMALL'].includes(pickedTarget as string) 
        ? 'SIZE' 
        : 'COLOR';

    const bet: UserBet = {
      id: 'BOT_BET_' + Math.random().toString(36).substring(2, 9),
      userId: 'BOT_' + botName,
      userName: botName,
      isBot: true,
      periodId: this.currentPeriod.periodId,
      target: pickedTarget,
      targetType,
      amount,
      multiplier: targetType === 'NUMBER' ? 9 : (pickedTarget === 'VIOLET' ? 4.5 : 2),
      payout: 0,
      status: 'PENDING',
      createdAt: Date.now(),
      jiliTransId: 'JL_BOT_' + Math.random().toString(36).substring(2, 8)
    };

    this.currentRoundBets.push(bet);
    this.currentPeriod.totalBetsAmount += amount;
  }

  // Place a real User Bet
  public async placeUserBet(target: BetTarget, amount: number): Promise<{ success: boolean; message: string }> {
    if (this.currentPeriod.status !== 'BETTING' || this.remainingSeconds <= 5) {
      return { success: false, message: 'Betting is locked for current round' };
    }

    if (this.user.balance < amount) {
      return { success: false, message: 'Insufficient wallet balance' };
    }

    if (amount <= 0) {
      return { success: false, message: 'Invalid bet amount' };
    }

    // Call Jili API Gateway Bet endpoint
    const jiliRes = await jiliApi.placeBet(this.user.id, amount, this.currentPeriod.periodId, target);
    
    // Deduct user balance
    this.user.balance = Math.round((this.user.balance - amount) * 100) / 100;
    this.user.totalWagered = Math.round((this.user.totalWagered + amount) * 100) / 100;
    this.saveState();

    soundManager.playChip();

    const targetType = typeof target === 'number' 
      ? 'NUMBER' 
      : ['BIG', 'SMALL'].includes(target as string) 
        ? 'SIZE' 
        : 'COLOR';

    const multiplier = targetType === 'NUMBER' ? 9 : (target === 'VIOLET' ? 4.5 : 2);

    const bet: UserBet = {
      id: 'BET_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      userId: this.user.id,
      userName: this.user.name,
      isBot: false,
      periodId: this.currentPeriod.periodId,
      target,
      targetType,
      amount,
      multiplier,
      payout: 0,
      status: 'PENDING',
      createdAt: Date.now(),
      jiliTransId: jiliRes.transId
    };

    this.currentRoundBets.push(bet);
    this.myBetHistory.unshift(bet);
    this.currentPeriod.totalBetsAmount += amount;
    this.notify();

    return { success: true, message: 'Bet accepted by Jili API!' };
  }

  // Determine winning number based on Win Go Admin Mode
  public calculateWinningNumber(): number {
    // 1. Manual Admin Override (Exact number OR Color/Size group)
    if (this.adminSettings.mode === 'MANUAL_OVERRIDE') {
      if (this.adminSettings.manualOverrideNumber !== null) {
        const forced = this.adminSettings.manualOverrideNumber;
        return Math.min(9, Math.max(0, forced));
      }
      const group = this.adminSettings.manualOverrideColor;
      if (group) {
        const poolMap: Record<string, number[]> = {
          GREEN: [1, 3, 7, 9],
          RED: [2, 4, 6, 8],
          VIOLET: [0, 5],
          BIG: [5, 6, 7, 8, 9],
          SMALL: [0, 1, 2, 3, 4],
        };
        const candidates = poolMap[group] || [0];
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
    }

    // 2. Player Win Chance % Mode (favor player bets X% of rounds, house profit otherwise)
    if (this.adminSettings.mode === 'WIN_CHANCE') {
      const realBets = this.currentRoundBets.filter(b => !b.isBot);
      const userChance = Math.min(100, Math.max(0, this.adminSettings.playerWinChancePercent)) / 100;
      if (realBets.length > 0) {
        const userShouldWin = Math.random() < userChance;
        const scored = Array.from({ length: 10 }, (_, num) => {
          const d = getNumberDetails(num);
          const payout = realBets.reduce(
            (sum, b) => sum + this.calculateBetPayoutForNumber(b, num, d.color, d.size),
            0
          );
          return { num, payout };
        });
        const winningNums = scored.filter(s => s.payout > 0);
        const losingNums = scored.filter(s => s.payout === 0);
        if (userShouldWin && winningNums.length > 0) {
          return winningNums[Math.floor(Math.random() * winningNums.length)].num;
        }
        if (!userShouldWin && losingNums.length > 0) {
          return losingNums[Math.floor(Math.random() * losingNums.length)].num;
        }
      }
    }

    // 3. Lowest Payout Mode (Maximum House Profit / Anti-Loss Engine)
    if (this.adminSettings.mode === 'LOWEST_PAYOUT') {
      let lowestPayout = Infinity;
      let bestNumber = 0;

      // Evaluate each number 0 to 9
      for (let testNum = 0; testNum <= 9; testNum++) {
        let testPayout = 0;
        const testDetails = getNumberDetails(testNum);

        for (const bet of this.currentRoundBets) {
          testPayout += this.calculateBetPayoutForNumber(bet, testNum, testDetails.color, testDetails.size);
        }

        if (testPayout < lowestPayout) {
          lowestPayout = testPayout;
          bestNumber = testNum;
        }
      }
      return bestNumber;
    }

    // 4. True Provably Fair RNG
    return Math.floor(Math.random() * 10);
  }

  // Calculate potential payout for any single bet against a tested number
  public calculateBetPayoutForNumber(bet: UserBet, num: number, color: ColorResult, size: 'BIG' | 'SMALL'): number {
    const amt = bet.amount;

    // Exact Number Bet
    if (typeof bet.target === 'number') {
      return bet.target === num ? amt * 9 : 0;
    }

    // Size Bet (Big / Small)
    if (bet.target === 'BIG') {
      return size === 'BIG' ? amt * 2 : 0;
    }
    if (bet.target === 'SMALL') {
      return size === 'SMALL' ? amt * 2 : 0;
    }

    // Color Bet
    if (bet.target === 'GREEN') {
      if (color === 'GREEN') return amt * 2;
      if (color === 'GREEN_VIOLET') return amt * 1.5; // Split payout on 5
      return 0;
    }

    if (bet.target === 'RED') {
      if (color === 'RED') return amt * 2;
      if (color === 'RED_VIOLET') return amt * 1.5; // Split payout on 0
      return 0;
    }

    if (bet.target === 'VIOLET') {
      if (color === 'GREEN_VIOLET' || color === 'RED_VIOLET' || color === 'VIOLET') {
        return amt * 4.5;
      }
      return 0;
    }

    return 0;
  }

  // Execute Settlement
  public async settleRound() {
    if (this.currentPeriod.status === 'SETTLING' || this.currentPeriod.status === 'COMPLETED') {
      return;
    }

    this.currentPeriod.status = 'SETTLING';
    if (this.allowAudio) {
      soundManager.playReveal();
    }

    const winNumber = this.calculateWinningNumber();
    const details = getNumberDetails(winNumber);

    this.currentPeriod.resultNumber = winNumber;
    this.currentPeriod.resultColor = details.color;
    this.currentPeriod.resultSize = details.size;

    let totalPayout = 0;
    let userWonTotal = 0;
    let userBetTotal = 0;

    // Settle all bets
    for (const bet of this.currentRoundBets) {
      const payout = Math.round(this.calculateBetPayoutForNumber(bet, winNumber, details.color, details.size) * 100) / 100;
      bet.payout = payout;
      bet.status = payout > 0 ? 'WON' : 'LOST';
      totalPayout += payout;

      if (!bet.isBot) {
        userBetTotal = Math.round((userBetTotal + bet.amount) * 100) / 100;
        if (payout > 0) {
          userWonTotal = Math.round((userWonTotal + payout) * 100) / 100;
          this.user.balance = Math.round((this.user.balance + payout) * 100) / 100;
          this.user.totalWon = Math.round((this.user.totalWon + payout) * 100) / 100;
        }
      }
    }

    this.currentPeriod.totalPayout = totalPayout;
    this.currentPeriod.status = 'COMPLETED';

    // Track real player stats for Win Go separately
    if (userBetTotal > 0) {
      this.gameStats.wingo.wagered = Math.round((this.gameStats.wingo.wagered + userBetTotal) * 100) / 100;
      this.gameStats.wingo.payout = Math.round((this.gameStats.wingo.payout + userWonTotal) * 100) / 100;
      this.gameStats.wingo.rounds += 1;
      if (userWonTotal > 0) this.gameStats.wingo.wins += 1;
      else this.gameStats.wingo.losses += 1;
    }

    // Call Jili Settle endpoint
    await jiliApi.settleRound(
      this.currentPeriod.periodId,
      winNumber,
      details.color,
      details.size,
      this.currentPeriod.totalBetsAmount,
      totalPayout
    );

    // Save history
    this.history.unshift({ ...this.currentPeriod });
    if (this.history.length > 50) this.history.pop();
    this.saveState();

    // Only play audio, show result overlay, and schedule next round while active
    if (!this.isEngineActive) {
      this.lastResultNotice = null;
      this.notify();
      return;
    }

    if (this.allowAudio && userWonTotal > 0) {
      soundManager.playWin();
    }

    this.lastResultNotice = {
      periodId: this.currentPeriod.periodId,
      number: winNumber,
      color: details.color,
      size: details.size,
      wonAmount: userWonTotal,
      betAmount: userBetTotal
    };

    this.notify();

    // After 4.5 seconds display of result, start next round
    if (this.settleTimeout) clearTimeout(this.settleTimeout);
    this.settleTimeout = setTimeout(() => {
      if (!this.isEngineActive) return;
      this.startNewPeriod();
    }, 4500);
  }

  // Force Instant Settlement from Admin Control Panel
  public forceInstantSettle() {
    if (this.currentPeriod.status === 'BETTING' || this.currentPeriod.status === 'LOCKED') {
      this.remainingSeconds = 0;
      this.settleRound();
    }
  }

  // Update Win Go Admin Settings
  public updateAdminSettings(settings: Partial<AdminSettings>) {
    this.adminSettings = { ...this.adminSettings, ...settings };
    this.saveState();
    this.notify();
  }

  // Switch active Win Go timer duration (30s / 60s / 180s / 300s)
  public setRoundDuration(durationSeconds: number) {
    const valid = Math.max(10, Math.min(600, Math.floor(durationSeconds)));
    if (this.adminSettings.roundDuration === valid && this.currentPeriod.durationSeconds === valid) {
      return;
    }
    this.adminSettings = { ...this.adminSettings, roundDuration: valid };
    this.saveState();
    if (this.settleTimeout) {
      clearTimeout(this.settleTimeout);
      this.settleTimeout = null;
    }
    this.lastResultNotice = null;
    this.startNewPeriod();
  }

  public setAudioEnabled(enabled: boolean) {
    this.allowAudio = this.isEngineActive && enabled;
    this.notify();
  }

  // Update Aviator Admin Settings
  public updateAviatorAdmin(patch: Partial<AviatorAdminConfig>) {
    this.aviatorAdmin = { ...this.aviatorAdmin, ...patch };
    this.saveState();
    this.notify();
  }

  // Update Chicken vs Zombies Admin Settings
  public updateChickenAdmin(patch: Partial<ChickenAdminConfig>) {
    this.chickenAdmin = {
      ...this.chickenAdmin,
      ...patch,
      difficultyWinChance: {
        ...this.chickenAdmin.difficultyWinChance,
        ...(patch.difficultyWinChance || {}),
      },
    };
    this.saveState();
    this.notify();
  }

  // Update Neon Keno Admin Settings
  public updateKenoAdmin(patch: Partial<KenoAdminConfig>) {
    this.kenoAdmin = { ...this.kenoAdmin, ...patch };
    this.saveState();
    this.notify();
  }

  // Update Space Dice 3D Admin Settings
  public updateSpaceDiceAdmin(patch: Partial<SpaceDiceAdminConfig>) {
    this.spaceDiceAdmin = { ...this.spaceDiceAdmin, ...patch };
    this.saveState();
    this.notify();
  }

  // Determine desired Space Dice spin outcome governed by Admin rules
  public resolveSpaceDiceIntent(): 'WIN' | 'BIG_WIN' | 'LOSE' {
    const cfg = this.spaceDiceAdmin;
    if (cfg.forcedOutcome !== 'AUTO') {
      const forced = cfg.forcedOutcome;
      if (cfg.consumeManualOnce) {
        this.spaceDiceAdmin = { ...this.spaceDiceAdmin, forcedOutcome: 'AUTO' };
        this.saveState();
        this.notify();
      }
      return forced;
    }
    if (cfg.mode === 'FORCE_WIN') {
      if (cfg.consumeManualOnce) {
        this.spaceDiceAdmin = { ...this.spaceDiceAdmin, mode: 'AUTO_MARGIN' };
        this.saveState();
        this.notify();
      }
      return Math.random() < 0.25 ? 'BIG_WIN' : 'WIN';
    }
    if (cfg.mode === 'FORCE_LOSE') {
      return 'LOSE';
    }
    const houseFactor = Math.max(0.45, Math.min(1.05, 1 - (cfg.houseProfitPercent || 0) / 100));
    const effectiveWinProb = Math.max(0.05, Math.min(0.92, (cfg.winChancePercent / 100) * houseFactor));
    if (Math.random() < effectiveWinProb) {
      return Math.random() < 0.16 ? 'BIG_WIN' : 'WIN';
    }
    return 'LOSE';
  }

  // Update Mini Roulette Wheel Admin Settings
  public updateWheelAdmin(patch: Partial<WheelAdminConfig>) {
    this.wheelAdmin = { ...this.wheelAdmin, ...patch };
    this.saveState();
    this.notify();
  }

  // Resolve next Mini Roulette winning pocket (0..12) governed by Admin rules
  public resolveWheelNumber(evalPayout: (num: number) => number, totalBet: number): number {
    const cfg = this.wheelAdmin;
    const allNums = Array.from({ length: 13 }, (_, i) => i);

    if (cfg.manualNumber !== null && cfg.manualNumber >= 0 && cfg.manualNumber <= 12) {
      const forced = Math.floor(cfg.manualNumber);
      if (cfg.consumeManualOnce) {
        this.wheelAdmin = { ...this.wheelAdmin, manualNumber: null };
        this.saveState();
        this.notify();
      }
      return forced;
    }

    const winningNums = allNums.filter(n => evalPayout(n) > 0);
    const losingNums = allNums.filter(n => evalPayout(n) <= 0);
    const pickRandom = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];

    if (cfg.mode === 'FORCE_WIN' && winningNums.length > 0) {
      if (cfg.consumeManualOnce) {
        this.wheelAdmin = { ...this.wheelAdmin, mode: 'AUTO_MARGIN' };
        this.saveState();
        this.notify();
      }
      return pickRandom(winningNums);
    }

    if (cfg.mode === 'FORCE_LOSE' && losingNums.length > 0) {
      return pickRandom(losingNums);
    }

    // Auto margin mode blends desired win chance % & house profit margin %
    if (totalBet > 0 && winningNums.length > 0 && losingNums.length > 0) {
      const houseFactor = Math.max(0.45, Math.min(1.05, 1 - (cfg.houseProfitPercent || 0) / 100));
      const targetWinProb = Math.max(0.05, Math.min(0.92, (cfg.winChancePercent / 100) * houseFactor));
      if (Math.random() < targetWinProb) {
        // Favor lower-payout winning numbers softly to protect house profit margin
        const sortedWins = [...winningNums].sort((a, b) => evalPayout(a) - evalPayout(b));
        const pool = sortedWins.length > 2 && Math.random() < 0.65 ? sortedWins.slice(0, Math.ceil(sortedWins.length / 2)) : sortedWins;
        return pickRandom(pool);
      }
      return pickRandom(losingNums);
    }

    return pickRandom(allNums);
  }

  // Resolve 10 mechanical draw balls (1..36) governed by Neon Keno Admin rules
  public resolveKenoDraw(
    selectedSpots: number[],
    paytable: number[],
    drawCount: number = 10
  ): number[] {
    const cfg = this.kenoAdmin;
    const allNumbers = Array.from({ length: 36 }, (_, i) => i + 1);
    const selectedSet = new Set(selectedSpots);
    const picks = selectedSpots.filter(n => n >= 1 && n <= 36);
    const nonPicks = allNumbers.filter(n => !selectedSet.has(n));

    const shuffle = <T,>(arr: T[]): T[] => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    if (picks.length === 0) {
      return shuffle(allNumbers).slice(0, drawCount);
    }

    const cap = Math.max(1, cfg.maxMultiplierCap || 150);
    const winningBuckets: number[] = [];
    const losingBuckets: number[] = [];
    for (let h = 0; h <= Math.min(picks.length, drawCount); h++) {
      const mult = paytable[h] ?? 0;
      if (mult > 0 && mult <= cap) winningBuckets.push(h);
      if (mult === 0) losingBuckets.push(h);
    }

    let targetHits: number | null = null;

    // 1. Explicit manual hit override
    if (cfg.manualHitCount !== null) {
      targetHits = Math.max(0, Math.min(picks.length, drawCount, Math.round(cfg.manualHitCount)));
      if (cfg.consumeManualOnce) {
        this.kenoAdmin = { ...this.kenoAdmin, manualHitCount: null };
        this.saveState();
        this.notify();
      }
    } else if (cfg.mode === 'FORCE_WIN' && winningBuckets.length > 0) {
      targetHits = winningBuckets[Math.min(winningBuckets.length - 1, Math.floor(Math.random() * Math.min(3, winningBuckets.length)))];
      if (cfg.consumeManualOnce) {
        this.kenoAdmin = { ...this.kenoAdmin, mode: 'AUTO_MARGIN' };
        this.saveState();
        this.notify();
      }
    } else if (cfg.mode === 'FORCE_LOSE' && losingBuckets.length > 0) {
      targetHits = losingBuckets[Math.floor(Math.random() * losingBuckets.length)];
    } else {
      // AUTO_MARGIN: blend winChancePercent and houseProfitPercent
      const houseFactor = Math.max(0.45, Math.min(1.05, 1 - (cfg.houseProfitPercent || 0) / 100));
      const effectiveWinProb = Math.max(0.05, Math.min(0.92, (cfg.winChancePercent / 100) * houseFactor));
      const wantWin = Math.random() < effectiveWinProb;
      if (wantWin && winningBuckets.length > 0) {
        // Weight heavily toward smaller/realistic multipliers for sustainable house margin
        const weights = winningBuckets.map(h => {
          const m = paytable[h] || 1;
          return 1 / Math.pow(Math.max(0.5, m), 1.28);
        });
        const totalW = weights.reduce((a, b) => a + b, 0);
        let roll = Math.random() * totalW;
        targetHits = winningBuckets[0];
        for (let i = 0; i < winningBuckets.length; i++) {
          roll -= weights[i];
          if (roll <= 0) {
            targetHits = winningBuckets[i];
            break;
          }
        }
      } else if (losingBuckets.length > 0) {
        targetHits = losingBuckets[Math.floor(Math.random() * losingBuckets.length)];
      }
    }

    if (targetHits === null) {
      return shuffle(allNumbers).slice(0, drawCount);
    }

    const hitBalls = shuffle(picks).slice(0, targetHits);
    const missCount = Math.max(0, drawCount - hitBalls.length);
    const missBalls = shuffle(nonPicks).slice(0, missCount);
    return shuffle([...hitBalls, ...missBalls]);
  }

  // Resolve next Aviator crash multiplier using Admin rules
  public getNextAviatorCrashPoint(): number {
    const cfg = this.aviatorAdmin;
    const cap = Math.max(1.2, Math.min(100, cfg.maxCrashMultiplier || 50));

    // 1. Exact manual crash multiplier override
    if ((cfg.mode === 'MANUAL_CRASH' || cfg.forcedNextCrash !== null) && cfg.forcedNextCrash !== null) {
      const forced = Math.min(cap, Math.max(1.0, Math.round(cfg.forcedNextCrash * 100) / 100));
      if (cfg.consumeForcedOnce) {
        this.aviatorAdmin = {
          ...this.aviatorAdmin,
          forcedNextCrash: null,
          mode: cfg.mode === 'MANUAL_CRASH' ? 'AUTO_MARGIN' : cfg.mode,
        };
        this.saveState();
        this.notify();
      }
      return forced;
    }

    // 2. Low-win house aggressive mode
    if (cfg.mode === 'LOW_WIN') {
      const r = Math.random();
      if (r < 0.35) return Math.round((1.0 + Math.random() * 0.14) * 100) / 100;
      const raw = 0.68 / (1 - r * 0.92);
      return Math.min(Math.min(cap, 4.2), Math.max(1.02, Math.round(raw * 100) / 100));
    }

    // 3. High-win generous promo mode
    if (cfg.mode === 'HIGH_WIN') {
      const r = Math.random();
      const raw = 1.65 / (1 - r * 0.94);
      return Math.min(cap, Math.max(1.45, Math.round(raw * 100) / 100));
    }

    // 4. Auto Margin (controlled by House Edge % & Instant Crash %)
    const r = Math.random();
    const instantProb = Math.min(0.65, Math.max(0, cfg.instantCrashChancePercent / 100));
    if (r < instantProb) {
      return Math.round((1.0 + Math.random() * 0.08) * 100) / 100;
    }
    const rtp = Math.max(0.55, Math.min(0.99, (100 - cfg.houseEdgePercent) / 100));
    const adjusted = (r - instantProb) / Math.max(0.01, 1 - instantProb);
    const raw = rtp / Math.max(0.005, 1 - adjusted);
    return Math.min(cap, Math.max(1.04, Math.round(raw * 100) / 100));
  }

  // Resolve next Chicken vs Zombies step outcome using Admin rules
  public resolveChickenStep(difficulty: ChickenDifficultyKey, targetStep: number): boolean {
    const cfg = this.chickenAdmin;

    // 1. One-tap manual next jump override
    if (cfg.manualNextStep !== 'AUTO') {
      const win = cfg.manualNextStep === 'WIN';
      if (cfg.consumeManualOnce) {
        this.chickenAdmin = { ...this.chickenAdmin, manualNextStep: 'AUTO' };
        this.saveState();
        this.notify();
      }
      return win;
    }

    // 2. Global mode override
    if (cfg.mode === 'FORCE_WIN') return true;
    if (cfg.mode === 'FORCE_CATCH') return false;

    // 3. Max safe steps house cap
    if (cfg.maxSafeSteps > 0 && targetStep > cfg.maxSafeSteps) {
      return false;
    }

    // 4. Winning chance % adjusted by House Profit %
    const basePct = cfg.useGlobalWinChance
      ? cfg.globalWinChancePercent
      : (cfg.difficultyWinChance[difficulty] ?? 78);
    const houseFactor = Math.max(0.45, Math.min(1.05, 1 - (cfg.houseProfitPercent || 0) / 100));
    const effectiveProb = Math.min(0.98, Math.max(0.05, (basePct / 100) * houseFactor));
    return Math.random() < effectiveProb;
  }

  // Admin user balance adjustment
  public adjustUserBalance(amount: number) {
    this.user.balance = Math.max(0, Math.round((this.user.balance + amount) * 100) / 100);
    this.saveState();
    this.notify();
  }

  // Track per-game wager/win/loss cleanly alongside global user account stats
  public recordGameWager(game: GameKey, amount: number) {
    this.user.totalWagered = Math.round((this.user.totalWagered + amount) * 100) / 100;
    this.gameStats[game].wagered = Math.round((this.gameStats[game].wagered + amount) * 100) / 100;
    this.gameStats[game].rounds += 1;
    this.saveState();
    this.notify();
  }

  public recordGameWin(game: GameKey, amount: number) {
    this.user.totalWon = Math.round((this.user.totalWon + amount) * 100) / 100;
    this.gameStats[game].payout = Math.round((this.gameStats[game].payout + amount) * 100) / 100;
    this.gameStats[game].wins += 1;
    this.saveState();
    this.notify();
  }

  public recordGameLoss(game: GameKey) {
    this.gameStats[game].losses += 1;
    this.saveState();
    this.notify();
  }

  public resetGameStats(game?: GameKey) {
    const empty = { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 };
    if (game) {
      this.gameStats[game] = { ...empty };
    } else {
      this.gameStats = {
        wingo: { ...empty },
        aviator: { ...empty },
        chicken: { ...empty },
        keno: { ...empty },
        spacedice: { ...empty },
        wheel: { ...empty },
      };
    }
    this.saveState();
    this.notify();
  }

  // Backwards-compatible external helpers
  public recordExternalWager(amount: number) {
    this.user.totalWagered = Math.round((this.user.totalWagered + amount) * 100) / 100;
    this.saveState();
  }

  public recordExternalWin(amount: number) {
    this.user.totalWon = Math.round((this.user.totalWon + amount) * 100) / 100;
    this.saveState();
  }
}

export const gameEngine = new GameEngine();
