import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Copy,
  Check,
  ExternalLink,
  Pencil,
  HelpCircle,
  X,
  Share2,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';

export type EarnMainTab = 'DASHBOARD' | 'REFERRAL' | 'COMMISSION';
type RewardSwitch = 'YOU' | 'FRIEND';
type ReferralSubTab = 'CAMPAIGNS' | 'ASSETS';
type DateRange = 'Last 7D' | 'Last 30D' | 'All Time';

interface EarnPageProps {
  activeTab: EarnMainTab;
}

interface CampaignItem {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  youRate: number;
  friendRate: number;
  code: string;
}

const DEFAULT_CAMPAIGNS: CampaignItem[] = [
  {
    id: 'cmp_default',
    name: 'Default campaign',
    isDefault: true,
    createdAt: '11/13/2026',
    youRate: 100,
    friendRate: 0,
    code: 'WWWXQJ9Z9',
  },
];

const FAQ_ITEMS = [
  {
    q: 'What is Refer & Earn?',
    a: 'Invite friends using your referral code or link. Every time they link their mobile number, meet wager milestones, or play games, you earn instant bonuses and ongoing wager commission.',
  },
  {
    q: 'How do I invite a friend?',
    a: 'Tap the green WhatsApp button, press the share icon, or copy your referral code/link under the Referral tab and send it to friends.',
  },
  {
    q: 'How do Task Rewards work?',
    a: 'Earn ₹30 when a referred friend links their mobile number, plus ₹80 as soon as they complete ₹1,000 in effective wagers.',
  },
  {
    q: 'How is Daily Commission calculated?',
    a: 'You receive 0.8% of your referred friends’ effective wagers across supported Originals, Casino, and Games. Commission is calculated and settled automatically each day.',
  },
  {
    q: 'Where can I check task progress and commission?',
    a: 'Open the Commission tab to track Campaign Earnings, Conversion Funnel stats, Referral Task Stats, and active Earning Users in real time.',
  },
  {
    q: 'What benefits can my friend receive?',
    a: 'Friends who join via your link unlock a mobile link bonus, first deposit match bonus, and daily wager cashback benefits.',
  },
  {
    q: "Why haven't I received my reward?",
    a: 'Make sure your friend registered through your referral link/code, linked their mobile number, and met the required effective wager target. Rewards reflect after round settlement.',
  },
];

const PROMO_ASSETS = [
  {
    id: 'asset_1',
    title: 'Refer & Earn ₹110 Bonus Pack',
    subtitle: 'Instant ₹30 + ₹80 task rewards per active friend',
    bg: 'from-[#0f3d7a] via-[#0d2a52] to-[#0a1628]',
    accent: 'text-sky-300',
  },
  {
    id: 'asset_2',
    title: '0.8% Lifetime Wager Commission',
    subtitle: 'Daily automated payouts directly to your wallet',
    bg: 'from-[#0d4d2c] via-[#0c3120] to-[#081912]',
    accent: 'text-emerald-300',
  },
  {
    id: 'asset_3',
    title: 'VIP Friends Club Banner',
    subtitle: 'Share your custom link on WhatsApp & Telegram groups',
    bg: 'from-[#4f2f08] via-[#2b1a09] to-[#120d08]',
    accent: 'text-amber-300',
  },
];

/* Crisp WhatsApp brand chat glyph */
const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.14.11-1.84-.12-.42-.14-.97-.32-1.67-.63-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.59-1.2-3.04 0-1.44.75-2.15 1.02-2.44.27-.29.59-.36.79-.36.2 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.82 2.02.89 2.16.07.15.12.32.02.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38z" />
  </svg>
);

/* Glossy blue magnifying glass icon matching FAQ rows in reference */
const FaqSearchIcon: React.FC = () => (
  <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="faqLensGrad" cx="35%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#a5f3fc" />
        <stop offset="55%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0369a1" />
      </radialGradient>
    </defs>
    <path
      d="M15.8 15.8l4.4 4.4"
      stroke="#94a3b8"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <circle cx="10.5" cy="10.5" r="6.5" fill="url(#faqLensGrad)" stroke="#7dd3fc" strokeWidth="1" />
    <ellipse cx="8.6" cy="8.2" rx="2.1" ry="1.1" transform="rotate(-32 8.6 8.2)" fill="white" fillOpacity="0.6" />
  </svg>
);

/* Minimal open box empty state matching Commission tab in reference */
const EmptyInboxIcon: React.FC = () => (
  <svg className="w-[68px] h-[54px] text-[#3a4252]" viewBox="0 0 80 64" fill="none" aria-hidden="true">
    <path
      d="M14 22l11-12h30l11 12v24a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V22z"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    <path
      d="M14 22h17l4 8h10l4-8h17"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M35 30h10"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

const STORAGE_KEY = 'ggb_earn_campaigns_v1';

export const EarnPage: React.FC<EarnPageProps> = ({ activeTab: mainTab }) => {
  const [rewardSwitch, setRewardSwitch] = useState<RewardSwitch>('YOU');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const [referralSubTab, setReferralSubTab] = useState<ReferralSubTab>('CAMPAIGNS');
  const [sortBy, setSortBy] = useState<'Default sort' | 'Newest' | 'Split rate'>('Default sort');
  const [showSortMenu, setShowSortMenu] = useState(false);

  const [campaigns, setCampaigns] = useState<CampaignItem[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_CAMPAIGNS;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_CAMPAIGNS;
  });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<CampaignItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formYouRate, setFormYouRate] = useState(100);

  const [campaignRange, setCampaignRange] = useState<DateRange>('Last 7D');
  const [funnelRange, setFunnelRange] = useState<DateRange>('Last 7D');
  const [selectedCampaignFilter, setSelectedCampaignFilter] = useState('All Campaign');
  const [userSort, setUserSort] = useState<'Recently Active' | 'Highest Earn'>('Recently Active');
  const [showTooltip, setShowTooltip] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showFloatingWa, setShowFloatingWa] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const primaryWaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(campaigns));
    } catch {
      // ignore storage errors
    }
  }, [campaigns]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Show floating WhatsApp CTA pill when primary CTA is scrolled out (or on Referral/Commission tabs)
  useEffect(() => {
    if (mainTab !== 'DASHBOARD') {
      setShowFloatingWa(true);
      return;
    }
    const checkScroll = () => {
      if (!primaryWaRef.current) {
        setShowFloatingWa(window.scrollY > 180);
        return;
      }
      const rect = primaryWaRef.current.getBoundingClientRect();
      setShowFloatingWa(rect.bottom < 120);
    };
    checkScroll();
    window.addEventListener('scroll', checkScroll, { passive: true });
    return () => window.removeEventListener('scroll', checkScroll);
  }, [mainTab]);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2200);
  };

  const defaultCampaign = campaigns[0] || DEFAULT_CAMPAIGNS[0];
  const makeLink = (code: string) => `ggbsystem.win/r/${code}`;

  const handleCopy = (text: string, label: string, idKey?: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (idKey) {
      setCopiedId(idKey);
      setTimeout(() => setCopiedId((curr) => (curr === idKey ? null : curr)), 1600);
    }
    showToast(`${label} copied!`);
  };

  const handleWhatsAppShare = (code: string = defaultCampaign.code) => {
    const shareText = `Join me on GGB system & get bonus rewards! Use my link: https://${makeLink(code)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    showToast('WhatsApp invite message copied — ready to send!');
  };

  const openCreateCampaign = () => {
    setEditingCampaign(null);
    setFormName('');
    setFormYouRate(80);
    setShowCreateModal(true);
  };

  const openEditCampaign = (cmp: CampaignItem) => {
    setEditingCampaign(cmp);
    setFormName(cmp.name);
    setFormYouRate(cmp.youRate);
    setShowCreateModal(true);
  };

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    if (!trimmed) return;
    const clampedYou = Math.max(0, Math.min(100, Math.round(formYouRate)));

    if (editingCampaign) {
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === editingCampaign.id
            ? { ...c, name: trimmed, youRate: clampedYou, friendRate: 100 - clampedYou }
            : c
        )
      );
      showToast('Campaign updated');
    } else {
      const code = Math.random().toString(36).substring(2, 11).toUpperCase();
      const now = new Date();
      const createdAt = `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
      setCampaigns((prev) => [
        ...prev,
        {
          id: 'cmp_' + Date.now(),
          name: trimmed,
          isDefault: false,
          createdAt,
          youRate: clampedYou,
          friendRate: 100 - clampedYou,
          code,
        },
      ]);
      showToast('New campaign created!');
    }
    setShowCreateModal(false);
  };

  const sortedCampaigns = [...campaigns].sort((a, b) => {
    if (sortBy === 'Newest') return b.id.localeCompare(a.id);
    if (sortBy === 'Split rate') return b.youRate - a.youRate;
    return a.isDefault ? -1 : b.isDefault ? 1 : 0;
  });

  const cycleDateRange = (curr: DateRange): DateRange => {
    if (curr === 'Last 7D') return 'Last 30D';
    if (curr === 'Last 30D') return 'All Time';
    return 'Last 7D';
  };

  return (
    <div className="min-h-[calc(100vh-155px)] bg-[#0c0e14] text-slate-100 pb-28">
      {/* Subtle Toast */}
      {toast && (
        <div className="fixed top-[160px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-[#16c60c] text-[#051b05] text-xs font-extrabold shadow-[0_8px_24px_rgba(22,198,12,0.4)] flex items-center gap-1.5 whitespace-nowrap">
          <Check className="w-3.5 h-3.5 stroke-[3]" />
          <span>{toast}</span>
        </div>
      )}

      {/* ============================ DASHBOARD TAB ============================ */}
      {mainTab === 'DASHBOARD' && (
        <div className="px-3.5 pt-3.5 space-y-4">
          {/* Hero Stats Blue Gradient Banner */}
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#0b5ed7] via-[#0d47a1] to-[#0a2d62] border border-sky-400/20 px-4 py-6 shadow-[0_12px_30px_rgba(11,94,215,0.28)]">
            <div className="absolute inset-x-0 top-0 h-20 bg-[radial-gradient(ellipse_at_top,rgba(125,211,252,0.26),transparent_70%)] pointer-events-none" />
            <div className="relative z-10 grid grid-cols-2 gap-3 text-center">
              <div className="space-y-1">
                <div className="text-[28px] leading-tight font-extrabold font-display tracking-tight text-white tabular-nums drop-shadow-sm">
                  ₹125.22Cr
                </div>
                <div className="text-[12px] font-medium text-sky-100/85 leading-snug">
                  Total Commission
                  <br />
                  Since 2025
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[28px] leading-tight font-extrabold font-display tracking-tight text-white tabular-nums drop-shadow-sm">
                  1208712
                </div>
                <div className="text-[12px] font-medium text-sky-100/85 leading-snug">
                  Total Referrals
                  <br />
                  Since 2025
                </div>
              </div>
            </div>
          </div>

          {/* Primary WhatsApp Share Row */}
          <div ref={primaryWaRef} className="flex items-center gap-2.5">
            <button
              onClick={() => handleWhatsAppShare()}
              className="flex-1 h-[48px] rounded-xl bg-gradient-to-b from-[#1ee61e] to-[#12c712] hover:brightness-105 text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(24,214,24,0.3)] active:scale-[0.98] transition-all cursor-pointer"
            >
              <WhatsAppGlyph className="w-[20px] h-[20px]" />
              <span>WhatsApp</span>
            </button>

            <button
              onClick={() => handleCopy(`https://${makeLink(defaultCampaign.code)}`, 'Invite link')}
              aria-label="Copy invite link"
              className="w-[50px] h-[48px] rounded-xl bg-[#1a202c] border border-white/[0.08] hover:border-white/20 text-slate-300 hover:text-white flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-[18px] h-[18px]" />
            </button>
          </div>

          {/* For each friend referred */}
          <div className="space-y-2.5 pt-1">
            <h2 className="text-[13.5px] font-semibold text-slate-200 px-0.5">
              For each friend referred
            </h2>

            <div className="rounded-2xl bg-[#161b25] border border-white/[0.06] overflow-hidden shadow-lg">
              {/* Toggle Bar */}
              <div className="p-2.5 pb-1.5">
                <div className="grid grid-cols-2 bg-[#0d1118] rounded-xl p-1 gap-1 border border-white/[0.04]">
                  <button
                    onClick={() => setRewardSwitch('YOU')}
                    className={`py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                      rewardSwitch === 'YOU'
                        ? 'bg-[#283141] text-white shadow-sm'
                        : 'text-[#8c96a5] hover:text-slate-200'
                    }`}
                  >
                    You get
                  </button>
                  <button
                    onClick={() => setRewardSwitch('FRIEND')}
                    className={`py-2 rounded-lg text-[13px] font-bold transition-all cursor-pointer ${
                      rewardSwitch === 'FRIEND'
                        ? 'bg-[#283141] text-white shadow-sm'
                        : 'text-[#8c96a5] hover:text-slate-200'
                    }`}
                  >
                    Your friend gets
                  </button>
                </div>
              </div>

              {/* Reward Rows */}
              <div className="px-3.5 pb-2 divide-y divide-white/[0.06] text-[12.5px]">
                {rewardSwitch === 'YOU' ? (
                  <>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">Friend links their mobile number</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">₹30</span>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">Friend reaches ₹1,000 in effective wagers</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">₹80</span>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">Friend bets</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">
                        0.8% of effective wagers
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">Links mobile number bonus</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">₹30</span>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">First deposit match bonus</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">
                        Up to 150%
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-2">
                      <span className="text-slate-300">Daily wager cashback</span>
                      <span className="font-extrabold text-white tabular-nums shrink-0">
                        0.5% daily
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* FAQ Section */}
          <div className="pt-2 space-y-2.5">
            <h2 className="text-[19px] font-extrabold font-display text-white px-0.5 tracking-tight">
              FAQ
            </h2>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full py-3.5 px-0.5 flex items-center justify-between gap-3 text-left active:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FaqSearchIcon />
                        <span className="text-[13px] font-semibold text-slate-100 leading-snug">
                          {item.q}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-3.5 pl-7 pr-2 text-[12px] text-slate-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============================ REFERRAL TAB ============================ */}
      {mainTab === 'REFERRAL' && (
        <div className="px-3.5 pt-3.5 space-y-4">
          {/* Segmented Pill Toggle: Campaigns | Assets */}
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#151a24] border border-white/[0.05]">
            <button
              onClick={() => setReferralSubTab('CAMPAIGNS')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                referralSubTab === 'CAMPAIGNS'
                  ? 'bg-[#283141] text-white shadow-sm'
                  : 'text-[#8c96a5] hover:text-slate-200'
              }`}
            >
              Campaigns
            </button>
            <button
              onClick={() => setReferralSubTab('ASSETS')}
              className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                referralSubTab === 'ASSETS'
                  ? 'bg-[#283141] text-white shadow-sm'
                  : 'text-[#8c96a5] hover:text-slate-200'
              }`}
            >
              Assets
            </button>
          </div>

          {referralSubTab === 'CAMPAIGNS' ? (
            <div className="space-y-3.5">
              {/* Toolbar: Default sort | Create Campaign */}
              <div className="flex items-center justify-between relative">
                <div className="relative">
                  <button
                    onClick={() => setShowSortMenu((v) => !v)}
                    className="flex items-center gap-1.5 text-[13.5px] font-bold text-slate-100 cursor-pointer"
                  >
                    <span>{sortBy}</span>
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  </button>
                  {showSortMenu && (
                    <div className="absolute left-0 top-7 z-30 w-36 rounded-xl bg-[#1a202c] border border-white/10 shadow-2xl overflow-hidden py-1">
                      {(['Default sort', 'Newest', 'Split rate'] as const).map((opt) => (
                        <button
                          key={opt}
                          onClick={() => {
                            setSortBy(opt);
                            setShowSortMenu(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-semibold hover:bg-white/[0.06] ${
                            sortBy === opt ? 'text-sky-400' : 'text-slate-300'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={openCreateCampaign}
                  className="text-[13.5px] font-bold text-slate-100 hover:text-white active:scale-95 transition-all cursor-pointer"
                >
                  Create Campaign
                </button>
              </div>

              {/* Campaign Cards */}
              {sortedCampaigns.map((cmp) => {
                const fullLink = makeLink(cmp.code);
                return (
                  <div
                    key={cmp.id}
                    className="rounded-2xl bg-[#151a24] border border-white/[0.06] p-4 shadow-xl space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-[15px] font-extrabold text-white leading-tight truncate">
                            {cmp.name}
                          </h3>
                          <button
                            onClick={() => openEditCampaign(cmp)}
                            aria-label="Edit campaign"
                            className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {cmp.isDefault && (
                            <span className="text-[10.5px] font-bold text-slate-300 bg-[#252d3c] px-2 py-0.5 rounded-md">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#8c96a5] tabular-nums">
                          Time Created: {cmp.createdAt}
                        </p>
                      </div>

                      <button
                        onClick={() => handleWhatsAppShare(cmp.code)}
                        aria-label="Share campaign"
                        className="w-8 h-8 rounded-lg bg-transparent hover:bg-white/[0.06] text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-[17px] h-[17px]" />
                      </button>
                    </div>

                    <div className="divide-y divide-white/[0.06] text-[12.5px]">
                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <span className="text-[#8c96a5]">Commission rate</span>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-slate-300">
                            You <strong className="text-white">{cmp.youRate}%</strong>
                          </span>
                          <span className="text-slate-300">
                            Referrals <strong className="text-white">{cmp.friendRate}%</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <span className="text-[#8c96a5] shrink-0">Referral Code</span>
                        <button
                          onClick={() => handleCopy(cmp.code, 'Referral code', `code_${cmp.id}`)}
                          className="flex items-center gap-2 text-white font-bold font-mono text-[12.5px] cursor-pointer hover:text-sky-300 transition-colors"
                        >
                          <span>{cmp.code}</span>
                          {copiedId === `code_${cmp.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between py-2.5 gap-3">
                        <span className="text-[#8c96a5] shrink-0">Link</span>
                        <button
                          onClick={() => handleCopy(`https://${fullLink}`, 'Referral link', `lnk_${cmp.id}`)}
                          className="flex items-center gap-2 text-white font-semibold text-[12px] min-w-0 cursor-pointer hover:text-sky-300 transition-colors"
                        >
                          <span className="truncate max-w-[205px]">{fullLink}</span>
                          {copiedId === `lnk_${cmp.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {PROMO_ASSETS.map((asset) => (
                <div
                  key={asset.id}
                  className={`rounded-2xl bg-gradient-to-br ${asset.bg} border border-white/10 p-4 space-y-3 shadow-lg`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${asset.accent}`}>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Share Kit</span>
                      </div>
                      <h4 className="text-[15px] font-extrabold text-white">{asset.title}</h4>
                      <p className="text-[12px] text-slate-300">{asset.subtitle}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5 text-white/80" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleWhatsAppShare(defaultCampaign.code)}
                      className="flex-1 py-2 rounded-xl bg-[#18d618] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <WhatsAppGlyph className="w-4 h-4" />
                      <span>Share Poster</span>
                    </button>
                    <button
                      onClick={() =>
                        handleCopy(
                          `${asset.title} — Join GGB system: https://${makeLink(defaultCampaign.code)}`,
                          'Share caption'
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =========================== COMMISSION TAB =========================== */}
      {mainTab === 'COMMISSION' && (
        <div className="px-3.5 pt-3.5 space-y-3.5">
          {/* Top Commission Balance Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#122645] via-[#131d2d] to-[#11151f] border border-sky-400/15 p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="text-[36px] leading-none font-black font-display text-white tabular-nums">
                ₹0
              </div>
              <button
                onClick={() => handleWhatsAppShare()}
                className="px-7 h-[42px] rounded-xl bg-gradient-to-b from-[#1ee61e] to-[#12c712] text-white text-[14.5px] font-extrabold shadow-[0_6px_16px_rgba(24,214,24,0.3)] active:scale-95 transition-all cursor-pointer"
              >
                Share
              </button>
            </div>

            <div className="grid grid-cols-2 pt-3 border-t border-white/[0.06] gap-3">
              <div>
                <div className="text-[11.5px] text-slate-400 font-medium">Total Commission</div>
                <div className="text-[14px] font-extrabold text-white tabular-nums mt-0.5">₹0</div>
              </div>
              <div className="text-right">
                <div className="text-[11.5px] text-slate-400 font-medium">Referrals</div>
                <div className="text-[14px] font-extrabold text-white tabular-nums mt-0.5">0</div>
              </div>
            </div>
          </div>

          {/* Campaign Earnings */}
          <div className="rounded-2xl bg-[#151a24] border border-white/[0.06] p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-[14.5px] font-extrabold text-white">Campaign Earnings</h3>
              <button
                onClick={() => setCampaignRange((r) => cycleDateRange(r))}
                className="flex items-center gap-1 text-[12px] font-bold text-sky-400 cursor-pointer"
              >
                <span>{campaignRange}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-0.5">
              <div className="text-[28px] leading-tight font-extrabold text-white tabular-nums">
                ₹0
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-[#8c96a5] relative">
                <span>Total Earnings</span>
                <button
                  onClick={() => setShowTooltip((v) => !v)}
                  aria-label="Earnings info"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
                {showTooltip && (
                  <div className="absolute left-0 top-6 z-20 w-60 p-2.5 rounded-xl bg-[#0d1118] border border-white/10 text-[11px] text-slate-300 shadow-2xl">
                    Includes task bonuses and 0.8% effective wager commission settled in {campaignRange}.
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.05]">
              {campaigns.map((cmp) => (
                <div key={cmp.id} className="flex items-center justify-between py-2.5 text-[12.5px]">
                  <span className="text-slate-300 truncate">{cmp.name}</span>
                  <span className="font-bold text-white tabular-nums">₹0</span>
                </div>
              ))}
            </div>
          </div>

          {/* Conversion Funnel */}
          <div className="rounded-2xl bg-[#151a24] border border-white/[0.06] p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-[14.5px] font-extrabold text-white">Conversion Funnel</h3>
              <button
                onClick={() => {
                  const opts = ['All Campaign', ...campaigns.map((c) => c.name)];
                  const nextIdx = (opts.indexOf(selectedCampaignFilter) + 1) % opts.length;
                  setSelectedCampaignFilter(opts[nextIdx]);
                }}
                className="flex items-center gap-1 text-[12px] font-bold text-sky-400 cursor-pointer max-w-[140px]"
              >
                <span className="truncate">{selectedCampaignFilter}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>

            <div className="flex items-start justify-between">
              <div>
                <div className="text-[28px] leading-tight font-extrabold text-white tabular-nums">
                  0
                </div>
                <div className="text-[12px] text-[#8c96a5]">Commission Users</div>
              </div>
              <button
                onClick={() => setFunnelRange((r) => cycleDateRange(r))}
                className="flex items-center gap-1 text-[12px] font-bold text-sky-400 pt-1.5 cursor-pointer"
              >
                <span>{funnelRange}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-1 border-t border-white/[0.06] divide-y divide-white/[0.06] text-[12.5px]">
              {['Visitors', 'Registrations', 'First Depositors', 'Commission Users'].map((label) => (
                <div key={label} className="flex items-center justify-between py-2.5">
                  <span className="text-slate-300">{label}</span>
                  <span className="font-bold text-white tabular-nums">0</span>
                </div>
              ))}
            </div>
          </div>

          {/* Referral Earnings Analysis */}
          <div className="rounded-2xl bg-[#151a24] border border-white/[0.06] p-4 space-y-3 shadow-lg">
            <h3 className="text-[14.5px] font-extrabold text-white">Referral Earnings Analysis</h3>

            <div className="rounded-xl bg-[#0e121a] border border-white/[0.05] overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-white/[0.05] text-[12.5px] font-bold text-slate-200">
                Referral Task Stats
              </div>
              <div className="grid grid-cols-3 px-3.5 py-2 text-[11px] font-medium text-[#8c96a5] border-b border-white/[0.05]">
                <span>Referral Task</span>
                <span className="text-center">Completed</span>
                <span className="text-right">Earnings</span>
              </div>
              <div className="divide-y divide-white/[0.05] text-[12.5px]">
                <div className="grid grid-cols-3 px-3.5 py-3 items-center">
                  <span className="text-slate-200">Referral Task 1</span>
                  <span className="text-center font-bold text-white tabular-nums">0</span>
                  <span className="text-right font-bold text-white tabular-nums">₹0</span>
                </div>
                <div className="grid grid-cols-3 px-3.5 py-3 items-center">
                  <span className="text-slate-200">Referral Task 2</span>
                  <span className="text-center font-bold text-white tabular-nums">0</span>
                  <span className="text-right font-bold text-white tabular-nums">₹0</span>
                </div>
              </div>
            </div>
          </div>

          {/* Earning Users */}
          <div className="rounded-2xl bg-[#151a24] border border-white/[0.06] p-4 space-y-2 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-[14.5px] font-extrabold text-white">Earning Users</h3>
              <button
                onClick={() =>
                  setUserSort((s) => (s === 'Recently Active' ? 'Highest Earn' : 'Recently Active'))
                }
                className="flex items-center gap-1 text-[12px] font-bold text-sky-400 cursor-pointer"
              >
                <span>{userSort}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11.5px] text-[#8c96a5]">Commission amount since October 1, 2026</p>

            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-center">
              <EmptyInboxIcon />
              <span className="text-[13px] font-medium text-[#8c96a5]">No more data available</span>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING WHATSAPP PILL ABOVE BOTTOM NAVBAR (matches scrolled state in reference video) */}
      {showFloatingWa && (
        <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-30">
          <div className="flex items-center h-[42px] rounded-full bg-gradient-to-b from-[#1ee61e] to-[#12c712] shadow-[0_8px_24px_rgba(24,214,24,0.45)] overflow-hidden text-white">
            <button
              onClick={() => handleWhatsAppShare()}
              className="h-full pl-5 pr-4 flex items-center gap-2 font-extrabold text-[14px] active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
            >
              <WhatsAppGlyph className="w-[18px] h-[18px]" />
              <span>WhatsApp</span>
            </button>
            <span className="w-px h-5 bg-white/30" />
            <button
              onClick={() => handleCopy(`https://${makeLink(defaultCampaign.code)}`, 'Invite link')}
              aria-label="Copy invite link"
              className="h-full pl-3.5 pr-4 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            >
              <ExternalLink className="w-[16px] h-[16px]" />
            </button>
          </div>
        </div>
      )}

      {/* CREATE / EDIT CAMPAIGN MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCampaign}
            className="w-full max-w-[360px] rounded-2xl bg-[#161c26] border border-white/10 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-[16px] font-extrabold text-white">
                {editingCampaign ? 'Edit Campaign' : 'Create Campaign'}
              </h4>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">Campaign Name</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., Telegram VIP Group"
                className="w-full rounded-xl bg-[#0d1118] border border-white/10 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-300">Commission Split</label>
                <span className="font-mono text-sky-400 tabular-nums">
                  You {formYouRate}% · Friend {100 - formYouRate}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={formYouRate}
                onChange={(e) => setFormYouRate(Number(e.target.value))}
                className="w-full accent-[#18d618]"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-b from-[#1ee61e] to-[#12c712] text-white font-extrabold text-sm shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
            >
              {editingCampaign ? 'Save Changes' : 'Create Campaign'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
