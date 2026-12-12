import { Chess } from 'chess.js';
import { positionKey, START_FEN, type Side } from './chess';
import { fetchMasters, type ExplorerResult } from './explorer';

/**
 * Real games from Lichess and Chess.com public APIs (no login needed).
 * Everything shown from these is counted from the games themselves.
 */

export type Site = 'lichess' | 'chesscom';

export interface Game {
  site: Site;
  id: string;
  url: string;
  color: Side; // the player's colour
  score: number; // 1 win, 0.5 draw, 0 loss (for the player)
  sans: string[]; // first plies of the game
  opening: string; // as named by the site
  speed: string;
  at: number;
  opponent: string;
  opponentRating?: number;
  /** The player's own rating in this game. */
  rating?: number;
  title?: string;
  /** How the game ended. */
  end?: GameEnd;
  /** Length of the whole game in plies. */
  plies?: number;
  /** Every move of the game, space-separated, to replay it on the analysis board. */
  moves?: string;
}

export type GameEnd = 'mate' | 'resign' | 'time' | 'abandon' | 'draw' | 'other';

const MAX_PLIES = 30;

const ua = { headers: { Accept: 'application/x-ndjson' } };

function cleanSans(sans: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const s of sans.slice(0, MAX_PLIES)) {
    try {
      out.push(c.move(s).san);
    } catch {
      break;
    }
  }
  return out;
}

export async function fetchLichessGames(user: string, max: number, onProgress?: (n: number) => void, signal?: AbortSignal): Promise<Game[]> {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&moves=true&opening=true&perfType=bullet,blitz,rapid,classical,correspondence`;
  let res: Response;
  try {
    res = await fetch(url, { ...ua, signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Couldn’t reach Lichess. Check your connection.');
  }
  if (res.status === 404) throw new Error(`Lichess has no user called “${user}”.`);
  if (res.status === 429) throw new Error('Lichess is rate-limiting requests. Wait a minute and try again.');
  if (!res.ok || !res.body) throw new Error(`Lichess returned an error (${res.status}).`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const games: Game[] = [];
  const lower = user.toLowerCase();
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const g = JSON.parse(line);
        if (g.variant !== 'standard' || g.initialFen) continue;
        const wName = g.players?.white?.user?.name ?? '';
        const color: Side = wName.toLowerCase() === lower ? 'w' : 'b';
        const opp = color === 'w' ? g.players?.black : g.players?.white;
        const score = !g.winner ? 0.5 : (g.winner === 'white') === (color === 'w') ? 1 : 0;
        const all = String(g.moves ?? '').split(' ').filter(Boolean);
        const sans = cleanSans(all);
        if (sans.length < 2) continue;
        const me = color === 'w' ? g.players?.white : g.players?.black;
        const st = String(g.status ?? '');
        const end: GameEnd =
          st === 'mate' ? 'mate' : st === 'resign' ? 'resign' : st === 'outoftime' ? 'time' : st === 'timeout' ? 'abandon' : st === 'draw' || st === 'stalemate' ? 'draw' : 'other';
        games.push({
          site: 'lichess',
          id: g.id,
          url: `https://lichess.org/${g.id}${color === 'b' ? '/black' : ''}`,
          color,
          score,
          sans,
          opening: g.opening?.name ?? 'Unknown opening',
          speed: g.speed,
          at: g.createdAt,
          opponent: opp?.user?.name ?? 'Anonymous',
          opponentRating: opp?.rating,
          rating: me?.rating,
          title: me?.user?.title,
          end,
          plies: all.length,
          moves: all.join(' '),
        });
        onProgress?.(games.length);
      } catch {
        /* skip a bad line */
      }
    }
    if (done) break;
  }
  return games;
}

function pgnMoves(pgn: string, max = MAX_PLIES + 2): string[] {
  const body = pgn
    .replace(/\[[^\]]*\]\s*/g, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ');
  return body
    .split(/\s+/)
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))
    .slice(0, max);
}

function chesscomOpening(g: { eco?: string; pgn?: string }): string {
  const url = g.eco ?? g.pgn?.match(/\[ECOUrl "([^"]+)"\]/)?.[1] ?? '';
  const slug = url.split('/openings/')[1];
  if (!slug) return 'Unknown opening';
  // "Italian-Game-Two-Knights-Defense-Modern-Bishops-Opening-4.d3" → stop at move numbers
  const words = slug.split('-');
  const cut = words.findIndex((w) => /^\d+\.{1,3}/.test(w) || /^\d+$/.test(w));
  return decodeURIComponent((cut > 0 ? words.slice(0, cut) : words).join(' ')).replace(/\.\.\.$/, '');
}

export async function fetchChesscomGames(user: string, max: number, onProgress?: (n: number) => void, signal?: AbortSignal): Promise<Game[]> {
  const u = user.toLowerCase();
  let res: Response;
  try {
    res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Couldn’t reach Chess.com. Check your connection.');
  }
  if (res.status === 404) throw new Error(`Chess.com has no user called “${user}”.`);
  if (res.status === 429) throw new Error('Chess.com is rate-limiting requests. Wait a minute and try again.');
  if (!res.ok) throw new Error(`Chess.com returned an error (${res.status}).`);
  const archives: string[] = ((await res.json()).archives ?? []).slice().reverse();
  const games: Game[] = [];
  for (const a of archives.slice(0, 12)) {
    if (games.length >= max) break;
    let r: Response;
    try {
      r = await fetch(a, { signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      break;
    }
    // One month can fail on Chess.com's side (it happens to the current month now and then): skip it.
    if (r.status === 429) break; // asked to slow down: stop with what we have
    if (!r.ok) continue;
    const month = ((await r.json()).games ?? []).slice().reverse();
    for (const g of month) {
      if (games.length >= max) break;
      if (g.rules !== 'chess' || !g.pgn || /\[SetUp "1"\]/.test(g.pgn)) continue;
      const color: Side = String(g.white?.username ?? '').toLowerCase() === u ? 'w' : 'b';
      const me = color === 'w' ? g.white : g.black;
      const opp = color === 'w' ? g.black : g.white;
      const draws = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
      const score = me?.result === 'win' ? 1 : draws.includes(me?.result) ? 0.5 : 0;
      const full = pgnMoves(g.pgn, 1000);
      const sans = cleanSans(full);
      if (sans.length < 2) continue;
      const how = score === 1 ? opp?.result : me?.result;
      const end: GameEnd =
        score === 0.5 ? 'draw' : how === 'checkmated' ? 'mate' : how === 'resigned' ? 'resign' : how === 'timeout' ? 'time' : how === 'abandoned' ? 'abandon' : 'other';
      const lastNo = [...String(g.pgn).matchAll(/(\d+)\.\s/g)].pop();
      games.push({
        site: 'chesscom',
        id: g.uuid ?? g.url,
        url: g.url,
        color,
        score,
        sans,
        opening: chesscomOpening(g),
        speed: g.time_class,
        at: (g.end_time ?? 0) * 1000,
        opponent: opp?.username ?? '?',
        opponentRating: opp?.rating,
        rating: me?.rating,
        end,
        plies: full.length || (lastNo ? Number(lastNo[1]) * 2 : undefined),
        moves: full.join(' '),
      });
    }
    onProgress?.(games.length);
  }
  return games;
}

/* ---------------- caching (per session + localStorage, 6 h) ---------------- */

const CACHE_KEY = 'ot.games.v3';
const TTL = 6 * 3600 * 1000;
type CacheEntry = { t: number; games: Game[] };

function readCache(): Record<string, CacheEntry> {
  try {
    // Older formats: v1 had no endings, v2 no full move lists.
    localStorage.removeItem('ot.games.v1');
    localStorage.removeItem('ot.games.v2');
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}
export function cachedGames(site: Site, user: string, max: number): Game[] | null {
  const e = readCache()[`${site}:${user.toLowerCase()}:${max}`];
  return e && Date.now() - e.t < TTL ? e.games : null;
}
function storeGames(site: Site, user: string, max: number, games: Game[]) {
  try {
    const all = readCache();
    all[`${site}:${user.toLowerCase()}:${max}`] = { t: Date.now(), games };
    const keys = Object.keys(all).sort((a, b) => all[a].t - all[b].t);
    while (keys.length > 6) delete all[keys.shift()!];
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* too big to cache – fine */
  }
}

export async function loadGames(site: Site, user: string, max: number, onProgress?: (n: number) => void, signal?: AbortSignal, fresh = false) {
  const hit = !fresh && cachedGames(site, user, max);
  if (hit) return hit;
  const games = site === 'lichess' ? await fetchLichessGames(user, max, onProgress, signal) : await fetchChesscomGames(user, max, onProgress, signal);
  if (games.length) storeGames(site, user, max, games);
  return games;
}

/* ---------------- analysis ---------------- */

export interface OpeningStat {
  name: string; // family name, e.g. "Sicilian Defense"
  color: Side;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  score: number; // 0..1
  sample: Game[];
  line: string[]; // most common first moves for this opening
}

export function familyName(name: string): string {
  const base = name.split(/[:,]/)[0].replace(/\s+#\d+$/, '').trim();
  if (name.includes(':')) return base;
  // Chess.com names run on ("English Opening Four Knights Nimzowitsch Variation"): stop after the family word.
  const words = base.split(' ');
  const i = words.findIndex((w, k) => k > 0 && /^(Opening|Defen[cs]e|Game|Gambit|Attack|System)$/.test(w));
  if (i < 0 || i === words.length - 1) return base;
  return words.slice(0, i + 1 + (/^(Accepted|Declined|Refused)$/.test(words[i + 1]) ? 1 : 0)).join(' ');
}

export function openingStats(games: Game[], by: 'family' | 'full' = 'family'): OpeningStat[] {
  const map = new Map<string, OpeningStat & { lines: Map<string, number> }>();
  for (const g of games) {
    const name = by === 'family' ? familyName(g.opening) : g.opening;
    const key = `${g.color}|${name}`;
    let s = map.get(key);
    if (!s) {
      s = { name, color: g.color, games: 0, wins: 0, draws: 0, losses: 0, score: 0, sample: [], line: [], lines: new Map() };
      map.set(key, s);
    }
    s.games++;
    if (g.score === 1) s.wins++;
    else if (g.score === 0) s.losses++;
    else s.draws++;
    if (s.sample.length < 5) s.sample.push(g);
    const l = g.sans.slice(0, 8).join(' ');
    s.lines.set(l, (s.lines.get(l) ?? 0) + 1);
  }
  return [...map.values()]
    .map(({ lines, ...s }) => ({
      ...s,
      score: (s.wins + s.draws / 2) / s.games,
      line: ([...lines.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '').split(' ').filter(Boolean),
    }))
    .sort((a, b) => b.games - a.games);
}

export interface MoveChoice {
  san: string;
  n: number;
  score: number;
}
export interface PositionStat {
  key: string;
  fen: string;
  path: string[]; // most common move sequence reaching it
  color: Side; // the player's colour (and side to move)
  total: number;
  choices: MoveChoice[];
}

/** Positions where the player was to move, within the first `maxPly` plies. */
export function playerPositions(games: Game[], maxPly = 20): PositionStat[] {
  const map = new Map<string, { fen: string; paths: Map<string, number>; color: Side; total: number; moves: Map<string, { n: number; pts: number }> }>();
  for (const g of games) {
    const c = new Chess();
    for (let i = 0; i < Math.min(g.sans.length, maxPly); i++) {
      const toMove: Side = i % 2 === 0 ? 'w' : 'b';
      const fen = c.fen();
      if (toMove === g.color) {
        const key = `${g.color}|${positionKey(fen)}`;
        let p = map.get(key);
        if (!p) {
          p = { fen, paths: new Map(), color: g.color, total: 0, moves: new Map() };
          map.set(key, p);
        }
        p.total++;
        const path = g.sans.slice(0, i).join(' ');
        p.paths.set(path, (p.paths.get(path) ?? 0) + 1);
        const m = p.moves.get(g.sans[i]) ?? { n: 0, pts: 0 };
        m.n++;
        m.pts += g.score;
        p.moves.set(g.sans[i], m);
      }
      try {
        c.move(g.sans[i]);
      } catch {
        break;
      }
    }
  }
  return [...map.entries()].map(([key, p]) => ({
    key,
    fen: p.fen,
    color: p.color,
    total: p.total,
    path: ([...p.paths.entries()].sort((a, b) => b[1] - a[1])[0][0] || '').split(' ').filter(Boolean),
    choices: [...p.moves.entries()].map(([san, m]) => ({ san, n: m.n, score: m.pts / m.n })).sort((a, b) => b.n - a.n),
  }));
}

export interface Leak {
  pos: PositionStat;
  played: MoveChoice; // the player's usual move
  masterTop: { san: string; total: number; share: number; score: number };
  playedShare: number; // how often masters play the player's move (0..1)
  masters: ExplorerResult;
}

const masterScore = (m: { white: number; draws: number; black: number; total: number }, side: Side) =>
  m.total ? ((side === 'w' ? m.white : m.black) + m.draws / 2) / m.total : 0;

/**
 * Compare the player's most frequent decisions with master practice.
 * Flags moves masters rarely or never choose in that position.
 */
export async function findLeaks(positions: PositionStat[], opts: { minTimes?: number; maxChecks?: number; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {}): Promise<Leak[]> {
  const minTimes = opts.minTimes ?? 3;
  const todo = positions
    .filter((p) => p.total >= minTimes && p.fen !== START_FEN)
    .sort((a, b) => b.total - a.total)
    .slice(0, opts.maxChecks ?? 24);
  const leaks: Leak[] = [];
  for (let i = 0; i < todo.length; i++) {
    if (opts.signal?.aborted) break;
    const p = todo[i];
    opts.onProgress?.(i, todo.length);
    let r: ExplorerResult;
    try {
      r = await fetchMasters(p.fen);
    } catch {
      continue;
    }
    if (r.total < 100 || !r.moves.length) continue;
    const played = p.choices[0];
    const top = [...r.moves].sort((a, b) => b.total - a.total)[0];
    const mine = r.moves.find((m) => m.san === played.san);
    const share = mine ? mine.total / r.total : 0;
    if (share < 0.04 && top.san !== played.san) {
      leaks.push({
        pos: p,
        played,
        playedShare: share,
        masterTop: { san: top.san, total: top.total, share: top.total / r.total, score: masterScore(top, p.color) },
        masters: r,
      });
    }
  }
  opts.onProgress?.(todo.length, todo.length);
  return leaks.sort((a, b) => b.played.n * (1 - b.played.score) - a.played.n * (1 - a.played.score));
}

/** A repertoire-style tree from games: the player's moves (and replies) played at least `minCount` times. */
export interface GameTreeNode {
  san: string;
  n: number;
  pts: number;
  comment?: string;
  children: GameTreeNode[];
}
export function gamesTree(games: Game[], color: Side, maxPly = 16, minCount = 2, who = 'This player'): GameTreeNode {
  const root: GameTreeNode = { san: '', n: 0, pts: 0, children: [] };
  for (const g of games) {
    if (g.color !== color) continue;
    let node = root;
    root.n++;
    for (let i = 0; i < Math.min(maxPly, g.sans.length); i++) {
      let c = node.children.find((x) => x.san === g.sans[i]);
      if (!c) {
        c = { san: g.sans[i], n: 0, pts: 0, children: [] };
        node.children.push(c);
      }
      c.n++;
      c.pts += g.score;
      node = c;
    }
  }
  // Prune rare branches. On the player's own turn keep only their main choice
  // (a repertoire has one answer per position); keep all common replies.
  const prune = (n: GameTreeNode, ply: number): GameTreeNode => {
    let kids = n.children.filter((c) => c.n >= minCount).sort((a, b) => b.n - a.n);
    const mine = (ply % 2 === 0) === (color === 'w');
    if (mine) kids = kids.slice(0, 1);
    else kids = kids.slice(0, 4);
    return {
      ...n,
      children: kids.map((c) => prune(c, ply + 1)),
    };
  };
  const pruned = prune(root, 0);
  // Fix comments: they belong to the player's moves, which sit at odd/even plies.
  const fix = (n: GameTreeNode, ply: number) => {
    n.children.forEach((c) => {
      const mineMove = (ply % 2 === 0) === (color === 'w');
      c.comment = mineMove ? `${who} played this in ${c.n} game${c.n > 1 ? 's' : ''} (scored ${Math.round((c.pts / c.n) * 100)}%).` : undefined;
      fix(c, ply + 1);
    });
  };
  fix(pruned, 0);
  return pruned;
}

export function countTree(n: GameTreeNode): number {
  return n.children.reduce((a, c) => a + 1 + countTree(c), 0);
}
