/**
 * Sounds. Board sounds are recordings of real chess pieces (Amatsuuu on Freesound, CC0):
 * pieces landing on a wooden board for moves and check, and pieces knocking into each
 * other for captures, with several takes of each so repeated moves don't sound mechanical. Feedback sounds
 * are kept deliberately plain: one soft tone, never a tune.
 */
import { celebrate } from './celebrate';
import { getSettings } from './settings';

export type BoardSound = 'move' | 'capture' | 'castle' | 'check' | 'promote';
export type FeedbackSound = 'correct' | 'wrong' | 'complete' | 'solved' | 'failed';
export type Sound = BoardSound | FeedbackSound;

const BOARD = new Set<Sound>(['move', 'capture', 'castle', 'check', 'promote']);
const SAMPLES = { move: 7, capture: 6, check: 4, miss: 3 } as const;
type SampleSet = keyof typeof SAMPLES;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let room: ConvolverNode | null = null;
const buffers: Partial<Record<SampleSet, AudioBuffer[]>> = {};
let samplesLoaded = false;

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
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -8;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);

  // A small, dark room – just enough air around the tones.
  room = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 0.6);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp = lp * 0.7 + (Math.random() * 2 - 1) * 0.3;
      d[i] = lp * Math.pow(1 - i / len, 4);
    }
  }
  room.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.18;
  room.connect(wet).connect(master);

  void loadSamples(ctx);
  return ctx;
}

/** The recordings' bytes, fetched quietly once the page is idle so the first move isn't late. */
let raw: Promise<Partial<Record<SampleSet, ArrayBuffer[]>>> | null = null;
function fetchSamples() {
  if (raw) return raw;
  const base = import.meta.env.BASE_URL;
  raw = (async () => {
    const out: Partial<Record<SampleSet, ArrayBuffer[]>> = {};
    await Promise.all(
      (Object.keys(SAMPLES) as SampleSet[]).map(async (set) => {
        const list: ArrayBuffer[] = [];
        for (let i = 0; i < SAMPLES[set]; i++) {
          try {
            const r = await fetch(`${base}sounds/${set}${i}.wav`);
            if (r.ok) list.push(await r.arrayBuffer());
          } catch {
            /* a missing take is fine */
          }
        }
        out[set] = list;
      }),
    );
    return out;
  })();
  return raw;
}

async function loadSamples(c: AudioContext) {
  const bytes = await fetchSamples();
  await Promise.all(
    (Object.keys(SAMPLES) as SampleSet[]).map(async (set) => {
      const out: AudioBuffer[] = [];
      for (const b of bytes[set] ?? []) {
        try {
          out.push(await c.decodeAudioData(b.slice(0)));
        } catch {
          /* undecodable take: skip it */
        }
      }
      buffers[set] = out;
    }),
  );
  samplesLoaded = true;
}

// Browsers only allow audio after a tap or key press: wake it up (and load the samples) on the first one.
if (typeof window !== 'undefined') {
  const early = () => {
    if (getSettings().sound) void fetchSamples();
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(early, { timeout: 4000 });
  else setTimeout(early, 1500);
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

const lastTake: Partial<Record<SampleSet, number>> = {};

/** One take from a set (never the same take twice in a row), very slightly varied like a real hand. */
function sample(set: SampleSet, t: number, gain = 1) {
  const list = buffers[set];
  if (!list?.length) return;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === lastTake[set]) i = (i + 1) % list.length;
  lastTake[set] = i;
  const src = ctx!.createBufferSource();
  src.buffer = list[i];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = ctx!.createGain();
  g.gain.value = gain * (0.88 + Math.random() * 0.12);
  src.connect(g).connect(master!);
  src.start(t);
}

/** A single soft tone: a sine with a faint octave, quick to fade. */
function tone(t: number, freq: number, { gain = 0.06, decay = 0.5, octave = 0.12, wet = true } = {}) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.008 + decay);
  g.connect(master!);
  if (wet) g.connect(room!);
  for (const [mult, amp] of [
    [1, 1],
    [2, octave],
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

/* ---------- the sounds ---------- */

const RECIPES: Record<Sound, (t: number) => void> = {
  move: (t) => sample('move', t),
  capture: (t) => sample('capture', t),
  // King, then rook.
  castle: (t) => {
    sample('move', t);
    sample('move', t + 0.11, 0.85);
  },
  check: (t) => sample('check', t),
  // The new queen is put down firmly.
  promote: (t) => sample('check', t, 0.95),
  // A quiet, short tick of a tone – confirmation, not celebration.
  correct: (t) => tone(t + 0.05, 1318.5, { gain: 0.07, decay: 0.16, octave: 0.05, wet: false }),
  // A muffled knock, like a piece put back down.
  wrong: (t) => sample('miss', t),
  // One calm two-note chord, like a notification.
  solved: (t) => {
    tone(t + 0.06, 659.3, { gain: 0.09, decay: 0.9 });
    tone(t + 0.06, 987.8, { gain: 0.05, decay: 0.8 });
  },
  complete: (t) => {
    tone(t + 0.06, 523.3, { gain: 0.08, decay: 1.2 });
    tone(t + 0.06, 784.0, { gain: 0.055, decay: 1.1 });
    tone(t + 0.06, 1046.5, { gain: 0.03, decay: 1.0 });
  },
  failed: (t) => tone(t + 0.05, 233.1, { gain: 0.1, decay: 0.45, octave: 0.2 }),
};

let lastBoard = -1;

/** Play a sound, if the user has that kind of sound switched on. */
export function playSound(s: Sound, opts: { force?: boolean } = {}) {
  const st = getSettings();
  // The good moments get a burst of colour too – even with the sound off.
  if (!opts.force && (s === 'solved' || s === 'complete')) celebrate(s === 'complete' ? 'big' : 'small');
  if (!opts.force) {
    if (!st.sound) return;
    if (BOARD.has(s) ? !st.boardSounds : !st.feedbackSounds) return;
  }
  if (typeof window === 'undefined') return;
  const c = audio();
  if (!c || !master) return;
  // The engine is still waking up (or the recordings are still loading): play as soon as it's ready.
  const ready = () => c.state === 'running' && c.currentTime > 0 && (!needsSamples(s) || samplesLoaded);
  if (!ready()) {
    if (c.state !== 'running') void c.resume();
    const t0 = performance.now();
    // A knock that arrives late feels wrong, so board sounds give up quickly; tones can wait a little.
    const patience = needsSamples(s) ? 250 : 1000;
    const wait = () => {
      if (ready()) render(c, s, st.volume);
      else if (performance.now() - t0 < patience) setTimeout(wait, 15);
    };
    wait();
    return;
  }
  render(c, s, st.volume);
}

const needsSamples = (s: Sound) => BOARD.has(s) || s === 'wrong';

function render(c: AudioContext, s: Sound, volume: number) {
  const now = c.currentTime;
  // Two board moves in the same instant (e.g. a reset) – play one.
  if (BOARD.has(s)) {
    if (now - lastBoard < 0.03) return;
    lastBoard = now;
  }
  master!.gain.setValueAtTime(Math.max(0.0001, volume) * 0.9, now);
  try {
    RECIPES[s](now + 0.003);
  } catch {
    /* audio is a nice-to-have */
  }
}
