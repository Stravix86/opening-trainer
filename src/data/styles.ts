import type { Opening, StyleId, Variation } from './types';
import { OPENINGS } from './openings';
import { getLesson } from './lessons';

export interface StyleInfo {
  id: StyleId;
  label: string;
  icon: string;
  blurb: string;
  persona: string; // quiz result title
  about: string; // quiz result description
  masters?: string[];
}

export const STYLES: StyleInfo[] = [
  {
    id: 'gambit',
    label: 'Gambits',
    icon: 'spark',
    blurb: 'Give a pawn (or more) for time, open lines and the initiative.',
    persona: 'The Gambiteer',
    about: 'You happily give material for fast development and an attack. Material can wait – the initiative can’t.',
    masters: ['Paul Morphy', 'Adolf Anderssen'],
  },
  {
    id: 'aggressive',
    label: 'Aggressive',
    icon: 'target',
    blurb: 'Go after the king early and keep the pressure on.',
    persona: 'The Attacker',
    about: 'You go after the king and keep your opponent defending all game.',
    masters: ['Garry Kasparov', 'Judit Polgár'],
  },
  {
    id: 'tactical',
    label: 'Tactical',
    icon: 'bulb',
    blurb: 'Sharp positions full of forcing moves, combinations and calculation.',
    persona: 'The Tactician',
    about: 'You see combinations others miss – forks, pins and sacrifices that work. Sharp positions are your home.',
    masters: ['Mikhail Tal', 'Alexander Alekhine'],
  },
  {
    id: 'dynamic',
    label: 'Dynamic',
    icon: 'compass',
    blurb: 'Unbalanced positions where activity matters more than structure.',
    persona: 'The Dynamic Fighter',
    about: 'You like imbalance: activity, initiative and counterplay over a quiet, safe structure.',
    masters: ['Garry Kasparov', 'Vasyl Ivanchuk'],
  },
  {
    id: 'risky',
    label: 'Risky',
    icon: 'alert',
    blurb: 'Double-edged, sometimes objectively dubious – high reward, high risk.',
    persona: 'The Risk Taker',
    about: 'You’d rather win or lose than draw. You trust intuition and enjoy chaos.',
    masters: ['Mikhail Tal'],
  },
  {
    id: 'solid',
    label: 'Solid',
    icon: 'check',
    blurb: 'Safe structures, few weaknesses – hard to beat.',
    persona: 'The Rock',
    about: 'You are very hard to beat. Safety first, no loose pieces – you wait for your opponent to overreach.',
    masters: ['Tigran Petrosian', 'Vladimir Kramnik'],
  },
  {
    id: 'positional',
    label: 'Positional',
    icon: 'tree',
    blurb: 'Good squares, good pawns, long-term plans and slow squeezes.',
    persona: 'The Strategist',
    about: 'You play the long game – good squares, good pawns and small edges that slowly grow.',
    masters: ['Anatoly Karpov', 'José Raúl Capablanca'],
  },
  {
    id: 'system',
    label: 'Systems',
    icon: 'layers',
    blurb: 'Same set-up against almost anything – little theory, clear plans.',
    persona: 'The System Player',
    about: 'You like a reliable set-up you can play on autopilot and spend your energy in the middlegame.',
  },
  {
    id: 'rare',
    label: 'Rare lines',
    icon: 'star',
    blurb: 'Offbeat choices your opponents are unlikely to know.',
    persona: 'The Surprise Specialist',
    about: 'You love getting opponents out of their preparation with lines they rarely see.',
    masters: ['Bent Larsen'],
  },
];

export const styleInfo = (id: StyleId) => STYLES.find((s) => s.id === id)!;

/** Style tags for the original variations (new ones carry `styles` inline). */
const VARIATION_STYLES: Record<string, StyleId[]> = {
  pianissimo: ['solid', 'positional', 'system'],
  'giuoco-d4': ['dynamic', 'tactical'],
  evans: ['gambit', 'aggressive', 'tactical'],
  'two-knights-ng5': ['aggressive', 'tactical', 'risky'],
  closed: ['positional'],
  exchange: ['solid', 'positional'],
  berlin: ['solid', 'positional'],
  marshall: ['gambit', 'dynamic', 'aggressive'],
  'qgd-exchange': ['positional', 'solid'],
  qga: ['dynamic', 'positional'],
  slav: ['solid'],
  albin: ['gambit', 'risky', 'rare'],
  'london-classic': ['system', 'solid'],
  'london-qb6': ['dynamic'],
  'london-kid': ['system'],
  najdorf: ['dynamic', 'tactical', 'aggressive'],
  dragon: ['aggressive', 'tactical', 'risky'],
  alapin: ['solid', 'positional'],
  advance: ['positional', 'dynamic'],
  winawer: ['dynamic', 'risky', 'tactical'],
  tarrasch: ['positional'],
  'exchange-french': ['solid'],
  classical: ['solid', 'positional'],
  'advance-ck': ['positional', 'dynamic'],
  'exchange-ck': ['solid', 'positional'],
  qa5: ['solid', 'system'],
  qd6: ['solid', 'system'],
  nf6: ['gambit', 'rare'],
  'kid-classical': ['aggressive', 'dynamic'],
  samisch: ['aggressive', 'tactical'],
  'four-pawns': ['aggressive', 'risky'],
};

export const stylesOf = (v: Variation): StyleId[] => v.styles ?? VARIATION_STYLES[v.id] ?? [];

export type Slot = 'white' | 'vsE4' | 'vsD4' | 'other';
export const SLOT_LABEL: Record<Slot, string> = {
  white: 'For White',
  vsE4: 'For Black vs 1.e4',
  vsD4: 'For Black vs 1.d4 / 1.c4',
  other: 'For Black, other',
};
export function slotOf(o: Opening): Slot {
  if (o.side === 'w') return 'white';
  const first = o.moves.split(' ')[0];
  return first === 'e4' ? 'vsE4' : first === 'd4' || first === 'c4' ? 'vsD4' : 'other';
}

export interface Entry {
  opening: Opening;
  variation: Variation;
  styles: StyleId[];
  hasLesson: boolean;
}

let cache: Entry[] | null = null;
export function allEntries(): Entry[] {
  if (cache) return cache;
  cache = OPENINGS.flatMap((o) => {
    const lesson = getLesson(o.id);
    return o.variations.map((v) => ({
      opening: o,
      variation: v,
      styles: stylesOf(v),
      hasLesson: !!(v.chapter && lesson?.chapters.some((c) => c.id === v.chapter)),
    }));
  });
  return cache;
}
