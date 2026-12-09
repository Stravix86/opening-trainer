/**
 * Lichess endgame tablebase (Syzygy for ≤7 pieces, DTM where available):
 * exact results for every position with up to 7 pieces.
 * https://tablebase.lichess.ovh – only the position (FEN) is sent.
 */
export type TbCategory = 'win' | 'loss' | 'draw' | 'cursed-win' | 'blessed-loss' | 'maybe-win' | 'maybe-loss' | 'unknown';

export interface TbMove {
  uci: string;
  san: string;
  /** Result for the side to move AFTER this move (i.e. the opponent). */
  category: TbCategory;
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
}
export interface TbResult {
  /** Result for the side to move. */
  category: TbCategory;
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  moves: TbMove[];
}

export const pieceCount = (fen: string) => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
export const tbCovers = (fen: string) => pieceCount(fen) <= 7;

const mem = new Map<string, TbResult>();
let chain: Promise<unknown> = Promise.resolve();

/** Queries are serialised (the service asks for one request at a time). */
export function probe(fen: string): Promise<TbResult> {
  const key = fen.split(' ').slice(0, 4).join(' ');
  const hit = mem.get(key);
  if (hit) return Promise.resolve(hit);
  const p = (chain = chain.then(
    () => doProbe(fen, key),
    () => doProbe(fen, key),
  )) as Promise<TbResult>;
  return p;
}

async function doProbe(fen: string, key: string): Promise<TbResult> {
  const again = mem.get(key);
  if (again) return again;
  for (let i = 0; i < 3; i++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`, { signal: ctrl.signal });
      if (r.status === 429) {
        await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
        continue;
      }
      if (!r.ok) throw new Error(`Tablebase error ${r.status}`);
      const j = (await r.json()) as TbResult;
      mem.set(key, j);
      return j;
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error('The tablebase is busy – try again in a moment.');
}

/** Normalise "cursed"/"blessed" results (win/loss that the 50-move rule turns into a draw). */
export function outcome(c: TbCategory): 'win' | 'draw' | 'loss' | 'unknown' {
  if (c === 'win' || c === 'maybe-win') return 'win';
  if (c === 'loss' || c === 'maybe-loss') return 'loss';
  if (c === 'draw' || c === 'cursed-win' || c === 'blessed-loss') return 'draw';
  return 'unknown';
}

/** The result for the player who just made `move` (flips the tablebase's point of view). */
export function moverOutcome(m: TbMove): 'win' | 'draw' | 'loss' | 'unknown' {
  const o = outcome(m.category);
  return o === 'win' ? 'loss' : o === 'loss' ? 'win' : o;
}

/**
 * The tablebase's best move for the side to move. Winning: quickest mate (DTM)
 * or quickest conversion; losing: the longest resistance; drawing: any drawing
 * move (the list is already sorted best-first by the service).
 */
export function bestMove(r: TbResult): TbMove | undefined {
  return r.moves[0];
}

export const RESULT_TEXT = { win: 'wins', draw: 'draws', loss: 'loses', unknown: '?' } as const;
