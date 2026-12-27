import React, { useState, useEffect } from 'react';
import { X, Wallet, AlertCircle, Minus, Plus, RefreshCw } from 'lucide-react';
import { BetTarget } from '../types/game';

interface BetConfirmModalProps {
  target: BetTarget | null;
  modeTitle?: string;
  initialMultiplier?: number;
  isFreeze?: boolean;
  remainingSeconds?: number;
  onClose: () => void;
  onConfirm: (target: BetTarget, amount: number) => Promise<{ success: boolean; message: string }>;
  onOpenWallet?: () => void;
  userBalance: number;
}

const CONTRACT_UNITS = [1, 5, 10, 20, 50, 100, 500, 1000];
const QUICK_MULTIPLIERS = [1, 2, 5, 10, 20, 50, 100];

export const BetConfirmModal: React.FC<BetConfirmModalProps> = ({
  target,
  modeTitle = 'WinGo 30sec',
  initialMultiplier = 1,
  isFreeze = false,
  remainingSeconds = 0,
  onClose,
  onConfirm,
  onOpenWallet,
  userBalance,
}) => {
  const [contractUnit, setContractUnit] = useState<number>(10);
  const [betCount, setBetCount] = useState<number>(initialMultiplier);
  const [agreedPreSale, setAgreedPreSale] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setSubmitting(false);
    setBetCount(Math.max(1, initialMultiplier));
  }, [target, initialMultiplier]);

  if (target === null) return null;

  const totalAmount = contractUnit * betCount;
  const isNumber = typeof target === 'number';
  const multiplierPayout = isNumber ? 9 : target === 'VIOLET' ? 4.5 : 2;
  const potentialPayout = totalAmount * multiplierPayout;

  const getHeaderStyle = () => {
    if (isNumber) {
      if (target === 0) {
        return {
          bg: 'from-[#ef4444] via-[#a855f7] to-[#7c3aed]',
          label: `Select ${target}`,
          badge: '9X JACKPOT',
        };
      }
      if (target === 5) {
        return {
          bg: 'from-[#10b981] via-[#a855f7] to-[#7c3aed]',
          label: `Select ${target}`,
          badge: '9X JACKPOT',
        };
      }
      const isGreen = [1, 3, 7, 9].includes(target);
      return {
        bg: isGreen ? 'from-[#10b981] to-[#059669]' : 'from-[#ef4444] to-[#dc2626]',
        label: `Select ${target}`,
        badge: '9X JACKPOT',
      };
    }
    if (target === 'GREEN') return { bg: 'from-[#10b981] to-[#059669]', label: 'Select Green', badge: '2X WIN' };
    if (target === 'VIOLET') return { bg: 'from-[#a855f7] to-[#7c3aed]', label: 'Select Violet', badge: '4.5X WIN' };
    if (target === 'RED') return { bg: 'from-[#ef4444] to-[#dc2626]', label: 'Select Red', badge: '2X WIN' };
    if (target === 'BIG') return { bg: 'from-[#f59e0b] to-[#d97706]', label: 'Select Big', badge: '2X WIN' };
    return { bg: 'from-[#3b82f6] to-[#2563eb]', label: 'Select Small', badge: '2X WIN' };
  };

  const styleInfo = getHeaderStyle();

  const handlePlace = async () => {
    if (isFreeze) {
      setError('Round is frozen for draw');
      return;
    }
    if (!agreedPreSale) {
      setError('Please accept the pre-sale rules to place a bet');
      return;
    }
    if (totalAmount <= 0) {
      setError('Please select a valid bet amount');
      return;
    }
    if (totalAmount > userBalance) {
      setError('Insufficient wallet balance');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await onConfirm(target, totalAmount);
      if (res && !res.success) {
        setError(res.message || 'Bet could not be placed');
        return;
      }
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to place bet');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#0b1430] border-t sm:border border-cyan-500/40 rounded-t-3xl sm:rounded-3xl max-w-[430px] w-full max-h-[90dvh] flex flex-col shadow-2xl relative overflow-hidden">
        {/* Header with Target Gradient & Multiplier Badge */}
        <div className="shrink-0 p-3.5 pb-2.5 relative border-b border-blue-900/40">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-7 h-7 rounded-full bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition active:scale-95 z-10 cursor-pointer"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div
            className={`p-3 rounded-2xl bg-gradient-to-r ${styleInfo.bg} text-white shadow-lg text-center relative overflow-hidden`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold tracking-wider opacity-95 mb-0.5 pr-6">
              <span className="uppercase">{modeTitle}</span>
              <span className="bg-black/30 backdrop-blur-sm px-2 py-0.5 rounded-full text-amber-300 font-black">
                {styleInfo.badge}
              </span>
            </div>
            <div className="text-xl font-black font-display">{styleInfo.label}</div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-3 no-scrollbar text-xs">
          {/* Wallet Balance Bar */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#091129] border border-blue-900/60">
            <div className="flex items-center gap-1.5 text-slate-300">
              <Wallet className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-semibold">Wallet Balance:</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-black font-mono text-cyan-300 text-sm tabular-nums">
                ₹{userBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {onOpenWallet && (
                <button
                  onClick={onOpenWallet}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500/30 transition cursor-pointer"
                >
                  + Recharge
                </button>
              )}
            </div>
          </div>

          {/* Contract Money Grid */}
          <div>
            <div className="flex items-center justify-between text-slate-300 font-bold mb-1.5">
              <span>Contract Money</span>
              <span className="text-[11px] text-cyan-400 font-mono font-black">
                ₹{contractUnit} / bet
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 font-mono">
              {CONTRACT_UNITS.map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setContractUnit(unit)}
                  className={`py-2 rounded-xl font-black text-center transition active:scale-95 cursor-pointer ${
                    contractUnit === unit
                      ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-[0_0_12px_rgba(34,211,238,0.5)] scale-[1.02]'
                      : 'bg-[#091129] border border-blue-900/50 text-slate-300 hover:border-cyan-500/40 hover:text-white'
                  }`}
                >
                  ₹{unit}
                </button>
              ))}
            </div>
          </div>

          {/* Multiplier Quantity Stepper */}
          <div>
            <div className="flex items-center justify-between text-slate-300 font-bold mb-1.5">
              <span>Multiplier (Quantity)</span>
              <span className="text-[11px] text-emerald-400 font-mono font-black">
                {betCount}X
              </span>
            </div>

            <div className="flex items-center justify-between gap-1.5 bg-[#091129] border border-blue-900/50 rounded-xl p-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBetCount(Math.max(1, betCount - 5))}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono font-bold text-xs cursor-pointer"
                >
                  -5
                </button>
                <button
                  type="button"
                  onClick={() => setBetCount(Math.max(1, betCount - 1))}
                  className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Decrease multiplier"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="flex-1 text-center font-black font-mono text-white text-base tabular-nums">
                {betCount}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBetCount(betCount + 1)}
                  className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                  aria-label="Increase multiplier"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBetCount(betCount + 5)}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono font-bold text-xs cursor-pointer"
                >
                  +5
                </button>
              </div>
            </div>

            {/* Quick Multipliers */}
            <div className="grid grid-cols-7 gap-1 font-mono pt-1.5">
              {QUICK_MULTIPLIERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setBetCount(m)}
                  className={`py-1 rounded-lg text-[10px] font-bold text-center transition cursor-pointer ${
                    betCount === m
                      ? 'bg-[#10b981] text-white shadow-sm font-black'
                      : 'bg-[#091129] border border-blue-950 text-slate-400 hover:text-white'
                  }`}
                >
                  X{m}
                </button>
              ))}
            </div>
          </div>

          {/* Presets */}
          <div className="flex items-center gap-1.5 pt-0.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">Presets:</span>
            {[1, 10, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setContractUnit(v);
                  setBetCount(1);
                }}
                className="px-2 py-0.5 rounded-md bg-[#091129] border border-blue-900/60 hover:border-cyan-400 text-[10px] text-slate-300 font-mono shrink-0 cursor-pointer"
              >
                {v === 1 ? 'Min ₹1' : `₹${v}`}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const maxCount = Math.max(1, Math.floor(userBalance / contractUnit));
                setBetCount(maxCount);
              }}
              className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-[10px] text-amber-300 font-bold shrink-0 hover:bg-amber-500/30 cursor-pointer"
            >
              Max Bet
            </button>
          </div>

          {/* Total Calculation & Projected Payout */}
          <div className="p-2.5 rounded-xl bg-[#091129] border border-cyan-500/30 font-bold space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Total Bet Amount:</span>
              <span className="text-base font-black font-mono text-cyan-300 tabular-nums">
                ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-blue-950/70">
              <span className="text-slate-400">Potential Payout:</span>
              <span className="font-mono text-emerald-400 font-black tabular-nums">
                ₹{potentialPayout.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({multiplierPayout}X)
              </span>
            </div>
          </div>

          {/* Low balance warning */}
          {totalAmount > userBalance && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-amber-300 text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Insufficient balance</span>
              </div>
              {onOpenWallet && (
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[11px] shadow-sm transition active:scale-95 shrink-0 cursor-pointer"
                >
                  Deposit Now
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-rose-400 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Pre-sale Rules Agreement */}
          <label className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-400 pb-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreedPreSale}
              onChange={(e) => setAgreedPreSale(e.target.checked)}
              className="rounded text-cyan-500 focus:ring-0 bg-[#091129] border-slate-700 cursor-pointer"
            />
            <span>
              I agree to the{' '}
              <span className="text-cyan-400 underline font-semibold">PRE-SALE RULES</span>
            </span>
          </label>
        </div>

        {/* Sticky Actions Footer */}
        <div className="shrink-0 bg-[#080f24] border-t border-blue-900/60 p-3 pb-5 sm:pb-3 shadow-2xl flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition active:scale-95 shrink-0 cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handlePlace}
            disabled={submitting || isFreeze || totalAmount > userBalance}
            className={`flex-1 py-3 px-4 rounded-xl font-black text-sm shadow-lg transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed ${
              isFreeze || totalAmount > userBalance
                ? 'bg-slate-700 text-slate-400'
                : 'bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-black shadow-[0_0_20px_rgba(34,211,238,0.4)]'
            }`}
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Placing Bet...</span>
              </>
            ) : isFreeze ? (
              <span>Round Frozen ({remainingSeconds}s)</span>
            ) : (
              <span>
                Total ₹{totalAmount.toLocaleString('en-IN')} • Confirm
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
