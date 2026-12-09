import { useEffect, useSyncExternalStore } from 'react';
import { Chess } from 'chess.js';

/**
 * Stockfish 19 (lite, single-threaded WASM build by Nathan Rugg, GPL-3.0)
 * running locally in a Web Worker. Nothing is sent over the network.
 * One shared analysis: every component asking about the same position
 * shares the result. Scores are converted to White's point of view.
 */

export interface EngineLine {
  cp?: number; // centipawns, White's view
  mate?: number; // moves to mate, + = White mates
  pv: string[]; // SAN
}

export interface EngineState {
  status: 'off' | 'loading' | 'thinking' | 'done' | 'error';
  depth: number;
  lines: EngineLine[];
  fen: string | null;
}

/** Phones and tablets: shallower search and fewer UI updates, so scrolling stays smooth. */
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const MAX_DEPTH = TOUCH ? 16 : 20;
const PUSH_MS = TOUCH ? 600 : 250;
const SETTING_KEY = 'ot.evalBar';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let state: EngineState = { status: 'off', depth: 0, lines: [], fen: null };
const subs = new Set<() => void>();
const emit = (s: EngineState) => {
  state = s;
  subs.forEach((f) => f());
};

let wantedFen: string | null = null;
let runningFen: string | null = null;
/** Raw engine output per MultiPV slot; converted to SAN only when the UI is updated. */
interface RawLine {
  cp?: number;
  mate?: number;
  uci: string[];
}
let byPv: RawLine[] = [];
let lastDepth = 0;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
const sanCache = new Map<string, string[]>();
function toLines(fen: string): EngineLine[] {
  return byPv.filter(Boolean).map((r) => {
    const key = r.uci.join(' ');
    let pv = sanCache.get(key);
    if (!pv) {
      pv = uciToSan(fen, r.uci);
      if (sanCache.size > 300) sanCache.clear();
      sanCache.set(key, pv);
    }
    return { cp: r.cp, mate: r.mate, pv };
  });
}
function push(fen: string, status: EngineState['status']) {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  lastPush = Date.now();
  emit({ status, depth: lastDepth, fen, lines: toLines(fen) });
}
let lastPush = 0;
let searching = false;

function boot(): Promise<void> {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    try {
      worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);
    } catch (e) {
      reject(e);
      return;
    }
    const t = setTimeout(() => reject(new Error('Engine did not start')), 20000);
    worker.onmessage = (ev) => {
      const line = String(ev.data);
      if (line === 'uciok') {
        worker!.postMessage('setoption name MultiPV value 3');
        worker!.postMessage('isready');
      } else if (line === 'readyok') {
        clearTimeout(t);
        resolve();
      } else onLine(line);
    };
    worker.onerror = () => {
      clearTimeout(t);
      reject(new Error('Engine failed to load'));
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

function uciToSan(fen: string, uci: string[]): string[] {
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

function onLine(line: string) {
  const fen = runningFen;
  if (!fen) return;
  if (line.startsWith('info') && line.includes(' pv ')) {
    if (fen !== wantedFen) return;
    const depth = +(line.match(/ depth (\d+)/)?.[1] ?? 0);
    const mpv = +(line.match(/ multipv (\d+)/)?.[1] ?? 1);
    const cp = line.match(/ score cp (-?\d+)/);
    const mate = line.match(/ score mate (-?\d+)/);
    const pv = line.split(' pv ')[1].trim().split(' ');
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
    // Cheap bookkeeping only – no chess.js work per engine line.
    byPv[mpv - 1] = { cp: cp ? +cp[1] * sign : undefined, mate: mate ? +mate[1] * sign : undefined, uci: pv.slice(0, 10) };
    lastDepth = depth;
    const first = state.fen !== fen || state.lines.length === 0;
    if (first || Date.now() - lastPush > PUSH_MS) push(fen, 'thinking');
    else if (!pushTimer) pushTimer = setTimeout(() => runningFen === fen && fen === wantedFen && searching && push(fen, 'thinking'), PUSH_MS);
  } else if (line.startsWith('bestmove')) {
    searching = false;
    if (fen === wantedFen) push(fen, 'done');
    startNext();
  }
}

function startNext() {
  if (!worker || !wantedFen || searching) return;
  if (runningFen === wantedFen && state.fen === wantedFen && state.status === 'done') return;
  runningFen = wantedFen;
  byPv = [];
  lastDepth = 0;
  searching = true;
  worker.postMessage(`position fen ${wantedFen}`);
  worker.postMessage(`go depth ${MAX_DEPTH}`);
}

function analyse(fen: string | null) {
  if (fen === wantedFen) return;
  wantedFen = fen;
  if (!fen) {
    if (searching) worker?.postMessage('stop');
    emit({ status: 'off', depth: 0, lines: [], fen: null });
    return;
  }
  const game = new Chess(fen);
  if (game.isGameOver()) {
    if (searching) worker?.postMessage('stop');
    const mated = game.isCheckmate();
    emit({ status: 'done', depth: 0, fen, lines: [mated ? { mate: 0, cp: game.turn() === 'w' ? -100000 : 100000, pv: [] } : { cp: 0, pv: [] }] });
    return;
  }
  emit({ status: worker ? 'thinking' : 'loading', depth: 0, lines: [], fen });
  boot()
    .then(() => {
      if (wantedFen !== fen) return;
      if (searching) worker!.postMessage('stop'); // bestmove arrives, then startNext()
      else startNext();
    })
    .catch(() => {
      if (wantedFen === fen) emit({ status: 'error', depth: 0, lines: [], fen });
    });
}

let users = 0;
export function useEngine(fen: string | null, enabled: boolean): EngineState {
  const st = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
  useEffect(() => {
    if (!enabled || !fen) return;
    users++;
    analyse(fen);
    return () => {
      users--;
      // Give the next position a moment to take over before stopping.
      setTimeout(() => {
        if (users === 0) analyse(null);
      }, 50);
    };
  }, [fen, enabled]);
  if (!enabled || !fen || st.fen !== fen) return { status: enabled && fen ? 'loading' : 'off', depth: 0, lines: [], fen };
  return st;
}

/* ---------- the global eval-bar switch ---------- */

const settingSubs = new Set<() => void>();
let evalOn = (() => {
  try {
    return localStorage.getItem(SETTING_KEY) !== '0';
  } catch {
    return true;
  }
})();
export function setEvalBar(on: boolean) {
  evalOn = on;
  try {
    localStorage.setItem(SETTING_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
  settingSubs.forEach((f) => f());
}
export function useEvalSetting(): boolean {
  return useSyncExternalStore(
    (cb) => {
      settingSubs.add(cb);
      return () => settingSubs.delete(cb);
    },
    () => evalOn,
  );
}

/* ---------- formatting ---------- */

/** "+0.35", "−1.20", "#3", "#−2" */
export function formatEval(l?: EngineLine): string {
  if (!l) return '…';
  if (l.mate !== undefined) return l.mate === 0 ? '#' : `#${l.mate < 0 ? '−' : ''}${Math.abs(l.mate)}`;
  const v = (l.cp ?? 0) / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}

/** 0..100 – White's share of the eval bar. */
export function evalPercent(l?: EngineLine): number {
  if (!l) return 50;
  if (l.mate !== undefined) return l.mate > 0 || (l.mate === 0 && (l.cp ?? 0) > 0) ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, l.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
}

export function evalWords(l?: EngineLine): string {
  if (!l) return '';
  if (l.mate !== undefined) return l.mate > 0 ? 'White is mating' : l.mate < 0 ? 'Black is mating' : 'Checkmate';
  const cp = l.cp ?? 0;
  const a = Math.abs(cp);
  const who = cp > 0 ? 'White' : 'Black';
  if (a < 30) return 'About equal';
  if (a < 80) return `${who} is slightly better`;
  if (a < 200) return `${who} is clearly better`;
  return `${who} is winning`;
}
