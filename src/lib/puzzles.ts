import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { getState, uid, updatePuzzles, type PuzzleState, type WoodpeckerSet } from './store';

/**
 * Puzzles come from the Lichess puzzle database (CC0, database.lichess.org): a curated sample of
 * well-rated, popular puzzles from 800 to about 3000, plus a pool of long calculation puzzles.
 * Format (as Lichess): `fen` is the position *before* the opponent's move; moves[0] is that move,
 * then the solver and the opponent alternate. Any checkmating move is accepted as correct.
 */
export interface Puzzle {
  id: string;
  fen: string;
  moves: string[]; // UCI
  rating: number;
  themes: string[];
}

let loading: Promise<Puzzle[]> | null = null;
let loaded: Puzzle[] | null = null;
export function loadPuzzles(): Promise<Puzzle[]> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= fetch(`${import.meta.env.BASE_URL}puzzles.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ puzzles: [string, string, string, number, string][] }>;
    })
    .then((d) => {
      loaded = d.puzzles.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(' '), rating, themes: themes ? themes.split(' ') : [] }));
      return loaded;
    })
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export function usePuzzles(): { list: Puzzle[] | null; error: string } {
  const [list, setList] = useState<Puzzle[] | null>(loaded);
  const [error, setError] = useState('');
  useEffect(() => {
    if (loaded) return;
    let live = true;
    loadPuzzles()
      .then((l) => live && setList(l))
      .catch(() => live && setError('The puzzles could not be loaded. Check your connection and try again.'));
    return () => {
      live = false;
    };
  }, []);
  return { list, error };
}

/* ---------------- chess helpers ---------------- */

export function applyUci(fen: string, uci: string): { fen: string; san: string; from: string; to: string } | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    return { fen: c.fen(), san: m.san, from: m.from, to: m.to };
  } catch {
    return null;
  }
}

export function isMate(fen: string): boolean {
  try {
    return new Chess(fen).isCheckmate();
  } catch {
    return false;
  }
}

/** Positions after each ply: fens[i] is the position before moves[i]. */
export function puzzleLine(p: Puzzle): { fens: string[]; sans: string[]; squares: [string, string][] } {
  const fens = [p.fen];
  const sans: string[] = [];
  const squares: [string, string][] = [];
  for (const u of p.moves) {
    const r = applyUci(fens[fens.length - 1], u);
    if (!r) break;
    fens.push(r.fen);
    sans.push(r.san);
    squares.push([r.from, r.to]);
  }
  return { fens, sans, squares };
}

/** How many moves the solver has to find. */
export const solverMoves = (p: Puzzle) => Math.floor(p.moves.length / 2);

/* ---------------- themes ---------------- */

export const THEME_INFO: Record<string, { label: string; text: string }> = {
  fork: { label: 'Fork', text: 'One piece attacks two things at once.' },
  pin: { label: 'Pin', text: 'A piece can’t move without exposing something more valuable.' },
  skewer: { label: 'Skewer', text: 'Attack a valuable piece; win the one behind it.' },
  discoveredAttack: { label: 'Discovered attack', text: 'Move one piece to unmask an attack by another.' },
  doubleCheck: { label: 'Double check', text: 'Check with two pieces – the king must move.' },
  sacrifice: { label: 'Sacrifice', text: 'Give material to get something bigger.' },
  deflection: { label: 'Deflection', text: 'Lure a defender away from its job.' },
  attraction: { label: 'Attraction', text: 'Force a piece (often the king) onto a bad square.' },
  clearance: { label: 'Clearance', text: 'Clear a square or line for another piece.' },
  interference: { label: 'Interference', text: 'Block the line between a piece and what it defends.' },
  xRayAttack: { label: 'X-ray', text: 'Attack or defend through another piece.' },
  intermezzo: { label: 'In-between move', text: 'A surprise move before the expected recapture.' },
  trappedPiece: { label: 'Trapped piece', text: 'A piece with no safe squares – go win it.' },
  capturingDefender: { label: 'Remove the defender', text: 'Take the piece that holds everything together.' },
  hangingPiece: { label: 'Hanging piece', text: 'Something is simply left undefended.' },
  quietMove: { label: 'Quiet move', text: 'The winning move is not a check or capture.' },
  defensiveMove: { label: 'Defence', text: 'Find the only move that holds.' },
  zugzwang: { label: 'Zugzwang', text: 'Every move your opponent has makes things worse.' },
  exposedKing: { label: 'Exposed king', text: 'Punish a king with no shelter.' },
  kingsideAttack: { label: 'Kingside attack', text: 'Break through towards a castled king.' },
  attackingF2F7: { label: 'Attack on f2/f7', text: 'The weakest square at the start of the game.' },
  mateIn1: { label: 'Mate in 1', text: 'Checkmate in one move.' },
  mateIn2: { label: 'Mate in 2', text: 'Checkmate in two moves.' },
  mateIn3: { label: 'Mate in 3', text: 'Checkmate in three moves.' },
  mateIn4: { label: 'Mate in 4', text: 'Checkmate in four moves.' },
  mateIn5: { label: 'Mate in 5+', text: 'Long forced mates – real calculation.' },
  backRankMate: { label: 'Back-rank mate', text: 'The king is stuck behind its own pawns.' },
  smotheredMate: { label: 'Smothered mate', text: 'A knight mates a king boxed in by its own pieces.' },
  advancedPawn: { label: 'Advanced pawn', text: 'A pawn close to promoting decides the game.' },
  promotion: { label: 'Promotion', text: 'Make a new queen.' },
  endgame: { label: 'Endgame', text: 'Few pieces left – precision matters.' },
  rookEndgame: { label: 'Rook endgame', text: 'The most common endgame there is.' },
  pawnEndgame: { label: 'Pawn endgame', text: 'Kings and pawns – count every tempo.' },
  opening: { label: 'Opening', text: 'Tactics in the first moves of the game.' },
  middlegame: { label: 'Middlegame', text: 'Tactics with all the pieces still on.' },
  master: { label: 'From master games', text: 'Positions from games between titled players.' },
  long: { label: 'Long (3 moves)', text: 'Three moves to find.' },
  veryLong: { label: 'Very long (4+ moves)', text: 'Four or more moves – deep calculation.' },
};

export const THEME_GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Tactics', ids: ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'sacrifice', 'deflection', 'attraction', 'clearance', 'interference', 'xRayAttack', 'intermezzo', 'trappedPiece', 'capturingDefender', 'hangingPiece'] },
  { title: 'Hardest ideas', ids: ['quietMove', 'defensiveMove', 'zugzwang', 'veryLong', 'long'] },
  { title: 'Checkmates', ids: ['mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'backRankMate', 'smotheredMate', 'exposedKing', 'kingsideAttack', 'attackingF2F7'] },
  { title: 'Game phase', ids: ['opening', 'middlegame', 'endgame', 'rookEndgame', 'pawnEndgame', 'advancedPawn', 'promotion', 'master'] },
];
export const themeLabel = (t: string) => THEME_INFO[t]?.label ?? t.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/* ---------------- picking ---------------- */

export type Difficulty = 'easier' | 'normal' | 'harder' | 'hardest';
export const DIFFICULTY: Record<Difficulty, { label: string; offset: number; text: string }> = {
  easier: { label: 'Easier', offset: -250, text: 'Quick wins – builds pattern recognition.' },
  normal: { label: 'Normal', offset: 0, text: 'Right at your level.' },
  harder: { label: 'Harder', offset: 200, text: 'A real stretch – where most improvement happens.' },
  hardest: { label: 'Hardest', offset: 450, text: 'Chess Tempo-style grind. Take your time.' },
};

export interface PickOpts {
  target: number;
  theme?: string;
  minMoves?: number; // solver moves
  avoid?: Set<string>;
}

/** A random puzzle near `target`, preferring ones you haven't tried. */
export function pickPuzzle(list: Puzzle[], o: PickOpts): Puzzle | null {
  const pool = list.filter((p) => (!o.theme || p.themes.includes(o.theme)) && (!o.minMoves || solverMoves(p) >= o.minMoves) && !o.avoid?.has(p.id));
  if (!pool.length) return null;
  const hist = getState().puzzles.history;
  const fresh = pool.filter((p) => !hist[p.id]);
  const src = fresh.length ? fresh : pool;
  for (let w = 60; w < 4000; w *= 1.6) {
    const near = src.filter((p) => Math.abs(p.rating - o.target) <= w);
    if (near.length >= 4 || w > 1500) {
      const c = near.length ? near : src;
      return c[Math.floor(Math.random() * c.length)];
    }
  }
  return src[Math.floor(Math.random() * src.length)];
}

/* ---------------- recording ---------------- */

const DAY = 24 * 3600 * 1000;
const REVIEW_DAYS = [1, 3, 7, 16, 35];
const todayKey = () => new Date().toDateString();

export interface PuzzleResult {
  ok: boolean; // solved with no mistakes, hints or solution
  ms: number;
}

/** Rated puzzles change your rating (Elo; bigger steps while it settles). Returns the change. */
export function recordPuzzle(p: Puzzle, r: PuzzleResult, opts: { rated: boolean; review?: boolean }): number {
  let delta = 0;
  updatePuzzles((s) => {
    const now = Date.now();
    const day = s.day.key === todayKey() ? s.day : { key: todayKey(), solved: 0, tried: 0 };
    const prev = s.history[p.id];
    let { rating, games, ratingLog } = s;
    if (opts.rated && !prev) {
      const k = games < 20 ? 40 : games < 60 ? 28 : 20;
      const exp = 1 / (1 + 10 ** ((p.rating - rating) / 400));
      delta = Math.round(k * ((r.ok ? 1 : 0) - exp));
      rating = Math.max(400, rating + delta);
      games++;
      ratingLog = [...ratingLog, rating].slice(-60);
    }
    const review = { ...s.review };
    const inReview = review[p.id];
    if (!r.ok) review[p.id] = { box: 0, due: now + DAY };
    else if (inReview) {
      const box = inReview.box + 1;
      if (box >= REVIEW_DAYS.length) delete review[p.id];
      else review[p.id] = { box, due: now + REVIEW_DAYS[box] * DAY };
    }
    const streak = r.ok ? s.streak + 1 : 0;
    return {
      ...s,
      rating,
      games,
      ratingLog,
      review,
      streak,
      best: Math.max(s.best, streak),
      day: { key: day.key, solved: day.solved + (r.ok ? 1 : 0), tried: day.tried + 1 },
      history: { ...s.history, [p.id]: { ok: r.ok, n: (prev?.n ?? 0) + 1, at: now, ms: r.ms } },
    };
  });
  return delta;
}

export const dueReviews = (s: PuzzleState) => Object.entries(s.review).filter(([, v]) => v.due <= Date.now()).map(([id]) => id);

/* ---------------- Woodpecker ---------------- */

export function createWoodpecker(list: Puzzle[], size: number, lo: number, hi: number): WoodpeckerSet | null {
  const pool = list.filter((p) => p.rating >= lo && p.rating < hi);
  if (pool.length < size) return null;
  const shuffled = pool.map((p) => [Math.random(), p] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const ids = shuffled.slice(0, size).sort((a, b) => a.rating - b.rating).map((p) => p.id);
  const set: WoodpeckerSet = { id: uid(), name: `${size} puzzles · ${hi >= 9000 ? `${lo}+` : `${lo}–${hi}`}`, ids, createdAt: Date.now(), cycles: [] };
  updatePuzzles((s) => ({ ...s, sets: [...s.sets, set] }));
  return set;
}

export function startCycle(setId: string) {
  updatePuzzles((s) => ({
    ...s,
    sets: s.sets.map((w) => (w.id === setId ? { ...w, cycles: [...w.cycles, { startedAt: Date.now(), pos: 0, solved: 0, failed: 0, ms: 0 }] } : w)),
  }));
}

export function recordWoodpecker(setId: string, ok: boolean, ms: number) {
  updatePuzzles((s) => ({
    ...s,
    sets: s.sets.map((w) => {
      if (w.id !== setId || !w.cycles.length) return w;
      const cycles = [...w.cycles];
      const c = { ...cycles[cycles.length - 1] };
      c.pos++;
      if (ok) c.solved++;
      else c.failed++;
      c.ms += ms;
      if (c.pos >= w.ids.length) c.finishedAt = Date.now();
      cycles[cycles.length - 1] = c;
      return { ...w, cycles };
    }),
  }));
}

export function deleteWoodpecker(setId: string) {
  updatePuzzles((s) => ({ ...s, sets: s.sets.filter((w) => w.id !== setId) }));
}

export function formatMs(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}
