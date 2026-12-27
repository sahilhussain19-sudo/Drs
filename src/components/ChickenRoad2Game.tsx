import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, Coins, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

export interface ChickenRoad2Props {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
}

type DifficultyKey = 'Easy' | 'Medium' | 'Hard' | 'Hardcore';
type VehicleKind = 'bus' | 'redCar' | 'blackCar' | 'iceCream';
type GamePhase = 'IDLE' | 'PLAYING' | 'CRASH_INCOMING' | 'DEAD' | 'CASHED_OUT';

interface LaneVehicle {
  id: number;
  lane: number; // 1-based lane index
  kind: VehicleKind;
  y: number; // vertical px relative to road viewport center (0 = center manhole pad!)
  height: number; // visual height in px for exact bumper collision math
  speed: number; // px per second downward
  stoppedAtBarrier?: boolean;
  isKiller?: boolean;
  triggeredDeath?: boolean;
}

interface HistoryEntry {
  id: number;
  bet: number;
  mult: number;
  payout: number;
  diff: DifficultyKey;
  won: boolean;
}

const MINI_STATS_KEY = 'ggb_mini_game_stats_v1';
function recordCR2Stat(type: 'wager' | 'win' | 'loss', amount = 0) {
  try {
    const raw = localStorage.getItem(MINI_STATS_KEY);
    const data: Record<string, { wagered: number; won: number; rounds: number }> = raw ? JSON.parse(raw) : {};
    const cur = data.chicken2 ?? { wagered: 0, won: 0, rounds: 0 };
    if (type === 'wager') {
      cur.wagered += amount;
      cur.rounds += 1;
    } else if (type === 'win') {
      cur.won += amount;
    }
    data.chicken2 = cur;
    localStorage.setItem(MINI_STATS_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

/* Exact multiplier tables — Medium starts with the reference video's exact values! */
const LANE_MULTIPLIERS: Record<DifficultyKey, number[]> = {
  Easy: [
    1.03, 1.07, 1.12, 1.17, 1.23, 1.29, 1.36, 1.44, 1.53, 1.63,
    1.75, 1.88, 2.04, 2.22, 2.43, 2.68, 2.98, 3.35, 3.81, 4.41,
  ],
  Medium: [
    1.06, 1.18, 1.33, 1.51, 1.74, 2.04, 2.41, 2.88, 3.49, 4.28,
    5.32, 6.72, 8.64, 11.35, 15.25, 21.05, 29.8, 43.6, 66.5, 106.0,
  ],
  Hard: [
    1.15, 1.42, 1.79, 2.31, 3.04, 4.09, 5.63, 7.95, 11.55, 17.25,
    26.5, 41.8, 68.0, 114.5, 198.0, 355.0,
  ],
  Hardcore: [
    1.35, 1.98, 3.05, 4.92, 8.28, 14.6, 26.9, 51.8, 104.5, 222.0,
    498.0, 1180.0,
  ],
};

/* Difficulty-scaled REAL visible traffic density & speed (100% fair — NO hidden random deaths!) */
const TRAFFIC_CONFIG: Record<DifficultyKey, { spawnSec: number; speedMult: number; maxCars: number }> = {
  Easy: { spawnSec: 0.85, speedMult: 0.78, maxCars: 10 },
  Medium: { spawnSec: 0.58, speedMult: 1.0, maxCars: 13 },
  Hard: { spawnSec: 0.42, speedMult: 1.24, maxCars: 15 },
  Hardcore: { spawnSec: 0.31, speedMult: 1.48, maxCars: 18 },
};

const QUICK_CHIPS = [10, 20, 50, 100] as const;
const VEHICLE_KINDS: VehicleKind[] = ['bus', 'redCar', 'blackCar', 'iceCream'];
const VEHICLE_HEIGHT: Record<VehicleKind, number> = {
  bus: 162,
  redCar: 138,
  blackCar: 136,
  iceCream: 150,
};

const SIDEWALK_W = 104;
const LANE_W = 114;
/* Relative to road vertical center (y=0 is exact center of manhole pad & chicken):
   - Top barrier center sits at y = -98
   - Bottom barrier center sits at y = +98
   - Vehicles driving downward stop with their FRONT BUMPER (v.y + v.height / 2) at y = -114! */
const BARRIER_Y = 94;
const BARRIER_BUMPER_STOP = -BARRIER_Y - 22;

/* Shared Web Audio sound FX matching the playful cartoon video */
let cr2Ctx: AudioContext | null = null;
function getAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!cr2Ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) cr2Ctx = new AC();
    }
    if (cr2Ctx && cr2Ctx.state === 'suspended') {
      void cr2Ctx.resume();
    }
    return cr2Ctx;
  } catch {
    return null;
  }
}

const sfx = {
  click(on: boolean) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  },
  hop(on: boolean, step: number) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = 360 + Math.min(step, 10) * 28;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(base * 1.08, now + 0.14);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  },
  barrier(on: boolean) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.08);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  },
  honk(on: boolean) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(280, now);
    o.frequency.linearRampToValueAtTime(235, now + 0.16);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    o.connect(g).connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.2);
  },
  cashout(on: boolean) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  },
  crash(on: boolean) {
    if (!on) return;
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy impact thud
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    tg.gain.setValueAtTime(0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thud.connect(tg).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.26);

    // Pop-eyed startled chicken squawk!
    const sq = ctx.createOscillator();
    const sg = ctx.createGain();
    sq.type = 'triangle';
    sq.frequency.setValueAtTime(720, now + 0.02);
    sq.frequency.exponentialRampToValueAtTime(1320, now + 0.11);
    sq.frequency.exponentialRampToValueAtTime(420, now + 0.42);
    sg.gain.setValueAtTime(0.16, now + 0.02);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sq.connect(sg).connect(ctx.destination);
    sq.start(now + 0.02);
    sq.stop(now + 0.48);
  },
};

function fmtMoney(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

/* ==================== TOP-DOWN CARTOON VEHICLES (Exact Video Match) ==================== */
const VehicleSprite: React.FC<{ kind: VehicleKind }> = ({ kind }) => {
  if (kind === 'bus') {
    return (
      <svg viewBox="0 0 92 174" className="w-[88px] h-[162px] block drop-shadow-[0_12px_16px_rgba(0,0,0,0.45)]">
        {/* Tires */}
        <rect x="2" y="28" width="9" height="24" rx="4" fill="#181a1f" />
        <rect x="81" y="28" width="9" height="24" rx="4" fill="#181a1f" />
        <rect x="2" y="118" width="9" height="26" rx="4" fill="#181a1f" />
        <rect x="81" y="118" width="9" height="26" rx="4" fill="#181a1f" />
        {/* Side mirrors */}
        <rect x="0" y="138" width="9" height="6" rx="2" fill="#2a2d34" />
        <rect x="83" y="138" width="9" height="6" rx="2" fill="#2a2d34" />
        {/* Main yellow school bus body */}
        <rect x="9" y="6" width="74" height="158" rx="16" fill="#f5b41e" stroke="#a66f04" strokeWidth="2.8" />
        {/* Roof panels */}
        <rect x="15" y="14" width="62" height="106" rx="10" fill="#fbca3e" />
        <rect x="31" y="34" width="30" height="20" rx="4" fill="#f2ab16" stroke="#c98908" strokeWidth="1.6" />
        <rect x="31" y="74" width="30" height="20" rx="4" fill="#f2ab16" stroke="#c98908" strokeWidth="1.6" />
        <line x1="15" y1="60" x2="77" y2="60" stroke="#e09a0f" strokeWidth="1.6" />
        <line x1="15" y1="100" x2="77" y2="100" stroke="#e09a0f" strokeWidth="1.6" />
        {/* SCHOOL BUS label */}
        <rect x="20" y="122" width="52" height="12" rx="3" fill="#262930" />
        <text x="46" y="131" textAnchor="middle" fill="#fbca3e" fontSize="6.6" fontWeight="900" letterSpacing="0.4">
          SCHOOL BUS
        </text>
        {/* Front windshield (facing DOWN) */}
        <path d="M 16 138 Q 46 144 76 138 L 74 154 Q 46 158 18 154 Z" fill="#263340" stroke="#141c24" strokeWidth="1.8" />
        <path d="M 22 141 L 34 141 L 26 151 L 19 151 Z" fill="#82a1be" opacity="0.45" />
        {/* Front bumper & hood */}
        <rect x="16" y="156" width="60" height="9" rx="4" fill="#d9960c" stroke="#9e6a03" strokeWidth="1" />
        {/* Bright headlights */}
        <circle cx="22" cy="161" r="4.2" fill="#fff9c4" stroke="#b97b04" strokeWidth="1" />
        <circle cx="70" cy="161" r="4.2" fill="#fff9c4" stroke="#b97b04" strokeWidth="1" />
        <ellipse cx="22" cy="171" rx="9" ry="5" fill="#fff8c4" opacity="0.34" />
        <ellipse cx="70" cy="171" rx="9" ry="5" fill="#fff8c4" opacity="0.34" />
        {/* Rear brake lights */}
        <rect x="17" y="4" width="13" height="4.5" rx="2" fill="#ef4444" />
        <rect x="62" y="4" width="13" height="4.5" rx="2" fill="#ef4444" />
      </svg>
    );
  }

  if (kind === 'redCar') {
    return (
      <svg viewBox="0 0 88 148" className="w-[84px] h-[138px] block drop-shadow-[0_12px_16px_rgba(0,0,0,0.45)]">
        <rect x="3" y="22" width="9" height="23" rx="3.5" fill="#181a1f" />
        <rect x="76" y="22" width="9" height="23" rx="3.5" fill="#181a1f" />
        <rect x="3" y="96" width="9" height="23" rx="3.5" fill="#181a1f" />
        <rect x="76" y="96" width="9" height="23" rx="3.5" fill="#181a1f" />
        <rect x="1" y="88" width="9" height="6" rx="2" fill="#98161d" />
        <rect x="78" y="88" width="9" height="6" rx="2" fill="#98161d" />
        <path
          d="M 18 10 Q 44 4 70 10 Q 80 17 80 45 L 80 113 Q 80 137 44 140 Q 8 137 8 113 L 8 45 Q 8 17 18 10 Z"
          fill="#e6303a"
          stroke="#8a1219"
          strokeWidth="2.8"
        />
        <rect x="14" y="13" width="60" height="8" rx="4" fill="#b31d25" />
        <path d="M 22 30 Q 44 24 66 30 L 62 46 Q 44 43 26 46 Z" fill="#232c37" />
        <rect x="20" y="45" width="48" height="36" rx="12" fill="#cc222a" />
        <ellipse cx="32" cy="56" rx="7" ry="12" fill="#ff8289" opacity="0.35" />
        <path d="M 19 82 Q 44 87 69 82 L 66 101 Q 44 106 22 101 Z" fill="#232c37" />
        <path d="M 24 85 L 36 85 L 30 99 L 22 99 Z" fill="#82a1be" opacity="0.4" />
        <path d="M 29 109 L 35 125 M 59 109 L 53 125" stroke="#8a1219" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="22" cy="131" rx="6.5" ry="3.8" fill="#fff7c2" />
        <ellipse cx="66" cy="131" rx="6.5" ry="3.8" fill="#fff7c2" />
        <ellipse cx="22" cy="141" rx="8" ry="4.5" fill="#fff7c2" opacity="0.3" />
        <ellipse cx="66" cy="141" rx="8" ry="4.5" fill="#fff7c2" opacity="0.3" />
      </svg>
    );
  }

  if (kind === 'blackCar') {
    return (
      <svg viewBox="0 0 88 148" className="w-[84px] h-[136px] block drop-shadow-[0_12px_16px_rgba(0,0,0,0.48)]">
        <rect x="3" y="24" width="9" height="22" rx="3.5" fill="#111317" />
        <rect x="76" y="24" width="9" height="22" rx="3.5" fill="#111317" />
        <rect x="3" y="96" width="9" height="22" rx="3.5" fill="#111317" />
        <rect x="76" y="96" width="9" height="22" rx="3.5" fill="#111317" />
        <path
          d="M 19 11 Q 44 5 69 11 Q 79 18 79 45 L 79 113 Q 79 136 44 139 Q 9 136 9 113 L 9 45 Q 9 18 19 11 Z"
          fill="#41454d"
          stroke="#1f2228"
          strokeWidth="2.8"
        />
        <rect x="19" y="102" width="50" height="28" rx="10" fill="#525761" opacity="0.58" />
        <path d="M 22 28 Q 44 22 66 28 L 62 45 Q 44 42 26 45 Z" fill="#1b222a" />
        <rect x="20" y="45" width="48" height="36" rx="10" fill="#2e3238" />
        <path d="M 18 82 Q 44 88 70 82 L 66 102 Q 44 107 22 102 Z" fill="#182028" />
        <path d="M 24 85 L 36 85 L 29 99 L 22 99 Z" fill="#8faac7" opacity="0.35" />
        <rect x="16" y="129" width="14" height="5.5" rx="2.5" fill="#e6f4ff" />
        <rect x="58" y="129" width="14" height="5.5" rx="2.5" fill="#e6f4ff" />
        <ellipse cx="22" cy="141" rx="8" ry="4" fill="#e6f4ff" opacity="0.25" />
        <ellipse cx="66" cy="141" rx="8" ry="4" fill="#e6f4ff" opacity="0.25" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 92 162" className="w-[88px] h-[150px] block drop-shadow-[0_12px_16px_rgba(0,0,0,0.45)]">
      <rect x="3" y="28" width="9" height="22" rx="3.5" fill="#1d2025" />
      <rect x="80" y="28" width="9" height="22" rx="3.5" fill="#1d2025" />
      <rect x="3" y="112" width="9" height="22" rx="3.5" fill="#1d2025" />
      <rect x="80" y="112" width="9" height="22" rx="3.5" fill="#1d2025" />
      <rect x="10" y="8" width="72" height="146" rx="16" fill="#7fd6c5" stroke="#3c8f80" strokeWidth="2.8" />
      <rect x="14" y="16" width="64" height="100" rx="10" fill="#a2e5d7" />
      <rect x="14" y="54" width="64" height="26" fill="#f472b6" opacity="0.92" />
      <polygon points="46,45 40,29 52,29" fill="#eab308" />
      <circle cx="46" cy="27" r="7" fill="#fbcfe8" stroke="#ec4899" strokeWidth="1.5" />
      <rect x="20" y="92" width="52" height="14" rx="4" fill="#ffffff" stroke="#ec4899" strokeWidth="1.5" />
      <text x="46" y="102" textAnchor="middle" fill="#db2777" fontSize="6.6" fontWeight="900" letterSpacing="0.4">
        ICE CREAM
      </text>
      <path d="M 18 122 Q 46 128 74 122 L 71 140 Q 46 144 21 140 Z" fill="#2c3e50" />
      <circle cx="24" cy="147" r="4.2" fill="#fff7c2" />
      <circle cx="68" cy="147" r="4.2" fill="#fff7c2" />
    </svg>
  );
};

/* ==================== YELLOW-BLACK HAZARD SAWHORSE BARRIER ==================== */
const RoadBarrier: React.FC = () => (
  <svg
    viewBox="0 0 100 44"
    className="w-[96px] h-[42px] block drop-shadow-[0_6px_8px_rgba(0,0,0,0.48)]"
  >
    {/* Steel vertical legs */}
    <rect x="12" y="24" width="7.5" height="17" rx="2" fill="#8b9199" stroke="#2c3036" strokeWidth="1.6" />
    <rect x="80.5" y="24" width="7.5" height="17" rx="2" fill="#8b9199" stroke="#2c3036" strokeWidth="1.6" />
    <rect x="9.5" y="37" width="12.5" height="4.5" rx="1.5" fill="#4f545c" />
    <rect x="78" y="37" width="12.5" height="4.5" rx="1.5" fill="#4f545c" />
    <defs>
      <clipPath id="cr2BarrierClip">
        <rect x="4" y="7" width="92" height="21" rx="4.5" />
      </clipPath>
    </defs>
    <rect x="4" y="7" width="92" height="21" rx="4.5" fill="#f5b818" stroke="#22252b" strokeWidth="2.4" />
    <g clipPath="url(#cr2BarrierClip)">
      {[-8, 12, 32, 52, 72, 92].map((x) => (
        <polygon key={x} points={`${x},7 ${x + 12},7 ${x - 2},28 ${x - 14},28`} fill="#2b2f36" />
      ))}
    </g>
    <rect x="6" y="9" width="88" height="3.5" rx="1.5" fill="#ffffff" opacity="0.28" />
    <circle cx="15.8" cy="17.5" r="2.3" fill="#e2e8f0" stroke="#334155" strokeWidth="1" />
    <circle cx="84.2" cy="17.5" r="2.3" fill="#e2e8f0" stroke="#334155" strokeWidth="1" />
  </svg>
);

/* ==================== EXACT 3D CHICKEN FROM THE CHICKEN ROAD2 CARD ==================== */
const CartoonChicken: React.FC<{
  dead: boolean;
  hopping: boolean;
  mult: number;
}> = ({ dead, hopping, mult }) => {
  const showShock = dead || hopping;
  return (
    <div className="flex flex-col items-center pointer-events-none select-none relative w-[108px]">
      {/* Impact Burst Stars when vehicle strikes chicken! */}
      {dead && (
        <div className="cr2-hit-burst absolute inset-0 -top-6 flex items-center justify-center pointer-events-none z-10">
          <svg viewBox="0 0 120 120" className="w-[132px] h-[132px]">
            <polygon
              points="60,4 72,34 106,20 86,50 116,66 84,74 96,108 66,86 52,116 44,82 12,92 32,64 6,46 38,40 28,10 54,32"
              fill="#fde047"
              stroke="#f97316"
              strokeWidth="3.5"
              opacity="0.92"
            />
            <circle cx="24" cy="22" r="5" fill="#ffffff" />
            <circle cx="98" cy="26" r="4" fill="#ffffff" />
            <circle cx="96" cy="96" r="5" fill="#ffffff" />
          </svg>
        </div>
      )}

      <div
        className={`relative z-20 flex items-end justify-center w-[108px] h-[108px] ${
          dead ? 'cr2-chicken-dead' : hopping ? 'cr2-chicken-hop' : 'cr2-chicken-idle'
        }`}
      >
        {/* Keep both transparent 3D card sprites mounted for instant zero-flicker swap */}
        <img
          src="/assets/drem/chicken_cr2_idle.png"
          alt="Chicken Road 2"
          draggable={false}
          className={`w-[104px] h-auto max-h-[108px] object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.48)] select-none ${
            showShock ? 'hidden' : 'block'
          }`}
        />
        <img
          src="/assets/drem/chicken_cr2_shock.png"
          alt="Chicken Road 2 shocked"
          draggable={false}
          className={`w-[116px] h-auto max-h-[112px] object-contain drop-shadow-[0_12px_16px_rgba(0,0,0,0.52)] select-none ${
            showShock ? 'block' : 'hidden'
          }`}
        />
      </div>

      {/* Signature Royal-Blue Multiplier Pill Directly Under Chicken */}
      <div className="relative z-20 -mt-1 px-3 py-0.5 rounded-lg bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] border border-white/65 shadow-[0_5px_12px_rgba(29,78,216,0.58)] text-[13px] font-black text-white tabular-nums tracking-tight leading-tight">
        {mult.toFixed(2)}x
      </div>
    </div>
  );
};

export const ChickenRoad2Game: React.FC<ChickenRoad2Props> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [difficulty, setDifficulty] = useState<DifficultyKey>('Medium');
  const [bet, setBet] = useState<number>(20);
  const [phase, setPhase] = useState<GamePhase>('IDLE');
  const [step, setStep] = useState<number>(0); // chicken's current lane (0 = sidewalk, 1..N = highway)
  const [safeStep, setSafeStep] = useState<number>(0); // last safe cleared lane (controls barriers & pill!)
  const [hopping, setHopping] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'lose' } | null>(null);
  const [vehicles, setVehicles] = useState<LaneVehicle[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const nextVehIdRef = useRef(1);
  const vehiclesRef = useRef<LaneVehicle[]>([]);
  const hopTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const safeStepRef = useRef(safeStep);
  const stepRef = useRef(step);
  const phaseRef = useRef(phase);
  const betRef = useRef(bet);
  const diffRef = useRef(difficulty);
  const soundRef = useRef(soundOn);

  safeStepRef.current = safeStep;
  stepRef.current = step;
  phaseRef.current = phase;
  betRef.current = bet;
  diffRef.current = difficulty;
  soundRef.current = soundOn;

  const mults = LANE_MULTIPLIERS[difficulty];
  // Blue pill shows last SAFE locked multiplier (just like video frame 00:17 where chicken dies on 1.74x but pill reads 1.51x!)
  const lockedMult = safeStep === 0 ? 1 : mults[Math.min(safeStep - 1, mults.length - 1)];
  const currentPayout = Math.round(bet * lockedMult * 100) / 100;

  const triggerDeathFromCollision = (hitLane: number) => {
    if (phaseRef.current === 'DEAD') return;
    phaseRef.current = 'DEAD';
    setPhase('DEAD');
    setShaking(true);
    setHopping(false);
    recordCR2Stat('loss');
    sfx.crash(soundRef.current);
    const laneLabel = LANE_MULTIPLIERS[diffRef.current][hitLane - 1]?.toFixed(2) ?? '1.00';
    showNotice(`HIT! Crossed on ${laneLabel}x`, 'lose');
    setHistory((h) =>
      [{ id: Date.now(), bet: betRef.current, mult: 0, payout: 0, diff: diffRef.current, won: false }, ...h].slice(0, 8)
    );
    window.setTimeout(() => setShaking(false), 380);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      setStep(0);
      setSafeStep(0);
      setPhase('IDLE');
    }, 1850);
  };

  // Continuous pixel-accurate 60fps vehicle traffic & REAL crossing collision loop!
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let spawnAcc = 0;

    vehiclesRef.current = [
      { id: nextVehIdRef.current++, lane: 1, kind: 'bus', y: -270, height: VEHICLE_HEIGHT.bus, speed: 245 },
      { id: nextVehIdRef.current++, lane: 2, kind: 'redCar', y: 120, height: VEHICLE_HEIGHT.redCar, speed: 340 },
      { id: nextVehIdRef.current++, lane: 3, kind: 'blackCar', y: -90, height: VEHICLE_HEIGHT.blackCar, speed: 295 },
      { id: nextVehIdRef.current++, lane: 4, kind: 'iceCream', y: -240, height: VEHICLE_HEIGHT.iceCream, speed: 230 },
    ];
    setVehicles(vehiclesRef.current);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      spawnAcc += dt;

      const curSafe = safeStepRef.current;
      const curStep = stepRef.current;
      const curPhase = phaseRef.current;
      const next: LaneVehicle[] = [];
      let hitLaneToFire: number | null = null;

      // Track lowest rear bumper of any stopped car per protected lane so cars stack cleanly behind the barrier
      const barrierStopLimitByLane = new Map<number, number>();
      for (const v of vehiclesRef.current) {
        if (v.lane <= curSafe && !v.isKiller && v.stoppedAtBarrier) {
          const stackStop = v.y - v.height / 2 - 14;
          const prevLimit = barrierStopLimitByLane.get(v.lane) ?? BARRIER_BUMPER_STOP;
          if (stackStop < prevLimit) barrierStopLimitByLane.set(v.lane, stackStop);
        }
      }

      for (const v of vehiclesRef.current) {
        const isProtectedLane = v.lane <= curSafe && !v.isKiller;
        const frontBumperY = v.y + v.height / 2;
        const backBumperY = v.y - v.height / 2;
        let nextY = v.y;
        let stopped = Boolean(v.stoppedAtBarrier);

        if (isProtectedLane) {
          // IRONCLAD BARRIER RULE:
          // Any car already stopped OR whose front bumper is above the chicken/barrier zone
          // can NEVER pass through the top yellow barrier!
          if (stopped) {
            // Stay firmly frozen behind barrier / preceding car
            nextY = Math.min(v.y, BARRIER_BUMPER_STOP - v.height / 2);
          } else if (backBumperY < -20 && frontBumperY <= 0) {
            const limitFrontY = Math.min(
              BARRIER_BUMPER_STOP,
              barrierStopLimitByLane.get(v.lane) ?? BARRIER_BUMPER_STOP
            );
            const maxCenterY = limitFrontY - v.height / 2;
            if (v.y + v.speed * dt >= maxCenterY) {
              nextY = maxCenterY;
              stopped = true;
            } else {
              nextY = v.y + v.speed * dt;
            }
          } else {
            // Only cars that have ALREADY cleared past the chicken continue driving off-screen downward
            nextY = v.y + v.speed * dt;
          }
        } else {
          // Unprotected lane: traffic moves straight down smoothly
          nextY = v.y + v.speed * dt;
          stopped = false;
        }

        let triggeredDeath = v.triggeredDeath;

        // REAL VEHICLE CROSSING COLLISION (works for BOTH speeding killer vehicles AND ambient traffic!):
        // Any unprotected vehicle whose bumper physically overlaps the chicken on her current lane KILLS her!
        const nextFront = nextY + v.height / 2;
        const nextBack = nextY - v.height / 2;
        if (
          !isProtectedLane &&
          !triggeredDeath &&
          curStep > 0 &&
          v.lane === curStep &&
          (curPhase === 'PLAYING' || curPhase === 'CRASH_INCOMING') &&
          nextFront >= -30 &&
          nextBack <= 34
        ) {
          triggeredDeath = true;
          hitLaneToFire = v.lane;
        }

        if (nextBack < 460) {
          next.push({
            ...v,
            y: nextY,
            stoppedAtBarrier: stopped,
            triggeredDeath,
          });
        }
      }

      const tCfg = TRAFFIC_CONFIG[diffRef.current];
      if (spawnAcc > tCfg.spawnSec && next.length < tCfg.maxCars) {
        spawnAcc = 0;
        const lane = curSafe + 1 + Math.floor(Math.random() * 4);
        const hasClose = next.some((v) => v.lane === lane && v.y < -120);
        if (!hasClose && lane > curSafe && lane <= mults.length) {
          const kind = VEHICLE_KINDS[Math.floor(Math.random() * VEHICLE_KINDS.length)];
          const baseSpeed =
            kind === 'redCar'
              ? 310 + Math.random() * 70
              : kind === 'blackCar'
                ? 265 + Math.random() * 60
                : 215 + Math.random() * 50;
          const h = VEHICLE_HEIGHT[kind];
          next.push({
            id: nextVehIdRef.current++,
            lane,
            kind,
            y: -360 - h / 2,
            height: h,
            speed: baseSpeed * tCfg.speedMult,
          });
        }
      }

      vehiclesRef.current = next;
      setVehicles(next);

      if (hitLaneToFire !== null) {
        triggerDeathFromCollision(hitLaneToFire);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mults.length]);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const showNotice = (text: string, tone: 'win' | 'lose') => {
    setBanner({ text, tone });
    window.setTimeout(() => {
      setBanner((cur) => (cur && cur.text === text ? null : cur));
    }, 1800);
  };

  const handlePlay = () => {
    if (phase !== 'IDLE' || hopping) return;
    if (userBalance < bet) {
      onOpenWallet();
      return;
    }
    sfx.click(soundOn);
    setDiffOpen(false);
    setBanner(null);
    gameEngine.adjustUserBalance(-bet);
    recordCR2Stat('wager', bet);
    stepRef.current = 0;
    safeStepRef.current = 0;
    phaseRef.current = 'PLAYING';
    setStep(0);
    setSafeStep(0);
    setPhase('PLAYING');
  };

  const handleGo = () => {
    if (phase !== 'PLAYING' || hopping) return;
    const nextStep = step + 1;
    if (nextStep > mults.length) {
      handleCashout();
      return;
    }

    setHopping(true);
    sfx.hop(soundOn, nextStep);
    stepRef.current = nextStep;
    setStep(nextStep);

    if (hopTimerRef.current) window.clearTimeout(hopTimerRef.current);
    hopTimerRef.current = window.setTimeout(() => {
      setHopping(false);
      // If the chicken got hit mid-jump by an actual visible car, keep the death state!
      if (phaseRef.current === 'DEAD') return;

      // 100% FAIR CHECK: only die if a REAL visible vehicle overlaps the chicken's body right now!
      const overlappingCar = vehiclesRef.current.find(
        (v) =>
          v.lane === nextStep &&
          v.y + v.height / 2 >= -30 &&
          v.y - v.height / 2 <= 34
      );

      if (overlappingCar) {
        triggerDeathFromCollision(nextStep);
        return;
      }

      // LANE IS CLEAR -> ALWAYS SAFE! Drop yellow barriers immediately & stop all oncoming cars behind it!
      const clamped: LaneVehicle[] = vehiclesRef.current.map((v) => {
        if (v.lane === nextStep && v.y + v.height / 2 < 0) {
          return {
            ...v,
            y: Math.min(v.y, BARRIER_BUMPER_STOP - v.height / 2),
            stoppedAtBarrier: true,
          };
        }
        return v;
      });
      vehiclesRef.current = clamped;
      setVehicles(clamped);

      safeStepRef.current = nextStep;
      setSafeStep(nextStep);
      sfx.barrier(soundRef.current);

      if (nextStep >= mults.length) {
        const finalMult = mults[mults.length - 1];
        const winAmt = Math.round(bet * finalMult * 100) / 100;
        gameEngine.adjustUserBalance(winAmt);
        recordCR2Stat('win', winAmt);
        sfx.cashout(soundRef.current);
        phaseRef.current = 'CASHED_OUT';
        setPhase('CASHED_OUT');
        showNotice(`MAX WIN! ${finalMult.toFixed(2)}x = ${fmtMoney(winAmt)}`, 'win');
        setHistory((h) =>
          [{ id: Date.now(), bet, mult: finalMult, payout: winAmt, diff: difficulty, won: true }, ...h].slice(0, 8)
        );
        resetTimerRef.current = window.setTimeout(() => {
          stepRef.current = 0;
          safeStepRef.current = 0;
          phaseRef.current = 'IDLE';
          setStep(0);
          setSafeStep(0);
          setPhase('IDLE');
        }, 1500);
      }
    }, 240);
  };

  const handleCashout = () => {
    if (phase !== 'PLAYING' || safeStep === 0 || hopping) return;
    const winAmt = Math.round(bet * lockedMult * 100) / 100;
    gameEngine.adjustUserBalance(winAmt);
    recordCR2Stat('win', winAmt);
    sfx.cashout(soundOn);
    setPhase('CASHED_OUT');
    showNotice(`WIN! ${lockedMult.toFixed(2)}x = ${fmtMoney(winAmt)}`, 'win');
    setHistory((h) =>
      [{ id: Date.now(), bet, mult: lockedMult, payout: winAmt, diff: difficulty, won: true }, ...h].slice(0, 8)
    );
    resetTimerRef.current = window.setTimeout(() => {
      setStep(0);
      setSafeStep(0);
      setPhase('IDLE');
    }, 1250);
  };

  const chickenCenterX = useMemo(() => {
    if (step === 0) return SIDEWALK_W / 2;
    return SIDEWALK_W + (step - 0.5) * LANE_W;
  }, [step]);

  const cameraOffsetX = useMemo(() => {
    if (step === 0) return 0;
    return Math.max(0, chickenCenterX - 154);
  }, [step, chickenCenterX]);

  const totalRoadW = SIDEWALK_W + mults.length * LANE_W + 220;

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#2a2e36] text-white select-none relative overflow-hidden">
      <style>{`
        @keyframes cr2Idle {
          0%, 100% { transform: translateY(0) scale(1, 1); }
          50% { transform: translateY(-5px) scale(1.03, 0.97); }
        }
        .cr2-chicken-idle { animation: cr2Idle 1.2s ease-in-out infinite; }
        @keyframes cr2Hop {
          0% { transform: translateY(0) scale(1.1, 0.9); }
          48% { transform: translateY(-30px) scale(0.92, 1.12); }
          100% { transform: translateY(0) scale(1.08, 0.92); }
        }
        .cr2-chicken-hop { animation: cr2Hop 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        @keyframes cr2Dead {
          0% { transform: translateY(0) scale(1); }
          18% { transform: translateY(-22px) scale(1.22, 0.86) rotate(-10deg); }
          42% { transform: translateY(-8px) scale(1.14, 0.94) rotate(9deg); }
          68% { transform: translateY(-4px) scale(1.08, 0.96) rotate(-5deg); }
          100% { transform: translateY(0) scale(1.06, 0.95) rotate(0deg); }
        }
        .cr2-chicken-dead { animation: cr2Dead 620ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        @keyframes cr2HitBurst {
          0% { transform: scale(0.35) rotate(-20deg); opacity: 1; }
          65% { transform: scale(1.2) rotate(12deg); opacity: 0.95; }
          100% { transform: scale(1.45) rotate(24deg); opacity: 0; }
        }
        .cr2-hit-burst { animation: cr2HitBurst 520ms ease-out forwards; }
        @keyframes cr2RoadShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          20% { transform: translate3d(-7px, 5px, 0); }
          40% { transform: translate3d(7px, -4px, 0); }
          60% { transform: translate3d(-5px, -3px, 0); }
          80% { transform: translate3d(5px, 4px, 0); }
        }
        .cr2-shake { animation: cr2RoadShake 360ms ease-in-out; }
        @keyframes cr2BarrierDrop {
          0% { transform: translate(-50%, -50%) scale(0.84) translateY(-18px); opacity: 0; }
          68% { transform: translate(-50%, -50%) scale(1.05) translateY(3px); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1) translateY(0); opacity: 1; }
        }
        .cr2-barrier-drop { animation: cr2BarrierDrop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        @keyframes cr2NoticePop {
          0% { opacity: 0; transform: translate(-50%, -12px) scale(0.88); }
          18% { opacity: 1; transform: translate(-50%, 0) scale(1.04); }
          80% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -10px) scale(0.95); }
        }
        .cr2-notice { animation: cr2NoticePop 1750ms ease forwards; }
      `}</style>

      {/* ==================== SCROLLING HIGHWAY CANVAS ==================== */}
      <div
        className={`relative flex-1 w-full overflow-hidden bg-[#55595f] min-h-[460px] ${
          shaking ? 'cr2-shake' : ''
        }`}
      >
        {/* Top-Left Compact Back & Balance */}
        <div className="absolute top-3 left-3 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sfx.click(soundOn);
              onBack();
            }}
            aria-label="Back to Lobby"
            className="w-10 h-10 rounded-full bg-[#262930]/92 border border-white/15 shadow-lg grid place-items-center text-white active:scale-95 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenWallet}
            className="h-10 px-3 rounded-full bg-[#262930]/92 border border-white/15 shadow-lg flex items-center gap-1.5 text-xs font-black tabular-nums text-white active:scale-95 transition"
          >
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>{fmtMoney(userBalance)}</span>
          </button>
        </div>

        {/* Top-Right Dark Circular Hamburger Menu Button (Exact Video!) */}
        <button
          type="button"
          onClick={() => {
            sfx.click(soundOn);
            setMenuOpen(true);
          }}
          aria-label="Game Menu"
          className="absolute top-3 right-3 z-40 w-11 h-11 rounded-full bg-[#262930]/95 border border-white/20 shadow-xl grid place-items-center text-white active:scale-95 transition"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Win / Hit Notice */}
        {banner && (
          <div
            className={`cr2-notice pointer-events-none absolute top-16 left-1/2 z-50 px-4 py-1.5 rounded-2xl border shadow-2xl whitespace-nowrap text-xs font-black tracking-wide ${
              banner.tone === 'win'
                ? 'bg-emerald-500 border-emerald-200 text-white'
                : 'bg-rose-600 border-rose-200 text-white'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Horizontally Scrolling World Track */}
        <div
          className="absolute inset-y-0 left-0 will-change-transform"
          style={{
            width: totalRoadW,
            transform: `translate3d(-${cameraOffsetX}px, 0, 0)`,
            transition: 'transform 330ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* LEFT STARTING SIDEWALK (Square concrete tiles) */}
          <div
            className="absolute inset-y-0 left-0 border-r-[8px] border-[#6b7179]"
            style={{
              width: SIDEWALK_W,
              backgroundColor: '#a3a8af',
              backgroundImage:
                'linear-gradient(to right, rgba(68,75,84,0.34) 2px, transparent 2px), linear-gradient(to bottom, rgba(68,75,84,0.34) 2px, transparent 2px)',
              backgroundSize: '40px 40px',
            }}
          />

          {/* HIGHWAY LANES */}
          {mults.map((m, idx) => {
            const laneNum = idx + 1;
            const left = SIDEWALK_W + idx * LANE_W;
            const isStandingHere = step === laneNum;
            const isProtected = laneNum <= safeStep && phase !== 'IDLE';
            const laneVehicles = vehicles.filter((v) => v.lane === laneNum);

            return (
              <div
                key={laneNum}
                className="absolute inset-y-0"
                style={{
                  left,
                  width: LANE_W,
                  background: isStandingHere ? '#52565d' : '#55595f',
                  borderRight: '5px dashed rgba(255,255,255,0.78)',
                }}
              >
                {/* Big Round Ribbed Asphalt Manhole Multiplier Pad (Centered Vertically) */}
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[92px] h-[92px] rounded-full flex items-center justify-center"
                  style={{
                    background: isStandingHere
                      ? 'radial-gradient(circle, #25282e 0%, #373b42 64%, #1b1d22 100%)'
                      : 'radial-gradient(circle, #41454c 0%, #4d5158 64%, #2f3339 100%)',
                    boxShadow: isStandingHere
                      ? '0 0 0 4px rgba(255,255,255,0.16), inset 0 4px 10px rgba(0,0,0,0.6)'
                      : 'inset 0 4px 10px rgba(0,0,0,0.42), 0 3px 6px rgba(0,0,0,0.28)',
                    border: '3.5px dotted rgba(18,20,24,0.7)',
                  }}
                >
                  <div className="w-[74px] h-[74px] rounded-full border border-white/14 flex items-center justify-center">
                    <span className="text-[17px] font-black text-white tabular-nums tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                      {m.toFixed(2)}x
                    </span>
                  </div>
                </div>

                {/* Top & Bottom Yellow-Black Barriers (ONLY appear on SAFE cleared lanes!) */}
                {isProtected && (
                  <>
                    <div
                      key={`bt_${laneNum}`}
                      className="cr2-barrier-drop absolute left-1/2 z-20 pointer-events-none"
                      style={{ top: `calc(50% - ${BARRIER_Y}px)` }}
                    >
                      <RoadBarrier />
                    </div>
                    <div
                      key={`bb_${laneNum}`}
                      className="cr2-barrier-drop absolute left-1/2 z-20 pointer-events-none"
                      style={{ top: `calc(50% + ${BARRIER_Y}px)` }}
                    >
                      <RoadBarrier />
                    </div>
                  </>
                )}

                {/* Live Pixel-Accurate Top-Down Vehicles Crossing This Lane */}
                {laneVehicles.map((v) => (
                  <div
                    key={v.id}
                    className={`absolute left-1/2 pointer-events-none will-change-transform ${
                      v.isKiller ? 'z-[24]' : 'z-[16]'
                    }`}
                    style={{
                      top: '50%',
                      transform: `translate3d(-50%, calc(-50% + ${v.y.toFixed(1)}px), 0)`,
                    }}
                  >
                    <VehicleSprite kind={v.kind} />
                  </div>
                ))}
              </div>
            );
          })}

          {/* BIG PLUMP WHITE CHICKEN + BLUE MULTIPLIER PILL */}
          <div
            className="absolute top-1/2 z-[28] will-change-transform"
            style={{
              left: 0,
              transform: `translate3d(${chickenCenterX - 52}px, -52%, 0)`,
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <CartoonChicken
              dead={phase === 'DEAD'}
              hopping={hopping}
              mult={lockedMult}
            />
          </div>
        </div>
      </div>

      {/* ==================== BOTTOM CONTROL DECK (Exact Video Two-Mode Panel!) ==================== */}
      <div className="relative z-40 w-full bg-[#2a2e36] border-t border-white/10 px-3 pt-3 pb-4 shadow-[0_-10px_28px_rgba(0,0,0,0.45)]">
        {phase === 'PLAYING' || phase === 'CRASH_INCOMING' ? (
          <div className="flex items-stretch gap-3 h-[76px]">
            <button
              type="button"
              disabled={safeStep === 0 || hopping || phase === 'CRASH_INCOMING'}
              onClick={handleCashout}
              className="flex-[0.46] rounded-2xl bg-gradient-to-b from-[#f6be57] to-[#e5a232] border-b-4 border-[#b87b16] text-white font-black text-[21px] shadow-[0_6px_16px_rgba(245,166,35,0.3)] active:scale-[0.97] active:border-b-0 disabled:opacity-55 transition flex flex-col items-center justify-center leading-tight"
            >
              <span>Cashout</span>
              {safeStep > 0 && (
                <span className="text-[11px] font-black text-amber-950/90 tabular-nums">
                  {fmtMoney(currentPayout)}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={hopping || phase === 'CRASH_INCOMING'}
              onClick={handleGo}
              className="flex-[0.54] rounded-2xl bg-gradient-to-b from-[#42c354] to-[#2ea43f] border-b-4 border-[#1d752a] text-white font-black text-[25px] tracking-wide shadow-[0_6px_18px_rgba(46,164,63,0.38)] active:scale-[0.97] active:border-b-0 disabled:opacity-70 transition grid place-items-center"
            >
              GO
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="h-[46px] rounded-xl bg-[#393d46] border border-white/8 px-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  sfx.click(soundOn);
                  setBet(10);
                }}
                className="h-8 px-4 rounded-lg bg-[#2c3037] text-white/90 text-xs font-black tracking-wide active:scale-95 transition"
              >
                MIN
              </button>
              <span className="text-[17px] font-black text-white tabular-nums">₹{bet}</span>
              <button
                type="button"
                onClick={() => {
                  sfx.click(soundOn);
                  setBet(Math.min(5000, Math.max(10, Math.floor(userBalance))));
                }}
                className="h-8 px-4 rounded-lg bg-[#2c3037] text-white/90 text-xs font-black tracking-wide active:scale-95 transition"
              >
                MAX
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {QUICK_CHIPS.map((c) => {
                const active = bet === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      sfx.click(soundOn);
                      setBet(c);
                    }}
                    className={`h-9 rounded-lg text-xs font-black flex items-center justify-center gap-1 tabular-nums transition active:scale-95 ${
                      active
                        ? 'bg-[#4f5562] ring-2 ring-[#3ab54a] text-white'
                        : 'bg-[#393d46] text-slate-200 hover:bg-[#434853]'
                    }`}
                  >
                    <span>{c}</span>
                    <span className="w-4 h-4 rounded-full bg-slate-500/70 text-[9px] grid place-items-center text-white">
                      ₹
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sfx.click(soundOn);
                  setDiffOpen((v) => !v);
                }}
                className="w-full h-10 rounded-xl bg-[#393d46] border border-white/8 px-3.5 flex items-center justify-between text-sm font-bold text-white active:scale-[0.99] transition"
              >
                <span>{difficulty}</span>
                <ChevronDown className={`w-4 h-4 text-slate-300 transition ${diffOpen ? 'rotate-180' : ''}`} />
              </button>
              {diffOpen && (
                <div className="absolute bottom-[46px] inset-x-0 rounded-xl bg-[#32363f] border border-white/15 shadow-2xl overflow-hidden z-40">
                  {(['Easy', 'Medium', 'Hard', 'Hardcore'] as DifficultyKey[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        sfx.click(soundOn);
                        setDifficulty(d);
                        setDiffOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-xs font-black flex items-center justify-between transition ${
                        difficulty === d
                          ? 'bg-[#3ab54a]/25 text-emerald-300'
                          : 'text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      <span>{d}</span>
                      <span className="text-[10px] opacity-75">
                        Starts {LANE_MULTIPLIERS[d][0].toFixed(2)}x
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handlePlay}
              disabled={phase !== 'IDLE'}
              className="w-full h-[52px] rounded-2xl bg-gradient-to-b from-[#42c354] to-[#2ea43f] border-b-4 border-[#1d752a] text-white font-black text-[19px] tracking-wide shadow-[0_8px_20px_rgba(46,164,63,0.36)] active:scale-[0.98] active:border-b-0 disabled:opacity-65 transition"
            >
              Play
            </button>
          </div>
        )}
      </div>

      {/* ==================== HAMBURGER MENU DRAWER ==================== */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-3xl bg-[#262a32] border border-white/15 shadow-2xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">Chicken Road 2</h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-black/30 p-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">Balance</span>
              <span className="text-sm font-black text-amber-300 tabular-nums">{fmtMoney(userBalance)}</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                className="flex-1 h-10 rounded-xl bg-white/10 text-xs font-black flex items-center justify-center gap-1.5"
              >
                {soundOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                {soundOn ? 'Sound ON' : 'Sound OFF'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onBack();
                }}
                className="flex-1 h-10 rounded-xl bg-amber-500/90 text-slate-950 text-xs font-black"
              >
                Lobby
              </button>
            </div>

            {history.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Recent Runs
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-lg bg-black/25 px-3 py-1.5 flex items-center justify-between text-xs font-bold"
                    >
                      <span className="text-slate-300">
                        {h.diff} · ₹{h.bet}
                      </span>
                      <span className={h.won ? 'text-emerald-400 font-black' : 'text-rose-400 font-black'}>
                        {h.won ? `${h.mult.toFixed(2)}x (+${fmtMoney(h.payout)})` : 'HIT'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChickenRoad2Game;
