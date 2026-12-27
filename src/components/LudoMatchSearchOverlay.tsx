import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Sparkles, Trophy, Users, Volume2, VolumeX, X } from 'lucide-react';

export interface SearchPortraitPreset {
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

const OPPONENT_POOL: Array<{ name: string; variant: number }> = [
  { name: 'Sonu', variant: 3 },
  { name: 'Rahul', variant: 4 },
  { name: 'Priya', variant: 1 },
  { name: 'Vikram', variant: 2 },
  { name: 'Aman', variant: 6 },
  { name: 'Neha', variant: 5 },
  { name: 'Rohit', variant: 7 },
  { name: 'Karan', variant: 0 },
];

export const SEARCH_AVATAR_PRESETS: SearchPortraitPreset[] = [
  { bgFrom: '#38bdf8', bgTo: '#1d4ed8', skin: '#f3c19d', hair: '#1e1b24', shirt: '#f59e0b', beard: true },
  { bgFrom: '#a855f7', bgTo: '#4c1d95', skin: '#e6a87c', hair: '#2a1a12', shirt: '#ec4899', longHair: true },
  { bgFrom: '#22c55e', bgTo: '#14532d', skin: '#d89b72', hair: '#171717', shirt: '#38bdf8', glasses: true, beard: true },
  { bgFrom: '#f97316', bgTo: '#9a3412', skin: '#f5cba7', hair: '#451a03', shirt: '#22c55e', cap: '#ef4444' },
  { bgFrom: '#ec4899', bgTo: '#831843', skin: '#c6865c', hair: '#18181b', shirt: '#facc15', beard: true },
  { bgFrom: '#06b6d4', bgTo: '#164e63', skin: '#f1c29b', hair: '#3b1f0e', shirt: '#a855f7', glasses: true, longHair: true },
  { bgFrom: '#eab308', bgTo: '#854d0e', skin: '#d59568', hair: '#1f2937', shirt: '#2563eb', cap: '#111827' },
  { bgFrom: '#6366f1', bgTo: '#312e81', skin: '#e8b48e', hair: '#27170d', shirt: '#10b981', glasses: true },
];

function MiniPortrait({ variant, size = 84, idPrefix }: { variant: number; size?: number; idPrefix: string }) {
  const safeIdx = ((variant % SEARCH_AVATAR_PRESETS.length) + SEARCH_AVATAR_PRESETS.length) % SEARCH_AVATAR_PRESETS.length;
  const p = SEARCH_AVATAR_PRESETS[safeIdx];
  const gradId = `${idPrefix}-${safeIdx}`;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="block shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="35%" cy="25%" r="75%">
          <stop offset="0%" stopColor={p.bgFrom} />
          <stop offset="100%" stopColor={p.bgTo} />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${gradId})`} />
      <path d="M10 64 C11 50, 21 44, 32 44 C43 44, 53 50, 54 64 Z" fill={p.shirt} />
      <path d="M26 44 L32 51 L38 44 Z" fill="#ffffff" fillOpacity="0.3" />
      <rect x="27" y="38" width="10" height="9" rx="4" fill={p.skin} />
      {p.longHair && (
        <path
          d="M17 28 C17 15, 24 11, 32 11 C40 11, 47 15, 47 28 L49 45 C44 43, 41 42, 40 38 L24 38 C23 42, 20 43, 15 45 Z"
          fill={p.hair}
        />
      )}
      <circle cx="19.5" cy="29" r="3.4" fill={p.skin} />
      <circle cx="44.5" cy="29" r="3.4" fill={p.skin} />
      <ellipse cx="32" cy="28.5" rx="12.5" ry="13.5" fill={p.skin} />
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
      <circle cx="27" cy="28" r="1.7" fill="#111827" />
      <circle cx="37" cy="28" r="1.7" fill="#111827" />
      <circle cx="27.5" cy="27.4" r="0.55" fill="#ffffff" />
      <circle cx="37.5" cy="27.4" r="0.55" fill="#ffffff" />
      {p.glasses && (
        <g stroke="#1f2937" strokeWidth="1.5" fill="#ffffff" fillOpacity="0.18">
          <rect x="22.5" y="25" width="8.5" height="6" rx="2" />
          <rect x="33" y="25" width="8.5" height="6" rx="2" />
          <line x1="31" y1="28" x2="33" y2="28" />
        </g>
      )}
      {p.beard && (
        <path
          d="M21 31 C21.5 39, 26 42.5, 32 42.5 C38 42.5, 42.5 39, 43 31 C40.5 35, 37 36.5, 32 36.5 C27 36.5, 23.5 35, 21 31 Z"
          fill={p.hair}
          fillOpacity="0.88"
        />
      )}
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

// Persistent shared Web Audio context so search ticks & fanfare never drop or get blocked
let sharedSearchAudioCtx: AudioContext | null = null;

function getSearchAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!sharedSearchAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedSearchAudioCtx = new AudioCtx();
    }
    if (sharedSearchAudioCtx.state === 'suspended') {
      sharedSearchAudioCtx.resume().catch(() => {});
    }
    return sharedSearchAudioCtx;
  } catch {
    return null;
  }
}

function playRadarOpenSound() {
  const ctx = getSearchAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } catch {
    // ignore audio errors
  }
}

function playCountdownChime(stepLeft: number) {
  const ctx = getSearchAudioContext();
  if (!ctx) return;
  const freqMap: Record<number, number> = {
    4: 523.25, // C5
    3: 587.33, // D5
    2: 659.25, // E5
    1: 783.99, // G5
  };
  const freq = freqMap[stepLeft] ?? 523.25;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.025, now);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.24);
    overtone.stop(now + 0.18);
  } catch {
    // ignore
  }
}

function playReelSoftTick() {
  const ctx = getSearchAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  } catch {
    // ignore
  }
}

function playSonarPing() {
  const ctx = getSearchAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } catch {
    // ignore
  }
}

function playMatchFoundFanfare() {
  const ctx = getSearchAudioContext();
  if (!ctx) return;
  const notes = [
    { f: 523.25, t: 0, d: 0.22 },   // C5
    { f: 659.25, t: 0.08, d: 0.24 }, // E5
    { f: 783.99, t: 0.16, d: 0.28 }, // G5
    { f: 1046.5, t: 0.25, d: 0.48 }, // C6
  ];
  try {
    const now = ctx.currentTime;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.11, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.04);
    }
  } catch {
    // ignore
  }
}

export interface LudoMatchSearchOverlayProps {
  maxPlayers: 2 | 4;
  soundOn: boolean;
  modeLabel?: string;
  entryAmount?: number;
  prizeAmount?: number;
  onToggleSound?: () => void;
  onMatched: (opponentName: string, opponentAvatarVariant: number) => void;
  onCancel: () => void;
}

export function LudoMatchSearchOverlay({
  maxPlayers,
  soundOn,
  modeLabel = 'Quick · 5 min',
  entryAmount = 0,
  prizeAmount = 0,
  onToggleSound,
  onMatched,
  onCancel,
}: LudoMatchSearchOverlayProps) {
  const [phase, setPhase] = useState<'prep' | 'searching' | 'found'>('prep');
  const [secLeft, setSecLeft] = useState<number>(4);

  const chosenOpponent = useMemo(
    () => OPPONENT_POOL[Math.floor(Math.random() * OPPONENT_POOL.length)],
    []
  );
  const matchLockAtSec = useMemo(() => (Math.random() > 0.5 ? 13 : 12), []);
  const onlineCount = useMemo(() => 118 + Math.floor(Math.random() * 64), []);

  // Reel shows duplicated portraits so -50% CSS translate loops seamlessly
  const reelItems = useMemo(() => [...OPPONENT_POOL, ...OPPONENT_POOL], []);

  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const onMatchedRef = useRef(onMatched);
  onMatchedRef.current = onMatched;

  // Opening radar whoosh
  useEffect(() => {
    if (soundRef.current) {
      playRadarOpenSound();
    }
  }, []);

  // Fast rhythmic slot-reel soft ticks during searching phase
  useEffect(() => {
    if (phase !== 'searching') return;
    const id = window.setInterval(() => {
      if (soundRef.current) playReelSoftTick();
    }, 135);
    return () => window.clearInterval(id);
  }, [phase]);

  // Phase 1: 4s -> 3s -> 2s -> 1s ("MATCH SEARCH OPENS IN")
  // Phase 2: 15s -> 14s -> 13s -> lock match ("AUTO-CANCEL IF NO OPPONENT FOUND")
  // Phase 3: "MATCH FOUND!" (~820ms) -> directly start Ludo game
  useEffect(() => {
    let timerId: number | null = null;

    if (phase === 'prep') {
      if (soundRef.current) playCountdownChime(secLeft);
      timerId = window.setTimeout(() => {
        if (secLeft <= 1) {
          setPhase('searching');
          setSecLeft(15);
        } else {
          setSecLeft((s) => s - 1);
        }
      }, 900);
    } else if (phase === 'searching') {
      if (secLeft <= matchLockAtSec) {
        if (soundRef.current) playMatchFoundFanfare();
        setPhase('found');
      } else {
        if (soundRef.current) playSonarPing();
        timerId = window.setTimeout(() => {
          setSecLeft((s) => Math.max(0, s - 1));
        }, 920);
      }
    } else if (phase === 'found') {
      timerId = window.setTimeout(() => {
        onMatchedRef.current(
          maxPlayers === 4 ? `${chosenOpponent.name} +2` : chosenOpponent.name,
          chosenOpponent.variant
        );
      }, 820);
    }

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [phase, secLeft, maxPlayers, chosenOpponent, matchLockAtSec]);

  const isFound = phase === 'found';
  const entryLabel = entryAmount === 0 ? 'FREE' : `₹${entryAmount}`;
  const prizeLabel = prizeAmount === 0 ? 'FREE' : `₹${prizeAmount}`;
  const prepProgress = phase === 'prep' ? ((5 - secLeft) / 4) * 100 : 100;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-[#031211]/95 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Searching for players"
    >
      <div className="sxp-search-bg relative w-full max-w-[430px] h-full min-h-screen flex flex-col items-center justify-between px-4 py-5 overflow-hidden">
        {/* TOP BAR: LIVE MODE BADGE & SOUND TOGGLE */}
        <div className="w-full flex items-center justify-between gap-2 pt-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#072a27]/85 border border-amber-300/30 px-3.5 py-1.5 backdrop-blur-md shadow-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-extrabold tracking-[0.06em] text-amber-100 uppercase">
              {modeLabel}
            </span>
          </div>

          {onToggleSound ? (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundOn ? 'Mute search sound' : 'Unmute search sound'}
              className="w-9 h-9 rounded-full bg-[#072a27]/85 border border-amber-300/30 grid place-items-center text-amber-200 hover:bg-[#0d423d] active:scale-95 transition shadow-md"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-70" />}
            </button>
          ) : (
            <div className="w-9 h-9" />
          )}
        </div>

        {/* CENTER SCULPTED EMERALD-GOLD MATCHMAKING WINDOW */}
        <div className="sxp-search-window w-full rounded-[28px] px-5 pt-5 pb-6 flex flex-col items-center">
          {/* STAKES STRIP */}
          <div className="w-full grid grid-cols-2 gap-2.5 mb-7">
            <div className="sxp-search-stake-pill rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[10px] font-bold tracking-[0.08em] text-teal-200/80 uppercase">
                ENTRY
              </span>
              <span className="text-[15px] font-black text-white tabular-nums">
                {entryLabel}
              </span>
            </div>
            <div className="sxp-search-stake-pill rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.08em] text-amber-200/90 uppercase">
                <Trophy className="w-3 h-3 text-amber-300" />
                PRIZE
              </span>
              <span className="text-[15px] font-black text-amber-300 tabular-nums">
                {prizeLabel}
              </span>
            </div>
          </div>

          {/* AVATAR MATCHUP ROW */}
          <div className="w-full flex items-center justify-between gap-2 max-w-[332px]">
            {/* LEFT: YOU */}
            <div className="flex flex-col items-center shrink-0">
              <div className="relative">
                <div className="sxp-search-ring-gold w-[90px] h-[90px] rounded-full border-[3px] border-[#facc15] overflow-hidden bg-[#0a3632] grid place-items-center">
                  <MiniPortrait variant={0} size={84} idPrefix="sxp-srch-me" />
                </div>
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-[#062422] border border-amber-300/45 rounded-full px-4 py-0.5 shadow-[0_6px_14px_rgba(0,0,0,0.5)] whitespace-nowrap">
                  <span className="text-[10.5px] font-black tracking-[0.08em] text-amber-200 uppercase">
                    YOU
                  </span>
                </div>
              </div>
            </div>

            {/* CENTER: VS CREST */}
            <div className="flex flex-col items-center justify-center shrink-0 -mt-1">
              <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#0f4942] to-[#062321] border border-amber-300/45 shadow-[0_6px_18px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] grid place-items-center">
                <span className="sxp-search-vs text-[22px] font-black italic leading-none tracking-tight select-none pr-0.5">
                  VS
                </span>
              </div>
            </div>

            {/* RIGHT: RADAR + SEARCHING REEL -> MATCHED OPPONENT */}
            <div className="flex flex-col items-center shrink-0">
              <div className="relative">
                {!isFound && (
                  <>
                    <span className="sxp-search-radar" aria-hidden="true" />
                    <span className="sxp-search-radar delay" aria-hidden="true" />
                  </>
                )}

                <div
                  className={`relative z-10 w-[90px] h-[90px] rounded-full border-[3px] overflow-hidden bg-[#06201f] transition-colors duration-300 ${
                    isFound
                      ? 'border-emerald-300 shadow-[0_0_28px_rgba(52,211,153,0.68)]'
                      : 'border-teal-200/85 shadow-[0_0_22px_rgba(45,212,191,0.4)]'
                  }`}
                >
                  {isFound ? (
                    <div className="sxp-search-found-pop w-full h-full grid place-items-center">
                      <MiniPortrait
                        variant={chosenOpponent.variant}
                        size={84}
                        idPrefix="sxp-srch-found"
                      />
                    </div>
                  ) : (
                    <div className="sxp-search-reel w-full">
                      {reelItems.map((opp, idx) => (
                        <div
                          key={`${opp.name}_${idx}`}
                          className="w-[84px] h-[84px] shrink-0 grid place-items-center mx-auto"
                        >
                          <MiniPortrait
                            variant={opp.variant}
                            size={84}
                            idPrefix={`sxp-srch-r-${idx}`}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`absolute z-20 -bottom-3 left-1/2 -translate-x-1/2 border rounded-full px-3 py-0.5 shadow-[0_6px_14px_rgba(0,0,0,0.5)] whitespace-nowrap transition-colors duration-300 ${
                    isFound
                      ? 'bg-[#065f46] border-emerald-300/75'
                      : 'bg-[#08302d] border-teal-300/35'
                  }`}
                >
                  <span className="text-[10.5px] font-black tracking-[0.05em] text-white uppercase">
                    {isFound
                      ? maxPlayers === 4
                        ? `${chosenOpponent.name} +2`
                        : chosenOpponent.name
                      : 'SEARCHING...'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* STATUS HEADLINE */}
          <div className="mt-11 text-center min-h-[60px] flex flex-col items-center justify-center">
            {isFound ? (
              <div className="sxp-search-found-pop flex flex-col items-center">
                <div className="inline-flex items-center gap-1.5 text-[24px] font-black italic tracking-[0.05em] text-amber-300 uppercase leading-tight drop-shadow-[0_4px_16px_rgba(250,204,21,0.5)]">
                  <Sparkles className="w-5 h-5 text-amber-200" />
                  MATCH FOUND!
                </div>
                <div className="mt-1 text-[11px] font-bold tracking-[0.09em] text-emerald-200 uppercase">
                  STARTING {maxPlayers === 4 ? '4P ARENA' : '1V1 GAME'}...
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-[20px] font-black italic tracking-[0.06em] leading-[1.28] text-amber-50 uppercase">
                  SEARCHING FOR
                  <br />
                  PLAYERS
                  <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
                    <span className="sxp-search-dot" />
                    <span className="sxp-search-dot" />
                    <span className="sxp-search-dot" />
                  </span>
                </h2>
              </>
            )}
          </div>

          {/* COUNTDOWN CAPSULE WINDOW */}
          {!isFound && (
            <div className="mt-5 w-full flex flex-col items-center">
              <div className="sxp-search-timer-card w-[164px] rounded-[24px] px-5 pt-3 pb-3 flex flex-col items-center overflow-hidden">
                <span
                  className={`text-[32px] font-black leading-none tabular-nums transition-colors duration-200 ${
                    phase === 'prep' ? 'text-amber-300' : 'text-rose-300'
                  }`}
                >
                  {secLeft}s
                </span>

                {/* Smooth Progress Bar */}
                <div className="w-full h-1.5 mt-2.5 rounded-full bg-black/35 overflow-hidden relative">
                  {phase === 'prep' ? (
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-300 to-amber-300 transition-[width] duration-700 ease-linear"
                      style={{ width: `${Math.min(100, Math.max(12, prepProgress))}%` }}
                    />
                  ) : (
                    <div className="sxp-search-sweep h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-rose-300 to-amber-300" />
                  )}
                </div>
              </div>

              <p className="mt-3 text-[10.5px] font-extrabold tracking-[0.09em] text-teal-100/75 uppercase text-center">
                {phase === 'prep'
                  ? 'MATCH SEARCH OPENS IN'
                  : 'AUTO-CANCEL IF NO OPPONENT FOUND'}
              </p>
            </div>
          )}

          {/* TRUST / LIVE PLAYERS FOOTER INSIDE WINDOW */}
          <div className="mt-6 pt-3.5 w-full border-t border-amber-200/15 flex items-center justify-between text-[10.5px] font-bold text-teal-100/75">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-300" />
              {onlineCount} online now
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              Fair Match
            </span>
          </div>
        </div>

        {/* BOTTOM CANCEL BUTTON */}
        <div className="w-full flex justify-center pb-2 min-h-[44px]">
          {!isFound && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/25 bg-[#072a27]/80 hover:bg-[#0d3f3a] active:scale-95 px-6 py-2.5 text-[11px] font-extrabold tracking-[0.08em] text-amber-100 uppercase transition backdrop-blur-md shadow-lg"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Search
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
