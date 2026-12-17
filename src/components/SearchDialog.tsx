import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui';
import { OPENINGS } from '../data/openings';
import { TRAPS } from '../data/traps';
import { TOPICS } from '../data/endgames';
import { MASTERS } from '../data/masters';
import { CLASSICS } from '../data/classics';
import { COURSES } from '../data/courses';
import { useStore } from '../lib/store';
import { sideName } from '../lib/chess';

/** One search box for the whole site: pages, openings, traps, endgames, players, games and your own repertoires. */

export interface SearchPage {
  path: string;
  label: string;
  icon: string;
  text: string;
}
interface Item {
  kind: string;
  icon: string;
  title: string;
  sub?: string;
  href: string;
  /** Lower-case text the query is matched against. */
  hay: string;
  /** Where the title ends in `hay`. */
  tlen?: number;
  /** The moves that reach it, normalised, for searches like "e4 c6". */
  moves?: string;
  /** Lower number = shown first when scores tie. */
  rank: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b\d+\.+\s*/g, ' ') // move numbers: "1.e4 c6" finds "e4 c6"
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`.+#]/g, '')
    .replace(/[^a-z0-9+#=]+/g, ' ')
    .trim();

function buildIndex(pages: SearchPage[]): Item[] {
  const out: Item[] = [];
  const add = (it: Omit<Item, 'hay'>, extra = '') =>
    out.push({ ...it, hay: ` ${norm(`${it.title} ${it.sub ?? ''} ${extra}`)}`, tlen: norm(it.title).length + 1, moves: it.moves && norm(it.moves) });
  add({ kind: 'Page', icon: 'home', title: 'Home', href: '#/', rank: 0 });
  for (const p of pages) add({ kind: 'Page', icon: p.icon, title: p.label, sub: p.text, href: `#/${p.path}`, rank: 0 });
  for (const o of OPENINGS) {
    add({ kind: 'Opening', icon: 'book', title: o.name, sub: `${o.eco} · ${sideName(o.side)} · ${o.level}`, href: `#/opening/${o.id}`, rank: 1, moves: o.moves }, o.family);
    for (const v of o.variations) add({ kind: 'Variation', icon: 'book', title: v.name, sub: `${o.name} · ${v.eco}`, href: `#/opening/${o.id}`, rank: 3, moves: v.moves });
  }
  for (const t of TRAPS) add({ kind: 'Trap', icon: 'alert', title: t.name, sub: `${t.opening} · wins ${t.result}`, href: `#/traps/${t.id}`, rank: 2, moves: t.moves });
  for (const t of TOPICS) add({ kind: 'Endgame', icon: 'flag', title: t.title, sub: t.summary, href: `#/endgames/${t.id}`, rank: 2 });
  for (const m of MASTERS) add({ kind: 'Master', icon: 'crown', title: m.name, sub: `${m.title} · ${m.style}`, href: `#/masters/${m.handle}`, rank: 2 }, m.handle);
  for (const g of CLASSICS) add({ kind: 'Classic game', icon: 'king', title: g.name, sub: `${g.white} – ${g.black}, ${g.event} ${g.year}`, href: `#/classics/${g.id}`, rank: 4 }, g.opening);
  for (const c of COURSES) add({ kind: 'Free course', icon: 'file', title: c.title, sub: `${c.authorTitle} ${c.author}`, href: '#/courses', rank: 4 });
  return out;
}

/** Looks like moves ("e4 c6", "1.d4 Nf6 c4"), not words. */
const SAN = /^(o o( o)?|[nbrqk]?[a-h]?[1-8]?x?[a-h][1-8](=[nbrq])?)$/;
const isMoves = (words: string[]) => words.every((w) => SAN.test(w));

/** Every word of the query has to match the start of a word; earlier, closer matches come first. */
function score(it: Item, words: string[], whole: string, moveSearch: boolean): number {
  if (moveSearch) {
    // Moves: openings that start with exactly these moves first, the shortest (most general) on top.
    if (!it.moves) return -1;
    const m = ` ${it.moves} `;
    if (m.startsWith(` ${whole} `)) return 100 - (it.moves.split(' ').length - words.length) * 2 - it.rank;
    return m.includes(` ${whole} `) ? 20 - it.rank : -1;
  }
  let s = 0;
  for (const w of words) {
    const i = it.hay.indexOf(` ${w}`);
    if (i < 0) return -1;
    s += i < (it.tlen ?? 0) ? 10 : 2;
  }
  const t = ` ${norm(it.title)}`;
  if (t === ` ${whole}`) s += 40;
  else if (t.startsWith(` ${whole}`)) s += 20;
  else if (t.includes(` ${whole}`)) s += 8;
  else if (words.length > 1 && it.hay.includes(` ${whole}`)) s += 6; // the words in this order, e.g. a move order
  return s - it.rank;
}

export function SearchDialog({ pages, onClose }: { pages: SearchPage[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const reps = useStore((s) => s.repertoires);
  const studies = useStore((s) => s.studies);
  const index = useMemo(() => buildIndex(pages), [pages]);
  const mine = useMemo<Item[]>(
    () => [
      ...reps.map((r) => ({ kind: 'Your repertoire', icon: 'tree', title: r.name, sub: `${sideName(r.side)}${r.folder ? ` · ${r.folder}` : ''}`, href: `#/repertoire/${r.id}`, rank: -1, hay: ` ${norm(`${r.name} ${r.folder ?? ''}`)}`, tlen: norm(r.name).length + 1 })),
      ...studies.map((st) => ({ kind: 'Your study', icon: 'layers', title: st.name, sub: `${st.chapters.length} chapters`, href: `#/study/${st.id}`, rank: -1, hay: ` ${norm(st.name)}`, tlen: norm(st.name).length + 1 })),
    ],
    [reps, studies],
  );

  const whole = norm(q);
  const results = useMemo(() => {
    if (!whole) return [];
    const words = whole.split(' ');
    const moveSearch = isMoves(words);
    return [...mine, ...index]
      .map((it) => ({ it, s: score(it, words, whole, moveSearch) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s || a.it.title.length - b.it.title.length)
      .slice(0, 40)
      .map((x) => x.it);
  }, [whole, index, mine]);

  // Nothing typed yet: your own things first, then the main sections.
  const shown = whole ? results : [...mine.slice(0, 4), ...index.filter((i) => i.kind === 'Page').slice(0, 9)];

  useEffect(() => {
    input.current?.focus();
    const onHash = () => onClose();
    window.addEventListener('hashchange', onHash);
    document.body.classList.add('search-open');
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.body.classList.remove('search-open');
    };
  }, [onClose]);
  useEffect(() => setSel(0), [whole]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('.sr-item.sel')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const go = (it?: Item) => {
    if (!it) return;
    if (location.hash === it.href) onClose();
    else location.hash = it.href;
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(shown[sel]);
    }
  };

  return (
    <div className="sr-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sr-panel" role="dialog" aria-modal="true" aria-label="Search">
        <div className="sr-field">
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search openings, traps, endgames, players…"
            aria-label="Search"
            aria-controls="sr-list"
            aria-activedescendant={shown[sel] ? `sr-${sel}` : undefined}
            enterKeyHint="go"
            autoComplete="off"
            spellCheck={false}
          />
          {q ? (
            <button className="sr-clear" onClick={() => (setQ(''), input.current?.focus())} aria-label="Clear search">
              <Icon name="x" size={16} />
            </button>
          ) : null}
          <button className="sr-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="sr-list" id="sr-list" role="listbox" ref={list}>
          {!whole && <div className="sr-head">{mine.length ? 'Yours and the main sections' : 'Jump to'}</div>}
          {shown.map((it, i) => (
            <a
              key={it.kind + it.href + it.title}
              id={`sr-${i}`}
              role="option"
              aria-selected={i === sel}
              className={`sr-item ${i === sel ? 'sel' : ''}`}
              href={it.href}
              onMouseMove={() => setSel(i)}
              onClick={(e) => {
                e.preventDefault();
                go(it);
              }}
            >
              <span className="sr-icon">
                <Icon name={it.icon} size={16} />
              </span>
              <span className="grow">
                <strong className="ellipsis block">{it.title}</strong>
                {it.sub && <span className="muted small ellipsis block">{it.sub}</span>}
              </span>
              <span className="sr-kind">{it.kind}</span>
            </a>
          ))}
          {whole && !shown.length && <p className="sr-none muted">Nothing found for “{q.trim()}”. Try an opening name like “Caro” or a move like “e4 c6”.</p>}
        </div>
        <div className="sr-foot muted xsmall hide-phone">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> to move · <span className="kbd">Enter</span> to open · <span className="kbd">Esc</span> to close
          </span>
          <span>
            <span className="kbd">/</span> opens search anywhere
          </span>
        </div>
      </div>
    </div>
  );
}
