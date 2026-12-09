import { PAWN_TOPICS } from './pawn';
import { MATE_TOPICS, MINOR_TOPICS, PRINCIPLE_TOPICS, QUEEN_TOPICS, ROOK_TOPICS } from './pieces';
import type { EgTopic } from './types';

const ALL: EgTopic[] = [...MATE_TOPICS, ...PRINCIPLE_TOPICS, ...PAWN_TOPICS, ...ROOK_TOPICS, ...MINOR_TOPICS, ...QUEEN_TOPICS];

/** Learning order: the path through stages 1–4, easier topics first within a stage. */
const ORDER = [
  'queen-mate', 'rook-mate', 'king-activity', 'rule-of-the-square', 'key-squares', 'opposition',
  'distant-opposition', 'shouldering', 'pawn-races', 'outside-passer', 'breakthrough', 'wrong-bishop',
  'rook-cutoff', 'philidor', 'lucena', 'long-side', 'rook-vs-pawn', 'queen-vs-pawn', 'trading',
  'triangulation', 'corresponding-squares', 'rook-vs-bishop', 'bishop-knight-mate',
];

export const TOPICS: EgTopic[] = [...ALL].sort((a, b) => {
  const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
  return a.stage - b.stage || (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
});

export const getTopic = (id: string) => TOPICS.find((t) => t.id === id);
