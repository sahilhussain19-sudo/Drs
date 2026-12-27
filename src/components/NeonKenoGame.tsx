import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  Volume2,
  VolumeX,
  Shuffle,
  Trash2,
  Play,
  Minus,
  Plus,
  Loader2,
  Sparkles,
  History,
  X,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

interface NeonKenoGameProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
  onOpenAdmin?: () => void;
}

type KenoPhase = 'IDLE' | 'DRAWING' | 'PAYING' | 'RESETTING';

interface KenoHistoryRow {
  id: string;
  spots: number;
  hits: number;
  bet: number;
  multiplier: number;
  payout: number;
  won: boolean;
  ts: string;
}

// Unified SVG Coordinate Space (1:1 ratio match to user's screenshot: 1280px -> 390px)
const VB_W = 390;
const VB_H = 372;
const DRUM_CX = 195;
const DRUM_CY = 70;
const DRUM_R = 66;
const PIPE_LEFT_X = 20;
const PIPE_RIGHT_X = 370;
const EXIT_PORT_Y = 60; // right upper exit mouth from glass drum
const RETURN_PORT_Y = 96; // left lower return mouth back into glass drum
const PIPE_BOT_Y = 348;
const CORNER_R = 22;

// 6x6 dashboard exact screenshot bounds (wide 1.78:1 rectangular tiles floating cleanly between pipes)
const BOARD_X = 43;
const BOARD_Y = 136;
const BOARD_W = 304;
const BOARD_H = 186;

// Exact bottom tray slot X coordinates for balls 0..9 cleanly between both bottom brass clamps (x=46 & x=344)
function getTraySlotX(slotIdx: number): number {
  const startX = 62;
  const endX = 328;
  return startX + (slotIdx * (endX - startX)) / 9;
}

interface Point {
  x: number;
  y: number;
}

interface CachedPolyline {
  pts: Point[];
  cum: number[];
  totalLen: number;
}

function buildRoundedPath(vertices: Point[], radius: number): CachedPolyline {
  const pts: Point[] = [];
  if (vertices.length < 2) return { pts: vertices, cum: [0], totalLen: 0 };
  pts.push(vertices[0]);

  for (let i = 1; i < vertices.length - 1; i++) {
    const prev = vertices[i - 1];
    const curr = vertices[i];
    const next = vertices[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radius, len1 * 0.48, len2 * 0.48);
    const pStart = { x: curr.x + (v1x / len1) * r, y: curr.y + (v1y / len1) * r };
    const pEnd = { x: curr.x + (v2x / len2) * r, y: curr.y + (v2y / len2) * r };

    const segs = 14;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const omt = 1 - t;
      pts.push({
        x: omt * omt * pStart.x + 2 * omt * t * curr.x + t * t * pEnd.x,
        y: omt * omt * pStart.y + 2 * omt * t * curr.y + t * t * pEnd.y,
      });
    }
  }

  pts.push(vertices[vertices.length - 1]);

  // Precompute cumulative arc-length ONCE so every rAF frame is O(log n) with zero allocations
  const cum: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(totalLen);
  }
  return { pts, cum, totalLen };
}

function samplePolyline(poly: CachedPolyline, tNorm: number): Point {
  const { pts, cum, totalLen } = poly;
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1 || totalLen <= 0) return pts[0];
  const target = Math.max(0, Math.min(1, tNorm)) * totalLen;
  let lo = 1;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const segLen = cum[lo] - cum[lo - 1] || 1;
  const local = (target - cum[lo - 1]) / segLen;
  return {
    x: pts[lo - 1].x + (pts[lo].x - pts[lo - 1].x) * local,
    y: pts[lo - 1].y + (pts[lo].y - pts[lo - 1].y) * local,
  };
}

// Smooth geometric glass tube loop matching reference video (right upper exit, left lower return)
const RIGHT_PIPE_SVG_D = [
  `M ${DRUM_CX + DRUM_R - 4} ${EXIT_PORT_Y}`,
  `L ${PIPE_RIGHT_X - CORNER_R} ${EXIT_PORT_Y}`,
  `Q ${PIPE_RIGHT_X} ${EXIT_PORT_Y} ${PIPE_RIGHT_X} ${EXIT_PORT_Y + CORNER_R}`,
  `L ${PIPE_RIGHT_X} ${PIPE_BOT_Y - CORNER_R}`,
  `Q ${PIPE_RIGHT_X} ${PIPE_BOT_Y} ${PIPE_RIGHT_X - CORNER_R} ${PIPE_BOT_Y}`,
  `L ${getTraySlotX(9) + 12} ${PIPE_BOT_Y}`,
].join(' ');

const LEFT_PIPE_SVG_D = [
  `M ${getTraySlotX(0) - 12} ${PIPE_BOT_Y}`,
  `L ${PIPE_LEFT_X + CORNER_R} ${PIPE_BOT_Y}`,
  `Q ${PIPE_LEFT_X} ${PIPE_BOT_Y} ${PIPE_LEFT_X} ${PIPE_BOT_Y - CORNER_R}`,
  `L ${PIPE_LEFT_X} ${RETURN_PORT_Y + CORNER_R}`,
  `Q ${PIPE_LEFT_X} ${RETURN_PORT_Y} ${PIPE_LEFT_X + CORNER_R} ${RETURN_PORT_Y}`,
  `L ${DRUM_CX - DRUM_R + 4} ${RETURN_PORT_Y}`,
].join(' ');

const BOTTOM_TRAY_SVG_D = `M ${PIPE_LEFT_X + CORNER_R} ${PIPE_BOT_Y} L ${PIPE_RIGHT_X - CORNER_R} ${PIPE_BOT_Y}`;

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad = (d: number) => (d * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startDeg));
  const y1 = cy + r * Math.sin(rad(startDeg));
  const x2 = cx + r * Math.cos(rad(endDeg));
  const y2 = cy + r * Math.sin(rad(endDeg));
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

// Asymmetric open bezel arcs terminating cleanly under the brushed-silver cuffs
const DRUM_BEZEL_TOP_D = describeArc(DRUM_CX, DRUM_CY, DRUM_R + 2, 174, 336);
const DRUM_BEZEL_BOT_D = describeArc(DRUM_CX, DRUM_CY, DRUM_R + 2, 6, 142);
const DRUM_GLOW_TOP_D = describeArc(DRUM_CX, DRUM_CY, DRUM_R - 0.6, 173, 337);
const DRUM_GLOW_BOT_D = describeArc(DRUM_CX, DRUM_CY, DRUM_R - 0.6, 5, 143);

function getExitPolyline(targetSlotIdx: number): CachedPolyline {
  return buildRoundedPath(
    [
      { x: DRUM_CX + DRUM_R - 10, y: EXIT_PORT_Y },
      { x: PIPE_RIGHT_X, y: EXIT_PORT_Y },
      { x: PIPE_RIGHT_X, y: PIPE_BOT_Y },
      { x: getTraySlotX(targetSlotIdx), y: PIPE_BOT_Y },
    ],
    CORNER_R
  );
}

function getReturnPolyline(fromSlotIdx: number): CachedPolyline {
  return buildRoundedPath(
    [
      { x: getTraySlotX(fromSlotIdx), y: PIPE_BOT_Y },
      { x: PIPE_LEFT_X, y: PIPE_BOT_Y },
      { x: PIPE_LEFT_X, y: RETURN_PORT_Y },
      { x: DRUM_CX - DRUM_R + 10, y: RETURN_PORT_Y },
    ],
    CORNER_R
  );
}

// Paytables indexed by hit count (0..spots). 9 & 10 spots match the reference video closely.
const KENO_PAYTABLES: Record<number, number[]> = {
  1: [0, 3.2],
  2: [0, 0.8, 9],
  3: [0, 0, 2.2, 24],
  4: [0, 0, 1.4, 5.5, 42],
  5: [0, 0, 0.8, 3.2, 12, 60],
  6: [0, 0, 0, 1.8, 6.5, 25, 70],
  7: [0, 0, 0, 1.2, 4.0, 16, 40, 75],
  8: [0, 0, 0, 0.8, 2.8, 10, 24, 52, 80],
  9: [0, 0, 0, 0.5, 2.2, 6.5, 17, 25, 55, 85],
  10: [0, 0, 0, 0.4, 1.5, 3.3, 10.2, 25, 40, 75, 150],
};

const STAKE_STEPS = [1, 2, 5, 10, 20, 50, 100, 250, 500, 1000];
const MAX_SPOTS = 10;
const DRAW_COUNT = 10;
const HISTORY_KEY = 'ggb_neon_keno_history_v1';

// Vivid 3-color crystal neon marble palette matching the reference video (Cyan / Magenta Pink / Neon Green)
const BALL_PALETTE = [
  { core: '#e6fdff', light: '#67f2ff', main: '#00c8f8', dark: '#0369a1', rim: '#aef8ff' }, // crystal cyan
  { core: '#ffe8f5', light: '#ff7ec8', main: '#ff1f8e', dark: '#9d174d', rim: '#ffc4e5' }, // crystal magenta
  { core: '#e6fff2', light: '#73ffb0', main: '#16e26c', dark: '#047857', rim: '#b8ffd6' }, // crystal neon green
];

function getBallColor(num: number) {
  return BALL_PALETTE[(num - 1) % BALL_PALETTE.length];
}

function fmtMoney(n: number): string {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtMult(m: number): string {
  if (m === 0) return '0×';
  return Number.isInteger(m) ? `${m}×` : `${m.toFixed(1)}×`;
}

// Lightweight synthesized Web Audio SFX for mechanical Keno draw & pipe return
const kenoAudio = {
  ctx: null as AudioContext | null,
  enabled: true,
  ensureCtx(): AudioContext | null {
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
  tone(freq: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(gainVal, t + 0.012);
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
    this.tone(540, 0.04, 'triangle', 0.055);
  },
  ballPop() {
    this.tone(240, 0.07, 'triangle', 0.06);
    this.tone(420, 0.04, 'sine', 0.036, 0.015);
  },
  hit(hitIndex: number) {
    const base = 520 + Math.min(8, hitIndex) * 58;
    this.tone(base, 0.13, 'triangle', 0.09);
    this.tone(base * 1.5, 0.17, 'sine', 0.065, 0.03);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(f, 0.22, 'triangle', 0.085, i * 0.062);
    });
  },
  lose() {
    this.tone(260, 0.16, 'sawtooth', 0.04);
    this.tone(195, 0.24, 'sawtooth', 0.032, 0.08);
  },
  returnTick(idx: number) {
    this.tone(300 + idx * 24, 0.05, 'sine', 0.034);
  },
};

/* Active moving sphere animated strictly along cached SVG tube centerline at 60/120fps via DOM ref */
interface MovingPipeBall {
  id: string;
  num: number;
  isHit: boolean;
  startTime: number;
  duration: number;
  path: CachedPolyline;
  kind: 'EXIT' | 'RETURN';
  slotIdx: number;
  startX: number;
  startY: number;
}

/* Live 60fps Canvas Lottery Drum rendered right inside the circular glass bezel */
interface DrumBall {
  num: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: { core: string; light: string; main: string; dark: string; rim: string };
}

const MechanicalDrumCanvas: React.FC<{
  excludedSet: Set<number>;
  isDrawing: boolean;
  isResetting: boolean;
}> = ({ excludedSet, isDrawing, isResetting }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<DrumBall[]>([]);
  const isDrawingRef = useRef(isDrawing);
  const isResettingRef = useRef(isResetting);
  const excludedSetRef = useRef(excludedSet);

  useEffect(() => {
    isDrawingRef.current = isDrawing;
  }, [isDrawing]);

  useEffect(() => {
    isResettingRef.current = isResetting;
  }, [isResetting]);

  useEffect(() => {
    excludedSetRef.current = excludedSet;
  }, [excludedSet]);

  useEffect(() => {
    const size = 148;
    const cx = size / 2;
    const cy = size / 2;
    const chamberR = 70;

    if (ballsRef.current.length === 0) {
      const list: DrumBall[] = [];
      for (let i = 1; i <= 36; i++) {
        const angle = (i * 137.5 * Math.PI) / 180;
        const dist = 8 + ((i * 7.6) % 44);
        list.push({
          num: i,
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
          vx: (Math.random() - 0.5) * 0.85,
          vy: (Math.random() - 0.5) * 0.85,
          r: 9.1,
          color: getBallColor(i),
        });
      }
      ballsRef.current = list;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderFrame = (time: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const drawing = isDrawingRef.current;
      const resetting = isResettingRef.current;
      const excluded = excludedSetRef.current;
      const balls = ballsRef.current;

      // Dark translucent glass sphere interior
      const bgGrad = ctx.createRadialGradient(cx - 18, cy - 22, 5, cx, cy, chamberR + 4);
      bgGrad.addColorStop(0, '#244a5e');
      bgGrad.addColorStop(0.56, '#0b1822');
      bgGrad.addColorStop(1, '#04080d');
      ctx.beginPath();
      ctx.arc(cx, cy, chamberR, 0, Math.PI * 2);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      if (drawing || resetting) {
        const pulseR = 26 + Math.sin(time * 0.01) * 6;
        const jetGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, pulseR + 26);
        jetGrad.addColorStop(0, resetting ? 'rgba(250, 204, 21, 0.22)' : 'rgba(34, 211, 238, 0.22)');
        jetGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.beginPath();
        ctx.arc(cx, cy, chamberR, 0, Math.PI * 2);
        ctx.fillStyle = jetGrad;
        ctx.fill();
      }

      const activeBalls = balls.filter(b => !excluded.has(b.num));
      for (const b of activeBalls) {
        if (!reducedMotion) {
          const dx = b.x - cx;
          const dy = b.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          if (drawing || resetting) {
            // Smooth fluid vortex swirl
            const tangX = -dy / dist;
            const tangY = dx / dist;
            const power = drawing ? 0.25 : 0.16;
            const wave = Math.sin(time * 0.004 + b.num * 0.7) * 0.075;
            b.vx += tangX * power + wave;
            b.vy += tangY * power - 0.03 + Math.cos(time * 0.0038 + b.num * 0.6) * 0.075;
            if (b.y > cy + 26) b.vy -= drawing ? 0.32 : 0.18;
            b.vx *= 0.965;
            b.vy *= 0.965;
            const maxSpd = drawing ? 3.1 : 2.0;
            const spd = Math.hypot(b.vx, b.vy);
            if (spd > maxSpd) {
              b.vx = (b.vx / spd) * maxSpd;
              b.vy = (b.vy / spd) * maxSpd;
            }
          } else {
            // Calm resting settle inside drum
            b.vy += 0.065;
            b.vx += Math.sin(time * 0.0014 + b.num) * 0.007;
            b.vx *= 0.935;
            b.vy *= 0.935;
          }
          b.x += b.vx;
          b.y += b.vy;
        }
      }

      // Pairwise separation FIRST (2 passes) so wall clamping BELOW strictly keeps EVERY ball INSIDE the glass!
      if (!reducedMotion) {
        for (let iter = 0; iter < 2; iter++) {
          for (let i = 0; i < activeBalls.length; i++) {
            for (let j = i + 1; j < activeBalls.length; j++) {
              const a = activeBalls[i];
              const b = activeBalls[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minD = a.r + b.r - 0.2;
              if (dist > 0.001 && dist < minD) {
                const overlap = (minD - dist) * 0.5;
                const ux = dx / dist;
                const uy = dy / dist;
                a.x -= ux * overlap;
                a.y -= uy * overlap;
                b.x += ux * overlap;
                b.y += uy * overlap;
              }
            }
          }
          // Strict circular inner-wall clamp AFTER every collision pass (zero ball leak outside drum!)
          for (const b of activeBalls) {
            const nx = b.x - cx;
            const ny = b.y - cy;
            const nd = Math.hypot(nx, ny);
            const maxD = chamberR - b.r - 2.6;
            if (nd > maxD && nd > 0) {
              const ux = nx / nd;
              const uy = ny / nd;
              b.x = cx + ux * maxD;
              b.y = cy + uy * maxD;
              if (iter === 1) {
                const dot = b.vx * ux + b.vy * uy;
                if (dot > 0) {
                  b.vx -= (drawing ? 1.45 : 1.15) * dot * ux;
                  b.vy -= (drawing ? 1.45 : 1.15) * dot * uy;
                }
              }
            }
          }
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, chamberR - 0.6, 0, Math.PI * 2);
      ctx.clip();

      for (const b of activeBalls) {
        // Multi-stop translucent crystal glass marble body
        const g = ctx.createRadialGradient(
          b.x - b.r * 0.34,
          b.y - b.r * 0.36,
          0.6,
          b.x + b.r * 0.08,
          b.y + b.r * 0.08,
          b.r * 1.05
        );
        g.addColorStop(0, b.color.core);
        g.addColorStop(0.28, b.color.light);
        g.addColorStop(0.62, b.color.main);
        g.addColorStop(1, b.color.dark);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();

        // Luminous bottom-right internal caustic reflection
        const caustic = ctx.createRadialGradient(
          b.x + b.r * 0.24,
          b.y + b.r * 0.42,
          0.2,
          b.x + b.r * 0.2,
          b.y + b.r * 0.34,
          b.r * 0.56
        );
        caustic.addColorStop(0, 'rgba(255,255,255,0.48)');
        caustic.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = caustic;
        ctx.fill();

        // Crisp luminous crystal rim highlight
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r - 0.35, 0, Math.PI * 2);
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = b.color.rim;
        ctx.stroke();

        // Frosted semi-translucent center number lens
        ctx.beginPath();
        ctx.arc(b.x, b.y + 0.12, b.r * 0.54, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fill();

        ctx.fillStyle = '#06121e';
        ctx.font = '900 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.num), b.x, b.y + 0.45);

        // Sharp upper-left crystal specular glint
        ctx.beginPath();
        ctx.ellipse(b.x - b.r * 0.34, b.y - b.r * 0.42, b.r * 0.29, b.r * 0.15, -0.56, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fill();
      }

      // Crystal curved glass dome sheen highlight
      const gloss = ctx.createLinearGradient(cx - 48, cy - 68, cx + 22, cy + 16);
      gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
      gloss.addColorStop(0.36, 'rgba(255,255,255,0.06)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath();
      ctx.ellipse(cx - 14, cy - 30, 46, 22, -0.42, 0, Math.PI * 2);
      ctx.fillStyle = gloss;
      ctx.fill();

      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block rounded-full" />;
};

/* Crisp SVG Crystal Marble Sphere rendered INSIDE the transparent glass tube layer */
const SvgGlassBall: React.FC<{ cx: number; cy: number; r?: number; num: number; isHit?: boolean }> = ({
  cx,
  cy,
  r = 10.4,
  num,
  isHit = false,
}) => {
  const col = getBallColor(num);
  const gradId = `knBall_${num}_${isHit ? 'h' : 'n'}`;
  const core = isHit ? '#eafff2' : col.core;
  const light = isHit ? '#73ffb0' : col.light;
  const main = isHit ? '#16e26c' : col.main;
  const dark = isHit ? '#047857' : col.dark;
  const rim = isHit ? '#c8ffe0' : col.rim;
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <defs>
        <radialGradient id={gradId} cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor={core} />
          <stop offset="30%" stopColor={light} />
          <stop offset="65%" stopColor={main} />
          <stop offset="100%" stopColor={dark} />
        </radialGradient>
      </defs>
      {/* Subtle luminous crystal aura */}
      <circle r={r + (isHit ? 3.8 : 2.1)} fill={isHit ? 'rgba(34, 255, 122, 0.36)' : `${main}44`} />
      <circle r={r} fill={`url(#${gradId})`} stroke={rim} strokeWidth="1.2" />
      {/* Internal bottom caustic bounce */}
      <ellipse cx={r * 0.16} cy={r * 0.44} rx={r * 0.42} ry={r * 0.22} fill="rgba(255,255,255,0.34)" />
      {/* Frosted white center lens */}
      <circle r={r * 0.54} cy="0.18" fill="rgba(255,255,255,0.9)" />
      <text
        y="0.65"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#06121e"
        fontSize="8.2"
        fontWeight="900"
        fontFamily="JetBrains Mono, monospace"
      >
        {num}
      </text>
      {/* Sharp crystal specular glint */}
      <ellipse
        cx={-r * 0.34}
        cy={-r * 0.42}
        rx={r * 0.28}
        ry={r * 0.14}
        transform={`rotate(-32 ${-r * 0.34} ${-r * 0.42})`}
        fill="rgba(255,255,255,0.82)"
      />
    </g>
  );
};

/* 3D Brushed-Silver Cylindrical Drum Port Cuff matching reference video */
const SvgSilverDrumCuff: React.FC<{ x: number; y: number; side: 'left' | 'right' }> = ({ x, y, side }) => (
  <g transform={`translate(${x}, ${y})`}>
    {/* Recessed dark socket shadow behind collar */}
    <rect x="-8" y="-17.5" width="16" height="35" rx="3.2" fill="#04070b" opacity="0.88" />
    {/* Tall metallic brushed-silver sleeve */}
    <rect
      x="-6.5"
      y="-16"
      width="13"
      height="32"
      rx="2.6"
      fill="url(#knSilverCuff)"
      stroke="#070c12"
      strokeWidth="1.2"
    />
    {/* Precision vertical cut groove lines near edges */}
    <line
      x1={side === 'left' ? 2.5 : -2.5}
      y1="-15"
      x2={side === 'left' ? 2.5 : -2.5}
      y2="15"
      stroke="rgba(15,23,42,0.55)"
      strokeWidth="1"
    />
    <line
      x1={side === 'left' ? -3.5 : 3.5}
      y1="-14.5"
      x2={side === 'left' ? -3.5 : 3.5}
      y2="14.5"
      stroke="rgba(255,255,255,0.5)"
      strokeWidth="0.9"
    />
  </g>
);

/* Precision 3D Gold/Brass Split-Joint Clamp with Recessed Cut Groove (matches reference video!) */
const SvgBrassJointClamp: React.FC<{ x: number; y: number; orientation: 'h' | 'v' }> = ({
  x,
  y,
  orientation,
}) => {
  if (orientation === 'h') {
    // Horizontal band wrapped across a VERTICAL glass pipe with cut groove above & below
    return (
      <g transform={`translate(${x}, ${y})`}>
        {/* Recessed dark cut seam in the pipe */}
        <rect x="-15.5" y="-5.6" width="31" height="11.2" rx="2.6" fill="#05080d" />
        {/* 3D brushed brass clamp sleeve */}
        <rect
          x="-15"
          y="-3.8"
          width="30"
          height="7.6"
          rx="2.2"
          fill="url(#knBrassH)"
          stroke="#1a1204"
          strokeWidth="0.9"
        />
        {/* Crisp upper specular highlight */}
        <line x1="-13" y1="-1.5" x2="13" y2="-1.5" stroke="rgba(254,249,195,0.72)" strokeWidth="1" strokeLinecap="round" />
        {/* Subtle side bolt caps */}
        <rect x="-15.5" y="-2.2" width="2.2" height="4.4" rx="0.8" fill="#fef08a" stroke="#1a1204" strokeWidth="0.6" />
        <rect x="13.3" y="-2.2" width="2.2" height="4.4" rx="0.8" fill="#ca8a04" stroke="#1a1204" strokeWidth="0.6" />
      </g>
    );
  }
  // Vertical band wrapped across a HORIZONTAL glass pipe with cut groove left & right
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-5.6" y="-15.5" width="11.2" height="31" rx="2.6" fill="#05080d" />
      <rect
        x="-3.8"
        y="-15"
        width="7.6"
        height="30"
        rx="2.2"
        fill="url(#knBrassV)"
        stroke="#1a1204"
        strokeWidth="0.9"
      />
      <line x1="-1.5" y1="-13" x2="-1.5" y2="13" stroke="rgba(254,249,195,0.72)" strokeWidth="1" strokeLinecap="round" />
      <rect x="-2.2" y="-15.5" width="4.4" height="2.2" rx="0.8" fill="#fef08a" stroke="#1a1204" strokeWidth="0.6" />
      <rect x="-2.2" y="13.3" width="4.4" height="2.2" rx="0.8" fill="#ca8a04" stroke="#1a1204" strokeWidth="0.6" />
    </g>
  );
};

export const NeonKenoGame: React.FC<NeonKenoGameProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
  onOpenAdmin,
}) => {
  const [selected, setSelected] = useState<number[]>([13, 14, 15, 17, 18, 22, 26, 29, 34]);
  const [drawnBalls, setDrawnBalls] = useState<number[]>([]);
  // Exact 10-slot tray array (balls leave from slot 0..9 leftwards into the transparent return pipe during RESETTING)
  const [traySlots, setTraySlots] = useState<(number | null)[]>(() => Array(DRAW_COUNT).fill(null));
  const [drumExcluded, setDrumExcluded] = useState<number[]>([]);
  const [movingBalls, setMovingBalls] = useState<MovingPipeBall[]>([]);

  const [phase, setPhase] = useState<KenoPhase>('IDLE');
  const [stakeIndex, setStakeIndex] = useState<number>(3); // default ₹10
  const [stakePickerOpen, setStakePickerOpen] = useState(false);
  const [lastWin, setLastWin] = useState<number>(0);
  const [resultBanner, setResultBanner] = useState<{
    won: boolean;
    payout: number;
    hits: number;
    spots: number;
    multiplier: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<KenoHistoryRow[]>(() => {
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

  const movingRef = useRef<MovingPipeBall[]>([]);
  const ballNodeRefs = useRef<Record<string, SVGGElement | null>>({});
  const stageRef = useRef<HTMLElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 390, h: 372 });
  const rafRef = useRef<number>(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pixel-lock the machine frame to VB_W:VB_H so SVG pipes, drum, and 6x6 board NEVER drift or hide numbers on any screen
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(250, Math.min(430, rect.width));
      const availH = Math.max(250, rect.height - 14);
      const ratio = VB_W / VB_H;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setStageSize({ w: Math.round(w), h: Math.round(h) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stake = STAKE_STEPS[stakeIndex] ?? 10;
  const kenoCfg = gameEngine.kenoAdmin;
  const spotsCount = selected.length;
  const activePaytable = useMemo(() => {
    const key = Math.max(1, Math.min(MAX_SPOTS, spotsCount || 9));
    return KENO_PAYTABLES[key];
  }, [spotsCount]);
  const topPrizeMult = activePaytable[activePaytable.length - 1] ?? 0;

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const drawnSet = useMemo(() => new Set(drawnBalls), [drawnBalls]);
  const drumExcludedSet = useMemo(() => new Set(drumExcluded), [drumExcluded]);
  const hitsCount = useMemo(
    () => drawnBalls.filter(n => selectedSet.has(n)).length,
    [drawnBalls, selectedSet]
  );
  const currentMult = spotsCount > 0 ? (activePaytable[hitsCount] ?? 0) : 0;
  const currentWin = phase === 'IDLE' ? 0 : Math.round(stake * currentMult * 100) / 100;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(t => clearTimeout(t));
    timersRef.current = [];
  }, []);

  // Zero-jank 60/120fps master animation loop: mutates SVG transform attributes directly (ZERO React re-renders per frame!)
  useEffect(() => {
    const tick = (now: number) => {
      const list = movingRef.current;
      if (list.length > 0) {
        const survivors: MovingPipeBall[] = [];
        let listChanged = false;
        const newlyExited: MovingPipeBall[] = [];
        const newlyReturned: MovingPipeBall[] = [];

        for (const ball of list) {
          const t = Math.max(0, (now - ball.startTime) / ball.duration);
          if (t >= 1) {
            listChanged = true;
            delete ballNodeRefs.current[ball.id];
            if (ball.kind === 'EXIT') newlyExited.push(ball);
            else newlyReturned.push(ball);
          } else {
            // C-infinity smooth pneumatic glide (gentle launch, silky cruise, soft settle)
            const eased = 0.72 * t + 0.28 * (0.5 - 0.5 * Math.cos(Math.PI * t));
            const pos = samplePolyline(ball.path, eased);
            const node = ballNodeRefs.current[ball.id];
            if (node) {
              node.setAttribute('transform', `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
            }
            survivors.push(ball);
          }
        }

        if (listChanged) {
          movingRef.current = survivors;
          setMovingBalls(survivors);
          if (newlyExited.length > 0) {
            setTraySlots(prev => {
              const copy = [...prev];
              newlyExited.forEach(b => {
                copy[b.slotIdx] = b.num;
              });
              return copy;
            });
            setDrawnBalls(prev => {
              const next = [...prev];
              newlyExited.forEach(b => {
                if (!next.includes(b.num)) next.push(b.num);
              });
              return next;
            });
            newlyExited.forEach(b => {
              if (b.isHit) kenoAudio.hit(b.slotIdx % 5);
            });
          }
          if (newlyReturned.length > 0) {
            const retSet = new Set(newlyReturned.map(b => b.num));
            setDrumExcluded(prev => prev.filter(n => !retSet.has(n)));
            setDrawnBalls(prev => prev.filter(n => !retSet.has(n)));
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  useEffect(() => {
    kenoAudio.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [clearTimers]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 1900);
  }, []);

  const toggleNumber = (num: number) => {
    if (phase !== 'IDLE') return;
    if (selectedSet.has(num)) {
      kenoAudio.click();
      setSelected(prev => prev.filter(n => n !== num));
      return;
    }
    if (selected.length >= MAX_SPOTS) {
      kenoAudio.tone(210, 0.09, 'sawtooth', 0.038);
      showToast('Ten numbers is the maximum');
      return;
    }
    kenoAudio.click();
    setSelected(prev => [...prev, num].sort((a, b) => a - b));
  };

  const resetInstant = () => {
    movingRef.current = [];
    ballNodeRefs.current = {};
    setMovingBalls([]);
    setDrawnBalls([]);
    setTraySlots(Array(DRAW_COUNT).fill(null));
    setDrumExcluded([]);
    setResultBanner(null);
  };

  const handleQuickPick = () => {
    if (phase !== 'IDLE') return;
    kenoAudio.click();
    const target = spotsCount > 0 ? spotsCount : 10;
    const pool = Array.from({ length: 36 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setSelected(pool.slice(0, target).sort((a, b) => a - b));
    resetInstant();
  };

  const handleClear = () => {
    if (phase !== 'IDLE') return;
    kenoAudio.click();
    setSelected([]);
    resetInstant();
  };

  const startReturnPipeSequence = (ballsOrder: number[], picksSnapshot: Set<number>) => {
    setPhase('RESETTING');
    setResultBanner(null);

    const staggerMs = 155;
    const travelDurMs = 1120; // Slow, buttery convoy gliding UP the left transparent pipe right INTO the drum!

    ballsOrder.forEach((ballNum, slotIdx) => {
      timersRef.current.push(
        setTimeout(() => {
          kenoAudio.returnTick(slotIdx);
          setTraySlots(prev => {
            const copy = [...prev];
            copy[slotIdx] = null;
            return copy;
          });
          const path = getReturnPolyline(slotIdx);
          const start = path.pts[0];
          const item: MovingPipeBall = {
            id: `ret_${ballNum}_${slotIdx}_${performance.now()}`,
            num: ballNum,
            isHit: picksSnapshot.has(ballNum),
            startTime: performance.now(),
            duration: travelDurMs,
            path,
            kind: 'RETURN',
            slotIdx,
            startX: start.x,
            startY: start.y,
          };
          movingRef.current = [...movingRef.current, item];
          setMovingBalls(movingRef.current);
        }, slotIdx * staggerMs)
      );
    });

    const totalReturnMs = (ballsOrder.length - 1) * staggerMs + travelDurMs + 160;
    timersRef.current.push(
      setTimeout(() => {
        movingRef.current = [];
        setMovingBalls([]);
        setTraySlots(Array(DRAW_COUNT).fill(null));
        setDrawnBalls([]);
        setDrumExcluded([]);
        setPhase('IDLE');
      }, totalReturnMs)
    );
  };

  const handlePlay = () => {
    if (phase !== 'IDLE') return;
    if (spotsCount === 0) {
      showToast('Pick 1 to 10 numbers first');
      return;
    }
    if (userBalance < stake) {
      showToast('Insufficient balance · Top up wallet');
      onOpenWallet();
      return;
    }

    clearTimers();
    setStakePickerOpen(false);
    resetInstant();
    setPhase('DRAWING');

    const picksSnapshot = new Set(selected);
    gameEngine.adjustUserBalance(-stake);
    gameEngine.recordGameWager('keno', stake);

    const drawOrder = gameEngine.resolveKenoDraw(selected, activePaytable, DRAW_COUNT);
    const staggerMs = Math.max(320, Math.min(620, (gameEngine.kenoAdmin.drawSpeedMs || 260) + 140));
    const maxCap = Math.max(1, gameEngine.kenoAdmin.maxMultiplierCap || 150);
    const exitTravelDur = Math.max(820, Math.min(1150, staggerMs + 520));

    drawOrder.forEach((ballNum, slotIdx) => {
      timersRef.current.push(
        setTimeout(() => {
          setDrumExcluded(prev => [...prev, ballNum]);
          kenoAudio.ballPop();
          const path = getExitPolyline(slotIdx);
          const start = path.pts[0];
          const item: MovingPipeBall = {
            id: `ext_${ballNum}_${slotIdx}_${performance.now()}`,
            num: ballNum,
            isHit: picksSnapshot.has(ballNum),
            startTime: performance.now(),
            duration: exitTravelDur,
            path,
            kind: 'EXIT',
            slotIdx,
            startX: start.x,
            startY: start.y,
          };
          movingRef.current = [...movingRef.current, item];
          setMovingBalls(movingRef.current);
        }, slotIdx * staggerMs)
      );
    });

    const settleDelay = (DRAW_COUNT - 1) * staggerMs + exitTravelDur + 140;
    timersRef.current.push(
      setTimeout(() => {
        const finalHits = drawOrder.filter(n => picksSnapshot.has(n)).length;
        const rawMult = activePaytable[finalHits] ?? 0;
        const mult = rawMult > 0 ? Math.min(maxCap, rawMult) : 0;
        const payout = Math.round(stake * mult * 100) / 100;
        const won = payout > 0;

        setPhase('PAYING');
        setResultBanner({ won, payout, hits: finalHits, spots: spotsCount, multiplier: mult });

        if (won) {
          setLastWin(payout);
          gameEngine.adjustUserBalance(payout);
          gameEngine.recordGameWin('keno', payout);
          kenoAudio.win();
        } else {
          gameEngine.recordGameLoss('keno');
          kenoAudio.lose();
        }

        const row: KenoHistoryRow = {
          id: `kn_${Date.now()}`,
          spots: spotsCount,
          hits: finalHits,
          bet: stake,
          multiplier: mult,
          payout,
          won,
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

        // After brief result reveal, sweep ALL 10 balls back UP the LEFT crystal-clear glass pipe!
        timersRef.current.push(
          setTimeout(() => {
            startReturnPipeSequence(drawOrder, picksSnapshot);
          }, 1350)
        );
      }, settleDelay)
    );
  };

  // Maintenance gate when disabled from Admin Panel
  if (!kenoCfg.enabled) {
    return (
      <div className="h-[100dvh] bg-[#0a1017] text-slate-100 flex flex-col overflow-hidden">
        <div className="px-3 py-2.5 bg-[#101923] border-b border-cyan-900/50 flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 text-cyan-400" />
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
          <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 text-2xl font-black">
            !
          </div>
          <h2 className="text-lg font-display font-black">Neon Keno Under Maintenance</h2>
          <p className="text-xs text-slate-400 max-w-[260px]">
            Admin ne Neon Keno ko temporarily pause kiya hai. Lobby par wapas jayein ya Admin Panel se LIVE karein.
          </p>
          <button
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] overflow-hidden text-slate-100 flex flex-col justify-between relative select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #121b24 0%, #0d0f15 56%, #090b10 100%)',
      }}
    >
      {/* ==================== 1. CLEAN MINIMAL HEADER (removed Neon Keno title, Admin & signout clutter) ==================== */}
      <header className="px-2.5 py-1.5 bg-[#0c141d]/95 border-b border-cyan-500/15 flex items-center justify-between gap-2 shrink-0">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-lg bg-[#152230] border border-white/10 flex items-center justify-center text-slate-200 active:scale-95 cursor-pointer shrink-0"
          aria-label="Back to lobby"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          onClick={onOpenWallet}
          className="px-3 py-1 rounded-xl bg-[#131f2b] border border-emerald-400/35 text-center cursor-pointer active:scale-95"
        >
          <div className="text-[7px] font-mono font-bold tracking-[0.16em] text-slate-400 leading-none uppercase">
            BALANCE
          </div>
          <div className="text-[12.5px] font-mono font-black text-emerald-300 tabular-nums leading-tight">
            {fmtMoney(userBalance)}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setHistoryOpen(true)}
            className="w-8 h-8 rounded-lg bg-[#152230] border border-white/10 flex items-center justify-center text-cyan-300 cursor-pointer active:scale-95"
            aria-label="Draw history"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSoundOn(s => !s)}
            className="w-8 h-8 rounded-lg bg-[#152230] border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer active:scale-95"
            aria-label="Toggle sound"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-cyan-300" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </header>

      {/* ==================== 2. COMPACT PAYTABLE STRIP ==================== */}
      <section className="px-2 pt-1.5 shrink-0">
        <div
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${Math.min(6, Math.ceil(activePaytable.length / 2))}, minmax(0, 1fr))`,
          }}
        >
          {activePaytable.map((mult, hitBucket) => {
            const isActive = phase !== 'IDLE' && hitsCount === hitBucket;
            return (
              <div
                key={hitBucket}
                className={`rounded-md px-0.5 py-[3px] text-center border transition-all duration-150 ${
                  isActive
                    ? 'bg-cyan-500/35 border-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.65)] scale-[1.03]'
                    : mult > 0
                      ? 'bg-[#101c28]/90 border-cyan-500/20'
                      : 'bg-[#0b131b]/85 border-slate-700/40 opacity-80'
                }`}
              >
                <div className={`text-[7px] font-mono font-bold leading-none ${isActive ? 'text-cyan-100' : 'text-slate-400'}`}>
                  {hitBucket}H
                </div>
                <div
                  className={`text-[9.5px] font-mono font-black leading-tight tabular-nums ${
                    isActive
                      ? 'text-white'
                      : mult >= 20
                        ? 'text-amber-300'
                        : mult > 0
                          ? 'text-cyan-300'
                          : 'text-slate-500'
                  }`}
                >
                  {fmtMult(mult)}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ==================== 3. STATUS BAR ==================== */}
      <section className="px-2.5 pt-1 pb-0.5 flex items-center justify-between text-[9.5px] font-mono font-bold tracking-wider shrink-0">
        <div className="text-slate-300">
          BALL <span className="text-cyan-300 font-black tabular-nums">{drawnBalls.length}/{DRAW_COUNT}</span>
        </div>
        <div className="text-slate-300">
          HITS <span className="text-emerald-300 font-black tabular-nums">{hitsCount}</span>
        </div>
        <div className="text-slate-300">
          CURRENT WIN <span className="text-amber-300 font-black tabular-nums">{fmtMoney(currentWin)}</span>
        </div>
      </section>

      {/* ==================== 4. UNIFIED CRYSTAL GLASS MACHINE (BIGGER DRUM + WIDER 6x6 BOARD + CUT-JOINT PIPES) ==================== */}
      <section ref={stageRef} className="flex-1 min-h-0 flex flex-col items-center justify-center px-0 overflow-hidden">
        <div
          className="relative shrink-0"
          style={{ width: stageSize.w, height: stageSize.h }}
        >
          {/* LIVE 60fps Bigger Crystal Drum Canvas strictly bounded inside the glass bezel circle */}
          <div
            className="absolute z-[5] rounded-full overflow-hidden shadow-[0_0_24px_rgba(34,211,238,0.16)]"
            style={{
              left: `${((DRUM_CX - DRUM_R) / VB_W) * 100}%`,
              top: `${((DRUM_CY - DRUM_R) / VB_H) * 100}%`,
              width: `${((DRUM_R * 2) / VB_W) * 100}%`,
              height: `${((DRUM_R * 2) / VB_H) * 100}%`,
            }}
          >
            <MechanicalDrumCanvas
              excludedSet={drumExcludedSet}
              isDrawing={phase === 'DRAWING'}
              isResetting={phase === 'RESETTING'}
            />
          </div>

          {/* 6x6 DASHBOARD — exact screenshot beveled rectangular tiles floating cleanly directly on #0d0f15 between pipes */}
          <div
            className="absolute z-[14] flex flex-col"
            style={{
              left: `${(BOARD_X / VB_W) * 100}%`,
              top: `${(BOARD_Y / VB_H) * 100}%`,
              width: `${(BOARD_W / VB_W) * 100}%`,
              height: `${(BOARD_H / VB_H) * 100}%`,
            }}
          >
            <div
              className="grid grid-cols-6 grid-rows-6 flex-1 min-h-0 min-w-0"
              style={{
                columnGap: Math.max(3, Math.round(stageSize.w * 0.011)),
                rowGap: Math.max(4, Math.round(stageSize.w * 0.016)),
              }}
            >
              {Array.from({ length: 36 }, (_, i) => i + 1).map(num => {
                const isSelected = selectedSet.has(num);
                const isDrawn = drawnSet.has(num);
                const isHit = isSelected && isDrawn;

                let tileClass =
                  'bg-gradient-to-b from-[#222c39] via-[#1b2430] to-[#181d28] border-[#364252] text-[#c5d0dc] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-[#d62478]/70';
                if (isHit) {
                  tileClass =
                    'keno-hit-pop bg-gradient-to-b from-[#22e568] via-[#10b951] to-[#066832] border-[#6effad] text-white shadow-[0_0_13px_rgba(34,229,104,0.65),inset_0_1px_0_rgba(255,255,255,0.35)]';
                } else if (isDrawn) {
                  tileClass =
                    'bg-gradient-to-b from-[#285f6d] via-[#0b3441] to-[#072732] border-[#22b3c8] text-[#e6fbff] shadow-[0_0_9px_rgba(34,179,200,0.35),inset_0_1px_0_rgba(165,243,252,0.28)]';
                } else if (isSelected) {
                  tileClass =
                    'bg-gradient-to-b from-[#7a0643] via-[#4d072f] to-[#410a26] border-[#d62478] text-[#fff0f6] shadow-[0_0_10px_rgba(214,36,120,0.42),inset_0_1px_0_rgba(255,160,208,0.25)]';
                }

                return (
                  <button
                    key={num}
                    onClick={() => toggleNumber(num)}
                    disabled={phase !== 'IDLE'}
                    className={`w-full h-full min-h-0 min-w-0 rounded-[5px] border-[1.2px] font-mono font-extrabold flex items-center justify-center transition-colors duration-150 cursor-pointer active:scale-92 leading-none p-0 ${tileClass}`}
                    style={{ fontSize: Math.max(10, Math.min(13.5, stageSize.w * 0.034)) }}
                  >
                    <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)] tabular-nums leading-none">
                      {String(num).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Inline Floating Toast ("Ten numbers is the maximum") */}
            {toast && (
              <div className="pointer-events-none absolute left-1/2 bottom-2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-slate-950/92 border border-pink-400/60 text-pink-100 text-[9.5px] font-mono font-bold shadow-xl whitespace-nowrap">
                {toast}
              </div>
            )}

            {/* Center Result Banner Overlay */}
            {resultBanner && phase === 'PAYING' && (
              <div
                className={`keno-result-pop pointer-events-none absolute left-1/2 top-1/2 z-30 min-w-[156px] px-4 py-2.5 rounded-2xl backdrop-blur-md border-2 text-center shadow-2xl ${
                  resultBanner.won
                    ? 'bg-[#062417]/88 border-emerald-400/85 shadow-[0_0_24px_rgba(34,197,94,0.55)]'
                    : 'bg-[#0b131c]/88 border-slate-400/50 shadow-[0_0_20px_rgba(0,0,0,0.75)]'
                }`}
              >
                <div
                  className={`text-[9px] font-mono font-black tracking-[0.22em] ${
                    resultBanner.won ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {resultBanner.won ? 'WIN' : 'NO WIN'}
                </div>
                <div
                  className={`text-[20px] font-display font-black leading-tight mt-0.5 tabular-nums ${
                    resultBanner.won ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {resultBanner.won
                    ? `+${fmtMoney(resultBanner.payout)}`
                    : `${resultBanner.hits} OF ${resultBanner.spots}`}
                </div>
                <div className="text-[8px] font-mono font-bold text-slate-300 mt-0.5 tracking-wider">
                  {resultBanner.won
                    ? `${resultBanner.hits} OF ${resultBanner.spots} · ${fmtMult(resultBanner.multiplier)}`
                    : 'NEXT DRAW IS READY'}
                </div>
              </div>
            )}
          </div>

          {/* PRECISION GLASS PIPE LOOP SVG (Dark Outer Border → Steel Bevel → Hollow Channel → Masked Balls → Glass Streaks → 8 Brass Cut Clamps → 2 Silver Cuffs) */}
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-[12]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="knDrumRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#cbd5e1" />
                <stop offset="30%" stopColor="#334155" />
                <stop offset="62%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>
              <linearGradient id="knSilverCuff" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="22%" stopColor="#94a3b8" />
                <stop offset="44%" stopColor="#f8fafc" />
                <stop offset="64%" stopColor="#cbd5e1" />
                <stop offset="86%" stopColor="#475569" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="knBrassH" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4a320c" />
                <stop offset="22%" stopColor="#c19741" />
                <stop offset="48%" stopColor="#e8c87a" />
                <stop offset="72%" stopColor="#c59d45" />
                <stop offset="100%" stopColor="#543a11" />
              </linearGradient>
              <linearGradient id="knBrassV" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#4a320c" />
                <stop offset="22%" stopColor="#c19741" />
                <stop offset="48%" stopColor="#e8c87a" />
                <stop offset="72%" stopColor="#c59d45" />
                <stop offset="100%" stopColor="#543a11" />
              </linearGradient>
              {/* Punches out drum interior so pipes & moving balls NEVER appear over or outside the glass drum sphere */}
              <mask id="knPipeOutsideDrum">
                <rect x="0" y="0" width={VB_W} height={VB_H} fill="white" />
                <circle cx={DRUM_CX} cy={DRUM_CY} r={DRUM_R - 0.5} fill="black" />
              </mask>
            </defs>

            {/* LAYER 1: Outermost shadow border matching screenshot (#090b11) */}
            <g mask="url(#knPipeOutsideDrum)">
              <path d={LEFT_PIPE_SVG_D} fill="none" stroke="#090b11" strokeWidth="31" strokeLinecap="round" strokeLinejoin="round" />
              <path d={RIGHT_PIPE_SVG_D} fill="none" stroke="#090b11" strokeWidth="31" strokeLinecap="round" strokeLinejoin="round" />
              <path d={BOTTOM_TRAY_SVG_D} fill="none" stroke="#090b11" strokeWidth="31" strokeLinecap="round" />

              {/* LAYER 2: Steel-blue outer glass pipe rim (#1c242e) */}
              <path d={LEFT_PIPE_SVG_D} fill="none" stroke="#1c242e" strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
              <path d={RIGHT_PIPE_SVG_D} fill="none" stroke="#1c242e" strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
              <path d={BOTTOM_TRAY_SVG_D} fill="none" stroke="#1c242e" strokeWidth="27" strokeLinecap="round" />

              {/* Inner glass reflection wall (#2b3540) */}
              <path d={LEFT_PIPE_SVG_D} fill="none" stroke="#2b3540" strokeWidth="22.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d={RIGHT_PIPE_SVG_D} fill="none" stroke="#2b3540" strokeWidth="22.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d={BOTTOM_TRAY_SVG_D} fill="none" stroke="#2b3540" strokeWidth="22.5" strokeLinecap="round" />

              {/* LAYER 3: Deep hollow glass interior core (#0d1722) */}
              <path d={LEFT_PIPE_SVG_D} fill="none" stroke="#0d1722" strokeWidth="20.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d={RIGHT_PIPE_SVG_D} fill="none" stroke="#0d1722" strokeWidth="20.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d={BOTTOM_TRAY_SVG_D} fill="none" stroke="#0d1722" strokeWidth="21.5" strokeLinecap="round" />
            </g>

            {/* Subtle active directional glass glow */}
            {phase === 'RESETTING' && (
              <path
                d={LEFT_PIPE_SVG_D}
                mask="url(#knPipeOutsideDrum)"
                fill="none"
                stroke="rgba(250, 204, 21, 0.2)"
                strokeWidth="19"
                strokeLinecap="round"
              />
            )}
            {phase === 'DRAWING' && (
              <path
                d={RIGHT_PIPE_SVG_D}
                mask="url(#knPipeOutsideDrum)"
                fill="none"
                stroke="rgba(34, 211, 238, 0.18)"
                strokeWidth="19"
                strokeLinecap="round"
              />
            )}

            {/* Bottom tray empty recessed slots */}
            {Array.from({ length: DRAW_COUNT }, (_, idx) => (
              <circle
                key={`slot_${idx}`}
                cx={getTraySlotX(idx)}
                cy={PIPE_BOT_Y}
                r="9.8"
                fill="#0f1b26"
                stroke="rgba(100, 116, 139, 0.34)"
                strokeWidth="0.9"
              />
            ))}

            {/* LAYER 4: RESTING CRYSTAL BALLS INSIDE BOTTOM TRANSPARENT TRAY */}
            {traySlots.map((ballNum, idx) =>
              ballNum !== null ? (
                <SvgGlassBall
                  key={`tray_${idx}_${ballNum}`}
                  cx={getTraySlotX(idx)}
                  cy={PIPE_BOT_Y}
                  r={10}
                  num={ballNum}
                  isHit={selectedSet.has(ballNum)}
                />
              ) : null
            )}

            {/* LAYER 5: MOVING CRYSTAL BALLS — masked STRICTLY OUTSIDE the drum sphere so ZERO ball ever leaks outside! */}
            <g mask="url(#knPipeOutsideDrum)">
              {movingBalls.map(b => (
                <g
                  key={b.id}
                  ref={el => {
                    if (el) ballNodeRefs.current[b.id] = el;
                    else delete ballNodeRefs.current[b.id];
                  }}
                  transform={`translate(${b.startX.toFixed(2)}, ${b.startY.toFixed(2)})`}
                >
                  <SvgGlassBall cx={0} cy={0} r={9.8} num={b.num} isHit={b.isHit} />
                </g>
              ))}
            </g>

            {/* LAYER 6: SOFT GLASS SPECULAR STREAKS matching screenshot's smoked glass tubes */}
            <path
              d={`M ${PIPE_LEFT_X - 7.5} ${RETURN_PORT_Y + 26} L ${PIPE_LEFT_X - 7.5} ${PIPE_BOT_Y - 26}`}
              fill="none"
              stroke="rgba(195,212,228,0.22)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d={`M ${PIPE_LEFT_X + 7.5} ${RETURN_PORT_Y + 26} L ${PIPE_LEFT_X + 7.5} ${PIPE_BOT_Y - 26}`}
              fill="none"
              stroke="rgba(195,212,228,0.1)"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <path
              d={`M ${PIPE_RIGHT_X - 7.5} ${EXIT_PORT_Y + 26} L ${PIPE_RIGHT_X - 7.5} ${PIPE_BOT_Y - 26}`}
              fill="none"
              stroke="rgba(195,212,228,0.22)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d={`M ${PIPE_RIGHT_X + 7.5} ${EXIT_PORT_Y + 26} L ${PIPE_RIGHT_X + 7.5} ${PIPE_BOT_Y - 26}`}
              fill="none"
              stroke="rgba(195,212,228,0.1)"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <path
              d={`M ${PIPE_LEFT_X + 34} ${PIPE_BOT_Y - 8.5} L ${PIPE_RIGHT_X - 34} ${PIPE_BOT_Y - 8.5}`}
              fill="none"
              stroke="rgba(195,212,228,0.2)"
              strokeWidth="1.3"
              strokeLinecap="round"
            />

            {/* CONTINUOUS GLASS DRUM BEZEL (clean outer dark rim + metallic ring + neon inner glow) */}
            <circle cx={DRUM_CX} cy={DRUM_CY} r={DRUM_R + 3.4} fill="none" stroke="#05080d" strokeWidth="2.4" />
            <path d={DRUM_BEZEL_TOP_D} fill="none" stroke="url(#knDrumRing)" strokeWidth="5.2" strokeLinecap="round" />
            <path d={DRUM_BEZEL_BOT_D} fill="none" stroke="url(#knDrumRing)" strokeWidth="5.2" strokeLinecap="round" />
            <path
              d={DRUM_GLOW_TOP_D}
              fill="none"
              stroke={
                phase === 'RESETTING'
                  ? 'rgba(250, 204, 21, 0.92)'
                  : phase === 'DRAWING'
                    ? 'rgba(34, 211, 238, 0.92)'
                    : 'rgba(56, 189, 248, 0.58)'
              }
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <path
              d={DRUM_GLOW_BOT_D}
              fill="none"
              stroke={
                phase === 'RESETTING'
                  ? 'rgba(250, 204, 21, 0.92)'
                  : phase === 'DRAWING'
                    ? 'rgba(34, 211, 238, 0.92)'
                    : 'rgba(56, 189, 248, 0.58)'
              }
              strokeWidth="1.7"
              strokeLinecap="round"
            />

            {/* 2 BRUSHED-SILVER CYLINDRICAL DRUM PORT CUFFS hiding the ball entry/exit seam cleanly */}
            <SvgSilverDrumCuff x={DRUM_CX - DRUM_R + 1.5} y={RETURN_PORT_Y} side="left" />
            <SvgSilverDrumCuff x={DRUM_CX + DRUM_R - 1.5} y={EXIT_PORT_Y} side="right" />

            {/* 8 PRECISION 3D ANTIQUE BRASS CUT-JOINT CLAMPS placed identically to screenshot */}
            <SvgBrassJointClamp x={62} y={RETURN_PORT_Y} orientation="v" />
            <SvgBrassJointClamp x={328} y={EXIT_PORT_Y} orientation="v" />
            <SvgBrassJointClamp x={PIPE_LEFT_X} y={132} orientation="h" />
            <SvgBrassJointClamp x={PIPE_LEFT_X} y={306} orientation="h" />
            <SvgBrassJointClamp x={PIPE_RIGHT_X} y={100} orientation="h" />
            <SvgBrassJointClamp x={PIPE_RIGHT_X} y={306} orientation="h" />
            <SvgBrassJointClamp x={46} y={PIPE_BOT_Y} orientation="v" />
            <SvgBrassJointClamp x={344} y={PIPE_BOT_Y} orientation="v" />
          </svg>
        </div>

        {/* Tiny Spots & Top Prize Caption */}
        <div className="text-center text-[9px] font-mono font-bold tracking-[0.14em] text-slate-300 mt-0.5 shrink-0">
          {spotsCount} {spotsCount === 1 ? 'SPOT' : 'SPOTS'} · TOP PRIZE{' '}
          <span className="text-amber-300">{fmtMult(topPrizeMult)}</span>
        </div>
      </section>

      {/* Stake Quick Picker Popover */}
      {stakePickerOpen && phase === 'IDLE' && (
        <div className="fixed inset-x-0 bottom-[106px] z-40 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-[406px] rounded-2xl bg-[#111c27]/96 border border-cyan-500/40 p-2.5 shadow-2xl space-y-2 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300">
                Select Stake
              </span>
              <button
                onClick={() => setStakePickerOpen(false)}
                className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {STAKE_STEPS.map((val, idx) => (
                <button
                  key={val}
                  onClick={() => {
                    kenoAudio.click();
                    setStakeIndex(idx);
                    setStakePickerOpen(false);
                  }}
                  className={`py-1.5 rounded-lg text-[11px] font-mono font-black border cursor-pointer active:scale-95 ${
                    stakeIndex === idx
                      ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                      : 'bg-[#0a1219] text-slate-200 border-slate-700/70'
                  }`}
                >
                  ₹{val}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 5. COMPACT BOTTOM CONTROL DECK ==================== */}
      <footer className="px-2.5 pt-1.5 pb-2.5 bg-[#0b131b]/96 border-t border-slate-700/50 space-y-1.5 shrink-0">
        {/* Stake Stepper + Last Win Box */}
        <div className="grid grid-cols-2 gap-2">
          <div className="h-[42px] rounded-xl bg-[#101922] border border-slate-700/70 px-1.5 flex items-center justify-between">
            <button
              onClick={() => {
                if (phase !== 'IDLE') return;
                kenoAudio.click();
                setStakeIndex(i => Math.max(0, i - 1));
              }}
              disabled={phase !== 'IDLE' || stakeIndex === 0}
              className="w-7 h-7 rounded-lg bg-[#1a2633] border border-slate-600/50 flex items-center justify-center text-white disabled:opacity-40 cursor-pointer active:scale-95"
              aria-label="Decrease stake"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => phase === 'IDLE' && setStakePickerOpen(v => !v)}
              className="text-center cursor-pointer flex-1 px-1"
            >
              <div className="text-[7px] font-mono font-bold tracking-widest text-slate-400 leading-none">
                STAKE
              </div>
              <div className="text-[12.5px] font-mono font-black text-white tabular-nums mt-0.5 leading-none">
                {fmtMoney(stake)}
              </div>
            </button>
            <button
              onClick={() => {
                if (phase !== 'IDLE') return;
                kenoAudio.click();
                setStakeIndex(i => Math.min(STAKE_STEPS.length - 1, i + 1));
              }}
              disabled={phase !== 'IDLE' || stakeIndex === STAKE_STEPS.length - 1}
              className="w-7 h-7 rounded-lg bg-[#1a2633] border border-slate-600/50 flex items-center justify-center text-white disabled:opacity-40 cursor-pointer active:scale-95"
              aria-label="Increase stake"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[42px] rounded-xl bg-gradient-to-b from-[#2b2409] to-[#171406] border border-amber-400/75 px-2.5 flex flex-col items-center justify-center shadow-[0_0_12px_rgba(250,204,21,0.18)]">
            <span className="text-[7px] font-mono font-bold tracking-widest text-amber-200/85 leading-none">
              LAST WIN
            </span>
            <span className="text-[13px] font-mono font-black text-amber-300 tabular-nums mt-0.5 leading-none">
              {fmtMoney(lastWin)}
            </span>
          </div>
        </div>

        {/* Action Row: Quick Pick | PLAY / DRAWING / PAYING / RESETTING | Clear */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleQuickPick}
            disabled={phase !== 'IDLE'}
            className="w-[66px] h-[42px] rounded-xl bg-[#141f2a] border border-slate-700/70 flex flex-col items-center justify-center gap-0.5 text-slate-200 disabled:opacity-45 cursor-pointer active:scale-95 shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5 text-cyan-300" />
            <span className="text-[7.5px] font-mono font-bold tracking-wider leading-none">QUICK PICK</span>
          </button>

          <button
            onClick={handlePlay}
            disabled={phase !== 'IDLE'}
            className={`flex-1 h-[42px] rounded-xl font-display font-black text-[14px] tracking-[0.14em] flex items-center justify-center gap-1.5 border-2 transition-all cursor-pointer active:scale-[0.98] ${
              phase === 'IDLE'
                ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-green-700 border-emerald-200/85 text-slate-950 shadow-[0_0_18px_rgba(34,197,94,0.5)]'
                : phase === 'DRAWING'
                  ? 'bg-gradient-to-b from-cyan-400 via-sky-500 to-blue-700 border-cyan-200/85 text-white shadow-[0_0_18px_rgba(34,211,238,0.5)]'
                  : phase === 'PAYING'
                    ? 'bg-gradient-to-b from-teal-400 via-emerald-500 to-teal-700 border-teal-200/85 text-slate-950 shadow-[0_0_18px_rgba(20,184,166,0.55)]'
                    : 'bg-gradient-to-b from-slate-500 via-slate-600 to-slate-800 border-slate-300/60 text-white'
            }`}
          >
            {phase === 'IDLE' && (
              <>
                <Play className="w-4 h-4 fill-slate-950" />
                <span>PLAY</span>
              </>
            )}
            {phase === 'DRAWING' && (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>DRAWING</span>
              </>
            )}
            {phase === 'PAYING' && (
              <>
                <Sparkles className="w-4 h-4" />
                <span>PAYING</span>
              </>
            )}
            {phase === 'RESETTING' && <span>RESETTING</span>}
          </button>

          <button
            onClick={handleClear}
            disabled={phase !== 'IDLE'}
            className="w-[66px] h-[42px] rounded-xl bg-[#141f2a] border border-slate-700/70 flex flex-col items-center justify-center gap-0.5 text-slate-200 disabled:opacity-45 cursor-pointer active:scale-95 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-300" />
            <span className="text-[7.5px] font-mono font-bold tracking-wider leading-none">CLEAR</span>
          </button>
        </div>
      </footer>

      {/* ==================== HISTORY MODAL ==================== */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            className="w-full max-w-[390px] rounded-2xl bg-[#0e1721] border border-cyan-500/35 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-300" />
                <span className="text-sm font-display font-black text-white">Recent Keno Draws</span>
              </div>
              <button
                onClick={() => setHistoryOpen(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[340px] overflow-y-auto p-3 space-y-1.5">
              {history.length === 0 ? (
                <div className="py-10 text-center text-xs font-mono text-slate-400">
                  No draws yet. Pick numbers & hit PLAY!
                </div>
              ) : (
                history.map(r => (
                  <div
                    key={r.id}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between text-xs font-mono ${
                      r.won
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="text-white font-bold">
                        {r.hits}/{r.spots} HITS · {fmtMult(r.multiplier)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Bet {fmtMoney(r.bet)} · {r.ts}
                      </div>
                    </div>
                    <div
                      className={`font-black tabular-nums ${
                        r.won ? 'text-emerald-300' : 'text-rose-400'
                      }`}
                    >
                      {r.won ? `+${fmtMoney(r.payout)}` : `-${fmtMoney(r.bet)}`}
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
