import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Flame,
  Gem,
  Bomb,
  Volume2,
  VolumeX,
  Wallet,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';

function recordMiniStat(gameId: string, type: 'wager' | 'win' | 'loss', amount = 0) {
  try {
    const key = 'ggb_mini_game_stats_v1';
    const raw = window.localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : {};
    const cur = data[gameId] || { wagered: 0, payout: 0, rounds: 0, wins: 0, losses: 0 };
    if (type === 'wager') {
      cur.wagered = Math.round((cur.wagered + amount) * 100) / 100;
      cur.rounds += 1;
    } else if (type === 'win') {
      cur.payout = Math.round((cur.payout + amount) * 100) / 100;
      cur.wins += 1;
    } else {
      cur.losses += 1;
    }
    data[gameId] = cur;
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

/* ================= SHARED AUDIO ENGINE ================= */
let sharedMiniAudio: AudioContext | null = null;

function getMiniCtx(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!sharedMiniAudio) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedMiniAudio = new AC();
    }
    if (sharedMiniAudio.state === 'suspended') {
      sharedMiniAudio.resume().catch(() => {});
    }
    return sharedMiniAudio;
  } catch {
    return null;
  }
}

function playMiniTone(
  enabled: boolean,
  freq: number,
  dur = 0.08,
  type: OscillatorType = 'triangle',
  gainVal = 0.07,
  delay = 0
) {
  if (!enabled) return;
  const ctx = getMiniCtx();
  if (!ctx) return;
  try {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // ignore audio block
  }
}

const sfx = {
  chip: (on: boolean) => playMiniTone(on, 680, 0.045, 'triangle', 0.05),
  flip: (on: boolean) => {
    playMiniTone(on, 420, 0.045, 'sine', 0.05);
    playMiniTone(on, 640, 0.05, 'triangle', 0.04, 0.025);
  },
  win: (on: boolean) => {
    [523, 659, 784, 1046].forEach((f, i) => playMiniTone(on, f, 0.2, 'triangle', 0.085, i * 0.06));
  },
  lose: (on: boolean) => {
    playMiniTone(on, 240, 0.14, 'sine', 0.06);
    playMiniTone(on, 175, 0.2, 'triangle', 0.05, 0.08);
  },
  gem: (on: boolean) => {
    playMiniTone(on, 740, 0.09, 'sine', 0.07);
    playMiniTone(on, 1110, 0.14, 'triangle', 0.06, 0.04);
  },
  boom: (on: boolean) => {
    playMiniTone(on, 110, 0.28, 'sawtooth', 0.09);
    playMiniTone(on, 72, 0.34, 'triangle', 0.08, 0.04);
  },
  peg: (on: boolean, idx: number) => playMiniTone(on, 560 + (idx % 5) * 65, 0.032, 'sine', 0.035),
};

/* ================= SHARED DECK & CARD UI ================= */
type Suit = 'S' | 'H' | 'D' | 'C';

interface Card {
  rank: number; // 2..14 (14 = A)
  suit: Suit;
}

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_RED: Record<Suit, boolean> = { S: false, H: true, D: true, C: false };
const RANK_LABEL = (r: number) =>
  r === 14 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : String(r);

function createDeck(): Card[] {
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ rank, suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function fmtMoney(n: number): string {
  const isWhole = Math.abs(n - Math.round(n)) < 0.005;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  })}`;
}

const CHIPS = [10, 50, 100, 500, 1000];

const PlayingCardView: React.FC<{
  card?: Card | null;
  hidden?: boolean;
  highlight?: 'win' | 'gold' | 'none';
  size?: 'sm' | 'md' | 'lg';
}> = ({ card, hidden = false, highlight = 'none', size = 'md' }) => {
  const sizeCls =
    size === 'sm'
      ? 'w-11 h-16 text-xs rounded-lg'
      : size === 'lg'
        ? 'w-20 h-28 text-lg rounded-2xl'
        : 'w-14 h-20 text-sm rounded-xl';

  const ringCls =
    highlight === 'win'
      ? 'ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.65)]'
      : highlight === 'gold'
        ? 'ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]'
        : 'shadow-[0_10px_24px_rgba(0,0,0,0.45)]';

  if (hidden || !card) {
    return (
      <div
        className={`${sizeCls} ${ringCls} bg-gradient-to-br from-[#1e3a8a] via-[#172554] to-[#0f172a] border-2 border-amber-300/60 flex items-center justify-center relative overflow-hidden shrink-0`}
      >
        <div className="absolute inset-1 rounded-md border border-dashed border-amber-300/40" />
        <span className="text-amber-300/85 font-black text-lg">✦</span>
      </div>
    );
  }

  const isRed = SUIT_RED[card.suit];
  const colorCls = isRed ? 'text-rose-600' : 'text-slate-900';
  return (
    <div
      className={`${sizeCls} ${ringCls} bg-gradient-to-b from-white via-[#fafaf9] to-[#ede9fe] border border-slate-300 relative flex flex-col justify-between p-1.5 font-black shrink-0`}
    >
      <div className={`${colorCls} leading-none flex items-center gap-0.5 self-start`}>
        <span>{RANK_LABEL(card.rank)}</span>
        <span className="text-[0.8em]">{SUIT_SYMBOL[card.suit]}</span>
      </div>
      <div className={`${colorCls} text-[1.55em] leading-none text-center`}>
        {SUIT_SYMBOL[card.suit]}
      </div>
      <div className={`${colorCls} leading-none flex items-center gap-0.5 self-end rotate-180`}>
        <span>{RANK_LABEL(card.rank)}</span>
        <span className="text-[0.8em]">{SUIT_SYMBOL[card.suit]}</span>
      </div>
    </div>
  );
};

/* ================= SHARED MINI GAME SHELL ================= */
interface MiniGameShellProps {
  title: string;
  subtitle: string;
  accentGradient: string;
  userBalance: number;
  soundOn: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onOpenWallet: () => void;
  children: React.ReactNode;
}

const MiniGameShell: React.FC<MiniGameShellProps> = ({
  title,
  subtitle,
  accentGradient,
  userBalance,
  soundOn,
  onToggleSound,
  onBack,
  onOpenWallet,
  children,
}) => (
  <div className={`min-h-screen flex flex-col text-white select-none ${accentGradient}`}>
    <header className="sticky top-0 z-30 px-3 py-2.5 bg-black/35 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Lobby"
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition grid place-items-center shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[15px] font-black leading-none tracking-tight truncate">{title}</h1>
          <p className="text-[10px] font-bold text-amber-200/80 uppercase tracking-wider mt-0.5 truncate">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenWallet}
          className="h-8 px-2.5 rounded-full bg-black/45 border border-amber-300/40 flex items-center gap-1.5 text-xs font-black tabular-nums active:scale-95 transition"
        >
          <Wallet className="w-3.5 h-3.5 text-amber-300" />
          <span>{fmtMoney(userBalance)}</span>
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Toggle sound"
          className="w-8 h-8 rounded-full bg-white/10 grid place-items-center active:scale-95 transition"
        >
          {soundOn ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 opacity-60" />}
        </button>
      </div>
    </header>
    <main className="flex-1 px-3.5 py-4 flex flex-col gap-4 max-w-[430px] w-full mx-auto">
      {children}
    </main>
  </div>
);

const ChipBar: React.FC<{
  selected: number;
  disabled?: boolean;
  soundOn: boolean;
  onSelect: (v: number) => void;
}> = ({ selected, disabled = false, soundOn, onSelect }) => (
  <div className="grid grid-cols-5 gap-1.5">
    {CHIPS.map((c) => {
      const active = selected === c;
      return (
        <button
          key={c}
          type="button"
          disabled={disabled}
          onClick={() => {
            sfx.chip(soundOn);
            onSelect(c);
          }}
          className={`h-10 rounded-xl text-xs font-black tabular-nums border transition active:scale-95 disabled:opacity-50 ${
            active
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.5)]'
              : 'bg-black/35 text-slate-100 border-white/15 hover:border-amber-300/40'
          }`}
        >
          ₹{c >= 1000 ? `${c / 1000}K` : c}
        </button>
      );
    })}
  </div>
);

export interface MiniGameCommonProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
}

/* ============================================================================
   1. DRAGON vs TIGER (Fast 1-Card Showdown)
============================================================================ */
export const DragonTigerGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [betSide, setBetSide] = useState<'dragon' | 'tiger' | 'tie'>('dragon');
  const [soundOn, setSoundOn] = useState(true);
  const [dealing, setDealing] = useState(false);
  const [dragonCard, setDragonCard] = useState<Card | null>(null);
  const [tigerCard, setTigerCard] = useState<Card | null>(null);
  const [winner, setWinner] = useState<'dragon' | 'tiger' | 'tie' | null>(null);
  const [msg, setMsg] = useState('Dragon, Tiger ya Tie chuno aur Deal karo!');
  const [history, setHistory] = useState<Array<'D' | 'T' | 'E'>>(['D', 'T', 'D', 'D', 'E', 'T', 'D', 'T']);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const deal = () => {
    if (dealing) return;
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    setDealing(true);
    setWinner(null);
    setDragonCard(null);
    setTigerCard(null);
    setMsg('Cards flip ho rahe hain...');
    sfx.flip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('dragontiger', 'wager', chip);

    const deck = createDeck();
    const dCard = deck[0];
    const tCard = deck[1];

    timerRef.current = window.setTimeout(() => {
      setDragonCard(dCard);
      sfx.flip(soundOn);
      timerRef.current = window.setTimeout(() => {
        setTigerCard(tCard);
        const res: 'dragon' | 'tiger' | 'tie' =
          dCard.rank > tCard.rank ? 'dragon' : tCard.rank > dCard.rank ? 'tiger' : 'tie';
        setWinner(res);
        const sym: 'D' | 'T' | 'E' = res === 'dragon' ? 'D' : res === 'tiger' ? 'T' : 'E';
        setHistory((h) => [sym, ...h].slice(0, 12));

        if (res === betSide) {
          const mult = res === 'tie' ? 8 : 1.96;
          const payout = Math.round(chip * mult * 100) / 100;
          gameEngine.adjustUserBalance(payout);
          recordMiniStat('dragontiger', 'win', payout);
          sfx.win(soundOn);
          setMsg(`${res.toUpperCase()} JEETA! +${fmtMoney(payout)}`);
        } else {
          recordMiniStat('dragontiger', 'loss');
          sfx.lose(soundOn);
          setMsg(`${res.toUpperCase()} jeeta — Agli baar try karo!`);
        }
        setDealing(false);
      }, 360);
    }, 280);
  };

  return (
    <MiniGameShell
      title="Dragon vs Tiger"
      subtitle="Instant Duel · Tie 8×"
      accentGradient="bg-gradient-to-b from-[#3f0d16] via-[#1c0912] to-[#0a060b]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      {/* History Beads */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {history.map((h, i) => (
          <span
            key={i}
            className={`w-7 h-7 rounded-full text-[11px] font-black grid place-items-center shrink-0 border ${
              h === 'D'
                ? 'bg-rose-600/90 border-rose-300/60'
                : h === 'T'
                  ? 'bg-amber-500/90 border-amber-200/60 text-slate-950'
                  : 'bg-emerald-600/90 border-emerald-200/60'
            }`}
          >
            {h === 'E' ? '=' : h}
          </span>
        ))}
      </div>

      {/* Arena Table */}
      <div className="rounded-3xl bg-gradient-to-b from-[#551520]/80 to-[#240a10]/90 border border-amber-400/35 p-5 shadow-2xl">
        <div className="grid grid-cols-3 items-center justify-items-center gap-2">
          <div className="flex flex-col items-center gap-2">
            <span className="text-[11px] font-black tracking-widest text-rose-300 uppercase">Dragon</span>
            <PlayingCardView
              card={dragonCard}
              hidden={!dragonCard}
              highlight={winner === 'dragon' ? 'win' : 'none'}
              size="lg"
            />
          </div>
          <div className="w-11 h-11 rounded-full bg-black/50 border border-amber-300/50 grid place-items-center text-amber-300 font-black italic text-base">
            VS
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-[11px] font-black tracking-widest text-amber-300 uppercase">Tiger</span>
            <PlayingCardView
              card={tigerCard}
              hidden={!tigerCard}
              highlight={winner === 'tiger' ? 'win' : 'none'}
              size="lg"
            />
          </div>
        </div>
        <p className="mt-4 text-center text-xs font-bold text-amber-100 bg-black/35 rounded-xl py-2 px-3 border border-white/10">
          {msg}
        </p>
      </div>

      {/* Bet Zones */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'dragon' as const, label: 'DRAGON', mult: '1.96×', cls: 'from-rose-600 to-rose-800 border-rose-300/60' },
          { id: 'tie' as const, label: 'TIE', mult: '8.00×', cls: 'from-emerald-600 to-emerald-800 border-emerald-300/60' },
          { id: 'tiger' as const, label: 'TIGER', mult: '1.96×', cls: 'from-amber-500 to-orange-700 border-amber-200/70' },
        ].map((zone) => {
          const active = betSide === zone.id;
          return (
            <button
              key={zone.id}
              type="button"
              disabled={dealing}
              onClick={() => {
                sfx.chip(soundOn);
                setBetSide(zone.id);
              }}
              className={`rounded-2xl py-3.5 px-2 bg-gradient-to-b ${zone.cls} border-2 transition active:scale-95 ${
                active ? 'ring-2 ring-white scale-[1.03]' : 'opacity-75'
              }`}
            >
              <div className="text-xs font-black tracking-wider">{zone.label}</div>
              <div className="text-[11px] font-bold text-amber-100 mt-0.5">{zone.mult}</div>
            </button>
          );
        })}
      </div>

      <ChipBar selected={chip} disabled={dealing} soundOn={soundOn} onSelect={setChip} />

      <button
        type="button"
        disabled={dealing}
        onClick={deal}
        className="w-full h-13 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950 font-black text-base tracking-wide shadow-[0_10px_28px_rgba(250,204,21,0.38)] active:scale-[0.98] disabled:opacity-60 transition"
      >
        {dealing ? 'DEALING...' : `DEAL ${fmtMoney(chip)} ON ${betSide.toUpperCase()}`}
      </button>
    </MiniGameShell>
  );
};

/* ============================================================================
   2. ANDAR BAHAR (Real Alternating Deal)
============================================================================ */
export const AndarBaharGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [pick, setPick] = useState<'andar' | 'bahar'>('andar');
  const [soundOn, setSoundOn] = useState(true);
  const [dealing, setDealing] = useState(false);
  const [joker, setJoker] = useState<Card>({ rank: 7, suit: 'H' });
  const [andarPile, setAndarPile] = useState<Card[]>([]);
  const [baharPile, setBaharPile] = useState<Card[]>([]);
  const [winner, setWinner] = useState<'andar' | 'bahar' | null>(null);
  const [msg, setMsg] = useState('Andar (1.9×) ya Bahar (2.0×) chuno!');
  const intervalRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
  }, []);

  const startDeal = () => {
    if (dealing) return;
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    const deck = createDeck();
    const jCard = deck[0];
    setJoker(jCard);
    setAndarPile([]);
    setBaharPile([]);
    setWinner(null);
    setDealing(true);
    setMsg(`Joker: ${RANK_LABEL(jCard.rank)}${SUIT_SYMBOL[jCard.suit]} — Cards bant rahe hain...`);
    sfx.flip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('andarbahar', 'wager', chip);

    let idx = 1;
    let isAndar = true;
    intervalRef.current = window.setInterval(() => {
      const nextCard = deck[idx];
      idx += 1;
      sfx.flip(soundOn);
      if (isAndar) {
        setAndarPile((prev) => [...prev.slice(-4), nextCard]);
      } else {
        setBaharPile((prev) => [...prev.slice(-4), nextCard]);
      }

      if (nextCard.rank === jCard.rank || idx >= deck.length) {
        if (intervalRef.current) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        const winSide: 'andar' | 'bahar' = isAndar ? 'andar' : 'bahar';
        setWinner(winSide);
        if (winSide === pick) {
          const mult = winSide === 'andar' ? 1.9 : 2.0;
          const payout = Math.round(chip * mult * 100) / 100;
          gameEngine.adjustUserBalance(payout);
          recordMiniStat('andarbahar', 'win', payout);
          sfx.win(soundOn);
          setMsg(`${winSide.toUpperCase()} MATCH! +${fmtMoney(payout)}`);
        } else {
          recordMiniStat('andarbahar', 'loss');
          sfx.lose(soundOn);
          setMsg(`${winSide.toUpperCase()} par match hua — Next round!`);
        }
        setDealing(false);
        return;
      }
      isAndar = !isAndar;
    }, 240);
  };

  return (
    <MiniGameShell
      title="Andar Bahar"
      subtitle="Joker Match · Live Deal"
      accentGradient="bg-gradient-to-b from-[#0b3d35] via-[#072221] to-[#041012]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      <div className="rounded-3xl bg-black/35 border border-amber-300/30 p-4 space-y-4 shadow-2xl">
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[10px] font-black tracking-[0.2em] text-amber-300 uppercase">Joker Card</span>
          <PlayingCardView card={joker} highlight="gold" size="md" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className={`rounded-2xl p-3 border ${winner === 'andar' ? 'border-emerald-400 bg-emerald-500/20' : 'border-white/10 bg-white/5'} flex flex-col items-center gap-2 min-h-[112px]`}>
            <span className="text-[11px] font-black tracking-wider text-sky-300">ANDAR (1.9×)</span>
            <div className="flex items-center -space-x-6">
              {andarPile.length === 0 ? (
                <PlayingCardView hidden size="sm" />
              ) : (
                andarPile.map((c, i) => (
                  <PlayingCardView
                    key={`${c.rank}${c.suit}${i}`}
                    card={c}
                    size="sm"
                    highlight={winner === 'andar' && i === andarPile.length - 1 ? 'win' : 'none'}
                  />
                ))
              )}
            </div>
          </div>

          <div className={`rounded-2xl p-3 border ${winner === 'bahar' ? 'border-emerald-400 bg-emerald-500/20' : 'border-white/10 bg-white/5'} flex flex-col items-center gap-2 min-h-[112px]`}>
            <span className="text-[11px] font-black tracking-wider text-rose-300">BAHAR (2.0×)</span>
            <div className="flex items-center -space-x-6">
              {baharPile.length === 0 ? (
                <PlayingCardView hidden size="sm" />
              ) : (
                baharPile.map((c, i) => (
                  <PlayingCardView
                    key={`${c.rank}${c.suit}${i}`}
                    card={c}
                    size="sm"
                    highlight={winner === 'bahar' && i === baharPile.length - 1 ? 'win' : 'none'}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        <p className="text-center text-xs font-bold text-emerald-100 bg-black/35 rounded-xl py-2 px-3">
          {msg}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={dealing}
          onClick={() => { sfx.chip(soundOn); setPick('andar'); }}
          className={`rounded-2xl py-3.5 bg-gradient-to-b from-sky-500 to-blue-800 border-2 transition active:scale-95 ${
            pick === 'andar' ? 'border-white ring-2 ring-sky-300' : 'border-transparent opacity-70'
          }`}
        >
          <div className="text-sm font-black">ANDAR</div>
          <div className="text-[11px] font-bold text-sky-100">Pays 1.90×</div>
        </button>
        <button
          type="button"
          disabled={dealing}
          onClick={() => { sfx.chip(soundOn); setPick('bahar'); }}
          className={`rounded-2xl py-3.5 bg-gradient-to-b from-rose-500 to-red-800 border-2 transition active:scale-95 ${
            pick === 'bahar' ? 'border-white ring-2 ring-rose-300' : 'border-transparent opacity-70'
          }`}
        >
          <div className="text-sm font-black">BAHAR</div>
          <div className="text-[11px] font-bold text-rose-100">Pays 2.00×</div>
        </button>
      </div>

      <ChipBar selected={chip} disabled={dealing} soundOn={soundOn} onSelect={setChip} />

      <button
        type="button"
        disabled={dealing}
        onClick={startDeal}
        className="w-full h-13 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(52,211,153,0.35)] active:scale-[0.98] disabled:opacity-60 transition"
      >
        {dealing ? 'DEALING CARDS...' : `PLAY ${fmtMoney(chip)} ON ${pick.toUpperCase()}`}
      </button>
    </MiniGameShell>
  );
};

/* ============================================================================
   3. TEEN PATTI (Real 3-Card Hand Ranking Showdown)
============================================================================ */
interface PattiEval {
  rank: number; // 6 Trail, 5 Pure Seq, 4 Seq, 3 Color, 2 Pair, 1 High
  label: string;
  mult: number;
  score: number;
}

function evalTeenPatti(cards: Card[]): PattiEval {
  const sorted = [...cards].map((c) => c.rank).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits[0] === suits[1] && suits[1] === suits[2];
  const isTrail = sorted[0] === sorted[1] && sorted[1] === sorted[2];
  const isNormalSeq = sorted[0] - 1 === sorted[1] && sorted[1] - 1 === sorted[2];
  const isA23 = sorted[0] === 14 && sorted[1] === 3 && sorted[2] === 2;
  const isSeq = isNormalSeq || isA23;
  const isPair = sorted[0] === sorted[1] || sorted[1] === sorted[2] || sorted[0] === sorted[2];
  const tieScore = sorted[0] * 10000 + sorted[1] * 100 + sorted[2];

  if (isTrail) return { rank: 6, label: 'TRAIL (Trio)', mult: 5, score: 6e6 + tieScore };
  if (isSeq && isFlush) return { rank: 5, label: 'PURE SEQUENCE', mult: 4, score: 5e6 + tieScore };
  if (isSeq) return { rank: 4, label: 'SEQUENCE', mult: 3, score: 4e6 + tieScore };
  if (isFlush) return { rank: 3, label: 'COLOR (Flush)', mult: 2.5, score: 3e6 + tieScore };
  if (isPair) {
    const pairRank = sorted[0] === sorted[1] ? sorted[0] : sorted[1];
    return { rank: 2, label: 'PAIR', mult: 2, score: 2e6 + pairRank * 1000 + tieScore };
  }
  return { rank: 1, label: 'HIGH CARD', mult: 1.9, score: 1e6 + tieScore };
}

export const TeenPattiGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [soundOn, setSoundOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [playerHand, setPlayerHand] = useState<Card[] | null>(null);
  const [dealerHand, setDealerHand] = useState<Card[] | null>(null);
  const [revealDealer, setRevealDealer] = useState(false);
  const [status, setStatus] = useState('3-Card Showdown vs Dealer — Trail 5×!');
  const [result, setResult] = useState<'win' | 'loss' | 'tie' | null>(null);
  const tRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (tRef.current) window.clearTimeout(tRef.current);
  }, []);

  const playRound = () => {
    if (busy) return;
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    const deck = createDeck();
    const pHand = deck.slice(0, 3);
    const dHand = deck.slice(3, 6);
    setBusy(true);
    setRevealDealer(false);
    setResult(null);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setStatus('Showdown ho raha hai...');
    sfx.flip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('teenpatti', 'wager', chip);

    tRef.current = window.setTimeout(() => {
      setRevealDealer(true);
      sfx.flip(soundOn);
      const pe = evalTeenPatti(pHand);
      const de = evalTeenPatti(dHand);
      if (pe.score > de.score) {
        const payout = Math.round(chip * pe.mult * 100) / 100;
        gameEngine.adjustUserBalance(payout);
        recordMiniStat('teenpatti', 'win', payout);
        sfx.win(soundOn);
        setResult('win');
        setStatus(`JEET! ${pe.label} (${pe.mult}×) → +${fmtMoney(payout)}`);
      } else if (pe.score === de.score) {
        gameEngine.adjustUserBalance(chip);
        sfx.chip(soundOn);
        setResult('tie');
        setStatus(`TIE! Dono ka ${pe.label} — Bet wapas!`);
      } else {
        recordMiniStat('teenpatti', 'loss');
        sfx.lose(soundOn);
        setResult('loss');
        setStatus(`Dealer jeeta (${de.label}) — Dobara khele!`);
      }
      setBusy(false);
    }, 620);
  };

  return (
    <MiniGameShell
      title="Teen Patti"
      subtitle="3-Card Royal Showdown"
      accentGradient="bg-gradient-to-b from-[#2e1065] via-[#1b0b3a] to-[#0b0518]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      <div className="rounded-3xl bg-gradient-to-b from-[#4c1d95]/55 to-[#1e1b4b]/80 border border-amber-300/35 p-4 space-y-5 shadow-2xl">
        {/* Dealer */}
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest text-rose-200 uppercase">
            Dealer {revealDealer && dealerHand ? `• ${evalTeenPatti(dealerHand).label}` : ''}
          </div>
          <div className="flex items-center gap-2">
            {[0, 1, 2].map((i) => (
              <PlayingCardView
                key={`d_${i}`}
                card={dealerHand?.[i]}
                hidden={!revealDealer || !dealerHand}
                highlight={result === 'loss' ? 'win' : 'none'}
                size="md"
              />
            ))}
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent" />

        {/* Player */}
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest text-amber-200 uppercase">
            You {playerHand ? `• ${evalTeenPatti(playerHand).label}` : ''}
          </div>
          <div className="flex items-center gap-2">
            {[0, 1, 2].map((i) => (
              <PlayingCardView
                key={`p_${i}`}
                card={playerHand?.[i]}
                hidden={!playerHand}
                highlight={result === 'win' ? 'win' : 'none'}
                size="md"
              />
            ))}
          </div>
        </div>

        <p className="text-center text-xs font-bold text-amber-100 bg-black/40 rounded-xl py-2 px-3">
          {status}
        </p>
      </div>

      {/* Payout strip */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-bold">
        {[
          ['Trail', '5×'],
          ['Pure Seq', '4×'],
          ['Sequence', '3×'],
          ['Color', '2.5×'],
          ['Pair', '2×'],
          ['High Card', '1.9×'],
        ].map(([lbl, m]) => (
          <div key={lbl} className="rounded-lg bg-black/35 border border-white/10 py-1.5">
            <span className="text-slate-300">{lbl}</span>{' '}
            <span className="text-amber-300 font-black">{m}</span>
          </div>
        ))}
      </div>

      <ChipBar selected={chip} disabled={busy} soundOn={soundOn} onSelect={setChip} />

      <button
        type="button"
        disabled={busy}
        onClick={playRound}
        className="w-full h-13 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(250,204,21,0.35)] active:scale-[0.98] disabled:opacity-60 transition"
      >
        {busy ? 'SHOWING CARDS...' : `DEAL & SHOW (${fmtMoney(chip)})`}
      </button>
    </MiniGameShell>
  );
};

/* ============================================================================
   4. 7UP 7DOWN (Real 2-Dice Roll)
============================================================================ */
export const SevenUpDownGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [pick, setPick] = useState<'down' | 'seven' | 'up'>('up');
  const [soundOn, setSoundOn] = useState(true);
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<[number, number]>([4, 4]);
  const [msg, setMsg] = useState('7 Down (2–6), Lucky 7 (5×), ya 7 Up (8–12) chuno!');
  const [history, setHistory] = useState<number[]>([9, 5, 11, 7, 4, 8, 10, 3]);
  const ivRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (ivRef.current) window.clearInterval(ivRef.current);
  }, []);

  const roll = () => {
    if (rolling) return;
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    setRolling(true);
    setMsg('Dice ghoom rahe hain...');
    sfx.flip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('7up7down', 'wager', chip);

    let ticks = 0;
    ivRef.current = window.setInterval(() => {
      ticks += 1;
      setDice([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
      if (ticks >= 7) {
        if (ivRef.current) {
          window.clearInterval(ivRef.current);
          ivRef.current = null;
        }
        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const sum = d1 + d2;
        setDice([d1, d2]);
        setHistory((h) => [sum, ...h].slice(0, 10));
        const res: 'down' | 'seven' | 'up' = sum < 7 ? 'down' : sum === 7 ? 'seven' : 'up';
        if (res === pick) {
          const mult = res === 'seven' ? 5 : 1.95;
          const payout = Math.round(chip * mult * 100) / 100;
          gameEngine.adjustUserBalance(payout);
          recordMiniStat('7up7down', 'win', payout);
          sfx.win(soundOn);
          setMsg(`TOTAL ${sum}! JEET GAYE +${fmtMoney(payout)}`);
        } else {
          recordMiniStat('7up7down', 'loss');
          sfx.lose(soundOn);
          setMsg(`Total ${sum} (${res === 'seven' ? 'Lucky 7' : res === 'up' ? '7 Up' : '7 Down'}) — Next try!`);
        }
        setRolling(false);
      }
    }, 85);
  };

  const sum = dice[0] + dice[1];

  return (
    <MiniGameShell
      title="7UP 7DOWN"
      subtitle="Dual Dice · Lucky 7 Pays 5×"
      accentGradient="bg-gradient-to-b from-[#172554] via-[#0c1433] to-[#060918]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {history.map((n, i) => (
          <span
            key={i}
            className={`w-7 h-7 rounded-lg text-[11px] font-black grid place-items-center shrink-0 border ${
              n < 7
                ? 'bg-sky-600/85 border-sky-300/60'
                : n === 7
                  ? 'bg-amber-400 text-slate-950 border-amber-100'
                  : 'bg-emerald-600/85 border-emerald-300/60'
            }`}
          >
            {n}
          </span>
        ))}
      </div>

      <div className="rounded-3xl bg-black/35 border border-sky-300/30 p-6 flex flex-col items-center gap-4 shadow-2xl">
        <div className="flex items-center gap-5">
          {dice.map((v, idx) => (
            <div
              key={idx}
              className={`w-20 h-20 rounded-2xl bg-gradient-to-br from-white via-slate-50 to-slate-200 border-2 border-amber-300 shadow-[0_12px_28px_rgba(0,0,0,0.5)] grid place-items-center text-4xl font-black text-slate-900 ${
                rolling ? 'animate-bounce' : ''
              }`}
            >
              {v}
            </div>
          ))}
        </div>
        <div className="px-4 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-200 text-sm font-black tabular-nums">
          SUM = {sum}
        </div>
        <p className="text-center text-xs font-bold text-slate-200">{msg}</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'down' as const, label: '7 DOWN', sub: '2–6 • 1.95×', cls: 'from-sky-500 to-blue-800 border-sky-300/70' },
          { id: 'seven' as const, label: 'LUCKY 7', sub: '7 • 5.00×', cls: 'from-amber-400 to-orange-600 border-amber-100' },
          { id: 'up' as const, label: '7 UP', sub: '8–12 • 1.95×', cls: 'from-emerald-500 to-green-800 border-emerald-300/70' },
        ].map((b) => (
          <button
            key={b.id}
            type="button"
            disabled={rolling}
            onClick={() => { sfx.chip(soundOn); setPick(b.id); }}
            className={`rounded-2xl py-3 px-2 bg-gradient-to-b ${b.cls} border-2 transition active:scale-95 ${
              pick === b.id ? 'ring-2 ring-white scale-[1.03]' : 'opacity-70'
            }`}
          >
            <div className="text-xs font-black">{b.label}</div>
            <div className="text-[10px] font-bold text-white/90 mt-0.5">{b.sub}</div>
          </button>
        ))}
      </div>

      <ChipBar selected={chip} disabled={rolling} soundOn={soundOn} onSelect={setChip} />

      <button
        type="button"
        disabled={rolling}
        onClick={roll}
        className="w-full h-13 rounded-2xl bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(56,189,248,0.35)] active:scale-[0.98] disabled:opacity-60 transition"
      >
        {rolling ? 'ROLLING...' : `ROLL DICE (${fmtMoney(chip)})`}
      </button>
    </MiniGameShell>
  );
};

/* ============================================================================
   5. MINES PRO (Real 5×5 Gem / Bomb Grid with Cash Out)
============================================================================ */
export const MinesProGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [mineCount, setMineCount] = useState(3);
  const [soundOn, setSoundOn] = useState(true);
  const [active, setActive] = useState(false);
  const [mines, setMines] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [busted, setBusted] = useState(false);
  const [msg, setMsg] = useState('Mines chuno aur Start karo — Gem kholo, Bomb bacho!');

  const currentMult = useMemo(() => {
    const safeOpened = revealed.length;
    if (safeOpened === 0) return 1;
    let m = 1;
    for (let i = 0; i < safeOpened; i++) {
      m *= (25 - i) / (25 - mineCount - i);
    }
    return Math.round(m * 0.96 * 100) / 100;
  }, [revealed.length, mineCount]);

  const startGame = () => {
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    const indices = Array.from({ length: 25 }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setMines(indices.slice(0, mineCount));
    setRevealed([]);
    setBusted(false);
    setActive(true);
    setMsg('Safe tile tap karo aur cash out karo!');
    sfx.chip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('mines', 'wager', chip);
  };

  const openTile = (idx: number) => {
    if (!active || revealed.includes(idx)) return;
    if (mines.includes(idx)) {
      setBusted(true);
      setActive(false);
      setRevealed((r) => [...r, idx]);
      sfx.boom(soundOn);
      recordMiniStat('mines', 'loss');
      setMsg('BOOM! Mine lag gaya — Dobara khele!');
      return;
    }
    const next = [...revealed, idx];
    setRevealed(next);
    sfx.gem(soundOn);
    if (next.length >= 25 - mineCount) {
      const payout = Math.round(chip * currentMult * 100) / 100;
      gameEngine.adjustUserBalance(payout);
      recordMiniStat('mines', 'win', payout);
      sfx.win(soundOn);
      setActive(false);
      setMsg(`ALL CLEAR! +${fmtMoney(payout)}`);
    }
  };

  const cashOut = () => {
    if (!active || revealed.length === 0) return;
    const payout = Math.round(chip * currentMult * 100) / 100;
    gameEngine.adjustUserBalance(payout);
    recordMiniStat('mines', 'win', payout);
    sfx.win(soundOn);
    setActive(false);
    setMsg(`CASHED OUT ${currentMult}× → +${fmtMoney(payout)}!`);
  };

  return (
    <MiniGameShell
      title="Mines Pro"
      subtitle="5×5 Gem Grid · Instant Cash Out"
      accentGradient="bg-gradient-to-b from-[#082f49] via-[#0c1c2c] to-[#050b12]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      <div className="flex items-center justify-between gap-2 bg-black/35 rounded-2xl px-3.5 py-2.5 border border-cyan-400/25">
        <div className="text-xs font-bold text-cyan-200">
          Mines:
          {[3, 5, 10].map((m) => (
            <button
              key={m}
              type="button"
              disabled={active}
              onClick={() => setMineCount(m)}
              className={`ml-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition ${
                mineCount === m ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-200'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="text-sm font-black text-amber-300 tabular-nums">
          {currentMult.toFixed(2)}×
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 bg-black/35 p-2.5 rounded-3xl border border-cyan-300/25 shadow-2xl">
        {Array.from({ length: 25 }, (_, i) => {
          const isOpen = revealed.includes(i);
          const isMine = mines.includes(i);
          const showMine = isMine && (busted || (!active && revealed.length > 0));
          return (
            <button
              key={i}
              type="button"
              disabled={!active || isOpen}
              onClick={() => openTile(i)}
              className={`aspect-square rounded-xl border grid place-items-center transition active:scale-90 ${
                showMine
                  ? 'bg-rose-600/85 border-rose-300 text-white'
                  : isOpen
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-300 shadow-[inset_0_0_12px_rgba(52,211,153,0.45)]'
                    : 'bg-[#12334d] hover:bg-[#194466] border-cyan-300/25'
              }`}
            >
              {showMine ? <Bomb className="w-5 h-5" /> : isOpen ? <Gem className="w-5 h-5" /> : null}
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs font-bold text-cyan-100">{msg}</p>

      <ChipBar selected={chip} disabled={active} soundOn={soundOn} onSelect={setChip} />

      {active ? (
        <button
          type="button"
          disabled={revealed.length === 0}
          onClick={cashOut}
          className="w-full h-13 rounded-2xl bg-gradient-to-r from-emerald-400 to-amber-300 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(52,211,153,0.4)] active:scale-[0.98] disabled:opacity-50 transition"
        >
          {revealed.length === 0 ? 'OPEN A TILE FIRST' : `CASH OUT ${fmtMoney(chip * currentMult)}`}
        </button>
      ) : (
        <button
          type="button"
          onClick={startGame}
          className="w-full h-13 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(56,189,248,0.38)] active:scale-[0.98] transition"
        >
          START GAME ({fmtMoney(chip)})
        </button>
      )}
    </MiniGameShell>
  );
};

/* ============================================================================
   6. JHANDI MUNDA (Real 6-Dice Indian Classic)
============================================================================ */
const JM_SYMBOLS = [
  { id: 'spade', label: 'Hukum', glyph: '♠', color: 'text-slate-900' },
  { id: 'club', label: 'Chidi', glyph: '♣', color: 'text-slate-900' },
  { id: 'diamond', label: 'Eent', glyph: '♦', color: 'text-rose-600' },
  { id: 'heart', label: 'Paan', glyph: '♥', color: 'text-rose-600' },
  { id: 'flag', label: 'Jhandi', glyph: '⚑', color: 'text-amber-600' },
  { id: 'crown', label: 'Munda', glyph: '♛', color: 'text-violet-700' },
];

export const JhandiMundaGame: React.FC<MiniGameCommonProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [chip, setChip] = useState(50);
  const [pick, setPick] = useState('crown');
  const [soundOn, setSoundOn] = useState(true);
  const [rolling, setRolling] = useState(false);
  const [dice, setDice] = useState<string[]>(['crown', 'heart', 'flag', 'spade', 'diamond', 'crown']);
  const [msg, setMsg] = useState('Ek symbol chuno — 2 ya zyada match par jeet!');
  const ivRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (ivRef.current) window.clearInterval(ivRef.current);
  }, []);

  const rollAll = () => {
    if (rolling) return;
    if (userBalance < chip) {
      onOpenWallet();
      return;
    }
    setRolling(true);
    setMsg('6 dice ghoom rahe hain...');
    sfx.flip(soundOn);
    gameEngine.adjustUserBalance(-chip);
    recordMiniStat('jhandimunda', 'wager', chip);

    let count = 0;
    ivRef.current = window.setInterval(() => {
      count += 1;
      const rolled = Array.from(
        { length: 6 },
        () => JM_SYMBOLS[Math.floor(Math.random() * JM_SYMBOLS.length)].id
      );
      setDice(rolled);
      if (count >= 7) {
        if (ivRef.current) {
          window.clearInterval(ivRef.current);
          ivRef.current = null;
        }
        const hits = rolled.filter((r) => r === pick).length;
        if (hits >= 2) {
          const payout = chip * (hits + 1);
          gameEngine.adjustUserBalance(payout);
          recordMiniStat('jhandimunda', 'win', payout);
          sfx.win(soundOn);
          setMsg(`${hits} MATCHES! JEET GAYE +${fmtMoney(payout)}`);
        } else {
          recordMiniStat('jhandimunda', 'loss');
          sfx.lose(soundOn);
          setMsg(`Sirf ${hits} match — 2+ chahiye jeet ke liye!`);
        }
        setRolling(false);
      }
    }, 90);
  };

  return (
    <MiniGameShell
      title="Jhandi Munda"
      subtitle="6-Dice Classic · Up to 7×"
      accentGradient="bg-gradient-to-b from-[#451a03] via-[#271006] to-[#0d0704]"
      userBalance={userBalance}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onBack={onBack}
      onOpenWallet={onOpenWallet}
    >
      <div className="rounded-3xl bg-black/35 border border-amber-400/35 p-4 shadow-2xl">
        <div className="grid grid-cols-3 gap-2.5">
          {dice.map((id, i) => {
            const sym = JM_SYMBOLS.find((s) => s.id === id) ?? JM_SYMBOLS[0];
            const isMatch = !rolling && id === pick;
            return (
              <div
                key={i}
                className={`aspect-square rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100 border-2 grid place-items-center text-3xl font-black shadow-lg ${
                  isMatch ? 'border-emerald-400 ring-2 ring-emerald-300' : 'border-amber-400/60'
                } ${rolling ? 'animate-pulse scale-95' : ''}`}
              >
                <span className={sym.color}>{sym.glyph}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xs font-bold text-amber-100">{msg}</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {JM_SYMBOLS.map((sym) => {
          const active = pick === sym.id;
          return (
            <button
              key={sym.id}
              type="button"
              disabled={rolling}
              onClick={() => { sfx.chip(soundOn); setPick(sym.id); }}
              className={`rounded-2xl py-2.5 bg-amber-50 border-2 flex flex-col items-center transition active:scale-95 ${
                active ? 'border-emerald-400 ring-2 ring-emerald-300 scale-[1.03]' : 'border-amber-200/40 opacity-80'
              }`}
            >
              <span className={`text-2xl leading-none font-black ${sym.color}`}>{sym.glyph}</span>
              <span className="text-[10px] font-black text-slate-800 mt-1">{sym.label}</span>
            </button>
          );
        })}
      </div>

      <ChipBar selected={chip} disabled={rolling} soundOn={soundOn} onSelect={setChip} />

      <button
        type="button"
        disabled={rolling}
        onClick={rollAll}
        className="w-full h-13 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(251,146,60,0.38)] active:scale-[0.98] disabled:opacity-60 transition"
      >
        {rolling ? 'ROLLING...' : `ROLL 6 DICE (${fmtMoney(chip)})`}
      </button>
    </MiniGameShell>
  );
};

/* ============================================================================
   7. PLINKO LITE (Reference-Video Exact Clone)
============================================================================ */
export { PlinkoLiteGame } from './PlinkoLiteGame';

// Re-export unused icons lint-safely only if needed
export { Flame, RotateCcw, Sparkles, Trophy };
