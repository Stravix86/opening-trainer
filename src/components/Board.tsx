import { useEffect, useMemo, useRef, useState } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import { inCheck, legalDests, moveBetween, turnOf, type Side } from '../lib/chess';
import { evalPercent, formatEval, setEvalBar, useEngine, useEvalSetting } from '../lib/engine';
import { ANIMATION_MS, useSettings } from '../lib/settings';
import { playSound } from '../lib/sound';

const BRUSH: Record<string, string> = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' };

/**
 * Parse compact annotation strings into chessground shapes.
 *   "Gg1f3"  green arrow g1→f3     "Rd5"  red circle on d5
 * Colour letters: G green (plans/good squares), R red (threats/targets),
 * B blue (piece routes), Y yellow (pawn breaks / key squares).
 */
export function parseShapes(spec?: string): DrawShape[] {
  if (!spec) return [];
  const out: DrawShape[] = [];
  for (const raw of spec.trim().split(/[\s,]+/)) {
    if (!raw) continue;
    let tok = raw;
    let brush = 'green';
    if (BRUSH[tok[0]]) {
      brush = BRUSH[tok[0]];
      tok = tok.slice(1);
    }
    if (/^[a-h][1-8][a-h][1-8]$/.test(tok)) out.push({ orig: tok.slice(0, 2) as Key, dest: tok.slice(2) as Key, brush });
    else if (/^[a-h][1-8]$/.test(tok)) out.push({ orig: tok as Key, brush });
  }
  return out;
}

export interface BoardProps {
  fen: string;
  orientation?: Side;
  /** Which side may move pieces; null = view only. */
  movable?: Side | 'both' | null;
  /** Return false to reject (board snaps back). */
  onMove?: (from: string, to: string) => boolean | void;
  lastMove?: [string, string];
  shapes?: DrawShape[];
  /** Extra square classes, e.g. { e4: 'hl-bad' } */
  highlights?: Record<string, string>;
  className?: string;
  /** Non-interactive preview (clicks pass through to links). */
  preview?: boolean;
  /** Called with every square the user taps (used by blind tactics, where pieces don't move). */
  onSquare?: (sq: string) => void;
  /** false: no eval bar here (puzzles, drills) unless “eval bar everywhere” is on in Settings. */
  evalBar?: boolean;
}

/** Vertical evaluation bar beside the board. Click to switch it on/off everywhere. */
export function EvalBar({ fen, orientation }: { fen: string; orientation: Side }) {
  const on = useEvalSetting();
  const st = useEngine(fen, on);
  const best = st.lines[0];
  const white = evalPercent(on ? best : undefined);
  const text = on ? (best ? formatEval(best) : '') : '';
  const whiteAhead = white >= 50;
  return (
    <button
      type="button"
      className={`evalbar ${on ? '' : 'off'} ${orientation === 'b' ? 'flipped' : ''}`}
      onClick={() => setEvalBar(!on)}
      title={on ? `Stockfish ${text} (depth ${st.depth}) – click to hide the eval bar` : 'Show the Stockfish eval bar'}
      aria-label={on ? `Evaluation ${text}. Hide evaluation bar` : 'Show evaluation bar'}
    >
      <span className="evalbar-white" style={{ transform: `scaleY(${(on ? white : 50) / 100})` }} />
      <span className="evalbar-mid" />
      {on && text && <span className={`evalbar-text ${whiteAhead ? 'on-white' : 'on-black'}`}>{text.replace('+', '')}</span>}
    </button>
  );
}

/** Preview boards (cards, lists) only start chessground once they come near the screen. */
function useNearScreen(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!enabled || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px 0px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near] as const;
}

export function Board(props: BoardProps) {
  const [ref, near] = useNearScreen(!!props.preview);
  if (!near)
    return (
      <div ref={ref} className={`board board-preview ${props.className ?? ''}`}>
        <div className="cg-wrap cg-placeholder" />
      </div>
    );
  return <LiveBoard {...props} />;
}

function LiveBoard({ fen, orientation = 'w', movable = null, onMove, onSquare, lastMove, shapes, highlights, className, preview, evalBar }: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMoveRef = useRef(onMove);
  const onSquareRef = useRef(onSquare);
  onSquareRef.current = onSquare;
  const fenRef = useRef(fen);
  onMoveRef.current = onMove;
  fenRef.current = fen;

  const prefs = useSettings();
  const turn = turnOf(fen);
  const canMove = movable === 'both' || movable === turn;
  const dests = useMemo(() => (canMove ? legalDests(fen) : new Map()), [fen, canMove]);

  const config: Config = {
    fen,
    orientation: orientation === 'w' ? 'white' : 'black',
    turnColor: turn === 'w' ? 'white' : 'black',
    check: inCheck(fen),
    lastMove: lastMove as Key[] | undefined,
    coordinates: !preview && prefs.coordinates,
    viewOnly: !!preview,
    movable: {
      free: false,
      color: canMove ? (turn === 'w' ? 'white' : 'black') : undefined,
      dests: dests as Map<Key, Key[]>,
      showDests: prefs.moveDots,
    },
    draggable: { enabled: canMove, showGhost: true },
    selectable: { enabled: canMove },
    premovable: { enabled: false },
    animation: { enabled: !preview && prefs.animation !== 'off', duration: ANIMATION_MS[prefs.animation] },
    highlight: {
      lastMove: prefs.highlightLast,
      check: true,
      custom: new Map(Object.entries(highlights ?? {})) as Map<Key, string>,
    },
    drawable: { enabled: !preview, visible: true, autoShapes: shapes ?? [] },
  };

  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (!el.current) return;
    const cg = Chessground(el.current, {
      ...config,
      events: { select: (k) => onSquareRef.current?.(k) },
      movable: {
        ...config.movable,
        events: {
          after: (orig, dest) => {
            const ok = onMoveRef.current?.(orig, dest);
            if (ok === false) {
              // Snap back to the authoritative position – whose turn it is and the legal moves too,
              // or the board stays on the other side's turn until something else redraws it.
              setTimeout(() => {
                const c = configRef.current;
                cg.set({ ...c, movable: { ...c.movable } });
              }, 0);
            }
          },
        },
      },
    });
    api.current = cg;
    // Redraw only when the size really changes, at most once per frame.
    let w = 0;
    let raf = 0;
    const ro = new ResizeObserver((es) => {
      const nw = Math.round(es[0].contentRect.width);
      if (nw === w) return;
      w = nw;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => cg.redrawAll());
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cg.destroy();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!api.current) return;
    api.current.set({ ...config, movable: { ...config.movable } });
    // Clear user-drawn shapes only when the position changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, orientation, canMove, lastMove?.[0], lastMove?.[1], JSON.stringify(highlights), prefs]);

  // Arrows can change many times a second (engine lines): redraw just them, so a piece
  // the user has picked up stays picked up.
  const shapesKey = JSON.stringify(shapes ?? []);
  useEffect(() => {
    api.current?.setAutoShapes(shapes ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapesKey]);

  // Board sounds: a knock for each move played on this board (forwards or back).
  const soundFen = useRef(fen);
  useEffect(() => {
    const prev = soundFen.current;
    soundFen.current = fen;
    if (preview || prev === fen) return;
    const fwd = moveBetween(prev, fen);
    if (fwd) playSound(fwd.check ? 'check' : fwd.castle ? 'castle' : fwd.promotion ? 'promote' : fwd.captured ? 'capture' : 'move');
    else if (moveBetween(fen, prev)) playSound('move');
  }, [fen, preview]);

  // Coordinates are only drawn when the board is (re)built.
  useEffect(() => {
    api.current?.redrawAll();
  }, [prefs.coordinates]);

  const board = (
    <div className={`board ${preview ? 'board-preview' : ''} ${className ?? ''}`}>
      <div ref={el} className="cg-wrap" />
    </div>
  );
  // evalBar={false} hides it where it would give answers away (puzzles, drills) – unless the user wants it everywhere.
  if (preview || (evalBar === false && !prefs.evalEverywhere)) return board;
  return (
    <div className="board-wrap">
      <EvalBar fen={fen} orientation={orientation} />
      {board}
    </div>
  );
}
