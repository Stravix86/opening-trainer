import { Chess } from 'chess.js';
import { evalFen, winChance } from './batchEngine';
import type { Game } from './games';
import type { MistakeCard } from './store';

/** Board + side to move: the same position reached by different move orders. */
export const posKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** A move that throws away this much of your winning chance is a mistake (Lichess uses the same scale). */
const MISTAKE = 0.2;
/** Another move this close to the best one also counts as a right answer. */
export const GOOD_ENOUGH = 0.06;
const FIRST_PLY = 4; // skip the first two moves – that's opening choice, not a mistake
const DEPTH = 12;

export interface ScanOpts {
  games: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

function sanOf(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}

function sansOf(fen: string, uci: string[]): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci) {
    try {
      out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return out;
}

/**
 * Check your moves in your most recent games (as far as the games were downloaded, about the
 * first 15 moves) with Stockfish on your device. Positions shared by several games are checked
 * once, so openings you repeat cost almost nothing.
 */
export async function findMistakes(all: Game[], opts: ScanOpts): Promise<MistakeCard[]> {
  const games = [...all].sort((a, b) => b.at - a.at).slice(0, opts.games);
  // Every position before one of your moves, and the position after it.
  type Spot = { g: Game; ply: number; before: string; after: string; played: string; line: string[] };
  const spots: Spot[] = [];
  for (const g of games) {
    const c = new Chess();
    for (let i = 0; i < g.sans.length; i++) {
      const before = c.fen();
      const mine = (i % 2 === 0 ? 'w' : 'b') === g.color;
      c.move(g.sans[i]);
      if (mine && i >= FIRST_PLY) spots.push({ g, ply: i, before, after: c.fen(), played: g.sans[i], line: g.sans.slice(0, i) });
    }
  }
  const fens = [...new Set(spots.flatMap((s) => [s.before, s.after]).map(posKey))];
  const full = new Map<string, string>();
  for (const s of spots) {
    full.set(posKey(s.before), s.before);
    full.set(posKey(s.after), s.after);
  }
  const evals = new Map<string, Awaited<ReturnType<typeof evalFen>>>();
  let done = 0;
  for (const k of fens) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    opts.onProgress?.(done, fens.length);
    evals.set(k, await evalFen(full.get(k)!, DEPTH));
    done++;
  }
  opts.onProgress?.(done, fens.length);

  const byPos = new Map<string, MistakeCard>();
  for (const s of spots) {
    const pre = evals.get(posKey(s.before));
    const post = evals.get(posKey(s.after));
    if (!pre?.moves.length || !post) continue;
    const best = pre.moves[0];
    // After your move it's the opponent's turn, so their score is your loss.
    const loss = winChance(best.cp) - winChance(-post.cp);
    if (loss < MISTAKE) continue;
    // Already lost or still totally winning: a "mistake" here teaches little.
    if (winChance(best.cp) < 0.15 || winChance(-post.cp) > 0.85) continue;
    const answers = pre.moves.filter((m, i) => i === 0 || winChance(best.cp) - winChance(m.cp) <= GOOD_ENOUGH).map((m) => sanOf(s.before, m.uci));
    const bestSans = answers.filter((a): a is string => !!a && a !== s.played);
    if (!bestSans.length) continue;
    const id = posKey(s.before);
    const old = byPos.get(id);
    if (old) {
      old.times++;
      if (s.g.at > old.at) Object.assign(old, { at: s.g.at, gameUrl: s.g.url, opponent: s.g.opponent });
      continue;
    }
    byPos.set(id, {
      id,
      fen: s.before,
      line: s.line,
      color: s.g.color,
      played: s.played,
      best: bestSans,
      pv: sansOf(s.before, best.pv),
      loss,
      gameUrl: s.g.url,
      opponent: s.g.opponent,
      at: s.g.at,
      times: 1,
      box: 0,
      due: 0,
      tries: 0,
      fixed: 0,
    });
  }
  return [...byPos.values()].sort((a, b) => b.times - a.times || b.loss - a.loss);
}
