import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  UserPlus,
  Users,
  BookOpen,
  Scale,
  Gavel,
  Lock,
  Unlock,
  Plus,
  Minus,
  CheckCircle2,
  AlertCircle,
  X,
  RotateCcw,
  Radio,
  ArrowRightLeft,
  KeyRound,
  Activity,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import {
  exchangeEngine,
  getCreatableRoles,
  getLedgerBadgeMeta,
  getRoleLabel,
} from '../services/exchangeEngine';
import {
  AccountStatus,
  ExchangeBet,
  HierarchyAccount,
  HierarchyRole,
  LedgerEntryType,
} from '../types/exchange';

interface HierarchyManagerViewProps {
  onBack: () => void;
  onOpenCricket: () => void;
}

type MgrTab = 'IDS' | 'TICKER' | 'SETTLE' | 'LEDGER' | 'LENADENA';
type TickerFilter = 'ALL' | ExchangeBet['status'];

interface PinActionRequest {
  title: string;
  subtitle: string;
  confirmLabel: string;
  confirmTone: 'rose' | 'amber' | 'sky' | 'purple';
  onConfirm: (pin: string) => { success: boolean; message: string };
}

function getDefaultLimits(role: HierarchyRole): { exp: string; maxBet: string } {
  switch (role) {
    case 'SUPER':
      return { exp: '250000', maxBet: '100000' };
    case 'MASTER':
      return { exp: '100000', maxBet: '50000' };
    case 'AGENT':
      return { exp: '50000', maxBet: '25000' };
    default:
      return { exp: '25000', maxBet: '10000' };
  }
}

function getSideBadgeCls(side: ExchangeBet['side']): string {
  switch (side) {
    case 'BACK':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    case 'LAY':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'YES':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    default:
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }
}

function getBetStatusCls(status: ExchangeBet['status']): string {
  switch (status) {
    case 'WON':
      return 'bg-emerald-500/20 text-emerald-300';
    case 'LOST':
      return 'bg-rose-500/20 text-rose-300';
    case 'VOID':
      return 'bg-slate-600/40 text-slate-300';
    default:
      return 'bg-cyan-500/20 text-cyan-300';
  }
}

export const HierarchyManagerView: React.FC<HierarchyManagerViewProps> = ({
  onBack,
  onOpenCricket,
}) => {
  const [, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<MgrTab>('IDS');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPinChangeModal, setShowPinChangeModal] = useState(false);
  const [pinAction, setPinAction] = useState<PinActionRequest | null>(null);
  const [pinActionValue, setPinActionValue] = useState('');

  const [transferModal, setTransferModal] = useState<{
    child: HierarchyAccount;
    direction: 'DEPOSIT' | 'WITHDRAW';
  } | null>(null);
  const [transferAmount, setTransferAmount] = useState('1000');
  const [transferPin, setTransferPin] = useState('');

  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | LedgerEntryType>('ALL');
  const [tickerFilter, setTickerFilter] = useState<TickerFilter>('ALL');
  const [fancyResultInputs, setFancyResultInputs] = useState<Record<string, string>>({});
  const [matchMaxBetInputs, setMatchMaxBetInputs] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  // Create ID form state
  const [newRole, setNewRole] = useState<HierarchyRole>('USER');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newPoints, setNewPoints] = useState('5000');
  const [newShare, setNewShare] = useState('20');
  const [newComm, setNewComm] = useState('1.5');
  const [newExposureLimit, setNewExposureLimit] = useState('25000');
  const [newMaxBetLimit, setNewMaxBetLimit] = useState('10000');
  const [newCreatePin, setNewCreatePin] = useState('');

  // Change PIN form state
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [nextPinInput, setNextPinInput] = useState('');

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = exchangeEngine.subscribe(() => setTick((t) => t + 1));
    return () => {
      unsub();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  const activeAccount = exchangeEngine.getActiveAccount();
  const creatableRoles = getCreatableRoles(activeAccount.role);
  const directChildren = exchangeEngine.getDirectChildren(activeAccount.id);
  const lenaDenaRows = exchangeEngine.getLenaDenaReport(activeAccount.id);
  const ledgerRows = exchangeEngine
    .getLedgerForAccount(activeAccount.id)
    .filter((e) => ledgerFilter === 'ALL' || e.type === ledgerFilter);
  const allTickerBets = exchangeEngine.getBetsForAccount(activeAccount.id);
  const tickerBets = allTickerBets.filter(
    (b) => tickerFilter === 'ALL' || b.status === tickerFilter
  );

  const openCreateModal = () => {
    if (creatableRoles.length === 0) return;
    const defaultRole = creatableRoles[0];
    const limits = getDefaultLimits(defaultRole);
    setNewRole(defaultRole);
    setNewShare(
      String(
        defaultRole === 'USER'
          ? 0
          : Math.min(activeAccount.partnershipPercent, Math.max(0, activeAccount.partnershipPercent - 20))
      )
    );
    setNewComm(defaultRole === 'USER' ? '0' : '1.5');
    setNewExposureLimit(limits.exp);
    setNewMaxBetLimit(limits.maxBet);
    setNewCreatePin('');
    setNewPassword('');
    setShowCreateModal(true);
  };

  const handleRoleChange = (role: HierarchyRole) => {
    setNewRole(role);
    const limits = getDefaultLimits(role);
    setNewExposureLimit(limits.exp);
    setNewMaxBetLimit(limits.maxBet);
    if (role === 'USER') {
      setNewShare('0');
      setNewComm('0');
    } else {
      setNewShare(
        String(Math.min(activeAccount.partnershipPercent, Math.max(0, activeAccount.partnershipPercent - 20)))
      );
      setNewComm('1.5');
    }
  };

  const handleCreateId = () => {
    const res = exchangeEngine.createChildAccount({
      parentId: activeAccount.id,
      role: newRole,
      username: newUsername,
      password: newPassword,
      displayName: newName,
      openingPoints: Number(newPoints) || 0,
      partnershipPercent: Number(newShare) || 0,
      commissionPercent: Number(newComm) || 0,
      exposureLimit: Number(newExposureLimit) || 0,
      maxBetLimit: Number(newMaxBetLimit) || 0,
      transactionPin: newCreatePin,
    });
    showToast(res.message, res.success ? 'ok' : 'err');
    if (res.success) {
      setShowCreateModal(false);
      setNewUsername('');
      setNewPassword('');
      setNewName('');
      setNewCreatePin('');
    }
  };

  const handleTransfer = () => {
    if (!transferModal) return;
    const res = exchangeEngine.transferPoints({
      parentId: activeAccount.id,
      childId: transferModal.child.id,
      amount: Number(transferAmount) || 0,
      direction: transferModal.direction,
      transactionPin: transferPin,
    });
    showToast(res.message, res.success ? 'ok' : 'err');
    if (res.success) {
      setTransferModal(null);
      setTransferAmount('1000');
      setTransferPin('');
    }
  };

  const handleChangePin = () => {
    const res = exchangeEngine.updateTransactionPin(
      activeAccount.id,
      currentPinInput,
      nextPinInput
    );
    showToast(res.message, res.success ? 'ok' : 'err');
    if (res.success) {
      setShowPinChangeModal(false);
      setCurrentPinInput('');
      setNextPinInput('');
    }
  };

  const requestStatusChange = (child: HierarchyAccount, nextStatus: AccountStatus) => {
    const isBetToggle = nextStatus === 'BET_LOCKED' || child.status === 'BET_LOCKED';
    const label =
      nextStatus === 'BET_LOCKED'
        ? 'Bet Lock'
        : nextStatus === 'SUSPENDED'
          ? 'Full Lock'
          : isBetToggle
            ? 'Remove Bet Lock'
            : 'Unlock ID';

    setPinActionValue('');
    setPinAction({
      title: `${label} — @${child.username}`,
      subtitle:
        nextStatus === 'BET_LOCKED'
          ? 'Is ID se koi nayi bet nahi lagegi, par login active rahega.'
          : nextStatus === 'SUSPENDED'
            ? 'Ye ID poori tarah suspend ho jayegi aur bets band rahengi.'
            : 'Is ID ko dubara ACTIVE karne ke liye Master PIN dalein.',
      confirmLabel: `Confirm ${label}`,
      confirmTone:
        nextStatus === 'SUSPENDED' ? 'rose' : nextStatus === 'BET_LOCKED' ? 'amber' : 'sky',
      onConfirm: (pin) =>
        exchangeEngine.setAccountStatus(activeAccount.id, child.id, nextStatus, pin),
    });
  };

  const executePinAction = () => {
    if (!pinAction) return;
    const res = pinAction.onConfirm(pinActionValue);
    showToast(res.message, res.success ? 'ok' : 'err');
    if (res.success) {
      setPinAction(null);
      setPinActionValue('');
    }
  };

  return (
    <div className="min-h-screen bg-[#070c18] text-slate-100 pb-24">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[140] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xl max-w-[92vw] ${
            toast.type === 'ok'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-rose-500 text-white'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="truncate">{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0b1328]/95 backdrop-blur-md border-b border-amber-500/20 px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-full bg-[#101c3a] border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
          aria-label="Back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <div className="text-[13px] font-black font-display text-white truncate">
            ID Hierarchy &amp; Ledger
          </div>
          <div className="text-[9.5px] font-mono text-amber-300 uppercase">
            {getRoleLabel(activeAccount.role)} • @{activeAccount.username}
          </div>
        </div>

        <button
          onClick={onOpenCricket}
          className="h-8 px-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Radio className="w-3 h-3" />
          <span>Odds</span>
        </button>
      </header>

      <div className="p-3 space-y-3">
        {/* Role Switcher Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-auto">
          {exchangeEngine.accounts.map((acc) => {
            const active = acc.id === activeAccount.id;
            return (
              <button
                key={acc.id}
                onClick={() => exchangeEngine.switchActiveAccount(acc.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-mono font-bold shrink-0 border transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 border-amber-300'
                    : 'bg-[#0b1328] border-white/10 text-slate-300'
                }`}
              >
                @{acc.username}
              </button>
            );
          })}
        </div>

        {/* Account Summary Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#121f3f] to-[#0a1226] border border-amber-500/25 p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-black text-white truncate">{activeAccount.displayName}</div>
              <div className="text-[10.5px] font-mono text-slate-400">
                Share: <span className="text-cyan-300">{activeAccount.partnershipPercent}%</span> • Comm:{' '}
                <span className="text-amber-300">{activeAccount.commissionPercent}%</span>
              </div>
              <div className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                Exp Limit:{' '}
                <span className="text-slate-300">
                  {activeAccount.exposureLimit === 0
                    ? 'Unlimited'
                    : Math.round(activeAccount.exposureLimit).toLocaleString('en-IN')}
                </span>{' '}
                • Max Bet:{' '}
                <span className="text-slate-300">
                  {activeAccount.maxBetLimit === 0
                    ? 'Unlimited'
                    : Math.round(activeAccount.maxBetLimit).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              {creatableRoles.length > 0 && (
                <button
                  onClick={openCreateModal}
                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 text-[10.5px] font-black flex items-center gap-1 active:scale-95 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create ID</span>
                </button>
              )}
              <button
                onClick={() => {
                  setCurrentPinInput('');
                  setNextPinInput('');
                  setShowPinChangeModal(true);
                }}
                className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[9.5px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3 h-3" />
                <span>Change PIN</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.06] text-center">
            <div>
              <div className="text-[9px] font-mono text-slate-400 uppercase">Credit</div>
              <div className="text-[11.5px] font-black font-mono text-white tabular-nums">
                {Math.round(activeAccount.creditReference).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-slate-400 uppercase">Free</div>
              <div className="text-[11.5px] font-black font-mono text-emerald-400 tabular-nums">
                {Math.round(activeAccount.balance).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-slate-400 uppercase">P/L</div>
              <div
                className={`text-[11.5px] font-black font-mono tabular-nums ${
                  activeAccount.settledPL >= 0 ? 'text-cyan-300' : 'text-rose-400'
                }`}
              >
                {activeAccount.settledPL >= 0 ? '+' : ''}
                {Math.round(activeAccount.settledPL).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-slate-400 uppercase">Comm</div>
              <div className="text-[11.5px] font-black font-mono text-amber-300 tabular-nums">
                +{Math.round(activeAccount.commissionEarned).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        {/* Sub-Tabs (5 compact tabs for 430px shell) */}
        <div className="grid grid-cols-5 gap-1">
          {[
            { id: 'IDS' as MgrTab, label: 'IDs', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'TICKER' as MgrTab, label: 'Ticker', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'SETTLE' as MgrTab, label: 'Settle', icon: <Gavel className="w-3.5 h-3.5" /> },
            { id: 'LEDGER' as MgrTab, label: 'Ledger', icon: <BookOpen className="w-3.5 h-3.5" /> },
            { id: 'LENADENA' as MgrTab, label: 'Hisab', icon: <Scale className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`py-2 px-0.5 rounded-xl text-[10px] font-black flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-gradient-to-r from-[#38bdf8] to-[#2dd4bf] text-[#070d1e]'
                  : 'bg-[#0b1328] border border-white/10 text-slate-300'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: DOWNLINE IDS */}
        {activeTab === 'IDS' && (
          <div className="space-y-2.5">
            {activeAccount.role === 'USER' ? (
              <div className="rounded-2xl bg-[#0b1328] border border-white/10 p-5 text-center space-y-2">
                <p className="text-xs text-slate-300">
                  Client / User ID downline create nahi kar sakti. Upar se <b>@owner</b>, <b>@super1</b>, <b>@master1</b>, ya <b>@agent1</b> switch karein.
                </p>
              </div>
            ) : directChildren.length === 0 ? (
              <div className="rounded-2xl bg-[#0b1328] border border-white/10 p-6 text-center text-xs text-slate-400">
                Abhi is ID ke niche koi downline ID nahi hai. Upar &ldquo;Create ID&rdquo; dabayein.
              </div>
            ) : (
              directChildren.map((child) => (
                <div
                  key={child.id}
                  className="rounded-2xl bg-[#0b1328] border border-blue-900/50 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] font-black text-white truncate">
                          {child.displayName}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                            child.status === 'ACTIVE'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : child.status === 'BET_LOCKED'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {child.status === 'BET_LOCKED' ? 'BET LOCK' : child.status}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        @{child.username} • {getRoleLabel(child.role)} • Share {child.partnershipPercent}% • Comm {child.commissionPercent}%
                      </div>
                      <div className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                        Exp Limit:{' '}
                        {child.exposureLimit === 0
                          ? '∞'
                          : Math.round(child.exposureLimit).toLocaleString('en-IN')}{' '}
                        • Max Bet:{' '}
                        {child.maxBetLimit === 0
                          ? '∞'
                          : Math.round(child.maxBetLimit).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      onClick={() => exchangeEngine.switchActiveAccount(child.id)}
                      className="px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Login</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#070c1a] p-2 text-center font-mono">
                    <div>
                      <div className="text-[9px] text-slate-400">FREE</div>
                      <div className="text-xs font-bold text-emerald-400 tabular-nums">
                        {Math.round(child.balance).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">EXPOSURE</div>
                      <div className="text-xs font-bold text-rose-400 tabular-nums">
                        {Math.round(child.exposure).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">P/L</div>
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          child.settledPL >= 0 ? 'text-cyan-300' : 'text-rose-400'
                        }`}
                      >
                        {child.settledPL >= 0 ? '+' : ''}
                        {Math.round(child.settledPL).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      onClick={() => {
                        setTransferPin('');
                        setTransferModal({ child, direction: 'DEPOSIT' });
                      }}
                      className="py-1.5 px-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Deposit</span>
                    </button>
                    <button
                      onClick={() => {
                        setTransferPin('');
                        setTransferModal({ child, direction: 'WITHDRAW' });
                      }}
                      className="py-1.5 px-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                      <span>WD</span>
                    </button>
                    <button
                      onClick={() =>
                        requestStatusChange(
                          child,
                          child.status === 'BET_LOCKED' ? 'ACTIVE' : 'BET_LOCKED'
                        )
                      }
                      className={`py-1.5 px-1 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
                        child.status === 'BET_LOCKED'
                          ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                          : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                      }`}
                    >
                      {child.status === 'BET_LOCKED' ? (
                        <>
                          <ShieldCheck className="w-3 h-3" />
                          <span>Un-Bet</span>
                        </>
                      ) : (
                        <>
                          <Ban className="w-3 h-3" />
                          <span>BetLock</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() =>
                        requestStatusChange(
                          child,
                          child.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED'
                        )
                      }
                      className={`py-1.5 px-1 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
                        child.status === 'SUSPENDED'
                          ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                          : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                      }`}
                    >
                      {child.status === 'SUSPENDED' ? (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Unlock</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: LIVE BET TICKER */}
        {activeTab === 'TICKER' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0b1328] border border-cyan-500/25 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                <span>Live Bet Ticker</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {allTickerBets.filter((b) => b.status === 'OPEN').length} Open / {allTickerBets.length} Total
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {(['ALL', 'OPEN', 'WON', 'LOST'] as TickerFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setTickerFilter(f)}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-mono font-bold cursor-pointer ${
                    tickerFilter === f
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-[#0b1328] border border-white/10 text-slate-300'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-[#0b1328] border border-blue-900/50 divide-y divide-white/[0.06]">
              {tickerBets.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 px-4">
                  Abhi is filter ke liye koi bet nahi hai. Cricket Odds me jaakar bet lagayein to yahan live dikhegi.
                </div>
              ) : (
                tickerBets.map((bet) => (
                  <div key={bet.id} className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[11px] font-mono font-black text-white truncate">
                          @{bet.username}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-black shrink-0 ${getSideBadgeCls(
                            bet.side
                          )}`}
                        >
                          {bet.side}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${getBetStatusCls(
                            bet.status
                          )}`}
                        >
                          {bet.status}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-mono text-slate-500 shrink-0">
                        {new Date(bet.createdAt).toLocaleTimeString('en-IN')}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-200 leading-snug">
                      <span className="font-bold text-white">{bet.selectionName}</span>{' '}
                      <span className="text-slate-400">• {bet.matchTitle}</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#070c1a] px-2 py-1.5 font-mono text-[10px]">
                      <div>
                        <div className="text-[8.5px] text-slate-500">ODDS</div>
                        <div className="text-white font-bold">{bet.odds}</div>
                      </div>
                      <div>
                        <div className="text-[8.5px] text-slate-500">STAKE</div>
                        <div className="text-cyan-300 font-bold tabular-nums">
                          {Math.round(bet.stake).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[8.5px] text-slate-500">LIAB</div>
                        <div className="text-amber-300 font-bold tabular-nums">
                          {Math.round(bet.liability).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[8.5px] text-slate-500">
                          {bet.status === 'OPEN' ? 'EST WIN' : 'P/L'}
                        </div>
                        <div
                          className={`font-black tabular-nums ${
                            bet.status === 'OPEN'
                              ? 'text-slate-200'
                              : bet.settledPL >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                          }`}
                        >
                          {bet.status === 'OPEN'
                            ? `+${Math.round(bet.potentialProfit).toLocaleString('en-IN')}`
                            : `${bet.settledPL >= 0 ? '+' : ''}${Math.round(
                                bet.settledPL
                              ).toLocaleString('en-IN')}`}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: ODDS CONTROL, BOOK & RESULT SETTLEMENT */}
        {activeTab === 'SETTLE' && (
          <div className="space-y-3">
            {/* Global Odds Feed & Bet Delay Settings (Owner only editable) */}
            <div className="rounded-2xl bg-[#0b1328] border border-cyan-500/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-white">Odds API &amp; Anti-Cheat</span>
                {activeAccount.role === 'OWNER' && (
                  <button
                    onClick={() => {
                      exchangeEngine.resetDemoData();
                      showToast('Demo hierarchy & matches reset', 'ok');
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Demo</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-[#070c1a] rounded-xl p-2 border border-white/[0.06]">
                  <div className="text-[9.5px] font-mono text-slate-400">BET DELAY (SEC)</div>
                  <div className="flex items-center gap-2 mt-1">
                    {[0, 3, 5].map((sec) => (
                      <button
                        key={sec}
                        disabled={activeAccount.role !== 'OWNER'}
                        onClick={() => exchangeEngine.updateConfig({ betDelaySeconds: sec })}
                        className={`flex-1 py-1 rounded-lg font-mono font-bold text-[10.5px] cursor-pointer disabled:opacity-50 ${
                          exchangeEngine.config.betDelaySeconds === sec
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-[#070c1a] rounded-xl p-2 border border-white/[0.06]">
                  <div className="text-[9.5px] font-mono text-slate-400">WICKET LOCK</div>
                  <button
                    disabled={activeAccount.role !== 'OWNER'}
                    onClick={() =>
                      exchangeEngine.updateConfig({
                        autoSuspendOnWicket: !exchangeEngine.config.autoSuspendOnWicket,
                      })
                    }
                    className={`w-full mt-1 py-1 rounded-lg font-mono font-bold text-[10.5px] cursor-pointer disabled:opacity-50 ${
                      exchangeEngine.config.autoSuspendOnWicket
                        ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {exchangeEngine.config.autoSuspendOnWicket ? 'AUTO ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            {/* Per-Match Position Book & Owner Settlement */}
            {exchangeEngine.matches.map((m) => {
              const book = exchangeEngine.calculateMatchBook(activeAccount.id, m.id);
              const openCount = exchangeEngine.bets.filter(
                (b) => b.matchId === m.id && b.status === 'OPEN'
              ).length;
              const matchMaxInput =
                matchMaxBetInputs[m.id] !== undefined
                  ? matchMaxBetInputs[m.id]
                  : String(m.maxBetLimit);

              return (
                <div
                  key={m.id}
                  className="rounded-2xl bg-[#0b1328] border border-blue-900/50 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{m.title}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {m.scoreLine} • {openCount} Open • Max:{' '}
                        {m.maxBetLimit === 0
                          ? '∞'
                          : Math.round(m.maxBetLimit).toLocaleString('en-IN')}
                      </div>
                    </div>
                    {activeAccount.role === 'OWNER' && m.status !== 'SETTLED' && (
                      <button
                        onClick={() => exchangeEngine.toggleMatchStatus(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer shrink-0 ${
                          m.status === 'LIVE'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {m.status === 'LIVE' ? 'Suspend' : 'Resume'}
                      </button>
                    )}
                  </div>

                  {/* Live Share Book */}
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                    {book.map((b) => (
                      <div
                        key={b.runnerId}
                        className="rounded-xl bg-[#070c1a] border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between"
                      >
                        <span className="text-slate-300 font-bold">{b.runnerName}</span>
                        <span
                          className={`font-black tabular-nums ${
                            b.netPosition >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {b.netPosition >= 0 ? '+' : ''}
                          {Math.round(b.netPosition).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Owner Max Bet & Settle Controls */}
                  {activeAccount.role === 'OWNER' && m.status !== 'SETTLED' && (
                    <div className="space-y-2 pt-1.5 border-t border-white/[0.06]">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          Match Max Bet
                        </span>
                        <input
                          type="number"
                          value={matchMaxInput}
                          onChange={(e) =>
                            setMatchMaxBetInputs((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-0 bg-[#070c1a] border border-cyan-500/35 rounded-lg px-2 py-1 text-[11px] font-mono text-white outline-none"
                        />
                        <button
                          onClick={() => {
                            const res = exchangeEngine.updateMatchMaxBet(
                              m.id,
                              Number(matchMaxInput) || 0
                            );
                            showToast(res.message, res.success ? 'ok' : 'err');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </div>

                      <div className="text-[10px] font-mono text-amber-300 uppercase">
                        Declare Match Winner (PIN Protected)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {m.runners.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => {
                              setPinActionValue('');
                              setPinAction({
                                title: `Settle ${m.title}`,
                                subtitle: `${r.name} ko winner declare karne ke liye Owner Master PIN dalein.`,
                                confirmLabel: `${r.shortName} Wins — Settle`,
                                confirmTone: 'amber',
                                onConfirm: (pin) =>
                                  exchangeEngine.settleMatchOdds(
                                    m.id,
                                    r.id,
                                    activeAccount.id,
                                    pin
                                  ),
                              });
                            }}
                            className="py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10.5px] font-black cursor-pointer active:scale-95"
                          >
                            {r.shortName} Wins
                          </button>
                        ))}
                      </div>

                      {m.fancyMarkets.map((f) =>
                        f.status === 'SETTLED' ? null : (
                          <div key={f.id} className="flex items-center gap-1.5 pt-1">
                            <span className="text-[10px] text-slate-300 truncate flex-1">
                              {f.title}
                            </span>
                            <input
                              type="number"
                              placeholder="Runs"
                              value={fancyResultInputs[f.id] || ''}
                              onChange={(e) =>
                                setFancyResultInputs((prev) => ({
                                  ...prev,
                                  [f.id]: e.target.value,
                                }))
                              }
                              className="w-16 bg-[#070c1a] border border-purple-500/40 rounded-lg px-2 py-1 text-[11px] font-mono text-white outline-none"
                            />
                            <button
                              onClick={() => {
                                const val = Number(fancyResultInputs[f.id]);
                                if (
                                  fancyResultInputs[f.id] === undefined ||
                                  fancyResultInputs[f.id].trim() === '' ||
                                  !Number.isFinite(val)
                                ) {
                                  showToast('Final runs enter karein', 'err');
                                  return;
                                }
                                setPinActionValue('');
                                setPinAction({
                                  title: `Settle ${f.title}`,
                                  subtitle: `Result ${val} runs par fancy bets settle karne ke liye Owner Master PIN dalein.`,
                                  confirmLabel: `Settle @ ${val}`,
                                  confirmTone: 'purple',
                                  onConfirm: (pin) =>
                                    exchangeEngine.settleFancyMarket(
                                      m.id,
                                      f.id,
                                      val,
                                      activeAccount.id,
                                      pin
                                    ),
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-purple-500/30 border border-purple-400/50 text-purple-200 text-[10px] font-bold cursor-pointer"
                            >
                              Settle
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {m.status === 'SETTLED' && (
                    <div className="text-[10.5px] font-mono text-emerald-300">
                      Settled • Winner: {m.runners.find((r) => r.id === m.winnerRunnerId)?.name}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: DOUBLE-ENTRY LEDGER */}
        {activeTab === 'LEDGER' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-auto">
              {(
                [
                  'ALL',
                  'CREDIT_IN',
                  'CREDIT_OUT',
                  'BET_LOCK',
                  'BET_WIN',
                  'BET_LOSS',
                  'SHARE_PL',
                  'COMMISSION',
                ] as const
              ).map((f) => (
                <button
                  key={f}
                  onClick={() => setLedgerFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold shrink-0 cursor-pointer ${
                    ledgerFilter === f
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-[#0b1328] border border-white/10 text-slate-300'
                  }`}
                >
                  {f === 'ALL' ? 'ALL' : f.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-[#0b1328] border border-blue-900/50 divide-y divide-white/[0.06]">
              {ledgerRows.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Is filter ke liye koi ledger entry nahi hai.
                </div>
              ) : (
                ledgerRows.map((entry) => {
                  const meta = getLedgerBadgeMeta(entry.type);
                  return (
                    <div key={entry.id} className="p-3 flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-white">
                            @{entry.accountUsername}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-300 leading-snug">
                          {entry.note}
                        </div>
                        <div className="text-[9.5px] font-mono text-slate-500">
                          {new Date(entry.createdAt).toLocaleTimeString('en-IN')} • Bal:{' '}
                          {Math.round(entry.balanceAfter).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div
                        className={`font-mono text-xs font-black shrink-0 tabular-nums ${
                          entry.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {entry.amount >= 0 ? '+' : ''}
                        {Math.round(entry.amount).toLocaleString('en-IN')}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 5: LENA-DENA (UP/DOWN SETTLEMENT SHEET) */}
        {activeTab === 'LENADENA' && (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-[#0b1328] border border-cyan-500/25 px-3 py-2 text-[11px] text-slate-300">
              <span className="text-emerald-400 font-bold">+ (Lena)</span> = Upline ko milega •{' '}
              <span className="text-rose-400 font-bold">- (Dena)</span> = Upline downline ko dega
            </div>

            <div className="rounded-2xl overflow-hidden border border-blue-900/50 bg-[#0b1328]">
              <div className="grid grid-cols-12 bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white text-[10.5px] font-bold px-3 py-2">
                <span className="col-span-4">ID / Role</span>
                <span className="col-span-3 text-right">Credit</span>
                <span className="col-span-2 text-right">Comm</span>
                <span className="col-span-3 text-right">Up/Down</span>
              </div>

              {lenaDenaRows.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Is account ke niche koi settlement row nahi hai.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] font-mono text-[11px]">
                  {lenaDenaRows.map((row) => (
                    <div
                      key={row.accountId}
                      className="grid grid-cols-12 items-center px-3 py-2.5"
                    >
                      <div className="col-span-4 min-w-0">
                        <div className="font-bold text-white truncate">@{row.username}</div>
                        <div className="text-[9.5px] text-slate-400">
                          {getRoleLabel(row.role)}
                        </div>
                      </div>
                      <div className="col-span-3 text-right text-slate-200 tabular-nums">
                        {Math.round(row.creditReference).toLocaleString('en-IN')}
                      </div>
                      <div className="col-span-2 text-right text-amber-300 tabular-nums">
                        {Math.round(row.commissionEarned).toLocaleString('en-IN')}
                      </div>
                      <div
                        className={`col-span-3 text-right font-black tabular-nums ${
                          row.netUpDown >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.netUpDown >= 0 ? '+' : ''}
                        {Math.round(row.netUpDown).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* CREATE CHILD ID MODAL */}
      {showCreateModal && creatableRoles.length > 0 && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-[390px] max-h-[88vh] overflow-y-auto bg-[#0b1430] border border-cyan-500/40 rounded-3xl p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Add Account / Create ID</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                  Account Type (Role)
                </label>
                <select
                  value={newRole}
                  onChange={(e) => handleRoleChange(e.target.value as HierarchyRole)}
                  className="w-full bg-[#070c1a] border border-cyan-500/40 rounded-xl px-3 py-2 text-white font-bold outline-none focus:border-cyan-300"
                >
                  {creatableRoles.map((r) => (
                    <option key={r} value={r}>
                      {getRoleLabel(r)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                    Username
                  </label>
                  <input
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="e.g. raj_dl01"
                    className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 4 chars"
                    className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                  Display Name
                </label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rajesh Kumar"
                  className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                  Opening Points (Max {Math.round(activeAccount.balance).toLocaleString('en-IN')})
                </label>
                <input
                  type="number"
                  value={newPoints}
                  onChange={(e) => setNewPoints(e.target.value)}
                  className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-emerald-300 font-mono font-bold outline-none focus:border-cyan-400"
                />
              </div>

              {newRole !== 'USER' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                      Share % (Max {activeAccount.partnershipPercent}%)
                    </label>
                    <input
                      type="number"
                      value={newShare}
                      onChange={(e) => setNewShare(e.target.value)}
                      className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-cyan-300 font-mono font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                      Commission %
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={newComm}
                      onChange={(e) => setNewComm(e.target.value)}
                      className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                    Exposure Limit
                  </label>
                  <input
                    type="number"
                    value={newExposureLimit}
                    onChange={(e) => setNewExposureLimit(e.target.value)}
                    className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-rose-300 font-mono font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                    Max Bet Limit
                  </label>
                  <input
                    type="number"
                    value={newMaxBetLimit}
                    onChange={(e) => setNewMaxBetLimit(e.target.value)}
                    className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-slate-200 font-mono font-bold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-mono text-amber-300 uppercase block mb-1">
                  Master PIN (Transaction Password)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={newCreatePin}
                  onChange={(e) => setNewCreatePin(e.target.value)}
                  placeholder="Default demo PIN: 1234"
                  className="w-full bg-[#070c1a] border border-amber-500/40 rounded-xl px-3 py-2 text-amber-200 font-mono outline-none focus:border-amber-300"
                />
              </div>

              <button
                onClick={handleCreateId}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs cursor-pointer"
              >
                Create {getRoleLabel(newRole)} &amp; Transfer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEPOSIT / WITHDRAW POINTS MODAL */}
      {transferModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTransferModal(null)}
        >
          <div
            className="w-full max-w-[360px] bg-[#0b1430] border border-cyan-500/40 rounded-3xl p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                {transferModal.direction === 'DEPOSIT' ? 'Deposit Points' : 'Withdraw Points'} — @
                {transferModal.child.username}
              </h3>
              <button
                onClick={() => setTransferModal(null)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px] font-mono text-slate-300 flex justify-between bg-[#070c1a] p-2.5 rounded-xl">
              <span>{transferModal.direction === 'DEPOSIT' ? 'Your Free:' : 'Child Free:'}</span>
              <span className="text-emerald-400 font-bold tabular-nums">
                {Math.round(
                  transferModal.direction === 'DEPOSIT'
                    ? activeAccount.balance
                    : transferModal.child.balance
                ).toLocaleString('en-IN')}{' '}
                pts
              </span>
            </div>

            <input
              type="number"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="w-full bg-[#070c1a] border border-cyan-500/40 rounded-xl px-3 py-2.5 text-lg font-mono font-black text-white outline-none"
            />

            <div>
              <label className="text-[10px] font-mono text-amber-300 uppercase block mb-1">
                Master PIN (Default: 1234)
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={transferPin}
                onChange={(e) => setTransferPin(e.target.value)}
                placeholder="Enter Master PIN"
                className="w-full bg-[#070c1a] border border-amber-500/40 rounded-xl px-3 py-2 text-sm font-mono text-amber-200 outline-none focus:border-amber-300"
              />
            </div>

            <button
              onClick={handleTransfer}
              className={`w-full py-2.5 rounded-xl font-black text-xs cursor-pointer ${
                transferModal.direction === 'DEPOSIT'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              Confirm {transferModal.direction === 'DEPOSIT' ? 'Deposit' : 'Withdraw'}
            </button>
          </div>
        </div>
      )}

      {/* REUSABLE MASTER PIN CONFIRM MODAL (Lock / BetLock / Settle) */}
      {pinAction && (
        <div
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPinAction(null)}
        >
          <div
            className="w-full max-w-[350px] bg-[#0b1430] border border-amber-500/40 rounded-3xl p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white truncate">{pinAction.title}</h3>
              <button
                onClick={() => setPinAction(null)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">{pinAction.subtitle}</p>

            <div>
              <label className="text-[10px] font-mono text-amber-300 uppercase block mb-1">
                Master PIN (Default: 1234)
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinActionValue}
                onChange={(e) => setPinActionValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') executePinAction();
                }}
                placeholder="Enter Master PIN"
                className="w-full bg-[#070c1a] border border-amber-500/40 rounded-xl px-3 py-2 text-sm font-mono text-amber-200 outline-none focus:border-amber-300"
              />
            </div>

            <button
              onClick={executePinAction}
              className={`w-full py-2.5 rounded-xl font-black text-xs cursor-pointer ${
                pinAction.confirmTone === 'rose'
                  ? 'bg-rose-500 text-white'
                  : pinAction.confirmTone === 'purple'
                    ? 'bg-purple-500 text-white'
                    : pinAction.confirmTone === 'sky'
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
              }`}
            >
              {pinAction.confirmLabel}
            </button>
          </div>
        </div>
      )}

      {/* CHANGE MASTER PIN MODAL */}
      {showPinChangeModal && (
        <div
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowPinChangeModal(false)}
        >
          <div
            className="w-full max-w-[350px] bg-[#0b1430] border border-amber-500/40 rounded-3xl p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                Change Master PIN — @{activeAccount.username}
              </h3>
              <button
                onClick={() => setShowPinChangeModal(false)}
                className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[10.5px] font-mono text-slate-400 bg-[#070c1a] rounded-xl px-3 py-2">
              Demo accounts ka default Master PIN <span className="text-amber-300 font-bold">1234</span> hai.
            </div>

            <div>
              <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                Current PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
                placeholder="Current PIN"
                className="w-full bg-[#070c1a] border border-blue-900/60 rounded-xl px-3 py-2 text-sm font-mono text-white outline-none focus:border-amber-300"
              />
            </div>

            <div>
              <label className="text-[10px] font-mono text-slate-400 uppercase block mb-1">
                New PIN (4–8 chars)
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={nextPinInput}
                onChange={(e) => setNextPinInput(e.target.value)}
                placeholder="New Master PIN"
                className="w-full bg-[#070c1a] border border-amber-500/40 rounded-xl px-3 py-2 text-sm font-mono text-amber-200 outline-none focus:border-amber-300"
              />
            </div>

            <button
              onClick={handleChangePin}
              className="w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
            >
              Update Master PIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
