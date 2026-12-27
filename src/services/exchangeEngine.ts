import {
  AccountStatus,
  BetSide,
  CricketMatch,
  ExchangeBet,
  ExchangeConfig,
  ExchangeMarketType,
  HierarchyAccount,
  HierarchyRole,
  LedgerEntry,
  LedgerEntryType,
  LenaDenaRow,
  MatchBookSummary,
} from '../types/exchange';

const STORAGE_KEY = 'ggb_exchange_state_v1';

export const ROLE_ORDER: HierarchyRole[] = ['OWNER', 'SUPER', 'MASTER', 'AGENT', 'USER'];

export function getCreatableRoles(role: HierarchyRole): HierarchyRole[] {
  const idx = ROLE_ORDER.indexOf(role);
  if (idx < 0 || idx >= ROLE_ORDER.length - 1) return [];
  return ROLE_ORDER.slice(idx + 1);
}

export function getChildRole(role: HierarchyRole): HierarchyRole | null {
  const roles = getCreatableRoles(role);
  return roles.length > 0 ? roles[0] : null;
}

export function getRoleLabel(role: HierarchyRole): string {
  switch (role) {
    case 'OWNER':
      return 'Owner Admin';
    case 'SUPER':
      return 'SMDL (Super)';
    case 'MASTER':
      return 'MDL (Master)';
    case 'AGENT':
      return 'DL (Agent)';
    default:
      return 'User / Client';
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampOdds(n: number): number {
  return Math.max(1.04, Math.min(18.0, round2(n)));
}

function defaultExposureLimitForRole(role: HierarchyRole): number {
  switch (role) {
    case 'OWNER':
      return 0;
    case 'SUPER':
      return 250000;
    case 'MASTER':
      return 100000;
    case 'AGENT':
      return 50000;
    default:
      return 25000;
  }
}

function defaultMaxBetForRole(role: HierarchyRole): number {
  switch (role) {
    case 'OWNER':
      return 500000;
    case 'SUPER':
      return 100000;
    case 'MASTER':
      return 50000;
    case 'AGENT':
      return 25000;
    default:
      return 10000;
  }
}

function buildSeedAccounts(): HierarchyAccount[] {
  const now = Date.now();
  return [
    {
      id: 'acc_owner',
      username: 'owner',
      displayName: 'GGB Owner',
      password: 'admin123',
      transactionPin: '1234',
      role: 'OWNER',
      parentId: null,
      status: 'ACTIVE',
      creditReference: 1000000,
      balance: 720000,
      exposure: 0,
      exposureLimit: 0,
      maxBetLimit: 500000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 100,
      commissionPercent: 0,
      createdAt: now - 86400000 * 14,
    },
    {
      id: 'acc_super1',
      username: 'super1',
      displayName: 'North Super',
      password: 'super123',
      transactionPin: '1234',
      role: 'SUPER',
      parentId: 'acc_owner',
      status: 'ACTIVE',
      creditReference: 250000,
      balance: 150000,
      exposure: 0,
      exposureLimit: 250000,
      maxBetLimit: 100000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 80,
      commissionPercent: 1.0,
      createdAt: now - 86400000 * 10,
    },
    {
      id: 'acc_master1',
      username: 'master1',
      displayName: 'Delhi Master',
      password: 'master123',
      transactionPin: '1234',
      role: 'MASTER',
      parentId: 'acc_super1',
      status: 'ACTIVE',
      creditReference: 100000,
      balance: 60000,
      exposure: 0,
      exposureLimit: 100000,
      maxBetLimit: 50000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 50,
      commissionPercent: 1.5,
      createdAt: now - 86400000 * 7,
    },
    {
      id: 'acc_agent1',
      username: 'agent1',
      displayName: 'Rahul Agent',
      password: 'agent123',
      transactionPin: '1234',
      role: 'AGENT',
      parentId: 'acc_master1',
      status: 'ACTIVE',
      creditReference: 40000,
      balance: 25000,
      exposure: 0,
      exposureLimit: 50000,
      maxBetLimit: 25000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 20,
      commissionPercent: 2.0,
      createdAt: now - 86400000 * 4,
    },
    {
      id: 'acc_user1',
      username: 'player1',
      displayName: 'Aman Verma',
      password: 'user123',
      transactionPin: '1234',
      role: 'USER',
      parentId: 'acc_agent1',
      status: 'ACTIVE',
      creditReference: 10000,
      balance: 10000,
      exposure: 0,
      exposureLimit: 25000,
      maxBetLimit: 10000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 0,
      commissionPercent: 0,
      createdAt: now - 86400000 * 2,
    },
    {
      id: 'acc_user2',
      username: 'player2',
      displayName: 'Vikash Sharma',
      password: 'user123',
      transactionPin: '1234',
      role: 'USER',
      parentId: 'acc_agent1',
      status: 'ACTIVE',
      creditReference: 5000,
      balance: 5000,
      exposure: 0,
      exposureLimit: 15000,
      maxBetLimit: 5000,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: 0,
      commissionPercent: 0,
      createdAt: now - 86400000,
    },
  ];
}

function buildSeedMatches(): CricketMatch[] {
  return [
    {
      id: 'm_ind_aus',
      title: 'India vs Australia',
      league: 'T20 International • Live',
      status: 'LIVE',
      scoreLine: 'IND 138/3 (14.4)',
      overs: 14.4,
      runs: 138,
      wickets: 3,
      battingTeam: 'IND',
      lastBall: '4',
      maxBetLimit: 50000,
      runners: [
        { id: 'ind', name: 'India', shortName: 'IND', back: 1.62, lay: 1.64, backSize: 45200, laySize: 38400 },
        { id: 'aus', name: 'Australia', shortName: 'AUS', back: 2.54, lay: 2.58, backSize: 29100, laySize: 31800 },
      ],
      fancyMarkets: [
        { id: 'f_ind_15', title: '15 Over Runs (IND)', noLine: 142, yesLine: 143, noRate: 100, yesRate: 100, status: 'OPEN' },
        { id: 'f_ind_20', title: '20 Over Runs (IND)', noLine: 186, yesLine: 188, noRate: 100, yesRate: 100, status: 'OPEN' },
      ],
    },
    {
      id: 'm_csk_mi',
      title: 'CSK vs MI',
      league: 'Premier T20 League • Live',
      status: 'LIVE',
      scoreLine: 'MI 94/2 (10.2)',
      overs: 10.2,
      runs: 94,
      wickets: 2,
      battingTeam: 'MI',
      lastBall: '1',
      maxBetLimit: 50000,
      runners: [
        { id: 'csk', name: 'Chennai Super', shortName: 'CSK', back: 2.08, lay: 2.12, backSize: 52000, laySize: 44800 },
        { id: 'mi', name: 'Mumbai Indians', shortName: 'MI', back: 1.88, lay: 1.91, backSize: 61500, laySize: 49900 },
      ],
      fancyMarkets: [
        { id: 'f_mi_15', title: '15 Over Runs (MI)', noLine: 136, yesLine: 138, noRate: 100, yesRate: 100, status: 'OPEN' },
        { id: 'f_mi_20', title: '20 Over Runs (MI)', noLine: 182, yesLine: 184, noRate: 100, yesRate: 100, status: 'OPEN' },
      ],
    },
    {
      id: 'm_eng_sa',
      title: 'England vs South Africa',
      league: 'ODI Series • Live',
      status: 'LIVE',
      scoreLine: 'ENG 212/4 (36.1)',
      overs: 36.1,
      runs: 212,
      wickets: 4,
      battingTeam: 'ENG',
      lastBall: '6',
      maxBetLimit: 50000,
      runners: [
        { id: 'eng', name: 'England', shortName: 'ENG', back: 1.75, lay: 1.78, backSize: 33400, laySize: 28900 },
        { id: 'sa', name: 'South Africa', shortName: 'SA', back: 2.26, lay: 2.30, backSize: 24700, laySize: 26300 },
      ],
      fancyMarkets: [
        { id: 'f_eng_40', title: '40 Over Runs (ENG)', noLine: 238, yesLine: 240, noRate: 100, yesRate: 100, status: 'OPEN' },
      ],
    },
  ];
}

function buildSeedLedger(): LedgerEntry[] {
  const now = Date.now();
  return [
    {
      id: 'led_seed_1',
      accountId: 'acc_super1',
      accountUsername: 'super1',
      counterpartyUsername: 'owner',
      type: 'CREDIT_IN',
      amount: 250000,
      balanceAfter: 250000,
      note: 'Opening Credit Limit from Owner',
      createdAt: now - 86400000 * 10,
    },
    {
      id: 'led_seed_2',
      accountId: 'acc_master1',
      accountUsername: 'master1',
      counterpartyUsername: 'super1',
      type: 'CREDIT_IN',
      amount: 100000,
      balanceAfter: 100000,
      note: 'Opening Credit Limit from Super',
      createdAt: now - 86400000 * 7,
    },
    {
      id: 'led_seed_3',
      accountId: 'acc_agent1',
      accountUsername: 'agent1',
      counterpartyUsername: 'master1',
      type: 'CREDIT_IN',
      amount: 40000,
      balanceAfter: 40000,
      note: 'Opening Credit Limit from Master',
      createdAt: now - 86400000 * 4,
    },
    {
      id: 'led_seed_4',
      accountId: 'acc_user1',
      accountUsername: 'player1',
      counterpartyUsername: 'agent1',
      type: 'CREDIT_IN',
      amount: 10000,
      balanceAfter: 10000,
      note: 'Client Points Deposit from Agent',
      createdAt: now - 86400000 * 2,
    },
  ];
}

interface PersistedExchangeState {
  activeAccountId: string;
  accounts: HierarchyAccount[];
  ledger: LedgerEntry[];
  matches: CricketMatch[];
  bets: ExchangeBet[];
  config: ExchangeConfig;
}

class CricketExchangeEngine {
  public activeAccountId = 'acc_owner';
  public accounts: HierarchyAccount[] = [];
  public ledger: LedgerEntry[] = [];
  public matches: CricketMatch[] = [];
  public bets: ExchangeBet[] = [];
  public config: ExchangeConfig = {
    betDelaySeconds: 3,
    oddsFeedMode: 'SIMULATED',
    customApiEndpoint: '',
    autoSuspendOnWicket: true,
    defaultAgentShare: 20,
    defaultCommission: 1.5,
  };

  private listeners = new Set<() => void>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private refCount = 0;

  constructor() {
    this.loadState();
  }

  private loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedExchangeState>;
        if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
          this.accounts = parsed.accounts.map((a) => ({
            ...a,
            password: typeof a.password === 'string' && a.password.length > 0 ? a.password : 'pass123',
            transactionPin:
              typeof a.transactionPin === 'string' && a.transactionPin.length > 0 ? a.transactionPin : '1234',
            exposureLimit:
              typeof a.exposureLimit === 'number' && Number.isFinite(a.exposureLimit)
                ? a.exposureLimit
                : defaultExposureLimitForRole(a.role),
            maxBetLimit:
              typeof a.maxBetLimit === 'number' && Number.isFinite(a.maxBetLimit)
                ? a.maxBetLimit
                : defaultMaxBetForRole(a.role),
          }));
          this.ledger = Array.isArray(parsed.ledger) ? parsed.ledger : [];
          this.matches =
            Array.isArray(parsed.matches) && parsed.matches.length > 0
              ? parsed.matches.map((m) => ({
                  ...m,
                  maxBetLimit:
                    typeof m.maxBetLimit === 'number' && Number.isFinite(m.maxBetLimit)
                      ? m.maxBetLimit
                      : 50000,
                }))
              : buildSeedMatches();
          this.bets = Array.isArray(parsed.bets) ? parsed.bets : [];
          this.activeAccountId =
            parsed.activeAccountId && this.accounts.some((a) => a.id === parsed.activeAccountId)
              ? parsed.activeAccountId
              : this.accounts[0].id;
          if (parsed.config) {
            this.config = { ...this.config, ...parsed.config };
          }
          return;
        }
      }
    } catch {
      // Fallback cleanly to seed data
    }
    this.seedDefaults();
  }

  private seedDefaults() {
    this.accounts = buildSeedAccounts();
    this.matches = buildSeedMatches();
    this.ledger = buildSeedLedger();
    this.bets = [];
    this.activeAccountId = 'acc_owner';
    this.saveState();
  }

  public resetDemoData() {
    this.seedDefaults();
    this.notify();
  }

  private saveState() {
    try {
      const payload: PersistedExchangeState = {
        activeAccountId: this.activeAccountId,
        accounts: this.accounts,
        ledger: this.ledger.slice(0, 200),
        matches: this.matches,
        bets: this.bets.slice(0, 200),
        config: this.config,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Storage quota fallback
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  // Start simulated live odds feed only while a Cricket screen is mounted
  public retainFeed(): () => void {
    this.refCount += 1;
    if (!this.tickTimer) {
      this.tickTimer = setInterval(() => this.tickSimulatedOdds(), 2400);
    }
    return () => {
      this.refCount = Math.max(0, this.refCount - 1);
      if (this.refCount === 0 && this.tickTimer) {
        clearInterval(this.tickTimer);
        this.tickTimer = null;
      }
    };
  }

  private tickSimulatedOdds() {
    const now = Date.now();
    let changed = false;

    this.matches = this.matches.map((m) => {
      if (m.status !== 'LIVE') return m;
      changed = true;

      // Clear expired brief ball-running locks
      const isBallPaused = Boolean(m.ballRunningUntil && m.ballRunningUntil > now);
      if (isBallPaused) return m;

      // Small realistic odds drift keeping back < lay and inverted probability roughly balanced
      const shift = (Math.random() - 0.5) * 0.06;
      const r0Back = clampOdds(m.runners[0].back + shift);
      const r0Lay = clampOdds(r0Back + 0.02 + Math.floor(Math.random() * 2) * 0.01);
      const implied0 = 1 / r0Back;
      const implied1 = Math.max(0.08, Math.min(0.92, 1.03 - implied0));
      const r1Back = clampOdds(1 / implied1);
      const r1Lay = clampOdds(r1Back + 0.02 + Math.floor(Math.random() * 2) * 0.01);

      // Occasional score progression
      let runs = m.runs;
      let wickets = m.wickets;
      let overs = m.overs;
      let lastBall = m.lastBall;
      let ballRunningUntil = m.ballRunningUntil;

      if (Math.random() < 0.35 && wickets < 10) {
        const ballOutcomes = ['0', '1', '1', '2', '4', '0', '6', '1', 'W'];
        lastBall = ballOutcomes[Math.floor(Math.random() * ballOutcomes.length)];
        const completedOvers = Math.floor(overs);
        const balls = Math.round((overs - completedOvers) * 10);
        if (balls >= 5) {
          overs = completedOvers + 1;
        } else {
          overs = round2(completedOvers + (balls + 1) / 10);
        }
        if (lastBall === 'W') {
          wickets = Math.min(10, wickets + 1);
          if (this.config.autoSuspendOnWicket) {
            ballRunningUntil = now + 4500;
          }
        } else {
          runs += parseInt(lastBall, 10) || 0;
        }
      }

      const overStr = overs.toFixed(1).replace(/\.0$/, '');
      const scoreLine = `${m.battingTeam} ${runs}/${wickets} (${overStr})`;

      const fancyMarkets = m.fancyMarkets.map((f) => {
        if (f.status !== 'OPEN') return f;
        const delta = Math.random() < 0.25 ? (Math.random() < 0.5 ? -1 : 1) : 0;
        const nextNo = Math.max(runs + 2, f.noLine + delta);
        return {
          ...f,
          noLine: nextNo,
          yesLine: nextNo + (f.yesLine - f.noLine || 1),
        };
      });

      return {
        ...m,
        runs,
        wickets,
        overs,
        lastBall,
        scoreLine,
        ballRunningUntil,
        runners: [
          {
            ...m.runners[0],
            back: r0Back,
            lay: r0Lay,
            backSize: Math.max(5000, Math.round(m.runners[0].backSize + (Math.random() - 0.5) * 3200)),
            laySize: Math.max(5000, Math.round(m.runners[0].laySize + (Math.random() - 0.5) * 2800)),
          },
          {
            ...m.runners[1],
            back: r1Back,
            lay: r1Lay,
            backSize: Math.max(5000, Math.round(m.runners[1].backSize + (Math.random() - 0.5) * 3000)),
            laySize: Math.max(5000, Math.round(m.runners[1].laySize + (Math.random() - 0.5) * 2600)),
          },
        ],
        fancyMarkets,
      };
    });

    if (changed) {
      this.saveState();
      this.notify();
    }
  }

  public getAccount(id: string): HierarchyAccount | undefined {
    return this.accounts.find((a) => a.id === id);
  }

  public getActiveAccount(): HierarchyAccount {
    return this.getAccount(this.activeAccountId) || this.accounts[0];
  }

  public switchActiveAccount(accountId: string) {
    if (!this.accounts.some((a) => a.id === accountId)) return;
    this.activeAccountId = accountId;
    this.saveState();
    this.notify();
  }

  // Returns direct children or all descendants
  public getDirectChildren(parentId: string): HierarchyAccount[] {
    return this.accounts.filter((a) => a.parentId === parentId);
  }

  public isDescendant(ancestorId: string, candidateId: string): boolean {
    let curr = this.getAccount(candidateId);
    let safety = 0;
    while (curr && curr.parentId && safety < 10) {
      if (curr.parentId === ancestorId) return true;
      curr = this.getAccount(curr.parentId);
      safety += 1;
    }
    return false;
  }

  public getDownlineUsers(accountId: string): HierarchyAccount[] {
    const self = this.getAccount(accountId);
    if (!self) return [];
    if (self.role === 'USER') return [self];
    return this.accounts.filter((a) => a.role === 'USER' && this.isDescendant(accountId, a.id));
  }

  public getUplineChain(accountId: string): HierarchyAccount[] {
    const chain: HierarchyAccount[] = [];
    let curr = this.getAccount(accountId);
    let safety = 0;
    while (curr && curr.parentId && safety < 10) {
      const parent = this.getAccount(curr.parentId);
      if (!parent) break;
      chain.push(parent);
      curr = parent;
      safety += 1;
    }
    return chain; // Closest first: [AGENT, MASTER, SUPER, OWNER]
  }

  private addLedger(entry: Omit<LedgerEntry, 'id' | 'createdAt'>) {
    this.ledger.unshift({
      ...entry,
      id: makeId('led'),
      createdAt: Date.now(),
    });
  }

  public verifyTransactionPin(accountId: string, pin: string): boolean {
    const acc = this.getAccount(accountId);
    if (!acc) return false;
    return acc.transactionPin === String(pin ?? '').trim();
  }

  public updateTransactionPin(
    accountId: string,
    currentPin: string,
    newPin: string
  ): { success: boolean; message: string } {
    const acc = this.getAccount(accountId);
    if (!acc) return { success: false, message: 'Account not found' };
    if (!this.verifyTransactionPin(accountId, currentPin)) {
      return { success: false, message: 'Current Master PIN galat hai' };
    }
    const cleanNew = String(newPin ?? '').trim();
    if (cleanNew.length < 4 || cleanNew.length > 8) {
      return { success: false, message: 'Naya PIN 4 se 8 digits/chars ka hona chahiye' };
    }
    acc.transactionPin = cleanNew;
    this.saveState();
    this.notify();
    return { success: true, message: `@${acc.username} ka Master PIN update ho gaya!` };
  }

  public createChildAccount(params: {
    parentId: string;
    role?: HierarchyRole;
    username: string;
    password: string;
    displayName: string;
    openingPoints: number;
    partnershipPercent: number;
    commissionPercent: number;
    exposureLimit?: number;
    maxBetLimit?: number;
    transactionPin: string;
  }): { success: boolean; message: string; account?: HierarchyAccount } {
    const parent = this.getAccount(params.parentId);
    if (!parent) return { success: false, message: 'Parent ID not found' };
    if (!this.verifyTransactionPin(parent.id, params.transactionPin)) {
      return { success: false, message: 'Invalid Master PIN' };
    }

    const allowedRoles = getCreatableRoles(parent.role);
    if (allowedRoles.length === 0) {
      return { success: false, message: 'Client ID cannot create downline IDs' };
    }
    const childRole = params.role ? params.role : allowedRoles[0];
    if (!allowedRoles.includes(childRole)) {
      return { success: false, message: `${getRoleLabel(parent.role)} cannot create ${getRoleLabel(childRole)}` };
    }

    const cleanUsername = params.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleanUsername.length < 3) {
      return { success: false, message: 'Username must be at least 3 letters/digits' };
    }
    if (this.accounts.some((a) => a.username === cleanUsername)) {
      return { success: false, message: `Username "${cleanUsername}" already exists` };
    }

    const cleanPassword = String(params.password ?? '').trim();
    if (cleanPassword.length < 4) {
      return { success: false, message: 'Password kam se kam 4 characters ka dalein' };
    }

    const pts = Math.max(0, round2(params.openingPoints || 0));
    if (pts > parent.balance) {
      return { success: false, message: 'Insufficient parent available points' };
    }

    const maxShare = childRole === 'USER' ? 0 : parent.partnershipPercent;
    const share = Math.max(0, Math.min(maxShare, round2(params.partnershipPercent || 0)));
    const comm = childRole === 'USER' ? 0 : Math.max(0, Math.min(10, round2(params.commissionPercent || 0)));
    const expLimit =
      params.exposureLimit !== undefined && Number.isFinite(params.exposureLimit)
        ? Math.max(0, round2(params.exposureLimit))
        : defaultExposureLimitForRole(childRole);
    const maxBet =
      params.maxBetLimit !== undefined && Number.isFinite(params.maxBetLimit)
        ? Math.max(0, round2(params.maxBetLimit))
        : defaultMaxBetForRole(childRole);

    // Atomic deduction from parent
    if (pts > 0) {
      parent.balance = round2(parent.balance - pts);
      this.addLedger({
        accountId: parent.id,
        accountUsername: parent.username,
        counterpartyUsername: cleanUsername,
        type: 'CREDIT_OUT',
        amount: -pts,
        balanceAfter: parent.balance,
        note: `Opening points to new ${getRoleLabel(childRole)} (${cleanUsername})`,
      });
    }

    const newAcc: HierarchyAccount = {
      id: makeId('acc'),
      username: cleanUsername,
      displayName: params.displayName.trim() || cleanUsername,
      password: cleanPassword,
      transactionPin: '1234',
      role: childRole,
      parentId: parent.id,
      status: 'ACTIVE',
      creditReference: pts,
      balance: pts,
      exposure: 0,
      exposureLimit: expLimit,
      maxBetLimit: maxBet,
      settledPL: 0,
      commissionEarned: 0,
      partnershipPercent: share,
      commissionPercent: comm,
      createdAt: Date.now(),
    };

    this.accounts.push(newAcc);

    if (pts > 0) {
      this.addLedger({
        accountId: newAcc.id,
        accountUsername: newAcc.username,
        counterpartyUsername: parent.username,
        type: 'CREDIT_IN',
        amount: pts,
        balanceAfter: newAcc.balance,
        note: `Opening points received from ${parent.username}`,
      });
    }

    this.saveState();
    this.notify();
    return { success: true, message: `${getRoleLabel(childRole)} "${cleanUsername}" created!`, account: newAcc };
  }

  public transferPoints(params: {
    parentId: string;
    childId: string;
    amount: number;
    direction: 'DEPOSIT' | 'WITHDRAW';
    transactionPin: string;
    note?: string;
  }): { success: boolean; message: string } {
    const parent = this.getAccount(params.parentId);
    const child = this.getAccount(params.childId);
    if (!parent || !child) return { success: false, message: 'Account not found' };
    if (child.parentId !== parent.id && parent.role !== 'OWNER') {
      return { success: false, message: 'Only upline or Owner can transfer points' };
    }
    if (!this.verifyTransactionPin(parent.id, params.transactionPin)) {
      return { success: false, message: 'Invalid Master PIN' };
    }

    const amt = round2(params.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return { success: false, message: 'Enter valid points amount' };
    }

    const actualParent = this.getAccount(child.parentId || parent.id) || parent;

    if (params.direction === 'DEPOSIT') {
      if (amt > actualParent.balance) {
        return { success: false, message: `${actualParent.username} has insufficient points` };
      }
      actualParent.balance = round2(actualParent.balance - amt);
      child.balance = round2(child.balance + amt);
      child.creditReference = round2(child.creditReference + amt);

      this.addLedger({
        accountId: actualParent.id,
        accountUsername: actualParent.username,
        counterpartyUsername: child.username,
        type: 'CREDIT_OUT',
        amount: -amt,
        balanceAfter: actualParent.balance,
        note: params.note || `Credit Deposit to ${child.username}`,
      });
      this.addLedger({
        accountId: child.id,
        accountUsername: child.username,
        counterpartyUsername: actualParent.username,
        type: 'CREDIT_IN',
        amount: amt,
        balanceAfter: child.balance,
        note: params.note || `Credit Deposit from ${actualParent.username}`,
      });
    } else {
      if (amt > child.balance) {
        return {
          success: false,
          message: `Cannot withdraw more than free balance (${child.balance.toLocaleString('en-IN')})`,
        };
      }
      child.balance = round2(child.balance - amt);
      child.creditReference = round2(Math.max(0, child.creditReference - amt));
      actualParent.balance = round2(actualParent.balance + amt);

      this.addLedger({
        accountId: child.id,
        accountUsername: child.username,
        counterpartyUsername: actualParent.username,
        type: 'WITHDRAW_OUT',
        amount: -amt,
        balanceAfter: child.balance,
        note: params.note || `Withdraw to ${actualParent.username}`,
      });
      this.addLedger({
        accountId: actualParent.id,
        accountUsername: actualParent.username,
        counterpartyUsername: child.username,
        type: 'WITHDRAW_IN',
        amount: amt,
        balanceAfter: actualParent.balance,
        note: params.note || `Withdraw received from ${child.username}`,
      });
    }

    this.saveState();
    this.notify();
    return {
      success: true,
      message: `${params.direction === 'DEPOSIT' ? 'Deposited' : 'Withdrawn'} ${amt.toLocaleString('en-IN')} pts`,
    };
  }

  public setAccountStatus(
    actorId: string,
    targetId: string,
    status: AccountStatus,
    transactionPin: string
  ): { success: boolean; message: string } {
    const actor = this.getAccount(actorId);
    const target = this.getAccount(targetId);
    if (!actor || !target) return { success: false, message: 'Account not found' };
    if (actor.role !== 'OWNER' && !this.isDescendant(actor.id, target.id)) {
      return { success: false, message: 'Unauthorized action' };
    }
    if (!this.verifyTransactionPin(actor.id, transactionPin)) {
      return { success: false, message: 'Invalid Master PIN' };
    }
    target.status = status;
    this.saveState();
    this.notify();
    return { success: true, message: `${target.username} set to ${status}` };
  }

  public updateConfig(patch: Partial<ExchangeConfig>) {
    this.config = { ...this.config, ...patch };
    this.saveState();
    this.notify();
  }

  public updateMatchMaxBet(matchId: string, maxBetLimit: number): { success: boolean; message: string } {
    const m = this.matches.find((x) => x.id === matchId);
    if (!m) return { success: false, message: 'Match not found' };
    const clean = Math.max(0, round2(maxBetLimit));
    if (!Number.isFinite(clean)) return { success: false, message: 'Valid max bet amount dalein' };
    m.maxBetLimit = clean;
    this.saveState();
    this.notify();
    return {
      success: true,
      message: `${m.title} max bet ${clean === 0 ? 'Unlimited' : clean.toLocaleString('en-IN')} set`,
    };
  }

  public toggleMatchStatus(matchId: string) {
    const m = this.matches.find((x) => x.id === matchId);
    if (!m || m.status === 'SETTLED') return;
    m.status = m.status === 'LIVE' ? 'SUSPENDED' : 'LIVE';
    this.saveState();
    this.notify();
  }

  public toggleFancyStatus(matchId: string, fancyId: string) {
    const m = this.matches.find((x) => x.id === matchId);
    const f = m?.fancyMarkets.find((x) => x.id === fancyId);
    if (!f || f.status === 'SETTLED') return;
    f.status = f.status === 'OPEN' ? 'SUSPENDED' : 'OPEN';
    this.saveState();
    this.notify();
  }

  // Place a cricket bet after bet-delay validation
  public placeCricketBet(params: {
    userId: string;
    matchId: string;
    marketType: ExchangeMarketType;
    runnerId?: string;
    fancyId?: string;
    side: BetSide;
    requestedOdds: number;
    stake: number;
  }): { success: boolean; message: string; bet?: ExchangeBet } {
    const user = this.getAccount(params.userId);
    if (!user) return { success: false, message: 'Account not found' };
    if (user.role !== 'USER') {
      return { success: false, message: 'Switch to a Client / User ID to place bets' };
    }
    if (user.status !== 'ACTIVE') {
      return { success: false, message: `ID is ${user.status}. Contact your Agent.` };
    }
    // Also check if any upline is suspended
    const suspendedUpline = this.getUplineChain(user.id).find((u) => u.status === 'SUSPENDED');
    if (suspendedUpline) {
      return { success: false, message: `Upline (${suspendedUpline.username}) is suspended.` };
    }

    const match = this.matches.find((m) => m.id === params.matchId);
    if (!match) return { success: false, message: 'Match not found' };
    if (match.status !== 'LIVE') return { success: false, message: 'Market is suspended / settled' };
    if (match.ballRunningUntil && match.ballRunningUntil > Date.now()) {
      return { success: false, message: 'Ball running — wicket suspension active!' };
    }

    const stake = round2(params.stake);
    if (!Number.isFinite(stake) || stake < 50) {
      return { success: false, message: 'Minimum stake is 50 points' };
    }
    if (user.maxBetLimit > 0 && stake > user.maxBetLimit) {
      return {
        success: false,
        message: `Max bet limit is ${user.maxBetLimit.toLocaleString('en-IN')} pts for @${user.username}`,
      };
    }
    if (match.maxBetLimit > 0 && stake > match.maxBetLimit) {
      return {
        success: false,
        message: `Match max bet limit is ${match.maxBetLimit.toLocaleString('en-IN')} pts`,
      };
    }

    let selectionName = '';
    let settledOdds = params.requestedOdds;
    let potentialProfit = stake;
    let liability = stake;

    if (params.marketType === 'MATCH_ODDS') {
      const runner = match.runners.find((r) => r.id === params.runnerId);
      if (!runner) return { success: false, message: 'Runner not found' };
      const liveOdds = params.side === 'BACK' ? runner.back : runner.lay;
      // Realistic anti-cheat mismatch check (reject if odds shifted badly)
      if (Math.abs(liveOdds - params.requestedOdds) > 0.25) {
        return { success: false, message: `Odds changed to ${liveOdds}. Please retry.` };
      }
      settledOdds = liveOdds;
      selectionName = runner.name;
      if (params.side === 'BACK') {
        potentialProfit = round2(stake * (liveOdds - 1));
        liability = stake;
      } else {
        potentialProfit = stake;
        liability = round2(stake * (liveOdds - 1));
      }
    } else {
      const fancy = match.fancyMarkets.find((f) => f.id === params.fancyId);
      if (!fancy) return { success: false, message: 'Fancy market not found' };
      if (fancy.status !== 'OPEN') return { success: false, message: 'Fancy market is suspended' };
      const liveLine = params.side === 'YES' ? fancy.yesLine : fancy.noLine;
      if (Math.abs(liveLine - params.requestedOdds) > 4) {
        return { success: false, message: `Session line changed to ${liveLine}. Retry.` };
      }
      settledOdds = liveLine;
      selectionName = `${fancy.title} @ ${liveLine}`;
      potentialProfit = stake;
      liability = stake;
    }

    if (user.exposureLimit > 0 && round2(user.exposure + liability) > user.exposureLimit) {
      return {
        success: false,
        message: `Exposure limit (${user.exposureLimit.toLocaleString('en-IN')}) exceeded!`,
      };
    }

    if (liability > user.balance) {
      return {
        success: false,
        message: `Insufficient points. Need ${liability.toLocaleString('en-IN')} pts free.`,
      };
    }

    // Lock liability into Exposure atomically
    user.balance = round2(user.balance - liability);
    user.exposure = round2(user.exposure + liability);

    const bet: ExchangeBet = {
      id: makeId('bet'),
      userId: user.id,
      username: user.username,
      matchId: match.id,
      matchTitle: match.title,
      marketType: params.marketType,
      runnerId: params.runnerId,
      fancyId: params.fancyId,
      selectionName,
      side: params.side,
      odds: settledOdds,
      stake,
      potentialProfit,
      liability,
      status: 'OPEN',
      settledPL: 0,
      createdAt: Date.now(),
    };

    this.bets.unshift(bet);
    this.addLedger({
      accountId: user.id,
      accountUsername: user.username,
      type: 'BET_LOCK',
      amount: -liability,
      balanceAfter: user.balance,
      matchId: match.id,
      note: `${params.side} ${selectionName} @ ${settledOdds} (Stake ${stake})`,
    });

    this.saveState();
    this.notify();
    return { success: true, message: `Bet matched! ${params.side} ${selectionName} @ ${settledOdds}`, bet };
  }

  // Live Match Book / Position for a User or any Upline (Agent/Master/Super/Owner)
  public calculateMatchBook(viewerId: string, matchId: string): MatchBookSummary[] {
    const viewer = this.getAccount(viewerId);
    const match = this.matches.find((m) => m.id === matchId);
    if (!viewer || !match) return [];

    const openBets = this.bets.filter(
      (b) => b.matchId === matchId && b.marketType === 'MATCH_ODDS' && b.status === 'OPEN'
    );

    const relevantUsers =
      viewer.role === 'USER'
        ? [viewer.id]
        : this.getDownlineUsers(viewer.id).map((u) => u.id);

    return match.runners.map((runner) => {
      let netForPlayerSum = 0;

      for (const bet of openBets) {
        if (!relevantUsers.includes(bet.userId)) continue;
        const user = this.getAccount(bet.userId);
        if (!user) continue;

        let playerOutcome = 0;
        if (bet.side === 'BACK') {
          playerOutcome = bet.runnerId === runner.id ? bet.potentialProfit : -bet.liability;
        } else {
          playerOutcome = bet.runnerId === runner.id ? -bet.liability : bet.potentialProfit;
        }

        if (viewer.role === 'USER') {
          netForPlayerSum += playerOutcome;
        } else {
          // For uplines, player loss = house/upline profit, scaled by viewer's partnership share
          const houseOutcome = -playerOutcome;
          netForPlayerSum += houseOutcome * (viewer.partnershipPercent / 100);
        }
      }

      return {
        runnerId: runner.id,
        runnerName: runner.shortName,
        netPosition: round2(netForPlayerSum),
      };
    });
  }

  // Distribute settled P/L & commission up the hierarchy chain (AGENT -> MASTER -> SUPER -> OWNER)
  private distributeUpChain(user: HierarchyAccount, playerNetPL: number, stake: number, matchId: string, label: string) {
    const chain = this.getUplineChain(user.id);
    // House outcome is inverse of player net P/L
    const housePL = round2(-playerNetPL);
    let prevSharePct = 0;

    for (const upline of chain) {
      const incrementalPct = Math.max(0, upline.partnershipPercent - prevSharePct);
      prevSharePct = Math.max(prevSharePct, upline.partnershipPercent);

      const shareAmount = round2((housePL * incrementalPct) / 100);
      if (shareAmount !== 0) {
        upline.settledPL = round2(upline.settledPL + shareAmount);
        this.addLedger({
          accountId: upline.id,
          accountUsername: upline.username,
          counterpartyUsername: user.username,
          type: 'SHARE_PL',
          amount: shareAmount,
          balanceAfter: upline.balance,
          matchId,
          note: `${incrementalPct}% Share on ${label} (${user.username})`,
        });
      }

      // Commission on losing/settled turnover
      if (upline.commissionPercent > 0 && playerNetPL < 0) {
        const comm = round2((stake * upline.commissionPercent) / 100);
        if (comm > 0) {
          upline.commissionEarned = round2(upline.commissionEarned + comm);
          upline.balance = round2(upline.balance + comm);
          this.addLedger({
            accountId: upline.id,
            accountUsername: upline.username,
            counterpartyUsername: user.username,
            type: 'COMMISSION',
            amount: comm,
            balanceAfter: upline.balance,
            matchId,
            note: `${upline.commissionPercent}% Comm on ${label} (${user.username})`,
          });
        }
      }
    }
  }

  public settleMatchOdds(
    matchId: string,
    winnerRunnerId: string,
    actorId: string,
    transactionPin: string
  ): { success: boolean; message: string } {
    const actor = this.getAccount(actorId);
    if (!actor || actor.role !== 'OWNER') {
      return { success: false, message: 'Only Owner Admin can settle results' };
    }
    if (!this.verifyTransactionPin(actor.id, transactionPin)) {
      return { success: false, message: 'Invalid Master PIN' };
    }
    const match = this.matches.find((m) => m.id === matchId);
    if (!match) return { success: false, message: 'Match not found' };
    const winner = match.runners.find((r) => r.id === winnerRunnerId);
    if (!winner) return { success: false, message: 'Winner runner not found' };

    const openBets = this.bets.filter(
      (b) => b.matchId === matchId && b.marketType === 'MATCH_ODDS' && b.status === 'OPEN'
    );

    for (const bet of openBets) {
      const user = this.getAccount(bet.userId);
      if (!user) continue;

      const isWin =
        bet.side === 'BACK'
          ? bet.runnerId === winnerRunnerId
          : bet.runnerId !== winnerRunnerId;

      user.exposure = round2(Math.max(0, user.exposure - bet.liability));

      if (isWin) {
        const creditBack = round2(bet.liability + bet.potentialProfit);
        user.balance = round2(user.balance + creditBack);
        user.settledPL = round2(user.settledPL + bet.potentialProfit);
        bet.status = 'WON';
        bet.settledPL = bet.potentialProfit;
        bet.settledAt = Date.now();
        this.addLedger({
          accountId: user.id,
          accountUsername: user.username,
          type: 'BET_WIN',
          amount: bet.potentialProfit,
          balanceAfter: user.balance,
          matchId: match.id,
          note: `Won ${bet.side} ${bet.selectionName} (${winner.shortName} won)`,
        });
        this.distributeUpChain(user, bet.potentialProfit, bet.stake, match.id, `${match.title} Odds`);
      } else {
        user.settledPL = round2(user.settledPL - bet.liability);
        bet.status = 'LOST';
        bet.settledPL = -bet.liability;
        bet.settledAt = Date.now();
        this.addLedger({
          accountId: user.id,
          accountUsername: user.username,
          type: 'BET_LOSS',
          amount: -bet.liability,
          balanceAfter: user.balance,
          matchId: match.id,
          note: `Lost ${bet.side} ${bet.selectionName} (${winner.shortName} won)`,
        });
        this.distributeUpChain(user, -bet.liability, bet.stake, match.id, `${match.title} Odds`);
      }
    }

    match.status = 'SETTLED';
    match.winnerRunnerId = winnerRunnerId;
    this.saveState();
    this.notify();
    return {
      success: true,
      message: `${match.title} settled (${winner.name} Won) — ${openBets.length} bet(s) cleared`,
    };
  }

  public settleFancyMarket(
    matchId: string,
    fancyId: string,
    finalRuns: number,
    actorId: string,
    transactionPin: string
  ): { success: boolean; message: string } {
    const actor = this.getAccount(actorId);
    if (!actor || actor.role !== 'OWNER') {
      return { success: false, message: 'Only Owner Admin can settle fancy markets' };
    }
    if (!this.verifyTransactionPin(actor.id, transactionPin)) {
      return { success: false, message: 'Invalid Master PIN' };
    }
    const match = this.matches.find((m) => m.id === matchId);
    const fancy = match?.fancyMarkets.find((f) => f.id === fancyId);
    if (!match || !fancy) return { success: false, message: 'Fancy market not found' };

    const openBets = this.bets.filter(
      (b) => b.matchId === matchId && b.fancyId === fancyId && b.status === 'OPEN'
    );

    for (const bet of openBets) {
      const user = this.getAccount(bet.userId);
      if (!user) continue;
      const isWin = bet.side === 'YES' ? finalRuns >= bet.odds : finalRuns < bet.odds;
      user.exposure = round2(Math.max(0, user.exposure - bet.liability));

      if (isWin) {
        user.balance = round2(user.balance + bet.liability + bet.potentialProfit);
        user.settledPL = round2(user.settledPL + bet.potentialProfit);
        bet.status = 'WON';
        bet.settledPL = bet.potentialProfit;
        bet.settledAt = Date.now();
        this.addLedger({
          accountId: user.id,
          accountUsername: user.username,
          type: 'BET_WIN',
          amount: bet.potentialProfit,
          balanceAfter: user.balance,
          matchId: match.id,
          note: `Fancy Won ${bet.selectionName} (Result: ${finalRuns})`,
        });
        this.distributeUpChain(user, bet.potentialProfit, bet.stake, match.id, fancy.title);
      } else {
        user.settledPL = round2(user.settledPL - bet.liability);
        bet.status = 'LOST';
        bet.settledPL = -bet.liability;
        bet.settledAt = Date.now();
        this.addLedger({
          accountId: user.id,
          accountUsername: user.username,
          type: 'BET_LOSS',
          amount: -bet.liability,
          balanceAfter: user.balance,
          matchId: match.id,
          note: `Fancy Lost ${bet.selectionName} (Result: ${finalRuns})`,
        });
        this.distributeUpChain(user, -bet.liability, bet.stake, match.id, fancy.title);
      }
    }

    fancy.status = 'SETTLED';
    fancy.resultRuns = finalRuns;
    this.saveState();
    this.notify();
    return {
      success: true,
      message: `${fancy.title} settled at ${finalRuns} runs (${openBets.length} bet(s))`,
    };
  }

  public getLenaDenaReport(parentId: string): LenaDenaRow[] {
    const children = this.getDirectChildren(parentId);
    return children.map((c) => {
      // Positive = child owes upline (e.g. client lost / profit collected)
      const currentEquity = round2(c.balance + c.exposure);
      const netUpDown =
        c.role === 'USER'
          ? round2(c.creditReference - currentEquity)
          : round2(c.settledPL - c.commissionEarned);
      return {
        accountId: c.id,
        username: c.username,
        displayName: c.displayName,
        role: c.role,
        creditReference: c.creditReference,
        balance: c.balance,
        exposure: c.exposure,
        settledPL: c.settledPL,
        commissionEarned: c.commissionEarned,
        partnershipPercent: c.partnershipPercent,
        commissionPercent: c.commissionPercent,
        netUpDown,
      };
    });
  }

  public getLedgerForAccount(accountId: string): LedgerEntry[] {
    const acc = this.getAccount(accountId);
    if (!acc) return [];
    if (acc.role === 'OWNER') return this.ledger;
    const allowedIds = new Set([
      acc.id,
      ...this.accounts.filter((a) => this.isDescendant(acc.id, a.id)).map((a) => a.id),
    ]);
    return this.ledger.filter((e) => allowedIds.has(e.accountId));
  }

  public getBetsForAccount(accountId: string): ExchangeBet[] {
    const acc = this.getAccount(accountId);
    if (!acc) return [];
    if (acc.role === 'OWNER') return this.bets;
    const allowedUserIds = new Set(this.getDownlineUsers(acc.id).map((u) => u.id));
    return this.bets.filter((b) => allowedUserIds.has(b.userId));
  }
}

export const exchangeEngine = new CricketExchangeEngine();

export function getLedgerBadgeMeta(type: LedgerEntryType): { label: string; cls: string } {
  switch (type) {
    case 'CREDIT_IN':
      return { label: 'CREDIT +', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
    case 'CREDIT_OUT':
      return { label: 'CREDIT -', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
    case 'WITHDRAW_IN':
      return { label: 'WD IN', cls: 'bg-teal-500/20 text-teal-300 border-teal-500/40' };
    case 'WITHDRAW_OUT':
      return { label: 'WD OUT', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
    case 'BET_LOCK':
      return { label: 'EXPOSURE', cls: 'bg-violet-500/20 text-violet-300 border-violet-500/40' };
    case 'BET_WIN':
      return { label: 'WIN', cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/40' };
    case 'BET_LOSS':
      return { label: 'LOSS', cls: 'bg-rose-500/25 text-rose-300 border-rose-500/40' };
    case 'COMMISSION':
      return { label: 'COMM', cls: 'bg-amber-500/25 text-amber-300 border-amber-500/40' };
    case 'SHARE_PL':
      return { label: 'SHARE', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' };
    default:
      return { label: type, cls: 'bg-slate-700 text-slate-300 border-slate-600' };
  }
}
