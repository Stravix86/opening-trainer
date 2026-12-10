import { Chess } from 'chess.js';

/**
 * A second Stockfish worker, just for the practice bot: it picks the bot's moves and checks
 * the player's moves for the coach. Kept apart from the analysis engine (engine.ts) so the two
 * never fight over one search. Requests run one at a time, in order.
 */
export interface BotLine {
  uci: string;
  san: string;
  /** Score for the side to move, in centipawns; mates are mapped to ±(10000 − moves). */
  score: number;
  mate?: number;
  /** Principal variation in SAN, starting with this move. */
  pv: string[];
}

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let listener: ((line: string) => void) | null = null;
let pending: ((l: BotLine[]) => void) | null = null;

function boot(): Promise<void> {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    try {
      worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);
    } catch (e) {
      reject(e);
      return;
    }
    const t = setTimeout(() => reject(new Error('The engine did not start')), 20000);
    worker.onmessage = (ev) => {
      const line = String(ev.data);
      if (line === 'uciok') worker!.postMessage('isready');
      else if (line === 'readyok' && t) {
        clearTimeout(t);
        resolve();
      } else listener?.(line);
    };
    worker.onerror = () => {
      clearTimeout(t);
      reject(new Error('The engine failed to load'));
    };
    worker.postMessage('uci');
  });
  ready.catch(() => {
    ready = null;
    worker?.terminate();
    worker = null;
  });
  return ready;
}

export const mateScore = (mate: number) => (mate > 0 ? 10000 - mate : -10000 - mate);

function toLines(fen: string, raw: Map<number, { score: number; mate?: number; uci: string[] }>): BotLine[] {
  const out: BotLine[] = [];
  for (const [, r] of [...raw.entries()].sort((a, b) => a[0] - b[0])) {
    const c = new Chess(fen);
    const pv: string[] = [];
    for (const u of r.uci.slice(0, 12)) {
      try {
        pv.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
      } catch {
        break;
      }
    }
    if (pv.length) out.push({ uci: r.uci[0], san: pv[0], score: r.score, mate: r.mate, pv });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Search a position. Lines are sorted best first, scores from the side to move's view. */
export function analyse(fen: string, opts: { depth: number; multipv?: number }): Promise<BotLine[]> {
  const job = async () => {
    await boot();
    const g = new Chess(fen);
    if (g.isGameOver()) return [];
    const raw = new Map<number, { score: number; mate?: number; uci: string[] }>();
    return new Promise<BotLine[]>((resolve) => {
      pending = resolve;
      listener = (line) => {
        if (line.startsWith('info') && line.includes(' pv ') && / depth (\d+)/.test(line)) {
          const mpv = +(line.match(/ multipv (\d+)/)?.[1] ?? 1);
          const cp = line.match(/ score cp (-?\d+)/);
          const mate = line.match(/ score mate (-?\d+)/);
          if (!cp && !mate) return;
          const m = mate ? +mate[1] : undefined;
          raw.set(mpv, { score: m !== undefined ? mateScore(m) : +cp![1], mate: m, uci: line.split(' pv ')[1].trim().split(' ') });
        } else if (line.startsWith('bestmove')) {
          listener = null;
          pending = null;
          resolve(toLines(fen, raw));
        }
      };
      worker!.postMessage(`setoption name MultiPV value ${opts.multipv ?? 1}`);
      worker!.postMessage(`position fen ${fen}`);
      worker!.postMessage(`go depth ${opts.depth}`);
    });
  };
  const p = queue.then(job, job);
  queue = p.catch(() => undefined);
  return p;
}

/** Stop the bot's engine completely (leaving the page). */
export function shutdownBot() {
  pending?.([]);
  pending = null;
  worker?.terminate();
  worker = null;
  ready = null;
  listener = null;
  queue = Promise.resolve();
}
