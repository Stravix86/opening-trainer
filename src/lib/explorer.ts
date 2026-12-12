import { useCallback, useRef, useEffect, useState, useSyncExternalStore } from 'react';
import { Chess } from 'chess.js';
import { positionKey } from './chess';
import { dropLichessToken, lichessToken, useLichessAuth } from './lichessAuth';

/**
 * Real game statistics from the Lichess Masters opening explorer
 * (https://explorer.lichess.ovh/masters) – over-the-board games between
 * strong players. Nothing here is ever invented: if the request fails we
 * report an error instead of showing numbers.
 */
export interface ExplorerMove {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  total: number;
  averageRating?: number;
}

export interface ExplorerResult {
  white: number;
  draws: number;
  black: number;
  total: number;
  moves: ExplorerMove[];
  opening?: { eco: string; name: string } | null;
}

export const MIN_RELIABLE_GAMES = 50;

/* ---------- which database ---------- */

export type Db = 'masters' | 'lichess';
export interface ExplorerSource {
  db: Db;
  ratings: number[]; // Lichess rating buckets
  speeds: string[];
}
export const MASTERS_SRC: ExplorerSource = { db: 'masters', ratings: [], speeds: [] };

export const RATING_BANDS: { id: string; label: string; ratings: number[] }[] = [
  { id: 'u1200', label: 'Under 1200', ratings: [400, 1000] },
  { id: '1200', label: '1200–1600', ratings: [1200, 1400] },
  { id: '1600', label: '1600–2000', ratings: [1600, 1800] },
  { id: '2000', label: '2000–2200', ratings: [2000] },
  { id: '2200', label: '2200+', ratings: [2200, 2500] },
  { id: 'all', label: 'All ratings', ratings: [400, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] },
];
export const SPEED_SETS: { id: string; label: string; speeds: string[] }[] = [
  { id: 'brc', label: 'Blitz, rapid & classical', speeds: ['blitz', 'rapid', 'classical'] },
  { id: 'bb', label: 'Bullet & blitz', speeds: ['bullet', 'blitz'] },
  { id: 'rc', label: 'Rapid & classical', speeds: ['rapid', 'classical'] },
  { id: 'all', label: 'All speeds', speeds: ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'] },
];
export interface DbSetting {
  db: Db;
  band: string;
  speed: string;
}
const DB_KEY = 'ot.explorerDb';
let dbSetting: DbSetting = (() => {
  try {
    return { db: 'lichess', band: '1600', speed: 'brc', ...JSON.parse(localStorage.getItem(DB_KEY) || '{}') } as DbSetting;
  } catch {
    return { db: 'lichess', band: '1600', speed: 'brc' } as DbSetting;
  }
})();
const dbListeners = new Set<() => void>();
export function setDbSetting(patch: Partial<DbSetting>) {
  dbSetting = { ...dbSetting, ...patch };
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(dbSetting));
  } catch {
    /* ignore */
  }
  dbListeners.forEach((l) => l());
}
function toSource(st: DbSetting, connected: boolean): ExplorerSource {
  if (st.db === 'masters' || !connected) return MASTERS_SRC;
  return {
    db: 'lichess',
    ratings: (RATING_BANDS.find((b) => b.id === st.band) ?? RATING_BANDS[2]).ratings,
    speeds: (SPEED_SETS.find((x) => x.id === st.speed) ?? SPEED_SETS[0]).speeds,
  };
}
/** The database the user picked. Lichess online needs a connected account; otherwise Masters is used. */
export function useExplorerSource() {
  const setting = useSyncExternalStore(
    (l) => {
      dbListeners.add(l);
      return () => dbListeners.delete(l);
    },
    () => dbSetting,
  );
  const { auth } = useLichessAuth();
  const src = toSource(setting, !!auth);
  const key = sourceKey(src);
  // keep object identity stable per key so it can be used in effect deps
  const stable = stableSources.get(key) ?? (stableSources.set(key, src), src);
  return { src: stable, setting, connected: !!auth };
}
const stableSources = new Map<string, ExplorerSource>();
export const sourceKey = (src: ExplorerSource) => (src.db === 'masters' ? 'masters' : `lichess:${src.ratings.join(',')}:${src.speeds.join(',')}`);
export function sourceLabel(src: ExplorerSource, short = false): string {
  if (src.db === 'masters') return short ? 'master games' : 'Masters games';
  const band = RATING_BANDS.find((b) => b.ratings.join() === src.ratings.join());
  return short ? `Lichess games (${band?.label ?? 'online'})` : `Lichess ${band?.label ?? ''} · ${SPEED_SETS.find((x) => x.speeds.join() === src.speeds.join())?.label.toLowerCase() ?? ''}`;
}

const memCache = new Map<string, ExplorerResult>();
const LS_KEY = 'ot.explorerCache.v1';
const LS_MAX = 400;

function loadLs(): Record<string, { t: number; r: ExplorerResult }> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveLs(key: string, r: ExplorerResult) {
  try {
    const all = loadLs();
    all[key] = { t: Date.now(), r };
    const keys = Object.keys(all);
    if (keys.length > LS_MAX) {
      keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - LS_MAX).forEach((k) => delete all[k]);
    }
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch {
    /* storage full or unavailable – cache in memory only */
  }
}

export class ExplorerError extends Error {
  kind: 'offline' | 'rate-limited' | 'server' | 'auth';
  constructor(kind: 'offline' | 'rate-limited' | 'server' | 'auth', msg: string) {
    super(msg);
    this.kind = kind;
  }
}

// One request at a time, so we never hammer the public API. What you're looking at goes first;
// look-ahead requests (the next likely positions) wait behind it, and anything you've already
// moved past is dropped before it's sent.
type Task = { key: string; prio: number; wanted: () => boolean; run: () => Promise<void>; drop: () => void };
const queue: Task[] = [];
let busy = false;
function pump() {
  if (busy) return;
  queue.sort((a, b) => b.prio - a.prio);
  let t: Task | undefined;
  while ((t = queue.shift())) {
    if (t.wanted()) break;
    t.drop();
  }
  if (!t) return;
  busy = true;
  t.run().finally(() => {
    busy = false;
    pump();
  });
}
const inflight = new Map<string, Promise<ExplorerResult>>();
const WEEK = 7 * 24 * 3600 * 1000;
class Skipped extends Error {}
// After Lichess says "too many requests", stop looking ahead for a while.
let quietUntil = 0;

function cacheKey(fen: string, src: ExplorerSource) {
  // Masters entries keep the old cache key so earlier caches still work.
  return src.db === 'masters' ? positionKey(fen) : `${sourceKey(src)}|${positionKey(fen)}`;
}

/** The saved result for a position, from memory or the browser's storage, without any request. */
export function peekExplorer(fen: string, src: ExplorerSource): ExplorerResult | undefined {
  const key = cacheKey(fen, src);
  const hit = memCache.get(key);
  if (hit) return hit;
  const ls = loadLs()[key];
  if (ls && Date.now() - ls.t < WEEK) {
    memCache.set(key, ls.r);
    return ls.r;
  }
  return undefined;
}

export function fetchMasters(fen: string): Promise<ExplorerResult> {
  return fetchExplorer(fen, MASTERS_SRC);
}

export function fetchExplorer(
  fen: string,
  src: ExplorerSource,
  opts: { prio?: number; wanted?: () => boolean } = {},
): Promise<ExplorerResult> {
  const key = cacheKey(fen, src);
  const hit = peekExplorer(fen, src);
  if (hit) return Promise.resolve(hit);
  const existing = inflight.get(key);
  if (existing) {
    // Someone now needs it sooner: move the queued request up.
    const q = queue.find((t) => t.key === key);
    if (q) {
      q.prio = Math.max(q.prio, opts.prio ?? 1);
      const before = q.wanted;
      const now = opts.wanted ?? (() => true);
      q.wanted = () => before() || now();
    }
    return existing;
  }
  const p = new Promise<ExplorerResult>((resolve, reject) => {
    queue.push({
      key,
      prio: opts.prio ?? 1,
      wanted: opts.wanted ?? (() => true),
      run: () => doFetch(fen, key, src).then(resolve, reject),
      drop: () => reject(new Skipped()),
    });
  });
  inflight.set(key, p);
  p.finally(() => inflight.delete(key)).catch(() => {});
  pump();
  return p;
}

/** Quietly fetch the positions after the most played moves, so clicking one shows instantly. */
function lookAhead(fen: string, data: ExplorerResult, src: ExplorerSource, wanted: () => boolean) {
  if (Date.now() < quietUntil) return;
  for (const m of data.moves.slice(0, 3)) {
    if (m.total < 20) break;
    let next: string;
    try {
      const c = new Chess(fen);
      c.move(m.san);
      next = c.fen();
    } catch {
      continue;
    }
    if (peekExplorer(next, src)) continue;
    fetchExplorer(next, src, { prio: 0, wanted: () => wanted() && Date.now() >= quietUntil }).catch(() => {});
  }
}

async function doFetch(fen: string, key: string, src: ExplorerSource): Promise<ExplorerResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  let res: Response;
  const headers: Record<string, string> = {};
  let url = `https://explorer.lichess.ovh/masters?moves=15&topGames=0&fen=${encodeURIComponent(fen)}`;
  if (src.db === 'lichess') {
    const token = lichessToken();
    if (!token) throw new ExplorerError('auth', 'Connect your Lichess account to use the Lichess online database.');
    headers.Authorization = `Bearer ${token}`;
    url =
      `https://explorer.lichess.ovh/lichess?variant=standard&moves=15&topGames=0&recentGames=0` +
      `&ratings=${src.ratings.join(',')}&speeds=${src.speeds.join(',')}&fen=${encodeURIComponent(fen)}`;
  }
  try {
    res = await fetch(url, { signal: ctrl.signal, headers });
  } catch {
    throw new ExplorerError('offline', 'Could not reach the Lichess explorer. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    if (src.db === 'lichess') dropLichessToken();
    throw new ExplorerError('auth', 'Lichess needs you to connect your account again to use the online database.');
  }
  if (res.status === 429) {
    quietUntil = Date.now() + 60_000;
    await new Promise((r) => setTimeout(r, 1500));
    throw new ExplorerError('rate-limited', 'The Lichess explorer is busy (rate limit). Wait a moment and retry.');
  }
  if (!res.ok) throw new ExplorerError('server', `The Lichess explorer returned an error (${res.status}).`);
  const j = await res.json();
  const result: ExplorerResult = {
    white: j.white,
    draws: j.draws,
    black: j.black,
    total: j.white + j.draws + j.black,
    opening: j.opening ?? null,
    moves: (j.moves ?? []).map((m: ExplorerMove) => ({
      uci: m.uci,
      san: m.san,
      white: m.white,
      draws: m.draws,
      black: m.black,
      total: m.white + m.draws + m.black,
      averageRating: m.averageRating,
    })),
  };
  memCache.set(key, result);
  saveLs(key, result);
  return result;
}

export type ExplorerState =
  | { status: 'idle' | 'loading'; data?: undefined; error?: undefined; /** last result shown, kept while the next loads */ stale?: { data: ExplorerResult; fen: string } }
  | { status: 'ok'; data: ExplorerResult; error?: undefined }
  | { status: 'error'; error: ExplorerError; data?: undefined };

export function useMasters(fen: string | null, enabled = true) {
  return useExplorer(fen, MASTERS_SRC, enabled);
}

export function useExplorer(fen: string | null, src: ExplorerSource, enabled = true): ExplorerState & { retry: () => void } {
  const [state, setState] = useState<ExplorerState>({ status: 'idle' });
  const [nonce, setNonce] = useState(0);
  // The last good result, so the table can stay on screen (faded) while the next position loads
  // instead of collapsing to a spinner and making the page jump.
  const last = useRef<{ data: ExplorerResult; fen: string } | undefined>(undefined);
  useEffect(() => {
    if (!fen || !enabled) {
      setState({ status: 'idle' });
      return;
    }
    let alive = true;
    const wanted = () => alive;
    const cached = peekExplorer(fen, src);
    if (cached) {
      last.current = { data: cached, fen };
      setState({ status: 'ok', data: cached });
      lookAhead(fen, cached, src, wanted);
      return () => {
        alive = false;
      };
    }
    setState({ status: 'loading', stale: last.current });
    fetchExplorer(fen, src, { prio: 1, wanted })
      .then((data) => {
        if (!alive) return;
        last.current = { data, fen };
        setState({ status: 'ok', data });
        lookAhead(fen, data, src, wanted);
      })
      .catch((e) => {
        if (!alive || e instanceof Skipped) return;
        setState({ status: 'error', error: e instanceof ExplorerError ? e : new ExplorerError('server', String(e)) });
      });
    return () => {
      alive = false;
    };
  }, [fen, enabled, nonce, src]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, retry };
}

export function pct(n: number, total: number): number {
  return total ? (n / total) * 100 : 0;
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export interface MasterStep {
  san: string;
  games: number; // master games that reached this move
}

/**
 * Extends a line by following the most-played master move, ply by ply,
 * while at least `minGames` master games reached the position.
 * Every move comes from real games – nothing is invented.
 */
export function useMastersLine(base: string[], extra: number, enabled: boolean, minGames = 15, src: ExplorerSource = MASTERS_SRC) {
  const [st, setSt] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; moves: MasterStep[]; error?: string }>({
    status: 'idle',
    moves: [],
  });
  const key = base.join(' ');
  useEffect(() => {
    if (!enabled || extra <= 0) {
      setSt({ status: 'idle', moves: [] });
      return;
    }
    let alive = true;
    setSt({ status: 'loading', moves: [] });
    (async () => {
      const { Chess } = await import('chess.js');
      const c = new Chess();
      for (const s of base) c.move(s);
      const out: MasterStep[] = [];
      try {
        for (let i = 0; i < extra; i++) {
          const r = await fetchExplorer(c.fen(), src);
          if (!alive) return;
          const top = [...r.moves].sort((a, b) => b.total - a.total)[0];
          if (!top || top.total < minGames) break;
          c.move(top.san);
          out.push({ san: top.san, games: top.total });
          setSt({ status: 'loading', moves: out.slice() });
        }
        if (alive) setSt({ status: 'ok', moves: out });
      } catch (e) {
        if (alive) setSt({ status: 'error', moves: out, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, extra, enabled, minGames, src]);
  return st;
}

/* ---------- opponent alternatives ("what else might they play?") ---------- */

export interface BranchOpts {
  perPoint: number; // look at the opponent's top N replies at each of their moves (the main-line move included)
  maxBranches: number;
  minShare: number; // of games in that position
  minGames: number;
  endPly: number; // follow each branch until about this ply (counted from the start of the game)
  minCont: number; // …but always at least this many plies after the alternative
  maxPly?: number; // …and never past this ply
}
export interface MasterBranch {
  ply: number; // index in the main line where the opponent deviates
  san: string;
  games: number;
  share: number; // 0–1
  cont: MasterStep[]; // master continuation after the alternative (ends on the learner's move)
}

async function fetchRetry(fen: string, src: ExplorerSource): Promise<ExplorerResult> {
  // Lichess asks clients to back off after a 429; wait progressively longer.
  const waits = [3000, 8000, 20000];
  for (let i = 0; ; i++) {
    try {
      return await fetchExplorer(fen, src);
    } catch (e) {
      if (!(e instanceof ExplorerError && e.kind === 'rate-limited') || i >= waits.length) throw e;
      await new Promise((r) => setTimeout(r, waits[i]));
    }
  }
}

/**
 * Finds the opponent's most common alternatives to a line in master games and
 * follows each one with the masters' most-played continuation. Branches are
 * published in a stable order as they finish loading.
 */
export function useMastersBranches(
  main: string[],
  from: number,
  user: 'w' | 'b',
  opts: BranchOpts | null,
  avoid: string[] = [],
  src: ExplorerSource = MASTERS_SRC,
) {
  const [st, setSt] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; branches: MasterBranch[]; error?: string }>({
    status: 'idle',
    branches: [],
  });
  const key = main.join(' ') + '|' + from + '|' + JSON.stringify(opts) + '|' + avoid.join(',') + '|' + sourceKey(src);
  useEffect(() => {
    if (!opts || main.length <= from) {
      setSt({ status: 'idle', branches: [] });
      return;
    }
    let alive = true;
    setSt({ status: 'loading', branches: [] });
    (async () => {
      const { Chess } = await import('chess.js');
      const userTurn = (ply: number) => (ply % 2 === 0 ? 'w' : 'b') === user;
      const out: MasterBranch[] = [];
      try {
        // 1. Scan the opponent's decision points along the line.
        const cands: Omit<MasterBranch, 'cont'>[] = [];
        const c = new Chess();
        for (let p = 0; p < main.length; p++) {
          if (p >= from && !userTurn(p)) {
            const r = await fetchRetry(c.fen(), src);
            if (!alive) return;
            const sum = r.moves.reduce((a, m) => a + m.total, 0);
            if (sum < opts.minGames) break; // too rare from here on
            const top = [...r.moves].sort((x, y) => y.total - x.total).slice(0, opts.perPoint);
            for (const m of top) {
              if (m.san === main[p] || m.total < opts.minGames || m.total / sum < opts.minShare) continue;
              const seq = [...main.slice(0, p), m.san].join(' ');
              if (avoid.some((a) => a === seq || a.startsWith(seq + ' '))) continue; // taught elsewhere
              cands.push({ ply: p, san: m.san, games: m.total, share: m.total / sum });
            }
          }
          c.move(main[p]);
        }
        const chosen = cands
          .sort((a, b) => b.games - a.games)
          .slice(0, opts.maxBranches)
          .sort((a, b) => a.ply - b.ply || b.games - a.games);

        // 2. Follow each alternative with the masters' main continuation.
        for (const b of chosen) {
          const g = new Chess();
          for (const s of main.slice(0, b.ply)) g.move(s);
          g.move(b.san);
          const cont: MasterStep[] = [];
          // Roughly as long as the main line (never shorter than minCont).
          let want = Math.min(40, Math.max(opts.minCont, opts.endPly - (b.ply + 1)));
          if (opts.maxPly) want = Math.min(want, Math.max(4, opts.maxPly - (b.ply + 1)));
          for (let i = 0; i < want; i++) {
            let r: ExplorerResult;
            try {
              r = await fetchRetry(g.fen(), src);
            } catch (e) {
              if (cont.length >= 4) break; // keep what we have for this branch
              throw e;
            }
            if (!alive) return;
            const top = [...r.moves].sort((x, y) => y.total - x.total)[0];
            if (!top || top.total < 5) break;
            g.move(top.san);
            cont.push({ san: top.san, games: top.total });
          }
          // End on the learner's move.
          while (cont.length && !userTurn(b.ply + cont.length)) cont.pop();
          if (!cont.length) continue;
          out.push({ ...b, cont });
          setSt({ status: 'loading', branches: out.slice() });
        }
        if (alive) setSt({ status: 'ok', branches: out });
      } catch (e) {
        if (alive) setSt({ status: 'error', branches: out, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return st;
}
