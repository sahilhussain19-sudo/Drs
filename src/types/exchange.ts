export type HierarchyRole = 'OWNER' | 'SUPER' | 'MASTER' | 'AGENT' | 'USER';

export type AccountStatus = 'ACTIVE' | 'BET_LOCKED' | 'SUSPENDED';

export interface HierarchyAccount {
  id: string;
  username: string;
  displayName: string;
  password: string;
  transactionPin: string;
  role: HierarchyRole;
  parentId: string | null;
  status: AccountStatus;
  creditReference: number; // Points allocated by parent
  balance: number; // Free available points (not locked)
  exposure: number; // Points locked in open cricket bets
  exposureLimit: number; // Max total locked exposure (0 = unlimited)
  maxBetLimit: number; // Max stake allowed per single bet (0 = unlimited)
  settledPL: number; // Cumulative profit/loss from settled bets & downline share
  commissionEarned: number; // Cumulative commission earned
  partnershipPercent: number; // 0-100 share percentage
  commissionPercent: number; // 0-10 turnover commission percentage
  createdAt: number;
}

export type LedgerEntryType =
  | 'CREDIT_IN'
  | 'CREDIT_OUT'
  | 'WITHDRAW_IN'
  | 'WITHDRAW_OUT'
  | 'BET_LOCK'
  | 'BET_RELEASE'
  | 'BET_WIN'
  | 'BET_LOSS'
  | 'COMMISSION'
  | 'SHARE_PL';

export interface LedgerEntry {
  id: string;
  accountId: string;
  accountUsername: string;
  counterpartyUsername?: string;
  type: LedgerEntryType;
  amount: number; // Positive for credit, negative for debit
  balanceAfter: number;
  note: string;
  matchId?: string;
  createdAt: number;
}

export interface RunnerOdds {
  id: string;
  name: string;
  shortName: string;
  back: number;
  lay: number;
  backSize: number;
  laySize: number;
}

export interface FancyMarket {
  id: string;
  title: string; // e.g. "6 Over Runs (IND)"
  noLine: number;
  yesLine: number;
  noRate: number; // e.g. 100
  yesRate: number; // e.g. 100
  status: 'OPEN' | 'SUSPENDED' | 'SETTLED';
  resultRuns?: number;
}

export interface CricketMatch {
  id: string;
  title: string;
  league: string;
  status: 'LIVE' | 'SUSPENDED' | 'SETTLED';
  scoreLine: string; // e.g. "IND 142/3 (15.2)"
  overs: number;
  runs: number;
  wickets: number;
  battingTeam: string;
  lastBall: string;
  maxBetLimit: number; // Per-match max stake limit (0 = unlimited)
  runners: [RunnerOdds, RunnerOdds];
  fancyMarkets: FancyMarket[];
  winnerRunnerId?: string;
  ballRunningUntil?: number;
}

export type ExchangeMarketType = 'MATCH_ODDS' | 'FANCY';
export type BetSide = 'BACK' | 'LAY' | 'YES' | 'NO';

export interface ExchangeBet {
  id: string;
  userId: string;
  username: string;
  matchId: string;
  matchTitle: string;
  marketType: ExchangeMarketType;
  runnerId?: string; // For MATCH_ODDS
  fancyId?: string; // For FANCY
  selectionName: string;
  side: BetSide;
  odds: number; // Decimal odds for MATCH_ODDS, line runs for FANCY
  stake: number;
  potentialProfit: number;
  liability: number; // Max loss risked (locked in exposure)
  status: 'OPEN' | 'WON' | 'LOST' | 'VOID';
  settledPL: number;
  createdAt: number;
  settledAt?: number;
}

export interface ExchangeConfig {
  betDelaySeconds: number; // 0-10s anti-cheat delay
  oddsFeedMode: 'SIMULATED' | 'CUSTOM_API';
  customApiEndpoint: string;
  autoSuspendOnWicket: boolean;
  defaultAgentShare: number;
  defaultCommission: number;
}

export interface MatchBookSummary {
  runnerId: string;
  runnerName: string;
  netPosition: number; // Profit/Loss for viewer if this runner wins
}

export interface LenaDenaRow {
  accountId: string;
  username: string;
  displayName: string;
  role: HierarchyRole;
  creditReference: number;
  balance: number;
  exposure: number;
  settledPL: number;
  commissionEarned: number;
  partnershipPercent: number;
  commissionPercent: number;
  netUpDown: number; // Positive = downline owes upline (profit for upline), Negative = upline owes downline
}
