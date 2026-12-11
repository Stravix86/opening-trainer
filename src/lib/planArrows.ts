import { Chess, type Square } from 'chess.js';
import type { Side } from './chess';

/**
 * Turns a written plan ("Bring the c1-bishop to f4 or e3", "Challenge the e4-knight with Qe1/Qe2",
 * "...f5–f4") into arrows and circles on a given position.
 *
 * - Moves the planning side can make now (pieces: in one or two moves) become arrows; routes
 *   written with dashes ("Nd2–f1–g3") are drawn square by square.
 * - In Black's plans, moves written with "..." are Black's and the others White's (and the other
 *   way round in White's plans): the opponent's ideas are marked with `opp`.
 * - Enemy pieces named in a plan, and squares that can't be reached, become circles.
 */
export interface PlanMark {
  orig: string;
  dest?: string;
  /** The opponent's move, not the planning side's. */
  opp?: boolean;
}

type Piece = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
const LETTER: Record<string, Piece> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n' };
const WORD_PIECE: Record<string, Piece> = { knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k', pawn: 'p' };

function load(fen: string, side: Side): Chess | null {
  const f = fen.split(' ');
  f[1] = side;
  f[3] = '-';
  try {
    return new Chess(f.join(' '), { skipValidation: true });
  } catch {
    return null;
  }
}

const pieceAt = (fen: string, sq: string) => load(fen, 'w')?.get(sq as Square) || undefined;
const ownSquares = (fen: string, side: Side, type: Piece) =>
  (load(fen, 'w')?.board().flat() ?? []).filter((p) => p && p.color === side && p.type === type).map((p) => p!.square as string);

/** Path for a piece of `type` (optionally from `origin` / on `file`) to `dest`: one move, or two for pieces. */
function reach(fen: string, side: Side, type: Piece, dest: string, origin?: string, file?: string, twoSteps = type !== 'p'): string[] | null {
  const there = pieceAt(fen, dest);
  if (there && there.color === side && there.type === type) return null; // already there
  const c = load(fen, side);
  if (!c) return null;
  let first: any[];
  try {
    first = c.moves({ verbose: true }).filter((m: any) => m.piece === type && (!origin || m.from === origin) && (!file || m.from.includes(file)));
  } catch {
    return null;
  }
  const direct = first.find((m) => m.to === dest);
  if (direct) return [direct.from, dest];
  if (!twoSteps) return null;
  const back = (sq: string) => (side === 'w' ? +sq[1] < +origin0(first, sq)[1] : +sq[1] > +origin0(first, sq)[1]);
  for (const m of first) {
    if (m.captured || m.to === dest) continue;
    // A detour that first steps backwards, or through a square the enemy pawns cover, isn't a plan anyone would draw.
    if (back(m.to) || pawnCovers(fen, side, m.to)) continue;
    const c2 = load(fen, side)!;
    try {
      c2.move({ from: m.from, to: m.to, promotion: 'q' });
    } catch {
      continue;
    }
    const c3 = load(c2.fen(), side);
    try {
      if (c3?.moves({ square: m.to as Square, verbose: true }).some((n: any) => n.to === dest)) return [m.from, m.to, dest];
    } catch {
      /* ignore */
    }
  }
  return null;
}

const origin0 = (first: { from: string; to: string }[], to: string) => first.find((m) => m.to === to)!.from;

/** Is `sq` attacked by one of the opponent's pawns? */
function pawnCovers(fen: string, side: Side, sq: string): boolean {
  const dir = side === 'w' ? 1 : -1; // enemy pawns sit one rank further up the board for White
  const enemy = side === 'w' ? 'b' : 'w';
  const f = sq.charCodeAt(0);
  return [-1, 1].some((d) => {
    const s2 = String.fromCharCode(f + d) + (+sq[1] + dir);
    const p = /^[a-h][1-8]$/.test(s2) ? pieceAt(fen, s2) : undefined;
    return !!p && p.type === 'p' && p.color === enemy;
  });
}

/** Could a piece of `type` go from `a` to `b` on an empty board? (For routes several moves ahead.) */
function moves(type: Piece, side: Side, a: string, b: string): boolean {
  const dx = Math.abs(a.charCodeAt(0) - b.charCodeAt(0));
  const dy = Math.abs(+a[1] - +b[1]);
  if (!dx && !dy) return false;
  switch (type) {
    case 'n':
      return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
    case 'b':
      return dx === dy;
    case 'r':
      return !dx || !dy;
    case 'q':
      return dx === dy || !dx || !dy;
    case 'k':
      return dx <= 1 && dy <= 1;
    default:
      return !dx && (side === 'w' ? +b[1] > +a[1] : +b[1] < +a[1]);
  }
}

/** The piece word right before a square ("rooks to e1", "a knight on d5"), if any. */
function wordBefore(text: string, idx: number): Piece | undefined {
  const before = text.slice(Math.max(0, idx - 48), idx);
  const m = [...before.matchAll(/(?<![a-h][1-8]-)\b(knight|bishop|rook|queen|king)s?\b/gi)].pop();
  if (!m) return undefined;
  // "for the bishops; a4" – a comma, semicolon or bracket starts a new idea.
  if (/[;,:()]/.test(before.slice(m.index! + m[0].length))) return undefined;
  // Another square in between means the word belongs to that one ("the bishop to e3 and d4").
  if (/[a-h][1-8]/.test(before.slice(m.index! + m[0].length))) return undefined;
  return WORD_PIECE[m[1].toLowerCase()];
}

export function planMarks(fen: string, side: Side, plan: string): PlanMark[] {
  const out: PlanMark[] = [];
  const add = (m: PlanMark) => {
    if (!out.some((o) => o.orig === m.orig && o.dest === m.dest)) out.push(m);
  };
  const addPath = (path: string[], opp?: boolean) => {
    for (let i = 0; i + 1 < path.length; i++) add({ orig: path[i], dest: path[i + 1], opp });
  };
  const text = plan.replace(/[‘’]/g, "'");
  // "Avoid Bg5 and Bxh5 tricks", "Don't play Bf4": these moves are warnings, not plans.
  if (/\b(avoid|don't|never)\b/i.test(text)) return [];
  const hasDots = /\.\.\.\s?[KQRBNa-hO]/.test(text);

  // "the c1-bishop" / "the e4-knight" name a piece by its square.
  const named: { sq: string; type: Piece; at: number }[] = [];
  for (const m of text.matchAll(/\b([a-h][1-8])-(knight|bishop|rook|queen|king|pawn)\b/gi)) {
    const p = pieceAt(fen, m[1]);
    const type = WORD_PIECE[m[2].toLowerCase()];
    if (!p || p.type !== type) continue;
    if (p.color === side) named.push({ sq: m[1], type, at: m.index! });
    else add({ orig: m[1], opp: true }); // an enemy piece: a target
  }
  const mine = named[0];
  let cursor: string | undefined;
  let prevCursor: string | undefined;
  let lastEnd = 0;

  const re = /(\.\.\.\s?)?\b([KQRBN])?([a-h]|[1-8](?=[a-h]))?(x)?([a-h][1-8])\b((?:\s?[–-]\s?[a-h][1-8]\b)*)(-(?:knight|bishop|rook|queen|king|pawn))?/g;
  for (const m of text.matchAll(re)) {
    const [, dots, letter, file, , dest, route, namedSuffix] = m;
    const prevEnd = lastEnd;
    lastEnd = m.index! + m[0].length;
    if (namedSuffix) continue;
    // Whose move is it? In Black's plans "..." marks Black's moves; in White's plans it marks Black's.
    const isMove = !!letter || !!dots || !!route || !!file;
    let who: Side = side;
    if (isMove) {
      if (side === 'b' && hasDots && !dots) who = 'w';
      if (side === 'w' && dots) who = 'b';
    }
    const opp = who !== side;
    const hops = route ? route.match(/[a-h][1-8]/g) ?? [] : [];
    const here = pieceAt(fen, dest);

    if (!letter && !file && !dots && !route) {
      // A bare square: an enemy piece there is a target; otherwise a piece (or pawn) heading there.
      if (here && here.color !== side) {
        add({ orig: dest, opp: true });
        continue;
      }
      const w = wordBefore(text, m.index!);
      // "Contest d5", "the d4 square", "pressure on e4": a square to fight for, not a move.
      const lead = text.slice(Math.max(0, m.index! - 22), m.index!);
      if (
        !w &&
        (/^\s*square/.test(text.slice(lastEnd)) ||
          /\b(contest|control|fight for|pressure on|pressure against|aim(s|ing)? at|eyes?|target|occupy|outpost on|blockade|against|toward|towards|hold|use|weak)\s+(the\s+)?$/i.test(lead))
      ) {
        add({ orig: dest });
        continue;
      }
      // "a knight on e5" describes a square, it isn't a move.
      if (/\bon $/.test(text.slice(Math.max(0, m.index! - 3), m.index!))) {
        add({ orig: dest });
        continue;
      }
      let path: string[] | null = null;
      if (mine && mine.at < m.index! && (!w || w === mine.type)) {
        // The named piece's route: each square continues from the last one ("the b1-knight via d2 and f1 to g3").
        const between = text.slice(prevEnd, m.index!);
        const order = /\bor\b/.test(between) ? [prevCursor, cursor, mine.sq] : [cursor, prevCursor, mine.sq];
        for (const from of order) {
          if (from && moves(mine.type, side, from, dest)) {
            path = [from, dest];
            break;
          }
        }
        if (!path) path = reach(fen, side, mine.type, dest, mine.sq);
        if (path) {
          prevCursor = path[path.length - 2];
          cursor = dest;
        }
      }
      if (!path && w) path = reach(fen, side, w, dest);
      if (!path && !w) path = reach(fen, side, 'p', dest);
      if (path) addPath(path);
      else add({ orig: dest });
      continue;
    }

    const type: Piece = letter ? LETTER[letter] : 'p';
    // A route may already be under way: start from the last square of it where the piece stands.
    const squares = [dest, ...hops];
    let at = -1;
    squares.forEach((sq, i) => {
      const p = pieceAt(fen, sq);
      if (p && p.color === who && p.type === type) at = i;
    });
    if (at === squares.length - 1) {
      add({ orig: squares[at], opp }); // already there
      continue;
    }
    if (at >= 0) {
      addPath(squares.slice(at), opp);
      continue;
    }
    let path = reach(fen, who, type, dest, undefined, file, type !== 'p' || !!hops.length);
    // Not possible yet (something is in the way): show the route the piece is heading for anyway.
    if (!path) {
      const from = ownSquares(fen, who, type).find((sq) => (!file || sq.includes(file)) && moves(type, who, sq, dest) && (type !== 'p' || Math.abs(+sq[1] - +dest[1]) <= 2));
      if (from) path = [from, dest];
    }
    if (path) addPath([...path, ...hops], opp);
    else add({ orig: dest, opp });
  }

  // Castling.
  const castle = text.match(/(\.\.\.\s?)?\bO-O(-O)?\b/);
  if (castle) {
    const who: Side = side === 'b' && hasDots && !castle[1] ? 'w' : side === 'w' && castle[1] ? 'b' : side;
    const r = who === 'w' ? '1' : '8';
    const k = pieceAt(fen, 'e' + r);
    if (k && k.type === 'k' && k.color === who) add({ orig: 'e' + r, dest: (castle[2] ? 'c' : 'g') + r, opp: who !== side });
  }
  return out.slice(0, 6);
}
