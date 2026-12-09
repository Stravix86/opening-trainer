/**
 * Synthesised sounds (Web Audio): no audio files to download or license.
 * Board sounds are short wooden knocks; feedback sounds are soft bells.
 */
import { getSettings } from './settings';

export type BoardSound = 'move' | 'capture' | 'castle' | 'check' | 'promote';
export type FeedbackSound = 'correct' | 'wrong' | 'complete' | 'solved' | 'failed' | 'hint' | 'rating-up' | 'streak';
export type Sound = BoardSound | FeedbackSound;

const BOARD = new Set<Sound>(['move', 'capture', 'castle', 'check', 'promote']);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let verb: ConvolverNode | null = null;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  master = ctx.createGain();
  // A gentle limiter so overlapping sounds never clip.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);

  // Short, airy room for the bells.
  verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 1.1);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  verb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  verb.connect(wet).connect(master);

  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const n = noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  return ctx;
}

// Browsers only allow audio after a tap or key press: wake it up on the first one.
if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = audio();
    if (c && c.state === 'suspended') void c.resume();
    if (c?.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

/* ---------- building blocks ---------- */

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

/** A wooden knock: a filtered noise click plus a falling low "body". */
function knock(t: number, { pitch = 1, gain = 1, tone = 1700 } = {}) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = tone * pitch;
  bp.Q.value = 1.4;
  const ng = c.createGain();
  env(ng, t, 0.55 * gain, 0.001, 0.045);
  src.connect(bp).connect(ng).connect(master!);
  src.start(t);
  src.stop(t + 0.08);

  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(230 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(120 * pitch, t + 0.07);
  const og = c.createGain();
  env(og, t, 0.5 * gain, 0.002, 0.085);
  o.connect(og).connect(master!);
  o.start(t);
  o.stop(t + 0.12);
}

/** A soft bell: a sine with a quiet inharmonic partial, sent to the room. */
function bell(t: number, freq: number, { gain = 0.22, decay = 0.6, bright = 0.18 } = {}) {
  const c = ctx!;
  const g = c.createGain();
  env(g, t, gain, 0.006, decay);
  g.connect(master!);
  g.connect(verb!);
  for (const [mult, amp] of [
    [1, 1],
    [2, 0.25],
    [2.76, bright],
  ] as const) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    const og = c.createGain();
    og.gain.value = amp;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
}

/** A soft, rounded low tone for "not quite". */
function thud(t: number, from: number, to: number, { gain = 0.3, dur = 0.2 } = {}) {
  const c = ctx!;
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  const g = c.createGain();
  env(g, t, gain, 0.01, dur);
  o.connect(lp).connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note → Hz

/* ---------- the sounds ---------- */

const RECIPES: Record<Sound, (t: number) => void> = {
  move: (t) => knock(t),
  capture: (t) => {
    knock(t, { gain: 1.15, tone: 2300, pitch: 0.92 });
    knock(t + 0.035, { gain: 0.55, tone: 3000, pitch: 1.25 });
  },
  castle: (t) => {
    knock(t, { pitch: 1.05 });
    knock(t + 0.1, { pitch: 0.95, gain: 0.9 });
  },
  check: (t) => {
    knock(t, { gain: 1.05 });
    bell(t + 0.03, NOTE(88), { gain: 0.08, decay: 0.35, bright: 0.3 });
  },
  promote: (t) => {
    knock(t);
    [79, 83, 86, 91].forEach((n, i) => bell(t + 0.05 + i * 0.055, NOTE(n), { gain: 0.09, decay: 0.35 }));
  },
  correct: (t) => {
    bell(t + 0.04, NOTE(84), { gain: 0.11, decay: 0.45 });
    bell(t + 0.11, NOTE(91), { gain: 0.09, decay: 0.6 });
  },
  wrong: (t) => thud(t, 200, 150, { gain: 0.28, dur: 0.22 }),
  hint: (t) => bell(t, NOTE(81), { gain: 0.08, decay: 0.3, bright: 0.05 }),
  solved: (t) => {
    [72, 76, 79, 84].forEach((n, i) => bell(t + 0.08 + i * 0.075, NOTE(n), { gain: 0.14, decay: i === 3 ? 1.1 : 0.5 }));
  },
  complete: (t) => {
    [72, 76, 79, 84, 88].forEach((n, i) => bell(t + 0.08 + i * 0.085, NOTE(n), { gain: 0.14, decay: i === 4 ? 1.4 : 0.55 }));
    bell(t + 0.08 + 4 * 0.085, NOTE(79), { gain: 0.08, decay: 1.4 });
  },
  failed: (t) => {
    bell(t + 0.05, NOTE(67), { gain: 0.12, decay: 0.45, bright: 0.05 });
    bell(t + 0.22, NOTE(63), { gain: 0.11, decay: 0.7, bright: 0.05 });
  },
  'rating-up': (t) => {
    bell(t, NOTE(84), { gain: 0.08, decay: 0.3 });
    bell(t + 0.07, NOTE(88), { gain: 0.08, decay: 0.3 });
    bell(t + 0.14, NOTE(91), { gain: 0.1, decay: 0.7 });
  },
  streak: (t) => {
    [84, 88, 91, 96].forEach((n, i) => bell(t + i * 0.05, NOTE(n), { gain: 0.07, decay: 0.4, bright: 0.25 }));
  },
};

let lastBoard = -1;

/** Play a sound, if the user has that kind of sound switched on. */
export function playSound(s: Sound, opts: { force?: boolean } = {}) {
  const st = getSettings();
  if (!opts.force) {
    if (!st.sound) return;
    if (BOARD.has(s) ? !st.boardSounds : !st.feedbackSounds) return;
  }
  if (typeof window === 'undefined') return;
  const c = audio();
  if (!c || !master) return;
  // The engine is still waking up: play as soon as its clock is ticking, rather than into silence.
  if (c.state !== 'running' || c.currentTime === 0) {
    if (c.state !== 'running') void c.resume();
    const t0 = performance.now();
    const wait = () => {
      if (c.state === 'running' && c.currentTime > 0) render(c, s, st.volume);
      else if (performance.now() - t0 < 1500) setTimeout(wait, 15);
    };
    wait();
    return;
  }
  render(c, s, st.volume);
}

function render(c: AudioContext, s: Sound, volume: number) {
  const now = c.currentTime;
  // Two board moves in the same instant (e.g. a reset) – play one.
  if (BOARD.has(s)) {
    if (now - lastBoard < 0.03) return;
    lastBoard = now;
  }
  master!.gain.setValueAtTime(Math.max(0.0001, volume) * 0.9, now);
  try {
    RECIPES[s](now + 0.005);
  } catch {
    /* audio is a nice-to-have */
  }
}
