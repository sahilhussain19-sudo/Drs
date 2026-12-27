import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, HelpCircle, Minus, Play, Plus, Repeat, Volume2, VolumeX, X } from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

export interface PlinkoLiteProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
}

type RiskLevel = 'HIGH' | 'REGULAR' | 'LOW';

interface WinToast {
  id: number;
  mult: number;
  payout: number;
}

interface ActiveBall {
  id: number;
  bet: number;
  rows: number;
  risk: RiskLevel;
  path: number[]; // length = rows, values 0 (left) or 1 (right)
  targetSlot: number;
  startTime: number;
  totalDuration: number;
  stepDuration: number;
  lastHitRow: number;
  settled: boolean;
  el: SVGGElement | null;
}

const ROW_OPTIONS = [8, 9, 10, 11, 12, 13, 14, 15, 16] as const;
const BET_PRESETS = [10, 20, 50, 100, 200, 500, 1000, 2000] as const;
const MINI_STATS_KEY = 'ggb_mini_game_stats_v1';

function recordPlinkoStat(type: 'wager' | 'win' | 'loss', amount = 0) {
  try {
    const raw = localStorage.getItem(MINI_STATS_KEY);
    const data: Record<string, { wagered: number; won: number; rounds: number }> = raw ? JSON.parse(raw) : {};
    const cur = data.plinko ?? { wagered: 0, won: 0, rounds: 0 };
    if (type === 'wager') {
      cur.wagered += amount;
      cur.rounds += 1;
    } else if (type === 'win') {
      cur.won += amount;
    }
    data.plinko = cur;
    localStorage.setItem(MINI_STATS_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

/* Exact symmetric multiplier tables (rows + 1 buckets).
   REGULAR 8-row matches the reference video exactly: 6x, 3x, 1.7x, 1.1x, 0.5x, 1.1x, 1.7x, 3x, 6x */
const MULTIPLIERS: Record<RiskLevel, Record<number, number[]>> = {
  LOW: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    9: [5.6, 2, 1.6, 1, 0.7, 0.7, 1, 1.6, 2, 5.6],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 3, 8.9],
    11: [8.4, 3, 1.9, 1.3, 1, 0.7, 0.7, 1, 1.3, 1.9, 3, 8.4],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    13: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7, 0.7, 0.9, 1.2, 1.9, 3, 4, 8.1],
    14: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5, 1, 1.1, 1.3, 1.4, 1.9, 4, 7.1],
    15: [15, 8, 3, 2, 1.5, 1.1, 1, 0.7, 0.7, 1, 1.1, 1.5, 2, 3, 8, 15],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  REGULAR: {
    8: [6, 3, 1.7, 1.1, 0.5, 1.1, 1.7, 3, 6],
    9: [18, 4, 1.7, 0.9, 0.5, 0.5, 0.9, 1.7, 4, 18],
    10: [22, 5, 2, 1.4, 0.6, 0.4, 0.6, 1.4, 2, 5, 22],
    11: [24, 6, 3, 1.8, 0.7, 0.5, 0.5, 0.7, 1.8, 3, 6, 24],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    13: [43, 13, 6, 3, 1.3, 0.7, 0.4, 0.4, 0.7, 1.3, 3, 6, 13, 43],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2, 0.5, 1, 1.9, 4, 7, 15, 58],
    15: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3, 0.3, 0.5, 1.3, 3, 5, 11, 18, 88],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  HIGH: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    9: [43, 7, 2, 0.6, 0.2, 0.2, 0.6, 2, 7, 43],
    10: [76, 10, 3, 0.9, 0.3, 0.2, 0.3, 0.9, 3, 10, 76],
    11: [120, 14, 5.2, 1.4, 0.4, 0.2, 0.2, 0.4, 1.4, 5.2, 14, 120],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    13: [260, 37, 11, 4, 1, 0.2, 0.2, 0.2, 0.2, 1, 4, 11, 37, 260],
    14: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2, 0.2, 0.3, 1.9, 5, 18, 56, 420],
    15: [620, 83, 27, 8, 3, 0.5, 0.2, 0.2, 0.2, 0.2, 0.5, 3, 8, 27, 83, 620],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

/* Balloon pin color palette matching the reference video (center indigo -> mint -> purple -> magenta -> crimson) */
function getBucketPalette(index: number, total: number): {
  top: string;
  bottom: string;
  shadow: string;
} {
  const center = (total - 1) / 2;
  const distNorm = center > 0 ? Math.abs(index - center) / center : 0;
  if (distNorm >= 0.88) {
    return { top: '#ff3b5c', bottom: '#d6143c', shadow: 'rgba(214,20,60,0.42)' };
  }
  if (distNorm >= 0.65) {
    return { top: '#f02985', bottom: '#be185d', shadow: 'rgba(190,24,93,0.4)' };
  }
  if (distNorm >= 0.42) {
    return { top: '#a855f7', bottom: '#7e22ce', shadow: 'rgba(126,34,206,0.4)' };
  }
  if (distNorm >= 0.16) {
    return { top: '#2dd4bf', bottom: '#0d9488', shadow: 'rgba(13,148,136,0.42)' };
  }
  return { top: '#818cf8', bottom: '#4f46e5', shadow: 'rgba(79,70,229,0.4)' };
}

function formatBal(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatMult(m: number): string {
  return Number.isInteger(m) ? `${m}x` : `${m}x`;
}

/* Shared Web Audio bubbly sound engine inspired by the reference video */
let audioCtx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

const plinkoSfx = {
  drop(on: boolean) {
    if (!on) return;
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.085);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  },
  peg(on: boolean, row: number) {
    if (!on) return;
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft glossy glass-drop plop matching reference video
    const base = 540 + (row % 8) * 32 + (Math.random() - 0.5) * 45;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  },
  land(on: boolean, mult: number) {
    if (!on) return;
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = mult >= 3 ? [587, 784, 1046, 1318] : mult >= 1 ? [523, 659, 784] : [392, 330];
    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mult >= 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  },
  click(on: boolean) {
    if (!on) return;
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.04);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  },
};

/* Pyramid geometry helper (row 0 has 3 pegs, row N-1 has N+2 pegs -> N+1 buckets) */
const BOARD_W = 360;
const CENTER_X = BOARD_W / 2;

function getBoardGeometry(rows: number) {
  const bottomPegs = rows + 2;
  const maxUsableW = 334;
  const stepX = maxUsableW / (bottomPegs - 1);
  const pegRadius = Math.max(2.9, Math.min(5.2, stepX * 0.165));
  const ballRadius = Math.max(4.6, Math.min(8.2, stepX * 0.255));
  const stepY = Math.max(17.5, Math.min(31.5, 250 / rows));
  const nozzleY = 26;
  const firstPegY = nozzleY + Math.max(28, stepY * 1.12);
  const lastPegY = firstPegY + (rows - 1) * stepY;
  const bucketsY = lastPegY + Math.max(24, stepY * 0.92);
  const bucketW = stepX * 0.92;
  const bucketH = Math.max(28, Math.min(38, bucketW * 1.14));
  const boardH = bucketsY + bucketH + 18;
  return {
    stepX,
    stepY,
    pegRadius,
    ballRadius,
    nozzleY,
    firstPegY,
    lastPegY,
    bucketsY,
    bucketW,
    bucketH,
    boardH,
  };
}

export const PlinkoLiteGame: React.FC<PlinkoLiteProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [risk, setRisk] = useState<RiskLevel>('REGULAR');
  const [rows, setRows] = useState<number>(8);
  const [bet, setBet] = useState<number>(20);
  const [autoMode, setAutoMode] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [showBetPicker, setShowBetPicker] = useState(false);
  const [winToast, setWinToast] = useState<WinToast | null>(null);
  const [landedBucket, setLandedBucket] = useState<{ idx: number; stamp: number } | null>(null);
  const [ballIds, setBallIds] = useState<number[]>([]);
  const [history, setHistory] = useState<Array<{ id: number; mult: number; color: string }>>([]);

  const ballsRef = useRef<ActiveBall[]>([]);
  const ballIdCounterRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pegRefs = useRef<Map<string, SVGCircleElement>>(new Map());
  const soundOnRef = useRef(soundOn);
  const userBalanceRef = useRef(userBalance);
  const betRef = useRef(bet);
  const rowsRef = useRef(rows);
  const riskRef = useRef(risk);
  const autoModeRef = useRef(autoMode);

  soundOnRef.current = soundOn;
  userBalanceRef.current = userBalance;
  betRef.current = bet;
  rowsRef.current = rows;
  riskRef.current = risk;
  autoModeRef.current = autoMode;

  const geo = useMemo(() => getBoardGeometry(rows), [rows]);
  const geoRef = useRef(geo);
  geoRef.current = geo;

  const mults = MULTIPLIERS[risk][rows] ?? MULTIPLIERS.REGULAR[8];

  // Build static peg grid once per `rows` change
  const pegs = useMemo(() => {
    const list: Array<{ r: number; c: number; x: number; y: number; key: string }> = [];
    for (let r = 0; r < rows; r++) {
      const count = r + 3;
      for (let c = 0; c < count; c++) {
        const x = CENTER_X + (c - (count - 1) / 2) * geo.stepX;
        const y = geo.firstPegY + r * geo.stepY;
        list.push({ r, c, x, y, key: `${r}_${c}` });
      }
    }
    return list;
  }, [rows, geo]);

  const pulsePeg = (r: number, c: number) => {
    const el = pegRefs.current.get(`${r}_${c}`);
    if (!el) return;
    el.classList.remove('plinko-peg-hit');
    // force reflow so repeated hits replay crisply
    void el.getBoundingClientRect();
    el.classList.add('plinko-peg-hit');
  };

  const showToast = (mult: number, payout: number) => {
    const id = Date.now() + Math.random();
    setWinToast({ id, mult, payout });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setWinToast((cur) => (cur && cur.id === id ? null : cur));
    }, 1850);
  };

  // Single unified 60/120fps physics animation loop mutating SVG transforms directly (zero React re-renders per frame!)
  const startLoop = () => {
    if (rafRef.current !== null) return;
    const tick = (now: number) => {
      const active = ballsRef.current;
      let anyAlive = false;

      for (const ball of active) {
        if (ball.settled) continue;
        anyAlive = true;

        const elapsed = now - ball.startTime;
        const g = getBoardGeometry(ball.rows);
        const dropIntro = 200;
        const settleDrop = 210;
        const bounceSpan = ball.rows * ball.stepDuration;
        const total = dropIntro + bounceSpan + settleDrop;

        let bx = CENTER_X;
        let by = g.nozzleY;
        let scale = 1;

        if (elapsed < dropIntro) {
          // Drop smoothly out of the obsidian nozzle onto center peg of row 0
          const t = Math.max(0, Math.min(1, elapsed / dropIntro));
          const easeIn = t * t;
          bx = CENTER_X;
          by = g.nozzleY + (g.firstPegY - g.pegRadius - g.ballRadius - g.nozzleY) * easeIn;
          if (t > 0.92 && ball.lastHitRow < 0) {
            ball.lastHitRow = 0;
            pulsePeg(0, 1);
            plinkoSfx.peg(soundOnRef.current, 0);
          }
        } else if (elapsed < dropIntro + bounceSpan) {
          const bElapsed = elapsed - dropIntro;
          const seg = Math.min(ball.rows - 1, Math.floor(bElapsed / ball.stepDuration));
          const segT = (bElapsed - seg * ball.stepDuration) / ball.stepDuration;

          // Compute exact horizontal peg column position at start & end of segment
          let rightsBefore = 0;
          for (let i = 0; i < seg; i++) rightsBefore += ball.path[i];
          const rightsAfter = rightsBefore + ball.path[seg];

          const startX = CENTER_X + (rightsBefore - seg / 2) * g.stepX;
          const endX = CENTER_X + (rightsAfter - (seg + 1) / 2) * g.stepX;

          const startY = g.firstPegY + seg * g.stepY - g.pegRadius - g.ballRadius;
          const endY =
            seg < ball.rows - 1
              ? g.firstPegY + (seg + 1) * g.stepY - g.pegRadius - g.ballRadius
              : g.lastPegY + g.stepY * 0.42;

          // Smooth horizontal velocity + realistic gravity-bounce parabolic hop upward off each peg!
          const hopHeight = g.stepY * 0.44;
          const arcY = -4 * hopHeight * segT * (1 - segT);
          bx = startX + (endX - startX) * segT;
          by = startY + (endY - startY) * (segT * segT * 0.65 + segT * 0.35) + arcY;

          // Subtle micro-squash right after peg impact
          if (segT < 0.14) {
            scale = 1 + Math.sin((segT / 0.14) * Math.PI) * 0.12;
          }

          if (ball.lastHitRow < seg + 1 && segT > 0.94 && seg + 1 < ball.rows) {
            ball.lastHitRow = seg + 1;
            const pegCol = rightsAfter + 1;
            pulsePeg(seg + 1, pegCol);
            plinkoSfx.peg(soundOnRef.current, seg + 1);
          }
        } else {
          // Final drop straight into the target balloon pin bucket
          const sElapsed = elapsed - (dropIntro + bounceSpan);
          const t = Math.max(0, Math.min(1, sElapsed / settleDrop));
          const finalX = CENTER_X + (ball.targetSlot - ball.rows / 2) * g.stepX;
          const startY = g.lastPegY + g.stepY * 0.42;
          const endY = g.bucketsY + 8;
          bx = finalX;
          by = startY + (endY - startY) * (t * t);
          scale = t > 0.8 ? 1 - (t - 0.8) * 1.6 : 1;

          if (elapsed >= total) {
            ball.settled = true;
            const payout = Math.round(ball.bet * (MULTIPLIERS[ball.risk][ball.rows]?.[ball.targetSlot] ?? 0.5) * 100) / 100;
            const mult = MULTIPLIERS[ball.risk][ball.rows]?.[ball.targetSlot] ?? 0.5;
            gameEngine.adjustUserBalance(payout);
            if (payout >= ball.bet) {
              recordPlinkoStat('win', payout);
            } else {
              recordPlinkoStat('loss');
            }
            plinkoSfx.land(soundOnRef.current, mult);
            setLandedBucket({ idx: ball.targetSlot, stamp: Date.now() });
            showToast(mult, payout);
            const pal = getBucketPalette(ball.targetSlot, ball.rows + 1);
            setHistory((prev) => [{ id: ball.id, mult, color: pal.top }, ...prev].slice(0, 7));
            setBallIds((prev) => prev.filter((id) => id !== ball.id));
            continue;
          }
        }

        if (ball.el) {
          ball.el.setAttribute('transform', `translate(${bx.toFixed(2)}, ${by.toFixed(2)}) scale(${scale.toFixed(3)})`);
        }
      }

      ballsRef.current = ballsRef.current.filter((b) => !b.settled);
      if (anyAlive && ballsRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const dropBall = () => {
    const curBet = betRef.current;
    if (userBalanceRef.current < curBet) {
      setAutoMode(false);
      onOpenWallet();
      return;
    }

    const curRows = rowsRef.current;
    const curRisk = riskRef.current;
    gameEngine.adjustUserBalance(-curBet);
    recordPlinkoStat('wager', curBet);
    plinkoSfx.drop(soundOnRef.current);

    const path: number[] = [];
    let rights = 0;
    for (let i = 0; i < curRows; i++) {
      const goRight = Math.random() < 0.5 ? 0 : 1;
      path.push(goRight);
      rights += goRight;
    }

    const stepDuration = Math.max(155, Math.min(235, 1950 / curRows));
    const id = ballIdCounterRef.current++;
    const newBall: ActiveBall = {
      id,
      bet: curBet,
      rows: curRows,
      risk: curRisk,
      path,
      targetSlot: rights,
      startTime: performance.now(),
      stepDuration,
      totalDuration: 200 + curRows * stepDuration + 210,
      lastHitRow: -1,
      settled: false,
      el: null,
    };

    ballsRef.current.push(newBall);
    setBallIds((prev) => [...prev, id]);
    startLoop();
  };

  // Auto-play rhythm matching reference video (~1.1s–1.4s smooth stream)
  useEffect(() => {
    if (!autoMode) {
      if (autoTimerRef.current) {
        window.clearInterval(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      return;
    }
    dropBall();
    autoTimerRef.current = window.setInterval(() => {
      if (!autoModeRef.current) return;
      if (userBalanceRef.current < betRef.current) {
        setAutoMode(false);
        return;
      }
      if (ballsRef.current.length < 8) {
        dropBall();
      }
    }, 1150);
    return () => {
      if (autoTimerRef.current) {
        window.clearInterval(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [autoMode]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (autoTimerRef.current) window.clearInterval(autoTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const hasActiveBalls = ballIds.length > 0;

  const decreaseBet = () => {
    plinkoSfx.click(soundOn);
    setBet((cur) => {
      const idx = BET_PRESETS.findIndex((p) => p >= cur);
      if (idx > 0) return BET_PRESETS[idx - 1];
      return Math.max(10, cur - 10);
    });
  };

  const increaseBet = () => {
    plinkoSfx.click(soundOn);
    setBet((cur) => {
      const next = BET_PRESETS.find((p) => p > cur);
      return next ?? Math.min(5000, cur + 500);
    });
  };

  const handleRowChange = (r: number) => {
    if (hasActiveBalls) return;
    plinkoSfx.click(soundOn);
    setRows(r);
    setLandedBucket(null);
  };

  const handleRiskChange = (next: RiskLevel) => {
    if (hasActiveBalls) return;
    plinkoSfx.click(soundOn);
    setRisk(next);
    setLandedBucket(null);
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-between relative overflow-hidden select-none text-slate-800"
      style={{
        background:
          'radial-gradient(circle at 50% 18%, #ffffff 0%, #f9f6ff 45%, #f1ecfa 100%)',
      }}
    >
      {/* Subtle CSS animations for peg impact ripple & balloon bounce */}
      <style>{`
        @keyframes plinkoPegPop {
          0% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(236,72,153,0)); }
          35% { transform: scale(1.62); filter: drop-shadow(0 0 8px rgba(244,63,94,0.8)); }
          100% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(236,72,153,0)); }
        }
        .plinko-peg-hit {
          transform-box: fill-box;
          transform-origin: center;
          animation: plinkoPegPop 280ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes plinkoBucketBounce {
          0% { transform: translateY(0) scale(1); }
          35% { transform: translateY(7px) scale(1.12, 0.9); }
          70% { transform: translateY(-3px) scale(0.98, 1.04); }
          100% { transform: translateY(0) scale(1); }
        }
        .plinko-bucket-hit {
          transform-box: fill-box;
          transform-origin: center top;
          animation: plinkoBucketBounce 400ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes plinkoToastPop {
          0% { opacity: 0; transform: translate(-50%, -10px) scale(0.86); }
          18% { opacity: 1; transform: translate(-50%, 0) scale(1.04); }
          32% { transform: translate(-50%, 0) scale(1); }
          82% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -8px) scale(0.95); }
        }
        .plinko-toast {
          animation: plinkoToastPop 1850ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes plinkoPlayPulse {
          0%, 100% { box-shadow: 0 10px 26px rgba(244,63,94,0.34), 0 0 0 0 rgba(244,63,94,0.22); }
          50% { box-shadow: 0 14px 32px rgba(244,63,94,0.46), 0 0 0 10px rgba(244,63,94,0); }
        }
        .plinko-play-pulse {
          animation: plinkoPlayPulse 2.4s ease-in-out infinite;
        }
      `}</style>

      {/* ==================== TOP BAR (Reference Video Layout) ==================== */}
      <header className="relative z-20 w-full max-w-[430px] mx-auto px-3 pt-4 flex items-start justify-between gap-2">
        {/* Left: Back + Help glossy circular pills */}
        <div className="flex flex-col items-center gap-2 shrink-0 pt-1">
          <button
            type="button"
            onClick={() => {
              plinkoSfx.click(soundOn);
              setAutoMode(false);
              onBack();
            }}
            aria-label="Back to Lobby"
            className="w-10 h-10 rounded-full bg-white shadow-[0_6px_18px_rgba(124,104,178,0.16)] border border-purple-100 grid place-items-center text-slate-600 active:scale-95 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              plinkoSfx.click(soundOn);
              setShowHelp(true);
            }}
            aria-label="Rules & Sound"
            className="w-10 h-10 rounded-full bg-white shadow-[0_6px_18px_rgba(124,104,178,0.16)] border border-purple-100 grid place-items-center text-slate-700 font-black active:scale-95 transition"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>

        {/* Center: Iconic Blush-Glow Balance Pill + Floating Mint WIN Toast */}
        <div className="relative flex-1 flex flex-col items-center pt-1 min-w-0">
          <div className="w-full max-w-[204px] h-[52px] rounded-full bg-gradient-to-b from-[#fff7fa] to-white border-2 border-[#f8d7e4] shadow-[0_8px_26px_rgba(244,63,94,0.16),inset_0_2px_4px_rgba(255,255,255,0.9)] px-3 flex items-center justify-between gap-2">
            <span className="text-[17px] font-black tracking-tight tabular-nums text-[#d61a60] truncate">
              {formatBal(userBalance)}
            </span>
            <button
              type="button"
              onClick={() => {
                plinkoSfx.click(soundOn);
                onOpenWallet();
              }}
              aria-label="Add balance"
              className="w-8 h-8 rounded-full bg-gradient-to-b from-[#fde68a] via-[#fbbf24] to-[#f59e0b] text-white shadow-[0_4px_12px_rgba(245,158,11,0.45)] grid place-items-center shrink-0 active:scale-90 transition"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
            </button>
          </div>

          {/* Floating mint-green WIN toast directly under balance pill */}
          {winToast && (
            <div
              key={winToast.id}
              className="plinko-toast pointer-events-none absolute top-[60px] left-1/2 z-30 whitespace-nowrap rounded-2xl bg-gradient-to-r from-[#d1fae5] via-[#a7f3d0] to-[#d1fae5] border border-[#6ee7b7] px-4 py-1.5 shadow-[0_10px_26px_rgba(16,185,129,0.28)]"
            >
              <span className="text-[12px] font-black tracking-wide text-[#065f46] tabular-nums">
                WIN! {formatMult(winToast.mult).toUpperCase()} = {formatBal(winToast.payout)}
              </span>
            </div>
          )}

          {/* Subtle recent multiplier trail beads */}
          {history.length > 0 && !winToast && (
            <div className="mt-2 flex items-center justify-center gap-1 flex-wrap max-w-[204px]">
              {history.slice(0, 6).map((h) => (
                <span
                  key={h.id}
                  style={{ backgroundColor: h.color }}
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-black text-white shadow-sm leading-none tabular-nums"
                >
                  {formatMult(h.mult)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right: Floating RISK LEVEL card (HIGH / REGULAR / LOW) */}
        <div className="w-[90px] rounded-2xl bg-white/95 backdrop-blur-sm border border-purple-100/90 shadow-[0_10px_28px_rgba(124,104,178,0.16)] p-1.5 shrink-0 flex flex-col gap-1">
          <div className="text-[8.5px] font-black tracking-widest text-center text-slate-500 uppercase pt-0.5">
            RISK LEVEL
          </div>
          {(['HIGH', 'REGULAR', 'LOW'] as RiskLevel[]).map((level) => {
            const active = risk === level;
            const activeStyle =
              level === 'HIGH'
                ? 'bg-gradient-to-b from-[#fff1f2] to-[#ffe4e6] border border-[#fb7185] text-[#e11d48] shadow-[0_3px_10px_rgba(244,63,94,0.22)]'
                : level === 'REGULAR'
                  ? 'bg-gradient-to-b from-[#fefce8] to-[#fef3c7] border border-[#fbbf24] text-[#d97706] shadow-[0_3px_10px_rgba(245,158,11,0.24)]'
                  : 'bg-gradient-to-b from-[#ecfdf5] to-[#d1fae5] border border-[#34d399] text-[#059669] shadow-[0_3px_10px_rgba(16,185,129,0.22)]';
            return (
              <button
                key={level}
                type="button"
                disabled={hasActiveBalls}
                onClick={() => handleRiskChange(level)}
                className={`h-[26px] rounded-xl text-[9.5px] font-black tracking-wide transition active:scale-95 disabled:opacity-75 ${
                  active
                    ? activeStyle
                    : 'bg-slate-50/70 border border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                {level}
              </button>
            );
          })}
        </div>
      </header>

      {/* ==================== CENTER PLINKO BOARD ==================== */}
      <main className="relative z-10 w-full max-w-[430px] mx-auto px-2 flex-1 flex flex-col items-center justify-center">
        <div className="w-full max-w-[392px] relative">
          <svg
            viewBox={`0 0 ${BOARD_W} ${geo.boardH}`}
            className="w-full h-auto block overflow-visible"
            aria-label="Plinko Board"
          >
            <defs>
              {/* Glossy obsidian nozzle hole */}
              <radialGradient id="plinkoNozzleOuter" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
                <stop offset="65%" stopColor="#a78bfa" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="plinkoNozzleHole" cx="42%" cy="34%" r="70%">
                <stop offset="0%" stopColor="#3c3a62" />
                <stop offset="55%" stopColor="#161433" />
                <stop offset="100%" stopColor="#09071a" />
              </radialGradient>

              {/* Pearl-lavender glossy 3D peg */}
              <radialGradient id="plinkoPegGrad" cx="34%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="48%" stopColor="#dfd7f2" />
                <stop offset="88%" stopColor="#b9a8dc" />
                <stop offset="100%" stopColor="#9c89c9" />
              </radialGradient>

              {/* Ruby-pink 3D bouncing sphere */}
              <radialGradient id="plinkoBallGrad" cx="32%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#ff9ec2" />
                <stop offset="32%" stopColor="#ff3b7f" />
                <stop offset="78%" stopColor="#d90d56" />
                <stop offset="100%" stopColor="#990639" />
              </radialGradient>

              {/* Soft glow filter for balls */}
              <filter id="plinkoBallGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#f43f5e" floodOpacity="0.48" />
              </filter>

              {/* Soft shadow under pegs */}
              <filter id="plinkoPegShadow" x="-50%" y="-50%" width="200%" height="220%">
                <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#7c68b2" floodOpacity="0.28" />
              </filter>

              {/* Per-bucket teardrop gradients */}
              {mults.map((_, i) => {
                const pal = getBucketPalette(i, mults.length);
                return (
                  <linearGradient key={i} id={`plinkoBkt_${i}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={pal.top} />
                    <stop offset="100%" stopColor={pal.bottom} />
                  </linearGradient>
                );
              })}
            </defs>

            {/* Top Drop Nozzle Hole (exact video look) */}
            <circle cx={CENTER_X} cy={geo.nozzleY} r="22" fill="url(#plinkoNozzleOuter)" />
            <circle
              cx={CENTER_X}
              cy={geo.nozzleY}
              r="14.5"
              fill="#e9e3f7"
              opacity="0.95"
            />
            <circle
              cx={CENTER_X}
              cy={geo.nozzleY}
              r="11.5"
              fill="url(#plinkoNozzleHole)"
            />
            <ellipse
              cx={CENTER_X - 3}
              cy={geo.nozzleY - 4}
              rx="4"
              ry="1.8"
              fill="#ffffff"
              opacity="0.22"
              transform={`rotate(-22 ${CENTER_X - 3} ${geo.nozzleY - 4})`}
            />

            {/* Glossy Pearl-Lavender Peg Pyramid */}
            <g filter="url(#plinkoPegShadow)">
              {pegs.map((peg) => (
                <circle
                  key={peg.key}
                  ref={(node) => {
                    if (node) pegRefs.current.set(peg.key, node);
                    else pegRefs.current.delete(peg.key);
                  }}
                  cx={peg.x}
                  cy={peg.y}
                  r={geo.pegRadius}
                  fill="url(#plinkoPegGrad)"
                />
              ))}
            </g>

            {/* Bottom Teardrop / Balloon Multiplier Pins (pointing UP just like video!) */}
            <g>
              {mults.map((m, i) => {
                const bx = CENTER_X + (i - rows / 2) * geo.stepX;
                const by = geo.bucketsY;
                const halfW = geo.bucketW / 2;
                const tipH = 6.5;
                const bodyTop = by + tipH;
                const bodyH = geo.bucketH - tipH;
                const rad = Math.min(8, halfW * 0.56);
                const isLanded = landedBucket && landedBucket.idx === i;
                const pal = getBucketPalette(i, mults.length);
                const fontSize =
                  rows >= 15 ? 7 : rows >= 13 ? 7.8 : rows >= 11 ? 8.8 : rows >= 9 ? 9.8 : 10.6;
                // Inverted teardrop/tag path with rounded body and upward pointer tip
                const d = [
                  `M ${bx} ${by}`,
                  `L ${bx + Math.min(5.5, halfW * 0.45)} ${bodyTop + 0.5}`,
                  `Q ${bx + halfW} ${bodyTop + 0.5} ${bx + halfW} ${bodyTop + rad}`,
                  `L ${bx + halfW} ${bodyTop + bodyH - rad}`,
                  `Q ${bx + halfW} ${bodyTop + bodyH} ${bx + halfW - rad} ${bodyTop + bodyH}`,
                  `L ${bx - halfW + rad} ${bodyTop + bodyH}`,
                  `Q ${bx - halfW} ${bodyTop + bodyH} ${bx - halfW} ${bodyTop + bodyH - rad}`,
                  `L ${bx - halfW} ${bodyTop + rad}`,
                  `Q ${bx - halfW} ${bodyTop + 0.5} ${bx - Math.min(5.5, halfW * 0.45)} ${bodyTop + 0.5}`,
                  'Z',
                ].join(' ');

                return (
                  <g
                    key={isLanded ? `${i}_${landedBucket.stamp}` : i}
                    className={isLanded ? 'plinko-bucket-hit' : undefined}
                    style={{ filter: `drop-shadow(0 5px 8px ${pal.shadow})` }}
                  >
                    <path d={d} fill={`url(#plinkoBkt_${i})`} />
                    {/* Glossy top sheen */}
                    <path
                      d={`M ${bx - halfW + rad * 0.9} ${bodyTop + 3.5} L ${bx + halfW - rad * 0.9} ${bodyTop + 3.5}`}
                      stroke="#ffffff"
                      strokeOpacity="0.38"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <text
                      x={bx}
                      y={bodyTop + bodyH * 0.62}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={fontSize}
                      fontWeight="900"
                      style={{
                        fontFamily: 'system-ui, -apple-system, sans-serif',
                        letterSpacing: '-0.02em',
                      }}
                    >
                      {formatMult(m)}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Active 3D Ruby-Pink Balls (directly animated at 60/120fps via refs) */}
            <g>
              {ballIds.map((id) => (
                <g
                  key={id}
                  ref={(node) => {
                    const b = ballsRef.current.find((item) => item.id === id);
                    if (b) b.el = node;
                  }}
                  transform={`translate(${CENTER_X}, ${geo.nozzleY})`}
                  filter="url(#plinkoBallGlow)"
                >
                  <circle r={geo.ballRadius} fill="url(#plinkoBallGrad)" />
                  <ellipse
                    cx={-geo.ballRadius * 0.32}
                    cy={-geo.ballRadius * 0.34}
                    rx={geo.ballRadius * 0.3}
                    ry={geo.ballRadius * 0.2}
                    fill="#ffffff"
                    opacity="0.88"
                    transform={`rotate(-28 ${-geo.ballRadius * 0.32} ${-geo.ballRadius * 0.34})`}
                  />
                </g>
              ))}
            </g>
          </svg>
        </div>
      </main>

      {/* ==================== BOTTOM CONTROLS (Reference Video Layout) ==================== */}
      <footer className="relative z-20 w-full max-w-[430px] mx-auto px-3 pb-5 pt-2 flex flex-col gap-4">
        {/* ROWS Selector Bar (8 .. 16) */}
        <div className="flex items-center gap-2">
          <span className="text-[10.5px] font-black tracking-wider text-slate-600 uppercase shrink-0">
            ROWS
          </span>
          <div className="flex-1 h-10 rounded-full bg-[#efebf7]/90 border border-white shadow-[inset_0_2px_6px_rgba(124,104,178,0.12)] px-1 flex items-center justify-between">
            {ROW_OPTIONS.map((r) => {
              const active = rows === r;
              return (
                <button
                  key={r}
                  type="button"
                  disabled={hasActiveBalls}
                  onClick={() => handleRowChange(r)}
                  className={`flex-1 h-8 rounded-full text-[11.5px] font-black transition active:scale-95 disabled:opacity-65 ${
                    active
                      ? 'bg-gradient-to-b from-white to-[#ede5ff] text-[#6d28d9] shadow-[0_4px_12px_rgba(109,40,217,0.22)] ring-1 ring-[#c4b5fd]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom 3 Controls: SET AMOUNT + Orange (-), Iconic Pink Play (▶), Auto Toggle */}
        <div className="flex items-center justify-between gap-2 relative">
          {/* Bet Amount Popover */}
          {showBetPicker && (
            <div className="absolute bottom-[88px] left-0 z-40 w-[236px] rounded-2xl bg-white/98 backdrop-blur-md border border-purple-100 shadow-[0_14px_38px_rgba(91,33,182,0.22)] p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Select Amount
                </span>
                <button
                  type="button"
                  onClick={() => setShowBetPicker(false)}
                  className="w-6 h-6 rounded-full bg-slate-100 grid place-items-center text-slate-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {BET_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      plinkoSfx.click(soundOn);
                      setBet(p);
                      setShowBetPicker(false);
                    }}
                    className={`h-8 rounded-xl text-[11px] font-black tabular-nums transition active:scale-95 ${
                      bet === p
                        ? 'bg-gradient-to-b from-[#ff5c93] to-[#e11d58] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-purple-50'
                    }`}
                  >
                    ₹{p}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={decreaseBet}
                  className="flex-1 h-8 rounded-xl bg-amber-100 text-amber-800 font-black text-xs flex items-center justify-center gap-1 active:scale-95"
                >
                  <Minus className="w-3.5 h-3.5" /> Less
                </button>
                <button
                  type="button"
                  onClick={increaseBet}
                  className="flex-1 h-8 rounded-xl bg-emerald-100 text-emerald-800 font-black text-xs flex items-center justify-center gap-1 active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" /> More
                </button>
              </div>
            </div>
          )}

          {/* Left: SET AMOUNT Pill with iconic golden-orange (-) button */}
          <div className="flex-1 max-w-[138px] h-[54px] rounded-full bg-white border border-purple-100/90 shadow-[0_8px_24px_rgba(124,104,178,0.16)] pl-3 pr-1.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                plinkoSfx.click(soundOn);
                setShowBetPicker((v) => !v);
              }}
              className="flex flex-col items-start min-w-0 leading-tight text-left active:scale-95 transition"
            >
              <span className="text-[8px] font-black tracking-wider text-slate-400 uppercase">
                SET AMOUNT
              </span>
              <span className="text-[13px] font-black text-slate-800 tabular-nums truncate">
                ₹{bet}
              </span>
            </button>
            <button
              type="button"
              onClick={decreaseBet}
              aria-label="Decrease amount"
              className="w-10 h-10 rounded-full bg-gradient-to-b from-[#fde68a] via-[#fbbf24] to-[#f59e0b] text-white shadow-[0_5px_14px_rgba(245,158,11,0.42)] grid place-items-center shrink-0 active:scale-90 transition"
            >
              <Minus className="w-5 h-5 stroke-[3.2]" />
            </button>
          </div>

          {/* Center: Giant Glowing Pink Circular PLAY Button */}
          <button
            type="button"
            onClick={() => {
              setShowBetPicker(false);
              dropBall();
            }}
            aria-label="Drop Ball"
            className="w-[82px] h-[82px] rounded-full p-2 bg-gradient-to-b from-[#ffe4ef] to-[#ffffff] border border-[#fbcfe8] shrink-0 active:scale-90 transition plinko-play-pulse flex items-center justify-center"
          >
            <div className="w-full h-full rounded-full bg-gradient-to-b from-[#ff6a9c] via-[#ff2c73] to-[#db1453] shadow-[inset_0_3px_6px_rgba(255,255,255,0.42)] grid place-items-center">
              <Play className="w-8 h-8 text-white fill-white ml-1" />
            </div>
          </button>

          {/* Right: Glossy Auto-Play Toggle Switch */}
          <button
            type="button"
            onClick={() => {
              plinkoSfx.click(soundOn);
              setShowBetPicker(false);
              setAutoMode((v) => !v);
            }}
            aria-label="Toggle auto play"
            className={`flex-1 max-w-[138px] h-[54px] rounded-full border p-1.5 flex items-center transition shadow-[0_8px_24px_rgba(124,104,178,0.16)] ${
              autoMode
                ? 'bg-gradient-to-r from-[#ede9fe] to-[#ddd6fe] border-[#a78bfa] flex-row-reverse'
                : 'bg-white border-purple-100/90 flex-row'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-full grid place-items-center transition-all shadow-[0_4px_12px_rgba(109,40,217,0.22)] shrink-0 ${
                autoMode
                  ? 'bg-gradient-to-b from-[#8b5cf6] to-[#6d28d9] text-white'
                  : 'bg-gradient-to-b from-[#f5f3ff] to-[#ede9fe] text-[#7c3aed] border border-[#ddd6fe]'
              }`}
            >
              <Repeat className={`w-4 h-4 stroke-[2.6] ${autoMode ? 'animate-spin' : ''}`} style={{ animationDuration: '2.6s' }} />
            </div>
            <span
              className={`flex-1 text-center text-[10px] font-black tracking-wider uppercase ${
                autoMode ? 'text-[#6d28d9] pl-1' : 'text-slate-400 pr-1'
              }`}
            >
              {autoMode ? 'AUTO' : 'OFF'}
            </span>
          </button>
        </div>
      </footer>

      {/* ==================== HELP & SOUND MODAL ==================== */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-[340px] rounded-3xl bg-white border border-purple-100 shadow-2xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-800">Plinko Lite Rules</h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="w-8 h-8 rounded-full bg-slate-100 grid place-items-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="text-xs font-semibold text-slate-600 space-y-2 leading-relaxed">
              <li>• Choose <strong>Risk Level</strong> (LOW, REGULAR, HIGH) and <strong>Rows</strong> (8–16).</li>
              <li>• Tap <strong>SET AMOUNT</strong> to pick bet size, or press the orange <strong>−</strong> button to lower it.</li>
              <li>• Press the pink <strong>▶</strong> button to drop a ball, or turn <strong>AUTO</strong> on for continuous drops.</li>
              <li>• Each ball bounces through the pearl pegs and pays out the multiplier balloon it lands in!</li>
            </ul>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="w-full h-11 rounded-2xl bg-[#f3effc] border border-[#ddd6fe] text-[#5b21b6] font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {soundOn ? 'Sound Effects: ON' : 'Sound Effects: OFF'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlinkoLiteGame;
