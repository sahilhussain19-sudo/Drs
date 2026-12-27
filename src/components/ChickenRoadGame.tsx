import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronLeft,
  Menu,
  Volume2,
  VolumeX,
  History,
  Wallet,
  X,
  BookOpen,
  LogOut,
  CheckCircle2,
  Coins,
  Plus,
  Minus,
} from 'lucide-react';
import { gameEngine } from '../services/gameEngine';
import { soundManager } from '../services/audio';
import graveyardBg from '../assets/images/cvz_graveyard_bg_1798048348642.jpg';

interface ChickenRoadGameProps {
  userBalance: number;
  onBack: () => void;
  onOpenWallet: () => void;
}

type Difficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
type GamePhase = 'IDLE' | 'PLAYING' | 'WON' | 'CAUGHT';

interface DifficultyConfig {
  label: string;
  lanes: number;
  winProbPerStep: number;
  multipliers: number[];
  riskLabel: string;
  accentClass: string;
}

interface ChickenRunRecord {
  id: string;
  difficulty: Difficulty;
  step: number;
  totalLanes: number;
  bet: number;
  multiplier: number;
  payout: number;
  result: 'WON' | 'CAUGHT';
}

const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  EASY: {
    label: 'EASY',
    lanes: 14,
    winProbPerStep: 0.88,
    multipliers: [1.07, 1.21, 1.38, 1.57, 1.79, 2.04, 2.33, 2.66, 3.04, 3.48, 3.98, 4.55, 5.21, 5.96],
    riskLabel: '12% zombie risk',
    accentClass: 'text-emerald-400',
  },
  MEDIUM: {
    label: 'MEDIUM',
    lanes: 13,
    winProbPerStep: 0.83,
    multipliers: [1.12, 1.32, 1.57, 1.88, 2.26, 2.72, 3.29, 3.98, 4.83, 5.88, 7.18, 8.79, 10.78],
    riskLabel: '17% zombie risk',
    accentClass: 'text-amber-400',
  },
  HARD: {
    label: 'HARD',
    lanes: 12,
    winProbPerStep: 0.785,
    // Matches the exact multiplier ladder shown in the reference video
    multipliers: [1.18, 1.46, 1.83, 2.31, 2.95, 3.81, 4.97, 6.55, 8.72, 11.75, 16.0, 22.1],
    riskLabel: '21.5% zombie risk',
    accentClass: 'text-orange-400',
  },
  EXPERT: {
    label: 'EXPERT',
    lanes: 10,
    winProbPerStep: 0.68,
    multipliers: [1.36, 1.98, 2.91, 4.29, 6.35, 9.42, 14.0, 20.9, 31.3, 47.0],
    riskLabel: '32% zombie risk',
    accentClass: 'text-rose-400',
  },
};

const DIFFICULTY_ORDER: Difficulty[] = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];
const QUICK_BETS = [3, 10, 20, 50, 100, 500, 1000];
const HISTORY_KEY = 'ggb_chicken_road_history_v1';
const LAST_WIN_KEY = 'ggb_cvz_last_win_v1';
const START_WIDTH = 166;
const LANE_WIDTH = 128;
const END_WIDTH = 110;

/* Rich layered Web Audio spooky-arcade sound engine matching reference video */
const cvzAudio = {
  ctx: null as AudioContext | null,
  noiseBuffer: null as AudioBuffer | null,
  getCtx(): AudioContext | null {
    if (!soundManager.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  },
  getNoise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.6);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  },
  playTap() {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // ignore
    }
  },
  playStart() {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Springy start bounce
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.11);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);

      // Subtle coin lock-in ping
      const ping = ctx.createOscillator();
      const pg = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1760, now + 0.03);
      ping.frequency.exponentialRampToValueAtTime(2349, now + 0.12);
      pg.gain.setValueAtTime(0.06, now + 0.03);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      ping.connect(pg);
      pg.connect(ctx.destination);
      ping.start(now + 0.03);
      ping.stop(now + 0.2);
    } catch {
      // ignore
    }
  },
  playJumpWhoosh() {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // 1. Fiery breath / flame poof blast (warm low-pass sweeping noise burst)
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = this.getNoise(ctx);
      const fireFilter = ctx.createBiquadFilter();
      fireFilter.type = 'lowpass';
      fireFilter.frequency.setValueAtTime(320, now);
      fireFilter.frequency.exponentialRampToValueAtTime(980, now + 0.08);
      fireFilter.frequency.exponentialRampToValueAtTime(240, now + 0.28);
      fireFilter.Q.value = 1.6;
      const fireGain = ctx.createGain();
      fireGain.gain.setValueAtTime(0.001, now);
      fireGain.gain.linearRampToValueAtTime(0.18, now + 0.045);
      fireGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      fireSrc.connect(fireFilter);
      fireFilter.connect(fireGain);
      fireGain.connect(ctx.destination);
      fireSrc.start(now);
      fireSrc.stop(now + 0.32);

      // 2. Soft low chesty poof/boom for blowing punch
      const boom = ctx.createOscillator();
      const bg = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(165, now);
      boom.frequency.exponentialRampToValueAtTime(52, now + 0.16);
      bg.gain.setValueAtTime(0.13, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      boom.connect(bg);
      bg.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.19);

      // 3. Airy hop whoosh
      const src = ctx.createBufferSource();
      src.buffer = this.getNoise(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.exponentialRampToValueAtTime(1750, now + 0.17);
      filter.Q.value = 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.23);

      // 4. Playful upward hop tone
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(245, now);
      osc.frequency.exponentialRampToValueAtTime(510, now + 0.14);
      og.gain.setValueAtTime(0.075, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // ignore
    }
  },
  playJumpSmash(step: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // 1. Punchy cartoon zombie bonk/thud
      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(190, now);
      thud.frequency.exponentialRampToValueAtTime(58, now + 0.12);
      tg.gain.setValueAtTime(0.24, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      thud.connect(tg);
      tg.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.15);

      // 2. Spooky spectral ghost rising airy sweep
      const ghostSrc = ctx.createBufferSource();
      ghostSrc.buffer = this.getNoise(ctx);
      const gf = ctx.createBiquadFilter();
      gf.type = 'bandpass';
      gf.frequency.setValueAtTime(680, now + 0.04);
      gf.frequency.exponentialRampToValueAtTime(1950, now + 0.42);
      gf.Q.value = 3.5;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.001, now + 0.04);
      gg.gain.linearRampToValueAtTime(0.08, now + 0.14);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      ghostSrc.connect(gf);
      gf.connect(gg);
      gg.connect(ctx.destination);
      ghostSrc.start(now + 0.04);
      ghostSrc.stop(now + 0.48);

      // 3. Soft earthy landing cushion tap
      const landOsc = ctx.createOscillator();
      const landGain = ctx.createGain();
      landOsc.type = 'sine';
      landOsc.frequency.setValueAtTime(125, now + 0.015);
      landOsc.frequency.exponentialRampToValueAtTime(46, now + 0.09);
      landGain.gain.setValueAtTime(0.11, now + 0.015);
      landGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      landOsc.connect(landGain);
      landGain.connect(ctx.destination);
      landOsc.start(now + 0.015);
      landOsc.stop(now + 0.11);

      // 4. Magical emerald portal ascending bell chime (scales pitch with streak!)
      const root = 523.25 * Math.pow(1.05946, Math.min(step - 1, 11));
      const notes = step >= 3 ? [root, root * 1.25, root * 1.5, root * 2] : [root, root * 1.25, root * 1.5];
      notes.forEach((freq, idx) => {
        const bell = ctx.createOscillator();
        const bg = ctx.createGain();
        const t = now + 0.05 + idx * 0.042;
        bell.type = idx === 0 ? 'triangle' : 'sine';
        bell.frequency.setValueAtTime(freq, t);
        bg.gain.setValueAtTime(idx === 0 ? 0.13 : 0.09, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        bell.connect(bg);
        bg.connect(ctx.destination);
        bell.start(t);
        bell.stop(t + 0.36);
      });

      // 4. Metallic coin clink landing on dirt
      const coin = ctx.createOscillator();
      const coinHi = ctx.createOscillator();
      const cg = ctx.createGain();
      const ct = now + 0.17;
      coin.type = 'sine';
      coinHi.type = 'sine';
      coin.frequency.setValueAtTime(2093, ct);
      coinHi.frequency.setValueAtTime(3136, ct);
      cg.gain.setValueAtTime(0.085, ct);
      cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.22);
      coin.connect(cg);
      coinHi.connect(cg);
      cg.connect(ctx.destination);
      coin.start(ct);
      coinHi.start(ct);
      coin.stop(ct + 0.24);
      coinHi.stop(ct + 0.24);
    } catch {
      // ignore
    }
  },
  playCaught() {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // 1. Electric zap crackle
      const zap = ctx.createBufferSource();
      zap.buffer = this.getNoise(ctx);
      const zf = ctx.createBiquadFilter();
      zf.type = 'highpass';
      zf.frequency.setValueAtTime(2200, now);
      const zg = ctx.createGain();
      zg.gain.setValueAtTime(0.14, now);
      zg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      zap.connect(zf);
      zf.connect(zg);
      zg.connect(ctx.destination);
      zap.start(now);
      zap.stop(now + 0.13);

      // 2. Comedic startled chicken squawk with quick pitch wobble
      const sq = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const sg = ctx.createGain();
      sq.type = 'sawtooth';
      sq.frequency.setValueAtTime(860, now + 0.02);
      sq.frequency.exponentialRampToValueAtTime(420, now + 0.28);
      lfo.frequency.setValueAtTime(28, now + 0.02);
      lfoGain.gain.setValueAtTime(65, now + 0.02);
      lfo.connect(lfoGain);
      lfoGain.connect(sq.frequency);
      const sqFilter = ctx.createBiquadFilter();
      sqFilter.type = 'bandpass';
      sqFilter.frequency.setValueAtTime(1100, now + 0.02);
      sqFilter.Q.value = 1.6;
      sg.gain.setValueAtTime(0.12, now + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      sq.connect(sqFilter);
      sqFilter.connect(sg);
      sg.connect(ctx.destination);
      sq.start(now + 0.02);
      lfo.start(now + 0.02);
      sq.stop(now + 0.32);
      lfo.stop(now + 0.32);

      // 3. Low zombie growl
      const growl = ctx.createOscillator();
      const gFilter = ctx.createBiquadFilter();
      const gg = ctx.createGain();
      growl.type = 'sawtooth';
      growl.frequency.setValueAtTime(145, now + 0.05);
      growl.frequency.linearRampToValueAtTime(88, now + 0.45);
      gFilter.type = 'lowpass';
      gFilter.frequency.setValueAtTime(420, now + 0.05);
      gg.gain.setValueAtTime(0.16, now + 0.05);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      growl.connect(gFilter);
      gFilter.connect(gg);
      gg.connect(ctx.destination);
      growl.start(now + 0.05);
      growl.stop(now + 0.5);

      // 4. Descending spooky arcade fail sting
      [293.66, 277.18, 261.63, 220].forEach((freq, i) => {
        const st = ctx.createOscillator();
        const stg = ctx.createGain();
        const t = now + 0.14 + i * 0.095;
        st.type = 'triangle';
        st.frequency.setValueAtTime(freq, t);
        stg.gain.setValueAtTime(0.085, t);
        stg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        st.connect(stg);
        stg.connect(ctx.destination);
        st.start(t);
        st.stop(t + 0.2);
      });
    } catch {
      // ignore
    }
  },
  playCashout() {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Sparkling gold coin cascade
      [1567.98, 2093, 2349.32, 2637.02, 3135.96].forEach((freq, i) => {
        const coin = ctx.createOscillator();
        const cg = ctx.createGain();
        const t = now + i * 0.05;
        coin.type = 'sine';
        coin.frequency.setValueAtTime(freq, t);
        cg.gain.setValueAtTime(0.075, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        coin.connect(cg);
        cg.connect(ctx.destination);
        coin.start(t);
        coin.stop(t + 0.24);
      });
      // Celebratory arcade win chord arpeggio
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const t = now + i * 0.065;
        osc.type = i < 3 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    } catch {
      // ignore
    }
  },
};

/* Stylized golden coin icon matching reference console */
const GoldCoinIcon: React.FC<{ className?: string; dark?: boolean }> = ({
  className = 'w-4 h-4',
  dark = false,
}) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10.5"
      fill={dark ? '#92400e' : '#f59e0b'}
      stroke={dark ? '#451a03' : '#fef08a'}
      strokeWidth="1.6"
    />
    <circle cx="12" cy="12" r="7.2" fill={dark ? '#b45309' : '#fbbf24'} />
    <path
      d="M12 7.5v9M9.5 10c0-1.1 1.1-2 2.5-2s2.5.9 2.5 2-1.1 1.8-2.5 2-2.5.9-2.5 2 1.1 2 2.5 2 2.5-.9 2.5-2"
      fill="none"
      stroke={dark ? '#451a03' : '#78350f'}
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/* Authentic cartoon "CHICKEN vs ZOMBIES" slimy eyeball logo */
const ChickenVsZombiesLogo: React.FC = () => (
  <div className="relative select-none leading-none flex flex-col items-start">
    {/* CHICKEN row */}
    <div className="relative flex items-center gap-0.5">
      <svg viewBox="0 0 185 38" className="h-[26px] w-auto overflow-visible" aria-label="CHICKEN">
        <text
          x="2"
          y="30"
          fontFamily="Outfit, Impact, sans-serif"
          fontWeight="900"
          fontSize="33"
          letterSpacing="-0.5"
          fill="#fde047"
          stroke="#271406"
          strokeWidth="6"
          paintOrder="stroke fill"
        >
          CHICKEN
        </text>
        <text
          x="2"
          y="30"
          fontFamily="Outfit, Impact, sans-serif"
          fontWeight="900"
          fontSize="33"
          letterSpacing="-0.5"
          fill="url(#cvzTitleYellow)"
        >
          CHICKEN
        </text>
        <defs>
          <linearGradient id="cvzTitleYellow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>
      </svg>
      <span
        className="font-display font-black italic text-[11px] text-white bg-[#1e293b]/90 border border-lime-400/70 px-1.5 py-0.5 rounded-md shadow-md -ml-1 mt-2"
        style={{ textShadow: '0 1px 2px #000' }}
      >
        VS
      </span>
    </div>

    {/* ZOMBIES row with zombie eyeball 'O' and slime drips */}
    <svg viewBox="0 0 198 42" className="h-[26px] w-auto -mt-1.5 overflow-visible" aria-label="ZOMBIES">
      <defs>
        <linearGradient id="cvzZombieGreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bef264" />
          <stop offset="52%" stopColor="#65a30d" />
          <stop offset="100%" stopColor="#365314" />
        </linearGradient>
      </defs>
      {/* Slime drips */}
      <path d="M18 30c0 5 4 9 4 5s-1-6 0-7" fill="#84cc16" stroke="#142908" strokeWidth="1.4" />
      <path d="M108 31c0 6 4.5 9.5 4.5 4.5s-1.2-5 0-6" fill="#a3e635" stroke="#142908" strokeWidth="1.4" />
      <path d="M168 30c0 5 3.5 8 3.5 4s-1-5 0-6" fill="#84cc16" stroke="#142908" strokeWidth="1.4" />
      {/* Z */}
      <text
        x="2"
        y="30"
        fontFamily="Outfit, Impact, sans-serif"
        fontWeight="900"
        fontSize="33"
        fill="url(#cvzZombieGreen)"
        stroke="#142908"
        strokeWidth="6"
        paintOrder="stroke fill"
      >
        Z
      </text>
      {/* Eyeball O */}
      <g transform="translate(38, 19)">
        <circle cx="0" cy="0" r="12.5" fill="#ecfccb" stroke="#142908" strokeWidth="3.2" />
        <circle cx="0" cy="0" r="9.5" fill="#ffffff" />
        {/* tiny red veins */}
        <path d="M-8 -3l3 1M7 -4l-3 1.5M-7 4l3-1" stroke="#dc2626" strokeWidth="0.9" strokeLinecap="round" />
        <circle cx="1.5" cy="1" r="4.8" fill="#65a30d" stroke="#1a2e05" strokeWidth="1" />
        <circle cx="2" cy="1" r="2.2" fill="#0f172a" />
        <circle cx="0.2" cy="-1" r="1.4" fill="#ffffff" />
      </g>
      {/* MBIES */}
      <text
        x="53"
        y="30"
        fontFamily="Outfit, Impact, sans-serif"
        fontWeight="900"
        fontSize="33"
        letterSpacing="-0.5"
        fill="url(#cvzZombieGreen)"
        stroke="#142908"
        strokeWidth="6"
        paintOrder="stroke fill"
      >
        MBIES
      </text>
    </svg>
  </div>
);

/* Smiling cartoon sunflower sprouting behind cleared lanes */
const SunflowerProp: React.FC = () => (
  <div className="cvz-sunflower-sprout pointer-events-none select-none origin-bottom">
    <div className="cvz-sunflower-sway origin-bottom">
      <svg viewBox="0 0 82 118" className="w-[70px] h-[100px] drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]" aria-hidden="true">
      {/* Ground dirt base mound */}
      <ellipse cx="41" cy="112" rx="18" ry="5" fill="#1e2a1f" opacity="0.7" />
      {/* Curved green stem */}
      <path
        d="M41 112 C42 94, 38 76, 41 56"
        fill="none"
        stroke="#366b21"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M41 112 C42 94, 38 76, 41 56"
        fill="none"
        stroke="#65a30d"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Left leaf */}
      <path
        d="M39 88 C23 82, 12 90, 14 100 C24 103, 35 98, 40 92 Z"
        fill="#65a30d"
        stroke="#1f3a13"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Right leaf */}
      <path
        d="M42 84 C58 76, 69 84, 67 94 C57 98, 46 93, 41 88 Z"
        fill="#84cc16"
        stroke="#1f3a13"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Yellow petals ring */}
      <g transform="translate(41, 40)">
        {Array.from({ length: 12 }).map((_, i) => (
          <ellipse
            key={i}
            cx="0"
            cy="-25"
            rx="7.5"
            ry="13"
            transform={`rotate(${i * 30})`}
            fill={i % 2 === 0 ? '#facc15' : '#f59e0b'}
            stroke="#5c2d07"
            strokeWidth="2.2"
          />
        ))}
        {/* Face disk */}
        <circle cx="0" cy="0" r="19" fill="#c26215" stroke="#451a03" strokeWidth="2.6" />
        <circle cx="-1" cy="-2" r="15.5" fill="#e07c1b" opacity="0.6" />
        {/* Happy cartoon eyes */}
        <ellipse cx="-6.5" cy="-3.5" rx="2.6" ry="3.6" fill="#231206" />
        <ellipse cx="6.5" cy="-3.5" rx="2.6" ry="3.6" fill="#231206" />
        <circle cx="-7.2" cy="-4.8" r="1.1" fill="#ffffff" />
        <circle cx="5.8" cy="-4.8" r="1.1" fill="#ffffff" />
        {/* Rosy cheeks */}
        <ellipse cx="-11" cy="2.5" rx="2.8" ry="1.6" fill="#f87171" opacity="0.55" />
        <ellipse cx="11" cy="2.5" rx="2.8" ry="1.6" fill="#f87171" opacity="0.55" />
        {/* Wide friendly smile */}
        <path
          d="M-8 4 C-4 11, 4 11, 8 4"
          fill="none"
          stroke="#231206"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
    </div>
  </div>
);

/* Translucent cyan-green spooky ghost floating out of cleared tombstones */
const SpectralGhost: React.FC = () => (
  <svg
    viewBox="0 0 64 80"
    className="cvz-ghost-rise absolute left-1/2 bottom-[78px] w-[56px] h-[72px] pointer-events-none z-20 drop-shadow-[0_0_16px_rgba(74,222,128,0.85)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cvzGhostGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#d1fae5" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#5eead4" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#0d9488" stopOpacity="0.08" />
      </linearGradient>
    </defs>
    <path
      d="M32 6 C15 6 10 22 10 38 L10 66 Q16 58 22 66 Q28 74 32 64 Q36 74 42 66 Q48 58 54 66 L54 38 C54 22 49 6 32 6 Z"
      fill="url(#cvzGhostGrad)"
      stroke="#a7f3d0"
      strokeWidth="1.5"
    />
    <ellipse cx="24" cy="30" rx="3.4" ry="4.5" fill="#064e3b" />
    <ellipse cx="40" cy="30" rx="3.4" ry="4.5" fill="#064e3b" />
    <ellipse cx="32" cy="43" rx="4.2" ry="5" fill="#064e3b" />
  </svg>
);

/* Arched stone tombstone with glowing emerald portal state */
const Tombstone: React.FC<{
  multiplier: number;
  status: 'UPCOMING' | 'CLEARED' | 'ACTIVE_LOSS';
}> = ({ multiplier, status }) => {
  const isGlowing = status === 'CLEARED' || status === 'ACTIVE_LOSS';
  const multText = multiplier >= 100 ? `${Math.round(multiplier)}x` : `${multiplier.toFixed(multiplier >= 10 ? 1 : 2)}x`;

  return (
    <div className="relative flex flex-col items-center select-none pointer-events-none">
      {/* Ground emerald spill glow when cleared */}
      {isGlowing && (
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[112px] h-[28px] rounded-full bg-emerald-400/55 blur-lg cvz-portal-pulse" />
      )}

      {/* Outer halo aura */}
      {isGlowing && (
        <div className="absolute inset-x-0 top-1 bottom-4 rounded-t-[48px] bg-emerald-300/35 blur-xl cvz-portal-pulse" />
      )}

      <div className="relative w-[104px] h-[126px]">
        <svg viewBox="0 0 110 132" className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]" aria-hidden="true">
          <defs>
            <linearGradient id={`tombStone-${isGlowing ? 'glow' : 'idle'}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isGlowing ? '#6ee7b7' : '#6c8791'} />
              <stop offset="48%" stopColor={isGlowing ? '#34d399' : '#4a646e'} />
              <stop offset="100%" stopColor={isGlowing ? '#0f766e' : '#31464f'} />
            </linearGradient>
            <radialGradient id="tombPortalCore" cx="50%" cy="62%" r="65%">
              <stop offset="0%" stopColor="#d1fae5" />
              <stop offset="32%" stopColor="#34d399" />
              <stop offset="72%" stopColor="#0d9488" />
              <stop offset="100%" stopColor="#064e3b" />
            </radialGradient>
          </defs>

          {/* 3D thickness back bevel */}
          <path
            d="M16 116 L16 54 C16 24 33 10 58 10 C83 10 98 24 98 54 L98 116 Z"
            fill="#1f3139"
            stroke="#0e181e"
            strokeWidth="2.5"
          />

          {/* Main stone arch */}
          <path
            d="M10 116 L10 52 C10 21 29 8 53 8 C63 8 69 11 72 16 L76 12 C86 18 94 31 94 52 L94 116 Z"
            fill={`url(#tombStone-${isGlowing ? 'glow' : 'idle'})`}
            stroke={isGlowing ? '#a7f3d0' : '#182830'}
            strokeWidth="3"
            strokeLinejoin="round"
          />

          {/* Inner recessed arch / glowing emerald portal */}
          <path
            d="M19 112 L19 54 C19 30 33 19 52 19 C71 19 85 30 85 54 L85 112 Z"
            fill={isGlowing ? 'url(#tombPortalCore)' : '#324852'}
            stroke={isGlowing ? '#ecfdf5' : '#22333b'}
            strokeWidth="2"
            opacity={isGlowing ? 0.96 : 0.85}
          />

          {/* Rising tiny glowing spores inside portal */}
          {isGlowing && (
            <g fill="#fef9c3" opacity="0.85">
              <circle cx="34" cy="86" r="2.2" />
              <circle cx="68" cy="74" r="1.8" />
              <circle cx="54" cy="96" r="1.6" />
              <circle cx="42" cy="40" r="1.5" />
              <circle cx="64" cy="42" r="2" />
            </g>
          )}

          {/* Small decorative stone cracks when unlit */}
          {!isGlowing && (
            <path d="M24 34l6 8-3 5M80 76l-6 5 2 6" stroke="#22333b" strokeWidth="2" fill="none" strokeLinecap="round" />
          )}

          {/* Mossy base stone slab */}
          <rect
            x="4"
            y="112"
            width="100"
            height="14"
            rx="4"
            fill={isGlowing ? '#134e4a' : '#2f434c'}
            stroke="#0e181e"
            strokeWidth="2.5"
          />
          <rect x="8" y="114" width="90" height="4" rx="2" fill={isGlowing ? '#5eead4' : '#587580'} opacity="0.45" />
        </svg>

        {/* Crisp Multiplier Label */}
        <div className="absolute inset-x-0 top-[44px] flex items-center justify-center px-1">
          <span
            className={`font-mono font-black tracking-tight tabular-nums leading-none ${
              multText.length >= 6 ? 'text-[15px]' : 'text-[19px]'
            } ${isGlowing ? 'text-white' : 'text-[#e2eff5]'}`}
            style={{
              textShadow: isGlowing
                ? '0 2px 6px rgba(6,78,59,0.95), 0 0 12px rgba(167,243,208,0.8)'
                : '0 2px 4px rgba(0,0,0,0.75)',
            }}
          >
            {multText}
          </span>
        </div>
      </div>
    </div>
  );
};

/* Crushed zombie helmet, hand, pad & leaf puddle left behind on dirt where zombie fell */
const ZombieKoPile: React.FC = () => (
  <svg
    viewBox="0 0 98 46"
    className="w-[84px] h-[40px] pointer-events-none select-none drop-shadow-[0_4px_6px_rgba(0,0,0,0.58)]"
    aria-hidden="true"
  >
    <ellipse cx="48" cy="37" rx="40" ry="7.5" fill="#182410" opacity="0.7" />
    {/* Flat olive/green slime splatter puddle */}
    <path
      d="M12 34 C16 24, 34 20, 48 24 C64 19, 82 24, 84 35 C68 39, 28 40, 12 34 Z"
      fill="#5c7626"
      stroke="#1a2409"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    {/* Dropped red/gold football helmet shell */}
    <path
      d="M31 32 C31 15, 51 11, 61 19 L57 32 Z"
      fill="#b91c1c"
      stroke="#1c1108"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path d="M43 14 L49 14 L46 32 L40 32 Z" fill="#facc15" />
    {/* Steel facemask bar lying beside helmet */}
    <path d="M55 24 L63 29 L56 34" fill="none" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    {/* Fallen olive zombie hand poking out left */}
    <path
      d="M13 30 L27 25 L30 31 L16 36 Z"
      fill="#92b03b"
      stroke="#1b1008"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Yellow shoulder pad piece on right */}
    <ellipse cx="70" cy="30" rx="8.5" ry="4.8" transform="rotate(14 70 30)" fill="#facc15" stroke="#1b1008" strokeWidth="2" />
    {/* Tiny scattered leaf/jersey scraps */}
    <ellipse cx="26" cy="21" rx="4.6" ry="2.2" transform="rotate(-24 26 21)" fill="#84cc16" stroke="#1a2e05" strokeWidth="1.4" />
    <ellipse cx="76" cy="23" rx="4.8" ry="2.3" transform="rotate(20 76 23)" fill="#a3e635" stroke="#1a2e05" strokeWidth="1.4" />
  </svg>
);

/* Settled Scattered Chicken Feathers, Crown Petals, Leaf & Overall Scrap Pile on Dirt */
const ChickenFeatherPile: React.FC = () => (
  <svg
    viewBox="0 0 116 44"
    className="w-[104px] h-[40px] pointer-events-none select-none drop-shadow-[0_3px_5px_rgba(0,0,0,0.52)]"
    aria-hidden="true"
  >
    <ellipse cx="58" cy="34" rx="46" ry="7" fill="#182410" opacity="0.58" />
    {/* Soft white downy fluff cluster underneath */}
    <circle cx="42" cy="30" r="6" fill="#f1f5f9" opacity="0.88" />
    <circle cx="52" cy="32" r="7" fill="#ffffff" opacity="0.92" />
    <circle cx="64" cy="31" r="6" fill="#e2e8f0" opacity="0.86" />
    {/* Left long curved wing feather */}
    <g transform="rotate(-18 24 29)">
      <path d="M6 29 Q22 20 40 27 Q24 37 6 29 Z" fill="#ffffff" stroke="#334155" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M9 29 Q23 27 36 27.5" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeLinecap="round" />
    </g>
    {/* Center-right plump body feather */}
    <g transform="rotate(14 82 28)">
      <path d="M64 28 Q81 18 100 26 Q83 36 64 28 Z" fill="#f8fafc" stroke="#334155" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M67 28 Q81 26 96 26.5" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeLinecap="round" />
    </g>
    {/* Golden-orange sunflower crown petals */}
    <ellipse cx="38" cy="23" rx="8.5" ry="4" transform="rotate(-28 38 23)" fill="#facc15" stroke="#9a3412" strokeWidth="1.7" />
    <ellipse cx="70" cy="22" rx="8" ry="3.8" transform="rotate(24 70 22)" fill="#fb923c" stroke="#9a3412" strokeWidth="1.7" />
    {/* Tiny green side leaf ear */}
    <path d="M52 24 C49 16, 61 13, 62 21 C59 24, 55 25, 52 24 Z" fill="#4ade80" stroke="#14532d" strokeWidth="1.6" strokeLinejoin="round" />
    {/* Torn red overall strap + gold button */}
    <path d="M44 33 L60 28 L63 34 L47 39 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="57" cy="32" r="2.6" fill="#fde047" stroke="#713f12" strokeWidth="1.1" />
    {/* Small orange beak / tuft scrap */}
    <path d="M90 34 L100 31 L95 38 Z" fill="#fb923c" stroke="#7c2d12" strokeWidth="1.4" strokeLinejoin="round" />
    {/* Two tiny loose white tail feathers */}
    <path d="M18 35 Q25 31 32 35 Q25 39 18 35 Z" fill="#f8fafc" stroke="#475569" strokeWidth="1.3" />
    <path d="M74 35 Q81 31 87 35 Q81 39 74 35 Z" fill="#ffffff" stroke="#475569" strokeWidth="1.3" />
  </svg>
);

/* Articulated Reference-Faithful Cute Rounded Hero Chicken (plump white hen, rounded sunflower-petal crown, red overalls, short blowing beak, fire/breath blast FX, landing squash & streak aura) */
const HeroChicken: React.FC<{
  state: 'IDLE' | 'PREP' | 'LEAP' | 'LAND' | 'SCARED' | 'WON';
  streak?: number;
}> = ({ state, streak = 0 }) => {
  const isPrep = state === 'PREP';
  const isLeap = state === 'LEAP';
  const isLand = state === 'LAND';
  const isScared = state === 'SCARED';
  const isBlowing = isPrep || isLeap;
  const showStreakAura = streak >= 2 && !isScared;
  const animClass = isPrep
    ? 'cvz-ch-prep'
    : isLeap
      ? 'cvz-ch-leap'
      : isLand
        ? 'cvz-ch-land'
        : isScared
          ? ''
          : 'cvz-chicken-idle';

  return (
    <div className={`relative flex flex-col items-center pointer-events-none select-none overflow-visible ${animClass}`}>
      {/* Golden Heat-Streak Aura when clearing 2+ lanes in a row */}
      {showStreakAura && (
        <div
          aria-hidden="true"
          className="cvz-streak-aura absolute left-1/2 bottom-2 w-[96px] h-[96px] rounded-full pointer-events-none -z-10"
          style={{
            background:
              streak >= 4
                ? 'radial-gradient(circle, rgba(251,146,60,0.48) 0%, rgba(250,204,21,0.28) 45%, transparent 74%)'
                : 'radial-gradient(circle, rgba(250,204,21,0.38) 0%, rgba(74,222,128,0.18) 50%, transparent 76%)',
          }}
        />
      )}

      {/* Ground Dust Puff Clouds on Landing */}
      {isLand && (
        <>
          <span
            aria-hidden="true"
            className="cvz-dust-puff-l absolute left-3 bottom-1 w-6 h-3.5 rounded-full bg-[#d6c29f]/75 blur-[1.5px] pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="cvz-dust-puff-r absolute right-3 bottom-1 w-6 h-3.5 rounded-full bg-[#d6c29f]/75 blur-[1.5px] pointer-events-none"
          />
        </>
      )}

      {/* Chicken Death Explosion: Cartoon Feather Poof + 12 Flying Feathers/Petals/Scraps + Settled Dirt Pile */}
      {isScared && (
        <>
          {/* Cartoon white & warm-gold impact feather-cloud ring */}
          <svg
            viewBox="0 0 110 110"
            className="cvz-ch-burst-poof absolute left-1/2 bottom-[20px] w-[108px] h-[108px] z-20 pointer-events-none"
            aria-hidden="true"
          >
            <circle cx="55" cy="55" r="34" fill="rgba(255,255,255,0.45)" stroke="#fef08a" strokeWidth="4" />
            <circle cx="30" cy="40" r="14" fill="#ffffff" opacity="0.82" />
            <circle cx="78" cy="36" r="13" fill="#f8fafc" opacity="0.82" />
            <circle cx="24" cy="68" r="12" fill="#e2e8f0" opacity="0.78" />
            <circle cx="84" cy="66" r="14" fill="#ffffff" opacity="0.8" />
            <path d="M55 8 L61 24 L76 16 L66 30 L88 30 L69 40 L94 52 L71 54 L84 74 L63 62 L58 84 L50 63 L31 76 L41 55 L18 52 L39 42 L24 24 L45 31 Z" fill="rgba(254,249,195,0.52)" />
          </svg>

          {/* Settled scattered feather, crown-petal & scrap pile resting on graveyard dirt */}
          <div className="cvz-chicken-pile absolute left-1/2 -bottom-[4px] z-[16] pointer-events-none">
            <ChickenFeatherPile />
          </div>

          {/* 1. Big White Wing Feather arcing far left */}
          <svg
            viewBox="0 0 38 18"
            className="cvz-ch-feather-fall absolute left-1/2 -ml-4 bottom-[58px] w-[36px] h-[18px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
            style={
              {
                '--fx-end': '-56px',
                '--fx-sway': '14px',
                '--fy-peak': '-54px',
                '--fy-ground': '54px',
                '--fr-start': '-15deg',
                '--fr-mid': '-118deg',
                '--fr-end': '-24deg',
                '--fdur': '0.96s',
                '--fdelay': '0s',
              } as React.CSSProperties
            }
          >
            <path d="M2 10 Q18 1 36 8 Q19 18 2 10 Z" fill="#ffffff" stroke="#334155" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M5 10 Q19 8 33 8.5" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
          </svg>

          {/* 2. Big White Wing Feather fluttering far right */}
          <svg
            viewBox="0 0 38 18"
            className="cvz-ch-feather-fall absolute left-1/2 -ml-3 bottom-[62px] w-[34px] h-[16px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
            style={
              {
                '--fx-end': '58px',
                '--fx-sway': '-13px',
                '--fy-peak': '-60px',
                '--fy-ground': '56px',
                '--fr-start': '18deg',
                '--fr-mid': '132deg',
                '--fr-end': '20deg',
                '--fdur': '1.02s',
                '--fdelay': '0.03s',
              } as React.CSSProperties
            }
          >
            <path d="M2 9 Q18 0 36 8 Q19 18 2 9 Z" fill="#f8fafc" stroke="#334155" strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M5 9 Q19 7.5 33 8" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
          </svg>

          {/* 3. Medium Plump Body Feather drifting upper-left */}
          <svg
            viewBox="0 0 30 16"
            className="cvz-ch-feather-fall absolute left-1/2 -ml-4 bottom-[70px] w-[28px] h-[15px] z-30 pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]"
            aria-hidden="true"
            style={
              {
                '--fx-end': '-32px',
                '--fx-sway': '11px',
                '--fy-peak': '-68px',
                '--fy-ground': '62px',
                '--fr-start': '10deg',
                '--fr-mid': '-94deg',
                '--fr-end': '12deg',
                '--fdur': '1.08s',
                '--fdelay': '0.05s',
              } as React.CSSProperties
            }
          >
            <path d="M2 8 Q14 0 28 7 Q15 16 2 8 Z" fill="#ffffff" stroke="#475569" strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M5 8 Q15 6.8 25 7.2" fill="none" stroke="#cbd5e1" strokeWidth="1.3" strokeLinecap="round" />
          </svg>

          {/* 4. Medium White Tail Feather drifting mid-right */}
          <svg
            viewBox="0 0 28 14"
            className="cvz-ch-feather-fall absolute left-1/2 bottom-[54px] w-[25px] h-[13px] z-30 pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]"
            aria-hidden="true"
            style={
              {
                '--fx-end': '30px',
                '--fx-sway': '10px',
                '--fy-peak': '-46px',
                '--fy-ground': '48px',
                '--fr-start': '-22deg',
                '--fr-mid': '88deg',
                '--fr-end': '-10deg',
                '--fdur': '0.92s',
                '--fdelay': '0.06s',
              } as React.CSSProperties
            }
          >
            <path d="M2 7 Q13 0 26 6 Q14 14 2 7 Z" fill="#f1f5f9" stroke="#475569" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>

          {/* 5. Small Downy Feather floating high center-left */}
          <svg
            viewBox="0 0 22 12"
            className="cvz-ch-feather-fall absolute left-1/2 -ml-2 bottom-[78px] w-[20px] h-[11px] z-30 pointer-events-none"
            aria-hidden="true"
            style={
              {
                '--fx-end': '-18px',
                '--fx-sway': '-12px',
                '--fy-peak': '-58px',
                '--fy-ground': '68px',
                '--fr-start': '25deg',
                '--fr-mid': '115deg',
                '--fr-end': '-32deg',
                '--fdur': '1.12s',
                '--fdelay': '0.08s',
              } as React.CSSProperties
            }
          >
            <path d="M2 6 Q11 0 20 5 Q11 12 2 6 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.5" />
          </svg>

          {/* 6. Sunflower Crown Petal 1 (yellow-orange) bouncing hard left */}
          <svg
            viewBox="0 0 24 14"
            className="cvz-part-drop absolute left-1/2 -ml-3 bottom-[88px] w-[24px] h-[14px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
            style={
              {
                '--px-mid': '-26px',
                '--py-peak': '-48px',
                '--px-end': '-44px',
                '--py-ground': '78px',
                '--pr-mid': '-150deg',
                '--pr-end': '-290deg',
                '--pdur': '0.72s',
                '--pdelay': '0.01s',
              } as React.CSSProperties
            }
          >
            <ellipse cx="12" cy="7" rx="10" ry="5" fill="#facc15" stroke="#9a3412" strokeWidth="2" />
            <ellipse cx="10" cy="5.5" rx="4" ry="1.6" fill="#fef08a" opacity="0.85" />
          </svg>

          {/* 7. Sunflower Crown Petal 2 (orange-gold) bouncing right */}
          <svg
            viewBox="0 0 22 14"
            className="cvz-part-drop absolute left-1/2 bottom-[86px] w-[22px] h-[14px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
            style={
              {
                '--px-mid': '24px',
                '--py-peak': '-54px',
                '--px-end': '46px',
                '--py-ground': '76px',
                '--pr-mid': '175deg',
                '--pr-end': '330deg',
                '--pdur': '0.76s',
                '--pdelay': '0.03s',
              } as React.CSSProperties
            }
          >
            <ellipse cx="11" cy="7" rx="9" ry="4.8" fill="#fb923c" stroke="#7c2d12" strokeWidth="2" />
          </svg>

          {/* 8. Cute Green Leaf Ear popping up-left */}
          <svg
            viewBox="0 0 22 16"
            className="cvz-part-drop absolute left-1/2 -ml-4 bottom-[74px] w-[21px] h-[15px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
            style={
              {
                '--px-mid': '-18px',
                '--py-peak': '-62px',
                '--px-end': '-28px',
                '--py-ground': '66px',
                '--pr-mid': '-120deg',
                '--pr-end': '-220deg',
                '--pdur': '0.78s',
                '--pdelay': '0.04s',
              } as React.CSSProperties
            }
          >
            <path d="M2 10 C4 2, 16 1, 20 7 C16 14, 7 15, 2 10 Z" fill="#4ade80" stroke="#14532d" strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M5 9.5 Q12 7 17 7.5" fill="none" stroke="#166534" strokeWidth="1.3" strokeLinecap="round" />
          </svg>

          {/* 9. Torn Red Overall Strap + Gold Button bouncing down right */}
          <svg
            viewBox="0 0 26 16"
            className="cvz-part-drop absolute left-1/2 bottom-[42px] w-[25px] h-[16px] z-30 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.5)]"
            aria-hidden="true"
            style={
              {
                '--px-mid': '16px',
                '--py-peak': '-36px',
                '--px-end': '26px',
                '--py-ground': '34px',
                '--pr-mid': '125deg',
                '--pr-end': '255deg',
                '--pdur': '0.66s',
                '--pdelay': '0.02s',
              } as React.CSSProperties
            }
          >
            <path d="M2 5 L23 2 L24 12 L4 14 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="17" cy="8" r="2.8" fill="#fde047" stroke="#713f12" strokeWidth="1.2" />
          </svg>

          {/* 10. Tiny Orange Beak / Wattle Tuft Piece bouncing left-center */}
          <svg
            viewBox="0 0 18 14"
            className="cvz-part-drop absolute left-1/2 bottom-[58px] w-[17px] h-[13px] z-30 pointer-events-none"
            aria-hidden="true"
            style={
              {
                '--px-mid': '-10px',
                '--py-peak': '-34px',
                '--px-end': '-14px',
                '--py-ground': '50px',
                '--pr-mid': '165deg',
                '--pr-end': '310deg',
                '--pdur': '0.62s',
                '--pdelay': '0.05s',
              } as React.CSSProperties
            }
          >
            <path d="M2 11 L15 3 L12 12 Z" fill="#fbbf24" stroke="#7c2d12" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>

          {/* 11. Tiny White Fluff Puff popping upper right */}
          <span
            aria-hidden="true"
            className="cvz-ch-feather-fall absolute left-1/2 bottom-[66px] w-3.5 h-2.5 rounded-full bg-white border border-slate-400/70 z-30 pointer-events-none"
            style={
              {
                '--fx-end': '40px',
                '--fx-sway': '-9px',
                '--fy-peak': '-50px',
                '--fy-ground': '56px',
                '--fr-start': '0deg',
                '--fr-mid': '90deg',
                '--fr-end': '180deg',
                '--fdur': '0.9s',
                '--fdelay': '0.07s',
              } as React.CSSProperties
            }
          />

          {/* 12. Tiny White Fluff Puff popping lower left */}
          <span
            aria-hidden="true"
            className="cvz-ch-feather-fall absolute left-1/2 -ml-4 bottom-[50px] w-3 h-2.5 rounded-full bg-slate-100 border border-slate-400/70 z-30 pointer-events-none"
            style={
              {
                '--fx-end': '-46px',
                '--fx-sway': '9px',
                '--fy-peak': '-42px',
                '--fy-ground': '42px',
                '--fr-start': '0deg',
                '--fr-mid': '-85deg',
                '--fr-end': '-160deg',
                '--fdur': '0.88s',
                '--fdelay': '0.04s',
              } as React.CSSProperties
            }
          />
        </>
      )}

      {/* Charge glow spark at the beak during squat prep */}
      {isPrep && (
        <div
          className="absolute left-[74px] top-[52px] z-30 pointer-events-none"
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className="w-8 h-8 animate-pulse drop-shadow-[0_0_8px_rgba(251,146,60,0.95)]">
            <circle cx="18" cy="18" r="12" fill="rgba(251,146,60,0.38)" />
            <circle cx="18" cy="18" r="7" fill="#fde047" stroke="#ea580c" strokeWidth="2" />
            <circle cx="16" cy="16" r="2.5" fill="#ffffff" />
          </svg>
        </div>
      )}

      {/* Sleek glowing energy / fire-pea shot + tiny muzzle puff (reference-accurate!) */}
      {isLeap && (
        <div
          className="absolute left-[74px] top-[44px] z-30 pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          {/* Delicate translucent muzzle air-puff */}
          <svg
            viewBox="0 0 36 36"
            className="cvz-puff-ring absolute left-0 top-[2px] w-[28px] h-[28px]"
          >
            <ellipse
              cx="18"
              cy="18"
              rx="6"
              ry="12"
              fill="none"
              stroke="rgba(254,249,195,0.82)"
              strokeWidth="2.8"
            />
          </svg>

          {/* Fast glowing golden-yellow / lime-gold plasma orb with soft wispy tail */}
          <svg
            viewBox="0 0 58 32"
            className="cvz-shot-orb w-[54px] h-[30px] overflow-visible"
          >
            <defs>
              <linearGradient id="cvzOrbTail" x1="0" y1="0.5" x2="1" y2="0.5">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0" />
                <stop offset="65%" stopColor="#facc15" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#bef264" stopOpacity="0.95" />
              </linearGradient>
              <radialGradient id="cvzOrbCore" cx="55%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="38%" stopColor="#fef08a" />
                <stop offset="72%" stopColor="#a3e635" />
                <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Soft speed trail */}
            <path d="M2 16 Q18 9 42 10 L42 22 Q18 23 2 16 Z" fill="url(#cvzOrbTail)" />
            {/* Outer soft halo */}
            <circle cx="42" cy="16" r="14" fill="rgba(250,204,21,0.34)" />
            {/* Main glowing orb */}
            <circle cx="42" cy="16" r="10.5" fill="url(#cvzOrbCore)" />
            <circle cx="44" cy="14" r="4.2" fill="#ffffff" opacity="0.95" />
            {/* Tiny trailing spark dots */}
            <circle cx="20" cy="12" r="1.8" fill="#fef9c3" opacity="0.9" />
            <circle cx="14" cy="20" r="1.5" fill="#d9f99d" opacity="0.8" />
          </svg>
        </div>
      )}

      <div className={isScared ? 'cvz-ch-body-ko relative' : 'relative'}>
        <svg
          viewBox="0 0 120 128"
          className="w-[108px] h-[118px] overflow-visible drop-shadow-[0_10px_10px_rgba(0,0,0,0.58)]"
          aria-hidden="true"
        >
        <defs>
          <radialGradient id="cvzChickenWhite" cx="40%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>
          <linearGradient id="cvzRedOverall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="58%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id="cvzPetalCrown" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="52%" stopColor="#facc15" />
            <stop offset="92%" stopColor="#f97316" />
          </linearGradient>
          <linearGradient id="cvzBeakGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>

        {/* Articulated Left Leg */}
        <g className={isLeap ? 'cvz-ch-leg-l-leap' : ''} stroke="#241305" strokeWidth="2.8" strokeLinejoin="round">
          <path d="M44 95 L42 113 L29 116 L39 118 L47 119 L53 114 L51 95 Z" fill="#f59e0b" />
          <path d="M36 114 L46 115" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </g>

        {/* Articulated Right Leg */}
        <g className={isLeap ? 'cvz-ch-leg-r-leap' : ''} stroke="#241305" strokeWidth="2.8" strokeLinejoin="round">
          <path d="M67 95 L71 113 L64 118 L77 119 L85 114 L76 110 L74 95 Z" fill="#fbbf24" />
          <path d="M69 114 L79 115" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </g>

        {/* Articulated Left Wing (flaps idle, spreads on leap, throws straight UP in shock) */}
        <g
          className={!isLeap && !isScared ? 'cvz-ch-wing-l' : ''}
          transform={isScared ? 'rotate(-108 28 72)' : isLeap ? 'rotate(-44 28 72)' : undefined}
        >
          <path
            d="M27 62 C9 60, 4 77, 15 88 C23 94, 32 86, 32 72 Z"
            fill="#e2e8f0"
            stroke="#241305"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M15 73 C19 77, 23 79, 27 77" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Plump, wide, chubby egg-shaped white hen body */}
        <path
          d="M21 71 C19 42, 36 27, 58 27 C80 27, 96 44, 95 72 C94 94, 79 105, 58 105 C36 105, 22 93, 21 71 Z"
          fill="url(#cvzChickenWhite)"
          stroke="#241305"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Soft white cel-highlight */}
        <path d="M29 63 C31 46, 44 35, 60 36" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.88" />

        {/* Cute Red Farmer Overalls */}
        <path
          d="M21 74 C31 82, 44 84, 58 84 C72 84, 84 81, 94 74 C94 94, 79 105, 58 105 C36 105, 22 93, 21 74 Z"
          fill="url(#cvzRedOverall)"
          stroke="#241305"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Straps curving up neatly */}
        <path d="M35 61 L40 84 L49 84 L43 60 Z" fill="#dc2626" stroke="#241305" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M72 60 L67 84 L76 84 L81 60 Z" fill="#dc2626" stroke="#241305" strokeWidth="2.5" strokeLinejoin="round" />
        {/* Stitched curved belly pocket */}
        <path d="M46 90 Q58 98 70 90" fill="none" stroke="#7f1d1d" strokeWidth="2.2" strokeLinecap="round" />
        {/* Glossy gold buttons */}
        <circle cx="44.5" cy="84.5" r="4.4" fill="#facc15" stroke="#241305" strokeWidth="2" />
        <circle cx="71.5" cy="84.5" r="4.4" fill="#facc15" stroke="#241305" strokeWidth="2" />
        <circle cx="43.3" cy="83.1" r="1.4" fill="#fef9c3" />
        <circle cx="70.3" cy="83.1" r="1.4" fill="#fef9c3" />

        {/* Articulated Right Wing */}
        <g
          className={!isLeap && !isScared ? 'cvz-ch-wing-r' : ''}
          transform={isScared ? 'rotate(110 86 72)' : isLeap ? 'rotate(46 86 72)' : undefined}
        >
          <path
            d="M86 62 C104 58, 111 74, 100 84 C93 90, 83 83, 83 70 Z"
            fill="#f8fafc"
            stroke="#241305"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M90 73 C94 76, 98 75, 101 72" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Rounded Sunflower-Petal Crown + tiny green leaf ears (matches reference video silhouette!) */}
        <g className="cvz-ch-crest">
          {/* Tiny flanking green leaf accents */}
          <path
            d="M27 36 C16 32, 13 42, 23 45 C27 45, 30 41, 27 36 Z"
            fill="#65a30d"
            stroke="#1a2e05"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M88 36 C99 32, 102 42, 92 45 C88 45, 85 41, 88 36 Z"
            fill="#65a30d"
            stroke="#1a2e05"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />

          {/* Plump rounded golden-orange petals arching smoothly */}
          <g stroke="#241305" strokeWidth="2.8" strokeLinejoin="round">
            {/* Far left rounded petal */}
            <path d="M35 34 C19 31, 17 17, 30 16 C37 16, 42 25, 42 32 Z" fill="url(#cvzPetalCrown)" />
            {/* Upper left rounded petal */}
            <path d="M44 29 C32 14, 38 3, 49 7 C55 9, 55 21, 52 29 Z" fill="url(#cvzPetalCrown)" />
            {/* Center plump petal */}
            <path d="M51 27 C49 8, 61 1, 67 11 C71 17, 67 24, 62 29 Z" fill="#f97316" />
            {/* Upper right rounded petal */}
            <path d="M62 29 C64 11, 77 5, 82 14 C85 20, 77 28, 70 32 Z" fill="url(#cvzPetalCrown)" />
            {/* Far right rounded petal */}
            <path d="M72 34 C81 19, 96 20, 93 31 C91 37, 81 39, 73 37 Z" fill="url(#cvzPetalCrown)" />
          </g>

          {/* Soft glossy yellow highlight dots on petals */}
          <path
            d="M27 22 Q32 19 35 24 M44 13 Q48 11 49 17 M71 14 Q76 13 76 19"
            fill="none"
            stroke="#fef9c3"
            strokeWidth="2.3"
            strokeLinecap="round"
          />

          {/* Cute rounded red-orange comb tuft & tiny green collar stem */}
          <path
            d="M46 27 C48 17, 57 17, 59 24 C63 17, 71 20, 68 29 Z"
            fill="#ea580c"
            stroke="#241305"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M31 35 Q58 26 85 35 L81 42 Q58 34 35 42 Z"
            fill="#65a30d"
            stroke="#1a2e05"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M40 35 Q58 29 76 35" fill="none" stroke="#a3e635" strokeWidth="1.6" strokeLinecap="round" />
        </g>

        {/* Big Cute Bulging Goofy Cartoon Eyes */}
        <g>
          {/* Left eye (big round white dome) */}
          <ellipse cx="48" cy="49" rx="10.8" ry="12" fill="#ffffff" stroke="#241305" strokeWidth="3" />
          <circle
            cx={isScared ? '46' : isBlowing ? '53' : '51.5'}
            cy={isScared ? '44' : isBlowing ? '49' : '48'}
            r={isScared ? '2.5' : '4.0'}
            fill="#0f172a"
          />
          <circle cx={isScared ? '45' : '50.2'} cy={isScared ? '43' : '46.2'} r="1.6" fill="#ffffff" />

          {/* Right eye */}
          <ellipse cx="69" cy="50" rx="9.6" ry="10.8" fill="#ffffff" stroke="#241305" strokeWidth="3" />
          <circle
            cx={isScared ? '67' : isBlowing ? '73.5' : '71.5'}
            cy={isScared ? '45' : isBlowing ? '50' : '49'}
            r={isScared ? '2.3' : '3.6'}
            fill="#0f172a"
          />
          <circle cx={isScared ? '66' : '70.4'} cy={isScared ? '44' : '47.2'} r="1.4" fill="#ffffff" />

          {/* Soft friendly orange-brown curved brows (shocked arched on SCARED, focused puff on blowing) */}
          <path
            d={
              isScared
                ? 'M37 37 Q46 30 54 36 M61 36 Q69 30 78 37'
                : isBlowing
                  ? 'M39 36 Q48 39 55 41 M62 41 Q69 39 77 35'
                  : 'M38 38 Q46 33 55 37 M61 37 Q69 33 77 38'
            }
            fill="none"
            stroke="#c2410c"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>

        {/* Puffed rosy cheek glow when blowing hard */}
        {isBlowing && (
          <>
            <ellipse cx="38" cy="61" rx="6.2" ry="4.5" fill="#fda4af" opacity="0.72" />
            <ellipse cx="56" cy="65" rx="4.5" ry="3.2" fill="#fb7185" opacity="0.45" />
          </>
        )}

        {/* Short Cute Rounded Beak — puffs open into blowing "O" on PREP/LEAP, screams UP when SCARED! */}
        {isScared ? (
          <g transform="rotate(-38 71 58)">
            <ellipse cx="72" cy="56" rx="10.5" ry="8" fill="url(#cvzBeakGrad)" stroke="#241305" strokeWidth="2.8" />
            <ellipse cx="74" cy="56" rx="5.2" ry="4.2" fill="#7f1d1d" stroke="#241305" strokeWidth="1.6" />
          </g>
        ) : isBlowing ? (
          <g>
            {/* Puckered trumpet-like blowing bill pointing right */}
            <path
              d="M58 56 C67 51, 80 52, 85 56 C88 61, 87 67, 81 70 C73 72, 62 71, 56 66 Z"
              fill="url(#cvzBeakGrad)"
              stroke="#241305"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            {/* Glowing open O mouth blowing fire */}
            <ellipse cx="81.5" cy="62" rx="4.6" ry="6.2" fill="#9a3412" stroke="#241305" strokeWidth="2" />
            <ellipse cx="82" cy="62" rx="2.6" ry="3.8" fill={isLeap ? '#fef08a' : '#fb923c'} />
            <path d="M62 56 Q72 54 78 56" fill="none" stroke="#fef9c3" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
          </g>
        ) : (
          <g>
            {/* Cute short rounded smiling duck/chicken beak */}
            <path
              d="M57 57 C66 53, 78 55, 80 61 C81 66, 72 70, 62 69 C56 68, 54 62, 57 57 Z"
              fill="url(#cvzBeakGrad)"
              stroke="#241305"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path d="M58 63 Q69 65 78 61" fill="none" stroke="#92400e" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M62 57 Q70 56 75 58" fill="none" stroke="#fef9c3" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
          </g>
        )}

        {/* Tiny plump red wattle */}
        <ellipse cx="61" cy="73" rx="4.2" ry="5.2" fill="#dc2626" stroke="#241305" strokeWidth="2.2" />
        </svg>
      </div>

      {/* Dynamic Contact Ground Shadow (shrinks slightly mid-leap!) */}
      <div
        className={`h-[14px] rounded-full bg-black/55 blur-[3px] -mt-3 transition-all duration-200 ${
          isLeap ? 'w-[42px] opacity-35' : 'w-[74px] opacity-90'
        }`}
      />
    </div>
  );
};

/* Articulated Reference-Faithful Chibi American Football Zombie (huge glossy red/gold helmet, steel facemask, H jersey, independent cheering arms!) */
const FootballZombie: React.FC<{
  state: 'IDLE' | 'KO' | 'VICTORY';
}> = ({ state }) => {
  const isVictory = state === 'VICTORY';
  const isKo = state === 'KO';

  return (
    <div
      className={`relative flex flex-col items-center pointer-events-none select-none ${
        isKo ? 'cvz-zombie-ko' : isVictory ? 'cvz-zombie-win' : 'cvz-zombie-idle'
      }`}
    >
      <svg
        viewBox="0 0 124 134"
        className="w-[108px] h-[118px] overflow-visible drop-shadow-[0_10px_10px_rgba(0,0,0,0.58)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cvzHelmGloss" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff4d4d" />
            <stop offset="48%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
          <linearGradient id="cvzSkinOlive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a3c247" />
            <stop offset="100%" stopColor="#5d7524" />
          </linearGradient>
          <linearGradient id="cvzJersey" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b91c1c" />
            <stop offset="100%" stopColor="#6b1414" />
          </linearGradient>
        </defs>

        {/* Chunky Brown Football Cleats */}
        <g stroke="#1b1008" strokeWidth="3" strokeLinejoin="round">
          <path d="M40 105 L33 122 L51 122 L54 105 Z" fill="#523624" />
          <path d="M68 105 L67 122 L86 122 L81 105 Z" fill="#3f281a" />
          <path d="M34 119 H50 M68 119 H84" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Tattered Shorts */}
        <path
          d="M36 90 L86 90 L89 109 L65 109 L60 100 L55 109 L34 109 Z"
          fill="#6e4527"
          stroke="#1b1008"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Belt buckle */}
        <rect x="44" y="88" width="36" height="7" rx="2" fill="#452714" stroke="#1b1008" strokeWidth="2" />
        <rect x="55" y="88" width="12" height="7" rx="1" fill="#facc15" stroke="#1b1008" strokeWidth="1.6" />

        {/* Articulated Back Arm (raises STRAIGHT UP cheering on victory!) */}
        <g className={isVictory ? 'cvz-zm-arm-cheer-b' : 'cvz-zm-arm-idle-b'}>
          <path
            d="M78 68 L104 60 L110 69 L82 78 Z"
            fill="url(#cvzSkinOlive)"
            stroke="#1b1008"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Fingers */}
          <path d="M104 60 L113 55 L115 63 L109 69" fill="#92b03b" stroke="#1b1008" strokeWidth="2.2" strokeLinejoin="round" />
        </g>

        {/* Broad Shoulder Pads & Maroon Football Jersey */}
        <path
          d="M27 65 C34 52, 86 52, 94 65 L89 92 L32 92 Z"
          fill="url(#cvzJersey)"
          stroke="#1b1008"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Thick Golden-Cream Shoulder Pads */}
        <path d="M25 68 C29 55, 44 52, 50 61 L35 73 Z" fill="#facc15" stroke="#1b1008" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M96 68 C92 55, 76 52, 71 61 L86 73 Z" fill="#facc15" stroke="#1b1008" strokeWidth="2.4" strokeLinejoin="round" />
        {/* Bold Chest 'H' */}
        <path d="M53 70 V84 M67 70 V84 M53 77 H67" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />

        {/* Articulated Front Arm (reaching toward Chicken in idle, STRAIGHT UP cheering on victory!) */}
        <g className={isVictory ? 'cvz-zm-arm-cheer-f' : 'cvz-zm-arm-idle-f'}>
          <path
            d="M40 68 L13 74 L16 83 L43 79 Z"
            fill="url(#cvzSkinOlive)"
            stroke="#1b1008"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Spread zombie fingers */}
          <path d="M14 74 L5 72 L6 80 L15 83" fill="#92b03b" stroke="#1b1008" strokeWidth="2.2" strokeLinejoin="round" />
        </g>

        {/* Articulated Head + Oversized Glossy Football Helmet */}
        <g className="cvz-zm-head-bob">
          {/* Olive Green Round Face */}
          <ellipse
            cx="57"
            cy="42"
            rx="27"
            ry="25"
            fill="url(#cvzSkinOlive)"
            stroke="#1b1008"
            strokeWidth="3.2"
          />

          {/* Dark eye socket shading */}
          <ellipse cx="45" cy="42" rx="10.2" ry="10.8" fill="#5b631e" opacity="0.55" />
          <ellipse cx="66" cy="42" rx="10.6" ry="11.2" fill="#5b631e" opacity="0.55" />

          {/* Big Glowing Golden-Yellow Eyes */}
          <ellipse cx="45" cy="42" rx="8.2" ry="9" fill="#fef08a" stroke="#1b1008" strokeWidth="2.6" />
          <circle cx="43.5" cy="42.5" r="3.2" fill="#dc2626" />
          <circle cx="43" cy="42.5" r="1.5" fill="#0f172a" />
          <circle cx="46.5" cy="39" r="1.4" fill="#ffffff" />

          <ellipse cx="66" cy="42" rx="8.6" ry="9.5" fill="#fef08a" stroke="#1b1008" strokeWidth="2.6" />
          <circle cx="64" cy="42.5" r="3.4" fill="#dc2626" />
          <circle cx="63.5" cy="42.5" r="1.5" fill="#0f172a" />
          <circle cx="67.5" cy="39" r="1.4" fill="#ffffff" />

          {/* Wide Grinning / Cheering Toothy Mouth */}
          <path
            d={isVictory ? 'M38 52 Q56 70 74 52 Z' : 'M41 53 Q56 64 71 53 Z'}
            fill="#3a1010"
            stroke="#1b1008"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Uneven cartoon square teeth */}
          <rect x="44" y="53" width="5.2" height="4.8" rx="1" fill="#f8fafc" stroke="#1b1008" strokeWidth="1" />
          <rect x="54" y="53.5" width="5.2" height="4.2" rx="1" fill="#f8fafc" stroke="#1b1008" strokeWidth="1" />
          <rect x="64" y="53" width="4.8" height="4.4" rx="1" fill="#f8fafc" stroke="#1b1008" strokeWidth="1" />

          {/* Huge Shiny Crimson-Red & Yellow Dome Helmet */}
          <path
            d="M25 40 C24 10, 46 3, 62 3 C82 3, 96 18, 93 46 L84 48 C84 32, 76 26, 56 26 C38 26, 33 33, 33 42 Z"
            fill="url(#cvzHelmGloss)"
            stroke="#1b1008"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          {/* Wide Yellow-Gold Center Helmet Stripe */}
          <path d="M51 4 C57 3, 64 4, 68 6 L62 26 L48 26 Z" fill="#facc15" stroke="#1b1008" strokeWidth="1.8" />
          {/* Curved Glossy White Specular Highlight */}
          <path
            d="M36 22 C40 13, 47 10, 52 10"
            fill="none"
            stroke="#ffffff"
            strokeWidth="4.2"
            strokeLinecap="round"
            opacity="0.58"
          />
          {/* Side Yellow Rim Accent & Ear Hole */}
          <circle cx="80" cy="39" r="4.6" fill="#1e293b" stroke="#facc15" strokeWidth="2" />
          {/* Curved Grey Steel Facemask Cage */}
          <path
            d="M31 44 L20 51 L38 61 M22 52 L56 56 M29 47 L58 50"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M31 44 L20 51 L38 61"
            fill="none"
            stroke="#1b1008"
            strokeWidth="1"
            strokeLinecap="round"
            opacity="0.45"
          />
        </g>
      </svg>

      {/* Contact Ground Shadow */}
      <div className="w-[74px] h-[14px] rounded-full bg-black/55 blur-[3px] -mt-3" />
    </div>
  );
};

export const ChickenRoadGame: React.FC<ChickenRoadGameProps> = ({
  userBalance,
  onBack,
  onOpenWallet,
}) => {
  const [difficulty, setDifficulty] = useState<Difficulty>('HARD');
  const [betAmount, setBetAmount] = useState<number>(3);
  const [activeBet, setActiveBet] = useState<number>(0);
  const [phase, setPhase] = useState<GamePhase>('IDLE');
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [caughtLane, setCaughtLane] = useState<number | null>(null);
  const [isJumping, setIsJumping] = useState<boolean>(false);
  const [chickenJumpStage, setChickenJumpStage] = useState<'IDLE' | 'PREP' | 'LEAP' | 'LAND'>('IDLE');
  const [recentGhostLane, setRecentGhostLane] = useState<number | null>(null);
  const [recentKoLane, setRecentKoLane] = useState<number | null>(null);
  const [camShake, setCamShake] = useState<'NONE' | 'HIT' | 'HARD'>('NONE');
  const [flashType, setFlashType] = useState<'NONE' | 'HIT' | 'DANGER'>('NONE');
  const [floatCallout, setFloatCallout] = useState<{
    lane: number;
    mult: number;
    payout: number;
    key: number;
  } | null>(null);
  const [muted, setMuted] = useState<boolean>(!soundManager.enabled);

  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [betDrawerOpen, setBetDrawerOpen] = useState<boolean>(false);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; type: 'win' | 'error' } | null>(null);

  const [lastWin, setLastWin] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const val = Number(localStorage.getItem(LAST_WIN_KEY));
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  });

  const [history, setHistory] = useState<ChickenRunRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 25);
      }
    } catch {
      // ignore
    }
    return [];
  });

  const jumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ghostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(430);

  const config = DIFFICULTIES[difficulty];
  const currentMultiplier = currentStep > 0 ? config.multipliers[currentStep - 1] : 1;
  const potentialPayout =
    phase === 'PLAYING' && currentStep > 0
      ? Math.round(activeBet * currentMultiplier * 100) / 100
      : 0;

  useEffect(() => {
    const updateWidth = () => {
      if (viewportRef.current) {
        setViewportWidth(viewportRef.current.clientWidth || 430);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 25)));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    if (lastWin > 0) {
      try {
        localStorage.setItem(LAST_WIN_KEY, String(lastWin));
      } catch {
        // ignore
      }
    }
  }, [lastWin]);

  useEffect(() => {
    return () => {
      if (prepTimerRef.current) clearTimeout(prepTimerRef.current);
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
      if (landTimerRef.current) clearTimeout(landTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (text: string, type: 'win' | 'error' = 'win') => {
    setToast({ text, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2200);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundManager.enabled = !nextMuted;
  };

  const updateBet = (val: number) => {
    if (phase === 'PLAYING' || isJumping) return;
    cvzAudio.playTap();
    setBetAmount(Math.max(1, Math.min(25000, Math.round(val * 100) / 100)));
  };

  const cycleDifficulty = () => {
    if (phase === 'PLAYING' || isJumping) return;
    cvzAudio.playTap();
    const idx = DIFFICULTY_ORDER.indexOf(difficulty);
    const next = DIFFICULTY_ORDER[(idx + 1) % DIFFICULTY_ORDER.length];
    setDifficulty(next);
    setCurrentStep(0);
    setCaughtLane(null);
    setPhase('IDLE');
  };

  const recordRun = (entry: Omit<ChickenRunRecord, 'id'>) => {
    setHistory((prev) => [
      { id: `cvz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...entry },
      ...prev.slice(0, 24),
    ]);
  };

  const prepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const landTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerCameraJuice = (shake: 'HIT' | 'HARD', flash: 'HIT' | 'DANGER', duration = 300) => {
    setCamShake(shake);
    setFlashType(flash);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setCamShake('NONE');
      setFlashType('NONE');
    }, duration);
  };

  const executeStep = (targetStep: number, stake: number) => {
    setIsJumping(true);
    setBetDrawerOpen(false);
    setMenuOpen(false);
    const survived = gameEngine.resolveChickenStep(difficulty, targetStep);

    // Stage 1: Silky anticipation crouch/squash prep
    setChickenJumpStage('PREP');
    if (prepTimerRef.current) clearTimeout(prepTimerRef.current);
    if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
    if (landTimerRef.current) clearTimeout(landTimerRef.current);

    prepTimerRef.current = setTimeout(() => {
      // Stage 2: Mid-air parabolic leap + fire blast stream (exact 360ms sync!)
      cvzAudio.playJumpWhoosh();
      setChickenJumpStage('LEAP');
      if (survived) {
        setCurrentStep(targetStep);
      }

      jumpTimerRef.current = setTimeout(() => {
        setIsJumping(false);

        if (survived) {
          // Stage 3: Touchdown squash + dust puff + impact shake & floating payout!
          setChickenJumpStage('LAND');
          landTimerRef.current = setTimeout(() => setChickenJumpStage('IDLE'), 240);

          const stepMult = config.multipliers[targetStep - 1];
          const stepWin = Math.round(stake * stepMult * 100) / 100;
          setFloatCallout({
            lane: targetStep,
            mult: stepMult,
            payout: stepWin,
            key: Date.now(),
          });

          cvzAudio.playJumpSmash(targetStep);
          triggerCameraJuice('HIT', 'HIT', 280);
          setRecentKoLane(targetStep);
          setRecentGhostLane(targetStep);
          if (ghostTimerRef.current) clearTimeout(ghostTimerRef.current);
          ghostTimerRef.current = setTimeout(() => {
            setRecentGhostLane(null);
            setRecentKoLane(null);
            setFloatCallout(null);
          }, 1250);

          if (targetStep >= config.lanes) {
            const mult = config.multipliers[config.lanes - 1];
            const win = Math.round(stake * mult * 100) / 100;
            setLastWin(win);
            setPhase('WON');
            gameEngine.adjustUserBalance(win);
            gameEngine.recordGameWin('chicken', win);
            cvzAudio.playCashout();
            recordRun({
              difficulty,
              step: targetStep,
              totalLanes: config.lanes,
              bet: stake,
              multiplier: mult,
              payout: win,
              result: 'WON',
            });
            showToast(`Jackpot! Won ₹${win.toFixed(2)}`, 'win');
          }
        } else {
          setChickenJumpStage('IDLE');
          cvzAudio.playCaught();
          triggerCameraJuice('HARD', 'DANGER', 460);
          setCaughtLane(targetStep);
          setCurrentStep(targetStep - 1);
          setPhase('CAUGHT');
          gameEngine.recordGameLoss('chicken');
          recordRun({
            difficulty,
            step: targetStep,
            totalLanes: config.lanes,
            bet: stake,
            multiplier: 0,
            payout: 0,
            result: 'CAUGHT',
          });

          // Smooth reset back to idle after double-zombie cheer
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
          resetTimerRef.current = setTimeout(() => {
            setCaughtLane(null);
            setCurrentStep(0);
            setPhase('IDLE');
          }, 1550);
        }
      }, 360);
    }, 90);
  };

  const handleMainButton = () => {
    if (isJumping || phase === 'CAUGHT') return;

    if (phase === 'PLAYING') {
      const nextStep = currentStep + 1;
      if (nextStep <= config.lanes) {
        executeStep(nextStep, activeBet);
      }
      return;
    }

    // Start new round from IDLE or WON
    if (betAmount <= 0) {
      showToast('Enter a valid bet amount', 'error');
      return;
    }
    if (gameEngine.user.balance < betAmount) {
      showToast('Insufficient balance — Deposit now', 'error');
      return;
    }

    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    gameEngine.adjustUserBalance(-betAmount);
    gameEngine.recordGameWager('chicken', betAmount);
    cvzAudio.playStart();

    setActiveBet(betAmount);
    setCurrentStep(0);
    setCaughtLane(null);
    setRecentGhostLane(null);
    setPhase('PLAYING');
    executeStep(1, betAmount);
  };

  const handleCashout = () => {
    if (phase !== 'PLAYING' || isJumping || currentStep <= 0) return;
    const mult = config.multipliers[currentStep - 1];
    const win = Math.round(activeBet * mult * 100) / 100;
    setLastWin(win);
    setPhase('WON');
    gameEngine.adjustUserBalance(win);
    gameEngine.recordGameWin('chicken', win);
    cvzAudio.playCashout();
    recordRun({
      difficulty,
      step: currentStep,
      totalLanes: config.lanes,
      bet: activeBet,
      multiplier: mult,
      payout: win,
      result: 'WON',
    });
    showToast(`Cashed out ${mult.toFixed(2)}x · +₹${win.toFixed(2)}`, 'win');
  };

  // Horizontal smooth scrolling camera matching video framing
  const totalTrackWidth = START_WIDTH + config.lanes * LANE_WIDTH + END_WIDTH;
  const trackTranslateX = useMemo(() => {
    if (currentStep === 0) return 0;
    const chickenCenter = START_WIDTH + (currentStep - 0.5) * LANE_WIDTH;
    const desired = chickenCenter - viewportWidth * 0.28;
    const maxScroll = Math.max(0, totalTrackWidth - viewportWidth);
    return Math.max(0, Math.min(maxScroll, desired));
  }, [currentStep, totalTrackWidth, viewportWidth]);

  const chickenLeftPx =
    currentStep === 0
      ? 48
      : START_WIDTH + (currentStep - 1) * LANE_WIDTH + (LANE_WIDTH - 116) / 2;

  const chickenState: 'IDLE' | 'PREP' | 'LEAP' | 'LAND' | 'SCARED' | 'WON' =
    phase === 'CAUGHT'
      ? 'SCARED'
      : chickenJumpStage === 'PREP'
        ? 'PREP'
        : chickenJumpStage === 'LEAP'
          ? 'LEAP'
          : chickenJumpStage === 'LAND'
            ? 'LAND'
            : phase === 'WON'
              ? 'WON'
              : 'IDLE';

  const canCashout = phase === 'PLAYING' && currentStep > 0 && !isJumping;
  const isHotStreak = phase === 'PLAYING' && currentStep >= 2;

  if (!gameEngine.chickenAdmin.enabled) {
    return (
      <div className="min-h-screen bg-[#0a1826] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 text-2xl font-black">
          !
        </div>
        <h2 className="text-lg font-display font-black">Chicken vs Zombies Paused</h2>
        <p className="text-xs text-slate-400 max-w-[260px]">
          Admin ne ye game temporarily off kiya hai. Lobby par wapas jayein ya Admin Panel se ON karein.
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
    <div className="min-h-screen h-[100dvh] bg-[#0a1826] text-white flex flex-col overflow-hidden relative select-none">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-2xl whitespace-nowrap ${
            toast.type === 'win'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-rose-500 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* 1. UPPER NIGHT GRAVEYARD ARENA (Fills viewport height cleanly) */}
      <div
        ref={viewportRef}
        className={`relative flex-1 w-full overflow-hidden bg-gradient-to-b from-[#06121f] via-[#0d243b] to-[#1a3a52] ${
          camShake === 'HARD' ? 'cvz-cam-shake-hard' : camShake === 'HIT' ? 'cvz-cam-shake' : ''
        }`}
      >
        {/* Warm Ember Hit Flash / Crimson Caught Vignette */}
        {flashType === 'HIT' && (
          <div
            aria-hidden="true"
            className="cvz-hit-flash absolute inset-0 z-35 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 56% 62%, rgba(251,191,36,0.42) 0%, rgba(249,115,22,0.16) 45%, transparent 78%)',
            }}
          />
        )}
        {flashType === 'DANGER' && (
          <div
            aria-hidden="true"
            className="cvz-danger-flash absolute inset-0 z-35 pointer-events-none"
            style={{
              boxShadow: 'inset 0 0 90px 26px rgba(239,68,68,0.62)',
            }}
          />
        )}

        {/* Ambient Moonlit Graveyard Fireflies */}
        <div className="absolute inset-0 z-15 pointer-events-none overflow-hidden" aria-hidden="true">
          {[
            { left: '12%', bottom: '36%', size: 4, dur: '5.4s', delay: '0s', color: '#a3e635' },
            { left: '28%', bottom: '48%', size: 3.5, dur: '6.1s', delay: '1.2s', color: '#fde047' },
            { left: '46%', bottom: '32%', size: 4, dur: '4.9s', delay: '0.6s', color: '#6ee7b7' },
            { left: '63%', bottom: '54%', size: 3.5, dur: '5.8s', delay: '2.1s', color: '#fde047' },
            { left: '78%', bottom: '40%', size: 4.5, dur: '6.4s', delay: '0.9s', color: '#a3e635' },
            { left: '89%', bottom: '58%', size: 3, dur: '5.1s', delay: '1.7s', color: '#86efac' },
            { left: '20%', bottom: '62%', size: 3, dur: '6.8s', delay: '2.6s', color: '#fef08a' },
          ].map((ff, i) => (
            <span
              key={i}
              className="cvz-firefly absolute rounded-full"
              style={
                {
                  left: ff.left,
                  bottom: ff.bottom,
                  width: ff.size,
                  height: ff.size,
                  backgroundColor: ff.color,
                  boxShadow: `0 0 10px 2px ${ff.color}`,
                  '--ff-dur': ff.dur,
                  '--ff-delay': ff.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Top Floating Header inside Graveyard Sky */}
        <header className="absolute top-0 inset-x-0 z-40 px-3.5 pt-3 pb-2 flex items-start justify-between pointer-events-none">
          <div className="pointer-events-auto">
            <ChickenVsZombiesLogo />
          </div>

          <div className="flex items-center gap-2 pointer-events-auto mt-1">
            {isHotStreak && (
              <div
                className="px-2.5 h-8 rounded-full bg-amber-400/20 border border-amber-300/60 backdrop-blur-sm flex items-center gap-1 text-[11px] font-mono font-black text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)]"
                aria-label={`${currentStep} lane streak`}
              >
                <span aria-hidden="true">🔥</span>
                <span>{currentStep}x</span>
              </div>
            )}
            <button
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-[#132230]/85 border border-white/20 flex items-center justify-center text-white shadow-lg active:scale-95 transition-transform cursor-pointer"
              aria-label="Back to Lobby"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                setMenuOpen((v) => !v);
                setBetDrawerOpen(false);
              }}
              className="w-10 h-10 rounded-full bg-[#132230]/90 border border-white/25 flex items-center justify-center text-white shadow-lg active:scale-95 transition-transform cursor-pointer"
              aria-label="Game Menu"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Hamburger Menu Popover */}
        {menuOpen && (
          <div className="absolute top-16 right-3.5 z-50 w-52 rounded-2xl bg-[#11202d]/95 backdrop-blur-md border border-emerald-400/25 shadow-2xl p-2 space-y-1">
            <button
              onClick={handleToggleMute}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                Sound Effects
              </span>
              <span className={muted ? 'text-rose-300' : 'text-emerald-300'}>{muted ? 'OFF' : 'ON'}</span>
            </button>

            <button
              onClick={() => {
                setMenuOpen(false);
                setShowHistoryModal(true);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold cursor-pointer"
            >
              <History className="w-4 h-4 text-amber-300" />
              <span>Run History ({history.length})</span>
            </button>

            <button
              onClick={() => {
                setMenuOpen(false);
                setShowRulesModal(true);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-sky-300" />
              <span>Rules & Odds</span>
            </button>

            <button
              onClick={() => {
                setMenuOpen(false);
                onOpenWallet();
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold text-amber-300 cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Deposit / Wallet</span>
            </button>

            <div className="h-px bg-white/10 my-1" />

            <button
              onClick={() => {
                setMenuOpen(false);
                onBack();
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-rose-500/20 text-xs font-bold text-rose-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit Game</span>
            </button>
          </div>
        )}

        {/* Hand-Painted Night Graveyard Backdrop with Smooth Parallax */}
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden bg-[#081726]"
          aria-hidden="true"
        >
          <img
            src={graveyardBg}
            alt="Moonlit haunted graveyard"
            referrerPolicy="no-referrer"
            className="absolute bottom-0 left-0 h-full w-auto min-w-[215%] max-w-none object-cover object-bottom gpu-layer select-none"
            style={{
              transform: `translate3d(-${Math.round(trackTranslateX * 0.22)}px, 0, 0)`,
              transition: 'transform 680ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
          {/* Subtle top vignette for crisp logo & menu readability */}
          <div className="absolute top-0 inset-x-0 h-28 bg-gradient-to-b from-[#040c16]/75 via-[#040c16]/25 to-transparent" />
          {/* Soft drifting moonlit mist above fence */}
          <div className="cvz-mist-drift absolute -inset-x-10 bottom-[132px] h-28 bg-gradient-to-t from-[#3ba8b8]/22 via-[#1d5e70]/12 to-transparent" />
          {/* Gentle ground contact darkening right above console */}
          <div className="absolute bottom-0 inset-x-0 h-6 bg-gradient-to-t from-[#0b1013]/85 to-transparent" />
        </div>

        {/* GPU-Accelerated Smooth Scrolling Graveyard Lane */}
        <div
          className="absolute inset-y-0 left-0 flex items-stretch gpu-layer"
          style={{
            width: totalTrackWidth,
            transform: `translate3d(-${trackTranslateX}px, 0, 0)`,
            transition: 'transform 540ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* START CEMETERY GATE ZONE (Left Pillar + Cross + Skull) */}
          <div className="relative h-full shrink-0" style={{ width: START_WIDTH }}>
            {/* Cemetery Stone Entrance Pillar with ball finial grounded on dirt */}
            <div className="absolute left-1 bottom-[14px] w-[58px] h-[182px] flex flex-col items-center pointer-events-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]">
              <div className="w-[38px] h-[38px] rounded-full bg-gradient-to-br from-[#7e9ba6] via-[#516a75] to-[#263840] border-[3px] border-[#111c22] shadow-lg -mb-1" />
              <div className="w-[58px] h-[19px] rounded-sm bg-gradient-to-b from-[#738f9a] to-[#3f555e] border-[3px] border-[#111c22]" />
              <div className="w-[48px] flex-1 bg-gradient-to-r from-[#5e7b86] via-[#465e68] to-[#2a3d46] border-x-[3px] border-[#111c22] relative">
                <div className="w-full h-3 bg-[#1e2d34]/55 absolute top-14" />
                <div className="w-6 h-1.5 bg-[#1e2d34]/45 absolute bottom-8 left-2 rounded-full" />
              </div>
              <div className="w-[62px] h-[22px] bg-gradient-to-b from-[#4f6873] to-[#263840] border-[3px] border-[#111c22]" />
            </div>
          </div>

          {/* PLAYABLE GRAVEYARD LANES */}
          {config.multipliers.map((mult, idx) => {
            const laneNum = idx + 1;
            const isCleared = currentStep >= laneNum && caughtLane !== laneNum;
            const isPastCleared = laneNum < currentStep && caughtLane !== laneNum;
            const isCaughtLane = caughtLane === laneNum;
            const isKoAnimating = recentKoLane === laneNum;
            const isGhostRising = recentGhostLane === laneNum;
            // Trigger immediately when the zombie dies on this lane (once leap finishes), not a step later!
            const isTombReplaced = isCleared && (!isJumping || laneNum < currentStep);
            const showSunflower = isTombReplaced;
            const isNextClickLane = phase === 'PLAYING' && laneNum === currentStep + 1 && !isJumping;

            return (
              <div
                key={laneNum}
                onClick={() => {
                  if (isNextClickLane) handleMainButton();
                }}
                style={{ width: LANE_WIDTH }}
                className={`relative h-full shrink-0 ${isNextClickLane ? 'cursor-pointer' : ''}`}
              >
                {/* Smiling Sunflower sprouts up from the ground right as the stone board sinks away! */}
                {showSunflower && (
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-[96px] z-[9] scale-[1.18] origin-bottom">
                    <SunflowerProp />
                  </div>
                )}

                {/* Subtle pulsing emerald/gold chevron on active next playable lane */}
                {isNextClickLane && (
                  <div
                    aria-hidden="true"
                    className="cvz-next-arrow absolute left-1/2 bottom-[214px] z-25 pointer-events-none flex flex-col items-center"
                  >
                    <svg viewBox="0 0 28 20" className="w-6 h-4 drop-shadow-[0_0_8px_rgba(74,222,128,0.9)]">
                      <path
                        d="M3 3 L14 15 L25 3"
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}

                {/* Multiplier Tombstone (sinks/disappears right as zombie dies so Sunflower replaces it!) */}
                <div
                  className={`absolute left-1/2 -translate-x-1/2 bottom-[92px] z-10 scale-[1.15] origin-bottom transition-transform duration-200 ${
                    isTombReplaced ? 'cvz-tomb-exit' : isNextClickLane ? 'hover:scale-[1.21]' : ''
                  }`}
                >
                  <Tombstone
                    multiplier={mult}
                    status={isCaughtLane ? 'ACTIVE_LOSS' : isCleared ? 'CLEARED' : 'UPCOMING'}
                  />
                </div>

                {/* Floating Multiplier & Win Callout */}
                {floatCallout && floatCallout.lane === laneNum && (
                  <div
                    key={floatCallout.key}
                    className="cvz-float-win absolute left-1/2 bottom-[164px] z-35 pointer-events-none flex flex-col items-center whitespace-nowrap"
                  >
                    <span
                      className="font-display font-black text-[18px] text-amber-300 leading-none"
                      style={{ textShadow: '0 2px 6px rgba(0,0,0,0.85), 0 0 14px rgba(250,204,21,0.75)' }}
                    >
                      {floatCallout.mult.toFixed(2)}x
                    </span>
                    <span
                      className="font-mono font-black text-[12px] text-emerald-300 leading-none mt-0.5 tabular-nums"
                      style={{ textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}
                    >
                      +₹{floatCallout.payout.toFixed(2)}
                    </span>
                  </div>
                )}

                {/* Spectral Ghost rising out of cleared tombstone */}
                {isGhostRising && (
                  <div className="scale-115 origin-bottom">
                    <SpectralGhost />
                  </div>
                )}

                {/* Clean Energy Pop Ring + Real Tumbling Zombie Death Pieces Falling & Bouncing on Dirt */}
                {isKoAnimating && (
                  <>
                    {/* Soft glowing golden-emerald shockwave ring on impact */}
                    <svg
                      viewBox="0 0 88 88"
                      className="cvz-hit-ring absolute left-1/2 bottom-[38px] w-[82px] h-[82px] z-30 pointer-events-none"
                      aria-hidden="true"
                    >
                      <circle
                        cx="44"
                        cy="44"
                        r="30"
                        fill="rgba(254,240,138,0.22)"
                        stroke="#fde047"
                        strokeWidth="5"
                      />
                      <circle
                        cx="44"
                        cy="44"
                        r="19"
                        fill="none"
                        stroke="#a3e635"
                        strokeWidth="3.5"
                      />
                    </svg>

                    {/* Popping Gold Coin */}
                    <div className="cvz-coin-pop absolute left-1/2 bottom-[46px] z-30 pointer-events-none">
                      <GoldCoinIcon className="w-7 h-7 drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]" />
                    </div>

                    {/* 1. Red/Gold Football Helmet tumbling & bouncing down right onto the dirt */}
                    <svg
                      viewBox="0 0 46 38"
                      aria-hidden="true"
                      className="cvz-part-drop absolute left-1/2 -ml-5 bottom-[72px] w-10 h-8 z-25 pointer-events-none drop-shadow-[0_4px_4px_rgba(0,0,0,0.55)]"
                      style={
                        {
                          '--px-mid': '-10px',
                          '--py-peak': '-56px',
                          '--px-end': '-4px',
                          '--py-ground': '46px',
                          '--pr-mid': '-95deg',
                          '--pr-end': '-165deg',
                          '--pdur': '0.72s',
                        } as React.CSSProperties
                      }
                    >
                      <path
                        d="M5 27 C4 9, 23 3, 35 11 C42 16, 42 25, 38 30 L10 31 Z"
                        fill="#dc2626"
                        stroke="#1b1008"
                        strokeWidth="2.6"
                        strokeLinejoin="round"
                      />
                      <path d="M19 5 L27 6 L24 30 L17 30 Z" fill="#facc15" stroke="#1b1008" strokeWidth="1.4" />
                      <path d="M35 20 L43 24 L37 31" fill="none" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
                    </svg>

                    {/* 2. Olive Green Zombie Arm / Hand flipping left & dropping to dirt */}
                    <svg
                      viewBox="0 0 40 20"
                      aria-hidden="true"
                      className="cvz-part-drop absolute left-1/2 -ml-6 bottom-[64px] w-9 h-4.5 z-25 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.5)]"
                      style={
                        {
                          '--px-mid': '-26px',
                          '--py-peak': '-38px',
                          '--px-end': '-32px',
                          '--py-ground': '40px',
                          '--pr-mid': '-150deg',
                          '--pr-end': '-320deg',
                          '--pdur': '0.68s',
                          '--pdelay': '0.03s',
                        } as React.CSSProperties
                      }
                    >
                      <path
                        d="M3 10 L26 6 L34 3 L37 11 L28 15 L5 16 Z"
                        fill="#92b03b"
                        stroke="#1b1008"
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                      />
                    </svg>

                    {/* 3. Golden Shoulder Pad / Armor Scrap tumbling right onto dirt */}
                    <svg
                      viewBox="0 0 28 20"
                      aria-hidden="true"
                      className="cvz-part-drop absolute left-1/2 bottom-[66px] w-7 h-5 z-25 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.5)]"
                      style={
                        {
                          '--px-mid': '24px',
                          '--py-peak': '-42px',
                          '--px-end': '26px',
                          '--py-ground': '42px',
                          '--pr-mid': '130deg',
                          '--pr-end': '250deg',
                          '--pdur': '0.7s',
                          '--pdelay': '0.04s',
                        } as React.CSSProperties
                      }
                    >
                      <ellipse cx="14" cy="10" rx="11" ry="6.5" fill="#facc15" stroke="#1b1008" strokeWidth="2.2" />
                      <path d="M8 8 Q14 5 20 8" fill="none" stroke="#fef9c3" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>

                    {/* 4. Chunky Brown Football Cleat bouncing slightly right */}
                    <svg
                      viewBox="0 0 28 22"
                      aria-hidden="true"
                      className="cvz-part-drop absolute left-1/2 bottom-[42px] w-7 h-5.5 z-25 pointer-events-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.5)]"
                      style={
                        {
                          '--px-mid': '34px',
                          '--py-peak': '-34px',
                          '--px-end': '38px',
                          '--py-ground': '20px',
                          '--pr-mid': '175deg',
                          '--pr-end': '340deg',
                          '--pdur': '0.64s',
                          '--pdelay': '0.02s',
                        } as React.CSSProperties
                      }
                    >
                      <path
                        d="M4 5 L18 5 L24 14 L22 19 L4 19 Z"
                        fill="#523624"
                        stroke="#1b1008"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                      />
                      <path d="M5 17 H21" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
                    </svg>

                    {/* 5. Scattered Green Zombie Leaf / Jersey Scraps dropping onto dirt */}
                    <span
                      className="cvz-part-drop absolute left-1/2 bottom-[60px] w-3.5 h-2.5 rounded-full bg-lime-400 border border-lime-950 z-25 pointer-events-none"
                      style={
                        {
                          '--px-mid': '-18px',
                          '--py-peak': '-28px',
                          '--px-end': '-20px',
                          '--py-ground': '38px',
                          '--pr-mid': '120deg',
                          '--pr-end': '210deg',
                          '--pdur': '0.58s',
                        } as React.CSSProperties
                      }
                    />
                    <span
                      className="cvz-part-drop absolute left-1/2 bottom-[64px] w-3 h-2.5 rounded-full bg-red-600 border border-red-950 z-25 pointer-events-none"
                      style={
                        {
                          '--px-mid': '14px',
                          '--py-peak': '-32px',
                          '--px-end': '12px',
                          '--py-ground': '40px',
                          '--pr-mid': '-110deg',
                          '--pr-end': '-240deg',
                          '--pdur': '0.62s',
                          '--pdelay': '0.05s',
                        } as React.CSSProperties
                      }
                    />
                  </>
                )}

                {/* Crushed Zombie Helmet/Hand/Leaf Pile left behind on dirt after every clear! */}
                {isCleared && !isKoAnimating && (
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-[14px] z-[12]">
                    <ZombieKoPile />
                  </div>
                )}

                {/* Football Zombie (double-zombie cheer on catch matching frames 00:09 & 00:15!) */}
                {(!isCleared || isKoAnimating) && (
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-[20px] z-20 scale-[1.16] origin-bottom">
                    <FootballZombie
                      state={
                        isCaughtLane || (phase === 'CAUGHT' && caughtLane !== null && laneNum === caughtLane + 1)
                          ? 'VICTORY'
                          : isKoAnimating
                            ? 'KO'
                            : 'IDLE'
                      }
                    />
                  </div>
                )}

                {/* Electric green spark flash between zombie & chicken when caught */}
                {isCaughtLane && (
                  <div className="cvz-spark-flash absolute -left-6 bottom-[66px] z-30 pointer-events-none">
                    <svg viewBox="0 0 42 52" className="w-[44px] h-[54px] drop-shadow-[0_0_14px_#86efac]" aria-hidden="true">
                      <path
                        d="M24 2 L8 26 L20 26 L16 50 L34 22 L21 22 Z"
                        fill="#d1fae5"
                        stroke="#10b981"
                        strokeWidth="2.5"
                      />
                    </svg>
                  </div>
                )}
              </div>
            );
          })}

          {/* FINISH GRAVEYARD TROPHY GATE */}
          <div className="relative h-full shrink-0 flex flex-col items-center justify-end pb-[34px]" style={{ width: END_WIDTH }}>
            <div className="w-[74px] h-[94px] rounded-t-full bg-gradient-to-b from-amber-300/35 to-emerald-400/25 border-2 border-amber-300/80 flex flex-col items-center justify-center shadow-[0_0_28px_rgba(251,191,36,0.5)]">
              <GoldCoinIcon className="w-11 h-11 drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
              <span className="text-[11px] font-mono font-black text-amber-100 mt-1">WIN</span>
            </div>
          </div>

          {/* HERO CHICKEN (GPU-composited silky glide, synced 360ms with parabolic leap) */}
          <div
            className="absolute bottom-[20px] left-0 z-30 origin-bottom"
            style={{
              transform: `translate3d(${chickenLeftPx}px, 0, 0) scale(1.16)`,
              transition: 'transform 360ms cubic-bezier(0.2, 0.9, 0.25, 1)',
              willChange: 'transform',
            }}
          >
            <HeroChicken state={chickenState} streak={phase === 'PLAYING' ? currentStep : 0} />
          </div>
        </div>
      </div>

      {/* Bet Picker Popover Drawer (opens when tapping BET panel) */}
      {betDrawerOpen && phase !== 'PLAYING' && (
        <div className="absolute bottom-[148px] inset-x-3 z-50 rounded-2xl bg-[#161c20]/95 backdrop-blur-md border border-amber-400/35 p-3 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
              Select Bet Amount
            </span>
            <button
              onClick={() => setBetDrawerOpen(false)}
              className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2 bg-[#0e1316] rounded-xl p-1.5 border border-white/10">
            <button
              onClick={() => updateBet(1)}
              className="px-2.5 h-8 rounded-lg bg-[#252f35] text-[10.5px] font-mono font-black text-slate-200 cursor-pointer"
            >
              MIN
            </button>
            <button
              onClick={() => updateBet(betAmount >= 10 ? betAmount - 10 : betAmount - 1)}
              className="w-8 h-8 rounded-lg bg-[#252f35] flex items-center justify-center text-white cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="flex-1 text-center font-mono font-black text-[16px] text-amber-300 tabular-nums">
              ₹{betAmount}
            </div>
            <button
              onClick={() => updateBet(betAmount < 10 ? betAmount + 1 : betAmount + 10)}
              className="w-8 h-8 rounded-lg bg-[#252f35] flex items-center justify-center text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => updateBet(Math.min(25000, Math.max(1, Math.floor(userBalance))))}
              className="px-2.5 h-8 rounded-lg bg-[#252f35] text-[10.5px] font-mono font-black text-amber-300 cursor-pointer"
            >
              MAX
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {QUICK_BETS.map((amt) => (
              <button
                key={amt}
                onClick={() => {
                  updateBet(amt);
                  setBetDrawerOpen(false);
                }}
                className={`py-1.5 rounded-lg text-[10.5px] font-mono font-black border cursor-pointer ${
                  betAmount === amt
                    ? 'bg-amber-400 text-slate-950 border-yellow-200'
                    : 'bg-[#20292f] text-slate-200 border-white/10 hover:bg-[#2a363e]'
                }`}
              >
                {amt >= 1000 ? `${amt / 1000}k` : amt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. EXACT REFERENCE MATTE CHARCOAL BOTTOM CONSOLE */}
      <section className="relative z-40 bg-gradient-to-b from-[#1e2428] via-[#14191c] to-[#0e1215] border-t border-white/12 px-2.5 pt-2 pb-2.5 shadow-[0_-10px_28px_rgba(0,0,0,0.65)]">
        {/* Console Outer Grid with Giant Overlapping Center Green Orb */}
        <div className="relative max-w-[420px] mx-auto">
          {/* Top Split Row: BALANCE | (center gap for orb) | CASHOUT */}
          <div className="grid grid-cols-2 gap-10 mb-1.5">
            {/* Left: BALANCE */}
            <button
              onClick={onOpenWallet}
              className="h-[46px] rounded-xl bg-gradient-to-b from-[#232a2e] to-[#171c1f] border border-white/10 px-3 flex flex-col justify-center items-start text-left active:scale-[0.98] transition-transform cursor-pointer"
            >
              <span className="text-[9.5px] font-mono font-bold tracking-[0.14em] text-slate-400 uppercase leading-none mb-1">
                Balance
              </span>
              <span className="flex items-center gap-1.5 text-[15px] font-mono font-black text-white tabular-nums leading-none">
                <GoldCoinIcon className="w-4 h-4" />
                <span>{userBalance.toFixed(2)}</span>
              </span>
            </button>

            {/* Right: CASHOUT (turns bright glossy gold when active!) */}
            <button
              onClick={handleCashout}
              disabled={!canCashout}
              className={`h-[46px] rounded-xl px-3 flex flex-col justify-center items-end text-right transition-all ${
                canCashout
                  ? 'bg-gradient-to-b from-[#ffe047] via-[#facc15] to-[#ca8a04] border border-yellow-100 shadow-[0_0_20px_rgba(250,204,21,0.55)] active:scale-[0.97] cursor-pointer'
                  : 'bg-gradient-to-b from-[#232a2e] to-[#171c1f] border border-white/10 opacity-90 cursor-default'
              }`}
            >
              <span
                className={`text-[9.5px] font-mono font-bold tracking-[0.14em] uppercase leading-none mb-1 ${
                  canCashout ? 'text-[#422006]' : 'text-slate-400'
                }`}
              >
                Cashout
              </span>
              <span
                className={`flex items-center gap-1.5 text-[15px] font-mono font-black tabular-nums leading-none ${
                  canCashout ? 'text-[#1c1002]' : 'text-white'
                }`}
              >
                {canCashout ? (
                  <>
                    <GoldCoinIcon className="w-4 h-4" dark />
                    <span>{potentialPayout.toFixed(2)}</span>
                  </>
                ) : phase === 'PLAYING' ? (
                  <span>0.00</span>
                ) : (
                  <span>-</span>
                )}
              </span>
            </button>
          </div>

          {/* Lower Split Row: BET | (center gap for orb) | DIFFICULTY */}
          <div className="grid grid-cols-2 gap-10">
            {/* Left: BET */}
            <button
              onClick={() => {
                if (phase === 'PLAYING' || isJumping) return;
                setBetDrawerOpen((v) => !v);
                setMenuOpen(false);
              }}
              disabled={phase === 'PLAYING' || isJumping}
              className="h-[46px] rounded-xl bg-gradient-to-b from-[#1a2024] to-[#121619] border border-white/10 px-3 flex flex-col justify-center items-start text-left active:scale-[0.98] disabled:opacity-65 cursor-pointer"
            >
              <span className="text-[9.5px] font-mono font-bold tracking-[0.14em] text-slate-400 uppercase leading-none mb-1">
                Bet
              </span>
              <span className="flex items-center gap-1.5 text-[15px] font-mono font-black text-white tabular-nums leading-none">
                <GoldCoinIcon className="w-4 h-4" />
                <span>{betAmount}</span>
              </span>
            </button>

            {/* Right: DIFFICULTY */}
            <button
              onClick={cycleDifficulty}
              disabled={phase === 'PLAYING' || isJumping}
              className="h-[46px] rounded-xl bg-gradient-to-b from-[#1a2024] to-[#121619] border border-white/10 px-3 flex flex-col justify-center items-end text-right active:scale-[0.98] disabled:opacity-65 cursor-pointer"
            >
              <span className="text-[9.5px] font-mono font-bold tracking-[0.14em] text-slate-400 uppercase leading-none mb-1">
                Difficulty
              </span>
              <span className={`text-[14.5px] font-display font-black tracking-wide uppercase leading-none ${phase === 'PLAYING' ? 'text-slate-200' : config.accentClass}`}>
                {config.label}
              </span>
            </button>
          </div>

          {/* CENTER GIANT GLOSSY GREEN CIRCULAR PLAY / GO ORB */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
            <div className="w-[92px] h-[92px] rounded-full bg-[#111619] p-[6px] shadow-[inset_0_4px_10px_rgba(0,0,0,0.85),0_2px_10px_rgba(0,0,0,0.65)] border border-white/10 flex items-center justify-center">
              <button
                onClick={handleMainButton}
                disabled={isJumping || phase === 'CAUGHT'}
                className={`w-full h-full rounded-full bg-gradient-to-b from-[#49eb73] via-[#1cc449] to-[#0c7a2a] border-2 flex items-center justify-center active:scale-92 transition-all duration-150 disabled:opacity-65 cursor-pointer relative overflow-hidden ${
                  isHotStreak && !isJumping
                    ? 'border-amber-200 cvz-orb-hot'
                    : phase === 'PLAYING' && !isJumping
                      ? 'border-[#a7f3d0]/80 cvz-orb-pulse'
                      : 'border-[#a7f3d0]/80 shadow-[0_0_24px_rgba(34,197,94,0.5),inset_0_6px_12px_rgba(255,255,255,0.4)]'
                }`}
                aria-label={phase === 'PLAYING' ? 'Go Next' : 'Play'}
              >
                {/* Top glossy lens sheen */}
                <span className="absolute top-1.5 inset-x-4 h-4 rounded-full bg-white/35 pointer-events-none" />
                {phase === 'PLAYING' ? (
                  <span
                    className="font-display font-black text-[28px] tracking-tight text-white relative z-10 leading-none"
                    style={{ textShadow: '0 2px 4px rgba(0,0,0,0.45)' }}
                  >
                    GO
                  </span>
                ) : (
                  <svg viewBox="0 0 36 36" className="w-9 h-9 ml-1 relative z-10 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]" aria-hidden="true">
                    <path d="M9 5 L31 18 L9 31 Z" fill="#ffffff" stroke="#ffffff" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer Strip: LAST WIN */}
        <div className="mt-2.5 text-center text-[13px] font-display font-black tracking-[0.08em] uppercase text-white tabular-nums">
          <span>LAST WIN: </span>
          <span className={lastWin > 0 ? 'text-amber-300' : 'text-slate-300'}>
            {lastWin > 0 ? lastWin.toFixed(2) : '-'}
          </span>
        </div>
      </section>

      {/* Run History Modal (via Menu) */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[390px] rounded-2xl bg-[#14222f] border border-emerald-400/25 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0e1923]">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <History className="w-4 h-4 text-amber-300" />
                Recent Runs ({history.length})
              </h3>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-3 space-y-2">
              {history.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No runs yet. Tap the green play button to begin!
                </div>
              ) : (
                history.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between bg-[#0f1a24] border border-white/8 rounded-xl px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {run.difficulty} · Lane {run.step}/{run.totalLanes}
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-400">
                        Bet ₹{run.bet}
                      </div>
                    </div>
                    <div className="text-right font-mono font-black tabular-nums">
                      {run.result === 'WON' ? (
                        <>
                          <div className="text-emerald-400">+₹{run.payout.toFixed(2)}</div>
                          <div className="text-[10px] text-amber-300">{run.multiplier.toFixed(2)}x</div>
                        </>
                      ) : (
                        <div className="text-rose-400">CAUGHT</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rules & Multipliers Modal (via Menu) */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[390px] rounded-2xl bg-[#14222f] border border-emerald-400/25 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0e1923]">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-300" />
                How to Play
              </h3>
              <button
                onClick={() => setShowRulesModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-200 leading-relaxed">
              <p>1. Tap <strong>BET</strong> or <strong>DIFFICULTY</strong> before starting.</p>
              <p>2. Tap the green <strong>Play (▶)</strong> button to jump forward and knock out the first football zombie.</p>
              <p>3. Each cleared tombstone lights up green and unlocks a higher multiplier. Tap <strong>GO</strong> to risk advancing further, or tap the glowing gold <strong>CASHOUT</strong> card to lock in your win immediately.</p>
              <div className="bg-[#0e1923] rounded-xl p-3 border border-white/10">
                <div className="text-[11px] font-mono text-amber-300 font-bold mb-1.5">
                  {config.label} Ladder ({config.riskLabel})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {config.multipliers.slice(0, 8).map((m, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 font-mono text-[10.5px] font-bold text-emerald-200"
                    >
                      {m.toFixed(2)}x
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
