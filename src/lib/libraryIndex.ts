import { Chess } from 'chess.js';
import { OPENINGS } from '../data/openings';
import { LESSONS } from '../data/lessons';
import type { Opening, Variation } from '../data/types';
import { positionKey } from './chess';

export interface NamedPosition {
  opening: Opening;
  variation?: Variation;
  plies: number;
}
export interface LibraryMove {
  san: string;
  sources: { opening: Opening; variation?: Variation; chapterTitle?: string }[];
}

let built = false;
const names = new Map<string, NamedPosition>();
const nextMoves = new Map<string, Map<string, LibraryMove>>();

function addLine(sans: string[], opening: Opening, variation?: Variation, chapterTitle?: string, nameIt = false) {
  const c = new Chess();
  for (let i = 0; i < sans.length; i++) {
    const key = positionKey(c.fen());
    let m = nextMoves.get(key);
    if (!m) nextMoves.set(key, (m = new Map()));
    let lm = m.get(sans[i]);
    if (!lm) m.set(sans[i], (lm = { san: sans[i], sources: [] }));
    if (!lm.sources.some((s) => s.opening.id === opening.id && s.variation?.id === variation?.id))
      lm.sources.push({ opening, variation, chapterTitle });
    try {
      c.move(sans[i]);
    } catch {
      return;
    }
  }
  if (nameIt) {
    const key = positionKey(c.fen());
    const existing = names.get(key);
    if (!existing || existing.plies < sans.length) names.set(key, { opening, variation, plies: sans.length });
  }
}

function build() {
  if (built) return;
  built = true;
  for (const o of OPENINGS) {
    addLine(o.moves.split(' '), o, undefined, undefined, true);
    for (const v of o.variations) addLine(v.moves.split(' '), o, v, undefined, true);
  }
  // Name an opening's first two moves too (1.e4 c6 is already the Caro-Kann), so a
  // line that leaves before the opening's defining moves still gets a name. Only when every
  // opening passing through the position is a sub-line of one opening (1.e4 e5 stays unnamed).
  const bases = OPENINGS.map((o) => ({ o, m: o.moves.split(' ') }));
  for (const { m } of bases) {
    for (let k = 2; k <= 2 && k < m.length; k++) {
      const pre = m.slice(0, k).join(' ');
      const through = bases.filter((b) => b.m.length > k && b.m.slice(0, k).join(' ') === pre);
      const root = through.reduce((a, b) => (b.m.length < a.m.length ? b : a));
      if (!through.every((b) => b.m.slice(0, root.m.length).join(' ') === root.m.join(' '))) continue;
      const c = new Chess();
      try {
        m.slice(0, k).forEach((x) => c.move(x));
      } catch {
        continue;
      }
      const key = positionKey(c.fen());
      if (!names.has(key)) names.set(key, { opening: root.o, plies: k });
    }
  }
  for (const l of LESSONS) {
    const o = OPENINGS.find((x) => x.id === l.openingId)!;
    for (const ch of l.chapters) addLine(ch.steps.map((s) => s.san), o, undefined, ch.title);
  }
}

/** Library moves known from this position (from openings, variations and lessons). */
export function libraryMovesAt(fen: string): LibraryMove[] {
  build();
  return Array.from(nextMoves.get(positionKey(fen))?.values() ?? []);
}

/** Name of the deepest known library position along a line. */
export function nameLine(sans: string[]): NamedPosition | null {
  build();
  const c = new Chess();
  let best: NamedPosition | null = null;
  const check = () => {
    const n = names.get(positionKey(c.fen()));
    if (n) best = n;
  };
  for (const s of sans) {
    try {
      c.move(s);
    } catch {
      break;
    }
    check();
  }
  return best;
}

export function positionName(n: NamedPosition | null): string {
  if (!n) return '';
  return n.variation ? `${n.opening.name}: ${n.variation.name}` : n.opening.name;
}
