import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bot,
  CalendarCheck,
  Check,
  ChevronLeft,
  Copy,
  Crown,
  Dices,
  Gift,
  Globe,
  HelpCircle,
  Home,
  KeyRound,
  Mail,
  Palette,
  Radio,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
const ludoHeroArt = '/assets/ludo/ludo_hub_hero_art_1797637309781.jpg';
const ludoBgTile = '/assets/ludo/ludo_hub_bg_tile_1797637309702.jpg';
const ludoAvatarImg = '/assets/ludo/ludo_hub_player_avatar_1797637310840.jpg';
const ludoSpinWheelImg = '/assets/ludo/ludo_hub_spin_wheel_1797637311749.jpg';
const ludoSnakeDiceImg = '/assets/ludo/ludo_hub_snake_dice_1797637312570.jpg';
import { formatINR, isValidRoomCodeFormat, normalizeRoomCode, type LudoRoomDoc } from '../utils/ludoLocal';
import { playDiceLandSound, playDiceRollSound, playPawnMoveSound } from '../utils/diceSound';

const HUB_STORAGE_KEY = 'sxp_ludo_hub_v1';

const COLORS = ['#f2c21a', '#1d63dc', '#e02438', '#1da84b'];

type HubModalKind =
  | null
  | 'friends'
  | 'computer'
  | 'passnplay'
  | 'settings'
  | 'inbox'
  | 'gems'
  | 'coins'
  | 'shop'
  | 'starter'
  | 'vip'
  | 'live'
  | 'season'
  | 'chest'
  | 'events'
  | 'rules'
  | 'diceduel'
  | 'tournament'
  | 'snakes'
  | 'spin'
  | 'social'
  | 'profile';

type ThemeId = 'classic' | 'royal_gold' | 'emerald' | 'crimson';

interface HubThemeItem {
  id: ThemeId;
  name: string;
  costGems: number;
  swatch: string;
  desc: string;
}

const HUB_THEMES: HubThemeItem[] = [
  {
    id: 'classic',
    name: 'Classic Royal',
    costGems: 0,
    swatch: 'linear-gradient(135deg,#2563eb,#1d4ed8,#facc15)',
    desc: 'Classic Ludo glossy blue board & ivory dice',
  },
  {
    id: 'royal_gold',
    name: 'Maharaja Gold',
    costGems: 30,
    swatch: 'linear-gradient(135deg,#f59e0b,#fde047,#b45309)',
    desc: 'Golden trim finish with prestige glow',
  },
  {
    id: 'emerald',
    name: 'Emerald Crown',
    costGems: 40,
    swatch: 'linear-gradient(135deg,#10b981,#047857,#34d399)',
    desc: 'Mint-emerald felt frame & bright pips',
  },
  {
    id: 'crimson',
    name: 'Ruby Striker',
    costGems: 60,
    swatch: 'linear-gradient(135deg,#ef4444,#991b1b,#fb7185)',
    desc: 'Bold crimson arena accent & sparkle',
  },
];

interface HubPersistState {
  gems: number;
  xp: number;
  level: number;
  dailyChestDate: string;
  freeBonusDate: string;
  freeBonusCount: number;
  spinDate: string;
  spinsLeft: number;
  seasonClaimed: boolean;
  starterClaimed: boolean;
  questsClaimed: string[];
  ownedThemes: ThemeId[];
  activeTheme: ThemeId;
}

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

const DEFAULT_HUB_STATE: HubPersistState = {
  gems: 50,
  xp: 25,
  level: 1,
  dailyChestDate: '',
  freeBonusDate: '',
  freeBonusCount: 0,
  spinDate: '',
  spinsLeft: 2,
  seasonClaimed: false,
  starterClaimed: false,
  questsClaimed: [],
  ownedThemes: ['classic'],
  activeTheme: 'classic',
};

function readHubState(): HubPersistState {
  try {
    const raw = window.localStorage.getItem(HUB_STORAGE_KEY);
    if (!raw) return DEFAULT_HUB_STATE;
    const parsed = JSON.parse(raw) as Partial<HubPersistState>;
    const today = getTodayKey();
    return {
      gems: typeof parsed.gems === 'number' ? Math.max(0, parsed.gems) : 50,
      xp: typeof parsed.xp === 'number' ? Math.max(0, parsed.xp) : 25,
      level: typeof parsed.level === 'number' ? Math.max(1, parsed.level) : 1,
      dailyChestDate: typeof parsed.dailyChestDate === 'string' ? parsed.dailyChestDate : '',
      freeBonusDate: parsed.freeBonusDate === today ? today : '',
      freeBonusCount:
        parsed.freeBonusDate === today && typeof parsed.freeBonusCount === 'number'
          ? parsed.freeBonusCount
          : 0,
      spinDate: parsed.spinDate === today ? today : '',
      spinsLeft:
        parsed.spinDate === today && typeof parsed.spinsLeft === 'number' ? parsed.spinsLeft : 2,
      seasonClaimed: Boolean(parsed.seasonClaimed),
      starterClaimed: Boolean(parsed.starterClaimed),
      questsClaimed: Array.isArray(parsed.questsClaimed) ? parsed.questsClaimed : [],
      ownedThemes:
        Array.isArray(parsed.ownedThemes) && parsed.ownedThemes.length > 0
          ? parsed.ownedThemes
          : ['classic'],
      activeTheme:
        parsed.activeTheme && HUB_THEMES.some((t) => t.id === parsed.activeTheme)
          ? parsed.activeTheme
          : 'classic',
    };
  } catch {
    return DEFAULT_HUB_STATE;
  }
}

function saveHubState(next: HubPersistState): void {
  try {
    window.localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

const SPIN_PRIZES = [
  { label: '₹20', coins: 20, gems: 0, color: '#f59e0b' },
  { label: '15 Gems', coins: 0, gems: 15, color: '#2563eb' },
  { label: '₹50', coins: 50, gems: 0, color: '#16a34a' },
  { label: '10 Gems', coins: 0, gems: 10, color: '#7c3aed' },
  { label: '₹10', coins: 10, gems: 0, color: '#e11d48' },
  { label: '₹100', coins: 100, gems: 10, color: '#eab308' },
];

const SNAKE_LADDERS: Record<number, number> = { 3: 11, 8: 15 };
const SNAKE_BITES: Record<number, number> = { 14: 6, 18: 9 };

export interface LudoHubScreenProps {
  balance: number;
  wonCount: number;
  profit: number;
  playerName: string;
  playerEmail: string | null;
  playerPhotoUrl: string | null;
  isVerifiedOnlineUser: boolean;
  authReady: boolean;
  signingIn: boolean;
  soundOn: boolean;
  vibrateOn: boolean;
  onlineLoading: boolean;
  onlineError: string;
  openPublicRooms: LudoRoomDoc[];
  joinCodeInput: string;
  initialRoomCode: string;
  diceDuelSlot: ReactNode;
  onBack: () => void;
  onToggleSound: () => void;
  onToggleVibrate: () => void;
  onSignIn: () => void;
  onSetJoinCodeInput: (val: string) => void;
  onClearOnlineError: () => void;
  onOpenOnlineLobby: () => void;
  isAdmin?: boolean;
  offlinePrize?: number;
  onOpenAdmin?: () => void;
  onCreateOnlineRoom: (maxPlayers: 2 | 4) => void;
  onJoinOnlineRoom: (overrideCode?: string) => void;
  onStartOffline: (mode: '1bot' | '3bot' | '2p' | '4p') => void;
  onRewardCoins: (amount: number, reason: string) => void;
  onToast: (msg: string) => void;
}

export function LudoHubScreen({
  balance,
  wonCount,
  profit,
  playerName,
  playerEmail,
  playerPhotoUrl,
  isVerifiedOnlineUser,
  authReady,
  signingIn,
  soundOn,
  vibrateOn,
  onlineLoading,
  onlineError,
  openPublicRooms,
  joinCodeInput,
  initialRoomCode,
  diceDuelSlot,
  onBack,
  onToggleSound,
  onToggleVibrate,
  onSignIn,
  onSetJoinCodeInput,
  onClearOnlineError,
  onOpenOnlineLobby,
  isAdmin = false,
  offlinePrize = 20,
  onOpenAdmin,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onStartOffline,
  onRewardCoins,
  onToast,
}: LudoHubScreenProps) {
  const [hub, setHub] = useState<HubPersistState>(() => readHubState());
  const [activeModal, setActiveModal] = useState<HubModalKind>(() =>
    initialRoomCode.length === 6 ? 'friends' : null
  );
  const [activeNav, setActiveNav] = useState<'home' | 'event' | 'adda' | 'inventory' | 'social'>(
    'home'
  );
  const [avatarBroken, setAvatarBroken] = useState(false);

  // Selection states inside mode modals
  const [computerMode, setComputerMode] = useState<'1bot' | '3bot'>('1bot');
  const [passMode, setPassMode] = useState<'2p' | '4p'>('2p');
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Spin Wheel state
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelResult, setWheelResult] = useState('');
  const wheelTimerRef = useRef<number | null>(null);

  // Mini Snakes & Ladders Sprint (1..20)
  const [snakePos, setSnakePos] = useState(1);
  const [snakeDie, setSnakeDie] = useState(6);
  const [snakeBusy, setSnakeBusy] = useState(false);
  const [snakeMsg, setSnakeMsg] = useState('Dice roll karo — 20 tak pahunchne par +₹30!');
  const [snakeWon, setSnakeWon] = useState(false);
  const snakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveHubState(hub);
  }, [hub]);

  useEffect(() => {
    return () => {
      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
      if (snakeTimerRef.current !== null) window.clearTimeout(snakeTimerRef.current);
    };
  }, []);

  const today = getTodayKey();
  const chestReady = hub.dailyChestDate !== today;
  const freeLeft = hub.freeBonusDate === today ? Math.max(0, 5 - hub.freeBonusCount) : 5;
  const spinsLeft = hub.spinDate === today ? hub.spinsLeft : 2;
  const xpPct = Math.min(100, (hub.xp % 100));

  const addXp = (amount: number, base: HubPersistState): HubPersistState => {
    const totalXp = base.xp + amount;
    const nextLevel = 1 + Math.floor(totalXp / 100);
    return { ...base, xp: totalXp, level: Math.max(base.level, nextLevel) };
  };

  const openModal = (kind: HubModalKind) => {
    onClearOnlineError();
    setActiveModal(kind);
    if (kind === 'events' || kind === 'season') setActiveNav('event');
    else if (kind === 'live' || kind === 'inbox') setActiveNav('adda');
    else if (kind === 'shop') setActiveNav('inventory');
    else if (kind === 'social') setActiveNav('social');
    else setActiveNav('home');
  };

  const closeModal = () => {
    setActiveModal(null);
    setActiveNav('home');
  };

  const handleClaimChest = () => {
    if (!chestReady) {
      onToast('Aaj ka Daily Chest already claim ho gaya');
      return;
    }
    setHub((prev) =>
      addXp(25, {
        ...prev,
        gems: prev.gems + 10,
        dailyChestDate: today,
      })
    );
    onRewardCoins(50, 'Ludo Daily Chest bonus');
    playPawnMoveSound(soundOn);
    onToast('Daily Chest mila: +₹50 & +10 Gems!');
  };

  const handleClaimFreeBonus = () => {
    if (freeLeft <= 0) {
      onToast('Aaj ke sabhi 5 free bonuses claim ho chuke hain');
      return;
    }
    const nextCount = (hub.freeBonusDate === today ? hub.freeBonusCount : 0) + 1;
    const bonus = nextCount === 5 ? 25 : 10;
    setHub((prev) =>
      addXp(10, {
        ...prev,
        gems: prev.gems + 2,
        freeBonusDate: today,
        freeBonusCount: nextCount,
      })
    );
    onRewardCoins(bonus, `Ludo Free Bonus (${nextCount}/5)`);
    playPawnMoveSound(soundOn);
    onToast(`Free Bonus #${nextCount}: +₹${bonus} & +2 Gems!`);
  };

  const handleClaimSeason = () => {
    if (hub.seasonClaimed) {
      openModal('season');
      return;
    }
    setHub((prev) =>
      addXp(40, {
        ...prev,
        gems: prev.gems + 20,
        seasonClaimed: true,
      })
    );
    onRewardCoins(100, 'Ludo Season 28 reward');
    playDiceLandSound(6, soundOn);
    onToast('Season 28 Reward mila: +₹100 & +20 Gems!');
  };

  const handleClaimStarter = () => {
    if (hub.starterClaimed) {
      onToast('Starter Pack already unlocked hai');
      return;
    }
    setHub((prev) =>
      addXp(30, {
        ...prev,
        gems: prev.gems + 25,
        starterClaimed: true,
      })
    );
    onRewardCoins(25, 'Ludo Welcome Starter pack');
    playDiceLandSound(6, soundOn);
    onToast('Welcome Offer mila: +₹25 & +25 Gems!');
  };

  const handleClaimQuest = (id: string, rewardCoins: number, rewardGems: number, title: string) => {
    if (hub.questsClaimed.includes(id)) return;
    setHub((prev) =>
      addXp(20, {
        ...prev,
        gems: prev.gems + rewardGems,
        questsClaimed: [...prev.questsClaimed, id],
      })
    );
    onRewardCoins(rewardCoins, `Ludo Quest: ${title}`);
    playPawnMoveSound(soundOn);
    onToast(`${title}: +₹${rewardCoins} & +${rewardGems} Gems!`);
  };

  const handleBuyOrEquipTheme = (theme: HubThemeItem) => {
    if (hub.ownedThemes.includes(theme.id)) {
      setHub((prev) => ({ ...prev, activeTheme: theme.id }));
      onToast(`${theme.name} theme equipped!`);
      return;
    }
    if (hub.gems < theme.costGems) {
      onToast(`Gems kam hain (${theme.costGems} Gems chahiye)`);
      return;
    }
    setHub((prev) => ({
      ...prev,
      gems: prev.gems - theme.costGems,
      ownedThemes: [...prev.ownedThemes, theme.id],
      activeTheme: theme.id,
    }));
    playDiceLandSound(6, soundOn);
    onToast(`${theme.name} unlock & equip ho gaya!`);
  };

  const handleSpinWheel = () => {
    if (wheelSpinning) return;
    if (spinsLeft <= 0) {
      onToast('Aaj ke spins khatam — kal wapas milega!');
      return;
    }
    setWheelSpinning(true);
    setWheelResult('');
    playDiceRollSound(soundOn);
    const winIdx = Math.floor(Math.random() * SPIN_PRIZES.length);
    const segAngle = 360 / SPIN_PRIZES.length;
    const centerAngle = winIdx * segAngle + segAngle / 2;
    const targetRotation = wheelAngle + 1440 + (360 - centerAngle - (wheelAngle % 360));
    setWheelAngle(targetRotation);

    const nextSpins = spinsLeft - 1;
    setHub((prev) => ({ ...prev, spinDate: today, spinsLeft: nextSpins }));

    wheelTimerRef.current = window.setTimeout(() => {
      const prize = SPIN_PRIZES[winIdx];
      playDiceLandSound(6, soundOn);
      if (prize.coins > 0) {
        onRewardCoins(prize.coins, `Ludo Lucky Spin (${prize.label})`);
      }
      setHub((prev) => addXp(15, { ...prev, gems: prev.gems + prize.gems }));
      setWheelResult(`Badhai ho! Aap jeete ${prize.label}!`);
      setWheelSpinning(false);
    }, 3100);
  };

  const handleSnakeRoll = () => {
    if (snakeBusy) return;
    if (snakeWon) {
      setSnakePos(1);
      setSnakeWon(false);
      setSnakeMsg('Naya round shuru! Dice roll karo.');
      return;
    }
    setSnakeBusy(true);
    const d = 1 + Math.floor(Math.random() * 6);
    playDiceRollSound(soundOn);
    setSnakeDie(d);

    snakeTimerRef.current = window.setTimeout(() => {
      playDiceLandSound(d, soundOn);
      const raw = snakePos + d;
      if (raw > 20) {
        setSnakeMsg(`Roll ${d}: Exact ${20 - snakePos} chahiye 20 par pahunchne ke liye!`);
        setSnakeBusy(false);
        return;
      }
      let nextPos = raw;
      let note = `Roll ${d}: ${snakePos} → ${raw}`;
      if (SNAKE_LADDERS[raw]) {
        nextPos = SNAKE_LADDERS[raw];
        note = `Ladder! ${raw} se seedha ${nextPos}!`;
      } else if (SNAKE_BITES[raw]) {
        nextPos = SNAKE_BITES[raw];
        note = `Saanp ne kata! ${raw} se neeche ${nextPos}!`;
      }
      setSnakePos(nextPos);
      if (nextPos === 20) {
        setSnakeWon(true);
        setSnakeMsg('Jeet gaye! 20 finish par +₹30 reward mila!');
        onRewardCoins(30, 'Snakes & Ladders Sprint win');
        setHub((prev) => addXp(25, prev));
      } else {
        setSnakeMsg(note);
      }
      setSnakeBusy(false);
    }, 450);
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    const text = `Mere saath Royal Ludo khel! Open karke Friends ya Online mode tap karo: ${shareUrl}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedInvite(true);
      onToast('Invite link copy ho gaya!');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      onToast('Link copy nahi ho saka');
    }
  };

  const avatarSrc = !avatarBroken && playerPhotoUrl ? playerPhotoUrl : ludoAvatarImg;
  const formattedCoins = Math.floor(balance).toLocaleString('en-IN');

  const quests = [
    {
      id: 'q_daily_checkin',
      title: 'Aaj ka Ludo Check-In',
      desc: 'Hub kholne par turant reward claim karein',
      coins: 15,
      gems: 5,
      ready: true,
    },
    {
      id: 'q_win_one',
      title: 'Ek Match Jeeto',
      desc: `Total jeet: ${wonCount} match`,
      coins: 40,
      gems: 15,
      ready: wonCount > 0,
    },
    {
      id: 'q_spin_once',
      title: 'Lucky Spin Ghumaao',
      desc: 'Aaj ka 1 spin complete karo',
      coins: 20,
      gems: 10,
      ready: spinsLeft < 2,
    },
  ];

  const activeThemeAccent =
    hub.activeTheme === 'royal_gold'
      ? 'linear-gradient(135deg, #b45309, #f59e0b)'
      : hub.activeTheme === 'emerald'
        ? 'linear-gradient(135deg, #047857, #10b981)'
        : hub.activeTheme === 'crimson'
          ? 'linear-gradient(135deg, #991b1b, #ef4444)'
          : 'linear-gradient(135deg, #1d4ed8, #3b82f6)';

  const activeThemeName =
    HUB_THEMES.find((t) => t.id === hub.activeTheme)?.name || 'Classic Royal';

  return (
    <div className="sxp-hub-root relative w-full min-h-screen flex flex-col justify-between overflow-x-hidden select-none text-white">
      {/* Layered Royal Sapphire Backdrop with subtle ambient wallpaper */}
      <div
        className="pointer-events-none absolute inset-0 bg-repeat bg-top opacity-25 mix-blend-luminosity"
        style={{ backgroundImage: `url(${ludoBgTile})`, backgroundSize: 'cover' }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 42% at 50% 18%, rgba(37, 99, 235, 0.36), transparent 68%), radial-gradient(ellipse 70% 35% at 50% 85%, rgba(245, 197, 66, 0.10), transparent 70%), linear-gradient(180deg, rgba(6, 17, 50, 0.72) 0%, rgba(7, 19, 54, 0.90) 48%, rgba(4, 10, 32, 0.98) 100%)',
        }}
        aria-hidden="true"
      />

      {/* TOP BAR */}
      <header className="sxp-hub-topbar relative z-20 flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Games"
            title="Back to GGB system"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white grid place-items-center shrink-0 active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Compact Player Avatar + Level */}
          <button
            type="button"
            onClick={() => openModal('profile')}
            aria-label="Player Profile"
            className="flex items-center gap-2 min-w-0 active:scale-[0.97] transition"
          >
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-xl border border-[#f5c542]/80 overflow-hidden bg-[#172f75] shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                <img
                  src={avatarSrc}
                  alt={playerName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              </div>
              <span className="absolute bottom-1 -right-1 w-4 h-4 rounded-md bg-gradient-to-b from-[#fde68a] to-[#d97706] border border-[#0b1b4a] text-[9px] font-black text-[#451a03] grid place-items-center tabular-nums">
                {hub.level}
              </span>
              <div className="w-9 h-1 rounded-full bg-white/15 overflow-hidden mt-1">
                <div
                  className="h-full bg-gradient-to-r from-[#22c55e] to-[#fde047]"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </button>
        </div>

        {/* Right Resource Counters + Quick Icons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openModal('gems')}
            className="sxp-hub-resource h-8 pl-2 pr-1 flex items-center gap-1.5 active:scale-95 transition"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0">
              <polygon points="12,2 21,9 12,22 3,9" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.2" />
              <polygon points="12,2 17,9 12,22 7,9" fill="#bae6fd" opacity="0.72" />
            </svg>
            <span className="text-[11.5px] font-bold text-white tabular-nums">{hub.gems}</span>
            <span className="sxp-hub-plus">+</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('coins')}
            className="sxp-hub-resource h-8 pl-2 pr-1 flex items-center gap-1.5 active:scale-95 transition"
          >
            <span className="w-4 h-4 rounded-full bg-gradient-to-b from-[#fde68a] to-[#d97706] text-[#451a03] text-[9.5px] font-black grid place-items-center shrink-0">
              ₹
            </span>
            <span className="text-[11.5px] font-bold text-white tabular-nums max-w-[68px] truncate">
              {formattedCoins}
            </span>
            <span className="sxp-hub-plus">+</span>
          </button>

          <button
            type="button"
            onClick={() => openModal('shop')}
            aria-label="Themes and Shop"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[#fde68a] grid place-items-center active:scale-95 transition"
          >
            <ShoppingBag className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => openModal('settings')}
            aria-label="Settings"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 grid place-items-center active:scale-95 transition"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="relative z-10 flex-1 flex flex-col gap-3.5 px-3 pt-3 pb-4">
        {/* HERO STAGE — Seamless Medallion Board Showcase + Flanking Quick Action Rails */}
        <section className="grid grid-cols-[54px_1fr_54px] items-center gap-2 pt-1">
          {/* Left Quick Rail */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => openModal('starter')}
              className="sxp-hub-side-btn group"
            >
              <span className="sxp-hub-side-icon bg-gradient-to-b from-amber-400/25 to-amber-600/25 border-amber-400/55 text-[#fde047]">
                <Gift className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-bold text-[#fde68a] leading-none">
                {hub.starterClaimed ? 'Done' : '₹25'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModal('vip')}
              className="sxp-hub-side-btn group"
            >
              <span className="sxp-hub-side-icon bg-gradient-to-b from-yellow-400/25 to-orange-600/25 border-yellow-400/50 text-[#facc15]">
                <Crown className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-semibold text-slate-200 leading-none">
                VIP
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModal('inbox')}
              className="sxp-hub-side-btn group relative"
            >
              <span className="sxp-hub-side-icon bg-gradient-to-b from-sky-400/20 to-blue-700/30 border-sky-400/45 text-sky-200">
                <Mail className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-semibold text-slate-200 leading-none">
                Inbox
              </span>
            </button>
          </div>

          {/* Center Framed Royal Board Emblem */}
          <div className="flex flex-col items-center justify-center">
            <div className="sxp-hub-hero-frame relative w-full max-w-[238px] aspect-[4/3]">
              <img
                src={ludoHeroArt}
                alt="Royal Ludo Board"
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover scale-[1.03]"
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 45%, transparent 56%, rgba(6, 17, 50, 0.38) 100%)',
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => openModal('shop')}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/20 text-[10px] font-bold tracking-wider uppercase text-white shadow-[0_4px_14px_rgba(0,0,0,0.35)] active:scale-95 transition"
              style={{ background: activeThemeAccent }}
            >
              <Palette className="w-3 h-3" />
              <span>{activeThemeName}</span>
            </button>
          </div>

          {/* Right Quick Rail */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={handleClaimChest}
              className={`sxp-hub-side-btn group ${chestReady ? 'sxp-hub-chest-ready' : ''}`}
            >
              <span
                className={`sxp-hub-side-icon ${
                  chestReady
                    ? 'bg-gradient-to-b from-amber-400/35 to-amber-700/40 border-[#fde047] text-[#fef08a]'
                    : 'bg-white/8 border-white/20 text-slate-300'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-bold text-[#fde68a] leading-none">
                {chestReady ? 'Chest' : 'Done'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModal('events')}
              className="sxp-hub-side-btn group"
            >
              <span className="sxp-hub-side-icon bg-gradient-to-b from-rose-400/20 to-red-700/30 border-rose-400/45 text-rose-200">
                <Target className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-semibold text-slate-200 leading-none">
                Quests
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModal('rules')}
              className="sxp-hub-side-btn group"
            >
              <span className="sxp-hub-side-icon bg-gradient-to-b from-indigo-400/20 to-blue-800/30 border-indigo-300/40 text-indigo-200">
                <HelpCircle className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-semibold text-slate-200 leading-none">
                Rules
              </span>
            </button>
          </div>
        </section>

        {/* PLAY MODES (Primary Instant Offline Modes First, Clean 2x2 Grid) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[12px] font-bold tracking-wide text-slate-200">
              Choose Mode
            </h2>
            <span className="text-[10.5px] font-medium text-[#fde68a] tabular-nums">
              Win Prize · +₹{offlinePrize}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* VS COMPUTER (Featured Primary) */}
            <button
              type="button"
              onClick={() => openModal('computer')}
              className="sxp-hub-card sxp-hub-card-emerald text-left"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-10 h-10 rounded-xl bg-emerald-400/20 border border-emerald-300/35 text-emerald-200 grid place-items-center">
                  <Bot className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-bold text-emerald-200 tracking-wide">
                  PLAY
                </span>
              </div>
              <div className="mt-2.5">
                <div className="text-[14px] font-extrabold text-white leading-tight">
                  VS Computer
                </div>
                <div className="text-[10.5px] font-medium text-emerald-100/80 mt-0.5">
                  1v1 or 3 Bots · Instant
                </div>
              </div>
            </button>

            {/* PASS N PLAY (Featured Primary) */}
            <button
              type="button"
              onClick={() => openModal('passnplay')}
              className="sxp-hub-card sxp-hub-card-gold text-left"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 grid place-items-center">
                  <Users className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-bold text-[#fde68a] tracking-wide">
                  LOCAL
                </span>
              </div>
              <div className="mt-2.5">
                <div className="text-[14px] font-extrabold text-white leading-tight">
                  Pass N Play
                </div>
                <div className="text-[10.5px] font-medium text-amber-100/80 mt-0.5">
                  2 or 4 Friends · Same Phone
                </div>
              </div>
            </button>

            {/* FRIENDS */}
            <button
              type="button"
              onClick={() => openModal('friends')}
              className="sxp-hub-card sxp-hub-card-royal text-left"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-10 h-10 rounded-xl bg-rose-400/20 border border-rose-300/35 text-rose-200 grid place-items-center">
                  <KeyRound className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-semibold text-slate-300">
                  Room
                </span>
              </div>
              <div className="mt-2.5">
                <div className="text-[14px] font-extrabold text-white leading-tight">
                  Friends
                </div>
                <div className="text-[10.5px] font-medium text-slate-300/85 mt-0.5">
                  Private Room Code
                </div>
              </div>
            </button>

            {/* ONLINE */}
            <button
              type="button"
              onClick={onOpenOnlineLobby}
              className="sxp-hub-card sxp-hub-card-sapphire text-left"
            >
              <div className="flex items-center justify-between w-full">
                <span className="w-10 h-10 rounded-xl bg-sky-400/20 border border-sky-300/35 text-sky-200 grid place-items-center">
                  <Globe className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-semibold text-sky-200/85">
                  {openPublicRooms.length > 0 ? `${openPublicRooms.length} Live` : '1v1 / 4P'}
                </span>
              </div>
              <div className="mt-2.5">
                <div className="text-[14px] font-extrabold text-white leading-tight">
                  Online Arena
                </div>
                <div className="text-[10.5px] font-medium text-slate-300/85 mt-0.5">
                  Global Matchmaking
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* ARCADE & TOURNAMENT STRIP (3 Clean Balanced Tiles) */}
        <section className="grid grid-cols-3 gap-2">
          {/* Quick Dice Duel */}
          <button
            type="button"
            onClick={() => openModal('diceduel')}
            className="sxp-hub-mini-card flex flex-col items-center justify-center p-2.5 gap-1.5"
          >
            <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-500 to-red-800 border border-amber-300/50 text-[#fef08a] grid place-items-center shadow-[0_4px_12px_rgba(220,38,38,0.35)]">
              <Dices className="w-6 h-6" />
            </span>
            <span className="text-[11px] font-bold text-white leading-tight">Dice Duel</span>
            <span className="text-[9.5px] font-medium text-amber-200/85 leading-none">Win 1.8x</span>
          </button>

          {/* Tournament Knockout */}
          <button
            type="button"
            onClick={() => openModal('tournament')}
            className="sxp-hub-mini-card sxp-hub-mini-card-gold flex flex-col items-center justify-center p-2.5 gap-1.5"
          >
            <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 border border-yellow-100/70 text-[#451a03] grid place-items-center shadow-[0_4px_14px_rgba(245,158,11,0.4)]">
              <Trophy className="w-6 h-6" />
            </span>
            <span className="text-[11px] font-extrabold text-[#fef08a] leading-tight">Tournament</span>
            <span className="text-[9.5px] font-medium text-amber-100/85 leading-none">4P Cup</span>
          </button>

          {/* Snakes & Ladders */}
          <button
            type="button"
            onClick={() => openModal('snakes')}
            className="sxp-hub-mini-card flex flex-col items-center justify-center p-2.5 gap-1.5"
          >
            <span className="w-11 h-11 rounded-xl overflow-hidden border border-emerald-300/50 bg-[#0d3b2e] shadow-[0_4px_12px_rgba(16,185,129,0.28)]">
              <img
                src={ludoSnakeDiceImg}
                alt="Snakes and Ladders"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-105"
                draggable={false}
              />
            </span>
            <span className="text-[11px] font-bold text-white leading-tight">Snakes</span>
            <span className="text-[9.5px] font-medium text-emerald-200/85 leading-none">Sprint</span>
          </button>
        </section>

        {/* SEASON 28 PASS BANNER */}
        <button
          type="button"
          onClick={handleClaimSeason}
          className={`sxp-hub-season-bar w-full flex items-center justify-between gap-3 px-3.5 py-2.5 active:scale-[0.985] transition ${
            hub.seasonClaimed ? 'opacity-85' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="sxp-hub-season-shield shrink-0">
              <span className="text-[7px] font-extrabold tracking-widest text-[#fde047] leading-none">
                SZN
              </span>
              <span className="text-[15px] font-black text-white leading-none tabular-nums">28</span>
            </span>
            <div className="text-left min-w-0">
              <div className="text-[13px] font-extrabold text-[#3b1800] leading-tight">
                Season 28 Milestone
              </div>
              <div className="text-[10.5px] font-bold text-[#6b3300] mt-0.5 tabular-nums">
                +₹100 &amp; +20 Gems Reward
              </div>
            </div>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-[#3b1800] text-[#fde68a] text-[11px] font-extrabold tracking-wide shrink-0 shadow">
            {hub.seasonClaimed ? 'CLAIMED' : 'CLAIM'}
          </span>
        </button>

        {/* DAILY REWARDS PAIR: FREE x5 & LUCKY SPIN */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleClaimFreeBonus}
            className="sxp-hub-reward-tile flex items-center gap-2.5 px-3 py-2.5 active:scale-[0.97] transition"
          >
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-800 border border-[#f5c542]/55 text-[#fde68a] font-black text-sm grid place-items-center shrink-0 tabular-nums">
              x{freeLeft}
            </span>
            <div className="text-left min-w-0">
              <div className="text-[12px] font-extrabold text-white leading-tight">
                Free Bonus
              </div>
              <div className="text-[10.5px] font-semibold text-[#fde68a] mt-0.5 tabular-nums">
                {freeLeft > 0 ? '+₹10 per tap' : 'Come back tomorrow'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openModal('spin')}
            className="sxp-hub-reward-tile flex items-center gap-2.5 px-3 py-2.5 active:scale-[0.97] transition relative"
          >
            <span className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#f5c542] bg-[#1e3a8a] shrink-0 shadow">
              <img
                src={ludoSpinWheelImg}
                alt="Lucky Spin Wheel"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-110"
                draggable={false}
              />
            </span>
            <div className="text-left min-w-0">
              <div className="text-[12px] font-extrabold text-white leading-tight">
                Lucky Spin
              </div>
              <div className="text-[10.5px] font-semibold text-emerald-300 mt-0.5 tabular-nums">
                {spinsLeft > 0 ? `${spinsLeft} left today` : '0 spins left'}
              </div>
            </div>
          </button>
        </section>
      </main>

      {/* BOTTOM 5-TAB NAVIGATION */}
      <nav aria-label="Ludo hub navigation" className="sxp-hub-nav relative z-30 grid grid-cols-5">
        <button
          type="button"
          onClick={closeModal}
          className={`sxp-hub-nav-tab ${activeNav === 'home' ? 'is-active' : ''}`}
        >
          <Home className="w-[18px] h-[18px]" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => openModal('events')}
          className={`sxp-hub-nav-tab ${activeNav === 'event' ? 'is-active' : ''}`}
        >
          <CalendarCheck className="w-[18px] h-[18px]" />
          <span>Quests</span>
        </button>

        <button
          type="button"
          onClick={() => openModal('live')}
          className={`sxp-hub-nav-tab ${activeNav === 'adda' ? 'is-active' : ''}`}
        >
          <Radio className="w-[18px] h-[18px]" />
          <span>Tables</span>
        </button>

        <button
          type="button"
          onClick={() => openModal('shop')}
          className={`sxp-hub-nav-tab ${activeNav === 'inventory' ? 'is-active' : ''}`}
        >
          <Palette className="w-[18px] h-[18px]" />
          <span>Themes</span>
        </button>

        <button
          type="button"
          onClick={() => openModal('social')}
          className={`sxp-hub-nav-tab ${activeNav === 'social' ? 'is-active' : ''}`}
        >
          <Share2 className="w-[18px] h-[18px]" />
          <span>Social</span>
        </button>
      </nav>

      {/* ==================== INTERACTIVE MODALS ==================== */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="w-full max-w-[400px] max-h-[86vh] overflow-y-auto rounded-2xl bg-gradient-to-b from-[#1e3a8a] via-[#132968] to-[#0a1640] border-2 border-[#facc15] shadow-[0_18px_50px_rgba(0,0,0,0.7)] text-white">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#0e2260] to-[#1d4ed8] border-b border-[#facc15]/60">
              <h3 className="text-base font-black tracking-wide uppercase text-[#fde047] drop-shadow">
                {activeModal === 'friends' && 'Play With Friends'}
                {activeModal === 'computer' && 'Play vs Computer'}
                {activeModal === 'passnplay' && 'Pass N Play'}
                {activeModal === 'settings' && 'Settings'}
                {activeModal === 'inbox' && 'Live Table Invites'}
                {activeModal === 'gems' && 'My Gems'}
                {activeModal === 'coins' && 'Wallet Balance'}
                {activeModal === 'shop' && 'Inventory & Themes'}
                {activeModal === 'starter' && 'Starter Welcome Pack'}
                {activeModal === 'vip' && 'VIP Player Stats'}
                {activeModal === 'live' && 'Live Adda (Online Tables)'}
                {activeModal === 'season' && 'Season 28 Pass'}
                {activeModal === 'events' && 'Daily Events & Quests'}
                {activeModal === 'rules' && 'Ludo Rules & Controls'}
                {activeModal === 'diceduel' && 'Quick Dice Duel'}
                {activeModal === 'tournament' && 'Tournament Knockout'}
                {activeModal === 'snakes' && 'Snakes & Ladders Sprint'}
                {activeModal === 'spin' && 'Lucky Spin Wheel'}
                {activeModal === 'social' && 'Social & Invite Friends'}
                {activeModal === 'profile' && 'Player Profile'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="w-7 h-7 rounded-full bg-[#ef4444] border border-white text-white grid place-items-center active:scale-90 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* FRIENDS MODAL */}
              {activeModal === 'friends' && (
                <>
                  {initialRoomCode.length === 6 && (
                    <div className="rounded-xl bg-[#064e3b] border border-[#34d399] p-2.5 text-xs font-bold text-[#a7f3d0] text-center">
                      Partner Invite Code: <span className="font-mono text-[#fde047]">{initialRoomCode}</span>
                    </div>
                  )}
                  {!isVerifiedOnlineUser ? (
                    <div className="space-y-2.5 text-center">
                      <p className="text-xs text-[#bfdbfe] leading-relaxed">
                        Online Room multiplayer ke liye backend / Firebase setup chahiye. Abhi aap turant <strong>Pass N Play (2P/4P)</strong> ya <strong>Computer Bots</strong> ke saath khel sakte hain!
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openModal('passnplay')}
                          className="h-10 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] border-2 border-[#bbf7d0] font-black text-xs text-[#041f0e]"
                        >
                          Pass N Play
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal('computer')}
                          className="h-10 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-xs text-[#451a03]"
                        >
                          vs Computer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={onlineLoading}
                          onClick={() => {
                            closeModal();
                            onCreateOnlineRoom(2);
                          }}
                          className="h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-xs text-[#451a03] shadow-[0_3px_0_#78350f]"
                        >
                          2P Room Banao
                        </button>
                        <button
                          type="button"
                          disabled={onlineLoading}
                          onClick={() => {
                            closeModal();
                            onCreateOnlineRoom(4);
                          }}
                          className="h-11 rounded-xl bg-gradient-to-b from-[#a78bfa] to-[#6d28d9] border-2 border-[#ddd6fe] font-black text-xs text-white shadow-[0_3px_0_#4c1d95]"
                        >
                          4P Room Banao
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <KeyRound className="w-3.5 h-3.5 text-[#93c5fd] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            maxLength={6}
                            value={joinCodeInput}
                            onChange={(e) => {
                              onClearOnlineError();
                              onSetJoinCodeInput(normalizeRoomCode(e.target.value));
                            }}
                            placeholder="ROOM CODE"
                            className="w-full h-10 pl-8 pr-3 rounded-xl bg-[#071133] border border-[#60a5fa] text-white font-mono text-xs font-extrabold uppercase tracking-widest focus:border-[#fde047] focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={onlineLoading || !isValidRoomCodeFormat(joinCodeInput)}
                          onClick={() => {
                            closeModal();
                            onJoinOnlineRoom();
                          }}
                          className="h-10 px-4 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] font-black text-xs text-[#041f0e] disabled:opacity-45 shrink-0"
                        >
                          JOIN
                        </button>
                      </div>
                    </div>
                  )}
                  {onlineError && (
                    <p className="text-xs font-semibold text-rose-200 bg-rose-950/70 border border-rose-500 rounded-lg p-2">
                      {onlineError}
                    </p>
                  )}
                </>
              )}

              {/* COMPUTER MODAL */}
              {activeModal === 'computer' && (
                <>
                  <p className="text-xs text-[#bfdbfe] text-center">
                    Smart computer bots ke saath offline Ludo khelo. Jeetne par +₹{offlinePrize} seedha wallet me!
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setComputerMode('1bot')}
                      className={`h-11 rounded-xl border-2 font-black text-xs ${
                        computerMode === '1bot'
                          ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                          : 'bg-[#0b1742] border-[#3b82f6]/60 text-[#cbd5e1]'
                      }`}
                    >
                      2 Players (1 Bot)
                    </button>
                    <button
                      type="button"
                      onClick={() => setComputerMode('3bot')}
                      className={`h-11 rounded-xl border-2 font-black text-xs ${
                        computerMode === '3bot'
                          ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                          : 'bg-[#0b1742] border-[#3b82f6]/60 text-[#cbd5e1]'
                      }`}
                    >
                      4 Players (3 Bots)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onStartOffline(computerMode);
                    }}
                    className="w-full h-12 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-base text-[#451a03] shadow-[0_4px_0_#78350f]"
                  >
                    PLAY NOW (+₹{offlinePrize})
                  </button>
                </>
              )}

              {/* PASS N PLAY MODAL */}
              {activeModal === 'passnplay' && (
                <>
                  <p className="text-xs text-[#bfdbfe] text-center">
                    Ek hi phone par doston ya family ke saath turn-by-turn Ludo khelo.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPassMode('2p')}
                      className={`h-11 rounded-xl border-2 font-black text-xs ${
                        passMode === '2p'
                          ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                          : 'bg-[#0b1742] border-[#3b82f6]/60 text-[#cbd5e1]'
                      }`}
                    >
                      2 Friends
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassMode('4p')}
                      className={`h-11 rounded-xl border-2 font-black text-xs ${
                        passMode === '4p'
                          ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                          : 'bg-[#0b1742] border-[#3b82f6]/60 text-[#cbd5e1]'
                      }`}
                    >
                      4 Friends
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onStartOffline(passMode);
                    }}
                    className="w-full h-12 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-base text-[#451a03] shadow-[0_4px_0_#78350f]"
                  >
                    START MATCH
                  </button>
                </>
              )}

              {/* SETTINGS MODAL */}
              {activeModal === 'settings' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`w-full h-11 rounded-xl border-2 font-black text-sm flex items-center justify-between px-4 ${
                      soundOn
                        ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                        : 'bg-[#0b1742] border-[#475569] text-[#cbd5e1]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      Dice &amp; Pawn Sound
                    </span>
                    <span>{soundOn ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleVibrate}
                    className={`w-full h-11 rounded-xl border-2 font-black text-sm flex items-center justify-between px-4 ${
                      vibrateOn
                        ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                        : 'bg-[#0b1742] border-[#475569] text-[#cbd5e1]'
                    }`}
                  >
                    <span>Turn Mobile Vibration</span>
                    <span>{vibrateOn ? 'ON' : 'OFF'}</span>
                  </button>
                  {isAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        closeModal();
                        onOpenAdmin();
                      }}
                      className="w-full h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-sm text-[#451a03] inline-flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Admin Controls (Time / Prize / Entry)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#ef4444] to-[#991b1b] border border-[#fca5a5] font-black text-sm text-white"
                  >
                    Back to GGB system
                  </button>
                </div>
              )}

              {/* LIVE / INBOX TABLES */}
              {(activeModal === 'live' || activeModal === 'inbox') && (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#bfdbfe]">
                    Online waiting tables (auto-updating):
                  </p>
                  {openPublicRooms.length === 0 ? (
                    <div className="rounded-xl bg-[#071133] border border-[#3b82f6]/50 p-4 text-center space-y-2">
                      <p className="text-xs text-[#93c5fd] leading-relaxed">
                        Online live tables ke liye Firebase setup chahiye. Abhi aap <strong>Computer Bots</strong> ya <strong>Pass N Play</strong> khel sakte hain.
                      </p>
                      <button
                        type="button"
                        onClick={() => openModal('computer')}
                        className="px-4 h-9 rounded-full bg-gradient-to-b from-[#22c55e] to-[#15803d] text-xs font-black text-[#041f0e]"
                      >
                        Play vs Computer
                      </button>
                    </div>
                  ) : (
                    openPublicRooms.map((tbl) => (
                      <div
                        key={tbl.roomCode}
                        className="rounded-xl bg-[#071133] border border-[#22c55e]/60 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-8 h-8 rounded-full border border-white flex items-center justify-center text-xs font-black text-white shrink-0"
                            style={{ background: COLORS[tbl.playerColors[0] ?? 0] }}
                          >
                            {(tbl.playerNames[0] || 'P').slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-white truncate">
                              {tbl.playerNames[0] || 'Online Player'}
                            </p>
                            <p className="text-[10.5px] text-[#86efac]">
                              {tbl.maxPlayers}P Match • {tbl.playerUids.length}/{tbl.maxPlayers} joined
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={onlineLoading}
                          onClick={() => {
                            closeModal();
                            onJoinOnlineRoom(tbl.roomCode);
                          }}
                          className="h-8 px-3.5 rounded-full bg-gradient-to-b from-[#22c55e] to-[#15803d] text-xs font-black text-[#041f0e] shrink-0"
                        >
                          JOIN
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* GEMS MODAL */}
              {activeModal === 'gems' && (
                <div className="space-y-3 text-center">
                  <div className="text-3xl font-black text-[#38bdf8]">{hub.gems} Gems</div>
                  <p className="text-xs text-[#bfdbfe]">
                    Daily Chest, Quests, aur Lucky Spin se free Gems jeetkar board themes unlock karein.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openModal('spin')}
                      className="h-10 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] font-black text-xs text-[#451a03]"
                    >
                      Spin for Gems
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal('events')}
                      className="h-10 rounded-xl bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] font-black text-xs text-white"
                    >
                      Daily Quests
                    </button>
                  </div>
                </div>
              )}

              {/* COINS / WALLET MODAL */}
              {activeModal === 'coins' && (
                <div className="space-y-3 text-center">
                  <div className="text-3xl font-black text-[#fde047]">{formatINR(balance)}</div>
                  <p className="text-xs text-[#bfdbfe]">
                    Aapka GGB system wallet balance. Ludo jeet, Free Bonus, aur Spin rewards seedha yahi judte hain.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleClaimFreeBonus}
                      className="h-10 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] font-black text-xs text-[#041f0e]"
                    >
                      Claim Free ({freeLeft}/5)
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal('spin')}
                      className="h-10 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] font-black text-xs text-[#451a03]"
                    >
                      Lucky Spin ({spinsLeft})
                    </button>
                  </div>
                </div>
              )}

              {/* SHOP / INVENTORY */}
              {activeModal === 'shop' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#bfdbfe] flex items-center justify-between">
                    <span>Board &amp; Hub Themes</span>
                    <span className="font-black text-[#38bdf8]">Gems: {hub.gems}</span>
                  </p>
                  {HUB_THEMES.map((theme) => {
                    const owned = hub.ownedThemes.includes(theme.id);
                    const equipped = hub.activeTheme === theme.id;
                    return (
                      <div
                        key={theme.id}
                        className="rounded-xl bg-[#071133] border border-[#3b82f6]/60 p-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-10 h-10 rounded-lg border-2 border-white/60 shrink-0 shadow"
                            style={{ background: theme.swatch }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-black text-white truncate">{theme.name}</p>
                            <p className="text-[10.5px] text-[#93c5fd] leading-tight">{theme.desc}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBuyOrEquipTheme(theme)}
                          className={`h-8 px-3 rounded-lg text-[11px] font-black shrink-0 ${
                            equipped
                              ? 'bg-[#16a34a] text-white'
                              : owned
                                ? 'bg-[#2563eb] text-white'
                                : 'bg-gradient-to-b from-[#fde047] to-[#d97706] text-[#451a03]'
                          }`}
                        >
                          {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `${theme.costGems} 💎`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* STARTER PACK */}
              {activeModal === 'starter' && (
                <div className="space-y-3 text-center">
                  <Sparkles className="w-10 h-10 text-[#fde047] mx-auto" />
                  <p className="text-sm font-black text-white">Welcome Bundle: +₹25 &amp; +25 Gems</p>
                  <p className="text-xs text-[#bfdbfe]">
                    Naye Ludo players ke liye free welcome starter reward — ek baar turant claim karein!
                  </p>
                  <button
                    type="button"
                    disabled={hub.starterClaimed}
                    onClick={handleClaimStarter}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] font-black text-sm text-[#451a03] disabled:opacity-50"
                  >
                    {hub.starterClaimed ? 'ALREADY CLAIMED ✓' : 'CLAIM WELCOME PACK'}
                  </button>
                </div>
              )}

              {/* VIP STATS */}
              {activeModal === 'vip' && (
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="rounded-xl bg-[#071133] border border-[#facc15]/50 p-3">
                    <div className="text-[10px] text-[#93c5fd] font-bold">LEVEL</div>
                    <div className="text-2xl font-black text-[#fde047]">LV {hub.level}</div>
                  </div>
                  <div className="rounded-xl bg-[#071133] border border-[#facc15]/50 p-3">
                    <div className="text-[10px] text-[#93c5fd] font-bold">TOTAL WINS</div>
                    <div className="text-2xl font-black text-[#4ade80]">{wonCount}</div>
                  </div>
                  <div className="rounded-xl bg-[#071133] border border-[#facc15]/50 p-3">
                    <div className="text-[10px] text-[#93c5fd] font-bold">WALLET</div>
                    <div className="text-lg font-black text-white">{formatINR(balance)}</div>
                  </div>
                  <div className="rounded-xl bg-[#071133] border border-[#facc15]/50 p-3">
                    <div className="text-[10px] text-[#93c5fd] font-bold">NET PROFIT</div>
                    <div className="text-lg font-black text-[#38bdf8]">{formatINR(profit)}</div>
                  </div>
                </div>
              )}

              {/* SEASON 28 PASS */}
              {activeModal === 'season' && (
                <div className="space-y-3 text-center">
                  <div className="rounded-xl bg-gradient-to-b from-[#7e22ce] to-[#3b0764] border-2 border-[#facc15] p-3">
                    <p className="text-xs font-black text-[#fde047]">SEASON 28 MILESTONE</p>
                    <p className="text-lg font-black text-white mt-0.5">+₹100 &amp; +20 Gems</p>
                  </div>
                  <button
                    type="button"
                    disabled={hub.seasonClaimed}
                    onClick={handleClaimSeason}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] font-black text-sm text-[#451a03] disabled:opacity-50"
                  >
                    {hub.seasonClaimed ? 'SEASON REWARD CLAIMED ✓' : 'CLAIM SEASON 28'}
                  </button>
                </div>
              )}

              {/* DAILY EVENTS & QUESTS */}
              {activeModal === 'events' && (
                <div className="space-y-2.5">
                  {quests.map((q) => {
                    const claimed = hub.questsClaimed.includes(q.id);
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl bg-[#071133] border border-[#3b82f6]/60 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-black text-white">{q.title}</p>
                          <p className="text-[10.5px] text-[#93c5fd]">{q.desc}</p>
                          <p className="text-[10.5px] font-bold text-[#fde047] mt-0.5">
                            Reward: +₹{q.coins} &amp; +{q.gems} Gems
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={claimed || !q.ready}
                          onClick={() => handleClaimQuest(q.id, q.coins, q.gems, q.title)}
                          className={`h-8 px-3 rounded-lg text-[11px] font-black shrink-0 ${
                            claimed
                              ? 'bg-[#1e293b] text-[#94a3b8]'
                              : q.ready
                                ? 'bg-gradient-to-b from-[#22c55e] to-[#15803d] text-[#041f0e]'
                                : 'bg-[#1e3a8a] text-[#93c5fd]'
                          }`}
                        >
                          {claimed ? 'DONE' : q.ready ? 'CLAIM' : 'LOCKED'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* RULES */}
              {activeModal === 'rules' && (
                <ul className="text-xs text-[#dbeafe] space-y-2 list-disc pl-4 leading-relaxed">
                  <li>Apne turn par glowing dice ko touch karein — <strong>mobile vibrate</strong> karega jab aapka chance aayega.</li>
                  <li><strong>6</strong> aane par goti ghar se bahar nikalti hai aur bonus roll milta hai.</li>
                  <li>Lagatar <strong>3 six</strong> aane par chance skip ho jata hai.</li>
                  <li>Star boxes safe hain. Opponent ki goti kaatne par bonus chance milta hai.</li>
                  <li>Timer khatam hone par heart kam hota hai aur chance opponent ko chala jata hai.</li>
                </ul>
              )}

              {/* QUICK DICE DUEL (embeds existing LudoDiceDuelCard) */}
              {activeModal === 'diceduel' && <div>{diceDuelSlot}</div>}

              {/* TOURNAMENT */}
              {activeModal === 'tournament' && (
                <div className="space-y-3 text-center">
                  <div className="rounded-xl bg-gradient-to-b from-[#78350f] to-[#451a03] border-2 border-[#fde047] p-3">
                    <p className="text-xs font-black text-[#fde047]">4-PLAYER KNOCKOUT CUP</p>
                    <p className="text-lg font-black text-white mt-0.5">Grand Prize: +₹20</p>
                    <p className="text-[11px] text-[#fef08a] mt-1">
                      3 opponents ko haraao aur trophy jeeto!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onStartOffline('3bot');
                    }}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-sm text-[#451a03] shadow-[0_3px_0_#78350f]"
                  >
                    JOIN TOURNAMENT MATCH
                  </button>
                </div>
              )}

              {/* MINI SNAKES & LADDERS SPRINT */}
              {activeModal === 'snakes' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: 20 }, (_, i) => 20 - i).map((cell) => {
                      const isPlayer = snakePos === cell;
                      const isLadder = Boolean(SNAKE_LADDERS[cell]);
                      const isSnake = Boolean(SNAKE_BITES[cell]);
                      return (
                        <div
                          key={cell}
                          className={`relative h-10 rounded-lg border text-[11px] font-black flex flex-col items-center justify-center ${
                            cell === 20
                              ? 'bg-[#eab308] border-white text-[#451a03]'
                              : isLadder
                                ? 'bg-[#166534] border-[#4ade80] text-[#bbf7d0]'
                                : isSnake
                                  ? 'bg-[#7f1d1d] border-[#f87171] text-[#fecaca]'
                                  : 'bg-[#0b1f54] border-[#3b82f6]/50 text-[#e2e8f0]'
                          }`}
                        >
                          <span>{cell}</span>
                          {isLadder && <span className="text-[8px] leading-none">↑{SNAKE_LADDERS[cell]}</span>}
                          {isSnake && <span className="text-[8px] leading-none">↓{SNAKE_BITES[cell]}</span>}
                          {isPlayer && (
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#facc15] border-2 border-[#0f172a] shadow" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs font-bold text-[#fde047] text-center">{snakeMsg}</p>
                  <button
                    type="button"
                    disabled={snakeBusy}
                    onClick={handleSnakeRoll}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] border-2 border-[#bbf7d0] font-black text-sm text-[#041f0e] disabled:opacity-60"
                  >
                    {snakeWon
                      ? 'PLAY AGAIN'
                      : snakeBusy
                        ? `Rolling (${snakeDie})...`
                        : `ROLL DICE (Last: ${snakeDie})`}
                  </button>
                </div>
              )}

              {/* LUCKY SPIN WHEEL */}
              {activeModal === 'spin' && (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative w-56 h-56 flex items-center justify-center">
                    {/* Pointer */}
                    <div
                      className="absolute -top-2 z-20 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-[#fde047] drop-shadow"
                      aria-hidden="true"
                    />
                    <div
                      className="relative w-52 h-52 rounded-full border-4 border-[#fde047] shadow-[0_0_24px_rgba(250,204,21,0.45)] overflow-hidden"
                      style={{
                        background: `conic-gradient(${SPIN_PRIZES.map(
                          (p, idx) =>
                            `${p.color} ${idx * 60}deg ${(idx + 1) * 60}deg`
                        ).join(', ')})`,
                        transform: `rotate(${wheelAngle}deg)`,
                        transition: 'transform 3s cubic-bezier(0.17, 0.67, 0.14, 1)',
                      }}
                    >
                      {SPIN_PRIZES.map((p, idx) => (
                        <span
                          key={p.label}
                          className="absolute left-1/2 top-1/2 text-[11px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] whitespace-nowrap"
                          style={{
                            transform: `rotate(${idx * 60 + 30}deg) translateY(-68px) translateX(-50%)`,
                            transformOrigin: '0 0',
                          }}
                        >
                          {p.label}
                        </span>
                      ))}
                    </div>
                    <span className="w-10 h-10 rounded-full bg-gradient-to-b from-[#fde047] to-[#b45309] border-2 border-white shadow absolute grid place-items-center text-[10px] font-black text-[#451a03]">
                      GO
                    </span>
                  </div>
                  {wheelResult && (
                    <p className="text-xs font-black text-[#4ade80] text-center">{wheelResult}</p>
                  )}
                  <button
                    type="button"
                    disabled={wheelSpinning || spinsLeft <= 0}
                    onClick={handleSpinWheel}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] border-2 border-[#fef9c3] font-black text-sm text-[#451a03] disabled:opacity-50"
                  >
                    {wheelSpinning
                      ? 'Spinning...'
                      : spinsLeft > 0
                        ? `SPIN NOW (${spinsLeft} left)`
                        : 'Aaj ke Spins Khatam'}
                  </button>
                </div>
              )}

              {/* SOCIAL */}
              {activeModal === 'social' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#071133] border border-[#3b82f6]/60 p-3 flex items-center gap-3">
                    <img
                      src={avatarSrc}
                      alt={playerName}
                      className="w-11 h-11 rounded-lg border-2 border-[#facc15] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-black text-white truncate">{playerName}</p>
                      <p className="text-[11px] text-[#93c5fd] truncate">
                        Local Mode — Computer &amp; Pass N Play Active
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyShareLink();
                    }}
                    className="w-full h-11 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] font-black text-sm text-[#041f0e] inline-flex items-center justify-center gap-2"
                  >
                    {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedInvite ? 'Invite Link Copied!' : 'Copy Invite Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('friends')}
                    className="w-full h-10 rounded-xl bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] font-black text-xs text-white inline-flex items-center justify-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    Private Room Code Banao
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('passnplay')}
                    className="w-full h-10 rounded-xl bg-gradient-to-b from-[#fde047] to-[#d97706] font-black text-xs text-[#451a03]"
                  >
                    Start Pass N Play Match
                  </button>
                </div>
              )}

              {/* PROFILE */}
              {activeModal === 'profile' && (
                <div className="space-y-3 text-center">
                  <img
                    src={avatarSrc}
                    alt={playerName}
                    className="w-20 h-20 rounded-2xl border-2 border-[#facc15] object-cover mx-auto shadow-lg"
                  />
                  <div>
                    <p className="text-lg font-black text-white">{playerName}</p>
                    <p className="text-xs text-[#93c5fd]">
                      Level {hub.level} • {hub.xp % 100}/100 XP
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg bg-[#071133] border border-[#3b82f6]/50 p-2">
                      <p className="text-[#93c5fd]">Wins</p>
                      <p className="font-black text-[#4ade80]">{wonCount}</p>
                    </div>
                    <div className="rounded-lg bg-[#071133] border border-[#3b82f6]/50 p-2">
                      <p className="text-[#93c5fd]">Gems</p>
                      <p className="font-black text-[#38bdf8]">{hub.gems}</p>
                    </div>
                    <div className="rounded-lg bg-[#071133] border border-[#3b82f6]/50 p-2">
                      <p className="text-[#93c5fd]">Wallet</p>
                      <p className="font-black text-[#fde047]">₹{Math.floor(balance)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal('computer')}
                    className="w-full h-10 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] font-black text-xs text-[#041f0e]"
                  >
                    Play vs Computer
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
