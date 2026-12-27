import { useCallback, useEffect, useRef, useState } from 'react';
import { LudoHubScreen } from './LudoHubScreen';
import { NexusLudoLobby, type NexusMatchConfig } from './NexusLudoLobby';
import { LudoMatchSearchOverlay } from './LudoMatchSearchOverlay';
import {
  DEFAULT_LUDO_ADMIN_CONFIG,
  formatINR,
  normalizeRoomCode,
  readLudoStats,
  saveLudoStats,
  type LudoLocalStats,
} from '../utils/ludoLocal';
import { gameEngine } from '../services/gameEngine';
import {
  playDiceLandSound,
  playDiceRollSound,
  playPawnCaptureSound,
  playPawnMoveSound,
  unlockDiceAudio,
  vibrateTurnCue,
} from '../utils/diceSound';

const LUDO_SOUND_KEY = 'sxp_ludo_sound';
const LUDO_VIBRATE_KEY = 'sxp_ludo_vibrate';

function readSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(LUDO_SOUND_KEY);
    return raw === null ? true : raw !== '0';
  } catch {
    return true;
  }
}

function readVibrateEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(LUDO_VIBRATE_KEY);
    return raw === null ? true : raw !== '0';
  } catch {
    return true;
  }
}

// Corner Layout matching Reference Video:
// 0 = Yellow (Bottom-Left / YOU), 1 = Blue (Top-Left), 2 = Red (Top-Right / OPP), 3 = Green (Bottom-Right)
const COLORS = ['#f2c21a', '#1d63dc', '#e02438', '#1da84b'];
const PAWN_PALETTE = [
  { light: '#fef08a', mid: '#facc15', dark: '#946200', rim: '#fefce8' }, // 0: Peela (Bottom-Left)
  { light: '#7db5ff', mid: '#2563eb', dark: '#10348c', rim: '#dbeafe' }, // 1: Neela (Top-Left)
  { light: '#ff7a82', mid: '#e52535', dark: '#8f0d19', rim: '#ffd1d5' }, // 2: Laal (Top-Right)
  { light: '#6ee78e', mid: '#1ea343', dark: '#0e5c24', rim: '#d1fae5' }, // 3: Hara (Bottom-Right)
];
const COLOR_NAMES = ['Peela', 'Neela', 'Laal', 'Hara'];
const STARTS = [39, 0, 13, 26];
const SAFE_TILES = new Set([0, 13, 26, 39, 8, 21, 34, 47]);

// Pip coordinates on a 3x3 grid (col 0..2, row 0..2) for a real die face
const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 2],
    [2, 0],
  ],
  3: [
    [0, 2],
    [1, 1],
    [2, 0],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 1],
    [0, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
};

// Target 3D cube orientation so each face (1..6) lands squarely facing the player
const FACE_ROTATIONS: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

const CUBE_FACES: { num: number; transform: (r: number) => string }[] = [
  { num: 1, transform: (r) => `rotateY(0deg) translateZ(${r}px)` },
  { num: 6, transform: (r) => `rotateY(180deg) translateZ(${r}px)` },
  { num: 2, transform: (r) => `rotateY(90deg) translateZ(${r}px)` },
  { num: 5, transform: (r) => `rotateY(-90deg) translateZ(${r}px)` },
  { num: 3, transform: (r) => `rotateX(90deg) translateZ(${r}px)` },
  { num: 4, transform: (r) => `rotateX(-90deg) translateZ(${r}px)` },
];

function DiceFacePips({ faceVal, size }: { faceVal: number; size: 'sm' | 'md' | 'lg' }) {
  const pips = PIP_LAYOUTS[faceVal];
  const padClass = size === 'sm' ? 'p-[6px]' : size === 'lg' ? 'p-[9px]' : 'p-[7px]';
  const pipSize =
    faceVal === 1
      ? size === 'sm'
        ? 'w-2.5 h-2.5'
        : size === 'lg'
          ? 'w-3.5 h-3.5'
          : 'w-3 h-3'
      : size === 'sm'
        ? 'w-[6px] h-[6px]'
        : size === 'lg'
          ? 'w-[9px] h-[9px]'
          : 'w-[7.5px] h-[7.5px]';

  return (
    <div className={`w-full h-full grid grid-cols-3 grid-rows-3 place-items-center ${padClass}`}>
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => {
          const hasPip = pips.some(([c, r]) => c === col && r === row);
          if (!hasPip) return <span key={`${row}_${col}`} />;
          const isRedAce = faceVal === 1;
          return (
            <span
              key={`${row}_${col}`}
              className={`${pipSize} rounded-full ${
                isRedAce
                  ? 'bg-[radial-gradient(circle_at_35%_32%,#ff5c6c_0%,#dc143c_58%,#88081f_100%)] shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.45),0_0.5px_1px_rgba(255,255,255,0.85)]'
                  : 'bg-[radial-gradient(circle_at_35%_32%,#475569_0%,#0f172a_62%,#020617_100%)] shadow-[inset_0_1px_1.5px_rgba(0,0,0,0.75),0_0.5px_0.5px_rgba(255,255,255,0.85)]'
              }`}
            />
          );
        })
      )}
    </div>
  );
}

const DICE_ROLL_DURATION_MS = 420;
const OFFLINE_TURN_LIMIT_MS = 12000;
const ONLINE_TURN_LIMIT_MS = 15000;
const MATCH_DURATION_SECONDS = 300;

function RealisticDice({
  value,
  rollSeq = 0,
  rolling = false,
  size = 'md',
  activeGreen = false,
  canRollCue = false,
  label,
  disabled,
  onClick,
}: {
  value: number;
  rollSeq?: number;
  rolling?: boolean;
  size?: 'sm' | 'md' | 'lg';
  activeGreen?: boolean;
  canRollCue?: boolean;
  label?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const safeVal = Math.min(6, Math.max(1, value));
  const px = size === 'sm' ? 40 : size === 'lg' ? 58 : 48;
  const half = px / 2;
  const shellDepth = Math.max(1, half - 1.2);

  const cubeRef = useRef<HTMLDivElement | null>(null);
  const tossRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLSpanElement | null>(null);
  const rotRef = useRef<{ x: number; y: number }>({ ...FACE_ROTATIONS[safeVal] });
  const prevSeqRef = useRef(rollSeq);
  const rafRef = useRef<number | null>(null);

  const applyRestTransforms = useCallback((x: number, y: number) => {
    if (cubeRef.current) {
      cubeRef.current.style.transform = `rotateX(${x}deg) rotateY(${y}deg) rotateZ(0deg)`;
    }
    if (tossRef.current) {
      tossRef.current.style.transform = 'translate3d(0, 0px, 0) scale(1)';
    }
    if (shadowRef.current) {
      shadowRef.current.style.transform = 'scale(1)';
      shadowRef.current.style.opacity = '0.56';
    }
  }, []);

  // Ensure initial orientation is applied immediately on mount
  useEffect(() => {
    const init = FACE_ROTATIONS[safeVal];
    if (rollSeq === 0) {
      rotRef.current = { ...init };
      applyRestTransforms(init.x, init.y);
    }
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unified 120fps requestAnimationFrame physics roll (zero React re-renders during motion)
  useEffect(() => {
    const target = FACE_ROTATIONS[safeVal];

    if (rollSeq === 0) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      prevSeqRef.current = 0;
      rotRef.current = { ...target };
      applyRestTransforms(target.x, target.y);
      return;
    }

    if (rollSeq === prevSeqRef.current) return;
    prevSeqRef.current = rollSeq;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const startX = rotRef.current.x;
    const startY = rotRef.current.y;
    const turnsX = Math.ceil((startX + 1080 - target.x) / 360);
    const turnsY = Math.ceil((startY + 720 - target.y) / 360);
    const endX = turnsX * 360 + target.x;
    const endY = turnsY * 360 + target.y;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReduced ? 140 : DICE_ROLL_DURATION_MS;
    const startTime = performance.now();
    const wobbleSign = rollSeq % 2 === 0 ? 1 : -1;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Fast punchy spin + silky smooth deceleration into exact landed face
      const spinEase = 1 - Math.pow(1 - t, 3.2);
      const curX = startX + (endX - startX) * spinEase;
      const curY = startY + (endY - startY) * spinEase;
      const curZ = prefersReduced
        ? 0
        : wobbleSign * Math.sin(t * Math.PI * 2) * Math.pow(1 - t, 2.0) * 16;

      // Smooth parabolic toss arc + crisp single cushion settle
      let h = 0;
      if (!prefersReduced) {
        if (t < 0.68) {
          const u = t / 0.68;
          h = 4 * u * (1 - u) * 15;
        } else {
          const u = (t - 0.68) / 0.32;
          h = 4 * u * (1 - u) * 3.8;
        }
      }

      const normH = h / 15;
      const settlePop =
        !prefersReduced && t > 0.82
          ? 1 + Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.06
          : 1;
      const liftScale = (1 + normH * 0.14) * settlePop;
      const shadowScale = 1 - normH * 0.34;
      const shadowOpacity = 0.56 - normH * 0.3;

      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${curX.toFixed(2)}deg) rotateY(${curY.toFixed(2)}deg) rotateZ(${curZ.toFixed(2)}deg)`;
      }
      if (tossRef.current) {
        tossRef.current.style.transform = `translate3d(0, ${(-h).toFixed(2)}px, 0) scale(${liftScale.toFixed(4)})`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `scale(${shadowScale.toFixed(4)})`;
        shadowRef.current.style.opacity = shadowOpacity.toFixed(3);
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        rotRef.current = { x: endX, y: endY };
        applyRestTransforms(endX, endY);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [rollSeq, safeVal, applyRestTransforms]);

  const dieBody = (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        className={`relative flex items-center justify-center rounded-xl transition-shadow duration-200 ${
          canRollCue && !rolling ? 'sxp-dice-ready' : ''
        }`}
        style={{
          width: `${px + 8}px`,
          height: `${px + 8}px`,
          boxShadow:
            activeGreen && !rolling
              ? '0 0 16px rgba(34, 197, 94, 0.72)'
              : undefined,
        }}
      >
        {/* Dynamic ground shadow coupled directly to bounce height */}
        <span
          ref={shadowRef}
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 rounded-full bg-black/65 blur-[3.5px]"
          style={{ width: `${px * 0.78}px`, height: '7px' }}
        />

        {/* Parabolic toss wrapper (outer) + GPU 3D Cube (inner) */}
        <div ref={tossRef} className="sxp-dice-scene">
          <div
            ref={cubeRef}
            className="sxp-dice-cube"
            style={{
              width: `${px}px`,
              height: `${px}px`,
            }}
          >
            {/* 6-plate solid inner ivory shell eliminates all corner gaps during 3D tumble */}
            {CUBE_FACES.map((face) => (
              <div
                key={`shell_${face.num}`}
                className="sxp-dice-shell"
                style={{ transform: face.transform(shellDepth) }}
              />
            ))}

            {/* All 6 true 3D ivory faces with recessed pips */}
            {CUBE_FACES.map((face) => (
              <div
                key={face.num}
                className={`sxp-dice-face ${
                  activeGreen && !rolling && face.num === safeVal
                    ? 'ring-[1.5px] ring-[#22c55e]'
                    : ''
                }`}
                style={{ transform: face.transform(half) }}
              >
                <DiceFacePips faceVal={face.num} size={size} />
              </div>
            ))}
          </div>
        </div>
      </div>
      {label && <span className="text-[11px] font-semibold text-[#c2bdf0]">{label}</span>}
    </div>
  );

  if (!onClick) return dieBody;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label="Touch dice to roll"
      className="inline-flex items-center justify-center rounded-xl p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e] disabled:cursor-default transition-transform duration-150 active:scale-92"
    >
      {dieBody}
    </button>
  );
}

// Build 52-cell Ludo outer track
const TRACK: [number, number][] = [];
function pushSeg(r: number, c: number, dr: number, dc: number, n: number) {
  for (let i = 0; i < n; i++) TRACK.push([r + dr * i, c + dc * i]);
}
pushSeg(6, 1, 0, 1, 5);
pushSeg(5, 6, -1, 0, 6);
pushSeg(0, 7, 0, 1, 2);
pushSeg(1, 8, 1, 0, 5);
pushSeg(6, 9, 0, 1, 6);
pushSeg(7, 14, 1, 0, 2);
pushSeg(8, 13, 0, -1, 5);
pushSeg(9, 8, 1, 0, 6);
pushSeg(14, 7, 0, -1, 2);
pushSeg(13, 6, -1, 0, 5);
pushSeg(8, 5, 0, -1, 6);
pushSeg(7, 0, -1, 0, 2);

// Home Stretch Columns ordered for corner indices:
// 0 = Yellow (Bottom-Left -> up col 7), 1 = Blue (Top-Left -> right row 7),
// 2 = Red (Top-Right -> down col 7), 3 = Green (Bottom-Right -> left row 7)
const HOME_COLS: [number, number][][] = [
  [13, 7, -1, 0],
  [7, 1, 0, 1],
  [1, 7, 1, 0],
  [7, 13, 0, -1],
].map(([r, c, dr, dc]) =>
  Array.from({ length: 5 }, (_, i) => [r + dr * i, c + dc * i] as [number, number])
);

const BASE_ORIGINS: [number, number][] = [
  [9, 0], // 0: Bottom-Left (Yellow / YOU)
  [0, 0], // 1: Top-Left (Blue)
  [0, 9], // 2: Top-Right (Red / Opponent)
  [9, 9], // 3: Bottom-Right (Green)
];

function getMovableTokens(positions: number[][], colorIdx: number, roll: number): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 4; i++) {
    const p = positions[colorIdx][i];
    if (p < 0 ? roll === 6 : p + roll <= 56) moves.push(i);
  }
  return moves;
}

function getCaptures(
  players: number[],
  positions: number[][],
  colorIdx: number,
  nextPos: number
): [number, number][] {
  const hits: [number, number][] = [];
  if (nextPos > 50) return hits;
  const absTile = (STARTS[colorIdx] + nextPos) % 52;
  if (SAFE_TILES.has(absTile)) return hits;
  for (const other of players) {
    if (other === colorIdx) continue;
    for (let j = 0; j < 4; j++) {
      const q = positions[other][j];
      if (q >= 0 && q <= 50 && (STARTS[other] + q) % 52 === absTile) {
        hits.push([other, j]);
      }
    }
  }
  return hits;
}

function pickBotMove(
  players: number[],
  positions: number[][],
  colorIdx: number,
  roll: number,
  movable: number[]
): number {
  let bestIdx = movable[0];
  let bestScore = -1;
  for (const i of movable) {
    const p = positions[colorIdx][i];
    const np = p < 0 ? 0 : p + roll;
    let score = np;
    if (np === 56) score = 100;
    else if (getCaptures(players, positions, colorIdx, np).length > 0) score = 90;
    else if (p < 0) score = 70;
    else if (np <= 50 && SAFE_TILES.has((STARTS[colorIdx] + np) % 52)) score = 50 + np / 10;
    score += Math.random();
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

const REF_PT: number[][] = [
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];
const REF_XY: [number, number][] = [
  [0, 0],
  [90, 0],
  [0, -90],
  [0, 90],
  [-90, 0],
  [0, 180],
];
const REF_FINISH_RC: [number, number][] = [
  [8, 7], // 0: Bottom (Yellow)
  [7, 6], // 1: Left (Blue)
  [6, 7], // 2: Top (Red)
  [7, 8], // 3: Right (Green)
];
const REF_TEAM_COLORS = ['#f7c600', '#2f4fd6', '#e0241c', '#1fa83c'];
const REF_MOVER_LABELS = ['1ST MOVER', '2ND MOVER', '3RD MOVER', '4TH MOVER'];

function computePlayerScore(positions: number[][], colorIdx: number): number {
  const row = positions[colorIdx] || [0, 0, 0, 0];
  return row.reduce((sum, p) => sum + Math.max(0, p), 0);
}

function getRefPawnRC(colorIdx: number, tokenIdx: number, pos: number): [number, number] {
  if (pos < 0) {
    const [br, bc] = BASE_ORIGINS[colorIdx];
    const rOff = tokenIdx < 2 ? 2 : 4;
    const cOff = tokenIdx % 2 === 0 ? 2 : 4;
    return [br + rOff, bc + cOff];
  }
  if (pos <= 50) {
    return TRACK[(STARTS[colorIdx] + pos) % 52];
  }
  if (pos <= 55) {
    return HOME_COLS[colorIdx][pos - 51];
  }
  return REF_FINISH_RC[colorIdx];
}

/**
 * Exact 3D Tray Dice + Smooth HSL Perimeter Timer Ring from ludo__1__ab0fb868.html
 */
function RefDiceBox({
  value,
  rollSeq,
  rolling,
  isTurn,
  canTouchRoll,
  turnProgress,
  onRoll,
}: {
  value: number;
  rollSeq: number;
  rolling: boolean;
  isTurn: boolean;
  canTouchRoll: boolean;
  turnProgress: number;
  onRoll: () => void;
}) {
  const safeVal = Math.min(6, Math.max(1, value));
  const cubeRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<HTMLDivElement | null>(null);
  const angRef = useRef<[number, number]>([...REF_XY[safeVal - 1]]);
  const prevSeqRef = useRef(rollSeq);
  const rafRef = useRef<number | null>(null);
  const [animSpinning, setAnimSpinning] = useState(false);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const [tx, ty] = REF_XY[safeVal - 1];
    if (rollSeq === 0) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      prevSeqRef.current = 0;
      angRef.current = [tx, ty];
      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${tx}deg) rotateY(${ty}deg) rotateZ(0deg)`;
      }
      if (tlRef.current) {
        tlRef.current.style.transform = 'scale(1.2)';
      }
      return;
    }
    if (rollSeq === prevSeqRef.current) return;
    prevSeqRef.current = rollSeq;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const [startX, startY] = angRef.current;
    // Always spin forward across multiple fast rotations with zero snap-back
    const turnsX = Math.ceil((startX + 1080 - tx) / 360);
    const turnsY = Math.ceil((startY + 720 - ty) / 360);
    const endX = turnsX * 360 + tx;
    const endY = turnsY * 360 + ty;
    const wobbleSign = rollSeq % 2 === 0 ? 1 : -1;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReduced ? 140 : DICE_ROLL_DURATION_MS;
    const startTime = performance.now();

    setAnimSpinning(true);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Fast explosive launch + buttery smooth ease-out landing
      const ease = 1 - Math.pow(1 - t, 3.2);
      const curX = startX + (endX - startX) * ease;
      const curY = startY + (endY - startY) * ease;
      const curZ = prefersReduced
        ? 0
        : wobbleSign * Math.sin(t * Math.PI * 2) * Math.pow(1 - t, 2.0) * 18;

      // Subtle silky lift + soft landing cushion directly inside the same rAF frame
      const lift = prefersReduced
        ? 0
        : Math.sin(t * Math.PI) * Math.pow(1 - t * 0.25, 1.2);
      const settlePop =
        !prefersReduced && t > 0.8
          ? Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.06
          : 0;
      const sc = 1.2 - lift * 0.16 + settlePop;
      const tiltX = prefersReduced ? 0 : -lift * 16;
      const tiltY = prefersReduced ? 0 : wobbleSign * lift * 18;

      if (cubeRef.current) {
        cubeRef.current.style.transform = `rotateX(${curX.toFixed(2)}deg) rotateY(${curY.toFixed(2)}deg) rotateZ(${curZ.toFixed(2)}deg)`;
      }
      if (tlRef.current) {
        tlRef.current.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        angRef.current = [endX, endY];
        if (cubeRef.current) {
          cubeRef.current.style.transform = `rotateX(${endX}deg) rotateY(${endY}deg) rotateZ(0deg)`;
        }
        if (tlRef.current) {
          tlRef.current.style.transform = 'scale(1.2)';
        }
        setAnimSpinning(false);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [rollSeq, safeVal]);

  const isSpinning = rolling || animSpinning;
  const clampedProgress = Math.max(0, Math.min(1, turnProgress));
  const timerColor = `hsl(${Math.max(0, (clampedProgress - 0.15) / 0.85) * 130}, 85%, 52%)`;

  return (
    <button
      type="button"
      disabled={!canTouchRoll}
      onClick={canTouchRoll ? onRoll : undefined}
      aria-label={canTouchRoll ? 'Tap the dice to roll' : 'Player dice'}
      className={`sxp-ref-dw ${isTurn ? 'act' : ''} ${canTouchRoll ? 'go can-tap' : ''} focus-visible:outline-none`}
    >
      <div className={`sxp-ref-die ${isSpinning ? 'roll' : ''}`}>
        <svg className="sxp-ref-rg" viewBox="0 0 100 100" aria-hidden="true">
          <path
            pathLength={100}
            d="M50 3H80A17 17 0 0 1 97 20V80A17 17 0 0 1 80 97H20A17 17 0 0 1 3 80V20A17 17 0 0 1 20 3Z"
            style={{
              strokeDasharray: isTurn ? `${(clampedProgress * 100).toFixed(1)} 100` : '100 100',
              stroke: isTurn ? timerColor : undefined,
            }}
          />
        </svg>

        <div className="sxp-ref-in">
          <div ref={tlRef} className="sxp-ref-tl">
            <div ref={cubeRef} className="sxp-ref-cube">
              {[1, 2, 3, 4, 5, 6].map((faceNum) => (
                <div key={faceNum} className={`sxp-ref-f sxp-ref-f${faceNum}`}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cellIdx) => (
                    <b
                      key={cellIdx}
                      className={REF_PT[faceNum - 1].includes(cellIdx) ? 'on' : ''}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </button>
  );
}

/**
 * Exact Player HUD Row Dock from ludo__1__ab0fb868.html:
 * Avatar (conic turn progress) + Nameplate (<em>) + 3 Hearts (<div class="hr">) + RefDiceBox
 */
function RefPlayerDock({
  name,
  avatarUrl,
  avatarVariant,
  side,
  diceValue,
  rollSeq,
  isTurn,
  isRolling,
  canTouchRoll,
  turnProgress,
  lives,
  onRoll,
}: {
  name: string;
  avatarUrl?: string | null;
  avatarVariant: number;
  side: 'left' | 'right';
  diceValue: number;
  rollSeq: number;
  isTurn: boolean;
  isRolling: boolean;
  canTouchRoll: boolean;
  turnProgress: number;
  lives: number;
  onRoll: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);

  const avCircle = (
    <div
      className={`sxp-ref-av ${isTurn ? 'on' : ''}`}
      style={{ '--p': isTurn ? turnProgress.toFixed(3) : '1' } as Record<string, string>}
    >
      <div className="sxp-ref-av-inner">
        {avatarUrl && !imgErr ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <PlayerPortraitAvatar variant={avatarVariant} size={45} />
        )}
      </div>
    </div>
  );

  const heartsRow = (
    <div className="sxp-ref-hr" aria-label={`${lives} hearts left`}>
      {[0, 1, 2].map((idx) => (
        <span key={idx} className={idx < lives ? '' : 'x'}>
          ♥
        </span>
      ))}
    </div>
  );

  const nameTag = <em className="sxp-ref-em">{name.toUpperCase()}</em>;

  const diceNode = (
    <RefDiceBox
      value={diceValue}
      rollSeq={rollSeq}
      rolling={isRolling}
      isTurn={isTurn}
      canTouchRoll={canTouchRoll}
      turnProgress={turnProgress}
      onRoll={onRoll}
    />
  );

  // Top-right opponent puts name on top -> avatar -> hearts; bottom-left puts avatar -> hearts -> name (exact ludo__1__ab0fb868.html)
  const playerCol =
    side === 'right' ? (
      <div className="sxp-ref-pc">
        {nameTag}
        {avCircle}
        {heartsRow}
      </div>
    ) : (
      <div className="sxp-ref-pc">
        {avCircle}
        {heartsRow}
        {nameTag}
      </div>
    );

  return (
    <div className="sxp-ref-pl">
      {side === 'left' ? (
        <>
          {playerCol}
          {diceNode}
        </>
      ) : (
        <>
          {diceNode}
          {playerCol}
        </>
      )}
    </div>
  );
}

const REF_STATIC_CELLS: {
  r: number;
  c: number;
  cl: string;
  symbol: string;
  symbolColor?: string;
}[] = (() => {
  const arrowMap: Record<string, [string, string]> = {
    '0,7': ['▼', '#e0241c'],
    '14,7': ['▲', '#f7c600'],
    '7,0': ['▶', '#2f4fd6'],
    '7,14': ['◀', '#1fa83c'],
  };
  const startMap: Record<string, string> = {
    '6,1': 'cb',
    '1,8': 'cr',
    '8,13': 'cg',
    '13,6': 'cy',
  };
  const starSet = new Set(['2,6', '6,12', '12,8', '8,2']);
  const cells: { r: number; c: number; cl: string; symbol: string; symbolColor?: string }[] = [];

  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      if ((r < 6 || r > 8) && (c < 6 || c > 8)) continue;
      if (r > 5 && r < 9 && c > 5 && c < 9) continue;
      const k = `${r},${c}`;
      let cl = '';
      let symbol = '';
      let symbolColor: string | undefined;

      if (r === 7 && c >= 1 && c <= 5) cl = 'cb';
      else if (r === 7 && c >= 9 && c <= 13) cl = 'cg';
      else if (c === 7 && r >= 1 && r <= 5) cl = 'cr';
      else if (c === 7 && r >= 9 && r <= 13) cl = 'cy';

      if (arrowMap[k]) {
        symbol = arrowMap[k][0];
        symbolColor = arrowMap[k][1];
      } else if (startMap[k]) {
        cl = startMap[k];
        symbol = '★';
      } else if (starSet.has(k)) {
        symbol = '★';
        symbolColor = '#b5bac6';
      }

      cells.push({ r, c, cl, symbol, symbolColor });
    }
  }
  return cells;
})();

const REF_YARDS: { gridArea: string; colorIdx: number; cssColor: string }[] = [
  { gridArea: '1 / 1 / 7 / 7', colorIdx: 1, cssColor: '#2f4fd6' }, // Blue Top-Left
  { gridArea: '1 / 10 / 7 / 16', colorIdx: 2, cssColor: '#e0241c' }, // Red Top-Right
  { gridArea: '10 / 1 / 16 / 7', colorIdx: 0, cssColor: '#f7c600' }, // Yellow Bottom-Left
  { gridArea: '10 / 10 / 16 / 16', colorIdx: 3, cssColor: '#1fa83c' }, // Green Bottom-Right
];

function RefLudoBoard({
  players,
  positions,
  scoresByColor,
  activeColor,
  firstMoverColor,
  winner,
  isLocalTurn,
  movable,
  hoppingPawn,
  onTokenClick,
}: {
  players: number[];
  positions: number[][];
  scoresByColor: Record<number, number>;
  activeColor: number;
  firstMoverColor: number;
  winner: number;
  isLocalTurn: boolean;
  movable: number[];
  hoppingPawn?: { key: string; seq: number } | null;
  onTokenClick: (tokenIdx: number) => void;
}) {
  // Ordered mover labels starting from firstMoverColor seat
  const firstSeat = Math.max(0, players.indexOf(firstMoverColor));
  const orderedFromFirst = players.map((_, i) => players[(firstSeat + i) % players.length]);

  // Group all active pawns by grid cell for automatic stacking & 0.17s CSS glide
  const cellGroups = new Map<string, { c: number; i: number; r: number; col: number }[]>();
  for (const c of players) {
    for (let i = 0; i < 4; i++) {
      const pos = positions[c]?.[i] ?? 0;
      const [r, col] = getRefPawnRC(c, i, pos);
      const key = `${r},${col}`;
      const list = cellGroups.get(key) || [];
      list.push({ c, i, r, col });
      cellGroups.set(key, list);
    }
  }

  const renderedTokens: {
    key: string;
    c: number;
    i: number;
    r: number;
    col: number;
    dx: number;
    dy: number;
    scale: number;
    zIndex: number;
    canMove: boolean;
  }[] = [];

  cellGroups.forEach((group) => {
    const n = group.length;
    group.forEach((item, j) => {
      const dx = n === 1 ? 0 : n === 2 ? (j - 0.5) * 55 : ((j % 2) - 0.5) * 55;
      const dy = n < 3 ? 0 : j < 2 ? -16 : 18;
      const scale = n > 1 ? 0.68 : 1;
      const canMove = isLocalTurn && item.c === activeColor && movable.includes(item.i);
      const zIndex = canMove ? 30 + j : 5 + item.r * 2 + j;
      renderedTokens.push({
        key: `${item.c}_${item.i}`,
        c: item.c,
        i: item.i,
        r: item.r,
        col: item.col,
        dx,
        dy,
        scale,
        zIndex,
        canMove,
      });
    });
  });

  // Sort deterministically by key so DOM nodes stay mounted & CSS left/top transition animates smoothly!
  renderedTokens.sort((a, b) => a.key.localeCompare(b.key));

  return (
    <div className="sxp-ref-bd" role="img" aria-label="Ludo game board">
      {REF_STATIC_CELLS.map((cell) => (
        <div
          key={`c_${cell.r}_${cell.c}`}
          className={`sxp-ref-cell ${cell.cl}`}
          style={{
            gridArea: `${cell.r + 1} / ${cell.c + 1}`,
            color: cell.symbolColor,
          }}
        >
          {cell.symbol}
        </div>
      ))}

      {REF_YARDS.map((yd) => {
        const isParticipant = players.includes(yd.colorIdx);
        const moverRank = orderedFromFirst.indexOf(yd.colorIdx);
        const isActiveYard = winner < 0 && activeColor === yd.colorIdx;
        return (
          <div
            key={`yd_${yd.colorIdx}`}
            className={`sxp-ref-yd ${isActiveYard ? 'on' : ''}`}
            style={{ gridArea: yd.gridArea, '--c': yd.cssColor } as Record<string, string>}
          >
            {isParticipant && (
              <>
                <div className="sxp-ref-sc">
                  SCORE
                  <b>{scoresByColor[yd.colorIdx] ?? 0}</b>
                </div>
                <div className={`sxp-ref-mv ${moverRank > 0 ? 'g' : ''}`}>
                  {REF_MOVER_LABELS[moverRank] || 'MOVER'}
                </div>
              </>
            )}
          </div>
        );
      })}

      <div className="sxp-ref-ct">⌂</div>

      {renderedTokens.map((tok) => {
        const isHopping = hoppingPawn?.key === tok.key;
        const hopClass = isHopping
          ? hoppingPawn.seq % 2 === 0
            ? 'hop-a'
            : 'hop-b'
          : '';
        return (
          <div
            key={tok.key}
            onClick={tok.canMove ? () => onTokenClick(tok.i) : undefined}
            className={`sxp-ref-tk ${tok.canMove ? 'go' : ''} ${hopClass}`}
            style={
              {
                '--tc': REF_TEAM_COLORS[tok.c],
                transform: `translate3d(${tok.col * 100 + tok.dx}%, ${tok.r * 100 + tok.dy}%, 0) scale(${tok.scale})`,
                zIndex: isHopping ? 60 : tok.zIndex,
              } as Record<string, string | number>
            }
          >
            <i />
          </div>
        );
      })}
    </div>
  );
}

function RefLobbySplash({
  leftName,
  rightName,
  firstMover,
  countdownSec,
  leftAvatarUrl,
}: {
  leftName: string;
  rightName: string;
  firstMover: string;
  countdownSec: number;
  leftAvatarUrl?: string | null;
}) {
  return (
    <div className="sxp-ref-lb absolute inset-0 z-30 flex flex-col items-center justify-center px-4 py-6 text-center gap-2.5">
      <h2 className="text-[#3ddc84] text-[15px] font-black tracking-[2px] drop-shadow-[0_0_14px_#3ddc84]">
        OPPONENT FOUND!
      </h2>
      <p className="text-[#8e96c8] text-xs font-semibold">Get ready to play</p>

      <div className="flex items-center gap-3.5 my-3.5">
        <div className="flex flex-col items-center gap-1.5 text-xs font-bold">
          <div className="w-[48px] h-[48px] rounded-full border-[3px] border-[#d9a400] bg-[#2a1f10] text-[#f7c600] grid place-items-center text-xl font-black overflow-hidden shadow-[0_0_16px_#d9a400]">
            {leftAvatarUrl ? (
              <img
                src={leftAvatarUrl}
                alt={leftName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              (leftName || 'L').slice(0, 1).toUpperCase()
            )}
          </div>
          <span className="max-w-[82px] truncate text-white">{leftName}</span>
          <span className="w-2 h-2 rounded-full bg-[#f7c600]" />
        </div>

        <div className="sxp-ref-ring">
          <small className="text-[11px] font-bold">VS</small>
          <big>{Math.max(1, countdownSec)}</big>
          <small className="text-[11px] font-bold">seconds</small>
        </div>

        <div className="flex flex-col items-center gap-1.5 text-xs font-bold">
          <div className="w-[48px] h-[48px] rounded-full border-[3px] border-[#c0392b] bg-[#2a1010] text-[#ff6b5e] grid place-items-center text-xl font-black shadow-[0_0_16px_#c0392b]">
            {(rightName || 'S').slice(0, 1).toUpperCase()}
          </div>
          <span className="max-w-[82px] truncate text-white">{rightName}</span>
          <span className="w-2 h-2 rounded-full bg-[#e0241c]" />
        </div>
      </div>

      <div className="bg-[#171a4a] border border-[#2f3580] rounded-[22px] px-5 py-2.5 text-[13px] font-bold text-white">
        First Mover: <b className="text-[#ff5b4d]">{firstMover}</b> 🎲
        <small className="block text-[#7c84b8] text-[10px] mt-0.5 font-semibold">
          Randomly assigned at match start
        </small>
      </div>

      <div className="w-[150px] h-[5px] rounded-[3px] bg-[#262b66] overflow-hidden">
        <div className="sxp-found-bar h-full w-full bg-gradient-to-r from-[#2d6cf0] to-[#3ddc84] shadow-[0_0_8px_#3ddc84]" />
      </div>
      <p className="text-[#8e96c8] text-xs font-semibold">Game starts automatically</p>
    </div>
  );
}

function RefSettingsModal({
  soundOn,
  onToggleSound,
  onLeave,
  onClose,
}: {
  soundOn: boolean;
  onToggleSound: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 bg-black/75 grid place-items-center z-40 px-4">
      <div className="bg-gradient-to-b from-[#1b2678] to-[#0d1448] border-2 border-[#6d8cff] rounded-[18px] px-6 py-5 text-center flex flex-col gap-3 min-w-[240px] shadow-[0_0_40px_rgba(91,125,255,0.4)]">
        <h2 className="text-[22px] font-black text-white">Settings</h2>
        <button
          type="button"
          onClick={onToggleSound}
          className="border-0 rounded-[12px] py-2.5 px-4 bg-gradient-to-b from-[#27b85c] to-[#12843b] text-white font-bold text-sm shadow-[0_3px_0_#0a5a27,0_6px_12px_rgba(0,0,0,0.4)]"
        >
          Sound: {soundOn ? 'on' : 'off'}
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="border-0 rounded-[12px] py-2.5 px-4 bg-gradient-to-b from-[#3c52c4] to-[#223189] text-white font-bold text-sm shadow-[0_3px_0_#141f5a,0_6px_12px_rgba(0,0,0,0.4)]"
        >
          Leave match
        </button>
        <button
          type="button"
          onClick={onClose}
          className="border-0 rounded-[12px] py-2.5 px-4 bg-gradient-to-b from-[#3c52c4] to-[#223189] text-white font-bold text-sm shadow-[0_3px_0_#141f5a,0_6px_12px_rgba(0,0,0,0.4)]"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function RefResultModal({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="absolute inset-0 bg-black/75 grid place-items-center z-40 px-4">
      <div className="bg-gradient-to-b from-[#1b2678] to-[#0d1448] border-2 border-[#6d8cff] rounded-[18px] px-6 py-5 text-center flex flex-col gap-3 min-w-[250px] shadow-[0_0_40px_rgba(91,125,255,0.45)]">
        <h2 className="text-[22px] font-black text-white">{title}</h2>
        <p className="text-xs font-bold text-[#c7d8ff] whitespace-pre-line leading-relaxed">
          {subtitle}
        </p>
        <button
          type="button"
          onClick={onAction}
          className="border-0 rounded-[12px] py-2.5 px-4 bg-gradient-to-b from-[#27b85c] to-[#12843b] text-white font-extrabold text-sm shadow-[0_3px_0_#0a5a27,0_6px_12px_rgba(0,0,0,0.4)]"
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}

type LudoMode = '1bot' | '3bot' | '2p' | '4p';

interface LudoState {
  mode: LudoMode;
  players: number[];
  humanColors: number[];
  positions: number[][];
  diceByPlayer: Record<number, number>;
  rollSeqByPlayer: Record<number, number>;
  turnIdx: number;
  firstTurnIdx: number;
  roll: number;
  consecutiveSixes: number;
  movable: number[];
  winner: number;
  winReason: string;
  rolling: boolean;
  note: string;
  msg: string;
}

interface PortraitPreset {
  bgFrom: string;
  bgTo: string;
  skin: string;
  hair: string;
  shirt: string;
  beard?: boolean;
  glasses?: boolean;
  cap?: string;
  longHair?: boolean;
}

const MATCH_AVATAR_PRESETS: PortraitPreset[] = [
  { bgFrom: '#38bdf8', bgTo: '#1d4ed8', skin: '#f3c19d', hair: '#1e1b24', shirt: '#f59e0b', beard: true },
  { bgFrom: '#a855f7', bgTo: '#4c1d95', skin: '#e6a87c', hair: '#2a1a12', shirt: '#ec4899', longHair: true },
  { bgFrom: '#22c55e', bgTo: '#14532d', skin: '#d89b72', hair: '#171717', shirt: '#38bdf8', glasses: true, beard: true },
  { bgFrom: '#f97316', bgTo: '#9a3412', skin: '#f5cba7', hair: '#451a03', shirt: '#22c55e', cap: '#ef4444' },
  { bgFrom: '#ec4899', bgTo: '#831843', skin: '#c6865c', hair: '#18181b', shirt: '#facc15', beard: true },
  { bgFrom: '#06b6d4', bgTo: '#164e63', skin: '#f1c29b', hair: '#3b1f0e', shirt: '#a855f7', glasses: true, longHair: true },
  { bgFrom: '#eab308', bgTo: '#854d0e', skin: '#d59568', hair: '#1f2937', shirt: '#2563eb', cap: '#111827' },
  { bgFrom: '#6366f1', bgTo: '#312e81', skin: '#e8b48e', hair: '#27170d', shirt: '#10b981', glasses: true },
];

function PlayerPortraitAvatar({
  variant,
  size = 72,
}: {
  variant: number;
  size?: number;
}) {
  const p = MATCH_AVATAR_PRESETS[((variant % MATCH_AVATAR_PRESETS.length) + MATCH_AVATAR_PRESETS.length) % MATCH_AVATAR_PRESETS.length];
  const gradId = `sxp-av-bg-${variant}-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="block shrink-0"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="25%" r="75%">
          <stop offset="0%" stopColor={p.bgFrom} />
          <stop offset="100%" stopColor={p.bgTo} />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${gradId})`} />
      {/* Shoulders / Jersey */}
      <path d="M10 64 C11 50, 21 44, 32 44 C43 44, 53 50, 54 64 Z" fill={p.shirt} />
      <path d="M26 44 L32 51 L38 44 Z" fill="#ffffff" fillOpacity="0.3" />
      {/* Neck */}
      <rect x="27" y="38" width="10" height="9" rx="4" fill={p.skin} />
      {/* Long hair back */}
      {p.longHair && (
        <path
          d="M17 28 C17 15, 24 11, 32 11 C40 11, 47 15, 47 28 L49 45 C44 43, 41 42, 40 38 L24 38 C23 42, 20 43, 15 45 Z"
          fill={p.hair}
        />
      )}
      {/* Ears */}
      <circle cx="19.5" cy="29" r="3.4" fill={p.skin} />
      <circle cx="44.5" cy="29" r="3.4" fill={p.skin} />
      {/* Face */}
      <ellipse cx="32" cy="28.5" rx="12.5" ry="13.5" fill={p.skin} />
      {/* Hair / Cap */}
      {p.cap ? (
        <>
          <path d="M18 24 C19 13, 25 10, 32 10 C39 10, 45 13, 46 24 Z" fill={p.cap} />
          <path d="M17 23.5 Q32 20.5 49 24.5 Q47 27 42 26 Q32 24 19 25.5 Z" fill={p.cap} />
          <circle cx="32" cy="18" r="2.2" fill="#ffffff" fillOpacity="0.85" />
        </>
      ) : (
        <path
          d="M19 26 C19 14, 25 11, 32 11 C39 11, 45 14, 45 26 C42 21, 37 19, 32 19 C27 19, 22 21, 19 26 Z"
          fill={p.hair}
        />
      )}
      {/* Eyes */}
      <circle cx="27" cy="28" r="1.7" fill="#111827" />
      <circle cx="37" cy="28" r="1.7" fill="#111827" />
      <circle cx="27.5" cy="27.4" r="0.55" fill="#ffffff" />
      <circle cx="37.5" cy="27.4" r="0.55" fill="#ffffff" />
      {/* Glasses */}
      {p.glasses && (
        <g stroke="#1f2937" strokeWidth="1.5" fill="#ffffff" fillOpacity="0.18">
          <rect x="22.5" y="25" width="8.5" height="6" rx="2" />
          <rect x="33" y="25" width="8.5" height="6" rx="2" />
          <line x1="31" y1="28" x2="33" y2="28" />
        </g>
      )}
      {/* Beard */}
      {p.beard && (
        <path
          d="M21 31 C21.5 39, 26 42.5, 32 42.5 C38 42.5, 42.5 39, 43 31 C40.5 35, 37 36.5, 32 36.5 C27 36.5, 23.5 35, 21 31 Z"
          fill={p.hair}
          fillOpacity="0.88"
        />
      )}
      {/* Smile */}
      <path
        d="M28 34.5 Q32 37.8 36 34.5"
        fill="none"
        stroke={p.beard ? '#ffffff' : '#7c2d12'}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
export interface LudoGameViewProps {
  userBalance?: number;
  onBack: () => void;
  onOpenWallet?: () => void;
  initialRoomCode?: string;
}

export function LudoGameView({
  userBalance,
  onBack,
  onOpenWallet,
  initialRoomCode = '',
}: LudoGameViewProps) {
  const balance = typeof userBalance === 'number' ? userBalance : gameEngine.user.balance;
  const playerName = gameEngine.user.name || 'Player';

  // Local stats (wins & net profit) persisted in localStorage
  const [ludoStats, setLudoStats] = useState<LudoLocalStats>(() => readLudoStats());
  const ludoStatsRef = useRef(ludoStats);
  ludoStatsRef.current = ludoStats;

  // Floating toast banner inside Ludo view
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  const applyDelta = useCallback(
    (
      amount: number,
      _reason?: string,
      opts?: { incrementWin?: boolean; profitDelta?: number }
    ) => {
      if (amount !== 0) {
        gameEngine.adjustUserBalance(amount);
      }
      if (opts?.incrementWin || typeof opts?.profitDelta === 'number') {
        const cur = ludoStatsRef.current;
        const next: LudoLocalStats = {
          wonCount: cur.wonCount + (opts?.incrementWin ? 1 : 0),
          profit: Math.round((cur.profit + (opts?.profitDelta ?? 0)) * 100) / 100,
        };
        ludoStatsRef.current = next;
        setLudoStats(next);
        saveLudoStats(next);
      }
    },
    []
  );

  // Lobby sub-view ('nexus' matches reference video by default; 'hub' is Royal Sapphire Hub)
  const [lobbyView, setLobbyView] = useState<'nexus' | 'hub'>('nexus');
  const [activeMatch, setActiveMatch] = useState<NexusMatchConfig | null>(null);
  const activeMatchRef = useRef<NexusMatchConfig | null>(null);
  activeMatchRef.current = activeMatch;
  const [searchingMatch, setSearchingMatch] = useState<NexusMatchConfig | null>(null);
  const [matchedOpponent, setMatchedOpponent] = useState<{ name: string; avatarVariant: number } | null>(null);

  // Offline / Local Ludo State
  const [game, setGame] = useState<LudoState | null>(null);
  const [isOfflineStepping, setIsOfflineStepping] = useState(false);
  const [hoppingPawn, setHoppingPawn] = useState<{ key: string; seq: number } | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => readSoundEnabled());
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const [vibrateOn, setVibrateOn] = useState<boolean>(() => readVibrateEnabled());
  const vibrateOnRef = useRef(vibrateOn);
  vibrateOnRef.current = vibrateOn;
  const gameRef = useRef<LudoState | null>(null);
  gameRef.current = game;
  const rollingLockRef = useRef(false);
  const movingLockRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const stepIntervalRef = useRef<number | null>(null);

  // Reference UI Modals & Board Toast
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [boardToast, setBoardToast] = useState('');
  const boardToastTimerRef = useRef<number | null>(null);
  const [lobbyCountdown, setLobbyCountdown] = useState(0);
  const lobbyIntervalRef = useRef<number | null>(null);

  // Join code input retained for Hub props compatibility
  const normalizedInitialCode = normalizeRoomCode(initialRoomCode);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(normalizedInitialCode);

  // Reference-video Arena HUD 100ms continuous turn timers & 3-2-1 "OPPONENT FOUND!" intro
  const [offlineTimeLeft, setOfflineTimeLeft] = useState(MATCH_DURATION_SECONDS);
  const [offlineTurnTimer, setOfflineTurnTimer] = useState<{ key: string; progress: number }>({
    key: '',
    progress: 1,
  });
  const [offlineLives, setOfflineLives] = useState<Record<number, number>>({
    0: 3,
    1: 3,
    2: 3,
    3: 3,
  });
  const offlineLivesRef = useRef(offlineLives);
  offlineLivesRef.current = offlineLives;
  const [foundIntro, setFoundIntro] = useState<{
    leftName: string;
    rightName: string;
    firstMover: string;
  } | null>(null);

  const adminConfig = DEFAULT_LUDO_ADMIN_CONFIG;
  const offlineTimeoutKeyRef = useRef<string | null>(null);
  const lastOfflineBuzzKeyRef = useRef<string>('');

  const showBoardToast = useCallback((msg: string) => {
    setBoardToast(msg);
    if (boardToastTimerRef.current !== null) {
      window.clearTimeout(boardToastTimerRef.current);
    }
    boardToastTimerRef.current = window.setTimeout(() => {
      setBoardToast('');
      boardToastTimerRef.current = null;
    }, 1350);
  }, []);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LUDO_SOUND_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) {
        unlockDiceAudio();
        playPawnMoveSound(true);
      }
      return next;
    });
  };

  const toggleVibrate = () => {
    setVibrateOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LUDO_VIBRATE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) vibrateTurnCue([100]);
      return next;
    });
  };

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (stepIntervalRef.current !== null) {
      window.clearInterval(stepIntervalRef.current);
      stepIntervalRef.current = null;
    }
    rollingLockRef.current = false;
    movingLockRef.current = false;
    setIsOfflineStepping(false);
    setHoppingPawn(null);
  }, []);

  useEffect(
    () => () => {
      clearAllTimers();
      if (lobbyIntervalRef.current !== null) {
        window.clearInterval(lobbyIntervalRef.current);
      }
      if (boardToastTimerRef.current !== null) {
        window.clearTimeout(boardToastTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    },
    [clearAllTimers]
  );

  const triggerFoundIntro = useCallback(
    (leftName: string, rightName: string, firstMover: string) => {
      if (lobbyIntervalRef.current !== null) {
        window.clearInterval(lobbyIntervalRef.current);
        lobbyIntervalRef.current = null;
      }
      let sec = 3;
      setLobbyCountdown(sec);
      setFoundIntro({ leftName, rightName, firstMover });
      lobbyIntervalRef.current = window.setInterval(() => {
        sec -= 1;
        if (sec <= 0) {
          if (lobbyIntervalRef.current !== null) {
            window.clearInterval(lobbyIntervalRef.current);
            lobbyIntervalRef.current = null;
          }
          setLobbyCountdown(0);
          setFoundIntro(null);
        } else {
          setLobbyCountdown(sec);
        }
      }, 900);
    },
    []
  );

  const getOfflineName = (mode: LudoMode, players: number[], colorIdx: number): string => {
    if (mode === '1bot') {
      return colorIdx === 0 ? playerName : 'Sonu';
    }
    if (mode === '3bot') {
      return colorIdx === 0 ? playerName : `Bot ${players.indexOf(colorIdx)}`;
    }
    return `Player ${players.indexOf(colorIdx) + 1}`;
  };

  // ---------------- OFFLINE / LOCAL LUDO HANDLERS ----------------
  const startNewGame = (
    mode: LudoMode,
    matchCfg?: NexusMatchConfig | null,
    opts?: { opponentName?: string; opponentAvatarVariant?: number; skipFoundSplash?: boolean }
  ) => {
    const resolvedMatch = matchCfg ?? null;
    if (resolvedMatch && resolvedMatch.entry > 0) {
      if (gameEngine.user.balance < resolvedMatch.entry) {
        showToast(`Balance kam hai! Entry ₹${resolvedMatch.entry} chahiye.`);
        return;
      }
      gameEngine.adjustUserBalance(-resolvedMatch.entry);
    }

    activeMatchRef.current = resolvedMatch;
    setActiveMatch(resolvedMatch);
    if (opts?.opponentName) {
      setMatchedOpponent({
        name: opts.opponentName,
        avatarVariant: typeof opts.opponentAvatarVariant === 'number' ? opts.opponentAvatarVariant : 4,
      });
    } else if (!resolvedMatch) {
      setMatchedOpponent(null);
    }

    unlockDiceAudio();
    clearAllTimers();
    setSettingsOpen(false);
    setBoardToast('');
    const players = mode === '1bot' || mode === '2p' ? [0, 2] : [0, 1, 2, 3];
    const humanColors = mode === '1bot' || mode === '3bot' ? [0] : players;
    const firstTurnIdx = Math.floor(Math.random() * players.length);
    const firstColor = players[firstTurnIdx];

    const durationMin = resolvedMatch?.durationMin ?? adminConfig.offlineDurationMin;
    setOfflineTimeLeft(durationMin * 60);
    setOfflineTurnTimer({ key: '', progress: 1 });
    offlineTimeoutKeyRef.current = null;
    setOfflineLives({ 0: 3, 1: 3, 2: 3, 3: 3 });

    const leftLabel = getOfflineName(mode, players, 0);
    const rightLabel =
      opts?.opponentName
        ? opts.opponentName
        : mode === '1bot'
          ? 'Sonu'
          : mode === '3bot'
            ? '3 Bots'
            : mode === '2p'
              ? 'Player 2'
              : '4 Friends';
    const firstMoverLabel =
      firstColor === 0 && (mode === '1bot' || mode === '3bot')
        ? 'You'
        : opts?.opponentName && mode === '1bot' && firstColor !== 0
          ? opts.opponentName
          : getOfflineName(mode, players, firstColor);

    if (opts?.skipFoundSplash) {
      if (lobbyIntervalRef.current !== null) {
        window.clearInterval(lobbyIntervalRef.current);
        lobbyIntervalRef.current = null;
      }
      setLobbyCountdown(0);
      setFoundIntro(null);
    } else {
      triggerFoundIntro(leftLabel, rightLabel, firstMoverLabel);
    }

    setGame({
      mode,
      players,
      humanColors,
      positions: [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
      diceByPlayer: { 0: 3, 1: 1, 2: 5, 3: 6 },
      rollSeqByPlayer: { 0: 0, 1: 0, 2: 0, 3: 0 },
      turnIdx: firstTurnIdx,
      firstTurnIdx,
      roll: 0,
      consecutiveSixes: 0,
      movable: [],
      winner: -1,
      winReason: '',
      rolling: false,
      note: '',
      msg: '',
    });
  };

  const finishPawnMove = useCallback(
    (c: number, tokenIdx: number, targetPos: number, rollUsed: number) => {
      movingLockRef.current = false;
      setIsOfflineStepping(false);

      setGame((prev) => {
        if (!prev || prev.winner > -1) return prev;
        const nextPosMatrix = prev.positions.map((row) => [...row]);
        const captures = getCaptures(prev.players, nextPosMatrix, c, targetPos);
        captures.forEach(([oc, ot]) => {
          nextPosMatrix[oc][ot] = 0;
        });
        nextPosMatrix[c][tokenIdx] = targetPos;

        if (captures.length > 0) {
          playPawnCaptureSound(soundOnRef.current);
          showBoardToast('Captured! Roll again');
        } else if (targetPos === 56) {
          playDiceLandSound(6, soundOnRef.current);
          showBoardToast('Home! Roll again');
        } else if (rollUsed === 6) {
          showBoardToast('Six! Roll again');
        }

        const extraTurn = rollUsed === 6 || captures.length > 0 || targetPos === 56;
        const note =
          captures.length > 0
            ? 'Captured! '
            : targetPos === 56
              ? 'Home! '
              : '';

        if (nextPosMatrix[c].every((x) => x === 56)) {
          const curMatch = activeMatchRef.current;
          if (c === 0) {
            const prize = curMatch ? curMatch.prize : adminConfig.offlinePrize;
            const entry = curMatch ? curMatch.entry : 0;
            applyDelta(prize, 'Ludo jeet', {
              incrementWin: true,
              profitDelta: prize - entry,
            });
            showToast(prize > 0 ? `You win! +₹${prize}` : 'You win!');
          } else if (curMatch && curMatch.entry > 0) {
            applyDelta(0, 'Ludo loss', { profitDelta: -curMatch.entry });
          }
          return {
            ...prev,
            positions: nextPosMatrix,
            movable: [],
            roll: 0,
            consecutiveSixes: 0,
            winner: c,
            winReason: 'All four pawns reached home.',
            note,
          };
        }

        return {
          ...prev,
          positions: nextPosMatrix,
          movable: [],
          roll: 0,
          consecutiveSixes: extraTurn ? prev.consecutiveSixes : 0,
          note,
          turnIdx: extraTurn ? prev.turnIdx : (prev.turnIdx + 1) % prev.players.length,
        };
      });
    },
    [adminConfig.offlinePrize, applyDelta, showBoardToast, showToast]
  );

  const executeMove = useCallback(
    (tokenIdx: number) => {
      const cur = gameRef.current;
      if (
        !cur ||
        cur.winner > -1 ||
        movingLockRef.current ||
        !cur.movable.includes(tokenIdx)
      ) {
        return;
      }

      const c = cur.players[cur.turnIdx];
      const curPos = cur.positions[c][tokenIdx];
      const rollUsed = cur.roll;
      const targetPos = curPos < 0 ? 0 : curPos + rollUsed;
      const totalSteps = curPos < 0 ? 1 : rollUsed;

      movingLockRef.current = true;
      setIsOfflineStepping(true);
      setGame((prev) => (prev ? { ...prev, movable: [] } : prev));

      if (stepIntervalRef.current !== null) {
        window.clearInterval(stepIntervalRef.current);
        stepIntervalRef.current = null;
      }

      const tokenKey = `${c}_${tokenIdx}`;
      let stepDone = 0;

      const performSingleHop = () => {
        stepDone += 1;
        playPawnMoveSound(soundOnRef.current, stepDone - 1);
        setHoppingPawn({ key: tokenKey, seq: stepDone });
        setGame((prev) => {
          if (!prev || prev.winner > -1) return prev;
          const nextPos = prev.positions.map((row) => [...row]);
          nextPos[c][tokenIdx] = nextPos[c][tokenIdx] < 0 ? 0 : Math.min(56, nextPos[c][tokenIdx] + 1);
          return { ...prev, positions: nextPos };
        });

        if (stepDone >= totalSteps) {
          if (stepIntervalRef.current !== null) {
            window.clearInterval(stepIntervalRef.current);
            stepIntervalRef.current = null;
          }
          const finTid = window.setTimeout(() => {
            setHoppingPawn(null);
            finishPawnMove(c, tokenIdx, targetPos, rollUsed);
          }, 180);
          timersRef.current.push(finTid);
        }
      };

      // Step 1 hops immediately on tap — zero sluggish delay
      performSingleHop();
      if (totalSteps > 1) {
        stepIntervalRef.current = window.setInterval(performSingleHop, 175);
      }
    },
    [finishPawnMove]
  );

  const rollDice = useCallback(() => {
    const cur = gameRef.current;
    if (
      !cur ||
      cur.winner > -1 ||
      cur.rolling ||
      cur.roll > 0 ||
      rollingLockRef.current ||
      movingLockRef.current
    ) {
      return;
    }

    rollingLockRef.current = true;
    const activeColor = cur.players[cur.turnIdx];
    const rolled = 1 + Math.floor(Math.random() * 6);
    playDiceRollSound(soundOnRef.current);

    setGame((prev) => {
      if (!prev || prev.winner > -1) return prev;
      return {
        ...prev,
        rolling: true,
        note: '',
        diceByPlayer: { ...prev.diceByPlayer, [activeColor]: rolled },
        rollSeqByPlayer: {
          ...prev.rollSeqByPlayer,
          [activeColor]: (prev.rollSeqByPlayer[activeColor] ?? 0) + 1,
        },
      };
    });

    const settleId = window.setTimeout(() => {
      rollingLockRef.current = false;
      playDiceLandSound(rolled, soundOnRef.current);
      setGame((prev) => {
        if (!prev || prev.winner > -1) return prev;
        const c = prev.players[prev.turnIdx];
        const isHuman = prev.humanColors.includes(c);
        const nextSixes = rolled === 6 ? prev.consecutiveSixes + 1 : 0;

        if (nextSixes >= 3) {
          showBoardToast('Three sixes: turn lost');
          const tid = window.setTimeout(() => {
            setGame((g) =>
              g
                ? {
                    ...g,
                    roll: 0,
                    consecutiveSixes: 0,
                    movable: [],
                    turnIdx: (g.turnIdx + 1) % g.players.length,
                  }
                : null
            );
          }, 900);
          timersRef.current.push(tid);
          return {
            ...prev,
            rolling: false,
            roll: rolled,
            consecutiveSixes: nextSixes,
            movable: [],
            msg: 'Three sixes: turn lost',
          };
        }

        const movable = getMovableTokens(prev.positions, c, rolled);
        if (movable.length === 0) {
          showBoardToast('No move possible');
          const tid = window.setTimeout(() => {
            setGame((g) =>
              g
                ? {
                    ...g,
                    roll: 0,
                    consecutiveSixes: 0,
                    movable: [],
                    turnIdx: (g.turnIdx + 1) % g.players.length,
                  }
                : null
            );
          }, 900);
          timersRef.current.push(tid);
          return {
            ...prev,
            rolling: false,
            roll: rolled,
            consecutiveSixes: nextSixes,
            movable: [],
            msg: 'No move possible',
          };
        }

        const distinctPositions = new Set(movable.map((idx) => prev.positions[c][idx]));
        if (isHuman && movable.length > 1 && distinctPositions.size > 1) {
          return {
            ...prev,
            rolling: false,
            roll: rolled,
            consecutiveSixes: nextSixes,
            movable,
            msg: 'Tap a glowing token',
          };
        }

        const chosen = pickBotMove(prev.players, prev.positions, c, rolled, movable);
        const tid = window.setTimeout(() => executeMove(chosen), 210);
        timersRef.current.push(tid);

        return {
          ...prev,
          rolling: false,
          roll: rolled,
          consecutiveSixes: nextSixes,
          movable,
          msg: '',
        };
      });
    }, DICE_ROLL_DURATION_MS + 15);

    timersRef.current.push(settleId);
  }, [executeMove, showBoardToast]);

  // Auto-trigger bot roll when active player is a bot
  useEffect(() => {
    if (!game || game.winner > -1 || game.rolling || game.roll > 0 || isOfflineStepping || foundIntro)
      return;
    const activeColor = game.players[game.turnIdx];
    if (!game.humanColors.includes(activeColor)) {
      const tid = window.setTimeout(() => rollDice(), 480);
      timersRef.current.push(tid);
      return () => window.clearTimeout(tid);
    }
  }, [game, isOfflineStepping, foundIntro, rollDice]);

  // Offline 05:00 Match Countdown (highest Score wins at 00:00)
  useEffect(() => {
    if (!game || game.winner > -1 || foundIntro) return;
    const id = window.setInterval(() => {
      setOfflineTimeLeft((t) => {
        if (t <= 1) {
          setGame((prev) => {
            if (!prev || prev.winner > -1) return prev;
            let bestC = prev.players[0];
            let bestScore = -1;
            for (const c of prev.players) {
              const sc = computePlayerScore(prev.positions, c);
              if (sc > bestScore) {
                bestScore = sc;
                bestC = c;
              }
            }
            const curMatch = activeMatchRef.current;
            if (bestC === 0) {
              const prize = curMatch ? curMatch.prize : adminConfig.offlinePrize;
              const entry = curMatch ? curMatch.entry : 0;
              applyDelta(prize, 'Ludo time-out score jeet', {
                incrementWin: true,
                profitDelta: prize - entry,
              });
              showToast(
                prize > 0
                  ? `Time up! Highest score win +₹${prize}`
                  : 'Time up! Highest score win!'
              );
            } else if (curMatch && curMatch.entry > 0) {
              applyDelta(0, 'Ludo time-out loss', { profitDelta: -curMatch.entry });
            }
            return {
              ...prev,
              winner: bestC,
              winReason: 'Time is up.',
              rolling: false,
              movable: [],
              msg: 'Time is up.',
            };
          });
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [game?.winner, game?.mode, foundIntro, adminConfig.offlinePrize, applyDelta, showToast]);

  // Offline 100ms Continuous Turn Timer
  const currentOfflineTurnKey =
    game && game.winner < 0 && !game.rolling && !isOfflineStepping && !foundIntro
      ? `${game.mode}_${game.players[game.turnIdx]}_${game.turnIdx}_${game.roll}_${game.rollSeqByPlayer[game.players[game.turnIdx]] ?? 0}`
      : '';

  const offlineTurnProgress =
    currentOfflineTurnKey !== '' && offlineTurnTimer.key === currentOfflineTurnKey
      ? offlineTurnTimer.progress
      : 1;

  useEffect(() => {
    if (!currentOfflineTurnKey || !gameRef.current) {
      setOfflineTurnTimer({ key: '', progress: 1 });
      return;
    }
    const gNow = gameRef.current;
    const activeColor = gNow.players[gNow.turnIdx];
    const limitMs = gNow.humanColors.includes(activeColor) ? OFFLINE_TURN_LIMIT_MS : 4000;
    const t0 = Date.now();
    setOfflineTurnTimer({ key: currentOfflineTurnKey, progress: 1 });
    const id = window.setInterval(() => {
      const f = Math.max(0, 1 - (Date.now() - t0) / limitMs);
      setOfflineTurnTimer((prev) => {
        if (prev.key !== currentOfflineTurnKey) return prev;
        if (prev.progress <= 0 && f <= 0) return prev;
        return { key: currentOfflineTurnKey, progress: f };
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [currentOfflineTurnKey]);

  // Vibrate mobile when a human player receives the dice turn
  useEffect(() => {
    if (!currentOfflineTurnKey || !gameRef.current) return;
    const gNow = gameRef.current;
    const activeColor = gNow.players[gNow.turnIdx];
    if (
      gNow.roll === 0 &&
      gNow.humanColors.includes(activeColor) &&
      lastOfflineBuzzKeyRef.current !== currentOfflineTurnKey
    ) {
      lastOfflineBuzzKeyRef.current = currentOfflineTurnKey;
      if (vibrateOnRef.current) vibrateTurnCue([180, 70, 180]);
    }
  }, [currentOfflineTurnKey]);

  useEffect(() => {
    if (!game || game.winner > -1 || !currentOfflineTurnKey) return;
    if (offlineTurnTimer.key !== currentOfflineTurnKey || offlineTurnTimer.progress > 0) return;
    const activeColor = game.players[game.turnIdx];
    if (!game.humanColors.includes(activeColor)) return;
    if (offlineTimeoutKeyRef.current === currentOfflineTurnKey) return;
    offlineTimeoutKeyRef.current = currentOfflineTurnKey;

    const nextLives = Math.max(0, (offlineLivesRef.current[activeColor] ?? 3) - 1);
    setOfflineLives((prev) => ({ ...prev, [activeColor]: nextLives }));
    showBoardToast('Time up! Heart lost');

    if (nextLives <= 0) {
      const fallbackWinner = game.players.find((p) => p !== activeColor) ?? 0;
      const curMatch = activeMatchRef.current;
      if (fallbackWinner === 0) {
        const prize = curMatch ? curMatch.prize : adminConfig.offlinePrize;
        const entry = curMatch ? curMatch.entry : 0;
        applyDelta(prize, 'Ludo opponent timeout jeet', {
          incrementWin: true,
          profitDelta: prize - entry,
        });
      } else if (curMatch && curMatch.entry > 0) {
        applyDelta(0, 'Ludo hearts timeout loss', { profitDelta: -curMatch.entry });
      }
      setGame((g) =>
        g && g.winner < 0
          ? {
              ...g,
              winner: fallbackWinner,
              winReason: 'You ran out of hearts.',
              movable: [],
              roll: 0,
              msg: 'You ran out of hearts.',
            }
          : g
      );
      return;
    }

    if (game.roll > 0 && game.movable.length > 0) {
      executeMove(pickBotMove(game.players, game.positions, activeColor, game.roll, game.movable));
    } else {
      setGame((g) => {
        if (!g || g.winner > -1) return g;
        const nextIdx = (g.turnIdx + 1) % g.players.length;
        return {
          ...g,
          roll: 0,
          consecutiveSixes: 0,
          movable: [],
          turnIdx: nextIdx,
          note: 'Time up! ',
        };
      });
    }
  }, [offlineTurnTimer, currentOfflineTurnKey, game, executeMove, adminConfig.offlinePrize, applyDelta, showBoardToast]);

  const offlineActiveColor = game ? game.players[game.turnIdx] : -1;

  const getOfflinePlayerLabel = (c: number): string => {
    if (!game) return COLOR_NAMES[c];
    if (game.mode === '1bot') {
      return c === 0 ? playerName : matchedOpponent?.name || 'Sonu';
    }
    if (game.mode === '3bot') {
      if (c === 0) return playerName;
      if (c === 2 && matchedOpponent?.name) return matchedOpponent.name.replace(' +2', '');
      return `Bot ${game.players.indexOf(c)}`;
    }
    return `P${game.players.indexOf(c) + 1}`;
  };

  const renderOfflineArenaDock = (colorIdx: number, side: 'left' | 'right') => {
    if (!game || !game.players.includes(colorIdx)) {
      return <div aria-hidden="true" />;
    }
    const isTurn = game.winner < 0 && offlineActiveColor === colorIdx;
    const isHuman = game.humanColors.includes(colorIdx);
    const canTouchRoll =
      !foundIntro && isTurn && isHuman && !game.roll && !game.rolling && !isOfflineStepping;

    const dockAvatarVariant =
      colorIdx === 0
        ? 0
        : colorIdx === 2 && matchedOpponent
          ? matchedOpponent.avatarVariant
          : colorIdx + 2;

    return (
      <RefPlayerDock
        name={getOfflinePlayerLabel(colorIdx)}
        avatarUrl={null}
        avatarVariant={dockAvatarVariant}
        side={side}
        diceValue={game.diceByPlayer[colorIdx] ?? 1}
        rollSeq={game.rollSeqByPlayer[colorIdx] ?? 0}
        isTurn={isTurn}
        isRolling={isTurn && game.rolling}
        canTouchRoll={canTouchRoll}
        turnProgress={isTurn ? offlineTurnProgress : 1}
        lives={offlineLives[colorIdx] ?? 3}
        onRoll={rollDice}
      />
    );
  };

  const offlineScoresByColor: Record<number, number> = game
    ? {
        0: computePlayerScore(game.positions, 0),
        1: computePlayerScore(game.positions, 1),
        2: computePlayerScore(game.positions, 2),
        3: computePlayerScore(game.positions, 3),
      }
    : { 0: 0, 1: 0, 2: 0, 3: 0 };

  const formatMatchClock = (secs: number) =>
    `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  const notifyOnlineUnavailable = () => {
    showToast('Online multiplayer ke liye Firebase setup chahiye — Computer ya Pass N Play khelo!');
  };

  const displayPrizeLabel = activeMatch
    ? activeMatch.prize === 0
      ? 'FREE'
      : `₹${activeMatch.prize}`
    : game && (game.mode === '1bot' || game.mode === '3bot')
      ? `₹${adminConfig.offlinePrize}`
      : 'FREE';

  return (
    <div className={game ? 'sxp-ref-app min-h-screen relative' : 'w-full min-h-screen relative'}>
      {!game ? (
        lobbyView === 'nexus' ? (
          <NexusLudoLobby
            balance={balance}
            stats={ludoStats}
            playerName={playerName}
            soundOn={soundOn}
            vibrateOn={vibrateOn}
            onBack={onBack}
            onOpenWallet={onOpenWallet}
            onOpenRoyalHub={() => setLobbyView('hub')}
            onToggleSound={toggleSound}
            onToggleVibrate={toggleVibrate}
            onSelectMatch={(cfg) => {
              if (cfg.entry > 0 && gameEngine.user.balance < cfg.entry) {
                showToast(`Balance kam hai! Entry ₹${cfg.entry} chahiye.`);
                return;
              }
              unlockDiceAudio();
              setSearchingMatch(cfg);
            }}
            onStartPassNPlay={(mode) => startNewGame(mode, null)}
            onRewardMatch={(amount, opts) => {
              applyDelta(amount, 'Hand Cricket match', opts);
            }}
            onToast={showToast}
          />
        ) : (
          <LudoHubScreen
            balance={balance}
            wonCount={ludoStats.wonCount}
            profit={ludoStats.profit}
            playerName={playerName}
            playerEmail={null}
            playerPhotoUrl={null}
            isVerifiedOnlineUser={false}
            isAdmin={false}
            offlinePrize={adminConfig.offlinePrize}
            authReady={true}
            signingIn={false}
            soundOn={soundOn}
            vibrateOn={vibrateOn}
            onlineLoading={false}
            onlineError=""
            openPublicRooms={[]}
            joinCodeInput={joinCodeInput}
            initialRoomCode={normalizedInitialCode}
            diceDuelSlot={
              <LudoDiceDuelCard
                balance={balance}
                onAdjustBalance={(delta, opts) => applyDelta(delta, 'Ludo Dice Duel', opts)}
                onToast={showToast}
              />
            }
            onBack={() => setLobbyView('nexus')}
            onToggleSound={toggleSound}
            onToggleVibrate={toggleVibrate}
            onSignIn={notifyOnlineUnavailable}
            onSetJoinCodeInput={setJoinCodeInput}
            onClearOnlineError={() => {}}
            onOpenOnlineLobby={() => setLobbyView('nexus')}
            onCreateOnlineRoom={notifyOnlineUnavailable}
            onJoinOnlineRoom={notifyOnlineUnavailable}
            onStartOffline={(mode) => startNewGame(mode, null)}
            onRewardCoins={(amount, reason) => {
              applyDelta(amount, reason, { profitDelta: amount });
            }}
            onToast={showToast}
          />
        )
      ) : (
        <div className="sxp-ref-scr">
          <div className="sxp-ref-top">
            <button
              type="button"
              className="sxp-ref-gear"
              aria-label="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              ⚙
            </button>
            <span className="sxp-ref-sig" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>

            <div className="sxp-ref-prize">
              🏆 PRIZE POOL 🏆
              <b>{displayPrizeLabel}</b>
            </div>
          </div>

          <div className="sxp-ref-tm">{formatMatchClock(offlineTimeLeft)}</div>

          {/* TOP PLAYER ROW */}
          <div className="sxp-ref-mid">
            {game.players.includes(1) ? (
              renderOfflineArenaDock(1, 'left')
            ) : (
              <span className="sxp-ref-view">Viewers: 0</span>
            )}
            {renderOfflineArenaDock(2, 'right')}
          </div>

          {/* 15x15 REFERENCE CSS GRID BOARD */}
          <RefLudoBoard
            players={game.players}
            positions={game.positions}
            scoresByColor={offlineScoresByColor}
            activeColor={offlineActiveColor}
            firstMoverColor={game.players[game.firstTurnIdx] ?? game.players[0]}
            winner={game.winner}
            isLocalTurn={game.winner < 0 && game.humanColors.includes(offlineActiveColor) && !isOfflineStepping}
            movable={game.movable}
            hoppingPawn={hoppingPawn}
            onTokenClick={executeMove}
          />

          {/* BOTTOM PLAYER ROW */}
          <div className="sxp-ref-bot">
            {renderOfflineArenaDock(0, 'left')}
            {game.players.includes(3) ? (
              renderOfflineArenaDock(3, 'right')
            ) : (
              <div className="text-[#a9bcff] text-[11px] font-bold max-w-[46%] text-right leading-snug">
                {game.winner > -1
                  ? game.winner === 0
                    ? displayPrizeLabel === 'FREE'
                      ? 'You win!'
                      : `You win! (+${displayPrizeLabel})`
                    : `${getOfflinePlayerLabel(game.winner)} won`
                  : game.movable.length > 0 && game.humanColors.includes(offlineActiveColor)
                    ? 'Tap a glowing token'
                    : game.humanColors.includes(offlineActiveColor)
                      ? 'Tap the dice to roll'
                      : 'Opponent is playing…'}
              </div>
            )}
          </div>

          {/* CENTER FLOATING BOARD TOAST */}
          <div className={`sxp-ref-toast ${boardToast ? 's' : ''}`}>{boardToast}</div>

          {/* OPPONENT FOUND 3-2-1 SPLASH */}
          {foundIntro && (
            <RefLobbySplash
              leftName={foundIntro.leftName}
              rightName={foundIntro.rightName}
              firstMover={foundIntro.firstMover}
              countdownSec={lobbyCountdown}
              leftAvatarUrl={null}
            />
          )}

          {/* SETTINGS MODAL */}
          {settingsOpen && (
            <RefSettingsModal
              soundOn={soundOn}
              onToggleSound={toggleSound}
              onLeave={() => {
                setSettingsOpen(false);
                clearAllTimers();
                activeMatchRef.current = null;
                setActiveMatch(null);
                setGame(null);
              }}
              onClose={() => setSettingsOpen(false)}
            />
          )}

          {/* RESULT MODAL */}
          {game.winner > -1 && (
            <RefResultModal
              title={game.winner === 0 ? 'You win! 🏆' : 'You lose'}
              subtitle={`${game.winReason || 'Match finished.'}\nScore ${game.players
                .map((c) => offlineScoresByColor[c] ?? 0)
                .join(' : ')}${
                game.winner === 0 && (activeMatch ? activeMatch.prize > 0 : game.mode === '1bot' || game.mode === '3bot')
                  ? `\nPrize: ${displayPrizeLabel}`
                  : ''
              }`}
              actionLabel={activeMatch && activeMatch.entry > 0 ? 'Back to Matches' : 'Play again'}
              onAction={() => {
                if (activeMatch && activeMatch.entry > 0) {
                  clearAllTimers();
                  activeMatchRef.current = null;
                  setActiveMatch(null);
                  setGame(null);
                  setLobbyView('nexus');
                  return;
                }
                startNewGame(game.mode, activeMatch);
              }}
            />
          )}
        </div>
      )}

      {/* MATCHMAKING SEARCH SCREEN (Royal Emerald-Gold Window) */}
      {searchingMatch && (
        <LudoMatchSearchOverlay
          maxPlayers={searchingMatch.maxPlayers}
          soundOn={soundOn}
          modeLabel={searchingMatch.modeLabel}
          entryAmount={searchingMatch.entry}
          prizeAmount={searchingMatch.prize}
          onToggleSound={toggleSound}
          onCancel={() => setSearchingMatch(null)}
          onMatched={(oppName, oppAvatar) => {
            const cfg = searchingMatch;
            setSearchingMatch(null);
            const mode: LudoMode = cfg.maxPlayers === 4 ? '3bot' : '1bot';
            startNewGame(mode, cfg, {
              opponentName: oppName,
              opponentAvatarVariant: oppAvatar,
              skipFoundSplash: true,
            });
          }}
        />
      )}

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[140] max-w-[380px] w-[90%] pointer-events-none">
          <div className="rounded-full bg-[#0a143d]/95 border border-[#facc15]/80 px-4 py-2 text-center text-xs font-black text-[#fef08a] shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
            {toastMsg}
          </div>
        </div>
      )}
    </div>
  );
}

export function LudoDiceDuelCard({
  balance,
  onAdjustBalance,
  onToast,
}: {
  balance?: number;
  onAdjustBalance?: (delta: number, opts?: { incrementWin?: boolean; profitDelta?: number }) => void;
  onToast?: (msg: string) => void;
}) {
  const curBalance = typeof balance === 'number' ? balance : gameEngine.user.balance;
  const [busy, setBusy] = useState(false);
  const [userDie, setUserDie] = useState(1);
  const [botDie, setBotDie] = useState(6);
  const [duelSeq, setDuelSeq] = useState(0);
  const [winnerSide, setWinnerSide] = useState<'user' | 'bot' | 'draw' | null>(null);
  const [resultText, setResultText] = useState('Entry chuno aur khelo');
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  const adjust = (delta: number, opts?: { incrementWin?: boolean; profitDelta?: number }) => {
    if (onAdjustBalance) {
      onAdjustBalance(delta, opts);
    } else {
      gameEngine.adjustUserBalance(delta);
    }
  };

  const playDuel = (fee: number) => {
    if (busy) return;
    if (curBalance < fee) {
      onToast?.('Balance kam hai, pehle deposit karein');
      return;
    }
    setBusy(true);
    setWinnerSide(null);
    setResultText('Dice roll ho raha hai...');
    adjust(-fee);

    const u = 1 + Math.floor(Math.random() * 6);
    const b = 1 + Math.floor(Math.random() * 6);
    const soundEnabled = readSoundEnabled();
    playDiceRollSound(soundEnabled);
    setUserDie(u);
    setBotDie(b);
    setDuelSeq((s) => s + 1);

    timerRef.current = window.setTimeout(() => {
      playDiceLandSound(Math.max(u, b), soundEnabled);
      if (u > b) {
        setWinnerSide('user');
        adjust(fee * 1.8, { incrementWin: true, profitDelta: fee * 0.8 });
        setResultText(`Aap ${u} vs Bot ${b}: Aap jeet gaye! +${formatINR(fee * 0.8)}`);
      } else if (u === b) {
        setWinnerSide('draw');
        adjust(fee);
        setResultText(`Aap ${u} vs Bot ${b}: Barabar! Entry wapas`);
      } else {
        setWinnerSide('bot');
        adjust(0, { profitDelta: -fee });
        setResultText(`Aap ${u} vs Bot ${b}: Bot jeet gaya, agli baar!`);
      }
      setBusy(false);
    }, DICE_ROLL_DURATION_MS + 15);
  };

  return (
    <div className="sxp-card space-y-3">
      <div>
        <h3 className="text-base font-bold text-white">Ludo Dice Duel</h3>
        <p className="text-xs text-[#c2bdf0] mt-1">
          Dice roll karo. Bot se bada number aaya to 1.8x milega, barabar aaye to entry wapas.
        </p>
      </div>

      <div className="flex items-center justify-center gap-7 py-1.5">
        <RealisticDice
          value={userDie}
          rollSeq={duelSeq}
          rolling={busy}
          size="md"
          activeGreen={winnerSide === 'user'}
          label="Aap"
        />
        <span className="text-xs font-extrabold italic text-[#ffc61a]">VS</span>
        <RealisticDice
          value={botDie}
          rollSeq={duelSeq}
          rolling={busy}
          size="md"
          activeGreen={winnerSide === 'bot'}
          label="Bot"
        />
      </div>

      <div className="text-center text-xs font-semibold text-[#ffd23f] min-h-[18px]">
        {resultText}
      </div>

      <div className="flex flex-wrap justify-center gap-2 pt-0.5">
        {[10, 20, 50, 100].map((fee) => (
          <button
            key={fee}
            type="button"
            disabled={busy}
            onClick={() => playDuel(fee)}
            className="px-3.5 py-1.5 rounded-full border border-[#8f6bff] bg-[#1a1050] hover:border-[#22c55e] text-xs font-bold font-mono text-white disabled:opacity-50 transition-colors"
          >
            ₹{fee}
          </button>
        ))}
      </div>
    </div>
  );
}
