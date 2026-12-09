import { Chess, type Square } from 'chess.js';

export type Side = 'w' | 'b';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Split "1.e4 e5 2.Nf3" or "e4 e5 Nf3" into SAN tokens. */
export function parseMoves(text: string): string[] {
  return text
    .replace(/\d+\.(\.\.)?/g, ' ')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Play SAN moves from the start position. Throws on an illegal move. */
export function playLine(sans: string[]): Chess {
  const c = new Chess();
  for (const s of sans) c.move(s);
  return c;
}

export function fenAfter(sans: string[]): string {
  try {
    return playLine(sans).fen();
  } catch {
    return START_FEN;
  }
}

export function isLegalLine(sans: string[]): boolean {
  try {
    playLine(sans);
    return true;
  } catch {
    return false;
  }
}

/** Info about the last move of a line (for last-move highlighting). */
export function lastMoveSquares(sans: string[]): [Square, Square] | undefined {
  if (!sans.length) return undefined;
  try {
    const c = playLine(sans.slice(0, -1));
    const m = c.move(sans[sans.length - 1]);
    return [m.from, m.to];
  } catch {
    return undefined;
  }
}

/** Try a board move (from/to) on a FEN. Returns the SAN or null if illegal. Auto-queens. */
export function tryMove(fen: string, from: string, to: string): { san: string; fen: string } | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from, to, promotion: 'q' });
    return { san: m.san, fen: c.fen() };
  } catch {
    return null;
  }
}

/** SAN -> from/to on a FEN */
export function sanSquares(fen: string, san: string): [Square, Square] | null {
  try {
    const c = new Chess(fen);
    const m = c.move(san);
    return [m.from, m.to];
  } catch {
    return null;
  }
}

/** Legal destinations map for chessground. */
export function legalDests(fen: string): Map<Square, Square[]> {
  const c = new Chess(fen);
  const dests = new Map<Square, Square[]>();
  for (const m of c.moves({ verbose: true })) {
    const arr = dests.get(m.from) ?? [];
    arr.push(m.to);
    dests.set(m.from, arr);
  }
  return dests;
}

export function turnOf(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

export function inCheck(fen: string): boolean {
  try {
    return new Chess(fen).inCheck();
  } catch {
    return false;
  }
}

/** Side that plays the move at ply index i (0 = White's first move). */
export function sideAtPly(i: number): Side {
  return i % 2 === 0 ? 'w' : 'b';
}

/** Move-number prefix for ply i, e.g. "1." for White, "1…" for Black. */
export function moveNumber(i: number, forceBlack = false): string {
  const n = Math.floor(i / 2) + 1;
  if (i % 2 === 0) return `${n}.`;
  return forceBlack ? `${n}…` : '';
}

export function formatLine(sans: string[], from = 0): string {
  return sans
    .map((s, idx) => {
      const i = idx + from;
      const prefix = i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : idx === 0 ? `${Math.floor(i / 2) + 1}…` : '';
      return prefix + s;
    })
    .join(' ');
}

/** Normalize the position part of a FEN for comparisons (ignore clocks). */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function sideName(s: Side): string {
  return s === 'w' ? 'White' : 'Black';
}

export function lichessAnalysisUrl(fen: string): string {
  return `https://lichess.org/analysis/${fen.replace(/ /g, '_')}`;
}

/** The single legal move that turns `before` into `after` (same board), if there is one. */
export function moveBetween(before: string, after: string): { san: string; captured: boolean; castle: boolean; promotion: boolean; check: boolean } | null {
  const target = after.split(' ')[0];
  if (before.split(' ')[0] === target) return null;
  try {
    const c = new Chess(before);
    for (const m of c.moves({ verbose: true })) {
      c.move(m);
      const hit = c.fen().split(' ')[0] === target;
      const check = hit && c.inCheck();
      c.undo();
      if (hit)
        return {
          san: m.san,
          captured: !!m.captured,
          castle: m.isKingsideCastle() || m.isQueensideCastle(),
          promotion: !!m.promotion,
          check,
        };
    }
  } catch {
    /* not a position chess.js accepts */
  }
  return null;
}
