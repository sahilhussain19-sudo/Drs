export interface LudoAdminConfig {
  offlineDurationMin: number;
  offlinePrize: number;
}

export const DEFAULT_LUDO_ADMIN_CONFIG: LudoAdminConfig = {
  offlineDurationMin: 5,
  offlinePrize: 20,
};

export interface LudoRoomDoc {
  roomCode: string;
  maxPlayers: 2 | 4;
  playerUids: string[];
  playerNames: string[];
  playerColors: number[];
}

export function formatINR(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeRoomCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCodeFormat(raw: string): boolean {
  return /^[A-Z0-9]{6}$/.test(normalizeRoomCode(raw));
}

export interface LudoLocalStats {
  wonCount: number;
  profit: number;
}

const LUDO_STATS_KEY = 'ggb_ludo_stats_v1';

export function readLudoStats(): LudoLocalStats {
  try {
    const raw = window.localStorage.getItem(LUDO_STATS_KEY);
    if (!raw) return { wonCount: 0, profit: 0 };
    const parsed = JSON.parse(raw) as Partial<LudoLocalStats>;
    return {
      wonCount: typeof parsed.wonCount === 'number' && Number.isFinite(parsed.wonCount) ? Math.max(0, parsed.wonCount) : 0,
      profit: typeof parsed.profit === 'number' && Number.isFinite(parsed.profit) ? parsed.profit : 0,
    };
  } catch {
    return { wonCount: 0, profit: 0 };
  }
}

export function saveLudoStats(next: LudoLocalStats): void {
  try {
    window.localStorage.setItem(LUDO_STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}
