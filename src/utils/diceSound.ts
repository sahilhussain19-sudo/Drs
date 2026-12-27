// Realistic Web Audio API synthesizer for Ludo ivory dice tumbling on a wooden board

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    // Exponentially decaying white noise for crisp percussive contact transient
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Schedules one crisp ivory-on-wood die clack at `startTime`.
 */
function scheduleDieClack(
  ctx: AudioContext,
  startTime: number,
  gainAmount: number,
  pitchScale = 1
) {
  // 1. Sharp ivory impact transient (bandpass-filtered noise burst)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime((1950 + Math.random() * 900) * pitchScale, startTime);
  bandpass.Q.setValueAtTime(3.2, startTime);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, startTime);
  noiseGain.gain.linearRampToValueAtTime(gainAmount * 0.85, startTime + 0.002);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.032);

  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(startTime);
  noise.stop(startTime + 0.04);

  // 2. Short resonant hollow wood/acrylic body knock
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  const baseFreq = (420 + Math.random() * 210) * pitchScale;
  osc.frequency.setValueAtTime(baseFreq * 1.45, startTime);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, startTime + 0.026);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.0001, startTime);
  oscGain.gain.linearRampToValueAtTime(gainAmount * 0.36, startTime + 0.002);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + 0.034);
}

/**
 * Unlocks Web Audio on the first user gesture (important on mobile Safari/Chrome).
 */
export function unlockDiceAudio() {
  try {
    getAudioContext();
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

/**
 * Plays a realistic ~760ms tumbling dice roll sound synchronized to the 3D cube toss & bounce.
 */
export function playDiceRollSound(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.006;
    // Crisp, rapid bounce timings matched to the faster 420ms 3D toss & smooth settle
    const bounces: [number, number, number][] = [
      [0.0, 0.3, 1.2], // Finger release flick
      [0.055, 0.42, 1.12], // Fast mid-air spin rattle
      [0.12, 0.46, 1.05], // Tumble clack
      [0.19, 0.42, 1.0], // Edge tap
      [0.27, 0.5, 0.94], // Primary landing impact
      [0.35, 0.24, 0.9], // Crisp final settle
    ];

    for (const [offset, vol, pitch] of bounces) {
      scheduleDieClack(ctx, now + offset, vol, pitch);
    }
  } catch {
    // Fail silently if audio playback is blocked
  }
}

/**
 * Plays a subtle crisp confirmation chime when a rolled number settles (brighter on a 6).
 */
export function playDiceLandSound(rolledNumber: number, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    const isSix = rolledNumber === 6;
    const notes = isSix ? [587.33, 880] : [523.25];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(isSix ? 0.14 : 0.08, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (isSix ? 0.22 : 0.12));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Fail silently
  }
}

/**
 * Plays a crisp wooden chess-pawn placement click when a piece steps onto a box.
 */
export function playPawnMoveSound(enabled = true, stepIndex = 0) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Slight ascending wooden tap pitch across consecutive squares feels crisp and tactile
    const pitch = 0.72 + Math.min(stepIndex, 6) * 0.045;
    scheduleDieClack(ctx, ctx.currentTime + 0.004, 0.24, pitch);
  } catch {
    // Fail silently
  }
}

/**
 * Plays a distinct crisp double-knock when capturing an opponent's chess pawn.
 */
export function playPawnCaptureSound(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;
    scheduleDieClack(ctx, now, 0.42, 0.62);
    scheduleDieClack(ctx, now + 0.075, 0.32, 0.48);
  } catch {
    // Fail silently
  }
}

/**
 * Plays a crisp, soft rapid slot-reel tick during live opponent avatar scrolling.
 */
export function playSearchTickSound(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.002;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.018);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
  } catch {
    // Fail silently
  }
}

/**
 * Plays an upbeat ascending triad chime when an online opponent is matched.
 */
export function playMatchFoundSound(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  } catch {
    // Fail silently
  }
}

/**
 * Triggers gentle mobile haptic vibration when a player's dice turn arrives.
 */
export function vibrateTurnCue(pattern: number | number[] = [180, 70, 180]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration errors in unsupported browsers
  }
}


