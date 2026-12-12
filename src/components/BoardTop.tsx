import { useEffect, useRef } from 'react';
import { evalWords, formatEval, useEngine } from '../lib/engine';
import { formatLine, turnOf } from '../lib/chess';
import { Spinner } from './ui';

/**
 * Phones only (hidden on wider screens, where the side panel sits next to the board):
 * a one-line move list and the engine's best lines, shown right above the board so you
 * never have to scroll down to see where you are or what the engine thinks.
 */
export function BoardTop({ children }: { children: React.ReactNode }) {
  return <div className="board-top">{children}</div>;
}

/** Phones: one line above the board naming what you're looking at (the side panel has it on desktop). */
export function BoardTitle({ kicker, children, extra }: { kicker?: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="bt-title">
      {kicker && <span className="bt-kicker">{kicker}</span>}
      <strong className="bt-name">{children}</strong>
      {extra}
    </div>
  );
}

/**
 * Phones: a swipeable row of chapter chips above the board – the current one highlighted
 * and kept in view – so you can see and switch chapters without scrolling down.
 */
export function ChapterStrip({
  items,
  current,
  onPick,
  label = 'Chapters',
}: {
  items: { id: string; label: string; done?: boolean }[];
  current: string;
  onPick: (id: string) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('.cs-chip.current');
    if (!box || !el) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2);
  }, [current]);
  return (
    <div className="chapter-strip" ref={ref} role="tablist" aria-label={label}>
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={it.id === current}
          className={`cs-chip ${it.id === current ? 'current' : ''} ${it.done ? 'done' : ''}`}
          onClick={() => it.id !== current && onPick(it.id)}
        >
          <span className="cs-n">{it.done ? '✓' : i + 1}</span>
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function MoveStrip({
  sans,
  ply,
  onSelect,
  startPly = 0,
  maxSelectable,
  classFor,
  label,
}: {
  sans: string[];
  /** plies shown on the board (the current move is sans[ply - 1]) */
  ply: number;
  onSelect?: (ply: number) => void;
  /** ply index of the first move, when the game doesn't start from move 1 */
  startPly?: number;
  maxSelectable?: number;
  classFor?: (i: number) => string | undefined;
  /** shown before the first move is played */
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the current move in view by scrolling the strip itself, never the page.
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('.ms-mv.current') ?? (ply >= sans.length ? (box?.lastElementChild as HTMLElement | null) : null);
    if (!box || !el) return;
    const left = el.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft + 24) box.scrollLeft = Math.max(0, left - 24);
    else if (left + el.offsetWidth > box.scrollLeft + box.clientWidth - 8) box.scrollLeft = left + el.offsetWidth - box.clientWidth + 24;
  }, [ply, sans.length]);

  // Soft fades on the ends that have more moves scrolled out of sight.
  const edges = () => {
    const box = ref.current;
    if (!box) return;
    box.dataset.l = box.scrollLeft > 2 ? '1' : '';
    box.dataset.r = box.scrollLeft + box.clientWidth < box.scrollWidth - 2 ? '1' : '';
  };
  useEffect(() => {
    edges();
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(edges);
    ro.observe(box);
    return () => ro.disconnect();
  });

  return (
    <div className="move-strip mono" ref={ref} onScroll={edges} aria-label="Moves">
      {!sans.length && <span className="ms-empty">{label ?? 'Starting position'}</span>}
      {sans.map((s, idx) => {
        const i = idx + startPly;
        const num = i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : idx === 0 ? `${Math.floor(i / 2) + 1}…` : '';
        const can = onSelect && (maxSelectable === undefined || idx + 1 <= maxSelectable);
        return (
          <span key={idx} className="ms-item">
            {num && <span className="ms-no">{num}</span>}
            <button
              type="button"
              className={`ms-mv ${idx + 1 === ply ? 'current' : ''} ${classFor?.(idx) ?? ''}`}
              onClick={can ? () => onSelect!(idx + 1) : undefined}
              disabled={!can}
            >
              {s}
            </button>
          </span>
        );
      })}
    </div>
  );
}

export function EngineStrip({ fen, enabled, plyOffset, onPlay, lines = 2 }: { fen: string; enabled: boolean; plyOffset: number; onPlay?: (san: string) => void; lines?: number }) {
  const st = useEngine(fen, enabled);
  if (!enabled) return null;
  const toMove = turnOf(fen);
  const from = plyOffset + (toMove === 'b' && plyOffset % 2 === 0 ? 1 : 0);
  const shown = st.lines.filter((l) => l.pv.length).slice(0, lines);
  return (
    // Always as tall as `lines` rows, so the board below doesn't jump while the engine thinks.
    <div className="engine-strip" style={{ '--rows': lines } as React.CSSProperties}>
      {st.status === 'error' ? (
        <span className="muted xsmall">Engine unavailable in this browser.</span>
      ) : !shown.length ? (
        <span className="muted xsmall">
          <Spinner /> Engine thinking…
        </span>
      ) : (
        [...shown.map((l, i) => (
          <button key={i} className="es-line" onClick={() => onPlay?.(l.pv[0])} title={i === 0 ? evalWords(l) : 'Play the first move'}>
            <span className={`es-eval ${(l.cp ?? 0) < 0 || (l.mate ?? 0) < 0 ? 'neg' : ''}`}>{formatEval(l)}</span>
            <span className="es-pv mono">{formatLine(l.pv.slice(0, 8), from)}</span>
            {i === 0 && <span className="es-depth">d{st.depth}</span>}
          </button>
        )),
        // Rows still to come stay as faint placeholders, so nothing below moves.
        ...Array.from({ length: Math.max(0, lines - shown.length) }, (_, i) => <span key={`ghost${i}`} className="es-line es-ghost" aria-hidden />)]
      )}
    </div>
  );
}
