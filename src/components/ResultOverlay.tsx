import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ColorResult } from '../types/game';

interface ResultOverlayProps {
  resultNotice: {
    periodId: string;
    number: number;
    color: ColorResult;
    size: 'BIG' | 'SMALL';
    wonAmount: number;
    betAmount: number;
  } | null;
  onDismiss: () => void;
}

// Winged Golden Rocket Emblem matching Rayan-code2/Tplus
const WingedRocketEmblem = () => (
  <div className="relative flex items-center justify-center w-full -mb-6 z-20 tp-emblem-in pointer-events-none">
    <svg viewBox="0 0 260 130" className="w-60 h-28 drop-shadow-[0_10px_18px_rgba(0,0,0,0.42)]">
      <defs>
        <linearGradient id="tpRibbonFront" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffa033" />
          <stop offset="60%" stopColor="#ff7711" />
          <stop offset="100%" stopColor="#e65100" />
        </linearGradient>
        <linearGradient id="tpRibbonBack" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <linearGradient id="tpGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="40%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <radialGradient id="tpGoldCenter" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#fed7aa" />
          <stop offset="40%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </radialGradient>
      </defs>

      <g fill="#ffffff">
        <path d="M 98 56 C 75 42 46 45 36 52 C 32 55 52 66 76 68 Z" />
        <path d="M 92 46 C 68 28 40 32 30 40 C 26 44 48 56 74 60 Z" />
        <path d="M 88 38 C 66 18 42 22 34 30 C 30 35 55 48 78 52 Z" />
        <path d="M 162 56 C 185 42 214 45 224 52 C 228 55 208 66 184 68 Z" />
        <path d="M 168 46 C 192 28 220 32 230 40 C 234 44 212 56 186 60 Z" />
        <path d="M 172 38 C 194 18 218 22 226 30 C 230 35 205 48 182 52 Z" />
      </g>

      <path d="M 38 68 L 52 88 L 65 72 Z" fill="url(#tpRibbonBack)" />
      <path d="M 222 68 L 208 88 L 195 72 Z" fill="url(#tpRibbonBack)" />
      <path d="M 22 64 C 20 54 38 46 62 48 C 76 49 88 56 94 66 C 82 72 65 76 48 76 C 30 76 22 70 22 64 Z" fill="url(#tpRibbonFront)" stroke="#c2410c" strokeWidth="1" />
      <path d="M 238 64 C 240 54 222 46 198 48 C 184 49 172 56 166 66 C 178 72 195 76 212 76 C 230 76 238 70 238 64 Z" fill="url(#tpRibbonFront)" stroke="#c2410c" strokeWidth="1" />
      <path d="M 44 80 Q 130 108 216 80 L 222 68 Q 130 92 38 68 Z" fill="url(#tpRibbonFront)" stroke="#ea580c" strokeWidth="1.5" />

      <circle cx="130" cy="52" r="36" fill="url(#tpGoldRim)" stroke="#fef08a" strokeWidth="2.5" />
      <circle cx="130" cy="52" r="30" fill="url(#tpGoldCenter)" stroke="#ffffff" strokeWidth="2" />
      <g transform="translate(116, 36) scale(1.05)" fill="#ffffff">
        <path d="M 13 0 C 18 4 23 10 23 19 L 23 25 L 19 27 L 19 29 L 7 29 L 7 27 L 3 25 L 3 19 C 3 10 8 4 13 0 Z" />
        <path d="M 4 20 L -2 27 L 4 27 Z" />
        <path d="M 22 20 L 28 27 L 22 27 Z" />
        <circle cx="13" cy="13" r="4.5" fill="#f59e0b" />
        <path d="M 13.5 9.5 L 11 13.5 L 13.5 13.5 L 12.5 16.5 L 15.5 12.5 L 13 12.5 Z" fill="#ffffff" />
        <path d="M 10 29 Q 13 36 16 29 Z" fill="#ef4444" />
      </g>
    </svg>
  </div>
);

// Winged Golden Star & Ruby Ribbon Emblem for Loss state
const WingedRetryEmblem = () => (
  <div className="relative flex items-center justify-center w-full -mb-6 z-20 tp-emblem-in pointer-events-none">
    <svg viewBox="0 0 260 130" className="w-60 h-28 drop-shadow-[0_10px_18px_rgba(0,0,0,0.46)]">
      <defs>
        <linearGradient id="tpRetryRibbon" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ff6b4a" />
          <stop offset="60%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
        <linearGradient id="tpSilverRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="40%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <radialGradient id="tpRetryCoin" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#c2410c" />
        </radialGradient>
      </defs>

      <g fill="#ffffff">
        <path d="M 98 56 C 75 42 46 45 36 52 C 32 55 52 66 76 68 Z" />
        <path d="M 92 46 C 68 28 40 32 30 40 C 26 44 48 56 74 60 Z" />
        <path d="M 88 38 C 66 18 42 22 34 30 C 30 35 55 48 78 52 Z" />
        <path d="M 162 56 C 185 42 214 45 224 52 C 228 55 208 66 184 68 Z" />
        <path d="M 168 46 C 192 28 220 32 230 40 C 234 44 212 56 186 60 Z" />
        <path d="M 172 38 C 194 18 218 22 226 30 C 230 35 205 48 182 52 Z" />
      </g>

      <path d="M 22 64 C 20 54 38 46 62 48 C 76 49 88 56 94 66 C 82 72 65 76 48 76 C 30 76 22 70 22 64 Z" fill="url(#tpRetryRibbon)" stroke="#881337" strokeWidth="1" />
      <path d="M 238 64 C 240 54 222 46 198 48 C 184 49 172 56 166 66 C 178 72 195 76 212 76 C 230 76 238 70 238 64 Z" fill="url(#tpRetryRibbon)" stroke="#881337" strokeWidth="1" />
      <path d="M 44 80 Q 130 108 216 80 L 222 68 Q 130 92 38 68 Z" fill="url(#tpRetryRibbon)" stroke="#881337" strokeWidth="1.5" />

      <circle cx="130" cy="52" r="36" fill="url(#tpSilverRim)" stroke="#fef08a" strokeWidth="2.5" />
      <circle cx="130" cy="52" r="30" fill="url(#tpRetryCoin)" stroke="#ffffff" strokeWidth="2" />
      <g transform="translate(118, 40) scale(1.05)" fill="#ffffff">
        <path d="M 12 2 L 15 8 L 22 9 L 17 14 L 18 21 L 12 17 L 6 21 L 7 14 L 2 9 L 9 8 Z" fill="#ffffff" />
      </g>
    </svg>
  </div>
);

// GPU-friendly silky curved white receipt ticket (no heavy per-frame SVG filter!)
const CurvedTicketPaper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="relative w-full flex items-center justify-center animate-dispense-ticket">
    <div className="relative w-[92%]">
      {/* Pure SVG paper silhouette with realistic curled top-to-bottom shading */}
      <svg
        viewBox="0 0 300 160"
        className="w-full h-auto block"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="tpCurvedPaperGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d5dde6" />
            <stop offset="10%" stopColor="#f4f7fa" />
            <stop offset="22%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#ffffff" />
            <stop offset="88%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient id="tpSlotLipShadow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Ground contact shadow under curled paper bottom */}
        <path
          d="M 18 142 Q 150 166 282 142 Q 150 153 18 142 Z"
          fill="#45030d"
          opacity="0.34"
        />
        {/* Flared receipt body */}
        <path
          d="M 32 0 L 268 0 C 271 0 274 2 275 6 C 278 18 288 76 297 125 C 299 138 292 146 282 148 Q 150 163 18 148 C 8 146 1 138 3 125 C 12 76 22 18 25 6 C 26 2 29 0 32 0 Z"
          fill="url(#tpCurvedPaperGrad)"
        />
        {/* Subtle depth shadow right under the slot mouth */}
        <path d="M 25 0 L 275 0 L 279 20 L 21 20 Z" fill="url(#tpSlotLipShadow)" />
        {/* Bottom curved paper lip highlight & crease */}
        <path d="M 18 146 Q 150 161 282 146" stroke="#ffffff" strokeWidth="2.4" fill="none" opacity="0.95" />
        <path d="M 20 143.5 Q 150 158.5 280 143.5" stroke="#cbd5e1" strokeWidth="1.1" fill="none" opacity="0.85" />
      </svg>

      {/* Gloss sheen sweep clipped nicely over the ticket face */}
      <div className="pointer-events-none absolute inset-x-4 top-2 bottom-4 overflow-hidden rounded-b-xl z-[5]">
        <div className="tp-paper-sheen w-1/3 h-full bg-gradient-to-r from-transparent via-white/75 to-transparent" />
      </div>

      {/* Content fades up smoothly after paper glides out */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pt-2 pb-4 z-10 select-none tp-ticket-content-in">
        {children}
      </div>
    </div>
  </div>
);

const CONFETTI_COLORS = [
  '#ff1a38',
  '#00c988',
  '#facc15',
  '#06b6d4',
  '#8b5cf6',
  '#ec4899',
  '#f97316',
  '#3b82f6',
  '#10b981',
  '#fbbf24',
];

export const ResultOverlay: React.FC<ResultOverlayProps> = ({ resultNotice, onDismiss }) => {
  const [autoCloseSeconds, setAutoCloseSeconds] = useState<number>(4);

  useEffect(() => {
    if (!resultNotice) return;
    setAutoCloseSeconds(4);
    const id = setInterval(() => {
      setAutoCloseSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resultNotice]);

  if (!resultNotice) return null;

  const isWinner = resultNotice.wonAmount > 0;
  const isLoser = resultNotice.betAmount > 0 && !isWinner;
  const userBetted = resultNotice.betAmount > 0;

  const colorPillBg =
    resultNotice.color === 'GREEN_VIOLET'
      ? 'bg-gradient-to-r from-[#00c988] to-[#8b5cf6]'
      : resultNotice.color === 'RED_VIOLET'
        ? 'bg-gradient-to-r from-[#ff1a38] to-[#8b5cf6]'
        : resultNotice.color === 'GREEN'
          ? 'bg-[#00c988]'
          : resultNotice.color === 'VIOLET'
            ? 'bg-[#8b5cf6]'
            : 'bg-[#ff1a38]';

  const colorPillLabel =
    resultNotice.color === 'GREEN_VIOLET'
      ? 'Green+Violet'
      : resultNotice.color === 'RED_VIOLET'
        ? 'Red+Violet'
        : resultNotice.color === 'GREEN'
          ? 'Green'
          : resultNotice.color === 'VIOLET'
            ? 'Violet'
            : 'Red';

  const digitColor = [1, 3, 7, 9].includes(resultNotice.number)
    ? 'text-[#047857]'
    : [0, 5].includes(resultNotice.number)
      ? 'text-[#7c3aed]'
      : 'text-[#dc2626]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/78 backdrop-blur-sm tp-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Win Go Round Result"
      onClick={onDismiss}
    >
      {/* Lightweight GPU confetti shower */}
      {(isWinner || !userBetted) && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
          {Array.from({ length: 20 }).map((_, i) => {
            const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
            const size = 6 + (i % 3) * 2;
            const isStrip = i % 2 === 0;
            const drift = `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 5) * 6)}px`;
            const rot = `${(i % 2 === 0 ? 1 : -1) * (360 + (i % 4) * 90)}deg`;
            return (
              <div
                key={i}
                className="absolute animate-tplus-confetti"
                style={
                  {
                    left: `${(i * 5 + (i % 3) * 4) % 98}%`,
                    top: '-24px',
                    backgroundColor: color,
                    width: isStrip ? `${size * 2}px` : `${size}px`,
                    height: `${size}px`,
                    animationDelay: `${(i * 0.14) % 2.1}s`,
                    animationDuration: `${2.7 + (i % 4) * 0.35}s`,
                    borderRadius: isStrip ? '2px' : '50%',
                    '--cf-drift': drift,
                    '--cf-rot': rot,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      )}

      <div
        key={resultNotice.periodId}
        className="relative w-full max-w-[345px] flex flex-col items-center z-20 tp-card-in"
        onClick={(e) => e.stopPropagation()}
      >
        {isLoser ? <WingedRetryEmblem /> : <WingedRocketEmblem />}

        {/* Coral-Red Gradient Dispenser Box */}
        <div
          className={`w-full rounded-[34px] p-4 shadow-2xl border text-white relative -mt-5 ${
            isLoser
              ? 'bg-gradient-to-b from-[#ff385c] via-[#d7193c] to-[#990c24] shadow-[0_22px_58px_rgba(215,25,60,0.58)] border-amber-300/40 ring-1 ring-white/20'
              : 'bg-gradient-to-b from-[#ff603e] via-[#ff3b4b] to-[#ff183d] shadow-[0_22px_58px_rgba(255,24,61,0.58)] border-white/35 ring-1 ring-white/25'
          }`}
        >
          <h3 className="text-[24px] font-black text-center tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)] pt-1 pb-1 font-display">
            {userBetted ? (isWinner ? '• Congratulations •' : '• Loss •') : '• Lottery Result •'}
          </h3>

          {/* Staggered Lottery Results Pills */}
          <div className="flex items-center justify-between px-2 my-2.5 gap-2">
            <span className="text-[12.5px] font-extrabold text-white tracking-wide shrink-0">
              Lottery results
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`px-3 py-0.5 rounded-full text-white font-black text-[11px] shadow-md border border-white/30 tp-pill-pop ${colorPillBg}`}
                style={{ animationDelay: '0.14s' }}
              >
                {colorPillLabel}
              </span>
              <span
                className="w-6 h-6 rounded-full bg-white font-black text-xs shadow-md flex items-center justify-center border-2 border-white tp-pill-pop"
                style={{ animationDelay: '0.22s' }}
              >
                <span className={`leading-none tabular-nums ${digitColor}`}>
                  {resultNotice.number}
                </span>
              </span>
              <span
                className={`px-3 py-0.5 rounded-full text-white font-black text-[11px] shadow-md border border-white/30 tp-pill-pop ${
                  resultNotice.size === 'BIG' ? 'bg-[#00c988]' : 'bg-[#ff1a38]'
                }`}
                style={{ animationDelay: '0.3s' }}
              >
                {resultNotice.size === 'BIG' ? 'Big' : 'Small'}
              </span>
            </div>
          </div>

          {/* Dispenser Slot Frame Bezel */}
          <div className="relative w-[86%] mx-auto z-30 pointer-events-none">
            <div
              className={`h-4 w-full rounded-full border-[3px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.85),0_4px_10px_rgba(0,0,0,0.25)] flex items-center justify-center ${
                isLoser ? 'bg-[#550613] border-[#ff9999]' : 'bg-[#7a0618] border-[#ffa199]'
              }`}
            >
              <div className="w-[95%] h-1.5 bg-black/95 rounded-full" />
            </div>
          </div>

          {/* Paper Dispenser Chamber with crisp top clip & smooth ambient pocket */}
          <div className="relative w-full -mt-2 z-20 overflow-hidden pt-1 pb-2">
            {/* Soft dark lip fading directly beneath slot bezel */}
            <div className="pointer-events-none absolute inset-x-[9%] top-0 h-3.5 bg-gradient-to-b from-black/35 to-transparent z-20 rounded-b-lg" />
            <CurvedTicketPaper>
              <div className="w-[82%] border-b border-dashed border-red-300/65 mb-1.5" />
              {userBetted ? (
                isWinner ? (
                  <>
                    <div className="text-[11.5px] font-black text-[#ff2444] uppercase tracking-wider">
                      Bonus
                    </div>
                    <div className="text-[31px] leading-tight font-black text-[#ff2444] tracking-tight tabular-nums">
                      ₹{resultNotice.wonAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="inline-block px-3 py-0.5 mt-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold border border-emerald-300 shadow-sm">
                      ★ Winnings Credited
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[12.5px] font-black text-[#dc2626] uppercase tracking-wider">
                      LOSS
                    </div>
                    <div className="text-[31px] leading-tight font-black text-[#dc2626] tracking-tight tabular-nums">
                      -₹{resultNotice.betAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="inline-block px-3 py-0.5 mt-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-extrabold border border-rose-300 shadow-sm">
                      Trade Settled: Loss
                    </div>
                  </>
                )
              ) : (
                <>
                  <div className="text-[11.5px] font-black text-[#ff2444] uppercase tracking-wider">
                    Draw Result
                  </div>
                  <div className="text-[25px] leading-tight font-black text-slate-800 my-0.5 flex items-center justify-center gap-1.5">
                    <span className={`font-black tabular-nums ${digitColor}`}>
                      {resultNotice.number}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 font-bold uppercase text-slate-700">
                      {resultNotice.size}
                    </span>
                  </div>
                  <div className="inline-block px-3 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-300 shadow-sm">
                    No Bet Placed This Round
                  </div>
                </>
              )}
              <div className="text-[10px] font-mono text-slate-500 mt-1">
                Period: {resultNotice.periodId}
              </div>
            </CurvedTicketPaper>
          </div>

          {/* Auto close row */}
          <div className="mt-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-white/95">
            <div className="w-4 h-4 rounded bg-white text-[#ff2444] flex items-center justify-center text-[10px] font-black shadow-md">
              ✓
            </div>
            <span className="tracking-wide drop-shadow-sm tabular-nums">
              {autoCloseSeconds} seconds auto close
            </span>
          </div>
        </div>

        {/* Circular Close Button Beneath Card */}
        <button
          onClick={onDismiss}
          className="mt-4 w-11 h-11 rounded-full border-2 border-white/80 bg-black/40 backdrop-blur-sm text-white flex items-center justify-center hover:scale-110 active:scale-95 transition shadow-2xl cursor-pointer"
          title="Close"
          aria-label="Close result popup"
        >
          <X className="w-5 h-5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
