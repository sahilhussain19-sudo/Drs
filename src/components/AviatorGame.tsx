import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  Volume2,
  VolumeX,
  History,
  Users,
  Wallet,
  Plane,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';
import { soundManager } from '../services/audio';

interface AviatorGameProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
}

type RoundPhase = 'WAITING' | 'FLYING' | 'CRASHED';

interface BetSlotState {
  amount: number;
  queued: boolean;
  active: boolean;
  cashedOutAt: number | null;
  winAmount: number;
  autoCashout: boolean;
  autoTarget: number;
}

interface LivePlayerBet {
  id: string;
  name: string;
  bet: number;
  cashout: number | null;
  win: number;
}

interface MyAviatorBet {
  id: string;
  roundNum: number;
  bet: number;
  cashout: number | null;
  win: number;
  crashAt: number;
}

const BOT_POOL = [
  'Aarav_99',
  'Rohit_XI',
  'Kavita_S',
  'Vikram77',
  'User5109...',
  'Deepak_K',
  'Sneha_P',
  'Rajesh_M',
  'User8821...',
  'Pooja_V',
  'Arjun_R',
  'Sahil_Pro',
];

function generateCrashPoint(): number {
  const r = Math.random();
  // ~4% instant crash around 1.00x-1.08x, smooth distribution otherwise (97% RTP-like feel)
  if (r < 0.04) return 1 + Math.random() * 0.08;
  const raw = 0.97 / (1 - r);
  return Math.min(50, Math.max(1.05, Math.round(raw * 100) / 100));
}

function getPillColor(mult: number): string {
  if (mult >= 10) return 'bg-pink-500/20 text-pink-300 border-pink-500/40';
  if (mult >= 2) return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
  return 'bg-sky-500/20 text-sky-300 border-sky-500/35';
}

function generateLivePlayers(): LivePlayerBet[] {
  const chips = [50, 100, 200, 500, 1000, 2000, 5000];
  return BOT_POOL.slice(0, 8).map((name, i) => ({
    id: `av-bot-${i}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    bet: chips[Math.floor(Math.random() * chips.length)],
    cashout: null,
    win: 0,
  }));
}

const INITIAL_HISTORY = [2.41, 1.38, 6.12, 1.85, 11.4, 1.19, 3.07, 1.72, 4.55, 1.08, 2.93, 8.21];

export const AviatorGame: React.FC<AviatorGameProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const multiplierTextRef = useRef<HTMLSpanElement | null>(null);
  const cashoutBtn1TextRef = useRef<HTMLSpanElement | null>(null);
  const cashoutBtn2TextRef = useRef<HTMLSpanElement | null>(null);

  const [phase, setPhase] = useState<RoundPhase>('WAITING');
  const [waitSecs, setWaitSecs] = useState<number>(5);
  const [roundNum, setRoundNum] = useState<number>(1042);
  const [crashDisplay, setCrashDisplay] = useState<number>(1);
  const [history, setHistory] = useState<number[]>(INITIAL_HISTORY);
  const [muted, setMuted] = useState<boolean>(!soundManager.enabled);
  const [activeTab, setActiveTab] = useState<'LIVE' | 'MY'>('LIVE');
  const [livePlayers, setLivePlayers] = useState<LivePlayerBet[]>(() => generateLivePlayers());
  const [myBets, setMyBets] = useState<MyAviatorBet[]>([]);
  const [toast, setToast] = useState<{ text: string; type: 'win' | 'error' } | null>(null);

  const [slot1, setSlot1] = useState<BetSlotState>({
    amount: 100,
    queued: false,
    active: false,
    cashedOutAt: null,
    winAmount: 0,
    autoCashout: false,
    autoTarget: 2,
  });

  const [slot2, setSlot2] = useState<BetSlotState>({
    amount: 500,
    queued: false,
    active: false,
    cashedOutAt: null,
    winAmount: 0,
    autoCashout: true,
    autoTarget: 2.5,
  });

  // Mutable refs for 60fps animation loop without re-render jank
  const phaseRef = useRef<RoundPhase>('WAITING');
  const crashPointRef = useRef<number>(2.5);
  const currentMultRef = useRef<number>(1);
  const flightStartRef = useRef<number>(0);
  const crashTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const roundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waitIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const slot1Ref = useRef<BetSlotState>(slot1);
  const slot2Ref = useRef<BetSlotState>(slot2);
  const roundNumRef = useRef<number>(roundNum);
  const botTargetsRef = useRef<number[]>([]);

  useEffect(() => {
    slot1Ref.current = slot1;
  }, [slot1]);

  useEffect(() => {
    slot2Ref.current = slot2;
  }, [slot2]);

  useEffect(() => {
    roundNumRef.current = roundNum;
  }, [roundNum]);

  const showToast = useCallback((text: string, type: 'win' | 'error' = 'win') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 2400);
  }, []);

  const performCashout = useCallback(
    (slotIndex: 1 | 2, atMultiplier: number) => {
      const setter = slotIndex === 1 ? setSlot1 : setSlot2;
      const ref = slotIndex === 1 ? slot1Ref : slot2Ref;
      const s = ref.current;
      if (!s.active || s.cashedOutAt !== null) return;

      const win = Math.round(s.amount * atMultiplier * 100) / 100;
      const updated: BetSlotState = {
        ...s,
        active: false,
        cashedOutAt: atMultiplier,
        winAmount: win,
      };
      ref.current = updated;
      setter(updated);

      gameEngine.adjustUserBalance(win);
      gameEngine.recordGameWin('aviator', win);
      soundManager.playWin();

      setMyBets((prev) => [
        {
          id: `my-${Date.now()}-${slotIndex}`,
          roundNum: roundNumRef.current,
          bet: s.amount,
          cashout: atMultiplier,
          win,
          crashAt: 0,
        },
        ...prev.slice(0, 29),
      ]);

      showToast(`Cashed out ${atMultiplier.toFixed(2)}x · +₹${win.toLocaleString('en-IN')}`, 'win');
    },
    [showToast]
  );

  // Draw crisp 60fps flight scene on HTML5 Canvas
  const drawCanvas = useCallback(
    (mult: number, currentPhase: RoundPhase, elapsedSec: number, crashElapsedSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = rect.width;
      const h = rect.height;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Background dark slate sky
      ctx.fillStyle = '#090c14';
      ctx.fillRect(0, 0, w, h);

      // Subtle rotating sunburst rays
      const rayOriginX = 24;
      const rayOriginY = h - 22;
      ctx.save();
      ctx.translate(rayOriginX, rayOriginY);
      const rot = elapsedSec * 0.14;
      ctx.rotate(rot);
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(255,255,255,0)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 1.4, -50);
        ctx.lineTo(w * 1.4, 50);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Dynamic ambient glow based on multiplier tier
      const glowColor =
        currentPhase === 'CRASHED'
          ? 'rgba(239,68,68,0.22)'
          : mult >= 10
            ? 'rgba(236,72,153,0.25)'
            : mult >= 2
              ? 'rgba(139,92,246,0.24)'
              : 'rgba(14,165,233,0.22)';
      const rad = ctx.createRadialGradient(w * 0.52, h * 0.5, 10, w * 0.52, h * 0.5, w * 0.65);
      rad.addColorStop(0, glowColor);
      rad.addColorStop(1, 'rgba(9,12,20,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      // Subtle axes dotted ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(22, 12);
      ctx.lineTo(22, h - 22);
      ctx.lineTo(w - 10, h - 22);
      ctx.stroke();

      // Animated dot ticks along bottom/left axes
      const tickOffset = currentPhase === 'FLYING' ? (elapsedSec * 36) % 28 : 0;
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      for (let x = 22 + 28 - tickOffset; x < w - 12; x += 28) {
        ctx.beginPath();
        ctx.arc(x, h - 14, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let y = h - 22 - 28 + tickOffset; y > 14; y -= 28) {
        ctx.beginPath();
        ctx.arc(13, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (currentPhase === 'FLYING' || currentPhase === 'CRASHED') {
        const startX = 22;
        const startY = h - 22;
        const maxProgress = Math.min(1, elapsedSec / 7.5);
        const bob = currentPhase === 'FLYING' ? Math.sin(elapsedSec * 3.8) * 5 : 0;
        let endX = startX + (w - 86) * (1 - Math.pow(1 - maxProgress, 1.55));
        let endY = startY - (h - 74) * (1 - Math.pow(1 - maxProgress, 1.35)) + bob;

        const ctrlX = startX + (endX - startX) * 0.62;
        const ctrlY = startY - (startY - endY) * 0.12;

        if (currentPhase === 'FLYING') {
          // Fill area under curve
          const areaGrad = ctx.createLinearGradient(0, endY, 0, startY);
          areaGrad.addColorStop(0, 'rgba(244,63,94,0.42)');
          areaGrad.addColorStop(1, 'rgba(244,63,94,0.03)');
          ctx.fillStyle = areaGrad;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
          ctx.lineTo(endX, startY);
          ctx.closePath();
          ctx.fill();

          // Glowing red flight trail curve
          ctx.strokeStyle = '#ff3b5c';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.shadowColor = 'rgba(255,59,92,0.8)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Plane flies rapidly off screen after crash
        if (currentPhase === 'CRASHED') {
          endX += crashElapsedSec * 290;
          endY -= crashElapsedSec * 165;
        }

        if (endX < w + 60 && endY > -60) {
          ctx.save();
          ctx.translate(endX, endY);
          ctx.rotate(currentPhase === 'CRASHED' ? -0.45 : -0.22 + Math.sin(elapsedSec * 3.8) * 0.04);

          // Red jet/propeller silhouette matching classic Aviator look
          ctx.shadowColor = 'rgba(244,63,94,0.75)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(-22, 4);
          ctx.lineTo(14, -4);
          ctx.quadraticCurveTo(24, -4, 26, 2);
          ctx.lineTo(12, 7);
          ctx.lineTo(-14, 10);
          ctx.lineTo(-22, 4);
          ctx.closePath();
          ctx.fill();

          // Upper wing & tail fin
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.moveTo(-18, 2);
          ctx.lineTo(-26, -7);
          ctx.lineTo(-16, -6);
          ctx.lineTo(-11, 2);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#be123c';
          ctx.beginPath();
          ctx.moveTo(-2, 3);
          ctx.lineTo(-12, 13);
          ctx.lineTo(2, 12);
          ctx.lineTo(7, 4);
          ctx.closePath();
          ctx.fill();

          // Cockpit window
          ctx.fillStyle = '#fef2f2';
          ctx.beginPath();
          ctx.ellipse(9, -0.5, 4.5, 2, -0.15, 0, Math.PI * 2);
          ctx.fill();

          // Spinning propeller streak
          const propH = 5 + Math.abs(Math.sin(elapsedSec * 42)) * 10;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(26, 1 - propH / 2);
          ctx.lineTo(26, 1 + propH / 2);
          ctx.stroke();

          ctx.restore();
        }
      }

      ctx.restore();
    },
    []
  );

  // Main round lifecycle loop
  const startWaiting = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (waitIntervalRef.current) clearInterval(waitIntervalRef.current);
    if (roundTimerRef.current) clearTimeout(roundTimerRef.current);

    phaseRef.current = 'WAITING';
    currentMultRef.current = 1;
    setPhase('WAITING');
    setWaitSecs(5);
    setLivePlayers(generateLivePlayers());
    botTargetsRef.current = BOT_POOL.slice(0, 8).map(() =>
      Math.round((1.15 + Math.random() * 5.2) * 100) / 100
    );
    drawCanvas(1, 'WAITING', 0, 0);

    let left = 5;
    waitIntervalRef.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (waitIntervalRef.current) clearInterval(waitIntervalRef.current);
        // Start flying (Admin-controlled crash multiplier!)
        const crashAt = gameEngine.getNextAviatorCrashPoint();
        crashPointRef.current = crashAt;
        phaseRef.current = 'FLYING';
        flightStartRef.current = performance.now();
        setPhase('FLYING');

        // Activate any queued bets into the flying round
        if (slot1Ref.current.queued) {
          const next = { ...slot1Ref.current, queued: false, active: true, cashedOutAt: null, winAmount: 0 };
          slot1Ref.current = next;
          setSlot1(next);
        }
        if (slot2Ref.current.queued) {
          const next = { ...slot2Ref.current, queued: false, active: true, cashedOutAt: null, winAmount: 0 };
          slot2Ref.current = next;
          setSlot2(next);
        }

        let lastBotCheck = 0;

        const tick = (now: number) => {
          if (phaseRef.current !== 'FLYING') return;
          const elapsed = (now - flightStartRef.current) / 1000;
          // Smooth classic Aviator exponential growth
          const mult = Math.max(1, Math.floor(Math.pow(Math.E, 0.135 * elapsed) * 100) / 100);
          currentMultRef.current = mult;

          // Direct DOM updates for silky 60fps numbers (zero React re-renders!)
          if (multiplierTextRef.current) {
            multiplierTextRef.current.textContent = `${mult.toFixed(2)}x`;
          }
          if (cashoutBtn1TextRef.current && slot1Ref.current.active) {
            cashoutBtn1TextRef.current.textContent = `₹${(
              slot1Ref.current.amount * mult
            ).toFixed(0)}`;
          }
          if (cashoutBtn2TextRef.current && slot2Ref.current.active) {
            cashoutBtn2TextRef.current.textContent = `₹${(
              slot2Ref.current.amount * mult
            ).toFixed(0)}`;
          }

          // Auto cashout checks
          if (
            slot1Ref.current.active &&
            slot1Ref.current.autoCashout &&
            mult >= slot1Ref.current.autoTarget
          ) {
            performCashout(1, slot1Ref.current.autoTarget);
          }
          if (
            slot2Ref.current.active &&
            slot2Ref.current.autoCashout &&
            mult >= slot2Ref.current.autoTarget
          ) {
            performCashout(2, slot2Ref.current.autoTarget);
          }

          // Update bot cashouts ~4x per second (lightweight)
          if (now - lastBotCheck > 260) {
            lastBotCheck = now;
            setLivePlayers((prev) =>
              prev.map((p, idx) => {
                const target = botTargetsRef.current[idx] ?? 2;
                if (p.cashout === null && mult >= target && target < crashPointRef.current) {
                  return {
                    ...p,
                    cashout: target,
                    win: Math.round(p.bet * target),
                  };
                }
                return p;
              })
            );
          }

          // House Profit Guard: auto-crash if player's active potential win exceeds limit
          const profitGuard = gameEngine.aviatorAdmin.autoCrashProfitGuard;
          const livePotentialWin =
            (slot1Ref.current.active ? slot1Ref.current.amount * mult : 0) +
            (slot2Ref.current.active ? slot2Ref.current.amount * mult : 0);
          const guardTriggered = profitGuard > 0 && livePotentialWin >= profitGuard;

          // Check crash
          if (mult >= crashPointRef.current || guardTriggered) {
            if (guardTriggered) crashPointRef.current = mult;
            phaseRef.current = 'CRASHED';
            crashTimeRef.current = now;
            const finalCrash = crashPointRef.current;
            setCrashDisplay(finalCrash);
            setPhase('CRASHED');
            setHistory((prev) => [finalCrash, ...prev.slice(0, 14)]);
            soundManager.playLockWarning();

            // Mark un-cashed user bets as lost
            if (slot1Ref.current.active) {
              const s = slot1Ref.current;
              const lost: BetSlotState = { ...s, active: false, cashedOutAt: null, winAmount: 0 };
              slot1Ref.current = lost;
              setSlot1(lost);
              gameEngine.recordGameLoss('aviator');
              setMyBets((prev) => [
                {
                  id: `my-loss1-${Date.now()}`,
                  roundNum: roundNumRef.current,
                  bet: s.amount,
                  cashout: null,
                  win: 0,
                  crashAt: finalCrash,
                },
                ...prev.slice(0, 29),
              ]);
            }
            if (slot2Ref.current.active) {
              const s = slot2Ref.current;
              const lost: BetSlotState = { ...s, active: false, cashedOutAt: null, winAmount: 0 };
              slot2Ref.current = lost;
              setSlot2(lost);
              gameEngine.recordGameLoss('aviator');
              setMyBets((prev) => [
                {
                  id: `my-loss2-${Date.now()}`,
                  roundNum: roundNumRef.current,
                  bet: s.amount,
                  cashout: null,
                  win: 0,
                  crashAt: finalCrash,
                },
                ...prev.slice(0, 29),
              ]);
            }

            // Animate plane flying away for 1.2s
            const crashTick = (cNow: number) => {
              const cElapsed = (cNow - crashTimeRef.current) / 1000;
              drawCanvas(finalCrash, 'CRASHED', elapsed, cElapsed);
              if (cElapsed < 1.2) {
                rafRef.current = requestAnimationFrame(crashTick);
              }
            };
            rafRef.current = requestAnimationFrame(crashTick);

            roundTimerRef.current = setTimeout(() => {
              setRoundNum((n) => n + 1);
              startWaiting();
            }, 2600);
            return;
          }

          drawCanvas(mult, 'FLYING', elapsed, 0);
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } else {
        setWaitSecs(left);
      }
    }, 1000);
  }, [drawCanvas, performCashout]);

  useEffect(() => {
    startWaiting();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (waitIntervalRef.current) clearInterval(waitIntervalRef.current);
      if (roundTimerRef.current) clearTimeout(roundTimerRef.current);
    };
  }, [startWaiting]);

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundManager.enabled = !nextMuted;
  };

  const handlePlaceOrCancel = (slotIndex: 1 | 2) => {
    const ref = slotIndex === 1 ? slot1Ref : slot2Ref;
    const setter = slotIndex === 1 ? setSlot1 : setSlot2;
    const s = ref.current;

    if (s.active && phaseRef.current === 'FLYING') {
      performCashout(slotIndex, currentMultRef.current);
      return;
    }

    if (s.queued) {
      // Cancel & refund
      gameEngine.adjustUserBalance(s.amount);
      const next = { ...s, queued: false };
      ref.current = next;
      setter(next);
      soundManager.playTick();
      return;
    }

    // Place bet
    if (s.amount < 10) {
      showToast('Minimum bet is ₹10', 'error');
      return;
    }
    if (gameEngine.user.balance < s.amount) {
      showToast('Insufficient balance — Deposit now', 'error');
      return;
    }

    gameEngine.adjustUserBalance(-s.amount);
    gameEngine.recordGameWager('aviator', s.amount);
    soundManager.playChip();

    const activateNow = phaseRef.current === 'WAITING';
    const next: BetSlotState = {
      ...s,
      queued: true,
      active: false,
      cashedOutAt: null,
      winAmount: 0,
    };
    if (!activateNow) {
      showToast(`₹${s.amount} queued for next flight`, 'win');
    }
    ref.current = next;
    setter(next);
  };

  const updateSlotAmount = (slotIndex: 1 | 2, value: number) => {
    const safe = Math.max(10, Math.min(50000, Math.round(value)));
    const ref = slotIndex === 1 ? slot1Ref : slot2Ref;
    const setter = slotIndex === 1 ? setSlot1 : setSlot2;
    if (ref.current.active || ref.current.queued) return;
    const next = { ...ref.current, amount: safe };
    ref.current = next;
    setter(next);
  };

  const toggleAuto = (slotIndex: 1 | 2) => {
    const ref = slotIndex === 1 ? slot1Ref : slot2Ref;
    const setter = slotIndex === 1 ? setSlot1 : setSlot2;
    const next = { ...ref.current, autoCashout: !ref.current.autoCashout };
    ref.current = next;
    setter(next);
  };

  const setAutoTarget = (slotIndex: 1 | 2, val: number) => {
    const ref = slotIndex === 1 ? slot1Ref : slot2Ref;
    const setter = slotIndex === 1 ? setSlot1 : setSlot2;
    const safe = Math.max(1.1, Math.min(50, val));
    const next = { ...ref.current, autoTarget: safe };
    ref.current = next;
    setter(next);
  };

  const renderBetPanel = (slotIndex: 1 | 2, s: BetSlotState) => {
    const isBusy = s.active || s.queued;
    const cashoutRef = slotIndex === 1 ? cashoutBtn1TextRef : cashoutBtn2TextRef;

    return (
      <div
        key={`slot-${slotIndex}`}
        className={`rounded-2xl p-3 border transition-colors ${
          s.active
            ? 'bg-[#1a1822] border-amber-500/45'
            : s.queued
              ? 'bg-[#1c1619] border-rose-500/45'
              : 'bg-[#161a24] border-white/[0.08]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-300">Bet {slotIndex}</span>
            <button
              onClick={() => toggleAuto(slotIndex)}
              className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors ${
                s.autoCashout
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800/70 text-slate-400 border-slate-700'
              }`}
            >
              Auto {s.autoCashout ? 'ON' : 'OFF'}
            </button>
          </div>

          {s.autoCashout && (
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5">
              <span className="text-[10px] text-slate-400">at</span>
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="50"
                disabled={s.active}
                value={s.autoTarget}
                onChange={(e) => setAutoTarget(slotIndex, parseFloat(e.target.value) || 1.5)}
                className="w-11 bg-transparent text-[11px] font-mono font-bold text-amber-300 text-right focus:outline-none"
              />
              <span className="text-[10px] font-bold text-amber-300">x</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-12 gap-2.5 items-stretch">
          {/* Left: Amount Controls */}
          <div className="col-span-6 space-y-1.5">
            <div className="flex items-center justify-between bg-[#0c0f16] border border-white/10 rounded-xl px-1.5 py-1">
              <button
                onClick={() => updateSlotAmount(slotIndex, s.amount - 50)}
                disabled={isBusy}
                className="w-7 h-7 rounded-lg bg-[#1d2330] text-white font-black text-base flex items-center justify-center active:scale-90 disabled:opacity-40"
              >
                −
              </button>
              <span className="text-[14px] font-mono font-black text-white tabular-nums">
                ₹{s.amount}
              </span>
              <button
                onClick={() => updateSlotAmount(slotIndex, s.amount + 50)}
                disabled={isBusy}
                className="w-7 h-7 rounded-lg bg-[#1d2330] text-white font-black text-base flex items-center justify-center active:scale-90 disabled:opacity-40"
              >
                +
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {[50, 100, 500, 1000].map((chip) => (
                <button
                  key={chip}
                  disabled={isBusy}
                  onClick={() => updateSlotAmount(slotIndex, chip)}
                  className={`py-1 rounded-lg text-[10px] font-mono font-bold border active:scale-95 transition-transform disabled:opacity-40 ${
                    s.amount === chip
                      ? 'bg-[#253042] border-sky-400/50 text-sky-300'
                      : 'bg-[#0e121a] border-white/[0.06] text-slate-400'
                  }`}
                >
                  {chip >= 1000 ? '1k' : chip}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Action Button */}
          <button
            onClick={() => handlePlaceOrCancel(slotIndex)}
            className={`col-span-6 rounded-xl font-display font-black uppercase tracking-wide flex flex-col items-center justify-center px-2 py-2 shadow-lg active:scale-[0.97] transition-all border ${
              s.active && phase === 'FLYING'
                ? 'bg-gradient-to-b from-amber-400 to-orange-500 border-amber-300/60 text-slate-950 shadow-amber-500/30'
                : s.queued
                  ? 'bg-gradient-to-b from-rose-500 to-rose-700 border-rose-300/40 text-white shadow-rose-500/25'
                  : 'bg-gradient-to-b from-[#22c55e] to-[#15803d] border-emerald-300/40 text-white shadow-emerald-500/25'
            }`}
          >
            {s.active && phase === 'FLYING' ? (
              <>
                <span className="text-[11px] leading-none opacity-85">Cash Out</span>
                <span
                  ref={cashoutRef}
                  className="text-[17px] font-mono leading-tight mt-0.5 tabular-nums"
                >
                  ₹{(s.amount * currentMultRef.current).toFixed(0)}
                </span>
              </>
            ) : s.queued ? (
              <>
                <span className="text-[14px] leading-none">Cancel</span>
                <span className="text-[10px] font-mono opacity-90 mt-1">
                  {phase === 'WAITING' ? 'Starting...' : 'Next Round'}
                </span>
              </>
            ) : (
              <>
                <span className="text-[15px] leading-none">Bet</span>
                <span className="text-[12px] font-mono opacity-95 mt-1 tabular-nums">
                  ₹{s.amount.toLocaleString('en-IN')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  if (!gameEngine.aviatorAdmin.enabled) {
    return (
      <div className="min-h-screen bg-[#0c0e14] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 text-2xl font-black">
          !
        </div>
        <h2 className="text-lg font-display font-black">Aviator Under Maintenance</h2>
        <p className="text-xs text-slate-400 max-w-[260px]">
          Admin ne Aviator ko temporarily disable kiya hai. Lobby par wapas jayein ya thodi der baad try karein.
        </p>
        <button
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
        >
          Back to Lobby
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c0f16] text-slate-100 pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xl whitespace-nowrap ${
            toast.type === 'win'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-rose-500 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#151920]/95 backdrop-blur-md border-b border-white/[0.06] px-3 py-2.5 flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white active:scale-95 transition-all"
        >
          <ChevronLeft className="w-5 h-5 text-[#f43f5e]" />
          <span className="font-display font-black italic text-[16px] tracking-tight text-[#f43f5e]">
            Aviator
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleMute}
            className="w-8 h-8 rounded-lg bg-[#202632] border border-white/[0.07] flex items-center justify-center text-slate-300 active:scale-95"
            aria-label="Toggle Sound"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            onClick={onOpenWallet}
            className="flex items-center gap-1.5 bg-[#1f2632] border border-white/10 rounded-xl pl-2.5 pr-1.5 py-1 active:scale-95"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[12.5px] font-mono font-bold text-white tabular-nums">
              ₹{userBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
          </button>
        </div>
      </header>

      <div className="px-3 pt-2.5 space-y-3">
        {/* Multiplier History Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {history.map((val, idx) => (
            <span
              key={`${idx}-${val}`}
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold border shrink-0 tabular-nums ${getPillColor(
                val
              )}`}
            >
              {val.toFixed(2)}x
            </span>
          ))}
        </div>

        {/* 60FPS HTML5 Canvas Flight Arena */}
        <div className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#090c14] shadow-[0_12px_32px_rgba(0,0,0,0.55)] h-[215px]">
          <canvas
            ref={canvasRef}
            className="w-full h-full block gpu-layer"
          />

          {/* Round badge */}
          <div className="absolute top-2.5 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/45 border border-white/10 text-[10px] font-mono text-slate-300">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>Round #{roundNum}</span>
          </div>

          {/* Center Status Overlay */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            {phase === 'WAITING' && (
              <div className="space-y-2">
                <Plane className="w-9 h-9 text-[#f43f5e] mx-auto animate-pulse" />
                <div className="text-[14px] font-extrabold uppercase tracking-wider text-white">
                  Waiting For Next Round
                </div>
                <div className="w-40 h-1.5 rounded-full bg-white/15 overflow-hidden mx-auto">
                  <div
                    className="h-full bg-gradient-to-r from-[#f43f5e] to-amber-400 transition-all duration-1000 ease-linear"
                    style={{ width: `${(waitSecs / 5) * 100}%` }}
                  />
                </div>
                <span className="block text-xs font-mono text-amber-300 font-bold">
                  Taking off in {waitSecs}s
                </span>
              </div>
            )}

            {phase === 'FLYING' && (
              <span
                ref={multiplierTextRef}
                className="text-[48px] font-black font-mono text-white tracking-tight tabular-nums drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]"
              >
                1.00x
              </span>
            )}

            {phase === 'CRASHED' && (
              <div className="space-y-1">
                <span className="block text-[14px] font-black uppercase tracking-widest text-rose-400 drop-shadow">
                  Flew Away!
                </span>
                <span className="block text-[44px] font-black font-mono text-rose-500 tracking-tight tabular-nums leading-none drop-shadow-[0_4px_18px_rgba(244,63,94,0.5)]">
                  {crashDisplay.toFixed(2)}x
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Dual Bet Controls */}
        <div className="space-y-2.5">
          {renderBetPanel(1, slot1)}
          {renderBetPanel(2, slot2)}
        </div>

        {/* Live Players / My Bets Feed */}
        <div className="rounded-2xl bg-[#141822] border border-white/[0.07] overflow-hidden shadow-lg">
          <div className="flex border-b border-white/[0.06] bg-[#0f131b] p-1 gap-1">
            <button
              onClick={() => setActiveTab('LIVE')}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'LIVE'
                  ? 'bg-[#212836] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>Live Bets ({livePlayers.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('MY')}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'MY'
                  ? 'bg-[#212836] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5 text-amber-400" />
              <span>My Bets ({myBets.length})</span>
            </button>
          </div>

          <div className="p-2.5 max-h-56 overflow-y-auto contain-feed">
            {activeTab === 'LIVE' ? (
              <div className="space-y-1.5">
                {livePlayers.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[11px] font-mono border ${
                      p.cashout
                        ? 'bg-emerald-500/10 border-emerald-500/25'
                        : 'bg-[#0e121a] border-white/[0.04]'
                    }`}
                  >
                    <span className="text-slate-300 font-semibold truncate w-24">{p.name}</span>
                    <span className="text-slate-400 tabular-nums">₹{p.bet}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                        p.cashout ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      {p.cashout ? `${p.cashout.toFixed(2)}x` : '—'}
                    </span>
                    <span
                      className={`w-16 text-right font-bold tabular-nums ${
                        p.win > 0 ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    >
                      {p.win > 0 ? `₹${p.win}` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            ) : myBets.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Upar se Bet lagayein aur plane fly away hone se pehle Cash Out karein!
              </div>
            ) : (
              <div className="space-y-1.5">
                {myBets.map((b) => (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-[11px] font-mono border ${
                      b.win > 0
                        ? 'bg-emerald-500/10 border-emerald-500/25'
                        : 'bg-rose-500/10 border-rose-500/20'
                    }`}
                  >
                    <span className="text-slate-400">#{b.roundNum}</span>
                    <span className="text-white font-bold tabular-nums">₹{b.bet}</span>
                    <span
                      className={`font-bold tabular-nums ${
                        b.cashout ? 'text-emerald-300' : 'text-rose-400'
                      }`}
                    >
                      {b.cashout ? `${b.cashout.toFixed(2)}x` : `Crash ${b.crashAt.toFixed(2)}x`}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        b.win > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {b.win > 0 ? `+₹${b.win}` : `-₹${b.bet}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
