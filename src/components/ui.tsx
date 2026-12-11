import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { formatCount, pct } from '../lib/explorer';

/* ---------------- icons ---------------- */
const P: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  tree: 'M6 3v6M6 9a3 3 0 0 0 3 3h6M6 9v12M15 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0zM3 21h6',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  left: 'M15 18l-6-6 6-6',
  right: 'M9 18l6-6-6-6',
  first: 'M17 18l-6-6 6-6M7 6v12',
  last: 'M7 18l6-6-6-6M17 6v12',
  flip: 'M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  flame: 'M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.6.2 1.7 1 2.6 2 3 .3-3 .6-5.6.8-8.4z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 21h6M10 17h4',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  play: 'M7 4l13 8-13 8z',
  retry: 'M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0 0 12.5 2M19 9A7 7 0 0 0 6.5 7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  puzzle: 'M10 4a2 2 0 1 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 1 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H6a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H5V6a1 1 0 0 1 1-1h4z',
  coffee: 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M12 3.5v2.5',
  sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14',
  flag: 'M5 21V4M5 4c4-2 7 2 11 0l3-1v10l-3 1c-4 2-7-2-11 0',
  king: 'M12 2v4M10 4h4M8 8h8l-1.5 5h-5zM9.5 13 8 20h8l-1.5-7M6 20h12v2H6z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  'folder-open': 'M3 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1M3 7v10a2 2 0 0 0 2 2h12.5a1 1 0 0 0 1-.7L21 11H7.5a1 1 0 0 0-1 .7L3 19',
  file: 'M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4M8.5 12h7M8.5 16h5',
  dots: 'M5 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM19 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  move: 'M5 12h14M13 6l6 6-6 6',
  cloudOff: 'M3 3l18 18M8 8a5 5 0 0 0-3 9h12M17.5 17.5A4 4 0 0 0 18 10h-1.3A7 7 0 0 0 10 5',
};

export function Icon({ name, size = 18, className }: { name: keyof typeof P | string; size?: number; className?: string }) {
  return (
    <svg
      className={`icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={P[name] ?? ''} />
    </svg>
  );
}

/* ---------------- buttons ---------------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  iconRight?: string;
};
export function Button({ variant = 'secondary', size = 'md', icon, iconRight, children, className, ...rest }: BtnProps) {
  return (
    <button className={`btn btn-${variant} btn-${size} ${className ?? ''}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 15 : 17} />}
    </button>
  );
}

export function LinkButton({
  href,
  variant = 'secondary',
  size = 'md',
  icon,
  iconRight,
  children,
  className,
  target,
}: {
  href: string;
  variant?: BtnProps['variant'];
  size?: BtnProps['size'];
  icon?: string;
  iconRight?: string;
  children?: ReactNode;
  className?: string;
  target?: string;
}) {
  return (
    <a
      href={href}
      target={target}
      rel={target ? 'noreferrer' : undefined}
      className={`btn btn-${variant} btn-${size} ${className ?? ''}`}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 15 : 17} />}
    </a>
  );
}

/* ---------------- results bar ---------------- */
export function ResultBar({
  white,
  draws,
  black,
  compact,
}: {
  white: number;
  draws: number;
  black: number;
  compact?: boolean;
}) {
  const t = white + draws + black;
  const w = pct(white, t),
    d = pct(draws, t),
    b = pct(black, t);
  const lbl = (v: number) => (v >= (compact ? 18 : 12) ? `${Math.round(v)}%` : '');
  return (
    <div
      className={`resultbar ${compact ? 'compact' : ''}`}
      title={`White wins ${w.toFixed(1)}% · Draws ${d.toFixed(1)}% · Black wins ${b.toFixed(1)}% (${t.toLocaleString()} games)`}
      role="img"
      aria-label={`White ${Math.round(w)} percent, draws ${Math.round(d)} percent, Black ${Math.round(b)} percent`}
    >
      <span className="rb-w" style={{ width: `${w}%` }}>
        {lbl(w)}
      </span>
      <span className="rb-d" style={{ width: `${d}%` }}>
        {lbl(d)}
      </span>
      <span className="rb-b" style={{ width: `${b}%` }}>
        {lbl(b)}
      </span>
    </div>
  );
}

export function GamesCount({ n }: { n: number }) {
  return <span title={`${n.toLocaleString()} games`}>{formatCount(n)}</span>;
}

/* ---------------- rating dots ---------------- */
export function Dots({ value, max = 5, tone = 'neutral' }: { value: number; max?: number; tone?: 'neutral' | 'good' | 'warn' }) {
  return (
    <span className={`dots dots-${tone}`} aria-label={`${value} of ${max}`} title={`${value} / ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  );
}

/* ---------------- empty / error ---------------- */
export function EmptyState({
  icon = 'info',
  title,
  children,
  action,
}: {
  icon?: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {children && <div className="empty-text">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

/* ---------------- modal ---------------- */
export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 480,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button.btn-primary');
    first?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }} ref={ref}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- toast ---------------- */
interface ToastItem {
  id: number;
  text: string;
  tone: 'ok' | 'error' | 'info';
  action?: { label: string; href: string };
}
let toasts: ToastItem[] = [];
const tl = new Set<() => void>();
let tid = 0;
export function toast(text: string, opts: { tone?: ToastItem['tone']; action?: ToastItem['action'] } = {}) {
  const t: ToastItem = { id: ++tid, text, tone: opts.tone ?? 'ok', action: opts.action };
  toasts = [...toasts, t];
  tl.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    tl.forEach((l) => l());
  }, 4200);
}
export function Toasts() {
  const list = useSyncExternalStore(
    (cb) => {
      tl.add(cb);
      return () => tl.delete(cb);
    },
    () => toasts,
  );
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'info' ? 'info' : 'check'} size={16} />
          <span>{t.text}</span>
          {t.action && (
            <a href={t.action.href} className="toast-action">
              {t.action.label}
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------------- misc ---------------- */
export function Tag({ children, tone }: { children: ReactNode; tone?: 'w' | 'b' | 'accent' | 'muted' | 'warn' }) {
  return <span className={`tag ${tone ? 'tag-' + tone : ''}`}>{children}</span>;
}

export function SideBadge({ side }: { side: 'w' | 'b' }) {
  return (
    <span className={`side-badge side-${side}`}>
      <i />
      {side === 'w' ? 'White' : 'Black'}
    </span>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
}) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function InfoTip({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="infotip">
      <button className="icon-btn tiny" onClick={() => setOpen(!open)} aria-label="More info" aria-expanded={open}>
        <Icon name="info" size={15} />
      </button>
      {open && (
        <span className="infotip-pop" role="note" onClick={() => setOpen(false)}>
          {children}
        </span>
      )}
    </span>
  );
}

export function Spinner() {
  return <span className="spinner" aria-label="Loading" />;
}


/* ---------------- dropdown menu ---------------- */

export interface MenuItem {
  label: string;
  icon?: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** A "⋯" button with a small dropdown of actions. */
export function Menu({ items, label = 'More actions', icon = 'dots' }: { items: MenuItem[]; label?: string; icon?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}>
        <Icon name={icon} />
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              className={`menu-item ${it.danger ? 'danger' : ''}`}
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
            >
              {it.icon && <Icon name={it.icon} size={16} />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- collapsible section ---------------- */
const FOLD_KEY = 'ot.folds';
function readFolds(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}');
  } catch {
    return {};
  }
}

/**
 * A card whose body folds away behind its title. Remembers open/closed per `id`
 * (in localStorage) so the page looks the way the learner left it.
 */
/**
 * Closing a section near the bottom of a page would make the page shorter than the current
 * scroll position, and the browser would snap everything down. Keep <main>'s height until the
 * empty space is out of view, then let it go – the user never sees a jump.
 */
function holdPageHeight() {
  const main = document.querySelector('main');
  if (!main) return;
  main.style.minHeight = `${Math.max(main.offsetHeight, parseFloat(main.style.minHeight) || 0)}px`;
  const held = main.style.minHeight;
  const cleanup = () => {
    window.removeEventListener('scroll', release);
    window.removeEventListener('hashchange', drop);
  };
  // Work out the page's real height from its content (removing the hold to measure would let the
  // browser clamp the scroll position) and let go only when the current scroll position still fits.
  function release() {
    const m = main!;
    if (m.style.minHeight !== held) return cleanup();
    const last = m.lastElementChild as HTMLElement | null;
    if (!last) return drop();
    const cs = getComputedStyle(m);
    const natural = last.getBoundingClientRect().bottom - m.getBoundingClientRect().top + parseFloat(getComputedStyle(last).marginBottom) + parseFloat(cs.paddingBottom);
    const naturalDoc = document.documentElement.scrollHeight - m.offsetHeight + natural;
    if (naturalDoc - window.innerHeight >= window.scrollY - 1) drop();
  }
  function drop() {
    if (main!.style.minHeight === held) main!.style.minHeight = '';
    cleanup();
  }
  window.addEventListener('scroll', release, { passive: true });
  window.addEventListener('hashchange', drop);
  setTimeout(release, 320);
}

export function Section({
  id,
  title,
  icon,
  summary,
  defaultOpen = false,
  actions,
  children,
  className = '',
}: {
  id: string;
  title: ReactNode;
  icon?: string;
  /** Short text shown next to the title – handy when folded (e.g. "4 chapters"). */
  summary?: ReactNode;
  defaultOpen?: boolean;
  /** Extra controls in the header (not part of the toggle). */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState<boolean>(() => readFolds()[id] ?? defaultOpen);
  // Content mounts on first open and then stays, so closing can animate too.
  const [mounted, setMounted] = useState(open);
  const toggle = () => {
    const n = !open;
    if (n) setMounted(true); // first open animates in via @starting-style (index.css)
    else holdPageHeight();
    setOpen(n);
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify({ ...readFolds(), [id]: n }));
    } catch {
      /* ignore */
    }
  };
  return (
    <section className={`card fold ${open ? 'open' : ''} ${className}`}>
      <div className="fold-head">
        <button className="fold-toggle" onClick={toggle} aria-expanded={open}>
          {icon && (
            <span className="fold-icon">
              <Icon name={icon} size={18} />
            </span>
          )}
          <span className="fold-title">{title}</span>
          {summary && <span className="fold-summary">{summary}</span>}
          <Icon name="down" size={18} className="fold-chev" />
        </button>
        {actions && <div className="fold-actions">{actions}</div>}
      </div>
      {mounted && (
        <div className="fold-wrap" inert={!open}>
          <div className="fold-inner">
            <div className="fold-body">{children}</div>
          </div>
        </div>
      )}
    </section>
  );
}

/** The chess piece that stands for each part of the game – drawn as a silhouette in that area's colour. */
export const AREA_PIECE: Record<string, string> = {
  openings: 'P',
  tactics: 'N',
  calculation: 'Q',
  middlegame: 'R',
  endgames: 'K',
  review: 'B',
};
export function PieceIcon({ piece, size = 22, className = '' }: { piece: string; size?: number; className?: string }) {
  return <span className={`piece-icon ${className}`} style={{ width: size, height: size, ['--piece' as string]: `url(/pieces/merida/b${piece}.svg)` }} aria-hidden />;
}
