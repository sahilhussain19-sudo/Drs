import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ChevronLeft,
  RotateCcw,
  HelpCircle,
  Volume2,
  VolumeX,
  X,
  Minus,
  Plus,
  Sparkles,
  ShieldAlert,
  PartyPopper,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

interface SpaceDiceGameProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
  onOpenAdmin?: () => void;
}

export type SpaceDiceSymbol =
  | 'astronaut'
  | 'alien'
  | 'earth'
  | 'saturn'
  | 'satellite'
  | 'wild';

interface PaylineDef {
  id: string;
  label: string;
  indices: [number, number, number];
}

interface WinningLine {
  paylineId: string;
  indices: [number, number, number];
  symbol: SpaceDiceSymbol;
  count: 2 | 3;
  multiplier: number;
}

interface SpinHistoryRow {
  id: string;
  bet: number;
  multiplier: number;
  payout: number;
  won: boolean;
  lineLabel: string;
  symbols: SpaceDiceSymbol[];
  ts: string;
}

const ALL_SYMBOLS: SpaceDiceSymbol[] = [
  'astronaut',
  'alien',
  'satellite',
  'saturn',
  'earth',
  'wild',
];

const SYMBOL_LABELS: Record<SpaceDiceSymbol, string> = {
  astronaut: 'Astronaut',
  alien: 'Alien',
  satellite: 'Satellite',
  saturn: 'Red Planet',
  earth: 'Earth',
  wild: 'WILD Portal',
};

const PAYOUT_3X: Record<SpaceDiceSymbol, number> = {
  wild: 25,
  astronaut: 12,
  alien: 8,
  satellite: 5,
  saturn: 3.5,
  earth: 2.5,
};

const PAYOUT_2X: Record<SpaceDiceSymbol, number> = {
  wild: 3,
  astronaut: 1.5,
  alien: 1.5,
  satellite: 1.2,
  saturn: 1.0,
  earth: 0.8,
};

// Classic 3x3 lines + signature video V-beams
const PAYLINES: PaylineDef[] = [
  { id: 'V_DEEP', label: 'V-Line', indices: [0, 7, 2] },
  { id: 'V_MID', label: 'Center V', indices: [0, 4, 2] },
  { id: 'INV_V', label: 'Peak ^', indices: [6, 1, 8] },
  { id: 'TOP', label: 'Top Row', indices: [0, 1, 2] },
  { id: 'MID', label: 'Middle Row', indices: [3, 4, 5] },
  { id: 'BOT', label: 'Bottom Row', indices: [6, 7, 8] },
  { id: 'DIAG_1', label: 'Diagonal \\', indices: [0, 4, 8] },
  { id: 'DIAG_2', label: 'Diagonal /', indices: [6, 4, 2] },
];

// Faces positioned as: Front=astronaut, Right=alien, Back=earth, Left=saturn, Top=satellite, Bottom=wild
const SYMBOL_BASE_ROT: Record<SpaceDiceSymbol, { rx: number; ry: number }> = {
  astronaut: { rx: 0, ry: 0 },
  alien: { rx: 0, ry: -90 },
  earth: { rx: 0, ry: 180 },
  saturn: { rx: 0, ry: 90 },
  satellite: { rx: -90, ry: 0 },
  wild: { rx: 90, ry: 0 },
};

const BET_STEPS = [5, 10, 20, 50, 100, 200, 500, 1000];
const HISTORY_KEY = 'ggb_space_dice_history_v1';

// Exact opening frame mirroring video 00:00-00:02
const INITIAL_GRID: SpaceDiceSymbol[] = [
  'astronaut', 'alien', 'astronaut',
  'saturn', 'satellite', 'satellite',
  'alien', 'satellite', 'astronaut',
];

const INITIAL_WIN_LINE: WinningLine = {
  paylineId: 'V_DEEP',
  indices: [0, 7, 2],
  symbol: 'astronaut',
  count: 2,
  multiplier: 1.5,
};

function fmtMoney(n: number): string {
  const isWhole = Math.abs(n - Math.round(n)) < 0.005;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  })}`;
}

function fmtMult(m: number): string {
  return Number.isInteger(m) ? `X${m}` : `X${m.toFixed(1)}`;
}

// Compute SVG center coordinate inside 300x300 viewBox for cell index 0..8
function cellCenter(idx: number): { x: number; y: number } {
  const col = idx % 3;
  const row = Math.floor(idx / 3);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function evaluateBoard(grid: SpaceDiceSymbol[]): WinningLine[] {
  const wins: WinningLine[] = [];

  for (const line of PAYLINES) {
    const syms = line.indices.map(i => grid[i]);
    const wilds = syms.filter(s => s === 'wild').length;
    const nonWilds = syms.filter(s => s !== 'wild');

    if (wilds === 3) {
      wins.push({
        paylineId: line.id,
        indices: line.indices,
        symbol: 'wild',
        count: 3,
        multiplier: PAYOUT_3X.wild,
      });
      continue;
    }

    const uniqueNonWild = Array.from(new Set(nonWilds));
    if (uniqueNonWild.length === 1 && nonWilds.length + wilds === 3) {
      const target = uniqueNonWild[0];
      wins.push({
        paylineId: line.id,
        indices: line.indices,
        symbol: target,
        count: 3,
        multiplier: PAYOUT_3X[target],
      });
      continue;
    }

    if (line.id === 'V_DEEP' || line.id === 'V_MID' || line.id === 'MID' || line.id === 'TOP' || line.id === 'BOT') {
      if (wilds === 2) {
        wins.push({
          paylineId: line.id,
          indices: line.indices,
          symbol: 'wild',
          count: 2,
          multiplier: PAYOUT_2X.wild,
        });
      } else if (wilds === 1) {
        const target = nonWilds[0];
        if (target && line.id === 'V_DEEP') {
          wins.push({
            paylineId: line.id,
            indices: line.indices,
            symbol: target,
            count: 2,
            multiplier: PAYOUT_2X[target],
          });
        }
      } else if (syms[0] === syms[2] && (line.id === 'V_DEEP' || line.id === 'V_MID')) {
        const target = syms[0];
        wins.push({
          paylineId: line.id,
          indices: line.indices,
          symbol: target,
          count: 2,
          multiplier: PAYOUT_2X[target],
        });
      }
    }
  }

  wins.sort((a, b) => b.multiplier - a.multiplier);
  return wins;
}

function generateLosingBoard(): SpaceDiceSymbol[] {
  const pool: SpaceDiceSymbol[] = ['astronaut', 'alien', 'satellite', 'saturn', 'earth'];
  for (let attempt = 0; attempt < 60; attempt++) {
    const grid = Array.from({ length: 9 }, () => randomItem(pool));
    if (evaluateBoard(grid).length === 0) return grid;
  }
  return [
    'earth', 'saturn', 'alien',
    'satellite', 'astronaut', 'earth',
    'saturn', 'alien', 'satellite',
  ];
}

function generateWinningBoard(bigWin: boolean): { grid: SpaceDiceSymbol[]; winLine: WinningLine } {
  const baseGrid = generateLosingBoard();
  const chosenLine = bigWin
    ? randomItem<PaylineDef>([PAYLINES[0], PAYLINES[1], PAYLINES[3], PAYLINES[4], PAYLINES[6], PAYLINES[7]])
    : randomItem<PaylineDef>([PAYLINES[0], PAYLINES[1]]);

  if (bigWin) {
    const sym = randomItem<SpaceDiceSymbol>(['astronaut', 'alien', 'satellite', 'saturn', 'earth', 'wild']);
    const [a, b, c] = chosenLine.indices;
    baseGrid[a] = sym;
    baseGrid[b] = Math.random() < 0.25 && sym !== 'wild' ? 'wild' : sym;
    baseGrid[c] = sym;
  } else {
    const sym = randomItem<SpaceDiceSymbol>(['astronaut', 'alien', 'satellite', 'saturn']);
    const [a, b, c] = chosenLine.indices;
    const fillerPool = ALL_SYMBOLS.filter(s => s !== sym && s !== 'wild');
    baseGrid[a] = sym;
    baseGrid[c] = sym;
    baseGrid[b] = randomItem(fillerPool);
  }

  const wins = evaluateBoard(baseGrid);
  if (wins.length > 0) {
    return { grid: baseGrid, winLine: wins[0] };
  }
  return { grid: [...INITIAL_GRID], winLine: INITIAL_WIN_LINE };
}

// Synthesized Web Audio SFX matching reference marble/ivory dice clatter & win chime
const spaceDiceAudio = {
  ctx: null as AudioContext | null,
  enabled: true,
  ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  },
  tone(freq: number, dur: number, type: OscillatorType = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(gainVal, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // ignore
    }
  },
  click() {
    this.tone(620, 0.04, 'triangle', 0.055);
  },
  spinStart() {
    this.tone(280, 0.08, 'sine', 0.065);
    this.tone(480, 0.09, 'triangle', 0.05, 0.035);
  },
  rattleTick(step: number) {
    const base = 180 + (step % 5) * 48 + Math.random() * 42;
    this.tone(base, 0.03, 'square', 0.024);
    this.tone(base * 2.5, 0.024, 'triangle', 0.02);
  },
  colLand(colIdx: number) {
    const pitch = [165, 205, 250][colIdx] ?? 200;
    this.tone(pitch, 0.08, 'triangle', 0.1);
    this.tone(pitch * 3.2, 0.036, 'sine', 0.045);
  },
  win(isBig: boolean) {
    const notes = isBig ? [523, 659, 784, 987, 1175] : [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      this.tone(f, 0.24, 'triangle', isBig ? 0.105 : 0.09, i * 0.062);
      this.tone(f * 1.5, 0.18, 'sine', 0.04, i * 0.062 + 0.02);
    });
  },
  lose() {
    this.tone(240, 0.11, 'sine', 0.042);
    this.tone(182, 0.18, 'triangle', 0.035, 0.07);
  },
};

/* ==================== 6 VIDEO-FAITHFUL BOLD SPACE SYMBOLS ==================== */
const SymbolSvg: React.FC<{ symbol: SpaceDiceSymbol }> = React.memo(({ symbol }) => {
  switch (symbol) {
    case 'astronaut':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <radialGradient id="sdAstroHelm" cx="32%" cy="26%" r="74%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="68%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </radialGradient>
            <radialGradient id="sdAstroFace" cx="44%" cy="38%" r="62%">
              <stop offset="0%" stopColor="#ffebd2" />
              <stop offset="100%" stopColor="#eab082" />
            </radialGradient>
          </defs>
          {/* Broad white spacesuit shoulders */}
          <path d="M9 59c2.5-11 10-16 23-16s20.5 5 23 16z" fill="#e2e8f0" stroke="#334155" strokeWidth="1.8" />
          <path d="M21 47l11 9 11-9" fill="#f59e0b" />
          <path d="M13 54l9-3 3 8h-10z" fill="#38bdf8" opacity="0.82" />
          <rect x="27" y="51" width="10" height="5.5" rx="1.6" fill="#0f172a" />
          <circle cx="30" cy="53.7" r="1.1" fill="#38bdf8" />
          <circle cx="34" cy="53.7" r="1.1" fill="#facc15" />
          {/* Glossy round space helmet */}
          <circle cx="32" cy="27.5" r="20.5" fill="url(#sdAstroHelm)" stroke="#334155" strokeWidth="1.8" />
          {/* Thick gold neck ring */}
          <ellipse cx="32" cy="45" rx="13.5" ry="3.8" fill="#eab308" stroke="#713f12" strokeWidth="1.4" />
          {/* Inner dark visor cavity */}
          <ellipse cx="32.5" cy="27.5" rx="14.6" ry="13.2" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.6" />
          {/* Smiling cartoon astronaut face (tilted subtly right like video!) */}
          <ellipse cx="33" cy="29" rx="12.2" ry="10.8" fill="url(#sdAstroFace)" />
          {/* Golden-brown hair swoop */}
          <path d="M21.5 26c1.5-8.6 9-11.8 18-8.8 3.6 1.2 5.4 4.2 5.4 7.8-3.8-2.8-8.6-4.2-14-3.3-3.6.6-6.8 2.1-9.4 4.3z" fill="#b45309" />
          <path d="M24 23.2c2.2-4.8 7.5-7 13.8-5.1" fill="none" stroke="#fde047" strokeWidth="1.5" strokeLinecap="round" />
          {/* Expressive eyes */}
          <circle cx="29" cy="29.4" r="2.1" fill="#0f172a" />
          <circle cx="38" cy="29.4" r="2.1" fill="#0f172a" />
          <circle cx="29.6" cy="28.7" r="0.7" fill="#fff" />
          <circle cx="38.6" cy="28.7" r="0.7" fill="#fff" />
          {/* Rosy cheeks & warm smile */}
          <ellipse cx="25.6" cy="33" rx="2.3" ry="1.3" fill="#fb7185" opacity="0.58" />
          <ellipse cx="41" cy="33" rx="2.3" ry="1.3" fill="#fb7185" opacity="0.58" />
          <path d="M29.8 34.4c2.4 2.4 5.8 2.4 8 0" fill="none" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
          {/* Curved glass dome specular shine */}
          <path d="M18.5 20.5c3-5.2 7.5-7.4 11.5-8" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'alien':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <radialGradient id="sdAlienSkin" cx="38%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#a3e635" />
              <stop offset="48%" stopColor="#22c55e" />
              <stop offset="86%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#052e16" />
            </radialGradient>
            <linearGradient id="sdAlienSuit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          {/* Futuristic dark gunmetal armored shoulders & neck ring (no antennae — exact video silhouette!) */}
          <path d="M8 59c2.8-12 10.5-18 24-18s21.2 6 24 18z" fill="url(#sdAlienSuit)" stroke="#020617" strokeWidth="1.9" />
          <path d="M17 45c4.5 5 10 7.5 15 7.5S42.5 50 47 45" fill="none" stroke="#94a3b8" strokeWidth="2" />
          <path d="M23 50l9 7 9-7" fill="none" stroke="#22c55e" strokeWidth="1.5" opacity="0.8" />
          <circle cx="32" cy="54.5" r="2.2" fill="#4ade80" stroke="#052e16" strokeWidth="1" />
          {/* Sleek sculpted bald emerald alien cranium */}
          <path
            d="M32 7c13.5 0 20.5 8.8 19 20.6C49.7 39.2 41 47.6 32 47.6S14.3 39.2 13 27.6C11.5 15.8 18.5 7 32 7z"
            fill="url(#sdAlienSkin)"
            stroke="#052e16"
            strokeWidth="1.9"
          />
          {/* Subtle forehead highlight & brow ridge */}
          <ellipse cx="26" cy="14.5" rx="7" ry="3.2" transform="rotate(-14 26 14.5)" fill="rgba(217,249,157,0.34)" />
          <path d="M18 22.5c5.5-2.5 9.5-.8 14 2 4.5-2.8 8.5-4.5 14-2" fill="none" stroke="#14532d" strokeWidth="1.4" opacity="0.55" />
          {/* Large iconic glossy black almond eyes */}
          <ellipse cx="23.5" cy="28.8" rx="6.8" ry="8.4" transform="rotate(-22 23.5 28.8)" fill="#020617" stroke="#052e16" strokeWidth="0.9" />
          <ellipse cx="40.5" cy="28.8" rx="6.8" ry="8.4" transform="rotate(22 40.5 28.8)" fill="#020617" stroke="#052e16" strokeWidth="0.9" />
          {/* Eye specular reflections */}
          <ellipse cx="22" cy="25.2" rx="2" ry="3" transform="rotate(-22 22 25.2)" fill="rgba(255,255,255,0.82)" />
          <ellipse cx="39" cy="25.2" rx="2" ry="3" transform="rotate(22 39 25.2)" fill="rgba(255,255,255,0.82)" />
          <circle cx="25.8" cy="32.2" r="1" fill="rgba(167,243,208,0.45)" />
          <circle cx="42.8" cy="32.2" r="1" fill="rgba(167,243,208,0.45)" />
          {/* Minimal nostrils & knowing mouth */}
          <circle cx="29.8" cy="37.8" r="1" fill="#052e16" />
          <circle cx="34.2" cy="37.8" r="1" fill="#052e16" />
          <path d="M26.5 42c3.5 1.8 7.5 1.6 11-0.6" fill="none" stroke="#052e16" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'earth':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <radialGradient id="sdEarthOcean" cx="32%" cy="28%" r="74%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="45%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </radialGradient>
            <clipPath id="sdEarthClip">
              <circle cx="32" cy="32" r="23.5" />
            </clipPath>
          </defs>
          <circle cx="32" cy="32" r="25.5" fill="rgba(56,189,248,0.28)" />
          <circle cx="32" cy="32" r="23.5" fill="url(#sdEarthOcean)" stroke="#1e40af" strokeWidth="1.5" />
          <g clipPath="url(#sdEarthClip)">
            <path d="M10 20c5-4.5 12-3 14 2.5 1.6 4-2.2 8-4.5 11.2s-4 9.5-7 11l-5-7z" fill="#22c55e" stroke="#15803d" strokeWidth="1" />
            <path d="M31 13c7-3 18 1.5 20 9 1.6 5.5-3.4 10-8.5 11.2-2.2 4.5-4.5 12-10 13.5-3.5-3.5-1.5-9 0-13.5-3.5-3.2-6.5-6.5-4.5-12 1-3.2 2-5.8 3-8.2z" fill="#16a34a" stroke="#14532d" strokeWidth="1" />
            <path d="M41 44c5-1 10 1.2 11 5.5l-8 5.5-5.5-4.5z" fill="#4ade80" />
            {/* Crisp drifting clouds */}
            <path d="M12 28c6-2.2 13 0 18-2.2" fill="none" stroke="rgba(255,255,255,0.78)" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M28 40c7-1.6 14 0 21-1.6" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M24 18c5-1.2 9 0 12.5 1.2" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="2.1" strokeLinecap="round" />
          </g>
          <ellipse cx="22.5" cy="20.5" rx="8" ry="4.2" transform="rotate(-32 22.5 20.5)" fill="rgba(255,255,255,0.38)" />
        </svg>
      );

    case 'saturn':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <radialGradient id="sdRedPlanet" cx="32%" cy="28%" r="74%">
              <stop offset="0%" stopColor="#fed7aa" />
              <stop offset="32%" stopColor="#f97316" />
              <stop offset="70%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
            <linearGradient id="sdPlanetRing" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fef9c3" />
            </linearGradient>
          </defs>
          <g transform="rotate(-26 32 32)">
            <path d="M3 32a29 9.5 0 0 1 58 0" fill="none" stroke="url(#sdPlanetRing)" strokeWidth="5.8" opacity="0.72" />
          </g>
          <circle cx="32" cy="32" r="18" fill="url(#sdRedPlanet)" stroke="#7f1d1d" strokeWidth="1.4" />
          <path d="M16 26.5c7 2.8 25 2.8 32 0" fill="none" stroke="rgba(255,237,213,0.48)" strokeWidth="2.8" />
          <path d="M17.5 38c7 2.2 22 2.2 29 0" fill="none" stroke="rgba(127,29,29,0.52)" strokeWidth="3" />
          <g transform="rotate(-26 32 32)">
            <path d="M3 32a29 9.5 0 0 0 58 0" fill="none" stroke="url(#sdPlanetRing)" strokeWidth="6.4" strokeLinecap="round" />
            <path d="M7.5 32.8a24.5 6.8 0 0 0 49 0" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" />
          </g>
        </svg>
      );

    case 'satellite':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <linearGradient id="sdSolar" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="52%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="sdBodyMetal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="55%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>
          <g transform="rotate(-34 32 32)">
            {/* Wide bold solar panel wings stretching edge-to-edge */}
            <rect x="2" y="23" width="19" height="18" rx="2.2" fill="url(#sdSolar)" stroke="#0f172a" strokeWidth="1.6" />
            <line x1="8.3" y1="23" x2="8.3" y2="41" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />
            <line x1="14.6" y1="23" x2="14.6" y2="41" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />
            <line x1="2" y1="32" x2="21" y2="32" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />

            <rect x="43" y="23" width="19" height="18" rx="2.2" fill="url(#sdSolar)" stroke="#0f172a" strokeWidth="1.6" />
            <line x1="49.3" y1="23" x2="49.3" y2="41" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />
            <line x1="55.6" y1="23" x2="55.6" y2="41" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />
            <line x1="43" y1="32" x2="62" y2="32" stroke="#bae6fd" strokeWidth="1" opacity="0.78" />

            <line x1="21" y1="32" x2="25" y2="32" stroke="#334155" strokeWidth="3.6" />
            <line x1="39" y1="32" x2="43" y2="32" stroke="#334155" strokeWidth="3.6" />

            <rect x="24" y="19" width="16" height="26" rx="3.4" fill="url(#sdBodyMetal)" stroke="#1e293b" strokeWidth="1.8" />
            <rect x="26.5" y="23.5" width="11" height="9.5" rx="1.6" fill="#facc15" stroke="#854d0e" strokeWidth="1.1" />
            <path d="M26 45c3 6.2 9 6.2 12 0z" fill="#e2e8f0" stroke="#334155" strokeWidth="1.4" />
            <line x1="32" y1="49.5" x2="32" y2="55" stroke="#334155" strokeWidth="1.8" />
            <circle cx="32" cy="56" r="2.6" fill="#facc15" stroke="#854d0e" strokeWidth="0.9" />
            <circle cx="32" cy="15.5" r="3.2" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
          </g>
        </svg>
      );

    case 'wild':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <radialGradient id="sdVortexGlow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#020617" />
              <stop offset="30%" stopColor="#082f49" />
              <stop offset="56%" stopColor="#0284c7" />
              <stop offset="78%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </radialGradient>
            <path id="sdWildArcPath" d="M 11 36 A 22 22 0 0 0 53 36" />
          </defs>
          {/* Swirling glowing electric-cyan cosmic vortex portal (exact video feel — zero clunky box!) */}
          <circle cx="32" cy="31" r="25" fill="url(#sdVortexGlow)" stroke="#38bdf8" strokeWidth="2.2" />
          <path d="M12 24a21 21 0 0 1 36-7" fill="none" stroke="#e0f2fe" strokeWidth="3.2" strokeLinecap="round" opacity="0.9" />
          <path d="M51 37a21 21 0 0 1-34 9" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
          <path d="M18 29a14 14 0 0 1 25-7" fill="none" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="31" r="10" fill="#020617" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="22" cy="15" r="1.6" fill="#ffffff" />
          <circle cx="46" cy="19" r="1.3" fill="#fde047" />
          <circle cx="17" cy="38" r="1.4" fill="#bae6fd" />
          {/* Curved glowing white/gold WILD ribbon tucked cleanly inside the bottom portal ring */}
          <path d="M12 40a23 23 0 0 0 40 0" fill="none" stroke="#0f172a" strokeWidth="11" strokeLinecap="round" opacity="0.9" />
          <path d="M12 40a23 23 0 0 0 40 0" fill="none" stroke="#facc15" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
          <text
            fill="#fef08a"
            fontSize="11.5"
            fontWeight="900"
            letterSpacing="2.4"
            fontFamily="JetBrains Mono, monospace"
          >
            <textPath href="#sdWildArcPath" startOffset="50%" textAnchor="middle">
              WILD
            </textPath>
          </text>
        </svg>
      );
  }
});

/* ==================== THICK 3D DIRECTIONALLY-LIT IVORY-GOLD CUBE ==================== */
const DICE_SIZE = 72;
const DICE_HALF = DICE_SIZE / 2;

const DiceFaceTile: React.FC<{
  symbol: SpaceDiceSymbol;
  transform: string;
  shade: string;
}> = React.memo(({ symbol, transform, shade }) => (
  <div
    className="absolute inset-0 rounded-[12px] p-[3.5px] flex items-center justify-center overflow-hidden"
    style={{
      transform,
      backfaceVisibility: 'hidden',
      WebkitBackfaceVisibility: 'hidden',
      background: shade,
      boxShadow:
        'inset 0 0 0 2px #cfa024, inset 0 0 0 3.2px #fef08a, inset 0 -5px 8px rgba(78, 56, 12, 0.3)',
    }}
  >
    <div className="w-full h-full rounded-[8px] border-[1.5px] border-[#c89620]/85 bg-gradient-to-b from-white via-[#faf7ef] to-[#ede5d2] p-[2px] flex items-center justify-center shadow-inner">
      <SymbolSvg symbol={symbol} />
    </div>
  </div>
));

interface Dice3DCubeProps {
  cubeRef: (el: HTMLDivElement | null) => void;
  rx: number;
  ry: number;
  justLanded: boolean;
  dimmed: boolean;
  highlighted: boolean;
}

const Dice3DCube: React.FC<Dice3DCubeProps> = React.memo(
  ({ cubeRef, rx, ry, justLanded, dimmed, highlighted }) => (
    <div
      className={`relative flex items-center justify-center ${
        justLanded ? 'sd-cube-land' : ''
      }`}
      style={{
        width: DICE_SIZE,
        height: DICE_SIZE,
        perspective: 720,
        filter: dimmed
          ? 'brightness(0.54) saturate(0.7)'
          : highlighted
            ? 'brightness(1.12) drop-shadow(0 0 15px rgba(250, 204, 21, 0.78))'
            : undefined,
      }}
    >
      <div
        ref={cubeRef}
        className="relative w-full h-full will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: `translateZ(-${DICE_HALF}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)`,
        }}
      >
        {/* Directional ivory lighting across faces makes tumbling blocks unmistakably solid 3D */}
        <DiceFaceTile
          symbol="astronaut"
          transform={`translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #ffffff 0%, #f6f2e8 58%, #dfd7c2 100%)"
        />
        <DiceFaceTile
          symbol="alien"
          transform={`rotateY(90deg) translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #f3efe4 0%, #dfd7c4 62%, #c9bfa7 100%)"
        />
        <DiceFaceTile
          symbol="earth"
          transform={`rotateY(180deg) translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #f5f1e7 0%, #e4dcc9 62%, #cec4ae 100%)"
        />
        <DiceFaceTile
          symbol="saturn"
          transform={`rotateY(-90deg) translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #eeeae0 0%, #d8cfb9 62%, #c2b79e 100%)"
        />
        <DiceFaceTile
          symbol="satellite"
          transform={`rotateX(90deg) translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #ffffff 0%, #f8f5ec 58%, #e5decb 100%)"
        />
        <DiceFaceTile
          symbol="wild"
          transform={`rotateX(-90deg) translateZ(${DICE_HALF}px)`}
          shade="linear-gradient(145deg, #e7e1d3 0%, #cfc6b1 64%, #b5ab94 100%)"
        />
      </div>
    </div>
  )
);

const StarSparkle: React.FC<{ className?: string; delay?: string }> = ({ className = '', delay = '0s' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={`sd-twinkle pointer-events-none ${className}`}
    style={{ animationDelay: delay }}
  >
    <path d="M12 0L14.6 9.4L24 12L14.6 14.6L12 24L9.4 14.6L0 12L9.4 9.4L12 0Z" />
  </svg>
);

export const SpaceDiceGame: React.FC<SpaceDiceGameProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
  onOpenAdmin,
}) => {
  const [grid, setGrid] = useState<SpaceDiceSymbol[]>(INITIAL_GRID);
  const [rotations, setRotations] = useState<Array<{ rx: number; ry: number }>>(() =>
    INITIAL_GRID.map(sym => ({ ...SYMBOL_BASE_ROT[sym] }))
  );
  const [landedCols, setLandedCols] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [isSpinning, setIsSpinning] = useState(false);

  const [betIndex, setBetIndex] = useState(1); // default ₹10
  const [autoSpin, setAutoSpin] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [winBannerDismissed, setWinBannerDismissed] = useState(false);

  const [winningLines, setWinningLines] = useState<WinningLine[]>([INITIAL_WIN_LINE]);
  const [lastOutcome, setLastOutcome] = useState<{
    won: boolean;
    multiplier: number;
    payout: number;
    isPreview?: boolean;
  } | null>({ won: true, multiplier: 1.5, payout: 15, isPreview: true });

  const [history, setHistory] = useState<SpinHistoryRow[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 20);
      }
    } catch {
      // ignore
    }
    return [];
  });

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rattleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinLockRef = useRef(false);
  const rafRef = useRef<number>(0);
  const cubeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curAnglesRef = useRef<Array<{ rx: number; ry: number }>>(
    INITIAL_GRID.map(sym => ({ ...SYMBOL_BASE_ROT[sym] }))
  );

  const bet = BET_STEPS[betIndex] ?? 10;
  const sdCfg = gameEngine.spaceDiceAdmin;
  const totalRollMs = Math.max(820, Math.min(1450, (sdCfg.rollDurationMs || 1380) - 300));

  const winningIndexSet = useMemo(() => {
    const set = new Set<number>();
    if (!isSpinning) {
      winningLines.forEach(w => w.indices.forEach(i => set.add(i)));
    }
    return set;
  }, [winningLines, isSpinning]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(t => clearTimeout(t));
    timersRef.current = [];
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (rattleRef.current) {
      clearInterval(rattleRef.current);
      rattleRef.current = null;
    }
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    spaceDiceAudio.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const triggerSpin = useCallback(() => {
    if (spinLockRef.current) return;
    if (!gameEngine.spaceDiceAdmin.enabled) return;

    if (userBalance < bet) {
      setAutoSpin(false);
      onOpenWallet();
      return;
    }

    spinLockRef.current = true;
    clearTimers();
    setIsSpinning(true);
    setWinBannerDismissed(false);
    setWinningLines([]);
    setLastOutcome(null);
    setLandedCols([false, false, false]);
    cubeRefs.current.forEach(el => {
      el?.parentElement?.classList.remove('sd-cube-land');
    });
    spaceDiceAudio.spinStart();

    gameEngine.adjustUserBalance(-bet);
    gameEngine.recordGameWager('spacedice', bet);

    const intent = gameEngine.resolveSpaceDiceIntent();
    const maxCap = Math.max(1, gameEngine.spaceDiceAdmin.maxMultiplierCap || 25);

    let nextGrid: SpaceDiceSymbol[];
    let nextWins: WinningLine[] = [];
    if (intent === 'LOSE') {
      nextGrid = generateLosingBoard();
      nextWins = [];
    } else {
      const built = generateWinningBoard(intent === 'BIG_WIN');
      nextGrid = built.grid;
      nextWins = evaluateBoard(nextGrid);
      if (nextWins.length === 0) nextWins = [built.winLine];
    }

    setGrid(nextGrid);

    const finishSpinResult = () => {
      if (rattleRef.current) {
        clearInterval(rattleRef.current);
        rattleRef.current = null;
      }
      const settled = nextGrid.map(sym => ({ ...SYMBOL_BASE_ROT[sym] }));
      curAnglesRef.current = settled;
      setRotations(settled);
      setIsSpinning(false);
      spinLockRef.current = false;

      timersRef.current.push(setTimeout(() => setLandedCols([false, false, false]), 280));

      const topWin = nextWins[0] ?? null;
      if (topWin) {
        const mult = Math.min(maxCap, topWin.multiplier);
        const payout = Math.round(bet * mult * 100) / 100;
        setWinningLines([topWin]);
        setLastOutcome({ won: true, multiplier: mult, payout });
        gameEngine.adjustUserBalance(payout);
        gameEngine.recordGameWin('spacedice', payout);
        spaceDiceAudio.win(mult >= 3);

        const row: SpinHistoryRow = {
          id: `sd_${Date.now()}`,
          bet,
          multiplier: mult,
          payout,
          won: true,
          lineLabel: PAYLINES.find(p => p.id === topWin.paylineId)?.label ?? 'Line',
          symbols: topWin.indices.map(i => nextGrid[i]),
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setHistory(prev => {
          const next = [row, ...prev].slice(0, 20);
          try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      } else {
        setWinningLines([]);
        setLastOutcome({ won: false, multiplier: 0, payout: 0 });
        gameEngine.recordGameLoss('spacedice');
        spaceDiceAudio.lose();

        const row: SpinHistoryRow = {
          id: `sd_${Date.now()}`,
          bet,
          multiplier: 0,
          payout: 0,
          won: false,
          lineLabel: 'No match',
          symbols: [nextGrid[0], nextGrid[4], nextGrid[8]],
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setHistory(prev => {
          const next = [row, ...prev].slice(0, 20);
          try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    };

    // Respect reduced motion preference
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      nextGrid.forEach((sym, i) => {
        const el = cubeRefs.current[i];
        const t = SYMBOL_BASE_ROT[sym];
        if (el) {
          el.style.transform = `translateZ(-${DICE_HALF}px) rotateX(${t.rx}deg) rotateY(${t.ry}deg) rotateZ(0deg)`;
        }
      });
      timersRef.current.push(setTimeout(finishSpinResult, 220));
      return;
    }

    let tick = 0;
    rattleRef.current = setInterval(() => {
      spaceDiceAudio.rattleTick(tick++);
    }, 78);

    // Zero-rerender 60/120fps forward-only silky momentum roll:
    // - Instant velocity takeoff + long magnetic ease-out deceleration (no sluggish zero-speed lag)
    // - Pure forward angular delta (zero mid-spin reversal or corkscrew wobble)
    // - Left -> Middle -> Right crisp cascading wave (0/45/90ms)
    // - Landing bounce toggles directly on DOM class to avoid mid-spin React re-renders
    const startAngles = curAnglesRef.current.map(a => ({ ...a }));
    const colStartMs: [number, number, number] = [0, 45, 90];
    const colDurMs: [number, number, number] = [
      Math.round(totalRollMs * 0.72),
      Math.round(totalRollMs * 0.81),
      Math.round(totalRollMs * 0.9),
    ];
    const colEndMs: [number, number, number] = [
      colStartMs[0] + colDurMs[0],
      colStartMs[1] + colDurMs[1],
      colStartMs[2] + colDurMs[2],
    ];
    const colDone: [boolean, boolean, boolean] = [false, false, false];
    const colTurns: Array<{ tx: number; ty: number; zTilt: number }> = [
      { tx: 1, ty: 2, zTilt: 14 },
      { tx: -1, ty: 2, zTilt: -14 },
      { tx: 1, ty: -2, zTilt: 14 },
    ];

    const forwardDelta = (from: number, targetBase: number, dir: number): number => {
      const mod = 360;
      if (dir >= 0) {
        return (((targetBase - from) % mod) + mod) % mod;
      }
      return -((((from - targetBase) % mod) + mod) % mod);
    };

    const plan = nextGrid.map((sym, i) => {
      const col = i % 3;
      const s = startAngles[i];
      const t = SYMBOL_BASE_ROT[sym];
      const turns = colTurns[col];
      const dx = forwardDelta(s.rx, t.rx, turns.tx);
      const dy = forwardDelta(s.ry, t.ry, turns.ty);
      return {
        sx: s.rx,
        sy: s.ry,
        endX: s.rx + turns.tx * 360 + dx,
        endY: s.ry + turns.ty * 360 + dy,
        zTilt: turns.zTilt,
        finalRx: t.rx,
        finalRy: t.ry,
      };
    });

    const startTime = performance.now();

    const stepFrame = (now: number) => {
      const elapsed = now - startTime;

      for (let col = 0; col < 3; col++) {
        const localT = elapsed - colStartMs[col];
        if (localT <= 0) continue;

        const dur = colDurMs[col];
        if (localT >= dur) {
          if (!colDone[col]) {
            colDone[col] = true;
            spaceDiceAudio.colLand(col);
            for (let r = 0; r < 3; r++) {
              const i = r * 3 + col;
              const pl = plan[i];
              const el = cubeRefs.current[i];
              if (el) {
                el.style.transform = `translateZ(-${DICE_HALF}px) rotateX(${pl.finalRx}deg) rotateY(${pl.finalRy}deg) rotateZ(0deg)`;
                const parent = el.parentElement;
                if (parent) {
                  parent.classList.remove('sd-cube-land');
                  void parent.offsetWidth;
                  parent.classList.add('sd-cube-land');
                }
              }
            }
          }
          continue;
        }

        // Smooth cubic/quartic ease-out: snappy immediate glide -> long silky settle into final face
        const p = localT / dur;
        const u = 1 - Math.pow(1 - p, 3.2);
        const zWave = Math.sin(Math.PI * p);

        for (let r = 0; r < 3; r++) {
          const i = r * 3 + col;
          const pl = plan[i];
          const rx = pl.sx + (pl.endX - pl.sx) * u;
          const ry = pl.sy + (pl.endY - pl.sy) * u;
          const rz = pl.zTilt * zWave;
          const el = cubeRefs.current[i];
          if (el) {
            el.style.transform = `translateZ(-${DICE_HALF}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
          }
        }
      }

      if (elapsed < colEndMs[2]) {
        rafRef.current = requestAnimationFrame(stepFrame);
      } else {
        rafRef.current = 0;
        cubeRefs.current.forEach(el => {
          el?.parentElement?.classList.remove('sd-cube-land');
        });
        finishSpinResult();
      }
    };

    rafRef.current = requestAnimationFrame(stepFrame);
  }, [bet, totalRollMs, clearTimers, onOpenWallet, userBalance]);

  useEffect(() => {
    if (!autoSpin || isSpinning || spinLockRef.current) return;
    if (userBalance < bet) {
      setAutoSpin(false);
      return;
    }
    const delay = lastOutcome?.won ? 1600 : 950;
    autoTimerRef.current = setTimeout(() => {
      if (autoSpin && !spinLockRef.current) {
        triggerSpin();
      }
    }, delay);
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [autoSpin, isSpinning, lastOutcome, userBalance, bet, triggerSpin]);

  if (!sdCfg.enabled) {
    return (
      <div className="h-[100dvh] bg-[#07091b] text-slate-100 flex flex-col overflow-hidden">
        <div className="px-3 py-2.5 bg-[#10132a] border-b border-amber-400/25 flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 text-amber-300" />
            <span>Back</span>
          </button>
          {onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              className="px-2.5 py-1 rounded-lg bg-rose-600/25 text-rose-300 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
            >
              Admin
            </button>
          )}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 text-2xl font-black">
            !
          </div>
          <h2 className="text-lg font-display font-black">Space Dice Under Maintenance</h2>
          <p className="text-xs text-slate-400 max-w-[260px]">
            Admin ne Space Dice ko temporarily pause kiya hai. Lobby par wapas jayein ya Admin Panel se LIVE karein.
          </p>
          <button
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  const showBigWinBanner = !isSpinning && lastOutcome?.won && !winBannerDismissed;

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] overflow-hidden relative flex flex-col justify-between px-3 pt-2.5 pb-3 select-none text-white"
      style={{
        background:
          'radial-gradient(circle at 50% 44%, #1d1546 0%, #0d0b28 52%, #050614 100%)',
      }}
    >
      {/* Cosmic Nebulas, Stars & Floating Corner Gold Coins */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-indigo-600/22 blur-3xl" />
        <div className="absolute bottom-8 -left-16 w-60 h-60 rounded-full bg-purple-700/22 blur-3xl" />
        <div className="absolute top-[42%] left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-blue-500/14 blur-3xl" />

        <div className="sd-coin-drift absolute top-[62px] right-2 w-10 h-10 rounded-full bg-gradient-to-br from-amber-200 via-yellow-500 to-amber-800 border-2 border-yellow-100/75 shadow-[0_0_16px_rgba(250,204,21,0.5)] opacity-65 flex items-center justify-center text-[13px] font-black text-amber-950">
          ₹
        </div>
        <div
          className="sd-coin-drift absolute bottom-[150px] left-1.5 w-8 h-8 rounded-full bg-gradient-to-br from-amber-200 via-yellow-500 to-amber-800 border border-yellow-100/65 shadow-[0_0_12px_rgba(250,204,21,0.38)] opacity-50 flex items-center justify-center text-[10px] font-black text-amber-950"
          style={{ animationDelay: '1.6s' }}
        >
          ₹
        </div>
        <div
          className="sd-coin-drift absolute bottom-[40px] right-3 w-9 h-9 rounded-full bg-gradient-to-br from-amber-200 via-yellow-500 to-amber-800 border border-yellow-100/65 shadow-[0_0_14px_rgba(250,204,21,0.42)] opacity-45"
          style={{ animationDelay: '2.8s' }}
        />

        <StarSparkle className="absolute top-12 left-7 w-3 h-3 text-amber-200/80" delay="0.2s" />
        <StarSparkle className="absolute top-24 right-14 w-2.5 h-2.5 text-cyan-200/75" delay="1.1s" />
        <StarSparkle className="absolute top-[52%] left-4 w-2.5 h-2.5 text-purple-200/70" delay="0.7s" />
        <StarSparkle className="absolute bottom-28 right-8 w-3.5 h-3.5 text-amber-200/75" delay="1.9s" />
        <StarSparkle className="absolute bottom-14 left-12 w-2.5 h-2.5 text-white/60" delay="2.3s" />
      </div>

      {/* ==================== 1. TOP BALANCE BAR (VIDEO-FAITHFUL LEFT BIG WIN OVERLAY!) ==================== */}
      <header className="relative z-20 rounded-2xl bg-[#11132b]/90 border-[1.5px] border-[#caa24b]/65 px-2.5 py-2 shadow-[0_0_24px_rgba(250,204,21,0.14)] backdrop-blur-md flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 relative">
          <button
            onClick={onBack}
            className="w-7 h-7 rounded-full bg-[#1a1d3d] border border-white/15 flex items-center justify-center text-slate-200 active:scale-95 cursor-pointer shrink-0"
            aria-label="Back to lobby"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenWallet}
            className="flex items-center gap-1.5 text-left min-w-0 cursor-pointer active:scale-95"
          >
            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-200 via-yellow-500 to-amber-800 border-[1.5px] border-yellow-100/85 shadow-[0_0_12px_rgba(250,204,21,0.6)] flex items-center justify-center text-[13px] font-black text-amber-950 shrink-0">
              ₹
            </span>
            <div className="min-w-0">
              <div className="text-[7.5px] font-mono font-bold tracking-[0.14em] text-amber-200/80 leading-none uppercase">
                Balance
              </div>
              <div className="text-[15px] font-display font-black text-white leading-tight tabular-nums truncate">
                {fmtMoney(userBalance)}
              </div>
            </div>
          </button>

          {/* Exact LEFT-SIDE BIG WIN! pill overlay leaving AUTO/↻/?/🔊 visible right next to it (like video 00:00 & 00:31!) */}
          {showBigWinBanner && lastOutcome && (
            <div className="sd-win-pop absolute -left-2 -top-2 -bottom-2 right-[-20px] min-w-[162px] z-30 rounded-2xl bg-gradient-to-r from-[#1c163f]/98 via-[#261a48]/98 to-[#191939]/98 border-[1.5px] border-amber-300/90 shadow-[0_0_22px_rgba(250,204,21,0.52)] px-2.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-7 h-7 rounded-full bg-amber-400/20 border border-amber-300/60 flex items-center justify-center text-amber-300 shrink-0">
                  <PartyPopper className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[7.5px] font-mono font-black tracking-[0.16em] text-amber-300 leading-none">
                    {lastOutcome.multiplier >= 3 ? 'MEGA WIN!' : 'BIG WIN!'}
                  </div>
                  <div className="text-[15px] font-display font-black text-amber-200 leading-tight tabular-nums truncate">
                    +{fmtMoney(lastOutcome.payout)}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setWinBannerDismissed(true)}
                className="w-5.5 h-5.5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-amber-100 cursor-pointer shrink-0"
                aria-label="Dismiss win banner"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Exact right-side 4 circular controls + discreet admin trigger */}
        <div className="flex items-center gap-1 shrink-0 relative z-10">
          <button
            onClick={() => {
              spaceDiceAudio.click();
              setAutoSpin(a => !a);
            }}
            className={`h-7 px-2.5 rounded-full text-[8.5px] font-mono font-black tracking-wider border transition-all cursor-pointer active:scale-95 ${
              autoSpin
                ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 border-yellow-200 shadow-[0_0_12px_rgba(250,204,21,0.65)]'
                : 'bg-[#1a1f42] text-slate-100 border-indigo-300/40 hover:border-amber-300/50'
            }`}
          >
            AUTO
          </button>
          <button
            onClick={() => {
              spaceDiceAudio.click();
              setShowHistory(true);
            }}
            className="w-7 h-7 rounded-full bg-[#1a1f42] border border-indigo-300/40 flex items-center justify-center text-slate-100 active:scale-95 cursor-pointer"
            aria-label="Spin history"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              spaceDiceAudio.click();
              setShowHelp(true);
            }}
            className="w-7 h-7 rounded-full bg-[#1a1f42] border border-indigo-300/40 flex items-center justify-center text-slate-100 active:scale-95 cursor-pointer"
            aria-label="Paytable and rules"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSoundOn(s => !s)}
            className="w-7 h-7 rounded-full bg-[#1a1f42] border border-indigo-300/40 flex items-center justify-center text-slate-100 active:scale-95 cursor-pointer"
            aria-label="Toggle sound"
          >
            {soundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
          </button>
          {onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              className="w-6.5 h-6.5 rounded-full bg-[#1a1f42] border border-rose-400/35 flex items-center justify-center text-rose-300/85 active:scale-95 cursor-pointer"
              aria-label="Admin control"
            >
              <ShieldAlert className="w-3 h-3" />
            </button>
          )}
        </div>
      </header>

      {/* ==================== 2. CENTER BOLD 3x3 3D DICE CABINET ==================== */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center gap-2 py-0.5">
        <div
          className="relative rounded-[22px] p-[8px] w-full max-w-[316px] shadow-[0_16px_42px_rgba(0,0,0,0.78),0_0_32px_rgba(99,102,241,0.24)]"
          style={{
            background:
              'linear-gradient(180deg, #3c4268 0%, #1c203b 34%, #0f1226 100%)',
            border: '2px solid rgba(218, 177, 84, 0.62)',
          }}
        >
          {/* Inner glossy dark cosmic tray — overflow-hidden clips full-size tumbling diamond corners cleanly like the video */}
          <div className="relative overflow-hidden rounded-[15px] p-2.5 bg-gradient-to-b from-[#0b0d24] via-[#101230] to-[#08091a] border border-white/10 shadow-[inset_0_4px_16px_rgba(0,0,0,0.88)]">
            <div className="grid grid-cols-3 grid-rows-3 gap-y-3 gap-x-2.5 place-items-center py-0.5">
              {grid.map((_, idx) => {
                const col = idx % 3;
                const isWinner = winningIndexSet.has(idx);
                const hasWinOverlay = !isSpinning && winningLines.length > 0;
                return (
                  <Dice3DCube
                    key={idx}
                    cubeRef={el => {
                      cubeRefs.current[idx] = el;
                    }}
                    rx={rotations[idx]?.rx ?? 0}
                    ry={rotations[idx]?.ry ?? 0}
                    justLanded={landedCols[col]}
                    dimmed={hasWinOverlay && !isWinner}
                    highlighted={hasWinOverlay && isWinner}
                  />
                );
              })}
            </div>

            {/* EXACT DUAL-COLOR SPLIT GOLD ↔ ELECTRIC CYAN V-BEAM LASER OVERLAY (matches video 00:00-00:02 & 00:31-00:33!) */}
            {!isSpinning && winningLines.length > 0 && (
              <svg
                viewBox="0 0 300 300"
                className="pointer-events-none absolute inset-2.5 w-[calc(100%-20px)] h-[calc(100%-20px)] z-20 overflow-visible"
                aria-hidden="true"
              >
                {winningLines.map(wl => {
                  const p0 = cellCenter(wl.indices[0]);
                  const p1 = cellCenter(wl.indices[1]);
                  const p2 = cellCenter(wl.indices[2]);
                  return (
                    <g key={wl.paylineId}>
                      {/* Left branch: Gold → Cyan */}
                      <line
                        x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y}
                        strokeWidth="14" strokeLinecap="round" opacity="0.32" className="sd-beam-pulse"
                      />
                      <line
                        x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y}
                        strokeWidth="6.8" strokeLinecap="round" className="sd-beam-pulse"
                      />
                      <line
                        x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y}
                        strokeWidth="2.6" strokeLinecap="round" className="sd-beam-core"
                      />

                      {/* Right branch: Cyan → Gold (split bi-color glow like frame 00:01!) */}
                      <line
                        x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                        strokeWidth="14" strokeLinecap="round" opacity="0.32" className="sd-beam-alt"
                      />
                      <line
                        x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                        strokeWidth="6.8" strokeLinecap="round" className="sd-beam-alt"
                      />
                      <line
                        x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                        strokeWidth="2.6" strokeLinecap="round" className="sd-beam-core"
                      />

                      {/* Glowing center node rings */}
                      {[p0, p1, p2].map((p, i) => (
                        <g key={i}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="7.5"
                            className={i === 2 ? 'sd-beam-alt' : 'sd-beam-pulse'}
                            fill="none"
                            strokeWidth="2.6"
                          />
                          <circle cx={p.x} cy={p.y} r="3.2" fill="#ffffff" />
                        </g>
                      ))}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        {/* ==================== 3. FULL-WIDTH RECESSED STATUS STRIP ==================== */}
        <div className="w-full max-w-[356px] h-[28px] border-y border-indigo-400/25 bg-gradient-to-r from-transparent via-[#131738]/90 to-transparent flex items-center justify-center gap-1.5 px-3 shrink-0">
          {isSpinning ? (
            <span className="sd-roll-text text-[11px] font-mono font-black tracking-[0.22em] text-cyan-200 uppercase">
              ROLLING...
            </span>
          ) : lastOutcome?.won ? (
            <>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-[11px] font-mono font-black tracking-[0.15em] text-amber-300 uppercase drop-shadow-[0_0_8px_rgba(250,204,21,0.65)]">
                WIN! {fmtMult(lastOutcome.multiplier)} MULTIPLIER
              </span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </>
          ) : lastOutcome ? (
            <span className="text-[10.5px] font-mono font-bold tracking-[0.18em] text-slate-300/85 uppercase">
              BETTER LUCK NEXT TIME
            </span>
          ) : (
            <span className="text-[10.5px] font-mono font-bold tracking-[0.18em] text-indigo-200/75 uppercase">
              TAP SPIN TO ROLL
            </span>
          )}
        </div>
      </main>

      {/* ==================== 4. CONTROL DECK + OVERSIZED 98px 3D ORB SPIN BUTTON ==================== */}
      <footer
        className="relative z-20 rounded-[24px] px-3 pt-3 pb-3.5 shadow-[0_-8px_32px_rgba(0,0,0,0.72)] shrink-0"
        style={{
          background:
            'linear-gradient(180deg, #1d2242 0%, #12152b 58%, #0a0c1d 100%)',
          border: '1.5px solid rgba(148, 163, 184, 0.34)',
        }}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] gap-x-2.5 items-center">
          {/* Left Column: MIN & − */}
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => {
                if (isSpinning) return;
                spaceDiceAudio.click();
                setBetIndex(0);
              }}
              disabled={isSpinning || betIndex === 0}
              className="h-[46px] rounded-xl bg-gradient-to-b from-[#2f355c] to-[#171b34] border border-slate-300/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_4px_10px_rgba(0,0,0,0.5)] text-[13px] font-display font-black tracking-wider text-slate-100 disabled:opacity-45 cursor-pointer active:scale-95"
            >
              MIN
            </button>
            <button
              onClick={() => {
                if (isSpinning) return;
                spaceDiceAudio.click();
                setBetIndex(i => Math.max(0, i - 1));
              }}
              disabled={isSpinning || betIndex === 0}
              className="h-[48px] rounded-xl bg-gradient-to-b from-[#2f355c] to-[#171b34] border border-slate-300/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_4px_10px_rgba(0,0,0,0.5)] flex items-center justify-center text-white disabled:opacity-45 cursor-pointer active:scale-95"
              aria-label="Decrease bet"
            >
              <Minus className="w-5 h-5" />
            </button>
          </div>

          {/* Center Column: CURRENT BET box neatly above Huge 98px SPIN / ROLL Orb */}
          <div className="flex flex-col items-center gap-1.5 px-1">
            <div className="min-w-[104px] h-[38px] rounded-xl bg-[#090c1e] border border-amber-400/40 flex flex-col items-center justify-center px-2.5 shadow-inner">
              <span className="text-[7px] font-mono font-bold tracking-[0.14em] text-slate-400 leading-none uppercase">
                Current Bet
              </span>
              <span className="text-[14.5px] font-display font-black text-white leading-tight tabular-nums mt-0.5">
                {fmtMoney(bet)}
              </span>
            </div>

            <button
              onClick={triggerSpin}
              disabled={isSpinning}
              className={`w-[96px] h-[96px] rounded-full border-[3.5px] flex flex-col items-center justify-center transition-all duration-200 cursor-pointer active:scale-92 relative overflow-hidden ${
                isSpinning
                  ? 'border-cyan-300 shadow-[0_0_28px_rgba(34,211,238,0.75)]'
                  : 'sd-spin-glow border-amber-300'
              }`}
              style={{
                background: isSpinning
                  ? 'radial-gradient(circle at 35% 26%, #67e8f9 0%, #0e7490 48%, #083344 100%)'
                  : 'radial-gradient(circle at 36% 24%, #576dc9 0%, #1c2661 48%, #080c26 100%)',
              }}
              aria-label={isSpinning ? 'Rolling dice' : 'Spin dice'}
            >
              <span className="pointer-events-none absolute inset-x-3.5 top-2 h-[24px] rounded-full bg-gradient-to-b from-white/45 to-transparent" />
              <span
                className={`relative z-10 text-[18px] font-display font-black tracking-[0.12em] drop-shadow-[0_2px_5px_rgba(0,0,0,0.75)] ${
                  isSpinning ? 'text-cyan-50' : 'text-amber-200'
                }`}
              >
                {isSpinning ? 'ROLL' : 'SPIN'}
              </span>
            </button>
          </div>

          {/* Right Column: MAX & + */}
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => {
                if (isSpinning) return;
                spaceDiceAudio.click();
                setBetIndex(BET_STEPS.length - 1);
              }}
              disabled={isSpinning || betIndex === BET_STEPS.length - 1}
              className="h-[46px] rounded-xl bg-gradient-to-b from-[#2f355c] to-[#171b34] border border-slate-300/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_4px_10px_rgba(0,0,0,0.5)] text-[13px] font-display font-black tracking-wider text-slate-100 disabled:opacity-45 cursor-pointer active:scale-95"
            >
              MAX
            </button>
            <button
              onClick={() => {
                if (isSpinning) return;
                spaceDiceAudio.click();
                setBetIndex(i => Math.min(BET_STEPS.length - 1, i + 1));
              }}
              disabled={isSpinning || betIndex === BET_STEPS.length - 1}
              className="h-[48px] rounded-xl bg-gradient-to-b from-[#2f355c] to-[#171b34] border border-slate-300/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_4px_10px_rgba(0,0,0,0.5)] flex items-center justify-center text-white disabled:opacity-45 cursor-pointer active:scale-95"
              aria-label="Increase bet"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>
      </footer>

      {/* ==================== HELP / PAYTABLE MODAL ==================== */}
      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#11142c] border border-amber-400/45 p-4 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-display font-black text-amber-200">Space Dice Paytable</h3>
              <button
                onClick={() => setShowHelp(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Roll all 9 3D space dice to match symbols across 8 winning lines including iconic glowing V-lines!{' '}
              <span className="text-cyan-300 font-bold">WILD Portal</span> substitutes for any symbol.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ALL_SYMBOLS.map(sym => (
                <div
                  key={sym}
                  className="rounded-xl bg-[#0a0d20] border border-white/10 p-2 flex items-center gap-2"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#f6f1e4] border border-amber-400 p-0.5 shrink-0">
                    <SymbolSvg symbol={sym} />
                  </div>
                  <div className="min-w-0 font-mono">
                    <div className="text-[10px] font-bold text-white truncate">{SYMBOL_LABELS[sym]}</div>
                    <div className="text-[9px] text-amber-300 font-black">3× → {fmtMult(PAYOUT_3X[sym])}</div>
                    <div className="text-[8.5px] text-cyan-300">2× → {fmtMult(PAYOUT_2X[sym])}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== HISTORY MODAL ==================== */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#11142c] border border-indigo-400/40 p-4 space-y-3 shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-display font-black text-white">Recent Spins ({history.length})</h3>
              <button
                onClick={() => setShowHistory(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {history.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">Abhi tak koi spin nahi hua.</div>
              ) : (
                history.map(h => (
                  <div
                    key={h.id}
                    className="rounded-xl bg-[#0a0d20] border border-white/10 px-2.5 py-2 flex items-center justify-between font-mono text-[10.5px]"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {h.lineLabel} · <span className="text-slate-400">{h.ts}</span>
                      </div>
                      <div className="text-[9.5px] text-slate-400">Bet {fmtMoney(h.bet)}</div>
                    </div>
                    <div className="text-right">
                      <div className={h.won ? 'text-amber-300 font-black' : 'text-slate-500 font-bold'}>
                        {h.won ? `+${fmtMoney(h.payout)}` : '—'}
                      </div>
                      {h.won && <div className="text-[9px] text-cyan-300">{fmtMult(h.multiplier)}</div>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
