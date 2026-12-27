import React from 'react';
import {
  NavVipDiamond3D,
  NavEarnRupee3D,
  NavRaceTrophy3D,
  NavPromosGift3D,
} from './Silver3DIcons';

export type BottomNavTab = 'VIP' | 'EARN' | 'RACE' | 'PROMOS';

interface DremBottomNavProps {
  activeTab: BottomNavTab | null;
  onSelect: (tab: BottomNavTab) => void;
}

const NavGlow: React.FC = () => (
  <>
    <span className="pointer-events-none absolute -top-[9px] left-1/2 -translate-x-1/2 w-8 h-[3.5px] rounded-full bg-gradient-to-r from-[#fde047] via-[#ffd84d] to-[#f59e0b] shadow-[0_0_14px_4px_rgba(250,204,21,0.78)]" />
    <span className="pointer-events-none absolute -top-2 inset-x-1 bottom-0 rounded-b-xl bg-[radial-gradient(ellipse_at_top,rgba(250,204,21,0.3),transparent_68%)]" />
  </>
);

export const DremBottomNav: React.FC<DremBottomNavProps> = React.memo(
  ({ activeTab, onSelect }) => {
    const items: Array<{
      id: BottomNavTab;
      label: string;
      Icon: React.FC<{ active?: boolean; className?: string }>;
    }> = [
      { id: 'VIP', label: 'VIP', Icon: NavVipDiamond3D },
      { id: 'EARN', label: 'Earn', Icon: NavEarnRupee3D },
      { id: 'RACE', label: '₹30L Race', Icon: NavRaceTrophy3D },
      { id: 'PROMOS', label: 'Promos', Icon: NavPromosGift3D },
    ];

    return (
      <nav className="fixed bottom-0 left-0 right-0 max-w-[430px] mx-auto rounded-t-[18px] bg-[#1e232e]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-4 py-2 px-1.5 z-40 shadow-[0_-10px_28px_rgba(0,0,0,0.72)] gpu-layer">
        {items.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center gap-1 py-0.5 rounded-xl active:scale-95 transition-all group ${
                isActive ? 'text-[#fef08a]' : 'text-[#8c96a5] hover:text-white'
              }`}
            >
              {isActive && <NavGlow />}
              <Icon
                active={isActive}
                className={`relative z-10 w-[26px] h-[26px] group-hover:brightness-110 transition-all ${
                  isActive
                    ? 'drop-shadow-[0_0_10px_rgba(250,204,21,0.7)]'
                    : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]'
                }`}
              />
              <span className="relative z-10 text-[11px] leading-tight font-semibold whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    );
  }
);
