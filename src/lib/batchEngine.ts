/**
 * A second Stockfish worker for checking many positions in a row (your games, your answers),
 * so it never fights with the engine panel on screen. Runs on your device; nothing is sent
 * anywhere. The worker is closed again after a short idle time to free memory on phones.
 */

export interface BatchEval {
  /** Centipawns from the side to move's point of view (mate scores mapped to ±10000). */
  cp: number;
  /** Best moves in UCI, best first (MultiPV 2), each with its score. */
  moves: { uci: string; cp: number; pv: string[] }[];
}

let worker: Worker | null = null;
let ready: Promise<Worker> | null = null;
let chain: Promise<unknown> = Promise.resolve();
let idle: ReturnType<typeof setTimeout> | null = null;

function boot(): Promise<Worker> {
  if (ready) return ready;
  ready = new Promise<Worker>((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);
    } catch (e) {
      reject(e);
      return;
    }
    const t = setTimeout(() => reject(new Error('Engine did not start')), 20000);
    w.onmessage = (ev) => {
      const line = String(ev.data);
      if (line === 'uciok') {
        w.postMessage('setoption name MultiPV value 2');
        w.postMessage('setoption name Hash value 16');
        w.postMessage('isready');
      } else if (line === 'readyok') {
        clearTimeout(t);
        worker = w;
        resolve(w);
      }
    };
    w.onerror = () => {
      clearTimeout(t);
      reject(new Error('Engine failed to load'));
    };
    w.postMessage('uci');
  });
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

function closeSoon() {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => {
    worker?.terminate();
    worker = null;
    ready = null;
  }, 20000);
}

const score = (line: string): number | null => {
  const cp = line.match(/ score cp (-?\d+)/);
  if (cp) return +cp[1];
  const mate = line.match(/ score mate (-?\d+)/);
  if (mate) return +mate[1] > 0 ? 10000 - +mate[1] : -10000 - +mate[1];
  return null;
};

function run(w: Worker, fen: string, depth: number): Promise<BatchEval> {
  return new Promise((resolve) => {
    const byPv: { uci: string; cp: number; pv: string[] }[] = [];
    w.onmessage = (ev) => {
      const line = String(ev.data);
      if (line.startsWith('info') && line.includes(' pv ')) {
        const s = score(line);
        if (s === null) return;
        const mpv = +(line.match(/ multipv (\d+)/)?.[1] ?? 1);
        const pv = line.split(' pv ')[1].trim().split(' ');
        byPv[mpv - 1] = { uci: pv[0], cp: s, pv: pv.slice(0, 8) };
      } else if (line.startsWith('bestmove')) {
        const moves = byPv.filter(Boolean);
        // No legal moves: mate or stalemate.
        resolve({ cp: moves[0]?.cp ?? (line.includes('(none)') ? -10000 : 0), moves });
      }
    };
    w.postMessage(`position fen ${fen}`);
    w.postMessage(`go depth ${depth}`);
  });
}

/** Evaluate one position. Calls queue up, so two pages can use this at once. */
export function evalFen(fen: string, depth = 12): Promise<BatchEval> {
  const p = chain.then(async () => {
    if (idle) clearTimeout(idle);
    const w = await boot();
    const r = await run(w, fen, depth);
    closeSoon();
    return r;
  });
  chain = p.catch(() => {});
  return p;
}

/** Win chance for the side to move, 0..1 (the curve Lichess uses for move accuracy). */
export const winChance = (cp: number) => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
