export type BetTargetType = 'COLOR' | 'NUMBER' | 'SIZE';

export type BetTarget = 
  | 'GREEN' 
  | 'VIOLET' 
  | 'RED' 
  | 'BIG' 
  | 'SMALL' 
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type ColorResult = 'GREEN' | 'VIOLET' | 'RED' | 'GREEN_VIOLET' | 'RED_VIOLET';

export interface GamePeriod {
  periodId: string;
  startTime: number;
  endTime: number;
  durationSeconds: number;
  status: 'BETTING' | 'LOCKED' | 'SETTLING' | 'COMPLETED';
  resultNumber?: number;
  resultColor?: ColorResult;
  resultSize?: 'BIG' | 'SMALL';
  hash: string;
  seed: string;
  totalBetsAmount: number;
  totalPayout: number;
}

export interface UserBet {
  id: string;
  userId: string;
  userName: string;
  isBot?: boolean;
  periodId: string;
  target: BetTarget;
  targetType: BetTargetType;
  amount: number;
  multiplier: number;
  payout: number;
  status: 'PENDING' | 'WON' | 'LOST';
  createdAt: number;
  jiliTransId: string;
}

export type GameKey = 'wingo' | 'aviator' | 'chicken' | 'keno' | 'spacedice' | 'wheel';

export type AdminResultMode = 'FAIR_RNG' | 'LOWEST_PAYOUT' | 'MANUAL_OVERRIDE' | 'WIN_CHANCE';

export type WinGoForceGroup = 'GREEN' | 'RED' | 'VIOLET' | 'BIG' | 'SMALL' | null;

export interface AdminSettings {
  enabled: boolean;
  mode: AdminResultMode;
  manualOverrideNumber: number | null;
  manualOverrideColor: WinGoForceGroup;
  playerWinChancePercent: number; // 0-100 used in WIN_CHANCE mode
  botBetting: boolean;
  botVolume: 'LOW' | 'MEDIUM' | 'HIGH';
  roundDuration: number; // 30, 60, etc.
  houseMarginPercent: number; // e.g. 5%
  isPaused: boolean;
}

export type AviatorAdminMode = 'AUTO_MARGIN' | 'HIGH_WIN' | 'LOW_WIN' | 'MANUAL_CRASH';

export interface AviatorAdminConfig {
  enabled: boolean;
  mode: AviatorAdminMode;
  houseEdgePercent: number; // 1-45%
  instantCrashChancePercent: number; // 0-60%
  maxCrashMultiplier: number; // 1.2-100x
  forcedNextCrash: number | null;
  consumeForcedOnce: boolean;
  autoCrashProfitGuard: number; // 0 = off; otherwise max single payout in ₹
}

export type ChickenDifficultyKey = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export type ChickenAdminMode = 'AUTO_MARGIN' | 'FORCE_WIN' | 'FORCE_CATCH';
export type ChickenManualNext = 'AUTO' | 'WIN' | 'CATCH';

export interface ChickenAdminConfig {
  enabled: boolean;
  mode: ChickenAdminMode;
  houseProfitPercent: number; // 0-50%
  useGlobalWinChance: boolean;
  globalWinChancePercent: number; // 5-98%
  difficultyWinChance: Record<ChickenDifficultyKey, number>; // per-difficulty base win %
  maxSafeSteps: number; // 0 = unlimited
  manualNextStep: ChickenManualNext;
  consumeManualOnce: boolean;
}

export type KenoAdminMode = 'AUTO_MARGIN' | 'FORCE_WIN' | 'FORCE_LOSE';

export interface KenoAdminConfig {
  enabled: boolean;
  mode: KenoAdminMode;
  houseProfitPercent: number; // 0-50%
  winChancePercent: number; // 5-95%
  maxMultiplierCap: number; // 5-150x
  drawSpeedMs: number; // 120-500ms per ball
  manualHitCount: number | null; // null = auto, or exact hit count for next draw
  consumeManualOnce: boolean;
}

export type SpaceDiceAdminMode = 'AUTO_MARGIN' | 'FORCE_WIN' | 'FORCE_LOSE';

export interface SpaceDiceAdminConfig {
  enabled: boolean;
  mode: SpaceDiceAdminMode;
  houseProfitPercent: number; // 0-50%
  winChancePercent: number; // 5-95%
  maxMultiplierCap: number; // 2-50x
  forcedOutcome: 'AUTO' | 'WIN' | 'BIG_WIN' | 'LOSE';
  consumeManualOnce: boolean;
  rollDurationMs: number; // 900-2200ms
}

export type WheelAdminMode = 'AUTO_MARGIN' | 'FORCE_WIN' | 'FORCE_LOSE';

export interface WheelAdminConfig {
  enabled: boolean;
  mode: WheelAdminMode;
  houseProfitPercent: number; // 0-50%
  winChancePercent: number; // 5-95%
  manualNumber: number | null; // 0-12 forced pocket for next spin
  consumeManualOnce: boolean;
  spinDurationMs: number; // 2600-5200ms
}

export interface GameStats {
  wagered: number;
  payout: number;
  rounds: number;
  wins: number;
  losses: number;
}

export type AllGameStats = Record<GameKey, GameStats>;

export interface JiliApiLog {
  id: string;
  timestamp: string;
  endpoint: string;
  method: 'POST' | 'GET';
  requestPayload: any;
  responsePayload: any;
  status: number;
  executionMs: number;
}

export interface JiliApiConfig {
  agentId: string;
  agentKey: string;
  merchantCode: string;
  currency: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  webhookUrl: string;
}

export interface UserAccount {
  id: string;
  name: string;
  role: 'PLAYER' | 'ADMIN';
  balance: number;
  vipLevel: number;
  totalWagered: number;
  totalWon: number;
  avatarSeed: string;
}
