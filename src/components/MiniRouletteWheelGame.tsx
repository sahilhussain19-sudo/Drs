import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ChevronLeft,
  Volume2,
  VolumeX,
  HelpCircle,
  X,
  RotateCcw,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

interface MiniRouletteWheelGameProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
  onOpenAdmin?: () => void;
}

type PocketColor = 'GREEN' | 'RED' | 'BLACK';

// Exact clockwise pocket order verified pixel-by-pixel from the reference video
const WHEEL_ORDER: number[] = [0, 8, 7, 3, 11, 1, 6, 5, 4, 10, 9, 12, 2];
const POCKET_COUNT = WHEEL_ORDER.length; // 13
const SLICE_DEG = 360 / POCKET_COUNT;

const RED_NUMS = new Set([1, 3, 5, 8, 10, 12]);
const BLACK_NUMS = new Set([2, 4, 6, 7, 9, 11]);

const SERIF_FONT = "Georgia, 'Times New Roman', serif";

function getPocketColor(num: number): PocketColor {
  if (num === 0) return 'GREEN';
  if (RED_NUMS.has(num)) return 'RED';
  return 'BLACK';
}

function getColorFill(color: PocketColor): string {
  if (color === 'GREEN') return '#0e9643';
  if (color === 'RED') return '#cb1d22';
  return '#17191d';
}

function getColorLabel(color: PocketColor): string {
  if (color === 'GREEN') return 'GREEN';
  if (color === 'RED') return 'RED';
  return 'BLACK';
}

// Betting grid layout matching reference video exactly
const GRID_ROWS: Array<{ rowId: string; nums: number[] }> = [
  { rowId: 'COL_TOP', nums: [3, 6, 9, 12] },
  { rowId: 'COL_MID', nums: [2, 5, 8, 11] },
  { rowId: 'COL_BOT', nums: [1, 4, 7, 10] },
];

type BetId =
  | `N_${number}`
  | 'COL_TOP'
  | 'COL_MID'
  | 'COL_BOT'
  | 'R_1_6'
  | 'R_4_9'
  | 'R_7_12'
  | 'EVEN'
  | 'RED'
  | 'BLACK'
  | 'ODD';

interface BetMeta {
  label: string;
  payoutTo1: number;
  matches: (num: number) => boolean;
}

function getBetMeta(betId: BetId): BetMeta {
  if (betId.startsWith('N_')) {
    const n = Number(betId.slice(2));
    return {
      label: `STRAIGHT ${n}`,
      payoutTo1: 11,
      matches: num => num === n,
    };
  }
  switch (betId) {
    case 'COL_TOP':
      return {
        label: 'ROW 3-6-9-12',
        payoutTo1: 2,
        matches: num => num === 3 || num === 6 || num === 9 || num === 12,
      };
    case 'COL_MID':
      return {
        label: 'ROW 2-5-8-11',
        payoutTo1: 2,
        matches: num => num === 2 || num === 5 || num === 8 || num === 11,
      };
    case 'COL_BOT':
      return {
        label: 'ROW 1-4-7-10',
        payoutTo1: 2,
        matches: num => num === 1 || num === 4 || num === 7 || num === 10,
      };
    case 'R_1_6':
      return {
        label: '1 TO 6',
        payoutTo1: 1,
        matches: num => num >= 1 && num <= 6,
      };
    case 'R_4_9':
      return {
        label: '4 TO 9',
        payoutTo1: 1,
        matches: num => num >= 4 && num <= 9,
      };
    case 'R_7_12':
      return {
        label: '7 TO 12',
        payoutTo1: 1,
        matches: num => num >= 7 && num <= 12,
      };
    case 'EVEN':
      return {
        label: 'EVEN',
        payoutTo1: 1,
        matches: num => num > 0 && num % 2 === 0,
      };
    case 'ODD':
      return {
        label: 'ODD',
        payoutTo1: 1,
        matches: num => num > 0 && num % 2 === 1,
      };
    case 'RED':
      return {
        label: 'RED',
        payoutTo1: 1,
        matches: num => RED_NUMS.has(num),
      };
    case 'BLACK':
      return {
        label: 'BLACK',
        payoutTo1: 1,
        matches: num => BLACK_NUMS.has(num),
      };
    default:
      return {
        label: betId,
        payoutTo1: 1,
        matches: () => false,
      };
  }
}

function calcTotalPayout(bets: Partial<Record<BetId, number>>, resultNum: number): number {
  let total = 0;
  for (const [id, amt] of Object.entries(bets) as Array<[BetId, number]>) {
    if (!amt || amt <= 0) continue;
    const meta = getBetMeta(id);
    if (meta.matches(resultNum)) {
      total += amt * (meta.payoutTo1 + 1);
    }
  }
  return Math.round(total * 100) / 100;
}

// Exact 6-chip color rack matching the reference video (Teal → Gold → Green → Red → Purple → Amber)
const CHIPS = [
  { value: 5, bg: 'from-[#36b6d9] via-[#1380a3] to-[#0b4d63]', ring: '#e0f2fe', text: '#f0f9ff' },
  { value: 10, bg: 'from-[#f8d04a] via-[#c78f10] to-[#7c5303]', ring: '#fef9c3', text: '#fffbeb' },
  { value: 25, bg: 'from-[#32d16b] via-[#149442] to-[#0a5224]', ring: '#dcfce7', text: '#f0fdf4' },
  { value: 50, bg: 'from-[#eb4046] via-[#b81d22] to-[#690e12]', ring: '#fee2e2', text: '#fef2f2' },
  { value: 100, bg: 'from-[#9d6bfa] via-[#6737c9] to-[#3c1b80]', ring: '#ede9fe', text: '#f5f3ff' },
  { value: 500, bg: 'from-[#d9c04e] via-[#9c821b] to-[#59480b]', ring: '#fef3c7', text: '#fffbeb' },
];

function getChipStyleForAmount(amt: number) {
  if (amt >= 500) return CHIPS[5];
  if (amt >= 100) return CHIPS[4];
  if (amt >= 50) return CHIPS[3];
  if (amt >= 25) return CHIPS[2];
  if (amt >= 10) return CHIPS[1];
  return CHIPS[0];
}

function fmtMoney(n: number): string {
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtChipVal(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}K`;
  return String(n);
}

const HISTORY_STORAGE_KEY = 'ggb_wheel_roulette_history_v1';

/* ==================== WEB AUDIO SYNTHESIZED ROULETTE SFX ==================== */
class WheelAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return null;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public chip() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.045);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public action() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public spinLaunch() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public ballTick(intensity = 1) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1950 + Math.random() * 480, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.018);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2100;
    gain.gain.setValueAtTime(Math.min(0.09, 0.05 * intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  public pocketDrop() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.09, 0.16].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 - idx * 140, now + offset);
      osc.frequency.exponentialRampToValueAtTime(280, now + offset + 0.05);
      gain.gain.setValueAtTime(0.14 - idx * 0.035, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  public win() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public lose() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.24);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}

const wheelAudio = new WheelAudio();

/* ==================== SVG GEOMETRY HELPERS ==================== */
function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

// Scalloped authentic U-arch pocket path matching the reference video wheel!
function scallopedPocketPath(
  cx: number,
  cy: number,
  rArchBase: number,
  rArchTip: number,
  rOut: number,
  startDeg: number,
  endDeg: number
): string {
  const pad = 0.85;
  const s = startDeg + pad;
  const e = endDeg - pad;
  const mid = (startDeg + endDeg) / 2;
  const pOut1 = polarToXY(cx, cy, rOut, s);
  const pOut2 = polarToXY(cx, cy, rOut, e);
  const pSide1 = polarToXY(cx, cy, rArchBase, s);
  const pSide2 = polarToXY(cx, cy, rArchBase, e);
  const pTip = polarToXY(cx, cy, rArchTip, mid);
  return [
    `M ${pOut1.x.toFixed(2)} ${pOut1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 1 ${pOut2.x.toFixed(2)} ${pOut2.y.toFixed(2)}`,
    `L ${pSide2.x.toFixed(2)} ${pSide2.y.toFixed(2)}`,
    `Q ${pTip.x.toFixed(2)} ${pTip.y.toFixed(2)} ${pSide1.x.toFixed(2)} ${pSide1.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number): string {
  const p1 = polarToXY(cx, cy, rOut, startDeg);
  const p2 = polarToXY(cx, cy, rOut, endDeg);
  const p3 = polarToXY(cx, cy, rIn, endDeg);
  const p4 = polarToXY(cx, cy, rIn, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/* ==================== PLACED MINI CHIP ON BETTING MAT ==================== */
const PlacedChip: React.FC<{ amount: number }> = React.memo(({ amount }) => {
  const style = getChipStyleForAmount(amount);
  return (
    <span
      className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[28px] h-[28px] rounded-full bg-gradient-to-br ${style.bg} flex items-center justify-center font-mono font-black text-[8.5px] shadow-[0_3px_8px_rgba(0,0,0,0.72)] z-20`}
      style={{
        border: `2.5px dashed ${style.ring}`,
        color: style.text,
        textShadow: '0 1px 2px rgba(0,0,0,0.85)',
      }}
    >
      <span className="w-[18px] h-[18px] rounded-full border border-white/40 flex items-center justify-center leading-none">
        {fmtChipVal(amount)}
      </span>
    </span>
  );
});

export const MiniRouletteWheelGame: React.FC<MiniRouletteWheelGameProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
  onOpenAdmin,
}) => {
  const [selectedChip, setSelectedChip] = useState<number>(10);
  const [bets, setBets] = useState<Partial<Record<BetId, number>>>({});
  const [betStack, setBetStack] = useState<Array<{ id: BetId; amount: number }>>([]);
  const [lastRoundBets, setLastRoundBets] = useState<Partial<Record<BetId, number>>>({});

  const [isSpinning, setIsSpinning] = useState(false);
  const [showCenterResult, setShowCenterResult] = useState(true);
  const [resultNum, setResultNum] = useState<number>(1);
  const [winningBetIds, setWinningBetIds] = useState<Set<BetId>>(new Set());
  const [history, setHistory] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 8);
      }
    } catch {
      // ignore
    }
    return [1, 2];
  });

  const [tooltip, setTooltip] = useState<{ label: string; payoutTo1: number; betAmt: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [soundOn, setSoundOn] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  // Refs for buttery 60fps direct SVG transforms (zero React re-renders during spin!)
  const rotorRef = useRef<SVGGElement | null>(null);
  const turretRef = useRef<SVGGElement | null>(null);
  const ballGroupRef = useRef<SVGGElement | null>(null);
  const ballCircleRef = useRef<SVGCircleElement | null>(null);

  const wheelAngleRef = useRef<number>(180); // places pocket 0 cleanly at bottom just like frame 00:00
  const turretAngleRef = useRef<number>(0);
  const ballAngleRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const spinLockRef = useRef(false);
  const hasLockedRef = useRef(false);
  const tooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTickStepRef = useRef<number>(0);

  const cfg = gameEngine.wheelAdmin;
  const spinDurationMs = Math.max(3400, Math.min(6400, cfg.spinDurationMs || 5000));

  const totalBet = useMemo(
    () =>
      Math.round(
        (Object.values(bets) as Array<number | undefined>).reduce<number>((acc, v) => acc + (v ?? 0), 0) * 100
      ) / 100,
    [bets]
  );

  // Position initial resting wheel so Green 0 sits at bottom (~5:30) and Red 1 is in center medallion (exact frame 00:00!)
  useEffect(() => {
    const idx0 = WHEEL_ORDER.indexOf(0);
    const initWheelAngle = 166 - (idx0 * SLICE_DEG + SLICE_DEG / 2);
    const idx1 = WHEEL_ORDER.indexOf(1);
    const restingBallLocal = idx1 * SLICE_DEG + SLICE_DEG / 2;
    wheelAngleRef.current = initWheelAngle;
    ballAngleRef.current = initWheelAngle + restingBallLocal;
    if (rotorRef.current) {
      rotorRef.current.setAttribute('transform', `rotate(${initWheelAngle.toFixed(2)} 150 150)`);
    }
    if (ballGroupRef.current) {
      ballGroupRef.current.setAttribute('transform', `rotate(${ballAngleRef.current.toFixed(2)} 150 150)`);
    }
    if (ballCircleRef.current) {
      ballCircleRef.current.setAttribute('cy', String(150 - 64));
      ballCircleRef.current.setAttribute('r', '6.2');
    }
  }, []);

  useEffect(() => {
    wheelAudio.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (tooltipTimerRef.current) clearTimeout(tooltipTimerRef.current);
    };
  }, []);

  const flashTooltip = useCallback((betId: BetId, nextAmt: number) => {
    const meta = getBetMeta(betId);
    setTooltip({ label: meta.label, payoutTo1: meta.payoutTo1, betAmt: nextAmt });
    if (tooltipTimerRef.current) clearTimeout(tooltipTimerRef.current);
    tooltipTimerRef.current = setTimeout(() => setTooltip(null), 1900);
  }, []);

  const handlePlaceBet = useCallback(
    (betId: BetId) => {
      if (isSpinning || spinLockRef.current || !cfg.enabled) return;
      if (totalBet + selectedChip > userBalance) {
        setStatusMsg('Insufficient balance');
        onOpenWallet();
        return;
      }
      wheelAudio.chip();
      setWinningBetIds(new Set());
      setBets(prev => {
        const nextAmt = Math.round(((prev[betId] || 0) + selectedChip) * 100) / 100;
        flashTooltip(betId, nextAmt);
        return { ...prev, [betId]: nextAmt };
      });
      setBetStack(prev => [...prev, { id: betId, amount: selectedChip }]);
      setStatusMsg('');
    },
    [isSpinning, cfg.enabled, totalBet, selectedChip, userBalance, onOpenWallet, flashTooltip]
  );

  const handleClearBets = useCallback(() => {
    if (isSpinning || spinLockRef.current || totalBet <= 0) return;
    wheelAudio.action();
    setBets({});
    setBetStack([]);
    setTooltip(null);
    setWinningBetIds(new Set());
    setStatusMsg('');
  }, [isSpinning, totalBet]);

  const handleUndoOrRepeat = useCallback(() => {
    if (isSpinning || spinLockRef.current) return;
    if (betStack.length > 0) {
      wheelAudio.action();
      const last = betStack[betStack.length - 1];
      setBetStack(prev => prev.slice(0, -1));
      setBets(prev => {
        const next = { ...prev };
        const rem = Math.round(((next[last.id] || 0) - last.amount) * 100) / 100;
        if (rem <= 0) delete next[last.id];
        else next[last.id] = rem;
        return next;
      });
      return;
    }
    const prevSum = (Object.values(lastRoundBets) as Array<number | undefined>).reduce<number>(
      (a, v) => a + (v ?? 0),
      0
    );
    if (prevSum > 0) {
      if (prevSum > userBalance) {
        onOpenWallet();
        return;
      }
      wheelAudio.chip();
      setBets({ ...lastRoundBets });
      setBetStack(
        (Object.entries(lastRoundBets) as Array<[BetId, number | undefined]>)
          .filter(([, v]) => (v ?? 0) > 0)
          .map(([id, amount]) => ({ id, amount: amount ?? 0 }))
      );
      setWinningBetIds(new Set());
      setStatusMsg('');
    }
  }, [isSpinning, betStack, lastRoundBets, userBalance, onOpenWallet]);

  const handleDoubleBets = useCallback(() => {
    if (isSpinning || spinLockRef.current || totalBet <= 0) return;
    if (totalBet * 2 > userBalance) {
      setStatusMsg('Insufficient balance');
      onOpenWallet();
      return;
    }
    wheelAudio.chip();
    setBets(prev => {
      const next: Partial<Record<BetId, number>> = {};
      for (const [id, v] of Object.entries(prev) as Array<[BetId, number]>) {
        if (v > 0) next[id] = Math.round(v * 2 * 100) / 100;
      }
      return next;
    });
    setBetStack(prev => [...prev, ...prev]);
    setStatusMsg(`Doubled · ${fmtMoney(totalBet * 2)}`);
  }, [isSpinning, totalBet, userBalance, onOpenWallet]);

  const handleSpin = useCallback(() => {
    if (isSpinning || spinLockRef.current || !cfg.enabled) return;
    if (totalBet <= 0) {
      setStatusMsg('Place your bet');
      return;
    }
    if (totalBet > userBalance) {
      onOpenWallet();
      return;
    }

    spinLockRef.current = true;
    hasLockedRef.current = false;
    setIsSpinning(true);
    setShowCenterResult(false);
    setTooltip(null);
    setStatusMsg('');
    setWinningBetIds(new Set());
    setLastRoundBets({ ...bets });

    const roundBets = { ...bets };
    const roundStake = totalBet;

    gameEngine.adjustUserBalance(-roundStake);
    gameEngine.recordGameWager('wheel', roundStake);
    wheelAudio.spinLaunch();

    const targetNum = gameEngine.resolveWheelNumber(n => calcTotalPayout(roundBets, n), roundStake);
    const pocketIndex = WHEEL_ORDER.indexOf(targetNum);
    const pocketLocalCenterDeg = pocketIndex * SLICE_DEG + SLICE_DEG / 2;

    const startWheel = wheelAngleRef.current;
    const startBall = ballAngleRef.current;
    const startTurret = turretAngleRef.current;

    const TRACK_RADIUS = 117.5;
    const POCKET_REST_RADIUS = 64.0;
    const BALL_TRACK_R = 6.9;
    const BALL_REST_R = 6.2;

    // Reference-video C1-continuous 2-phase motion (zero velocity snap / zero whiplash!):
    // Phase 1 (0 -> LOCK_P): Ball whips CW on outer silver track against the CCW wheel, slows smoothly,
    //   spirals inward off the track, gets naturally swept CCW WITH the wheel across the last 2-3 pockets,
    //   and glides into the exact pocket cup with ZERO relative velocity at LOCK_P.
    // Phase 2 (LOCK_P -> 1): Winning center medallion smoothly fades in & ball rides rock-solid inside
    //   the winning pocket cup (only 1 feather-soft cushion dip) while the wheel coasts gently to rest.
    const LOCK_P = 0.6;
    const wheelDelta = -(360 * 3.65 + Math.random() * 140);
    const endWheel = startWheel + wheelDelta;

    const startRel = startBall - startWheel;
    const startRelMod = ((startRel % 360) + 360) % 360;
    let relToTarget = pocketLocalCenterDeg - startRelMod;
    if (relToTarget <= 0) relToTarget += 360;
    const relDelta = 360 * 4 + relToTarget;
    const finalRel = startRel + relDelta;

    const endTurret = startTurret + 360 * 4.5;
    const finalBallAngle = endWheel + finalRel;

    const finalizeSpin = () => {
      wheelAngleRef.current = endWheel;
      ballAngleRef.current = finalBallAngle;
      turretAngleRef.current = endTurret;
      if (rotorRef.current) {
        rotorRef.current.setAttribute('transform', `rotate(${endWheel.toFixed(2)} 150 150)`);
      }
      if (ballGroupRef.current) {
        ballGroupRef.current.setAttribute('transform', `rotate(${finalBallAngle.toFixed(2)} 150 150)`);
      }
      if (ballCircleRef.current) {
        ballCircleRef.current.setAttribute('cy', String(150 - POCKET_REST_RADIUS));
        ballCircleRef.current.setAttribute('r', String(BALL_REST_R));
      }

      if (!hasLockedRef.current) {
        hasLockedRef.current = true;
        wheelAudio.pocketDrop();
      }
      setResultNum(targetNum);
      setShowCenterResult(true);
      setIsSpinning(false);
      spinLockRef.current = false;

      setHistory(prev => {
        const next = [targetNum, ...prev].slice(0, 8);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      const winners = new Set<BetId>();
      (Object.keys(roundBets) as BetId[]).forEach(id => {
        if ((roundBets[id] || 0) > 0 && getBetMeta(id).matches(targetNum)) {
          winners.add(id);
        }
      });
      setWinningBetIds(winners);

      const payout = calcTotalPayout(roundBets, targetNum);
      const colorName = getColorLabel(getPocketColor(targetNum));

      if (payout > 0) {
        gameEngine.adjustUserBalance(payout);
        gameEngine.recordGameWin('wheel', payout);
        wheelAudio.win();
        setStatusMsg(`${colorName} ${targetNum} · WIN +${fmtMoney(payout)}`);
      } else {
        gameEngine.recordGameLoss('wheel');
        wheelAudio.lose();
        setStatusMsg(`${colorName} ${targetNum} · no win`);
      }

      setBets({});
      setBetStack([]);
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      window.setTimeout(finalizeSpin, 220);
      return;
    }

    lastTickStepRef.current = Math.floor(startRel / SLICE_DEG);
    const startTime = performance.now();

    const stepFrame = (now: number) => {
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / spinDurationMs);

      const wheelEase = 1 - Math.pow(1 - p, 2.75);
      const curWheel = startWheel + wheelDelta * wheelEase;
      const turretP = Math.min(1, p / (LOCK_P + 0.08));
      const curTurret = startTurret + (endTurret - startTurret) * (1 - Math.pow(1 - turretP, 2.1));

      let curBall: number;
      let ballRadius: number;
      let ballR: number;

      if (p < LOCK_P) {
        const u = p / LOCK_P;
        // Exact C1 relative ease: d(relEase)/du = 0 at u=1 => ball world velocity matches wheel velocity identically!
        const relEase = 1 - Math.pow(1 - u, 3.05);
        const curRel = startRel + relDelta * relEase;
        curBall = curWheel + curRel;

        // Smooth quintic smootherstep gravity spiral from outer silver track (117.5) down into pocket cup (64.0)
        if (u < 0.34) {
          ballRadius = TRACK_RADIUS;
          ballR = BALL_TRACK_R;
        } else {
          const dp = (u - 0.34) / 0.66;
          const dropEase = dp * dp * dp * (dp * (dp * 6 - 15) + 10);
          const hopEnv = dp > 0.42 && dp < 0.94 ? Math.sin(((dp - 0.42) / 0.52) * Math.PI) : 0;
          const microHop = Math.abs(Math.sin(dp * Math.PI * 6)) * hopEnv * 1.4;
          ballRadius = TRACK_RADIUS - (TRACK_RADIUS - POCKET_REST_RADIUS) * dropEase + microHop;
          ballR = BALL_TRACK_R - (BALL_TRACK_R - BALL_REST_R) * dropEase;
        }

        const relStep = Math.floor(curRel / SLICE_DEG);
        if (relStep !== lastTickStepRef.current) {
          lastTickStepRef.current = relStep;
          wheelAudio.ballTick(u > 0.58 ? 0.95 : 0.62);
        }
      } else {
        if (!hasLockedRef.current) {
          hasLockedRef.current = true;
          wheelAudio.pocketDrop();
          setResultNum(targetNum);
          setShowCenterResult(true);
        }

        // Rock-solid lock inside winning pocket while wheel coasts smoothly to rest (1 soft cushion dip, zero rattle!)
        const lp = (p - LOCK_P) / (1 - LOCK_P);
        const cushion =
          lp < 0.14 ? Math.sin((lp / 0.14) * Math.PI) * 1.5 * (1 - lp / 0.14) : 0;

        curBall = curWheel + finalRel;
        ballRadius = POCKET_REST_RADIUS + cushion;
        ballR = BALL_REST_R;
      }

      if (rotorRef.current) {
        rotorRef.current.setAttribute('transform', `rotate(${curWheel.toFixed(2)} 150 150)`);
      }
      if (turretRef.current && !hasLockedRef.current) {
        turretRef.current.setAttribute('transform', `rotate(${curTurret.toFixed(2)} 150 150)`);
      }
      if (ballGroupRef.current) {
        ballGroupRef.current.setAttribute('transform', `rotate(${curBall.toFixed(2)} 150 150)`);
      }
      if (ballCircleRef.current) {
        ballCircleRef.current.setAttribute('cy', (150 - ballRadius).toFixed(2));
        ballCircleRef.current.setAttribute('r', ballR.toFixed(2));
      }

      if (p < 1) {
        rafRef.current = requestAnimationFrame(stepFrame);
      } else {
        rafRef.current = 0;
        finalizeSpin();
      }
    };

    rafRef.current = requestAnimationFrame(stepFrame);
  }, [isSpinning, cfg.enabled, totalBet, userBalance, onOpenWallet, bets, spinDurationMs]);

  if (!cfg.enabled) {
    return (
      <div className="h-[100dvh] bg-[#06381d] text-white flex flex-col overflow-hidden">
        <div className="px-3 py-2.5 bg-[#042413] border-b border-emerald-400/25 flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-xs font-bold text-emerald-200 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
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
          <div className="w-16 h-16 rounded-2xl bg-emerald-400/15 border border-emerald-300/40 flex items-center justify-center text-emerald-200 text-2xl font-black">
            !
          </div>
          <h2 className="text-lg font-display font-black">Mini Roulette Paused</h2>
          <p className="text-xs text-emerald-100/75 max-w-[260px]">
            Admin ne Wheel game ko temporarily pause kiya hai. Lobby par wapas jayein ya Admin Panel se LIVE karein.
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

  const resultColor = getPocketColor(resultNum);
  const canRepeat = !isSpinning && betStack.length === 0 && Object.keys(lastRoundBets).length > 0;

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] overflow-hidden relative flex flex-col justify-between px-2.5 pt-2.5 pb-3 select-none text-white"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #118c47 0%, #096834 50%, #04361b 100%)',
      }}
    >
      {/* Subtle casino felt cloth dot texture matching the reference video */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.08] z-0"
        aria-hidden="true"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 0.7px, transparent 0.7px)',
          backgroundSize: '9px 9px',
        }}
      />

      {/* ==================== 1. EXACT TOP BAR (GOLD BALANCE BOX | WIDE DARK HISTORY TROUGH | SQUARE GREEN BUTTONS) ==================== */}
      <header className="relative z-20 flex items-center gap-1.5 shrink-0">
        <button
          onClick={onBack}
          className="w-7 h-9 rounded-lg bg-[#082d19]/85 border border-emerald-300/35 flex items-center justify-center text-emerald-100 active:scale-95 cursor-pointer shrink-0"
          aria-label="Back to lobby"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Gold-bordered dark green Balance card */}
        <button
          onClick={onOpenWallet}
          className="h-[42px] rounded-xl bg-[#071f13]/92 border border-[#c7ae6a]/75 px-2.5 text-left shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] cursor-pointer active:scale-95 shrink-0 min-w-[96px]"
        >
          <div className="text-[7px] font-mono font-bold tracking-[0.14em] text-[#e6d5a3] leading-none uppercase">
            BALANCE
          </div>
          <div
            className="text-[14px] font-black text-white leading-tight tabular-nums"
            style={{ fontFamily: SERIF_FONT }}
          >
            {fmtMoney(userBalance)}
          </div>
        </button>

        {/* Wide recessed dark history pill trough */}
        <div className="flex-1 h-[40px] rounded-xl bg-[#06180f]/82 border border-black/55 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)] px-1.5 flex items-center gap-1 overflow-hidden min-w-0">
          {history.slice(0, 6).map((num, idx) => {
            const c = getPocketColor(num);
            return (
              <span
                key={`${num}_${idx}`}
                className="w-[21px] h-[23px] rounded-[4px] flex items-center justify-center text-[11px] font-black text-white shrink-0 shadow-sm border border-white/15"
                style={{
                  backgroundColor: getColorFill(c),
                  fontFamily: SERIF_FONT,
                }}
              >
                {num}
              </span>
            );
          })}
        </div>

        {/* Rounded-square emerald-beveled Sound + Help buttons */}
        <button
          onClick={() => setSoundOn(s => !s)}
          className="w-[36px] h-[38px] rounded-xl bg-gradient-to-b from-[#177e45] to-[#0b4b28] border border-emerald-300/60 shadow-[0_3px_6px_rgba(0,0,0,0.4)] flex items-center justify-center text-white active:scale-95 cursor-pointer shrink-0"
          aria-label="Toggle sound"
        >
          {soundOn ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px] text-slate-300" />}
        </button>
        <button
          onClick={() => {
            wheelAudio.action();
            setShowHelp(true);
          }}
          className="w-[36px] h-[38px] rounded-xl bg-gradient-to-b from-[#177e45] to-[#0b4b28] border border-emerald-300/60 shadow-[0_3px_6px_rgba(0,0,0,0.4)] flex items-center justify-center text-white active:scale-95 cursor-pointer shrink-0"
          aria-label="Rules and payouts"
        >
          <HelpCircle className="w-[18px] h-[18px]" />
        </button>
        {onOpenAdmin && (
          <button
            onClick={onOpenAdmin}
            className="w-[28px] h-[34px] rounded-lg bg-[#092b18]/90 border border-rose-400/45 flex items-center justify-center text-rose-300 active:scale-95 cursor-pointer shrink-0"
            aria-label="Admin control"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
          </button>
        )}
      </header>

      {/* ==================== 2. CENTERPIECE: EXACT WOOD & CHROME SCALLOPED ROULETTE WHEEL ==================== */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center py-0.5">
        <div className="relative w-full max-w-[318px] aspect-square flex items-center justify-center">
          <svg
            viewBox="0 0 300 300"
            className="w-full h-full drop-shadow-[0_14px_26px_rgba(0,0,0,0.72)]"
          >
            <defs>
              {/* Deep walnut mahogany wooden bowl */}
              <radialGradient id="rwWoodBowl" cx="38%" cy="30%" r="74%">
                <stop offset="0%" stopColor="#8c481c" />
                <stop offset="48%" stopColor="#5c2b0e" />
                <stop offset="86%" stopColor="#351606" />
                <stop offset="100%" stopColor="#1e0b02" />
              </radialGradient>

              {/* Wide brushed metallic silver ball track */}
              <radialGradient id="rwSilverTrack" cx="50%" cy="46%" r="54%">
                <stop offset="76%" stopColor="#656d77" />
                <stop offset="84%" stopColor="#d4dbe3" />
                <stop offset="91%" stopColor="#8b95a1" />
                <stop offset="96%" stopColor="#f1f5f9" />
                <stop offset="100%" stopColor="#464d56" />
              </radialGradient>

              {/* Smooth convex brushed-silver center hub */}
              <radialGradient id="rwHubCone" cx="42%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#d7dee7" />
                <stop offset="48%" stopColor="#949ea9" />
                <stop offset="85%" stopColor="#555e68" />
                <stop offset="100%" stopColor="#2f353d" />
              </radialGradient>

              {/* Glossy dome disc radial shading matching result number badge */}
              <radialGradient id="rwCenterRed" cx="40%" cy="32%" r="66%">
                <stop offset="0%" stopColor="#ef393f" />
                <stop offset="55%" stopColor="#b9161b" />
                <stop offset="100%" stopColor="#5c080b" />
              </radialGradient>
              <radialGradient id="rwCenterBlack" cx="40%" cy="32%" r="66%">
                <stop offset="0%" stopColor="#3b3e47" />
                <stop offset="58%" stopColor="#14161b" />
                <stop offset="100%" stopColor="#050608" />
              </radialGradient>
              <radialGradient id="rwCenterGreen" cx="40%" cy="32%" r="66%">
                <stop offset="0%" stopColor="#1ed464" />
                <stop offset="58%" stopColor="#0b863b" />
                <stop offset="100%" stopColor="#043f1a" />
              </radialGradient>

              {/* Chrome rivet & ball speculars */}
              <radialGradient id="rwBallSpecular" cx="34%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="55%" stopColor="#f5f1e6" />
                <stop offset="100%" stopColor="#8b94a0" />
              </radialGradient>
              <radialGradient id="rwRivetShine" cx="35%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="58%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#475569" />
              </radialGradient>

              {/* Brushed cross turret spoke highlight */}
              <linearGradient id="rwSpokeGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7a8491" />
                <stop offset="50%" stopColor="#f8fafc" />
                <stop offset="100%" stopColor="#7a8491" />
              </linearGradient>
            </defs>

            {/* Outer walnut wooden bowl */}
            <circle cx="150" cy="150" r="147" fill="url(#rwWoodBowl)" stroke="#1b0902" strokeWidth="2.5" />
            <circle cx="150" cy="150" r="133" fill="none" stroke="rgba(255,215,165,0.22)" strokeWidth="1.4" />

            {/* Brushed silver concave ball track */}
            <circle cx="150" cy="150" r="127" fill="url(#rwSilverTrack)" stroke="#334155" strokeWidth="2" />
            <circle cx="150" cy="150" r="106" fill="#0d0e11" stroke="#e2e8f0" strokeWidth="2" />

            {/* 8 Chrome dome rivets around the silver track */}
            {Array.from({ length: 8 }, (_, i) => {
              const p = polarToXY(150, 150, 117.5, i * 45 + 22.5);
              return (
                <g key={i}>
                  <circle cx={p.x + 0.6} cy={p.y + 1} r="4.5" fill="rgba(0,0,0,0.48)" />
                  <circle cx={p.x} cy={p.y} r="4" fill="url(#rwRivetShine)" stroke="#334155" strokeWidth="0.55" />
                </g>
              );
            })}

            {/* ==================== ROTATING 13-POCKET SCALLOPED WHEEL ==================== */}
            <g ref={rotorRef} transform="rotate(0 150 150)">
              {/* Dark recessed pocket floor ring */}
              <circle cx="150" cy="150" r="104.5" fill="#131518" />

              {WHEEL_ORDER.map((num, idx) => {
                const startDeg = idx * SLICE_DEG;
                const endDeg = startDeg + SLICE_DEG;
                const midDeg = startDeg + SLICE_DEG / 2;
                const color = getPocketColor(num);
                const fill = getColorFill(color);
                const labelPos = polarToXY(150, 150, 91.5, midDeg);

                return (
                  <g key={num}>
                    {/* Inner recessed dark floor wedge */}
                    <path
                      d={wedgePath(150, 150, 50, 103.5, startDeg, endDeg)}
                      fill="#0d0f12"
                      stroke="#cbd5e1"
                      strokeWidth="1.2"
                    />
                    {/* Signature scalloped U-arch colored pocket cup! */}
                    <path
                      d={scallopedPocketPath(150, 150, 74, 53.5, 103, startDeg, endDeg)}
                      fill={fill}
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="0.9"
                    />
                    {/* Crisp metallic fret divider */}
                    <path
                      d={wedgePath(150, 150, 52, 103.5, startDeg, startDeg + 0.6)}
                      fill="#e2e8f0"
                      opacity="0.88"
                    />
                    {/* Classic serif upright number on outer rim */}
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill="#ffffff"
                      fontSize="16"
                      fontWeight="900"
                      fontFamily={SERIF_FONT}
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={`rotate(${midDeg} ${labelPos.x} ${labelPos.y})`}
                      style={{ filter: 'drop-shadow(0 1px 1.2px rgba(0,0,0,0.85))' }}
                    >
                      {num}
                    </text>
                  </g>
                );
              })}

              {/* Crisp concentric white/silver separator rings cutting cleanly across the pocket arches */}
              <circle cx="150" cy="150" r="103.5" fill="none" stroke="#e2e8f0" strokeWidth="1.7" />
              <circle cx="150" cy="150" r="76.5" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="1.1" />
              <circle cx="150" cy="150" r="51" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            </g>

            {/* ==================== ROLLING IVORY-STEEL ROULETTE BALL ==================== */}
            <g ref={ballGroupRef} transform="rotate(0 150 150)">
              <circle
                ref={ballCircleRef}
                cx="150"
                cy="86"
                r="6.2"
                fill="url(#rwBallSpecular)"
                stroke="#334155"
                strokeWidth="0.6"
                style={{ filter: 'drop-shadow(1px 2px 3px rgba(0,0,0,0.78))' }}
              />
            </g>

            {/* ==================== CENTER SILVER HUB CONE (4-ARM TURRET SPIN vs GLOSSY SERIF RESULT) ==================== */}
            <circle cx="150" cy="150" r="50.5" fill="url(#rwHubCone)" stroke="#1e242c" strokeWidth="2.2" />
            <circle cx="150" cy="150" r="42" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1" />

            {/* Smooth crossfade: 4-arm chrome spinner turret fades out as winning serif medallion glides in */}
            <g
              className="transition-opacity duration-300 ease-out"
              style={{ opacity: showCenterResult ? 0 : 1, pointerEvents: 'none' }}
            >
              <g ref={turretRef} transform="rotate(0 150 150)">
                <circle cx="150" cy="150" r="40" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.4" />
                <rect x="147.2" y="114" width="5.6" height="72" rx="2.8" fill="url(#rwSpokeGrad)" stroke="#475569" strokeWidth="0.5" />
                <rect x="114" y="147.2" width="72" height="5.6" rx="2.8" fill="url(#rwSpokeGrad)" stroke="#475569" strokeWidth="0.5" />
                <circle cx="150" cy="115" r="4.2" fill="url(#rwRivetShine)" stroke="#475569" strokeWidth="0.5" />
                <circle cx="150" cy="185" r="4.2" fill="url(#rwRivetShine)" stroke="#475569" strokeWidth="0.5" />
                <circle cx="115" cy="150" r="4.2" fill="url(#rwRivetShine)" stroke="#475569" strokeWidth="0.5" />
                <circle cx="185" cy="150" r="4.2" fill="url(#rwRivetShine)" stroke="#475569" strokeWidth="0.5" />
                <circle cx="150" cy="150" r="10.5" fill="url(#rwRivetShine)" stroke="#334155" strokeWidth="1.1" />
                <circle cx="150" cy="150" r="4.8" fill="#475569" />
              </g>
            </g>

            <g
              className="transition-all duration-300 ease-out"
              style={{
                opacity: showCenterResult ? 1 : 0,
                transform: showCenterResult ? 'scale(1)' : 'scale(0.86)',
                transformOrigin: '150px 150px',
                pointerEvents: 'none',
              }}
            >
              {[45, 135, 225, 315].map(deg => {
                const p = polarToXY(150, 150, 41.5, deg);
                return (
                  <circle
                    key={deg}
                    cx={p.x}
                    cy={p.y}
                    r="3"
                    fill="url(#rwRivetShine)"
                    stroke="#334155"
                    strokeWidth="0.45"
                  />
                );
              })}
              <circle
                cx="150"
                cy="150"
                r="33.5"
                fill={
                  resultColor === 'RED'
                    ? 'url(#rwCenterRed)'
                    : resultColor === 'GREEN'
                      ? 'url(#rwCenterGreen)'
                      : 'url(#rwCenterBlack)'
                }
                stroke="#0f172a"
                strokeWidth="1.6"
              />
              <circle
                cx="150"
                cy="150"
                r="32"
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.2"
              />
              <text
                x="150"
                y="151"
                fill="#ffffff"
                fontSize="36"
                fontWeight="900"
                fontFamily={SERIF_FONT}
                textAnchor="middle"
                dominantBaseline="central"
                style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.65))' }}
              >
                {resultNum}
              </text>
            </g>
          </svg>

          {/* Exact floating dark-gold bet tooltip matching video frame 00:01 */}
          {tooltip && !isSpinning && (
            <div className="pointer-events-none absolute -bottom-2 left-[40%] -translate-x-1/2 z-30 rounded-xl bg-[#07130c]/96 border border-[#cbb068]/85 px-4 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.82)] text-center whitespace-nowrap min-w-[164px]">
              <div className="text-[10px] font-mono font-bold text-[#f3cf68] tracking-wide">
                BET: {fmtMoney(tooltip.betAmt)}
              </div>
              <div
                className="text-[15px] font-black text-white leading-tight mt-0.5"
                style={{ fontFamily: SERIF_FONT }}
              >
                {tooltip.label}
              </div>
              <div className="text-[10px] font-mono font-bold text-[#c7ea73] mt-0.5">
                PAYS {tooltip.payoutTo1} TO 1
              </div>
              <div className="border-t border-white/15 mt-1 pt-1 text-[8.5px] font-mono text-slate-300/90 tracking-wider">
                MIN: ₹5 · MAX: ₹5,000
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ==================== 3. FELT STATUS LINE + T-SHAPE BETTING MAT + RIGHT GLOSSY BUTTONS ==================== */}
      <section className="relative z-20 space-y-2 shrink-0">
        {/* Clean gold status text directly on emerald felt (exact frame 00:05 & 00:11!) */}
        <div className="flex items-center justify-center gap-2 text-[11px] font-mono font-black tracking-wide h-[18px] pr-12">
          <span className="text-[#f3cf68]/95">BALANCE {fmtMoney(userBalance)}</span>
          <span className="text-[#f3cf68]/50">·</span>
          <span className="text-[#f9e184]">
            {statusMsg || `BET ${fmtMoney(totalBet)}`}
          </span>
        </div>

        <div className="flex items-end gap-2">
          {/* LEFT: EXACT T-SHAPE MINI ROULETTE BETTING MAT (NO outer box frame, serif typography, rounded green 0!) */}
          <div className="flex-1 min-w-0">
            {/* Top 3 rows: [0 pill] + [4 numbers] + [2to1] */}
            <div className="grid grid-cols-[34px_repeat(4,1fr)_40px] gap-[1.5px]">
              {/* Green 0 spanning 3 rows with rounded left outer pill edge */}
              <button
                onClick={() => handlePlaceBet('N_0')}
                disabled={isSpinning}
                className={`row-span-3 relative rounded-l-[18px] rounded-r-[2px] bg-gradient-to-b from-[#17b253] via-[#0e9342] to-[#086e30] border-[1.5px] border-white/90 flex items-center justify-center font-black text-[19px] text-white cursor-pointer active:scale-[0.96] transition-transform ${
                  winningBetIds.has('N_0') ? 'ring-2 ring-yellow-300 brightness-125' : ''
                }`}
                style={{ fontFamily: SERIF_FONT }}
              >
                0
                {(bets.N_0 || 0) > 0 && <PlacedChip amount={bets.N_0!} />}
              </button>

              {GRID_ROWS.map(row => (
                <React.Fragment key={row.rowId}>
                  {row.nums.map(n => {
                    const id = `N_${n}` as BetId;
                    const color = getPocketColor(n);
                    const amt = bets[id] || 0;
                    const isWin = winningBetIds.has(id);
                    return (
                      <button
                        key={id}
                        onClick={() => handlePlaceBet(id)}
                        disabled={isSpinning}
                        className={`relative h-[38px] rounded-[2px] border-[1.5px] border-white/90 flex items-center justify-center font-black text-[18px] text-white cursor-pointer active:scale-[0.95] transition-transform ${
                          isWin ? 'ring-2 ring-yellow-300 z-10 brightness-125' : ''
                        }`}
                        style={{
                          backgroundColor: getColorFill(color),
                          fontFamily: SERIF_FONT,
                        }}
                      >
                        {n}
                        {amt > 0 && <PlacedChip amount={amt} />}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => handlePlaceBet(row.rowId as BetId)}
                    disabled={isSpinning}
                    className={`relative h-[38px] rounded-[2px] bg-[#0a5b2e] border-[1.5px] border-white/90 flex items-center justify-center font-black text-[11px] text-white cursor-pointer active:scale-[0.95] ${
                      winningBetIds.has(row.rowId as BetId) ? 'ring-2 ring-yellow-300 bg-[#139c4d]' : ''
                    }`}
                    style={{ fontFamily: SERIF_FONT }}
                  >
                    2to1
                    {(bets[row.rowId as BetId] || 0) > 0 && (
                      <PlacedChip amount={bets[row.rowId as BetId]!} />
                    )}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {/* Middle & Bottom Outside Rows tucked directly under the 4 number columns (exact T-shape!) */}
            <div className="grid grid-cols-[34px_1fr_40px] gap-[1.5px] mt-[1.5px]">
              <div aria-hidden="true" />
              <div className="space-y-[1.5px]">
                {/* Range Row: 1-6 | 4-9 | 7-12 */}
                <div className="grid grid-cols-3 gap-[1.5px]">
                  {(
                    [
                      { id: 'R_1_6', label: '1-6' },
                      { id: 'R_4_9', label: '4-9' },
                      { id: 'R_7_12', label: '7-12' },
                    ] as const
                  ).map(cell => {
                    const amt = bets[cell.id] || 0;
                    const isWin = winningBetIds.has(cell.id);
                    return (
                      <button
                        key={cell.id}
                        onClick={() => handlePlaceBet(cell.id)}
                        disabled={isSpinning}
                        className={`relative h-[32px] rounded-[2px] bg-[#074f28] border-[1.5px] border-white/90 flex items-center justify-center font-black text-[13.5px] text-white cursor-pointer active:scale-[0.96] ${
                          isWin ? 'ring-2 ring-yellow-300 bg-[#139c4d]' : ''
                        }`}
                        style={{ fontFamily: SERIF_FONT }}
                      >
                        {cell.label}
                        {amt > 0 && <PlacedChip amount={amt} />}
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Row: EVEN | Red ♦ | Black ♦ | ODD */}
                <div className="grid grid-cols-4 gap-[1.5px]">
                  {(
                    [
                      { id: 'EVEN', label: 'EVEN', diamond: null },
                      { id: 'RED', label: '', diamond: '#cb1d22' },
                      { id: 'BLACK', label: '', diamond: '#131519' },
                      { id: 'ODD', label: 'ODD', diamond: null },
                    ] as const
                  ).map(cell => {
                    const amt = bets[cell.id] || 0;
                    const isWin = winningBetIds.has(cell.id);
                    return (
                      <button
                        key={cell.id}
                        onClick={() => handlePlaceBet(cell.id)}
                        disabled={isSpinning}
                        className={`relative h-[34px] rounded-[2px] bg-[#074f28] border-[1.5px] border-white/90 flex items-center justify-center font-black text-[11px] text-white cursor-pointer active:scale-[0.96] ${
                          isWin ? 'ring-2 ring-yellow-300 bg-[#139c4d]' : ''
                        }`}
                        style={{ fontFamily: SERIF_FONT }}
                      >
                        {cell.diamond ? (
                          <span
                            className="w-[18px] h-[18px] rotate-45 border-[1.5px] border-white/85 block shadow-inner"
                            style={{ backgroundColor: cell.diamond }}
                          />
                        ) : (
                          cell.label
                        )}
                        {amt > 0 && <PlacedChip amount={amt} />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div aria-hidden="true" />
            </div>

            {/* Bottom Recessed Oval Chip Rack holding 6 tactile casino chips (exact frame 00:00!) */}
            <div className="mt-2.5 h-[48px] rounded-full bg-black/48 border border-white/10 shadow-[inset_0_3px_10px_rgba(0,0,0,0.75)] px-2 flex items-center justify-around">
              {CHIPS.map(chip => {
                const active = selectedChip === chip.value;
                return (
                  <button
                    key={chip.value}
                    onClick={() => {
                      wheelAudio.chip();
                      setSelectedChip(chip.value);
                    }}
                    disabled={isSpinning}
                    className={`relative w-[38px] h-[38px] rounded-full bg-gradient-to-br ${chip.bg} flex items-center justify-center font-mono font-black text-[10.5px] shadow-[0_3px_8px_rgba(0,0,0,0.65)] cursor-pointer transition-transform ${
                      active
                        ? 'scale-[1.18] ring-[2.5px] ring-[#fde047] shadow-[0_0_16px_rgba(253,224,71,0.85)] z-10'
                        : 'opacity-92 active:scale-95'
                    }`}
                    style={{
                      border: `3px dashed ${chip.ring}`,
                      color: chip.text,
                      textShadow: '0 1px 2px rgba(0,0,0,0.85)',
                    }}
                  >
                    <span className="w-[24px] h-[24px] rounded-full border border-white/40 flex items-center justify-center leading-none">
                      {chip.value}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: 4 LARGE GLOSSY CIRCULAR BUTTONS ALIGNED FLUSH WITH MAT & CHIP RACK */}
          <div className="flex flex-col justify-between items-center gap-2 w-[52px] shrink-0 pb-0.5">
            <button
              onClick={handleClearBets}
              disabled={isSpinning || totalBet <= 0}
              aria-label="Clear bets"
              className="w-[48px] h-[48px] rounded-full bg-gradient-to-b from-[#d9363c] via-[#a31c21] to-[#610d11] border-[1.8px] border-white/75 flex items-center justify-center shadow-[0_5px_12px_rgba(0,0,0,0.55)] cursor-pointer active:scale-95 disabled:opacity-45"
            >
              <X className="w-5 h-5 text-white stroke-[2.6]" />
            </button>

            <button
              onClick={handleUndoOrRepeat}
              disabled={isSpinning || (betStack.length === 0 && !canRepeat)}
              aria-label={canRepeat ? 'Repeat last bet' : 'Undo last chip'}
              title={canRepeat ? 'Repeat' : 'Undo'}
              className="w-[48px] h-[48px] rounded-full bg-gradient-to-b from-[#2ca861] via-[#177842] to-[#0b4726] border-[1.8px] border-white/75 flex items-center justify-center shadow-[0_5px_12px_rgba(0,0,0,0.55)] cursor-pointer active:scale-95 disabled:opacity-45"
            >
              <RotateCcw className="w-5 h-5 text-white stroke-[2.4]" />
            </button>

            <button
              onClick={handleDoubleBets}
              disabled={isSpinning || totalBet <= 0}
              aria-label="Double bets"
              className="w-[48px] h-[48px] rounded-full bg-gradient-to-b from-[#2ca861] via-[#177842] to-[#0b4726] border-[1.8px] border-white/75 flex items-center justify-center font-black text-[15px] text-white shadow-[0_5px_12px_rgba(0,0,0,0.55)] cursor-pointer active:scale-95 disabled:opacity-45"
              style={{ fontFamily: SERIF_FONT }}
            >
              ×2
            </button>

            <button
              onClick={handleSpin}
              disabled={isSpinning || totalBet <= 0}
              aria-label="Spin wheel"
              className={`w-[50px] h-[50px] rounded-full bg-gradient-to-b from-[#29db6f] via-[#15a84e] to-[#0a632c] border-2 border-white/90 flex items-center justify-center shadow-[0_0_18px_rgba(41,219,111,0.58),0_6px_14px_rgba(0,0,0,0.6)] cursor-pointer active:scale-95 disabled:opacity-45 disabled:shadow-none ${
                totalBet > 0 && !isSpinning ? 'ring-2 ring-emerald-200/70' : ''
              }`}
            >
              <RefreshCw
                className={`w-6 h-6 text-white stroke-[2.6] ${isSpinning ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* ==================== HELP / PAYTABLE MODAL ==================== */}
      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] rounded-2xl bg-[#072f19] border border-[#c7ae6a]/60 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-300/20 pb-2">
              <h3 className="text-sm font-black text-[#f3cf68]" style={{ fontFamily: SERIF_FONT }}>
                Mini Roulette (0–12) Payouts
              </h3>
              <button
                onClick={() => setShowHelp(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-emerald-100">Straight (0–12)</span>
                <span className="text-[#f3cf68] font-black">11 : 1 (12×)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-emerald-100">Row (2to1)</span>
                <span className="text-[#f3cf68] font-black">2 : 1 (3×)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-emerald-100">1–6 / 4–9 / 7–12</span>
                <span className="text-[#f3cf68] font-black">1 : 1 (2×)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-emerald-100">Red / Black / Even / Odd</span>
                <span className="text-[#f3cf68] font-black">1 : 1 (2×)</span>
              </div>
              <p className="text-[10.5px] text-emerald-200/80 pt-1 leading-relaxed">
                Green 0 par sirf Straight 0 bet jeet-ti hai. Red: 1, 3, 5, 8, 10, 12. Black: 2, 4, 6, 7, 9, 11. Chips: ₹5, ₹10, ₹25, ₹50, ₹100, ₹500.
              </p>
            </div>
            <button
              onClick={() => setShowHelp(false)}
              className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
