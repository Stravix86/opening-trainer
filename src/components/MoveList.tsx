import { useEffect, useRef } from 'react';

export interface MoveListProps {
  sans: string[];
  /** number of plies currently shown on the board */
  ply: number;
  onSelect?: (ply: number) => void;
  /** optional per-ply class: e.g. 'draft', 'mistake', 'locked' */
  classFor?: (i: number) => string | undefined;
  /** plies beyond this are not clickable */
  maxSelectable?: number;
  emptyText?: string;
  className?: string;
}

export function MoveList({ sans, ply, onSelect, classFor, maxSelectable, emptyText, className = '' }: MoveListProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Scroll only the list itself (scrollIntoView would also scroll the page).
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('.mv.current');
    if (!box || !el) return;
    const top = el.offsetTop; // .movelist is position:relative
    if (top < box.scrollTop) box.scrollTop = top - 4;
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 4;
  }, [ply]);

  if (!sans.length)
    return (
      <div className={`movelist empty-moves ${className}`} ref={ref}>
        {emptyText ?? 'No moves yet.'}
      </div>
    );

  const rows: { n: number; w?: number; b?: number }[] = [];
  for (let i = 0; i < sans.length; i++) {
    const n = Math.floor(i / 2) + 1;
    if (i % 2 === 0) rows.push({ n, w: i });
    else {
      const last = rows[rows.length - 1];
      if (last && last.n === n && last.b === undefined) last.b = i;
      else rows.push({ n, b: i });
    }
  }
  const cell = (i?: number) => {
    if (i === undefined) return <span className="mv placeholder">…</span>;
    const selectable = onSelect && (maxSelectable === undefined || i + 1 <= maxSelectable);
    return (
      <button
        type="button"
        className={`mv ${i + 1 === ply ? 'current' : ''} ${classFor?.(i) ?? ''}`}
        onClick={selectable ? () => onSelect!(i + 1) : undefined}
        disabled={!selectable}
      >
        {sans[i]}
      </button>
    );
  };
  return (
    <div className={`movelist ${className}`} ref={ref}>
      {rows.map((r) => (
        <div className="mrow" key={r.n + '-' + (r.w ?? r.b)}>
          <span className="mnum">{r.n}.</span>
          {cell(r.w)}
          {cell(r.b)}
        </div>
      ))}
    </div>
  );
}

/** Keyboard navigation (←/→/Home/End) for any board view. */
export function useArrowKeys(handlers: { prev?: () => void; next?: () => void; first?: () => void; last?: () => void; flip?: () => void }) {
  const h = useRef(handlers);
  h.current = handlers;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (document.querySelector('.modal')) return;
      if (e.key === 'ArrowLeft') h.current.prev?.();
      else if (e.key === 'ArrowRight') h.current.next?.();
      else if (e.key === 'Home' || e.key === 'ArrowUp') h.current.first?.();
      else if (e.key === 'End' || e.key === 'ArrowDown') h.current.last?.();
      else if (e.key === 'f' && !e.metaKey && !e.ctrlKey) h.current.flip?.();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
